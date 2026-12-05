-- CreateTable
CREATE TABLE IF NOT EXISTS "Supplier" (
    "id" TEXT NOT NULL,
    "supplierCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "businessName" TEXT,
    "contactPerson" TEXT,
    "phone" TEXT NOT NULL,
    "alternatePhone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "city" TEXT,
    "state" TEXT,
    "country" TEXT NOT NULL DEFAULT 'India',
    "pincode" TEXT,
    "gstin" TEXT,
    "panNo" TEXT,
    "supplierType" TEXT NOT NULL DEFAULT 'WHOLESALER',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "paymentTerms" TEXT,
    "creditLimit" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "bankDetails" JSONB,
    "notes" TEXT,
    "companyId" TEXT,
    "branchId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "Department" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "companyId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Department_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "Designation" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "companyId" TEXT NOT NULL,
    "departmentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Designation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "Employee" (
    "id" TEXT NOT NULL,
    "employeeCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "dateOfJoining" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "departmentId" TEXT,
    "designationId" TEXT,
    "reportingManagerId" TEXT,
    "address" TEXT,
    "city" TEXT,
    "state" TEXT,
    "pincode" TEXT,
    "emergencyContact" JSONB,
    "documents" JSONB,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ProductCategory" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "companyId" TEXT,
    "parentCategoryId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "Product" (
    "id" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "productCode" TEXT NOT NULL,
    "barcode" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "productType" TEXT NOT NULL DEFAULT 'JEWELLERY',
    "categoryId" TEXT,
    "collection" TEXT,
    "brand" TEXT,
    "metalType" TEXT,
    "purity" TEXT,
    "grossWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "netWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "fineWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "stoneWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "makingCharge" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "makingChargeType" TEXT NOT NULL DEFAULT 'PER_GRAM',
    "labourCharge" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "wastagePercent" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "taxRate" DECIMAL(5,2) NOT NULL DEFAULT 3.0,
    "hsnCode" TEXT DEFAULT '7113',
    "costPrice" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "sellingPrice" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "companyId" TEXT,
    "branchId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "MetalPurityMaster" (
    "id" TEXT NOT NULL,
    "metal" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "purityPercent" DECIMAL(6,3) NOT NULL,
    "fineness" INTEGER NOT NULL,
    "karat" DECIMAL(4,1),
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "companyId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MetalPurityMaster_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "DiamondMaster" (
    "id" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "shape" TEXT NOT NULL,
    "cut" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "clarity" TEXT NOT NULL,
    "carat" DECIMAL(8,4) NOT NULL,
    "dimensions" TEXT,
    "certificateNumber" TEXT,
    "certificateIssuer" TEXT,
    "certificateDate" TIMESTAMP(3),
    "costPrice" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "sellingPrice" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'IN_STOCK',
    "companyId" TEXT,
    "branchId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DiamondMaster_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "GemstoneMaster" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "variety" TEXT,
    "color" TEXT,
    "origin" TEXT,
    "treatment" TEXT,
    "qualityGrade" TEXT,
    "unit" TEXT NOT NULL DEFAULT 'CARAT',
    "ratePerUnit" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "companyId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GemstoneMaster_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "UnitOfMeasurement" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "baseUnitCode" TEXT,
    "conversionFactor" DECIMAL(12,6) NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UnitOfMeasurement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Supplier_supplierCode_key" ON "Supplier"("supplierCode");
CREATE INDEX IF NOT EXISTS "Supplier_companyId_branchId_idx" ON "Supplier"("companyId", "branchId");
CREATE INDEX IF NOT EXISTS "Supplier_status_idx" ON "Supplier"("status");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Department_companyId_code_key" ON "Department"("companyId", "code");
CREATE INDEX IF NOT EXISTS "Department_companyId_status_idx" ON "Department"("companyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Designation_companyId_code_key" ON "Designation"("companyId", "code");
CREATE INDEX IF NOT EXISTS "Designation_companyId_departmentId_idx" ON "Designation"("companyId", "departmentId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Employee_employeeCode_key" ON "Employee"("employeeCode");
CREATE INDEX IF NOT EXISTS "Employee_companyId_branchId_idx" ON "Employee"("companyId", "branchId");
CREATE INDEX IF NOT EXISTS "Employee_companyId_departmentId_idx" ON "Employee"("companyId", "departmentId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ProductCategory_companyId_parentCategoryId_idx" ON "ProductCategory"("companyId", "parentCategoryId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Product_sku_key" ON "Product"("sku");
CREATE UNIQUE INDEX IF NOT EXISTS "Product_barcode_key" ON "Product"("barcode");
CREATE INDEX IF NOT EXISTS "Product_companyId_branchId_idx" ON "Product"("companyId", "branchId");
CREATE INDEX IF NOT EXISTS "Product_categoryId_status_idx" ON "Product"("categoryId", "status");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "MetalPurityMaster_metal_code_key" ON "MetalPurityMaster"("metal", "code");
CREATE INDEX IF NOT EXISTS "MetalPurityMaster_status_idx" ON "MetalPurityMaster"("status");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "DiamondMaster_sku_key" ON "DiamondMaster"("sku");
CREATE INDEX IF NOT EXISTS "DiamondMaster_companyId_branchId_status_idx" ON "DiamondMaster"("companyId", "branchId", "status");
CREATE INDEX IF NOT EXISTS "DiamondMaster_certificateNumber_idx" ON "DiamondMaster"("certificateNumber");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "GemstoneMaster_code_key" ON "GemstoneMaster"("code");
CREATE INDEX IF NOT EXISTS "GemstoneMaster_status_idx" ON "GemstoneMaster"("status");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "UnitOfMeasurement_code_key" ON "UnitOfMeasurement"("code");
CREATE INDEX IF NOT EXISTS "UnitOfMeasurement_status_idx" ON "UnitOfMeasurement"("status");

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Supplier_companyId_fkey') THEN
    ALTER TABLE "Supplier" ADD CONSTRAINT "Supplier_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Supplier_branchId_companyId_fkey') THEN
    ALTER TABLE "Supplier" ADD CONSTRAINT "Supplier_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Department_companyId_fkey') THEN
    ALTER TABLE "Department" ADD CONSTRAINT "Department_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Designation_companyId_fkey') THEN
    ALTER TABLE "Designation" ADD CONSTRAINT "Designation_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Designation_departmentId_fkey') THEN
    ALTER TABLE "Designation" ADD CONSTRAINT "Designation_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Employee_companyId_fkey') THEN
    ALTER TABLE "Employee" ADD CONSTRAINT "Employee_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Employee_branchId_companyId_fkey') THEN
    ALTER TABLE "Employee" ADD CONSTRAINT "Employee_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Employee_departmentId_fkey') THEN
    ALTER TABLE "Employee" ADD CONSTRAINT "Employee_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Employee_designationId_fkey') THEN
    ALTER TABLE "Employee" ADD CONSTRAINT "Employee_designationId_fkey" FOREIGN KEY ("designationId") REFERENCES "Designation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Employee_reportingManagerId_fkey') THEN
    ALTER TABLE "Employee" ADD CONSTRAINT "Employee_reportingManagerId_fkey" FOREIGN KEY ("reportingManagerId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ProductCategory_companyId_fkey') THEN
    ALTER TABLE "ProductCategory" ADD CONSTRAINT "ProductCategory_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ProductCategory_parentCategoryId_fkey') THEN
    ALTER TABLE "ProductCategory" ADD CONSTRAINT "ProductCategory_parentCategoryId_fkey" FOREIGN KEY ("parentCategoryId") REFERENCES "ProductCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Product_categoryId_fkey') THEN
    ALTER TABLE "Product" ADD CONSTRAINT "Product_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "ProductCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Product_companyId_fkey') THEN
    ALTER TABLE "Product" ADD CONSTRAINT "Product_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Product_branchId_companyId_fkey') THEN
    ALTER TABLE "Product" ADD CONSTRAINT "Product_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'DiamondMaster_companyId_fkey') THEN
    ALTER TABLE "DiamondMaster" ADD CONSTRAINT "DiamondMaster_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'DiamondMaster_branchId_companyId_fkey') THEN
    ALTER TABLE "DiamondMaster" ADD CONSTRAINT "DiamondMaster_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- Seed Master Data Permissions
INSERT INTO "Permission" ("code", "description")
VALUES
    ('PURCHASES_VIEW', 'View purchase records and suppliers within assigned tenant scope.'),
    ('PURCHASES_CREATE', 'Create purchase orders and register suppliers.'),
    ('PURCHASES_UPDATE', 'Update purchase orders and supplier information.'),
    ('PURCHASES_DELETE', 'Deactivate or cancel supplier and purchase records.'),
    ('PRODUCTS_VIEW', 'View jewellery product catalog and product categories.'),
    ('PRODUCTS_CREATE', 'Create product categories and jewellery product items.'),
    ('PRODUCTS_UPDATE', 'Update product categories and jewellery product specifications.'),
    ('PRODUCTS_DELETE', 'Deactivate product categories and jewellery product items.'),
    ('DIAMONDS_VIEW', 'View diamond stock and certification details.'),
    ('DIAMONDS_CREATE', 'Register loose diamonds and certificates into master inventory.'),
    ('DIAMONDS_UPDATE', 'Update diamond pricing and certification records.'),
    ('DIAMONDS_DELETE', 'Deactivate or adjust diamond master entries.'),
    ('SETTINGS_VIEW', 'View company, branch, gold rate, and tax configuration.'),
    ('SETTINGS_UPDATE', 'Update company, branch, gold rate, and tax configuration.')
ON CONFLICT ("code") DO NOTHING;

-- Grant to OWNER and ADMIN
INSERT INTO "RolePermission" ("roleId", "permissionCode")
SELECT r."id", p."code"
FROM "Role" r
CROSS JOIN "Permission" p
WHERE r."code" IN ('OWNER', 'ADMIN')
  AND p."code" IN (
    'PURCHASES_VIEW', 'PURCHASES_CREATE', 'PURCHASES_UPDATE', 'PURCHASES_DELETE',
    'PRODUCTS_VIEW', 'PRODUCTS_CREATE', 'PRODUCTS_UPDATE', 'PRODUCTS_DELETE',
    'DIAMONDS_VIEW', 'DIAMONDS_CREATE', 'DIAMONDS_UPDATE', 'DIAMONDS_DELETE',
    'SETTINGS_VIEW', 'SETTINGS_UPDATE'
  )
ON CONFLICT ("roleId", "permissionCode") DO NOTHING;
