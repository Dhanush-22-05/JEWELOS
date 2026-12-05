import { prisma } from '../lib/prisma'

async function main() {
  console.log('1. AlterTable Tag...')
  await prisma.$executeRawUnsafe(`ALTER TABLE "Tag" ADD COLUMN IF NOT EXISTS "hallmarkStatus" TEXT DEFAULT 'UNMARKED';`)

  console.log('2. AlterTable QualityHallmarkLog...')
  await prisma.$executeRawUnsafe(`ALTER TABLE "QualityHallmarkLog" ADD COLUMN IF NOT EXISTS "inventoryItemId" TEXT;`)

  console.log('3. Create Indexes...')
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "QualityHallmarkLog_tagId_idx" ON "QualityHallmarkLog"("tagId");`)
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "QualityHallmarkLog_inventoryItemId_idx" ON "QualityHallmarkLog"("inventoryItemId");`)
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "Tag_hallmarkStatus_idx" ON "Tag"("hallmarkStatus");`)

  console.log('4. Backfill QualityHallmarkLog tagId and inventoryItemId...')
  await prisma.$executeRawUnsafe(`
    UPDATE "QualityHallmarkLog" q
    SET "tagId" = t.id,
        "inventoryItemId" = t."inventoryItemId"
    FROM "Tag" t
    WHERE q."tagNumber" = t."tagNumber"
      AND (q."tagId" IS NULL OR q."inventoryItemId" IS NULL);
  `)

  console.log('5. Backfill Tag hallmarkStatus for tags with HUID...')
  await prisma.$executeRawUnsafe(`
    UPDATE "Tag" t
    SET "hallmarkStatus" = 'HALLMARKED'
    WHERE t.huid IS NOT NULL AND t.huid != '' AND (t."hallmarkStatus" IS NULL OR t."hallmarkStatus" = 'UNMARKED');
  `)

  console.log('6. Sync Tag hallmarkStatus from QualityHallmarkLog...')
  await prisma.$executeRawUnsafe(`
    UPDATE "Tag" t
    SET "hallmarkStatus" = q.status
    FROM "QualityHallmarkLog" q
    WHERE (t.id = q."tagId" OR t."tagNumber" = q."tagNumber")
      AND q.status IN ('PENDING', 'SUBMITTED', 'HALLMARKED', 'REJECTED');
  `)

  console.log('7. Add ForeignKeys...')
  await prisma.$executeRawUnsafe(`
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
  `)

  console.log('Migration completed successfully!')
}

main()
  .catch((e) => {
    console.error('Migration failed:', e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
