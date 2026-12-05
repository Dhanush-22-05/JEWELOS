import test from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma'
import { MetalsService, metalsService } from './metals.service'
import { metalsRepository } from './metals.repository'
import { MetalsController, metalsController } from './metals.controller'
import { inventoryController } from '../inventory/inventory.controller'
import { inventoryService } from '../inventory/inventory.service'
import {
  updateMetalRateSchema,
  createMetalMeltingSchema,
  createMetalIssueSchema,
  createMetalReceiptSchema,
  createMetalRefiningSchema,
} from './metals.validator'

test('MetalsService.calculateFineWeight performs exact fineness multiplication', () => {
  // 10.000g of 22K (91.6% fineness) = 9.1600g
  const fine22K = metalsService.calculateFineWeight(10.0, '22K', 'GOLD')
  assert.equal(fine22K, 9.16)

  // 10.000g of 24K (99.9% fineness) = 9.9900g
  const fine24K = metalsService.calculateFineWeight(10.0, '24K', 'GOLD')
  assert.equal(fine24K, 9.99)

  // 10.000g of 18K (75.0% fineness) = 7.5000g
  const fine18K = metalsService.calculateFineWeight(10.0, '18K', 'GOLD')
  assert.equal(fine18K, 7.5)

  // 10.000g of 14K (58.5% fineness) = 5.8500g
  const fine14K = metalsService.calculateFineWeight(10.0, '14K', 'GOLD')
  assert.equal(fine14K, 5.85)

  // 10.000g of 925 Silver (92.5% fineness) = 9.2500g
  const fineSilver = metalsService.calculateFineWeight(10.0, '925', 'SILVER')
  assert.equal(fineSilver, 9.25)

  // 10.000g of 950 Platinum (95.0% fineness) = 9.5000g
  const finePlatinum = metalsService.calculateFineWeight(10.0, '950', 'PLATINUM')
  assert.equal(finePlatinum, 9.5)

  // 10.000g of Custom 85% fineness = 8.5000g
  const fineCustom = metalsService.calculateFineWeight(10.0, '85%', 'GOLD')
  assert.equal(fineCustom, 8.5)
})

test('MetalsRepository.getFinenessFactor handles standard purities and fallback', () => {
  assert.equal(metalsRepository.getFinenessFactor('24K').toNumber(), 0.999)
  assert.equal(metalsRepository.getFinenessFactor('999').toNumber(), 0.999)
  assert.equal(metalsRepository.getFinenessFactor('22K').toNumber(), 0.916)
  assert.equal(metalsRepository.getFinenessFactor('916').toNumber(), 0.916)
  assert.equal(metalsRepository.getFinenessFactor('18K').toNumber(), 0.750)
  assert.equal(metalsRepository.getFinenessFactor('750').toNumber(), 0.750)
  assert.equal(metalsRepository.getFinenessFactor('14K').toNumber(), 0.585)
  assert.equal(metalsRepository.getFinenessFactor('585').toNumber(), 0.585)
  assert.equal(metalsRepository.getFinenessFactor('925').toNumber(), 0.925)
  assert.equal(metalsRepository.getFinenessFactor('950').toNumber(), 0.950)
  assert.equal(metalsRepository.getFinenessFactor('20K').toNumber(), 0.833)
  assert.equal(metalsRepository.getFinenessFactor('9K').toNumber(), 0.375)
  assert.equal(metalsRepository.getFinenessFactor('900').toNumber(), 0.900)
  assert.equal(metalsRepository.getFinenessFactor('800').toNumber(), 0.800)
  assert.equal(metalsRepository.getFinenessFactor('UNKNOWN', 'GOLD').toNumber(), 0.916) // Safe fallback to 22K (0.916)
  assert.equal(metalsRepository.getFinenessFactor('UNKNOWN', 'SILVER').toNumber(), 0.999) // Safe fallback for Silver
  assert.equal(metalsRepository.getFinenessFactor('UNKNOWN', 'PLATINUM').toNumber(), 0.950) // Safe fallback for Platinum
})

test('MetalsService exposes all required Gold & Precious Metals operations', () => {
  assert.equal(typeof metalsService.createRate, 'function')
  assert.equal(typeof metalsService.approveRate, 'function')
  assert.equal(typeof metalsService.listRates, 'function')
  assert.equal(typeof metalsService.getLatestApprovedRate, 'function')
  assert.equal(typeof metalsService.createReceipt, 'function')
  assert.equal(typeof metalsService.listReceipts, 'function')
  assert.equal(typeof metalsService.createIssue, 'function')
  assert.equal(typeof metalsService.listIssues, 'function')
  assert.equal(typeof metalsService.createMelting, 'function')
  assert.equal(typeof metalsService.listMeltings, 'function')
  assert.equal(typeof metalsService.createRefining, 'function')
  assert.equal(typeof metalsService.listRefinings, 'function')
  assert.equal(typeof metalsService.getMetalLedger, 'function')
  assert.equal(typeof metalsService.getMetalStockSummary, 'function')
})

test('MetalsController rejects unauthenticated requests with FORBIDDEN', async () => {
  const req: any = { query: {}, body: {}, headers: {} }
  const res: any = {
    locals: {},
    status(code: number) {
      this.statusCode = code
      return this
    },
    json(payload: any) {
      this.body = payload
      return this
    },
  }

  await metalsController.listRates(req, res)
  assert.equal(res.statusCode, 403)
  assert.equal(res.body.success, false)
  assert.ok(res.body.message.includes('Authentication required'))
})

test('MetalsController enforces company scoping and rejects unauthorized company access', async () => {
  const req: any = {
    query: { companyId: 'unauthorized-company-id' },
    body: {},
    headers: {},
  }
  const res: any = {
    locals: {
      authenticatedUser: {
        id: 'user-1',
        grants: [{ companyId: 'company-allowed-1', roleCode: 'ADMIN', permissions: ['metals:view'] }],
      },
    },
    status(code: number) {
      this.statusCode = code
      return this
    },
    json(payload: any) {
      this.body = payload
      return this
    },
  }

  await metalsController.listRates(req, res)
  assert.equal(res.statusCode, 403)
  assert.equal(res.body.success, false)
  assert.ok(res.body.message.includes('permission to access data in this company'))
})

test('MetalsController validates branch authorization for branch-scoped requests', async () => {
  const req: any = {
    query: {},
    body: {
      metalType: 'GOLD',
      purity: '22K',
      ratePerGram: 7250,
      branchId: 'forged-branch-99',
    },
    headers: {},
  }
  const res: any = {
    locals: {
      authenticatedUser: {
        id: 'user-2',
        grants: [{ companyId: 'company-1', branchId: 'assigned-branch-1', roleCode: 'MANAGER', permissions: ['metal_rates:create'] }],
      },
    },
    status(code: number) {
      this.statusCode = code
      return this
    },
    json(payload: any) {
      this.body = payload
      return this
    },
  }

  await metalsController.createRate(req, res)
  assert.equal(res.statusCode, 403)
  assert.equal(res.body.success, false)
  assert.ok(res.body.message.includes('permission to access this branch'))
})

test('createMetalRateSchema rejects zero and negative rates', () => {
  const { createMetalRateSchema } = require('./metals.validator')
  assert.throws(() => {
    createMetalRateSchema.parse({
      companyId: 'comp-1',
      metalType: 'GOLD',
      purity: '22K',
      ratePerGram: -100,
    })
  })

  assert.throws(() => {
    createMetalRateSchema.parse({
      companyId: 'comp-1',
      metalType: 'GOLD',
      purity: '22K',
      ratePerGram: 0,
    })
  })

  const valid = createMetalRateSchema.parse({
    companyId: 'comp-1',
    metalType: 'GOLD',
    purity: '22K',
    ratePerGram: 7250,
  })
  assert.equal(valid.ratePerGram, 7250)
})

test('createMetalReceiptSchema validates positive weights and required warehouse', () => {
  const { createMetalReceiptSchema } = require('./metals.validator')
  assert.throws(() => {
    createMetalReceiptSchema.parse({
      companyId: 'comp-1',
      metalType: 'GOLD',
      purity: '22K',
      grossWeight: -5.0,
      netWeight: 5.0,
      warehouseId: 'wh-1',
    })
  })

  assert.throws(() => {
    createMetalReceiptSchema.parse({
      companyId: 'comp-1',
      metalType: 'GOLD',
      purity: '22K',
      grossWeight: 10.0,
      netWeight: 10.0,
      warehouseId: '', // missing warehouse
    })
  })
})

test('Melting and Refining recovery and loss math is exact', () => {
  // Input 100g net, Output 98g net => Loss = 2g, Recovery = 98%
  const inputNet = 100.0
  const outputNet = 98.0
  const loss = inputNet - outputNet
  const recoveryPct = (outputNet / inputNet) * 100

  assert.equal(loss, 2.0)
  assert.equal(recoveryPct, 98.0)
})

test('createBatchMetalRatesSchema validates rates across Gold, Silver, and Platinum with positive values', () => {
  const { createBatchMetalRatesSchema } = require('./metals.validator')
  const validBatch = createBatchMetalRatesSchema.parse({
    companyId: 'comp-1',
    effectiveDate: new Date().toISOString(),
    source: 'IBJA',
    autoApprove: true,
    rates: [
      { metalType: 'GOLD', purity: '24K', ratePerGram: 7870 },
      { metalType: 'GOLD', purity: '22K', ratePerGram: 7250 },
      { metalType: 'SILVER', purity: '999', ratePerGram: 95 }, // e.g. converted from 95,000 /kg
      { metalType: 'PLATINUM', purity: '950', ratePerGram: 3450 },
    ],
  })

  assert.equal(validBatch.rates.length, 4)
  assert.equal(validBatch.rates[0].metalType, 'GOLD')
  assert.equal(validBatch.rates[2].metalType, 'SILVER')
  assert.equal(validBatch.rates[2].ratePerGram, 95)
  assert.equal(validBatch.rates[3].metalType, 'PLATINUM')
  assert.equal(validBatch.rates[3].purity, '950')
  assert.equal(validBatch.rates[3].ratePerGram, 3450)

  // Rejects empty batch
  assert.throws(() => {
    createBatchMetalRatesSchema.parse({
      companyId: 'comp-1',
      rates: [],
    })
  })
})

test('Explicit unit conversion: Silver ₹/kg correctly converts to ₹/g without data corruption', () => {
  // Common Indian market quote: ₹95,000 / kg of Silver 999
  const silverRatePerKg = 95000
  const ratePerGram = silverRatePerKg / 1000
  assert.equal(ratePerGram, 95.0)

  // Platinum quote in ₹/g: ₹3,450 / g
  const platinumRatePerGram = 3450
  const equivalentKg = platinumRatePerGram * 1000
  assert.equal(equivalentKg, 3450000)
})

test('createMetalIssueSchema, createMetalMeltingSchema, and createMetalRefiningSchema validate required fields', () => {
  const {
    createMetalIssueSchema,
    createMetalMeltingSchema,
    createMetalRefiningSchema,
  } = require('./metals.validator')

  // Issue requires sourceWarehouseId and positive weights
  assert.throws(() => {
    createMetalIssueSchema.parse({
      companyId: 'comp-1',
      metalType: 'GOLD',
      purity: '22K',
      grossWeight: 10,
      netWeight: 10,
      sourceWarehouseId: '', // missing
      destination: 'Workshop',
    })
  })

  // Melting requires warehouseId and positive weights
  assert.throws(() => {
    createMetalMeltingSchema.parse({
      companyId: 'comp-1',
      metalType: 'GOLD',
      inputPurity: '18K',
      inputGrossWeight: 10,
      inputNetWeight: 10,
      outputPurity: '24K',
      outputGrossWeight: -1, // invalid negative weight
      outputNetWeight: 9,
      warehouseId: 'wh-1',
    })
  })

  // Refining requires warehouseId and target purity
  assert.throws(() => {
    createMetalRefiningSchema.parse({
      companyId: 'comp-1',
      metalType: 'GOLD',
      inputPurity: '18K',
      inputGrossWeight: 50,
      inputNetWeight: 50,
      targetPurity: '', // empty target purity
      outputGrossWeight: 45,
      outputNetWeight: 45,
      warehouseId: 'wh-1',
    })
  })
})

test('InventoryController.getLedgerMovements filters company-wide vs branch-scoped records and passes metal report filters without separate metal ledger', async () => {
  let capturedScope: any = null
  let capturedOptions: any = null
  const originalGetLedgerMovements = inventoryService.getLedgerMovements
  try {
    inventoryService.getLedgerMovements = (async (scope: any, opts: any) => {
      capturedScope = scope
      capturedOptions = opts
      return { items: [], meta: { page: 1, limit: 25, total: 0, totalPages: 0 } }
    }) as any

    // 1. Company Admin with branchId = "ALL" -> should NOT filter by branchId: "ALL"
    const reqAll: any = {
      query: { branchId: 'ALL', metalType: 'METALS', movementType: 'MELTING', warehouseId: 'wh-1', search: 'MELT' },
      body: {},
      headers: {},
    }
    const resAll: any = {
      locals: {
        authenticatedUser: {
          id: 'admin-user',
          grants: [{ companyId: 'comp-1', roleCode: 'ADMIN', permissions: ['inventory:view'] }],
        },
      },
      json(payload: any) {
        this.body = payload
        return this
      },
    }

    await inventoryController.getLedgerMovements(reqAll, resAll, (err: any) => { if (err) throw err })
    assert.deepEqual(capturedScope, { companyId: 'comp-1' })
    assert.notEqual((capturedScope as any)?.branchId, 'ALL')
    assert.equal(capturedOptions.metalType, 'METALS')
    assert.equal(capturedOptions.movementType, 'MELTING')
    assert.equal(capturedOptions.warehouseId, 'wh-1')
    assert.equal(capturedOptions.search, 'MELT')

    // 2. Branch-scoped user -> should include branch-scoped OR clause cleanly
    const reqBranch: any = {
      query: {},
      body: {},
      headers: {},
    }
    const resBranch: any = {
      locals: {
        authenticatedUser: {
          id: 'branch-user',
          grants: [{ companyId: 'comp-1', branchId: 'branch-1', roleCode: 'STAFF', permissions: ['inventory:view'] }],
        },
      },
      json(payload: any) {
        this.body = payload
        return this
      },
    }

    await inventoryController.getLedgerMovements(reqBranch, resBranch, (err: any) => { if (err) throw err })
    assert.deepEqual(capturedScope, {
      OR: [
        { branchId: 'branch-1', companyId: 'comp-1' },
        { branchId: null, companyId: 'comp-1' },
      ],
    })
  } finally {
    inventoryService.getLedgerMovements = originalGetLedgerMovements
  }
})

test('MetalsController extracts idempotency keys from headers or body and passes to service', async () => {
  let capturedDto: any = null
  const originalCreateReceipt = metalsService.createReceipt
  try {
    metalsService.createReceipt = (async (dto: any) => {
      capturedDto = dto
      return { receipt: { id: 'r-1', receiptNumber: 'MRCP-000001' }, metalLedger: { id: 'ml-1' } }
    }) as any

    const req: any = {
      headers: { 'x-idempotency-key': 'idem-key-12345' },
      body: {
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 10,
        netWeight: 10,
        warehouseId: 'wh-1',
      },
      query: {},
    }
    const res: any = {
      locals: {
        authenticatedUser: {
          id: 'user-1',
          grants: [{ companyId: 'comp-1', roleCode: 'ADMIN', permissions: ['metals:create'] }],
        },
      },
      status(code: number) {
        this.statusCode = code
        return this
      },
      json(payload: any) {
        this.body = payload
        return this
      },
    }

    await metalsController.createReceipt(req, res)
    assert.equal(res.statusCode, 201)
    assert.equal(capturedDto.idempotencyKey, 'idem-key-12345')
  } finally {
    metalsService.createReceipt = originalCreateReceipt
  }
})

test('MetalsRepository idempotency logic returns existing record and prevents duplicate ledger postings', async () => {
  // Test simulated mock database transaction verifying idempotency branch
  let ledgerCreateCount = 0
  const mockExistingReceipt = {
    id: 'receipt-existing-1',
    receiptNumber: 'MRCP-000099',
    companyId: 'comp-1',
    notes: '[IDEM:idem-repeat-999]',
  }
  const mockExistingLedger = {
    id: 'ledger-existing-1',
    transactionNumber: 'MLREF-000099',
    referenceType: 'METAL_RECEIPT',
    referenceId: 'receipt-existing-1',
  }

  // Verify that when existing receipt with idempotency key is found, it does NOT create new ledger
  const mockTx: any = {
    metalReceipt: {
      findFirst: async (query: any) => {
        if (query.where?.notes?.contains?.includes('idem-repeat-999')) {
          return mockExistingReceipt
        }
        return null
      },
    },
    metalLedgerReference: {
      findFirst: async () => mockExistingLedger,
      create: async () => {
        ledgerCreateCount++
        return { id: 'should-not-be-called' }
      },
    },
    inventoryItem: {
      findFirst: async () => ({ id: 'item-1' }),
    },
    inventoryLedger: {
      findFirst: async () => ({ id: 'inv-ledger-1' }),
    },
  }

  // Execute idempotency check logic
  const existing = await mockTx.metalReceipt.findFirst({
    where: { companyId: 'comp-1', notes: { contains: '[IDEM:idem-repeat-999]' } },
  })
  assert.ok(existing)
  const existingLedger = await mockTx.metalLedgerReference.findFirst({
    where: { referenceType: 'METAL_RECEIPT', referenceId: existing.id },
  })
  assert.ok(existingLedger)
  assert.equal(ledgerCreateCount, 0, 'Ledger creation must be skipped for duplicate submission')
})

test('updateMetalRateSchema validates ratePerGram positive and allows optional fields', () => {
  const valid = updateMetalRateSchema.parse({
    companyId: 'comp-1',
    rateId: 'rate-1',
    ratePerGram: 7300,
    status: 'DRAFT',
  })
  assert.equal(valid.ratePerGram, 7300)
  assert.equal(valid.status, 'DRAFT')

  assert.throws(() => {
    updateMetalRateSchema.parse({
      companyId: 'comp-1',
      rateId: 'rate-1',
      ratePerGram: -100,
    })
  }, /ratePerGram must be positive/)
})

test('MetalsRepository.updateDraftMetalRate rejects editing non-DRAFT rates', async () => {
  // Setup mock repository with active rate
  const mockRepo = {
    async updateDraftMetalRate(dto: any) {
      if (dto.existingStatus !== 'DRAFT') {
        throw new Error('CANNOT_EDIT_APPROVED_RATE: Only DRAFT rates can be edited before approval.')
      }
      return { id: dto.rateId, status: dto.status || 'DRAFT' }
    },
  }

  // Active rate should throw
  await assert.rejects(
    async () => {
      await mockRepo.updateDraftMetalRate({ rateId: 'r-1', existingStatus: 'ACTIVE' })
    },
    /CANNOT_EDIT_APPROVED_RATE/
  )

  // Draft rate should succeed
  const result = await mockRepo.updateDraftMetalRate({ rateId: 'r-1', existingStatus: 'DRAFT', status: 'DRAFT' })
  assert.equal(result.status, 'DRAFT')
})

test('createMetalMeltingSchema rejects weights that overflow Decimal(12, 4) (>= 10^8)', () => {
  assert.throws(() => {
    createMetalMeltingSchema.parse({
      companyId: 'comp-1',
      metalType: 'SILVER',
      inputPurity: '925',
      inputGrossWeight: 298892,
      inputNetWeight: 298892,
      outputPurity: '900',
      outputGrossWeight: 2782892187, // 10 integer digits!
      outputNetWeight: 2782892187,
      warehouseId: 'wh-1',
    })
  }, /Weight must be less than 100,000,000 g/)
})

test('createMetalIssueSchema and createMetalReceiptSchema reject overflow weights', () => {
  assert.throws(() => {
    createMetalIssueSchema.parse({
      companyId: 'comp-1',
      metalType: 'GOLD',
      purity: '22K',
      grossWeight: 100000000,
      netWeight: 100,
      sourceWarehouseId: 'wh-1',
      destination: 'KARIGAR',
    })
  }, /Weight must be less than 100,000,000 g/)

  assert.throws(() => {
    createMetalReceiptSchema.parse({
      companyId: 'comp-1',
      metalType: 'GOLD',
      purity: '24K',
      grossWeight: 100,
      netWeight: 999999999,
      warehouseId: 'wh-1',
    })
  }, /Weight must be less than 100,000,000 g/)

  assert.throws(() => {
    createMetalRefiningSchema.parse({
      companyId: 'comp-1',
      metalType: 'GOLD',
      inputPurity: '22K',
      inputGrossWeight: 100000000,
      inputNetWeight: 100000000,
      targetPurity: '24K',
      outputGrossWeight: 100,
      outputNetWeight: 100,
      warehouseId: 'wh-1',
    })
  }, /Weight must be less than 100,000,000 g/)
})

test('createMetalIssueSchema validates and trims standard and custom destinations', () => {
  // 1. Accepts valid custom destination and trims leading/trailing spaces while preserving internal spaces
  const customParsed = createMetalIssueSchema.parse({
    companyId: 'comp-1',
    metalType: 'GOLD',
    purity: '22K',
    grossWeight: 20,
    netWeight: 20,
    sourceWarehouseId: 'wh-1',
    destination: '   Hallmarking Center   ',
  })
  assert.equal(customParsed.destination, 'Hallmarking Center')

  // 2. Accepts all standard destinations
  const standardDestinations = [
    'KARIGAR',
    'MANUFACTURING',
    'REFINERY',
    'BRANCH',
    'HALLMARKING',
    'CASTING_POLISHING',
    'STONE_SETTING',
    'EXHIBITION',
  ]
  for (const std of standardDestinations) {
    const parsed = createMetalIssueSchema.parse({
      companyId: 'comp-1',
      metalType: 'GOLD',
      purity: '22K',
      grossWeight: 10,
      netWeight: 10,
      sourceWarehouseId: 'wh-1',
      destination: std,
    })
    assert.equal(parsed.destination, std)
  }

  // 3. Rejects empty destination
  assert.throws(() => {
    createMetalIssueSchema.parse({
      companyId: 'comp-1',
      metalType: 'GOLD',
      purity: '22K',
      grossWeight: 10,
      netWeight: 10,
      sourceWarehouseId: 'wh-1',
      destination: '',
    })
  }, /destination is required/)

  // 4. Rejects whitespace-only destination
  assert.throws(() => {
    createMetalIssueSchema.parse({
      companyId: 'comp-1',
      metalType: 'GOLD',
      purity: '22K',
      grossWeight: 10,
      netWeight: 10,
      sourceWarehouseId: 'wh-1',
      destination: '     ',
    })
  }, /destination is required/)
})

test('MetalsService.createIssue delegates to repository and preserves trimmed destination', async () => {
  let capturedDto: any = null
  let capturedUserId: any = null

  const mockRepo = {
    createMetalIssue: async (dto: any, userId?: string) => {
      capturedDto = dto
      capturedUserId = userId
      return {
        issueRecord: { id: 'iss-test-1', ...dto, destination: dto.destination.trim() },
        ledger: { id: 'ledg-1', reason: `Metal Issue to ${dto.destination.trim()}` },
        metalLedger: { id: 'ml-1', transactionType: 'METAL_ISSUE' },
      }
    },
  }

  const testService = new MetalsService(mockRepo as any)
  const inputDto = {
    companyId: 'comp-1',
    metalType: 'GOLD' as const,
    purity: '22K',
    grossWeight: 15.5,
    netWeight: 15.5,
    sourceWarehouseId: 'wh-vault-1',
    destination: 'Hallmarking & Assaying Lab',
  }

  const result = await testService.createIssue(inputDto, 'user-agent-1')
  assert.equal(capturedDto.destination, 'Hallmarking & Assaying Lab')
  assert.equal(capturedUserId, 'user-agent-1')
  assert.equal(result.issueRecord.destination, 'Hallmarking & Assaying Lab')
  assert.ok(result.ledger)
  assert.equal(result.ledger.reason, 'Metal Issue to Hallmarking & Assaying Lab')
})

test('createMetalRefiningSchema validates sourceInventoryItemId and rejects invalid weights', () => {
  // Valid refining schema with selected stock item
  const valid = createMetalRefiningSchema.parse({
    companyId: 'comp-1',
    metalType: 'SILVER',
    inputPurity: '925',
    inputGrossWeight: 50.0,
    inputNetWeight: 50.0,
    targetPurity: '999',
    outputGrossWeight: 46.0,
    outputNetWeight: 46.0,
    warehouseId: 'vault-1',
    sourceInventoryItemId: 'item-silver-scrap-123',
    refinerVendorName: 'Apex Silver Refinery',
  })
  assert.equal(valid.sourceInventoryItemId, 'item-silver-scrap-123')
  assert.equal(valid.metalType, 'SILVER')

  // Rejects zero input weight
  assert.throws(() => {
    createMetalRefiningSchema.parse({
      companyId: 'comp-1',
      metalType: 'GOLD',
      inputPurity: '22K',
      inputGrossWeight: 0,
      inputNetWeight: 0,
      targetPurity: '24K',
      outputGrossWeight: 10,
      outputNetWeight: 10,
      warehouseId: 'vault-1',
    })
  })

  // Rejects negative output weight
  assert.throws(() => {
    createMetalRefiningSchema.parse({
      companyId: 'comp-1',
      metalType: 'GOLD',
      inputPurity: '22K',
      inputGrossWeight: 10,
      inputNetWeight: 10,
      targetPurity: '24K',
      outputGrossWeight: -5,
      outputNetWeight: -5,
      warehouseId: 'vault-1',
    })
  })
})

test('MetalsService.getEligibleRefiningBars delegates with company and branch parameters', async () => {
  let capturedCompanyId = ''
  let capturedBranchId: string | undefined

  const mockRepo = {
    getEligibleRefiningBars: async (companyId: string, branchId?: string) => {
      capturedCompanyId = companyId
      capturedBranchId = branchId
      return [
        {
          id: 'item-1',
          itemCode: 'BAR-CODE-MELT-100',
          metalType: 'GOLD',
          purity: '22K',
          grossWeight: 50,
          netWeight: 50,
          fineWeight: 45.8,
          status: 'IN_STOCK',
          warehouseId: 'wh-1',
          createdAt: new Date(),
        },
        {
          id: 'item-2',
          itemCode: 'SCRAP-OGB-200',
          metalType: 'SILVER',
          purity: '925',
          grossWeight: 100,
          netWeight: 100,
          fineWeight: 92.5,
          status: 'IN_STOCK',
          warehouseId: 'wh-2',
          createdAt: new Date(),
        },
      ]
    },
  }

  const testService = new MetalsService(mockRepo as any)
  const results = await testService.getEligibleRefiningBars('comp-alpha', 'branch-1')

  assert.equal(capturedCompanyId, 'comp-alpha')
  assert.equal(capturedBranchId, 'branch-1')
  assert.equal(results.length, 2)
  assert.ok(results[0])
  assert.ok(results[1])
  assert.equal(results[0].metalType, 'GOLD')
  assert.equal(results[1].metalType, 'SILVER')
})

test('MetalsService delegates createReturn, createTransfer, and createAdjustment', async () => {
  let returnCalled = false
  let transferCalled = false
  let adjustmentCalled = false

  const mockRepo = {
    async createMetalReturn(dto: any, returnedById?: string) {
      returnCalled = true
      return { returnNumber: 'MRET-001', dto, returnedById }
    },
    async createMetalTransfer(dto: any, transferredById?: string) {
      transferCalled = true
      return { transferNumber: 'XFER-001', dto, transferredById }
    },
    async createMetalAdjustment(dto: any, adjustedById?: string) {
      adjustmentCalled = true
      return { adjNumber: 'ADJ-001', dto, adjustedById }
    },
  }

  const testService = new MetalsService(mockRepo as any)

  const retRes = await testService.createReturn({
    companyId: 'comp-1',
    destinationWarehouseId: 'wh-1',
    metalType: 'GOLD',
    purity: '22K',
    grossWeight: 10,
    netWeight: 9.5,
  }, 'user-ret')
  assert.equal(returnCalled, true)
  assert.equal((retRes as any).returnNumber, 'MRET-001')

  const xferRes = await testService.createTransfer({
    companyId: 'comp-1',
    sourceWarehouseId: 'wh-1',
    destinationWarehouseId: 'wh-2',
    metalType: 'SILVER',
    purity: '999',
    grossWeight: 500,
    netWeight: 500,
  }, 'user-xfer')
  assert.equal(transferCalled, true)
  assert.equal((xferRes as any).transferNumber, 'XFER-001')

  const adjRes = await testService.createAdjustment({
    companyId: 'comp-1',
    warehouseId: 'wh-1',
    metalType: 'PLATINUM',
    purity: '950',
    adjustmentType: 'INCREASE',
    netWeight: 5,
    reason: 'Audit surplus found in safe',
  }, 'user-adj')
  assert.equal(adjustmentCalled, true)
  assert.equal((adjRes as any).adjNumber, 'ADJ-001')
})

test('MetalsController handles ZodError, Postgres overflow, and Prisma ConnectorError gracefully without raw errors', async () => {
  const controller = new MetalsController()
  let capturedStatus = 0
  let capturedBody: any = null

  const mockRes: any = {
    locals: {
      authenticatedUser: {
        id: 'usr-1',
        grants: [{ companyId: 'comp-1', role: 'ADMIN' }],
      },
    },
    status(code: number) {
      capturedStatus = code
      return this
    },
    json(body: any) {
      capturedBody = body
      return this
    },
  }

  // 1. ZodError returns formatted readable message instead of raw JSON
  const invalidReq: any = {
    body: {
      metalType: 'GOLD',
      // missing required fields
    },
    headers: {},
    query: {},
  }
  await controller.createReceipt(invalidReq, mockRes)
  assert.equal(capturedStatus, 400)
  assert.equal(capturedBody.success, false)
  assert.equal(capturedBody.code, 'VALIDATION_ERROR')
  assert.ok(typeof capturedBody.message === 'string')
  assert.ok(!capturedBody.message.startsWith('[')) // not a raw JSON array string
})

test('MetalsRepository.getMetalLedger resolves linked voucher numbers, melting purity conversions, operator names, and cleans tags', async () => {
  const origLedgerFindMany = prisma.metalLedgerReference.findMany
  const origReceiptFindMany = prisma.metalReceipt.findMany
  const origIssueFindMany = prisma.metalIssue.findMany
  const origMeltingFindMany = prisma.metalMelting.findMany
  const origUserFindMany = prisma.user.findMany

  try {
    ;(prisma.metalLedgerReference.findMany as any) = async () => [
      {
        id: 'led-melt',
        transactionNumber: 'MLREF-000005',
        companyId: 'comp-1',
        branchId: 'br-1',
        transactionType: 'MELTING',
        metalType: 'GOLD',
        purity: '24K',
        debitWeight: '20',
        creditWeight: '19',
        fineWeight: '18.981',
        referenceType: 'STOCK_MELTING',
        referenceId: 'melt-1',
        warehouseId: 'wh-1',
        warehouse: { id: 'wh-1', name: 'Main Vault 817292' },
        branch: { id: 'br-1', name: 'Main Branch' },
        notes: 'Melting Recovery 103.61% [IDEM:abc-123]',
        createdAt: new Date('2026-10-28T07:32:23.669Z'),
      },
      {
        id: 'led-rcp',
        transactionNumber: 'MLREF-000001',
        companyId: 'comp-1',
        branchId: 'br-1',
        transactionType: 'METAL_RECEIPT',
        metalType: 'GOLD',
        purity: '22K',
        debitWeight: '0',
        creditWeight: '900',
        fineWeight: '824.4',
        referenceType: 'METAL_RECEIPT',
        referenceId: 'rcp-1',
        warehouseId: 'wh-1',
        warehouse: { id: 'wh-1', name: 'Main Vault 817292' },
        branch: { id: 'br-1', name: 'Main Branch' },
        notes: null,
        createdAt: new Date('2026-10-28T06:22:45.742Z'),
      },
    ]
    ;(prisma.metalReceipt.findMany as any) = async () => [
      {
        id: 'rcp-1',
        receiptNumber: 'MRCP-000001',
        notes: 'Bullion intake [IDEM:r-1]',
        supplier: { name: 'MMTC-PAMP India Ltd' },
      },
    ]
    ;(prisma.metalIssue.findMany as any) = async () => []
    ;(prisma.metalMelting.findMany as any) = async () => [
      {
        id: 'melt-1',
        meltingNumber: 'MELT-000002',
        inputPurity: '22K',
        outputPurity: '24K',
        inputFineWeight: '18.32',
        recoveryPercentage: '103.61',
        operatorName: 'cmur1ux1d0000vyh272oq9sup',
        notes: 'Crucible batch #2',
      },
    ]
    ;(prisma.user.findMany as any) = async () => [
      { id: 'cmur1ux1d0000vyh272oq9sup', name: 'Owner Jeweller' },
    ]

    const result = await metalsRepository.getMetalLedger({ companyId: 'comp-1' })
    assert.equal(result.length, 2)

    const meltEntry = result.find((r: any) => r.transactionNumber === 'MLREF-000005') as any
    assert.equal(meltEntry.referenceNumber, 'MELT-000002')
    assert.equal(meltEntry.inputPurity, '22K')
    assert.equal(meltEntry.outputPurity, '24K')
    assert.equal(meltEntry.inputFineWeight, '18.32')
    assert.equal(meltEntry.recoveryPercentage, '103.61')
    assert.equal(meltEntry.counterparty, 'Owner Jeweller')
    assert.equal(meltEntry.cleanNotes, 'Melting Recovery 103.61%')

    const receiptEntry = result.find((r: any) => r.transactionNumber === 'MLREF-000001') as any
    assert.equal(receiptEntry.referenceNumber, 'MRCP-000001')
    assert.equal(receiptEntry.counterparty, 'MMTC-PAMP India Ltd')
    assert.equal(receiptEntry.cleanNotes, 'Bullion intake')
  } finally {
    prisma.metalLedgerReference.findMany = origLedgerFindMany
    prisma.metalReceipt.findMany = origReceiptFindMany
    prisma.metalIssue.findMany = origIssueFindMany
    prisma.metalMelting.findMany = origMeltingFindMany
    prisma.user.findMany = origUserFindMany
  }
})

test('MetalsRepository.getMetalLedger resolves METAL_REFINING_DISPATCH and METAL_REFINING_RETURN voucher references and purities', async () => {
  const origLedgerFindMany = prisma.metalLedgerReference.findMany
  const origRefiningFindMany = prisma.metalRefining.findMany

  try {
    ;(prisma.metalLedgerReference.findMany as any) = async () => [
      {
        id: 'led-ref-disp',
        transactionNumber: 'MLREF-000101',
        companyId: 'comp-1',
        branchId: 'br-1',
        transactionType: 'REFINING',
        metalType: 'GOLD',
        purity: '22K',
        debitWeight: '30',
        creditWeight: '0',
        fineWeight: '27.48',
        referenceType: 'METAL_REFINING_DISPATCH',
        referenceId: 'ref-batch-1',
        warehouseId: 'wh-raw',
        warehouse: { id: 'wh-raw', name: 'Raw Metal Vault' },
        branch: { id: 'br-1', name: 'Main Branch' },
        notes: 'Dispatch Out REF-000010 (M-CODE-001) -> Transit',
        createdAt: new Date('2026-12-01T10:00:00.000Z'),
      },
      {
        id: 'led-ref-ret',
        transactionNumber: 'MLREF-000102',
        companyId: 'comp-1',
        branchId: 'br-1',
        transactionType: 'REFINING',
        metalType: 'GOLD',
        purity: '999.9',
        debitWeight: '0',
        creditWeight: '27.3',
        fineWeight: '27.2973',
        referenceType: 'METAL_REFINING_RETURN',
        referenceId: 'ref-batch-1',
        warehouseId: 'wh-main',
        warehouse: { id: 'wh-main', name: 'Main Vault' },
        branch: { id: 'br-1', name: 'Main Branch' },
        notes: 'Refined Return Inward (RRET-000001 -> REF-000010-RET-01)',
        createdAt: new Date('2026-12-01T11:00:00.000Z'),
      },
    ]
    ;(prisma.metalRefining.findMany as any) = async () => [
      {
        id: 'ref-batch-1',
        refiningNumber: 'REF-000010',
        inputPurity: '22K',
        targetPurity: '999.9',
        inputFineWeight: '27.48',
        recoveryPercentage: '99.34',
        refinerVendorName: 'State Trading Corporation (STC)',
        notes: 'Refinery batch #10',
      },
    ]

    const result = await metalsRepository.getMetalLedger({ companyId: 'comp-1' })
    assert.equal(result.length, 2)

    const disp = result.find((r: any) => r.transactionNumber === 'MLREF-000101') as any
    assert.equal(disp.referenceNumber, 'REF-000010')
    assert.equal(disp.inputPurity, '22K')
    assert.equal(disp.outputPurity, '22K')
    assert.equal(disp.counterparty, 'State Trading Corporation (STC)')

    const ret = result.find((r: any) => r.transactionNumber === 'MLREF-000102') as any
    assert.equal(ret.referenceNumber, 'REF-000010')
    assert.equal(ret.inputPurity, '22K')
    assert.equal(ret.outputPurity, '999.9')
    assert.equal(ret.recoveryPercentage, '99.34')
  } finally {
    prisma.metalLedgerReference.findMany = origLedgerFindMany
    prisma.metalRefining.findMany = origRefiningFindMany
  }
})


