import { Prisma } from '@prisma/client'
import { crmLeadsRepository, CrmLeadsRepository } from './crm-leads.repository'
import {
  CreateCrmLeadInput,
  UpdateCrmLeadInput,
  ConvertCrmLeadInput,
  AddCrmLeadInteractionInput,
  ListCrmLeadsQuery,
  CrmLeadMetrics,
} from './crm-leads.types'
import { NotFoundError, BadRequestError, ConflictError } from '../common/errors/app-error'

export interface TenantContext {
  companyId: string
  branchId?: string | null | undefined
}

export interface UserContext {
  id: string
  name: string
}

export class CrmLeadsService {
  constructor(private readonly repository: CrmLeadsRepository = crmLeadsRepository) {}

  async listLeads(scopeWhere: Prisma.CrmLeadWhereInput, query: ListCrmLeadsQuery) {
    const andConditions: Prisma.CrmLeadWhereInput[] = [scopeWhere]

    if (query.stage && query.stage !== 'ALL') {
      andConditions.push({ stage: query.stage })
    }

    if (query.source && query.source !== 'ALL') {
      andConditions.push({ source: query.source })
    }

    if (query.assignedTo) {
      andConditions.push({ assignedTo: query.assignedTo })
    }

    if (query.overdueOnly === 'true') {
      const now = new Date()
      andConditions.push({
        stage: { notIn: ['WON', 'LOST'] },
        nextFollowUp: { lt: now },
      })
    }

    if (query.search && query.search.trim()) {
      const q = query.search.trim()
      andConditions.push({
        OR: [
          { customerName: { contains: q, mode: 'insensitive' } },
          { mobile: { contains: q } },
          { productInterest: { contains: q, mode: 'insensitive' } },
          { productSku: { contains: q, mode: 'insensitive' } },
        ],
      })
    }

    const where: Prisma.CrmLeadWhereInput = { AND: andConditions }
    const [items, total] = await Promise.all([
      this.repository.findMany(where, {
        skip: query.offset,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.repository.count(where),
    ])

    return {
      items,
      total,
      limit: query.limit,
      offset: query.offset,
    }
  }

  async getMetrics(scopeWhere: Prisma.CrmLeadWhereInput): Promise<CrmLeadMetrics> {
    return this.repository.getMetrics(scopeWhere)
  }

  async getLeadById(id: string, scopeWhere: Prisma.CrmLeadWhereInput) {
    const lead = await this.repository.findById(id, scopeWhere)
    if (!lead) {
      throw new NotFoundError('CRM Lead not found or you do not have permission to access it.')
    }
    return lead
  }

  async createLead(input: CreateCrmLeadInput, tenant: TenantContext, actor?: UserContext) {
    let finalCustomerName = input.customerName.trim()
    let finalMobile = input.mobile.trim()
    let linkedCustomerId = input.customerId || null

    // 1. Customer validation if customerId supplied
    if (linkedCustomerId) {
      const existingCustomer = await this.repository.findCustomer(linkedCustomerId, tenant.companyId)
      if (!existingCustomer) {
        throw new NotFoundError('Selected customer does not exist in this company.')
      }
      if (!finalCustomerName) {
        finalCustomerName = `${existingCustomer.firstName} ${existingCustomer.lastName}`.trim()
      }
      if (!finalMobile) {
        finalMobile = existingCustomer.mobile || ''
      }
    }

    // 2. Product validation if productId supplied
    let linkedProductId = input.productId || null
    let productSku = input.productSku || null
    let estimatedValue = input.estimatedValue || 0

    if (linkedProductId) {
      const existingProduct = await this.repository.findProduct(linkedProductId, tenant.companyId)
      if (!existingProduct) {
        throw new NotFoundError('Selected product does not exist in this company.')
      }
      if (existingProduct.status !== 'ACTIVE') {
        throw new BadRequestError('Selected showroom product is not available or inactive.')
      }
      productSku = existingProduct.sku
      if (!estimatedValue && existingProduct.sellingPrice) {
        estimatedValue = Number(existingProduct.sellingPrice)
      }
    }

    // 3. Duplicate detection
    const existingActiveLead = await this.repository.findActiveDuplicate(tenant.companyId, finalMobile, linkedCustomerId)

    const createData: Prisma.CrmLeadCreateInput = {
      company: { connect: { id: tenant.companyId } },
      ...(tenant.branchId ? { branch: { connect: { id_companyId: { id: tenant.branchId, companyId: tenant.companyId } } } } : {}),
      ...(linkedCustomerId ? { customer: { connect: { id: linkedCustomerId } } } : {}),
      ...(linkedProductId ? { product: { connect: { id: linkedProductId } } } : {}),
      productSku,
      customerName: finalCustomerName,
      mobile: finalMobile,
      stage: input.stage || 'LEAD',
      productInterest: (input.productInterest || 'General Jewellery Inquiry').trim(),
      estimatedValue: new Prisma.Decimal(estimatedValue),
      source: input.source || 'WALK_IN',
      leadScore: input.leadScore ?? 50,
      lastInteraction: new Date(),
      nextFollowUp: input.nextFollowUp ? new Date(input.nextFollowUp) : null,
      assignedTo: input.assignedTo?.trim() || actor?.name || 'Staff',
      assignedToEmployeeId: input.assignedToEmployeeId || null,
      notes: input.notes?.trim() || (existingActiveLead ? `Note: Customer already has active lead #${existingActiveLead.id} in stage ${existingActiveLead.stage}.` : null),
    }

    const lead = await this.repository.create(createData)

    // Log initial creation interaction
    const sourceStr = input.source || 'WALK_IN'
    await this.repository.createInteraction({
      lead: { connect: { id: lead.id } },
      type: sourceStr === 'WALK_IN' ? 'STORE_VISIT' : sourceStr === 'PHONE_CALL' ? 'CALL' : 'NOTE',
      summary: `Lead created from ${sourceStr.replace(/_/g, ' ')}. Interest: ${lead.productInterest}`,
      performedBy: actor?.name || 'Staff',
      completedAt: new Date(),
    })

    return lead
  }

  async updateLead(id: string, input: UpdateCrmLeadInput, scopeWhere: Prisma.CrmLeadWhereInput, actor?: UserContext) {
    const existing = await this.repository.findById(id, scopeWhere)
    if (!existing) {
      throw new NotFoundError('CRM Lead not found or you do not have permission to access it.')
    }

    if (input.stage === 'WON' && existing.stage !== 'WON') {
      throw new BadRequestError('To mark a lead as WON, convert it by providing a genuine completed sales invoice.')
    }

    const updateData: Prisma.CrmLeadUpdateInput = {}

    if (input.stage !== undefined) updateData.stage = input.stage
    if (input.productInterest !== undefined) updateData.productInterest = input.productInterest.trim()
    if (input.estimatedValue !== undefined) updateData.estimatedValue = new Prisma.Decimal(input.estimatedValue)
    if (input.source !== undefined) updateData.source = input.source
    if (input.leadScore !== undefined) updateData.leadScore = input.leadScore
    if (input.nextFollowUp !== undefined) {
      updateData.nextFollowUp = input.nextFollowUp ? new Date(input.nextFollowUp) : null
    }
    if (input.assignedTo !== undefined) updateData.assignedTo = input.assignedTo?.trim() || null
    if (input.assignedToEmployeeId !== undefined) updateData.assignedToEmployeeId = input.assignedToEmployeeId || null
    if (input.notes !== undefined) updateData.notes = input.notes?.trim() || null
    if (input.lostReason !== undefined) updateData.lostReason = input.lostReason?.trim() || null

    const updated = await this.repository.update(id, updateData)

    if (input.stage && input.stage !== existing.stage) {
      await this.repository.createInteraction({
        lead: { connect: { id: updated.id } },
        type: 'NOTE',
        summary: `Stage updated from ${existing.stage} to ${input.stage}${input.lostReason ? ` (Reason: ${input.lostReason})` : ''}`,
        performedBy: actor?.name || 'Staff',
        completedAt: new Date(),
      })
    }

    return updated
  }

  async convertLeadToSale(
    leadId: string,
    input: ConvertCrmLeadInput,
    scopeWhere: Prisma.CrmLeadWhereInput,
    tenant: TenantContext,
    actor?: UserContext
  ) {
    const lead = await this.repository.findById(leadId, scopeWhere)
    if (!lead) {
      throw new NotFoundError('CRM Lead not found or you do not have permission to access it.')
    }

    if (lead.stage === 'WON') {
      throw new BadRequestError('This lead has already been marked as WON.')
    }

    // 1. Verify SalesInvoice belongs to the company
    const invoice = await this.repository.findSalesInvoice(input.convertedInvoiceId, tenant.companyId)
    if (!invoice) {
      throw new NotFoundError('Sales invoice not found in this company.')
    }

    // 2. Branch isolation check if lead has a specific branch
    if (lead.branchId && invoice.branchId && lead.branchId !== invoice.branchId) {
      throw new BadRequestError('Invoice branch does not match lead branch.')
    }

    // 3. Ensure invoice is genuine, completed and eligible (never CANCELLED or RETURNED)
    const validInvoiceStatuses = ['POSTED', 'PARTIALLY_PAID', 'PAID']
    if (!validInvoiceStatuses.includes(invoice.status)) {
      if (invoice.status === 'CANCELLED') {
        throw new BadRequestError('Cannot convert lead: the selected sales invoice has been CANCELLED.')
      }
      if (invoice.status === 'RETURNED') {
        throw new BadRequestError('Cannot convert lead: the selected sales invoice has been RETURNED.')
      }
      if (invoice.status === 'DRAFT') {
        throw new BadRequestError('Cannot convert lead: the sales invoice is still in DRAFT status.')
      }
      throw new BadRequestError(`Cannot convert lead: sales invoice status is '${invoice.status}'.`)
    }

    // 4. Ensure invoice is not already converted to another lead
    const existingConversion = await this.repository.findLeadByConvertedInvoiceId(invoice.id)
    if (existingConversion && existingConversion.id !== lead.id) {
      throw new ConflictError(
        `Sales invoice #${invoice.invoiceNumber} has already been converted to lead '${existingConversion.customerName}' (#${existingConversion.id}).`
      )
    }

    // 5. Connect lead to invoice and record actual converted revenue
    const convertedRevenue = invoice.grandTotal

    const updated = await this.repository.update(lead.id, {
      stage: 'WON',
      leadScore: 100,
      convertedInvoice: { connect: { id: invoice.id } },
      convertedInvoiceNumber: invoice.invoiceNumber,
      convertedRevenue,
      convertedAt: new Date(),
      lastInteraction: new Date(),
      notes: input.notes?.trim() ? `${lead.notes ? lead.notes + '\n' : ''}${input.notes.trim()}` : lead.notes,
    })

    // 6. Log interaction record
    await this.repository.createInteraction({
      lead: { connect: { id: lead.id } },
      type: 'STORE_VISIT',
      summary: `Deal WON & Converted! Linked to invoice ${invoice.invoiceNumber} for ₹${Number(convertedRevenue).toLocaleString('en-IN')}.`,
      performedBy: actor?.name || 'Staff',
      completedAt: new Date(),
    })

    return updated
  }

  async addInteraction(
    leadId: string,
    input: AddCrmLeadInteractionInput,
    scopeWhere: Prisma.CrmLeadWhereInput,
    actor?: UserContext
  ) {
    const lead = await this.repository.findById(leadId, scopeWhere)
    if (!lead) {
      throw new NotFoundError('CRM Lead not found or you do not have permission to access it.')
    }

    const interaction = await this.repository.createInteraction({
      lead: { connect: { id: leadId } },
      type: input.type,
      summary: input.summary.trim(),
      outcome: input.outcome?.trim() || null,
      scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : null,
      completedAt: input.completedAt ? new Date(input.completedAt) : new Date(),
      performedBy: input.performedBy?.trim() || actor?.name || 'Staff',
    })

    const updateLeadData: Prisma.CrmLeadUpdateInput = {
      lastInteraction: new Date(),
    }
    if (input.nextFollowUp) {
      updateLeadData.nextFollowUp = new Date(input.nextFollowUp)
    }

    await this.repository.update(leadId, updateLeadData)

    return interaction
  }

  async deleteLead(id: string, scopeWhere: Prisma.CrmLeadWhereInput) {
    const lead = await this.repository.findById(id, scopeWhere)
    if (!lead) {
      throw new NotFoundError('CRM Lead not found or you do not have permission to access it.')
    }
    return this.repository.delete(id)
  }
}

export const crmLeadsService = new CrmLeadsService()
