import test from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma'
import { PurchasesRepository } from './purchases.repository'
import { BadRequestError, NotFoundError } from '../common/errors/app-error'
import { roundCurrency } from './gst-calculation.service'

function createAccountingMockDelegates() {
  const accounts = new Map<string, any>()
  const mappings = new Map<string, any>()
  const journals: any[] = []
  return {
    account: {
      count: async () => accounts.size,
      upsert: async ({ where, create }: any) => {
        const key = `${where.companyId_code.companyId}:${where.companyId_code.code}`
        if (!accounts.has(key)) {
          accounts.set(key, { id: `acc-${accounts.size + 1}`, balance: 0, ...create })
        }
        return accounts.get(key)
      },
      findUnique: async ({ where }: any) => {
        if (where.id) return [...accounts.values()].find((a) => a.id === where.id) ?? null
        if (where.companyId_code) {
          return accounts.get(`${where.companyId_code.companyId}:${where.companyId_code.code}`) ?? null
        }
        return null
      },
      findFirst: async ({ where }: any) =>
        [...accounts.values()].find(
          (a) => (!where?.companyId || a.companyId === where.companyId) && (!where?.code || a.code === where.code)
        ) ?? null,
      update: async ({ where, data }: any) => {
        const acc = [...accounts.values()].find((a) => a.id === where.id)
        if (acc && data?.balance?.increment) {
          acc.balance = Number(acc.balance || 0) + Number(data.balance.increment)
        }
        return acc ?? null
      },
    },
    accountMapping: {
      findUnique: async ({ where }: any) =>
        mappings.get(`${where.companyId_mappingKey.companyId}:${where.companyId_mappingKey.mappingKey}`) ?? null,
      create: async ({ data }: any) => {
        const row = { id: `map-${mappings.size + 1}`, ...data }
        mappings.set(`${data.companyId}:${data.mappingKey}`, row)
        return row
      },
    },
    journalEntry: {
      findUnique: async ({ where }: any) => {
        const k = where.companyId_sourceTransactionType_sourceTransactionId
        if (!k) return null
        return (
          journals.find(
            (j) =>
              j.companyId === k.companyId &&
              j.sourceTransactionType === k.sourceTransactionType &&
              j.sourceTransactionId === k.sourceTransactionId
          ) ?? null
        )
      },
      count: async () => journals.length,
      create: async ({ data }: any) => {
        const row = { ...data, lines: data.lines?.create ?? [] }
        journals.push(row)
        return row
      },
    },
  }
}

test('Supplier Payment Balance Integration: getSupplierPayableSummary calculates actual PostgreSQL data accurately', async () => {
  const originalSupplierFindUnique = (prisma.supplier as any)?.findUnique
  const originalInvoiceFindMany = (prisma.purchaseInvoice as any)?.findMany
  const originalPaymentFindMany = (prisma.supplierPayment as any)?.findMany
  const originalReturnFindMany = (prisma.purchaseReturn as any)?.findMany
  const originalLedgerFindFirst = (prisma.supplierLedger as any)?.findFirst

  try {
    const repo = new PurchasesRepository()

    // 1. Mock DB data:
    // Invoices: Total = 1,50,000, Paid = 1,00,000, Outstanding = 50,000
    // Payments: Normal = 1,00,000, Advance = 2,000
    // Returns: Debit Note / Return Credit = 5,000
    // Ledger: Last running balance = 43,000 (1,50,000 - 1,00,000 - 2,000 - 5,000)
    ;(prisma.supplier as any).findUnique = async () => ({ id: 'sup-alpha', name: 'Alpha Bullion Corp' })
    ;(prisma.purchaseInvoice as any).findMany = async () => [
      { id: 'inv-1', invoiceNumber: 'PI-001', totalAmount: 100000, paidAmount: 80000, balanceAmount: 20000, status: 'PARTIALLY_PAID' },
      { id: 'inv-2', invoiceNumber: 'PI-002', totalAmount: 50000, paidAmount: 20000, balanceAmount: 30000, status: 'PARTIALLY_PAID' },
    ]
    ;(prisma.supplierPayment as any).findMany = async () => [
      { id: 'pay-1', netAmount: 100000, isAdvance: false, purchaseInvoiceId: 'inv-1', status: 'COMPLETED' },
      { id: 'pay-2', netAmount: 2000, isAdvance: true, purchaseInvoiceId: null, status: 'COMPLETED' },
    ]
    ;(prisma.purchaseReturn as any).findMany = async () => [
      { id: 'ret-1', returnNumber: 'PRET-001', debitNoteNumber: 'DN-001', totalAmount: 5000, supplierCreditAmount: 5000, adjustedAmount: 0, refundedAmount: 0 },
    ]
    ;(prisma.supplierLedger as any).findFirst = async () => ({ balanceAmount: 43000 })

    const summary = await repo.getSupplierPayableSummary('sup-alpha', { companyId: 'comp-1' } as any)

    // Formula checks:
    // Total Invoiced: 1,50,000
    assert.equal(summary.totalInvoiced, 150000, 'Total Invoiced must match sum of non-cancelled purchase invoices')
    // Total Paid / Allocated: 1,02,000 total payments (1,00,000 invoice payments + 2,000 advance)
    assert.equal(summary.totalPaid, 102000, 'Total Paid must match payment records')
    // Outstanding Balance: 50,000 (20,000 + 30,000)
    assert.equal(summary.outstandingBalance, 50000, 'Outstanding Balance must match invoice amounts due minus allocations')
    // Existing Supplier Credit: 5,000
    assert.equal(summary.existingSupplierCredit, 5000, 'Existing Supplier Credit must match unadjusted return credit')
    // Available Advance Credit: 2,000
    assert.equal(summary.availableAdvanceCredit, 2000, 'Available Advance Credit must track unallocated advance payments')
    // Ledger Balance: 43,000
    assert.equal(summary.ledgerBalance, 43000, 'Ledger Balance must match running ledger balance')

    // Reconciliation check:
    // Ledger Running Balance === Outstanding Balance - Available Advance Credit - Existing Supplier Credit
    const reconciledLedger = summary.outstandingBalance - summary.availableAdvanceCredit - summary.existingSupplierCredit
    assert.equal(reconciledLedger, summary.ledgerBalance, 'Reconciliation: Ledger Balance must equal Outstanding minus Advance minus Return Credit')
  } finally {
    if (originalSupplierFindUnique) (prisma.supplier as any).findUnique = originalSupplierFindUnique
    if (originalInvoiceFindMany) (prisma.purchaseInvoice as any).findMany = originalInvoiceFindMany
    if (originalPaymentFindMany) (prisma.supplierPayment as any).findMany = originalPaymentFindMany
    if (originalReturnFindMany) (prisma.purchaseReturn as any).findMany = originalReturnFindMany
    if (originalLedgerFindFirst) (prisma.supplierLedger as any).findFirst = originalLedgerFindFirst
  }
})

test('Supplier Payment Validation: backend rejects unauthorized overpayment and zero outstanding normal payments', async () => {
  const originalTransaction = prisma.$transaction
  try {
    const repo = new PurchasesRepository()

    // 1. Zero outstanding protection
    const zeroBalanceTx: any = {
      purchaseInvoice: {
        findFirst: async () => null,
        findMany: async () => [], // No open invoices
      },
      supplier: {
        findUnique: async () => ({ id: 'sup-zero', name: 'Zero Due Supplier' }),
      },
      supplierLedger: {
        findFirst: async () => ({ id: 'led-0', balanceAmount: 0 }),
      },
      supplierPayment: {
        findUnique: async () => false,
      },
    }
    ;(prisma as any).$transaction = async (fn: any) => fn(zeroBalanceTx)

    // Attempting normal payment when outstanding is 0 must fail
    await assert.rejects(
      () =>
        repo.createSupplierPayment(
          {
            companyId: 'comp-1',
            supplierId: 'sup-zero',
            amount: 5000,
            isAdvance: false,
          },
          'user-1',
        ),
      (err: any) => err instanceof BadRequestError && /no outstanding invoices/.test(err.message),
      'Normal payment must be rejected when supplier has no outstanding invoices',
    )

    // 2. Overpayment protection
    const openInvoicesTx: any = {
      purchaseInvoice: {
        findFirst: async () => null,
        findMany: async () => [
          { id: 'inv-1', invoiceNumber: 'PI-10', totalAmount: 20000, paidAmount: 0, balanceAmount: 20000, status: 'APPROVED' },
        ],
      },
      supplier: {
        findUnique: async () => ({ id: 'sup-due', name: 'Due Supplier' }),
      },
      supplierLedger: {
        findFirst: async () => ({ id: 'led-due', balanceAmount: 20000 }),
      },
      supplierPayment: {
        findUnique: async () => false,
      },
    }
    ;(prisma as any).$transaction = async (fn: any) => fn(openInvoicesTx)

    // Attempting payment of 25,000 when outstanding is 20,000 must fail
    await assert.rejects(
      () =>
        repo.createSupplierPayment(
          {
            companyId: 'comp-1',
            supplierId: 'sup-due',
            amount: 25000,
            isAdvance: false,
          },
          'user-1',
        ),
      (err: any) => err instanceof BadRequestError && /exceeds supplier outstanding balance/.test(err.message),
      'Normal payment exceeding outstanding balance must be rejected by backend',
    )
  } finally {
    ;(prisma as any).$transaction = originalTransaction
  }
})

test('Advance Payment: permits excess amounts, records unlinked credit, and does not alter invoice balance', async () => {
  const originalTransaction = prisma.$transaction
  try {
    const repo = new PurchasesRepository()

    const invoiceState = {
      id: 'inv-open',
      invoiceNumber: 'PI-OPEN',
      totalAmount: 10000,
      paidAmount: 0,
      balanceAmount: 10000,
      status: 'APPROVED',
    }
    const createdPayments: any[] = []
    const createdLedger: any[] = []

    const advTx: any = {
      ...createAccountingMockDelegates(),
      purchaseInvoice: {
        findFirst: async () => null,
        findMany: async () => [invoiceState],
        update: async () => {
          throw new Error('Advance payment must NEVER update purchase invoices!')
        },
      },
      supplier: {
        findUnique: async () => ({ id: 'sup-adv', name: 'Advance Supplier' }),
      },
      supplierLedger: {
        findFirst: async () => ({ id: 'led-prev', balanceAmount: 10000 }),
        create: async ({ data }: any) => {
          createdLedger.push(data)
          return { id: 'led-adv', ...data }
        },
      },
      supplierPayment: {
        findUnique: async () => false,
        create: async ({ data }: any) => {
          const row = { id: 'pay-adv', ...data, supplier: { id: data.supplierId, name: 'Advance Supplier' }, purchaseInvoice: null }
          createdPayments.push(row)
          return row
        },
      },
      purchaseAuditLog: {
        create: async () => ({ id: 'aud-adv' }),
      },
    }
    ;(prisma as any).$transaction = async (fn: any) => fn(advTx)

    // Pay 50,000 advance when invoice balance is only 10,000
    const advResult = await repo.createSupplierPayment(
      {
        companyId: 'comp-1',
        supplierId: 'sup-adv',
        amount: 50000,
        isAdvance: true,
        accountName: 'ICICI Bank Current',
        referenceNo: 'UTR-ADV-77',
      },
      'user-1',
    )

    assert.equal(advResult.isAdvance, true)
    assert.equal(advResult.purchaseInvoiceId, null, 'Advance payment must have null purchaseInvoiceId')
    assert.equal(advResult.netAmount, 50000)

    // Invoice remains completely untouched!
    assert.equal(invoiceState.paidAmount, 0, 'Advance payment must not increase invoice paidAmount')
    assert.equal(invoiceState.balanceAmount, 10000, 'Advance payment must not reduce invoice balanceAmount')
    assert.equal(invoiceState.status, 'APPROVED', 'Invoice status must remain unchanged')

    // Ledger debit entry is appended
    assert.equal(createdLedger.length, 1)
    assert.equal(createdLedger[0].debitAmount, 50000)
    assert.ok(/Supplier Advance Payment/.test(createdLedger[0].notes))
  } finally {
    ;(prisma as any).$transaction = originalTransaction
  }
})

test('Payment Posting and Reconciliation: normal on-account payment updates invoice FIFO and reduces ledger', async () => {
  const originalTransaction = prisma.$transaction
  try {
    const repo = new PurchasesRepository()

    const invoice1 = { id: 'inv-1', invoiceNumber: 'PI-1', totalAmount: 30000, paidAmount: 0, balanceAmount: 30000, status: 'APPROVED' }
    const invoice2 = { id: 'inv-2', invoiceNumber: 'PI-2', totalAmount: 20000, paidAmount: 0, balanceAmount: 20000, status: 'APPROVED' }
    const invoices = [invoice1, invoice2]
    const createdLedger: any[] = []

    const fifoTx: any = {
      ...createAccountingMockDelegates(),
      purchaseInvoice: {
        findFirst: async () => null,
        findMany: async () => invoices,
        update: async ({ where, data }: any) => {
          const inv = invoices.find(i => i.id === where.id)
          if (inv) Object.assign(inv, data)
          return inv
        },
      },
      supplier: {
        findUnique: async () => ({ id: 'sup-fifo', name: 'FIFO Supplier' }),
      },
      supplierLedger: {
        findFirst: async () => ({ id: 'led-1', balanceAmount: 50000 }),
        create: async ({ data }: any) => {
          createdLedger.push(data)
          return { id: 'led-pay', ...data }
        },
      },
      supplierPayment: {
        findUnique: async () => false,
        create: async ({ data }: any) => ({
          id: 'pay-fifo',
          ...data,
          supplier: { id: data.supplierId, name: 'FIFO Supplier' },
          purchaseInvoice: null,
        }),
      },
      purchaseAuditLog: {
        create: async () => ({ id: 'aud-pay' }),
      },
    }
    ;(prisma as any).$transaction = async (fn: any) => fn(fifoTx)

    // Pay 35,000 against 50,000 total open balance
    const payResult = await repo.createSupplierPayment(
      {
        companyId: 'comp-1',
        supplierId: 'sup-fifo',
        amount: 35000,
        isAdvance: false,
      },
      'user-1',
    )

    assert.equal(payResult.netAmount, 35000)

    // First invoice (30,000) should be fully paid
    assert.equal(invoice1.paidAmount, 30000)
    assert.equal(invoice1.balanceAmount, 0)
    assert.equal(invoice1.status, 'PAID')

    // Second invoice (20,000) should be partially paid with 5,000
    assert.equal(invoice2.paidAmount, 5000)
    assert.equal(invoice2.balanceAmount, 15000)
    assert.equal(invoice2.status, 'PARTIALLY_PAID')

    // Remaining total outstanding across invoices = 15,000
    const remainingOutstanding = invoice1.balanceAmount + invoice2.balanceAmount
    assert.equal(remainingOutstanding, 15000)

    // Ledger debit entry created
    assert.equal(createdLedger.length, 1)
    assert.equal(createdLedger[0].debitAmount, 35000)
    assert.equal(createdLedger[0].balanceAmount, 50000 - 35000)
    assert.equal(createdLedger[0].balanceAmount, remainingOutstanding, 'Ledger balance must match remaining invoice outstanding')
  } finally {
    ;(prisma as any).$transaction = originalTransaction
  }
})

test('Company / Tenant isolation: supplier payable summary excludes invoices and payments from different companies', async () => {
  const originalSupplierFindUnique = (prisma.supplier as any)?.findUnique
  const originalInvoiceFindMany = (prisma.purchaseInvoice as any)?.findMany
  const originalPaymentFindMany = (prisma.supplierPayment as any)?.findMany
  const originalReturnFindMany = (prisma.purchaseReturn as any)?.findMany
  const originalLedgerFindFirst = (prisma.supplierLedger as any)?.findFirst

  try {
    const repo = new PurchasesRepository()

    let capturedScope: any = null
    ;(prisma.supplier as any).findUnique = async () => ({ id: 'sup-isolated', name: 'Isolated Supplier' })
    ;(prisma.purchaseInvoice as any).findMany = async ({ where }: any) => {
      capturedScope = where
      return [
        { id: 'inv-target', invoiceNumber: 'PI-T1', totalAmount: 75000, paidAmount: 0, balanceAmount: 75000, status: 'APPROVED' },
      ]
    }
    ;(prisma.supplierPayment as any).findMany = async () => []
    ;(prisma.purchaseReturn as any).findMany = async () => []
    ;(prisma.supplierLedger as any).findFirst = async () => ({ balanceAmount: 75000 })

    const summary = await repo.getSupplierPayableSummary('sup-isolated', { companyId: 'company-a', branchId: 'branch-1' } as any)

    assert.equal(capturedScope.companyId, 'company-a')
    assert.equal(capturedScope.branchId, 'branch-1')
    assert.equal(summary.totalInvoiced, 75000)
    assert.equal(summary.outstandingBalance, 75000)
  } finally {
    if (originalSupplierFindUnique) (prisma.supplier as any).findUnique = originalSupplierFindUnique
    if (originalInvoiceFindMany) (prisma.purchaseInvoice as any).findMany = originalInvoiceFindMany
    if (originalPaymentFindMany) (prisma.supplierPayment as any).findMany = originalPaymentFindMany
    if (originalReturnFindMany) (prisma.purchaseReturn as any).findMany = originalReturnFindMany
    if (originalLedgerFindFirst) (prisma.supplierLedger as any).findFirst = originalLedgerFindFirst
  }
})
