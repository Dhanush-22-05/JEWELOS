-- AlterTable
ALTER TABLE "OnboardingInvite" ADD COLUMN IF NOT EXISTS "candidateName" TEXT;
ALTER TABLE "OnboardingInvite" ADD COLUMN IF NOT EXISTS "candidateEmail" TEXT;
ALTER TABLE "OnboardingInvite" ADD COLUMN IF NOT EXISTS "deliveryStatus" TEXT NOT NULL DEFAULT 'PENDING';
ALTER TABLE "OnboardingInvite" ADD COLUMN IF NOT EXISTS "deliveryError" TEXT;
ALTER TABLE "OnboardingInvite" ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'PENDING';

-- AlterTable
ALTER TABLE "OnboardingApplication" ADD COLUMN IF NOT EXISTS "passwordHash" TEXT;
