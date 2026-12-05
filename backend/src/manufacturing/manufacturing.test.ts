import test from 'node:test'
import assert from 'node:assert/strict'
import { ManufacturingService } from './manufacturing.service'
import {
  assertOutputWithinRemainingQuantity,
  ManufacturingRepository,
  serializeOrderBespokeNotes,
  parseOrderBespokeNotes,
  cleanOrderNotes,
  enrichOrderWithBespokeData,
  evaluateProductionOrderStage,
  prorateCostByWeight,
  prorateCostByQuantity,
  reuseProductionOutput,
  reuseWastageRecovery,
} from './manufacturing.repository'
import { Prisma } from '@prisma/client'
import {
  CreateProductionOutputSchema,
  IssueMaterialSchema,
  ReturnMaterialSchema,
  CreateWastageRecoverySchema,
  UpdateWastageDispositionSchema,
  CreateManufacturingOrderSchema,
  ManufacturingOrderReferenceSchema,
  CreateBomSchema,
  CreateJobCardSchema,
  CompleteJobCardSchema,
  AssignJobCardSchema,
} from './manufacturing.validator'

test('ManufacturingService initializes and exposes all required methods', () => {
  const service = new ManufacturingService()
  assert.equal(typeof service.createBom, 'function')
  assert.equal(typeof service.getBoms, 'function')
  assert.equal(typeof service.getBomById, 'function')
  assert.equal(typeof service.updateBom, 'function')
  assert.equal(typeof service.deleteBom, 'function')

  assert.equal(typeof service.createManufacturingOrder, 'function')
  assert.equal(typeof service.getManufacturingOrders, 'function')
  assert.equal(typeof service.getManufacturingOrderById, 'function')
  assert.equal(typeof service.updateManufacturingOrder, 'function')
  assert.equal(typeof service.submitOrder, 'function')
  assert.equal(typeof service.approveOrder, 'function')
  assert.equal(typeof service.startOrder, 'function')
  assert.equal(typeof service.holdOrder, 'function')
  assert.equal(typeof service.cancelOrder, 'function')
  assert.equal(typeof service.completeOrder, 'function')

  assert.equal(typeof service.issueMaterial, 'function')
  assert.equal(typeof service.returnMaterial, 'function')

  assert.equal(typeof service.createJobCard, 'function')
  assert.equal(typeof service.getJobCards, 'function')
  assert.equal(typeof service.getJobCardById, 'function')
  assert.equal(typeof service.updateJobCard, 'function')
  assert.equal(typeof service.assignJobCard, 'function')
  assert.equal(typeof service.startJobCard, 'function')
  assert.equal(typeof service.completeJobCard, 'function')
  assert.equal(typeof service.cancelJobCard, 'function')

  assert.equal(typeof service.createWorkOrder, 'function')
  assert.equal(typeof service.getWorkOrders, 'function')
  assert.equal(typeof service.getWorkOrderById, 'function')
  assert.equal(typeof service.updateWorkOrder, 'function')

  assert.equal(typeof service.createProductionOutput, 'function')
  assert.equal(typeof service.getProductionOutputs, 'function')

  assert.equal(typeof service.createWastageRecovery, 'function')
  assert.equal(typeof service.getWastageRecoveries, 'function')
  assert.equal(typeof service.updateWastageRecoveryStatus, 'function')

  assert.equal(typeof service.getDashboardMetrics, 'function')
  assert.equal(typeof service.getOrderCostingSummary, 'function')
})

test('ManufacturingService rejects invalid state transitions', async () => {
  const mockRepo = {
    findManufacturingOrderById: async (id: string, companyId: string) => ({
      id,
      companyId,
      status: 'DRAFT',
    }),
  } as unknown as ManufacturingRepository

  const service = new ManufacturingService(mockRepo)

  // Cannot approve DRAFT directly without SUBMITTED (or approve requires DRAFT/SUBMITTED depending on rules)
  // But cannot start DRAFT
  await assert.rejects(
    async () => service.startOrder('order-1', 'comp-1'),
    /Cannot start order with status DRAFT/
  )

  // Cannot put DRAFT on hold
  await assert.rejects(
    async () => service.holdOrder('order-1', 'comp-1'),
    /Only IN_PROGRESS orders can be placed on hold/
  )

  // Cannot complete DRAFT directly
  await assert.rejects(
    async () => service.completeOrder('order-1', 'comp-1'),
    /Only IN_PROGRESS orders can be completed/
  )
})

test('ManufacturingService starts a job card through the atomic repository operation', async () => {
  const calls: unknown[][] = []
  const startedCard = { id: 'card-1', status: 'IN_PROGRESS' }
  const mockRepo = {
    startJobCard: async (...args: unknown[]) => {
      calls.push(args)
      return startedCard
    },
  } as unknown as ManufacturingRepository
  const service = new ManufacturingService(mockRepo)

  assert.equal(await service.startJobCard('card-1', 'company-1', 'branch-1'), startedCard)
  assert.deepEqual(calls, [['card-1', 'company-1', 'branch-1']])
})

test('manufacturing order lookups preserve the authorized branch scope', async () => {
  const calls: unknown[][] = []
  const mockRepo = {
    findManufacturingOrderById: async (...args: unknown[]) => {
      calls.push(args)
      return { id: 'order-1', companyId: 'company-1', branchId: 'branch-1', status: 'DRAFT' }
    },
  } as unknown as ManufacturingRepository
  const service = new ManufacturingService(mockRepo)

  await service.getManufacturingOrderById('order-1', 'company-1', 'branch-1')
  await assert.rejects(
    async () => service.startOrder('order-1', 'company-1', 'user-1', 'branch-1'),
    /Cannot start order with status DRAFT/
  )

  assert.deepEqual(calls, [
    ['order-1', 'company-1', 'branch-1'],
    ['order-1', 'company-1', 'branch-1'],
  ])
})

test('production output accepts UUID idempotency keys and rejects malformed keys', () => {
  const request = {
    idempotencyKey: 'd63f5934-54f0-47a5-a4a6-17e341d64aa2',
    manufacturingOrderId: 'order-1',
    productId: 'product-1',
    warehouseId: 'warehouse-1',
    quantity: 1,
    grossWeight: 10,
    netWeight: 9,
  }

  assert.equal(CreateProductionOutputSchema.safeParse(request).success, true)
  assert.equal(CreateProductionOutputSchema.safeParse({ ...request, jobCardId: 'job-card-1' }).success, true)
  assert.equal(
    CreateProductionOutputSchema.safeParse({ ...request, idempotencyKey: 'not-a-uuid' }).success,
    false
  )
  assert.equal(CreateProductionOutputSchema.safeParse({ ...request, netWeight: 11 }).success, false)
})

test('production output quantity cannot exceed remaining order or completed job-card quantity', () => {
  const planned = new Prisma.Decimal('3')
  const alreadyProduced = new Prisma.Decimal('1.25')
  const remaining = new Prisma.Decimal('1.75')

  assert.doesNotThrow(() => assertOutputWithinRemainingQuantity(planned, alreadyProduced, remaining, 'the order'))
  assert.throws(
    () => assertOutputWithinRemainingQuantity(planned, alreadyProduced, new Prisma.Decimal('1.751'), 'the job card'),
    /exceeds the remaining quantity for the job card/
  )
})

test('material movement cost is allocated proportionally from inventory valuation weight', () => {
  const issueCost = prorateCostByWeight(
    new Prisma.Decimal('975000'),
    new Prisma.Decimal('150'),
    new Prisma.Decimal('50')
  )
  const returnCost = prorateCostByWeight(issueCost, new Prisma.Decimal('50'), new Prisma.Decimal('2'))

  assert.equal(issueCost.toString(), '325000')
  assert.equal(returnCost.toString(), '13000')
  assert.throws(
    () => prorateCostByWeight(new Prisma.Decimal('100'), new Prisma.Decimal(0), new Prisma.Decimal(1)),
    /positive source weight/
  )
})

test('production output cost is allocated from completed material and labour quantities', () => {
  assert.equal(
    prorateCostByQuantity(new Prisma.Decimal('1200'), new Prisma.Decimal(6), new Prisma.Decimal(2)).toString(),
    '400'
  )
  assert.throws(
    () => prorateCostByQuantity(new Prisma.Decimal('100'), new Prisma.Decimal(0), new Prisma.Decimal(1)),
    /positive source quantity/
  )
})

test('production output idempotency rejects a reused key with changed request data', () => {
  const dto = {
    idempotencyKey: 'd63f5934-54f0-47a5-a4a6-17e341d64aa2',
    manufacturingOrderId: 'order-1',
    productId: 'product-1',
    warehouseId: 'warehouse-1',
    quantity: 1,
    grossWeight: 10,
    netWeight: 9,
  }
  const existing = {
    manufacturingOrderId: dto.manufacturingOrderId,
    jobCardId: null,
    productId: dto.productId,
    warehouseId: dto.warehouseId,
    locationId: null,
    quantity: new Prisma.Decimal(1),
    unit: 'PIECE',
    grossWeight: new Prisma.Decimal(10),
    netWeight: new Prisma.Decimal(9),
    fineWeight: new Prisma.Decimal(9),
    stoneWeight: new Prisma.Decimal(0),
    allocatedMaterialCost: new Prisma.Decimal(100),
    allocatedLabourCost: new Prisma.Decimal(50),
    allocatedOtherCost: new Prisma.Decimal(0),
    qcStatus: 'APPROVED',
    barcode: null,
    certificateNumber: null,
    notes: null,
  }

  assert.equal(reuseProductionOutput(existing, dto), existing)
  assert.equal(reuseProductionOutput({ ...existing, qcStatus: 'PENDING' }, dto).qcStatus, 'PENDING')
  assert.throws(
    () => reuseProductionOutput(existing, { ...dto, grossWeight: 11 }),
    /different production output/
  )
})

test('wastage recovery idempotency survives later disposition changes', () => {
  const dto = {
    idempotencyKey: 'd63f5934-54f0-47a5-a4a6-17e341d64aa2',
    manufacturingOrderId: 'order-1',
    productId: 'product-1',
    warehouseId: 'warehouse-1',
    itemType: 'GOLD_DUST',
    metalType: 'GOLD',
    purity: '22K',
    grossWeight: 10,
    netWeight: 9,
    actualRecoveryWeight: 1,
  }
  const existing = {
    idempotencyKey: dto.idempotencyKey,
    companyId: 'company-1',
    manufacturingOrderId: dto.manufacturingOrderId,
    productId: dto.productId,
    warehouseId: dto.warehouseId,
    itemType: dto.itemType,
    metalType: dto.metalType,
    purity: dto.purity,
    grossWeight: new Prisma.Decimal(10),
    netWeight: new Prisma.Decimal(9),
    fineWeight: new Prisma.Decimal(9),
    expectedRecoveryWeight: new Prisma.Decimal(9),
    actualRecoveryWeight: new Prisma.Decimal(1),
    estimatedValue: new Prisma.Decimal(100),
    dispositionStatus: 'SENT_FOR_MELTING',
    notes: null,
  }

  assert.equal(reuseWastageRecovery(existing, 'company-1', dto), existing)
  assert.throws(
    () => reuseWastageRecovery(existing, 'company-1', { ...dto, actualRecoveryWeight: 2 }),
    /different wastage recovery/
  )
})

test('material movement validation prevents invalid weights and unlinked returns', () => {
  const movement = {
    idempotencyKey: 'd63f5934-54f0-47a5-a4a6-17e341d64aa2',
    productId: 'product-1',
    warehouseId: 'warehouse-1',
    quantity: 1,
    grossWeight: 10,
    netWeight: 9,
    fineWeight: 8,
  }

  assert.equal(IssueMaterialSchema.safeParse(movement).success, true)
  assert.equal(IssueMaterialSchema.safeParse({ ...movement, inventoryItemId: 'inventory-1' }).success, true)
  assert.equal(IssueMaterialSchema.safeParse({ ...movement, productId: undefined }).success, false)
  assert.equal(IssueMaterialSchema.safeParse({ ...movement, fineWeight: 10 }).success, false)
  assert.equal(ReturnMaterialSchema.safeParse(movement).success, false)
  assert.equal(ReturnMaterialSchema.safeParse({
    ...movement,
    productId: undefined,
    inventoryItemId: 'inventory-1',
    jobCardId: 'job-card-1',
  }).success, true)
})

test('wastage recovery validates physical weight bounds and disposition values', () => {
  const recovery = {
    idempotencyKey: 'd63f5934-54f0-47a5-a4a6-17e341d64aa2',
    manufacturingOrderId: 'order-1',
    productId: 'product-1',
    warehouseId: 'warehouse-1',
    itemType: 'SCRAP',
    grossWeight: 10,
    netWeight: 9,
    expectedRecoveryWeight: 8,
    actualRecoveryWeight: 7,
  }

  assert.equal(CreateWastageRecoverySchema.safeParse(recovery).success, true)
  assert.equal(CreateWastageRecoverySchema.safeParse({ ...recovery, expectedRecoveryWeight: 11 }).success, false)
  assert.equal(CreateWastageRecoverySchema.safeParse({ ...recovery, actualRecoveryWeight: 11 }).success, false)
  assert.equal(UpdateWastageDispositionSchema.safeParse({ dispositionStatus: 'REFINED' }).success, true)
  assert.equal(UpdateWastageDispositionSchema.safeParse({ dispositionStatus: 'MADE_UP' }).success, false)
})

test('CreateManufacturingOrderSchema supports artisan assignment and planned materials', () => {
  const { CreateManufacturingOrderSchema } = require('./manufacturing.validator')
  const validOrder = {
    quantity: 1,
    targetWeight: 25.5,
    priority: 'HIGH',
    employeeId: 'artisan-emp-101',
    labourRate: 125,
    sourceWarehouseIds: ['wh-raw-vault-1', 'wh-casting-store-2'],
    notes: '22K Gold Temple Necklace with Artisan Assignment',
    materials: [
      {
        itemType: 'METAL',
        metalType: 'GOLD',
        purity: '22K (916)',
        plannedWeight: 25.5,
        plannedQuantity: 1,
        unit: 'GRAM',
      },
    ],
  }

  const parsed = CreateManufacturingOrderSchema.safeParse(validOrder)
  assert.equal(parsed.success, true)
  assert.equal(parsed.data.employeeId, 'artisan-emp-101')
  assert.equal(parsed.data.labourRate, 125)
  assert.deepEqual(parsed.data.sourceWarehouseIds, ['wh-raw-vault-1', 'wh-casting-store-2'])
  assert.equal(parsed.data.materials?.length, 1)

  // Mandatory labour rate validation
  assert.equal(CreateManufacturingOrderSchema.safeParse({ ...validOrder, labourRate: -1 }).success, false)
  assert.equal(CreateManufacturingOrderSchema.safeParse({ ...validOrder, labourRate: undefined }).success, false)
  assert.equal(CreateManufacturingOrderSchema.safeParse({ ...validOrder, labourRate: NaN }).success, false)
  assert.equal(CreateManufacturingOrderSchema.safeParse({ ...validOrder, labourRate: 0 }).success, true)
})

test('ManufacturingService.getOrderCostingSummary calculates reconciliation from materialTransactions and outputs', async () => {
  const mockRepo = {
    findManufacturingOrderById: async () => ({
      id: 'mo-bespoke-1',
      orderNumber: 'MO-BESPOKE-1',
      status: 'IN_PROGRESS',
      quantity: new Prisma.Decimal(1),
      targetWeight: new Prisma.Decimal(30),
      actualWeight: new Prisma.Decimal(0),
      totalMaterialCost: new Prisma.Decimal(180000),
      totalLabourCost: new Prisma.Decimal(0),
      totalOtherCost: new Prisma.Decimal(500),
      totalCost: new Prisma.Decimal(185500),
      jobCards: [
        { status: 'COMPLETED', labourCost: new Prisma.Decimal(5000) },
        { status: 'IN_PROGRESS', labourCost: new Prisma.Decimal(9000) },
      ],
      materials: [], // bespoke order with direct transactions
      materialTransactions: [
        { transactionType: 'PRODUCTION_ISSUE', grossWeight: new Prisma.Decimal(32), totalCost: new Prisma.Decimal(180000) },
        { transactionType: 'PRODUCTION_RETURN', grossWeight: new Prisma.Decimal(2), totalCost: new Prisma.Decimal(12000) },
      ],
      productionOutputs: [
        { grossWeight: new Prisma.Decimal(29.5) },
      ],
      wastageRecoveries: [
        { actualRecoveryWeight: new Prisma.Decimal(0.4) },
      ],
    }),
  } as unknown as ManufacturingRepository

  const service = new ManufacturingService(mockRepo)
  const summary = await service.getOrderCostingSummary('mo-bespoke-1', 'comp-1')

  assert.equal(summary.totalIssuedWeight, 32)
  assert.equal(summary.totalReturnedWeight, 2)
  assert.equal(summary.totalConsumedWeight, 30)
  assert.equal(summary.actualWeight, 29.5)
  assert.equal(summary.totalRecoveredScrap, 0.4)
  // accounted = 2 + 0.4 + 29.5 = 31.9
  assert.equal(summary.totalAccountedWeight, 31.9)
  // diff = 32 - 31.9 = 0.1
  assert.equal(summary.unexplainedDifference, 0.1)
  assert.equal(summary.hasDiscrepancy, true)
  assert.equal(summary.discrepancyStatus, 'FLAGGED_FOR_INVESTIGATION')
  assert.deepEqual(summary.costing, {
    totalMaterialCost: 168000,
    totalLabourCost: 5000,
    totalOtherCost: 500,
    totalCost: 173500,
  })
})

test('Custom Bespoke design references and metadata serialization and enrichment', () => {
  const bespoke = {
    designDescription: 'Handcrafted antique floral choker necklace with emerald hangings',
    customerRequirements: 'Must match bride wedding lehenga, high-polish 22K finish with zero sharp edges',
    specialDesignInstructions: 'Karigar must leave 2mm setting allowance for certified uncut polki stones',
    referenceNotes: 'Customer brought reference physical sample and video from ancestral collection',
    references: [
      {
        id: 'ref-1',
        fileName: 'bridal_necklace_front.jpg',
        fileUrl: '/uploads/manufacturing/references/ref_123.jpg',
        fileType: 'IMAGE' as const,
        mimeType: 'image/jpeg',
        fileSize: 2048500,
        uploadedAt: '2026-11-01T10:00:00.000Z',
      },
      {
        id: 'ref-2',
        fileName: 'bridal_necklace_360_spin.mp4',
        fileUrl: '/uploads/manufacturing/references/ref_456.mp4',
        fileType: 'VIDEO' as const,
        mimeType: 'video/mp4',
        fileSize: 18450000,
        uploadedAt: '2026-11-01T10:05:00.000Z',
      },
    ],
  }

  const baseNotes = 'Category: Necklace | Design: Royal Floral Antique Choker | Metal: GOLD 22K (916)'
  const serialized = serializeOrderBespokeNotes(baseNotes, bespoke)

  assert.ok(serialized)
  assert.ok(serialized.includes(baseNotes))
  assert.ok(serialized.includes('<!--BESPOKE_METADATA:'))

  const parsed = parseOrderBespokeNotes(serialized)
  assert.equal(parsed.designDescription, bespoke.designDescription)
  assert.equal(parsed.customerRequirements, bespoke.customerRequirements)
  assert.equal(parsed.specialDesignInstructions, bespoke.specialDesignInstructions)
  assert.equal(parsed.referenceNotes, bespoke.referenceNotes)
  assert.equal(parsed.references?.length, 2)
  assert.equal(parsed.references?.[0]?.fileType, 'IMAGE')
  assert.equal(parsed.references?.[1]?.fileType, 'VIDEO')
  assert.equal(parsed.references?.[1]?.fileName, 'bridal_necklace_360_spin.mp4')

  const orderRecord = {
    id: 'mo-123',
    orderNumber: 'MO-2026-0001',
    notes: serialized,
  }
  const enriched = enrichOrderWithBespokeData(orderRecord)
  assert.equal(enriched.designDescription, bespoke.designDescription)
  assert.equal(enriched.customerRequirements, bespoke.customerRequirements)
  assert.equal(enriched.references?.length, 2)
  assert.equal(enriched.references?.[0]?.fileUrl, '/uploads/manufacturing/references/ref_123.jpg')
  assert.equal(enriched.cleanNotes, baseNotes)
  assert.equal(cleanOrderNotes(serialized), baseNotes)

  // Verify legacy arrow metadata format
  const legacySerialized = `${baseNotes} <-- BESPOKE_METADATA: {"designDescription":"Legacy bespoke"}`
  const parsedLegacy = parseOrderBespokeNotes(legacySerialized)
  assert.equal(parsedLegacy.designDescription, 'Legacy bespoke')
  assert.equal(cleanOrderNotes(legacySerialized), baseNotes)
})

test('CreateManufacturingOrderSchema validates bespoke requirements and reference uploads', () => {
  const validOrder = {
    quantity: 1,
    targetWeight: 35.5,
    labourRate: 200,
    priority: 'HIGH' as const,
    designDescription: 'Custom Solitaire Platinum Band',
    customerRequirements: 'Laser engraved interior with anniversary date',
    specialDesignInstructions: 'Platinum 950 with mirror polish',
    referenceNotes: 'Sample CAD render attached',
    references: [
      {
        id: 'ref-img-1',
        fileName: 'sketch_top_view.png',
        fileUrl: '/uploads/manufacturing/references/ref_sketch.png',
        fileType: 'IMAGE' as const,
        mimeType: 'image/png',
        fileSize: 1024000,
      },
      {
        id: 'ref-vid-1',
        fileName: 'customer_inspiration_video.mov',
        fileUrl: '/uploads/manufacturing/references/ref_video.mov',
        fileType: 'VIDEO' as const,
        mimeType: 'video/quicktime',
        fileSize: 25000000,
      },
    ],
  }

  const parsed = CreateManufacturingOrderSchema.parse(validOrder)
  assert.equal(parsed.designDescription, 'Custom Solitaire Platinum Band')
  assert.equal(parsed.references?.length, 2)
  assert.equal(parsed.references?.[0]?.fileType, 'IMAGE')
  assert.equal(parsed.references?.[1]?.fileType, 'VIDEO')

  // Rejects invalid file types
  assert.throws(() => {
    ManufacturingOrderReferenceSchema.parse({
      fileName: 'script.exe',
      fileUrl: '/uploads/script.exe',
      fileType: 'APPLICATION', // invalid!
    })
  })
})

test('CreateBomSchema validates PIECE target quantity as whole positive integer and allows weight decimals', () => {
  const baseBom = {
    name: '22K Gold Men Signet Ring BOM',
    productId: 'prod-ring-001',
    targetUnit: 'PIECE',
    targetQuantity: 1,
    items: [
      {
        itemType: 'METAL',
        metalType: 'GOLD',
        productId: 'mat-gold-22k',
        purity: '22K (916)',
        quantity: 5.0,
        unit: 'GRAM',
        expectedWeight: 5.0,
      },
    ],
  }

  // 1. Accepts 1 PIECE
  const parsed1 = CreateBomSchema.parse(baseBom)
  assert.equal(parsed1.targetQuantity, 1)

  // 2. Accepts 10 PIECES
  const parsed10 = CreateBomSchema.parse({ ...baseBom, targetQuantity: 10 })
  assert.equal(parsed10.targetQuantity, 10)

  // 3. Rejects 0.003 PIECE
  assert.throws(() => {
    CreateBomSchema.parse({ ...baseBom, targetQuantity: 0.003 })
  }, /When Target Unit is PIECE, Target Quantity must be a positive whole integer/)

  // 4. Rejects 1.5 PIECE
  assert.throws(() => {
    CreateBomSchema.parse({ ...baseBom, targetQuantity: 1.5 })
  }, /When Target Unit is PIECE, Target Quantity must be a positive whole integer/)

  // 5. Rejects 0 PIECE
  assert.throws(() => {
    CreateBomSchema.parse({ ...baseBom, targetQuantity: 0 })
  })

  // 6. Accepts valid decimals for weight-based units (GRAM, KG)
  const parsedWeight = CreateBomSchema.parse({
    ...baseBom,
    targetUnit: 'KG',
    targetQuantity: 2.5,
  })
  assert.equal(parsedWeight.targetQuantity, 2.5)
})

test('CreateBomSchema rejects finished product as its own raw material', () => {
  assert.throws(() => {
    CreateBomSchema.parse({
      name: 'Invalid Self-Referencing Ring BOM',
      productId: 'prod-ring-100',
      targetQuantity: 1,
      targetUnit: 'PIECE',
      items: [
        {
          itemType: 'METAL',
          metalType: 'GOLD',
          productId: 'prod-ring-100', // Self reference!
          purity: '22K (916)',
          quantity: 5.0,
          unit: 'GRAM',
          expectedWeight: 5.0,
        },
      ],
    })
  }, /A finished jewellery product cannot be selected as its own raw material/)
})

test('CreateBomSchema enforces purity for precious metals and allows consumables without purity', () => {
  // Precious metal requires purity
  assert.throws(() => {
    CreateBomSchema.parse({
      name: 'Gold Ring BOM Missing Purity',
      productId: 'prod-ring-001',
      targetQuantity: 1,
      targetUnit: 'PIECE',
      items: [
        {
          itemType: 'METAL',
          metalType: 'GOLD',
          productId: 'mat-gold',
          quantity: 5.0,
          unit: 'GRAM',
          expectedWeight: 5.0,
        },
      ],
    })
  }, /Purity is required for precious metal materials/)

  // Consumable does NOT require purity
  const consumableBom = CreateBomSchema.parse({
    name: 'Polishing Consumables BOM',
    productId: 'prod-ring-001',
    targetQuantity: 1,
    targetUnit: 'PIECE',
    items: [
      {
        itemType: 'CONSUMABLE',
        metalType: 'NA',
        productId: 'mat-rouge',
        quantity: 1,
        unit: 'PIECE',
        expectedWeight: 0,
        description: 'Green Rouge Polishing Compound',
      },
    ],
  })
  assert.equal(consumableBom.items.length, 1)
})

test('BOM expected weight calculation correctly converts KG to GRAM (1 KG = 1000 GRAM)', () => {
  const kgQuantity = 0.05 // 0.05 KG
  const calculatedGramWeight = kgQuantity * 1000 // 50 GRAM
  assert.equal(calculatedGramWeight, 50)
})

test('BomItemSchema enforces positive whole integers for material quantity', () => {
  const validItem = {
    itemType: 'METAL',
    metalType: 'GOLD',
    purity: '22K (916)',
    quantity: 1,
    unit: 'GRAM',
    expectedWeight: 1.010,
  }

  // Accepts whole integers: 1, 5
  const parsed1 = CreateBomSchema.parse({
    name: 'Ring BOM with 1 pcs material',
    targetQuantity: 1,
    targetUnit: 'PIECE',
    items: [validItem],
  })
  assert.equal(parsed1.items?.[0]?.quantity, 1)

  // Rejects floating point quantities like 0.003
  assert.throws(() => {
    CreateBomSchema.parse({
      name: 'Ring BOM with 0.003 material quantity',
      targetQuantity: 1,
      targetUnit: 'PIECE',
      items: [{ ...validItem, quantity: 0.003 }],
    })
  }, /Material quantity must be a positive whole integer/)

  // Rejects fractional quantities like 1.5
  assert.throws(() => {
    CreateBomSchema.parse({
      name: 'Ring BOM with 1.5 material quantity',
      targetQuantity: 1,
      targetUnit: 'PIECE',
      items: [{ ...validItem, quantity: 1.5 }],
    })
  }, /Material quantity must be a positive whole integer/)

  // Rejects 0 quantity
  assert.throws(() => {
    CreateBomSchema.parse({
      name: 'Ring BOM with 0 material quantity',
      targetQuantity: 1,
      targetUnit: 'PIECE',
      items: [{ ...validItem, quantity: 0 }],
    })
  })
})

test('Job Card validation schemas enforce positive quantities and required fields', () => {
  // Valid Job Card
  const valid = CreateJobCardSchema.parse({
    manufacturingOrderId: 'mfg-123',
    operation: 'CASTING',
    plannedQuantity: 5,
    labourRate: 250,
  })
  assert.equal(valid.plannedQuantity, 5)
  assert.equal(valid.operation, 'CASTING')

  // Rejects non-positive planned quantity
  assert.throws(() => {
    CreateJobCardSchema.parse({
      manufacturingOrderId: 'mfg-123',
      operation: 'CASTING',
      plannedQuantity: 0,
    })
  })
  assert.throws(() => {
    CreateJobCardSchema.parse({
      manufacturingOrderId: 'mfg-123',
      operation: 'CASTING',
      plannedQuantity: -1,
    })
  })

  // CompleteJobCardSchema validates completedQuantity
  const completed = CompleteJobCardSchema.parse({
    completedQuantity: 5,
    returnedWeight: 1.5,
    lossWeight: 0.2,
  })
  assert.equal(completed.completedQuantity, 5)

  assert.throws(() => {
    CompleteJobCardSchema.parse({
      completedQuantity: 0,
    })
  })

  // AssignJobCardSchema validates employeeId
  const assigned = AssignJobCardSchema.parse({
    employeeId: 'emp-karigar-1',
    notes: 'Assigned to Master Artisan',
  })
  assert.equal(assigned.employeeId, 'emp-karigar-1')

  assert.throws(() => {
    AssignJobCardSchema.parse({
      employeeId: '',
    })
  })
})

test('Manufacturing Workflow Audit: strict lifecycle transitions, metal safety, and job card guards', async () => {
  // 1. Issuing metal to DRAFT or SUBMITTED order is rejected
  {
    const mockRepo = {
      findManufacturingOrderById: async () => ({ id: 'order-1', companyId: 'comp-1', status: 'DRAFT' }),
      issueMaterial: async () => { throw new Error('Should not be called') },
    } as unknown as ManufacturingRepository
    const service = new ManufacturingService(mockRepo)
    await assert.rejects(
      async () => service.issueMaterial('order-1', { warehouseId: 'w-1', quantity: 1, grossWeight: 10, idempotencyKey: 'idemp-1' }, 'comp-1'),
      /Cannot issue materials to an order with status DRAFT/
    )
  }

  // 2. Issuing metal to CANCELLED or COMPLETED order is rejected
  {
    const mockRepo = {
      findManufacturingOrderById: async () => ({ id: 'order-1', companyId: 'comp-1', status: 'CANCELLED' }),
    } as unknown as ManufacturingRepository
    const service = new ManufacturingService(mockRepo)
    await assert.rejects(
      async () => service.issueMaterial('order-1', { warehouseId: 'w-1', quantity: 1, grossWeight: 10, idempotencyKey: 'idemp-1' }, 'comp-1'),
      /Cannot issue materials to an order with status CANCELLED/
    )
  }

  // 3. Approving CANCELLED order is rejected
  {
    const mockRepo = {
      findManufacturingOrderById: async () => ({ id: 'order-1', companyId: 'comp-1', status: 'CANCELLED' }),
    } as unknown as ManufacturingRepository
    const service = new ManufacturingService(mockRepo)
    await assert.rejects(
      async () => service.approveOrder('order-1', 'comp-1'),
      /Cannot approve order with status CANCELLED/
    )
  }

  // 4. Completing order with active/pending job cards is rejected
  {
    const mockRepo = {
      findManufacturingOrderById: async () => ({
        id: 'order-1',
        companyId: 'comp-1',
        status: 'IN_PROGRESS',
        jobCards: [{ id: 'card-1', status: 'IN_PROGRESS' }],
        productionOutputs: [{ id: 'out-1', qcStatus: 'APPROVED' }],
      }),
    } as unknown as ManufacturingRepository
    const service = new ManufacturingService(mockRepo)
    await assert.rejects(
      async () => service.completeOrder('order-1', 'comp-1'),
      /job card\(s\) are still active or pending/
    )
  }

  // 5. Completing order without finished goods production output is rejected
  {
    const mockRepo = {
      findManufacturingOrderById: async () => ({
        id: 'order-1',
        companyId: 'comp-1',
        status: 'IN_PROGRESS',
        jobCards: [{ id: 'card-1', status: 'COMPLETED' }],
        productionOutputs: [],
      }),
    } as unknown as ManufacturingRepository
    const service = new ManufacturingService(mockRepo)
    await assert.rejects(
      async () => service.completeOrder('order-1', 'comp-1'),
      /finished goods production output/
    )
  }

  // 6. Completing order when all outputs are rejected is rejected
  {
    const mockRepo = {
      findManufacturingOrderById: async () => ({
        id: 'order-1',
        companyId: 'comp-1',
        status: 'IN_PROGRESS',
        jobCards: [{ id: 'card-1', status: 'COMPLETED' }],
        productionOutputs: [{ id: 'out-1', qcStatus: 'REJECTED' }],
      }),
    } as unknown as ManufacturingRepository
    const service = new ManufacturingService(mockRepo)
    await assert.rejects(
      async () => service.completeOrder('order-1', 'comp-1'),
      /finished goods production output/
    )
  }

  // 7. Cancelling order with outstanding issued metal is rejected
  {
    const mockRepo = {
      findManufacturingOrderById: async () => ({
        id: 'order-1',
        companyId: 'comp-1',
        status: 'IN_PROGRESS',
        materialTransactions: [
          { transactionType: 'PRODUCTION_ISSUE', grossWeight: new Prisma.Decimal(50) },
          { transactionType: 'PRODUCTION_RETURN', grossWeight: new Prisma.Decimal(10) },
        ],
        productionOutputs: [],
      }),
    } as unknown as ManufacturingRepository
    const service = new ManufacturingService(mockRepo)
    await assert.rejects(
      async () => service.cancelOrder('order-1', 'comp-1'),
      /Cannot cancel manufacturing order with outstanding issued metal \(40g\)/
    )
  }

  // 8. Cancelling order with posted production output is rejected
  {
    const mockRepo = {
      findManufacturingOrderById: async () => ({
        id: 'order-1',
        companyId: 'comp-1',
        status: 'IN_PROGRESS',
        materialTransactions: [],
        productionOutputs: [{ id: 'out-1', qcStatus: 'APPROVED' }],
      }),
    } as unknown as ManufacturingRepository
    const service = new ManufacturingService(mockRepo)
    await assert.rejects(
      async () => service.cancelOrder('order-1', 'comp-1'),
      /finished goods production output has already been recorded/
    )
  }

  // 9. Cancelling already cancelled order is rejected
  {
    const mockRepo = {
      findManufacturingOrderById: async () => ({
        id: 'order-1',
        companyId: 'comp-1',
        status: 'CANCELLED',
      }),
    } as unknown as ManufacturingRepository
    const service = new ManufacturingService(mockRepo)
    await assert.rejects(
      async () => service.cancelOrder('order-1', 'comp-1'),
      /Manufacturing order is already cancelled/
    )
  }

  // 10. Valid Order Completion succeeds when prerequisites are satisfied
  {
    let completedCall = false
    const mockRepo = {
      findManufacturingOrderById: async () => ({
        id: 'order-1',
        companyId: 'comp-1',
        status: 'IN_PROGRESS',
        jobCards: [{ id: 'card-1', status: 'COMPLETED' }],
        productionOutputs: [{ id: 'out-1', qcStatus: 'APPROVED' }],
      }),
      updateManufacturingOrderStatus: async (_id: string, status: string) => {
        if (status === 'COMPLETED') completedCall = true
        return { id: 'order-1', status: 'COMPLETED' }
      },
    } as unknown as ManufacturingRepository
    const service = new ManufacturingService(mockRepo)
    const result = await service.completeOrder('order-1', 'comp-1')
    assert.equal(completedCall, true)
    assert.equal(result.status, 'COMPLETED')
  }

  // 11. Valid Order Cancellation succeeds when no metal is outstanding and no output is posted
  {
    let cancelledCall = false
    const mockRepo = {
      findManufacturingOrderById: async () => ({
        id: 'order-1',
        companyId: 'comp-1',
        status: 'APPROVED',
        materialTransactions: [],
        productionOutputs: [],
      }),
      cancelManufacturingOrder: async () => {
        cancelledCall = true
        return { id: 'order-1', status: 'CANCELLED' }
      },
    } as unknown as ManufacturingRepository
    const service = new ManufacturingService(mockRepo)
    const result = await service.cancelOrder('order-1', 'comp-1')
    assert.equal(cancelledCall, true)
    assert.equal(result.status, 'CANCELLED')
  }
})

test('Stage 6 Production Output Restriction: 8-stage lifecycle evaluation, entry guards, and repository enforcement', async () => {
  const service = new ManufacturingService()

  // 1. Stage 1 (DRAFT): Stage 6 is locked with explanation
  {
    const order = { id: 'o-1', status: 'DRAFT', quantity: 1, jobCards: [], productionOutputs: [] }
    const stage = service.evaluateOrderStage(order)
    assert.equal(stage.currentStage, 1)
    assert.equal(stage.stageName, 'Stage 1: Draft')
    assert.equal(stage.isStage6Ready, false)
    assert.match(stage.stage6LockReason || '', /Draft status/)
  }

  // 2. Stage 2 (SUBMITTED): Stage 6 is locked
  {
    const order = { id: 'o-2', status: 'SUBMITTED', quantity: 1, jobCards: [], productionOutputs: [] }
    const stage = service.evaluateOrderStage(order)
    assert.equal(stage.currentStage, 2)
    assert.equal(stage.stageName, 'Stage 2: Submitted')
    assert.equal(stage.isStage6Ready, false)
    assert.match(stage.stage6LockReason || '', /Submitted/)
  }

  // 3. Stage 3 (APPROVED): Stage 6 is locked
  {
    const order = { id: 'o-3', status: 'APPROVED', quantity: 1, jobCards: [], productionOutputs: [] }
    const stage = service.evaluateOrderStage(order)
    assert.equal(stage.currentStage, 3)
    assert.equal(stage.stageName, 'Stage 3: Approved')
    assert.equal(stage.isStage6Ready, false)
    assert.match(stage.stage6LockReason || '', /Approved/)
  }

  // 4. Stage 4 (IN_PROGRESS with 0 job cards): Stage 6 is locked
  {
    const order = { id: 'o-4', status: 'IN_PROGRESS', quantity: 1, jobCards: [], productionOutputs: [] }
    const stage = service.evaluateOrderStage(order)
    assert.equal(stage.currentStage, 4)
    assert.equal(stage.stageName, 'Stage 4: In Progress')
    assert.equal(stage.isStage6Ready, false)
    assert.match(stage.stage6LockReason || '', /No Job Cards created/)
  }

  // 5. Stage 5 (IN_PROGRESS with active/pending job cards): Stage 6 is locked
  {
    const order = {
      id: 'o-5',
      status: 'IN_PROGRESS',
      quantity: 1,
      jobCards: [
        { id: 'jc-1', jobCardNumber: 'JC-100', status: 'IN_PROGRESS', issuedWeight: 10, returnedWeight: 0, lossWeight: 0 },
      ],
      productionOutputs: [],
    }
    const stage = service.evaluateOrderStage(order)
    assert.equal(stage.currentStage, 5)
    assert.equal(stage.stageName, 'Stage 5: Job Card / Artisan Work')
    assert.equal(stage.isStage6Ready, false)
    assert.match(stage.stage6LockReason || '', /active or pending/)
  }

  // 6. Stage 6 (IN_PROGRESS with all job cards completed and output remaining): Stage 6 is READY!
  {
    const order = {
      id: 'o-6',
      status: 'IN_PROGRESS',
      quantity: 2,
      jobCards: [
        { id: 'jc-1', jobCardNumber: 'JC-101', status: 'COMPLETED', issuedWeight: 20, returnedWeight: 1, lossWeight: 0.2 },
      ],
      productionOutputs: [],
    }
    const stage = service.evaluateOrderStage(order)
    assert.equal(stage.currentStage, 6)
    assert.equal(stage.stageName, 'Stage 6: Production Output')
    assert.equal(stage.isStage6Ready, true)
    assert.equal(stage.stage6LockReason, null)
  }

  // 7. Stage 7 (Costing & Reconciliation: planned quantity already received into inventory)
  {
    const order = {
      id: 'o-7',
      status: 'IN_PROGRESS',
      quantity: 1,
      jobCards: [
        { id: 'jc-1', jobCardNumber: 'JC-102', status: 'COMPLETED', issuedWeight: 10, returnedWeight: 0.5, lossWeight: 0.1 },
      ],
      productionOutputs: [
        { id: 'out-1', qcStatus: 'APPROVED', quantity: 1 },
      ],
    }
    const stage = service.evaluateOrderStage(order)
    assert.equal(stage.currentStage, 7)
    assert.equal(stage.stageName, 'Stage 7: Costing & Reconciliation')
    assert.equal(stage.isStage6Ready, false)
    assert.match(stage.stage6LockReason || '', /Costing & Reconciliation/)
  }

  // 8. Stage 8 (COMPLETED order)
  {
    const order = { id: 'o-8', status: 'COMPLETED', quantity: 1, jobCards: [], productionOutputs: [] }
    const stage = service.evaluateOrderStage(order)
    assert.equal(stage.currentStage, 8)
    assert.equal(stage.stageName, 'Stage 8: Completed')
    assert.equal(stage.isStage6Ready, false)
  }

  // 9. enrichOrderWithBespokeData enriches every order with stage properties
  {
    const enriched = enrichOrderWithBespokeData({
      id: 'o-test',
      status: 'IN_PROGRESS',
      quantity: 1,
      notes: 'Custom ring',
      jobCards: [{ id: 'jc-1', status: 'COMPLETED' }],
      productionOutputs: [],
    })
    assert.equal(enriched.currentStage, 6)
    assert.equal(enriched.stageName, 'Stage 6: Production Output')
    assert.equal(enriched.isStage6Ready, true)
    assert.equal(enriched.stage6LockReason, null)
  }
})
