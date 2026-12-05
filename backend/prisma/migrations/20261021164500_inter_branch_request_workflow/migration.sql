-- AlterTable
ALTER TABLE "StockTransfer" ALTER COLUMN "sourceWarehouseId" DROP NOT NULL;
ALTER TABLE "StockTransfer" ALTER COLUMN "destWarehouseId" DROP NOT NULL;
ALTER TABLE "StockTransferItem" ADD COLUMN IF NOT EXISTS "requestedSku" TEXT;
ALTER TABLE "StockTransferItem" ADD COLUMN IF NOT EXISTS "requestedName" TEXT;

