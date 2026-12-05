import { randomUUID } from 'node:crypto'
import { Prisma } from '@prisma/client'
import { InventoryRepository, calculateFineWeight } from '../inventory/inventory.repository'
import { StonesRepository } from '../stones/stones.repository'
import { generateSequenceCode } from '../common/utils/sequence'
import { BadRequestError, NotFoundError } from '../common/errors/app-error'
import { roundCurrency } from './gst-calculation.service'

export type PurchaseStockRoute =
  | 'LOOSE_DIAMOND'
  | 'READY_MADE_DIAMOND'
  | 'LOOSE_METAL'
  | 'READY_MADE_METAL'
  | 'CONSUMABLE_OR_RAW'

export interface PurchaseStockClassification {
  metalType: 'GOLD' | 'SILVER' | 'PLATINUM' | 'DIAMOND' | 'OTHER'
  baseMetalType: 'GOLD' | 'SILVER' | 'PLATINUM'
  stockCategory: 'LOOSE' | 'READY_MADE' | 'OTHER'
  route: PurchaseStockRoute
  purity: string
  jewelleryProductType: string
  isExplicitOperational: boolean
}

const round4 = (n: number) => Math.round((n + Number.EPSILON) * 10000) / 10000

const EXPLICIT_OPERATIONAL_ITEM_TYPES = new Set([
  'GOLD_BULLION',
  'SILVER_BULLION',
  'PLATINUM_BULLION',
  'BULLION',
  'SILVER',
  'PLATINUM',
  'GOLD',
  'LOOSE_DIAMOND',
  'DIAMOND',
  'DIAMONDS',
  'DIAMOND_JEWELLERY',
  'FINISHED_JEWELLERY',
  'READY_MADE_JEWELLERY',
  'READY_MADE',
  'GOLD_JEWELLERY',
  'SILVER_JEWELLERY',
  'PLATINUM_JEWELLERY',
  'RAW_MATERIALS',
  'RAW_MATERIAL',
  'CONSUMABLES',
  'CONSUMABLE',
  'LOOSE',
])

const LOOSE_ITEM_TYPES = new Set([
  'GOLD_BULLION',
  'SILVER_BULLION',
  'PLATINUM_BULLION',
  'BULLION',
  'GOLD',
  'SILVER',
  'PLATINUM',
  'RAW_MATERIAL',
  'RAW_MATERIALS',
  'LOOSE_DIAMOND',
  'DIAMOND',
  'DIAMONDS',
  'LOOSE_GEMSTONE',
  'GEMSTONE',
  'GEMSTONES',
  'LOOSE',
])

const READY_MADE_ITEM_TYPES = new Set([
  'JEWELLERY',
  'FINISHED_JEWELLERY',
  'READY_MADE',
  'READY_MADE_JEWELLERY',
  'GOLD_JEWELLERY',
  'SILVER_JEWELLERY',
  'PLATINUM_JEWELLERY',
  'DIAMOND_JEWELLERY',
])

export function inferJewelleryProductType(rawProductType?: string | null, description?: string | null): string {
  const up = (rawProductType || '').toUpperCase().trim()
  if (['RING', 'NECKLACE', 'EARRINGS', 'BRACELET', 'PENDANT', 'BANGLES', 'CHAIN', 'OTHER'].includes(up)) {
    return up
  }
  const desc = (description || '').toLowerCase()
  if (desc.includes('ring') || desc.includes('solitaire')) return 'RING'
  if (desc.includes('necklace') || desc.includes('choker') || desc.includes('haar')) return 'NECKLACE'
  if (desc.includes('earring') || desc.includes('stud') || desc.includes('jhumka')) return 'EARRINGS'
  if (desc.includes('bracelet') || desc.includes('kada')) return 'BRACELET'
  if (desc.includes('pendant') || desc.includes('locket')) return 'PENDANT'
  if (desc.includes('bangle')) return 'BANGLES'
  if (desc.includes('chain') || desc.includes('mangalsutra')) return 'CHAIN'
  return 'OTHER'
}

export function resolvePurchaseStockClassification(item: {
  itemType?: string | null | undefined
  metalType?: string | null | undefined
  stockCategory?: string | null | undefined
  productType?: string | null | undefined
  purity?: string | null | undefined
  description?: string | null | undefined
  diamondCarat?: number | null | undefined
}): PurchaseStockClassification {
  const itemTypeUpper = (item.itemType || '').toUpperCase().trim()
  const metalInputUpper = (item.metalType || '').toUpperCase().trim()
  const stockCatInputUpper = (item.stockCategory || '').toUpperCase().trim()
  const purityUpper = (item.purity || '').toUpperCase().trim()
  const descLower = (item.description || '').toLowerCase()

  // 1. Resolve Stock Category: LOOSE vs READY_MADE vs OTHER
  let stockCategory: 'LOOSE' | 'READY_MADE' | 'OTHER' = 'READY_MADE'
  if (stockCatInputUpper === 'LOOSE' || stockCatInputUpper === 'LOOSE_STOCK' || stockCatInputUpper === 'BULLION') {
    stockCategory = 'LOOSE'
  } else if (
    stockCatInputUpper === 'READY_MADE' ||
    stockCatInputUpper === 'FINISHED_JEWELLERY' ||
    stockCatInputUpper === 'JEWELLERY'
  ) {
    stockCategory = 'READY_MADE'
  } else if (itemTypeUpper === 'CONSUMABLE' || itemTypeUpper === 'CONSUMABLES') {
    stockCategory = 'OTHER'
  } else if (LOOSE_ITEM_TYPES.has(itemTypeUpper)) {
    stockCategory = 'LOOSE'
  } else if (READY_MADE_ITEM_TYPES.has(itemTypeUpper)) {
    stockCategory = 'READY_MADE'
  } else if (
    descLower.includes('bullion') ||
    descLower.includes('bar ') ||
    descLower.endsWith(' bar') ||
    descLower.includes('grain') ||
    descLower.includes('loose ') ||
    descLower.includes('raw ')
  ) {
    stockCategory = 'LOOSE'
  } else if (metalInputUpper === 'DIAMOND' && !item.productType) {
    stockCategory = 'LOOSE'
  }

  // 2. Resolve Metal / Commodity Type
  let metalType: 'GOLD' | 'SILVER' | 'PLATINUM' | 'DIAMOND' | 'OTHER' = 'GOLD'
  if (metalInputUpper === 'DIAMOND' || itemTypeUpper === 'DIAMOND_JEWELLERY' || itemTypeUpper === 'LOOSE_DIAMOND' || itemTypeUpper === 'DIAMOND' || itemTypeUpper === 'DIAMONDS') {
    metalType = 'DIAMOND'
  } else if (metalInputUpper === 'PLATINUM' || itemTypeUpper === 'PLATINUM' || itemTypeUpper === 'PLATINUM_BULLION' || itemTypeUpper === 'PLATINUM_JEWELLERY') {
    metalType = 'PLATINUM'
  } else if (metalInputUpper === 'SILVER' || itemTypeUpper === 'SILVER' || itemTypeUpper === 'SILVER_BULLION' || itemTypeUpper === 'SILVER_JEWELLERY') {
    metalType = 'SILVER'
  } else if (metalInputUpper === 'GOLD' || itemTypeUpper === 'GOLD' || itemTypeUpper === 'GOLD_BULLION' || itemTypeUpper === 'BULLION' || itemTypeUpper === 'GOLD_JEWELLERY') {
    metalType = 'GOLD'
  } else if (metalInputUpper === 'OTHER' || itemTypeUpper === 'CONSUMABLE' || itemTypeUpper === 'CONSUMABLES') {
    metalType = 'OTHER'
  } else if (purityUpper.includes('PLATINUM') || purityUpper.includes('950') || purityUpper.includes('900') || descLower.includes('platinum') || descLower.includes('pt950')) {
    metalType = 'PLATINUM'
  } else if (purityUpper.includes('SILVER') || purityUpper.includes('925') || descLower.includes('silver') || descLower.includes('chandi') || descLower.includes('sterling')) {
    metalType = 'SILVER'
  } else if (
    purityUpper.includes('DIAMOND') ||
    purityUpper.includes('VVS') ||
    purityUpper.includes('VS-') ||
    Number(item.diamondCarat || 0) > 0 ||
    descLower.includes('diamond') ||
    descLower.includes('solitaire')
  ) {
    metalType = 'DIAMOND'
  } else if (itemTypeUpper === 'RAW_MATERIAL' || itemTypeUpper === 'RAW_MATERIALS') {
    metalType = descLower.includes('alloy') || descLower.includes('solder') || descLower.includes('flux') ? 'OTHER' : 'GOLD'
  }

  // Upgrade metal Jewellery carrying diamonds (e.g. metalType='GOLD', diamondCarat>0, stockCategory='READY_MADE') to READY_MADE_DIAMOND
  const hasEmbeddedDiamond = Number(item.diamondCarat || 0) > 0 && stockCategory === 'READY_MADE'
  const baseMetalType: 'GOLD' | 'SILVER' | 'PLATINUM' =
    metalInputUpper === 'PLATINUM' || purityUpper.includes('PLATINUM') || purityUpper.includes('950')
      ? 'PLATINUM'
      : metalInputUpper === 'SILVER' || purityUpper.includes('SILVER') || purityUpper.includes('925')
        ? 'SILVER'
        : 'GOLD'

  // 3. Determine operational route
  let route: PurchaseStockRoute
  if (stockCategory === 'OTHER' || metalType === 'OTHER') {
    route = 'CONSUMABLE_OR_RAW'
  } else if (metalType === 'DIAMOND' || hasEmbeddedDiamond) {
    route = stockCategory === 'LOOSE' ? 'LOOSE_DIAMOND' : 'READY_MADE_DIAMOND'
  } else if (stockCategory === 'LOOSE') {
    route = 'LOOSE_METAL'
  } else {
    route = 'READY_MADE_METAL'
  }

  // 4. Default purity per metal & stock category
  let purity = item.purity?.trim() || ''
  if (!purity) {
    if (route === 'LOOSE_DIAMOND') purity = 'E/VVS1'
    else if (route === 'READY_MADE_DIAMOND') purity = '18K (750)'
    else if (metalType === 'PLATINUM') purity = '950 Platinum'
    else if (metalType === 'SILVER') purity = stockCategory === 'READY_MADE' ? '925 Sterling' : '999 Silver'
    else if (metalType === 'GOLD') purity = stockCategory === 'LOOSE' ? '24K (999)' : '22K (916)'
    else purity = 'Standard'
  }

  const isExplicitOperational =
    Boolean(stockCatInputUpper) ||
    Boolean(metalInputUpper) ||
    EXPLICIT_OPERATIONAL_ITEM_TYPES.has(itemTypeUpper)

  return {
    metalType,
    baseMetalType,
    stockCategory,
    route,
    purity,
    jewelleryProductType: inferJewelleryProductType(item.productType, item.description),
    isExplicitOperational,
  }
}

export interface OperationalIntakeResult {
  inventoryItemId: string | null
  createdInventoryItemIds: string[]
  productId: string | null
  metalType: string
  stockCategory: string
  purity: string
  metalReceiptId: string | null
  diamondId: string | null
  diamondReceiptId: string | null
  metadata: Record<string, any>
}

export async function createOperationalStockFromPurchaseItem(
  tx: any,
  params: {
    companyId: string
    branchId?: string | null
    warehouseId: string
    locationId?: string | null
    supplierId: string
    supplierName?: string | null
    purchaseInvoiceNo?: string | null
    purchaseDate?: Date | string | null
    userId?: string | undefined
    quantity: number
    grossWeight: number
    netWeight: number
    fineWeight: number
    stoneWeight?: number
    unitCost: number
    taxRate: number
    taxAmount: number
    taxableAmount: number
    totalAmount: number
    item: {
      productId?: string | null | undefined
      name: string
      unit?: string | null | undefined
      itemType?: string | null | undefined
      metalType?: string | null | undefined
      stockCategory?: string | null | undefined
      productType?: string | null | undefined
      purity?: string | null | undefined
      huid?: string | null | undefined
      diamondCarat?: number | null | undefined
      diamondStoneCount?: number | null | undefined
      diamondQuality?: string | null | undefined
      diamondType?: string | null | undefined
      shape?: string | null | undefined
      cut?: string | null | undefined
      color?: string | null | undefined
      clarity?: string | null | undefined
      lotNumber?: string | null | undefined
      certificateNumber?: string | null | undefined
      certificateIssuer?: string | null | undefined
      certificateDate?: string | null | undefined
      makingCharge?: number | null | undefined
      wastagePercent?: number | null | undefined
      sellingPrice?: number | null | undefined
    }
  }
): Promise<OperationalIntakeResult> {
  const { item, companyId, branchId, warehouseId, supplierId, supplierName, purchaseInvoiceNo, purchaseDate, userId } = params
  const classification = resolvePurchaseStockClassification({
    itemType: item.itemType,
    metalType: item.metalType,
    stockCategory: item.stockCategory,
    productType: item.productType,
    purity: item.purity,
    description: item.name,
    diamondCarat: item.diamondCarat,
  })

  const qty = Math.max(1, Number(params.quantity) || 1)
  const effectiveGross = Number(params.grossWeight) > 0 ? Number(params.grossWeight) : Number(params.netWeight) || 0
  const effectiveNet = Number(params.netWeight) > 0 ? Number(params.netWeight) : effectiveGross
  const effectiveFine =
    Number(params.fineWeight) > 0 ? Number(params.fineWeight) : calculateFineWeight(effectiveNet, classification.purity)

  const stonesRepo = new StonesRepository(tx)
  const inventoryRepo = new InventoryRepository(tx)

  if (classification.route === 'LOOSE_DIAMOND') {
    const caratValue =
      Number(item.diamondCarat) > 0
        ? Number(item.diamondCarat)
        : effectiveGross > 0
          ? effectiveGross
          : qty
    const stoneCount = Math.max(1, Math.round(Number(item.diamondStoneCount) || qty))
    const certNumber = item.certificateNumber?.trim() || undefined
    const certIssuer = certNumber ? item.certificateIssuer?.trim() || 'IGI' : item.certificateIssuer?.trim() || undefined

    const diamond = await stonesRepo.createDiamond(
      {
        name: item.name,
        diamondType: item.diamondType || 'NATURAL',
        shape: item.shape?.trim() || 'Round',
        cut: item.cut?.trim() || 'Excellent',
        color: item.color?.trim() || 'E',
        clarity: item.clarity?.trim() || 'VVS1',
        carat: caratValue,
        numberOfStones: stoneCount,
        lotNumber: item.lotNumber?.trim() || undefined,
        ratePerCarat: caratValue > 0 ? roundCurrency(params.taxableAmount / caratValue) : params.unitCost,
        costPrice: params.taxableAmount,
        sellingPrice: item.sellingPrice || roundCurrency(params.taxableAmount * 1.25),
        supplierId,
        supplierName: supplierName || undefined,
        purchaseInvoiceNo: purchaseInvoiceNo || undefined,
        purchaseDate: purchaseDate || undefined,
        taxRate: params.taxRate,
        taxAmount: params.taxAmount,
        certificateNumber: certNumber,
        certificateIssuer: certIssuer,
        certificateDate: item.certificateDate || undefined,
        warehouseId,
      },
      companyId,
      branchId || undefined
    )

    return {
      inventoryItemId: diamond.inventoryItemId || null,
      createdInventoryItemIds: diamond.inventoryItemId ? [diamond.inventoryItemId] : [],
      productId: item.productId || null,
      metalType: 'DIAMOND',
      stockCategory: 'LOOSE',
      purity: classification.purity,
      metalReceiptId: null,
      diamondId: diamond.id,
      diamondReceiptId: diamond.diamondReceiptId || null,
      metadata: {
        operationalRoute: 'LOOSE_DIAMOND',
        stockCategory: 'LOOSE',
        metalType: 'DIAMOND',
        diamondId: diamond.id,
        diamondReceiptId: diamond.diamondReceiptId || null,
        diamondBarcode: diamond.barcode,
        diamondCarat: caratValue,
        diamondStoneCount: stoneCount,
        shape: item.shape?.trim() || 'Round',
        cut: item.cut?.trim() || 'Excellent',
        color: item.color?.trim() || 'E',
        clarity: item.clarity?.trim() || 'VVS1',
        certificateNumber: certNumber || null,
        createdInventoryItemIds: diamond.inventoryItemId ? [diamond.inventoryItemId] : [],
      },
    }
  }

  if (classification.route === 'READY_MADE_DIAMOND') {
    const pieceQty = Math.max(1, Math.round(qty))
    const perPieceGross = round4(effectiveGross / pieceQty)
    const perPieceNet = round4(effectiveNet / pieceQty)
    const totalCarat = Number(item.diamondCarat) > 0 ? Number(item.diamondCarat) : 0.25 * pieceQty
    const perPieceCarat = round4(totalCarat / pieceQty)

    const result = await stonesRepo.createReadyMadeDiamondJewellery(
      {
        productId: item.productId || undefined,
        productCategory: 'Diamond Jewellery',
        productType: classification.jewelleryProductType,
        name: item.name,
        metalType: classification.baseMetalType,
        purity: classification.purity,
        grossWeight: perPieceGross,
        netWeight: perPieceNet,
        diamondCarat: perPieceCarat,
        diamondStoneCount: item.diamondStoneCount || 1,
        diamondQuality: item.diamondQuality || 'EF-VVS',
        certificateIssuer: item.certificateIssuer || undefined,
        certificateNumber: item.certificateNumber || undefined,
        certificateDate: item.certificateDate || undefined,
        makingCharge: item.makingCharge || 0,
        wastagePercent: item.wastagePercent || 0,
        taxRate: params.taxRate,
        taxAmount: params.taxAmount,
        supplierId,
        supplierName: supplierName || undefined,
        purchaseInvoiceNo: purchaseInvoiceNo || undefined,
        purchaseDate: purchaseDate || undefined,
        quantity: pieceQty,
        unitCost: params.unitCost,
        totalCost: params.taxableAmount,
        sellingPrice: item.sellingPrice || undefined,
        warehouseId,
      },
      companyId,
      branchId || undefined,
      userId
    )

    const createdIds = result.items.map(it => it.id)
    return {
      inventoryItemId: createdIds[0] || null,
      createdInventoryItemIds: createdIds,
      productId: result.batchSummary.productId ?? null,
      metalType: 'DIAMOND',
      stockCategory: 'READY_MADE',
      purity: classification.purity,
      metalReceiptId: null,
      diamondId: null,
      diamondReceiptId: null,
      metadata: {
        operationalRoute: 'READY_MADE_DIAMOND',
        stockCategory: 'READY_MADE',
        metalType: 'DIAMOND',
        baseMetalType: classification.baseMetalType,
        productId: result.batchSummary.productId,
        productType: classification.jewelleryProductType,
        diamondCarat: totalCarat,
        diamondStoneCount: item.diamondStoneCount || 1,
        diamondQuality: item.diamondQuality || 'EF-VVS',
        certificateNumber: item.certificateNumber || null,
        createdInventoryItemIds: createdIds,
        tags: result.items.map(it => it.tagNumber),
      },
    }
  }

  if (classification.route === 'LOOSE_METAL' || classification.route === 'CONSUMABLE_OR_RAW') {
    const isConsumable = (item.itemType || '').toUpperCase().includes('CONSUMABLE')
    const materialCategory: 'GOLD_BULLION' | 'SILVER_BULLION' | 'PLATINUM_BULLION' | 'RAW_MATERIAL' | 'CONSUMABLE' =
      classification.route === 'CONSUMABLE_OR_RAW'
        ? (isConsumable ? 'CONSUMABLE' : 'RAW_MATERIAL')
        : classification.metalType === 'SILVER'
          ? 'SILVER_BULLION'
          : classification.metalType === 'PLATINUM'
            ? 'PLATINUM_BULLION'
            : 'GOLD_BULLION'

    const res = await inventoryRepo.createGenericMaterial(
      {
        materialCategory,
        name: item.name,
        productId: item.productId || null,
        metalType:
          classification.metalType === 'GOLD' ||
          classification.metalType === 'SILVER' ||
          classification.metalType === 'PLATINUM'
            ? classification.metalType
            : null,
        purity: classification.purity,
        grossWeight: effectiveGross,
        fineWeight: effectiveFine,
        quantity: qty,
        unit: item.unit || (materialCategory.endsWith('BULLION') ? 'GRAM' : 'PIECE'),
        purchaseRate: effectiveGross > 0 ? roundCurrency(params.taxableAmount / effectiveGross) : params.unitCost,
        subtotal: params.taxableAmount,
        taxRate: params.taxRate,
        taxAmount: params.taxAmount,
        totalCost: params.totalAmount,
        unitCost: params.unitCost,
        sellingPrice: item.sellingPrice || null,
        supplierId,
        supplierName: supplierName || null,
        purchaseInvoiceNo: purchaseInvoiceNo || undefined,
        purchaseDate:
          purchaseDate instanceof Date ? purchaseDate.toISOString().split('T')[0] : purchaseDate || undefined,
        purchaseType: 'SUPPLIER_PURCHASE',
        warehouseId,
        locationId: params.locationId || null,
      },
      companyId,
      branchId || undefined,
      userId
    )

    return {
      inventoryItemId: res.item.id,
      createdInventoryItemIds: [res.item.id],
      productId: res.product.id,
      metalType: classification.metalType,
      stockCategory: classification.stockCategory,
      purity: classification.purity,
      metalReceiptId: res.metalReceipt?.id || null,
      diamondId: null,
      diamondReceiptId: null,
      metadata: {
        operationalRoute: classification.route,
        stockCategory: classification.stockCategory,
        metalType: classification.metalType,
        materialCategory,
        productId: res.product.id,
        metalReceiptId: res.metalReceipt?.id || null,
        createdInventoryItemIds: [res.item.id],
      },
    }
  }

  // READY_MADE_METAL (Gold, Silver, Platinum Ready-Made Jewellery)
  const pieceQty = Math.max(1, Math.round(qty))
  const perPieceGross = round4(effectiveGross / pieceQty)
  const perPieceNet = round4(effectiveNet / pieceQty)
  const perPieceStone = round4((Number(params.stoneWeight) || 0) / pieceQty)

  const res = await inventoryRepo.createReadyMadeJewellery(
    {
      productId: item.productId || null,
      productType: classification.jewelleryProductType,
      name: item.name,
      metalType: classification.metalType,
      purity: classification.purity,
      grossWeight: perPieceGross,
      netWeight: perPieceNet,
      stoneWeight: perPieceStone,
      huid: item.huid || null,
      makingCharge: item.makingCharge || 0,
      wastagePercent: item.wastagePercent || 0,
      taxRate: params.taxRate,
      taxAmount: params.taxAmount,
      supplierId,
      supplierName: supplierName || null,
      purchaseInvoiceNo: purchaseInvoiceNo || undefined,
      purchaseDate:
        purchaseDate instanceof Date ? purchaseDate.toISOString().split('T')[0] : purchaseDate || undefined,
      quantity: pieceQty,
      unitCost: params.unitCost,
      totalCost: params.taxableAmount,
      sellingPrice: item.sellingPrice || null,
      warehouseId,
      unit: 'PIECE',
    },
    companyId,
    branchId || undefined,
    userId
  )

  const createdIds = res.items.map((it: any) => it.id)
  return {
    inventoryItemId: createdIds[0] || null,
    createdInventoryItemIds: createdIds,
    productId: res.batchSummary.productId,
    metalType: classification.metalType,
    stockCategory: 'READY_MADE',
    purity: classification.purity,
    metalReceiptId: null,
    diamondId: null,
    diamondReceiptId: null,
    metadata: {
      operationalRoute: 'READY_MADE_METAL',
      stockCategory: 'READY_MADE',
      metalType: classification.metalType,
      productId: res.batchSummary.productId,
      productType: classification.jewelleryProductType,
      createdInventoryItemIds: createdIds,
      tags: res.items.map((it: any) => it.tagNumber),
    },
  }
}

export async function resolveInStockPiecesForReturn(
  tx: any,
  companyId: string,
  candidateIds: string[],
  preferredItemId?: string | null
) {
  if (!candidateIds || candidateIds.length === 0) return []
  const items = await tx.inventoryItem.findMany({
    where: {
      companyId,
      id: { in: candidateIds },
      status: 'IN_STOCK',
    },
    orderBy: { createdAt: 'asc' },
  })
  if (preferredItemId) {
    items.sort((a: any, b: any) => (a.id === preferredItemId ? -1 : b.id === preferredItemId ? 1 : 0))
  }
  return items
}

export async function recordOperationalReturnLedgers(
  tx: any,
  params: {
    companyId: string
    branchId?: string | null | undefined
    invItem: any
    pReturn: { id: string; returnNumber: string; debitNoteNumber?: string | null | undefined }
    inventoryLedgerId: string
    returnQuantity: number
    returnGross: number
    returnNet: number
    returnFine: number
    remainingQty: number
    unitCost: number
    supplierName?: string | null | undefined
    itemMetalType?: string | null | undefined
    itemPurity?: string | null | undefined
  }
) {
  const { invItem, companyId, branchId, pReturn, inventoryLedgerId, returnQuantity, returnGross, returnNet, returnFine, remainingQty, unitCost, supplierName } = params
  const meta = (invItem.metadata && typeof invItem.metadata === 'object' ? invItem.metadata : {}) as Record<string, any>
  const itemTypeUpper = (invItem.itemType || '').toUpperCase()
  const metalFromMetaOrItem = (meta.metalType || params.itemMetalType || '').toUpperCase()

  // 1. Loose Bullion / Raw Metal -> MetalLedgerReference debit entry
  const bullionMetal: 'GOLD' | 'SILVER' | 'PLATINUM' | null =
    itemTypeUpper === 'GOLD_BULLION'
      ? 'GOLD'
      : itemTypeUpper === 'SILVER_BULLION'
        ? 'SILVER'
        : itemTypeUpper === 'PLATINUM_BULLION'
          ? 'PLATINUM'
          : (metalFromMetaOrItem === 'GOLD' || metalFromMetaOrItem === 'SILVER' || metalFromMetaOrItem === 'PLATINUM') &&
              (itemTypeUpper === 'RAW_MATERIAL' || meta.materialCategory?.endsWith('BULLION'))
            ? (metalFromMetaOrItem as 'GOLD' | 'SILVER' | 'PLATINUM')
            : null

  if (bullionMetal && tx.metalLedgerReference?.create) {
    let metalTxNo = `MLR-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 6).toUpperCase()}`
    try {
      metalTxNo = await generateSequenceCode(tx, companyId, 'MLR', 6, async (code) =>
        Boolean(await tx.metalLedgerReference.findUnique({ where: { transactionNumber: code } }))
      )
    } catch {
      // fallback to UUID-suffixed number
    }
    const effectiveDebitWt = returnNet > 0 ? returnNet : returnGross
    await tx.metalLedgerReference.create({
      data: {
        transactionNumber: metalTxNo,
        companyId,
        branchId: branchId ?? null,
        transactionType: 'METAL_RETURN',
        metalType: bullionMetal,
        purity: invItem.purity || params.itemPurity || '999',
        debitWeight: new Prisma.Decimal(effectiveDebitWt),
        creditWeight: new Prisma.Decimal(0),
        fineWeight: new Prisma.Decimal(returnFine),
        referenceType: 'PURCHASE_RETURN',
        referenceId: pReturn.id,
        inventoryLedgerId,
        warehouseId: invItem.warehouseId ?? null,
        notes: `Purchase Return ${pReturn.returnNumber}${supplierName ? ` to ${supplierName}` : ''} (${invItem.barcode || invItem.sku})`,
      },
    })
  }

  // 2. Loose Diamond -> update DiamondMaster & write debit StoneGemLedgerReference
  if ((itemTypeUpper === 'DIAMOND' || Boolean(meta.diamondId)) && tx.diamondMaster) {
    const diamondId = meta.diamondId as string | undefined
    const diamond = diamondId
      ? await tx.diamondMaster.findFirst({ where: { id: diamondId, companyId } })
      : null

    let returnedCarat = Number(meta.carat || invItem.stoneWeight || 0)
    if (diamond) {
      const origCarat = Number(diamond.carat || 0)
      const prevQty = Math.max(1, Number(invItem.quantity || 0) + returnQuantity)
      if (remainingQty === 0) {
        returnedCarat = origCarat
        await tx.diamondMaster.update({
          where: { id: diamond.id },
          data: { status: 'RETURNED' },
        })
      } else {
        const ratio = Math.min(1, returnQuantity / prevQty)
        returnedCarat = round4(origCarat * ratio)
        await tx.diamondMaster.update({
          where: { id: diamond.id },
          data: {
            carat: new Prisma.Decimal(Math.max(0, round4(origCarat - returnedCarat))),
            numberOfStones: Math.max(0, (diamond.numberOfStones || 1) - Math.round(returnQuantity)),
          },
        })
      }
    }

    if (tx.stoneGemLedgerReference?.create) {
      await tx.stoneGemLedgerReference.create({
        data: {
          transactionNumber: `SGL-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 6).toUpperCase()}`,
          companyId,
          branchId: branchId ?? null,
          transactionType: 'DIAMOND_RETURN',
          stoneType: 'DIAMOND',
          referenceType: 'PURCHASE_RETURN',
          referenceId: pReturn.id,
          inventoryLedgerId,
          warehouseId: invItem.warehouseId ?? null,
          carat: new Prisma.Decimal(returnedCarat),
          quantity: new Prisma.Decimal(returnQuantity),
          debitCarat: new Prisma.Decimal(returnedCarat),
          creditCarat: new Prisma.Decimal(0),
          unitValue: new Prisma.Decimal(unitCost || 0),
          totalValue: new Prisma.Decimal(roundCurrency((unitCost || 0) * returnQuantity)),
          notes: `Diamond Purchase Return ${pReturn.returnNumber}${supplierName ? ` to ${supplierName}` : ''} (${invItem.barcode || invItem.sku})`,
        },
      })
    }
    return
  }

  // 3. Ready-Made Diamond Jewellery -> write debit StoneGemLedgerReference for diamond weight
  const embeddedDiamondCarat = Number(meta.diamondCarat || 0)
  if (embeddedDiamondCarat > 0 && tx.stoneGemLedgerReference?.create) {
    await tx.stoneGemLedgerReference.create({
      data: {
        transactionNumber: `SGL-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 6).toUpperCase()}`,
        companyId,
        branchId: branchId ?? null,
        transactionType: 'DIAMOND_RETURN',
        stoneType: 'DIAMOND',
        referenceType: 'PURCHASE_RETURN',
        referenceId: pReturn.id,
        inventoryLedgerId,
        warehouseId: invItem.warehouseId ?? null,
        carat: new Prisma.Decimal(embeddedDiamondCarat),
        quantity: new Prisma.Decimal(meta.diamondStoneCount || 1),
        debitCarat: new Prisma.Decimal(embeddedDiamondCarat),
        creditCarat: new Prisma.Decimal(0),
        unitValue: new Prisma.Decimal(unitCost || 0),
        totalValue: new Prisma.Decimal(roundCurrency((unitCost || 0) * returnQuantity)),
        notes: `Diamond Jewellery Return ${pReturn.returnNumber} (${invItem.barcode || invItem.sku})`,
      },
    })
  }
}

export async function decrementSingleInventoryItemForReturn(
  tx: any,
  params: {
    companyId: string
    branchId?: string | null | undefined
    invItem: any
    pReturn: { id: string; returnNumber: string; debitNoteNumber?: string | null | undefined }
    preferredWarehouseId?: string | null | undefined
    quantity: number
    grossWeight?: number | undefined
    netWeight?: number | undefined
    fineWeight?: number | undefined
    unitCost: number
    reason: string
    performedByUserId?: string | undefined
    supplierName?: string | null | undefined
    itemMetalType?: string | null | undefined
    itemPurity?: string | null | undefined
    upsertStockBalanceDelta: (tx: any, delta: any) => Promise<void>
  }
) {
  const {
    companyId,
    branchId,
    invItem,
    pReturn,
    preferredWarehouseId,
    quantity,
    unitCost,
    reason,
    performedByUserId,
    supplierName,
    upsertStockBalanceDelta,
  } = params

  if (invItem.status !== 'IN_STOCK') {
    throw new BadRequestError(
      `Inventory item '${invItem.sku || invItem.id}' is not available for return (status: ${invItem.status}). Only items in stock can be returned.`
    )
  }
  if (preferredWarehouseId && invItem.warehouseId && invItem.warehouseId !== preferredWarehouseId) {
    throw new BadRequestError(
      `Inventory item '${invItem.sku}' resides in a different warehouse and cannot be returned from selected warehouse.`
    )
  }
  if (Number(invItem.quantity) < quantity) {
    throw new BadRequestError(
      `Insufficient quantity to return for item '${invItem.sku}': available ${invItem.quantity}, requested ${quantity}.`
    )
  }

  const prevQty = Number(invItem.quantity) || 0
  const remainingQty = Math.max(0, prevQty - quantity)
  const qtyRatio = prevQty > 0 ? Math.min(1, quantity / prevQty) : 1
  const origGross = Number(invItem.grossWeight) || 0
  const origNet = Number(invItem.netWeight) || 0
  const origFine = Number(invItem.fineWeight) || 0
  const returnGross = params.grossWeight && params.grossWeight > 0 ? params.grossWeight : roundCurrency(origGross * qtyRatio)
  const weightRatio =
    origGross > 0 && params.grossWeight && params.grossWeight > 0
      ? Math.min(1, params.grossWeight / origGross)
      : qtyRatio
  const returnNet = params.netWeight && params.netWeight > 0 ? params.netWeight : roundCurrency(origNet * weightRatio)
  const returnFine = params.fineWeight && params.fineWeight > 0 ? params.fineWeight : roundCurrency(origFine * weightRatio)

  if (origGross > 0 && returnGross > origGross + 0.001) {
    throw new BadRequestError(
      `Return gross weight (${returnGross}g) exceeds available item weight (${origGross}g) for '${invItem.sku}'.`
    )
  }

  const remainingGross = remainingQty === 0 ? 0 : Math.max(0, roundCurrency(origGross - returnGross))
  const remainingNet = remainingQty === 0 ? 0 : Math.max(0, roundCurrency(origNet - returnNet))
  const remainingFine = remainingQty === 0 ? 0 : Math.max(0, roundCurrency(origFine - returnFine))

  await tx.inventoryItem.update({
    where: { id: invItem.id },
    data: {
      quantity: remainingQty,
      grossWeight: remainingGross,
      netWeight: remainingNet,
      fineWeight: remainingFine,
      ...(invItem.itemType === 'DIAMOND' && remainingQty === 0 ? { stoneWeight: 0 } : {}),
      status: remainingQty === 0 ? 'RETURNED' : 'IN_STOCK',
    },
  })

  if (remainingQty === 0 && tx.tag?.updateMany) {
    await tx.tag.updateMany({
      where: { inventoryItemId: invItem.id, companyId },
      data: { status: 'RETURNED' },
    })
  }

  if (invItem.productId && invItem.warehouseId && tx.stockBalance?.findFirst) {
    const existingBal = await tx.stockBalance.findFirst({
      where: {
        warehouseId: invItem.warehouseId,
        locationId: null,
        productId: invItem.productId,
      },
    })
    if (
      existingBal &&
      (Number(existingBal.quantityAvailable) < Number(quantity) - 0.0001 ||
        Number(existingBal.quantityOnHand) < Number(quantity) - 0.0001)
    ) {
      throw new BadRequestError(
        `Insufficient warehouse stock balance for '${invItem.sku}': available ${existingBal.quantityAvailable}, requested ${quantity}.`
      )
    }
    await upsertStockBalanceDelta(tx, {
      companyId,
      branchId: branchId ?? null,
      warehouseId: invItem.warehouseId,
      productId: invItem.productId,
      qtyDelta: -Number(quantity),
      grossDelta: -returnGross,
      netDelta: -returnNet,
      fineDelta: -returnFine,
    })
  }

  const movNumber = await generateSequenceCode(tx, companyId, 'MOV', 6, async (code) =>
    Boolean(await (tx.inventoryLedger as any)?.findUnique?.({ where: { movementNumber: code } }))
  )
  const movLedger = await tx.inventoryLedger.create({
    data: {
      movementNumber: movNumber,
      companyId,
      branchId: branchId ?? null,
      sourceWarehouseId: invItem.warehouseId ?? preferredWarehouseId ?? null,
      inventoryItemId: invItem.id,
      productId: invItem.productId ?? null,
      quantity,
      unit: invItem.unit || 'PIECE',
      grossWeight: returnGross,
      netWeight: returnNet,
      fineWeight: returnFine,
      movementType: 'PURCHASE_RETURN',
      referenceType: 'PURCHASE_RETURN',
      referenceId: pReturn.id,
      performedByUserId: performedByUserId ?? null,
      reason: reason || `Purchase Return ${pReturn.returnNumber}`,
      notes: pReturn.debitNoteNumber ? `Debit Note ${pReturn.debitNoteNumber}` : undefined,
    },
  })

  await recordOperationalReturnLedgers(tx, {
    companyId,
    branchId,
    invItem,
    pReturn,
    inventoryLedgerId: movLedger.id,
    returnQuantity: quantity,
    returnGross,
    returnNet,
    returnFine,
    remainingQty,
    unitCost,
    supplierName,
    itemMetalType: params.itemMetalType,
    itemPurity: params.itemPurity,
  })
}
