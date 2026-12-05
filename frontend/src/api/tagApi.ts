/**
 * Tag API — /api/v1/tags
 */

import { apiClient } from './apiClient'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TagWeights {
  grossWeight: number
  stoneWeight: number
  diamondWeight: number
  netWeight: number
  fineWeight: number
}

export interface TagPricing {
  goldValue: number
  wastagePercent: number
  labourCharge: number
  stoneValue: number
  diamondValue: number
  sellingPrice: number
}

export interface TagLocation {
  branch: string
  location: string
  box: string
}

export interface TagAuditLog {
  id: string
  action: 'CREATED' | 'TAGGED' | 'TRANSFERRED' | 'RESERVED' | 'SOLD' | 'RETURNED'
  timestamp: string
  user: string
  details: string
}

export interface TagItem {
  id: string
  tagNumber: string
  sku?: string
  huid: string | null
  category: string
  metal: string
  purity: string
  grossWeight: number
  netWeight: number
  fineWeight: number
  branch: string
  price: number
  status: string
  isPrinted?: boolean
  printedAt?: string | null
  printCount?: number
  lastPrintedBy?: string | null
  createdAt: string
  updatedAt?: string
  companyId?: string | null
  branchId?: string | null
  inventoryItemId?: string | null

  // Linked InventoryItem details from backend
  inventoryItem?: {
    id: string
    sku: string
    barcode: string | null
    itemCode: string
    name: string
    itemType: string
    grossWeight: number | string
    netWeight: number | string
    fineWeight: number | string
    stoneWeight?: number | string
    costPrice?: number | string
    sellingPrice: number | string
    status: string
    product?: {
      id: string
      name: string
      sku: string
      metalType?: string | null
      purity?: string | null
      makingCharge?: number | string | null
      labourCharge?: number | string | null
      wastagePercent?: number | string | null
      taxRate?: number | string | null
    } | null
    category?: {
      id: string
      name: string
    } | null
    warehouse?: {
      id: string
      name: string
    } | null
    branch?: {
      id: string
      name: string
    } | null
    design?: {
      id: string
      designNumber: string
      name: string
    } | null
    cadModel?: {
      id: string
      cadNumber: string
      name: string
      version: string
    } | null
  } | null

  // Extended Details
  weights?: TagWeights
  pricing?: TagPricing
  stock?: TagLocation
  audit?: TagAuditLog[]
}

export interface PrintableTagDto {
  id: string
  tagNumber: string
  huid: string | null
  category: string
  metal: string
  purity: string
  grossWeight: number
  netWeight: number
  fineWeight: number
  stoneWeight: number
  price: number
  makingCharge: number
  branch: string
  warehouseName: string | null
  status: string
  isPrinted: boolean
  printedAt: string | null
  printCount: number
  itemCode: string | null
  sku: string | null
  barcode: string | null
  productName: string | null
  qrPayload: string
  createdAt: string
}

export interface ResolvedTagItem {
  matchedBy: 'tag' | 'inventoryItem' | 'diamond'
  tag: TagItem | null
  inventoryItem: any
  diamond?: any | null
  isEligibleForSale: boolean
  ineligibilityReason?: string
}

export interface GenerateTagPayload {
  inventoryItemId: string
  huid?: string
  tagNumber?: string
  prefix?: string
}

export interface GenerateBatchTagsPayload {
  items: GenerateTagPayload[]
  prefix?: string
}

export interface AssignHuidPayload {
  huid?: string | null
  mode?: 'ASSIGN_OFFICIAL' | 'GENERATE_INTERNAL'
}

export interface TagsSummary {
  total: number
  active: number
  untagged: number
  printed: number
  unprinted: number
  sold: number
  cancelled: number
  today: number
}

export interface PaginatedTagsResponse {
  items: TagItem[]
  total: number
  page: number
  limit: number
  totalPages: number
}

export const BRANCHES = ['Main Branch', 'Andheri Branch', 'Bandra Branch']

export const MOCK_TAGS: TagItem[] = [
  {
    id: 'T001',
    tagNumber: 'TAG-10045',
    sku: 'SKU-4421',
    huid: 'HD89A1',
    category: 'Rings',
    metal: 'Gold',
    purity: '18K',
    grossWeight: 4.5,
    netWeight: 4.05,
    fineWeight: 3.038,
    branch: 'Main Branch',
    price: 42500,
    status: 'IN_STOCK',
    createdAt: '2026-08-01',
  },
  {
    id: 'T002',
    tagNumber: 'TAG-10046',
    sku: 'SKU-4421',
    huid: 'HD89A2',
    category: 'Rings',
    metal: 'Gold',
    purity: '18K',
    grossWeight: 4.52,
    netWeight: 4.07,
    fineWeight: 3.053,
    branch: 'Main Branch',
    price: 42700,
    status: 'SOLD',
    createdAt: '2026-08-01',
  },
  {
    id: 'T003',
    tagNumber: 'TAG-10047',
    sku: 'SKU-3892',
    huid: 'HD12B4',
    category: 'Necklaces',
    metal: 'Gold',
    purity: '22K',
    grossWeight: 85.0,
    netWeight: 82.5,
    fineWeight: 75.625,
    branch: 'Andheri Branch',
    price: 685000,
    status: 'IN_STOCK',
    createdAt: '2026-08-05',
  },
  {
    id: 'T004',
    tagNumber: 'TAG-10048',
    sku: 'SKU-5210',
    huid: 'HD44C9',
    category: 'Bangles',
    metal: 'Gold',
    purity: '22K',
    grossWeight: 48.0,
    netWeight: 45.2,
    fineWeight: 41.433,
    branch: 'Main Branch',
    price: 385000,
    status: 'IN_TRANSIT',
    createdAt: '2026-08-10',
  },
  {
    id: 'T005',
    tagNumber: 'TAG-10049',
    sku: 'SKU-2891',
    huid: 'HD99X1',
    category: 'Earrings',
    metal: 'Gold',
    purity: '18K',
    grossWeight: 12.5,
    netWeight: 12.5,
    fineWeight: 9.375,
    branch: 'Main Branch',
    price: 85000,
    status: 'IN_STOCK',
    createdAt: '2026-08-12',
  },
  {
    id: 'T006',
    tagNumber: 'TAG-10050',
    sku: 'SKU-6104',
    huid: 'HD77Y2',
    category: 'Chains',
    metal: 'Platinum',
    purity: '950',
    grossWeight: 15.2,
    netWeight: 15.2,
    fineWeight: 14.44,
    branch: 'Andheri Branch',
    price: 110000,
    status: 'REPAIR',
    createdAt: '2026-08-14',
  },
  {
    id: 'T007',
    tagNumber: 'TAG-10051',
    sku: 'SKU-4872',
    huid: '',
    category: 'Necklaces',
    metal: 'Gold',
    purity: '22K',
    grossWeight: 120.0,
    netWeight: 115.0,
    fineWeight: 105.417,
    branch: 'Main Branch',
    price: 950000,
    status: 'IN_STOCK',
    createdAt: '2026-08-15',
  },
  {
    id: 'T008',
    tagNumber: 'TAG-10052',
    sku: 'SKU-4421',
    huid: 'HD89A3',
    category: 'Rings',
    metal: 'Gold',
    purity: '18K',
    grossWeight: 4.48,
    netWeight: 4.03,
    fineWeight: 3.023,
    branch: 'Bandra Branch',
    price: 42300,
    status: 'IN_STOCK',
    createdAt: '2026-08-16',
  },
]

// ─── API Calls ────────────────────────────────────────────────────────────────

export const tagApi = {
  getTags: async (params?: Record<string, string | number | boolean | undefined>): Promise<PaginatedTagsResponse> => {
    const cleanParams: Record<string, string> = {}
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== null && v !== '') {
          cleanParams[k] = String(v)
        }
      }
    }
    try {
      const res = await apiClient.get<any>('/tags', cleanParams)
      if (res && Array.isArray(res.data)) {
        return {
          items: res.data,
          total: res.meta?.total ?? res.data.length,
          page: res.meta?.page ?? 1,
          limit: res.meta?.limit ?? res.data.length,
          totalPages: res.meta?.totalPages ?? 1,
        }
      }
      if (Array.isArray(res)) {
        return { items: res, total: res.length, page: 1, limit: res.length, totalPages: 1 }
      }
      return { items: [], total: 0, page: 1, limit: 20, totalPages: 1 }
    } catch {
      const search = params?.search ? String(params.search).toLowerCase() : ''
      const filtered = search
        ? MOCK_TAGS.filter(t => t.tagNumber.toLowerCase().includes(search) || (t.sku && t.sku.toLowerCase().includes(search)))
        : MOCK_TAGS
      return { items: filtered, total: filtered.length, page: 1, limit: filtered.length, totalPages: 1 }
    }
  },

  getTagsSummary: async (branchId?: string): Promise<TagsSummary> => {
    const params = branchId ? { branchId } : undefined
    const res = await apiClient.get<any>('/tags/summary', params)
    return res?.data ?? res
  },

  getTagById: async (id: string): Promise<TagItem> => {
    const res = await apiClient.get<any>(`/tags/${id}`)
    return res?.data ?? res
  },

  resolveTag: async (code: string): Promise<ResolvedTagItem> => {
    const res = await apiClient.get<any>(`/tags/resolve/${encodeURIComponent(code)}`)
    return res?.data ?? res
  },

  generateTag: async (payload: GenerateTagPayload): Promise<TagItem> => {
    const res = await apiClient.post<any>('/tags/generate', payload)
    return res?.data ?? res
  },

  generateTagsBatch: async (payload: GenerateBatchTagsPayload): Promise<TagItem[]> => {
    const res = await apiClient.post<any>('/tags/generate-batch', payload)
    return res?.data ?? res
  },

  recordTagPrinted: async (id: string): Promise<{ count: number }> => {
    const res = await apiClient.post<any>(`/tags/${id}/print`, {})
    return res?.data ?? res
  },

  recordTagsPrintedBatch: async (tagIds: string[]): Promise<{ count: number }> => {
    const res = await apiClient.post<any>('/tags/print-batch', { tagIds })
    return res?.data ?? res
  },

  getPrintableTag: async (id: string): Promise<PrintableTagDto> => {
    const res = await apiClient.get<any>(`/tags/${id}/printable`)
    return res?.data ?? res
  },

  getPrintableTagsBatch: async (tagIds: string[]): Promise<PrintableTagDto[]> => {
    const res = await apiClient.post<any>('/tags/printable-batch', { tagIds })
    return res?.data ?? res
  },

  assignHuid: async (id: string, payload: AssignHuidPayload): Promise<TagItem> => {
    const res = await apiClient.post<any>(`/tags/${id}/huid`, payload)
    return res?.data ?? res
  },
}

export function useTags(params?: Record<string, string | number | boolean | undefined>) {
  return useQuery({
    queryKey: ['tags', params],
    queryFn: () => tagApi.getTags(params),
  })
}

export function useTagsSummary(branchId?: string) {
  return useQuery({
    queryKey: ['tags', 'summary', branchId],
    queryFn: () => tagApi.getTagsSummary(branchId),
    refetchInterval: 30000,
  })
}

export function useTag(id: string | undefined) {
  return useQuery({
    queryKey: ['tags', id],
    queryFn: () => {
      if (!id) throw new Error('A tag ID is required.')
      return tagApi.getTagById(id)
    },
    enabled: Boolean(id),
  })
}

export function usePrintableTag(id: string | undefined) {
  return useQuery({
    queryKey: ['tags', id, 'printable'],
    queryFn: () => {
      if (!id) throw new Error('A tag ID is required.')
      return tagApi.getPrintableTag(id)
    },
    enabled: Boolean(id),
  })
}

export function useGenerateTag() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: GenerateTagPayload) => tagApi.generateTag(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tags'] })
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
    },
  })
}

export function useGenerateTagsBatch() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: GenerateBatchTagsPayload) => tagApi.generateTagsBatch(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tags'] })
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
    },
  })
}

export function useRecordTagPrinted() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => tagApi.recordTagPrinted(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tags'] })
    },
  })
}

export function useRecordTagsPrintedBatch() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (tagIds: string[]) => tagApi.recordTagsPrintedBatch(tagIds),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tags'] })
    },
  })
}

export function useAssignHuid() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: AssignHuidPayload }) =>
      tagApi.assignHuid(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tags'] })
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
    },
  })
}
