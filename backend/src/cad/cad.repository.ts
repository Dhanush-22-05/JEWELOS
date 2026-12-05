import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'
import type { CreateCadModelDTO, UpdateCadModelDTO, CadModelListFilters } from './cad.types'

export class CadRepository {
  async findMany(filters: CadModelListFilters, tenantScope: Prisma.CadModelWhereInput) {
    const page = filters.page && filters.page > 0 ? filters.page : 1
    const limit = filters.limit && filters.limit > 0 ? filters.limit : 20
    const skip = (page - 1) * limit

    const andClauses: Prisma.CadModelWhereInput[] = []
    if (tenantScope && Object.keys(tenantScope).length > 0) {
      andClauses.push(tenantScope)
    }
    if (filters.designId) {
      andClauses.push({ designId: filters.designId })
    }
    if (filters.fileFormat && filters.fileFormat !== 'All') {
      andClauses.push({ fileFormat: { equals: filters.fileFormat, mode: 'insensitive' } })
    }
    if (filters.status && filters.status !== 'All') {
      andClauses.push({ status: filters.status })
    }
    if (filters.software && filters.software !== 'All') {
      andClauses.push({ software: { equals: filters.software, mode: 'insensitive' } })
    }
    if (filters.query) {
      andClauses.push({
        OR: [
          { name: { contains: filters.query, mode: 'insensitive' } },
          { cadNumber: { contains: filters.query, mode: 'insensitive' } },
          { fileName: { contains: filters.query, mode: 'insensitive' } },
          { description: { contains: filters.query, mode: 'insensitive' } },
          { software: { contains: filters.query, mode: 'insensitive' } },
          { design: { name: { contains: filters.query, mode: 'insensitive' } } },
          { design: { designNumber: { contains: filters.query, mode: 'insensitive' } } },
        ],
      })
    }

    const where: Prisma.CadModelWhereInput = andClauses.length > 0 ? { AND: andClauses } : {}

    const [items, total] = await Promise.all([
      prisma.cadModel.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          design: {
            select: {
              id: true,
              designNumber: true,
              name: true,
              category: true,
              metal: true,
              purity: true,
              mainImage: true,
            },
          },
        },
      }),
      prisma.cadModel.count({ where }),
    ])

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    }
  }

  async findById(id: string) {
    return prisma.cadModel.findUnique({
      where: { id },
      include: {
        design: true,
      },
    })
  }

  async findByNumber(companyId: string, cadNumber: string) {
    return prisma.cadModel.findUnique({
      where: {
        companyId_cadNumber: {
          companyId,
          cadNumber,
        },
      },
    })
  }

  async create(data: CreateCadModelDTO & { companyId: string; cadNumber: string }) {
    return prisma.cadModel.create({
      data: {
        cadNumber: data.cadNumber,
        name: data.name,
        version: data.version ?? 'v1.0',
        designId: data.designId ?? null,
        fileName: data.fileName,
        filePath: data.filePath,
        fileSize: data.fileSize,
        fileFormat: data.fileFormat,
        previewUrl: data.previewUrl ?? null,
        software: data.software ?? null,
        description: data.description ?? null,
        status: data.status ?? 'PENDING',
        approvalNotes: data.approvalNotes ?? null,
        approvedBy: data.approvedBy ?? null,
        approvedAt: data.approvedAt ?? null,
        metalWeightEstimate: data.metalWeightEstimate !== undefined && data.metalWeightEstimate !== null ? new Prisma.Decimal(data.metalWeightEstimate) : null,
        diamondWeightEstimate: data.diamondWeightEstimate !== undefined && data.diamondWeightEstimate !== null ? new Prisma.Decimal(data.diamondWeightEstimate) : null,
        gemstoneWeightEstimate: data.gemstoneWeightEstimate !== undefined && data.gemstoneWeightEstimate !== null ? new Prisma.Decimal(data.gemstoneWeightEstimate) : null,
        metadata: data.metadata ? (data.metadata as unknown as Prisma.InputJsonValue) : Prisma.JsonNull,
        companyId: data.companyId,
        branchId: data.branchId ?? null,
        createdById: data.createdById ?? null,
      },
      include: {
        design: {
          select: {
            id: true,
            designNumber: true,
            name: true,
            category: true,
            metal: true,
            mainImage: true,
          },
        },
      },
    })
  }

  async update(id: string, data: UpdateCadModelDTO) {
    const updateData: Prisma.CadModelUpdateInput = {}

    if (data.name !== undefined) updateData.name = data.name
    if (data.version !== undefined) updateData.version = data.version
    if (data.designId !== undefined) {
      updateData.design = data.designId ? { connect: { id: data.designId } } : { disconnect: true }
    }
    if (data.software !== undefined) updateData.software = data.software
    if (data.description !== undefined) updateData.description = data.description
    if (data.previewUrl !== undefined) updateData.previewUrl = data.previewUrl
    if (data.metalWeightEstimate !== undefined) {
      updateData.metalWeightEstimate = data.metalWeightEstimate !== null ? new Prisma.Decimal(data.metalWeightEstimate) : null
    }
    if (data.diamondWeightEstimate !== undefined) {
      updateData.diamondWeightEstimate = data.diamondWeightEstimate !== null ? new Prisma.Decimal(data.diamondWeightEstimate) : null
    }
    if (data.gemstoneWeightEstimate !== undefined) {
      updateData.gemstoneWeightEstimate = data.gemstoneWeightEstimate !== null ? new Prisma.Decimal(data.gemstoneWeightEstimate) : null
    }
    if (data.metadata !== undefined) updateData.metadata = data.metadata as unknown as Prisma.InputJsonValue

    return prisma.cadModel.update({
      where: { id },
      data: updateData,
      include: {
        design: true,
      },
    })
  }

  async updateStatus(id: string, status: string, approvalNotes?: string | null, approvedBy?: string | null, approvedAt?: Date | null) {
    return prisma.cadModel.update({
      where: { id },
      data: {
        status,
        approvalNotes: approvalNotes ?? null,
        approvedBy: approvedBy ?? null,
        approvedAt: approvedAt ?? null,
      },
      include: {
        design: true,
      },
    })
  }

  async delete(id: string) {
    return prisma.cadModel.delete({
      where: { id },
    })
  }

  async generateNextCadNumber(companyId: string): Promise<string> {
    const year = new Date().getFullYear()
    const prefix = `CAD-${year}-`
    const latest = await prisma.cadModel.findFirst({
      where: {
        companyId,
        cadNumber: { startsWith: prefix },
      },
      orderBy: { cadNumber: 'desc' },
      select: { cadNumber: true },
    })

    if (!latest) {
      return `${prefix}0001`
    }

    const match = latest.cadNumber.match(/(\d+)$/)
    const seq = match ? parseInt(match[1] || '0', 10) + 1 : 1
    return `${prefix}${String(seq).padStart(4, '0')}`
  }
}

export const cadRepository = new CadRepository()
