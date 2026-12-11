# Kanta — System Architecture

> **Notice (Hackathon Rule 4):** All seeded accounts, license plates, phone numbers (`9230000001XX`), weigh tickets, and snapshots in this repository are synthetic/anonymised demo data created strictly for demonstration; bundled IRL dataset street photos have windshields and bystander faces blurred.

## 1. End-to-End Flow

```mermaid
flowchart LR
    Cam["Yard Webcam / CCTV + Digital Scale"] -->|JPEG + Weight kg| CF["Amazon CloudFront (HTTPS)"]
    CF --> API["FastAPI on EC2 t3.micro (Scoped IAM Role)"]
    API -->|1. Immutable Proof| S3["Amazon S3 (Private Vault)"]
    API -->|2. DetectText OCR| Rek["Amazon Rekognition"]
    Rek -->|Text Tokens + BBox + Confidence| Rules["Deterministic Python Rule Engine"]
    API -->|Read Fleet, Flat Rates, Limits, Tickets| DDB["Amazon DynamoDB (5 Tables)"]
    Rules -->|3a. Clean Pass| Print["GREEN Beacon + Accounts Ledger + 80mm PDF Receipt"]
    Rules -->|3b. Any Flag Fails| Hold["RED Beacon + Review Queue (HITL)"]
    Hold -->|Owner Alert| SNS["Amazon SNS (Email)"]
    Print --> S3
```

## 2. Deterministic Weigh-In State Machine

AI (**Amazon Rekognition**) is strictly limited to reading the number plate and returning text tokens, bounding boxes, and confidence scores. Every kilogram, rupee, tare drift check, credit limit check, and pairing decision is executed by deterministic Python rules in `backend/app/rules.py` using a **single flat fee per vehicle class** (paired 2nd weigh-out included at `PKR 0`).

```text
POST /api/kantas/{kanta_id}/weigh
   │
   ├─► Plate unreadable OR confidence < min_confidence_pct ──► PENDING_REVIEW (RED) + SNS Alert
   ├─► Plate not found in kanta-vehicles                  ──► PENDING_REVIEW (RED) + SNS Alert
   ├─► Vehicle trusted == false                           ──► PENDING_REVIEW (RED) + SNS Alert
   ├─► AUTO mode + open 1st weigh exists:
   │       Compute Gross = max(w1, w2), Tare = min(w1, w2), Net = Gross - Tare, Fee = PKR 0 (paired)
   │       Check |Tare - baseline_tare| / baseline_tare > tare_drift_pct?
   │          ├─► Yes ──► PENDING_REVIEW (RED) + SNS Alert
   │          └─► No  ──► RECORDED_KHATA (GREEN), closes paired 1st weigh ticket
   └─► AUTO mode + no open 1st weigh (or SINGLE mode):
           Flat Fee = rate.fee_pkr; check tare drift if near empty baseline; check credit limit
              ├─► Any flag ──► PENDING_REVIEW (RED) + SNS Alert
              └─► Clean    ──► OPEN_FIRST_WEIGH (AUTO) or RECORDED_KHATA (SINGLE) (GREEN)
```

## 3. REST API Endpoints (Modular FastAPI Routers)

| Router Module | Endpoints | Responsibility |
| :--- | :--- | :--- |
| `routers/kantas.py` | `GET /api/health`, `GET /api/kantas`, `GET/PATCH /api/kantas/{kanta_id}/settings`, `PUT /api/kantas/{kanta_id}/rates`, `GET /api/kantas/{kanta_id}/beacon`, `GET /api/kantas/{kanta_id}/audit` | AWS health, yard config, flat vehicle-class rate list, fast `/bay-display` polling, audit log |
| `routers/parties.py` | `GET/POST /api/kantas/{kanta_id}/parties`, `PATCH/DELETE .../parties/{party_id}`, `POST .../parties/{party_id}/vehicles`, `PATCH/DELETE .../vehicles/{plate_key}`, `POST .../payments`, `GET .../whatsapp-preview`, `POST .../whatsapp-confirm` | Account ledger, inline fleet + per-vehicle tare, payments, HITL WhatsApp confirmation |
| `routers/weigh.py` | `GET .../weigh-events`, `GET .../weigh-events/{ticket_id}`, `POST .../weigh`, `POST .../weigh-events/{ticket_id}/resolve`, `GET /api/verify/{ticket_id}`, `GET /api/qr/{ticket_id}`, `GET /api/demo/samples[/{name}]` | Live camera/sample capture pipeline, HITL review resolution, public QR slip verify |

## 4. DynamoDB Schema (Multi-Kanta Partitioned by `kanta_id`)

| Table | Partition Key | Sort Key | GSI | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `kanta-settings` | `kanta_id` (`S`) | — | — | Yard metadata, shift config, thresholds, flat rate map, atomic `ticket_seq`, `last_beacon` |
| `kanta-parties` | `kanta_id` (`S`) | `party_id` (`S`) | — | Business accounts, WhatsApp phone, credit limit, balance owed, payment log |
| `kanta-vehicles` | `kanta_id` (`S`) | `plate_key` (`S`) | — | Normalized plate key (`ICT902`), display plate, vehicle class, user-entered baseline tare, `trusted` |
| `kanta-weigh-events` | `kanta_id` (`S`) | `ticket_id` (`S`) | `ticket_id-index` (`ticket_id` `S`) | Immutable weigh events, S3 snapshot & PDF keys, Rekognition detections, flags, pairing link, idempotency key |
| `kanta-audit-log` | `kanta_id` (`S`) | `log_id` (`S`) | — | Append-only audit entries (`<utc_iso>#<hex>`) for weighs, approvals/rejections, payments, rates, and WhatsApp confirmations |

## 5. Human-in-the-Loop (HITL) Safeguards (Rule 3)

1. **Flagged Weigh-Ins Never Auto-Bill:** Unrecognized plates, low Rekognition confidence, tare drift anomalies, untrusted vehicles, or over-limit accounts always route to `PENDING_REVIEW` (`RED` beacon) until an owner explicitly approves, marks cash paid, or rejects.
2. **Confirmed WhatsApp Messaging:** Clicking **Message on WhatsApp** opens an editable preview modal containing the itemized breakdown; WhatsApp only launches after the owner reviews and confirms, writing a confirmation entry to `kanta-audit-log`.

## 6. Scoped IAM Least Privilege

The EC2 instance role (`kanta-ec2-role`) uses a single inline policy scoped strictly to:
- `s3:PutObject`, `s3:GetObject`, `s3:ListBucket` on `arn:aws:s3:::kanta-vault-*`
- `dynamodb:GetItem`, `PutItem`, `UpdateItem`, `DeleteItem`, `Query`, `Scan` on the 5 `kanta-*` tables and their indexes
- `rekognition:DetectText`
- `sns:Publish` on the `kanta-alerts` topic ARN

## 7. Production Yard Hardware Bridge (Beyond Browser Demo)

In a physical rural weighbridge shed, the same FastAPI cloud backend integrates cleanly without replacing existing scale hardware:
- **Existing Shed PC & Monitor + Digital Scale Indicator:** Runs directly on the yard's existing older shed desktop PC & monitor (or a low-power edge box), reading the 4-load-cell indicator via RS-232-to-USB (`pyserial`) and firing one trigger when weight stabilizes for 3 seconds.
- **CCTV Camera:** Single RTSP frame grab (`ffmpeg` / OpenCV) on scale trigger — avoiding continuous 24/7 video upload costs.
- **Physical Output:** Auto-prints the generated 80mm thermal receipt via ESC/POS (`python-escpos`) and drives the yard Red/Green beacon via an ESP32/USB relay.
- **Rural Internet Resilience:** Local edge SQLite spool queues events with a `client_event_id` idempotency UUID and replays them automatically to `POST /api/kantas/{kanta_id}/weigh` when 4G/DSL reconnects.
