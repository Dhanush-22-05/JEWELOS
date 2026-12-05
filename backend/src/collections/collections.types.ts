export interface CollectionListFilters {
  companyId?: string | undefined
  branchId?: string | undefined
  query?: string | undefined
  season?: string | undefined
  year?: number | undefined
  status?: string | undefined
  page?: number | undefined
  limit?: number | undefined
}

export interface CreateCollectionDTO {
  code?: string | undefined
  name: string
  description?: string | null | undefined
  season?: 'FESTIVE' | 'WEDDING' | 'SPRING_SUMMER' | 'AUTUMN_WINTER' | 'ALL_SEASON' | undefined
  year?: number | undefined
  status?: 'ACTIVE' | 'UPCOMING' | 'INACTIVE' | 'ARCHIVED' | undefined
  imageUrl?: string | null | undefined
  bannerUrl?: string | null | undefined
  startDate?: Date | null | undefined
  endDate?: Date | null | undefined
  theme?: string | null | undefined
  companyId?: string | undefined
  branchId?: string | null | undefined
  designIds?: string[] | undefined
}

export interface UpdateCollectionDTO {
  code?: string | undefined
  name?: string | undefined
  description?: string | null | undefined
  season?: 'FESTIVE' | 'WEDDING' | 'SPRING_SUMMER' | 'AUTUMN_WINTER' | 'ALL_SEASON' | undefined
  year?: number | undefined
  status?: 'ACTIVE' | 'UPCOMING' | 'INACTIVE' | 'ARCHIVED' | undefined
  imageUrl?: string | null | undefined
  bannerUrl?: string | null | undefined
  startDate?: Date | null | undefined
  endDate?: Date | null | undefined
  theme?: string | null | undefined
  companyId?: string | undefined
  branchId?: string | null | undefined
}

export interface AddDesignsToCollectionDTO {
  designIds: string[]
  notes?: string | null | undefined
}
