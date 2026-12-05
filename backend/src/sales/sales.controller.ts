import type { Request, Response, NextFunction } from 'express'
import { salesService, SalesService } from './sales.service'
import {
  createQuotationSchema,
  createSalesOrderSchema,
  createCustomerAdvanceSchema,
  updateCustomerAdvanceSchema,
  applyCustomerAdvanceSchema,
  createSalesInvoiceSchema,
  createSalesPaymentSchema,
  createSalesReturnSchema,
  createJewelleryExchangeSchema,
  createDeliveryNoteSchema,
  updateDeliveryNoteStatusSchema,
  createStandaloneOldGoldReceiptSchema,
  generateBomFromSalesOrderSchema,
} from './sales.validator'
import { CreateOrderFromSalesOrderSchema } from '../manufacturing/manufacturing.validator'
import { createSuccessResponse } from '../common/types/api-response'
import {
  buildTenantScopeTerms,
  extractRequestedBranchId,
  enforceBranchAuthorization,
  isUserAuthorizedForBranch,
  type AuthenticatedUser,
} from '../middleware/authorization'
import { BadRequestError, ForbiddenError } from '../common/errors/app-error'
import { StandardPermissions } from '../common/constants/permissions'
import { prisma } from '../lib/prisma'
import type { Prisma } from '@prisma/client'

export class SalesController {
  constructor(private readonly service: SalesService = salesService) {}

  private extractTenantScope<T>(req: Request, res: Response, permission: string): T {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) {
      throw new ForbiddenError('Authentication required to access sales resources.')
    }

    const companyId = typeof req.query.companyId === 'string' ? req.query.companyId.trim() : undefined
    const branchId = extractRequestedBranchId(req)

    const terms = buildTenantScopeTerms(user.grants, permission, {
      ...(companyId ? { companyId } : {}),
      ...(branchId ? { branchId } : {}),
    })

    if (!terms) {
      throw new ForbiddenError('You do not have permission to access sales data in this scope.')
    }

    const userCompanyIds = Array.from(new Set(user.grants.map(g => g.companyId).filter(Boolean)))
    const normalizedTerms = terms.map(term => {
      const termWithCompany: any = { ...term }
      if (!termWithCompany.companyId) {
        if (userCompanyIds.length === 1) {
          termWithCompany.companyId = userCompanyIds[0]
        } else if (userCompanyIds.length > 1) {
          termWithCompany.companyId = { in: userCompanyIds }
        }
      }
      return termWithCompany
    })

    return (normalizedTerms.length === 1 ? normalizedTerms[0] : { OR: normalizedTerms }) as unknown as T
  }

  private assertMutationBranch(
    user: AuthenticatedUser,
    requestedBranchId?: string,
    requiredPermission: string = StandardPermissions.SALES_CREATE,
  ): { companyId: string; branchId: string | undefined } {
    const scope = enforceBranchAuthorization(user, requestedBranchId, requiredPermission)
    return { companyId: scope.companyId, branchId: scope.branchId }
  }

  // ─── Quotations ────────────────────────────────────────────────────────
  createQuotation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = createQuotationSchema.parse(req.body)
      const { companyId, branchId } = this.assertMutationBranch(user, body.branchId, StandardPermissions.SALES_CREATE)

      const result = await this.service.createQuotation(
        {
          ...body,
          companyId,
          branchId,
        },
        user.id
      )

      res.status(201).json(createSuccessResponse(result, 'Quotation created successfully.'))
    } catch (err) {
      next(err)
    }
  }

  listQuotations = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope<Prisma.QuotationWhereInput>(req, res, StandardPermissions.SALES_VIEW)
      const result = await this.service.listQuotations(scope)
      res.json(createSuccessResponse(result, 'Quotations retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getQuotationById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractTenantScope<Prisma.QuotationWhereInput>(req, res, StandardPermissions.SALES_VIEW)
      const result = await this.service.getQuotationById(id, scope)
      res.json(createSuccessResponse(result, 'Quotation details retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  // ─── Sales Orders ──────────────────────────────────────────────────────
  createSalesOrder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = createSalesOrderSchema.parse(req.body)
      const { companyId, branchId } = this.assertMutationBranch(user, body.branchId, StandardPermissions.SALES_CREATE)

      const result = await this.service.createSalesOrder(
        {
          ...body,
          companyId,
          branchId,
        },
        user.id
      )

      res.status(201).json(createSuccessResponse(result, 'Sales order created successfully.'))
    } catch (err) {
      next(err)
    }
  }

  listSalesOrders = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope<Prisma.SalesOrderWhereInput>(req, res, StandardPermissions.SALES_VIEW)
      const result = await this.service.listSalesOrders(scope)
      res.json(createSuccessResponse(result, 'Sales orders retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getSalesOrderById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractTenantScope<Prisma.SalesOrderWhereInput>(req, res, StandardPermissions.SALES_VIEW)
      const result = await this.service.getSalesOrderById(id, scope)
      res.json(createSuccessResponse(result, 'Sales order details retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  deleteSalesOrder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const companyId = user.grants[0]?.companyId || ''
      const branchId = extractRequestedBranchId(req)
      const result = await this.service.deleteSalesOrder(id, companyId, branchId)
      res.json(createSuccessResponse(result, 'Sales order deleted successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getSalesOrderManufacturingSummary = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const companyId = user.grants[0]?.companyId || ''
      const branchId = extractRequestedBranchId(req)
      const result = await this.service.getSalesOrderManufacturingSummary(id, companyId, branchId)
      res.json(createSuccessResponse(result, 'Sales order manufacturing summary retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  createProductionOrderFromSalesOrder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = CreateOrderFromSalesOrderSchema.parse(req.body)
      const companyId = user.grants[0]?.companyId || ''
      const branchId = extractRequestedBranchId(req)
      const result = await this.service.createProductionOrderFromSalesOrder(
        id,
        body,
        companyId,
        branchId,
        user.id
      )
      res.status(201).json(createSuccessResponse(result, 'Production order created from sales order successfully.'))
    } catch (err) {
      next(err)
    }
  }

  generateBomFromSalesOrder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = generateBomFromSalesOrderSchema.parse(req.body)
      const itemId = (req.params.itemId as string) || body.salesOrderItemId
      if (!itemId) {
        res.status(400).json({ success: false, message: 'Sales order item ID is required in URL or body.' })
        return
      }
      const companyId = user.grants[0]?.companyId || ''
      const branchId = extractRequestedBranchId(req)
      const result = await this.service.generateBomFromSalesOrderItem(
        id,
        itemId,
        body,
        companyId,
        branchId,
        user.id
      )
      res.status(201).json(createSuccessResponse(result, 'Bill of Materials generated from sales order item successfully.'))
    } catch (err) {
      next(err)
    }
  }

  private extractRawBranchId(req: Request): string | undefined {
    const queryBranch = typeof req.query?.branchId === 'string' ? req.query.branchId.trim() : undefined
    const headerBranch = typeof req.headers?.['x-branch-id'] === 'string' ? (req.headers['x-branch-id'] as string).trim() : undefined
    const raw = queryBranch || headerBranch || undefined
    if (!raw || raw === 'null' || raw === 'undefined') return undefined
    return raw
  }

  private async extractAdvanceScope(
    req: Request,
    res: Response,
    requiredPermission: string | string[],
  ): Promise<Prisma.CustomerAdvanceWhereInput> {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) {
      throw new ForbiddenError('Authentication required to access customer advance resources.')
    }

    const requestedCompanyId = typeof req.query.companyId === 'string' ? req.query.companyId.trim() : undefined
    const requestedBranchId = this.extractRawBranchId(req)
    const enforced = enforceBranchAuthorization(user, requestedBranchId, requiredPermission)

    if (requestedCompanyId && requestedCompanyId !== enforced.companyId) {
      throw new ForbiddenError('Cross-company access to customer advances is forbidden.')
    }

    if (enforced.branchId) {
      const validBranch = await prisma.branch.findFirst({
        where: { id: enforced.branchId, companyId: enforced.companyId },
        select: { id: true },
      })
      if (!validBranch) {
        throw new ForbiddenError('Requested branch does not belong to your authorized company scope.')
      }
      return {
        companyId: enforced.companyId,
        branchId: validBranch.id,
      }
    }

    return {
      companyId: enforced.companyId,
    }
  }

  private async resolveAuthorizedAdvanceBranch(
    req: Request,
    user: AuthenticatedUser,
    bodyBranchId: string | undefined,
    bodyCompanyId: string | undefined,
    customerId: string | undefined,
    requiredPermission: string | string[],
  ): Promise<{ companyId: string; branchId: string }> {
    const cleanBodyBranch = bodyBranchId?.trim() || undefined
    const headerBranch = this.extractRawBranchId(req)
    const requestedBranchId = cleanBodyBranch || headerBranch

    // Validate header branch authorization first if both are provided
    if (cleanBodyBranch && headerBranch && cleanBodyBranch !== headerBranch) {
      enforceBranchAuthorization(user, headerBranch, requiredPermission)
    }

    const enforced = enforceBranchAuthorization(user, requestedBranchId, requiredPermission)

    if (bodyCompanyId && bodyCompanyId.trim() && bodyCompanyId.trim() !== enforced.companyId) {
      throw new ForbiddenError('Cross-company customer advance creation is forbidden.')
    }

    if (enforced.branchId) {
      const validBranch = await prisma.branch.findFirst({
        where: { id: enforced.branchId, companyId: enforced.companyId, status: 'ACTIVE' },
        select: { id: true },
      })
      if (!validBranch) {
        throw new ForbiddenError('Requested branch is invalid, inactive, or outside your authorized company scope.')
      }
      return { companyId: enforced.companyId, branchId: validBranch.id }
    }

    // Multi-branch / Org Admin with no specific branch selected (or __all__):
    // Resolve a guaranteed valid active branch within the authenticated company.
    if (enforced.authorizedBranchIds.length > 0) {
      const assignedActive = await prisma.branch.findFirst({
        where: {
          id: { in: enforced.authorizedBranchIds },
          companyId: enforced.companyId,
          status: 'ACTIVE',
        },
        orderBy: { createdAt: 'asc' },
        select: { id: true },
      })
      if (assignedActive) {
        return { companyId: enforced.companyId, branchId: assignedActive.id }
      }
    }

    if (customerId) {
      const customer = await prisma.customer.findFirst({
        where: { id: customerId, companyId: enforced.companyId },
        select: { branchId: true },
      })
      if (customer?.branchId) {
        const customerBranch = await prisma.branch.findFirst({
          where: { id: customer.branchId, companyId: enforced.companyId, status: 'ACTIVE' },
          select: { id: true },
        })
        if (customerBranch) {
          return { companyId: enforced.companyId, branchId: customerBranch.id }
        }
      }
    }

    const primaryBranch = await prisma.branch.findFirst({
      where: { companyId: enforced.companyId, status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    })
    if (!primaryBranch) {
      throw new BadRequestError('No active branch is configured for your company to record a customer advance.')
    }

    return { companyId: enforced.companyId, branchId: primaryBranch.id }
  }

  // ─── Customer Advances ─────────────────────────────────────────────────
  createCustomerAdvance = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = createCustomerAdvanceSchema.parse(req.body)
      const { companyId, branchId } = await this.resolveAuthorizedAdvanceBranch(
        req,
        user,
        body.branchId,
        body.companyId,
        body.customerId,
        StandardPermissions.SALES_CREATE
      )

      const result = await this.service.createCustomerAdvance(
        {
          ...body,
          companyId,
          branchId,
        },
        user.id
      )

      res.status(201).json(createSuccessResponse(result, 'Customer advance recorded successfully.'))
    } catch (err) {
      next(err)
    }
  }

  listCustomerAdvances = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = await this.extractAdvanceScope(req, res, [
        StandardPermissions.SALES_VIEW,
        StandardPermissions.CUSTOMERS_VIEW,
      ])
      const category = typeof req.query.category === 'string' ? req.query.category.trim() : undefined
      const productId = typeof req.query.productId === 'string' ? req.query.productId.trim() : undefined
      const customerId = typeof req.query.customerId === 'string' ? req.query.customerId.trim() : undefined

      const combinedScope: Prisma.CustomerAdvanceWhereInput = {
        ...scope,
        ...(category ? { category } : {}),
        ...(productId ? { productId } : {}),
        ...(customerId ? { customerId } : {}),
      }

      const result = await this.service.listCustomerAdvances(combinedScope)
      res.json(createSuccessResponse(result, 'Customer advances retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getCustomerAdvanceById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = await this.extractAdvanceScope(req, res, [
        StandardPermissions.SALES_VIEW,
        StandardPermissions.CUSTOMERS_VIEW,
      ])
      const id = req.params.id as string
      const result = await this.service.getCustomerAdvanceById(id, scope)
      res.json(createSuccessResponse(result, 'Customer advance retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  updateCustomerAdvance = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const scope = await this.extractAdvanceScope(req, res, StandardPermissions.SALES_CREATE)
      const id = req.params.id as string
      const body = updateCustomerAdvanceSchema.parse(req.body)
      const result = await this.service.updateCustomerAdvance(id, body, user.id, scope)
      res.json(createSuccessResponse(result, 'Customer advance intended item updated successfully.'))
    } catch (err) {
      next(err)
    }
  }

  deleteCustomerAdvance = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const scope = await this.extractAdvanceScope(req, res, [
        StandardPermissions.SALES_DELETE,
        StandardPermissions.SALES_CANCEL,
        StandardPermissions.SALES_CREATE,
      ])
      const id = req.params.id as string
      const result = await this.service.deleteCustomerAdvance(id, user.id, scope)
      res.json(createSuccessResponse(result, 'Customer advance cancelled and accounting entries reversed successfully.'))
    } catch (err) {
      next(err)
    }
  }

  applyCustomerAdvance = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const scope = await this.extractAdvanceScope(req, res, StandardPermissions.SALES_CREATE)
      const id = req.params.id as string
      const body = applyCustomerAdvanceSchema.parse(req.body)
      const result = await this.service.applyCustomerAdvanceToInvoice(id, body, user.id, scope)
      res.json(createSuccessResponse(result, 'Customer advance applied to sales invoice successfully.'))
    } catch (err) {
      next(err)
    }
  }

  // ─── POS Billing / Sales Invoices ──────────────────────────────────────
  createSalesInvoice = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = createSalesInvoiceSchema.parse(req.body)
      const { companyId, branchId } = this.assertMutationBranch(user, body.branchId, StandardPermissions.SALES_POST)

      const result = await this.service.createSalesInvoice(
        {
          ...body,
          companyId,
          branchId,
        },
        user.id
      )

      res.status(201).json(createSuccessResponse(result, 'Sales invoice posted successfully and inventory updated.'))
    } catch (err) {
      next(err)
    }
  }

  listInvoices = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope<Prisma.SalesInvoiceWhereInput>(req, res, StandardPermissions.SALES_VIEW)
      const customerId = typeof req.query.customerId === 'string' && req.query.customerId.trim() ? req.query.customerId.trim() : undefined
      const queryWhere: Prisma.SalesInvoiceWhereInput = customerId
        ? { AND: [scope, { customerId }] }
        : scope
      const result = await this.service.listInvoices(queryWhere)
      res.json(createSuccessResponse(result, 'Sales invoices retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getInvoiceById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractTenantScope<Prisma.SalesInvoiceWhereInput>(req, res, StandardPermissions.SALES_VIEW)
      const result = await this.service.getInvoiceById(id, scope)
      res.json(createSuccessResponse(result, 'Sales invoice details retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  cancelSalesInvoice = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const id = req.params.id as string
      const reason = (req.body?.reason as string) || 'Cancelled by authorized user'
      const result = await this.service.cancelSalesInvoice(id, reason, user.id)
      res.json(createSuccessResponse(result, 'Sales invoice cancelled successfully. Inventory restocked and points adjusted.'))
    } catch (err) {
      next(err)
    }
  }

  // ─── Sales Payments ────────────────────────────────────────────────────
  createSalesPayment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = createSalesPaymentSchema.parse(req.body)
      const { companyId, branchId } = this.assertMutationBranch(user, body.branchId, StandardPermissions.SALES_PAYMENT)

      const result = await this.service.createSalesPayment(
        {
          ...body,
          companyId,
          branchId,
        },
        user.id
      )

      res.status(201).json(createSuccessResponse(result, 'Sales payment processed successfully.'))
    } catch (err) {
      next(err)
    }
  }

  // ─── Sales Returns ─────────────────────────────────────────────────────
  createSalesReturn = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = createSalesReturnSchema.parse(req.body)
      const { companyId, branchId } = this.assertMutationBranch(user, body.branchId, StandardPermissions.SALES_RETURN)

      const result = await this.service.createSalesReturn(
        {
          ...body,
          companyId,
          branchId,
        },
        user.id
      )

      res.status(201).json(createSuccessResponse(result, 'Sales return processed successfully and inventory restocked.'))
    } catch (err) {
      next(err)
    }
  }

  // ─── Jewellery Exchange & Old Gold ─────────────────────────────────────
  createJewelleryExchange = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = createJewelleryExchangeSchema.parse(req.body)
      const { companyId, branchId } = this.assertMutationBranch(user, body.branchId, StandardPermissions.SALES_EXCHANGE)

      const result = await this.service.createJewelleryExchange(
        {
          ...body,
          companyId,
          branchId,
        },
        user.id
      )

      res.status(201).json(createSuccessResponse(result, 'Jewellery exchange & old gold buyback recorded successfully.'))
    } catch (err) {
      next(err)
    }
  }

  // ─── Delivery Notes ────────────────────────────────────────────────────
  createDeliveryNote = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = createDeliveryNoteSchema.parse(req.body)
      const { companyId, branchId } = this.assertMutationBranch(user, body.branchId, StandardPermissions.SALES_CREATE)

      const result = await this.service.createDeliveryNote({
        ...body,
        companyId,
        branchId,
      })

      res.status(201).json(createSuccessResponse(result, 'Delivery note recorded successfully.'))
    } catch (err) {
      next(err)
    }
  }

  listDeliveryNotes = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope<Prisma.DeliveryNoteWhereInput>(req, res, StandardPermissions.SALES_VIEW)
      const result = await this.service.listDeliveryNotes(scope)
      res.json(createSuccessResponse(result, 'Delivery notes retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getDeliveryNoteById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = String(req.params.id)
      const result = await this.service.getDeliveryNoteById(id)
      if (!result) {
        res.status(404).json({ success: false, error: 'Delivery note not found.' })
        return
      }
      res.json(createSuccessResponse(result, 'Delivery note retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  updateDeliveryStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = String(req.params.id)
      const body = updateDeliveryNoteStatusSchema.parse(req.body)
      const result = await this.service.updateDeliveryNoteStatus(id, body)
      res.json(createSuccessResponse(result, 'Delivery status updated successfully.'))
    } catch (err) {
      next(err)
    }
  }

  // ─── Customer Ledger ───────────────────────────────────────────────────
  getCustomerLedger = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const customerId = req.params.customerId as string
      const scope = this.extractTenantScope<Prisma.CustomerLedgerWhereInput>(req, res, StandardPermissions.SALES_VIEW)
      const result = await this.service.getCustomerLedger(customerId, scope)
      res.json(createSuccessResponse(result, 'Customer ledger entries retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  // ─── Standalone Old Gold Receipts / Buybacks ─────────────────────────────
  createOldGoldReceipt = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = createStandaloneOldGoldReceiptSchema.parse(req.body)
      const { companyId, branchId } = this.assertMutationBranch(user, body.branchId, StandardPermissions.SALES_CREATE)

      const result = await this.service.createOldGoldReceipt(
        {
          ...body,
          companyId,
          branchId,
        },
        user.id
      )

      res.status(201).json(createSuccessResponse(result, 'Old gold buyback receipt recorded successfully.'))
    } catch (err) {
      next(err)
    }
  }

  listOldGoldReceipts = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope<Prisma.OldGoldBuybackWhereInput>(req, res, StandardPermissions.SALES_VIEW)
      const customerId = typeof req.query.customerId === 'string' ? req.query.customerId.trim() : undefined
      const metalType = typeof req.query.metalType === 'string' && req.query.metalType.trim() ? req.query.metalType.trim().toUpperCase() : undefined
      
      const conditions: Prisma.OldGoldBuybackWhereInput[] = []
      if (scope && Object.keys(scope).length > 0) conditions.push(scope)
      if (customerId) conditions.push({ customerId })
      if (metalType && metalType !== 'ALL') conditions.push({ metalType })

      const queryScope: Prisma.OldGoldBuybackWhereInput = conditions.length === 0
        ? {}
        : conditions.length === 1
          ? conditions[0]!
          : { AND: conditions }

      const result = await this.service.listOldGoldReceipts(queryScope)
      res.json(createSuccessResponse(result, 'Old gold receipts retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getOldGoldReceiptById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractTenantScope<Prisma.OldGoldBuybackWhereInput>(req, res, StandardPermissions.SALES_VIEW)
      const result = await this.service.getOldGoldReceiptById(id, scope)
      res.json(createSuccessResponse(result, 'Old gold receipt retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  uploadOldGoldPhoto = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.file) {
        res.status(400).json({ success: false, message: 'No file uploaded or invalid file format.' })
        return
      }
      const fileUrl = `/uploads/old-gold/${req.file.filename}`
      res.status(201).json(createSuccessResponse({ url: fileUrl, filename: req.file.filename }, 'Photo uploaded successfully.'))
    } catch (err) {
      next(err)
    }
  }
}

export const salesController = new SalesController()
