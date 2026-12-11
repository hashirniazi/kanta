from typing import Any

from fastapi import HTTPException, Request

from app.aws_clients import presigned_get_url
from app.config import PUBLIC_BASE_URL, format_pkt
from app.db import KantaDB

db = KantaDB()


def resolve_base_url(request: Request) -> str:
    if PUBLIC_BASE_URL:
        return PUBLIC_BASE_URL
    host = request.headers.get("host", "localhost:8000")
    proto = (
        request.headers.get("cloudfront-forwarded-proto")
        or request.headers.get("x-forwarded-proto")
        or ("https" if "cloudfront.net" in host else request.url.scheme)
    )
    return f"{proto}://{host}"


def attach_presigned(event: dict[str, Any]) -> dict[str, Any]:
    out = dict(event)
    out["photo_url"] = presigned_get_url(out.get("s3_photo_key", ""))
    out["pdf_url"] = presigned_get_url(out.get("s3_pdf_key", ""))
    return out


def require_settings(kanta_id: str) -> dict[str, Any]:
    settings = db.get_settings(kanta_id)
    if not settings:
        raise HTTPException(status_code=404, detail=f"Kanta {kanta_id} not found")
    return settings


def build_beacon_payload(event: dict[str, Any], clear_flags_on_green: bool = False) -> dict[str, Any]:
    flags = [] if (clear_flags_on_green and event.get("beacon") == "GREEN") else event.get("flags", [])
    return {
        "beacon": event.get("beacon", "GREEN"),
        "ticket_id": event.get("ticket_id", "-"),
        "display_plate": event.get("display_plate", "-"),
        "party_name": event.get("party_name") or "Unassigned",
        "gross_kg": event.get("gross_kg", 0),
        "tare_kg": event.get("tare_kg", 0),
        "net_kg": event.get("net_kg", 0),
        "fee_pkr": event.get("fee_pkr", 0),
        "status": event.get("status", "IDLE"),
        "timestamp_pkt": event.get("timestamp_pkt") or format_pkt(),
        "flags": flags,
    }
