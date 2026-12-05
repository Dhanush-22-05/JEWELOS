/**
 * Manufacturing API — /api/v1/manufacturing
 * Phase 8: Jewellery Manufacturing / Production Engine
 */

import { apiClient } from './apiClient'

export interface ApiResponse<T> {
  success: boolean
  data: T
  message?: string
}

// ─── Phase 8 Production Engine Types ──────────────────────────────────────────

export interface BillOfMaterialRecord {
  id: string
  bomNumber: string
  name: string
  description?: string | null
  productId?: string | null
  designId?: string | null
  design?: {
    id: string
    designNumber: string
    name: string
    category: string
    metal: string
    purity?: string
    mainImage?: string
    cadModels?: Array<{ id: string; cadNumber: string; name: string; version: string; previewUrl?: string; filePath?: string; status: string }>
  } | null
  cadModelId?: string | null
  cadModel?: {
    id: string
    cadNumber: string
    name: string
    version: string
    previewUrl?: string
    filePath?: string
    status: string
  } | null
  salesOrderId?: string | null
  salesOrderItemId?: string | null
  version: number
  isActive: boolean
  targetQuantity: number | string
  targetUnit: string
  estimatedMetalWeight: number | string
  estimatedStoneWeight: number | string
  estimatedLabourCost: number | string
  estimatedOtherCost: number | string
  estimatedTotalCost: number | string
  notes?: string | null
  items: BillOfMaterialItemRecord[]
  product?: any
  createdAt: string
  updatedAt: string
}

export interface BillOfMaterialItemRecord {
  id: string
  bomId: string
  itemType: string
  productId?: string | null
  metalType?: string | null
  purity?: string | null
  stoneType?: string | null
  description?: string | null
  quantity: number | string
  unit: string
  expectedWeight: number | string
  wastagePercent: number | string
  expectedRecoveryPercent: number | string
  estimatedCost: number | string
  sequence: number
}

export interface ManufacturingOrderReference {
  id?: string
  fileName: string
  fileUrl: string
  fileType: 'IMAGE' | 'VIDEO'
  mimeType?: string
  fileSize?: number
  uploadedAt?: string
}

export interface ManufacturingOrderRecord {
  id: string
  orderNumber: string
  companyId: string
  branchId?: string | null
  bomId?: string | null
  productId?: string | null
  designId?: string | null
  design?: {
    id: string
    designNumber: string
    name: string
    category: string
    metal: string
    purity?: string
    mainImage?: string
    cadModels?: Array<{ id: string; cadNumber: string; name: string; version: string; previewUrl?: string; filePath?: string; status: string }>
  } | null
  cadModelId?: string | null
  cadModel?: {
    id: string
    cadNumber: string
    name: string
    version: string
    previewUrl?: string
    filePath?: string
    status: string
  } | null
  sourceWarehouseId?: string | null
  sourceWarehouseIds?: string[]
  targetWarehouseId?: string | null
  labourRate?: number
  quantity: number | string
  targetWeight: number | string
  actualWeight: number | string
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'
  status: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'IN_PROGRESS' | 'IN_QC' | 'PARTIALLY_COMPLETED' | 'ON_HOLD' | 'COMPLETED' | 'CANCELLED'
  plannedStartDate?: string | null
  plannedEndDate?: string | null
  actualStartDate?: string | null
  actualEndDate?: string | null
  totalMaterialCost: number | string
  totalLabourCost: number | string
  totalOtherCost: number | string
  totalCost: number | string
  notes?: string | null
  designDescription?: string | null
  customerRequirements?: string | null
  specialDesignInstructions?: string | null
  referenceNotes?: string | null
  references?: ManufacturingOrderReference[]
  materials: any[]
  materialTransactions: ManufacturingMaterialTransactionRecord[]
  jobCards: any[]
  workOrders: any[]
  productionOutputs: any[]
  wastageRecoveries: any[]
  product?: any
  bom?: any
  currentStage?: number
  stageName?: string
  isStage6Ready?: boolean
  stage6LockReason?: string | null
  totalAssignedActiveJobCardQuantity?: number
  remainingUnassignedQuantity?: number
  createdAt: string
}

export interface ManufacturingMaterialTransactionRecord {
  id: string
  transactionNumber?: string
  idempotencyKey?: string | null
  transactionType: 'PRODUCTION_ISSUE' | 'PRODUCTION_RETURN'
  manufacturingOrderId?: string | null
  orderMaterialId?: string | null
  jobCardId?: string | null
  productId?: string | null
  karigarId?: string | null
  issueTransactionId?: string | null
  inventoryItemId?: string | null
  warehouseId?: string | null
  quantity: number | string
  grossWeight: number | string
  netWeight: number | string
  fineWeight: number | string
  unitCost?: number | string
  totalCost?: number | string
  totalReturnedWeight?: number | string
  remainingBalance?: number | string
  returnStatus?: 'FULLY_RETURNED' | 'PARTIALLY_RETURNED' | 'UNRETURNED' | null
  performedByUserId?: string | null
  notes?: string | null
  createdAt: string
  warehouse?: { id?: string; name: string } | null
  inventoryItem?: { id?: string; name: string; purity?: string | null } | null
  product?: { id: string; name: string; sku?: string } | null
  karigar?: { id: string; name: string; code?: string; artisanType?: string; phone?: string } | null
  manufacturingOrder?: { id: string; orderNumber: string; status: string; product?: { id: string; name: string; sku?: string } } | null
  jobCard?: { id: string; jobCardNumber: string; operation?: string; status?: string; employee?: { firstName: string; lastName: string } | null; product?: { id: string; name: string } } | null
  orderMaterial?: any
  issueTransaction?: any
  returnedTransactions?: any[]
}

export interface JobCardRecord {
  id: string
  jobCardNumber: string
  manufacturingOrderId?: string | null
  productId?: string | null
  designId?: string | null
  design?: {
    id: string
    designNumber: string
    name: string
    category: string
    metal: string
    purity?: string
    mainImage?: string
  } | null
  cadModelId?: string | null
  cadModel?: {
    id: string
    cadNumber: string
    name: string
    version: string
    previewUrl?: string
    filePath?: string
    status: string
  } | null
  departmentId?: string | null
  employeeId?: string | null
  karigarId?: string | null
  operation: string
  status: 'PENDING' | 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'REJECTED' | 'CANCELLED'
  priority: string
  sequence: number
  plannedQuantity: number | string
  completedQuantity: number | string
  issuedWeight: number | string
  returnedWeight: number | string
  lossWeight: number | string
  labourRate: number | string
  labourCost: number | string
  startTime?: string | null
  endTime?: string | null
  notes?: string | null
  employee?: any
  karigar?: any
  department?: any
  product?: any
  manufacturingOrder?: any
  transactions?: any[]
  workOrders?: any[]
  productionOutputs?: any[]
  createdAt: string
}

export interface ProductionOutputRecord {
  id: string
  outputNumber: string
  manufacturingOrderId: string
  jobCardId?: string | null
  productId: string
  inventoryItemId?: string | null
  designId?: string | null
  design?: {
    id: string
    designNumber: string
    name: string
    category: string
    metal: string
    purity?: string
  } | null
  cadModelId?: string | null
  cadModel?: {
    id: string
    cadNumber: string
    name: string
    version: string
  } | null
  warehouseId: string
  quantity: number | string
  unit: string
  grossWeight: number | string
  netWeight: number | string
  fineWeight: number | string
  stoneWeight: number | string
  allocatedMaterialCost: number | string
  allocatedLabourCost: number | string
  allocatedOtherCost: number | string
  unitCost: number | string
  totalCost: number | string
  qcStatus?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'REWORK_REQUIRED'
  barcode?: string | null
  certificateNumber?: string | null
  jobCard?: { id: string; jobCardNumber: string } | null
  product?: any
  warehouse?: any
  createdAt: string
}

export interface WastageRecoveryRecord {
  id: string
  recoveryNumber: string
  idempotencyKey?: string | null
  manufacturingOrderId: string
  productId?: string | null
  warehouseId?: string | null
  inventoryLedgerId?: string | null
  itemType: string
  metalType?: string | null
  purity?: string | null
  grossWeight: number | string
  netWeight: number | string
  fineWeight: number | string
  expectedRecoveryWeight: number | string
  actualRecoveryWeight: number | string
  estimatedValue: number | string
  dispositionStatus: string
  product?: { id: string; sku: string; name: string; unit?: string | null } | null
  warehouse?: { id: string; name: string } | null
  inventoryLedger?: { id: string; movementNumber: string; movementType: string } | null
  notes?: string | null
  createdAt: string
}

export interface CreateWastageRecoveryInput {
  idempotencyKey: string
  manufacturingOrderId: string
  productId: string
  warehouseId: string
  itemType: string
  metalType?: string
  purity?: string
  grossWeight: number
  netWeight: number
  fineWeight?: number
  expectedRecoveryWeight?: number
  actualRecoveryWeight: number
  estimatedValue?: number
  notes?: string
}

export interface ManufacturingMetrics {
  totalOrders: number
  activeOrders: number
  draftOrders?: number
  submittedOrders?: number
  readyForIssueOrders?: number
  inProductionOrders?: number
  awaitingQcOrders?: number
  partiallyCompletedOrders?: number
  completedOrders: number
  cancelledOrders?: number
  totalJobCards: number
  inProgressJobCards: number
  pendingJobCards: number
  totalFinishedQty: number
  totalFinishedWeight: number
  totalProductionCost: number
  totalIssuedWeight?: number
  totalScrapWeight: number
  totalRecoveredWeight: number
  totalRecoveredValue: number
}

export interface CreateProductionOutputInput {
  idempotencyKey: string
  manufacturingOrderId: string
  jobCardId?: string
  productId: string
  warehouseId: string
  locationId?: string
  quantity: number
  unit?: string
  grossWeight: number
  netWeight: number
  fineWeight?: number
  stoneWeight?: number
  allocatedMaterialCost?: number
  allocatedLabourCost?: number
  allocatedOtherCost?: number
  barcode?: string
  certificateNumber?: string
  notes?: string
  qcStatus?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'REWORK_REQUIRED'
}

// ─── API Client Service ───────────────────────────────────────────────────────

export const manufacturingApi = {
  // Phase 8 REST Methods:
  // BOM
  getBoms: async (params?: Record<string, string>): Promise<BillOfMaterialRecord[]> => {
    const res = await apiClient.get<ApiResponse<BillOfMaterialRecord[]>>('/manufacturing/boms', params)
    return res.data
  },
  getBomByIdReal: async (id: string): Promise<BillOfMaterialRecord> => {
    const res = await apiClient.get<ApiResponse<BillOfMaterialRecord>>(`/manufacturing/boms/${id}`)
    return res.data
  },
  createBom: async (data: any): Promise<BillOfMaterialRecord> => {
    const res = await apiClient.post<ApiResponse<BillOfMaterialRecord>>('/manufacturing/boms', data)
    return res.data
  },
  updateBom: async (id: string, data: any): Promise<BillOfMaterialRecord> => {
    const res = await apiClient.put<ApiResponse<BillOfMaterialRecord>>(`/manufacturing/boms/${id}`, data)
    return res.data
  },
  deleteBom: async (id: string): Promise<void> => {
    await apiClient.delete(`/manufacturing/boms/${id}`)
  },

  // Orders
  getOrders: async (params?: Record<string, string>): Promise<ManufacturingOrderRecord[]> => {
    const res = await apiClient.get<ApiResponse<ManufacturingOrderRecord[]>>('/manufacturing/orders', params)
    return res.data
  },
  getOrderByIdReal: async (id: string, params?: { operation?: string }): Promise<ManufacturingOrderRecord> => {
    const res = await apiClient.get<ApiResponse<ManufacturingOrderRecord>>(`/manufacturing/orders/${id}`, { params })
    return res.data
  },
  getOrderCosting: async (id: string): Promise<any> => {
    const res = await apiClient.get<ApiResponse<any>>(`/manufacturing/orders/${id}/costing`)
    return res.data
  },
  createOrder: async (data: any): Promise<ManufacturingOrderRecord> => {
    const res = await apiClient.post<ApiResponse<ManufacturingOrderRecord>>('/manufacturing/orders', data)
    return res.data
  },
  uploadReferences: async (files: File[]): Promise<ManufacturingOrderReference[]> => {
    const formData = new FormData()
    files.forEach(f => formData.append('files', f))
    const res = await apiClient.postForm<ApiResponse<ManufacturingOrderReference[]>>('/manufacturing/references/upload', formData)
    return res.data || []
  },
  addOrderReferences: async (orderId: string, references: ManufacturingOrderReference[]): Promise<ManufacturingOrderRecord> => {
    const res = await apiClient.post<ApiResponse<ManufacturingOrderRecord>>(`/manufacturing/orders/${orderId}/references`, { references })
    return res.data
  },
  updateOrder: async (id: string, data: any): Promise<ManufacturingOrderRecord> => {
    const res = await apiClient.put<ApiResponse<ManufacturingOrderRecord>>(`/manufacturing/orders/${id}`, data)
    return res.data
  },
  submitOrder: async (id: string): Promise<ManufacturingOrderRecord> => {
    const res = await apiClient.post<ApiResponse<ManufacturingOrderRecord>>(`/manufacturing/orders/${id}/submit`)
    return res.data
  },
  approveOrder: async (id: string): Promise<ManufacturingOrderRecord> => {
    const res = await apiClient.post<ApiResponse<ManufacturingOrderRecord>>(`/manufacturing/orders/${id}/approve`)
    return res.data
  },
  startOrder: async (id: string): Promise<ManufacturingOrderRecord> => {
    const res = await apiClient.post<ApiResponse<ManufacturingOrderRecord>>(`/manufacturing/orders/${id}/start`)
    return res.data
  },
  holdOrder: async (id: string): Promise<ManufacturingOrderRecord> => {
    const res = await apiClient.post<ApiResponse<ManufacturingOrderRecord>>(`/manufacturing/orders/${id}/hold`)
    return res.data
  },
  cancelOrder: async (id: string): Promise<ManufacturingOrderRecord> => {
    const res = await apiClient.post<ApiResponse<ManufacturingOrderRecord>>(`/manufacturing/orders/${id}/cancel`)
    return res.data
  },
  completeOrder: async (id: string): Promise<ManufacturingOrderRecord> => {
    const res = await apiClient.post<ApiResponse<ManufacturingOrderRecord>>(`/manufacturing/orders/${id}/complete`)
    return res.data
  },

  // Material Issue & Return
  getMaterialTransactions: async (params?: Record<string, string>): Promise<ManufacturingMaterialTransactionRecord[]> => {
    const res = await apiClient.get<ApiResponse<ManufacturingMaterialTransactionRecord[]>>('/manufacturing/materials', params)
    return res.data
  },
  issueMaterialDirect: async (data: { idempotencyKey: string; [key: string]: unknown }): Promise<ManufacturingMaterialTransactionRecord> => {
    const res = await apiClient.post<ApiResponse<ManufacturingMaterialTransactionRecord>>('/manufacturing/materials/issue', data)
    return res.data
  },
  returnMaterialDirect: async (data: { idempotencyKey: string; [key: string]: unknown }): Promise<ManufacturingMaterialTransactionRecord> => {
    const res = await apiClient.post<ApiResponse<ManufacturingMaterialTransactionRecord>>('/manufacturing/materials/return', data)
    return res.data
  },
  issueMaterial: async (orderId: string | null | undefined, data: { idempotencyKey: string; [key: string]: unknown }): Promise<any> => {
    if (orderId && orderId !== 'direct' && orderId !== 'null') {
      const res = await apiClient.post<ApiResponse<any>>(`/manufacturing/orders/${orderId}/issue`, data)
      return res.data
    }
    const res = await apiClient.post<ApiResponse<any>>('/manufacturing/materials/issue', data)
    return res.data
  },
  returnMaterial: async (orderId: string | null | undefined, data: { idempotencyKey: string; [key: string]: unknown }): Promise<any> => {
    if (orderId && orderId !== 'direct' && orderId !== 'null') {
      const res = await apiClient.post<ApiResponse<any>>(`/manufacturing/orders/${orderId}/return`, data)
      return res.data
    }
    const res = await apiClient.post<ApiResponse<any>>('/manufacturing/materials/return', data)
    return res.data
  },

  // Job Cards
  getJobCards: async (params?: Record<string, string>): Promise<JobCardRecord[]> => {
    const res = await apiClient.get<ApiResponse<JobCardRecord[]>>('/manufacturing/job-cards', params)
    return res.data
  },
  getJobCardByIdReal: async (id: string): Promise<JobCardRecord> => {
    const res = await apiClient.get<ApiResponse<JobCardRecord>>(`/manufacturing/job-cards/${id}`)
    return res.data
  },
  createJobCard: async (data: any): Promise<JobCardRecord> => {
    const res = await apiClient.post<ApiResponse<JobCardRecord>>('/manufacturing/job-cards', data)
    return res.data
  },
  updateJobCard: async (id: string, data: any): Promise<JobCardRecord> => {
    const res = await apiClient.put<ApiResponse<JobCardRecord>>(`/manufacturing/job-cards/${id}`, data)
    return res.data
  },
  startJobCard: async (id: string): Promise<JobCardRecord> => {
    const res = await apiClient.post<ApiResponse<JobCardRecord>>(`/manufacturing/job-cards/${id}/start`)
    return res.data
  },
  completeJobCard: async (id: string, data: any): Promise<JobCardRecord> => {
    const res = await apiClient.post<ApiResponse<JobCardRecord>>(`/manufacturing/job-cards/${id}/complete`, data)
    return res.data
  },
  cancelJobCard: async (id: string, reason?: string): Promise<JobCardRecord> => {
    const res = await apiClient.post<ApiResponse<JobCardRecord>>(`/manufacturing/job-cards/${id}/cancel`, { reason })
    return res.data
  },
  assignJobCard: async (id: string, employeeIdOrAssignment: string | { employeeId?: string; karigarId?: string }, notes?: string): Promise<JobCardRecord> => {
    const payload = typeof employeeIdOrAssignment === 'string'
      ? { employeeId: employeeIdOrAssignment, notes }
      : { ...employeeIdOrAssignment, notes }
    const res = await apiClient.post<ApiResponse<JobCardRecord>>(`/manufacturing/job-cards/${id}/assign`, payload)
    return res.data
  },

  // Work Orders
  getWorkOrders: async (params?: Record<string, string>): Promise<any[]> => {
    const res = await apiClient.get<ApiResponse<any[]>>('/manufacturing/work-orders', params)
    return res.data
  },
  createWorkOrder: async (data: any): Promise<any> => {
    const res = await apiClient.post<ApiResponse<any>>('/manufacturing/work-orders', data)
    return res.data
  },
  updateWorkOrder: async (id: string, data: any): Promise<any> => {
    const res = await apiClient.put<ApiResponse<any>>(`/manufacturing/work-orders/${id}`, data)
    return res.data
  },

  // Production Outputs
  getProductionOutputs: async (params?: Record<string, string>): Promise<ProductionOutputRecord[]> => {
    const res = await apiClient.get<ApiResponse<ProductionOutputRecord[]>>('/manufacturing/outputs', params)
    return res.data
  },
  createProductionOutput: async (data: CreateProductionOutputInput): Promise<ProductionOutputRecord> => {
    const res = await apiClient.post<ApiResponse<ProductionOutputRecord>>('/manufacturing/outputs', data)
    return res.data
  },
  updateProductionOutputQc: async (
    id: string,
    qcStatus: ProductionOutputRecord['qcStatus']
  ): Promise<ProductionOutputRecord> => {
    const res = await apiClient.put<ApiResponse<ProductionOutputRecord>>(`/manufacturing/outputs/${id}/qc`, { qcStatus })
    return res.data
  },

  // Wastage Recoveries
  getWastageRecoveries: async (params?: Record<string, string>): Promise<WastageRecoveryRecord[]> => {
    const res = await apiClient.get<ApiResponse<WastageRecoveryRecord[]>>('/manufacturing/wastage-recoveries', params)
    return res.data
  },
  createWastageRecovery: async (data: CreateWastageRecoveryInput): Promise<WastageRecoveryRecord> => {
    const res = await apiClient.post<ApiResponse<WastageRecoveryRecord>>('/manufacturing/wastage-recoveries', data)
    return res.data
  },
  updateWastageDisposition: async (id: string, dispositionStatus: string): Promise<WastageRecoveryRecord> => {
    const res = await apiClient.put<ApiResponse<WastageRecoveryRecord>>(`/manufacturing/wastage-recoveries/${id}/disposition`, {
      dispositionStatus,
    })
    return res.data
  },

  // Metrics
  getMetrics: async (): Promise<ManufacturingMetrics> => {
    const res = await apiClient.get<ApiResponse<ManufacturingMetrics>>('/manufacturing/metrics')
    return res.data
  },
}
