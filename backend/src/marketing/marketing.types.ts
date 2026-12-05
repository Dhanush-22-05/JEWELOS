export type LoyaltyTier = 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM'

export interface LoyaltyProgramConfigDto {
  programName?: string | undefined
  pointsPerRupee?: number | undefined
  rupeesPerPoint?: number | undefined
  minPointsToRedeem?: number | undefined
  maxPointsPerInvoice?: number | null | undefined
  pointsExpiryDays?: number | undefined
  silverThreshold?: number | undefined
  goldThreshold?: number | undefined
  platinumThreshold?: number | undefined
  bronzeMultiplier?: number | undefined
  silverMultiplier?: number | undefined
  goldMultiplier?: number | undefined
  platinumMultiplier?: number | undefined
  allowPartialRedeem?: boolean | undefined
  status?: string | undefined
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

export interface LoyaltyAdjustmentInput {
  customerId: string
  adjustmentType: 'CREDIT' | 'DEBIT'
  points: number
  reason: string
  notes?: string | undefined
}

export type TemplateChannel = 'WHATSAPP' | 'SMS' | 'EMAIL'
export type TemplateCategory =
  | 'FESTIVAL'
  | 'BIRTHDAY'
  | 'ANNIVERSARY'
  | 'INVOICE'
  | 'PAYMENT_REMINDER'
  | 'LOYALTY'
  | 'GENERAL'

export interface CommunicationTemplateInput {
  name: string
  channel: TemplateChannel
  category: TemplateCategory
  festivalName?: string | undefined
  subject?: string | undefined
  body: string
  variables?: string[] | undefined
  dltTemplateId?: string | undefined
  whatsappTemplateName?: string | undefined
  status?: 'ACTIVE' | 'INACTIVE' | undefined
}

export interface AlertBroadcastInput {
  channel: TemplateChannel
  audienceFilter:
    | 'ALL'
    | 'VIP'
    | 'BIRTHDAY_TODAY'
    | 'ANNIVERSARY_TODAY'
    | 'HIGH_SPENDERS'
    | 'INACTIVE'
    | 'INVOICE_RECENT'
    | 'PAYMENT_DUE'
  templateId?: string | undefined
  festivalName?: string | undefined
  customMessage?: string | undefined
  scheduleAt?: string | undefined
}

export interface ProviderStatus {
  channel: TemplateChannel
  providerName: string
  configured: boolean
  status: 'CONNECTED' | 'DISCONNECTED'
  details: Record<string, string | number | boolean>
}
