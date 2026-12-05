import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Server } from 'node:http'
import { app } from '../app'
import { createDesignSchema, updateDesignSchema, designQuerySchema } from './designs.validator'
import { createCadModelSchema, updateCadStatusSchema } from '../cad/cad.validator'
import { createCollectionSchema, addDesignsSchema } from '../collections/collections.validator'

test('Design & CAD routes are properly registered and protected by authentication', async () => {
  const server = app.listen(0, '127.0.0.1')

  try {
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve)
      server.once('error', reject)
    })

    const address = (server as Server).address()
    assert.ok(address && typeof address !== 'string')
    const baseUrl = `http://127.0.0.1:${address.port}`

    // 1. Designs routes protection
    const designsRes = await fetch(`${baseUrl}/api/v1/designs`)
    assert.equal(designsRes.status, 401)
    assert.equal((await designsRes.json()).code, 'UNAUTHORIZED')

    const createDesignRes = await fetch(`${baseUrl}/api/v1/designs`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Solitaire Ring' }),
    })
    assert.equal(createDesignRes.status, 401)

    // 2. CAD models routes protection
    const cadRes = await fetch(`${baseUrl}/api/v1/cad-models`)
    assert.equal(cadRes.status, 401)
    assert.equal((await cadRes.json()).code, 'UNAUTHORIZED')

    const downloadCadRes = await fetch(`${baseUrl}/api/v1/cad-models/test-id/download`)
    assert.equal(downloadCadRes.status, 401)

    // 3. Collections routes protection
    const collectionsRes = await fetch(`${baseUrl}/api/v1/collections`)
    assert.equal(collectionsRes.status, 401)
    assert.equal((await collectionsRes.json()).code, 'UNAUTHORIZED')

    const createColRes = await fetch(`${baseUrl}/api/v1/collections`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Diwali Heritage 2026' }),
    })
    assert.equal(createColRes.status, 401)
    // 4. CAD upload directory private storage protection
    const directCadRes = await fetch(`${baseUrl}/uploads/cad/confidential_file.3dm`)
    assert.equal(directCadRes.status, 403)
  } finally {
    server.close()
  }
})

test('Design validation schemas validate accurately', () => {
  // Valid payload
  const valid = createDesignSchema.safeParse({
    name: 'Royal Kundan Choker',
    category: 'Necklaces',
    metal: 'Gold',
    purity: '22K',
    expectedGrossWeight: 55.4,
    laborChargePerGram: 1200,
  })
  assert.equal(valid.success, true)
  if (valid.success) {
    assert.equal(valid.data.name, 'Royal Kundan Choker')
    assert.equal(valid.data.status, 'ACTIVE')
    assert.equal(valid.data.makingChargeType, 'PER_GRAM')
  }

  // Missing required name
  const missingName = createDesignSchema.safeParse({
    category: 'Rings',
    metal: 'Platinum',
    purity: '950',
  })
  assert.equal(missingName.success, false)

  // Query schema defaults
  const parsedQuery = designQuerySchema.safeParse({})
  assert.equal(parsedQuery.success, true)
  if (parsedQuery.success) {
    assert.equal(parsedQuery.data.page, 1)
    assert.equal(parsedQuery.data.limit, 20)
  }
})

test('CAD Model validation schemas validate correctly', () => {
  const valid = createCadModelSchema.safeParse({
    name: 'Solitaire Ring CAD v1',
    version: 'v1.0',
    software: 'MatrixGold',
    metalWeightEstimate: 4.8,
  })
  assert.equal(valid.success, true)

  const statusValid = updateCadStatusSchema.safeParse({
    status: 'APPROVED',
    approvalNotes: 'Approved for casting production.',
  })
  assert.equal(statusValid.success, true)

  const statusInvalid = updateCadStatusSchema.safeParse({
    status: 'INVALID_STATUS',
  })
  assert.equal(statusInvalid.success, false)
})

test('Seasonal Collection validation schemas prevent invalid inputs', () => {
  const valid = createCollectionSchema.safeParse({
    name: 'Summer Solstice 2026',
    season: 'SPRING_SUMMER',
    year: 2026,
    theme: 'Lightweight Italian Florals',
  })
  assert.equal(valid.success, true)

  const addDesignsValid = addDesignsSchema.safeParse({
    designIds: ['des-1', 'des-2'],
    notes: 'Featured bridal pieces',
  })
  assert.equal(addDesignsValid.success, true)

  const addDesignsEmpty = addDesignsSchema.safeParse({
    designIds: [],
  })
  assert.equal(addDesignsEmpty.success, false)
})

