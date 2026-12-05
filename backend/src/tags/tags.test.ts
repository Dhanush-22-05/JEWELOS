import test from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma'
import { InventoryService } from '../inventory/inventory.service'
import { TagsService } from './tags.service'
import { SalesService } from '../sales/sales.service'
import { QcService } from '../qc/qc.service'
import { normalizeAndValidateHuid, generateNextTagNumber } from './tag-generator'
import { BadRequestError, ConflictError, NotFoundError } from '../common/errors/app-error'

test('JewelOS — Jewellery Tag Generation & Inventory Integration Suite', async (t) => {
  try {
    await prisma.$queryRaw`SELECT 1`
  } catch (err: any) {
    t.skip(`Skipping live database test: PostgreSQL server is not reachable at 127.0.0.1:5432 (${err.message})`)
    return
  }

  const inventoryService = new InventoryService()
  const tagsService = new TagsService()
  const salesService = new SalesService()
  const qcService = new QcService()

  let testCompany: { id: string }
  let testBranch: { id: string; name: string }
  let testWarehouse: { id: string }

  // 0. Setup
  await t.test('0. Setup test environment with company, branch, and warehouse', async () => {
    let company = await prisma.company.findFirst({
      where: { name: 'Test Tag Enterprise' },
      select: { id: true },
    })
    if (!company) {
      company = await prisma.company.create({
        data: { name: 'Test Tag Enterprise' },
        select: { id: true },
      })
    }
    testCompany = company

    let branch = await prisma.branch.findFirst({
      where: { companyId: testCompany.id, name: 'Tag Test Branch' },
      select: { id: true, name: true },
    })
    if (!branch) {
      branch = await prisma.branch.create({
        data: {
          name: 'Tag Test Branch',
          companyId: testCompany.id,
          status: 'ACTIVE',
        },
        select: { id: true, name: true },
      })
    }
    testBranch = branch

    let warehouse = await prisma.warehouse.findFirst({
      where: { companyId: testCompany.id, name: 'Tag Test Vault' },
      select: { id: true },
    })
    if (!warehouse) {
      warehouse = await prisma.warehouse.create({
        data: {
          name: 'Tag Test Vault',
          companyId: testCompany.id,
          branchId: testBranch.id,
          status: 'ACTIVE',
        },
        select: { id: true },
      })
    }
    testWarehouse = warehouse

    assert.ok(testCompany.id)
    assert.ok(testBranch.id)
    assert.ok(testWarehouse.id)
  })

  // 1. HUID Validation unit tests
  await t.test('1. normalizeAndValidateHuid accepts 6-character alphanumeric and rejects invalid', () => {
    assert.equal(normalizeAndValidateHuid('ab1234'), 'AB1234')
    assert.equal(normalizeAndValidateHuid('XY99ZZ'), 'XY99ZZ')
    assert.equal(normalizeAndValidateHuid(null), null)
    assert.equal(normalizeAndValidateHuid(''), null)
    assert.equal(normalizeAndValidateHuid('   '), null)

    assert.throws(() => normalizeAndValidateHuid('12345'), BadRequestError)
    assert.throws(() => normalizeAndValidateHuid('1234567'), BadRequestError)
    assert.throws(() => normalizeAndValidateHuid('AB@123'), BadRequestError)
    assert.throws(() => normalizeAndValidateHuid('INVALID-HUID'), BadRequestError)
  })

  // 2. Atomic tag sequence generation
  await t.test('2. generateNextTagNumber generates sequential unique tag numbers without gaps or collisions', async () => {
    const [tag1, tag2, tag3] = await prisma.$transaction(async (tx) => {
      const t1 = await generateNextTagNumber(tx, testCompany.id, 'TAG')
      const t2 = await generateNextTagNumber(tx, testCompany.id, 'TAG')
      const t3 = await generateNextTagNumber(tx, testCompany.id, 'TAG')
      return [t1, t2, t3]
    })

    assert.ok(tag1.startsWith('TAG-'))
    assert.ok(tag2.startsWith('TAG-'))
    assert.ok(tag3.startsWith('TAG-'))
    assert.notEqual(tag1, tag2)
    assert.notEqual(tag2, tag3)

    const num1 = parseInt(tag1.replace('TAG-', ''), 10)
    const num2 = parseInt(tag2.replace('TAG-', ''), 10)
    const num3 = parseInt(tag3.replace('TAG-', ''), 10)
    assert.equal(num2, num1 + 1)
    assert.equal(num3, num2 + 1)
  })

  // 3. New Stock Entry automatically generates Tag linked to InventoryItem in same transaction
  let receivedItemId: string
  let receivedTagNumber: string
  const validHuid1 = 'GJ' + Math.floor(1000 + Math.random() * 9000)

  await t.test('3. New Stock Entry atomically creates InventoryItem and linked Tag with HUID', async () => {
    const result = await inventoryService.receiveStock({
      name: '22K Gold Antique Kada',
      itemType: 'BANGLE',
      companyId: testCompany.id,
      branchId: testBranch.id,
      warehouseId: testWarehouse.id,
      grossWeight: 25.5,
      netWeight: 24.8,
      fineWeight: 22.7,
      purity: '22K',
      quantity: 1,
      sellingPrice: 165000,
      costPrice: 150000,
      huid: validHuid1,
    })

    assert.ok(result.item)
    assert.ok(result.item.id)
    assert.ok(result.ledger)
    assert.ok(result.tag)
    assert.ok(result.tag.tagNumber)
    assert.equal(result.tag.huid, validHuid1)
    assert.equal(result.tag.inventoryItemId, result.item.id)
    assert.equal(result.tag.grossWeight, 25.5)
    assert.equal(result.tag.netWeight, 24.8)
    assert.equal(result.tag.price, 165000)
    assert.equal(result.tag.status, 'IN_STOCK')

    receivedItemId = result.item.id
    receivedTagNumber = result.tag.tagNumber

    // Verify database relationship
    const dbTag = await prisma.tag.findUnique({
      where: { tagNumber: receivedTagNumber },
      include: { inventoryItem: true },
    })
    assert.ok(dbTag)
    assert.equal(dbTag.inventoryItem?.id, receivedItemId)
    assert.equal(dbTag.inventoryItem?.name, '22K Gold Antique Kada')
  })

  // 4. Duplicate HUID rejection
  await t.test('4. Rejects receipt with duplicate HUID under the same company and rolls back transaction', async () => {
    await assert.rejects(
      async () => {
        await inventoryService.receiveStock({
          name: 'Another Gold Kada',
          itemType: 'BANGLE',
          companyId: testCompany.id,
          branchId: testBranch.id,
          warehouseId: testWarehouse.id,
          grossWeight: 20.0,
          netWeight: 19.5,
          purity: '22K',
          quantity: 1,
          huid: validHuid1, // Reusing existing HUID
        })
      },
      (err: unknown) => {
        return err instanceof ConflictError && err.message.includes(`HUID '${validHuid1}' is already registered`)
      }
    )

    // Verify rollback: no orphaned item with name 'Another Gold Kada' exists
    const orphanedItem = await prisma.inventoryItem.findFirst({
      where: { companyId: testCompany.id, name: 'Another Gold Kada' },
    })
    assert.equal(orphanedItem, null)
  })

  // 5. Generate Tag for existing untagged item
  await t.test('5. generateTagForItem tags an existing untagged inventory item', async () => {
    // Create an item with generateTag: false
    const untaggedResult = await inventoryService.receiveStock({
      name: 'Uncut Polki Necklace',
      itemType: 'NECKLACE',
      companyId: testCompany.id,
      branchId: testBranch.id,
      warehouseId: testWarehouse.id,
      grossWeight: 45.0,
      netWeight: 42.0,
      purity: '22K',
      quantity: 1,
      sellingPrice: 320000,
      generateTag: false,
    })

    assert.equal(untaggedResult.tag, null)

    const validHuid2 = 'PL' + Math.floor(1000 + Math.random() * 9000)
    const generatedTag = await tagsService.generateTag(testCompany.id, testBranch.id, {
      inventoryItemId: untaggedResult.item.id,
      huid: validHuid2,
    })

    assert.ok(generatedTag)
    assert.ok(generatedTag.tagNumber)
    assert.equal(generatedTag.huid, validHuid2)
    assert.equal(generatedTag.inventoryItemId, untaggedResult.item.id)
    assert.equal(generatedTag.grossWeight, 45.0)

    // Attempting to tag it again should fail with ConflictError
    await assert.rejects(
      async () => {
        await tagsService.generateTag(testCompany.id, testBranch.id, {
          inventoryItemId: untaggedResult.item.id,
        })
      },
      (err: unknown) => err instanceof ConflictError
    )
  })

  // 6. Universal Tag Resolver resolves by tagNumber, HUID, barcode, and itemCode
  await t.test('6. resolveTag universally resolves item by tagNumber, HUID, barcode, or itemCode', async () => {
    // By tag number
    const byTag = await tagsService.resolveTag(receivedTagNumber, testCompany.id)
    assert.equal(byTag.tag?.tagNumber, receivedTagNumber)
    assert.equal(byTag.inventoryItem?.id, receivedItemId)

    // By HUID
    const byHuid = await tagsService.resolveTag(validHuid1, testCompany.id)
    assert.equal(byHuid.tag?.tagNumber, receivedTagNumber)
    assert.equal(byHuid.tag?.huid, validHuid1)

    // By item barcode
    const item = await prisma.inventoryItem.findUniqueOrThrow({ where: { id: receivedItemId } })
    if (item.barcode) {
      const byBarcode = await tagsService.resolveTag(item.barcode, testCompany.id)
      assert.equal(byBarcode.tag?.tagNumber, receivedTagNumber)
    }

    // By itemCode
    const byItemCode = await tagsService.resolveTag(item.itemCode, testCompany.id)
    assert.equal(byItemCode.tag?.tagNumber, receivedTagNumber)
  })

  // 7. Printable tag label endpoint
  await t.test('7. getPrintableTag returns complete jewellery label specifications and QR payload', async () => {
    const tag = await prisma.tag.findUniqueOrThrow({ where: { tagNumber: receivedTagNumber } })
    const printable = await tagsService.getPrintableTag(tag.id, testCompany.id)

    assert.equal(printable.tagNumber, receivedTagNumber)
    assert.equal(printable.huid, validHuid1)
    assert.equal(printable.grossWeight, 25.5)
    assert.equal(printable.netWeight, 24.8)
    assert.equal(printable.purity, '22K')
    assert.equal(printable.price, 165000)
    assert.ok(printable.qrPayload)

    const parsedQr = JSON.parse(printable.qrPayload)
    assert.equal(parsedQr.tagNumber, receivedTagNumber)
    assert.equal(parsedQr.huid, validHuid1)
    assert.equal(parsedQr.gw, 25.5)
  })

  // 8. List tags with search and filtering
  await t.test('8. getTags filters by search, category, and status', async () => {
    const listResult = await tagsService.getTags(testCompany.id, {
      search: receivedTagNumber,
      limit: 10,
    })

    assert.ok(listResult.items.length >= 1)
    assert.equal(listResult.items[0]?.tagNumber, receivedTagNumber)
  })

  // 9. Batch tag generation for multiple untagged items
  let batchItem1Id: string
  let batchItem2Id: string
  await t.test('9. generateBatchTags creates sequential unique tags for multiple items in a single transaction', async () => {
    const item1 = await inventoryService.receiveStock({
      name: 'Batch Item 1 Gold Ring',
      itemType: 'RING',
      companyId: testCompany.id,
      branchId: testBranch.id,
      warehouseId: testWarehouse.id,
      grossWeight: 5.5,
      netWeight: 5.0,
      purity: '22K',
      quantity: 1,
      sellingPrice: 38000,
      generateTag: false,
    })
    const item2 = await inventoryService.receiveStock({
      name: 'Batch Item 2 Diamond Pendant',
      itemType: 'PENDANT',
      companyId: testCompany.id,
      branchId: testBranch.id,
      warehouseId: testWarehouse.id,
      grossWeight: 3.2,
      netWeight: 3.0,
      purity: '18K',
      quantity: 1,
      sellingPrice: 45000,
      generateTag: false,
    })

    batchItem1Id = item1.item.id
    batchItem2Id = item2.item.id

    const batchResult = await tagsService.generateTagsBatch(testCompany.id, testBranch.id, {
      items: [
        { inventoryItemId: batchItem1Id },
        { inventoryItemId: batchItem2Id },
      ],
      prefix: 'TAG',
    })

    assert.equal(batchResult.length, 2)
    assert.ok(batchResult[0]?.tagNumber)
    assert.ok(batchResult[1]?.tagNumber)
    assert.notEqual(batchResult[0]?.tagNumber, batchResult[1]?.tagNumber)
    assert.equal(batchResult[0]?.isPrinted, false)
    assert.equal(batchResult[1]?.isPrinted, false)
  })

  // 10. Record tag printing and track print count
  await t.test('10. recordTagsPrinted updates isPrinted, printedAt, and increments printCount', async () => {
    const tag = await prisma.tag.findUniqueOrThrow({ where: { tagNumber: receivedTagNumber } })
    assert.equal(tag.isPrinted, false)
    assert.equal(tag.printCount, 0)

    const printResult = await tagsService.recordTagsPrinted([tag.id], testCompany.id, 'Test Cashier')
    assert.equal(printResult.count, 1)

    const updatedTag = await prisma.tag.findUniqueOrThrow({ where: { id: tag.id } })
    assert.equal(updatedTag.isPrinted, true)
    assert.equal(updatedTag.printCount, 1)
    assert.ok(updatedTag.printedAt)
    assert.equal(updatedTag.lastPrintedBy, 'Test Cashier')

    // Printable tag reflects updated print status
    const printable = await tagsService.getPrintableTag(tag.id, testCompany.id)
    assert.equal(printable.isPrinted, true)
    assert.equal(printable.printCount, 1)
  })

  // 11. Dashboard summary metrics with real counts
  await t.test('11. getTagsSummary accurately computes total, active, untagged, printed, unprinted, and today counts', async () => {
    const summary = await tagsService.getTagsSummary(testCompany.id, testBranch.id)

    assert.ok(summary.total >= 3)
    assert.ok(summary.active >= 3)
    assert.equal(summary.printed, 1)
    assert.ok(summary.unprinted >= 2)
    assert.equal(summary.sold, 0)
    assert.ok(summary.today >= 3)
  })

  // 12. Sale eligibility and POS validation on tag resolution
  await t.test('12. resolveTag checks stock status and marks sold items ineligible for sale', async () => {
    // IN_STOCK tag is eligible
    const activeResolve = await tagsService.resolveTag(receivedTagNumber, testCompany.id, testBranch.id)
    assert.equal(activeResolve.isEligibleForSale, true)

    // Update status to SOLD
    await tagsService.updateTagStatus(activeResolve.tag!.id, testCompany.id, 'SOLD')

    const soldResolve = await tagsService.resolveTag(receivedTagNumber, testCompany.id, testBranch.id)
    assert.equal(soldResolve.isEligibleForSale, false)
    assert.ok(soldResolve.ineligibilityReason?.includes('SOLD'))

    // Restore to IN_STOCK for clean teardown
    await tagsService.updateTagStatus(activeResolve.tag!.id, testCompany.id, 'IN_STOCK')
  })

  // 13. Concurrent Tag Sequence Generation & Duplicate Prevention
  await t.test('13. Concurrent tag generation prevents duplicates and maintains unique sequence', async () => {
    const concurrentCount = 5
    const generatedNumbers = await Promise.all(
      Array.from({ length: concurrentCount }).map(() =>
        prisma.$transaction(async (tx) => {
          return generateNextTagNumber(tx, testCompany.id, 'CONCUR')
        })
      )
    )

    assert.equal(generatedNumbers.length, concurrentCount)
    const uniqueSet = new Set(generatedNumbers)
    assert.equal(uniqueSet.size, concurrentCount, 'Every concurrently generated tag number must be unique')
    for (const num of generatedNumbers) {
      assert.ok(num.startsWith('CONCUR-'))
    }
  })

  // 14. Multi-tenant isolation and branch scope protection
  await t.test('14. Multi-tenant isolation rejects cross-company tag resolution and access', async () => {
    // Create unauthorized separate company
    const otherCompany = await prisma.company.create({
      data: { name: 'Unauthorized Third-Party Jewelers' },
      select: { id: true },
    })

    try {
      // Other company cannot resolve testCompany's tag
      await assert.rejects(
        async () => {
          await tagsService.resolveTag(receivedTagNumber, otherCompany.id)
        },
        (err: unknown) => err instanceof NotFoundError
      )

      // Other company cannot view testCompany's printable tag details
      const existingTag = await prisma.tag.findUniqueOrThrow({ where: { tagNumber: receivedTagNumber } })
      await assert.rejects(
        async () => {
          await tagsService.getPrintableTag(existingTag.id, otherCompany.id)
        },
        (err: unknown) => err instanceof NotFoundError
      )

      // Other company cannot print testCompany's tag (updates 0 rows)
      const printRes = await tagsService.recordTagsPrinted([existingTag.id], otherCompany.id)
      assert.equal(printRes.count, 0, 'Cannot print tags belonging to another company')
    } finally {
      await prisma.company.delete({ where: { id: otherCompany.id } })
    }
  })

  // 15. Sales Workflow: Selling an item atomically transitions InventoryItem and Tag to SOLD
  await t.test('15. Selling an item in sales invoice updates inventory and tag to SOLD, and sale return restores IN_STOCK', async () => {
    const randomMobile = '98' + Math.floor(10000000 + Math.random() * 90000000)
    // Create test customer
    const customer = await prisma.customer.create({
      data: {
        companyId: testCompany.id,
        firstName: 'Ananya',
        lastName: 'Sharma',
        mobile: randomMobile,
      },
      select: { id: true },
    })

    try {
      const tagBeforeSale = await prisma.tag.findUniqueOrThrow({ where: { tagNumber: receivedTagNumber } })
      assert.equal(tagBeforeSale.status, 'IN_STOCK')

      // Create sales invoice for the tagged item
      const invoice = await salesService.createSalesInvoice({
        companyId: testCompany.id,
        branchId: testBranch.id,
        customerId: customer.id,
        warehouseId: testWarehouse.id,
        items: [
          {
            inventoryItemId: receivedItemId,
            name: '22K Gold Antique Kada',
            quantity: 1,
            unitRate: 165000,
            grossWeight: 25.5,
            netWeight: 24.8,
          },
        ],
      })

      assert.ok(invoice.id)

      // 1. Verify InventoryItem status changed to SOLD
      const soldItem = await prisma.inventoryItem.findUniqueOrThrow({ where: { id: receivedItemId } })
      assert.equal(soldItem.status, 'SOLD')

      // 2. Verify Tag status automatically changed to SOLD
      const soldTag = await prisma.tag.findUniqueOrThrow({ where: { tagNumber: receivedTagNumber } })
      assert.equal(soldTag.status, 'SOLD')

      // 3. POS Resolver rejects the sold tag for further sales
      const resolvedSold = await tagsService.resolveTag(receivedTagNumber, testCompany.id, testBranch.id)
      assert.equal(resolvedSold.isEligibleForSale, false)
      assert.ok(resolvedSold.ineligibilityReason?.includes('SOLD'))

      // 4. Perform Sales Return
      const invoiceItem = invoice.items[0]!
      const returnResult = await salesService.createSalesReturn({
        companyId: testCompany.id,
        branchId: testBranch.id,
        customerId: customer.id,
        salesInvoiceId: invoice.id,
        reason: 'Customer return and size exchange',
        items: [
          {
            salesInvoiceItemId: invoiceItem.id,
            inventoryItemId: receivedItemId,
            quantity: 1,
            unitPrice: 165000,
            grossWeight: 25.5,
            netWeight: 24.8,
          },
        ],
      })

      assert.ok(returnResult.id)

      // 5. Verify InventoryItem and Tag restored to IN_STOCK
      const restockedItem = await prisma.inventoryItem.findUniqueOrThrow({ where: { id: receivedItemId } })
      assert.equal(restockedItem.status, 'IN_STOCK')

      const restockedTag = await prisma.tag.findUniqueOrThrow({ where: { tagNumber: receivedTagNumber } })
      assert.equal(restockedTag.status, 'IN_STOCK')

      // 6. POS Resolver allows it again
      const resolvedRestocked = await tagsService.resolveTag(receivedTagNumber, testCompany.id, testBranch.id)
      assert.equal(resolvedRestocked.isEligibleForSale, true)
    } finally {
      await prisma.salesReturnItem.deleteMany({ where: { salesReturn: { companyId: testCompany.id } } })
      await prisma.salesReturn.deleteMany({ where: { companyId: testCompany.id } })
      await prisma.salesInvoiceItem.deleteMany({ where: { salesInvoice: { companyId: testCompany.id } } })
      await prisma.salesInvoice.deleteMany({ where: { companyId: testCompany.id } })
      await prisma.customerLedger.deleteMany({ where: { companyId: testCompany.id } })
      await prisma.customer.deleteMany({ where: { id: customer.id } })
    }
  })

  // 19. Untagged Stock filter query
  await t.test('19. getTags with status UNTAGGED retrieves untagged inventory items correctly', async () => {
    const untaggedItem = await prisma.inventoryItem.create({
      data: {
        companyId: testCompany.id,
        branchId: testBranch.id,
        warehouseId: testWarehouse.id,
        sku: 'SKU-UNTAGGED-TEST-99',
        itemCode: 'UNT-000099',
        barcode: 'BC-UNT-99',
        name: '22K Untagged Gold Pendant',
        itemType: 'PENDANT',
        purity: '22K',
        grossWeight: 7.5,
        netWeight: 7.2,
        fineWeight: 6.6,
        quantity: 1,
        sellingPrice: 52000,
        costPrice: 47000,
        status: 'IN_STOCK',
      },
    })

    try {
      const result = await tagsService.getTags(testCompany.id, {
        status: 'UNTAGGED',
        branchId: testBranch.id,
      })

      assert.ok(result)
      assert.ok(result.items.length >= 1)
      const found = result.items.find((i: any) => i.id === untaggedItem.id)
      assert.ok(found, 'Created untagged item should be present in results')
      assert.equal(found.status, 'UNTAGGED')
      assert.equal(found.tagNumber, '')
      assert.equal(found.isPrinted, false)
      assert.equal(found.inventoryItem?.sku, 'SKU-UNTAGGED-TEST-99')
      assert.equal(found.inventoryItem?.name, '22K Untagged Gold Pendant')
    } finally {
      await prisma.inventoryItem.delete({ where: { id: untaggedItem.id } })
    }
  })

  // 20. Removal of Internal Draft HUID & enforcement of Official BIS HUID assignment
  await t.test('20. tagsService.assignHuid rejects GENERATE_INTERNAL and enforces Official BIS HUID with Tag link', async () => {
    const item = await prisma.inventoryItem.create({
      data: {
        companyId: testCompany.id,
        branchId: testBranch.id,
        warehouseId: testWarehouse.id,
        sku: 'SKU-HUID-TEST-20',
        itemCode: 'ITM-HUID-20',
        barcode: 'BC-HUID-20',
        name: '22K Gold Diamond Choker',
        itemType: 'CHOKER',
        purity: '22K',
        grossWeight: 32.5,
        netWeight: 31.0,
        fineWeight: 28.396,
        quantity: 1,
        sellingPrice: 240000,
        costPrice: 210000,
        status: 'IN_STOCK',
      },
    })

    // Jewellery item starts without HUID (pre-hallmarking)
    const tag = await tagsService.generateTag(testCompany.id, testBranch.id, {
      inventoryItemId: item.id,
      huid: undefined,
    })
    assert.ok(tag)
    assert.equal(tag.huid, null)

    // Attempting internal draft HUID generation is rejected
    await assert.rejects(
      async () => {
        await tagsService.assignHuid(tag.id, testCompany.id, testBranch.id, {
          mode: 'GENERATE_INTERNAL',
        })
      },
      (err: any) => err instanceof BadRequestError && /decommissioned/i.test(err.message)
    )

    // Assigning official BIS HUID succeeds and converts to uppercase
    const updatedTag = await tagsService.assignHuid(tag.id, testCompany.id, testBranch.id, {
      mode: 'ASSIGN_OFFICIAL',
      huid: 'bis999',
    })

    assert.equal(updatedTag.huid, 'BIS999')

    // Verify persistence in DB for Tag and InventoryItem
    const dbTag = await prisma.tag.findUniqueOrThrow({ where: { id: tag.id } })
    assert.equal(dbTag.huid, 'BIS999')

    const dbItem = await prisma.inventoryItem.findUniqueOrThrow({ where: { id: item.id } })
    assert.equal(dbTag.inventoryItemId, dbItem.id)
  })

  // 21. Scenario 5 (official): Assign official BIS HUID with format validation
  await t.test('21. tagsService.assignHuid with ASSIGN_OFFICIAL enforces 6-char alphanumeric and saves to DB', async () => {
    const item = await prisma.inventoryItem.create({
      data: {
        companyId: testCompany.id,
        branchId: testBranch.id,
        warehouseId: testWarehouse.id,
        sku: 'SKU-HUID-TEST-21',
        itemCode: 'ITM-HUID-21',
        barcode: 'BC-HUID-21',
        name: '18K Gold Emerald Ring',
        itemType: 'RING',
        purity: '18K',
        grossWeight: 5.2,
        netWeight: 4.8,
        fineWeight: 3.6,
        quantity: 1,
        sellingPrice: 48000,
        costPrice: 42000,
        status: 'IN_STOCK',
      },
    })

    const tag = await tagsService.generateTag(testCompany.id, testBranch.id, {
      inventoryItemId: item.id,
      huid: undefined,
    })
    assert.ok(tag)

    // Rejects invalid format
    await assert.rejects(
      async () => {
        await tagsService.assignHuid(tag.id, testCompany.id, testBranch.id, {
          huid: 'INVALID',
          mode: 'ASSIGN_OFFICIAL',
        })
      },
      BadRequestError
    )

    // Accepts valid 6-char official HUID
    const updated = await tagsService.assignHuid(tag.id, testCompany.id, testBranch.id, {
      huid: 'AHC991',
      mode: 'ASSIGN_OFFICIAL',
    })
    assert.equal(updated.huid, 'AHC991')

    const dbTag = await prisma.tag.findUniqueOrThrow({ where: { id: tag.id } })
    assert.equal(dbTag.huid, 'AHC991')
  })

  // 22. Scenario 7 & 8: Duplicate HUID rejection & two items cannot have same HUID
  await t.test('22. Duplicate HUID rejection: cannot assign same HUID to two different items/tags', async () => {
    const item1 = await prisma.inventoryItem.create({
      data: {
        companyId: testCompany.id,
        branchId: testBranch.id,
        warehouseId: testWarehouse.id,
        sku: 'SKU-HUID-DUP-1',
        itemCode: 'ITM-HUID-DUP1',
        barcode: 'BC-HUID-DUP1',
        name: 'Item 1 Gold Kada',
        itemType: 'BANGLE',
        purity: '22K',
        grossWeight: 35.0,
        netWeight: 35.0,
        fineWeight: 32.06,
        quantity: 1,
        sellingPrice: 280000,
        costPrice: 250000,
        status: 'IN_STOCK',
      },
    })

    const tag1 = await tagsService.generateTag(testCompany.id, testBranch.id, {
      inventoryItemId: item1.id,
      huid: 'DUP888',
    })
    assert.ok(tag1)
    assert.equal(tag1.huid, 'DUP888')

    const item2 = await prisma.inventoryItem.create({
      data: {
        companyId: testCompany.id,
        branchId: testBranch.id,
        warehouseId: testWarehouse.id,
        sku: 'SKU-HUID-DUP-2',
        itemCode: 'ITM-HUID-DUP2',
        barcode: 'BC-HUID-DUP2',
        name: 'Item 2 Gold Bangle',
        itemType: 'BANGLE',
        purity: '22K',
        grossWeight: 20.0,
        netWeight: 20.0,
        fineWeight: 18.32,
        quantity: 1,
        sellingPrice: 160000,
        costPrice: 140000,
        status: 'IN_STOCK',
      },
    })

    // Creating tag2 with duplicate HUID throws ConflictError or BadRequestError
    await assert.rejects(
      async () => {
        await tagsService.generateTag(testCompany.id, testBranch.id, {
          inventoryItemId: item2.id,
          huid: 'DUP888',
        })
      },
      (err: any) => err instanceof ConflictError || err instanceof BadRequestError
    )

    // Assigning duplicate HUID to existing tag2 also throws ConflictError
    const tag2 = await tagsService.generateTag(testCompany.id, testBranch.id, {
      inventoryItemId: item2.id,
      huid: undefined,
    })
    assert.ok(tag2)

    await assert.rejects(
      async () => {
        await tagsService.assignHuid(tag2.id, testCompany.id, testBranch.id, {
          huid: 'DUP888',
          mode: 'ASSIGN_OFFICIAL',
        })
      },
      ConflictError
    )
  })

  // 23. Scenario 9 & 10: QC integration, status updates, history preservation, and branch isolation
  await t.test('23. QC synchronization: Tag details auto-populate, missing HUID blocks HALLMARKED, and REJECTED preserves history', async () => {
    const item = await prisma.inventoryItem.create({
      data: {
        companyId: testCompany.id,
        branchId: testBranch.id,
        warehouseId: testWarehouse.id,
        sku: 'SKU-QC-SYNC-1',
        itemCode: 'ITM-QC-SYNC-1',
        barcode: 'BC-QC-SYNC-1',
        name: '22K Royal Gold Haar',
        itemType: 'NECKLACE',
        purity: '22K (916)',
        grossWeight: 60.5,
        netWeight: 58.2,
        fineWeight: 53.31,
        quantity: 1,
        sellingPrice: 490000,
        costPrice: 440000,
        status: 'IN_STOCK',
      },
    })

    const tagWithoutHuid = await tagsService.generateTag(testCompany.id, testBranch.id, {
      inventoryItemId: item.id,
      huid: undefined,
    })
    assert.ok(tagWithoutHuid)

    // Attempting to create hallmark record with status HALLMARKED when tag has no HUID must fail
    await assert.rejects(
      async () => {
        await qcService.createHallmark(testCompany.id, {
          tagNumber: tagWithoutHuid.tagNumber,
          category: 'NECKLACE',
          metal: 'GOLD',
          ahcCenter: 'National Assaying & Hallmarking Centre, Mumbai',
          status: 'HALLMARKED',
          grossWeight: 60.5,
          netWeight: 58.2,
        })
      },
      BadRequestError
    )

    // Creating hallmark record with status PENDING succeeds and auto-fills specs from Tag
    const pendingLog = await qcService.createHallmark(testCompany.id, {
      tagNumber: tagWithoutHuid.tagNumber,
      category: 'NECKLACE',
      metal: 'GOLD',
      ahcCenter: 'National Assaying & Hallmarking Centre, Mumbai',
      status: 'PENDING',
      grossWeight: 60.5,
      netWeight: 58.2,
    })

    assert.equal(pendingLog.tagNumber, tagWithoutHuid.tagNumber)
    assert.equal(pendingLog.itemName, '22K Royal Gold Haar')
    assert.equal(pendingLog.category, 'NECKLACE')
    assert.equal(pendingLog.metal, 'GOLD')
    assert.equal(pendingLog.purity, '22K (916)')
    assert.equal(pendingLog.huid, 'NOTGEN')
    assert.equal(pendingLog.status, 'PENDING')

    // Duplicate QC log for same tag is forbidden
    await assert.rejects(
      async () => {
        await qcService.createHallmark(testCompany.id, {
          tagNumber: tagWithoutHuid.tagNumber,
          category: 'NECKLACE',
          metal: 'GOLD',
          ahcCenter: 'National Assaying & Hallmarking Centre, Mumbai',
          status: 'SUBMITTED',
          grossWeight: 60.5,
          netWeight: 58.2,
        })
      },
      ConflictError
    )

    // Updating status to REJECTED preserves tagNumber and history
    const rejectedLog = await qcService.updateHallmark(pendingLog.id, testCompany.id, {
      status: 'REJECTED',
      rejectionReason: 'Purity below declared 91.6% standard (tested 91.2%)',
    })
    assert.equal(rejectedLog.status, 'REJECTED')
    assert.equal(rejectedLog.tagNumber, tagWithoutHuid.tagNumber)
    assert.equal(rejectedLog.rejectionReason, 'Purity below declared 91.6% standard (tested 91.2%)')

    // Tag in Inventory is NOT overwritten
    const checkTag = await prisma.tag.findUniqueOrThrow({ where: { id: tagWithoutHuid.id } })
    assert.equal(checkTag.tagNumber, tagWithoutHuid.tagNumber)
    assert.equal(checkTag.status, 'IN_STOCK')

    // Cross-company isolation: different company cannot access or update this hallmark log
    const otherCompany = await prisma.company.create({
      data: { name: 'Unauthorized Other Enterprise' },
      select: { id: true },
    })
    try {
      await assert.rejects(
        async () => {
          await qcService.updateHallmark(rejectedLog.id, otherCompany.id, {
            status: 'PENDING',
          })
        },
        NotFoundError
      )
    } finally {
      await prisma.company.delete({ where: { id: otherCompany.id } })
    }
  })

  // 99. Teardown
  await t.test('99. Teardown test artifacts', async () => {
    await prisma.qualityHallmarkLog.deleteMany({ where: { companyId: testCompany.id } })
    await prisma.salesReturnItem.deleteMany({ where: { salesReturn: { companyId: testCompany.id } } })
    await prisma.salesReturn.deleteMany({ where: { companyId: testCompany.id } })
    await prisma.salesInvoiceItem.deleteMany({ where: { salesInvoice: { companyId: testCompany.id } } })
    await prisma.salesInvoice.deleteMany({ where: { companyId: testCompany.id } })
    await prisma.customerLedger.deleteMany({ where: { companyId: testCompany.id } })
    await prisma.customer.deleteMany({ where: { companyId: testCompany.id } })
    await prisma.tag.deleteMany({ where: { companyId: testCompany.id } })
    await prisma.inventoryLedger.deleteMany({ where: { companyId: testCompany.id } })
    await prisma.inventoryItem.deleteMany({ where: { companyId: testCompany.id } })
    await prisma.inventoryItemCodeReservation.deleteMany({ where: { companyId: testCompany.id } })
    await prisma.inventoryItemCodeCounter.deleteMany({ where: { companyId: testCompany.id } })
    await prisma.tagCounter.deleteMany({ where: { companyId: testCompany.id } })
    await prisma.warehouse.deleteMany({ where: { companyId: testCompany.id } })
    await prisma.branch.deleteMany({ where: { companyId: testCompany.id } })
    await prisma.journalLine.deleteMany({ where: { journalEntry: { companyId: testCompany.id } } })
    await prisma.journalEntry.deleteMany({ where: { companyId: testCompany.id } })
    await prisma.accountMapping.deleteMany({ where: { companyId: testCompany.id } })
    await prisma.account.deleteMany({ where: { companyId: testCompany.id } })
    await prisma.company.deleteMany({ where: { id: testCompany.id } })
  })
})
