-- AlterTable
ALTER TABLE "BillOfMaterial" ADD COLUMN IF NOT EXISTS "designId" TEXT;

-- AlterTable
ALTER TABLE "ManufacturingOrder" ADD COLUMN IF NOT EXISTS "designId" TEXT;

-- AlterTable
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "designId" TEXT;

-- AlterTable
ALTER TABLE "SalesOrderItem" ADD COLUMN IF NOT EXISTS "designId" TEXT;

-- CreateTable
CREATE TABLE IF NOT EXISTS "Design" (
    "id" TEXT NOT NULL,
    "designNumber" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT NOT NULL,
    "categoryId" TEXT,
    "metal" TEXT NOT NULL,
    "purity" TEXT NOT NULL,
    "style" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "expectedGrossWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "expectedNetWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "laborChargePerGram" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "makingChargeType" TEXT NOT NULL DEFAULT 'PER_GRAM',
    "mainImage" TEXT,
    "gallery" JSONB DEFAULT '[]',
    "metadata" JSONB,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Design_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "CadModel" (
    "id" TEXT NOT NULL,
    "cadNumber" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "version" TEXT NOT NULL DEFAULT 'v1.0',
    "designId" TEXT,
    "fileName" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL DEFAULT 0,
    "fileFormat" TEXT NOT NULL,
    "previewUrl" TEXT,
    "software" TEXT,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "approvalNotes" TEXT,
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "metalWeightEstimate" DECIMAL(12,4),
    "diamondWeightEstimate" DECIMAL(12,4),
    "gemstoneWeightEstimate" DECIMAL(12,4),
    "metadata" JSONB,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CadModel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "SeasonalCollection" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "season" TEXT NOT NULL DEFAULT 'ALL_SEASON',
    "year" INTEGER NOT NULL DEFAULT 2026,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "imageUrl" TEXT,
    "bannerUrl" TEXT,
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "theme" TEXT,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeasonalCollection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "CollectionDesign" (
    "id" TEXT NOT NULL,
    "collectionId" TEXT NOT NULL,
    "designId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL DEFAULT 1,
    "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CollectionDesign_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Design_companyId_branchId_status_idx" ON "Design"("companyId", "branchId", "status");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Design_category_status_idx" ON "Design"("category", "status");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Design_companyId_designNumber_key" ON "Design"("companyId", "designNumber");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CadModel_companyId_branchId_status_idx" ON "CadModel"("companyId", "branchId", "status");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CadModel_designId_idx" ON "CadModel"("designId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "CadModel_companyId_cadNumber_key" ON "CadModel"("companyId", "cadNumber");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "SeasonalCollection_companyId_branchId_status_idx" ON "SeasonalCollection"("companyId", "branchId", "status");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "SeasonalCollection_season_year_idx" ON "SeasonalCollection"("season", "year");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "SeasonalCollection_companyId_code_key" ON "SeasonalCollection"("companyId", "code");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CollectionDesign_collectionId_idx" ON "CollectionDesign"("collectionId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CollectionDesign_designId_idx" ON "CollectionDesign"("designId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "CollectionDesign_collectionId_designId_key" ON "CollectionDesign"("collectionId", "designId");

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Product_designId_fkey') THEN
    ALTER TABLE "Product" ADD CONSTRAINT "Product_designId_fkey" FOREIGN KEY ("designId") REFERENCES "Design"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SalesOrderItem_designId_fkey') THEN
    ALTER TABLE "SalesOrderItem" ADD CONSTRAINT "SalesOrderItem_designId_fkey" FOREIGN KEY ("designId") REFERENCES "Design"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'BillOfMaterial_designId_fkey') THEN
    ALTER TABLE "BillOfMaterial" ADD CONSTRAINT "BillOfMaterial_designId_fkey" FOREIGN KEY ("designId") REFERENCES "Design"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ManufacturingOrder_designId_fkey') THEN
    ALTER TABLE "ManufacturingOrder" ADD CONSTRAINT "ManufacturingOrder_designId_fkey" FOREIGN KEY ("designId") REFERENCES "Design"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Design_companyId_fkey') THEN
    ALTER TABLE "Design" ADD CONSTRAINT "Design_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Design_branchId_companyId_fkey') THEN
    ALTER TABLE "Design" ADD CONSTRAINT "Design_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Design_categoryId_fkey') THEN
    ALTER TABLE "Design" ADD CONSTRAINT "Design_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "ProductCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CadModel_companyId_fkey') THEN
    ALTER TABLE "CadModel" ADD CONSTRAINT "CadModel_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CadModel_branchId_companyId_fkey') THEN
    ALTER TABLE "CadModel" ADD CONSTRAINT "CadModel_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CadModel_designId_fkey') THEN
    ALTER TABLE "CadModel" ADD CONSTRAINT "CadModel_designId_fkey" FOREIGN KEY ("designId") REFERENCES "Design"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SeasonalCollection_companyId_fkey') THEN
    ALTER TABLE "SeasonalCollection" ADD CONSTRAINT "SeasonalCollection_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'SeasonalCollection_branchId_companyId_fkey') THEN
    ALTER TABLE "SeasonalCollection" ADD CONSTRAINT "SeasonalCollection_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CollectionDesign_collectionId_fkey') THEN
    ALTER TABLE "CollectionDesign" ADD CONSTRAINT "CollectionDesign_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES "SeasonalCollection"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CollectionDesign_designId_fkey') THEN
    ALTER TABLE "CollectionDesign" ADD CONSTRAINT "CollectionDesign_designId_fkey" FOREIGN KEY ("designId") REFERENCES "Design"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

