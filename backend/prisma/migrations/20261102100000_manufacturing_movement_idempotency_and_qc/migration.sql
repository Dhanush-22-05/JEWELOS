ALTER TABLE "ManufacturingMaterialTransaction"
ADD COLUMN "idempotencyKey" TEXT;

CREATE UNIQUE INDEX "ManufacturingMaterialTransaction_idempotencyKey_key"
ON "ManufacturingMaterialTransaction"("idempotencyKey");

ALTER TABLE "ManufacturingProductionOutput"
ADD COLUMN "qcStatus" TEXT NOT NULL DEFAULT 'APPROVED';

UPDATE "ManufacturingProductionOutput" AS output
SET "qcStatus" = CASE
  WHEN item."status" = 'IN_QC' THEN 'PENDING'
  WHEN item."status" = 'REJECTED' THEN 'REJECTED'
  ELSE 'APPROVED'
END
FROM "InventoryItem" AS item
WHERE output."inventoryItemId" = item."id";

ALTER TABLE "ManufacturingWastageRecovery"
ADD COLUMN "idempotencyKey" TEXT,
ADD COLUMN "productId" TEXT,
ADD COLUMN "warehouseId" TEXT,
ADD COLUMN "inventoryLedgerId" TEXT;

CREATE UNIQUE INDEX "ManufacturingWastageRecovery_idempotencyKey_key"
ON "ManufacturingWastageRecovery"("idempotencyKey");

CREATE INDEX "ManufacturingWastageRecovery_inventoryLedgerId_idx"
ON "ManufacturingWastageRecovery"("inventoryLedgerId");

ALTER TABLE "ManufacturingWastageRecovery"
ADD CONSTRAINT "ManufacturingWastageRecovery_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
ADD CONSTRAINT "ManufacturingWastageRecovery_warehouseId_fkey"
FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
ADD CONSTRAINT "ManufacturingWastageRecovery_inventoryLedgerId_fkey"
FOREIGN KEY ("inventoryLedgerId") REFERENCES "InventoryLedger"("id") ON DELETE SET NULL ON UPDATE CASCADE;
