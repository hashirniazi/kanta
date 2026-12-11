# Domain Research Notes — Pakistani Weighbridge (Kanta) & Construction Material Yard

> **Privacy & Rule 4 Notice:** Names, phone numbers, truck plates, and monetary ledgers in the application are **100% synthetic/anonymised**. Insights below capture general operational patterns gathered from rural construction-materials & industrial weighbridge operations.

## 1. Operational Context: Why 24/7 Kanta Coverage Breaks Small Yards

1. **The Rawalpindi / Islamabad Post-10 PM Bottleneck:**
   - Heavy Transport Vehicles (HTVs) face daytime entry restrictions into Rawalpindi and Islamabad, pushing bulk construction deliveries (*saria*, crush/*bajri*, sand, cement, rebar pillars) into the **10:00 PM – 6:00 AM** window.
   - Meanwhile, rural construction sites outside municipal limits work actively during daylight hours (**6:00 AM – 10:00 PM**).
   - **Result:** A single rural material yard & public *kanta* effectively operates **24 hours a day**, forcing owners to pay overnight staffing or lose late-night fleet business and incur unlogged slips.

2. **Why Drivers Still Need a Physical Paper Parchi:**
   - Truck drivers crossing checkpoints, *mandis*, or contractor gates expect a **physical printed 80mm *parchi*** as proof of gross/tare/net weight — pure "paperless-only" apps fail on the ground.
   - Kanta keeps the physical printed slip at the bay **while** storing tamper-evident photo & PDF records in the cloud (`S3` + `DynamoDB`) and maintaining a scannable QR verification link.

3. **How Trusted Fleet Auto-Pass Solves Overnight Operations:**
   - Most night traffic for a material yard consists of repeat *thekedars* and registered fleet trucks.
   - A CCTV camera already watching the scale deck + AWS Rekognition verifies the license plate automatically against registered **Khata** vehicles, checks empty tare weight against historical baseline, records the fee by vehicle class, flips the driver's **Green light**, and prints the physical slip.
   - Any unknown truck, muddy plate, tare mismatch, or over-limit credit flips the **Red light** and alerts the owner (`AWS SNS`) for human review.

4. **How Khata Collection Actually Happens:**
   - Owners chase weekly/bi-weekly credit balances over **WhatsApp**, manually copying dates, plates, weights, and vehicle-class rates from paper registers.
   - Pre-formatting an editable bilingual (`EN` / `Roman Urdu` / `اردو`) itemized *khata* message cuts billing prep from minutes of ledger flipping to one confirmation click.

---

## 2. Field Notes From SMB Contact *(Fill / Refine Before Final Submission)*

- **Region / Corridor:** Rural material yard & weighbridge corridor near Rawalpindi / Islamabad *(exact town & business name omitted for anonymisation)*
- **Core Offerings:** Public/commercial *kanta* weighing + construction materials (rebar pillars, *saria*, crush/*bajri*, sand, cement)
- **Daily Volume (Est.):** `[TODO: e.g., ~XX trucks/day day shift + ~YY trucks/night after 10 PM]`
- **Night Operator Cost / Pain Point:** `[TODO: e.g., PKR XX,000/month night-shift munshi salary or missed midnight entries]`
- **Current Software Pain:** Legacy local desktop app with manual typing, no cloud backup, no automated WhatsApp *khata* breakdown, and zero night-shift camera verification.
- **Typical Vehicle-Class Weigh Fees (Seeded Defaults — Update With Contact's Exact Numbers):**
  - Shehzore / Pickup: `PKR 200` (1st/Single), `PKR 100` (2nd)
  - Tractor Trolley: `PKR 300` (1st/Single), `PKR 150` (2nd)
  - 6-Wheeler (Bedford / Mazda): `PKR 500` (1st/Single), `PKR 200` (2nd)
  - 10-Wheeler Dumper: `PKR 800` (1st/Single), `PKR 300` (2nd)
  - 18/22-Wheeler Trailer: `PKR 1,200` (1st/Single), `PKR 400` (2nd)
