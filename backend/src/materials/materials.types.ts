export interface CreatePurityDto {
  metal: 'GOLD' | 'SILVER' | 'PLATINUM'
  code: string
  name: string
  purityPercent: number
  fineness: number
  karat?: number
  status?: string
  companyId?: string
}

export interface CreateDiamondDto {
  sku?: string
  shape: string
  cut: string
  color: string
  clarity: string
  carat: number
  dimensions?: string
  certificateNumber?: string
  certificateIssuer?: string
  certificateDate?: string
  costPrice?: number
  sellingPrice?: number
  status?: string
  companyId?: string
  branchId?: string
}

export interface CreateGemstoneDto {
  code: string
  name: string
  variety?: string
  color?: string
  origin?: string
  treatment?: string
  qualityGrade?: string
  unit?: string
  ratePerUnit?: number
  status?: string
  companyId?: string
}

export interface CreateUomDto {
  code: string
  name: string
  symbol: string
  baseUnitCode?: string
  conversionFactor?: number
  status?: string
}

