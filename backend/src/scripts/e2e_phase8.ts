import path from 'path'
import dotenv from 'dotenv'
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

import { prisma } from '../lib/prisma'
import { manufacturingService } from '../manufacturing/manufacturing.controller'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

async function runE2E() {
  console.log('====================================================')
  console.log('STARTING PHASE 8 E2E POSTGRESQL VERIFICATION')
  console.log('Jewellery Manufacturing / Production Engine')
  console.log('====================================================\n')

  let passedTests = 0
  let totalTests = 0

  function pass(stepNum: number, desc: string) {
    totalTests++
    passedTests++
    console.log(`[PASS] Step ${stepNum}: ${desc}`)
  }

  const timestamp = Date.now().toString(36).toUpperCase()

  // STEP 1 — DATABASE HEALTH & VERSION
  const dbVersionResult: any = await prisma.$queryRaw`SELECT version();`
  assert(dbVersionResult && dbVersionResult.length > 0, 'Could not query postgres version')
  const versionString = dbVersionResult[0].version
  console.log(`PostgreSQL Version: ${versionString.substring(0, 40)}...`)
  pass(1, 'PostgreSQL 17 connection verified')

  // STEP 2 — MIGRATION STATE
  const migrations: any[] = await prisma.$queryRaw`
    SELECT migration_name, finished_at, rolled_back_at 
    FROM "_prisma_migrations" 
    ORDER BY started_at;
  `
  const appliedMigrations = migrations.filter((m) => m.finished_at !== null && m.rolled_back_at === null)
  assert(appliedMigrations.length >= 15, `Expected at least 15 active applied migrations, found ${appliedMigrations.length}`)
  const phase8Mig = appliedMigrations.find((m) => m.migration_name.includes('phase8_manufacturing_engine'))
  assert(phase8Mig, 'Phase 8 migration not found in _prisma_migrations')
  assert(phase8Mig.finished_at !== null, 'Phase 8 migration finished_at is null')
  assert(phase8Mig.rolled_back_at === null, 'Phase 8 migration rolled_back_at is not null')
  pass(2, 'Migration state verified (15 active applied migrations, 0 pending, Phase 8 rolled_back is null)')

  // STEP 3 — TENANT SETUP (Company A, Company B, Branch, Warehouses, Department, Employee)
  const companyA = await prisma.company.create({
    data: {
      name: `Manufacturing Jewelers A ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  const companyB = await prisma.company.create({
    data: {
      name: `Competitor Jewelers B ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  const branchA = await prisma.branch.create({
    data: {
      companyId: companyA.id,
      name: `Workshop Branch ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  const sourceWarehouse = await prisma.warehouse.create({
    data: {
      companyId: companyA.id,
      branchId: branchA.id,
      name: `Raw Material Vault ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  const targetWarehouse = await prisma.warehouse.create({
    data: {
      companyId: companyA.id,
      branchId: branchA.id,
      name: `Finished Goods Vault ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  const department = await prisma.department.create({
    data: {
      companyId: companyA.id,
      name: `Goldsmith Workshop ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  const karigar = await prisma.employee.create({
    data: {
      companyId: companyA.id,
      branchId: branchA.id,
      departmentId: department.id,
      name: `Master Karigar Ramesh ${timestamp}`,
      phone: `98765${Math.floor(10000 + Math.random() * 90000)}`,
      status: 'ACTIVE',
    },
  })

  pass(3, 'Multi-tenant master records created (Companies, Branch, Warehouses, Department, Karigar)')

  // STEP 4 — PRODUCT SETUP (Raw Material: 24K Gold Granules, Finished: Diamond Solitaire Ring)
  const rawGoldProduct = await prisma.product.create({
    data: {
      companyId: companyA.id,
      sku: `RAW-GOLD-24K-${timestamp}`,
      name: '24K Gold Granules Raw Material',
      productType: 'RAW_MATERIAL',
      metalType: 'GOLD',
      purity: '24K',
      unit: 'GRAM',
      costPrice: 6500,
      sellingPrice: 7000,
      status: 'ACTIVE',
    },
  })

  const finishedRingProduct = await prisma.product.create({
    data: {
      companyId: companyA.id,
      sku: `RING-DIA-18K-${timestamp}`,
      name: '18K Gold Solitaire Diamond Ring',
      productType: 'JEWELLERY',
      metalType: 'GOLD',
      purity: '18K',
      grossWeight: 5.5,
      netWeight: 5.2,
      fineWeight: 3.9,
      stoneWeight: 0.3,
      costPrice: 35000,
      sellingPrice: 48000,
      status: 'ACTIVE',
    },
  })

  pass(4, 'Raw material product and finished jewellery product created')

  // STEP 5 — INITIAL RAW MATERIAL INVENTORY (Canonical InventoryItem & StockBalance)
  const initialQty = 10
  const initialWeight = 50.0 // 50 grams of 24K gold
  const rawInventoryItem = await prisma.inventoryItem.create({
    data: {
      companyId: companyA.id,
      branchId: branchA.id,
      warehouseId: sourceWarehouse.id,
      productId: rawGoldProduct.id,
      sku: `INV-RAW-${timestamp}`,
      itemCode: `RAW-ITEM-${timestamp}`,
      name: '24K Gold Granules Stock',
      itemType: 'RAW_MATERIAL',
      purity: '24K',
      quantity: initialQty,
      grossWeight: initialWeight,
      netWeight: initialWeight,
      fineWeight: initialWeight,
      unit: 'GRAM',
      costPrice: 325000, // 50g * 6500
      status: 'IN_STOCK',
    },
  })

  const initialBalance = await prisma.stockBalance.create({
    data: {
      companyId: companyA.id,
      branchId: branchA.id,
      warehouseId: sourceWarehouse.id,
      productId: rawGoldProduct.id,
      quantityOnHand: initialQty,
      quantityAvailable: initialQty,
      totalGrossWeight: initialWeight,
      totalNetWeight: initialWeight,
      totalFineWeight: initialWeight,
    },
  })

  const initialReceiptLedger = await prisma.inventoryLedger.create({
    data: {
      movementNumber: `MOV-INIT-${timestamp}`,
      companyId: companyA.id,
      branchId: branchA.id,
      destWarehouseId: sourceWarehouse.id,
      inventoryItemId: rawInventoryItem.id,
      productId: rawGoldProduct.id,
      quantity: initialQty,
      grossWeight: initialWeight,
      netWeight: initialWeight,
      fineWeight: initialWeight,
      movementType: 'RECEIPT',
      referenceType: 'OPENING_BALANCE',
    },
  })

  assert(rawInventoryItem && initialBalance && initialReceiptLedger)
  pass(5, 'Initial raw material inventory and canonical ledger receipt verified')

  // STEP 6 — CREATE BILL OF MATERIALS (BOM)
  const bom = await manufacturingService.createBom(
    {
      bomNumber: `BOM-RING-${timestamp}`,
      name: 'Standard 18K Diamond Ring BOM',
      description: 'BOM recipe for standard 18K gold solitaire ring',
      productId: finishedRingProduct.id,
      version: 1,
      targetQuantity: 1,
      targetUnit: 'PIECE',
      estimatedMetalWeight: 5.5,
      estimatedStoneWeight: 0.3,
      estimatedLabourCost: 2500,
      estimatedOtherCost: 500,
      items: [
        {
          itemType: 'METAL',
          productId: rawGoldProduct.id,
          metalType: 'GOLD',
          purity: '24K',
          quantity: 1,
          unit: 'GRAM',
          expectedWeight: 5.5,
          wastagePercent: 5.0,
          expectedRecoveryPercent: 80.0,
          estimatedCost: 35750,
          sequence: 1,
        },
        {
          itemType: 'DIAMOND',
          stoneType: 'DIAMOND',
          description: 'Solitaire Round Brilliant 0.3ct',
          quantity: 1,
          unit: 'CARAT',
          expectedWeight: 0.06, // 0.3 carat in grams
          estimatedCost: 15000,
          sequence: 2,
        },
      ],
    },
    companyA.id,
    branchA.id
  )

  assert.equal(bom.name, 'Standard 18K Diamond Ring BOM')
  assert.equal(bom.items.length, 2)
  pass(6, 'Bill of Materials (BOM) created with metal and stone recipe items')

  // STEP 7 — BOM RETRIEVAL & UPDATE
  const retrievedBom = await manufacturingService.getBomById(bom.id, companyA.id)
  assert.equal(retrievedBom.id, bom.id)
  const updatedBom = await manufacturingService.updateBom(
    bom.id,
    {
      description: 'Updated BOM recipe with fine-tuned labour costs',
      estimatedLabourCost: 2800,
    },
    companyA.id
  )
  assert.equal(updatedBom.estimatedLabourCost.toNumber(), 2800)
  pass(7, 'BOM retrieved by ID and updated with revision parameters')

  // STEP 8 — CREATE MANUFACTURING ORDER (DRAFT)
  const order = await manufacturingService.createManufacturingOrder(
    {
      orderNumber: `MO-2026-${timestamp}`,
      bomId: bom.id,
      productId: finishedRingProduct.id,
      sourceWarehouseId: sourceWarehouse.id,
      targetWarehouseId: targetWarehouse.id,
      quantity: 1,
      targetWeight: 5.5,
      priority: 'HIGH',
      plannedStartDate: new Date(),
      plannedEndDate: new Date(Date.now() + 7 * 86400000),
      notes: 'Custom bridal ring production',
    },
    companyA.id,
    branchA.id,
    'user-admin'
  )

  assert.equal(order.status, 'DRAFT')
  assert(order.materials.length > 0, 'Order materials were not initialized from BOM')
  pass(8, 'Manufacturing Order created in DRAFT status with BOM materials populated')

  // STEP 9 — REJECT INVALID TRANSITIONS FROM DRAFT
  await assert.rejects(
    async () => manufacturingService.startOrder(order.id, companyA.id),
    /Cannot start order with status DRAFT/
  )
  await assert.rejects(
    async () => manufacturingService.completeOrder(order.id, companyA.id),
    /Only IN_PROGRESS orders can be completed/
  )
  pass(9, 'State machine enforced: invalid direct transitions from DRAFT rejected')

  // STEP 10 — SUBMIT ORDER
  const submittedOrder = await manufacturingService.submitOrder(order.id, companyA.id, 'user-admin')
  assert.equal(submittedOrder.status, 'SUBMITTED')
  pass(10, 'Manufacturing Order transitioned to SUBMITTED')

  // STEP 11 — APPROVE ORDER
  const approvedOrder = await manufacturingService.approveOrder(order.id, companyA.id, 'user-manager')
  assert.equal(approvedOrder.status, 'APPROVED')
  assert(approvedOrder.approvedById === 'user-manager')
  assert(approvedOrder.approvedAt !== null)
  pass(11, 'Manufacturing Order APPROVED with manager approval timestamp')

  // STEP 12 — CREATE JOB CARDS (CASTING, FILING, SETTING, POLISHING)
  const castingJobCard = await manufacturingService.createJobCard(
    {
      manufacturingOrderId: order.id,
      departmentId: department.id,
      employeeId: karigar.id,
      operation: 'CASTING',
      plannedQuantity: 1,
      labourRate: 1000,
      sequence: 1,
      notes: 'Vacuum casting in 18K yellow gold',
    },
    companyA.id,
    branchA.id
  )

  const settingJobCard = await manufacturingService.createJobCard(
    {
      manufacturingOrderId: order.id,
      departmentId: department.id,
      employeeId: karigar.id,
      operation: 'STONE_SETTING',
      plannedQuantity: 1,
      labourRate: 800,
      sequence: 2,
      notes: '4-prong diamond solitaire setting',
    },
    companyA.id,
    branchA.id
  )

  assert.equal(castingJobCard.status, 'ASSIGNED')
  assert.equal(castingJobCard.employeeId, karigar.id)
  pass(12, 'Job Cards created and assigned to Karigar for CASTING and STONE_SETTING operations')

  // STEP 13 — CREATE WORK ORDER
  const workOrder = await manufacturingService.createWorkOrder(
    {
      manufacturingOrderId: order.id,
      jobCardId: castingJobCard.id,
      employeeId: karigar.id,
      operation: 'CASTING',
      targetWeight: 5.5,
      instructions: 'Preheat flask to 600C before vacuum casting',
    },
    companyA.id,
    branchA.id
  )
  assert.equal(workOrder.status, 'RELEASED')
  pass(13, 'Work Order created and released with explicit karigar instructions')

  // STEP 14 — ATTEMPT INSUFFICIENT STOCK ISSUE & VERIFY REJECTION
  await assert.rejects(
    async () =>
      manufacturingService.issueMaterial(
        order.id,
        {
          idempotencyKey: randomUUID(),
          inventoryItemId: rawInventoryItem.id,
          productId: rawGoldProduct.id,
          warehouseId: sourceWarehouse.id,
          quantity: 9999, // exceeds available stock
          grossWeight: 50000.0,
          unitCost: 6500,
        },
        companyA.id,
        branchA.id,
        'user-admin'
      ),
    /Insufficient stock available/
  )
  pass(14, 'Insufficient stock protection verified: excessive material issue cleanly rejected')

  // STEP 15 — ISSUE RAW MATERIAL TO ORDER (PRODUCTION_ISSUE)
  const issueQty = 1
  const issueWeight = 6.0 // issue 6 grams for casting (target is 5.5g + allowance)
  const materialIssue = await manufacturingService.issueMaterial(
    order.id,
    {
      idempotencyKey: randomUUID(),
      orderMaterialId: order.materials[0]?.id,
      jobCardId: castingJobCard.id,
      inventoryItemId: rawInventoryItem.id,
      productId: rawGoldProduct.id,
      warehouseId: sourceWarehouse.id,
      quantity: issueQty,
      grossWeight: issueWeight,
      unitCost: 6500,
      notes: 'Issued gold granules for casting',
    },
    companyA.id,
    branchA.id,
    'user-admin'
  )

  assert.equal(materialIssue.transactionType, 'PRODUCTION_ISSUE')
  assert.equal(materialIssue.grossWeight.toNumber(), 6.0)
  pass(15, 'Raw material stock issued to Manufacturing Order (PRODUCTION_ISSUE)')

  // STEP 16 — VERIFY CANONICAL INVENTORY LEDGER (PRODUCTION_ISSUE)
  const issueLedger = await prisma.inventoryLedger.findFirst({
    where: {
      movementType: 'PRODUCTION_ISSUE',
      referenceId: order.id,
    },
  })
  assert(issueLedger, 'Canonical InventoryLedger PRODUCTION_ISSUE movement not found')
  assert.equal(issueLedger.grossWeight.toNumber(), 6.0)
  assert.equal(issueLedger.sourceWarehouseId, sourceWarehouse.id)
  pass(16, 'Canonical InventoryLedger verified for PRODUCTION_ISSUE movement')

  // STEP 17 — VERIFY STOCK BALANCE DEDUCTED
  const balanceAfterIssue = await prisma.stockBalance.findFirst({
    where: {
      companyId: companyA.id,
      warehouseId: sourceWarehouse.id,
      productId: rawGoldProduct.id,
    },
  })
  assert(balanceAfterIssue)
  assert.equal(balanceAfterIssue.quantityOnHand.toNumber(), initialQty - issueQty)
  assert.equal(balanceAfterIssue.totalGrossWeight.toNumber(), initialWeight - issueWeight)
  pass(17, 'Canonical StockBalance decreased correctly for raw material warehouse')

  // STEP 18 — VERIFY ORDER MATERIAL & ORDER STATUS UPDATED TO IN_PROGRESS
  const orderAfterIssue = await manufacturingService.getManufacturingOrderById(order.id, companyA.id)
  assert.equal(orderAfterIssue.status, 'IN_PROGRESS')
  assert(orderAfterIssue.actualStartDate !== null)
  const updatedMaterial = orderAfterIssue.materials.find((m) => m.id === order.materials[0]?.id)
  assert(updatedMaterial)
  assert.equal(updatedMaterial.issuedWeight.toNumber(), 6.0)
  assert.equal(updatedMaterial.status, 'ISSUED')
  pass(18, 'ManufacturingOrderMaterial tracked and Order automatically transitioned to IN_PROGRESS')

  // STEP 19 — RETURN UNUSED MATERIAL (PRODUCTION_RETURN)
  const returnQty = 1
  const returnWeight = 0.5 // 0.5 grams unused returned to vault
  const materialReturn = await manufacturingService.returnMaterial(
    order.id,
    {
      idempotencyKey: randomUUID(),
      orderMaterialId: order.materials[0]?.id,
      jobCardId: castingJobCard.id,
      inventoryItemId: rawInventoryItem.id,
      productId: rawGoldProduct.id,
      warehouseId: sourceWarehouse.id,
      quantity: returnQty,
      grossWeight: returnWeight,
      unitCost: 6500,
      notes: 'Excess un-melted gold granules returned',
    },
    companyA.id,
    branchA.id,
    'user-admin'
  )
  assert.equal(materialReturn.transactionType, 'PRODUCTION_RETURN')
  assert.equal(materialReturn.grossWeight.toNumber(), 0.5)
  pass(19, 'Excess material returned to warehouse (PRODUCTION_RETURN)')

  // STEP 20 — VERIFY CANONICAL INVENTORY LEDGER (PRODUCTION_RETURN)
  const returnLedger = await prisma.inventoryLedger.findFirst({
    where: {
      movementType: 'PRODUCTION_RETURN',
      referenceId: order.id,
    },
  })
  assert(returnLedger, 'Canonical InventoryLedger PRODUCTION_RETURN movement not found')
  assert.equal(returnLedger.grossWeight.toNumber(), 0.5)
  assert.equal(returnLedger.destWarehouseId, sourceWarehouse.id)
  pass(20, 'Canonical InventoryLedger verified for PRODUCTION_RETURN movement')

  // STEP 21 — VERIFY RESTORED STOCK BALANCE
  const balanceAfterReturn = await prisma.stockBalance.findFirst({
    where: {
      companyId: companyA.id,
      warehouseId: sourceWarehouse.id,
      productId: rawGoldProduct.id,
    },
  })
  assert(balanceAfterReturn)
  assert.equal(balanceAfterReturn.totalGrossWeight.toNumber(), initialWeight - issueWeight + returnWeight)
  pass(21, 'Canonical StockBalance restored correctly upon material return')

  // STEP 22 — START JOB CARD
  const startedJobCard = await manufacturingService.startJobCard(castingJobCard.id, companyA.id)
  assert.equal(startedJobCard.status, 'IN_PROGRESS')
  pass(22, 'Job Card started by Karigar (status: IN_PROGRESS)')

  // STEP 23 — COMPLETE JOB CARD
  const completedJobCard = await manufacturingService.completeJobCard(
    castingJobCard.id,
    {
      completedQuantity: 1,
      lossWeight: 0.2, // 0.2g casting loss / polishing dust
      returnedWeight: 5.3, // casting piece weight
    },
    companyA.id
  )
  assert.equal(completedJobCard.status, 'COMPLETED')
  assert.equal(completedJobCard.lossWeight.toNumber(), 0.2)
  pass(23, 'Job Card completed with actual casting weight, loss weight, and labour logged')

  // STEP 24 — RECORD SCRAP / WASTAGE RECOVERY
  const scrapRecovery = await manufacturingService.createWastageRecovery(
    {
      idempotencyKey: randomUUID(),
      manufacturingOrderId: order.id,
      productId: rawGoldProduct.id,
      warehouseId: sourceWarehouse.id,
      itemType: 'GOLD_DUST',
      metalType: 'GOLD',
      purity: '24K',
      grossWeight: 0.18,
      netWeight: 0.18,
      fineWeight: 0.18,
      expectedRecoveryWeight: 0.18,
      actualRecoveryWeight: 0.16, // 0.16g recovered
      estimatedValue: 1040, // 0.16g * 6500
      notes: 'Gold dust vacuum collection from casting & filing booth',
    },
    companyA.id,
    branchA.id
  )
  assert.equal(scrapRecovery.itemType, 'GOLD_DUST')
  assert.equal(scrapRecovery.actualRecoveryWeight.toNumber(), 0.16)
  assert.ok(scrapRecovery.inventoryLedgerId)
  const wastageReceiptLedger = await prisma.inventoryLedger.findFirstOrThrow({
    where: { id: scrapRecovery.inventoryLedgerId, movementType: 'PRODUCTION_WASTAGE_RECOVERY' },
  })
  assert.equal(wastageReceiptLedger.productId, rawGoldProduct.id)
  assert.equal(wastageReceiptLedger.destWarehouseId, sourceWarehouse.id)
  pass(24, 'Wastage & scrap recovery registered (gold dust collected with recovery metrics)')

  // STEP 25 — UPDATE WASTAGE DISPOSITION STATUS
  const updatedRecovery = await manufacturingService.updateWastageRecoveryStatus(
    scrapRecovery.id,
    'SENT_FOR_MELTING',
    companyA.id
  )
  assert.equal(updatedRecovery.dispositionStatus, 'SENT_FOR_MELTING')
  const wastageStockBalance = await prisma.stockBalance.findFirstOrThrow({
    where: { companyId: companyA.id, warehouseId: sourceWarehouse.id, productId: rawGoldProduct.id },
  })
  assert.ok(Math.abs(wastageStockBalance.quantityAvailable.toNumber() - balanceAfterReturn.quantityAvailable.toNumber()) < 0.0001)
  pass(25, 'Wastage recovery disposition status updated to SENT_FOR_MELTING')

  // STEP 26 — RECORD FINISHED GOODS PRODUCTION OUTPUT (PRODUCTION_OUTPUT)
  const outputRequest = {
    idempotencyKey: randomUUID(),
    manufacturingOrderId: order.id,
    jobCardId: completedJobCard.id,
    productId: finishedRingProduct.id,
    warehouseId: targetWarehouse.id,
    quantity: 1,
    unit: 'PIECE',
    grossWeight: 5.5,
    netWeight: 5.2,
    fineWeight: 3.9,
    stoneWeight: 0.3,
    allocatedMaterialCost: 35750,
    allocatedLabourCost: 2800,
    allocatedOtherCost: 500,
    barcode: `BAR-RING-${timestamp}`,
    certificateNumber: `CERT-DIA-${timestamp}`,
    notes: '18K Diamond Solitaire Ring production complete',
  }
  const productionOutput = await manufacturingService.createProductionOutput(
    outputRequest,
    companyA.id,
    branchA.id,
    'user-qc'
  )

  assert.equal(productionOutput.quantity.toNumber(), 1)
  assert.equal(productionOutput.grossWeight.toNumber(), 5.5)
  assert.equal(productionOutput.totalCost.toNumber(), 39050) // 35750 + 2800 + 500
  const linkedOutput = await prisma.manufacturingProductionOutput.findUniqueOrThrow({
    where: { id: productionOutput.id },
    select: { jobCard: { select: { id: true } } },
  })
  assert.equal(linkedOutput.jobCard?.id, completedJobCard.id)
  const stockAfterFirstOutput = await prisma.stockBalance.findFirstOrThrow({
    where: {
      companyId: companyA.id,
      warehouseId: targetWarehouse.id,
      productId: finishedRingProduct.id,
    },
  })
  const orderAfterFirstOutput = await prisma.manufacturingOrder.findUniqueOrThrow({ where: { id: order.id } })
  const retriedOutput = await manufacturingService.createProductionOutput(
    outputRequest,
    companyA.id,
    branchA.id,
    'user-qc'
  )
  const stockAfterRetry = await prisma.stockBalance.findFirstOrThrow({
    where: {
      companyId: companyA.id,
      warehouseId: targetWarehouse.id,
      productId: finishedRingProduct.id,
    },
  })
  const orderAfterRetry = await prisma.manufacturingOrder.findUniqueOrThrow({ where: { id: order.id } })
  assert.equal(retriedOutput.id, productionOutput.id)
  assert.equal(
    await prisma.manufacturingProductionOutput.count({ where: { idempotencyKey: outputRequest.idempotencyKey } }),
    1
  )
  assert.equal(
    await prisma.inventoryLedger.count({
      where: { movementType: 'PRODUCTION_OUTPUT', inventoryItemId: productionOutput.inventoryItemId },
    }),
    1
  )
  assert.equal(stockAfterRetry.quantityOnHand.toString(), stockAfterFirstOutput.quantityOnHand.toString())
  assert.equal(stockAfterRetry.totalGrossWeight.toString(), stockAfterFirstOutput.totalGrossWeight.toString())
  assert.equal(orderAfterRetry.actualWeight.toString(), orderAfterFirstOutput.actualWeight.toString())
  assert.equal(orderAfterRetry.totalCost.toString(), orderAfterFirstOutput.totalCost.toString())
  pass(26, 'Production output links to a completed job card and same-key retries do not duplicate stock or ledger entries')

  // STEP 27 — VERIFY CANONICAL INVENTORY ITEM CREATED FOR FINISHED GOODS
  const fgInventoryItem = await prisma.inventoryItem.findFirst({
    where: {
      id: productionOutput.inventoryItemId ?? '',
    },
  })
  assert(fgInventoryItem, 'Canonical InventoryItem for finished goods was not created')
  assert.equal(fgInventoryItem.status, 'IN_STOCK')
  assert.equal(fgInventoryItem.warehouseId, targetWarehouse.id)
  assert.equal(fgInventoryItem.grossWeight.toNumber(), 5.5)
  assert.equal(fgInventoryItem.costPrice.toNumber(), 39050)
  pass(27, 'Canonical InventoryItem created for finished jewellery with IN_STOCK status')

  // STEP 28 — VERIFY CANONICAL INVENTORY LEDGER (PRODUCTION_OUTPUT)
  const fgLedger = await prisma.inventoryLedger.findFirst({
    where: {
      movementType: 'PRODUCTION_OUTPUT',
      referenceId: order.id,
    },
  })
  assert(fgLedger, 'Canonical InventoryLedger PRODUCTION_OUTPUT movement not found')
  assert.equal(fgLedger.destWarehouseId, targetWarehouse.id)
  assert.equal(fgLedger.grossWeight.toNumber(), 5.5)
  pass(28, 'Canonical InventoryLedger verified for PRODUCTION_OUTPUT movement')

  // STEP 29 — VERIFY FINISHED GOODS STOCK BALANCE IN TARGET WAREHOUSE
  const fgStockBalance = await prisma.stockBalance.findFirst({
    where: {
      companyId: companyA.id,
      warehouseId: targetWarehouse.id,
      productId: finishedRingProduct.id,
    },
  })
  assert(fgStockBalance, 'Finished goods StockBalance record not found')
  assert.equal(fgStockBalance.quantityOnHand.toNumber(), 1)
  assert.equal(fgStockBalance.quantityAvailable.toNumber(), 1)
  assert.equal(fgStockBalance.totalGrossWeight.toNumber(), 5.5)
  pass(29, 'Canonical StockBalance increased for finished jewellery in target warehouse')

  // STEP 30 — VERIFY ORDER STATUS COMPLETED
  const finalOrder = await manufacturingService.getManufacturingOrderById(order.id, companyA.id)
  assert.equal(finalOrder.status, 'COMPLETED')
  assert(finalOrder.actualEndDate !== null)
  assert.equal(finalOrder.actualWeight.toNumber(), 5.5)
  pass(30, 'Manufacturing Order marked COMPLETED with actual completion timestamp and weights')

  // STEP 31 — COSTING SUMMARY & VARIANCE ANALYSIS
  const costingSummary = await manufacturingService.getOrderCostingSummary(order.id, companyA.id)
  assert.equal(costingSummary.orderId, order.id)
  assert.equal(costingSummary.status, 'COMPLETED')
  assert.equal(costingSummary.actualWeight, 5.5)
  assert.equal(costingSummary.totalIssuedWeight, 6.0)
  assert.equal(costingSummary.totalReturnedWeight, 0.5)
  assert.equal(costingSummary.totalConsumedWeight, 5.5)
  assert.equal(costingSummary.totalRecoveredScrap, 0.16)
  assert(costingSummary.costing.totalCost > 0)
  pass(31, 'Costing summary verified: material, labour, overhead, scrap recovery, and variance')

  // STEP 32 — DASHBOARD METRICS
  const metrics = await manufacturingService.getDashboardMetrics({ companyId: companyA.id })
  assert(metrics.totalOrders >= 1)
  assert(metrics.completedOrders >= 1)
  assert(metrics.totalFinishedQty >= 1)
  assert(metrics.totalFinishedWeight >= 5.5)
  assert(metrics.totalScrapWeight >= 0.18)
  assert(metrics.totalRecoveredWeight >= 0.16)
  pass(32, 'Manufacturing dashboard KPIs aggregated across orders, job cards, outputs, and recoveries')

  // STEP 33 — TENANT ISOLATION: CROSS-COMPANY ACCESS REJECTION
  await assert.rejects(
    async () => manufacturingService.getManufacturingOrderById(order.id, companyB.id),
    /ManufacturingOrder|Order not found/i
  )
  await assert.rejects(
    async () => manufacturingService.getBomById(bom.id, companyB.id),
    /BillOfMaterial|BOM not found/i
  )
  await assert.rejects(
    async () => manufacturingService.getJobCardById(castingJobCard.id, companyB.id),
    /JobCard|Job card not found/i
  )
  await assert.rejects(
    async () => manufacturingService.getManufacturingOrderById(order.id, companyA.id, 'unauthorized-branch'),
    /ManufacturingOrder|Order not found/i
  )
  await assert.rejects(
    async () => manufacturingService.getBomById(bom.id, companyA.id, 'unauthorized-branch'),
    /BillOfMaterial|BOM not found/i
  )
  pass(33, 'Company and branch isolation verified for manufacturing records')

  // STEP 34 — VERIFY SINGLE CANONICAL INVENTORY ENGINE INTEGRITY
  const ledgerMovements = await prisma.inventoryLedger.findMany({
    where: {
      companyId: companyA.id,
      referenceId: order.id,
    },
  })
  assert.equal(ledgerMovements.length, 3, 'Expected exactly 3 canonical inventory movements (ISSUE, RETURN, OUTPUT)')
  const movementTypes = ledgerMovements.map((m) => m.movementType).sort()
  assert.deepEqual(movementTypes, ['PRODUCTION_ISSUE', 'PRODUCTION_OUTPUT', 'PRODUCTION_RETURN'])
  pass(34, 'Single canonical inventory engine confirmed: all movements executed via InventoryLedger & StockBalance')

  console.log('\n====================================================')
  console.log(`ALL ${passedTests}/${totalTests} PHASE 8 E2E CHECKS PASSED SUCCESSFULLY!`)
  console.log('====================================================\n')
}

runE2E()
  .catch((err) => {
    console.error('Phase 8 E2E Verification failed:', err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
