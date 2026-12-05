-- AlterTable: EmployeeOnboarding
ALTER TABLE "EmployeeOnboarding" ADD COLUMN IF NOT EXISTS "googleFormSubmitted" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "EmployeeOnboarding" ADD COLUMN IF NOT EXISTS "googleFormResponseId" TEXT;
ALTER TABLE "EmployeeOnboarding" ADD COLUMN IF NOT EXISTS "googleFormSubmittedAt" TIMESTAMP(3);
ALTER TABLE "EmployeeOnboarding" ADD COLUMN IF NOT EXISTS "correctionRound" INTEGER NOT NULL DEFAULT 0;

-- AlterTable: OnboardingDocument
ALTER TABLE "OnboardingDocument" ADD COLUMN IF NOT EXISTS "correctionRound" INTEGER DEFAULT 0;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "EmployeeOnboarding_companyId_googleFormSubmitted_idx" ON "EmployeeOnboarding"("companyId", "googleFormSubmitted");

