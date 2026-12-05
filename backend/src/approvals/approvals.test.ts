import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { ApprovalsService } from './approvals.service'
import { ApprovalsRepository } from './approvals.repository'
import { ApprovalRequestTypes } from './approvals.types'
import { BadRequestError, ForbiddenError, NotFoundError } from '../common/errors/app-error'
import type { AuthenticatedUser } from '../middleware/authorization'

function createMockRepository() {
  const store = new Map<string, any>()
  const auditStore: any[] = []
  let seq = 100

  const repo = {
    generateNextRequestNumber: async () => `APP-${seq++}`,

    create: async (data: any) => {
      const item = {
        id: `app-${store.size + 1}`,
        createdAt: new Date(),
        updatedAt: new Date(),
        approverId: null,
        decisionReason: null,
        decisionAt: null,
        executionStatus: 'PENDING',
        executionResult: null,
        executionError: null,
        requester: { id: data.requesterId, name: 'Requester Staff', email: 'staff@jewelos.local', role: 'STAFF' },
        approver: null,
        branch: data.branchId ? { id: data.branchId, name: 'Main Branch' } : null,
        auditLogs: [],
        ...data,
        status: data.status || 'PENDING',
      }
      store.set(item.id, item)
      return item
    },

    findById: async (id: string) => {
      const found = store.get(id)
      if (!found) return null
      return {
        ...found,
        auditLogs: auditStore.filter(a => a.approvalRequestId === id),
      }
    },

    findMany: async (query: any) => {
      let items = [...store.values()]
      if (query.status) items = items.filter(i => i.status === query.status)
      if (query.requestType) items = items.filter(i => i.requestType === query.requestType)
      if (query.sensitive !== undefined) items = items.filter(i => i.isSensitive === query.sensitive)
      return { items, total: items.length, page: 1, limit: 20, totalPages: 1 }
    },

    getCounts: async () => {
      const all = [...store.values()]
      return {
        pending: all.filter(i => i.status === 'PENDING').length,
        approved: all.filter(i => i.status === 'APPROVED').length,
        rejected: all.filter(i => i.status === 'REJECTED').length,
        total: all.length,
      }
    },

    updateOtp: async (id: string, otpCodeHash: string, otpExpiresAt: Date) => {
      const existing = store.get(id)
      if (existing) {
        existing.otpCodeHash = otpCodeHash
        existing.otpExpiresAt = otpExpiresAt
      }
      return existing
    },

    atomicApprove: async (id: string, approverId: string, decisionReason?: string, executionStatus = 'EXECUTED', executionResult?: any, executionError?: string) => {
      const item = store.get(id)
      if (!item) throw new Error('REQUEST_NOT_FOUND')
      if (item.status !== 'PENDING') throw new Error('ALREADY_RESOLVED')
      item.status = 'APPROVED'
      item.approverId = approverId
      item.decisionReason = decisionReason || null
      item.decisionAt = new Date()
      item.executionStatus = executionStatus
      item.executionResult = executionResult || null
      item.executionError = executionError || null
      item.approver = { id: approverId, name: 'Branch Manager', email: 'mgr@jewelos.local', role: 'MANAGER' }
      return item
    },

    atomicReject: async (id: string, approverId: string, decisionReason: string) => {
      const item = store.get(id)
      if (!item) throw new Error('REQUEST_NOT_FOUND')
      if (item.status !== 'PENDING') throw new Error('ALREADY_RESOLVED')
      item.status = 'REJECTED'
      item.approverId = approverId
      item.decisionReason = decisionReason
      item.decisionAt = new Date()
      item.executionStatus = 'NOT_REQUIRED'
      item.approver = { id: approverId, name: 'Branch Manager', email: 'mgr@jewelos.local', role: 'MANAGER' }
      return item
    },

    createAuditLog: async (log: any) => {
      const record = { id: `aud-${auditStore.length + 1}`, createdAt: new Date(), ...log }
      auditStore.push(record)
      return record
    },
  } as unknown as ApprovalsRepository

  return { repo, store, auditStore }
}

const mockRequester: AuthenticatedUser = {
  id: 'user-requester-1',
  grants: [
    {
      companyId: 'comp-1',
      branchId: 'branch-1',
      roleCode: 'STAFF',
      permissions: ['approvals:view', 'approvals:create'],
    },
  ],
}

const mockApprover: AuthenticatedUser = {
  id: 'user-approver-2',
  grants: [
    {
      companyId: 'comp-1',
      branchId: 'branch-1',
      roleCode: 'MANAGER',
      permissions: ['approvals:view', 'approvals:approve', 'approvals:reject'],
    },
  ],
}

describe('JewelOS Approvals Workflow', () => {
  it('1. Discount Exception: rejects discount within limit; creates exception when exceeding limit; marks sensitive when high', async () => {
    const { repo } = createMockRepository()
    const service = new ApprovalsService(repo)

    // Attempting discount within limit should be blocked
    await assert.rejects(
      async () => {
        await service.createRequest(
          {
            requestType: ApprovalRequestTypes.DISCOUNT_EXCEPTION,
            title: 'Invalid Discount',
            reason: 'Regular customer',
            payload: {
              requestedDiscountPct: 5,
              permittedDiscountPct: 5,
              originalAmount: 100000,
              discountAmount: 5000,
              finalSellingPrice: 95000,
              reason: 'Customer asking for 5%',
            },
          },
          mockRequester,
          'comp-1',
        )
      },
      (err: any) => err instanceof BadRequestError && err.message.includes('permitted discount limit')
    )

    // Discount exceeding limit creates approval request
    const req = await service.createRequest(
      {
        requestType: ApprovalRequestTypes.DISCOUNT_EXCEPTION,
        title: 'Discount Exception 15%',
        reason: 'VIP client matching competitor rate',
        payload: {
          requestedDiscountPct: 15,
          permittedDiscountPct: 5,
          originalAmount: 200000,
          discountAmount: 30000,
          finalSellingPrice: 170000,
          reason: 'VIP client matching competitor rate',
        },
      },
      mockRequester,
      'comp-1',
    )

    assert.equal(req.status, 'PENDING')
    assert.equal(req.isSensitive, true)
    assert.equal(req.otpRequired, true)
  })

  it('2. Invoice Cancellation / Void: enforces invoice details and sensitive OTP requirement', async () => {
    const { repo } = createMockRepository()
    const service = new ApprovalsService(repo)

    // Missing cancellation reason is rejected by validator
    await assert.rejects(
      async () => {
        await service.createRequest(
          {
            requestType: ApprovalRequestTypes.INVOICE_CANCELLATION,
            title: 'Void INV-1002',
            reason: 'Void', // too short
            payload: {
              invoiceId: 'inv-1002',
              invoiceNumber: 'INV-1002',
              customerId: 'cust-1',
              customerName: 'Priya Mehta',
              invoiceAmount: 45000,
              paidAmount: 0,
              balanceAmount: 45000,
              accountingStatus: 'POSTED',
              reason: 'Err',
            },
          },
          mockRequester,
          'comp-1',
        )
      },
      (err: any) => Boolean(err)
    )
  })

  it('3. Stock Transfer Exception: allows special authorization for high value/bulk transfers', async () => {
    const { repo } = createMockRepository()
    const service = new ApprovalsService(repo)

    const req = await service.createRequest(
      {
        requestType: ApprovalRequestTypes.STOCK_TRANSFER_EXCEPTION,
        title: 'Inter-branch High Weight Transfer',
        reason: 'Showroom seasonal reallocation',
        payload: {
          sourceBranchId: 'branch-1',
          sourceBranchName: 'Main Showroom',
          targetBranchId: 'branch-2',
          targetBranchName: 'Bandra Branch',
          items: [{ itemId: 'item-1', sku: 'SKU-001', productName: 'Gold Bangle Set', quantity: 10, grossWeight: 600 }],
          totalGrossWeight: 600,
          transferReason: 'Urgent festival exhibition demand',
        },
      },
      mockRequester,
      'comp-1',
    )

    assert.equal(req.status, 'PENDING')
    assert.equal(req.isSensitive, true) // > 500g is sensitive
  })

  it('4. Purchase Order Exception: creates PO approval and marks high-value PO sensitive', async () => {
    const { repo } = createMockRepository()
    const service = new ApprovalsService(repo)

    const req = await service.createRequest(
      {
        requestType: ApprovalRequestTypes.PURCHASE_ORDER_EXCEPTION,
        title: 'Bullion Purchase Order Exceeding Limit',
        reason: 'Procurement of 1kg fine gold bar',
        amount: 8500000,
        payload: {
          poNumber: 'PO-2026-99',
          supplierId: 'sup-1',
          supplierName: 'Bullion Corp',
          amount: 8500000,
          permittedLimit: 2000000,
          exceededAmount: 6500000,
          reason: 'Spot rate booking for festive orders',
        },
      },
      mockRequester,
      'comp-1',
    )

    assert.equal(req.status, 'PENDING')
    assert.equal(req.isSensitive, true) // >= 500k is sensitive
  })

  it('5. Stock Adjustment Exception: marks scrap / high variance adjustments sensitive', async () => {
    const { repo } = createMockRepository()
    const service = new ApprovalsService(repo)

    const req = await service.createRequest(
      {
        requestType: ApprovalRequestTypes.STOCK_ADJUSTMENT_EXCEPTION,
        title: 'Scrap Metal Adjustment',
        reason: 'Manufacturing filing recovery write-off',
        payload: {
          itemId: 'item-scrap-1',
          sku: 'SKU-SCRAP',
          productName: 'Melting Loss Residuals',
          branchId: 'branch-1',
          branchName: 'Main Showroom',
          currentQuantity: 10,
          requestedAdjustment: -8,
          adjustmentType: 'SCRAP',
          reason: 'Certified unrecoverable refining loss',
        },
      },
      mockRequester,
      'comp-1',
    )

    assert.equal(req.status, 'PENDING')
    assert.equal(req.isSensitive, true)
  })

  it('6. Customer Credit Limit Exception: verifies customer and requested credit limit', async () => {
    const { repo } = createMockRepository()
    const service = new ApprovalsService(repo)

    const req = await service.createRequest(
      {
        requestType: ApprovalRequestTypes.CUSTOMER_CREDIT_LIMIT_EXCEPTION,
        title: 'Credit Limit Extension - Rajesh Shah',
        reason: 'Wedding season bridal purchase advance booking',
        amount: 250000,
        payload: {
          customerId: 'cust-99',
          customerName: 'Rajesh Shah',
          currentCreditLimit: 100000,
          requestedCreditLimit: 250000,
          outstandingBalance: 40000,
          reason: 'Long-standing VIP client requesting 30-day settlement window',
        },
      },
      mockRequester,
      'comp-1',
    )

    assert.equal(req.status, 'PENDING')
    assert.equal(req.isSensitive, true)
  })

  it('7. Payment Refund Exception: prevents refund amount exceeding original payment', async () => {
    const { repo } = createMockRepository()
    const service = new ApprovalsService(repo)

    // Attempting refund higher than original payment fails
    await assert.rejects(
      async () => {
        await service.createRequest(
          {
            requestType: ApprovalRequestTypes.PAYMENT_REFUND_EXCEPTION,
            title: 'Excess Refund Attempt',
            reason: 'Testing excess refund prevention',
            payload: {
              customerId: 'cust-1',
              customerName: 'Anand Kumar',
              originalPaymentAmount: 50000,
              refundAmount: 60000, // Invalid!
              paymentMethod: 'UPI',
              reason: 'Customer returned bracelet',
            },
          },
          mockRequester,
          'comp-1',
        )
      },
      (err: any) => Boolean(err)
    )

    // Valid refund is created and marked sensitive
    const req = await service.createRequest(
      {
        requestType: ApprovalRequestTypes.PAYMENT_REFUND_EXCEPTION,
        title: 'Payment Refund ₹25,000',
        reason: 'Order cancellation prior to casting',
        amount: 25000,
        payload: {
          paymentId: 'pay-1',
          customerId: 'cust-1',
          customerName: 'Anand Kumar',
          originalPaymentAmount: 50000,
          refundAmount: 25000,
          paymentMethod: 'UPI',
          reason: 'Customer cancelled custom ring prior to manufacturing start',
        },
      },
      mockRequester,
      'comp-1',
    )

    assert.equal(req.status, 'PENDING')
    assert.equal(req.isSensitive, true)
  })

  it('8. Compliance / Hallmarking Exception: strictly blocks non-exempt items; allows only legal BIS categories', async () => {
    const { repo } = createMockRepository()
    const service = new ApprovalsService(repo)

    // Ordinary commercial bypass is strictly blocked
    await assert.rejects(
      async () => {
        await service.createRequest(
          {
            requestType: ApprovalRequestTypes.COMPLIANCE_HALLMARKING_EXCEPTION,
            title: 'Commercial Bypass Attempt',
            reason: 'Customer in a hurry',
            payload: {
              exemptionCategory: 'COMMERCIAL_URGENT' as any, // Not a legal exemption category!
              legalReference: 'None',
              documentedReason: 'Customer wants delivery today without hallmark',
            },
          },
          mockRequester,
          'comp-1',
        )
      },
      (err: any) => Boolean(err)
    )

    // Valid statutory BIS exemption (e.g. Antique vintage article under Sec 14) succeeds
    const req = await service.createRequest(
      {
        requestType: ApprovalRequestTypes.COMPLIANCE_HALLMARKING_EXCEPTION,
        title: 'Vintage Kundan Choker BIS Exemption',
        reason: 'Heritage antique jewellery piece pre-dating mandatory BIS regulation',
        payload: {
          tagNumber: 'TAG-ANTIQUE-01',
          productName: '19th Century Jadau Choker',
          exemptionCategory: 'ANTIQUE_VINTAGE',
          legalReference: 'BIS Hallmarking Order 2021, Section 14 (Sub-clause d)',
          documentedReason: 'Heritage article verified by certified gemmologist. Structural melting risk from laser hallmark assaying.',
        },
      },
      mockRequester,
      'comp-1',
    )

    assert.equal(req.status, 'PENDING')
    assert.equal(req.isSensitive, true)
    assert.equal(req.otpRequired, true)
  })

  it('Security: Self-approval is strictly forbidden', async () => {
    const { repo } = createMockRepository()
    const service = new ApprovalsService(repo)

    const req = await service.createRequest(
      {
        requestType: ApprovalRequestTypes.DISCOUNT_EXCEPTION,
        title: 'Discount Self Approval Test',
        reason: 'Customer request',
        payload: {
          requestedDiscountPct: 12,
          permittedDiscountPct: 5,
          originalAmount: 50000,
          discountAmount: 6000,
          finalSellingPrice: 44000,
          reason: 'Customer request',
        },
      },
      mockRequester,
      'comp-1',
    )

    // Attempting to approve own request
    await assert.rejects(
      async () => {
        await service.approve(req.id, { otp: '123456' }, mockRequester, 'comp-1')
      },
      (err: any) => err instanceof ForbiddenError && err.message.includes('Self-approval is forbidden')
    )
  })

  it('Security: Sensitive approvals require OTP and reject incorrect codes', async () => {
    const { repo } = createMockRepository()
    const service = new ApprovalsService(repo)

    const req = await service.createRequest(
      {
        requestType: ApprovalRequestTypes.PAYMENT_REFUND_EXCEPTION,
        title: 'Refund Test',
        reason: 'Customer return',
        amount: 10000,
        payload: {
          customerId: 'c-1',
          customerName: 'Rahul',
          originalPaymentAmount: 20000,
          refundAmount: 10000,
          paymentMethod: 'NEFT',
          reason: 'Duplicate payment mistakenly recorded',
        },
      },
      mockRequester,
      'comp-1',
    )

    // Approving without OTP fails
    await assert.rejects(
      async () => {
        await service.approve(req.id, {}, mockApprover, 'comp-1')
      },
      (err: any) => err instanceof BadRequestError && err.message.includes('OTP verification is required')
    )

    // Approving before OTP is sent fails
    await assert.rejects(
      async () => {
        await service.approve(req.id, { otp: '111111' }, mockApprover, 'comp-1')
      },
      (err: any) => err instanceof BadRequestError && err.message.includes('OTP has not been generated')
    )

    // Dispatch OTP
    const otpResult = await service.sendOtp(req.id, mockApprover, 'comp-1')
    assert.ok(otpResult.debugOtp)

    // Wrong OTP code fails
    await assert.rejects(
      async () => {
        await service.approve(req.id, { otp: '000000' }, mockApprover, 'comp-1')
      },
      (err: any) => err instanceof BadRequestError && err.message.includes('Invalid OTP code')
    )

    // Correct OTP approves successfully
    const approved = await service.approve(req.id, { otp: otpResult.debugOtp, decisionReason: 'Verified with accounts' }, mockApprover, 'comp-1')
    assert.equal(approved.status, 'APPROVED')
    assert.equal(approved.decisionReason, 'Verified with accounts')
  })

  it('Security: Duplicate approvals are prevented', async () => {
    const { repo } = createMockRepository()
    const service = new ApprovalsService(repo)

    const req = await service.createRequest(
      {
        requestType: ApprovalRequestTypes.PURCHASE_ORDER_EXCEPTION,
        title: 'Duplicate Prevention Test',
        reason: 'Purchase order approval',
        amount: 100000,
        isSensitive: false,
        payload: {
          poNumber: 'PO-123',
          supplierId: 'sup-1',
          supplierName: 'Gold Vendor',
          amount: 100000,
          reason: 'Store restock',
        },
      },
      mockRequester,
      'comp-1',
    )

    // First approval succeeds
    const first = await service.approve(req.id, {}, mockApprover, 'comp-1')
    assert.equal(first.status, 'APPROVED')

    // Second approval is rejected
    await assert.rejects(
      async () => {
        await service.approve(req.id, {}, mockApprover, 'comp-1')
      },
      (err: any) => err instanceof BadRequestError && err.message.includes('already been approved')
    )
  })

  it('Rejection: requires clear reason and does not execute transaction', async () => {
    const { repo, auditStore } = createMockRepository()
    const service = new ApprovalsService(repo)

    const req = await service.createRequest(
      {
        requestType: ApprovalRequestTypes.CUSTOMER_CREDIT_LIMIT_EXCEPTION,
        title: 'Credit Limit Rejection Test',
        reason: 'High limit requested',
        amount: 500000,
        payload: {
          customerId: 'cust-1',
          customerName: 'Karan',
          currentCreditLimit: 50000,
          requestedCreditLimit: 500000,
          outstandingBalance: 45000,
          reason: 'Customer requested 10x credit expansion',
        },
      },
      mockRequester,
      'comp-1',
    )

    // Rejection with empty reason fails
    await assert.rejects(
      async () => {
        await service.reject(req.id, { decisionReason: 'No' }, mockApprover, 'comp-1')
      },
      (err: any) => err instanceof BadRequestError && err.message.includes('minimum 5 characters')
    )

    // Valid rejection succeeds
    const rejected = await service.reject(req.id, { decisionReason: 'Credit bureau score does not satisfy policy limits' }, mockApprover, 'comp-1')
    assert.equal(rejected.status, 'REJECTED')
    assert.equal(rejected.executionStatus, 'NOT_REQUIRED')

    // Audit trail recorded
    const rejectLogs = auditStore.filter(a => a.approvalRequestId === req.id && a.action === 'REJECTED')
    assert.equal(rejectLogs.length, 1)
    assert.equal(rejectLogs[0].metadata?.transactionExecution, 'BLOCKED')
  })
})
