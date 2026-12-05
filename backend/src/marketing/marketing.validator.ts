import { BadRequestError } from '../common/errors/app-error'
import type {
  LoyaltyAdjustmentInput,
  LoyaltyProgramConfigDto,
  CommunicationTemplateInput,
  AlertBroadcastInput,
  TemplateChannel,
  TemplateCategory,
} from './marketing.types'

export const validChannels: TemplateChannel[] = ['WHATSAPP', 'SMS', 'EMAIL']
export const validCategories: TemplateCategory[] = [
  'FESTIVAL',
  'BIRTHDAY',
  'ANNIVERSARY',
  'INVOICE',
  'PAYMENT_REMINDER',
  'LOYALTY',
  'GENERAL',
]

export function validateLoyaltyConfig(input: unknown): LoyaltyProgramConfigDto {
  if (!input || typeof input !== 'object') {
    throw new BadRequestError('Invalid loyalty config input.')
  }
  const data = input as Record<string, unknown>
  const result: LoyaltyProgramConfigDto = {}

  if (data.programName !== undefined) {
    if (typeof data.programName !== 'string' || !data.programName.trim()) {
      throw new BadRequestError('Program name must be a non-empty string.')
    }
    result.programName = data.programName.trim()
  }

  if (data.pointsPerRupee !== undefined) {
    const val = Number(data.pointsPerRupee)
    if (isNaN(val) || val <= 0) {
      throw new BadRequestError('pointsPerRupee must be a positive number.')
    }
    result.pointsPerRupee = val
  }

  if (data.rupeesPerPoint !== undefined) {
    const val = Number(data.rupeesPerPoint)
    if (isNaN(val) || val <= 0) {
      throw new BadRequestError('rupeesPerPoint must be a positive number.')
    }
    result.rupeesPerPoint = val
  }

  if (data.minPointsToRedeem !== undefined) {
    const val = parseInt(String(data.minPointsToRedeem), 10)
    if (isNaN(val) || val < 0) {
      throw new BadRequestError('minPointsToRedeem must be a non-negative integer.')
    }
    result.minPointsToRedeem = val
  }

  if (data.pointsExpiryDays !== undefined) {
    const val = parseInt(String(data.pointsExpiryDays), 10)
    if (isNaN(val) || val <= 0) {
      throw new BadRequestError('pointsExpiryDays must be a positive integer.')
    }
    result.pointsExpiryDays = val
  }

  if (data.silverThreshold !== undefined) {
    const val = Number(data.silverThreshold)
    if (isNaN(val) || val < 0) throw new BadRequestError('silverThreshold must be a non-negative number.')
    result.silverThreshold = val
  }
  if (data.goldThreshold !== undefined) {
    const val = Number(data.goldThreshold)
    if (isNaN(val) || val < 0) throw new BadRequestError('goldThreshold must be a non-negative number.')
    result.goldThreshold = val
  }
  if (data.platinumThreshold !== undefined) {
    const val = Number(data.platinumThreshold)
    if (isNaN(val) || val < 0) throw new BadRequestError('platinumThreshold must be a non-negative number.')
    result.platinumThreshold = val
  }

  if (data.bronzeMultiplier !== undefined) {
    const val = Number(data.bronzeMultiplier)
    if (isNaN(val) || val < 0.1) throw new BadRequestError('bronzeMultiplier must be at least 0.1.')
    result.bronzeMultiplier = val
  }
  if (data.silverMultiplier !== undefined) {
    const val = Number(data.silverMultiplier)
    if (isNaN(val) || val < 0.1) throw new BadRequestError('silverMultiplier must be at least 0.1.')
    result.silverMultiplier = val
  }
  if (data.goldMultiplier !== undefined) {
    const val = Number(data.goldMultiplier)
    if (isNaN(val) || val < 0.1) throw new BadRequestError('goldMultiplier must be at least 0.1.')
    result.goldMultiplier = val
  }
  if (data.platinumMultiplier !== undefined) {
    const val = Number(data.platinumMultiplier)
    if (isNaN(val) || val < 0.1) throw new BadRequestError('platinumMultiplier must be at least 0.1.')
    result.platinumMultiplier = val
  }

  if (data.allowPartialRedeem !== undefined) {
    result.allowPartialRedeem = Boolean(data.allowPartialRedeem)
  }

  if (data.status !== undefined) {
    const st = String(data.status).toUpperCase()
    if (!['ACTIVE', 'INACTIVE'].includes(st)) {
      throw new BadRequestError('Status must be ACTIVE or INACTIVE.')
    }
    result.status = st
  }

  return result
}

export function validateLoyaltyAdjustment(input: unknown): LoyaltyAdjustmentInput {
  if (!input || typeof input !== 'object') {
    throw new BadRequestError('Invalid adjustment payload.')
  }
  const data = input as Record<string, unknown>
  const customerId = typeof data.customerId === 'string' ? data.customerId.trim() : ''
  if (!customerId) {
    throw new BadRequestError('Customer ID is required.')
  }

  const adjustmentType = typeof data.adjustmentType === 'string' ? data.adjustmentType.toUpperCase() : ''
  if (adjustmentType !== 'CREDIT' && adjustmentType !== 'DEBIT') {
    throw new BadRequestError('adjustmentType must be CREDIT or DEBIT.')
  }

  const points = parseInt(String(data.points), 10)
  if (isNaN(points) || points <= 0) {
    throw new BadRequestError('Points must be a positive integer.')
  }

  const reason = typeof data.reason === 'string' ? data.reason.trim() : ''
  if (!reason) {
    throw new BadRequestError('Reason is required for loyalty adjustment.')
  }

  return {
    customerId,
    adjustmentType: adjustmentType as 'CREDIT' | 'DEBIT',
    points,
    reason,
    notes: typeof data.notes === 'string' ? data.notes.trim() : undefined,
  }
}

export function validateCommunicationTemplate(input: unknown): CommunicationTemplateInput {
  if (!input || typeof input !== 'object') {
    throw new BadRequestError('Invalid template payload.')
  }
  const data = input as Record<string, unknown>
  const name = typeof data.name === 'string' ? data.name.trim() : ''
  if (!name) {
    throw new BadRequestError('Template name is required.')
  }

  let channel: TemplateChannel = 'WHATSAPP'
  if (data.channel !== undefined && data.channel !== null && data.channel !== '') {
    const raw = typeof data.channel === 'string' ? (data.channel.toUpperCase() as TemplateChannel) : ''
    if (!validChannels.includes(raw as TemplateChannel)) {
      throw new BadRequestError(`Invalid channel. Allowed: ${validChannels.join(', ')}`)
    }
    channel = raw as TemplateChannel
  }

  const category = typeof data.category === 'string' ? (data.category.toUpperCase() as TemplateCategory) : ''
  if (!validCategories.includes(category as TemplateCategory)) {
    throw new BadRequestError(`Invalid category. Allowed: ${validCategories.join(', ')}`)
  }

  const body = typeof data.body === 'string' ? data.body.trim() : ''
  if (!body) {
    throw new BadRequestError('Template body text is required.')
  }

  const variables = Array.isArray(data.variables)
    ? data.variables.filter((v): v is string => typeof v === 'string')
    : []

  return {
    name,
    channel: channel as TemplateChannel,
    category: category as TemplateCategory,
    festivalName: typeof data.festivalName === 'string' ? data.festivalName.trim() : undefined,
    subject: typeof data.subject === 'string' ? data.subject.trim() : undefined,
    body,
    variables,
    dltTemplateId: typeof data.dltTemplateId === 'string' ? data.dltTemplateId.trim() : undefined,
    whatsappTemplateName: typeof data.whatsappTemplateName === 'string' ? data.whatsappTemplateName.trim() : undefined,
    status: data.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
  }
}

export function validateAlertBroadcast(input: unknown): AlertBroadcastInput {
  if (!input || typeof input !== 'object') {
    throw new BadRequestError('Invalid broadcast payload.')
  }
  const data = input as Record<string, unknown>

  const channel = typeof data.channel === 'string' ? (data.channel.toUpperCase() as TemplateChannel) : ''
  if (!validChannels.includes(channel as TemplateChannel)) {
    throw new BadRequestError(`Invalid broadcast channel. Allowed: ${validChannels.join(', ')}`)
  }

  const allowedFilters = [
    'ALL',
    'VIP',
    'BIRTHDAY_TODAY',
    'ANNIVERSARY_TODAY',
    'HIGH_SPENDERS',
    'INACTIVE',
    'INVOICE_RECENT',
    'PAYMENT_DUE',
  ]
  const audienceFilter = typeof data.audienceFilter === 'string' ? data.audienceFilter.toUpperCase() : 'ALL'
  if (!allowedFilters.includes(audienceFilter)) {
    throw new BadRequestError(`Invalid audience filter. Allowed: ${allowedFilters.join(', ')}`)
  }

  return {
    channel: channel as TemplateChannel,
    audienceFilter: audienceFilter as AlertBroadcastInput['audienceFilter'],
    templateId: typeof data.templateId === 'string' ? data.templateId.trim() : undefined,
    festivalName: typeof data.festivalName === 'string' ? data.festivalName.trim() : undefined,
    customMessage: typeof data.customMessage === 'string' ? data.customMessage.trim() : undefined,
    scheduleAt: typeof data.scheduleAt === 'string' ? data.scheduleAt.trim() : undefined,
  }
}
