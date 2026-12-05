import path from 'node:path'
import dotenv from 'dotenv'
dotenv.config({ path: path.resolve(__dirname, '../../.env') })
dotenv.config({ path: path.resolve(process.cwd(), 'backend/.env') })
import test from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma'
import { productsService } from './products.service'
import { createProductSchema, updateProductSchema, listProductsQuerySchema } from './products.validator'
import { ConflictError } from '../common/errors/app-error'

test('JewelOS — Product Master Backend Unit & Integration Suite', async (t) => {
  let testCompanyId = ''
  let testBranchId = ''
  let testCallerId = ''
  let createdProductId = ''
  const uniqueSku = `TEST-PROD-${Date.now().toString().slice(-6)}`

  // 0. Setup
  await t.test('0. Setup test environment with company and caller user', async () => {
    let company = await prisma.company.findFirst()
    if (!company) {
      company = await prisma.company.create({
        data: { name: 'JewelOS Product Test Co' },
      })
    }
    testCompanyId = company.id

    let branch = await prisma.branch.findFirst({ where: { companyId: testCompanyId } })
    if (!branch) {
      branch = await prisma.branch.create({
        data: {
          name: 'Main Showroom',
          code: `B-${Date.now().toString().slice(-4)}`,
          companyId: testCompanyId,
        },
      })
    }
    testBranchId = branch.id

    const caller = await prisma.user.create({
      data: {
        name: 'Product Manager Test',
        email: `prod-manager-${Date.now()}@example.com`,
        role: 'ADMIN',
      },
    })
    testCallerId = caller.id
  })

  // 1. Categories listing & auto-seeding
  await t.test('1. Categories auto-seeding & retrieval', async () => {
    const categories = await productsService.listCategories({
      OR: [{ companyId: testCompanyId }, { companyId: null }],
    })
    assert.ok(categories.length > 0, 'Categories should be populated with defaults')
    const ringCat = categories.find((c) => c.name.toLowerCase().includes('ring'))
    assert.ok(ringCat, 'Rings category should exist in defaults')
  })

  // 2. Validation: net weight cannot exceed gross weight
  await t.test('2. Validator rejects netWeight > grossWeight', () => {
    const invalidPayload = {
      body: {
        sku: 'INV-WEIGHT-01',
        name: 'Invalid Weight Ring',
        grossWeight: 5.0,
        netWeight: 8.5, // Invalid!
        metalType: 'GOLD',
        purity: '22K',
      },
    }

    const result = createProductSchema.safeParse(invalidPayload)
    assert.strictEqual(result.success, false, 'Validation should fail when netWeight > grossWeight')
    if (!result.success) {
      const err = result.error.issues.find((e) => e.path.includes('netWeight'))
      assert.ok(err, 'Error must indicate net weight issue')
    }
  })

  // 2b. Validation: list query allows limit up to 1000 for catalog browsing
  await t.test('2b. Validator accepts limit up to 1000 for catalog dropdown', () => {
    const valid500 = listProductsQuerySchema.safeParse({
      query: { page: 1, limit: '500' },
    })
    assert.strictEqual(valid500.success, true, 'limit=500 must be valid')
    if (valid500.success) {
      assert.strictEqual(valid500.data.query.limit, 500)
    }

    const valid1000 = listProductsQuerySchema.safeParse({
      query: { page: 1, limit: 1000 },
    })
    assert.strictEqual(valid1000.success, true, 'limit=1000 must be valid')

    const invalid1001 = listProductsQuerySchema.safeParse({
      query: { page: 1, limit: 1001 },
    })
    assert.strictEqual(invalid1001.success, false, 'limit > 1000 must fail validation')
  })

  // 3. Product creation with complete jewellery specs
  await t.test('3. Create product with jewellery, diamond and gemstone specs', async () => {
    const categories = await productsService.listCategories({})
    const categoryId = categories[0]?.id

    const product = await productsService.createProduct(
      {
        sku: uniqueSku,
        name: 'Solitaire Gold & Diamond Ring',
        description: 'Exquisite 22K yellow gold ring with round cut natural diamond',
        productType: 'JEWELLERY',
        categoryId,
        collection: 'Heritage Royal',
        brand: 'JewelOS Signature',
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 6.5,
        netWeight: 6.2,
        stoneWeight: 0.3,
        fineWeight: 5.6792,
        makingCharge: 450,
        makingChargeType: 'PER_GRAM',
        labourCharge: 200,
        wastagePercent: 2.5,
        taxRate: 3.0,
        hsnCode: '7113',
        costPrice: 42000,
        sellingPrice: 51500,
        status: 'ACTIVE',
        unit: 'PIECE',
        diamondClarity: 'VVS1',
        diamondColor: 'G',
        diamondCut: 'EXCELLENT',
        diamondShape: 'ROUND',
        diamondCarat: 0.5,
        gemstoneType: 'DIAMOND',
        certificateNumber: 'GIA-2026-98124',
        certificateIssuer: 'GIA',
        companyId: testCompanyId,
        branchId: testBranchId,
      },
      {
        userId: testCallerId,
        actor: testCallerId,
        clientIp: '127.0.0.1',
      }
    )

    assert.ok(product.id, 'Product should have generated ID')
    assert.strictEqual(product.sku, uniqueSku)
    assert.strictEqual(product.name, 'Solitaire Gold & Diamond Ring')
    assert.strictEqual(product.metalType, 'GOLD')
    assert.strictEqual(product.purity, '22K')
    assert.strictEqual(product.diamondClarity, 'VVS1')
    assert.strictEqual(product.diamondCut, 'EXCELLENT')
    assert.strictEqual(product.certificateIssuer, 'GIA')
    assert.strictEqual(product.status, 'ACTIVE')
    createdProductId = product.id

    // Check security audit event was logged
    const auditLog = await prisma.securityAuditEvent.findFirst({
      where: {
        targetType: 'PRODUCT',
        targetId: product.id,
        action: 'PRODUCT_CREATED',
      },
    })
    assert.ok(auditLog, 'SecurityAuditEvent for PRODUCT_CREATED must exist')
  })

  // 4. Duplicate SKU rejection
  await t.test('4. Reject duplicate SKU with ConflictError', async () => {
    await assert.rejects(
      async () => {
        await productsService.createProduct({
          sku: uniqueSku, // Duplicate!
          name: 'Another Ring With Same SKU',
          grossWeight: 4.0,
          netWeight: 4.0,
          metalType: 'GOLD',
          purity: '18K',
          companyId: testCompanyId,
        })
      },
      (err: unknown) => {
        return err instanceof ConflictError && err.message.includes(uniqueSku)
      },
      'Should throw ConflictError on duplicate SKU'
    )
  })

  // 5. Product listing with multi-attribute filtering & sorting
  await t.test('5. List products with search, metalType, and sorting', async () => {
    // Search by SKU
    const skuSearch = await productsService.listProducts(
      { companyId: testCompanyId },
      { search: uniqueSku }
    )
    assert.strictEqual(skuSearch.meta.total, 1, 'Should find 1 product by SKU search')
    assert.strictEqual(skuSearch.items[0]?.sku, uniqueSku)

    // Filter by metalType and status
    const filtered = await productsService.listProducts(
      { companyId: testCompanyId },
      { metalType: 'GOLD', status: 'ACTIVE', sortBy: 'sellingPrice', sortOrder: 'desc' }
    )
    assert.ok(filtered.items.length >= 1, 'Should find products matching GOLD metalType')
  })

  // 6. Product update
  await t.test('6. Update product specifications and preserve integrity', async () => {
    const updated = await productsService.updateProduct(
      createdProductId,
      {
        sellingPrice: 53999,
        description: 'Updated description with premium certificate details',
        diamondClarity: 'IF',
      },
      { companyId: testCompanyId },
      { userId: testCallerId }
    )

    assert.strictEqual(Number(updated.sellingPrice), 53999)
    assert.strictEqual(updated.diamondClarity, 'IF')
    assert.strictEqual(updated.sku, uniqueSku, 'SKU must remain intact')
  })

  // 7. Toggle product status
  await t.test('7. Toggle product status (ACTIVE -> INACTIVE -> ACTIVE)', async () => {
    const deactivated = await productsService.toggleProductStatus(
      createdProductId,
      { companyId: testCompanyId },
      { userId: testCallerId }
    )
    assert.strictEqual(deactivated.status, 'INACTIVE', 'Status should toggle to INACTIVE')

    const reactivated = await productsService.toggleProductStatus(
      createdProductId,
      { companyId: testCompanyId },
      { userId: testCallerId }
    )
    assert.strictEqual(reactivated.status, 'ACTIVE', 'Status should toggle back to ACTIVE')
  })

  // Teardown
  await t.test('99. Teardown test artifacts', async () => {
    if (createdProductId) {
      await prisma.securityAuditEvent.deleteMany({
        where: { targetType: 'PRODUCT', targetId: createdProductId },
      })
      await prisma.product.delete({ where: { id: createdProductId } }).catch(() => null)
    }
    if (testCallerId) {
      await prisma.user.delete({ where: { id: testCallerId } }).catch(() => null)
    }
  })
})
