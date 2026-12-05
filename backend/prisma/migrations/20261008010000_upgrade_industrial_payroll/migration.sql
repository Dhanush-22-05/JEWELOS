-- AlterTable
ALTER TABLE "PayrollRecord" ADD COLUMN     "absentDays" DECIMAL(5,2) NOT NULL DEFAULT 0,
ADD COLUMN     "approvedAt" TIMESTAMP(3),
ADD COLUMN     "approvedById" TEXT,
ADD COLUMN     "arrears" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "attendanceIncentive" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "bonus" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "calculationBreakdown" JSONB,
ADD COLUMN     "conveyance" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "earlyCheckoutCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "employerEsi" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "employerPf" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "exceptions" JSONB,
ADD COLUMN     "halfDays" DECIMAL(5,2) NOT NULL DEFAULT 0,
ADD COLUMN     "holidayDays" DECIMAL(5,2) NOT NULL DEFAULT 0,
ADD COLUMN     "hra" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "isLocked" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "lateCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "loanRecovery" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "lockedAt" TIMESTAMP(3),
ADD COLUMN     "lockedById" TEXT,
ADD COLUMN     "lopDeduction" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "otherAllowances" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "overtimeHours" DECIMAL(6,2) NOT NULL DEFAULT 0,
ADD COLUMN     "overtimeRate" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN     "paidLeaveDays" DECIMAL(5,2) NOT NULL DEFAULT 0,
ADD COLUMN     "paymentStatus" TEXT NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "payrollPeriodId" TEXT,
ADD COLUMN     "pieceWorkLabour" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "presentDays" DECIMAL(5,2) NOT NULL DEFAULT 0,
ADD COLUMN     "productionIncentive" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "ptDeduction" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "salesIncentive" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "specialAllowance" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "totalEmployerCost" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "unpaidLeaveDays" DECIMAL(5,2) NOT NULL DEFAULT 0,
ADD COLUMN     "weeklyOffDays" DECIMAL(5,2) NOT NULL DEFAULT 0,
ADD COLUMN     "workingDays" DECIMAL(5,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "ShiftMaster" ADD COLUMN     "breakDurationMinutes" INTEGER NOT NULL DEFAULT 60,
ADD COLUMN     "earlyCheckoutMinutes" INTEGER NOT NULL DEFAULT 15,
ADD COLUMN     "lateThresholdMinutes" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "overtimeEligible" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "overtimeRateMultiplier" DECIMAL(4,2) NOT NULL DEFAULT 1.5,
ADD COLUMN     "weeklyOffDays" TEXT NOT NULL DEFAULT 'SUNDAY',
ADD COLUMN     "workingHours" DECIMAL(4,2) NOT NULL DEFAULT 8.0;

-- CreateTable
CREATE TABLE "SalaryStructure" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "employeeId" TEXT NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "effectiveTo" DATE,
    "basicSalary" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "hra" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "conveyance" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "specialAllowance" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "otherAllowances" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "productionIncentive" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "salesIncentive" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "pieceWorkLabour" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "attendanceIncentive" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "otherEarnings" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "pfApplicable" BOOLEAN NOT NULL DEFAULT true,
    "esiApplicable" BOOLEAN NOT NULL DEFAULT true,
    "ptApplicable" BOOLEAN NOT NULL DEFAULT true,
    "tdsMonthly" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "overtimeApplicable" BOOLEAN NOT NULL DEFAULT true,
    "overtimeRateBasis" TEXT NOT NULL DEFAULT 'FIXED_HOURLY',
    "overtimeHourlyRate" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalaryStructure_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayrollConfig" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "pfEmployeePercent" DECIMAL(5,2) NOT NULL DEFAULT 12.0,
    "pfEmployerPercent" DECIMAL(5,2) NOT NULL DEFAULT 12.0,
    "pfWageLimit" DECIMAL(12,2) NOT NULL DEFAULT 15000,
    "esiEmployeePercent" DECIMAL(5,2) NOT NULL DEFAULT 0.75,
    "esiEmployerPercent" DECIMAL(5,2) NOT NULL DEFAULT 3.25,
    "esiWageLimit" DECIMAL(12,2) NOT NULL DEFAULT 21000,
    "ptSlabs" JSONB,
    "standardMonthlyDays" INTEGER NOT NULL DEFAULT 30,
    "daysCalculationBasis" TEXT NOT NULL DEFAULT 'CALENDAR_DAYS',
    "overtimeMultiplier" DECIMAL(4,2) NOT NULL DEFAULT 1.5,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PayrollConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayrollPeriod" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "month" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "periodName" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "totalWorkingDays" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "totalEmployees" INTEGER NOT NULL DEFAULT 0,
    "totalGrossPay" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "totalDeductions" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "totalNetSalary" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "totalEmployerCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "processedAt" TIMESTAMP(3),
    "processedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "approvedById" TEXT,
    "lockedAt" TIMESTAMP(3),
    "lockedById" TEXT,
    "paidAt" TIMESTAMP(3),
    "paidById" TEXT,
    "accountingPosted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PayrollPeriod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalaryPaymentRecord" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "payrollRecordId" TEXT NOT NULL,
    "payrollPeriodId" TEXT,
    "employeeId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "paymentDate" DATE NOT NULL,
    "paymentMode" TEXT NOT NULL,
    "bankAccountId" TEXT,
    "transactionRef" TEXT,
    "paymentStatus" TEXT NOT NULL DEFAULT 'PAID',
    "remarks" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalaryPaymentRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayrollAccountingEntry" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "payrollPeriodId" TEXT NOT NULL,
    "entryType" TEXT NOT NULL,
    "entryDate" DATE NOT NULL,
    "referenceNo" TEXT NOT NULL,
    "narration" TEXT NOT NULL,
    "debits" JSONB NOT NULL,
    "credits" JSONB NOT NULL,
    "totalAmount" DECIMAL(14,2) NOT NULL,
    "isPosted" BOOLEAN NOT NULL DEFAULT true,
    "postedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "postedById" TEXT,

    CONSTRAINT "PayrollAccountingEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayrollAuditLog" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "payrollPeriodId" TEXT,
    "payrollRecordId" TEXT,
    "action" TEXT NOT NULL,
    "performedById" TEXT,
    "details" JSONB,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PayrollAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SalaryStructure_companyId_status_idx" ON "SalaryStructure"("companyId", "status");

-- CreateIndex
CREATE INDEX "SalaryStructure_employeeId_status_idx" ON "SalaryStructure"("employeeId", "status");

-- CreateIndex
CREATE INDEX "SalaryStructure_employeeId_effectiveFrom_idx" ON "SalaryStructure"("employeeId", "effectiveFrom");

-- CreateIndex
CREATE UNIQUE INDEX "PayrollConfig_companyId_key" ON "PayrollConfig"("companyId");

-- CreateIndex
CREATE INDEX "PayrollPeriod_companyId_status_idx" ON "PayrollPeriod"("companyId", "status");

-- CreateIndex
CREATE INDEX "PayrollPeriod_companyId_year_month_idx" ON "PayrollPeriod"("companyId", "year", "month");

-- CreateIndex
CREATE UNIQUE INDEX "PayrollPeriod_companyId_year_month_key" ON "PayrollPeriod"("companyId", "year", "month");

-- CreateIndex
CREATE INDEX "SalaryPaymentRecord_companyId_paymentStatus_idx" ON "SalaryPaymentRecord"("companyId", "paymentStatus");

-- CreateIndex
CREATE INDEX "SalaryPaymentRecord_employeeId_paymentDate_idx" ON "SalaryPaymentRecord"("employeeId", "paymentDate");

-- CreateIndex
CREATE INDEX "SalaryPaymentRecord_payrollRecordId_idx" ON "SalaryPaymentRecord"("payrollRecordId");

-- CreateIndex
CREATE INDEX "PayrollAccountingEntry_companyId_entryDate_idx" ON "PayrollAccountingEntry"("companyId", "entryDate");

-- CreateIndex
CREATE UNIQUE INDEX "PayrollAccountingEntry_companyId_payrollPeriodId_entryType_key" ON "PayrollAccountingEntry"("companyId", "payrollPeriodId", "entryType");

-- CreateIndex
CREATE INDEX "PayrollAuditLog_companyId_timestamp_idx" ON "PayrollAuditLog"("companyId", "timestamp");

-- CreateIndex
CREATE INDEX "PayrollAuditLog_payrollPeriodId_idx" ON "PayrollAuditLog"("payrollPeriodId");

-- CreateIndex
CREATE INDEX "PayrollAuditLog_payrollRecordId_idx" ON "PayrollAuditLog"("payrollRecordId");

-- CreateIndex
CREATE INDEX "PayrollRecord_payrollPeriodId_idx" ON "PayrollRecord"("payrollPeriodId");

-- AddForeignKey
ALTER TABLE "PayrollRecord" ADD CONSTRAINT "PayrollRecord_payrollPeriodId_fkey" FOREIGN KEY ("payrollPeriodId") REFERENCES "PayrollPeriod"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryStructure" ADD CONSTRAINT "SalaryStructure_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryStructure" ADD CONSTRAINT "SalaryStructure_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryStructure" ADD CONSTRAINT "SalaryStructure_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollConfig" ADD CONSTRAINT "PayrollConfig_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollPeriod" ADD CONSTRAINT "PayrollPeriod_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollPeriod" ADD CONSTRAINT "PayrollPeriod_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryPaymentRecord" ADD CONSTRAINT "SalaryPaymentRecord_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryPaymentRecord" ADD CONSTRAINT "SalaryPaymentRecord_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryPaymentRecord" ADD CONSTRAINT "SalaryPaymentRecord_payrollRecordId_fkey" FOREIGN KEY ("payrollRecordId") REFERENCES "PayrollRecord"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryPaymentRecord" ADD CONSTRAINT "SalaryPaymentRecord_payrollPeriodId_fkey" FOREIGN KEY ("payrollPeriodId") REFERENCES "PayrollPeriod"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollAccountingEntry" ADD CONSTRAINT "PayrollAccountingEntry_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollAccountingEntry" ADD CONSTRAINT "PayrollAccountingEntry_payrollPeriodId_fkey" FOREIGN KEY ("payrollPeriodId") REFERENCES "PayrollPeriod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayrollAuditLog" ADD CONSTRAINT "PayrollAuditLog_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

