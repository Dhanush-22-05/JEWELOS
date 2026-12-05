import { apiClient } from './apiClient'
import type {
  CampaignChannel,
  CampaignOfferType,
  Campaign,
  CampaignInput,
  CampaignRecipient,
  CampaignContext,
} from './campaignApi'

export type LoyaltyTier = 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM'

export interface LoyaltyProgramConfig {
  id: string
  companyId: string
  programName: string
  pointsPerRupee: number
  rupeesPerPoint: number
  minPointsToRedeem: number
  maxPointsPerInvoice: number | null
  pointsExpiryDays: number
  silverThreshold: number
  goldThreshold: number
  platinumThreshold: number
  bronzeMultiplier: number
  silverMultiplier: number
  goldMultiplier: number
  platinumMultiplier: number
  allowPartialRedeem: boolean
  status: 'ACTIVE' | 'INACTIVE'
  createdAt: string
  updatedAt: string
}

export interface LoyaltyMemberItem {
  id: string
  firstName: string
  lastName: string
  mobile: string
  email: string | null
  city: string | null
  loyaltyPoints: number
  tier: LoyaltyTier
  tierMultiplier: number
  lifetimeSpend: number
  invoiceCount: number
  lastPurchase: string | null
  createdAt: string
}

export interface LoyaltySummary {
  programName: string
  pointsPerRupee: number
  rupeesPerPoint: number
  minPointsToRedeem: number
  totalPointsInCirculation: number
  totalMembers: number
  pointsEarnedThisMonth: number
  pointsRedeemedThisMonth: number
  totalRupeesRedeemed: number
  tierDistribution: {
    bronze: number
    silver: number
    gold: number
    platinum: number
  }
  recentTransactions: Array<{
    id: string
    transactionType: string
    points: number
    balanceAfter: number
    rupeesValue: number | null
    referenceNo: string | null
    reason: string | null
    customerName: string
    customerMobile: string
    createdAt: string
  }>
}

export interface LoyaltyTransactionItem {
  id: string
  customerId: string
  customerName: string
  customerMobile: string
  invoiceNumber: string | null
  transactionType: string
  points: number
  balanceAfter: number
  rupeesValue: number | null
  referenceNo: string | null
  reason: string | null
  createdAt: string
}

export interface CommunicationTemplate {
  id: string
  companyId: string
  branchId: string | null
  name: string
  channel: 'WHATSAPP' | 'SMS' | 'EMAIL'
  category: 'FESTIVAL' | 'BIRTHDAY' | 'ANNIVERSARY' | 'INVOICE' | 'PAYMENT_REMINDER' | 'LOYALTY' | 'GENERAL'
  festivalName: string | null
  subject: string | null
  body: string
  variables: string[]
  dltTemplateId: string | null
  whatsappTemplateName: string | null
  status: 'ACTIVE' | 'INACTIVE'
  createdAt: string
  updatedAt: string
}

export interface ProviderStatus {
  channel: 'WHATSAPP' | 'SMS' | 'EMAIL'
  providerName: string
  configured: boolean
  status: 'CONNECTED' | 'DISCONNECTED'
  details: Record<string, string | number | boolean>
}

export interface BroadcastResult {
  success: boolean
  channel: string
  audienceFilter: string
  targetedCount: number
  mode: 'DISPATCHED_LIVE' | 'SIMULATION_QUEUED'
  note: string
  dispatchedAt: string
  recipientsSample: Array<{ id: string; name: string; mobile: string }>
}

export const marketingApi = {
  // Loyalty Program Config
  async getLoyaltyConfig(companyId: string): Promise<LoyaltyProgramConfig> {
    const res = await apiClient.get<LoyaltyProgramConfig>('/marketing/loyalty/config', {
      params: { companyId },
    })
    return (res as any)?.data ?? res
  },

  async updateLoyaltyConfig(companyId: string, data: Partial<LoyaltyProgramConfig>): Promise<LoyaltyProgramConfig> {
    const res = await apiClient.put<LoyaltyProgramConfig>('/marketing/loyalty/config', {
      companyId,
      ...data,
    })
    return (res as any)?.data ?? res
  },

  // Loyalty Summary & KPI Metrics
  async getLoyaltySummary(companyId: string, branchId?: string): Promise<LoyaltySummary> {
    const res = await apiClient.get<LoyaltySummary>('/marketing/loyalty/summary', {
      params: { companyId, branchId },
    })
    return (res as any)?.data ?? res
  },

  // Members Directory
  async getLoyaltyMembers(params: {
    companyId: string
    branchId?: string
    search?: string
    tier?: string
    page?: number
    limit?: number
  }): Promise<{ items: LoyaltyMemberItem[]; total: number; page: number; limit: number }> {
    const res = await apiClient.get<{ items: LoyaltyMemberItem[]; total: number; page: number; limit: number }>(
      '/marketing/loyalty/members',
      { params }
    )
    return (res as any)?.data ?? res
  },

  // Loyalty Transactions Ledger
  async getLoyaltyTransactions(params: {
    companyId: string
    customerId?: string
    transactionType?: string
    startDate?: string
    endDate?: string
    search?: string
    page?: number
    limit?: number
  }): Promise<{ items: LoyaltyTransactionItem[]; total: number; page: number; limit: number }> {
    const res = await apiClient.get<{ items: LoyaltyTransactionItem[]; total: number; page: number; limit: number }>(
      '/marketing/loyalty/transactions',
      { params }
    )
    return (res as any)?.data ?? res
  },

  // Manual Points Adjustment
  async adjustPoints(data: {
    companyId: string
    branchId?: string
    customerId: string
    adjustmentType: 'CREDIT' | 'DEBIT'
    points: number
    reason: string
    notes?: string
  }): Promise<{
    transactionId: string
    customerId: string
    previousBalance: number
    adjustment: number
    newBalance: number
    reason: string
  }> {
    const res = await apiClient.post('/marketing/loyalty/adjust', data)
    return (res as any)?.data ?? res
  },

  // Communication Templates
  async getTemplates(params: {
    companyId: string
    channel?: string
    category?: string
    search?: string
  }): Promise<CommunicationTemplate[]> {
    const res = await apiClient.get<CommunicationTemplate[]>('/marketing/templates', { params })
    return (res as any)?.data ?? res
  },

  async createTemplate(data: {
    companyId: string
    branchId?: string
    name: string
    channel: string
    category: string
    festivalName?: string
    subject?: string
    body: string
    variables?: string[]
    dltTemplateId?: string
    whatsappTemplateName?: string
  }): Promise<CommunicationTemplate> {
    const res = await apiClient.post<CommunicationTemplate>('/marketing/templates', data)
    return (res as any)?.data ?? res
  },

  async updateTemplate(
    id: string,
    companyId: string,
    data: Partial<CommunicationTemplate>
  ): Promise<CommunicationTemplate> {
    const res = await apiClient.put<CommunicationTemplate>(`/marketing/templates/${id}`, {
      companyId,
      ...data,
    })
    return (res as any)?.data ?? res
  },

  async deleteTemplate(id: string, companyId: string): Promise<{ success: boolean; message: string }> {
    const res = await apiClient.delete<{ success: boolean; message: string }>(`/marketing/templates/${id}`, {
      params: { companyId },
    })
    return (res as any)?.data ?? res
  },

  // Provider Status
  async getProviderStatus(): Promise<ProviderStatus[]> {
    const res = await apiClient.get<ProviderStatus[]>('/marketing/providers/status')
    return (res as any)?.data ?? res
  },

  // Instant / Scheduled Broadcast
  async sendBroadcast(data: {
    companyId: string
    branchId?: string
    channel: string
    audienceFilter: string
    templateId?: string
    festivalName?: string
    customMessage?: string
    scheduleAt?: string
  }): Promise<BroadcastResult> {
    const res = await apiClient.post<BroadcastResult>('/marketing/alerts/send', data)
    return (res as any)?.data ?? res
  },
}
