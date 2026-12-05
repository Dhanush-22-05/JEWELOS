import { prisma } from '../lib/prisma'
import type { CompanyView, BranchView, CreateCompanyDto, UpdateCompanyDto, CreateBranchDto, UpdateBranchDto } from './companies.types'

export class CompaniesRepository {
  async findAllCompanies(whereClause: { id?: string; id_in?: string[] } = {}): Promise<CompanyView[]> {
    const where: { id?: string | { in: string[] } } = {}
    if (whereClause.id) {
      where.id = whereClause.id
    } else if (whereClause.id_in && whereClause.id_in.length > 0) {
      where.id = { in: whereClause.id_in }
    }

    return prisma.company.findMany({
      where,
      include: {
        branches: {
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findCompanyById(id: string): Promise<CompanyView | null> {
    return prisma.company.findUnique({
      where: { id },
      include: {
        branches: {
          orderBy: { createdAt: 'asc' },
        },
      },
    })
  }

  async createCompany(dto: CreateCompanyDto): Promise<CompanyView> {
    return prisma.$transaction(async tx => {
      const company = await tx.company.create({
        data: {
          name: dto.name,
          status: 'ACTIVE',
        },
      })

      if (dto.initialBranchName) {
        await tx.branch.create({
          data: {
            companyId: company.id,
            name: dto.initialBranchName,
            status: 'ACTIVE',
          },
        })
      }

      return tx.company.findUniqueOrThrow({
        where: { id: company.id },
        include: { branches: true },
      })
    })
  }

  async updateCompany(id: string, dto: UpdateCompanyDto): Promise<CompanyView> {
    return prisma.company.update({
      where: { id },
      data: dto,
      include: { branches: true },
    })
  }

  async findBranchesByCompany(companyId: string): Promise<BranchView[]> {
    return prisma.branch.findMany({
      where: { companyId },
      orderBy: { createdAt: 'asc' },
    })
  }

  async findBranchById(companyId: string, branchId: string): Promise<BranchView | null> {
    return prisma.branch.findFirst({
      where: { id: branchId, companyId },
    })
  }

  async createBranch(companyId: string, dto: CreateBranchDto): Promise<BranchView> {
    return prisma.branch.create({
      data: {
        companyId,
        name: dto.name,
        status: dto.status ?? 'ACTIVE',
      },
    })
  }

  async updateBranch(companyId: string, branchId: string, dto: UpdateBranchDto): Promise<BranchView> {
    return prisma.branch.update({
      where: {
        id_companyId: {
          id: branchId,
          companyId,
        },
      },
      data: dto,
    })
  }
}

export const companiesRepository = new CompaniesRepository()

