ALTER TABLE "ManufacturingProductionOutput"
ADD COLUMN "idempotencyKey" TEXT;

CREATE UNIQUE INDEX "ManufacturingProductionOutput_idempotencyKey_key"
ON "ManufacturingProductionOutput"("idempotencyKey");
