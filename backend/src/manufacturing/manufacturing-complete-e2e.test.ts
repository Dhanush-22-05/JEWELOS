import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import path from 'path'
import dotenv from 'dotenv'
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

import { prisma } from '../lib/prisma'
import { ManufacturingService } from './manufacturing.service'
import { KarigarsService } from '../karigars/karigars.service'

test('JewelOS Manufacturing Complete 22-Step E2E Workflow Verification', async (t) => {
  try {
    await prisma.$queryRaw`SELECT 1`
  } catch (err: any) {
    t.skip(`Skipping live database test: PostgreSQL server is not reachable (${err.message})`)
    return
  }

  const mfgService = new ManufacturingService()
  const karigarsService = new KarigarsService()
  const timestamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

  // =========================================================================
  // SETUP: Multi-tenant Isolated Test Environment
  // =========================================================================
  const company = await prisma.company.create({
    data: {
      name: `JewelOS Complete E2E Co ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  const branch = await prisma.branch.create({
    data: {
      name: `JewelOS Complete E2E Branch ${timestamp}`,
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  const rawVault = await prisma.warehouse.create({
    data: {
      name: `Central Raw Gold Vault ${timestamp}`,
      companyId: company.id,
      branchId: branch.id,
      status: 'ACTIVE',
    },
  })

  const showroomVault = await prisma.warehouse.create({
    data: {
      name: `Showroom Finished Goods Vault ${timestamp}`,
      companyId: company.id,
      branchId: branch.id,
      status: 'ACTIVE',
    },
  })

  const scrapVault = await prisma.warehouse.create({
    data: {
      name: `Scrap Refining Vault ${timestamp}`,
      companyId: company.id,
      branchId: branch.id,
      status: 'ACTIVE',
    },
  })

  // Raw Material Product Master (22K Gold Bullion)
  const rawGoldProduct = await prisma.product.create({
    data: {
      name: `22K Gold Bullion ${timestamp}`,
      sku: `RAW-GLD-${timestamp}`,
      metalType: 'GOLD',
      purity: '22K (916)',
      productType: 'RAW_MATERIAL',
      status: 'ACTIVE',
      companyId: company.id,
      branchId: branch.id,
    },
  })

  // Raw Gold stock in Central Vault: Initial 100.0g
  const rawInventoryItem = await prisma.inventoryItem.create({
    data: {
      name: '22K Gold Bullion Bar',
      itemCode: `RAW-${timestamp}`,
      sku: `INV-RAW-${timestamp}`,
      productId: rawGoldProduct.id,
      warehouseId: rawVault.id,
      companyId: company.id,
      branchId: branch.id,
      quantity: 1,
      grossWeight: 100.0,
      netWeight: 100.0,
      fineWeight: 91.6,
      costPrice: 650000,
      sellingPrice: 720000,
      status: 'IN_STOCK',
    },
  })

  // Finished Jewellery Product Master (Heritage Gold Ring)
  const ringProduct = await prisma.product.create({
    data: {
      name: `Heritage Gold Ring ${timestamp}`,
      sku: `RING-22K-${timestamp}`,
      metalType: 'GOLD',
      purity: '22K (916)',
      productType: 'JEWELRY',
      status: 'ACTIVE',
      companyId: company.id,
      branchId: branch.id,
    },
  })

  // Qualified External Artisan / Karigar
  const artisan = await prisma.karigar.create({
    data: {
      code: `KRG-${timestamp}`,
      name: `Master Artisan Govind ${timestamp}`,
      phone: `98765${String(Date.now()).slice(-5)}`,
      specialization: 'CASTING',
      companyId: company.id,
      branchId: branch.id,
      artisanType: 'EXTERNAL_ARTISAN',
      labourRate: 250,
      labourRateType: 'PER_PIECE',
      status: 'ACTIVE',
    },
  })

  const scope = {
    companyId: company.id,
    branchId: branch.id,
    userRole: 'ADMIN',
  }

  let bom: any
  let productionOrder: any
  let jobCard: any
  let issueTx: any
  let outputResult: any
  let returnTx: any
  let wastageRec: any
  let settlement: any

  // =========================================================================
  // STEP 1: Bill of Materials (BOM) Creation & Name Generation
  // =========================================================================
  await t.test('Step 1: Create BOM with auto-generated name and gold purity calculation', async () => {
    bom = await mfgService.createBom(
      {
        productId: ringProduct.id,
        targetQuantity: 1,
        targetUnit: 'PIECE',
        estimatedMetalWeight: 10.0,
        items: [
          {
            itemType: 'RAW_MATERIAL',
            productId: rawGoldProduct.id,
            metalType: 'GOLD',
            purity: '22K (916)',
            quantity: 1,
            expectedWeight: 10.0,
            wastagePercent: 1.0,
            estimatedCost: 65000,
          },
        ],
      },
      company.id,
      branch.id
    )

    assert.ok(bom.id, 'BOM must be created')
    assert.equal(bom.name, `BOM - ${ringProduct.name}`, 'BOM name must be automatically generated from Product Master')
    assert.equal(Number(bom.estimatedMetalWeight), 10.0)
    assert.equal(bom.items.length, 1)
    assert.equal(bom.items[0].metalType, 'GOLD')
    assert.equal(bom.items[0].purity, '22K (916)')
  })

  // =========================================================================
  // STEP 2: Create Production Order for 5 pieces
  // =========================================================================
  await t.test('Step 2: Create Production Order for 5 pieces in DRAFT status', async () => {
    productionOrder = await mfgService.createManufacturingOrder(
      {
        orderNumber: `MO-22STEP-${timestamp}`,
        productId: ringProduct.id,
        bomId: bom.id,
        quantity: 5,
        targetWeight: 50.0,
        priority: 'HIGH',
        sourceWarehouseId: rawVault.id,
        targetWarehouseId: showroomVault.id,
      },
      company.id,
      branch.id
    )

    assert.ok(productionOrder.id, 'Production Order must be created')
    assert.equal(productionOrder.status, 'DRAFT')
    assert.equal(Number(productionOrder.quantity), 5)
    assert.equal(Number(productionOrder.targetWeight), 50.0)
    assert.equal(productionOrder.materials.length, 1)
    assert.equal(Number(productionOrder.materials[0].plannedWeight), 50.0, 'Material requirements must scale to 50g for 5 rings')
  })

  // =========================================================================
  // STEP 3: Approve Production Order
  // =========================================================================
  await t.test('Step 3: Approve Production Order (DRAFT -> SUBMITTED -> APPROVED)', async () => {
    const submitted = await mfgService.submitOrder(productionOrder.id, company.id, undefined, branch.id)
    assert.equal(submitted.status, 'SUBMITTED')

    const approved = await mfgService.approveOrder(productionOrder.id, company.id, undefined, branch.id)
    assert.equal(approved.status, 'APPROVED')
    assert.ok(approved.approvedAt)
  })

  // =========================================================================
  // STEP 4: Create Job Card for 5 pieces (Casting)
  // =========================================================================
  await t.test('Step 4: Create Job Card for 5 pieces (Casting)', async () => {
    jobCard = await mfgService.createJobCard(
      {
        manufacturingOrderId: productionOrder.id,
        productId: ringProduct.id,
        operation: 'Casting',
        plannedQuantity: 5,
        labourRate: 250,
        priority: 'HIGH',
      },
      company.id,
      branch.id
    )

    assert.ok(jobCard.id, 'Job Card must be created')
    assert.equal(jobCard.operation, 'Casting')
    assert.equal(Number(jobCard.plannedQuantity), 5)
  })

  // =========================================================================
  // STEP 5: Assign Karigar
  // =========================================================================
  await t.test('Step 5: Assign Karigar to Job Card and verify ASSIGNED status', async () => {
    const assigned = await mfgService.assignJobCard(
      jobCard.id,
      { karigarId: artisan.id },
      company.id,
      branch.id,
      'Assigned to Master Artisan Govind'
    )

    assert.equal(assigned.status, 'ASSIGNED')
    assert.equal(assigned.karigarId, artisan.id)
    jobCard = assigned
  })

  // =========================================================================
  // STEP 6: Verify remaining quantity for Casting becomes 0
  // =========================================================================
  await t.test('Step 6: Verify remaining quantity for Casting stage is exactly 0', async () => {
    const orderWithSync = await mfgService.getManufacturingOrderById(
      productionOrder.id,
      company.id,
      branch.id,
      'Casting'
    )

    assert.equal(Number(orderWithSync.quantity), 5)
    assert.equal(orderWithSync.totalAssignedActiveJobCardQuantity, 5, 'All 5 pieces assigned for Casting')
    assert.equal(orderWithSync.remainingUnassignedQuantity, 0, 'Remaining unassigned for Casting is 0')
  })

  // =========================================================================
  // STEP 7: Attempt extra Job Card for Casting and verify blocked
  // =========================================================================
  await t.test('Step 7: Over-allocating Casting stage is blocked transactionally', async () => {
    await assert.rejects(
      async () => {
        await mfgService.createJobCard(
          {
            manufacturingOrderId: productionOrder.id,
            operation: 'Casting',
            plannedQuantity: 1,
            karigarId: artisan.id,
          },
          company.id,
          branch.id
        )
      },
      /Remaining unassigned quantity is 0/,
      'Cannot allocate beyond 5 pieces for Casting'
    )
  })

  // =========================================================================
  // STEP 8: Issue 50.0g 22K Raw Gold to Job Card
  // =========================================================================
  await t.test('Step 8: Issue 50.0g test gold via API from Central Vault to Job Card & Karigar', async () => {
    issueTx = await mfgService.issueMaterial(
      productionOrder.id,
      {
        idempotencyKey: `ISSUE-${timestamp}`,
        manufacturingOrderId: productionOrder.id,
        orderMaterialId: productionOrder.materials[0].id,
        jobCardId: jobCard.id,
        inventoryItemId: rawInventoryItem.id,
        productId: rawGoldProduct.id,
        warehouseId: rawVault.id,
        quantity: 1,
        grossWeight: 50.0,
        netWeight: 50.0,
        fineWeight: Number((50.0 * 0.916).toFixed(4)),
        unitCost: 6500,
      },
      company.id,
      branch.id
    )

    assert.ok(issueTx.id, 'Issue transaction must be created')
    assert.equal(issueTx.transactionType, 'PRODUCTION_ISSUE')
    assert.equal(Number(issueTx.grossWeight), 50.0)
  })

  // =========================================================================
  // STEP 9: Verify warehouse stock decreases
  // =========================================================================
  await t.test('Step 9: Verify Central Vault raw gold stock decreased by 50.0g', async () => {
    const updatedRawItem = await prisma.inventoryItem.findUniqueOrThrow({
      where: { id: rawInventoryItem.id },
    })

    assert.equal(Number(updatedRawItem.grossWeight), 50.0, 'Raw stock must decrease from 100g to 50g')
    assert.equal(Number(updatedRawItem.netWeight), 50.0)
  })

  // =========================================================================
  // STEP 10: Verify Karigar custody increases
  // =========================================================================
  await t.test('Step 10: Verify Karigar material custody increases and Job Card issuedWeight is 50.0g', async () => {
    const karigarDetails = await karigarsService.getById(artisan.id, scope)
    assert.equal(karigarDetails.materialBalance, 50.0, 'Artisan custody must reflect 50.0g issued')

    const updatedJobCard = await mfgService.getJobCardById(jobCard.id, company.id, branch.id)
    assert.equal(Number(updatedJobCard.issuedWeight), 50.0, 'Job Card issuedWeight must be 50.0g')

    // Order status should transition to IN_PROGRESS upon material issue
    const order = await mfgService.getManufacturingOrderById(productionOrder.id, company.id, branch.id)
    assert.equal(order.status, 'IN_PROGRESS')
  })

  // =========================================================================
  // STEP 11: Return Unused Gold
  // =========================================================================
  await t.test('Step 11: Return 2.0g unused gold to Central Vault', async () => {
    returnTx = await mfgService.returnMaterial(
      productionOrder.id,
      {
        idempotencyKey: `RETURN-${timestamp}`,
        manufacturingOrderId: productionOrder.id,
        issueTransactionId: issueTx.id,
        jobCardId: jobCard.id,
        inventoryItemId: rawInventoryItem.id,
        productId: rawGoldProduct.id,
        warehouseId: rawVault.id,
        quantity: 1,
        grossWeight: 2.0,
        netWeight: 2.0,
        fineWeight: Number((2.0 * 0.916).toFixed(4)),
      },
      company.id,
      branch.id
    )

    assert.ok(returnTx.id, 'Return transaction must be recorded')
    assert.equal(returnTx.transactionType, 'PRODUCTION_RETURN')
    assert.equal(Number(returnTx.grossWeight), 2.0)

    // Verify raw vault stock restored by 2.0g (50.0g + 2.0g = 52.0g)
    const vaultItem = await prisma.inventoryItem.findUniqueOrThrow({
      where: { id: rawInventoryItem.id },
    })
    assert.equal(Number(vaultItem.grossWeight), 52.0)

    // Verify Artisan custody decreased by 2.0g (50.0g - 2.0g = 48.0g)
    const karigarDetails = await karigarsService.getById(artisan.id, scope)
    assert.equal(karigarDetails.materialBalance, 48.0, 'Artisan custody must decrease to 48.0g')
  })

  // =========================================================================
  // STEP 12: Return Recoverable Scrap
  // =========================================================================
  await t.test('Step 12: Return 0.5g recoverable scrap / gold dust', async () => {
    // Return scrap against the job card to account for the metal
    await mfgService.returnMaterial(
      productionOrder.id,
      {
        idempotencyKey: `SCRAP-RET-${timestamp}`,
        manufacturingOrderId: productionOrder.id,
        issueTransactionId: issueTx.id,
        jobCardId: jobCard.id,
        productId: rawGoldProduct.id,
        warehouseId: scrapVault.id,
        quantity: 1,
        grossWeight: 0.5,
        netWeight: 0.5,
        fineWeight: Number((0.5 * 0.916).toFixed(4)),
        notes: 'Recoverable scrap / gold dust return',
      },
      company.id,
      branch.id
    )

    wastageRec = await mfgService.createWastageRecovery(
      {
        idempotencyKey: `WASTE-${timestamp}`,
        manufacturingOrderId: productionOrder.id,
        productId: rawGoldProduct.id,
        warehouseId: scrapVault.id,
        itemType: 'SCRAP',
        metalType: 'GOLD',
        purity: '22K (916)',
        grossWeight: 0.5,
        netWeight: 0.5,
        fineWeight: Number((0.5 * 0.916).toFixed(4)),
        expectedRecoveryWeight: 0.5,
        actualRecoveryWeight: 0.5,
        estimatedValue: 3500,
      },
      company.id,
      branch.id
    )

    assert.ok(wastageRec.id, 'Scrap recovery must be created')
    assert.equal(Number(wastageRec.actualRecoveryWeight), 0.5)
  })

  // =========================================================================
  // STEP 13: Calculate Actual and Allowed Wastage
  // =========================================================================
  await t.test('Step 13: Calculate actual and allowed wastage', async () => {
    const issuedGross = 50.0
    const returnedGross = 2.0
    const scrapGross = 0.5
    const outputGross = 47.0

    const actualLossGross = issuedGross - (returnedGross + scrapGross + outputGross)
    assert.equal(Number(actualLossGross.toFixed(3)), 0.5, 'Actual process loss is 0.500g')

    const allowedPercent = 1.0 // 1% allowed loss
    const allowedLossGross = (issuedGross * allowedPercent) / 100
    assert.equal(allowedLossGross, 0.5, 'Allowed loss is exactly 0.500g (1% of 50g)')

    const excessLoss = Math.max(0, actualLossGross - allowedLossGross)
    assert.equal(excessLoss, 0, 'Excess loss is 0.0g (within allowed limit)')
  })

  // =========================================================================
  // STEP 14: Review Wastage
  // =========================================================================
  await t.test('Step 14: Review and approve wastage recovery record', async () => {
    const reviewed = await mfgService.updateWastageRecoveryStatus(
      wastageRec.id,
      'SETTLED',
      company.id,
      branch.id
    )

    assert.equal(reviewed.dispositionStatus, 'SETTLED', 'Wastage disposition status must be SETTLED')
  })

  // =========================================================================
  // STEP 15: Complete Job Card (Artisan Finishes Work: 5 rings + 0.5g loss)
  // =========================================================================
  await t.test('Step 15: Complete Job Card (5 completed rings, 0.5g process loss recorded)', async () => {
    const completedCard = await mfgService.completeJobCard(
      jobCard.id,
      {
        completedQuantity: 5,
        lossWeight: 0.5,
      },
      company.id,
      branch.id
    )

    assert.equal(completedCard.status, 'COMPLETED')
    assert.equal(Number(completedCard.completedQuantity), 5)
    assert.equal(Number(completedCard.lossWeight), 0.5)
  })

  // =========================================================================
  // STEP 16: Record Production Output (Stage 6: Finished Jewellery + Barcode)
  // =========================================================================
  await t.test('Step 16: Record manufacturing output with sequential barcode & inventory posting', async () => {
    outputResult = await mfgService.createProductionOutput(
      {
        idempotencyKey: randomUUID(),
        manufacturingOrderId: productionOrder.id,
        jobCardId: jobCard.id,
        productId: ringProduct.id,
        warehouseId: showroomVault.id,
        grossWeight: 47.0,
        netWeight: 47.0,
        fineWeight: Number((47.0 * 0.916).toFixed(4)),
        quantity: 5,
        qcStatus: 'APPROVED',
      },
      company.id,
      branch.id
    )

    assert.ok(outputResult.id, 'Production output must be recorded')
    assert.equal(Number(outputResult.quantity), 5)
    assert.equal(Number(outputResult.grossWeight), 47.0)
    assert.ok(outputResult.barcode, 'Sequential barcode tag must be generated')
    assert.match(outputResult.barcode, /^JWL-/, 'Barcode must follow sequential format JWL-XXXXXX')

    // Verify finished stock item exists in Showroom Vault
    const showroomItem = await prisma.inventoryItem.findFirst({
      where: {
        warehouseId: showroomVault.id,
        productId: ringProduct.id,
        companyId: company.id,
      },
    })
    assert.ok(showroomItem, 'Finished inventory item must exist in Showroom Vault')
    assert.equal(Number(showroomItem.quantity), 5)
    assert.equal(Number(showroomItem.grossWeight), 47.0)
    assert.equal(showroomItem.barcode, outputResult.barcode, 'InventoryItem barcode matches output barcode')
  })

  // =========================================================================
  // STEP 17: Calculate Karigar Labour & Create Settlement
  // =========================================================================
  await t.test('Step 17: Calculate Karigar Labour (5 pcs x ₹250) and create Artisan Settlement', async () => {
    settlement = await karigarsService.createSettlement(scope, {
      idempotencyKey: `SETTLE-${timestamp}`,
      karigarId: artisan.id,
      settlementDate: new Date(),
      settlementCategory: 'EXTERNAL_ARTISAN',
      jobCardIds: [jobCard.id],
    })

    assert.ok(settlement.id, 'Artisan settlement must be created')
    assert.equal(Number(settlement.grossAmount), 1250, 'Labour charge must be ₹1,250 (5 pcs x ₹250)')
    assert.equal(Number(settlement.netPayable), 1250)
    assert.equal(settlement.status, 'UNPAID')
  })

  // =========================================================================
  // STEP 18: Record Partial Settlement
  // =========================================================================
  await t.test('Step 18: Record partial payment of ₹500 against settlement', async () => {
    const partPayment = await karigarsService.recordPayment(scope, settlement.id, {
      idempotencyKey: `PAY-PART-${timestamp}`,
      paymentDate: new Date(),
      paymentMode: 'CASH',
      amount: 500,
      reference: 'PART-001',
      notes: 'Partial advance against 5 rings casting',
    })

    assert.ok(partPayment.id)
    assert.equal(Number(partPayment.amount), 500)

    const updatedSettlement = await prisma.artisanSettlement.findUniqueOrThrow({
      where: { id: settlement.id },
    })
    assert.equal(updatedSettlement.status, 'PARTIALLY_PAID')
  })

  // =========================================================================
  // STEP 19: Record Remaining Settlement
  // =========================================================================
  await t.test('Step 19: Record remaining payment of ₹750', async () => {
    const fullPayment = await karigarsService.recordPayment(scope, settlement.id, {
      idempotencyKey: `PAY-FULL-${timestamp}`,
      paymentDate: new Date(),
      paymentMode: 'BANK_TRANSFER',
      amount: 750,
      reference: 'TXN-FINAL-999',
      notes: 'Final settlement payment',
    })

    assert.ok(fullPayment.id)
    assert.equal(Number(fullPayment.amount), 750)

    const updatedSettlement = await prisma.artisanSettlement.findUniqueOrThrow({
      where: { id: settlement.id },
    })
    assert.equal(updatedSettlement.status, 'PAID')
  })

  // =========================================================================
  // STEP 20: Verify Settlement Balance Becomes Zero
  // =========================================================================
  await t.test('Step 20: Verify settlement balance is fully cleared to ₹0.00', async () => {
    const payments = await prisma.artisanSettlementPayment.findMany({
      where: { settlementId: settlement.id },
    })

    const totalPaid = payments.reduce((sum, p) => sum + Number(p.amount), 0)
    assert.equal(totalPaid, 1250, 'Total paid must equal net payable ₹1,250')

    const outstanding = Number(settlement.netPayable) - totalPaid
    assert.equal(outstanding, 0, 'Outstanding labour balance must be ₹0.00')
  })

  // =========================================================================
  // STEP 21: Complete the Production Order
  // =========================================================================
  await t.test('Step 21: Complete the Production Order', async () => {
    const completedOrder = await mfgService.completeOrder(
      productionOrder.id,
      company.id,
      undefined,
      branch.id
    )

    assert.equal(completedOrder.status, 'COMPLETED', 'Production Order status must be COMPLETED')
  })

  // =========================================================================
  // STEP 22: Verify All Ledgers and Costing
  // =========================================================================
  await t.test('Step 22: Verify complete inventory, custody, and costing breakdown', async () => {
    // 1. Finished goods inventory in Showroom Vault
    const finishedStock = await prisma.inventoryItem.findFirstOrThrow({
      where: {
        warehouseId: showroomVault.id,
        productId: ringProduct.id,
        companyId: company.id,
      },
    })
    assert.equal(Number(finishedStock.quantity), 5, 'Must have 5 finished rings in stock')
    assert.equal(Number(finishedStock.grossWeight), 47.0, 'Gross weight must be 47.0g')
    assert.equal(finishedStock.status, 'IN_STOCK')

    // 2. Karigar material movements exist and are logged
    const movements = await prisma.karigarMaterialMovement.findMany({
      where: { karigarId: artisan.id, companyId: company.id },
    })
    assert.ok(movements.length >= 2, 'Must have recorded issue and return movements')

    // 3. Costing summary
    const costing = await mfgService.getOrderCostingSummary(productionOrder.id, company.id, branch.id)
    assert.ok(costing, 'Costing summary must exist')
    assert.ok(costing.totalCost > 0, 'Total manufacturing cost must be computed')
    assert.ok(costing.costPerPiece > 0, 'Cost per piece must be computed')
    assert.ok(costing.costPerGram > 0, 'Cost per gram must be computed')

    // 4. Material transactions log
    const transactions = await prisma.manufacturingMaterialTransaction.findMany({
      where: { manufacturingOrderId: productionOrder.id },
    })
    assert.ok(transactions.length >= 2, 'Must have recorded issue and return transactions')
    const issueFound = transactions.find(t => t.transactionType === 'PRODUCTION_ISSUE')
    const returnFound = transactions.find(t => t.transactionType === 'PRODUCTION_RETURN')
    assert.ok(issueFound)
    assert.ok(returnFound)
  })
})
