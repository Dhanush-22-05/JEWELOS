import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SalesRepository } from './sales.repository'
import { SalesService } from './sales.service'
import { calculatePurchaseLoyaltyPoints } from './loyalty-points'

test('purchase loyalty points include spend, item quantity, and repeat-purchase milestone', () => {
  assert.equal(calculatePurchaseLoyaltyPoints(12500, 3, 4), 128)
  assert.equal(calculatePurchaseLoyaltyPoints(12500, 3, 5), 153)
  assert.equal(calculatePurchaseLoyaltyPoints(99, 0, 1), 0)
})

test('SalesService initializes and exposes sales and old gold buyback methods', async () => {
  const mockRepo = new SalesRepository()
  const service = new SalesService(mockRepo)
  assert.ok(service)
  assert.equal(typeof service.createOldGoldReceipt, 'function')
  assert.equal(typeof service.listOldGoldReceipts, 'function')
  assert.equal(typeof service.getOldGoldReceiptById, 'function')
})

test('SalesService delegates createOldGoldReceipt to repository', async () => {
  const mockRepo = {
    createOldGoldReceipt: async (dto: any, receivedById?: string) => ({
      id: 'ogb-1',
      buybackNumber: 'OGB-TEST-001',
      customerId: dto.customerId,
      itemDescription: dto.itemDescription,
      grossWeight: dto.grossWeight,
      netWeight: dto.netWeight,
      purity: dto.purity,
      ratePerGram: dto.ratePerGram,
      assessedValue: dto.netWeight * dto.ratePerGram,
      finalPayableValue: dto.netWeight * dto.ratePerGram,
      receivedById,
    }),
  } as unknown as SalesRepository

  const service = new SalesService(mockRepo)
  const result = await service.createOldGoldReceipt({
    companyId: 'comp-1',
    customerId: 'cust-1',
    itemDescription: 'Old Gold 22K Bangle',
    grossWeight: 10.5,
    stoneWeight: 0.5,
    netWeight: 10.0,
    purity: '22K',
    ratePerGram: 7250,
    meltingDeductionPercent: 0,
    paymentStatus: 'CASH',
  }, 'user-1')

  assert.equal(result.id, 'ogb-1')
  assert.equal(result.buybackNumber, 'OGB-TEST-001')
  assert.equal(result.finalPayableValue, 72500)
})

test('SalesService throws when old gold receipt is not found', async () => {
  const mockRepo = {
    findOldGoldReceiptById: async () => null,
  } as unknown as SalesRepository

  const service = new SalesService(mockRepo)
  await assert.rejects(
    async () => service.getOldGoldReceiptById('non-existent'),
    /OLD_GOLD_RECEIPT_NOT_FOUND/
  )
})

test('createStandaloneOldGoldReceiptSchema supports and validates metalType (GOLD, PLATINUM, SILVER, DIAMOND)', async () => {
  const { createStandaloneOldGoldReceiptSchema } = await import('./sales.validator.js')

  // Default to GOLD when omitted
  const goldParsed = createStandaloneOldGoldReceiptSchema.parse({
    customerId: 'cust-1',
    grossWeight: 10,
    netWeight: 10,
    purity: '22K',
    ratePerGram: 7250,
  })
  assert.equal(goldParsed.metalType, 'GOLD')

  // Explicit PLATINUM
  const platParsed = createStandaloneOldGoldReceiptSchema.parse({
    customerId: 'cust-1',
    metalType: 'PLATINUM',
    grossWeight: 5,
    netWeight: 5,
    purity: 'Pt950',
    ratePerGram: 3450,
  })
  assert.equal(platParsed.metalType, 'PLATINUM')

  // Explicit SILVER
  const silverParsed = createStandaloneOldGoldReceiptSchema.parse({
    customerId: 'cust-1',
    metalType: 'SILVER',
    grossWeight: 50,
    netWeight: 50,
    purity: '925',
    ratePerGram: 95,
  })
  assert.equal(silverParsed.metalType, 'SILVER')

  // Explicit DIAMOND
  const diamondParsed = createStandaloneOldGoldReceiptSchema.parse({
    customerId: 'cust-1',
    metalType: 'DIAMOND',
    itemDescription: 'Diamond Ring Buyback',
    grossWeight: 4.5,
    stoneWeight: 0.8,
    netWeight: 3.7,
    purity: 'VVS-VS',
    ratePerGram: 65000,
  })
  assert.equal(diamondParsed.metalType, 'DIAMOND')

  // Rejects invalid metalType
  assert.throws(() => {
    createStandaloneOldGoldReceiptSchema.parse({
      customerId: 'cust-1',
      metalType: 'COPPER',
      grossWeight: 10,
      netWeight: 10,
      purity: '999',
      ratePerGram: 100,
    })
  })
})

test('SalesService delegates createOldGoldReceipt with metalType preserved', async () => {
  let capturedDto: any = null
  const mockRepo = {
    createOldGoldReceipt: async (dto: any) => {
      capturedDto = dto
      return { id: 'pm-1', buybackNumber: 'PM-001', ...dto }
    },
  } as unknown as SalesRepository

  const service = new SalesService(mockRepo)
  await service.createOldGoldReceipt({
    companyId: 'comp-1',
    customerId: 'cust-1',
    metalType: 'PLATINUM',
    itemDescription: 'Platinum Band',
    grossWeight: 4.2,
    netWeight: 4.2,
    purity: 'Pt950',
    ratePerGram: 3450,
  })

  assert.equal(capturedDto?.metalType, 'PLATINUM')
})

test('createCustomerAdvanceSchema validates material categories and product linking', async () => {
  const { createCustomerAdvanceSchema, updateCustomerAdvanceSchema, applyCustomerAdvanceSchema } = await import('./sales.validator.js')

  // Defaults to NOT_SPECIFIED when category omitted
  const defaultAdv = createCustomerAdvanceSchema.parse({
    customerId: 'cust-1',
    amount: 50000,
  })
  assert.equal(defaultAdv.category, 'NOT_SPECIFIED')
  assert.equal(defaultAdv.productId, undefined)

  // Accepts each valid category
  const categories = ['GOLD', 'SILVER', 'PLATINUM', 'DIAMOND', 'OTHER', 'NOT_SPECIFIED'] as const
  for (const cat of categories) {
    const parsed = createCustomerAdvanceSchema.parse({
      customerId: 'cust-1',
      category: cat,
      amount: 10000,
      productId: 'prod-123',
      itemDescription: `Intended ${cat} jewellery piece`,
    })
    assert.equal(parsed.category, cat)
    assert.equal(parsed.productId, 'prod-123')
    assert.equal(parsed.itemDescription, `Intended ${cat} jewellery piece`)
  }

  // Rejects invalid category
  assert.throws(() => {
    createCustomerAdvanceSchema.parse({
      customerId: 'cust-1',
      category: 'TITANIUM' as any,
      amount: 5000,
    })
  })

  // updateCustomerAdvanceSchema validates partial fields
  const updateParsed = updateCustomerAdvanceSchema.parse({
    category: 'DIAMOND',
    productId: 'prod-456',
    itemDescription: 'Changed to Diamond Solitaire Ring',
  })
  assert.equal(updateParsed.category, 'DIAMOND')
  assert.equal(updateParsed.productId, 'prod-456')

  // applyCustomerAdvanceSchema requires invoiceId
  const applyParsed = applyCustomerAdvanceSchema.parse({
    invoiceId: 'inv-123',
    amount: 25000,
  })
  assert.equal(applyParsed.invoiceId, 'inv-123')
  assert.equal(applyParsed.amount, 25000)

  // Rejects empty invoiceId or negative amount
  assert.throws(() => applyCustomerAdvanceSchema.parse({ invoiceId: '' }))
  assert.throws(() => applyCustomerAdvanceSchema.parse({ invoiceId: 'inv-1', amount: -500 }))
})

test('SalesService delegates customer advance operations to repository', async () => {
  let createdPayload: any = null
  let updatedPayload: any = null
  let appliedPayload: any = null

  const mockRepo = {
    createCustomerAdvance: async (dto: any, receivedById?: string) => {
      createdPayload = { dto, receivedById }
      return { id: 'adv-1', advanceNumber: 'ADV-001', ...dto }
    },
    findCustomerAdvances: async (scope: any) => [
      { id: 'adv-1', advanceNumber: 'ADV-001', category: 'GOLD', productId: 'p1', amount: 50000 }
    ],
    findCustomerAdvanceById: async (id: string) => {
      if (id === 'adv-1') return { id: 'adv-1', advanceNumber: 'ADV-001', category: 'GOLD', amount: 50000 }
      return null
    },
    updateCustomerAdvance: async (id: string, dto: any, updatedById?: string) => {
      updatedPayload = { id, dto, updatedById }
      return { id, advanceNumber: 'ADV-001', category: dto.category, productId: dto.productId }
    },
    applyCustomerAdvanceToInvoice: async (advanceId: string, dto: any, userId?: string) => {
      appliedPayload = { advanceId, dto, userId }
      return { advance: { id: advanceId, status: 'CONVERTED' }, appliedAmount: dto.amount || 50000 }
    },
  } as unknown as SalesRepository

  const service = new SalesService(mockRepo)

  // Create
  const adv = await service.createCustomerAdvance({
    companyId: 'comp-1',
    customerId: 'cust-1',
    category: 'GOLD',
    productId: 'p1',
    itemDescription: 'Gold Necklace',
    amount: 50000,
  }, 'user-1')
  assert.equal(adv.id, 'adv-1')
  assert.equal(createdPayload.dto.category, 'GOLD')
  assert.equal(createdPayload.dto.productId, 'p1')

  // List
  const list = await service.listCustomerAdvances({})
  assert.equal(list.length, 1)
  assert.equal(list[0]?.category, 'GOLD')

  // Get by ID
  const single = await service.getCustomerAdvanceById('adv-1')
  assert.equal(single.id, 'adv-1')

  // Get non-existent throws
  await assert.rejects(
    async () => service.getCustomerAdvanceById('adv-unknown'),
    /ADVANCE_NOT_FOUND/
  )

  // Update intended item
  const updated = await service.updateCustomerAdvance('adv-1', {
    category: 'PLATINUM',
    productId: 'p2',
    itemDescription: 'Changed to Platinum Band',
  }, 'user-2')
  assert.equal(updated.category, 'PLATINUM')
  assert.equal(updatedPayload.dto.category, 'PLATINUM')

  // Apply to invoice
  const applied = await service.applyCustomerAdvanceToInvoice('adv-1', {
    invoiceId: 'inv-100',
    amount: 30000,
  }, 'user-1')
  assert.equal(applied.appliedAmount, 30000)
  assert.equal(appliedPayload.advanceId, 'adv-1')
  assert.equal(appliedPayload.dto.invoiceId, 'inv-100')
})

test('normalizeProductMaterialCategory and validateProductCategoryMatch enforce strict category-product alignment', async () => {
  const { normalizeProductMaterialCategory, validateProductCategoryMatch } = await import('./sales.types.js')

  // Normalization checks
  assert.equal(normalizeProductMaterialCategory({ metalType: 'GOLD', productType: 'JEWELLERY' }), 'GOLD')
  assert.equal(normalizeProductMaterialCategory({ metalType: null, productType: 'GOLD_BULLION' }), 'GOLD')
  assert.equal(normalizeProductMaterialCategory({ metalType: 'SILVER', productType: 'JEWELLERY' }), 'SILVER')
  assert.equal(normalizeProductMaterialCategory({ metalType: null, productType: 'SILVER_BULLION' }), 'SILVER')
  assert.equal(normalizeProductMaterialCategory({ metalType: 'PLATINUM', productType: 'JEWELLERY' }), 'PLATINUM')
  assert.equal(normalizeProductMaterialCategory({ metalType: 'DIAMOND', productType: 'JEWELLERY' }), 'DIAMOND')
  assert.equal(normalizeProductMaterialCategory({ metalType: 'GOLD', productType: 'DIAMOND' }), 'DIAMOND')
  assert.equal(normalizeProductMaterialCategory({ metalType: 'OTHER', productType: 'GEMSTONE' }), 'OTHER')

  // Validation: matching product and category
  assert.doesNotThrow(() => {
    validateProductCategoryMatch('GOLD', { sku: 'SKU-G1', name: 'Gold Bangle', metalType: 'GOLD' })
  })
  assert.doesNotThrow(() => {
    validateProductCategoryMatch('DIAMOND', { sku: 'SKU-D1', name: 'Solitaire Ring', metalType: 'DIAMOND' })
  })
  assert.doesNotThrow(() => {
    validateProductCategoryMatch('PLATINUM', { sku: 'SKU-P1', name: 'Platinum Band', metalType: 'PLATINUM' })
  })
  assert.doesNotThrow(() => {
    validateProductCategoryMatch('SILVER', { sku: 'SKU-S1', name: 'Silver Chain', metalType: 'SILVER' })
  })
  assert.doesNotThrow(() => {
    validateProductCategoryMatch('OTHER', { sku: 'SKU-O1', name: 'Ruby Gemstone', metalType: 'OTHER' })
  })

  // Validation: NOT_SPECIFIED rejects product linking
  assert.throws(
    () => validateProductCategoryMatch('NOT_SPECIFIED', { sku: 'SKU-G1', name: 'Gold Bangle', metalType: 'GOLD' }),
    /A specific material category.*must be selected before linking a catalogue product/
  )

  // Validation: Mismatch rejects product linking with CATEGORY_PRODUCT_MISMATCH
  assert.throws(
    () => validateProductCategoryMatch('GOLD', { sku: 'SKU-4421', name: 'Diamond Solitaire Ring', metalType: 'DIAMOND' }),
    /CATEGORY_PRODUCT_MISMATCH: Selected product 'SKU-4421 - Diamond Solitaire Ring' \(DIAMOND\) does not match material category 'GOLD'/
  )
  assert.throws(
    () => validateProductCategoryMatch('SILVER', { sku: 'SKU-3892', name: '22K Gold Necklace Set', metalType: 'GOLD' }),
    /CATEGORY_PRODUCT_MISMATCH/
  )
})


