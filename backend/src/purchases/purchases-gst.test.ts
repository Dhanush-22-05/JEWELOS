import assert from 'node:assert/strict'
import { test, before, after } from 'node:test'
import { prisma } from '../lib/prisma'
import { PurchasesRepository } from './purchases.repository'
import { settingsRepository } from '../settings/settings.repository'
import { calculatePurchaseGst, isInterStateTransaction } from './gst-calculation.service'

const repo = new PurchasesRepository()

const TEST_COMPANY_A = `test-comp-gst-a-${Date.now()}`
const TEST_COMPANY_B = `test-comp-gst-b-${Date.now()}`
const TEST_BRANCH_A = `test-branch-gst-a-${Date.now()}`

let intraSupplierId: string
let interSupplierId: string

before(async () => {
  // 1. Setup isolated test companies and branch
  await prisma.company.create({
    data: { id: TEST_COMPANY_A, name: 'JewelOS Mumbai HQ' },
  })
  await prisma.company.create({
    data: { id: TEST_COMPANY_B, name: 'JewelOS Rival Corp' },
  })
  await prisma.branch.create({
    data: { id: TEST_BRANCH_A, companyId: TEST_COMPANY_A, name: 'Main Showroom' },
  })

  // 2. Intra-state supplier (Maharashtra 27)
  const intra = await prisma.supplier.create({
    data: {
      name: `Intra Supplier ${Date.now()}`,
      phone: '+91 98765 00001',
      city: 'Mumbai',
      state: 'Maharashtra',
      gstin: '27AABCM5678G1Z2',
      companyId: TEST_COMPANY_A,
      branchId: TEST_BRANCH_A,
    },
  })
  intraSupplierId = intra.id

  // 3. Inter-state supplier (Delhi 07)
  const inter = await prisma.supplier.create({
    data: {
      name: `Interstate STC ${Date.now()}`,
      phone: '+91 11 2331 3000',
      city: 'New Delhi',
      state: 'Delhi',
      gstin: '07AAACS1234F1Z1',
      companyId: TEST_COMPANY_A,
      branchId: TEST_BRANCH_A,
    },
  })
  interSupplierId = inter.id
})

after(async () => {
  // Clean up test data cleanly
  try {
    await prisma.inventoryItemCodeReservation.deleteMany({ where: { companyId: { in: [TEST_COMPANY_A, TEST_COMPANY_B] } } })
    await prisma.inventoryItemCodeCounter.deleteMany({ where: { companyId: { in: [TEST_COMPANY_A, TEST_COMPANY_B] } } })
    await prisma.inventoryLedger.deleteMany({ where: { companyId: { in: [TEST_COMPANY_A, TEST_COMPANY_B] } } })
    await prisma.tag.deleteMany({ where: { companyId: { in: [TEST_COMPANY_A, TEST_COMPANY_B] } } })
    await prisma.inventoryItem.deleteMany({ where: { companyId: { in: [TEST_COMPANY_A, TEST_COMPANY_B] } } })
    await prisma.tagCounter.deleteMany({ where: { companyId: { in: [TEST_COMPANY_A, TEST_COMPANY_B] } } })
    await prisma.supplierLedger.deleteMany({ where: { companyId: { in: [TEST_COMPANY_A, TEST_COMPANY_B] } } })
    await prisma.purchaseReturnItem.deleteMany({ where: { purchaseReturn: { companyId: { in: [TEST_COMPANY_A, TEST_COMPANY_B] } } } })
    await prisma.purchaseReturn.deleteMany({ where: { companyId: { in: [TEST_COMPANY_A, TEST_COMPANY_B] } } })
    await prisma.purchaseInvoiceItem.deleteMany({ where: { purchaseInvoice: { companyId: { in: [TEST_COMPANY_A, TEST_COMPANY_B] } } } })
    await prisma.purchaseInvoice.deleteMany({ where: { companyId: { in: [TEST_COMPANY_A, TEST_COMPANY_B] } } })
    await prisma.purchaseOrderItem.deleteMany({ where: { purchaseOrder: { companyId: { in: [TEST_COMPANY_A, TEST_COMPANY_B] } } } })
    await prisma.purchaseOrder.deleteMany({ where: { companyId: { in: [TEST_COMPANY_A, TEST_COMPANY_B] } } })
    await prisma.taxRate.deleteMany({ where: { companyId: { in: [TEST_COMPANY_A, TEST_COMPANY_B] } } })
    await prisma.supplier.deleteMany({ where: { companyId: { in: [TEST_COMPANY_A, TEST_COMPANY_B] } } })
    await prisma.branch.deleteMany({ where: { companyId: { in: [TEST_COMPANY_A, TEST_COMPANY_B] } } })
    await prisma.company.deleteMany({ where: { id: { in: [TEST_COMPANY_A, TEST_COMPANY_B] } } })
  } catch (err) {
    console.error('Cleanup error:', err)
  }
})

test('1. Default GST rate loads from PostgreSQL database-backed configuration', async () => {
  const taxRates = await settingsRepository.getDbTaxRates(TEST_COMPANY_A, TEST_BRANCH_A)
  assert.ok(Array.isArray(taxRates) && taxRates.length > 0, 'Tax rates array returned')
  
  const defaultRate = taxRates.find(r => r.isDefault)
  assert.ok(defaultRate, 'Default tax rate exists')
  assert.equal(defaultRate.ratePercent, 3, 'Default tax rate is 3% for jewellery')

  // Verify it actually persisted in PostgreSQL
  const dbRecords = await prisma.taxRate.findMany({ where: { companyId: TEST_COMPANY_A, isActive: true } })
  assert.ok(dbRecords.length >= 4, 'Persisted in PostgreSQL table TaxRate')
})

test('2. Tax rates can be customized and persisted in PostgreSQL', async () => {
  const customRates = [
    { id: 'tax-gold-3', name: 'Gold Jewellery 3%', ratePercent: 3, hsnCode: '7113', isDefault: false },
    { id: 'tax-making-5', name: 'Making Charges 5%', ratePercent: 5, hsnCode: '9988', isDefault: true },
    { id: 'tax-diamond-025', name: 'Diamonds 0.25%', ratePercent: 0.25, hsnCode: '7102', isDefault: false },
  ]

  const saved = await settingsRepository.saveDbTaxRates(TEST_COMPANY_A, customRates, TEST_BRANCH_A)
  assert.equal(saved.length, 3)

  const updatedDefault = saved.find(r => r.isDefault)
  assert.equal(updatedDefault?.ratePercent, 5)

  // Verify in PostgreSQL table
  const checkDb = await prisma.taxRate.findFirst({
    where: { companyId: TEST_COMPANY_A, name: 'Making Charges 5%', isActive: true },
  })
  assert.ok(checkDb, 'Custom tax rate saved to PostgreSQL')
  assert.equal(Number(checkDb.ratePercent), 5)
})

test('3. Purchase Invoice with 3% GST (Intra-State: CGST 1.5% + SGST 1.5%)', async () => {
  // Subtotal ₹17,50,000 at 3%
  const invoice = await repo.createPurchaseInvoice({
    companyId: TEST_COMPANY_A,
    branchId: TEST_BRANCH_A,
    supplierId: intraSupplierId,
    supplierInvoiceNo: `INV-GST-3-${Date.now()}`,
    taxRate: 3.0,
    items: [
      {
        description: '22K Gold Bullion Bars',
        quantity: 5,
        unitPrice: 350000,
        taxRate: 3.0,
      },
    ],
  })

  assert.equal(Number(invoice.subtotalAmount), 1750000)
  assert.equal(Number(invoice.taxableAmount), 1750000)
  assert.equal(Number(invoice.totalTaxAmount), 52500)
  assert.equal(Number(invoice.cgstAmount), 26250)
  assert.equal(Number(invoice.sgstAmount), 26250)
  assert.equal(Number(invoice.igstAmount), 0)
  assert.equal(Number(invoice.totalAmount), 1802500)
  assert.equal(Number(invoice.balanceAmount), 1802500)

  // Verify items persisted in PostgreSQL
  assert.equal(invoice.items.length, 1)
  assert.equal(Number(invoice.items[0]!.taxRate), 3.0)
  assert.equal(Number(invoice.items[0]!.taxAmount), 52500)
  assert.equal(Number(invoice.items[0]!.totalAmount), 1802500)
})

test('4. Purchase Invoice with 5% GST recalculated dynamically', async () => {
  // Subtotal ₹17,50,000 at 5% GST
  const invoice = await repo.createPurchaseInvoice({
    companyId: TEST_COMPANY_A,
    branchId: TEST_BRANCH_A,
    supplierId: intraSupplierId,
    supplierInvoiceNo: `INV-GST-5-${Date.now()}`,
    taxRate: 5.0,
    items: [
      {
        description: 'Gemstones & Labour Services',
        quantity: 5,
        unitPrice: 350000,
        taxRate: 5.0,
      },
    ],
  })

  assert.equal(Number(invoice.subtotalAmount), 1750000)
  assert.equal(Number(invoice.totalTaxAmount), 87500)
  assert.equal(Number(invoice.cgstAmount), 43750)
  assert.equal(Number(invoice.sgstAmount), 43750)
  assert.equal(Number(invoice.igstAmount), 0)
  assert.equal(Number(invoice.totalAmount), 1837500)
})

test('5. Purchase Invoice with 0% GST (Tax-Exempt / Zero-Rated)', async () => {
  const invoice = await repo.createPurchaseInvoice({
    companyId: TEST_COMPANY_A,
    branchId: TEST_BRANCH_A,
    supplierId: intraSupplierId,
    supplierInvoiceNo: `INV-GST-0-${Date.now()}`,
    taxRate: 0.0,
    items: [
      {
        description: 'Rough Diamonds Transfer (Exempt)',
        quantity: 2,
        unitPrice: 200000,
        taxRate: 0.0,
      },
    ],
  })

  assert.equal(Number(invoice.subtotalAmount), 400000)
  assert.equal(Number(invoice.totalTaxAmount), 0)
  assert.equal(Number(invoice.cgstAmount), 0)
  assert.equal(Number(invoice.sgstAmount), 0)
  assert.equal(Number(invoice.igstAmount), 0)
  assert.equal(Number(invoice.totalAmount), 400000)
})

test('6. Inter-State Purchase Invoice applies full tax to IGST (0 CGST, 0 SGST)', async () => {
  const invoice = await repo.createPurchaseInvoice({
    companyId: TEST_COMPANY_A,
    branchId: TEST_BRANCH_A,
    supplierId: interSupplierId,
    supplierInvoiceNo: `INV-IGST-${Date.now()}`,
    taxRate: 3.0,
    items: [
      {
        description: 'Gold Bars from STC Delhi',
        quantity: 1,
        unitPrice: 1000000,
        taxRate: 3.0,
      },
    ],
  })

  assert.equal(Number(invoice.subtotalAmount), 1000000)
  assert.equal(Number(invoice.cgstAmount), 0)
  assert.equal(Number(invoice.sgstAmount), 0)
  assert.equal(Number(invoice.igstAmount), 30000)
  assert.equal(Number(invoice.totalTaxAmount), 30000)
  assert.equal(Number(invoice.totalAmount), 1030000)
})

test('7. Backend rejects invalid tax rates (negative or >100)', async () => {
  await assert.rejects(
    async () => {
      await repo.createPurchaseInvoice({
        companyId: TEST_COMPANY_A,
        supplierId: intraSupplierId,
        items: [
          {
            description: 'Invalid Item',
            quantity: 1,
            unitPrice: 1000,
            taxRate: -5,
          },
        ],
      })
    },
    /Tax rate must be between 0% and 100%/
  )

  await assert.rejects(
    async () => {
      await repo.createPurchaseInvoice({
        companyId: TEST_COMPANY_A,
        supplierId: intraSupplierId,
        items: [
          {
            description: 'Invalid Item',
            quantity: 1,
            unitPrice: 1000,
            taxRate: 150,
          },
        ],
      })
    },
    /Tax rate must be between 0% and 100%/
  )
})

test('8. Purchase Order calculates GST accurately with intra/inter-state detection', async () => {
  const po = await repo.createOrder(
    {
      companyId: TEST_COMPANY_A,
      branchId: TEST_BRANCH_A,
      supplierId: intraSupplierId,
      taxRate: 3.0,
      items: [
        {
          description: '22K Hallmarked Bangles',
          quantity: 2,
          unitRate: 500000,
          grossWeight: 70,
          taxRate: 3.0,
        },
      ],
    },
    'test-user'
  )

  assert.equal(Number(po.subtotalAmount), 1000000)
  assert.equal(Number(po.cgstAmount), 15000)
  assert.equal(Number(po.sgstAmount), 15000)
  assert.equal(Number(po.igstAmount), 0)
  assert.equal(Number(po.totalTaxAmount), 30000)
  assert.equal(Number(po.totalAmount), 1030000)
})

test('9. Purchase Return reverses original tax accurately and updates Supplier Ledger', async () => {
  // First, create an invoice for ₹1,00,000 + 3% GST (₹3,000) = ₹1,03,000
  const invoice = await repo.createPurchaseInvoice({
    companyId: TEST_COMPANY_A,
    branchId: TEST_BRANCH_A,
    supplierId: intraSupplierId,
    supplierInvoiceNo: `INV-FOR-RET-${Date.now()}`,
    taxRate: 3.0,
    items: [
      {
        description: 'Gold Chain 22K',
        quantity: 1,
        unitPrice: 100000,
        taxRate: 3.0,
      },
    ],
  })

  // Verify supplier ledger balance before return
  const ledgerBefore = await repo.findSupplierLedger(intraSupplierId, { companyId: TEST_COMPANY_A })
  const lastBefore = ledgerBefore[ledgerBefore.length - 1]
  const balanceBefore = Number(lastBefore?.balanceAmount || 0)

  // Now create purchase return for this item
  const pReturn = await repo.createPurchaseReturn({
    companyId: TEST_COMPANY_A,
    branchId: TEST_BRANCH_A,
    supplierId: intraSupplierId,
    purchaseInvoiceId: invoice.id,
    reason: 'Weight mismatch / defect in hallmark',
    items: [
      {
        quantity: 1,
        unitCost: 100000,
        taxRate: 3.0,
      },
    ],
  })

  // Verify Purchase Return recorded full tax reversal
  assert.equal(Number(pReturn.subtotalAmount), 100000)
  assert.equal(Number(pReturn.taxableAmount), 100000)
  assert.equal(Number(pReturn.totalTaxAmount), 3000)
  assert.equal(Number(pReturn.cgstAmount), 1500)
  assert.equal(Number(pReturn.sgstAmount), 1500)
  assert.equal(Number(pReturn.totalAmount), 103000)

  // Verify Supplier Ledger received Debit entry reducing payable balance
  const ledgerAfter = await repo.findSupplierLedger(intraSupplierId, { companyId: TEST_COMPANY_A })
  const lastAfter = ledgerAfter[ledgerAfter.length - 1]!
  assert.equal(lastAfter.transactionType, 'PURCHASE_RETURN')
  assert.equal(Number(lastAfter.debitAmount), 103000)
  assert.equal(Number(lastAfter.balanceAmount), balanceBefore - 103000)

  // Verify linked invoice balance was reduced
  const updatedInvoice = await prisma.purchaseInvoice.findUnique({ where: { id: invoice.id } })
  assert.equal(Number(updatedInvoice?.balanceAmount), 0)
  assert.equal(updatedInvoice?.status, 'PAID')
})

test('10. Historical invoice GST remains unchanged when configuration changes', async () => {
  // Create an invoice with 3% GST
  const invoice = await repo.createPurchaseInvoice({
    companyId: TEST_COMPANY_A,
    supplierId: intraSupplierId,
    taxRate: 3.0,
    items: [{ description: 'Historical Item', quantity: 1, unitPrice: 100000, taxRate: 3.0 }],
  })

  const originalTax = Number(invoice.totalTaxAmount)
  const originalTotal = Number(invoice.totalAmount)
  assert.equal(originalTax, 3000)

  // Change default configuration to 18%
  await settingsRepository.saveDbTaxRates(TEST_COMPANY_A, [
    { id: 'rate-18', name: 'New 18% GST', ratePercent: 18, isDefault: true },
  ])

  // Re-fetch historical invoice from PostgreSQL
  const historical = await prisma.purchaseInvoice.findUnique({
    where: { id: invoice.id },
    include: { items: true },
  })

  assert.equal(Number(historical?.totalTaxAmount), originalTax, 'Historical tax amount untouched')
  assert.equal(Number(historical?.totalAmount), originalTotal, 'Historical grand total untouched')
  assert.equal(Number(historical?.items[0]?.taxRate), 3.0, 'Historical item tax rate untouched')
})

test('11. Tenant isolation: Tax rates and invoices are isolated by companyId', async () => {
  // Company B's tax rates
  await settingsRepository.saveDbTaxRates(TEST_COMPANY_B, [
    { id: 'tax-comp-b', name: 'Special 12% for Rival', ratePercent: 12, isDefault: true },
  ])

  const ratesA = await settingsRepository.getDbTaxRates(TEST_COMPANY_A)
  const ratesB = await settingsRepository.getDbTaxRates(TEST_COMPANY_B)

  assert.ok(ratesB.some(r => r.name === 'Special 12% for Rival'))
  assert.ok(!ratesA.some(r => r.name === 'Special 12% for Rival'), 'Company A cannot see Company B custom tax rates')

  const invoicesA = await repo.findInvoices({ companyId: TEST_COMPANY_A })
  const invoicesB = await repo.findInvoices({ companyId: TEST_COMPANY_B })

  assert.ok(invoicesA.length > 0)
  assert.equal(invoicesB.length, 0, 'Company B cannot see Company A invoices')
})
