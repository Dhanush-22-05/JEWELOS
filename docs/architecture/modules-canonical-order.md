# JewelOS Canonical ERP Modules & Navigation Specification

The JewelOS navigation architecture is canonical and locked. All 25 top-level modules are accessible strictly via the **left sidebar**, which serves as the exclusive navigation interface.

---

## 🔒 Canonical 25-Module Order

| # | Module Name | Route Prefix | Key Sub-Routes / Features |
|---|---|---|---|
| **1** | **Dashboard** | `/dashboard` | Operational metrics, daily sales, low stock alerts, quick actions |
| **2** | **Human Resources** | `/hr` | Departments (`/hr/departments`), Designations (`/hr/designations`), Employees (`/hr/employees`), Attendance (`/hr/attendance`), Leave (`/hr/leave`), Shifts (`/hr/shifts`), Payroll (`/hr/payroll`), Recruitment (`/hr/recruitment`), Performance (`/hr/performance`), Training (`/hr/training`), Documents (`/hr/documents`), Expenses (`/hr/expenses`), Reports (`/hr/reports`) |
| **3** | **CRM & Customers** | `/crm` | Customer profiles, loyalty tiers, relationship timeline, purchase history |
| **4** | **Sales** | `/sales` | Quotations, sales orders, invoices, returns, estimates |
| **5** | **Inventory** | `/inventory` | Stock balances, stock receipts, stock issues, transfers, adjustments, SKU lookups |
| **6** | **Gold & Precious Metals** | `/metals` | Bullion rates, fine weight calculation, purity master, metal ledger |
| **7** | **Diamond & Gemstones** | `/stones` | 4Cs master, diamond certs (GIA/IGI), gemstone valuation, parcel tracking |
| **8** | **Manufacturing** | `/manufacturing` | Bill of materials (BOM), production orders, casting, finishing, stages |
| **9** | **Karigar / Artisan** | `/karigars` | Karigar profiles, metal issue/receipt, wastage calculation, making charge settlement |
| **10** | **Design & CAD** | `/designs` | CAD repository, design approvals, 3D render gallery, customer custom orders |
| **11** | **Repair & Service** | `/repairs` | Intake receipts, job cards, stone replacement, polishing, delivery |
| **12** | **Purchase** | `/purchases` | Purchase orders, vendor receipts, purchase returns, price fixing |
| **13** | **Suppliers** | `/suppliers` | Supplier directory, bullion suppliers, payment terms, ledger |
| **14** | **Stores & Warehouses** | `/stores` | Vaults, branch retail locations, bin/rack management |
| **15** | **Accounts & Finance** | `/accounting` | Chart of accounts, journal entries, GST reports, cash & bank ledgers |
| **16** | **Billing & POS** | `/pos` | Fast barcode scanning, dual currency/rates, card/cash splits, receipt printing |
| **17** | **Marketing** | `/marketing` | Customer campaigns, festive promotions, SMS/WhatsApp notifications |
| **18** | **Logistics & Delivery** | `/logistics` | Vault transfers, transit security, delivery receipts, courier dispatch |
| **19** | **Quality Control** | `/qc` | Hallmarking (HUID), purity testing, weight variance, audit checks |
| **20** | **Reports & Analytics** | `/reports` | Gross margin analysis, sales register, tax summaries, stock age |
| **21** | **Branch Management** | `/branches` | Multi-showroom configurations, inter-branch policies, user assignments |
| **22** | **Notifications** | `/notifications` | Stock alerts, approval requests, system broadcasts, rate updates |
| **23** | **Administration** | `/admin` | System users, role management, permission assignment, tenant policies |
| **24** | **Settings** | `/settings` | Daily metal rates, tax slabs, company details, printer formats |
| **25** | **Developer / System** | `/system` | Database health, audit trails, API telemetry, system logs |

---

## 🚫 Navigation Invariants

1. **No Horizontal Intra-Page Tabs**: Upper horizontal navigation strips inside pages have been completely eliminated. All navigation must be driven through the left sidebar.
2. **Fixed Order**: The numerical order (1 through 25) is immutable. Module #2 is always Human Resources.
3. **No Splitting or Merging**: Modules must not be grouped into artificial dropdowns or split across separate menus.

