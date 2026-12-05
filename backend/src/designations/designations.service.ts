import { designationsRepository, DesignationsRepository } from './designations.repository'
import type { CreateDesignationDto, UpdateDesignationDto, DesignationRecord } from './designations.types'
import { NotFoundError, BadRequestError } from '../common/errors/app-error'

export class DesignationsService {
  constructor(private readonly repo: DesignationsRepository = designationsRepository) {}

  async list(
    companyId: string,
    filters?: { departmentId?: string | undefined; search?: string | undefined; status?: string | undefined } | string | undefined
  ): Promise<DesignationRecord[]> {
    const filterObj = typeof filters === 'string' ? { departmentId: filters } : (filters ?? {})
    const where: any = { companyId }
    if (filterObj.departmentId) {
      where.departmentId = filterObj.departmentId
    }
    if (filterObj.status) {
      where.status = filterObj.status
    }
    if (filterObj.search) {
      where.OR = [
        { name: { contains: filterObj.search, mode: 'insensitive' } },
        { description: { contains: filterObj.search, mode: 'insensitive' } },
      ]
    }
    return this.repo.findMany(where)
  }

  async getById(id: string, companyId?: string): Promise<DesignationRecord> {
    const record = await this.repo.findById(id, companyId)
    if (!record) {
      throw new NotFoundError(`Designation with ID '${id}' was not found.`)
    }
    return record
  }

  async create(dto: CreateDesignationDto): Promise<DesignationRecord> {
    return this.repo.create(dto)
  }

  async update(id: string, dto: UpdateDesignationDto, companyId?: string): Promise<DesignationRecord> {
    try {
      return await this.repo.update(id, dto, companyId)
    } catch (err) {
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        throw new NotFoundError(`Designation with ID '${id}' was not found.`)
      }
      throw err
    }
  }

  async delete(id: string, companyId?: string): Promise<void> {
    const existing = await this.repo.findById(id, companyId)
    if (!existing) {
      throw new NotFoundError(`Designation with ID '${id}' was not found.`)
    }
    if (existing._count?.employees && existing._count.employees > 0) {
      throw new BadRequestError(`Cannot delete designation '${existing.name}' because it has ${existing._count.employees} assigned employee(s). Please reassign them first or set status to INACTIVE.`)
    }
    await this.repo.delete(id, companyId)
  }
}

export const designationsService = new DesignationsService()

