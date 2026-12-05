import type { Prisma } from '@prisma/client'

export interface CreateWarehouseDto {
  name: string
  description?: string
  address?: string
  city?: string
  state?: string
  status?: string
  companyId: string
  branchId?: string | null
}

export interface UpdateWarehouseDto {
  name?: string
  description?: string
  address?: string
  city?: string
  state?: string
  status?: string
  branchId?: string | null
}

export interface CreateWarehouseLocationDto {
  warehouseId: string
  zone?: string | null
  rack?: string | null
  bin: string
  barcode?: string | null
  description?: string | null
  status?: string
}

export interface CreateBarcodeBinDto {
  warehouseId: string
  bin?: string | null
  zone?: string | null
  rack?: string | null
  barcode?: string | null
  description?: string | null
  status?: string
}

export interface MoveStockLocationDto {
  productBarcode: string
  destinationWarehouseId?: string
  destinationBinBarcode?: string
  notes?: string
}

export interface BulkAssignStockLocationDto {
  destinationBinBarcode: string
  inventoryItemIds?: string[]
  productBarcodes?: string[]
  notes?: string
}

export interface UpdateWarehouseLocationDto {
  warehouseId?: string
  zone?: string | null
  rack?: string | null
  bin?: string
  barcode?: string | null
  description?: string | null
  status?: string
  notes?: string | null
}

export type WarehouseRecord = Prisma.WarehouseGetPayload<{
  include: {
    company: { select: { id: true; name: true } }
    branch: { select: { id: true; name: true } }
    locations: true
    _count: { select: { inventoryItems: true; stockBalances: true } }
  }
}>

export type WarehouseLocationRecord = Prisma.WarehouseLocationGetPayload<{
  include: {
    warehouse: { select: { id: true; name: true; companyId: true; branchId: true } }
  }
}>

export interface BinDetailRecord extends WarehouseLocationRecord {
  inventoryItems?: Array<{
    id: string
    sku: string
    barcode: string | null
    itemCode: string
    name: string
    grossWeight: Prisma.Decimal | number
    netWeight: Prisma.Decimal | number
    purity: string | null
    quantity: Prisma.Decimal | number
    unit: string
    sellingPrice: Prisma.Decimal | number
    status: string
    product?: { id: string; name: string; sku: string } | null
  }>
  _count?: {
    inventoryItems: number
  }
}

export interface BinMovementHistoryRecord {
  id: string
  movementNumber: string
  movementType: string
  referenceType: string | null
  referenceId: string | null
  performedByUserId: string | null
  performedByName?: string | null
  reason: string | null
  notes: string | null
  quantity: Prisma.Decimal | number
  grossWeight: Prisma.Decimal | number
  netWeight: Prisma.Decimal | number
  createdAt: Date
  inventoryItem?: {
    id: string
    sku: string
    barcode: string | null
    itemCode: string
    name: string
    purity: string | null
  } | null
  sourceWarehouse?: { id: string; name: string } | null
  sourceLocation?: { id: string; bin: string; barcode: string | null; zone: string | null } | null
  destWarehouse?: { id: string; name: string } | null
  destLocation?: { id: string; bin: string; barcode: string | null; zone: string | null } | null
}
