import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { huidRegex, createHallmarkLogSchema, createPurityAssaySchema, createScaleCalibrationSchema } from './qc.schema'
import { qcService } from './qc.service'

describe('Quality Control Module - Unit & Domain Logic Tests', () => {
  // ─── 1. Hallmarking & HUID Validation ────────────────────────────────────────

  describe('HUID Schema & Format Validation', () => {
    it('accepts valid 6-character alphanumeric BIS HUID codes', () => {
      assert.strictEqual(huidRegex.test('AB12CD'), true)
      assert.strictEqual(huidRegex.test('H1A9B2'), true)
      assert.strictEqual(huidRegex.test('99ZZ88'), true)
      assert.strictEqual(huidRegex.test('a1b2c3'), true)
    })

    it('rejects invalid HUID formats (length != 6, special characters)', () => {
      assert.strictEqual(huidRegex.test('ABC12'), false) // 5 chars
      assert.strictEqual(huidRegex.test('ABC1234'), false) // 7 chars
      assert.strictEqual(huidRegex.test('AB-12C'), false) // special char
      assert.strictEqual(huidRegex.test(''), false)
    })

    it('validates hallmark creation payload correctly', () => {
      const validPayload = {
        huid: 'AB12CD',
        itemName: '22K Gold Traditional Bangle',
        category: 'BANGLE',
        metal: 'GOLD',
        purity: '22K (916)',
        grossWeight: 24.5,
        netWeight: 24.5,
        ahcCenter: 'National Assaying & Hallmarking Centre, Mumbai',
        status: 'PENDING' as const,
      }
      const parsed = createHallmarkLogSchema.parse(validPayload)
      assert.strictEqual(parsed.huid, 'AB12CD')
      assert.strictEqual(parsed.itemName, '22K Gold Traditional Bangle')
      assert.strictEqual(parsed.grossWeight, 24.5)
    })

    it('rejects invalid payload with negative weights or missing AHC center', () => {
      assert.throws(() => {
        createHallmarkLogSchema.parse({
          huid: 'AB12CD',
          itemName: 'Ring',
          purity: '22K',
          grossWeight: -5,
          netWeight: 2,
          ahcCenter: '',
        })
      })
    })
  })

  // ─── 2. Purity Assay Testing Calculations ─────────────────────────────────────

  describe('Purity Assay Calculations & Schema', () => {
    it('validates assay test input payload and ranges', () => {
      const payload = {
        itemType: 'FINISHED_JEWELLERY' as const,
        description: '22K Bridal Necklace',
        metal: 'GOLD',
        expectedPurity: 91.6,
        testedPurity: 91.45,
        grossWeight: 45.2,
        netWeight: 44.8,
        assayerName: 'Dr. R. K. Verma',
        testingMethod: 'XRF_SPECTROMETRY' as const,
        result: 'PASS' as const,
      }
      const parsed = createPurityAssaySchema.parse(payload)
      assert.strictEqual(parsed.expectedPurity, 91.6)
      assert.strictEqual(parsed.testedPurity, 91.45)
    })

    it('calculates variance and fine metal weight with precision', () => {
      const expectedPurity = 91.6
      const testedPurity = 91.55
      const netWeight = 50.0

      const variance = Math.round((testedPurity - expectedPurity) * 1000) / 1000
      const fineWeight = Math.round(((netWeight * testedPurity) / 100) * 1000) / 1000

      assert.strictEqual(variance, -0.05)
      assert.strictEqual(fineWeight, 45.775)
    })

    it('correctly calculates 24K bullion fine content', () => {
      const testedPurity = 99.99
      const netWeight = 1000.0 // 1 kg bar
      const fineWeight = Math.round(((netWeight * testedPurity) / 100) * 1000) / 1000

      assert.strictEqual(fineWeight, 999.9)
    })
  })

  // ─── 3. Weight Calibration Checks ─────────────────────────────────────────────

  describe('Weight Calibration Tolerance & Pass/Fail Determination', () => {
    it('passes calibration when observed variance is within permissible tolerance', () => {
      const standardWeight = 50.0
      const observedWeight = 50.002
      const tolerance = 0.005

      const variance = Math.round((observedWeight - standardWeight) * 10000) / 10000
      const result = Math.abs(variance) <= tolerance ? 'PASS' : 'FAIL'

      assert.strictEqual(variance, 0.002)
      assert.strictEqual(result, 'PASS')
    })

    it('fails calibration when observed variance exceeds permissible tolerance', () => {
      const standardWeight = 100.0
      const observedWeight = 100.012
      const tolerance = 0.005

      const variance = Math.round((observedWeight - standardWeight) * 10000) / 10000
      const result = Math.abs(variance) <= tolerance ? 'PASS' : 'FAIL'

      assert.strictEqual(variance, 0.012)
      assert.strictEqual(result, 'FAIL')
    })

    it('calculates next calibration due date accurately based on interval', () => {
      const calibrationDate = new Date('2026-11-15')
      const intervalDays = 30
      const nextDue = new Date(calibrationDate.getTime() + intervalDays * 24 * 60 * 60 * 1000)

      assert.strictEqual(nextDue.toISOString().slice(0, 10), '2026-12-15')
    })

    it('validates scale calibration schema correctly', () => {
      const payload = {
        scaleId: 'scale-001',
        inspectorName: 'Suresh Patel (NABL Metrologist)',
        standardWeight: 20.0,
        observedWeight: 20.001,
        tolerance: 0.003,
      }
      const parsed = createScaleCalibrationSchema.parse(payload)
      assert.strictEqual(parsed.scaleId, 'scale-001')
      assert.strictEqual(parsed.standardWeight, 20.0)
    })
  })
})
