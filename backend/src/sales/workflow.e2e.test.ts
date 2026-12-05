import test from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma'
import { productsService } from '../products/products.service'
import { InventoryService } from '../inventory/inventory.service'
import { TagsService } from '../tags/tags.service'
import { salesService } from './sales.service'
import { BadRequestError, ConflictError, NotFoundError } from '../common/errors/app-error'

test('JewelOS — Complete System-Wide Workflow Acceptance Audit (Scenarios 1 through 12)', async (t) => {
  try {
    await prisma.$queryRaw`SELECT 1`
  } catch (err: any) {
    t.skip(`Skipping live database test: PostgreSQL server is not reachable at 127.0.0.1:5432 (${err.message})`)
    return
  }

  let companyId = ''
  let branchId = ''
  let branch2Id = ''
  let warehouseId = ''
  let warehouse2Id = ''
  let categoryId = ''
  let testUserId = ''
  let testCustomerId = ''

  let productId = ''
  let ring1InvId = ''
  let ring2InvId = ''
  let ring3InvId = ''
  let ring4InvId = ''

  let ring1TagId = ''
  let ring2TagId = ''
  let ring3TagId = ''
  let ring4TagId = ''

  let ring1TagNumber = ''
  let ring2TagNumber = ''
  let ring3TagNumber = ''
  let ring4TagNumber = ''

  let receipt1Barcode = ''
  let invoice1Id = ''
  let invoice2Id = ''

  const inventoryService = new InventoryService()
  const tagsService = new TagsService()

  const runId = Date.now().toString().slice(-6)
  const productSku = `RING-22K-${runId}`
  const ring1Huid = `H${runId.slice(-3)}1A`
  const ring2Huid = `H${runId.slice(-3)}2B`
  const ring3Huid = `H${runId.slice(-3)}3C`
  const ring4Huid = `H${runId.slice(-3)}4D`

  const createdArtifacts: {
    productIds: string[]
    inventoryItemIds: string[]
    tagIds: string[]
    invoiceIds: string[]
    returnIds: string[]
    transferIds: string[]
    adjustmentIds: string[]
    branchIds: string[]
    warehouseIds: string[]
  } = {
    productIds: [],
    inventoryItemIds: [],
    tagIds: [],
    invoiceIds: [],
    returnIds: [],
    transferIds: [],
    adjustmentIds: [],
    branchIds: [],
    warehouseIds: [],
  }

  // ─── 0. Setup Environment ──────────────────────────────────────────────────
  await t.test('0. Connect to real PostgreSQL and initialize isolated tenant context', async () => {
    let company = await prisma.company.findFirst()
    if (!company) {
      company = await prisma.company.create({
        data: { name: 'JewelOS Master Test Company' },
      })
    }
    companyId = company.id

    let branch1 = await prisma.branch.findFirst({ where: { companyId } })
    if (!branch1) {
      branch1 = await prisma.branch.create({
        data: {
          name: `Main Showroom ${runId}`,
          companyId,
        },
      })
    }
    branchId = branch1.id

    // Create a secondary branch for inter-branch transfer testing
    const branch2 = await prisma.branch.create({
      data: {
        name: `Secondary Branch ${runId}`,
        companyId,
      },
    })
    branch2Id = branch2.id
    createdArtifacts.branchIds.push(branch2Id)

    let warehouse1 = await prisma.warehouse.findFirst({ where: { companyId, branchId } })
    if (!warehouse1) {
      warehouse1 = await prisma.warehouse.create({
        data: {
          name: `Main Vault ${runId}`,
          companyId,
          branchId,
        },
      })
    }
    warehouseId = warehouse1.id

    // Create a secondary warehouse for the secondary branch
    const warehouse2 = await prisma.warehouse.create({
      data: {
        name: `Secondary Vault ${runId}`,
        companyId,
        branchId: branch2Id,
      },
    })
    warehouse2Id = warehouse2.id
    createdArtifacts.warehouseIds.push(warehouse2Id)

    let category = await prisma.productCategory.findFirst({ where: { companyId } })
    if (!category) {
      category = await prisma.productCategory.create({
        data: {
          name: 'Rings',
          companyId,
        },
      })
    }
    categoryId = category.id

    let user = await prisma.user.findFirst()
    if (!user) {
      user = await prisma.user.create({
        data: {
          email: `auditor-${runId}@jewelos.test`,
          name: 'E2E Workflow Auditor',
          role: 'ADMIN',
        },
      })
    }
    testUserId = user.id

    let customer = await prisma.customer.findFirst({ where: { companyId } })
    if (!customer) {
      customer = await prisma.customer.create({
        data: {
          companyId,
          firstName: 'Rahul',
          lastName: 'Sharma',
          mobile: `98${runId.padEnd(8, '0').slice(0, 8)}`,
          status: 'ACTIVE',
        },
      })
    }
    testCustomerId = customer.id

    assert.ok(companyId, 'companyId must be initialized')
    assert.ok(branchId, 'branchId must be initialized')
    assert.ok(branch2Id, 'branch2Id must be initialized')
    assert.ok(warehouseId, 'warehouseId must be initialized')
    assert.ok(warehouse2Id, 'warehouse2Id must be initialized')
  })

  // ─── Scenario 1: Product Master Only Definition ─────────────────────────────
  await t.test('Scenario 1: Creating a Product Master creates only the product definition, not physical stock, tags, or stock ledger entries', async () => {
    const product = await productsService.createProduct(
      {
        companyId,
        name: `Men's 22K Classic Gold Ring ${runId}`,
        sku: productSku,
        productType: 'JEWELLERY',
        metalType: 'GOLD',
        purity: '22K',
        categoryId,
        description: 'Solid 22K Gold Handcrafted Ring',
        status: 'ACTIVE',
        grossWeight: 5.5,
        netWeight: 5.5,
        fineWeight: 5.038,
        makingChargeType: 'PER_GRAM',
        makingCharge: 450,
        taxRate: 3.0,
      },
      { userId: testUserId, actor: 'Auditor' }
    )

    productId = product.id
    createdArtifacts.productIds.push(productId)
    assert.ok(productId, 'Product must be created with valid ID')

    const initialItems = await prisma.inventoryItem.count({ where: { productId } })
    const initialTags = await prisma.tag.count({ where: { inventoryItem: { productId } } })
    const initialLedgers = await prisma.inventoryLedger.count({ where: { productId } })
    const initialInvoices = await prisma.salesInvoiceItem.count({ where: { productId } })

    assert.strictEqual(initialItems, 0, 'Zero physical inventory items must exist upon product creation')
    assert.strictEqual(initialTags, 0, 'Zero tags must exist upon product creation')
    assert.strictEqual(initialLedgers, 0, 'Zero inventory ledger movements must exist upon product creation')
    assert.strictEqual(initialInvoices, 0, 'Zero invoices must exist upon product creation')
  })

  // ─── Scenario 2: Product Appears in Stock Entry ─────────────────────────────
  await t.test('Scenario 2: The newly created product appears in Stock Entry through the real backend and PostgreSQL database', async () => {
    const fetched = await productsService.getProductById(productId, { companyId })
    assert.ok(fetched, 'Product must be queryable by ID')
    assert.strictEqual(fetched.sku, productSku)
    assert.strictEqual(fetched.status, 'ACTIVE')
    assert.strictEqual(fetched.metalType, 'GOLD')
    assert.strictEqual(fetched.purity, '22K')

    const catalogList = await prisma.product.findMany({
      where: { companyId, status: 'ACTIVE', id: productId },
    })
    assert.strictEqual(catalogList.length, 1, 'Product must be visible in active stock entry dropdown selection')

    // Verify requirement 4: Stock entry rejects missing catalogue selection when mandatory
    await assert.rejects(
      async () => {
        await inventoryService.receiveStock(
          {
            companyId,
            branchId,
            warehouseId,
            requireCatalogueLinkage: true,
            itemType: 'JEWELLERY',
            name: 'Piece without catalogue link',
            quantity: 1,
            grossWeight: 5.0,
            netWeight: 5.0,
          },
          testUserId
        )
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /Product Catalogue/)
        return true
      }
    )

    // Verify requirement 4: Stock entry rejects invalid product ID
    await assert.rejects(
      async () => {
        await inventoryService.receiveStock(
          {
            companyId,
            branchId,
            warehouseId,
            productId: 'non-existent-product-id-999',
            itemType: 'JEWELLERY',
            name: 'Piece with invalid product',
            quantity: 1,
            grossWeight: 5.0,
            netWeight: 5.0,
          },
          testUserId
        )
      },
      (err: any) => {
        assert.ok(err instanceof NotFoundError)
        return true
      }
    )

    // Verify requirement 4: Stock entry rejects inactive product
    const inactiveProduct = await prisma.product.create({
      data: {
        companyId,
        name: `Inactive Ring ${runId}`,
        sku: `INACTIVE-${runId}`,
        status: 'INACTIVE',
      },
    })
    createdArtifacts.productIds.push(inactiveProduct.id)

    await assert.rejects(
      async () => {
        await inventoryService.receiveStock(
          {
            companyId,
            branchId,
            warehouseId,
            productId: inactiveProduct.id,
            itemType: 'JEWELLERY',
            name: 'Piece with inactive product',
            quantity: 1,
            grossWeight: 5.0,
            netWeight: 5.0,
          },
          testUserId
        )
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        assert.match(err.message, /cannot receive stock/)
        return true
      }
    )
  })

  // ─── Scenario 3: Posting Stock Receipt Creates Correct Records ──────────────
  await t.test('Scenario 3: Posting a stock receipt creates the correct physical inventory records, weights, item codes, and stock ledger entries', async () => {
    receipt1Barcode = `BC1-${runId}`

    const receipt1 = await inventoryService.receiveStock(
      {
        companyId,
        branchId,
        warehouseId,
        productId,
        itemType: 'JEWELLERY',
        name: `22K Gold Ring (Piece 1)`,
        barcode: receipt1Barcode,
        quantity: 1,
        grossWeight: 5.2,
        netWeight: 5.2,
        fineWeight: 4.763,
        stoneWeight: 0,
        costPrice: 32000,
        sellingPrice: 36500,
        huid: ring1Huid,
      },
      testUserId
    )
    ring1InvId = receipt1.item.id
    ring1TagId = receipt1.tag?.id || ''
    ring1TagNumber = receipt1.tag?.tagNumber || ''
    createdArtifacts.inventoryItemIds.push(ring1InvId)
    if (ring1TagId) createdArtifacts.tagIds.push(ring1TagId)

    const receipt2 = await inventoryService.receiveStock(
      {
        companyId,
        branchId,
        warehouseId,
        productId,
        itemType: 'JEWELLERY',
        name: `22K Gold Ring (Piece 2)`,
        quantity: 1,
        grossWeight: 5.45,
        netWeight: 5.45,
        fineWeight: 4.992,
        stoneWeight: 0,
        costPrice: 33500,
        sellingPrice: 38200,
        huid: ring2Huid,
      },
      testUserId
    )
    ring2InvId = receipt2.item.id
    ring2TagId = receipt2.tag?.id || ''
    ring2TagNumber = receipt2.tag?.tagNumber || ''
    createdArtifacts.inventoryItemIds.push(ring2InvId)
    if (ring2TagId) createdArtifacts.tagIds.push(ring2TagId)

    const receipt3 = await inventoryService.receiveStock(
      {
        companyId,
        branchId,
        warehouseId,
        productId,
        itemType: 'JEWELLERY',
        name: `22K Gold Ring (Piece 3)`,
        quantity: 1,
        grossWeight: 5.8,
        netWeight: 5.8,
        fineWeight: 5.313,
        stoneWeight: 0,
        costPrice: 35600,
        sellingPrice: 40600,
        huid: ring3Huid,
      },
      testUserId
    )
    ring3InvId = receipt3.item.id
    ring3TagId = receipt3.tag?.id || ''
    ring3TagNumber = receipt3.tag?.tagNumber || ''
    createdArtifacts.inventoryItemIds.push(ring3InvId)
    if (ring3TagId) createdArtifacts.tagIds.push(ring3TagId)

    const items = await prisma.inventoryItem.findMany({ where: { productId } })
    assert.strictEqual(items.length, 3, 'Exactly 3 physical items must be created')
    assert.ok(items.every(p => p.status === 'IN_STOCK'), 'All received items must be IN_STOCK')

    const weights = items.map(i => Number(i.grossWeight)).sort((a, b) => a - b)
    assert.deepStrictEqual(weights, [5.2, 5.45, 5.8], 'Gross weights must match inwarded values exactly')

    assert.ok(items.every(i => i.itemCode && /^(JWL|RNG)-/.test(i.itemCode)), 'Sequential item codes must be assigned')

    const receipts = await prisma.inventoryLedger.findMany({
      where: { productId, movementType: 'RECEIPT' },
    })
    assert.strictEqual(receipts.length, 3, 'Exactly 3 RECEIPT ledger movements must be recorded')
  })

  // ─── Scenario 4: Duplicate Receipt Cannot Duplicate Stock ───────────────────
  await t.test('Scenario 4: Posting the same receipt twice cannot duplicate physical inventory or ledger entries', async () => {
    let duplicateRejected = false
    try {
      await inventoryService.receiveStock(
        {
          companyId,
          branchId,
          warehouseId,
          productId,
          itemType: 'JEWELLERY',
          name: 'Duplicate Barcode Attempt',
          barcode: receipt1Barcode, // Duplicate barcode!
          quantity: 1,
          grossWeight: 5.2,
          netWeight: 5.2,
        },
        testUserId
      )
    } catch (err: any) {
      duplicateRejected = true
      assert.match(err.message, /DUPLICATE_BARCODE|already exists/)
    }
    assert.ok(duplicateRejected, 'Posting same receipt with duplicate barcode must be rejected')

    const totalItems = await prisma.inventoryItem.count({ where: { productId } })
    const totalReceiptLedgers = await prisma.inventoryLedger.count({
      where: { productId, movementType: 'RECEIPT' },
    })
    assert.strictEqual(totalItems, 3, 'Inventory item count must remain strictly 3')
    assert.strictEqual(totalReceiptLedgers, 3, 'Receipt ledger count must remain strictly 3')
  })

  // ─── Scenario 5: Repeat Receipt Reuses Product Master ───────────────────────
  await t.test('Scenario 5: Receiving the same product again reuses the existing Product Master', async () => {
    const productsBefore = await prisma.product.count({ where: { sku: productSku } })
    assert.strictEqual(productsBefore, 1, 'Exactly 1 product should exist prior to repeat receipt')

    const initialWarehouseStock = await prisma.stockBalance.findFirst({
      where: { companyId, warehouseId, productId },
    })
    const initialQty = initialWarehouseStock ? Number(initialWarehouseStock.quantityOnHand) : 0

    const receipt4 = await inventoryService.receiveStock(
      {
        companyId,
        branchId,
        warehouseId,
        productId, // Reusing existing product!
        itemType: 'JEWELLERY',
        name: `22K Gold Ring (Piece 4 - Second Batch)`,
        quantity: 1,
        grossWeight: 5.65,
        netWeight: 5.65,
        fineWeight: 5.175,
        stoneWeight: 0,
        costPrice: 34800,
        sellingPrice: 39500,
        huid: ring4Huid,
      },
      testUserId
    )

    ring4InvId = receipt4.item.id
    ring4TagId = receipt4.tag?.id || ''
    ring4TagNumber = receipt4.tag?.tagNumber || ''
    createdArtifacts.inventoryItemIds.push(ring4InvId)
    if (ring4TagId) createdArtifacts.tagIds.push(ring4TagId)

    const productsAfter = await prisma.product.count({ where: { sku: productSku } })
    assert.strictEqual(productsAfter, 1, 'Product Master MUST NOT be duplicated upon repeat stock receipt')

    const totalItems = await prisma.inventoryItem.count({ where: { productId } })
    assert.strictEqual(totalItems, 4, 'Total inventory items for product must now be 4')

    const updatedWarehouseStock = await prisma.stockBalance.findFirst({
      where: { companyId, warehouseId, productId },
    })
    const updatedQty = updatedWarehouseStock ? Number(updatedWarehouseStock.quantityOnHand) : 0
    assert.strictEqual(updatedQty, initialQty + 1, 'StockBalance quantityOnHand must increment by 1')
  })

  // ─── Scenario 6: Tag Printing Does Not Create Physical Stock ─────────────────
  await t.test('Scenario 6: Tag generation and printing do not create physical stock', async () => {
    const beforeStockCount = await prisma.inventoryItem.count({ where: { productId } })
    const beforeBalance = await prisma.stockBalance.findFirst({ where: { companyId, warehouseId, productId } })
    const beforeQty = beforeBalance ? Number(beforeBalance.quantityOnHand) : 0

    const printable = await tagsService.getPrintableTag(ring1TagId, companyId)
    assert.ok(printable, 'Printable tag specifications must be returned')
    assert.ok(printable.qrPayload, 'QR payload must be present')
    assert.strictEqual(Number(printable.grossWeight), 5.2)

    await tagsService.recordTagsPrinted([ring1TagId], companyId)
    const updatedTag = await prisma.tag.findUnique({ where: { id: ring1TagId } })
    assert.strictEqual(updatedTag?.isPrinted, true, 'Tag must be marked printed')
    assert.ok(Number(updatedTag?.printCount) >= 1, 'Print count must be incremented')

    const afterStockCount = await prisma.inventoryItem.count({ where: { productId } })
    const afterBalance = await prisma.stockBalance.findFirst({ where: { companyId, warehouseId, productId } })
    const afterQty = afterBalance ? Number(afterBalance.quantityOnHand) : 0

    assert.strictEqual(afterStockCount, beforeStockCount, 'Tag printing must not create physical items')
    assert.strictEqual(afterQty, beforeQty, 'Tag printing must not alter stock balances')
  })

  // ─── Scenario 7: Barcode / HUID / Tag Resolution ────────────────────────────
  await t.test('Scenario 7: Each barcode resolves to the correct physical inventory item', async () => {
    // 1. Resolve by exact Tag Number
    const resolvedByTag = await tagsService.resolveTag(ring1TagNumber, companyId)
    assert.ok(resolvedByTag, 'Must resolve by tagNumber')
    assert.strictEqual(resolvedByTag.tag?.tagNumber, ring1TagNumber)
    assert.strictEqual(resolvedByTag.isEligibleForSale, true)

    // 2. Resolve by HUID
    const resolvedByHuid = await tagsService.resolveTag(ring2Huid, companyId)
    assert.ok(resolvedByHuid, 'Must resolve by HUID')
    assert.strictEqual(resolvedByHuid.tag?.tagNumber, ring2TagNumber)

    // 3. Resolve by Item Barcode
    const resolvedByBarcode = await tagsService.resolveTag(receipt1Barcode, companyId)
    assert.ok(resolvedByBarcode, 'Must resolve by item barcode')
    assert.strictEqual(resolvedByBarcode.tag?.tagNumber, ring1TagNumber)

    // 4. Reject unknown code
    let unknownRejected = false
    try {
      await tagsService.resolveTag('UNKNOWN-CODE-999999', companyId)
    } catch (err: any) {
      unknownRejected = true
      assert.ok(err instanceof NotFoundError, 'Must throw NotFoundError')
    }
    assert.ok(unknownRejected, 'Unknown barcode must be rejected')
  })

  // ─── Scenario 8: POS Checkout Consistent Updates ────────────────────────────
  await t.test('Scenario 8: POS checkout updates invoice, inventory, tag, and stock records consistently', async () => {
    const invoice = await salesService.createSalesInvoice(
      {
        companyId,
        branchId,
        warehouseId,
        customerId: testCustomerId,
        discountAmount: 500,
        items: [
          {
            inventoryItemId: ring1InvId,
            productId,
            name: `22K Gold Ring (Piece 1)`,
            sku: productSku,
            quantity: 1,
            unit: 'PIECE',
            grossWeight: 5.2,
            netWeight: 5.2,
            fineWeight: 4.763,
            unitRate: 7000,
            metalRate: 7000,
            metalValue: 36400,
            makingCharge: 2340,
            makingChargeType: 'FIXED',
            taxRate: 3.0,
          },
        ],
        payments: [
          { paymentMode: 'CASH', amount: 20000 },
          { paymentMode: 'CARD', amount: 19488, referenceNo: `AUTH-${runId}` },
        ],
      },
      testUserId
    )

    invoice1Id = invoice.id
    createdArtifacts.invoiceIds.push(invoice1Id)
    assert.ok(invoice1Id, 'Invoice must be created with ID')
    assert.strictEqual(invoice.status, 'PAID', 'Invoice with full split payment must be PAID')

    const ring1Item = await prisma.inventoryItem.findUnique({ where: { id: ring1InvId } })
    assert.strictEqual(ring1Item?.status, 'SOLD', 'Item status must update to SOLD')
    assert.strictEqual(Number(ring1Item?.quantity), 0, 'Item quantity must be 0')

    const ring1Tag = await prisma.tag.findUnique({ where: { tagNumber: ring1TagNumber } })
    assert.strictEqual(ring1Tag?.status, 'SOLD', 'Tag status must update to SOLD')

    const saleLedger = await prisma.inventoryLedger.findFirst({
      where: {
        inventoryItemId: ring1InvId,
        movementType: 'SALE',
        referenceId: invoice1Id,
      },
    })
    assert.ok(saleLedger, 'InventoryLedger movement SALE must be recorded with invoice reference')
  })

  // ─── Scenario 9: Double-Sale Rejection (Serial & Concurrent) ────────────────
  await t.test('Scenario 9: A physical item cannot be sold twice, including under concurrent requests', async () => {
    // 1. Serial re-sale attempt of Ring 1 must fail immediately
    let serialResellRejected = false
    try {
      await salesService.createSalesInvoice(
        {
          companyId,
          branchId,
          warehouseId,
          customerId: testCustomerId,
          items: [
            {
              inventoryItemId: ring1InvId,
              name: 'Duplicate Sale Attempt',
              quantity: 1,
              unitRate: 7000,
            },
          ],
        },
        testUserId
      )
    } catch (err: any) {
      serialResellRejected = true
      assert.ok(err instanceof BadRequestError, 'Must throw BadRequestError')
      assert.match(err.message, /not available for sale/)
    }
    assert.ok(serialResellRejected, 'Serial re-sale attempt of SOLD item must be rejected')

    // 2. Concurrent sale attempt of Ring 4
    const salePromise1 = salesService.createSalesInvoice(
      {
        companyId,
        branchId,
        warehouseId,
        customerId: testCustomerId,
        items: [
          {
            inventoryItemId: ring4InvId,
            productId,
            name: `22K Gold Ring (Piece 4)`,
            quantity: 1,
            unitRate: 7000,
          },
        ],
        payments: [{ paymentMode: 'CASH', amount: 39500 }],
      },
      testUserId
    )

    const salePromise2 = salesService.createSalesInvoice(
      {
        companyId,
        branchId,
        warehouseId,
        customerId: testCustomerId,
        items: [
          {
            inventoryItemId: ring4InvId,
            productId,
            name: `22K Gold Ring (Piece 4 Duplicate)`,
            quantity: 1,
            unitRate: 7000,
          },
        ],
        payments: [{ paymentMode: 'CASH', amount: 39500 }],
      },
      testUserId
    )

    const results = await Promise.allSettled([salePromise1, salePromise2])
    const fulfilled = results.filter(r => r.status === 'fulfilled')
    const rejected = results.filter(r => r.status === 'rejected')

    assert.strictEqual(fulfilled.length, 1, 'Exactly one concurrent sale must succeed')
    assert.strictEqual(rejected.length, 1, 'Exactly one concurrent sale must be rejected')

    const winningSale = fulfilled[0]
    if (winningSale && winningSale.status === 'fulfilled') {
      createdArtifacts.invoiceIds.push(winningSale.value.id)
    }

    const ring4Final = await prisma.inventoryItem.findUnique({ where: { id: ring4InvId } })
    assert.strictEqual(ring4Final?.status, 'SOLD', 'Ring 4 must be SOLD')
  })

  // ─── Scenario 10: Resellable vs Damaged Returns ─────────────────────────────
  await t.test('Scenario 10: Resellable and damaged returns follow their respective stock and tag rules', async () => {
    const inv1 = await prisma.salesInvoice.findUnique({
      where: { id: invoice1Id },
      include: { items: true },
    })
    const inv1ItemId = inv1?.items[0]?.id

    // 1. Excess return attempt is rejected
    let excessRejected = false
    try {
      await salesService.createSalesReturn(
        {
          companyId,
          branchId,
          customerId: testCustomerId,
          salesInvoiceId: invoice1Id,
          reason: 'Excess Return Attempt',
          items: [
            {
              salesInvoiceItemId: inv1ItemId,
              inventoryItemId: ring1InvId,
              quantity: 2, // Excess!
              unitPrice: 38740,
            },
          ],
        },
        testUserId
      )
    } catch (err: any) {
      excessRejected = true
      assert.ok(err instanceof BadRequestError, 'Must throw BadRequestError')
      assert.match(err.message, /exceeds original invoiced quantity/)
    }
    assert.ok(excessRejected, 'Return quantity exceeding invoice must be rejected')

    // 2. Legitimate return for Ring 1 under condition RESELLABLE
    const returnRecord = await salesService.createSalesReturn(
      {
        companyId,
        branchId,
        customerId: testCustomerId,
        salesInvoiceId: invoice1Id,
        reason: 'Customer requested size exchange',
        items: [
          {
            salesInvoiceItemId: inv1ItemId,
            inventoryItemId: ring1InvId,
            quantity: 1,
            grossWeight: 5.2,
            netWeight: 5.2,
            unitPrice: 38740,
            condition: 'RESELLABLE',
          },
        ],
      },
      testUserId
    )
    createdArtifacts.returnIds.push(returnRecord.id)

    const ring1Restocked = await prisma.inventoryItem.findUnique({ where: { id: ring1InvId } })
    const ring1TagRestocked = await prisma.tag.findUnique({ where: { tagNumber: ring1TagNumber } })
    assert.strictEqual(ring1Restocked?.status, 'IN_STOCK', 'Resellable return restores item to IN_STOCK')
    assert.strictEqual(ring1TagRestocked?.status, 'IN_STOCK', 'Resellable return restores tag to IN_STOCK')

    const returnLedger = await prisma.inventoryLedger.findFirst({
      where: {
        inventoryItemId: ring1InvId,
        movementType: 'SALE_RETURN',
        referenceId: returnRecord.id,
      },
    })
    assert.ok(returnLedger, 'InventoryLedger SALE_RETURN entry must be recorded')

    const invoice1AfterReturn = await prisma.salesInvoice.findUnique({ where: { id: invoice1Id } })
    assert.strictEqual(invoice1AfterReturn?.status, 'RETURNED', 'Invoice status must update to RETURNED')

    // 3. Sell Ring 2 then return as DAMAGED
    const invoice2 = await salesService.createSalesInvoice(
      {
        companyId,
        branchId,
        warehouseId,
        customerId: testCustomerId,
        items: [
          {
            inventoryItemId: ring2InvId,
            productId,
            name: `22K Gold Ring (Piece 2)`,
            quantity: 1,
            grossWeight: 5.45,
            netWeight: 5.45,
            unitRate: 7000,
            metalValue: 38150,
            makingCharge: 2450,
          },
        ],
        payments: [{ paymentMode: 'CASH', amount: 41818 }],
      },
      testUserId
    )
    invoice2Id = invoice2.id
    createdArtifacts.invoiceIds.push(invoice2Id)

    const inv2 = await prisma.salesInvoice.findUnique({
      where: { id: invoice2Id },
      include: { items: true },
    })
    const inv2ItemId = inv2?.items[0]?.id

    const returnDamaged = await salesService.createSalesReturn(
      {
        companyId,
        branchId,
        customerId: testCustomerId,
        salesInvoiceId: invoice2Id,
        reason: 'Broken clasp reported by customer',
        items: [
          {
            salesInvoiceItemId: inv2ItemId,
            inventoryItemId: ring2InvId,
            quantity: 1,
            unitPrice: 41818,
            condition: 'DAMAGED',
          },
        ],
      },
      testUserId
    )
    createdArtifacts.returnIds.push(returnDamaged.id)

    const ring2Damaged = await prisma.inventoryItem.findUnique({ where: { id: ring2InvId } })
    const ring2TagDamaged = await prisma.tag.findUnique({ where: { tagNumber: ring2TagNumber } })
    assert.strictEqual(ring2Damaged?.status, 'DAMAGED', 'Damaged return must set inventory item to DAMAGED')
    assert.strictEqual(ring2TagDamaged?.status, 'DAMAGED', 'Damaged return must set tag to DAMAGED')

    const resolvedDamagedTag = await tagsService.resolveTag(ring2TagNumber, companyId)
    assert.strictEqual(resolvedDamagedTag.isEligibleForSale, false, 'DAMAGED tag must not be eligible for sale')
  })

  // ─── Scenario 11: Stock Adjustments & Inter-Branch Transfers ────────────────
  await t.test('Scenario 11: Stock adjustments and branch transfers preserve correct item ownership, statuses, and ledger balances', async () => {
    // 1. Stock Adjustment on Ring 3
    const adj = await inventoryService.createAdjustment(
      {
        companyId,
        branchId,
        warehouseId,
        inventoryItemId: ring3InvId,
        productId,
        adjustmentType: 'INCREASE',
        quantity: 1,
        grossWeight: 5.8,
        reason: 'Pre-transfer inspection audit',
      },
      testUserId
    )
    assert.ok(adj.id, 'Stock adjustment must be created')
    createdArtifacts.adjustmentIds.push(adj.id)

    const ring3Check = await prisma.inventoryItem.findUnique({ where: { id: ring3InvId } })
    assert.strictEqual(ring3Check?.status, 'IN_STOCK', 'Ring 3 must remain IN_STOCK after verified adjustment')

    // 2. Inter-branch transfer of Ring 3 from Branch 1 to Branch 2
    const transfer = await inventoryService.requestTransfer(
      {
        companyId,
        transferType: 'INTER_BRANCH',
        sourceBranchId: branchId,
        destBranchId: branch2Id,
        sourceWarehouseId: warehouseId,
        destWarehouseId: warehouse2Id,
        reason: 'Replenishing Branch 2 display inventory',
        items: [
          {
            inventoryItemId: ring3InvId,
            productId,
            quantity: 1,
          },
        ],
      },
      testUserId
    )
    assert.ok(transfer.id, 'Transfer order must be created')
    createdArtifacts.transferIds.push(transfer.id)

    // Approve transfer and mark ready for dispatch
    await inventoryService.approveTransfer(transfer.id, testUserId)
    await inventoryService.markReadyForDispatch(transfer.id, testUserId)

    // Dispatch transfer with required inter-branch Transit Dispatch details -> transitions item & tag to IN_TRANSIT
    await inventoryService.dispatchTransfer(transfer.id, testUserId, {}, {
      securitySealNo: `SEAL-WF-${Date.now()}`,
      transportMode: 'ARMORED_VAN',
      custodianName: 'Escort Officer',
      dispatchedAt: new Date().toISOString(),
    })
    const inTransitItem = await prisma.inventoryItem.findUnique({ where: { id: ring3InvId } })
    const inTransitTag = await prisma.tag.findUnique({ where: { tagNumber: ring3TagNumber } })
    assert.strictEqual(inTransitItem?.status, 'TRANSFERRED', 'Item status must be TRANSFERRED')
    assert.strictEqual(inTransitTag?.status, 'IN_TRANSIT', 'Tag status must be IN_TRANSIT')

    // Receive transfer -> transitions item & tag to IN_STOCK at destination branch
    await inventoryService.receiveTransfer(transfer.id, testUserId)
    const receivedItem = await prisma.inventoryItem.findUnique({ where: { id: ring3InvId } })
    const receivedTag = await prisma.tag.findUnique({ where: { tagNumber: ring3TagNumber } })

    assert.strictEqual(receivedItem?.status, 'IN_STOCK', 'Received item must be IN_STOCK')
    assert.strictEqual(receivedItem?.branchId, branch2Id, 'Item branchId must update to destination branch')
    assert.strictEqual(receivedTag?.status, 'IN_STOCK', 'Received tag must be IN_STOCK')
    assert.strictEqual(receivedTag?.branchId, branch2Id, 'Tag branchId must update to destination branch')
  })

  // ─── Scenario 12: Frontend Data Reflection & Reconciliation ─────────────────
  await t.test('Scenario 12: Frontend data reflects successful backend changes after saving, posting, selling, and returning items', async () => {
    // 1. Products list view shows product with accurate stock counts
    const catalog = await productsService.listProducts({ companyId, id: productId })
    assert.strictEqual(catalog.meta.total, 1, 'Product must appear in active catalog')

    // 2. Individual items reflect exact current state across branches
    const allItems = await prisma.inventoryItem.findMany({
      where: { companyId, productId },
      select: { id: true, status: true, branchId: true },
    })
    const statusMap = Object.fromEntries(allItems.map(i => [i.id, i.status]))
    assert.strictEqual(statusMap[ring1InvId], 'IN_STOCK', 'Ring 1 reflects IN_STOCK after resellable return')
    assert.strictEqual(statusMap[ring2InvId], 'DAMAGED', 'Ring 2 reflects DAMAGED after damaged return')
    assert.strictEqual(statusMap[ring3InvId], 'IN_STOCK', 'Ring 3 reflects IN_STOCK after branch transfer')
    assert.strictEqual(statusMap[ring4InvId], 'SOLD', 'Ring 4 reflects SOLD after POS sale')

    // 3. Tags list view shows all 4 tags with exact matching statuses
    const tagsResult = await tagsService.getTags(companyId, { page: 1, limit: 10 })
    const relevantTags = tagsResult.items.filter(t => [ring1TagNumber, ring2TagNumber, ring3TagNumber, ring4TagNumber].includes(t.tagNumber))
    assert.strictEqual(relevantTags.length, 4, 'All 4 tags reflect in tag management table')
    const tagStatusMap = Object.fromEntries(relevantTags.map(t => [t.tagNumber, t.status]))
    assert.strictEqual(tagStatusMap[ring1TagNumber], 'IN_STOCK')
    assert.strictEqual(tagStatusMap[ring2TagNumber], 'DAMAGED')
    assert.strictEqual(tagStatusMap[ring3TagNumber], 'IN_STOCK')
    assert.strictEqual(tagStatusMap[ring4TagNumber], 'SOLD')

    // 4. Sales invoices reflect PAID and RETURNED statuses
    const inv1 = await salesService.getInvoiceById(invoice1Id, { companyId })
    const inv2 = await salesService.getInvoiceById(invoice2Id, { companyId })
    assert.strictEqual(inv1.status, 'RETURNED', 'Invoice 1 must reflect RETURNED')
    assert.strictEqual(inv2.status, 'RETURNED', 'Invoice 2 must reflect RETURNED after item was returned')

    // 5. Complete ledger audit trail reconciles
    const movements = await prisma.inventoryLedger.findMany({
      where: { productId },
      select: { movementType: true },
    })
    const typeCounts = movements.reduce((acc, m) => {
      acc[m.movementType] = (acc[m.movementType] || 0) + 1
      return acc
    }, {} as Record<string, number>)

    assert.strictEqual(typeCounts['RECEIPT'], 4, 'Must have 4 RECEIPT movements')
    assert.strictEqual(typeCounts['ADJUSTMENT_IN'], 1, 'Must have 1 ADJUSTMENT_IN movement')
    assert.strictEqual(typeCounts['SALE'], 3, 'Must have 3 SALE movements')
    assert.strictEqual(typeCounts['SALE_RETURN'], 2, 'Must have 2 SALE_RETURN movements')
    assert.strictEqual(typeCounts['TRANSFER_OUT'], 1, 'Must have 1 TRANSFER_OUT movement')
    assert.strictEqual(typeCounts['TRANSFER_IN'], 1, 'Must have 1 TRANSFER_IN movement')
  })

  // ─── 99. Clean Teardown ────────────────────────────────────────────────────
  await t.test('99. Teardown test artifacts cleanly without affecting existing business records', async () => {
    try {
      // 1. Delete Transfers & linked Transit Dispatches / Gate Passes
      if (createdArtifacts.transferIds.length > 0) {
        const dispatches = await prisma.transitDispatch.findMany({
          where: { stockTransferId: { in: createdArtifacts.transferIds } },
          select: { id: true },
        })
        const dispatchIds = dispatches.map((d) => d.id)
        if (dispatchIds.length > 0) {
          await prisma.deliveryStatusHistory.deleteMany({ where: { transitDispatchId: { in: dispatchIds } } })
          await prisma.gatePass.deleteMany({ where: { transitDispatchId: { in: dispatchIds } } })
          await prisma.transitDispatchItem.deleteMany({ where: { transitDispatchId: { in: dispatchIds } } })
          await prisma.transitDispatch.deleteMany({ where: { id: { in: dispatchIds } } })
        }
        await prisma.stockTransferItem.deleteMany({
          where: { stockTransferId: { in: createdArtifacts.transferIds } },
        })
        await prisma.stockTransfer.deleteMany({
          where: { id: { in: createdArtifacts.transferIds } },
        })
      }

      // 2. Delete Adjustments
      if (createdArtifacts.adjustmentIds.length > 0) {
        await prisma.stockAdjustment.deleteMany({
          where: { id: { in: createdArtifacts.adjustmentIds } },
        })
      }

      // 3. Delete Sales Return Items and Returns
      if (createdArtifacts.returnIds.length > 0) {
        await prisma.salesReturnItem.deleteMany({
          where: { salesReturnId: { in: createdArtifacts.returnIds } },
        })
        await prisma.salesReturn.deleteMany({
          where: { id: { in: createdArtifacts.returnIds } },
        })
      }

      // 4. Delete Sales Payments and Invoices
      if (createdArtifacts.invoiceIds.length > 0) {
        await prisma.salesPayment.deleteMany({
          where: { salesInvoiceId: { in: createdArtifacts.invoiceIds } },
        })
        await prisma.salesInvoiceItem.deleteMany({
          where: { salesInvoiceId: { in: createdArtifacts.invoiceIds } },
        })
        await prisma.salesInvoice.deleteMany({
          where: { id: { in: createdArtifacts.invoiceIds } },
        })
      }

      // 5. Delete Customer Ledger entries created during tests
      await prisma.customerLedger.deleteMany({
        where: {
          customerId: testCustomerId,
          transactionNumber: { startsWith: 'TXN-' },
        },
      })

      // 6. Delete Inventory Ledgers
      if (productId) {
        await prisma.inventoryLedger.deleteMany({
          where: { productId },
        })
      }

      // 7. Delete Tags
      if (createdArtifacts.tagIds.length > 0) {
        await prisma.tag.deleteMany({
          where: { id: { in: createdArtifacts.tagIds } },
        })
      }

      // 8. Delete Inventory Items
      if (createdArtifacts.inventoryItemIds.length > 0) {
        await prisma.inventoryItem.deleteMany({
          where: { id: { in: createdArtifacts.inventoryItemIds } },
        })
      }

      // 9. Delete Stock Balances and Product
      if (productId) {
        await prisma.stockBalance.deleteMany({
          where: { productId },
        })
        await prisma.product.deleteMany({
          where: { id: productId },
        })
      }

      // 10. Delete Secondary Warehouses and Branches
      if (createdArtifacts.warehouseIds.length > 0) {
        await prisma.warehouse.deleteMany({
          where: { id: { in: createdArtifacts.warehouseIds } },
        })
      }
      if (createdArtifacts.branchIds.length > 0) {
        await prisma.branch.deleteMany({
          where: { id: { in: createdArtifacts.branchIds } },
        })
      }

      // 11. Delete Audit events
      await prisma.securityAuditEvent.deleteMany({
        where: { targetId: productId },
      })
    } catch (err) {
      console.warn('Teardown notice:', err)
    }
  })
})
