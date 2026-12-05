# JewelOS PostgreSQL & Prisma Schema Documentation

---

## 🗄️ Database Architecture

- **Database Engine**: PostgreSQL 17 (Default local port `5432`, database `jewelos`)
- **ORM**: Prisma 5 (`backend/prisma/schema.prisma`)
- **Primary Keys**: CUID (`@id @default(cuid())`)
- **Timestamps**: Automatic `@default(now())` on `createdAt` and `@updatedAt` on `updatedAt`

---

## 🏢 Multi-Tenant Data Model

Every master and transactional entity belongs to a tenant hierarchy:
- `companyId`: Foreign key to `Company.id` (mandatory on all enterprise records).
- `branchId`: Optional or mandatory foreign key to `Branch.id` depending on whether the entity is company-wide (e.g. `Department`, `ProductCategory`) or branch-specific (e.g. `Warehouse`, `StockBalance`, `InventoryItem`).

---

## 🔑 Elimination of Business Codes

In previous revisions, human-entered business codes (such as `employeeCode`, `customerNo`, `supplierCode`, `productCode`, `warehouseCode`) were stored as separate columns with unique constraints.

In the current schema:
1. **Obsolete Columns Dropped**: All human business codes have been cleanly removed via migration `20261007130000_remove_business_codes`.
2. **Technical Foreign Keys**: Relations link strictly via database primary keys (`departmentId`, `customerId`, `productId`, `supplierId`, `warehouseId`).
3. **SKU Retained**: The Stock Keeping Unit (`Product.sku`, `InventoryItem.sku`) is maintained as the physical inventory tracking and barcode identifier.

---

## 📊 Core Domain Tables

### 1. Identity & Access Control
- `User`: Global credentials, email, password hash, status.
- `Company`: Tenant organization entity.
- `Branch`: Individual retail showroom or workshop unit.
- `Role`: Security role definition (e.g. `OWNER`, `ADMIN`, `MANAGER`).
- `Permission`: Fine-grained permission codes.
- `RolePermission`: Mapping between roles and permissions.
- `UserCompanyMembership` & `UserBranchMembership`: Tenant grants binding users to companies and branches.

### 2. Human Resources
- `Department`: Organization departments (`id`, `name`, `description`, `companyId`).
- `Designation`: Job designations (`id`, `name`, `departmentId`, `companyId`).
- `Employee`: Staff profiles (`id`, `name`, `phone`, `email`, `departmentId`, `designationId`, `branchId`, `companyId`).
- `ShiftMaster`: Work shift definitions (`id`, `name`, `startTime`, `endTime`, `graceMinutes`).
- `AttendanceRecord`: Daily clock-in/out records (`employeeId`, `date`, `status`, `hoursWorked`).
- `LeaveRequest` & `LeaveBalance`: Leave tracking with approval status.
- `PayrollRecord`: Monthly salaries with exact decimal calculations.

### 3. Inventory & Metals
- `Product`: Jewellery and raw material catalogue (`sku`, `metalType`, `purity`, `grossWeight`, `netWeight`, `fineWeight`).
- `Warehouse`: Storage vaults and retail counters.
- `InventoryItem`: Physical serialized or lot inventory items.
- `StockBalance`: Current on-hand, available, and reserved balances.
- `InventoryLedger`: Immutable double-entry movement ledger (`RECEIPT`, `ISSUE`, `TRANSFER`, `ADJUSTMENT`).
- `GoldRate`: Daily bullion rates per purity and carat.

### 4. Sales & CRM
- `Customer`: Customer profiles (`firstName`, `lastName`, `mobile`, `email`, `panNo`).
- `SalesOrder`: Sales quotations and orders linking customer and product IDs.
- `SalesInvoice`: Tax invoices with GST breakdown.

