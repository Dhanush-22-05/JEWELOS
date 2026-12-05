import type { Prisma } from '@prisma/client'

export interface CreateCategoryDto {
  name: string
  description?: string | undefined
  status?: string | undefined
  companyId?: string | undefined
  parentCategoryId?: string | undefined
}

export interface UpdateCategoryDto {
  name?: string | undefined
  description?: string | undefined
  status?: string | undefined
  parentCategoryId?: string | undefined
}

export interface CreateProductDto {
  sku?: string | undefined
  barcode?: string | undefined
  name: string
  description?: string | undefined
  productType?: string | undefined
  categoryId?: string | null | undefined
  collection?: string | null | undefined
  brand?: string | null | undefined
  metalType?: string | undefined
  purity?: string | undefined
  grossWeight?: number | undefined
  netWeight?: number | undefined
  fineWeight?: number | undefined
  stoneWeight?: number | undefined
  makingCharge?: number | undefined
  makingChargeType?: string | undefined
  labourCharge?: number | undefined
  wastagePercent?: number | undefined
  taxRate?: number | undefined
  hsnCode?: string | undefined
  costPrice?: number | undefined
  sellingPrice?: number | undefined
  status?: string | undefined
  unit?: string | undefined
  diamondClarity?: string | null | undefined
  diamondColor?: string | null | undefined
  diamondCut?: string | null | undefined
  diamondShape?: string | null | undefined
  diamondCarat?: number | null | undefined
  gemstoneType?: string | null | undefined
  certificateNumber?: string | null | undefined
  certificateIssuer?: string | null | undefined
  metadata?: Record<string, unknown> | null | undefined
  companyId?: string | undefined
  branchId?: string | undefined
}

export interface UpdateProductDto {
  sku?: string | undefined
  barcode?: string | null | undefined
  name?: string | undefined
  description?: string | null | undefined
  productType?: string | undefined
  categoryId?: string | null | undefined
  collection?: string | null | undefined
  brand?: string | null | undefined
  metalType?: string | undefined
  purity?: string | undefined
  grossWeight?: number | undefined
  netWeight?: number | undefined
  fineWeight?: number | undefined
  stoneWeight?: number | undefined
  makingCharge?: number | undefined
  makingChargeType?: string | undefined
  labourCharge?: number | undefined
  wastagePercent?: number | undefined
  taxRate?: number | undefined
  hsnCode?: string | null | undefined
  costPrice?: number | undefined
  sellingPrice?: number | undefined
  status?: string | undefined
  unit?: string | undefined
  diamondClarity?: string | null | undefined
  diamondColor?: string | null | undefined
  diamondCut?: string | null | undefined
  diamondShape?: string | null | undefined
  diamondCarat?: number | null | undefined
  gemstoneType?: string | null | undefined
  certificateNumber?: string | null | undefined
  certificateIssuer?: string | null | undefined
  metadata?: Record<string, unknown> | null | undefined
}

export interface ProductListOptions {
  page?: number | undefined
  limit?: number | undefined
  skip?: number | undefined
  take?: number | undefined
  search?: string | undefined
  categoryId?: string | undefined
  status?: string | undefined
  metalType?: string | undefined
  purity?: string | undefined
  productType?: string | undefined
  masterType?: ('PRODUCT' | 'MATERIAL') | undefined
  sortBy?: ('createdAt' | 'sku' | 'name' | 'sellingPrice' | 'grossWeight' | 'costPrice') | undefined
  sortOrder?: ('asc' | 'desc') | undefined
}

export interface AuditContext {
  userId?: string | undefined
  actor?: string | undefined
  clientIp?: string | null | undefined
}

export type ProductRecord = Prisma.ProductGetPayload<{
  include: {
    category: { select: { id: true; name: true } }
    company: { select: { id: true; name: true } }
    branch: { select: { id: true; name: true } }
    _count: { select: { inventoryItems: true } }
  }
}>

export type CategoryRecord = Prisma.ProductCategoryGetPayload<{
  include: {
    parentCategory: { select: { id: true; name: true } }
    subCategories: { select: { id: true; name: true } }
    _count: { select: { products: true } }
  }
}>

export const STANDARD_ARTICLE_TYPES: Record<string, string[]> = {
  GOLD: [
    'Gold Ring',
    'Gold Necklace',
    'Gold Chain',
    'Gold Earrings',
    'Gold Bracelet',
    'Gold Bangles',
    'Gold Pendant',
    'Gold Coin',
    'Other Gold Jewellery',
  ],
  SILVER: [
    'Silver Ring',
    'Silver Necklace',
    'Silver Chain',
    'Silver Earrings',
    'Silver Bracelet',
    'Silver Bangles',
    'Silver Pendant',
    'Silver Anklet',
    'Silver Utensils',
    'Silver Coins & Bars',
    'Other Silver Products',
  ],
  DIAMOND: [
    'Diamond Ring',
    'Diamond Necklace',
    'Diamond Earrings',
    'Diamond Bracelet',
    'Diamond Pendant',
    'Diamond Bangles',
    'Diamond Chain',
    'Other Diamond Jewellery',
  ],
  PLATINUM: [
    'Platinum Ring',
    'Platinum Necklace',
    'Platinum Chain',
    'Platinum Earrings',
    'Platinum Bracelet',
    'Other Platinum Jewellery',
  ],
}

export interface ProductUsageRecord {
  product: ProductRecord
  inventoryItemsCount: number
  inStockCount: number
  soldCount: number
  totalGrossWeightInStock: number
  totalNetWeightInStock: number
  isReferencedInTransactions: boolean
}
