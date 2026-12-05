-- AlterTable
ALTER TABLE "PurchaseReturn" ADD COLUMN     "adjustedAmount" DECIMAL(15,2) NOT NULL DEFAULT 0,
ADD COLUMN     "approvedAt" TIMESTAMP(3),
ADD COLUMN     "approvedByUserId" TEXT,
ADD COLUMN     "cancellationReason" TEXT,
ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "cancelledByUserId" TEXT,
ADD COLUMN     "courierName" TEXT,
ADD COLUMN     "debitNoteNumber" TEXT,
ADD COLUMN     "dispatchedAt" TIMESTAMP(3),
ADD COLUMN     "gatePassNo" TEXT,
ADD COLUMN     "isInterState" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "makingChargesReversed" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "postedAt" TIMESTAMP(3),
ADD COLUMN     "postedByUserId" TEXT,
ADD COLUMN     "refundedAmount" DECIMAL(15,2) NOT NULL DEFAULT 0,
ADD COLUMN     "rejectedAt" TIMESTAMP(3),
ADD COLUMN     "rejectedByUserId" TEXT,
ADD COLUMN     "rejectionReason" TEXT,
ADD COLUMN     "rmaReference" TEXT,
ADD COLUMN     "submittedAt" TIMESTAMP(3),
ADD COLUMN     "submittedByUserId" TEXT,
ADD COLUMN     "supplierCreditAmount" DECIMAL(15,2) NOT NULL DEFAULT 0,
ADD COLUMN     "taxRate" DECIMAL(5,2) NOT NULL DEFAULT 3.0,
ADD COLUMN     "trackingNumber" TEXT,
ADD COLUMN     "warehouseId" TEXT;

-- AlterTable
ALTER TABLE "PurchaseReturnItem" ADD COLUMN     "cgstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "cgstRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "hsnCode" TEXT DEFAULT '7113',
ADD COLUMN     "igstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "igstRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
ADD COLUMN     "makingCharge" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "metalType" TEXT,
ADD COLUMN     "purity" TEXT,
ADD COLUMN     "sgstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "sgstRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
ADD COLUMN     "unit" TEXT NOT NULL DEFAULT 'PIECE';

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseReturn_debitNoteNumber_key" ON "PurchaseReturn"("debitNoteNumber");

-- CreateIndex
CREATE INDEX "PurchaseReturn_purchaseInvoiceId_idx" ON "PurchaseReturn"("purchaseInvoiceId");

-- CreateIndex
CREATE INDEX "PurchaseReturn_goodsReceiptId_idx" ON "PurchaseReturn"("goodsReceiptId");

-- AddForeignKey
ALTER TABLE "PurchaseReturn" ADD CONSTRAINT "PurchaseReturn_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE SET NULL ON UPDATE CASCADE;

