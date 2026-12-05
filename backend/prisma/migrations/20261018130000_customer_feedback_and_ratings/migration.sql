-- CreateTable CustomerFeedback
CREATE TABLE IF NOT EXISTS "CustomerFeedback" (
    "id" TEXT NOT NULL,
    "ticketNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "customerId" TEXT,
    "customerName" TEXT NOT NULL,
    "customerMobile" TEXT NOT NULL,
    "invoiceId" TEXT,
    "invoiceNumber" TEXT,
    "rating" INTEGER NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'OTHER',
    "feedbackType" TEXT NOT NULL DEFAULT 'REVIEW',
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "feedbackComments" TEXT,
    "source" TEXT NOT NULL DEFAULT 'CUSTOMER_PORTAL',
    "feedbackToken" TEXT NOT NULL,
    "isSubmitted" BOOLEAN NOT NULL DEFAULT false,
    "submittedAt" TIMESTAMP(3),
    "assignedToEmployeeId" TEXT,
    "assignedToEmployeeName" TEXT,
    "internalNotes" TEXT,
    "staffResponse" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomerFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable FeedbackAuditLog
CREATE TABLE IF NOT EXISTS "FeedbackAuditLog" (
    "id" TEXT NOT NULL,
    "feedbackId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "performedById" TEXT,
    "performedByName" TEXT,
    "previousStatus" TEXT,
    "newStatus" TEXT,
    "details" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeedbackAuditLog_pkey" PRIMARY KEY ("id")
);

-- Unique constraints
CREATE UNIQUE INDEX IF NOT EXISTS "CustomerFeedback_ticketNumber_key" ON "CustomerFeedback"("ticketNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "CustomerFeedback_feedbackToken_key" ON "CustomerFeedback"("feedbackToken");

-- Indexes
CREATE INDEX IF NOT EXISTS "CustomerFeedback_companyId_branchId_status_idx" ON "CustomerFeedback"("companyId", "branchId", "status");
CREATE INDEX IF NOT EXISTS "CustomerFeedback_customerId_idx" ON "CustomerFeedback"("customerId");
CREATE INDEX IF NOT EXISTS "CustomerFeedback_invoiceId_idx" ON "CustomerFeedback"("invoiceId");
CREATE INDEX IF NOT EXISTS "CustomerFeedback_feedbackToken_idx" ON "CustomerFeedback"("feedbackToken");
CREATE INDEX IF NOT EXISTS "CustomerFeedback_rating_idx" ON "CustomerFeedback"("rating");
CREATE INDEX IF NOT EXISTS "FeedbackAuditLog_feedbackId_createdAt_idx" ON "FeedbackAuditLog"("feedbackId", "createdAt");

-- Foreign keys
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CustomerFeedback_companyId_fkey') THEN
    ALTER TABLE "CustomerFeedback" ADD CONSTRAINT "CustomerFeedback_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CustomerFeedback_branchId_companyId_fkey') THEN
    ALTER TABLE "CustomerFeedback" ADD CONSTRAINT "CustomerFeedback_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CustomerFeedback_customerId_fkey') THEN
    ALTER TABLE "CustomerFeedback" ADD CONSTRAINT "CustomerFeedback_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CustomerFeedback_invoiceId_fkey') THEN
    ALTER TABLE "CustomerFeedback" ADD CONSTRAINT "CustomerFeedback_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "SalesInvoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FeedbackAuditLog_feedbackId_fkey') THEN
    ALTER TABLE "FeedbackAuditLog" ADD CONSTRAINT "FeedbackAuditLog_feedbackId_fkey" FOREIGN KEY ("feedbackId") REFERENCES "CustomerFeedback"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

