import { prisma } from '../lib/prisma'
import type { Prisma } from '@prisma/client'

export interface HallmarkFilterParams {
  companyId: string
  branchId?: string | null | undefined
  status?: string | undefined
  search?: string | undefined
  startDate?: string | undefined
  endDate?: string | undefined
  limit?: number | undefined
  offset?: number | undefined
}

export interface AssayFilterParams {
  companyId: string
  branchId?: string | null | undefined
  result?: string | undefined
  itemType?: string | undefined
  search?: string | undefined
  startDate?: string | undefined
  endDate?: string | undefined
  limit?: number | undefined
  offset?: number | undefined
}

export interface ScaleFilterParams {
  companyId: string
  branchId?: string | null | undefined
  status?: string | undefined
  search?: string | undefined
}

export interface CalibrationFilterParams {
  companyId: string
  branchId?: string | null | undefined
  scaleId?: string | undefined
  result?: string | undefined
}

export class QcRepository {
  // ─── 1. Hallmarking & HUID Logs ──────────────────────────────────────────────

  async listHallmarkLogs(params: HallmarkFilterParams) {
    const where: Prisma.QualityHallmarkLogWhereInput = {
      companyId: params.companyId,
      ...(params.branchId ? { branchId: params.branchId } : {}),
      ...(params.status ? { status: params.status } : {}),
      ...(params.startDate || params.endDate
        ? {
            submissionDate: {
              ...(params.startDate ? { gte: new Date(params.startDate) } : {}),
              ...(params.endDate ? { lte: new Date(params.endDate) } : {}),
            },
          }
        : {}),
    }

    if (params.search && params.search.trim()) {
      const q = params.search.trim()
      where.OR = [
        { huid: { contains: q, mode: 'insensitive' } },
        { tagNumber: { contains: q, mode: 'insensitive' } },
        { itemName: { contains: q, mode: 'insensitive' } },
        { ahcCenter: { contains: q, mode: 'insensitive' } },
        { certificateNumber: { contains: q, mode: 'insensitive' } },
        { customerRef: { contains: q, mode: 'insensitive' } },
        { supplierRef: { contains: q, mode: 'insensitive' } },
      ]
    }

    const [items, total] = await Promise.all([
      prisma.qualityHallmarkLog.findMany({
        where,
        orderBy: { submissionDate: 'desc' },
        take: params.limit || 100,
        skip: params.offset || 0,
        include: {
          tag: {
            select: {
              id: true,
              tagNumber: true,
              huid: true,
              hallmarkStatus: true,
              category: true,
              metal: true,
              purity: true,
              grossWeight: true,
              netWeight: true,
            },
          },
          inventoryItem: {
            select: {
              id: true,
              sku: true,
              name: true,
              category: true,
              barcode: true,
              metalType: true,
              purity: true,
            },
          },
        },
      }),
      prisma.qualityHallmarkLog.count({ where }),
    ])

    return { items, total }
  }

  async getHallmarkById(id: string) {
    return prisma.qualityHallmarkLog.findUnique({
      where: { id },
      include: {
        tag: true,
        inventoryItem: true,
      },
    })
  }

  async getHallmarkByHuid(companyId: string, huid: string) {
    return prisma.qualityHallmarkLog.findFirst({
      where: {
        companyId,
        huid: { equals: huid.trim(), mode: 'insensitive' },
      },
    })
  }

  async createHallmarkLog(data: Prisma.QualityHallmarkLogCreateInput) {
    return prisma.qualityHallmarkLog.create({
      data,
    })
  }

  async updateHallmarkLog(id: string, data: Prisma.QualityHallmarkLogUpdateInput) {
    return prisma.qualityHallmarkLog.update({
      where: { id },
      data,
    })
  }

  async deleteHallmarkLog(id: string) {
    return prisma.qualityHallmarkLog.delete({
      where: { id },
    })
  }

  // ─── 2. Purity Assay Testing ──────────────────────────────────────────────────

  async listPurityAssays(params: AssayFilterParams) {
    const where: Prisma.QualityPurityAssayWhereInput = {
      companyId: params.companyId,
      ...(params.branchId ? { branchId: params.branchId } : {}),
      ...(params.result ? { result: params.result } : {}),
      ...(params.itemType ? { itemType: params.itemType } : {}),
      ...(params.startDate || params.endDate
        ? {
            testDate: {
              ...(params.startDate ? { gte: new Date(params.startDate) } : {}),
              ...(params.endDate ? { lte: new Date(params.endDate) } : {}),
            },
          }
        : {}),
    }

    if (params.search && params.search.trim()) {
      const q = params.search.trim()
      where.OR = [
        { assayNumber: { contains: q, mode: 'insensitive' } },
        { itemRef: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
        { assayerName: { contains: q, mode: 'insensitive' } },
        { certificateNumber: { contains: q, mode: 'insensitive' } },
      ]
    }

    const [items, total] = await Promise.all([
      prisma.qualityPurityAssay.findMany({
        where,
        orderBy: { testDate: 'desc' },
        take: params.limit || 100,
        skip: params.offset || 0,
      }),
      prisma.qualityPurityAssay.count({ where }),
    ])

    return { items, total }
  }

  async getPurityAssayById(id: string) {
    return prisma.qualityPurityAssay.findUnique({
      where: { id },
    })
  }

  async getNextAssaySequence(companyId: string): Promise<string> {
    const year = new Date().getFullYear()
    const prefix = `ASY-${year}-`
    const count = await prisma.qualityPurityAssay.count({
      where: {
        companyId,
        assayNumber: { startsWith: prefix },
      },
    })
    return `${prefix}${String(count + 1).padStart(4, '0')}`
  }

  async createPurityAssay(data: Prisma.QualityPurityAssayCreateInput) {
    return prisma.qualityPurityAssay.create({
      data,
    })
  }

  async updatePurityAssay(id: string, data: Prisma.QualityPurityAssayUpdateInput) {
    return prisma.qualityPurityAssay.update({
      where: { id },
      data,
    })
  }

  async deletePurityAssay(id: string) {
    return prisma.qualityPurityAssay.delete({
      where: { id },
    })
  }

  // ─── 3. Weighing Scales & Calibrations ─────────────────────────────────────────

  async listWeighingScales(params: ScaleFilterParams) {
    const where: Prisma.QualityWeighingScaleWhereInput = {
      companyId: params.companyId,
      ...(params.branchId ? { branchId: params.branchId } : {}),
      ...(params.status ? { status: params.status } : {}),
    }

    if (params.search && params.search.trim()) {
      const q = params.search.trim()
      where.OR = [
        { scaleNumber: { contains: q, mode: 'insensitive' } },
        { makeModel: { contains: q, mode: 'insensitive' } },
        { serialNumber: { contains: q, mode: 'insensitive' } },
        { location: { contains: q, mode: 'insensitive' } },
      ]
    }

    return prisma.qualityWeighingScale.findMany({
      where,
      orderBy: { scaleNumber: 'asc' },
      include: {
        calibrations: {
          orderBy: { calibrationDate: 'desc' },
          take: 5,
        },
      },
    })
  }

  async getWeighingScaleById(id: string) {
    return prisma.qualityWeighingScale.findUnique({
      where: { id },
      include: {
        calibrations: {
          orderBy: { calibrationDate: 'desc' },
        },
      },
    })
  }

  async getWeighingScaleByNumber(companyId: string, scaleNumber: string) {
    return prisma.qualityWeighingScale.findFirst({
      where: {
        companyId,
        scaleNumber: { equals: scaleNumber.trim(), mode: 'insensitive' },
      },
    })
  }

  async createWeighingScale(data: Prisma.QualityWeighingScaleCreateInput) {
    return prisma.qualityWeighingScale.create({
      data,
    })
  }

  async updateWeighingScale(id: string, data: Prisma.QualityWeighingScaleUpdateInput) {
    return prisma.qualityWeighingScale.update({
      where: { id },
      data,
    })
  }

  async deleteWeighingScale(id: string) {
    return prisma.qualityWeighingScale.delete({
      where: { id },
    })
  }

  async listScaleCalibrations(params: CalibrationFilterParams) {
    const where: Prisma.QualityScaleCalibrationWhereInput = {
      companyId: params.companyId,
      ...(params.branchId ? { branchId: params.branchId } : {}),
      ...(params.scaleId ? { scaleId: params.scaleId } : {}),
      ...(params.result ? { result: params.result } : {}),
    }

    return prisma.qualityScaleCalibration.findMany({
      where,
      orderBy: { calibrationDate: 'desc' },
      take: 100,
      include: {
        scale: {
          select: {
            scaleNumber: true,
            makeModel: true,
            location: true,
            readability: true,
          },
        },
      },
    })
  }

  async getNextCalibrationSequence(companyId: string): Promise<string> {
    const year = new Date().getFullYear()
    const prefix = `CAL-${year}-`
    const count = await prisma.qualityScaleCalibration.count({
      where: {
        companyId,
        calibrationNumber: { startsWith: prefix },
      },
    })
    return `${prefix}${String(count + 1).padStart(4, '0')}`
  }

  async createScaleCalibration(data: Prisma.QualityScaleCalibrationCreateInput) {
    return prisma.qualityScaleCalibration.create({
      data,
      include: {
        scale: {
          select: {
            scaleNumber: true,
            makeModel: true,
            location: true,
          },
        },
      },
    })
  }

  async deleteScaleCalibration(id: string) {
    return prisma.qualityScaleCalibration.delete({
      where: { id },
    })
  }

  // ─── 4. QC Summary Metrics ───────────────────────────────────────────────────

  async getQcSummary(companyId: string, branchId?: string | null) {
    const scopeWhere = {
      companyId,
      ...(branchId ? { branchId } : {}),
    }

    const now = new Date()

    const [
      totalHallmarked,
      pendingHallmarking,
      totalAssays,
      passedAssays,
      activeScales,
      overdueScales,
    ] = await Promise.all([
      prisma.qualityHallmarkLog.count({
        where: { ...scopeWhere, status: 'HALLMARKED' },
      }),
      prisma.qualityHallmarkLog.count({
        where: { ...scopeWhere, status: { in: ['PENDING', 'SUBMITTED'] } },
      }),
      prisma.qualityPurityAssay.count({
        where: scopeWhere,
      }),
      prisma.qualityPurityAssay.count({
        where: { ...scopeWhere, result: 'PASS' },
      }),
      prisma.qualityWeighingScale.count({
        where: { ...scopeWhere, status: 'ACTIVE' },
      }),
      prisma.qualityWeighingScale.count({
        where: {
          ...scopeWhere,
          OR: [
            { status: 'OVERDUE' },
            { nextCalibrationDueDate: { lt: now } },
          ],
        },
      }),
    ])

    const assayPassRate = totalAssays > 0 ? Math.round((passedAssays / totalAssays) * 100) : 100

    return {
      totalHallmarked,
      pendingHallmarking,
      totalAssays,
      assayPassRate,
      activeScales,
      overdueCalibrations: overdueScales,
    }
  }
}

export const qcRepository = new QcRepository()
