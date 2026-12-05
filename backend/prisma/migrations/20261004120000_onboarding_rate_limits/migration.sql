-- Shared, database-backed rate limit counters for multi-instance API deployments.
-- The subsequent public API lockdown migration removes direct PostgREST access.
CREATE TABLE "OnboardingRateLimitWindow" (
  "scope" TEXT NOT NULL,
  "keyHash" TEXT NOT NULL,
  "windowStart" TIMESTAMP(3) NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "deleteAfter" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "OnboardingRateLimitWindow_pkey" PRIMARY KEY ("scope", "keyHash", "windowStart")
);

CREATE INDEX "OnboardingRateLimitWindow_deleteAfter_idx"
  ON "OnboardingRateLimitWindow"("deleteAfter");

ALTER TABLE "OnboardingRateLimitWindow" ENABLE ROW LEVEL SECURITY;

