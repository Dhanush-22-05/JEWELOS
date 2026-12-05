-- CreateTable
CREATE TABLE IF NOT EXISTS "RepairOrder" (
    "id" TEXT NOT NULL,
    "repairNo" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "item" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'Other',
    "metal" TEXT NOT NULL DEFAULT 'Gold',
    "purity" TEXT NOT NULL DEFAULT '22K',
    "weight" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "problem" TEXT NOT NULL,
    "photos" JSONB NOT NULL DEFAULT '[]',
    "estimate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "actualCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "metalCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "labourCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "stoneCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "otherCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "advancePaid" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "deliveredWeight" DOUBLE PRECISION,
    "qcPassed" BOOLEAN NOT NULL DEFAULT false,
    "assignedTo" TEXT,
    "status" TEXT NOT NULL DEFAULT 'RECEIVED',
    "quoteStatus" TEXT,
    "paymentMode" TEXT,
    "deliveredTo" TEXT,
    "receivedDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expectedDelivery" TIMESTAMP(3) NOT NULL,
    "deliveredDate" TIMESTAMP(3),
    "notes" TEXT,
    "deliveryNotes" TEXT,
    "companyId" TEXT,
    "branchId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RepairOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "RepairOrder_repairNo_key" ON "RepairOrder"("repairNo");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "RepairOrder_companyId_branchId_idx" ON "RepairOrder"("companyId", "branchId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "RepairOrder_customerId_idx" ON "RepairOrder"("customerId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "RepairOrder_status_idx" ON "RepairOrder"("status");

-- AddForeignKey
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'RepairOrder_customerId_fkey'
    ) THEN
        ALTER TABLE "RepairOrder" ADD CONSTRAINT "RepairOrder_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;

