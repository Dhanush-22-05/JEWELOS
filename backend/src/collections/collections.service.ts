import { Prisma } from '@prisma/client'
import { collectionsRepository, CollectionsRepository } from './collections.repository'
import type { CreateCollectionDTO, UpdateCollectionDTO, CollectionListFilters } from './collections.types'
import { NotFoundError, BadRequestError } from '../common/errors/app-error'

export class CollectionsService {
  constructor(private readonly repo: CollectionsRepository = collectionsRepository) {}

  async listCollections(filters: CollectionListFilters, tenantScope: Prisma.SeasonalCollectionWhereInput) {
    return this.repo.findMany(filters, tenantScope)
  }

  async getCollectionById(id: string) {
    const col = await this.repo.findById(id)
    if (!col) {
      throw new NotFoundError(`Seasonal Collection with ID "${id}" was not found.`)
    }
    return col
  }

  async createCollection(dto: CreateCollectionDTO, companyId: string, branchId?: string) {
    let code = dto.code?.trim()
    if (!code) {
      code = await this.repo.generateNextCollectionCode(companyId, dto.season, dto.year)
    } else {
      const existing = await this.repo.findByCode(companyId, code)
      if (existing) {
        throw new BadRequestError(`Collection code "${code}" already exists in this company.`)
      }
    }

    return this.repo.create({
      ...dto,
      companyId,
      branchId: branchId || dto.branchId,
      code,
    })
  }

  async updateCollection(id: string, dto: UpdateCollectionDTO) {
    await this.getCollectionById(id)
    return this.repo.update(id, dto)
  }

  async deleteCollection(id: string) {
    await this.getCollectionById(id)
    return this.repo.delete(id)
  }

  async addDesigns(collectionId: string, designIds: string[], notes?: string | null) {
    await this.getCollectionById(collectionId)
    return this.repo.addDesigns(collectionId, designIds, notes)
  }

  async removeDesign(collectionId: string, designId: string) {
    await this.getCollectionById(collectionId)
    return this.repo.removeDesign(collectionId, designId)
  }
}

export const collectionsService = new CollectionsService()

