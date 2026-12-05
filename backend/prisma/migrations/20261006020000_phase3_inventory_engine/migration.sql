-- CreateTable
CREATE TABLE IF NOT EXISTS "Warehouse" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "address" TEXT,
    "city" TEXT,
    "state" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Warehouse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "WarehouseLocation" (
    "id" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "zone" TEXT,
    "rack" TEXT,
    "bin" TEXT NOT NULL,
    "barcode" TEXT,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WarehouseLocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "InventoryItem" (
    "id" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "barcode" TEXT,
    "itemCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "itemType" TEXT NOT NULL DEFAULT 'JEWELLERY',
    "productId" TEXT,
    "categoryId" TEXT,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "warehouseId" TEXT,
    "locationId" TEXT,
    "batchLot" TEXT,
    "serialNumber" TEXT,
    "purity" TEXT,
    "grossWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "netWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "fineWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "stoneWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "quantity" DECIMAL(12,4) NOT NULL DEFAULT 1,
    "unit" TEXT NOT NULL DEFAULT 'PIECE',
    "costPrice" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "sellingPrice" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'IN_STOCK',
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InventoryItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "InventoryLedger" (
    "id" TEXT NOT NULL,
    "movementNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "sourceWarehouseId" TEXT,
    "sourceLocationId" TEXT,
    "destWarehouseId" TEXT,
    "destLocationId" TEXT,
    "inventoryItemId" TEXT,
    "productId" TEXT,
    "quantity" DECIMAL(12,4) NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'PIECE',
    "grossWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "netWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "fineWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "movementType" TEXT NOT NULL,
    "referenceType" TEXT,
    "referenceId" TEXT,
    "batchLot" TEXT,
    "serialNumber" TEXT,
    "performedByUserId" TEXT,
    "reason" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryLedger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "StockBalance" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "warehouseId" TEXT NOT NULL,
    "locationId" TEXT,
    "productId" TEXT NOT NULL,
    "quantityOnHand" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "quantityReserved" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "quantityAvailable" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "totalGrossWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "totalNetWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "totalFineWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "lastMovementAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockBalance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "StockTransfer" (
    "id" TEXT NOT NULL,
    "transferNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "sourceBranchId" TEXT,
    "sourceWarehouseId" TEXT NOT NULL,
    "destBranchId" TEXT,
    "destWarehouseId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "requestedByUserId" TEXT NOT NULL,
    "approvedByUserId" TEXT,
    "transferredByUserId" TEXT,
    "receivedByUserId" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockTransfer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "StockTransferItem" (
    "id" TEXT NOT NULL,
    "stockTransferId" TEXT NOT NULL,
    "inventoryItemId" TEXT,
    "productId" TEXT,
    "quantity" DECIMAL(12,4) NOT NULL,
    "grossWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "netWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "fineWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockTransferItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "StockAdjustment" (
    "id" TEXT NOT NULL,
    "adjustmentNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "warehouseId" TEXT NOT NULL,
    "locationId" TEXT,
    "inventoryItemId" TEXT,
    "productId" TEXT,
    "adjustmentType" TEXT NOT NULL,
    "quantity" DECIMAL(12,4) NOT NULL,
    "grossWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "netWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "fineWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'APPROVED',
    "requestedByUserId" TEXT NOT NULL,
    "approvedByUserId" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "StockCountSession" (
    "id" TEXT NOT NULL,
    "sessionNumber" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "warehouseId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "startedByUserId" TEXT NOT NULL,
    "approvedByUserId" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockCountSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "StockCountItem" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "inventoryItemId" TEXT,
    "productId" TEXT,
    "locationId" TEXT,
    "expectedQuantity" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "expectedGrossWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "countedQuantity" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "countedGrossWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "varianceQuantity" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "varianceGrossWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockCountItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "LowStockThreshold" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "warehouseId" TEXT,
    "productId" TEXT NOT NULL,
    "minQuantity" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "maxQuantity" DECIMAL(12,4),
    "reorderQuantity" DECIMAL(12,4) NOT NULL DEFAULT 0,
    "minGrossWeight" DECIMAL(12,4),
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LowStockThreshold_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Warehouse_companyId_code_key" ON "Warehouse"("companyId", "code");
CREATE INDEX IF NOT EXISTS "Warehouse_companyId_branchId_status_idx" ON "Warehouse"("companyId", "branchId", "status");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "WarehouseLocation_warehouseId_bin_key" ON "WarehouseLocation"("warehouseId", "bin");
CREATE INDEX IF NOT EXISTS "WarehouseLocation_warehouseId_zone_rack_idx" ON "WarehouseLocation"("warehouseId", "zone", "rack");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "InventoryItem_sku_key" ON "InventoryItem"("sku");
CREATE UNIQUE INDEX IF NOT EXISTS "InventoryItem_barcode_key" ON "InventoryItem"("barcode");
CREATE INDEX IF NOT EXISTS "InventoryItem_companyId_branchId_status_idx" ON "InventoryItem"("companyId", "branchId", "status");
CREATE INDEX IF NOT EXISTS "InventoryItem_warehouseId_locationId_idx" ON "InventoryItem"("warehouseId", "locationId");
CREATE INDEX IF NOT EXISTS "InventoryItem_productId_status_idx" ON "InventoryItem"("productId", "status");
CREATE INDEX IF NOT EXISTS "InventoryItem_itemType_status_idx" ON "InventoryItem"("itemType", "status");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "InventoryLedger_movementNumber_key" ON "InventoryLedger"("movementNumber");
CREATE INDEX IF NOT EXISTS "InventoryLedger_companyId_branchId_movementType_idx" ON "InventoryLedger"("companyId", "branchId", "movementType");
CREATE INDEX IF NOT EXISTS "InventoryLedger_inventoryItemId_createdAt_idx" ON "InventoryLedger"("inventoryItemId", "createdAt");
CREATE INDEX IF NOT EXISTS "InventoryLedger_referenceType_referenceId_idx" ON "InventoryLedger"("referenceType", "referenceId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "StockBalance_warehouseId_locationId_productId_key" ON "StockBalance"("warehouseId", "locationId", "productId");
CREATE INDEX IF NOT EXISTS "StockBalance_companyId_branchId_productId_idx" ON "StockBalance"("companyId", "branchId", "productId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "StockTransfer_transferNumber_key" ON "StockTransfer"("transferNumber");
CREATE INDEX IF NOT EXISTS "StockTransfer_companyId_status_idx" ON "StockTransfer"("companyId", "status");
CREATE INDEX IF NOT EXISTS "StockTransfer_sourceWarehouseId_destWarehouseId_idx" ON "StockTransfer"("sourceWarehouseId", "destWarehouseId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "StockTransferItem_stockTransferId_status_idx" ON "StockTransferItem"("stockTransferId", "status");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "StockAdjustment_adjustmentNumber_key" ON "StockAdjustment"("adjustmentNumber");
CREATE INDEX IF NOT EXISTS "StockAdjustment_companyId_branchId_status_idx" ON "StockAdjustment"("companyId", "branchId", "status");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "StockCountSession_sessionNumber_key" ON "StockCountSession"("sessionNumber");
CREATE INDEX IF NOT EXISTS "StockCountSession_companyId_status_idx" ON "StockCountSession"("companyId", "status");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "StockCountItem_sessionId_status_idx" ON "StockCountItem"("sessionId", "status");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "LowStockThreshold_companyId_warehouseId_productId_key" ON "LowStockThreshold"("companyId", "warehouseId", "productId");
CREATE INDEX IF NOT EXISTS "LowStockThreshold_companyId_status_idx" ON "LowStockThreshold"("companyId", "status");

-- AddForeignKey
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Warehouse_companyId_fkey') THEN
    ALTER TABLE "Warehouse" ADD CONSTRAINT "Warehouse_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Warehouse_branchId_companyId_fkey') THEN
    ALTER TABLE "Warehouse" ADD CONSTRAINT "Warehouse_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'WarehouseLocation_warehouseId_fkey') THEN
    ALTER TABLE "WarehouseLocation" ADD CONSTRAINT "WarehouseLocation_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'InventoryItem_companyId_fkey') THEN
    ALTER TABLE "InventoryItem" ADD CONSTRAINT "InventoryItem_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'InventoryItem_branchId_companyId_fkey') THEN
    ALTER TABLE "InventoryItem" ADD CONSTRAINT "InventoryItem_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'InventoryItem_warehouseId_fkey') THEN
    ALTER TABLE "InventoryItem" ADD CONSTRAINT "InventoryItem_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'InventoryItem_locationId_fkey') THEN
    ALTER TABLE "InventoryItem" ADD CONSTRAINT "InventoryItem_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "WarehouseLocation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'InventoryItem_productId_fkey') THEN
    ALTER TABLE "InventoryItem" ADD CONSTRAINT "InventoryItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'InventoryItem_categoryId_fkey') THEN
    ALTER TABLE "InventoryItem" ADD CONSTRAINT "InventoryItem_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "ProductCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'InventoryLedger_companyId_fkey') THEN
    ALTER TABLE "InventoryLedger" ADD CONSTRAINT "InventoryLedger_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'InventoryLedger_branchId_companyId_fkey') THEN
    ALTER TABLE "InventoryLedger" ADD CONSTRAINT "InventoryLedger_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'InventoryLedger_inventoryItemId_fkey') THEN
    ALTER TABLE "InventoryLedger" ADD CONSTRAINT "InventoryLedger_inventoryItemId_fkey" FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'InventoryLedger_productId_fkey') THEN
    ALTER TABLE "InventoryLedger" ADD CONSTRAINT "InventoryLedger_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockBalance_companyId_fkey') THEN
    ALTER TABLE "StockBalance" ADD CONSTRAINT "StockBalance_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockBalance_branchId_companyId_fkey') THEN
    ALTER TABLE "StockBalance" ADD CONSTRAINT "StockBalance_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockBalance_warehouseId_fkey') THEN
    ALTER TABLE "StockBalance" ADD CONSTRAINT "StockBalance_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockBalance_locationId_fkey') THEN
    ALTER TABLE "StockBalance" ADD CONSTRAINT "StockBalance_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "WarehouseLocation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockBalance_productId_fkey') THEN
    ALTER TABLE "StockBalance" ADD CONSTRAINT "StockBalance_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockTransfer_companyId_fkey') THEN
    ALTER TABLE "StockTransfer" ADD CONSTRAINT "StockTransfer_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockTransfer_sourceWarehouseId_fkey') THEN
    ALTER TABLE "StockTransfer" ADD CONSTRAINT "StockTransfer_sourceWarehouseId_fkey" FOREIGN KEY ("sourceWarehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockTransfer_destWarehouseId_fkey') THEN
    ALTER TABLE "StockTransfer" ADD CONSTRAINT "StockTransfer_destWarehouseId_fkey" FOREIGN KEY ("destWarehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockTransferItem_stockTransferId_fkey') THEN
    ALTER TABLE "StockTransferItem" ADD CONSTRAINT "StockTransferItem_stockTransferId_fkey" FOREIGN KEY ("stockTransferId") REFERENCES "StockTransfer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockTransferItem_inventoryItemId_fkey') THEN
    ALTER TABLE "StockTransferItem" ADD CONSTRAINT "StockTransferItem_inventoryItemId_fkey" FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockTransferItem_productId_fkey') THEN
    ALTER TABLE "StockTransferItem" ADD CONSTRAINT "StockTransferItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockAdjustment_companyId_fkey') THEN
    ALTER TABLE "StockAdjustment" ADD CONSTRAINT "StockAdjustment_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockAdjustment_branchId_companyId_fkey') THEN
    ALTER TABLE "StockAdjustment" ADD CONSTRAINT "StockAdjustment_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockAdjustment_warehouseId_fkey') THEN
    ALTER TABLE "StockAdjustment" ADD CONSTRAINT "StockAdjustment_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockAdjustment_inventoryItemId_fkey') THEN
    ALTER TABLE "StockAdjustment" ADD CONSTRAINT "StockAdjustment_inventoryItemId_fkey" FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockAdjustment_productId_fkey') THEN
    ALTER TABLE "StockAdjustment" ADD CONSTRAINT "StockAdjustment_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockCountSession_companyId_fkey') THEN
    ALTER TABLE "StockCountSession" ADD CONSTRAINT "StockCountSession_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockCountSession_warehouseId_fkey') THEN
    ALTER TABLE "StockCountSession" ADD CONSTRAINT "StockCountSession_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockCountItem_sessionId_fkey') THEN
    ALTER TABLE "StockCountItem" ADD CONSTRAINT "StockCountItem_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "StockCountSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockCountItem_inventoryItemId_fkey') THEN
    ALTER TABLE "StockCountItem" ADD CONSTRAINT "StockCountItem_inventoryItemId_fkey" FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockCountItem_productId_fkey') THEN
    ALTER TABLE "StockCountItem" ADD CONSTRAINT "StockCountItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'StockCountItem_locationId_fkey') THEN
    ALTER TABLE "StockCountItem" ADD CONSTRAINT "StockCountItem_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "WarehouseLocation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LowStockThreshold_companyId_fkey') THEN
    ALTER TABLE "LowStockThreshold" ADD CONSTRAINT "LowStockThreshold_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LowStockThreshold_warehouseId_fkey') THEN
    ALTER TABLE "LowStockThreshold" ADD CONSTRAINT "LowStockThreshold_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LowStockThreshold_productId_fkey') THEN
    ALTER TABLE "LowStockThreshold" ADD CONSTRAINT "LowStockThreshold_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- Seed Phase 3 Inventory Permissions
INSERT INTO "Permission" ("code", "description")
VALUES
    ('INVENTORY_VIEW', 'View inventory items, stock ledger movements, stock balances, and low-stock alerts.'),
    ('INVENTORY_CREATE', 'Create and receive new stock items and purchase receipts.'),
    ('INVENTORY_UPDATE', 'Update inventory item metadata and location mappings.'),
    ('INVENTORY_ADJUST', 'Request and perform stock adjustments and count verifications.'),
    ('INVENTORY_TRANSFER', 'Request, approve, and execute warehouse stock transfers.'),
    ('INVENTORY_APPROVE', 'Approve stock adjustments, transfer orders, and stock count sessions.'),
    ('INVENTORY_EXPORT', 'Export inventory lists, stock balances, and movement ledger records.'),
    ('INVENTORY_PRINT', 'Print barcode labels, stock transfer notes, and count sheets.')
ON CONFLICT ("code") DO NOTHING;

-- Grant to OWNER and ADMIN
INSERT INTO "RolePermission" ("roleId", "permissionCode")
SELECT r."id", p."code"
FROM "Role" r
CROSS JOIN "Permission" p
WHERE r."code" IN ('OWNER', 'ADMIN')
  AND p."code" IN (
    'INVENTORY_VIEW', 'INVENTORY_CREATE', 'INVENTORY_UPDATE',
    'INVENTORY_ADJUST', 'INVENTORY_TRANSFER', 'INVENTORY_APPROVE',
    'INVENTORY_EXPORT', 'INVENTORY_PRINT'
  )
ON CONFLICT ("roleId", "permissionCode") DO NOTHING;
