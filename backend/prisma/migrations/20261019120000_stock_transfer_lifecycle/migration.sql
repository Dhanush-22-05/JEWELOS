ALTER TABLE "StockTransfer"
  ADD COLUMN "sourceLocationId" TEXT,
  ADD COLUMN "destLocationId" TEXT,
  ADD COLUMN "reason" TEXT,
  ADD COLUMN "expectedArrivalAt" TIMESTAMP(3),
  ADD COLUMN "approvedAt" TIMESTAMP(3),
  ADD COLUMN "transferredAt" TIMESTAMP(3),
  ADD COLUMN "receivedAt" TIMESTAMP(3),
  ADD COLUMN "rejectedByUserId" TEXT,
  ADD COLUMN "rejectedAt" TIMESTAMP(3),
  ADD COLUMN "rejectionReason" TEXT,
  ADD COLUMN "cancelledByUserId" TEXT,
  ADD COLUMN "cancelledAt" TIMESTAMP(3),
  ADD COLUMN "cancellationReason" TEXT;

CREATE INDEX "StockTransfer_companyId_expectedArrivalAt_status_idx"
  ON "StockTransfer"("companyId", "expectedArrivalAt", "status");

ALTER TABLE "StockTransfer"
  ADD CONSTRAINT "StockTransfer_sourceLocationId_fkey"
  FOREIGN KEY ("sourceLocationId") REFERENCES "WarehouseLocation"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "StockTransfer_destLocationId_fkey"
  FOREIGN KEY ("destLocationId") REFERENCES "WarehouseLocation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;