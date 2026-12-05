# Inventory Item Codes

Item Codes are internal, company-scoped inventory identifiers. They are separate from catalogue SKU and Barcode. The stock-entry form does not generate or repurpose HUID; official HUIDs remain part of hallmark/tag workflows. Codes use an approved three-letter type prefix and a six-digit minimum, for example `RNG-000001`.

| Item type | Prefix |
| --- | --- |
| General jewellery | `JWL` |
| Ring | `RNG` |
| Necklace | `NKL` |
| Bangle | `BGL` |
| Chain | `CHN` |
| Earrings | `EAR` |
| Bracelet | `BRC` |
| Pendant | `PND` |
| Anklet | `ANK` |
| Mangalsutra | `MGS` |
| Nose pin | `NSP` |
| Toe ring | `TOR` |
| Coin | `CNI` |
| Gold bullion | `GBL` |
| Silver bullion | `SBL` |
| Platinum bullion | `PBL` |
| Diamond | `DMD` |
| Gemstone | `GEM` |
| Raw material | `RMT` |
| Consumable | `CNS` |
| Other jewellery | `OTH` |

Jewellery category names from linked catalogue products are normalized to the corresponding jewellery type when possible. Metal/purity does not change the prefix, so a silver ring also uses `RNG`.

The backend atomically increments a company-and-prefix counter in PostgreSQL and persists a reservation before returning a code. Receipt creation claims that reservation inside the same transaction as the inventory item and ledger movement. Unused reservations are intentionally retained, so cancelling a form may leave a gap but cannot cause code reuse.
