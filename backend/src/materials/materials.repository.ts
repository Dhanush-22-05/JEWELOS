import { randomUUID } from 'node:crypto'
import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'
import type { CreatePurityDto, CreateDiamondDto, CreateGemstoneDto, CreateUomDto } from './materials.types'

export class MaterialsRepository {
  // ─── Metal Purities ────────────────────────────────────────────────────────
  async findPurities(metal?: string) {
    return prisma.metalPurityMaster.findMany({
      where: {
        ...(metal ? { metal: metal.toUpperCase() } : {}),
      },
      orderBy: [{ metal: 'asc' }, { fineness: 'desc' }],
    })
  }

  async createPurity(dto: CreatePurityDto) {
    return prisma.metalPurityMaster.create({
      data: {
        metal: dto.metal,
        code: dto.code.trim().toUpperCase(),
        name: dto.name.trim(),
        purityPercent: new Prisma.Decimal(dto.purityPercent),
        fineness: dto.fineness,
        karat: dto.karat !== undefined ? new Prisma.Decimal(dto.karat) : null,
        status: dto.status || 'ACTIVE',
        companyId: dto.companyId || null,
      },
    })
  }

  // ─── Diamonds ──────────────────────────────────────────────────────────────
  async findDiamonds(whereScope: Prisma.DiamondMasterWhereInput, options: { skip?: number | undefined; take?: number | undefined; search?: string | undefined } = {}) {
    const where: Prisma.DiamondMasterWhereInput = {
      ...whereScope,
      ...(options.search ? {
        OR: [
          { sku: { contains: options.search, mode: 'insensitive' } },
          { certificateNumber: { contains: options.search, mode: 'insensitive' } },
        ],
      } : {}),
    }

    const [total, records] = await Promise.all([
      prisma.diamondMaster.count({ where }),
      prisma.diamondMaster.findMany({
        where,
        include: {
          company: { select: { id: true, name: true } },
          branch: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        ...(options.skip !== undefined ? { skip: options.skip } : {}),
        ...(options.take !== undefined ? { take: options.take } : {}),
      }),
    ])

    return { records, total }
  }

  async findDiamondById(id: string, whereScope: Prisma.DiamondMasterWhereInput = {}) {
    return prisma.diamondMaster.findFirst({
      where: { id, ...whereScope },
      include: {
        company: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
      },
    })
  }

  async createDiamond(dto: CreateDiamondDto) {
    const sku = dto.sku?.trim() || `DIA-${randomUUID().slice(0, 8).toUpperCase()}`
    return prisma.diamondMaster.create({
      data: {
        sku,
        shape: dto.shape,
        cut: dto.cut,
        color: dto.color,
        clarity: dto.clarity,
        carat: new Prisma.Decimal(dto.carat),
        dimensions: dto.dimensions?.trim() || null,
        certificateNumber: dto.certificateNumber?.trim() || null,
        certificateIssuer: dto.certificateIssuer || 'IN_HOUSE',
        certificateDate: dto.certificateDate ? new Date(`${dto.certificateDate}T00:00:00.000Z`) : null,
        costPrice: dto.costPrice !== undefined ? new Prisma.Decimal(dto.costPrice) : new Prisma.Decimal(0),
        sellingPrice: dto.sellingPrice !== undefined ? new Prisma.Decimal(dto.sellingPrice) : new Prisma.Decimal(0),
        status: dto.status || 'IN_STOCK',
        companyId: dto.companyId || null,
        branchId: dto.branchId || null,
      },
      include: {
        company: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
      },
    })
  }

  // ─── Gemstones ─────────────────────────────────────────────────────────────
  async findGemstones() {
    return prisma.gemstoneMaster.findMany({
      orderBy: { name: 'asc' },
    })
  }

  async createGemstone(dto: CreateGemstoneDto) {
    return prisma.gemstoneMaster.create({
      data: {
        code: dto.code.trim().toUpperCase(),
        name: dto.name.trim(),
        variety: dto.variety?.trim() || null,
        color: dto.color?.trim() || null,
        origin: dto.origin?.trim() || null,
        treatment: dto.treatment?.trim() || null,
        qualityGrade: dto.qualityGrade?.trim() || null,
        unit: dto.unit || 'CARAT',
        ratePerUnit: dto.ratePerUnit !== undefined ? new Prisma.Decimal(dto.ratePerUnit) : new Prisma.Decimal(0),
        status: dto.status || 'ACTIVE',
        companyId: dto.companyId || null,
      },
    })
  }

  // ─── Units of Measurement (UOM) ───────────────────────────────────────────
  async findUoms() {
    return prisma.unitOfMeasurement.findMany({
      orderBy: { name: 'asc' },
    })
  }

  async createUom(dto: CreateUomDto) {
    return prisma.unitOfMeasurement.create({
      data: {
        code: dto.code.trim().toUpperCase(),
        name: dto.name.trim(),
        symbol: dto.symbol.trim(),
        baseUnitCode: dto.baseUnitCode?.trim().toUpperCase() || null,
        conversionFactor: dto.conversionFactor !== undefined ? new Prisma.Decimal(dto.conversionFactor) : new Prisma.Decimal(1),
        status: dto.status || 'ACTIVE',
      },
    })
  }
}

export const materialsRepository = new MaterialsRepository()
