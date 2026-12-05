import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { apiClient } from './apiClient'

export interface InventoryItem {
  id: string
  sku: string
  barcode?: string | null
  itemCode: string
  name: string
  itemType: string
  productId?: string | null
  categoryId?: string | null
  companyId: string
  branchId?: string | null
  warehouseId?: string | null
  locationId?: string | null
  batchLot?: string | null
  serialNumber?: string | null
  purity?: string | null
  grossWeight: number | string
  netWeight: number | string
  fineWeight: number | string
  stoneWeight: number | string
  quantity: number | string
  unit: string
  costPrice: number | string
  sellingPrice: number | string
  status: string
  metadata?: Record<string, unknown> | null
  createdAt: string
  updatedAt?: string
  company?: { id: string; name: string }
  branch?: { id: string; name: string } | null
  warehouse?: { id: string; name: string } | null
  location?: { id: string; zone?: string | null; rack?: string | null; bin: string } | null
  product?: { id: string; name: string; sku: string; metalType?: string | null; purity?: string | null } | null
  category?: { id: string; name: string } | null
}

export interface ReservedItemCode {
  itemCode: string
  reservationId: string
}

export interface InventoryLedger {
  id: string
  movementNumber: string
  companyId: string
  branchId?: string | null
  sourceWarehouseId?: string | null
  destWarehouseId?: string | null
  inventoryItemId?: string | null
  productId?: string | null
  quantity: number | string
  unit: string
  grossWeight: number | string
  netWeight: number | string
  fineWeight: number | string
  movementType: string
  referenceType?: string | null
  referenceId?: string | null
  reason?: string | null
  notes?: string | null
  createdAt: string
  company?: { id: string; name: string }
  branch?: { id: string; name: string } | null
  sourceWarehouse?: { id: string; name: string } | null
  destWarehouse?: { id: string; name: string } | null
  inventoryItem?: {
    id: string
    sku: string
    barcode?: string | null
    itemCode?: string
    itemType?: string
    purity?: string
    status?: string
    name: string
    metadata?: Record<string, unknown> | null
  } | null
  product?: { id: string; name: string; sku?: string; metalType?: string | null; purity?: string | null } | null
  metalDetails?: {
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
}

export interface StockBalance {
  id: string
  companyId: string
  branchId?: string | null
  warehouseId: string
  locationId?: string | null
  productId: string
  quantityOnHand: number | string
  quantityReserved: number | string
  quantityAvailable: number | string
  totalGrossWeight: number | string
  totalNetWeight: number | string
  totalFineWeight: number | string
  lastMovementAt: string
  warehouse?: { id: string; name: string }
  location?: { id: string; bin: string } | null
  product?: { id: string; name: string; sku: string; purity?: string | null; metalType?: string | null }
}

export interface EligibleTransferBranch {
  id: string
  name: string
  code: string
  status: string
}

export interface TransitDispatchSummary {
  id: string
  dispatchNumber: string
  status: string
  securitySealNo: string
  transportMode: string
  transportReference?: string | null
  custodianName: string
  dispatchedAt: string
  receivedAt?: string | null
  discrepancyReported: boolean
  discrepancyNotes?: string | null
  gatePassNo: string
  items: Array<{
    id: string
    stockTransferItemId?: string | null
    name: string
    quantity: number | string
    grossWeight: number | string
    fineWeight: number | string
    receivedQuantity?: number | string | null
    damagedQuantity?: number | string | null
    missingQuantity?: number | string | null
    conditionStatus: string
    notes?: string | null
  }>
  statusHistory?: Array<{
    id: string
    previousStatus?: string | null
    newStatus: string
    changedByName?: string | null
    timestamp: string
    notes?: string | null
  }>
}

export interface StockTransfer {
  id: string
  transferNumber: string
  transferType: 'INTRA_BRANCH' | 'INTER_BRANCH'
  companyId: string
  sourceBranchId?: string | null
  sourceWarehouseId: string
  sourceLocationId?: string | null
  destBranchId?: string | null
  destWarehouseId: string
  destLocationId?: string | null
  status:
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
    | (string & {})
  requestedByUserId: string
  approvedByUserId?: string | null
  approvedAt?: string | null
  transferredByUserId?: string | null
  transferredAt?: string | null
  receivedByUserId?: string | null
  receivedAt?: string | null
  rejectedByUserId?: string | null
  rejectedAt?: string | null
  rejectionReason?: string | null
  cancelledByUserId?: string | null
  cancelledAt?: string | null
  cancellationReason?: string | null
  reason?: string | null
  expectedArrivalAt?: string | null
  notes?: string | null
  discrepancyNotes?: string | null
  createdAt: string
  updatedAt: string
  sourceWarehouse?: { id: string; name: string; branchId?: string | null; branch?: { id: string; name: string } | null }
  destWarehouse?: { id: string; name: string; branchId?: string | null; branch?: { id: string; name: string } | null }
  sourceBranch?: { id: string; name: string; code?: string } | null
  destBranch?: { id: string; name: string; code?: string } | null
  sourceLocation?: { id: string; zone?: string | null; rack?: string | null; bin: string } | null
  destLocation?: { id: string; zone?: string | null; rack?: string | null; bin: string } | null
  requestedByUser?: { id: string; name: string } | null
  approvedByUser?: { id: string; name: string } | null
  actionPermissions?: { approve: boolean; reject: boolean; cancel: boolean; dispatch: boolean; receive: boolean; allocate?: boolean; readyForDispatch?: boolean }
  auditTrail?: Array<{ id: string; action: string; actor: string; details: unknown; createdAt: string; user?: { id: string; name: string } | null }>
  transitDispatches?: TransitDispatchSummary[]
  items?: Array<{
    id: string
    requestedSku?: string | null
    requestedName?: string | null
    quantity: number | string
    grossWeight: number | string
    netWeight?: number | string
    fineWeight?: number | string
    status: string
    inventoryItem?: {
      id: string; sku: string; barcode?: string | null; itemCode?: string; name: string; itemType?: string;
      purity?: string | null; grossWeight?: number | string; netWeight?: number | string; fineWeight?: number | string;
      quantity?: number | string; status?: string; warehouseId?: string | null; branchId?: string | null;
      warehouse?: { id: string; name: string } | null
      location?: { id: string; zone?: string | null; rack?: string | null; bin: string } | null
    } | null
    product?: { id: string; name: string; sku?: string; metalType?: string | null; purity?: string | null } | null
  }>
}

export interface StockTransferSummary {
  total: number
  requested: number
  incomingRequested?: number
  outgoingRequested?: number
  approved: number
  inTransit: number
  received: number
  rejected: number
  cancelled: number
  overdue: number
}

export interface StockTransferPage {
  items: StockTransfer[]
  meta: { page: number; limit: number; total: number; totalPages: number }
}

export interface StockAdjustment {
  id: string
  adjustmentNumber: string
  companyId: string
  branchId?: string | null
  warehouseId: string
  locationId?: string | null
  inventoryItemId?: string | null
  productId?: string | null
  adjustmentType: 'INCREASE' | 'DECREASE'
  quantity: number | string
  grossWeight: number | string
  netWeight: number | string
  fineWeight: number | string
  reason: string
  status: string
  requestedByUserId: string
  approvedByUserId?: string | null
  notes?: string | null
  createdAt: string
  updatedAt?: string
  warehouse?: { id: string; name: string } | null
  inventoryItem?: { id: string; sku: string; barcode?: string | null; name: string; purity?: string; stoneWeight?: number | string } | null
  product?: { id: string; name: string; sku?: string; purity?: string } | null
}

export interface StockAdjustmentAuditEntry {
  id: string
  action: string
  actor: string
  details?: {
    adjustmentNumber?: string
    previous?: Partial<StockAdjustment>
    current?: Partial<StockAdjustment>
    diffs?: string[]
    [key: string]: unknown
  } | null
  createdAt: string
  user?: { id: string; name: string | null; email: string | null } | null
}

export interface StockAdjustmentHistoryResponse {
  adjustment: StockAdjustment
  history: StockAdjustmentAuditEntry[]
}

export interface StockCountItem {
  id: string
  sessionId: string
  inventoryItemId?: string | null
  productId?: string | null
  locationId?: string | null
  expectedQuantity: number | string
  expectedGrossWeight: number | string
  countedQuantity: number | string
  countedGrossWeight: number | string
  varianceQuantity: number | string
  varianceGrossWeight: number | string
  status: string
  notes?: string | null
  createdAt: string
  inventoryItem?: { id: string; sku: string; barcode?: string | null; itemCode?: string; purity?: string; status?: string; name: string } | null
  product?: { id: string; name: string } | null
  location?: { id: string; zone?: string | null; rack?: string | null; bin: string } | null
}

export interface StockCountSession {
  id: string
  sessionNumber: string
  companyId: string
  branchId?: string | null
  warehouseId: string
  status: 'DRAFT' | 'COUNTING' | 'REVIEW' | 'APPROVED' | 'ADJUSTED'
  startedByUserId: string
  approvedByUserId?: string | null
  notes?: string | null
  createdAt: string
  warehouse?: { id: string; name: string; branchId?: string | null; branch?: { id: string; name: string } | null } | null
  items: StockCountItem[]
}

export interface StockCountSearchResult {
  status: 'FOUND_IN_SESSION' | 'NOT_IN_SNAPSHOT' | 'DIFFERENT_WAREHOUSE' | 'NOT_FOUND'
  sessionItem?: StockCountItem | null
  inventoryItem?: InventoryItem | null
  warehouse?: { id: string; name: string } | null
  message: string
}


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

export const inventoryApi = {
  // Summary & KPIs
  getSummary: async (params?: Record<string, string>): Promise<InventorySummaryMetrics> => {
    const res = await apiClient.get<{ success: boolean; data: InventorySummaryMetrics }>('/inventory/summary', params)
    return res.data
  },

  // Items
  list: async (params?: Record<string, string>): Promise<{ items: InventoryItem[]; meta: { total: number; page: number; limit: number; totalPages: number } }> => {
    const res = await apiClient.get<{ success: boolean; data: InventoryItem[]; meta: { total: number; page: number; limit: number; totalPages: number } }>('/inventory', params)
    return {
      items: res.data || [],
      meta: res.meta || { total: 0, page: 1, limit: 25, totalPages: 1 },
    }
  },

  getById: async (id: string): Promise<InventoryItem> => {
    const res = await apiClient.get<{ success: boolean; data: InventoryItem }>(`/inventory/${id}`)
    return res.data
  },

  search: async (query: string): Promise<InventoryItem> => {
    const res = await apiClient.get<{ success: boolean; data: InventoryItem }>('/inventory/search', { q: query })
    return res.data
  },

  reserveNextItemCode: async (type: string, companyId?: string): Promise<ReservedItemCode> => {
    const params = { type, ...(companyId ? { companyId } : {}) }
    const res = await apiClient.get<{ success: boolean; data: ReservedItemCode }>('/inventory/next-item-code', params)
    return res.data
  },

  receiveStock: async (data: Record<string, unknown>): Promise<{ item: InventoryItem; ledger: InventoryLedger; tag?: any }> => {
    const res = await apiClient.post<{ success: boolean; data: { item: InventoryItem; ledger: InventoryLedger; tag?: any } }>('/inventory/receipts', data)
    return res.data
  },

  issueStock: async (data: Record<string, unknown>): Promise<{ ledger: InventoryLedger }> => {
    const res = await apiClient.post<{ success: boolean; data: { ledger: InventoryLedger } }>('/inventory/issues', data)
    return res.data
  },

  // Balances & Ledger
  getBalances: async (params?: Record<string, string>): Promise<StockBalance[]> => {
    const res = await apiClient.get<{ success: boolean; data: StockBalance[] }>('/inventory/balance', params)
    return res.data || []
  },

  getLedger: async (params?: Record<string, string>): Promise<{ items: InventoryLedger[]; meta: { total: number; page: number; limit: number; totalPages: number } }> => {
    const res = await apiClient.get<{ success: boolean; data: InventoryLedger[]; meta: { total: number; page: number; limit: number; totalPages: number } }>('/inventory/ledger', params)
    return {
      items: res.data || [],
      meta: res.meta || { total: 0, page: 1, limit: 25, totalPages: 1 },
    }
  },

  // Transfers
  getEligibleTransferBranches: async (params?: Record<string, string>): Promise<EligibleTransferBranch[]> => {
    const res = await apiClient.get<any>('/inventory/transfers/eligible-branches', params)
    const raw = res?.data ?? res
    if (Array.isArray(raw)) return raw
    if (raw && Array.isArray(raw.branches)) return raw.branches
    return []
  },

  listTransfers: async (params?: Record<string, string>): Promise<StockTransferPage> => {
    const res = await apiClient.get<{ success: boolean; data: StockTransfer[]; meta?: StockTransferPage['meta'] }>('/inventory/transfers', params)
    return { items: res.data || [], meta: res.meta || { page: 1, limit: 25, total: res.data?.length || 0, totalPages: 1 } }
  },

  getTransferSummary: async (params?: Record<string, string>): Promise<StockTransferSummary> => {
    const res = await apiClient.get<{ success: boolean; data: StockTransferSummary }>('/inventory/transfers/summary', params)
    return res.data
  },

  getTransfer: async (id: string): Promise<StockTransfer> => {
    const res = await apiClient.get<{ success: boolean; data: StockTransfer }>(`/inventory/transfers/${id}`)
    return res.data
  },

  requestTransfer: async (data: Record<string, unknown>): Promise<StockTransfer> => {
    const res = await apiClient.post<{ success: boolean; data: StockTransfer }>('/inventory/transfers', data)
    return res.data
  },

  approveTransfer: async (id: string, allocation?: any): Promise<StockTransfer> => {
    const res = await apiClient.post<{ success: boolean; data: StockTransfer }>(`/inventory/transfers/${id}/approve`, allocation || {})
    return res.data
  },

  allocateTransfer: async (id: string, payload: { sourceWarehouseId: string; sourceLocationId?: string; items: Array<{ transferItemId: string; inventoryItemId: string; quantity?: number }> }): Promise<StockTransfer> => {
    const res = await apiClient.post<{ success: boolean; data: StockTransfer }>(`/inventory/transfers/${id}/allocate`, payload)
    return res.data
  },

  markReadyForDispatch: async (id: string): Promise<StockTransfer> => {
    const res = await apiClient.post<{ success: boolean; data: StockTransfer }>(`/inventory/transfers/${id}/ready-for-dispatch`, {})
    return res.data
  },

  dispatchTransfer: async (id: string): Promise<StockTransfer> => {
    const res = await apiClient.post<{ success: boolean; data: StockTransfer }>(`/inventory/transfers/${id}/dispatch`, {})
    return res.data
  },

  receiveTransfer: async (
    id: string,
    receipt?: {
      discrepancyNotes?: string
      items?: Array<{ transferItemId: string; receivedQuantity: number; damagedQuantity?: number }>
    } | string,
  ): Promise<StockTransfer> => {
    const body = typeof receipt === 'string'
      ? { discrepancyNotes: receipt }
      : receipt || {}
    const res = await apiClient.post<{ success: boolean; data: StockTransfer }>(`/inventory/transfers/${id}/receive`, {
      ...body,
    })
    return res.data
  },

  rejectTransfer: async (id: string, reason: string): Promise<StockTransfer> => {
    const res = await apiClient.post<{ success: boolean; data: StockTransfer }>(`/inventory/transfers/${id}/reject`, { reason })
    return res.data
  },

  cancelTransfer: async (id: string, reason: string): Promise<StockTransfer> => {
    const res = await apiClient.post<{ success: boolean; data: StockTransfer }>(`/inventory/transfers/${id}/cancel`, { reason })
    return res.data
  },

  // Adjustments
  listAdjustments: async (params?: Record<string, string>): Promise<{ items: StockAdjustment[]; meta: { total: number; page: number; limit: number; totalPages: number } }> => {
    const res = await apiClient.get<{ success: boolean; data: StockAdjustment[]; meta: { total: number; page: number; limit: number; totalPages: number } }>('/inventory/adjustments', params)
    return {
      items: res.data || [],
      meta: res.meta || { total: 0, page: 1, limit: 25, totalPages: 1 },
    }
  },

  createAdjustment: async (data: Record<string, unknown>): Promise<StockAdjustment> => {
    const res = await apiClient.post<{ success: boolean; data: StockAdjustment }>('/inventory/adjustments', data)
    return res.data
  },

  updateAdjustment: async (id: string, data: Record<string, unknown>): Promise<StockAdjustment> => {
    const res = await apiClient.put<{ success: boolean; data: StockAdjustment }>(`/inventory/adjustments/${id}`, data)
    return res.data
  },

  getAdjustmentHistory: async (id: string): Promise<StockAdjustmentHistoryResponse> => {
    const res = await apiClient.get<{ success: boolean; data: StockAdjustmentHistoryResponse }>(`/inventory/adjustments/${id}/history`)
    return res.data
  },

  // Count Sessions
  listCountSessions: async (params?: Record<string, string>): Promise<{ items: StockCountSession[]; meta: { total: number; page: number; limit: number; totalPages: number } }> => {
    const res = await apiClient.get<{ success: boolean; data: StockCountSession[]; meta: { total: number; page: number; limit: number; totalPages: number } }>('/inventory/counts', params)
    return {
      items: res.data || [],
      meta: res.meta || { total: 0, page: 1, limit: 25, totalPages: 1 },
    }
  },

  getCountSessionById: async (id: string): Promise<StockCountSession> => {
    const res = await apiClient.get<{ success: boolean; data: StockCountSession }>(`/inventory/counts/${id}`)
    return res.data
  },

  createCountSession: async (data: Record<string, unknown>): Promise<StockCountSession> => {
    const res = await apiClient.post<{ success: boolean; data: StockCountSession }>('/inventory/counts', data)
    return res.data
  },

  recordCountItem: async (sessionId: string, itemId: string, data: Record<string, unknown>): Promise<StockCountSession> => {
    const res = await apiClient.post<{ success: boolean; data: StockCountSession }>(`/inventory/counts/${sessionId}/items/${itemId}`, data)
    return res.data
  },

  approveCountSession: async (id: string): Promise<StockCountSession> => {
    const res = await apiClient.post<{ success: boolean; data: StockCountSession }>(`/inventory/counts/${id}/approve`, {})
    return res.data
  },

  reopenCountSession: async (id: string, notes?: string): Promise<StockCountSession> => {
    const res = await apiClient.post<{ success: boolean; data: StockCountSession }>(`/inventory/counts/${id}/reopen`, { notes })
    return res.data
  },

  searchCountSessionItem: async (sessionId: string, query: string): Promise<StockCountSearchResult> => {
    const res = await apiClient.get<{ success: boolean; data: StockCountSearchResult; message: string }>(
      `/inventory/counts/${sessionId}/search`,
      { q: query }
    )
    return res.data
  },

  // Reconciliation
  getReconciliationReport: async (params?: Record<string, string>): Promise<InventoryReconciliationReport> => {
    const res = await apiClient.get<{ success: boolean; data: InventoryReconciliationReport }>('/inventory/reconciliation', params)
    return res.data
  },

  // Low stock
  getLowStockAlerts: async (companyId?: string) => {
    const res = await apiClient.get<{ success: boolean; data: unknown[] }>('/inventory/low-stock', companyId ? { companyId } : undefined)
    return res.data || []
  },

  // Ready-Made Finished Jewellery Inward
  createReadyMadeJewellery: async (data: any) => {
    const res = await apiClient.post<{ success: boolean; data: any; message: string }>('/inventory/ready-made-jewellery', data)
    return res.data
  },

  listReadyMadeJewellery: async (params?: Record<string, string>) => {
    const res = await apiClient.get<{ success: boolean; data: any[] }>('/inventory/ready-made-jewellery', params)
    return res.data || []
  },

  // Quick Generic Item (Loose Bullion & Workshop Raw Materials)
  createGenericMaterial: async (data: any) => {
    const res = await apiClient.post<{ success: boolean; data: any; message: string }>('/inventory/generic-materials', data)
    return res.data
  },

  listGenericMaterials: async (params?: Record<string, string>) => {
    const res = await apiClient.get<{ success: boolean; data: any[] }>('/inventory/generic-materials', params)
    return res.data || []
  },
}

// ─── React Query Hooks ────────────────────────────────────────────────────────

function getActiveBranchIdKey(): string | null {
  return typeof window !== 'undefined' ? localStorage.getItem('jwl_active_branch_id') : null
}

export function useInventorySummary(params?: Record<string, string>) {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['inventory', 'summary', params, branchKey],
    queryFn: () => inventoryApi.getSummary(params),
  })
}

export function useInventoryItems(params?: Record<string, string>, options?: { enabled?: boolean }) {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['inventory', 'items', params, branchKey],
    queryFn: () => inventoryApi.list(params),
    enabled: options?.enabled ?? true,
  })
}

export function useInventoryItem(id?: string) {
  return useQuery({
    queryKey: ['inventory', 'item', id],
    queryFn: () => {
      if (!id) throw new Error('ID required')
      return inventoryApi.getById(id)
    },
    enabled: Boolean(id),
  })
}

export function useStockBalances(params?: Record<string, string>) {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['inventory', 'balances', params, branchKey],
    queryFn: () => inventoryApi.getBalances(params),
  })
}

export function useInventoryLedger(params?: Record<string, string>) {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['inventory', 'ledger', params, branchKey],
    queryFn: () => inventoryApi.getLedger(params),
  })
}

export function useStockTransfers(params?: Record<string, string>) {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['inventory', 'transfers', params, branchKey],
    queryFn: () => inventoryApi.listTransfers(params),
  })
}

export function useEligibleTransferBranches(params?: Record<string, string>) {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['inventory', 'transfers', 'eligible-branches', params, branchKey],
    queryFn: () => inventoryApi.getEligibleTransferBranches(params),
  })
}

export function useStockTransferSummary(params?: Record<string, string>) {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['inventory', 'transfers', 'summary', params, branchKey],
    queryFn: () => inventoryApi.getTransferSummary(params),
  })
}

export function useStockTransfer(id?: string) {
  return useQuery({
    queryKey: ['inventory', 'transfers', id],
    queryFn: () => {
      if (!id) throw new Error('Transfer ID is required.')
      return inventoryApi.getTransfer(id)
    },
    enabled: Boolean(id),
  })
}

export function useStockAdjustments(params?: Record<string, string>) {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['inventory', 'adjustments', params, branchKey],
    queryFn: () => inventoryApi.listAdjustments(params),
  })
}

export function useStockAdjustmentHistory(id?: string) {
  return useQuery({
    queryKey: ['inventory', 'adjustments', id, 'history'],
    queryFn: () => (id ? inventoryApi.getAdjustmentHistory(id) : null),
    enabled: Boolean(id),
  })
}

export function useStockCountSessions(params?: Record<string, string>) {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['inventory', 'counts', params, branchKey],
    queryFn: () => inventoryApi.listCountSessions(params),
  })
}

export function useStockCountSession(id?: string) {
  return useQuery({
    queryKey: ['inventory', 'counts', id],
    queryFn: () => {
      if (!id) throw new Error('Count Session ID required')
      return inventoryApi.getCountSessionById(id)
    },
    enabled: Boolean(id),
  })
}

export function useInventoryReconciliation(params?: Record<string, string>) {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['inventory', 'reconciliation', params, branchKey],
    queryFn: () => inventoryApi.getReconciliationReport(params),
  })
}

export function useReceiveStock() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: Record<string, unknown>) => inventoryApi.receiveStock(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      queryClient.invalidateQueries({ queryKey: ['tags'] })
    },
  })
}

export function useIssueStock() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: Record<string, unknown>) => inventoryApi.issueStock(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      queryClient.invalidateQueries({ queryKey: ['logistics'] })
      queryClient.invalidateQueries({ queryKey: ['warehouses'] })
    },
  })
}

export function useRequestTransfer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: Record<string, unknown>) => inventoryApi.requestTransfer(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory', 'transfers'] })
    },
  })
}

export function useApproveTransfer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (args: string | { id: string; sourceWarehouseId?: string; sourceLocationId?: string; items?: Array<{ transferItemId?: string; inventoryItemId: string; quantity?: number }> }) => {
      const id = typeof args === 'string' ? args : args.id
      const payload = typeof args === 'string' ? undefined : { sourceWarehouseId: args.sourceWarehouseId, sourceLocationId: args.sourceLocationId, items: args.items }
      return inventoryApi.approveTransfer(id, payload)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory', 'transfers'] })
    },
  })
}

export function useAllocateTransfer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (args: { id: string; sourceWarehouseId?: string; sourceLocationId?: string; items?: Array<{ transferItemId: string; inventoryItemId: string; quantity?: number }>; data?: any }) => {
      const { id, data, ...rest } = args
      const payload = data || rest
      return inventoryApi.allocateTransfer(id, payload)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory', 'transfers'] })
    },
  })
}

export function useMarkReadyForDispatch() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => inventoryApi.markReadyForDispatch(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory', 'transfers'] })
    },
  })
}

export function useDispatchTransfer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => inventoryApi.dispatchTransfer(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      queryClient.invalidateQueries({ queryKey: ['logistics'] })
    },
  })
}

export function useReceiveTransfer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (param: string | {
      id: string
      discrepancyNotes?: string
      items?: Array<{ transferItemId: string; receivedQuantity: number; damagedQuantity?: number }>
    }) => {
      if (typeof param === 'string') {
        return inventoryApi.receiveTransfer(param)
      }
      return inventoryApi.receiveTransfer(param.id, {
        discrepancyNotes: param.discrepancyNotes,
        items: param.items,
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      queryClient.invalidateQueries({ queryKey: ['logistics'] })
    },
  })
}

export function useCancelTransfer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => inventoryApi.cancelTransfer(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      queryClient.invalidateQueries({ queryKey: ['logistics'] })
    },
  })
}

export function useRejectTransfer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => inventoryApi.rejectTransfer(id, reason),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['inventory'] }),
  })
}

export function useCreateAdjustment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: Record<string, unknown>) => inventoryApi.createAdjustment(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      queryClient.invalidateQueries({ queryKey: ['logistics'] })
    },
  })
}

export function useUpdateAdjustment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
      inventoryApi.updateAdjustment(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      queryClient.invalidateQueries({ queryKey: ['logistics'] })
    },
  })
}

export function useCreateCountSession() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: Record<string, unknown>) => inventoryApi.createCountSession(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory', 'counts'] })
    },
  })
}

export function useRecordCountItem() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ sessionId, itemId, data }: { sessionId: string; itemId: string; data: Record<string, unknown> }) =>
      inventoryApi.recordCountItem(sessionId, itemId, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['inventory', 'counts', variables.sessionId] })
      queryClient.invalidateQueries({ queryKey: ['inventory', 'counts'] })
    },
  })
}

export function useApproveCountSession() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => inventoryApi.approveCountSession(id),
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: ['inventory', 'counts', id] })
      queryClient.invalidateQueries({ queryKey: ['inventory', 'counts'] })
    },
  })
}

export function useReopenCountSession() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, notes }: { id: string; notes?: string }) => inventoryApi.reopenCountSession(id, notes),
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: ['inventory', 'counts', id] })
      queryClient.invalidateQueries({ queryKey: ['inventory', 'counts'] })
    },
  })
}

export function useGenericMaterials(params?: Record<string, string>) {
  const branchKey = getActiveBranchIdKey()
  return useQuery({
    queryKey: ['inventory', 'generic-materials', params, branchKey],
    queryFn: () => inventoryApi.listGenericMaterials(params),
  })
}

export function useCreateGenericMaterial() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: any) => inventoryApi.createGenericMaterial(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      queryClient.invalidateQueries({ queryKey: ['products'] })
      queryClient.invalidateQueries({ queryKey: ['warehouses'] })
    },
  })
}
