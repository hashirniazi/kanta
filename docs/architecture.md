# Kanta — System Architecture

> **Notice (Hackathon Rule 4):** All seeded accounts, license plates, phone numbers (`9230000001XX`), weigh tickets, and snapshots in this repository are synthetic/anonymised demo data created strictly for demonstration.

## 1. End-to-End Flow

```mermaid
flowchart LR
    Cam["Yard Webcam / CCTV + Digital Scale"] -->|JPEG + Weight kg| CF["Amazon CloudFront (HTTPS)"]
    CF --> API["FastAPI on EC2 t3.micro (Scoped IAM Role)"]
    API -->|1. Immutable Proof| S3["Amazon S3 (Private Vault)"]
    API -->|2. DetectText OCR| Rek["Amazon Rekognition"]
    Rek -->|Text Tokens + BBox + Confidence| Rules["Deterministic Python Rule Engine"]
    API -->|Read Fleet, Rates, Limits, Tickets| DDB["Amazon DynamoDB (5 Tables)"]
    Rules -->|3a. Clean Pass| Print["GREEN Beacon + Khata Ledger + 80mm PDF Parchi"]
    Rules -->|3b. Any Flag Fails| Hold["RED Beacon + Review Queue (HITL)"]
    Hold -->|Owner Alert| SNS["Amazon SNS (Email)"]
    Print --> S3
```

## 2. Deterministic Weigh-In State Machine

AI (**Amazon Rekognition**) is strictly limited to reading the number plate and returning text tokens, bounding boxes, and confidence scores. Every kilogram, rupee, tare drift check, credit limit check, and pairing decision is executed by deterministic Python rules in `backend/app/rules.py`.

```text
POST /api/kantas/{kanta_id}/weigh
   │
   ├─► Plate unreadable OR confidence < min_confidence_pct ──► PENDING_REVIEW (RED) + SNS Alert
   ├─► Plate not found in kanta-vehicles                  ──► PENDING_REVIEW (RED) + SNS Alert
   ├─► Vehicle trusted == false                           ──► PENDING_REVIEW (RED) + SNS Alert
   ├─► AUTO mode + open 1st weigh exists:
   │       Compute Gross = max(w1, w2), Tare = min(w1, w2), Net = Gross - Tare
   │       Check |Tare - baseline_tare| / baseline_tare > tare_drift_pct?
   │          ├─► Yes ──► PENDING_REVIEW (RED) + SNS Alert
   │          └─► No  ──► Check credit limit (balance + fee > limit)?
   │                         ├─► Yes ──► PENDING_REVIEW (RED) + SNS Alert
   │                         └─► No  ──► RECORDED_KHATA (GREEN), closes 1st weigh ticket
   └─► AUTO mode + no open 1st weigh (or SINGLE mode):
           Check tare drift if near empty baseline; check credit limit
              ├─► Any flag ──► PENDING_REVIEW (RED) + SNS Alert
              └─► Clean    ──► OPEN_FIRST_WEIGH (AUTO) or RECORDED_KHATA (SINGLE) (GREEN)
```

## 3. DynamoDB Schema (Multi-Kanta Partitioned by `kanta_id`)

| Table | Partition Key | Sort Key | GSI | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `kanta-settings` | `kanta_id` (`S`) | — | — | Yard metadata, night-shift window, thresholds, rate list map, atomic `ticket_seq`, latest beacon snapshot |
| `kanta-parties` | `kanta_id` (`S`) | `party_id` (`S`) | — | Registered construction/transport *khatas*, WhatsApp phone, credit limit, balance owed, payment log |
| `kanta-vehicles` | `kanta_id` (`S`) | `plate_key` (`S`) | — | Normalized uppercase plate key (`ICT902`), display plate, vehicle type, baseline empty tare, `trusted` flag |
| `kanta-weigh-events` | `kanta_id` (`S`) | `ticket_id` (`S`) | `ticket_id-index` (`ticket_id` `S`) | Immutable weigh events, S3 snapshot & PDF keys, Rekognition detections, flags, pairing link, idempotency key |
| `kanta-audit-log` | `kanta_id` (`S`) | `log_id` (`S`) | — | Append-only audit events (`<utc_iso>#<hex>`) for weigh-ins, review approvals/rejections, payments, rate edits, and WhatsApp confirmations |

## 4. Human-in-the-Loop (HITL) Safeguards (Rule 3)

1. **Flagged Weigh-Ins Never Auto-Bill:** Unrecognized plates, low Rekognition confidence, tare drift anomalies, untrusted vehicles, or over-limit *khatas* always route to `PENDING_REVIEW` (`RED` beacon) until an owner explicitly approves to *Khata*, marks cash paid, or rejects.
2. **Confirmed WhatsApp Messaging:** Clicking **Message on WhatsApp** opens an editable preview modal containing the itemized breakdown; WhatsApp only launches after the owner reviews and confirms, writing a confirmation entry to `kanta-audit-log`.

## 5. Scoped IAM Least Privilege

The EC2 instance role (`kanta-ec2-role`) uses a single inline policy scoped strictly to:
- `s3:PutObject`, `s3:GetObject`, `s3:ListBucket` on `arn:aws:s3:::kanta-vault-*`
- `dynamodb:GetItem`, `PutItem`, `UpdateItem`, `DeleteItem`, `Query`, `Scan` on the 5 `kanta-*` tables and their indexes
- `rekognition:DetectText`
- `sns:Publish` on the `kanta-alerts` topic ARN

## 6. Production Yard Hardware Bridge (Beyond Browser Demo)

In a physical rural weighbridge shed, the same FastAPI cloud backend integrates cleanly without replacing existing scale hardware:
- **Digital Scale Indicator:** Read via RS-232-to-USB adapter (`pyserial`) on a low-power edge box; fires one trigger when weight stabilizes for 3 seconds.
- **CCTV Camera:** Single RTSP frame grab (`ffmpeg` / OpenCV) on scale trigger — avoiding continuous 24/7 video upload costs.
- **Physical Output:** Auto-prints the generated 80mm thermal *parchi* via ESC/POS (`python-escpos`) and drives the yard Red/Green beacon via an ESP32/USB relay.
- **Rural Internet Resilience:** Local edge SQLite spool queues events with a `client_event_id` idempotency UUID and replays them automatically to `POST /api/kantas/{kanta_id}/weigh` when 4G/DSL reconnects.
