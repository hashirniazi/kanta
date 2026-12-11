from datetime import datetime
from typing import Any

from app.config import now_pkt


def determine_shift(settings: dict[str, Any], current_dt: datetime | None = None) -> str:
    mode = str(settings.get("active_shift_mode", "AUTO")).upper()
    if mode in ("DAY", "NIGHT"):
        return mode
    dt = current_dt or now_pkt()
    start_h = int(settings.get("night_start_hour", 22))
    end_h = int(settings.get("night_end_hour", 6))
    hour = dt.hour
    if start_h > end_h:
        return "NIGHT" if (hour >= start_h or hour < end_h) else "DAY"
    return "NIGHT" if (start_h <= hour < end_h) else "DAY"


def _make_flag(
    code: str,
    severity: str,
    message_en: str,
    message_roman: str,
    message_ur: str,
) -> dict[str, str]:
    return {
        "code": code,
        "severity": severity,
        "message_en": message_en,
        "message_roman": message_roman,
        "message_ur": message_ur,
    }


def evaluate_weigh(
    plate_result: dict[str, Any],
    weight_kg: float,
    mode_requested: str,
    shift: str,
    settings: dict[str, Any],
    vehicle: dict[str, Any] | None,
    party: dict[str, Any] | None,
    open_ticket: dict[str, Any] | None,
) -> dict[str, Any]:
    flags: list[dict[str, str]] = []
    plate_key = plate_result.get("plate_key", "")
    display_plate = plate_result.get("display_plate", "UNREADABLE")
    conf = float(plate_result.get("confidence", 0.0))
    min_conf = float(settings.get("min_confidence_pct", 85.0))
    tare_drift_pct_limit = float(settings.get("tare_drift_pct", 8.0))
    rates = settings.get("rates", {}) or {}

    if not plate_key:
        flags.append(
            _make_flag(
                "PLATE_UNREADABLE",
                "HIGH",
                "Camera could not read a valid number plate.",
                "Camera number plate sahi parh nahi saka.",
                "کیمرہ واضح نمبر پلیٹ نہیں پڑھ سکا۔",
            )
        )
    elif conf < min_conf:
        flags.append(
            _make_flag(
                "LOW_CONFIDENCE",
                "HIGH",
                f"Rekognition confidence {conf:.1f}% is below threshold ({min_conf:.0f}%).",
                f"Plate confidence {conf:.1f}% kam hai (limit {min_conf:.0f}%).",
                f"نمبر پلیٹ کی شناخت کا اعتماد ({conf:.1f}%) کم ہے۔",
            )
        )

    if plate_key and vehicle is None:
        flags.append(
            _make_flag(
                "UNKNOWN_VEHICLE",
                "HIGH",
                f"Plate {display_plate} is not registered in the trusted yard fleet.",
                f"Gaari {display_plate} trusted fleet mein darj nahi hai.",
                f"گاڑی {display_plate} رجسٹرڈ فلیٹ میں موجود نہیں ہے۔",
            )
        )
    elif vehicle is not None and not vehicle.get("trusted", False):
        flags.append(
            _make_flag(
                "UNTRUSTED_VEHICLE",
                "HIGH",
                f"Plate {display_plate} is registered but 24h auto-pass is disabled.",
                f"Gaari {display_plate} ka auto-pass band hai.",
                f"گاڑی {display_plate} کا آٹو پاس فعال نہیں ہے۔",
            )
        )

    if shift == "NIGHT" and not settings.get("auto_pass_night", True):
        flags.append(
            _make_flag(
                "NIGHT_AUTO_PASS_DISABLED",
                "MEDIUM",
                "Night auto-pass is paused in yard settings; manual review required.",
                "Raat ka auto-pass settings mein band hai.",
                "رات کا آٹو پاس سیٹنگز میں عارضی طور پر بند ہے۔",
            )
        )

    vtype_key = (vehicle or {}).get("vehicle_type") or "bedford_6w"
    rate = rates.get(vtype_key) or next(iter(rates.values()), {
        "label_en": "6-Wheeler (Bedford / Mazda)",
        "first_weigh_pkr": 500,
        "second_weigh_pkr": 200,
        "night_surcharge_pkr": 100,
    })

    night_extra = int(rate.get("night_surcharge_pkr", 0)) if shift == "NIGHT" else 0
    mode_norm = (mode_requested or "AUTO").upper()
    baseline_tare = float((vehicle or {}).get("baseline_tare_kg") or 0.0)

    if mode_norm == "AUTO" and open_ticket is not None:
        weigh_stage = "SECOND"
        first_w = float(open_ticket.get("first_weight_kg", 0.0))
        gross_kg = round(max(first_w, weight_kg), 2)
        tare_kg = round(min(first_w, weight_kg), 2)
        net_kg = round(gross_kg - tare_kg, 2)
        fee_pkr = int(rate.get("second_weigh_pkr", 0))
        paired_ticket_id = open_ticket.get("ticket_id")

        if baseline_tare > 0:
            drift_pct = abs(tare_kg - baseline_tare) / baseline_tare * 100.0
            if drift_pct > tare_drift_pct_limit:
                diff = tare_kg - baseline_tare
                sign = "+" if diff >= 0 else ""
                flags.append(
                    _make_flag(
                        "TARE_DRIFT",
                        "HIGH",
                        f"Empty tare {tare_kg:,.0f} kg differs {sign}{diff:,.0f} kg ({drift_pct:.1f}%) from baseline {baseline_tare:,.0f} kg.",
                        f"Khali wazan {tare_kg:,.0f} kg baseline ({baseline_tare:,.0f} kg) se {sign}{diff:,.0f} kg mukhtalif hai.",
                        f"خالی وزن ({tare_kg:,.0f} کلو) طے شدہ وزن ({baseline_tare:,.0f} کلو) سے {drift_pct:.1f}% مختلف ہے۔",
                    )
                )
    elif mode_norm == "AUTO":
        weigh_stage = "FIRST"
        gross_kg = round(weight_kg, 2)
        tare_kg = 0.0
        net_kg = 0.0
        fee_pkr = int(rate.get("first_weigh_pkr", 500)) + night_extra
        paired_ticket_id = None

        # Only check tare drift on 1st weigh if weight is near empty baseline band (±25%)
        # so loaded-first trucks are not misclassified as empty tare anomalies.
        if baseline_tare > 0 and abs(weight_kg - baseline_tare) / baseline_tare <= 0.25:
            drift_pct = abs(weight_kg - baseline_tare) / baseline_tare * 100.0
            if drift_pct > tare_drift_pct_limit:
                diff = weight_kg - baseline_tare
                sign = "+" if diff >= 0 else ""
                flags.append(
                    _make_flag(
                        "TARE_DRIFT",
                        "HIGH",
                        f"Empty tare {weight_kg:,.0f} kg differs {sign}{diff:,.0f} kg ({drift_pct:.1f}%) from baseline {baseline_tare:,.0f} kg.",
                        f"Khali wazan {weight_kg:,.0f} kg baseline ({baseline_tare:,.0f} kg) se {sign}{diff:,.0f} kg mukhtalif hai.",
                        f"خالی وزن ({weight_kg:,.0f} کلو) طے شدہ وزن ({baseline_tare:,.0f} کلو) سے {drift_pct:.1f}% مختلف ہے۔",
                    )
                )
    else:
        weigh_stage = "SINGLE"
        gross_kg = round(weight_kg, 2)
        tare_kg = 0.0
        net_kg = round(weight_kg, 2)
        fee_pkr = int(rate.get("first_weigh_pkr", 500)) + night_extra
        paired_ticket_id = None

    if party is not None and fee_pkr > 0:
        cur_bal = float(party.get("balance_pkr", 0.0))
        limit = float(party.get("credit_limit_pkr", 0.0))
        if cur_bal + fee_pkr > limit:
            flags.append(
                _make_flag(
                    "CREDIT_LIMIT_EXCEEDED",
                    "HIGH",
                    f"Khata balance PKR {cur_bal:,.0f} + fee PKR {fee_pkr:,} exceeds credit limit PKR {limit:,.0f}.",
                    f"Khata balance PKR {cur_bal:,.0f} + fee {fee_pkr:,} limit PKR {limit:,.0f} se barh gaya hai.",
                    f"کھاتہ بیلنس ({cur_bal:,.0f}) + فیس ({fee_pkr:,}) کریڈٹ حد ({limit:,.0f}) سے تجاوز کر گیا ہے۔",
                )
            )

    if flags:
        status = "PENDING_REVIEW"
        beacon = "RED"
        payment_type = "NONE"
        is_open = False
        should_alert = True
    else:
        beacon = "GREEN"
        payment_type = "KHATA"
        should_alert = False
        if weigh_stage == "FIRST":
            status = "OPEN_FIRST_WEIGH"
            is_open = True
        else:
            status = "RECORDED_KHATA"
            is_open = False

    return {
        "weigh_stage": weigh_stage,
        "paired_ticket_id": paired_ticket_id,
        "gross_kg": gross_kg,
        "tare_kg": tare_kg,
        "net_kg": net_kg,
        "fee_pkr": fee_pkr,
        "vehicle_type": vtype_key if vehicle else None,
        "vehicle_type_label": rate.get("label_en", vtype_key) if vehicle else "Unregistered",
        "flags": flags,
        "status": status,
        "beacon": beacon,
        "payment_type": payment_type,
        "is_open": is_open,
        "should_alert": should_alert,
    }
