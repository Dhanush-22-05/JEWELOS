import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'path'
import dotenv from 'dotenv'
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

import { prisma } from '../lib/prisma'
import { StonesRepository } from './stones.repository'
import { TagsRepository } from '../tags/tags.repository'
import { SalesRepository } from '../sales/sales.repository'

test('Ready-Made Diamond Jewellery (Finished Goods): End-to-End Workflow Suite', async (t) => {
  try {
    await prisma.$queryRaw`SELECT 1`
  } catch (err: any) {
    t.skip(`Skipping live database test: PostgreSQL server is not reachable at 127.0.0.1:5432 (${err.message})`)
    return
  }

  const stonesRepo = new StonesRepository()
  const tagsRepo = new TagsRepository()
  const salesRepo = new SalesRepository()

  const timestamp = Date.now()

  // 1. Setup isolated test tenant & master fixtures
  const company = await prisma.company.create({
    data: {
      name: `ReadyMade Diamond Test Co ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  const branch = await prisma.branch.create({
    data: {
      name: `ReadyMade Diamond Branch ${timestamp}`,
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  const warehouse = await prisma.warehouse.create({
    data: {
      name: `Main Finished Goods Vault ${timestamp}`,
      companyId: company.id,
      branchId: branch.id,
      status: 'ACTIVE',
    },
  })

  const customer = await prisma.customer.create({
    data: {
      firstName: 'Luxury',
      lastName: 'Customer',
      mobile: `98${Math.floor(10000000 + Math.random() * 90000000)}`,
      companyId: company.id,
    },
  })

  const supplier = await prisma.supplier.create({
    data: {
      name: `Mumbai Diamond Atelier ${timestamp}`,
      phone: `93${Math.floor(10000000 + Math.random() * 90000000)}`,
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  let singleRingResult: any = null
  let multiNecklaceResult: any = null
  let salesInvoice: any = null

  // ─── STEP 1: Single Finished Diamond Ring Stock Entry ─────────────────────
  await t.test('1. Stock Inward of 1 Finished Diamond Engagement Ring', async () => {
    singleRingResult = await stonesRepo.createReadyMadeDiamondJewellery(
      {
        productCategory: 'Diamond Jewellery',
        productType: 'RING',
        name: 'Solitaire Diamond Engagement Ring',
        designName: 'Royal Floral Solitaire',
        brand: 'JewelOS Signature',
        description: 'Micro-pavé halo setting with 18K yellow gold.',
        metalType: 'GOLD',
        purity: '18K (750)',
        grossWeight: 4.85,
        netWeight: 4.6,
        diamondCarat: 1.25,
        diamondStoneCount: 1,
        diamondQuality: 'EF-VVS (Superior Brilliance)',
        certificateIssuer: 'IGI',
        certificateNumber: `IGI-${timestamp}-R1`,
        supplierId: supplier.id,
        supplierName: supplier.name,
        purchaseInvoiceNo: `SUP-INV-${timestamp}-01`,
        purchaseDate: new Date().toISOString().split('T')[0],
        warehouseId: warehouse.id,
        quantity: 1,
        unitCost: 85000,
        sellingPrice: 115000,
      },
      company.id,
      branch.id
    )

    assert.ok(singleRingResult, 'Single ring inward result returned')
    assert.equal(singleRingResult.success, true)
    assert.equal(singleRingResult.batchSummary.totalQuantity, 1)
    assert.equal(singleRingResult.batchSummary.totalPurchaseValue, 85000)
    assert.equal(singleRingResult.items.length, 1)

    const ring = singleRingResult.items[0]
    assert.ok(ring.id, 'Inventory item ID generated')
    assert.ok(ring.barcode, 'Barcode generated')
    assert.match(ring.barcode, /^JWL-\d+$/, 'Barcode follows JWL- sequential numbering')
    assert.equal(ring.productType, 'RING')
    assert.equal(ring.costPrice, 85000)
    assert.equal(ring.sellingPrice, 115000)
    assert.equal(ring.status, 'IN_STOCK')

    // Verify InventoryItem in PostgreSQL database
    const dbItem = await prisma.inventoryItem.findUnique({
      where: { id: ring.id },
    })
    assert.ok(dbItem, 'InventoryItem found in PostgreSQL database')
    assert.equal(dbItem?.itemType, 'JEWELLERY', 'Item type must be JEWELLERY (finished good, not loose stone)')
    assert.equal(dbItem?.status, 'IN_STOCK')
    assert.equal(Number(dbItem?.grossWeight), 4.85)
    assert.equal(Number(dbItem?.netWeight), 4.6)
    assert.equal(Number(dbItem?.costPrice), 85000)
    assert.equal(Number(dbItem?.sellingPrice), 115000)

    // Verify Tag record was created and in stock
    const dbTag = await prisma.tag.findFirst({
      where: { companyId: company.id, tagNumber: ring.barcode },
    })
    assert.ok(dbTag, 'Tag record created in database')
    assert.equal(dbTag?.status, 'IN_STOCK')
    assert.equal(dbTag?.inventoryItemId, ring.id)

    // Verify InventoryLedger entry
    const ledgerEntry = await prisma.inventoryLedger.findFirst({
      where: { companyId: company.id, inventoryItemId: ring.id },
    })
    assert.ok(ledgerEntry, 'Inventory ledger entry created')
    assert.ok(['RECEIPT', 'PURCHASE'].includes(ledgerEntry?.movementType || ''))
    assert.equal(Number(ledgerEntry?.quantity), 1)

    // Verify StoneGemLedgerReference entry for diamond carat auditing
    const stoneLedger = await prisma.stoneGemLedgerReference.findFirst({
      where: { companyId: company.id, stoneType: 'DIAMOND', referenceId: ring.id },
    })
    assert.ok(stoneLedger, 'Stone gem ledger reference created')
    assert.equal(stoneLedger?.transactionType, 'DIAMOND_RECEIPT')
    assert.equal(Number(stoneLedger?.creditCarat), 1.25)
  })

  // ─── STEP 2: Batch Inward of Multiple Finished Pieces ─────────────────────
  await t.test('2. Batch Inward of 3 Ready-Made Finished Diamond Necklaces', async () => {
    multiNecklaceResult = await stonesRepo.createReadyMadeDiamondJewellery(
      {
        productCategory: 'Diamond Jewellery',
        productType: 'NECKLACE',
        name: 'Cascade Diamond Tennis Necklace',
        designName: 'Royal Riviera Choker',
        metalType: 'WHITE_GOLD',
        purity: '18K (750)',
        grossWeight: 24.5,
        netWeight: 23.5,
        diamondCarat: 5.0,
        diamondStoneCount: 45,
        diamondQuality: 'GH-VS (High Commercial)',
        certificateIssuer: 'IGI',
        certificateNumber: `IGI-${timestamp}-NK`,
        supplierId: supplier.id,
        supplierName: supplier.name,
        purchaseInvoiceNo: `SUP-INV-${timestamp}-02`,
        purchaseDate: new Date().toISOString().split('T')[0],
        warehouseId: warehouse.id,
        quantity: 3, // Batch of 3 necklaces
        unitCost: 320000,
        sellingPrice: 450000,
      },
      company.id,
      branch.id
    )

    assert.ok(multiNecklaceResult)
    assert.equal(multiNecklaceResult.success, true)
    assert.equal(multiNecklaceResult.batchSummary.totalQuantity, 3)
    assert.equal(multiNecklaceResult.batchSummary.totalPurchaseValue, 960000)
    assert.equal(multiNecklaceResult.items.length, 3)

    // Verify each piece has a unique barcode
    const barcodes = multiNecklaceResult.items.map((i: any) => i.barcode)
    const uniqueBarcodes = new Set(barcodes)
    assert.equal(uniqueBarcodes.size, 3, 'All 3 necklaces must have distinct sequential barcodes')

    // Verify 3 distinct active Tag records exist
    const tags = await prisma.tag.findMany({
      where: { companyId: company.id, tagNumber: { in: barcodes } },
    })
    assert.equal(tags.length, 3, '3 Tag records must exist in database')
    tags.forEach((t) => assert.equal(t.status, 'IN_STOCK'))
  })

  // ─── STEP 3: Receive Diverse Article Types ────────────────────────────────
  await t.test('3. Stock Inward of Diverse Article Types (Earrings, Bracelet, Pendant)', async () => {
    const articles = [
      { type: 'EARRINGS', name: 'Diamond Halo Stud Earrings', gross: 3.2, net: 3.0, carats: 1.0, cost: 45000, sell: 65000 },
      { type: 'BRACELET', name: 'Diamond Tennis Bracelet', gross: 14.0, net: 13.2, carats: 4.0, cost: 210000, sell: 290000 },
      { type: 'PENDANT', name: 'Solitaire Heart Diamond Pendant', gross: 2.5, net: 2.3, carats: 0.8, cost: 38000, sell: 55000 },
      { type: 'BANGLES', name: 'Diamond Eternity Bangles', gross: 32.0, net: 30.0, carats: 8.5, cost: 450000, sell: 620000 },
      { type: 'CHAIN', name: 'Diamond Link Chain', gross: 18.0, net: 17.5, carats: 2.5, cost: 140000, sell: 195000 },
    ]

    for (const [idx, art] of articles.entries()) {
      const res = await stonesRepo.createReadyMadeDiamondJewellery(
        {
          productType: art.type,
          name: art.name,
          metalType: 'GOLD',
          purity: '18K (750)',
          grossWeight: art.gross,
          netWeight: art.net,
          diamondCarat: art.carats,
          quantity: 1,
          unitCost: art.cost,
          sellingPrice: art.sell,
          supplierId: supplier.id,
          purchaseInvoiceNo: `SUP-INV-${timestamp}-ART-${idx}`,
        },
        company.id,
        branch.id
      )
      assert.equal(res.success, true)
      assert.ok(res.items && res.items.length > 0)
      assert.equal(res.items![0]!.productType, art.type)
    }

    // Verify querying by productType filter
    const earringsList = await stonesRepo.findReadyMadeDiamondJewellery(
      { companyId: company.id },
      { productType: 'EARRINGS' }
    )
    assert.ok(earringsList.length >= 1, 'Earrings found in query filter')
    assert.equal(earringsList[0].productType, 'EARRINGS')
  })

  // ─── STEP 4: Anti-Duplicate Submission Guard ──────────────────────────────
  await t.test('4. Anti-Duplicate Inward Submission Guard', async () => {
    const ring = singleRingResult.items[0]

    // Attempting to submit duplicate SKU + purchaseInvoiceNo should fail
    await assert.rejects(
      async () => {
        await stonesRepo.createReadyMadeDiamondJewellery(
          {
            sku: ring.sku,
            productType: 'RING',
            name: ring.name,
            metalType: 'GOLD',
            purity: '18K (750)',
            grossWeight: 4.85,
            netWeight: 4.6,
            diamondCarat: 1.25,
            quantity: 1,
            unitCost: 85000,
            sellingPrice: 115000,
            supplierId: supplier.id,
            purchaseInvoiceNo: `SUP-INV-${timestamp}-01`, // Identical invoice
          },
          company.id,
          branch.id
        )
      },
      /already received|Duplicate/i,
      'Must reject duplicate submission of same SKU and invoice'
    )
  })

  // ─── STEP 5: Direct POS Barcode Scan & Resolution ─────────────────────────
  await t.test('5. Direct POS Item Resolution by Barcode & SKU', async () => {
    const ring = singleRingResult.items[0]

    const resolved = await tagsRepo.resolveTagOrItem(ring.barcode, company.id, branch.id)
    assert.ok(resolved, 'Item resolved via POS scanner')
    assert.equal(resolved.isEligibleForSale, true, 'Ready-made finished jewellery is immediately eligible for POS sale')
    assert.equal(resolved.inventoryItem?.itemType, 'JEWELLERY', 'Item type is JEWELLERY')
    assert.equal(resolved.tag?.tagNumber, ring.barcode)
    assert.equal(Number(resolved.inventoryItem?.grossWeight), 4.85)
    assert.equal(Number(resolved.inventoryItem?.netWeight), 4.6)
    assert.equal(Number(resolved.inventoryItem?.sellingPrice), 115000)
  })

  // ─── STEP 6: Direct POS Sale Execution without Production Order ───────────
  await t.test('6. Direct POS Sale Execution and Stock Deduction', async () => {
    const ring = singleRingResult.items[0]

    salesInvoice = await salesRepo.createSalesInvoice({
      companyId: company.id,
      branchId: branch.id,
      customerId: customer.id,
      items: [
        {
          inventoryItemId: ring.id,
          barcode: ring.barcode,
          sku: ring.sku,
          name: ring.name,
          itemType: 'JEWELLERY',
          grossWeight: 4.85,
          netWeight: 4.6,
          quantity: 1,
          unitRate: 115000,
          taxRate: 3,
        },
      ],
      payments: [
        {
          paymentMode: 'CASH',
          amount: 118450,
        },
      ],
    })

    assert.ok(salesInvoice.id, 'Sales invoice created')

    // Verify InventoryItem is marked as SOLD
    const soldItem = await prisma.inventoryItem.findUnique({
      where: { id: ring.id },
    })
    assert.equal(soldItem?.status, 'SOLD', 'InventoryItem status transitions to SOLD')

    // Verify Tag is marked as SOLD
    const soldTag = await prisma.tag.findFirst({
      where: { companyId: company.id, tagNumber: ring.barcode },
    })
    assert.equal(soldTag?.status, 'SOLD', 'Tag status transitions to SOLD')
  })

  // ─── STEP 7: Prevent Duplicate Selling of Sold Piece ──────────────────────
  await t.test('7. Enforce Anti-Duplicate Selling of Sold Ready-Made Piece', async () => {
    const ring = singleRingResult.items[0]

    const posCheck = await tagsRepo.resolveTagOrItem(ring.barcode, company.id, branch.id)
    assert.ok(posCheck)
    assert.equal(posCheck.isEligibleForSale, false, 'Sold jewellery piece is NOT eligible for sale')
    assert.match(posCheck.ineligibilityReason || '', /SOLD/i, 'Reason indicates SOLD')

    // Attempting to sell again must fail
    await assert.rejects(
      async () => {
        await salesRepo.createSalesInvoice({
          companyId: company.id,
          branchId: branch.id,
          customerId: customer.id,
          items: [
            {
              inventoryItemId: ring.id,
              barcode: ring.barcode,
              sku: ring.sku,
              name: ring.name,
              itemType: 'JEWELLERY',
              quantity: 1,
              unitRate: 115000,
            },
          ],
          payments: [],
        })
      },
      /no longer available for sale|SOLD/i,
      'Must reject double selling of sold ready-made jewellery piece'
    )
  })

  // ─── STEP 8: Sales Return & Stock Restoration ─────────────────────────────
  await t.test('8. POS Sales Return & Complete Stock Restoration', async () => {
    const ring = singleRingResult.items[0]

    const invoiceItem = await prisma.salesInvoiceItem.findFirst({
      where: { salesInvoiceId: salesInvoice.id },
    })
    assert.ok(invoiceItem, 'Invoice item found')

    const salesReturn = await salesRepo.createSalesReturn({
      companyId: company.id,
      branchId: branch.id,
      salesInvoiceId: salesInvoice.id,
      customerId: customer.id,
      reason: 'Customer size exchange',
      items: [
        {
          salesInvoiceItemId: invoiceItem.id,
          quantity: 1,
          grossWeight: 4.85,
          unitPrice: 118450,
        },
      ],
    })

    assert.ok(salesReturn.id, 'Sales return created')

    // Verify InventoryItem reverted to IN_STOCK
    const restoredItem = await prisma.inventoryItem.findUnique({
      where: { id: ring.id },
    })
    assert.equal(restoredItem?.status, 'IN_STOCK', 'InventoryItem status must revert to IN_STOCK')

    // Verify Tag reverted to IN_STOCK
    const restoredTag = await prisma.tag.findFirst({
      where: { companyId: company.id, tagNumber: ring.barcode },
    })
    assert.equal(restoredTag?.status, 'IN_STOCK', 'Tag status must revert to IN_STOCK')

    // Verify item is once again eligible for sale at POS
    const posAfterReturn = await tagsRepo.resolveTagOrItem(ring.barcode, company.id, branch.id)
    assert.ok(posAfterReturn)
    assert.equal(posAfterReturn.isEligibleForSale, true, 'Item is again eligible for sale after return')
  })

  // ─── STEP 9: Multi-Tenant Isolation Verification ──────────────────────────
  await t.test('9. Multi-Tenant Company Isolation', async () => {
    const otherCompany = await prisma.company.create({
      data: {
        name: `Isolated Tenant ${timestamp}`,
        status: 'ACTIVE',
      },
    })

    const otherItems = await stonesRepo.findReadyMadeDiamondJewellery({ companyId: otherCompany.id })
    assert.equal(otherItems.length, 0, 'Other company must not see tenant A items')

    await prisma.company.deleteMany({ where: { id: otherCompany.id } })
  })

  // ─── TEARDOWN: Clean up test tenant fixtures ──────────────────────────────
  await prisma.stoneGemLedgerReference.deleteMany({ where: { companyId: company.id } })
  await prisma.inventoryLedger.deleteMany({ where: { companyId: company.id } })
  await prisma.salesReturnItem.deleteMany({ where: { salesReturn: { companyId: company.id } } })
  await prisma.salesReturn.deleteMany({ where: { companyId: company.id } })
  await prisma.salesPayment.deleteMany({ where: { companyId: company.id } })
  await prisma.salesInvoiceItem.deleteMany({ where: { salesInvoice: { companyId: company.id } } })
  await prisma.salesInvoice.deleteMany({ where: { companyId: company.id } })
  await prisma.tag.deleteMany({ where: { companyId: company.id } })
  await prisma.tagCounter.deleteMany({ where: { companyId: company.id } })
  await prisma.inventoryItem.deleteMany({ where: { companyId: company.id } })
  await prisma.inventoryItemCodeReservation.deleteMany({ where: { companyId: company.id } })
  await prisma.inventoryItemCodeCounter.deleteMany({ where: { companyId: company.id } })
  await prisma.stockBalance.deleteMany({ where: { companyId: company.id } })
  await prisma.product.deleteMany({ where: { companyId: company.id } })
  await prisma.productCategory.deleteMany({ where: { companyId: company.id } })
  await prisma.supplier.deleteMany({ where: { companyId: company.id } })
  await prisma.warehouse.deleteMany({ where: { companyId: company.id } })
  await prisma.customerLedger.deleteMany({ where: { companyId: company.id } })
  await prisma.customer.deleteMany({ where: { companyId: company.id } })
  await prisma.branch.deleteMany({ where: { companyId: company.id } })
  await prisma.journalLine.deleteMany({ where: { journalEntry: { companyId: company.id } } })
  await prisma.journalEntry.deleteMany({ where: { companyId: company.id } })
  await prisma.accountMapping.deleteMany({ where: { companyId: company.id } })
  await prisma.account.deleteMany({ where: { companyId: company.id } })
  await prisma.company.deleteMany({ where: { id: company.id } })
})
