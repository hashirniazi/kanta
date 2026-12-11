from io import BytesIO
import time
from typing import Any
import uuid

from fastapi import APIRouter, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.responses import FileResponse
import qrcode

from app.aws_clients import detect_text_from_s3, publish_alert, upload_bytes
from app.config import SAMPLE_IMAGES_DIR, format_pkt, now_utc_iso
from app.deps import (
    attach_presigned,
    build_beacon_payload,
    db,
    require_settings,
    resolve_base_url,
)
from app.logger import log_action, log_weigh_event
from app.models import ResolveWeighIn
from app.pdf_parchi import build_parchi_pdf
from app.plates import normalize_plate, parse_plate_detections
from app.rules import determine_shift, evaluate_weigh, get_rate_fee

router = APIRouter(prefix="/api", tags=["weigh"])

DEMO_SAMPLES: list[dict[str, str]] = [
    {
        "name": "IRL-LEF-3503",
        "plate": "LEF-3503",
        "group": "irl",
        "label": "LEF-3503 (Street Photo)",
        "hint": "Trusted · Al-Madina Builders (Green auto-pass)",
    },
    {
        "name": "IRL-MN-385",
        "plate": "MN-385",
        "group": "irl",
        "label": "MN-385 (Street Photo)",
        "hint": "Trusted · Potohar Steel & Pillars (Green auto-pass)",
    },
    {
        "name": "IRL-BRS-1500",
        "plate": "BRS-1500",
        "group": "irl",
        "label": "BRS-1500 (Street Photo)",
        "hint": "Margalla Crush Supply · Near credit limit (Red + SNS)",
    },
    {
        "name": "IRL-LEB-6635",
        "plate": "LEB-6635",
        "group": "irl",
        "label": "LEB-6635 (Street Photo)",
        "hint": "Unregistered vehicle · Holds in Review Queue (Red + SNS)",
    },
    {
        "name": "ICT-902",
        "plate": "ICT-902",
        "group": "card",
        "label": "ICT-902 (Trusted 10-Wheeler)",
        "hint": "Try 28,450 kg or 6,400 kg (Green auto-pass)",
    },
    {
        "name": "LES-4421",
        "plate": "LES-4421",
        "group": "card",
        "label": "LES-4421 (Open 1st Weigh @ 11,200 kg)",
        "hint": "Try 26,800 kg to close pair & calculate Net weight",
    },
    {
        "name": "RIK-771",
        "plate": "RIK-771",
        "group": "card",
        "label": "RIK-771 (Near Credit Limit)",
        "hint": "Triggers CREDIT_LIMIT_EXCEEDED + SNS alert",
    },
    {
        "name": "KPK-884",
        "plate": "KPK-884",
        "group": "card",
        "label": "KPK-884 (Unknown Truck)",
        "hint": "Triggers UNKNOWN_VEHICLE + SNS alert",
    },
]


@router.get("/kantas/{kanta_id}/weigh-events")
def list_weigh_events(
    kanta_id: str,
    status: str | None = None,
    shift: str | None = None,
    party_id: str | None = None,
    open_only: bool = False,
    q: str | None = None,
) -> list[dict[str, Any]]:
    require_settings(kanta_id)
    events = db.list_weigh_events(kanta_id)
    filtered = []
    q_low = (q or "").strip().lower()
    for ev in events:
        if status and status != "ALL" and ev.get("status") != status:
            continue
        if shift and shift != "ALL" and ev.get("shift") != shift:
            continue
        if party_id and ev.get("party_id") != party_id:
            continue
        if open_only and not ev.get("is_open"):
            continue
        if q_low:
            hay = f"{ev.get('ticket_id','')} {ev.get('display_plate','')} {ev.get('party_name','')} {ev.get('commodity','')}".lower()
            if q_low not in hay:
                continue
        filtered.append(attach_presigned(ev))
    return filtered


@router.get("/kantas/{kanta_id}/weigh-events/{ticket_id}")
def get_weigh_event(kanta_id: str, ticket_id: str) -> dict[str, Any]:
    ev = db.get_weigh_event(kanta_id, ticket_id)
    if not ev:
        raise HTTPException(status_code=404, detail="Ticket not found")
    return attach_presigned(ev)


@router.post("/kantas/{kanta_id}/weigh")
async def weigh_vehicle(
    kanta_id: str,
    request: Request,
    image: UploadFile = File(...),
    weight_kg: float = Form(...),
    mode: str = Form("AUTO"),
    commodity: str = Form("Weigh-Only"),
    notes: str = Form(""),
    source: str = Form("webcam"),
    client_event_id: str = Form(""),
) -> dict[str, Any]:
    t_total_start = time.perf_counter()
    settings = require_settings(kanta_id)

    if weight_kg <= 0:
        raise HTTPException(status_code=400, detail="Weight must be greater than 0 kg")

    if client_event_id:
        existing = db.find_by_client_event_id(kanta_id, client_event_id)
        if existing:
            return attach_presigned(existing)

    image_bytes = await image.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Uploaded image is empty")

    ticket_id = db.next_ticket_id(kanta_id)
    verify_url = f"{resolve_base_url(request)}/verify/{ticket_id}"
    ts_pkt = format_pkt()
    shift = determine_shift(settings)

    s3_photo_key = f"snapshots/{kanta_id}/{ticket_id}_{uuid.uuid4().hex[:6]}.jpg"
    s3_photo_ms = upload_bytes(s3_photo_key, image_bytes, image.content_type or "image/jpeg")

    detections, rek_ms = detect_text_from_s3(s3_photo_key)

    known_keys = {v["plate_key"] for v in db.list_vehicles(kanta_id)}
    plate_res = parse_plate_detections(detections, known_plate_keys=known_keys)

    vehicle = db.get_vehicle(kanta_id, plate_res["plate_key"]) if plate_res["plate_key"] else None
    party = db.get_party(kanta_id, vehicle["party_id"]) if vehicle and vehicle.get("party_id") else None
    open_ticket = (
        db.find_open_first_weigh(kanta_id, plate_res["plate_key"])
        if plate_res["plate_key"] and (mode or "AUTO").upper() == "AUTO"
        else None
    )

    eval_out = evaluate_weigh(
        plate_result=plate_res,
        weight_kg=float(weight_kg),
        mode_requested=mode,
        shift=shift,
        settings=settings,
        vehicle=vehicle,
        party=party,
        open_ticket=open_ticket,
    )

    event: dict[str, Any] = {
        "kanta_id": kanta_id,
        "ticket_id": ticket_id,
        "client_event_id": client_event_id or uuid.uuid4().hex,
        "created_at": now_utc_iso(),
        "timestamp_pkt": ts_pkt,
        "shift": shift,
        "source": source,
        "mode_requested": (mode or "AUTO").upper(),
        "weigh_stage": eval_out["weigh_stage"],
        "paired_ticket_id": eval_out["paired_ticket_id"],
        "first_weight_kg": float(weight_kg) if eval_out["weigh_stage"] == "FIRST" else (
            float(open_ticket["first_weight_kg"]) if open_ticket else float(weight_kg)
        ),
        "weight_input_kg": round(float(weight_kg), 2),
        "gross_kg": eval_out["gross_kg"],
        "tare_kg": eval_out["tare_kg"],
        "net_kg": eval_out["net_kg"],
        "fee_pkr": eval_out["fee_pkr"],
        "commodity": commodity or "Weigh-Only",
        "notes": notes or "",
        "plate_key": plate_res["plate_key"],
        "display_plate": plate_res["display_plate"],
        "rekognition_confidence": plate_res["confidence"],
        "rekognition_bbox": plate_res["bbox"],
        "rekognition_raw_lines": plate_res["raw_lines"],
        "rekognition_tokens": plate_res["tokens"],
        "party_id": party["party_id"] if party else None,
        "party_name": party["name"] if party else None,
        "vehicle_type": eval_out["vehicle_type"],
        "vehicle_type_label": eval_out["vehicle_type_label"],
        "flags": eval_out["flags"],
        "status": eval_out["status"],
        "beacon": eval_out["beacon"],
        "payment_type": eval_out["payment_type"],
        "is_open": eval_out["is_open"],
        "s3_photo_key": s3_photo_key,
        "s3_pdf_key": f"parchis/{kanta_id}/{ticket_id}.pdf",
        "verify_url": verify_url,
    }

    t_pdf = time.perf_counter()
    pdf_bytes = build_parchi_pdf(
        event,
        kanta_name=settings.get("name", kanta_id),
        location=settings.get("location", ""),
        verify_url=verify_url,
    )
    upload_bytes(event["s3_pdf_key"], pdf_bytes, "application/pdf")
    pdf_s3_ms = int((time.perf_counter() - t_pdf) * 1000)

    t_ddb = time.perf_counter()
    if event["beacon"] == "GREEN" and party and event["fee_pkr"] > 0:
        db.adjust_party_balance(kanta_id, party["party_id"], event["fee_pkr"])
    if event["beacon"] == "GREEN" and eval_out["paired_ticket_id"]:
        db.close_open_ticket(kanta_id, eval_out["paired_ticket_id"], ticket_id)

    sns_ms = 0
    sns_msg_id = None
    if eval_out["should_alert"]:
        flag_list = ", ".join(f["code"] for f in eval_out["flags"])
        sns_subject = f"[KANTA ALERT] {kanta_id} {ticket_id} - {event['display_plate']} ({flag_list})"
        sns_body = (
            f"Kanta: {settings.get('name')} ({kanta_id})\n"
            f"Ticket: {ticket_id}\n"
            f"Time: {ts_pkt} ({shift} SHIFT)\n"
            f"Detected Plate: {event['display_plate']} ({event['rekognition_confidence']:.1f}% conf)\n"
            f"Weight: {weight_kg:,.0f} kg\n"
            f"Flags: {flag_list}\n"
            f"Beacon: RED (Held in Review Queue — not auto-billed)\n"
            f"Verify URL: {verify_url}\n"
        )
        sns_msg_id, sns_ms = publish_alert(sns_subject, sns_body)
        if sns_msg_id:
            event["sns_message_id"] = sns_msg_id

    db.put_weigh_event(event)
    db.update_beacon(kanta_id, build_beacon_payload(event))
    db.write_audit(
        kanta_id,
        f"WEIGH_{event['status']}",
        f"{ticket_id} · {event['display_plate']} · {weight_kg:,.0f} kg -> {event['beacon']} ({event['status']})",
        actor="auto-kanta",
        metadata={
            "ticket_id": ticket_id,
            "flags": [f["code"] for f in event["flags"]],
            "sns_message_id": sns_msg_id,
        },
    )
    ddb_ms = int((time.perf_counter() - t_ddb) * 1000) - sns_ms

    latencies = {
        "s3_photo_ms": s3_photo_ms,
        "rekognition_ms": rek_ms,
        "pdf_s3_ms": pdf_s3_ms,
        "ddb_ms": max(ddb_ms, 0),
        "sns_ms": sns_ms,
        "total_ms": int((time.perf_counter() - t_total_start) * 1000),
    }
    event["latencies_ms"] = latencies
    log_weigh_event(event, latencies)
    return attach_presigned(event)


@router.post("/kantas/{kanta_id}/weigh-events/{ticket_id}/resolve")
def resolve_weigh_event(
    kanta_id: str,
    ticket_id: str,
    request: Request,
    body: ResolveWeighIn,
) -> dict[str, Any]:
    settings = require_settings(kanta_id)
    ev = db.get_weigh_event(kanta_id, ticket_id)
    if not ev:
        raise HTTPException(status_code=404, detail="Weigh event not found")
    if ev.get("status") != "PENDING_REVIEW":
        raise HTTPException(status_code=400, detail=f"Ticket {ticket_id} is already {ev.get('status')}")

    if body.display_plate:
        pkey, disp = normalize_plate(body.display_plate)
        if not pkey:
            raise HTTPException(status_code=400, detail="Corrected plate is invalid")
        ev["plate_key"] = pkey
        ev["display_plate"] = disp

    rates = settings.get("rates", {}) or {}
    vtype = body.vehicle_type or ev.get("vehicle_type") or "bedford_6w"
    rate = rates.get(vtype) or next(iter(rates.values()), {
        "label_en": "6-Wheeler Truck",
        "fee_pkr": 500,
    })

    if body.action == "REJECT":
        ev["status"] = "REJECTED"
        ev["beacon"] = "RED"
        ev["payment_type"] = "NONE"
        ev["fee_pkr"] = 0
        ev["is_open"] = False
    else:
        stage = ev.get("weigh_stage", "FIRST")
        ev["fee_pkr"] = 0 if stage == "SECOND" else get_rate_fee(rate)
        ev["vehicle_type"] = vtype
        ev["vehicle_type_label"] = rate.get("label_en", vtype)

        if body.action == "APPROVE_KHATA":
            target_party_id = body.party_id or ev.get("party_id")
            if not target_party_id:
                raise HTTPException(status_code=400, detail="Select a business account before approving")
            party = db.get_party(kanta_id, target_party_id)
            if not party:
                raise HTTPException(status_code=404, detail="Selected party not found")
            ev["party_id"] = party["party_id"]
            ev["party_name"] = party["name"]
            ev["payment_type"] = "KHATA"
            ev["beacon"] = "GREEN"

            if body.add_vehicle_as_trusted and ev.get("plate_key"):
                existing_v = db.get_vehicle(kanta_id, ev["plate_key"])
                if not existing_v:
                    db.put_vehicle(
                        {
                            "kanta_id": kanta_id,
                            "plate_key": ev["plate_key"],
                            "display_plate": ev["display_plate"],
                            "party_id": party["party_id"],
                            "vehicle_type": vtype,
                            "baseline_tare_kg": float(ev.get("tare_kg") or 0.0),
                            "trusted": True,
                            "created_at": now_utc_iso(),
                        }
                    )
                else:
                    existing_v["trusted"] = True
                    existing_v["party_id"] = party["party_id"]
                    existing_v["vehicle_type"] = vtype
                    db.put_vehicle(existing_v)

            if stage == "FIRST" and ev.get("mode_requested", "AUTO") == "AUTO":
                ev["status"] = "OPEN_FIRST_WEIGH"
                ev["is_open"] = True
            else:
                ev["status"] = "RECORDED_KHATA"
                ev["is_open"] = False

            if ev["fee_pkr"] > 0:
                db.adjust_party_balance(kanta_id, party["party_id"], ev["fee_pkr"])
            if ev.get("paired_ticket_id"):
                db.close_open_ticket(kanta_id, ev["paired_ticket_id"], ticket_id)
        else:  # MARK_CASH
            if body.party_id:
                party = db.get_party(kanta_id, body.party_id)
                if party:
                    ev["party_id"] = party["party_id"]
                    ev["party_name"] = party["name"]
                else:
                    ev["party_id"] = None
                    ev["party_name"] = "Walk-In Cash"
            else:
                ev["party_id"] = None
                ev["party_name"] = "Walk-In Cash"
            ev["status"] = "CASH_PAID"
            ev["payment_type"] = "CASH"
            ev["beacon"] = "GREEN"
            ev["is_open"] = False
            if ev.get("paired_ticket_id"):
                db.close_open_ticket(kanta_id, ev["paired_ticket_id"], ticket_id)

    ev["review_note"] = body.review_note or ""
    ev["reviewed_at_pkt"] = format_pkt()

    verify_url = ev.get("verify_url") or f"{resolve_base_url(request)}/verify/{ticket_id}"
    pdf_bytes = build_parchi_pdf(
        ev,
        kanta_name=settings.get("name", kanta_id),
        location=settings.get("location", ""),
        verify_url=verify_url,
    )
    upload_bytes(ev["s3_pdf_key"], pdf_bytes, "application/pdf")
    db.put_weigh_event(ev)

    last_b = settings.get("last_beacon") or {}
    if last_b.get("ticket_id") == ticket_id or body.action != "REJECT":
        db.update_beacon(kanta_id, build_beacon_payload(ev, clear_flags_on_green=True))

    db.write_audit(
        kanta_id,
        f"REVIEW_{body.action}",
        f"{ticket_id} ({ev['display_plate']}) resolved via {body.action} -> {ev['status']} (PKR {ev['fee_pkr']:,})",
        actor="owner",
        metadata={"ticket_id": ticket_id, "review_note": body.review_note},
    )
    log_action(
        "REVIEW",
        f"{ticket_id} ({ev['display_plate']}) -> {body.action} | status={ev['status']} | fee=PKR {ev['fee_pkr']:,}",
        tone="ok" if ev["beacon"] == "GREEN" else "alert",
    )
    return attach_presigned(ev)


@router.get("/verify/{ticket_id}")
def verify_ticket(ticket_id: str) -> dict[str, Any]:
    ev = db.get_weigh_event_global(ticket_id)
    if not ev:
        raise HTTPException(status_code=404, detail=f"Ticket {ticket_id} not found")
    settings = db.get_settings(ev["kanta_id"]) or {}
    out = attach_presigned(ev)
    out["kanta_name"] = settings.get("name", ev["kanta_id"])
    out["kanta_location"] = settings.get("location", "")
    return out


@router.get("/qr/{ticket_id}")
def qr_ticket(ticket_id: str, request: Request) -> Response:
    verify_url = f"{resolve_base_url(request)}/verify/{ticket_id}"
    img = qrcode.make(verify_url)
    buf = BytesIO()
    img.save(buf, format="PNG")
    return Response(content=buf.getvalue(), media_type="image/png")


@router.get("/demo/samples")
def list_demo_samples() -> list[dict[str, str]]:
    return DEMO_SAMPLES


@router.get("/demo/samples/{name}")
def get_demo_sample(name: str):
    safe = "".join(c for c in name.upper() if c.isalnum() or c == "-")
    path = SAMPLE_IMAGES_DIR / f"{safe}.jpg"
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Sample plate not found")
    return FileResponse(path, media_type="image/jpeg")
