export const campaignOfferTypes = [
  'PERCENTAGE_DISCOUNT',
  'FIXED_DISCOUNT',
  'MAKING_CHARGE_DISCOUNT',
  'EXCHANGE_OFFER',
  'NEW_COLLECTION',
  'FESTIVAL_OFFER',
  'CUSTOM_OFFER',
] as const

export const campaignChannels = ['WHATSAPP', 'SMS', 'EMAIL'] as const

export interface CampaignInput {
  title: string
  description: string
  imageUrl?: string
  offerType: typeof campaignOfferTypes[number]
  discountValue?: number
  startsAt: string
  expiresAt: string
  applicableItems: string[]
  minimumPurchase?: number
  terms?: string
}

export function parseCampaignInput(value: unknown): CampaignInput | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const input = value as Record<string, unknown>
  if (typeof input.title !== 'string' || input.title.trim().length < 3 || input.title.trim().length > 120 || /[\r\n]/.test(input.title)) return null
  if (typeof input.description !== 'string' || input.description.trim().length < 3 || input.description.trim().length > 5000) return null
  if (input.imageUrl !== undefined) {
    if (typeof input.imageUrl !== 'string') return null
    const urls = input.imageUrl.split(',').map(u => u.trim()).filter(Boolean)
    if (!urls.length || urls.length > 20 || urls.some(u => !/^\/uploads\/campaigns\/[0-9a-f-]{36}\.(?:png|jpg|webp)$/i.test(u))) {
      return null
    }
  }
  if (typeof input.offerType !== 'string' || !campaignOfferTypes.includes(input.offerType as typeof campaignOfferTypes[number])) return null
  if (input.discountValue !== undefined && (typeof input.discountValue !== 'number' || !Number.isFinite(input.discountValue) || input.discountValue <= 0)) return null
  if (['PERCENTAGE_DISCOUNT', 'MAKING_CHARGE_DISCOUNT'].includes(input.offerType)
      && (typeof input.discountValue !== 'number' || input.discountValue > 100)) return null
  if (['FIXED_DISCOUNT'].includes(input.offerType) && typeof input.discountValue !== 'number') return null
  if (typeof input.startsAt !== 'string' || Number.isNaN(Date.parse(input.startsAt))) return null
  if (typeof input.expiresAt !== 'string' || Number.isNaN(Date.parse(input.expiresAt))) return null
  if (new Date(input.expiresAt) <= new Date(input.startsAt)) return null
  if (input.applicableItems !== undefined
      && (!Array.isArray(input.applicableItems)
        || input.applicableItems.length > 100
        || input.applicableItems.some(item => typeof item !== 'string' || item.trim().length > 100))) return null
  if (input.minimumPurchase !== undefined
      && (typeof input.minimumPurchase !== 'number' || !Number.isFinite(input.minimumPurchase) || input.minimumPurchase < 0)) return null
  if (input.terms !== undefined && (typeof input.terms !== 'string' || input.terms.length > 5000)) return null

  return {
    title: input.title.trim(),
    description: input.description.trim(),
    ...(typeof input.imageUrl === 'string' ? { imageUrl: input.imageUrl } : {}),
    offerType: input.offerType as CampaignInput['offerType'],
    ...(typeof input.discountValue === 'number' ? { discountValue: input.discountValue } : {}),
    startsAt: input.startsAt,
    expiresAt: input.expiresAt,
    applicableItems: Array.isArray(input.applicableItems) ? input.applicableItems.map(item => (item as string).trim()).filter(Boolean) : [],
    ...(typeof input.minimumPurchase === 'number' ? { minimumPurchase: input.minimumPurchase } : {}),
    ...(typeof input.terms === 'string' ? { terms: input.terms.trim() } : {}),
  }
}

export function validatePoster(mimetype: string, buffer: Buffer): string | null {
  if (buffer.length > 5 * 1024 * 1024) return null
  if (mimetype === 'image/png'
      && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return '.png'
  if (mimetype === 'image/jpeg'
      && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return '.jpg'
  if (mimetype === 'image/webp'
      && buffer.toString('ascii', 0, 4) === 'RIFF'
      && buffer.toString('ascii', 8, 12) === 'WEBP') return '.webp'
  return null
}

export function getCustomerExclusionReason(customer: {
  status: string
  email: string | null
  mobile: string
}, consented: boolean, channel: string): string | null {
  if (customer.status !== 'ACTIVE') return 'Customer is inactive'
  if (!consented) return 'Promotional consent is not recorded for this channel'
  if (channel === 'EMAIL' && !customer.email) return 'Customer has no email address'
  if (channel !== 'EMAIL' && !customer.mobile) return 'Customer has no mobile number'
  if (channel !== 'EMAIL') {
    const digits = customer.mobile.replace(/\D/g, '')
    if (digits.length < 10 || digits.length > 15) return 'Customer mobile number is invalid'
  }
  return null
}
