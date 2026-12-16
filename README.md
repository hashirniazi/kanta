# Kanta — 24/7 Trusted-Fleet Weighbridge & Accounts Console

**Result:** **2nd Place (out of 30 teams)** — *AWSome Build Hackathon 1.0* (GIKI × Ninety Nine Technologies)  
**Tracks:** *Karobar, Redefined* (`01 Orders & Operations` + `02 Customers`)  
**Demo Routes *(EC2/CloudFront hosting currently paused post-hackathon — relaunchable anytime via Terraform)*:** `/` · `/bay-display?kanta=KNT-01` · `/verify/KNT01-1001`

---

## 1. The Real Problem

Heavy Transport Vehicles (HTVs) are only permitted inside **Rawalpindi and Islamabad after 10:00 PM**, while rural construction sites outside city limits run all day — creating a **~60% day / 40% night split** (over **21,000 tickets since early–mid 2022** at a real local yard we interviewed, staffed at **~PKR 45,000/month per employee** with yard workers juggling multiple duties).

![Legacy LOAD.EXE weighbridge terminal on offline Windows XP](docs/legacy-load-exe.jpg)
*Real rural weighbridge terminal (`LOAD.EXE` on offline Windows XP, Dec 2026 — shared with permission; card & plate digits blurred for Rule 4 privacy).*

On the ground, yards still rely on **offline Windows XP + 16-bit DOS terminals** (`LOAD.EXE` above) with **PKR 120–450** weigh fees, manual 4-digit plate entry, blank customer fields, `Amount Paid: Y/N` flags, and a **duplicate handwritten paper register** maintained purely out of fear of hard-drive record loss. Worse, unattended scales face physical load-cell tampering via inspection manholes, while **rented trucks** (hired per load by the ordering buyer) don't belong permanently to a single fleet — even though yards *already* have an **older shed PC & monitor**, **2 CCTV cameras**, **4 corner load cells**, and a **physical ticket printer** on site.

**Kanta** modernizes the yard without forcing drivers to install an app:
- **Trusted Fleet 24h Auto-Pass:** Registered vehicles pull onto the scale; the camera captures the number plate, **Amazon Rekognition** reads it, and a **deterministic Python rule engine** verifies confidence, trust status, tare drift, and credit limit before flipping the driver's **Green** beacon, billing **Accounts** using a **flat weigh-in fee per vehicle class** (paired 2nd weigh-out included at `PKR 0`), and generating an 80mm printable receipt backed by an S3 PDF + QR code.
- **Durable Cloud Backup (`Amazon S3` + `DynamoDB`):** Every weighment's camera snapshot and 80mm PDF receipt are backed up automatically to a private encrypted **Amazon S3** vault while ticket history, customer balances, and saved vehicle tare weights live in **DynamoDB** — eliminating the fear of losing 21k+ records on an offline Windows XP drive, removing the need for a duplicate handwritten paper register, and avoiding repeated manual lookups of empty vehicle weights.
- **Human-in-the-Loop Guardrails:** Any unknown vehicle, low-confidence plate, tare-weight drift, or over-limit account flips the beacon **Red**, fires an **Amazon SNS** alert, and waits in the **Review Queue** until the owner approves or rejects.
- **Zero-Bloat 5-Tab Console:** Dark-mode interface with `EN | Roman | اردو (RTL)` toggle — pure English labels in `EN` (`Live Scale`, `Review Queue`, `Receipts`, `Accounts`, `Rate List`) while preserving authentic *Parchi* and *Khata* terminology in `Roman` and `اردو`.

---

## 2. AWS Architecture

```mermaid
flowchart LR
    Cam["Browser Webcam / Yard CCTV + Digital Scale"] -->|JPEG + Weight kg| CF["Amazon CloudFront (HTTPS)"]
    CF -->|HTTP :80| ALB["Multi-AZ ALB (kanta-alb-sg)"]
    ALB -->|us-east-1a / 1b| EC2["2x EC2 t3.micro FastAPI + React (kanta-app-sg)"]
    EC2 -->|1. Immutable Snapshot + 80mm PDF| S3["Amazon S3 (Private Vault)"]
    EC2 -->|2. DetectText ANPR| Rek["Amazon Rekognition"]
    Rek -->|Plate + BBox + Confidence| Rules["Deterministic Rule Engine (Python)"]
    EC2 -->|Ledger, Fleet, Rates, Tickets, Audit| DDB["Amazon DynamoDB (5 Tables)"]
    Rules -->|Clean Pass| Out1["GREEN Beacon + Accounts + Printed Receipt + QR"]
    Rules -->|Flagged| Out2["RED Beacon + Review Queue (HITL) + SNS Alert"]
    ALB -.->|UnHealthyHostCount >= 1| CW["CloudWatch Alarm"]
    CW --> SNS
    Out2 --> SNS["Amazon SNS (Owner Email Alerts)"]
```

See [`docs/architecture.md`](docs/architecture.md) for the weigh-in state machine, DynamoDB schema, REST API reference, IAM least privilege scope, and RS-232/RTSP shed hardware bridge, plus [`docs/research-notes.md`](docs/research-notes.md) for field context.

---

## 3. Repository Structure

```text
kanta/
├── backend/
│   ├── app/
│   │   ├── main.py              # Slim FastAPI entry point, CORS, static SPA fallback
│   │   ├── deps.py              # Shared DynamoDB handle, presigned URLs, beacon payload helper
│   │   ├── routers/
│   │   │   ├── kantas.py        # Health, yard settings, flat rates, beacon, audit endpoints
│   │   │   ├── parties.py       # Accounts CRUD, inline vehicles, payments, WhatsApp HITL
│   │   │   └── weigh.py         # Weigh capture, Rekognition pipeline, review resolve, QR & demo photos
│   │   ├── plates.py            # Pakistani plate parser (single-line & 2-line Punjab/ICT stacked)
│   │   ├── rules.py             # Deterministic validation, pairing, tare drift, credit limit checks
│   │   ├── pdf_parchi.py        # 80mm thermal PDF receipt + QR code generator
│   │   ├── whatsapp.py          # Multi-language EN / Roman / اردو account statement formatter
│   │   ├── aws_clients.py       # S3, Rekognition, DynamoDB, and SNS wrappers with latency timing
│   │   ├── logger.py            # ANSI-colored structured live event stream for side-by-side demos
│   │   ├── db.py                # 5-table DynamoDB repository & atomic ticket counters
│   │   ├── models.py            # Pydantic request schemas
│   │   └── config.py            # Environment & PKT (UTC+5) helpers
│   ├── sample_images/           # 4 anonymised IRL street photos (faces blurred) + 7 synthetic plates
│   ├── seed.py                  # Idempotent demo seeder (`--reset`)
│   └── tests/                   # Offline pytest unit suite for plate parsing & deterministic rules
├── frontend/src/
│   ├── pages/                   # LiveScalePage, ReviewQueuePage, ReceiptsPage, AccountsPage, RateListPage, BayDisplayPage, VerifyReceiptPage
│   ├── components/              # Sidebar, TopBar, SignalBeacon, PlateOverlayImage, ParchiReceipt, AddAccountModal, WhatsAppModal, AccountDetailView, SettingsModal
│   ├── constants.js             # Shared commodities, weight presets, receipt badges, credit bar helper
│   ├── i18n.js                  # EN (clean English), Roman Urdu, and Urdu (RTL) translations
│   └── api.js                   # Fetch client for FastAPI endpoints
├── terraform/                   # S3, DynamoDB (5 tables), SNS, scoped IAM role, EC2, CloudFront HTTPS
├── demo/plate_cards.html        # Printable & mobile-screen synthetic plate cards + live custom typer
└── scripts/                     # dev.sh, deploy.sh, watch-logs.sh, ha-failover-test.sh, destroy.sh
```

---

## 4. AWS Services & 24-Hour Cost Breakdown

Designed to run continuously for the entire hackathon well under a `$70` AWS credit budget (using CloudFront HTTPS directly in front of a single `t3.micro` without an ALB):

| AWS Service | Role in Kanta | Est. 24-Hr Hackathon Cost |
| :--- | :--- | :--- |
| **Amazon EC2 (`t3.micro`)** | Hosts FastAPI backend + built React UI on port 80 | ~`$0.25` (or `$0` if Free Tier hrs remain) |
| **Amazon CloudFront** | Free HTTPS termination (required for live browser webcam & `/bay-display`) | `$0.00` (Always Free Tier) |
| **Amazon S3** | Private encrypted storage for raw snapshots & 80mm PDF receipts | <`$0.01` |
| **Amazon Rekognition (`DetectText`)** | Serverless plate OCR + bounding box + confidence (no on-site GPU) | ~`$0.05`–`$0.10` (`$1` / 1,000 images) |
| **Amazon DynamoDB** | 5 `PAY_PER_REQUEST` tables partitioned by `kanta_id` + append-only audit log | <`$0.01` (Always Free Tier) |
| **Amazon SNS** | Instant email alert to remote owner whenever a truck triggers a Red flag | `$0.00` (1,000 emails/mo free) |
| **Total (24-Hour Demo)** | | **Under `$0.50`** |

*Production unit-economics note:* At ~100 trucks/day (~3,000 images/month), Rekognition + serverless storage/DB costs roughly `~$3–4/month` (~PKR 1,000–1,200/month) compared against ~PKR 45,000/month per yard employee *(see `docs/research-notes.md`)*.

---

## 5. IRL Pakistani Plate Benchmark (Amazon Rekognition)

To verify real-world performance beyond synthetic cards, we tested **10 real-world images** from open Pakistani ANPR repositories on GitHub (`iAhsanJaved/Pakistani-License-Number-Plates-Data-Set`, `ZohairAbbas/Number-Plate-Detection`, `MuhammadRehanShakeel/helmet-violation-detector`, `sadaqatali01/Pakistani_Number_Plate_detection_Using_Yolo26n`) against live **Amazon Rekognition `DetectText`**:

- **Result:** **9 / 9 real Pakistani vehicle & plate photos** parsed accurately (`LEF-3503`, `MN-385`, `BRS-1500`, `LEB-6635`, `LEF-1406`, `DK-520`, `BWA-25-3598`, `LEP-3525A`) at **94.4%–100.0% confidence**, including noisy street backgrounds with windshields, billboards, and Arabic/Urdu decals — while **1 / 1 non-vehicle UI screenshot** safely returned `UNREADABLE` and routed to **Review Queue**.
- **Parser hardening from IRL testing:** Added stacked Punjab two-line parsing (`LETTERS-YY` above `SERIAL`, e.g. `LEB-09` + `6635` → `LEB-6635`) and uppercase/stopword filtering so English prose never triggers false plate matches.
- **Bundled IRL demo photos:** 4 street images (`IRL-LEF-3503.jpg`, `IRL-MN-385.jpg`, `IRL-BRS-1500.jpg`, `IRL-LEB-6635.jpg`) are included under **Live Scale → Real Photos** with driver windshields and bystander faces Gaussian-blurred for Rule 4 privacy.

---

## 6. Setup, Deploy & Mandatory Cleanup

### Run Locally Against Live AWS
```bash
./scripts/dev.sh
# Serves built UI + FastAPI on http://localhost:8000
```

### Multi-AZ High Availability Deploy & Failover Check (`enable_ha_alb = true`)
```bash
# In terraform/terraform.tfvars: set enable_ec2_hosting = true, enable_ha_alb = true
cd terraform && terraform apply -auto-approve && cd ..

./scripts/deploy.sh           # builds UI once, streams bundle to all EC2 nodes, checks ALB rotation
./scripts/deploy.sh --reseed  # optional: resets DynamoDB + S3 to clean synthetic demo state
./scripts/watch-logs.sh 1     # tail live ANSI AWS logs on node #1 (or pass 2 for node #2)
./scripts/ha-failover-test.sh # continuous /api/health probe showing AZ rotation & failover recovery
```

### Tear Down All AWS Resources After Judging (Zero Ongoing Spend)
```bash
./scripts/destroy.sh
```
*(Empties the private S3 bucket and runs `terraform destroy -auto-approve` across EC2, CloudFront, DynamoDB, SNS, and IAM.)*

---

## 7. Hackathon Disclosures (Rules 1–4)

- **Rule 1 (AWS Usage):** Real live calls to **S3, Rekognition, DynamoDB, SNS, EC2, CloudFront, and scoped IAM** provisioned via **Terraform**.
- **Rule 2 (Originality):** Built from scratch during *AWSome Build Hackathon 1.0* (11–12 Dec 2026).
- **Rule 3 (Human-in-the-Loop):** Flagged vehicles never auto-bill (held in `Review Queue`), and WhatsApp statements require explicit owner preview + confirmation logged to `kanta-audit-log`.
- **Rule 4 (Synthetic / Anonymised Data):** All seeded accounts, names (`* (Demo)`), phone numbers (`9230000001XX`), slip records, and synthetic plates are 100% synthetic; public street dataset photos have all windshields and bystander faces blurred.
