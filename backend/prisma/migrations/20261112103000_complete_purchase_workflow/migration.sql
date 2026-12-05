-- AlterTable
ALTER TABLE "PurchaseOrder"
ADD COLUMN IF NOT EXISTS "submittedAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "submittedByUserId" TEXT,
ADD COLUMN IF NOT EXISTS "cancelledAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "cancelledByUserId" TEXT,
ADD COLUMN IF NOT EXISTS "cancellationReason" TEXT;

-- AlterTable
ALTER TABLE "PurchaseOrderItem"
ADD COLUMN IF NOT EXISTS "metalType" TEXT,
ADD COLUMN IF NOT EXISTS "wastagePercent" DECIMAL(5,2) NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "invoicedQuantity" DECIMAL(12,4) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "GoodsReceipt"
ADD COLUMN IF NOT EXISTS "inspectorName" TEXT,
ADD COLUMN IF NOT EXISTS "verificationNotes" TEXT;

-- AlterTable
ALTER TABLE "GoodsReceiptItem"
ADD COLUMN IF NOT EXISTS "metalType" TEXT,
ADD COLUMN IF NOT EXISTS "acceptedQuantity" DECIMAL(12,4) NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "damagedQuantity" DECIMAL(12,4) NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "damagedReason" TEXT,
ADD COLUMN IF NOT EXISTS "invoicedQuantity" DECIMAL(12,4) NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "purityVerified" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN IF NOT EXISTS "qualityNotes" TEXT;

-- Backfill acceptedQuantity on existing GRN items where acceptedQuantity is 0
UPDATE "GoodsReceiptItem"
SET "acceptedQuantity" = GREATEST(0, "receivedQuantity" - "rejectionQuantity")
WHERE "acceptedQuantity" = 0 AND "receivedQuantity" > "rejectionQuantity";

-- AlterTable
ALTER TABLE "PurchaseInvoiceItem"
ADD COLUMN IF NOT EXISTS "inventoryItemId" TEXT;

-- AlterTable
ALTER TABLE "PurchaseReturnItem"
ADD COLUMN IF NOT EXISTS "invoiceItemId" TEXT,
ADD COLUMN IF NOT EXISTS "grnItemId" TEXT;

-- AlterTable
ALTER TABLE "SupplierPayment"
ADD COLUMN IF NOT EXISTS "accountName" TEXT,
ADD COLUMN IF NOT EXISTS "isAdvance" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "splitDetails" JSONB;

-- CreateTable
CREATE TABLE IF NOT EXISTS "PurchaseAuditLog" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "performedByUserId" TEXT NOT NULL,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PurchaseAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "PurchaseInvoiceItem_grnItemId_idx" ON "PurchaseInvoiceItem"("grnItemId");
CREATE INDEX IF NOT EXISTS "PurchaseInvoiceItem_poItemId_idx" ON "PurchaseInvoiceItem"("poItemId");
CREATE INDEX IF NOT EXISTS "PurchaseInvoiceItem_inventoryItemId_idx" ON "PurchaseInvoiceItem"("inventoryItemId");
CREATE INDEX IF NOT EXISTS "PurchaseReturnItem_invoiceItemId_idx" ON "PurchaseReturnItem"("invoiceItemId");
CREATE INDEX IF NOT EXISTS "PurchaseReturnItem_grnItemId_idx" ON "PurchaseReturnItem"("grnItemId");
CREATE INDEX IF NOT EXISTS "PurchaseAuditLog_companyId_entityType_entityId_idx" ON "PurchaseAuditLog"("companyId", "entityType", "entityId");
CREATE INDEX IF NOT EXISTS "PurchaseAuditLog_companyId_branchId_createdAt_idx" ON "PurchaseAuditLog"("companyId", "branchId", "createdAt");

-- AddForeignKey
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PurchaseAuditLog_companyId_fkey') THEN
        ALTER TABLE "PurchaseAuditLog" ADD CONSTRAINT "PurchaseAuditLog_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PurchaseAuditLog_branchId_companyId_fkey') THEN
        ALTER TABLE "PurchaseAuditLog" ADD CONSTRAINT "PurchaseAuditLog_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;
