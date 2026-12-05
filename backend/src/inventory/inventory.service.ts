import type { Tag } from '@prisma/client'
import { calculateFineWeight as calculateFineWeightByPurity, inventoryRepository, InventoryRepository } from './inventory.repository'
import { prisma } from '../lib/prisma'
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
  UpsertLowStockThresholdDto,
  InventoryItemRecord,
  InventoryLedgerRecord,
  StockBalanceRecord,
  StockTransferRecord,
  StockAdjustmentRecord,
  StockCountSessionRecord,
  StockCountSearchResult,
  UpdateStockCountItemDto,
  InventorySummaryMetrics,
  InventoryReconciliationReport,
} from './inventory.types'
import { NotFoundError, BadRequestError, ForbiddenError } from '../common/errors/app-error'
import type { Prisma } from '@prisma/client'
import { reserveItemCode } from './item-code'

export class InventoryService {
  constructor(private readonly repo: InventoryRepository = inventoryRepository) {}

  async reserveNextItemCode(companyId: string, itemType: string) {
    return prisma.$transaction(tx => reserveItemCode(tx, companyId, itemType))
  }

  // ─── Fine Weight Calculator (Exact Decimal Math) ──────────────────────────
  calculateFineWeight(netWeight: number, purity?: string): number {
    if (!purity) return netWeight
    return calculateFineWeightByPurity(netWeight, purity)
  }

  // ─── Inventory Items Listing & Search ─────────────────────────────────────
  async listItems(
    scope: Prisma.InventoryItemWhereInput,
    options: {
      page?: number | undefined
      limit?: number | undefined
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
  ) {
    const page = Math.max(1, options.page || 1)
    const limit = Math.min(500, Math.max(1, options.limit || 25))
    const skip = (page - 1) * limit

    const { records, total } = await this.repo.findItems(scope, {
      skip,
      take: limit,
      search: options.search,
      branchId: options.branchId,
      warehouseId: options.warehouseId,
      locationId: options.locationId,
      itemType: options.itemType,
      status: options.status,
      eligibleOnly: options.eligibleOnly,
      sortBy: options.sortBy,
      sortOrder: options.sortOrder,
      startDate: options.startDate,
      endDate: options.endDate,
    })

    return {
      items: records,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    }
  }

  async getItemById(id: string, scope: Prisma.InventoryItemWhereInput = {}): Promise<InventoryItemRecord> {
    const record = await this.repo.findItemById(id, scope)
    if (!record) {
      throw new NotFoundError(`Inventory item with ID '${id}' was not found.`)
    }
    return record
  }

  async lookupBarcodeOrSku(identifier: string, scope: Prisma.InventoryItemWhereInput = {}): Promise<InventoryItemRecord> {
    const trimmed = (identifier || '').trim()
    if (!trimmed) {
      throw new BadRequestError('Search query or identifier is required.')
    }
    const record = await this.repo.findBySkuOrBarcode(trimmed, scope)
    if (!record) {
      throw new NotFoundError(`Inventory item matching '${trimmed}' was not found.`)
    }
    return record
  }

  async searchCountItem(
    sessionId: string,
    identifier: string,
    scope: Prisma.StockCountSessionWhereInput = {}
  ): Promise<StockCountSearchResult> {
    const trimmed = (identifier || '').trim()
    if (!trimmed) {
      throw new BadRequestError('Search query or barcode is required.')
    }
    try {
      return await this.repo.searchCountItem(sessionId, trimmed, scope)
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'SESSION_NOT_FOUND') {
          throw new NotFoundError(`Stock count session '${sessionId}' was not found.`)
        }
        if (err.message === 'SEARCH_QUERY_REQUIRED') {
          throw new BadRequestError('Search query or barcode is required.')
        }
      }
      throw err
    }
  }

  // ─── Stock Receipts ───────────────────────────────────────────────────────
  async receiveStock(dto: CreateStockReceiptDto, userId?: string): Promise<{
    item: InventoryItemRecord;
    ledger: InventoryLedgerRecord;
    tag?: Tag | null;
    items?: InventoryItemRecord[];
    ledgers?: InventoryLedgerRecord[];
    tags?: Tag[];
  }> {
    let targetWarehouseId = dto.warehouseId?.trim()

    if (!targetWarehouseId && dto.warehouseName) {
      const trimmedName = dto.warehouseName.trim()
      let wh = await prisma.warehouse.findFirst({
        where: {
          name: { equals: trimmedName, mode: 'insensitive' },
          companyId: dto.companyId,
        },
      })
      if (!wh) {
        wh = await prisma.warehouse.create({
          data: {
            name: trimmedName,
            companyId: dto.companyId,
            branchId: dto.branchId || null,
            status: 'ACTIVE',
          },
        })
      }
      targetWarehouseId = wh.id
    }

    if (!targetWarehouseId) {
      throw new BadRequestError('A valid warehouse selection or warehouse name is required.')
    }

    const calculatedFineWeight = dto.fineWeight !== undefined ? dto.fineWeight : this.calculateFineWeight(dto.netWeight, dto.purity)

    return this.repo.createReceipt(
      {
        ...dto,
        warehouseId: targetWarehouseId,
        fineWeight: calculatedFineWeight,
      },
      userId
    )
  }

  // ─── Stock Issues ─────────────────────────────────────────────────────────
  async issueStock(
    dto: CreateStockIssueDto,
    scope: Prisma.InventoryItemWhereInput = {},
    userId?: string
  ): Promise<{ ledger: InventoryLedgerRecord; updatedItem?: InventoryItemRecord }> {
    try {
      return await this.repo.createIssue(dto, scope, userId)
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'ITEM_NOT_FOUND') {
          throw new NotFoundError('Target inventory item was not found.')
        }
        if (err.message.startsWith('ITEM_NOT_AVAILABLE') || err.message.startsWith('INSUFFICIENT_STOCK')) {
          throw new BadRequestError(err.message)
        }
      }
      throw err
    }
  }

  async requestTransfer(dto: RequestStockTransferDto, userId: string, warehouseScope: Prisma.WarehouseWhereInput = {}): Promise<StockTransferRecord> {
    try {
      return await this.repo.createTransfer(dto, userId, warehouseScope)
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('TRANSFER_SOURCE_FORBIDDEN')) {
        throw new ForbiddenError('You do not have permission to transfer stock from this source warehouse.')
      }
      if (err instanceof Error && err.message.startsWith('ITEM_NOT_FOUND')) {
        throw new NotFoundError(err.message)
      }
      if (err instanceof Error && /TRANSFER_|ITEM_NOT_|ITEM_WAREHOUSE|ITEM_LOCATION|ITEM_BRANCH_MISMATCH|INELIGIBLE_ITEM|INSUFFICIENT_STOCK|INVALID_TRANSFER/.test(err.message)) {
        throw new BadRequestError(err.message)
      }
      throw err
    }
  }

  async listTransfers(scope: Prisma.StockTransferWhereInput, options: Parameters<InventoryRepository['findTransfers']>[1] = {}) {
    return this.repo.findTransfers(scope, options)
  }

  async listEligibleTransitTransfers(companyId: string, sourceBranchId?: string) {
    return this.repo.findEligibleInterBranchTransfers(companyId, sourceBranchId)
  }

  async getTransfer(id: string, scope: Prisma.StockTransferWhereInput): Promise<StockTransferRecord> {
    try {
      return await this.repo.getTransfer(id, scope)
    } catch (err) {
      if (err instanceof Error && err.message === 'TRANSFER_NOT_FOUND') throw new NotFoundError(`Transfer order '${id}' was not found.`)
      throw err
    }
  }

  async getTransferSummary(scope: Prisma.StockTransferWhereInput, userBranchId?: string) {
    return this.repo.getTransferSummary(scope, userBranchId)
  }

  async approveTransfer(
    id: string,
    userId: string,
    scope: Prisma.StockTransferWhereInput = {},
    allocation?: ApproveStockTransferDto,
  ): Promise<StockTransferRecord> {
    try {
      return await this.repo.approveTransfer(id, userId, scope, allocation)
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'TRANSFER_NOT_FOUND') throw new NotFoundError(`Transfer order '${id}' was not found.`)
        if (
          err.message.startsWith('TRANSFER_INVALID_STATUS') ||
          err.message.startsWith('TRANSFER_SOURCE') ||
          err.message.startsWith('ITEM_NOT_') ||
          err.message.startsWith('INSUFFICIENT_STOCK')
        ) throw new BadRequestError(err.message)
      }
      throw err
    }
  }

  async allocateTransfer(
    id: string,
    userId: string,
    scope: Prisma.StockTransferWhereInput = {},
    allocation: AllocateStockTransferDto,
  ): Promise<StockTransferRecord> {
    try {
      return await this.repo.allocateTransfer(id, userId, scope, allocation)
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'TRANSFER_NOT_FOUND') throw new NotFoundError(`Transfer order '${id}' was not found.`)
        if (
          err.message.startsWith('TRANSFER_INVALID_STATUS') ||
          err.message.startsWith('TRANSFER_SOURCE') ||
          err.message.startsWith('DUPLICATE_ALLOCATION') ||
          err.message.startsWith('ITEM_NOT_') ||
          err.message.startsWith('INELIGIBLE_ITEM') ||
          err.message.startsWith('INSUFFICIENT_STOCK')
        ) throw new BadRequestError(err.message)
      }
      throw err
    }
  }

  async markReadyForDispatch(
    id: string,
    userId: string,
    scope: Prisma.StockTransferWhereInput = {},
  ): Promise<StockTransferRecord> {
    try {
      return await this.repo.markReadyForDispatch(id, userId, scope)
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'TRANSFER_NOT_FOUND') throw new NotFoundError(`Transfer order '${id}' was not found.`)
        if (
          err.message.startsWith('TRANSFER_INVALID_STATUS') ||
          err.message.startsWith('TRANSFER_SOURCE') ||
          err.message.startsWith('TRANSFER_EMPTY') ||
          err.message.startsWith('ALLOCATION_INCOMPLETE') ||
          err.message.startsWith('ITEM_NOT_')
        ) throw new BadRequestError(err.message)
      }
      throw err
    }
  }

  async dispatchTransfer(
    id: string,
    userId: string,
    scope: Prisma.StockTransferWhereInput = {},
    transitDetails?: InterBranchTransitDispatchInput,
  ): Promise<StockTransferRecord> {
    try {
      return await this.repo.dispatchTransfer(id, userId, scope, transitDetails)
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'TRANSFER_NOT_FOUND') throw new NotFoundError(`Transfer order '${id}' was not found.`)
        if (
          err.message.startsWith('TRANSFER_INVALID_STATUS') ||
          err.message.startsWith('TRANSFER_NOT_READY') ||
          err.message.startsWith('INTER_BRANCH_TRANSIT') ||
          err.message.startsWith('TRANSIT_DISPATCH') ||
          err.message.startsWith('TRANSIT_DETAILS') ||
          err.message.startsWith('ITEM_NOT_AVAILABLE') ||
          err.message.startsWith('INSUFFICIENT_STOCK')
        ) throw new BadRequestError(err.message)
      }
      throw err
    }
  }

  async cancelTransferWithReason(id: string, userId: string, reason: string, scope: Prisma.StockTransferWhereInput = {}): Promise<StockTransferRecord> {
    try {
      return await this.repo.cancelTransfer(id, userId, reason, scope)
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'TRANSFER_NOT_FOUND') throw new NotFoundError(`Transfer order '${id}' was not found.`)
        if (err.message.startsWith('TRANSFER_INVALID_STATUS') || err.message.startsWith('ITEM_NOT_AVAILABLE') || err.message.startsWith('INSUFFICIENT_STOCK')) throw new BadRequestError(err.message)
      }
      throw err
    }
  }

  async rejectTransfer(id: string, userId: string, reason: string, scope: Prisma.StockTransferWhereInput = {}): Promise<StockTransferRecord> {
    try {
      return await this.repo.rejectTransfer(id, userId, reason, scope)
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'TRANSFER_NOT_FOUND') throw new NotFoundError(`Transfer order '${id}' was not found.`)
        if (err.message.startsWith('TRANSFER_INVALID_STATUS') || err.message.startsWith('ITEM_NOT_AVAILABLE') || err.message.startsWith('INSUFFICIENT_STOCK')) throw new BadRequestError(err.message)
      }
      throw err
    }
  }

  async receiveTransfer(
    id: string,
    userId: string,
    scope: Prisma.StockTransferWhereInput = {},
    receipt?: string | ReceiveStockTransferDto,
  ): Promise<StockTransferRecord> {
    try {
      return await this.repo.receiveTransfer(id, userId, scope, receipt)
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'TRANSFER_NOT_FOUND') throw new NotFoundError(`Transfer order '${id}' was not found.`)
        if (
          err.message.startsWith('TRANSFER_INVALID_STATUS') ||
          err.message.startsWith('ITEM_NOT_AVAILABLE') ||
          err.message.startsWith('INSUFFICIENT_STOCK') ||
          err.message.startsWith('TRANSIT_RECEIPT')
        ) throw new BadRequestError(err.message)
      }
      throw err
    }
  }

  // ─── Stock Adjustments ────────────────────────────────────────────────────
  async listAdjustments(
    scope: Prisma.StockAdjustmentWhereInput,
    options: { page?: number | undefined; limit?: number | undefined; reason?: string | undefined } = {}
  ) {
    const page = Math.max(1, options.page || 1)
    const limit = Math.min(500, Math.max(1, options.limit || 25))
    const skip = (page - 1) * limit

    const { records, total } = await this.repo.findAdjustments(scope, {
      skip,
      take: limit,
      reason: options.reason,
    })

    return {
      items: records,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    }
  }

  async createAdjustment(dto: CreateStockAdjustmentDto, userId: string): Promise<StockAdjustmentRecord> {
    try {
      return await this.repo.createAdjustment(dto, userId)
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'ITEM_NOT_FOUND') throw new NotFoundError('Target inventory item was not found.')
        if (err.message.startsWith('WAREHOUSE_NOT_FOUND')) throw new NotFoundError(err.message)
        if (err.message.startsWith('ITEM_COMPANY_MISMATCH')) throw new ForbiddenError(err.message)
        if (err.message.startsWith('ITEM_WAREHOUSE_MISMATCH')) throw new BadRequestError(err.message)
        if (err.message.startsWith('INELIGIBLE_ITEM')) throw new BadRequestError(err.message)
        if (err.message.startsWith('INSUFFICIENT_STOCK')) throw new BadRequestError(err.message)
        if (err.message.includes('cannot be negative') || err.message.includes('must be greater than')) {
          throw new BadRequestError(err.message)
        }
      }
      throw err
    }
  }

  async updateAdjustment(
    id: string,
    dto: UpdateStockAdjustmentDto,
    userId: string,
    scope?: Prisma.StockAdjustmentWhereInput
  ): Promise<StockAdjustmentRecord> {
    try {
      return await this.repo.updateAdjustment(id, dto, userId, scope)
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'ADJUSTMENT_NOT_FOUND') throw new NotFoundError('Stock adjustment record was not found.')
        if (err.message.startsWith('INSUFFICIENT_STOCK')) throw new BadRequestError(err.message)
      }
      throw err
    }
  }

  async getAdjustmentHistory(
    id: string,
    scope?: Prisma.StockAdjustmentWhereInput
  ) {
    try {
      return await this.repo.getAdjustmentHistory(id, scope)
    } catch (err) {
      if (err instanceof Error && err.message === 'ADJUSTMENT_NOT_FOUND') {
        throw new NotFoundError('Stock adjustment record was not found.')
      }
      throw err
    }
  }

  // ─── Stock Count Sessions ─────────────────────────────────────────────────
  async listCountSessions(
    scope: Prisma.StockCountSessionWhereInput,
    options: { page?: number | undefined; limit?: number | undefined; status?: string | undefined } = {}
  ) {
    const page = Math.max(1, options.page || 1)
    const limit = Math.min(500, Math.max(1, options.limit || 25))
    const skip = (page - 1) * limit

    const { records, total } = await this.repo.findCountSessions(scope, {
      skip,
      take: limit,
      status: options.status,
    })

    return {
      items: records,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    }
  }

  async getCountSessionById(id: string, scope: Prisma.StockCountSessionWhereInput = {}): Promise<StockCountSessionRecord> {
    const record = await this.repo.findCountSessionById(id, scope)
    if (!record) {
      throw new NotFoundError(`Stock count session '${id}' was not found.`)
    }
    return record
  }

  async createCountSession(dto: CreateStockCountSessionDto, userId: string): Promise<StockCountSessionRecord> {
    try {
      return await this.repo.createCountSession(dto, userId)
    } catch (err) {
      if (err instanceof Error) {
        if (err.message.startsWith('WAREHOUSE_NOT_FOUND')) {
          throw new NotFoundError(err.message.replace(/^WAREHOUSE_NOT_FOUND:\s*/, ''))
        }
        if (err.message.startsWith('WAREHOUSE_AMBIGUOUS')) {
          throw new BadRequestError(err.message.replace(/^WAREHOUSE_AMBIGUOUS:\s*/, ''))
        }
        if (err.message.startsWith('DUPLICATE_ACTIVE_SESSION')) {
          throw new BadRequestError(err.message.replace(/^DUPLICATE_ACTIVE_SESSION:\s*/, ''))
        }
        if (err.message.startsWith('WAREHOUSE_FORBIDDEN')) {
          throw new ForbiddenError(err.message.replace(/^WAREHOUSE_FORBIDDEN:\s*/, ''))
        }
      }
      throw err
    }
  }

  async updateCountItem(
    sessionId: string,
    itemId: string,
    dto: UpdateStockCountItemDto,
    scope: Prisma.StockCountSessionWhereInput = {}
  ): Promise<StockCountSessionRecord> {
    try {
      return await this.repo.updateCountItem(sessionId, itemId, dto, scope)
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'SESSION_NOT_FOUND') throw new NotFoundError(`Stock count session '${sessionId}' was not found.`)
        if (err.message === 'ITEM_NOT_FOUND') throw new NotFoundError(`Count item '${itemId}' was not found in session.`)
        if (err.message.startsWith('CANNOT_MODIFY_APPROVED_SESSION')) {
          throw new BadRequestError(err.message.replace(/^CANNOT_MODIFY_APPROVED_SESSION:\s*/, ''))
        }
      }
      throw err
    }
  }

  async approveCountSession(id: string, userId: string, scope: Prisma.StockCountSessionWhereInput = {}): Promise<StockCountSessionRecord> {
    try {
      return await this.repo.approveCountSession(id, userId, scope)
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'SESSION_NOT_FOUND') {
          throw new NotFoundError(`Stock count session '${id}' was not found.`)
        }
        if (err.message.startsWith('SESSION_ALREADY_APPROVED')) {
          throw new BadRequestError(err.message.replace(/^SESSION_ALREADY_APPROVED:\s*/, ''))
        }
        if (err.message.startsWith('CANNOT_APPROVE_INCOMPLETE')) {
          throw new BadRequestError(err.message.replace(/^CANNOT_APPROVE_INCOMPLETE:\s*/, ''))
        }
      }
      throw err
    }
  }

  async reopenCountSession(
    id: string,
    userId: string,
    notes?: string,
    scope: Prisma.StockCountSessionWhereInput = {}
  ): Promise<StockCountSessionRecord> {
    try {
      return await this.repo.reopenCountSession(id, userId, notes, scope)
    } catch (err) {
      if (err instanceof Error && err.message === 'SESSION_NOT_FOUND') {
        throw new NotFoundError(`Stock count session '${id}' was not found.`)
      }
      throw err
    }
  }

  // ─── Balances & Ledgers ───────────────────────────────────────────────────
  async getStockBalances(scope: Prisma.StockBalanceWhereInput): Promise<StockBalanceRecord[]> {
    return this.repo.findStockBalances(scope)
  }

  async getLedgerMovements(
    scope: Prisma.InventoryLedgerWhereInput,
    options: {
      page?: number | undefined
      limit?: number | undefined
      movementType?: string | undefined
      warehouseId?: string | undefined
      metalType?: string | undefined
      search?: string | undefined
    } = {}
  ) {
    const page = Math.max(1, options.page || 1)
    const limit = Math.min(500, Math.max(1, options.limit || 25))
    const skip = (page - 1) * limit

    const { records, total } = await this.repo.findLedgerMovements(scope, {
      skip,
      take: limit,
      movementType: options.movementType,
      warehouseId: options.warehouseId,
      metalType: options.metalType,
      search: options.search,
    })

    return {
      items: records,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    }
  }

  // ─── Low Stock Thresholds & Alerts ────────────────────────────────────────
  async setLowStockThreshold(dto: UpsertLowStockThresholdDto) {
    return this.repo.upsertLowStockThreshold(dto)
  }

  async getLowStockAlerts(companyId: string) {
    return this.repo.findLowStockAlerts(companyId)
  }

  // ─── Summary & KPIs ───────────────────────────────────────────────────────
  async getSummaryMetrics(scope: Prisma.InventoryItemWhereInput): Promise<InventorySummaryMetrics> {
    return this.repo.getSummaryMetrics(scope)
  }

  // ─── Reconciliation Report ────────────────────────────────────────────────
  async getReconciliationReport(scope: Prisma.InventoryItemWhereInput, warehouseId?: string): Promise<InventoryReconciliationReport> {
    return this.repo.getReconciliationReport(scope, warehouseId)
  }

  // ─── Ready-Made Finished Jewellery ─────────────────────────────────────────
  async createReadyMadeJewellery(
    dto: CreateReadyMadeJewelleryDto,
    companyId: string,
    branchId?: string,
    userId?: string
  ) {
    return this.repo.createReadyMadeJewellery(dto, companyId, branchId, userId)
  }

  async listReadyMadeJewellery(
    scope: { companyId: string; branchId?: string },
    options: any = {}
  ) {
    return this.repo.findReadyMadeJewellery(scope, options)
  }

  // ─── Quick Generic Item (Loose Bullion & Workshop Raw Materials) ───────────
  async createGenericMaterial(
    dto: CreateGenericMaterialDto,
    companyId: string,
    branchId?: string,
    userId?: string
  ) {
    return this.repo.createGenericMaterial(dto, companyId, branchId, userId)
  }

  async listGenericMaterials(
    scope: { companyId: string; branchId?: string },
    options: any = {}
  ) {
    return this.repo.findGenericMaterials(scope, options)
  }
}

export const inventoryService = new InventoryService()
