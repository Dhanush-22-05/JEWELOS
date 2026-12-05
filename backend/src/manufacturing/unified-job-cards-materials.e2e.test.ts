import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'path'
import dotenv from 'dotenv'
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

import { prisma } from '../lib/prisma'
import { ManufacturingService } from './manufacturing.service'
import { InventoryRepository } from '../inventory/inventory.repository'

/**
 * JewelOS Unified Job Cards & Material Issue/Return Verification E2E Suite
 *
 * Verifies:
 * 1. Unified Job Cards:
 *    - Standalone Job Card (Method B) created without a Production Order, linked to Product.
 *    - Order-Linked Job Card (Method A) created from an approved Production Order.
 *    - Both appear in unified Job Cards listing with correct metadata and product association.
 *    - Querying by ID returns full dossier with linked transactions.
 * 2. Unified Material Issues & Returns:
 *    - Order-linked Material Issue created.
 *    - Standalone Material Issue created (no Production Order).
 *    - Both appear in unified Material Transactions listing (findMaterialTransactions / GET /manufacturing/materials).
 *    - Shows correct issue number, order reference (or null), job card, karigar, vault, and weights.
 * 3. Material Return Integration & Balance Constraint:
 *    - Return linked via issueTransactionId.
 *    - Enforces Return Gross Weight <= Remaining Unreturned Balance.
 *    - Partial return updates balance and marks PARTIALLY_RETURNED.
 *    - Over-return attempt is rejected.
 *    - Final return brings balance to 0 and marks FULLY_RETURNED.
 * 4. Company & Branch isolation.
 */

test('JewelOS Unified Job Cards and Material Issue & Return Verification E2E Suite', async (t) => {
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
      name: `Unified Tenant ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  const otherCompany = await prisma.company.create({
    data: {
      name: `Other Tenant ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  const branch = await prisma.branch.create({
    data: {
      name: `Unified Workshop Branch ${timestamp}`,
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  const centralVault = await prisma.warehouse.create({
    data: {
      name: `Bullion Vault ${timestamp}`,
      companyId: company.id,
      branchId: null,
      status: 'ACTIVE',
    },
  })

  const karigar = await prisma.karigar.create({
    data: {
      code: `KG-${timestamp}`,
      name: `Artisan Mahesh ${timestamp}`,
      phone: `93333${String(timestamp).slice(-5)}`,
      specialization: 'Master Goldsmith',
      status: 'ACTIVE',
      companyId: company.id,
      branchId: branch.id,
    },
  })

  const rawGoldProduct = await prisma.product.create({
    data: {
      sku: `RAW-GLD-${timestamp}`,
      name: '24K Raw Gold Granules',
      productType: 'RAW_MATERIAL',
      metalType: 'GOLD',
      purity: '24K',
      costPrice: 7500,
      sellingPrice: 8000,
      companyId: company.id,
    },
  })

  const necklaceProduct = await prisma.product.create({
    data: {
      sku: `NCK-22K-${timestamp}`,
      name: '22K Bridal Gold Necklace',
      productType: 'JEWELLERY',
      metalType: 'GOLD',
      purity: '22K',
      grossWeight: 45.0,
      netWeight: 45.0,
      fineWeight: 41.25,
      costPrice: 300000,
      sellingPrice: 350000,
      companyId: company.id,
    },
  })

  const ringProduct = await prisma.product.create({
    data: {
      sku: `RNG-22K-${timestamp}`,
      name: '22K Traditional Solitaire Ring',
      productType: 'JEWELLERY',
      metalType: 'GOLD',
      purity: '22K',
      grossWeight: 6.0,
      netWeight: 6.0,
      fineWeight: 5.5,
      costPrice: 42000,
      sellingPrice: 48000,
      companyId: company.id,
    },
  })

  const invRepo = new InventoryRepository()

  // Stock 500g raw gold into central vault
  await invRepo.createReceipt({
    companyId: company.id,
    branchId: branch.id,
    warehouseId: centralVault.id,
    productId: rawGoldProduct.id,
    name: rawGoldProduct.name,
    itemType: 'RAW_MATERIAL',
    itemCode: `RAW-${timestamp}`,
    barcode: `BC-RAW-${timestamp}`,
    purity: '24K',
    quantity: 1,
    grossWeight: 500.0,
    netWeight: 500.0,
    fineWeight: 500.0,
  })

  const scope = {
    companyId: company.id,
    branchId: branch.id,
    userId: 'test-user-admin',
  }

  let standaloneCard: any
  let prodOrder: any
  let orderLinkedCard: any
  let orderIssueTx: any
  let standaloneIssueTx: any

  try {
    // -------------------------------------------------------------
    // Test 1: Create Method B (Standalone Job Card without Order)
    // -------------------------------------------------------------
    await t.test('1. Create Standalone Job Card (Method B) linked to Product', async () => {
      standaloneCard = await mfgService.createJobCard(
        {
          productId: necklaceProduct.id,
          operation: 'CASTING',
          karigarId: karigar.id,
          plannedQuantity: 2,
          notes: 'Handmade bridal necklace batch - standalone order',
        },
        company.id,
        branch.id
      )

      assert.ok(standaloneCard.id, 'Job Card ID should exist')
      assert.ok(standaloneCard.jobCardNumber.startsWith('JC-'), 'Job Card number should follow JC- format')
      assert.equal(standaloneCard.manufacturingOrderId, null, 'manufacturingOrderId must be null')
      assert.equal(standaloneCard.productId, necklaceProduct.id, 'productId must match necklaceProduct')
      assert.equal(Number(standaloneCard.plannedQuantity), 2, 'plannedQuantity must be 2')
      assert.equal(standaloneCard.operation, 'CASTING', 'operation must be CASTING')
      assert.equal(standaloneCard.status, 'ASSIGNED', 'Status must default to ASSIGNED')
    })

    // -------------------------------------------------------------
    // Test 2: Create Method A (Order-linked Job Card)
    // -------------------------------------------------------------
    await t.test('2. Create Order-linked Job Card (Method A) from Production Order', async () => {
      // Create BOM
      const bom = await mfgService.createBom(
        {
          bomNumber: `BOM-RING-${timestamp}`,
          name: '22K Solitaire Ring Master BOM',
          productId: ringProduct.id,
          targetQuantity: 5,
          targetUnit: 'PIECE',
          estimatedMetalWeight: 30.0,
          items: [
            {
              itemType: 'METAL',
              metalType: 'GOLD',
              purity: '24K',
              productId: rawGoldProduct.id,
              quantity: 1,
              unit: 'GRAM',
              expectedWeight: 30.0,
              sequence: 1,
            },
          ],
        },
        company.id,
        branch.id
      )

      // Create Production Order
      prodOrder = await mfgService.createManufacturingOrder(
        {
          orderNumber: `MO-UNIFIED-${timestamp}`,
          bomId: bom.id,
          productId: ringProduct.id,
          sourceWarehouseId: centralVault.id,
          targetWarehouseId: centralVault.id,
          quantity: 5,
          targetWeight: 30.0,
          materials: [
            {
              itemType: 'METAL',
              productId: rawGoldProduct.id,
              purity: '24K',
              unit: 'GRAM',
              plannedQuantity: 1,
              plannedWeight: 30.0,
              unitCost: 7500,
            },
          ],
        },
        company.id,
        branch.id
      )

      // Approve Order
      await mfgService.submitOrder(prodOrder.id, company.id, undefined, branch.id)
      await mfgService.approveOrder(prodOrder.id, company.id, undefined, branch.id)

      // Create Order-linked Job Card
      orderLinkedCard = await mfgService.createJobCard(
        {
          manufacturingOrderId: prodOrder.id,
          operation: 'FILING',
          karigarId: karigar.id,
          plannedQuantity: 5,
          notes: 'Filing & shaping 5 solitaire rings',
        },
        company.id,
        branch.id
      )

      assert.ok(orderLinkedCard.id, 'Order-linked Job Card ID should exist')
      assert.equal(orderLinkedCard.manufacturingOrderId, prodOrder.id, 'manufacturingOrderId must match Production Order')
      assert.equal(orderLinkedCard.productId, ringProduct.id, 'productId must be automatically populated from Order')
      assert.equal(Number(orderLinkedCard.plannedQuantity), 5, 'plannedQuantity must be 5')
      assert.equal(orderLinkedCard.operation, 'FILING', 'operation must be FILING')
    })

    // -------------------------------------------------------------
    // Test 3: Unified Job Cards Query
    // -------------------------------------------------------------
    await t.test('3. Unified Job Cards Query returns both Standalone and Order-linked cards', async () => {
      const allCards = await mfgService.getJobCards(scope, {})

      assert.ok(allCards.length >= 2, 'Should return at least both created job cards')

      const standaloneFound = allCards.find((c: any) => c.productId === necklaceProduct.id && !c.manufacturingOrderId)
      const orderLinkedFound = allCards.find((c: any) => c.manufacturingOrderId === prodOrder.id)

      assert.ok(standaloneFound, 'Standalone Job Card must be present in unified listing')
      assert.equal(standaloneFound.product?.name, necklaceProduct.name, 'Product name must be populated for standalone')
      assert.equal(standaloneFound.manufacturingOrder, null, 'manufacturingOrder relation must be null')

      assert.ok(orderLinkedFound, 'Order-linked Job Card must be present in unified listing')
      assert.equal(orderLinkedFound.product?.name, ringProduct.name, 'Product name must be populated for order-linked')
      assert.ok(orderLinkedFound.manufacturingOrder?.orderNumber, 'Production Order reference must be populated')

      // Query isolated tenant to verify company filtering
      const otherCompanyCards = await mfgService.getJobCards(
        { companyId: otherCompany.id, branchId: undefined },
        {}
      )
      assert.equal(otherCompanyCards.length, 0, 'Other company must have 0 job cards')
    })

    // -------------------------------------------------------------
    // Test 4: Issue Material (Both Order-linked and Standalone)
    // -------------------------------------------------------------
    await t.test('4. Issue Material for both Order-linked and Standalone Job Cards', async () => {
      // A. Issue Material for Order-linked Job Card
      orderIssueTx = await mfgService.issueMaterial(
        prodOrder.id,
        {
          manufacturingOrderId: prodOrder.id,
          jobCardId: orderLinkedCard.id,
          productId: rawGoldProduct.id,
          warehouseId: centralVault.id,
          quantity: 1,
          grossWeight: 30.0,
          netWeight: 30.0,
          fineWeight: 30.0,
          idempotencyKey: `ORDER-ISSUE-${timestamp}`,
        },
        company.id,
        branch.id,
        'test-user-admin'
      )

      assert.ok(orderIssueTx.id, 'Order issue transaction ID should exist')
      assert.equal(orderIssueTx.transactionType, 'PRODUCTION_ISSUE', 'Transaction type must be PRODUCTION_ISSUE')
      assert.equal(orderIssueTx.manufacturingOrderId, prodOrder.id, 'manufacturingOrderId must match')
      assert.equal(Number(orderIssueTx.grossWeight), 30.0, 'grossWeight must be 30.0g')

      // B. Issue Material for Standalone Job Card (Direct Issue)
      standaloneIssueTx = await mfgService.issueMaterial(
        null,
        {
          jobCardId: standaloneCard.id,
          productId: rawGoldProduct.id,
          karigarId: karigar.id,
          warehouseId: centralVault.id,
          quantity: 1,
          grossWeight: 50.0,
          netWeight: 50.0,
          fineWeight: 50.0,
          idempotencyKey: `STANDALONE-ISSUE-${timestamp}`,
        },
        company.id,
        branch.id,
        'test-user-admin'
      )

      assert.ok(standaloneIssueTx.id, 'Standalone issue transaction ID should exist')
      assert.equal(standaloneIssueTx.transactionType, 'PRODUCTION_ISSUE', 'Transaction type must be PRODUCTION_ISSUE')
      assert.equal(standaloneIssueTx.manufacturingOrderId, null, 'manufacturingOrderId must be null')
      assert.equal(standaloneIssueTx.productId, rawGoldProduct.id, 'productId must match raw gold')
      assert.equal(standaloneIssueTx.karigarId, karigar.id, 'karigarId must match assigned karigar')
      assert.equal(Number(standaloneIssueTx.grossWeight), 50.0, 'grossWeight must be 50.0g')
    })

    // -------------------------------------------------------------
    // Test 5: Unified Material Transactions Listing & Return Balances
    // -------------------------------------------------------------
    await t.test('5. Unified Material Transactions Listing returns all transactions with balances', async () => {
      const allTx = await mfgService.getMaterialTransactions(scope, {})

      assert.ok(allTx.length >= 2, 'Should return both issued material transactions')

      const foundOrderIssue = allTx.find((tx: any) => tx.id === orderIssueTx.id)
      const foundStandaloneIssue = allTx.find((tx: any) => tx.id === standaloneIssueTx.id)

      assert.ok(foundOrderIssue, 'Order issue must be present in unified listing')
      assert.equal(Number(foundOrderIssue.remainingBalance), 30.0, 'Initial remaining balance should equal gross weight')
      assert.equal(foundOrderIssue.returnStatus, 'UNRETURNED', 'Initial status must be UNRETURNED')
      assert.ok(foundOrderIssue.manufacturingOrder?.orderNumber, 'Order number reference must be included')

      assert.ok(foundStandaloneIssue, 'Standalone issue must be present in unified listing')
      assert.equal(Number(foundStandaloneIssue.remainingBalance), 50.0, 'Initial remaining balance should equal 50.0g')
      assert.equal(foundStandaloneIssue.returnStatus, 'UNRETURNED', 'Initial status must be UNRETURNED')
      assert.equal(foundStandaloneIssue.manufacturingOrder, null, 'manufacturingOrder reference must be null')
      assert.equal(foundStandaloneIssue.product?.name, rawGoldProduct.name, 'Material product name must be present')
      assert.equal(foundStandaloneIssue.jobCard?.product?.name, necklaceProduct.name, 'Job card target product must be present')
    })

    // -------------------------------------------------------------
    // Test 6: Material Return & Balance Validation Constraint
    // -------------------------------------------------------------
    await t.test('6. Return Material linked via issueTransactionId and enforce remaining balance', async () => {
      // Partial Return 1: Return 20.0g from 50.0g standalone issue
      const partialReturn = await mfgService.returnMaterial(
        null,
        {
          issueTransactionId: standaloneIssueTx.id,
          productId: rawGoldProduct.id,
          karigarId: karigar.id,
          warehouseId: centralVault.id,
          quantity: 1,
          grossWeight: 20.0,
          netWeight: 20.0,
          fineWeight: 20.0,
          notes: 'Unused casting sprue scrap',
          idempotencyKey: `RETURN-1-${timestamp}`,
        },
        company.id,
        branch.id,
        'test-user-admin'
      )

      assert.ok(partialReturn.id, 'Partial return transaction ID should exist')
      assert.equal(partialReturn.transactionType, 'PRODUCTION_RETURN', 'Transaction type must be PRODUCTION_RETURN')
      assert.equal(partialReturn.issueTransactionId, standaloneIssueTx.id, 'issueTransactionId must link to original issue')

      // Check balance on original issue transaction
      const txAfterPartial = await mfgService.getMaterialTransactions(scope, {})
      const updatedIssue = txAfterPartial.find((tx: any) => tx.id === standaloneIssueTx.id)
      assert.ok(updatedIssue)
      assert.equal(Number(updatedIssue.totalReturnedWeight), 20.0, 'totalReturnedWeight must be 20.0g')
      assert.equal(Number(updatedIssue.remainingBalance), 30.0, 'remainingBalance must be 30.0g (50 - 20)')
      assert.equal(updatedIssue.returnStatus, 'PARTIALLY_RETURNED', 'Status must be PARTIALLY_RETURNED')

      // Over-Return Attempt: Attempt to return 35.0g when remaining balance is only 30.0g
      await assert.rejects(
        async () => {
          await mfgService.returnMaterial(
            null,
            {
              issueTransactionId: standaloneIssueTx.id,
              productId: rawGoldProduct.id,
              karigarId: karigar.id,
              warehouseId: centralVault.id,
              quantity: 1,
              grossWeight: 35.0,
              netWeight: 35.0,
              fineWeight: 35.0,
              idempotencyKey: `OVER-RETURN-${timestamp}`,
            },
            company.id,
            branch.id,
            'test-user-admin'
          )
        },
        /exceeds remaining unreturned balance/i,
        'Should reject return weight exceeding remaining balance'
      )

      // Final Return: Return remaining 30.0g
      const finalReturn = await mfgService.returnMaterial(
        null,
        {
          issueTransactionId: standaloneIssueTx.id,
          productId: rawGoldProduct.id,
          karigarId: karigar.id,
          warehouseId: centralVault.id,
          quantity: 1,
          grossWeight: 30.0,
          netWeight: 30.0,
          fineWeight: 30.0,
          notes: 'Final floor scrap and sweeps',
          idempotencyKey: `RETURN-FINAL-${timestamp}`,
        },
        company.id,
        branch.id,
        'test-user-admin'
      )

      assert.ok(finalReturn.id, 'Final return should succeed')

      // Verify status is FULLY_RETURNED
      const txAfterFinal = await mfgService.getMaterialTransactions(scope, {})
      const fullyReturnedIssue = txAfterFinal.find((tx: any) => tx.id === standaloneIssueTx.id)
      assert.ok(fullyReturnedIssue)
      assert.equal(Number(fullyReturnedIssue.totalReturnedWeight), 50.0, 'totalReturnedWeight must be 50.0g')
      assert.equal(Number(fullyReturnedIssue.remainingBalance), 0.0, 'remainingBalance must be 0.0g')
      assert.equal(fullyReturnedIssue.returnStatus, 'FULLY_RETURNED', 'Status must be FULLY_RETURNED')

      // Attempt to return even 0.1g now should fail
      await assert.rejects(
        async () => {
          await mfgService.returnMaterial(
            null,
            {
              issueTransactionId: standaloneIssueTx.id,
              productId: rawGoldProduct.id,
              karigarId: karigar.id,
              warehouseId: centralVault.id,
              quantity: 1,
              grossWeight: 0.1,
              netWeight: 0.1,
              fineWeight: 0.1,
              idempotencyKey: `EXTRA-RETURN-${timestamp}`,
            },
            company.id,
            branch.id,
            'test-user-admin'
          )
        },
        /exceeds remaining unreturned balance/i,
        'Should reject any further returns once fully returned'
      )
    })

    // -------------------------------------------------------------
    // Test 7: Job Card Details Dossier
    // -------------------------------------------------------------
    await t.test('7. Job Card Dossier retrieves linked transactions and progress', async () => {
      const orderCardDossier = await mfgService.getJobCardById(orderLinkedCard.id, company.id, branch.id)
      assert.ok(orderCardDossier, 'Dossier must be returned')
      assert.equal(orderCardDossier.id, orderLinkedCard.id)
      assert.ok(orderCardDossier.transactions && orderCardDossier.transactions.length >= 1, 'Should include linked material transactions')
      assert.equal(orderCardDossier.transactions[0]!.id, orderIssueTx.id)
    })
  } finally {
    // Teardown test tenant
    try {
      await prisma.manufacturingMaterialTransaction.deleteMany({
        where: { companyId: { in: [company.id, otherCompany.id] } },
      })
      await prisma.jobCard.deleteMany({
        where: { companyId: { in: [company.id, otherCompany.id] } },
      })
      await prisma.manufacturingOrderMaterial.deleteMany({
        where: { manufacturingOrder: { companyId: { in: [company.id, otherCompany.id] } } },
      })
      await prisma.manufacturingOrder.deleteMany({
        where: { companyId: { in: [company.id, otherCompany.id] } },
      })
      await prisma.billOfMaterialItem.deleteMany({
        where: { bom: { companyId: { in: [company.id, otherCompany.id] } } },
      })
      await prisma.billOfMaterial.deleteMany({
        where: { companyId: { in: [company.id, otherCompany.id] } },
      })
      await prisma.inventoryLedger.deleteMany({
        where: { companyId: { in: [company.id, otherCompany.id] } },
      })
      await prisma.stockBalance.deleteMany({
        where: { companyId: { in: [company.id, otherCompany.id] } },
      })
      await prisma.inventoryItem.deleteMany({
        where: { companyId: { in: [company.id, otherCompany.id] } },
      })
      await prisma.product.deleteMany({
        where: { companyId: { in: [company.id, otherCompany.id] } },
      })
      await prisma.employee.deleteMany({
        where: { companyId: { in: [company.id, otherCompany.id] } },
      })
      await prisma.karigar.deleteMany({
        where: { companyId: { in: [company.id, otherCompany.id] } },
      })
      await prisma.warehouse.deleteMany({
        where: { companyId: { in: [company.id, otherCompany.id] } },
      })
      await prisma.branch.deleteMany({
        where: { companyId: { in: [company.id, otherCompany.id] } },
      })
      await prisma.company.deleteMany({
        where: { id: { in: [company.id, otherCompany.id] } },
      })
    } catch (cleanErr) {
      // Ignore cleanup error in test
    }
  }
})
