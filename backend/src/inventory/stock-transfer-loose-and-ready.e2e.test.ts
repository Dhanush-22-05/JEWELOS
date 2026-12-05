import test, { describe } from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma'
import { inventoryRepository } from './inventory.repository'

describe('JewelOS — Complete Stock Transfer Suite (Ready-Made Discrete & Loose Stock Partial)', () => {
  const timestamp = Date.now()

  let company: any
  let branchA: any
  let branchB: any
  let vaultA: any
  let counterA: any
  let vaultB: any
  let user: any

  let goldRingItem: any
  let goldBullionItem: any

  test('0. Setup company, branches, warehouses, user, and initial stock', async () => {
    company = await prisma.company.create({
      data: {
        name: `Transfer Test Jewels ${timestamp}`,
        status: 'ACTIVE',
      },
    })

    branchA = await prisma.branch.create({
      data: {
        companyId: company.id,
        name: `Branch A Downtown ${timestamp}`,
        status: 'ACTIVE',
      },
    })

    branchB = await prisma.branch.create({
      data: {
        companyId: company.id,
        name: `Branch B Mall ${timestamp}`,
        status: 'ACTIVE',
      },
    })

    vaultA = await prisma.warehouse.create({
      data: {
        companyId: company.id,
        branchId: branchA.id,
        name: 'Main Vault A',
        status: 'ACTIVE',
      },
    })

    counterA = await prisma.warehouse.create({
      data: {
        companyId: company.id,
        branchId: branchA.id,
        name: 'Showroom Counter A',
        status: 'ACTIVE',
      },
    })

    vaultB = await prisma.warehouse.create({
      data: {
        companyId: company.id,
        branchId: branchB.id,
        name: 'Main Vault B',
        status: 'ACTIVE',
      },
    })

    user = await prisma.user.create({
      data: {
        email: `manager-${timestamp}@jewelos.test`,
        password: 'dummyhash',
        name: 'Inventory Manager',
        role: 'STORE_MANAGER',
      },
    })

    // Create a finished Ready-Made Jewellery piece in Vault A
    const ringProduct = await prisma.product.create({
      data: {
        companyId: company.id,
        sku: `GRING-${timestamp}`,
        name: '22K Gold Diamond Cut Ring',
        productType: 'JEWELLERY',
        metalType: 'GOLD',
        purity: '22K',
        grossWeight: 12.5,
        netWeight: 11.2,
        fineWeight: 10.2592,
        costPrice: 58000,
        sellingPrice: 71000,
        status: 'ACTIVE',
      },
    })

    goldRingItem = await prisma.inventoryItem.create({
      data: {
        companyId: company.id,
        branchId: branchA.id,
        warehouseId: vaultA.id,
        productId: ringProduct.id,
        sku: `GRING-${timestamp}-JWL-00101`,
        barcode: `JWL-${timestamp.toString().slice(-6)}`,
        itemCode: `JWL-RING-${timestamp}`,
        name: '22K Gold Diamond Cut Ring',
        itemType: 'JEWELLERY',
        purity: '22K',
        grossWeight: 12.5,
        netWeight: 11.2,
        fineWeight: 10.2592,
        stoneWeight: 1.3,
        quantity: 1,
        unit: 'PIECE',
        costPrice: 58000,
        sellingPrice: 71000,
        status: 'IN_STOCK',
      },
    })

    await prisma.tag.create({
      data: {
        companyId: company.id,
        branchId: branchA.id,
        branch: branchA.name,
        inventoryItemId: goldRingItem.id,
        tagNumber: `TAG-${timestamp}`,
        grossWeight: goldRingItem.grossWeight,
        netWeight: goldRingItem.netWeight,
        fineWeight: goldRingItem.fineWeight,
        purity: goldRingItem.purity,
        price: 71000,
        category: 'JEWELLERY',
        metal: 'GOLD',
        status: 'IN_STOCK',
      },
    })

    await prisma.stockBalance.create({
      data: {
        companyId: company.id,
        branchId: branchA.id,
        warehouseId: vaultA.id,
        productId: ringProduct.id,
        quantityOnHand: 1,
        quantityAvailable: 1,
        totalGrossWeight: 12.5,
        totalNetWeight: 11.2,
        totalFineWeight: 10.2592,
      },
    })

    // Create 100g Loose Gold Bullion bar in Vault A
    const bullionProduct = await prisma.product.create({
      data: {
        companyId: company.id,
        sku: `GBULL-100G-${timestamp}`,
        name: '999 Fine Gold Minted Bar 100g',
        productType: 'GOLD_BULLION',
        metalType: 'GOLD',
        purity: '24K (999 Fine)',
        grossWeight: 100,
        netWeight: 100,
        fineWeight: 99.9,
        costPrice: 720000,
        sellingPrice: 742000,
        status: 'ACTIVE',
      },
    })

    goldBullionItem = await prisma.inventoryItem.create({
      data: {
        companyId: company.id,
        branchId: branchA.id,
        warehouseId: vaultA.id,
        productId: bullionProduct.id,
        sku: `GBULL-100G-${timestamp}-BUL-0001`,
        barcode: `BUL-${timestamp.toString().slice(-6)}`,
        itemCode: `GBL-AU-${timestamp}`,
        name: '999 Fine Gold Minted Bar 100g',
        itemType: 'GOLD_BULLION',
        purity: '24K (999 Fine)',
        grossWeight: 100.0,
        netWeight: 100.0,
        fineWeight: 99.9,
        stoneWeight: 0,
        quantity: 1,
        unit: 'GRAM',
        costPrice: 720000,
        sellingPrice: 742000,
        status: 'IN_STOCK',
      },
    })

    await prisma.stockBalance.create({
      data: {
        companyId: company.id,
        branchId: branchA.id,
        warehouseId: vaultA.id,
        productId: bullionProduct.id,
        quantityOnHand: 1,
        quantityAvailable: 1,
        totalGrossWeight: 100.0,
        totalNetWeight: 100.0,
        totalFineWeight: 99.9,
      },
    })

    assert.ok(goldRingItem.id)
    assert.ok(goldBullionItem.id)
  })

  test('1. Ready-Made Discrete Transfer: Direct dispatch & receipt preserves barcode, SKU, ID, and tag', async () => {
    // Transfer gold ring from Vault A to Counter A (intra-branch direct dispatch)
    const transfer = await inventoryRepository.createTransfer(
      {
        companyId: company.id,
        transferType: 'INTRA_BRANCH',
        directDispatch: true,
        sourceBranchId: branchA.id,
        sourceWarehouseId: vaultA.id,
        destBranchId: branchA.id,
        destWarehouseId: counterA.id,
        reason: 'Display in showroom counter',
        items: [
          {
            inventoryItemId: goldRingItem.id,
            quantity: 1,
            grossWeight: 12.5,
            netWeight: 11.2,
            fineWeight: 10.2592,
          },
        ],
      },
      user.id
    )

    assert.equal(transfer.status, 'TRANSFERRED')
    assert.equal(transfer.items.length, 1)

    // Check item status in DB is TRANSFERRED
    const dispatchedItem = await prisma.inventoryItem.findUnique({ where: { id: goldRingItem.id } })
    assert.equal(dispatchedItem?.status, 'TRANSFERRED')

    // Check tag status is IN_TRANSIT
    const tagTransit = await prisma.tag.findFirst({ where: { inventoryItemId: goldRingItem.id } })
    assert.equal(tagTransit?.status, 'IN_TRANSIT')

    // Confirm receipt at counter A
    const receivedTransfer = await inventoryRepository.receiveTransfer(transfer.id, user.id, {}, 'All checked and verified')
    assert.equal(receivedTransfer.status, 'RECEIVED')

    // Verify physical item: ID, barcode, SKU, weights are 100% UNCHANGED, only warehouse updated
    const receivedItem = await prisma.inventoryItem.findUnique({ where: { id: goldRingItem.id } })
    assert.equal(receivedItem?.warehouseId, counterA.id)
    assert.equal(receivedItem?.status, 'IN_STOCK')
    assert.equal(receivedItem?.barcode, goldRingItem.barcode, 'Barcode must NEVER change during transfer')
    assert.equal(receivedItem?.sku, goldRingItem.sku, 'SKU must NEVER change during transfer')
    assert.equal(Number(receivedItem?.grossWeight), 12.5)

    // Tag updated to IN_STOCK
    const tagStock = await prisma.tag.findFirst({ where: { inventoryItemId: goldRingItem.id } })
    assert.equal(tagStock?.status, 'IN_STOCK')

    // Verify immutable ledger movements: exactly 1 TRANSFER_OUT and 1 TRANSFER_IN
    const ledgers = await prisma.inventoryLedger.findMany({
      where: { referenceId: transfer.transferNumber },
      orderBy: { createdAt: 'asc' },
    })
    assert.equal(ledgers.length, 2)
    assert.equal(ledgers[0]!.movementType, 'TRANSFER_OUT')
    assert.equal(ledgers[0]!.sourceWarehouseId, vaultA.id)
    assert.equal(ledgers[1]!.movementType, 'TRANSFER_IN')
    assert.equal(ledgers[1]!.destWarehouseId, counterA.id)
  })

  test('2. Loose Gold Bullion Partial Transfer: 40g transferred out of 100g preserves company-wide stock', async () => {
    // Transfer 40g of the 100g bar to Showroom Counter A
    const transfer = await inventoryRepository.createTransfer(
      {
        companyId: company.id,
        transferType: 'INTRA_BRANCH',
        directDispatch: true,
        sourceBranchId: branchA.id,
        sourceWarehouseId: vaultA.id,
        destBranchId: branchA.id,
        destWarehouseId: counterA.id,
        reason: 'Partial bullion issue for counter display/sale',
        items: [
          {
            inventoryItemId: goldBullionItem.id,
            quantity: 1,
            grossWeight: 40.0,
            netWeight: 40.0,
            fineWeight: 39.96, // 40 * 0.999
          },
        ],
      },
      user.id
    )

    assert.equal(transfer.status, 'TRANSFERRED')

    // 1. Source item MUST retain 60g and remain IN_STOCK
    const sourceItemAfterDispatch = await prisma.inventoryItem.findUnique({ where: { id: goldBullionItem.id } })
    assert.equal(sourceItemAfterDispatch?.status, 'IN_STOCK')
    assert.equal(Number(sourceItemAfterDispatch?.grossWeight), 60.0, 'Source must retain exactly 60.0g')
    assert.equal(Number(sourceItemAfterDispatch?.netWeight), 60.0)
    assert.equal(Number(sourceItemAfterDispatch?.fineWeight), 59.94)
    // 720000 * 0.6 = 432000
    assert.equal(Number(sourceItemAfterDispatch?.costPrice), 432000, 'Source cost price must be proportionally reduced')

    // 2. Source balance is decremented by 40g
    const sourceBalance = await prisma.stockBalance.findFirst({
      where: { companyId: company.id, warehouseId: vaultA.id, productId: goldBullionItem.productId },
    })
    assert.equal(Number(sourceBalance?.totalGrossWeight), 60.0)

    // 3. Confirm receipt at Counter A
    const received = await inventoryRepository.receiveTransfer(transfer.id, user.id, {}, '40g gold grain verified')
    assert.equal(received.status, 'RECEIVED')

    // 4. Counter A receives a new distinct inventory item with exactly 40g
    const destItems = await prisma.inventoryItem.findMany({
      where: { companyId: company.id, warehouseId: counterA.id, productId: goldBullionItem.productId },
    })
    assert.equal(destItems.length, 1)
    const destItem = destItems[0]!
    assert.equal(Number(destItem.grossWeight), 40.0, 'Destination must receive exactly 40.0g')
    assert.equal(Number(destItem.fineWeight), 39.96)
    assert.equal(Number(destItem.costPrice), 288000, 'Destination cost price must be 720000 * 0.4 = 288000')
    assert.equal(destItem.status, 'IN_STOCK')
    assert.ok(destItem.barcode?.startsWith('BUL-'))

    // 5. Total company inventory for this bullion product: 60g at source + 40g at dest = 100g total!
    const allCompanyBullionItems = await prisma.inventoryItem.findMany({
      where: { companyId: company.id, productId: goldBullionItem.productId },
    })
    const totalCompanyGross = allCompanyBullionItems.reduce((acc, i) => acc + Number(i.grossWeight), 0)
    assert.equal(totalCompanyGross, 100.0, 'Company-wide gross weight must remain exactly 100.0g')

    // 6. Destination stock balance reflects 40g
    const destBalance = await prisma.stockBalance.findFirst({
      where: { companyId: company.id, warehouseId: counterA.id, productId: goldBullionItem.productId },
    })
    assert.equal(Number(destBalance?.totalGrossWeight), 40.0)
  })

  test('3. Validation: Rejects transfer when requested weight exceeds available stock', async () => {
    // Current source has 60g remaining. Try transferring 80g
    await assert.rejects(
      async () => {
        await inventoryRepository.createTransfer(
          {
            companyId: company.id,
            transferType: 'INTRA_BRANCH',
            directDispatch: true,
            sourceBranchId: branchA.id,
            sourceWarehouseId: vaultA.id,
            destBranchId: branchA.id,
            destWarehouseId: counterA.id,
            reason: 'Excess weight test',
            items: [
              {
                inventoryItemId: goldBullionItem.id,
                quantity: 1,
                grossWeight: 80.0, // Exceeds available 60g!
                netWeight: 80.0,
              },
            ],
          },
          user.id
        )
      },
      {
        message: /INSUFFICIENT_STOCK/,
      }
    )
  })

  test('4. Validation: Rejects identical source and destination without locations', async () => {
    await assert.rejects(
      async () => {
        await inventoryRepository.createTransfer(
          {
            companyId: company.id,
            transferType: 'INTRA_BRANCH',
            sourceBranchId: branchA.id,
            sourceWarehouseId: vaultA.id,
            destBranchId: branchA.id,
            destWarehouseId: vaultA.id, // Same!
            reason: 'Self transfer test',
            items: [
              {
                inventoryItemId: goldBullionItem.id,
                quantity: 1,
              },
            ],
          },
          user.id
        )
      },
      {
        message: /INVALID_TRANSFER_DESTINATION/,
      }
    )
  })
})
