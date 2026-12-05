ALTER TABLE "ExpenseClaim"
  ADD COLUMN "attendanceRecordId" TEXT,
  ADD COLUMN "paymentMethod" TEXT;

ALTER TABLE "ExpenseClaimHistory"
  ADD COLUMN "paymentMethod" TEXT;

CREATE INDEX "ExpenseClaim_companyId_branchId_createdAt_idx"
  ON "ExpenseClaim"("companyId", "branchId", "createdAt");

CREATE INDEX "ExpenseClaim_companyId_category_createdAt_idx"
  ON "ExpenseClaim"("companyId", "category", "createdAt");

CREATE INDEX "ExpenseClaim_attendanceRecordId_idx"
  ON "ExpenseClaim"("attendanceRecordId");

ALTER TABLE "ExpenseClaim"
  ADD CONSTRAINT "ExpenseClaim_attendanceRecordId_fkey"
  FOREIGN KEY ("attendanceRecordId") REFERENCES "AttendanceRecord"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
