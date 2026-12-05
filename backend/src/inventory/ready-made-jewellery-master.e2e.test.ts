import test from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma'
import { productsRepository } from '../products/products.repository'
import { inventoryRepository } from './inventory.repository'
import { tagsRepo } from '../tags/tags.repository'
import { salesRepository } from '../sales/sales.repository'

test('Ready-Made Finished Jewellery & Product Master Integration E2E', async (t) => {
  const timestamp = Date.now()

  // ─── FIXTURE SETUP ──────────────────────────────────────────────────────────
  const company = await prisma.company.create({
    data: {
      name: `Jewellery Master Enterprise ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  const branch = await prisma.branch.create({
    data: {
      name: `Flagship Showroom ${timestamp}`,
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  const warehouse = await prisma.warehouse.create({
    data: {
      name: `Showroom Main Vault ${timestamp}`,
      companyId: company.id,
      branchId: branch.id,
      status: 'ACTIVE',
    },
  })

  const supplier = await prisma.supplier.create({
    data: {
      name: `Zaveri & Co Wholesale ${timestamp}`,
      phone: '+91 98765 00000',
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  const customer = await prisma.customer.create({
    data: {
      firstName: 'Priya',
      lastName: 'Sharma',
      mobile: `98${timestamp.toString().slice(-8)}`,
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  let createdGoldProduct: any = null
  let singleGoldRingResult: any = null

  // ─── STEP 1: Product Master Creation & Configuration ──────────────────────
  await t.test('1. Product Master Creation & Article Types Configuration', async () => {
    // 1.1 Test Article Types retrieval
    const articleTypes = await productsRepository.getArticleTypes('GOLD')
    assert.ok(Array.isArray(articleTypes))
    assert.ok(articleTypes.includes('Gold Ring'))
    assert.ok(articleTypes.includes('Gold Necklace'))
    assert.ok(articleTypes.includes('Gold Chain'))

    const silverTypes = await productsRepository.getArticleTypes('SILVER')
    assert.ok(Array.isArray(silverTypes))
    assert.ok(silverTypes.includes('Silver Anklet'))
    assert.ok(silverTypes.includes('Silver Utensils'))

    // 1.2 Create Product Master records
    createdGoldProduct = await productsRepository.createProduct({
      companyId: company.id,
      branchId: branch.id,
      name: `Classic 22K Royal Gold Choker ${timestamp}`,
      sku: `PROD-GOLD-${timestamp}`,
      metalType: 'GOLD',
      purity: '22K',
      grossWeight: 24.5,
      netWeight: 24.0,
      stoneWeight: 0.5,
      makingCharge: 450,
      makingChargeType: 'PER_GRAM',
      taxRate: 3,
      costPrice: 165000,
      sellingPrice: 195000,
      status: 'ACTIVE',
      metadata: {
        articleType: 'Gold Necklace',
        brand: 'Heritage Collection',
      },
    })

    assert.ok(createdGoldProduct.id)
    assert.equal(createdGoldProduct.metalType, 'GOLD')
    assert.equal(createdGoldProduct.purity, '22K')

    // 1.3 Update Product Master details
    const updated = await productsRepository.updateProduct(createdGoldProduct.id, {
      description: 'Updated handcrafted bridal choker',
      sellingPrice: 200000,
    })
    assert.equal(updated.description, 'Updated handcrafted bridal choker')
    assert.equal(Number(updated.sellingPrice), 200000)

    // 1.4 Product Usage & Deletion Guard
    const usage = await productsRepository.getProductUsage(createdGoldProduct.id)
    assert.equal(usage.inventoryItemsCount, 0)
    assert.equal(usage.isReferencedInTransactions, false)
  })

  // ─── STEP 2: Ready-Made Finished Gold Jewellery Inward ──────────────────────
  await t.test('2. Finished Gold Jewellery Stock Inward & Barcode Generation', async () => {
    singleGoldRingResult = await inventoryRepository.createReadyMadeJewellery(
      {
        name: 'Handcrafted 22K Gold Temple Ring',
        productType: 'Gold Ring',
        productCategory: 'Gold Jewellery',
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 5.5,
        netWeight: 5.2,
        stoneWeight: 0.3,
        sku: `SKU-GOLD-RING-${timestamp}`,
        supplierId: supplier.id,
        supplierName: supplier.name,
        purchaseInvoiceNo: `SUP-INV-GOLD-${timestamp}`,
        purchaseDate: '2026-10-30',
        quantity: 1,
        unitCost: 35000,
        sellingPrice: 44000,
        warehouseId: warehouse.id,
        huid: 'AB1234',
      },
      company.id,
      branch.id
    )

    assert.equal(singleGoldRingResult.success, true)
    assert.equal(singleGoldRingResult.items.length, 1)

    const ring = singleGoldRingResult.items[0]
    assert.match(ring.barcode, /^JWL-\d{6}$/, 'Barcode matches JWL-XXXXXX')
    assert.equal(ring.metalType, 'GOLD')
    assert.equal(ring.purity, '22K')
    assert.equal(ring.grossWeight, 5.5)
    assert.equal(ring.netWeight, 5.2)
    assert.equal(ring.sellingPrice, 44000)

    // Verify InventoryItem in DB
    const invItem = await prisma.inventoryItem.findUnique({
      where: { id: ring.id },
      include: { tag: true, category: true, warehouse: true },
    })
    assert.ok(invItem)
    assert.equal(invItem.itemType, 'JEWELLERY')
    assert.equal(invItem.status, 'IN_STOCK')
    assert.equal(invItem.tag?.status, 'IN_STOCK')
    assert.equal(invItem.tag?.tagNumber, ring.barcode)

    // Verify InventoryLedger
    const ledger = await prisma.inventoryLedger.findFirst({
      where: { companyId: company.id, inventoryItemId: ring.id },
    })
    assert.ok(ledger)
    assert.equal(ledger.movementType, 'RECEIPT')
    assert.equal(ledger.destWarehouseId, warehouse.id)
    assert.equal(Number(ledger.quantity), 1)
  })

  // ─── STEP 3: Batch Inward of 3 Gold Necklaces ─────────────────────────────
  await t.test('3. Batch Inward of Multiple Finished Gold Necklaces', async () => {
    const batchResult = await inventoryRepository.createReadyMadeJewellery(
      {
        name: '22K Traditional Gold Rope Chain',
        productType: 'Gold Chain',
        productCategory: 'Gold Jewellery',
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 12.0,
        netWeight: 12.0,
        sku: `SKU-GOLD-CHAIN-${timestamp}`,
        supplierId: supplier.id,
        supplierName: supplier.name,
        purchaseInvoiceNo: `SUP-INV-CHAIN-${timestamp}`,
        quantity: 3,
        unitCost: 80000,
        sellingPrice: 98000,
        warehouseId: warehouse.id,
      },
      company.id,
      branch.id
    )

    assert.equal(batchResult.success, true)
    assert.equal(batchResult.items.length, 3)

    // Verify distinct barcodes and unique SKUs
    const barcodes = batchResult.items.map((it: any) => it.barcode)
    const uniqueBarcodes = new Set(barcodes)
    assert.equal(uniqueBarcodes.size, 3, 'All pieces receive unique sequential barcodes')
  })

  // ─── STEP 4: Ready-Made Finished Silver Jewellery Inward ──────────────────
  await t.test('4. Finished Silver Jewellery Stock Inward with Silver Specifics', async () => {
    const silverResult = await inventoryRepository.createReadyMadeJewellery(
      {
        name: 'Handcrafted 925 Sterling Silver Anklet',
        productType: 'Silver Anklet',
        productCategory: 'Silver Jewellery',
        metalType: 'SILVER',
        purity: '925',
        grossWeight: 45.0,
        netWeight: 45.0,
        stoneWeight: 0,
        sku: `SKU-SILV-ANK-${timestamp}`,
        supplierId: supplier.id,
        supplierName: supplier.name,
        purchaseInvoiceNo: `SUP-INV-SILV-${timestamp}`,
        quantity: 1,
        unitCost: 4500,
        sellingPrice: 6500,
        unit: 'PIECE',
        warehouseId: warehouse.id,
      },
      company.id,
      branch.id
    )

    assert.equal(silverResult.success, true)
    assert.equal(silverResult.items.length, 1)

    const anklet = silverResult.items[0]
    assert.equal(anklet.metalType, 'SILVER')
    assert.equal(anklet.purity, '925')
    assert.equal(anklet.grossWeight, 45.0)

    // Verify InventoryItem in DB
    const invItem = await prisma.inventoryItem.findUnique({
      where: { id: anklet.id },
      include: { tag: true },
    })
    assert.ok(invItem)
    assert.equal(invItem.itemType, 'JEWELLERY')
    assert.equal(invItem.purity, '925')
    assert.equal(invItem.tag?.status, 'IN_STOCK')
  })

  // ─── STEP 5: Finished Diamond Jewellery Inward with Carat Tracking ────────
  await t.test('5. Finished Diamond Jewellery Inward with Carat Audit Tracking', async () => {
    const diamondResult = await inventoryRepository.createReadyMadeJewellery(
      {
        name: 'Solitaire Diamond Engagement Ring',
        productType: 'Diamond Ring',
        productCategory: 'Diamond Jewellery',
        metalType: 'GOLD',
        purity: '18K',
        grossWeight: 4.8,
        netWeight: 4.6,
        diamondCarat: 1.0,
        diamondStoneCount: 1,
        diamondQuality: 'VVS1, E Color',
        certificateIssuer: 'IGI',
        certificateNumber: `IGI-${timestamp}`,
        sku: `SKU-DIA-RING-${timestamp}`,
        supplierId: supplier.id,
        supplierName: supplier.name,
        purchaseInvoiceNo: `SUP-INV-DIA-${timestamp}`,
        quantity: 1,
        unitCost: 120000,
        sellingPrice: 155000,
        warehouseId: warehouse.id,
      },
      company.id,
      branch.id
    )

    assert.equal(diamondResult.success, true)
    const diaRing = diamondResult.items[0]
    assert.equal(diaRing.diamondCarat, 1.0)
    assert.equal(diaRing.certificateIssuer, 'IGI')

    // Verify stone ledger carat tracking
    const stoneRef = await prisma.stoneGemLedgerReference.findFirst({
      where: { companyId: company.id, referenceId: diaRing.id },
    })
    assert.ok(stoneRef)
    assert.equal(Number(stoneRef.creditCarat), 1.0)
  })

  // ─── STEP 6: Direct POS Item Resolution & Cart Scanning ───────────────────
  await t.test('6. Direct POS Barcode Scanning & Item Eligibility', async () => {
    const goldRing = singleGoldRingResult.items[0]

    const resolved = await tagsRepo.resolveTagOrItem(goldRing.barcode, company.id, branch.id)
    assert.ok(resolved)
    assert.equal(resolved.isEligibleForSale, true, 'Item is immediately eligible for POS sale')
    assert.equal(resolved.inventoryItem?.itemType, 'JEWELLERY')
    assert.equal(resolved.tag?.tagNumber, goldRing.barcode)
    assert.equal(Number(resolved.inventoryItem?.grossWeight), 5.5)
    assert.equal(Number(resolved.inventoryItem?.sellingPrice), 44000)
  })

  // ─── STEP 7: Direct POS Sale Execution without Production Order ───────────
  let salesInvoice: any = null
  await t.test('7. POS Sale Execution & Single-Touch Inventory Deduction', async () => {
    const goldRing = singleGoldRingResult.items[0]

    salesInvoice = await salesRepository.createSalesInvoice({
      companyId: company.id,
      branchId: branch.id,
      customerId: customer.id,
      items: [
        {
          inventoryItemId: goldRing.id,
          barcode: goldRing.barcode,
          sku: goldRing.sku,
          name: goldRing.name,
          itemType: 'JEWELLERY',
          grossWeight: 5.5,
          netWeight: 5.2,
          quantity: 1,
          unitRate: 44000,
          metalValue: 44000,
          taxRate: 3,
        },
      ],
      payments: [
        {
          paymentMode: 'CARD',
          amount: 45320,
        },
      ],
    })

    assert.ok(salesInvoice.id)

    // Verify Item & Tag marked as SOLD
    const soldItem = await prisma.inventoryItem.findUnique({ where: { id: goldRing.id } })
    assert.equal(soldItem?.status, 'SOLD')

    const soldTag = await prisma.tag.findFirst({
      where: { companyId: company.id, tagNumber: goldRing.barcode },
    })
    assert.equal(soldTag?.status, 'SOLD')

    // Verify POS scanner rejects sold item
    const posCheck = await tagsRepo.resolveTagOrItem(goldRing.barcode, company.id, branch.id)
    assert.ok(posCheck)
    assert.equal(posCheck.isEligibleForSale, false, 'Sold item cannot be scanned again')
  })

  // ─── STEP 8: Historical Preservation Check ────────────────────────────────
  await t.test('8. Historical Preservation: Product Master Updates Do Not Alter Past Sales', async () => {
    // If we update Product Master selling price to 999999
    if (createdGoldProduct?.id) {
      await productsRepository.updateProduct(createdGoldProduct.id, {
        sellingPrice: 999999,
      })
    }

    // Historical invoice line items must retain their exact original unitRate and grandTotal
    const inv = await prisma.salesInvoice.findUnique({
      where: { id: salesInvoice.id },
      include: { items: true },
    })
    assert.ok(inv && inv.items[0])
    assert.equal(Number(inv.items[0]!.unitRate), 44000, 'Original sales rate is preserved')
    assert.equal(Number(inv.grandTotal), 45320, 'Original total amount is preserved')
  })

  // ─── STEP 9: POS Sales Return & Stock Restoration ─────────────────────────
  await t.test('9. POS Sales Return & Full Inventory Restoration', async () => {
    const goldRing = singleGoldRingResult.items[0]
    const invoiceItem = salesInvoice.items[0]

    const salesReturn = await salesRepository.createSalesReturn({
      companyId: company.id,
      branchId: branch.id,
      customerId: customer.id,
      salesInvoiceId: salesInvoice.id,
      reason: 'Customer requested size exchange',
      items: [
        {
          salesInvoiceItemId: invoiceItem.id,
          inventoryItemId: goldRing.id,
          quantity: 1,
          grossWeight: 5.5,
          unitPrice: 45320,
          condition: 'RESELLABLE',
        },
      ],
    })

    assert.ok(salesReturn.id)

    // Verify Item & Tag reverted to IN_STOCK
    const restoredItem = await prisma.inventoryItem.findUnique({ where: { id: goldRing.id } })
    assert.equal(restoredItem?.status, 'IN_STOCK')

    const restoredTag = await prisma.tag.findFirst({
      where: { companyId: company.id, tagNumber: goldRing.barcode },
    })
    assert.equal(restoredTag?.status, 'IN_STOCK')

    // Verify eligible for POS sale once again
    const posAfterReturn = await tagsRepo.resolveTagOrItem(goldRing.barcode, company.id, branch.id)
    assert.ok(posAfterReturn)
    assert.equal(posAfterReturn.isEligibleForSale, true, 'Item is again sellable at POS after return')
  })

  // ─── STEP 10: Multi-Tenant Company Isolation ──────────────────────────────
  await t.test('10. Multi-Tenant Company Isolation', async () => {
    const otherCompany = await prisma.company.create({
      data: {
        name: `Other Tenant Corp ${timestamp}`,
        status: 'ACTIVE',
      },
    })

    const otherItems = await inventoryRepository.findReadyMadeJewellery({ companyId: otherCompany.id })
    assert.equal(otherItems.length, 0, 'Tenant B must see 0 items from Tenant A')

    await prisma.company.deleteMany({ where: { id: otherCompany.id } })
  })

  // ─── STEP 11: Select from Existing Product Master (No Duplicate Product Created) ──
  await t.test('11. Inward Stock Selecting Existing Product Master Reuses Master Without Duplicate Error', async () => {
    // 11.1 First receipt of an existing product master created in Step 1
    const receipt1 = await inventoryRepository.createReadyMadeJewellery(
      {
        productId: createdGoldProduct.id,
        sku: createdGoldProduct.sku,
        name: createdGoldProduct.name,
        productType: 'Gold Necklace',
        productCategory: 'Gold Jewellery',
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 25.5,
        netWeight: 25.0,
        supplierId: supplier.id,
        supplierName: supplier.name,
        purchaseInvoiceNo: `SUP-INV-CATALOG-1-${timestamp}`,
        quantity: 1,
        unitCost: 150000,
        sellingPrice: 185000,
        warehouseId: warehouse.id,
      },
      company.id,
      branch.id
    )

    assert.equal(receipt1.success, true)
    assert.equal(receipt1.items.length, 1)
    const item1 = receipt1.items[0]
    assert.equal(item1.productId, createdGoldProduct.id)
    assert.equal(item1.productSku, createdGoldProduct.sku)
    assert.match(item1.barcode, /^JWL-\d{6}$/)
    assert.equal(item1.sku, `${createdGoldProduct.sku}-${item1.barcode}`)

    // 11.2 Verify Product table count has NOT increased (same Product Master reused)
    const productsCount = await prisma.product.count({
      where: { companyId: company.id, sku: createdGoldProduct.sku },
    })
    assert.equal(productsCount, 1, 'Product Master record must not be duplicated')

    // 11.3 Second receipt of that SAME product master on a different invoice
    const receipt2 = await inventoryRepository.createReadyMadeJewellery(
      {
        productId: createdGoldProduct.id,
        sku: createdGoldProduct.sku,
        name: createdGoldProduct.name,
        productType: 'Gold Necklace',
        productCategory: 'Gold Jewellery',
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 26.0,
        netWeight: 25.5,
        supplierId: supplier.id,
        supplierName: supplier.name,
        purchaseInvoiceNo: `SUP-INV-CATALOG-2-${timestamp}`,
        quantity: 1,
        unitCost: 152000,
        sellingPrice: 188000,
        warehouseId: warehouse.id,
      },
      company.id,
      branch.id
    )

    assert.equal(receipt2.success, true)
    assert.equal(receipt2.items.length, 1)
    const item2 = receipt2.items[0]
    assert.equal(item2.productId, createdGoldProduct.id)
    assert.notEqual(item1.id, item2.id, 'Distinct inventory item generated')
    assert.notEqual(item1.barcode, item2.barcode, 'Distinct sequential barcode generated')
    assert.notEqual(item1.sku, item2.sku, 'Distinct piece SKU generated without duplicate constraint errors')
  })

  // ─── STEP 12: Multi-Quantity Inward of Existing Product Master ────────────
  await t.test('12. Multi-Quantity Inward of Existing Product Master Creates N Pieces Linked to Same Master', async () => {
    const multiQtyResult = await inventoryRepository.createReadyMadeJewellery(
      {
        productId: createdGoldProduct.id,
        sku: createdGoldProduct.sku,
        name: createdGoldProduct.name,
        productType: 'Gold Necklace',
        productCategory: 'Gold Jewellery',
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 25.0,
        netWeight: 24.5,
        supplierId: supplier.id,
        supplierName: supplier.name,
        purchaseInvoiceNo: `SUP-INV-CATALOG-MULTI-${timestamp}`,
        quantity: 3,
        unitCost: 148000,
        sellingPrice: 182000,
        warehouseId: warehouse.id,
      },
      company.id,
      branch.id
    )

    assert.equal(multiQtyResult.success, true)
    assert.equal(multiQtyResult.items.length, 3)

    const barcodes = multiQtyResult.items.map((it: any) => it.barcode)
    const pieceSkus = multiQtyResult.items.map((it: any) => it.sku)
    assert.equal(new Set(barcodes).size, 3, 'All 3 items receive distinct barcodes')
    assert.equal(new Set(pieceSkus).size, 3, 'All 3 items receive distinct piece SKUs')

    for (const piece of multiQtyResult.items) {
      assert.equal(piece.productId, createdGoldProduct.id, 'Linked to the same Product Master')
      assert.equal(piece.status, 'IN_STOCK')
    }

    // Verify stock balance for this product is appropriately updated
    const balance = await prisma.stockBalance.findFirst({
      where: { companyId: company.id, productId: createdGoldProduct.id, warehouseId: warehouse.id },
    })
    assert.ok(balance)
    assert.equal(Number(balance.quantityOnHand), 5, '1 + 1 + 3 = 5 pieces on hand')
  })

  // ─── STEP 13: Unique HUID Enforcement ─────────────────────────────────────
  await t.test('13. Unique HUID Prevents Registering Duplicate Hallmarks', async () => {
    // Inward first piece with unique HUID
    const huidTest = await inventoryRepository.createReadyMadeJewellery(
      {
        name: '22K Hallmarked Gold Bangle',
        productType: 'Gold Bangles',
        productCategory: 'Gold Jewellery',
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 18.0,
        netWeight: 18.0,
        sku: `SKU-HUID-TEST-${timestamp}`,
        supplierId: supplier.id,
        purchaseInvoiceNo: `SUP-INV-HUID-1-${timestamp}`,
        quantity: 1,
        unitCost: 110000,
        sellingPrice: 135000,
        warehouseId: warehouse.id,
        huid: 'HD9999',
      },
      company.id,
      branch.id
    )
    assert.equal(huidTest.success, true)

    // Attempting to inward a second piece with the same HUID must be rejected
    await assert.rejects(
      async () => {
        await inventoryRepository.createReadyMadeJewellery(
          {
            name: '22K Hallmarked Gold Kada',
            productType: 'Gold Bangles',
            productCategory: 'Gold Jewellery',
            metalType: 'GOLD',
            purity: '22K',
            grossWeight: 20.0,
            netWeight: 20.0,
            sku: `SKU-HUID-DUP-${timestamp}`,
            supplierId: supplier.id,
            purchaseInvoiceNo: `SUP-INV-HUID-2-${timestamp}`,
            quantity: 1,
            unitCost: 120000,
            sellingPrice: 145000,
            warehouseId: warehouse.id,
            huid: 'HD9999',
          },
          company.id,
          branch.id
        )
      },
      (err: any) => {
        assert.equal(err.name, 'ConflictError')
        assert.match(err.message, /HD9999/)
        assert.match(err.message, /already registered/)
        return true
      }
    )
  })

  // ─── TEARDOWN ─────────────────────────────────────────────────────────────
  await prisma.stoneGemLedgerReference.deleteMany({ where: { companyId: company.id } })
  await prisma.inventoryLedger.deleteMany({ where: { companyId: company.id } })
  await prisma.salesReturnItem.deleteMany({ where: { salesReturn: { companyId: company.id } } })
  await prisma.salesReturn.deleteMany({ where: { companyId: company.id } })
  await prisma.salesPayment.deleteMany({ where: { companyId: company.id } })
  await prisma.salesInvoiceItem.deleteMany({ where: { salesInvoice: { companyId: company.id } } })
  await prisma.salesInvoice.deleteMany({ where: { companyId: company.id } })
  await prisma.customerLedger.deleteMany({ where: { companyId: company.id } })
  await prisma.tag.deleteMany({ where: { companyId: company.id } })
  await prisma.stockBalance.deleteMany({ where: { companyId: company.id } })
  await prisma.inventoryItem.deleteMany({ where: { companyId: company.id } })
  await prisma.product.deleteMany({ where: { companyId: company.id } })
  await prisma.productCategory.deleteMany({ where: { companyId: company.id } })
  await prisma.warehouse.deleteMany({ where: { companyId: company.id } })
  await prisma.supplier.deleteMany({ where: { companyId: company.id } })
  await prisma.customer.deleteMany({ where: { companyId: company.id } })
  await prisma.branch.deleteMany({ where: { companyId: company.id } })
  await (prisma as any).inventoryItemCodeReservation?.deleteMany({ where: { companyId: company.id } })
  await (prisma as any).inventoryItemCodeCounter?.deleteMany({ where: { companyId: company.id } })
  await (prisma as any).tagCounter?.deleteMany({ where: { companyId: company.id } })
  await prisma.journalLine.deleteMany({ where: { journalEntry: { companyId: company.id } } })
  await prisma.journalEntry.deleteMany({ where: { companyId: company.id } })
  await prisma.accountMapping.deleteMany({ where: { companyId: company.id } })
  await prisma.account.deleteMany({ where: { companyId: company.id } })
  await prisma.company.deleteMany({ where: { id: company.id } })
})
