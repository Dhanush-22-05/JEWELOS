import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma'
import { purchasesRepository } from './purchases.repository'
import { inventoryRepository } from '../inventory/inventory.repository'
import { salesRepository } from '../sales/sales.repository'
import { ManufacturingRepository } from '../manufacturing/manufacturing.repository'
import { BadRequestError } from '../common/errors/app-error'

const manufacturingRepository = new ManufacturingRepository()

const TEST_COMP = `comp_p2i_${Date.now()}`
const TEST_BRANCH_1 = `br_p2i_1_${Date.now()}`
const TEST_BRANCH_2 = `br_p2i_2_${Date.now()}`
const TEST_USER = `usr_p2i_${Date.now()}`
const TEST_SUPPLIER = `sup_p2i_${Date.now()}`
const TEST_CUSTOMER = `cust_p2i_${Date.now()}`

let warehouse1Id: string
let warehouse2Id: string
let testProductId: string
let testRawGoldProductId: string

before(async () => {
  // 1. Create test company and branches
  await prisma.company.create({
    data: {
      id: TEST_COMP,
      name: 'JewelOS Purchase-to-Inventory Test Co',
    },
  })

  await prisma.branch.createMany({
    data: [
      { id: TEST_BRANCH_1, companyId: TEST_COMP, name: 'Main Flagship Showroom' },
      { id: TEST_BRANCH_2, companyId: TEST_COMP, name: 'Sub Branch Workshop' },
    ],
  })

  // 2. Create warehouses
  const wh1 = await prisma.warehouse.create({
    data: {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_1,
      name: 'Main Showroom Vault',
    },
  })
  warehouse1Id = wh1.id

  const wh2 = await prisma.warehouse.create({
    data: {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_2,
      name: 'Workshop Bullion Safe',
    },
  })
  warehouse2Id = wh2.id

  // 3. Create products (Finished jewellery + Raw Gold)
  const p1 = await prisma.product.create({
    data: {
      sku: `PROD-RING-${Date.now().toString(36).toUpperCase()}`,
      name: '22K Handcrafted Gold Ring',
      productType: 'JEWELLERY',
      metalType: 'GOLD',
      purity: '22K',
      costPrice: 50000,
      sellingPrice: 62500,
    },
  })
  testProductId = p1.id

  const pRaw = await prisma.product.create({
    data: {
      sku: `RAW-GOLD-24K-${Date.now().toString(36).toUpperCase()}`,
      name: '24K Raw Gold Bullion Grain',
      productType: 'RAW_MATERIAL',
      metalType: 'GOLD',
      purity: '24K',
      costPrice: 7200,
      sellingPrice: 7500,
    },
  })
  testRawGoldProductId = pRaw.id

  // 4. Create supplier and customer
  await prisma.supplier.create({
    data: {
      id: TEST_SUPPLIER,
      companyId: TEST_COMP,
      name: 'National Bullion & Gems Corp',
      phone: '+91 98200 99887',
      supplierType: 'BULLION_DEALER',
      gstin: '27AABCN7766M1Z2',
      city: 'Mumbai',
    },
  })

  await prisma.customer.create({
    data: {
      id: TEST_CUSTOMER,
      firstName: 'Vikram',
      lastName: 'Aditya',
      mobile: `+9198${Date.now().toString().slice(-8)}`,
    },
  })
})

after(async () => {
  try {
    await prisma.tagCounter.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.inventoryItemCodeReservation.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.inventoryItemCodeCounter.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.stoneGemLedgerReference.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.inventoryLedger.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.stockBalance.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.tag.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.inventoryItem.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.purchaseReturnItem.deleteMany({ where: { purchaseReturn: { companyId: TEST_COMP } } })
    await prisma.purchaseReturn.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.purchaseInvoiceItem.deleteMany({ where: { purchaseInvoice: { companyId: TEST_COMP } } })
    await prisma.purchaseInvoice.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.goodsReceiptItem.deleteMany({ where: { goodsReceipt: { companyId: TEST_COMP } } })
    await prisma.goodsReceipt.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.purchaseOrderItem.deleteMany({ where: { purchaseOrder: { companyId: TEST_COMP } } })
    await prisma.purchaseOrder.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.supplierLedger.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.supplier.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.salesInvoiceItem.deleteMany({ where: { salesInvoice: { companyId: TEST_COMP } } })
    await prisma.salesInvoice.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.customerLedger.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.customer.deleteMany({ where: { id: TEST_CUSTOMER } })
    await prisma.metalReceipt.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.diamondReceipt.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.warehouse.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.branch.deleteMany({ where: { companyId: TEST_COMP } })
    const pids = [testProductId, testRawGoldProductId].filter((id): id is string => Boolean(id))
    if (pids.length > 0) {
      await prisma.product.deleteMany({ where: { id: { in: pids } } })
    }
    await prisma.productCategory.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.journalLine.deleteMany({ where: { journalEntry: { companyId: TEST_COMP } } })
    await prisma.journalEntry.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.accountMapping.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.account.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.company.deleteMany({ where: { id: TEST_COMP } })
  } catch (err) {
    console.warn('Cleanup non-fatal error:', err)
  }
})

test('1. Purchase Order creation does NOT increase inventory or stock balances', async () => {
  const po = await purchasesRepository.createOrder(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_1,
      supplierId: TEST_SUPPLIER,
      items: [
        {
          productId: testProductId,
          description: '22K Handcrafted Gold Ring (Ordered)',
          quantity: 10,
          grossWeight: 50.0,
          netWeight: 50.0,
          purity: '22K',
          unitRate: 50000,
        },
      ],
    },
    TEST_USER
  )

  assert.ok(po.id)
  assert.equal(po.status, 'PENDING_APPROVAL')

  // Stock Balance should be 0 (no inventory increased)
  const balance = await prisma.stockBalance.findFirst({
    where: { companyId: TEST_COMP, productId: testProductId, warehouseId: warehouse1Id },
  })
  assert.equal(balance, null, 'No stock balance created on PO draft')

  // Inventory items should not exist for this PO
  const items = await prisma.inventoryItem.findMany({
    where: { companyId: TEST_COMP, productId: testProductId },
  })
  assert.equal(items.length, 0, 'No inventory items created on PO')

  // Approve PO
  const approved = await purchasesRepository.approveOrder(po.id, { approved: true, approvedByUserId: TEST_USER })
  assert.equal(approved.status, 'APPROVED')
})

test('2. Partial GRN receipt calculates fine gold, updates PO to PARTIALLY_RECEIVED, and creates available stock', async () => {
  // Create approved PO for 10 pieces
  const po = await purchasesRepository.createOrder(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_1,
      supplierId: TEST_SUPPLIER,
      items: [
        {
          productId: testProductId,
          description: '22K Handcrafted Gold Ring',
          quantity: 10,
          grossWeight: 50.0,
          netWeight: 50.0,
          purity: '22K',
          unitRate: 50000,
        },
      ],
    },
    TEST_USER
  )
  await purchasesRepository.approveOrder(po.id, { approved: true, approvedByUserId: TEST_USER })
  const poItem = po.items[0]!

  // First partial receipt: Receive 4 pieces out of 10
  const chalan1 = `CHALAN-${Date.now().toString(36).toUpperCase()}-1`
  const { grn, items: grnItems } = await purchasesRepository.createGoodsReceipt(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_1,
      warehouseId: warehouse1Id,
      supplierId: TEST_SUPPLIER,
      purchaseOrderId: po.id,
      chalanNumber: chalan1,
      items: [
        {
          poItemId: poItem.id,
          productId: testProductId,
          name: '22K Handcrafted Gold Ring (Batch 1)',
          itemType: 'JEWELLERY',
          purity: '22K',
          receivedQuantity: 4,
          receivedGrossWeight: 20.0,
          receivedNetWeight: 20.0,
          // receivedFineWeight omitted: should auto-calculate: 20.0 * 0.916 = 18.32
          unitCost: 50000,
        },
      ],
    },
    TEST_USER
  )

  assert.equal(grn.status, 'POSTED')
  assert.equal(grnItems.length, 1)

  // Verify fine gold calculation
  const receivedItem = grnItems[0]!
  assert.equal(Number(receivedItem.receivedFineWeight), 18.32, 'Fine gold calculated: net 20g * 0.916 = 18.32g')

  // Verify Stock Balance incremented by 4
  const balance = await prisma.stockBalance.findFirst({
    where: { companyId: TEST_COMP, productId: testProductId, warehouseId: warehouse1Id },
  })
  assert.ok(balance)
  assert.equal(Number(balance.quantityOnHand), 4)
  assert.equal(Number(balance.quantityAvailable), 4)
  assert.equal(Number(balance.totalGrossWeight), 20.0)
  assert.equal(Number(balance.totalFineWeight), 18.32)

  // Verify Immutable InventoryLedger entry
  const ledgerMovements = await prisma.inventoryLedger.findMany({
    where: { companyId: TEST_COMP, referenceType: 'GOODS_RECEIPT', referenceId: grn.id },
  })
  assert.equal(ledgerMovements.length, 1)
  assert.equal(ledgerMovements[0]!.movementType, 'PURCHASE_RECEIPT')
  assert.equal(Number(ledgerMovements[0]!.quantity), 4)

  // Verify PO status is PARTIALLY_RECEIVED
  const updatedPo = await prisma.purchaseOrder.findUnique({
    where: { id: po.id },
    include: { items: true },
  })
  assert.equal(updatedPo?.status, 'PARTIALLY_RECEIVED')
  assert.equal(updatedPo?.items[0]?.status, 'PARTIAL')
  assert.equal(Number(updatedPo?.items[0]?.receivedQuantity), 4)

  // Second receipt: Receive remaining 6 pieces
  const chalan2 = `CHALAN-${Date.now().toString(36).toUpperCase()}-2`
  await purchasesRepository.createGoodsReceipt(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_1,
      warehouseId: warehouse1Id,
      supplierId: TEST_SUPPLIER,
      purchaseOrderId: po.id,
      chalanNumber: chalan2,
      items: [
        {
          poItemId: poItem.id,
          productId: testProductId,
          name: '22K Handcrafted Gold Ring (Batch 2)',
          itemType: 'JEWELLERY',
          purity: '22K',
          receivedQuantity: 6,
          receivedGrossWeight: 30.0,
          receivedNetWeight: 30.0,
          unitCost: 50000,
        },
      ],
    },
    TEST_USER
  )

  // Verify PO status transitioned to RECEIVED on 100% completion
  const fullyReceivedPo = await prisma.purchaseOrder.findUnique({
    where: { id: po.id },
    include: { items: true },
  })
  assert.equal(fullyReceivedPo?.status, 'RECEIVED')
  assert.equal(fullyReceivedPo?.items[0]?.status, 'RECEIVED')
  assert.equal(Number(fullyReceivedPo?.items[0]?.receivedQuantity), 10)

  // Balance now has 10 pieces
  const balanceAfter = await prisma.stockBalance.findFirst({
    where: { companyId: TEST_COMP, productId: testProductId, warehouseId: warehouse1Id },
  })
  assert.equal(Number(balanceAfter?.quantityOnHand), 10)
  assert.equal(Number(balanceAfter?.quantityAvailable), 10)
  assert.equal(Number(balanceAfter?.totalGrossWeight), 50.0)
})

test('3. Duplicate GRN posting with identical chalanNumber throws BadRequestError', async () => {
  const chalan = `CHALAN-UNIQUE-${Date.now().toString(36).toUpperCase()}`

  await purchasesRepository.createGoodsReceipt(
    {
      companyId: TEST_COMP,
      warehouseId: warehouse1Id,
      supplierId: TEST_SUPPLIER,
      chalanNumber: chalan,
      items: [
        {
          name: '24K Gold Bar',
          receivedQuantity: 1,
          receivedGrossWeight: 10.0,
          unitCost: 72000,
        },
      ],
    },
    TEST_USER
  )

  // Attempting to post again with the exact same chalan should be rejected
  await assert.rejects(
    async () => {
      await purchasesRepository.createGoodsReceipt(
        {
          companyId: TEST_COMP,
          warehouseId: warehouse1Id,
          supplierId: TEST_SUPPLIER,
          chalanNumber: chalan,
          items: [
            {
              name: 'Duplicate 24K Gold Bar',
              receivedQuantity: 1,
              receivedGrossWeight: 10.0,
              unitCost: 72000,
            },
          ],
        },
        TEST_USER
      )
    },
    (err: any) => {
      assert.ok(err instanceof BadRequestError)
      assert.match(err.message, /Duplicate GRN/i)
      return true
    }
  )
})

test('4. Quality inspection: Rejected goods do not increase available stock', async () => {
  const chalan = `CHALAN-QC-${Date.now().toString(36).toUpperCase()}`

  const { items: grnItems } = await purchasesRepository.createGoodsReceipt(
    {
      companyId: TEST_COMP,
      warehouseId: warehouse1Id,
      supplierId: TEST_SUPPLIER,
      chalanNumber: chalan,
      items: [
        {
          productId: testProductId,
          name: '22K Gold Rings with Inspection',
          receivedQuantity: 5,
          receivedGrossWeight: 25.0,
          receivedNetWeight: 25.0,
          purity: '22K',
          unitCost: 50000,
          rejectionQuantity: 2, // 2 rejected for porosity defects, only 3 accepted
          rejectionReason: 'Porosity and casting defects',
        },
      ],
    },
    TEST_USER
  )

  const grnItem = grnItems[0]!
  assert.equal(grnItem.status, 'PARTIALLY_ACCEPTED')

  // Check inventory items created:
  // 1 accepted item with qty 3 (IN_STOCK)
  const acceptedInvItem = await prisma.inventoryItem.findFirst({
    where: { companyId: TEST_COMP, productId: testProductId, status: 'IN_STOCK', quantity: 3 },
  })
  assert.ok(acceptedInvItem, 'Accepted item is in stock with quantity 3')
  assert.equal(Number(acceptedInvItem.grossWeight), 15.0)

  // 1 rejected item with qty 2 (REJECTED)
  const rejectedInvItem = await prisma.inventoryItem.findFirst({
    where: { companyId: TEST_COMP, productId: testProductId, status: 'REJECTED', quantity: 2 },
  })
  assert.ok(rejectedInvItem, 'Rejected item is marked REJECTED')
  assert.equal(Number(rejectedInvItem.grossWeight), 10.0)
})

test('5. Purchase Invoice linked to GRN creates supplier payable without duplicate inventory', async () => {
  // First, post a GRN for 2 pieces
  const chalan = `CHALAN-INV-${Date.now().toString(36).toUpperCase()}`
  const { grn } = await purchasesRepository.createGoodsReceipt(
    {
      companyId: TEST_COMP,
      warehouseId: warehouse1Id,
      supplierId: TEST_SUPPLIER,
      chalanNumber: chalan,
      items: [
        {
          productId: testProductId,
          name: '22K Gold Bangle',
          receivedQuantity: 2,
          receivedGrossWeight: 20.0,
          receivedNetWeight: 20.0,
          purity: '22K',
          unitCost: 60000,
        },
      ],
    },
    TEST_USER
  )

  const invItemsBefore = await prisma.inventoryItem.count({ where: { companyId: TEST_COMP } })

  // Now create Purchase Invoice referencing the GRN
  const invoice = await purchasesRepository.createPurchaseInvoice({
    companyId: TEST_COMP,
    supplierId: TEST_SUPPLIER,
    goodsReceiptId: grn.id,
    supplierInvoiceNo: `SUP-INV-${Date.now().toString(36).toUpperCase()}`,
    items: [
      {
        productId: testProductId,
        description: '22K Gold Bangle (Billed)',
        quantity: 2,
        grossWeight: 20.0,
        netWeight: 20.0,
        unitPrice: 60000,
        taxRate: 3.0,
      },
    ],
  })

  assert.ok(invoice.id)
  assert.equal(invoice.goodsReceiptId, grn.id)

  // Verify NO duplicate inventory items were created
  const invItemsAfter = await prisma.inventoryItem.count({ where: { companyId: TEST_COMP } })
  assert.equal(invItemsAfter, invItemsBefore, 'Inventory item count unchanged — no duplication from GRN-linked invoice')

  // Verify Supplier Ledger credit entry was recorded
  const ledger = await prisma.supplierLedger.findFirst({
    where: { companyId: TEST_COMP, referenceType: 'PURCHASE_INVOICE', referenceId: invoice.id },
  })
  assert.ok(ledger)
  assert.equal(Number(ledger.creditAmount), 123600, 'Subtotal ₹1,20,000 + 3% GST = ₹1,23,600')
})

test('6. Direct Purchase Invoice (no GRN) records stock intake, fine gold, and updates Supplier Ledger', async () => {
  const invoice = await purchasesRepository.createPurchaseInvoice({
    companyId: TEST_COMP,
    branchId: TEST_BRANCH_1,
    warehouseId: warehouse1Id,
    supplierId: TEST_SUPPLIER,
    supplierInvoiceNo: `SUP-DIR-${Date.now().toString(36).toUpperCase()}`,
    items: [
      {
        productId: testProductId,
        description: '22K Direct Intake Necklace',
        quantity: 3,
        grossWeight: 30.0,
        netWeight: 30.0,
        purity: '22K',
        unitPrice: 70000,
        taxRate: 3.0,
      },
    ],
  })

  assert.ok(invoice.id)
  assert.equal(invoice.goodsReceiptId, null)

  // Inventory item must be created in IN_STOCK
  const invItem = await prisma.inventoryItem.findFirst({
    where: {
      companyId: TEST_COMP,
      name: '22K Direct Intake Necklace',
      status: 'IN_STOCK',
    },
  })
  assert.ok(invItem, 'Inventory item created for direct purchase invoice')
  assert.equal(Number(invItem.quantity), 3)
  assert.equal(Number(invItem.grossWeight), 30.0)
  assert.equal(Number(invItem.fineWeight), 27.48, '30g * 0.916 = 27.48g fine gold')

  // InventoryLedger movement created
  const ledgerMov = await prisma.inventoryLedger.findFirst({
    where: { companyId: TEST_COMP, referenceType: 'PURCHASE_INVOICE', referenceId: invoice.id },
  })
  assert.ok(ledgerMov)
  assert.equal(ledgerMov.movementType, 'PURCHASE_RECEIPT')
  assert.equal(Number(ledgerMov.quantity), 3)
})

test('7. Purchase Return decrements available stock, marks item RETURNED, and debits Supplier Ledger', async () => {
  // Take in 1 piece
  const { grn } = await purchasesRepository.createGoodsReceipt(
    {
      companyId: TEST_COMP,
      warehouseId: warehouse1Id,
      supplierId: TEST_SUPPLIER,
      items: [
        {
          productId: testProductId,
          name: 'Defective Gold Chain to Return',
          receivedQuantity: 1,
          receivedGrossWeight: 10.0,
          receivedNetWeight: 10.0,
          purity: '22K',
          unitCost: 50000,
        },
      ],
    },
    TEST_USER
  )

  const invItem = await prisma.inventoryItem.findFirst({
    where: { companyId: TEST_COMP, name: 'Defective Gold Chain to Return', status: 'IN_STOCK' },
  })
  assert.ok(invItem)

  // Create Purchase Return
  const pReturn = await purchasesRepository.createPurchaseReturn(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_1,
      supplierId: TEST_SUPPLIER,
      goodsReceiptId: grn.id,
      reason: 'Manufacturing solder flaw',
      items: [
        {
          inventoryItemId: invItem.id,
          productId: testProductId,
          quantity: 1,
          grossWeight: 10.0,
          netWeight: 10.0,
          fineWeight: 9.16,
          unitCost: 50000,
          taxRate: 3.0,
        },
      ],
    },
    TEST_USER
  )

  assert.ok(pReturn.id)

  // Inventory item is now marked RETURNED
  const updatedInvItem = await prisma.inventoryItem.findUnique({ where: { id: invItem.id } })
  assert.equal(updatedInvItem?.status, 'RETURNED')
  assert.equal(Number(updatedInvItem?.quantity), 0)

  // InventoryLedger recorded PURCHASE_RETURN
  const ledgerMov = await prisma.inventoryLedger.findFirst({
    where: { companyId: TEST_COMP, referenceType: 'PURCHASE_RETURN', referenceId: pReturn.id },
  })
  assert.ok(ledgerMov)
  assert.equal(ledgerMov.movementType, 'PURCHASE_RETURN')

  // Supplier Ledger debited (reducing liability)
  const supLedger = await prisma.supplierLedger.findFirst({
    where: { companyId: TEST_COMP, referenceType: 'PURCHASE_RETURN', referenceId: pReturn.id },
  })
  assert.ok(supLedger)
  assert.equal(Number(supLedger.debitAmount), 51500, '50000 + 3% GST = 51500 debit')
})

test('8. Purchase Return throws BadRequestError if item is not IN_STOCK or insufficient quantity', async () => {
  // Create an item with SOLD status
  const invItem = await prisma.inventoryItem.create({
    data: {
      sku: `SOLD-ITEM-${Date.now().toString(36).toUpperCase()}`,
      itemCode: `IC-SOLD-${Date.now()}`,
      name: 'Already Sold Item',
      companyId: TEST_COMP,
      warehouseId: warehouse1Id,
      quantity: 0,
      status: 'SOLD',
    },
  })

  // Create a real GRN to reference
  const { grn } = await purchasesRepository.createGoodsReceipt(
    {
      companyId: TEST_COMP,
      warehouseId: warehouse1Id,
      supplierId: TEST_SUPPLIER,
      items: [
        {
          name: 'Reference Item for Return Check',
          receivedQuantity: 1,
          receivedGrossWeight: 5.0,
          unitCost: 20000,
        },
      ],
    },
    TEST_USER
  )

  await assert.rejects(
    async () => {
      await purchasesRepository.createPurchaseReturn(
        {
          companyId: TEST_COMP,
          supplierId: TEST_SUPPLIER,
          goodsReceiptId: grn.id,
          reason: 'Cannot return sold item',
          items: [
            {
              inventoryItemId: invItem.id,
              quantity: 1,
              unitCost: 50000,
            },
          ],
        },
        TEST_USER
      )
    },
    (err: any) => {
      assert.ok(err instanceof BadRequestError)
      assert.match(err.message, /not available for return/i)
      return true
    }
  )
})

test('9. Sales Invoice decrements available stock, marks item SOLD, and writes SALE ledger movement', async () => {
  // Create item in stock
  const invItem = await prisma.inventoryItem.create({
    data: {
      sku: `SALE-ITEM-${Date.now().toString(36).toUpperCase()}`,
      itemCode: `IC-SALE-${Date.now()}`,
      name: 'Showroom Retail Necklace',
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_1,
      warehouseId: warehouse1Id,
      productId: testProductId,
      quantity: 1,
      grossWeight: 15.0,
      netWeight: 15.0,
      fineWeight: 13.74,
      costPrice: 60000,
      sellingPrice: 75000,
      status: 'IN_STOCK',
    },
  })

  // Finalize Sales Invoice
  const salesInvoice = await salesRepository.createSalesInvoice(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH_1,
      customerId: TEST_CUSTOMER,
      warehouseId: warehouse1Id,
      items: [
        {
          inventoryItemId: invItem.id,
          productId: testProductId,
          name: 'Showroom Retail Necklace',
          quantity: 1,
          grossWeight: 15.0,
          netWeight: 15.0,
          fineWeight: 13.74,
          unitRate: 5000,
          metalRate: 5000,
        },
      ],
    },
    TEST_USER
  )

  assert.ok(salesInvoice.id)

  // Verify item is now SOLD
  const soldItem = await prisma.inventoryItem.findUnique({ where: { id: invItem.id } })
  assert.equal(soldItem?.status, 'SOLD')
  assert.equal(Number(soldItem?.quantity), 0)

  // Verify InventoryLedger has SALE movement
  const saleMov = await prisma.inventoryLedger.findFirst({
    where: { companyId: TEST_COMP, referenceType: 'SALES_INVOICE', referenceId: salesInvoice.id },
  })
  assert.ok(saleMov)
  assert.equal(saleMov.movementType, 'SALE')
})

test('10. Centralized Stock Ledger finds movements by standard type and aliases', async () => {
  // Test query for PURCHASE_RECEIPT returns both PURCHASE_RECEIPT and legacy RECEIPT
  const purchaseMovements = await inventoryRepository.findLedgerMovements(
    { companyId: TEST_COMP },
    { movementType: 'PURCHASE_RECEIPT' }
  )
  assert.ok(purchaseMovements.records.length > 0)
  assert.ok(purchaseMovements.records.every(r => ['PURCHASE_RECEIPT', 'RECEIPT'].includes(r.movementType)))

  // Test query for SALES returns SALE
  const salesMovements = await inventoryRepository.findLedgerMovements(
    { companyId: TEST_COMP },
    { movementType: 'SALES' }
  )
  assert.ok(salesMovements.records.length > 0)
  assert.ok(salesMovements.records.every(r => ['SALES', 'SALE'].includes(r.movementType)))

  // Test query for PURCHASE_RETURN returns returns
  const returnMovements = await inventoryRepository.findLedgerMovements(
    { companyId: TEST_COMP },
    { movementType: 'PURCHASE_RETURN' }
  )
  assert.ok(returnMovements.records.length > 0)
  assert.ok(returnMovements.records.every(r => r.movementType === 'PURCHASE_RETURN'))
})
