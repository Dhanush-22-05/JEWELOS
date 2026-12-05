import { apiClient } from './apiClient'

export type CampaignChannel = 'WHATSAPP' | 'SMS' | 'EMAIL'
export type CampaignOfferType =
  | 'PERCENTAGE_DISCOUNT'
  | 'FIXED_DISCOUNT'
  | 'MAKING_CHARGE_DISCOUNT'
  | 'EXCHANGE_OFFER'
  | 'NEW_COLLECTION'
  | 'FESTIVAL_OFFER'
  | 'CUSTOM_OFFER'

export interface CampaignContext {
  companies: Array<{ id: string; name: string }>
  companyWideCompanies: string[]
  branches: Array<{ companyId: string; branchId: string; name: string }>
  providers: Record<CampaignChannel, boolean>
}

export interface Campaign {
  id: string
  companyId: string
  branchId: string | null
  title: string
  description: string
  imageUrl: string | null
  offerType: CampaignOfferType
  discountValue: number | null
  startsAt: string
  expiresAt: string
  applicableItems: string[]
  minimumPurchase: number | null
  terms: string | null
  status: 'DRAFT' | 'SCHEDULED' | 'ACTIVE' | 'EXPIRED' | 'CANCELLED'
  scheduledAt: string | null
  createdAt: string
  updatedAt: string
  _count?: { recipients: number }
}

export interface CampaignInput {
  companyId: string
  branchId?: string
  title: string
  description: string
  imageUrl?: string
  offerType: CampaignOfferType
  discountValue?: number
  startsAt: string
  expiresAt: string
  applicableItems: string[]
  minimumPurchase?: number
  terms?: string
}

export interface CampaignAudience {
  customers: Array<{
    id: string
    name: string
    city: string | null
    state: string | null
    loyaltyPoints: number
    eligible: boolean
    exclusionReason: string | null
  }>
  eligibleCount: number
  eligibleCustomerIds: string[]
  excludedCount: number
  excludedReasons: Record<string, number>
  page: number
  pageSize: number
  total: number
  truncated: boolean
  channel: CampaignChannel
}

export interface CampaignAnalytics {
  totalCampaigns: number
  activeOffers: number
  scheduledCampaigns: number
  totalEligibleRecipients: number
  sent: number
  delivered: number
  failed: number
  excluded: number
  deliveryRate: number | null
  clicked: number | null
  redeemed: number | null
  byChannel: Array<{ channel: CampaignChannel; status: string; _count: { _all: number } }>
  note: string
}

export interface CampaignDelivery {
  id: string
  channel: CampaignChannel
  status: string
  providerId: string | null
  attemptCount: number
  lastAttemptAt: string | null
  sentAt: string | null
  deliveredAt: string | null
  clickedAt: string | null
  failureReason: string | null
  attempts: Array<{ attemptNumber: number; status: string; providerId: string | null; error: string | null; attemptedAt: string; completedAt: string | null }>
  customer: { id: string; firstName: string; lastName: string }
}

const base = '/campaigns'

export const campaignApi = {
  context: () => apiClient.get<CampaignContext>(`${base}/context`),
  list: (params: Record<string, string>) => apiClient.get<{ campaigns: Campaign[]; total: number; page: number; pageSize: number }>(base, params),
  analytics: (params: Record<string, string>) => apiClient.get<CampaignAnalytics>(`${base}/analytics`, params),
  audience: (params: Record<string, string>) => apiClient.get<CampaignAudience>(`${base}/audience`, params),
  create: (input: CampaignInput) => apiClient.post<Campaign>(base, input),
  update: (id: string, input: CampaignInput) => apiClient.patch<Campaign>(`${base}/${id}`, input),
  delete: (id: string, companyId: string, branchId?: string) =>
    apiClient.delete<{ success: boolean; message: string }>(`${base}/${id}?${new URLSearchParams({ companyId, ...(branchId ? { branchId } : {}) }).toString()}`),
  upload: (companyId: string, branchId: string | undefined, file: File) => {
    const form = new FormData()
    form.append('image', file)
    form.append('companyId', companyId)
    if (branchId) form.append('branchId', branchId)
    return apiClient.postForm<{ imageUrl: string }>(`${base}/upload`, form)
  },
  updateConsent: (
    companyId: string,
    branchId: string | undefined,
    customerId: string,
    channel: CampaignChannel,
    status: 'GRANTED' | 'REVOKED',
    source: string,
  ) => apiClient.put<{ id: string; status: string }>(`${base}/consent/${customerId}/${channel}`, {
    companyId, branchId, status, source,
  }),
  dispatch: (id: string, companyId: string, branchId: string | undefined, channels: CampaignChannel[], customerIds: string[]) =>
    apiClient.post(`${base}/${id}/dispatch`, { companyId, branchId, channels, customerIds }),
  schedule: (id: string, companyId: string, branchId: string | undefined, channels: CampaignChannel[], customerIds: string[], scheduledAt: string) =>
    apiClient.post(`${base}/${id}/schedule`, { companyId, branchId, channels, customerIds, scheduledAt }),
  deliveries: (id: string, params: Record<string, string>) =>
    apiClient.get<{ deliveries: CampaignDelivery[]; total: number; page: number; pageSize: number }>(`${base}/${id}/deliveries`, params),
  retry: (id: string, companyId: string, branchId?: string) =>
    apiClient.post<{ queuedCount: number; excludedCount: number }>(`${base}/${id}/retry`, { companyId, branchId }),
  cancel: (id: string, companyId: string, branchId?: string) =>
    apiClient.post<Campaign>(`${base}/${id}/cancel`, { companyId, branchId }),
  publicOffer: (token: string) => apiClient.get<{
    title: string
    description: string
    imageUrl: string | null
    offerType: CampaignOfferType
    discountValue: number | null
    startsAt: string
    expiresAt: string
    applicableItems: string[]
    minimumPurchase: number | null
    terms: string | null
  }>(`${base}/public/${token}`),
  trackClick: (campaignToken: string, recipientId: string, signature: string) => apiClient.post<{ tracked: boolean }>(`${base}/public/click`, { campaignToken, recipientId, signature }),
  unsubscribe: (recipientId: string, signature: string) => apiClient.post<{ unsubscribed: boolean; channel: CampaignChannel }>(`${base}/public/unsubscribe`, { recipientId, signature }),
}
