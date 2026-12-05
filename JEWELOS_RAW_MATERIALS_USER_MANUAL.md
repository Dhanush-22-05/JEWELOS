# JewelOS — Raw Materials, Ready-Made Stock & Manufacturing Integration
## Complete End-to-End User Manual & Standard Operating Procedures (SOP)

---

### Executive Overview & Core Principle

In **JewelOS**, physical inventory is architecturally divided into two distinct worlds:
1. **Raw Materials & Processing Stock**: Bullion bars, raw grains, melting scrap, loose diamonds, and loose gemstones. These are un-tagged manufacturing inputs tracked by gross weight, net weight, fine metal content, purity, carat weight, and piece counts.
2. **Ready-Made Retail Jewellery**: Completed necklaces, rings, bangles, earrings, and pendants intended for retail sale. These are uniquely tagged with barcode labels, Hallmark Unique Identification (HUID), making charges, and retail selling prices.

> [!IMPORTANT]
> **Cardinal Inventory Rule**: Raw materials (such as 24K bullion bars, molten recovery ingots, loose certified diamond packets, and gem lots) must **never** be mixed with retail ready-made jewellery. They are received, issued, and returned through dedicated workflows and must never have retail jewellery tags attached to them.

---

## 1. System Navigation & Functional Ownership

Every feature in JewelOS resides exclusively under its designated sidebar section. No duplicates exist.

| Module | Canonical URL | Actual Screen Name | Functional Ownership |
| :--- | :--- | :--- | :--- |
| **Inventory** | `/inventory` | **Inventory Hub & Stock Entry** | Ready-made retail jewellery stock entry, warehouse balance overview, inter-branch transfers, stock count audits. |
| **Gold & Precious Metals** | `/metals` | **Gold & Precious Metals Hub** | Raw gold, silver, and platinum receipts, daily market rates, melting & recovery batches, chemical refining, and metal ledger. |
| **Diamond & Gemstones** | `/stones` | **Diamond & Gemstones Hub** | Diamond Stock Entry Workbench, loose diamond inventory, gemstone inventory, 4C certification dossier, and stone ledger. |
| **Karigar / Artisan** | `/karigars` | **Karigar & Artisan Management** | Material issue to goldsmiths, material returns & scrap recovery, artisan custody balances, labour settlement, and wastage limits. |
| **Manufacturing** | `/manufacturing` | **Manufacturing Workspace** | Production Orders (MO), Bills of Materials (BOM), Job Cards (JC), material issuance to orders, production output, and costing. |

---

## 2. Separate Raw-Material vs. Ready-Made Stock Entry

### 2.1 Ready-Made Jewellery Stock Entry (Retail Finished Goods)
- **Navigation Path**: Sidebar → **Inventory** → **Inventory Hub** (`/inventory`) → **+ New Stock Entry** button
- **Purpose**: Entering finished rings, necklaces, bangles, and pendants received from suppliers or ready for immediate sale.
- **Workflow & Supported Fields**:
  1. Open the **New Stock Entry** modal via the **+ New Stock Entry** button on the Inventory Hub page.
  2. **Product & Category**: Select Product from Product Master catalogue; select Jewellery Category (*Ring*, *Necklace*, *Bangle*, *Chain*, *Earrings*, *Bracelet*, *Pendant*, *Anklet*, *Mangalsutra*, *Nose pin*, *Toe ring*, *Coin*, or *Other Jewellery*).
  3. **Metal & Purity**: Select Metal Type (`Gold`, `Silver`, or `Platinum`) and Purity (e.g. `22K (916)`, `18K (750)`, `Silver 925`, `Platinum 950`).
  4. **Item Identification**: Review auto-generated sequential Item Code (e.g. `JWL-000101`), SKU, auto-assigned Barcode, and optional 6-character BIS Hallmark HUID.
  5. **Weights & Stone Details**: Enter Gross Weight (g) and Stone / Deductions (g). The system calculates Net Weight ($\text{Gross} - \text{Stone}$) and Fine Metal Content ($\text{Net} \times \text{Purity}$) automatically. Specify Stone Details where applicable (e.g. melee diamond counts or CZ stone descriptions).
  6. **Sourcing & Commercials**: Enter Quantity (pieces), Supplier / Vendor name, Purchase Cost Price (₹), and Retail Selling Price (₹).
  7. **Save & Tag**: Click **Receive Stock** to atomically save the item, update inventory stock balance, record a `RECEIPT` movement in `InventoryLedger`, and allocate an automatic jewellery tag ready for printing under **Tags & HUID** (`/tags`).

---

### 2.2 Raw Metal Stock Entry (Gold, Silver, Platinum)
- **Navigation Path**: Sidebar → **Gold & Precious Metals** → **Metal Receipts** tab (`/metals?tab=receipts`)
- **Purpose**: Recording purchased bullion bars, coins, grains, or opening vault stock.
- **Form Fields & Validation**:
  - **Metal Type**: `GOLD`, `SILVER`, or `PLATINUM`.
  - **Purity / Fineness**: `24K (999)`, `22K (916)`, `18K (750)`, `Silver 999`, `Silver 925`, or `Platinum 950`.
  - **Gross Weight (g)**: Exact scale weight.
  - **Deductions (g)**: Dust/dross or packing deduction.
  - **Net Weight (g)**: Calculated automatically ($\text{Net} = \text{Gross} - \text{Deductions}$).
  - **Fine Metal Content (g)**: Calculated with decimal precision:
    $$\text{Fine Weight} = \text{Net Weight} \times \frac{\text{Purity Percentage}}{100}$$
  - **Purchase Rate**: Spot rate per gram in ₹.
  - **Supplier / Purchase Reference**: Vendor name, invoice #, and receipt date.
  - **Destination Vault**: Secure raw vault (e.g. *Central Raw Vault A*).
- **Ledger Impact**: Exactly one `METAL_RECEIPT` credit is recorded in `MetalLedgerReference` and `InventoryLedger`. It increases raw vault balance and is **never** added to retail jewellery stock.

---

### 2.3 Raw Diamond Stock Entry (Natural & Lab-Grown)
- **Navigation Path**: Sidebar → **Diamond & Gemstones** → **Diamond Stock Entry** tab (`/stones?tab=entry`)
- **Purpose**: Entering loose stones (melee parcels or individual solitaire diamonds).
- **Form Fields & Validation**:
  - **Origin**: `Natural Mined` or `Lab-Grown (CVD / HPHT)`.
  - **Carat Weight**: Between `0.01` and `100.00` carats (zero, negative, or $>100$ ct rejected inline).
  - **Shape & Cut Grade**: Round Brilliant, Princess, Cushion, Oval, Emerald, Pear, Heart, Marquise; Excellent/Very Good/Good.
  - **Color Grade**: D through Z.
  - **Clarity Grade**: FL, IF, VVS1, VVS2, VS1, VS2, SI1, SI2, I1-I3.
  - **Certification Details**: Laboratory (GIA, IGI, HRD, SGL) and Certificate Number.
    > [!NOTE]
    > **Duplicate Protection**: The system prevents entering duplicate certificate numbers for the same lab within your company.
  - **Automatic Barcode**: Automatically generated unique tracking barcode (e.g. `DIA-000001`) saved in `DiamondMaster` and linked to `InventoryItem`.
- **Ledger Impact**: Exactly one `STONE_RECEIPT` transaction recorded in `StoneGemLedgerReference`.

---

### 2.4 Raw Gemstone Stock Entry
- **Navigation Path**: Sidebar → **Diamond & Gemstones** → **Gemstone Inventory** tab (`/stones?tab=gemstones`)
- **Purpose**: Recording loose rubies, emeralds, sapphires, pearls, and navratna stones.
- **Key Fields**:
  - **Variety**: Emerald, Ruby, Blue Sapphire, Yellow Sapphire, Opal, etc.
  - **Origin**: Natural vs. Synthetic/Treated.
  - **Measurement Units**: Always tracked in **Carats (ct)** and **Piece Count (pcs)**. Gemstones are never forced into gold gram units.
  - **Purchase Cost & Supplier Reference**.

---

## 3. Issuing Materials to Karigar / Workshop

When an artisan begins work on an order or repair, raw materials must be transferred into their custody.

### Step-by-Step Procedure:
1. Navigate to **Karigar / Artisan** (`/karigars`).
2. Click the **Issue Material** button in the top header.
3. In the modal:
   - **Select Karigar / Artisan**: e.g., *Rajesh (Gold Smith)*. The modal displays their current metal balance in custody.
   - **Material Category**: Select `Gold`, `Silver`, `Platinum`, `Loose Diamonds`, or `Loose Gemstones`.
   - **Stock Selection**: The system fetches real-time available stock in the source vault.
   - **Quantity / Weight**: Enter weight in grams (or carats for stones).
     > [!WARNING]
     > **Stock Overdraft Guard**: If you enter a weight exceeding the available vault balance, the submission is rejected with an inline error: `Cannot issue Xg. Available stock is only Yg`.
   - **Job Card # / Production Order #**: Optional link to manufacturing order (e.g. `MFG-2001`).
   - **Expected Return Date & Instructions**: e.g. *Casting for bridal necklace set*.
4. Click **Confirm & Issue Material**.

### System Impact:
- Source raw vault stock is deducted immediately.
- Artisan material custody balance increases by the issued weight.
- An immutable `PRODUCTION_ISSUE` movement is written to `InventoryLedger` and `MetalLedgerReference`.
- The transaction links to the Job Card and updates order material status.

---

## 4. Material Return & Reconciliation

When the artisan finishes or returns unworked metal, open **Record Return**.

### Step-by-Step Procedure:
1. Navigate to **Karigar / Artisan** (`/karigars`).
2. Click **Record Return**.
3. In the modal:
   - **Returning Karigar**: e.g., *Rajesh (Gold Smith)*.
   - **Return Type**:
     - `Completed Jewellery`: Finished rings/bangles ready for retail QC.
     - `Scrap / Recovered Metal`: Runner scrap, filing dust, sprues.
     - `Unused Raw Metal`: Unmelted raw grain/bullion returned to vault.
     - `Unused Diamonds / Gemstones`: Unset stones returned to vault.
   - **Original Issued Weight**: e.g., $100.000\text{ g}$.
   - **Returned Physical Weight**: e.g., $4.000\text{ g}$ (unused raw metal).
   - **Recovered Scrap**: e.g., $1.000\text{ g}$ (runner scrap).
   - **Completed Jewellery**: e.g., $94.000\text{ g}$ (finished jewellery output).
   - **Total Accounted**: $4.000\text{ g} + 1.000\text{ g} + 94.000\text{ g} = 99.000\text{ g}$.
   - **Unexplained Difference**: Calculated in real time:
     $$\text{Unexplained Difference} = \text{Issued Weight} - \text{Total Accounted Weight}$$
     $$100.000\text{ g} - (4.000\text{ g} + 1.000\text{ g} + 94.000\text{ g}) = 1.000\text{ g}$$
     > [!WARNING]
     > **Discrepancy Investigation Trigger**:
     > The system flags the $1.000\text{ g}$ difference for investigation (`FLAGGED_FOR_INVESTIGATION`).
     > The $1.000\text{ g}$ difference is **not** classified as approved process wastage. It is highlighted with an alert so supervisors can investigate physical loss, theft, or scale calibration before sign-off.
   - **Destination Vault**: e.g. *Finished Goods Vault* for completed items, or *Central Raw Vault* for scrap and unused metal.
4. Click **Confirm & Receive Return**.

### System Impact:
- Karigar material balance decreases by the returned weight plus accepted wastage.
- Completed jewellery is received into finished stock; scrap is received into recovery stock.
- An immutable `PRODUCTION_RETURN` entry is posted to the ledger.
- Over-returns (attempting to return more than was issued) are strictly rejected by database boundary constraints.

---

## 5. BOM & Manufacturing Integration Workflow

The manufacturing engine links raw materials to finished products without double-counting:

```
[ Raw Vault Stock ]  ──(Issue Material)──>  [ Karigar Custody / WIP ]
                                                     │
                                           (Production Output)
                                                     ▼
                                          [ Finished Goods Vault ]
                                                     +
                                          [ Scrap Recovery Vault ]
```

1. **Bill of Materials (BOM)**:
   - Located at `/manufacturing/boms`.
   - Defines standard recipe per piece: e.g. $22.5\text{ g}$ 22K Gold $+ 1.20\text{ ct}$ Diamonds $+ 1.2\%$ allowed casting wastage.
2. **Production Order (MO)**:
   - Created at `/manufacturing/orders`.
   - Calculates total gross raw metal and diamond requirements for batch quantity.
3. **Job Cards (JC)**:
   - Created at `/manufacturing/job-cards`.
   - Allocated to specific Karigars by department (Casting, Filing, Stone Setting, Polishing).
4. **Production Output**:
   - Recorded at `/manufacturing/outputs`.
   - Generates the finished retail pieces into finished goods inventory and updates remaining order balance.

---

## 6. Complete Worked Example 1: 22K Gold Necklace Manufacturing

### Phase 1: Receive Raw Bullion
- **Action**: Purchasing 100 grams of 24K raw bullion from *ABC Bullion Refiners*.
- **Screen**: `/metals?tab=receipts` → **New Metal Receipt**.
- **Inputs**:
  - Metal: `GOLD` | Purity: `24K (999)`
  - Gross Weight: `100.000 g` | Deductions: `0.000 g` | Net: `100.000 g`
  - Fine Weight: $100.000 \times 0.999 = 99.900\text{ g}$
  - Rate: `₹7,200 / g` | Total Cost: `₹7,20,000`
  - Destination: `Central Raw Vault A`
- **Result**: Raw vault gold balance increases by `100.000 g`.

### Phase 2: Issue to Goldsmith for Casting
- **Screen**: `/karigars` → **Issue Material**.
- **Inputs**:
  - Karigar: `Rajesh (Gold Smith)`
  - Material: `Gold` | Purity: `22K`
  - Weight: `50.000 g` | Job No: `MFG-2001`
- **Result**:
  - Raw vault gold balance: $100.000 - 50.000 = 50.000\text{ g}$.
  - Rajesh custody balance: `50.000 g`.

### Phase 3: Production Return & Reconciliation
- **Physical Outcome**:
  - Finished Necklace Weight: `48.800 g`
  - Recovered Runner Scrap: `0.700 g`
  - Casting Loss / Wastage: `0.500 g` ($1.0\%$ of $50\text{ g}$, within allowed benchmark)
  - Unexplained Difference: $50.000 - (48.800 + 0.700 + 0.500) = 0.000\text{ g}$.
- **Screen**: `/karigars` → **Record Return**.
  - Return Type: `COMPLETED_JEWELLERY` | Weight: `48.800 g` | Destination: `Finished Goods Vault`.
  - Scrap recorded: `0.700 g` | Destination: `Central Raw Vault A`.
- **Result**:
  - Rajesh custody balance: $50.000 - 50.000 = 0.000\text{ g}$.
  - Finished Goods Vault receives 1 completed necklace ready for tag generation.

---

## 7. Complete Worked Example 2: Certified Solitaire Diamond Ring

### Phase 1: Register Certified Diamond
- **Screen**: `/stones?tab=entry` (Diamond Stock Entry Workbench).
- **Inputs**:
  - Origin: `Natural Mined`
  - Carat Weight: `1.25 ct`
  - Shape: `Round Brilliant` | Cut: `Excellent`
  - Color: `E` | Clarity: `VVS1`
  - Lab: `GIA` | Certificate Number: `GIA-2194820194`
  - Cost Price: `₹2,80,000`
- **Result**:
  - Unique barcode generated: `DIA-000045`.
  - Loose diamond stock updated in Central Diamond Vault.

### Phase 2: Issue Diamond to Stone Setter
- **Screen**: `/karigars` → **Issue Material**.
- **Inputs**:
  - Karigar: `Vikram (Setter)`
  - Material: `Loose Diamonds` | Purity: `VVS1 / E`
  - Quantity / Weight: `1 piece` / `1.25 ct`
  - Job No: `MFG-2002` (Solitaire Ring Setting)
- **Result**:
  - Vault loose diamond balance decreases by $1.25\text{ ct}$.
  - Vikram custody balance increases by $1.25\text{ ct}$.

### Phase 3: Receive Completed Solitaire Ring
- **Screen**: `/karigars` → **Record Return**.
- **Inputs**:
  - Return Type: `COMPLETED_JEWELLERY`
  - Description: `18K White Gold Solitaire Diamond Ring (GIA 1.25ct)`
  - Gross Weight: `4.850 g` (includes $4.60\text{ g}$ gold mount $+ 0.25\text{ g}$ diamond weight).
  - Wastage: `0.00 ct`.
- **Result**:
  - Vikram custody balance cleared.
  - Retail ring ready for hallmarking and sale in showroom.

---

## 8. Investigating Stock Discrepancies & Audit Diagnostics

If stored warehouse balances ever appear inconsistent with physical counts:
1. **Open Metal Ledger History**:
   - Go to `/metals?tab=history` or `/metals?tab=ledger`.
   - Filter by date range, warehouse, and metal type.
   - Every movement has a corresponding `receiptNumber`, `issueNumber`, or `movementNumber`.
2. **Reconciliation Formula**:
   $$\text{Closing Balance} = \text{Opening Balance} + \sum \text{Receipts} + \sum \text{Returns} - \sum \text{Issues} - \sum \text{Processing Losses}$$
3. **Audit Diagnostic Checklist**:
   - [ ] Verify that no unposted draft receipts are counted in stock.
   - [ ] Check if old gold buyback scrap was properly routed to melting.
   - [ ] Verify that Karigar material balances agree with the sum of active Job Card issues minus returns.
   - [ ] Ensure that inter-vault transfers have identical debit and credit weights.

---

*JewelOS ERP Platform — Gold, Precious Metals & Manufacturing Integration Standard Operating Procedure.*

