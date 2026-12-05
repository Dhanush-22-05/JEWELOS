# JewelOS Business Domain Requirements

JewelOS solves specific operational challenges unique to the jewelry industry.

---

## 💎 Core Domain Specializations

### 1. High-Precision Metal Accounting
- **Gross, Net, and Fine Weight**: Jewelry items require 3-way weight tracking in grams with up to 3 decimal places:
  - `Gross Weight`: Total weight including metal, stones, and tags.
  - `Stone Weight`: Weight of embedded stones/diamonds.
  - `Net Weight`: Gross weight minus stone weight.
  - `Fine Weight`: Pure 24K gold equivalent, calculated via `Net Weight * (Fineness / 24)`.
- **Wastage & Melting Loss**: Scrap and manufacturing operations must record standard and actual melting loss.

### 2. Diamond & Gemstone 4Cs
- Tracking diamonds by Cut, Color, Clarity, Carat weight, and Certificate Issuer (GIA, IGI, HRD).
- Carat pricing with markup matrices and certification metadata.

### 3. Artisan (Karigar) Operations
- Issuance of pure gold / alloy granules to karigars.
- Return of finished ornaments with exact weighing.
- Settlement of labour charges (making charges per gram or per piece) and accounted wastage.

### 4. Indian Statutory Compliance & Tax
- **GST (Goods and Services Tax)**: 3% standard GST on precious jewelry (1.5% CGST + 1.5% SGST or 3% IGST), 5% on making charges.
- **HUID (Hallmark Unique Identification)**: 6-digit alphanumeric unique identifier issued by the Bureau of Indian Standards (BIS) for hallmarked pieces.
- **TCS & Form 60/PAN**: Mandatory PAN capture for high-value transactions.

### 5. Point of Sale & Retail Billing
- Dynamic rate calculation based on real-time gold rates.
- Instant barcode / RFID scanning with SKU lookup.
- Exchange of old gold with karat testing and purity deductions.

