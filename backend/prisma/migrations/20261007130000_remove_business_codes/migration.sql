-- AlterTable: Remove obsolete business-code columns and constraints

-- Branch: drop business code
ALTER TABLE "Branch" DROP COLUMN IF EXISTS "code";

-- Customer: drop business code (customerNo)
ALTER TABLE "Customer" DROP COLUMN IF EXISTS "customerNo";

-- Department: drop business code
ALTER TABLE "Department" DROP COLUMN IF EXISTS "code";

-- Designation: drop business code
ALTER TABLE "Designation" DROP COLUMN IF EXISTS "code";

-- Employee: drop business code (employeeCode)
ALTER TABLE "Employee" DROP COLUMN IF EXISTS "employeeCode";

-- Product: drop business code (productCode)
ALTER TABLE "Product" DROP COLUMN IF EXISTS "productCode";

-- ProductCategory: drop business code
ALTER TABLE "ProductCategory" DROP COLUMN IF EXISTS "code";

-- ShiftMaster: drop business code
ALTER TABLE "ShiftMaster" DROP COLUMN IF EXISTS "code";

-- Supplier: drop business code (supplierCode)
ALTER TABLE "Supplier" DROP COLUMN IF EXISTS "supplierCode";

-- Tag: drop business codes (sku, designCode)
ALTER TABLE "Tag" DROP COLUMN IF EXISTS "sku",
DROP COLUMN IF EXISTS "designCode";

-- Warehouse: drop business code
ALTER TABLE "Warehouse" DROP COLUMN IF EXISTS "code";
