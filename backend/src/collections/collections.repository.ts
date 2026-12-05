import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'
import type { CreateCollectionDTO, UpdateCollectionDTO, CollectionListFilters } from './collections.types'

export class CollectionsRepository {
  async findMany(filters: CollectionListFilters, tenantScope: Prisma.SeasonalCollectionWhereInput) {
    const page = filters.page && filters.page > 0 ? filters.page : 1
    const limit = filters.limit && filters.limit > 0 ? filters.limit : 20
    const skip = (page - 1) * limit

    const where: Prisma.SeasonalCollectionWhereInput = {
      AND: [
        tenantScope,
        filters.season && filters.season !== 'All' ? { season: filters.season } : {},
        filters.year ? { year: filters.year } : {},
        filters.status && filters.status !== 'All' ? { status: filters.status } : {},
        filters.query
          ? {
              OR: [
                { name: { contains: filters.query, mode: 'insensitive' } },
                { code: { contains: filters.query, mode: 'insensitive' } },
                { description: { contains: filters.query, mode: 'insensitive' } },
                { theme: { contains: filters.query, mode: 'insensitive' } },
              ],
            }
          : {},
      ],
    }

    const [items, total] = await Promise.all([
      prisma.seasonalCollection.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ year: 'desc' }, { createdAt: 'desc' }],
        include: {
          _count: {
            select: {
              designs: true,
            },
          },
          designs: {
            take: 4,
            include: {
              design: {
                select: {
                  id: true,
                  designNumber: true,
                  name: true,
                  mainImage: true,
                  metal: true,
                },
              },
            },
          },
        },
      }),
      prisma.seasonalCollection.count({ where }),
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
    return prisma.seasonalCollection.findUnique({
      where: { id },
      include: {
        designs: {
          orderBy: { sequence: 'asc' },
          include: {
            design: {
              include: {
                _count: {
                  select: {
                    cadModels: true,
                  },
                },
              },
            },
          },
        },
        _count: {
          select: {
            designs: true,
          },
        },
      },
    })
  }

  async findByCode(companyId: string, code: string) {
    return prisma.seasonalCollection.findUnique({
      where: {
        companyId_code: {
          companyId,
          code,
        },
      },
    })
  }

  async create(data: CreateCollectionDTO & { companyId: string; code: string }) {
    return prisma.$transaction(async (tx) => {
      const collection = await tx.seasonalCollection.create({
        data: {
          code: data.code,
          name: data.name,
          description: data.description ?? null,
          season: data.season ?? 'ALL_SEASON',
          year: data.year ?? new Date().getFullYear(),
          status: data.status ?? 'ACTIVE',
          imageUrl: data.imageUrl ?? null,
          bannerUrl: data.bannerUrl ?? null,
          startDate: data.startDate ?? null,
          endDate: data.endDate ?? null,
          theme: data.theme ?? null,
          companyId: data.companyId,
          branchId: data.branchId ?? null,
        },
      })

      if (data.designIds && data.designIds.length > 0) {
        const uniqueDesignIds = Array.from(new Set(data.designIds))
        await tx.collectionDesign.createMany({
          data: uniqueDesignIds.map((designId, idx) => ({
            collectionId: collection.id,
            designId,
            sequence: idx + 1,
          })),
          skipDuplicates: true,
        })
      }

      return tx.seasonalCollection.findUnique({
        where: { id: collection.id },
        include: {
          designs: {
            include: {
              design: true,
            },
          },
          _count: {
            select: { designs: true },
          },
        },
      })
    })
  }

  async update(id: string, data: UpdateCollectionDTO) {
    const updateData: Prisma.SeasonalCollectionUpdateInput = {}

    if (data.name !== undefined) updateData.name = data.name
    if (data.description !== undefined) updateData.description = data.description
    if (data.season !== undefined) updateData.season = data.season
    if (data.year !== undefined) updateData.year = data.year
    if (data.status !== undefined) updateData.status = data.status
    if (data.imageUrl !== undefined) updateData.imageUrl = data.imageUrl
    if (data.bannerUrl !== undefined) updateData.bannerUrl = data.bannerUrl
    if (data.startDate !== undefined) updateData.startDate = data.startDate
    if (data.endDate !== undefined) updateData.endDate = data.endDate
    if (data.theme !== undefined) updateData.theme = data.theme
    if (data.branchId !== undefined) {
      updateData.branch = data.branchId ? { connect: { id: data.branchId } } : { disconnect: true }
    }

    return prisma.seasonalCollection.update({
      where: { id },
      data: updateData,
      include: {
        designs: {
          include: { design: true },
        },
        _count: {
          select: { designs: true },
        },
      },
    })
  }

  async delete(id: string) {
    return prisma.seasonalCollection.delete({
      where: { id },
    })
  }

  async addDesigns(collectionId: string, designIds: string[], notes?: string | null) {
    const existing = await prisma.collectionDesign.findMany({
      where: { collectionId },
      select: { designId: true },
    })
    const existingSet = new Set(existing.map((e) => e.designId))
    const toAdd = Array.from(new Set(designIds)).filter((id) => !existingSet.has(id))

    if (toAdd.length > 0) {
      const currentCount = existing.length
      await prisma.collectionDesign.createMany({
        data: toAdd.map((designId, idx) => ({
          collectionId,
          designId,
          sequence: currentCount + idx + 1,
          notes: notes ?? null,
        })),
        skipDuplicates: true,
      })
    }

    return this.findById(collectionId)
  }

  async removeDesign(collectionId: string, designId: string) {
    await prisma.collectionDesign.deleteMany({
      where: {
        collectionId,
        designId,
      },
    })
    return this.findById(collectionId)
  }

  async generateNextCollectionCode(companyId: string, season = 'COL', year = new Date().getFullYear()): Promise<string> {
    const prefix = `COL-${year}-${season.substring(0, 3).toUpperCase()}-`
    const latest = await prisma.seasonalCollection.findFirst({
      where: {
        companyId,
        code: { startsWith: prefix },
      },
      orderBy: { code: 'desc' },
      select: { code: true },
    })

    if (!latest) {
      return `${prefix}01`
    }

    const match = latest.code.match(/(\d+)$/)
    const seq = match ? parseInt(match[1] || '0', 10) + 1 : 1
    return `${prefix}${String(seq).padStart(2, '0')}`
  }
}

export const collectionsRepository = new CollectionsRepository()
