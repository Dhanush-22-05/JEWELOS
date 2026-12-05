-- CreateTable
CREATE TABLE "MetalRate" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "metalType" TEXT NOT NULL,
    "purity" TEXT NOT NULL,
    "ratePerGram" DECIMAL(14,2) NOT NULL,
    "effectiveDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "createdById" TEXT,
    "approvedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MetalRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MetalReceipt" (
    "id" TEXT NOT NULL,
    "receiptNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "supplierId" TEXT,
    "purchaseOrderId" TEXT,
    "metalType" TEXT NOT NULL,
    "purity" TEXT NOT NULL,
    "grossWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "netWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "fineWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "warehouseId" TEXT NOT NULL,
    "locationId" TEXT,
    "batchLot" TEXT,
    "ratePerGram" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "metalValue" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "receivedById" TEXT,
    "approvedById" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MetalReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MetalIssue" (
    "id" TEXT NOT NULL,
    "issueNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "metalType" TEXT NOT NULL,
    "purity" TEXT NOT NULL,
    "grossWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "netWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "fineWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "sourceWarehouseId" TEXT NOT NULL,
    "sourceLocationId" TEXT,
    "destination" TEXT NOT NULL,
    "recipientName" TEXT,
    "employeeId" TEXT,
    "purpose" TEXT,
    "status" TEXT NOT NULL DEFAULT 'POSTED',
    "issuedById" TEXT,
    "approvedById" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MetalIssue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MetalMelting" (
    "id" TEXT NOT NULL,
    "meltingNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "metalType" TEXT NOT NULL,
    "inputGrossWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "inputNetWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "inputFineWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "inputPurity" TEXT NOT NULL,
    "outputGrossWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "outputNetWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "outputFineWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "outputPurity" TEXT NOT NULL,
    "meltingLossWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "wastageWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "recoveryPercentage" DECIMAL(6,2) NOT NULL DEFAULT 100,
    "operatorName" TEXT,
    "warehouseId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'COMPLETED',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MetalMelting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MetalMeltingInputItem" (
    "id" TEXT NOT NULL,
    "meltingId" TEXT NOT NULL,
    "inventoryItemId" TEXT,
    "purity" TEXT NOT NULL,
    "grossWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "netWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "fineWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MetalMeltingInputItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MetalRefining" (
    "id" TEXT NOT NULL,
    "refiningNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "metalType" TEXT NOT NULL,
    "inputPurity" TEXT NOT NULL,
    "inputGrossWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "inputNetWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "inputFineWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "targetPurity" TEXT NOT NULL,
    "outputGrossWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "outputNetWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "outputFineWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "recoveryPercentage" DECIMAL(6,2) NOT NULL DEFAULT 100,
    "refiningLossWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "refinerVendorName" TEXT,
    "warehouseId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'COMPLETED',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MetalRefining_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MetalLedgerReference" (
    "id" TEXT NOT NULL,
    "transactionNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "transactionType" TEXT NOT NULL,
    "metalType" TEXT NOT NULL,
    "purity" TEXT NOT NULL,
    "debitWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "creditWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "fineWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "referenceType" TEXT,
    "referenceId" TEXT,
    "inventoryLedgerId" TEXT,
    "warehouseId" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MetalLedgerReference_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MetalRate_companyId_branchId_metalType_status_idx" ON "MetalRate"("companyId", "branchId", "metalType", "status");
CREATE INDEX "MetalRate_effectiveDate_idx" ON "MetalRate"("effectiveDate");

-- CreateIndex
CREATE UNIQUE INDEX "MetalReceipt_receiptNumber_key" ON "MetalReceipt"("receiptNumber");
CREATE INDEX "MetalReceipt_companyId_branchId_metalType_idx" ON "MetalReceipt"("companyId", "branchId", "metalType");
CREATE INDEX "MetalReceipt_warehouseId_idx" ON "MetalReceipt"("warehouseId");

-- CreateIndex
CREATE UNIQUE INDEX "MetalIssue_issueNumber_key" ON "MetalIssue"("issueNumber");
CREATE INDEX "MetalIssue_companyId_branchId_metalType_status_idx" ON "MetalIssue"("companyId", "branchId", "metalType", "status");
CREATE INDEX "MetalIssue_sourceWarehouseId_idx" ON "MetalIssue"("sourceWarehouseId");

-- CreateIndex
CREATE UNIQUE INDEX "MetalMelting_meltingNumber_key" ON "MetalMelting"("meltingNumber");
CREATE INDEX "MetalMelting_companyId_branchId_metalType_status_idx" ON "MetalMelting"("companyId", "branchId", "metalType", "status");
CREATE INDEX "MetalMelting_warehouseId_idx" ON "MetalMelting"("warehouseId");

-- CreateIndex
CREATE INDEX "MetalMeltingInputItem_meltingId_idx" ON "MetalMeltingInputItem"("meltingId");

-- CreateIndex
CREATE UNIQUE INDEX "MetalRefining_refiningNumber_key" ON "MetalRefining"("refiningNumber");
CREATE INDEX "MetalRefining_companyId_branchId_metalType_status_idx" ON "MetalRefining"("companyId", "branchId", "metalType", "status");
CREATE INDEX "MetalRefining_warehouseId_idx" ON "MetalRefining"("warehouseId");

-- CreateIndex
CREATE UNIQUE INDEX "MetalLedgerReference_transactionNumber_key" ON "MetalLedgerReference"("transactionNumber");
CREATE INDEX "MetalLedgerReference_companyId_branchId_metalType_idx" ON "MetalLedgerReference"("companyId", "branchId", "metalType");
CREATE INDEX "MetalLedgerReference_referenceType_referenceId_idx" ON "MetalLedgerReference"("referenceType", "referenceId");

-- AddForeignKey
ALTER TABLE "MetalRate" ADD CONSTRAINT "MetalRate_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MetalRate" ADD CONSTRAINT "MetalRate_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetalReceipt" ADD CONSTRAINT "MetalReceipt_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MetalReceipt" ADD CONSTRAINT "MetalReceipt_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MetalReceipt" ADD CONSTRAINT "MetalReceipt_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "MetalReceipt" ADD CONSTRAINT "MetalReceipt_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetalIssue" ADD CONSTRAINT "MetalIssue_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MetalIssue" ADD CONSTRAINT "MetalIssue_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MetalIssue" ADD CONSTRAINT "MetalIssue_sourceWarehouseId_fkey" FOREIGN KEY ("sourceWarehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetalMelting" ADD CONSTRAINT "MetalMelting_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MetalMelting" ADD CONSTRAINT "MetalMelting_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MetalMelting" ADD CONSTRAINT "MetalMelting_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetalMeltingInputItem" ADD CONSTRAINT "MetalMeltingInputItem_meltingId_fkey" FOREIGN KEY ("meltingId") REFERENCES "MetalMelting"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MetalMeltingInputItem" ADD CONSTRAINT "MetalMeltingInputItem_inventoryItemId_fkey" FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetalRefining" ADD CONSTRAINT "MetalRefining_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MetalRefining" ADD CONSTRAINT "MetalRefining_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MetalRefining" ADD CONSTRAINT "MetalRefining_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetalLedgerReference" ADD CONSTRAINT "MetalLedgerReference_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MetalLedgerReference" ADD CONSTRAINT "MetalLedgerReference_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MetalLedgerReference" ADD CONSTRAINT "MetalLedgerReference_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "MetalLedgerReference" ADD CONSTRAINT "MetalLedgerReference_inventoryLedgerId_fkey" FOREIGN KEY ("inventoryLedgerId") REFERENCES "InventoryLedger"("id") ON DELETE SET NULL ON UPDATE CASCADE;

