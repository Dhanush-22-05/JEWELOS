# JewelOS Prisma Migration History

This document records the physical database migration sequence applied to PostgreSQL. All migrations are tracked by Prisma in `_prisma_migrations`.

---

## 📜 Applied Migrations (17 Total)

| # | Migration Directory | Description | Status |
|---|---|---|---|
| **1** | `20261002200000_init_database` | Initial database bootstrap | **Applied** |
| **2** | `20261002210000_add_missing_indexes` | Performance indexes on foreign keys | **Applied** |
| **3** | `20261002220000_owner_password_reset_audit` | Password reset security audit logging | **Applied** |
| **4** | `20261003180000_rbac_foundations` | Role, Permission, RolePermission models | **Applied** |
| **5** | `20261004120000_onboarding_workflow` | Employee onboarding flow | **Applied** |
| **6** | `20261004160000_fix_membership_models` | UserCompanyMembership and UserBranchMembership | **Applied** |
| **7** | `20261004200500_customer_mutation_permissions` | Permission codes for customer mutations | **Applied** |
| **8** | `20261004220000_production_lockdown` | Production security hardening | **Applied** |
| **9** | `20261006010000_phase2_master_data` | Master data entities | **Applied** |
| **10** | `20261006020000_phase3_inventory_engine` | Stock balances, inventory items, ledger | **Applied** |
| **11** | `20261006030000_phase4_purchase_engine` | Purchase orders, supplier tracking | **Applied** |
| **12** | `20261006040000_phase5_sales_pos` | Sales orders, quotations, invoices | **Applied** |
| **13** | `20261006050000_phase6_gold_precious_metals` | Metal ledger, purity, gold rates | **Applied** |
| **14** | `20261006060000_phase7_diamond_gemstone` | Diamond 4Cs, certifications, parcels | **Applied** |
| **15** | `20261006070000_phase8_manufacturing_engine` | BOM, production orders, stages | **Applied** |
| **16** | `20261006080000_phase9_human_resources` | HR models (attendance, leave, payroll, shifts) | **Applied** |
| **17** | `20261007130000_remove_business_codes` | Complete removal of obsolete business code columns | **Applied** |

---

## 🛠️ Verification Command
```bash
npx prisma migrate status
```
Output:
```
17 migrations found in prisma/migrations
Database schema is up to date!
```

