import type { Prisma } from '@prisma/client'

export interface CreateStockReceiptDto {
  sku?: string
  barcode?: string
  itemCode?: string
  itemCodeReservationId?: string
  itemCodeType?: string
  name: string
  itemType?: string // JEWELLERY, GOLD_BULLION, SILVER_BULLION, DIAMOND, GEMSTONE, RAW_MATERIAL, CONSUMABLE
  productId?: string
  requireCatalogueLinkage?: boolean
  categoryId?: string
  companyId: string
  branchId?: string
  warehouseId?: string
  warehouseName?: string
  locationId?: string
  batchLot?: string
  serialNumber?: string
  purity?: string
  grossWeight: number
  netWeight: number
  fineWeight?: number
  stoneWeight?: number
  quantity: number
  unit?: string
  costPrice?: number
  sellingPrice?: number
  wastageWeight?: number
  movementType?: string // RECEIPT, OPENING_BALANCE, PRODUCTION_OUTPUT, REPAIR_RECEIPT, SALE_RETURN, METAL_RETURN, KARIGAR_RETURN, PRODUCTION_RETURN, REFINING_RETURN
  referenceType?: string
  referenceId?: string
  reason?: string
  notes?: string
  metadata?: Record<string, unknown>
  huid?: string
  tagNumber?: string
  generateTag?: boolean
}

export interface CreateReadyMadeJewelleryDto {
  sku?: string | null
  barcode?: string | null
  productCategory?: string
  productType: string
  name: string
  designName?: string | null
  brand?: string | null
  description?: string | null
  metalType: string
  purity: string
  grossWeight: number
  netWeight: number
  stoneWeight?: number | null
  diamondCarat?: number | null
  diamondStoneCount?: number | null
  diamondQuality?: string | null
  certificateIssuer?: string | null
  certificateNumber?: string | null
  certificateDate?: string | null
  makingCharge?: number | null
  makingChargeType?: string | null
  wastagePercent?: number | null
  taxRate?: number | null
  taxAmount?: number | null
  supplierId?: string | null
  supplierName?: string | null
  purchaseInvoiceNo?: string | null | undefined
  purchaseDate?: string | null | undefined
  purchaseReference?: string | null
  quantity: number
  unitCost: number
  totalCost?: number | null
  sellingPrice?: number | null
  warehouseId?: string | null
  huid?: string | null
  unit?: string | null
  productId?: string | null
  notes?: string | null
}

export interface CreateGenericMaterialDto {
  materialCategory: 'GOLD_BULLION' | 'SILVER_BULLION' | 'PLATINUM_BULLION' | 'RAW_MATERIAL' | 'CONSUMABLE'
  name: string
  sku?: string | null
  productId?: string | null
  description?: string | null
  brand?: string | null
  notes?: string | null
  image?: string | null

  // Bullion Specifics
  metalType?: 'GOLD' | 'SILVER' | 'PLATINUM' | null
  purity?: string | null
  materialForm?: string | null // BAR, COIN, GRAIN, WIRE, SHEET, ROD, SCRAP_MELTING
  assayCertificate?: string | null
  assayerName?: string | null
  grossWeight?: number | null
  fineWeight?: number | null
  weightUnit?: string | null // GRAM, KG

  // Workshop Raw Materials Specifics
  materialType?: string | null // ALLOY, SOLDER, POLISHING_COMPOUND, CHEMICAL_ACID, FINDINGS_CLASPS, PACKAGING, TOOLS_EQUIPMENT, CRUCIBLE_FLUX, OTHER_CONSUMABLE
  grade?: string | null
  quantity?: number | null
  unit?: string | null // GRAM, KG, PIECE, MILLILITRE, LITRE, METRE, ROLL, PACKET
  reorderLevel?: number | null

  // Supplier & Purchase
  supplierId?: string | null
  supplierName?: string | null
  purchaseInvoiceNo?: string | null | undefined
  purchaseDate?: string | null | undefined
  purchaseType?: 'SUPPLIER_PURCHASE' | 'OPENING_STOCK' | 'STOCK_ADJUSTMENT' | 'INTERNAL_TRANSFER' | null
  purchaseRate?: number | null // Rate per gram/unit
  subtotal?: number | null
  taxRate?: number | null
  taxAmount?: number | null
  otherCharges?: number | null
  totalCost?: number | null
  unitCost?: number | null
  sellingPrice?: number | null

  // Warehouse & Stock
  warehouseId?: string | null
  warehouseName?: string | null
  locationId?: string | null
  batchLot?: string | null
  supplierLotNo?: string | null
  barcode?: string | null
  customBarcode?: string | null
  idempotencyKey?: string | null
}

export interface CreateStockIssueDto {
  inventoryItemId?: string
  productId?: string
  warehouseId: string
  locationId?: string
  quantity: number
  grossWeight?: number
  netWeight?: number
  fineWeight?: number
  wastageWeight?: number
  movementType?: string // ISSUE, SALE, PRODUCTION_ISSUE, REPAIR_ISSUE, PURCHASE_RETURN
  referenceType?: string
  referenceId?: string
  reason: string
  notes?: string
}

export interface RequestStockTransferDto {
  companyId: string
  transferType?: 'INTRA_BRANCH' | 'INTER_BRANCH'
  transferCategory?: 'READY_MADE' | 'LOOSE' | 'ALL'
  directDispatch?: boolean
  sourceBranchId?: string
  sourceWarehouseId?: string
  sourceLocationId?: string
  destBranchId?: string
  destWarehouseId?: string
  destLocationId?: string
  reason: string
  expectedArrivalAt?: string
  notes?: string
  items: Array<{
    inventoryItemId?: string
    productId?: string
    requestedSku?: string
    requestedName?: string
    quantity: number
    grossWeight?: number
    netWeight?: number
    fineWeight?: number
  }>
}

export interface ApproveStockTransferDto {
  sourceWarehouseId?: string
  sourceLocationId?: string
  items?: Array<{
    transferItemId?: string
    inventoryItemId: string
    quantity?: number
  }>
}

export interface AllocateStockTransferDto {
  sourceWarehouseId: string
  sourceLocationId?: string | null | undefined
  items: Array<{
    transferItemId: string
    inventoryItemId: string
    quantity?: number | undefined
  }>
}

export interface InterBranchTransitDispatchInput {
  securitySealNo: string
  transportMode: string
  transportReference?: string
  custodianName: string
  dispatchedAt: string
  expectedArrival?: string
  vehicleNumber?: string
  notes?: string
}

export type StockTransferStatus =
  | 'REQUESTED'
  | 'ACCEPTED'
  | 'APPROVED'
  | 'PREPARING'
  | 'READY_FOR_DISPATCH'
  | 'IN_TRANSIT'
  | 'TRANSFERRED'
  | 'RECEIVED'
  | 'REJECTED'
  | 'CANCELLED'

export interface ReceiveStockTransferDto {
  discrepancyNotes?: string
  items?: Array<{
    transferItemId: string
    receivedQuantity: number
    damagedQuantity?: number
  }>
}

export interface CreateStockAdjustmentDto {
  companyId: string
  branchId?: string
  warehouseId: string
  warehouseName?: string
  locationId?: string
  inventoryItemId?: string
  productId?: string
  adjustmentType: 'INCREASE' | 'DECREASE'
  quantity: number
  grossWeight?: number
  stoneWeight?: number
  netWeight?: number
  fineWeight?: number
  reason: string
  notes?: string
}

export interface UpdateStockAdjustmentDto {
  reason?: string
  notes?: string | null
  status?: 'PENDING' | 'APPROVED' | 'REJECTED'
  adjustmentType?: 'INCREASE' | 'DECREASE'
  quantity?: number
  grossWeight?: number
  stoneWeight?: number
  netWeight?: number
  fineWeight?: number
}

export interface CreateStockCountSessionDto {
  companyId: string
  branchId?: string
  warehouseId?: string
  warehouseName?: string
  notes?: string
  items?: Array<{
    inventoryItemId?: string
    productId?: string
    locationId?: string
    countedQuantity: number
    countedGrossWeight?: number
    notes?: string
  }>
}

export interface RecordStockCountItemDto {
  inventoryItemId?: string
  productId?: string
  locationId?: string
  countedQuantity: number
  countedGrossWeight?: number
  notes?: string
}

export interface UpsertLowStockThresholdDto {
  companyId: string
  branchId?: string
  warehouseId?: string
  productId: string
  minQuantity: number
  maxQuantity?: number
  reorderQuantity: number
  minGrossWeight?: number
  status?: string
}

export type InventoryItemRecord = Prisma.InventoryItemGetPayload<{
  include: {
    company: { select: { id: true; name: true } }
    branch: { select: { id: true; name: true } }
    warehouse: { select: { id: true; name: true } }
    location: { select: { id: true, zone: true, rack: true, bin: true } }
    product: { select: { id: true; name: true; sku: true } }
    category: { select: { id: true; name: true } }
    design?: true
    cadModel?: true
  }
}>

export interface InventoryLedgerMetalDetails {
  isMetalTransaction: boolean
  metalType: string | null
  purity: string | null
  grossWeight: number
  netWeight: number
  fineWeight: number
  wastageWeight: number
  lossWeight: number
  recoveryPercentage?: number | null
  referenceNumber?: string | null
  counterparty?: string | null
  metalLedgerTxNumbers?: string[]
}

export type InventoryLedgerRecord = Prisma.InventoryLedgerGetPayload<{
  include: {
    company: { select: { id: true; name: true } }
    branch: { select: { id: true; name: true } }
    inventoryItem: {
      select: {
        id: true
        sku: true
        barcode: true
        itemCode: true
        itemType: true
        purity: true
        status: true
        name: true
        metadata: true
      }
    }
    product: { select: { id: true; name: true; sku: true; metalType: true; purity: true } }
    metalLedgerReferences: {
      select: {
        id: true
        transactionNumber: true
        transactionType: true
        metalType: true
        purity: true
        debitWeight: true
        creditWeight: true
        fineWeight: true
        referenceType: true
        referenceId: true
        notes: true
      }
    }
  }
}> & {
  sourceWarehouse?: { id: string; name: string } | null
  destWarehouse?: { id: string; name: string } | null
  metalDetails?: InventoryLedgerMetalDetails
}

export type StockBalanceRecord = Prisma.StockBalanceGetPayload<{
  include: {
    company: { select: { id: true; name: true } }
    branch: { select: { id: true; name: true } }
    warehouse: { select: { id: true; name: true } }
    location: { select: { id: true; zone: true; rack: true; bin: true } }
    product: { select: { id: true; name: true; sku: true; purity: true; metalType: true } }
  }
}>

export type StockTransferRecord = Prisma.StockTransferGetPayload<{
  include: {
    company: { select: { id: true; name: true } }
    sourceWarehouse: {
      select: {
        id: true
        name: true
        branchId: true
        branch: { select: { id: true; name: true } }
      }
    }
    destWarehouse: {
      select: {
        id: true
        name: true
        branchId: true
        branch: { select: { id: true; name: true } }
      }
    }
    items: {
      include: {
        inventoryItem: { select: { id: true; sku: true; barcode: true; name: true; purity: true } }
        product: { select: { id: true; name: true; sku: true; purity: true } }
      }
    },
    transitDispatches: {
      include: {
        sourceBranch: { select: { id: true; name: true } }
        destBranch: { select: { id: true; name: true } }
        items: true
        statusHistory: { orderBy: { timestamp: 'asc' } }
        gatePasses: true
      }
    }
  }
}> & {
  sourceBranch?: { id: string; name: string; code?: string } | null
  destBranch?: { id: string; name: string; code?: string } | null
  requestedByUser?: { id: string; name: string } | null
  approvedByUser?: { id: string; name: string } | null
  actionPermissions?: { approve: boolean; reject: boolean; cancel: boolean; dispatch: boolean; receive: boolean }
  auditTrail?: Array<{ id: string; action: string; actor: string; details: unknown; createdAt: Date; user?: { id: string; name: string } | null }>
}

export type StockAdjustmentRecord = Prisma.StockAdjustmentGetPayload<{
  include: {
    company: { select: { id: true; name: true } }
    branch: { select: { id: true; name: true } }
    warehouse: { select: { id: true; name: true } }
    inventoryItem: { select: { id: true; sku: true; barcode: true; name: true } }
    product: { select: { id: true; name: true } }
  }
}>

export type StockCountSessionRecord = Prisma.StockCountSessionGetPayload<{
  include: {
    company: { select: { id: true; name: true } }
    warehouse: {
      select: {
        id: true
        name: true
        branchId: true
        branch: { select: { id: true; name: true } }
      }
    }
    items: {
      include: {
        inventoryItem: { select: { id: true; sku: true; barcode: true; itemCode: true; purity: true; status: true; name: true } }
        product: { select: { id: true; name: true; sku: true } }
        location: { select: { id: true; zone: true; rack: true; bin: true } }
      }
    }
  }
}>

export interface InventorySummaryMetrics {
  totalItems: number
  totalQuantity: number
  totalGrossWeight: number
  totalNetWeight: number
  totalFineWeight: number
  totalValuation: number
  inStockCount: number
  soldCount: number
  inTransitCount: number
  inRepairCount: number
  damagedCount: number
  reservedCount: number
  byMetal: Array<{ metal: string; count: number; grossWeight: number }>
  byCategory: Array<{ category: string; count: number; grossWeight: number }>
  byBranch: Array<{ branch: string; count: number; grossWeight: number }>
  byWarehouse: Array<{ warehouse: string; count: number; grossWeight: number }>
  byStatus: Array<{ status: string; count: number }>
}

export interface InventoryReconciliationItem {
  id: string
  sku: string
  barcode?: string | null
  name: string
  warehouseName: string
  recordedGrossWeight: number
  ledgerGrossWeight: number
  weightDifference: number
  recordedQuantity: number
  ledgerQuantity: number
  quantityDifference: number
  status: 'BALANCED' | 'DISCREPANCY'
  lastMovementAt?: string | null
  lastMovementType?: string | null
  suggestedAction?: string
}

export interface InventoryReconciliationReport {
  totalChecked: number
  discrepanciesCount: number
  balancedCount: number
  totalVarianceWeight: number
  generatedAt: string
  items: InventoryReconciliationItem[]
}

export interface UpdateStockCountItemDto {
  countedQuantity: number
  countedGrossWeight?: number
  notes?: string
}

export interface StockCountSearchResult {
  status: 'FOUND_IN_SESSION' | 'NOT_IN_SNAPSHOT' | 'DIFFERENT_WAREHOUSE' | 'NOT_FOUND'
  sessionItem?: StockCountSessionRecord['items'][number] | null
  inventoryItem?: InventoryItemRecord | null
  warehouse?: { id: string; name: string } | null
  message: string
}

