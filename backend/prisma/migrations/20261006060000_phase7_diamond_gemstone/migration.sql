-- CreateTable
CREATE TABLE "DiamondCertification" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "diamondId" TEXT NOT NULL,
    "certificateNumber" TEXT NOT NULL,
    "certificateIssuer" TEXT NOT NULL,
    "issueDate" TIMESTAMP(3),
    "verificationDate" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "certificateUrl" TEXT,
    "laserInscription" TEXT,
    "certifiedCarat" DECIMAL(8,4) NOT NULL,
    "certifiedColor" TEXT NOT NULL,
    "certifiedClarity" TEXT NOT NULL,
    "certifiedCut" TEXT NOT NULL,
    "certifiedPolish" TEXT,
    "certifiedSymmetry" TEXT,
    "certifiedFluorescence" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DiamondCertification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiamondGrading" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "diamondId" TEXT NOT NULL,
    "gradingNumber" TEXT NOT NULL,
    "carat" DECIMAL(8,4) NOT NULL,
    "color" TEXT NOT NULL,
    "clarity" TEXT NOT NULL,
    "cut" TEXT NOT NULL,
    "polish" TEXT,
    "symmetry" TEXT,
    "fluorescence" TEXT,
    "measurements" TEXT,
    "gradingDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "graderName" TEXT,
    "certificationId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DiamondGrading_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiamondReceipt" (
    "id" TEXT NOT NULL,
    "receiptNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "supplierId" TEXT,
    "purchaseOrderId" TEXT,
    "diamondId" TEXT NOT NULL,
    "certificationId" TEXT,
    "carat" DECIMAL(8,4) NOT NULL,
    "shape" TEXT,
    "color" TEXT,
    "clarity" TEXT,
    "cut" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "ratePerCarat" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "totalValue" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "taxAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "taxRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "warehouseId" TEXT NOT NULL,
    "locationId" TEXT,
    "receivedById" TEXT,
    "verifiedById" TEXT,
    "status" TEXT NOT NULL DEFAULT 'RECEIVED',
    "notes" TEXT,
    "inventoryItemId" TEXT,
    "inventoryLedgerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DiamondReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiamondIssue" (
    "id" TEXT NOT NULL,
    "issueNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "diamondId" TEXT,
    "inventoryItemId" TEXT,
    "carat" DECIMAL(8,4) NOT NULL DEFAULT 0,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "sourceWarehouseId" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "recipientName" TEXT,
    "employeeId" TEXT,
    "purpose" TEXT,
    "issuedById" TEXT,
    "approvedById" TEXT,
    "returnedQuantity" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ISSUED',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DiamondIssue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GemstoneReceipt" (
    "id" TEXT NOT NULL,
    "receiptNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "supplierId" TEXT,
    "gemstoneId" TEXT NOT NULL,
    "variety" TEXT,
    "origin" TEXT,
    "treatment" TEXT,
    "carat" DECIMAL(10,4) NOT NULL,
    "quantity" DECIMAL(10,4) NOT NULL DEFAULT 1,
    "ratePerCarat" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "totalValue" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "taxAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "warehouseId" TEXT NOT NULL,
    "locationId" TEXT,
    "receivedById" TEXT,
    "verifiedById" TEXT,
    "status" TEXT NOT NULL DEFAULT 'RECEIVED',
    "notes" TEXT,
    "inventoryItemId" TEXT,
    "inventoryLedgerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GemstoneReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GemstoneIssue" (
    "id" TEXT NOT NULL,
    "issueNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "gemstoneId" TEXT,
    "inventoryItemId" TEXT,
    "carat" DECIMAL(10,4) NOT NULL DEFAULT 0,
    "quantity" DECIMAL(10,4) NOT NULL DEFAULT 1,
    "sourceWarehouseId" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "recipientName" TEXT,
    "employeeId" TEXT,
    "purpose" TEXT,
    "issuedById" TEXT,
    "approvedById" TEXT,
    "returnedQuantity" DECIMAL(10,4) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ISSUED',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GemstoneIssue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoneGemLedgerReference" (
    "id" TEXT NOT NULL,
    "transactionNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "transactionType" TEXT NOT NULL,
    "stoneType" TEXT NOT NULL,
    "referenceType" TEXT,
    "referenceId" TEXT,
    "inventoryLedgerId" TEXT,
    "warehouseId" TEXT,
    "carat" DECIMAL(10,4) NOT NULL DEFAULT 0,
    "quantity" DECIMAL(10,4) NOT NULL DEFAULT 1,
    "debitCarat" DECIMAL(10,4) NOT NULL DEFAULT 0,
    "creditCarat" DECIMAL(10,4) NOT NULL DEFAULT 0,
    "unitValue" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "totalValue" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoneGemLedgerReference_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DiamondCertification_companyId_branchId_status_idx" ON "DiamondCertification"("companyId", "branchId", "status");

-- CreateIndex
CREATE INDEX "DiamondCertification_diamondId_idx" ON "DiamondCertification"("diamondId");

-- CreateIndex
CREATE UNIQUE INDEX "DiamondCertification_companyId_certificateNumber_key" ON "DiamondCertification"("companyId", "certificateNumber");

-- CreateIndex
CREATE UNIQUE INDEX "DiamondGrading_gradingNumber_key" ON "DiamondGrading"("gradingNumber");

-- CreateIndex
CREATE INDEX "DiamondGrading_companyId_branchId_diamondId_idx" ON "DiamondGrading"("companyId", "branchId", "diamondId");

-- CreateIndex
CREATE INDEX "DiamondGrading_diamondId_status_idx" ON "DiamondGrading"("diamondId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "DiamondReceipt_receiptNumber_key" ON "DiamondReceipt"("receiptNumber");

-- CreateIndex
CREATE UNIQUE INDEX "DiamondReceipt_inventoryItemId_key" ON "DiamondReceipt"("inventoryItemId");

-- CreateIndex
CREATE INDEX "DiamondReceipt_companyId_branchId_status_idx" ON "DiamondReceipt"("companyId", "branchId", "status");

-- CreateIndex
CREATE INDEX "DiamondReceipt_diamondId_idx" ON "DiamondReceipt"("diamondId");

-- CreateIndex
CREATE INDEX "DiamondReceipt_supplierId_idx" ON "DiamondReceipt"("supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "DiamondIssue_issueNumber_key" ON "DiamondIssue"("issueNumber");

-- CreateIndex
CREATE UNIQUE INDEX "DiamondIssue_inventoryItemId_key" ON "DiamondIssue"("inventoryItemId");

-- CreateIndex
CREATE INDEX "DiamondIssue_companyId_branchId_status_idx" ON "DiamondIssue"("companyId", "branchId", "status");

-- CreateIndex
CREATE INDEX "DiamondIssue_sourceWarehouseId_idx" ON "DiamondIssue"("sourceWarehouseId");

-- CreateIndex
CREATE INDEX "DiamondIssue_diamondId_idx" ON "DiamondIssue"("diamondId");

-- CreateIndex
CREATE UNIQUE INDEX "GemstoneReceipt_receiptNumber_key" ON "GemstoneReceipt"("receiptNumber");

-- CreateIndex
CREATE UNIQUE INDEX "GemstoneReceipt_inventoryItemId_key" ON "GemstoneReceipt"("inventoryItemId");

-- CreateIndex
CREATE INDEX "GemstoneReceipt_companyId_branchId_status_idx" ON "GemstoneReceipt"("companyId", "branchId", "status");

-- CreateIndex
CREATE INDEX "GemstoneReceipt_gemstoneId_idx" ON "GemstoneReceipt"("gemstoneId");

-- CreateIndex
CREATE UNIQUE INDEX "GemstoneIssue_issueNumber_key" ON "GemstoneIssue"("issueNumber");

-- CreateIndex
CREATE UNIQUE INDEX "GemstoneIssue_inventoryItemId_key" ON "GemstoneIssue"("inventoryItemId");

-- CreateIndex
CREATE INDEX "GemstoneIssue_companyId_branchId_status_idx" ON "GemstoneIssue"("companyId", "branchId", "status");

-- CreateIndex
CREATE INDEX "GemstoneIssue_sourceWarehouseId_idx" ON "GemstoneIssue"("sourceWarehouseId");

-- CreateIndex
CREATE INDEX "GemstoneIssue_gemstoneId_idx" ON "GemstoneIssue"("gemstoneId");

-- CreateIndex
CREATE UNIQUE INDEX "StoneGemLedgerReference_transactionNumber_key" ON "StoneGemLedgerReference"("transactionNumber");

-- CreateIndex
CREATE INDEX "StoneGemLedgerReference_companyId_branchId_stoneType_idx" ON "StoneGemLedgerReference"("companyId", "branchId", "stoneType");

-- CreateIndex
CREATE INDEX "StoneGemLedgerReference_referenceType_referenceId_idx" ON "StoneGemLedgerReference"("referenceType", "referenceId");

-- AddForeignKey
ALTER TABLE "DiamondCertification" ADD CONSTRAINT "DiamondCertification_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiamondCertification" ADD CONSTRAINT "DiamondCertification_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiamondCertification" ADD CONSTRAINT "DiamondCertification_diamondId_fkey" FOREIGN KEY ("diamondId") REFERENCES "DiamondMaster"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiamondGrading" ADD CONSTRAINT "DiamondGrading_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiamondGrading" ADD CONSTRAINT "DiamondGrading_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiamondGrading" ADD CONSTRAINT "DiamondGrading_diamondId_fkey" FOREIGN KEY ("diamondId") REFERENCES "DiamondMaster"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiamondReceipt" ADD CONSTRAINT "DiamondReceipt_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiamondReceipt" ADD CONSTRAINT "DiamondReceipt_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiamondReceipt" ADD CONSTRAINT "DiamondReceipt_diamondId_fkey" FOREIGN KEY ("diamondId") REFERENCES "DiamondMaster"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiamondReceipt" ADD CONSTRAINT "DiamondReceipt_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiamondReceipt" ADD CONSTRAINT "DiamondReceipt_inventoryItemId_fkey" FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiamondIssue" ADD CONSTRAINT "DiamondIssue_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiamondIssue" ADD CONSTRAINT "DiamondIssue_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiamondIssue" ADD CONSTRAINT "DiamondIssue_diamondId_fkey" FOREIGN KEY ("diamondId") REFERENCES "DiamondMaster"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiamondIssue" ADD CONSTRAINT "DiamondIssue_sourceWarehouseId_fkey" FOREIGN KEY ("sourceWarehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiamondIssue" ADD CONSTRAINT "DiamondIssue_inventoryItemId_fkey" FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GemstoneReceipt" ADD CONSTRAINT "GemstoneReceipt_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GemstoneReceipt" ADD CONSTRAINT "GemstoneReceipt_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GemstoneReceipt" ADD CONSTRAINT "GemstoneReceipt_gemstoneId_fkey" FOREIGN KEY ("gemstoneId") REFERENCES "GemstoneMaster"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GemstoneReceipt" ADD CONSTRAINT "GemstoneReceipt_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GemstoneReceipt" ADD CONSTRAINT "GemstoneReceipt_inventoryItemId_fkey" FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GemstoneIssue" ADD CONSTRAINT "GemstoneIssue_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GemstoneIssue" ADD CONSTRAINT "GemstoneIssue_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GemstoneIssue" ADD CONSTRAINT "GemstoneIssue_gemstoneId_fkey" FOREIGN KEY ("gemstoneId") REFERENCES "GemstoneMaster"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GemstoneIssue" ADD CONSTRAINT "GemstoneIssue_sourceWarehouseId_fkey" FOREIGN KEY ("sourceWarehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GemstoneIssue" ADD CONSTRAINT "GemstoneIssue_inventoryItemId_fkey" FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoneGemLedgerReference" ADD CONSTRAINT "StoneGemLedgerReference_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoneGemLedgerReference" ADD CONSTRAINT "StoneGemLedgerReference_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoneGemLedgerReference" ADD CONSTRAINT "StoneGemLedgerReference_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoneGemLedgerReference" ADD CONSTRAINT "StoneGemLedgerReference_inventoryLedgerId_fkey" FOREIGN KEY ("inventoryLedgerId") REFERENCES "InventoryLedger"("id") ON DELETE SET NULL ON UPDATE CASCADE;

