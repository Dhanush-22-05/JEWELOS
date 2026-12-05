import { warehousesRepository, WarehousesRepository, type BinOperationAuthContext } from './warehouses.repository'
import type {
  CreateWarehouseDto,
  UpdateWarehouseDto,
  CreateWarehouseLocationDto,
  UpdateWarehouseLocationDto,
  CreateBarcodeBinDto,
  MoveStockLocationDto,
  BulkAssignStockLocationDto,
  WarehouseRecord,
  WarehouseLocationRecord,
  BinDetailRecord,
  BinMovementHistoryRecord,
} from './warehouses.types'
import { NotFoundError } from '../common/errors/app-error'
import type { Prisma } from '@prisma/client'

export class WarehousesService {
  constructor(private readonly repo: WarehousesRepository = warehousesRepository) {}

  async list(scope: Prisma.WarehouseWhereInput): Promise<WarehouseRecord[]> {
    return this.repo.findMany(scope)
  }

  async getById(id: string, scope: Prisma.WarehouseWhereInput = {}): Promise<WarehouseRecord> {
    const record = await this.repo.findById(id, scope)
    if (!record) {
      throw new NotFoundError(`Warehouse with ID '${id}' was not found.`)
    }
    return record
  }

  async create(dto: CreateWarehouseDto): Promise<WarehouseRecord> {
    return this.repo.create(dto)
  }

  async update(id: string, dto: UpdateWarehouseDto, scope: Prisma.WarehouseWhereInput = {}): Promise<WarehouseRecord> {
    try {
      return await this.repo.update(id, dto, scope)
    } catch (err) {
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        throw new NotFoundError(`Warehouse with ID '${id}' was not found.`)
      }
      throw err
    }
  }

  // ——— Locations / Bins ——————————————————————————————————————————————————————
  async listLocations(warehouseId: string, scope: Prisma.WarehouseWhereInput = {}): Promise<WarehouseLocationRecord[]> {
    await this.getById(warehouseId, scope)
    return this.repo.findLocations(warehouseId)
  }

  async listAllLocations(scope: Prisma.WarehouseLocationWhereInput = {}): Promise<any[]> {
    return this.repo.findAllLocations(scope)
  }

  async scanBin(barcodeOrCode: string, scopeOrCompany?: string | BinOperationAuthContext): Promise<BinDetailRecord> {
    const bin = await this.repo.findByBarcodeOrCode(barcodeOrCode, scopeOrCompany)
    if (!bin) {
      throw new NotFoundError(`Vault bin with barcode/code '${barcodeOrCode}' was not found.`)
    }
    return bin
  }

  async createLocation(
    dto: CreateWarehouseLocationDto,
    scope: Prisma.WarehouseWhereInput = {},
    auth?: BinOperationAuthContext
  ): Promise<WarehouseLocationRecord> {
    await this.getById(dto.warehouseId, scope)
    return this.repo.createLocation(dto, auth)
  }

  async createBarcodeBin(dto: CreateBarcodeBinDto, scopeOrCompany?: string | BinOperationAuthContext): Promise<BinDetailRecord> {
    return this.repo.createBarcodeBin(dto, scopeOrCompany)
  }

  async updateLocation(id: string, dto: UpdateWarehouseLocationDto, auth?: BinOperationAuthContext): Promise<WarehouseLocationRecord> {
    return this.repo.updateLocation(id, dto, auth)
  }

  async lookupProduct(identifier: string, scopeOrCompany?: string | BinOperationAuthContext): Promise<any> {
    const product = await this.repo.lookupProductForLocation(identifier, scopeOrCompany)
    if (!product) {
      throw new NotFoundError(`Product item with barcode/code '${identifier}' was not found.`)
    }
    return product
  }

  async moveStock(dto: MoveStockLocationDto, userId?: string, scopeOrCompany?: string | BinOperationAuthContext): Promise<any> {
    return this.repo.moveStockToLocation(dto, userId, scopeOrCompany)
  }

  async bulkAssignStock(
    dto: BulkAssignStockLocationDto,
    userId?: string,
    scopeOrCompany?: string | BinOperationAuthContext
  ): Promise<any> {
    return this.repo.bulkAssignStockToLocation(dto, userId, scopeOrCompany)
  }

  async listBinHistory(
    scope: Prisma.InventoryLedgerWhereInput,
    options: { binId?: string; warehouseId?: string; limit?: number } = {}
  ): Promise<BinMovementHistoryRecord[]> {
    return this.repo.listBinMovementHistory(scope, options)
  }
}

export const warehousesService = new WarehousesService()
