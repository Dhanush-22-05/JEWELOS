-- AlterTable
ALTER TABLE "LeaveBalance" ADD COLUMN IF NOT EXISTS "accruedDays" DECIMAL(4,1) NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "openingDays" DECIMAL(4,1) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "LeaveRequest" ADD COLUMN IF NOT EXISTS "calendarDays" DECIMAL(4,1),
ADD COLUMN IF NOT EXISTS "halfDayPeriod" TEXT,
ADD COLUMN IF NOT EXISTS "holidayDays" DECIMAL(4,1),
ADD COLUMN IF NOT EXISTS "isHalfDay" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "weeklyOffDays" DECIMAL(4,1),
ADD COLUMN IF NOT EXISTS "workingDays" DECIMAL(4,1);

-- CreateTable
CREATE TABLE IF NOT EXISTS "HolidayCalendar" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "name" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "description" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HolidayCalendar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "Holiday" (
    "id" TEXT NOT NULL,
    "holidayCalendarId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'PUBLIC',
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Holiday_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "LeaveTypeConfig" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "daysPerYear" DECIMAL(4,1) NOT NULL DEFAULT 0,
    "isPaid" BOOLEAN NOT NULL DEFAULT true,
    "requiresApproval" BOOLEAN NOT NULL DEFAULT true,
    "carryForwardLimit" DECIMAL(4,1) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeaveTypeConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "LeaveAuditLog" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "leaveRequestId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "performedById" TEXT,
    "performedByName" TEXT,
    "previousStatus" TEXT,
    "newStatus" TEXT,
    "remarks" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeaveAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "HolidayCalendar_companyId_year_idx" ON "HolidayCalendar"("companyId", "year");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "HolidayCalendar_companyId_branchId_idx" ON "HolidayCalendar"("companyId", "branchId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "HolidayCalendar_companyId_branchId_year_name_key" ON "HolidayCalendar"("companyId", "branchId", "year", "name");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Holiday_holidayCalendarId_date_idx" ON "Holiday"("holidayCalendarId", "date");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Holiday_holidayCalendarId_date_key" ON "Holiday"("holidayCalendarId", "date");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "LeaveTypeConfig_companyId_status_idx" ON "LeaveTypeConfig"("companyId", "status");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "LeaveTypeConfig_companyId_code_key" ON "LeaveTypeConfig"("companyId", "code");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "LeaveAuditLog_companyId_leaveRequestId_idx" ON "LeaveAuditLog"("companyId", "leaveRequestId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "LeaveAuditLog_leaveRequestId_createdAt_idx" ON "LeaveAuditLog"("leaveRequestId", "createdAt");

-- AddForeignKey
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'HolidayCalendar_companyId_fkey') THEN
        ALTER TABLE "HolidayCalendar" ADD CONSTRAINT "HolidayCalendar_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'HolidayCalendar_branchId_companyId_fkey') THEN
        ALTER TABLE "HolidayCalendar" ADD CONSTRAINT "HolidayCalendar_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Holiday_holidayCalendarId_fkey') THEN
        ALTER TABLE "Holiday" ADD CONSTRAINT "Holiday_holidayCalendarId_fkey" FOREIGN KEY ("holidayCalendarId") REFERENCES "HolidayCalendar"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LeaveTypeConfig_companyId_fkey') THEN
        ALTER TABLE "LeaveTypeConfig" ADD CONSTRAINT "LeaveTypeConfig_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LeaveAuditLog_companyId_fkey') THEN
        ALTER TABLE "LeaveAuditLog" ADD CONSTRAINT "LeaveAuditLog_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LeaveAuditLog_leaveRequestId_fkey') THEN
        ALTER TABLE "LeaveAuditLog" ADD CONSTRAINT "LeaveAuditLog_leaveRequestId_fkey" FOREIGN KEY ("leaveRequestId") REFERENCES "LeaveRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

