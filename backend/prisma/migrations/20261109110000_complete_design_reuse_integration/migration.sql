-- AlterTable
ALTER TABLE "InventoryItem" ADD COLUMN IF NOT EXISTS "designId" TEXT;
ALTER TABLE "InventoryItem" ADD COLUMN IF NOT EXISTS "cadModelId" TEXT;

-- AlterTable
ALTER TABLE "SalesInvoiceItem" ADD COLUMN IF NOT EXISTS "designId" TEXT;

-- AlterTable
ALTER TABLE "BillOfMaterial" ADD COLUMN IF NOT EXISTS "cadModelId" TEXT;
ALTER TABLE "BillOfMaterial" ADD COLUMN IF NOT EXISTS "salesOrderId" TEXT;
ALTER TABLE "BillOfMaterial" ADD COLUMN IF NOT EXISTS "salesOrderItemId" TEXT;

-- AlterTable
ALTER TABLE "ManufacturingOrder" ADD COLUMN IF NOT EXISTS "cadModelId" TEXT;

-- AlterTable
ALTER TABLE "JobCard" ADD COLUMN IF NOT EXISTS "designId" TEXT;
ALTER TABLE "JobCard" ADD COLUMN IF NOT EXISTS "cadModelId" TEXT;

-- AlterTable
ALTER TABLE "ManufacturingProductionOutput" ADD COLUMN IF NOT EXISTS "designId" TEXT;
ALTER TABLE "ManufacturingProductionOutput" ADD COLUMN IF NOT EXISTS "cadModelId" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "InventoryItem_designId_idx" ON "InventoryItem"("designId");
CREATE INDEX IF NOT EXISTS "InventoryItem_cadModelId_idx" ON "InventoryItem"("cadModelId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "SalesInvoiceItem_designId_idx" ON "SalesInvoiceItem"("designId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "BillOfMaterial_designId_idx" ON "BillOfMaterial"("designId");
CREATE INDEX IF NOT EXISTS "BillOfMaterial_cadModelId_idx" ON "BillOfMaterial"("cadModelId");
CREATE INDEX IF NOT EXISTS "BillOfMaterial_salesOrderId_idx" ON "BillOfMaterial"("salesOrderId");
CREATE INDEX IF NOT EXISTS "BillOfMaterial_salesOrderItemId_idx" ON "BillOfMaterial"("salesOrderItemId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ManufacturingOrder_designId_idx" ON "ManufacturingOrder"("designId");
CREATE INDEX IF NOT EXISTS "ManufacturingOrder_cadModelId_idx" ON "ManufacturingOrder"("cadModelId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "JobCard_designId_idx" ON "JobCard"("designId");
CREATE INDEX IF NOT EXISTS "JobCard_cadModelId_idx" ON "JobCard"("cadModelId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ManufacturingProductionOutput_designId_idx" ON "ManufacturingProductionOutput"("designId");
CREATE INDEX IF NOT EXISTS "ManufacturingProductionOutput_cadModelId_idx" ON "ManufacturingProductionOutput"("cadModelId");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'InventoryItem_designId_fkey'
  ) THEN
    ALTER TABLE "InventoryItem" ADD CONSTRAINT "InventoryItem_designId_fkey" FOREIGN KEY ("designId") REFERENCES "Design"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'InventoryItem_cadModelId_fkey'
  ) THEN
    ALTER TABLE "InventoryItem" ADD CONSTRAINT "InventoryItem_cadModelId_fkey" FOREIGN KEY ("cadModelId") REFERENCES "CadModel"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'SalesInvoiceItem_designId_fkey'
  ) THEN
    ALTER TABLE "SalesInvoiceItem" ADD CONSTRAINT "SalesInvoiceItem_designId_fkey" FOREIGN KEY ("designId") REFERENCES "Design"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'BillOfMaterial_cadModelId_fkey'
  ) THEN
    ALTER TABLE "BillOfMaterial" ADD CONSTRAINT "BillOfMaterial_cadModelId_fkey" FOREIGN KEY ("cadModelId") REFERENCES "CadModel"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'BillOfMaterial_salesOrderId_fkey'
  ) THEN
    ALTER TABLE "BillOfMaterial" ADD CONSTRAINT "BillOfMaterial_salesOrderId_fkey" FOREIGN KEY ("salesOrderId") REFERENCES "SalesOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'BillOfMaterial_salesOrderItemId_fkey'
  ) THEN
    ALTER TABLE "BillOfMaterial" ADD CONSTRAINT "BillOfMaterial_salesOrderItemId_fkey" FOREIGN KEY ("salesOrderItemId") REFERENCES "SalesOrderItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ManufacturingOrder_cadModelId_fkey'
  ) THEN
    ALTER TABLE "ManufacturingOrder" ADD CONSTRAINT "ManufacturingOrder_cadModelId_fkey" FOREIGN KEY ("cadModelId") REFERENCES "CadModel"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'JobCard_designId_fkey'
  ) THEN
    ALTER TABLE "JobCard" ADD CONSTRAINT "JobCard_designId_fkey" FOREIGN KEY ("designId") REFERENCES "Design"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'JobCard_cadModelId_fkey'
  ) THEN
    ALTER TABLE "JobCard" ADD CONSTRAINT "JobCard_cadModelId_fkey" FOREIGN KEY ("cadModelId") REFERENCES "CadModel"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ManufacturingProductionOutput_designId_fkey'
  ) THEN
    ALTER TABLE "ManufacturingProductionOutput" ADD CONSTRAINT "ManufacturingProductionOutput_designId_fkey" FOREIGN KEY ("designId") REFERENCES "Design"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ManufacturingProductionOutput_cadModelId_fkey'
  ) THEN
    ALTER TABLE "ManufacturingProductionOutput" ADD CONSTRAINT "ManufacturingProductionOutput_cadModelId_fkey" FOREIGN KEY ("cadModelId") REFERENCES "CadModel"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

