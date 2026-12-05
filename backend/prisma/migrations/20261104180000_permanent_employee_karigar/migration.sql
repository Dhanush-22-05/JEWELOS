-- AlterTable
ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "isKarigar" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Employee" ADD COLUMN IF NOT EXISTS "specialization" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Employee_companyId_isKarigar_idx" ON "Employee"("companyId", "isKarigar");

-- Backfill existing employees who have Job Cards as manufacturing Karigars
UPDATE "Employee"
SET "isKarigar" = true,
    "specialization" = COALESCE("specialization", 'Goldsmith / Master Artisan')
WHERE "id" IN (
    SELECT DISTINCT "employeeId" FROM "JobCard" WHERE "employeeId" IS NOT NULL
);

