ALTER TABLE "ExpenseClaim"
  ADD COLUMN "paymentDate" DATE,
  ADD COLUMN "paymentReference" TEXT;

CREATE TABLE "ExpenseClaimHistory" (
  "id" TEXT NOT NULL,
  "expenseClaimId" TEXT NOT NULL,
  "fromStatus" TEXT,
  "toStatus" TEXT NOT NULL,
  "reason" TEXT,
  "paymentDate" DATE,
  "paymentReference" TEXT,
  "actorUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ExpenseClaimHistory_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ExpenseClaimHistory_expenseClaimId_fkey"
    FOREIGN KEY ("expenseClaimId") REFERENCES "ExpenseClaim"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "ExpenseClaimHistory_expenseClaimId_createdAt_idx"
  ON "ExpenseClaimHistory"("expenseClaimId", "createdAt");

INSERT INTO "ExpenseClaimHistory" ("id", "expenseClaimId", "fromStatus", "toStatus", "reason", "createdAt")
SELECT 'legacy_' || "id", "id", NULL, "status", 'Status recorded before workflow history was enabled.', COALESCE("updatedAt", "createdAt")
FROM "ExpenseClaim";
