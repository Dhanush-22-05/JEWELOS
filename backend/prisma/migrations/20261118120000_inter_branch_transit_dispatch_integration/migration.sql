ALTER TABLE "TransitDispatch"
  ADD COLUMN IF NOT EXISTS "transportReference" TEXT;

ALTER TABLE "GatePass"
  ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE UNIQUE INDEX IF NOT EXISTS "TransitDispatch_stockTransferId_key"
  ON "TransitDispatch"("stockTransferId");
CREATE INDEX IF NOT EXISTS "TransitDispatch_dispatchedAt_idx"
  ON "TransitDispatch"("dispatchedAt");
CREATE INDEX IF NOT EXISTS "TransitDispatchItem_stockTransferItemId_idx"
  ON "TransitDispatchItem"("stockTransferItemId");
CREATE INDEX IF NOT EXISTS "TransitDispatchItem_companyId_idx"
  ON "TransitDispatchItem"("companyId");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TransitDispatch_companyId_fkey') THEN
    ALTER TABLE "TransitDispatch"
      ADD CONSTRAINT "TransitDispatch_companyId_fkey"
      FOREIGN KEY ("companyId") REFERENCES "Company"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TransitDispatch_sourceBranchId_companyId_fkey') THEN
    ALTER TABLE "TransitDispatch"
      ADD CONSTRAINT "TransitDispatch_sourceBranchId_companyId_fkey"
      FOREIGN KEY ("sourceBranchId", "companyId") REFERENCES "Branch"("id", "companyId")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TransitDispatch_destBranchId_companyId_fkey') THEN
    ALTER TABLE "TransitDispatch"
      ADD CONSTRAINT "TransitDispatch_destBranchId_companyId_fkey"
      FOREIGN KEY ("destBranchId", "companyId") REFERENCES "Branch"("id", "companyId")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TransitDispatch_stockTransferId_fkey') THEN
    ALTER TABLE "TransitDispatch"
      ADD CONSTRAINT "TransitDispatch_stockTransferId_fkey"
      FOREIGN KEY ("stockTransferId") REFERENCES "StockTransfer"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TransitDispatchItem_transitDispatchId_fkey') THEN
    ALTER TABLE "TransitDispatchItem"
      ADD CONSTRAINT "TransitDispatchItem_transitDispatchId_fkey"
      FOREIGN KEY ("transitDispatchId") REFERENCES "TransitDispatch"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TransitDispatchItem_companyId_fkey') THEN
    ALTER TABLE "TransitDispatchItem"
      ADD CONSTRAINT "TransitDispatchItem_companyId_fkey"
      FOREIGN KEY ("companyId") REFERENCES "Company"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'TransitDispatchItem_stockTransferItemId_fkey') THEN
    ALTER TABLE "TransitDispatchItem"
      ADD CONSTRAINT "TransitDispatchItem_stockTransferItemId_fkey"
      FOREIGN KEY ("stockTransferItemId") REFERENCES "StockTransferItem"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'DeliveryStatusHistory_transitDispatchId_fkey') THEN
    ALTER TABLE "DeliveryStatusHistory"
      ADD CONSTRAINT "DeliveryStatusHistory_transitDispatchId_fkey"
      FOREIGN KEY ("transitDispatchId") REFERENCES "TransitDispatch"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GatePass_transitDispatchId_fkey') THEN
    ALTER TABLE "GatePass"
      ADD CONSTRAINT "GatePass_transitDispatchId_fkey"
      FOREIGN KEY ("transitDispatchId") REFERENCES "TransitDispatch"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
