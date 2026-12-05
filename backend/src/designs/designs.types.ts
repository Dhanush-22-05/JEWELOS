export interface DesignListFilters {
  companyId?: string | undefined
  branchId?: string | undefined
  query?: string | undefined
  category?: string | undefined
  metal?: string | undefined
  style?: string | undefined
  status?: string | undefined
  page?: number | undefined
  limit?: number | undefined
}

export interface CreateDesignDTO {
  designNumber?: string | undefined
  name: string
  description?: string | null | undefined
  category: string
  categoryId?: string | null | undefined
  metal: string
  purity: string
  style?: string | null | undefined
  status?: 'ACTIVE' | 'DEVELOPMENT' | 'ARCHIVED' | 'INACTIVE' | undefined
  expectedGrossWeight?: number | undefined
  expectedNetWeight?: number | undefined
  laborChargePerGram?: number | undefined
  makingChargeType?: 'PER_GRAM' | 'FIXED' | 'PERCENTAGE' | undefined
  mainImage?: string | null | undefined
  gallery?: string[] | undefined
  metadata?: Record<string, unknown> | null | undefined
  companyId?: string | undefined
  branchId?: string | null | undefined
}

export interface UpdateDesignDTO {
  designNumber?: string | undefined
  name?: string | undefined
  description?: string | null | undefined
  category?: string | undefined
  categoryId?: string | null | undefined
  metal?: string | undefined
  purity?: string | undefined
  style?: string | null | undefined
  status?: 'ACTIVE' | 'DEVELOPMENT' | 'ARCHIVED' | 'INACTIVE' | undefined
  expectedGrossWeight?: number | undefined
  expectedNetWeight?: number | undefined
  laborChargePerGram?: number | undefined
  makingChargeType?: 'PER_GRAM' | 'FIXED' | 'PERCENTAGE' | undefined
  mainImage?: string | null | undefined
  gallery?: string[] | undefined
  metadata?: Record<string, unknown> | null | undefined
  companyId?: string | undefined
  branchId?: string | null | undefined
}
