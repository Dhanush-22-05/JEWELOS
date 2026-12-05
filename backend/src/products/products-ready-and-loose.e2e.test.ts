import path from 'node:path'
import dotenv from 'dotenv'
dotenv.config({ path: path.resolve(__dirname, '../../../backend/.env') })
dotenv.config({ path: path.resolve(process.cwd(), 'backend/.env') })
dotenv.config({ path: path.resolve(__dirname, '../../.env') })
import test from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma'
import { productsService } from './products.service'
import { ConflictError } from '../common/errors/app-error'

test('JewelOS — Ready-Made and Loose Product Master End-to-End Suite', async (t) => {
  let companyId = ''
  let branchId = ''
  let testUserId = ''

  const runId = Date.now().toString().slice(-6)
  const skuPrefix = `TEST-${runId}`

  let readyMadeGoldSku = `${skuPrefix}-RMG-01`
  let readyMadeDiamondSku = `${skuPrefix}-RMD-01`
  let looseGoldSku = `${skuPrefix}-LGD-01`
  let looseSilverSku = `${skuPrefix}-LSV-01`
  let loosePlatinumSku = `${skuPrefix}-LPL-01`
  let looseDiamondSku = `${skuPrefix}-LDIA-01`
  let looseGemstoneSku = `${skuPrefix}-LGEM-01`

  let readyMadeGoldId = ''
  let readyMadeDiamondId = ''
  let looseGoldId = ''
  let looseSilverId = ''
  let loosePlatinumId = ''
  let looseDiamondId = ''
  let looseGemstoneId = ''

  // ─── 0. Setup Context ────────────────────────────────────────────────────────
  await t.test('0. Setup isolated tenant & user context', async () => {
    let company = await prisma.company.findFirst()
    if (!company) {
      company = await prisma.company.create({
        data: { name: 'JewelOS Master Test Company' },
      })
    }
    companyId = company.id

    let branch = await prisma.branch.findFirst({ where: { companyId } })
    if (!branch) {
      branch = await prisma.branch.create({
        data: {
          name: 'Main Showroom',
          code: `BR-${runId}`,
          companyId,
        },
      })
    }
    branchId = branch.id

    const caller = await prisma.user.create({
      data: {
        name: 'Master Form Tester',
        email: `tester-${runId}@jewelos.test`,
        role: 'ADMIN',
      },
    })
    testUserId = caller.id
  })

  // ─── 1. Create Ready-Made Gold Product Master ─────────────────────────────
  await t.test('1. Create a Ready-Made Gold Product Master', async () => {
    const product = await productsService.createProduct(
      {
        sku: readyMadeGoldSku,
        name: '22K Traditional Peacock Gold Bangle',
        productType: 'JEWELLERY',
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 18.5,
        netWeight: 18.5,
        stoneWeight: 0,
        fineWeight: 16.946,
        makingCharge: 420,
        makingChargeType: 'PER_GRAM',
        wastagePercent: 2.0,
        taxRate: 3.0,
        hsnCode: '7113',
        costPrice: 125000,
        sellingPrice: 156000,
        status: 'ACTIVE',
        unit: 'PIECE',
        companyId,
        branchId,
        metadata: {
          articleType: 'Bangles',
          metalColor: 'Yellow',
        },
      },
      { userId: testUserId }
    )

    assert.ok(product.id, 'Product ID should be generated')
    assert.strictEqual(product.sku, readyMadeGoldSku)
    assert.strictEqual(product.productType, 'JEWELLERY')
    assert.strictEqual(product.metalType, 'GOLD')
    assert.strictEqual(product.purity, '22K')
    assert.strictEqual(Number(product.grossWeight), 18.5)
    readyMadeGoldId = product.id

    // Check physical inventory items: MUST be 0
    const invCount = await prisma.inventoryItem.count({ where: { productId: product.id } })
    assert.strictEqual(invCount, 0, 'Creating Product Master must NOT create inventory items')
  })

  // ─── 2. Create Ready-Made Diamond Jewellery Product Master ────────────────
  await t.test('2. Create a Ready-Made Diamond Jewellery Product Master', async () => {
    const product = await productsService.createProduct(
      {
        sku: readyMadeDiamondSku,
        name: '18K White Gold Solitaire Diamond Ring',
        productType: 'JEWELLERY',
        metalType: 'GOLD',
        purity: '18K',
        grossWeight: 5.8,
        netWeight: 5.6,
        stoneWeight: 0.2, // 1.00 ct = 0.20g
        fineWeight: 4.2,
        makingCharge: 2500,
        makingChargeType: 'FIXED',
        wastagePercent: 1.5,
        taxRate: 3.0,
        hsnCode: '7113',
        costPrice: 95000,
        sellingPrice: 128000,
        status: 'ACTIVE',
        unit: 'PIECE',
        diamondCarat: 1.0,
        diamondCut: 'EXCELLENT',
        diamondColor: 'F',
        diamondClarity: 'VVS1',
        diamondShape: 'ROUND',
        gemstoneType: 'Natural Diamond',
        certificateIssuer: 'GIA',
        companyId,
        branchId,
        metadata: {
          articleType: 'Ring',
          metalColor: 'White',
          stones: [
            {
              id: 'st-1',
              stoneType: 'Natural Diamond',
              isLabGrown: false,
              shape: 'Round',
              cut: 'Ideal / Excellent',
              color: 'F',
              clarity: 'VVS1',
              stoneCount: 1,
              totalCarats: 1.0,
              certificateRequirement: 'GIA',
            },
          ],
        },
      },
      { userId: testUserId }
    )

    assert.ok(product.id)
    assert.strictEqual(product.sku, readyMadeDiamondSku)
    assert.strictEqual(product.productType, 'JEWELLERY')
    assert.strictEqual(product.diamondClarity, 'VVS1')
    assert.strictEqual(Number(product.diamondCarat), 1.0)
    readyMadeDiamondId = product.id

    const invCount = await prisma.inventoryItem.count({ where: { productId: product.id } })
    assert.strictEqual(invCount, 0, 'No inventory item created for diamond jewellery master')
  })

  // ─── 3. Create Loose Gold Product Master ──────────────────────────────────
  await t.test('3. Create a Loose Gold Product Master', async () => {
    const product = await productsService.createProduct(
      {
        sku: looseGoldSku,
        name: '24K 999 Fine Gold Bullion Bar 100g',
        productType: 'GOLD_BULLION',
        metalType: 'GOLD',
        purity: '24K (999 Fine)',
        grossWeight: 0,
        netWeight: 0,
        costPrice: 7400,
        sellingPrice: 7650,
        hsnCode: '7108',
        unit: 'Gram (g)',
        companyId,
        branchId,
        metadata: {
          materialType: 'GOLD',
          metalColor: 'Yellow',
          standardPurchaseUnit: 'Gram (g)',
          standardSellingUnit: 'Gram (g)',
          isBullion: true,
        },
      },
      { userId: testUserId }
    )

    assert.ok(product.id)
    assert.strictEqual(product.sku, looseGoldSku)
    assert.strictEqual(product.productType, 'GOLD_BULLION')
    assert.strictEqual(product.hsnCode, '7108')
    looseGoldId = product.id

    const invCount = await prisma.inventoryItem.count({ where: { productId: product.id } })
    assert.strictEqual(invCount, 0)
  })

  // ─── 4. Create Loose Silver Product Master ────────────────────────────────
  await t.test('4. Create a Loose Silver Product Master', async () => {
    const product = await productsService.createProduct(
      {
        sku: looseSilverSku,
        name: '999 Fine Silver Bullion Bar 1kg',
        productType: 'SILVER_BULLION',
        metalType: 'SILVER',
        purity: '999 Fine Silver',
        grossWeight: 0,
        netWeight: 0,
        costPrice: 92000,
        sellingPrice: 96000,
        hsnCode: '7106',
        unit: 'Kilogram (kg)',
        companyId,
        branchId,
        metadata: {
          materialType: 'SILVER',
          standardPurchaseUnit: 'Kilogram (kg)',
          standardSellingUnit: 'Kilogram (kg)',
          isBullion: true,
        },
      },
      { userId: testUserId }
    )

    assert.ok(product.id)
    assert.strictEqual(product.sku, looseSilverSku)
    assert.strictEqual(product.productType, 'SILVER_BULLION')
    assert.strictEqual(product.hsnCode, '7106')
    looseSilverId = product.id

    const invCount = await prisma.inventoryItem.count({ where: { productId: product.id } })
    assert.strictEqual(invCount, 0)
  })

  // ─── 5. Create Loose Platinum Product Master ──────────────────────────────
  await t.test('5. Create a Loose Platinum Product Master', async () => {
    const product = await productsService.createProduct(
      {
        sku: loosePlatinumSku,
        name: '950 Pure Platinum Casting Ingot 50g',
        productType: 'PLATINUM_BULLION',
        metalType: 'PLATINUM',
        purity: '950 Platinum',
        grossWeight: 0,
        netWeight: 0,
        costPrice: 3800,
        sellingPrice: 4200,
        hsnCode: '7110',
        unit: 'Gram (g)',
        companyId,
        branchId,
        metadata: {
          materialType: 'PLATINUM',
          standardPurchaseUnit: 'Gram (g)',
          standardSellingUnit: 'Gram (g)',
          isBullion: true,
        },
      },
      { userId: testUserId }
    )

    assert.ok(product.id)
    assert.strictEqual(product.sku, loosePlatinumSku)
    assert.strictEqual(product.productType, 'PLATINUM_BULLION')
    assert.strictEqual(product.hsnCode, '7110')
    loosePlatinumId = product.id

    const invCount = await prisma.inventoryItem.count({ where: { productId: product.id } })
    assert.strictEqual(invCount, 0)
  })

  // ─── 6. Create Loose Diamond Product Master ───────────────────────────────
  await t.test('6. Create a Loose Diamond Product Master', async () => {
    const product = await productsService.createProduct(
      {
        sku: looseDiamondSku,
        name: 'Round Brilliant Natural Loose Diamond 1.50ct GIA VVS1 F',
        productType: 'DIAMOND',
        metalType: 'DIAMOND',
        purity: 'VVS1',
        grossWeight: 0.3, // 1.5 ct * 0.2 = 0.3g
        netWeight: 0.3,
        stoneWeight: 0.3,
        diamondCarat: 1.5,
        diamondCut: 'EXCELLENT',
        diamondColor: 'F',
        diamondClarity: 'VVS1',
        diamondShape: 'ROUND',
        gemstoneType: 'Natural Diamond',
        certificateIssuer: 'GIA',
        costPrice: 280000,
        sellingPrice: 350000,
        hsnCode: '7102',
        unit: 'Carat (ct)',
        companyId,
        branchId,
        metadata: {
          materialType: 'LOOSE_DIAMOND',
          diamondType: 'NATURAL',
          certificateType: 'Full Diamond Grading Report',
          standardUnit: 'Carat (1 ct = 0.20g)',
        },
      },
      { userId: testUserId }
    )

    assert.ok(product.id)
    assert.strictEqual(product.sku, looseDiamondSku)
    assert.strictEqual(product.productType, 'DIAMOND')
    assert.strictEqual(Number(product.diamondCarat), 1.5)
    assert.strictEqual(product.certificateIssuer, 'GIA')
    looseDiamondId = product.id

    const invCount = await prisma.inventoryItem.count({ where: { productId: product.id } })
    assert.strictEqual(invCount, 0)
  })

  // ─── 7. Create Loose Gemstone Product Master ──────────────────────────────
  await t.test('7. Create a Loose Gemstone Product Master', async () => {
    const product = await productsService.createProduct(
      {
        sku: looseGemstoneSku,
        name: 'Oval Cut Natural Ceylon Royal Blue Sapphire 3.20ct AAA',
        productType: 'GEMSTONE',
        metalType: 'GEMSTONE',
        purity: 'AAA',
        grossWeight: 0,
        netWeight: 0,
        gemstoneType: 'Blue Sapphire',
        costPrice: 65000,
        sellingPrice: 95000,
        hsnCode: '7103',
        unit: 'Carat (ct)',
        companyId,
        branchId,
        metadata: {
          materialType: 'LOOSE_GEMSTONE',
          gemstoneName: 'Blue Sapphire',
          gemstoneCategoryType: 'Precious',
          gemstoneTreatment: 'Natural (Unheated)',
          shape: 'Oval',
          color: 'Royal Blue',
          quality: 'AAA (Top Gem Grade)',
          unitTracking: 'CARAT',
        },
      },
      { userId: testUserId }
    )

    assert.ok(product.id)
    assert.strictEqual(product.sku, looseGemstoneSku)
    assert.strictEqual(product.productType, 'GEMSTONE')
    assert.strictEqual(product.gemstoneType, 'Blue Sapphire')
    looseGemstoneId = product.id

    const invCount = await prisma.inventoryItem.count({ where: { productId: product.id } })
    assert.strictEqual(invCount, 0)
  })

  // ─── 8. Verify conditional fields for each product type ───────────────────
  await t.test('8. Verify conditional fields for each product type', async () => {
    const goldProd = await prisma.product.findUnique({ where: { id: looseGoldId } })
    assert.strictEqual(goldProd?.metalType, 'GOLD')
    assert.strictEqual(goldProd?.hsnCode, '7108')

    const diaProd = await prisma.product.findUnique({ where: { id: looseDiamondId } })
    assert.strictEqual(diaProd?.diamondClarity, 'VVS1')
    assert.strictEqual(diaProd?.diamondColor, 'F')
    assert.strictEqual(diaProd?.diamondCut, 'EXCELLENT')
    assert.strictEqual(diaProd?.certificateIssuer, 'GIA')
    assert.strictEqual(diaProd?.hsnCode, '7102')

    const gemProd = await prisma.product.findUnique({ where: { id: looseGemstoneId } })
    assert.strictEqual(gemProd?.gemstoneType, 'Blue Sapphire')
    assert.strictEqual(gemProd?.hsnCode, '7103')
  })

  // ─── 9. Verify SKU generation and duplicate prevention ────────────────────
  await t.test('9. Verify SKU generation and duplicate prevention', async () => {
    await assert.rejects(
      async () => {
        await productsService.createProduct({
          sku: readyMadeGoldSku, // Exact duplicate!
          name: 'Duplicate Gold SKU Product',
          productType: 'JEWELLERY',
          companyId,
        })
      },
      (err: unknown) => {
        return err instanceof ConflictError && err.message.includes(readyMadeGoldSku)
      },
      'Duplicate SKU must be rejected with ConflictError'
    )
  })

  // ─── 10. Verify Ready-Made catalogue filtering ────────────────────────────
  await t.test('10. Verify Ready-Made catalogue filtering (masterType=PRODUCT)', async () => {
    const result = await productsService.listProducts(
      { companyId },
      { masterType: 'PRODUCT', limit: 200 }
    )

    const skus = result.items.map((i) => i.sku)
    // Finished jewellery must be present
    assert.ok(skus.includes(readyMadeGoldSku), 'Ready-Made Gold must be in masterType=PRODUCT')
    assert.ok(skus.includes(readyMadeDiamondSku), 'Ready-Made Diamond must be in masterType=PRODUCT')

    // None of the loose materials should be present in finished jewellery catalogue
    assert.ok(!skus.includes(looseGoldSku), 'Loose Gold Bullion must NOT appear in masterType=PRODUCT')
    assert.ok(!skus.includes(looseSilverSku), 'Loose Silver Bullion must NOT appear in masterType=PRODUCT')
    assert.ok(!skus.includes(loosePlatinumSku), 'Loose Platinum Bullion must NOT appear in masterType=PRODUCT')
    assert.ok(!skus.includes(looseDiamondSku), 'Loose Diamond must NOT appear in masterType=PRODUCT')
    assert.ok(!skus.includes(looseGemstoneSku), 'Loose Gemstone must NOT appear in masterType=PRODUCT')
  })

  // ─── 11. Verify Loose catalogue filtering ─────────────────────────────────
  await t.test('11. Verify Loose catalogue filtering (masterType=MATERIAL)', async () => {
    const result = await productsService.listProducts(
      { companyId },
      { masterType: 'MATERIAL', limit: 200 }
    )

    const skus = result.items.map((i) => i.sku)
    // All loose products must be present
    assert.ok(skus.includes(looseGoldSku), 'Loose Gold Bullion must be in masterType=MATERIAL')
    assert.ok(skus.includes(looseSilverSku), 'Loose Silver Bullion must be in masterType=MATERIAL')
    assert.ok(skus.includes(loosePlatinumSku), 'Loose Platinum Bullion must be in masterType=MATERIAL')
    assert.ok(skus.includes(looseDiamondSku), 'Loose Diamond must be in masterType=MATERIAL')
    assert.ok(skus.includes(looseGemstoneSku), 'Loose Gemstone must be in masterType=MATERIAL')

    // Finished jewellery must NOT appear in Loose catalogue
    assert.ok(!skus.includes(readyMadeGoldSku), 'Finished Gold Jewellery must NOT appear in masterType=MATERIAL')
    assert.ok(!skus.includes(readyMadeDiamondSku), 'Finished Diamond Jewellery must NOT appear in masterType=MATERIAL')
  })

  // ─── 12. Verify Ready-Made Stock Entry integration ────────────────────────
  await t.test('12. Verify Ready-Made Stock Entry loads only Ready-Made designs', async () => {
    const readyMadeCatalog = await productsService.listProducts(
      { companyId },
      { masterType: 'PRODUCT', limit: 500 }
    )

    for (const prod of readyMadeCatalog.items) {
      assert.ok(
        !['GOLD_BULLION', 'SILVER_BULLION', 'PLATINUM_BULLION', 'DIAMOND', 'GEMSTONE', 'RAW_MATERIAL', 'CONSUMABLE'].includes(
          prod.productType || ''
        ),
        `Product ${prod.sku} of type ${prod.productType} should not be in Ready-Made catalog`
      )
    }
  })

  // ─── 13. Verify Loose Stock Entry integration ─────────────────────────────
  await t.test('13. Verify Loose Stock Entry loads only applicable Loose materials', async () => {
    const looseCatalog = await productsService.listProducts(
      { companyId },
      { masterType: 'MATERIAL', limit: 500 }
    )

    for (const prod of looseCatalog.items) {
      assert.ok(
        ['GOLD_BULLION', 'SILVER_BULLION', 'PLATINUM_BULLION', 'DIAMOND', 'GEMSTONE', 'RAW_MATERIAL', 'CONSUMABLE'].includes(
          prod.productType || ''
        ),
        `Product ${prod.sku} of type ${prod.productType} should be in Loose catalog`
      )
    }
  })

  // ─── 14. Verify Product Master creation does not increase physical inventory
  await t.test('14. Verify Product Master creation does not increase physical inventory', async () => {
    const testIds = [
      readyMadeGoldId,
      readyMadeDiamondId,
      looseGoldId,
      looseSilverId,
      loosePlatinumId,
      looseDiamondId,
      looseGemstoneId,
    ]

    const totalInventoryItems = await prisma.inventoryItem.count({
      where: { productId: { in: testIds } },
    })
    assert.strictEqual(totalInventoryItems, 0, 'Total physical inventory items must be 0')

    const totalLedgerEntries = await prisma.inventoryLedger.count({
      where: { productId: { in: testIds } },
    })
    assert.strictEqual(totalLedgerEntries, 0, 'Total inventory ledger entries must be 0')
  })

  // ─── 15. Verify existing products remain accessible ───────────────────────
  await t.test('15. Verify existing products remain accessible and unaltered', async () => {
    const allProducts = await prisma.product.findMany({ select: { id: true, sku: true, name: true } })
    assert.ok(allProducts.length >= 7, 'All created and existing products must be accessible in PostgreSQL')
  })

  // ─── Teardown ─────────────────────────────────────────────────────────────
  await t.test('99. Teardown test products and user', async () => {
    const testIds = [
      readyMadeGoldId,
      readyMadeDiamondId,
      looseGoldId,
      looseSilverId,
      loosePlatinumId,
      looseDiamondId,
      looseGemstoneId,
    ].filter(Boolean)

    if (testIds.length > 0) {
      await prisma.securityAuditEvent.deleteMany({
        where: { targetType: 'PRODUCT', targetId: { in: testIds } },
      })
      await prisma.product.deleteMany({
        where: { id: { in: testIds } },
      })
    }

    if (testUserId) {
      await prisma.user.delete({ where: { id: testUserId } }).catch(() => null)
    }
  })
})
