import { createHmac } from 'node:crypto'
import nodemailer from 'nodemailer'
import { prisma } from '../lib/prisma'

export type CampaignDeliveryChannel = 'WHATSAPP' | 'SMS' | 'EMAIL'
export type CampaignProviders = Record<CampaignDeliveryChannel, boolean>

export class CampaignDeliveryError extends Error {
  constructor(message: string, readonly retryable = false, readonly ambiguous = false) {
    super(message)
    this.name = 'CampaignDeliveryError'
  }
}

function isValidPublicBaseUrl(value?: string) {
  if (!value) return false
  try {
    const url = new URL(value)
    const localDevelopmentUrl = process.env.NODE_ENV !== 'production'
      && ['localhost', '127.0.0.1'].includes(url.hostname)
      && url.protocol === 'http:'
    return !url.username && !url.password && (url.protocol === 'https:' || localDevelopmentUrl)
  } catch {
    return false
  }
}

export function getCampaignProviderAvailability(): CampaignProviders {
  const smtpPassword = process.env.SMTP_PASSWORD || process.env.SMTP_PASS
  const email = Boolean(
    process.env.SMTP_HOST?.trim()
    && process.env.SMTP_PORT?.trim()
    && (process.env.SMTP_USER || process.env.SMTP_USERNAME || process.env.GMAIL_USER)
    && smtpPassword
    && process.env.EMAIL_FROM?.trim()
    && isValidPublicBaseUrl(process.env.PUBLIC_APP_URL)
    && isValidPublicBaseUrl(process.env.PUBLIC_API_URL)
    && process.env.CAMPAIGN_LINK_SECRET
    && Buffer.byteLength(process.env.CAMPAIGN_LINK_SECRET, 'utf8') >= 32
    && process.env.CAMPAIGN_UNSUBSCRIBE_SECRET
    && Buffer.byteLength(process.env.CAMPAIGN_UNSUBSCRIBE_SECRET, 'utf8') >= 32,
  )
  const whatsapp = Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN?.trim()
    && /^\d+$/.test(process.env.WHATSAPP_PHONE_NUMBER_ID ?? '')
    && process.env.WHATSAPP_TEMPLATE_NAME?.trim()
    && isValidPublicBaseUrl(process.env.PUBLIC_APP_URL)
    && isValidPublicBaseUrl(process.env.PUBLIC_API_URL)
    && process.env.CAMPAIGN_LINK_SECRET
    && Buffer.byteLength(process.env.CAMPAIGN_LINK_SECRET, 'utf8') >= 32
    && process.env.WHATSAPP_APP_SECRET?.trim()
    && process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim(),
  )
  const smsUrl = process.env.SMS_PROVIDER_URL?.trim()
  let smsHttps = false
  if (smsUrl) {
    try {
      smsHttps = new URL(smsUrl).protocol === 'https:'
    } catch {
      smsHttps = false
    }
  }
  const sms = Boolean(
    smsHttps
    && process.env.SMS_PROVIDER_TOKEN?.trim()
    && process.env.SMS_DLT_ENTITY_ID?.trim()
    && process.env.SMS_DLT_TEMPLATE_ID?.trim()
    && process.env.SMS_SENDER_ID?.trim()
    && isValidPublicBaseUrl(process.env.PUBLIC_APP_URL)
    && process.env.CAMPAIGN_LINK_SECRET
    && Buffer.byteLength(process.env.CAMPAIGN_LINK_SECRET, 'utf8') >= 32,
  )
  return { WHATSAPP: whatsapp, SMS: sms, EMAIL: email }
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character] ?? character)
}

export function createCampaignLinkSignature(recipientId: string) {
  const secret = process.env.CAMPAIGN_LINK_SECRET
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new CampaignDeliveryError('Campaign link signing is not configured.')
  }
  return createHmac('sha256', secret).update(recipientId).digest('base64url')
}

function getUnsubscribeToken(consentId: string) {
  const secret = process.env.CAMPAIGN_UNSUBSCRIBE_SECRET
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new CampaignDeliveryError('Email unsubscribe signing is not configured.')
  }
  const signature = createHmac('sha256', secret).update(consentId).digest('base64url')
  return `${consentId}.${signature}`
}

function formatMobile(value: string) {
  const digits = value.replace(/\D/g, '')
  if (digits.length === 10) return `91${digits}`
  if (digits.length >= 11 && digits.length <= 15) return digits
  throw new CampaignDeliveryError('Customer mobile number is not valid for this provider.')
}

async function sendEmail(recipient: {
  id: string
  customerId: string
  channel: string
  campaign: {
    id: string
    companyId: string
    title: string
    description: string
    imageUrl: string | null
    expiresAt: Date
    terms: string | null
    publicToken: string
  }
  customer: { email: string | null }
}): Promise<string | null> {
  const host = process.env.SMTP_HOST?.trim()
  const port = Number(process.env.SMTP_PORT)
  const user = process.env.SMTP_USER || process.env.SMTP_USERNAME || process.env.GMAIL_USER || ''
  const password = process.env.SMTP_PASSWORD || process.env.SMTP_PASS || ''
  const from = process.env.EMAIL_FROM?.trim()
  if (!host || !Number.isInteger(port) || !user || !password || !from || !recipient.customer.email) {
    throw new CampaignDeliveryError('SMTP campaign email provider is not configured or the customer has no email address.')
  }
  const consent = await prisma.promotionalConsent.findUnique({
    where: {
      companyId_customerId_channel: {
        companyId: recipient.campaign.companyId,
        customerId: recipient.customerId,
        channel: 'EMAIL',
      },
    },
    select: { id: true, status: true },
  })
  if (consent?.status !== 'GRANTED') {
    await prisma.campaignRecipient.update({
      where: { id: recipient.id },
      data: { status: 'EXCLUDED', failureReason: 'Email promotional consent was withdrawn before dispatch.' },
    })
    return null
  }
  const offerUrl = `${process.env.PUBLIC_APP_URL!.replace(/\/+$/, '')}/offer/${recipient.campaign.publicToken}?recipientId=${encodeURIComponent(recipient.id)}&signature=${encodeURIComponent(createCampaignLinkSignature(recipient.id))}`
  const unsubscribeUrl = `${process.env.PUBLIC_API_URL!.replace(/\/+$/, '')}/api/v1/campaigns/unsubscribe/${getUnsubscribeToken(consent.id)}`
  const rawImages = recipient.campaign.imageUrl ? recipient.campaign.imageUrl.split(',').map(u => u.trim()).filter(Boolean) : []
  const imageUrls = rawImages.map(url => new URL(url, process.env.PUBLIC_API_URL).toString())
  const imageUrl = imageUrls[0]
  const expiry = recipient.campaign.expiresAt.toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })
  const title = escapeHtml(recipient.campaign.title)
  const description = escapeHtml(recipient.campaign.description)
  const terms = recipient.campaign.terms ? escapeHtml(recipient.campaign.terms) : ''
  const text = `${recipient.campaign.title}\n\n${recipient.campaign.description}\n\nOffer ends: ${expiry}\n${terms ? `\nTerms: ${recipient.campaign.terms}\n` : ''}\nView offer: ${offerUrl}\n\nUnsubscribe from promotional email: ${unsubscribeUrl}`
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass: password },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  })
  try {
    const imagesHtml = imageUrls.map(url => `<img src="${escapeHtml(url)}" alt="${title}" style="max-width:100%;border-radius:6px;margin:8px 0;display:block">`).join('')
    const info = await transporter.sendMail({
      from,
      to: recipient.customer.email,
      subject: recipient.campaign.title,
      text,
      html: `<div style="font-family:Arial,sans-serif;max-width:640px;margin:auto;color:#242424"><h1>${title}</h1>${imagesHtml}<p>${description.replace(/\r?\n/g, '<br>')}</p><p>Offer ends: <strong>${expiry}</strong></p>${terms ? `<p>${terms}</p>` : ''}<p><a href="${escapeHtml(offerUrl)}">View offer</a></p><hr><p style="font-size:12px">Promotional email from JewelOS. <a href="${escapeHtml(unsubscribeUrl)}">Unsubscribe</a></p></div>`,
      headers: {
        'List-Unsubscribe': `<${unsubscribeUrl}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    })
    if (!info.accepted.some(address => String(address).toLowerCase() === recipient.customer.email!.toLowerCase())) {
      throw new CampaignDeliveryError('The SMTP server did not accept the recipient address.')
    }
    await prisma.campaignRecipient.update({
      where: { id: recipient.id },
      data: { status: 'SENT', providerId: info.messageId, sentAt: new Date(), failureReason: null },
    })
    return info.messageId
  } catch (error) {
    if (error instanceof CampaignDeliveryError) throw error
    throw new CampaignDeliveryError('SMTP delivery failed; provider acceptance could not be confirmed.', false, true)
  } finally {
    transporter.close()
  }
}

async function sendWhatsApp(recipient: {
  id: string
  customerId: string
  campaign: {
    companyId: string
    title: string
    description: string
    imageUrl: string | null
    expiresAt: Date
    publicToken: string
  }
  customer: { mobile: string }
}): Promise<string | null> {
  const token = process.env.WHATSAPP_ACCESS_TOKEN
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID
  const templateName = process.env.WHATSAPP_TEMPLATE_NAME
  if (!token || !phoneNumberId || !templateName) throw new CampaignDeliveryError('Approved WhatsApp Business template provider is not configured.')
  const consent = await prisma.promotionalConsent.findUnique({
    where: {
      companyId_customerId_channel: {
        companyId: recipient.campaign.companyId,
        customerId: recipient.customerId,
        channel: 'WHATSAPP',
      },
    },
    select: { status: true },
  })
  if (consent?.status !== 'GRANTED') {
    await prisma.campaignRecipient.update({
      where: { id: recipient.id },
      data: { status: 'EXCLUDED', failureReason: 'WhatsApp promotional consent was withdrawn before dispatch.' },
    })
    return null
  }
  const offerUrl = `${process.env.PUBLIC_APP_URL!.replace(/\/+$/, '')}/offer/${recipient.campaign.publicToken}?recipientId=${encodeURIComponent(recipient.id)}&signature=${encodeURIComponent(createCampaignLinkSignature(recipient.id))}`
  const expiry = recipient.campaign.expiresAt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
  const components = []
  const primaryImageUrl = recipient.campaign.imageUrl ? recipient.campaign.imageUrl.split(',')[0]?.trim() : null
  if (primaryImageUrl) {
    components.push({
      type: 'header',
      parameters: [{ type: 'image', image: { link: new URL(primaryImageUrl, process.env.PUBLIC_API_URL).toString() } }],
    })
  }
  components.push({
    type: 'body',
    parameters: [
      { type: 'text', text: recipient.campaign.title },
      { type: 'text', text: recipient.campaign.description.slice(0, 900) },
      { type: 'text', text: expiry },
      { type: 'text', text: offerUrl },
    ],
  })
  const version = process.env.WHATSAPP_GRAPH_API_VERSION || 'v23.0'
  const response = await fetch(`https://graph.facebook.com/${version}/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: formatMobile(recipient.customer.mobile),
      type: 'template',
      template: {
        name: templateName,
        language: { code: process.env.WHATSAPP_TEMPLATE_LANGUAGE || 'en' },
        components,
      },
    }),
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) {
    if (response.status >= 500) throw new CampaignDeliveryError('WhatsApp provider returned a server error; delivery state is uncertain.', false, true)
    throw new CampaignDeliveryError(`WhatsApp provider rejected the message (HTTP ${response.status}).`)
  }
  const body = await response.json() as { messages?: Array<{ id?: string }> }
  const providerId = body.messages?.[0]?.id
  if (!providerId) throw new CampaignDeliveryError('WhatsApp provider response did not include a message identifier.', false, true)
  await prisma.campaignRecipient.update({
    where: { id: recipient.id },
    data: { status: 'SENT', providerId, sentAt: new Date(), failureReason: null },
  })
  return providerId
}

async function sendSms(recipient: {
  id: string
  customerId: string
  campaign: {
    companyId: string
    title: string
    expiresAt: Date
    publicToken: string
  }
  customer: { mobile: string }
}): Promise<string | null> {
  const url = process.env.SMS_PROVIDER_URL
  const token = process.env.SMS_PROVIDER_TOKEN
  const entityId = process.env.SMS_DLT_ENTITY_ID
  const templateId = process.env.SMS_DLT_TEMPLATE_ID
  const senderId = process.env.SMS_SENDER_ID
  if (!url || !token || !entityId || !templateId || !senderId) {
    throw new CampaignDeliveryError('DLT-registered SMS provider is not configured.')
  }
  const consent = await prisma.promotionalConsent.findUnique({
    where: {
      companyId_customerId_channel: {
        companyId: recipient.campaign.companyId,
        customerId: recipient.customerId,
        channel: 'SMS',
      },
    },
    select: { status: true },
  })
  if (consent?.status !== 'GRANTED') {
    await prisma.campaignRecipient.update({
      where: { id: recipient.id },
      data: { status: 'EXCLUDED', failureReason: 'SMS promotional consent was withdrawn before dispatch.' },
    })
    return null
  }
  const offerUrl = `${process.env.PUBLIC_APP_URL!.replace(/\/+$/, '')}/offer/${recipient.campaign.publicToken}?recipientId=${encodeURIComponent(recipient.id)}&signature=${encodeURIComponent(createCampaignLinkSignature(recipient.id))}`
  const expiry = recipient.campaign.expiresAt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
  const message = `${recipient.campaign.title}. Offer ends ${expiry}. Details: ${offerUrl}`
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'X-DLT-Entity-Id': entityId,
      'X-DLT-Template-Id': templateId,
    },
    body: JSON.stringify({
      senderId,
      recipient: formatMobile(recipient.customer.mobile),
      message,
      entityId,
      templateId,
    }),
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) {
    if (response.status >= 500) throw new CampaignDeliveryError('SMS provider returned a server error; delivery state is uncertain.', false, true)
    throw new CampaignDeliveryError(`SMS provider rejected the message (HTTP ${response.status}).`)
  }
  const body = await response.json() as { messageId?: string; id?: string }
  const providerId = body.messageId || body.id
  if (!providerId) throw new CampaignDeliveryError('SMS provider response did not include a message identifier.', false, true)
  await prisma.campaignRecipient.update({
    where: { id: recipient.id },
    data: { status: 'SENT', providerId, sentAt: new Date(), failureReason: null },
  })
  return providerId
}

export async function deliverCampaignRecipient(recipientId: string) {
  const pending = await prisma.campaignRecipient.findUnique({
    where: { id: recipientId },
    select: { channel: true, status: true },
  })
  if (!pending || pending.status !== 'QUEUED') return
  const now = new Date()
  const reserved = await prisma.$transaction(async tx => {
    await tx.campaignProviderThrottle.upsert({
      where: { channel: pending.channel },
      create: { channel: pending.channel, nextSendAt: now },
      update: {},
    })
    const slot = await tx.campaignProviderThrottle.updateMany({
      where: { channel: pending.channel, nextSendAt: { lte: now } },
      data: { nextSendAt: new Date(now.getTime() + 1000) },
    })
    return slot.count === 1
  })
  if (!reserved) return
  const claimed = await prisma.campaignRecipient.updateMany({
    where: { id: recipientId, status: 'QUEUED', attemptCount: { lt: 5 } },
    data: { status: 'SENDING', attemptCount: { increment: 1 }, lastAttemptAt: new Date(), failureReason: null },
  })
  if (claimed.count !== 1) return
  const recipient = await prisma.campaignRecipient.findUnique({
    where: { id: recipientId },
    include: {
      campaign: true,
      customer: { select: { email: true, mobile: true } },
    },
  })
  if (!recipient) return
  const dispatchTime = new Date()
  if (recipient.campaign.status !== 'ACTIVE'
      || recipient.campaign.startsAt > dispatchTime
      || recipient.campaign.expiresAt <= dispatchTime) {
    await prisma.campaignRecipient.update({
      where: { id: recipient.id },
      data: { status: 'EXCLUDED', failureReason: 'Offer is not active or has expired.' },
    })
    return
  }
  const attempt = await prisma.campaignDeliveryAttempt.create({
    data: { recipientId: recipient.id, attemptNumber: recipient.attemptCount, status: 'SENDING' },
  })
  try {
    let providerId: string | null
    if (recipient.channel === 'EMAIL') providerId = await sendEmail(recipient)
    else if (recipient.channel === 'WHATSAPP') providerId = await sendWhatsApp(recipient)
    else if (recipient.channel === 'SMS') providerId = await sendSms(recipient)
    else throw new CampaignDeliveryError('Unsupported campaign channel.')
    await prisma.campaignDeliveryAttempt.update({
      where: { id: attempt.id },
      data: {
        status: providerId ? 'SENT' : 'EXCLUDED',
        providerId,
        ...(providerId ? { completedAt: new Date() } : { error: 'Promotional consent was withdrawn before delivery.', completedAt: new Date() }),
      },
    })
  } catch (error) {
    const deliveryError = error instanceof CampaignDeliveryError
      ? error
      : new CampaignDeliveryError('Unexpected provider error; delivery state is uncertain.', false, true)
    await prisma.campaignRecipient.update({
      where: { id: recipient.id },
      data: {
        status: deliveryError.ambiguous ? 'UNKNOWN' : 'FAILED',
        failureReason: deliveryError.message,
      },
    })
    await prisma.campaignDeliveryAttempt.update({
      where: { id: attempt.id },
      data: {
        status: deliveryError.ambiguous ? 'UNKNOWN' : 'FAILED',
        error: deliveryError.message,
        completedAt: new Date(),
      },
    })
  }
}

export async function processCampaignQueue(now = new Date()) {
  const staleAt = new Date(now.getTime() - 60_000)
  await prisma.campaignRecipient.updateMany({
    where: { status: 'SENDING', updatedAt: { lte: staleAt } },
    data: { status: 'UNKNOWN', failureReason: 'Delivery worker restarted during an attempt; automatic retry was blocked to prevent duplicate messages.' },
  })
  await prisma.campaignDeliveryAttempt.updateMany({
    where: { status: 'SENDING', attemptedAt: { lte: staleAt }, recipient: { status: 'UNKNOWN' } },
    data: { status: 'UNKNOWN', error: 'Worker interrupted during provider delivery; automatic retry was blocked.', completedAt: now },
  })
  const dueCampaigns = await prisma.offerCampaign.findMany({
    where: { status: 'SCHEDULED', scheduledAt: { lte: now } },
    select: { id: true, startsAt: true, expiresAt: true },
    take: 100,
  })
  for (const campaign of dueCampaigns) {
    if (campaign.expiresAt <= now) {
      await prisma.offerCampaign.updateMany({ where: { id: campaign.id, status: 'SCHEDULED' }, data: { status: 'EXPIRED' } })
      await prisma.campaignRecipient.updateMany({
        where: { campaignId: campaign.id, status: 'QUEUED' },
        data: { status: 'EXCLUDED', failureReason: 'Offer expired before its scheduled dispatch.' },
      })
    } else if (campaign.startsAt <= now) {
      await prisma.$transaction(async tx => {
        const changed = await tx.offerCampaign.updateMany({
          where: { id: campaign.id, status: 'SCHEDULED', scheduledAt: { lte: now }, expiresAt: { gt: now } },
          data: { status: 'ACTIVE' },
        })
        if (changed.count) {
          await tx.campaignAuditEvent.create({ data: { campaignId: campaign.id, action: 'DISPATCH_STARTED' } })
        }
      })
    }
  }
  await prisma.offerCampaign.updateMany({
    where: { status: 'ACTIVE', expiresAt: { lte: now } },
    data: { status: 'EXPIRED' },
  })
  const queued = await prisma.campaignRecipient.findMany({
    where: {
      status: 'QUEUED',
      attemptCount: { lt: 5 },
      campaign: { status: 'ACTIVE', startsAt: { lte: now }, expiresAt: { gt: now } },
    },
    select: { id: true },
    orderBy: { createdAt: 'asc' },
    take: 10,
  })
  for (const recipient of queued) await deliverCampaignRecipient(recipient.id)
}

export function startCampaignWorker() {
  let running = false
  const timer = setInterval(() => {
    if (running) return
    running = true
    void processCampaignQueue()
      .catch(error => console.error('Campaign queue processing failed:', error instanceof Error ? error.message : 'Unknown error'))
      .finally(() => { running = false })
  }, 1000)
  timer.unref()
  return () => clearInterval(timer)
}
