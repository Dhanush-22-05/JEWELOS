import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { PrismaClient, Prisma } from '@prisma/client'
import { ManufacturingRepository } from '../manufacturing/manufacturing.repository'
const manufacturingRepository = new ManufacturingRepository()
import { karigarsRepository } from './karigars.repository'

const prisma = new PrismaClient()

describe('Karigar Material Ledger End-to-End Workflow', () => {
  const nonce = Date.now().toString(36).toUpperCase()
  let testCompanyId: string
  let testBranchId: string
  let testWarehouseId: string
  let testProductId: string
  let testInventoryItemId: string
  let testKarigarId: string
  let testOrderId: string
  let testJobCardId: string
  let testOrderMaterialId: string

  before(async () => {
    // 1. Setup isolated test company & branch
    const company = await prisma.company.create({
      data: {
        name: `Test E2E Company ${nonce}`,
        status: 'ACTIVE',
      },
    })
    testCompanyId = company.id

    const branch = await prisma.branch.create({
      data: {
        companyId: testCompanyId,
        name: `Test E2E Branch ${nonce}`,
        status: 'ACTIVE',
      },
    })
    testBranchId = branch.id

    // 2. Setup Warehouse (Raw Metal Vault)
    const warehouse = await prisma.warehouse.create({
      data: {
        companyId: testCompanyId,
        branchId: testBranchId,
        name: `Raw Vault ${nonce}`,
        status: 'ACTIVE',
      },
    })
    testWarehouseId = warehouse.id

    // 3. Setup Raw Material Product (22K Gold Bullion Grain)
    const product = await prisma.product.create({
      data: {
        companyId: testCompanyId,
        name: '22K Gold Grain',
        sku: `RAW-GOLD-22K-${nonce}`,
        metalType: 'GOLD',
        purity: '22K (916)',
        productType: 'RAW_MATERIAL',
        unit: 'GRAM',
        costPrice: new Prisma.Decimal(7000),
        sellingPrice: new Prisma.Decimal(7500),
      },
    })
    testProductId = product.id

    // 4. Setup Initial Stock (50 g in stock)
    const invItem = await prisma.inventoryItem.create({
      data: {
        companyId: testCompanyId,
        branchId: testBranchId,
        warehouseId: testWarehouseId,
        productId: testProductId,
        sku: `ITEM-RAW-22K-${nonce}`,
        itemCode: `ITEM-${nonce}`,
        name: '22K Gold Bullion Grain (Lot 1)',
        itemType: 'RAW_MATERIAL',
        unit: 'GRAM',
        purity: '22K (916)',
        grossWeight: new Prisma.Decimal(50),
        netWeight: new Prisma.Decimal(50),
        fineWeight: new Prisma.Decimal(45.8),
        quantity: new Prisma.Decimal(50),
        costPrice: new Prisma.Decimal(7000),
        sellingPrice: new Prisma.Decimal(7500),
        status: 'IN_STOCK',
      },
    })
    testInventoryItemId = invItem.id

    await prisma.stockBalance.create({
      data: {
        companyId: testCompanyId,
        branchId: testBranchId,
        warehouseId: testWarehouseId,
        productId: testProductId,
        quantityOnHand: new Prisma.Decimal(50),
        quantityAvailable: new Prisma.Decimal(50),
        totalGrossWeight: new Prisma.Decimal(50),
        totalNetWeight: new Prisma.Decimal(50),
        totalFineWeight: new Prisma.Decimal(45.8),
      },
    })

    // 5. Setup Karigar
    const karigar = await prisma.karigar.create({
      data: {
        companyId: testCompanyId,
        branchId: testBranchId,
        code: `KRG-E2E-${nonce}`,
        name: `Ramesh Master Artisan ${nonce}`,
        phone: '9876543210',
        specialization: 'Antique Gold Casting',
        labourRate: new Prisma.Decimal(250),
        labourRateType: 'PER_GRAM',
        artisanType: 'EXTERNAL_ARTISAN',
        status: 'ACTIVE',
      },
    })
    testKarigarId = karigar.id

    // 6. Setup Finished Product & Manufacturing Order
    const finishedProduct = await prisma.product.create({
      data: {
        companyId: testCompanyId,
        name: `22K Temple Necklace ${nonce}`,
        sku: `NECK-${nonce}`,
        metalType: 'GOLD',
        purity: '22K (916)',
        productType: 'JEWELLERY',
        unit: 'PIECE',
        costPrice: new Prisma.Decimal(80000),
        sellingPrice: new Prisma.Decimal(95000),
      },
    })

    const order = await prisma.manufacturingOrder.create({
      data: {
        companyId: testCompanyId,
        branchId: testBranchId,
        orderNumber: `MO-E2E-${nonce}`,
        productId: finishedProduct.id,
        quantity: new Prisma.Decimal(1),
        targetWeight: new Prisma.Decimal(10),
        sourceWarehouseId: testWarehouseId,
        targetWarehouseId: testWarehouseId,
        status: 'APPROVED',
      },
    })
    testOrderId = order.id

    const orderMaterial = await prisma.manufacturingOrderMaterial.create({
      data: {
        manufacturingOrderId: testOrderId,
        productId: testProductId,
        itemType: 'METAL',
        description: '22K Gold Grain',
        purity: '22K (916)',
        plannedQuantity: new Prisma.Decimal(1),
        plannedWeight: new Prisma.Decimal(10),
        unitCost: new Prisma.Decimal(7000),
        status: 'PENDING',
      },
    })
    testOrderMaterialId = orderMaterial.id

    const jobCard = await prisma.jobCard.create({
      data: {
        companyId: testCompanyId,
        branchId: testBranchId,
        manufacturingOrderId: testOrderId,
        karigarId: testKarigarId,
        jobCardNumber: `JC-E2E-${nonce}`,
        operation: 'Casting & Framing',
        plannedQuantity: new Prisma.Decimal(1),
        status: 'ASSIGNED',
        labourRate: new Prisma.Decimal(250),
        labourRateType: 'PER_GRAM',
      },
    })
    testJobCardId = jobCard.id
  })

  after(async () => {
    // Teardown isolated test data
    if (!testCompanyId) return
    await prisma.karigarMaterialMovement.deleteMany({ where: { companyId: testCompanyId } })
    await prisma.manufacturingMaterialTransaction.deleteMany({ where: { companyId: testCompanyId } })
    await prisma.metalLedgerReference.deleteMany({ where: { companyId: testCompanyId } })
    await prisma.inventoryLedger.deleteMany({ where: { companyId: testCompanyId } })
    await prisma.jobCard.deleteMany({ where: { companyId: testCompanyId } })
    await prisma.manufacturingOrderMaterial.deleteMany({ where: { manufacturingOrderId: testOrderId } })
    await prisma.manufacturingOrder.deleteMany({ where: { companyId: testCompanyId } })
    await prisma.inventoryItem.deleteMany({ where: { companyId: testCompanyId } })
    await prisma.stockBalance.deleteMany({ where: { companyId: testCompanyId } })
    await prisma.product.deleteMany({ where: { companyId: testCompanyId } })
    await prisma.tagCounter.deleteMany({ where: { companyId: testCompanyId } })
    await prisma.karigar.deleteMany({ where: { companyId: testCompanyId } })
    await prisma.warehouse.deleteMany({ where: { companyId: testCompanyId } })
    await prisma.branch.deleteMany({ where: { companyId: testCompanyId } })
    await prisma.journalLine.deleteMany({ where: { journalEntry: { companyId: testCompanyId } } })
    await prisma.journalEntry.deleteMany({ where: { companyId: testCompanyId } })
    await prisma.accountMapping.deleteMany({ where: { companyId: testCompanyId } })
    await prisma.account.deleteMany({ where: { companyId: testCompanyId } })
    await prisma.company.deleteMany({ where: { id: testCompanyId } })
    await prisma.$disconnect()
  })

  test('Step 1: Issue 10 g of Gold 22K to Karigar via Manufacturing Order', async () => {
    const issueDto = {
      idempotencyKey: `issue-${nonce}`,
      orderMaterialId: testOrderMaterialId,
      jobCardId: testJobCardId,
      inventoryItemId: testInventoryItemId,
      productId: testProductId,
      warehouseId: testWarehouseId,
      quantity: 1,
      grossWeight: 10.0,
      netWeight: 10.0,
      fineWeight: 9.16,
      unitCost: 7000,
      notes: 'Initial issue for casting',
    }

    const txResult = await manufacturingRepository.issueMaterial(
      testOrderId,
      issueDto,
      testCompanyId,
      testBranchId,
      'test-user-id'
    )

    assert.ok(txResult, 'Issue material transaction should be returned')
    assert.equal(txResult.transactionType, 'PRODUCTION_ISSUE')
    assert.equal(Number(txResult.grossWeight), 10.0)

    // 1. Verify Inventory Stock decreased by 10 g
    const item = await prisma.inventoryItem.findUniqueOrThrow({ where: { id: testInventoryItemId } })
    assert.equal(Number(item.grossWeight), 40.0, 'Inventory item gross weight should decrease from 50 to 40')
    assert.equal(item.status, 'IN_STOCK', 'Inventory item should remain IN_STOCK as material remains')

    const balance = await prisma.stockBalance.findFirstOrThrow({
      where: { companyId: testCompanyId, warehouseId: testWarehouseId, productId: testProductId },
    })
    assert.equal(Number(balance.totalGrossWeight), 40.0, 'Stock balance should decrease from 50 to 40')

    // 2. Verify InventoryLedger has PRODUCTION_ISSUE movement
    const ledger = await prisma.inventoryLedger.findFirstOrThrow({
      where: { companyId: testCompanyId, referenceId: testOrderId, movementType: 'PRODUCTION_ISSUE' },
    })
    assert.equal(Number(ledger.grossWeight), 10.0)
    assert.equal(Number(ledger.fineWeight), 9.16)

    // 3. Verify Job Card issued weight updated to 10 g
    const updatedJobCard = await prisma.jobCard.findUniqueOrThrow({ where: { id: testJobCardId } })
    assert.equal(Number(updatedJobCard.issuedWeight), 10.0)
    assert.equal(updatedJobCard.status, 'IN_PROGRESS')

    // 4. Verify Manufacturing Order Material issued weight updated to 10 g
    const updatedOrderMat = await prisma.manufacturingOrderMaterial.findUniqueOrThrow({ where: { id: testOrderMaterialId } })
    assert.equal(Number(updatedOrderMat.issuedWeight), 10.0)
    assert.equal(updatedOrderMat.status, 'ISSUED')

    // 5. Verify KarigarMaterialMovement created with movementType = 'ISSUE'
    const karigarMove = await prisma.karigarMaterialMovement.findFirstOrThrow({
      where: { companyId: testCompanyId, karigarId: testKarigarId, movementType: 'ISSUE' },
    })
    assert.equal(Number(karigarMove.grossWeight), 10.0)
    assert.equal(Number(karigarMove.fineWeight), 9.16)
    assert.equal(karigarMove.jobCardId, testJobCardId)
    assert.equal(karigarMove.manufacturingOrderId, testOrderId)
    assert.equal(karigarMove.reference, `MO-E2E-${nonce}`)

    // 6. Verify Karigar Custody is 10 g
    const karigarDetails = await karigarsRepository.getById(testKarigarId, { companyId: testCompanyId, branchId: testBranchId })
    assert.equal(karigarDetails.materialBalance, 10.0, 'Karigar custody should be 10.0 g')
    assert.equal(karigarDetails.fineBalance, 9.16, 'Karigar fine custody should be 9.16 g')
    assert.ok(karigarDetails.custodyByMetal.GOLD)
    assert.equal(karigarDetails.custodyByMetal.GOLD.grossWeight, 10.0, 'Gold custody should be 10.0 g')
    assert.equal(karigarDetails.custodyByMetal.GOLD.fineWeight, 9.16, 'Gold fine custody should be 9.16 g')
  })

  test('Step 2: Karigar Issued Metal & Stone Ledger displays accurate issue record', async () => {
    const scope = { companyId: testCompanyId, branchId: testBranchId }
    const ledgerResult = await karigarsRepository.listLedger(scope, { page: 1, limit: 10 })

    assert.equal(ledgerResult.items.length, 1, 'Should contain 1 ledger entry')
    const entry = ledgerResult.items[0]
    assert.ok(entry)
    assert.equal(entry.movementType, 'ISSUE', 'Movement must be ISSUE')
    assert.equal(entry.karigar.id, testKarigarId, 'Artisan must match test Karigar')
    assert.equal(entry.manufacturingOrder?.orderNumber, `MO-E2E-${nonce}`, 'Production order reference must be populated')
    assert.equal(entry.jobCard?.jobCardNumber, `JC-E2E-${nonce}`, 'Job card reference must be populated')
    assert.equal(entry.product.metalType, 'GOLD', 'Metal must be GOLD')
    assert.equal(entry.product.purity, '22K (916)', 'Purity must be 22K (916)')
    assert.equal(Number(entry.grossWeight), 10.0, 'Gross weight must be 10 g')
    assert.equal(Number(entry.fineWeight), 9.16, 'Fine weight must be 9.16 g')
    assert.equal(entry.warehouse.id, testWarehouseId, 'Warehouse must match source vault')
    assert.equal(Number(entry.totalCost), 70000.0, 'Material issue value must be ₹70,000')
  })

  test('Step 3: Return 2 g of material and verify custody reduces to 8 g with issue linking', async () => {
    const returnDto = {
      idempotencyKey: `return-${nonce}`,
      orderMaterialId: testOrderMaterialId,
      jobCardId: testJobCardId,
      inventoryItemId: testInventoryItemId,
      productId: testProductId,
      warehouseId: testWarehouseId,
      quantity: 1,
      grossWeight: 2.0,
      netWeight: 2.0,
      fineWeight: 1.832,
      notes: 'Partial scrap and unused metal return',
    }

    const returnTx = await manufacturingRepository.returnMaterial(
      testOrderId,
      returnDto,
      testCompanyId,
      testBranchId,
      'test-user-id'
    )

    assert.ok(returnTx, 'Return material transaction should be returned')
    assert.equal(returnTx.transactionType, 'PRODUCTION_RETURN')
    assert.equal(Number(returnTx.grossWeight), 2.0)

    // 1. Verify return movement in KarigarMaterialMovement is linked to original issue
    const originalIssue = await prisma.karigarMaterialMovement.findFirstOrThrow({
      where: { companyId: testCompanyId, karigarId: testKarigarId, movementType: 'ISSUE' },
    })
    const returnMovement = await prisma.karigarMaterialMovement.findFirstOrThrow({
      where: { companyId: testCompanyId, karigarId: testKarigarId, movementType: 'RETURN' },
    })

    assert.equal(returnMovement.issueMovementId, originalIssue.id, 'Return must be linked to the original issue movement')
    assert.equal(Number(returnMovement.grossWeight), 2.0)
    assert.equal(Number(returnMovement.fineWeight), 1.832)

    // 2. Verify Karigar custody decreased from 10 g to 8 g
    const karigarDetails = await karigarsRepository.getById(testKarigarId, { companyId: testCompanyId, branchId: testBranchId })
    assert.equal(karigarDetails.materialBalance, 8.0, 'Karigar custody must decrease from 10 to 8 g')
    assert.equal(karigarDetails.fineBalance, 7.328, 'Karigar fine custody must decrease from 9.16 to 7.328 g')
    assert.ok(karigarDetails.custodyByMetal.GOLD)
    assert.equal(karigarDetails.custodyByMetal.GOLD.grossWeight, 8.0, 'Gold gross custody must be 8.0 g')
    assert.equal(karigarDetails.custodyByMetal.GOLD.fineWeight, 7.328, 'Gold fine custody must be 7.328 g')

    // 3. Verify Inventory Stock increased by 2 g (40 + 2 = 42 g)
    const item = await prisma.inventoryItem.findUniqueOrThrow({ where: { id: testInventoryItemId } })
    assert.equal(Number(item.grossWeight), 42.0, 'Inventory item gross weight should increase to 42 g')

    const balance = await prisma.stockBalance.findFirstOrThrow({
      where: { companyId: testCompanyId, warehouseId: testWarehouseId, productId: testProductId },
    })
    assert.equal(Number(balance.totalGrossWeight), 42.0, 'Stock balance should increase to 42 g')

    // 4. Verify Job Card returned weight is 2 g
    const jobCard = await prisma.jobCard.findUniqueOrThrow({ where: { id: testJobCardId } })
    assert.equal(Number(jobCard.issuedWeight), 10.0)
    assert.equal(Number(jobCard.returnedWeight), 2.0)

    // 5. Verify Manufacturing Order Material returned weight is 2 g
    const orderMat = await prisma.manufacturingOrderMaterial.findUniqueOrThrow({ where: { id: testOrderMaterialId } })
    assert.equal(Number(orderMat.returnedWeight), 2.0)
  })

  test('Step 4: Karigar Ledger displays both ISSUE and RETURN transactions with linked references', async () => {
    const scope = { companyId: testCompanyId, branchId: testBranchId }
    const ledgerResult = await karigarsRepository.listLedger(scope, { page: 1, limit: 10 })

    assert.equal(ledgerResult.items.length, 2, 'Ledger must display both ISSUE and RETURN transactions')

    const returnRow = ledgerResult.items.find(row => row.movementType === 'RETURN')
    const issueRow = ledgerResult.items.find(row => row.movementType === 'ISSUE')

    assert.ok(returnRow, 'RETURN row must exist in ledger')
    assert.ok(issueRow, 'ISSUE row must exist in ledger')
    assert.equal(returnRow.issueMovementId, issueRow.id, 'RETURN row must link to ISSUE row')
    assert.equal(returnRow.manufacturingOrder?.orderNumber, `MO-E2E-${nonce}`)
    assert.equal(returnRow.jobCard?.jobCardNumber, `JC-E2E-${nonce}`)
    assert.equal(issueRow.manufacturingOrder?.orderNumber, `MO-E2E-${nonce}`)
    assert.equal(issueRow.jobCard?.jobCardNumber, `JC-E2E-${nonce}`)
  })

  test('Step 5: Return exceeding remaining custody (e.g. 9 g when 8 g remains) is rejected', async () => {
    const excessiveReturnDto = {
      idempotencyKey: `return-excessive-${nonce}`,
      orderMaterialId: testOrderMaterialId,
      jobCardId: testJobCardId,
      inventoryItemId: testInventoryItemId,
      productId: testProductId,
      warehouseId: testWarehouseId,
      quantity: 1,
      grossWeight: 9.0, // Only 8 g remains
      netWeight: 9.0,
      fineWeight: 8.244,
      notes: 'Illegal excessive return',
    }

    await assert.rejects(
      async () => {
        await manufacturingRepository.returnMaterial(
          testOrderId,
          excessiveReturnDto,
          testCompanyId,
          testBranchId,
          'test-user-id'
        )
      },
      (err: Error) => {
        return err.message.includes('exceeds')
      },
      'Returning more than remaining custody must throw an error'
    )

    // Verify custody remained 8 g
    const karigarDetails = await karigarsRepository.getById(testKarigarId, { companyId: testCompanyId, branchId: testBranchId })
    assert.equal(karigarDetails.materialBalance, 8.0, 'Custody must remain 8 g after rejected transaction')
  })

  test('Step 6: Idempotency Protection prevents duplicate issues or returns', async () => {
    // Attempt replaying the exact return from Step 3
    const duplicateReturnDto = {
      idempotencyKey: `return-${nonce}`,
      orderMaterialId: testOrderMaterialId,
      jobCardId: testJobCardId,
      inventoryItemId: testInventoryItemId,
      productId: testProductId,
      warehouseId: testWarehouseId,
      quantity: 1,
      grossWeight: 2.0,
      netWeight: 2.0,
      fineWeight: 1.832,
    }

    const replayed = await manufacturingRepository.returnMaterial(
      testOrderId,
      duplicateReturnDto,
      testCompanyId,
      testBranchId,
      'test-user-id'
    )
    assert.ok(replayed, 'Replayed call must return original transaction')

    // Verify custody was NOT decremented again (still 8 g, not 6 g)
    const karigarDetails = await karigarsRepository.getById(testKarigarId, { companyId: testCompanyId, branchId: testBranchId })
    assert.equal(karigarDetails.materialBalance, 8.0, 'Custody must not double-decrement on duplicate idempotency key')

    // Stock was NOT incremented again (still 42 g, not 44 g)
    const item = await prisma.inventoryItem.findUniqueOrThrow({ where: { id: testInventoryItemId } })
    assert.equal(Number(item.grossWeight), 42.0)
  })
})
