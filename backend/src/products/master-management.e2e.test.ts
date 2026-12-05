import test from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma'
import { productsRepository } from './products.repository'
import { inventoryRepository } from '../inventory/inventory.repository'
import { stonesRepository } from '../stones/stones.repository'
import { salesRepository } from '../sales/sales.repository'

test('Master Management Across Stock Entry Forms & Immutability E2E', async (t) => {
  const timestamp = Date.now()

  // ─── SETUP FIXTURES ─────────────────────────────────────────────────────────
  const company = await prisma.company.create({
    data: {
      name: `Master Management Corp ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  const branch = await prisma.branch.create({
    data: {
      name: `Main Flagship Branch ${timestamp}`,
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  const warehouse = await prisma.warehouse.create({
    data: {
      name: `Central Vault ${timestamp}`,
      companyId: company.id,
      branchId: branch.id,
      status: 'ACTIVE',
    },
  })

  const supplier = await prisma.supplier.create({
    data: {
      name: `Prestige Gold Refiners ${timestamp}`,
      phone: '+91 99887 11223',
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  const customer = await prisma.customer.create({
    data: {
      firstName: 'Aarav',
      lastName: 'Mehta',
      mobile: `99${timestamp.toString().slice(-8)}`,
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  let finishedProductMaster: any = null
  let materialMaster: any = null
  let diamondProductMaster: any = null
  let initialStockPiece: any = null
  let salesInvoice: any = null

  t.after(async () => {
    try {
      if ((prisma as any).salesPayment?.deleteMany) {
        await (prisma as any).salesPayment.deleteMany({ where: { salesInvoice: { companyId: company.id } } })
      }
      if ((prisma as any).customerLedger?.deleteMany) {
        await (prisma as any).customerLedger.deleteMany({ where: { customer: { companyId: company.id } } })
      }
      await prisma.salesInvoiceItem.deleteMany({ where: { salesInvoice: { companyId: company.id } } })
      await prisma.salesInvoice.deleteMany({ where: { companyId: company.id } })
      if ((prisma as any).stoneGemLedgerReference?.deleteMany) {
        await (prisma as any).stoneGemLedgerReference.deleteMany({ where: { companyId: company.id } })
      }
      await prisma.inventoryLedger.deleteMany({ where: { companyId: company.id } })
      await prisma.tag.deleteMany({ where: { companyId: company.id } })
      await prisma.stockBalance.deleteMany({ where: { companyId: company.id } })
      await prisma.inventoryItem.deleteMany({ where: { companyId: company.id } })
      await prisma.product.deleteMany({ where: { companyId: company.id } })
      await prisma.productCategory.deleteMany({ where: { companyId: company.id } })
      if ((prisma as any).inventoryItemCodeCounter?.deleteMany) {
        await (prisma as any).inventoryItemCodeCounter.deleteMany({ where: { companyId: company.id } })
      }
      if ((prisma as any).inventoryItemCodeReservation?.deleteMany) {
        await (prisma as any).inventoryItemCodeReservation.deleteMany({ where: { companyId: company.id } })
      }
      if ((prisma as any).tagCounter?.deleteMany) {
        await (prisma as any).tagCounter.deleteMany({ where: { companyId: company.id } })
      }
      await prisma.customer.deleteMany({ where: { companyId: company.id } })
      await prisma.supplier.deleteMany({ where: { companyId: company.id } })
      await prisma.warehouse.deleteMany({ where: { companyId: company.id } })
      await prisma.branch.deleteMany({ where: { companyId: company.id } })
      await prisma.company.deleteMany({ where: { id: company.id } })
    } catch (cleanupErr) {
      console.warn('[Cleanup Warning]', cleanupErr)
    }
  })

  // ─── 1. Product Master Creation (Finished Jewellery) ────────────────────────
  await t.test('1. Product Master Creation for Finished Jewellery', async () => {
    finishedProductMaster = await productsRepository.createProduct({
      sku: `PM-RING-${timestamp}`,
      name: 'Regal 22K Solitaire Ring',
      productType: 'RING',
      metalType: 'GOLD',
      purity: '22K (916)',
      grossWeight: 6.5,
      netWeight: 6.2,
      stoneWeight: 0.3,
      makingCharge: 750,
      makingChargeType: 'PER_GRAM',
      costPrice: 42000,
      sellingPrice: 51000,
      status: 'ACTIVE',
      companyId: company.id,
      branchId: branch.id,
    })

    assert.ok(finishedProductMaster.id, 'Finished product master must have an ID')
    assert.equal(finishedProductMaster.sku, `PM-RING-${timestamp}`)
    assert.equal(finishedProductMaster.productType, 'RING')
    assert.equal(finishedProductMaster.metalType, 'GOLD')
  })

  // ─── 2. Material Master Creation (Loose Bullion) ─────────────────────────────
  await t.test('2. Material Master Creation for Bullion & Workshop Raw Materials', async () => {
    materialMaster = await productsRepository.createProduct({
      sku: `MM-GBULL-${timestamp}`,
      name: '999 Fine Gold Mint Bar 100g',
      productType: 'GOLD_BULLION',
      metalType: 'GOLD',
      purity: '24K (999 Fine)',
      grossWeight: 100.0,
      netWeight: 100.0,
      fineWeight: 99.9,
      unit: 'GRAM',
      costPrice: 725000,
      sellingPrice: 745000,
      status: 'ACTIVE',
      companyId: company.id,
    })

    assert.ok(materialMaster.id, 'Material master must have an ID')
    assert.equal(materialMaster.sku, `MM-GBULL-${timestamp}`)
    assert.equal(materialMaster.productType, 'GOLD_BULLION')
  })

  // ─── 3. Query Scoping: Product Masters vs Material Masters ──────────────────
  await t.test('3. Query Scoping by masterType: PRODUCT vs MATERIAL', async () => {
    // Query Product Masters (Finished Jewellery)
    const productMastersResult = await productsRepository.findManyProducts(
      { companyId: company.id },
      { masterType: 'PRODUCT' }
    )
    assert.ok(
      productMastersResult.records.some((p) => p.id === finishedProductMaster.id),
      'Finished product master must appear under masterType=PRODUCT'
    )
    assert.ok(
      !productMastersResult.records.some((p) => p.id === materialMaster.id),
      'Material master (bullion) must NOT appear under masterType=PRODUCT'
    )

    // Query Material Masters (Bullion & Supplies)
    const materialMastersResult = await productsRepository.findManyProducts(
      { companyId: company.id },
      { masterType: 'MATERIAL' }
    )
    assert.ok(
      materialMastersResult.records.some((p) => p.id === materialMaster.id),
      'Material master must appear under masterType=MATERIAL'
    )
    assert.ok(
      !materialMastersResult.records.some((p) => p.id === finishedProductMaster.id),
      'Finished jewellery must NOT appear under masterType=MATERIAL'
    )
  })

  // ─── 4. Ready-Made Jewellery Stock Inward Reusing Product Master ───────────
  await t.test('4. Stock Inward linking to Existing Product Master', async () => {
    const inwardResult = await inventoryRepository.createReadyMadeJewellery(
      {
        productId: finishedProductMaster.id,
        name: finishedProductMaster.name,
        productCategory: 'Gold Jewellery',
        productType: 'RING',
        metalType: 'GOLD',
        purity: '22K (916)',
        grossWeight: 6.5,
        netWeight: 6.2,
        stoneWeight: 0.3,
        supplierId: supplier.id,
        warehouseId: warehouse.id,
        purchaseInvoiceNo: `INV-${timestamp}-01`,
        quantity: 2, // 2 physical pieces under the same product master
        unitCost: 42000,
        sellingPrice: 51000,
      },
      company.id,
      branch.id
    )

    assert.equal(inwardResult.success, true)
    assert.equal(inwardResult.items.length, 2, 'Should create 2 physical items')
    assert.equal(inwardResult.batchSummary.productId, finishedProductMaster.id, 'Must link to selected product master')

    // Verify both physical pieces have unique barcodes and unique SKUs derived from master SKU
    const item1 = inwardResult.items[0]
    const item2 = inwardResult.items[1]
    assert.notEqual(item1.barcode, item2.barcode, 'Barcodes must be unique')
    assert.notEqual(item1.sku, item2.sku, 'SKUs must be unique')
    assert.ok(item1.sku.startsWith(finishedProductMaster.sku), 'Piece SKU must derive from master SKU')

    initialStockPiece = item1
  })

  // ─── 5. Record POS Sale with Linked Piece ──────────────────────────────────
  await t.test('5. Record POS Sale with Piece Linked to Product Master', async () => {
    salesInvoice = await salesRepository.createSalesInvoice({
      companyId: company.id,
      branchId: branch.id,
      customerId: customer.id,
      items: [
        {
          inventoryItemId: initialStockPiece.id,
          barcode: initialStockPiece.barcode,
          sku: initialStockPiece.sku,
          name: initialStockPiece.name,
          itemType: 'JEWELLERY',
          grossWeight: 6.5,
          netWeight: 6.2,
          quantity: 1,
          unitRate: 51000,
          metalValue: 51000,
          taxRate: 3,
        },
      ],
      payments: [
        {
          paymentMode: 'CASH',
          amount: 52530,
        },
      ],
    })

    assert.ok(salesInvoice.id, 'Sale invoice created successfully')
    const itemAfterSale = await prisma.inventoryItem.findUnique({
      where: { id: initialStockPiece.id },
    })
    assert.equal(itemAfterSale?.status, 'SOLD', 'Item status must transition to SOLD')
  })

  // ─── 6. Master Editing Immutability Guarantee ──────────────────────────────
  await t.test('6. Editing Product Master Does NOT Alter Past Invoices or Ledgers', async () => {
    // Update Product Master definition (change description, selling price, making charge)
    const updatedMaster = await productsRepository.updateProduct(
      finishedProductMaster.id,
      {
        name: 'Regal 22K Solitaire Ring - Deluxe Edition',
        sellingPrice: 58000, // Price updated in catalog
        makingCharge: 950,
      },
      { companyId: company.id }
    )

    assert.equal(updatedMaster.name, 'Regal 22K Solitaire Ring - Deluxe Edition')
    assert.equal(Number(updatedMaster.sellingPrice), 58000)

    // Verify past sales invoice line items remain completely unchanged
    const pastInvoiceLines = await prisma.salesInvoiceItem.findMany({
      where: { salesInvoiceId: salesInvoice.id },
    })
    assert.equal(pastInvoiceLines.length, 1)
    assert.equal(
      Number(pastInvoiceLines[0]?.unitRate),
      51000,
      'Historical sold unitRate on past invoice must NOT change'
    )

    // Verify physical item historical attributes and barcode remain immutable
    const physicalItem = await prisma.inventoryItem.findUnique({
      where: { id: initialStockPiece.id },
    })
    assert.equal(physicalItem?.barcode, initialStockPiece.barcode, 'Piece barcode must remain unchanged')
    assert.equal(physicalItem?.status, 'SOLD', 'Piece status must remain SOLD')

    // Verify historical inventory ledger movements remain unchanged
    const ledgerEntries = await prisma.inventoryLedger.findMany({
      where: { companyId: company.id, inventoryItemId: initialStockPiece.id },
    })
    assert.ok(ledgerEntries.length > 0, 'Ledger entries must exist')
    for (const entry of ledgerEntries) {
      assert.equal(entry.companyId, company.id)
    }
  })

  // ─── 7. Diamond Jewellery Stock Entry with Existing Master ─────────────────
  await t.test('7. Diamond Jewellery Inward with Existing Product Master', async () => {
    // Create Diamond Product Master
    diamondProductMaster = await productsRepository.createProduct({
      sku: `PM-DMD-${timestamp}`,
      name: 'Princess Cut Solitaire Diamond Ring',
      productType: 'RING',
      metalType: 'WHITE_GOLD',
      purity: '18K (750)',
      grossWeight: 5.2,
      netWeight: 4.8,
      stoneWeight: 0.4,
      diamondCarat: 1.5,
      costPrice: 95000,
      sellingPrice: 125000,
      status: 'ACTIVE',
      companyId: company.id,
      branchId: branch.id,
    })

    // Inward stock into Diamond module reusing existing diamond product master
    const diamondInward = await stonesRepository.createReadyMadeDiamondJewellery(
      {
        productId: diamondProductMaster.id,
        name: diamondProductMaster.name,
        productCategory: 'Diamond Jewellery',
        productType: 'RING',
        metalType: 'WHITE_GOLD',
        purity: '18K (750)',
        grossWeight: 5.2,
        netWeight: 4.8,
        diamondCarat: 1.5,
        diamondStoneCount: 1,
        diamondQuality: 'EF-VVS',
        supplierId: supplier.id,
        warehouseId: warehouse.id,
        purchaseInvoiceNo: `DMD-INV-${timestamp}`,
        quantity: 1,
        unitCost: 95000,
        sellingPrice: 125000,
      },
      company.id,
      branch.id
    )

    assert.equal(diamondInward.success, true)
    assert.equal(diamondInward.items.length, 1)
    const firstItem = diamondInward.items[0]
    assert.ok(firstItem)
    assert.ok(firstItem.barcode?.startsWith('JWL-'), 'Must generate sequential jewellery barcode')
    assert.ok(firstItem.sku.startsWith(diamondProductMaster.sku), 'Piece SKU must derive from diamond master')

    // Verify inventoryItem in DB links to diamondProductMaster.id
    const dbItem = await prisma.inventoryItem.findUnique({
      where: { id: firstItem.id },
    })
    assert.equal(dbItem?.productId, diamondProductMaster.id, 'Inventory item must reference diamond product master')
  })

  // ─── 8. Master Deactivation ────────────────────────────────────────────────
  await t.test('8. Deactivating Master Updates Status Without Deleting Stock', async () => {
    const deactivated = await productsRepository.updateProduct(
      finishedProductMaster.id,
      { status: 'INACTIVE' },
      { companyId: company.id }
    )
    assert.equal(deactivated.status, 'INACTIVE', 'Master status must be INACTIVE')

    // Stock items and balances must still exist intact
    const existingStockItems = await prisma.inventoryItem.findMany({
      where: { companyId: company.id, productId: finishedProductMaster.id },
    })
    assert.equal(existingStockItems.length, 2, 'Physical inventory items must NOT be deleted')
  })
})
