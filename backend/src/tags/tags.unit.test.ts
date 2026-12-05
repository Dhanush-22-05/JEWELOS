import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveItemMetalAndPurity } from './tags.repository'
import { normalizeAndValidateHuid, generateNextTagNumber } from './tag-generator'

test('resolveItemMetalAndPurity accurately resolves metal and purity for untagged items and tag creation', () => {
  // 1. Silver Bullion Bar (999) without attached product master (e.g. from Metal Receipt)
  const silverBullion = {
    itemCode: 'M-CODE-MRCP-000002',
    name: 'SILVER Bullion Bar (999)',
    sku: 'M-SKU-000002',
    itemType: 'SILVER_BULLION',
    purity: '999',
    product: null,
  }
  const resSilver = resolveItemMetalAndPurity(silverBullion)
  assert.equal(resSilver.metal, 'SILVER', 'Silver bullion bar must resolve to metal: SILVER')
  assert.equal(resSilver.purity, '999', 'Purity must remain 999')

  // 2. Molten Gold Bar (24K) from Melting batch
  const moltenGold = {
    itemCode: 'BAR-CODE-MELT-000002',
    name: 'Molten GOLD Bar (24K)',
    sku: 'BAR-SKU-000002',
    itemType: 'GOLD_BULLION',
    purity: '24K',
    product: null,
  }
  const resGold = resolveItemMetalAndPurity(moltenGold)
  assert.equal(resGold.metal, 'GOLD', 'Molten gold bar must resolve to metal: GOLD')
  assert.equal(resGold.purity, '24K', 'Purity must remain 24K')

  // 3. Platinum item
  const platinumBand = {
    itemCode: 'PLT-BAND-001',
    name: 'Platinum Band (Pt 950)',
    sku: 'PLT-SKU-001',
    itemType: 'JEWELLERY',
    purity: '950',
    product: null,
  }
  const resPlat = resolveItemMetalAndPurity(platinumBand)
  assert.equal(resPlat.metal, 'PLATINUM')
  assert.equal(resPlat.purity, '950')

  // 4. Diamond item
  const diamondItem = {
    itemCode: 'DMD-100200',
    name: '1.00ct Round Brilliant Solitaire',
    sku: 'DIA-100200',
    itemType: 'DIAMOND',
    purity: 'VVS1',
    product: null,
  }
  const resDia = resolveItemMetalAndPurity(diamondItem)
  assert.equal(resDia.metal, 'DIAMOND')
  assert.equal(resDia.purity, 'VVS1')

  // 5. Product master override
  const itemWithProduct = {
    itemCode: 'RING-001',
    name: 'Silver-finished Gold Ring',
    sku: 'SKU-001',
    itemType: 'JEWELLERY',
    purity: '18K',
    product: {
      metalType: 'GOLD',
      purity: '18K',
    },
  }
  const resProd = resolveItemMetalAndPurity(itemWithProduct)
  assert.equal(resProd.metal, 'GOLD')
  assert.equal(resProd.purity, '18K')

  // 6. Silver Bullion Bar (999) even if attached to mismatched/default GOLD product master
  const silverBarWithMismatchedProduct = {
    itemCode: 'M-CODE-MRCP-000002',
    name: 'SILVER Bullion Bar (999)',
    sku: 'M-SKU-000002',
    itemType: 'SILVER_BULLION',
    purity: '999',
    product: {
      metalType: 'GOLD',
      purity: '999',
    },
  }
  const resMismatched = resolveItemMetalAndPurity(silverBarWithMismatchedProduct)
  assert.equal(resMismatched.metal, 'SILVER', 'Silver bullion bar with generic product master must resolve to SILVER, never GOLD')
  assert.equal(resMismatched.purity, '999')
})

test('normalizeAndValidateHuid validates 6-character alphanumeric HUID strings', () => {
  assert.equal(normalizeAndValidateHuid('ab1234'), 'AB1234')
  assert.equal(normalizeAndValidateHuid('XY9876'), 'XY9876')
  assert.equal(normalizeAndValidateHuid(''), null)
  assert.equal(normalizeAndValidateHuid(null as any), null)
  assert.throws(() => normalizeAndValidateHuid('12345'), /HUID must be exactly 6 alphanumeric characters/)
  assert.throws(() => normalizeAndValidateHuid('TOOLONG123'), /HUID must be exactly 6 alphanumeric characters/)
})

test('generateNextTagNumber formats sequential tags with prefix and padding', async () => {
  const mockTx: any = {
    $queryRaw: async () => [{ lastValue: 1 }],
    tag: {
      findUnique: async () => null,
      findFirst: async () => null,
    },
  }
  const tagNum = await generateNextTagNumber(mockTx, 'comp-1', 'TAG')
  assert.equal(tagNum, 'TAG-000001')

  mockTx.$queryRaw = async () => [{ lastValue: 42 }]
  const tagNum42 = await generateNextTagNumber(mockTx, 'comp-1', 'TAG')
  assert.equal(tagNum42, 'TAG-000042')

  mockTx.$queryRaw = async () => [{ lastValue: 9999 }]
  const tagNumCustom = await generateNextTagNumber(mockTx, 'comp-1', 'CUSTOM')
  assert.equal(tagNumCustom, 'CUSTOM-009999')
})
