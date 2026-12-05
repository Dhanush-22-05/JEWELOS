import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'

export class CrmLeadsRepository {
  async findMany(
    where: Prisma.CrmLeadWhereInput,
    options: { skip?: number | undefined; take?: number | undefined; orderBy?: Prisma.CrmLeadOrderByWithRelationInput | undefined } = {}
  ) {
    const findArgs: Prisma.CrmLeadFindManyArgs = {
      where,
      orderBy: options.orderBy || { createdAt: 'desc' },
      include: {
        customer: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            mobile: true,
            city: true,
            outstanding: true,
            loyaltyPoints: true,
          },
        },
        product: {
          select: {
            id: true,
            sku: true,
            name: true,
            metalType: true,
            purity: true,
            grossWeight: true,
            netWeight: true,
            sellingPrice: true,
            status: true,
            description: true,
          },
        },
        convertedInvoice: {
          select: {
            id: true,
            invoiceNumber: true,
            grandTotal: true,
            status: true,
            invoiceDate: true,
          },
        },
        interactions: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
    }

    if (typeof options.skip === 'number') {
      findArgs.skip = options.skip
    }
    if (typeof options.take === 'number') {
      findArgs.take = options.take
    }

    return prisma.crmLead.findMany(findArgs)
  }

  async count(where: Prisma.CrmLeadWhereInput) {
    return prisma.crmLead.count({ where })
  }

  async findById(id: string, whereScope?: Prisma.CrmLeadWhereInput) {
    const where: Prisma.CrmLeadWhereInput = whereScope ? { AND: [{ id }, whereScope] } : { id }
    return prisma.crmLead.findFirst({
      where,
      include: {
        customer: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            mobile: true,
            city: true,
            outstanding: true,
            loyaltyPoints: true,
          },
        },
        product: {
          select: {
            id: true,
            sku: true,
            name: true,
            metalType: true,
            purity: true,
            grossWeight: true,
            netWeight: true,
            sellingPrice: true,
            status: true,
            description: true,
          },
        },
        convertedInvoice: {
          select: {
            id: true,
            invoiceNumber: true,
            grandTotal: true,
            status: true,
            invoiceDate: true,
          },
        },
        interactions: {
          orderBy: { createdAt: 'desc' },
        },
      },
    })
  }

  async findActiveDuplicate(companyId: string, mobile: string, customerId?: string | null) {
    const orConditions: Prisma.CrmLeadWhereInput[] = [{ mobile: mobile.trim() }]
    if (customerId) {
      orConditions.push({ customerId })
    }

    return prisma.crmLead.findFirst({
      where: {
        companyId,
        stage: { in: ['LEAD', 'OPPORTUNITY', 'NEGOTIATION'] },
        OR: orConditions,
      },
      select: {
        id: true,
        customerName: true,
        mobile: true,
        stage: true,
        productInterest: true,
        createdAt: true,
      },
    })
  }

  async create(data: Prisma.CrmLeadCreateInput) {
    return prisma.crmLead.create({
      data,
      include: {
        customer: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            mobile: true,
          },
        },
        product: {
          select: {
            id: true,
            sku: true,
            name: true,
            sellingPrice: true,
          },
        },
        interactions: true,
      },
    })
  }

  async update(id: string, data: Prisma.CrmLeadUpdateInput) {
    return prisma.crmLead.update({
      where: { id },
      data,
      include: {
        customer: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            mobile: true,
          },
        },
        product: {
          select: {
            id: true,
            sku: true,
            name: true,
            sellingPrice: true,
          },
        },
        convertedInvoice: {
          select: {
            id: true,
            invoiceNumber: true,
            grandTotal: true,
            status: true,
          },
        },
        interactions: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
    })
  }

  async delete(id: string) {
    return prisma.crmLead.delete({
      where: { id },
    })
  }

  async createInteraction(data: Prisma.CrmLeadInteractionCreateInput) {
    return prisma.crmLeadInteraction.create({
      data,
    })
  }

  async findCustomer(id: string, companyId: string) {
    return prisma.customer.findFirst({
      where: { id, companyId },
    })
  }

  async findProduct(id: string, companyId: string) {
    return prisma.product.findFirst({
      where: { id, companyId },
    })
  }

  async findSalesInvoice(id: string, companyId: string) {
    return prisma.salesInvoice.findFirst({
      where: { id, companyId },
      include: {
        customer: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            mobile: true,
          },
        },
      },
    })
  }

  async findLeadByConvertedInvoiceId(convertedInvoiceId: string) {
    return prisma.crmLead.findUnique({
      where: { convertedInvoiceId },
    })
  }

  async getMetrics(scopeWhere: Prisma.CrmLeadWhereInput) {
    const totalInquiries = await prisma.crmLead.count({ where: scopeWhere })

    const activePipeline = await prisma.crmLead.count({
      where: {
        AND: [scopeWhere, { stage: { in: ['LEAD', 'OPPORTUNITY', 'NEGOTIATION'] } }],
      },
    })

    const wonCount = await prisma.crmLead.count({
      where: {
        AND: [scopeWhere, { stage: 'WON' }],
      },
    })

    const lostCount = await prisma.crmLead.count({
      where: {
        AND: [scopeWhere, { stage: 'LOST' }],
      },
    })

    const revenueAggregation = await prisma.crmLead.aggregate({
      where: {
        AND: [scopeWhere, { stage: 'WON', convertedRevenue: { not: null } }],
      },
      _sum: {
        convertedRevenue: true,
      },
    })

    const now = new Date()
    const overdueFollowUpCount = await prisma.crmLead.count({
      where: {
        AND: [
          scopeWhere,
          {
            stage: { notIn: ['WON', 'LOST'] },
            nextFollowUp: { lt: now },
          },
        ],
      },
    })

    const actualConvertedRevenue = Number(revenueAggregation._sum.convertedRevenue || 0)
    const conversionRate = totalInquiries > 0 ? Math.round((wonCount / totalInquiries) * 100) : 0

    return {
      totalInquiries,
      activePipeline,
      wonCount,
      lostCount,
      actualConvertedRevenue,
      conversionRate,
      overdueFollowUpCount,
    }
  }
}

export const crmLeadsRepository = new CrmLeadsRepository()
