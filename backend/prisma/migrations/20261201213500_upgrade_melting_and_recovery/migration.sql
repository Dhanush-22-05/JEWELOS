-- AlterTable
ALTER TABLE "MetalMelting" ADD COLUMN     "addedPreciousFineWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
ADD COLUMN     "approvalNotes" TEXT,
ADD COLUMN     "approvedAt" TIMESTAMP(3),
ADD COLUMN     "approvedById" TEXT,
ADD COLUMN     "approvedByName" TEXT,
ADD COLUMN     "completionTime" TIMESTAMP(3),
ADD COLUMN     "counterpartyName" TEXT,
ADD COLUMN     "createdById" TEXT,
ADD COLUMN     "customerId" TEXT,
ADD COLUMN     "destinationLocationId" TEXT,
ADD COLUMN     "destinationVaultName" TEXT,
ADD COLUMN     "expectedOutputWeight" DECIMAL(12,4),
ADD COLUMN     "fineMetalLossWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
ADD COLUMN     "fluxMaterialDetails" TEXT,
ADD COLUMN     "fluxWeight" DECIMAL(12,4),
ADD COLUMN     "furnaceId" TEXT,
ADD COLUMN     "idempotencyKey" TEXT,
ADD COLUMN     "inputPurityPercent" DECIMAL(8,4) NOT NULL DEFAULT 0,
ADD COLUMN     "inputSource" TEXT NOT NULL DEFAULT 'EXISTING_INVENTORY',
ADD COLUMN     "karigarId" TEXT,
ADD COLUMN     "lossPercentage" DECIMAL(8,4) NOT NULL DEFAULT 0,
ADD COLUMN     "meltingDateTime" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "operatorEmployeeId" TEXT,
ADD COLUMN     "outputBatchNumber" TEXT,
ADD COLUMN     "outputInventoryItemId" TEXT,
ADD COLUMN     "outputPurityPercent" DECIMAL(8,4) NOT NULL DEFAULT 0,
ADD COLUMN     "ownershipType" TEXT NOT NULL DEFAULT 'COMPANY',
ADD COLUMN     "physicalWeightDifference" DECIMAL(12,4) NOT NULL DEFAULT 0,
ADD COLUMN     "postedAt" TIMESTAMP(3),
ADD COLUMN     "postedById" TEXT,
ADD COLUMN     "postedByName" TEXT,
ADD COLUMN     "processType" TEXT NOT NULL DEFAULT 'MELTING',
ADD COLUMN     "referenceDocumentNumber" TEXT,
ADD COLUMN     "rejectedAt" TIMESTAMP(3),
ADD COLUMN     "rejectedById" TEXT,
ADD COLUMN     "rejectedByName" TEXT,
ADD COLUMN     "rejectionReason" TEXT,
ADD COLUMN     "requiresVarianceApproval" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "reversalReason" TEXT,
ADD COLUMN     "reversedAt" TIMESTAMP(3),
ADD COLUMN     "reversedById" TEXT,
ADD COLUMN     "reversedByName" TEXT,
ADD COLUMN     "sourceLocationId" TEXT,
ADD COLUMN     "sourceWarehouseId" TEXT,
ADD COLUMN     "startTime" TIMESTAMP(3),
ADD COLUMN     "submittedAt" TIMESTAMP(3),
ADD COLUMN     "submittedById" TEXT,
ADD COLUMN     "supervisorId" TEXT,
ADD COLUMN     "supervisorName" TEXT,
ADD COLUMN     "supplierId" TEXT,
ADD COLUMN     "targetOutputForm" TEXT NOT NULL DEFAULT 'HALLMARK_INGOT',
ADD COLUMN     "targetOutputFormCustom" TEXT,
ADD COLUMN     "targetOutputPurity" TEXT,
ADD COLUMN     "targetOutputPurityPercent" DECIMAL(8,4),
ADD COLUMN     "temperatureC" DECIMAL(8,2),
ADD COLUMN     "totalAlloyWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
ADD COLUMN     "totalFineInputWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
ADD COLUMN     "varianceApprovedAt" TIMESTAMP(3),
ADD COLUMN     "varianceApprovedById" TEXT,
ADD COLUMN     "varianceApprovedByName" TEXT,
ADD COLUMN     "varianceExplanation" TEXT,
ALTER COLUMN "recoveryPercentage" SET DATA TYPE DECIMAL(8,4),
ALTER COLUMN "status" SET DEFAULT 'DRAFT';

-- AlterTable
ALTER TABLE "MetalMeltingInputItem" ADD COLUMN     "batchLot" TEXT,
ADD COLUMN     "buybackId" TEXT,
ADD COLUMN     "consumedQuantity" DECIMAL(12,4) NOT NULL DEFAULT 1,
ADD COLUMN     "inputSource" TEXT,
ADD COLUMN     "itemCode" TEXT,
ADD COLUMN     "itemName" TEXT,
ADD COLUMN     "karigarMovementId" TEXT,
ADD COLUMN     "locationId" TEXT,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "ownershipType" TEXT NOT NULL DEFAULT 'COMPANY',
ADD COLUMN     "purityPercent" DECIMAL(8,4) NOT NULL DEFAULT 0,
ADD COLUMN     "referenceDocNumber" TEXT,
ADD COLUMN     "warehouseId" TEXT;

-- CreateTable
CREATE TABLE "MetalMeltingAlloy" (
    "id" TEXT NOT NULL,
    "meltingId" TEXT NOT NULL,
    "alloyType" TEXT NOT NULL,
    "alloyPurity" TEXT NOT NULL,
    "alloyPurityPercent" DECIMAL(8,4) NOT NULL DEFAULT 0,
    "alloyWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "preciousFineWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "sourceType" TEXT NOT NULL DEFAULT 'WORKSHOP_CONSUMABLE',
    "inventoryItemId" TEXT,
    "warehouseId" TEXT,
    "locationId" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MetalMeltingAlloy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MetalMeltingAttachment" (
    "id" TEXT NOT NULL,
    "meltingId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL DEFAULT 0,
    "fileUrl" TEXT NOT NULL,
    "notes" TEXT,
    "uploadedById" TEXT,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MetalMeltingAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MetalMeltingAuditLog" (
    "id" TEXT NOT NULL,
    "meltingId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "fromStatus" TEXT,
    "toStatus" TEXT NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT,
    "reason" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MetalMeltingAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MetalMeltingAlloy_meltingId_idx" ON "MetalMeltingAlloy"("meltingId");

-- CreateIndex
CREATE INDEX "MetalMeltingAlloy_inventoryItemId_idx" ON "MetalMeltingAlloy"("inventoryItemId");

-- CreateIndex
CREATE INDEX "MetalMeltingAttachment_meltingId_idx" ON "MetalMeltingAttachment"("meltingId");

-- CreateIndex
CREATE INDEX "MetalMeltingAttachment_companyId_idx" ON "MetalMeltingAttachment"("companyId");

-- CreateIndex
CREATE INDEX "MetalMeltingAuditLog_meltingId_createdAt_idx" ON "MetalMeltingAuditLog"("meltingId", "createdAt");

-- CreateIndex
CREATE INDEX "MetalMeltingAuditLog_companyId_idx" ON "MetalMeltingAuditLog"("companyId");

-- CreateIndex
CREATE INDEX "MetalMelting_sourceWarehouseId_idx" ON "MetalMelting"("sourceWarehouseId");

-- CreateIndex
CREATE INDEX "MetalMelting_idempotencyKey_idx" ON "MetalMelting"("idempotencyKey");

-- CreateIndex
CREATE INDEX "MetalMeltingInputItem_inventoryItemId_idx" ON "MetalMeltingInputItem"("inventoryItemId");

-- AddForeignKey
ALTER TABLE "MetalMelting" ADD CONSTRAINT "MetalMelting_sourceWarehouseId_fkey" FOREIGN KEY ("sourceWarehouseId") REFERENCES "Warehouse"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetalMelting" ADD CONSTRAINT "MetalMelting_sourceLocationId_fkey" FOREIGN KEY ("sourceLocationId") REFERENCES "WarehouseLocation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetalMelting" ADD CONSTRAINT "MetalMelting_destinationLocationId_fkey" FOREIGN KEY ("destinationLocationId") REFERENCES "WarehouseLocation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetalMelting" ADD CONSTRAINT "MetalMelting_operatorEmployeeId_fkey" FOREIGN KEY ("operatorEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetalMelting" ADD CONSTRAINT "MetalMelting_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetalMelting" ADD CONSTRAINT "MetalMelting_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetalMelting" ADD CONSTRAINT "MetalMelting_karigarId_fkey" FOREIGN KEY ("karigarId") REFERENCES "Karigar"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetalMeltingAlloy" ADD CONSTRAINT "MetalMeltingAlloy_meltingId_fkey" FOREIGN KEY ("meltingId") REFERENCES "MetalMelting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetalMeltingAlloy" ADD CONSTRAINT "MetalMeltingAlloy_inventoryItemId_fkey" FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetalMeltingAttachment" ADD CONSTRAINT "MetalMeltingAttachment_meltingId_fkey" FOREIGN KEY ("meltingId") REFERENCES "MetalMelting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetalMeltingAuditLog" ADD CONSTRAINT "MetalMeltingAuditLog_meltingId_fkey" FOREIGN KEY ("meltingId") REFERENCES "MetalMelting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Safe non-destructive backfill for pre-existing MetalMelting rows
UPDATE "MetalMelting"
SET
  "sourceWarehouseId" = COALESCE("sourceWarehouseId", "warehouseId"),
  "meltingDateTime" = "createdAt",
  "inputPurityPercent" = CASE
    WHEN "inputNetWeight" > 0 THEN ROUND(("inputFineWeight" / "inputNetWeight") * 100, 4)
    ELSE 91.6000
  END,
  "outputPurityPercent" = CASE
    WHEN "outputNetWeight" > 0 THEN ROUND(("outputFineWeight" / "outputNetWeight") * 100, 4)
    ELSE 99.9000
  END,
  "targetOutputPurity" = COALESCE("targetOutputPurity", "outputPurity"),
  "targetOutputPurityPercent" = CASE
    WHEN "outputNetWeight" > 0 THEN ROUND(("outputFineWeight" / "outputNetWeight") * 100, 4)
    ELSE 99.9000
  END,
  "expectedOutputWeight" = COALESCE("expectedOutputWeight", "outputNetWeight"),
  "totalFineInputWeight" = "inputFineWeight",
  "fineMetalLossWeight" = "inputFineWeight" - "outputFineWeight",
  "physicalWeightDifference" = "inputNetWeight" - "outputNetWeight",
  "lossPercentage" = CASE
    WHEN "inputFineWeight" > 0 THEN ROUND((("inputFineWeight" - "outputFineWeight") / "inputFineWeight") * 100, 4)
    ELSE 0
  END;

