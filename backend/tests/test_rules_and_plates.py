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
            "fee_pkr": 800,
        },
        "bedford_6w": {
            "label_en": "6-Wheeler (Bedford / Mazda)",
            "fee_pkr": 500,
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


def test_parse_punjab_irl_stacked_year_and_serial():
    detections = {
        "lines": [
            {"text": "LEB-09", "confidence": 94.4, "bbox": {"left": 0.48, "top": 0.78, "width": 0.12, "height": 0.06}},
            {"text": "6635", "confidence": 99.6, "bbox": {"left": 0.48, "top": 0.84, "width": 0.09, "height": 0.04}},
            {"text": "PUNJAB", "confidence": 90.0, "bbox": {"left": 0.44, "top": 0.87, "width": 0.04, "height": 0.01}},
        ],
        "words": [],
    }
    res = parse_plate_detections(detections)
    assert res["plate_key"] == "LEB6635"
    assert res["display_plate"] == "LEB-6635"

    detections_lep = {
        "lines": [
            {"text": "LEP 18", "confidence": 99.1, "bbox": {"left": 0.70, "top": 0.83, "width": 0.11, "height": 0.03}},
            {"text": "3525A", "confidence": 94.9, "bbox": {"left": 0.71, "top": 0.87, "width": 0.10, "height": 0.03}},
        ],
        "words": [],
    }
    res_lep = parse_plate_detections(detections_lep)
    assert res_lep["plate_key"] == "LEP3525A"
    assert res_lep["display_plate"] == "LEP-3525A"


def test_ignore_english_prose_in_non_plate_screenshot():
    detections = {
        "lines": [
            {"text": "Officer sign in", "confidence": 99.5, "bbox": {"left": 0.38, "top": 0.32, "width": 0.08, "height": 0.02}},
            {"text": "5 wrong passwords lock the account for 15 minutes.", "confidence": 98.8, "bbox": {"left": 0.39, "top": 0.64, "width": 0.20, "height": 0.01}},
        ],
        "words": [
            {"text": "Sign", "confidence": 99.0, "bbox": {"left": 0.48, "top": 0.58, "width": 0.03, "height": 0.018}},
            {"text": "in", "confidence": 99.2, "bbox": {"left": 0.45, "top": 0.32, "width": 0.01, "height": 0.022}},
            {"text": "5", "confidence": 98.5, "bbox": {"left": 0.39, "top": 0.64, "width": 0.01, "height": 0.014}},
            {"text": "15", "confidence": 98.5, "bbox": {"left": 0.55, "top": 0.64, "width": 0.02, "height": 0.014}},
        ],
    }
    res = parse_plate_detections(detections)
    assert res["plate_key"] == ""
    assert res["display_plate"] == "UNREADABLE"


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


def test_clean_first_and_second_weigh_pairing_flat_fee():
    plate_res = {"plate_key": "ICT902", "display_plate": "ICT-902", "confidence": 98.0}
    vehicle = {"plate_key": "ICT902", "vehicle_type": "dumper_10w", "baseline_tare_kg": 6400, "trusted": True}
    party = {"party_id": "PTY-1", "credit_limit_pkr": 25000, "balance_pkr": 1000}

    # Flat weigh fee applies regardless of NIGHT shift (no night surcharge)
    r1 = evaluate_weigh(plate_res, 28450, "AUTO", "NIGHT", SAMPLE_SETTINGS, vehicle, party, open_ticket=None)
    assert r1["beacon"] == "GREEN"
    assert r1["status"] == "OPEN_FIRST_WEIGH"
    assert r1["fee_pkr"] == 800
    assert r1["flags"] == []

    # Second weigh-out closes pair; 0 additional fee (included in single weigh cost)
    open_t = {"ticket_id": "KNT01-1005", "first_weight_kg": 28450}
    r2 = evaluate_weigh(plate_res, 6450, "AUTO", "NIGHT", SAMPLE_SETTINGS, vehicle, party, open_ticket=open_t)
    assert r2["beacon"] == "GREEN"
    assert r2["status"] == "RECORDED_KHATA"
    assert r2["weigh_stage"] == "SECOND"
    assert r2["gross_kg"] == 28450
    assert r2["tare_kg"] == 6450
    assert r2["net_kg"] == 22000
    assert r2["fee_pkr"] == 0


def test_tare_drift_flagged():
    plate_res = {"plate_key": "ICT902", "display_plate": "ICT-902", "confidence": 97.0}
    vehicle = {"plate_key": "ICT902", "vehicle_type": "dumper_10w", "baseline_tare_kg": 6400, "trusted": True}
    party = {"party_id": "PTY-1", "credit_limit_pkr": 25000, "balance_pkr": 0}
    open_t = {"ticket_id": "KNT01-1005", "first_weight_kg": 28450}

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


def test_health_endpoint_includes_instance_identity(monkeypatch):
    from fastapi.testclient import TestClient
    from app import config
    from app.main import app
    import app.routers.kantas as kantas_router

    config.get_instance_identity.cache_clear()
    monkeypatch.setattr(
        kantas_router,
        "get_instance_identity",
        lambda: {"instance_id": "local-dev", "availability_zone": "local"},
    )
    client = TestClient(app)
    resp = client.get("/api/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert isinstance(body["instance_id"], str) and body["instance_id"]
    assert isinstance(body["availability_zone"], str) and body["availability_zone"]
