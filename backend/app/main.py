from contextlib import asynccontextmanager
from io import BytesIO
import time
from typing import Any
import uuid

from fastapi import FastAPI, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
import qrcode

from app.aws_clients import (
    detect_text_from_s3,
    presigned_get_url,
    publish_alert,
    upload_bytes,
)
from app.config import (
    AWS_REGION,
    DDB_PREFIX,
    FRONTEND_DIST,
    PUBLIC_BASE_URL,
    SAMPLE_IMAGES_DIR,
    S3_BUCKET,
    SNS_TOPIC_ARN,
    format_pkt,
    now_utc_iso,
)
from app.db import KantaDB
from app.logger import log_action, log_startup, log_weigh_event
from app.models import (
    PartyCreateIn,
    PartyUpdateIn,
    PaymentIn,
    RatesReplaceIn,
    ResolveWeighIn,
    SettingsPatchIn,
    VehicleCreateIn,
    VehicleUpdateIn,
    WhatsAppConfirmIn,
)
from app.pdf_parchi import build_parchi_pdf
from app.plates import normalize_plate, parse_plate_detections
from app.rules import determine_shift, evaluate_weigh, get_rate_fee
from app.whatsapp import format_whatsapp_khata

db = KantaDB()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    log_startup(AWS_REGION, S3_BUCKET, DDB_PREFIX, SNS_TOPIC_ARN)
    yield


app = FastAPI(title="Kanta Weighbridge API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _resolve_base_url(request: Request) -> str:
    if PUBLIC_BASE_URL:
        return PUBLIC_BASE_URL
    host = request.headers.get("host", "localhost:8000")
    proto = (
        request.headers.get("cloudfront-forwarded-proto")
        or request.headers.get("x-forwarded-proto")
        or ("https" if "cloudfront.net" in host else request.url.scheme)
    )
    return f"{proto}://{host}"


def _attach_presigned(event: dict[str, Any]) -> dict[str, Any]:
    out = dict(event)
    out["photo_url"] = presigned_get_url(out.get("s3_photo_key", ""))
    out["pdf_url"] = presigned_get_url(out.get("s3_pdf_key", ""))
    return out


def _require_settings(kanta_id: str) -> dict[str, Any]:
    settings = db.get_settings(kanta_id)
    if not settings:
        raise HTTPException(status_code=404, detail=f"Kanta {kanta_id} not found")
    return settings


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "mode": "aws-live",
        "region": AWS_REGION,
        "s3_bucket": S3_BUCKET,
        "ddb_prefix": DDB_PREFIX,
        "sns_configured": bool(SNS_TOPIC_ARN),
        "timestamp_pkt": format_pkt(),
    }


@app.get("/api/kantas")
def list_kantas() -> list[dict[str, Any]]:
    kantas = db.list_kantas()
    for k in kantas:
        k["current_shift"] = determine_shift(k)
    return kantas


@app.get("/api/kantas/{kanta_id}/settings")
def get_settings(kanta_id: str) -> dict[str, Any]:
    s = _require_settings(kanta_id)
    s["current_shift"] = determine_shift(s)
    return s


@app.patch("/api/kantas/{kanta_id}/settings")
def patch_settings(kanta_id: str, body: SettingsPatchIn) -> dict[str, Any]:
    _require_settings(kanta_id)
    updated = db.update_settings(kanta_id, body.model_dump(exclude_none=True))
    updated["current_shift"] = determine_shift(updated)
    db.write_audit(
        kanta_id,
        "SETTINGS_UPDATED",
        f"Updated settings ({', '.join(body.model_dump(exclude_none=True).keys())})",
        actor="owner",
        metadata=body.model_dump(exclude_none=True),
    )
    log_action("SETTINGS", f"{kanta_id} updated: {body.model_dump(exclude_none=True)}", tone="info")
    return updated


@app.put("/api/kantas/{kanta_id}/rates")
def replace_rates(kanta_id: str, body: RatesReplaceIn) -> dict[str, Any]:
    _require_settings(kanta_id)
    rates_dict = {k: v.model_dump() for k, v in body.rates.items()}
    updated = db.update_settings(kanta_id, {"rates": rates_dict})
    db.write_audit(
        kanta_id,
        "RATES_UPDATED",
        f"Updated rate list ({len(rates_dict)} vehicle classes)",
        actor="owner",
    )
    log_action("RATES", f"{kanta_id} rate list updated ({len(rates_dict)} classes)", tone="warn")
    return updated


@app.get("/api/kantas/{kanta_id}/beacon")
def get_beacon(kanta_id: str) -> dict[str, Any]:
    s = _require_settings(kanta_id)
    pending_count = sum(1 for e in db.list_weigh_events(kanta_id) if e.get("status") == "PENDING_REVIEW")
    beacon = s.get("last_beacon") or {
        "beacon": "GREEN",
        "ticket_id": "-",
        "display_plate": "READY",
        "party_name": s.get("name", kanta_id),
        "net_kg": 0,
        "gross_kg": 0,
        "fee_pkr": 0,
        "status": "IDLE",
        "timestamp_pkt": format_pkt(),
        "flags": [],
    }
    return {
        "kanta_id": kanta_id,
        "kanta_name": s.get("name", kanta_id),
        "location": s.get("location", ""),
        "current_shift": determine_shift(s),
        "pending_review_count": pending_count,
        "last_beacon": beacon,
    }


@app.get("/api/kantas/{kanta_id}/audit")
def get_audit(kanta_id: str, limit: int = 100) -> list[dict[str, Any]]:
    _require_settings(kanta_id)
    return db.list_audit(kanta_id, limit=min(max(limit, 1), 200))


# ---- Parties & Inline Vehicles (Khata) ----
@app.get("/api/kantas/{kanta_id}/parties")
def list_parties(kanta_id: str) -> dict[str, Any]:
    _require_settings(kanta_id)
    parties = db.list_parties(kanta_id)
    vehicles = db.list_vehicles(kanta_id)
    by_party: dict[str, list[dict[str, Any]]] = {}
    for v in vehicles:
        by_party.setdefault(v.get("party_id", ""), []).append(v)

    total_balance = 0
    total_limit = 0
    for p in parties:
        p["vehicles"] = by_party.get(p["party_id"], [])
        total_balance += int(round(float(p.get("balance_pkr", 0))))
        total_limit += int(round(float(p.get("credit_limit_pkr", 0))))

    trusted_count = sum(1 for v in vehicles if v.get("trusted"))
    return {
        "parties": parties,
        "kpis": {
            "party_count": len(parties),
            "vehicle_count": len(vehicles),
            "trusted_vehicle_count": trusted_count,
            "total_balance_pkr": total_balance,
            "total_credit_limit_pkr": total_limit,
        },
    }


@app.post("/api/kantas/{kanta_id}/parties", status_code=201)
def create_party(kanta_id: str, body: PartyCreateIn) -> dict[str, Any]:
    _require_settings(kanta_id)
    try:
        party, vehicles = db.create_party_with_vehicles(
            kanta_id=kanta_id,
            name=body.name,
            phone=body.phone,
            credit_limit_pkr=body.credit_limit_pkr,
            notes=body.notes,
            vehicles_in=[v.model_dump() for v in body.vehicles],
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except FileExistsError as exc:
        raise HTTPException(status_code=409, detail=str(exc))

    party["vehicles"] = vehicles
    db.write_audit(
        kanta_id,
        "PARTY_CREATED",
        f"Added party '{party['name']}' with {len(vehicles)} vehicle(s)",
        actor="owner",
        metadata={"party_id": party["party_id"], "plates": [v["display_plate"] for v in vehicles]},
    )
    log_action(
        "KHATA+",
        f"Created '{party['name']}' ({party['phone']}) with {len(vehicles)} vehicle(s): {[v['display_plate'] for v in vehicles]}",
        tone="ok",
    )
    return party


@app.patch("/api/kantas/{kanta_id}/parties/{party_id}")
def update_party(kanta_id: str, party_id: str, body: PartyUpdateIn) -> dict[str, Any]:
    party = db.get_party(kanta_id, party_id)
    if not party:
        raise HTTPException(status_code=404, detail="Party not found")
    patch = body.model_dump(exclude_none=True)
    for k, v in patch.items():
        party[k] = v
    db.put_party(party)
    db.write_audit(kanta_id, "PARTY_UPDATED", f"Updated party {party['name']}", actor="owner", metadata=patch)
    party["vehicles"] = [v for v in db.list_vehicles(kanta_id) if v.get("party_id") == party_id]
    return party


@app.delete("/api/kantas/{kanta_id}/parties/{party_id}")
def delete_party(kanta_id: str, party_id: str) -> dict[str, str]:
    party = db.get_party(kanta_id, party_id)
    if not party:
        raise HTTPException(status_code=404, detail="Party not found")
    db.delete_party(kanta_id, party_id)
    db.write_audit(kanta_id, "PARTY_DELETED", f"Deleted party {party['name']} and vehicles", actor="owner")
    log_action("KHATA-", f"Deleted party '{party['name']}' ({party_id})", tone="warn")
    return {"status": "deleted"}


@app.post("/api/kantas/{kanta_id}/parties/{party_id}/vehicles", status_code=201)
def add_vehicle(kanta_id: str, party_id: str, body: VehicleCreateIn) -> dict[str, Any]:
    _require_settings(kanta_id)
    party = db.get_party(kanta_id, party_id)
    if not party:
        raise HTTPException(status_code=404, detail="Party not found")
    pkey, display = normalize_plate(body.plate)
    if not pkey:
        raise HTTPException(status_code=400, detail="Invalid plate number")
    if db.get_vehicle(kanta_id, pkey):
        raise HTTPException(status_code=409, detail=f"Plate {display} already registered at {kanta_id}")
    vehicle = {
        "kanta_id": kanta_id,
        "plate_key": pkey,
        "display_plate": display,
        "party_id": party_id,
        "vehicle_type": body.vehicle_type,
        "baseline_tare_kg": float(body.baseline_tare_kg or 0.0),
        "trusted": bool(body.trusted),
        "created_at": now_utc_iso(),
    }
    db.put_vehicle(vehicle)
    db.write_audit(
        kanta_id,
        "VEHICLE_ADDED",
        f"Registered {display} ({body.vehicle_type}) under {party['name']}",
        actor="owner",
    )
    log_action("FLEET+", f"Registered {display} -> {party['name']} (trusted={vehicle['trusted']})", tone="ok")
    return vehicle


@app.patch("/api/kantas/{kanta_id}/vehicles/{plate_key}")
def update_vehicle(kanta_id: str, plate_key: str, body: VehicleUpdateIn) -> dict[str, Any]:
    vehicle = db.get_vehicle(kanta_id, plate_key.upper())
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")
    patch = body.model_dump(exclude_none=True)
    if "plate" in patch:
        new_key, new_disp = normalize_plate(patch.pop("plate"))
        if not new_key:
            raise HTTPException(status_code=400, detail="Invalid plate")
        if new_key != vehicle["plate_key"]:
            if db.get_vehicle(kanta_id, new_key):
                raise HTTPException(status_code=409, detail=f"Plate {new_disp} already exists")
            db.delete_vehicle(kanta_id, vehicle["plate_key"])
            vehicle["plate_key"] = new_key
        vehicle["display_plate"] = new_disp
    for k, v in patch.items():
        vehicle[k] = v
    db.put_vehicle(vehicle)
    db.write_audit(
        kanta_id,
        "VEHICLE_UPDATED",
        f"Updated vehicle {vehicle['display_plate']} (trusted={vehicle.get('trusted')})",
        actor="owner",
    )
    log_action("FLEET", f"Updated {vehicle['display_plate']}: {patch}", tone="info")
    return vehicle


@app.delete("/api/kantas/{kanta_id}/vehicles/{plate_key}")
def delete_vehicle(kanta_id: str, plate_key: str) -> dict[str, str]:
    key = plate_key.upper()
    vehicle = db.get_vehicle(kanta_id, key)
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")
    db.delete_vehicle(kanta_id, key)
    db.write_audit(kanta_id, "VEHICLE_DELETED", f"Removed vehicle {vehicle['display_plate']}", actor="owner")
    return {"status": "deleted"}


@app.post("/api/kantas/{kanta_id}/parties/{party_id}/payments")
def post_payment(kanta_id: str, party_id: str, body: PaymentIn) -> dict[str, Any]:
    _require_settings(kanta_id)
    updated = db.record_payment(kanta_id, party_id, body.amount_pkr, body.note)
    if not updated:
        raise HTTPException(status_code=404, detail="Party not found")
    db.write_audit(
        kanta_id,
        "PAYMENT_RECEIVED",
        f"Recorded PKR {body.amount_pkr:,} payment for {updated['name']} (new balance PKR {int(updated['balance_pkr']):,})",
        actor="owner",
        metadata={"party_id": party_id, "amount_pkr": body.amount_pkr, "note": body.note},
    )
    log_action(
        "WASOOLI",
        f"{updated['name']} paid PKR {body.amount_pkr:,} -> Balance now PKR {int(updated['balance_pkr']):,}",
        tone="ok",
    )
    updated["vehicles"] = [v for v in db.list_vehicles(kanta_id) if v.get("party_id") == party_id]
    return updated


@app.get("/api/kantas/{kanta_id}/parties/{party_id}/whatsapp-preview")
def whatsapp_preview(kanta_id: str, party_id: str, lang: str = "roman") -> dict[str, str]:
    settings = _require_settings(kanta_id)
    party = db.get_party(kanta_id, party_id)
    if not party:
        raise HTTPException(status_code=404, detail="Party not found")
    events = db.list_weigh_events(kanta_id)
    return format_whatsapp_khata(settings.get("name", kanta_id), party, events, lang=lang)


@app.post("/api/kantas/{kanta_id}/parties/{party_id}/whatsapp-confirm")
def whatsapp_confirm(kanta_id: str, party_id: str, body: WhatsAppConfirmIn) -> dict[str, Any]:
    _require_settings(kanta_id)
    party = db.get_party(kanta_id, party_id)
    if not party:
        raise HTTPException(status_code=404, detail="Party not found")
    entry = db.write_audit(
        kanta_id,
        "WHATSAPP_CONFIRMED",
        f"Owner reviewed & confirmed {body.lang.upper()} WhatsApp statement for {party['name']}",
        actor="owner",
        metadata={"party_id": party_id, "lang": body.lang, "preview": body.message[:240]},
    )
    log_action("WHATSAPP", f"Owner confirmed {body.lang.upper()} khata dispatch -> {party['name']} ({party['phone']})", tone="ok")
    return {"status": "confirmed", "audit": entry}


# ---- Weigh Events, Capture & Review Queue ----
@app.get("/api/kantas/{kanta_id}/weigh-events")
def list_weigh_events(
    kanta_id: str,
    status: str | None = None,
    shift: str | None = None,
    party_id: str | None = None,
    open_only: bool = False,
    q: str | None = None,
) -> list[dict[str, Any]]:
    _require_settings(kanta_id)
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
        filtered.append(_attach_presigned(ev))
    return filtered


@app.get("/api/kantas/{kanta_id}/weigh-events/{ticket_id}")
def get_weigh_event(kanta_id: str, ticket_id: str) -> dict[str, Any]:
    ev = db.get_weigh_event(kanta_id, ticket_id)
    if not ev:
        raise HTTPException(status_code=404, detail="Ticket not found")
    return _attach_presigned(ev)


@app.post("/api/kantas/{kanta_id}/weigh")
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
    settings = _require_settings(kanta_id)

    if weight_kg <= 0:
        raise HTTPException(status_code=400, detail="Weight must be greater than 0 kg")

    if client_event_id:
        existing = db.find_by_client_event_id(kanta_id, client_event_id)
        if existing:
            return _attach_presigned(existing)

    image_bytes = await image.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Uploaded image is empty")

    ticket_id = db.next_ticket_id(kanta_id)
    base_url = _resolve_base_url(request)
    verify_url = f"{base_url}/verify/{ticket_id}"
    ts_pkt = format_pkt()
    shift = determine_shift(settings)

    s3_photo_key = f"snapshots/{kanta_id}/{ticket_id}_{uuid.uuid4().hex[:6]}.jpg"
    s3_photo_ms = upload_bytes(s3_photo_key, image_bytes, image.content_type or "image/jpeg")

    detections, rek_ms = detect_text_from_s3(s3_photo_key)

    vehicles = db.list_vehicles(kanta_id)
    known_keys = {v["plate_key"] for v in vehicles}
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
    pdf_s3_ms = upload_bytes(event["s3_pdf_key"], pdf_bytes, "application/pdf")
    _ = t_pdf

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
    db.update_beacon(
        kanta_id,
        {
            "beacon": event["beacon"],
            "ticket_id": ticket_id,
            "display_plate": event["display_plate"],
            "party_name": event["party_name"] or "Unassigned",
            "gross_kg": event["gross_kg"],
            "tare_kg": event["tare_kg"],
            "net_kg": event["net_kg"],
            "fee_pkr": event["fee_pkr"],
            "status": event["status"],
            "timestamp_pkt": ts_pkt,
            "flags": event["flags"],
        },
    )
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
    return _attach_presigned(event)


@app.post("/api/kantas/{kanta_id}/weigh-events/{ticket_id}/resolve")
def resolve_weigh_event(
    kanta_id: str,
    ticket_id: str,
    request: Request,
    body: ResolveWeighIn,
) -> dict[str, Any]:
    settings = _require_settings(kanta_id)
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
        "label_en": "6-Wheeler (Bedford / Mazda)",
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
                raise HTTPException(status_code=400, detail="Select a party before approving to Khata")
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
                ev["party_name"] = ev.get("party_name") or "Walk-In Cash"
            ev["status"] = "CASH_PAID"
            ev["payment_type"] = "CASH"
            ev["beacon"] = "GREEN"
            ev["is_open"] = False
            if ev.get("paired_ticket_id"):
                db.close_open_ticket(kanta_id, ev["paired_ticket_id"], ticket_id)

    ev["review_note"] = body.review_note or ""
    ev["reviewed_at_pkt"] = format_pkt()

    verify_url = ev.get("verify_url") or f"{_resolve_base_url(request)}/verify/{ticket_id}"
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
        db.update_beacon(
            kanta_id,
            {
                "beacon": ev["beacon"],
                "ticket_id": ticket_id,
                "display_plate": ev["display_plate"],
                "party_name": ev.get("party_name") or "Unassigned",
                "gross_kg": ev.get("gross_kg", 0),
                "tare_kg": ev.get("tare_kg", 0),
                "net_kg": ev.get("net_kg", 0),
                "fee_pkr": ev.get("fee_pkr", 0),
                "status": ev["status"],
                "timestamp_pkt": ev.get("timestamp_pkt", format_pkt()),
                "flags": [] if ev["beacon"] == "GREEN" else ev.get("flags", []),
            },
        )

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
    return _attach_presigned(ev)


@app.get("/api/verify/{ticket_id}")
def verify_ticket(ticket_id: str) -> dict[str, Any]:
    ev = db.get_weigh_event_global(ticket_id)
    if not ev:
        raise HTTPException(status_code=404, detail=f"Ticket {ticket_id} not found")
    settings = db.get_settings(ev["kanta_id"]) or {}
    out = _attach_presigned(ev)
    out["kanta_name"] = settings.get("name", ev["kanta_id"])
    out["kanta_location"] = settings.get("location", "")
    return out


@app.get("/api/qr/{ticket_id}")
def qr_ticket(ticket_id: str, request: Request) -> Response:
    verify_url = f"{_resolve_base_url(request)}/verify/{ticket_id}"
    img = qrcode.make(verify_url)
    buf = BytesIO()
    img.save(buf, format="PNG")
    return Response(content=buf.getvalue(), media_type="image/png")


@app.get("/api/demo/samples")
def list_demo_samples() -> list[dict[str, str]]:
    return [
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


@app.get("/api/demo/samples/{name}")
def get_demo_sample(name: str):
    safe = "".join(c for c in name.upper() if c.isalnum() or c == "-")
    path = SAMPLE_IMAGES_DIR / f"{safe}.jpg"
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Sample plate not found")
    return FileResponse(path, media_type="image/jpeg")


# ---- Static Built Frontend + SPA Fallback ----
if FRONTEND_DIST.is_dir():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def spa_fallback(full_path: str):
        if full_path.startswith("api/"):
            return JSONResponse({"detail": "Not found"}, status_code=404)
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST / "index.html")
