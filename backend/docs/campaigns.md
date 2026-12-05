# Offers and customer campaigns

The CRM campaign module stores offers alongside the existing `Customer` records. It does not import or mirror customer contact data into campaign records. Apply the additive migration `20261018230000_offers_campaigns` before using the campaign API:

```powershell
npx prisma migrate deploy
npx prisma generate
```

Run the backend process (`npm run dev` or the production server) to start the database-backed campaign worker. It checks due work every second, claims at most ten recipients per poll, and processes messages outside the HTTP request. PostgreSQL-backed provider throttles allow at most one message per channel per second across backend instances. A unique campaign/customer/channel key prevents a repeated request from inserting a second message. A worker interruption during a claimed send becomes `UNKNOWN` after one minute and is not automatically retried, because the external provider may already have accepted it.

## Access and consent

The migration adds `campaigns:read`, `campaigns:create`, `campaigns:send`, and `campaigns:export`; it grants them to existing OWNER, ADMIN, and MANAGER roles. The permission seed script also assigns them to manager roles and all permissions to owner/admin roles. Assign only the campaign permissions needed for other roles.

Campaign routes require a company ID and use existing company/branch grants. Branch-only users must select a branch when creating an offer or recording consent. Recipients are resolved from the existing customer directory. A customer is eligible only while active, contactable on the chosen channel, and explicitly recorded as `GRANTED` for that company/customer/channel. Purchase history and customer status do not create consent. Record an opt-in only after verifying a customer-provided source; the source is retained in the consent preference and audit event. Staff can revoke consent from the audience screen. Email includes a signed unsubscribe link; signed offer links let recipients suppress future messages on that channel.

## Delivery providers

Provider secrets are server-only environment variables. The CRM context endpoint reports provider availability as booleans and never returns secret values.

* **Email (SMTP):** Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`, `PUBLIC_APP_URL`, `PUBLIC_API_URL`, `CAMPAIGN_LINK_SECRET`, and `CAMPAIGN_UNSUBSCRIBE_SECRET`. SMTP acceptance is recorded as `SENT`; it is not represented as delivered without a provider delivery event.
* **WhatsApp Business Cloud API:** Set `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE_NAME`, `WHATSAPP_TEMPLATE_LANGUAGE`, `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `PUBLIC_APP_URL`, `PUBLIC_API_URL`, and `CAMPAIGN_LINK_SECRET`. The approved template must have an optional image header and four body placeholders, in order: title, description, expiry date, and tracked offer URL. Configure the Meta callback URL as `/api/v1/campaigns/webhooks/whatsapp` and subscribe it to message status updates. The callback verifies Meta's HMAC signature; a `read` status is treated as delivered, not clicked.
* **SMS:** Set `SMS_PROVIDER_URL` (HTTPS only), `SMS_PROVIDER_TOKEN`, `SMS_SENDER_ID`, `SMS_DLT_ENTITY_ID`, `SMS_DLT_TEMPLATE_ID`, `PUBLIC_APP_URL`, and `CAMPAIGN_LINK_SECRET`. The provider endpoint must accept `POST` JSON `{ senderId, recipient, message, entityId, templateId }` with a Bearer token and DLT headers `X-DLT-Entity-Id` and `X-DLT-Template-Id`, and return JSON containing `messageId` or `id`. Register the actual sender and template with the provider and Indian DLT before enabling delivery. This adapter records provider acceptance; delivery receipts are not inferred.

The environment must be complete for every selected channel before a campaign is queued. Missing configuration leaves the campaign a draft and produces an explicit API error. The worker never uses a staff member's personal messaging session. Provider errors with an uncertain outcome are marked `UNKNOWN`; only definitive `FAILED` attempts can be retried, and the retry endpoint rechecks consent. Provider reports and webhooks are the only source of delivery metrics. Clicks are counted only when a signed recipient-specific offer link is opened. Redemptions are not tracked.

## Workflow and API

1. Create an offer at `/crm-offers`, preview its post, then save it as a draft.
2. Open **Customer Audience**, choose a channel and segment, review the eligible/excluded totals and reasons, and select recipients.
3. Select the draft offer, review the delivery channels and dates, then queue it now or schedule it. The API rechecks tenant scope, offer status/dates, contact availability, and channel consent before inserting recipient jobs.
4. Monitor campaign status, per-recipient deliveries, failures, and analytics. Retry only failed recipients; successful and uncertain deliveries are never reset.

Campaign operations are under `/api/v1/campaigns`; the offer portal is public at `/offer/:token`. Staff endpoints are permission-protected. Recipient exports require `campaigns:export` and intentionally omit names, email addresses, and phone numbers.
