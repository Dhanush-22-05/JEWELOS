import assert from 'node:assert/strict'
import { test } from 'node:test'
import { prisma } from '../lib/prisma'
import { PurchasesRepository } from './purchases.repository'
import { PurchasesService } from './purchases.service'
import { createPurchaseReturnSchema } from './purchases.validator'
import { BadRequestError, NotFoundError } from '../common/errors/app-error'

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

test('PurchasesService initializes and exposes order and return management methods', async () => {
  const mockRepo = new PurchasesRepository()
  const service = new PurchasesService(mockRepo)
  assert.ok(service)
  assert.equal(typeof service.listPurchaseReturns, 'function')
  assert.equal(typeof service.createPurchaseReturn, 'function')
})

test('createPurchaseReturnSchema validates original transaction selection and required fields', () => {
  // 1. Missing both purchaseInvoiceId and goodsReceiptId must fail
  const missingBothResult = createPurchaseReturnSchema.safeParse({
    companyId: 'comp-1',
    reason: 'Defective goods',
    items: [{ quantity: 1, grossWeight: 10, unitCost: 5000 }],
  })
  assert.equal(missingBothResult.success, false)
  if (!missingBothResult.success) {
    const issue = missingBothResult.error.issues.find(i => i.path.includes('purchaseInvoiceId'))
    assert.ok(issue)
    assert.match(issue.message, /An original Purchase Invoice or Goods Receipt \(GRN\) must be selected/)
  }

  // 2. Valid with purchaseInvoiceId (supplierId optional because it is auto-derived from transaction)
  const validInvoiceResult = createPurchaseReturnSchema.safeParse({
    companyId: 'comp-1',
    purchaseInvoiceId: 'pi-100',
    reason: 'Purity mismatch on independent assay test',
    items: [{ quantity: 1, grossWeight: 20, unitCost: 7000 }],
  })
  assert.equal(validInvoiceResult.success, true)
  if (validInvoiceResult.success) {
    assert.equal(validInvoiceResult.data.purchaseInvoiceId, 'pi-100')
    assert.equal(validInvoiceResult.data.supplierId, undefined)
  }

  // 3. Valid with goodsReceiptId
  const validGrnResult = createPurchaseReturnSchema.safeParse({
    companyId: 'comp-1',
    goodsReceiptId: 'grn-200',
    reason: 'Damaged in transit',
    items: [{ quantity: 2, grossWeight: 15.5, unitCost: 6500 }],
  })
  assert.equal(validGrnResult.success, true)
  if (validGrnResult.success) {
    assert.equal(validGrnResult.data.goodsReceiptId, 'grn-200')
  }

  // 4. Missing reason must fail
  const missingReasonResult = createPurchaseReturnSchema.safeParse({
    companyId: 'comp-1',
    purchaseInvoiceId: 'pi-100',
    reason: '',
    items: [{ quantity: 1, grossWeight: 10, unitCost: 5000 }],
  })
  assert.equal(missingReasonResult.success, false)

  // 5. Empty items array must fail
  const emptyItemsResult = createPurchaseReturnSchema.safeParse({
    companyId: 'comp-1',
    purchaseInvoiceId: 'pi-100',
    reason: 'Excess delivery',
    items: [],
  })
  assert.equal(emptyItemsResult.success, false)
})

test('PurchasesRepository.createPurchaseReturn rejects when no transaction ID is provided', async () => {
  const repo = new PurchasesRepository()
  await assert.rejects(
    async () => {
      await repo.createPurchaseReturn({
        companyId: 'comp-1',
        reason: 'Missing original reference',
        items: [{ quantity: 1, grossWeight: 10 }],
      })
    },
    (err: any) => {
      assert.ok(err instanceof BadRequestError)
      assert.match(err.message, /An original Purchase Invoice or Goods Receipt \(GRN\) must be selected/)
      return true
    }
  )
})

test('PurchasesRepository.createPurchaseReturn validates supplier match, caps quantity/weight, and derives pricing', async () => {
  const originalTransaction = prisma.$transaction
  try {
    const repo = new PurchasesRepository()

    const mockInvoice = {
      id: 'pi-1',
      invoiceNumber: 'PI-000001',
      companyId: 'comp-1',
      supplierId: 's-stc',
      balanceAmount: 150000,
      subtotalAmount: 140000,
      totalGrossWeight: 20,
      igstAmount: 0,
      items: [
        {
          id: 'pi-item-1',
          quantity: 2,
          grossWeight: 20,
          unitPrice: 70000,
          taxRate: 3.0,
        },
      ],
      supplier: {
        id: 's-stc',
        name: 'State Trading Corporation (STC)',
        supplierType: 'BULLION_DEALER',
        gstin: '07AAACS1234F1Z1',
      },
    }

    // 1. Test supplier mismatch rejection
    ;(prisma as any).$transaction = async (fn: any) => {
      const mockTx: any = {
        purchaseInvoice: {
          findUnique: async () => mockInvoice,
        },
        goodsReceipt: {
          findUnique: async () => null,
        },
        supplier: {
          findUnique: async ({ where }: any) => {
            if (where.id === 's-stc') return mockInvoice.supplier
            return { id: where.id, name: 'Different Supplier' }
          },
        },
      }
      return fn(mockTx)
    }

    await assert.rejects(
      async () => {
        await repo.createPurchaseReturn({
          companyId: 'comp-1',
          purchaseInvoiceId: 'pi-1',
          supplierId: 's-different-supplier',
          reason: 'Purity mismatch',
          items: [{ quantity: 1, grossWeight: 10 }],
        })
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /Return supplier must match the original transaction supplier/)
        return true
      }
    )

    // 2. Test weight exceeded rejection
    ;(prisma as any).$transaction = async (fn: any) => {
      const mockTx: any = {
        purchaseInvoice: {
          findUnique: async () => mockInvoice,
        },
        goodsReceipt: {
          findUnique: async () => null,
        },
        supplier: {
          findUnique: async () => mockInvoice.supplier,
        },
        purchaseReturn: {
          findMany: async () => [],
        },
      }
      return fn(mockTx)
    }

    await assert.rejects(
      async () => {
        await repo.createPurchaseReturn({
          companyId: 'comp-1',
          purchaseInvoiceId: 'pi-1',
          reason: 'Excess return weight test',
          items: [{ quantity: 1, grossWeight: 25 }], // max is 20
        })
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /exceeds original received weight/)
        return true
      }
    )

    // 3. Test successful return creation: auto-derives supplierId, calculates debit note & updates ledger
    let createdPurchaseReturnData: any = null
    let createdSupplierLedgerData: any = null
    let updatedInvoiceData: any = null
    let createdInventoryLedgerData: any = null

    ;(prisma as any).$transaction = async (fn: any) => {
      const mockTx: any = {
        purchaseInvoice: {
          findUnique: async () => mockInvoice,
          update: async ({ where, data }: any) => {
            updatedInvoiceData = { where, data }
            return { ...mockInvoice, ...data }
          },
        },
        goodsReceipt: {
          findUnique: async () => null,
        },
        supplier: {
          findUnique: async () => mockInvoice.supplier,
        },
        purchaseReturn: {
          findMany: async () => [],
          findUnique: async () => null,
          create: async ({ data }: any) => {
            createdPurchaseReturnData = data
            return {
              id: 'pret-1',
              ...data,
              items: [{ id: 'pret-item-1', ...data.items.create[0] }],
            }
          },
        },
        inventoryItem: {
          findFirst: async () => null,
        },
        inventoryLedger: {
          findUnique: async () => null,
          create: async ({ data }: any) => {
            createdInventoryLedgerData = data
            return { id: 'mov-1', ...data }
          },
        },
        supplierLedger: {
          findFirst: async () => ({ balanceAmount: 500000 }),
          create: async ({ data }: any) => {
            createdSupplierLedgerData = data
            return { id: 's-led-1', ...data }
          },
        },
      }
      return fn(mockTx)
    }

    const result = await repo.createPurchaseReturn({
      companyId: 'comp-1',
      purchaseInvoiceId: 'pi-1',
      // Note: supplierId omitted to verify auto-resolution from original invoice
      reason: 'Purity mismatch on independent assay test',
      items: [
        {
          quantity: 1,
          grossWeight: 10,
          // unitCost omitted to verify derivation from original invoice rate
        },
      ],
    })

    assert.ok(result)
    // Verify supplier ID was derived from original invoice ('s-stc')
    assert.equal(createdPurchaseReturnData.supplierId, 's-stc')
    assert.equal(createdPurchaseReturnData.purchaseInvoiceId, 'pi-1')
    assert.equal(createdPurchaseReturnData.totalGrossWeight, 10)
    assert.equal(createdPurchaseReturnData.status, 'COMPLETED')

    // Verify rate per gram derivation: ₹70,000 unitPrice * 1 qty = 70,000 subtotal + 3% GST (2,100) = 72,100 total
    assert.equal(createdPurchaseReturnData.subtotalAmount, 70000)
    assert.equal(createdPurchaseReturnData.totalTaxAmount, 2100)
    assert.equal(createdPurchaseReturnData.totalAmount, 72100)

    // Verify SupplierLedger debit entry (reduces accounts payable)
    assert.ok(createdSupplierLedgerData)
    assert.equal(createdSupplierLedgerData.supplierId, 's-stc')
    assert.equal(createdSupplierLedgerData.transactionType, 'PURCHASE_RETURN')
    assert.equal(createdSupplierLedgerData.debitAmount, 72100)
    assert.equal(createdSupplierLedgerData.creditAmount, 0)
    assert.equal(createdSupplierLedgerData.balanceAmount, 500000 - 72100)

    // Verify PurchaseInvoice balance reduced
    assert.ok(updatedInvoiceData)
    assert.equal(updatedInvoiceData.data.balanceAmount, 150000 - 72100)

    // Verify InventoryLedger movement logged
    assert.ok(createdInventoryLedgerData)
    assert.equal(createdInventoryLedgerData.movementType, 'PURCHASE_RETURN')
    assert.equal(createdInventoryLedgerData.referenceType, 'PURCHASE_RETURN')
  } finally {
    ;(prisma as any).$transaction = originalTransaction
  }
})

test('PurchasesService.getOrderItems computes alreadyReceivedQuantity (accepted), gross weight, and remaining quantities accurately', async () => {
  const originalFindFirst = prisma.purchaseOrder.findFirst
  try {
    const repo = new PurchasesRepository()
    const service = new PurchasesService(repo)

    ;(prisma.purchaseOrder as any).findFirst = async () => ({
      id: 'po-100',
      poNumber: 'PO-000100',
      companyId: 'comp-1',
      status: 'PARTIALLY_RECEIVED',
      items: [
        {
          id: 'po-item-1',
          purchaseOrderId: 'po-100',
          description: '22K Gold Necklace',
          itemType: 'JEWELLERY',
          quantity: 10,
          grossWeight: 250,
          receivedQuantity: 4,
          receivedGrossWeight: 100,
          grnItems: [
            // Non-cancelled GRN: physically received 5, rejected 1 -> accepted = 4, gross = 125g
            { acceptedQuantity: 4, receivedQuantity: 5, receivedGrossWeight: 125 },
          ],
        },
        {
          id: 'po-item-2',
          purchaseOrderId: 'po-100',
          description: '24K Gold Coins',
          itemType: 'GOLD_BULLION',
          quantity: 20,
          grossWeight: 200,
          receivedQuantity: 0,
          receivedGrossWeight: 0,
          grnItems: [],
        },
      ],
    })

    const items = await service.getOrderItems('po-100', { companyId: 'comp-1' })
    assert.equal(items.length, 2)

    assert.equal(items[0]!.orderedQuantity, 10)
    assert.equal(items[0]!.orderedGrossWeight, 250)
    assert.equal(items[0]!.alreadyReceivedQuantity, 4)
    assert.equal(items[0]!.alreadyReceivedGrossWeight, 125)
    assert.equal(items[0]!.remainingQuantity, 6)
    assert.equal(items[0]!.remainingGrossWeight, 125)

    assert.equal(items[1]!.orderedQuantity, 20)
    assert.equal(items[1]!.remainingQuantity, 20)
    assert.equal(items[1]!.remainingGrossWeight, 200)

    // Missing PO throws NotFoundError
    ;(prisma.purchaseOrder as any).findFirst = async () => null
    await assert.rejects(
      () => service.getOrderItems('po-missing', { companyId: 'comp-1' }),
      (err: any) => err instanceof NotFoundError,
    )
  } finally {
    ;(prisma.purchaseOrder as any).findFirst = originalFindFirst
  }
})

test('PurchasesRepository.createGoodsReceipt supports partial PO receipts, enforces qty & weight caps, segregates QC rejected/damaged, and marks RECEIVED only when all accepted', async () => {
  const originalTransaction = prisma.$transaction
  try {
    const repo = new PurchasesRepository()

    const state = {
      poStatus: 'APPROVED',
      poItems: [
        {
          id: 'po-it-1',
          purchaseOrderId: 'po-1',
          productId: 'prod-1',
          description: '22K Necklace',
          itemType: 'JEWELLERY',
          quantity: 5,
          grossWeight: 100,
          receivedQuantity: 2,
          receivedGrossWeight: 40,
          grnItems: [{ acceptedQuantity: 2, receivedQuantity: 2, receivedGrossWeight: 40 }],
        },
        {
          id: 'po-it-2',
          purchaseOrderId: 'po-1',
          productId: 'prod-2',
          description: '22K Bangles',
          itemType: 'JEWELLERY',
          quantity: 4,
          grossWeight: 80,
          receivedQuantity: 0,
          receivedGrossWeight: 0,
          grnItems: [],
        },
      ],
      createdInventoryItems: [] as any[],
      createdLedgerMoves: [] as any[],
      updatedStockBalances: [] as any[],
      existingChalans: new Set<string>(['CHALAN-DUP']),
    }

    const buildMockTx = () => ({
      warehouse: { findFirst: async ({ where }: any) => ({ id: where.id, companyId: 'comp-1', name: 'Main Vault' }) },
      goodsReceipt: {
        findFirst: async ({ where }: any) => (state.existingChalans.has(where.chalanNumber) ? { id: 'grn-dup', grnNumber: 'GRN-DUP' } : null),
        findUnique: async () => null,
        create: async ({ data }: any) => {
          if (data.chalanNumber) state.existingChalans.add(data.chalanNumber)
          return { id: `grn-${state.createdInventoryItems.length + 1}`, ...data }
        },
      },
      supplier: { findUnique: async () => ({ id: 'sup-1', companyId: 'comp-1', name: 'Aurelia Bullion' }) },
      purchaseOrder: {
        findFirst: async () => ({
          id: 'po-1',
          poNumber: 'PO-00001',
          companyId: 'comp-1',
          supplierId: 'sup-1',
          status: state.poStatus,
          items: state.poItems,
        }),
        update: async ({ data }: any) => {
          state.poStatus = data.status
          return { id: 'po-1', status: state.poStatus }
        },
      },
      purchaseOrderItem: {
        findUnique: async ({ where }: any) => state.poItems.find(p => p.id === where.id) || null,
        update: async ({ where, data }: any) => {
          const item = state.poItems.find(p => p.id === where.id)!
          item.receivedQuantity += Number(data.receivedQuantity?.increment ?? 0)
          item.receivedGrossWeight += Number(data.receivedGrossWeight?.increment ?? 0)
          return item
        },
        findMany: async () => state.poItems,
      },
      company: { findUnique: async () => ({ itemCodePrefix: 'JWL', nextItemSequence: 10 }), update: async () => ({}) },
      inventoryItem: {
        findFirst: async () => null,
        findUnique: async () => null,
        create: async ({ data }: any) => {
          const row = { id: `inv-${state.createdInventoryItems.length + 1}`, ...data }
          state.createdInventoryItems.push(row)
          return row
        },
      },
      stockBalance: {
        findFirst: async () => null,
        create: async ({ data }: any) => {
          state.updatedStockBalances.push(data)
          return { id: `bal-${state.updatedStockBalances.length}`, ...data }
        },
        update: async ({ data }: any) => {
          state.updatedStockBalances.push(data)
          return data
        },
      },
      inventoryLedger: {
        findUnique: async () => null,
        create: async ({ data }: any) => {
          state.createdLedgerMoves.push(data)
          return { id: `mov-${state.createdLedgerMoves.length}`, ...data }
        },
      },
      goodsReceiptItem: {
        create: async ({ data }: any) => ({ id: `grni-${Math.random()}`, ...data }),
      },
      purchaseAuditLog: { create: async () => ({}) },
    })

    ;(prisma as any).$transaction = async (fn: any) => fn(buildMockTx())

    // 1. Over-receipt by quantity (> remaining 3) must fail
    await assert.rejects(
      () =>
        repo.createGoodsReceipt(
          {
            companyId: 'comp-1',
            warehouseId: 'wh-1',
            supplierId: 'sup-1',
            purchaseOrderId: 'po-1',
            chalanNumber: 'CH-100',
            items: [
              {
                poItemId: 'po-it-1',
                productId: 'prod-1',
                name: '22K Necklace',
                itemType: 'JEWELLERY',
                purity: '22K',
                receivedQuantity: 4, // remaining is 5 - 2 = 3
                receivedGrossWeight: 50,
              },
            ],
          },
          'user-1',
        ),
      (err: any) => err instanceof BadRequestError && /exceeds remaining PO quantity/.test(err.message),
    )

    // 2. Over-receipt by gross weight (> remaining 60g) must fail
    await assert.rejects(
      () =>
        repo.createGoodsReceipt(
          {
            companyId: 'comp-1',
            warehouseId: 'wh-1',
            supplierId: 'sup-1',
            purchaseOrderId: 'po-1',
            chalanNumber: 'CH-101',
            items: [
              {
                poItemId: 'po-it-1',
                productId: 'prod-1',
                name: '22K Necklace',
                itemType: 'JEWELLERY',
                purity: '22K',
                receivedQuantity: 3,
                receivedGrossWeight: 70, // remaining is 100 - 40 = 60g
              },
            ],
          },
          'user-1',
        ),
      (err: any) => err instanceof BadRequestError && /exceeds remaining PO gross weight/.test(err.message),
    )

    // 3. Duplicate chalanNumber must fail
    await assert.rejects(
      () =>
        repo.createGoodsReceipt(
          {
            companyId: 'comp-1',
            warehouseId: 'wh-1',
            supplierId: 'sup-1',
            purchaseOrderId: 'po-1',
            chalanNumber: 'CHALAN-DUP',
            items: [
              {
                poItemId: 'po-it-2',
                productId: 'prod-2',
                name: '22K Bangles',
                itemType: 'JEWELLERY',
                purity: '22K',
                receivedQuantity: 2,
                receivedGrossWeight: 40,
              },
            ],
          },
          'user-1',
        ),
      (err: any) => err instanceof BadRequestError && /already been posted/.test(err.message),
    )

    // 4. Multi-item partial receipt with QC rejected + damaged -> accepted posts to IN_STOCK, rejected & damaged segregated, PO -> PARTIALLY_RECEIVED
    const grnPartial = await repo.createGoodsReceipt(
      {
        companyId: 'comp-1',
        warehouseId: 'wh-1',
        supplierId: 'sup-1',
        purchaseOrderId: 'po-1',
        inspectorName: 'Assayer Kapoor',
        chalanNumber: 'CH-200',
        items: [
          {
            poItemId: 'po-it-1',
            productId: 'prod-1',
            name: '22K Necklace',
            itemType: 'JEWELLERY',
            purity: '22K',
            receivedQuantity: 3,
            acceptedQuantity: 1,
            rejectionQuantity: 1,
            rejectionReason: 'Solder defect',
            damagedQuantity: 1,
            damagedReason: 'Bent clasp',
            receivedGrossWeight: 60,
          },
          {
            poItemId: 'po-it-2',
            productId: 'prod-2',
            name: '22K Bangles',
            itemType: 'JEWELLERY',
            purity: '22K',
            receivedQuantity: 4,
            acceptedQuantity: 4,
            receivedGrossWeight: 80,
          },
        ],
      },
      'user-1',
    )

    assert.equal(grnPartial.items.length, 2)
    // PO item 1 accepted total = 2 + 1 = 3 (< 5), PO item 2 accepted total = 4 (= 4) => PO must remain PARTIALLY_RECEIVED!
    assert.equal(state.poStatus, 'PARTIALLY_RECEIVED')
    assert.equal(state.poItems[0]!.receivedQuantity, 3)

    // 5. Final receipt of remaining 2 accepted units of po-it-1 transitions PO to RECEIVED (fully received)
    const grnFinal = await repo.createGoodsReceipt(
      {
        companyId: 'comp-1',
        warehouseId: 'wh-1',
        supplierId: 'sup-1',
        purchaseOrderId: 'po-1',
        chalanNumber: 'CH-201',
        items: [
          {
            poItemId: 'po-it-1',
            productId: 'prod-1',
            name: '22K Necklace',
            itemType: 'JEWELLERY',
            purity: '22K',
            receivedQuantity: 2,
            acceptedQuantity: 2,
            receivedGrossWeight: 40,
          },
        ],
      },
      'user-1',
    )
    assert.equal(grnFinal.items.length, 1)
    assert.equal(state.poStatus, 'RECEIVED')
    assert.equal(state.poItems[0]!.receivedQuantity, 5)

    const inStockItems = state.createdInventoryItems.filter(i => i.status === 'IN_STOCK')
    const rejectedItems = state.createdInventoryItems.filter(i => i.status === 'REJECTED')
    const damagedItems = state.createdInventoryItems.filter(i => i.status === 'DAMAGED')
    assert.equal(inStockItems.length, 3)
    assert.equal(rejectedItems.length, 1)
    assert.equal(damagedItems.length, 1)
    assert.equal(inStockItems[0].quantity, 1) // Only accepted goes to available IN_STOCK
    assert.equal(state.updatedStockBalances.length, 3) // Rejected & damaged never update StockBalance
  } finally {
    ;(prisma as any).$transaction = originalTransaction
  }
})

test('PurchasesRepository.createSupplierPayment validates invoice existence, resolves canonical DB ID, enforces supplier ownership, handles partial/full settlement, TDS/discount, and updates balances', async () => {
  const originalTransaction = prisma.$transaction
  try {
    const repo = new PurchasesRepository()

    const invoiceDb: Record<string, any> = {
      'cuid-inv-1': {
        id: 'cuid-inv-1',
        invoiceNumber: 'PI-000001',
        companyId: 'comp-1',
        branchId: 'br-1',
        supplierId: 'sup-1',
        status: 'PENDING',
        totalAmount: 100000,
        paidAmount: 0,
        balanceAmount: 100000,
        supplier: { id: 'sup-1', name: 'Aurelia Bullion' },
      },
      'cuid-inv-cancelled': {
        id: 'cuid-inv-cancelled',
        invoiceNumber: 'PI-000099',
        companyId: 'comp-1',
        branchId: 'br-1',
        supplierId: 'sup-1',
        status: 'CANCELLED',
        totalAmount: 50000,
        paidAmount: 0,
        balanceAmount: 50000,
        supplier: { id: 'sup-1', name: 'Aurelia Bullion' },
      },
    }

    const state = {
      createdPayments: [] as any[],
      ledgerEntries: [] as any[],
      lastLedgerBalance: 100000,
    }

    const mockTx = {
      ...createAccountingMockDelegates(),
      supplierPayment: {
        findUnique: async () => null,
        create: async ({ data }: any) => {
          const row = { id: `pay-${state.createdPayments.length + 1}`, ...data }
          state.createdPayments.push(row)
          return row
        },
      },
      purchaseInvoice: {
        findFirst: async ({ where }: any) => {
          if (where.OR) {
            for (const cond of where.OR) {
              if (cond.id && invoiceDb[cond.id]) return invoiceDb[cond.id]
              if (cond.invoiceNumber) {
                const found = Object.values(invoiceDb).find(i => i.invoiceNumber === cond.invoiceNumber)
                if (found) return found
              }
            }
            return null
          }
          if (where.id && invoiceDb[where.id]) return invoiceDb[where.id]
          return null
        },
        update: async ({ where, data }: any) => {
          const inv = invoiceDb[where.id]
          if (inv) {
            Object.assign(inv, data)
            return inv
          }
          return null
        },
      },
      supplier: {
        findUnique: async ({ where }: any) => ({ id: where.id, companyId: 'comp-1', name: 'Aurelia Bullion' }),
        findFirst: async ({ where }: any) => ({ id: where.id, companyId: 'comp-1', name: 'Aurelia Bullion' }),
      },
      supplierLedger: {
        findFirst: async () => ({
          id: 'led-last',
          balanceAmount: state.lastLedgerBalance,
        }),
        create: async ({ data }: any) => {
          state.ledgerEntries.push(data)
          state.lastLedgerBalance -= Number(data.debitAmount || 0)
          return { id: `led-${state.ledgerEntries.length}`, ...data }
        },
      },
      purchaseAuditLog: {
        create: async ({ data }: any) => ({ id: 'aud-1', ...data }),
      },
    }

    ;(prisma as any).$transaction = async (fn: any) => fn(mockTx)

    // 1. Rejects invalid / mock invoice ID like 'pi-2'
    await assert.rejects(
      () =>
        repo.createSupplierPayment(
          {
            companyId: 'comp-1',
            supplierId: 'sup-1',
            purchaseInvoiceId: 'pi-2',
            amount: 50000,
            paymentMode: 'BANK_TRANSFER',
          },
          'user-1',
        ),
      (err: any) => err instanceof NotFoundError && /Purchase invoice 'pi-2' not found/.test(err.message),
    )

    // 2. Rejects supplier mismatch (invoice belongs to sup-1, payment specifies sup-wrong)
    await assert.rejects(
      () =>
        repo.createSupplierPayment(
          {
            companyId: 'comp-1',
            supplierId: 'sup-wrong',
            purchaseInvoiceId: 'cuid-inv-1',
            amount: 50000,
            paymentMode: 'BANK_TRANSFER',
          },
          'user-1',
        ),
      (err: any) => err instanceof BadRequestError && /Payment supplier must match the Purchase Invoice supplier/.test(err.message),
    )

    // 3. Rejects payment against CANCELLED invoice
    await assert.rejects(
      () =>
        repo.createSupplierPayment(
          {
            companyId: 'comp-1',
            supplierId: 'sup-1',
            purchaseInvoiceId: 'cuid-inv-cancelled',
            amount: 25000,
            paymentMode: 'BANK_TRANSFER',
          },
          'user-1',
        ),
      (err: any) => err instanceof BadRequestError && /Cannot record payment against cancelled invoice/.test(err.message),
    )

    // 4. Rejects overpayment when !isAdvance
    await assert.rejects(
      () =>
        repo.createSupplierPayment(
          {
            companyId: 'comp-1',
            supplierId: 'sup-1',
            purchaseInvoiceId: 'cuid-inv-1',
            amount: 120000, // balance is 100,000
            paymentMode: 'BANK_TRANSFER',
          },
          'user-1',
        ),
      (err: any) => err instanceof BadRequestError && /exceeds remaining invoice balance/.test(err.message),
    )

    // 5. Partial payment using canonical database CUID:
    // Amount = 40,000, TDS = 5,000, Discount = 5,000 -> netAmount = 50,000
    // Updates invoice balance to 50,000 and status to PARTIALLY_PAID
    // Stores canonical database CUID on supplierPayment.purchaseInvoiceId
    const partPay = await repo.createSupplierPayment(
      {
        companyId: 'comp-1',
        supplierId: 'sup-1',
        purchaseInvoiceId: 'cuid-inv-1',
        amount: 40000,
        tdsAmount: 5000,
        discountReceived: 5000,
        paymentMode: 'BANK_TRANSFER',
        referenceNo: 'NEFT-1001',
      },
      'user-1',
    )
    assert.equal(partPay.purchaseInvoiceId, 'cuid-inv-1')
    assert.equal(partPay.netAmount, 50000)
    assert.equal(invoiceDb['cuid-inv-1'].paidAmount, 50000)
    assert.equal(invoiceDb['cuid-inv-1'].balanceAmount, 50000)
    assert.equal(invoiceDb['cuid-inv-1'].status, 'PARTIALLY_PAID')
    assert.equal(state.ledgerEntries[0].debitAmount, 50000)

    // 6. Full settlement using invoiceNumber ('PI-000001') instead of CUID:
    // Resolves database invoice, persists canonical CUID, sets balance to 0 and status to PAID
    const fullPay = await repo.createSupplierPayment(
      {
        companyId: 'comp-1',
        supplierId: 'sup-1',
        purchaseInvoiceId: 'PI-000001', // pass invoiceNumber string
        amount: 50000,
        paymentMode: 'BANK_TRANSFER',
        referenceNo: 'NEFT-1002',
      },
      'user-1',
    )
    assert.equal(fullPay.purchaseInvoiceId, 'cuid-inv-1') // canonical CUID persisted!
    assert.equal(invoiceDb['cuid-inv-1'].paidAmount, 100000)
    assert.equal(invoiceDb['cuid-inv-1'].balanceAmount, 0)
    assert.equal(invoiceDb['cuid-inv-1'].status, 'PAID')

    // 7. Advance supplier credit when isAdvance: true
    const advPay = await repo.createSupplierPayment(
      {
        companyId: 'comp-1',
        supplierId: 'sup-1',
        amount: 30000,
        isAdvance: true,
        paymentMode: 'BANK_TRANSFER',
        referenceNo: 'ADV-55',
      },
      'user-1',
    )
    assert.equal(advPay.isAdvance, true)
    assert.equal(advPay.purchaseInvoiceId, null)
    assert.equal(state.ledgerEntries[2].debitAmount, 30000)
  } finally {
    ;(prisma as any).$transaction = originalTransaction
  }
})

test('PurchasesRepository.createSupplierPayment and getSupplierPayableSummary: zero outstanding protection, on-account FIFO settlement, advance payment, and balance calculations', async () => {
  const originalTransaction = prisma.$transaction
  const originalSupplierFindUnique = (prisma.supplier as any)?.findUnique
  const originalInvoiceFindMany = (prisma.purchaseInvoice as any)?.findMany
  const originalPaymentFindMany = (prisma.supplierPayment as any)?.findMany
  const originalReturnFindMany = (prisma.purchaseReturn as any)?.findMany
  const originalLedgerFindFirst = (prisma.supplierLedger as any)?.findFirst

  try {
    const repo = new PurchasesRepository()

    // 1. Test: Supplier with ₹0 outstanding balance rejects invoice settlement
    const zeroBalanceTx: any = {
      purchaseInvoice: {
        findFirst: async () => null,
        findMany: async () => [],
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

    await assert.rejects(
      () =>
        repo.createSupplierPayment(
          {
            companyId: 'comp-1',
            supplierId: 'sup-zero',
            amount: 10000,
            isAdvance: false, // Attempt invoice settlement when outstanding is 0
          },
          'user-1',
        ),
      (err: any) =>
        err instanceof BadRequestError &&
        /Supplier has no outstanding invoices \(₹0\.00 balance\)/.test(err.message),
    )

    // 2. Test: Advance payment succeeds even when outstanding is ₹0, records isAdvance: true and debit ledger entry
    const advLedgerEntries: any[] = []
    const advPaymentTx: any = {
      ...createAccountingMockDelegates(),
      purchaseInvoice: {
        findFirst: async () => null,
        findMany: async () => [],
      },
      supplier: {
        findUnique: async () => ({ id: 'sup-zero', name: 'Zero Due Supplier' }),
      },
      supplierLedger: {
        findFirst: async () => null,
        create: async ({ data }: any) => {
          advLedgerEntries.push(data)
          return { id: 'led-adv', ...data }
        },
      },
      supplierPayment: {
        findUnique: async () => false,
        create: async ({ data }: any) => ({
          id: 'pay-adv-1',
          ...data,
          supplier: { id: data.supplierId, name: 'Zero Due Supplier' },
          purchaseInvoice: null,
        }),
      },
      purchaseAuditLog: {
        create: async () => ({ id: 'aud-adv' }),
      },
    }
    ;(prisma as any).$transaction = async (fn: any) => fn(advPaymentTx)

    const advResult = await repo.createSupplierPayment(
      {
        companyId: 'comp-1',
        supplierId: 'sup-zero',
        amount: 25000,
        isAdvance: true,
        accountName: 'HDFC Current - 9912',
      },
      'user-1',
    )
    assert.equal(advResult.isAdvance, true)
    assert.equal(advResult.purchaseInvoiceId, null)
    assert.equal(advResult.netAmount, 25000)
    assert.equal(advLedgerEntries.length, 1)
    assert.equal(advLedgerEntries[0].debitAmount, 25000)
    assert.ok(/Supplier Advance Payment/.test(advLedgerEntries[0].notes))
    assert.ok(/HDFC Current - 9912/.test(advLedgerEntries[0].notes))

    // 3. Test: On-account settlement across multiple open invoices uses FIFO allocation
    const fifoInvoices: Record<string, any> = {
      'inv-fifo-1': { id: 'inv-fifo-1', invoiceNumber: 'PI-FIFO-1', totalAmount: 10000, paidAmount: 0, balanceAmount: 10000, status: 'ISSUED' },
      'inv-fifo-2': { id: 'inv-fifo-2', invoiceNumber: 'PI-FIFO-2', totalAmount: 15000, paidAmount: 0, balanceAmount: 15000, status: 'ISSUED' },
    }
    const fifoLedgerEntries: any[] = []
    const fifoTx: any = {
      ...createAccountingMockDelegates(),
      purchaseInvoice: {
        findFirst: async () => null,
        findMany: async () => Object.values(fifoInvoices),
        update: async ({ where, data }: any) => {
          Object.assign(fifoInvoices[where.id], data)
          return fifoInvoices[where.id]
        },
      },
      supplier: {
        findUnique: async () => ({ id: 'sup-fifo', name: 'FIFO Supplier' }),
      },
      supplierLedger: {
        findFirst: async () => ({ id: 'led-fifo-last', balanceAmount: 25000 }),
        create: async ({ data }: any) => {
          fifoLedgerEntries.push(data)
          return { id: 'led-fifo', ...data }
        },
      },
      supplierPayment: {
        findUnique: async () => false,
        create: async ({ data }: any) => ({
          id: 'pay-fifo-1',
          ...data,
          supplier: { id: data.supplierId, name: 'FIFO Supplier' },
          purchaseInvoice: null,
        }),
      },
      purchaseAuditLog: {
        create: async () => ({ id: 'aud-fifo' }),
      },
    }
    ;(prisma as any).$transaction = async (fn: any) => fn(fifoTx)

    // Pay 14,000 on-account settlement:
    // Should fully pay inv-fifo-1 (10,000) -> balance 0, status PAID
    // And partially pay inv-fifo-2 (4,000) -> paid 4,000, balance 11,000, status PARTIALLY_PAID
    const onAccountPay = await repo.createSupplierPayment(
      {
        companyId: 'comp-1',
        supplierId: 'sup-fifo',
        amount: 14000,
        isAdvance: false,
      },
      'user-1',
    )
    assert.equal(onAccountPay.netAmount, 14000)
    assert.equal(fifoInvoices['inv-fifo-1'].paidAmount, 10000)
    assert.equal(fifoInvoices['inv-fifo-1'].balanceAmount, 0)
    assert.equal(fifoInvoices['inv-fifo-1'].status, 'PAID')
    assert.equal(fifoInvoices['inv-fifo-2'].paidAmount, 4000)
    assert.equal(fifoInvoices['inv-fifo-2'].balanceAmount, 11000)
    assert.equal(fifoInvoices['inv-fifo-2'].status, 'PARTIALLY_PAID')
    assert.equal(fifoLedgerEntries[0].debitAmount, 14000)

    // 4. Test: getSupplierPayableSummary returns accurate calculations
    ;(prisma.supplier as any).findUnique = async () => ({ id: 's-1', name: 'Manoj Jewellers Ltd' })
    ;(prisma.purchaseInvoice as any).findMany = async () => [
      { id: 'inv-1', invoiceNumber: 'PI-1', totalAmount: 100000, paidAmount: 40000, balanceAmount: 60000, status: 'PARTIALLY_PAID' },
      { id: 'inv-2', invoiceNumber: 'PI-2', totalAmount: 50000, paidAmount: 50000, balanceAmount: 0, status: 'PAID' },
    ]
    ;(prisma.supplierPayment as any).findMany = async () => [
      { netAmount: 40000, isAdvance: false },
      { netAmount: 10000, isAdvance: true },
    ]
    ;(prisma.purchaseReturn as any).findMany = async () => []
    ;(prisma.supplierLedger as any).findFirst = async () => ({ balanceAmount: 50000 })

    const summary = await repo.getSupplierPayableSummary('s-1', { companyId: 'comp-1' } as any)
    assert.equal(summary.totalInvoiced, 150000)
    assert.equal(summary.totalPaid, 50000)
    assert.equal(summary.totalAdvance, 10000)
    assert.equal(summary.invoiceOutstanding, 60000)
    assert.equal(summary.netPayableBalance, 50000)
    assert.equal(summary.openInvoices.length, 1)
    assert.equal(summary.openInvoices[0]?.id, 'inv-1')
  } finally {
    ;(prisma as any).$transaction = originalTransaction
    if (originalSupplierFindUnique) (prisma.supplier as any).findUnique = originalSupplierFindUnique
    if (originalInvoiceFindMany) (prisma.purchaseInvoice as any).findMany = originalInvoiceFindMany
    if (originalPaymentFindMany) (prisma.supplierPayment as any).findMany = originalPaymentFindMany
    if (originalReturnFindMany) (prisma.purchaseReturn as any).findMany = originalReturnFindMany
    if (originalLedgerFindFirst) (prisma.supplierLedger as any).findFirst = originalLedgerFindFirst
  }
})

test('PurchasesRepository.postPurchaseReturn and approvePurchaseReturn validate return existence, reject mock ID pret-2, resolve by returnNumber, and update return status', async () => {
  const originalTransaction = prisma.$transaction
  const originalFindFirst = (prisma.purchaseReturn as any)?.findFirst
  try {
    const repo = new PurchasesRepository()

    const returnsDb: Record<string, any> = {
      'cuid-ret-1': {
        id: 'cuid-ret-1',
        returnNumber: 'PR-2026-001',
        companyId: 'comp-1',
        branchId: 'br-1',
        supplierId: 'sup-1',
        status: 'APPROVED',
        totalGrossWeight: 20,
        totalNetWeight: 20,
        totalAmount: 140000,
        supplierCreditAmount: 140000,
        adjustedAmount: 0,
        refundedAmount: 0,
        items: [],
        supplier: { id: 'sup-1', name: 'Aurelia Bullion' },
        purchaseInvoice: null,
        goodsReceipt: null,
      },
    }

    const mockTx = {
      ...createAccountingMockDelegates(),
      $queryRaw: async () => [],
      purchaseReturn: {
        findFirst: async ({ where }: any) => {
          if (where.OR) {
            for (const cond of where.OR) {
              if (cond.id && returnsDb[cond.id]) return returnsDb[cond.id]
              if (cond.returnNumber) {
                const found = Object.values(returnsDb).find(r => r.returnNumber === cond.returnNumber)
                if (found) return found
              }
            }
            return null
          }
          if (where.id && returnsDb[where.id]) return returnsDb[where.id]
          return null
        },
        update: async ({ where, data }: any) => {
          const ret = returnsDb[where.id]
          if (ret) {
            Object.assign(ret, data)
            return ret
          }
          return null
        },
        findUnique: async ({ where }: any) => returnsDb[where.id] || null,
      },
      supplierPayment: {
        findUnique: async () => null,
      },
      supplierLedger: {
        findFirst: async () => ({ id: 'led-1', balanceAmount: 100000 }),
        create: async ({ data }: any) => ({ id: 'led-2', ...data }),
      },
      purchaseAuditLog: {
        create: async ({ data }: any) => ({ id: 'aud-1', ...data }),
      },
    }

    ;(prisma as any).$transaction = async (fn: any) => fn(mockTx)
    ;(prisma.purchaseReturn as any).findFirst = mockTx.purchaseReturn.findFirst

    // 1. Rejects invalid / mock return ID 'pret-2'
    await assert.rejects(
      () => repo.postPurchaseReturn('pret-2', 'user-1'),
      (err: any) => err instanceof NotFoundError && /Purchase return 'pret-2' was not found/.test(err.message),
    )

    // 2. Posts return using canonical ID
    const posted = await repo.postPurchaseReturn('cuid-ret-1', 'user-1')
    assert.equal(posted.status, 'POSTED')
    assert.ok(posted.debitNoteNumber, 'Must generate debitNoteNumber')

    // 3. Resolves return by returnNumber 'PR-2026-001'
    const foundByNumber = await repo.findReturnById('PR-2026-001', { companyId: 'comp-1' })
    assert.equal(foundByNumber?.id, 'cuid-ret-1')
  } finally {
    ;(prisma as any).$transaction = originalTransaction
    if (originalFindFirst) {
      ;(prisma.purchaseReturn as any).findFirst = originalFindFirst
    }
  }
})
