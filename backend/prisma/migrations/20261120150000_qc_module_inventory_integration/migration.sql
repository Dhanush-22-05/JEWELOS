-- AlterTable Tag
ALTER TABLE "Tag" ADD COLUMN IF NOT EXISTS "hallmarkStatus" TEXT DEFAULT 'UNMARKED';

-- AlterTable QualityHallmarkLog
ALTER TABLE "QualityHallmarkLog" ADD COLUMN IF NOT EXISTS "inventoryItemId" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "QualityHallmarkLog_tagId_idx" ON "QualityHallmarkLog"("tagId");
CREATE INDEX IF NOT EXISTS "QualityHallmarkLog_inventoryItemId_idx" ON "QualityHallmarkLog"("inventoryItemId");
CREATE INDEX IF NOT EXISTS "Tag_hallmarkStatus_idx" ON "Tag"("hallmarkStatus");

-- Backfill QualityHallmarkLog tagId and inventoryItemId where tagNumber matches
UPDATE "QualityHallmarkLog" q
SET "tagId" = t.id,
    "inventoryItemId" = t."inventoryItemId"
FROM "Tag" t
WHERE q."tagNumber" = t."tagNumber"
  AND (q."tagId" IS NULL OR q."inventoryItemId" IS NULL);

-- Backfill Tag hallmarkStatus for existing tags with HUID
UPDATE "Tag" t
SET "hallmarkStatus" = 'HALLMARKED'
WHERE t.huid IS NOT NULL AND t.huid != '' AND (t."hallmarkStatus" IS NULL OR t."hallmarkStatus" = 'UNMARKED');

-- Sync Tag hallmarkStatus from QualityHallmarkLog
UPDATE "Tag" t
SET "hallmarkStatus" = q.status
FROM "QualityHallmarkLog" q
WHERE (t.id = q."tagId" OR t."tagNumber" = q."tagNumber")
  AND q.status IN ('PENDING', 'SUBMITTED', 'HALLMARKED', 'REJECTED');

-- Add ForeignKeys
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'QualityHallmarkLog_tagId_fkey'
    ) THEN
        ALTER TABLE "QualityHallmarkLog"
        ADD CONSTRAINT "QualityHallmarkLog_tagId_fkey"
        FOREIGN KEY ("tagId") REFERENCES "Tag"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'QualityHallmarkLog_inventoryItemId_fkey'
    ) THEN
        ALTER TABLE "QualityHallmarkLog"
        ADD CONSTRAINT "QualityHallmarkLog_inventoryItemId_fkey"
        FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;
