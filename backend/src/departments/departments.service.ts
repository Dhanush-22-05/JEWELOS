import { departmentsRepository, DepartmentsRepository } from './departments.repository'
import type { CreateDepartmentDto, UpdateDepartmentDto, DepartmentRecord } from './departments.types'
import { NotFoundError, BadRequestError } from '../common/errors/app-error'

export class DepartmentsService {
  constructor(private readonly repo: DepartmentsRepository = departmentsRepository) {}

  async list(companyId: string, filters?: { search?: string | undefined; status?: string | undefined } | undefined): Promise<DepartmentRecord[]> {
    const where: any = { companyId }
    if (filters?.status) {
      where.status = filters.status
    }
    if (filters?.search) {
      where.OR = [
        { name: { contains: filters.search, mode: 'insensitive' } },
        { description: { contains: filters.search, mode: 'insensitive' } },
      ]
    }
    return this.repo.findMany(where)
  }

  async getById(id: string, companyId?: string): Promise<DepartmentRecord> {
    const record = await this.repo.findById(id, companyId)
    if (!record) {
      throw new NotFoundError(`Department with ID '${id}' was not found.`)
    }
    return record
  }

  async create(dto: CreateDepartmentDto): Promise<DepartmentRecord> {
    return this.repo.create(dto)
  }

  async update(id: string, dto: UpdateDepartmentDto, companyId?: string): Promise<DepartmentRecord> {
    try {
      return await this.repo.update(id, dto, companyId)
    } catch (err) {
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        throw new NotFoundError(`Department with ID '${id}' was not found.`)
      }
      throw err
    }
  }

  async delete(id: string, companyId?: string): Promise<void> {
    const existing = await this.repo.findById(id, companyId)
    if (!existing) {
      throw new NotFoundError(`Department with ID '${id}' was not found.`)
    }
    if (existing._count?.employees && existing._count.employees > 0) {
      throw new BadRequestError(`Cannot delete department '${existing.name}' because it has ${existing._count.employees} assigned employee(s). Please reassign them first or set status to INACTIVE.`)
    }
    if (existing.designations && existing.designations.length > 0) {
      throw new BadRequestError(`Cannot delete department '${existing.name}' because it has ${existing.designations.length} linked designation(s). Please reassign or remove them first.`)
    }
    await this.repo.delete(id, companyId)
  }
}

export const departmentsService = new DepartmentsService()

