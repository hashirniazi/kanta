import sys
from typing import Any

RESET = "\033[0m"
BOLD = "\033[1m"
DIM = "\033[2m"
CYAN = "\033[96m"
AMBER = "\033[93m"
GREEN = "\033[92m"
RED = "\033[91m"
BLUE = "\033[94m"
MAGENTA = "\033[95m"
WHITE = "\033[97m"


def _emit(line: str) -> None:
    print(line, file=sys.stdout, flush=True)


def log_startup(region: str, bucket: str, prefix: str, sns_arn: str) -> None:
    _emit("")
    _emit(f"{AMBER}{BOLD}┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓{RESET}")
    _emit(f"{AMBER}{BOLD}┃  KANTA · 24/7 TRUSTED-FLEET WEIGHBRIDGE CONSOLE (AWS LIVE BACKEND)     ┃{RESET}")
    _emit(f"{AMBER}{BOLD}┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛{RESET}")
    _emit(f"  {CYAN}[AWS]{RESET}  Region: {WHITE}{region}{RESET}  |  S3 Vault: {WHITE}{bucket or 'unset'}{RESET}")
    _emit(f"  {CYAN}[DDB]{RESET}  Tables: {WHITE}{prefix}-settings, {prefix}-parties, {prefix}-vehicles, {prefix}-weigh-events, {prefix}-audit-log{RESET}")
    _emit(f"  {CYAN}[SNS]{RESET}  Topic:  {WHITE}{sns_arn or 'unset'}{RESET}")
    _emit(f"  {DIM}Live event stream ready — HTTP polling logs suppressed for demo clarity.{RESET}")
    _emit("")


def log_weigh_event(event: dict[str, Any], latencies: dict[str, Any]) -> None:
    beacon = event.get("beacon", "RED")
    status = event.get("status", "UNKNOWN")
    is_green = beacon == "GREEN"
    border = GREEN if is_green else RED
    dot = f"{GREEN}{BOLD}● GREEN{RESET}" if is_green else f"{RED}{BOLD}● RED  {RESET}"

    ticket = event.get("ticket_id", "-")
    kanta_id = event.get("kanta_id", "-")
    shift = event.get("shift", "DAY")
    source = event.get("source", "webcam")
    weight_in = event.get("weight_input_kg", 0)
    commodity = event.get("commodity", "Weigh-Only")
    s3_photo = event.get("s3_photo_key", "-")
    s3_pdf = event.get("s3_pdf_key", "-")
    plate = event.get("display_plate", "UNREADABLE")
    conf = event.get("rekognition_confidence", 0.0)
    raw_lines = event.get("rekognition_raw_lines", [])
    tokens_preview = " | ".join(raw_lines[:4]) if raw_lines else "(no text detected)"

    stage = event.get("weigh_stage", "FIRST")
    paired = event.get("paired_ticket_id")
    gross = event.get("gross_kg", 0)
    tare = event.get("tare_kg", 0)
    net = event.get("net_kg", 0)
    fee = event.get("fee_pkr", 0)
    party_name = event.get("party_name") or "Unassigned"
    vtype = event.get("vehicle_type_label") or event.get("vehicle_type") or "-"
    flags = event.get("flags", [])
    sns_msg_id = event.get("sns_message_id")

    _emit(f"{border}{BOLD}┏━━ WEIGH EVENT · {ticket} · {kanta_id} · {shift} SHIFT ━━━━━━━━━━━━━━━━━━━━━━━━━━{RESET}")
    _emit(f"  {CYAN}[INPUT]{RESET}       source={source} | weight={WHITE}{weight_in:,.0f} kg{RESET} | commodity={commodity}")
    _emit(f"  {BLUE}[AWS S3]{RESET}      uploaded snapshot -> {WHITE}{s3_photo}{RESET} ({latencies.get('s3_photo_ms', 0)} ms)")
    _emit(f"  {MAGENTA}[REKOGNITION]{RESET} plate={WHITE}{BOLD}{plate}{RESET} ({conf:.1f}% conf) | tokens=[{tokens_preview}] ({latencies.get('rekognition_ms', 0)} ms)")

    if paired:
        _emit(f"  {CYAN}[PAIRING]{RESET}     2nd weigh matched open ticket {WHITE}{paired}{RESET} -> Gross={gross:,.0f} kg | Tare={tare:,.0f} kg | {BOLD}Net={net:,.0f} kg{RESET}")
    else:
        _emit(f"  {CYAN}[RULES]{RESET}       stage={stage} | party={WHITE}{party_name}{RESET} | class={vtype}")

    if flags:
        flag_codes = ", ".join(f.get("code", "") for f in flags)
        _emit(f"  {RED}[CHECKS]{RESET}      {RED}FLAGGED: {flag_codes}{RESET}")
    else:
        _emit(f"  {GREEN}[CHECKS]{RESET}      all deterministic rules passed (trusted + confidence + tare + credit)")

    _emit(f"  {AMBER}[BILLING]{RESET}     status={WHITE}{status}{RESET} | payment={event.get('payment_type', 'NONE')} | fee={WHITE}PKR {fee:,}{RESET}")
    _emit(f"  {BLUE}[PDF + S3]{RESET}    80mm parchi -> {WHITE}{s3_pdf}{RESET} ({latencies.get('pdf_s3_ms', 0)} ms)")
    _emit(f"  {CYAN}[DYNAMODB]{RESET}    committed weigh event + audit entry ({latencies.get('ddb_ms', 0)} ms)")

    if sns_msg_id:
        _emit(f"  {RED}[AWS SNS]{RESET}     owner alert published! MessageId={WHITE}{sns_msg_id}{RESET} ({latencies.get('sns_ms', 0)} ms)")

    total_ms = latencies.get("total_ms", 0)
    _emit(f"  {BOLD}[BEACON]{RESET}      {dot}  |  total pipeline={WHITE}{total_ms} ms{RESET}")
    _emit(f"{border}{BOLD}┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛{RESET}")


def log_action(tag: str, message: str, tone: str = "info") -> None:
    color = {
        "ok": GREEN,
        "warn": AMBER,
        "alert": RED,
        "aws": BLUE,
        "info": CYAN,
    }.get(tone, CYAN)
    _emit(f"  {color}{BOLD}[{tag}]{RESET} {message}")
