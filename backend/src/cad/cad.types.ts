export interface CadModelListFilters {
  companyId?: string | undefined
  branchId?: string | undefined
  designId?: string | undefined
  query?: string | undefined
  fileFormat?: string | undefined
  status?: string | undefined
  software?: string | undefined
  page?: number | undefined
  limit?: number | undefined
}

export interface CreateCadModelDTO {
  cadNumber?: string | undefined
  name: string
  version?: string | undefined
  designId?: string | null | undefined
  fileName: string
  filePath: string
  fileSize: number
  fileFormat: string
  previewUrl?: string | null | undefined
  software?: string | null | undefined
  description?: string | null | undefined
  status?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'REVISED' | undefined
  approvalNotes?: string | null | undefined
  approvedBy?: string | null | undefined
  approvedAt?: Date | null | undefined
  metalWeightEstimate?: number | null | undefined
  diamondWeightEstimate?: number | null | undefined
  gemstoneWeightEstimate?: number | null | undefined
  metadata?: Record<string, unknown> | null | undefined
  companyId?: string | undefined
  branchId?: string | null | undefined
  createdById?: string | null | undefined
}

export interface UpdateCadModelDTO {
  name?: string | undefined
  version?: string | undefined
  designId?: string | null | undefined
  software?: string | null | undefined
  description?: string | null | undefined
  metalWeightEstimate?: number | null | undefined
  diamondWeightEstimate?: number | null | undefined
  gemstoneWeightEstimate?: number | null | undefined
  previewUrl?: string | null | undefined
  metadata?: Record<string, unknown> | null | undefined
}

export interface UpdateCadStatusDTO {
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'REVISED'
  approvalNotes?: string | null | undefined
}
