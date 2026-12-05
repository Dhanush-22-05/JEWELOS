-- AlterTable
ALTER TABLE "SalesOrderItem" ADD COLUMN IF NOT EXISTS "cadModelId" TEXT;
ALTER TABLE "SalesOrderItem" ADD COLUMN IF NOT EXISTS "size" TEXT;
ALTER TABLE "SalesOrderItem" ADD COLUMN IF NOT EXISTS "customization" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "SalesOrderItem_cadModelId_idx" ON "SalesOrderItem"("cadModelId");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'SalesOrderItem_cadModelId_fkey'
  ) THEN
    ALTER TABLE "SalesOrderItem" ADD CONSTRAINT "SalesOrderItem_cadModelId_fkey" FOREIGN KEY ("cadModelId") REFERENCES "CadModel"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

