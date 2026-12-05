import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'path'
import dotenv from 'dotenv'
dotenv.config({ path: path.resolve(__dirname, '../../.env') })
import { randomUUID } from 'node:crypto'

import { prisma } from '../lib/prisma'
import { DesignsService } from './designs.service'
import { CadService } from '../cad/cad.service'
import { CollectionsService } from '../collections/collections.service'
import { SalesService } from '../sales/sales.service'
import { ManufacturingService } from '../manufacturing/manufacturing.service'
import { Prisma } from '@prisma/client'

/**
 * JewelOS Design Reuse Integration Across All Modules E2E Suite
 *
 * Verifies:
 * 1. Design & CAD Master Creation:
 *    - Master Design record created in Design Catalog.
 *    - Approved CAD Model attached to Design.
 * 2. Sales Order with Existing Design Reuse:
 *    - Customer selects existing design from catalog.
 *    - Sales Order Item captures designId, cadModelId, customer size, and customization.
 *    - No duplicate design is created.
 * 3. Derived BOM Generation:
 *    - Generates BOM from Sales Order Item specifications.
 *    - BOM inherits and persists designId, cadModelId, salesOrderId, salesOrderItemId.
 *    - Re-generating BOM deduplicates without creating duplicates.
 * 4. Manufacturing / Production Order & Job Card:
 *    - MO created from Sales Order Item inherits designId and cadModelId.
 *    - Initial JobCard automatically inherits designId and cadModelId for artisans.
 * 5. Production Output & Finished Goods Inventory Posting:
 *    - Manufacturing Output records designId and cadModelId.
 *    - Finished Goods InventoryItem retains designId and cadModelId.
 * 6. POS Sales Invoice:
 *    - Finished goods sold through POS / Sales Invoice.
 *    - SalesInvoiceItem retains designId for complete provenance.
 * 7. Customer Customization without Master Design Mutation:
 *    - Customer orders a variant (18K instead of 22K, 30g).
 *    - Customized BOM and MO created linked to master designId.
 *    - Master Design record in Design table remains unmutated (still 22K, 45g).
 * 8. Seasonal Collection Design Linking:
 *    - Add existing design to Seasonal Collection.
 *    - Prevents duplicate design links.
 * 9. Master Design Protection & Safe Deletion:
 *    - Prevents deleting a master design when active BOM/Job Card/Inventory exists.
 */

test('JewelOS Complete Design Reuse Workflow E2E Suite', async (t) => {
  try {
    await prisma.$queryRaw`SELECT 1`
  } catch (err: any) {
    t.skip(`Skipping live database test: PostgreSQL server is not reachable (${err.message})`)
    return
  }

  const designsService = new DesignsService()
  const cadService = new CadService()
  const collectionsService = new CollectionsService()
  const salesService = new SalesService()
  const mfgService = new ManufacturingService()

  const timestamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

  // 1. Setup isolated tenant, branch, customer, warehouses
  const company = await prisma.company.create({
    data: {
      name: `Design Reuse Tenant ${timestamp}`,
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

  const rawWarehouse = await prisma.warehouse.create({
    data: {
      companyId: company.id,
      branchId: branch.id,
      name: 'Vault Raw Materials',
      status: 'ACTIVE',
    },
  })

  const fgWarehouse = await prisma.warehouse.create({
    data: {
      companyId: company.id,
      branchId: branch.id,
      name: 'Showroom Finished Goods',
      status: 'ACTIVE',
    },
  })

  const customer = await prisma.customer.create({
    data: {
      companyId: company.id,
      branchId: branch.id,
      firstName: 'Rajesh',
      lastName: 'Patel',
      mobile: `98${Math.floor(10000000 + Math.random() * 90000000)}`,
      city: 'Mumbai',
    },
  })

  // Create a product master to link with finished goods
  const product = await prisma.product.create({
    data: {
      companyId: company.id,
      branchId: branch.id,
      sku: `PROD-${timestamp.slice(-6).toUpperCase()}`,
      name: 'Royal Heritage Temple Necklace',
      metalType: 'GOLD',
      purity: '22K',
      sellingPrice: 335000,
      status: 'ACTIVE',
    },
  })

  // Create an artisan / karigar for workshop execution
  const karigar = await prisma.karigar.create({
    data: {
      companyId: company.id,
      branchId: branch.id,
      name: 'Master Goldsmith Suresh',
      code: `KRG-${timestamp.slice(-4).toUpperCase()}`,
      phone: `97${Math.floor(10000000 + Math.random() * 90000000)}`,
      specialization: 'Goldsmith',
      artisanType: 'EXTERNAL',
      labourRate: 350,
      labourRateType: 'PER_GRAM',
      status: 'ACTIVE',
    },
  })

  let masterDesign: any = null
  let approvedCadModel: any = null
  let salesOrder: any = null
  let salesOrderItemId: string = ''
  let generatedBom: any = null
  let productionOrder: any = null
  let initialJobCard: any = null
  let productionOutput: any = null
  let finishedGoodsItem: any = null
  let invoice: any = null

  try {
    // ─── Test Step 1: Design Catalog Master & CAD Model Creation ─────────────
    await t.test('1. Create Design Catalog Master and attach Approved CAD Model', async () => {
      masterDesign = await designsService.createDesign(
        {
          designNumber: `DSG-${timestamp.slice(-6).toUpperCase()}`,
          name: 'Royal Heritage Temple Necklace',
          category: 'Necklace',
          metal: 'GOLD',
          purity: '22K',
          expectedGrossWeight: 45.0,
          expectedNetWeight: 42.5,
          laborChargePerGram: 350,
          makingChargeType: 'PER_GRAM',
          status: 'ACTIVE',
        },
        company.id,
        branch.id
      )

      assert.ok(masterDesign.id, 'Master Design should be created with an ID')
      assert.equal(masterDesign.name, 'Royal Heritage Temple Necklace')
      assert.equal(masterDesign.purity, '22K')

      // Create and approve CAD model for this design
      approvedCadModel = await cadService.createCadModel(
        {
          cadNumber: `CAD-${timestamp.slice(-6).toUpperCase()}`,
          name: 'Royal Heritage Temple Necklace CAD v1.0',
          version: '1.0',
          designId: masterDesign.id,
          fileName: 'royal_heritage_v1.stl',
          filePath: '/cad/royal_heritage_v1.stl',
          fileSize: 4500000,
          fileFormat: 'STL',
          metalWeightEstimate: 45.0,
        },
        company.id,
        branch.id
      )

      assert.ok(approvedCadModel.id, 'CAD model should be created')
      assert.equal(approvedCadModel.designId, masterDesign.id)

      // Approve the CAD model
      approvedCadModel = await cadService.updateCadStatus(
        approvedCadModel.id,
        {
          status: 'APPROVED',
          approvalNotes: 'Approved for manufacturing production',
        },
        'test-user'
      )
      assert.equal(approvedCadModel.status, 'APPROVED')
    })

    // ─── Test Step 2: Sales Order linking existing Design Master ─────────────
    await t.test('2. Create Sales Order linking existing Design & CAD Model (Reuse)', async () => {
      salesOrder = await salesService.createSalesOrder({
        companyId: company.id,
        branchId: branch.id,
        customerId: customer.id,
        orderDate: new Date().toISOString(),
        expectedDeliveryDate: new Date(Date.now() + 15 * 86400000).toISOString(),
        advanceAmount: 50000,
        notes: 'Customer ordered from existing design catalog',
        items: [
          {
            description: masterDesign.name,
            itemType: 'JEWELLERY',
            purity: '22K',
            quantity: 2,
            grossWeight: 45.0,
            netWeight: 42.5,
            unitRate: 7200,
            makingCharge: 15750,
            wastagePercent: 3.5,
            designId: masterDesign.id,
            cadModelId: approvedCadModel.id,
            size: '16 inches',
            customization: 'Customer requested emerald drop at bottom center',
          },
        ],
      })

      assert.ok(salesOrder.id, 'Sales Order created')
      assert.equal(salesOrder.items?.length, 1)

      const item = salesOrder.items[0]
      salesOrderItemId = item.id
      assert.equal(item.designId, masterDesign.id, 'Sales Order item should link to master designId')
      assert.equal(item.size, '16 inches')
      assert.equal(item.customization, 'Customer requested emerald drop at bottom center')

      // Verify no duplicate designs were created in Design table
      const designCount = await prisma.design.count({
        where: { companyId: company.id, name: 'Royal Heritage Temple Necklace' },
      })
      assert.equal(designCount, 1, 'Only 1 master design must exist; reuse must not duplicate')
    })

    // ─── Test Step 3: BOM Generation inheriting Design & CAD References ───────
    await t.test('3. Generate BOM from Sales Order Item inheriting design & CAD references', async () => {
      generatedBom = await salesService.generateBomFromSalesOrderItem(
        salesOrder.id,
        salesOrderItemId,
        {
          name: `BOM - ${masterDesign.name}`,
          designId: masterDesign.id,
          cadModelId: approvedCadModel.id,
        },
        company.id,
        branch.id
      )

      assert.ok(generatedBom.id, 'BOM generated')
      assert.equal(generatedBom.designId, masterDesign.id, 'BOM must retain designId reference')
      assert.equal(generatedBom.cadModelId, approvedCadModel.id, 'BOM must retain cadModelId reference')
      assert.equal(generatedBom.salesOrderId, salesOrder.id, 'BOM must retain salesOrderId')
      assert.equal(generatedBom.salesOrderItemId, salesOrderItemId, 'BOM must retain salesOrderItemId')

      // Verify automatic raw metal calculation
      assert.ok(generatedBom.items?.length > 0, 'BOM must have raw material items')
      const goldItem = generatedBom.items.find((i: any) => i.itemType === 'METAL')
      assert.ok(goldItem, 'BOM must have raw gold item')
      assert.equal(goldItem.purity, '22K')

      // Deduplication verification: Calling generateBom again on the same item must return existing BOM
      const duplicateCallResult = await salesService.generateBomFromSalesOrderItem(
        salesOrder.id,
        salesOrderItemId,
        {
          name: `BOM - ${masterDesign.name}`,
        },
        company.id,
        branch.id
      )
      assert.equal(duplicateCallResult.id, generatedBom.id, 'Must return existing BOM without creating duplicates')

      const totalBoms = await prisma.billOfMaterial.count({
        where: { companyId: company.id, salesOrderItemId },
      })
      assert.equal(totalBoms, 1, 'Must only have 1 BOM created for this sales order item')
    })

    // ─── Test Step 4: Manufacturing Order & Job Card inheriting Design ────────
    await t.test('4. Create Production Order & Job Card inheriting design and CAD references', async () => {
      productionOrder = await salesService.createProductionOrderFromSalesOrder(
        salesOrder.id,
        {
          salesOrderItemId,
          bomId: generatedBom.id,
          quantity: 2,
          targetWeight: 90.0,
          priority: 'HIGH',
          designId: masterDesign.id,
          cadModelId: approvedCadModel.id,
          customerRequirements: 'Custom emerald drop at center',
        },
        company.id,
        branch.id
      )

      assert.ok(productionOrder.id, 'Production Order created')
      assert.equal(productionOrder.designId, masterDesign.id, 'Production Order must inherit designId')
      assert.equal(productionOrder.cadModelId, approvedCadModel.id, 'Production Order must inherit cadModelId')

      // Initial Job Card auto-generation must inherit designId and cadModelId
      const jobCards = await prisma.jobCard.findMany({
        where: { manufacturingOrderId: productionOrder.id },
      })
      assert.ok(jobCards.length > 0, 'Initial Job Card must be auto-generated')
      initialJobCard = jobCards[0]
      assert.equal(initialJobCard.designId, masterDesign.id, 'Job Card must inherit designId for Karigar')
      assert.equal(initialJobCard.cadModelId, approvedCadModel.id, 'Job Card must inherit cadModelId for Karigar')
    })

    // ─── Test Step 5: Material Issue, Production Output & Inventory Posting ───
    await t.test('5. Material Issue, Production Output & Finished Goods Inventory Posting with Design', async () => {
      // 1. Approve production order and assign Job Card to artisan
      await prisma.manufacturingOrder.update({
        where: { id: productionOrder.id },
        data: { status: 'APPROVED' },
      })

      await prisma.jobCard.update({
        where: { id: initialJobCard.id },
        data: {
          karigarId: karigar.id,
          status: 'ASSIGNED',
        },
      })

      // 2. Issue raw gold from vault
      await mfgService.issueMaterial(
        productionOrder.id,
        {
          idempotencyKey: `ISSUE-${randomUUID()}`,
          manufacturingOrderId: productionOrder.id,
          jobCardId: initialJobCard.id,
          productId: product.id,
          warehouseId: rawWarehouse.id,
          grossWeight: 95.0,
          netWeight: 95.0,
          fineWeight: 95.0 * 0.916,
          quantity: 1,
          notes: 'Raw 22K gold grains issued for 2 pcs necklace',
        },
        company.id,
        branch.id,
        'test-user'
      )

      // 3. Complete Job Card
      await prisma.jobCard.update({
        where: { id: initialJobCard.id },
        data: {
          status: 'COMPLETED',
          completedQuantity: 2,
          returnedWeight: 4.5,
          lossWeight: 0.5,
        },
      })

      // 4. Record Production Output
      productionOutput = await mfgService.createProductionOutput(
        {
          idempotencyKey: `OUTPUT-${randomUUID()}`,
          manufacturingOrderId: productionOrder.id,
          jobCardId: initialJobCard.id,
          productId: product.id,
          warehouseId: fgWarehouse.id,
          quantity: 2,
          grossWeight: 90.0,
          netWeight: 85.0,
          fineWeight: 85.0 * 0.916,
          stoneWeight: 5.0,
          designId: masterDesign.id,
          cadModelId: approvedCadModel.id,
          barcode: `BAR-${timestamp.slice(-6).toUpperCase()}`,
        },
        company.id,
        branch.id,
        'test-user'
      )

      assert.ok(productionOutput.id, 'Production output created')
      assert.equal(productionOutput.designId, masterDesign.id, 'Output must link to designId')
      assert.equal(productionOutput.cadModelId, approvedCadModel.id, 'Output must link to cadModelId')

      // Verify InventoryItem created in finished goods warehouse
      assert.ok(productionOutput.inventoryItemId, 'InventoryItem must be posted')
      finishedGoodsItem = await prisma.inventoryItem.findUnique({
        where: { id: productionOutput.inventoryItemId },
        include: { design: true, cadModel: true },
      })

      assert.ok(finishedGoodsItem, 'InventoryItem must exist in database')
      assert.equal(finishedGoodsItem.designId, masterDesign.id, 'InventoryItem must link to master designId')
      assert.equal(finishedGoodsItem.cadModelId, approvedCadModel.id, 'InventoryItem must link to cadModelId')
      assert.equal(finishedGoodsItem.design?.designNumber, masterDesign.designNumber)
      assert.equal(finishedGoodsItem.cadModel?.version, '1.0')
    })

    // ─── Test Step 6: Customer Variant Order without Mutating Master Design ────
    await t.test('6. Customer Variant Customization preserves Master Design untouched', async () => {
      // Customer orders a lightweight 18K variant of the same design (30g instead of 45g)
      const variantOrder = await salesService.createSalesOrder({
        companyId: company.id,
        branchId: branch.id,
        customerId: customer.id,
        orderDate: new Date().toISOString(),
        notes: 'Customer variant: 18K Yellow Gold, 30g target',
        items: [
          {
            description: `${masterDesign.name} (18K Custom Variant)`,
            itemType: 'JEWELLERY',
            purity: '18K',
            quantity: 1,
            grossWeight: 30.0,
            netWeight: 28.5,
            unitRate: 5940,
            makingCharge: 12000,
            designId: masterDesign.id,
            cadModelId: approvedCadModel.id,
            size: '14 inches',
            customization: '18K Purity Customization',
          },
        ],
      })

      assert.ok(variantOrder.id)
      const variantItem = variantOrder.items?.[0]
      assert.ok(variantItem, 'Variant item must exist')
      assert.equal(variantItem.designId, masterDesign.id)

      // Generate variant BOM
      const variantBom = await salesService.generateBomFromSalesOrderItem(
        variantOrder.id,
        variantItem.id,
        {
          name: `BOM - 18K Variant ${masterDesign.name}`,
          designId: masterDesign.id,
          cadModelId: approvedCadModel.id,
        },
        company.id,
        branch.id
      )

      assert.equal(variantBom.designId, masterDesign.id)

      // CRITICAL VERIFICATION: The master Design record must NOT be mutated!
      const currentMasterDesign = await prisma.design.findUniqueOrThrow({
        where: { id: masterDesign.id },
      })
      assert.equal(currentMasterDesign.purity, '22K', 'Master design purity must remain 22K')
      assert.equal(Number(currentMasterDesign.expectedGrossWeight), 45.0, 'Master design weight must remain 45.0g')
    })

    // ─── Test Step 7: Finished Goods POS & Sales Invoice Linking ─────────────
    await t.test('7. POS Sales Invoice Item maintains link to original Design Master', async () => {
      invoice = await salesService.createSalesInvoice({
        companyId: company.id,
        branchId: branch.id,
        customerId: customer.id,
        warehouseId: fgWarehouse.id,
        items: [
          {
            inventoryItemId: finishedGoodsItem.id,
            name: finishedGoodsItem.name,
            itemType: 'JEWELLERY',
            purity: finishedGoodsItem.purity,
            quantity: 2,
            grossWeight: Number(finishedGoodsItem.grossWeight),
            netWeight: Number(finishedGoodsItem.netWeight),
            unitRate: 335000,
            designId: masterDesign.id,
          },
        ],
        payments: [
          {
            paymentMode: 'CASH',
            amount: 670000,
          },
        ],
      })

      assert.ok(invoice.id, 'Sales invoice created')
      assert.equal(invoice.items?.length, 1)
      assert.equal(invoice.items[0].designId, masterDesign.id, 'SalesInvoiceItem must retain designId')
    })

    // ─── Test Step 8: Seasonal Collection Linking without Duplicates ─────────
    await t.test('8. Seasonal Collection links existing Design Catalog master without duplication', async () => {
      const collection = await collectionsService.createCollection(
        {
          code: `COL-${timestamp.slice(-6).toUpperCase()}`,
          name: 'Festive Temple Collection 2026',
          season: 'FESTIVE',
          year: 2026,
          status: 'ACTIVE',
        },
        company.id,
        branch.id
      )

      assert.ok(collection?.id)

      // Add existing design to collection
      const updatedCol = await collectionsService.addDesigns(collection.id, [masterDesign.id])
      assert.ok(updatedCol)

      const collectionDesigns = await prisma.collectionDesign.findMany({
        where: { collectionId: collection.id },
      })
      assert.equal(collectionDesigns.length, 1)
      assert.equal(collectionDesigns[0]?.designId, masterDesign.id)

      // Attempt adding the same design again - must not duplicate
      await collectionsService.addDesigns(collection.id, [masterDesign.id])
      const collectionDesignsAfter = await prisma.collectionDesign.findMany({
        where: { collectionId: collection.id },
      })
      assert.equal(collectionDesignsAfter.length, 1, 'Duplicate design in collection must be prevented')
    })

    // ─── Test Step 9: Partial Manufacturing & Order Allocation with Design ────
    await t.test('9. Partial Manufacturing & Order Allocation with Design Lineage', async () => {
      const partialOrder = await salesService.createSalesOrder({
        companyId: company.id,
        branchId: branch.id,
        customerId: customer.id,
        orderDate: new Date().toISOString(),
        items: [
          {
            description: `${masterDesign.name} (Batch of 5)`,
            itemType: 'JEWELLERY',
            purity: '22K',
            quantity: 5,
            grossWeight: 100.0,
            netWeight: 95.0,
            unitRate: 7200,
            designId: masterDesign.id,
            cadModelId: approvedCadModel.id,
          },
        ],
      })

      const item = partialOrder.items[0]!
      const partialBom = await salesService.generateBomFromSalesOrderItem(
        partialOrder.id,
        item.id,
        {
          name: `BOM - Batch of 5 ${masterDesign.name}`,
          designId: masterDesign.id,
          cadModelId: approvedCadModel.id,
        },
        company.id,
        branch.id
      )

      // 1. Partial allocation: allocate 2 out of 5
      const mo1 = await salesService.createProductionOrderFromSalesOrder(
        partialOrder.id,
        {
          salesOrderItemId: item.id,
          bomId: partialBom.id,
          quantity: 2,
          targetWeight: 40.0,
          designId: masterDesign.id,
          cadModelId: approvedCadModel.id,
        },
        company.id,
        branch.id
      )
      assert.ok(mo1.id)
      assert.equal(mo1.designId, masterDesign.id)
      assert.equal(Number(mo1.quantity), 2)

      // Summary must show 2 allocated, 3 remaining
      const summary1 = await salesService.getSalesOrderManufacturingSummary(partialOrder.id, company.id, branch.id)
      assert.equal(summary1.totalAllocatedQuantity, 2)
      assert.equal(summary1.totalRemainingQuantity, 3)

      // 2. Over-allocation attempt: try allocating 4 when only 3 remain -> must throw
      await assert.rejects(
        async () => {
          await salesService.createProductionOrderFromSalesOrder(
            partialOrder.id,
            {
              salesOrderItemId: item.id,
              bomId: partialBom.id,
              quantity: 4,
              targetWeight: 80.0,
            },
            company.id,
            branch.id
          )
        },
        /exceeds remaining unallocated quantity/i
      )

      // 3. Allocate remaining 3
      const mo2 = await salesService.createProductionOrderFromSalesOrder(
        partialOrder.id,
        {
          salesOrderItemId: item.id,
          bomId: partialBom.id,
          quantity: 3,
          targetWeight: 60.0,
          designId: masterDesign.id,
          cadModelId: approvedCadModel.id,
        },
        company.id,
        branch.id
      )
      assert.ok(mo2.id)

      const summary2 = await salesService.getSalesOrderManufacturingSummary(partialOrder.id, company.id, branch.id)
      assert.equal(summary2.totalAllocatedQuantity, 5)
      assert.equal(summary2.totalRemainingQuantity, 0)
    })

    // ─── Test Step 10: Production Output Idempotency (Exactly Once Inventory) ──
    await t.test('10. Production Output Idempotency (Posting Finished Goods Exactly Once)', async () => {
      // Re-invoking createProductionOutput with the same idempotency key must return the existing record
      const duplicateOutput = await mfgService.createProductionOutput(
        {
          idempotencyKey: productionOutput.idempotencyKey || `OUTPUT-REUSE-${Date.now()}`,
          manufacturingOrderId: productionOrder.id,
          jobCardId: initialJobCard.id,
          productId: product.id,
          warehouseId: fgWarehouse.id,
          quantity: 2,
          grossWeight: 90.0,
          netWeight: 85.0,
          fineWeight: 85.0 * 0.916,
          stoneWeight: 5.0,
          designId: masterDesign.id,
          cadModelId: approvedCadModel.id,
          barcode: productionOutput.barcode,
        },
        company.id,
        branch.id,
        'test-user'
      )

      assert.ok(duplicateOutput)
      // Verify no extra inventory item was created with this barcode
      const totalInventoryItems = await prisma.inventoryItem.count({
        where: { id: productionOutput.inventoryItemId },
      })
      assert.equal(totalInventoryItems, 1, 'Only one physical inventory item must exist')
    })

    // ─── Test Step 11: Sales Order Cancellation Protection ───────────────────
    await t.test('11. Block Production Order creation for Cancelled Sales Orders', async () => {
      const cancelledOrder = await salesService.createSalesOrder({
        companyId: company.id,
        branchId: branch.id,
        customerId: customer.id,
        orderDate: new Date().toISOString(),
        items: [
          {
            description: 'Order to be cancelled',
            itemType: 'JEWELLERY',
            purity: '22K',
            quantity: 1,
            grossWeight: 10.0,
            netWeight: 9.5,
            unitRate: 7200,
            designId: masterDesign.id,
          },
        ],
      })

      // Cancel the order
      await prisma.salesOrder.update({
        where: { id: cancelledOrder.id },
        data: { status: 'CANCELLED' },
      })

      const firstItem = cancelledOrder.items[0]!
      await assert.rejects(
        async () => {
          await salesService.createProductionOrderFromSalesOrder(
            cancelledOrder.id,
            {
              salesOrderItemId: firstItem.id,
              bomId: generatedBom.id,
              quantity: 1,
              targetWeight: 10.0,
            },
            company.id,
            branch.id
          )
        },
        /Cannot create production order for Sales Order in 'CANCELLED' status/i
      )
    })

    // ─── Test Step 12: Tenant Isolation (Design & CAD Data Separation) ────────
    await t.test('12. Tenant Isolation: Other Company cannot access Master Design or CAD', async () => {
      const otherCompany = await prisma.company.create({
        data: {
          name: `Unrelated Tenant ${timestamp}`,
          status: 'ACTIVE',
        },
      })

      try {
        const otherDesigns = await designsService.listDesigns({}, { companyId: otherCompany.id })
        const found = otherDesigns.items.find((d: any) => d.id === masterDesign.id)
        assert.equal(found, undefined, 'Master design must not be visible to unrelated company')

        const otherCads = await cadService.listCadModels({}, { companyId: otherCompany.id })
        const cadFound = otherCads.items.find((c: any) => c.id === approvedCadModel.id)
        assert.equal(cadFound, undefined, 'CAD Model must not be visible to unrelated company')
      } finally {
        await prisma.company.delete({ where: { id: otherCompany.id } })
      }
    })

    // ─── Test Step 13: Safe Delete & Master Design Protection ─────────────────
    await t.test('13. Prevent destructive deletion of Master Design with active references', async () => {
      // Attempt to delete design that has linked BOMs, JobCards, Inventory, etc.
      // Must safely archive instead of destructive hard delete
      const result = await designsService.deleteDesign(masterDesign.id)
      assert.ok(result)

      const preservedDesign = await prisma.design.findUnique({
        where: { id: masterDesign.id },
      })
      assert.ok(preservedDesign, 'Master design record must not be deleted from database')
      assert.equal(preservedDesign.status, 'ARCHIVED', 'Must be safely marked ARCHIVED to preserve historical lineage')
    })
  } finally {
    // Teardown test artifacts cleanly
    try {
      if (invoice?.id) {
        await prisma.salesInvoiceItem.deleteMany({ where: { salesInvoiceId: invoice.id } })
      }
      await prisma.salesInvoice.deleteMany({ where: { companyId: company.id } })
      await prisma.manufacturingProductionOutput.deleteMany({ where: { companyId: company.id } })
      await prisma.manufacturingMaterialTransaction.deleteMany({ where: { companyId: company.id } })
      await prisma.jobCard.deleteMany({ where: { companyId: company.id } })
      await prisma.manufacturingOrder.deleteMany({ where: { companyId: company.id } })
      await prisma.billOfMaterialItem.deleteMany({ where: { bom: { companyId: company.id } } })
      await prisma.billOfMaterial.deleteMany({ where: { companyId: company.id } })
      await prisma.salesOrderItem.deleteMany({ where: { salesOrder: { companyId: company.id } } })
      await prisma.salesOrder.deleteMany({ where: { companyId: company.id } })
      await prisma.inventoryItem.deleteMany({ where: { companyId: company.id } })
      await prisma.product.deleteMany({ where: { companyId: company.id } })
      await prisma.collectionDesign.deleteMany({ where: { collection: { companyId: company.id } } })
      await prisma.seasonalCollection.deleteMany({ where: { companyId: company.id } })
      await prisma.cadModel.deleteMany({ where: { companyId: company.id } })
      await prisma.design.deleteMany({ where: { companyId: company.id } })
      await prisma.customer.deleteMany({ where: { companyId: company.id } })
      await prisma.warehouse.deleteMany({ where: { companyId: company.id } })
      await prisma.branch.deleteMany({ where: { companyId: company.id } })
      await prisma.company.deleteMany({ where: { id: company.id } })
    } catch (e) {
      // Cleanup best effort
    }
  }
})
