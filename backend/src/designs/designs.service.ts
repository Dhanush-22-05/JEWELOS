import { Prisma } from '@prisma/client'
import { designsRepository, DesignsRepository } from './designs.repository'
import type { CreateDesignDTO, UpdateDesignDTO, DesignListFilters } from './designs.types'
import { NotFoundError, BadRequestError } from '../common/errors/app-error'

export class DesignsService {
  constructor(private readonly repo: DesignsRepository = designsRepository) {}

  async listDesigns(filters: DesignListFilters, tenantScope: Prisma.DesignWhereInput) {
    return this.repo.findMany(filters, tenantScope)
  }

  async getDesignById(id: string) {
    const design = await this.repo.findById(id)
    if (!design) {
      throw new NotFoundError(`Design with ID "${id}" was not found.`)
    }
    return design
  }

  async createDesign(dto: CreateDesignDTO, companyId: string, branchId?: string | null) {
    let designNumber = dto.designNumber?.trim()
    if (!designNumber) {
      designNumber = await this.repo.generateNextDesignNumber(companyId)
    } else {
      const existing = await this.repo.findByNumber(companyId, designNumber)
      if (existing) {
        throw new BadRequestError(`Design with code "${designNumber}" already exists in this company.`)
      }
    }

    return this.repo.create({
      ...dto,
      companyId,
      branchId: branchId ?? dto.branchId ?? undefined,
      designNumber,
    })
  }

  async updateDesign(id: string, dto: UpdateDesignDTO) {
    await this.getDesignById(id)
    return this.repo.update(id, dto)
  }

  async deleteDesign(id: string) {
    const existing = await this.getDesignById(id)
    if (
      existing._count.products > 0 ||
      existing._count.salesOrderItems > 0 ||
      existing._count.manufacturingOrders > 0 ||
      (existing._count as any).boms > 0 ||
      (existing._count as any).jobCards > 0 ||
      (existing._count as any).productionOutputs > 0 ||
      (existing._count as any).inventoryItems > 0
    ) {
      // Soft-archive if actively linked to orders/products to maintain financial and historical integrity
      return this.repo.update(id, { status: 'ARCHIVED' })
    }
    return this.repo.delete(id)
  }
}

export const designsService = new DesignsService()
