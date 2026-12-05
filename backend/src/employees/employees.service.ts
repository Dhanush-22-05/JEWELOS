import { employeesRepository, EmployeesRepository } from './employees.repository'
import type { CreateEmployeeDto, UpdateEmployeeDto, EmployeeRecord } from './employees.types'
import { NotFoundError } from '../common/errors/app-error'
import type { Prisma } from '@prisma/client'

export class EmployeesService {
  constructor(private readonly repo: EmployeesRepository = employeesRepository) {}

  async list(
    scope: Prisma.EmployeeWhereInput,
    options: {
      page?: number | undefined
      limit?: number | undefined
      search?: string | undefined
      departmentId?: string | undefined
      designationId?: string | undefined
      status?: string | undefined
    } = {}
  ) {
    const page = Math.max(1, options.page || 1)
    const limit = Math.min(100, Math.max(1, options.limit || 25))
    const skip = (page - 1) * limit

    const { records, total } = await this.repo.findMany(scope, {
      skip,
      take: limit,
      search: options.search,
      departmentId: options.departmentId,
      designationId: options.designationId,
      status: options.status,
    })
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

  async getById(id: string, scope: Prisma.EmployeeWhereInput = {}): Promise<EmployeeRecord> {
    const record = await this.repo.findById(id, scope)
    if (!record) {
      throw new NotFoundError(`Employee with ID '${id}' was not found.`)
    }
    return record
  }

  async create(dto: CreateEmployeeDto): Promise<EmployeeRecord> {
    return this.repo.create(dto)
  }

  async update(id: string, dto: UpdateEmployeeDto, scope: Prisma.EmployeeWhereInput = {}): Promise<EmployeeRecord> {
    try {
      return await this.repo.update(id, dto, scope)
    } catch (err) {
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        throw new NotFoundError(`Employee with ID '${id}' was not found.`)
      }
      throw err
    }
  }

  async toggleStatus(id: string, scope: Prisma.EmployeeWhereInput = {}, targetStatus?: string): Promise<EmployeeRecord> {
    const current = await this.getById(id, scope)
    const nextStatus = (targetStatus as any) || (current.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE')
    return this.update(id, { status: nextStatus }, scope)
  }
}

export const employeesService = new EmployeesService()
