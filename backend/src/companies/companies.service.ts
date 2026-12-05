import { companiesRepository, CompaniesRepository } from './companies.repository'
import type { CompanyView, BranchView, CreateCompanyDto, UpdateCompanyDto, CreateBranchDto, UpdateBranchDto } from './companies.types'
import { NotFoundError } from '../common/errors/app-error'

export class CompaniesService {
  constructor(private readonly repo: CompaniesRepository = companiesRepository) {}

  async listCompanies(authorizedCompanyIds?: string[]): Promise<CompanyView[]> {
    if (authorizedCompanyIds && authorizedCompanyIds.length === 0) {
      return []
    }
    return this.repo.findAllCompanies(authorizedCompanyIds ? { id_in: authorizedCompanyIds } : {})
  }

  async getCompany(id: string): Promise<CompanyView> {
    const company = await this.repo.findCompanyById(id)
    if (!company) {
      throw new NotFoundError(`Company with ID '${id}' was not found.`)
    }
    return company
  }

  async createCompany(dto: CreateCompanyDto): Promise<CompanyView> {
    return this.repo.createCompany(dto)
  }

  async updateCompany(id: string, dto: UpdateCompanyDto): Promise<CompanyView> {
    await this.getCompany(id)
    return this.repo.updateCompany(id, dto)
  }

  async listBranches(companyId: string): Promise<BranchView[]> {
    await this.getCompany(companyId)
    return this.repo.findBranchesByCompany(companyId)
  }

  async getBranch(companyId: string, branchId: string): Promise<BranchView> {
    const branch = await this.repo.findBranchById(companyId, branchId)
    if (!branch) {
      throw new NotFoundError(`Branch '${branchId}' in company '${companyId}' was not found.`)
    }
    return branch
  }

  async createBranch(companyId: string, dto: CreateBranchDto): Promise<BranchView> {
    await this.getCompany(companyId)
    return this.repo.createBranch(companyId, dto)
  }

  async updateBranch(companyId: string, branchId: string, dto: UpdateBranchDto): Promise<BranchView> {
    await this.getBranch(companyId, branchId)
    return this.repo.updateBranch(companyId, branchId, dto)
  }
}

export const companiesService = new CompaniesService()

