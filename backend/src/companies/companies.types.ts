export interface CompanyView {
  id: string
  name: string
  status: string
  createdAt: Date
  updatedAt: Date
  branches?: BranchView[]
}

export interface BranchView {
  id: string
  companyId: string
  name: string
  status: string
  createdAt: Date
  updatedAt: Date
}

export interface CreateCompanyDto {
  name: string
  initialBranchName?: string
}

export interface UpdateCompanyDto {
  name?: string
  status?: 'ACTIVE' | 'INACTIVE'
}

export interface CreateBranchDto {
  name: string
  status?: 'ACTIVE' | 'INACTIVE'
}

export interface UpdateBranchDto {
  name?: string
  status?: 'ACTIVE' | 'INACTIVE'
}

