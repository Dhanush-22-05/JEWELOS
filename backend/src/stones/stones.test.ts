import test from 'node:test'
import assert from 'node:assert/strict'
import { ZodError } from 'zod'
import { stonesService } from './stones.service'
import { CreateDiamondSchema, CreateDiamondCertificationSchema } from './stones.validator'
import { formatControllerError } from './stones.controller'
import { StonesRepository } from './stones.repository'

test('StonesService.calculateDiamondPrice performs exact carat, rate, markup and tax calculation', () => {
  // 1.5 carats @ 50,000/carat = base 75,000
  // 10% markup = 7,500 -> preGst = 82,500
  // 3% tax = 2,475 -> total = 84,975
  const result = stonesService.calculateDiamondPrice({
    carat: 1.5,
    ratePerCarat: 50000,
    markupPercent: 10,
    taxRate: 3,
  })

  assert.equal(result.baseValue, 75000)
  assert.equal(result.markupAmount, 7500)
  assert.equal(result.preGstValue, 82500)
  assert.equal(result.taxAmount, 2475)
  assert.equal(result.totalValue, 84975)
})

test('StonesService.calculateDiamondPrice dynamically estimates 4C price per carat for Natural and Lab-Grown stones', () => {
  // 1.0ct Natural D/VVS1 Excellent Round diamond
  const naturalElite = stonesService.calculateDiamondPrice({
    carat: 1.0,
    diamondType: 'NATURAL',
    color: 'D',
    clarity: 'VVS1',
    cut: 'EXCELLENT',
    certificateIssuer: 'GIA',
  })
  assert.ok(naturalElite.ratePerCarat > 200000, 'Natural D/VVS1 rate per carat should be in top tier')
  assert.equal(naturalElite.baseValue, naturalElite.ratePerCarat * 1.0)

  // 1.0ct Lab-Grown D/VVS1 Excellent Round diamond (should reflect ~75% discount vs Natural)
  const labGrown = stonesService.calculateDiamondPrice({
    carat: 1.0,
    diamondType: 'LAB_GROWN',
    color: 'D',
    clarity: 'VVS1',
    cut: 'EXCELLENT',
    certificateIssuer: 'IGI',
  })
  assert.ok(labGrown.ratePerCarat < naturalElite.ratePerCarat, 'Lab grown must be priced substantially lower than natural')
  assert.ok(labGrown.ratePerCarat < 100000, 'Lab grown 1.0ct should be around 25% of natural')
})

test('StonesService initializes and exposes all required diamond and gemstone methods', () => {
  // Diamonds
  assert.equal(typeof stonesService.createDiamond, 'function')
  assert.equal(typeof stonesService.listDiamonds, 'function')
  assert.equal(typeof stonesService.getDiamondById, 'function')
  assert.equal(typeof stonesService.updateDiamond, 'function')
  assert.equal(typeof stonesService.createCertification, 'function')
  assert.equal(typeof stonesService.listCertifications, 'function')
  assert.equal(typeof stonesService.createGrading, 'function')
  assert.equal(typeof stonesService.listGradings, 'function')
  assert.equal(typeof stonesService.createDiamondReceipt, 'function')
  assert.equal(typeof stonesService.listDiamondReceipts, 'function')
  assert.equal(typeof stonesService.createDiamondIssue, 'function')
  assert.equal(typeof stonesService.listDiamondIssues, 'function')
  assert.equal(typeof stonesService.getDiamondStockSummary, 'function')
  assert.equal(typeof stonesService.calculateDiamondPrice, 'function')

  // Gemstones
  assert.equal(typeof stonesService.createGemstone, 'function')
  assert.equal(typeof stonesService.listGemstones, 'function')
  assert.equal(typeof stonesService.getGemstoneById, 'function')
  assert.equal(typeof stonesService.createGemstoneReceipt, 'function')
  assert.equal(typeof stonesService.listGemstoneReceipts, 'function')
  assert.equal(typeof stonesService.createGemstoneIssue, 'function')
  assert.equal(typeof stonesService.listGemstoneIssues, 'function')
  assert.equal(typeof stonesService.getGemstoneStockSummary, 'function')
  assert.equal(typeof stonesService.calculateGemstonePrice, 'function')

  // Ledger
  assert.equal(typeof stonesService.getStoneLedger, 'function')
})

test('CreateDiamondSchema validates valid carat weights (0.01 to 100)', () => {
  const baseDiamond = {
    sku: 'DIA-100001',
    shape: 'ROUND',
    cut: 'EXCELLENT',
    color: 'F',
    clarity: 'VS1',
    costPrice: 200000,
    sellingPrice: 250000,
  }

  // Minimum boundary: 0.01 ct
  const minValid = CreateDiamondSchema.parse({ ...baseDiamond, carat: 0.01 })
  assert.equal(minValid.carat, 0.01)

  // Typical weight: 1.50 ct
  const typicalValid = CreateDiamondSchema.parse({ ...baseDiamond, carat: 1.5 })
  assert.equal(typicalValid.carat, 1.5)

  // Maximum boundary: 100 ct
  const maxValid = CreateDiamondSchema.parse({ ...baseDiamond, carat: 100 })
  assert.equal(maxValid.carat, 100)
})

test('CreateDiamondSchema rejects zero and negative carat weights with clear message', () => {
  const baseDiamond = {
    sku: 'DIA-100001',
    shape: 'ROUND',
    cut: 'EXCELLENT',
    color: 'F',
    clarity: 'VS1',
  }

  // Zero carat weight
  assert.throws(
    () => CreateDiamondSchema.parse({ ...baseDiamond, carat: 0 }),
    (err: any) => {
      assert.ok(err instanceof ZodError)
      const caratIssue = err.issues.find((i: any) => i.path.includes('carat'))
      assert.ok(caratIssue, 'Should have carat issue')
      assert.equal(caratIssue.message, 'Carat weight must be between 0.01 and 100 carats.')
      return true
    }
  )

  // Negative carat weight
  assert.throws(
    () => CreateDiamondSchema.parse({ ...baseDiamond, carat: -2.5 }),
    (err: any) => {
      assert.ok(err instanceof ZodError)
      const caratIssue = err.issues.find((i: any) => i.path.includes('carat'))
      assert.ok(caratIssue, 'Should have carat issue')
      assert.equal(caratIssue.message, 'Carat weight must be between 0.01 and 100 carats.')
      return true
    }
  )
})

test('CreateDiamondSchema rejects carat weights above 100 with clear message', () => {
  const baseDiamond = {
    sku: 'DIA-100001',
    shape: 'ROUND',
    cut: 'EXCELLENT',
    color: 'F',
    clarity: 'VS1',
  }

  // Just above maximum: 100.01 ct
  assert.throws(
    () => CreateDiamondSchema.parse({ ...baseDiamond, carat: 100.01 }),
    (err: any) => {
      assert.ok(err instanceof ZodError)
      const caratIssue = err.issues.find((i: any) => i.path.includes('carat'))
      assert.ok(caratIssue, 'Should have carat issue')
      assert.equal(caratIssue.message, 'Carat weight must be between 0.01 and 100 carats.')
      return true
    }
  )

  // High weight: 150 ct
  assert.throws(
    () => CreateDiamondSchema.parse({ ...baseDiamond, carat: 150 }),
    (err: any) => {
      assert.ok(err instanceof ZodError)
      const caratIssue = err.issues.find((i: any) => i.path.includes('carat'))
      assert.ok(caratIssue, 'Should have carat issue')
      assert.equal(caratIssue.message, 'Carat weight must be between 0.01 and 100 carats.')
      return true
    }
  )
})

test('formatControllerError converts Zod validation errors into readable human messages without raw JSON', () => {
  try {
    CreateDiamondSchema.parse({
      sku: 'DIA-100001',
      shape: 'ROUND',
      cut: 'EXCELLENT',
      color: 'F',
      clarity: 'VS1',
      carat: 120, // invalid: > 100
    })
    assert.fail('Should have thrown validation error')
  } catch (err) {
    const formatted = formatControllerError(err, 'Failed to create diamond')
    assert.equal(formatted.status, 400)
    assert.equal(formatted.response.success, false)
    assert.equal(formatted.response.code, 'VALIDATION_ERROR')
    assert.equal(formatted.response.message, 'Carat weight must be between 0.01 and 100 carats.')
    assert.ok(!formatted.response.message.startsWith('['), 'Message should not be raw JSON string')
    assert.ok(Array.isArray(formatted.response.errors), 'Should include errors array')
    assert.equal(formatted.response.errors?.[0]?.field, 'carat')
    assert.equal(formatted.response.errors?.[0]?.message, 'Carat weight must be between 0.01 and 100 carats.')
  }
})

test('formatControllerError safely handles raw JSON strings in legacy error messages', () => {
  const legacyJsonError = new Error(JSON.stringify([{ path: ['carat'], message: 'Carat weight must be between 0.01 and 100 carats.' }]))
  const formatted = formatControllerError(legacyJsonError, 'Fallback message')
  assert.equal(formatted.status, 400)
  assert.equal(formatted.response.success, false)
  assert.equal(formatted.response.message, 'carat: Carat weight must be between 0.01 and 100 carats.')
  assert.ok(!formatted.response.message.startsWith('['), 'Should not be raw JSON')
})

test('CreateDiamondCertificationSchema validates required fields, lab issuer enum, and carat limits', () => {
  // Valid certificate input
  const valid = CreateDiamondCertificationSchema.parse({
    diamondId: 'dia-100',
    certificateNumber: 'GIA-2489102482',
    certificateIssuer: 'GIA',
    certifiedCarat: 1.05,
    certifiedColor: 'F',
    certifiedClarity: 'VS1',
    certifiedCut: 'EXCELLENT',
    certificateUrl: 'https://www.gia.edu/report-check?reportno=2489102482',
  })
  assert.equal(valid.diamondId, 'dia-100')
  assert.equal(valid.certificateIssuer, 'GIA')
  assert.equal(valid.certifiedCarat, 1.05)

  // Empty certificateUrl should be accepted
  const withEmptyUrl = CreateDiamondCertificationSchema.parse({
    diamondId: 'dia-100',
    certificateNumber: 'IGI-5582910',
    certificateIssuer: 'IGI',
    certifiedCarat: 2.0,
    certifiedColor: 'E',
    certifiedClarity: 'VVS2',
    certifiedCut: 'VERY_GOOD',
    certificateUrl: '',
  })
  assert.equal(withEmptyUrl.certificateUrl, '')

  // Invalid carat weight (> 100)
  assert.throws(
    () =>
      CreateDiamondCertificationSchema.parse({
        diamondId: 'dia-100',
        certificateNumber: 'GIA-2489102482',
        certificateIssuer: 'GIA',
        certifiedCarat: 150,
        certifiedColor: 'F',
        certifiedClarity: 'VS1',
        certifiedCut: 'EXCELLENT',
      }),
    (err: any) => {
      assert.ok(err instanceof ZodError)
      assert.ok(err.issues.some((i: any) => i.path.includes('certifiedCarat')))
      return true
    }
  )

  // Invalid lab issuer
  assert.throws(
    () =>
      CreateDiamondCertificationSchema.parse({
        diamondId: 'dia-100',
        certificateNumber: 'GIA-2489102482',
        certificateIssuer: 'INVALID_LAB' as any,
        certifiedCarat: 1.05,
        certifiedColor: 'F',
        certifiedClarity: 'VS1',
        certifiedCut: 'EXCELLENT',
      }),
    (err: any) => {
      assert.ok(err instanceof ZodError)
      assert.ok(err.issues.some((i: any) => i.path.includes('certificateIssuer')))
      return true
    }
  )
})

test('StonesRepository.createCertification links to existing diamond and rejects non-existent diamond', async () => {
  let createdCertData: any = null
  let updatedDiamondData: any = null

  const mockPrisma: any = {
    diamondMaster: {
      findFirst: async ({ where }: any) => {
        if (where.id === 'real-dia-1' && where.companyId === 'comp-1') {
          return {
            id: 'real-dia-1',
            sku: 'DIA-100001',
            companyId: 'comp-1',
            carat: 1.05,
            shape: 'ROUND',
            cut: 'EXCELLENT',
            color: 'F',
            clarity: 'VS1',
            certificateNumber: null,
            certificateIssuer: null,
          }
        }
        return null
      },
      update: async ({ where, data }: any) => {
        updatedDiamondData = { where, data }
        return { id: where.id, ...data }
      },
    },
    diamondCertification: {
      findFirst: async ({ where }: any) => null,
      create: async ({ data, include }: any) => {
        createdCertData = data
        return {
          id: 'cert-uuid-1',
          ...data,
          diamond: { id: data.diamondId, sku: 'DIA-100001' },
        }
      },
    },
  }

  const repo = new StonesRepository(mockPrisma)

  // 1. Rejects non-existent diamond
  await assert.rejects(
    async () => {
      await repo.createCertification(
        {
          diamondId: 'non-existent-dia',
          certificateNumber: 'GIA-999',
          certificateIssuer: 'GIA',
          certifiedCarat: 1.05,
          certifiedColor: 'F',
          certifiedClarity: 'VS1',
          certifiedCut: 'EXCELLENT',
        },
        'comp-1'
      )
    },
    {
      message: 'Selected diamond was not found in inventory.',
    }
  )

  // 2. Succeeds for real existing diamond
  const result = await repo.createCertification(
    {
      diamondId: 'real-dia-1',
      certificateNumber: 'GIA-2489102482',
      certificateIssuer: 'GIA',
      certifiedCarat: 1.05,
      certifiedColor: 'F',
      certifiedClarity: 'VS1',
      certifiedCut: 'EXCELLENT',
    },
    'comp-1',
    'branch-1'
  )

  assert.equal(result.certificateNumber, 'GIA-2489102482')
  assert.equal(createdCertData.diamondId, 'real-dia-1')
  assert.equal(createdCertData.companyId, 'comp-1')
  assert.equal(updatedDiamondData.where.id, 'real-dia-1')
  assert.equal(updatedDiamondData.data.certificateNumber, 'GIA-2489102482')
})

test('StonesRepository.createCertification rejects duplicate certificate numbers within company', async () => {
  const mockPrisma: any = {
    diamondMaster: {
      findFirst: async () => ({ id: 'real-dia-1', companyId: 'comp-1' }),
    },
    diamondCertification: {
      findFirst: async ({ where }: any) => {
        if (where.companyId === 'comp-1' && where.certificateNumber?.equals === 'GIA-2489102482') {
          return { id: 'existing-cert-1', certificateNumber: 'GIA-2489102482' }
        }
        return null
      },
    },
  }

  const repo = new StonesRepository(mockPrisma)

  await assert.rejects(
    async () => {
      await repo.createCertification(
        {
          diamondId: 'real-dia-1',
          certificateNumber: 'GIA-2489102482',
          certificateIssuer: 'GIA',
          certifiedCarat: 1.05,
          certifiedColor: 'F',
          certifiedClarity: 'VS1',
          certifiedCut: 'EXCELLENT',
        },
        'comp-1'
      )
    },
    {
      message: 'Certificate number "GIA-2489102482" is already registered for this company.',
    }
  )
})

test('CreateGemstoneSchema validates required fields and ratePerUnit', () => {
  const { CreateGemstoneSchema } = require('./stones.validator')

  // Valid gemstone
  const valid = CreateGemstoneSchema.parse({
    code: 'GEM-RUBY-01',
    name: 'Burmese Pigeon Blood Ruby',
    variety: 'Ruby',
    color: 'Pigeon Blood Red',
    origin: 'Burma / Myanmar',
    treatment: 'Natural Unheated',
    qualityGrade: 'AAA',
    unit: 'CARAT',
    ratePerUnit: 45000,
  })
  assert.equal(valid.code, 'GEM-RUBY-01')
  assert.equal(valid.ratePerUnit, 45000)

  // Allows omitted code for automatic backend SKU / barcode generation
  const autoCode = CreateGemstoneSchema.parse({ name: 'Emerald' })
  assert.equal(autoCode.name, 'Emerald')
  assert.equal(autoCode.code, undefined)

  // Rejects missing name
  assert.throws(() => CreateGemstoneSchema.parse({ code: 'GEM-01' }))

  // Rejects negative ratePerUnit
  assert.throws(() => CreateGemstoneSchema.parse({ code: 'GEM-01', name: 'Ruby', ratePerUnit: -100 }))
})

test('StonesRepository.createGemstone persists gemstone record with companyId and Decimal rate', async () => {
  let createdData: any = null
  const mockPrisma: any = {
    gemstoneMaster: {
      create: async ({ data }: any) => {
        createdData = data
        return { id: 'gem-123', ...data }
      },
    },
  }

  const repo = new StonesRepository(mockPrisma)
  const result = await repo.createGemstone(
    {
      code: 'GEM-100201',
      name: 'Colombian Emerald',
      variety: 'Emerald',
      origin: 'Muzo, Colombia',
      unit: 'CARAT',
      ratePerUnit: 60000,
    },
    'company-jewel-1'
  )

  assert.equal(result.id, 'gem-123')
  assert.equal(createdData.code, 'GEM-100201')
  assert.equal(createdData.companyId, 'company-jewel-1')
  assert.equal(createdData.ratePerUnit.toString(), '60000')
  assert.equal(result.barcode, 'GEM-100201')
})

test('StonesRepository.createGemstone automatically generates sequential unique SKU/barcode and creates InventoryItem and Ledgers', async () => {
  let createdGemstoneData: any = null
  let createdInventoryItemData: any = null
  let createdLedgerData: any = null
  let createdStoneLedgerData: any = null

  const mockPrisma: any = {
    $transaction: async (fn: any) => fn(mockPrisma),
    gemstoneMaster: {
      findFirst: async () => null,
      create: async ({ data }: any) => {
        createdGemstoneData = data
        return { id: 'gem-uuid-1', ...data }
      },
    },
    warehouse: {
      findFirst: async () => ({ id: 'wh-vault-1', name: 'Main Showroom Vault' }),
    },
    inventoryItem: {
      findFirst: async () => null,
      create: async ({ data }: any) => {
        createdInventoryItemData = data
        return { id: 'inv-item-gem-1', ...data }
      },
    },
    inventoryLedger: {
      create: async ({ data }: any) => {
        createdLedgerData = data
        return { id: 'inv-mov-gem-1', ...data }
      },
    },
    stoneGemLedgerReference: {
      create: async ({ data }: any) => {
        createdStoneLedgerData = data
        return { id: 'stone-ref-gem-1', ...data }
      },
    },
    inventoryItemCodeCounter: {
      upsert: async () => ({ lastValue: 1 }),
    },
  }

  const repo = new StonesRepository(mockPrisma)
  const result = await repo.createGemstone(
    {
      name: 'Natural Ceylon Blue Sapphire',
      variety: 'Sapphire',
      color: 'Royal Blue',
      origin: 'Ceylon / Sri Lanka',
      treatment: 'Natural Unheated',
      qualityGrade: 'AAA',
      unit: 'CARAT',
      carat: 3.25,
      quantity: 1,
      ratePerUnit: 80000,
      costPrice: 260000,
      sellingPrice: 320000,
    },
    'company-jewel-1',
    'branch-main-1'
  )

  // 1. Result has generated sequential code and barcode starting with GEM-
  assert.equal(result.id, 'gem-uuid-1')
  assert.ok(result.barcode, 'Must generate unique barcode')
  assert.ok(result.barcode.startsWith('GEM-'), 'Barcode must start with prefix GEM-')
  assert.equal(result.code, result.barcode)
  assert.equal(result.sku, result.barcode)
  assert.equal(result.inventoryItemId, 'inv-item-gem-1')

  // 2. InventoryItem created with correct weights and status
  assert.ok(createdInventoryItemData, 'InventoryItem must be created')
  assert.equal(createdInventoryItemData.itemType, 'GEMSTONE')
  assert.equal(createdInventoryItemData.sku, result.code)
  assert.equal(createdInventoryItemData.barcode, result.barcode)
  assert.equal(createdInventoryItemData.status, 'IN_STOCK')
  assert.equal(createdInventoryItemData.warehouseId, 'wh-vault-1')
  // 3.25 carats * 0.2 = 0.65g gross and net weight
  assert.equal(createdInventoryItemData.grossWeight.toString(), '0.65')
  assert.equal(createdInventoryItemData.netWeight.toString(), '0.65')
  assert.equal(createdInventoryItemData.fineWeight.toString(), '3.25')
  assert.equal(createdInventoryItemData.costPrice.toString(), '260000')
  assert.equal(createdInventoryItemData.sellingPrice.toString(), '320000')

  // 3. InventoryLedger opening movement recorded
  assert.ok(createdLedgerData, 'InventoryLedger must be recorded')
  assert.equal(createdLedgerData.movementType, 'RECEIPT')
  assert.equal(createdLedgerData.referenceType, 'GEMSTONE_MASTER')
  assert.equal(createdLedgerData.referenceId, 'gem-uuid-1')

  // 4. StoneGemLedgerReference recorded exactly once
  assert.ok(createdStoneLedgerData, 'StoneGemLedgerReference must be recorded')
  assert.equal(createdStoneLedgerData.transactionType, 'GEMSTONE_RECEIPT')
  assert.equal(createdStoneLedgerData.stoneType, 'GEMSTONE')
  assert.equal(createdStoneLedgerData.carat.toString(), '3.25')
  assert.equal(createdStoneLedgerData.creditCarat.toString(), '3.25')
  assert.equal(createdStoneLedgerData.totalValue.toString(), '260000')
})

test('StonesRepository.createGemstone rejects duplicate code/SKU with descriptive error', async () => {
  const mockPrisma: any = {
    $transaction: async (fn: any) => fn(mockPrisma),
    gemstoneMaster: {
      findFirst: async ({ where }: any) => {
        if (where?.code === 'GEM-EXISTING-01') return { id: 'g-old', code: 'GEM-EXISTING-01' }
        return null
      },
    },
  }

  const repo = new StonesRepository(mockPrisma)
  await assert.rejects(
    async () => {
      await repo.createGemstone(
        {
          code: 'GEM-EXISTING-01',
          name: 'Duplicate Stone',
          ratePerUnit: 10000,
        },
        'company-jewel-1'
      )
    },
    /DUPLICATE_CODE/
  )
})

test('StonesRepository.createGemstone supports bulk lot quantities and records aggregate weights', async () => {
  let createdInventoryItemData: any = null
  let createdStoneLedgerData: any = null

  const mockPrisma: any = {
    $transaction: async (fn: any) => fn(mockPrisma),
    gemstoneMaster: {
      findFirst: async () => null,
      create: async ({ data }: any) => ({ id: 'gem-lot-1', ...data }),
    },
    inventoryItem: {
      findFirst: async () => null,
      create: async ({ data }: any) => {
        createdInventoryItemData = data
        return { id: 'inv-item-lot-1', ...data }
      },
    },
    inventoryLedger: {
      create: async ({ data }: any) => ({ id: 'inv-mov-lot-1', ...data }),
    },
    stoneGemLedgerReference: {
      create: async ({ data }: any) => {
        createdStoneLedgerData = data
        return { id: 'stone-ref-lot-1', ...data }
      },
    },
    inventoryItemCodeCounter: {
      upsert: async () => ({ lastValue: 42 }),
    },
  }

  const repo = new StonesRepository(mockPrisma)
  const result = await repo.createGemstone(
    {
      name: 'Small Zambian Emerald Lot (Parcel of 20)',
      variety: 'Emerald',
      origin: 'Zambia',
      unit: 'CARAT',
      carat: 0.5, // 0.5 ct per piece
      quantity: 20, // 20 pieces lot
      trackingType: 'BULK_LOT',
      batchLot: 'LOT-ZAM-2026-A',
      ratePerUnit: 15000,
    },
    'company-jewel-1'
  )

  assert.equal(result.id, 'gem-lot-1')
  // Total fine weight = 0.5 * 20 = 10 carats
  assert.equal(createdInventoryItemData.fineWeight.toString(), '10')
  assert.equal(createdInventoryItemData.stoneWeight.toString(), '10')
  // 10 carats * 0.2 = 2 grams
  assert.equal(createdInventoryItemData.grossWeight.toString(), '2')
  assert.equal(createdInventoryItemData.quantity.toString(), '20')
  assert.equal(createdInventoryItemData.batchLot, 'LOT-ZAM-2026-A')
  assert.equal(createdInventoryItemData.metadata.trackingType, 'BULK_LOT')

  // StoneGemLedgerReference stores aggregate 10 carats credited
  assert.equal(createdStoneLedgerData.creditCarat.toString(), '10')
  assert.equal(createdStoneLedgerData.quantity.toString(), '20')
})

test('StonesRepository.findGemstones filters by companyId (including global records), status and variety', async () => {
  let capturedQuery: any = null
  const mockPrisma: any = {
    gemstoneMaster: {
      findMany: async (args: any) => {
        capturedQuery = args
        return [
          { id: 'g1', code: 'GEM-01', name: 'Ruby', status: 'ACTIVE', variety: 'Ruby' },
        ]
      },
    },
  }

  const repo = new StonesRepository(mockPrisma)
  const results = await repo.findGemstones(
    { companyId: 'comp-1' },
    { status: 'ACTIVE', variety: 'Ruby' }
  )

  assert.equal(results.length, 1)
  assert.deepEqual(capturedQuery.where.OR, [
    { companyId: 'comp-1' },
    { companyId: null },
  ])
  assert.equal(capturedQuery.where.status, 'ACTIVE')
  assert.deepEqual(capturedQuery.where.variety, { contains: 'Ruby', mode: 'insensitive' })
  assert.deepEqual(capturedQuery.orderBy, { createdAt: 'desc' })
})

test('StonesRepository.createDiamond automatically generates sequential barcode and creates InventoryItem and StoneGemLedgerReference', async () => {
  let createdDiamondData: any = null
  let createdInventoryItemData: any = null
  let createdLedgerData: any = null
  let createdStoneLedgerData: any = null

  const mockPrisma: any = {
    $transaction: async (fn: any) => fn(mockPrisma),
    diamondMaster: {
      findFirst: async () => null,
      create: async ({ data }: any) => {
        createdDiamondData = data
        return { id: 'dia-uuid-1', ...data }
      },
    },
    warehouse: {
      findFirst: async () => ({ id: 'wh-main-vault', name: 'Main Vault' }),
    },
    inventoryItem: {
      create: async ({ data }: any) => {
        createdInventoryItemData = data
        return { id: 'inv-item-1', ...data }
      },
    },
    inventoryLedger: {
      create: async ({ data }: any) => {
        createdLedgerData = data
        return { id: 'inv-mov-1', ...data }
      },
    },
    stoneGemLedgerReference: {
      create: async ({ data }: any) => {
        createdStoneLedgerData = data
        return { id: 'stone-ref-1', ...data }
      },
    },
  }

  const repo = new StonesRepository(mockPrisma)
  const result = await repo.createDiamond(
    {
      sku: 'DIA-EX-101',
      shape: 'ROUND',
      cut: 'EXCELLENT',
      color: 'E',
      clarity: 'VVS2',
      carat: 1.5,
      costPrice: 150000,
      sellingPrice: 195000,
      certificateNumber: 'GIA-1234567890',
      certificateIssuer: 'GIA',
    },
    'company-jewel-1',
    'branch-main-1'
  )

  // 1. Returns diamond enriched with generated barcode and inventoryItemId
  assert.equal(result.id, 'dia-uuid-1')
  assert.ok(result.barcode, 'Must generate a unique barcode')
  assert.ok(result.barcode.startsWith('DMD-'), 'Barcode must start with standard prefix DMD-')
  assert.equal(result.inventoryItemId, 'inv-item-1')

  // 2. Persists barcode in DiamondMaster record
  assert.equal(createdDiamondData.sku, 'DIA-EX-101')
  assert.equal(createdDiamondData.barcode, result.barcode)
  assert.equal(createdDiamondData.status, 'IN_STOCK')
  assert.equal(createdDiamondData.companyId, 'company-jewel-1')
  assert.equal(createdDiamondData.branchId, 'branch-main-1')

  // 3. Creates linked InventoryItem with itemType DIAMOND
  assert.ok(createdInventoryItemData, 'InventoryItem must be created')
  assert.equal(createdInventoryItemData.sku, 'DIA-EX-101')
  assert.equal(createdInventoryItemData.barcode, result.barcode)
  assert.equal(createdInventoryItemData.itemCode, result.barcode)
  assert.equal(createdInventoryItemData.itemType, 'DIAMOND')
  assert.equal(createdInventoryItemData.status, 'IN_STOCK')
  assert.equal(createdInventoryItemData.warehouseId, 'wh-main-vault')
  // 1.5 carats * 0.2 = 0.3 grams
  assert.equal(createdInventoryItemData.grossWeight.toString(), '0.3')
  assert.equal(createdInventoryItemData.fineWeight.toString(), '1.5')
  assert.equal(createdInventoryItemData.stoneWeight.toString(), '1.5')

  // 4. Creates InventoryLedger RECEIPT movement
  assert.ok(createdLedgerData, 'InventoryLedger must be created')
  assert.equal(createdLedgerData.movementType, 'RECEIPT')
  assert.equal(createdLedgerData.referenceType, 'DIAMOND_MASTER')
  assert.equal(createdLedgerData.referenceId, 'dia-uuid-1')

  // 5. Creates StoneGemLedgerReference initial stock entry
  assert.ok(createdStoneLedgerData, 'StoneGemLedgerReference must be created')
  assert.equal(createdStoneLedgerData.transactionType, 'DIAMOND_RECEIPT')
  assert.equal(createdStoneLedgerData.stoneType, 'DIAMOND')
  assert.equal(createdStoneLedgerData.creditCarat.toString(), '1.5')
  assert.equal(createdStoneLedgerData.debitCarat.toString(), '0')
  assert.equal(createdStoneLedgerData.referenceType, 'DIAMOND_MASTER')
  assert.equal(createdStoneLedgerData.referenceId, 'dia-uuid-1')
})

test('StonesRepository.createDiamond rejects duplicate SKU and duplicate barcode', async () => {
  const mockPrisma: any = {
    $transaction: async (fn: any) => fn(mockPrisma),
    diamondMaster: {
      findFirst: async ({ where }: any) => {
        if (where.sku === 'DIA-DUPLICATE') {
          return { id: 'existing-1', sku: 'DIA-DUPLICATE' }
        }
        if (where.barcode === 'DMD-DUPLICATE') {
          return { id: 'existing-2', barcode: 'DMD-DUPLICATE' }
        }
        return null
      },
    },
  }

  const repo = new StonesRepository(mockPrisma)

  // 1. Duplicate SKU
  await assert.rejects(
    async () => {
      await repo.createDiamond(
        {
          sku: 'DIA-DUPLICATE',
          shape: 'ROUND',
          cut: 'EXCELLENT',
          color: 'D',
          clarity: 'IF',
          carat: 1.0,
        },
        'comp-1'
      )
    },
    { message: /A diamond with SKU 'DIA-DUPLICATE' already exists/ }
  )

  // 2. Duplicate barcode
  await assert.rejects(
    async () => {
      await repo.createDiamond(
        {
          sku: 'DIA-UNIQUE',
          barcode: 'DMD-DUPLICATE',
          shape: 'ROUND',
          cut: 'EXCELLENT',
          color: 'D',
          clarity: 'IF',
          carat: 1.0,
        },
        'comp-1'
      )
    },
    { message: /DUPLICATE_BARCODE/ }
  )
})

test('StonesRepository.createDiamond creates certified diamond and creates linked DiamondCertification atomically', async () => {
  let createdDiamondData: any = null
  let createdCertData: any = null
  let inventoryItemsCreated = 0

  const mockPrisma: any = {
    $transaction: async (fn: any) => fn(mockPrisma),
    diamondMaster: {
      findFirst: async () => null,
      create: async ({ data }: any) => {
        createdDiamondData = data
        return { id: 'dia-cert-1', ...data }
      },
    },
    diamondCertification: {
      findFirst: async () => null,
      create: async ({ data }: any) => {
        createdCertData = data
        return { id: 'cert-uuid-1', ...data }
      },
    },
    warehouse: {
      findFirst: async () => ({ id: 'wh-vault-1', companyId: 'comp-1' }),
    },
    inventoryItem: {
      create: async ({ data }: any) => {
        inventoryItemsCreated++
        return { id: 'inv-item-1', ...data }
      },
    },
    inventoryLedger: {
      create: async ({ data }: any) => ({ id: 'inv-led-1', ...data }),
    },
    stoneGemLedgerReference: {
      create: async ({ data }: any) => ({ id: 'st-led-1', ...data }),
    },
  }

  const repo = new StonesRepository(mockPrisma)
  const result = await repo.createDiamond(
    {
      sku: 'DIA-CERT-001',
      diamondType: 'NATURAL',
      shape: 'ROUND',
      cut: 'EXCELLENT',
      color: 'D',
      clarity: 'VVS1',
      carat: 2.05,
      certificateIssuer: 'GIA',
      certificateNumber: '2489102482',
      costPrice: 500000,
      sellingPrice: 650000,
    },
    'comp-1',
    'branch-1'
  )

  assert.equal(result.sku, 'DIA-CERT-001')
  assert.equal(result.certificateNumber, '2489102482')
  assert.equal(result.certificateIssuer, 'GIA')
  assert.equal(createdCertData.certificateNumber, '2489102482')
  assert.equal(createdCertData.certificateIssuer, 'GIA')
  assert.equal(createdCertData.diamondId, 'dia-cert-1')
  assert.equal(inventoryItemsCreated, 1, 'Exactly one InventoryItem must be created')
})

test('StonesRepository.createDiamond rejects duplicate certificate numbers within company', async () => {
  const mockPrisma: any = {
    $transaction: async (fn: any) => fn(mockPrisma),
    diamondMaster: {
      findFirst: async ({ where }: any) => {
        if (where?.certificateNumber?.equals === 'GIA-DUPLICATE-999') {
          return { id: 'existing-dia', certificateNumber: 'GIA-DUPLICATE-999' }
        }
        return null
      },
    },
    diamondCertification: {
      findFirst: async ({ where }: any) => {
        if (where?.certificateNumber?.equals === 'GIA-DUPLICATE-999') {
          return { id: 'existing-cert', certificateNumber: 'GIA-DUPLICATE-999' }
        }
        return null
      },
    },
  }

  const repo = new StonesRepository(mockPrisma)
  await assert.rejects(
    async () => {
      await repo.createDiamond(
        {
          sku: 'DIA-CERT-999',
          shape: 'ROUND',
          cut: 'EXCELLENT',
          color: 'E',
          clarity: 'VS1',
          carat: 1.0,
          certificateIssuer: 'GIA',
          certificateNumber: 'GIA-DUPLICATE-999',
        },
        'comp-1'
      )
    },
    { message: /Certificate number "GIA-DUPLICATE-999" is already registered/ }
  )
})


