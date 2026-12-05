-- AlterTable
ALTER TABLE "RepairOrder" ADD COLUMN "assignedKarigarId" TEXT,
ADD COLUMN "assignedAt" TIMESTAMP(3),
ADD COLUMN "qcPassedDate" TIMESTAMP(3),
ADD COLUMN "qcNotes" TEXT,
ADD COLUMN "materialsAdded" JSONB,
ADD COLUMN "materialsRemoved" JSONB,
ADD COLUMN "weightDifference" DOUBLE PRECISION;

-- CreateIndex
CREATE INDEX "RepairOrder_assignedKarigarId_idx" ON "RepairOrder"("assignedKarigarId");

-- AddForeignKey
ALTER TABLE "RepairOrder" ADD CONSTRAINT "RepairOrder_assignedKarigarId_fkey" FOREIGN KEY ("assignedKarigarId") REFERENCES "Karigar"("id") ON DELETE SET NULL ON UPDATE CASCADE;
