export const MANUFACTURING_ORDER_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'APPROVED',
  'IN_PROGRESS',
  'IN_QC',
  'PARTIALLY_COMPLETED',
  'ON_HOLD',
  'COMPLETED',
  'CANCELLED',
] as const
export type ManufacturingOrderStatus = typeof MANUFACTURING_ORDER_STATUSES[number]

export const MANUFACTURING_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const
export type ManufacturingPriority = typeof MANUFACTURING_PRIORITIES[number]

export const JOB_CARD_STATUSES = [
  'DRAFT',
  'PENDING',
  'ASSIGNED',
  'IN_PROGRESS',
  'PARTIALLY_COMPLETED',
  'COMPLETED',
  'REJECTED',
  'CANCELLED',
] as const
export type JobCardStatus = typeof JOB_CARD_STATUSES[number]

export const WORK_ORDER_STATUSES = [
  'DRAFT',
  'RELEASED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
] as const
export type WorkOrderStatus = typeof WORK_ORDER_STATUSES[number]

export const MANUFACTURING_OPERATIONS = [
  'DESIGN',
  'CAD_CAM',
  'CASTING',
  'FILING',
  'PRE_POLISH',
  'STONE_SETTING',
  'FINAL_POLISH',
  'ENAMELLING',
  'ENGRAVING',
  'RHODIUM',
  'QUALITY_CHECK',
  'PACKING',
] as const
export type ManufacturingOperation = typeof MANUFACTURING_OPERATIONS[number]

export const MATERIAL_ITEM_TYPES = [
  'METAL',
  'DIAMOND',
  'GEMSTONE',
  'FINDING',
  'CONSUMABLE',
  'OTHER',
] as const
export type MaterialItemType = typeof MATERIAL_ITEM_TYPES[number]

export const WASTAGE_ITEM_TYPES = [
  'GOLD_DUST',
  'SCRAP',
  'SWEEPING',
  'CRUCIBLE_SLAG',
  'FILINGS',
  'OTHER',
] as const
export type WastageItemType = typeof WASTAGE_ITEM_TYPES[number]

// DTOs
export interface CreateBomItemDto {
  itemType: string
  productId?: string | undefined
  metalType?: string | undefined
  purity?: string | undefined
  stoneType?: string | undefined
  description?: string | undefined
  quantity: number
  unit?: string | undefined
  expectedWeight: number
  wastagePercent?: number | undefined
  expectedRecoveryPercent?: number | undefined
  estimatedCost?: number | undefined
  sequence?: number | undefined
}

export interface CreateBomDto {
  bomNumber?: string | undefined
  name?: string | undefined
  description?: string | undefined
  productId?: string | undefined
  version?: number | undefined
  targetQuantity?: number | undefined
  targetUnit?: string | undefined
  estimatedMetalWeight?: number | undefined
  estimatedStoneWeight?: number | undefined
  estimatedLabourCost?: number | undefined
  estimatedOtherCost?: number | undefined
  notes?: string | undefined
  items: CreateBomItemDto[]
}

export interface UpdateBomDto {
  name?: string | undefined
  description?: string | undefined
  productId?: string | undefined
  version?: number | undefined
  isActive?: boolean | undefined
  targetQuantity?: number | undefined
  targetUnit?: string | undefined
  estimatedMetalWeight?: number | undefined
  estimatedStoneWeight?: number | undefined
  estimatedLabourCost?: number | undefined
  estimatedOtherCost?: number | undefined
  notes?: string | undefined
  items?: CreateBomItemDto[] | undefined
}

export interface CreateManufacturingOrderMaterialDto {
  itemType: string
  productId?: string | undefined
  inventoryItemId?: string | undefined
  description?: string | undefined
  purity?: string | undefined
  unit?: string | undefined
  plannedQuantity?: number | undefined
  plannedWeight: number
  unitCost?: number | undefined
}

export interface ManufacturingOrderReference {
  id?: string | undefined
  fileName: string
  fileUrl: string
  fileType: 'IMAGE' | 'VIDEO'
  mimeType?: string | undefined
  fileSize?: number | undefined
  uploadedAt?: string | undefined
}

export interface CreateManufacturingOrderDto {
  orderNumber?: string | undefined
  orderType?: 'STOCK' | 'CUSTOMER_ORDER' | string | undefined
  customerId?: string | null | undefined
  salesOrderId?: string | null | undefined
  salesOrderItemId?: string | null | undefined
  bomId?: string | undefined
  productId?: string | undefined
  designId?: string | undefined
  cadModelId?: string | undefined
  sourceWarehouseId?: string | undefined
  sourceWarehouseIds?: string[] | undefined
  targetWarehouseId?: string | undefined
  quantity: number
  targetWeight: number
  priority?: ManufacturingPriority | undefined
  plannedStartDate?: string | Date | undefined
  plannedEndDate?: string | Date | undefined
  notes?: string | undefined
  materials?: CreateManufacturingOrderMaterialDto[] | undefined
  employeeId?: string | undefined
  karigarId?: string | undefined
  labourRate?: number | undefined
  designDescription?: string | undefined
  customerRequirements?: string | undefined
  specialDesignInstructions?: string | undefined
  referenceNotes?: string | undefined
  references?: ManufacturingOrderReference[] | undefined
}

export interface UpdateManufacturingOrderDto {
  orderType?: 'STOCK' | 'CUSTOMER_ORDER' | string | undefined
  customerId?: string | null | undefined
  salesOrderId?: string | null | undefined
  salesOrderItemId?: string | null | undefined
  bomId?: string | undefined
  productId?: string | undefined
  designId?: string | undefined
  cadModelId?: string | undefined
  sourceWarehouseId?: string | undefined
  sourceWarehouseIds?: string[] | undefined
  targetWarehouseId?: string | undefined
  quantity?: number | undefined
  targetWeight?: number | undefined
  priority?: ManufacturingPriority | undefined
  plannedStartDate?: string | Date | undefined
  plannedEndDate?: string | Date | undefined
  notes?: string | undefined
  labourRate?: number | undefined
  designDescription?: string | undefined
  customerRequirements?: string | undefined
  specialDesignInstructions?: string | undefined
  referenceNotes?: string | undefined
  references?: ManufacturingOrderReference[] | undefined
}

export interface IssueMaterialDto {
  idempotencyKey: string
  manufacturingOrderId?: string | undefined
  orderMaterialId?: string | undefined
  jobCardId?: string | undefined
  karigarId?: string | undefined
  inventoryItemId?: string | undefined
  productId?: string | undefined
  warehouseId: string
  locationId?: string | undefined
  quantity: number
  grossWeight: number
  netWeight?: number | undefined
  fineWeight?: number | undefined
  unitCost?: number | undefined
  notes?: string | undefined
}

export interface ReturnMaterialDto {
  idempotencyKey: string
  issueMovementId?: string | undefined
  issueTransactionId?: string | undefined
  manufacturingOrderId?: string | undefined
  orderMaterialId?: string | undefined
  jobCardId?: string | undefined
  karigarId?: string | undefined
  inventoryItemId?: string | undefined
  productId?: string | undefined
  warehouseId: string
  locationId?: string | undefined
  quantity: number
  grossWeight: number
  netWeight?: number | undefined
  fineWeight?: number | undefined
  unitCost?: number | undefined
  notes?: string | undefined
}

export interface CreateJobCardDto {
  jobCardNumber?: string | undefined
  manufacturingOrderId?: string | undefined
  productId?: string | undefined
  designId?: string | undefined
  cadModelId?: string | undefined
  customerId?: string | null | undefined
  salesOrderId?: string | null | undefined
  departmentId?: string | undefined
  employeeId?: string | undefined
  karigarId?: string | undefined
  operation: string
  priority?: ManufacturingPriority | undefined
  sequence?: number | undefined
  plannedQuantity: number
  labourRate?: number | undefined
  labourRateType?: string | undefined
  notes?: string | undefined
}

export interface UpdateJobCardDto {
  customerId?: string | null | undefined
  salesOrderId?: string | null | undefined
  departmentId?: string | undefined
  employeeId?: string | undefined
  karigarId?: string | undefined
  operation?: string | undefined
  priority?: ManufacturingPriority | undefined
  sequence?: number | undefined
  plannedQuantity?: number | undefined
  completedQuantity?: number | undefined
  issuedWeight?: number | undefined
  returnedWeight?: number | undefined
  lossWeight?: number | undefined
  labourRate?: number | undefined
  labourRateType?: string | undefined
  labourCost?: number | undefined
  status?: JobCardStatus | undefined
  notes?: string | undefined
}

export interface CompleteJobCardDto {
  completedQuantity: number
  lossWeight?: number | undefined
  returnedWeight?: number | undefined
  notes?: string | undefined
}

export interface AssignJobCardDto {
  employeeId?: string | undefined
  karigarId?: string | undefined
  notes?: string | undefined
}

export interface CreateWorkOrderDto {
  workOrderNumber?: string | undefined
  manufacturingOrderId: string
  jobCardId?: string | undefined
  employeeId?: string | undefined
  operation?: string | undefined
  targetWeight?: number | undefined
  startDate?: string | Date | undefined
  endDate?: string | Date | undefined
  instructions?: string | undefined
}

export interface UpdateWorkOrderDto {
  status?: WorkOrderStatus | undefined
  operation?: string | undefined
  targetWeight?: number | undefined
  completedWeight?: number | undefined
  startDate?: string | Date | undefined
  endDate?: string | Date | undefined
  instructions?: string | undefined
}

export interface CreateProductionOutputDto {
  idempotencyKey: string
  manufacturingOrderId: string
  jobCardId?: string | undefined
  productId: string
  designId?: string | undefined
  cadModelId?: string | undefined
  warehouseId: string
  locationId?: string | undefined
  quantity: number
  unit?: string | undefined
  grossWeight: number
  netWeight: number
  fineWeight?: number | undefined
  stoneWeight?: number | undefined
  allocatedMaterialCost?: number | undefined
  allocatedLabourCost?: number | undefined
  allocatedOtherCost?: number | undefined
  barcode?: string | undefined
  certificateNumber?: string | undefined
  notes?: string | undefined
  qcStatus?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'REWORK_REQUIRED' | undefined
}

export interface CreateWastageRecoveryDto {
  idempotencyKey: string
  manufacturingOrderId: string
  productId: string
  warehouseId: string
  itemType: string
  metalType?: string | undefined
  purity?: string | undefined
  grossWeight: number
  netWeight: number
  fineWeight?: number | undefined
  expectedRecoveryWeight?: number | undefined
  actualRecoveryWeight: number
  estimatedValue?: number | undefined
  notes?: string | undefined
}

export interface SalesOrderItemManufacturingTracking {
  itemId: string
  salesOrderId: string
  productId?: string | null | undefined
  productName?: string | undefined
  productSku?: string | undefined
  description: string
  itemType: string
  designId?: string | null | undefined
  cadModelId?: string | null | undefined
  size?: string | null | undefined
  customization?: string | null | undefined
  orderedQuantity: number
  allocatedQuantity: number
  remainingQuantity: number
  manufacturedQuantity: number
  productionStatus: 'UNALLOCATED' | 'PARTIALLY_ALLOCATED' | 'IN_PRODUCTION' | 'MANUFACTURED'
  hasBom: boolean
  defaultBomId?: string | null | undefined
  availableBoms: Array<{
    id: string
    bomNumber: string
    name: string
    targetQuantity: number
    estimatedMetalWeight: number
    rawMaterialsCount: number
    isActive: boolean
  }>
}

export interface SalesOrderManufacturingSummary {
  salesOrderId: string
  orderNumber: string
  orderDate: string
  expectedDeliveryDate?: string | null
  overallSalesOrderStatus: string
  derivedManufacturingStatus: 'NOT_STARTED' | 'PARTIALLY_IN_PRODUCTION' | 'IN_PRODUCTION' | 'PARTIALLY_MANUFACTURED' | 'MANUFACTURED'
  customer: {
    id: string
    name: string
    mobile: string
    email?: string | null
  }
  canCreateProductionOrder: boolean
  totalOrderedQuantity: number
  totalAllocatedQuantity: number
  totalRemainingQuantity: number
  totalManufacturedQuantity: number
  items: SalesOrderItemManufacturingTracking[]
  productionOrders: Array<{
    id: string
    orderNumber: string
    salesOrderItemId?: string | null
    status: string
    quantity: number
    targetWeight: number
    priority: string
    bomId?: string | null
    bomName?: string | null
    productName?: string | null
    createdAt: string
    jobCardsCount: number
    completedOutputsCount: number
  }>
}

export interface CreateOrderFromSalesOrderDto {
  salesOrderItemId: string
  bomId: string
  designId?: string | undefined
  cadModelId?: string | undefined
  quantity: number
  targetWeight?: number | undefined
  priority?: ManufacturingPriority | undefined
  plannedStartDate?: string | Date | undefined
  plannedEndDate?: string | Date | undefined
  sourceWarehouseId?: string | undefined
  targetWarehouseId?: string | undefined
  notes?: string | undefined
  customerRequirements?: string | undefined
  specialDesignInstructions?: string | undefined
  referenceNotes?: string | undefined
  references?: ManufacturingOrderReference[] | undefined
}

