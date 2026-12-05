import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma'
import { purchasesRepository } from './purchases.repository'
import { BadRequestError, NotFoundError } from '../common/errors/app-error'

const SUFFIX = `${Date.now()}`
const TEST_COMP = `comp_pw_e2e_${SUFFIX}`
const TEST_BRANCH_1 = `br_pw_1_${SUFFIX}`
const TEST_BRANCH_2 = `br_pw_2_${SUFFIX}`
const TEST_USER = `usr_pw_e2e_${SUFFIX}`
const TEST_SUPPLIER = `sup_pw_e2e_${SUFFIX}`

let warehouse1Id: string
let warehouse2Id: string
let productNecklaceId: string
let productBangleId: string

// Cross-test shared state for full workflow progression
let po1Id: string
let po1Item1Id: string
let grn1Id: string
let grn1Item1Id: string
let grn2Item1Id: string
let inv1Id: string
let inv1Item1Id: string
let inv2Id: string
let directInvId: string
let directInvItem1Id: string
let draftReturnId: string

before(async () => {
  await prisma.company.create({
    data: {
      id: TEST_COMP,
      name: 'JewelOS Purchase Workflow E2E Co',
    },
  })

  await prisma.branch.createMany({
    data: [
      { id: TEST_BRANCH_1, companyId: TEST_COMP, name: 'Mumbai Flagship' },
      { id: TEST_BRANCH_2, companyId: TEST_COMP, name: 'Surat Workshop' },
    ],
  })

  const wh1 = await prisma.warehouse.create({
    data: {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_1,
      name: 'Flagship Vault E2E',
    },
  })
  warehouse1Id = wh1.id

  const wh2 = await prisma.warehouse.create({
    data: {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_2,
      name: 'Workshop Safe E2E',
    },
  })
  warehouse2Id = wh2.id

  const p1 = await prisma.product.create({
    data: {
      sku: `E2E-NCK-${Date.now().toString(36).toUpperCase()}`,
      name: '22K Kundan Gold Necklace',
      productType: 'JEWELLERY',
      metalType: 'GOLD',
      purity: '22K',
      costPrice: 180000,
      sellingPrice: 215000,
    },
  })
  productNecklaceId = p1.id

  const p2 = await prisma.product.create({
    data: {
      sku: `E2E-BNG-${Date.now().toString(36).toUpperCase()}`,
      name: '22K Bridal Gold Bangles',
      productType: 'JEWELLERY',
      metalType: 'GOLD',
      purity: '22K',
      costPrice: 150000,
      sellingPrice: 180000,
    },
  })
  productBangleId = p2.id

  await prisma.supplier.create({
    data: {
      id: TEST_SUPPLIER,
      companyId: TEST_COMP,
      name: 'Kundan & Sons Bullion E2E',
      phone: '+91 98201 11223',
      supplierType: 'MANUFACTURER',
      gstin: '27AABCK8899L1Z5',
      city: 'Mumbai',
    },
  })
})

after(async () => {
  try {
    await prisma.purchaseAuditLog.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.tagCounter.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.inventoryItemCodeReservation.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.inventoryItemCodeCounter.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.stoneGemLedgerReference.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.inventoryLedger.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.stockBalance.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.tag.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.purchaseReturnItem.deleteMany({ where: { purchaseReturn: { companyId: TEST_COMP } } })
    await prisma.purchaseReturn.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.supplierPayment.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.purchaseInvoiceItem.deleteMany({ where: { purchaseInvoice: { companyId: TEST_COMP } } })
    await prisma.purchaseInvoice.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.goodsReceiptItem.deleteMany({ where: { goodsReceipt: { companyId: TEST_COMP } } })
    await prisma.journalLine.deleteMany({ where: { journalEntry: { companyId: TEST_COMP } } })
    await prisma.journalEntry.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.accountMapping.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.account.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.goodsReceipt.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.purchaseOrderItem.deleteMany({ where: { purchaseOrder: { companyId: TEST_COMP } } })
    await prisma.purchaseOrder.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.inventoryItem.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.supplierLedger.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.supplier.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.warehouse.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.product.deleteMany({
      where: {
        OR: [
          { companyId: TEST_COMP },
          { branchId: { in: [TEST_BRANCH_1, TEST_BRANCH_2] } },
          { id: { in: [productNecklaceId, productBangleId].filter((id): id is string => Boolean(id)) } },
        ],
      },
    })
    await prisma.branch.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.productCategory.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.company.deleteMany({ where: { id: TEST_COMP } })
  } catch (err) {
    console.warn('Cleanup non-fatal error:', err)
  }
})

test('1. PO lifecycle: DRAFT -> updateOrder -> submitOrder -> approveOrder, plus cancelOrder', async () => {
  // 1a. Save PO as DRAFT (qty = 4 @ 180,000 = 720,000 subtotal)
  const draftPo = await purchasesRepository.createOrder(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_1,
      supplierId: TEST_SUPPLIER,
      saveAsDraft: true,
      taxRate: 3,
      notes: 'Initial draft order',
      items: [
        {
          productId: productNecklaceId,
          description: '22K Kundan Gold Necklace',
          itemType: 'JEWELLERY',
          metalType: 'GOLD',
          purity: '22K',
          quantity: 4,
          unit: 'PIECE',
          grossWeight: 100,
          netWeight: 96,
          fineWeight: 87.936,
          unitRate: 180000,
          taxRate: 3,
        },
      ],
    },
    TEST_USER
  )

  assert.equal(draftPo.status, 'DRAFT')
  assert.equal(Number(draftPo.subtotalAmount), 720000)

  // 1b. Edit DRAFT PO -> change qty to 6, makingCharge = 5000 per line item total check
  const updatedPo = await purchasesRepository.updateOrder(
    draftPo.id,
    {
      notes: 'Updated draft qty to 6',
      items: [
        {
          productId: productNecklaceId,
          description: '22K Kundan Gold Necklace (Revised)',
          itemType: 'JEWELLERY',
          metalType: 'GOLD',
          purity: '22K',
          quantity: 6,
          unit: 'PIECE',
          grossWeight: 150,
          netWeight: 144,
          fineWeight: 131.904,
          unitRate: 180000,
          makingCharge: 0,
          taxRate: 3,
        },
      ],
    },
    TEST_USER,
    { companyId: TEST_COMP }
  )

  assert.equal(updatedPo.items.length, 1)
  assert.equal(Number(updatedPo.items[0]!.quantity), 6)
  assert.equal(Number(updatedPo.subtotalAmount), 1080000)
  assert.equal(Number(updatedPo.totalTaxAmount), 32400)
  assert.equal(Number(updatedPo.totalAmount), 1112400)

  // 1c. Submit DRAFT -> PENDING_APPROVAL
  const submittedPo = await purchasesRepository.submitOrder(updatedPo.id, TEST_USER, { companyId: TEST_COMP })
  assert.equal(submittedPo.status, 'PENDING_APPROVAL')

  // 1d. Approve -> APPROVED
  const approvedPo = await purchasesRepository.approveOrder(
    submittedPo.id,
    { approved: true, approvedByUserId: TEST_USER },
    { companyId: TEST_COMP }
  )
  assert.equal(approvedPo.status, 'APPROVED')

  po1Id = approvedPo.id
  po1Item1Id = updatedPo.items[0]!.id

  // 1e. Separate DRAFT PO cancelled cleanly
  const poToCancel = await purchasesRepository.createOrder(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_1,
      supplierId: TEST_SUPPLIER,
      saveAsDraft: true,
      items: [
        {
          productId: productBangleId,
          description: '22K Bridal Gold Bangles',
          quantity: 2,
          unitRate: 150000,
        },
      ],
    },
    TEST_USER
  )
  const cancelled = await purchasesRepository.cancelOrder(
    poToCancel.id,
    { cancelledByUserId: TEST_USER, reason: 'Supplier discontinued casting design' },
    { companyId: TEST_COMP }
  )
  assert.equal(cancelled.status, 'CANCELLED')
})

test('2. Partial GRNs with Accepted/Rejected/Damaged segregation, over-receipt guard, and PO cancel block after GRN', async () => {
  // 2a. First partial GRN: 4 received (3 accepted, 1 rejected) against po1 (ordered 6)
  const grn1 = await purchasesRepository.createGoodsReceipt(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_1,
      warehouseId: warehouse1Id,
      supplierId: TEST_SUPPLIER,
      purchaseOrderId: po1Id,
      inspectorName: 'Ramesh QC Lead',
      chalanNumber: `CH-E2E-1-${SUFFIX}`,
      items: [
        {
          poItemId: po1Item1Id,
          productId: productNecklaceId,
          name: '22K Kundan Gold Necklace (Revised)',
          itemType: 'JEWELLERY',
          purity: '22K',
          receivedQuantity: 4,
          acceptedQuantity: 3,
          rejectionQuantity: 1,
          rejectionReason: 'HUID mismatch on 1 piece',
          damagedQuantity: 0,
          purityVerified: true,
          receivedGrossWeight: 100,
          receivedNetWeight: 96,
          unitCost: 180000,
        },
      ],
    },
    TEST_USER
  )

  grn1Id = grn1.grn.id
  grn1Item1Id = grn1.items[0]!.id
  assert.equal(Number(grn1.items[0]!.acceptedQuantity), 3)
  assert.equal(Number(grn1.items[0]!.rejectionQuantity), 1)
  assert.equal(grn1.items[0]!.status, 'PARTIALLY_ACCEPTED')

  const poAfterGrn1 = await purchasesRepository.findOrderById(po1Id, { companyId: TEST_COMP })
  assert.equal(poAfterGrn1?.status, 'PARTIALLY_RECEIVED')

  const balAfterGrn1 = await prisma.stockBalance.findFirst({
    where: { companyId: TEST_COMP, warehouseId: warehouse1Id, productId: productNecklaceId },
  })
  assert.ok(balAfterGrn1)
  assert.equal(Number(balAfterGrn1.quantityOnHand), 3) // Only 3 accepted added to available stock

  // 2b. Blocking cancelOrder once GRN exists
  await assert.rejects(
    async () => {
      await purchasesRepository.cancelOrder(
        po1Id,
        { cancelledByUserId: TEST_USER, reason: 'Should fail once received' },
        { companyId: TEST_COMP }
      )
    },
    (err: any) => err instanceof BadRequestError
  )

  // 2c. Over-receipt (5 pcs when only 2 remain) blocked without allowOverReceipt
  await assert.rejects(
    async () => {
      await purchasesRepository.createGoodsReceipt(
        {
          companyId: TEST_COMP,
          branchId: TEST_BRANCH_1,
          warehouseId: warehouse1Id,
          supplierId: TEST_SUPPLIER,
          purchaseOrderId: po1Id,
          items: [
            {
              poItemId: po1Item1Id,
              productId: productNecklaceId,
              name: '22K Kundan Gold Necklace (Revised)',
              receivedQuantity: 5,
              receivedGrossWeight: 125,
              unitCost: 180000,
            },
          ],
        },
        TEST_USER
      )
    },
    (err: any) => err instanceof BadRequestError
  )

  // 2d. Second partial GRN with allowOverReceipt: 3 received, 1 damaged, 2 accepted -> total PO accepted = 5 < 6 -> PARTIALLY_RECEIVED
  const grn2 = await purchasesRepository.createGoodsReceipt(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_1,
      warehouseId: warehouse1Id,
      supplierId: TEST_SUPPLIER,
      purchaseOrderId: po1Id,
      inspectorName: 'Ramesh QC Lead',
      allowOverReceipt: true,
      chalanNumber: `CH-E2E-2-${SUFFIX}`,
      items: [
        {
          poItemId: po1Item1Id,
          productId: productNecklaceId,
          name: '22K Kundan Gold Necklace (Revised)',
          itemType: 'JEWELLERY',
          purity: '22K',
          receivedQuantity: 3,
          acceptedQuantity: 2,
          rejectionQuantity: 0,
          damagedQuantity: 1,
          damagedReason: 'Damaged box clasp in transit',
          purityVerified: true,
          receivedGrossWeight: 75,
          receivedNetWeight: 72,
          unitCost: 180000,
        },
      ],
    },
    TEST_USER
  )

  grn2Item1Id = grn2.items[0]!.id
  assert.equal(Number(grn2.items[0]!.damagedQuantity), 1)
  assert.equal(Number(grn2.items[0]!.acceptedQuantity), 2)

  const balAfterGrn2 = await prisma.stockBalance.findFirst({
    where: { companyId: TEST_COMP, warehouseId: warehouse1Id, productId: productNecklaceId },
  })
  assert.equal(Number(balAfterGrn2?.quantityOnHand), 5) // 3 + 2 accepted

  const poAfterGrn2 = await purchasesRepository.findOrderById(po1Id, { companyId: TEST_COMP })
  assert.equal(poAfterGrn2?.status, 'PARTIALLY_RECEIVED')
})

test('3. Duplicate supplierInvoiceNo blocked, partial GRN invoicing without duplicate stock, PO -> COMPLETED, direct invoice links inventoryItemId', async () => {
  // 3a. Invoice #1: partial invoice for 2 out of 3 accepted units on GRN #1
  const supInvNo1 = `SUP-E2E-001-${SUFFIX}`
  const inv1 = await purchasesRepository.createPurchaseInvoice(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_1,
      supplierId: TEST_SUPPLIER,
      supplierInvoiceNo: supInvNo1,
      purchaseOrderId: po1Id,
      goodsReceiptId: grn1Id,
      taxRate: 3,
      items: [
        {
          poItemId: po1Item1Id,
          grnItemId: grn1Item1Id,
          productId: productNecklaceId,
          description: '22K Kundan Gold Necklace (Revised)',
          quantity: 2,
          grossWeight: 50,
          netWeight: 48,
          unitPrice: 180000,
          taxRate: 3,
          purity: '22K',
        },
      ],
    },
    TEST_USER
  )

  inv1Id = inv1.id
  inv1Item1Id = inv1.items[0]!.id
  assert.equal(Number(inv1.subtotalAmount), 360000)
  assert.equal(Number(inv1.totalTaxAmount), 10800)
  assert.equal(Number(inv1.totalAmount), 370800)

  // Stock balance MUST stay 5 (never duplicated on GRN-linked invoice)
  const balAfterInv1 = await prisma.stockBalance.findFirst({
    where: { companyId: TEST_COMP, warehouseId: warehouse1Id, productId: productNecklaceId },
  })
  assert.equal(Number(balAfterInv1?.quantityOnHand), 5)

  // GRN item invoicedQuantity tracked
  const grn1ItemUpdated = await prisma.goodsReceiptItem.findUnique({ where: { id: grn1Item1Id } })
  assert.equal(Number(grn1ItemUpdated?.invoicedQuantity), 2)

  // 3b. Duplicate supplierInvoiceNo rejected
  await assert.rejects(
    async () => {
      await purchasesRepository.createPurchaseInvoice(
        {
          companyId: TEST_COMP,
          branchId: TEST_BRANCH_1,
          supplierId: TEST_SUPPLIER,
          supplierInvoiceNo: supInvNo1,
          items: [
            {
              productId: productNecklaceId,
              description: 'Duplicate bill check',
              quantity: 1,
              unitPrice: 180000,
            },
          ],
        },
        TEST_USER
      )
    },
    (err: any) => err instanceof BadRequestError
  )

  // 3c. Invoice #2 bills remaining 1 from GRN1 + 2 from GRN2 + 1 additional PO reconciliation (total invoiced on PO item = 2 + 4 = 6 >= 6 ordered) -> PO transitions to COMPLETED
  // Wait: grn2Item1Id has accepted=2; to test exact uninvoiced cap, bill remaining 1 from grn1Item1Id and 2 from grn2Item1Id (poItemId on another 1-pc line completes PO if 3+3=6, OR notice po1 ordered 6: total accepted=5, so let's bill 1 from grn1 + 2 from grn2 + 1 short-ship adjustment with poItemId!)
  const inv2 = await purchasesRepository.createPurchaseInvoice(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_1,
      supplierId: TEST_SUPPLIER,
      supplierInvoiceNo: `SUP-E2E-002-${SUFFIX}`,
      purchaseOrderId: po1Id,
      taxRate: 3,
      items: [
        {
          poItemId: po1Item1Id,
          grnItemId: grn1Item1Id,
          productId: productNecklaceId,
          description: '22K Kundan Gold Necklace (GRN1 Final)',
          quantity: 1,
          grossWeight: 25,
          netWeight: 24,
          unitPrice: 180000,
          taxRate: 3,
        },
        {
          poItemId: po1Item1Id,
          grnItemId: grn2Item1Id,
          productId: productNecklaceId,
          description: '22K Kundan Gold Necklace (GRN2 Accepted)',
          quantity: 2,
          grossWeight: 50,
          netWeight: 48,
          unitPrice: 180000,
          taxRate: 3,
        },
        {
          poItemId: po1Item1Id,
          description: '22K Kundan Gold Necklace (Balance Settlement)',
          quantity: 1,
          grossWeight: 25,
          netWeight: 24,
          unitPrice: 180000,
          taxRate: 3,
        },
      ],
    },
    TEST_USER
  )
  inv2Id = inv2.id

  const poAfterFullInv = await purchasesRepository.findOrderById(po1Id, { companyId: TEST_COMP })
  assert.equal(poAfterFullInv?.status, 'COMPLETED')

  // Over-invoicing GRN1 item when 0 uninvoiced remains is rejected
  await assert.rejects(
    async () => {
      await purchasesRepository.createPurchaseInvoice(
        {
          companyId: TEST_COMP,
          branchId: TEST_BRANCH_1,
          supplierId: TEST_SUPPLIER,
          supplierInvoiceNo: `SUP-E2E-OVER-${SUFFIX}`,
          goodsReceiptId: grn1Id,
          items: [
            {
              grnItemId: grn1Item1Id,
              productId: productNecklaceId,
              description: 'Over-invoiced line',
              quantity: 1,
              unitPrice: 180000,
            },
          ],
        },
        TEST_USER
      )
    },
    (err: any) => err instanceof BadRequestError
  )

  // 3d. Direct Purchase Invoice in warehouse2 populates inventoryItemId on PurchaseInvoiceItem and increments warehouse2 StockBalance
  const directInv = await purchasesRepository.createPurchaseInvoice(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_2,
      warehouseId: warehouse2Id,
      supplierId: TEST_SUPPLIER,
      supplierInvoiceNo: `SUP-E2E-DIR-${SUFFIX}`,
      directPurchase: true,
      taxRate: 3,
      items: [
        {
          productId: productBangleId,
          description: '22K Bridal Gold Bangles',
          itemType: 'JEWELLERY',
          purity: '22K',
          quantity: 4,
          grossWeight: 80,
          netWeight: 78,
          unitPrice: 150000,
          taxRate: 3,
        },
      ],
    },
    TEST_USER
  )
  directInvId = directInv.id
  directInvItem1Id = directInv.items[0]!.id
  assert.ok(directInv.items[0]!.inventoryItemId, 'Direct PurchaseInvoiceItem must persist inventoryItemId')

  const wh2Bal = await prisma.stockBalance.findFirst({
    where: { companyId: TEST_COMP, warehouseId: warehouse2Id, productId: productBangleId },
  })
  assert.equal(Number(wh2Bal?.quantityOnHand), 4)
})

test('4. Supplier Payments: SPLIT mismatch guard, partial SPLIT payment, overpayment guard, advance credit in SupplierLedger', async () => {
  // 4a. Reject SPLIT payment when splitLines total !== payment amount
  await assert.rejects(
    async () => {
      await purchasesRepository.createSupplierPayment(
        {
          companyId: TEST_COMP,
          branchId: TEST_BRANCH_1,
          supplierId: TEST_SUPPLIER,
          purchaseInvoiceId: inv1Id,
          paymentMode: 'SPLIT',
          amount: 100000,
          splitLines: [
            { paymentMode: 'UPI', amount: 40000, referenceNo: 'UTR-1' },
            { paymentMode: 'BANK_TRANSFER', amount: 40000, referenceNo: 'NEFT-1' },
          ],
        },
        TEST_USER
      )
    },
    (err: any) => err instanceof BadRequestError
  )

  // 4b. Valid partial SPLIT payment of 200,000 against inv1 (total 370,800)
  const partialSplitPay = await purchasesRepository.createSupplierPayment(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_1,
      supplierId: TEST_SUPPLIER,
      purchaseInvoiceId: inv1Id,
      paymentMode: 'SPLIT',
      amount: 200000,
      accountName: 'HDFC Current A/c',
      splitLines: [
        { paymentMode: 'UPI', amount: 50000, referenceNo: 'UPI-E2E-1' },
        { paymentMode: 'BANK_TRANSFER', amount: 150000, referenceNo: 'NEFT-E2E-1' },
      ],
    },
    TEST_USER
  )
  assert.equal(partialSplitPay.status, 'COMPLETED')

  const inv1Mid = await purchasesRepository.findInvoiceById(inv1Id, { companyId: TEST_COMP })
  assert.equal(inv1Mid?.status, 'PARTIALLY_PAID')
  assert.equal(Number(inv1Mid?.balanceAmount), 170800)

  // 4c. Overpayment above remaining balance without isAdvance rejected
  await assert.rejects(
    async () => {
      await purchasesRepository.createSupplierPayment(
        {
          companyId: TEST_COMP,
          branchId: TEST_BRANCH_1,
          supplierId: TEST_SUPPLIER,
          purchaseInvoiceId: inv1Id,
          paymentMode: 'CARD',
          amount: 200000, // remaining is 170,800
        },
        TEST_USER
      )
    },
    (err: any) => err instanceof BadRequestError
  )

  // 4d. Pay remaining balance of inv1, inv2, directInv in full
  await purchasesRepository.createSupplierPayment(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_1,
      supplierId: TEST_SUPPLIER,
      purchaseInvoiceId: inv1Id,
      paymentMode: 'CARD',
      referenceNo: 'CARD-E2E-1',
      amount: 170800,
    },
    TEST_USER
  )
  const inv1Paid = await purchasesRepository.findInvoiceById(inv1Id, { companyId: TEST_COMP })
  assert.equal(inv1Paid?.status, 'PAID')
  assert.equal(Number(inv1Paid?.balanceAmount), 0)

  await purchasesRepository.createSupplierPayment(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_1,
      supplierId: TEST_SUPPLIER,
      purchaseInvoiceId: inv2Id,
      paymentMode: 'BANK_TRANSFER',
      amount: Number((await purchasesRepository.findInvoiceById(inv2Id, { companyId: TEST_COMP }))!.balanceAmount),
    },
    TEST_USER
  )

  await purchasesRepository.createSupplierPayment(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_2,
      supplierId: TEST_SUPPLIER,
      purchaseInvoiceId: directInvId,
      paymentMode: 'BANK_TRANSFER',
      amount: Number((await purchasesRepository.findInvoiceById(directInvId, { companyId: TEST_COMP }))!.balanceAmount),
    },
    TEST_USER
  )

  // 4e. Advance payment creates negative (credit) balance in SupplierLedger & advanceCreditBalance in summary
  await purchasesRepository.createSupplierPayment(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_1,
      supplierId: TEST_SUPPLIER,
      paymentMode: 'BANK_TRANSFER',
      amount: 50000,
      isAdvance: true,
      referenceNo: 'ADV-E2E-1',
      notes: 'Advance deposit for upcoming festive stock',
    },
    TEST_USER
  )

  const summary = await purchasesRepository.getSupplierPayableSummary(TEST_SUPPLIER, { companyId: TEST_COMP })
  assert.equal(summary.netPayableBalance, 0)
  assert.equal(summary.openInvoices.length, 0)
  assert.ok(summary.creditBalance >= 50000, 'Expected advance credit >= 50000')
  assert.ok(summary.ledgerBalance <= -50000, 'Expected negative ledger balance for advance payment')

  // 4f. Database canonical ID & invoice number resolution, and rejection of invalid ID (e.g. 'pi-2')
  // i. Reject invalid invoice ID 'pi-2'
  await assert.rejects(
    async () => {
      await purchasesRepository.createSupplierPayment(
        {
          companyId: TEST_COMP,
          branchId: TEST_BRANCH_1,
          supplierId: TEST_SUPPLIER,
          purchaseInvoiceId: 'pi-2',
          paymentMode: 'BANK_TRANSFER',
          amount: 10000,
        },
        TEST_USER
      )
    },
    (err: any) => err instanceof NotFoundError && /Purchase invoice 'pi-2' not found/.test(err.message)
  )

  // ii. Create a new invoice in PostgreSQL to test invoiceNumber vs database CUID payment
  const freshInv = await purchasesRepository.createPurchaseInvoice(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_1,
      supplierId: TEST_SUPPLIER,
      supplierInvoiceNo: `SUP-E2E-CANON-${SUFFIX}`,
      taxRate: 3,
      items: [
        {
          description: 'Canonical ID verification item',
          quantity: 1,
          unitPrice: 50000,
          grossWeight: 10,
          netWeight: 10,
          taxRate: 3,
        },
      ],
    },
    TEST_USER
  )
  assert.ok(freshInv.id, 'Created invoice must have canonical database CUID')
  assert.ok(freshInv.invoiceNumber, 'Created invoice must have invoiceNumber (e.g. PI-xxxxxx)')

  // iii. Paying by invoiceNumber (string like 'PI-000005') resolves correctly and persists canonical database CUID
  const paymentByInvNo = await purchasesRepository.createSupplierPayment(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_1,
      supplierId: TEST_SUPPLIER,
      purchaseInvoiceId: freshInv.invoiceNumber, // passing invoiceNumber string!
      paymentMode: 'BANK_TRANSFER',
      amount: 51500, // total with 3% GST = 51,500
      referenceNo: `UTR-CANON-${SUFFIX}`,
    },
    TEST_USER
  )
  assert.equal(paymentByInvNo.purchaseInvoiceId, freshInv.id, 'SupplierPayment must persist canonical database ID, not invoiceNumber string')

  const updatedFreshInv = await prisma.purchaseInvoice.findUnique({ where: { id: freshInv.id } })
  assert.equal(Number(updatedFreshInv?.balanceAmount), 0)
  assert.equal(updatedFreshInv?.status, 'PAID')

  // iv. Reject payment when supplier does not match invoice supplier
  const wrongSupplier = await prisma.supplier.create({
    data: {
      id: `sup_wrong_${SUFFIX}`,
      companyId: TEST_COMP,
      name: 'Wrong Bullion Supplier',
      phone: '+91 99999 88888',
      supplierType: 'BULLION_DEALER',
    },
  })
  await assert.rejects(
    async () => {
      await purchasesRepository.createSupplierPayment(
        {
          companyId: TEST_COMP,
          branchId: TEST_BRANCH_1,
          supplierId: wrongSupplier.id,
          purchaseInvoiceId: freshInv.id,
          paymentMode: 'BANK_TRANSFER',
          amount: 5000,
        },
        TEST_USER
      )
    },
    (err: any) => err instanceof BadRequestError && /Payment supplier must match the Purchase Invoice supplier/.test(err.message)
  )
})

test('5. Purchase Return auto-resolution, stock decrement, GST reversal, over-return guard, DRAFT->approve, credit ledger & audit logs', async () => {
  // 5a. Partial return from GRN-linked inv1 WITHOUT passing inventoryItemId or grnItemId explicitly
  const partialReturn = await purchasesRepository.createPurchaseReturn(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_1,
      supplierId: TEST_SUPPLIER,
      purchaseInvoiceId: inv1Id,
      status: 'COMPLETED',
      reason: 'Assay carat shortage on 1 piece',
      items: [
        {
          invoiceItemId: inv1Item1Id,
          productId: productNecklaceId,
          quantity: 1,
          grossWeight: 25,
          netWeight: 24,
          fineWeight: 21.984,
          unitCost: 180000,
          taxRate: 3,
          reason: 'Assay carat shortage',
        },
      ],
    },
    TEST_USER
  )

  assert.equal(partialReturn.status, 'COMPLETED')
  assert.equal(Number(partialReturn.subtotalAmount), 180000)
  assert.equal(Number(partialReturn.totalTaxAmount), 5400)
  assert.equal(Number(partialReturn.totalAmount), 185400)

  // Verify warehouse1 StockBalance decremented cleanly from 5 -> 4
  const wh1BalAfterReturn = await prisma.stockBalance.findFirst({
    where: { companyId: TEST_COMP, warehouseId: warehouse1Id, productId: productNecklaceId },
  })
  assert.equal(Number(wh1BalAfterReturn?.quantityOnHand), 4)

  // Over-settled return on already PAID invoice increases negative credit balance in SupplierLedger
  const ledgerAfterReturn1 = await purchasesRepository.findSupplierLedger(TEST_SUPPLIER, { companyId: TEST_COMP })
  const latestLedger = ledgerAfterReturn1[ledgerAfterReturn1.length - 1]
  assert.equal(latestLedger?.transactionType, 'PURCHASE_RETURN')
  assert.equal(Number(latestLedger?.balanceAmount), -235400) // -50,000 advance - 185,400 over-settled return

  // 5b. Over-return guard: trying to return 2 more pcs when only 1 unreturned remains on inv1
  await assert.rejects(
    async () => {
      await purchasesRepository.createPurchaseReturn(
        {
          companyId: TEST_COMP,
          branchId: TEST_BRANCH_1,
          supplierId: TEST_SUPPLIER,
          purchaseInvoiceId: inv1Id,
          reason: 'Exceeding remaining invoice qty',
          items: [
            {
              invoiceItemId: inv1Item1Id,
              productId: productNecklaceId,
              quantity: 2,
              grossWeight: 50,
              unitCost: 180000,
            },
          ],
        },
        TEST_USER
      )
    },
    (err: any) => err instanceof BadRequestError
  )

  // 5c. DRAFT return on directInv must NOT decrement warehouse2 stock until approvePurchaseReturn is called
  const draftRet = await purchasesRepository.createPurchaseReturn(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_2,
      supplierId: TEST_SUPPLIER,
      purchaseInvoiceId: directInvId,
      status: 'DRAFT',
      reason: 'Size defect awaiting QC approval',
      items: [
        {
          invoiceItemId: directInvItem1Id,
          productId: productBangleId,
          quantity: 1,
          grossWeight: 20,
          netWeight: 19.5,
          unitCost: 150000,
          taxRate: 3,
        },
      ],
    },
    TEST_USER
  )
  draftReturnId = draftRet.id
  assert.equal(draftRet.status, 'DRAFT')

  const wh2BalBeforeApprove = await prisma.stockBalance.findFirst({
    where: { companyId: TEST_COMP, warehouseId: warehouse2Id, productId: productBangleId },
  })
  assert.equal(Number(wh2BalBeforeApprove?.quantityOnHand), 4) // Unchanged while DRAFT

  // Approve & Post DRAFT return
  const approvedRet = await purchasesRepository.approvePurchaseReturn(draftReturnId, TEST_USER, { companyId: TEST_COMP })
  assert.equal(approvedRet.status, 'COMPLETED')

  const wh2BalAfterApprove = await prisma.stockBalance.findFirst({
    where: { companyId: TEST_COMP, warehouseId: warehouse2Id, productId: productBangleId },
  })
  assert.equal(Number(wh2BalAfterApprove?.quantityOnHand), 3) // Decremented 4 -> 3 upon approval

  // 5d. Verify PurchaseAuditLog captured all 5 procurement stages
  const logs = await purchasesRepository.findAuditLogs({ companyId: TEST_COMP })
  const entityTypes = new Set(logs.map(l => l.entityType))
  assert.ok(entityTypes.has('PURCHASE_ORDER'), 'Expected PURCHASE_ORDER audit log')
  assert.ok(entityTypes.has('GOODS_RECEIPT'), 'Expected GOODS_RECEIPT audit log')
  assert.ok(entityTypes.has('PURCHASE_INVOICE'), 'Expected PURCHASE_INVOICE audit log')
  assert.ok(entityTypes.has('SUPPLIER_PAYMENT'), 'Expected SUPPLIER_PAYMENT audit log')
  assert.ok(entityTypes.has('PURCHASE_RETURN'), 'Expected PURCHASE_RETURN audit log')

  // 5e. Rejection of invalid/mock ID 'pret-2' and resolution via returnNumber
  await assert.rejects(
    async () => {
      await purchasesRepository.postPurchaseReturn('pret-2', TEST_USER, {}, { companyId: TEST_COMP })
    },
    (err: any) => err instanceof NotFoundError && /Purchase return 'pret-2' was not found/.test(err.message)
  )

  const foundReturn = await purchasesRepository.findReturnById(approvedRet.returnNumber, { companyId: TEST_COMP })
  assert.equal(foundReturn?.id, approvedRet.id, 'findReturnById must resolve return by returnNumber sequence')
})
