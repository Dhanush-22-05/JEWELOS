import path from 'node:path'
import dotenv from 'dotenv'
dotenv.config({ path: path.resolve(__dirname, '../../.env') })
dotenv.config({ path: path.resolve(process.cwd(), 'backend/.env') })
import test from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma'
import { productsService } from './products.service'
import { createProductSchema, updateProductSchema } from './products.validator'
import { InventoryService } from '../inventory/inventory.service'
import { TagsService } from '../tags/tags.service'
import { ConflictError, NotFoundError } from '../common/errors/app-error'

test('JewelOS — Product Master Live End-to-End Database & Workflow Verification', async (t) => {
  let companyId = ''
  let branchId = ''
  let warehouseId = ''
  let categoryId = ''
  let testUserId = ''
  let createdProductId = ''
  let createdInventoryItemId = ''
  let createdTagId = ''
  let createdLedgerId = ''

  const inventoryService = new InventoryService()
  const tagsService = new TagsService()

  const runId = Date.now().toString().slice(-6)
  const uniqueSku = `E2E-PROD-${runId}`
  const uniqueHuid = `H${runId.slice(-5)}`

  // ─── 0. Setup Environment ──────────────────────────────────────────────────
  await t.test('0. Connect to real PostgreSQL and initialize isolated tenant context', async () => {
    let company = await prisma.company.findFirst()
    if (!company) {
      company = await prisma.company.create({
        data: { name: 'JewelOS E2E Verification Retailers' },
      })
    }
    companyId = company.id

    let branch = await prisma.branch.findFirst({ where: { companyId } })
    if (!branch) {
      branch = await prisma.branch.create({
        data: {
          name: 'Main Showroom E2E',
          code: `BR-${runId}`,
          companyId,
        },
      })
    }
    branchId = branch.id

    let warehouse = await prisma.warehouse.findFirst({ where: { companyId } })
    if (!warehouse) {
      warehouse = await prisma.warehouse.create({
        data: {
          name: 'Main Vault',
          companyId,
          branchId,
        },
      })
    }
    warehouseId = warehouse.id

    await productsService.ensureDefaultCategories(companyId)
    const categories = await productsService.listCategories({
      OR: [{ companyId }, { companyId: null }],
    })
    assert.ok(categories.length > 0, 'Categories must be populated')
    categoryId = categories[0]!.id

    const caller = await prisma.user.create({
      data: {
        name: 'E2E Product Manager',
        email: `e2e-prod-mgr-${runId}@jewelos.test`,
        role: 'ADMIN',
      },
    })
    testUserId = caller.id
  })

  // ─── 1. Product Creation & Database Persistence ───────────────────────────
  await t.test('1. Create complete 4-step jewellery product and verify real PostgreSQL persistence', async () => {
    const productPayload = {
      sku: uniqueSku,
      barcode: `BAR-${runId}`,
      name: '22K Traditional Bridal Heritage Gold Choker',
      categoryId,
      productType: 'JEWELLERY',
      metalType: 'GOLD',
      purity: '22K',
      grossWeight: 24.5,
      stoneWeight: 1.5,
      netWeight: 23.0,
      fineWeight: 21.068,
      makingCharge: 450,
      makingChargeType: 'PER_GRAM',
      labourCharge: 200,
      wastagePercent: 3.0,
      taxRate: 3.0,
      hsnCode: '7113',
      costPrice: 125000,
      sellingPrice: 175000,
      status: 'ACTIVE',
      unit: 'PIECE',
      collection: 'Heritage Royale',
      brand: 'JewelOS Signature',
      description: 'Handcrafted bridal choker in antique finish with temple motifs',
      diamondCarat: 1.25,
      diamondCut: 'EXCELLENT',
      diamondColor: 'G',
      diamondClarity: 'VVS1',
      diamondShape: 'ROUND',
      gemstoneType: 'RUBY',
      certificateNumber: `GIA-${runId}`,
      certificateIssuer: 'GIA',
      companyId,
      branchId,
      metadata: {
        subcategory: 'Temple Antique',
        stonePieces: 12,
        stonePrice: 15000,
      },
    }

    const created = await productsService.createProduct(
      productPayload as any,
      { userId: testUserId, actor: testUserId }
    )

    assert.ok(created.id, 'Product ID must be generated')
    createdProductId = created.id

    // Simulate page refresh: query directly from PostgreSQL
    const freshFromDb = await prisma.product.findUnique({
      where: { id: createdProductId },
    })

    assert.ok(freshFromDb, 'Product must persist in PostgreSQL')
    assert.equal(freshFromDb.sku, uniqueSku)
    assert.equal(freshFromDb.name, '22K Traditional Bridal Heritage Gold Choker')
    assert.equal(freshFromDb.metalType, 'GOLD')
    assert.equal(freshFromDb.purity, '22K')
    assert.equal(Number(freshFromDb.grossWeight), 24.5)
    assert.equal(Number(freshFromDb.stoneWeight), 1.5)
    assert.equal(Number(freshFromDb.netWeight), 23.0)
    assert.equal(Number(freshFromDb.fineWeight), 21.068)
    assert.equal(freshFromDb.makingChargeType, 'PER_GRAM')
    assert.equal(Number(freshFromDb.makingCharge), 450)
    assert.equal(Number(freshFromDb.labourCharge), 200)
    assert.equal(Number(freshFromDb.wastagePercent), 3.0)
    assert.equal(Number(freshFromDb.taxRate), 3.0)
    assert.equal(freshFromDb.hsnCode, '7113')
    assert.equal(Number(freshFromDb.sellingPrice), 175000)
    assert.equal(Number(freshFromDb.costPrice), 125000)
    assert.equal(freshFromDb.status, 'ACTIVE')
    assert.equal(Number(freshFromDb.diamondCarat), 1.25)
    assert.equal(freshFromDb.diamondCut, 'EXCELLENT')
    assert.equal(freshFromDb.diamondColor, 'G')
    assert.equal(freshFromDb.diamondClarity, 'VVS1')
    assert.equal(freshFromDb.diamondShape, 'ROUND')
    assert.equal(freshFromDb.gemstoneType, 'RUBY')
    assert.equal(freshFromDb.certificateNumber, `GIA-${runId}`)
    assert.equal(freshFromDb.certificateIssuer, 'GIA')
    assert.equal(freshFromDb.collection, 'Heritage Royale')
    assert.equal(freshFromDb.brand, 'JewelOS Signature')
  })

  // ─── 2. Edit Mode & Updating All 4 Steps ───────────────────────────────────
  await t.test('2. Edit product and verify multi-step field persistence across updates', async () => {
    const updatePayload = {
      name: '22K Traditional Bridal Heritage Gold Choker - Updated Edition',
      grossWeight: 25.0,
      netWeight: 23.5,
      fineWeight: 21.526,
      sellingPrice: 185000,
      diamondClarity: 'VVS2',
      metadata: {
        subcategory: 'Temple Antique Premium',
        stonePieces: 14,
        stonePrice: 18000,
      },
    }

    const updated = await productsService.updateProduct(
      createdProductId,
      updatePayload,
      { companyId },
      { userId: testUserId, actor: testUserId }
    )

    assert.equal(updated.name, '22K Traditional Bridal Heritage Gold Choker - Updated Edition')
    assert.equal(Number(updated.grossWeight), 25.0)
    assert.equal(Number(updated.netWeight), 23.5)
    assert.equal(Number(updated.fineWeight), 21.526)
    assert.equal(Number(updated.sellingPrice), 185000)
    assert.equal(updated.diamondClarity, 'VVS2')

    // Verify unedited fields remain preserved
    assert.equal(updated.sku, uniqueSku)
    assert.equal(updated.metalType, 'GOLD')
    assert.equal(updated.purity, '22K')
    assert.equal(updated.hsnCode, '7113')
    assert.equal(updated.certificateIssuer, 'GIA')
  })

  // ─── 3. Business Rule & Input Validation ──────────────────────────────────
  await t.test('3. Enforce validation for required fields, duplicate codes, weights, and taxes', async () => {
    // 3a. Reject duplicate SKU
    await assert.rejects(
      async () => {
        await productsService.createProduct(
          {
            sku: uniqueSku,
            name: 'Another Duplicate Product',
            categoryId,
            metalType: 'GOLD',
            purity: '22K',
            grossWeight: 10,
            netWeight: 10,
            sellingPrice: 50000,
            companyId,
          } as any,
          { userId: testUserId, actor: testUserId }
        )
      },
      (err: any) => err instanceof ConflictError && err.message.includes('already exists'),
      'Duplicate SKU must throw ConflictError'
    )

    // 3b. Reject netWeight > grossWeight
    const invalidWeightPayload = {
      body: {
        sku: `SKU-WEIGHT-ERR-${runId}`,
        name: 'Invalid Weight Item',
        categoryId,
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 5.0,
        netWeight: 10.0, // net > gross
        sellingPrice: 50000,
      },
    }
    const weightResult = createProductSchema.safeParse(invalidWeightPayload)
    assert.equal(weightResult.success, false, 'Validator must reject netWeight > grossWeight')

    // 3c. Reject negative gross weight
    const negativeWeightPayload = {
      body: {
        sku: `SKU-NEG-ERR-${runId}`,
        name: 'Negative Weight Item',
        categoryId,
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: -5.0,
        netWeight: 4.0,
        sellingPrice: 50000,
      },
    }
    const negResult = createProductSchema.safeParse(negativeWeightPayload)
    assert.equal(negResult.success, false, 'Validator must reject negative grossWeight')

    // 3d. Reject taxRate > 100
    const invalidTaxPayload = {
      body: {
        sku: `SKU-TAX-ERR-${runId}`,
        name: 'Invalid Tax Item',
        categoryId,
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 10.0,
        netWeight: 10.0,
        sellingPrice: 50000,
        taxRate: 150, // > 100
      },
    }
    const taxResult = createProductSchema.safeParse(invalidTaxPayload)
    assert.equal(taxResult.success, false, 'Validator must reject taxRate > 100')
  })

  // ─── 4. Verify Zero Side-Effects on Product Creation ──────────────────────
  await t.test('4. Confirm creating a product creates zero physical inventory, tags, ledgers, or invoices', async () => {
    const [invCount, tagCount, ledgerCount, invoiceCount] = await Promise.all([
      prisma.inventoryItem.count({ where: { productId: createdProductId } }),
      prisma.tag.count({ where: { inventoryItem: { productId: createdProductId } } }),
      prisma.inventoryLedger.count({ where: { inventoryItem: { productId: createdProductId } } }),
      prisma.salesInvoiceItem.count({ where: { productId: createdProductId } }),
    ])

    assert.equal(invCount, 0, 'No inventory items must be created automatically')
    assert.equal(tagCount, 0, 'No tags must be created automatically')
    assert.equal(ledgerCount, 0, 'No ledger movements must be created automatically')
    assert.equal(invoiceCount, 0, 'No sales invoices must be created automatically')

    // Verify linkage count via service
    const productWithCount = await productsService.getProductById(createdProductId, { companyId })
    assert.equal(productWithCount._count?.inventoryItems, 0, 'Inventory items count must be 0')
  })

  // ─── 5. Stock Receipt Integration With Created Product ────────────────────
  await t.test('5. Receive real stock referencing the newly created product and generate linked tag', async () => {
    const receiptResult = await inventoryService.receiveStock(
      {
        companyId,
        branchId,
        warehouseId,
        productId: createdProductId,
        name: '22K Bridal Choker Piece #1',
        grossWeight: 25.0,
        netWeight: 23.5,
        fineWeight: 21.526,
        quantity: 1,
        purity: '22K',
        costPrice: 125000,
        sellingPrice: 185000,
        movementType: 'RECEIPT',
        reason: 'New Stock Inward for Bridal Collection',
        generateTag: true,
        huid: uniqueHuid,
      },
      testUserId
    )

    assert.ok(receiptResult.item, 'Stock receipt must return created InventoryItem')
    assert.ok(receiptResult.tag, 'Stock receipt must return created Tag')
    assert.ok(receiptResult.ledger, 'Stock receipt must return created InventoryLedger')

    createdInventoryItemId = receiptResult.item.id
    createdTagId = receiptResult.tag!.id
    createdLedgerId = receiptResult.ledger.id

    assert.equal(receiptResult.item.productId, createdProductId, 'Inventory item must reference productId')
    assert.equal(receiptResult.tag!.inventoryItemId, createdInventoryItemId, 'Tag must link to inventoryItemId')
    assert.equal(receiptResult.tag!.huid, uniqueHuid, 'Tag must record assigned HUID')
  })

  // ─── 6. Physical Inventory and Tag Management Linkage Verification ───────
  await t.test('6. Verify physical inventory and Tag Management remain correctly linked to Product Master', async () => {
    // 6a. Product Master must now report _count.inventoryItems === 1
    const productWithStock = await productsService.getProductById(createdProductId, { companyId })
    assert.equal(productWithStock._count?.inventoryItems, 1, 'Product must report 1 active inventory item')

    // 6b. Tag Service resolveTag must resolve to this product
    const resolved = await tagsService.resolveTag(uniqueHuid, companyId, branchId)
    assert.ok(resolved, 'Tag must be resolvable by HUID')
    assert.equal(resolved.tag?.id, createdTagId)
    assert.equal(resolved.inventoryItem?.productId, createdProductId)
    assert.equal(resolved.inventoryItem?.product?.name, '22K Traditional Bridal Heritage Gold Choker - Updated Edition')

    // 6c. Printable tag specifications must include product details
    const printable = await tagsService.getPrintableTag(createdTagId, companyId)
    assert.ok(printable.tagNumber, 'Printable tag must have sequential tagNumber')
    assert.equal(printable.huid, uniqueHuid)
    assert.equal(printable.purity, '22K')
    assert.equal(printable.productName, '22K Traditional Bridal Heritage Gold Choker - Updated Edition')
  })

  // ─── 7. Product Listing, Search, Filters, Status Changes, and Tenant Scope ─
  await t.test('7. Verify search, filters, status toggle, and multi-tenant security isolation', async () => {
    // 7a. Search by SKU
    const searchSkuResult = await productsService.listProducts(
      { companyId },
      { search: uniqueSku }
    )
    assert.ok(searchSkuResult.items.some((p) => p.id === createdProductId), 'Must find product by SKU')

    // 7b. Filter by Metal Type
    const goldResult = await productsService.listProducts(
      { companyId },
      { metalType: 'GOLD' }
    )
    assert.ok(goldResult.items.some((p) => p.id === createdProductId), 'Must find product when filtering GOLD')

    const silverResult = await productsService.listProducts(
      { companyId },
      { metalType: 'SILVER' }
    )
    assert.ok(!silverResult.items.some((p) => p.id === createdProductId), 'Must not find product when filtering SILVER')

    // 7c. Filter by Purity
    const purityResult = await productsService.listProducts(
      { companyId },
      { purity: '22K' }
    )
    assert.ok(purityResult.items.some((p) => p.id === createdProductId), 'Must find product when filtering 22K')

    // 7d. Toggle Status: ACTIVE -> INACTIVE -> ACTIVE
    const inactResult = await productsService.toggleProductStatus(createdProductId, { companyId }, { userId: testUserId })
    assert.equal(inactResult.status, 'INACTIVE', 'Status must toggle to INACTIVE')

    const activeFilterResult = await productsService.listProducts(
      { companyId },
      { status: 'ACTIVE' }
    )
    assert.ok(!activeFilterResult.items.some((p) => p.id === createdProductId), 'Must not appear in ACTIVE filter')

    const reactivatedResult = await productsService.toggleProductStatus(createdProductId, { companyId }, { userId: testUserId })
    assert.equal(reactivatedResult.status, 'ACTIVE', 'Status must toggle back to ACTIVE')

    // 7e. Multi-tenant isolation: unauthorized company scope must return null/404
    await assert.rejects(
      async () => {
        await productsService.getProductById(createdProductId, { companyId: 'unauthorized-other-company-id' })
      },
      (err: any) => err instanceof NotFoundError,
      'Cross-tenant product lookup must be rejected with NotFoundError'
    )
  })

  // ─── 99. Safe Teardown ───────────────────────────────────────────────────
  await t.test('99. Teardown test artifacts cleanly without affecting existing business records', async () => {
    if (createdTagId) {
      await prisma.tag.deleteMany({ where: { id: createdTagId } })
    }
    if (createdLedgerId) {
      await prisma.inventoryLedger.deleteMany({ where: { id: createdLedgerId } })
    }
    if (createdInventoryItemId) {
      await prisma.inventoryItem.deleteMany({ where: { id: createdInventoryItemId } })
    }
    if (createdProductId) {
      await prisma.stockBalance.deleteMany({ where: { productId: createdProductId } })
      await prisma.product.deleteMany({ where: { id: createdProductId } })
    }
    if (testUserId) {
      await prisma.securityAuditEvent.deleteMany({ where: { userId: testUserId } })
      await prisma.user.deleteMany({ where: { id: testUserId } })
    }
  })
})
