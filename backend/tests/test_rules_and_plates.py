from datetime import datetime, timedelta, timezone

from app.plates import normalize_plate, parse_plate_detections
from app.rules import determine_shift, evaluate_weigh

PKT = timezone(timedelta(hours=5))

SAMPLE_SETTINGS = {
    "kanta_id": "KNT-01",
    "night_start_hour": 22,
    "night_end_hour": 6,
    "auto_pass_night": True,
    "active_shift_mode": "AUTO",
    "min_confidence_pct": 85.0,
    "tare_drift_pct": 8.0,
    "rates": {
        "dumper_10w": {
            "label_en": "10-Wheeler Dumper",
            "first_weigh_pkr": 800,
            "second_weigh_pkr": 300,
            "night_surcharge_pkr": 150,
            "default_tare_kg": 6400,
        },
        "bedford_6w": {
            "label_en": "6-Wheeler (Bedford / Mazda)",
            "first_weigh_pkr": 500,
            "second_weigh_pkr": 200,
            "night_surcharge_pkr": 100,
            "default_tare_kg": 4800,
        },
    },
}


def test_normalize_plate_strips_province_and_preserves_ict():
    assert normalize_plate("ISLAMABAD ICT-902") == ("ICT902", "ICT-902")
    assert normalize_plate("PUNJAB LES 4421") == ("LES4421", "LES-4421")
    assert normalize_plate("LEA-19-4421") == ("LEA194421", "LEA-19-4421")
    assert normalize_plate("KHYBER PAKHTUNKHWA KPK 884") == ("KPK884", "KPK-884")


def test_parse_two_line_stacked_plate():
    detections = {
        "lines": [
            {"text": "ISLAMABAD", "confidence": 99.0, "bbox": {"left": 0.3, "top": 0.1, "width": 0.4, "height": 0.08}},
            {"text": "ICT", "confidence": 96.5, "bbox": {"left": 0.4, "top": 0.25, "width": 0.2, "height": 0.12}},
            {"text": "902", "confidence": 97.2, "bbox": {"left": 0.41, "top": 0.40, "width": 0.18, "height": 0.12}},
        ],
        "words": [],
    }
    res = parse_plate_detections(detections)
    assert res["plate_key"] == "ICT902"
    assert res["display_plate"] == "ICT-902"
    assert res["confidence"] == 96.5


def test_parse_prefers_known_fleet_plate():
    detections = {
        "lines": [
            {"text": "TRK-99", "confidence": 99.0, "bbox": {"left": 0.1, "top": 0.1, "width": 0.2, "height": 0.05}},
            {"text": "ICT-902", "confidence": 94.0, "bbox": {"left": 0.3, "top": 0.4, "width": 0.3, "height": 0.15}},
        ],
        "words": [],
    }
    res = parse_plate_detections(detections, known_plate_keys={"ICT902"})
    assert res["plate_key"] == "ICT902"


def test_determine_shift_auto_post_10pm():
    late = datetime(2026, 12, 11, 23, 15, tzinfo=PKT)
    early = datetime(2026, 12, 11, 14, 0, tzinfo=PKT)
    assert determine_shift(SAMPLE_SETTINGS, late) == "NIGHT"
    assert determine_shift(SAMPLE_SETTINGS, early) == "DAY"


def test_clean_first_and_second_weigh_pairing_with_night_surcharge():
    plate_res = {"plate_key": "ICT902", "display_plate": "ICT-902", "confidence": 98.0}
    vehicle = {"plate_key": "ICT902", "vehicle_type": "dumper_10w", "baseline_tare_kg": 6400, "trusted": True}
    party = {"party_id": "PTY-1", "credit_limit_pkr": 25000, "balance_pkr": 1000}

    # Loaded first weigh (28,450 kg vs baseline 6,400 kg) must NOT false-trigger TARE_DRIFT
    r1 = evaluate_weigh(plate_res, 28450, "AUTO", "NIGHT", SAMPLE_SETTINGS, vehicle, party, open_ticket=None)
    assert r1["beacon"] == "GREEN"
    assert r1["status"] == "OPEN_FIRST_WEIGH"
    assert r1["fee_pkr"] == 950  # 800 + 150 night surcharge
    assert r1["flags"] == []

    # Second weigh empty (6,450 kg -> 0.78% drift, within 8%) closes pair cleanly
    open_t = {"ticket_id": "KNT01-1005", "first_weight_kg": 28450}
    r2 = evaluate_weigh(plate_res, 6450, "AUTO", "NIGHT", SAMPLE_SETTINGS, vehicle, party, open_ticket=open_t)
    assert r2["beacon"] == "GREEN"
    assert r2["status"] == "RECORDED_KHATA"
    assert r2["weigh_stage"] == "SECOND"
    assert r2["gross_kg"] == 28450
    assert r2["tare_kg"] == 6450
    assert r2["net_kg"] == 22000
    assert r2["fee_pkr"] == 300


def test_tare_drift_flagged():
    plate_res = {"plate_key": "ICT902", "display_plate": "ICT-902", "confidence": 97.0}
    vehicle = {"plate_key": "ICT902", "vehicle_type": "dumper_10w", "baseline_tare_kg": 6400, "trusted": True}
    party = {"party_id": "PTY-1", "credit_limit_pkr": 25000, "balance_pkr": 0}
    open_t = {"ticket_id": "KNT01-1005", "first_weight_kg": 28450}

    # Empty return 7,300 kg is +14.06% vs 6,400 kg -> must flag TARE_DRIFT
    res = evaluate_weigh(plate_res, 7300, "AUTO", "DAY", SAMPLE_SETTINGS, vehicle, party, open_ticket=open_t)
    assert res["beacon"] == "RED"
    assert res["status"] == "PENDING_REVIEW"
    assert any(f["code"] == "TARE_DRIFT" for f in res["flags"])


def test_credit_limit_and_unknown_vehicle_and_low_confidence():
    vehicle = {"plate_key": "RIK771", "vehicle_type": "bedford_6w", "baseline_tare_kg": 4800, "trusted": True}
    party = {"party_id": "PTY-M", "credit_limit_pkr": 2000, "balance_pkr": 1900}

    res_credit = evaluate_weigh(
        {"plate_key": "RIK771", "display_plate": "RIK-771", "confidence": 95.0},
        14000,
        "SINGLE",
        "DAY",
        SAMPLE_SETTINGS,
        vehicle,
        party,
        None,
    )
    assert res_credit["beacon"] == "RED"
    assert any(f["code"] == "CREDIT_LIMIT_EXCEEDED" for f in res_credit["flags"])

    res_unk = evaluate_weigh(
        {"plate_key": "KPK884", "display_plate": "KPK-884", "confidence": 72.0},
        12000,
        "AUTO",
        "NIGHT",
        SAMPLE_SETTINGS,
        None,
        None,
        None,
    )
    codes = {f["code"] for f in res_unk["flags"]}
    assert "UNKNOWN_VEHICLE" in codes
    assert "LOW_CONFIDENCE" in codes
    assert res_unk["beacon"] == "RED"
