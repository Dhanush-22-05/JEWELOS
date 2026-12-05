CREATE TABLE "Karigar" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "branchId" TEXT,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "address" TEXT,
  "specialization" TEXT NOT NULL,
  "labourRate" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "labourRateType" TEXT NOT NULL DEFAULT 'PER_PIECE',
  "paymentDetails" JSONB,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Karigar_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Karigar_companyId_code_key" ON "Karigar"("companyId","code");
CREATE UNIQUE INDEX "Karigar_companyId_phone_key" ON "Karigar"("companyId","phone");
CREATE INDEX "Karigar_companyId_branchId_status_idx" ON "Karigar"("companyId","branchId","status");
CREATE INDEX "Karigar_companyId_name_idx" ON "Karigar"("companyId","name");
ALTER TABLE "Karigar" ADD CONSTRAINT "Karigar_companyId_fkey"
  FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Karigar" ADD CONSTRAINT "Karigar_branchId_companyId_fkey"
  FOREIGN KEY ("branchId","companyId") REFERENCES "Branch"("id","companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "JobCard" ADD COLUMN "karigarId" TEXT;
ALTER TABLE "JobCard" ADD COLUMN "labourRateType" TEXT NOT NULL DEFAULT 'PER_PIECE';
CREATE INDEX "JobCard_karigarId_idx" ON "JobCard"("karigarId");
ALTER TABLE "JobCard"
  ADD CONSTRAINT "JobCard_karigarId_fkey"
  FOREIGN KEY ("karigarId") REFERENCES "Karigar"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "KarigarMaterialMovement" (
  "id" TEXT NOT NULL,
  "transactionNumber" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "branchId" TEXT,
  "karigarId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "locationId" TEXT,
  "inventoryItemId" TEXT,
  "inventoryLedgerId" TEXT,
  "issueMovementId" TEXT,
  "jobCardId" TEXT,
  "manufacturingOrderId" TEXT,
  "movementType" TEXT NOT NULL,
  "quantity" DECIMAL(12,4) NOT NULL,
  "unit" TEXT NOT NULL,
  "grossWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
  "netWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
  "fineWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
  "unitCost" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "totalCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "reference" TEXT,
  "notes" TEXT,
  "performedByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "KarigarMaterialMovement_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "KarigarMaterialMovement_transactionNumber_key" ON "KarigarMaterialMovement"("transactionNumber");
CREATE UNIQUE INDEX "KarigarMaterialMovement_idempotencyKey_key" ON "KarigarMaterialMovement"("idempotencyKey");
CREATE UNIQUE INDEX "KarigarMaterialMovement_inventoryLedgerId_key" ON "KarigarMaterialMovement"("inventoryLedgerId");
CREATE INDEX "KarigarMaterialMovement_companyId_branchId_karigarId_createdAt_idx" ON "KarigarMaterialMovement"("companyId","branchId","karigarId","createdAt");
CREATE INDEX "KarigarMaterialMovement_companyId_productId_createdAt_idx" ON "KarigarMaterialMovement"("companyId","productId","createdAt");
CREATE INDEX "KarigarMaterialMovement_issueMovementId_idx" ON "KarigarMaterialMovement"("issueMovementId");
CREATE INDEX "KarigarMaterialMovement_inventoryItemId_idx" ON "KarigarMaterialMovement"("inventoryItemId");
ALTER TABLE "KarigarMaterialMovement" ADD CONSTRAINT "KarigarMaterialMovement_companyId_fkey"
  FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "KarigarMaterialMovement" ADD CONSTRAINT "KarigarMaterialMovement_branchId_companyId_fkey"
  FOREIGN KEY ("branchId","companyId") REFERENCES "Branch"("id","companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "KarigarMaterialMovement" ADD CONSTRAINT "KarigarMaterialMovement_karigarId_fkey"
  FOREIGN KEY ("karigarId") REFERENCES "Karigar"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "KarigarMaterialMovement" ADD CONSTRAINT "KarigarMaterialMovement_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "KarigarMaterialMovement" ADD CONSTRAINT "KarigarMaterialMovement_warehouseId_fkey"
  FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "KarigarMaterialMovement" ADD CONSTRAINT "KarigarMaterialMovement_locationId_fkey"
  FOREIGN KEY ("locationId") REFERENCES "WarehouseLocation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "KarigarMaterialMovement" ADD CONSTRAINT "KarigarMaterialMovement_inventoryItemId_fkey"
  FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "KarigarMaterialMovement" ADD CONSTRAINT "KarigarMaterialMovement_inventoryLedgerId_fkey"
  FOREIGN KEY ("inventoryLedgerId") REFERENCES "InventoryLedger"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "KarigarMaterialMovement" ADD CONSTRAINT "KarigarMaterialMovement_issueMovementId_fkey"
  FOREIGN KEY ("issueMovementId") REFERENCES "KarigarMaterialMovement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "KarigarMaterialMovement" ADD CONSTRAINT "KarigarMaterialMovement_jobCardId_fkey"
  FOREIGN KEY ("jobCardId") REFERENCES "JobCard"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "KarigarMaterialMovement" ADD CONSTRAINT "KarigarMaterialMovement_manufacturingOrderId_fkey"
  FOREIGN KEY ("manufacturingOrderId") REFERENCES "ManufacturingOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "ArtisanSettlement" (
  "id" TEXT NOT NULL,
  "settlementNumber" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "branchId" TEXT,
  "karigarId" TEXT NOT NULL,
  "settlementDate" DATE NOT NULL,
  "grossAmount" DECIMAL(14,2) NOT NULL,
  "advanceDeduction" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "recoveryDeduction" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "netPayable" DECIMAL(14,2) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'UNPAID',
  "notes" TEXT,
  "createdByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ArtisanSettlement_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ArtisanSettlement_settlementNumber_key" ON "ArtisanSettlement"("settlementNumber");
CREATE UNIQUE INDEX "ArtisanSettlement_idempotencyKey_key" ON "ArtisanSettlement"("idempotencyKey");
CREATE INDEX "ArtisanSettlement_companyId_branchId_karigarId_settlementDate_idx" ON "ArtisanSettlement"("companyId","branchId","karigarId","settlementDate");
CREATE INDEX "ArtisanSettlement_companyId_status_idx" ON "ArtisanSettlement"("companyId","status");
ALTER TABLE "ArtisanSettlement" ADD CONSTRAINT "ArtisanSettlement_companyId_fkey"
  FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArtisanSettlement" ADD CONSTRAINT "ArtisanSettlement_branchId_companyId_fkey"
  FOREIGN KEY ("branchId","companyId") REFERENCES "Branch"("id","companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArtisanSettlement" ADD CONSTRAINT "ArtisanSettlement_karigarId_fkey"
  FOREIGN KEY ("karigarId") REFERENCES "Karigar"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "ArtisanSettlementLine" (
  "id" TEXT NOT NULL,
  "settlementId" TEXT NOT NULL,
  "productionOutputId" TEXT NOT NULL,
  "jobCardId" TEXT,
  "description" TEXT NOT NULL,
  "quantity" DECIMAL(12,4) NOT NULL,
  "labourRate" DECIMAL(14,2) NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ArtisanSettlementLine_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ArtisanSettlementLine_productionOutputId_key" ON "ArtisanSettlementLine"("productionOutputId");
CREATE INDEX "ArtisanSettlementLine_settlementId_idx" ON "ArtisanSettlementLine"("settlementId");
ALTER TABLE "ArtisanSettlementLine" ADD CONSTRAINT "ArtisanSettlementLine_settlementId_fkey"
  FOREIGN KEY ("settlementId") REFERENCES "ArtisanSettlement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ArtisanSettlementLine" ADD CONSTRAINT "ArtisanSettlementLine_productionOutputId_fkey"
  FOREIGN KEY ("productionOutputId") REFERENCES "ManufacturingProductionOutput"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArtisanSettlementLine" ADD CONSTRAINT "ArtisanSettlementLine_jobCardId_fkey"
  FOREIGN KEY ("jobCardId") REFERENCES "JobCard"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "ArtisanSettlementPayment" (
  "id" TEXT NOT NULL,
  "paymentNumber" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "branchId" TEXT,
  "karigarId" TEXT NOT NULL,
  "settlementId" TEXT NOT NULL,
  "paymentDate" DATE NOT NULL,
  "paymentMode" TEXT NOT NULL,
  "reference" TEXT,
  "amount" DECIMAL(14,2) NOT NULL,
  "notes" TEXT,
  "paidByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ArtisanSettlementPayment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ArtisanSettlementPayment_paymentNumber_key" ON "ArtisanSettlementPayment"("paymentNumber");
CREATE UNIQUE INDEX "ArtisanSettlementPayment_idempotencyKey_key" ON "ArtisanSettlementPayment"("idempotencyKey");
CREATE INDEX "ArtisanSettlementPayment_companyId_branchId_karigarId_paymentDate_idx" ON "ArtisanSettlementPayment"("companyId","branchId","karigarId","paymentDate");
CREATE INDEX "ArtisanSettlementPayment_settlementId_createdAt_idx" ON "ArtisanSettlementPayment"("settlementId","createdAt");
ALTER TABLE "ArtisanSettlementPayment" ADD CONSTRAINT "ArtisanSettlementPayment_companyId_fkey"
  FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArtisanSettlementPayment" ADD CONSTRAINT "ArtisanSettlementPayment_branchId_companyId_fkey"
  FOREIGN KEY ("branchId","companyId") REFERENCES "Branch"("id","companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArtisanSettlementPayment" ADD CONSTRAINT "ArtisanSettlementPayment_karigarId_fkey"
  FOREIGN KEY ("karigarId") REFERENCES "Karigar"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArtisanSettlementPayment" ADD CONSTRAINT "ArtisanSettlementPayment_settlementId_fkey"
  FOREIGN KEY ("settlementId") REFERENCES "ArtisanSettlement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "ArtisanWastageLimit" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "branchId" TEXT,
  "karigarId" TEXT,
  "materialType" TEXT,
  "purity" TEXT,
  "workType" TEXT,
  "allowedPercent" DECIMAL(6,3) NOT NULL DEFAULT 0,
  "allowedWeight" DECIMAL(12,4),
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ArtisanWastageLimit_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ArtisanWastageLimit_companyId_branchId_karigarId_isActive_idx" ON "ArtisanWastageLimit"("companyId","branchId","karigarId","isActive");
ALTER TABLE "ArtisanWastageLimit" ADD CONSTRAINT "ArtisanWastageLimit_companyId_fkey"
  FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArtisanWastageLimit" ADD CONSTRAINT "ArtisanWastageLimit_branchId_companyId_fkey"
  FOREIGN KEY ("branchId","companyId") REFERENCES "Branch"("id","companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArtisanWastageLimit" ADD CONSTRAINT "ArtisanWastageLimit_karigarId_fkey"
  FOREIGN KEY ("karigarId") REFERENCES "Karigar"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "ArtisanWastageRecord" (
  "id" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "branchId" TEXT,
  "karigarId" TEXT NOT NULL,
  "issueMovementId" TEXT NOT NULL,
  "jobCardId" TEXT,
  "manufacturingOrderId" TEXT,
  "expectedMaterialWeight" DECIMAL(12,4) NOT NULL,
  "returnedMaterialWeight" DECIMAL(12,4) NOT NULL,
  "actualLossWeight" DECIMAL(12,4) NOT NULL,
  "allowableLossWeight" DECIMAL(12,4) NOT NULL,
  "excessLossWeight" DECIMAL(12,4) NOT NULL,
  "approvalStatus" TEXT NOT NULL DEFAULT 'PENDING',
  "reason" TEXT NOT NULL,
  "approvedByUserId" TEXT,
  "approvedAt" TIMESTAMP(3),
  "createdByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ArtisanWastageRecord_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ArtisanWastageRecord_idempotencyKey_key" ON "ArtisanWastageRecord"("idempotencyKey");
CREATE UNIQUE INDEX "ArtisanWastageRecord_issueMovementId_key" ON "ArtisanWastageRecord"("issueMovementId");
CREATE INDEX "ArtisanWastageRecord_companyId_branchId_karigarId_createdAt_idx" ON "ArtisanWastageRecord"("companyId","branchId","karigarId","createdAt");
ALTER TABLE "ArtisanWastageRecord" ADD CONSTRAINT "ArtisanWastageRecord_companyId_fkey"
  FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArtisanWastageRecord" ADD CONSTRAINT "ArtisanWastageRecord_branchId_companyId_fkey"
  FOREIGN KEY ("branchId","companyId") REFERENCES "Branch"("id","companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArtisanWastageRecord" ADD CONSTRAINT "ArtisanWastageRecord_karigarId_fkey"
  FOREIGN KEY ("karigarId") REFERENCES "Karigar"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArtisanWastageRecord" ADD CONSTRAINT "ArtisanWastageRecord_issueMovementId_fkey"
  FOREIGN KEY ("issueMovementId") REFERENCES "KarigarMaterialMovement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ArtisanWastageRecord" ADD CONSTRAINT "ArtisanWastageRecord_jobCardId_fkey"
  FOREIGN KEY ("jobCardId") REFERENCES "JobCard"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ArtisanWastageRecord" ADD CONSTRAINT "ArtisanWastageRecord_manufacturingOrderId_fkey"
  FOREIGN KEY ("manufacturingOrderId") REFERENCES "ManufacturingOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "KarigarAuditLog" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "branchId" TEXT,
  "karigarId" TEXT NOT NULL,
  "actorUserId" TEXT,
  "action" TEXT NOT NULL,
  "before" JSONB,
  "after" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "KarigarAuditLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "KarigarAuditLog_companyId_karigarId_createdAt_idx" ON "KarigarAuditLog"("companyId","karigarId","createdAt");
ALTER TABLE "KarigarAuditLog" ADD CONSTRAINT "KarigarAuditLog_companyId_fkey"
  FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "KarigarAuditLog" ADD CONSTRAINT "KarigarAuditLog_branchId_companyId_fkey"
  FOREIGN KEY ("branchId","companyId") REFERENCES "Branch"("id","companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "KarigarAuditLog" ADD CONSTRAINT "KarigarAuditLog_karigarId_fkey"
  FOREIGN KEY ("karigarId") REFERENCES "Karigar"("id") ON DELETE CASCADE ON UPDATE CASCADE;
