-- CreateTable: EmployeeOnboarding
CREATE TABLE "EmployeeOnboarding" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "departmentId" TEXT NOT NULL,
    "designationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "normalizedPhone" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "tokenExpiresAt" TIMESTAMP(3) NOT NULL,
    "invitationSentAt" TIMESTAMP(3),
    "emailDeliveryStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "whatsappDeliveryStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "status" TEXT NOT NULL DEFAULT 'ONBOARDING_INVITED',
    "verificationStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "emailVerifiedAt" TIMESTAMP(3),
    "phoneVerified" BOOLEAN NOT NULL DEFAULT false,
    "phoneVerifiedAt" TIMESTAMP(3),
    "passwordHash" TEXT,
    "bankDetails" JSONB,
    "submittedAt" TIMESTAMP(3),
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "rejectionReason" TEXT,
    "hiredAt" TIMESTAMP(3),
    "employeeId" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeOnboarding_pkey" PRIMARY KEY ("id")
);

-- CreateTable: OnboardingDocument
CREATE TABLE "OnboardingDocument" (
    "id" TEXT NOT NULL,
    "onboardingId" TEXT NOT NULL,
    "documentType" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "mimeType" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "rejectionReason" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "isLatest" BOOLEAN NOT NULL DEFAULT true,
    "verifiedAt" TIMESTAMP(3),
    "verifiedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OnboardingDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable: OnboardingOtp
CREATE TABLE "OnboardingOtp" (
    "id" TEXT NOT NULL,
    "onboardingId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "otpHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "resendAvailableAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OnboardingOtp_pkey" PRIMARY KEY ("id")
);

-- CreateTable: OnboardingAuditLog
CREATE TABLE "OnboardingAuditLog" (
    "id" TEXT NOT NULL,
    "onboardingId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "performedBy" TEXT,
    "performedByName" TEXT,
    "details" JSONB,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OnboardingAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeOnboarding_tokenHash_key" ON "EmployeeOnboarding"("tokenHash");
CREATE UNIQUE INDEX "EmployeeOnboarding_employeeId_key" ON "EmployeeOnboarding"("employeeId");
CREATE INDEX "EmployeeOnboarding_companyId_status_idx" ON "EmployeeOnboarding"("companyId", "status");
CREATE INDEX "EmployeeOnboarding_companyId_email_idx" ON "EmployeeOnboarding"("companyId", "email");
CREATE INDEX "EmployeeOnboarding_companyId_normalizedPhone_idx" ON "EmployeeOnboarding"("companyId", "normalizedPhone");
CREATE INDEX "EmployeeOnboarding_tokenExpiresAt_idx" ON "EmployeeOnboarding"("tokenExpiresAt");
CREATE INDEX "OnboardingDocument_onboardingId_documentType_idx" ON "OnboardingDocument"("onboardingId", "documentType");
CREATE INDEX "OnboardingDocument_onboardingId_isLatest_idx" ON "OnboardingDocument"("onboardingId", "isLatest");
CREATE INDEX "OnboardingOtp_onboardingId_type_idx" ON "OnboardingOtp"("onboardingId", "type");
CREATE INDEX "OnboardingOtp_target_expiresAt_idx" ON "OnboardingOtp"("target", "expiresAt");
CREATE INDEX "OnboardingAuditLog_onboardingId_createdAt_idx" ON "OnboardingAuditLog"("onboardingId", "createdAt");

-- AddForeignKey
ALTER TABLE "EmployeeOnboarding" ADD CONSTRAINT "EmployeeOnboarding_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EmployeeOnboarding" ADD CONSTRAINT "EmployeeOnboarding_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EmployeeOnboarding" ADD CONSTRAINT "EmployeeOnboarding_designationId_fkey" FOREIGN KEY ("designationId") REFERENCES "Designation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EmployeeOnboarding" ADD CONSTRAINT "EmployeeOnboarding_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "OnboardingDocument" ADD CONSTRAINT "OnboardingDocument_onboardingId_fkey" FOREIGN KEY ("onboardingId") REFERENCES "EmployeeOnboarding"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OnboardingOtp" ADD CONSTRAINT "OnboardingOtp_onboardingId_fkey" FOREIGN KEY ("onboardingId") REFERENCES "EmployeeOnboarding"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OnboardingAuditLog" ADD CONSTRAINT "OnboardingAuditLog_onboardingId_fkey" FOREIGN KEY ("onboardingId") REFERENCES "EmployeeOnboarding"("id") ON DELETE CASCADE ON UPDATE CASCADE;

