# Kanta — 24/7 Trusted-Fleet Weighbridge & Khata Console

**Track:** AWSome Build Hackathon 1.0 (GIKI) — *Karobar, Redefined* (`01 Orders & Operations` + `02 Customers`)  
**Live HTTPS Demo:** `https://d1qf11w0v6h9bk.cloudfront.net`  
**Driver Bay Light:** `https://d1qf11w0v6h9bk.cloudfront.net/bay-display?kanta=KNT-01`  
**Slip Verification Example:** `https://d1qf11w0v6h9bk.cloudfront.net/verify/KNT01-1001`

---

## 1. The Real Problem

Heavy Transport Vehicles (HTVs) are only permitted inside **Rawalpindi and Islamabad after 10:00 PM**, while rural construction sites outside city limits operate throughout the day. As a result, a rural construction-materials yard with an industrial weighbridge (*kanta*) effectively runs **24 hours a day**, forcing owners to pay overnight staffing or risk unlogged night slips and tare-weight leakage.

At the same time, truck drivers and *thekedars* still rely on a **physical printed 80mm *parchi*** at gates and checkpoints, and owners manage credit (*khata*) over **WhatsApp** using per-vehicle-class rates.

**Kanta** modernizes the yard without forcing drivers to install an app:
- **Trusted Fleet 24h Auto-Pass:** Registered vehicles pull onto the scale; the yard camera captures the number plate, **Amazon Rekognition** reads it, and a **deterministic Python rule engine** verifies confidence, vehicle trust, tare drift, and credit limit before flipping the driver's **Green** beacon, logging to **Khata**, and printing the physical 80mm *parchi* backed by an S3 PDF + QR code.
- **Human-in-the-Loop Guardrails:** Any unknown truck, muddy/low-confidence plate, tare-weight drift, or over-limit *khata* flips the beacon **Red**, fires an **Amazon SNS** alert, and pauses in the **Review Queue** until the owner approves or rejects.
- **Zero-Bloat 5-Tab Console:** Dark-mode interface with `EN | Roman Urdu | اردو (RTL)` toggle, live webcam ANPR capture, Review Queue, Parchis log, Khata (with `+ Add` party + inline fleet & **confirmed WhatsApp breakdown**), and digital Vehicle-Type Rate List.

---

## 2. AWS Architecture

```mermaid
flowchart LR
    Cam["Browser Webcam / Yard CCTV + Digital Scale"] -->|JPEG + Weight kg| CF["Amazon CloudFront (HTTPS)"]
    CF --> EC2["FastAPI + React on EC2 t3.micro (Scoped IAM Role)"]
    EC2 -->|1. Immutable Snapshot + 80mm PDF| S3["Amazon S3 (Private Vault)"]
    EC2 -->|2. DetectText ANPR| Rek["Amazon Rekognition"]
    Rek -->|Plate + BBox + Confidence| Rules["Deterministic Rule Engine (Python)"]
    EC2 -->|Ledger, Fleet, Rates, Tickets, Audit| DDB["Amazon DynamoDB (5 Tables)"]
    Rules -->|Clean Pass| Out1["GREEN Beacon + Khata + Printed Parchi + QR"]
    Rules -->|Flagged| Out2["RED Beacon + Review Queue (HITL) + SNS Alert"]
    Out2 --> SNS["Amazon SNS (Owner Email Alerts)"]
```

For full state-machine details, DynamoDB schemas, IAM scoping, and the physical RS-232/RTSP yard hardware bridge, see [`docs/architecture.md`](docs/architecture.md) and [`docs/research-notes.md`](docs/research-notes.md).

---

## 3. AWS Services & 24-Hour Cost Breakdown

Designed to run continuously for the entire hackathon well under a \$70 AWS credit budget (skipping ALB in favor of CloudFront HTTPS + single `t3.micro`):

| AWS Service | Role in Kanta | Est. 24-Hr Hackathon Cost |
| :--- | :--- | :--- |
| **Amazon EC2 (`t3.micro`)** | Hosts FastAPI backend + built React UI on port 80 | ~\$0.25 (or \$0 if Free Tier hrs remain) |
| **Amazon CloudFront** | Free HTTPS termination (required for live browser webcam & `/bay-display`) | \$0.00 (Always Free Tier) |
| **Amazon S3** | Private encrypted storage for raw CCTV/webcam snapshots & 80mm PDF *parchis* | <\$0.01 |
| **Amazon Rekognition (`DetectText`)** | Serverless plate OCR + bounding box + confidence (no on-site GPU) | ~\$0.05–\$0.10 (\$1 / 1,000 images) |
| **Amazon DynamoDB** | 5 `PAY_PER_REQUEST` tables partitioned by `kanta_id` + append-only `AuditLog` | <\$0.01 (Always Free Tier) |
| **Amazon SNS** | Instant email alert to remote owner whenever a truck triggers a Red flag | \$0.00 (1,000 emails/mo free) |
| **Total (24-Hour Demo)** | | **< \$0.50** |

*Production unit-economics note:* At ~100 trucks/day (~3,000 images/month), Rekognition + serverless storage/DB costs roughly **~\$3–4/month (~PKR 1,000–1,200/month)** compared against ~PKR 30,000–40,000/month for overnight operator coverage *(verify exact local payroll numbers in `docs/research-notes.md`)*.

---

## 4. Side-by-Side Live Demo Walkthrough

Open **Browser on the Left** (`https://d1qf11w0v6h9bk.cloudfront.net`) and **WSL Terminal on the Right** showing real-time ANSI pipeline logs (`[AWS S3]`, `[REKOGNITION]`, `[RULES]`, `[PDF + S3]`, `[DYNAMODB]`, `[AWS SNS]`, `[BEACON]`):

1. **Start live log tail in WSL:**
   ```bash
   ./scripts/watch-logs.sh
   ```
   *(If presenting from new conference-room Wi-Fi, update `ssh_cidrs` in `terraform/terraform.tfvars` with `"$(curl -4 -s https://checkip.amazonaws.com)/32"` and run `terraform apply -auto-approve` in `terraform/`, **or** use the local fallback `./scripts/dev.sh` → `http://localhost:8000` which still calls live AWS S3, Rekognition, DynamoDB & SNS.)*
2. **Use Live Webcam (`demo/plate_cards.html`), or click the quick `Real Photos` / `Plate Cards` presets in Live Scale:**
   - Includes **4 anonymised real-world Pakistani vehicle photos** (`LEF-3503`, `MN-385`, `BRS-1500`, `LEB-6635`, sourced from public GitHub ANPR datasets with windshields/bystander faces blurred per Rule 4) alongside 4 synthetic plate cards:
   - **`ICT-902`** (`28,450 kg`) → **GREEN** auto-pass (`OPEN_FIRST_WEIGH`), bills Khata, uploads snapshot & PDF to S3, flips `/bay-display` Green.
   - **`LES-4421`** (`26,800 kg`) → Matches seeded 1st weigh (`11,200 kg`) → computes `Net = 15,600 kg` and closes pair (`RECORDED_KHATA`).
   - **`RIK-771`** (`14,000 kg`) → **RED** `CREDIT_LIMIT_EXCEEDED` (balance `PKR 1,900` vs `2,000` limit) + **AWS SNS** alert.
   - **`KPK-884`** (or any custom plate typed into `demo/plate_cards.html`) → **RED** `UNKNOWN_VEHICLE` + **AWS SNS** alert → approve/register from **Review Queue**.
3. **Human-in-the-Loop Khata & WhatsApp:** Open **Khata** → click **`+ Add`** to register a business + trucks inline, or select a party → click **`Message on WhatsApp`** to review/edit the itemized Urdu / Roman Urdu / English statement before confirming dispatch.

### Optional: Subscribe Your Email for Live SNS Red-Flag Alerts
```bash
aws sns subscribe \
  --region us-east-1 \
  --topic-arn arn:aws:sns:us-east-1:608799855061:kanta-alerts \
  --protocol email \
  --notification-endpoint your-email@example.com
```
*(Confirm the AWS subscription email in your inbox, then trigger `KPK-884` or `RIK-771`.)*

---

## 5. Setup, Deploy & Mandatory Cleanup

### Prerequisites
- AWS CLI configured (`us-east-1`), Terraform `>= 1.5`, Python `3.12+`, Node `18+`

### Run Locally Against Live AWS
```bash
./scripts/dev.sh
# Opens FastAPI + built UI on http://localhost:8000
```

### Deploy Updates to EC2 + CloudFront
```bash
./scripts/deploy.sh           # builds UI, ships code over SSH, restarts systemd service
./scripts/deploy.sh --reseed  # optional: resets DynamoDB + S3 to synthetic demo state
```

### Tear Down All AWS Resources After Judging (Zero Ongoing Spend)
```bash
./scripts/destroy.sh
```
*(Empties the private S3 bucket and runs `terraform destroy -auto-approve` across EC2, CloudFront, DynamoDB, SNS, and IAM.)*

---

## 6. Hackathon Disclosures (Rules 1–4)

- **Rule 1 (AWS Usage):** Real live calls to **S3, Rekognition, DynamoDB, SNS, EC2, CloudFront, and scoped IAM** provisioned via **Terraform**.
- **Rule 2 (Originality):** Built from scratch during *AWSome Build Hackathon 1.0* (11–12 Dec 2026).
- **Rule 3 (Human-in-the-Loop):** Flagged vehicles never auto-bill (held in `Review Queue`), and WhatsApp *khata* messages require explicit owner preview + confirmation logged to `kanta-audit-log`.
- **Rule 4 (Synthetic Data):** All seeded accounts, names (`* (Demo)`), phone numbers (`9230000001XX`), license plates, and slip records are 100% synthetic/anonymised.

---

## 7. Demo Screenshots *(Add Before Final Submission)*

- `[Screenshot: Live Kanta Dark UI — Webcam + Rekognition BBox + 80mm Parchi + WSL Real-Time Logs]`
- `[Screenshot: Review Queue — Unknown / Over-Limit RED Hold + SNS Alert]`
- `[Screenshot: Khata — + Add Fleet Modal & Confirmed WhatsApp Breakdown]`
- `[Screenshot: Driver Bay Display (/bay-display) + Scanned QR Verification (/verify)]`
