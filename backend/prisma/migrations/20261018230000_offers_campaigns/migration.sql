CREATE TABLE "OfferCampaign" (
    "id" TEXT NOT NULL,
    "publicToken" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "imageUrl" TEXT,
    "offerType" TEXT NOT NULL,
    "discountValue" DOUBLE PRECISION,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "applicableItems" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "minimumPurchase" DOUBLE PRECISION,
    "terms" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "scheduledAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OfferCampaign_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PromotionalConsent" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "branchId" TEXT,
    "customerId" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "recordedBy" TEXT,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawnAt" TIMESTAMP(3),
    CONSTRAINT "PromotionalConsent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CampaignRecipient" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "providerId" TEXT,
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "lastAttemptAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "clickedAt" TIMESTAMP(3),
    "failureReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CampaignRecipient_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CampaignAuditEvent" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "performedById" TEXT,
    "action" TEXT NOT NULL,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CampaignAuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CampaignDeliveryAttempt" (
    "id" TEXT NOT NULL,
    "recipientId" TEXT NOT NULL,
    "attemptNumber" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "providerId" TEXT,
    "error" TEXT,
    "attemptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    CONSTRAINT "CampaignDeliveryAttempt_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CampaignProviderThrottle" (
    "channel" TEXT NOT NULL,
    "nextSendAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CampaignProviderThrottle_pkey" PRIMARY KEY ("channel")
);

CREATE UNIQUE INDEX "PromotionalConsent_companyId_customerId_channel_key" ON "PromotionalConsent"("companyId", "customerId", "channel");
CREATE UNIQUE INDEX "OfferCampaign_publicToken_key" ON "OfferCampaign"("publicToken");
CREATE INDEX "PromotionalConsent_companyId_branchId_channel_status_idx" ON "PromotionalConsent"("companyId", "branchId", "channel", "status");
CREATE UNIQUE INDEX "CampaignRecipient_campaignId_customerId_channel_key" ON "CampaignRecipient"("campaignId", "customerId", "channel");
CREATE INDEX "OfferCampaign_companyId_branchId_status_startsAt_idx" ON "OfferCampaign"("companyId", "branchId", "status", "startsAt");
CREATE INDEX "OfferCampaign_companyId_createdAt_idx" ON "OfferCampaign"("companyId", "createdAt");
CREATE INDEX "CampaignRecipient_campaignId_channel_status_idx" ON "CampaignRecipient"("campaignId", "channel", "status");
CREATE INDEX "CampaignRecipient_status_createdAt_idx" ON "CampaignRecipient"("status", "createdAt");
CREATE INDEX "CampaignRecipient_providerId_idx" ON "CampaignRecipient"("providerId");
CREATE INDEX "CampaignAuditEvent_campaignId_createdAt_idx" ON "CampaignAuditEvent"("campaignId", "createdAt");
CREATE UNIQUE INDEX "CampaignDeliveryAttempt_recipientId_attemptNumber_key" ON "CampaignDeliveryAttempt"("recipientId", "attemptNumber");
CREATE INDEX "CampaignDeliveryAttempt_recipientId_attemptedAt_idx" ON "CampaignDeliveryAttempt"("recipientId", "attemptedAt");
INSERT INTO "CampaignProviderThrottle" ("channel") VALUES ('WHATSAPP'), ('SMS'), ('EMAIL');

ALTER TABLE "OfferCampaign" ADD CONSTRAINT "OfferCampaign_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OfferCampaign" ADD CONSTRAINT "OfferCampaign_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PromotionalConsent" ADD CONSTRAINT "PromotionalConsent_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PromotionalConsent" ADD CONSTRAINT "PromotionalConsent_branchId_companyId_fkey" FOREIGN KEY ("branchId", "companyId") REFERENCES "Branch"("id", "companyId") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PromotionalConsent" ADD CONSTRAINT "PromotionalConsent_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CampaignRecipient" ADD CONSTRAINT "CampaignRecipient_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "OfferCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CampaignRecipient" ADD CONSTRAINT "CampaignRecipient_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CampaignAuditEvent" ADD CONSTRAINT "CampaignAuditEvent_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "OfferCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CampaignDeliveryAttempt" ADD CONSTRAINT "CampaignDeliveryAttempt_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "CampaignRecipient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "Permission" ("code", "description") VALUES
  ('campaigns:read', 'View offers, audience eligibility, delivery history, and campaign analytics.'),
  ('campaigns:create', 'Create and edit offer campaigns and record customer promotional consent.'),
  ('campaigns:send', 'Schedule, send, cancel, and retry authorized promotional campaigns.'),
  ('campaigns:export', 'Export authorized campaign delivery reports.')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "RolePermission" ("roleId", "permissionCode")
SELECT r."id", p."code"
FROM "Role" r
JOIN "Permission" p ON p."code" IN ('campaigns:read', 'campaigns:create', 'campaigns:send', 'campaigns:export')
WHERE r."code" IN ('OWNER', 'ADMIN', 'MANAGER')
ON CONFLICT ("roleId", "permissionCode") DO NOTHING;
