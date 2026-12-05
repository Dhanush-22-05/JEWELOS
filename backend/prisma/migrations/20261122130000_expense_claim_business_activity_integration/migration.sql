-- AlterTable ExpenseClaim
ALTER TABLE "ExpenseClaim"
  ADD COLUMN IF NOT EXISTS "businessPurpose" TEXT,
  ADD COLUMN IF NOT EXISTS "expenseDate" DATE,
  ADD COLUMN IF NOT EXISTS "taxAmount" DECIMAL(12, 2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "approvedAmount" DECIMAL(12, 2),
  ADD COLUMN IF NOT EXISTS "reimbursedAmount" DECIMAL(12, 2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "relatedModule" TEXT,
  ADD COLUMN IF NOT EXISTS "relatedEntityType" TEXT,
  ADD COLUMN IF NOT EXISTS "relatedEntityId" TEXT,
  ADD COLUMN IF NOT EXISTS "relatedReference" TEXT,
  ADD COLUMN IF NOT EXISTS "duplicateWarning" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "duplicateOverrideReason" TEXT,
  ADD COLUMN IF NOT EXISTS "duplicateOverrideById" TEXT,
  ADD COLUMN IF NOT EXISTS "correctionReason" TEXT,
  ADD COLUMN IF NOT EXISTS "payingAccountId" TEXT;

-- Index for related module
CREATE INDEX IF NOT EXISTS "ExpenseClaim_companyId_relatedModule_createdAt_idx"
  ON "ExpenseClaim"("companyId", "relatedModule", "createdAt");

-- AlterTable ExpenseClaimHistory
ALTER TABLE "ExpenseClaimHistory"
  ADD COLUMN IF NOT EXISTS "amount" DECIMAL(12, 2);

-- CreateTable ExpenseClaimItem
CREATE TABLE IF NOT EXISTS "ExpenseClaimItem" (
  "id" TEXT NOT NULL,
  "expenseClaimId" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "category" TEXT,
  "date" DATE,
  "amount" DECIMAL(12, 2) NOT NULL,
  "taxAmount" DECIMAL(12, 2) DEFAULT 0,
  "receiptUrl" TEXT,
  "remarks" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ExpenseClaimItem_pkey" PRIMARY KEY ("id")
);

-- Index for ExpenseClaimItem
CREATE INDEX IF NOT EXISTS "ExpenseClaimItem_expenseClaimId_idx"
  ON "ExpenseClaimItem"("expenseClaimId");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ExpenseClaimItem_expenseClaimId_fkey'
  ) THEN
    ALTER TABLE "ExpenseClaimItem"
      ADD CONSTRAINT "ExpenseClaimItem_expenseClaimId_fkey"
      FOREIGN KEY ("expenseClaimId") REFERENCES "ExpenseClaim"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
