import { materialsRepository, MaterialsRepository } from './materials.repository'
import type { CreatePurityDto, CreateDiamondDto, CreateGemstoneDto, CreateUomDto } from './materials.types'
import { NotFoundError } from '../common/errors/app-error'
import type { Prisma } from '@prisma/client'

export class MaterialsService {
  constructor(private readonly repo: MaterialsRepository = materialsRepository) {}

  // ─── Purities ──────────────────────────────────────────────────────────────
  async listPurities(metal?: string) {
    return this.repo.findPurities(metal)
  }

  async createPurity(dto: CreatePurityDto) {
    return this.repo.createPurity(dto)
  }

  // ─── Diamonds ──────────────────────────────────────────────────────────────
  async listDiamonds(scope: Prisma.DiamondMasterWhereInput, options: { page?: number | undefined; limit?: number | undefined; search?: string | undefined } = {}) {
    const page = Math.max(1, options.page || 1)
    const limit = Math.min(100, Math.max(1, options.limit || 25))
    const skip = (page - 1) * limit

    const { records, total } = await this.repo.findDiamonds(scope, { skip, take: limit, search: options.search })
    return {
      items: records,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    }
  }

  async getDiamondById(id: string, scope: Prisma.DiamondMasterWhereInput = {}) {
    const record = await this.repo.findDiamondById(id, scope)
    if (!record) {
      throw new NotFoundError(`Diamond with ID '${id}' was not found.`)
    }
    return record
  }

  async createDiamond(dto: CreateDiamondDto) {
    return this.repo.createDiamond(dto)
  }

  // ─── Gemstones ─────────────────────────────────────────────────────────────
  async listGemstones() {
    return this.repo.findGemstones()
  }

  async createGemstone(dto: CreateGemstoneDto) {
    return this.repo.createGemstone(dto)
  }

  // ─── UOM ───────────────────────────────────────────────────────────────────
  async listUoms() {
    return this.repo.findUoms()
  }

  async createUom(dto: CreateUomDto) {
    return this.repo.createUom(dto)
  }
}

export const materialsService = new MaterialsService()
