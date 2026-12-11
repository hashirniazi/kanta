# Domain Research Notes — Pakistani Weighbridge (Kanta) & Construction Material Yard

> **Privacy & Rule 4 Notice:** Names, phone numbers, truck plates, and monetary ledgers in the application are **100% synthetic/anonymised**. Insights below capture real operational findings shared with permission from a rural construction-materials & commercial weighbridge (*kanta*) contact near Rawalpindi/Islamabad (business name, exact location, card numbers, and vehicle plate digits omitted/blurred).

---

## 1. Operational Context: Why 24/7 Kanta Coverage Breaks Small Yards

1. **The Rawalpindi / Islamabad Post-10 PM Bottleneck (60/40 Day-Night Split):**
   - Heavy Transport Vehicles (HTVs) face daytime entry restrictions into Rawalpindi and Islamabad, pushing bulk construction deliveries (*saria*, crush/*bajri*, sand, cement, rebar pillars) into the **10:00 PM – 6:00 AM** window.
   - Meanwhile, rural construction sites outside municipal limits work actively during daylight hours (**6:00 AM – 10:00 PM**), resulting in roughly a **60% day / 40% night** weighment split across all 24 hours.
   - At **~PKR 45,000/month per employee** (with staff already stretched across multiple yard responsibilities like loading, inventory, and dispatch), keeping human eyes glued to the scale shed round-the-clock is expensive and prone to missed entries.

2. **Before vs. After: Legacy `LOAD.EXE` on Offline Windows XP**

   ![Legacy LOAD.EXE weighbridge terminal on offline Windows XP](legacy-load-exe.jpg)
   *Real rural weighbridge terminal captured Dec 2026 (shared with permission; ticket card and vehicle plate numbers blurred for Rule 4 privacy).*

   What this single screen from an active rural yard proves:
   - **Offline Windows XP & 16-bit DOS (`LOAD.EXE`):** Network icon disconnected in the system tray; everything lives on a single local hard drive (`Card No` past **21,000+ tickets** accumulated since early–mid 2022). Because owners fear losing years of local disk records to a drive failure, staff must also maintain a **duplicate handwritten paper register**.
   - **Repeated Manual Inquiry & Weak Ledgering:** Operators manually type short vehicle numbers (4 digits only) and repeatedly ask drivers for empty vehicle weights by hand (`Tare`), leaving `Supplier Name` blank under rush and recording payment as a single `Amount Paid: Y/N` character.
   - **Physical Receipt (`** Printing **`) & `MAUNDS` Output:** Drivers and site gates still expect a printed physical slip displaying both kilograms and traditional **Maunds** (`50 kg`, `40 kg`, `37.50 kg` divisions). Kanta keeps the physical printed 80mm receipt while backing every ticket with an immutable cloud photo, PDF, and scannable QR verification link in `S3` + `DynamoDB`.
   - **Scale Already Wired (`F5-Read From Scale`):** The scale hardware already connects to the shed computer, meaning an edge bridge requires no replacement of the weighbridge deck itself.

---

## 2. Field Notes From Rural SMB Contact

- **Region / Corridor:** Rural material yard & commercial weighbridge corridor near Rawalpindi / Islamabad *(exact town & business identity omitted for anonymisation)*
- **Core Offerings:** Commercial *kanta* weighing + construction materials (rebar pillars, *saria*, crush/*bajri*, sand, cement)
- **Observed Volume & Split:** **21,000+ tickets since early–mid 2022** (~4 years of continuous operation), running roughly a **60% day / 40% night** split.
- **Staffing Reality:** **~PKR 45,000/month per employee**; yard employees split their time across multiple yard duties alongside operating the scale.
- **Observed Weigh Pricing & Two-Weigh Billing:**
  - Actual observed fees span **PKR 120 – PKR 450** from smallest to largest vehicle class (e.g., `T6` observed at `PKR 350` on `LOAD.EXE`).
  - Often drivers already know their empty vehicle weight and pay for a single weigh; when a customer requests both loaded and empty weighments (2-weigh service), **both weighs are billed separately to the ordering customer's account**.
  - *(Note: Kanta's live demo seeds editable sample tiers at `PKR 200–1,200` with optional paired 2nd-weigh handling and full rate editing in the **Rate List** tab.)*
- **Existing Yard Hardware:**
  - **An older shed desktop PC & monitor** (currently running offline Windows XP + `LOAD.EXE`) and a **physical ticket printer** — allowing Kanta's lightweight web console and edge bridge to run on existing shed hardware without buying a new computer.
  - **2 always-on CCTV cameras** already aimed continuously at the weighbridge deck.
  - **4 corner load cells** (one per deck edge) wired into a junction / microcontroller indicator box connected to the shed PC (`F5-Read From Scale`).

---

## 3. Real-World Risk Vectors Discovered & How Kanta Addresses Them

### A. Record Loss on Offline Legacy PCs & Duplicate Paper Registers (Primary Contact Pain Point)
- **Field Insight:** Because the shed runs `LOAD.EXE` strictly on a local offline Windows XP hard drive, a single disk crash or OS corruption risks wiping years of weigh history (21,000+ tickets since early–mid 2022) and unsettled customer balances — forcing staff to maintain a **duplicate handwritten paper register** and repeatedly re-ask drivers for empty vehicle weights (`Tare`).
- **How Kanta Mitigates It Today (`Amazon S3` + `DynamoDB`):**
  - **Encrypted Private S3 Vault (`kanta-vault-prod-*`):** Every weighment automatically uploads the raw camera JPEG snapshot and generated 80mm PDF receipt (`s3://.../photos/...` and `s3://.../parchis/...`) with `Block Public Access` enabled and AES-256 encryption at rest, giving the yard zero-maintenance off-site backup.
  - **Durable Ledger & Fleet Registry (`DynamoDB`):** All tickets (`kanta-weigh-events`), running customer balances (`kanta-parties`), saved per-vehicle empty weights (`baseline_tare_kg` in `kanta-vehicles`), and append-only audit logs (`kanta-audit-log`) persist in replicated cloud tables — replacing paper registers and eliminating repeated manual tare inquiries while keeping physical receipt printing intact at the bay.

### B. Unattended Scale Tampering via Inspection Manhole / Pit
- **Field Insight:** On unattended rural weighbridges, dishonest actors can climb into the weighbridge inspection **manhole/pit** and physically attach weights or tensioning rigging to the corner load cells to artificially inflate weight readings.
- **How Kanta Mitigates It Today:**
  - **Tare Drift Detection (`TARE_DRIFT`):** Every weigh-in compares measured weight against the vehicle's stored `baseline_tare_kg` tolerance band; unexpected inflation triggers a **RED** beacon, blocks auto-billing, fires an **AWS SNS** alert, and attaches high-res timestamped S3 camera evidence to the ticket in **Review Queue**.
  - **Immutable Audit Trail:** Every capture, approval, cash settlement, and account edit writes an append-only record to `kanta-audit-log` (unlike `LOAD.EXE`, where `Tare` sits editable beside `F3-Reject`).
- **Phase 2 Roadmap (Using Existing Hardware):** Subscribe the junction-box serial stream to emit **zero-load idle heartbeat checks** between trucks (alerting via SNS if unloaded baseline drifts >10 kg for >30s, catching pit rigging before a truck even mounts the deck) plus periodic pit/manhole motion snapshots from the second existing CCTV angle.

### C. Rented & Third-Party Trucks Not Owned by One Business
- **Field Insight:** Material buyers and contractors frequently dispatch **rented trucks** rather than permanent company-owned fleet vehicles — so one truck plate cannot always be hard-bound forever to a single customer account, and billing should follow **whoever ordered that specific load**.
- **How Kanta Handles It Safely Today:**
  - Because an unfamiliar rented truck plate is not in `kanta-vehicles`, Rekognition flags it as `UNKNOWN_VEHICLE` (`RED` beacon) and holds it in **Review Queue**.
  - Both **Assign Business Account** and **Vehicle Class** default to **`N/A`** (with **Save as Trusted** unchecked by default), preventing accidental auto-billing to the wrong customer or permanently locking a rented truck onto one party's fleet.
  - The owner selects the **ordering customer's account** and **vehicle class** (leaving **Save as Trusted** unchecked for a one-off rental), or bills **Mark Cash Paid** (`Walk-In Cash`) for that single load.
- **Phase 2 Roadmap:** Add a **Temporary / Time-Bounded Trip Pass** (e.g., `24h` / single-order PIN or WhatsApp booking token linking a rented plate to a specific buyer for one job without polluting permanent fleet registries).
