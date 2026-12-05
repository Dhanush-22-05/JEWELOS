import { suppliersRepository, SuppliersRepository } from './suppliers.repository'
import type { SupplierDto, SupplierRecord } from './suppliers.types'
import { NotFoundError } from '../common/errors/app-error'
import type { Prisma } from '@prisma/client'

export class SuppliersService {
  constructor(private readonly repo: SuppliersRepository = suppliersRepository) {}

  async list(scope: Prisma.SupplierWhereInput, options: { page?: number | undefined; limit?: number | undefined; search?: string | undefined } = {}) {
    const page = Math.max(1, options.page || 1)
    const limit = Math.min(100, Math.max(1, options.limit || 25))
    const skip = (page - 1) * limit

    const { records, total } = await this.repo.findMany(scope, { skip, take: limit, search: options.search })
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

  async getById(id: string, scope: Prisma.SupplierWhereInput = {}): Promise<SupplierRecord> {
    const record = await this.repo.findById(id, scope)
    if (!record) {
      throw new NotFoundError(`Supplier with ID '${id}' was not found.`)
    }
    return record
  }

  async create(dto: SupplierDto): Promise<SupplierRecord> {
    return this.repo.create(dto)
  }

  async update(id: string, dto: Partial<SupplierDto>, scope: Prisma.SupplierWhereInput = {}): Promise<SupplierRecord> {
    try {
      return await this.repo.update(id, dto, scope)
    } catch (err) {
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        throw new NotFoundError(`Supplier with ID '${id}' was not found.`)
      }
      throw err
    }
  }

  async toggleStatus(id: string, scope: Prisma.SupplierWhereInput = {}): Promise<SupplierRecord> {
    const current = await this.getById(id, scope)
    const nextStatus = current.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
    return this.update(id, { status: nextStatus }, scope)
  }

  // ─── Supplier Ledger ────────────────────────────────────────────────────────
  async getSupplierLedger(
    scope: Prisma.SupplierLedgerWhereInput,
    options: {
      supplierId?: string | undefined
      search?: string | undefined
      page?: number | undefined
      limit?: number | undefined
    } = {}
  ) {
    const page = Math.max(1, options.page || 1)
    const limit = Math.min(100, Math.max(1, options.limit || 50))
    const skip = (page - 1) * limit

    const { records, total } = await this.repo.findLedger(scope, {
      supplierId: options.supplierId,
      search: options.search,
      skip,
      take: limit,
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

  async getLedgerSummary(scope: Prisma.SupplierLedgerWhereInput = {}) {
    return this.repo.getLedgerSummary(scope)
  }

  // ─── Vendor Rate Contracts ──────────────────────────────────────────────────
  async listContracts(
    scope: Prisma.VendorRateContractWhereInput,
    options: {
      supplierId?: string | undefined
      status?: string | undefined
      metalType?: string | undefined
      search?: string | undefined
      page?: number | undefined
      limit?: number | undefined
    } = {}
  ) {
    const page = Math.max(1, options.page || 1)
    const limit = Math.min(100, Math.max(1, options.limit || 25))
    const skip = (page - 1) * limit

    const { records, total } = await this.repo.findContracts(scope, {
      supplierId: options.supplierId,
      status: options.status,
      metalType: options.metalType,
      search: options.search,
      skip,
      take: limit,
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

  async getContractById(id: string, scope: Prisma.VendorRateContractWhereInput = {}) {
    const record = await this.repo.findContractById(id, scope)
    if (!record) {
      throw new NotFoundError(`Vendor Rate Contract with ID '${id}' was not found.`)
    }
    return record
  }

  async createContract(dto: any) {
    return this.repo.createContract(dto)
  }

  async updateContract(id: string, dto: any, scope: Prisma.VendorRateContractWhereInput = {}) {
    try {
      return await this.repo.updateContract(id, dto, scope)
    } catch (err) {
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        throw new NotFoundError(`Vendor Rate Contract with ID '${id}' was not found.`)
      }
      throw err
    }
  }

  async toggleContractStatus(id: string, scope: Prisma.VendorRateContractWhereInput = {}) {
    const current = await this.getContractById(id, scope)
    const nextStatus = current.status === 'ACTIVE' ? 'EXPIRED' : 'ACTIVE'
    return this.updateContract(id, { status: nextStatus }, scope)
  }
}

export const suppliersService = new SuppliersService()
