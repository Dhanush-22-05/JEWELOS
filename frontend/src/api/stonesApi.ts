import { apiClient } from './apiClient'

export interface DiamondMasterItem {
  id: string
  sku: string
  barcode?: string | null
  name?: string | null
  productType?: string | null
  diamondType?: 'NATURAL' | 'LAB_GROWN' | string | null
  shape?: string | null
  cut?: string | null
  color?: string | null
  clarity?: string | null
  carat: number | string
  numberOfStones?: number | null
  lotNumber?: string | null
  ratePerCarat?: number | null
  sellingPricePerCarat?: number | null
  dimensions?: string | null
  certificateNumber?: string | null
  certificateIssuer?: string | null
  certificateDate?: string | null
  laserInscription?: string | null
  costPrice: number | string
  sellingPrice: number | string
  status: 'IN_STOCK' | 'MOUNTED' | 'SOLD' | 'RESERVED' | 'DAMAGED' | string
  supplierId?: string | null
  supplierName?: string | null
  purchaseInvoiceNo?: string | null
  purchaseDate?: string | null
  warehouseId?: string | null
  warehouseName?: string | null
  inventoryItemId?: string | null
  companyId?: string | null
  branchId?: string | null
  createdAt: string
  updatedAt: string
  DiamondCertification?: any[]
}

export interface ReadyMadeDiamondJewelleryItem {
  id: string
  sku: string
  barcode: string
  name: string
  productType: string // 'RING', 'NECKLACE', 'EARRINGS', 'BRACELET', 'PENDANT', 'BANGLES', 'CHAIN', 'OTHER'
  designName?: string | null
  brand?: string | null
  description?: string | null
  metalType: string
  purity: string
  grossWeight: number
  netWeight: number
  diamondCarat: number
  diamondStoneCount?: number | null
  diamondQuality?: string | null
  certificateIssuer?: string | null
  certificateNumber?: string | null
  certificateDate?: string | null
  costPrice: number
  sellingPrice: number
  status: string
  supplierId?: string | null
  supplierName?: string | null
  purchaseInvoiceNo?: string | null
  purchaseDate?: string | null
  warehouseId?: string | null
  warehouseName?: string | null
  tagNumber?: string | null
  tagId?: string | null
  isReadyMade?: boolean
  createdAt: string
}

export interface CreateReadyMadeDiamondJewelleryInput {
  productId?: string
  sku?: string
  barcode?: string
  productCategory?: string
  productType: string
  name: string
  designName?: string
  brand?: string
  description?: string
  metalType: string
  purity: string
  grossWeight: number
  netWeight: number
  diamondCarat: number
  diamondStoneCount?: number
  diamondQuality?: string
  certificateIssuer?: string
  certificateNumber?: string
  certificateDate?: string
  makingCharge?: number
  wastagePercent?: number
  taxRate?: number
  taxAmount?: number
  supplierId?: string
  supplierName?: string
  purchaseInvoiceNo?: string
  purchaseDate?: string
  purchaseReference?: string
  quantity: number
  unitCost: number
  totalCost?: number
  sellingPrice?: number
  warehouseId?: string
  notes?: string
}

export interface ReadyMadeJewelleryBatchResponse {
  success: boolean
  message: string
  batchSummary: {
    productName: string
    productType: string
    totalQuantity: number
    totalPurchaseValue: number
    supplierInvoiceNo?: string | null
    supplierName?: string | null
  }
  items: ReadyMadeDiamondJewelleryItem[]
}

export interface GemstoneMasterItem {
  id: string
  code: string
  barcode?: string | null
  name: string
  variety?: string | null
  color?: string | null
  origin?: string | null
  treatment?: string | null
  qualityGrade?: string | null
  carat?: number | string | null
  quantity?: number | string | null
  unit: string
  ratePerUnit: number | string
  costPrice?: number | string | null
  sellingPrice?: number | string | null
  status: string
  companyId?: string | null
  inventoryItemId?: string | null
  createdAt: string
  updatedAt: string
}

export interface DiamondCertificationItem {
  id: string
  diamondId: string
  certificateNumber: string
  certificateIssuer: 'GIA' | 'IGI' | 'HRD' | 'SGL' | 'IN_HOUSE' | string
  issueDate?: string | null
  certifiedCarat: number | string
  certifiedColor: string
  certifiedClarity: string
  certifiedCut: string
  certifiedPolish?: string | null
  certifiedSymmetry?: string | null
  certifiedFluorescence?: string | null
  status: string
  createdAt: string
}

export interface DiamondPricingCalculationParams {
  carat: number
  ratePerCarat?: number
  diamondType?: 'NATURAL' | 'LAB_GROWN' | string
  shape?: string
  cut?: string
  color?: string
  clarity?: string
  certificateIssuer?: string
  markupPercent?: number
  taxRate?: number
}

export interface DiamondPricingCalculationResult {
  ratePerCarat: number
  baseValue: number
  markupAmount: number
  preGstValue: number
  taxAmount: number
  totalValue: number
}

export interface DiamondOverviewMetrics {
  totalLooseCarats: number
  totalLoosePieces: number
  totalDiamondLots: number
  totalReadyMadePieces: number
  totalInventoryValuation: number
  totalLooseValuation: number
  totalReadyMadeValuation: number
  availableStock: number
  reservedStock: number
  soldStock: number
  damagedStock: number
  inTransitStock: number
  warehouseBreakdown: Array<{
    warehouseId: string
    warehouseName: string
    looseCarats: number
    readyMadePieces: number
    valuation: number
  }>
  shapeBreakdown: Record<string, { carats: number; count: number }>
  qualityBreakdown: Record<string, { carats: number; count: number }>
  naturalVsLabBreakdown: {
    natural: { carats: number; count: number; valuation: number }
    labGrown: { carats: number; count: number; valuation: number }
  }
}

export interface DiamondFilterParams {
  shape?: string
  color?: string
  clarity?: string
  cut?: string
  caratMin?: number
  caratMax?: number
  status?: string
  warehouseId?: string
  diamondType?: string
  search?: string
  certificateIssuer?: string
  page?: number
  limit?: number
}

export interface ApiResponse<T> {
  success: boolean
  data: T
  message?: string
}

export const stonesApi = {
  // ─── Diamonds Master ────────────────────────────────────────────────────────
  listDiamonds: async (params?: DiamondFilterParams): Promise<DiamondMasterItem[]> => {
    const queryParams: Record<string, string> = {}
    if (params?.shape && params.shape !== 'ALL') queryParams.shape = params.shape
    if (params?.color && params.color !== 'ALL') queryParams.color = params.color
    if (params?.clarity && params.clarity !== 'ALL') queryParams.clarity = params.clarity
    if (params?.cut && params.cut !== 'ALL') queryParams.cut = params.cut
    if (params?.status && params.status !== 'ALL') queryParams.status = params.status
    if (params?.warehouseId && params.warehouseId !== 'ALL') queryParams.warehouseId = params.warehouseId
    if (params?.diamondType && params.diamondType !== 'ALL') queryParams.diamondType = params.diamondType
    if (params?.search) queryParams.search = params.search
    if (params?.certificateIssuer && params.certificateIssuer !== 'ALL') queryParams.certificateIssuer = params.certificateIssuer
    if (params?.caratMin !== undefined) queryParams.caratMin = String(params.caratMin)
    if (params?.caratMax !== undefined) queryParams.caratMax = String(params.caratMax)
    if (params?.page) queryParams.page = String(params.page)
    if (params?.limit) queryParams.limit = String(params.limit)

    const res = await apiClient.get<ApiResponse<DiamondMasterItem[]>>('/diamonds', queryParams)
    return res.data || []
  },

  getDiamondById: async (id: string): Promise<DiamondMasterItem> => {
    const res = await apiClient.get<ApiResponse<DiamondMasterItem>>(`/diamonds/${id}`)
    return res.data
  },

  getDiamondOverviewMetrics: async (): Promise<DiamondOverviewMetrics> => {
    const res = await apiClient.get<ApiResponse<DiamondOverviewMetrics>>('/diamonds/overview')
    return res.data
  },

  getDiamondReports: async (): Promise<any> => {
    const res = await apiClient.get<ApiResponse<any>>('/diamonds/reports')
    return res.data
  },

  // ─── Ready-Made Diamond Jewellery (Finished Goods) ─────────────────────────
  createReadyMadeJewellery: async (
    data: CreateReadyMadeDiamondJewelleryInput
  ): Promise<ReadyMadeJewelleryBatchResponse> => {
    const res = await apiClient.post<ApiResponse<ReadyMadeJewelleryBatchResponse>>('/diamonds/ready-made', data)
    return res.data
  },

  listReadyMadeJewellery: async (params?: {
    productType?: string
    status?: string
    search?: string
    metalType?: string
    warehouseId?: string
    limit?: number
  }): Promise<ReadyMadeDiamondJewelleryItem[]> => {
    const res = await apiClient.get<ApiResponse<ReadyMadeDiamondJewelleryItem[]>>('/diamonds/ready-made', params)
    return res.data
  },

  createDiamond: async (data: {
    sku?: string
    barcode?: string
    name?: string
    diamondType?: string
    shape: string
    cut: string
    color: string
    clarity: string
    carat: number
    numberOfStones?: number
    lotNumber?: string
    ratePerCarat?: number
    sellingPricePerCarat?: number
    category?: string
    designName?: string
    brand?: string
    description?: string
    supplierDesignCode?: string
    dimensions?: string
    certificateNumber?: string
    certificateIssuer?: string
    certificateDate?: string
    laserInscription?: string
    costPrice?: number
    sellingPrice?: number
    supplierId?: string
    supplierName?: string
    purchaseDate?: string
    purchaseInvoiceNo?: string
    taxRate?: number
    taxAmount?: number
    makingCharge?: number
    warehouseId?: string
    notes?: string
  }): Promise<DiamondMasterItem> => {
    const res = await apiClient.post<ApiResponse<DiamondMasterItem>>('/diamonds', data)
    return res.data
  },

  updateDiamond: async (
    id: string,
    data: {
      costPrice?: number
      sellingPrice?: number
      status?: string
      certificateNumber?: string
      certificateIssuer?: string
    }
  ): Promise<DiamondMasterItem> => {
    const res = await apiClient.patch<ApiResponse<DiamondMasterItem>>(`/diamonds/${id}`, data)
    return res.data
  },

  // ─── Pricing & Valuation ──────────────────────────────────────────────────
  calculateDiamondPrice: async (
    params: DiamondPricingCalculationParams
  ): Promise<DiamondPricingCalculationResult> => {
    const res = await apiClient.post<ApiResponse<DiamondPricingCalculationResult>>('/diamonds/pricing', params)
    return res.data
  },

  getDiamondStockSummary: async (): Promise<any> => {
    const res = await apiClient.get<ApiResponse<any>>('/diamonds/stock')
    return res.data
  },

  getDiamondValuation: async (): Promise<any> => {
    const res = await apiClient.get<ApiResponse<any>>('/diamonds/valuation')
    return res.data
  },

  // ─── Certifications & Grading ─────────────────────────────────────────────
  createCertification: async (data: {
    diamondId: string
    certificateNumber: string
    certificateIssuer: 'GIA' | 'IGI' | 'HRD' | 'SGL' | 'IN_HOUSE' | string
    certifiedCarat: number
    certifiedColor: string
    certifiedClarity: string
    certifiedCut: string
    certifiedPolish?: string
    certifiedSymmetry?: string
    certifiedFluorescence?: string
    issueDate?: string
    verificationDate?: string
    certificateUrl?: string
    laserInscription?: string
    notes?: string
  }): Promise<DiamondCertificationItem> => {
    const res = await apiClient.post<ApiResponse<DiamondCertificationItem>>('/diamonds/certifications', data)
    return res.data
  },

  listCertifications: async (diamondId?: string): Promise<DiamondCertificationItem[]> => {
    const params: Record<string, string> = {}
    if (diamondId) params.diamondId = diamondId
    const res = await apiClient.get<ApiResponse<DiamondCertificationItem[]>>('/diamonds/certifications', params)
    return res.data || []
  },

  listGradings: async (diamondId?: string): Promise<any[]> => {
    const params: Record<string, string> = {}
    if (diamondId) params.diamondId = diamondId
    const res = await apiClient.get<ApiResponse<any[]>>('/diamonds/gradings', params)
    return res.data || []
  },

  getStoneLedger: async (stoneType?: string): Promise<any[]> => {
    const params: Record<string, string> = {}
    if (stoneType) params.stoneType = stoneType
    const res = await apiClient.get<ApiResponse<any[]>>('/stones/ledger', params)
    return res.data || []
  },

  // ─── Gemstones Master ───────────────────────────────────────────────────────
  listGemstones: async (params?: {
    name?: string
    variety?: string
    origin?: string
    treatment?: string
    status?: string
    page?: number
    limit?: number
  }): Promise<GemstoneMasterItem[]> => {
    const queryParams: Record<string, string> = {}
    if (params?.name) queryParams.name = params.name
    if (params?.variety) queryParams.variety = params.variety
    if (params?.origin) queryParams.origin = params.origin
    if (params?.treatment) queryParams.treatment = params.treatment
    if (params?.status) queryParams.status = params.status
    if (params?.page) queryParams.page = String(params.page)
    if (params?.limit) queryParams.limit = String(params.limit)

    const res = await apiClient.get<ApiResponse<GemstoneMasterItem[]>>('/gemstones', queryParams)
    return res.data || []
  },

  getGemstoneById: async (id: string): Promise<GemstoneMasterItem> => {
    const res = await apiClient.get<ApiResponse<GemstoneMasterItem>>(`/gemstones/${id}`)
    return res.data
  },

  createGemstone: async (data: {
    code?: string
    barcode?: string
    name: string
    variety?: string
    color?: string
    origin?: string
    treatment?: string
    qualityGrade?: string
    shape?: string
    carat?: number
    quantity?: number
    unit?: string
    ratePerUnit?: number
    costPrice?: number
    sellingPrice?: number
    warehouseId?: string
    batchLot?: string
  }): Promise<GemstoneMasterItem> => {
    const res = await apiClient.post<ApiResponse<GemstoneMasterItem>>('/gemstones', data)
    return res.data
  },

  getGemstoneStockSummary: async (): Promise<any> => {
    const res = await apiClient.get<ApiResponse<any>>('/gemstones/stock')
    return res.data
  },

  getGemstoneValuation: async (): Promise<any> => {
    const res = await apiClient.get<ApiResponse<any>>('/gemstones/valuation')
    return res.data
  },

  calculateGemstonePrice: async (params: any): Promise<any> => {
    const res = await apiClient.post<ApiResponse<any>>('/gemstones/pricing', params)
    return res.data
  },
}

