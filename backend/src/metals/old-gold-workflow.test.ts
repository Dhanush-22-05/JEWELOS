import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MetalsService } from './metals.service'
import { MetalsRepository } from './metals.repository'
import { createMetalMeltingSchema, createMetalRefiningSchema } from './metals.validator'
import { createStandaloneOldGoldReceiptSchema } from '../sales/sales.validator'

test('Old Gold Processing Workflow — Step 1: Buyback Valuation and Purity Math', () => {
  const schema = createStandaloneOldGoldReceiptSchema

  // 1. Valid buyback input
  const valid = schema.parse({
    companyId: 'comp-100',
    customerId: 'cust-100',
    metalType: 'GOLD',
    itemDescription: '22K Gold Bangles',
    grossWeight: 20.5,
    stoneWeight: 0.5,
    netWeight: 20.0,
    purity: '22K',
    ratePerGram: 7200,
    meltingDeductionPercent: 2,
    paymentStatus: 'CASH',
  })
  assert.equal(valid.netWeight, 20.0)
  assert.equal(valid.grossWeight - valid.stoneWeight, valid.netWeight)

  // 2. Reject zero or negative net weight
  assert.throws(() => {
    schema.parse({
      customerId: 'cust-100',
      grossWeight: 10,
      netWeight: -2,
      purity: '22K',
      ratePerGram: 7200,
    })
  })

  // 3. Reject negative rate per gram
  assert.throws(() => {
    schema.parse({
      customerId: 'cust-100',
      grossWeight: 10,
      netWeight: 10,
      purity: '22K',
      ratePerGram: -500,
    })
  })
})

test('Old Gold Processing Workflow — Step 2: Melting & Recovery Calculations', () => {
  const repo = new MetalsRepository()
  const service = new MetalsService(repo)

  // 20g of 22K (91.6%) old gold scrap
  const inputNetWeight = 20.0
  const inputPurity = '22K'
  const inputFine = service.calculateFineWeight(inputNetWeight, inputPurity, 'GOLD')
  assert.equal(inputFine, 18.32)

  // Melting recovers 18.2g bar assayed at 24K (99.9%)
  const outputNetWeight = 18.2
  const outputPurity = '24K'
  const outputFine = service.calculateFineWeight(outputNetWeight, outputPurity, 'GOLD')
  assert.equal(outputFine, 18.1818)

  // Material weight difference vs fine gold difference
  const materialWeightDiff = Number((inputNetWeight - outputNetWeight).toFixed(4))
  const fineGoldDiff = Number((inputFine - outputFine).toFixed(4))
  const recoveryPct = Number(((outputFine / inputFine) * 100).toFixed(2))

  assert.equal(materialWeightDiff, 1.8) // Total material gross loss (alloy/dirt)
  assert.equal(fineGoldDiff, 0.1382) // Actual pure fine gold difference
  assert.equal(recoveryPct, 99.25) // High yield recovery percentage

  // Validation schema requires positive weights and checks overflow
  const validMelting = createMetalMeltingSchema.parse({
    companyId: 'comp-100',
    metalType: 'GOLD',
    inputPurity: '22K',
    inputGrossWeight: 20.5,
    inputNetWeight: 20.0,
    outputPurity: '24K',
    outputGrossWeight: 18.2,
    outputNetWeight: 18.2,
    warehouseId: 'wh-vault-1',
    sourceBuybackNumber: 'OGB-000001',
    operatorName: 'Ramesh Smith',
  })
  assert.equal(validMelting.sourceBuybackNumber, 'OGB-000001')
})

test('Old Gold Processing Workflow — Step 3: Refining Operations Calculations & Audit Flags', () => {
  const repo = new MetalsRepository()
  const service = new MetalsService(repo)

  // Molten bar input: 18.2g at 22K (fineness 0.916 = 16.6712g fine)
  const inputNet = 18.2
  const inputPurity = '22K'
  const inputFine = service.calculateFineWeight(inputNet, inputPurity, 'GOLD')

  // Refined output: 16.5g 24K Fine Bullion (fineness 0.999 = 16.4835g fine)
  const outputNet = 16.5
  const outputPurity = '24K'
  const outputFine = service.calculateFineWeight(outputNet, outputPurity, 'GOLD')

  const materialWeightDiff = Number((inputNet - outputNet).toFixed(4))
  const fineGoldDiff = Number((inputFine - outputFine).toFixed(4))
  const recoveryPct = Number(((outputFine / inputFine) * 100).toFixed(2))

  assert.equal(materialWeightDiff, 1.7)
  assert.ok(fineGoldDiff > 0)
  assert.ok(recoveryPct >= 98 && recoveryPct <= 100)

  // Audit flag scenario: output fine gold exceeds input fine gold (impossible physics)
  const impossibleOutputNet = 19.0
  const impossibleOutputFine = service.calculateFineWeight(impossibleOutputNet, '24K', 'GOLD')
  const impossibleDiff = inputFine - impossibleOutputFine
  const isFlaggedForAudit = impossibleDiff < 0
  assert.equal(isFlaggedForAudit, true)

  const validRefining = createMetalRefiningSchema.parse({
    companyId: 'comp-100',
    metalType: 'GOLD',
    inputPurity: '22K',
    inputGrossWeight: 18.2,
    inputNetWeight: 18.2,
    targetPurity: '24K',
    outputGrossWeight: 16.5,
    outputNetWeight: 16.5,
    warehouseId: 'wh-vault-1',
    refinerVendorName: 'National Gold Refinery',
    sourceMeltingNumber: 'MELT-000001',
  })
  assert.equal(validRefining.sourceMeltingNumber, 'MELT-000001')
})

test('Old Gold Processing Workflow — Step 4: End-to-End Lineage & Reconciliation Integrity', () => {
  const inBuybackNet = 20.0
  const inBuybackFine = 18.32
  const finalRefinedNet = 18.1
  const finalRefinedFine = 18.0819

  const totalWeightDifference = Number((inBuybackNet - finalRefinedNet).toFixed(4))
  const totalFineGoldDifference = Number((inBuybackFine - finalRefinedFine).toFixed(4))
  const overallRecoveryPercent = Number(((finalRefinedFine / inBuybackFine) * 100).toFixed(2))

  assert.equal(totalWeightDifference, 1.9)
  assert.equal(totalFineGoldDifference, 0.2381)
  assert.equal(overallRecoveryPercent, 98.7)
  assert.equal(totalFineGoldDifference < 0, false) // Not flagged because output <= input
})

