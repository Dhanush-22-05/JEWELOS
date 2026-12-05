import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  calculatePurchaseGst,
  isInterStateTransaction,
  roundCurrency,
  validateGstRate,
} from './gst-calculation.service'

test('GST Engine: roundCurrency eliminates floating point rounding errors', () => {
  assert.equal(roundCurrency(1750000 * 0.03), 52500)
  assert.equal(roundCurrency(1750000 * 0.05), 87500)
  assert.equal(roundCurrency(10.005), 10.01)
  assert.equal(roundCurrency(10.004), 10.00)
})

test('GST Engine: validateGstRate accepts valid rates and rejects invalid', () => {
  assert.doesNotThrow(() => validateGstRate(0))
  assert.doesNotThrow(() => validateGstRate(0.25))
  assert.doesNotThrow(() => validateGstRate(3))
  assert.doesNotThrow(() => validateGstRate(5))
  assert.doesNotThrow(() => validateGstRate(18))
  assert.doesNotThrow(() => validateGstRate(100))

  assert.throws(() => validateGstRate(-1), /Tax rate must be between 0% and 100%/)
  assert.throws(() => validateGstRate(101), /Tax rate must be between 0% and 100%/)
  assert.throws(() => validateGstRate(NaN), /Tax rate must be a valid number/)
})

test('GST Engine: isInterStateTransaction accurately determines intra-state vs inter-state', () => {
  // Same state prefix 27 (Maharashtra)
  const intraSupplier = { gstin: '27AABCM5678G1Z2', state: 'Maharashtra' }
  const intraComp = { gstin: '27AAACB1234M1Z5', state: 'Maharashtra' }
  assert.equal(isInterStateTransaction(intraSupplier, intraComp), false)

  // Different state: STC (Delhi 07) to Mumbai (27)
  const interSupplier = { gstin: '07AAACS1234F1Z1', state: 'Delhi' }
  assert.equal(isInterStateTransaction(interSupplier, intraComp), true)

  // State string fallback
  assert.equal(isInterStateTransaction({ state: 'Rajasthan' }, { state: 'Maharashtra' }), true)
  assert.equal(isInterStateTransaction({ state: 'Maharashtra' }, { state: 'Maharashtra' }), false)

  // Explicit override
  assert.equal(isInterStateTransaction(intraSupplier, intraComp, true), true)
  assert.equal(isInterStateTransaction(interSupplier, intraComp, false), false)
})

test('GST Engine: Intra-State calculation splits tax equally into CGST and SGST', () => {
  // Example from prompt: Subtotal ₹17,50,000 at 3% GST
  const res3 = calculatePurchaseGst({
    items: [
      { description: '22K Gold Bullion Bars', quantity: 5, unitPrice: 350000, taxRate: 3.0 },
    ],
    isInterState: false,
  })

  assert.equal(res3.subtotalAmount, 1750000)
  assert.equal(res3.taxableAmount, 1750000)
  assert.equal(res3.totalTaxAmount, 52500)
  assert.equal(res3.cgstAmount, 26250)
  assert.equal(res3.sgstAmount, 26250)
  assert.equal(res3.igstAmount, 0)
  assert.equal(res3.totalAmount, 1802500)

  // Changing GST to 5%
  const res5 = calculatePurchaseGst({
    items: [
      { description: '22K Gold Bullion Bars', quantity: 5, unitPrice: 350000, taxRate: 5.0 },
    ],
    isInterState: false,
  })

  assert.equal(res5.subtotalAmount, 1750000)
  assert.equal(res5.taxableAmount, 1750000)
  assert.equal(res5.totalTaxAmount, 87500)
  assert.equal(res5.cgstAmount, 43750)
  assert.equal(res5.sgstAmount, 43750)
  assert.equal(res5.igstAmount, 0)
  assert.equal(res5.totalAmount, 1837500)
})

test('GST Engine: Inter-State calculation applies full tax to IGST', () => {
  const res = calculatePurchaseGst({
    items: [
      { description: 'Fine Gold Cast Bars', quantity: 2, unitPrice: 500000, taxRate: 3.0 },
    ],
    isInterState: true,
  })

  assert.equal(res.subtotalAmount, 1000000)
  assert.equal(res.cgstAmount, 0)
  assert.equal(res.sgstAmount, 0)
  assert.equal(res.igstAmount, 30000)
  assert.equal(res.totalTaxAmount, 30000)
  assert.equal(res.totalAmount, 1030000)
})

test('GST Engine: 0% tax-exempt calculation', () => {
  const res = calculatePurchaseGst({
    items: [
      { description: 'Rough Gemstones Export/Exempt Transfer', quantity: 10, unitPrice: 50000, taxRate: 0.0 },
    ],
    isInterState: false,
  })

  assert.equal(res.subtotalAmount, 500000)
  assert.equal(res.taxableAmount, 500000)
  assert.equal(res.totalTaxAmount, 0)
  assert.equal(res.cgstAmount, 0)
  assert.equal(res.sgstAmount, 0)
  assert.equal(res.igstAmount, 0)
  assert.equal(res.totalAmount, 500000)
})

test('GST Engine: 0.25% diamond tax slab', () => {
  const res = calculatePurchaseGst({
    items: [
      { description: 'Cut & Polished Certified Diamonds', quantity: 4, unitPrice: 250000, taxRate: 0.25 },
    ],
    isInterState: false,
  })

  assert.equal(res.subtotalAmount, 1000000)
  assert.equal(res.totalTaxAmount, 2500)
  assert.equal(res.cgstAmount, 1250)
  assert.equal(res.sgstAmount, 1250)
  assert.equal(res.totalAmount, 1002500)
})
