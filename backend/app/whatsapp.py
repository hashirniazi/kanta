import re
from typing import Any
from urllib.parse import quote


def format_whatsapp_khata(
    kanta_name: str,
    party: dict[str, Any],
    events: list[dict[str, Any]],
    lang: str = "roman",
) -> dict[str, str]:
    party_name = party.get("name", "Customer")
    phone = str(party.get("phone", ""))
    digits = re.sub(r"[^0-9]", "", phone)
    if digits.startswith("0") and len(digits) == 11:
        digits = "92" + digits[1:]

    balance = int(round(float(party.get("balance_pkr", 0))))
    credit_limit = int(round(float(party.get("credit_limit_pkr", 0))))
    billed = [
        e
        for e in events
        if e.get("party_id") == party.get("party_id")
        and e.get("payment_type") == "KHATA"
        and int(e.get("fee_pkr", 0)) > 0
    ]
    billed.sort(key=lambda x: x.get("created_at", ""), reverse=True)
    recent = billed[:8]
    payments = list(reversed(party.get("payments", [])[-3:]))

    lines: list[str] = []
    if lang == "ur":
        lines.append(f"*{kanta_name} — کھاتہ تفصیل*")
        lines.append(f"السلام علیکم {party_name}،")
        lines.append(f"آپ کا موجودہ واجب الادا بیلنس: *PKR {balance:,}* (حد: PKR {credit_limit:,})")
        lines.append("")
        lines.append("*حالیہ پرچیاں:*")
        if not recent:
            lines.append("• ابھی کوئی بل شدہ پرچی موجود نہیں۔")
        for idx, ev in enumerate(recent, 1):
            wt = ev.get("net_kg") or ev.get("gross_kg") or 0
            ts = str(ev.get("timestamp_pkt", ""))[:16]
            lines.append(
                f"{idx}. {ev.get('ticket_id')} | {ev.get('display_plate')} ({ev.get('vehicle_type_label', '-')}) | {float(wt):,.0f} kg | PKR {int(ev.get('fee_pkr', 0)):,} [{ts}]"
            )
        if payments:
            lines.append("")
            lines.append("*حالیہ وصولیاں:*")
            for p in payments:
                lines.append(f"• PKR {int(p.get('amount_pkr', 0)):,} ({str(p.get('timestamp_pkt', ''))[:10]})")
        lines.append("")
        lines.append("براہ کرم ادائیگی کی تصدیق فرما دیں۔ شکریہ!")
        lines.append("_[SYNTHETIC DEMO DATA]_")
    elif lang == "en":
        lines.append(f"*{kanta_name} — Khata Statement*")
        lines.append(f"Assalam-o-Alaikum {party_name},")
        lines.append(f"Current Balance Due: *PKR {balance:,}* (Credit Limit: PKR {credit_limit:,})")
        lines.append("")
        lines.append("*Recent Weigh Slips (Parchis):*")
        if not recent:
            lines.append("• No billed slips recorded yet.")
        for idx, ev in enumerate(recent, 1):
            wt = ev.get("net_kg") or ev.get("gross_kg") or 0
            ts = str(ev.get("timestamp_pkt", ""))[:16]
            lines.append(
                f"{idx}. {ev.get('ticket_id')} | {ev.get('display_plate')} ({ev.get('vehicle_type_label', '-')}) | {float(wt):,.0f} kg | PKR {int(ev.get('fee_pkr', 0)):,} [{ts}]"
            )
        if payments:
            lines.append("")
            lines.append("*Recent Payments Received:*")
            for p in payments:
                lines.append(f"• PKR {int(p.get('amount_pkr', 0)):,} on {str(p.get('timestamp_pkt', ''))[:10]}")
        lines.append("")
        lines.append("Please confirm settlement at your convenience. JazakAllah.")
        lines.append("_[SYNTHETIC DEMO DATA]_")
    else:  # roman urdu
        lines.append(f"*{kanta_name} — Khata Tafseel*")
        lines.append(f"Assalam-o-Alaikum {party_name},")
        lines.append(f"Aap ka maujooda baqaya hisaab: *PKR {balance:,}* (Limit: PKR {credit_limit:,})")
        lines.append("")
        lines.append("*Haaliya Parchiyon ka Breakdown:*")
        if not recent:
            lines.append("• Abhi koi bill shuda parchi maujood nahi.")
        for idx, ev in enumerate(recent, 1):
            wt = ev.get("net_kg") or ev.get("gross_kg") or 0
            ts = str(ev.get("timestamp_pkt", ""))[:16]
            lines.append(
                f"{idx}. {ev.get('ticket_id')} | {ev.get('display_plate')} ({ev.get('vehicle_type_label', '-')}) | {float(wt):,.0f} kg | PKR {int(ev.get('fee_pkr', 0)):,} [{ts}]"
            )
        if payments:
            lines.append("")
            lines.append("*Haaliya Wasooliyan:*")
            for p in payments:
                lines.append(f"• PKR {int(p.get('amount_pkr', 0)):,} ({str(p.get('timestamp_pkt', ''))[:10]})")
        lines.append("")
        lines.append("Barah-e-meherbani adaigi confirm farma dein. Shukriya!")
        lines.append("_[SYNTHETIC DEMO DATA]_")

    msg = "\n".join(lines)
    wa_url = f"https://wa.me/{digits}?text={quote(msg)}"
    return {
        "party_id": str(party.get("party_id", "")),
        "party_name": party_name,
        "phone": phone,
        "phone_digits": digits,
        "balance_pkr": str(balance),
        "lang": lang,
        "message": msg,
        "wa_url": wa_url,
    }
