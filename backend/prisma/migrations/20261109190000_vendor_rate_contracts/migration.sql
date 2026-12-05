-- CreateTable
CREATE TABLE IF NOT EXISTS "VendorRateContract" (
    "id" TEXT NOT NULL,
    "contractNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "supplierId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "metalType" TEXT NOT NULL DEFAULT 'GOLD',
    "purity" TEXT,
    "rateType" TEXT NOT NULL DEFAULT 'FIXED_RATE',
    "rateValue" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "mcPerGram" DECIMAL(10,2),
    "wastagePercent" DECIMAL(5,2),
    "minOrderQty" DECIMAL(10,3),
    "maxOrderQty" DECIMAL(10,3),
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "terms" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VendorRateContract_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "VendorRateContract_contractNumber_key" ON "VendorRateContract"("contractNumber");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "VendorRateContract_companyId_branchId_idx" ON "VendorRateContract"("companyId", "branchId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "VendorRateContract_supplierId_status_idx" ON "VendorRateContract"("supplierId", "status");

-- AddForeignKey
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'VendorRateContract_companyId_fkey'
    ) THEN
        ALTER TABLE "VendorRateContract" ADD CONSTRAINT "VendorRateContract_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'VendorRateContract_branchId_companyId_fkey'
    ) THEN
        ALTER TABLE "VendorRateContract" ADD CONSTRAINT "VendorRateContract_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'VendorRateContract_supplierId_fkey'
    ) THEN
        ALTER TABLE "VendorRateContract" ADD CONSTRAINT "VendorRateContract_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;
