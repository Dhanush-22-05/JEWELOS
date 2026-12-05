CREATE TABLE "OnboardingInvite" (
  "id" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "branchId" TEXT NOT NULL,
  "authorizedRoleCode" TEXT NOT NULL,
  "createdBy" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OnboardingInvite_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "OnboardingApplication" (
  "id" TEXT NOT NULL,
  "inviteId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "branchId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "address" TEXT,
  "emergencyContactName" TEXT,
  "emergencyContactPhone" TEXT,
  "employmentDetails" JSONB NOT NULL,
  "applicantEmailHash" TEXT NOT NULL,
  "requestedRole" TEXT NOT NULL,
  "consentAt" TIMESTAMP(3),
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "verificationStatus" TEXT NOT NULL DEFAULT 'PENDING_MANUAL_VERIFICATION',
  "documentReviewStatus" TEXT NOT NULL DEFAULT 'NOT_COLLECTED',
  "reviewedBy" TEXT,
  "reviewReason" TEXT,
  "correctionTokenHash" TEXT,
  "correctionExpiresAt" TIMESTAMP(3),
  "provisioningUserId" TEXT,
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedAt" TIMESTAMP(3),
  "deleteAfter" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "OnboardingApplication_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "OnboardingInvite_tokenHash_key" ON "OnboardingInvite"("tokenHash");
CREATE UNIQUE INDEX "OnboardingApplication_correctionTokenHash_key" ON "OnboardingApplication"("correctionTokenHash");
CREATE UNIQUE INDEX "OnboardingApplication_provisioningUserId_key" ON "OnboardingApplication"("provisioningUserId");
CREATE INDEX "OnboardingInvite_companyId_createdAt_idx" ON "OnboardingInvite"("companyId", "createdAt");
CREATE INDEX "OnboardingInvite_expiresAt_idx" ON "OnboardingInvite"("expiresAt");
CREATE UNIQUE INDEX "OnboardingApplication_companyId_applicantEmailHash_key" ON "OnboardingApplication"("companyId", "applicantEmailHash");
CREATE INDEX "OnboardingApplication_companyId_branchId_status_submittedAt_idx" ON "OnboardingApplication"("companyId", "branchId", "status", "submittedAt");
CREATE INDEX "OnboardingApplication_deleteAfter_idx" ON "OnboardingApplication"("deleteAfter");
ALTER TABLE "OnboardingInvite" ADD CONSTRAINT "OnboardingInvite_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OnboardingInvite" ADD CONSTRAINT "OnboardingInvite_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OnboardingInvite" ADD CONSTRAINT "OnboardingInvite_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OnboardingInvite" ADD CONSTRAINT "OnboardingInvite_companyId_authorizedRoleCode_fkey" FOREIGN KEY ("companyId", "authorizedRoleCode") REFERENCES "Role"("companyId", "code") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OnboardingApplication" ADD CONSTRAINT "OnboardingApplication_inviteId_fkey" FOREIGN KEY ("inviteId") REFERENCES "OnboardingInvite"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OnboardingApplication" ADD CONSTRAINT "OnboardingApplication_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OnboardingApplication" ADD CONSTRAINT "OnboardingApplication_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OnboardingApplication" ADD CONSTRAINT "OnboardingApplication_reviewedBy_fkey" FOREIGN KEY ("reviewedBy") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OnboardingInvite" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OnboardingApplication" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "User" ADD COLUMN "mustSetPassword" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "activationTokenHash" TEXT;
ALTER TABLE "User" ADD COLUMN "activationExpiresAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "authUserId" TEXT;
ALTER TABLE "User" ALTER COLUMN "password" DROP NOT NULL;
CREATE UNIQUE INDEX "User_activationTokenHash_key" ON "User"("activationTokenHash");
CREATE UNIQUE INDEX "User_authUserId_key" ON "User"("authUserId");
ALTER TABLE "SecurityAuditEvent" ALTER COLUMN "userId" DROP NOT NULL;
ALTER TABLE "SecurityAuditEvent" ADD COLUMN "targetType" TEXT;
ALTER TABLE "SecurityAuditEvent" ADD COLUMN "targetId" TEXT;
ALTER TABLE "SecurityAuditEvent" ADD COLUMN "details" JSONB;

-- Add only the hiring roles required by the four invite-bound forms. Existing roles and users are untouched.
INSERT INTO "Role" ("id", "companyId", "code", "name", "description", "createdAt", "updatedAt")
SELECT 'role_' || md5(company."id" || ':' || roles."code"), company."id", roles."code", roles."name", roles."description", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "Company" AS company
CROSS JOIN (VALUES
  ('EMPLOYEE', 'Employee', 'Branch-scoped employee access.'),
  ('WATCHMAN', 'Watchman', 'Branch-scoped watchman access.'),
  ('MANAGER', 'Manager', 'Branch-scoped manager access.'),
  ('ADMIN', 'Administrator', 'Company-scoped administrator access.')
) AS roles("code", "name", "description")
ON CONFLICT ("companyId", "code") DO NOTHING;

-- Keep the seed grants read-only; add only permission codes already configured for this installation.
INSERT INTO "RolePermission" ("roleId", "permissionCode")
SELECT role."id", permission."code"
FROM "Role" AS role
JOIN "Permission" AS permission ON permission."code" = 'tags:read'
WHERE role."code" IN ('EMPLOYEE', 'MANAGER', 'ADMIN')
ON CONFLICT ("roleId", "permissionCode") DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionCode")
SELECT role."id", permission."code"
FROM "Role" AS role
JOIN "Permission" AS permission ON permission."code" = 'customers:read'
WHERE role."code" IN ('MANAGER', 'ADMIN')
ON CONFLICT ("roleId", "permissionCode") DO NOTHING;

