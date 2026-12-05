-- AlterTable: StockTransfer add transferType and discrepancyNotes
ALTER TABLE "StockTransfer"
  ADD COLUMN IF NOT EXISTS "transferType" TEXT NOT NULL DEFAULT 'INTRA_BRANCH',
  ADD COLUMN IF NOT EXISTS "discrepancyNotes" TEXT;

-- CreateIndex: StockTransfer companyId_transferType_status_idx
CREATE INDEX IF NOT EXISTS "StockTransfer_companyId_transferType_status_idx"
  ON "StockTransfer"("companyId", "transferType", "status");

-- CreateIndex: StockTransfer sourceBranchId_destBranchId_idx
CREATE INDEX IF NOT EXISTS "StockTransfer_sourceBranchId_destBranchId_idx"
  ON "StockTransfer"("sourceBranchId", "destBranchId");

