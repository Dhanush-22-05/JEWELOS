import test from 'node:test'
import assert from 'node:assert/strict'
import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { InventoryService } from './inventory.service'
import { InventoryRepository } from './inventory.repository'
import { WarehousesService } from '../warehouses/warehouses.service'
import { WarehousesRepository } from '../warehouses/warehouses.repository'
import { BadRequestError, NotFoundError } from '../common/errors/app-error'
import { stockReceiptSchema } from './inventory.validator'
import { validateRequest } from '../common/middleware/validate'

test('InventoryService.calculateFineWeight performs exact decimal calculations for purities', () => {
  const service = new InventoryService()

  // 100g 22K (91.6%) -> 91.6g fine weight
  const fine22k = service.calculateFineWeight(100, '22K')
  assert.equal(fine22k, 91.6)

  // 50g 24K (99.9%) -> 49.95g fine weight
  const fine24k = service.calculateFineWeight(50, '24K')
  assert.equal(fine24k, 49.95)

  // 10g 18K (75%) -> 7.5g fine weight
  const fine18k = service.calculateFineWeight(10, '18K')
  assert.equal(fine18k, 7.5)

  // 100g 925 Sterling Silver -> 92.5g fine weight
  const fineSilver = service.calculateFineWeight(100, '925')
  assert.equal(fineSilver, 92.5)

  // 20g 950 Platinum -> 19g fine weight
  const finePlatinum = service.calculateFineWeight(20, '950')
  assert.equal(finePlatinum, 19)

  // No purity specified -> returns net weight as fine weight
  const fineRaw = service.calculateFineWeight(12.345)
  assert.equal(fineRaw, 12.345)
})

test('InventoryService.receiveStock creates item and immutable ledger movement', async () => {
  const mockItem = {
    id: 'item-1',
    sku: 'SKU-TEST-001',
    barcode: 'BC-TEST-001',
    itemCode: 'RING-01',
    name: '22K Gold Diamond Ring',
    itemType: 'JEWELLERY',
    productId: 'prod-1',
    categoryId: 'cat-1',
    companyId: 'comp-1',
    branchId: 'br-1',
    warehouseId: 'wh-1',
    locationId: 'bin-1',
    batchLot: 'LOT-2026',
    serialNumber: null,
    purity: '22K',
    grossWeight: new Prisma.Decimal(12.5),
    netWeight: new Prisma.Decimal(10.0),
    fineWeight: new Prisma.Decimal(9.16),
    stoneWeight: new Prisma.Decimal(2.5),
    quantity: new Prisma.Decimal(1),
    unit: 'PIECE',
    costPrice: new Prisma.Decimal(65000),
    sellingPrice: new Prisma.Decimal(78000),
    status: 'IN_STOCK',
    metadata: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    company: { id: 'comp-1', name: 'Jewel Co' },
    branch: { id: 'br-1', name: 'Main Branch' },
    warehouse: { id: 'wh-1', name: 'Main Vault' },
    location: { id: 'bin-1', zone: 'VAULT', rack: 'R1', bin: 'B1' },
    product: { id: 'prod-1', name: 'Gold Ring', sku: 'SKU-PR-RING' },
    category: { id: 'cat-1', name: 'Rings' },
  }

  const mockLedger = {
    id: 'led-1',
    movementNumber: 'MOV-TEST-001',
    companyId: 'comp-1',
    branchId: 'br-1',
    sourceWarehouseId: null,
    sourceLocationId: null,
    destWarehouseId: 'wh-1',
    destLocationId: 'bin-1',
    inventoryItemId: 'item-1',
    productId: 'prod-1',
    quantity: new Prisma.Decimal(1),
    unit: 'PIECE',
    grossWeight: new Prisma.Decimal(12.5),
    netWeight: new Prisma.Decimal(10.0),
    fineWeight: new Prisma.Decimal(9.16),
    movementType: 'RECEIPT',
    referenceType: 'PURCHASE_ORDER',
    referenceId: 'PO-2026-001',
    batchLot: 'LOT-2026',
    serialNumber: null,
    performedByUserId: 'user-1',
    reason: 'Purchase receipt from supplier',
    notes: 'Brand new certified pieces',
    createdAt: new Date(),
    company: { id: 'comp-1', name: 'Jewel Co' },
    branch: { id: 'br-1', name: 'Main Branch' },
    inventoryItem: { id: 'item-1', sku: 'SKU-TEST-001', barcode: 'BC-TEST-001', name: '22K Gold Diamond Ring' },
    product: { id: 'prod-1', name: 'Gold Ring' },
  }

  const mockRepo = {
    async createReceipt(dto: any) {
      assert.equal(dto.itemCode, 'RING-01')
      assert.equal(dto.fineWeight, 9.16)
      return { item: mockItem, ledger: mockLedger }
    },
  } as unknown as InventoryRepository

  const service = new InventoryService(mockRepo)
  const result = await service.receiveStock({
    itemCode: 'RING-01',
    name: '22K Gold Diamond Ring',
    grossWeight: 12.5,
    netWeight: 10.0,
    purity: '22K',
    quantity: 1,
    companyId: 'comp-1',
    warehouseId: 'wh-1',
    movementType: 'RECEIPT',
    referenceType: 'PURCHASE_ORDER',
    referenceId: 'PO-2026-001',
  })

  assert.equal(result.item.sku, 'SKU-TEST-001')
  assert.equal(result.ledger.movementType, 'RECEIPT')
  assert.equal(result.ledger.movementNumber, 'MOV-TEST-001')
})

test('InventoryService.issueStock enforces negative stock protection and throws on insufficient stock', async () => {
  const mockRepo = {
    async createIssue(dto: any) {
      if (dto.quantity > 5) {
        throw new Error('INSUFFICIENT_STOCK: Available 5, requested 10')
      }
      return {
        ledger: {
          id: 'led-2',
          movementNumber: 'MOV-ISSUE-01',
          quantity: new Prisma.Decimal(dto.quantity),
          movementType: 'SALE',
          reason: dto.reason,
        },
      }
    },
  } as unknown as InventoryRepository

  const service = new InventoryService(mockRepo)

  // 1. Should succeed within limits
  const valid = await service.issueStock({
    warehouseId: 'wh-1',
    quantity: 2,
    reason: 'Counter sale',
    movementType: 'SALE',
  })
  assert.equal(valid.ledger.movementType, 'SALE')

  // 2. Should throw BadRequestError when attempting to over-issue
  await assert.rejects(
    async () => {
      await service.issueStock({
        warehouseId: 'wh-1',
        quantity: 10,
        reason: 'Over sale',
      })
    },
    (err: any) => err instanceof BadRequestError && err.message.includes('INSUFFICIENT_STOCK')
  )
})

test('InventoryService stock transfer workflow requires request, approval, dispatch, and receipt', async () => {
  let transferStatus = 'REQUESTED'

  const mockRepo = {
    async createTransfer(dto: any) {
      return {
        id: 'trf-1',
        transferNumber: 'TRF-001',
        status: 'REQUESTED',
        sourceWarehouseId: dto.sourceWarehouseId,
        destWarehouseId: dto.destWarehouseId,
        items: dto.items,
      }
    },
    async approveTransfer(id: string) {
      transferStatus = 'APPROVED'
      return { id, transferNumber: 'TRF-001', status: 'APPROVED' }
    },
    async dispatchTransfer(id: string) {
      if (transferStatus !== 'APPROVED') throw new Error(`TRANSFER_INVALID_STATUS: Cannot dispatch in ${transferStatus}`)
      transferStatus = 'TRANSFERRED'
      return { id, transferNumber: 'TRF-001', status: 'TRANSFERRED' }
    },
    async receiveTransfer(id: string) {
      if (transferStatus !== 'TRANSFERRED') {
        throw new Error(`TRANSFER_INVALID_STATUS: Cannot receive in ${transferStatus}`)
      }
      transferStatus = 'RECEIVED'
      return { id, transferNumber: 'TRF-001', status: 'RECEIVED' }
    },
  } as unknown as InventoryRepository

  const service = new InventoryService(mockRepo)

  // 1. Request
  const trf = await service.requestTransfer({
    companyId: 'comp-1',
    sourceWarehouseId: 'wh-source',
    destWarehouseId: 'wh-dest',
    reason: 'Stock relocation',
    items: [{ inventoryItemId: 'item-1', quantity: 1 }],
  }, 'user-req')
  assert.equal(trf.status, 'REQUESTED')

  // 2. Approve
  const approved = await service.approveTransfer('trf-1', 'user-mgr')
  assert.equal(approved.status, 'APPROVED')

  const dispatched = await service.dispatchTransfer('trf-1', 'user-dispatch')
  assert.equal(dispatched.status, 'TRANSFERRED')

  // 3. Receive
  const received = await service.receiveTransfer('trf-1', 'user-rec')
  assert.equal(received.status, 'RECEIVED')
})

test('stockTransferRequestSchema rejects duplicate items and same-bin transfers but allows distinct bins', async () => {
  const { stockTransferRequestSchema } = await import('./inventory.validator.js')
  const request = {
    companyId: 'comp-1',
    sourceWarehouseId: 'wh-1',
    destWarehouseId: 'wh-1',
    sourceLocationId: 'bin-1',
    destLocationId: 'bin-1',
    reason: 'Counter relocation',
    items: [{ inventoryItemId: 'item-1', quantity: 1 }],
  }
  assert.throws(() => stockTransferRequestSchema.parse(request), /distinct source and destination locations/)
  assert.throws(() => stockTransferRequestSchema.parse({
    ...request,
    destWarehouseId: 'wh-2',
    sourceLocationId: undefined,
    destLocationId: undefined,
    items: [request.items[0], request.items[0]],
  }), /only be selected once/)
  assert.equal(stockTransferRequestSchema.parse({
    ...request,
    destLocationId: 'bin-2',
  }).destLocationId, 'bin-2')
})

test('InventoryService.createAdjustment records stock variances with reasons', async () => {
  const mockRepo = {
    async createAdjustment(dto: any) {
      return {
        id: 'adj-1',
        adjustmentNumber: 'ADJ-101',
        adjustmentType: dto.adjustmentType,
        quantity: new Prisma.Decimal(dto.quantity),
        reason: dto.reason,
        status: 'APPROVED',
      }
    },
  } as unknown as InventoryRepository

  const service = new InventoryService(mockRepo)
  const adj = await service.createAdjustment({
    companyId: 'comp-1',
    warehouseId: 'wh-1',
    inventoryItemId: 'item-1',
    adjustmentType: 'DECREASE',
    quantity: 1,
    reason: 'Damaged in display case',
  }, 'user-auditor')

  assert.equal(adj.adjustmentType, 'DECREASE')
  assert.equal(adj.reason, 'Damaged in display case')
})

test('InventoryService.lookupBarcodeOrSku finds item or throws NotFoundError', async () => {
  const mockRepo = {
    async findBySkuOrBarcode(identifier: string) {
      if (identifier === 'BARCODE-999') {
        return {
          id: 'item-999',
          sku: 'SKU-GOLD-RING',
          barcode: 'BARCODE-999',
          name: 'Solitaire Gold Ring',
        }
      }
      return null
    },
  } as unknown as InventoryRepository

  const service = new InventoryService(mockRepo)

  const found = await service.lookupBarcodeOrSku('BARCODE-999')
  assert.equal(found.sku, 'SKU-GOLD-RING')

  await assert.rejects(
    async () => {
      await service.lookupBarcodeOrSku('NON-EXISTING-CODE')
    },
    (err: any) => err instanceof NotFoundError
  )
})

test('WarehousesService handles warehouse and bin hierarchy', async () => {
  const mockRepo = {
    async findMany() {
      return [
        {
          id: 'wh-1',
          name: 'Main Vault',
          status: 'ACTIVE',
          locations: [{ id: 'bin-1', zone: 'A', rack: 'R1', bin: 'B101' }],
        },
      ]
    },
    async create(dto: any) {
      return { id: 'wh-2', ...dto, locations: [] }
    },
    async findById(id: string) {
      return { id, name: 'Main Vault' }
    },
    async createLocation(dto: any) {
      return { id: 'bin-2', ...dto }
    },
  } as unknown as WarehousesRepository

  const service = new WarehousesService(mockRepo)

  const list = await service.list({})
  assert.equal(list.length, 1)
  assert.equal(list[0]?.name, 'Main Vault')

  const created = await service.create({
    name: 'Showroom Stockroom',
    companyId: 'comp-1',
  })
  assert.equal(created.name, 'Showroom Stockroom')

  const bin = await service.createLocation({
    warehouseId: 'wh-1',
    zone: 'Z1',
    rack: 'R1',
    bin: 'B201',
  })
  assert.equal(bin.bin, 'B201')
})

test('InventoryService.dispatchTransfer and cancelTransfer update transfer status', async () => {
  const mockRepo = {
    async dispatchTransfer(id: string, userId: string) {
      if (id !== 'tr-1') throw new Error('TRANSFER_NOT_FOUND')
      return { id, status: 'TRANSFERRED', transferredByUserId: userId }
    },
    async cancelTransfer(id: string, _userId: string) {
      if (id !== 'tr-1') throw new Error('TRANSFER_NOT_FOUND')
      return { id, status: 'CANCELLED' }
    },
  } as unknown as InventoryRepository

  const service = new InventoryService(mockRepo)

  const dispatched = await service.dispatchTransfer('tr-1', 'user-1')
  assert.equal(dispatched.status, 'TRANSFERRED')

  const cancelled = await service.cancelTransferWithReason('tr-1', 'user-1', 'No longer required')
  assert.equal(cancelled.status, 'CANCELLED')

  await assert.rejects(
    async () => service.dispatchTransfer('tr-invalid', 'user-1'),
    (err: any) => err instanceof NotFoundError
  )
})

test('InventoryService.getSummaryMetrics calculates stock metrics accurately', async () => {
  const mockRepo = {
    async getSummaryMetrics() {
      return {
        totalItems: 5,
        totalQuantity: 5,
        totalGrossWeight: 50.5,
        totalNetWeight: 45.0,
        totalFineWeight: 41.22,
        totalValuation: 250000,
        inStockCount: 4,
        soldCount: 1,
        inTransitCount: 0,
        inRepairCount: 0,
        damagedCount: 0,
        reservedCount: 0,
        byMetal: [{ metal: 'GOLD', count: 4, grossWeight: 40.5 }],
        byCategory: [{ category: 'Rings', count: 4, grossWeight: 40.5 }],
        byBranch: [{ branch: 'Main', count: 5, grossWeight: 50.5 }],
        byWarehouse: [{ warehouse: 'Vault', count: 5, grossWeight: 50.5 }],
        byStatus: [{ status: 'IN_STOCK', count: 4 }],
      }
    },
  } as unknown as InventoryRepository

  const service = new InventoryService(mockRepo)
  const summary = await service.getSummaryMetrics({})
  assert.equal(summary.totalItems, 5)
  assert.equal(summary.totalValuation, 250000)
  assert.equal(summary.inStockCount, 4)
  assert.equal(summary.byMetal[0]?.metal, 'GOLD')
})

test('InventoryService.getReconciliationReport detects discrepancies correctly', async () => {
  const mockRepo = {
    async getReconciliationReport() {
      return {
        totalChecked: 2,
        discrepanciesCount: 1,
        balancedCount: 1,
        totalVarianceWeight: 0.25,
        generatedAt: new Date().toISOString(),
        items: [
          {
            id: 'item-1',
            sku: 'SKU-001',
            name: 'Gold Ring',
            warehouseName: 'Vault',
            recordedGrossWeight: 10.0,
            ledgerGrossWeight: 9.75,
            weightDifference: 0.25,
            recordedQuantity: 1,
            ledgerQuantity: 1,
            quantityDifference: 0,
            status: 'DISCREPANCY' as const,
            suggestedAction: 'Recorded stock exceeds ledger history. Perform Stock Adjustment (INCREASE) or register missing stock receipt.',
          },
          {
            id: 'item-2',
            sku: 'SKU-002',
            name: 'Silver Bracelet',
            warehouseName: 'Vault',
            recordedGrossWeight: 5,
            ledgerGrossWeight: 5,
            weightDifference: 0,
            recordedQuantity: 1,
            ledgerQuantity: 1,
            quantityDifference: 0,
            status: 'BALANCED' as const,
            suggestedAction: 'Stock matches ledger — no adjustment required',
          },
        ],
      }
    },
  } as unknown as InventoryRepository

  const service = new InventoryService(mockRepo)
  const report = await service.getReconciliationReport({ companyId: 'comp-1' })
  assert.equal(report.totalChecked, 2)
  assert.equal(report.discrepanciesCount, 1)
  assert.equal(report.items.length, 2)
  assert.equal(report.items[0]?.weightDifference, 0.25)
  assert.equal(report.items[1]?.status, 'BALANCED')
  assert.equal(report.items[1]?.suggestedAction, 'Stock matches ledger — no adjustment required')
})

test('stockReceiptSchema validates warehouseId or warehouseName correctly', () => {
  // Case 1: with warehouseId
  const res1 = stockReceiptSchema.safeParse({
    itemCode: 'ITEM-01',
    name: 'Gold Ring',
    grossWeight: 10,
    netWeight: 8,
    warehouseId: 'wh-1',
  })
  assert.equal(res1.success, true)

  // Case 2: with custom warehouseName
  const res2 = stockReceiptSchema.safeParse({
    itemCode: 'ITEM-02',
    name: 'Gold Ring 2',
    grossWeight: 10,
    netWeight: 8,
    warehouseName: 'East Wing Safe',
  })
  assert.equal(res2.success, true)

  // Case 3: missing both warehouseId and warehouseName
  const res3 = stockReceiptSchema.safeParse({
    itemCode: 'ITEM-03',
    name: 'Gold Ring 3',
    grossWeight: 10,
    netWeight: 8,
  })
  assert.equal(res3.success, false)

  const autoItemCode = stockReceiptSchema.safeParse({
    name: 'Silver Ring',
    itemType: 'RING',
    huid: '123456',
    grossWeight: 10,
    netWeight: 8,
    warehouseId: 'wh-1',
  })
  assert.equal(autoItemCode.success, true)

  const unsupportedType = stockReceiptSchema.safeParse({
    name: 'Unknown item',
    itemType: 'UNSUPPORTED',
    grossWeight: 10,
    netWeight: 8,
    warehouseId: 'wh-1',
  })
  assert.equal(unsupportedType.success, false)
})

test('validateRequest middleware correctly validates stockReceiptSchema with req.body payload', async () => {
  const middleware = validateRequest(stockReceiptSchema)
  const req: any = {
    body: {
      itemCode: 'SKU-2891',
      name: 'Gold Hoop Earrings',
      grossWeight: 78,
      netWeight: 77.906,
      warehouseId: 'wh-1',
    },
    query: {},
    params: {},
  }
  let nextCalled = false
  const res: any = {
    status: () => res,
    json: () => res,
  }
  await middleware(req, res, () => {
    nextCalled = true
  })
  assert.equal(nextCalled, true)
  assert.equal(req.body.itemCode, 'SKU-2891')
  assert.equal(req.body.name, 'Gold Hoop Earrings')
  assert.equal(req.body.grossWeight, 78)
})

test('ProductsController.extractTenantScope returns company scope for OWNER without query filters', () => {
  const { productsController } = require('../products/products.controller')
  const req: any = { query: {} }
  const res: any = {
    locals: {
      authenticatedUser: {
        id: 'usr-owner',
        grants: [
          {
            companyId: 'comp-100',
            roleCode: 'OWNER',
            permissions: ['inventory:view'],
          },
        ],
      },
    },
  }
  const scope = (productsController as any).extractTenantScope(req, res, 'inventory:view')
  assert.deepEqual(scope, { companyId: 'comp-100' })
})

test('stockAdjustmentSchema validates warehouseId or warehouseName correctly', () => {
  const { stockAdjustmentSchema } = require('./inventory.validator')

  // Case 1: valid with warehouseId
  const res1 = stockAdjustmentSchema.safeParse({
    warehouseId: 'wh-123',
    adjustmentType: 'INCREASE',
    quantity: 2,
    reason: 'Polishing loss correction',
  })
  assert.equal(res1.success, true)

  // Case 2: valid with warehouseName
  const res2 = stockAdjustmentSchema.safeParse({
    warehouseName: 'Main Showroom Vault',
    adjustmentType: 'DECREASE',
    quantity: 1,
    reason: 'Scrap deduction',
  })
  assert.equal(res2.success, true)

  // Case 3: missing both warehouseId and warehouseName
  const res3 = stockAdjustmentSchema.safeParse({
    adjustmentType: 'INCREASE',
    quantity: 2,
    reason: 'Test',
  })
  assert.equal(res3.success, false)
})

test('InventoryController.extractTenantScope normalizes empty scope for OWNER to user company', () => {
  const { InventoryController } = require('./inventory.controller')
  const controller = new InventoryController({} as any)
  const req: any = { query: {} }
  const res: any = {
    locals: {
      authenticatedUser: {
        id: 'usr-owner-inv',
        grants: [
          {
            companyId: 'company-abc',
            roleCode: 'OWNER',
            permissions: ['inventory:view'],
          },
        ],
      },
    },
  }
  const scope = (controller as any).extractTenantScope(req, res, 'inventory:view')
  assert.deepEqual(scope, { companyId: 'company-abc' })
})

test('updateStockAdjustmentSchema validates edits to reason, notes, status, and weights', () => {
  const { updateStockAdjustmentSchema } = require('./inventory.validator')

  // Valid update with notes and reason
  const res1 = updateStockAdjustmentSchema.safeParse({
    reason: 'Updated polish dust loss',
    notes: 'Re-verified with karigar after melting inspection.',
    status: 'APPROVED',
    grossWeight: 0.15,
  })
  assert.equal(res1.success, true)

  // Invalid update with empty reason
  const res2 = updateStockAdjustmentSchema.safeParse({
    reason: '',
  })
  assert.equal(res2.success, false)

  // Valid partial update with status only
  const res3 = updateStockAdjustmentSchema.safeParse({
    status: 'REJECTED',
  })
  assert.equal(res3.success, true)
})

test('InventoryService.updateAdjustment updates adjustment record and returns updated payload', async () => {
  const mockRepo = {
    updateAdjustment: async (id: string, dto: any, userId: string) => ({
      id,
      adjustmentNumber: 'ADJ-101',
      reason: dto.reason || 'Initial reason',
      notes: dto.notes || 'Initial notes',
      status: dto.status || 'APPROVED',
      quantity: new Prisma.Decimal(dto.quantity ?? 1),
      grossWeight: new Prisma.Decimal(dto.grossWeight ?? 0.12),
      requestedByUserId: 'usr-1',
      approvedByUserId: userId,
    }),
  }

  const service = new InventoryService(mockRepo as any)
  const updated = await service.updateAdjustment('adj-101', {
    reason: 'Corrected reason',
    notes: 'Audit approved and verified on precision scale',
    status: 'APPROVED',
  }, 'approver-1')

  assert.equal(updated.id, 'adj-101')
  assert.equal(updated.reason, 'Corrected reason')
  assert.equal(updated.notes, 'Audit approved and verified on precision scale')
})

test('InventoryService.getAdjustmentHistory returns adjustment record and chronological audit trail', async () => {
  const mockRepo = {
    getAdjustmentHistory: async (id: string) => ({
      adjustment: {
        id,
        adjustmentNumber: 'ADJ-101',
        adjustmentType: 'DECREASE',
        quantity: new Prisma.Decimal(1),
        grossWeight: new Prisma.Decimal(0.12),
        reason: 'Polishing loss',
      },
      history: [
        {
          id: 'evt-1',
          action: 'STOCK_ADJUSTMENT_EDITED',
          actor: 'Manager',
          details: {
            diffs: ['Gross Wt: 0.100g ➔ 0.120g'],
          },
          createdAt: new Date(),
          user: { id: 'u1', name: 'Manager', email: 'manager@jewelos.com' },
        },
        {
          id: 'evt-0',
          action: 'STOCK_ADJUSTMENT_CREATED',
          actor: 'Operator',
          details: {
            grossWeight: 0.10,
          },
          createdAt: new Date(Date.now() - 3600000),
          user: { id: 'u0', name: 'Operator', email: 'operator@jewelos.com' },
        },
      ],
    }),
  }

  const service = new InventoryService(mockRepo as any)
  const result = await service.getAdjustmentHistory('adj-101')
  assert.equal(result.adjustment.id, 'adj-101')
  assert.equal(result.history.length, 2)
  assert.equal(result.history[0]?.action, 'STOCK_ADJUSTMENT_EDITED')
  assert.equal(result.history[1]?.action, 'STOCK_ADJUSTMENT_CREATED')
})

test('stockTransferRequestSchema validates INTRA_BRANCH and INTER_BRANCH workflows', async () => {
  const { stockTransferRequestSchema } = await import('./inventory.validator.js')

  // 1. INTRA_BRANCH valid: same branch
  const validIntra = stockTransferRequestSchema.safeParse({
    companyId: 'comp-1',
    transferType: 'INTRA_BRANCH',
    sourceBranchId: 'branch-1',
    destBranchId: 'branch-1',
    sourceWarehouseId: 'wh-1',
    destWarehouseId: 'wh-2',
    reason: 'Vault replenishment',
    directDispatch: true,
    items: [{ inventoryItemId: 'item-1', quantity: 1 }],
  })
  assert.equal(validIntra.success, true)

  // 2. INTER_BRANCH valid: different branches
  const validInter = stockTransferRequestSchema.safeParse({
    companyId: 'comp-1',
    transferType: 'INTER_BRANCH',
    sourceBranchId: 'branch-1',
    destBranchId: 'branch-2',
    sourceWarehouseId: 'wh-1',
    destWarehouseId: 'wh-3',
    reason: 'Exhibition loan',
    items: [{ inventoryItemId: 'item-1', quantity: 1 }],
  })
  assert.equal(validInter.success, true)

  // 3. INTER_BRANCH invalid: same branch rejected
  const invalidInterSameBranch = stockTransferRequestSchema.safeParse({
    companyId: 'comp-1',
    transferType: 'INTER_BRANCH',
    sourceBranchId: 'branch-1',
    destBranchId: 'branch-1',
    sourceWarehouseId: 'wh-1',
    destWarehouseId: 'wh-2',
    reason: 'Inter-branch request',
    items: [{ inventoryItemId: 'item-1', quantity: 1 }],
  })
  assert.equal(invalidInterSameBranch.success, false)
  if (!invalidInterSameBranch.success) {
    assert.match(invalidInterSameBranch.error.issues[0]?.message || '', /Inter-branch transfers require different source and destination branches/)
  }

  // 4. Missing reason rejected
  const missingReason = stockTransferRequestSchema.safeParse({
    companyId: 'comp-1',
    transferType: 'INTRA_BRANCH',
    sourceWarehouseId: 'wh-1',
    destWarehouseId: 'wh-2',
    reason: '',
    items: [{ inventoryItemId: 'item-1', quantity: 1 }],
  })
  assert.equal(missingReason.success, false)

  // 5. Same warehouse and location rejected
  const sameWhSameLoc = stockTransferRequestSchema.safeParse({
    companyId: 'comp-1',
    transferType: 'INTRA_BRANCH',
    sourceWarehouseId: 'wh-1',
    destWarehouseId: 'wh-1',
    sourceLocationId: 'loc-1',
    destLocationId: 'loc-1',
    reason: 'Same bin',
    items: [{ inventoryItemId: 'item-1', quantity: 1 }],
  })
  assert.equal(sameWhSameLoc.success, false)
})

test('stockTransferReceiveSchema validates discrepancyNotes', async () => {
  const { stockTransferReceiveSchema } = await import('./inventory.validator.js')

  // Empty payload
  const emptyRes = stockTransferReceiveSchema.safeParse({})
  assert.equal(emptyRes.success, true)

  // With discrepancy notes
  const notesRes = stockTransferReceiveSchema.safeParse({
    discrepancyNotes: 'One security seal was tampered with during transit; weight verified intact.',
  })
  assert.equal(notesRes.success, true)
  assert.equal(notesRes.data?.discrepancyNotes, 'One security seal was tampered with during transit; weight verified intact.')
})

test('InventoryController.transferActionPermissions enforces branch-level authorization for INTER_BRANCH', async () => {
  const { InventoryController } = await import('./inventory.controller.js')
  const controller = new InventoryController() as any

  const interBranchTransfer = {
    companyId: 'comp-1',
    transferType: 'INTER_BRANCH',
    sourceBranchId: 'branch-source',
    destBranchId: 'branch-dest',
  }

  // 1. Source-only user (has transfer & approve on source branch / Requesting store / Receiver)
  const sourceUser = {
    id: 'src-usr',
    grants: [
      {
        companyId: 'comp-1',
        branchId: 'branch-source',
        role: 'MANAGER',
        permissions: ['inventory:transfer', 'inventory:approve', 'inventory:view'],
      },
    ],
  }
  const sourcePermissions = controller.transferActionPermissions(sourceUser, interBranchTransfer)
  // For INTER_BRANCH, requesting store (receiver) can receive and cancel, but MUST NOT approve, reject, allocate, or dispatch!
  assert.equal(sourcePermissions.receive, true)
  assert.equal(sourcePermissions.cancel, true)
  assert.equal(sourcePermissions.approve, false)
  assert.equal(sourcePermissions.reject, false)
  assert.equal(sourcePermissions.allocate, false)
  assert.equal(sourcePermissions.readyForDispatch, false)
  assert.equal(sourcePermissions.dispatch, false)

  // 2. Destination-only user (has approve & transfer on destination branch / Supplying store / Sender)
  const destUser = {
    id: 'dst-usr',
    grants: [
      {
        companyId: 'comp-1',
        branchId: 'branch-dest',
        role: 'MANAGER',
        permissions: ['inventory:transfer', 'inventory:approve', 'inventory:view'],
      },
    ],
  }
  const destPermissions = controller.transferActionPermissions(destUser, interBranchTransfer)
  // For INTER_BRANCH, supplying store (sender) can approve (accept), reject, allocate, readyForDispatch, and dispatch, but NOT receive or cancel!
  assert.equal(destPermissions.approve, true)
  assert.equal(destPermissions.reject, true)
  assert.equal(destPermissions.allocate, true)
  assert.equal(destPermissions.readyForDispatch, true)
  assert.equal(destPermissions.dispatch, true)
  assert.equal(destPermissions.receive, false)
  assert.equal(destPermissions.cancel, false)

  // 3. User from an unrelated third branch
  const thirdBranchUser = {
    id: 'third-usr',
    grants: [
      {
        companyId: 'comp-1',
        branchId: 'branch-other',
        role: 'MANAGER',
        permissions: ['inventory:transfer', 'inventory:approve'],
      },
    ],
  }
  const thirdPermissions = controller.transferActionPermissions(thirdBranchUser, interBranchTransfer)
  assert.equal(thirdPermissions.approve, false)
  assert.equal(thirdPermissions.reject, false)
  assert.equal(thirdPermissions.dispatch, false)
  assert.equal(thirdPermissions.receive, false)
  assert.equal(thirdPermissions.cancel, false)

  // 4. Company-wide OWNER (branchId is null)
  const ownerUser = {
    id: 'owner-usr',
    grants: [
      {
        companyId: 'comp-1',
        branchId: null,
        role: 'OWNER',
        permissions: ['inventory:transfer', 'inventory:approve', 'inventory:view'],
      },
    ],
  }
  const ownerPermissions = controller.transferActionPermissions(ownerUser, interBranchTransfer)
  assert.equal(ownerPermissions.approve, true)
  assert.equal(ownerPermissions.reject, true)
  assert.equal(ownerPermissions.dispatch, true)
  assert.equal(ownerPermissions.receive, true)
  assert.equal(ownerPermissions.cancel, true)
})

test('InventoryController.transferActionPermissions enforces same branch manager for INTRA_BRANCH transfers', async () => {
  const { InventoryController } = await import('./inventory.controller.js')
  const controller = new InventoryController() as any

  const sameBranchTransfer = {
    companyId: 'comp-1',
    transferType: 'INTRA_BRANCH',
    sourceBranchId: 'branch-1',
    destBranchId: 'branch-1',
  }

  // 1. Same branch manager
  const sameBranchUser = {
    id: 'mgr-1',
    grants: [
      {
        companyId: 'comp-1',
        branchId: 'branch-1',
        role: 'MANAGER',
        permissions: ['inventory:transfer', 'inventory:approve', 'inventory:view'],
      },
    ],
  }
  const samePermissions = controller.transferActionPermissions(sameBranchUser, sameBranchTransfer)
  assert.equal(samePermissions.receive, true)
  assert.equal(samePermissions.dispatch, true)
  assert.equal(samePermissions.approve, true)

  // 2. Different branch manager (must NOT be allowed to receive or approve other branch transfers)
  const otherBranchUser = {
    id: 'mgr-2',
    grants: [
      {
        companyId: 'comp-1',
        branchId: 'branch-2',
        role: 'MANAGER',
        permissions: ['inventory:transfer', 'inventory:approve', 'inventory:view'],
      },
    ],
  }
  const otherPermissions = controller.transferActionPermissions(otherBranchUser, sameBranchTransfer)
  assert.equal(otherPermissions.receive, false)
  assert.equal(otherPermissions.dispatch, false)
  assert.equal(otherPermissions.approve, false)
})

test('InventoryService INTRA_BRANCH direct dispatch transitions immediately to TRANSFERRED', async () => {
  let createdPayload: any = null
  const mockRepo = {
    createTransfer: async (dto: any, userId: string) => {
      createdPayload = { ...dto, userId }
      return {
        id: 'trf-intra-1',
        transferNumber: 'TRF-INTRA-001',
        transferType: 'INTRA_BRANCH',
        status: dto.directDispatch ? 'TRANSFERRED' : 'REQUESTED',
        sourceBranchId: dto.sourceBranchId,
        sourceWarehouseId: dto.sourceWarehouseId,
        destBranchId: dto.destBranchId,
        destWarehouseId: dto.destWarehouseId,
        items: dto.items,
      }
    },
  }

  const service = new InventoryService(mockRepo as any)
  const transfer = await service.requestTransfer({
    companyId: 'comp-1',
    transferType: 'INTRA_BRANCH',
    directDispatch: true,
    sourceBranchId: 'branch-1',
    destBranchId: 'branch-1',
    sourceWarehouseId: 'wh-vault-1',
    destWarehouseId: 'wh-floor-2',
    reason: 'Showroom counter replenishment',
    items: [{ inventoryItemId: 'item-10', quantity: 1, grossWeight: 14.5 }],
  }, 'usr-mgr')

  assert.equal(transfer.transferType, 'INTRA_BRANCH')
  assert.equal(transfer.status, 'TRANSFERRED')
  assert.equal(createdPayload.directDispatch, true)
})

test('InventoryService INTER_BRANCH lifecycle with discrepancy notes recording on receive', async () => {
  let status = 'REQUESTED'
  let recordedDiscrepancyNotes: string | undefined

  const mockRepo = {
    createTransfer: async (dto: any) => ({
      id: 'trf-inter-1',
      transferNumber: 'TRF-INTER-001',
      transferType: 'INTER_BRANCH',
      status: 'REQUESTED',
      sourceBranchId: dto.sourceBranchId,
      destBranchId: dto.destBranchId,
      sourceWarehouseId: dto.sourceWarehouseId,
      destWarehouseId: dto.destWarehouseId,
      items: dto.items,
    }),
    approveTransfer: async (id: string) => {
      if (status !== 'REQUESTED') throw new Error(`TRANSFER_INVALID_STATUS: cannot approve in ${status}`)
      status = 'APPROVED'
      return { id, status: 'APPROVED', transferType: 'INTER_BRANCH' }
    },
    dispatchTransfer: async (id: string) => {
      if (status !== 'APPROVED') throw new Error(`TRANSFER_INVALID_STATUS: cannot dispatch in ${status}`)
      status = 'TRANSFERRED'
      return { id, status: 'TRANSFERRED', transferType: 'INTER_BRANCH' }
    },
    receiveTransfer: async (id: string, userId: string, scope: any, notes?: string) => {
      if (status !== 'TRANSFERRED') throw new Error(`TRANSFER_INVALID_STATUS: cannot receive in ${status}`)
      status = 'RECEIVED'
      recordedDiscrepancyNotes = notes
      return { id, status: 'RECEIVED', transferType: 'INTER_BRANCH', discrepancyNotes: notes }
    },
    rejectTransfer: async (id: string, userId: string, reason: string) => {
      if (status !== 'REQUESTED') throw new Error(`TRANSFER_INVALID_STATUS: cannot reject in ${status}`)
      status = 'REJECTED'
      return { id, status: 'REJECTED', rejectionReason: reason }
    },
  }

  const service = new InventoryService(mockRepo as any)

  // 1. Source creates inter-branch request
  const created = await service.requestTransfer({
    companyId: 'comp-1',
    transferType: 'INTER_BRANCH',
    sourceBranchId: 'branch-1',
    destBranchId: 'branch-2',
    sourceWarehouseId: 'wh-br1-vault',
    destWarehouseId: 'wh-br2-vault',
    reason: 'Bridal exhibition demand',
    items: [{ inventoryItemId: 'item-20', quantity: 1, grossWeight: 55.0 }],
  }, 'src-user')
  assert.equal(created.status, 'REQUESTED')
  assert.equal(created.transferType, 'INTER_BRANCH')

  // 2. Destination accepts request
  const accepted = await service.approveTransfer('trf-inter-1', 'dest-approver')
  assert.equal(accepted.status, 'APPROVED')

  // 3. Source dispatches stock
  const dispatched = await service.dispatchTransfer('trf-inter-1', 'src-user')
  assert.equal(dispatched.status, 'TRANSFERRED')

  // 4. Destination receives with discrepancy notes
  const received = await service.receiveTransfer(
    'trf-inter-1',
    'dest-receiver',
    {},
    'Package arrived with outer seal broken; inner tamper-evident bag intact.',
  )
  assert.equal(received.status, 'RECEIVED')
  assert.equal(recordedDiscrepancyNotes, 'Package arrived with outer seal broken; inner tamper-evident bag intact.')
})

test('stockAdjustmentSchema allows weight-only adjustment with quantity 0', () => {
  const { stockAdjustmentSchema } = require('./inventory.validator')

  const res = stockAdjustmentSchema.safeParse({
    warehouseId: 'wh-123',
    adjustmentType: 'DECREASE',
    quantity: 0,
    grossWeight: 0.150,
    reason: 'Scale recalibration polishing loss',
  })
  assert.equal(res.success, true)
})

test('stockAdjustmentSchema accepts optional stoneWeight', () => {
  const { stockAdjustmentSchema } = require('./inventory.validator')

  const res = stockAdjustmentSchema.safeParse({
    warehouseId: 'wh-123',
    adjustmentType: 'DECREASE',
    quantity: 0,
    grossWeight: 0.500,
    stoneWeight: 0.100,
    reason: 'Detached loose stone',
  })
  assert.equal(res.success, true)
})

test('InventoryService.createAdjustment maps INSUFFICIENT_STOCK to BadRequestError', async () => {
  const mockRepo = {
    createAdjustment: async () => {
      throw new Error('INSUFFICIENT_STOCK: Adjustment decrease of 10.000g exceeds available item gross weight (5.500g).')
    },
  } as unknown as InventoryRepository

  const service = new InventoryService(mockRepo)
  await assert.rejects(
    async () => {
      await service.createAdjustment({
        companyId: 'comp-1',
        warehouseId: 'wh-1',
        inventoryItemId: 'item-1',
        adjustmentType: 'DECREASE',
        quantity: 1,
        grossWeight: 10.0,
        reason: 'Excess deduction',
      }, 'user-1')
    },
    (err: any) => {
      assert.equal(err.name, 'BadRequestError')
      assert.ok(err.message.includes('INSUFFICIENT_STOCK'))
      return true
    }
  )
})

test('InventoryService.createAdjustment maps ITEM_COMPANY_MISMATCH to ForbiddenError', async () => {
  const mockRepo = {
    createAdjustment: async () => {
      throw new Error('ITEM_COMPANY_MISMATCH: Inventory item belongs to another company.')
    },
  } as unknown as InventoryRepository

  const service = new InventoryService(mockRepo)
  await assert.rejects(
    async () => {
      await service.createAdjustment({
        companyId: 'comp-1',
        warehouseId: 'wh-1',
        inventoryItemId: 'item-comp-2',
        adjustmentType: 'DECREASE',
        quantity: 1,
        reason: 'Unauthorized cross-tenant attempt',
      }, 'user-1')
    },
    (err: any) => {
      assert.equal(err.name, 'ForbiddenError')
      assert.ok(err.message.includes('ITEM_COMPANY_MISMATCH'))
      return true
    }
  )
})

test('InventoryService.createAdjustment maps ITEM_NOT_FOUND to NotFoundError', async () => {
  const mockRepo = {
    createAdjustment: async () => {
      throw new Error('ITEM_NOT_FOUND')
    },
  } as unknown as InventoryRepository

  const service = new InventoryService(mockRepo)
  await assert.rejects(
    async () => {
      await service.createAdjustment({
        companyId: 'comp-1',
        warehouseId: 'wh-1',
        inventoryItemId: 'non-existent-item',
        adjustmentType: 'DECREASE',
        quantity: 1,
        reason: 'Missing item',
      }, 'user-1')
    },
    (err: any) => {
      assert.equal(err.name, 'NotFoundError')
      return true
    }
  )
})

test('InventoryService.createAdjustment maps ITEM_WAREHOUSE_MISMATCH to BadRequestError', async () => {
  const mockRepo = {
    createAdjustment: async () => {
      throw new Error('ITEM_WAREHOUSE_MISMATCH: Selected product does not belong to the specified warehouse.')
    },
  } as unknown as InventoryRepository

  const service = new InventoryService(mockRepo)
  await assert.rejects(
    async () => {
      await service.createAdjustment({
        companyId: 'comp-1',
        warehouseId: 'wh-2',
        inventoryItemId: 'item-in-wh-1',
        adjustmentType: 'DECREASE',
        quantity: 1,
        reason: 'Mismatch warehouse attempt',
      }, 'user-1')
    },
    (err: any) => {
      assert.equal(err.name, 'BadRequestError')
      assert.match(err.message, /ITEM_WAREHOUSE_MISMATCH/)
      return true
    }
  )
})

test('InventoryService.createAdjustment maps INELIGIBLE_ITEM to BadRequestError', async () => {
  const mockRepo = {
    createAdjustment: async () => {
      throw new Error("INELIGIBLE_ITEM: Cannot adjust item with status 'SOLD'.")
    },
  } as unknown as InventoryRepository

  const service = new InventoryService(mockRepo)
  await assert.rejects(
    async () => {
      await service.createAdjustment({
        companyId: 'comp-1',
        warehouseId: 'wh-1',
        inventoryItemId: 'item-sold',
        adjustmentType: 'DECREASE',
        quantity: 1,
        reason: 'Sold item attempt',
      }, 'user-1')
    },
    (err: any) => {
      assert.equal(err.name, 'BadRequestError')
      assert.match(err.message, /INELIGIBLE_ITEM/)
      return true
    }
  )
})

test('InventoryService.createAdjustment maps WAREHOUSE_NOT_FOUND to NotFoundError', async () => {
  const mockRepo = {
    createAdjustment: async () => {
      throw new Error('WAREHOUSE_NOT_FOUND: Specified warehouse does not exist or is unauthorized.')
    },
  } as unknown as InventoryRepository

  const service = new InventoryService(mockRepo)
  await assert.rejects(
    async () => {
      await service.createAdjustment({
        companyId: 'comp-1',
        warehouseId: 'wh-invalid',
        adjustmentType: 'INCREASE',
        grossWeight: 1,
        quantity: 0,
        reason: 'Invalid warehouse attempt',
      }, 'user-1')
    },
    (err: any) => {
      assert.equal(err.name, 'NotFoundError')
      assert.match(err.message, /WAREHOUSE_NOT_FOUND/)
      return true
    }
  )
})

test('InventoryRepository getPurityFactor and calculateFineWeight calculate exact decimal values without floating point drift', () => {
  const { getPurityFactor, calculateFineWeight } = require('./inventory.repository')

  assert.equal(getPurityFactor('24K'), 0.999)
  assert.equal(getPurityFactor('22K'), 0.916)
  assert.equal(getPurityFactor('916 GOLD'), 0.916)
  assert.equal(getPurityFactor('18K'), 0.750)
  assert.equal(getPurityFactor('14K'), 0.585)
  assert.equal(getPurityFactor('925 STERLING'), 0.925)

  // 10.000g of 22K (91.6%) -> 9.16g fine gold exactly
  assert.equal(calculateFineWeight(10.0, '22K'), 9.16)

  // 0.040g of 22K (91.6%) -> 0.0366g fine gold exactly
  assert.equal(calculateFineWeight(0.040, '22K'), 0.0366)
})

test('Transfer Accepted Stock: allocateTransfer updates transfer status to PREPARING and records allocation', async () => {
  let allocated = false
  const mockRepo = {
    allocateTransfer: async (id: string, userId: string, scope: any, dto: any) => {
      allocated = true
      return {
        id,
        transferNumber: 'TRF-INTER-001',
        transferType: 'INTER_BRANCH',
        status: 'PREPARING',
        sourceWarehouseId: dto.sourceWarehouseId,
        items: [
          {
            id: 'line-1',
            inventoryItemId: 'inv-item-1',
            requestedSku: 'SKU-GLD-01',
            status: 'RESERVED',
            quantity: 1,
            grossWeight: 10.5,
          },
        ],
      }
    },
  } as unknown as InventoryRepository

  const service = new InventoryService(mockRepo)
  const result = await service.allocateTransfer('trf-1', 'user-supplying', {}, {
    sourceWarehouseId: 'wh-supplying-1',
    items: [{ transferItemId: 'line-1', inventoryItemId: 'inv-item-1' }],
  })

  assert.equal(allocated, true)
  assert.equal(result.status, 'PREPARING')
  assert.ok(result.items && result.items[0])
  assert.equal(result.items[0]?.inventoryItemId, 'inv-item-1')
  assert.equal(result.items[0]?.status, 'RESERVED')
})

test('Transfer Accepted Stock: markReadyForDispatch transitions fully allocated transfer to READY_FOR_DISPATCH', async () => {
  const mockRepo = {
    markReadyForDispatch: async (id: string) => {
      return {
        id,
        transferNumber: 'TRF-INTER-001',
        transferType: 'INTER_BRANCH',
        status: 'READY_FOR_DISPATCH',
      }
    },
  } as unknown as InventoryRepository

  const service = new InventoryService(mockRepo)
  const result = await service.markReadyForDispatch('trf-1', 'user-supplying')
  assert.equal(result.status, 'READY_FOR_DISPATCH')
})

test('Transfer Accepted Stock: markReadyForDispatch rejects incomplete allocation with BadRequestError', async () => {
  const mockRepo = {
    markReadyForDispatch: async () => {
      throw new Error('ALLOCATION_INCOMPLETE: Cannot mark ready for dispatch. Unallocated items remaining: SKU-GLD-02')
    },
  } as unknown as InventoryRepository

  const service = new InventoryService(mockRepo)
  await assert.rejects(
    async () => {
      await service.markReadyForDispatch('trf-1', 'user-supplying')
    },
    (err: any) => {
      assert.equal(err.name, 'BadRequestError')
      assert.ok(err.message.includes('ALLOCATION_INCOMPLETE'))
      return true
    }
  )
})

test('Transfer Accepted Stock: dispatchTransfer rejects inter-branch transfer before READY_FOR_DISPATCH', async () => {
  const mockRepo = {
    dispatchTransfer: async () => {
      throw new Error("TRANSFER_NOT_READY: Inter-branch transfer 'TRF-001' must be marked READY_FOR_DISPATCH before it can be dispatched.")
    },
  } as unknown as InventoryRepository

  const service = new InventoryService(mockRepo)
  await assert.rejects(
    async () => {
      await service.dispatchTransfer('trf-1', 'user-supplying')
    },
    (err: any) => {
      assert.equal(err.name, 'BadRequestError')
      assert.ok(err.message.includes('TRANSFER_NOT_READY'))
      return true
    }
  )
})

test('Transfer Accepted Stock: dispatchTransfer rejects duplicate dispatch if already in TRANSFERRED status', async () => {
  const mockRepo = {
    dispatchTransfer: async () => {
      throw new Error('TRANSFER_INVALID_STATUS: Cannot dispatch transfer in TRANSFERRED status.')
    },
  } as unknown as InventoryRepository

  const service = new InventoryService(mockRepo)
  await assert.rejects(
    async () => {
      await service.dispatchTransfer('trf-1', 'user-supplying')
    },
    (err: any) => {
      assert.equal(err.name, 'BadRequestError')
      assert.ok(err.message.includes('TRANSFER_INVALID_STATUS'))
      return true
    }
  )
})

test('Stock Transfers Warehouse-First: listItems passes eligibleOnly filter to repository', async () => {
  let capturedFilter: any = null
  const mockRepo = {
    findItems: async (_scope: any, filter: any) => {
      capturedFilter = filter
      return { records: [], total: 0 }
    },
  } as unknown as InventoryRepository

  const service = new InventoryService(mockRepo)
  await service.listItems({}, { warehouseId: 'wh-1', status: 'IN_STOCK', eligibleOnly: true })
  assert.equal(capturedFilter?.warehouseId, 'wh-1')
  assert.equal(capturedFilter?.eligibleOnly, true)
})

test('Stock Transfers Validation: requestTransfer maps item/warehouse/branch errors to NotFoundError and BadRequestError', async () => {
  const errorCases = [
    { msg: 'ITEM_NOT_FOUND: Inventory item not found.', name: 'NotFoundError' },
    { msg: 'ITEM_WAREHOUSE_MISMATCH: Selected item does not belong to source warehouse.', name: 'BadRequestError' },
    { msg: 'INELIGIBLE_ITEM: Selected item status is SOLD.', name: 'BadRequestError' },
    { msg: 'ITEM_BRANCH_MISMATCH: Selected item belongs to another branch.', name: 'BadRequestError' },
    { msg: 'INSUFFICIENT_STOCK: Item has zero balance.', name: 'BadRequestError' },
  ]

  for (const tc of errorCases) {
    const mockRepo = {
      createTransfer: async () => {
        throw new Error(tc.msg)
      },
    } as unknown as InventoryRepository
    const service = new InventoryService(mockRepo)
    await assert.rejects(
      async () => {
        await service.requestTransfer(
          {
            companyId: 'comp-1',
            transferType: 'INTRA_BRANCH',
            sourceWarehouseId: 'wh-1',
            destWarehouseId: 'wh-2',
            items: [{ inventoryItemId: 'item-1' }],
          } as any,
          'user-1',
        )
      },
      (err: any) => {
        assert.equal(err.name, tc.name, `Expected ${tc.name} for ${tc.msg}, got ${err.name}`)
        return true
      },
    )
  }
})

test('Stock Transfers Validation: approveTransfer and allocateTransfer map TRANSFER_SOURCE_BRANCH_MISMATCH and ITEM_NOT_FOUND properly', async () => {
  const serviceApproveMismatch = new InventoryService({
    approveTransfer: async () => {
      throw new Error('TRANSFER_SOURCE_BRANCH_MISMATCH: Selected supplying warehouse belongs to a different branch.')
    },
  } as unknown as InventoryRepository)

  await assert.rejects(
    async () => serviceApproveMismatch.approveTransfer('trf-1', 'user-1', {}, { sourceWarehouseId: 'wh-wrong' }),
    (err: any) => err.name === 'BadRequestError' && err.message.includes('TRANSFER_SOURCE_BRANCH_MISMATCH'),
  )

  const serviceAllocNotFound = new InventoryService({
    allocateTransfer: async () => {
      throw new Error('ITEM_NOT_FOUND: Allocated inventory item not found.')
    },
  } as unknown as InventoryRepository)

  await assert.rejects(
    async () => serviceAllocNotFound.allocateTransfer('trf-1', 'user-1', {}, { sourceWarehouseId: 'wh-1', items: [{ transferItemId: 'ti-1', inventoryItemId: 'missing' }] }),
    (err: any) => err.name === 'BadRequestError' && err.message.includes('ITEM_NOT_FOUND'),
  )

  const serviceAllocMismatch = new InventoryService({
    allocateTransfer: async () => {
      throw new Error('INELIGIBLE_ITEM: Allocated item is SOLD and cannot be reserved.')
    },
  } as unknown as InventoryRepository)

  await assert.rejects(
    async () => serviceAllocMismatch.allocateTransfer('trf-1', 'user-1', {}, { sourceWarehouseId: 'wh-1', items: [{ transferItemId: 'ti-1', inventoryItemId: 'sold-1' }] }),
    (err: any) => err.name === 'BadRequestError' && err.message.includes('INELIGIBLE_ITEM'),
  )
})

test('InventoryRepository.createIssue deducts partial bullion weight once and syncs exactly one MetalLedgerReference', async () => {
  const repo = new InventoryRepository()
  const origTransaction = prisma.$transaction
  const recordedItemUpdates: any[] = []
  const recordedBalanceUpdates: any[] = []
  const recordedInvLedgers: any[] = []
  const recordedMetalLedgers: any[] = []

  try {
    ;(prisma as any).$transaction = async (fn: (tx: any) => Promise<any>) => {
      const mockTx = {
        inventoryItem: {
          findFirst: async () => ({
            id: 'inv-gold-50g',
            sku: 'GBULL-24K-001',
            name: '999 Fine Gold Bar 50g',
            itemType: 'GOLD_BULLION',
            companyId: 'comp-1',
            branchId: 'br-1',
            warehouseId: 'wh-gold',
            locationId: 'bin-gold-1',
            productId: 'prod-gold-1',
            purity: '24K',
            quantity: new Prisma.Decimal(1),
            grossWeight: new Prisma.Decimal(50),
            netWeight: new Prisma.Decimal(50),
            fineWeight: new Prisma.Decimal(49.95),
            status: 'IN_STOCK',
            product: { metalType: 'GOLD', purity: '24K' },
          }),
          updateMany: async (args: any) => {
            recordedItemUpdates.push(args)
            return { count: 1 }
          },
          findUniqueOrThrow: async () => ({
            id: 'inv-gold-50g',
            sku: 'GBULL-24K-001',
            status: 'IN_STOCK',
            quantity: new Prisma.Decimal(1),
            grossWeight: new Prisma.Decimal(30),
            netWeight: new Prisma.Decimal(30),
            fineWeight: new Prisma.Decimal(29.97),
          }),
        },
        stockBalance: {
          findFirst: async () => ({
            id: 'bal-gold-1',
            quantityOnHand: new Prisma.Decimal(1),
            quantityAvailable: new Prisma.Decimal(1),
          }),
          update: async (args: any) => {
            recordedBalanceUpdates.push(args)
            return {}
          },
        },
        inventoryLedger: {
          create: async (args: any) => {
            recordedInvLedgers.push(args)
            return { id: 'inv-led-1', movementNumber: args.data.movementNumber, ...args.data }
          },
        },
        metalLedgerReference: {
          create: async (args: any) => {
            recordedMetalLedgers.push(args)
            return { id: 'mlr-1', ...args.data }
          },
        },
      }
      return fn(mockTx)
    }

    const res = await repo.createIssue(
      {
        inventoryItemId: 'inv-gold-50g',
        warehouseId: 'wh-gold',
        quantity: 1,
        grossWeight: 20,
        netWeight: 20,
        movementType: 'ISSUE',
        reason: 'Workshop Gold Issue',
      },
      {},
      'user-1'
    )

    assert.equal(recordedItemUpdates.length, 1, 'InventoryItem must be updated exactly once')
    assert.equal(Number(recordedItemUpdates[0].data.netWeight), 30)
    assert.equal(Number(recordedItemUpdates[0].data.grossWeight), 30)
    assert.equal(Number(recordedItemUpdates[0].data.fineWeight), 29.97)
    assert.equal(recordedItemUpdates[0].data.status, 'IN_STOCK')

    assert.equal(recordedBalanceUpdates.length, 1, 'StockBalance must be decremented once')
    assert.equal(Number(recordedBalanceUpdates[0].data.totalNetWeight.decrement), 20)

    assert.equal(recordedInvLedgers.length, 1, 'Exactly one InventoryLedger row must be created')
    assert.equal(recordedMetalLedgers.length, 1, 'Exactly one MetalLedgerReference row must be synced')
    assert.equal(recordedMetalLedgers[0].data.transactionType, 'METAL_ISSUE')
    assert.equal(Number(recordedMetalLedgers[0].data.debitWeight), 20)
    assert.equal(Number(recordedMetalLedgers[0].data.fineWeight), 19.98)
    assert.equal(recordedMetalLedgers[0].data.inventoryLedgerId, 'inv-led-1')
    assert.equal(res.ledger.id, 'inv-led-1')
  } finally {
    ;(prisma as any).$transaction = origTransaction
  }
})





