from typing import Any

from fastapi import APIRouter

from app.config import AWS_REGION, DDB_PREFIX, S3_BUCKET, SNS_TOPIC_ARN, format_pkt, get_instance_identity
from app.deps import db, require_settings
from app.logger import log_action
from app.models import RatesReplaceIn, SettingsPatchIn
from app.rules import determine_shift

router = APIRouter(prefix="/api", tags=["kantas"])


@router.get("/health")
def health() -> dict[str, Any]:
    ident = get_instance_identity()
    return {
        "status": "ok",
        "mode": "aws-live",
        "region": AWS_REGION,
        "s3_bucket": S3_BUCKET,
        "ddb_prefix": DDB_PREFIX,
        "sns_configured": bool(SNS_TOPIC_ARN),
        "instance_id": ident["instance_id"],
        "availability_zone": ident["availability_zone"],
        "timestamp_pkt": format_pkt(),
    }


@router.get("/kantas")
def list_kantas() -> list[dict[str, Any]]:
    kantas = db.list_kantas()
    for k in kantas:
        k["current_shift"] = determine_shift(k)
    return kantas


@router.get("/kantas/{kanta_id}/settings")
def get_settings(kanta_id: str) -> dict[str, Any]:
    s = require_settings(kanta_id)
    s["current_shift"] = determine_shift(s)
    return s


@router.patch("/kantas/{kanta_id}/settings")
def patch_settings(kanta_id: str, body: SettingsPatchIn) -> dict[str, Any]:
    require_settings(kanta_id)
    patch = body.model_dump(exclude_none=True)
    updated = db.update_settings(kanta_id, patch)
    updated["current_shift"] = determine_shift(updated)
    db.write_audit(
        kanta_id,
        "SETTINGS_UPDATED",
        f"Updated settings ({', '.join(patch.keys())})",
        actor="owner",
        metadata=patch,
    )
    log_action("SETTINGS", f"{kanta_id} updated: {patch}", tone="info")
    return updated


@router.put("/kantas/{kanta_id}/rates")
def replace_rates(kanta_id: str, body: RatesReplaceIn) -> dict[str, Any]:
    require_settings(kanta_id)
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


@router.get("/kantas/{kanta_id}/beacon")
def get_beacon(kanta_id: str) -> dict[str, Any]:
    s = require_settings(kanta_id)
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


@router.get("/kantas/{kanta_id}/audit")
def get_audit(kanta_id: str, limit: int = 100) -> list[dict[str, Any]]:
    require_settings(kanta_id)
    return db.list_audit(kanta_id, limit=min(max(limit, 1), 200))
