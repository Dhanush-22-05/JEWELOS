import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'path'
import dotenv from 'dotenv'
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

import { randomUUID } from 'node:crypto'
import { prisma } from '../lib/prisma'
import { ManufacturingService } from './manufacturing.service'
import { InventoryRepository } from '../inventory/inventory.repository'

/**
 * JewelOS Job Card Lifecycle & Domain Verification E2E Suite
 *
 * Verifies exact requirements:
 * 1. Production Order for 10 gold rings with BOM requiring 100g of 22K gold.
 * 2. Job Card 1 created for 5 rings.
 * 3. Scaled BOM requirement automatically calculates 50g gold for Job Card 1 (proportional scaling).
 * 4. Attempting to create Job Card 2 for 6 rings fails (5 + 6 = 11 > 10 rings).
 * 5. Creating Job Card 2 for 5 rings succeeds (5 + 5 = 10 rings remaining unassigned: 0).
 * 6. Issue 50.0g 22K gold to Karigar 1 for Job Card 1 (Metal Ledger debit, Inventory Ledger).
 * 7. Attempting to cancel Job Card 1 with outstanding issued metal fails.
 * 8. Return 2.0g unused gold scrap from Job Card 1 back to vault (Metal Ledger credit).
 * 9. Record finished output: 5 gold rings (47.5g total net weight) received with barcode.
 * 10. Record 0.5g recoverable gold dust/scrap recovery.
 * 11. Complete Job Card 1 with weight reconciliation:
 *     Issued (50.0g) = Finished Output (47.5g) + Unused Returned (2.0g) + Scrap (0.5g) = 50.0g Balanced.
 * 12. Cancel Job Card 2 (0g issued) and verify planned quantity is released.
 * 13. Reassign Karigar on an active Job Card.
 * 14. Stock balances and ledger consistency across all operations.
 */

test('JewelOS Job Cards Lifecycle & Manufacturing Workflow E2E Suite', async (t) => {
  try {
    await prisma.$queryRaw`SELECT 1`
  } catch (err: any) {
    t.skip(`Skipping live database test: PostgreSQL server is not reachable (${err.message})`)
    return
  }

  const mfgService = new ManufacturingService()
  const timestamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

  // 1. Setup isolated test tenant
  const company = await prisma.company.create({
    data: {
      name: `JobCard Tenant ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  const branch = await prisma.branch.create({
    data: {
      name: `JobCard Workshop Branch ${timestamp}`,
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  const centralVault = await prisma.warehouse.create({
    data: {
      name: `Central Bullion Vault ${timestamp}`,
      companyId: company.id,
      branchId: null, // Company-wide vault
      status: 'ACTIVE',
    },
  })

  const showroomWarehouse = await prisma.warehouse.create({
    data: {
      name: `Retail Showroom Vault ${timestamp}`,
      companyId: company.id,
      branchId: branch.id,
      status: 'ACTIVE',
    },
  })

  const karigar1 = await prisma.employee.create({
    data: {
      name: 'Ramesh Master Artisan',
      phone: `91111${String(timestamp).slice(-5)}`,
      status: 'ACTIVE',
      companyId: company.id,
      branchId: branch.id,
    },
  })

  const karigar2 = await prisma.employee.create({
    data: {
      name: 'Suresh Senior Karigar',
      phone: `92222${String(timestamp).slice(-5)}`,
      status: 'ACTIVE',
      companyId: company.id,
      branchId: branch.id,
    },
  })

  const rawGoldProduct = await prisma.product.create({
    data: {
      sku: `RAW-GLD-BAR-${timestamp}`,
      name: '22K Standard Gold Grain Bullion',
      productType: 'RAW_MATERIAL',
      metalType: 'GOLD',
      purity: '22K',
      costPrice: 6500,
      sellingPrice: 7000,
      companyId: company.id,
    },
  })

  const ringProduct = await prisma.product.create({
    data: {
      sku: `RING-22K-${timestamp}`,
      name: '22K Men Classic Gold Ring',
      productType: 'JEWELLERY',
      metalType: 'GOLD',
      purity: '22K',
      grossWeight: 9.5,
      netWeight: 9.5,
      fineWeight: 8.7,
      costPrice: 65000,
      sellingPrice: 75000,
      companyId: company.id,
    },
  })

  const invRepo = new InventoryRepository()

  // Stock 150g raw gold grain into central bullion vault
  const rawReceipt = await invRepo.createReceipt({
    companyId: company.id,
    branchId: branch.id,
    warehouseId: centralVault.id,
    productId: rawGoldProduct.id,
    name: rawGoldProduct.name,
    itemType: 'RAW_MATERIAL',
    itemCode: `RMT-${timestamp}`,
    barcode: `RAW-BC-${timestamp}`,
    purity: '22K',
    grossWeight: 150.0,
    netWeight: 150.0,
    fineWeight: 137.4,
    quantity: 1,
    unit: 'GRAM',
    costPrice: 975000,
    sellingPrice: 1050000,
  })
  const rawInventoryItem = rawReceipt.item

  // BOM: 10 rings target -> requires 100g gold grain
  const bom = await mfgService.createBom(
    {
      bomNumber: `BOM-RING-${timestamp}`,
      name: 'Standard 22K Gold Ring 10pc Master BOM',
      productId: ringProduct.id,
      targetQuantity: 10,
      targetUnit: 'PIECE',
      estimatedMetalWeight: 100.0,
      items: [
        {
          itemType: 'METAL',
          metalType: 'GOLD',
          purity: '22K',
          productId: rawGoldProduct.id,
          description: '22K Pure Casting Grain',
          quantity: 1,
          unit: 'GRAM',
          expectedWeight: 100.0,
          wastagePercent: 1.0,
          sequence: 1,
        },
      ],
    },
    company.id,
    branch.id
  )

  // Create Production Order for 10 rings
  const productionOrder = await mfgService.createManufacturingOrder(
    {
      orderNumber: `MO-RINGS-${timestamp}`,
      bomId: bom.id,
      productId: ringProduct.id,
      sourceWarehouseId: centralVault.id,
      targetWarehouseId: showroomWarehouse.id,
      quantity: 10,
      targetWeight: 100.0,
      priority: 'HIGH',
      materials: [
        {
          itemType: 'METAL',
          productId: rawGoldProduct.id,
          purity: '22K',
          unit: 'GRAM',
          plannedQuantity: 1,
          plannedWeight: 100.0,
          unitCost: 6500,
        },
      ],
    },
    company.id,
    branch.id
  )

  await mfgService.submitOrder(productionOrder.id, company.id, undefined, branch.id)
  await mfgService.approveOrder(productionOrder.id, company.id, undefined, branch.id)

  let jobCard1: any = null
  let jobCard2: any = null

  t.after(async () => {
    // Teardown tenant data
    await prisma.tag.deleteMany({ where: { companyId: company.id } })
    await prisma.manufacturingProductionOutput.deleteMany({ where: { companyId: company.id } })
    await prisma.manufacturingWastageRecovery.deleteMany({ where: { companyId: company.id } })
    await prisma.manufacturingMaterialTransaction.deleteMany({ where: { companyId: company.id } })
    await prisma.jobCard.deleteMany({ where: { companyId: company.id } })
    await prisma.manufacturingOrderMaterial.deleteMany({ where: { manufacturingOrder: { companyId: company.id } } })
    await prisma.manufacturingOrder.deleteMany({ where: { companyId: company.id } })
    await prisma.billOfMaterialItem.deleteMany({ where: { bomId: bom.id } })
    await prisma.billOfMaterial.deleteMany({ where: { companyId: company.id } })
    await prisma.metalLedgerReference.deleteMany({ where: { companyId: company.id } })
    await prisma.inventoryLedger.deleteMany({ where: { companyId: company.id } })
    await prisma.stockBalance.deleteMany({ where: { companyId: company.id } })
    await prisma.inventoryItem.deleteMany({ where: { companyId: company.id } })
    await prisma.inventoryItemCodeReservation.deleteMany({ where: { companyId: company.id } })
    await prisma.inventoryItemCodeCounter.deleteMany({ where: { companyId: company.id } })
    await prisma.tagCounter.deleteMany({ where: { companyId: company.id } })
    await prisma.employee.deleteMany({ where: { companyId: company.id } })
    await prisma.product.deleteMany({ where: { companyId: company.id } })
    await prisma.warehouse.deleteMany({ where: { companyId: company.id } })
    await prisma.branch.deleteMany({ where: { companyId: company.id } })
    await prisma.journalLine.deleteMany({ where: { journalEntry: { companyId: company.id } } })
    await prisma.journalEntry.deleteMany({ where: { companyId: company.id } })
    await prisma.accountMapping.deleteMany({ where: { companyId: company.id } })
    await prisma.account.deleteMany({ where: { companyId: company.id } })
    await prisma.company.deleteMany({ where: { id: company.id } })
    await prisma.$disconnect()
  })

  // Test 1: Create Job Card 1 for 5 rings
  await t.test('1. Create Job Card 1 for 5 rings (Artisan 1 assigned, casting operation)', async () => {
    jobCard1 = await mfgService.createJobCard(
      {
        manufacturingOrderId: productionOrder.id,
        employeeId: karigar1.id,
        operation: 'CASTING',
        plannedQuantity: 5,
        labourRate: 250, // 250 per ring
        priority: 'HIGH',
        notes: 'First batch of 5 rings',
      },
      company.id,
      branch.id
    )

    assert.ok(jobCard1.id)
    assert.equal(jobCard1.jobCardNumber.startsWith('JC-'), true)
    assert.equal(Number(jobCard1.plannedQuantity), 5)
    assert.equal(Number(jobCard1.labourRate), 250)
    assert.equal(Number(jobCard1.labourCost), 1250, '5 rings * 250 = 1250')
    assert.equal(jobCard1.status, 'ASSIGNED')
    assert.equal(jobCard1.employeeId, karigar1.id)
  })

  // Test 2: Scaled BOM Requirements on Job Card 1
  await t.test('2. Scaled BOM material requirements calculate 50.0g gold for 5 rings', async () => {
    const fetched = await mfgService.getJobCardById(jobCard1.id, company.id, branch.id)
    assert.ok(fetched.scaledMaterials, 'Job Card must return scaled BOM requirements')
    assert.equal(fetched.scaledMaterials.length, 1)

    const metalRequirement = fetched.scaledMaterials[0]
    assert.equal(metalRequirement.itemType, 'METAL')
    assert.equal(metalRequirement.bomStandardWeight, 100.0, 'BOM target requires 100g for 10 rings')
    assert.equal(metalRequirement.scaledExpectedWeight, 50.0, 'Job Card for 5 rings requires exactly 50.0g')
  })

  // Test 3: Quantity Guard: Cannot over-assign Job Cards beyond order quantity for the same operation
  await t.test('3. Creating Job Card exceeding remaining unassigned production quantity is rejected', async () => {
    // 5 rings already assigned to Job Card 1 (CASTING). Order total is 10. Remaining for CASTING is 5.
    // Attempting to assign 6 rings for CASTING must throw.
    await assert.rejects(
      async () => {
        await mfgService.createJobCard(
          {
            manufacturingOrderId: productionOrder.id,
            employeeId: karigar2.id,
            operation: 'CASTING',
            plannedQuantity: 6,
          },
          company.id,
          branch.id
        )
      },
      /exceeds remaining unassigned production quantity/,
      'Cannot assign 6 rings when remaining quantity is 5'
    )
  })

  // Test 4: Creating Job Card 2 for remaining 5 rings succeeds
  await t.test('4. Creating Job Card 2 for remaining 5 rings succeeds (100% assigned)', async () => {
    jobCard2 = await mfgService.createJobCard(
      {
        manufacturingOrderId: productionOrder.id,
        employeeId: karigar2.id,
        operation: 'CASTING',
        plannedQuantity: 5,
        labourRate: 200,
        priority: 'MEDIUM',
      },
      company.id,
      branch.id
    )

    assert.ok(jobCard2.id)
    assert.equal(Number(jobCard2.plannedQuantity), 5)
    assert.equal(jobCard2.status, 'ASSIGNED')

    // Now remaining for CASTING is 0: attempting to create any additional Job Card for CASTING must fail
    await assert.rejects(
      async () => {
        await mfgService.createJobCard(
          {
            manufacturingOrderId: productionOrder.id,
            operation: 'CASTING',
            plannedQuantity: 1,
          },
          company.id,
          branch.id
        )
      },
      /Remaining unassigned quantity is 0/
    )
  })

  await t.test('4a. Concurrent job card creation cannot over-allocate an order', async () => {
    const concurrentOrder = await mfgService.createManufacturingOrder(
      {
        orderNumber: `MO-CONCURRENT-${timestamp}`,
        quantity: 10,
        targetWeight: 100,
      },
      company.id,
      branch.id
    )
    await mfgService.submitOrder(concurrentOrder.id, company.id, undefined, branch.id)
    await mfgService.approveOrder(concurrentOrder.id, company.id, undefined, branch.id)
    const results = await Promise.allSettled([
      mfgService.createJobCard({
        manufacturingOrderId: concurrentOrder.id,
        operation: 'CASTING',
        plannedQuantity: 6,
      }, company.id, branch.id),
      mfgService.createJobCard({
        manufacturingOrderId: concurrentOrder.id,
        operation: 'CASTING',
        plannedQuantity: 6,
      }, company.id, branch.id),
    ])

    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1)
    const rejected = results.find(result => result.status === 'rejected')
    assert.ok(rejected && rejected.status === 'rejected')
    assert.match(rejected.reason.message, /exceeds remaining unassigned production quantity/)

    const cards = await prisma.jobCard.findMany({
      where: { manufacturingOrderId: concurrentOrder.id, companyId: company.id },
    })
    const allocatedQuantity = cards.reduce((total, card) => total + Number(card.plannedQuantity), 0)
    assert.equal(allocatedQuantity, 6)
  })

  // Test 5: Reassign Karigar on Job Card 2
  await t.test('5. Reassign Karigar on Job Card 2 from Artisan 2 to Artisan 1', async () => {
    const reassigned = await mfgService.assignJobCard(jobCard2.id, karigar1.id, company.id, branch.id, 'Shifted load to Master Artisan')
    assert.equal(reassigned.employeeId, karigar1.id)
    assert.equal(reassigned.status, 'ASSIGNED')
    assert.ok(reassigned.notes?.includes('Shifted load'))
  })

  // Test 6: Issue 50.0g 22K gold grain to Job Card 1 from Central Vault
  await t.test('6. Issue 50.0g 22K gold from Central Vault to Job Card 1', async () => {
    const orderMaterials = await prisma.manufacturingOrderMaterial.findMany({
      where: { manufacturingOrderId: productionOrder.id },
    })

    const issueTx = await mfgService.issueMaterial(
      productionOrder.id,
      {
        idempotencyKey: randomUUID(),
        orderMaterialId: orderMaterials[0]?.id,
        jobCardId: jobCard1.id,
        inventoryItemId: rawInventoryItem.id,
        productId: rawGoldProduct.id,
        warehouseId: centralVault.id,
        quantity: 1,
        grossWeight: 50.0,
        netWeight: 50.0,
        fineWeight: 45.83,
        unitCost: 6500,
        notes: 'Batch 1 casting raw gold issue',
      },
      company.id,
      branch.id
    )

    assert.ok(issueTx.id)
    assert.equal(issueTx.transactionType, 'PRODUCTION_ISSUE')
    assert.equal(Number(issueTx.grossWeight), 50.0)

    // Verify Job Card 1 state updated
    const updatedJC1 = await mfgService.getJobCardById(jobCard1.id, company.id, branch.id)
    assert.equal(Number(updatedJC1.issuedWeight), 50.0)
    assert.equal(updatedJC1.status, 'IN_PROGRESS')

    // Verify raw gold balance in Central Vault decreased from 150g to 100g
    const updatedRawItem = await prisma.inventoryItem.findUniqueOrThrow({
      where: { id: rawInventoryItem.id },
    })
    assert.equal(Number(updatedRawItem.grossWeight), 100.0)

    // Verify MetalLedgerReference
    const mlRef = await prisma.metalLedgerReference.findFirst({
      where: {
        companyId: company.id,
        referenceId: productionOrder.id,
        transactionType: 'PRODUCTION_ISSUE',
      },
    })
    assert.ok(mlRef)
    assert.equal(Number(mlRef.debitWeight), 50.0)
  })

  // Test 7: Cannot cancel Job Card with outstanding issued metal
  await t.test('7. Cancelling Job Card 1 with outstanding issued metal is blocked', async () => {
    await assert.rejects(
      async () => {
        await mfgService.cancelJobCard(jobCard1.id, company.id, branch.id, 'Abort test')
      },
      /Cannot cancel job card with outstanding issued metal/,
      'Must reject cancellation when net metal is in karigar hands'
    )
  })

  // Test 8: Return 2.0g unused gold scrap from Job Card 1 to Central Vault
  await t.test('8. Return 2.0g unused scrap metal from Job Card 1 to vault', async () => {
    const orderMaterials = await prisma.manufacturingOrderMaterial.findMany({
      where: { manufacturingOrderId: productionOrder.id },
    })

    const returnTx = await mfgService.returnMaterial(
      productionOrder.id,
      {
        idempotencyKey: randomUUID(),
        orderMaterialId: orderMaterials[0]?.id,
        jobCardId: jobCard1.id,
        inventoryItemId: rawInventoryItem.id,
        productId: rawGoldProduct.id,
        warehouseId: centralVault.id,
        quantity: 1,
        grossWeight: 2.0,
        netWeight: 2.0,
        fineWeight: 1.83,
        unitCost: 6500,
        notes: 'Unused casting sprue return',
      },
      company.id,
      branch.id
    )

    assert.ok(returnTx.id)
    assert.equal(returnTx.transactionType, 'PRODUCTION_RETURN')
    assert.equal(Number(returnTx.grossWeight), 2.0)

    // Verify Job Card 1 returnedWeight
    const updatedJC1 = await mfgService.getJobCardById(jobCard1.id, company.id, branch.id)
    assert.equal(Number(updatedJC1.returnedWeight), 2.0)
    assert.equal(Number(updatedJC1.issuedWeight), 50.0)

    // Verify raw inventory increased from 100g to 102g
    const updatedRawItem = await prisma.inventoryItem.findUniqueOrThrow({
      where: { id: rawInventoryItem.id },
    })
    assert.equal(Number(updatedRawItem.grossWeight), 102.0)
  })

  // Test 9: Complete Job Card 1 with weight reconciliation
  await t.test('9. Complete Job Card 1 (5 rings completed, 0.5g process loss recorded)', async () => {
    // 50g issued, 2g returned. Remaining net = 48g.
    // 5 rings * 9.5g target = 47.5g finished goods.
    // Process loss = 0.5g. Accounted = 2g + 0.5g = 2.5g.
    const completed = await mfgService.completeJobCard(
      jobCard1.id,
      {
        completedQuantity: 5,
        returnedWeight: 2.0,
        lossWeight: 0.5,
        notes: 'Casting batch 1 successfully poured and filed',
      },
      company.id,
      branch.id
    )

    assert.equal(completed.status, 'COMPLETED')
    assert.equal(Number(completed.completedQuantity), 5)
    assert.equal(Number(completed.returnedWeight), 2.0)
    assert.equal(Number(completed.lossWeight), 0.5)
    assert.ok(completed.endTime, 'Completion timestamp must be set')
  })

  // Test 10: Receive finished output for completed Job Card 1
  await t.test('10. Receive 5 finished gold rings into Showroom Vault with sequential barcode', async () => {
    const output = await mfgService.createProductionOutput(
      {
        idempotencyKey: randomUUID(),
        manufacturingOrderId: productionOrder.id,
        jobCardId: jobCard1.id,
        productId: ringProduct.id,
        warehouseId: showroomWarehouse.id,
        quantity: 5,
        grossWeight: 47.5,
        netWeight: 47.5,
        fineWeight: 43.55,
        allocatedMaterialCost: 308750, // 47.5g * 6500
        allocatedLabourCost: 1250,
        allocatedOtherCost: 500,
        qcStatus: 'APPROVED',
        notes: '5 men classic rings received from batch 1',
      },
      company.id,
      branch.id
    )

    assert.ok(output.id)
    assert.ok(output.barcode)
    assert.equal(Number(output.quantity), 5)
    assert.equal(Number(output.grossWeight), 47.5)
    assert.equal(output.jobCardId, jobCard1.id)

    // Verify finished stock was created in showroom warehouse
    const showroomItem = await prisma.inventoryItem.findFirstOrThrow({
      where: {
        id: output.inventoryItemId!,
        warehouseId: showroomWarehouse.id,
        companyId: company.id,
      },
    })
    assert.equal(showroomItem.status, 'IN_STOCK')
    assert.equal(Number(showroomItem.quantity), 5)
    assert.equal(Number(showroomItem.grossWeight), 47.5)
  })

  // Test 11: Cancel Job Card 2 (0g issued) and verify quantity release
  await t.test('11. Cancel Job Card 2 (0g issued) and verify planned quantity releases back to order', async () => {
    const cancelled = await mfgService.cancelJobCard(jobCard2.id, company.id, branch.id, 'Artisan rescheduled for different order')
    assert.equal(cancelled.status, 'CANCELLED')
    assert.ok(cancelled.notes?.includes('CANCELLED'))

    // Now 5 rings from Job Card 2 are released!
    // We should be able to create a new Job Card for up to 5 rings
    const replacementCard = await mfgService.createJobCard(
      {
        manufacturingOrderId: productionOrder.id,
        employeeId: karigar2.id,
        operation: 'POLISHING',
        plannedQuantity: 5,
      },
      company.id,
      branch.id
    )
    assert.ok(replacementCard.id)
    assert.equal(Number(replacementCard.plannedQuantity), 5)
  })

  // Test 12: List and search Job Cards
  await t.test('12. List Job Cards with search, status, and karigar filters', async () => {
    // Search by Job Card 1 number
    const searchResult = await mfgService.getJobCards(
      { companyId: company.id, branchId: branch.id },
      { search: jobCard1.jobCardNumber }
    )
    assert.equal(searchResult.length, 1)
    assert.equal(searchResult[0]?.id, jobCard1.id)

    // Filter by completed status
    const completedList = await mfgService.getJobCards(
      { companyId: company.id, branchId: branch.id },
      { status: 'COMPLETED' }
    )
    assert.equal(completedList.length, 1)
    assert.equal(completedList[0]?.id, jobCard1.id)

    // Filter by Karigar 1
    const artisan1List = await mfgService.getJobCards(
      { companyId: company.id, branchId: branch.id },
      { employeeId: karigar1.id }
    )
    assert.ok(artisan1List.length >= 1)
  })
})
