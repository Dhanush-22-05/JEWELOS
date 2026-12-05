import { Prisma } from '@prisma/client'
import { Router } from 'express'
import type { NextFunction, Request, Response } from 'express'
import { createHmac, timingSafeEqual } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import multer from 'multer'
import { prisma } from '../lib/prisma'
import { buildTenantScopeTerms, requirePermission, type AuthenticatedUser } from '../middleware/authorization'
import { requireAuth } from '../middleware/require-auth'
import { getCustomerExclusionReason, parseCampaignInput, validatePoster, campaignChannels } from './campaigns.validation'
import { getCampaignProviderAvailability } from './campaigns.delivery'

export const campaignsRoutes = Router()

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } })

function requestCompanyBranch(req: Request) {
  const source = req.method === 'GET' || req.method === 'DELETE' ? req.query : req.body
  return {
    companyId: typeof source.companyId === 'string' ? source.companyId.trim() : '',
    branchId: typeof source.branchId === 'string' && source.branchId.trim() ? source.branchId.trim() : (typeof req.headers?.['x-branch-id'] === 'string' ? (req.headers['x-branch-id'] as string).trim() : undefined),
  }
}

function tenantWhere(req: Request, res: Response, permission: string): Prisma.OfferCampaignWhereInput | null {
  const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
  const { companyId, branchId } = requestCompanyBranch(req)
  if (!user || !companyId) {
    res.status(400).json({ code: 'COMPANY_REQUIRED', message: 'Select a company before accessing campaign data.' })
    return null
  }
  const terms = buildTenantScopeTerms(user.grants, permission, { companyId, ...(branchId ? { branchId } : {}) })
  if (!terms?.length) {
    res.status(403).json({ code: 'FORBIDDEN', message: 'You do not have access to campaigns in this company or branch.' })
    return null
  }
  const scoped = terms.filter(term => Object.keys(term).length > 0)
  if (!scoped.length) {
    res.status(403).json({ code: 'FORBIDDEN', message: 'An explicit company scope is required.' })
    return null
  }
  return scoped.length === 1 ? scoped[0] ?? null : { OR: scoped }
}

function tenantCustomerWhere(req: Request, res: Response, permission: string): Prisma.CustomerWhereInput | null {
  const campaignScope = tenantWhere(req, res, permission)
  if (!campaignScope) return null
  return campaignScope as Prisma.CustomerWhereInput
}

function needsExplicitBranch(user: AuthenticatedUser, companyId: string, permission: string) {
  const grants = user.grants.filter(grant => grant.companyId === companyId && grant.permissions.includes(permission))
  return grants.length > 0
    && !grants.some(grant => !grant.branchId || grant.roleCode === 'OWNER')
    && grants.every(grant => Boolean(grant.branchId))
}

async function validateAudienceForDispatch(
  req: Request,
  res: Response,
  customerWhere: Prisma.CustomerWhereInput,
  companyId: string,
) {
  const rawChannels: unknown[] = Array.isArray(req.body?.channels) ? req.body.channels : []
  const channels: string[] = [...new Set(rawChannels.map(channel => typeof channel === 'string' ? channel.toUpperCase() : ''))]
  if (!channels.length || channels.length > 3 || channels.some(channel => !campaignChannels.includes(channel as typeof campaignChannels[number]))) {
    res.status(400).json({ code: 'INVALID_CHANNEL', message: 'Choose one or more supported campaign channels.' })
    return null
  }
  const rawCustomerIds: unknown[] = Array.isArray(req.body?.customerIds) ? req.body.customerIds : []
  if (!rawCustomerIds.length || rawCustomerIds.length > 5000 || rawCustomerIds.some(id => typeof id !== 'string' || id.length > 100)) {
    res.status(400).json({ code: 'INVALID_AUDIENCE', message: 'Select between 1 and 5,000 existing customers.' })
    return null
  }
  const customerIds = [...new Set(rawCustomerIds as string[])]
  const customers = await prisma.customer.findMany({
    where: { AND: [customerWhere, { id: { in: customerIds as string[] }, status: 'ACTIVE' }] },
    select: { id: true, status: true, email: true, mobile: true },
  })
  const consents = await prisma.promotionalConsent.findMany({
    where: {
      companyId,
      customerId: { in: customers.map(customer => customer.id) },
      channel: { in: channels },
      status: 'GRANTED',
    },
    select: { customerId: true, channel: true },
  })
  const consentKeys = new Set(consents.map(consent => `${consent.customerId}:${consent.channel}`))
  const ineligible = customers.flatMap(customer => channels.flatMap(channel => {
    const reason = getCustomerExclusionReason(customer, consentKeys.has(`${customer.id}:${channel}`), channel)
    return reason ? [{ customerId: customer.id, channel, reason }] : []
  }))
  const unknownCustomerCount = customerIds.length - customers.length
  if (unknownCustomerCount || ineligible.length) {
    res.status(400).json({
      code: 'INELIGIBLE_AUDIENCE',
      message: 'One or more recipients are outside the authorized customer scope or lack required channel consent.',
      excludedCount: unknownCustomerCount + ineligible.length,
      excludedReasons: ineligible.reduce<Record<string, number>>((counts, item) => {
        counts[item.reason] = (counts[item.reason] ?? 0) + 1
        return counts
      }, unknownCustomerCount ? { 'Customer is outside authorized scope or inactive': unknownCustomerCount } : {}),
    })
    return null
  }
  const providers = getCampaignProviderAvailability()
  const unconfigured = channels.filter(channel => !providers[channel as keyof typeof providers])
  if (unconfigured.length) {
    res.status(503).json({
      code: 'PROVIDER_NOT_CONFIGURED',
      message: 'One or more campaign delivery providers are not configured. The campaign was not queued or sent and remains a draft.',
      channels: unconfigured,
    })
    return null
  }
  return { channels, customerIds: customerIds as string[] }
}

function fail(next: NextFunction, error: unknown) {
  next(error)
}

function verifySignedValue(value: string, secretName: string): string | null {
  const [id, signature, extra] = value.split('.')
  const secret = process.env[secretName]
  if (!id || !signature || extra !== undefined || !secret || Buffer.byteLength(secret, 'utf8') < 32) return null
  const expected = createHmac('sha256', secret).update(id).digest()
  let supplied: Buffer
  try {
    supplied = Buffer.from(signature, 'base64url')
  } catch {
    return null
  }
  return supplied.length === expected.length && timingSafeEqual(supplied, expected) ? id : null
}

function createSignedValue(id: string, secretName: string): string {
  const secret = process.env[secretName]
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) throw new Error(`${secretName} must be configured with at least 32 bytes.`)
  return `${id}.${createHmac('sha256', secret).update(id).digest('base64url')}`
}

campaignsRoutes.get('/public/:token', async (req, res, next) => {
  try {
    const now = new Date()
    const campaign = await prisma.offerCampaign.findFirst({
      where: { publicToken: String(req.params.token), status: 'ACTIVE', startsAt: { lte: now }, expiresAt: { gt: now } },
      select: {
        title: true, description: true, imageUrl: true, offerType: true, discountValue: true,
        startsAt: true, expiresAt: true, applicableItems: true, minimumPurchase: true, terms: true,
      },
    })
    if (!campaign) {
      res.status(404).json({ code: 'OFFER_UNAVAILABLE', message: 'This offer is not available.' })
      return
    }
    res.json(campaign)
  } catch (error) {
    fail(next, error)
  }
})

campaignsRoutes.post('/public/click', async (req, res, next) => {
  try {
    const recipientId = typeof req.body?.recipientId === 'string' ? req.body.recipientId : ''
    const signature = typeof req.body?.signature === 'string' ? req.body.signature : ''
    const campaignToken = typeof req.body?.campaignToken === 'string' ? req.body.campaignToken : ''
    if (!recipientId || !campaignToken || verifySignedValue(`${recipientId}.${signature}`, 'CAMPAIGN_LINK_SECRET') !== recipientId) {
      res.status(400).json({ code: 'INVALID_CAMPAIGN_LINK', message: 'Campaign link is invalid.' })
      return
    }
    const now = new Date()
    const recipient = await prisma.campaignRecipient.findFirst({
      where: {
        id: recipientId,
        campaign: { publicToken: campaignToken, status: 'ACTIVE', startsAt: { lte: now }, expiresAt: { gt: now } },
      },
      select: { id: true },
    })
    if (!recipient) {
      res.json({ tracked: false })
      return
    }
    const updated = await prisma.campaignRecipient.updateMany({
      where: { id: recipient.id, status: { in: ['SENT', 'DELIVERED', 'UNKNOWN'] }, clickedAt: null },
      data: { clickedAt: new Date() },
    })
    res.json({ tracked: updated.count === 1 })
  } catch (error) {
    fail(next, error)
  }
})

campaignsRoutes.post('/public/unsubscribe', async (req, res, next) => {
  try {
    const recipientId = typeof req.body?.recipientId === 'string' ? req.body.recipientId : ''
    const signature = typeof req.body?.signature === 'string' ? req.body.signature : ''
    if (!recipientId || verifySignedValue(`${recipientId}.${signature}`, 'CAMPAIGN_LINK_SECRET') !== recipientId) {
      res.status(400).json({ code: 'INVALID_CAMPAIGN_LINK', message: 'Preference link is invalid.' })
      return
    }
    const recipient = await prisma.campaignRecipient.findUnique({
      where: { id: recipientId },
      select: { customerId: true, channel: true, campaign: { select: { companyId: true } } },
    })
    if (!recipient) {
      res.status(404).json({ code: 'CAMPAIGN_LINK_NOT_FOUND', message: 'Campaign link was not found.' })
      return
    }
    const consent = await prisma.promotionalConsent.updateMany({
      where: {
        companyId: recipient.campaign.companyId,
        customerId: recipient.customerId,
        channel: recipient.channel,
        status: 'GRANTED',
      },
      data: { status: 'REVOKED', source: 'Customer self-service opt-out', recordedBy: null, recordedAt: new Date(), withdrawnAt: new Date() },
    })
    if (consent.count) {
      await prisma.securityAuditEvent.create({
        data: {
          actor: 'customer-self-service',
          action: 'PROMOTIONAL_CONSENT_REVOKED',
          targetType: 'PROMOTIONAL_CONSENT',
          targetId: recipientId,
          details: { channel: recipient.channel, source: 'Customer self-service opt-out' },
        },
      })
    }
    res.json({ unsubscribed: true, channel: recipient.channel })
  } catch (error) {
    fail(next, error)
  }
})

campaignsRoutes.get('/unsubscribe/:token', async (req, res, next) => {
  try {
    const consentId = verifySignedValue(String(req.params.token), 'CAMPAIGN_UNSUBSCRIBE_SECRET')
    if (!consentId) {
      res.status(400).type('text/plain').send('This unsubscribe link is invalid or expired.')
      return
    }
    const consent = await prisma.promotionalConsent.findUnique({ where: { id: consentId }, select: { id: true, channel: true, status: true } })
    if (!consent || consent.channel !== 'EMAIL') {
      res.status(404).type('text/plain').send('This unsubscribe link is unavailable.')
      return
    }
    if (consent.status === 'REVOKED') {
      res.type('text/html').send('<!doctype html><html><body><p>You are already unsubscribed from promotional emails.</p></body></html>')
      return
    }
    res.type('text/html').send(`<!doctype html><html><head><meta name="viewport" content="width=device-width"><title>Unsubscribe</title></head><body><main style="font-family:Arial,sans-serif;max-width:480px;margin:60px auto;padding:20px"><h1>Unsubscribe from promotional emails</h1><p>Confirm to stop promotional email messages from this business.</p><form method="post" action="/api/v1/campaigns/unsubscribe/${encodeURIComponent(String(req.params.token))}"><button type="submit">Unsubscribe</button></form></main></body></html>`)
  } catch (error) {
    fail(next, error)
  }
})

campaignsRoutes.post('/unsubscribe/:token', async (req, res, next) => {
  try {
    const consentId = verifySignedValue(String(req.params.token), 'CAMPAIGN_UNSUBSCRIBE_SECRET')
    if (!consentId) {
      res.status(400).type('text/plain').send('This unsubscribe link is invalid or expired.')
      return
    }
    const consent = await prisma.promotionalConsent.findUnique({ where: { id: consentId }, select: { id: true, companyId: true, customerId: true, channel: true } })
    if (!consent || consent.channel !== 'EMAIL') {
      res.status(404).type('text/plain').send('This unsubscribe link is unavailable.')
      return
    }
    await prisma.$transaction(async tx => {
      await tx.promotionalConsent.update({
        where: { id: consent.id },
        data: { status: 'REVOKED', source: 'Customer email unsubscribe', recordedBy: null, recordedAt: new Date(), withdrawnAt: new Date() },
      })
      await tx.securityAuditEvent.create({
        data: {
          actor: 'customer-email-unsubscribe',
          action: 'PROMOTIONAL_CONSENT_REVOKED',
          targetType: 'PROMOTIONAL_CONSENT',
          targetId: consent.id,
          details: { customerId: consent.customerId, companyId: consent.companyId, channel: consent.channel },
        },
      })
    })
    res.type('text/html').send('<!doctype html><html><body><p>You have been unsubscribed from promotional emails.</p></body></html>')
  } catch (error) {
    fail(next, error)
  }
})

campaignsRoutes.get('/webhooks/whatsapp', (req, res) => {
  const mode = req.query['hub.mode']
  const token = req.query['hub.verify_token']
  const challenge = req.query['hub.challenge']
  const expected = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN
  if (mode === 'subscribe' && typeof token === 'string' && expected && token === expected && typeof challenge === 'string') {
    res.type('text/plain').send(challenge)
    return
  }
  res.status(403).type('text/plain').send('Webhook verification failed.')
})

campaignsRoutes.post('/webhooks/whatsapp', async (req, res, next) => {
  try {
    const appSecret = process.env.WHATSAPP_APP_SECRET
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody
    const provided = req.get('x-hub-signature-256')?.replace(/^sha256=/, '')
    if (!appSecret || !rawBody || !provided) {
      res.status(401).json({ code: 'INVALID_WEBHOOK_SIGNATURE', message: 'Webhook signature validation failed.' })
      return
    }
    const expected = createHmac('sha256', appSecret).update(rawBody).digest()
    let signature: Buffer
    try {
      signature = Buffer.from(provided, 'hex')
    } catch {
      res.status(401).json({ code: 'INVALID_WEBHOOK_SIGNATURE', message: 'Webhook signature validation failed.' })
      return
    }
    if (signature.length !== expected.length || !timingSafeEqual(signature, expected)) {
      res.status(401).json({ code: 'INVALID_WEBHOOK_SIGNATURE', message: 'Webhook signature validation failed.' })
      return
    }
    const entries = Array.isArray(req.body?.entry) ? req.body.entry : []
    for (const entry of entries) {
      for (const change of Array.isArray(entry?.changes) ? entry.changes : []) {
        const statuses = Array.isArray(change?.value?.statuses) ? change.value.statuses : []
        for (const status of statuses) {
          if (typeof status?.id !== 'string' || !['delivered', 'read', 'failed'].includes(status.status)) continue
          const recipient = await prisma.campaignRecipient.findFirst({
            where: { providerId: status.id },
            select: { id: true, campaignId: true, status: true },
          })
          if (!recipient) continue
          const failed = status.status === 'failed'
          const reason = failed && typeof status.errors?.[0]?.title === 'string'
            ? status.errors[0].title.slice(0, 500)
            : failed ? 'WhatsApp provider reported delivery failure.' : null
          const updated = await prisma.campaignRecipient.updateMany({
            where: {
              id: recipient.id,
              status: failed ? { in: ['SENT', 'UNKNOWN'] } : { in: ['SENT', 'UNKNOWN'] },
            },
            data: failed
              ? { status: 'FAILED', failureReason: reason }
              : { status: 'DELIVERED', deliveredAt: new Date(), failureReason: null },
          })
          if (updated.count) {
            await prisma.campaignAuditEvent.create({
              data: {
                campaignId: recipient.campaignId,
                action: 'PROVIDER_DELIVERY_UPDATED',
                details: { recipientId: recipient.id, status: failed ? 'FAILED' : 'DELIVERED' },
              },
            })
          }
        }
      }
    }
    res.sendStatus(200)
  } catch (error) {
    fail(next, error)
  }
})

campaignsRoutes.use(requireAuth)

campaignsRoutes.get('/context', requirePermission('campaigns:read'), async (_req, res, next) => {
  try {
    const user = res.locals.authenticatedUser as AuthenticatedUser
    const grants = user.grants.filter(grant => grant.permissions.includes('campaigns:read'))
    const companyIds = [...new Set(grants.map(grant => grant.companyId))]
    const companyWideCompanies = [...new Set(grants
      .filter(grant => !grant.branchId || grant.roleCode === 'OWNER')
      .map(grant => grant.companyId))]
    const companies = await prisma.company.findMany({
      where: { id: { in: companyIds } },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    })
    const branches = await prisma.branch.findMany({
      where: {
        status: 'ACTIVE',
        OR: [
          { companyId: { in: companyWideCompanies } },
          { id: { in: grants.flatMap(grant => grant.branchId ? [grant.branchId] : []) }, companyId: { in: companyIds } },
        ],
      },
      select: { id: true, companyId: true, name: true },
      orderBy: { name: 'asc' },
    })
    res.json({
      companies,
      companyWideCompanies,
      branches: branches.map(branch => ({ companyId: branch.companyId, branchId: branch.id, name: branch.name })),
      providers: getCampaignProviderAvailability(),
    })
  } catch (error) {
    fail(next, error)
  }
})

campaignsRoutes.get('/audience', requirePermission('campaigns:read'), async (req, res, next) => {
  try {
    const where = tenantCustomerWhere(req, res, 'campaigns:read')
    if (!where) return
    const channel = typeof req.query.channel === 'string' ? req.query.channel.toUpperCase() : ''
    if (!campaignChannels.includes(channel as typeof campaignChannels[number])) {
      res.status(400).json({ code: 'INVALID_CHANNEL', message: 'Choose WhatsApp, SMS, or Email.' })
      return
    }
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : ''
    const city = typeof req.query.city === 'string' ? req.query.city.trim().slice(0, 100) : ''
    const state = typeof req.query.state === 'string' ? req.query.state.trim().slice(0, 100) : ''
    const segment = typeof req.query.segment === 'string' ? req.query.segment : 'all'
    const page = Math.max(1, Math.min(10000, Number.parseInt(String(req.query.page ?? '1'), 10) || 1))
    const pageSize = Math.max(1, Math.min(100, Number.parseInt(String(req.query.pageSize ?? '25'), 10) || 25))
    const terms: Prisma.CustomerWhereInput[] = [where, { status: 'ACTIVE' }]
    if (search) terms.push({ OR: [
      { firstName: { contains: search, mode: 'insensitive' } },
      { lastName: { contains: search, mode: 'insensitive' } },
      { city: { contains: search, mode: 'insensitive' } },
      { state: { contains: search, mode: 'insensitive' } },
    ] })
    if (city) terms.push({ city: { contains: city, mode: 'insensitive' } })
    if (state) terms.push({ state: { contains: state, mode: 'insensitive' } })
    if (segment === 'loyal') terms.push({ loyaltyPoints: { gte: 200 } })
    if (segment === 'vip') {
      const { companyId } = requestCompanyBranch(req)
      const customerFilter: Prisma.CustomerWhereInput = { AND: terms }
      const invoiceTotals = await prisma.salesInvoice.groupBy({
        by: ['customerId'],
        where: { companyId, status: { not: 'CANCELLED' }, customer: customerFilter },
        _sum: { grandTotal: true },
      })
      const highSpendCustomerIds = invoiceTotals
        .filter(invoice => Number(invoice._sum.grandTotal ?? 0) >= 200_000)
        .map(invoice => invoice.customerId)
      terms.push({ OR: [{ loyaltyPoints: { gte: 500 } }, { id: { in: highSpendCustomerIds } }] })
    }
    if (segment === 'recent-purchase') terms.push({ lastPurchase: { gte: new Date(Date.now() - 365 * 86400000) } })
    if (!['all', 'vip', 'loyal', 'recent-purchase'].includes(segment)) {
      res.status(400).json({ code: 'INVALID_SEGMENT', message: 'The selected customer segment is not supported.' })
      return
    }

    const matched = await prisma.customer.findMany({
      where: { AND: terms },
      select: { id: true, firstName: true, lastName: true, city: true, state: true, email: true, mobile: true, status: true, loyaltyPoints: true },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      take: 5001,
    })
    const truncated = matched.length > 5000
    const candidates = matched.slice(0, 5000)
    const { companyId } = requestCompanyBranch(req)
    const consents = await prisma.promotionalConsent.findMany({
      where: { companyId, customerId: { in: candidates.map(customer => customer.id) }, channel, status: 'GRANTED' },
      select: { customerId: true },
    })
    const consentedIds = new Set(consents.map(consent => consent.customerId))
    const evaluated = candidates.map(customer => {
      const exclusionReason = getCustomerExclusionReason(customer, consentedIds.has(customer.id), channel)
      return {
        id: customer.id,
        name: `${customer.firstName} ${customer.lastName}`.trim(),
        city: customer.city,
        state: customer.state,
        loyaltyPoints: customer.loyaltyPoints,
        eligible: !exclusionReason,
        exclusionReason,
      }
    })
    const eligible = evaluated.filter(customer => customer.eligible)
    const excluded = evaluated.filter(customer => !customer.eligible)
    const start = (page - 1) * pageSize
    res.json({
      customers: evaluated.slice(start, start + pageSize),
      eligibleCount: eligible.length,
      eligibleCustomerIds: eligible.map(customer => customer.id),
      excludedCount: excluded.length,
      excludedReasons: excluded.reduce<Record<string, number>>((counts, customer) => {
        const reason = customer.exclusionReason ?? 'Ineligible'
        counts[reason] = (counts[reason] ?? 0) + 1
        return counts
      }, {}),
      page,
      pageSize,
      total: evaluated.length,
      truncated,
      channel,
    })
  } catch (error) {
    fail(next, error)
  }
})

campaignsRoutes.put('/consent/:customerId/:channel', requirePermission('campaigns:create'), async (req, res, next) => {
  try {
    const where = tenantCustomerWhere(req, res, 'campaigns:create')
    if (!where) return
    const channel = String(req.params.channel).toUpperCase()
    const customerId = String(req.params.customerId)
    const { status, source } = req.body ?? {}
    if (!campaignChannels.includes(channel as typeof campaignChannels[number])
        || !['GRANTED', 'REVOKED'].includes(status)
        || typeof source !== 'string'
        || source.trim().length < 3
        || source.trim().length > 100
        || (status === 'GRANTED' && !/^(SIGNED_FORM|IN_PERSON_FORM|VERIFIED_EMAIL|VERIFIED_SMS|CUSTOMER_REQUEST):[A-Za-z0-9._:-]{1,80}$/i.test(source.trim()))) {
      res.status(400).json({ code: 'INVALID_CONSENT', message: 'Provide a valid channel, consent status, and recorded source.' })
      return
    }
    const companyId = requestCompanyBranch(req).companyId
    const { branchId } = requestCompanyBranch(req)
    const user = res.locals.authenticatedUser as AuthenticatedUser
    if (!branchId && needsExplicitBranch(user, companyId, 'campaigns:create')) {
      res.status(400).json({ code: 'BRANCH_REQUIRED', message: 'Select an assigned branch when recording consent.' })
      return
    }
    const customer = await prisma.customer.findFirst({ where: { AND: [where, { id: customerId }] }, select: { id: true, branchId: true } })
    if (!customer) {
      res.status(404).json({ code: 'CUSTOMER_NOT_FOUND', message: 'Customer was not found in this company or branch.' })
      return
    }
    const consent = await prisma.promotionalConsent.upsert({
      where: { companyId_customerId_channel: { companyId, customerId, channel } },
      create: {
        companyId, customerId, channel, status, source: source.trim(),
        recordedBy: (res.locals.authenticatedUser as AuthenticatedUser).id,
        ...((branchId ?? customer.branchId) ? { branchId: branchId ?? customer.branchId } : {}),
        ...(status === 'REVOKED' ? { withdrawnAt: new Date() } : {}),
      },
      update: {
        status, source: source.trim(), recordedBy: (res.locals.authenticatedUser as AuthenticatedUser).id,
        recordedAt: new Date(), withdrawnAt: status === 'REVOKED' ? new Date() : null,
      },
      select: { id: true, channel: true, status: true, source: true, recordedAt: true, withdrawnAt: true },
    })
    await prisma.securityAuditEvent.create({
      data: {
        actor: (res.locals.authenticatedUser as AuthenticatedUser).id,
        action: status === 'REVOKED' ? 'PROMOTIONAL_CONSENT_REVOKED' : 'PROMOTIONAL_CONSENT_RECORDED',
        targetType: 'PROMOTIONAL_CONSENT',
        targetId: consent.id,
        details: { customerId, companyId, channel, source: source.trim() },
      },
    })
    res.json(consent)
  } catch (error) {
    fail(next, error)
  }
})

campaignsRoutes.post(
  '/upload',
  requirePermission('campaigns:create'),
  upload.single('image'),
  (error: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ code: 'IMAGE_TOO_LARGE', message: 'Promotional images must be 5 MB or smaller.' })
      return
    }
    next(error)
  },
  async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!tenantWhere(req, res, 'campaigns:create')) return
    if (!req.file) {
      res.status(400).json({ code: 'IMAGE_REQUIRED', message: 'Choose a JPEG, PNG, or WebP image under 5 MB.' })
      return
    }
    const extension = validatePoster(req.file.mimetype, req.file.buffer)
    if (!extension) {
      res.status(400).json({ code: 'INVALID_IMAGE', message: 'The uploaded file is not a supported image.' })
      return
    }
    const directory = path.resolve(process.cwd(), 'uploads', 'campaigns')
    await fs.mkdir(directory, { recursive: true })
    const filename = `${randomUUID()}${extension}`
    await fs.writeFile(path.join(directory, filename), req.file.buffer, { flag: 'wx' })
    res.status(201).json({ imageUrl: `/uploads/campaigns/${filename}` })
  } catch (error) {
    fail(next, error)
  }
})

campaignsRoutes.post('/', requirePermission('campaigns:create'), async (req, res, next) => {
  try {
    const where = tenantWhere(req, res, 'campaigns:create')
    if (!where) return
    const input = parseCampaignInput(req.body)
    if (!input) {
      res.status(400).json({ code: 'INVALID_CAMPAIGN', message: 'Campaign details are invalid. Check required fields, dates, and discount values.' })
      return
    }
    const { companyId, branchId } = requestCompanyBranch(req)
    if (!branchId && needsExplicitBranch(res.locals.authenticatedUser as AuthenticatedUser, companyId, 'campaigns:create')) {
      res.status(400).json({ code: 'BRANCH_REQUIRED', message: 'Select an assigned branch to create an offer.' })
      return
    }
    const createdById = (res.locals.authenticatedUser as AuthenticatedUser).id
    const campaign = await prisma.$transaction(async tx => {
      const result = await tx.offerCampaign.create({
        data: {
          ...input,
          startsAt: new Date(input.startsAt),
          expiresAt: new Date(input.expiresAt),
          companyId,
          ...(branchId ? { branchId } : {}),
          createdById,
        },
      })
      await tx.campaignAuditEvent.create({
        data: { campaignId: result.id, performedById: createdById, action: 'CREATED' },
      })
      return result
    })
    res.status(200).json(campaign)
  } catch (error) {
    fail(next, error)
  }
})

campaignsRoutes.get('/', requirePermission('campaigns:read'), async (req, res, next) => {
  try {
    const where = tenantWhere(req, res, 'campaigns:read')
    if (!where) return
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : ''
    const status = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : ''
    const channel = typeof req.query.channel === 'string' ? req.query.channel.toUpperCase() : ''
    const from = typeof req.query.from === 'string' ? new Date(req.query.from) : undefined
    const to = typeof req.query.to === 'string' ? new Date(req.query.to) : undefined
    const page = Math.max(1, Number.parseInt(String(req.query.page ?? '1'), 10) || 1)
    const pageSize = Math.max(1, Math.min(100, Number.parseInt(String(req.query.pageSize ?? '25'), 10) || 25))
    const clauses: Prisma.OfferCampaignWhereInput[] = [where]
    if (search) clauses.push({ OR: [
      { title: { contains: search, mode: 'insensitive' } },
      { description: { contains: search, mode: 'insensitive' } },
    ] })
    if (status) clauses.push({ status })
    if (channel && !campaignChannels.includes(channel as typeof campaignChannels[number])) {
      res.status(400).json({ code: 'INVALID_CHANNEL', message: 'Choose a supported campaign channel.' })
      return
    }
    if (channel) clauses.push({ recipients: { some: { channel } } })
    if ((from && Number.isNaN(from.getTime())) || (to && Number.isNaN(to.getTime()))) {
      res.status(400).json({ code: 'INVALID_DATE_FILTER', message: 'Campaign date filters must be valid dates.' })
      return
    }
    if (from) clauses.push({ createdAt: { gte: from } })
    if (to) clauses.push({ createdAt: { lte: to } })
    const filter = { AND: clauses }
    const [campaigns, total] = await prisma.$transaction([
      prisma.offerCampaign.findMany({
        where: filter,
        include: { _count: { select: { recipients: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.offerCampaign.count({ where: filter }),
    ])
    res.json({ campaigns, total, page, pageSize })
  } catch (error) {
    fail(next, error)
  }
})

campaignsRoutes.get('/analytics', requirePermission('campaigns:read'), async (req, res, next) => {
  try {
    const scope = tenantWhere(req, res, 'campaigns:read')
    if (!scope) return
    const clauses: Prisma.OfferCampaignWhereInput[] = [scope]
    const from = typeof req.query.from === 'string' ? new Date(req.query.from) : undefined
    const to = typeof req.query.to === 'string' ? new Date(req.query.to) : undefined
    if ((from && Number.isNaN(from.getTime())) || (to && Number.isNaN(to.getTime()))) {
      res.status(400).json({ code: 'INVALID_DATE_FILTER', message: 'Analytics date filters must be valid dates.' })
      return
    }
    if (from) clauses.push({ createdAt: { gte: from } })
    if (to) clauses.push({ createdAt: { lte: to } })
    const campaignWhere: Prisma.OfferCampaignWhereInput = { AND: clauses }
    const channel = typeof req.query.channel === 'string' ? req.query.channel.toUpperCase() : ''
    if (channel && !campaignChannels.includes(channel as typeof campaignChannels[number])) {
      res.status(400).json({ code: 'INVALID_CHANNEL', message: 'Choose a supported campaign channel.' })
      return
    }
    const recipientWhere: Prisma.CampaignRecipientWhereInput = {
      campaign: campaignWhere,
      ...(channel ? { channel } : {}),
    }
    const [campaignTotal, campaignStatuses, grouped, clicks] = await prisma.$transaction([
      prisma.offerCampaign.count({ where: campaignWhere }),
      prisma.offerCampaign.groupBy({ by: ['status'], where: campaignWhere, _count: { _all: true } }),
      prisma.campaignRecipient.groupBy({
        by: ['channel', 'status'],
        where: recipientWhere,
        _count: { _all: true },
      }),
      prisma.campaignRecipient.count({ where: { ...recipientWhere, clickedAt: { not: null } } }),
    ])
    const statusCounts = grouped.reduce<Record<string, number>>((result, row) => {
      result[row.status] = (result[row.status] ?? 0) + row._count._all
      return result
    }, {})
    const sent = (statusCounts.SENT ?? 0) + (statusCounts.DELIVERED ?? 0) + (statusCounts.CLICKED ?? 0)
    const delivered = statusCounts.DELIVERED ?? 0
    const failed = statusCounts.FAILED ?? 0
    const eligible = statusCounts.QUEUED ?? 0
    const campaignCounts = campaignStatuses.reduce<Record<string, number>>((result, row) => {
      result[row.status] = row._count._all
      return result
    }, {})
    res.json({
      totalCampaigns: campaignTotal,
      activeOffers: campaignCounts.ACTIVE ?? 0,
      scheduledCampaigns: campaignCounts.SCHEDULED ?? 0,
      totalEligibleRecipients: eligible + (statusCounts.SENDING ?? 0) + sent + failed + (statusCounts.UNKNOWN ?? 0),
      excluded: statusCounts.EXCLUDED ?? 0,
      sent,
      delivered,
      failed,
      deliveryRate: sent > 0 ? delivered / sent : null,
      clicked: clicks,
      redeemed: null,
      byChannel: grouped,
      note: 'Delivery metrics are populated by provider events. Redemption is not tracked.',
    })
  } catch (error) {
    fail(next, error)
  }
})

campaignsRoutes.get('/:id/deliveries', requirePermission('campaigns:read'), async (req, res, next) => {
  try {
    const where = tenantWhere(req, res, 'campaigns:read')
    if (!where) return
    const { companyId } = requestCompanyBranch(req)
    const campaign = await prisma.offerCampaign.findFirst({ where: { AND: [where, { id: String(req.params.id), companyId }] }, select: { id: true } })
    if (!campaign) {
      res.status(404).json({ code: 'CAMPAIGN_NOT_FOUND', message: 'Campaign was not found.' })
      return
    }
    const status = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : undefined
    const page = Math.max(1, Number.parseInt(String(req.query.page ?? '1'), 10) || 1)
    const pageSize = Math.max(1, Math.min(100, Number.parseInt(String(req.query.pageSize ?? '50'), 10) || 50))
    const filter = { campaignId: campaign.id, ...(status ? { status } : {}) }
    const [deliveries, total] = await prisma.$transaction([
      prisma.campaignRecipient.findMany({
        where: filter,
        select: {
          id: true, channel: true, status: true, providerId: true, attemptCount: true,
          lastAttemptAt: true, sentAt: true, deliveredAt: true, clickedAt: true, failureReason: true,
          attempts: { select: { attemptNumber: true, status: true, providerId: true, error: true, attemptedAt: true, completedAt: true }, orderBy: { attemptNumber: 'desc' } },
          customer: { select: { id: true, firstName: true, lastName: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.campaignRecipient.count({ where: filter }),
    ])
    res.json({ deliveries, total, page, pageSize })
  } catch (error) {
    fail(next, error)
  }
})

campaignsRoutes.get('/:id', requirePermission('campaigns:read'), async (req, res, next) => {
  try {
    const where = tenantWhere(req, res, 'campaigns:read')
    if (!where) return
    const { companyId } = requestCompanyBranch(req)
    const campaign = await prisma.offerCampaign.findFirst({
      where: { AND: [where, { id: String(req.params.id), companyId }] },
      include: { auditEvents: { orderBy: { createdAt: 'desc' }, take: 100 } },
    })
    if (!campaign) {
      res.status(404).json({ code: 'CAMPAIGN_NOT_FOUND', message: 'Campaign was not found.' })
      return
    }
    const grouped = await prisma.campaignRecipient.groupBy({
      by: ['channel', 'status'], where: { campaignId: campaign.id }, _count: { _all: true },
    })
    res.json({ campaign, deliveries: grouped })
  } catch (error) {
    fail(next, error)
  }
})

campaignsRoutes.patch('/:id', requirePermission('campaigns:create'), async (req, res, next) => {
  try {
    const where = tenantWhere(req, res, 'campaigns:create')
    if (!where) return
    const input = parseCampaignInput(req.body)
    if (!input) {
      res.status(400).json({ code: 'INVALID_CAMPAIGN', message: 'Campaign details are invalid. Check required fields, dates, and discount values.' })
      return
    }
    const { companyId } = requestCompanyBranch(req)
    const actorId = (res.locals.authenticatedUser as AuthenticatedUser).id
    const current = await prisma.offerCampaign.findFirst({ where: { AND: [where, { id: String(req.params.id), companyId }] } })
    if (!current) {
      res.status(404).json({ code: 'CAMPAIGN_NOT_FOUND', message: 'Campaign was not found.' })
      return
    }
    if (current.status !== 'DRAFT') {
      res.status(409).json({ code: 'CAMPAIGN_NOT_EDITABLE', message: 'Only draft campaigns can be edited.' })
      return
    }
    const campaign = await prisma.$transaction(async tx => {
      const result = await tx.offerCampaign.update({
        where: { id: current.id },
        data: { ...input, startsAt: new Date(input.startsAt), expiresAt: new Date(input.expiresAt) },
      })
      await tx.campaignAuditEvent.create({
        data: { campaignId: current.id, performedById: actorId, action: 'UPDATED' },
      })
      return result
    })
    res.json(campaign)
  } catch (error) {
    fail(next, error)
  }
})

campaignsRoutes.delete('/:id', requirePermission('campaigns:create'), async (req, res, next) => {
  try {
    const where = tenantWhere(req, res, 'campaigns:create')
    if (!where) return
    const { companyId } = requestCompanyBranch(req)
    const actor = res.locals.authenticatedUser as AuthenticatedUser
    const actorId = actor.id
    const current = await prisma.offerCampaign.findFirst({ where: { AND: [where, { id: String(req.params.id), companyId }] } })
    if (!current) {
      res.status(404).json({ code: 'CAMPAIGN_NOT_FOUND', message: 'Campaign was not found.' })
      return
    }
    if (current.status !== 'DRAFT') {
      res.status(409).json({ code: 'CAMPAIGN_NOT_DELETABLE', message: 'Only draft campaigns can be deleted.' })
      return
    }
    await prisma.$transaction(async tx => {
      await tx.securityAuditEvent.create({
        data: {
          userId: actorId,
          action: 'CAMPAIGN_DRAFT_DELETED',
          actor: (actor as any).name || actorId,
          targetType: 'CAMPAIGN',
          targetId: current.id,
          details: {
            campaignId: current.id,
            title: current.title,
            offerType: current.offerType,
            companyId,
            branchId: current.branchId ?? null,
            deletedAt: new Date().toISOString(),
          },
        },
      })
      await tx.offerCampaign.delete({ where: { id: current.id } })
    })
    res.json({ success: true, message: 'Draft campaign deleted.' })
  } catch (error) {
    fail(next, error)
  }
})

campaignsRoutes.post('/:id/dispatch', requirePermission('campaigns:send'), async (req, res, next) => {
  try {
    const campaignWhere = tenantWhere(req, res, 'campaigns:send')
    if (!campaignWhere) return
    const customerWhere = tenantCustomerWhere(req, res, 'campaigns:send')
    if (!customerWhere) return
    const { companyId } = requestCompanyBranch(req)
    const campaign = await prisma.offerCampaign.findFirst({
      where: { AND: [campaignWhere, { id: String(req.params.id), companyId }] },
      select: { id: true, status: true, expiresAt: true, startsAt: true, branchId: true },
    })
    if (!campaign) {
      res.status(404).json({ code: 'CAMPAIGN_NOT_FOUND', message: 'Campaign was not found.' })
      return
    }
    if (campaign.status !== 'DRAFT' || campaign.expiresAt <= new Date() || campaign.startsAt > new Date()) {
      res.status(409).json({ code: 'CAMPAIGN_NOT_DISPATCHABLE', message: 'Only a current, unexpired draft offer may be sent.' })
      return
    }
    const campaignCustomerWhere: Prisma.CustomerWhereInput = campaign.branchId
      ? { AND: [customerWhere, { branchId: campaign.branchId }] }
      : customerWhere
    const audience = await validateAudienceForDispatch(req, res, campaignCustomerWhere, companyId)
    if (!audience) return
    const actorId = (res.locals.authenticatedUser as AuthenticatedUser).id
    const recipients = audience.customerIds.flatMap(customerId => audience.channels.map(channel => ({
      campaignId: campaign.id,
      customerId,
      channel,
    })))
    await prisma.$transaction(async tx => {
      const claimed = await tx.offerCampaign.updateMany({
        where: { id: campaign.id, status: 'DRAFT', startsAt: { lte: new Date() }, expiresAt: { gt: new Date() } },
        data: { status: 'ACTIVE' },
      })
      if (claimed.count !== 1) throw new Error('Campaign was already dispatched or is no longer active.')
      await tx.campaignRecipient.createMany({ data: recipients, skipDuplicates: true })
      await tx.campaignAuditEvent.create({
        data: {
          campaignId: campaign.id,
          performedById: actorId,
          action: 'DISPATCH_QUEUED',
          details: { channels: audience.channels, recipientCount: audience.customerIds.length },
        },
      })
    })
    res.status(202).json({
      campaignId: campaign.id,
      status: 'QUEUED',
      recipientCount: audience.customerIds.length,
      messageCount: recipients.length,
      channels: audience.channels,
      message: 'Campaign queued for background delivery.',
    })
  } catch (error) {
    fail(next, error)
  }
})

campaignsRoutes.post('/:id/schedule', requirePermission('campaigns:send'), async (req, res, next) => {
  try {
    const where = tenantWhere(req, res, 'campaigns:send')
    if (!where) return
    const { companyId } = requestCompanyBranch(req)
    const campaign = await prisma.offerCampaign.findFirst({
      where: { AND: [where, { id: String(req.params.id), companyId }] },
      select: { id: true, status: true, startsAt: true, expiresAt: true, branchId: true },
    })
    if (!campaign) {
      res.status(404).json({ code: 'CAMPAIGN_NOT_FOUND', message: 'Campaign was not found.' })
      return
    }
    if (campaign.status !== 'DRAFT') {
      res.status(409).json({ code: 'CAMPAIGN_NOT_SCHEDULABLE', message: 'Only draft campaigns can be scheduled.' })
      return
    }
    const customerWhere = tenantCustomerWhere(req, res, 'campaigns:send')
    if (!customerWhere) return
    const campaignCustomerWhere: Prisma.CustomerWhereInput = campaign.branchId
      ? { AND: [customerWhere, { branchId: campaign.branchId }] }
      : customerWhere
    const audience = await validateAudienceForDispatch(req, res, campaignCustomerWhere, companyId)
    if (!audience) return
    const scheduledAt = typeof req.body?.scheduledAt === 'string' ? new Date(req.body.scheduledAt) : null
    if (!scheduledAt
        || Number.isNaN(scheduledAt.getTime())
        || scheduledAt <= new Date()
        || scheduledAt < campaign.startsAt
        || scheduledAt >= campaign.expiresAt) {
      res.status(400).json({ code: 'INVALID_SCHEDULE', message: 'Choose a future schedule time on or after the offer start and before expiry.' })
      return
    }
    const actorId = (res.locals.authenticatedUser as AuthenticatedUser).id
    const recipients = audience.customerIds.flatMap(customerId => audience.channels.map(channel => ({
      campaignId: campaign.id,
      customerId,
      channel,
    })))
    await prisma.$transaction(async tx => {
      const claimed = await tx.offerCampaign.updateMany({
        where: { id: campaign.id, status: 'DRAFT', expiresAt: { gt: new Date() } },
        data: { status: 'SCHEDULED', scheduledAt },
      })
      if (claimed.count !== 1) throw new Error('Campaign was already scheduled or has expired.')
      await tx.campaignRecipient.createMany({ data: recipients, skipDuplicates: true })
      await tx.campaignAuditEvent.create({
        data: {
          campaignId: campaign.id,
          performedById: actorId,
          action: 'SCHEDULED',
          details: { scheduledAt: scheduledAt.toISOString(), channels: audience.channels, recipientCount: audience.customerIds.length },
        },
      })
    })
    res.status(202).json({
      campaignId: campaign.id,
      status: 'SCHEDULED',
      scheduledAt,
      recipientCount: audience.customerIds.length,
      messageCount: recipients.length,
    })
  } catch (error) {
    fail(next, error)
  }
})

campaignsRoutes.post('/:id/cancel', requirePermission('campaigns:send'), async (req, res, next) => {
  try {
    const where = tenantWhere(req, res, 'campaigns:send')
    if (!where) return
    const { companyId } = requestCompanyBranch(req)
    const actorId = (res.locals.authenticatedUser as AuthenticatedUser).id
    const campaign = await prisma.$transaction(async tx => {
      const current = await tx.offerCampaign.findFirst({ where: { AND: [where, { id: String(req.params.id), companyId }] }, select: { id: true } })
      if (!current) return { kind: 'NOT_FOUND' as const }
      const updated = await tx.offerCampaign.updateMany({
        where: { id: current.id, status: { in: ['DRAFT', 'SCHEDULED'] } },
        data: { status: 'CANCELLED' },
      })
      if (!updated.count) return { kind: 'NOT_CANCELLABLE' as const }
      await tx.campaignRecipient.updateMany({
        where: { campaignId: current.id, status: 'QUEUED' },
        data: { status: 'CANCELLED', failureReason: 'Campaign cancelled before dispatch.' },
      })
      await tx.campaignAuditEvent.create({ data: { campaignId: current.id, performedById: actorId, action: 'CANCELLED' } })
      return { kind: 'CANCELLED' as const, campaign: await tx.offerCampaign.findUniqueOrThrow({ where: { id: current.id } }) }
    })
    if (campaign.kind === 'NOT_FOUND') {
      res.status(404).json({ code: 'CAMPAIGN_NOT_FOUND', message: 'Campaign was not found.' })
      return
    }
    if (campaign.kind === 'NOT_CANCELLABLE') {
      res.status(409).json({ code: 'CAMPAIGN_NOT_CANCELLABLE', message: 'Only draft or not-yet-dispatched scheduled campaigns can be cancelled.' })
      return
    }
    res.json(campaign.campaign)
  } catch (error) {
    fail(next, error)
  }
})

campaignsRoutes.post('/:id/retry', requirePermission('campaigns:send'), async (req, res, next) => {
  try {
    const where = tenantWhere(req, res, 'campaigns:send')
    if (!where) return
    const { companyId } = requestCompanyBranch(req)
    const campaign = await prisma.offerCampaign.findFirst({
      where: { AND: [where, { id: String(req.params.id), companyId }] },
      select: { id: true, status: true, expiresAt: true },
    })
    if (!campaign) {
      res.status(404).json({ code: 'CAMPAIGN_NOT_FOUND', message: 'Campaign was not found.' })
      return
    }
    if (campaign.status !== 'ACTIVE' || campaign.expiresAt <= new Date()) {
      res.status(409).json({ code: 'CAMPAIGN_NOT_RETRYABLE', message: 'Only an active and unexpired campaign may be retried.' })
      return
    }
    const failed = await prisma.campaignRecipient.findMany({
      where: {
        campaignId: campaign.id,
        status: 'FAILED',
        attemptCount: { lt: 5 },
        ...(Array.isArray(req.body?.recipientIds) ? { id: { in: req.body.recipientIds.filter((id: unknown): id is string => typeof id === 'string').slice(0, 5000) } } : {}),
      },
      select: {
        id: true, customerId: true, channel: true,
        customer: { select: { status: true, email: true, mobile: true } },
      },
      take: 5000,
    })
    const consents = await prisma.promotionalConsent.findMany({
      where: {
        companyId,
        customerId: { in: failed.map(recipient => recipient.customerId) },
        channel: { in: [...new Set(failed.map(recipient => recipient.channel))] },
        status: 'GRANTED',
      },
      select: { customerId: true, channel: true },
    })
    const allowed = new Set(consents.map(consent => `${consent.customerId}:${consent.channel}`))
    const eligible = failed.filter(recipient => !getCustomerExclusionReason(
      recipient.customer,
      allowed.has(`${recipient.customerId}:${recipient.channel}`),
      recipient.channel,
    ))
    const providers = getCampaignProviderAvailability()
    const unconfigured = [...new Set(eligible.map(recipient => recipient.channel))]
      .filter(channel => !providers[channel as keyof typeof providers])
    if (unconfigured.length) {
      res.status(503).json({ code: 'PROVIDER_NOT_CONFIGURED', message: 'No recipients were retried because their provider is not configured.', channels: unconfigured })
      return
    }
    const actorId = (res.locals.authenticatedUser as AuthenticatedUser).id
    const queuedCount = await prisma.$transaction(async tx => {
      const updated = await tx.campaignRecipient.updateMany({
        where: { id: { in: eligible.map(recipient => recipient.id) }, campaignId: campaign.id, status: 'FAILED', attemptCount: { lt: 5 } },
        data: { status: 'QUEUED', failureReason: null },
      })
      if (updated.count) {
        await tx.campaignAuditEvent.create({
          data: { campaignId: campaign.id, performedById: actorId, action: 'RETRY_QUEUED', details: { queuedCount: updated.count } },
        })
      }
      return updated.count
    })
    res.status(202).json({ campaignId: campaign.id, queuedCount, excludedCount: failed.length - eligible.length })
  } catch (error) {
    fail(next, error)
  }
})

campaignsRoutes.get('/:id/export', requirePermission('campaigns:export'), async (req, res, next) => {
  try {
    const where = tenantWhere(req, res, 'campaigns:export')
    if (!where) return
    const { companyId } = requestCompanyBranch(req)
    const campaign = await prisma.offerCampaign.findFirst({ where: { AND: [where, { id: String(req.params.id), companyId }] }, select: { id: true, title: true } })
    if (!campaign) {
      res.status(404).json({ code: 'CAMPAIGN_NOT_FOUND', message: 'Campaign was not found.' })
      return
    }
    const recipients = await prisma.campaignRecipient.findMany({
      where: { campaignId: campaign.id },
      select: { channel: true, status: true, providerId: true, attemptCount: true, sentAt: true, deliveredAt: true, failureReason: true },
      orderBy: { createdAt: 'asc' },
      take: 15000,
    })
    const escape = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""').replace(/[\r\n]+/g, ' ')}"`
    const csv = [
      ['channel', 'status', 'provider_message_id', 'attempts', 'sent_at', 'delivered_at', 'failure_reason'].join(','),
      ...recipients.map(row => [row.channel, row.status, row.providerId, row.attemptCount, row.sentAt?.toISOString(), row.deliveredAt?.toISOString(), row.failureReason].map(escape).join(',')),
    ].join('\r\n')
    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader('Content-Disposition', `attachment; filename="${campaign.id}-delivery-report.csv"`)
    res.send(csv)
  } catch (error) {
    fail(next, error)
  }
})
