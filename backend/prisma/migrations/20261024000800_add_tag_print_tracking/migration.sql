-- AlterTable
ALTER TABLE "Tag" ADD COLUMN IF NOT EXISTS "isPrinted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "lastPrintedBy" TEXT,
ADD COLUMN IF NOT EXISTS "printCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "printedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Tag_companyId_isPrinted_idx" ON "Tag"("companyId", "isPrinted");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Tag_companyId_status_idx" ON "Tag"("companyId", "status");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Tag_companyId_createdAt_idx" ON "Tag"("companyId", "createdAt");

