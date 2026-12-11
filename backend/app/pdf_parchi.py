from io import BytesIO
from typing import Any

import qrcode
from reportlab.lib import colors
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas


def build_parchi_pdf(event: dict[str, Any], kanta_name: str, location: str, verify_url: str) -> bytes:
    width = 226.77  # 80mm thermal slip width in points
    height = 460.0
    buf = BytesIO()
    c = canvas.Canvas(buf, pagesize=(width, height))

    y = height - 18
    c.setFont("Helvetica-Bold", 12)
    c.drawCentredString(width / 2, y, "KANTA WEIGHBRIDGE")
    y -= 13
    c.setFont("Helvetica-Bold", 8.5)
    c.drawCentredString(width / 2, y, kanta_name[:34])
    y -= 10
    c.setFont("Helvetica", 7.5)
    c.setFillColor(colors.HexColor("#475569"))
    c.drawCentredString(width / 2, y, location[:40])
    c.setFillColor(colors.black)

    y -= 10
    c.setLineWidth(0.7)
    c.line(10, y, width - 10, y)

    def row(label: str, val: str, bold_val: bool = False) -> None:
        nonlocal y
        y -= 12
        c.setFont("Helvetica", 7.5)
        c.setFillColor(colors.HexColor("#334155"))
        c.drawString(12, y, label)
        c.setFillColor(colors.black)
        c.setFont("Helvetica-Bold" if bold_val else "Helvetica", 8)
        c.drawRightString(width - 12, y, val[:28])

    row("Ticket #", str(event.get("ticket_id", "-")), True)
    row("Timestamp", str(event.get("timestamp_pkt", "-")))
    row("Shift / Mode", f"{event.get('shift', 'DAY')} / {event.get('weigh_stage', 'FIRST')}")
    row("Vehicle Plate", str(event.get("display_plate", "UNREADABLE")), True)
    row("Vehicle Class", str(event.get("vehicle_type_label", "-")))
    row("Party / Khata", str(event.get("party_name") or "Unassigned"))
    row("Commodity", str(event.get("commodity", "Weigh-Only")))

    y -= 10
    c.setStrokeColor(colors.HexColor("#1e293b"))
    c.setFillColor(colors.HexColor("#f8fafc"))
    c.roundRect(10, y - 58, width - 20, 56, 4, fill=1, stroke=1)
    c.setFillColor(colors.black)

    gross = float(event.get("gross_kg", 0))
    tare = float(event.get("tare_kg", 0))
    net = float(event.get("net_kg", 0))

    c.setFont("Helvetica", 7.5)
    c.drawString(16, y - 16, "GROSS WEIGHT")
    c.setFont("Courier-Bold", 9.5)
    c.drawRightString(width - 16, y - 16, f"{gross:,.0f} kg")

    c.setFont("Helvetica", 7.5)
    c.drawString(16, y - 32, "TARE WEIGHT")
    c.setFont("Courier-Bold", 9.5)
    c.drawRightString(width - 16, y - 32, f"{tare:,.0f} kg")

    c.setFont("Helvetica-Bold", 8.5)
    c.drawString(16, y - 50, "NET WEIGHT")
    c.setFont("Courier-Bold", 11)
    c.drawRightString(width - 16, y - 50, f"{net:,.0f} kg")

    y -= 68
    fee = int(event.get("fee_pkr", 0))
    status = str(event.get("status", "PENDING_REVIEW"))
    status_label = {
        "RECORDED_KHATA": "KHATA BILLED",
        "OPEN_FIRST_WEIGH": "OPEN 1ST WEIGH",
        "CASH_PAID": "CASH PAID",
        "PENDING_REVIEW": "PENDING REVIEW",
        "REJECTED": "REJECTED",
    }.get(status, status)

    row("Weigh Fee", f"PKR {fee:,}", True)
    y -= 18
    is_red = status in ("PENDING_REVIEW", "REJECTED")
    box_bg = colors.HexColor("#fee2e2") if is_red else colors.HexColor("#dcfce7")
    box_fg = colors.HexColor("#991b1b") if is_red else colors.HexColor("#166534")
    c.setFillColor(box_bg)
    c.setStrokeColor(box_fg)
    c.roundRect(10, y, width - 20, 18, 3, fill=1, stroke=1)
    c.setFillColor(box_fg)
    c.setFont("Helvetica-Bold", 8.5)
    c.drawCentredString(width / 2, y + 5, f"STATUS: {status_label}")
    c.setFillColor(colors.black)
    c.setStrokeColor(colors.black)

    # QR Verification
    qr = qrcode.QRCode(box_size=3, border=1)
    qr.add_data(verify_url)
    qr.make(fit=True)
    qr_img = qr.make_image(fill_color="black", back_color="white").convert("RGB")
    qr_buf = BytesIO()
    qr_img.save(qr_buf, format="PNG")
    qr_buf.seek(0)

    y -= 86
    c.drawImage(ImageReader(qr_buf), (width - 74) / 2, y, width=74, height=74)
    y -= 10
    c.setFont("Helvetica", 6.5)
    c.setFillColor(colors.HexColor("#475569"))
    c.drawCentredString(width / 2, y, "Scan QR to verify S3 photo & digital record")
    y -= 11
    c.setFont("Helvetica-Bold", 6.5)
    c.drawCentredString(width / 2, y, "SYNTHETIC / ANONYMISED DEMO DATA")

    c.showPage()
    c.save()
    return buf.getvalue()
