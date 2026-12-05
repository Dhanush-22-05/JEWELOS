import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'path'
import dotenv from 'dotenv'
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

import { prisma } from '../lib/prisma'
import { StonesRepository } from './stones.repository'
import { TagsRepository } from '../tags/tags.repository'
import { SalesRepository } from '../sales/sales.repository'

test('Diamond Barcode End-to-End Workflow Suite', async (t) => {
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

  // 1. Setup isolated test tenant
  const company = await prisma.company.create({
    data: {
      name: `Diamond Barcode Test Co ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  const branch = await prisma.branch.create({
    data: {
      name: `Diamond Barcode Branch ${timestamp}`,
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  const customer = await prisma.customer.create({
    data: {
      firstName: 'Diamond',
      lastName: 'Buyer',
      mobile: `98${Math.floor(10000000 + Math.random() * 90000000)}`,
      companyId: company.id,
    },
  })

  let createdDiamond1: any = null
  let createdDiamond2: any = null

  await t.test('1. Automatic Diamond Barcode Generation on Creation', async () => {
    createdDiamond1 = await stonesRepo.createDiamond(
      {
        sku: `DIA-E2E-${timestamp}-1`,
        shape: 'ROUND',
        cut: 'EXCELLENT',
        color: 'E',
        clarity: 'VVS1',
        carat: 1.25,
        certificateIssuer: 'GIA',
        certificateNumber: `GIA-${timestamp}-1`,
        costPrice: 250000,
        sellingPrice: 320000,
      },
      company.id,
      branch.id
    )

    assert.ok(createdDiamond1.id, 'Diamond 1 should have an ID')
    assert.ok(createdDiamond1.barcode, 'Diamond 1 must have an auto-generated barcode')
    assert.match(createdDiamond1.barcode, /^DMD-\d{6}$/, 'Barcode should match DMD-XXXXXX format')
    assert.equal(createdDiamond1.status, 'IN_STOCK', 'Status must be IN_STOCK')

    // Create second diamond in same company to verify sequential unique generation
    createdDiamond2 = await stonesRepo.createDiamond(
      {
        sku: `DIA-E2E-${timestamp}-2`,
        shape: 'PRINCESS',
        cut: 'VERY_GOOD',
        color: 'F',
        clarity: 'VS1',
        carat: 0.95,
        certificateIssuer: 'IGI',
        certificateNumber: `IGI-${timestamp}-2`,
        costPrice: 150000,
        sellingPrice: 195000,
      },
      company.id,
      branch.id
    )

    assert.ok(createdDiamond2.barcode, 'Diamond 2 must have an auto-generated barcode')
    assert.notEqual(createdDiamond1.barcode, createdDiamond2.barcode, 'Barcodes must be unique')

    // Verify initial StoneGemLedgerReference entry created
    const ledgerEntries = await stonesRepo.getStoneLedger({ companyId: company.id, stoneType: 'DIAMOND' })
    assert.ok(ledgerEntries.length >= 2, 'Must record opening stock receipts in stone ledger')
    const receipt1 = ledgerEntries.find((e: any) => e.referenceId === createdDiamond1.id)
    assert.ok(receipt1, 'Ledger entry for diamond 1 must exist')
    assert.equal(receipt1.transactionType, 'DIAMOND_RECEIPT')
    assert.equal(Number(receipt1.creditCarat), 1.25)
  })

  await t.test('2. Barcode immutability during diamond edit', async () => {
    const originalBarcode = createdDiamond1.barcode

    const updated = await stonesRepo.updateDiamond(createdDiamond1.id, company.id, {
      sellingPrice: 350000,
      costPrice: 260000,
    })

    assert.equal(updated.barcode, originalBarcode, 'Barcode must not change on price/spec update')
    assert.equal(Number(updated.sellingPrice), 350000, 'Selling price must be updated')
  })

  await t.test('3. Safe backfill for legacy unbarcoded diamonds', async () => {
    // Manually insert legacy diamond without barcode using raw query or direct prisma
    const legacy = await prisma.diamondMaster.create({
      data: {
        sku: `DIA-LEGACY-${timestamp}`,
        barcode: null,
        shape: 'OVAL',
        cut: 'GOOD',
        color: 'G',
        clarity: 'VS2',
        carat: 0.75,
        costPrice: 80000,
        sellingPrice: 110000,
        status: 'IN_STOCK',
        companyId: company.id,
      },
    })
    assert.equal(legacy.barcode, null, 'Legacy diamond starts with null barcode')

    // Calling findDiamonds triggers safe backfill
    const list = await stonesRepo.findDiamonds({ companyId: company.id })
    const backfilled = list.find((d: any) => d.id === legacy.id)
    assert.ok(backfilled, 'Legacy diamond should be listed')
    assert.ok(backfilled.barcode, 'Legacy diamond should now have a safe backfilled barcode')
    assert.match(backfilled.barcode, /^DMD-\d{6}$/, 'Backfilled barcode matches standard format')
    assert.notEqual(backfilled.barcode, createdDiamond1.barcode, 'Backfilled barcode must be unique')
    assert.notEqual(backfilled.barcode, createdDiamond2.barcode, 'Backfilled barcode must be unique')
  })

  await t.test('4. POS Resolution by Diamond Barcode and SKU', async () => {
    // Resolve by Barcode
    const resolvedByBarcode = await tagsRepo.resolveTagOrItem(createdDiamond1.barcode, company.id, branch.id)
    assert.ok(resolvedByBarcode, 'Should resolve diamond by barcode')
    assert.equal(resolvedByBarcode.matchedBy, 'diamond')
    assert.equal(resolvedByBarcode.isEligibleForSale, true, 'Diamond in IN_STOCK status is eligible for sale')
    assert.ok(resolvedByBarcode.diamond, 'Resolved diamond details must be populated')
    assert.equal(resolvedByBarcode.diamond.sku, createdDiamond1.sku)
    assert.equal(resolvedByBarcode.diamond.barcode, createdDiamond1.barcode)
    assert.equal(resolvedByBarcode.diamond.carat, 1.25)
    assert.equal(resolvedByBarcode.diamond.certificateNumber, `GIA-${timestamp}-1`)

    // Resolve by SKU
    const resolvedBySku = await tagsRepo.resolveTagOrItem(createdDiamond2.sku, company.id, branch.id)
    assert.ok(resolvedBySku, 'Should resolve diamond by SKU')
    assert.equal(resolvedBySku.matchedBy, 'diamond')
    assert.equal(resolvedBySku.diamond.id, createdDiamond2.id)

    // Non-existent barcode should return null
    const nonExistent = await tagsRepo.resolveTagOrItem('DMD-999999-NOT-FOUND', company.id)
    assert.equal(nonExistent, null, 'Unknown barcode must return null')
  })

  await t.test('5. Complete POS Sale & Inventory Deduction & Stone Ledger Entry', async () => {
    // Post Sales Invoice with diamond 1
    const invoice = await salesRepo.createSalesInvoice({
      companyId: company.id,
      branchId: branch.id,
      customerId: customer.id,
      items: [
        {
          diamondId: createdDiamond1.id,
          barcode: createdDiamond1.barcode,
          sku: createdDiamond1.sku,
          name: `Diamond Round Brilliant (${createdDiamond1.barcode})`,
          itemType: 'DIAMOND',
          quantity: 1,
          unitRate: 350000,
          grossWeight: 0.25, // 1.25 ct * 0.2
          netWeight: 0.25,
          fineWeight: 0,
        },
      ],
      payments: [
        {
          paymentMode: 'CARD',
          amount: 360500, // including 3% tax
        },
      ],
    })

    assert.ok(invoice.id, 'Invoice should be created')
    assert.ok(invoice.invoiceNumber, 'Invoice should have invoiceNumber')

    // Verify DiamondMaster status updated to SOLD
    const soldDiamond = await prisma.diamondMaster.findUnique({ where: { id: createdDiamond1.id } })
    assert.ok(soldDiamond)
    assert.equal(soldDiamond.status, 'SOLD', 'Diamond status in DiamondMaster must be SOLD')

    // Verify StoneGemLedgerReference entry created with SALES_INVOICE reference
    const ledger = await stonesRepo.getStoneLedger({ companyId: company.id, stoneType: 'DIAMOND' })
    const saleEntry = ledger.find((e: any) => e.referenceType === 'SALES_INVOICE' && e.referenceId === invoice.id)
    assert.ok(saleEntry, 'Linked Stone Ledger entry for SALES_INVOICE must exist')
    assert.equal(saleEntry.transactionType, 'DIAMOND_SALE')
    assert.equal(Number(saleEntry.debitCarat), 1.25)
    assert.match(saleEntry.notes || '', new RegExp(createdDiamond1.barcode), 'Notes should mention diamond barcode')
  })

  await t.test('6. Duplicate Sale Prevention & POS Ineligibility', async () => {
    // 1. POS resolution now marks diamond as ineligible
    const checkPos = await tagsRepo.resolveTagOrItem(createdDiamond1.barcode, company.id, branch.id)
    assert.ok(checkPos)
    assert.equal(checkPos.isEligibleForSale, false, 'Sold diamond must NOT be eligible for sale')
    assert.match(checkPos.ineligibilityReason || '', /SOLD/, 'Reason should state status is SOLD')

    // 2. Attempting to sell the sold diamond again must throw BadRequestError
    await assert.rejects(
      async () => {
        await salesRepo.createSalesInvoice({
          companyId: company.id,
          branchId: branch.id,
          customerId: customer.id,
          items: [
            {
              diamondId: createdDiamond1.id,
              barcode: createdDiamond1.barcode,
              sku: createdDiamond1.sku,
              name: `Diamond Round Brilliant (${createdDiamond1.barcode})`,
              itemType: 'DIAMOND',
              quantity: 1,
              unitRate: 350000,
            },
          ],
          payments: [],
        })
      },
      /no longer available for sale|SOLD/,
      'Cannot sell an already sold diamond'
    )
  })

  // Cleanup test tenant
  await prisma.stoneGemLedgerReference.deleteMany({ where: { companyId: company.id } })
  await prisma.inventoryLedger.deleteMany({ where: { companyId: company.id } })
  await prisma.salesPayment.deleteMany({ where: { companyId: company.id } })
  await prisma.salesInvoiceItem.deleteMany({ where: { salesInvoice: { companyId: company.id } } })
  await prisma.salesInvoice.deleteMany({ where: { companyId: company.id } })
  await prisma.diamondCertification.deleteMany({ where: { companyId: company.id } })
  await prisma.diamondMaster.deleteMany({ where: { companyId: company.id } })
  await prisma.inventoryItem.deleteMany({ where: { companyId: company.id } })
  await prisma.inventoryItemCodeReservation.deleteMany({ where: { companyId: company.id } })
  await prisma.inventoryItemCodeCounter.deleteMany({ where: { companyId: company.id } })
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
