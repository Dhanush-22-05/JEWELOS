import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'path'
import dotenv from 'dotenv'
dotenv.config({ path: path.resolve(__dirname, '../../.env') })
import { randomUUID } from 'node:crypto'

import { prisma } from '../lib/prisma'
import { SalesService } from './sales.service'
import { ManufacturingService } from '../manufacturing/manufacturing.service'
import { Prisma } from '@prisma/client'

/**
 * JewelOS Sales Order → BOM → Manufacturing Integration E2E Suite
 *
 * Verifies:
 * 1. Customer Traceability:
 *    - Customer -> SalesOrder -> SalesOrderItem -> BOM -> ManufacturingOrder -> JobCard
 * 2. Automatic BOM Matching:
 *    - Finds active BOMs associated with the finished jewellery product.
 *    - Identifies default BOM when 1 active BOM exists.
 * 3. Proportional Material Scaling:
 *    - Correctly calculates planned raw material requirements based on BOM ratio.
 * 4. Quantity Validation & Over-allocation Prevention:
 *    - Prevents allocating more than remaining unassigned quantity.
 *    - Prevents duplicate production orders when item is fully allocated.
 * 5. Dynamic Sales Order Status Automation:
 *    - CONFIRMED -> PARTIALLY_IN_PRODUCTION -> IN_PRODUCTION -> MANUFACTURED
 *    - Reverts to CONFIRMED if production order is cancelled.
 */

test('JewelOS Sales Order → BOM → Manufacturing Integration E2E Suite', async (t) => {
  try {
    await prisma.$queryRaw`SELECT 1`
  } catch (err: any) {
    t.skip(`Skipping live database test: PostgreSQL server is not reachable (${err.message})`)
    return
  }

  const salesService = new SalesService()
  const mfgService = new ManufacturingService()
  const timestamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

  // 1. Setup isolated tenant, branch, customer, warehouses
  const company = await prisma.company.create({
    data: {
      name: `SO-Mfg Tenant ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  const branch = await prisma.branch.create({
    data: {
      companyId: company.id,
      name: `Main Branch ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  const customer = await prisma.customer.create({
    data: {
      companyId: company.id,
      firstName: 'Vikram',
      lastName: 'Mehta',
      mobile: `98${Math.floor(10000000 + Math.random() * 90000000)}`,
      email: `vikram.${timestamp}@example.com`,
      status: 'ACTIVE',
    },
  })

  const vault = await prisma.warehouse.create({
    data: {
      companyId: company.id,
      branchId: branch.id,
      name: `Main Vault ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  const workshop = await prisma.warehouse.create({
    data: {
      companyId: company.id,
      branchId: branch.id,
      name: `Workshop Floor ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  // 2. Setup Category, Finished Jewellery Product, and Raw Metal Product
  const category = await prisma.productCategory.create({
    data: {
      companyId: company.id,
      name: `Bridal Rings ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  const rawGold = await prisma.product.create({
    data: {
      companyId: company.id,
      sku: `RAW-22K-${timestamp}`,
      name: '22K Pure Casting Gold Grains',
      productType: 'RAW_METAL',
      metalType: 'GOLD',
      purity: '22K',
      costPrice: new Prisma.Decimal(6500),
      sellingPrice: new Prisma.Decimal(7000),
    },
  })

  const ringProduct = await prisma.product.create({
    data: {
      companyId: company.id,
      categoryId: category.id,
      sku: `RNG-SOL-${timestamp}`,
      name: 'Royal Solitaire Gold Ring',
      productType: 'JEWELLERY',
      metalType: 'GOLD',
      purity: '22K',
      costPrice: new Prisma.Decimal(55000),
      sellingPrice: new Prisma.Decimal(68000),
    },
  })

  // 3. Setup Bill of Materials (BOM) for 1 piece of Royal Solitaire Gold Ring
  const bom = await prisma.billOfMaterial.create({
    data: {
      companyId: company.id,
      branchId: branch.id,
      productId: ringProduct.id,
      bomNumber: `BOM-RNG-${randomUUID().slice(0, 8).toUpperCase()}`,
      name: 'BOM - Royal Solitaire Gold Ring',
      targetQuantity: new Prisma.Decimal(1),
      targetUnit: 'PIECE',
      estimatedMetalWeight: new Prisma.Decimal(8.5), // 8.5g expected metal
      estimatedLabourCost: new Prisma.Decimal(2500),
      estimatedTotalCost: new Prisma.Decimal(60000),
      isActive: true,
      items: {
        create: [
          {
            itemType: 'METAL',
            productId: rawGold.id,
            metalType: 'GOLD',
            purity: '22K',
            description: '22K Casting Gold',
            unit: 'GRAM',
            quantity: new Prisma.Decimal(1),
            expectedWeight: new Prisma.Decimal(8.5),
            estimatedCost: new Prisma.Decimal(6500),
          },
        ],
      },
    },
  })

  // 4. Create Sales Order with 2 pcs of Royal Solitaire Gold Ring
  const salesOrder = await prisma.salesOrder.create({
    data: {
      companyId: company.id,
      branchId: branch.id,
      customerId: customer.id,
      orderNumber: `SO-TEST-${randomUUID().slice(0, 8).toUpperCase()}`,
      orderDate: new Date(),
      expectedDeliveryDate: new Date(Date.now() + 7 * 24 * 3600 * 1000),
      status: 'CONFIRMED',
      totalAmount: new Prisma.Decimal(136000),
      taxableAmount: new Prisma.Decimal(132000),
      cgstAmount: new Prisma.Decimal(2000),
      sgstAmount: new Prisma.Decimal(2000),
      advanceAmount: new Prisma.Decimal(50000),
      balanceAmount: new Prisma.Decimal(86000),
      notes: 'Customer requested 2 identical custom anniversary rings with special polish.',
      items: {
        create: [
          {
            productId: ringProduct.id,
            sku: ringProduct.sku,
            description: ringProduct.name,
            itemType: 'JEWELLERY',
            purity: '22K',
            quantity: new Prisma.Decimal(2),
            unit: 'PIECE',
            grossWeight: new Prisma.Decimal(17.0),
            netWeight: new Prisma.Decimal(17.0),
            unitRate: new Prisma.Decimal(68000),
            totalAmount: new Prisma.Decimal(136000),
            status: 'PENDING',
          },
        ],
      },
    },
    include: {
      items: true,
    },
  })

  const soItem = salesOrder.items[0]!

  try {
    // ── Test Step 1: Query Manufacturing Summary ───────────────────────────
    await t.test('1. Validates manufacturing summary and BOM automatic matching', async () => {
      const summary = await salesService.getSalesOrderManufacturingSummary(
        salesOrder.id,
        company.id,
        branch.id
      )

      assert.equal(summary.salesOrderId, salesOrder.id)
      assert.equal(summary.orderNumber, salesOrder.orderNumber)
      assert.equal(summary.overallSalesOrderStatus, 'CONFIRMED')
      assert.equal(summary.derivedManufacturingStatus, 'NOT_STARTED')
      assert.equal(summary.canCreateProductionOrder, true)
      assert.equal(summary.totalOrderedQuantity, 2)
      assert.equal(summary.totalAllocatedQuantity, 0)
      assert.equal(summary.totalRemainingQuantity, 2)
      assert.equal(summary.totalManufacturedQuantity, 0)

      assert.equal(summary.customer.name, 'Vikram Mehta')
      assert.equal(summary.customer.mobile, customer.mobile)

      assert.equal(summary.items.length, 1)
      const itemTracking = summary.items[0]!
      assert.equal(itemTracking.itemId, soItem.id)
      assert.equal(itemTracking.productId, ringProduct.id)
      assert.equal(itemTracking.orderedQuantity, 2)
      assert.equal(itemTracking.allocatedQuantity, 0)
      assert.equal(itemTracking.remainingQuantity, 2)
      assert.equal(itemTracking.productionStatus, 'UNALLOCATED')
      assert.equal(itemTracking.hasBom, true)
      assert.equal(itemTracking.defaultBomId, bom.id)
      assert.equal(itemTracking.availableBoms.length, 1)
      assert.equal(itemTracking.availableBoms[0]!.bomNumber, bom.bomNumber)
    })

    // ── Test Step 2: Create Partial Production Order (1 of 2 pcs) ──────────
    let firstMOId = ''
    await t.test('2. Creates partial production order with customer traceability & scales materials', async () => {
      const createdMO = await salesService.createProductionOrderFromSalesOrder(
        salesOrder.id,
        {
          salesOrderItemId: soItem.id,
          bomId: bom.id,
          quantity: 1, // Partial 1 piece
          targetWeight: 8.5,
          priority: 'HIGH',
          customerRequirements: 'Anniversary ring for Vikram Mehta with special polish',
        },
        company.id,
        branch.id
      )

      firstMOId = createdMO.id
      assert.equal(createdMO.orderType, 'CUSTOMER_ORDER')
      assert.equal(createdMO.customerId, customer.id)
      assert.equal(createdMO.salesOrderId, salesOrder.id)
      assert.equal(createdMO.salesOrderItemId, soItem.id)
      assert.equal(Number(createdMO.quantity), 1)
      assert.equal(Number(createdMO.targetWeight), 8.5)
      assert.equal(createdMO.bomId, bom.id)

      // Verify materials scaled (ratio 1 / 1 = 1)
      assert.equal(createdMO.materials.length, 1)
      assert.equal(Number(createdMO.materials[0]!.plannedWeight), 8.5)

      // Verify Sales Order status automatically updated to PARTIALLY_IN_PRODUCTION
      const updatedSO = await prisma.salesOrder.findUniqueOrThrow({
        where: { id: salesOrder.id },
      })
      assert.equal(updatedSO.status, 'PARTIALLY_IN_PRODUCTION')

      // Verify summary reflects partial allocation
      const summary = await salesService.getSalesOrderManufacturingSummary(
        salesOrder.id,
        company.id,
        branch.id
      )
      assert.equal(summary.overallSalesOrderStatus, 'PARTIALLY_IN_PRODUCTION')
      assert.equal(summary.derivedManufacturingStatus, 'PARTIALLY_IN_PRODUCTION')
      assert.equal(summary.totalAllocatedQuantity, 1)
      assert.equal(summary.totalRemainingQuantity, 1)
      assert.equal(summary.items[0]!.productionStatus, 'PARTIALLY_ALLOCATED')
      assert.equal(summary.productionOrders.length, 1)
      assert.equal(summary.productionOrders[0]!.orderNumber, createdMO.orderNumber)
    })

    // ── Test Step 3: Prevent Over-allocation ────────────────────────────────
    await t.test('3. Rejects quantity exceeding remaining unallocated quantity', async () => {
      await assert.rejects(
        async () => {
          await salesService.createProductionOrderFromSalesOrder(
            salesOrder.id,
            {
              salesOrderItemId: soItem.id,
              bomId: bom.id,
              quantity: 2, // Only 1 remaining!
            },
            company.id,
            branch.id
          )
        },
        (err: any) => {
          assert.match(err.message, /Requested quantity \(2\) exceeds remaining unallocated quantity \(1\)/)
          return true
        }
      )
    })

    // ── Test Step 4: Allocate Remaining Quantity ───────────────────────────
    let secondMOId = ''
    await t.test('4. Allocates remaining quantity and updates Sales Order to IN_PRODUCTION', async () => {
      const createdMO2 = await salesService.createProductionOrderFromSalesOrder(
        salesOrder.id,
        {
          salesOrderItemId: soItem.id,
          bomId: bom.id,
          quantity: 1, // Final 1 piece
          targetWeight: 8.5,
          priority: 'HIGH',
        },
        company.id,
        branch.id
      )

      secondMOId = createdMO2.id
      assert.equal(createdMO2.orderType, 'CUSTOMER_ORDER')

      // Verify Sales Order status is now IN_PRODUCTION (100% allocated)
      const updatedSO = await prisma.salesOrder.findUniqueOrThrow({
        where: { id: salesOrder.id },
      })
      assert.equal(updatedSO.status, 'IN_PRODUCTION')

      const summary = await salesService.getSalesOrderManufacturingSummary(
        salesOrder.id,
        company.id,
        branch.id
      )
      assert.equal(summary.overallSalesOrderStatus, 'IN_PRODUCTION')
      assert.equal(summary.derivedManufacturingStatus, 'IN_PRODUCTION')
      assert.equal(summary.totalAllocatedQuantity, 2)
      assert.equal(summary.totalRemainingQuantity, 0)
      assert.equal(summary.canCreateProductionOrder, false) // Fully allocated!
      assert.equal(summary.items[0]!.productionStatus, 'IN_PRODUCTION')
      assert.equal(summary.productionOrders.length, 2)
    })

    // ── Test Step 5: Duplicate Prevention on Fully Allocated Item ──────────
    await t.test('5. Prevents duplicate allocation once item is fully allocated', async () => {
      await assert.rejects(
        async () => {
          await salesService.createProductionOrderFromSalesOrder(
            salesOrder.id,
            {
              salesOrderItemId: soItem.id,
              bomId: bom.id,
              quantity: 1,
            },
            company.id,
            branch.id
          )
        },
        (err: any) => {
          assert.match(err.message, /already allocated to active production orders/)
          return true
        }
      )
    })

    // ── Test Step 6: Job Card Inherits Customer & Sales Order ──────────────
    await t.test('6. Job Card created for Production Order inherits customer & sales order', async () => {
      // Approve order first (workflow ordering requirement)
      await mfgService.approveOrder(firstMOId, company.id, undefined, branch.id)

      // Create artisan to assign
      const karigar = await prisma.karigar.create({
        data: {
          companyId: company.id,
          branchId: branch.id,
          code: `KRG-${randomUUID().slice(0, 8).toUpperCase()}`,
          name: `Master Karigar ${timestamp}`,
          phone: `98${Math.floor(10000000 + Math.random() * 90000000)}`,
          specialization: 'Casting & Stone Setting',
          artisanType: 'EXTERNAL_ARTISAN',
          status: 'ACTIVE',
        },
      })

      const jobCard = await mfgService.createJobCard(
        {
          manufacturingOrderId: firstMOId,
          karigarId: karigar.id,
          operation: 'Ring Casting & Stone Setting',
          plannedQuantity: 1,
          priority: 'HIGH',
        },
        company.id,
        branch.id
      )

      assert.equal(jobCard.manufacturingOrderId, firstMOId)
      assert.equal(jobCard.customerId, customer.id)
      assert.equal(jobCard.salesOrderId, salesOrder.id)
    })

    // ── Test Step 7: Cancel Production Order Releases Allocation ───────────
    await t.test('7. Cancelling a production order releases allocation and reverts status', async () => {
      // Cancel the second production order (which was not yet approved/started)
      await mfgService.cancelOrder(secondMOId, company.id, undefined, branch.id)

      // Sales Order should revert back to PARTIALLY_IN_PRODUCTION
      const updatedSO = await prisma.salesOrder.findUniqueOrThrow({
        where: { id: salesOrder.id },
      })
      assert.equal(updatedSO.status, 'PARTIALLY_IN_PRODUCTION')

      const summary = await salesService.getSalesOrderManufacturingSummary(
        salesOrder.id,
        company.id,
        branch.id
      )
      assert.equal(summary.overallSalesOrderStatus, 'PARTIALLY_IN_PRODUCTION')
      assert.equal(summary.totalAllocatedQuantity, 1)
      assert.equal(summary.totalRemainingQuantity, 1) // 1 piece released!
      assert.equal(summary.canCreateProductionOrder, true)
    })

    // ── Test Step 8: Sync Sales Order Status with Manufacturing Outputs ────
    await t.test('8. Synchronizes Sales Order status dynamically when production orders complete', async () => {
      // Re-allocate the 1 remaining piece
      const createdMO3 = await salesService.createProductionOrderFromSalesOrder(
        salesOrder.id,
        {
          salesOrderItemId: soItem.id,
          bomId: bom.id,
          quantity: 1,
        },
        company.id,
        branch.id
      )

      // Both orders approved and completed
      await mfgService.approveOrder(createdMO3.id, company.id, undefined, branch.id)

      // Mark orders completed
      await prisma.manufacturingOrder.update({
        where: { id: firstMOId },
        data: { status: 'COMPLETED' },
      })
      await prisma.manufacturingOrder.update({
        where: { id: createdMO3.id },
        data: { status: 'COMPLETED' },
      })

      // Run status sync
      const { syncSalesOrderStatusFromManufacturing } = await import('./sales-manufacturing-sync.js')
      const newStatus = await syncSalesOrderStatusFromManufacturing(salesOrder.id)
      assert.equal(newStatus, 'MANUFACTURED')

      const completedSO = await prisma.salesOrder.findUniqueOrThrow({
        where: { id: salesOrder.id },
      })
      assert.equal(completedSO.status, 'MANUFACTURED')
    })

    await t.test('9. Generates BOM directly from Sales Order item with auto-calculated specs & prevents duplicate BOMs', async () => {
      // Create a new sales order with custom specifications
      const customSO = await salesService.createSalesOrder({
        companyId: company.id,
        branchId: branch.id,
        customerId: customer.id,
        orderDate: new Date().toISOString(),
        expectedDeliveryDate: new Date(Date.now() + 7 * 86400000).toISOString(),
        advanceAmount: 25000,
        notes: 'Handcrafted diamond emerald ring',
        items: [
          {
            description: 'Custom Royal Emerald Solitaire Ring',
            itemType: 'JEWELLERY',
            purity: '18K',
            quantity: 2,
            grossWeight: 16.5,
            netWeight: 14.0,
            stoneWeight: 2.5,
            unitRate: 60000,
            makingCharge: 5000,
            wastagePercent: 4.5,
            stoneCharge: 12000,
            taxRate: 3.0,
          },
        ],
      })

      const customItem = customSO.items[0]
      assert.ok(customItem, 'Sales order item must exist')

      // 1. Generate BOM from sales order item
      const generatedBom = await salesService.generateBomFromSalesOrderItem(
        customSO.id,
        customItem.id,
        {
          name: 'BOM - Custom Royal Emerald Solitaire Ring',
          wastagePercent: 5.0,
          makingCharge: 5500,
        },
        company.id,
        branch.id
      )

      assert.ok(generatedBom.id, 'BOM must be created with ID')
      assert.equal(generatedBom.name, 'BOM - Custom Royal Emerald Solitaire Ring')
      assert.ok(generatedBom.description?.includes(`[SO-ITEM: ${customItem.id}]`), 'BOM description must contain SO-ITEM marker')
      assert.ok(generatedBom.notes?.includes(`[SO-ID: ${customSO.id}]`), 'BOM notes must contain SO-ID marker')
      assert.equal(Number(generatedBom.estimatedMetalWeight), 7.0, 'Per-piece metal weight must be 14g / 2 = 7g')
      assert.equal(Number(generatedBom.estimatedStoneWeight), 1.25, 'Per-piece stone weight must be 2.5g / 2 = 1.25g')

      // Check materials created in BOM
      assert.equal(generatedBom.items.length, 2, 'Must have raw metal and stones')
      const metalMat = generatedBom.items.find(i => i.itemType === 'METAL')
      assert.ok(metalMat, 'Must include METAL component')
      assert.equal(metalMat.purity, '18K')
      assert.equal(metalMat.metalType, 'GOLD')
      assert.equal(Number(metalMat.expectedWeight), 7.0)

      const stoneMat = generatedBom.items.find(i => i.itemType === 'GEMSTONE' || i.itemType === 'DIAMOND')
      assert.ok(stoneMat, 'Must include stone component')
      assert.equal(Number(stoneMat.expectedWeight), 1.25)

      // 2. Duplicate generation test: Calling again returns the existing BOM without creating a duplicate
      const duplicateBom = await salesService.generateBomFromSalesOrderItem(
        customSO.id,
        customItem.id,
        {
          name: 'Duplicate Call',
        },
        company.id,
        branch.id
      )
      assert.equal(duplicateBom.id, generatedBom.id, 'Duplicate call must return existing BOM')

      // 3. Manufacturing summary verification: generated BOM is matched and set as default
      const mfgSummary = await salesService.getSalesOrderManufacturingSummary(customSO.id, company.id, branch.id)
      const trackingItem = mfgSummary.items.find(i => i.itemId === customItem.id)
      assert.ok(trackingItem, 'Tracking item must exist in summary')
      assert.equal(trackingItem.hasBom, true, 'hasBom must be true')
      assert.equal(trackingItem.defaultBomId, generatedBom.id, 'Generated BOM must be prioritized as defaultBomId')

      // 4. Create Production Order from the generated BOM
      const prodOrder = await salesService.createProductionOrderFromSalesOrder(
        customSO.id,
        {
          salesOrderItemId: customItem.id,
          bomId: generatedBom.id,
          quantity: 2,
        },
        company.id,
        branch.id
      )

      assert.ok(prodOrder.id, 'Production Order must be created')
      assert.equal(Number(prodOrder.quantity), 2)
      assert.equal(prodOrder.bomId, generatedBom.id)
      assert.equal(prodOrder.salesOrderId, customSO.id)
      assert.equal(prodOrder.salesOrderItemId, customItem.id)

      // Materials scaled for 2 pieces
      const poMetal = prodOrder.materials.find((m: any) => m.itemType === 'METAL')
      assert.ok(poMetal, 'Production Order must have raw metal requirement')
      assert.equal(Number(poMetal.plannedWeight), 14.0, 'Planned metal weight must scale to 7g * 2 = 14g')

      // Status should transition to IN_PRODUCTION
      const updatedSO = await prisma.salesOrder.findUniqueOrThrow({
        where: { id: customSO.id },
      })
      assert.equal(updatedSO.status, 'IN_PRODUCTION')
    })

    await t.test('10. Customer Directory integration preserves customerId FK and fetches customer details accurately', async () => {
      // Create sales order referencing existing customer
      const soWithCustomer = await salesService.createSalesOrder({
        companyId: company.id,
        branchId: branch.id,
        customerId: customer.id,
        orderDate: new Date().toISOString(),
        expectedDeliveryDate: new Date(Date.now() + 5 * 86400000).toISOString(),
        advanceAmount: 10000,
        notes: 'Customer directory linkage test',
        items: [
          {
            description: '22K Gold Bangles',
            itemType: 'JEWELLERY',
            purity: '22K',
            quantity: 1,
            grossWeight: 20.0,
            netWeight: 20.0,
            stoneWeight: 0,
            unitRate: 140000,
            makingCharge: 8000,
            wastagePercent: 3.0,
            stoneCharge: 0,
            taxRate: 3.0,
          },
        ],
      })

      assert.equal(soWithCustomer.customerId, customer.id, 'Customer ID must match selected customer')

      // Fetch summary and verify customer details auto-populated
      const mfgSummary = await salesService.getSalesOrderManufacturingSummary(soWithCustomer.id, company.id, branch.id)
      assert.equal(mfgSummary.customer.id, customer.id)
      assert.equal(mfgSummary.customer.name, 'Vikram Mehta')
      assert.equal(mfgSummary.customer.mobile, customer.mobile)
      assert.equal(mfgSummary.customer.email, customer.email)
    })

    await t.test('11. Deleting a sales order permanently removes it and unlinks manufacturing orders safely', async () => {
      // Create sales order for deletion test
      const orderToDelete = await salesService.createSalesOrder({
        companyId: company.id,
        branchId: branch.id,
        customerId: customer.id,
        orderDate: new Date().toISOString(),
        advanceAmount: 5000,
        items: [
          {
            description: 'Item to be deleted',
            itemType: 'JEWELLERY',
            purity: '22K',
            quantity: 1,
            grossWeight: 5.0,
            netWeight: 5.0,
            unitRate: 35000,
            makingCharge: 1500,
            wastagePercent: 2.0,
          },
        ],
      })

      // Link a manufacturing order to it
      const mo = await prisma.manufacturingOrder.create({
        data: {
          orderNumber: `MO-DEL-${Date.now()}`,
          companyId: company.id,
          branchId: branch.id,
          salesOrderId: orderToDelete.id,
          salesOrderItemId: orderToDelete.items[0]?.id ?? null,
          quantity: 1,
          status: 'DRAFT',
          targetWeight: 5.0,
        },
      })

      // Delete the sales order
      await salesService.deleteSalesOrder(orderToDelete.id, company.id, branch.id)

      // Verify sales order is gone
      const deletedCheck = await prisma.salesOrder.findFirst({
        where: { id: orderToDelete.id },
      })
      assert.equal(deletedCheck, null, 'Sales order must be completely deleted')

      // Verify items are gone
      const itemsCheck = await prisma.salesOrderItem.findMany({
        where: { salesOrderId: orderToDelete.id },
      })
      assert.equal(itemsCheck.length, 0, 'Sales order items must be deleted')

      // Verify linked manufacturing order had sales order unlinked
      const moCheck = await prisma.manufacturingOrder.findUniqueOrThrow({
        where: { id: mo.id },
      })
      assert.equal(moCheck.salesOrderId, null, 'Linked manufacturing order must have salesOrderId set to null')
      assert.equal(moCheck.salesOrderItemId, null, 'Linked manufacturing order must have salesOrderItemId set to null')

      // Clean up the temporary MO
      await prisma.manufacturingOrder.delete({ where: { id: mo.id } })
    })

  } finally {
    // Clean up test data
    try {
      await prisma.manufacturingProductionOutput.deleteMany({ where: { companyId: company.id } })
      await prisma.jobCard.deleteMany({ where: { companyId: company.id } })
      await prisma.manufacturingOrderMaterial.deleteMany({ where: { manufacturingOrder: { companyId: company.id } } })
      await prisma.manufacturingOrder.deleteMany({ where: { companyId: company.id } })
      await prisma.billOfMaterialItem.deleteMany({ where: { bom: { companyId: company.id } } })
      await prisma.billOfMaterial.deleteMany({ where: { companyId: company.id } })
      await prisma.salesOrderItem.deleteMany({ where: { salesOrder: { companyId: company.id } } })
      await prisma.salesOrder.deleteMany({ where: { companyId: company.id } })
      await prisma.product.deleteMany({ where: { companyId: company.id } })
      await prisma.productCategory.deleteMany({ where: { companyId: company.id } })
      await prisma.karigar.deleteMany({ where: { companyId: company.id } })
      await prisma.warehouse.deleteMany({ where: { companyId: company.id } })
      await prisma.customer.deleteMany({ where: { companyId: company.id } })
      await prisma.branch.deleteMany({ where: { companyId: company.id } })
      await prisma.company.deleteMany({ where: { id: company.id } })
    } catch {
      // Ignore cleanup error
    }
  }
})
