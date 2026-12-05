-- AlterTable
ALTER TABLE "RepairOrder" ADD COLUMN IF NOT EXISTS "originalInvoiceRef" TEXT;
ALTER TABLE "RepairOrder" ADD COLUMN IF NOT EXISTS "originalPurchaseDate" TIMESTAMP(3);
ALTER TABLE "RepairOrder" ADD COLUMN IF NOT EXISTS "originalWeight" DOUBLE PRECISION;
ALTER TABLE "RepairOrder" ADD COLUMN IF NOT EXISTS "designRef" TEXT;
ALTER TABLE "RepairOrder" ADD COLUMN IF NOT EXISTS "salesInvoiceItemId" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "RepairOrder_salesInvoiceItemId_idx" ON "RepairOrder"("salesInvoiceItemId");

