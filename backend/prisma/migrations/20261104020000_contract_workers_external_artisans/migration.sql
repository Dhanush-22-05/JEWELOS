-- AlterTable Karigar
ALTER TABLE "Karigar" ADD COLUMN IF NOT EXISTS "artisanType" TEXT NOT NULL DEFAULT 'CONTRACT_WORKER';
ALTER TABLE "Karigar" ADD COLUMN IF NOT EXISTS "workshopName" TEXT;
ALTER TABLE "Karigar" ADD COLUMN IF NOT EXISTS "contractStartDate" TIMESTAMP(3);
ALTER TABLE "Karigar" ADD COLUMN IF NOT EXISTS "contractEndDate" TIMESTAMP(3);
ALTER TABLE "Karigar" ADD COLUMN IF NOT EXISTS "paymentType" TEXT;
ALTER TABLE "Karigar" ADD COLUMN IF NOT EXISTS "employeeId" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Karigar_companyId_artisanType_status_idx" ON "Karigar"("companyId", "artisanType", "status");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Karigar_employeeId_fkey'
  ) THEN
    ALTER TABLE "Karigar" ADD CONSTRAINT "Karigar_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

