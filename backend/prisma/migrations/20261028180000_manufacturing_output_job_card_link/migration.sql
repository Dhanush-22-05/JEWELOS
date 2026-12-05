ALTER TABLE "ManufacturingProductionOutput"
ADD COLUMN "jobCardId" TEXT;

CREATE INDEX "ManufacturingProductionOutput_jobCardId_idx"
ON "ManufacturingProductionOutput"("jobCardId");

ALTER TABLE "ManufacturingProductionOutput"
ADD CONSTRAINT "ManufacturingProductionOutput_jobCardId_fkey"
FOREIGN KEY ("jobCardId") REFERENCES "JobCard"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
