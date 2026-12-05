import test from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma'
import { inventoryRepository } from './inventory.repository'

test('Quick Generic Item Form (Loose Bullion & Workshop Raw Materials) E2E', async (t) => {
  const timestamp = Date.now()

  // ─── FIXTURE SETUP ──────────────────────────────────────────────────────────
  const company = await prisma.company.create({
    data: {
      name: `Bullion & Materials Enterprise ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  const otherCompany = await prisma.company.create({
    data: {
      name: `Other Company ${timestamp}`,
      status: 'ACTIVE',
    },
  })

  const branch = await prisma.branch.create({
    data: {
      name: `Main Refinery Vault ${timestamp}`,
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  const warehouse = await prisma.warehouse.create({
    data: {
      name: `Central Bullion Vault ${timestamp}`,
      companyId: company.id,
      branchId: branch.id,
      status: 'ACTIVE',
    },
  })

  const supplier = await prisma.supplier.create({
    data: {
      name: `MMTC PAMP Gold Bullion Refiners ${timestamp}`,
      phone: '+91 99999 00000',
      companyId: company.id,
      status: 'ACTIVE',
    },
  })

  let goldBullionItem1: any = null
  let goldMasterProduct: any = null
  let silverBullionItem: any = null
  let platinumBullionItem: any = null
  let workshopRawItem: any = null
  let consumableItem: any = null

  // ─── TEST 1: Loose Gold Bullion Inward ──────────────────────────────────────
  await t.test('1. Loose Gold Bullion Inward with Sequential BUL Barcode & Fine Weight', async () => {
    const result = await inventoryRepository.createGenericMaterial(
      {
        materialCategory: 'GOLD_BULLION',
        name: `999 Fine Gold Minted Bar 100g ${timestamp}`,
        sku: `GBULL-100G-${timestamp}`,
        metalType: 'GOLD',
        purity: '24K (999 Fine)',
        materialForm: 'CAST_BAR',
        grossWeight: 100.0,
        weightUnit: 'GRAM',
        assayCertificate: `ASSAY-AU-${timestamp}`,
        assayerName: 'NABL Certified Gold Assay Lab',
        supplierId: supplier.id,
        supplierName: supplier.name,
        purchaseInvoiceNo: `INV-GOLD-${timestamp}`,
        purchaseDate: new Date().toISOString().split('T')[0],
        purchaseType: 'SUPPLIER_PURCHASE',
        purchaseRate: 7200,
        subtotal: 720000,
        taxRate: 3,
        taxAmount: 21600,
        otherCharges: 500,
        totalCost: 742100,
        warehouseId: warehouse.id,
        locationId: 'Vault A - Shelf 1',
        batchLot: `LOT-AU-${timestamp}`,
      },
      company.id,
      branch.id
    )

    goldBullionItem1 = result.item
    goldMasterProduct = result.material

    // 1.1 Assert Barcode format: BUL-XXXXXX
    assert.ok(result.barcode.startsWith('BUL-'), `Expected barcode to start with BUL-, got ${result.barcode}`)
    assert.equal(result.item.barcode, result.barcode)

    // 1.2 Assert Piece SKU format: {baseSku}-{barcode}
    assert.equal(result.item.sku, `${goldMasterProduct.sku}-${result.barcode}`)

    // 1.3 Assert Weights & Purity
    assert.equal(Number(result.item.grossWeight), 100.0)
    // 100 * 0.999 = 99.900g fine weight
    assert.equal(Number(result.item.fineWeight), 99.9)

    // 1.4 Assert Product Master linkage
    assert.equal(result.item.productId, goldMasterProduct.id)
    assert.equal(goldMasterProduct.productType, 'GOLD_BULLION')
    assert.equal(goldMasterProduct.metalType, 'GOLD')

    // 1.5 Assert Inventory Ledger movement
    assert.ok(result.ledger)
    assert.equal(result.ledger.movementType, 'RECEIPT')
    assert.ok(result.ledger.movementNumber.startsWith('MOV-'))
    assert.equal(Number(result.ledger.grossWeight), 100.0)

    // 1.6 Assert Canonical Stock Balance
    assert.ok(result.balance)
    assert.equal(Number(result.balance.totalGrossWeight), 100.0)
    assert.equal(Number(result.balance.currentQuantity), 1)

    // 1.7 Assert Metal Receipt & Metal Ledger Reference synchronization
    assert.ok(result.metalReceipt, 'Expected metal receipt to be created for gold bullion')
    assert.equal(result.metalReceipt.metal, 'GOLD')
    assert.equal(Number(result.metalReceipt.weight), 100.0)
    assert.equal(Number(result.metalReceipt.pureWeight), 99.9)
    assert.equal(result.metalReceipt.status, 'RECEIVED')

    assert.ok(result.metalLedgerReference, 'Expected metal ledger reference to be linked')
    assert.equal(result.metalLedgerReference.inventoryLedgerId, result.ledger.id)
  })

  // ─── TEST 2: Loose Silver Bullion Inward ────────────────────────────────────
  await t.test('2. Loose Silver Bullion Inward with Kg to Gram Normalization', async () => {
    const result = await inventoryRepository.createGenericMaterial(
      {
        materialCategory: 'SILVER_BULLION',
        name: `999 Fine Silver Bar 1kg ${timestamp}`,
        sku: `SBULL-1KG-${timestamp}`,
        metalType: 'SILVER',
        purity: '999 Fine Bullion',
        materialForm: 'INGOT',
        grossWeight: 1000.0, // 1 kg normalized to 1000g
        weightUnit: 'GRAM',
        supplierId: supplier.id,
        purchaseInvoiceNo: `INV-SILV-${timestamp}`,
        purchaseRate: 92,
        subtotal: 92000,
        taxRate: 3,
        taxAmount: 2760,
        totalCost: 94760,
        warehouseId: warehouse.id,
      },
      company.id,
      branch.id
    )

    silverBullionItem = result.item

    // Sequential BUL-XXXXXX barcode
    assert.ok(result.barcode.startsWith('BUL-'))
    assert.equal(Number(result.item.grossWeight), 1000.0)
    assert.equal(Number(result.item.fineWeight), 999.0)
    assert.equal(result.material.productType, 'SILVER_BULLION')

    // Metal receipt created for SILVER
    assert.ok(result.metalReceipt)
    assert.equal(result.metalReceipt.metal, 'SILVER')
    assert.equal(Number(result.metalReceipt.pureWeight), 999.0)
  })

  // ─── TEST 3: Loose Platinum Bullion Inward ──────────────────────────────────
  await t.test('3. Loose Platinum Bullion Inward (950 Platinum factor 0.95)', async () => {
    const result = await inventoryRepository.createGenericMaterial(
      {
        materialCategory: 'PLATINUM_BULLION',
        name: `950 Platinum Sponge / Ingot 50g ${timestamp}`,
        sku: `PBULL-50G-${timestamp}`,
        metalType: 'PLATINUM',
        purity: '950 Platinum',
        materialForm: 'CAST_BAR',
        grossWeight: 50.0,
        weightUnit: 'GRAM',
        warehouseId: warehouse.id,
      },
      company.id,
      branch.id
    )

    platinumBullionItem = result.item

    assert.ok(result.barcode.startsWith('BUL-'))
    assert.equal(Number(result.item.grossWeight), 50.0)
    // 50 * 0.95 = 47.5g fine weight
    assert.equal(Number(result.item.fineWeight), 47.5)
    assert.equal(result.material.productType, 'PLATINUM_BULLION')

    // Metal receipt created for PLATINUM
    assert.ok(result.metalReceipt)
    assert.equal(result.metalReceipt.metal, 'PLATINUM')
    assert.equal(Number(result.metalReceipt.pureWeight), 47.5)
  })

  // ─── TEST 4: Workshop Raw Materials Inward (Non-Metal Units) ────────────────
  await t.test('4. Workshop Raw Materials Inward (Meters, Solder Wire, RAW Barcode)', async () => {
    const result = await inventoryRepository.createGenericMaterial(
      {
        materialCategory: 'RAW_MATERIAL',
        name: `Medium Silver Solder Wire 0.8mm ${timestamp}`,
        sku: `SOLDER-WIRE-${timestamp}`,
        materialType: 'Solder Wire (Gold/Silver/Plat)',
        grade: 'Medium 65% Silver',
        quantity: 500,
        unit: 'METRE',
        reorderLevel: 50,
        purchaseRate: 45,
        subtotal: 22500,
        taxRate: 18,
        taxAmount: 4050,
        totalCost: 26550,
        warehouseId: warehouse.id,
        locationId: 'Workshop Rack 3',
      },
      company.id,
      branch.id
    )

    workshopRawItem = result.item

    // 4.1 Raw material sequential barcode starts with RAW-
    assert.ok(result.barcode.startsWith('RAW-'), `Expected RAW- barcode prefix, got ${result.barcode}`)
    assert.equal(result.item.quantity, 500)
    assert.equal(result.material.productType, 'RAW_MATERIAL')

    // 4.2 Stock balance updated with quantity 500
    assert.ok(result.balance)
    assert.equal(result.balance.currentQuantity, 500)

    // 4.3 Raw workshop materials do NOT pollute metal bullion receipts
    assert.equal(result.metalReceipt, null, 'Workshop raw materials should not create metal bullion receipts')
  })

  // ─── TEST 5: Workshop Consumables Inward ────────────────────────────────────
  await t.test('5. Workshop Consumables Inward (Pieces, Polishing Rouge, RAW Barcode)', async () => {
    const result = await inventoryRepository.createGenericMaterial(
      {
        materialCategory: 'CONSUMABLE',
        name: `Diamond Polishing Compound Dialux White ${timestamp}`,
        sku: `POLISH-DIALUX-${timestamp}`,
        materialType: 'Polishing Rouge / Dialux',
        grade: 'Fine Finishing 500g bar',
        quantity: 24,
        unit: 'PIECE',
        purchaseRate: 380,
        subtotal: 9120,
        taxRate: 18,
        taxAmount: 1641.6,
        totalCost: 10761.6,
        warehouseId: warehouse.id,
      },
      company.id,
      branch.id
    )

    consumableItem = result.item

    assert.ok(result.barcode.startsWith('RAW-'))
    assert.equal(result.item.quantity, 24)
    assert.equal(result.material.productType, 'CONSUMABLE')
    assert.equal(result.balance.currentQuantity, 24)
  })

  // ─── TEST 6: Material Master Reuse Without Duplicate P2002 Error ───────────
  await t.test('6. Material Master Reuse (Second Inward of same Gold Bullion)', async () => {
    const secondBatchResult = await inventoryRepository.createGenericMaterial(
      {
        materialCategory: 'GOLD_BULLION',
        name: goldMasterProduct.name,
        sku: goldMasterProduct.sku,
        productId: goldMasterProduct.id, // Explicitly linking existing master
        grossWeight: 50.0,
        purity: '24K (999 Fine)',
        purchaseInvoiceNo: `INV-GOLD-BATCH2-${timestamp}`,
        purchaseRate: 7250,
        totalCost: 373375,
        warehouseId: warehouse.id,
      },
      company.id,
      branch.id
    )

    // 6.1 Must reuse the same Material Master Product ID without throwing P2002
    assert.equal(secondBatchResult.material.id, goldMasterProduct.id)

    // 6.2 Must get its own unique sequential barcode
    assert.notEqual(secondBatchResult.barcode, goldBullionItem1.barcode)
    assert.equal(secondBatchResult.item.sku, `${goldMasterProduct.sku}-${secondBatchResult.barcode}`)

    // 6.3 Warehouse Stock Balance must increment: 100g (batch 1) + 50g (batch 2) = 150g
    assert.equal(Number(secondBatchResult.balance.totalGrossWeight), 150.0)
    assert.equal(Number(secondBatchResult.balance.currentQuantity), 2)
  })

  // ─── TEST 7: Multi-Item Single Invoice Support ──────────────────────────────
  await t.test('7. Multi-Item Single Invoice Support', async () => {
    const invoiceNo = `MULTI-INV-${timestamp}`

    // Item A on invoice
    const itemA = await inventoryRepository.createGenericMaterial(
      {
        materialCategory: 'GOLD_BULLION',
        name: `Gold Granules 24K ${timestamp}`,
        sku: `G-GRAIN-${timestamp}`,
        grossWeight: 25.0,
        purity: '24K (999 Fine)',
        purchaseInvoiceNo: invoiceNo,
        warehouseId: warehouse.id,
      },
      company.id,
      branch.id
    )

    // Item B on same invoice with different material
    const itemB = await inventoryRepository.createGenericMaterial(
      {
        materialCategory: 'SILVER_BULLION',
        name: `Silver Granules 999 ${timestamp}`,
        sku: `S-GRAIN-${timestamp}`,
        grossWeight: 500.0,
        purity: '999 Fine Bullion',
        purchaseInvoiceNo: invoiceNo,
        warehouseId: warehouse.id,
      },
      company.id,
      branch.id
    )

    assert.equal(itemA.item.purchaseInvoiceNo, invoiceNo)
    assert.equal(itemB.item.purchaseInvoiceNo, invoiceNo)
    assert.notEqual(itemA.item.id, itemB.item.id)
  })

  // ─── TEST 8: Double-Submit & Idempotency Key Protection ─────────────────────
  await t.test('8. Double-Submit & Idempotency Key Protection', async () => {
    const idempotencyKey = `IDEMP-${timestamp}`

    const firstSubmit = await inventoryRepository.createGenericMaterial(
      {
        materialCategory: 'GOLD_BULLION',
        name: `Idempotent Gold Mint Bar ${timestamp}`,
        sku: `G-IDEMP-${timestamp}`,
        grossWeight: 10.0,
        idempotencyKey,
        warehouseId: warehouse.id,
      },
      company.id,
      branch.id
    )

    // Second submit with the identical idempotency key must reject with ConflictError
    await assert.rejects(
      async () => {
        await inventoryRepository.createGenericMaterial(
          {
            materialCategory: 'GOLD_BULLION',
            name: `Idempotent Gold Mint Bar ${timestamp}`,
            sku: `G-IDEMP-${timestamp}`,
            grossWeight: 10.0,
            idempotencyKey,
            warehouseId: warehouse.id,
          },
          company.id,
          branch.id
        )
      },
      (err: any) => {
        assert.equal(err.name, 'ConflictError')
        assert.match(err.message, new RegExp(idempotencyKey))
        return true
      }
    )
  })

  // ─── TEST 9: List & Filter Generic Materials ────────────────────────────────
  await t.test('9. List & Filter Generic Materials by Category & Metal', async () => {
    const goldBullionList = await inventoryRepository.findGenericMaterials(
      { companyId: company.id },
      { materialCategory: 'GOLD_BULLION' }
    )

    assert.ok(goldBullionList.length >= 2)
    assert.ok(goldBullionList.every((item: any) => item.product?.productType === 'GOLD_BULLION'))

    const rawMaterialsList = await inventoryRepository.findGenericMaterials(
      { companyId: company.id },
      { materialCategory: 'RAW_MATERIAL' }
    )

    assert.ok(rawMaterialsList.length >= 1)
    assert.ok(rawMaterialsList.every((item: any) => item.product?.productType === 'RAW_MATERIAL'))
  })

  // ─── TEST 10: Multi-Tenant Company Isolation ────────────────────────────────
  await t.test('10. Multi-Tenant Company Isolation', async () => {
    const otherCompanyList = await inventoryRepository.findGenericMaterials(
      { companyId: otherCompany.id },
      {}
    )

    // Other company should see 0 items
    assert.equal(otherCompanyList.length, 0)
  })

  // ─── TEARDOWN ─────────────────────────────────────────────────────────────
  await prisma.metalLedgerReference.deleteMany({
    where: {
      inventoryLedger: { companyId: company.id },
    },
  })
  await prisma.metalReceipt.deleteMany({
    where: { companyId: company.id },
  })
  await prisma.inventoryLedger.deleteMany({
    where: { companyId: company.id },
  })
  await prisma.stockBalance.deleteMany({
    where: { companyId: company.id },
  })
  await prisma.inventoryItem.deleteMany({
    where: { companyId: company.id },
  })
  await prisma.product.deleteMany({
    where: { companyId: company.id },
  })
  await prisma.productCategory.deleteMany({
    where: { companyId: { in: [company.id, otherCompany.id] } },
  })
  await prisma.warehouse.deleteMany({
    where: { companyId: company.id },
  })
  await prisma.supplier.deleteMany({
    where: { companyId: company.id },
  })
  await prisma.branch.deleteMany({
    where: { companyId: company.id },
  })
  await (prisma as any).tagCounter?.deleteMany({
    where: { companyId: company.id },
  })
  await prisma.company.deleteMany({
    where: { id: { in: [company.id, otherCompany.id] } },
  })
})
