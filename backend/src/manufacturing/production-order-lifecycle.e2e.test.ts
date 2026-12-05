import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'path'
import dotenv from 'dotenv'
dotenv.config({ path: path.resolve(__dirname, '../../.env') })
import { randomUUID } from 'node:crypto'
import { prisma } from '../lib/prisma'
import { ManufacturingService } from './manufacturing.service'
import { SalesRepository } from '../sales/sales.repository'
import { InventoryRepository } from '../inventory/inventory.repository'

test('Production Order Lifecycle End-to-End Suite', async (t) => {
  try {
    await prisma.$queryRaw`SELECT 1`
  } catch (err: any) {
    t.skip(`Skipping live database test: PostgreSQL server is not reachable at 127.0.0.1:5432 (${err.message})`)
    return
  }

  const mfgService = new ManufacturingService()
  const salesRepo = new SalesRepository()
  const invRepo = new InventoryRepository()

  const timestamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

  // 1. Setup isolated test tenant
  const company = await prisma.company.create({
    data: {
      name: `Mfg Test Co ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  const branch = await prisma.branch.create({
    data: {
      name: `Mfg Test Branch ${timestamp}`,
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  const rawWarehouse = await prisma.warehouse.create({
    data: {
      name: `Raw Vault ${timestamp}`,
      companyId: company.id,
      branchId: branch.id,
      status: 'ACTIVE',
    },
  })

  const showroomWarehouse = await prisma.warehouse.create({
    data: {
      name: `Showroom Vault ${timestamp}`,
      companyId: company.id,
      branchId: branch.id,
      status: 'ACTIVE',
    },
  })

  const karigar = await prisma.employee.create({
    data: {
      name: 'Ramesh Artisan',
      phone: `98765${String(timestamp).slice(-5)}`,
      status: 'ACTIVE',
      companyId: company.id,
      branchId: branch.id,
    },
  })

  const category = await prisma.productCategory.create({
    data: {
      name: `Gold Necklaces ${timestamp}`,
      companyId: company.id,
    },
  })

  const rawProduct = await prisma.product.create({
    data: {
      sku: `RAW-GLD-${timestamp}`,
      name: '22K Pure Gold Grain Bullion',
      productType: 'RAW_MATERIAL',
      metalType: 'GOLD',
      purity: '22K',
      unit: 'GRAM',
      costPrice: 6500,
      sellingPrice: 7000,
      companyId: company.id,
    },
  })

  const finishedProduct = await prisma.product.create({
    data: {
      sku: `NECK-22K-${timestamp}`,
      name: '22K Royal Antique Gold Necklace',
      productType: 'JEWELLERY',
      categoryId: category.id,
      metalType: 'GOLD',
      purity: '22K',
      grossWeight: 25.0,
      netWeight: 25.0,
      fineWeight: 22.9,
      makingCharge: 12000,
      costPrice: 175000,
      sellingPrice: 195000,
      companyId: company.id,
    },
  })

  // Seed raw gold stock (50.0g 22K gold grain)
  const rawReceipt = await invRepo.createReceipt({
    companyId: company.id,
    branchId: branch.id,
    warehouseId: rawWarehouse.id,
    productId: rawProduct.id,
    name: rawProduct.name,
    itemType: 'RAW_MATERIAL',
    itemCode: `RMT-${timestamp}`,
    barcode: `RAW-BC-${timestamp}`,
    purity: '22K',
    grossWeight: 50.0,
    netWeight: 50.0,
    fineWeight: 45.8,
    quantity: 1,
    unit: 'GRAM',
    costPrice: 325000,
    sellingPrice: 350000,
  })
  const rawInventoryItem = rawReceipt.item

  let productionOrder: any = null
  let orderMaterial: any = null
  let jobCard: any = null
  let productionOutput: any = null

  await t.test('1. Create Production Order for 22K Gold Necklace (target 25.0g)', async () => {
    productionOrder = await mfgService.createManufacturingOrder(
      {
        productId: finishedProduct.id,
        sourceWarehouseId: rawWarehouse.id,
        targetWarehouseId: showroomWarehouse.id,
        quantity: 1,
        targetWeight: 25.0,
        priority: 'HIGH',
        notes: 'Handcrafted Antique Choker Necklace for Festival Collection',
        materials: [
          {
            itemType: 'METAL',
            productId: rawProduct.id,
            description: '22K Gold Grain for Casting',
            purity: '22K',
            unit: 'GRAM',
            plannedQuantity: 1,
            plannedWeight: 26.0,
            unitCost: 6500,
          },
        ],
      },
      company.id,
      branch.id
    )

    assert.ok(productionOrder.id, 'Production order must have generated ID')
    assert.match(productionOrder.orderNumber, /^MO-/, 'Order number must begin with MO-')
    assert.equal(productionOrder.status, 'DRAFT', 'New production order must start in DRAFT status')
    assert.equal(productionOrder.materials.length, 1, 'Order must have 1 planned material line')
    orderMaterial = productionOrder.materials[0]
  })

  await t.test('2. Production Order status lifecycle validation', async () => {
    // Cannot start directly from DRAFT
    await assert.rejects(
      async () => {
        await mfgService.startOrder(productionOrder.id, company.id, undefined, branch.id)
      },
      /Must be APPROVED or ON_HOLD/,
      'Cannot start DRAFT order directly'
    )

    // Submit order
    const submitted = await mfgService.submitOrder(productionOrder.id, company.id, undefined, branch.id)
    assert.equal(submitted.status, 'SUBMITTED', 'Order must transition to SUBMITTED')

    // Approve order
    const approved = await mfgService.approveOrder(productionOrder.id, company.id, undefined, branch.id)
    assert.equal(approved.status, 'APPROVED', 'Order must transition to APPROVED')
    assert.ok(approved.approvedAt, 'approvedAt timestamp must be recorded')
  })

  await t.test('3. Issue raw metal beyond available balance is rejected', async () => {
    await assert.rejects(
      async () => {
        await mfgService.issueMaterial(
          productionOrder.id,
          {
            idempotencyKey: randomUUID(),
            orderMaterialId: orderMaterial.id,
            inventoryItemId: rawInventoryItem.id,
            warehouseId: rawWarehouse.id,
            quantity: 1,
            grossWeight: 100.0, // only 50g in vault
            unitCost: 6500,
          },
          company.id,
          branch.id
        )
      },
      /Insufficient weight available/,
      'Cannot issue more material than available in raw stock'
    )
  })

  await t.test('4. Issue 26.0g 22K gold grain to manufacturing (Metal Ledger verification)', async () => {
    // Create Job Card for Karigar prior to issue
    jobCard = await mfgService.createJobCard(
      {
        manufacturingOrderId: productionOrder.id,
        employeeId: karigar.id,
        operation: 'CASTING',
        plannedQuantity: 1,
        labourRate: 12000,
        notes: 'Hand filigree antique pattern',
      },
      company.id,
      branch.id
    )

    const issueTx = await mfgService.issueMaterial(
      productionOrder.id,
      {
        idempotencyKey: randomUUID(),
        orderMaterialId: orderMaterial.id,
        jobCardId: jobCard.id,
        inventoryItemId: rawInventoryItem.id,
        productId: rawProduct.id,
        warehouseId: rawWarehouse.id,
        quantity: 1,
        grossWeight: 26.0,
        netWeight: 26.0,
        fineWeight: 23.83,
        unitCost: 6500,
        notes: 'Issued 26.0g for necklace casting',
      },
      company.id,
      branch.id
    )

    assert.ok(issueTx.id, 'Material transaction must be recorded')
    assert.equal(issueTx.transactionType, 'PRODUCTION_ISSUE')
    assert.equal(Number(issueTx.grossWeight), 26.0)

    // Verify raw stock balance decreased
    const updatedRawItem = await prisma.inventoryItem.findUniqueOrThrow({
      where: { id: rawInventoryItem.id },
    })
    assert.equal(Number(updatedRawItem.grossWeight), 24.0, 'Raw stock must be reduced to 24.0g')

    // Verify MetalLedgerReference entry created
    const metalLedger = await prisma.metalLedgerReference.findFirst({
      where: {
        companyId: company.id,
        referenceType: 'MANUFACTURING_ORDER',
        referenceId: productionOrder.id,
        transactionType: 'PRODUCTION_ISSUE',
      },
    })
    assert.ok(metalLedger, 'MetalLedgerReference must be automatically created for raw metal issue')
    assert.equal(metalLedger.metalType, 'GOLD')
    assert.equal(metalLedger.purity, '22K')
    assert.equal(Number(metalLedger.debitWeight), 26.0, 'Debit weight must reflect 26.0g')
    assert.equal(Number(metalLedger.creditWeight), 0)

    // Verify production order status updated to IN_PROGRESS
    const updatedOrder = await mfgService.getManufacturingOrderById(productionOrder.id, company.id, branch.id)
    assert.equal(updatedOrder.status, 'IN_PROGRESS', 'Order must automatically advance to IN_PROGRESS upon material issue')
  })

  await t.test('5. Karigar Assignment & Job Card execution', async () => {
    assert.ok(jobCard.id, 'Job Card must exist')
    assert.equal(jobCard.employeeId, karigar.id)

    // Start job card
    const started = await mfgService.startJobCard(jobCard.id, company.id, branch.id)
    assert.equal(started.status, 'IN_PROGRESS')
  })

  await t.test('6. Unused material return (0.5g gold scrap returned to raw vault)', async () => {
    const returnTx = await mfgService.returnMaterial(
      productionOrder.id,
      {
        idempotencyKey: randomUUID(),
        orderMaterialId: orderMaterial.id,
        jobCardId: jobCard.id,
        inventoryItemId: rawInventoryItem.id,
        productId: rawProduct.id,
        warehouseId: rawWarehouse.id,
        quantity: 1,
        grossWeight: 0.5,
        netWeight: 0.5,
        fineWeight: 0.458,
        unitCost: 6500,
        notes: 'Scrap returned from casting runner',
      },
      company.id,
      branch.id
    )

    assert.ok(returnTx.id)
    assert.equal(returnTx.transactionType, 'PRODUCTION_RETURN')

    // Verify raw stock restored by 0.5g
    const updatedRawItem = await prisma.inventoryItem.findUniqueOrThrow({
      where: { id: rawInventoryItem.id },
    })
    assert.equal(Number(updatedRawItem.grossWeight), 24.5, 'Raw stock must increase back to 24.5g')

    // Verify MetalLedgerReference credited
    const returnLedger = await prisma.metalLedgerReference.findFirst({
      where: {
        companyId: company.id,
        referenceType: 'MANUFACTURING_ORDER',
        referenceId: productionOrder.id,
        transactionType: 'PRODUCTION_RETURN',
      },
    })
    assert.ok(returnLedger, 'MetalLedgerReference must be created for material return')
    assert.equal(returnLedger.metalType, 'GOLD')
    assert.equal(Number(returnLedger.creditWeight), 0.5)
  })

  await t.test('7. Scrap and Wastage Recovery recording (0.3g gold dust)', async () => {
    const recovery = await mfgService.createWastageRecovery(
      {
        idempotencyKey: randomUUID(),
        manufacturingOrderId: productionOrder.id,
        productId: rawProduct.id,
        warehouseId: rawWarehouse.id,
        itemType: 'GOLD_DUST',
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 0.3,
        netWeight: 0.3,
        actualRecoveryWeight: 0.28,
        estimatedValue: 1950,
        notes: 'Filing dust collected at workstation bench',
      },
      company.id,
      branch.id
    )

    assert.ok(recovery.id)
    assert.equal(recovery.itemType, 'GOLD_DUST')
    assert.equal(Number(recovery.grossWeight), 0.3)
  })

  await t.test('8. Complete Job Card and record finished goods receipt with sequential barcode', async () => {
    await mfgService.completeJobCard(
      jobCard.id,
      {
        completedQuantity: 1,
        returnedWeight: 0.5,
        lossWeight: 0.3,
      },
      company.id,
      branch.id
    )

    const outputKey = randomUUID()
    productionOutput = await mfgService.createProductionOutput(
      {
        idempotencyKey: outputKey,
        manufacturingOrderId: productionOrder.id,
        jobCardId: jobCard.id,
        productId: finishedProduct.id,
        warehouseId: showroomWarehouse.id,
        quantity: 1,
        grossWeight: 25.2,
        netWeight: 25.2,
        fineWeight: 23.08,
        allocatedMaterialCost: 160000,
        allocatedLabourCost: 12000,
        allocatedOtherCost: 3000,
        qcStatus: 'APPROVED',
        notes: 'QC passed with 22K BIS Hallmarked choker necklace',
      },
      company.id,
      branch.id
    )

    assert.ok(productionOutput.id)
    assert.ok(productionOutput.barcode, 'Barcode must be auto-generated')
    assert.match(productionOutput.barcode, /^(JWL|NKL)-/, 'Auto-generated barcode must follow standard sequential prefix')

    // Verify finished goods inventory record
    const finishedItem = await prisma.inventoryItem.findFirstOrThrow({
      where: {
        id: productionOutput.inventoryItemId,
        companyId: company.id,
      },
    })
    assert.equal(finishedItem.status, 'IN_STOCK', 'QC Approved item must be IN_STOCK')
    assert.equal(finishedItem.barcode, productionOutput.barcode)
    assert.equal(Number(finishedItem.grossWeight), 25.2)
    assert.equal(Number(finishedItem.costPrice), 175000)

    // Verify Tag was created
    const tag = await prisma.tag.findFirst({
      where: {
        inventoryItemId: finishedItem.id,
        companyId: company.id,
      },
    })
    assert.ok(tag, 'Jewellery Tag must be automatically generated for finished goods')
    assert.equal(tag.status, 'IN_STOCK')

    // Verify production order completed
    const finalOrder = await mfgService.getManufacturingOrderById(productionOrder.id, company.id, branch.id)
    assert.equal(finalOrder.status, 'COMPLETED', 'Production order must be COMPLETED when full quantity is produced')
  })

  await t.test('9. Idempotent production output prevents duplicate finished items', async () => {
    const duplicateOutput = await mfgService.createProductionOutput(
      {
        idempotencyKey: productionOutput.idempotencyKey,
        manufacturingOrderId: productionOrder.id,
        jobCardId: jobCard.id,
        productId: finishedProduct.id,
        warehouseId: showroomWarehouse.id,
        quantity: 1,
        grossWeight: 25.2,
        netWeight: 25.2,
      },
      company.id,
      branch.id
    )

    assert.equal(duplicateOutput.id, productionOutput.id, 'Idempotent output must return existing record')
  })

  await t.test('10. Connect finished necklace to POS: Barcode scan, Sale completion, and SOLD status deduction', async () => {
    const finishedItem = await prisma.inventoryItem.findFirstOrThrow({
      where: { id: productionOutput.inventoryItemId, companyId: company.id },
    })
    assert.equal(finishedItem.status, 'IN_STOCK')

    // POS scan resolution
    const scanned = await prisma.inventoryItem.findFirst({
      where: {
        barcode: finishedItem.barcode,
        companyId: company.id,
        status: 'IN_STOCK',
      },
    })
    assert.ok(scanned, 'POS must be able to scan and resolve finished goods by barcode')

    // Cashier bills the necklace via POS
    const customer = await prisma.customer.create({
      data: {
        firstName: 'Royal',
        lastName: 'Customer',
        mobile: `98765${String(timestamp).slice(-5)}`,
        companyId: company.id,
      },
    })

    const invoice = await salesRepo.createSalesInvoice({
      companyId: company.id,
      branchId: branch.id,
      warehouseId: showroomWarehouse.id,
      customerId: customer.id,
      items: [
        {
          productId: finishedProduct.id,
          inventoryItemId: finishedItem.id,
          barcode: finishedItem.barcode!,
          name: finishedItem.name,
          quantity: 1,
          grossWeight: 25.2,
          netWeight: 25.2,
          unitRate: 195000,
        },
      ],
      payments: [
        {
          paymentMode: 'CASH',
          amount: 200850,
        },
      ],
    })

    assert.ok(invoice.id, 'Sales invoice must be created')

    // Verify finished necklace is now marked SOLD
    const soldItem = await prisma.inventoryItem.findUniqueOrThrow({
      where: { id: finishedItem.id },
    })
    assert.equal(soldItem.status, 'SOLD', 'Finished jewellery must be marked SOLD after POS checkout')

    // Verify tag is marked SOLD
    const soldTag = await prisma.tag.findFirst({
      where: { inventoryItemId: finishedItem.id, companyId: company.id },
    })
    assert.equal(soldTag?.status, 'SOLD', 'Tag must transition to SOLD')
  })

  await t.test('11. Finished necklace cannot be sold twice (anti-duplicate sale guard)', async () => {
    const finishedItem = await prisma.inventoryItem.findUniqueOrThrow({
      where: { id: productionOutput.inventoryItemId },
    })
    assert.equal(finishedItem.status, 'SOLD')

    await assert.rejects(
      async () => {
        await salesRepo.createSalesInvoice({
          companyId: company.id,
          branchId: branch.id,
          warehouseId: showroomWarehouse.id,
          items: [
            {
              inventoryItemId: finishedItem.id,
              barcode: finishedItem.barcode!,
              name: finishedItem.name,
              quantity: 1,
              grossWeight: 25.2,
              netWeight: 25.2,
              unitRate: 195000,
            },
          ],
        })
      },
      /not available for sale/,
      'Cannot sell an already SOLD finished goods item'
    )
  })

  await t.test('12. Manufacturing Costing & Material Reconciliation Summary', async () => {
    const summary = await mfgService.getOrderCostingSummary(productionOrder.id, company.id, branch.id)

    assert.equal(summary.orderId, productionOrder.id)
    assert.equal(summary.status, 'COMPLETED')
    assert.equal(summary.totalIssuedWeight, 26.0, 'Total issued raw metal must be 26.0g')
    assert.equal(summary.totalReturnedWeight, 0.5, 'Total returned scrap must be 0.5g')
    assert.equal(summary.totalConsumedWeight, 25.5, 'Consumed metal must be 25.5g')
    assert.equal(summary.actualWeight, 25.2, 'Finished necklace gross weight must be 25.2g')
    assert.equal(summary.totalRecoveredScrap, 0.28, 'Recovered gold dust must be 0.28g')
    assert.equal(summary.costing.totalMaterialCost, 165750, 'Net material cost must be 25.5g * 6500 = 165750')
    assert.equal(summary.costing.totalLabourCost, 12000)
    assert.equal(summary.costing.totalOtherCost, 3000)
    assert.equal(summary.costing.totalCost, 180750, 'Total manufacturing cost must be 165750 + 12000 + 3000 = 180750')
  })

  await t.test('13. Multi-tenant isolation verification', async () => {
    const otherCompany = await prisma.company.create({
      data: { name: `Other Co ${timestamp}`, status: 'ACTIVE' },
    })

    const otherOrders = await mfgService.getManufacturingOrders({ companyId: otherCompany.id })
    assert.equal(otherOrders.length, 0, 'Other tenant must see 0 orders')

    await assert.rejects(
      async () => {
        await mfgService.getManufacturingOrderById(productionOrder.id, otherCompany.id)
      },
      'Cannot access another tenant manufacturing order'
    )

    await prisma.company.deleteMany({ where: { id: otherCompany.id } })
  })

  // Cleanup test tenant
  await prisma.customerLedger.deleteMany({ where: { companyId: company.id } })
  await prisma.salesPayment.deleteMany({ where: { companyId: company.id } })
  await prisma.salesInvoiceItem.deleteMany({ where: { salesInvoice: { companyId: company.id } } })
  await prisma.salesInvoice.deleteMany({ where: { companyId: company.id } })
  await prisma.customer.deleteMany({ where: { companyId: company.id } })
  await prisma.tag.deleteMany({ where: { companyId: company.id } })
  await prisma.manufacturingProductionOutput.deleteMany({ where: { companyId: company.id } })
  await prisma.manufacturingWastageRecovery.deleteMany({ where: { companyId: company.id } })
  await prisma.manufacturingMaterialTransaction.deleteMany({ where: { companyId: company.id } })
  await prisma.jobCard.deleteMany({ where: { companyId: company.id } })
  await prisma.manufacturingOrderMaterial.deleteMany({ where: { manufacturingOrder: { companyId: company.id } } })
  await prisma.manufacturingOrder.deleteMany({ where: { companyId: company.id } })
  await prisma.metalLedgerReference.deleteMany({ where: { companyId: company.id } })
  await prisma.inventoryLedger.deleteMany({ where: { companyId: company.id } })
  await prisma.stockBalance.deleteMany({ where: { companyId: company.id } })
  await prisma.inventoryItem.deleteMany({ where: { companyId: company.id } })
  await prisma.inventoryItemCodeReservation.deleteMany({ where: { companyId: company.id } })
  await prisma.inventoryItemCodeCounter.deleteMany({ where: { companyId: company.id } })
  await prisma.tagCounter.deleteMany({ where: { companyId: company.id } })
  await prisma.employee.deleteMany({ where: { companyId: company.id } })
  await prisma.product.deleteMany({ where: { companyId: company.id } })
  await prisma.productCategory.deleteMany({ where: { companyId: company.id } })
  await prisma.warehouse.deleteMany({ where: { companyId: company.id } })
  await prisma.branch.deleteMany({ where: { companyId: company.id } })
  await prisma.journalLine.deleteMany({ where: { journalEntry: { companyId: company.id } } })
  await prisma.journalEntry.deleteMany({ where: { companyId: company.id } })
  await prisma.accountMapping.deleteMany({ where: { companyId: company.id } })
  await prisma.account.deleteMany({ where: { companyId: company.id } })
  await prisma.company.deleteMany({ where: { id: company.id } })
})
