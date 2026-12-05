import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getCustomerExclusionReason, parseCampaignInput, validatePoster } from './campaigns.validation'

const validCampaign = {
  title: 'Festival collection',
  description: 'A seasonal offer for our customers.',
  offerType: 'PERCENTAGE_DISCOUNT',
  discountValue: 10,
  startsAt: '2026-10-20T00:00:00.000Z',
  expiresAt: '2026-11-01T00:00:00.000Z',
  applicableItems: ['Gold jewellery'],
}

test('campaign input accepts a valid offer and trims text', () => {
  const parsed = parseCampaignInput({ ...validCampaign, title: ' Festival collection ' })
  assert.equal(parsed?.title, 'Festival collection')
  assert.equal(parsed?.discountValue, 10)
})

test('campaign input rejects invalid discount, date order, and missing required content', () => {
  assert.equal(parseCampaignInput({ ...validCampaign, discountValue: 101 }), null)
  assert.equal(parseCampaignInput({ ...validCampaign, expiresAt: validCampaign.startsAt }), null)
  assert.equal(parseCampaignInput({ ...validCampaign, description: '  ' }), null)
  assert.equal(parseCampaignInput({ ...validCampaign, discountValue: Number.NaN }), null)
})

test('campaign input does not require a discount value for non-discount offers', () => {
  const parsed = parseCampaignInput({ ...validCampaign, offerType: 'NEW_COLLECTION', discountValue: undefined })
  assert.equal(parsed?.offerType, 'NEW_COLLECTION')
  assert.equal(parsed?.discountValue, undefined)
})

test('audience exclusion requires active customer and explicit channel consent', () => {
  const customer = { status: 'ACTIVE', email: 'customer@example.com', mobile: '9876543210' }
  assert.equal(getCustomerExclusionReason(customer, false, 'EMAIL'), 'Promotional consent is not recorded for this channel')
  assert.equal(getCustomerExclusionReason({ ...customer, status: 'INACTIVE' }, true, 'EMAIL'), 'Customer is inactive')
  assert.equal(getCustomerExclusionReason({ ...customer, email: null }, true, 'EMAIL'), 'Customer has no email address')
  assert.equal(getCustomerExclusionReason({ ...customer, mobile: 'not-a-number' }, true, 'SMS'), 'Customer mobile number is invalid')
  assert.equal(getCustomerExclusionReason(customer, true, 'WHATSAPP'), null)
})

test('poster validation checks image signatures and size instead of trusting MIME type', () => {
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  assert.equal(validatePoster('image/png', png), '.png')
  assert.equal(validatePoster('image/jpeg', png), null)
  assert.equal(validatePoster('image/png', Buffer.alloc(5 * 1024 * 1024 + 1)), null)
})

test('campaign input accepts single or multiple valid image URLs and rejects invalid ones', () => {
  const single = '/uploads/campaigns/11111111-2222-3333-4444-555555555555.png'
  const multiple = '/uploads/campaigns/11111111-2222-3333-4444-555555555555.png,/uploads/campaigns/66666666-7777-8888-9999-000000000000.jpg'
  assert.equal(parseCampaignInput({ ...validCampaign, imageUrl: single })?.imageUrl, single)
  assert.equal(parseCampaignInput({ ...validCampaign, imageUrl: multiple })?.imageUrl, multiple)
  assert.equal(parseCampaignInput({ ...validCampaign, imageUrl: 'invalid-url' }), null)
  assert.equal(parseCampaignInput({ ...validCampaign, imageUrl: `${single},invalid-url` }), null)
})

