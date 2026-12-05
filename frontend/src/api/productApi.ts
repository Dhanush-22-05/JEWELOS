/**
 * Product Master API Client & Hooks — /api/v1/products
 */
import { apiClient } from './apiClient'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'

// ─── Interfaces ──────────────────────────────────────────────────────────────

export interface ProductCategory {
  id: string
  name: string
  description?: string | null
  status: string
  parentCategoryId?: string | null
  subCategories?: { id: string; name: string }[]
  _count?: { products: number }
}

export interface Product {
  id: string
  sku: string
  barcode?: string | null
  name: string
  description?: string | null
  productType?: string
  categoryId?: string | null
  category?: { id: string; name: string } | null
  collection?: string | null
  brand?: string | null
  metalType?: string | null
  purity?: string | null
  grossWeight: number | string
  netWeight: number | string
  fineWeight?: number | string | null
  stoneWeight?: number | string | null
  makingCharge?: number | string | null
  makingChargeType?: 'PERCENTAGE' | 'PER_GRAM' | 'FIXED' | string
  labourCharge?: number | string | null
  wastagePercent?: number | string | null
  taxRate?: number | string | null
  hsnCode?: string | null
  costPrice?: number | string | null
  sellingPrice?: number | string | null
  status: 'ACTIVE' | 'INACTIVE' | 'DISCONTINUED' | string
  unit?: string | null
  diamondClarity?: string | null
  diamondColor?: string | null
  diamondCut?: string | null
  diamondShape?: string | null
  diamondCarat?: number | string | null
  gemstoneType?: string | null
  certificateNumber?: string | null
  certificateIssuer?: string | null
  metadata?: Record<string, unknown> | null
  companyId?: string | null
  branchId?: string | null
  _count?: { inventoryItems: number }
  createdAt?: string
  updatedAt?: string
}

export interface CreateProductInput {
  sku?: string
  barcode?: string
  name: string
  description?: string
  productType?: string
  categoryId?: string
  collection?: string
  brand?: string
  metalType?: string
  purity?: string
  grossWeight?: number
  netWeight?: number
  fineWeight?: number
  stoneWeight?: number
  makingCharge?: number
  makingChargeType?: string
  labourCharge?: number
  wastagePercent?: number
  taxRate?: number
  hsnCode?: string
  costPrice?: number
  sellingPrice?: number
  status?: string
  unit?: string
  diamondClarity?: string
  diamondColor?: string
  diamondCut?: string
  diamondShape?: string
  diamondCarat?: number
  gemstoneType?: string
  certificateNumber?: string
  certificateIssuer?: string
  metadata?: Record<string, unknown> | null
}

export interface UpdateProductInput extends Partial<CreateProductInput> {
  id?: string
}

export interface ProductUsage {
  product: Product
  inventoryItemsCount: number
  inStockCount: number
  soldCount: number
  totalGrossWeightInStock: number
  totalNetWeightInStock: number
  isReferencedInTransactions: boolean
}

export interface ProductsQueryParams {
  page?: number
  limit?: number
  search?: string
  categoryId?: string
  status?: string
  metalType?: string
  purity?: string
  productType?: string
  masterType?: 'PRODUCT' | 'MATERIAL'
  sortBy?: string
  sortOrder?: 'asc' | 'desc'
}

export interface ProductsResponse {
  items: Product[]
  meta: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

// ─── Constants ────────────────────────────────────────────────────────────────

export const CATEGORIES = ['Rings', 'Necklaces', 'Bangles', 'Earrings', 'Chains', 'Pendants', 'Bracelets', 'Coins', 'Others']

export const MOCK_PRODUCTS: Product[] = [
  { id: 'P001', sku: 'SKU-4421', name: 'Diamond Solitaire Ring', categoryId: 'Rings', metalType: 'DIAMOND', productType: 'DIAMOND', purity: 'VVS1', grossWeight: 4.5, netWeight: 4.2, hsnCode: '71131910', status: 'ACTIVE', createdAt: '2026-01-15' },
  { id: 'P002', sku: 'SKU-3892', name: '22K Gold Necklace Set', categoryId: 'Necklaces', metalType: 'GOLD', productType: 'JEWELLERY', purity: '22K', grossWeight: 32.5, netWeight: 31.8, hsnCode: '71131910', status: 'ACTIVE', createdAt: '2026-02-10' },
  { id: 'P003', sku: 'SKU-5210', name: 'Kundan Bangles (Pair)', categoryId: 'Bangles', metalType: 'GOLD', productType: 'JEWELLERY', purity: '22K', grossWeight: 45.0, netWeight: 42.0, hsnCode: '71131910', status: 'ACTIVE', createdAt: '2026-03-05' },
]

export const METALS = ['GOLD', 'SILVER', 'PLATINUM', 'PALLADIUM', 'DIAMOND']
export const PURITIES = ['24K', '22K', '20K', '18K', '14K', '999', '916', '750', '925', '950']

export const METAL_PURITY_MAP: Record<string, string[]> = {
  GOLD: ['24K', '22K', '20K', '18K', '14K', '999', '916', '750', '585'],
  SILVER: ['999', '925', '900', '800'],
  PLATINUM: ['950', '900', '850'],
  PALLADIUM: ['950', '500'],
  DIAMOND: ['18K', '14K', 'PLATINUM', 'N/A'],
}

export function getPuritiesForMetal(metal: string = 'GOLD'): string[] {
  const upper = metal.toUpperCase().trim()
  return METAL_PURITY_MAP[upper] || PURITIES
}

export function getDefaultPurityForMetal(metal: string = 'GOLD'): string {
  const upper = metal.toUpperCase().trim()
  if (upper === 'GOLD') return '22K'
  if (upper === 'SILVER') return '925'
  if (upper === 'PLATINUM') return '950'
  if (upper === 'PALLADIUM') return '950'
  return '22K'
}
export const PRODUCT_TYPES = [
  { value: 'JEWELLERY', label: 'Jewellery' },
  { value: 'GOLD_BULLION', label: 'Gold Bullion / Coin' },
  { value: 'SILVER_BULLION', label: 'Silver Bullion / Coin' },
  { value: 'DIAMOND', label: 'Loose Diamond' },
  { value: 'GEMSTONE', label: 'Loose Gemstone' },
  { value: 'RAW_MATERIAL', label: 'Raw Material' },
  { value: 'CONSUMABLE', label: 'Consumable' },
]

export const MAKING_CHARGE_TYPES = [
  { value: 'PER_GRAM', label: 'Per Gram (₹/g)' },
  { value: 'PERCENTAGE', label: 'Percentage (%)' },
  { value: 'FIXED', label: 'Fixed Amount (₹)' },
]

export const DIAMOND_CUTS = ['EXCELLENT', 'VERY_GOOD', 'GOOD', 'FAIR', 'POOR']
export const DIAMOND_COLORS = ['D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M']
export const DIAMOND_CLARITIES = ['FL', 'IF', 'VVS1', 'VVS2', 'VS1', 'VS2', 'SI1', 'SI2', 'I1', 'I2']
export const DIAMOND_SHAPES = ['ROUND', 'PRINCESS', 'EMERALD', 'OVAL', 'CUSHION', 'PEAR', 'MARQUISE', 'HEART']

// ─── API Client Methods ───────────────────────────────────────────────────────

export const productApi = {
  getProducts: async (params?: ProductsQueryParams): Promise<ProductsResponse> => {
    const stringParams: Record<string, string> = {}
    if (params) {
      if (params.page !== undefined) stringParams.page = String(params.page)
      if (params.limit !== undefined) stringParams.limit = String(params.limit)
      if (params.search) stringParams.search = params.search
      if (params.categoryId && params.categoryId !== 'All') stringParams.categoryId = params.categoryId
      if (params.status && params.status !== 'All') stringParams.status = params.status
      if (params.metalType && params.metalType !== 'All') stringParams.metalType = params.metalType
      if (params.purity && params.purity !== 'All') stringParams.purity = params.purity
      if (params.productType && params.productType !== 'All') stringParams.productType = params.productType
      if (params.masterType) stringParams.masterType = params.masterType
      if (params.sortBy) stringParams.sortBy = params.sortBy
      if (params.sortOrder) stringParams.sortOrder = params.sortOrder
    }

    const res = await apiClient.get<{
      success: boolean
      data: Product[]
      meta?: { page: number; limit: number; total: number; totalPages: number }
    }>('/products', stringParams)

    const rawList: Product[] = Array.isArray(res.data)
      ? res.data
      : Array.isArray((res as any)?.items)
      ? (res as any).items
      : Array.isArray((res.data as any)?.items)
      ? (res.data as any).items
      : Array.isArray(res)
      ? (res as unknown as Product[])
      : []

    return {
      items: rawList,
      meta: res.meta || {
        page: params?.page || 1,
        limit: params?.limit || 25,
        total: rawList.length,
        totalPages: 1,
      },
    }
  },

  getProductById: async (id: string): Promise<Product> => {
    const res = await apiClient.get<{ success: boolean; data: Product }>(`/products/${id}`)
    return res.data
  },

  createProduct: async (input: CreateProductInput): Promise<Product> => {
    const res = await apiClient.post<{ success: boolean; data: Product }>('/products', input)
    return res.data
  },

  updateProduct: async (id: string, input: UpdateProductInput): Promise<Product> => {
    const res = await apiClient.put<{ success: boolean; data: Product }>(`/products/${id}`, input)
    return res.data
  },

  toggleProductStatus: async (id: string): Promise<Product> => {
    const res = await apiClient.patch<{ success: boolean; data: Product }>(`/products/${id}/toggle-status`)
    return res.data
  },

  getCategories: async (): Promise<ProductCategory[]> => {
    const res = await apiClient.get<{ success: boolean; data: ProductCategory[] }>('/products/categories')
    return Array.isArray(res.data) ? res.data : []
  },

  getArticleTypes: async (metal?: string): Promise<Record<string, { value: string; label: string }[]> | { value: string; label: string }[]> => {
    const params: Record<string, string> = {}
    if (metal) params.metal = metal
    const res = await apiClient.get<{ success: boolean; data: any }>('/products/article-types', params)
    return res.data
  },

  getProductUsage: async (id: string): Promise<ProductUsage> => {
    const res = await apiClient.get<{ success: boolean; data: ProductUsage }>(`/products/${id}/usage`)
    return res.data
  },

  deleteProduct: async (id: string): Promise<{ success: boolean; message: string }> => {
    const res = await apiClient.delete<{ success: boolean; message: string }>(`/products/${id}`)
    return res.data
  },
}

// ─── React Query Hooks ────────────────────────────────────────────────────────

export function useProducts(params?: ProductsQueryParams) {
  return useQuery({
    queryKey: ['products', params],
    queryFn: () => productApi.getProducts(params),
    staleTime: 30_000,
  })
}

export function useProductCategories() {
  return useQuery({
    queryKey: ['product-categories'],
    queryFn: () => productApi.getCategories(),
    staleTime: 60_000,
  })
}

export function useCreateProduct() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateProductInput) => productApi.createProduct(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] })
      queryClient.invalidateQueries({ queryKey: ['product-categories'] })
    },
  })
}

export function useUpdateProduct() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateProductInput }) => productApi.updateProduct(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] })
    },
  })
}

export function useToggleProductStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => productApi.toggleProductStatus(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] })
    },
  })
}
