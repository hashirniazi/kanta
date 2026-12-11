import argparse
from io import BytesIO
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFont

from app.aws_clients import upload_bytes
from app.config import S3_BUCKET, SAMPLE_IMAGES_DIR, format_pkt, now_utc_iso
from app.db import KantaDB
from app.pdf_parchi import build_parchi_pdf


DEFAULT_RATES: dict[str, dict[str, Any]] = {
    "pickup": {
        "label_en": "Pickup Truck",
        "label_roman": "Shehzore / Pickup",
        "label_ur": "شہزور / پک اپ",
        "fee_pkr": 200,
    },
    "tractor": {
        "label_en": "Tractor Trolley",
        "label_roman": "Tractor Trolley",
        "label_ur": "ٹریکٹر ٹرالی",
        "fee_pkr": 300,
    },
    "bedford_6w": {
        "label_en": "6-Wheeler Truck",
        "label_roman": "6-Wheeler (Bedford)",
        "label_ur": "6 ویلر (بیڈفورڈ)",
        "fee_pkr": 500,
    },
    "dumper_10w": {
        "label_en": "10-Wheeler Dumper",
        "label_roman": "10-Wheeler Dumper",
        "label_ur": "10 ویلر ڈمپر",
        "fee_pkr": 800,
    },
    "trailer_22w": {
        "label_en": "18/22-Wheeler Trailer",
        "label_roman": "18/22-Wheeler Trailer",
        "label_ur": "18/22 ویلر ٹریلر",
        "fee_pkr": 1200,
    },
}


def _find_bold_font(size: int):
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        "/usr/share/fonts/truetype/freefont/FreeSansBold.ttf",
    ]
    for path in candidates:
        if Path(path).is_file():
            return ImageFont.truetype(path, size=size)
    return ImageFont.load_default(size=size)


def render_plate_jpeg(plate_text: str, province_tag: str = "ISLAMABAD") -> bytes:
    w, h = 900, 420
    img = Image.new("RGB", (w, h), color=(24, 30, 38))
    draw = ImageDraw.Draw(img)

    # Outer plate frame
    px0, py0, px1, py1 = 60, 50, w - 60, h - 50
    draw.rounded_rectangle([px0, py0, px1, py1], radius=24, fill=(248, 250, 252), outline=(15, 23, 42), width=10)

    # Top province accent strip
    draw.rounded_rectangle([px0 + 10, py0 + 10, px1 - 10, py0 + 78], radius=14, fill=(22, 101, 52))
    font_small = _find_bold_font(34)
    font_plate = _find_bold_font(124)

    draw.text((w / 2, py0 + 44), province_tag, fill=(255, 255, 255), font=font_small, anchor="mm")
    draw.text((w / 2, py0 + 195), plate_text.upper(), fill=(10, 15, 25), font=font_plate, anchor="mm")

    font_tag = _find_bold_font(20)
    draw.text((w / 2, py1 - 24), "SYNTHETIC DEMO PLATE", fill=(100, 116, 139), font=font_tag, anchor="mm")

    buf = BytesIO()
    img.save(buf, format="JPEG", quality=92)
    return buf.getvalue()


def generate_sample_plates() -> dict[str, bytes]:
    SAMPLE_IMAGES_DIR.mkdir(parents=True, exist_ok=True)
    specs = [
        ("ICT-902", "ISLAMABAD"),
        ("LES-4421", "PUNJAB"),
        ("RIK-771", "PUNJAB"),
        ("KPK-884", "KHYBER PAKHTUNKHWA"),
        ("RAW-314", "PUNJAB"),
        ("TKA-518", "PUNJAB"),
        ("IDL-605", "ISLAMABAD"),
    ]
    out: dict[str, bytes] = {}
    for plate, prov in specs:
        data = render_plate_jpeg(plate, prov)
        (SAMPLE_IMAGES_DIR / f"{plate}.jpg").write_bytes(data)
        out[plate] = data
    return out


def _clear_kanta_tables(db: KantaDB) -> None:
    for tbl, keys in [
        (db.settings_tbl, ["kanta_id"]),
        (db.parties_tbl, ["kanta_id", "party_id"]),
        (db.vehicles_tbl, ["kanta_id", "plate_key"]),
        (db.events_tbl, ["kanta_id", "ticket_id"]),
        (db.audit_tbl, ["kanta_id", "log_id"]),
    ]:
        scan = tbl.scan()
        for item in scan.get("Items", []):
            tbl.delete_item(Key={k: item[k] for k in keys})


def seed(reset: bool = False) -> None:
    db = KantaDB()
    if reset:
        print("Clearing existing DynamoDB items in kanta-* tables...")
        _clear_kanta_tables(db)

    plates_jpg = generate_sample_plates()
    ts = format_pkt()
    utc = now_utc_iso()

    # Settings for 2 yards
    knt01 = {
        "kanta_id": "KNT-01",
        "name": "Rawat GT Road Station (Demo)",
        "location": "GT Road Industrial Corridor, Rawalpindi",
        "night_start_hour": 22,
        "night_end_hour": 6,
        "auto_pass_night": True,
        "active_shift_mode": "NIGHT",  # Highlights post-10 PM Rawalpindi/ISB automated night shift
        "min_confidence_pct": 85.0,
        "tare_drift_pct": 8.0,
        "ticket_seq": 1004,
        "rates": DEFAULT_RATES,
        "last_beacon": {
            "beacon": "GREEN",
            "ticket_id": "KNT01-1001",
            "display_plate": "ICT-902",
            "party_name": "Al-Madina Builders (Demo)",
            "gross_kg": 28450,
            "tare_kg": 6400,
            "net_kg": 22050,
            "fee_pkr": 800,
            "status": "RECORDED_KHATA",
            "timestamp_pkt": ts,
            "flags": [],
        },
    }
    knt02 = {
        "kanta_id": "KNT-02",
        "name": "Chakri Road Material Yard (Demo)",
        "location": "Chakri Interchange Road, Rural Rawalpindi",
        "night_start_hour": 22,
        "night_end_hour": 6,
        "auto_pass_night": True,
        "active_shift_mode": "DAY",
        "min_confidence_pct": 85.0,
        "tare_drift_pct": 8.0,
        "ticket_seq": 2001,
        "rates": DEFAULT_RATES,
        "last_beacon": {
            "beacon": "GREEN",
            "ticket_id": "KNT02-2001",
            "display_plate": "IDL-605",
            "party_name": "Soan Concrete Works (Demo)",
            "gross_kg": 18200,
            "tare_kg": 4800,
            "net_kg": 13400,
            "fee_pkr": 500,
            "status": "RECORDED_KHATA",
            "timestamp_pkt": ts,
            "flags": [],
        },
    }
    db.put_settings(knt01)
    db.put_settings(knt02)

    parties = [
        {
            "kanta_id": "KNT-01",
            "party_id": "PTY-ALMADINA",
            "name": "Al-Madina Builders (Demo)",
            "phone": "923000000101",
            "credit_limit_pkr": 25000,
            "balance_pkr": 4300,
            "notes": "Synthetic demo account — night-shift steel & crushed stone hauler",
            "payments": [
                {
                    "payment_id": "PAY-DEMO01",
                    "amount_pkr": 2000,
                    "note": "Demo partial settlement",
                    "timestamp_pkt": ts,
                    "created_at": utc,
                }
            ],
            "created_at": utc,
        },
        {
            "kanta_id": "KNT-01",
            "party_id": "PTY-POTOHAR",
            "name": "Potohar Steel & Pillars (Demo)",
            "phone": "923000000102",
            "credit_limit_pkr": 30000,
            "balance_pkr": 2400,
            "notes": "Synthetic demo account — precast concrete pillars & rebar",
            "payments": [],
            "created_at": utc,
        },
        {
            "kanta_id": "KNT-01",
            "party_id": "PTY-MARGALLA",
            "name": "Margalla Crush Supply (Demo)",
            "phone": "923000000103",
            "credit_limit_pkr": 2000,
            "balance_pkr": 1900,
            "notes": "Synthetic demo account — intentionally near credit limit",
            "payments": [],
            "created_at": utc,
        },
        {
            "kanta_id": "KNT-01",
            "party_id": "PTY-CHAUDHRY",
            "name": "Chaudhry Bricks & Sand (Demo)",
            "phone": "923000000104",
            "credit_limit_pkr": 10000,
            "balance_pkr": 600,
            "notes": "Synthetic demo account — daytime auto-pass disabled for TKA-518",
            "payments": [],
            "created_at": utc,
        },
        {
            "kanta_id": "KNT-02",
            "party_id": "PTY-SOAN",
            "name": "Soan Concrete Works (Demo)",
            "phone": "923000000105",
            "credit_limit_pkr": 40000,
            "balance_pkr": 1500,
            "notes": "Synthetic demo account — Chakri Road yard",
            "payments": [],
            "created_at": utc,
        },
    ]
    for p in parties:
        db.put_party(p)

    vehicles = [
        {
            "kanta_id": "KNT-01",
            "plate_key": "ICT902",
            "display_plate": "ICT-902",
            "party_id": "PTY-ALMADINA",
            "vehicle_type": "dumper_10w",
            "baseline_tare_kg": 6400,
            "trusted": True,
            "created_at": utc,
        },
        {
            "kanta_id": "KNT-01",
            "plate_key": "RAW314",
            "display_plate": "RAW-314",
            "party_id": "PTY-ALMADINA",
            "vehicle_type": "bedford_6w",
            "baseline_tare_kg": 4800,
            "trusted": True,
            "created_at": utc,
        },
        {
            "kanta_id": "KNT-01",
            "plate_key": "LES4421",
            "display_plate": "LES-4421",
            "party_id": "PTY-POTOHAR",
            "vehicle_type": "trailer_22w",
            "baseline_tare_kg": 11200,
            "trusted": True,
            "created_at": utc,
        },
        {
            "kanta_id": "KNT-01",
            "plate_key": "RIK771",
            "display_plate": "RIK-771",
            "party_id": "PTY-MARGALLA",
            "vehicle_type": "bedford_6w",
            "baseline_tare_kg": 4800,
            "trusted": True,
            "created_at": utc,
        },
        {
            "kanta_id": "KNT-01",
            "plate_key": "TKA518",
            "display_plate": "TKA-518",
            "party_id": "PTY-CHAUDHRY",
            "vehicle_type": "tractor",
            "baseline_tare_kg": 3200,
            "trusted": False,
            "created_at": utc,
        },
        {
            "kanta_id": "KNT-01",
            "plate_key": "LEF3503",
            "display_plate": "LEF-3503",
            "party_id": "PTY-ALMADINA",
            "vehicle_type": "pickup",
            "baseline_tare_kg": 1200,
            "trusted": True,
            "created_at": utc,
        },
        {
            "kanta_id": "KNT-01",
            "plate_key": "MN385",
            "display_plate": "MN-385",
            "party_id": "PTY-POTOHAR",
            "vehicle_type": "pickup",
            "baseline_tare_kg": 1200,
            "trusted": True,
            "created_at": utc,
        },
        {
            "kanta_id": "KNT-01",
            "plate_key": "BRS1500",
            "display_plate": "BRS-1500",
            "party_id": "PTY-MARGALLA",
            "vehicle_type": "pickup",
            "baseline_tare_kg": 900,
            "trusted": True,
            "created_at": utc,
        },
        {
            "kanta_id": "KNT-02",
            "plate_key": "IDL605",
            "display_plate": "IDL-605",
            "party_id": "PTY-SOAN",
            "vehicle_type": "bedford_6w",
            "baseline_tare_kg": 4800,
            "trusted": True,
            "created_at": utc,
        },
    ]
    for v in vehicles:
        db.put_vehicle(v)

    seeded_events = [
        {
            "kanta_id": "KNT-01",
            "ticket_id": "KNT01-1001",
            "client_event_id": "seed-1001",
            "created_at": "2026-12-11T05:12:00Z",
            "timestamp_pkt": "2026-12-11 10:12:00 PKT",
            "shift": "NIGHT",
            "source": "sample",
            "mode_requested": "AUTO",
            "weigh_stage": "SECOND",
            "paired_ticket_id": None,
            "first_weight_kg": 6400,
            "weight_input_kg": 28450,
            "gross_kg": 28450,
            "tare_kg": 6400,
            "net_kg": 22050,
            "fee_pkr": 800,
            "commodity": "Rebar / Steel",
            "notes": "Seeded completed 2nd weigh",
            "plate_key": "ICT902",
            "display_plate": "ICT-902",
            "rekognition_confidence": 98.4,
            "rekognition_bbox": {"left": 0.2, "top": 0.35, "width": 0.6, "height": 0.25},
            "rekognition_raw_lines": ["ISLAMABAD", "ICT-902"],
            "rekognition_tokens": [],
            "party_id": "PTY-ALMADINA",
            "party_name": "Al-Madina Builders (Demo)",
            "vehicle_type": "dumper_10w",
            "vehicle_type_label": "10-Wheeler Dumper",
            "flags": [],
            "status": "RECORDED_KHATA",
            "beacon": "GREEN",
            "payment_type": "KHATA",
            "is_open": False,
            "s3_photo_key": "snapshots/KNT-01/KNT01-1001.jpg",
            "s3_pdf_key": "parchis/KNT-01/KNT01-1001.pdf",
            "verify_url": "http://localhost:8000/verify/KNT01-1001",
        },
        {
            "kanta_id": "KNT-01",
            "ticket_id": "KNT01-1002",
            "client_event_id": "seed-1002",
            "created_at": "2026-12-11T06:25:00Z",
            "timestamp_pkt": "2026-12-11 11:25:00 PKT",
            "shift": "NIGHT",
            "source": "sample",
            "mode_requested": "AUTO",
            "weigh_stage": "FIRST",
            "paired_ticket_id": None,
            "first_weight_kg": 11200,
            "weight_input_kg": 11200,
            "gross_kg": 11200,
            "tare_kg": 0,
            "net_kg": 0,
            "fee_pkr": 1200,
            "commodity": "Precast Concrete Pillars",
            "notes": "Open empty 1st weigh — awaiting loaded 2nd weigh",
            "plate_key": "LES4421",
            "display_plate": "LES-4421",
            "rekognition_confidence": 97.8,
            "rekognition_bbox": {"left": 0.2, "top": 0.35, "width": 0.6, "height": 0.25},
            "rekognition_raw_lines": ["PUNJAB", "LES-4421"],
            "rekognition_tokens": [],
            "party_id": "PTY-POTOHAR",
            "party_name": "Potohar Steel & Pillars (Demo)",
            "vehicle_type": "trailer_22w",
            "vehicle_type_label": "18/22-Wheeler Trailer",
            "flags": [],
            "status": "OPEN_FIRST_WEIGH",
            "beacon": "GREEN",
            "payment_type": "KHATA",
            "is_open": True,
            "s3_photo_key": "snapshots/KNT-01/KNT01-1002.jpg",
            "s3_pdf_key": "parchis/KNT-01/KNT01-1002.pdf",
            "verify_url": "http://localhost:8000/verify/KNT01-1002",
        },
        {
            "kanta_id": "KNT-01",
            "ticket_id": "KNT01-1003",
            "client_event_id": "seed-1003",
            "created_at": "2026-12-11T07:40:00Z",
            "timestamp_pkt": "2026-12-11 12:40:00 PKT",
            "shift": "DAY",
            "source": "sample",
            "mode_requested": "SINGLE",
            "weigh_stage": "SINGLE",
            "paired_ticket_id": None,
            "first_weight_kg": 14900,
            "weight_input_kg": 14900,
            "gross_kg": 14900,
            "tare_kg": 0,
            "net_kg": 14900,
            "fee_pkr": 500,
            "commodity": "Crushed Stone",
            "notes": "Seeded completed daytime weigh",
            "plate_key": "RAW314",
            "display_plate": "RAW-314",
            "rekognition_confidence": 96.5,
            "rekognition_bbox": {"left": 0.2, "top": 0.35, "width": 0.6, "height": 0.25},
            "rekognition_raw_lines": ["PUNJAB", "RAW-314"],
            "rekognition_tokens": [],
            "party_id": "PTY-ALMADINA",
            "party_name": "Al-Madina Builders (Demo)",
            "vehicle_type": "bedford_6w",
            "vehicle_type_label": "6-Wheeler Truck",
            "flags": [],
            "status": "RECORDED_KHATA",
            "beacon": "GREEN",
            "payment_type": "KHATA",
            "is_open": False,
            "s3_photo_key": "snapshots/KNT-01/KNT01-1003.jpg",
            "s3_pdf_key": "parchis/KNT-01/KNT01-1003.pdf",
            "verify_url": "http://localhost:8000/verify/KNT01-1003",
        },
        {
            "kanta_id": "KNT-01",
            "ticket_id": "KNT01-1004",
            "client_event_id": "seed-1004",
            "created_at": "2026-12-11T08:15:00Z",
            "timestamp_pkt": "2026-12-11 13:15:00 PKT",
            "shift": "NIGHT",
            "source": "sample",
            "mode_requested": "AUTO",
            "weigh_stage": "FIRST",
            "paired_ticket_id": None,
            "first_weight_kg": 7600,
            "weight_input_kg": 7600,
            "gross_kg": 7600,
            "tare_kg": 0,
            "net_kg": 0,
            "fee_pkr": 300,
            "commodity": "Sand",
            "notes": "Seeded pending review example — untrusted tractor",
            "plate_key": "TKA518",
            "display_plate": "TKA-518",
            "rekognition_confidence": 95.1,
            "rekognition_bbox": {"left": 0.2, "top": 0.35, "width": 0.6, "height": 0.25},
            "rekognition_raw_lines": ["PUNJAB", "TKA-518"],
            "rekognition_tokens": [],
            "party_id": "PTY-CHAUDHRY",
            "party_name": "Chaudhry Bricks & Sand (Demo)",
            "vehicle_type": "tractor",
            "vehicle_type_label": "Tractor Trolley",
            "flags": [
                {
                    "code": "UNTRUSTED_VEHICLE",
                    "severity": "HIGH",
                    "message_en": "Plate TKA-518 is registered but 24h auto-pass is disabled.",
                    "message_roman": "Gaari TKA-518 ka auto-pass band hai.",
                    "message_ur": "گاڑی TKA-518 کا آٹو پاس فعال نہیں ہے۔",
                }
            ],
            "status": "PENDING_REVIEW",
            "beacon": "RED",
            "payment_type": "NONE",
            "is_open": False,
            "s3_photo_key": "snapshots/KNT-01/KNT01-1004.jpg",
            "s3_pdf_key": "parchis/KNT-01/KNT01-1004.pdf",
            "verify_url": "http://localhost:8000/verify/KNT01-1004",
        },
        {
            "kanta_id": "KNT-02",
            "ticket_id": "KNT02-2001",
            "client_event_id": "seed-2001",
            "created_at": "2026-12-11T07:05:00Z",
            "timestamp_pkt": "2026-12-11 12:05:00 PKT",
            "shift": "DAY",
            "source": "sample",
            "mode_requested": "AUTO",
            "weigh_stage": "SECOND",
            "paired_ticket_id": None,
            "first_weight_kg": 4800,
            "weight_input_kg": 18200,
            "gross_kg": 18200,
            "tare_kg": 4800,
            "net_kg": 13400,
            "fee_pkr": 500,
            "commodity": "Cement (Bags)",
            "notes": "Seeded Chakri yard event",
            "plate_key": "IDL605",
            "display_plate": "IDL-605",
            "rekognition_confidence": 97.2,
            "rekognition_bbox": {"left": 0.2, "top": 0.35, "width": 0.6, "height": 0.25},
            "rekognition_raw_lines": ["ISLAMABAD", "IDL-605"],
            "rekognition_tokens": [],
            "party_id": "PTY-SOAN",
            "party_name": "Soan Concrete Works (Demo)",
            "vehicle_type": "bedford_6w",
            "vehicle_type_label": "6-Wheeler Truck",
            "flags": [],
            "status": "RECORDED_KHATA",
            "beacon": "GREEN",
            "payment_type": "KHATA",
            "is_open": False,
            "s3_photo_key": "snapshots/KNT-02/KNT02-2001.jpg",
            "s3_pdf_key": "parchis/KNT-02/KNT02-2001.pdf",
            "verify_url": "http://localhost:8000/verify/KNT02-2001",
        },
    ]

    for ev in seeded_events:
        plate_jpg = plates_jpg.get(ev["display_plate"], plates_jpg["ICT-902"])
        if S3_BUCKET:
            upload_bytes(ev["s3_photo_key"], plate_jpg, "image/jpeg")
            k_meta = knt01 if ev["kanta_id"] == "KNT-01" else knt02
            pdf_bytes = build_parchi_pdf(ev, k_meta["name"], k_meta["location"], ev["verify_url"])
            upload_bytes(ev["s3_pdf_key"], pdf_bytes, "application/pdf")
        db.put_weigh_event(ev)

    db.write_audit("KNT-01", "SYSTEM_SEEDED", "Seeded synthetic demo dataset (4 accounts, 8 vehicles, 4 receipts)", actor="seed")
    db.write_audit("KNT-02", "SYSTEM_SEEDED", "Seeded synthetic demo dataset (1 account, 1 vehicle, 1 receipt)", actor="seed")
    print(f"Seed complete -> S3={S3_BUCKET}, sample plates={len(plates_jpg)}, parties={len(parties)}, events={len(seeded_events)}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--reset", action="store_true", help="Clear kanta-* DynamoDB tables before seeding")
    args = parser.parse_args()
    seed(reset=args.reset)
