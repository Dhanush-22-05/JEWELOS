import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { prisma } from '../lib/prisma'
import { purchasesRepository } from './purchases.repository'
import { purchasesService } from './purchases.service'
import { settingsRepository } from '../settings/settings.repository'
import { BadRequestError, NotFoundError } from '../common/errors/app-error'

const SUFFIX = `${Date.now()}`
const TEST_COMP = `TEST_PR_COMP_${SUFFIX}`
const TEST_OTHER_COMP = `TEST_PR_OTHER_${SUFFIX}`
const TEST_BRANCH = `TEST_PR_BR_${SUFFIX}`
const TEST_USER = `TEST_PR_USR_${SUFFIX}`

let whId: string
let intraSupplierId: string
let interSupplierId: string
let productAId: string
let productBId: string

before(async () => {
  await prisma.company.createMany({
    data: [
      { id: TEST_COMP, name: 'TEST Purchase Return Primary Co' },
      { id: TEST_OTHER_COMP, name: 'TEST Purchase Return Rival Co' },
    ],
  })

  await prisma.branch.create({
    data: { id: TEST_BRANCH, companyId: TEST_COMP, name: 'TEST Mumbai Flagship' },
  })

  const wh = await prisma.warehouse.create({
    data: { companyId: TEST_COMP, branchId: TEST_BRANCH, name: 'TEST Flagship Vault' },
  })
  whId = wh.id

  const intra = await prisma.supplier.create({
    data: {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      name: `TEST Intra Supplier ${SUFFIX}`,
      phone: '+91 98200 10001',
      city: 'Mumbai',
      state: 'Maharashtra',
      gstin: '27AABCM1234K1Z5',
      supplierType: 'WHOLESALER',
    },
  })
  intraSupplierId = intra.id

  const inter = await prisma.supplier.create({
    data: {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      name: `TEST Inter Supplier ${SUFFIX}`,
      phone: '+91 11 4000 1002',
      city: 'New Delhi',
      state: 'Delhi',
      gstin: '07AAACS4321F1Z1',
      supplierType: 'MANUFACTURER',
    },
  })
  interSupplierId = inter.id

  const pA = await prisma.product.create({
    data: {
      sku: `TEST-PR-A-${SUFFIX}`,
      name: 'TEST 22K Gold Jewellery Lot A',
      productType: 'JEWELLERY',
      metalType: 'GOLD',
      purity: '22K',
      costPrice: 95469.27,
      sellingPrice: 110000,
    },
  })
  productAId = pA.id

  const pB = await prisma.product.create({
    data: {
      sku: `TEST-PR-B-${SUFFIX}`,
      name: 'TEST 22K Gold Bangle Lot B',
      productType: 'JEWELLERY',
      metalType: 'GOLD',
      purity: '22K',
      costPrice: 100000,
      sellingPrice: 118000,
    },
  })
  productBId = pB.id
})

after(async () => {
  const companies = [TEST_COMP, TEST_OTHER_COMP]
  try {
    await prisma.purchaseAuditLog.deleteMany({ where: { companyId: { in: companies } } })
    await prisma.tagCounter.deleteMany({ where: { companyId: { in: companies } } })
    await prisma.inventoryItemCodeReservation.deleteMany({ where: { companyId: { in: companies } } })
    await prisma.inventoryItemCodeCounter.deleteMany({ where: { companyId: { in: companies } } })
    await prisma.stoneGemLedgerReference.deleteMany({ where: { companyId: { in: companies } } })
    await prisma.inventoryLedger.deleteMany({ where: { companyId: { in: companies } } })
    await prisma.stockBalance.deleteMany({ where: { companyId: { in: companies } } })
    await prisma.tag.deleteMany({ where: { companyId: { in: companies } } })
    await prisma.purchaseReturnItem.deleteMany({ where: { purchaseReturn: { companyId: { in: companies } } } })
    await prisma.purchaseReturn.deleteMany({ where: { companyId: { in: companies } } })
    await prisma.supplierPayment.deleteMany({ where: { companyId: { in: companies } } })
    await prisma.purchaseInvoiceItem.deleteMany({ where: { purchaseInvoice: { companyId: { in: companies } } } })
    await prisma.purchaseInvoice.deleteMany({ where: { companyId: { in: companies } } })
    await prisma.goodsReceiptItem.deleteMany({ where: { goodsReceipt: { companyId: { in: companies } } } })
    await prisma.goodsReceipt.deleteMany({ where: { companyId: { in: companies } } })
    await prisma.purchaseOrderItem.deleteMany({ where: { purchaseOrder: { companyId: { in: companies } } } })
    await prisma.purchaseOrder.deleteMany({ where: { companyId: { in: companies } } })
    await prisma.inventoryItem.deleteMany({ where: { companyId: { in: companies } } })
    await prisma.supplierLedger.deleteMany({ where: { companyId: { in: companies } } })
    await prisma.taxRate.deleteMany({ where: { companyId: { in: companies } } })
    await prisma.supplier.deleteMany({ where: { companyId: { in: companies } } })
    await prisma.warehouse.deleteMany({ where: { companyId: { in: companies } } })
    await prisma.branch.deleteMany({ where: { companyId: { in: companies } } })
    const pids = [productAId, productBId].filter(Boolean)
    if (pids.length > 0) {
      await prisma.product.deleteMany({ where: { id: { in: pids } } })
    }
    await prisma.company.deleteMany({ where: { id: { in: companies } } })
  } catch (err) {
    console.warn('Cleanup warning:', err)
  }
})

test('1. Exact ₹14,75,000 invoice return produces ₹14,75,000 (never ₹15,19,250) and rejects GST-inclusive unitCost', async () => {
  const invoice = await purchasesRepository.createPurchaseInvoice(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId: whId,
      supplierId: intraSupplierId,
      directPurchase: true,
      taxRate: 3,
      items: [
        {
          productId: productAId,
          description: '22K Gold Bullion & Studded Lot',
          hsnCode: '7113',
          quantity: 15,
          unit: 'PIECE',
          grossWeight: 210.2,
          netWeight: 210.2,
          fineWeight: 192.543,
          unitPrice: 95469.27,
          taxRate: 3,
          itemType: 'JEWELLERY',
          purity: '22K',
        },
      ],
    },
    TEST_USER
  )

  const invTotal = Number(invoice.totalAmount)
  const invTaxable = Number(invoice.taxableAmount)
  const invTax = Number(invoice.totalTaxAmount)
  assert.ok(Math.abs(invTotal - 1475000.22) <= 0.5, `Invoice total ~₹14,75,000, got ${invTotal}`)
  const invItem = invoice.items[0]!

  // Passing GST-inclusive unitCost (98,333.33) MUST fail with BadRequestError instead of creating ₹15,19,250 double-tax
  await assert.rejects(
    async () => {
      await purchasesRepository.createPurchaseReturn(
        {
          companyId: TEST_COMP,
          branchId: TEST_BRANCH,
          warehouseId: whId,
          supplierId: intraSupplierId,
          purchaseInvoiceId: invoice.id,
          status: 'DRAFT',
          reason: 'TEST attempt GST-inclusive rate',
          items: [
            {
              invoiceItemId: invItem.id,
              quantity: 15,
              grossWeight: 210.2,
              netWeight: 210.2,
              unitCost: 98333.33,
            },
          ],
        },
        TEST_USER
      )
    },
    (err: unknown) => err instanceof BadRequestError && /exceeds|remaining|original/i.test(err.message)
  )

  // Valid full return reconciles to exact invoice total (NO double GST)
  const fullReturn = await purchasesRepository.createPurchaseReturn(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId: whId,
      purchaseInvoiceId: invoice.id,
      status: 'DRAFT',
      reason: 'TEST full exact invoice return',
      items: [
        {
          invoiceItemId: invItem.id,
          quantity: 15,
          grossWeight: 210.2,
          netWeight: 210.2,
          fineWeight: 192.543,
        },
      ],
    },
    TEST_USER
  )

  assert.equal(fullReturn.supplierId, intraSupplierId, 'Supplier locked & auto-resolved from invoice')
  assert.equal(Number(fullReturn.subtotalAmount), invTaxable, 'Return pre-tax equals exact invoice taxable')
  assert.equal(Number(fullReturn.totalTaxAmount), invTax, 'Return GST equals exact invoice tax (no double GST)')
  assert.equal(Number(fullReturn.totalAmount), invTotal, 'Return total equals exact invoice total (never 15,19,250)')
  assert.ok(Math.abs(Number(fullReturn.cgstAmount) + Number(fullReturn.sgstAmount) - Number(fullReturn.totalTaxAmount)) <= 0.02)
  assert.equal(Number(fullReturn.igstAmount), 0)

  await purchasesRepository.cancelPurchaseReturn(fullReturn.id, TEST_USER, { cancellationReason: 'TEST cleanup of draft' })
})

test('2. Partial quantity & weight returns, multi-item return, cumulative caps, and invalid weight/supplier/cancelled source guards', async () => {
  const invoice = await purchasesRepository.createPurchaseInvoice(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId: whId,
      supplierId: intraSupplierId,
      directPurchase: true,
      discountAmount: 10000,
      taxRate: 3,
      items: [
        {
          productId: productAId,
          description: '22K Necklace Set',
          hsnCode: '7113',
          quantity: 2,
          unit: 'PIECE',
          grossWeight: 100,
          netWeight: 95,
          fineWeight: 87.02,
          unitPrice: 100000,
          taxRate: 3,
        },
        {
          productId: productBId,
          description: '22K Bangles Pair',
          hsnCode: '7113',
          quantity: 2,
          unit: 'PIECE',
          grossWeight: 80,
          netWeight: 78,
          fineWeight: 71.45,
          unitPrice: 100000,
          taxRate: 3,
        },
      ],
    },
    TEST_USER
  )
  assert.equal(Number(invoice.subtotalAmount), 400000)
  assert.equal(Number(invoice.taxableAmount), 390000)
  assert.equal(Number(invoice.totalAmount), 401700)

  const item1 = invoice.items[0]!
  const item2 = invoice.items[1]!

  // Guard 2a: Supplier mismatch rejected
  await assert.rejects(
    async () =>
      purchasesRepository.createPurchaseReturn(
        {
          companyId: TEST_COMP,
          supplierId: interSupplierId,
          purchaseInvoiceId: invoice.id,
          warehouseId: whId,
          status: 'DRAFT',
          reason: 'Wrong supplier test',
          items: [{ invoiceItemId: item1.id, quantity: 1, grossWeight: 50, netWeight: 47.5 }],
        },
        TEST_USER
      ),
    (err: unknown) => err instanceof BadRequestError
  )

  // Guard 2b: netWeight > grossWeight rejected
  await assert.rejects(
    async () =>
      purchasesRepository.createPurchaseReturn(
        {
          companyId: TEST_COMP,
          purchaseInvoiceId: invoice.id,
          warehouseId: whId,
          status: 'DRAFT',
          reason: 'Bad weights test',
          items: [{ invoiceItemId: item1.id, quantity: 1, grossWeight: 40, netWeight: 45 }],
        },
        TEST_USER
      ),
    (err: unknown) => err instanceof BadRequestError
  )

  // Partial 1: Return 1 of 2 from item1 (50g of 100g) and 1 of 2 from item2 (40g of 80g)
  const partial1 = await purchasesRepository.createPurchaseReturn(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId: whId,
      purchaseInvoiceId: invoice.id,
      reason: 'TEST partial return 1',
      items: [
        { invoiceItemId: item1.id, quantity: 1, grossWeight: 50, netWeight: 47.5, fineWeight: 43.51 },
        { invoiceItemId: item2.id, quantity: 1, grossWeight: 40, netWeight: 39, fineWeight: 35.725 },
      ],
    },
    TEST_USER
  )
  assert.equal(partial1.status, 'COMPLETED')
  assert.equal(Number(partial1.totalAmount), 200850, 'Exactly 50% of discounted invoice total (401,700 / 2 = 200,850)')

  // Over-weight guard on remaining capacity (50g left on item1)
  await assert.rejects(
    async () =>
      purchasesRepository.createPurchaseReturn(
        {
          companyId: TEST_COMP,
          branchId: TEST_BRANCH,
          warehouseId: whId,
          purchaseInvoiceId: invoice.id,
          status: 'DRAFT',
          reason: 'TEST over-weight return',
          items: [{ invoiceItemId: item1.id, quantity: 1, grossWeight: 55, netWeight: 50 }],
        },
        TEST_USER
      ),
    (err: unknown) => err instanceof BadRequestError
  )

  // Guard 2c: Cancelled invoice source MUST be rejected
  const cancelledInv = await prisma.purchaseInvoice.create({
    data: {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      supplierId: intraSupplierId,
      invoiceNumber: `TEST-PI-CANC-${SUFFIX}`,
      status: 'CANCELLED',
      subtotalAmount: 100000,
      taxableAmount: 100000,
      totalTaxAmount: 3000,
      totalAmount: 103000,
      balanceAmount: 0,
    },
  })
  await assert.rejects(
    async () =>
      purchasesRepository.createPurchaseReturn(
        {
          companyId: TEST_COMP,
          purchaseInvoiceId: cancelledInv.id,
          warehouseId: whId,
          status: 'DRAFT',
          reason: 'Cancelled source attempt',
          items: [{ productId: productAId, quantity: 1, grossWeight: 10, unitCost: 100000 }],
        },
        TEST_USER
      ),
    (err: unknown) => err instanceof BadRequestError && /cancelled|rejected/i.test(err.message)
  )
})

test('3. Full Workflow Lifecycle: DRAFT -> Edit -> SUBMITTED -> APPROVED (not posted) -> POSTED (effects + DN) -> duplicate Post blocked -> COMPLETED -> Cancel blocked; plus REJECTED releases capacity', async () => {
  const { grn, items: grnItems } = await purchasesRepository.createGoodsReceipt(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId: whId,
      supplierId: intraSupplierId,
      items: [
        {
          productId: productAId,
          name: '22K GRN Bracelet Batch',
          receivedQuantity: 4,
          receivedGrossWeight: 80,
          receivedNetWeight: 80,
          receivedFineWeight: 73.28,
          purity: '22K',
          unitCost: 50000,
        },
      ],
    },
    TEST_USER
  )
  const grnItem = grnItems[0]!

  // 3a. Create DRAFT for 1 pc
  const draft = await purchasesRepository.createPurchaseReturn(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId: whId,
      goodsReceiptId: grn.id,
      status: 'DRAFT',
      reason: 'Initial quality defect',
      courierName: 'BlueDart Secure',
      items: [{ grnItemId: grnItem.id, quantity: 1, grossWeight: 20, netWeight: 20, fineWeight: 18.32 }],
    },
    TEST_USER
  )
  assert.equal(draft.status, 'DRAFT')
  assert.equal(draft.debitNoteNumber, null)

  const stockBeforePost = await prisma.stockBalance.findFirst({
    where: { companyId: TEST_COMP, warehouseId: whId, productId: productAId },
  })
  const qtyBeforePost = Number(stockBeforePost?.quantityOnHand ?? 0)

  // 3b. Edit DRAFT (update qty 1 -> 2, add gate pass)
  const edited = await purchasesRepository.updatePurchaseReturn(
    draft.id,
    {
      reason: 'Updated: 2 defective clasps found on bench check',
      gatePassNo: 'GP-TEST-001',
      items: [{ grnItemId: grnItem.id, quantity: 2, grossWeight: 40, netWeight: 40, fineWeight: 36.64 }],
    },
    TEST_USER,
    { companyId: TEST_COMP }
  )
  assert.equal(Number(edited.subtotalAmount), 100000)
  assert.equal(Number(edited.totalAmount), 103000)
  assert.equal(edited.gatePassNo, 'GP-TEST-001')

  // 3c. Submit DRAFT -> SUBMITTED
  const submitted = await purchasesRepository.submitPurchaseReturn(draft.id, TEST_USER, { companyId: TEST_COMP })
  assert.equal(submitted.status, 'SUBMITTED')

  // Reject submitted return -> REJECTED releases the 2 pcs back to eligible pool
  const rejected = await purchasesRepository.rejectPurchaseReturn(
    submitted.id,
    TEST_USER,
    { rejectionReason: 'Vendor agreed to repair on-site instead' },
    { companyId: TEST_COMP }
  )
  assert.equal(rejected.status, 'REJECTED')

  // Create fresh DRAFT for 2 pcs (proving REJECTED released them)
  const draft2 = await purchasesRepository.createPurchaseReturn(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId: whId,
      goodsReceiptId: grn.id,
      status: 'DRAFT',
      reason: 'Final batch return after vendor refusal',
      items: [{ grnItemId: grnItem.id, quantity: 2, grossWeight: 40, netWeight: 40, fineWeight: 36.64 }],
    },
    TEST_USER
  )
  await purchasesRepository.submitPurchaseReturn(draft2.id, TEST_USER, { companyId: TEST_COMP })

  // 3d. Approve without immediate posting (postImmediately: false) -> APPROVED
  const approved = await purchasesRepository.approvePurchaseReturn(
    draft2.id,
    TEST_USER,
    { companyId: TEST_COMP },
    { postImmediately: false, notes: 'Manager signed off' }
  )
  assert.equal(approved.status, 'APPROVED')
  assert.equal(approved.debitNoteNumber, null, 'APPROVED-only step must not assign Debit Note yet')

  // Non-DRAFT editing MUST fail
  await assert.rejects(
    async () =>
      purchasesRepository.updatePurchaseReturn(draft2.id, { reason: 'Tamper try' }, TEST_USER, { companyId: TEST_COMP }),
    (err: unknown) => err instanceof BadRequestError
  )

  // 3e. Post APPROVED -> POSTED (generates Debit Note, deducts StockBalance, creates PURCHASE_RETURN InventoryLedger & SupplierLedger)
  const posted = await purchasesRepository.postPurchaseReturn(
    draft2.id,
    TEST_USER,
    { courierName: 'Sequel Logistics', trackingNumber: 'SQ-998877', rmaReference: 'RMA-SUP-12' },
    { companyId: TEST_COMP }
  )
  assert.equal(posted.status, 'POSTED')
  assert.ok(posted.debitNoteNumber?.startsWith('DN-'), `Expected DN- number, got ${posted.debitNoteNumber}`)
  assert.equal(posted.courierName, 'Sequel Logistics')
  assert.equal(posted.trackingNumber, 'SQ-998877')

  const stockAfterPost = await prisma.stockBalance.findFirst({
    where: { companyId: TEST_COMP, warehouseId: whId, productId: productAId },
  })
  assert.equal(Number(stockAfterPost?.quantityOnHand ?? 0), qtyBeforePost - 2, 'StockBalance decremented by exact returned qty=2')

  const invLedger = await prisma.inventoryLedger.findFirst({
    where: { companyId: TEST_COMP, referenceType: 'PURCHASE_RETURN', referenceId: posted.id },
  })
  assert.ok(invLedger && invLedger.movementType === 'PURCHASE_RETURN', 'InventoryLedger PURCHASE_RETURN movement recorded')
  assert.equal(Number(invLedger.quantity), 2)
  assert.equal(invLedger.sourceWarehouseId, whId)

  const supLedger = await prisma.supplierLedger.findFirst({
    where: { companyId: TEST_COMP, referenceType: 'PURCHASE_RETURN', referenceId: posted.id },
  })
  assert.ok(supLedger && Number(supLedger.debitAmount) === Number(posted.totalAmount), 'SupplierLedger debited by return total')

  // Duplicate posting MUST be rejected
  await assert.rejects(
    async () => purchasesRepository.postPurchaseReturn(posted.id, TEST_USER, {}, { companyId: TEST_COMP }),
    (err: unknown) => err instanceof BadRequestError
  )

  // Cancel POSTED return MUST be rejected
  await assert.rejects(
    async () => purchasesRepository.cancelPurchaseReturn(posted.id, TEST_USER, { cancellationReason: 'Cannot cancel posted' }, { companyId: TEST_COMP }),
    (err: unknown) => err instanceof BadRequestError
  )

  // 3f. Complete POSTED -> COMPLETED
  const completed = await purchasesRepository.completePurchaseReturn(
    posted.id,
    TEST_USER,
    { notes: 'Courier POD received' },
    { companyId: TEST_COMP }
  )
  assert.equal(completed.status, 'COMPLETED')
})

test('4. Historical GST Rate Preservation & Inter-State IGST vs Intra-State CGST+SGST Breakdown', async () => {
  const oldInvoice3Pct = await purchasesRepository.createPurchaseInvoice(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId: whId,
      supplierId: intraSupplierId,
      directPurchase: true,
      taxRate: 3,
      items: [
        {
          productId: productAId,
          description: 'Historical 3% Item',
          quantity: 1,
          grossWeight: 20,
          netWeight: 20,
          unitPrice: 100000,
          taxRate: 3,
        },
      ],
    },
    TEST_USER
  )

  // Change DB default GST rate from 3% to 5%
  await settingsRepository.saveDbTaxRates(
    TEST_COMP,
    [
      { id: `tax-3-${SUFFIX}`, name: 'Gold 3%', ratePercent: 3, hsnCode: '7113', isDefault: false },
      { id: `tax-5-${SUFFIX}`, name: 'Custom 5%', ratePercent: 5, hsnCode: '7113', isDefault: true },
    ],
    TEST_BRANCH
  )

  const retHistorical = await purchasesRepository.createPurchaseReturn(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId: whId,
      purchaseInvoiceId: oldInvoice3Pct.id,
      status: 'DRAFT',
      reason: 'Historical 3% rate check',
      items: [{ invoiceItemId: oldInvoice3Pct.items[0]!.id, quantity: 1, grossWeight: 20, netWeight: 20 }],
    },
    TEST_USER
  )
  assert.equal(Number(retHistorical.taxRate), 3, 'Must reverse historical 3% rate, not new 5% default')
  assert.equal(Number(retHistorical.totalTaxAmount), 3000)
  assert.equal(Number(retHistorical.cgstAmount), 1500)
  assert.equal(Number(retHistorical.sgstAmount), 1500)
  assert.equal(Number(retHistorical.igstAmount), 0)

  const interInvoice = await purchasesRepository.createPurchaseInvoice(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId: whId,
      supplierId: interSupplierId,
      isInterState: true,
      directPurchase: true,
      taxRate: 5,
      items: [
        {
          productId: productBId,
          description: 'Inter-State Delhi Diamond Ring',
          quantity: 1,
          grossWeight: 10,
          netWeight: 10,
          unitPrice: 100000,
          taxRate: 5,
        },
      ],
    },
    TEST_USER
  )

  const retInter = await purchasesRepository.createPurchaseReturn(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId: whId,
      purchaseInvoiceId: interInvoice.id,
      status: 'DRAFT',
      reason: 'Inter-state IGST test',
      items: [{ invoiceItemId: interInvoice.items[0]!.id, quantity: 1, grossWeight: 10, netWeight: 10 }],
    },
    TEST_USER
  )
  assert.equal(retInter.isInterState, true)
  assert.equal(Number(retInter.igstAmount), 5000, 'Inter-state return reverses 100% into IGST')
  assert.equal(Number(retInter.cgstAmount), 0)
  assert.equal(Number(retInter.sgstAmount), 0)
  assert.equal(Number(retInter.totalAmount), 105000)
})

test('5. Already-Paid Invoice Credit Creation, Future Invoice Adjustment (adjustCredit) & Supplier Refund (refundCredit)', async () => {
  const inv1 = await purchasesRepository.createPurchaseInvoice(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId: whId,
      supplierId: interSupplierId,
      isInterState: true,
      directPurchase: true,
      taxRate: 3,
      items: [
        { productId: productAId, description: 'Paid Batch #1', quantity: 1, grossWeight: 20, netWeight: 20, unitPrice: 100000, taxRate: 3 },
      ],
    },
    TEST_USER
  )
  await purchasesRepository.createSupplierPayment(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      supplierId: interSupplierId,
      purchaseInvoiceId: inv1.id,
      paymentMode: 'BANK_TRANSFER',
      amount: 103000,
      referenceNo: `UTR-TEST-${SUFFIX}`,
    },
    TEST_USER
  )

  const ret1 = await purchasesRepository.createPurchaseReturn(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId: whId,
      purchaseInvoiceId: inv1.id,
      reason: 'Full return of already-paid invoice #1',
      items: [{ invoiceItemId: inv1.items[0]!.id, quantity: 1, grossWeight: 20, netWeight: 20 }],
    },
    TEST_USER
  )
  assert.equal(ret1.status, 'COMPLETED')
  assert.equal(Number(ret1.supplierCreditAmount), 103000, 'Excess return amount over invoice balance recorded as supplier credit')

  const summaryAfterRet = await purchasesRepository.getSupplierPayableSummary(interSupplierId, { companyId: TEST_COMP })
  const availableCredit = summaryAfterRet.totalReturnCredit - summaryAfterRet.totalAdjustedCredit - summaryAfterRet.totalRefundedCredit
  assert.ok(summaryAfterRet.totalReturnCredit >= 103000)
  assert.ok(availableCredit >= 103000)

  const inv2 = await purchasesRepository.createPurchaseInvoice(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId: whId,
      supplierId: interSupplierId,
      isInterState: true,
      directPurchase: true,
      taxRate: 3,
      items: [
        { productId: productBId, description: 'Future Batch #2', quantity: 1, grossWeight: 20, netWeight: 20, unitPrice: 100000, taxRate: 3 },
      ],
    },
    TEST_USER
  )

  const adjRes = await purchasesRepository.adjustReturnCredit(
    ret1.id,
    TEST_USER,
    { companyId: TEST_COMP, targetInvoiceId: inv2.id, amount: 60000, notes: 'Offset against Invoice #2' },
    { companyId: TEST_COMP }
  )
  assert.equal(Number(adjRes.adjustedAmount), 60000)

  const inv2After = await purchasesRepository.findInvoiceById(inv2.id, { companyId: TEST_COMP })
  assert.ok(inv2After)
  assert.equal(Number(inv2After.balanceAmount), 43000, 'Future invoice balance reduced from 103,000 to 43,000')
  assert.equal(inv2After.status, 'PARTIALLY_PAID')

  const refundRes = await purchasesRepository.refundReturnCredit(
    ret1.id,
    TEST_USER,
    { companyId: TEST_COMP, amount: 43000, paymentMode: 'BANK_TRANSFER', referenceNo: `REF-${SUFFIX}` },
    { companyId: TEST_COMP }
  )
  assert.equal(Number(refundRes.refundedAmount), 43000)

  await assert.rejects(
    async () =>
      purchasesRepository.refundReturnCredit(
        ret1.id,
        TEST_USER,
        { companyId: TEST_COMP, amount: 1, paymentMode: 'CASH' },
        { companyId: TEST_COMP }
      ),
    (err: unknown) => err instanceof BadRequestError && /exceeds available supplier credit/i.test(err.message)
  )

  const refundLedger = await prisma.supplierLedger.findFirst({
    where: { companyId: TEST_COMP, transactionType: 'SUPPLIER_REFUND', supplierId: interSupplierId },
  })
  assert.ok(refundLedger && Number(refundLedger.creditAmount) === 43000, 'SUPPLIER_REFUND ledger entry recorded')
})

test('6. Negative Stock Blocking, Atomic Rollback & Concurrency Row Locking', async () => {
  const inv = await purchasesRepository.createPurchaseInvoice(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId: whId,
      supplierId: intraSupplierId,
      directPurchase: true,
      taxRate: 3,
      items: [
        { productId: productAId, description: 'Single Piece Concurrency Test', quantity: 1, grossWeight: 12, netWeight: 12, unitPrice: 80000, taxRate: 3 },
      ],
    },
    TEST_USER
  )
  const item = inv.items[0]!

  const payload = {
    companyId: TEST_COMP,
    branchId: TEST_BRANCH,
    warehouseId: whId,
    purchaseInvoiceId: inv.id,
    reason: 'Concurrent double-return race test',
    items: [{ invoiceItemId: item.id, quantity: 1, grossWeight: 12, netWeight: 12 }],
  }
  const results = await Promise.allSettled([
    purchasesRepository.createPurchaseReturn(payload, TEST_USER),
    purchasesRepository.createPurchaseReturn(payload, TEST_USER),
  ])
  const fulfilled = results.filter((r) => r.status === 'fulfilled')
  const rejected = results.filter((r) => r.status === 'rejected')
  assert.equal(fulfilled.length, 1, 'Exactly one concurrent full return should succeed')
  assert.equal(rejected.length, 1, 'Second concurrent return must be blocked by row lock + remaining qty check')

  const invNeg = await purchasesRepository.createPurchaseInvoice(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId: whId,
      supplierId: intraSupplierId,
      directPurchase: true,
      taxRate: 3,
      items: [
        { productId: productBId, description: 'Zero Stock Neg Test Item', quantity: 1, grossWeight: 15, netWeight: 15, unitPrice: 90000, taxRate: 3 },
      ],
    },
    TEST_USER
  )
  await prisma.inventoryItem.updateMany({
    where: { companyId: TEST_COMP, productId: productBId, status: 'IN_STOCK', grossWeight: 15 },
    data: { status: 'SOLD' },
  })
  await prisma.stockBalance.updateMany({
    where: { companyId: TEST_COMP, warehouseId: whId, productId: productBId },
    data: { quantityOnHand: 0, quantityAvailable: 0 },
  })

  await assert.rejects(
    async () =>
      purchasesRepository.createPurchaseReturn(
        {
          companyId: TEST_COMP,
          branchId: TEST_BRANCH,
          warehouseId: whId,
          purchaseInvoiceId: invNeg.id,
          reason: 'Attempt return when stock = 0',
          items: [{ invoiceItemId: invNeg.items[0]!.id, quantity: 1, grossWeight: 15, netWeight: 15 }],
        },
        TEST_USER
      ),
    (err: unknown) => err instanceof BadRequestError
  )

  const balCheck = await prisma.stockBalance.findFirst({
    where: { companyId: TEST_COMP, warehouseId: whId, productId: productBId },
  })
  assert.ok(Number(balCheck?.quantityOnHand ?? 0) >= 0, 'StockBalance must NEVER become negative')
})

test('7. Multi-Tenant Isolation & Audit Trail Completeness', async () => {
  const returns = await purchasesRepository.findPurchaseReturns({ companyId: TEST_COMP })
  assert.ok(returns.length >= 1)
  const targetId = returns[0]!.id

  const crossRes = await purchasesRepository.findReturnById(targetId, { companyId: TEST_OTHER_COMP })
  assert.equal(crossRes, null)
  await assert.rejects(
    async () => purchasesService.getReturnById(targetId, { companyId: TEST_OTHER_COMP }),
    (err: unknown) => err instanceof NotFoundError
  )
  await assert.rejects(
    async () => purchasesRepository.submitPurchaseReturn(targetId, TEST_USER, { companyId: TEST_OTHER_COMP }),
    (err: unknown) => err instanceof NotFoundError
  )

  const audits = await prisma.purchaseAuditLog.findMany({
    where: { companyId: TEST_COMP, entityType: 'PURCHASE_RETURN' },
  })
  const actions = new Set(audits.map((a) => a.action))
  assert.ok(actions.has('CREATE') && actions.has('UPDATE') && actions.has('SUBMIT') && actions.has('APPROVE') && actions.has('POST_RETURN') && actions.has('COMPLETE'))
  assert.ok(actions.has('REJECT') && actions.has('CANCEL') && actions.has('ADJUST_CREDIT') && actions.has('REFUND_CREDIT'))
})
