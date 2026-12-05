import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from './apiClient'

export interface Warehouse {
  id: string
  code: string
  name: string
  description?: string | null
  address?: string | null
  city?: string | null
  state?: string | null
  status: 'ACTIVE' | 'INACTIVE'
  companyId: string
  branchId?: string | null
  branch?: { id: string; name: string } | null
  locations?: WarehouseLocation[]
  _count?: { inventoryItems: number; stockBalances: number }
}

export interface WarehouseLocation {
  id: string
  warehouseId: string
  zone?: string | null
  rack?: string | null
  bin: string
  barcode?: string | null
  description?: string | null
  status: 'ACTIVE' | 'INACTIVE'
  warehouse?: { id: string; name: string; companyId?: string; branchId?: string | null; branch?: { id: string; name: string } | null }
  _count?: { inventoryItems: number }
}

export interface BinDetail extends WarehouseLocation {
  warehouse: {
    id: string
    name: string
    description?: string | null
    address?: string | null
    city?: string | null
    state?: string | null
    branch?: { id: string; name: string } | null
  }
  inventoryItems?: Array<{
    id: string
    sku: string
    barcode?: string | null
    itemCode: string
    name: string
    grossWeight: number | string
    netWeight: number | string
    purity?: string | null
    quantity: number | string
    unit?: string
    status: string
    sellingPrice?: number | string
    product?: { id: string; name: string; sku: string } | null
  }>
}

export interface ProductLocationLookup {
  id: string
  sku: string
  barcode?: string | null
  itemCode: string
  name: string
  grossWeight: number | string
  netWeight: number | string
  purity?: string | null
  status: string
  sellingPrice?: number | string
  warehouse?: { id: string; name: string; branchId?: string | null } | null
  location?: {
    id: string
    bin: string
    zone?: string | null
    rack?: string | null
    barcode?: string | null
    description?: string | null
    status?: string
  } | null
  product?: { id: string; name: string; sku: string; metalType?: string; purity?: string } | null
  category?: { id: string; name: string } | null
}

export interface CreateBarcodeBinInput {
  warehouseId: string
  bin?: string
  zone?: string | null
  rack?: string | null
  barcode?: string | null
  description?: string | null
  status?: 'ACTIVE' | 'INACTIVE'
}

export interface ManageBinLocationInput {
  warehouseId?: string
  bin?: string
  zone?: string | null
  rack?: string | null
  barcode?: string | null
  description?: string | null
  status?: 'ACTIVE' | 'INACTIVE'
  notes?: string | null
}

export interface MoveStockLocationInput {
  productBarcode: string
  destinationWarehouseId?: string
  destinationBinBarcode?: string
  notes?: string
}

export interface BulkAssignStockLocationInput {
  destinationBinBarcode: string
  inventoryItemIds?: string[]
  productBarcodes?: string[]
  notes?: string
}

export interface BinMovementHistoryItem {
  id: string
  movementNumber: string
  movementType: string
  referenceType: string | null
  referenceId: string | null
  performedByUserId: string | null
  performedByName?: string | null
  reason: string | null
  notes: string | null
  quantity: number | string
  grossWeight: number | string
  netWeight: number | string
  createdAt: string
  inventoryItem?: {
    id: string
    sku: string
    barcode?: string | null
    itemCode: string
    name: string
    purity?: string | null
  } | null
  sourceWarehouse?: { id: string; name: string } | null
  sourceLocation?: { id: string; bin: string; barcode?: string | null; zone?: string | null } | null
  destWarehouse?: { id: string; name: string } | null
  destLocation?: { id: string; bin: string; barcode?: string | null; zone?: string | null } | null
}

export const warehouseApi = {
  list: async (params?: { companyId?: string; branchId?: string }): Promise<Warehouse[]> => {
    const res = await apiClient.get<{ success: boolean; data: Warehouse[] }>('/warehouses', params as Record<string, string>)
    return res.data || (res as unknown as Warehouse[])
  },

  getById: async (id: string): Promise<Warehouse> => {
    const res = await apiClient.get<{ success: boolean; data: Warehouse }>(`/warehouses/${id}`)
    return res.data || (res as unknown as Warehouse)
  },

  create: async (data: Partial<Warehouse>): Promise<Warehouse> => {
    const res = await apiClient.post<{ success: boolean; data: Warehouse }>('/warehouses', data)
    return res.data || (res as unknown as Warehouse)
  },

  update: async (id: string, data: Partial<Warehouse>): Promise<Warehouse> => {
    const res = await apiClient.put<{ success: boolean; data: Warehouse }>(`/warehouses/${id}`, data)
    return res.data || (res as unknown as Warehouse)
  },

  listLocations: async (warehouseId: string): Promise<WarehouseLocation[]> => {
    const res = await apiClient.get<{ success: boolean; data: WarehouseLocation[] }>(`/warehouses/${warehouseId}/bins`)
    return res.data || (res as unknown as WarehouseLocation[])
  },

  listAllBins: async (params?: { warehouseId?: string; status?: string; search?: string }): Promise<WarehouseLocation[]> => {
    const queryParams: Record<string, string> = {}
    if (params?.warehouseId && params.warehouseId !== 'ALL') queryParams.warehouseId = params.warehouseId
    if (params?.status && params.status !== 'ALL') queryParams.status = params.status
    if (params?.search?.trim()) queryParams.search = params.search.trim()

    const res = await apiClient.get<{ success: boolean; data: WarehouseLocation[] }>('/warehouses/bins', queryParams)
    return res.data || (res as unknown as WarehouseLocation[])
  },

  scanBin: async (barcode: string): Promise<BinDetail> => {
    const res = await apiClient.get<{ success: boolean; data: BinDetail }>(`/warehouses/bins/barcode/${encodeURIComponent(barcode)}`)
    return res.data
  },

  lookupProduct: async (barcode: string): Promise<ProductLocationLookup> => {
    const res = await apiClient.get<{ success: boolean; data: ProductLocationLookup }>(`/warehouses/bins/product-lookup`, { barcode })
    return res.data
  },

  createBarcodeBin: async (data: CreateBarcodeBinInput): Promise<BinDetail> => {
    const res = await apiClient.post<{ success: boolean; data: BinDetail }>('/warehouses/bins/barcode', data)
    return res.data
  },

  moveStock: async (data: MoveStockLocationInput): Promise<any> => {
    const res = await apiClient.post<{ success: boolean; data: any }>('/warehouses/bins/move-stock', data)
    return res.data
  },

  bulkAssign: async (data: BulkAssignStockLocationInput): Promise<any> => {
    const res = await apiClient.post<{ success: boolean; data: any }>('/warehouses/bins/bulk-assign', data)
    return res.data
  },

  listBinItems: async (binId: string): Promise<any[]> => {
    const res = await apiClient.get<{ success: boolean; data: any[] }>(`/warehouses/bins/${encodeURIComponent(binId)}/items`)
    return res.data || []
  },

  listBinHistory: async (params?: { binId?: string; warehouseId?: string; limit?: number }): Promise<BinMovementHistoryItem[]> => {
    const queryParams: Record<string, string> = {}
    if (params?.binId) queryParams.binId = params.binId
    if (params?.warehouseId && params.warehouseId !== 'ALL') queryParams.warehouseId = params.warehouseId
    if (params?.limit) queryParams.limit = String(params.limit)
    const res = await apiClient.get<{ success: boolean; data: BinMovementHistoryItem[] }>('/warehouses/bins/history', queryParams)
    return res.data || []
  },

  createLocation: async (warehouseId: string, data: Partial<WarehouseLocation>): Promise<WarehouseLocation> => {
    const res = await apiClient.post<{ success: boolean; data: WarehouseLocation }>(`/warehouses/${warehouseId}/bins`, data)
    return res.data || (res as unknown as WarehouseLocation)
  },

  updateLocation: async (warehouseId: string, locationId: string, data: Partial<WarehouseLocation> & { notes?: string | null }): Promise<WarehouseLocation> => {
    const res = await apiClient.put<{ success: boolean; data: WarehouseLocation }>(`/warehouses/${warehouseId}/bins/${locationId}`, data)
    return res.data || (res as unknown as WarehouseLocation)
  },

  manageBinLocation: async (locationId: string, data: ManageBinLocationInput): Promise<WarehouseLocation> => {
    const res = await apiClient.put<{ success: boolean; data: WarehouseLocation }>(`/warehouses/bins/${encodeURIComponent(locationId)}`, data)
    return res.data || (res as unknown as WarehouseLocation)
  },
}

export function useWarehouses(params?: { companyId?: string; branchId?: string }) {
  const activeBranchId = typeof window !== 'undefined' ? localStorage.getItem('jwl_active_branch_id') : null
  return useQuery({
    queryKey: ['warehouses', params, activeBranchId],
    queryFn: () => warehouseApi.list(params),
  })
}

export function useCreateWarehouse() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: Partial<Warehouse>) => warehouseApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['warehouses'] })
      queryClient.invalidateQueries({ queryKey: ['active-warehouses-dropdown'] })
    },
  })
}

export function useUpdateWarehouse() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Warehouse> }) => warehouseApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['warehouses'] })
      queryClient.invalidateQueries({ queryKey: ['active-warehouses-dropdown'] })
    },
  })
}

export function useWarehouseLocations(warehouseId?: string) {
  return useQuery({
    queryKey: ['warehouses', warehouseId, 'locations'],
    queryFn: () => {
      if (!warehouseId) return []
      return warehouseApi.listLocations(warehouseId)
    },
    enabled: Boolean(warehouseId),
  })
}

export function useCreateWarehouseLocation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ warehouseId, data }: { warehouseId: string; data: Partial<WarehouseLocation> }) =>
      warehouseApi.createLocation(warehouseId, data),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['warehouses', variables.warehouseId, 'locations'] })
      queryClient.invalidateQueries({ queryKey: ['warehouses'] })
    },
  })
}

export function useUpdateWarehouseLocation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ warehouseId, locationId, data }: { warehouseId: string; locationId: string; data: ManageBinLocationInput }) =>
      warehouseApi.updateLocation(warehouseId, locationId, data),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['warehouses', variables.warehouseId, 'locations'] })
      queryClient.invalidateQueries({ queryKey: ['warehouses'] })
      queryClient.invalidateQueries({ queryKey: ['vault-bins'] })
      queryClient.invalidateQueries({ queryKey: ['vault-bin-history'] })
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      queryClient.invalidateQueries({ queryKey: ['inventory-items'] })
    },
  })
}

export function useManageBinLocation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ locationId, data }: { locationId: string; data: ManageBinLocationInput }) =>
      warehouseApi.manageBinLocation(locationId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vault-bins'] })
      queryClient.invalidateQueries({ queryKey: ['vault-bin-history'] })
      queryClient.invalidateQueries({ queryKey: ['warehouses'] })
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      queryClient.invalidateQueries({ queryKey: ['inventory-items'] })
    },
  })
}

export function useAllBins(params?: { warehouseId?: string; status?: string; search?: string }) {
  const activeBranchId = typeof window !== 'undefined' ? localStorage.getItem('jwl_active_branch_id') : null
  return useQuery({
    queryKey: ['vault-bins', params, activeBranchId],
    queryFn: () => warehouseApi.listAllBins(params),
  })
}

export function useCreateBarcodeBin() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: CreateBarcodeBinInput) => warehouseApi.createBarcodeBin(data),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['vault-bins'] })
      queryClient.invalidateQueries({ queryKey: ['warehouses', variables.warehouseId, 'locations'] })
      queryClient.invalidateQueries({ queryKey: ['warehouses'] })
    },
  })
}

export function useMoveStockLocation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: MoveStockLocationInput) => warehouseApi.moveStock(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vault-bins'] })
      queryClient.invalidateQueries({ queryKey: ['vault-bin-history'] })
      queryClient.invalidateQueries({ queryKey: ['warehouses'] })
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      queryClient.invalidateQueries({ queryKey: ['inventory-items'] })
    },
  })
}

export function useBulkAssignStockLocation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: BulkAssignStockLocationInput) => warehouseApi.bulkAssign(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vault-bins'] })
      queryClient.invalidateQueries({ queryKey: ['vault-bin-history'] })
      queryClient.invalidateQueries({ queryKey: ['warehouses'] })
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      queryClient.invalidateQueries({ queryKey: ['inventory-items'] })
    },
  })
}

export function useBinMovementHistory(
  params?: { binId?: string; warehouseId?: string; limit?: number },
  enabled = true
) {
  const activeBranchId = typeof window !== 'undefined' ? localStorage.getItem('jwl_active_branch_id') : null
  return useQuery({
    queryKey: ['vault-bin-history', params, activeBranchId],
    queryFn: () => warehouseApi.listBinHistory(params),
    enabled,
  })
}

