import test from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma'
import { InventoryRepository } from './inventory.repository'
import { TagsRepository } from '../tags/tags.repository'

test('Auto Barcode Generation & POS Resolution Suite', async (t) => {
  try {
    await prisma.$queryRaw`SELECT 1`
  } catch (err: any) {
    t.skip(`Skipping live database test: PostgreSQL server is not reachable at 127.0.0.1:5432 (${err.message})`)
    return
  }

  const invRepo = new InventoryRepository()
  const tagsRepo = new TagsRepository()

  // 1. Setup isolated test tenant
  const timestamp = Date.now()
  const company = await prisma.company.create({
    data: {
      name: `Auto Barcode Test Co ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  const branch = await prisma.branch.create({
    data: {
      name: `Auto Barcode Branch ${timestamp}`,
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  const warehouse = await prisma.warehouse.create({
    data: {
      name: `Main Showroom Vault ${timestamp}`,
      companyId: company.id,
      branchId: branch.id,
      status: 'ACTIVE',
    },
  })

  const category = await prisma.productCategory.create({
    data: {
      name: `Gold Rings ${timestamp}`,
      companyId: company.id,
    },
  })

  await t.test('1. Product Master design creation alone produces ZERO physical inventory items or barcodes', async () => {
    const product = await prisma.product.create({
      data: {
        sku: `DSGN-RNG-${timestamp}`,
        name: '22K Handcrafted Filigree Solitaire Ring',
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 4.5,
        netWeight: 4.2,
        categoryId: category.id,
        companyId: company.id,
        status: 'ACTIVE',
      },
    })

    const itemsCount = await prisma.inventoryItem.count({
      where: { productId: product.id },
    })
    const tagsCount = await prisma.tag.count({
      where: { companyId: company.id },
    })

    assert.equal(itemsCount, 0, 'No physical inventory items must exist for a Product Master entry alone')
    assert.equal(tagsCount, 0, 'No barcodes or tags must be generated for a Product Master entry alone')
  })

  await t.test('2. Single piece Stock Entry automatically generates unique readable barcode (e.g. JWL-XXXXXX)', async () => {
    const product = await prisma.product.findFirstOrThrow({
      where: { sku: `DSGN-RNG-${timestamp}`, companyId: company.id },
    })

    const receiptResult = await invRepo.createReceipt({
      companyId: company.id,
      branchId: branch.id,
      warehouseId: warehouse.id,
      productId: product.id,
      name: product.name,
      itemType: 'JEWELLERY',
      purity: '22K',
      grossWeight: 4.5,
      netWeight: 4.2,
      fineWeight: 3.847,
      stoneWeight: 0.3,
      quantity: 1,
      sellingPrice: 42000,
      costPrice: 38000,
      requireCatalogueLinkage: true,
      // User did not provide manual barcode
    })

    assert.ok(receiptResult.item, 'Inventory item must be returned')
    assert.ok(receiptResult.item.barcode, 'Barcode must be auto-generated')
    assert.match(receiptResult.item.barcode, /^JWL-\d{6}$/, 'Barcode must follow sequential format JWL-XXXXXX')
    assert.equal(receiptResult.item.barcode, receiptResult.item.itemCode, 'Default barcode matches itemCode sequence')
    assert.ok(receiptResult.tag, 'Jewellery tag must be automatically created')
    assert.equal(receiptResult.tag.inventoryItemId, receiptResult.item.id)

    // Verify database record
    const dbItem = await prisma.inventoryItem.findUnique({
      where: { id: receiptResult.item.id },
    })
    assert.equal(dbItem?.barcode, receiptResult.item.barcode)
  })

  await t.test('3. Multi-piece Stock Entry (e.g. 5 pieces of same design) generates 5 distinct items with 5 unique sequential barcodes', async () => {
    const product = await prisma.product.findFirstOrThrow({
      where: { sku: `DSGN-RNG-${timestamp}`, companyId: company.id },
    })

    const multiReceipt = await invRepo.createReceipt({
      companyId: company.id,
      branchId: branch.id,
      warehouseId: warehouse.id,
      productId: product.id,
      name: product.name,
      itemType: 'JEWELLERY',
      purity: '22K',
      grossWeight: 20.0, // 4.0g per piece
      netWeight: 19.0,   // 3.8g per piece
      quantity: 5,       // 5 individual physical rings
      sellingPrice: 190000,
      costPrice: 170000,
      requireCatalogueLinkage: true,
    })

    assert.ok(multiReceipt.items, 'Multiple physical items must be returned')
    assert.equal(multiReceipt.items.length, 5, 'Must create exactly 5 individual inventory items')
    assert.ok(multiReceipt.tags, 'Multiple tags must be returned')
    assert.equal(multiReceipt.tags.length, 5, 'Must create exactly 5 individual tags')

    // Verify all 5 barcodes are distinct and formatted correctly
    const barcodes = multiReceipt.items.map(it => it.barcode)
    const uniqueBarcodes = new Set(barcodes)
    assert.equal(uniqueBarcodes.size, 5, 'Every individual jewellery piece must have a unique barcode')

    for (const bc of barcodes) {
      assert.ok(bc, 'Barcode must be non-null')
      assert.match(bc, /^JWL-\d{6}$/, `Barcode ${bc} must follow JWL-XXXXXX format`)
    }

    // Verify piece weights were allocated properly (20.0 / 5 = 4.0g each)
    for (const it of multiReceipt.items) {
      assert.equal(Number(it.quantity), 1, 'Each physical item has quantity 1')
      assert.equal(Number(it.grossWeight), 4.0, 'Gross weight per piece is 4.0g')
    }
  })

  await t.test('4. POS barcode scan immediately resolves the physical piece with details & sale eligibility', async () => {
    const item = await prisma.inventoryItem.findFirstOrThrow({
      where: { companyId: company.id, status: 'IN_STOCK' },
      include: { tag: true },
    })

    assert.ok(item.barcode, 'Item barcode must exist')
    const resolved = await tagsRepo.resolveTagOrItem(item.barcode, company.id, branch.id)
    assert.ok(resolved, 'Item must be resolved by barcode scan')
    assert.equal(resolved.isEligibleForSale, true, 'In-stock item must be eligible for sale')
    assert.equal(resolved.tag?.inventoryItemId, item.id)
    assert.equal(resolved.tag?.purity, '22K')
  })

  await t.test('5. Duplicate active barcode collision is rejected by transaction guard', async () => {
    const existing = await prisma.inventoryItem.findFirstOrThrow({
      where: { companyId: company.id },
    })
    assert.ok(existing.barcode, 'Existing barcode must be present')
    const collidingBarcode: string = existing.barcode

    await assert.rejects(
      async () => {
        await invRepo.createReceipt({
          companyId: company.id,
          branchId: branch.id,
          warehouseId: warehouse.id,
          name: 'Colliding Item',
          barcode: collidingBarcode, // attempting to reuse active barcode
          grossWeight: 5.0,
          netWeight: 5.0,
          quantity: 1,
        })
      },
      /DUPLICATE_BARCODE/,
      'Attempt to create item with existing active barcode must be rejected',
    )
  })

  // Cleanup test tenant
  await prisma.tag.deleteMany({ where: { companyId: company.id } })
  await prisma.inventoryLedger.deleteMany({ where: { companyId: company.id } })
  await prisma.stockBalance.deleteMany({ where: { companyId: company.id } })
  await prisma.inventoryItem.deleteMany({ where: { companyId: company.id } })
  await prisma.inventoryItemCodeReservation.deleteMany({ where: { companyId: company.id } })
  await prisma.inventoryItemCodeCounter.deleteMany({ where: { companyId: company.id } })
  await prisma.tagCounter.deleteMany({ where: { companyId: company.id } })
  await prisma.product.deleteMany({ where: { companyId: company.id } })
  await prisma.productCategory.deleteMany({ where: { companyId: company.id } })
  await prisma.warehouse.deleteMany({ where: { companyId: company.id } })
  await prisma.branch.deleteMany({ where: { companyId: company.id } })
  await prisma.company.deleteMany({ where: { id: company.id } })
})
