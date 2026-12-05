import { qcRepository, type HallmarkFilterParams, type AssayFilterParams, type ScaleFilterParams, type CalibrationFilterParams } from './qc.repository'
import { prisma } from '../lib/prisma'
import { BadRequestError, ConflictError, NotFoundError } from '../common/errors/app-error'
import { recordAuditEvent } from '../audit/audit.service'
import type {
  createHallmarkLogSchema,
  updateHallmarkLogSchema,
  createPurityAssaySchema,
  updatePurityAssaySchema,
  createWeighingScaleSchema,
  updateWeighingScaleSchema,
  createScaleCalibrationSchema,
} from './qc.schema'
import type { z } from 'zod'

export class QcService {
  constructor(private readonly repo = qcRepository) {}

  // ─── Hallmarking / HUID ──────────────────────────────────────────────────────

  async listHallmarks(params: HallmarkFilterParams) {
    const { items, total } = await this.repo.listHallmarkLogs(params)
    return {
      items: items.map((i) => ({
        ...i,
        submissionDate: i.submissionDate.toISOString().slice(0, 10),
        hallmarkDate: i.hallmarkDate ? i.hallmarkDate.toISOString().slice(0, 10) : null,
        createdAt: i.createdAt.toISOString(),
        updatedAt: i.updatedAt.toISOString(),
      })),
      total,
    }
  }

  async getHallmarkById(id: string) {
    const item = await this.repo.getHallmarkById(id)
    if (!item) return null
    return {
      ...item,
      submissionDate: item.submissionDate.toISOString().slice(0, 10),
      hallmarkDate: item.hallmarkDate ? item.hallmarkDate.toISOString().slice(0, 10) : null,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    }
  }

  async createHallmark(
    companyId: string,
    input: z.infer<typeof createHallmarkLogSchema>,
    userId?: string
  ) {
    if (input.status === 'REJECTED' && (!input.rejectionReason || input.rejectionReason.trim().length < 5)) {
      throw new BadRequestError('A valid rejection reason (minimum 5 characters) is required when rejecting a hallmarking record.')
    }

    let linkedTag: any = null
    const tagNum = input.tagNumber?.trim()
    const tagId = input.tagId?.trim()

    if (tagId || tagNum) {
      linkedTag = await prisma.tag.findFirst({
        where: tagId
          ? { companyId, id: tagId }
          : { companyId, tagNumber: tagNum! },
        include: {
          inventoryItem: true,
        },
      })
      if (!linkedTag && (tagId || tagNum)) {
        throw new NotFoundError(`Selected inventory tag '${tagNum || tagId}' was not found.`)
      }

      if (linkedTag) {
        // Prevent duplicate QC logs for the same tag
        const existingForTag = await prisma.qualityHallmarkLog.findFirst({
          where: {
            companyId,
            OR: [
              { tagId: linkedTag.id },
              { tagNumber: linkedTag.tagNumber },
            ],
            status: { not: 'REJECTED' },
          },
        })
        if (existingForTag) {
          throw new ConflictError(
            `A hallmarking log for tag '${linkedTag.tagNumber}' already exists with status '${existingForTag.status}'. Duplicate QC logs are forbidden.`
          )
        }
      }
    }

    // Auto-fill and protect inventory master details directly from Tag
    const resolvedItemName = (
      linkedTag?.inventoryItem?.name ||
      input.itemName ||
      (linkedTag ? `${linkedTag.purity} ${linkedTag.metal} ${linkedTag.category}` : 'Jewellery Item')
    ).trim()
    const resolvedCategory = linkedTag?.category || input.category || 'JEWELLERY'
    const resolvedMetal = linkedTag?.metal || input.metal || 'GOLD'
    const resolvedPurity = linkedTag?.purity || input.purity || '22K'
    const resolvedGrossWeight = linkedTag ? Number(linkedTag.grossWeight) : Number(input.grossWeight || 0)
    const resolvedNetWeight = linkedTag ? Number(linkedTag.netWeight) : Number(input.netWeight || 0)

    // Resolve HUID from Tag if available
    let finalHuid: string
    if (linkedTag) {
      if (linkedTag.huid && linkedTag.huid.trim()) {
        finalHuid = linkedTag.huid.trim().toUpperCase()
      } else {
        if (input.status === 'HALLMARKED') {
          if (!input.huid || !input.huid.trim()) {
            throw new BadRequestError(
              `Item cannot become Hallmarked without an assigned 6-character BIS HUID.`
            )
          }
          finalHuid = input.huid.trim().toUpperCase()
        } else {
          finalHuid = input.huid && input.huid.trim() ? input.huid.trim().toUpperCase() : 'NOTGEN'
        }
      }
    } else {
      if (input.status === 'HALLMARKED' && (!input.huid || !input.huid.trim())) {
        throw new BadRequestError('A valid 6-character BIS HUID or an inventory tag is required.')
      }
      finalHuid = input.huid && input.huid.trim() ? input.huid.trim().toUpperCase() : 'NOTGEN'
    }

    // Check duplicate HUID across company
    if (finalHuid !== 'NOTGEN') {
      const existing = await this.repo.getHallmarkByHuid(companyId, finalHuid)
      if (existing && existing.status !== 'REJECTED') {
        throw new ConflictError(
          `HUID "${finalHuid}" is already assigned to item "${existing.itemName}" (${existing.tagNumber || existing.id}). Duplicate HUIDs are forbidden by BIS regulations.`
        )
      }
      const existingTag = await prisma.tag.findFirst({
        where: {
          companyId,
          huid: finalHuid,
          ...(linkedTag?.id ? { id: { not: linkedTag.id } } : {}),
        },
      })
      if (existingTag) {
        throw new ConflictError(
          `HUID "${finalHuid}" is already assigned to tag "${existingTag.tagNumber}". Duplicate HUIDs are forbidden by BIS regulations.`
        )
      }
    }

    const submissionDate = input.submissionDate ? new Date(input.submissionDate) : new Date()
    const hallmarkDate = input.hallmarkDate
      ? new Date(input.hallmarkDate)
      : input.status === 'HALLMARKED'
      ? new Date()
      : null

    const effectiveBranchId = input.branchId || linkedTag?.branchId || null
    const inventoryItemId = linkedTag?.inventoryItemId || linkedTag?.inventoryItem?.id || null

    const record = await this.repo.createHallmarkLog({
      company: { connect: { id: companyId } },
      ...(effectiveBranchId
        ? { branchRecord: { connect: { id_companyId: { id: effectiveBranchId, companyId } } } }
        : {}),
      huid: finalHuid,
      ...(linkedTag?.id ? { tag: { connect: { id: linkedTag.id } } } : {}),
      ...(inventoryItemId ? { inventoryItem: { connect: { id: inventoryItemId } } } : {}),
      tagNumber: linkedTag?.tagNumber || (input.tagNumber ? input.tagNumber.trim() : null),
      itemName: resolvedItemName,
      category: resolvedCategory,
      metal: resolvedMetal,
      purity: resolvedPurity,
      grossWeight: resolvedGrossWeight,
      netWeight: resolvedNetWeight,
      ahcCenter: input.ahcCenter.trim(),
      ahcRegistrationNumber: input.ahcRegistrationNumber?.trim() || null,
      batchNumber: input.batchNumber?.trim() || null,
      customerRef: input.customerRef?.trim() || null,
      supplierRef: input.supplierRef?.trim() || null,
      submissionDate,
      hallmarkDate,
      status: input.status,
      rejectionReason: input.rejectionReason?.trim() || null,
      certificateNumber: input.certificateNumber?.trim() || null,
      certificateUrl: input.certificateUrl?.trim() || null,
      notes: input.notes?.trim() || null,
      createdById: userId || null,
    })

    // Update Tag's hallmarkStatus (and HUID if hallmarked)
    if (linkedTag?.id) {
      await prisma.tag.update({
        where: { id: linkedTag.id },
        data: {
          hallmarkStatus: record.status,
          ...(record.status === 'HALLMARKED' && record.huid !== 'NOTGEN' ? { huid: record.huid } : {}),
        },
      })
    } else if (record.tagNumber) {
      await prisma.tag.updateMany({
        where: { companyId, tagNumber: record.tagNumber },
        data: {
          hallmarkStatus: record.status,
          ...(record.status === 'HALLMARKED' && record.huid !== 'NOTGEN' ? { huid: record.huid } : {}),
        },
      })
    }

    // Security Audit Log
    try {
      await recordAuditEvent(prisma, {
        action: 'QC_HALLMARK_CREATED',
        actor: userId || 'system',
        userId: userId || null,
        targetType: 'QUALITY_HALLMARK',
        targetId: record.id,
        companyId,
        branchId: effectiveBranchId,
        details: {
          huid: record.huid,
          status: record.status,
          tagNumber: record.tagNumber,
          ahcCenter: record.ahcCenter,
          itemName: record.itemName,
        },
      })
    } catch {}

    return record
  }

  async updateHallmark(
    id: string,
    companyId: string,
    input: z.infer<typeof updateHallmarkLogSchema>,
    userId?: string
  ) {
    const existing = await this.repo.getHallmarkById(id)
    if (!existing || existing.companyId !== companyId) {
      throw new NotFoundError('Hallmark log not found.')
    }

    if (input.status === 'REJECTED' && (!input.rejectionReason || input.rejectionReason.trim().length < 5)) {
      if (!existing.rejectionReason || existing.rejectionReason.trim().length < 5) {
        throw new BadRequestError('A valid rejection reason (minimum 5 characters) is required when rejecting a hallmarking record.')
      }
    }

    if (input.status === 'HALLMARKED') {
      if (existing.huid === 'NOTGEN' && (!input.huid || input.huid === 'NOTGEN')) {
        throw new BadRequestError('Item cannot become Hallmarked without an assigned BIS HUID.')
      }
    }

    if (input.huid && input.huid !== 'NOTGEN') {
      const huidUpper = input.huid.trim().toUpperCase()
      const duplicate = await this.repo.getHallmarkByHuid(companyId, huidUpper)
      if (duplicate && duplicate.id !== id && duplicate.status !== 'REJECTED') {
        throw new ConflictError(`HUID "${huidUpper}" is already in use by item "${duplicate.itemName}".`)
      }
      const duplicateTag = await prisma.tag.findFirst({
        where: {
          companyId,
          huid: huidUpper,
          ...(existing.tagId ? { id: { not: existing.tagId } } : {}),
        },
      })
      if (duplicateTag) {
        throw new ConflictError(`HUID "${huidUpper}" is already in use by tag "${duplicateTag.tagNumber}".`)
      }
    }

    const hallmarkDate = input.hallmarkDate
      ? new Date(input.hallmarkDate)
      : input.status === 'HALLMARKED' && !existing.hallmarkDate
      ? new Date()
      : undefined

    const updated = await this.repo.updateHallmarkLog(id, {
      ...(input.huid && input.huid !== 'NOTGEN' ? { huid: input.huid.trim().toUpperCase() } : {}),
      ...(input.tagNumber !== undefined ? { tagNumber: input.tagNumber?.trim() || null } : {}),
      ...(input.itemName !== undefined ? { itemName: input.itemName.trim() } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.metal !== undefined ? { metal: input.metal } : {}),
      ...(input.purity !== undefined ? { purity: input.purity } : {}),
      ...(input.grossWeight !== undefined ? { grossWeight: Number(input.grossWeight) } : {}),
      ...(input.netWeight !== undefined ? { netWeight: Number(input.netWeight) } : {}),
      ...(input.ahcCenter !== undefined ? { ahcCenter: input.ahcCenter.trim() } : {}),
      ...(input.ahcRegistrationNumber !== undefined
        ? { ahcRegistrationNumber: input.ahcRegistrationNumber?.trim() || null }
        : {}),
      ...(input.batchNumber !== undefined ? { batchNumber: input.batchNumber?.trim() || null } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(hallmarkDate !== undefined ? { hallmarkDate } : {}),
      ...(input.rejectionReason !== undefined ? { rejectionReason: input.rejectionReason?.trim() || null } : {}),
      ...(input.certificateNumber !== undefined
        ? { certificateNumber: input.certificateNumber?.trim() || null }
        : {}),
      ...(input.certificateUrl !== undefined ? { certificateUrl: input.certificateUrl?.trim() || null } : {}),
      ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
    })

    // Sync tag status and HUID
    if (updated.tagId) {
      await prisma.tag.update({
        where: { id: updated.tagId },
        data: {
          hallmarkStatus: updated.status,
          ...(updated.status === 'HALLMARKED' && updated.huid !== 'NOTGEN' ? { huid: updated.huid } : {}),
        },
      })
    } else if (updated.tagNumber) {
      await prisma.tag.updateMany({
        where: { companyId, tagNumber: updated.tagNumber },
        data: {
          hallmarkStatus: updated.status,
          ...(updated.status === 'HALLMARKED' && updated.huid !== 'NOTGEN' ? { huid: updated.huid } : {}),
        },
      })
    }

    try {
      await recordAuditEvent(prisma, {
        action: 'QC_HALLMARK_UPDATED',
        actor: userId || 'system',
        userId: userId || null,
        targetType: 'QUALITY_HALLMARK',
        targetId: updated.id,
        companyId,
        branchId: updated.branchId,
        before: {
          status: existing.status,
          huid: existing.huid,
          rejectionReason: existing.rejectionReason,
        },
        after: {
          status: updated.status,
          huid: updated.huid,
          rejectionReason: updated.rejectionReason,
        },
      })
    } catch {}

    return updated
  }

  async deleteHallmark(id: string, companyId: string, userId?: string) {
    const existing = await this.repo.getHallmarkById(id)
    if (!existing || existing.companyId !== companyId) {
      throw new NotFoundError('Hallmark record not found.')
    }
    const res = await this.repo.deleteHallmarkLog(id)

    try {
      await recordAuditEvent(prisma, {
        action: 'QC_HALLMARK_DELETED',
        actor: userId || 'system',
        userId: userId || null,
        targetType: 'QUALITY_HALLMARK',
        targetId: id,
        companyId,
        branchId: existing.branchId,
        details: {
          huid: existing.huid,
          tagNumber: existing.tagNumber,
          itemName: existing.itemName,
        },
      })
    } catch {}

    return res
  }

  // ─── Purity Assay Testing ────────────────────────────────────────────────────

  async listAssays(params: AssayFilterParams) {
    const { items, total } = await this.repo.listPurityAssays(params)
    return {
      items: items.map((i) => ({
        ...i,
        testDate: i.testDate.toISOString().slice(0, 10),
        createdAt: i.createdAt.toISOString(),
        updatedAt: i.updatedAt.toISOString(),
      })),
      total,
    }
  }

  async getAssayById(id: string) {
    const item = await this.repo.getPurityAssayById(id)
    if (!item) return null
    return {
      ...item,
      testDate: item.testDate.toISOString().slice(0, 10),
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
    }
  }

  async createAssay(
    companyId: string,
    input: z.infer<typeof createPurityAssaySchema>,
    userId?: string
  ) {
    const assayNumber = await this.repo.getNextAssaySequence(companyId)
    const expected = Number(input.expectedPurity)
    const tested = Number(input.testedPurity)
    const variance = Math.round((tested - expected) * 1000) / 1000
    const netWeight = Number(input.netWeight)
    const fineWeight = Math.round(((netWeight * tested) / 100) * 1000) / 1000

    const record = await this.repo.createPurityAssay({
      company: { connect: { id: companyId } },
      ...(input.branchId ? { branchRecord: { connect: { id_companyId: { id: input.branchId, companyId } } } } : {}),
      assayNumber,
      itemType: input.itemType,
      itemRef: input.itemRef?.trim() || null,
      description: input.description.trim(),
      metal: input.metal,
      expectedPurity: expected,
      testedPurity: tested,
      purityVariance: variance,
      grossWeight: Number(input.grossWeight),
      netWeight,
      fineWeight,
      assayerName: input.assayerName.trim(),
      testingMethod: input.testingMethod,
      testDate: input.testDate ? new Date(input.testDate) : new Date(),
      result: input.result,
      rejectionReason: input.rejectionReason?.trim() || null,
      certificateNumber: input.certificateNumber?.trim() || null,
      certificateUrl: input.certificateUrl?.trim() || null,
      reAssayedFromId: input.reAssayedFromId || null,
      notes: input.notes?.trim() || null,
      createdById: userId || null,
    })

    try {
      await recordAuditEvent(prisma, {
        action: 'QC_PURITY_ASSAY_CREATED',
        actor: userId || 'system',
        userId: userId || null,
        targetType: 'PURITY_ASSAY',
        targetId: record.id,
        companyId,
        branchId: input.branchId || null,
        details: {
          assayNumber: record.assayNumber,
          itemType: record.itemType,
          result: record.result,
          testedPurity: record.testedPurity,
          assayerName: record.assayerName,
        },
      })
    } catch {}

    return record
  }

  async updateAssay(
    id: string,
    companyId: string,
    input: z.infer<typeof updatePurityAssaySchema>,
    userId?: string
  ) {
    const existing = await this.repo.getPurityAssayById(id)
    if (!existing || existing.companyId !== companyId) {
      throw new NotFoundError('Assay record not found.')
    }

    const expected = input.expectedPurity !== undefined ? Number(input.expectedPurity) : existing.expectedPurity
    const tested = input.testedPurity !== undefined ? Number(input.testedPurity) : existing.testedPurity
    const variance = Math.round((tested - expected) * 1000) / 1000
    const netWeight = input.netWeight !== undefined ? Number(input.netWeight) : existing.netWeight
    const fineWeight = Math.round(((netWeight * tested) / 100) * 1000) / 1000

    const updated = await this.repo.updatePurityAssay(id, {
      ...(input.description !== undefined ? { description: input.description.trim() } : {}),
      ...(input.itemType !== undefined ? { itemType: input.itemType } : {}),
      ...(input.itemRef !== undefined ? { itemRef: input.itemRef?.trim() || null } : {}),
      ...(input.metal !== undefined ? { metal: input.metal } : {}),
      ...(input.expectedPurity !== undefined ? { expectedPurity: expected } : {}),
      ...(input.testedPurity !== undefined ? { testedPurity: tested } : {}),
      purityVariance: variance,
      ...(input.grossWeight !== undefined ? { grossWeight: Number(input.grossWeight) } : {}),
      ...(input.netWeight !== undefined ? { netWeight } : {}),
      fineWeight,
      ...(input.assayerName !== undefined ? { assayerName: input.assayerName.trim() } : {}),
      ...(input.testingMethod !== undefined ? { testingMethod: input.testingMethod } : {}),
      ...(input.result !== undefined ? { result: input.result } : {}),
      ...(input.rejectionReason !== undefined ? { rejectionReason: input.rejectionReason?.trim() || null } : {}),
      ...(input.certificateNumber !== undefined ? { certificateNumber: input.certificateNumber?.trim() || null } : {}),
      ...(input.certificateUrl !== undefined ? { certificateUrl: input.certificateUrl?.trim() || null } : {}),
      ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
    })

    try {
      await recordAuditEvent(prisma, {
        action: 'QC_PURITY_ASSAY_UPDATED',
        actor: userId || 'system',
        userId: userId || null,
        targetType: 'PURITY_ASSAY',
        targetId: updated.id,
        companyId,
        branchId: updated.branchId,
        before: { result: existing.result, testedPurity: existing.testedPurity },
        after: { result: updated.result, testedPurity: updated.testedPurity },
      })
    } catch {}

    return updated
  }

  async deleteAssay(id: string, companyId: string, userId?: string) {
    const existing = await this.repo.getPurityAssayById(id)
    if (!existing || existing.companyId !== companyId) {
      throw new NotFoundError('Assay record not found.')
    }
    const res = await this.repo.deletePurityAssay(id)

    try {
      await recordAuditEvent(prisma, {
        action: 'QC_PURITY_ASSAY_DELETED',
        actor: userId || 'system',
        userId: userId || null,
        targetType: 'PURITY_ASSAY',
        targetId: id,
        companyId,
        branchId: existing.branchId,
        details: { assayNumber: existing.assayNumber, description: existing.description },
      })
    } catch {}

    return res
  }

  // ─── Weighing Scales & Calibrations ─────────────────────────────────────────

  async listScales(params: ScaleFilterParams) {
    const items = await this.repo.listWeighingScales(params)
    const now = new Date()

    return items.map((s) => {
      let isOverdue = false
      if (s.nextCalibrationDueDate && new Date(s.nextCalibrationDueDate) < now && s.status === 'ACTIVE') {
        isOverdue = true
      }

      return {
        ...s,
        status: isOverdue ? 'OVERDUE' : s.status,
        lastCalibrationDate: s.lastCalibrationDate ? s.lastCalibrationDate.toISOString().slice(0, 10) : null,
        nextCalibrationDueDate: s.nextCalibrationDueDate ? s.nextCalibrationDueDate.toISOString().slice(0, 10) : null,
        createdAt: s.createdAt.toISOString(),
        updatedAt: s.updatedAt.toISOString(),
        calibrations: s.calibrations.map((c) => ({
          ...c,
          calibrationDate: c.calibrationDate.toISOString().slice(0, 10),
          createdAt: c.createdAt.toISOString(),
        })),
      }
    })
  }

  async getScaleById(id: string) {
    const s = await this.repo.getWeighingScaleById(id)
    if (!s) return null
    return {
      ...s,
      lastCalibrationDate: s.lastCalibrationDate ? s.lastCalibrationDate.toISOString().slice(0, 10) : null,
      nextCalibrationDueDate: s.nextCalibrationDueDate ? s.nextCalibrationDueDate.toISOString().slice(0, 10) : null,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
      calibrations: s.calibrations.map((c) => ({
        ...c,
        calibrationDate: c.calibrationDate.toISOString().slice(0, 10),
        createdAt: c.createdAt.toISOString(),
      })),
    }
  }

  async createScale(companyId: string, input: z.infer<typeof createWeighingScaleSchema>, userId?: string) {
    const scaleNumberUpper = input.scaleNumber.trim().toUpperCase()
    const existing = await this.repo.getWeighingScaleByNumber(companyId, scaleNumberUpper)
    if (existing) {
      throw new ConflictError(`Scale with ID "${scaleNumberUpper}" already exists in this company.`)
    }

    const intervalDays = input.calibrationIntervalDays || 30
    const nextDue = new Date(Date.now() + intervalDays * 24 * 60 * 60 * 1000)

    const scale = await this.repo.createWeighingScale({
      company: { connect: { id: companyId } },
      ...(input.branchId ? { branchRecord: { connect: { id_companyId: { id: input.branchId, companyId } } } } : {}),
      scaleNumber: scaleNumberUpper,
      makeModel: input.makeModel.trim(),
      serialNumber: input.serialNumber.trim(),
      scaleType: input.scaleType,
      maxCapacity: Number(input.maxCapacity),
      readability: Number(input.readability),
      location: input.location.trim(),
      status: input.status,
      calibrationIntervalDays: intervalDays,
      nextCalibrationDueDate: nextDue,
    })

    try {
      await recordAuditEvent(prisma, {
        action: 'QC_SCALE_REGISTERED',
        actor: userId || 'system',
        userId: userId || null,
        targetType: 'WEIGHING_SCALE',
        targetId: scale.id,
        companyId,
        branchId: input.branchId || null,
        details: {
          scaleNumber: scale.scaleNumber,
          makeModel: scale.makeModel,
          location: scale.location,
        },
      })
    } catch {}

    return scale
  }

  async updateScale(id: string, companyId: string, input: z.infer<typeof updateWeighingScaleSchema>, userId?: string) {
    const existing = await this.repo.getWeighingScaleById(id)
    if (!existing || existing.companyId !== companyId) {
      throw new NotFoundError('Weighing scale not found.')
    }

    const updated = await this.repo.updateWeighingScale(id, {
      ...(input.makeModel !== undefined ? { makeModel: input.makeModel.trim() } : {}),
      ...(input.serialNumber !== undefined ? { serialNumber: input.serialNumber.trim() } : {}),
      ...(input.scaleType !== undefined ? { scaleType: input.scaleType } : {}),
      ...(input.maxCapacity !== undefined ? { maxCapacity: Number(input.maxCapacity) } : {}),
      ...(input.readability !== undefined ? { readability: Number(input.readability) } : {}),
      ...(input.location !== undefined ? { location: input.location.trim() } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.calibrationIntervalDays !== undefined ? { calibrationIntervalDays: Number(input.calibrationIntervalDays) } : {}),
    })

    try {
      await recordAuditEvent(prisma, {
        action: 'QC_SCALE_UPDATED',
        actor: userId || 'system',
        userId: userId || null,
        targetType: 'WEIGHING_SCALE',
        targetId: updated.id,
        companyId,
        branchId: updated.branchId,
        before: { status: existing.status, location: existing.location },
        after: { status: updated.status, location: updated.location },
      })
    } catch {}

    return updated
  }

  async deleteScale(id: string, companyId: string, userId?: string) {
    const existing = await this.repo.getWeighingScaleById(id)
    if (!existing || existing.companyId !== companyId) {
      throw new NotFoundError('Weighing scale not found.')
    }
    const res = await this.repo.deleteWeighingScale(id)

    try {
      await recordAuditEvent(prisma, {
        action: 'QC_SCALE_DELETED',
        actor: userId || 'system',
        userId: userId || null,
        targetType: 'WEIGHING_SCALE',
        targetId: id,
        companyId,
        branchId: existing.branchId,
        details: { scaleNumber: existing.scaleNumber, makeModel: existing.makeModel },
      })
    } catch {}

    return res
  }

  async listCalibrations(params: CalibrationFilterParams) {
    const items = await this.repo.listScaleCalibrations(params)
    return items.map((c) => ({
      ...c,
      scaleNumber: c.scale?.scaleNumber,
      scaleMakeModel: c.scale?.makeModel,
      scaleLocation: c.scale?.location,
      calibrationDate: c.calibrationDate.toISOString().slice(0, 10),
      createdAt: c.createdAt.toISOString(),
    }))
  }

  async recordCalibration(companyId: string, input: z.infer<typeof createScaleCalibrationSchema>, userId?: string) {
    const scale = await this.repo.getWeighingScaleById(input.scaleId)
    if (!scale || scale.companyId !== companyId) {
      throw new NotFoundError('Selected weighing scale was not found.')
    }

    const calibrationNumber = await this.repo.getNextCalibrationSequence(companyId)
    const calDate = input.calibrationDate ? new Date(input.calibrationDate) : new Date()
    const std = Number(input.standardWeight)
    const obs = Number(input.observedWeight)
    const variance = Math.round((obs - std) * 10000) / 10000
    const tol = Number(input.tolerance)

    // Check tolerance: pass if absolute variance <= tolerance
    const calculatedResult = Math.abs(variance) <= tol ? 'PASS' : 'FAIL'
    const result = input.result || calculatedResult

    const calibration = await this.repo.createScaleCalibration({
      company: { connect: { id: companyId } },
      ...(input.branchId ? { branchRecord: { connect: { id_companyId: { id: input.branchId, companyId } } } } : {}),
      scale: { connect: { id: scale.id } },
      calibrationNumber,
      calibrationDate: calDate,
      inspectorName: input.inspectorName.trim(),
      certificateNumber: input.certificateNumber?.trim() || null,
      standardWeight: std,
      observedWeight: obs,
      variance,
      tolerance: tol,
      result,
      notes: input.notes?.trim() || null,
    })

    // Update scale status and next due date
    if (result === 'PASS') {
      const nextDue = new Date(calDate.getTime() + scale.calibrationIntervalDays * 24 * 60 * 60 * 1000)
      await this.repo.updateWeighingScale(scale.id, {
        lastCalibrationDate: calDate,
        nextCalibrationDueDate: nextDue,
        status: 'ACTIVE',
      })
    } else {
      await this.repo.updateWeighingScale(scale.id, {
        lastCalibrationDate: calDate,
        status: 'IN_MAINTENANCE',
      })
    }

    try {
      await recordAuditEvent(prisma, {
        action: 'QC_SCALE_CALIBRATION_RECORDED',
        actor: userId || 'system',
        userId: userId || null,
        targetType: 'SCALE_CALIBRATION',
        targetId: calibration.id,
        companyId,
        branchId: input.branchId || scale.branchId || null,
        details: {
          calibrationNumber: calibration.calibrationNumber,
          scaleNumber: scale.scaleNumber,
          standardWeight: std,
          observedWeight: obs,
          result,
          variance,
        },
      })
    } catch {}

    return calibration
  }

  async deleteCalibration(id: string, companyId: string, userId?: string) {
    const existing = await prisma.qualityScaleCalibration.findFirst({
      where: { id, companyId },
      include: { scale: true },
    })
    if (!existing) {
      throw new NotFoundError('Scale calibration record not found.')
    }
    const res = await this.repo.deleteScaleCalibration(id)

    try {
      await recordAuditEvent(prisma, {
        action: 'QC_SCALE_CALIBRATION_DELETED',
        actor: userId || 'system',
        userId: userId || null,
        targetType: 'SCALE_CALIBRATION',
        targetId: id,
        companyId,
        branchId: existing.scale?.branchId || null,
        details: { calibrationNumber: existing.calibrationNumber },
      })
    } catch {}

    return res
  }

  // ─── Summary ─────────────────────────────────────────────────────────────────

  async getSummary(companyId: string, branchId?: string | null) {
    return this.repo.getQcSummary(companyId, branchId)
  }
}

export const qcService = new QcService()
