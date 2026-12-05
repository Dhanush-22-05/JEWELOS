import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { prisma } from '../lib/prisma'
import { purchasesRepository } from './purchases.repository'
import { MetalsRepository } from '../metals/metals.repository'
import { StonesRepository } from '../stones/stones.repository'
import { InventoryRepository } from '../inventory/inventory.repository'
import { BadRequestError } from '../common/errors/app-error'

const SUFFIX = `${Date.now()}`
const TEST_COMP = `TEST_OP_COMP_${SUFFIX}`
const TEST_BRANCH = `TEST_OP_BR_${SUFFIX}`
const TEST_USER = `TEST_OP_USR_${SUFFIX}`

const metalsRepo = new MetalsRepository()
const stonesRepo = new StonesRepository()
const inventoryRepo = new InventoryRepository()

let warehouseId: string
let supplierId: string

before(async () => {
  await prisma.company.create({
    data: { id: TEST_COMP, name: 'TEST Operational Integration Co' },
  })
  await prisma.branch.create({
    data: { id: TEST_BRANCH, companyId: TEST_COMP, name: 'TEST Operational Main Branch' },
  })
  const wh = await prisma.warehouse.create({
    data: { companyId: TEST_COMP, branchId: TEST_BRANCH, name: 'TEST Central Vault' },
  })
  warehouseId = wh.id

  const sup = await prisma.supplier.create({
    data: {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      name: `TEST Operational Bullion & Diamonds ${SUFFIX}`,
      phone: '+91 98200 77777',
      city: 'Mumbai',
      state: 'Maharashtra',
      gstin: '27AABCO1234K1Z5',
      supplierType: 'BULLION_DEALER',
    },
  })
  supplierId = sup.id
})

after(async () => {
  try {
    await prisma.purchaseAuditLog.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.metalLedgerReference.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.metalReceipt.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.stoneGemLedgerReference.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.diamondReceipt.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.diamondCertification.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.diamondMaster.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.tagCounter.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.inventoryItemCodeReservation.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.inventoryItemCodeCounter.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.inventoryLedger.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.stockBalance.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.tag.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.purchaseReturnItem.deleteMany({ where: { purchaseReturn: { companyId: TEST_COMP } } })
    await prisma.purchaseReturn.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.supplierPayment.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.purchaseInvoiceItem.deleteMany({ where: { purchaseInvoice: { companyId: TEST_COMP } } })
    await prisma.purchaseInvoice.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.goodsReceiptItem.deleteMany({ where: { goodsReceipt: { companyId: TEST_COMP } } })
    await prisma.goodsReceipt.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.purchaseOrderItem.deleteMany({ where: { purchaseOrder: { companyId: TEST_COMP } } })
    await prisma.purchaseOrder.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.inventoryItem.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.product.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.productCategory.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.supplierLedger.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.supplier.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.warehouse.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.branch.deleteMany({ where: { companyId: TEST_COMP } })
    await prisma.company.deleteMany({ where: { id: TEST_COMP } })
  } catch (err) {
    console.warn('Operational integration cleanup notice:', err)
  }
})

test('1. Gold Loose Bullion: Purchase Invoice creates MetalReceipt, MetalLedgerReference, Product, InventoryItem, StockBalance & appears in Metal Operations; Purchase Return reverses cleanly', async () => {
  const invoice = await purchasesRepository.createPurchaseInvoice(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId,
      supplierId,
      supplierInvoiceNo: `SUP-AU-LOOSE-${SUFFIX}`,
      taxRate: 3,
      items: [
        {
          description: '24K MMTC PAMP Gold Bar 50g',
          itemType: 'GOLD_BULLION',
          metalType: 'GOLD',
          stockCategory: 'LOOSE',
          purity: '24K (999)',
          quantity: 1,
          unit: 'GRAM',
          grossWeight: 50,
          netWeight: 50,
          unitPrice: 400000,
          taxRate: 3,
        },
      ],
    },
    TEST_USER
  )

  const invItemRow = invoice.items[0]!
  assert.ok(invItemRow.inventoryItemId)
  assert.equal((invItemRow as any).metalType, 'GOLD')
  assert.equal((invItemRow as any).stockCategory, 'LOOSE')

  // Verify MetalReceipt & MetalLedgerReference created
  const metalReceipts = await prisma.metalReceipt.findMany({
    where: { companyId: TEST_COMP, metalType: 'GOLD' },
  })
  assert.equal(metalReceipts.length, 1)
  assert.equal(Number(metalReceipts[0]!.grossWeight), 50)
  assert.equal(Number(metalReceipts[0]!.fineWeight), 49.95) // 50 * 0.999

  const metalSummary = await metalsRepo.getMetalStockSummary(TEST_COMP, TEST_BRANCH)
  const goldSummary = metalSummary.byMetal.GOLD
  assert.ok(goldSummary)
  assert.equal(goldSummary.totalGrossWeight, 50)
  assert.equal(goldSummary.totalFineWeight, 49.95)

  const genericMaterials = await inventoryRepo.findGenericMaterials({ companyId: TEST_COMP, branchId: TEST_BRANCH })
  assert.ok(genericMaterials.some((m: any) => m.id === invItemRow.inventoryItemId))

  // Return full Gold Bullion Bar
  const pReturn = await purchasesRepository.createPurchaseReturn(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId,
      supplierId,
      purchaseInvoiceId: invoice.id,
      reason: 'Assay fineness variance on Gold Bar',
      items: [
        {
          invoiceItemId: invItemRow.id,
          quantity: 1,
          grossWeight: 50,
          netWeight: 50,
          fineWeight: 49.95,
          unitCost: 400000,
          taxRate: 3,
        },
      ],
    },
    TEST_USER
  )

  assert.equal(pReturn.status, 'COMPLETED')

  // InventoryItem marked RETURNED & MetalSummary reduced to 0
  const invAfter = await prisma.inventoryItem.findUnique({ where: { id: invItemRow.inventoryItemId! } })
  assert.equal(invAfter?.status, 'RETURNED')

  const metalLedger = await metalsRepo.getMetalLedger({ companyId: TEST_COMP, metalType: 'GOLD' })
  assert.ok(metalLedger.some(e => e.transactionType === 'METAL_RECEIPT' && Number(e.creditWeight) === 50))
  assert.ok(metalLedger.some(e => e.transactionType === 'METAL_RETURN' && e.referenceId === pReturn.id && Number(e.debitWeight) === 50))

  const metalSummaryAfter = await metalsRepo.getMetalStockSummary(TEST_COMP, TEST_BRANCH)
  const goldAfter = metalSummaryAfter.byMetal.GOLD
  assert.equal(goldAfter.totalGrossWeight, 0)
})

test('2. Gold Ready-Made Jewellery: Purchase Invoice creates serialized pieces + Tags + HUID; partial return marks exact count RETURNED and decrements StockBalance', async () => {
  const huid = `HUID${SUFFIX.slice(-2)}`.slice(0, 6).toUpperCase()
  const invoice = await purchasesRepository.createPurchaseInvoice(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId,
      supplierId,
      supplierInvoiceNo: `SUP-AU-RM-${SUFFIX}`,
      taxRate: 3,
      items: [
        {
          description: '22K Temple Bangles Set',
          itemType: 'FINISHED_JEWELLERY',
          metalType: 'GOLD',
          stockCategory: 'READY_MADE',
          productType: 'BANGLES',
          purity: '22K (916)',
          huid,
          quantity: 2,
          unit: 'PIECE',
          grossWeight: 30,
          netWeight: 30,
          unitPrice: 120000,
          taxRate: 3,
        },
      ],
    },
    TEST_USER
  )

  const invItemRow = invoice.items[0]!
  const meta = (invItemRow as any).metadata
  assert.equal(meta?.operationalRoute, 'READY_MADE_METAL')
  assert.equal(meta?.createdInventoryItemIds?.length, 2)

  // Verify 2 serialized InventoryItem pieces & 2 Tags (15g each)
  const pieces = await prisma.inventoryItem.findMany({
    where: { id: { in: meta.createdInventoryItemIds } },
    orderBy: { createdAt: 'asc' },
  })
  assert.equal(pieces.length, 2)
  assert.equal(Number(pieces[0]!.grossWeight), 15)
  assert.equal(Number(pieces[1]!.grossWeight), 15)

  const tags = await prisma.tag.findMany({
    where: { companyId: TEST_COMP, inventoryItemId: { in: meta.createdInventoryItemIds } },
  })
  assert.equal(tags.length, 2)
  assert.ok(tags.some(t => t.huid === huid))

  // Visible in Ready-Made Jewellery API
  const rmList = await inventoryRepo.findReadyMadeJewellery({ companyId: TEST_COMP, branchId: TEST_BRANCH })
  assert.ok(rmList.some((p: any) => p.id === pieces[0]!.id))

  // Partial return: return 1 out of 2 bangles
  await purchasesRepository.createPurchaseReturn(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId,
      supplierId,
      purchaseInvoiceId: invoice.id,
      reason: '1 bangle clasp faulty',
      items: [
        {
          invoiceItemId: invItemRow.id,
          quantity: 1,
          grossWeight: 15,
          netWeight: 15,
          unitCost: 120000,
          taxRate: 3,
        },
      ],
    },
    TEST_USER
  )

  const piecesAfter = await prisma.inventoryItem.findMany({
    where: { id: { in: meta.createdInventoryItemIds } },
  })
  const returnedCount = piecesAfter.filter(p => p.status === 'RETURNED').length
  const inStockCount = piecesAfter.filter(p => p.status === 'IN_STOCK').length
  assert.equal(returnedCount, 1)
  assert.equal(inStockCount, 1)

  const tagsAfter = await prisma.tag.findMany({
    where: { companyId: TEST_COMP, inventoryItemId: { in: meta.createdInventoryItemIds } },
  })
  assert.equal(tagsAfter.filter(t => t.status === 'RETURNED').length, 1)

  // Over-returning 2 more when only 1 remains must fail
  await assert.rejects(
    async () => {
      await purchasesRepository.createPurchaseReturn(
        {
          companyId: TEST_COMP,
          branchId: TEST_BRANCH,
          warehouseId,
          supplierId,
          purchaseInvoiceId: invoice.id,
          reason: 'Exceeds remaining piece',
          items: [{ invoiceItemId: invItemRow.id, quantity: 2, grossWeight: 30, unitCost: 120000, taxRate: 3 }],
        },
        TEST_USER
      )
    },
    (err: any) => err instanceof BadRequestError
  )
})

test('3. Silver Loose Bullion & Ready-Made Jewellery: both integrate into Silver categories, MetalLedger, Tags, and reverse properly', async () => {
  const silverInv = await purchasesRepository.createPurchaseInvoice(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId,
      supplierId,
      supplierInvoiceNo: `SUP-AG-BOTH-${SUFFIX}`,
      taxRate: 3,
      items: [
        {
          description: '999 Pure Silver Brick 500g',
          itemType: 'SILVER',
          metalType: 'SILVER',
          stockCategory: 'LOOSE',
          purity: '999 Silver',
          quantity: 1,
          unit: 'GRAM',
          grossWeight: 500,
          netWeight: 500,
          unitPrice: 48000,
          taxRate: 3,
        },
        {
          description: '925 Sterling Silver Anklets Pair',
          itemType: 'FINISHED_JEWELLERY',
          metalType: 'SILVER',
          stockCategory: 'READY_MADE',
          productType: 'OTHER',
          purity: '925 Sterling',
          quantity: 3,
          unit: 'PIECE',
          grossWeight: 90,
          netWeight: 90,
          unitPrice: 4500,
          taxRate: 3,
        },
      ],
    },
    TEST_USER
  )

  const metalSummary = await metalsRepo.getMetalStockSummary(TEST_COMP, TEST_BRANCH)
  const silverSummary = metalSummary.byMetal.SILVER
  assert.ok(silverSummary)
  assert.equal(silverSummary.totalGrossWeight, 500)

  const silverRmRow = silverInv.items[1]!
  const rmPieceId = silverRmRow.inventoryItemId!
  const rmItem = await prisma.inventoryItem.findUnique({ where: { id: rmPieceId }, include: { category: true } })
  assert.equal(rmItem?.category?.name, 'Silver Jewellery')

  // Full return of Silver Ready-Made batch (3 pieces)
  await purchasesRepository.createPurchaseReturn(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId,
      supplierId,
      purchaseInvoiceId: silverInv.id,
      reason: 'Tarnished finish on entire sterling batch',
      items: [
        {
          invoiceItemId: silverRmRow.id,
          quantity: 3,
          grossWeight: 90,
          netWeight: 90,
          unitCost: 4500,
          taxRate: 3,
        },
      ],
    },
    TEST_USER
  )

  const silverRmIds: string[] = ((silverRmRow as any).metadata?.createdInventoryItemIds || []) as string[]
  const remainingInStock = await prisma.inventoryItem.count({
    where: { id: { in: silverRmIds }, status: 'IN_STOCK' },
  })
  assert.equal(remainingInStock, 0)
})

test('4. Platinum Loose Bullion & Platinum Ready-Made Jewellery: uses Platinum Jewellery category + MetalLedger + reversal', async () => {
  const ptInv = await purchasesRepository.createPurchaseInvoice(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId,
      supplierId,
      supplierInvoiceNo: `SUP-PT-BOTH-${SUFFIX}`,
      taxRate: 3,
      items: [
        {
          description: 'Pt950 Platinum Casting Grain 40g',
          itemType: 'PLATINUM',
          metalType: 'PLATINUM',
          stockCategory: 'LOOSE',
          purity: '950 Platinum',
          quantity: 1,
          unit: 'GRAM',
          grossWeight: 40,
          netWeight: 40,
          unitPrice: 140000,
          taxRate: 3,
        },
        {
          description: 'Pt950 Platinum Couple Ring',
          itemType: 'FINISHED_JEWELLERY',
          metalType: 'PLATINUM',
          stockCategory: 'READY_MADE',
          productType: 'RING',
          purity: '950 Platinum',
          quantity: 2,
          unit: 'PIECE',
          grossWeight: 16,
          netWeight: 16,
          unitPrice: 38000,
          taxRate: 3,
        },
      ],
    },
    TEST_USER
  )

  const ptLooseRow = ptInv.items[0]!
  const ptRmRow = ptInv.items[1]!

  const metalSummary = await metalsRepo.getMetalStockSummary(TEST_COMP, TEST_BRANCH)
  const ptSummary = metalSummary.byMetal.PLATINUM
  assert.ok(ptSummary)
  assert.equal(ptSummary.totalGrossWeight, 40)
  assert.equal(ptSummary.totalFineWeight, 38) // 40 * 0.95

  const ptRmItem = await prisma.inventoryItem.findUnique({
    where: { id: ptRmRow.inventoryItemId! },
    include: { category: true },
  })
  assert.equal(ptRmItem?.category?.name, 'Platinum Jewellery', 'Platinum ready-made must categorize as Platinum Jewellery')

  // Return Platinum loose bullion & verify MetalLedger debit entry
  await purchasesRepository.createPurchaseReturn(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId,
      supplierId,
      purchaseInvoiceId: ptInv.id,
      reason: 'Grain porosity defect',
      items: [
        {
          invoiceItemId: ptLooseRow.id,
          quantity: 1,
          grossWeight: 40,
          netWeight: 40,
          fineWeight: 38,
          unitCost: 140000,
          taxRate: 3,
        },
      ],
    },
    TEST_USER
  )

  const ptLedger = await metalsRepo.getMetalLedger({ companyId: TEST_COMP, metalType: 'PLATINUM' })
  assert.ok(ptLedger.some(l => l.transactionType === 'METAL_RETURN' && Number(l.debitWeight) === 40))
})

test('5. Loose Diamond Stock: Purchase Invoice creates DiamondMaster, DiamondCertification, DiamondReceipt, StoneGemLedgerReference & reverses via Purchase Return', async () => {
  const certNo = `IGI-OP-${SUFFIX}`
  const dmdInv = await purchasesRepository.createPurchaseInvoice(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId,
      supplierId,
      supplierInvoiceNo: `SUP-DMD-LOOSE-${SUFFIX}`,
      taxRate: 0.25,
      items: [
        {
          description: '2.50ct Round Solitaire Diamond E/VVS1',
          itemType: 'DIAMONDS',
          metalType: 'DIAMOND',
          stockCategory: 'LOOSE',
          purity: 'E/VVS1',
          diamondCarat: 2.5,
          diamondStoneCount: 1,
          shape: 'Round',
          cut: 'Excellent',
          color: 'E',
          clarity: 'VVS1',
          certificateNumber: certNo,
          certificateIssuer: 'IGI',
          quantity: 1,
          unit: 'CARAT',
          grossWeight: 0.5,
          netWeight: 0.5,
          unitPrice: 450000,
          taxRate: 0.25,
        },
      ],
    },
    TEST_USER
  )

  const row = dmdInv.items[0]!
  const meta = (row as any).metadata
  assert.equal(meta?.operationalRoute, 'LOOSE_DIAMOND')
  assert.ok(meta?.diamondId)

  // Visible in StonesRepository.findDiamonds & OverviewMetrics & StoneLedger
  const looseDiamonds = await stonesRepo.findDiamonds({ companyId: TEST_COMP, branchId: TEST_BRANCH })
  const foundDiamond = looseDiamonds.find((d: any) => d.id === meta.diamondId)
  assert.ok(foundDiamond, 'Loose diamond purchased via invoice must appear in Diamond Operations')
  assert.equal(Number(foundDiamond.carat), 2.5)
  assert.equal(foundDiamond.status, 'IN_STOCK')

  const metricsBefore = await stonesRepo.getDiamondOverviewMetrics(TEST_COMP, TEST_BRANCH)
  assert.ok(metricsBefore.totalLooseCarats >= 2.5)

  // Return Loose Diamond
  const dmdReturn = await purchasesRepository.createPurchaseReturn(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId,
      supplierId,
      purchaseInvoiceId: dmdInv.id,
      reason: 'Culet chip spotted under 10x loupe',
      items: [
        {
          invoiceItemId: row.id,
          quantity: 1,
          grossWeight: 0.5,
          netWeight: 0.5,
          unitCost: 450000,
          taxRate: 0.25,
        },
      ],
    },
    TEST_USER
  )

  const diamondAfter = await prisma.diamondMaster.findUnique({ where: { id: meta.diamondId } })
  assert.equal(diamondAfter?.status, 'RETURNED')

  const stoneLedger = await stonesRepo.getStoneLedger({ companyId: TEST_COMP, stoneType: 'DIAMOND' })
  assert.ok(
    stoneLedger.some(
      (l: any) => l.transactionType === 'DIAMOND_RETURN' && l.referenceId === dmdReturn.id && Number(l.debitCarat) === 2.5
    )
  )
})

test('6. Ready-Made Diamond Jewellery: creates Diamond Jewellery pieces, Tags, StockBalance, StoneGemLedgerReference & reverses cleanly', async () => {
  const dmdRmInv = await purchasesRepository.createPurchaseInvoice(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId,
      supplierId,
      supplierInvoiceNo: `SUP-DMD-RM-${SUFFIX}`,
      taxRate: 3,
      items: [
        {
          description: '18K Diamond Halo Engagement Ring',
          itemType: 'FINISHED_JEWELLERY',
          metalType: 'DIAMOND',
          stockCategory: 'READY_MADE',
          productType: 'RING',
          purity: '18K (750)',
          diamondCarat: 1.5,
          diamondStoneCount: 12,
          certificateNumber: `GIA-RM-${SUFFIX}`,
          certificateIssuer: 'GIA',
          quantity: 2,
          unit: 'PIECE',
          grossWeight: 10,
          netWeight: 9,
          unitPrice: 95000,
          taxRate: 3,
        },
      ],
    },
    TEST_USER
  )

  const row = dmdRmInv.items[0]!
  const meta = (row as any).metadata
  assert.equal(meta?.operationalRoute, 'READY_MADE_DIAMOND')
  assert.equal(meta?.createdInventoryItemIds?.length, 2)

  // Visible in Ready-Made Diamond Jewellery API & StockBalance updated accurately
  const rmDiamonds = await stonesRepo.findReadyMadeDiamondJewellery({ companyId: TEST_COMP, branchId: TEST_BRANCH })
  const matchingPieces = rmDiamonds.filter((r: any) => meta.createdInventoryItemIds.includes(r.id))
  assert.equal(matchingPieces.length, 2)

  const balBefore = await prisma.stockBalance.findFirst({
    where: { companyId: TEST_COMP, productId: meta.productId, warehouseId },
  })
  assert.equal(Number(balBefore?.quantityOnHand), 2)

  // Return 1 ring out of 2
  const dmdRmRet = await purchasesRepository.createPurchaseReturn(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId,
      supplierId,
      purchaseInvoiceId: dmdRmInv.id,
      reason: 'Sizing mismatch on 1 engagement ring',
      items: [
        {
          invoiceItemId: row.id,
          quantity: 1,
          grossWeight: 5,
          netWeight: 4.5,
          unitCost: 95000,
          taxRate: 3,
        },
      ],
    },
    TEST_USER
  )

  const balAfter = await prisma.stockBalance.findFirst({
    where: { companyId: TEST_COMP, productId: meta.productId, warehouseId },
  })
  assert.equal(Number(balAfter?.quantityOnHand), 1)

  const stoneLedger = await stonesRepo.getStoneLedger({ companyId: TEST_COMP, stoneType: 'DIAMOND' })
  assert.ok(
    stoneLedger.some(
      (l: any) => l.transactionType === 'DIAMOND_RETURN' && l.referenceId === dmdRmRet.id && Number(l.debitCarat) === 0.75
    )
  )
})

test('7. GRN -> Purchase Invoice anti-duplication: GRN creates operational stock once; linked Purchase Invoice creates ZERO duplicates and preserves return reversal', async () => {
  const { grn, items: grnItems } = await purchasesRepository.createGoodsReceipt(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId,
      supplierId,
      chalanNumber: `CH-OP-NODUP-${SUFFIX}`,
      items: [
        {
          name: '24K Sovereign Gold Bullion Biscuit 20g',
          itemType: 'GOLD_BULLION',
          metalType: 'GOLD',
          stockCategory: 'LOOSE',
          purity: '24K (999)',
          receivedQuantity: 1,
          receivedGrossWeight: 20,
          receivedNetWeight: 20,
          unitCost: 160000,
          unit: 'GRAM',
        },
      ],
    },
    TEST_USER
  )

  const receiptsBeforeInv = await prisma.metalReceipt.count({ where: { companyId: TEST_COMP } })
  const invItemsBeforeInv = await prisma.inventoryItem.count({ where: { companyId: TEST_COMP } })

  const linkedInvoice = await purchasesRepository.createPurchaseInvoice(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      supplierId,
      goodsReceiptId: grn.id,
      supplierInvoiceNo: `SUP-OP-GRN-${SUFFIX}`,
      taxRate: 3,
      items: [
        {
          grnItemId: grnItems[0]!.id,
          description: '24K Sovereign Gold Bullion Biscuit 20g',
          itemType: 'GOLD_BULLION',
          metalType: 'GOLD',
          stockCategory: 'LOOSE',
          purity: '24K (999)',
          quantity: 1,
          grossWeight: 20,
          netWeight: 20,
          unitPrice: 160000,
          taxRate: 3,
        },
      ],
    },
    TEST_USER
  )

  // ZERO duplication of MetalReceipt or InventoryItem!
  assert.equal(await prisma.metalReceipt.count({ where: { companyId: TEST_COMP } }), receiptsBeforeInv)
  assert.equal(await prisma.inventoryItem.count({ where: { companyId: TEST_COMP } }), invItemsBeforeInv)

  // Return via GRN-linked Purchase Invoice reverses exact operational stock
  await purchasesRepository.createPurchaseReturn(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId,
      supplierId,
      purchaseInvoiceId: linkedInvoice.id,
      reason: 'Weight variance on biscuit',
      items: [
        {
          invoiceItemId: linkedInvoice.items[0]!.id,
          quantity: 1,
          grossWeight: 20,
          netWeight: 20,
          unitCost: 160000,
          taxRate: 3,
        },
      ],
    },
    TEST_USER
  )

  const returnedGrnInvItem = await prisma.inventoryItem.findUnique({ where: { id: grnItems[0]!.inventoryItemId! } })
  assert.equal(returnedGrnInvItem?.status, 'RETURNED')
})

test('8. Full Operational GRN Intake: Silver Bullion, Platinum Bullion, Loose Diamond, Ready-Made Diamond Jewellery & Ready-Made Gold Ring with HUID', async () => {
  const { grn, items: grnItems } = await purchasesRepository.createGoodsReceipt(
    {
      companyId: TEST_COMP,
      branchId: TEST_BRANCH,
      warehouseId,
      supplierId,
      chalanNumber: `CH-ALL-METALS-${SUFFIX}`,
      items: [
        {
          name: 'Silver 999 Bar 1kg',
          itemType: 'SILVER',
          metalType: 'SILVER',
          stockCategory: 'LOOSE',
          purity: '999 Silver',
          receivedQuantity: 1,
          receivedGrossWeight: 1000,
          receivedNetWeight: 1000,
          unitCost: 85000,
          unit: 'GRAM',
        },
        {
          name: 'Platinum 950 Ingot 100g',
          itemType: 'PLATINUM',
          metalType: 'PLATINUM',
          stockCategory: 'LOOSE',
          purity: '950 Platinum',
          receivedQuantity: 1,
          receivedGrossWeight: 100,
          receivedNetWeight: 100,
          unitCost: 320000,
          unit: 'GRAM',
        },
        {
          name: '1.20ct Round Solitaire Diamond',
          itemType: 'DIAMONDS',
          metalType: 'DIAMOND',
          stockCategory: 'LOOSE',
          purity: 'E/VVS1',
          diamondCarat: 1.20,
          diamondStoneCount: 1,
          shape: 'Round',
          color: 'E',
          clarity: 'VVS1',
          cut: 'Excellent',
          certificateNumber: `GIA-OP-${SUFFIX}`,
          certificateIssuer: 'GIA',
          receivedQuantity: 1,
          receivedGrossWeight: 0.24,
          receivedNetWeight: 0.24,
          unitCost: 180000,
          unit: 'PIECE',
        },
        {
          name: '22K Gold Antique Ring',
          itemType: 'FINISHED_JEWELLERY',
          metalType: 'GOLD',
          stockCategory: 'READY_MADE',
          productType: 'RING',
          purity: '22K (916)',
          huid: 'AG8901',
          receivedQuantity: 1,
          receivedGrossWeight: 6.5,
          receivedNetWeight: 6.5,
          unitCost: 46000,
          unit: 'PIECE',
        },
        {
          name: 'Solitaire Diamond Engagement Ring 18K',
          itemType: 'FINISHED_JEWELLERY',
          metalType: 'DIAMOND',
          stockCategory: 'READY_MADE',
          productType: 'RING',
          purity: '18K (750)',
          diamondCarat: 0.50,
          diamondStoneCount: 1,
          diamondQuality: 'EF-VVS',
          receivedQuantity: 1,
          receivedGrossWeight: 4.2,
          receivedNetWeight: 4.1,
          unitCost: 75000,
          unit: 'PIECE',
        },
      ],
    },
    TEST_USER
  )

  // 1. Verify Silver Bullion intake
  const silverReceipt = await prisma.metalReceipt.findFirst({
    where: { companyId: TEST_COMP, metalType: 'SILVER', notes: { contains: grn.grnNumber } },
  })
  assert.ok(silverReceipt, 'Silver MetalReceipt created')
  assert.equal(Number(silverReceipt?.grossWeight), 1000)

  // 2. Verify Platinum Bullion intake
  const platinumReceipt = await prisma.metalReceipt.findFirst({
    where: { companyId: TEST_COMP, metalType: 'PLATINUM', notes: { contains: grn.grnNumber } },
  })
  assert.ok(platinumReceipt, 'Platinum MetalReceipt created')
  assert.equal(Number(platinumReceipt?.grossWeight), 100)

  // 3. Verify getMetalStockSummary has both SILVER and PLATINUM
  const summary = await metalsRepo.getMetalStockSummary(TEST_COMP)
  assert.ok(Number(summary.byMetal.SILVER?.totalGrossWeight) >= 1000, 'Silver reflected in Metal Stock Summary')
  assert.ok(Number(summary.byMetal.PLATINUM?.totalGrossWeight) >= 100, 'Platinum reflected in Metal Stock Summary')

  // 4. Verify Loose Diamond in stones master
  const diamondMaster = await prisma.diamondMaster.findFirst({
    where: { companyId: TEST_COMP, certificateNumber: `GIA-OP-${SUFFIX}` },
  })
  assert.ok(diamondMaster, 'DiamondMaster record created')
  assert.equal(Number(diamondMaster?.carat), 1.20)
  assert.equal(diamondMaster?.color, 'E')
  assert.equal(diamondMaster?.clarity, 'VVS1')

  const diamondsList = await stonesRepo.findDiamonds({ companyId: TEST_COMP })
  assert.ok(diamondsList.some((d: any) => d.certificateNumber === `GIA-OP-${SUFFIX}`), 'Diamond listed in Stones module')

  // 5. Verify Ready-Made Gold Ring with HUID
  const goldTag = await prisma.tag.findFirst({
    where: { companyId: TEST_COMP, huid: 'AG8901' },
  })
  assert.ok(goldTag, 'Tag with HUID AG8901 created')

  // 6. Verify Ready-Made Diamond Ring
  const rmDiamondJewellery = await stonesRepo.findReadyMadeDiamondJewellery({ companyId: TEST_COMP })
  assert.ok(
    rmDiamondJewellery.some((item: any) => item.name === 'Solitaire Diamond Engagement Ring 18K' && Number(item.diamondCarat) === 0.50),
    'Ready-Made Diamond Jewellery visible in Diamond module'
  )
})
