import { describe, it } from 'node:test'
import assert from 'node:assert'
import { CreateBomSchema } from './manufacturing.validator'

describe('CreateBomSchema Precious Metal & Purity Validation', () => {
  it('validates BOM with GOLD material and selected 22K (916) purity', () => {
    const validBom = {
      name: '22K Gold Peacock Necklace Specification',
      targetQuantity: 3,
      targetUnit: 'PIECE',
      items: [
        {
          itemType: 'CONSUMABLE',
          metalType: 'GOLD',
          purity: '22K (916)',
          quantity: 3,
          unit: 'GRAM',
          expectedWeight: 200,
        },
      ],
    }

    const result = CreateBomSchema.safeParse(validBom)
    assert.strictEqual(result.success, true, 'Valid Gold BOM payload with purity must succeed')
  })

  it('validates BOM with SILVER material and 925 Sterling purity', () => {
    const validBom = {
      name: 'Silver Anklet BOM',
      targetQuantity: 5,
      targetUnit: 'PIECE',
      items: [
        {
          itemType: 'METAL',
          metalType: 'SILVER',
          purity: '925 Sterling',
          quantity: 5,
          unit: 'GRAM',
          expectedWeight: 50,
        },
      ],
    }

    const result = CreateBomSchema.safeParse(validBom)
    assert.strictEqual(result.success, true)
  })

  it('rejects precious metal material when purity is missing or empty', () => {
    const invalidBom = {
      name: 'Gold Necklace BOM with missing purity',
      targetQuantity: 3,
      targetUnit: 'PIECE',
      items: [
        {
          itemType: 'CONSUMABLE',
          metalType: 'GOLD',
          purity: '',
          quantity: 3,
          unit: 'GRAM',
          expectedWeight: 200,
        },
      ],
    }

    const result = CreateBomSchema.safeParse(invalidBom)
    assert.strictEqual(result.success, false)
    if (!result.success) {
      const issue = result.error.issues.find(i => i.path.includes('purity'))
      assert.ok(issue, 'Must report purity issue for precious metal')
      assert.strictEqual(issue?.message, 'Purity is required for precious metal materials.')
    }
  })

  it('accepts non-precious materials without purity', () => {
    const validNonPreciousBom = {
      name: 'Diamond & Gemstone Setting BOM',
      targetQuantity: 1,
      targetUnit: 'PIECE',
      items: [
        {
          itemType: 'DIAMOND',
          quantity: 10,
          unit: 'CARAT',
          expectedWeight: 2.5,
        },
      ],
    }

    const result = CreateBomSchema.safeParse(validNonPreciousBom)
    assert.strictEqual(result.success, true)
  })

  it('allows omitting name in CreateBomSchema for auto-generation from product in repository', () => {
    const bomWithoutName = {
      productId: 'prod-12345',
      targetQuantity: 1,
      targetUnit: 'PIECE',
      items: [
        {
          itemType: 'METAL',
          metalType: 'GOLD',
          purity: '22K (916)',
          quantity: 1,
          unit: 'GRAM',
          expectedWeight: 10,
        },
      ],
    }

    const result = CreateBomSchema.safeParse(bomWithoutName)
    assert.strictEqual(result.success, true)
    if (result.success) {
      assert.strictEqual(result.data.name, '')
    }
  })

  it('preserves custom provided name in CreateBomSchema', () => {
    const bomWithCustomName = {
      name: 'Custom Diwali Ring Spec',
      productId: 'prod-12345',
      targetQuantity: 1,
      targetUnit: 'PIECE',
      items: [
        {
          itemType: 'METAL',
          metalType: 'GOLD',
          purity: '22K (916)',
          quantity: 1,
          unit: 'GRAM',
          expectedWeight: 10,
        },
      ],
    }

    const result = CreateBomSchema.safeParse(bomWithCustomName)
    assert.strictEqual(result.success, true)
    if (result.success) {
      assert.strictEqual(result.data.name, 'Custom Diwali Ring Spec')
    }
  })
})

