import { Prisma, PrismaClient } from '@prisma/client'
import { prisma } from '../lib/prisma'

export type CustomerTierCode = 'VIP' | 'DIAMOND' | 'PLATINUM' | 'GOLD' | 'SILVER' | 'REGULAR'

export interface TierThresholdConfig {
  silverSpend: number
  silverPurchases: number
  goldSpend: number
  goldPurchases: number
  platinumSpend: number
  platinumPurchases: number
  diamondSpend: number
  diamondPurchases: number
  vipSpend: number
  vipPurchases: number
}

export const DEFAULT_TIER_CONFIG: TierThresholdConfig = {
  silverSpend: 50000,
  silverPurchases: 2,
  goldSpend: 200000,
  goldPurchases: 5,
  platinumSpend: 500000,
  platinumPurchases: 10,
  diamondSpend: 1000000,
  diamondPurchases: 20,
  vipSpend: 2500000,
  vipPurchases: 35,
}

export interface CustomerTierAnalytics {
  id: string
  firstName: string
  lastName: string
  mobile: string
  email: string | null
  city: string | null
  state: string | null
  pincode: string | null
  status: string
  outstanding: number
  loyaltyPoints: number
  lastPurchase: Date | string | null
  createdAt: Date | string
  lifetimeSpend: number
  grossSpend: number
  totalReturns: number
  netSpend: number
  purchaseCount: number
  avgOrderValue: number
  tier: CustomerTierCode
  tierReason: string
  nextTier: CustomerTierCode | null
  spendNeededForNextTier: number
  purchasesNeededForNextTier: number
  progressPercent: number
}

export class CustomerTierService {
  /**
   * Loads company-specific loyalty configuration if available, with sensible default fallbacks.
   */
  async getTierConfig(companyId?: string | null): Promise<TierThresholdConfig> {
    if (!companyId) return { ...DEFAULT_TIER_CONFIG }
    try {
      const config = await prisma.loyaltyProgramConfig.findUnique({
        where: { companyId },
      })
      if (!config) return { ...DEFAULT_TIER_CONFIG }
      return {
        silverSpend: config.silverThreshold || DEFAULT_TIER_CONFIG.silverSpend,
        silverPurchases: DEFAULT_TIER_CONFIG.silverPurchases,
        goldSpend: config.goldThreshold || DEFAULT_TIER_CONFIG.goldSpend,
        goldPurchases: DEFAULT_TIER_CONFIG.goldPurchases,
        platinumSpend: config.platinumThreshold || DEFAULT_TIER_CONFIG.platinumSpend,
        platinumPurchases: DEFAULT_TIER_CONFIG.platinumPurchases,
        diamondSpend: DEFAULT_TIER_CONFIG.diamondSpend,
        diamondPurchases: DEFAULT_TIER_CONFIG.diamondPurchases,
        vipSpend: DEFAULT_TIER_CONFIG.vipSpend,
        vipPurchases: DEFAULT_TIER_CONFIG.vipPurchases,
      }
    } catch {
      return { ...DEFAULT_TIER_CONFIG }
    }
  }

  /**
   * Determine customer tier purely based on net purchase history and completed transactions.
   * Zero manual tier promotion allowed.
   */
  evaluateTier(
    netSpend: number,
    purchaseCount: number,
    config: TierThresholdConfig = DEFAULT_TIER_CONFIG,
  ): {
    tier: CustomerTierCode
    tierReason: string
    nextTier: CustomerTierCode | null
    spendNeededForNextTier: number
    purchasesNeededForNextTier: number
    progressPercent: number
  } {
    const formattedNet = `₹${Math.round(netSpend).toLocaleString('en-IN')}`

    // 1. VIP Tier Check
    if (netSpend >= config.vipSpend || purchaseCount >= config.vipPurchases) {
      const reason = netSpend >= config.vipSpend && purchaseCount >= config.vipPurchases
        ? `VIP tier achieved: surpassed ${formattedNet} net spend and completed ${purchaseCount} purchases.`
        : netSpend >= config.vipSpend
          ? `VIP tier achieved: high-value client with ${formattedNet} net purchases (exceeding ₹${config.vipSpend.toLocaleString('en-IN')} threshold).`
          : `VIP tier achieved: loyal patron with ${purchaseCount} completed purchases (exceeding ${config.vipPurchases} threshold).`

      return {
        tier: 'VIP',
        tierReason: reason,
        nextTier: null,
        spendNeededForNextTier: 0,
        purchasesNeededForNextTier: 0,
        progressPercent: 100,
      }
    }

    // 2. DIAMOND Tier Check
    if (netSpend >= config.diamondSpend || purchaseCount >= config.diamondPurchases) {
      const reason = netSpend >= config.diamondSpend && purchaseCount >= config.diamondPurchases
        ? `Diamond tier achieved: ${formattedNet} net spend across ${purchaseCount} completed purchases.`
        : netSpend >= config.diamondSpend
          ? `Diamond tier achieved: premium client with ${formattedNet} net spend.`
          : `Diamond tier achieved: frequent client with ${purchaseCount} completed purchases.`

      const spendNeed = Math.max(0, config.vipSpend - netSpend)
      const purchaseNeed = Math.max(0, config.vipPurchases - purchaseCount)
      const spendProgress = Math.min(100, (netSpend / config.vipSpend) * 100)
      const purchaseProgress = Math.min(100, (purchaseCount / config.vipPurchases) * 100)

      return {
        tier: 'DIAMOND',
        tierReason: reason,
        nextTier: 'VIP',
        spendNeededForNextTier: spendNeed,
        purchasesNeededForNextTier: purchaseNeed,
        progressPercent: Math.round(Math.max(spendProgress, purchaseProgress)),
      }
    }

    // 3. PLATINUM Tier Check
    if (netSpend >= config.platinumSpend || purchaseCount >= config.platinumPurchases) {
      const reason = netSpend >= config.platinumSpend && purchaseCount >= config.platinumPurchases
        ? `Platinum tier achieved: ${formattedNet} net spend across ${purchaseCount} purchases.`
        : netSpend >= config.platinumSpend
          ? `Platinum tier achieved: high-tier client with ${formattedNet} net spend.`
          : `Platinum tier achieved: loyal client with ${purchaseCount} completed purchases.`

      const spendNeed = Math.max(0, config.diamondSpend - netSpend)
      const purchaseNeed = Math.max(0, config.diamondPurchases - purchaseCount)
      const spendProgress = Math.min(100, (netSpend / config.diamondSpend) * 100)
      const purchaseProgress = Math.min(100, (purchaseCount / config.diamondPurchases) * 100)

      return {
        tier: 'PLATINUM',
        tierReason: reason,
        nextTier: 'DIAMOND',
        spendNeededForNextTier: spendNeed,
        purchasesNeededForNextTier: purchaseNeed,
        progressPercent: Math.round(Math.max(spendProgress, purchaseProgress)),
      }
    }

    // 4. GOLD Tier Check
    if (netSpend >= config.goldSpend || purchaseCount >= config.goldPurchases) {
      const reason = netSpend >= config.goldSpend && purchaseCount >= config.goldPurchases
        ? `Gold tier achieved: ${formattedNet} net spend across ${purchaseCount} purchases.`
        : netSpend >= config.goldSpend
          ? `Gold tier achieved: established client with ${formattedNet} net purchases.`
          : `Gold tier achieved: regular client with ${purchaseCount} completed purchases.`

      const spendNeed = Math.max(0, config.platinumSpend - netSpend)
      const purchaseNeed = Math.max(0, config.platinumPurchases - purchaseCount)
      const spendProgress = Math.min(100, (netSpend / config.platinumSpend) * 100)
      const purchaseProgress = Math.min(100, (purchaseCount / config.platinumPurchases) * 100)

      return {
        tier: 'GOLD',
        tierReason: reason,
        nextTier: 'PLATINUM',
        spendNeededForNextTier: spendNeed,
        purchasesNeededForNextTier: purchaseNeed,
        progressPercent: Math.round(Math.max(spendProgress, purchaseProgress)),
      }
    }

    // 5. SILVER Tier Check
    if (netSpend >= config.silverSpend || purchaseCount >= config.silverPurchases) {
      const reason = netSpend >= config.silverSpend && purchaseCount >= config.silverPurchases
        ? `Silver tier achieved: ${formattedNet} net spend across ${purchaseCount} purchases.`
        : netSpend >= config.silverSpend
          ? `Silver tier achieved: reached ${formattedNet} net purchases.`
          : `Silver tier achieved: completed ${purchaseCount} purchases.`

      const spendNeed = Math.max(0, config.goldSpend - netSpend)
      const purchaseNeed = Math.max(0, config.goldPurchases - purchaseCount)
      const spendProgress = Math.min(100, (netSpend / config.goldSpend) * 100)
      const purchaseProgress = Math.min(100, (purchaseCount / config.goldPurchases) * 100)

      return {
        tier: 'SILVER',
        tierReason: reason,
        nextTier: 'GOLD',
        spendNeededForNextTier: spendNeed,
        purchasesNeededForNextTier: purchaseNeed,
        progressPercent: Math.round(Math.max(spendProgress, purchaseProgress)),
      }
    }

    // 6. REGULAR Tier (Default)
    const spendNeed = Math.max(0, config.silverSpend - netSpend)
    const purchaseNeed = Math.max(0, config.silverPurchases - purchaseCount)
    const spendProgress = Math.min(100, (netSpend / config.silverSpend) * 100)
    const purchaseProgress = Math.min(100, (purchaseCount / config.silverPurchases) * 100)

    const reason = purchaseCount === 0
      ? 'Regular Member: New customer with no completed purchases yet.'
      : `Regular Member: ${purchaseCount} purchase(s) with ${formattedNet} net spend. Needs ₹${spendNeed.toLocaleString('en-IN')} or ${purchaseNeed} more purchase(s) for Silver.`

    return {
      tier: 'REGULAR',
      tierReason: reason,
      nextTier: 'SILVER',
      spendNeededForNextTier: spendNeed,
      purchasesNeededForNextTier: purchaseNeed,
      progressPercent: Math.round(Math.max(spendProgress, purchaseProgress)),
    }
  }

  /**
   * Recalculates tier and analytics for a single customer based on real transactions.
   */
  async recalculateCustomerTier(
    customerId: string,
    txClient?: Prisma.TransactionClient,
  ): Promise<CustomerTierAnalytics | null> {
    const db = txClient || prisma
    if (!db || !(db as any).customer) return null

    const customer = await db.customer.findUnique({
      where: { id: customerId },
      include: {
        salesInvoices: {
          where: { status: { not: 'CANCELLED' } },
          select: { id: true, grandTotal: true, invoiceDate: true, createdAt: true },
          orderBy: { invoiceDate: 'desc' },
        },
        salesReturns: {
          where: { status: { not: 'CANCELLED' } },
          select: { id: true, totalAmount: true },
        },
      },
    })

    if (!customer) return null

    const config = await this.getTierConfig(customer.companyId)

    const grossSpend = (customer.salesInvoices || []).reduce(
      (sum, inv) => sum + Number(inv.grandTotal || 0),
      0,
    )
    const totalReturns = (customer.salesReturns || []).reduce(
      (sum, ret) => sum + Number(ret.totalAmount || 0),
      0,
    )
    const netSpend = Math.max(0, grossSpend - totalReturns)
    const purchaseCount = (customer.salesInvoices || []).length
    const avgOrderValue = purchaseCount > 0 ? Math.round(netSpend / purchaseCount) : 0

    const lastInvoice = customer.salesInvoices?.[0]
    const lastPurchase = customer.lastPurchase || lastInvoice?.invoiceDate || lastInvoice?.createdAt || null

    const evaluation = this.evaluateTier(netSpend, purchaseCount, config)

    return {
      id: customer.id,
      firstName: customer.firstName,
      lastName: customer.lastName,
      mobile: customer.mobile,
      email: customer.email,
      city: customer.city,
      state: customer.state,
      pincode: customer.pincode,
      status: customer.status,
      outstanding: customer.outstanding,
      loyaltyPoints: customer.loyaltyPoints,
      lastPurchase,
      createdAt: customer.createdAt,
      lifetimeSpend: netSpend,
      grossSpend,
      totalReturns,
      netSpend,
      purchaseCount,
      avgOrderValue,
      ...evaluation,
    }
  }

  /**
   * Fetches full customer VIP and loyalty analytics for all active customers in tenant scope.
   */
  async getCustomersVipAnalytics(where: Prisma.CustomerWhereInput): Promise<CustomerTierAnalytics[]> {
    const customers = await prisma.customer.findMany({
      where,
      include: {
        salesInvoices: {
          where: { status: { not: 'CANCELLED' } },
          select: { id: true, grandTotal: true, invoiceDate: true, createdAt: true },
          orderBy: { invoiceDate: 'desc' },
        },
        salesReturns: {
          where: { status: { not: 'CANCELLED' } },
          select: { id: true, totalAmount: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    // Group configs by companyId
    const configMap = new Map<string, TierThresholdConfig>()

    const results: CustomerTierAnalytics[] = []

    for (const c of customers) {
      const companyKey = c.companyId || 'default'
      if (!configMap.has(companyKey)) {
        configMap.set(companyKey, await this.getTierConfig(c.companyId))
      }
      const config = configMap.get(companyKey)!

      const grossSpend = (c.salesInvoices || []).reduce(
        (sum, inv) => sum + Number(inv.grandTotal || 0),
        0,
      )
      const totalReturns = (c.salesReturns || []).reduce(
        (sum, ret) => sum + Number(ret.totalAmount || 0),
        0,
      )
      const netSpend = Math.max(0, grossSpend - totalReturns)
      const purchaseCount = (c.salesInvoices || []).length
      const avgOrderValue = purchaseCount > 0 ? Math.round(netSpend / purchaseCount) : 0

      const lastInvoice = c.salesInvoices?.[0]
      const lastPurchase = c.lastPurchase || lastInvoice?.invoiceDate || lastInvoice?.createdAt || null

      const evaluation = this.evaluateTier(netSpend, purchaseCount, config)

      results.push({
        id: c.id,
        firstName: c.firstName,
        lastName: c.lastName,
        mobile: c.mobile,
        email: c.email,
        city: c.city,
        state: c.state,
        pincode: c.pincode,
        status: c.status,
        outstanding: c.outstanding,
        loyaltyPoints: c.loyaltyPoints,
        lastPurchase,
        createdAt: c.createdAt,
        lifetimeSpend: netSpend,
        grossSpend,
        totalReturns,
        netSpend,
        purchaseCount,
        avgOrderValue,
        ...evaluation,
      })
    }

    // Sort by Net Spend descending (high value clients first)
    results.sort((a, b) => b.netSpend - a.netSpend)
    return results
  }
}

export const customerTierService = new CustomerTierService()
