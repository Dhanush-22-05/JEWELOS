-- AlterTable CustomerAdvance
ALTER TABLE "CustomerAdvance" ADD COLUMN IF NOT EXISTS "category" TEXT NOT NULL DEFAULT 'NOT_SPECIFIED';
ALTER TABLE "CustomerAdvance" ADD COLUMN IF NOT EXISTS "productId" TEXT;
ALTER TABLE "CustomerAdvance" ADD COLUMN IF NOT EXISTS "itemDescription" TEXT;
ALTER TABLE "CustomerAdvance" ADD COLUMN IF NOT EXISTS "invoiceId" TEXT;
ALTER TABLE "CustomerAdvance" ADD COLUMN IF NOT EXISTS "adjustedAmount" DECIMAL(15,2) NOT NULL DEFAULT 0;

-- Add Foreign Key Constraints if they do not exist
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CustomerAdvance_productId_fkey') THEN
    ALTER TABLE "CustomerAdvance" ADD CONSTRAINT "CustomerAdvance_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CustomerAdvance_invoiceId_fkey') THEN
    ALTER TABLE "CustomerAdvance" ADD CONSTRAINT "CustomerAdvance_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "SalesInvoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- Create Indexes if they do not exist
CREATE INDEX IF NOT EXISTS "CustomerAdvance_category_idx" ON "CustomerAdvance"("category");
CREATE INDEX IF NOT EXISTS "CustomerAdvance_productId_idx" ON "CustomerAdvance"("productId");
CREATE INDEX IF NOT EXISTS "CustomerAdvance_invoiceId_idx" ON "CustomerAdvance"("invoiceId");

