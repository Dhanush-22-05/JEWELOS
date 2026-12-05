ALTER TABLE "TrainingProgram" ADD COLUMN "branchId" TEXT;

CREATE INDEX "TrainingProgram_companyId_branchId_status_idx"
  ON "TrainingProgram"("companyId", "branchId", "status");

ALTER TABLE "TrainingProgram"
  ADD CONSTRAINT "TrainingProgram_branchId_companyId_fkey"
  FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "TrainingAttendance" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "participantId" TEXT NOT NULL,
  "attendanceDate" DATE NOT NULL,
  "checkIn" TIMESTAMP(3),
  "checkOut" TIMESTAMP(3),
  "status" TEXT NOT NULL,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TrainingAttendance_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TrainingAttendance_participantId_attendanceDate_key"
  ON "TrainingAttendance"("participantId", "attendanceDate");
CREATE INDEX "TrainingAttendance_companyId_attendanceDate_idx"
  ON "TrainingAttendance"("companyId", "attendanceDate");
ALTER TABLE "TrainingAttendance"
  ADD CONSTRAINT "TrainingAttendance_companyId_fkey"
  FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TrainingAttendance"
  ADD CONSTRAINT "TrainingAttendance_participantId_fkey"
  FOREIGN KEY ("participantId") REFERENCES "TrainingParticipant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "TrainingAssessment" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "participantId" TEXT NOT NULL,
  "marks" DECIMAL(5,2),
  "result" TEXT,
  "trainerFeedback" TEXT,
  "completedAt" DATE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TrainingAssessment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TrainingAssessment_participantId_key" ON "TrainingAssessment"("participantId");
CREATE INDEX "TrainingAssessment_companyId_result_idx" ON "TrainingAssessment"("companyId", "result");
ALTER TABLE "TrainingAssessment"
  ADD CONSTRAINT "TrainingAssessment_companyId_fkey"
  FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TrainingAssessment"
  ADD CONSTRAINT "TrainingAssessment_participantId_fkey"
  FOREIGN KEY ("participantId") REFERENCES "TrainingParticipant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "TrainingCertificate" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "participantId" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "filePath" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "issueDate" DATE NOT NULL,
  "expiryDate" DATE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TrainingCertificate_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "TrainingCertificate_companyId_expiryDate_idx"
  ON "TrainingCertificate"("companyId", "expiryDate");
CREATE INDEX "TrainingCertificate_participantId_idx" ON "TrainingCertificate"("participantId");
ALTER TABLE "TrainingCertificate"
  ADD CONSTRAINT "TrainingCertificate_companyId_fkey"
  FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TrainingCertificate"
  ADD CONSTRAINT "TrainingCertificate_participantId_fkey"
  FOREIGN KEY ("participantId") REFERENCES "TrainingParticipant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
