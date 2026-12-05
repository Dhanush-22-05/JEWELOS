ALTER TABLE "KarigarMaterialMovement"
  ADD COLUMN "recoverableScrapFineWeight" DECIMAL(12,4) NOT NULL DEFAULT 0;

ALTER TABLE "ArtisanWastageLimit"
  ADD COLUMN "effectiveDate" DATE NOT NULL DEFAULT CURRENT_DATE,
  ADD COLUMN "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN "remarks" TEXT;

UPDATE "ArtisanWastageLimit"
SET "status" = CASE WHEN "isActive" THEN 'ACTIVE' ELSE 'INACTIVE' END;

ALTER TABLE "ArtisanWastageRecord"
  ADD COLUMN "issueFineWeight" DECIMAL(12,4),
  ADD COLUMN "returnedFineWeight" DECIMAL(12,4),
  ADD COLUMN "recoverableScrapFineWeight" DECIMAL(12,4),
  ADD COLUMN "actualLossFineWeight" DECIMAL(12,4),
  ADD COLUMN "allowableLossFineWeight" DECIMAL(12,4),
  ADD COLUMN "excessLossFineWeight" DECIMAL(12,4),
  ADD COLUMN "recoveredFineWeight" DECIMAL(12,4) NOT NULL DEFAULT 0,
  ADD COLUMN "recoveryIdempotencyKey" TEXT,
  ADD COLUMN "recoveryReason" TEXT,
  ADD COLUMN "recoveredAt" TIMESTAMP(3),
  ADD COLUMN "recoveredByUserId" TEXT;

CREATE UNIQUE INDEX "ArtisanWastageRecord_recoveryIdempotencyKey_key"
  ON "ArtisanWastageRecord"("recoveryIdempotencyKey");
