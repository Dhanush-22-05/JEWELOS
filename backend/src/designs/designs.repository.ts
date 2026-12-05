import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'
import type { CreateDesignDTO, UpdateDesignDTO, DesignListFilters } from './designs.types'

export class DesignsRepository {
  async findMany(filters: DesignListFilters, tenantScope: Prisma.DesignWhereInput) {
    const page = filters.page && filters.page > 0 ? filters.page : 1
    const limit = filters.limit && filters.limit > 0 ? filters.limit : 20
    const skip = (page - 1) * limit

    const andClauses: Prisma.DesignWhereInput[] = []
    if (tenantScope && Object.keys(tenantScope).length > 0) {
      andClauses.push(tenantScope)
    }
    if (filters.category && filters.category !== 'All') {
      andClauses.push({ category: { equals: filters.category, mode: 'insensitive' } })
    }
    if (filters.metal && filters.metal !== 'All') {
      andClauses.push({ metal: { equals: filters.metal, mode: 'insensitive' } })
    }
    if (filters.style && filters.style !== 'All') {
      andClauses.push({ style: { equals: filters.style, mode: 'insensitive' } })
    }
    if (filters.status && filters.status !== 'All') {
      andClauses.push({ status: filters.status })
    }
    if (filters.query) {
      andClauses.push({
        OR: [
          { name: { contains: filters.query, mode: 'insensitive' } },
          { designNumber: { contains: filters.query, mode: 'insensitive' } },
          { category: { contains: filters.query, mode: 'insensitive' } },
          { metal: { contains: filters.query, mode: 'insensitive' } },
          { style: { contains: filters.query, mode: 'insensitive' } },
          { description: { contains: filters.query, mode: 'insensitive' } },
        ],
      })
    }

    const where: Prisma.DesignWhereInput = andClauses.length > 0 ? { AND: andClauses } : {}

    const [items, total] = await Promise.all([
      prisma.design.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          cadModels: {
            select: {
              id: true,
              cadNumber: true,
              name: true,
              version: true,
              status: true,
              previewUrl: true,
            },
            orderBy: { createdAt: 'desc' },
          },
          _count: {
            select: {
              cadModels: true,
              collectionDesigns: true,
              products: true,
              salesOrderItems: true,
              manufacturingOrders: true,
              boms: true,
              jobCards: true,
              productionOutputs: true,
              inventoryItems: true,
            },
          },
        },
      }),
      prisma.design.count({ where }),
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
    return prisma.design.findUnique({
      where: { id },
      include: {
        cadModels: {
          orderBy: { createdAt: 'desc' },
        },
        collectionDesigns: {
          include: {
            collection: true,
          },
          orderBy: { createdAt: 'desc' },
        },
        products: {
          select: {
            id: true,
            sku: true,
            name: true,
            status: true,
            sellingPrice: true,
          },
          take: 10,
        },
        boms: {
          select: {
            id: true,
            bomNumber: true,
            name: true,
            version: true,
            isActive: true,
          },
          take: 10,
        },
        _count: {
          select: {
            cadModels: true,
            collectionDesigns: true,
            products: true,
            salesOrderItems: true,
            manufacturingOrders: true,
            boms: true,
            jobCards: true,
            productionOutputs: true,
            inventoryItems: true,
          },
        },
      },
    })
  }

  async findByNumber(companyId: string, designNumber: string) {
    return prisma.design.findUnique({
      where: {
        companyId_designNumber: {
          companyId,
          designNumber,
        },
      },
    })
  }

  async create(data: CreateDesignDTO & { companyId: string; designNumber: string }) {
    return prisma.design.create({
      data: {
        designNumber: data.designNumber,
        name: data.name,
        description: data.description ?? null,
        category: data.category,
        categoryId: data.categoryId ?? null,
        metal: data.metal,
        purity: data.purity,
        style: data.style ?? null,
        status: data.status ?? 'ACTIVE',
        expectedGrossWeight: new Prisma.Decimal(data.expectedGrossWeight ?? 0),
        expectedNetWeight: new Prisma.Decimal(data.expectedNetWeight ?? 0),
        laborChargePerGram: new Prisma.Decimal(data.laborChargePerGram ?? 0),
        makingChargeType: data.makingChargeType ?? 'PER_GRAM',
        mainImage: data.mainImage ?? null,
        gallery: data.gallery ? (data.gallery as unknown as Prisma.InputJsonValue) : [],
        metadata: data.metadata ? (data.metadata as unknown as Prisma.InputJsonValue) : Prisma.JsonNull,
        companyId: data.companyId,
        branchId: data.branchId ?? null,
      },
    })
  }

  async update(id: string, data: UpdateDesignDTO) {
    const updateData: Prisma.DesignUpdateInput = {}

    if (data.name !== undefined) updateData.name = data.name
    if (data.description !== undefined) updateData.description = data.description
    if (data.category !== undefined) updateData.category = data.category
    if (data.categoryId !== undefined) {
      updateData.productCategory = data.categoryId ? { connect: { id: data.categoryId } } : { disconnect: true }
    }
    if (data.metal !== undefined) updateData.metal = data.metal
    if (data.purity !== undefined) updateData.purity = data.purity
    if (data.style !== undefined) updateData.style = data.style
    if (data.status !== undefined) updateData.status = data.status
    if (data.expectedGrossWeight !== undefined) updateData.expectedGrossWeight = new Prisma.Decimal(data.expectedGrossWeight)
    if (data.expectedNetWeight !== undefined) updateData.expectedNetWeight = new Prisma.Decimal(data.expectedNetWeight)
    if (data.laborChargePerGram !== undefined) updateData.laborChargePerGram = new Prisma.Decimal(data.laborChargePerGram)
    if (data.makingChargeType !== undefined) updateData.makingChargeType = data.makingChargeType
    if (data.mainImage !== undefined) updateData.mainImage = data.mainImage
    if (data.gallery !== undefined) updateData.gallery = data.gallery as unknown as Prisma.InputJsonValue
    if (data.metadata !== undefined) updateData.metadata = data.metadata as unknown as Prisma.InputJsonValue
    if (data.branchId !== undefined) {
      updateData.branch = data.branchId ? { connect: { id: data.branchId } } : { disconnect: true }
    }

    return prisma.design.update({
      where: { id },
      data: updateData,
      include: {
        cadModels: true,
        collectionDesigns: {
          include: { collection: true },
        },
      },
    })
  }

  async delete(id: string) {
    return prisma.design.delete({
      where: { id },
    })
  }

  async generateNextDesignNumber(companyId: string): Promise<string> {
    const year = new Date().getFullYear()
    const prefix = `DES-${year}-`
    const latest = await prisma.design.findFirst({
      where: {
        companyId,
        designNumber: { startsWith: prefix },
      },
      orderBy: { designNumber: 'desc' },
      select: { designNumber: true },
    })

    if (!latest) {
      return `${prefix}0001`
    }

    const match = latest.designNumber.match(/(\d+)$/)
    const seq = match ? parseInt(match[1] || '0', 10) + 1 : 1
    return `${prefix}${String(seq).padStart(4, '0')}`
  }
}

export const designsRepository = new DesignsRepository()
