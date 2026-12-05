-- Additive, non-destructive migration for Purchase Invoice & GRN operational module stock integration
-- Preserves all existing data and adds optional classification & operational linkage metadata

ALTER TABLE "GoodsReceiptItem"
  ADD COLUMN IF NOT EXISTS "stockCategory" TEXT,
  ADD COLUMN IF NOT EXISTS "metadata" JSONB;

ALTER TABLE "PurchaseInvoiceItem"
  ADD COLUMN IF NOT EXISTS "itemType" TEXT,
  ADD COLUMN IF NOT EXISTS "metalType" TEXT,
  ADD COLUMN IF NOT EXISTS "purity" TEXT,
  ADD COLUMN IF NOT EXISTS "stockCategory" TEXT,
  ADD COLUMN IF NOT EXISTS "metadata" JSONB;
