import type { Request, Response, NextFunction } from 'express'
import { purchasesService, PurchasesService } from './purchases.service'
import {
  createPurchaseRequestSchema,
  createPurchaseOrderSchema,
  updatePurchaseOrderSchema,
  cancelPurchaseOrderSchema,
  approvePurchaseOrderSchema,
  createGoodsReceiptSchema,
  createPurchaseInvoiceSchema,
  createSupplierPaymentSchema,
  createPurchaseReturnSchema,
  updatePurchaseReturnSchema,
  approvePurchaseReturnSchema,
  rejectPurchaseReturnSchema,
  cancelPurchaseReturnSchema,
  postPurchaseReturnSchema,
  adjustReturnCreditSchema,
  refundReturnCreditSchema,
} from './purchases.validator'
import { createSuccessResponse } from '../common/types/api-response'
import { buildTenantScopeTerms, extractRequestedBranchId, isUserAuthorizedForBranch, type AuthenticatedUser } from '../middleware/authorization'
import { ForbiddenError } from '../common/errors/app-error'
import { StandardPermissions } from '../common/constants/permissions'
import type { Prisma } from '@prisma/client'

export class PurchasesController {
  constructor(private readonly service: PurchasesService = purchasesService) {}

  private extractTenantScope<T>(req: Request, res: Response, permission: string): T {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) {
      throw new ForbiddenError('Authentication required to access purchase resources.')
    }

    const companyId = typeof req.query.companyId === 'string' ? req.query.companyId.trim() : undefined
    const branchId = extractRequestedBranchId(req)

    const terms = buildTenantScopeTerms(user.grants, permission, {
      ...(companyId ? { companyId } : {}),
      ...(branchId ? { branchId } : {}),
    })

    if (!terms) {
      throw new ForbiddenError('You do not have permission to access purchase data in this scope.')
    }

    const userCompanyIds = Array.from(new Set(user.grants.map(g => g.companyId).filter(Boolean)))
    const normalizedTerms = terms.map(term => {
      const termWithCompany = { ...term }
      if (!termWithCompany.companyId) {
        if (userCompanyIds.length === 1 && userCompanyIds[0]) {
          termWithCompany.companyId = userCompanyIds[0]
        } else if (userCompanyIds.length > 1) {
          termWithCompany.companyId = { in: userCompanyIds } as any
        }
      }
      return termWithCompany
    })

    return { OR: normalizedTerms } as unknown as T
  }

  private resolveCreateScope(
    req: Request,
    user: AuthenticatedUser,
    body: { companyId?: string | null | undefined; branchId?: string | null | undefined },
    requiredPermission?: string
  ): { companyId: string; branchId: string | undefined } {
    const userCompanyIds = Array.from(new Set(user.grants.map(g => g.companyId).filter(Boolean)))
    const reqCompanyId = body.companyId?.trim()
    const companyId = reqCompanyId || userCompanyIds[0] || ''
    if (reqCompanyId && !userCompanyIds.includes('*') && !userCompanyIds.includes(reqCompanyId)) {
      throw new ForbiddenError('You do not have permission to create purchases for this company.')
    }

    const branchId = extractRequestedBranchId(req) || body.branchId?.trim() || user.grants[0]?.branchId || undefined
    if (branchId && !isUserAuthorizedForBranch(user, branchId)) {
      throw new ForbiddenError('You do not have permission to create purchases for this branch.')
    }

    if (requiredPermission) {
      const terms = buildTenantScopeTerms(user.grants, requiredPermission, {
        ...(companyId ? { companyId } : {}),
        ...(branchId ? { branchId } : {}),
      })
      if (!terms || terms.length === 0) {
        throw new ForbiddenError('You do not have permission to perform this purchase action in this branch or company scope.')
      }
    }

    return { companyId, branchId }
  }

  // ─── Purchase Requests ──────────────────────────────────────────────────
  createRequest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = createPurchaseRequestSchema.parse(req.body)
      const { companyId, branchId } = this.resolveCreateScope(req, user, body, StandardPermissions.PURCHASES_CREATE)

      const result = await this.service.createRequest({
        ...body,
        companyId,
        branchId,
        requestedByUserId: user.id,
      })

      res.status(201).json(createSuccessResponse(result, 'Purchase request created successfully.'))
    } catch (err) {
      next(err)
    }
  }

  listRequests = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope<Prisma.PurchaseRequestWhereInput>(req, res, StandardPermissions.PURCHASES_VIEW)
      const result = await this.service.listRequests(scope)
      res.json(createSuccessResponse(result, 'Purchase requests retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  // ─── Purchase Orders ────────────────────────────────────────────────────
  createOrder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = createPurchaseOrderSchema.parse(req.body)
      const { companyId, branchId } = this.resolveCreateScope(req, user, body, StandardPermissions.PURCHASES_CREATE)

      const result = await this.service.createOrder(
        {
          ...body,
          companyId,
          branchId,
        },
        user.id
      )

      res.status(201).json(createSuccessResponse(result, 'Purchase order created successfully.'))
    } catch (err) {
      next(err)
    }
  }

  updateOrder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = updatePurchaseOrderSchema.parse(req.body)
      const scope = this.extractTenantScope<Prisma.PurchaseOrderWhereInput>(req, res, StandardPermissions.PURCHASES_UPDATE)
      if (body.branchId && !isUserAuthorizedForBranch(user, body.branchId)) {
        throw new ForbiddenError('You do not have permission to assign this branch.')
      }
      const result = await this.service.updateOrder(id, body, user.id, scope)
      res.json(createSuccessResponse(result, 'Purchase order updated successfully.'))
    } catch (err) {
      next(err)
    }
  }

  submitOrder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const scope = this.extractTenantScope<Prisma.PurchaseOrderWhereInput>(req, res, StandardPermissions.PURCHASES_CREATE)
      const result = await this.service.submitOrder(id, user.id, scope)
      res.json(createSuccessResponse(result, 'Purchase order submitted for approval.'))
    } catch (err) {
      next(err)
    }
  }

  cancelOrder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = cancelPurchaseOrderSchema.parse(req.body)
      const scope = this.extractTenantScope<Prisma.PurchaseOrderWhereInput>(req, res, StandardPermissions.PURCHASES_UPDATE)
      const result = await this.service.cancelOrder(id, { cancelledByUserId: user.id, reason: body.reason }, scope)
      res.json(createSuccessResponse(result, 'Purchase order cancelled successfully.'))
    } catch (err) {
      next(err)
    }
  }

  listOrders = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope<Prisma.PurchaseOrderWhereInput>(req, res, StandardPermissions.PURCHASES_VIEW)
      const result = await this.service.listOrders(scope)
      res.json(createSuccessResponse(result, 'Purchase orders retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getOrderById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractTenantScope<Prisma.PurchaseOrderWhereInput>(req, res, StandardPermissions.PURCHASES_VIEW)
      const result = await this.service.getOrderById(id, scope)
      res.json(createSuccessResponse(result, 'Purchase order retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getOrderItems = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractTenantScope<Prisma.PurchaseOrderWhereInput>(req, res, StandardPermissions.PURCHASES_VIEW)
      const result = await this.service.getOrderItems(id, scope)
      res.json(createSuccessResponse(result, 'Purchase order items retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  approveOrder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = approvePurchaseOrderSchema.parse(req.body)

      const scope = this.extractTenantScope<Prisma.PurchaseOrderWhereInput>(req, res, StandardPermissions.PURCHASES_APPROVE)
      const result = await this.service.approveOrder(
        id,
        { approved: body.approved, approvedByUserId: user.id, rejectionReason: body.rejectionReason },
        scope
      )

      res.json(createSuccessResponse(result, `Purchase order ${body.approved ? 'approved' : 'rejected'} successfully.`))
    } catch (err) {
      next(err)
    }
  }

  // ─── Goods Receipt Notes (GRN) ──────────────────────────────────────────
  createGoodsReceipt = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = createGoodsReceiptSchema.parse(req.body)
      const { companyId, branchId } = this.resolveCreateScope(req, user, body, StandardPermissions.PURCHASES_POST)

      if (body.allowOverReceipt) {
        const approveTerms = buildTenantScopeTerms(user.grants, StandardPermissions.PURCHASES_APPROVE, {
          ...(companyId ? { companyId } : {}),
          ...(branchId ? { branchId } : {}),
        })
        if (!approveTerms || approveTerms.length === 0) {
          throw new ForbiddenError('Explicit approval permission (PURCHASES_APPROVE) is required to authorize over-receipt.')
        }
      }

      const result = await this.service.createGoodsReceipt(
        {
          ...body,
          companyId,
          branchId,
        },
        user.id
      )

      res.status(201).json(createSuccessResponse(result, 'Goods receipt posted successfully and stock received into inventory.'))
    } catch (err) {
      next(err)
    }
  }

  listGoodsReceipts = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope<Prisma.GoodsReceiptWhereInput>(req, res, StandardPermissions.PURCHASES_VIEW)
      const result = await this.service.listGoodsReceipts(scope)
      res.json(createSuccessResponse(result, 'Goods receipts retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getGrnById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractTenantScope<Prisma.GoodsReceiptWhereInput>(req, res, StandardPermissions.PURCHASES_VIEW)
      const result = await this.service.getGrnById(id, scope)
      res.json(createSuccessResponse(result, 'Goods receipt retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  // ─── Purchase Invoices ──────────────────────────────────────────────────
  createPurchaseInvoice = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = createPurchaseInvoiceSchema.parse(req.body)
      const { companyId, branchId } = this.resolveCreateScope(req, user, body, StandardPermissions.PURCHASES_CREATE)

      const result = await this.service.createPurchaseInvoice(
        {
          ...body,
          companyId,
          branchId,
        },
        user.id
      )

      res.status(201).json(createSuccessResponse(result, 'Purchase invoice posted successfully and supplier ledger updated.'))
    } catch (err) {
      next(err)
    }
  }

  listInvoices = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope<Prisma.PurchaseInvoiceWhereInput>(req, res, StandardPermissions.PURCHASES_VIEW)
      const result = await this.service.listInvoices(scope)
      res.json(createSuccessResponse(result, 'Purchase invoices retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getInvoiceById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractTenantScope<Prisma.PurchaseInvoiceWhereInput>(req, res, StandardPermissions.PURCHASES_VIEW)
      const result = await this.service.getInvoiceById(id, scope)
      res.json(createSuccessResponse(result, 'Purchase invoice retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  // ─── Supplier Payments ──────────────────────────────────────────────────
  createSupplierPayment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = createSupplierPaymentSchema.parse(req.body)
      const { companyId, branchId } = this.resolveCreateScope(req, user, body, StandardPermissions.PURCHASES_POST)

      const result = await this.service.createSupplierPayment(
        {
          ...body,
          companyId,
          branchId,
        },
        user.id
      )

      res.status(201).json(createSuccessResponse(result, 'Supplier payment completed successfully and ledger debited.'))
    } catch (err) {
      next(err)
    }
  }

  listPayments = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope<Prisma.SupplierPaymentWhereInput>(req, res, StandardPermissions.PURCHASES_VIEW)
      const result = await this.service.listPayments(scope)
      res.json(createSuccessResponse(result, 'Supplier payments retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  // ─── Purchase Returns ───────────────────────────────────────────────────
  createPurchaseReturn = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = createPurchaseReturnSchema.parse(req.body)
      const isPosting = !body.status || body.status === 'POSTED' || body.status === 'COMPLETED'
      const requiredPerm = isPosting ? StandardPermissions.PURCHASES_POST : StandardPermissions.PURCHASES_CREATE
      const { companyId, branchId } = this.resolveCreateScope(req, user, body, requiredPerm)

      const result = await this.service.createPurchaseReturn(
        {
          ...body,
          companyId,
          branchId,
        },
        user.id
      )

      res.status(201).json(createSuccessResponse(result, isPosting ? 'Purchase return posted successfully.' : 'Purchase return saved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  updatePurchaseReturn = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = updatePurchaseReturnSchema.parse(req.body)
      const scope = this.extractTenantScope<Prisma.PurchaseReturnWhereInput>(req, res, StandardPermissions.PURCHASES_UPDATE)
      const result = await this.service.updatePurchaseReturn(id, body, user.id, scope)
      res.json(createSuccessResponse(result, 'Purchase return draft updated successfully.'))
    } catch (err) {
      next(err)
    }
  }

  listPurchaseReturns = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope<Prisma.PurchaseReturnWhereInput>(req, res, StandardPermissions.PURCHASES_VIEW)
      const result = await this.service.listPurchaseReturns(scope)
      res.json(createSuccessResponse(result, 'Purchase returns retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getReturnById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractTenantScope<Prisma.PurchaseReturnWhereInput>(req, res, StandardPermissions.PURCHASES_VIEW)
      const result = await this.service.getReturnById(id, scope)
      res.json(createSuccessResponse(result, 'Purchase return retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  submitPurchaseReturn = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const scope = this.extractTenantScope<Prisma.PurchaseReturnWhereInput>(req, res, StandardPermissions.PURCHASES_CREATE)
      const result = await this.service.submitPurchaseReturn(id, user.id, scope)
      res.json(createSuccessResponse(result, 'Purchase return submitted for approval.'))
    } catch (err) {
      next(err)
    }
  }

  approvePurchaseReturn = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = approvePurchaseReturnSchema.parse(req.body || {})
      const scope = this.extractTenantScope<Prisma.PurchaseReturnWhereInput>(req, res, StandardPermissions.PURCHASES_APPROVE)
      const result = await this.service.approvePurchaseReturn(id, user.id, scope, body)
      res.json(createSuccessResponse(
        result,
        body.postImmediately === false
          ? 'Purchase return approved and ready for posting.'
          : 'Purchase return approved and posted to inventory and supplier ledger.'
      ))
    } catch (err) {
      next(err)
    }
  }

  rejectPurchaseReturn = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = rejectPurchaseReturnSchema.parse(req.body)
      const scope = this.extractTenantScope<Prisma.PurchaseReturnWhereInput>(req, res, StandardPermissions.PURCHASES_APPROVE)
      const result = await this.service.rejectPurchaseReturn(id, user.id, body, scope)
      res.json(createSuccessResponse(result, 'Purchase return rejected.'))
    } catch (err) {
      next(err)
    }
  }

  postPurchaseReturn = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = postPurchaseReturnSchema.parse(req.body || {})
      const scope = this.extractTenantScope<Prisma.PurchaseReturnWhereInput>(req, res, StandardPermissions.PURCHASES_POST)
      const result = await this.service.postPurchaseReturn(id, user.id, body, scope)
      res.json(createSuccessResponse(result, 'Purchase return posted, inventory deducted, and Debit Note issued.'))
    } catch (err) {
      next(err)
    }
  }

  completePurchaseReturn = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = postPurchaseReturnSchema.parse(req.body || {})
      const scope = this.extractTenantScope<Prisma.PurchaseReturnWhereInput>(req, res, StandardPermissions.PURCHASES_POST)
      const result = await this.service.completePurchaseReturn(id, user.id, body, scope)
      res.json(createSuccessResponse(result, 'Purchase return marked completed.'))
    } catch (err) {
      next(err)
    }
  }

  cancelPurchaseReturn = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = cancelPurchaseReturnSchema.parse(req.body || {})
      const scope = this.extractTenantScope<Prisma.PurchaseReturnWhereInput>(req, res, StandardPermissions.PURCHASES_UPDATE)
      const result = await this.service.cancelPurchaseReturn(id, user.id, body, scope)
      res.json(createSuccessResponse(result, 'Purchase return draft cancelled.'))
    } catch (err) {
      next(err)
    }
  }

  adjustReturnCredit = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = adjustReturnCreditSchema.parse(req.body)
      const scope = this.extractTenantScope<Prisma.PurchaseReturnWhereInput>(req, res, StandardPermissions.PURCHASES_POST)
      const result = await this.service.adjustReturnCredit(id, user.id, { ...body, companyId: (scope as any).companyId || '' }, scope)
      res.json(createSuccessResponse(result, 'Supplier credit adjusted against invoice.'))
    } catch (err) {
      next(err)
    }
  }

  refundReturnCredit = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const body = refundReturnCreditSchema.parse(req.body)
      const scope = this.extractTenantScope<Prisma.PurchaseReturnWhereInput>(req, res, StandardPermissions.PURCHASES_POST)
      const result = await this.service.refundReturnCredit(id, user.id, { ...body, companyId: (scope as any).companyId || '' }, scope)
      res.json(createSuccessResponse(result, 'Supplier refund recorded cleanly.'))
    } catch (err) {
      next(err)
    }
  }

  // ─── Supplier Ledger, Payables & Audit ──────────────────────────────────
  getSupplierLedger = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const supplierId = req.params.supplierId as string
      const scope = this.extractTenantScope<Prisma.SupplierLedgerWhereInput>(req, res, StandardPermissions.PURCHASES_VIEW)
      const result = await this.service.getSupplierLedger(supplierId, scope)
      res.json(createSuccessResponse(result, 'Supplier ledger entries retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getSupplierPayableSummary = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const supplierId = req.params.supplierId as string
      const scope = this.extractTenantScope<Prisma.PurchaseInvoiceWhereInput>(req, res, StandardPermissions.PURCHASES_VIEW)
      const result = await this.service.getSupplierPayableSummary(supplierId, scope)
      res.json(createSuccessResponse(result, 'Supplier payable summary retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  listAuditLogs = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope<Prisma.PurchaseAuditLogWhereInput>(req, res, StandardPermissions.PURCHASES_VIEW)
      const entityType = typeof req.query.entityType === 'string' && req.query.entityType.trim() ? req.query.entityType.trim() : undefined
      const entityId = typeof req.query.entityId === 'string' && req.query.entityId.trim() ? req.query.entityId.trim() : undefined
      const result = await this.service.listAuditLogs({
        ...scope,
        ...(entityType ? { entityType } : {}),
        ...(entityId ? { entityId } : {}),
      })
      res.json(createSuccessResponse(result, 'Purchase audit logs retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }
}

export const purchasesController = new PurchasesController()
