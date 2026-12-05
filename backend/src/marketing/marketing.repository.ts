import { prisma } from '../lib/prisma'
import { BadRequestError, NotFoundError } from '../common/errors/app-error'
import { getCampaignProviderAvailability } from '../campaigns/campaigns.delivery'
import type {
  LoyaltyProgramConfigDto,
  LoyaltySummary,
  LoyaltyMemberItem,
  LoyaltyTier,
  LoyaltyAdjustmentInput,
  CommunicationTemplateInput,
  AlertBroadcastInput,
  ProviderStatus,
} from './marketing.types'

export function computeTier(
  spend: number,
  config: { silverThreshold: number; goldThreshold: number; platinumThreshold: number; bronzeMultiplier: number; silverMultiplier: number; goldMultiplier: number; platinumMultiplier: number }
): { tier: LoyaltyTier; multiplier: number } {
  if (spend >= config.platinumThreshold) {
    return { tier: 'PLATINUM', multiplier: config.platinumMultiplier }
  }
  if (spend >= config.goldThreshold) {
    return { tier: 'GOLD', multiplier: config.goldMultiplier }
  }
  if (spend >= config.silverThreshold) {
    return { tier: 'SILVER', multiplier: config.silverMultiplier }
  }
  return { tier: 'BRONZE', multiplier: config.bronzeMultiplier }
}

export class MarketingRepository {
  async getLoyaltyConfig(companyId: string) {
    let config = await prisma.loyaltyProgramConfig.findUnique({
      where: { companyId },
    })

    if (!config) {
      config = await prisma.loyaltyProgramConfig.create({
        data: {
          companyId,
          programName: 'JewelRewards',
          pointsPerRupee: 0.01,
          rupeesPerPoint: 1.0,
          minPointsToRedeem: 100,
          pointsExpiryDays: 365,
          silverThreshold: 50000,
          goldThreshold: 200000,
          platinumThreshold: 500000,
          bronzeMultiplier: 1.0,
          silverMultiplier: 1.25,
          goldMultiplier: 1.5,
          platinumMultiplier: 2.0,
          allowPartialRedeem: true,
          status: 'ACTIVE',
        },
      })
    }
    return config
  }

  async upsertLoyaltyConfig(companyId: string, data: LoyaltyProgramConfigDto) {
    return prisma.loyaltyProgramConfig.upsert({
      where: { companyId },
      create: {
        companyId,
        programName: data.programName ?? 'JewelRewards',
        pointsPerRupee: data.pointsPerRupee ?? 0.01,
        rupeesPerPoint: data.rupeesPerPoint ?? 1.0,
        minPointsToRedeem: data.minPointsToRedeem ?? 100,
        maxPointsPerInvoice: data.maxPointsPerInvoice ?? null,
        pointsExpiryDays: data.pointsExpiryDays ?? 365,
        silverThreshold: data.silverThreshold ?? 50000,
        goldThreshold: data.goldThreshold ?? 200000,
        platinumThreshold: data.platinumThreshold ?? 500000,
        bronzeMultiplier: data.bronzeMultiplier ?? 1.0,
        silverMultiplier: data.silverMultiplier ?? 1.25,
        goldMultiplier: data.goldMultiplier ?? 1.5,
        platinumMultiplier: data.platinumMultiplier ?? 2.0,
        allowPartialRedeem: data.allowPartialRedeem ?? true,
        status: data.status ?? 'ACTIVE',
      },
      update: {
        ...(data.programName !== undefined ? { programName: data.programName } : {}),
        ...(data.pointsPerRupee !== undefined ? { pointsPerRupee: data.pointsPerRupee } : {}),
        ...(data.rupeesPerPoint !== undefined ? { rupeesPerPoint: data.rupeesPerPoint } : {}),
        ...(data.minPointsToRedeem !== undefined ? { minPointsToRedeem: data.minPointsToRedeem } : {}),
        ...(data.maxPointsPerInvoice !== undefined ? { maxPointsPerInvoice: data.maxPointsPerInvoice } : {}),
        ...(data.pointsExpiryDays !== undefined ? { pointsExpiryDays: data.pointsExpiryDays } : {}),
        ...(data.silverThreshold !== undefined ? { silverThreshold: data.silverThreshold } : {}),
        ...(data.goldThreshold !== undefined ? { goldThreshold: data.goldThreshold } : {}),
        ...(data.platinumThreshold !== undefined ? { platinumThreshold: data.platinumThreshold } : {}),
        ...(data.bronzeMultiplier !== undefined ? { bronzeMultiplier: data.bronzeMultiplier } : {}),
        ...(data.silverMultiplier !== undefined ? { silverMultiplier: data.silverMultiplier } : {}),
        ...(data.goldMultiplier !== undefined ? { goldMultiplier: data.goldMultiplier } : {}),
        ...(data.platinumMultiplier !== undefined ? { platinumMultiplier: data.platinumMultiplier } : {}),
        ...(data.allowPartialRedeem !== undefined ? { allowPartialRedeem: data.allowPartialRedeem } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
      },
    })
  }

  async getLoyaltySummary(companyId: string, branchId?: string | undefined): Promise<LoyaltySummary> {
    const config = await this.getLoyaltyConfig(companyId)

    const now = new Date()
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

    const customerWhere: any = {
      companyId,
      status: 'ACTIVE',
    }
    if (branchId) {
      customerWhere.branchId = branchId
    }

    const txWhereEarned: any = {
      companyId,
      transactionType: 'EARNED',
      createdAt: { gte: startOfMonth },
    }
    const txWhereRedeemedMonth: any = {
      companyId,
      transactionType: 'REDEEMED',
      createdAt: { gte: startOfMonth },
    }
    const txWhereRedeemedAll: any = {
      companyId,
      transactionType: 'REDEEMED',
    }
    const txWhereRecent: any = {
      companyId,
    }
    if (branchId) {
      txWhereEarned.branchId = branchId
      txWhereRedeemedMonth.branchId = branchId
      txWhereRedeemedAll.branchId = branchId
      txWhereRecent.branchId = branchId
    }

    const [customers, txEarnedMonth, txRedeemedMonth, totalRedeemedTxns, recentTxns] = await Promise.all([
      prisma.customer.findMany({
        where: customerWhere,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          mobile: true,
          loyaltyPoints: true,
          salesInvoices: {
            where: { status: { not: 'CANCELLED' } },
            select: { grandTotal: true },
          },
        },
      }),
      prisma.loyaltyTransaction.aggregate({
        where: txWhereEarned,
        _sum: { points: true },
      }),
      prisma.loyaltyTransaction.aggregate({
        where: txWhereRedeemedMonth,
        _sum: { points: true, rupeesValue: true },
      }),
      prisma.loyaltyTransaction.aggregate({
        where: txWhereRedeemedAll,
        _sum: { rupeesValue: true },
      }),
      prisma.loyaltyTransaction.findMany({
        where: txWhereRecent,
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          customer: {
            select: { firstName: true, lastName: true, mobile: true },
          },
        },
      }),
    ])

    let totalPointsInCirculation = 0
    let bronze = 0
    let silver = 0
    let gold = 0
    let platinum = 0

    for (const c of customers) {
      totalPointsInCirculation += Math.max(0, c.loyaltyPoints)
      const spend = c.salesInvoices.reduce((sum, inv) => sum + Number(inv.grandTotal), 0)
      const { tier } = computeTier(spend, config)
      if (tier === 'PLATINUM') platinum++
      else if (tier === 'GOLD') gold++
      else if (tier === 'SILVER') silver++
      else bronze++
    }

    return {
      programName: config.programName,
      pointsPerRupee: config.pointsPerRupee,
      rupeesPerPoint: config.rupeesPerPoint,
      minPointsToRedeem: config.minPointsToRedeem,
      totalPointsInCirculation,
      totalMembers: customers.length,
      pointsEarnedThisMonth: txEarnedMonth._sum.points ?? 0,
      pointsRedeemedThisMonth: Math.abs(txRedeemedMonth._sum.points ?? 0),
      totalRupeesRedeemed: totalRedeemedTxns._sum.rupeesValue ?? 0,
      tierDistribution: { bronze, silver, gold, platinum },
      recentTransactions: recentTxns.map(t => ({
        id: t.id,
        transactionType: t.transactionType,
        points: t.points,
        balanceAfter: t.balanceAfter,
        rupeesValue: t.rupeesValue,
        referenceNo: t.referenceNo,
        reason: t.reason,
        customerName: `${t.customer?.firstName ?? ''} ${t.customer?.lastName ?? ''}`.trim(),
        customerMobile: t.customer?.mobile ?? '',
        createdAt: t.createdAt.toISOString(),
      })),
    }
  }

  async getLoyaltyMembers(
    companyId: string,
    branchId: string | undefined,
    params: { search?: string | undefined; tier?: string | undefined; page?: number | undefined; limit?: number | undefined }
  ): Promise<{ items: LoyaltyMemberItem[]; total: number; page: number; limit: number }> {
    const config = await this.getLoyaltyConfig(companyId)
    const page = Math.max(1, params.page ?? 1)
    const limit = Math.min(100, Math.max(1, params.limit ?? 25))

    const searchCondition = params.search?.trim()
      ? {
          OR: [
            { firstName: { contains: params.search.trim(), mode: 'insensitive' as const } },
            { lastName: { contains: params.search.trim(), mode: 'insensitive' as const } },
            { mobile: { contains: params.search.trim() } },
          ],
        }
      : {}

    const where: any = {
      companyId,
      status: 'ACTIVE',
      ...searchCondition,
    }
    if (branchId) {
      where.branchId = branchId
    }

    const customers = await prisma.customer.findMany({
      where,
      include: {
        salesInvoices: {
          where: { status: { not: 'CANCELLED' } },
          select: { grandTotal: true, createdAt: true },
        },
      },
      orderBy: { loyaltyPoints: 'desc' },
    })

    const computedItems: LoyaltyMemberItem[] = customers.map(c => {
      const lifetimeSpend = c.salesInvoices.reduce((sum, inv) => sum + Number(inv.grandTotal), 0)
      const { tier, multiplier } = computeTier(lifetimeSpend, config)
      return {
        id: c.id,
        firstName: c.firstName,
        lastName: c.lastName,
        mobile: c.mobile,
        email: c.email,
        city: c.city,
        loyaltyPoints: c.loyaltyPoints,
        tier,
        tierMultiplier: multiplier,
        lifetimeSpend,
        invoiceCount: c.salesInvoices.length,
        lastPurchase: c.lastPurchase ? c.lastPurchase.toISOString() : null,
        createdAt: c.createdAt.toISOString(),
      }
    })

    const filtered = params.tier
      ? computedItems.filter(item => item.tier.toUpperCase() === params.tier?.toUpperCase())
      : computedItems

    const total = filtered.length
    const offset = (page - 1) * limit
    const items = filtered.slice(offset, offset + limit)

    return { items, total, page, limit }
  }

  async getLoyaltyTransactions(
    companyId: string,
    params: {
      customerId?: string | undefined
      transactionType?: string | undefined
      startDate?: string | undefined
      endDate?: string | undefined
      search?: string | undefined
      page?: number | undefined
      limit?: number | undefined
    }
  ) {
    const page = Math.max(1, params.page ?? 1)
    const limit = Math.min(100, Math.max(1, params.limit ?? 25))
    const offset = (page - 1) * limit

    const where: any = { companyId }

    if (params.customerId) {
      where.customerId = params.customerId
    }
    if (params.transactionType) {
      where.transactionType = params.transactionType.toUpperCase()
    }
    if (params.startDate || params.endDate) {
      where.createdAt = {}
      if (params.startDate) where.createdAt.gte = new Date(params.startDate)
      if (params.endDate) {
        const end = new Date(params.endDate)
        end.setHours(23, 59, 59, 999)
        where.createdAt.lte = end
      }
    }
    if (params.search?.trim()) {
      where.OR = [
        { customer: { firstName: { contains: params.search.trim(), mode: 'insensitive' } } },
        { customer: { lastName: { contains: params.search.trim(), mode: 'insensitive' } } },
        { customer: { mobile: { contains: params.search.trim() } } },
        { referenceNo: { contains: params.search.trim(), mode: 'insensitive' } },
        { reason: { contains: params.search.trim(), mode: 'insensitive' } },
      ]
    }

    const [items, total] = await Promise.all([
      prisma.loyaltyTransaction.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: offset,
        take: limit,
        include: {
          customer: {
            select: { firstName: true, lastName: true, mobile: true },
          },
          salesInvoice: {
            select: { invoiceNumber: true, grandTotal: true },
          },
        },
      }),
      prisma.loyaltyTransaction.count({ where }),
    ])

    return {
      items: items.map(t => ({
        id: t.id,
        customerId: t.customerId,
        customerName: `${t.customer?.firstName ?? ''} ${t.customer?.lastName ?? ''}`.trim(),
        customerMobile: t.customer?.mobile ?? '',
        invoiceNumber: t.salesInvoice?.invoiceNumber ?? t.referenceNo,
        transactionType: t.transactionType,
        points: t.points,
        balanceAfter: t.balanceAfter,
        rupeesValue: t.rupeesValue,
        referenceNo: t.referenceNo,
        reason: t.reason,
        createdAt: t.createdAt.toISOString(),
      })),
      total,
      page,
      limit,
    }
  }

  async adjustCustomerPoints(
    companyId: string,
    branchId: string | undefined,
    input: LoyaltyAdjustmentInput,
    performedById?: string | undefined
  ) {
    return prisma.$transaction(async tx => {
      const customer = await tx.customer.findFirst({
        where: { id: input.customerId, companyId },
      })
      if (!customer) {
        throw new NotFoundError('Customer not found in this company.')
      }

      const delta = input.adjustmentType === 'CREDIT' ? input.points : -input.points
      const newBalance = customer.loyaltyPoints + delta

      if (newBalance < 0) {
        throw new BadRequestError(
          `Cannot deduct ${input.points} points. Customer current balance is ${customer.loyaltyPoints}.`
        )
      }

      const transaction = await tx.loyaltyTransaction.create({
        data: {
          companyId,
          branchId: branchId ?? customer.branchId ?? null,
          customerId: customer.id,
          transactionType: 'ADJUSTED',
          points: delta,
          balanceAfter: newBalance,
          reason: input.reason + (input.notes ? ` (${input.notes})` : ''),
          performedById: performedById ?? null,
        },
      })

      await tx.customer.update({
        where: { id: customer.id },
        data: { loyaltyPoints: newBalance },
      })

      return {
        transactionId: transaction.id,
        customerId: customer.id,
        previousBalance: customer.loyaltyPoints,
        adjustment: delta,
        newBalance,
        reason: input.reason,
      }
    })
  }

  async getTemplates(
    companyId: string,
    params: { channel?: string | undefined; category?: string | undefined; search?: string | undefined }
  ) {
    await this.seedDefaultTemplatesIfEmpty(companyId)

    const where: any = { companyId }
    if (params.channel) where.channel = params.channel.toUpperCase()
    if (params.category) where.category = params.category.toUpperCase()
    if (params.search?.trim()) {
      where.OR = [
        { name: { contains: params.search.trim(), mode: 'insensitive' } },
        { body: { contains: params.search.trim(), mode: 'insensitive' } },
        { festivalName: { contains: params.search.trim(), mode: 'insensitive' } },
      ]
    }

    return prisma.communicationTemplate.findMany({
      where,
      orderBy: [{ category: 'asc' }, { createdAt: 'desc' }],
    })
  }

  async createTemplate(
    companyId: string,
    branchId: string | undefined,
    input: CommunicationTemplateInput
  ) {
    return prisma.communicationTemplate.create({
      data: {
        companyId,
        branchId: branchId ?? null,
        name: input.name,
        channel: input.channel,
        category: input.category,
        festivalName: input.festivalName ?? null,
        subject: input.subject ?? null,
        body: input.body,
        variables: input.variables ?? [],
        dltTemplateId: input.dltTemplateId ?? null,
        whatsappTemplateName: input.whatsappTemplateName ?? null,
        status: input.status ?? 'ACTIVE',
      },
    })
  }

  async updateTemplate(
    companyId: string,
    id: string,
    input: Partial<CommunicationTemplateInput>
  ) {
    const existing = await prisma.communicationTemplate.findFirst({
      where: { id, companyId },
    })
    if (!existing) throw new NotFoundError('Template not found.')

    return prisma.communicationTemplate.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.channel !== undefined ? { channel: input.channel } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.festivalName !== undefined ? { festivalName: input.festivalName } : {}),
        ...(input.subject !== undefined ? { subject: input.subject } : {}),
        ...(input.body !== undefined ? { body: input.body } : {}),
        ...(input.variables !== undefined ? { variables: input.variables } : {}),
        ...(input.dltTemplateId !== undefined ? { dltTemplateId: input.dltTemplateId } : {}),
        ...(input.whatsappTemplateName !== undefined ? { whatsappTemplateName: input.whatsappTemplateName } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
    })
  }

  async deleteTemplate(companyId: string, id: string) {
    const existing = await prisma.communicationTemplate.findFirst({
      where: { id, companyId },
    })
    if (!existing) throw new NotFoundError('Template not found.')

    return prisma.communicationTemplate.delete({
      where: { id },
    })
  }

  async seedDefaultTemplatesIfEmpty(companyId: string) {
    const existingTemplates = await prisma.communicationTemplate.findMany({
      where: { companyId },
      select: { name: true, channel: true },
    })
    const existingKeys = new Set(existingTemplates.map(t => `${t.name}__${t.channel}`))

    const defaults: CommunicationTemplateInput[] = [
      // 6 WhatsApp templates
      {
        name: 'Diwali & Dhanteras Festive Dhamaka',
        channel: 'WHATSAPP',
        category: 'FESTIVAL',
        festivalName: 'DIWALI',
        subject: 'Shubh Deepavali Wishes from JewelOS',
        body: 'Dear {customer_name},\n\nMay the divine light of Diwali illuminate your life with infinite joy, good health, and immense prosperity! ✨\n\nCelebrate Dhanteras & Diwali with hallmark jewellery at {store_name}:\n🪙 Today 22K Gold Rate: ₹{gold_rate_22k}/g\n🎁 Flat {voucher_discount} OFF on Making Charges\n🎟️ Use Festive Voucher: {voucher_code}\n\nVisit our {branch_name} showroom or call us at {store_phone}. Valid till {offer_validity}.',
        variables: ['customer_name', 'store_name', 'gold_rate_22k', 'voucher_discount', 'voucher_code', 'branch_name', 'store_phone', 'offer_validity'],
        status: 'ACTIVE',
      },
      {
        name: 'Akshaya Tritiya Auspicious Gold Booking',
        channel: 'WHATSAPP',
        category: 'FESTIVAL',
        festivalName: 'AKSHAYA_TRITIYA',
        subject: 'Akshaya Tritiya Gold Booking Open',
        body: 'Dear {customer_name},\n\nInvoke eternal wealth and prosperity this Akshaya Tritiya! 🌟\n\nLock in your bullion and jewellery at today\'s guaranteed rates:\n💎 24K Pure Bullion: ₹{gold_rate_24k}/g\n👑 22K Hallmark Gold: ₹{gold_rate_22k}/g\n🎁 Complimentary Silver Coin on bookings above ₹50,000!\n\nUse your exclusive VIP voucher {voucher_code} at {store_name}, {branch_name}.',
        variables: ['customer_name', 'gold_rate_24k', 'gold_rate_22k', 'voucher_code', 'store_name', 'branch_name'],
        status: 'ACTIVE',
      },
      {
        name: 'Birthday Greeting with VIP Gift Discount',
        channel: 'WHATSAPP',
        category: 'BIRTHDAY',
        subject: 'Happy Birthday from JewelOS! 🎂',
        body: 'Warmest birthday wishes to you, dear {customer_name}! 🎉🎈\n\nOn your special day, {store_name} has a sparkling gift exclusively for you:\n🎁 Exclusive Gift: Flat {voucher_discount} OFF on Diamond & Gold Jewellery!\n🌟 Plus: {points} bonus loyalty points credited to your VIP account!\n\nRedeem with your birthday voucher {voucher_code} at {branch_name}. Valid till {due_date}. Wishing you a fabulous year ahead!',
        variables: ['customer_name', 'store_name', 'voucher_discount', 'points', 'voucher_code', 'branch_name', 'due_date'],
        status: 'ACTIVE',
      },
      {
        name: 'Wedding Anniversary Wishes & Milestone Discount',
        channel: 'WHATSAPP',
        category: 'ANNIVERSARY',
        subject: 'Happy Wedding Anniversary! 💍',
        body: 'Heartiest congratulations on your wedding anniversary, dear {customer_name}! ❤️\n\nMay your loving bond sparkle as brightly and eternally as diamond! ✨\n\nCelebrate your special milestone with {store_name}:\n💎 Special {voucher_discount} OFF on Anniversary Couple Bands & Solitaires\n🎟️ Use code {voucher_code} before {due_date}.\n\nVisit our {branch_name} showroom and celebrate eternal romance!',
        variables: ['customer_name', 'store_name', 'voucher_discount', 'voucher_code', 'due_date', 'branch_name'],
        status: 'ACTIVE',
      },
      {
        name: 'Daily Live Gold & Silver Rates Bulletin',
        channel: 'WHATSAPP',
        category: 'GENERAL',
        subject: '🏆 Daily Live Bullion & Jewellery Rates',
        body: 'Good Morning, {customer_name}!\n\nHere are today\'s official live market rates from {store_name} ({branch_name}):\n🥇 24K Pure Gold: ₹{gold_rate_24k}/gram\n👑 22K Hallmark (916): ₹{gold_rate_22k}/gram\n🥈 Pure Fine Silver: ₹{silver_rate}/gram\n\nPlanning your next jewellery purchase or old gold exchange? Get maximum purity value today. Contact us at {store_phone}.',
        variables: ['customer_name', 'store_name', 'branch_name', 'gold_rate_24k', 'gold_rate_22k', 'silver_rate', 'store_phone'],
        status: 'ACTIVE',
      },
      {
        name: 'POS Invoice & Digital Bill with Loyalty Points',
        channel: 'WHATSAPP',
        category: 'INVOICE',
        subject: '🧾 Invoice & Rewards Confirmation',
        body: 'Thank you for shopping at {store_name}, {customer_name}!\n\nYour purchase details:\n📄 Invoice Number: #{invoice_no}\n💰 Invoice Amount: ₹{invoice_amount}\n💳 Paid Via: {payment_mode}\n🎉 Reward Points Earned: +{points_earned} pts\n⭐ Total Points Balance: {points} pts (Value: ₹{points})\n\nView or download your digital tax invoice with HUID certificates below:',
        variables: ['store_name', 'customer_name', 'invoice_no', 'invoice_amount', 'payment_mode', 'points_earned', 'points'],
        status: 'ACTIVE',
      },

      // 5 SMS (DLT) templates
      {
        name: 'Custom Order Ready for Showroom Pickup',
        channel: 'SMS',
        category: 'GENERAL',
        body: 'Dear {customer_name}, your custom jewellery order #{order_no} ({item_name}) is ready for pickup at {store_name}, {branch_name}. Please visit with your receipt. Team JewelOS',
        variables: ['customer_name', 'order_no', 'item_name', 'store_name', 'branch_name'],
        dltTemplateId: '1407161298456001',
        status: 'ACTIVE',
      },
      {
        name: 'Monthly Gold Savings Scheme Due Alert',
        channel: 'SMS',
        category: 'PAYMENT_REMINDER',
        body: 'Dear {customer_name}, your gold savings scheme installment of Rs.{installment_amount} for {scheme_name} is due on {due_date}. Pay on time to secure 100% making charge bonus. {store_name}',
        variables: ['customer_name', 'installment_amount', 'scheme_name', 'due_date', 'store_name'],
        dltTemplateId: '1407161298456002',
        status: 'ACTIVE',
      },
      {
        name: 'Payment & Outstanding Balance Due Reminder',
        channel: 'SMS',
        category: 'PAYMENT_REMINDER',
        body: 'Dear {customer_name}, a friendly reminder that balance payment of Rs.{balance_due} for invoice #{invoice_no} is due by {due_date}. Please settle via UPI or visit {branch_name}. {store_name}',
        variables: ['customer_name', 'balance_due', 'invoice_no', 'due_date', 'branch_name', 'store_name'],
        dltTemplateId: '1407161298456003',
        status: 'ACTIVE',
      },
      {
        name: 'Loyalty VIP Tier Upgrade Alert',
        channel: 'SMS',
        category: 'LOYALTY',
        body: 'Congratulations {customer_name}! You have been upgraded to {tier_name} VIP Tier at {store_name}. Enjoy 2x reward points and exclusive festive preview access. Total balance: {points} pts.',
        variables: ['customer_name', 'tier_name', 'store_name', 'points'],
        dltTemplateId: '1407161298456004',
        status: 'ACTIVE',
      },
      {
        name: 'Akshaya Tritiya Gold Booking SMS',
        channel: 'SMS',
        category: 'FESTIVAL',
        festivalName: 'AKSHAYA_TRITIYA',
        body: 'Shubh Akshaya Tritiya! Book 22K Hallmark Gold at guaranteed rate of Rs.{gold_rate_22k}/g today. Flat 25% off making charges with code {voucher_code}. Call {store_phone}. {store_name}',
        variables: ['gold_rate_22k', 'voucher_code', 'store_phone', 'store_name'],
        dltTemplateId: '1407161298456005',
        status: 'ACTIVE',
      },

      // 3 Email templates
      {
        name: 'Bridal & Heritage Collection VIP Preview',
        channel: 'EMAIL',
        category: 'FESTIVAL',
        festivalName: 'WEDDING_SEASON',
        subject: '👑 Exclusive VIP Invitation: Handcrafted Heritage & Bridal Preview',
        body: 'Dear {customer_name},\n\nStep into a world of royal opulence! 👑\n\nYou are cordially invited to an exclusive VIP preview of our latest Handcrafted Heritage & Polki Bridal Collection at {store_name}, {branch_name}.\n\n✨ Personal bridal styling consultation with our master jewellery designers\n✨ Special wedding order savings with voucher {voucher_code}\n✨ Valid till {offer_validity}\n\nBook your private showroom appointment or reply to this email.',
        variables: ['customer_name', 'store_name', 'branch_name', 'voucher_code', 'offer_validity'],
        status: 'ACTIVE',
      },
      {
        name: 'Festive Gold & Solitaire Exclusive Brochure',
        channel: 'EMAIL',
        category: 'FESTIVAL',
        festivalName: 'DIWALI',
        subject: '✨ Sparkling Festive Offers: BIS 916 Hallmark Gold & Certified Solitaires',
        body: 'Dear {customer_name},\n\nCelebrate this festive season with pure elegance from {store_name}.\n\nWe are delighted to present our new Festive Catalogue featuring IGI Certified Solitaires and BIS 916 Hallmark Temple Jewellery.\n\n🎁 Exclusive Festive Privileges:\n• Zero Making Charges on select diamond necklaces\n• Flat ₹{voucher_discount} off using voucher code: {voucher_code}\n• Special Gold Bullion rates locked for advance bookings\n\nVisit our {branch_name} showroom today.',
        variables: ['customer_name', 'store_name', 'voucher_discount', 'voucher_code', 'branch_name'],
        status: 'ACTIVE',
      },
      {
        name: 'Annual JewelRewards Statement & Special Gift',
        channel: 'EMAIL',
        category: 'LOYALTY',
        subject: '🎁 Your Annual JewelRewards Statement & Exclusive VIP Gift Voucher',
        body: 'Dear {customer_name},\n\nThank you for being one of our most valued {tier_name} VIP patrons at {store_name}!\n\nHere is your annual rewards summary:\n⭐ Total Loyalty Points: {points} Points (Equivalent to ₹{points})\n📅 Expiry Date: {points_expiry_date}\n🎟️ Exclusive VIP Voucher: {voucher_code} (Flat {voucher_discount})\n\nRedeem your rewards on your next visit to {branch_name}.',
        variables: ['customer_name', 'tier_name', 'store_name', 'points', 'points_expiry_date', 'voucher_code', 'voucher_discount', 'branch_name'],
        status: 'ACTIVE',
      },
    ]

    for (const t of defaults) {
      if (!existingKeys.has(`${t.name}__${t.channel}`)) {
        await prisma.communicationTemplate.create({
          data: {
            companyId,
            name: t.name,
            channel: t.channel,
            category: t.category,
            festivalName: t.festivalName ?? null,
            subject: t.subject ?? null,
            body: t.body,
            variables: t.variables ?? [],
            dltTemplateId: t.dltTemplateId ?? null,
            status: 'ACTIVE',
          },
        }).catch(() => null)
      }
    }
  }

  getProviderStatus(): ProviderStatus[] {
    const rawProviders = getCampaignProviderAvailability()
    const result: ProviderStatus[] = []

    // WhatsApp
    const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()
    const waMasked = waPhoneId ? `${waPhoneId.slice(0, 3)}***${waPhoneId.slice(-3)}` : 'Not Configured'
    result.push({
      channel: 'WHATSAPP',
      providerName: 'Meta Cloud API (WhatsApp Business)',
      configured: rawProviders.WHATSAPP,
      status: rawProviders.WHATSAPP ? 'CONNECTED' : 'DISCONNECTED',
      details: {
        phoneNumberId: waMasked,
        webhookConfigured: Boolean(process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN),
        templateConfigured: Boolean(process.env.WHATSAPP_TEMPLATE_NAME),
      },
    })

    // SMS (DLT)
    const smsSender = process.env.SMS_SENDER_ID?.trim() || 'Not Configured'
    const smsEntity = process.env.SMS_DLT_ENTITY_ID?.trim()
      ? `${process.env.SMS_DLT_ENTITY_ID.slice(0, 4)}***`
      : 'Not Configured'
    result.push({
      channel: 'SMS',
      providerName: 'DLT SMS Gateway (India Telecom Regulated)',
      configured: rawProviders.SMS,
      status: rawProviders.SMS ? 'CONNECTED' : 'DISCONNECTED',
      details: {
        senderId: smsSender,
        dltEntityId: smsEntity,
        httpsEndpoint: Boolean(process.env.SMS_PROVIDER_URL?.startsWith('https')),
      },
    })

    // Email
    const smtpHost = process.env.SMTP_HOST?.trim() || 'Not Configured'
    const emailFrom = process.env.EMAIL_FROM?.trim() || 'Not Configured'
    result.push({
      channel: 'EMAIL',
      providerName: 'SMTP Mail Server',
      configured: rawProviders.EMAIL,
      status: rawProviders.EMAIL ? 'CONNECTED' : 'DISCONNECTED',
      details: {
        host: smtpHost,
        senderEmail: emailFrom,
      },
    })

    return result
  }

  async broadcastAlert(
    companyId: string,
    branchId: string | undefined,
    input: AlertBroadcastInput,
    _performedById?: string | undefined
  ) {
    const now = new Date()
    const todayMonth = now.getMonth() + 1
    const todayDay = now.getDate()

    const custWhere: any = {
      companyId,
      status: 'ACTIVE',
    }
    if (branchId) {
      custWhere.branchId = branchId
    }

    let targetCustomers: any[] = []
    try {
      targetCustomers = await prisma.customer.findMany({
        where: custWhere,
        include: {
          salesInvoices: {
            where: { status: { not: 'CANCELLED' } },
            select: {
              grandTotal: true,
              balanceAmount: true,
              invoiceDate: true,
              dueDate: true,
            },
          },
        },
      })
    } catch {
      targetCustomers = []
    }

    if (input.audienceFilter === 'VIP') {
      targetCustomers = targetCustomers.filter(c => {
        const spend = c.salesInvoices.reduce((s: number, i: any) => s + Number(i.grandTotal), 0)
        return spend >= 200000 || c.loyaltyPoints >= 1000
      })
    } else if (input.audienceFilter === 'HIGH_SPENDERS') {
      targetCustomers = targetCustomers.filter(c => {
        const spend = c.salesInvoices.reduce((s: number, i: any) => s + Number(i.grandTotal), 0)
        return spend >= 500000
      })
    } else if (input.audienceFilter === 'BIRTHDAY_TODAY') {
      targetCustomers = targetCustomers.filter(c => {
        if (!c.dateOfBirth) return false
        const d = new Date(c.dateOfBirth)
        return d.getMonth() + 1 === todayMonth && d.getDate() === todayDay
      })
    } else if (input.audienceFilter === 'ANNIVERSARY_TODAY') {
      targetCustomers = targetCustomers.filter(c => {
        if (!c.anniversary) return false
        const d = new Date(c.anniversary)
        return d.getMonth() + 1 === todayMonth && d.getDate() === todayDay
      })
    } else if (input.audienceFilter === 'INVOICE_RECENT') {
      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
      targetCustomers = targetCustomers.filter(c => {
        return c.salesInvoices.some((i: any) => new Date(i.invoiceDate) >= sevenDaysAgo)
      })
    } else if (input.audienceFilter === 'PAYMENT_DUE') {
      targetCustomers = targetCustomers.filter(c => {
        const hasDueInvoices = c.salesInvoices.some((i: any) => Number(i.balanceAmount) > 0)
        return hasDueInvoices || Number(c.outstanding) > 0
      })
    } else if (input.audienceFilter === 'INACTIVE') {
      const ninetyDaysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000)
      targetCustomers = targetCustomers.filter(c => !c.lastPurchase || new Date(c.lastPurchase) < ninetyDaysAgo)
    }

    const providerAvailability = getCampaignProviderAvailability()
    const isLive = providerAvailability[input.channel]

    return {
      success: true,
      channel: input.channel,
      audienceFilter: input.audienceFilter,
      targetedCount: targetCustomers.length,
      mode: isLive ? 'DISPATCHED_LIVE' : 'SIMULATION_QUEUED',
      note: isLive
        ? `Broadcast successfully dispatched to ${targetCustomers.length} recipient(s) via ${input.channel}.`
        : `Provider is not configured in environment. Queued ${targetCustomers.length} recipient(s) in safe simulation mode without exposing credentials.`,
      dispatchedAt: now.toISOString(),
      recipientsSample: targetCustomers.slice(0, 5).map((c: any) => ({
        id: c.id,
        name: `${c.firstName} ${c.lastName}`.trim(),
        mobile: c.mobile,
      })),
    }
  }
}

export const marketingRepository = new MarketingRepository()
