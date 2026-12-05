# JewelOS Backend Testing Guide

---

## 🧪 Testing Architecture

- **Test Runner**: Node.js built-in test runner (`tsx --test "src/**/*.test.ts"`)
- **Assertions**: `node:assert/strict`
- **Execution Command**:
  ```bash
  npm test
  ```
- **Type Checking**:
  ```bash
  npm run typecheck
  ```

---

## 📋 Test Suites & Coverage

The backend test suite executes 73+ tests covering:
1. **Public vs. Protected Routes**: Public `/health` and `/auth/login`; protected domain routes.
2. **Authentication Middleware**: Bearer token parsing, malformed claims, token version invalidation.
3. **Authorization & RBAC**: Tenant membership resolution, branch boundary enforcement, OWNER permission inheritance.
4. **Domain Services**:
   - `SettingsService`: Gold rates and tax configuration.
   - `HrService`: Leave validation, exact decimal payroll calculations.
   - `InventoryService`: Fine weight calculations, negative stock protection, stock transfers, adjustments, barcode/SKU lookup.
   - `WarehousesService`: Hierarchy and bin management.
   - `ManufacturingService`: BOM management, stage transitions.
   - `SuppliersService`: Master data and pagination.
   - `Department & Designation Services`: Organization hierarchies.
   - `EmployeesService`: Record management and state changes.
   - `ProductsService`: Jewellery specifications.
   - `MetalsService`: Fineness and fine metal calculations.
   - `StonesService`: Diamond valuation matrices.
   - `SalesService` & `PurchasesService`: Order workflows.

---

## 🔒 Verification Scripts

The backend includes standalone verification scripts for regression testing against live PostgreSQL:
- `backend/verify_database_safety.ts`: Validates physical table row counts, dropped columns, and foreign key constraints.
- `backend/verify_phase9_e2e.ts`: Executes a 30-step live PostgreSQL end-to-end audit for the Human Resources module.
- `backend/verify_crud_and_workflows.ts`: Verifies end-to-end multi-entity CRUD and inventory transactions without business codes.

