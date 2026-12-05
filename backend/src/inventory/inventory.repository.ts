import { randomUUID } from 'node:crypto'
import { Prisma, Warehouse, Tag } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { createTagInTransaction } from '../tags/tag-generator'
import { generateSequenceCode } from '../common/utils/sequence'
import { NotFoundError, BadRequestError, ConflictError } from '../common/errors/app-error'
import { accountingEngine } from '../accounting/accounting-engine.service'
import type {
  CreateStockReceiptDto,
  CreateReadyMadeJewelleryDto,
  CreateGenericMaterialDto,
  CreateStockIssueDto,
  RequestStockTransferDto,
  ApproveStockTransferDto,
  AllocateStockTransferDto,
  InterBranchTransitDispatchInput,
  ReceiveStockTransferDto,
  CreateStockAdjustmentDto,
  UpdateStockAdjustmentDto,
  CreateStockCountSessionDto,
  RecordStockCountItemDto,
  UpdateStockCountItemDto,
  UpsertLowStockThresholdDto,
  InventoryItemRecord,
  InventoryLedgerRecord,
  StockBalanceRecord,
  StockTransferRecord,
  StockAdjustmentRecord,
  StockCountSessionRecord,
  StockCountSearchResult,
  InventorySummaryMetrics,
  InventoryReconciliationReport,
  InventoryReconciliationItem,
} from './inventory.types'
import { claimOrReserveItemCode, reserveItemCode, normalizeItemCodeType } from './item-code'

// ─── Purity & Fine Weight Utilities ─────────────────────────────────────────
export function getPurityFactor(purityStr?: string | null): number {
  if (!purityStr) return 0.916
  const clean = purityStr.toUpperCase().replace(/\s+/g, '')
  if (clean.includes('999') || clean.includes('99.9') || clean.includes('24K')) return 0.999
  if (clean.includes('995') || clean.includes('99.5')) return 0.995
  if (clean.includes('950') || clean.includes('95.0')) return 0.950
  if (clean.includes('22K') || clean.includes('916') || clean.includes('91.6')) return 0.916
  if (clean.includes('925') || clean.includes('STERLING')) return 0.925
  if (clean.includes('18K') || clean.includes('750') || clean.includes('75.0') || clean.includes('75%')) return 0.750
  if (clean.includes('14K') || clean.includes('585') || clean.includes('58.5')) return 0.585
  if (clean.includes('10K') || clean.includes('417')) return 0.417
  const parsed = parseFloat(clean.replace('%', ''))
  if (!isNaN(parsed)) {
    if (parsed > 1 && parsed <= 100) return parsed / 100
    if (parsed > 0 && parsed <= 1) return parsed
  }
  return 0.916
}

export function calculateFineWeight(netWeight: number, purity?: string | null): number {
  const factor = getPurityFactor(purity)
  return Math.round(netWeight * factor * 10000) / 10000
}

function resolveBullionMetalType(
  itemType?: string | null,
  purity?: string | null,
  name?: string | null
): 'GOLD' | 'SILVER' | 'PLATINUM' | null {
  const t = (itemType || '').toUpperCase().trim()
  if (
    ![
      'GOLD_BULLION',
      'SILVER_BULLION',
      'PLATINUM_BULLION',
      'RAW_MATERIAL',
      'GOLD',
      'SILVER',
      'PLATINUM',
      'BULLION',
    ].includes(t)
  ) {
    return null
  }
  const p = (purity || '').toUpperCase()
  const n = (name || '').toUpperCase()
  if (t.startsWith('SILVER') || p === '925' || p.includes('SILVER') || n.includes('SILVER')) {
    return 'SILVER'
  }
  if (t.startsWith('PLATINUM') || p === '950' || p.includes('PLAT') || n.includes('PLATINUM')) {
    return 'PLATINUM'
  }
  if (t === 'RAW_MATERIAL') {
    if (n.includes('GOLD') || p.includes('K') || p.includes('916') || p.includes('999')) {
      return 'GOLD'
    }
    return null
  }
  return 'GOLD'
}

const itemInclude = {
  company: { select: { id: true, name: true } },
  branch: { select: { id: true, name: true } },
  warehouse: { select: { id: true, name: true, status: true } },
  location: { select: { id: true, zone: true, rack: true, bin: true } },
  product: { select: { id: true, name: true, sku: true, metalType: true, purity: true, status: true } },
  category: { select: { id: true, name: true } },
  tag: true,
  design: true,
  cadModel: true,
} as const

const ledgerInclude = {
  company: { select: { id: true, name: true } },
  branch: { select: { id: true, name: true } },
  inventoryItem: {
    select: {
      id: true,
      sku: true,
      barcode: true,
      itemCode: true,
      itemType: true,
      purity: true,
      status: true,
      name: true,
      metadata: true,
    },
  },
  product: { select: { id: true, name: true, sku: true, metalType: true, purity: true } },
  metalLedgerReferences: {
    select: {
      id: true,
      transactionNumber: true,
      transactionType: true,
      metalType: true,
      purity: true,
      debitWeight: true,
      creditWeight: true,
      fineWeight: true,
      referenceType: true,
      referenceId: true,
      notes: true,
    },
  },
} as const

const transferInclude = {
  company: { select: { id: true, name: true } },
  sourceWarehouse: { select: { id: true, name: true, branchId: true, branch: { select: { id: true, name: true } } } },
  destWarehouse: { select: { id: true, name: true, branchId: true, branch: { select: { id: true, name: true } } } },
  sourceLocation: { select: { id: true, zone: true, rack: true, bin: true } },
  destLocation: { select: { id: true, zone: true, rack: true, bin: true } },
  items: {
    include: {
      inventoryItem: {
        select: {
          id: true, sku: true, barcode: true, itemCode: true, name: true, itemType: true,
          purity: true, grossWeight: true, netWeight: true, fineWeight: true, stoneWeight: true, quantity: true, unit: true,
          status: true, warehouseId: true, branchId: true,
          warehouse: { select: { id: true, name: true } },
          location: { select: { id: true, zone: true, rack: true, bin: true } },
        },
      },
      product: { select: { id: true, name: true, sku: true, purity: true, status: true } },
    },
  },
  transitDispatches: {
    include: {
      sourceBranch: { select: { id: true, name: true } },
      destBranch: { select: { id: true, name: true } },
      items: true,
      statusHistory: { orderBy: { timestamp: 'asc' } },
      gatePasses: true,
    },
  },
} as const

const adjustmentInclude = {
  company: { select: { id: true, name: true } },
  branch: { select: { id: true, name: true } },
  warehouse: { select: { id: true, name: true } },
  inventoryItem: { select: { id: true, sku: true, barcode: true, name: true } },
  product: { select: { id: true, name: true } },
} as const

const countSessionInclude = {
  company: { select: { id: true, name: true } },
  warehouse: {
    select: {
      id: true,
      name: true,
      branchId: true,
      branch: { select: { id: true, name: true } },
    },
  },
  items: {
    include: {
      inventoryItem: { select: { id: true, sku: true, barcode: true, itemCode: true, purity: true, status: true, name: true } },
      product: { select: { id: true, name: true, sku: true, purity: true } },
      location: { select: { id: true, zone: true, rack: true, bin: true } },
    },
  },
} as const

const balanceInclude = {
  company: { select: { id: true, name: true } },
  branch: { select: { id: true, name: true } },
  warehouse: { select: { id: true, name: true } },
  location: { select: { id: true, zone: true, rack: true, bin: true } },
  product: { select: { id: true, name: true, sku: true, purity: true, metalType: true } },
} as const

function isItemCodeUniqueConflict(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') return false
  const target = error.meta?.target
  if (Array.isArray(target)) return target.includes('companyId') && target.includes('itemCode')
  return typeof target === 'string' && target.toLowerCase().includes('itemcode')
}

export class InventoryRepository {
  public client: any = prisma

  constructor(client: any = prisma) {
    this.client = client
  }

  // ─── Inventory Items ───────────────────────────────────────────────────────
  async findItems(
    whereScope: Prisma.InventoryItemWhereInput,
    options: {
      skip?: number | undefined
      take?: number | undefined
      search?: string | undefined
      branchId?: string | undefined
      warehouseId?: string | undefined
      locationId?: string | undefined
      itemType?: string | undefined
      status?: string | undefined
      eligibleOnly?: boolean | undefined
      sortBy?: 'createdAt' | 'updatedAt' | undefined
      sortOrder?: 'asc' | 'desc' | undefined
      startDate?: string | undefined
      endDate?: string | undefined
    } = {}
  ): Promise<{ records: InventoryItemRecord[]; total: number }> {
    const andConditions: Prisma.InventoryItemWhereInput[] = []
    if (options.eligibleOnly) {
      andConditions.push(
        { status: 'IN_STOCK' },
        { warehouse: { status: 'ACTIVE' } },
        { OR: [{ quantity: { gt: 0 } }, { grossWeight: { gt: 0 } }] },
        { OR: [{ productId: null }, { product: { status: 'ACTIVE' } }] },
      )
    }
    if (options.search) {
      andConditions.push({
        OR: [
          { name: { contains: options.search, mode: 'insensitive' } },
          { sku: { contains: options.search, mode: 'insensitive' } },
          { barcode: { contains: options.search, mode: 'insensitive' } },
          { itemCode: { contains: options.search, mode: 'insensitive' } },
          { batchLot: { contains: options.search, mode: 'insensitive' } },
          { serialNumber: { contains: options.search, mode: 'insensitive' } },
          { location: { bin: { contains: options.search, mode: 'insensitive' } } },
          { product: { name: { contains: options.search, mode: 'insensitive' } } },
          { product: { sku: { contains: options.search, mode: 'insensitive' } } },
        ],
      })
    }

    const where: Prisma.InventoryItemWhereInput = {
      ...whereScope,
      ...(options.branchId ? { branchId: options.branchId } : {}),
      ...(options.warehouseId ? { warehouseId: options.warehouseId } : {}),
      ...(options.locationId ? { locationId: options.locationId } : {}),
      ...(options.itemType
        ? options.itemType === 'LOOSE'
          ? { itemType: { in: ['GOLD_BULLION', 'SILVER_BULLION', 'PLATINUM_BULLION', 'RAW_MATERIAL', 'CONSUMABLE'] } }
          : options.itemType === 'READY_MADE'
            ? { itemType: 'JEWELLERY' }
            : { itemType: options.itemType }
        : {}),
      ...(options.status ? { status: options.status } : {}),
      ...(options.startDate || options.endDate
        ? {
            createdAt: {
              ...(options.startDate ? { gte: new Date(options.startDate) } : {}),
              ...(options.endDate ? { lte: new Date(options.endDate) } : {}),
            },
          }
        : {}),
      ...(andConditions.length > 0 ? { AND: andConditions } : {}),
    }

    const sortField = options.sortBy === 'updatedAt' ? 'updatedAt' : 'createdAt'
    const sortDirection: Prisma.SortOrder = options.sortOrder === 'asc' ? 'asc' : 'desc'

    const [total, records] = await Promise.all([
      prisma.inventoryItem.count({ where }),
      prisma.inventoryItem.findMany({
        where,
        include: itemInclude,
        orderBy: { [sortField]: sortDirection },
        ...(options.skip !== undefined ? { skip: options.skip } : {}),
        ...(options.take !== undefined ? { take: options.take } : {}),
      }),
    ])

    return { records, total }
  }

  async findItemById(id: string, whereScope: Prisma.InventoryItemWhereInput = {}): Promise<InventoryItemRecord | null> {
    return prisma.inventoryItem.findFirst({
      where: { id, ...whereScope },
      include: itemInclude,
    })
  }

  async findBySkuOrBarcode(identifier: string, whereScope: Prisma.InventoryItemWhereInput = {}): Promise<InventoryItemRecord | null> {
    const trimmed = (identifier || '').trim()
    if (!trimmed) return null
    return prisma.inventoryItem.findFirst({
      where: {
        ...whereScope,
        OR: [
          { sku: { equals: trimmed, mode: 'insensitive' } },
          { barcode: { equals: trimmed, mode: 'insensitive' } },
          { itemCode: { equals: trimmed, mode: 'insensitive' } },
        ],
      },
      include: itemInclude,
    })
  }

  // ─── Stock Receipt (Atomic Transaction) ───────────────────────────────────
  async createReceipt(
    dto: CreateStockReceiptDto,
    userId?: string,
    retryItemCodeConflict = true,
  ): Promise<{
    item: InventoryItemRecord;
    ledger: InventoryLedgerRecord;
    tag?: Tag | null;
    items?: InventoryItemRecord[];
    ledgers?: InventoryLedgerRecord[];
    tags?: Tag[];
  }> {
    try {
      return await this.createReceiptTransaction(dto, userId)
    } catch (error) {
      if (retryItemCodeConflict && isItemCodeUniqueConflict(error)) {
        const retryType = dto.itemCodeType || dto.itemType || 'JEWELLERY'
        const reservation = await prisma.$transaction(tx => reserveItemCode(tx, dto.companyId, retryType))
        return this.createReceipt({
          ...dto,
          itemCode: reservation.itemCode,
          itemCodeReservationId: reservation.reservationId,
          itemCodeType: retryType,
        }, userId, false)
      }
      throw error
    }
  }

  private createReceiptTransaction(dto: CreateStockReceiptDto, userId?: string) {
    return prisma.$transaction(async (tx) => {
      const baseSku = dto.sku?.trim() || `ITM-${randomUUID().slice(0, 8).toUpperCase()}`

      const grossWeight = new Prisma.Decimal(dto.grossWeight)
      const netWeight = new Prisma.Decimal(dto.netWeight)
      const fineWeight = dto.fineWeight !== undefined ? new Prisma.Decimal(dto.fineWeight) : netWeight
      const stoneWeight = dto.stoneWeight !== undefined ? new Prisma.Decimal(dto.stoneWeight) : new Prisma.Decimal(0)
      const quantity = new Prisma.Decimal(dto.quantity)
      const costPrice = dto.costPrice !== undefined ? new Prisma.Decimal(dto.costPrice) : new Prisma.Decimal(0)
      const sellingPrice = dto.sellingPrice !== undefined ? new Prisma.Decimal(dto.sellingPrice) : new Prisma.Decimal(0)

      // Resolve and validate foreign keys to prevent P2003 constraint crashes
      let resolvedProduct: { id: string; metalType?: string | null; purity?: string | null; status?: string | null; category: { name: string } | null } | null = null
      const rawProductId = dto.productId?.trim()
      if (dto.requireCatalogueLinkage && !rawProductId) {
        throw new BadRequestError('Please select a product from the Product Catalogue')
      }
      if (rawProductId) {
        resolvedProduct = await tx.product.findFirst({
          where: {
            id: rawProductId,
            OR: [{ companyId: dto.companyId }, { companyId: null }],
          },
          select: { id: true, metalType: true, purity: true, status: true, category: { select: { name: true } } },
        })
        if (!resolvedProduct && dto.sku) {
          resolvedProduct = await tx.product.findFirst({
            where: { sku: dto.sku.trim(), companyId: dto.companyId },
            select: { id: true, metalType: true, purity: true, status: true, category: { select: { name: true } } },
          })
        }
        if (!resolvedProduct) {
          throw new NotFoundError(`Product with ID '${rawProductId}' was not found.`)
        }
        if (resolvedProduct.status && resolvedProduct.status !== 'ACTIVE') {
          throw new BadRequestError(`Product with ID '${rawProductId}' is ${resolvedProduct.status} and cannot receive stock.`)
        }
      }
      const resolvedProductId = resolvedProduct?.id ?? null
      let resolvedItemType = dto.itemCodeType || dto.itemType || resolvedProduct?.category?.name || 'JEWELLERY'
      try {
        normalizeItemCodeType(resolvedItemType)
      } catch {
        resolvedItemType = 'JEWELLERY'
      }
      const codeReservation = await claimOrReserveItemCode(tx, {
        companyId: dto.companyId,
        itemType: resolvedItemType,
        ...(dto.itemCode ? { itemCode: dto.itemCode } : {}),
        ...(dto.itemCodeReservationId ? { reservationId: dto.itemCodeReservationId } : {}),
      })

      let resolvedCategoryId: string | null = null
      const rawCategoryId = dto.categoryId?.trim()
      if (rawCategoryId) {
        const cat = await tx.productCategory.findUnique({
          where: { id: rawCategoryId },
          select: { id: true },
        })
        if (cat) {
          resolvedCategoryId = cat.id
        }
      }

      let resolvedBranchId: string | null = null
      const rawBranchId = dto.branchId?.trim()
      if (rawBranchId) {
        const br = await tx.branch.findUnique({
          where: { id: rawBranchId },
          select: { id: true },
        })
        if (br) {
          resolvedBranchId = br.id
        }
      }

      let resolvedLocationId: string | null = null
      const rawLocationId = dto.locationId?.trim()
      if (rawLocationId) {
        const loc = await tx.warehouseLocation.findUnique({
          where: { id: rawLocationId },
          select: { id: true },
        })
        if (loc) {
          resolvedLocationId = loc.id
        }
      }

      const isJewelleryItem = !['RAW_MATERIAL', 'CONSUMABLE'].includes(dto.itemType || 'JEWELLERY')
      const numPieces = isJewelleryItem ? Math.max(1, Math.round(Number(dto.quantity) || 1)) : 1

      // ─── Multi-Piece Receipt for Jewellery Items ─────────────────────────────
      // If 10 physical pieces of jewellery are received, generate 10 unique barcodes/itemCodes and tags
      if (isJewelleryItem && numPieces > 1) {
        const items: InventoryItemRecord[] = []
        const ledgers: InventoryLedgerRecord[] = []
        const tags: Tag[] = []

        const pieceGross = grossWeight.dividedBy(numPieces)
        const pieceNet = netWeight.dividedBy(numPieces)
        const pieceFine = fineWeight.dividedBy(numPieces)
        const pieceStone = stoneWeight.dividedBy(numPieces)
        const pieceCost = costPrice.dividedBy(numPieces)
        const pieceSelling = sellingPrice.dividedBy(numPieces)

        for (let i = 0; i < numPieces; i++) {
          const pieceCode = i === 0
            ? codeReservation.itemCode
            : (await reserveItemCode(tx, dto.companyId, resolvedItemType)).itemCode

          // Unique, readable barcode following standard format JWL-XXXXXX
          const pieceBarcode = pieceCode
          const pieceSku = `${baseSku}-${pieceCode}`

          const existingBc = await tx.inventoryItem.findFirst({
            where: { barcode: pieceBarcode },
          })
          if (existingBc) {
            throw new Error(`DUPLICATE_BARCODE: An inventory item with barcode '${pieceBarcode}' already exists.`)
          }

          const item = await tx.inventoryItem.create({
            data: {
              sku: pieceSku,
              barcode: pieceBarcode,
              itemCode: pieceCode,
              name: dto.name.trim(),
              itemType: dto.itemType || 'JEWELLERY',
              productId: resolvedProductId,
              categoryId: resolvedCategoryId,
              companyId: dto.companyId,
              branchId: resolvedBranchId,
              warehouseId: dto.warehouseId || null,
              locationId: resolvedLocationId,
              batchLot: dto.batchLot?.trim() || null,
              serialNumber: dto.serialNumber?.trim() || null,
              purity: dto.purity?.trim() || null,
              grossWeight: pieceGross,
              netWeight: pieceNet,
              fineWeight: pieceFine,
              stoneWeight: pieceStone,
              quantity: new Prisma.Decimal(1),
              unit: dto.unit || 'PIECE',
              costPrice: pieceCost,
              sellingPrice: pieceSelling,
              status: 'IN_STOCK',
              metadata: dto.metadata ? (dto.metadata as Prisma.InputJsonValue) : Prisma.JsonNull,
            },
            include: itemInclude,
          })
          items.push(item)

          const pieceMovementNumber = `MOV-${randomUUID().slice(0, 10).toUpperCase()}`
          const ledger = await tx.inventoryLedger.create({
            data: {
              movementNumber: pieceMovementNumber,
              companyId: dto.companyId,
              branchId: resolvedBranchId,
              destWarehouseId: dto.warehouseId || null,
              destLocationId: resolvedLocationId,
              inventoryItemId: item.id,
              productId: resolvedProductId,
              quantity: new Prisma.Decimal(1),
              unit: dto.unit || 'PIECE',
              grossWeight: pieceGross,
              netWeight: pieceNet,
              fineWeight: pieceFine,
              movementType: dto.movementType || 'RECEIPT',
              referenceType: dto.referenceType?.trim() || null,
              referenceId: dto.referenceId?.trim() || null,
              batchLot: dto.batchLot?.trim() || null,
              serialNumber: dto.serialNumber?.trim() || null,
              performedByUserId: userId || null,
              reason: dto.reason?.trim() || 'Stock received',
              notes: dto.notes?.trim() || null,
            },
            include: ledgerInclude,
          })
          ledgers.push(ledger)

          if (dto.generateTag !== false) {
            const resolvedMetalName =
              resolvedProduct?.metalType ||
              (dto.itemType?.includes('SILVER') || (dto.sku && dto.sku.includes('SILVER'))
                ? 'SILVER'
                : dto.itemType?.includes('PLATINUM') || (dto.sku && dto.sku.includes('PLAT'))
                ? 'PLATINUM'
                : dto.itemType?.includes('DIAMOND')
                ? 'DIAMOND'
                : 'GOLD')

            const createdTag = await createTagInTransaction(tx, {
              inventoryItemId: item.id,
              companyId: dto.companyId,
              branchId: resolvedBranchId,
              categoryName: resolvedProduct?.category?.name || dto.itemType || 'JEWELLERY',
              metalName: resolvedMetalName,
              purity: dto.purity || resolvedProduct?.purity || '22K',
              grossWeight: Number(pieceGross) || 0,
              netWeight: Number(pieceNet) || 0,
              fineWeight: Number(pieceFine) || 0,
              price: Number(pieceSelling) || 0,
              huid: i === 0 ? dto.huid : undefined,
            })
            if (createdTag) tags.push(createdTag)
          }
        }

        // Update aggregated StockBalance for warehouse
        if (resolvedProductId && dto.warehouseId) {
          const warehouseId = dto.warehouseId
          const existingBalance = await tx.stockBalance.findFirst({
            where: {
              warehouseId,
              locationId: resolvedLocationId,
              productId: resolvedProductId,
            },
          })

          if (existingBalance) {
            await tx.stockBalance.update({
              where: { id: existingBalance.id },
              data: {
                quantityOnHand: { increment: quantity },
                quantityAvailable: { increment: quantity },
                totalGrossWeight: { increment: grossWeight },
                totalNetWeight: { increment: netWeight },
                totalFineWeight: { increment: fineWeight },
                lastMovementAt: new Date(),
              },
            })
          } else {
            await tx.stockBalance.create({
              data: {
                companyId: dto.companyId,
                branchId: resolvedBranchId,
                warehouseId,
                locationId: resolvedLocationId,
                productId: resolvedProductId,
                quantityOnHand: quantity,
                quantityReserved: new Prisma.Decimal(0),
                quantityAvailable: quantity,
                totalGrossWeight: grossWeight,
                totalNetWeight: netWeight,
                totalFineWeight: fineWeight,
                lastMovementAt: new Date(),
              },
            })
          }
        }

        return {
          item: items[0]!,
          items,
          ledger: ledgers[0]!,
          ledgers,
          tag: tags[0] || null,
          tags,
        }
      }

      // ─── Single Item Receipt (Single Piece Jewellery or Bulk Raw Material) ──
      const sku = baseSku
      const barcode = dto.barcode?.trim() || codeReservation.itemCode
      const movementNumber = `MOV-${randomUUID().slice(0, 10).toUpperCase()}`

      // Check duplicate SKU/barcode within tenant
      const existingSku = await tx.inventoryItem.findFirst({
        where: { sku, companyId: dto.companyId },
      })
      if (existingSku) {
        throw new Error(`DUPLICATE_SKU: An inventory item with SKU '${sku}' already exists.`)
      }
      const existingBc = await tx.inventoryItem.findFirst({
        where: { barcode, companyId: dto.companyId },
      })
      if (existingBc) {
        throw new Error(`DUPLICATE_BARCODE: An inventory item with barcode '${barcode}' already exists.`)
      }

      const itemMetadata =
        dto.metadata || dto.wastageWeight !== undefined
          ? ({
              ...(dto.metadata || {}),
              ...(dto.wastageWeight !== undefined ? { wastageWeight: Number(dto.wastageWeight) } : {}),
            } as Prisma.InputJsonValue)
          : Prisma.JsonNull

      // 1. Create inventory item
      const item = await tx.inventoryItem.create({
        data: {
          sku,
          barcode,
          itemCode: codeReservation.itemCode,
          name: dto.name.trim(),
          itemType: dto.itemType || 'JEWELLERY',
          productId: resolvedProductId,
          categoryId: resolvedCategoryId,
          companyId: dto.companyId,
          branchId: resolvedBranchId,
          warehouseId: dto.warehouseId || null,
          locationId: resolvedLocationId,
          batchLot: dto.batchLot?.trim() || null,
          serialNumber: dto.serialNumber?.trim() || null,
          purity: dto.purity?.trim() || null,
          grossWeight,
          netWeight,
          fineWeight,
          stoneWeight,
          quantity,
          unit: dto.unit || 'PIECE',
          costPrice,
          sellingPrice,
          status: 'IN_STOCK',
          metadata: itemMetadata,
        },
        include: itemInclude,
      })

      // 2. Record immutable ledger entry
      const ledger = await tx.inventoryLedger.create({
        data: {
          movementNumber,
          companyId: dto.companyId,
          branchId: resolvedBranchId,
          destWarehouseId: dto.warehouseId || null,
          destLocationId: resolvedLocationId,
          inventoryItemId: item.id,
          productId: resolvedProductId,
          quantity,
          unit: dto.unit || 'PIECE',
          grossWeight,
          netWeight,
          fineWeight,
          movementType: dto.movementType || 'RECEIPT',
          referenceType: dto.referenceType?.trim() || null,
          referenceId: dto.referenceId?.trim() || null,
          batchLot: dto.batchLot?.trim() || null,
          serialNumber: dto.serialNumber?.trim() || null,
          performedByUserId: userId || null,
          reason: dto.reason?.trim() || 'Stock received',
          notes: dto.notes?.trim() || null,
        },
        include: ledgerInclude,
      })

      // 3. Update stock balance if productId is attached and valid
      if (resolvedProductId && dto.warehouseId) {
        const warehouseId = dto.warehouseId
        const existingBalance = await tx.stockBalance.findFirst({
          where: {
            warehouseId,
            locationId: resolvedLocationId,
            productId: resolvedProductId,
          },
        })

        if (existingBalance) {
          await tx.stockBalance.update({
            where: { id: existingBalance.id },
            data: {
              quantityOnHand: { increment: quantity },
              quantityAvailable: { increment: quantity },
              totalGrossWeight: { increment: grossWeight },
              totalNetWeight: { increment: netWeight },
              totalFineWeight: { increment: fineWeight },
              lastMovementAt: new Date(),
            },
          })
        } else {
          await tx.stockBalance.create({
            data: {
              companyId: dto.companyId,
              branchId: resolvedBranchId,
              warehouseId,
              locationId: resolvedLocationId,
              productId: resolvedProductId,
              quantityOnHand: quantity,
              quantityReserved: new Prisma.Decimal(0),
              quantityAvailable: quantity,
              totalGrossWeight: grossWeight,
              totalNetWeight: netWeight,
              totalFineWeight: fineWeight,
              lastMovementAt: new Date(),
            },
          })
        }
      }

      // 4. Create jewellery Tag in the same atomic transaction
      const shouldGenerateTag = dto.generateTag !== false && (isJewelleryItem || Boolean(dto.huid || dto.tagNumber))

      let createdTag: Tag | null = null
      if (shouldGenerateTag) {
        const resolvedMetalName =
          resolvedProduct?.metalType ||
          (dto.itemType?.includes('SILVER') || (dto.sku && dto.sku.includes('SILVER'))
            ? 'SILVER'
            : dto.itemType?.includes('PLATINUM') || (dto.sku && dto.sku.includes('PLAT'))
            ? 'PLATINUM'
            : dto.itemType?.includes('DIAMOND')
            ? 'DIAMOND'
            : 'GOLD')

        createdTag = await createTagInTransaction(tx, {
          inventoryItemId: item.id,
          companyId: dto.companyId,
          branchId: resolvedBranchId,
          categoryName: resolvedProduct?.category?.name || dto.itemType || 'JEWELLERY',
          metalName: resolvedMetalName,
          purity: dto.purity || resolvedProduct?.purity || '22K',
          grossWeight: Number(dto.grossWeight) || 0,
          netWeight: Number(dto.netWeight) || 0,
          fineWeight: Number(dto.fineWeight !== undefined ? dto.fineWeight : fineWeight) || 0,
          price: Number(dto.sellingPrice) || 0,
          huid: dto.huid,
          customTagNumber: dto.tagNumber,
        })
      }

      // 5. Link precious bullion receipt/return into MetalLedgerReference without duplicate stock entries
      const bullionMetal = resolveBullionMetalType(item.itemType, item.purity, item.name)
      const isMetalReturnMovement =
        dto.movementType === 'METAL_RETURN' ||
        dto.movementType === 'KARIGAR_RETURN' ||
        dto.movementType === 'PRODUCTION_RETURN' ||
        dto.movementType === 'REFINING_RETURN'
      if (bullionMetal && netWeight.greaterThan(0) && tx.metalLedgerReference?.create) {
        const mlrNumber = `MLR-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 6).toUpperCase()}`
        const ledgerType = dto.movementType === 'PRODUCTION_RETURN'
          ? 'PRODUCTION_RETURN'
          : isMetalReturnMovement
            ? 'METAL_RETURN'
            : 'METAL_RECEIPT'
        await tx.metalLedgerReference.create({
          data: {
            transactionNumber: mlrNumber,
            companyId: dto.companyId,
            branchId: resolvedBranchId,
            transactionType: ledgerType,
            metalType: bullionMetal,
            purity: item.purity || (bullionMetal === 'SILVER' ? '999' : bullionMetal === 'PLATINUM' ? '950' : '22K'),
            creditWeight: netWeight,
            debitWeight: new Prisma.Decimal(0),
            fineWeight,
            referenceType: dto.referenceType?.trim() || (isMetalReturnMovement ? 'METAL_RETURN' : 'INVENTORY_RECEIPT'),
            referenceId: dto.referenceId?.trim() || ledger.movementNumber,
            inventoryLedgerId: ledger.id,
            warehouseId: dto.warehouseId || null,
            notes: dto.notes?.trim() || dto.reason?.trim() || `Bullion stock receipt (${item.sku})`,
          },
        })
      }

      return {
        item,
        items: [item],
        ledger,
        ledgers: [ledger],
        tag: createdTag,
        tags: createdTag ? [createdTag] : [],
      }
    })
  }

  // ─── Stock Issue (Atomic with Negative-Stock Protection) ──────────────────
  async createIssue(
    dto: CreateStockIssueDto,
    whereScope: Prisma.InventoryItemWhereInput = {},
    userId?: string
  ): Promise<{ ledger: InventoryLedgerRecord; updatedItem?: InventoryItemRecord }> {
    return prisma.$transaction(async (tx) => {
      const movementNumber = `MOV-${randomUUID().slice(0, 10).toUpperCase()}`
      const issueQty = new Prisma.Decimal(dto.quantity)

      let companyId: string
      let branchId: string | null = null
      let resolvedWarehouseId = dto.warehouseId
      let resolvedLocationId: string | null = dto.locationId || null
      let resolvedProductId: string | undefined = dto.productId
      let grossWeight = new Prisma.Decimal(dto.grossWeight || 0)
      let netWeight = new Prisma.Decimal(dto.netWeight || 0)
      let fineWeight = new Prisma.Decimal(dto.fineWeight || 0)
      let balanceQtyDecrement = issueQty
      let updatedItem: InventoryItemRecord | undefined
      let bullionMetal: 'GOLD' | 'SILVER' | 'PLATINUM' | null = null
      let bullionPurity: string | null = null

      if (dto.inventoryItemId) {
        const item = await tx.inventoryItem.findFirst({
          where: { id: dto.inventoryItemId, ...whereScope },
          include: { product: { select: { metalType: true, purity: true } } },
        })

        if (!item) {
          throw new Error('ITEM_NOT_FOUND')
        }

        if (item.status !== 'IN_STOCK') {
          throw new Error(`ITEM_NOT_AVAILABLE: Item is currently ${item.status}`)
        }

        if (item.quantity.lessThan(issueQty)) {
          throw new Error(`INSUFFICIENT_STOCK: Available ${item.quantity.toString()}, requested ${issueQty.toString()}`)
        }

        companyId = item.companyId
        branchId = item.branchId
        if (!resolvedWarehouseId && item.warehouseId) {
          resolvedWarehouseId = item.warehouseId
        }
        if (!resolvedLocationId && item.locationId) {
          resolvedLocationId = item.locationId
        }
        if (!resolvedProductId && item.productId) {
          resolvedProductId = item.productId
        }

        bullionMetal = resolveBullionMetalType(
          item.itemType,
          item.purity || item.product?.purity,
          item.name
        )
        bullionPurity = item.purity || item.product?.purity || null

        const reqNet = dto.netWeight !== undefined && Number(dto.netWeight) > 0
          ? new Prisma.Decimal(dto.netWeight)
          : null
        const reqGross = dto.grossWeight !== undefined && Number(dto.grossWeight) > 0
          ? new Prisma.Decimal(dto.grossWeight)
          : null
        const isWeightBased = Boolean(bullionMetal && item.netWeight.greaterThan(0) && reqNet !== null)

        if (isWeightBased && reqNet !== null) {
          if (reqNet.greaterThan(item.netWeight)) {
            throw new Error(
              `INSUFFICIENT_STOCK: Requested ${reqNet.toFixed(3)}g exceeds available net weight ${item.netWeight.toFixed(3)}g`
            )
          }
          if (reqGross && reqGross.greaterThan(item.grossWeight)) {
            throw new Error(
              `INSUFFICIENT_STOCK: Requested ${reqGross.toFixed(3)}g exceeds available gross weight ${item.grossWeight.toFixed(3)}g`
            )
          }

          netWeight = reqNet
          grossWeight = reqGross
            ? reqGross
            : (item.grossWeight.lessThan(reqNet) ? item.grossWeight : reqNet)
          const rawFine = dto.fineWeight !== undefined && Number(dto.fineWeight) > 0
            ? new Prisma.Decimal(dto.fineWeight)
            : new Prisma.Decimal(calculateFineWeight(Number(netWeight), bullionPurity))
          fineWeight = rawFine.greaterThan(item.fineWeight) ? item.fineWeight : rawFine

          let remGross = item.grossWeight.minus(grossWeight)
          let remNet = item.netWeight.minus(netWeight)
          let remFine = item.fineWeight.minus(fineWeight)
          if (remGross.lessThan(0)) remGross = new Prisma.Decimal(0)
          if (remNet.lessThan(0)) remNet = new Prisma.Decimal(0)
          if (remFine.lessThan(0)) remFine = new Prisma.Decimal(0)

          let newQty = item.quantity
          let nextStatus = 'IN_STOCK'
          if (remNet.lessThanOrEqualTo(new Prisma.Decimal(0.0005))) {
            grossWeight = item.grossWeight
            netWeight = item.netWeight
            fineWeight = item.fineWeight
            remGross = new Prisma.Decimal(0)
            remNet = new Prisma.Decimal(0)
            remFine = new Prisma.Decimal(0)
            newQty = new Prisma.Decimal(0)
            nextStatus = 'SOLD'
            balanceQtyDecrement = item.quantity
          } else if (item.quantity.greaterThan(issueQty)) {
            newQty = item.quantity.minus(issueQty)
            balanceQtyDecrement = issueQty
          } else {
            // Partial weight cut from a single lot keeps 1 lot IN_STOCK for remaining weight
            balanceQtyDecrement = new Prisma.Decimal(0)
          }

          const claimed = await tx.inventoryItem.updateMany({
            where: {
              id: item.id,
              status: 'IN_STOCK',
              quantity: { gte: issueQty },
              netWeight: { gte: netWeight },
              ...whereScope,
            },
            data: {
              quantity: newQty,
              grossWeight: remGross,
              netWeight: remNet,
              fineWeight: remFine,
              status: nextStatus,
            },
          })
          if (claimed.count !== 1) {
            throw new Error(`ITEM_NOT_AVAILABLE: Item '${item.sku}' changed before this stock issue could be posted.`)
          }
        } else {
          grossWeight = item.grossWeight
          netWeight = item.netWeight
          fineWeight = item.fineWeight

          const newQty = item.quantity.minus(issueQty)
          const nextStatus = newQty.isZero() ? 'SOLD' : 'IN_STOCK'

          const claimed = await tx.inventoryItem.updateMany({
            where: { id: item.id, status: 'IN_STOCK', quantity: { gte: issueQty }, ...whereScope },
            data: { quantity: newQty, status: nextStatus },
          })
          if (claimed.count !== 1) {
            throw new Error(`ITEM_NOT_AVAILABLE: Item '${item.sku}' changed before this stock issue could be posted.`)
          }
        }
        updatedItem = await tx.inventoryItem.findUniqueOrThrow({ where: { id: item.id }, include: itemInclude })
      } else {
        const warehouse = await tx.warehouse.findUnique({
          where: { id: resolvedWarehouseId },
        })
        if (!warehouse) {
          throw new Error('WAREHOUSE_NOT_FOUND')
        }
        companyId = warehouse.companyId
        branchId = warehouse.branchId
        if (resolvedProductId) {
          const prod = await tx.product.findUnique({
            where: { id: resolvedProductId },
            select: { productType: true, metalType: true, purity: true, name: true },
          })
          if (prod) {
            bullionMetal = resolveBullionMetalType(prod.productType || prod.metalType, prod.purity, prod.name)
            bullionPurity = prod.purity || null
          }
        }
      }

      // Decrement stock balance and prevent negative stock
      if (resolvedProductId && resolvedWarehouseId) {
        let balance = await tx.stockBalance.findFirst({
          where: {
            warehouseId: resolvedWarehouseId,
            locationId: resolvedLocationId || null,
            productId: resolvedProductId,
          },
        })
        if (!balance && resolvedLocationId) {
          balance = await tx.stockBalance.findFirst({
            where: {
              warehouseId: resolvedWarehouseId,
              productId: resolvedProductId,
            },
          })
        }

        if (!balance || balance.quantityAvailable.lessThan(balanceQtyDecrement)) {
          throw new Error(`INSUFFICIENT_STOCK: Available ${balance ? balance.quantityAvailable.toString() : '0'}, requested ${balanceQtyDecrement.toString()}`)
        }

        await tx.stockBalance.update({
          where: { id: balance.id },
          data: {
            ...(balanceQtyDecrement.greaterThan(0)
              ? {
                  quantityOnHand: { decrement: balanceQtyDecrement },
                  quantityAvailable: { decrement: balanceQtyDecrement },
                }
              : {}),
            totalGrossWeight: { decrement: grossWeight },
            totalNetWeight: { decrement: netWeight },
            totalFineWeight: { decrement: fineWeight },
            lastMovementAt: new Date(),
          },
        })
      }

      // Record immutable ledger entry
      const ledger = await tx.inventoryLedger.create({
        data: {
          movementNumber,
          companyId,
          branchId,
          sourceWarehouseId: resolvedWarehouseId,
          sourceLocationId: resolvedLocationId || null,
          inventoryItemId: dto.inventoryItemId || null,
          productId: resolvedProductId || null,
          quantity: issueQty,
          grossWeight,
          netWeight,
          fineWeight,
          movementType: dto.movementType || 'ISSUE',
          referenceType: dto.referenceType?.trim() || null,
          referenceId: dto.referenceId?.trim() || null,
          performedByUserId: userId || null,
          reason: dto.reason.trim(),
          notes: dto.notes?.trim() || null,
        },
        include: ledgerInclude,
      })

      // Sync bullion issue into MetalLedgerReference once (single source of truth)
      if (bullionMetal && netWeight.greaterThan(0) && tx.metalLedgerReference?.create) {
        const mlrNumber = `MLR-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 6).toUpperCase()}`
        const ledgerType = dto.movementType === 'PRODUCTION_ISSUE' ? 'PRODUCTION_ISSUE' : 'METAL_ISSUE'
        await tx.metalLedgerReference.create({
          data: {
            transactionNumber: mlrNumber,
            companyId,
            branchId,
            transactionType: ledgerType,
            metalType: bullionMetal,
            purity: bullionPurity || (bullionMetal === 'SILVER' ? '999' : bullionMetal === 'PLATINUM' ? '950' : '22K'),
            debitWeight: netWeight,
            creditWeight: new Prisma.Decimal(0),
            fineWeight,
            referenceType: dto.referenceType?.trim() || 'INVENTORY_ISSUE',
            referenceId: dto.referenceId?.trim() || ledger.movementNumber,
            inventoryLedgerId: ledger.id,
            warehouseId: resolvedWarehouseId || null,
            notes: dto.notes?.trim() ? `${dto.reason.trim()} | ${dto.notes.trim()}` : dto.reason.trim(),
          },
        })
      }

      return { ledger, ...(updatedItem ? { updatedItem } : {}) }
    })
  }

  // ─── Stock Transfers ──────────────────────────────────────────────────────
  private async recordTransferAudit(
    tx: Prisma.TransactionClient,
    transferId: string,
    userId: string,
    action: string,
    details: Record<string, unknown>,
  ) {
    const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true } })
    await tx.securityAuditEvent.create({
      data: {
        userId: user?.id ?? null,
        actor: userId,
        action,
        targetType: 'StockTransfer',
        targetId: transferId,
        details: details as Prisma.InputJsonObject,
      },
    })
  }

  private async addTransferAuditTrail<T extends StockTransferRecord>(transfer: T): Promise<T> {
    const [requestedByUser, auditTrail] = await Promise.all([
      prisma.user.findUnique({ where: { id: transfer.requestedByUserId }, select: { id: true, name: true } }),
      prisma.securityAuditEvent.findMany({
        where: { targetType: 'StockTransfer', targetId: transfer.id },
        select: { id: true, action: true, actor: true, details: true, createdAt: true, user: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'asc' },
      }),
    ])
    return { ...transfer, requestedByUser, auditTrail } as T
  }

  async createTransfer(
    dto: RequestStockTransferDto,
    userId: string,
    warehouseScope: Prisma.WarehouseWhereInput = {},
  ): Promise<StockTransferRecord> {
    const transferType = dto.transferType || 'INTRA_BRANCH'
    if (dto.sourceWarehouseId && dto.destWarehouseId && dto.sourceWarehouseId === dto.destWarehouseId && (!dto.sourceLocationId || !dto.destLocationId || dto.sourceLocationId === dto.destLocationId)) {
      throw new Error('INVALID_TRANSFER_DESTINATION: Select distinct warehouses or distinct source and destination bins.')
    }
    const itemIds = dto.items.map(item => item.inventoryItemId).filter(Boolean) as string[]
    if (new Set(itemIds).size !== itemIds.length) {
      throw new Error('TRANSFER_DUPLICATE_ITEM: An inventory item can only appear once in a transfer.')
    }

    return prisma.$transaction(async tx => {
      if (transferType === 'INTER_BRANCH') {
        if (dto.sourceBranchId && dto.destBranchId && dto.sourceBranchId === dto.destBranchId) {
          throw new Error('INVALID_TRANSFER_BRANCH: Inter-branch transfer requires different source and destination branches.')
        }

        if (dto.sourceBranchId) {
          const srcBranch = await tx.branch.findFirst({
            where: { id: dto.sourceBranchId, companyId: dto.companyId, status: 'ACTIVE' },
          })
          if (!srcBranch) {
            throw new Error('INVALID_TRANSFER_BRANCH: Requesting branch not found, inactive, or belongs to another company.')
          }
        }

        if (dto.destBranchId) {
          const destBranch = await tx.branch.findFirst({
            where: { id: dto.destBranchId, companyId: dto.companyId, status: 'ACTIVE' },
          })
          if (!destBranch) {
            throw new Error('INVALID_TRANSFER_DESTINATION: Destination branch not found, inactive, or belongs to another company.')
          }
        }

        let source: Warehouse | null = null
        if (dto.sourceWarehouseId) {
          source = await tx.warehouse.findFirst({
            where: { id: dto.sourceWarehouseId, companyId: dto.companyId, status: 'ACTIVE' },
          })
        }

        let destination: Warehouse | null = null
        if (dto.destWarehouseId) {
          destination = await tx.warehouse.findFirst({
            where: { id: dto.destWarehouseId, companyId: dto.companyId, status: 'ACTIVE' },
          })
        } else if (dto.sourceBranchId) {
          // For inter-branch request: destination warehouse is in the requesting branch (sourceBranchId)
          destination = await tx.warehouse.findFirst({
            where: { branchId: dto.sourceBranchId, companyId: dto.companyId, status: 'ACTIVE' },
          })
        }

        // Map items: Validate referenced items strictly, without immediately reserving or deducting stock
        const itemsData = []
        for (const item of dto.items) {
          let foundItem: any = null
          if (item.inventoryItemId) {
            foundItem = await tx.inventoryItem.findFirst({
              where: { id: item.inventoryItemId, companyId: dto.companyId },
              include: { warehouse: true, product: true },
            })
            if (!foundItem) {
              throw new Error(`ITEM_NOT_FOUND: Inventory item '${item.inventoryItemId}' was not found in this company.`)
            }
            if (foundItem.status !== 'IN_STOCK') {
              throw new Error(`INELIGIBLE_ITEM: Item '${foundItem.sku}' is '${foundItem.status}' and cannot be requested for transfer.`)
            }
            if (foundItem.warehouse && foundItem.warehouse.status !== 'ACTIVE') {
              throw new Error(`INELIGIBLE_ITEM: Warehouse for item '${foundItem.sku}' is inactive.`)
            }
            if (foundItem.product && foundItem.product.status !== 'ACTIVE') {
              throw new Error(`INELIGIBLE_ITEM: Product '${foundItem.product.name}' is '${foundItem.product.status}' and cannot be transferred.`)
            }
            if (dto.destBranchId && foundItem.branchId && foundItem.branchId !== dto.destBranchId) {
              throw new Error(`ITEM_BRANCH_MISMATCH: Item '${foundItem.sku}' does not belong to the requested supplying branch.`)
            }
          }

          itemsData.push({
            inventoryItemId: item.inventoryItemId || null,
            productId: item.productId || (foundItem?.productId ?? null),
            requestedSku: item.requestedSku || (foundItem?.sku ?? null),
            requestedName: item.requestedName || (foundItem?.name ?? null),
            quantity: item.quantity,
            grossWeight: item.grossWeight ?? (foundItem ? Number(foundItem.grossWeight) : 0),
            netWeight: item.netWeight ?? (foundItem ? Number(foundItem.netWeight) : 0),
            fineWeight: item.fineWeight ?? (foundItem ? Number(foundItem.fineWeight) : 0),
            status: 'PENDING',
          })
        }

        const transferNumber = `TRF-${randomUUID().slice(0, 8).toUpperCase()}`
        const transfer = await tx.stockTransfer.create({
          data: {
            transferNumber,
            transferType,
            companyId: dto.companyId,
            sourceBranchId: dto.sourceBranchId || (source?.branchId ?? null),
            sourceWarehouseId: source?.id ?? (dto.sourceWarehouseId || null),
            sourceLocationId: dto.sourceLocationId || null,
            destBranchId: dto.destBranchId || (destination?.branchId ?? null),
            destWarehouseId: destination?.id ?? (dto.destWarehouseId || null),
            destLocationId: dto.destLocationId || null,
            expectedArrivalAt: dto.expectedArrivalAt ? new Date(dto.expectedArrivalAt) : null,
            reason: dto.reason.trim(),
            status: 'REQUESTED',
            requestedByUserId: userId,
            notes: dto.notes?.trim() || null,
            items: {
              create: itemsData,
            },
          },
          include: transferInclude,
        })

        await this.recordTransferAudit(tx, transfer.id, userId, 'STOCK_TRANSFER_REQUESTED', {
          transferNumber,
          transferType,
          sourceBranchId: transfer.sourceBranchId,
          destBranchId: transfer.destBranchId,
          sourceWarehouseId: transfer.sourceWarehouseId,
          destWarehouseId: transfer.destWarehouseId,
          reason: dto.reason,
        })

        return transfer as StockTransferRecord
      }

      // INTRA_BRANCH flow:
      if (!dto.sourceWarehouseId) {
        throw new Error('TRANSFER_SOURCE_REQUIRED: Source warehouse is required for intra-branch transfers.')
      }
      const source = await tx.warehouse.findFirst({
        where: { AND: [{ id: dto.sourceWarehouseId, companyId: dto.companyId, status: 'ACTIVE' }, warehouseScope] },
      })
      if (!source) throw new Error('TRANSFER_SOURCE_FORBIDDEN: Source warehouse is not accessible or is inactive.')

      if (!dto.destWarehouseId) {
        throw new Error('TRANSFER_DESTINATION_REQUIRED: Destination warehouse is required for intra-branch transfers.')
      }
      const destination = await tx.warehouse.findFirst({
        where: { AND: [{ id: dto.destWarehouseId, companyId: dto.companyId, status: 'ACTIVE' }, warehouseScope] },
      })
      if (!destination) throw new Error('TRANSFER_DESTINATION_INVALID: Destination must be an active warehouse in the same company.')
      if ((source.branchId || null) !== (destination.branchId || null)) {
        throw new Error('INVALID_TRANSFER_BRANCH: Intra-branch transfer source and destination warehouses must belong to the same branch.')
      }
      if (source.id === destination.id && (!dto.sourceLocationId || !dto.destLocationId || dto.sourceLocationId === dto.destLocationId)) {
        throw new Error('INVALID_TRANSFER_DESTINATION: Select distinct warehouses or distinct source and destination bins.')
      }

      if (dto.sourceLocationId) {
        const location = await tx.warehouseLocation.findFirst({ where: { id: dto.sourceLocationId, warehouseId: source.id, status: 'ACTIVE' } })
        if (!location) throw new Error('TRANSFER_SOURCE_LOCATION_INVALID: Select an active location in the source warehouse.')
      }
      if (dto.destLocationId) {
        const location = await tx.warehouseLocation.findFirst({ where: { id: dto.destLocationId, warehouseId: destination.id, status: 'ACTIVE' } })
        if (!location) throw new Error('TRANSFER_DESTINATION_LOCATION_INVALID: Select an active location in the destination warehouse.')
      }

      const itemIds = dto.items.map(item => item.inventoryItemId!)
      const items = await tx.inventoryItem.findMany({
        where: { id: { in: itemIds }, companyId: dto.companyId },
        include: { product: true, warehouse: true },
      })
      if (items.length !== itemIds.length) throw new Error('ITEM_NOT_FOUND: One or more items were not found in this company.')

      for (const item of items) {
        if (item.status !== 'IN_STOCK') {
          throw new Error(`ITEM_NOT_AVAILABLE: Item '${item.sku}' is ${item.status}, not available for transfer.`)
        }
        if (item.warehouseId !== source.id || (source.branchId && item.branchId !== source.branchId)) {
          throw new Error(`ITEM_WAREHOUSE_MISMATCH: Item '${item.sku}' is not located at the selected source warehouse.`)
        }
        if (item.product && item.product.status !== 'ACTIVE') {
          throw new Error(`INELIGIBLE_ITEM: Product '${item.product.name}' is ${item.product.status} and cannot be transferred.`)
        }
        if (dto.sourceLocationId && item.locationId !== dto.sourceLocationId) {
          throw new Error(`ITEM_LOCATION_MISMATCH: Item '${item.sku}' is not at the selected source location.`)
        }

        const dtoItem = dto.items.find(d => d.inventoryItemId === item.id) || dto.items[0]
        const isLoose = item.itemType !== 'JEWELLERY'
        const reqGross = dtoItem?.grossWeight != null && dtoItem.grossWeight > 0 ? Number(dtoItem.grossWeight) : Number(item.grossWeight)
        const reqQty = dtoItem?.quantity != null && dtoItem.quantity > 0 ? Number(dtoItem.quantity) : Number(item.quantity)

        if (Number(item.quantity) <= 0 && Number(item.grossWeight) <= 0) {
          throw new Error(`INSUFFICIENT_STOCK: Item '${item.sku}' has zero available balance.`)
        }
        if (reqGross > Number(item.grossWeight) + 0.0001) {
          throw new Error(`INSUFFICIENT_STOCK: Requested transfer gross weight (${reqGross}g) exceeds available stock (${Number(item.grossWeight)}g) for '${item.sku}'.`)
        }
        if (item.unit === 'PIECE' && reqQty > Number(item.quantity) + 0.0001) {
          throw new Error(`INSUFFICIENT_STOCK: Requested transfer quantity (${reqQty}) exceeds available stock (${Number(item.quantity)}) for '${item.sku}'.`)
        }
      }

      const isDirectDispatch = Boolean(transferType === 'INTRA_BRANCH' && dto.directDispatch)

      if (isDirectDispatch) {
        for (const item of items) {
          const dtoItem = dto.items.find(d => d.inventoryItemId === item.id) || dto.items[0]
          const isLoose = item.itemType !== 'JEWELLERY'
          const transferredGross = dtoItem?.grossWeight != null && dtoItem.grossWeight > 0 ? Number(dtoItem.grossWeight) : Number(item.grossWeight)
          const transferredNet = dtoItem?.netWeight != null && dtoItem.netWeight > 0 ? Number(dtoItem.netWeight) : Number(item.netWeight)
          const transferredFine = dtoItem?.fineWeight != null && dtoItem.fineWeight > 0 ? Number(dtoItem.fineWeight) : calculateFineWeight(transferredNet, item.purity)
          const transferredQty = dtoItem?.quantity != null && dtoItem.quantity > 0 ? Number(dtoItem.quantity) : Number(item.quantity)
          const isPartial = isLoose && (transferredGross < Number(item.grossWeight) - 0.0001 || (item.unit === 'PIECE' && transferredQty < Number(item.quantity) - 0.0001))

          if (isPartial) {
            const remGross = Number((Number(item.grossWeight) - transferredGross).toFixed(4))
            const remNet = Number((Number(item.netWeight) - transferredNet).toFixed(4))
            const remFine = Number(Math.max(0, Number(item.fineWeight) - transferredFine).toFixed(4))
            const remQty = item.unit === 'PIECE' ? Math.max(0, Number(item.quantity) - transferredQty) : item.quantity
            const costRatio = Number(item.grossWeight) > 0 ? (transferredGross / Number(item.grossWeight)) : 1
            const transferredCost = Number((Number(item.costPrice) * costRatio).toFixed(2))
            const remCost = Math.max(0, Number((Number(item.costPrice) - transferredCost).toFixed(2)))

            await tx.inventoryItem.update({
              where: { id: item.id },
              data: {
                grossWeight: remGross,
                netWeight: remNet,
                fineWeight: remFine,
                quantity: remQty,
                costPrice: remCost,
                status: 'IN_STOCK',
              },
            })

            if (item.productId) {
              const balance = await tx.stockBalance.findFirst({
                where: { companyId: dto.companyId, warehouseId: source.id, locationId: item.locationId, productId: item.productId },
              })
              if (!balance || balance.quantityAvailable.lessThan(transferredQty) || balance.quantityOnHand.lessThan(transferredQty)) {
                throw new Error(`INSUFFICIENT_STOCK: Source available balance is insufficient for '${item.sku}'.`)
              }
              await tx.stockBalance.update({
                where: { id: balance.id },
                data: {
                  quantityOnHand: { decrement: transferredQty },
                  quantityAvailable: { decrement: transferredQty },
                  totalGrossWeight: { decrement: transferredGross },
                  totalNetWeight: { decrement: transferredNet },
                  totalFineWeight: { decrement: transferredFine },
                  lastMovementAt: new Date(),
                },
              })
            }
          } else {
            const moved = await tx.inventoryItem.updateMany({
              where: { id: item.id, companyId: dto.companyId, warehouseId: source.id, status: 'IN_STOCK' },
              data: { status: 'TRANSFERRED' },
            })
            if (moved.count !== 1) throw new Error(`ITEM_NOT_AVAILABLE: Item '${item.sku}' was changed by another operation.`)

            await tx.tag.updateMany({
              where: { inventoryItemId: item.id },
              data: { status: 'IN_TRANSIT' },
            })

            if (item.productId) {
              const balance = await tx.stockBalance.findFirst({
                where: { companyId: dto.companyId, warehouseId: source.id, locationId: item.locationId, productId: item.productId },
              })
              if (!balance || balance.quantityAvailable.lessThan(item.quantity) || balance.quantityOnHand.lessThan(item.quantity)) {
                throw new Error(`INSUFFICIENT_STOCK: Source available balance is insufficient for '${item.sku}'.`)
              }
              const changed = await tx.stockBalance.updateMany({
                where: { id: balance.id, quantityOnHand: { gte: item.quantity }, quantityAvailable: { gte: item.quantity } },
                data: {
                  quantityOnHand: { decrement: item.quantity },
                  quantityAvailable: { decrement: item.quantity },
                  totalGrossWeight: { decrement: item.grossWeight },
                  totalNetWeight: { decrement: item.netWeight },
                  totalFineWeight: { decrement: item.fineWeight },
                  lastMovementAt: new Date(),
                },
              })
              if (changed.count !== 1) throw new Error(`INSUFFICIENT_STOCK: Source balance changed while dispatching '${item.sku}'.`)
            }
          }
        }

        const transferNumber = `TRF-${randomUUID().slice(0, 8).toUpperCase()}`
        const now = new Date()
        const transfer = await tx.stockTransfer.create({
          data: {
            transferNumber,
            transferType,
            companyId: dto.companyId,
            sourceBranchId: source.branchId,
            sourceWarehouseId: source.id,
            sourceLocationId: dto.sourceLocationId || null,
            destBranchId: destination.branchId,
            destWarehouseId: destination.id,
            destLocationId: dto.destLocationId || null,
            expectedArrivalAt: dto.expectedArrivalAt ? new Date(dto.expectedArrivalAt) : null,
            reason: dto.reason.trim(),
            status: 'TRANSFERRED',
            requestedByUserId: userId,
            approvedByUserId: userId,
            approvedAt: now,
            transferredByUserId: userId,
            transferredAt: now,
            notes: dto.notes?.trim() || null,
            items: {
              create: items.map(item => {
                const dtoItem = dto.items.find(d => d.inventoryItemId === item.id) || dto.items[0]
                const transferredGross = dtoItem?.grossWeight != null && dtoItem.grossWeight > 0 ? Number(dtoItem.grossWeight) : Number(item.grossWeight)
                const transferredNet = dtoItem?.netWeight != null && dtoItem.netWeight > 0 ? Number(dtoItem.netWeight) : Number(item.netWeight)
                const transferredFine = dtoItem?.fineWeight != null && dtoItem.fineWeight > 0 ? Number(dtoItem.fineWeight) : calculateFineWeight(transferredNet, item.purity)
                const transferredQty = dtoItem?.quantity != null && dtoItem.quantity > 0 ? Number(dtoItem.quantity) : Number(item.quantity)
                return {
                  inventoryItemId: item.id,
                  productId: item.productId,
                  quantity: transferredQty,
                  grossWeight: transferredGross,
                  netWeight: transferredNet,
                  fineWeight: transferredFine,
                  status: 'TRANSFERRED',
                }
              }),
            },
          },
          include: transferInclude,
        })

        for (const item of items) {
          const dtoItem = dto.items.find(d => d.inventoryItemId === item.id) || dto.items[0]
          const transferredGross = dtoItem?.grossWeight != null && dtoItem.grossWeight > 0 ? Number(dtoItem.grossWeight) : Number(item.grossWeight)
          const transferredNet = dtoItem?.netWeight != null && dtoItem.netWeight > 0 ? Number(dtoItem.netWeight) : Number(item.netWeight)
          const transferredFine = dtoItem?.fineWeight != null && dtoItem.fineWeight > 0 ? Number(dtoItem.fineWeight) : calculateFineWeight(transferredNet, item.purity)
          const transferredQty = dtoItem?.quantity != null && dtoItem.quantity > 0 ? Number(dtoItem.quantity) : Number(item.quantity)

          await tx.inventoryLedger.create({
            data: {
              movementNumber: `MOV-${randomUUID().slice(0, 10).toUpperCase()}`,
              companyId: dto.companyId,
              branchId: source.branchId,
              sourceWarehouseId: source.id,
              sourceLocationId: item.locationId,
              destWarehouseId: destination.id,
              destLocationId: dto.destLocationId || null,
              inventoryItemId: item.id,
              productId: item.productId,
              quantity: transferredQty,
              unit: item.unit,
              grossWeight: transferredGross,
              netWeight: transferredNet,
              fineWeight: transferredFine,
              movementType: 'TRANSFER_OUT',
              referenceType: 'TRANSFER_ORDER',
              referenceId: transferNumber,
              performedByUserId: userId,
              reason: dto.reason.trim(),
              notes: `Direct intra-branch transfer ${transferNumber} dispatched.`,
            },
          })
        }

        await this.recordTransferAudit(tx, transfer.id, userId, 'STOCK_TRANSFER_DIRECT_DISPATCHED', {
          transferNumber, transferType, sourceWarehouseId: source.id, destWarehouseId: destination.id, reason: dto.reason,
        })

        return transfer as StockTransferRecord
      }

      // Normal requested flow
      for (const item of items) {
        const reserved = await tx.inventoryItem.updateMany({
          where: { id: item.id, companyId: dto.companyId, warehouseId: source.id, status: 'IN_STOCK' },
          data: { status: 'RESERVED' },
        })
        if (reserved.count !== 1) throw new Error(`ITEM_NOT_AVAILABLE: Item '${item.sku}' was changed by another operation.`)
        if (item.productId) {
          const balance = await tx.stockBalance.findFirst({
            where: { companyId: dto.companyId, warehouseId: source.id, locationId: item.locationId, productId: item.productId },
          })
          if (!balance || balance.quantityAvailable.lessThan(item.quantity)) {
            throw new Error(`INSUFFICIENT_STOCK: Source available balance is insufficient for '${item.sku}'.`)
          }
          const changed = await tx.stockBalance.updateMany({
            where: { id: balance.id, quantityAvailable: { gte: item.quantity } },
            data: { quantityReserved: { increment: item.quantity }, quantityAvailable: { decrement: item.quantity }, lastMovementAt: new Date() },
          })
          if (changed.count !== 1) throw new Error(`INSUFFICIENT_STOCK: Source balance changed while reserving '${item.sku}'.`)
        }
      }

      const transferNumber = `TRF-${randomUUID().slice(0, 8).toUpperCase()}`
      const transfer = await tx.stockTransfer.create({
        data: {
          transferNumber,
          transferType,
          companyId: dto.companyId,
          sourceBranchId: source.branchId,
          sourceWarehouseId: source.id,
          sourceLocationId: dto.sourceLocationId || null,
          destBranchId: destination.branchId,
          destWarehouseId: destination.id,
          destLocationId: dto.destLocationId || null,
          expectedArrivalAt: dto.expectedArrivalAt ? new Date(dto.expectedArrivalAt) : null,
          reason: dto.reason.trim(),
          status: 'REQUESTED',
          requestedByUserId: userId,
          notes: dto.notes?.trim() || null,
          items: {
            create: items.map(item => ({
              inventoryItemId: item.id,
              productId: item.productId,
              quantity: item.quantity,
              grossWeight: item.grossWeight,
              netWeight: item.netWeight,
              fineWeight: item.fineWeight,
              status: 'RESERVED',
            })),
          },
        },
        include: transferInclude,
      })
      await this.recordTransferAudit(tx, transfer.id, userId, 'STOCK_TRANSFER_REQUESTED', {
        transferNumber, transferType, sourceWarehouseId: source.id, destWarehouseId: destination.id, reason: dto.reason,
      })
      return transfer as StockTransferRecord
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
  }

  async findEligibleInterBranchTransfers(companyId: string, sourceBranchId?: string): Promise<StockTransferRecord[]> {
    const andConditions: Prisma.StockTransferWhereInput[] = [
      {
        status: { in: ['READY_FOR_DISPATCH', 'APPROVED'] },
        approvedByUserId: { not: null },
      },
    ]

    if (sourceBranchId) {
      andConditions.push({
        OR: [
          { sourceWarehouse: { is: { branchId: sourceBranchId } } },
          { AND: [{ sourceWarehouseId: null }, { sourceBranchId }] },
          { AND: [{ sourceWarehouseId: null }, { destBranchId: sourceBranchId }] },
        ],
      })
    }

    const where: Prisma.StockTransferWhereInput = {
      companyId,
      transferType: 'INTER_BRANCH',
      items: { some: {} },
      transitDispatches: { none: { status: { not: 'CANCELLED' } } },
      AND: andConditions,
    }

    const records = await prisma.stockTransfer.findMany({
      where,
      include: transferInclude,
      orderBy: { updatedAt: 'desc' },
    })

    const branchIds = [...new Set(records.flatMap(r => [
      r.sourceBranchId,
      r.destBranchId,
      r.sourceWarehouse?.branchId,
      r.destWarehouse?.branchId,
    ]).filter(Boolean) as string[])]

    const branchRecords = branchIds.length > 0
      ? await prisma.branch.findMany({
          where: { id: { in: branchIds } },
          select: { id: true, name: true },
        })
      : []
    const branchesById = new Map(branchRecords.map(b => [b.id, b]))

    const userIds = [...new Set(records.flatMap(r => [r.requestedByUserId, r.approvedByUserId]).filter(Boolean) as string[])]
    const userRecords = userIds.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, name: true, email: true },
        })
      : []
    const usersById = new Map(userRecords.map(u => [u.id, u]))

    return records.map(record => ({
      ...record,
      sourceBranch: branchesById.get(record.sourceBranchId ?? '') ?? record.sourceWarehouse?.branch ?? null,
      destBranch: branchesById.get(record.destBranchId ?? '') ?? record.destWarehouse?.branch ?? null,
      requestedByUser: record.requestedByUserId ? usersById.get(record.requestedByUserId) ?? { id: record.requestedByUserId, name: record.requestedByUserId } : null,
      approvedByUser: record.approvedByUserId ? usersById.get(record.approvedByUserId) ?? { id: record.approvedByUserId, name: record.approvedByUserId } : null,
    })) as StockTransferRecord[]
  }

  async findTransfers(
    whereScope: Prisma.StockTransferWhereInput,
    options: {
      page?: number
      limit?: number
      search?: string
      status?: string
      transferType?: 'INTRA_BRANCH' | 'INTER_BRANCH'
      sourceWarehouseId?: string
      destWarehouseId?: string
      sourceBranchId?: string
      destBranchId?: string
      direction?: 'OUTGOING' | 'INCOMING'
      userBranchId?: string | undefined
      from?: Date
      to?: Date
      overdue?: boolean
      category?: 'ALL' | 'READY_MADE' | 'LOOSE'
    } = {},
  ) {
    const page = Math.max(1, options.page || 1)
    const limit = Math.min(100, Math.max(1, options.limit || 25))
    const conditions: Prisma.StockTransferWhereInput[] = [whereScope]
    if (options.category === 'READY_MADE') {
      conditions.push({
        items: {
          some: {
            OR: [
              { inventoryItem: { itemType: 'JEWELLERY' } },
              { product: { productType: 'JEWELLERY' } },
            ],
          },
        },
      })
    } else if (options.category === 'LOOSE') {
      conditions.push({
        items: {
          some: {
            OR: [
              { inventoryItem: { itemType: { in: ['GOLD_BULLION', 'SILVER_BULLION', 'PLATINUM_BULLION', 'RAW_MATERIAL', 'CONSUMABLE', 'DIAMOND', 'GEMSTONE'] } } },
              { product: { productType: { in: ['GOLD_BULLION', 'SILVER_BULLION', 'PLATINUM_BULLION', 'RAW_MATERIAL', 'CONSUMABLE', 'DIAMOND', 'GEMSTONE'] } } },
            ],
          },
        },
      })
    }
    if (options.status) {
      const rawStatuses = options.status.split(',').map(s => s.trim().toUpperCase()).filter(Boolean)
      const expandedStatuses = rawStatuses.flatMap(s => {
        if (s === 'IN_TRANSIT' || s === 'TRANSFERRED') return ['IN_TRANSIT', 'TRANSFERRED']
        if (s === 'APPROVED' || s === 'ACCEPTED') return ['APPROVED', 'ACCEPTED']
        return [s]
      })
      const uniqueStatuses = Array.from(new Set(expandedStatuses))
      if (uniqueStatuses.length === 1 && !options.status.includes(',') && uniqueStatuses[0]) {
        conditions.push({ status: uniqueStatuses[0] })
      } else if (uniqueStatuses.length > 0) {
        conditions.push({ status: { in: uniqueStatuses } })
      }
    }
    if (options.transferType) conditions.push({ transferType: options.transferType })
    if (options.sourceWarehouseId) conditions.push({ sourceWarehouseId: options.sourceWarehouseId })
    if (options.destWarehouseId) conditions.push({ destWarehouseId: options.destWarehouseId })
    if (options.sourceBranchId) conditions.push({ sourceBranchId: options.sourceBranchId })
    if (options.destBranchId) conditions.push({ destBranchId: options.destBranchId })
    if (options.direction === 'OUTGOING' && options.userBranchId) {
      conditions.push({
        sourceBranchId: options.userBranchId,
      })
    }
    if (options.direction === 'INCOMING' && options.userBranchId) {
      conditions.push({
        destBranchId: options.userBranchId,
      })
    }
    if (options.from || options.to) conditions.push({ createdAt: { ...(options.from ? { gte: options.from } : {}), ...(options.to ? { lte: options.to } : {}) } })
    if (options.overdue) conditions.push({ expectedArrivalAt: { lt: new Date() }, status: { in: ['REQUESTED', 'APPROVED', 'ACCEPTED', 'PREPARING', 'READY_FOR_DISPATCH', 'TRANSFERRED', 'IN_TRANSIT'] } })
    if (options.search) conditions.push({
      OR: [
        { transferNumber: { contains: options.search, mode: 'insensitive' } },
        { reason: { contains: options.search, mode: 'insensitive' } },
        { notes: { contains: options.search, mode: 'insensitive' } },
        { sourceWarehouse: { name: { contains: options.search, mode: 'insensitive' } } },
        { destWarehouse: { name: { contains: options.search, mode: 'insensitive' } } },
        { sourceWarehouse: { branch: { name: { contains: options.search, mode: 'insensitive' } } } },
        { destWarehouse: { branch: { name: { contains: options.search, mode: 'insensitive' } } } },
        { items: { some: { inventoryItem: { OR: [
          { sku: { contains: options.search, mode: 'insensitive' } },
          { barcode: { contains: options.search, mode: 'insensitive' } },
          { itemCode: { contains: options.search, mode: 'insensitive' } },
          { name: { contains: options.search, mode: 'insensitive' } },
        ] } } } },
        { items: { some: { product: { OR: [
          { sku: { contains: options.search, mode: 'insensitive' } },
          { name: { contains: options.search, mode: 'insensitive' } },
        ] } } } },
      ],
    })
    const where: Prisma.StockTransferWhereInput = { AND: conditions }
    const [total, records] = await Promise.all([
      prisma.stockTransfer.count({ where }),
      prisma.stockTransfer.findMany({
        where, include: transferInclude, orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit, take: limit,
      }),
    ])
    const branchIds = [...new Set(records.flatMap(r => [r.sourceBranchId, r.destBranchId]).filter((id): id is string => Boolean(id)))]
    const branchRecords = branchIds.length > 0
      ? await prisma.branch.findMany({
          where: { id: { in: branchIds } },
          select: { id: true, name: true },
        })
      : []
    const branchesById = new Map(branchRecords.map(b => [b.id, b]))

    const requestedUsers = await prisma.user.findMany({
      where: { id: { in: [...new Set(records.map(record => record.requestedByUserId))] } },
      select: { id: true, name: true },
    })
    const usersById = new Map(requestedUsers.map(user => [user.id, user]))
    const items = records.map(record => ({
      ...record,
      sourceBranch: branchesById.get(record.sourceBranchId ?? '') ?? null,
      destBranch: branchesById.get(record.destBranchId ?? '') ?? null,
      requestedByUser: usersById.get(record.requestedByUserId) ?? null,
    })) as StockTransferRecord[]
    return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } }
  }

  async getTransfer(id: string, whereScope: Prisma.StockTransferWhereInput = {}): Promise<StockTransferRecord> {
    const record = await prisma.stockTransfer.findFirst({ where: { id, ...whereScope }, include: transferInclude })
    if (!record) throw new Error('TRANSFER_NOT_FOUND')
    const branchIds = [record.sourceBranchId, record.destBranchId].filter((bid): bid is string => Boolean(bid))
    const branchRecords = branchIds.length > 0
      ? await prisma.branch.findMany({
          where: { id: { in: branchIds } },
          select: { id: true, name: true },
        })
      : []
    const branchesById = new Map(branchRecords.map(b => [b.id, b]))
    const enrichedRecord = {
      ...record,
      sourceBranch: branchesById.get(record.sourceBranchId ?? '') ?? null,
      destBranch: branchesById.get(record.destBranchId ?? '') ?? null,
    }
    return this.addTransferAuditTrail(enrichedRecord as StockTransferRecord)
  }

  async getTransferSummary(whereScope: Prisma.StockTransferWhereInput, userBranchId?: string) {
    const [groups, overdue, incomingCount, outgoingCount] = await Promise.all([
      prisma.stockTransfer.groupBy({ by: ['status'], where: whereScope, _count: { _all: true } }),
      prisma.stockTransfer.count({
        where: { AND: [whereScope, { expectedArrivalAt: { lt: new Date() }, status: { in: ['REQUESTED', 'APPROVED', 'ACCEPTED', 'PREPARING', 'READY_FOR_DISPATCH', 'TRANSFERRED', 'IN_TRANSIT'] } }] },
      }),
      userBranchId
        ? prisma.stockTransfer.count({
            where: {
              AND: [
                whereScope,
                { status: 'REQUESTED' },
                {
                  OR: [
                    { destBranchId: userBranchId },
                    { destWarehouse: { branchId: userBranchId } },
                  ],
                },
              ],
            },
          })
        : prisma.stockTransfer.count({
            where: {
              AND: [
                whereScope,
                { status: 'REQUESTED', transferType: 'INTER_BRANCH' },
              ],
            },
          }),
      userBranchId
        ? prisma.stockTransfer.count({
            where: {
              AND: [
                whereScope,
                { status: 'REQUESTED' },
                {
                  OR: [
                    { sourceBranchId: userBranchId },
                    { sourceWarehouse: { branchId: userBranchId } },
                  ],
                },
              ],
            },
          })
        : prisma.stockTransfer.count({
            where: {
              AND: [
                whereScope,
                { status: 'REQUESTED', transferType: 'INTER_BRANCH' },
              ],
            },
          }),
    ])
    const byStatus = Object.fromEntries(groups.map(group => [group.status, group._count._all])) as Record<string, number>
    const requested = byStatus.REQUESTED ?? 0
    const approved = (byStatus.APPROVED ?? 0) + (byStatus.ACCEPTED ?? 0) + (byStatus.PREPARING ?? 0) + (byStatus.READY_FOR_DISPATCH ?? 0)
    const inTransit = (byStatus.TRANSFERRED ?? 0) + (byStatus.IN_TRANSIT ?? 0)
    const received = byStatus.RECEIVED ?? 0
    const rejected = byStatus.REJECTED ?? 0
    const cancelled = byStatus.CANCELLED ?? 0
    const total = requested + approved + inTransit + received + rejected + cancelled
    return {
      total,
      requested,
      incomingRequested: incomingCount,
      outgoingRequested: outgoingCount,
      approved,
      inTransit,
      received,
      rejected,
      cancelled,
      overdue,
    }
  }

  async approveTransfer(
    id: string,
    userId: string,
    whereScope: Prisma.StockTransferWhereInput = {},
    allocation?: ApproveStockTransferDto,
  ): Promise<StockTransferRecord> {
    return prisma.$transaction(async tx => {
      const existing = await tx.stockTransfer.findFirst({
        where: { id, ...whereScope },
        include: { items: { include: { inventoryItem: true, product: true } } },
      })
      if (!existing) throw new Error('TRANSFER_NOT_FOUND')
      if (existing.status !== 'REQUESTED') throw new Error(`TRANSFER_INVALID_STATUS: Cannot approve transfer in ${existing.status} status`)

      const resolvedSourceWarehouseId = allocation?.sourceWarehouseId || existing.sourceWarehouseId
      if (!resolvedSourceWarehouseId) {
        throw new Error('TRANSFER_SOURCE_REQUIRED: A supplying warehouse must be selected.')
      }

      const sourceWarehouse = await tx.warehouse.findFirst({
        where: { id: resolvedSourceWarehouseId, companyId: existing.companyId, status: 'ACTIVE' },
      })
      if (!sourceWarehouse) {
        throw new Error('TRANSFER_SOURCE_INVALID: Supplying warehouse is inactive or does not exist.')
      }
      if (existing.transferType === 'INTER_BRANCH' && existing.destBranchId && sourceWarehouse.branchId && sourceWarehouse.branchId !== existing.destBranchId) {
        throw new Error(`TRANSFER_SOURCE_BRANCH_MISMATCH: Supplying warehouse '${sourceWarehouse.name}' does not belong to the supplying branch.`)
      }

      // Map allocated items if provided
      const allocationMap = new Map<string, string>()
      if (allocation?.items) {
        allocation.items.forEach((alloc, index) => {
          if (alloc.transferItemId) {
            allocationMap.set(alloc.transferItemId, alloc.inventoryItemId)
          } else {
            const itemAtIndex = existing.items[index]
            if (itemAtIndex) {
              allocationMap.set(itemAtIndex.id, alloc.inventoryItemId)
            }
          }
        })
      }

      for (const transferItem of existing.items) {
        const allocatedItemId = allocationMap.get(transferItem.id) || transferItem.inventoryItemId
        if (!allocatedItemId) {
          if (existing.transferType === 'INTER_BRANCH') {
            // For inter-branch transfers, items may be allocated later during the preparation step
            continue
          }
          throw new Error(`ITEM_NOT_ALLOCATED: Transfer line '${transferItem.requestedSku || transferItem.id}' requires an allocated inventory item.`)
        }

        const item = await tx.inventoryItem.findFirst({
          where: { id: allocatedItemId, companyId: existing.companyId },
        })
        if (!item || item.warehouseId !== resolvedSourceWarehouseId) {
          throw new Error(`ITEM_NOT_AVAILABLE: Item '${item?.sku || allocatedItemId}' is not in the supplying warehouse '${sourceWarehouse.name}'.`)
        }

        if (transferItem.status === 'RESERVED') {
          if (item.status !== 'RESERVED') throw new Error(`ITEM_NOT_AVAILABLE: Reservation for '${item.sku}' no longer exists.`)
          continue
        }

        if (item.status !== 'IN_STOCK') {
          throw new Error(`ITEM_NOT_AVAILABLE: Transfer item '${item.sku}' is ${item.status}.`)
        }

        const reserved = await tx.inventoryItem.updateMany({
          where: { id: item.id, warehouseId: resolvedSourceWarehouseId, status: 'IN_STOCK' },
          data: { status: 'RESERVED' },
        })
        if (reserved.count !== 1) throw new Error(`ITEM_NOT_AVAILABLE: Item '${item.sku}' changed before approval.`)

        if (item.productId) {
          const balance = await tx.stockBalance.findFirst({
            where: { companyId: existing.companyId, warehouseId: resolvedSourceWarehouseId, locationId: item.locationId, productId: item.productId },
          })
          if (!balance || balance.quantityAvailable.lessThan(transferItem.quantity)) {
            throw new Error(`INSUFFICIENT_STOCK: Cannot reserve transfer item '${item.sku}'.`)
          }
          const changedBalance = await tx.stockBalance.updateMany({
            where: { id: balance.id, quantityAvailable: { gte: transferItem.quantity } },
            data: {
              quantityReserved: { increment: transferItem.quantity },
              quantityAvailable: { decrement: transferItem.quantity },
              lastMovementAt: new Date(),
            },
          })
          if (changedBalance.count !== 1) throw new Error(`INSUFFICIENT_STOCK: Balance changed while approving '${item.sku}'.`)
        }

        await tx.stockTransferItem.update({
          where: { id: transferItem.id },
          data: {
            inventoryItemId: item.id,
            productId: item.productId || transferItem.productId,
            grossWeight: item.grossWeight,
            netWeight: item.netWeight,
            fineWeight: item.fineWeight,
            status: 'RESERVED',
          },
        })
      }

      const changed = await tx.stockTransfer.updateMany({
        where: { id, status: 'REQUESTED' },
        data: {
          sourceWarehouseId: resolvedSourceWarehouseId,
          sourceLocationId: allocation?.sourceLocationId || existing.sourceLocationId || null,
          status: 'APPROVED',
          approvedByUserId: userId,
          approvedAt: new Date(),
        },
      })
      if (changed.count !== 1) throw new Error('TRANSFER_INVALID_STATUS: Transfer changed before approval.')

      await this.recordTransferAudit(tx, id, userId, 'STOCK_TRANSFER_APPROVED', {
        transferNumber: existing.transferNumber,
        sourceWarehouseId: resolvedSourceWarehouseId,
      })

      return tx.stockTransfer.findUniqueOrThrow({ where: { id }, include: transferInclude }) as Promise<StockTransferRecord>
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
  }

  async allocateTransfer(
    id: string,
    userId: string,
    whereScope: Prisma.StockTransferWhereInput = {},
    allocation: AllocateStockTransferDto,
  ): Promise<StockTransferRecord> {
    return prisma.$transaction(async tx => {
      const existing = await tx.stockTransfer.findFirst({
        where: { id, ...whereScope },
        include: { items: { include: { inventoryItem: true, product: true } } },
      })
      if (!existing) throw new Error('TRANSFER_NOT_FOUND')
      if (!['REQUESTED', 'ACCEPTED', 'APPROVED', 'PREPARING', 'READY_FOR_DISPATCH'].includes(existing.status)) {
        throw new Error(`TRANSFER_INVALID_STATUS: Cannot allocate items for transfer in ${existing.status} status.`)
      }

      const sourceWarehouse = await tx.warehouse.findFirst({
        where: { id: allocation.sourceWarehouseId, companyId: existing.companyId, status: 'ACTIVE' },
      })
      if (!sourceWarehouse) {
        throw new Error('TRANSFER_SOURCE_INVALID: Supplying warehouse is inactive or does not exist.')
      }
      if (existing.transferType === 'INTER_BRANCH' && existing.destBranchId && sourceWarehouse.branchId && sourceWarehouse.branchId !== existing.destBranchId) {
        throw new Error(`TRANSFER_SOURCE_BRANCH_MISMATCH: Supplying warehouse '${sourceWarehouse.name}' does not belong to the supplying branch.`)
      }

      const seenItemIds = new Set<string>()
      const allocatedLineIds = new Set(allocation.items.map(a => a.transferItemId))

      // If supplying warehouse changed, release any previously reserved lines not retained
      if (existing.sourceWarehouseId && existing.sourceWarehouseId !== allocation.sourceWarehouseId) {
        for (const prevLine of existing.items) {
          if (prevLine.status === 'RESERVED' && prevLine.inventoryItemId) {
            await this.releaseSingleItemReservation(tx, existing.companyId, existing.sourceWarehouseId, prevLine)
            if (!allocatedLineIds.has(prevLine.id)) {
              await tx.stockTransferItem.update({
                where: { id: prevLine.id },
                data: { inventoryItemId: null, status: 'PENDING' },
              })
            }
          }
        }
      }

      for (const alloc of allocation.items) {
        if (seenItemIds.has(alloc.inventoryItemId)) {
          throw new Error(`DUPLICATE_ALLOCATION: Item '${alloc.inventoryItemId}' cannot be allocated more than once.`)
        }
        seenItemIds.add(alloc.inventoryItemId)

        const transferItem = existing.items.find(i => i.id === alloc.transferItemId)
        if (!transferItem) {
          throw new Error(`ITEM_NOT_FOUND: Transfer item '${alloc.transferItemId}' does not exist on this transfer.`)
        }

        const item = await tx.inventoryItem.findFirst({
          where: { id: alloc.inventoryItemId, companyId: existing.companyId },
          include: { product: true },
        })
        if (!item || item.warehouseId !== allocation.sourceWarehouseId) {
          throw new Error(`ITEM_NOT_AVAILABLE: Item '${item?.sku || alloc.inventoryItemId}' is not in supplying warehouse '${sourceWarehouse.name}'.`)
        }

        // If item was already reserved for this exact transfer line
        if (transferItem.inventoryItemId === item.id && transferItem.status === 'RESERVED' && item.status === 'RESERVED') {
          continue
        }

        // Release prior reservation if this line previously held a different item
        if (transferItem.inventoryItemId && transferItem.inventoryItemId !== item.id && existing.sourceWarehouseId === allocation.sourceWarehouseId) {
          await this.releaseSingleItemReservation(tx, existing.companyId, existing.sourceWarehouseId, transferItem)
        }

        if (item.status !== 'IN_STOCK') {
          throw new Error(`ITEM_NOT_AVAILABLE: Item '${item.sku}' is ${item.status} and cannot be allocated.`)
        }
        if (item.product && item.product.status !== 'ACTIVE') {
          throw new Error(`INELIGIBLE_ITEM: Product '${item.product.name}' is ${item.product.status} and cannot be allocated.`)
        }
        if (Number(item.quantity) <= 0 && Number(item.grossWeight) <= 0) {
          throw new Error(`INSUFFICIENT_STOCK: Item '${item.sku}' has zero available balance.`)
        }

        // Reserve inventory item
        const reserved = await tx.inventoryItem.updateMany({
          where: { id: item.id, warehouseId: allocation.sourceWarehouseId, status: 'IN_STOCK' },
          data: { status: 'RESERVED' },
        })
        if (reserved.count !== 1) {
          throw new Error(`ITEM_NOT_AVAILABLE: Item '${item.sku}' changed before allocation could complete.`)
        }

        if (item.productId) {
          const balance = await tx.stockBalance.findFirst({
            where: { companyId: existing.companyId, warehouseId: allocation.sourceWarehouseId, locationId: item.locationId, productId: item.productId },
          })
          if (!balance || balance.quantityAvailable.lessThan(transferItem.quantity)) {
            throw new Error(`INSUFFICIENT_STOCK: Cannot reserve transfer item '${item.sku}'.`)
          }
          const changedBalance = await tx.stockBalance.updateMany({
            where: { id: balance.id, quantityAvailable: { gte: transferItem.quantity } },
            data: {
              quantityReserved: { increment: transferItem.quantity },
              quantityAvailable: { decrement: transferItem.quantity },
              lastMovementAt: new Date(),
            },
          })
          if (changedBalance.count !== 1) {
            throw new Error(`INSUFFICIENT_STOCK: Balance changed while allocating '${item.sku}'.`)
          }
        }

        await tx.stockTransferItem.update({
          where: { id: transferItem.id },
          data: {
            inventoryItemId: item.id,
            productId: item.productId || transferItem.productId,
            grossWeight: item.grossWeight,
            netWeight: item.netWeight,
            fineWeight: item.fineWeight,
            status: 'RESERVED',
          },
        })
      }

      await tx.stockTransfer.update({
        where: { id },
        data: {
          sourceWarehouseId: allocation.sourceWarehouseId,
          sourceLocationId: allocation.sourceLocationId || existing.sourceLocationId || null,
          status: 'PREPARING',
        },
      })

      await this.recordTransferAudit(tx, id, userId, 'STOCK_TRANSFER_ALLOCATED', {
        transferNumber: existing.transferNumber,
        sourceWarehouseId: allocation.sourceWarehouseId,
        allocatedCount: allocation.items.length,
      })

      return tx.stockTransfer.findUniqueOrThrow({ where: { id }, include: transferInclude }) as Promise<StockTransferRecord>
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
  }

  async markReadyForDispatch(
    id: string,
    userId: string,
    whereScope: Prisma.StockTransferWhereInput = {},
  ): Promise<StockTransferRecord> {
    return prisma.$transaction(async tx => {
      const existing = await tx.stockTransfer.findFirst({
        where: { id, ...whereScope },
        include: { items: { include: { inventoryItem: true, product: true } } },
      })
      if (!existing) throw new Error('TRANSFER_NOT_FOUND')
      if (!['ACCEPTED', 'APPROVED', 'PREPARING'].includes(existing.status)) {
        throw new Error(`TRANSFER_INVALID_STATUS: Cannot mark transfer as ready for dispatch in ${existing.status} status.`)
      }

      if (!existing.sourceWarehouseId) {
        throw new Error('TRANSFER_SOURCE_REQUIRED: Supplying warehouse must be selected.')
      }

      if (existing.items.length === 0) {
        throw new Error('TRANSFER_EMPTY: Transfer contains no items.')
      }

      // Check if all items are allocated and reserved
      const unallocated = existing.items.filter(i => !i.inventoryItemId || i.status !== 'RESERVED')
      if (unallocated.length > 0) {
        const itemNames = unallocated.map(i => i.requestedSku || i.requestedName || i.id).join(', ')
        throw new Error(`ALLOCATION_INCOMPLETE: Cannot mark ready for dispatch. Unallocated items remaining: ${itemNames}`)
      }

      // Verify that every allocated item actually exists in RESERVED status in source warehouse
      for (const transferItem of existing.items) {
        const item = await tx.inventoryItem.findFirst({
          where: { id: transferItem.inventoryItemId!, warehouseId: existing.sourceWarehouseId, status: 'RESERVED' },
        })
        if (!item) {
          throw new Error(`ITEM_NOT_AVAILABLE: Item '${transferItem.requestedSku || transferItem.inventoryItemId}' is not reserved in warehouse.`)
        }
      }

      await tx.stockTransfer.update({
        where: { id },
        data: {
          status: 'READY_FOR_DISPATCH',
        },
      })

      await this.recordTransferAudit(tx, id, userId, 'STOCK_TRANSFER_READY_FOR_DISPATCH', {
        transferNumber: existing.transferNumber,
      })

      return tx.stockTransfer.findUniqueOrThrow({ where: { id }, include: transferInclude }) as Promise<StockTransferRecord>
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
  }

  async dispatchTransfer(
    id: string,
    userId: string,
    whereScope: Prisma.StockTransferWhereInput = {},
    transitDetails?: InterBranchTransitDispatchInput,
  ): Promise<StockTransferRecord> {
    return prisma.$transaction(async (tx) => {
      const transfer = await tx.stockTransfer.findFirst({
        where: { id, ...whereScope },
        include: { items: { include: { inventoryItem: true } } },
      })
      if (!transfer) throw new Error('TRANSFER_NOT_FOUND')
      if (transfer.transferType === 'INTER_BRANCH' && !transitDetails) {
        throw new Error('INTER_BRANCH_TRANSIT_DETAILS_REQUIRED: Dispatch inter-branch transfers from Transit Dispatches.')
      }
      if (transitDetails && transfer.transferType !== 'INTER_BRANCH') {
        throw new Error('INTER_BRANCH_TRANSIT_ONLY: Transit Dispatches can only be created for inter-branch stock transfers.')
      }
      if (!['READY_FOR_DISPATCH', 'APPROVED', 'ACCEPTED', 'PREPARING'].includes(transfer.status)) {
        throw new Error(`TRANSFER_INVALID_STATUS: Cannot dispatch transfer in ${transfer.status} status. Transfer must be accepted or approved first.`)
      }

      let sourceWarehouseId = transfer.sourceWarehouseId
      if (!sourceWarehouseId && transfer.sourceBranchId) {
        const autoSource = await tx.warehouse.findFirst({
          where: { branchId: transfer.sourceBranchId, companyId: transfer.companyId, status: 'ACTIVE' },
          select: { id: true, branchId: true },
        })
        if (autoSource) {
          sourceWarehouseId = autoSource.id
          await tx.stockTransfer.update({
            where: { id: transfer.id },
            data: { sourceWarehouseId: autoSource.id },
          })
        }
      }
      if (!sourceWarehouseId) {
        throw new Error('TRANSFER_SOURCE_REQUIRED: Supplying warehouse is missing from transfer.')
      }

      const sourceWarehouse = await tx.warehouse.findFirst({
        where: { id: sourceWarehouseId, companyId: transfer.companyId, status: 'ACTIVE' },
        select: { id: true, branchId: true },
      })
      if (!sourceWarehouse) {
        throw new Error('TRANSFER_SOURCE_REQUIRED: Supplying warehouse is missing, inactive, or outside this company.')
      }
      let destinationWarehouse = transfer.destWarehouseId
        ? await tx.warehouse.findFirst({
          where: { id: transfer.destWarehouseId, companyId: transfer.companyId, status: 'ACTIVE' },
          select: { id: true, branchId: true },
        })
        : null

      if (!destinationWarehouse && transfer.destBranchId) {
        const autoDest = await tx.warehouse.findFirst({
          where: { branchId: transfer.destBranchId, companyId: transfer.companyId, status: 'ACTIVE' },
          select: { id: true, branchId: true },
        })
        if (autoDest) {
          destinationWarehouse = autoDest
          await tx.stockTransfer.update({
            where: { id: transfer.id },
            data: { destWarehouseId: autoDest.id },
          })
        }
      }

      if (transitDetails && (
        !sourceWarehouse.branchId ||
        !destinationWarehouse?.branchId ||
        sourceWarehouse.branchId === destinationWarehouse.branchId
      )) {
        throw new Error('INTER_BRANCH_TRANSIT_BRANCHES_INVALID: Transit dispatch requires active warehouses in different branches.')
      }
      if (transitDetails) {
        const existingDispatch = await tx.transitDispatch.findFirst({ where: { stockTransferId: transfer.id } })
        if (existingDispatch) {
          throw new Error('TRANSIT_DISPATCH_EXISTS: This stock transfer already has a transit dispatch.')
        }
      }

      for (const transferItem of transfer.items) {
        let item = transferItem.inventoryItem
        if (!item && transferItem.inventoryItemId) {
          item = await tx.inventoryItem.findFirst({
            where: { id: transferItem.inventoryItemId, companyId: transfer.companyId },
          })
        }
        if (!item && sourceWarehouseId) {
          item = await tx.inventoryItem.findFirst({
            where: {
              warehouseId: sourceWarehouseId,
              companyId: transfer.companyId,
              status: 'IN_STOCK',
              ...(transferItem.productId ? { productId: transferItem.productId } : {}),
              ...(transferItem.requestedSku ? { sku: transferItem.requestedSku } : {}),
            },
          })
          if (item) {
            await tx.stockTransferItem.update({
              where: { id: transferItem.id },
              data: {
                inventoryItemId: item.id,
                productId: item.productId || transferItem.productId,
                grossWeight: item.grossWeight,
                netWeight: item.netWeight,
                fineWeight: item.fineWeight,
              },
            })
          }
        }
        const isLoose = item && item.itemType !== 'JEWELLERY'
        const isPartialLoose = Boolean(isLoose && item && (Number(transferItem.grossWeight) < Number(item.grossWeight) - 0.0001 || (item.unit === 'PIECE' && Number(transferItem.quantity) < Number(item.quantity) - 0.0001)))

        const legacyUnreserved = transferItem.status === 'PENDING' && item?.status === 'IN_STOCK'
        const transferReserved = transferItem.status === 'RESERVED' && item?.status === 'RESERVED'
        if (!item || (!legacyUnreserved && !transferReserved && !isPartialLoose) || item.warehouseId !== sourceWarehouseId) {
          throw new Error(`ITEM_NOT_AVAILABLE: Transfer item '${item?.sku ?? transferItem.id}' is no longer available at source.`)
        }
        const priorStatus = legacyUnreserved ? 'IN_STOCK' : 'RESERVED'

        if (isPartialLoose) {
          const transferredGross = Number(transferItem.grossWeight)
          const transferredNet = Number(transferItem.netWeight)
          const transferredFine = Number(transferItem.fineWeight)
          const transferredQty = Number(transferItem.quantity)
          const remGross = Number((Number(item.grossWeight) - transferredGross).toFixed(4))
          const remNet = Number((Number(item.netWeight) - transferredNet).toFixed(4))
          const remFine = Number(Math.max(0, Number(item.fineWeight) - transferredFine).toFixed(4))
          const remQty = item.unit === 'PIECE' ? Math.max(0, Number(item.quantity) - transferredQty) : item.quantity
          const costRatio = Number(item.grossWeight) > 0 ? (transferredGross / Number(item.grossWeight)) : 1
          const transferredCost = Number((Number(item.costPrice) * costRatio).toFixed(2))
          const remCost = Math.max(0, Number((Number(item.costPrice) - transferredCost).toFixed(2)))

          await tx.inventoryItem.update({
            where: { id: item.id },
            data: {
              grossWeight: remGross,
              netWeight: remNet,
              fineWeight: remFine,
              quantity: remQty,
              costPrice: remCost,
              status: 'IN_STOCK',
            },
          })

          if (transferItem.productId) {
            const balance = await tx.stockBalance.findFirst({
              where: { companyId: transfer.companyId, warehouseId: sourceWarehouseId, locationId: item.locationId, productId: transferItem.productId },
            })
            if (!balance || balance.quantityOnHand.lessThan(transferItem.quantity)) {
              throw new Error(`INSUFFICIENT_STOCK: Source balance is insufficient for '${item.sku}'.`)
            }
            await tx.stockBalance.update({
              where: { id: balance.id },
              data: {
                quantityOnHand: { decrement: transferItem.quantity },
                quantityAvailable: { decrement: transferItem.quantity },
                totalGrossWeight: { decrement: transferItem.grossWeight },
                totalNetWeight: { decrement: transferItem.netWeight },
                totalFineWeight: { decrement: transferItem.fineWeight },
                lastMovementAt: new Date(),
              },
            })
          }
        } else {
          const moved = await tx.inventoryItem.updateMany({ where: { id: item.id, status: priorStatus, warehouseId: sourceWarehouseId }, data: { status: 'TRANSFERRED' } })
          if (moved.count !== 1) throw new Error(`ITEM_NOT_AVAILABLE: Transfer item '${item.sku}' changed during dispatch.`)
          await tx.tag.updateMany({
            where: { inventoryItemId: item.id },
            data: { status: 'IN_TRANSIT' },
          })

          if (transferItem.productId) {
            const balance = await tx.stockBalance.findFirst({
              where: { companyId: transfer.companyId, warehouseId: sourceWarehouseId, locationId: item.locationId, productId: transferItem.productId },
            })
            const balanceAvailable = priorStatus === 'RESERVED' ? balance?.quantityReserved : balance?.quantityAvailable
            if (!balance || !balanceAvailable || balanceAvailable.lessThan(transferItem.quantity) || balance.quantityOnHand.lessThan(transferItem.quantity)) {
              throw new Error(`INSUFFICIENT_STOCK: Source balance is insufficient for '${item.sku}'.`)
            }
            const changed = await tx.stockBalance.updateMany({
              where: {
                id: balance.id,
                ...(priorStatus === 'RESERVED' ? { quantityReserved: { gte: transferItem.quantity } } : { quantityAvailable: { gte: transferItem.quantity } }),
                quantityOnHand: { gte: transferItem.quantity },
              },
              data: {
                ...(priorStatus === 'RESERVED' ? { quantityReserved: { decrement: transferItem.quantity } } : { quantityAvailable: { decrement: transferItem.quantity } }),
                quantityOnHand: { decrement: transferItem.quantity },
                totalGrossWeight: { decrement: transferItem.grossWeight },
                totalNetWeight: { decrement: transferItem.netWeight },
                totalFineWeight: { decrement: transferItem.fineWeight },
                lastMovementAt: new Date(),
              },
            })
            if (changed.count !== 1) throw new Error(`INSUFFICIENT_STOCK: Source balance changed during dispatch for '${item.sku}'.`)
          }
        }
        await tx.stockTransferItem.update({ where: { id: transferItem.id }, data: { status: 'TRANSFERRED' } })
        await tx.inventoryLedger.create({
          data: {
            movementNumber: `MOV-${randomUUID().slice(0, 10).toUpperCase()}`,
            companyId: transfer.companyId,
            branchId: sourceWarehouse.branchId,
            sourceWarehouseId: sourceWarehouseId,
            sourceLocationId: item.locationId,
            destWarehouseId: transfer.destWarehouseId,
            destLocationId: transfer.destLocationId,
            inventoryItemId: item.id,
            productId: transferItem.productId,
            quantity: transferItem.quantity,
            unit: item.unit,
            grossWeight: transferItem.grossWeight,
            netWeight: transferItem.netWeight,
            fineWeight: transferItem.fineWeight,
            movementType: 'TRANSFER_OUT',
            referenceType: 'TRANSFER_ORDER',
            referenceId: transfer.transferNumber,
            performedByUserId: userId,
            reason: transfer.reason || 'Stock transfer dispatch',
            notes: `Transfer ${transfer.transferNumber} dispatched to ${transfer.destWarehouseId}.`,
          },
        })
      }

      const dispatchedAt = transitDetails ? new Date(transitDetails.dispatchedAt) : new Date()
      if (transitDetails && Number.isNaN(dispatchedAt.getTime())) {
        throw new Error('TRANSIT_DETAILS_INVALID: Dispatch date and time is invalid.')
      }
      const nextStatus = transitDetails ? 'IN_TRANSIT' : 'TRANSFERRED'
      const changed = await tx.stockTransfer.updateMany({
        where: { id, status: { in: ['READY_FOR_DISPATCH', 'APPROVED', 'ACCEPTED', 'PREPARING'] } },
        data: { status: nextStatus, transferredByUserId: userId, transferredAt: dispatchedAt },
      })
      if (changed.count !== 1) throw new Error('TRANSFER_INVALID_STATUS: Transfer changed before dispatch.')
      await this.recordTransferAudit(tx, id, userId, 'STOCK_TRANSFER_DISPATCHED', {
        transferNumber: transfer.transferNumber,
        status: nextStatus,
      })

      if (transitDetails && sourceWarehouse.branchId && destinationWarehouse?.branchId && destinationWarehouse.id) {
        const dispatchNumber = `TD-${randomUUID().slice(0, 8).toUpperCase()}`
        const gatePassNo = `GP-${randomUUID().slice(0, 10).toUpperCase()}`
        const actor = await tx.user.findUnique({ where: { id: userId }, select: { id: true, name: true } })
        const dispatch = await tx.transitDispatch.create({
          data: {
            dispatchNumber,
            companyId: transfer.companyId,
            sourceBranchId: sourceWarehouse.branchId,
            destBranchId: destinationWarehouse.branchId,
            sourceWarehouseId: sourceWarehouse.id,
            destWarehouseId: destinationWarehouse.id,
            stockTransferId: transfer.id,
            transferNumber: transfer.transferNumber,
            securitySealNo: transitDetails.securitySealNo.trim(),
            transportMode: transitDetails.transportMode,
            transportReference: transitDetails.transportReference?.trim() || null,
            custodianName: transitDetails.custodianName.trim(),
            vehicleNumber: transitDetails.vehicleNumber?.trim() || null,
            itemCount: transfer.items.length,
            grossWeightGrams: transfer.items.reduce((total, item) => total + Number(item.grossWeight), 0),
            fineWeightGrams: transfer.items.reduce((total, item) => total + Number(item.fineWeight), 0),
            dispatchedAt,
            expectedArrival: transitDetails.expectedArrival ? new Date(transitDetails.expectedArrival) : null,
            status: 'IN_TRANSIT',
            gatePassNo,
            notes: transitDetails.notes?.trim() || null,
            dispatchedByUserId: userId,
            items: {
              create: transfer.items.map(item => ({
                companyId: transfer.companyId,
                stockTransferItemId: item.id,
                inventoryItemId: item.inventoryItemId,
                productId: item.productId,
                sku: item.inventoryItem?.sku || item.requestedSku,
                name: item.inventoryItem?.name || item.requestedName || item.requestedSku || transfer.transferNumber,
                quantity: item.quantity,
                grossWeight: item.grossWeight,
                netWeight: item.netWeight,
                fineWeight: item.fineWeight,
                conditionStatus: 'IN_TRANSIT',
              })),
            },
          },
          include: { items: true },
        })

        await tx.gatePass.create({
          data: {
            gatePassNumber: gatePassNo,
            companyId: transfer.companyId,
            branchId: sourceWarehouse.branchId,
            passType: 'INTER_BRANCH_TRANSFER',
            transitDispatchId: dispatch.id,
            authorizedByUserId: actor?.id ?? null,
            authorizedByName: actor?.name || userId,
            carrierOrPersonName: transitDetails.custodianName.trim(),
            vehicleNumber: transitDetails.vehicleNumber?.trim() || null,
            sealNumber: transitDetails.securitySealNo.trim(),
            itemCount: dispatch.itemCount,
            grossWeightGrams: dispatch.grossWeightGrams,
            validFrom: dispatchedAt,
            validUntil: transitDetails.expectedArrival ? new Date(transitDetails.expectedArrival) : null,
            status: 'ISSUED',
            remarks: transitDetails.notes?.trim() || null,
          },
        })

        await tx.deliveryStatusHistory.create({
          data: {
            companyId: transfer.companyId,
            transitDispatchId: dispatch.id,
            previousStatus: null,
            newStatus: 'IN_TRANSIT',
            changedByUserId: actor?.id ?? null,
            changedByName: actor?.name || userId,
            notes: `Stock transfer ${transfer.transferNumber} dispatched.`,
          },
        })
      }
      return tx.stockTransfer.findUniqueOrThrow({ where: { id }, include: transferInclude }) as Promise<StockTransferRecord>
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
  }

  private async releaseSingleItemReservation(
    tx: Prisma.TransactionClient,
    companyId: string,
    warehouseId: string | null,
    transferItem: { inventoryItemId: string | null; productId: string | null; quantity: Prisma.Decimal; status?: string },
  ) {
    if (!transferItem.inventoryItemId || !warehouseId || transferItem.status !== 'RESERVED') return
    const item = await tx.inventoryItem.findUnique({ where: { id: transferItem.inventoryItemId } })
    if (item && item.status === 'RESERVED' && item.warehouseId === warehouseId) {
      const released = await tx.inventoryItem.updateMany({
        where: { id: item.id, status: 'RESERVED', warehouseId },
        data: { status: 'IN_STOCK' },
      })
      if (released.count === 1 && transferItem.productId) {
        const balance = await tx.stockBalance.findFirst({
          where: { companyId, warehouseId, locationId: item.locationId, productId: transferItem.productId },
        })
        if (balance && balance.quantityReserved.gte(transferItem.quantity)) {
          await tx.stockBalance.updateMany({
            where: { id: balance.id, quantityReserved: { gte: transferItem.quantity } },
            data: {
              quantityReserved: { decrement: transferItem.quantity },
              quantityAvailable: { increment: transferItem.quantity },
              lastMovementAt: new Date(),
            },
          })
        }
      }
    }
  }

  private async releaseTransferReservations(
    tx: Prisma.TransactionClient,
    transfer: {
      id: string
      companyId: string
      sourceWarehouseId: string | null
      items: Array<{ id: string; inventoryItemId: string | null; productId: string | null; quantity: Prisma.Decimal; status?: string }>
    },
    itemStatus: 'REJECTED' | 'CANCELLED',
  ) {
    for (const transferItem of transfer.items) {
      await this.releaseSingleItemReservation(tx, transfer.companyId, transfer.sourceWarehouseId, transferItem)
      await tx.stockTransferItem.update({ where: { id: transferItem.id }, data: { status: itemStatus } })
    }
  }

  async rejectTransfer(id: string, userId: string, reason: string, whereScope: Prisma.StockTransferWhereInput = {}): Promise<StockTransferRecord> {
    return prisma.$transaction(async (tx) => {
      const transfer = await tx.stockTransfer.findFirst({
        where: { id, ...whereScope },
        include: { items: true },
      })
      if (!transfer) throw new Error('TRANSFER_NOT_FOUND')
      if (transfer.status !== 'REQUESTED') throw new Error(`TRANSFER_INVALID_STATUS: Cannot reject transfer in ${transfer.status} status.`)
      await this.releaseTransferReservations(tx, transfer, 'REJECTED')
      const changed = await tx.stockTransfer.updateMany({ where: { id, status: 'REQUESTED' }, data: { status: 'REJECTED', rejectedByUserId: userId, rejectedAt: new Date(), rejectionReason: reason.trim() } })
      if (changed.count !== 1) throw new Error('TRANSFER_INVALID_STATUS: Transfer changed before rejection.')
      await this.recordTransferAudit(tx, id, userId, 'STOCK_TRANSFER_REJECTED', { transferNumber: transfer.transferNumber, reason: reason.trim() })
      return tx.stockTransfer.findUniqueOrThrow({ where: { id }, include: transferInclude }) as Promise<StockTransferRecord>
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
  }

  async cancelTransfer(id: string, userId: string, reason: string, whereScope: Prisma.StockTransferWhereInput = {}): Promise<StockTransferRecord> {
    return prisma.$transaction(async tx => {
      const transfer = await tx.stockTransfer.findFirst({ where: { id, ...whereScope }, include: { items: true } })
      if (!transfer) throw new Error('TRANSFER_NOT_FOUND')
      if (!['REQUESTED', 'ACCEPTED', 'APPROVED', 'PREPARING', 'READY_FOR_DISPATCH'].includes(transfer.status)) {
        throw new Error(`TRANSFER_INVALID_STATUS: Only pre-dispatch transfers can be cancelled; current status is ${transfer.status}.`)
      }
      await this.releaseTransferReservations(tx, transfer, 'CANCELLED')
      const changed = await tx.stockTransfer.updateMany({
        where: { id, status: transfer.status },
        data: { status: 'CANCELLED', cancelledByUserId: userId, cancelledAt: new Date(), cancellationReason: reason.trim() },
      })
      if (changed.count !== 1) throw new Error('TRANSFER_INVALID_STATUS: Transfer changed before cancellation.')
      await this.recordTransferAudit(tx, id, userId, 'STOCK_TRANSFER_CANCELLED', { transferNumber: transfer.transferNumber, reason: reason.trim() })
      return tx.stockTransfer.findUniqueOrThrow({ where: { id }, include: transferInclude }) as Promise<StockTransferRecord>
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
  }

  async receiveTransfer(
    id: string,
    userId: string,
    whereScope: Prisma.StockTransferWhereInput = {},
    receipt?: string | ReceiveStockTransferDto,
  ): Promise<StockTransferRecord> {
    return prisma.$transaction(async (tx) => {
      const receiptData: ReceiveStockTransferDto = typeof receipt === 'string' ? { discrepancyNotes: receipt } : receipt || {}
      const discrepancyNotes = receiptData.discrepancyNotes?.trim() || undefined
      const transfer = await tx.stockTransfer.findFirst({
        where: { id, ...whereScope },
        include: { items: { include: { inventoryItem: true } } },
      })
      if (!transfer) {
        throw new Error('TRANSFER_NOT_FOUND')
      }
      if (!['TRANSFERRED', 'IN_TRANSIT'].includes(transfer.status)) {
        throw new Error(`TRANSFER_INVALID_STATUS: Cannot receive transfer in ${transfer.status} status`)
      }

      const transitDispatch = await tx.transitDispatch.findFirst({
        where: { stockTransferId: transfer.id, companyId: transfer.companyId },
        include: { items: true },
      })
      if (transitDispatch && transitDispatch.status !== 'IN_TRANSIT') {
        throw new Error(`TRANSFER_INVALID_STATUS: Cannot receive a transit dispatch in ${transitDispatch.status} status.`)
      }
      const receiptByItemId = new Map(
        (receiptData.items || []).map(item => [item.transferItemId, item]),
      )
      if (receiptByItemId.size !== (receiptData.items || []).length) {
        throw new Error('TRANSIT_RECEIPT_DUPLICATE_ITEM: Receipt details may only contain each transfer item once.')
      }
      const transferItemIds = new Set(transfer.items.map(item => item.id))
      if ([...receiptByItemId.keys()].some(itemId => !transferItemIds.has(itemId))) {
        throw new Error('TRANSIT_RECEIPT_ITEM_INVALID: Receipt details contain an item outside this stock transfer.')
      }
      const receiptQuantities = transfer.items.map(item => {
        const detail = receiptByItemId.get(item.id)
        const receivedQuantity = detail?.receivedQuantity ?? Number(item.quantity)
        const damagedQuantity = detail?.damagedQuantity ?? 0
        if (
          !Number.isFinite(receivedQuantity) ||
          !Number.isFinite(damagedQuantity) ||
          receivedQuantity < 0 ||
          damagedQuantity < 0 ||
          damagedQuantity > receivedQuantity ||
          receivedQuantity > Number(item.quantity) + 0.0001
        ) {
          throw new Error(`TRANSIT_RECEIPT_QUANTITY_INVALID: Received and damaged quantities are invalid for transfer item '${item.id}'.`)
        }
        return {
          itemId: item.id,
          receivedQuantity,
          damagedQuantity,
          missingQuantity: Math.max(0, Number((Number(item.quantity) - receivedQuantity).toFixed(4))),
        }
      })
      const hasDiscrepancy = receiptQuantities.some(
        item => item.missingQuantity > 0.0001 || item.damagedQuantity > 0.0001,
      )
      if (transitDispatch && hasDiscrepancy && !discrepancyNotes) {
        throw new Error('TRANSIT_RECEIPT_REASON_REQUIRED: Provide a reason when any items are missing or damaged.')
      }

      if (!transfer.sourceWarehouseId) {
        throw new Error('TRANSFER_SOURCE_REQUIRED: Source warehouse is missing from transfer.')
      }
      const sourceWarehouseId = transfer.sourceWarehouseId

      let destWarehouseId = transfer.destWarehouseId
      if (!destWarehouseId) {
        const isInter = transfer.transferType === 'INTER_BRANCH'
        const candidateBranch = isInter ? (transfer.sourceBranchId || transfer.destBranchId) : (transfer.destBranchId || transfer.sourceBranchId)
        if (candidateBranch) {
          const autoDest = await tx.warehouse.findFirst({
            where: { branchId: candidateBranch, companyId: transfer.companyId, status: 'ACTIVE' },
          })
          if (autoDest) {
            destWarehouseId = autoDest.id
            await tx.stockTransfer.update({
              where: { id: transfer.id },
              data: { destWarehouseId: autoDest.id },
            })
          }
        }
      }
      if (!destWarehouseId) {
        throw new Error('TRANSFER_DESTINATION_REQUIRED: Destination warehouse is required to receive stock.')
      }

      const destWarehouse = await tx.warehouse.findUnique({
        where: { id: destWarehouseId },
        select: { id: true, branchId: true },
      })
      const receivingBranchId = destWarehouse?.branchId || transfer.destBranchId || transfer.sourceBranchId

      for (const item of transfer.items) {
        const inventoryItem = item.inventoryItem
        if (!inventoryItem) {
          throw new Error(`ITEM_NOT_AVAILABLE: Missing item data for transfer line '${item.id}'.`)
        }

        const receiptLine = receiptQuantities.find(line => line.itemId === item.id)
        if (!receiptLine) {
          throw new Error(`TRANSIT_RECEIPT_ITEM_INVALID: Receipt details are missing transfer item '${item.id}'.`)
        }
        const expectedQuantity = Number(item.quantity)
        const receivedQuantity = receiptLine.receivedQuantity
        const damagedQuantity = receiptLine.damagedQuantity
        const missingQuantity = receiptLine.missingQuantity
        const receivedRatio = expectedQuantity > 0 ? receivedQuantity / expectedQuantity : 0
        const receivedGrossWeight = new Prisma.Decimal(Number((Number(item.grossWeight) * receivedRatio).toFixed(4)))
        const receivedNetWeight = new Prisma.Decimal(Number((Number(item.netWeight) * receivedRatio).toFixed(4)))
        const receivedFineWeight = new Prisma.Decimal(Number((Number(item.fineWeight) * receivedRatio).toFixed(4)))
        const quarantined = damagedQuantity > 0.0001
        if (transitDispatch) {
          const conditionStatus = missingQuantity > 0.0001 && quarantined
            ? 'MISMATCH'
            : quarantined
              ? 'DAMAGED'
              : missingQuantity > 0.0001
                ? 'MISSING'
                : 'INTACT'
          const itemUpdate = await tx.transitDispatchItem.updateMany({
            where: { transitDispatchId: transitDispatch.id, stockTransferItemId: item.id },
            data: {
              receivedQuantity,
              damagedQuantity,
              missingQuantity,
              conditionStatus,
              ...(discrepancyNotes ? { notes: discrepancyNotes } : {}),
            },
          })
          if (itemUpdate.count !== 1) {
            throw new Error(`TRANSIT_RECEIPT_ITEM_INVALID: Transit dispatch item is missing for transfer item '${item.id}'.`)
          }
        }

        if (receivedQuantity <= 0.0001) {
          if (inventoryItem.status === 'TRANSFERRED' && inventoryItem.warehouseId === sourceWarehouseId) {
            await tx.inventoryItem.updateMany({
              where: { id: inventoryItem.id, status: 'TRANSFERRED', warehouseId: sourceWarehouseId },
              data: { status: 'MISSING' },
            })
            await tx.tag.updateMany({
              where: { inventoryItemId: inventoryItem.id },
              data: { status: 'MISSING' },
            })
          }
          await tx.stockTransferItem.update({ where: { id: item.id }, data: { status: 'RECEIVED' } })
          continue
        }

        const isLoose = inventoryItem.itemType !== 'JEWELLERY'
        const isPartialLoose = isLoose && inventoryItem.status === 'IN_STOCK'

        if (isPartialLoose) {
          // ─── PARTIAL LOOSE STOCK RECEIPT ──────────────────────────────────────────
          // Source item remained IN_STOCK with decremented weights at source.
          // Create new destination InventoryItem for the transferred weight/lot.
          const isBullion = ['GOLD_BULLION', 'SILVER_BULLION', 'PLATINUM_BULLION'].includes(inventoryItem.itemType)
          const barcodePrefix = isBullion ? 'BUL' : 'RAW'
          const counterRow = await tx.$queryRaw<Array<{ lastValue: number }>>`
            INSERT INTO "TagCounter" ("companyId", "prefix", "lastValue", "updatedAt")
            VALUES (${transfer.companyId}, ${barcodePrefix}, 1, CURRENT_TIMESTAMP)
            ON CONFLICT ("companyId", "prefix")
            DO UPDATE SET "lastValue" = "TagCounter"."lastValue" + 1, "updatedAt" = CURRENT_TIMESTAMP
            RETURNING "lastValue"
          `
          const seq = counterRow[0]?.lastValue ?? 1
          let candidateSeq = seq
          let pieceBarcode = `${barcodePrefix}-${String(candidateSeq).padStart(6, '0')}`
          while (await tx.inventoryItem.findFirst({ where: { barcode: pieceBarcode } })) {
            candidateSeq += 1
            pieceBarcode = `${barcodePrefix}-${String(candidateSeq).padStart(6, '0')}`
          }

          const reserved = await reserveItemCode(tx, transfer.companyId, inventoryItem.itemType)
          const itemCode = reserved.itemCode
          const baseSku = inventoryItem.sku.replace(/-BUL-\d+|-RAW-\d+/g, '') || `MAT-${inventoryItem.itemType}`
          let candidateSku = `${baseSku}-${pieceBarcode}`
          while (await tx.inventoryItem.findUnique({ where: { sku: candidateSku } })) {
            candidateSku = `${baseSku}-${pieceBarcode}-${Math.floor(100 + Math.random() * 900)}`
          }

          const trfGross = Number(receivedGrossWeight)
          const srcGross = Number(inventoryItem.grossWeight)
          const trfQty = receivedQuantity
          const srcQty = Number(inventoryItem.quantity)
          let costPrice = 0
          if (srcGross > 0 && trfGross > 0) {
            costPrice = Number(((Number(inventoryItem.costPrice) / srcGross) * trfGross).toFixed(2))
          } else if (srcQty > 0 && trfQty > 0) {
            costPrice = Number(((Number(inventoryItem.costPrice) / srcQty) * trfQty).toFixed(2))
          } else {
            costPrice = Number(Number(inventoryItem.costPrice || 0).toFixed(2))
          }

          const newDestItem = await tx.inventoryItem.create({
            data: {
              companyId: transfer.companyId,
              branchId: receivingBranchId,
              warehouseId: destWarehouseId,
              locationId: transfer.destLocationId || null,
              sku: candidateSku,
              barcode: pieceBarcode,
              itemCode,
              name: inventoryItem.name,
              itemType: inventoryItem.itemType,
              productId: item.productId || inventoryItem.productId || null,
              categoryId: inventoryItem.categoryId || null,
              purity: inventoryItem.purity || null,
              grossWeight: receivedGrossWeight,
              netWeight: receivedNetWeight,
              fineWeight: receivedFineWeight,
              stoneWeight: 0,
              quantity: receivedQuantity,
              unit: inventoryItem.unit,
              costPrice,
              sellingPrice: inventoryItem.sellingPrice,
              status: quarantined ? 'DAMAGED' : 'IN_STOCK',
              batchLot: inventoryItem.batchLot || transfer.transferNumber,
            },
          })

          await tx.stockTransferItem.update({ where: { id: item.id }, data: { status: 'RECEIVED' } })

          await tx.inventoryLedger.create({
            data: {
              movementNumber: `MOV-${randomUUID().slice(0, 10).toUpperCase()}`,
              companyId: transfer.companyId,
              branchId: receivingBranchId,
              sourceWarehouseId: sourceWarehouseId,
              sourceLocationId: inventoryItem.locationId,
              destWarehouseId: destWarehouseId,
              destLocationId: transfer.destLocationId,
              inventoryItemId: newDestItem.id,
              productId: item.productId,
              quantity: receivedQuantity,
              unit: inventoryItem.unit,
              grossWeight: receivedGrossWeight,
              netWeight: receivedNetWeight,
              fineWeight: receivedFineWeight,
              movementType: 'TRANSFER_IN',
              referenceType: 'TRANSFER_ORDER',
              referenceId: transfer.transferNumber,
              performedByUserId: userId,
              reason: transfer.reason || 'Stock transfer receipt',
              ...(discrepancyNotes ? { notes: `Received with notes: ${discrepancyNotes.trim()}` } : {}),
            },
          })
        } else {
          // ─── DISCRETE READY-MADE JEWELLERY OR FULL LOT RECEIPT ────────────────────
          if (inventoryItem.status !== 'TRANSFERRED' || inventoryItem.warehouseId !== sourceWarehouseId) {
            throw new Error(`ITEM_NOT_AVAILABLE: Transfer item '${inventoryItem?.sku ?? item.id}' is not in transit from this source.`)
          }
          const received = await tx.inventoryItem.updateMany({
            where: { id: inventoryItem.id, status: 'TRANSFERRED', warehouseId: sourceWarehouseId },
            data: {
              warehouseId: destWarehouseId,
              branchId: receivingBranchId,
              locationId: transfer.destLocationId,
              quantity: receivedQuantity,
              grossWeight: receivedGrossWeight,
              netWeight: receivedNetWeight,
              fineWeight: receivedFineWeight,
              status: quarantined ? 'DAMAGED' : 'IN_STOCK',
            },
          })
          if (received.count !== 1) throw new Error(`ITEM_NOT_AVAILABLE: Item '${inventoryItem.sku}' changed before receipt.`)

          const destBranch = receivingBranchId ? await tx.branch.findUnique({ where: { id: receivingBranchId }, select: { name: true } }) : null
          const tagUpdateData: Prisma.TagUncheckedUpdateManyInput = { status: quarantined ? 'DAMAGED' : 'IN_STOCK' }
          if (receivingBranchId) tagUpdateData.branchId = receivingBranchId
          if (destBranch?.name) tagUpdateData.branch = destBranch.name
          await tx.tag.updateMany({
            where: { inventoryItemId: inventoryItem.id },
            data: tagUpdateData,
          })

          await tx.stockTransferItem.update({ where: { id: item.id }, data: { status: 'RECEIVED' } })
          const transferOut = await tx.inventoryLedger.findFirst({
            where: { movementType: 'TRANSFER_OUT', referenceType: 'TRANSFER_ORDER', referenceId: transfer.transferNumber, inventoryItemId: inventoryItem.id },
            select: { id: true },
          })
          if (!transferOut) {
            if (item.productId) {
              const sourceBalance = await tx.stockBalance.findFirst({
                where: { companyId: transfer.companyId, warehouseId: sourceWarehouseId, locationId: inventoryItem.locationId, productId: item.productId },
              })
              if (!sourceBalance || sourceBalance.quantityOnHand.lessThan(item.quantity) || sourceBalance.quantityAvailable.lessThan(item.quantity)) {
                throw new Error(`INSUFFICIENT_STOCK: Legacy source balance cannot be reconciled for '${inventoryItem.sku}'.`)
              }
              const reconciled = await tx.stockBalance.updateMany({
                where: { id: sourceBalance.id, quantityOnHand: { gte: item.quantity }, quantityAvailable: { gte: item.quantity } },
                data: {
                  quantityOnHand: { decrement: item.quantity }, quantityAvailable: { decrement: item.quantity },
                  totalGrossWeight: { decrement: item.grossWeight }, totalNetWeight: { decrement: item.netWeight },
                  totalFineWeight: { decrement: item.fineWeight }, lastMovementAt: new Date(),
                },
              })
              if (reconciled.count !== 1) throw new Error(`INSUFFICIENT_STOCK: Legacy source balance changed for '${inventoryItem.sku}'.`)
            }
            await tx.inventoryLedger.create({
              data: {
                movementNumber: `MOV-${randomUUID().slice(0, 10).toUpperCase()}`,
                companyId: transfer.companyId, branchId: transfer.sourceBranchId,
                sourceWarehouseId: sourceWarehouseId, sourceLocationId: inventoryItem.locationId,
                destWarehouseId: destWarehouseId, destLocationId: transfer.destLocationId,
                inventoryItemId: inventoryItem.id, productId: item.productId, quantity: item.quantity, unit: inventoryItem.unit,
                grossWeight: item.grossWeight, netWeight: item.netWeight, fineWeight: item.fineWeight,
                movementType: 'TRANSFER_OUT', referenceType: 'TRANSFER_ORDER', referenceId: transfer.transferNumber,
                performedByUserId: userId, reason: transfer.reason || 'Legacy transfer dispatch reconciliation',
                notes: 'Legacy transfer source movement recorded at receipt to preserve balance and item history.',
              },
            })
          }
          await tx.inventoryLedger.create({
            data: {
              movementNumber: `MOV-${randomUUID().slice(0, 10).toUpperCase()}`,
              companyId: transfer.companyId,
              branchId: receivingBranchId,
              sourceWarehouseId: sourceWarehouseId,
              sourceLocationId: inventoryItem.locationId,
              destWarehouseId: destWarehouseId,
              destLocationId: transfer.destLocationId,
              inventoryItemId: inventoryItem.id,
              productId: item.productId,
              quantity: receivedQuantity,
              unit: inventoryItem.unit,
              grossWeight: receivedGrossWeight,
              netWeight: receivedNetWeight,
              fineWeight: receivedFineWeight,
              movementType: 'TRANSFER_IN',
              referenceType: 'TRANSFER_ORDER',
              referenceId: transfer.transferNumber,
              performedByUserId: userId,
              reason: transfer.reason || 'Stock transfer receipt',
              ...(discrepancyNotes ? { notes: `Received with notes: ${discrepancyNotes.trim()}` } : {}),
            },
          })
        }
        if (item.productId) {
          const balance = await tx.stockBalance.findFirst({
            where: { companyId: transfer.companyId, warehouseId: destWarehouseId, locationId: transfer.destLocationId, productId: item.productId },
          })
          if (balance) {
            await tx.stockBalance.update({ where: { id: balance.id }, data: {
              quantityOnHand: { increment: receivedQuantity },
              quantityAvailable: { increment: quarantined ? 0 : receivedQuantity },
              totalGrossWeight: { increment: receivedGrossWeight },
              totalNetWeight: { increment: receivedNetWeight },
              totalFineWeight: { increment: receivedFineWeight },
              lastMovementAt: new Date(),
            } })
          } else {
            await tx.stockBalance.create({ data: {
              companyId: transfer.companyId, branchId: receivingBranchId, warehouseId: destWarehouseId,
              locationId: transfer.destLocationId, productId: item.productId, quantityOnHand: receivedQuantity,
              quantityAvailable: quarantined ? 0 : receivedQuantity,
              totalGrossWeight: receivedGrossWeight, totalNetWeight: receivedNetWeight,
              totalFineWeight: receivedFineWeight, lastMovementAt: new Date(),
            } })
          }
        }
      }

      const changed = await tx.stockTransfer.updateMany({
        where: { id, status: { in: ['TRANSFERRED', 'IN_TRANSIT'] } },
        data: {
          status: 'RECEIVED',
          receivedByUserId: userId,
          receivedAt: new Date(),
          ...(discrepancyNotes ? { discrepancyNotes: discrepancyNotes.trim() } : {}),
        },
      })
      if (changed.count !== 1) throw new Error('TRANSFER_INVALID_STATUS: Transfer changed before receipt.')
      if (transitDispatch) {
        const dispatchChanged = await tx.transitDispatch.updateMany({
          where: { id: transitDispatch.id, companyId: transfer.companyId, status: 'IN_TRANSIT' },
          data: {
            status: 'DELIVERED',
            receivedAt: new Date(),
            receivingUserId: userId,
            receivingNotes: discrepancyNotes || null,
            discrepancyReported: hasDiscrepancy,
            discrepancyNotes: hasDiscrepancy ? (discrepancyNotes ?? null) : null,
          },
        })
        if (dispatchChanged.count !== 1) {
          throw new Error('TRANSFER_INVALID_STATUS: Transit dispatch changed before receipt was recorded.')
        }
        await tx.gatePass.updateMany({
          where: { transitDispatchId: transitDispatch.id, companyId: transfer.companyId, status: 'ISSUED' },
          data: { status: 'RETURNED', outTime: transitDispatch.dispatchedAt },
        })
        const actor = await tx.user.findUnique({ where: { id: userId }, select: { id: true, name: true } })
        await tx.deliveryStatusHistory.create({
          data: {
            companyId: transfer.companyId,
            transitDispatchId: transitDispatch.id,
            previousStatus: 'IN_TRANSIT',
            newStatus: 'DELIVERED',
            changedByUserId: actor?.id ?? null,
            changedByName: actor?.name || userId,
            notes: hasDiscrepancy ? (discrepancyNotes ?? null) : `Stock transfer ${transfer.transferNumber} received.`,
          },
        })
      }
      await this.recordTransferAudit(tx, id, userId, 'STOCK_TRANSFER_RECEIVED', {
        transferNumber: transfer.transferNumber,
        ...(discrepancyNotes ? { discrepancyNotes } : {}),
        ...(transitDispatch ? { transitDispatchId: transitDispatch.id, discrepancyReported: hasDiscrepancy } : {}),
      })
      return tx.stockTransfer.findUniqueOrThrow({ where: { id }, include: transferInclude }) as Promise<StockTransferRecord>
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
  }

  // ─── Stock Adjustments ────────────────────────────────────────────────────
  async createAdjustment(dto: CreateStockAdjustmentDto, userId: string): Promise<StockAdjustmentRecord> {
    return prisma.$transaction(async (tx) => {
      const adjustmentNumber = `ADJ-${randomUUID().slice(0, 8).toUpperCase()}`
      const movementNumber = `MOV-${randomUUID().slice(0, 10).toUpperCase()}`
      const adjQty = new Prisma.Decimal(dto.quantity !== undefined ? dto.quantity : 0)
      const adjGross = new Prisma.Decimal(dto.grossWeight || 0)
      const adjStone = new Prisma.Decimal(dto.stoneWeight || 0)

      if (adjQty.lessThan(0)) {
        throw new Error('INSUFFICIENT_STOCK: Adjustment quantity cannot be negative.')
      }
      if (adjGross.lessThan(0)) {
        throw new Error('INSUFFICIENT_STOCK: Adjustment gross weight cannot be negative.')
      }
      if (adjStone.lessThan(0)) {
        throw new Error('INSUFFICIENT_STOCK: Adjustment stone weight cannot be negative.')
      }
      if (adjQty.isZero() && adjGross.isZero()) {
        throw new Error('Either adjustment quantity or weight must be greater than 0')
      }

      const movementType = dto.adjustmentType === 'INCREASE' ? 'ADJUSTMENT_IN' : 'ADJUSTMENT_OUT'

      let resolvedCompanyId = dto.companyId
      let resolvedBranchId: string | null = dto.branchId || null
      let resolvedProductId: string | null = dto.productId || null
      let resolvedInventoryItemId: string | null = null
      let resolvedWarehouseId: string | null = null

      let authoritativeGrossWeight = adjGross
      let authoritativeNetWeight = new Prisma.Decimal(0)
      let authoritativeFineWeight = new Prisma.Decimal(0)
      let adjustedItemMeta: { itemType?: string | null; purity?: string | null; name?: string | null } | null = null

      // 1. Verify item if attached
      if (dto.inventoryItemId) {
        const item = await tx.inventoryItem.findUnique({ where: { id: dto.inventoryItemId } })
        if (!item) {
          throw new Error('ITEM_NOT_FOUND')
        }
        adjustedItemMeta = { itemType: item.itemType, purity: item.purity, name: item.name }

        // Cross-tenant protection
        if (item.companyId && resolvedCompanyId && item.companyId !== resolvedCompanyId) {
          throw new Error('ITEM_COMPANY_MISMATCH: Inventory item belongs to another company.')
        }

        // Validate warehouse/product relationship on backend
        if (dto.warehouseId && item.warehouseId && item.warehouseId !== dto.warehouseId) {
          throw new Error('ITEM_WAREHOUSE_MISMATCH: Selected product does not belong to the specified warehouse.')
        }

        // Exclude sold, deleted, inactive, or otherwise ineligible products
        if (item.status === 'SOLD' || item.status === 'TRANSFERRED' || item.status === 'REJECTED') {
          throw new Error(`INELIGIBLE_ITEM: Cannot adjust item with status '${item.status}'.`)
        }

        resolvedInventoryItemId = item.id
        if (item.companyId) resolvedCompanyId = item.companyId
        if (item.branchId) resolvedBranchId = item.branchId
        if (!resolvedProductId && item.productId) resolvedProductId = item.productId
        if (item.warehouseId) resolvedWarehouseId = item.warehouseId

        let newQty = item.quantity
        if (adjQty.greaterThan(0)) {
          if (dto.adjustmentType === 'DECREASE' && item.quantity.lessThan(adjQty)) {
            throw new Error(`INSUFFICIENT_STOCK: Adjustment decrease of ${adjQty} pcs exceeds available item quantity (${item.quantity} pcs).`)
          }
          newQty = dto.adjustmentType === 'INCREASE' ? item.quantity.plus(adjQty) : item.quantity.minus(adjQty)
        }

        let newGross = item.grossWeight
        let newStone = item.stoneWeight

        if (adjGross.greaterThan(0)) {
          if (dto.adjustmentType === 'DECREASE') {
            if (item.grossWeight.lessThan(adjGross)) {
              throw new Error(`INSUFFICIENT_STOCK: Adjustment decrease of ${adjGross.toFixed(3)}g exceeds available item gross weight (${item.grossWeight.toFixed(3)}g).`)
            }
            newGross = item.grossWeight.minus(adjGross)
          } else {
            newGross = item.grossWeight.plus(adjGross)
          }
        }

        if (adjStone.greaterThan(0)) {
          if (dto.adjustmentType === 'DECREASE') {
            if (item.stoneWeight.lessThan(adjStone)) {
              throw new Error(`INSUFFICIENT_STOCK: Stone deduction of ${adjStone.toFixed(3)}g exceeds available item stone weight (${item.stoneWeight.toFixed(3)}g).`)
            }
            newStone = item.stoneWeight.minus(adjStone)
          } else {
            newStone = item.stoneWeight.plus(adjStone)
          }
        }

        // Authoritative recalculation of item Net and Fine weights
        const itemGrossNum = Number(newGross)
        const itemStoneNum = Number(newStone)
        const itemNetNum = Math.max(0, Math.round((itemGrossNum - itemStoneNum) * 1000) / 1000)
        const newNet = new Prisma.Decimal(itemNetNum)

        const itemPurityFactor = getPurityFactor(item.purity)
        const itemFineNum = Math.round(itemNetNum * itemPurityFactor * 10000) / 10000
        const newFine = new Prisma.Decimal(itemFineNum)

        // Authoritative Delta Net & Fine for the adjustment
        const deltaGrossNum = Number(adjGross)
        const deltaStoneNum = Number(adjStone)
        const deltaNetNum = Math.max(0, Math.round((deltaGrossNum - deltaStoneNum) * 1000) / 1000)
        authoritativeNetWeight = new Prisma.Decimal(deltaNetNum)
        const deltaFineNum = Math.round(deltaNetNum * itemPurityFactor * 10000) / 10000
        authoritativeFineWeight = new Prisma.Decimal(deltaFineNum)

        const newStatus = (newQty.isZero() && item.quantity.greaterThan(0)) || (newGross.isZero() && item.grossWeight.greaterThan(0)) ? 'DAMAGED' : 'IN_STOCK'

        await tx.inventoryItem.update({
          where: { id: item.id },
          data: {
            quantity: newQty,
            grossWeight: newGross,
            stoneWeight: newStone,
            netWeight: newNet,
            fineWeight: newFine,
            status: newStatus,
          },
        })

        await tx.tag.updateMany({
          where: { inventoryItemId: item.id },
          data: {
            grossWeight: Number(newGross),
            netWeight: Number(newNet),
            fineWeight: Number(newFine),
            status: newStatus,
          },
        })
      } else {
        // General adjustment without specific inventory item
        const deltaGrossNum = Number(adjGross)
        const deltaStoneNum = Number(adjStone)
        const deltaNetNum = Math.max(0, Math.round((deltaGrossNum - deltaStoneNum) * 1000) / 1000)
        authoritativeNetWeight = new Prisma.Decimal(deltaNetNum)
        const deltaFineNum = Math.round(deltaNetNum * 0.916 * 10000) / 10000
        authoritativeFineWeight = new Prisma.Decimal(deltaFineNum)
      }

      // 2. Resolve warehouse safely (by id or name, or create if needed)
      const rawWhSearch = dto.warehouseId ? dto.warehouseId.replace(/^suggested:/, '').trim() : ''

      if (!resolvedWarehouseId && rawWhSearch) {
        const foundWh = await tx.warehouse.findFirst({
          where: {
            companyId: resolvedCompanyId,
            OR: [
              { id: rawWhSearch },
              { name: { equals: rawWhSearch, mode: 'insensitive' } },
              { name: { contains: rawWhSearch, mode: 'insensitive' } },
            ],
          },
        })
        if (foundWh) {
          resolvedWarehouseId = foundWh.id
          if (!resolvedBranchId && foundWh.branchId) resolvedBranchId = foundWh.branchId
        } else {
          throw new Error('WAREHOUSE_NOT_FOUND: Specified warehouse does not exist or is unauthorized.')
        }
      }

      if (!resolvedWarehouseId && dto.warehouseName) {
        const foundByName = await tx.warehouse.findFirst({
          where: {
            companyId: resolvedCompanyId,
            name: { equals: dto.warehouseName.trim(), mode: 'insensitive' },
          },
        })
        if (foundByName) {
          resolvedWarehouseId = foundByName.id
        }
      }

      if (!resolvedWarehouseId) {
        const existingInCompany = await tx.warehouse.findFirst({
          where: { companyId: resolvedCompanyId },
        })
        if (existingInCompany) {
          resolvedWarehouseId = existingInCompany.id
        } else {
          const whName = dto.warehouseName?.trim() || (rawWhSearch ? rawWhSearch : 'Main Showroom Vault')
          const createdWh = await tx.warehouse.create({
            data: {
              companyId: resolvedCompanyId,
              branchId: resolvedBranchId,
              name: whName,
              code: `WH-${randomUUID().slice(0, 6).toUpperCase()}`,
              type: 'SHOWROOM',
              status: 'ACTIVE',
            },
          })
          resolvedWarehouseId = createdWh.id
        }
      }

      // 3. Verify branch foreign key
      if (resolvedBranchId) {
        const branchRecord = await tx.branch.findFirst({
          where: { id: resolvedBranchId, companyId: resolvedCompanyId },
        })
        if (!branchRecord) {
          resolvedBranchId = null
        }
      }

      // 4. Verify product foreign key
      if (resolvedProductId) {
        const prod = await tx.product.findUnique({
          where: { id: resolvedProductId },
        })
        if (!prod) {
          resolvedProductId = null
        }
      }

      // 5. Verify location foreign key
      let resolvedLocationId: string | null = null
      if (dto.locationId) {
        const loc = await tx.warehouseLocation.findFirst({
          where: { id: dto.locationId, warehouseId: resolvedWarehouseId },
        })
        if (loc) {
          resolvedLocationId = loc.id
        }
      }

      // 6. Record immutable ledger
      const createdAdjLedger = await tx.inventoryLedger.create({
        data: {
          movementNumber,
          companyId: resolvedCompanyId,
          branchId: resolvedBranchId,
          sourceWarehouseId: dto.adjustmentType === 'DECREASE' ? resolvedWarehouseId : null,
          destWarehouseId: dto.adjustmentType === 'INCREASE' ? resolvedWarehouseId : null,
          inventoryItemId: resolvedInventoryItemId,
          productId: resolvedProductId,
          quantity: adjQty,
          grossWeight: authoritativeGrossWeight,
          netWeight: authoritativeNetWeight,
          fineWeight: authoritativeFineWeight,
          movementType,
          referenceType: 'STOCK_ADJUSTMENT',
          referenceId: adjustmentNumber,
          performedByUserId: userId,
          reason: dto.reason.trim(),
          notes: dto.notes?.trim() || null,
        },
      })

      // 7. Update stock balance if product is attached
      if (resolvedProductId) {
        const bal = await tx.stockBalance.findFirst({
          where: {
            companyId: resolvedCompanyId,
            warehouseId: resolvedWarehouseId,
            productId: resolvedProductId,
          },
        })
        if (dto.adjustmentType === 'INCREASE') {
          if (bal) {
            await tx.stockBalance.update({
              where: { id: bal.id },
              data: {
                quantityOnHand: { increment: adjQty },
                quantityAvailable: { increment: adjQty },
                totalGrossWeight: { increment: authoritativeGrossWeight },
                totalNetWeight: { increment: authoritativeNetWeight },
                totalFineWeight: { increment: authoritativeFineWeight },
                lastMovementAt: new Date(),
              },
            })
          } else {
            await tx.stockBalance.create({
              data: {
                companyId: resolvedCompanyId,
                branchId: resolvedBranchId,
                warehouseId: resolvedWarehouseId,
                productId: resolvedProductId,
                quantityOnHand: adjQty,
                quantityAvailable: adjQty,
                totalGrossWeight: authoritativeGrossWeight,
                totalNetWeight: authoritativeNetWeight,
                totalFineWeight: authoritativeFineWeight,
                lastMovementAt: new Date(),
              },
            })
          }
        } else if (bal) {
          await tx.stockBalance.update({
            where: { id: bal.id },
            data: {
              quantityOnHand: { decrement: adjQty },
              quantityAvailable: { decrement: adjQty },
              totalGrossWeight: { decrement: authoritativeGrossWeight },
              totalNetWeight: { decrement: authoritativeNetWeight },
              totalFineWeight: { decrement: authoritativeFineWeight },
              lastMovementAt: new Date(),
            },
          })
        }
      }

      const createdAdj = await tx.stockAdjustment.create({
        data: {
          adjustmentNumber,
          companyId: resolvedCompanyId,
          branchId: resolvedBranchId,
          warehouseId: resolvedWarehouseId,
          locationId: resolvedLocationId,
          inventoryItemId: resolvedInventoryItemId,
          productId: resolvedProductId,
          adjustmentType: dto.adjustmentType,
          quantity: adjQty,
          grossWeight: authoritativeGrossWeight,
          netWeight: authoritativeNetWeight,
          fineWeight: authoritativeFineWeight,
          reason: dto.reason.trim(),
          status: 'APPROVED',
          requestedByUserId: userId,
          approvedByUserId: userId,
          notes: dto.notes?.trim() || null,
        },
        include: adjustmentInclude,
      })

      await this.recordAdjustmentAudit(tx, createdAdj.id, userId, 'STOCK_ADJUSTMENT_CREATED', {
        adjustmentNumber,
        adjustmentType: dto.adjustmentType,
        quantity: Number(adjQty),
        grossWeight: Number(authoritativeGrossWeight),
        netWeight: Number(authoritativeNetWeight),
        fineWeight: Number(authoritativeFineWeight),
        reason: dto.reason.trim(),
        notes: dto.notes?.trim() || null,
        status: 'APPROVED',
      })

      // Automatic Double-Entry Accounting
      const estimatedValue = Number(authoritativeNetWeight) > 0
        ? Number(authoritativeNetWeight) * 7200
        : Number(adjQty) * 5000

      if (estimatedValue > 0) {
        await accountingEngine.postStockAdjustment(
          {
            id: createdAdj.id,
            companyId: resolvedCompanyId,
            branchId: resolvedBranchId,
            adjustmentNumber: createdAdj.adjustmentNumber,
            adjustmentType: dto.adjustmentType === 'INCREASE' ? 'ADD' : 'SUBTRACT',
            itemType: (createdAdj as any).inventoryItem?.itemType || 'GOLD',
            amount: Math.round(estimatedValue),
            reason: dto.reason.trim(),
          },
          tx
        )
      }

      const adjBullionMetal = adjustedItemMeta
        ? resolveBullionMetalType(adjustedItemMeta.itemType, adjustedItemMeta.purity, adjustedItemMeta.name)
        : null
      if (adjBullionMetal && authoritativeNetWeight.greaterThan(0) && tx.metalLedgerReference?.create) {
        const mlrNumber = `MLR-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 6).toUpperCase()}`
        await tx.metalLedgerReference.create({
          data: {
            transactionNumber: mlrNumber,
            companyId: resolvedCompanyId,
            branchId: resolvedBranchId,
            transactionType: 'ADJUSTMENT',
            metalType: adjBullionMetal,
            purity: adjustedItemMeta?.purity || (adjBullionMetal === 'SILVER' ? '999' : adjBullionMetal === 'PLATINUM' ? '950' : '22K'),
            creditWeight: dto.adjustmentType === 'INCREASE' ? authoritativeNetWeight : new Prisma.Decimal(0),
            debitWeight: dto.adjustmentType === 'DECREASE' ? authoritativeNetWeight : new Prisma.Decimal(0),
            fineWeight: authoritativeFineWeight,
            referenceType: 'ADJUSTMENT',
            referenceId: createdAdj.adjustmentNumber,
            inventoryLedgerId: createdAdjLedger.id,
            warehouseId: resolvedWarehouseId,
            notes: dto.notes?.trim() ? `${dto.reason.trim()} | ${dto.notes.trim()}` : dto.reason.trim(),
          },
        })
      }

      return createdAdj
    })
  }

  async updateAdjustment(
    id: string,
    dto: UpdateStockAdjustmentDto,
    userId: string,
    scope?: Prisma.StockAdjustmentWhereInput
  ): Promise<StockAdjustmentRecord> {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.stockAdjustment.findFirst({
        where: {
          id,
          ...(scope || {}),
        },
        include: adjustmentInclude,
      })

      if (!existing) {
        throw new Error('ADJUSTMENT_NOT_FOUND')
      }

      const isWeightOrQtyChanged =
        (dto.quantity !== undefined && !new Prisma.Decimal(dto.quantity).equals(existing.quantity)) ||
        (dto.grossWeight !== undefined && !new Prisma.Decimal(dto.grossWeight).equals(existing.grossWeight)) ||
        (dto.adjustmentType !== undefined && dto.adjustmentType !== existing.adjustmentType)

      if (isWeightOrQtyChanged && existing.inventoryItemId) {
        const item = await tx.inventoryItem.findUnique({
          where: { id: existing.inventoryItemId },
        })

        if (item) {
          // Revert old adjustment effect on item
          let revertedQty = item.quantity
          let revertedGross = item.grossWeight
          let revertedNet = item.netWeight
          let revertedFine = item.fineWeight

          if (existing.adjustmentType === 'INCREASE') {
            revertedQty = item.quantity.minus(existing.quantity)
            revertedGross = item.grossWeight.minus(existing.grossWeight)
            revertedNet = item.netWeight.minus(existing.netWeight)
            revertedFine = item.fineWeight.minus(existing.fineWeight)
          } else {
            revertedQty = item.quantity.plus(existing.quantity)
            revertedGross = item.grossWeight.plus(existing.grossWeight)
            revertedNet = item.netWeight.plus(existing.netWeight)
            revertedFine = item.fineWeight.plus(existing.fineWeight)
          }

          // Apply new target values
          const targetType = dto.adjustmentType || (existing.adjustmentType as 'INCREASE' | 'DECREASE')
          const targetQty = dto.quantity !== undefined ? new Prisma.Decimal(dto.quantity) : existing.quantity
          const targetGross = dto.grossWeight !== undefined ? new Prisma.Decimal(dto.grossWeight) : existing.grossWeight

          let finalQty = revertedQty
          let finalGross = revertedGross

          if (targetType === 'DECREASE') {
            if (revertedQty.lessThan(targetQty) && targetQty.greaterThan(0)) {
              throw new Error('INSUFFICIENT_STOCK: Adjustment decrease exceeds available item quantity')
            }
            if (revertedGross.lessThan(targetGross) && targetGross.greaterThan(0)) {
              throw new Error('INSUFFICIENT_STOCK: Adjustment decrease exceeds available item gross weight')
            }
            finalQty = revertedQty.minus(targetQty)
            finalGross = revertedGross.minus(targetGross)
          } else {
            finalQty = revertedQty.plus(targetQty)
            finalGross = revertedGross.plus(targetGross)
          }

          const targetStone = dto.stoneWeight !== undefined ? new Prisma.Decimal(dto.stoneWeight) : new Prisma.Decimal(0)
          const deltaGrossNum = Number(targetGross)
          const deltaStoneNum = Number(targetStone)
          const deltaNetNum = Math.max(0, Math.round((deltaGrossNum - deltaStoneNum) * 1000) / 1000)
          const purityFactor = getPurityFactor(item.purity)
          const deltaFineNum = Math.round(deltaNetNum * purityFactor * 10000) / 10000
          const targetNet = new Prisma.Decimal(deltaNetNum)
          const targetFine = new Prisma.Decimal(deltaFineNum)

          const itemGrossNum = Number(finalGross)
          const itemStoneNum = Number(item.stoneWeight)
          const itemNetNum = Math.max(0, Math.round((itemGrossNum - itemStoneNum) * 1000) / 1000)
          const finalNet = new Prisma.Decimal(itemNetNum)
          const finalFine = new Prisma.Decimal(Math.round(itemNetNum * purityFactor * 10000) / 10000)

          await tx.inventoryItem.update({
            where: { id: item.id },
            data: {
              quantity: finalQty,
              grossWeight: finalGross,
              netWeight: finalNet,
              fineWeight: finalFine,
              status: (finalQty.isZero() && item.quantity.greaterThan(0)) || (finalGross.isZero() && item.grossWeight.greaterThan(0)) ? 'DAMAGED' : 'IN_STOCK',
            },
          })

          const movementNumber = `MOV-${randomUUID().slice(0, 10).toUpperCase()}`
          await tx.inventoryLedger.create({
            data: {
              movementNumber,
              companyId: existing.companyId,
              branchId: existing.branchId,
              sourceWarehouseId: targetType === 'DECREASE' ? existing.warehouseId : null,
              destWarehouseId: targetType === 'INCREASE' ? existing.warehouseId : null,
              inventoryItemId: existing.inventoryItemId,
              productId: existing.productId,
              quantity: targetQty,
              grossWeight: targetGross,
              netWeight: targetNet,
              fineWeight: targetFine,
              movementType: targetType === 'INCREASE' ? 'ADJUSTMENT_IN' : 'ADJUSTMENT_OUT',
              referenceType: 'STOCK_ADJUSTMENT',
              referenceId: `${existing.adjustmentNumber}-EDIT`,
              performedByUserId: userId,
              reason: `EDITED: ${dto.reason?.trim() || existing.reason}`,
              notes: dto.notes !== undefined ? (dto.notes?.trim() || null) : existing.notes,
            },
          })
        }
      }

      const updated = await tx.stockAdjustment.update({
        where: { id: existing.id },
        data: {
          ...(dto.reason !== undefined ? { reason: dto.reason.trim() } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          ...(dto.adjustmentType !== undefined ? { adjustmentType: dto.adjustmentType } : {}),
          ...(dto.quantity !== undefined ? { quantity: new Prisma.Decimal(dto.quantity) } : {}),
          ...(dto.grossWeight !== undefined ? { grossWeight: new Prisma.Decimal(dto.grossWeight) } : {}),
          ...(dto.netWeight !== undefined ? { netWeight: new Prisma.Decimal(dto.netWeight) } : {}),
          ...(dto.fineWeight !== undefined ? { fineWeight: new Prisma.Decimal(dto.fineWeight) } : {}),
          ...(dto.status === 'APPROVED' ? { approvedByUserId: userId } : {}),
        },
        include: adjustmentInclude,
      })

      const diffs: string[] = []
      if (dto.adjustmentType && dto.adjustmentType !== existing.adjustmentType) {
        diffs.push(`Type: ${existing.adjustmentType} ➔ ${dto.adjustmentType}`)
      }
      if (dto.quantity !== undefined && !new Prisma.Decimal(dto.quantity).equals(existing.quantity)) {
        diffs.push(`Quantity: ${Number(existing.quantity)} ➔ ${Number(dto.quantity)} pcs`)
      }
      if (dto.grossWeight !== undefined && !new Prisma.Decimal(dto.grossWeight).equals(existing.grossWeight)) {
        diffs.push(`Gross Wt: ${Number(existing.grossWeight).toFixed(3)}g ➔ ${Number(dto.grossWeight).toFixed(3)}g`)
      }
      if (dto.reason !== undefined && dto.reason.trim() !== existing.reason) {
        diffs.push(`Reason: "${existing.reason}" ➔ "${dto.reason.trim()}"`)
      }
      if (dto.notes !== undefined && (dto.notes?.trim() || null) !== existing.notes) {
        diffs.push(`Exact changes details updated`)
      }
      if (dto.status !== undefined && dto.status !== existing.status) {
        diffs.push(`Status: ${existing.status} ➔ ${dto.status}`)
      }

      await this.recordAdjustmentAudit(tx, existing.id, userId, 'STOCK_ADJUSTMENT_EDITED', {
        adjustmentNumber: existing.adjustmentNumber,
        previous: {
          adjustmentType: existing.adjustmentType,
          quantity: Number(existing.quantity),
          grossWeight: Number(existing.grossWeight),
          netWeight: Number(existing.netWeight),
          fineWeight: Number(existing.fineWeight),
          reason: existing.reason,
          notes: existing.notes,
          status: existing.status,
        },
        current: {
          adjustmentType: dto.adjustmentType || existing.adjustmentType,
          quantity: dto.quantity !== undefined ? Number(dto.quantity) : Number(existing.quantity),
          grossWeight: dto.grossWeight !== undefined ? Number(dto.grossWeight) : Number(existing.grossWeight),
          netWeight: dto.netWeight !== undefined ? Number(dto.netWeight) : Number(existing.netWeight),
          fineWeight: dto.fineWeight !== undefined ? Number(dto.fineWeight) : Number(existing.fineWeight),
          reason: dto.reason?.trim() || existing.reason,
          notes: dto.notes !== undefined ? (dto.notes?.trim() || null) : existing.notes,
          status: dto.status || existing.status,
        },
        diffs: diffs.length > 0 ? diffs : ['Adjustment details updated'],
      })

      return updated as StockAdjustmentRecord
    })
  }

  private async recordAdjustmentAudit(
    tx: Prisma.TransactionClient,
    adjustmentId: string,
    userId: string,
    action: string,
    details: Record<string, unknown>,
  ) {
    const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true } })
    await tx.securityAuditEvent.create({
      data: {
        userId: user?.id ?? null,
        actor: user?.name || user?.email || userId,
        action,
        targetType: 'StockAdjustment',
        targetId: adjustmentId,
        details: details as Prisma.InputJsonObject,
      },
    })
  }

  async getAdjustmentHistory(
    id: string,
    scope?: Prisma.StockAdjustmentWhereInput
  ): Promise<{
    adjustment: StockAdjustmentRecord
    history: Array<{
      id: string
      action: string
      actor: string
      details: unknown
      createdAt: Date
      user: { id: string; name: string | null; email: string | null } | null
    }>
  }> {
    const adjustment = await prisma.stockAdjustment.findFirst({
      where: {
        id,
        ...(scope || {}),
      },
      include: adjustmentInclude,
    })

    if (!adjustment) {
      throw new Error('ADJUSTMENT_NOT_FOUND')
    }

    const history = await prisma.securityAuditEvent.findMany({
      where: {
        targetType: 'StockAdjustment',
        targetId: id,
      },
      select: {
        id: true,
        action: true,
        actor: true,
        details: true,
        createdAt: true,
        user: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    })

    return {
      adjustment: adjustment as StockAdjustmentRecord,
      history,
    }
  }

  async findAdjustments(
    whereScope: Prisma.StockAdjustmentWhereInput,
    options: { skip?: number | undefined; take?: number | undefined; reason?: string | undefined } = {}
  ): Promise<{ records: StockAdjustmentRecord[]; total: number }> {
    const where: Prisma.StockAdjustmentWhereInput = {
      ...whereScope,
      ...(options.reason ? { reason: { contains: options.reason, mode: 'insensitive' } } : {}),
    }

    const [total, records] = await Promise.all([
      prisma.stockAdjustment.count({ where }),
      prisma.stockAdjustment.findMany({
        where,
        include: adjustmentInclude,
        orderBy: { createdAt: 'desc' },
        ...(options.skip !== undefined ? { skip: options.skip } : {}),
        ...(options.take !== undefined ? { take: options.take } : {}),
      }),
    ])

    return { records, total }
  }

  // ─── Stock Count Sessions ─────────────────────────────────────────────────
  async createCountSession(dto: CreateStockCountSessionDto, userId: string): Promise<StockCountSessionRecord> {
    const sessionNumber = `CNT-${randomUUID().slice(0, 8).toUpperCase()}`

    return prisma.$transaction(async (tx) => {
      // 1. Resolve warehouse strictly scoped to companyId
      const rawWhId = dto.warehouseId ? dto.warehouseId.replace(/^suggested:/, '').trim() : ''
      const rawWhName = dto.warehouseName ? dto.warehouseName.trim() : ''

      if (!rawWhId && !rawWhName) {
        throw new Error('WAREHOUSE_NOT_FOUND: Warehouse ID or Warehouse Name is required.')
      }

      let resolvedWarehouse: Warehouse | null = null

      // If warehouseId was provided, attempt exact ID match scoped to company
      if (rawWhId) {
        const whById = await tx.warehouse.findFirst({
          where: { id: rawWhId, companyId: dto.companyId, status: 'ACTIVE' },
        })
        if (whById) {
          resolvedWarehouse = whById
        } else {
          // If not matching by ID, check if rawWhId was supplied as an exact warehouse name
          const matchesByName = await tx.warehouse.findMany({
            where: {
              companyId: dto.companyId,
              status: 'ACTIVE',
              name: { equals: rawWhId, mode: 'insensitive' },
            },
          })
          if (matchesByName.length > 1) {
            throw new Error(`WAREHOUSE_AMBIGUOUS: Multiple warehouses match name '${rawWhId}'. Please select by exact warehouse ID.`)
          }
          if (matchesByName.length === 1 && matchesByName[0]) {
            resolvedWarehouse = matchesByName[0]
          }
        }
      }

      // If still unresolved and warehouseName was provided, resolve by exact name scoped to company
      if (!resolvedWarehouse && rawWhName) {
        const matchesByName = await tx.warehouse.findMany({
          where: {
            companyId: dto.companyId,
            status: 'ACTIVE',
            name: { equals: rawWhName, mode: 'insensitive' },
          },
        })
        if (matchesByName.length > 1) {
          throw new Error(`WAREHOUSE_AMBIGUOUS: Multiple warehouses match name '${rawWhName}'. Please select by exact warehouse ID.`)
        }
        if (matchesByName.length === 1 && matchesByName[0]) {
          resolvedWarehouse = matchesByName[0]
        }
      }

      if (!resolvedWarehouse) {
        throw new Error('WAREHOUSE_NOT_FOUND: Warehouse not found in this company.')
      }

      // Branch authorization and association
      let resolvedBranchId = dto.branchId || null
      if (resolvedWarehouse.branchId) {
        if (resolvedBranchId && resolvedBranchId !== resolvedWarehouse.branchId) {
          throw new Error('WAREHOUSE_FORBIDDEN: Warehouse does not belong to the specified branch.')
        }
        resolvedBranchId = resolvedWarehouse.branchId
      }

      if (resolvedBranchId) {
        const branchExists = await tx.branch.findFirst({
          where: { id: resolvedBranchId, companyId: dto.companyId },
        })
        if (!branchExists) resolvedBranchId = null
      }

      // 2. Prevent duplicate active sessions on the same warehouse
      const existingActiveSession = await tx.stockCountSession.findFirst({
        where: {
          companyId: dto.companyId,
          warehouseId: resolvedWarehouse.id,
          status: { in: ['DRAFT', 'COUNTING', 'REVIEW', 'IN_PROGRESS'] },
        },
      })
      if (existingActiveSession) {
        throw new Error(`DUPLICATE_ACTIVE_SESSION: An active stock count session (${existingActiveSession.sessionNumber}) already exists for this warehouse.`)
      }

      // 3. Snapshot eligible inventory from the exact resolved warehouse
      let itemsToCreate: Prisma.StockCountItemCreateWithoutSessionInput[] = []
      if (dto.items && dto.items.length > 0) {
        itemsToCreate = dto.items.map((it) => {
          const qty = new Prisma.Decimal(it.countedQuantity)
          const gw = new Prisma.Decimal(it.countedGrossWeight || 0)
          return {
            inventoryItemId: it.inventoryItemId || null,
            productId: it.productId || null,
            locationId: it.locationId || null,
            expectedQuantity: qty,
            expectedGrossWeight: gw,
            countedQuantity: qty,
            countedGrossWeight: gw,
            varianceQuantity: new Prisma.Decimal(0),
            varianceGrossWeight: new Prisma.Decimal(0),
            notes: it.notes?.trim() || null,
          }
        })
      } else {
        // Legitimate countable stock statuses: IN_STOCK, RESERVED, DAMAGED
        // Excluded: SOLD, TRANSFERRED, IN_PRODUCTION, IN_REPAIR, REJECTED, CANCELLED
        // Include items with positive physical quantity OR positive gross weight (e.g. gemstones/bullions)
        const warehouseItems = await tx.inventoryItem.findMany({
          where: {
            companyId: dto.companyId,
            warehouseId: resolvedWarehouse.id,
            status: { in: ['IN_STOCK', 'RESERVED', 'DAMAGED'] },
            OR: [
              { quantity: { gt: 0 } },
              { grossWeight: { gt: 0 } },
            ],
          },
          orderBy: { sku: 'asc' },
        })

        itemsToCreate = warehouseItems.map((item) => {
          const expectedQty = item.quantity.gt(0) ? item.quantity : new Prisma.Decimal(1)
          return {
            inventoryItemId: item.id,
            productId: item.productId,
            locationId: item.locationId,
            expectedQuantity: expectedQty,
            expectedGrossWeight: item.grossWeight,
            countedQuantity: new Prisma.Decimal(0),
            countedGrossWeight: new Prisma.Decimal(0),
            varianceQuantity: expectedQty.negated(),
            varianceGrossWeight: item.grossWeight.negated(),
            status: 'PENDING',
          }
        })
      }

      return tx.stockCountSession.create({
        data: {
          sessionNumber,
          companyId: dto.companyId,
          branchId: resolvedBranchId,
          warehouseId: resolvedWarehouse.id,
          status: 'DRAFT',
          startedByUserId: userId,
          notes: dto.notes?.trim() || null,
          ...(itemsToCreate.length > 0 ? { items: { create: itemsToCreate } } : {}),
        },
        include: countSessionInclude,
      })
    })
  }

  async findCountSessions(
    whereScope: Prisma.StockCountSessionWhereInput,
    options: { skip?: number | undefined; take?: number | undefined; status?: string | undefined } = {}
  ): Promise<{ records: StockCountSessionRecord[]; total: number }> {
    const where: Prisma.StockCountSessionWhereInput = {
      ...whereScope,
      ...(options.status ? { status: options.status } : {}),
    }

    const [total, records] = await Promise.all([
      prisma.stockCountSession.count({ where }),
      prisma.stockCountSession.findMany({
        where,
        include: countSessionInclude,
        orderBy: { createdAt: 'desc' },
        ...(options.skip !== undefined ? { skip: options.skip } : {}),
        ...(options.take !== undefined ? { take: options.take } : {}),
      }),
    ])

    return { records, total }
  }

  async findCountSessionById(
    id: string,
    whereScope: Prisma.StockCountSessionWhereInput = {}
  ): Promise<StockCountSessionRecord | null> {
    return prisma.stockCountSession.findFirst({
      where: { id, ...whereScope },
      include: countSessionInclude,
    })
  }

  async searchCountItem(
    sessionId: string,
    identifier: string,
    whereScope: Prisma.StockCountSessionWhereInput = {}
  ): Promise<StockCountSearchResult> {
    const session = await prisma.stockCountSession.findFirst({
      where: { id: sessionId, ...whereScope },
      include: countSessionInclude,
    })
    if (!session) {
      throw new Error('SESSION_NOT_FOUND')
    }

    const trimmed = (identifier || '').trim()
    if (!trimmed) {
      throw new Error('SEARCH_QUERY_REQUIRED')
    }
    const q = trimmed.toLowerCase()

    // 1. Check if item exists in session items snapshot (exact match on barcode, SKU, or itemCode)
    const matchedSessionItem = session.items.find((it) => {
      const sku = (it.inventoryItem?.sku || '').trim().toLowerCase()
      const barcode = (it.inventoryItem?.barcode || '').trim().toLowerCase()
      const itemCode = (it.inventoryItem?.itemCode || '').trim().toLowerCase()
      const prodSku = (it.product?.sku || '').trim().toLowerCase()
      return sku === q || barcode === q || itemCode === q || prodSku === q
    })

    if (matchedSessionItem) {
      return {
        status: 'FOUND_IN_SESSION',
        sessionItem: matchedSessionItem,
        inventoryItem: (matchedSessionItem.inventoryItem as any) || null,
        warehouse: session.warehouse || null,
        message: 'Item found in audit session snapshot.',
      }
    }

    // 2. Query company inventory for the item by barcode, SKU, or itemCode
    const invItem = await prisma.inventoryItem.findFirst({
      where: {
        companyId: session.companyId,
        OR: [
          { sku: { equals: trimmed, mode: 'insensitive' } },
          { barcode: { equals: trimmed, mode: 'insensitive' } },
          { itemCode: { equals: trimmed, mode: 'insensitive' } },
        ],
      },
      include: itemInclude,
    })

    if (!invItem) {
      return {
        status: 'NOT_FOUND',
        sessionItem: null,
        inventoryItem: null,
        warehouse: null,
        message: `Item code '${trimmed}' does not exist in inventory anywhere in company.`,
      }
    }

    if (invItem.warehouseId !== session.warehouseId) {
      return {
        status: 'DIFFERENT_WAREHOUSE',
        sessionItem: null,
        inventoryItem: invItem,
        warehouse: invItem.warehouse || null,
        message: `Item '${invItem.sku || trimmed}' belongs to '${invItem.warehouse?.name || 'another warehouse'}', not this audit session warehouse.`,
      }
    }

    // Same warehouse, but not in snapshot
    return {
      status: 'NOT_IN_SNAPSHOT',
      sessionItem: null,
      inventoryItem: invItem,
      warehouse: invItem.warehouse || session.warehouse || null,
      message: `Item '${invItem.sku || trimmed}' belongs to this warehouse (${session.warehouse?.name || 'current'}), but was not included in this audit snapshot (${invItem.status}).`,
    }
  }

  async updateCountItem(
    sessionId: string,
    itemId: string,
    dto: UpdateStockCountItemDto,
    whereScope: Prisma.StockCountSessionWhereInput = {}
  ): Promise<StockCountSessionRecord> {
    const session = await prisma.stockCountSession.findFirst({
      where: { id: sessionId, ...whereScope },
      include: { items: true },
    })
    if (!session) {
      throw new Error('SESSION_NOT_FOUND')
    }

    if (session.status === 'APPROVED' || session.status === 'ADJUSTED') {
      throw new Error('CANNOT_MODIFY_APPROVED_SESSION: Cannot record counts for an approved or finalized audit session.')
    }

    const targetItem = session.items.find((i) => i.id === itemId)
    if (!targetItem) {
      throw new Error('ITEM_NOT_FOUND')
    }

    const countedQty = new Prisma.Decimal(dto.countedQuantity)
    const countedGrossWeight =
      dto.countedGrossWeight !== undefined
        ? new Prisma.Decimal(dto.countedGrossWeight)
        : targetItem.countedGrossWeight
    const varianceQty = countedQty.minus(targetItem.expectedQuantity)
    const varianceGrossWeight = countedGrossWeight.minus(targetItem.expectedGrossWeight)

    return prisma.$transaction(async (tx) => {
      await tx.stockCountItem.update({
        where: { id: itemId },
        data: {
          countedQuantity: countedQty,
          countedGrossWeight,
          varianceQuantity: varianceQty,
          varianceGrossWeight,
          status: 'VERIFIED',
          notes: dto.notes !== undefined ? dto.notes?.trim() || null : targetItem.notes,
        },
      })

      // Fetch all items for this session to determine progress and state transition
      const allItems = await tx.stockCountItem.findMany({
        where: { sessionId },
      })
      const allVerified = allItems.length > 0 && allItems.every((it) => it.status === 'VERIFIED')
      const nextSessionStatus = allVerified ? 'REVIEW' : 'COUNTING'

      await tx.stockCountSession.update({
        where: { id: sessionId },
        data: {
          status: nextSessionStatus,
        },
      })

      return tx.stockCountSession.findUniqueOrThrow({
        where: { id: sessionId },
        include: countSessionInclude,
      })
    })
  }

  async approveCountSession(
    id: string,
    userId: string,
    whereScope: Prisma.StockCountSessionWhereInput = {}
  ): Promise<StockCountSessionRecord> {
    const existing = await prisma.stockCountSession.findFirst({
      where: { id, ...whereScope },
      include: { items: true },
    })
    if (!existing) {
      throw new Error('SESSION_NOT_FOUND')
    }

    if (existing.status === 'APPROVED') {
      throw new Error('SESSION_ALREADY_APPROVED: This stock count session is already approved.')
    }

    // Require all items to be counted before approval
    if (existing.items.length > 0) {
      const uncounted = existing.items.filter((i) => i.status === 'PENDING')
      if (uncounted.length > 0) {
        throw new Error(
          `CANNOT_APPROVE_INCOMPLETE: Cannot approve session with ${uncounted.length} uncounted item(s). All items must be counted before approval.`
        )
      }
    }

    return prisma.stockCountSession.update({
      where: { id },
      data: {
        status: 'APPROVED',
        approvedByUserId: userId,
      },
      include: countSessionInclude,
    })
  }

  async reopenCountSession(
    id: string,
    userId: string,
    notes?: string,
    whereScope: Prisma.StockCountSessionWhereInput = {}
  ): Promise<StockCountSessionRecord> {
    const existing = await prisma.stockCountSession.findFirst({
      where: { id, ...whereScope },
      include: { items: true },
    })
    if (!existing) {
      throw new Error('SESSION_NOT_FOUND')
    }

    const allVerified = existing.items.length > 0 && existing.items.every((it) => it.status === 'VERIFIED')
    const anyVerified = existing.items.some((it) => it.status === 'VERIFIED')
    const reopenedStatus = allVerified ? 'REVIEW' : anyVerified ? 'COUNTING' : 'DRAFT'
    const timestamp = new Date().toISOString()
    const auditNote = `[Reopened on ${timestamp} by user ${userId}${notes ? `: ${notes.trim()}` : ''}]`
    const updatedNotes = existing.notes ? `${existing.notes}\n${auditNote}` : auditNote

    return prisma.stockCountSession.update({
      where: { id },
      data: {
        status: reopenedStatus,
        notes: updatedNotes,
      },
      include: countSessionInclude,
    })
  }

  // ─── Stock Balances & Ledgers ─────────────────────────────────────────────
  async findStockBalances(whereScope: Prisma.StockBalanceWhereInput): Promise<StockBalanceRecord[]> {
    return prisma.stockBalance.findMany({
      where: whereScope,
      include: balanceInclude,
      orderBy: [{ product: { name: 'asc' } }],
    })
  }

  async findLedgerMovements(
    whereScope: Prisma.InventoryLedgerWhereInput,
    options: {
      skip?: number | undefined
      take?: number | undefined
      movementType?: string | undefined
      warehouseId?: string | undefined
      metalType?: string | undefined
      search?: string | undefined
    } = {}
  ): Promise<{ records: InventoryLedgerRecord[]; total: number }> {
    const movementTypeAliases: Record<string, string[]> = {
      PURCHASE_RECEIPT: ['PURCHASE_RECEIPT', 'RECEIPT'],
      RECEIPT: ['PURCHASE_RECEIPT', 'RECEIPT'],
      PURCHASE_RETURN: ['PURCHASE_RETURN'],
      MATERIAL_ISSUE: ['MATERIAL_ISSUE', 'PRODUCTION_ISSUE', 'ISSUE'],
      PRODUCTION_ISSUE: ['MATERIAL_ISSUE', 'PRODUCTION_ISSUE', 'ISSUE'],
      ISSUE: ['MATERIAL_ISSUE', 'PRODUCTION_ISSUE', 'ISSUE'],
      MANUFACTURING_RECEIPT: ['MANUFACTURING_RECEIPT', 'PRODUCTION_OUTPUT'],
      PRODUCTION_OUTPUT: ['MANUFACTURING_RECEIPT', 'PRODUCTION_OUTPUT'],
      MANUFACTURING_CONSUMPTION: ['MANUFACTURING_CONSUMPTION', 'PRODUCTION_RETURN'],
      PRODUCTION_RETURN: ['MANUFACTURING_CONSUMPTION', 'PRODUCTION_RETURN'],
      KARIGAR_RETURN: ['KARIGAR_RETURN', 'METAL_RETURN', 'PRODUCTION_RETURN'],
      REFINING_RETURN: ['REFINING_RETURN', 'RECEIPT'],
      SALES: ['SALES', 'SALE'],
      SALE: ['SALES', 'SALE'],
      SALES_RETURN: ['SALES_RETURN', 'SALE_RETURN'],
      SALE_RETURN: ['SALES_RETURN', 'SALE_RETURN'],
      BRANCH_TRANSFER: ['BRANCH_TRANSFER', 'TRANSFER_IN', 'TRANSFER_OUT', 'TRANSFER'],
      TRANSFER: ['BRANCH_TRANSFER', 'TRANSFER_IN', 'TRANSFER_OUT', 'TRANSFER'],
      STOCK_ADJUSTMENT: ['STOCK_ADJUSTMENT', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'ADJUSTMENT'],
      ADJUSTMENT: ['STOCK_ADJUSTMENT', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'ADJUSTMENT'],
      OPENING_STOCK: ['OPENING_STOCK', 'OPENING_BALANCE'],
    }

    const andConditions: Prisma.InventoryLedgerWhereInput[] = []

    if (options.movementType && options.movementType.toUpperCase() !== 'ALL') {
      const mtUpper = options.movementType.toUpperCase()
      if (mtUpper === 'MELTING') {
        andConditions.push({ referenceType: { in: ['STOCK_MELTING', 'METAL_MELTING'] } })
      } else if (mtUpper === 'REFINING') {
        andConditions.push({
          referenceType: {
            in: ['STOCK_REFINING', 'METAL_REFINING', 'METAL_REFINING_DISPATCH', 'METAL_REFINING_RETURN', 'REFINING'],
          },
        })
      } else if (mtUpper === 'METAL_RETURN') {
        andConditions.push({
          OR: [
            { movementType: { in: ['METAL_RETURN', 'KARIGAR_RETURN', 'PRODUCTION_RETURN', 'REFINING_RETURN'] } },
            { referenceType: 'METAL_RETURN' },
          ],
        })
      } else {
        const aliasList = movementTypeAliases[mtUpper]
        if (aliasList && aliasList.length > 0) {
          andConditions.push({ movementType: { in: aliasList } })
        } else {
          andConditions.push({ movementType: options.movementType })
        }
      }
    }

    if (options.warehouseId && options.warehouseId !== 'ALL') {
      andConditions.push({
        OR: [{ sourceWarehouseId: options.warehouseId }, { destWarehouseId: options.warehouseId }],
      })
    }

    if (options.metalType && options.metalType.toUpperCase() !== 'ALL') {
      const mUpper = options.metalType.toUpperCase()
      if (mUpper === 'METALS' || mUpper === 'METALS_ONLY') {
        andConditions.push({
          OR: [
            {
              referenceType: {
                in: [
                  'METAL_RECEIPT',
                  'METAL_ISSUE',
                  'METAL_RETURN',
                  'STOCK_MELTING',
                  'METAL_MELTING',
                  'STOCK_REFINING',
                  'METAL_REFINING',
                  'METAL_REFINING_DISPATCH',
                  'METAL_REFINING_RETURN',
                  'OLD_GOLD_BUYBACK',
                  'JEWELLERY_EXCHANGE',
                ],
              },
            },
            { movementType: { in: ['METAL_RETURN', 'KARIGAR_RETURN', 'PRODUCTION_RETURN', 'REFINING_RETURN'] } },
            { metalLedgerReferences: { some: {} } },
            {
              inventoryItem: {
                itemType: {
                  in: [
                    'GOLD_BULLION',
                    'SILVER_BULLION',
                    'PLATINUM_BULLION',
                    'RAW_MATERIAL',
                    'CUSTOMER_CUSTODY_METAL',
                    'GOLD',
                    'SILVER',
                    'PLATINUM',
                    'BULLION',
                  ],
                },
              },
            },
            { product: { metalType: { in: ['GOLD', 'SILVER', 'PLATINUM'] } } },
          ],
        })
      } else {
        andConditions.push({
          OR: [
            { metalLedgerReferences: { some: { metalType: { equals: mUpper, mode: 'insensitive' } } } },
            { product: { metalType: { equals: mUpper, mode: 'insensitive' } } },
            { inventoryItem: { itemType: { contains: mUpper, mode: 'insensitive' } } },
            { inventoryItem: { metadata: { path: ['metalType'], equals: mUpper } } },
          ],
        })
      }
    }

    if (options.search && options.search.trim()) {
      const q = options.search.trim()
      andConditions.push({
        OR: [
          { movementNumber: { contains: q, mode: 'insensitive' } },
          { referenceType: { contains: q, mode: 'insensitive' } },
          { referenceId: { contains: q, mode: 'insensitive' } },
          { batchLot: { contains: q, mode: 'insensitive' } },
          { reason: { contains: q, mode: 'insensitive' } },
          { notes: { contains: q, mode: 'insensitive' } },
          { inventoryItem: { name: { contains: q, mode: 'insensitive' } } },
          { inventoryItem: { sku: { contains: q, mode: 'insensitive' } } },
          { inventoryItem: { itemCode: { contains: q, mode: 'insensitive' } } },
          { inventoryItem: { purity: { contains: q, mode: 'insensitive' } } },
          { product: { name: { contains: q, mode: 'insensitive' } } },
          { product: { sku: { contains: q, mode: 'insensitive' } } },
          { metalLedgerReferences: { some: { transactionNumber: { contains: q, mode: 'insensitive' } } } },
        ],
      })
    }

    const where: Prisma.InventoryLedgerWhereInput = {
      ...whereScope,
      ...(andConditions.length > 0 ? { AND: andConditions } : {}),
    }

    const [total, rawRecords] = await Promise.all([
      prisma.inventoryLedger.count({ where }),
      prisma.inventoryLedger.findMany({
        where,
        include: ledgerInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        ...(options.skip !== undefined ? { skip: options.skip } : {}),
        ...(options.take !== undefined ? { take: options.take } : {}),
      }),
    ])

    const warehouseIds = Array.from(
      new Set(
        rawRecords
          .flatMap((r) => [r.sourceWarehouseId, r.destWarehouseId])
          .filter((id): id is string => Boolean(id))
      )
    )
    const collectIds = (refTypes: string[]) =>
      Array.from(
        new Set(
          rawRecords
            .filter((r) => r.referenceType && refTypes.includes(r.referenceType) && r.referenceId)
            .map((r) => r.referenceId as string)
        )
      )

    const meltingIds = collectIds(['STOCK_MELTING', 'METAL_MELTING', 'STOCK_MELTING_RECLASSIFY', 'STOCK_MELTING_ALLOY'])
    const refiningIds = collectIds(['STOCK_REFINING', 'METAL_REFINING', 'METAL_REFINING_DISPATCH', 'METAL_REFINING_RETURN'])
    const receiptIds = collectIds(['METAL_RECEIPT'])
    const issueIds = collectIds(['METAL_ISSUE'])

    const [warehouses, meltings, refinings, receipts, issues] = await Promise.all([
      warehouseIds.length > 0 && prisma.warehouse?.findMany
        ? prisma.warehouse.findMany({ where: { id: { in: warehouseIds } }, select: { id: true, name: true } })
        : Promise.resolve([]),
      meltingIds.length > 0 && prisma.metalMelting?.findMany
        ? prisma.metalMelting.findMany({
            where: { id: { in: meltingIds } },
            select: {
              id: true,
              meltingNumber: true,
              metalType: true,
              inputPurity: true,
              outputPurity: true,
              wastageWeight: true,
              meltingLossWeight: true,
              recoveryPercentage: true,
              operatorName: true,
            },
          })
        : Promise.resolve([]),
      refiningIds.length > 0 && prisma.metalRefining?.findMany
        ? prisma.metalRefining.findMany({
            where: { id: { in: refiningIds } },
            select: {
              id: true,
              refiningNumber: true,
              metalType: true,
              inputPurity: true,
              targetPurity: true,
              refiningLossWeight: true,
              physicalWeightDiff: true,
              recoveryPercentage: true,
              refinerVendorName: true,
            },
          })
        : Promise.resolve([]),
      receiptIds.length > 0 && prisma.metalReceipt?.findMany
        ? prisma.metalReceipt.findMany({
            where: { id: { in: receiptIds } },
            select: {
              id: true,
              receiptNumber: true,
              metalType: true,
              purity: true,
              supplier: { select: { name: true } },
            },
          })
        : Promise.resolve([]),
      issueIds.length > 0 && prisma.metalIssue?.findMany
        ? prisma.metalIssue.findMany({
            where: { id: { in: issueIds } },
            select: {
              id: true,
              issueNumber: true,
              metalType: true,
              purity: true,
              destination: true,
              recipientName: true,
            },
          })
        : Promise.resolve([]),
    ])

    const whMap = new Map(warehouses.map((w) => [w.id, w]))
    const meltMap = new Map(meltings.map((m) => [m.id, m]))
    const refMap = new Map(refinings.map((rf) => [rf.id, rf]))
    const rcpMap = new Map(receipts.map((rc) => [rc.id, rc]))
    const issMap = new Map(issues.map((is) => [is.id, is]))

    const records: InventoryLedgerRecord[] = rawRecords.map((r) => {
      const itemMeta = ((r.inventoryItem as any)?.metadata as Record<string, unknown> | null) ?? {}
      const mlrFirst = r.metalLedgerReferences?.[0]
      const melt = r.referenceId ? meltMap.get(r.referenceId) : undefined
      const refBatch = r.referenceId ? refMap.get(r.referenceId) : undefined
      const rcp = r.referenceId ? rcpMap.get(r.referenceId) : undefined
      const iss = r.referenceId ? issMap.get(r.referenceId) : undefined

      const inferredMetal =
        mlrFirst?.metalType ||
        melt?.metalType ||
        refBatch?.metalType ||
        rcp?.metalType ||
        iss?.metalType ||
        (typeof itemMeta.metalType === 'string' ? itemMeta.metalType : null) ||
        r.product?.metalType ||
        resolveBullionMetalType(r.inventoryItem?.itemType, r.inventoryItem?.purity, r.inventoryItem?.name) ||
        null

      const purity =
        mlrFirst?.purity ||
        (r.movementType === 'ISSUE' ? melt?.inputPurity || refBatch?.inputPurity : melt?.outputPurity || refBatch?.targetPurity) ||
        rcp?.purity ||
        iss?.purity ||
        r.inventoryItem?.purity ||
        r.product?.purity ||
        (typeof itemMeta.purity === 'string' ? itemMeta.purity : null) ||
        null

      const wastageWeight =
        Number(itemMeta.wastageWeight ?? melt?.wastageWeight ?? 0) || 0
      const lossWeight =
        Number(melt?.meltingLossWeight ?? refBatch?.refiningLossWeight ?? itemMeta.lossWeight ?? itemMeta.refiningLossWeight ?? 0) || 0
      const recoveryPercentage =
        melt?.recoveryPercentage !== undefined
          ? Number(melt.recoveryPercentage)
          : refBatch?.recoveryPercentage !== undefined
            ? Number(refBatch.recoveryPercentage)
            : null

      const referenceNumber =
        melt?.meltingNumber ||
        refBatch?.refiningNumber ||
        rcp?.receiptNumber ||
        iss?.issueNumber ||
        (typeof itemMeta.referenceNumber === 'string' ? itemMeta.referenceNumber : null) ||
        r.referenceId ||
        null

      const counterparty =
        rcp?.supplier?.name ||
        (iss ? `${iss.destination}${iss.recipientName ? ` · ${iss.recipientName}` : ''}` : null) ||
        refBatch?.refinerVendorName ||
        melt?.operatorName ||
        (typeof itemMeta.returnerName === 'string' ? itemMeta.returnerName : null) ||
        null

      const isMetalTransaction = Boolean(
        inferredMetal ||
          r.metalLedgerReferences.length > 0 ||
          ['METAL_RECEIPT', 'METAL_ISSUE', 'METAL_RETURN', 'STOCK_MELTING', 'METAL_MELTING', 'STOCK_REFINING', 'METAL_REFINING', 'OLD_GOLD_BUYBACK', 'JEWELLERY_EXCHANGE'].includes(r.referenceType || '') ||
          ['METAL_RETURN', 'KARIGAR_RETURN', 'PRODUCTION_RETURN', 'REFINING_RETURN'].includes(r.movementType)
      )

      return {
        ...r,
        sourceWarehouse: r.sourceWarehouseId ? whMap.get(r.sourceWarehouseId) ?? null : null,
        destWarehouse: r.destWarehouseId ? whMap.get(r.destWarehouseId) ?? null : null,
        metalDetails: {
          isMetalTransaction,
          metalType: inferredMetal ? inferredMetal.toUpperCase() : null,
          purity,
          grossWeight: Number(r.grossWeight || 0),
          netWeight: Number(r.netWeight || 0),
          fineWeight: Number(r.fineWeight || 0),
          wastageWeight,
          lossWeight,
          recoveryPercentage,
          referenceNumber,
          counterparty,
          metalLedgerTxNumbers: r.metalLedgerReferences.map((m) => m.transactionNumber),
        },
      }
    })

    return { records, total }
  }

  // ─── Low Stock Thresholds ─────────────────────────────────────────────────
  async upsertLowStockThreshold(dto: UpsertLowStockThresholdDto) {
    return prisma.lowStockThreshold.upsert({
      where: {
        companyId_warehouseId_productId: {
          companyId: dto.companyId,
          warehouseId: dto.warehouseId || '',
          productId: dto.productId,
        },
      },
      update: {
        minQuantity: new Prisma.Decimal(dto.minQuantity),
        maxQuantity: dto.maxQuantity !== undefined ? new Prisma.Decimal(dto.maxQuantity) : null,
        reorderQuantity: new Prisma.Decimal(dto.reorderQuantity),
        minGrossWeight: dto.minGrossWeight !== undefined ? new Prisma.Decimal(dto.minGrossWeight) : null,
        status: dto.status || 'ACTIVE',
      },
      create: {
        companyId: dto.companyId,
        branchId: dto.branchId || null,
        warehouseId: dto.warehouseId || null,
        productId: dto.productId,
        minQuantity: new Prisma.Decimal(dto.minQuantity),
        maxQuantity: dto.maxQuantity !== undefined ? new Prisma.Decimal(dto.maxQuantity) : null,
        reorderQuantity: new Prisma.Decimal(dto.reorderQuantity),
        minGrossWeight: dto.minGrossWeight !== undefined ? new Prisma.Decimal(dto.minGrossWeight) : null,
        status: dto.status || 'ACTIVE',
      },
    })
  }

  async findLowStockAlerts(companyId: string) {
    const thresholds = await prisma.lowStockThreshold.findMany({
      where: { companyId, status: 'ACTIVE' },
      include: {
        product: { select: { id: true, name: true, sku: true, purity: true } },
        warehouse: { select: { id: true, name: true } },
      },
    })

    const alerts = []
    for (const t of thresholds) {
      const balances = await prisma.stockBalance.findMany({
        where: {
          productId: t.productId,
          companyId,
          ...(t.warehouseId ? { warehouseId: t.warehouseId } : {}),
        },
      })
      const totalAvailable = balances.reduce((sum, b) => sum.plus(b.quantityAvailable), new Prisma.Decimal(0))
      if (totalAvailable.lessThanOrEqualTo(t.minQuantity)) {
        alerts.push({
          threshold: t,
          currentQuantity: totalAvailable.toNumber(),
          minQuantity: t.minQuantity.toNumber(),
          reorderQuantity: t.reorderQuantity.toNumber(),
          shortage: t.minQuantity.minus(totalAvailable).toNumber(),
        })
      }
    }

    return alerts
  }

  // ─── Summary & KPIs ───────────────────────────────────────────────────────
  async getSummaryMetrics(whereScope: Prisma.InventoryItemWhereInput): Promise<InventorySummaryMetrics> {
    const items = await prisma.inventoryItem.findMany({
      where: whereScope,
      include: {
        category: { select: { name: true } },
        warehouse: { select: { name: true } },
        branch: { select: { name: true } },
        product: { select: { metalType: true } },
      },
    })

    let totalQuantity = 0
    let totalGrossWeight = 0
    let totalNetWeight = 0
    let totalFineWeight = 0
    let totalValuation = 0

    let inStockCount = 0
    let soldCount = 0
    let inTransitCount = 0
    let inRepairCount = 0
    let damagedCount = 0
    let reservedCount = 0

    const metalMap = new Map<string, { count: number; grossWeight: number }>()
    const categoryMap = new Map<string, { count: number; grossWeight: number }>()
    const branchMap = new Map<string, { count: number; grossWeight: number }>()
    const warehouseMap = new Map<string, { count: number; grossWeight: number }>()
    const statusMap = new Map<string, number>()

    for (const item of items) {
      const qty = item.quantity.toNumber()
      const gw = item.grossWeight.toNumber()
      const nw = item.netWeight.toNumber()
      const fw = item.fineWeight.toNumber()
      const cost = item.costPrice.toNumber() * qty

      totalQuantity += qty
      totalGrossWeight += gw
      totalNetWeight += nw
      totalFineWeight += fw
      totalValuation += cost

      const status = item.status || 'UNKNOWN'
      statusMap.set(status, (statusMap.get(status) || 0) + 1)

      if (status === 'IN_STOCK') inStockCount++
      else if (status === 'SOLD') soldCount++
      else if (status === 'TRANSFERRED' || status === 'IN_TRANSIT') inTransitCount++
      else if (status === 'IN_REPAIR') inRepairCount++
      else if (status === 'DAMAGED' || status === 'REJECTED') damagedCount++
      else if (status === 'RESERVED') reservedCount++

      const meta = (item.metadata as Record<string, unknown> | null) ?? {}
      const rawMetal =
        (typeof meta.metalType === 'string' ? meta.metalType : null) ||
        (typeof meta.metal === 'string' ? meta.metal : null) ||
        item.product?.metalType ||
        (item.itemType?.includes('GOLD')
          ? 'GOLD'
          : item.itemType?.includes('SILVER')
            ? 'SILVER'
            : item.itemType?.includes('PLATINUM')
              ? 'PLATINUM'
              : item.itemType?.includes('DIAMOND')
                ? 'DIAMOND'
                : 'OTHER')
      const metal = rawMetal.toUpperCase()
      const mEntry = metalMap.get(metal) || { count: 0, grossWeight: 0 }
      mEntry.count++
      mEntry.grossWeight += gw
      metalMap.set(metal, mEntry)

      const catName = item.category?.name || 'Uncategorized'
      const cEntry = categoryMap.get(catName) || { count: 0, grossWeight: 0 }
      cEntry.count++
      cEntry.grossWeight += gw
      categoryMap.set(catName, cEntry)

      const brName = item.branch?.name || 'Main Branch'
      const bEntry = branchMap.get(brName) || { count: 0, grossWeight: 0 }
      bEntry.count++
      bEntry.grossWeight += gw
      branchMap.set(brName, bEntry)

      const whName = item.warehouse?.name || 'Main Warehouse'
      const wEntry = warehouseMap.get(whName) || { count: 0, grossWeight: 0 }
      wEntry.count++
      wEntry.grossWeight += gw
      warehouseMap.set(whName, wEntry)
    }

    return {
      totalItems: items.length,
      totalQuantity: Math.round(totalQuantity * 10000) / 10000,
      totalGrossWeight: Math.round(totalGrossWeight * 1000) / 1000,
      totalNetWeight: Math.round(totalNetWeight * 1000) / 1000,
      totalFineWeight: Math.round(totalFineWeight * 1000) / 1000,
      totalValuation: Math.round(totalValuation * 100) / 100,
      inStockCount,
      soldCount,
      inTransitCount,
      inRepairCount,
      damagedCount,
      reservedCount,
      byMetal: Array.from(metalMap.entries()).map(([metal, data]) => ({
        metal,
        count: data.count,
        grossWeight: Math.round(data.grossWeight * 1000) / 1000,
      })),
      byCategory: Array.from(categoryMap.entries()).map(([category, data]) => ({
        category,
        count: data.count,
        grossWeight: Math.round(data.grossWeight * 1000) / 1000,
      })),
      byBranch: Array.from(branchMap.entries()).map(([branch, data]) => ({
        branch,
        count: data.count,
        grossWeight: Math.round(data.grossWeight * 1000) / 1000,
      })),
      byWarehouse: Array.from(warehouseMap.entries()).map(([warehouse, data]) => ({
        warehouse,
        count: data.count,
        grossWeight: Math.round(data.grossWeight * 1000) / 1000,
      })),
      byStatus: Array.from(statusMap.entries()).map(([status, count]) => ({
        status,
        count,
      })),
    }
  }

  // ─── Reconciliation Report ────────────────────────────────────────────────
  async getReconciliationReport(
    whereScope: Prisma.InventoryItemWhereInput,
    warehouseId?: string
  ): Promise<InventoryReconciliationReport> {
    const items = await prisma.inventoryItem.findMany({
      where: {
        ...whereScope,
        ...(warehouseId ? { warehouseId } : {}),
      },
      include: {
        warehouse: { select: { name: true } },
        ledgerMovements: {
          select: {
            movementType: true,
            quantity: true,
            grossWeight: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    })

    const positiveMovements = new Set([
      'RECEIPT',
      'PURCHASE_RECEIPT',
      'OPENING_BALANCE',
      'OPENING_STOCK',
      'TRANSFER_IN',
      'SALE_RETURN',
      'SALES_RETURN',
      'PRODUCTION_OUTPUT',
      'MANUFACTURING_RECEIPT',
      'PRODUCTION_WASTAGE_RECOVERY',
      'KARIGAR_RETURN',
      'ADJUSTMENT_IN',
      'REPAIR_RECEIPT',
    ])

    const reconciledItems: InventoryReconciliationItem[] = []
    let totalVarianceWeight = 0

    for (const item of items) {
      let ledgerQty = new Prisma.Decimal(0)
      let ledgerGW = new Prisma.Decimal(0)

      for (const mov of item.ledgerMovements) {
        // Karigar loss only reconciles material already removed by the issue movement.
        if (mov.movementType === 'KARIGAR_LOSS') continue
        if (positiveMovements.has(mov.movementType)) {
          ledgerQty = ledgerQty.plus(mov.quantity)
          ledgerGW = ledgerGW.plus(mov.grossWeight)
        } else {
          ledgerQty = ledgerQty.minus(mov.quantity)
          ledgerGW = ledgerGW.minus(mov.grossWeight)
        }
      }

      const hasLedger = item.ledgerMovements.length > 0
      const effectiveLedgerQty = hasLedger ? ledgerQty.toNumber() : item.quantity.toNumber()
      const effectiveLedgerGW = hasLedger ? ledgerGW.toNumber() : item.grossWeight.toNumber()

      const recordedQty = item.quantity.toNumber()
      const recordedGW = item.grossWeight.toNumber()

      const qtyDiff = Math.round((recordedQty - effectiveLedgerQty) * 10000) / 10000
      const wtDiff = Math.round((recordedGW - effectiveLedgerGW) * 1000) / 1000

      const isDiscrepant = Math.abs(qtyDiff) > 0.0001 || Math.abs(wtDiff) > 0.001

      let suggestedAction: string
      if (isDiscrepant) {
        suggestedAction = wtDiff < 0 || qtyDiff < 0
          ? 'Ledger exceeds recorded stock. Perform Stock Adjustment (DECREASE) or record missing sales issue.'
          : 'Recorded stock exceeds ledger history. Perform Stock Adjustment (INCREASE) or register missing stock receipt.'
        totalVarianceWeight += Math.abs(wtDiff)
      } else {
        suggestedAction = 'Stock matches ledger — no adjustment required'
      }

      reconciledItems.push({
        id: item.id,
        sku: item.sku,
        barcode: item.barcode,
        name: item.name,
        warehouseName: item.warehouse?.name || 'Unassigned',
        recordedGrossWeight: recordedGW,
        ledgerGrossWeight: Math.round(effectiveLedgerGW * 1000) / 1000,
        weightDifference: wtDiff,
        recordedQuantity: recordedQty,
        ledgerQuantity: Math.round(effectiveLedgerQty * 10000) / 10000,
        quantityDifference: qtyDiff,
        status: isDiscrepant ? 'DISCREPANCY' : 'BALANCED',
        lastMovementAt: item.ledgerMovements[0]?.createdAt ? item.ledgerMovements[0].createdAt.toISOString() : null,
        lastMovementType: item.ledgerMovements[0]?.movementType || null,
        suggestedAction,
      })
    }

    const discrepanciesCount = reconciledItems.filter(item => item.status === 'DISCREPANCY').length
    const balancedCount = reconciledItems.length - discrepanciesCount

    return {
      totalChecked: reconciledItems.length,
      discrepanciesCount,
      balancedCount,
      totalVarianceWeight: Math.round(totalVarianceWeight * 1000) / 1000,
      generatedAt: new Date().toISOString(),
      items: reconciledItems,
    }
  }

  // ─── Ready-Made Finished Jewellery Inward (Gold, Silver, Diamond) ──────────
  async createReadyMadeJewellery(
    dto: CreateReadyMadeJewelleryDto,
    companyId: string,
    branchId?: string,
    userId?: string
  ) {
    const db = (this as any).client || prisma

    const execute = async (tx: any) => {
      // 1. Pre-validate HUID if provided
      const normalizedHuid = dto.huid?.trim() ? dto.huid.trim().toUpperCase() : null
      if (normalizedHuid) {
        if (normalizedHuid.length !== 6) {
          throw new BadRequestError('Hallmark Unique Identification (HUID) must be exactly 6 alphanumeric characters.')
        }
        const existingTagWithHuid = await tx.tag.findFirst({
          where: { companyId, huid: normalizedHuid },
          select: { tagNumber: true },
        })
        if (existingTagWithHuid) {
          throw new ConflictError(
            `HUID '${normalizedHuid}' is already registered with Tag '${existingTagWithHuid.tagNumber}'. Each physical jewellery piece must have a unique HUID.`
          )
        }
      }

      // Anti-duplicate piece barcode submission guard
      if (dto.barcode?.trim() && dto.purchaseInvoiceNo?.trim()) {
        const existing = await tx.inventoryItem.findFirst({
          where: {
            companyId,
            barcode: dto.barcode.trim(),
            metadata: {
              path: ['purchaseInvoiceNo'],
              equals: dto.purchaseInvoiceNo.trim(),
            },
          },
        })
        if (existing) {
          throw new ConflictError(
            `Ready-made jewellery piece with Barcode '${dto.barcode.trim()}' and Invoice '${dto.purchaseInvoiceNo.trim()}' has already been received into inventory.`
          )
        }
      }

      // 2. Resolve destination warehouse
      let warehouse = null
      if (dto.warehouseId) {
        warehouse = await tx.warehouse.findFirst({
          where: { id: dto.warehouseId, companyId },
        })
      }
      if (!warehouse) {
        warehouse = await tx.warehouse.findFirst({
          where: { companyId, status: 'ACTIVE' },
        })
      }
      if (!warehouse) {
        warehouse = await tx.warehouse.create({
          data: {
            companyId,
            branchId: branchId || null,
            name: 'Main Vault',
            status: 'ACTIVE',
            description: 'Default primary store vault',
          },
        })
      }

      // 3. Resolve or Create Product Category
      const metalUpper = (dto.metalType || 'GOLD').toUpperCase().trim()
      let categoryName = dto.productCategory?.trim()
      if (!categoryName) {
        if (metalUpper === 'SILVER') categoryName = 'Silver Jewellery'
        else if (metalUpper === 'PLATINUM') categoryName = 'Platinum Jewellery'
        else if (metalUpper === 'DIAMOND' || Number(dto.diamondCarat || 0) > 0) categoryName = 'Diamond Jewellery'
        else categoryName = 'Gold Jewellery'
      }

      let category = await tx.productCategory.findFirst({
        where: {
          companyId,
          name: { equals: categoryName, mode: 'insensitive' },
        },
      })
      if (!category) {
        category = await tx.productCategory.create({
          data: {
            companyId,
            name: categoryName,
            status: 'ACTIVE',
            description: `Finished ${categoryName}`,
          },
        })
      }

      // 4. Resolve or Create Product Master Definition
      let product: any = null
      if (dto.productId) {
        product = await tx.product.findFirst({
          where: {
            id: dto.productId,
            OR: [{ companyId }, { companyId: null }],
          },
        })
        if (!product) {
          throw new NotFoundError(
            `Product Master definition with ID '${dto.productId}' was not found. Please select a valid product from the catalog.`
          )
        }
      }

      if (!product && dto.sku?.trim()) {
        product = await tx.product.findFirst({
          where: {
            sku: dto.sku.trim(),
            OR: [{ companyId }, { companyId: null }],
          },
        })
      }

      if (!product) {
        // Genuinely new supplier design -> Create new Product Master definition
        const purityFactor = getPurityFactor(dto.purity)
        const fineWeight = Number((dto.netWeight * purityFactor).toFixed(4))
        const stoneWeight = dto.stoneWeight !== undefined && dto.stoneWeight !== null
          ? Number(dto.stoneWeight)
          : Number(dto.diamondCarat || 0) * 0.2

        let masterSku = dto.sku?.trim() || `PRD-${metalUpper.slice(0, 3)}-${Date.now().toString(36).toUpperCase()}`
        let candidateMasterSku = masterSku
        while (await tx.product.findUnique({ where: { sku: candidateMasterSku }, select: { id: true } })) {
          candidateMasterSku = `${masterSku}-${Math.floor(1000 + Math.random() * 9000)}`
        }

        product = await tx.product.create({
          data: {
            companyId,
            branchId: branchId || null,
            sku: candidateMasterSku,
            name: dto.name.trim(),
            description: dto.description || `${dto.productType} - ${dto.designName || dto.name}`,
            productType: 'JEWELLERY',
            categoryId: category.id,
            metalType: metalUpper,
            purity: dto.purity,
            grossWeight: new Prisma.Decimal(dto.grossWeight),
            netWeight: new Prisma.Decimal(dto.netWeight),
            fineWeight: new Prisma.Decimal(fineWeight),
            stoneWeight: new Prisma.Decimal(stoneWeight),
            makingCharge: new Prisma.Decimal(dto.makingCharge || 0),
            makingChargeType: dto.makingChargeType || 'PER_GRAM',
            wastagePercent: new Prisma.Decimal(dto.wastagePercent || 0),
            taxRate: new Prisma.Decimal(dto.taxRate ?? 3),
            costPrice: new Prisma.Decimal(dto.unitCost),
            sellingPrice: new Prisma.Decimal(dto.sellingPrice || (dto.unitCost > 0 ? dto.unitCost * 1.25 : 0)),
            status: 'ACTIVE',
            unit: dto.unit || 'PIECE',
            metadata: {
              articleType: dto.productType,
              brand: dto.brand || null,
              designName: dto.designName || null,
              isReadyMade: true,
            },
          },
        })
      }

      const baseProductSku = product.sku

      // 5. Calculate fine weight and selling price
      const purityFactor = getPurityFactor(dto.purity)
      const fineWeightValue = Number((dto.netWeight * purityFactor).toFixed(4))
      const stoneWeightValue = dto.stoneWeight !== undefined && dto.stoneWeight !== null
        ? Number(dto.stoneWeight)
        : Number(dto.diamondCarat || 0) * 0.2

      const quantity = Math.max(1, dto.quantity || 1)
      const unitCost = Number(dto.unitCost || 0)
      const unitSellingPrice = Number(dto.sellingPrice || (unitCost > 0 ? unitCost * 1.25 : 0))

      const createdItems: any[] = []

      // 6. Create pieces with unique barcodes & tags
      for (let i = 0; i < quantity; i++) {
        // Guaranteed conflict-free itemCode and barcode generation
        let reserved = await reserveItemCode(tx, companyId, 'JEWELLERY')
        let pieceBarcode = reserved.itemCode

        // Ensure pieceBarcode is not taken anywhere in the database (barcode is globally unique, tagNumber is globally unique, itemCode is unique per company)
        while (
          (await tx.inventoryItem.findFirst({
            where: {
              OR: [
                { barcode: pieceBarcode },
                { companyId, itemCode: pieceBarcode },
              ],
            },
            select: { id: true },
          })) ||
          (await tx.tag.findUnique({
            where: { tagNumber: pieceBarcode },
            select: { id: true },
          }))
        ) {
          reserved = await reserveItemCode(tx, companyId, 'JEWELLERY')
          pieceBarcode = reserved.itemCode
        }

        // Each physical piece has its own unique piece SKU linked to the master SKU & barcode (sku is globally unique)
        let pieceSku = `${baseProductSku}-${pieceBarcode}`
        while (
          await tx.inventoryItem.findUnique({
            where: { sku: pieceSku },
            select: { id: true },
          })
        ) {
          reserved = await reserveItemCode(tx, companyId, 'JEWELLERY')
          pieceBarcode = reserved.itemCode
          pieceSku = `${baseProductSku}-${pieceBarcode}`
        }

        // Keep TagCounter synchronized with the highest sequence number
        const seqMatch = pieceBarcode.match(/\d+$/)
        if (seqMatch && typeof tx.$queryRaw === 'function') {
          const numVal = parseInt(seqMatch[0], 10)
          await tx.$queryRaw`
            INSERT INTO "TagCounter" ("companyId", "prefix", "lastValue", "updatedAt")
            VALUES (${companyId}, 'JWL', ${numVal}, CURRENT_TIMESTAMP)
            ON CONFLICT ("companyId", "prefix")
            DO UPDATE SET "lastValue" = GREATEST("TagCounter"."lastValue", ${numVal}), "updatedAt" = CURRENT_TIMESTAMP
          `
        }

        // Single piece or first piece can have HUID if provided; subsequent pieces in a multi-qty batch require individual HUIDs
        const pieceHuid = (quantity === 1 || i === 0) && normalizedHuid ? normalizedHuid : null

        const invItem = await tx.inventoryItem.create({
          data: {
            companyId,
            branchId: branchId || null,
            warehouseId: warehouse.id,
            productId: product.id,
            categoryId: category.id,
            name: dto.name.trim(),
            sku: pieceSku,
            barcode: pieceBarcode,
            itemCode: pieceBarcode,
            itemType: 'JEWELLERY',
            purity: dto.purity,
            grossWeight: new Prisma.Decimal(dto.grossWeight),
            netWeight: new Prisma.Decimal(dto.netWeight),
            fineWeight: new Prisma.Decimal(fineWeightValue),
            stoneWeight: new Prisma.Decimal(stoneWeightValue),
            costPrice: new Prisma.Decimal(unitCost),
            sellingPrice: new Prisma.Decimal(unitSellingPrice),
            quantity: new Prisma.Decimal(1),
            unit: dto.unit || 'PIECE',
            status: 'IN_STOCK',
            metadata: {
              isReadyMade: true,
              productCategory: categoryName,
              productType: dto.productType.toUpperCase(),
              designName: dto.designName || dto.name,
              brand: dto.brand || null,
              metalType: metalUpper,
              purity: dto.purity,
              huid: pieceHuid,
              diamondCarat: Number(dto.diamondCarat || 0),
              diamondStoneCount: dto.diamondStoneCount || null,
              diamondQuality: dto.diamondQuality || null,
              certificateIssuer: dto.certificateIssuer || null,
              certificateNumber: dto.certificateNumber || null,
              certificateDate: dto.certificateDate || null,
              makingCharge: dto.makingCharge || 0,
              wastagePercent: dto.wastagePercent || 0,
              taxRate: dto.taxRate ?? 3,
              supplierId: dto.supplierId || null,
              supplierName: dto.supplierName || null,
              purchaseInvoiceNo: dto.purchaseInvoiceNo || null,
              purchaseDate: dto.purchaseDate || new Date().toISOString().split('T')[0],
              purchaseReference: dto.purchaseReference || null,
            },
          },
        })

        // Generate Tag
        let createdTag: any = null
        try {
          createdTag = await createTagInTransaction(tx, {
            inventoryItemId: invItem.id,
            companyId,
            branchId: branchId || null,
            categoryName: `${dto.productType} (${categoryName})`,
            metalName: metalUpper,
            purity: dto.purity,
            grossWeight: Number(dto.grossWeight),
            netWeight: Number(dto.netWeight),
            fineWeight: Number(fineWeightValue),
            price: unitSellingPrice,
            prefix: 'JWL',
            customTagNumber: pieceBarcode,
            huid: pieceHuid || undefined,
          })
        } catch {
          createdTag = await createTagInTransaction(tx, {
            inventoryItemId: invItem.id,
            companyId,
            branchId: branchId || null,
            categoryName: `${dto.productType} (${categoryName})`,
            metalName: metalUpper,
            purity: dto.purity,
            grossWeight: Number(dto.grossWeight),
            netWeight: Number(dto.netWeight),
            fineWeight: Number(fineWeightValue),
            price: unitSellingPrice,
            prefix: 'JWL',
            huid: pieceHuid || undefined,
          })
        }

        // Generate InventoryLedger movement
        let movNumber = `MOV-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`
        try {
          movNumber = await generateSequenceCode(tx, companyId, 'MOV', 6, async (code) => {
            return Boolean(await tx.inventoryLedger.findUnique({ where: { movementNumber: code } }))
          })
        } catch {
          // fallback
        }

        await tx.inventoryLedger.create({
          data: {
            movementNumber: movNumber,
            companyId,
            branchId: branchId || null,
            destWarehouseId: warehouse.id,
            productId: product.id,
            inventoryItemId: invItem.id,
            movementType: 'RECEIPT',
            quantity: new Prisma.Decimal(1),
            grossWeight: new Prisma.Decimal(dto.grossWeight),
            netWeight: new Prisma.Decimal(dto.netWeight),
            fineWeight: new Prisma.Decimal(fineWeightValue),
            unit: dto.unit || 'PIECE',
            referenceType: 'SUPPLIER_PURCHASE',
            referenceId: dto.purchaseInvoiceNo?.trim() || movNumber,
            notes: `Ready-Made ${metalUpper} Jewellery: ${dto.name} (${dto.productType}) from ${dto.supplierName || 'Supplier'}`,
          },
        })

        // Stone ledger reference for diamond carat tracking
        if (Number(dto.diamondCarat || 0) > 0 && tx.stoneGemLedgerReference?.create) {
          try {
            const sglNumber = `SGL-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`
            await tx.stoneGemLedgerReference.create({
              data: {
                transactionNumber: sglNumber,
                companyId,
                branchId: branchId || null,
                stoneType: 'DIAMOND',
                transactionType: 'DIAMOND_JEWELLERY_PURCHASE',
                referenceType: 'INVENTORY_ITEM',
                referenceId: invItem.id,
                warehouseId: warehouse.id,
                creditCarat: new Prisma.Decimal(dto.diamondCarat || 0),
                debitCarat: new Prisma.Decimal(0),
                carat: new Prisma.Decimal(dto.diamondCarat || 0),
                quantity: new Prisma.Decimal(dto.diamondStoneCount || 1),
                notes: `Ready-made ${dto.productType}: ${dto.name} (${pieceBarcode}) | Stones: ${dto.diamondStoneCount || 1}`,
              },
            })
          } catch {
            // non-blocking
          }
        }

        // Update StockBalance
        if (product.id && warehouse.id) {
          const existingBal = await tx.stockBalance.findFirst({
            where: {
              companyId,
              productId: product.id,
              warehouseId: warehouse.id,
            },
          })
          if (existingBal) {
            await tx.stockBalance.update({
              where: { id: existingBal.id },
              data: {
                quantityOnHand: { increment: 1 },
                quantityAvailable: { increment: 1 },
                totalGrossWeight: { increment: dto.grossWeight },
                totalNetWeight: { increment: dto.netWeight },
                totalFineWeight: { increment: fineWeightValue },
                lastMovementAt: new Date(),
              },
            })
          } else {
            await tx.stockBalance.create({
              data: {
                companyId,
                productId: product.id,
                warehouseId: warehouse.id,
                quantityOnHand: new Prisma.Decimal(1),
                quantityAvailable: new Prisma.Decimal(1),
                totalGrossWeight: new Prisma.Decimal(dto.grossWeight),
                totalNetWeight: new Prisma.Decimal(dto.netWeight),
                totalFineWeight: new Prisma.Decimal(fineWeightValue),
                lastMovementAt: new Date(),
              },
            })
          }
        }

        createdItems.push({
          id: invItem.id,
          sku: invItem.sku,
          barcode: invItem.barcode || pieceBarcode,
          name: invItem.name,
          productId: product.id,
          productSku: product.sku,
          productType: dto.productType.toUpperCase(),
          metalType: metalUpper,
          purity: dto.purity,
          grossWeight: Number(invItem.grossWeight),
          netWeight: Number(invItem.netWeight),
          fineWeight: Number(invItem.fineWeight),
          stoneWeight: Number(invItem.stoneWeight),
          diamondCarat: Number(dto.diamondCarat || 0),
          diamondStoneCount: dto.diamondStoneCount ?? null,
          diamondQuality: dto.diamondQuality ?? null,
          certificateNumber: dto.certificateNumber ?? null,
          certificateIssuer: dto.certificateIssuer ?? null,
          costPrice: Number(invItem.costPrice),
          sellingPrice: Number(invItem.sellingPrice),
          status: invItem.status,
          tagId: createdTag?.id,
          tagNumber: createdTag?.tagNumber || pieceBarcode,
          warehouseId: warehouse.id,
          warehouseName: warehouse.name,
          createdAt: invItem.createdAt,
        })
      }

      return {
        success: true,
        message: `Successfully received ${quantity} piece(s) of ready-made ${metalUpper} jewellery into inventory.`,
        batchSummary: {
          productId: product.id,
          productSku: product.sku,
          productName: dto.name,
          productType: dto.productType.toUpperCase(),
          metalType: metalUpper,
          totalQuantity: quantity,
          totalPurchaseValue: Number(unitCost * quantity),
          supplierInvoiceNo: dto.purchaseInvoiceNo || null,
          supplierName: dto.supplierName || null,
        },
        items: createdItems,
      }
    }

    try {
      if (typeof db.$transaction === 'function') {
        return await db.$transaction(execute, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
      }
      return await execute(db)
    } catch (err: unknown) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const target = err.meta?.target
        const fieldStr = Array.isArray(target) ? target.join(', ') : String(target || 'unique field')
        throw new ConflictError(`A record with duplicate unique field '${fieldStr}' already exists in the system.`)
      }
      throw err
    }
  }

  // ─── Find Ready-Made Finished Jewellery ────────────────────────────────────
  async findReadyMadeJewellery(
    scope: { companyId: string; branchId?: string },
    options: any = {}
  ) {
    const db = (this as any).client || prisma
    const where: any = {
      companyId: scope.companyId,
      itemType: 'JEWELLERY',
      ...(scope.branchId && { branchId: scope.branchId }),
    }

    if (options.metalType && options.metalType !== 'ALL') {
      where.OR = [
        { product: { metalType: { equals: options.metalType, mode: 'insensitive' } } },
        { metadata: { path: ['metalType'], equals: options.metalType.toUpperCase() } },
      ]
    }

    if (options.status && options.status !== 'ALL') {
      where.status = options.status
    }

    if (options.warehouseId && options.warehouseId !== 'ALL') {
      where.warehouseId = options.warehouseId
    }

    if (options.productType && options.productType !== 'ALL') {
      where.metadata = {
        path: ['productType'],
        equals: options.productType.toUpperCase(),
      }
    }

    if (options.purity && options.purity !== 'ALL') {
      where.purity = options.purity
    }

    if (options.search) {
      const q = String(options.search).trim()
      where.AND = [
        {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { sku: { contains: q, mode: 'insensitive' } },
            { barcode: { contains: q, mode: 'insensitive' } },
            { itemCode: { contains: q, mode: 'insensitive' } },
          ],
        },
      ]
    }

    const items = await db.inventoryItem.findMany({
      where,
      include: {
        tag: true,
        warehouse: true,
        product: true,
        design: true,
        cadModel: true,
        category: true,
      },
      orderBy: { createdAt: 'desc' },
      take: options.limit ? Number(options.limit) : 100,
    })

    return items.map((item: any) => {
      const meta = (item.metadata as any) || {}
      return {
        id: item.id,
        productId: item.productId,
        product: item.product || null,
        sku: item.sku,
        barcode: item.barcode || item.itemCode,
        name: item.name,
        productType: meta.productType || meta.articleType || 'JEWELLERY',
        designId: item.designId || null,
        design: item.design || null,
        cadModelId: item.cadModelId || null,
        cadModel: item.cadModel || null,
        designCode: item.design?.designNumber || null,
        designName: item.design?.name || meta.designName || item.name,
        brand: meta.brand || null,
        description: meta.description || item.product?.description || null,
        metalType: meta.metalType || item.product?.metalType || 'GOLD',
        purity: item.purity || meta.purity || '22K',
        grossWeight: Number(item.grossWeight || 0),
        netWeight: Number(item.netWeight || 0),
        fineWeight: Number(item.fineWeight || 0),
        stoneWeight: Number(item.stoneWeight || 0),
        diamondCarat: Number(meta.diamondCarat || 0),
        diamondStoneCount: meta.diamondStoneCount || null,
        diamondQuality: meta.diamondQuality || null,
        certificateIssuer: meta.certificateIssuer || null,
        certificateNumber: meta.certificateNumber || null,
        certificateDate: meta.certificateDate || null,
        costPrice: Number(item.costPrice || 0),
        sellingPrice: Number(item.sellingPrice || 0),
        status: item.status,
        supplierId: meta.supplierId || null,
        supplierName: meta.supplierName || null,
        purchaseInvoiceNo: meta.purchaseInvoiceNo || null,
        purchaseDate: meta.purchaseDate || null,
        warehouseId: item.warehouseId || null,
        warehouseName: item.warehouse?.name || 'Main Vault',
        tagNumber: item.tag?.tagNumber || item.barcode,
        tagId: item.tag?.id || null,
        tag: item.tag
          ? {
              id: item.tag.id,
              tagNumber: item.tag.tagNumber,
              huid: item.tag.huid,
              hallmarkStatus: item.tag.hallmarkStatus || (item.tag.huid ? 'HALLMARKED' : 'UNMARKED'),
            }
          : null,
        huid: item.tag?.huid || null,
        hallmarkStatus: item.tag?.hallmarkStatus || (item.tag?.huid ? 'HALLMARKED' : 'UNMARKED'),
        isReadyMade: Boolean(meta.isReadyMade),
        createdAt: item.createdAt,
      }
    })
  }

  // ─── Create Quick Generic Material (Bullion & Workshop Raw Materials) ───────
  async createGenericMaterial(
    dto: CreateGenericMaterialDto,
    companyId: string,
    branchId?: string,
    userId?: string
  ) {
    const db = (this as any).client || prisma

    const execute = async (tx: any) => {
      // 1. Anti-duplicate submission & idempotency guard
      if (dto.customBarcode && dto.purchaseInvoiceNo) {
        const existing = await tx.inventoryItem.findFirst({
          where: {
            companyId,
            barcode: dto.customBarcode.trim(),
            metadata: {
              path: ['purchaseInvoiceNo'],
              equals: dto.purchaseInvoiceNo.trim(),
            },
          },
        })
        if (existing) {
          throw new ConflictError(
            `Generic material with barcode/lot '${dto.customBarcode.trim()}' and Invoice '${dto.purchaseInvoiceNo.trim()}' has already been received into inventory.`
          )
        }
      }

      if (dto.idempotencyKey?.trim()) {
        const existingKey = await tx.inventoryItem.findFirst({
          where: {
            companyId,
            metadata: {
              path: ['idempotencyKey'],
              equals: dto.idempotencyKey.trim(),
            },
          },
        })
        if (existingKey) {
          throw new ConflictError(
            `Transaction with idempotency key '${dto.idempotencyKey.trim()}' was already processed.`
          )
        }
      }

      // 2. Resolve destination warehouse & location
      let warehouse = null
      if (dto.warehouseId) {
        warehouse = await tx.warehouse.findFirst({
          where: { id: dto.warehouseId, companyId },
        })
      }
      if (!warehouse) {
        warehouse = await tx.warehouse.findFirst({
          where: { companyId, status: 'ACTIVE' },
        })
      }
      if (!warehouse) {
        warehouse = await tx.warehouse.create({
          data: {
            companyId,
            branchId: branchId || null,
            name: 'Main Vault',
            status: 'ACTIVE',
            description: 'Default primary store vault',
          },
        })
      }

      const resolvedBranchId = branchId || warehouse.branchId || null

      let location = null
      if (dto.locationId?.trim()) {
        const rawLoc = dto.locationId.trim()
        location = await tx.warehouseLocation.findFirst({
          where: {
            warehouseId: warehouse.id,
            OR: [
              { id: rawLoc },
              { bin: { equals: rawLoc, mode: 'insensitive' } },
            ],
          },
        })
      }

      // 3. Resolve or Create Category
      const isBullion = ['GOLD_BULLION', 'SILVER_BULLION', 'PLATINUM_BULLION'].includes(dto.materialCategory)
      const metalUpper = isBullion
        ? (dto.metalType || (dto.materialCategory.startsWith('GOLD') ? 'GOLD' : dto.materialCategory.startsWith('SILVER') ? 'SILVER' : 'PLATINUM')).toUpperCase().trim()
        : null

      let categoryName: string
      if (dto.materialCategory === 'GOLD_BULLION') categoryName = 'Loose Gold Bullion'
      else if (dto.materialCategory === 'SILVER_BULLION') categoryName = 'Loose Silver Bullion'
      else if (dto.materialCategory === 'PLATINUM_BULLION') categoryName = 'Loose Platinum Bullion'
      else if (dto.materialCategory === 'CONSUMABLE') categoryName = 'Workshop Consumables'
      else categoryName = 'Workshop Raw Materials'

      let category = await tx.productCategory.findFirst({
        where: {
          companyId,
          name: { equals: categoryName, mode: 'insensitive' },
        },
      })
      if (!category) {
        category = await tx.productCategory.create({
          data: {
            companyId,
            name: categoryName,
            status: 'ACTIVE',
            description: `Loose materials for ${categoryName}`,
          },
        })
      }

      // 4. Resolve or Create Material Master (Product)
      let product: any = null
      if (dto.productId) {
        product = await tx.product.findFirst({
          where: {
            id: dto.productId,
            OR: [{ companyId }, { companyId: null }],
          },
        })
        if (!product) {
          throw new NotFoundError(
            `Material Master definition with ID '${dto.productId}' was not found.`
          )
        }
      }

      if (!product && dto.sku?.trim()) {
        product = await tx.product.findFirst({
          where: {
            sku: dto.sku.trim(),
            OR: [{ companyId }, { companyId: null }],
          },
        })
      }

      if (!product) {
        product = await tx.product.findFirst({
          where: {
            companyId,
            name: { equals: dto.name.trim(), mode: 'insensitive' },
            productType: dto.materialCategory,
          },
        })
      }

      // Weights & Units conversion
      let canonicalUnit = (dto.unit || (isBullion ? (dto.weightUnit || 'GRAM') : 'PIECE')).toUpperCase().trim()
      let rawGrossWeight = Number(dto.grossWeight || 0)
      if (isBullion && (dto.weightUnit === 'KG' || canonicalUnit === 'KG')) {
        rawGrossWeight = rawGrossWeight * 1000
        canonicalUnit = 'GRAM'
      }
      const purityFactor = isBullion ? getPurityFactor(dto.purity) : 1
      const canonicalGrossWeight = Number(rawGrossWeight.toFixed(4))
      const canonicalFineWeight = isBullion
        ? (dto.fineWeight !== undefined && dto.fineWeight !== null ? Number(dto.fineWeight) : Number((canonicalGrossWeight * purityFactor).toFixed(4)))
        : 0
      const canonicalQuantity = isBullion
        ? Math.max(1, Number(dto.quantity || 1))
        : Math.max(1, Number(dto.quantity || 1))

      const purchaseRate = Number(dto.purchaseRate || 0)
      const unitCost = Number(dto.unitCost || (purchaseRate > 0 ? purchaseRate : (dto.totalCost && canonicalQuantity > 0 ? dto.totalCost / canonicalQuantity : 0)))
      const subtotal = Number(dto.subtotal || (isBullion ? purchaseRate * canonicalGrossWeight : unitCost * canonicalQuantity))
      const taxRate = Number(dto.taxRate ?? (isBullion ? 3 : 18))
      const taxAmount = Number(dto.taxAmount !== undefined && dto.taxAmount !== null ? dto.taxAmount : (subtotal * taxRate) / 100)
      const otherCharges = Number(dto.otherCharges || 0)
      const totalCost = Number(dto.totalCost || (subtotal + taxAmount + otherCharges))
      const sellingPrice = Number(dto.sellingPrice || (unitCost > 0 ? unitCost * 1.15 : 0))

      if (!product) {
        // Create new Material Master
        const prefix = isBullion
          ? (metalUpper === 'SILVER' ? 'MAT-SILV' : metalUpper === 'PLATINUM' ? 'MAT-PLAT' : 'MAT-GLD')
          : dto.materialCategory === 'CONSUMABLE' ? 'MAT-CON' : 'MAT-RAW'

        let candidateMasterSku = dto.sku?.trim() || `${prefix}-${Date.now().toString(36).toUpperCase()}`
        while (await tx.product.findUnique({ where: { sku: candidateMasterSku }, select: { id: true } })) {
          candidateMasterSku = `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`
        }

        product = await tx.product.create({
          data: {
            companyId,
            branchId: resolvedBranchId,
            sku: candidateMasterSku,
            name: dto.name.trim(),
            description: dto.description || `${dto.materialCategory} - ${dto.name.trim()}`,
            productType: dto.materialCategory,
            categoryId: category.id,
            metalType: metalUpper,
            purity: dto.purity || (isBullion ? '999' : null),
            unit: canonicalUnit,
            grossWeight: isBullion ? new Prisma.Decimal(canonicalGrossWeight) : new Prisma.Decimal(0),
            netWeight: isBullion ? new Prisma.Decimal(canonicalGrossWeight) : new Prisma.Decimal(0),
            fineWeight: isBullion ? new Prisma.Decimal(canonicalFineWeight) : new Prisma.Decimal(0),
            stoneWeight: new Prisma.Decimal(0),
            costPrice: new Prisma.Decimal(unitCost),
            sellingPrice: new Prisma.Decimal(sellingPrice),
            taxRate: new Prisma.Decimal(taxRate),
            status: 'ACTIVE',
            metadata: {
              brand: dto.brand || null,
              materialCategory: dto.materialCategory,
              materialType: dto.materialType || null,
              materialForm: dto.materialForm || null,
              grade: dto.grade || null,
              reorderLevel: dto.reorderLevel || null,
              isMaterialMaster: true,
              notes: dto.notes || null,
            },
          },
        })
      }

      const baseMaterialSku = product.sku

      // 5. Generate unique sequential barcode & piece SKU
      const barcodePrefix = isBullion ? 'BUL' : 'RAW'
      const counterRow = await tx.$queryRaw<Array<{ lastValue: number }>>`
        INSERT INTO "TagCounter" ("companyId", "prefix", "lastValue", "updatedAt")
        VALUES (${companyId}, ${barcodePrefix}, 1, CURRENT_TIMESTAMP)
        ON CONFLICT ("companyId", "prefix")
        DO UPDATE SET "lastValue" = "TagCounter"."lastValue" + 1, "updatedAt" = CURRENT_TIMESTAMP
        RETURNING "lastValue"
      `
      const seq = counterRow[0]?.lastValue ?? 1
      let candidateSeq = seq
      let pieceBarcode = dto.customBarcode?.trim() || `${barcodePrefix}-${String(candidateSeq).padStart(6, '0')}`
      while (await tx.inventoryItem.findFirst({ where: { barcode: pieceBarcode } })) {
        candidateSeq += 1
        pieceBarcode = `${barcodePrefix}-${String(candidateSeq).padStart(6, '0')}`
      }

      let pieceSku = `${baseMaterialSku}-${pieceBarcode}`
      while (await tx.inventoryItem.findFirst({ where: { sku: pieceSku } })) {
        candidateSeq += 1
        pieceBarcode = `${barcodePrefix}-${String(candidateSeq).padStart(6, '0')}`
        pieceSku = `${baseMaterialSku}-${pieceBarcode}`
      }

      const batchLot = dto.batchLot?.trim() || dto.supplierLotNo?.trim() || `LOT-${Date.now().toString(36).toUpperCase()}`

      // 6. Create InventoryItem
      const invItem = await tx.inventoryItem.create({
        data: {
          companyId,
          branchId: resolvedBranchId,
          warehouseId: warehouse.id,
          locationId: location?.id || null,
          productId: product.id,
          categoryId: category.id,
          name: dto.name.trim(),
          sku: pieceSku,
          barcode: pieceBarcode,
          itemCode: pieceBarcode,
          itemType: dto.materialCategory,
          purity: dto.purity || null,
          grossWeight: isBullion ? new Prisma.Decimal(canonicalGrossWeight) : new Prisma.Decimal(0),
          netWeight: isBullion ? new Prisma.Decimal(canonicalGrossWeight) : new Prisma.Decimal(0),
          fineWeight: isBullion ? new Prisma.Decimal(canonicalFineWeight) : new Prisma.Decimal(0),
          stoneWeight: new Prisma.Decimal(0),
          quantity: new Prisma.Decimal(canonicalQuantity),
          unit: canonicalUnit,
          costPrice: new Prisma.Decimal(unitCost),
          sellingPrice: new Prisma.Decimal(sellingPrice),
          batchLot: batchLot,
          serialNumber: dto.assayCertificate || dto.supplierLotNo || null,
          status: 'IN_STOCK',
          metadata: {
            isQuickGenericItem: true,
            idempotencyKey: dto.idempotencyKey || null,
            materialCategory: dto.materialCategory,
            materialType: dto.materialType || null,
            materialForm: dto.materialForm || null,
            metalType: metalUpper,
            grade: dto.grade || null,
            brand: dto.brand || null,
            assayerName: dto.assayerName || null,
            assayCertificate: dto.assayCertificate || null,
            supplierId: dto.supplierId || null,
            supplierName: dto.supplierName || null,
            purchaseInvoiceNo: dto.purchaseInvoiceNo || null,
            purchaseDate: dto.purchaseDate || new Date().toISOString().split('T')[0],
            purchaseType: dto.purchaseType || 'SUPPLIER_PURCHASE',
            purchaseRate: purchaseRate,
            subtotal: subtotal,
            taxRate: taxRate,
            taxAmount: taxAmount,
            otherCharges: otherCharges,
            totalCost: totalCost,
            unitCost: unitCost,
            reorderLevel: dto.reorderLevel || null,
            notes: dto.notes || null,
          },
        },
      })

      // 7. Record Immutable InventoryLedger Entry
      let movNumber = `MOV-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`
      try {
        movNumber = await generateSequenceCode(tx, companyId, 'MOV', 6, async (code) => {
          return Boolean(await tx.inventoryLedger.findUnique({ where: { movementNumber: code } }))
        })
      } catch {
        // fallback
      }

      const movementType = dto.purchaseType === 'OPENING_STOCK'
        ? 'OPENING_BALANCE'
        : dto.purchaseType === 'STOCK_ADJUSTMENT'
        ? 'ADJUSTMENT'
        : 'RECEIPT'

      const ledger = await tx.inventoryLedger.create({
        data: {
          movementNumber: movNumber,
          companyId,
          branchId: resolvedBranchId,
          destWarehouseId: warehouse.id,
          destLocationId: location?.id || null,
          productId: product.id,
          inventoryItemId: invItem.id,
          movementType,
          quantity: new Prisma.Decimal(canonicalQuantity),
          grossWeight: isBullion ? new Prisma.Decimal(canonicalGrossWeight) : new Prisma.Decimal(0),
          netWeight: isBullion ? new Prisma.Decimal(canonicalGrossWeight) : new Prisma.Decimal(0),
          fineWeight: isBullion ? new Prisma.Decimal(canonicalFineWeight) : new Prisma.Decimal(0),
          unit: canonicalUnit,
          referenceType: dto.purchaseType || 'SUPPLIER_PURCHASE',
          referenceId: dto.purchaseInvoiceNo?.trim() || movNumber,
          batchLot: batchLot,
          serialNumber: dto.assayCertificate || null,
          performedByUserId: userId || null,
          notes: `${categoryName}: ${dto.name} (${pieceBarcode}) | Invoice: ${dto.purchaseInvoiceNo || 'Direct Inward'}`,
        },
      })

      // 8. Update Canonical StockBalance
      let stockBalance: any = null
      if (product.id && warehouse.id) {
        let existingBal = await tx.stockBalance.findFirst({
          where: {
            companyId,
            productId: product.id,
            warehouseId: warehouse.id,
            locationId: location?.id || null,
          },
        })
        if (!existingBal && location?.id) {
          existingBal = await tx.stockBalance.findFirst({
            where: {
              companyId,
              productId: product.id,
              warehouseId: warehouse.id,
            },
          })
        }

        if (existingBal) {
          stockBalance = await tx.stockBalance.update({
            where: { id: existingBal.id },
            data: {
              quantityOnHand: { increment: canonicalQuantity },
              quantityAvailable: { increment: canonicalQuantity },
              totalGrossWeight: { increment: canonicalGrossWeight },
              totalNetWeight: { increment: canonicalGrossWeight },
              totalFineWeight: { increment: canonicalFineWeight },
              lastMovementAt: new Date(),
            },
          })
        } else {
          stockBalance = await tx.stockBalance.create({
            data: {
              companyId,
              branchId: resolvedBranchId,
              productId: product.id,
              warehouseId: warehouse.id,
              locationId: location?.id || null,
              quantityOnHand: new Prisma.Decimal(canonicalQuantity),
              quantityReserved: new Prisma.Decimal(0),
              quantityAvailable: new Prisma.Decimal(canonicalQuantity),
              totalGrossWeight: new Prisma.Decimal(canonicalGrossWeight),
              totalNetWeight: new Prisma.Decimal(canonicalGrossWeight),
              totalFineWeight: new Prisma.Decimal(canonicalFineWeight),
              lastMovementAt: new Date(),
            },
          })
        }
      }

      // 9. Metal Receipt & Metal Ledger Integration for Bullion
      let metalReceipt = null
      let metalLedgerRef = null
      if (isBullion && metalUpper && tx.metalReceipt && tx.metalLedgerReference) {
        try {
          const mrcpNumber = `MRCP-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 6).toUpperCase()}`
          metalReceipt = await tx.metalReceipt.create({
            data: {
              receiptNumber: mrcpNumber,
              companyId,
              branchId: resolvedBranchId,
              supplierId: dto.supplierId || null,
              metalType: metalUpper,
              purity: dto.purity || '999',
              grossWeight: new Prisma.Decimal(canonicalGrossWeight),
              netWeight: new Prisma.Decimal(canonicalGrossWeight),
              fineWeight: new Prisma.Decimal(canonicalFineWeight),
              warehouseId: warehouse.id,
              locationId: location?.id || null,
              batchLot: batchLot,
              ratePerGram: new Prisma.Decimal(canonicalGrossWeight > 0 ? subtotal / canonicalGrossWeight : purchaseRate),
              metalValue: new Prisma.Decimal(subtotal),
              receivedById: userId || null,
              notes: `Generic Inward: ${dto.name} (${pieceBarcode}) | Invoice: ${dto.purchaseInvoiceNo || 'N/A'}`,
            },
          })

          const mlrNumber = `MLR-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 6).toUpperCase()}`
          metalLedgerRef = await tx.metalLedgerReference.create({
            data: {
              transactionNumber: mlrNumber,
              companyId,
              branchId: resolvedBranchId,
              transactionType: 'METAL_RECEIPT',
              metalType: metalUpper,
              purity: dto.purity || '999',
              creditWeight: new Prisma.Decimal(canonicalGrossWeight),
              fineWeight: new Prisma.Decimal(canonicalFineWeight),
              referenceType: 'METAL_RECEIPT',
              referenceId: metalReceipt.id,
              inventoryLedgerId: ledger.id,
              warehouseId: warehouse.id,
              notes: `Loose ${metalUpper} Bullion inward from supplier ${dto.supplierName || 'Direct'}`,
            },
          })
        } catch {
          // non-blocking
        }
      }

      return {
        success: true,
        message: `Successfully received ${canonicalQuantity} ${canonicalUnit.toLowerCase()} of ${dto.name} into ${warehouse.name}.`,
        barcode: pieceBarcode,
        item: {
          id: invItem.id,
          sku: invItem.sku,
          barcode: invItem.barcode,
          itemCode: invItem.itemCode,
          name: invItem.name,
          productId: product.id,
          productSku: product.sku,
          purchaseInvoiceNo: dto.purchaseInvoiceNo || null,
          materialCategory: dto.materialCategory,
          metalType: metalUpper,
          purity: dto.purity || null,
          grossWeight: canonicalGrossWeight,
          netWeight: canonicalGrossWeight,
          fineWeight: canonicalFineWeight,
          quantity: canonicalQuantity,
          unit: canonicalUnit,
          costPrice: unitCost,
          sellingPrice: sellingPrice,
          batchLot: batchLot,
          warehouseId: warehouse.id,
          warehouseName: warehouse.name,
          locationId: location?.id || null,
          locationName: location ? `${location.zone || ''}-${location.rack || ''}-${location.bin || ''}` : null,
          metalReceiptId: metalReceipt?.id || null,
          ledgerMovementId: ledger.id,
          createdAt: invItem.createdAt,
        },
        material: {
          id: product.id,
          sku: product.sku,
          name: product.name,
          productType: product.productType,
          categoryId: product.categoryId,
          metalType: product.metalType,
          purity: product.purity,
        },
        product: {
          id: product.id,
          sku: product.sku,
          name: product.name,
          productType: product.productType,
          categoryId: product.categoryId,
          metalType: product.metalType,
          purity: product.purity,
        },
        ledger: {
          id: ledger.id,
          movementNumber: ledger.movementNumber,
          movementType: ledger.movementType,
          grossWeight: Number(ledger.grossWeight),
          netWeight: Number(ledger.netWeight),
          fineWeight: Number(ledger.fineWeight),
          quantity: Number(ledger.quantity),
          unit: ledger.unit,
        },
        balance: stockBalance
          ? {
              id: stockBalance.id,
              currentQuantity: Number(stockBalance.quantityOnHand ?? 1),
              totalGrossWeight: Number(stockBalance.totalGrossWeight ?? canonicalGrossWeight),
              totalFineWeight: Number(stockBalance.totalFineWeight ?? canonicalFineWeight),
            }
          : null,
        metalReceipt: metalReceipt
          ? {
              id: metalReceipt.id,
              metal: metalReceipt.metalType || 'GOLD',
              weight: Number(metalReceipt.grossWeight ?? canonicalGrossWeight),
              pureWeight: Number(metalReceipt.fineWeight ?? canonicalFineWeight),
              status: 'RECEIVED',
            }
          : null,
        metalLedgerReference: metalLedgerRef
          ? {
              id: metalLedgerRef.id,
              inventoryLedgerId: metalLedgerRef.inventoryLedgerId,
            }
          : null,
        valuation: {
          purchaseRate,
          subtotal,
          taxRate,
          taxAmount,
          otherCharges,
          totalCost,
          unitCost,
        },
      }
    }

    try {
      if (typeof db.$transaction === 'function') {
        return await db.$transaction(execute, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
      }
      return await execute(db)
    } catch (err: unknown) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const target = err.meta?.target
        const fieldStr = Array.isArray(target) ? target.join(', ') : String(target || 'unique field')
        throw new ConflictError(`A generic material item with matching unique field '${fieldStr}' already exists in the system.`)
      }
      throw err
    }
  }

  // ─── Find Generic Materials ────────────────────────────────────────────────
  async findGenericMaterials(
    scope: { companyId: string; branchId?: string },
    options: any = {}
  ) {
    const db = (this as any).client || prisma
    const where: any = {
      companyId: scope.companyId,
      itemType: { in: ['GOLD_BULLION', 'SILVER_BULLION', 'PLATINUM_BULLION', 'RAW_MATERIAL', 'CONSUMABLE'] },
      ...(scope.branchId && { branchId: scope.branchId }),
    }

    if (options.materialCategory && options.materialCategory !== 'ALL') {
      where.itemType = options.materialCategory
    }

    if (options.warehouseId && options.warehouseId !== 'ALL') {
      where.warehouseId = options.warehouseId
    }

    if (options.search) {
      const q = String(options.search).trim()
      where.AND = [
        {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { sku: { contains: q, mode: 'insensitive' } },
            { barcode: { contains: q, mode: 'insensitive' } },
            { itemCode: { contains: q, mode: 'insensitive' } },
            { batchLot: { contains: q, mode: 'insensitive' } },
          ],
        },
      ]
    }

    const items = await db.inventoryItem.findMany({
      where,
      include: {
        warehouse: true,
        product: true,
        design: true,
        cadModel: true,
        category: true,
        location: true,
      },
      orderBy: { createdAt: 'desc' },
      take: options.limit ? Number(options.limit) : 100,
    })

    return items.map((item: any) => {
      const meta = (item.metadata as any) || {}
      return {
        id: item.id,
        productId: item.productId,
        product: item.product || null,
        sku: item.sku,
        barcode: item.barcode || item.itemCode,
        name: item.name,
        designId: item.designId || null,
        design: item.design || null,
        cadModelId: item.cadModelId || null,
        cadModel: item.cadModel || null,
        designCode: item.design?.designNumber || null,
        materialCategory: item.itemType,
        metalType: meta.metalType || item.product?.metalType || null,
        purity: item.purity || meta.purity || null,
        grossWeight: Number(item.grossWeight || 0),
        netWeight: Number(item.netWeight || 0),
        fineWeight: Number(item.fineWeight || 0),
        quantity: Number(item.quantity || 0),
        unit: item.unit,
        costPrice: Number(item.costPrice || 0),
        sellingPrice: Number(item.sellingPrice || 0),
        status: item.status,
        batchLot: item.batchLot,
        supplierId: meta.supplierId || null,
        supplierName: meta.supplierName || null,
        purchaseInvoiceNo: meta.purchaseInvoiceNo || null,
        purchaseDate: meta.purchaseDate || null,
        warehouseId: item.warehouseId || null,
        warehouseName: item.warehouse?.name || 'Main Vault',
        locationName: item.location ? `${item.location.zone || ''}-${item.location.rack || ''}-${item.location.bin || ''}` : null,
        grade: meta.grade || null,
        brand: meta.brand || null,
        notes: meta.notes || null,
        createdAt: item.createdAt,
      }
    })
  }
}

export const inventoryRepository = new InventoryRepository()
