from typing import Any

from fastapi import APIRouter, HTTPException

from app.config import now_utc_iso
from app.deps import db, require_settings
from app.logger import log_action
from app.models import (
    PartyCreateIn,
    PartyUpdateIn,
    PaymentIn,
    VehicleCreateIn,
    VehicleUpdateIn,
    WhatsAppConfirmIn,
)
from app.plates import normalize_plate
from app.whatsapp import format_whatsapp_khata

router = APIRouter(prefix="/api", tags=["parties"])


@router.get("/kantas/{kanta_id}/parties")
def list_parties(kanta_id: str) -> dict[str, Any]:
    require_settings(kanta_id)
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


@router.post("/kantas/{kanta_id}/parties", status_code=201)
def create_party(kanta_id: str, body: PartyCreateIn) -> dict[str, Any]:
    require_settings(kanta_id)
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


@router.patch("/kantas/{kanta_id}/parties/{party_id}")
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


@router.delete("/kantas/{kanta_id}/parties/{party_id}")
def delete_party(kanta_id: str, party_id: str) -> dict[str, str]:
    party = db.get_party(kanta_id, party_id)
    if not party:
        raise HTTPException(status_code=404, detail="Party not found")
    db.delete_party(kanta_id, party_id)
    db.write_audit(kanta_id, "PARTY_DELETED", f"Deleted party {party['name']} and vehicles", actor="owner")
    log_action("KHATA-", f"Deleted party '{party['name']}' ({party_id})", tone="warn")
    return {"status": "deleted"}


@router.post("/kantas/{kanta_id}/parties/{party_id}/vehicles", status_code=201)
def add_vehicle(kanta_id: str, party_id: str, body: VehicleCreateIn) -> dict[str, Any]:
    require_settings(kanta_id)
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


@router.patch("/kantas/{kanta_id}/vehicles/{plate_key}")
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


@router.delete("/kantas/{kanta_id}/vehicles/{plate_key}")
def delete_vehicle(kanta_id: str, plate_key: str) -> dict[str, str]:
    key = plate_key.upper()
    vehicle = db.get_vehicle(kanta_id, key)
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")
    db.delete_vehicle(kanta_id, key)
    db.write_audit(kanta_id, "VEHICLE_DELETED", f"Removed vehicle {vehicle['display_plate']}", actor="owner")
    return {"status": "deleted"}


@router.post("/kantas/{kanta_id}/parties/{party_id}/payments")
def post_payment(kanta_id: str, party_id: str, body: PaymentIn) -> dict[str, Any]:
    require_settings(kanta_id)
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


@router.get("/kantas/{kanta_id}/parties/{party_id}/whatsapp-preview")
def whatsapp_preview(kanta_id: str, party_id: str, lang: str = "roman") -> dict[str, str]:
    settings = require_settings(kanta_id)
    party = db.get_party(kanta_id, party_id)
    if not party:
        raise HTTPException(status_code=404, detail="Party not found")
    events = db.list_weigh_events(kanta_id)
    return format_whatsapp_khata(settings.get("name", kanta_id), party, events, lang=lang)


@router.post("/kantas/{kanta_id}/parties/{party_id}/whatsapp-confirm")
def whatsapp_confirm(kanta_id: str, party_id: str, body: WhatsAppConfirmIn) -> dict[str, Any]:
    require_settings(kanta_id)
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
    log_action("WHATSAPP", f"Owner confirmed {body.lang.upper()} statement -> {party['name']} ({party['phone']})", tone="ok")
    return {"status": "confirmed", "audit": entry}
