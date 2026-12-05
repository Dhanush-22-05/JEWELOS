import { apiClient } from './apiClient'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'

// ─── Interfaces ───────────────────────────────────────────────────────────────

export interface Design {
  id: string
  designNumber: string
  name: string
  description?: string | null
  category: string
  categoryId?: string | null
  metal: string
  purity: string
  style?: string | null
  status: 'ACTIVE' | 'DEVELOPMENT' | 'ARCHIVED' | 'INACTIVE'
  expectedGrossWeight: number
  expectedNetWeight: number
  laborChargePerGram: number
  makingChargeType: 'PER_GRAM' | 'FIXED' | 'PERCENTAGE'
  mainImage?: string | null
  gallery?: string[]
  metadata?: Record<string, unknown> | null
  companyId: string
  branchId?: string | null
  createdAt: string
  updatedAt: string
  cadModels?: CadModel[]
  collectionDesigns?: {
    id: string
    collectionId: string
    designId: string
    sequence: number
    isFeatured: boolean
    collection: SeasonalCollection
  }[]
  boms?: {
    id: string
    bomNumber: string
    name: string
    version: number
    isActive: boolean
  }[]
  products?: {
    id: string
    sku: string
    name: string
    status: string
    sellingPrice: number
  }[]
  _count?: {
    cadModels: number
    collectionDesigns: number
    products: number
    salesOrderItems: number
    manufacturingOrders: number
  }
}

export interface CadModel {
  id: string
  cadNumber: string
  name: string
  version: string
  designId?: string | null
  fileName: string
  filePath: string
  fileSize: number
  fileFormat: string
  previewUrl?: string | null
  software?: string | null
  description?: string | null
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'REVISED'
  approvalNotes?: string | null
  approvedBy?: string | null
  approvedAt?: string | null
  metalWeightEstimate?: number | null
  diamondWeightEstimate?: number | null
  gemstoneWeightEstimate?: number | null
  metadata?: Record<string, unknown> | null
  companyId: string
  branchId?: string | null
  createdById?: string | null
  createdAt: string
  updatedAt: string
  design?: {
    id: string
    designNumber: string
    name: string
    category: string
    metal: string
    purity?: string
    mainImage?: string | null
  } | null
}

export interface SeasonalCollection {
  id: string
  code: string
  name: string
  description?: string | null
  season: 'FESTIVE' | 'WEDDING' | 'SPRING_SUMMER' | 'AUTUMN_WINTER' | 'ALL_SEASON'
  year: number
  status: 'ACTIVE' | 'UPCOMING' | 'INACTIVE' | 'ARCHIVED'
  imageUrl?: string | null
  bannerUrl?: string | null
  startDate?: string | null
  endDate?: string | null
  theme?: string | null
  companyId: string
  branchId?: string | null
  createdAt: string
  updatedAt: string
  designs?: {
    id: string
    collectionId: string
    designId: string
    sequence: number
    isFeatured: boolean
    notes?: string | null
    design: Design
  }[]
  _count?: {
    designs: number
  }
}

export interface ApiResponse<T> {
  success: boolean
  data: T
  message?: string
  meta?: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

// ─── API Methods ──────────────────────────────────────────────────────────────

export const designApi = {
  // ── Design Catalog ──
  getDesigns: async (params?: Record<string, string>) => {
    const res = await apiClient.get<ApiResponse<Design[]>>('/designs', params)
    return res.data ?? []
  },

  getDesignById: async (id: string) => {
    const res = await apiClient.get<ApiResponse<Design>>(`/designs/${id}`)
    return res.data
  },

  createDesign: async (data: Partial<Design>) => {
    const res = await apiClient.post<ApiResponse<Design>>('/designs', data)
    return res.data
  },

  updateDesign: async (id: string, data: Partial<Design>) => {
    const res = await apiClient.put<ApiResponse<Design>>(`/designs/${id}`, data)
    return res.data
  },

  deleteDesign: async (id: string) => {
    const res = await apiClient.delete<ApiResponse<Design>>(`/designs/${id}`)
    return res.data
  },

  uploadDesignImages: async (files: File[]) => {
    const formData = new FormData()
    files.forEach((f) => formData.append('images', f))
    const res = await apiClient.postForm<ApiResponse<{ urls: string[]; mainImage: string }>>(
      '/designs/upload-images',
      formData
    )
    return res.data
  },

  // ── CAD Models ──
  getCadModels: async (params?: Record<string, string>) => {
    const res = await apiClient.get<ApiResponse<CadModel[]>>('/cad-models', params)
    return res.data ?? []
  },

  getCadModelById: async (id: string) => {
    const res = await apiClient.get<ApiResponse<CadModel>>(`/cad-models/${id}`)
    return res.data
  },

  createCadModel: async (formData: FormData) => {
    const res = await apiClient.postForm<ApiResponse<CadModel>>('/cad-models', formData)
    return res.data
  },

  updateCadModel: async (id: string, data: Partial<CadModel>) => {
    const res = await apiClient.put<ApiResponse<CadModel>>(`/cad-models/${id}`, data)
    return res.data
  },

  updateCadStatus: async (id: string, data: { status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'REVISED'; approvalNotes?: string }) => {
    const res = await apiClient.patch<ApiResponse<CadModel>>(`/cad-models/${id}/status`, data)
    return res.data
  },

  deleteCadModel: async (id: string) => {
    const res = await apiClient.delete<ApiResponse<CadModel>>(`/cad-models/${id}`)
    return res.data
  },

  downloadCadFile: async (id: string, fileName = 'model.cad') => {
    const rawBase = import.meta.env.VITE_API_BASE_URL || '/api/v1'
    const baseUrl = rawBase.replace(/\/+$/, '')
    const token = localStorage.getItem('jwl_access_token') || sessionStorage.getItem('jwl_access_token')
    const activeBranchId = localStorage.getItem('jwl_active_branch_id') || sessionStorage.getItem('jwl_active_branch_id')
    const headers: Record<string, string> = {}
    if (token) headers['Authorization'] = `Bearer ${token}`
    if (activeBranchId) headers['x-branch-id'] = activeBranchId

    const res = await fetch(`${baseUrl}/cad-models/${id}/download`, {
      headers,
    })
    if (!res.ok) {
      let errText = 'Failed to download CAD file.'
      try {
        const json = await res.json()
        if (json.message) errText = json.message
      } catch {}
      throw new Error(errText)
    }
    const blob = await res.blob()
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = fileName
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    window.URL.revokeObjectURL(url)
  },

  // ── Seasonal Collections ──
  getCollections: async (params?: Record<string, string>) => {
    const res = await apiClient.get<ApiResponse<SeasonalCollection[]>>('/collections', params)
    return res.data ?? []
  },

  getCollectionById: async (id: string) => {
    const res = await apiClient.get<ApiResponse<SeasonalCollection>>(`/collections/${id}`)
    return res.data
  },

  createCollection: async (data: Partial<SeasonalCollection> & { designIds?: string[] }) => {
    const res = await apiClient.post<ApiResponse<SeasonalCollection>>('/collections', data)
    return res.data
  },

  updateCollection: async (id: string, data: Partial<SeasonalCollection>) => {
    const res = await apiClient.put<ApiResponse<SeasonalCollection>>(`/collections/${id}`, data)
    return res.data
  },

  deleteCollection: async (id: string) => {
    const res = await apiClient.delete<ApiResponse<SeasonalCollection>>(`/collections/${id}`)
    return res.data
  },

  addDesignsToCollection: async (collectionId: string, designIds: string[], notes?: string) => {
    const res = await apiClient.post<ApiResponse<SeasonalCollection>>(`/collections/${collectionId}/designs`, {
      designIds,
      notes,
    })
    return res.data
  },

  removeDesignFromCollection: async (collectionId: string, designId: string) => {
    const res = await apiClient.delete<ApiResponse<SeasonalCollection>>(
      `/collections/${collectionId}/designs/${designId}`
    )
    return res.data
  },

  uploadCollectionImage: async (file: File) => {
    const formData = new FormData()
    formData.append('image', file)
    const res = await apiClient.postForm<ApiResponse<{ url: string }>>('/collections/upload-image', formData)
    return res.data
  },
}

export function useDesigns(params?: Record<string, string>) {
  return useQuery({
    queryKey: ['designs', params],
    queryFn: () => designApi.getDesigns(params),
  })
}

export function useCadModels(params?: Record<string, string>) {
  return useQuery({
    queryKey: ['cad-models', params],
    queryFn: () => designApi.getCadModels(params),
  })
}
