-- CreateTable
CREATE TABLE IF NOT EXISTS "CrmLead" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "customerId" TEXT,
    "productId" TEXT,
    "productSku" TEXT,
    "customerName" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "stage" TEXT NOT NULL DEFAULT 'LEAD',
    "productInterest" TEXT NOT NULL,
    "estimatedValue" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "source" TEXT NOT NULL DEFAULT 'WALK_IN',
    "leadScore" INTEGER NOT NULL DEFAULT 50,
    "lastInteraction" TIMESTAMP(3),
    "nextFollowUp" TIMESTAMP(3),
    "assignedTo" TEXT,
    "assignedToEmployeeId" TEXT,
    "notes" TEXT,
    "convertedInvoiceId" TEXT,
    "convertedInvoiceNumber" TEXT,
    "convertedRevenue" DECIMAL(15,2),
    "convertedAt" TIMESTAMP(3),
    "lostReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CrmLead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "CrmLeadInteraction" (
    "id" TEXT NOT NULL,
    "leadId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "outcome" TEXT,
    "scheduledAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "performedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CrmLeadInteraction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "CrmLead_convertedInvoiceId_key" ON "CrmLead"("convertedInvoiceId");
CREATE INDEX IF NOT EXISTS "CrmLead_companyId_branchId_stage_idx" ON "CrmLead"("companyId", "branchId", "stage");
CREATE INDEX IF NOT EXISTS "CrmLead_companyId_mobile_idx" ON "CrmLead"("companyId", "mobile");
CREATE INDEX IF NOT EXISTS "CrmLead_companyId_customerId_idx" ON "CrmLead"("companyId", "customerId");
CREATE INDEX IF NOT EXISTS "CrmLead_nextFollowUp_idx" ON "CrmLead"("nextFollowUp");
CREATE INDEX IF NOT EXISTS "CrmLeadInteraction_leadId_createdAt_idx" ON "CrmLeadInteraction"("leadId", "createdAt");

-- AddForeignKey
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CrmLead_companyId_fkey') THEN
        ALTER TABLE "CrmLead" ADD CONSTRAINT "CrmLead_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CrmLead_branchId_companyId_fkey') THEN
        ALTER TABLE "CrmLead" ADD CONSTRAINT "CrmLead_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CrmLead_customerId_fkey') THEN
        ALTER TABLE "CrmLead" ADD CONSTRAINT "CrmLead_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CrmLead_productId_fkey') THEN
        ALTER TABLE "CrmLead" ADD CONSTRAINT "CrmLead_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CrmLead_convertedInvoiceId_fkey') THEN
        ALTER TABLE "CrmLead" ADD CONSTRAINT "CrmLead_convertedInvoiceId_fkey" FOREIGN KEY ("convertedInvoiceId") REFERENCES "SalesInvoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CrmLeadInteraction_leadId_fkey') THEN
        ALTER TABLE "CrmLeadInteraction" ADD CONSTRAINT "CrmLeadInteraction_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "CrmLead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
