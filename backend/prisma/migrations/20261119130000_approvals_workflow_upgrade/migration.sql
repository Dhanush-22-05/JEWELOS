-- AlterTable Customer
ALTER TABLE "Customer" ADD COLUMN IF NOT EXISTS "creditLimit" DECIMAL(15,2) NOT NULL DEFAULT 0;

-- CreateTable ApprovalRequest
CREATE TABLE IF NOT EXISTS "ApprovalRequest" (
    "id" TEXT NOT NULL,
    "requestNumber" TEXT NOT NULL,
    "requestType" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "amount" DECIMAL(15,2),
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "isSensitive" BOOLEAN NOT NULL DEFAULT false,
    "otpRequired" BOOLEAN NOT NULL DEFAULT false,
    "otpCodeHash" TEXT,
    "otpExpiresAt" TIMESTAMP(3),
    "payload" JSONB NOT NULL DEFAULT '{}',
    "executionStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "executionResult" JSONB,
    "executionError" TEXT,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "requesterId" TEXT NOT NULL,
    "approverId" TEXT,
    "decisionReason" TEXT,
    "decisionAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApprovalRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable ApprovalAuditLog
CREATE TABLE IF NOT EXISTS "ApprovalAuditLog" (
    "id" TEXT NOT NULL,
    "approvalRequestId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "performedById" TEXT,
    "performedByName" TEXT,
    "decisionReason" TEXT,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApprovalAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ApprovalRequest_requestNumber_key" ON "ApprovalRequest"("requestNumber");
CREATE INDEX IF NOT EXISTS "ApprovalRequest_companyId_branchId_idx" ON "ApprovalRequest"("companyId", "branchId");
CREATE INDEX IF NOT EXISTS "ApprovalRequest_companyId_status_idx" ON "ApprovalRequest"("companyId", "status");
CREATE INDEX IF NOT EXISTS "ApprovalRequest_companyId_requestType_idx" ON "ApprovalRequest"("companyId", "requestType");
CREATE INDEX IF NOT EXISTS "ApprovalRequest_companyId_requesterId_idx" ON "ApprovalRequest"("companyId", "requesterId");
CREATE INDEX IF NOT EXISTS "ApprovalRequest_companyId_approverId_idx" ON "ApprovalRequest"("companyId", "approverId");

CREATE INDEX IF NOT EXISTS "ApprovalAuditLog_approvalRequestId_idx" ON "ApprovalAuditLog"("approvalRequestId");
CREATE INDEX IF NOT EXISTS "ApprovalAuditLog_performedById_idx" ON "ApprovalAuditLog"("performedById");
CREATE INDEX IF NOT EXISTS "ApprovalAuditLog_createdAt_idx" ON "ApprovalAuditLog"("createdAt");

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ApprovalRequest_companyId_fkey') THEN
    ALTER TABLE "ApprovalRequest" ADD CONSTRAINT "ApprovalRequest_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ApprovalRequest_branchId_fkey') THEN
    ALTER TABLE "ApprovalRequest" ADD CONSTRAINT "ApprovalRequest_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ApprovalRequest_requesterId_fkey') THEN
    ALTER TABLE "ApprovalRequest" ADD CONSTRAINT "ApprovalRequest_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ApprovalRequest_approverId_fkey') THEN
    ALTER TABLE "ApprovalRequest" ADD CONSTRAINT "ApprovalRequest_approverId_fkey" FOREIGN KEY ("approverId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ApprovalAuditLog_approvalRequestId_fkey') THEN
    ALTER TABLE "ApprovalAuditLog" ADD CONSTRAINT "ApprovalAuditLog_approvalRequestId_fkey" FOREIGN KEY ("approvalRequestId") REFERENCES "ApprovalRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ApprovalAuditLog_performedById_fkey') THEN
    ALTER TABLE "ApprovalAuditLog" ADD CONSTRAINT "ApprovalAuditLog_performedById_fkey" FOREIGN KEY ("performedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
