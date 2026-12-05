import { prisma } from '../lib/prisma'
import type { CreateDepartmentDto, UpdateDepartmentDto, DepartmentRecord } from './departments.types'
import type { Prisma } from '@prisma/client'

export class DepartmentsRepository {
  async findMany(where: Prisma.DepartmentWhereInput): Promise<DepartmentRecord[]> {
    return prisma.department.findMany({
      where,
      include: {
        company: { select: { id: true, name: true } },
        designations: { select: { id: true, name: true } },
        _count: { select: { employees: true } },
      },
      orderBy: { name: 'asc' },
    })
  }

  async findById(id: string, companyId?: string): Promise<DepartmentRecord | null> {
    return prisma.department.findFirst({
      where: {
        id,
        ...(companyId ? { companyId } : {}),
      },
      include: {
        company: { select: { id: true, name: true } },
        designations: { select: { id: true, name: true } },
        _count: { select: { employees: true } },
      },
    })
  }

  async create(dto: CreateDepartmentDto): Promise<DepartmentRecord> {
    return prisma.department.create({
      data: {
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        status: dto.status || 'ACTIVE',
        companyId: dto.companyId,
      },
      include: {
        company: { select: { id: true, name: true } },
        designations: { select: { id: true, name: true } },
        _count: { select: { employees: true } },
      },
    })
  }

  async update(id: string, dto: UpdateDepartmentDto, companyId?: string): Promise<DepartmentRecord> {
    const existing = await this.findById(id, companyId)
    if (!existing) {
      throw new Error('NOT_FOUND')
    }

    return prisma.department.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
      include: {
        company: { select: { id: true, name: true } },
        designations: { select: { id: true, name: true } },
        _count: { select: { employees: true } },
      },
    })
  }

  async delete(id: string, companyId?: string): Promise<void> {
    await prisma.department.deleteMany({
      where: {
        id,
        ...(companyId ? { companyId } : {}),
      },
    })
  }
}

export const departmentsRepository = new DepartmentsRepository()

