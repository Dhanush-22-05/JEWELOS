import assert from 'node:assert/strict'
import { test, describe } from 'node:test'
import { computeTier } from './marketing.repository'
import {
  validateLoyaltyConfig,
  validateLoyaltyAdjustment,
  validateCommunicationTemplate,
  validateAlertBroadcast,
} from './marketing.validator'
import { BadRequestError } from '../common/errors/app-error'

const defaultConfig = {
  silverThreshold: 50000,
  goldThreshold: 200000,
  platinumThreshold: 500000,
  bronzeMultiplier: 1.0,
  silverMultiplier: 1.25,
  goldMultiplier: 1.5,
  platinumMultiplier: 2.0,
}

describe('Marketing Module - Unit Tests', () => {
  test('Tier Computation: should assign correct tiers and multipliers based on spend', () => {
    const bronze = computeTier(15000, defaultConfig)
    assert.equal(bronze.tier, 'BRONZE')
    assert.equal(bronze.multiplier, 1.0)

    const silver = computeTier(75000, defaultConfig)
    assert.equal(silver.tier, 'SILVER')
    assert.equal(silver.multiplier, 1.25)

    const gold = computeTier(350000, defaultConfig)
    assert.equal(gold.tier, 'GOLD')
    assert.equal(gold.multiplier, 1.5)

    const platinum = computeTier(500000, defaultConfig)
    assert.equal(platinum.tier, 'PLATINUM')
    assert.equal(platinum.multiplier, 2.0)

    const highSpend = computeTier(1200000, defaultConfig)
    assert.equal(highSpend.tier, 'PLATINUM')
    assert.equal(highSpend.multiplier, 2.0)
  })

  test('Loyalty Config Validation: accepts valid payload and sanitizes values', () => {
    const payload = {
      programName: 'GoldPrivilege',
      pointsPerRupee: 0.02,
      rupeesPerPoint: 1.5,
      minPointsToRedeem: 200,
      silverThreshold: 75000,
      goldThreshold: 250000,
      platinumThreshold: 600000,
      bronzeMultiplier: 1.0,
      silverMultiplier: 1.3,
      goldMultiplier: 1.6,
      platinumMultiplier: 2.2,
      status: 'ACTIVE',
    }
    const validated = validateLoyaltyConfig(payload)
    assert.equal(validated.programName, 'GoldPrivilege')
    assert.equal(validated.pointsPerRupee, 0.02)
    assert.equal(validated.rupeesPerPoint, 1.5)
    assert.equal(validated.minPointsToRedeem, 200)
  })

  test('Loyalty Config Validation: rejects negative numbers and invalid status', () => {
    assert.throws(() => validateLoyaltyConfig({ pointsPerRupee: -1 }), BadRequestError)
    assert.throws(() => validateLoyaltyConfig({ programName: '' }), BadRequestError)
    assert.throws(() => validateLoyaltyConfig({ status: 'INVALID_STATUS' }), BadRequestError)
  })

  test('Loyalty Adjustment Validation: accepts valid credit and debit adjustments', () => {
    const credit = validateLoyaltyAdjustment({
      customerId: 'cust-123',
      adjustmentType: 'CREDIT',
      points: 50,
      reason: 'Diwali Festive Bonus Points',
    })
    assert.equal(credit.customerId, 'cust-123')
    assert.equal(credit.adjustmentType, 'CREDIT')
    assert.equal(credit.points, 50)
    assert.equal(credit.reason, 'Diwali Festive Bonus Points')

    const debit = validateLoyaltyAdjustment({
      customerId: 'cust-456',
      adjustmentType: 'DEBIT',
      points: 30,
      reason: 'Correction for cancelled exchange',
      notes: 'Manager approved',
    })
    assert.equal(debit.adjustmentType, 'DEBIT')
    assert.equal(debit.points, 30)
    assert.equal(debit.notes, 'Manager approved')
  })

  test('Loyalty Adjustment Validation: rejects invalid payloads', () => {
    assert.throws(() => validateLoyaltyAdjustment({ customerId: '', adjustmentType: 'CREDIT', points: 10, reason: 'test' }), BadRequestError)
    assert.throws(() => validateLoyaltyAdjustment({ customerId: 'c1', adjustmentType: 'MULTIPLY', points: 10, reason: 'test' }), BadRequestError)
    assert.throws(() => validateLoyaltyAdjustment({ customerId: 'c1', adjustmentType: 'CREDIT', points: -5, reason: 'test' }), BadRequestError)
    assert.throws(() => validateLoyaltyAdjustment({ customerId: 'c1', adjustmentType: 'CREDIT', points: 10, reason: '' }), BadRequestError)
  })

  test('Communication Template Validation: accepts valid WhatsApp and SMS templates', () => {
    const wa = validateCommunicationTemplate({
      name: 'Diwali Dhamaka Greetings',
      channel: 'WHATSAPP',
      category: 'FESTIVAL',
      festivalName: 'DIWALI',
      subject: 'Shubh Deepavali',
      body: 'Happy Diwali {customer_name}! Avail special discount on hallmarked gold.',
      variables: ['customer_name'],
    })
    assert.equal(wa.name, 'Diwali Dhamaka Greetings')
    assert.equal(wa.channel, 'WHATSAPP')
    assert.equal(wa.category, 'FESTIVAL')
    assert.deepEqual(wa.variables, ['customer_name'])
  })

  test('Communication Template Validation: rejects invalid channel and missing body', () => {
    assert.throws(() => validateCommunicationTemplate({ name: 'Test', channel: 'TELEGRAM', category: 'GENERAL', body: 'Hi' }), BadRequestError)
    assert.throws(() => validateCommunicationTemplate({ name: 'Test', channel: 'SMS', category: 'GENERAL', body: '' }), BadRequestError)
  })

  test('Alert Broadcast Validation: validates channels and audience filters', () => {
    const valid = validateAlertBroadcast({
      channel: 'WHATSAPP',
      audienceFilter: 'BIRTHDAY_TODAY',
    })
    assert.equal(valid.channel, 'WHATSAPP')
    assert.equal(valid.audienceFilter, 'BIRTHDAY_TODAY')

    const invoiceRecent = validateAlertBroadcast({
      channel: 'SMS',
      audienceFilter: 'INVOICE_RECENT',
    })
    assert.equal(invoiceRecent.audienceFilter, 'INVOICE_RECENT')

    const paymentDue = validateAlertBroadcast({
      channel: 'WHATSAPP',
      audienceFilter: 'PAYMENT_DUE',
    })
    assert.equal(paymentDue.audienceFilter, 'PAYMENT_DUE')

    assert.throws(() => validateAlertBroadcast({ channel: 'WHATSAPP', audienceFilter: 'UNKNOWN_AUDIENCE' }), BadRequestError)
    assert.throws(() => validateAlertBroadcast({ channel: 'POSTAL_MAIL', audienceFilter: 'ALL' }), BadRequestError)
  })
})
