import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'path'
import dotenv from 'dotenv'
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

import { prisma } from '../lib/prisma'
import { StonesRepository } from './stones.repository'
import { TagsRepository } from '../tags/tags.repository'
import { SalesRepository } from '../sales/sales.repository'
import { SalesReportsService } from '../sales/sales.reports.service'

test('Diamond Product Lifecycle: End-to-End Workflow Suite', async (t) => {
  try {
    await prisma.$queryRaw`SELECT 1`
  } catch (err: any) {
    t.skip(`Skipping live database test: PostgreSQL server is not reachable at 127.0.0.1:5432 (${err.message})`)
    return
  }

  const stonesRepo = new StonesRepository()
  const tagsRepo = new TagsRepository()
  const salesRepo = new SalesRepository()
  const salesReportsService = new SalesReportsService()

  const timestamp = Date.now()

  // 1. Setup isolated test tenant & master fixtures
  const company = await prisma.company.create({
    data: {
      name: `Diamond Lifecycle Test Co ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  const branch = await prisma.branch.create({
    data: {
      name: `Diamond Lifecycle Branch ${timestamp}`,
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  const customer = await prisma.customer.create({
    data: {
      firstName: 'Diamond',
      lastName: 'Collector',
      mobile: `99${Math.floor(10000000 + Math.random() * 90000000)}`,
      companyId: company.id,
    },
  })

  const supplier = await prisma.supplier.create({
    data: {
      name: `Surat Diamond Exporters ${timestamp}`,
      phone: `91${Math.floor(10000000 + Math.random() * 90000000)}`,
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  const warehouse = await prisma.warehouse.create({
    data: {
      name: `Diamond Secure Vault ${timestamp}`,
      companyId: company.id,
      branchId: branch.id,
      status: 'ACTIVE',
    },
  })

  let createdDiamond: any = null
  let salesInvoice: any = null

  // ─── STEP 1: Diamond Stock Entry & Auto Sequential Barcode ───────────────
  await t.test('1. Diamond Stock Entry & Auto Sequential Barcode Generation', async () => {
    createdDiamond = await stonesRepo.createDiamond(
      {
        sku: `DIA-CYCLE-${timestamp}`,
        name: '1.50ct Round Brilliant Ideal Cut Natural Diamond',
        diamondType: 'NATURAL',
        shape: 'ROUND',
        cut: 'EXCELLENT',
        color: 'E',
        clarity: 'VVS1',
        carat: 1.5,
        dimensions: '7.32 x 7.35 x 4.51 mm',
        certificateIssuer: 'GIA',
        certificateNumber: `GIA-CYCLE-${timestamp}`,
        certificateDate: '2026-01-15',
        costPrice: 300000,
        sellingPrice: 390000,
        supplierId: supplier.id,
        supplierName: supplier.name,
        purchaseDate: '2026-02-01',
        purchaseInvoiceNo: `PINV-${timestamp}`,
        taxRate: 3,
        taxAmount: 11700,
        makingCharge: 0,
        warehouseId: warehouse.id,
        notes: 'Exceptional fire and scintillation. Laser inscribed.',
      },
      company.id,
      branch.id
    )

    // Verification in DiamondMaster
    assert.ok(createdDiamond.id, 'Diamond must have an ID')
    assert.ok(createdDiamond.barcode, 'Diamond must have an auto-generated barcode')
    assert.match(createdDiamond.barcode, /^DMD-\d{6}$/, 'Barcode must match DMD-XXXXXX format')
    assert.equal(createdDiamond.status, 'IN_STOCK', 'Initial status must be IN_STOCK')
    assert.equal(Number(createdDiamond.carat), 1.5)

    // Verification of linked InventoryItem
    const linkedItem: any = await prisma.inventoryItem.findFirst({
      where: {
        companyId: company.id,
        barcode: createdDiamond.barcode,
      },
    })
    assert.ok(linkedItem, 'Must create synchronized InventoryItem for warehouse stock')
    assert.equal(linkedItem.itemType, 'DIAMOND')
    assert.equal(linkedItem.status, 'IN_STOCK')
    assert.equal(linkedItem.metadata?.diamondType, 'NATURAL')
    assert.equal(Number(linkedItem.grossWeight), 0.3) // 1.5 ct * 0.200 g
    assert.equal(linkedItem.warehouseId, warehouse.id)

    // Verification of DiamondReceipt
    const diamondReceipt = await prisma.diamondReceipt.findFirst({
      where: {
        companyId: company.id,
        diamondId: createdDiamond.id,
      },
    })
    assert.ok(diamondReceipt, 'Must create DiamondReceipt entry when supplier/invoice provided')
    assert.equal(diamondReceipt.supplierId, supplier.id)
    assert.equal(Number(diamondReceipt.carat), 1.5)
    assert.ok(diamondReceipt.receiptNumber, 'Receipt number must exist')

    // Verification of opening StoneGemLedgerReference
    const ledger = await stonesRepo.getStoneLedger({
      companyId: company.id,
      stoneType: 'DIAMOND',
    })
    const receiptEntry = ledger.find(
      (e: any) =>
        e.referenceId === createdDiamond.id ||
        e.referenceId === createdDiamond.diamondReceiptId ||
        (e.notes && e.notes.includes(createdDiamond.barcode))
    )
    assert.ok(receiptEntry, 'Opening StoneGemLedgerReference receipt must be logged')
    assert.equal(receiptEntry.transactionType, 'DIAMOND_RECEIPT')
    assert.equal(Number(receiptEntry.creditCarat), 1.5)
  })

  // ─── STEP 2: POS Barcode Resolution & Cart Validation ─────────────────────
  await t.test('2. POS Resolution & Cart Validation by Barcode and SKU', async () => {
    // Resolve by barcode
    const posByBarcode = await tagsRepo.resolveTagOrItem(createdDiamond.barcode, company.id, branch.id)
    assert.ok(posByBarcode, 'Should resolve diamond by barcode')
    assert.equal(posByBarcode.matchedBy, 'diamond')
    assert.equal(posByBarcode.isEligibleForSale, true, 'In-stock diamond is eligible for sale')
    assert.equal(posByBarcode.diamond?.barcode, createdDiamond.barcode)
    assert.equal(posByBarcode.diamond?.carat, 1.5)
    assert.equal(Number(posByBarcode.diamond?.sellingPrice), 390000)

    // Resolve by SKU
    const posBySku = await tagsRepo.resolveTagOrItem(createdDiamond.sku, company.id, branch.id)
    assert.ok(posBySku, 'Should resolve diamond by SKU')
    assert.equal(posBySku.matchedBy, 'diamond')
    assert.equal(posBySku.diamond?.id, createdDiamond.id)
  })

  // ─── STEP 3: Transactional POS Sale & Concurrency Lock ────────────────────
  await t.test('3. Transactional POS Sale, Deduction & Stone Ledger Entry', async () => {
    salesInvoice = await salesRepo.createSalesInvoice({
      companyId: company.id,
      branchId: branch.id,
      customerId: customer.id,
      items: [
        {
          diamondId: createdDiamond.id,
          barcode: createdDiamond.barcode,
          sku: createdDiamond.sku,
          name: createdDiamond.name,
          itemType: 'DIAMOND',
          quantity: 1,
          unitRate: 390000,
          grossWeight: 0.3,
          netWeight: 0.3,
          fineWeight: 0,
        },
      ],
      payments: [
        {
          paymentMode: 'UPI',
          amount: 401700, // 390,000 + 3% GST (11,700)
        },
      ],
    })

    assert.ok(salesInvoice.id, 'Sales invoice created successfully')
    assert.ok(salesInvoice.invoiceNumber, 'Sales invoice has invoice number')

    // Verify DiamondMaster is marked SOLD
    const soldDiamond = await prisma.diamondMaster.findUnique({
      where: { id: createdDiamond.id },
    })
    assert.equal(soldDiamond?.status, 'SOLD', 'DiamondMaster status must be SOLD')

    // Verify linked InventoryItem is marked SOLD
    const soldInventoryItem = await prisma.inventoryItem.findFirst({
      where: { companyId: company.id, barcode: createdDiamond.barcode },
    })
    assert.equal(soldInventoryItem?.status, 'SOLD', 'InventoryItem status must be SOLD')

    // Verify StoneGemLedgerReference entry for DIAMOND_SALE
    const ledger = await stonesRepo.getStoneLedger({
      companyId: company.id,
      stoneType: 'DIAMOND',
    })
    const saleEntry = ledger.find(
      (e: any) => e.referenceType === 'SALES_INVOICE' && e.referenceId === salesInvoice.id
    )
    assert.ok(saleEntry, 'Linked StoneGemLedgerReference sale entry must exist')
    assert.equal(saleEntry.transactionType, 'DIAMOND_SALE')
    assert.equal(Number(saleEntry.debitCarat), 1.5)
  })

  // ─── STEP 4: Prevent Duplicate Selling of Individual Diamond ──────────────
  await t.test('4. Prevent Duplicate Selling & Enforce POS Ineligibility', async () => {
    // POS resolution should mark it not eligible
    const posCheck = await tagsRepo.resolveTagOrItem(createdDiamond.barcode, company.id, branch.id)
    assert.ok(posCheck)
    assert.equal(posCheck.isEligibleForSale, false, 'Sold diamond must NOT be eligible for sale')
    assert.match(posCheck.ineligibilityReason || '', /SOLD/, 'Ineligibility reason specifies SOLD')

    // Selling again must throw error
    await assert.rejects(
      async () => {
        await salesRepo.createSalesInvoice({
          companyId: company.id,
          branchId: branch.id,
          customerId: customer.id,
          items: [
            {
              diamondId: createdDiamond.id,
              barcode: createdDiamond.barcode,
              sku: createdDiamond.sku,
              name: createdDiamond.name,
              itemType: 'DIAMOND',
              quantity: 1,
              unitRate: 390000,
            },
          ],
          payments: [],
        })
      },
      /no longer available for sale|SOLD/,
      'Must reject double selling of individually tracked diamond'
    )
  })

  // ─── STEP 5: Sales Reports Aggregation for Diamonds ───────────────────────
  await t.test('5. Sales Reporting Aggregation for Diamond Category', async () => {
    const summary = await salesReportsService.getSalesSummary({ companyId: company.id }, { preset: 'this_year' })
    assert.ok(summary, 'Sales summary report generated')
    assert.ok(Number(summary.metrics.grossSales) >= 390000, 'Report includes diamond gross sales')

    const diamondCategory = summary.breakdowns.byMetal.find(
      (c: any) => c.metal?.toLowerCase() === 'diamond'
    )
    assert.ok(diamondCategory, 'Report breakdown contains Diamond category')
    assert.ok(Number(diamondCategory.salesValue) >= 390000, 'Diamond category revenue matched')
    assert.equal(diamondCategory.itemsCount, 1, 'Diamond items count matched')
  })

  // ─── STEP 6: Sales Return & Inventory Reversal ────────────────────────────
  await t.test('6. Sales Return & Complete Diamond Stock Reversal', async () => {
    const invoiceItem = await prisma.salesInvoiceItem.findFirst({
      where: { salesInvoiceId: salesInvoice.id },
    })
    assert.ok(invoiceItem, 'Invoice item must exist')

    // Create sales return
    const salesReturn = await salesRepo.createSalesReturn({
      companyId: company.id,
      branchId: branch.id,
      salesInvoiceId: salesInvoice.id,
      customerId: customer.id,
      reason: 'Customer exchange request',
      items: [
        {
          salesInvoiceItemId: invoiceItem.id,
          quantity: 1,
          grossWeight: 0.3,
          unitPrice: 401700,
        },
      ],
    })

    assert.ok(salesReturn.id, 'Sales return created')

    // Verify DiamondMaster status reverted to IN_STOCK
    const restoredDiamond = await prisma.diamondMaster.findUnique({
      where: { id: createdDiamond.id },
    })
    assert.equal(restoredDiamond?.status, 'IN_STOCK', 'DiamondMaster must be reverted to IN_STOCK')

    // Verify InventoryItem status reverted to IN_STOCK
    const restoredItem = await prisma.inventoryItem.findFirst({
      where: { companyId: company.id, barcode: createdDiamond.barcode },
    })
    assert.equal(restoredItem?.status, 'IN_STOCK', 'InventoryItem must be reverted to IN_STOCK')

    // Verify StoneGemLedgerReference return entry
    const ledger = await stonesRepo.getStoneLedger({
      companyId: company.id,
      stoneType: 'DIAMOND',
    })
    const returnEntry = ledger.find(
      (e: any) => e.referenceType === 'SALES_RETURN' && e.referenceId === salesReturn.id
    )
    assert.ok(returnEntry, 'StoneGemLedgerReference return entry must exist')
    assert.equal(returnEntry.transactionType, 'DIAMOND_RETURN')
    assert.equal(Number(returnEntry.creditCarat), 1.5)

    // Verify diamond is now once again eligible for sale at POS
    const posAfterReturn = await tagsRepo.resolveTagOrItem(createdDiamond.barcode, company.id, branch.id)
    assert.ok(posAfterReturn)
    assert.equal(posAfterReturn.isEligibleForSale, true, 'Diamond is once again eligible for sale after return')
  })

  // ─── TEARDOWN: Clean up test tenant fixtures ──────────────────────────────
  await prisma.stoneGemLedgerReference.deleteMany({ where: { companyId: company.id } })
  await prisma.inventoryLedger.deleteMany({ where: { companyId: company.id } })
  await prisma.diamondReceipt.deleteMany({ where: { companyId: company.id } })
  await prisma.salesReturnItem.deleteMany({ where: { salesReturn: { companyId: company.id } } })
  await prisma.salesReturn.deleteMany({ where: { companyId: company.id } })
  await prisma.salesPayment.deleteMany({ where: { companyId: company.id } })
  await prisma.salesInvoiceItem.deleteMany({ where: { salesInvoice: { companyId: company.id } } })
  await prisma.salesInvoice.deleteMany({ where: { companyId: company.id } })
  await prisma.diamondCertification.deleteMany({ where: { companyId: company.id } })
  await prisma.diamondMaster.deleteMany({ where: { companyId: company.id } })
  await prisma.inventoryItem.deleteMany({ where: { companyId: company.id } })
  await prisma.inventoryItemCodeReservation.deleteMany({ where: { companyId: company.id } })
  await prisma.inventoryItemCodeCounter.deleteMany({ where: { companyId: company.id } })
  await prisma.supplier.deleteMany({ where: { companyId: company.id } })
  await prisma.warehouse.deleteMany({ where: { companyId: company.id } })
  await prisma.tagCounter.deleteMany({ where: { companyId: company.id } })
  await prisma.customerLedger.deleteMany({ where: { companyId: company.id } })
  await prisma.customer.deleteMany({ where: { companyId: company.id } })
  await prisma.branch.deleteMany({ where: { companyId: company.id } })
  await prisma.journalLine.deleteMany({ where: { journalEntry: { companyId: company.id } } })
  await prisma.journalEntry.deleteMany({ where: { companyId: company.id } })
  await prisma.accountMapping.deleteMany({ where: { companyId: company.id } })
  await prisma.account.deleteMany({ where: { companyId: company.id } })
  await prisma.company.deleteMany({ where: { id: company.id } })
})
