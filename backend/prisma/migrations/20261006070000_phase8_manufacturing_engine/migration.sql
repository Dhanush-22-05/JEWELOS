-- CreateTable
CREATE TABLE "BillOfMaterial" (
    "id" TEXT NOT NULL,
    "bomNumber" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "productId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "targetQuantity" DECIMAL(12,4) NOT NULL DEFAULT 1,
    "targetUnit" TEXT NOT NULL DEFAULT 'PIECE',
    "estimatedMetalWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "estimatedStoneWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "estimatedLabourCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "estimatedOtherCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "estimatedTotalCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillOfMaterial_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillOfMaterialItem" (
    "id" TEXT NOT NULL,
    "bomId" TEXT NOT NULL,
    "itemType" TEXT NOT NULL,
    "productId" TEXT,
    "metalType" TEXT,
    "purity" TEXT,
    "stoneType" TEXT,
    "description" TEXT,
    "quantity" DECIMAL(12,4) NOT NULL DEFAULT 1,
    "unit" TEXT NOT NULL DEFAULT 'PIECE',
    "expectedWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "wastagePercent" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "expectedRecoveryPercent" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "estimatedCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "sequence" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillOfMaterialItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ManufacturingOrder" (
    "id" TEXT NOT NULL,
    "orderNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "bomId" TEXT,
    "productId" TEXT,
    "sourceWarehouseId" TEXT,
    "targetWarehouseId" TEXT,
    "quantity" DECIMAL(12,4) NOT NULL DEFAULT 1,
    "targetWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "actualWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "plannedStartDate" TIMESTAMP(3),
    "plannedEndDate" TIMESTAMP(3),
    "actualStartDate" TIMESTAMP(3),
    "actualEndDate" TIMESTAMP(3),
    "totalMaterialCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "totalLabourCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "totalOtherCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "totalCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdById" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ManufacturingOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ManufacturingOrderMaterial" (
    "id" TEXT NOT NULL,
    "manufacturingOrderId" TEXT NOT NULL,
    "itemType" TEXT NOT NULL,
    "productId" TEXT,
    "inventoryItemId" TEXT,
    "description" TEXT,
    "purity" TEXT,
    "unit" TEXT NOT NULL DEFAULT 'GRAM',
    "plannedQuantity" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "plannedWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "issuedQuantity" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "issuedWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "returnedQuantity" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "returnedWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "consumedQuantity" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "consumedWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "wastageWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "recoveryWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "unitCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "totalCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ManufacturingOrderMaterial_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobCard" (
    "id" TEXT NOT NULL,
    "jobCardNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "manufacturingOrderId" TEXT NOT NULL,
    "departmentId" TEXT,
    "employeeId" TEXT,
    "operation" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "sequence" INTEGER NOT NULL DEFAULT 1,
    "plannedQuantity" DECIMAL(12,4) NOT NULL DEFAULT 1,
    "completedQuantity" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "issuedWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "returnedWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "lossWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "labourRate" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "labourCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "startTime" TIMESTAMP(3),
    "endTime" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JobCard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkOrder" (
    "id" TEXT NOT NULL,
    "workOrderNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "manufacturingOrderId" TEXT NOT NULL,
    "jobCardId" TEXT,
    "employeeId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "operation" TEXT,
    "targetWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "completedWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "instructions" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ManufacturingMaterialTransaction" (
    "id" TEXT NOT NULL,
    "transactionNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "manufacturingOrderId" TEXT NOT NULL,
    "orderMaterialId" TEXT,
    "jobCardId" TEXT,
    "inventoryItemId" TEXT,
    "warehouseId" TEXT NOT NULL,
    "locationId" TEXT,
    "inventoryLedgerId" TEXT,
    "transactionType" TEXT NOT NULL,
    "quantity" DECIMAL(12,4) NOT NULL DEFAULT 1,
    "grossWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "netWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "fineWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "unitCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "totalCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "performedByUserId" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ManufacturingMaterialTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ManufacturingProductionOutput" (
    "id" TEXT NOT NULL,
    "outputNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "manufacturingOrderId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "inventoryItemId" TEXT,
    "warehouseId" TEXT NOT NULL,
    "locationId" TEXT,
    "inventoryLedgerId" TEXT,
    "quantity" DECIMAL(12,4) NOT NULL DEFAULT 1,
    "unit" TEXT NOT NULL DEFAULT 'PIECE',
    "grossWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "netWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "fineWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "stoneWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "allocatedMaterialCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "allocatedLabourCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "allocatedOtherCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "unitCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "totalCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "barcode" TEXT,
    "certificateNumber" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ManufacturingProductionOutput_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ManufacturingWastageRecovery" (
    "id" TEXT NOT NULL,
    "recoveryNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "manufacturingOrderId" TEXT NOT NULL,
    "itemType" TEXT NOT NULL,
    "metalType" TEXT,
    "purity" TEXT,
    "grossWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "netWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "fineWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "expectedRecoveryWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "actualRecoveryWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "estimatedValue" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "dispositionStatus" TEXT NOT NULL DEFAULT 'HELD',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ManufacturingWastageRecovery_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BillOfMaterial_bomNumber_key" ON "BillOfMaterial"("bomNumber");

-- CreateIndex
CREATE INDEX "BillOfMaterial_companyId_branchId_isActive_idx" ON "BillOfMaterial"("companyId", "branchId", "isActive");

-- CreateIndex
CREATE INDEX "BillOfMaterial_productId_idx" ON "BillOfMaterial"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "BillOfMaterial_companyId_bomNumber_key" ON "BillOfMaterial"("companyId", "bomNumber");

-- CreateIndex
CREATE INDEX "BillOfMaterialItem_bomId_idx" ON "BillOfMaterialItem"("bomId");

-- CreateIndex
CREATE INDEX "BillOfMaterialItem_productId_idx" ON "BillOfMaterialItem"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "ManufacturingOrder_orderNumber_key" ON "ManufacturingOrder"("orderNumber");

-- CreateIndex
CREATE INDEX "ManufacturingOrder_companyId_branchId_status_idx" ON "ManufacturingOrder"("companyId", "branchId", "status");

-- CreateIndex
CREATE INDEX "ManufacturingOrder_productId_idx" ON "ManufacturingOrder"("productId");

-- CreateIndex
CREATE INDEX "ManufacturingOrder_bomId_idx" ON "ManufacturingOrder"("bomId");

-- CreateIndex
CREATE UNIQUE INDEX "ManufacturingOrder_companyId_orderNumber_key" ON "ManufacturingOrder"("companyId", "orderNumber");

-- CreateIndex
CREATE INDEX "ManufacturingOrderMaterial_manufacturingOrderId_idx" ON "ManufacturingOrderMaterial"("manufacturingOrderId");

-- CreateIndex
CREATE INDEX "ManufacturingOrderMaterial_productId_idx" ON "ManufacturingOrderMaterial"("productId");

-- CreateIndex
CREATE INDEX "ManufacturingOrderMaterial_inventoryItemId_idx" ON "ManufacturingOrderMaterial"("inventoryItemId");

-- CreateIndex
CREATE UNIQUE INDEX "JobCard_jobCardNumber_key" ON "JobCard"("jobCardNumber");

-- CreateIndex
CREATE INDEX "JobCard_companyId_branchId_status_idx" ON "JobCard"("companyId", "branchId", "status");

-- CreateIndex
CREATE INDEX "JobCard_manufacturingOrderId_idx" ON "JobCard"("manufacturingOrderId");

-- CreateIndex
CREATE INDEX "JobCard_employeeId_idx" ON "JobCard"("employeeId");

-- CreateIndex
CREATE INDEX "JobCard_departmentId_idx" ON "JobCard"("departmentId");

-- CreateIndex
CREATE UNIQUE INDEX "JobCard_companyId_jobCardNumber_key" ON "JobCard"("companyId", "jobCardNumber");

-- CreateIndex
CREATE UNIQUE INDEX "WorkOrder_workOrderNumber_key" ON "WorkOrder"("workOrderNumber");

-- CreateIndex
CREATE INDEX "WorkOrder_companyId_branchId_status_idx" ON "WorkOrder"("companyId", "branchId", "status");

-- CreateIndex
CREATE INDEX "WorkOrder_manufacturingOrderId_idx" ON "WorkOrder"("manufacturingOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkOrder_companyId_workOrderNumber_key" ON "WorkOrder"("companyId", "workOrderNumber");

-- CreateIndex
CREATE UNIQUE INDEX "ManufacturingMaterialTransaction_transactionNumber_key" ON "ManufacturingMaterialTransaction"("transactionNumber");

-- CreateIndex
CREATE INDEX "ManufacturingMaterialTransaction_companyId_branchId_transac_idx" ON "ManufacturingMaterialTransaction"("companyId", "branchId", "transactionType");

-- CreateIndex
CREATE INDEX "ManufacturingMaterialTransaction_manufacturingOrderId_idx" ON "ManufacturingMaterialTransaction"("manufacturingOrderId");

-- CreateIndex
CREATE INDEX "ManufacturingMaterialTransaction_inventoryItemId_idx" ON "ManufacturingMaterialTransaction"("inventoryItemId");

-- CreateIndex
CREATE INDEX "ManufacturingMaterialTransaction_inventoryLedgerId_idx" ON "ManufacturingMaterialTransaction"("inventoryLedgerId");

-- CreateIndex
CREATE UNIQUE INDEX "ManufacturingProductionOutput_outputNumber_key" ON "ManufacturingProductionOutput"("outputNumber");

-- CreateIndex
CREATE INDEX "ManufacturingProductionOutput_companyId_branchId_idx" ON "ManufacturingProductionOutput"("companyId", "branchId");

-- CreateIndex
CREATE INDEX "ManufacturingProductionOutput_manufacturingOrderId_idx" ON "ManufacturingProductionOutput"("manufacturingOrderId");

-- CreateIndex
CREATE INDEX "ManufacturingProductionOutput_productId_idx" ON "ManufacturingProductionOutput"("productId");

-- CreateIndex
CREATE INDEX "ManufacturingProductionOutput_inventoryItemId_idx" ON "ManufacturingProductionOutput"("inventoryItemId");

-- CreateIndex
CREATE UNIQUE INDEX "ManufacturingWastageRecovery_recoveryNumber_key" ON "ManufacturingWastageRecovery"("recoveryNumber");

-- CreateIndex
CREATE INDEX "ManufacturingWastageRecovery_companyId_branchId_disposition_idx" ON "ManufacturingWastageRecovery"("companyId", "branchId", "dispositionStatus");

-- CreateIndex
CREATE INDEX "ManufacturingWastageRecovery_manufacturingOrderId_idx" ON "ManufacturingWastageRecovery"("manufacturingOrderId");

-- AddForeignKey
ALTER TABLE "BillOfMaterial" ADD CONSTRAINT "BillOfMaterial_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillOfMaterial" ADD CONSTRAINT "BillOfMaterial_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillOfMaterial" ADD CONSTRAINT "BillOfMaterial_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillOfMaterialItem" ADD CONSTRAINT "BillOfMaterialItem_bomId_fkey" FOREIGN KEY ("bomId") REFERENCES "BillOfMaterial"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillOfMaterialItem" ADD CONSTRAINT "BillOfMaterialItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingOrder" ADD CONSTRAINT "ManufacturingOrder_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingOrder" ADD CONSTRAINT "ManufacturingOrder_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingOrder" ADD CONSTRAINT "ManufacturingOrder_bomId_fkey" FOREIGN KEY ("bomId") REFERENCES "BillOfMaterial"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingOrder" ADD CONSTRAINT "ManufacturingOrder_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingOrder" ADD CONSTRAINT "ManufacturingOrder_sourceWarehouseId_fkey" FOREIGN KEY ("sourceWarehouseId") REFERENCES "Warehouse"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingOrder" ADD CONSTRAINT "ManufacturingOrder_targetWarehouseId_fkey" FOREIGN KEY ("targetWarehouseId") REFERENCES "Warehouse"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingOrderMaterial" ADD CONSTRAINT "ManufacturingOrderMaterial_manufacturingOrderId_fkey" FOREIGN KEY ("manufacturingOrderId") REFERENCES "ManufacturingOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingOrderMaterial" ADD CONSTRAINT "ManufacturingOrderMaterial_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingOrderMaterial" ADD CONSTRAINT "ManufacturingOrderMaterial_inventoryItemId_fkey" FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobCard" ADD CONSTRAINT "JobCard_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobCard" ADD CONSTRAINT "JobCard_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobCard" ADD CONSTRAINT "JobCard_manufacturingOrderId_fkey" FOREIGN KEY ("manufacturingOrderId") REFERENCES "ManufacturingOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobCard" ADD CONSTRAINT "JobCard_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobCard" ADD CONSTRAINT "JobCard_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_manufacturingOrderId_fkey" FOREIGN KEY ("manufacturingOrderId") REFERENCES "ManufacturingOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_jobCardId_fkey" FOREIGN KEY ("jobCardId") REFERENCES "JobCard"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingMaterialTransaction" ADD CONSTRAINT "ManufacturingMaterialTransaction_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingMaterialTransaction" ADD CONSTRAINT "ManufacturingMaterialTransaction_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingMaterialTransaction" ADD CONSTRAINT "ManufacturingMaterialTransaction_manufacturingOrderId_fkey" FOREIGN KEY ("manufacturingOrderId") REFERENCES "ManufacturingOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingMaterialTransaction" ADD CONSTRAINT "ManufacturingMaterialTransaction_orderMaterialId_fkey" FOREIGN KEY ("orderMaterialId") REFERENCES "ManufacturingOrderMaterial"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingMaterialTransaction" ADD CONSTRAINT "ManufacturingMaterialTransaction_jobCardId_fkey" FOREIGN KEY ("jobCardId") REFERENCES "JobCard"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingMaterialTransaction" ADD CONSTRAINT "ManufacturingMaterialTransaction_inventoryItemId_fkey" FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingMaterialTransaction" ADD CONSTRAINT "ManufacturingMaterialTransaction_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingMaterialTransaction" ADD CONSTRAINT "ManufacturingMaterialTransaction_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "WarehouseLocation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingMaterialTransaction" ADD CONSTRAINT "ManufacturingMaterialTransaction_inventoryLedgerId_fkey" FOREIGN KEY ("inventoryLedgerId") REFERENCES "InventoryLedger"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingProductionOutput" ADD CONSTRAINT "ManufacturingProductionOutput_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingProductionOutput" ADD CONSTRAINT "ManufacturingProductionOutput_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingProductionOutput" ADD CONSTRAINT "ManufacturingProductionOutput_manufacturingOrderId_fkey" FOREIGN KEY ("manufacturingOrderId") REFERENCES "ManufacturingOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingProductionOutput" ADD CONSTRAINT "ManufacturingProductionOutput_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingProductionOutput" ADD CONSTRAINT "ManufacturingProductionOutput_inventoryItemId_fkey" FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingProductionOutput" ADD CONSTRAINT "ManufacturingProductionOutput_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingProductionOutput" ADD CONSTRAINT "ManufacturingProductionOutput_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "WarehouseLocation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingProductionOutput" ADD CONSTRAINT "ManufacturingProductionOutput_inventoryLedgerId_fkey" FOREIGN KEY ("inventoryLedgerId") REFERENCES "InventoryLedger"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingWastageRecovery" ADD CONSTRAINT "ManufacturingWastageRecovery_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingWastageRecovery" ADD CONSTRAINT "ManufacturingWastageRecovery_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ManufacturingWastageRecovery" ADD CONSTRAINT "ManufacturingWastageRecovery_manufacturingOrderId_fkey" FOREIGN KEY ("manufacturingOrderId") REFERENCES "ManufacturingOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

