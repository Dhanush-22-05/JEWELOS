// Diamond 4Cs Constants
export const DIAMOND_SHAPES = ['ROUND', 'PRINCESS', 'OVAL', 'CUSHION', 'EMERALD', 'PEAR', 'MARQUISE', 'RADIANT', 'HEART', 'ASSCHER'] as const
export type DiamondShape = typeof DIAMOND_SHAPES[number]

export const DIAMOND_COLORS = ['D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N'] as const
export type DiamondColor = typeof DIAMOND_COLORS[number]

export const DIAMOND_CLARITIES = ['FL', 'IF', 'VVS1', 'VVS2', 'VS1', 'VS2', 'SI1', 'SI2', 'I1', 'I2', 'I3'] as const
export type DiamondClarity = typeof DIAMOND_CLARITIES[number]

export const DIAMOND_CUTS = ['EXCELLENT', 'VERY_GOOD', 'GOOD', 'FAIR', 'POOR'] as const
export type DiamondCut = typeof DIAMOND_CUTS[number]

export const CERTIFICATE_ISSUERS = ['GIA', 'IGI', 'HRD', 'SGL', 'IN_HOUSE'] as const
export type CertificateIssuer = typeof CERTIFICATE_ISSUERS[number]

export const GEMSTONE_TREATMENTS = ['NONE', 'HEAT', 'OIL', 'RESIN', 'DIFFUSION', 'IRRADIATION', 'OTHER'] as const
export type GemstoneTreatment = typeof GEMSTONE_TREATMENTS[number]

export const GEMSTONE_TYPES = ['RUBY', 'SAPPHIRE', 'EMERALD', 'AMETHYST', 'TOPAZ', 'GARNET', 'OPAL', 'PEARL', 'AQUAMARINE', 'OTHER'] as const
export type GemstoneType = typeof GEMSTONE_TYPES[number]

// DTO interfaces
export interface CreateDiamondDto {
  companyId?: string | undefined
  branchId?: string | undefined
  sku?: string | undefined
  barcode?: string | undefined
  name?: string | undefined
  diamondType?: 'NATURAL' | 'LAB_GROWN' | string | undefined
  shape: string
  cut: string
  color: string
  clarity: string
  carat: number
  numberOfStones?: number | undefined
  lotNumber?: string | undefined
  ratePerCarat?: number | undefined
  sellingPricePerCarat?: number | undefined
  category?: string | undefined
  designName?: string | undefined
  brand?: string | undefined
  description?: string | undefined
  supplierDesignCode?: string | undefined
  dimensions?: string | undefined
  polish?: string | undefined
  symmetry?: string | undefined
  fluorescence?: string | undefined
  laserInscription?: string | undefined
  origin?: string | undefined
  treatment?: string | undefined
  certificateNumber?: string | undefined
  certificateIssuer?: string | undefined
  certificateDate?: string | Date | undefined
  costPrice?: number | undefined
  sellingPrice?: number | undefined
  supplierId?: string | null | undefined
  supplierName?: string | null | undefined
  purchaseDate?: string | Date | null | undefined
  purchaseInvoiceNo?: string | null | undefined
  taxRate?: number | undefined
  taxAmount?: number | undefined
  makingCharge?: number | undefined
  warehouseId?: string | null | undefined
  notes?: string | null | undefined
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

export interface CreateDiamondCertificationDto {
  companyId?: string | undefined
  branchId?: string | undefined
  diamondId: string
  certificateNumber: string
  certificateIssuer: string
  issueDate?: string | Date | undefined
  verificationDate?: string | Date | undefined
  certificateUrl?: string | undefined
  laserInscription?: string | undefined
  certifiedCarat: number
  certifiedColor: string
  certifiedClarity: string
  certifiedCut: string
  certifiedPolish?: string | undefined
  certifiedSymmetry?: string | undefined
  certifiedFluorescence?: string | undefined
  notes?: string | undefined
}

export interface CreateDiamondGradingDto {
  companyId: string
  branchId?: string | undefined
  diamondId: string
  carat: number
  color: string
  clarity: string
  cut: string
  polish?: string | undefined
  symmetry?: string | undefined
  fluorescence?: string | undefined
  measurements?: string | undefined
  gradingDate?: string | Date | undefined
  graderName?: string | undefined
  certificationId?: string | undefined
  notes?: string | undefined
}

export interface CreateDiamondReceiptDto {
  companyId: string
  branchId?: string | undefined
  supplierId?: string | undefined
  purchaseOrderId?: string | undefined
  diamondId: string
  certificationId?: string | undefined
  carat: number
  shape?: string | undefined
  color?: string | undefined
  clarity?: string | undefined
  cut?: string | undefined
  quantity?: number | undefined
  ratePerCarat?: number | undefined
  taxRate?: number | undefined
  warehouseId: string
  locationId?: string | undefined
  productId?: string | undefined
  receivedById?: string | undefined
  notes?: string | undefined
}

export interface CreateDiamondIssueDto {
  companyId: string
  branchId?: string | undefined
  diamondId?: string | undefined
  inventoryItemId?: string | undefined
  carat: number
  quantity?: number | undefined
  sourceWarehouseId: string
  destination: string
  recipientName?: string | undefined
  employeeId?: string | undefined
  purpose?: string | undefined
  issuedById?: string | undefined
  notes?: string | undefined
}

export interface CreateGemstoneDto {
  companyId?: string | undefined
  branchId?: string | undefined
  code?: string | undefined
  barcode?: string | undefined
  name: string
  variety?: string | undefined
  color?: string | undefined
  origin?: string | undefined
  treatment?: string | undefined
  qualityGrade?: string | undefined
  shape?: string | undefined
  clarity?: string | undefined
  cut?: string | undefined
  carat?: number | undefined
  quantity?: number | undefined
  warehouseId?: string | undefined
  batchLot?: string | undefined
  trackingType?: string | undefined
  certificationNumber?: string | undefined
  certificationIssuer?: string | undefined
  certificationDate?: string | Date | undefined
  unit?: string | undefined
  ratePerUnit?: number | undefined
  costPrice?: number | undefined
  sellingPrice?: number | undefined
}

export interface CreateGemstoneReceiptDto {
  companyId: string
  branchId?: string | undefined
  supplierId?: string | undefined
  gemstoneId: string
  variety?: string | undefined
  origin?: string | undefined
  treatment?: string | undefined
  carat: number
  quantity?: number | undefined
  ratePerCarat?: number | undefined
  taxRate?: number | undefined
  warehouseId: string
  locationId?: string | undefined
  productId?: string | undefined
  receivedById?: string | undefined
  notes?: string | undefined
}

export interface CreateGemstoneIssueDto {
  companyId: string
  branchId?: string | undefined
  gemstoneId?: string | undefined
  inventoryItemId?: string | undefined
  carat: number
  quantity?: number | undefined
  sourceWarehouseId: string
  destination: string
  recipientName?: string | undefined
  employeeId?: string | undefined
  purpose?: string | undefined
  issuedById?: string | undefined
  notes?: string | undefined
}

export interface StonePricingParams {
  carat: number
  ratePerCarat?: number | undefined
  diamondType?: 'NATURAL' | 'LAB_GROWN' | string | undefined
  shape?: string | undefined
  cut?: string | undefined
  color?: string | undefined
  clarity?: string | undefined
  certificateIssuer?: string | undefined
  markupPercent?: number | undefined
  taxRate?: number | undefined
}

export interface StonePricingResult {
  ratePerCarat: number
  baseValue: number
  markupAmount: number
  preGstValue: number
  taxAmount: number
  totalValue: number
}

// ─── Ready-Made Diamond Jewellery Stock Entry Types ─────────────────────────
export const READY_MADE_JEWELLERY_TYPES = [
  'RING',
  'NECKLACE',
  'EARRINGS',
  'BRACELET',
  'PENDANT',
  'BANGLES',
  'CHAIN',
  'OTHER',
] as const
export type ReadyMadeJewelleryType = typeof READY_MADE_JEWELLERY_TYPES[number]

export interface CreateReadyMadeDiamondJewelleryDto {
  productId?: string | undefined
  sku?: string | undefined
  barcode?: string | undefined
  productCategory?: string | undefined // "Diamond Jewellery"
  productType: string // 'RING' | 'NECKLACE' | 'EARRINGS' | 'BRACELET' | 'PENDANT' | 'BANGLES' | 'CHAIN' | 'OTHER'
  name: string
  designName?: string | undefined
  brand?: string | undefined
  description?: string | undefined
  metalType: string // 'GOLD' | 'SILVER' | 'PLATINUM' | 'ROSE_GOLD' | 'WHITE_GOLD'
  purity: string // '18K', '22K', '14K', '950', etc.
  grossWeight: number
  netWeight: number
  diamondCarat: number
  diamondStoneCount?: number | undefined
  diamondQuality?: string | undefined // e.g. "EF-VVS", "GH-VS", "IJ-SI"
  certificateIssuer?: string | undefined // 'GIA' | 'IGI' | 'HRD' | 'SGL' | 'IN_HOUSE' | 'NONE'
  certificateNumber?: string | undefined
  certificateDate?: string | Date | undefined
  makingCharge?: number | undefined
  wastagePercent?: number | undefined
  taxRate?: number | undefined
  taxAmount?: number | undefined
  supplierId?: string | null | undefined
  supplierName?: string | null | undefined
  purchaseInvoiceNo?: string | null | undefined
  purchaseDate?: string | Date | null | undefined
  purchaseReference?: string | undefined
  quantity: number // Number of physical pieces received (e.g. 1, 2, 5, 10)
  unitCost: number // Purchase cost per piece
  totalCost?: number | undefined // Total purchase value
  sellingPrice?: number | undefined // Retail selling price per piece
  warehouseId?: string | null | undefined
  notes?: string | null | undefined
}

export interface ReadyMadeDiamondJewelleryPieceResult {
  id: string
  sku: string
  barcode: string
  name: string
  productId?: string
  productSku?: string
  productType: string
  metalType: string
  purity: string
  grossWeight: number
  netWeight: number
  diamondCarat: number
  diamondStoneCount?: number | null
  diamondQuality?: string | null
  certificateNumber?: string | null
  certificateIssuer?: string | null
  costPrice: number
  sellingPrice: number
  status: string
  tagId?: string
  tagNumber?: string
  createdAt: Date | string
}

export interface ReadyMadeDiamondJewelleryBatchResult {
  success: boolean
  message: string
  batchSummary: {
    productId?: string
    productSku?: string
    productName: string
    productType: string
    totalQuantity: number
    totalPurchaseValue: number
    supplierInvoiceNo?: string | null
    supplierName?: string | null
  }
  items: ReadyMadeDiamondJewelleryPieceResult[]
}


