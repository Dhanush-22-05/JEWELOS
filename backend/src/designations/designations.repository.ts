import { prisma } from '../lib/prisma'
import type { CreateDesignationDto, UpdateDesignationDto, DesignationRecord } from './designations.types'
import type { Prisma } from '@prisma/client'

export class DesignationsRepository {
  async findMany(where: Prisma.DesignationWhereInput): Promise<DesignationRecord[]> {
    return prisma.designation.findMany({
      where,
      include: {
        company: { select: { id: true, name: true } },
        department: { select: { id: true, name: true } },
        _count: { select: { employees: true } },
      },
      orderBy: { name: 'asc' },
    })
  }

  async findById(id: string, companyId?: string): Promise<DesignationRecord | null> {
    return prisma.designation.findFirst({
      where: {
        id,
        ...(companyId ? { companyId } : {}),
      },
      include: {
        company: { select: { id: true, name: true } },
        department: { select: { id: true, name: true } },
        _count: { select: { employees: true } },
      },
    })
  }

  async create(dto: CreateDesignationDto): Promise<DesignationRecord> {
    return prisma.designation.create({
      data: {
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        status: dto.status || 'ACTIVE',
        companyId: dto.companyId,
        departmentId: dto.departmentId || null,
      },
      include: {
        company: { select: { id: true, name: true } },
        department: { select: { id: true, name: true } },
        _count: { select: { employees: true } },
      },
    })
  }

  async update(id: string, dto: UpdateDesignationDto, companyId?: string): Promise<DesignationRecord> {
    const existing = await this.findById(id, companyId)
    if (!existing) {
      throw new Error('NOT_FOUND')
    }

    return prisma.designation.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.departmentId !== undefined ? { departmentId: dto.departmentId || null } : {}),
      },
      include: {
        company: { select: { id: true, name: true } },
        department: { select: { id: true, name: true } },
        _count: { select: { employees: true } },
      },
    })
  }

  async delete(id: string, companyId?: string): Promise<void> {
    await prisma.designation.deleteMany({
      where: {
        id,
        ...(companyId ? { companyId } : {}),
      },
    })
  }
}

export const designationsRepository = new DesignationsRepository()

