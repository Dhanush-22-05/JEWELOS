import { createHash, randomInt, randomUUID } from 'node:crypto'
import { prisma } from '../lib/prisma'
import { Prisma } from '@prisma/client'
import { approvalsRepository, ApprovalsRepository } from './approvals.repository'
import { purchasesRepository } from '../purchases/purchases.repository'
import { inventoryRepository } from '../inventory/inventory.repository'
import { BadRequestError, ForbiddenError, NotFoundError } from '../common/errors/app-error'
import {
  ApprovalRequestTypes,
  type CreateApprovalRequestDto,
  type ApproveRequestDto,
  type RejectRequestDto,
  type ListApprovalsQuery,
} from './approvals.types'
import {
  discountExceptionPayloadSchema,
  invoiceCancellationPayloadSchema,
  stockTransferExceptionPayloadSchema,
  purchaseOrderExceptionPayloadSchema,
  stockAdjustmentExceptionPayloadSchema,
  customerCreditLimitExceptionPayloadSchema,
  paymentRefundExceptionPayloadSchema,
  complianceHallmarkingExceptionPayloadSchema,
  meltingBatchApprovalPayloadSchema,
} from './approvals.validator'
import { meltingRepository } from '../metals/melting.repository'
import { StandardPermissions } from '../common/constants/permissions'
import {
  hasPermission,
  isOrganizationAdmin,
  isUserAuthorizedForBranch,
  type AuthenticatedUser,
} from '../middleware/authorization'

export class ApprovalsService {
  constructor(private readonly repo: ApprovalsRepository = approvalsRepository) {}

  // ── Create Request ──────────────────────────────────────────────────────────
  async createRequest(
    dto: CreateApprovalRequestDto,
    user: AuthenticatedUser,
    companyId: string,
    defaultBranchId?: string | undefined,
    clientIp?: string | undefined,
    userAgent?: string | undefined,
  ) {
    const branchId = dto.branchId || defaultBranchId || null
    let isSensitive = Boolean(dto.isSensitive)

    // Validate payload according to the 8 specific request types
    switch (dto.requestType) {
      case ApprovalRequestTypes.DISCOUNT_EXCEPTION: {
        const payload = discountExceptionPayloadSchema.parse(dto.payload)
        if (payload.requestedDiscountPct <= payload.permittedDiscountPct) {
          throw new BadRequestError('Requested discount does not exceed the permitted discount limit.')
        }
        if (payload.requestedDiscountPct >= 10 || payload.discountAmount >= 10000) {
          isSensitive = true
        }
        break
      }

      case ApprovalRequestTypes.INVOICE_CANCELLATION: {
        const payload = invoiceCancellationPayloadSchema.parse(dto.payload)
        // Check invoice existence and current status
        const invoice = await prisma.salesInvoice.findFirst({
          where: { id: payload.invoiceId, companyId },
          select: { id: true, status: true, grandTotal: true, paidAmount: true },
        })
        if (!invoice) {
          throw new NotFoundError('Invoice not found for cancellation.')
        }
        if (invoice.status === 'CANCELLED') {
          throw new BadRequestError('Invoice is already cancelled.')
        }
        // Invoices affect books and always require sensitive OTP authorization
        isSensitive = true
        break
      }

      case ApprovalRequestTypes.STOCK_TRANSFER_EXCEPTION: {
        const payload = stockTransferExceptionPayloadSchema.parse(dto.payload)
        if (payload.totalGrossWeight && payload.totalGrossWeight >= 500) {
          isSensitive = true
        }
        break
      }

      case ApprovalRequestTypes.PURCHASE_ORDER_EXCEPTION: {
        const payload = purchaseOrderExceptionPayloadSchema.parse(dto.payload)
        if (payload.amount >= 500000) {
          isSensitive = true
        }
        break
      }

      case ApprovalRequestTypes.STOCK_ADJUSTMENT_EXCEPTION: {
        const payload = stockAdjustmentExceptionPayloadSchema.parse(dto.payload)
        if (payload.adjustmentType === 'SCRAP' || payload.adjustmentType === 'VARIANCE_WRITE_OFF' || Math.abs(payload.requestedAdjustment) >= 5) {
          isSensitive = true
        }
        break
      }

      case ApprovalRequestTypes.CUSTOMER_CREDIT_LIMIT_EXCEPTION: {
        const payload = customerCreditLimitExceptionPayloadSchema.parse(dto.payload)
        if (payload.requestedCreditLimit >= 100000) {
          isSensitive = true
        }
        break
      }

      case ApprovalRequestTypes.PAYMENT_REFUND_EXCEPTION: {
        paymentRefundExceptionPayloadSchema.parse(dto.payload)
        isSensitive = true
        break
      }

      case ApprovalRequestTypes.COMPLIANCE_HALLMARKING_EXCEPTION: {
        complianceHallmarkingExceptionPayloadSchema.parse(dto.payload)
        // Compliance exemptions are strictly sensitive and require OTP
        isSensitive = true
        break
      }

      case ApprovalRequestTypes.MELTING_BATCH_APPROVAL: {
        meltingBatchApprovalPayloadSchema.parse(dto.payload)
        isSensitive = false
        break
      }

      default:
        throw new BadRequestError(`Unsupported request type: ${dto.requestType}`)
    }

    const requestNumber = await this.repo.generateNextRequestNumber(companyId)

    const request = await this.repo.create({
      requestNumber,
      requestType: dto.requestType,
      title: dto.title,
      reason: dto.reason,
      amount: dto.amount !== undefined ? dto.amount : null,
      status: 'PENDING',
      isSensitive,
      otpRequired: isSensitive,
      payload: dto.payload,
      companyId,
      branchId,
      requesterId: user.id,
    })

    await this.repo.createAuditLog({
      approvalRequestId: request.id,
      action: 'CREATED',
      performedById: user.id,
      performedByName: request.requester?.name || 'User',
      ipAddress: clientIp ?? null,
      userAgent: userAgent ?? null,
      metadata: { requestNumber, requestType: dto.requestType, isSensitive },
    })

    return request
  }

  // ── List & Queries ──────────────────────────────────────────────────────────
  async listRequests(
    query: ListApprovalsQuery,
    companyId: string,
    authorizedBranchIds?: string[] | undefined,
    allowedRequestTypes?: string[] | undefined,
  ) {
    return this.repo.findMany(query, { companyId, branchIds: authorizedBranchIds, allowedRequestTypes })
  }

  async getCounts(
    companyId: string,
    authorizedBranchIds?: string[] | undefined,
    allowedRequestTypes?: string[] | undefined,
  ) {
    return this.repo.getCounts({ companyId, branchIds: authorizedBranchIds, allowedRequestTypes })
  }

  async getById(
    id: string,
    companyId: string,
    authorizedBranchIds?: string[] | undefined,
    allowedRequestTypes?: string[] | undefined,
  ) {
    const request = await this.repo.findById(id, { companyId, branchIds: authorizedBranchIds, allowedRequestTypes })
    if (!request) {
      throw new NotFoundError('Approval request not found.')
    }
    return request
  }

  // ── Send OTP for Sensitive Request ──────────────────────────────────────────
  async sendOtp(id: string, user: AuthenticatedUser, companyId: string, clientIp?: string | undefined, userAgent?: string | undefined) {
    const request = await this.repo.findById(id, { companyId })
    if (!request) {
      throw new NotFoundError('Approval request not found.')
    }

    if (request.status !== 'PENDING') {
      throw new BadRequestError(`Cannot send OTP for a request in ${request.status} status.`)
    }

    if (!request.otpRequired && !request.isSensitive) {
      return { message: 'OTP is not required for this request.', otpRequired: false }
    }

    // Generate 6-digit OTP
    const rawOtp = randomInt(100000, 999999).toString()
    const otpCodeHash = createHash('sha256').update(rawOtp).digest('hex')
    const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000) // 10 minutes

    await this.repo.updateOtp(id, otpCodeHash, otpExpiresAt)

    await this.repo.createAuditLog({
      approvalRequestId: id,
      action: 'OTP_SENT',
      performedById: user.id,
      ipAddress: clientIp ?? null,
      userAgent: userAgent ?? null,
      metadata: { expiresAt: otpExpiresAt.toISOString() },
    })

    const isDevelopment = process.env.NODE_ENV !== 'production' || process.env.APP_ENV === 'test'

    return {
      message: 'OTP has been dispatched to authorized phone/email.',
      otpRequired: true,
      expiresAt: otpExpiresAt.toISOString(),
      debugOtp: isDevelopment ? rawOtp : undefined,
    }
  }

  // ── Approve Request ─────────────────────────────────────────────────────────
  async approve(
    id: string,
    dto: ApproveRequestDto,
    user: AuthenticatedUser,
    companyId: string,
    clientIp?: string | undefined,
    userAgent?: string | undefined,
  ) {
    const request = await this.repo.findById(id, { companyId })
    if (!request) {
      throw new NotFoundError('Approval request not found.')
    }

    // Security Check 1: Idempotency / Concurrency Check
    if (request.status !== 'PENDING') {
      throw new BadRequestError(`Approval request has already been ${request.status.toLowerCase()}.`)
    }

    // Security Check 2: Self-approval prevention (unless explicitly permitted by company policy)
    if (user.id === request.requesterId) {
      const allowSelfApproval = await (this.repo.isSelfApprovalAllowed?.(companyId) ?? Promise.resolve(false))
      if (!allowSelfApproval) {
        throw new ForbiddenError('Self-approval is forbidden. Users cannot approve their own requests.')
      }
    }

    // Security Check 2b: Branch & permission scoping
    if (request.branchId && user.grants?.length > 0 && !isUserAuthorizedForBranch(user, request.branchId)) {
      throw new ForbiddenError('You do not have permission to approve requests in this branch.')
    }
    if (user.grants?.length > 0) {
      const canApproveType =
        request.requestType === ApprovalRequestTypes.MELTING_BATCH_APPROVAL
          ? isOrganizationAdmin(user) ||
            hasPermission(user, StandardPermissions.APPROVALS_APPROVE) ||
            hasPermission(user, StandardPermissions.METALS_APPROVE) ||
            hasPermission(user, StandardPermissions.METAL_RATES_APPROVE)
          : isOrganizationAdmin(user) || hasPermission(user, StandardPermissions.APPROVALS_APPROVE)

      if (!canApproveType) {
        throw new ForbiddenError('You do not have permission to approve this request type.')
      }
    }

    // Security Check 3: OTP Verification for Sensitive Requests
    if (request.otpRequired || request.isSensitive) {
      if (!dto.otp) {
        throw new BadRequestError('OTP verification is required before approving this sensitive request.')
      }

      if (!request.otpCodeHash || !request.otpExpiresAt) {
        throw new BadRequestError('OTP has not been generated for this request. Please click Send OTP first.')
      }

      if (new Date() > new Date(request.otpExpiresAt)) {
        throw new BadRequestError('The OTP has expired. Please request a new OTP.')
      }

      const inputHash = createHash('sha256').update(dto.otp.trim()).digest('hex')
      if (inputHash !== request.otpCodeHash) {
        await this.repo.createAuditLog({
          approvalRequestId: id,
          action: 'OTP_FAILED',
          performedById: user.id,
          ipAddress: clientIp ?? null,
          userAgent: userAgent ?? null,
          metadata: { reason: 'Incorrect OTP entered' },
        })
        throw new BadRequestError('Invalid OTP code. Please check and try again.')
      }

      await this.repo.createAuditLog({
        approvalRequestId: id,
        action: 'OTP_VERIFIED',
        performedById: user.id,
        ipAddress: clientIp ?? null,
        userAgent: userAgent ?? null,
      })
    }

    const approverDisplayName = (user as any).name || (user as any).email || user.grants?.[0]?.roleCode || 'Approver'

    // Section 3: Execute approved action through its existing module
    let executionResult: any = null
    let executionError: string | null = null
    let executionStatus = 'EXECUTED'

    try {
      executionResult = await this.executeApprovedTransaction(
        request,
        user.id,
        companyId,
        dto.decisionReason ?? undefined,
        approverDisplayName,
      )
    } catch (err: any) {
      if (request.requestType === ApprovalRequestTypes.MELTING_BATCH_APPROVAL) {
        throw err
      }
      executionStatus = 'FAILED'
      executionError = err?.message || 'Transaction execution failed.'
    }

    // Atomic database update with optimistic concurrency
    const updated = await this.repo.atomicApprove(
      id,
      user.id,
      dto.decisionReason ?? null,
      executionStatus,
      executionResult,
      executionError || null,
    )

    // Immutable Audit Log
    await this.repo.createAuditLog({
      approvalRequestId: id,
      action: 'APPROVED',
      performedById: user.id,
      performedByName: approverDisplayName,
      decisionReason: dto.decisionReason || 'Approved by authorized manager',
      ipAddress: clientIp ?? null,
      userAgent: userAgent ?? null,
      metadata: {
        executionStatus,
        executionResult,
        executionError,
      },
    })

    return updated
  }

  // ── Reject Request ──────────────────────────────────────────────────────────
  async reject(
    id: string,
    dto: RejectRequestDto,
    user: AuthenticatedUser,
    companyId: string,
    clientIp?: string | undefined,
    userAgent?: string | undefined,
  ) {
    const request = await this.repo.findById(id, { companyId })
    if (!request) {
      throw new NotFoundError('Approval request not found.')
    }

    // Security Check: Idempotency / Concurrency Check
    if (request.status !== 'PENDING') {
      throw new BadRequestError(`Approval request has already been ${request.status.toLowerCase()}.`)
    }

    if (request.branchId && user.grants?.length > 0 && !isUserAuthorizedForBranch(user, request.branchId)) {
      throw new ForbiddenError('You do not have permission to reject requests in this branch.')
    }
    if (user.grants?.length > 0) {
      const canRejectType =
        request.requestType === ApprovalRequestTypes.MELTING_BATCH_APPROVAL
          ? isOrganizationAdmin(user) ||
            hasPermission(user, StandardPermissions.APPROVALS_REJECT) ||
            hasPermission(user, StandardPermissions.APPROVALS_APPROVE) ||
            hasPermission(user, StandardPermissions.METALS_APPROVE) ||
            hasPermission(user, StandardPermissions.METAL_RATES_APPROVE)
          : isOrganizationAdmin(user) ||
            hasPermission(user, StandardPermissions.APPROVALS_REJECT) ||
            hasPermission(user, StandardPermissions.APPROVALS_APPROVE)

      if (!canRejectType) {
        throw new ForbiddenError('You do not have permission to reject this request type.')
      }
    }

    if (!dto.decisionReason || dto.decisionReason.trim().length < 5) {
      throw new BadRequestError('A clear rejection reason must be provided (minimum 5 characters).')
    }

    const rejectorDisplayName = (user as any).name || (user as any).email || user.grants?.[0]?.roleCode || 'Approver'

    if (request.requestType === ApprovalRequestTypes.MELTING_BATCH_APPROVAL) {
      const payload = (request.payload || {}) as Record<string, any>
      if (payload.meltingId) {
        await meltingRepository.rejectBatch(
          companyId,
          payload.meltingId,
          {
            userId: user.id,
            actorName: rejectorDisplayName,
            companyId,
            branchId: request.branchId ?? undefined,
          },
          dto.decisionReason.trim(),
          { skipApprovalRequestSync: true },
        )
      }
    }

    const updated = await this.repo.atomicReject(id, user.id, dto.decisionReason.trim())

    // Immutable Audit Log (Rejected requests do NOT execute transactions)
    await this.repo.createAuditLog({
      approvalRequestId: id,
      action: 'REJECTED',
      performedById: user.id,
      performedByName: rejectorDisplayName,
      decisionReason: dto.decisionReason.trim(),
      ipAddress: clientIp ?? null,
      userAgent: userAgent ?? null,
      metadata: { transactionExecution: 'BLOCKED' },
    })

    return updated
  }

  // ── Execution of Approved Transactions Through Existing Modules ─────────────
  private async executeApprovedTransaction(
    request: any,
    approverId: string,
    companyId: string,
    decisionReason?: string,
    approverName?: string,
  ): Promise<any> {
    const payload = request.payload as Record<string, any>

    switch (request.requestType) {
      case ApprovalRequestTypes.DISCOUNT_EXCEPTION: {
        // Authorize discount on existing invoice if ID provided
        if (payload.invoiceId) {
          const inv = await prisma.salesInvoice.findFirst({
            where: { id: payload.invoiceId, companyId },
          })
          if (inv) {
            await prisma.salesInvoice.update({
              where: { id: payload.invoiceId },
              data: {
                notes: `${inv.notes ? inv.notes + ' | ' : ''}Discount exception authorized via ${request.requestNumber}`,
              },
            })
          }
        }
        return {
          authorizedDiscountPct: payload.requestedDiscountPct,
          finalSellingPrice: payload.finalSellingPrice,
          authorizedAt: new Date().toISOString(),
        }
      }

      case ApprovalRequestTypes.INVOICE_CANCELLATION: {
        // Execute cancellation safely without leaving duplicate/incorrect accounting entries
        const invoice = await prisma.salesInvoice.findFirst({
          where: { id: payload.invoiceId, companyId },
          include: { items: true },
        })
        if (!invoice) throw new NotFoundError('Invoice record not found.')
        if (invoice.status === 'CANCELLED') throw new BadRequestError('Invoice is already cancelled.')

        return prisma.$transaction(async (tx) => {
          // 1. Mark Invoice status as CANCELLED
          await tx.salesInvoice.update({
            where: { id: invoice.id },
            data: {
              status: 'CANCELLED',
              notes: `${invoice.notes ? invoice.notes + ' | ' : ''}Voided via approval ${request.requestNumber}. Reason: ${payload.reason}`,
            },
          })

          // 2. Return sold inventory items back to active stock
          for (const item of invoice.items) {
            if (item.inventoryItemId) {
              await tx.inventoryItem.update({
                where: { id: item.inventoryItemId },
                data: { status: 'IN_STOCK' },
              })

              const movementNumber = `MOV-${randomUUID().slice(0, 10).toUpperCase()}`
              await tx.inventoryLedger.create({
                data: {
                  movementNumber,
                  companyId,
                  branchId: invoice.branchId ?? null,
                  inventoryItemId: item.inventoryItemId,
                  movementType: 'RETURN',
                  quantity: new Prisma.Decimal(item.quantity ?? 1),
                  grossWeight: item.grossWeight ?? new Prisma.Decimal(0),
                  netWeight: item.netWeight ?? new Prisma.Decimal(0),
                  fineWeight: item.fineWeight ?? new Prisma.Decimal(0),
                  referenceType: 'SALES_INVOICE',
                  referenceId: invoice.id,
                  notes: `Restored to stock on invoice cancellation ${invoice.invoiceNumber}`,
                  createdById: approverId,
                },
              })
            }
          }

          // 3. Reverse journal entry if posted
          const existingJournal = await tx.journalEntry.findFirst({
            where: {
              companyId,
              sourceTransactionType: 'SALES_INVOICE',
              sourceTransactionId: invoice.id,
            },
          })

          if (existingJournal) {
            await tx.journalEntry.update({
              where: { id: existingJournal.id },
              data: {
                status: 'CANCELLED',
                narration: `${existingJournal.narration} (CANCELLED via ${request.requestNumber})`,
              },
            })
          }

          return {
            invoiceId: invoice.id,
            invoiceNumber: invoice.invoiceNumber,
            cancelledItemsCount: invoice.items.length,
            accountingReversed: Boolean(existingJournal),
          }
        })
      }

      case ApprovalRequestTypes.STOCK_TRANSFER_EXCEPTION: {
        // Marks special authorization on stock transfer
        if (payload.transferId) {
          const transfer = await prisma.stockTransfer.findFirst({
            where: { id: payload.transferId, companyId },
          })
          if (transfer) {
            await prisma.stockTransfer.update({
              where: { id: transfer.id },
              data: {
                notes: `${transfer.notes ? transfer.notes + ' | ' : ''}Special authorization approved via ${request.requestNumber}`,
              },
            })
          }
        }
        return {
          transferId: payload.transferId,
          transferNumber: payload.transferNumber,
          authorizedAt: new Date().toISOString(),
        }
      }

      case ApprovalRequestTypes.PURCHASE_ORDER_EXCEPTION: {
        // Calls purchases approval workflow
        if (payload.purchaseOrderId) {
          await purchasesRepository.approveOrder(
            payload.purchaseOrderId,
            {
              approved: true,
              approvedByUserId: approverId,
            },
            { companyId },
          )
        }
        return {
          purchaseOrderId: payload.purchaseOrderId,
          poNumber: payload.poNumber,
          authorizedAt: new Date().toISOString(),
        }
      }

      case ApprovalRequestTypes.STOCK_ADJUSTMENT_EXCEPTION: {
        // Creates the authorized stock adjustment through inventory module
        const invItem = await prisma.inventoryItem.findFirst({
          where: { id: payload.itemId, companyId },
          select: { id: true, warehouseId: true, branchId: true },
        })

        if (invItem && invItem.warehouseId) {
          const adjDto: any = {
            companyId,
            warehouseId: invItem.warehouseId,
            inventoryItemId: invItem.id,
            adjustmentType: payload.requestedAdjustment > 0 ? 'INCREASE' : 'DECREASE',
            quantity: Math.abs(payload.requestedAdjustment),
            grossWeight: payload.adjustedGrossWeight || 0,
            reason: `Approval ${request.requestNumber}: ${request.reason}`,
          }
          if (invItem.branchId) {
            adjDto.branchId = invItem.branchId
          }
          const adj = await inventoryRepository.createAdjustment(adjDto, approverId)

          return {
            adjustmentId: adj.id,
            adjustmentNumber: adj.adjustmentNumber,
            adjustedQuantity: payload.requestedAdjustment,
          }
        }

        return {
          adjustedQuantity: payload.requestedAdjustment,
          authorizedAt: new Date().toISOString(),
        }
      }

      case ApprovalRequestTypes.CUSTOMER_CREDIT_LIMIT_EXCEPTION: {
        // Safely updates Customer.creditLimit
        const updatedCustomer = await prisma.customer.update({
          where: { id: payload.customerId },
          data: {
            creditLimit: payload.requestedCreditLimit,
          },
          select: { id: true, firstName: true, lastName: true, creditLimit: true, outstanding: true },
        })
        return {
          customerId: updatedCustomer.id,
          customerName: `${updatedCustomer.firstName} ${updatedCustomer.lastName}`,
          newCreditLimit: Number(updatedCustomer.creditLimit),
          outstanding: updatedCustomer.outstanding,
        }
      }

      case ApprovalRequestTypes.PAYMENT_REFUND_EXCEPTION: {
        // Records approved refund
        if (payload.paymentId) {
          await prisma.salesPayment.updateMany({
            where: { id: payload.paymentId, companyId },
            data: {
              notes: `Refund authorized via ${request.requestNumber}. Amount: ₹${payload.refundAmount}`,
            },
          })
        }
        return {
          paymentId: payload.paymentId,
          refundAmount: payload.refundAmount,
          authorizedAt: new Date().toISOString(),
        }
      }

      case ApprovalRequestTypes.COMPLIANCE_HALLMARKING_EXCEPTION: {
        // Record documented exemption in QualityHallmarkLog
        const hallmarkLog = await prisma.qualityHallmarkLog.create({
          data: {
            companyId,
            branchId: request.branchId || undefined,
            huid: `EXM-${request.requestNumber.replace('APP-', '')}`,
            tagNumber: payload.tagNumber || null,
            itemName: payload.productName || 'Exempt Article',
            category: payload.exemptionCategory,
            metal: 'GOLD',
            purity: '22K',
            grossWeight: payload.grossWeight || 0,
            netWeight: payload.grossWeight || 0,
            ahcCenter: 'BIS Statutory Exemption Registry',
            ahcRegistrationNumber: payload.legalReference,
            status: 'HALLMARKED', // Recognized as compliance-authorized
            customerRef: `Exemption clause: ${payload.legalReference}`,
            notes: `Legally exempted via ${request.requestNumber}. Documented reason: ${payload.documentedReason}`,
          },
        })
        return {
          hallmarkLogId: hallmarkLog.id,
          huid: hallmarkLog.huid,
          legalReference: payload.legalReference,
          exemptionCategory: payload.exemptionCategory,
        }
      }

      case ApprovalRequestTypes.MELTING_BATCH_APPROVAL: {
        if (!payload?.meltingId) {
          throw new BadRequestError('Melting batch reference ID is missing from approval payload.')
        }
        const approvedBatch = await meltingRepository.approveBatch(
          companyId,
          payload.meltingId,
          {
            userId: approverId,
            actorName: approverName || 'Approver',
            companyId,
            branchId: request.branchId ?? undefined,
          },
          {
            approvalNotes: decisionReason || 'Approved via Centralized Approvals Inbox',
            confirmVarianceOverride: Boolean(payload.confirmVarianceOverride ?? payload.requiresVarianceApproval),
            varianceExplanation: payload.varianceExplanation || decisionReason || undefined,
            skipApprovalRequestSync: true,
          },
        )
        return {
          meltingId: approvedBatch.id,
          meltingNumber: approvedBatch.meltingNumber,
          status: approvedBatch.status,
          approvedByName: approvedBatch.approvedByName,
        }
      }

      default:
        return { authorizedAt: new Date().toISOString() }
    }
  }
}

export const approvalsService = new ApprovalsService()
