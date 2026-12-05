import { randomUUID } from 'node:crypto'
import { prisma } from '../lib/prisma'
import { Prisma } from '@prisma/client'
import { reserveItemCode } from '../inventory/item-code'
import { calculateFineWeight } from '../inventory/inventory.repository'
import { generateSequenceCode } from '../common/utils/sequence'
import { createTagInTransaction } from '../tags/tag-generator'
import { calculateLabourAmount } from '../karigars/karigars.calculations'
import { ensureStandardScrapProductsForCompany } from './scrap-products.util'
import { accountingEngine } from '../accounting/accounting-engine.service'
import {
  CreateBomDto,
  UpdateBomDto,
  CreateManufacturingOrderDto,
  UpdateManufacturingOrderDto,
  IssueMaterialDto,
  ReturnMaterialDto,
  CreateJobCardDto,
  UpdateJobCardDto,
  CompleteJobCardDto,
  AssignJobCardDto,
  CreateWorkOrderDto,
  UpdateWorkOrderDto,
  CreateProductionOutputDto,
  CreateWastageRecoveryDto,
  ManufacturingOrderReference,
} from './manufacturing.types'
import { syncSalesOrderStatusFromManufacturing } from '../sales/sales-manufacturing-sync'

export interface ScopeOptions {
  companyId: string
  branchId?: string | undefined
}

export interface BespokeOrderMetadata {
  designDescription?: string | undefined
  customerRequirements?: string | undefined
  specialDesignInstructions?: string | undefined
  referenceNotes?: string | undefined
  references?: ManufacturingOrderReference[] | undefined
  sourceWarehouseIds?: string[] | undefined
  labourRate?: number | undefined
}

export function serializeOrderBespokeNotes(
  baseNotes: string | undefined | null,
  bespoke: BespokeOrderMetadata
): string | null {
  const hasBespoke = Boolean(
    bespoke.designDescription ||
    bespoke.customerRequirements ||
    bespoke.specialDesignInstructions ||
    bespoke.referenceNotes ||
    (bespoke.references && bespoke.references.length > 0) ||
    (bespoke.sourceWarehouseIds && bespoke.sourceWarehouseIds.length > 0) ||
    bespoke.labourRate !== undefined
  )
  if (!hasBespoke) {
    return baseNotes ?? null
  }
  const cleanBase = baseNotes || ''
  const payload = JSON.stringify({
    designDescription: bespoke.designDescription || '',
    customerRequirements: bespoke.customerRequirements || '',
    specialDesignInstructions: bespoke.specialDesignInstructions || '',
    referenceNotes: bespoke.referenceNotes || '',
    references: bespoke.references || [],
    sourceWarehouseIds: bespoke.sourceWarehouseIds || [],
    ...(bespoke.labourRate !== undefined ? { labourRate: bespoke.labourRate } : {}),
  })
  return `${cleanBase}\n<!--BESPOKE_METADATA:${payload}-->`.trim()
}

export function cleanOrderNotes(rawNotes: string | undefined | null): string {
  if (!rawNotes || typeof rawNotes !== 'string') return ''
  return rawNotes
    .replace(/<!--\s*BESPOKE_METADATA\s*:[\s\S]*?-->/gi, '')
    .replace(/<--\s*BESPOKE_METADATA\s*:[\s\S]*?(?:-->|$|\n)/gi, '')
    .replace(/BESPOKE_METADATA\s*:\s*\{[\s\S]*?\}/gi, '')
    .replace(/(?:\s*(?:<--|<!--|-->|[-–—|/]))+$/g, '')
    .trim()
}

export function parseOrderBespokeNotes(rawNotes: string | undefined | null): BespokeOrderMetadata {
  if (!rawNotes || typeof rawNotes !== 'string') {
    return { references: [] }
  }
  const match = rawNotes.match(/(?:<!--\s*BESPOKE_METADATA\s*:|<--\s*BESPOKE_METADATA\s*:|BESPOKE_METADATA\s*:\s*)([\s\S]*?)(?:-->|$)/i)
  if (!match || !match[1]) {
    return { references: [] }
  }
  try {
    const candidateJson = match[1].trim()
    const startIdx = candidateJson.indexOf('{')
    const endIdx = candidateJson.lastIndexOf('}')
    if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
      return { references: [] }
    }
    const parsed = JSON.parse(candidateJson.substring(startIdx, endIdx + 1))
    return {
      designDescription: parsed.designDescription || undefined,
      customerRequirements: parsed.customerRequirements || undefined,
      specialDesignInstructions: parsed.specialDesignInstructions || undefined,
      referenceNotes: parsed.referenceNotes || undefined,
      references: Array.isArray(parsed.references) ? parsed.references : [],
      sourceWarehouseIds: Array.isArray(parsed.sourceWarehouseIds) && parsed.sourceWarehouseIds.length > 0 ? parsed.sourceWarehouseIds : undefined,
      labourRate: typeof parsed.labourRate === 'number' && Number.isFinite(parsed.labourRate) ? parsed.labourRate : undefined,
    }
  } catch {
    return { references: [] }
  }
}

export interface StageCheckResult {
  currentStage: number
  stageName: string
  isStage6Ready: boolean
  stage6LockReason: string | null
}

export function evaluateProductionOrderStage(order: {
  status: string
  quantity?: Prisma.Decimal | number | null
  jobCards?: Array<{
    id?: string
    jobCardNumber?: string
    status: string
    issuedWeight?: Prisma.Decimal | number | null
    returnedWeight?: Prisma.Decimal | number | null
    lossWeight?: Prisma.Decimal | number | null
  }> | null
  productionOutputs?: Array<{
    id?: string
    qcStatus?: string
    quantity?: Prisma.Decimal | number | null
  }> | null
}): StageCheckResult {
  const status = (order.status || '').toUpperCase()
  const jobCards = order.jobCards ?? []
  const outputs = (order.productionOutputs ?? []).filter((o) => o.qcStatus !== 'REJECTED')
  const plannedQty = Number(order.quantity || 1)
  const totalProducedQty = outputs.reduce((sum, o) => sum + Number(o.quantity || 0), 0)

  if (status === 'DRAFT') {
    return {
      currentStage: 1,
      stageName: 'Stage 1: Draft',
      isStage6Ready: false,
      stage6LockReason: 'Production Order is in Draft status. Submit and approve the order before starting manufacturing.',
    }
  }

  if (status === 'SUBMITTED') {
    return {
      currentStage: 2,
      stageName: 'Stage 2: Submitted',
      isStage6Ready: false,
      stage6LockReason: 'Production Order is Submitted and awaiting management approval.',
    }
  }

  if (status === 'APPROVED') {
    return {
      currentStage: 3,
      stageName: 'Stage 3: Approved',
      isStage6Ready: false,
      stage6LockReason: 'Production Order is Approved. Start manufacturing and issue metal before receiving finished goods.',
    }
  }

  if (status === 'COMPLETED') {
    return {
      currentStage: 8,
      stageName: 'Stage 8: Completed',
      isStage6Ready: false,
      stage6LockReason: 'Production Order is already completed and finalized.',
    }
  }

  if (status === 'CANCELLED') {
    return {
      currentStage: 0,
      stageName: 'Cancelled',
      isStage6Ready: false,
      stage6LockReason: 'Production Order has been cancelled.',
    }
  }

  // Status is IN_PROGRESS or IN_QC
  if (jobCards.length === 0) {
    return {
      currentStage: 4,
      stageName: 'Stage 4: In Progress',
      isStage6Ready: false,
      stage6LockReason: 'No Job Cards created. Required Job Cards must be assigned and completed by artisans before receiving finished goods.',
    }
  }

  const activeCards = jobCards.filter((c) => !['COMPLETED', 'CANCELLED'].includes(c.status))
  if (activeCards.length > 0) {
    const cardNums = activeCards.map((c) => c.jobCardNumber || 'Job Card').join(', ')
    return {
      currentStage: 5,
      stageName: 'Stage 5: Job Card / Artisan Work',
      isStage6Ready: false,
      stage6LockReason: `${activeCards.length} Job Card(s) [${cardNums}] are still active or pending. Complete all artisan work first.`,
    }
  }

  const completedCards = jobCards.filter((c) => c.status === 'COMPLETED')
  if (completedCards.length === 0) {
    return {
      currentStage: 5,
      stageName: 'Stage 5: Job Card / Artisan Work',
      isStage6Ready: false,
      stage6LockReason: 'At least one completed Job Card is required before receiving finished goods.',
    }
  }

  // Check if planned quantity has already been fulfilled
  if (totalProducedQty >= plannedQty) {
    return {
      currentStage: 7,
      stageName: 'Stage 7: Costing & Reconciliation',
      isStage6Ready: false,
      stage6LockReason: `Planned quantity (${plannedQty} pcs) has already been received into showroom inventory. Proceed to Costing & Reconciliation to finalize the order.`,
    }
  }

  return {
    currentStage: 6,
    stageName: 'Stage 6: Production Output',
    isStage6Ready: true,
    stage6LockReason: null,
  }
}

export function enrichOrderWithBespokeData<T extends { notes?: string | null; status?: string }>(
  order: T
): T & BespokeOrderMetadata & {
  cleanNotes: string | null
  currentStage: number
  stageName: string
  isStage6Ready: boolean
  stage6LockReason: string | null
  totalAssignedActiveJobCardQuantity?: number | undefined
  remainingUnassignedQuantity?: number | undefined
  operationAllocations?: Record<string, { assigned: number; remaining: number }> | undefined
} {
  const bespoke = parseOrderBespokeNotes(order.notes)
  const clean = cleanOrderNotes(order.notes)
  const stageInfo = evaluateProductionOrderStage(order as any)

  const cards = (order as any).jobCards
  let totalAssignedActiveJobCardQuantity: number | undefined
  let remainingUnassignedQuantity: number | undefined
  let operationAllocations: Record<string, { assigned: number; remaining: number }> | undefined
  if (Array.isArray(cards)) {
    const activeCards = cards.filter((jc: any) => !['CANCELLED', 'REJECTED'].includes(jc.status))
    const orderQty = Number((order as any).quantity || 0)
    operationAllocations = {}
    for (const jc of activeCards) {
      const op = (jc.operation || 'DEFAULT').trim()
      const prev = operationAllocations[op] ?? { assigned: 0, remaining: orderQty }
      const newAssigned = Number((prev.assigned + Number(jc.plannedQuantity || 0)).toFixed(4))
      operationAllocations[op] = {
        assigned: newAssigned,
        remaining: Math.max(0, Number((orderQty - newAssigned).toFixed(4))),
      }
    }
    const distinctOps = Object.keys(operationAllocations)
    if (distinctOps.length <= 1) {
      totalAssignedActiveJobCardQuantity = activeCards.reduce(
        (sum: number, jc: any) => sum + Number(jc.plannedQuantity || 0),
        0
      )
      remainingUnassignedQuantity = Math.max(0, Number((orderQty - totalAssignedActiveJobCardQuantity).toFixed(4)))
    } else {
      const opRemainings = Object.values(operationAllocations).map(o => o.remaining)
      remainingUnassignedQuantity = opRemainings.length > 0 ? Math.min(...opRemainings) : orderQty
      totalAssignedActiveJobCardQuantity = Math.max(0, Number((orderQty - remainingUnassignedQuantity).toFixed(4)))
    }
  }

  const effectiveSourceWarehouseIds: string[] = bespoke.sourceWarehouseIds && bespoke.sourceWarehouseIds.length > 0
    ? bespoke.sourceWarehouseIds
    : (order as any).sourceWarehouseId ? [(order as any).sourceWarehouseId] : []

  const orderQtyNum = Number((order as any).quantity || 0)
  const totalLabourCostNum = Number((order as any).totalLabourCost || 0)
  const effectiveLabourRate: number = bespoke.labourRate !== undefined
    ? bespoke.labourRate
    : (totalLabourCostNum > 0 && orderQtyNum > 0)
      ? Number((totalLabourCostNum / orderQtyNum).toFixed(2))
      : 0

  return {
    ...order,
    cleanNotes: clean || null,
    designDescription: bespoke.designDescription,
    customerRequirements: bespoke.customerRequirements,
    specialDesignInstructions: bespoke.specialDesignInstructions,
    referenceNotes: bespoke.referenceNotes,
    references: bespoke.references ?? [],
    sourceWarehouseIds: effectiveSourceWarehouseIds,
    labourRate: effectiveLabourRate,
    currentStage: stageInfo.currentStage,
    stageName: stageInfo.stageName,
    isStage6Ready: stageInfo.isStage6Ready,
    stage6LockReason: stageInfo.stage6LockReason,
    ...(totalAssignedActiveJobCardQuantity !== undefined && {
      totalAssignedActiveJobCardQuantity,
      remainingUnassignedQuantity,
      operationAllocations,
    }),
  }
}

export function assertOutputWithinRemainingQuantity(
  plannedQuantity: Prisma.Decimal,
  producedQuantity: Prisma.Decimal,
  outputQuantity: Prisma.Decimal,
  subject: string
) {
  const remainingQuantity = plannedQuantity.sub(producedQuantity)
  if (outputQuantity.gt(remainingQuantity)) {
    throw new Error(`Production output exceeds the remaining quantity for ${subject}`)
  }
}

export function prorateCostByWeight(
  totalCost: Prisma.Decimal,
  totalWeight: Prisma.Decimal,
  movementWeight: Prisma.Decimal
): Prisma.Decimal {
  if (totalWeight.lessThanOrEqualTo(0)) {
    throw new Error('Cannot prorate material cost without a positive source weight')
  }
  return totalCost.mul(movementWeight).div(totalWeight)
}

export function prorateCostByQuantity(
  totalCost: Prisma.Decimal,
  sourceQuantity: Prisma.Decimal,
  movementQuantity: Prisma.Decimal
): Prisma.Decimal {
  if (sourceQuantity.lessThanOrEqualTo(0)) {
    throw new Error('Cannot prorate material cost without a positive source quantity')
  }
  return totalCost.mul(movementQuantity).div(sourceQuantity)
}

function reuseMaterialMovement<T extends {
  id: string
  manufacturingOrderId: string | null
  transactionType: string
  orderMaterialId: string | null
  jobCardId: string | null
  inventoryItemId: string | null
  warehouseId: string
  quantity: Prisma.Decimal
  grossWeight: Prisma.Decimal
  netWeight: Prisma.Decimal
  fineWeight: Prisma.Decimal
  unitCost: Prisma.Decimal
}>(existing: T, orderId: string, dto: IssueMaterialDto | ReturnMaterialDto, type: string): T {
  const matchesRequest =
    existing.manufacturingOrderId === orderId &&
    existing.transactionType === type &&
    existing.orderMaterialId === (dto.orderMaterialId ?? null) &&
    existing.jobCardId === (dto.jobCardId ?? null) &&
    existing.inventoryItemId === (dto.inventoryItemId ?? null) &&
    existing.warehouseId === dto.warehouseId &&
    existing.quantity.equals(new Prisma.Decimal(dto.quantity)) &&
    existing.grossWeight.equals(new Prisma.Decimal(dto.grossWeight)) &&
    existing.netWeight.equals(new Prisma.Decimal(dto.netWeight ?? dto.grossWeight)) &&
    existing.fineWeight.equals(new Prisma.Decimal(dto.fineWeight ?? dto.netWeight ?? dto.grossWeight)) &&
    (dto.unitCost === undefined || existing.unitCost.equals(new Prisma.Decimal(dto.unitCost)))
  if (!matchesRequest) {
    throw new Error('Idempotency key has already been used for a different material movement')
  }
  return existing
}

export function reuseProductionOutput<T extends {
  manufacturingOrderId: string
  jobCardId: string | null
  productId: string
  warehouseId: string
  locationId: string | null
  quantity: Prisma.Decimal
  unit: string
  grossWeight: Prisma.Decimal
  netWeight: Prisma.Decimal
  fineWeight: Prisma.Decimal
  stoneWeight: Prisma.Decimal
  allocatedMaterialCost: Prisma.Decimal
  allocatedLabourCost: Prisma.Decimal
  allocatedOtherCost: Prisma.Decimal
  qcStatus: string
  barcode: string | null
  certificateNumber: string | null
  notes: string | null
}>(existing: T, dto: CreateProductionOutputDto): T {
  const matchesRequest =
    existing.manufacturingOrderId === dto.manufacturingOrderId &&
    existing.jobCardId === (dto.jobCardId ?? null) &&
    existing.productId === dto.productId &&
    existing.warehouseId === dto.warehouseId &&
    existing.locationId === (dto.locationId ?? null) &&
    existing.quantity.equals(new Prisma.Decimal(dto.quantity)) &&
    existing.unit === (dto.unit ?? 'PIECE') &&
    existing.grossWeight.equals(new Prisma.Decimal(dto.grossWeight)) &&
    existing.netWeight.equals(new Prisma.Decimal(dto.netWeight)) &&
    (dto.fineWeight === undefined || existing.fineWeight.equals(new Prisma.Decimal(dto.fineWeight))) &&
    (dto.stoneWeight === undefined || existing.stoneWeight.equals(new Prisma.Decimal(dto.stoneWeight))) &&
    (dto.allocatedMaterialCost === undefined || existing.allocatedMaterialCost.equals(new Prisma.Decimal(dto.allocatedMaterialCost))) &&
    (dto.allocatedLabourCost === undefined || existing.allocatedLabourCost.equals(new Prisma.Decimal(dto.allocatedLabourCost))) &&
    (dto.allocatedOtherCost === undefined || existing.allocatedOtherCost.equals(new Prisma.Decimal(dto.allocatedOtherCost))) &&
    (dto.barcode === undefined || existing.barcode === (dto.barcode ?? null)) &&
    (dto.certificateNumber === undefined || existing.certificateNumber === (dto.certificateNumber ?? null)) &&
    (dto.notes === undefined || existing.notes === (dto.notes ?? null))
  if (!matchesRequest) {
    throw new Error('Idempotency key has already been used for a different production output')
  }
  return existing
}

export function reuseWastageRecovery<T extends {
  idempotencyKey: string | null
  companyId: string
  manufacturingOrderId: string
  productId: string | null
  warehouseId: string | null
  itemType: string
  metalType: string | null
  purity: string | null
  grossWeight: Prisma.Decimal
  netWeight: Prisma.Decimal
  fineWeight: Prisma.Decimal
  expectedRecoveryWeight: Prisma.Decimal
  actualRecoveryWeight: Prisma.Decimal
  estimatedValue: Prisma.Decimal
  notes: string | null
}>(existing: T, companyId: string, dto: CreateWastageRecoveryDto): T {
  const fineWeight = dto.fineWeight ?? dto.netWeight
  const matchesRequest =
    existing.idempotencyKey === dto.idempotencyKey &&
    existing.companyId === companyId &&
    existing.manufacturingOrderId === dto.manufacturingOrderId &&
    existing.productId === dto.productId &&
    existing.warehouseId === dto.warehouseId &&
    existing.itemType === dto.itemType &&
    existing.metalType === (dto.metalType ?? null) &&
    existing.purity === (dto.purity ?? null) &&
    existing.grossWeight.equals(new Prisma.Decimal(dto.grossWeight)) &&
    existing.netWeight.equals(new Prisma.Decimal(dto.netWeight)) &&
    existing.fineWeight.equals(new Prisma.Decimal(fineWeight)) &&
    existing.expectedRecoveryWeight.equals(new Prisma.Decimal(dto.expectedRecoveryWeight ?? fineWeight)) &&
    existing.actualRecoveryWeight.equals(new Prisma.Decimal(dto.actualRecoveryWeight ?? fineWeight)) &&
    (dto.estimatedValue === undefined || existing.estimatedValue.equals(new Prisma.Decimal(dto.estimatedValue))) &&
    existing.notes === (dto.notes ?? null)
  if (!matchesRequest) {
    throw new Error('Idempotency key has already been used for a different wastage recovery')
  }
  return existing
}

export class ManufacturingRepository {
  // ==========================================
  // 1. BILL OF MATERIALS (BOM)
  // ==========================================

  async createBom(dto: CreateBomDto, companyId: string, branchId?: string | undefined) {
    if (dto.productId) {
      await prisma.product.findFirstOrThrow({
        where: { id: dto.productId, OR: [{ companyId }, { companyId: null }] },
        select: { id: true },
      })
    }
    const targetUnitUpper = (dto.targetUnit || 'PIECE').toUpperCase()
    if (['PIECE', 'PCS', 'PIECES', 'NOS', 'ITEM'].includes(targetUnitUpper)) {
      const tq = dto.targetQuantity ?? 1
      if (!Number.isInteger(tq) || tq < 1) {
        throw new Error('When Target Unit is PIECE, Target Quantity must be a positive whole integer (minimum 1)')
      }
    }
    for (const item of dto.items) {
      if (item.quantity !== undefined && (!Number.isInteger(item.quantity) || item.quantity < 1)) {
        throw new Error('BOM material item quantity must be a positive whole integer (minimum 1)')
      }
      if (item.productId) {
        if (dto.productId && item.productId === dto.productId) {
          throw new Error('A finished jewellery product cannot be selected as its own raw material')
        }
        await prisma.product.findFirstOrThrow({
          where: { id: item.productId, OR: [{ companyId }, { companyId: null }] },
          select: { id: true },
        })
      }
      const isMetal = item.itemType?.toUpperCase() === 'METAL' || ['GOLD', 'SILVER', 'PLATINUM'].includes((item.metalType || '').toUpperCase())
      if (isMetal && (!item.purity || !item.purity.trim() || item.purity.trim().toUpperCase() === 'N/A')) {
        throw new Error('Purity is required for precious metal materials')
      }
    }
    const bomNumber = dto.bomNumber || `BOM-${Date.now().toString(36).toUpperCase()}`
    const targetQty = new Prisma.Decimal(dto.targetQuantity ?? 1)
    const metalWeight = new Prisma.Decimal(dto.estimatedMetalWeight ?? 0)
    const stoneWeight = new Prisma.Decimal(dto.estimatedStoneWeight ?? 0)
    const labourCost = new Prisma.Decimal(dto.estimatedLabourCost ?? 0)
    const otherCost = new Prisma.Decimal(dto.estimatedOtherCost ?? 0)

    let itemsCost = new Prisma.Decimal(0)
    const itemsData = (dto.items || []).map((item, idx) => {
      const isMetalItem = item.itemType?.toUpperCase() === 'METAL' || ['GOLD', 'SILVER', 'PLATINUM'].includes((item.metalType || '').toUpperCase())
      const resolvedItemType = isMetalItem ? 'METAL' : item.itemType
      const resolvedMetalType = item.metalType ?? (isMetalItem ? 'GOLD' : null)
      const itemCost = new Prisma.Decimal(item.estimatedCost ?? 0)
      itemsCost = itemsCost.add(itemCost)
      return {
        itemType: resolvedItemType,
        productId: item.productId ?? null,
        metalType: resolvedMetalType,
        purity: item.purity ?? null,
        stoneType: item.stoneType ?? null,
        description: item.description ?? null,
        quantity: new Prisma.Decimal(item.quantity ?? 1),
        unit: item.unit ?? 'PIECE',
        expectedWeight: new Prisma.Decimal(item.expectedWeight ?? 0),
        wastagePercent: new Prisma.Decimal(item.wastagePercent ?? 0),
        expectedRecoveryPercent: new Prisma.Decimal(item.expectedRecoveryPercent ?? 0),
        estimatedCost: itemCost,
        sequence: item.sequence ?? idx + 1,
      }
    })

    const totalCost = itemsCost.add(labourCost).add(otherCost)

    let bomName = (dto.name || '').trim()
    if (!bomName && dto.productId) {
      const prod = await prisma.product.findFirst({
        where: { id: dto.productId, OR: [{ companyId }, { companyId: null }] },
        select: { name: true },
      })
      if (prod?.name) {
        bomName = `BOM - ${prod.name.trim()}`
      }
    }
    if (!bomName) {
      bomName = `BOM - ${bomNumber}`
    }

    return prisma.billOfMaterial.create({
      data: {
        bomNumber,
        name: bomName,
        description: dto.description ?? null,
        companyId,
        branchId: branchId || null,
        productId: dto.productId ?? null,
        version: dto.version ?? 1,
        isActive: true,
        targetQuantity: targetQty,
        targetUnit: dto.targetUnit ?? 'PIECE',
        estimatedMetalWeight: metalWeight,
        estimatedStoneWeight: stoneWeight,
        estimatedLabourCost: labourCost,
        estimatedOtherCost: otherCost,
        estimatedTotalCost: totalCost,
        notes: dto.notes ?? null,
        items: {
          create: itemsData,
        },
      },
      include: {
        items: true,
        product: true,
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
        cadModel: {
          select: {
            id: true,
            cadNumber: true,
            name: true,
            version: true,
            status: true,
            previewUrl: true,
          },
        },
      },
    })
  }

  async findBoms(scope: ScopeOptions, query?: { productId?: string | undefined; isActive?: boolean | undefined }) {
    return prisma.billOfMaterial.findMany({
      where: {
        companyId: scope.companyId,
        ...(scope.branchId && { branchId: scope.branchId }),
        ...(query?.productId && { productId: query.productId }),
        ...(query?.isActive !== undefined && { isActive: query.isActive }),
      },
      include: {
        items: true,
        product: true,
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
        cadModel: {
          select: {
            id: true,
            cadNumber: true,
            name: true,
            version: true,
            status: true,
            previewUrl: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findBomById(id: string, companyId: string, branchId?: string | undefined) {
    return prisma.billOfMaterial.findFirstOrThrow({
      where: { id, companyId, ...(branchId && { branchId }) },
      include: {
        items: true,
        product: true,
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
        cadModel: {
          select: {
            id: true,
            cadNumber: true,
            name: true,
            version: true,
            status: true,
            previewUrl: true,
          },
        },
      },
    })
  }

  async updateBom(id: string, dto: UpdateBomDto, companyId: string, branchId?: string | undefined) {
    return prisma.$transaction(async (tx) => {
      if (dto.productId) {
        await tx.product.findFirstOrThrow({
          where: { id: dto.productId, OR: [{ companyId }, { companyId: null }] },
          select: { id: true },
        })
      }
      for (const item of dto.items ?? []) {
        if (item.quantity !== undefined && (!Number.isInteger(item.quantity) || item.quantity < 1)) {
          throw new Error('BOM material item quantity must be a positive whole integer (minimum 1)')
        }
        if (item.productId) {
          await tx.product.findFirstOrThrow({
            where: { id: item.productId, OR: [{ companyId }, { companyId: null }] },
            select: { id: true },
          })
        }
      }
      const existing = await tx.billOfMaterial.findFirstOrThrow({
        where: { id, companyId, ...(branchId && { branchId }) },
      })

      if (dto.targetQuantity !== undefined) {
        const targetUnitUpper = (dto.targetUnit || existing.targetUnit || 'PIECE').toUpperCase()
        if (['PIECE', 'PCS', 'PIECES', 'NOS', 'ITEM'].includes(targetUnitUpper)) {
          if (!Number.isInteger(dto.targetQuantity) || dto.targetQuantity < 1) {
            throw new Error('When Target Unit is PIECE, Target Quantity must be a positive whole integer (minimum 1)')
          }
        }
      }

      if (dto.items && dto.items.length > 0) {
        await tx.billOfMaterialItem.deleteMany({
          where: { bomId: id },
        })

        let itemsCost = new Prisma.Decimal(0)
        const itemsData = dto.items.map((item, idx) => {
          const itemCost = new Prisma.Decimal(item.estimatedCost ?? 0)
          itemsCost = itemsCost.add(itemCost)
          return {
            bomId: id,
            itemType: item.itemType,
            productId: item.productId ?? null,
            metalType: item.metalType ?? null,
            purity: item.purity ?? null,
            stoneType: item.stoneType ?? null,
            description: item.description ?? null,
            quantity: new Prisma.Decimal(item.quantity ?? 1),
            unit: item.unit ?? 'PIECE',
            expectedWeight: new Prisma.Decimal(item.expectedWeight ?? 0),
            wastagePercent: new Prisma.Decimal(item.wastagePercent ?? 0),
            expectedRecoveryPercent: new Prisma.Decimal(item.expectedRecoveryPercent ?? 0),
            estimatedCost: itemCost,
            sequence: item.sequence ?? idx + 1,
          }
        })

        await tx.billOfMaterialItem.createMany({
          data: itemsData,
        })
      }

      return tx.billOfMaterial.update({
        where: { id },
        data: {
          name: dto.name ?? existing.name,
          description: dto.description !== undefined ? dto.description : existing.description,
          productId: dto.productId !== undefined ? dto.productId : existing.productId,
          version: dto.version ?? existing.version,
          isActive: dto.isActive !== undefined ? dto.isActive : existing.isActive,
          targetQuantity: dto.targetQuantity ? new Prisma.Decimal(dto.targetQuantity) : existing.targetQuantity,
          targetUnit: dto.targetUnit ?? existing.targetUnit,
          estimatedMetalWeight: dto.estimatedMetalWeight !== undefined ? new Prisma.Decimal(dto.estimatedMetalWeight) : existing.estimatedMetalWeight,
          estimatedStoneWeight: dto.estimatedStoneWeight !== undefined ? new Prisma.Decimal(dto.estimatedStoneWeight) : existing.estimatedStoneWeight,
          estimatedLabourCost: dto.estimatedLabourCost !== undefined ? new Prisma.Decimal(dto.estimatedLabourCost) : existing.estimatedLabourCost,
          estimatedOtherCost: dto.estimatedOtherCost !== undefined ? new Prisma.Decimal(dto.estimatedOtherCost) : existing.estimatedOtherCost,
          notes: dto.notes !== undefined ? dto.notes : existing.notes,
        },
        include: {
          items: true,
          product: true,
        },
      })
    })
  }

  async deleteBom(id: string, companyId: string, branchId?: string | undefined) {
    const result = await prisma.billOfMaterial.deleteMany({
      where: { id, companyId, ...(branchId && { branchId }) },
    })
    if (result.count !== 1) throw new Error('BOM not found in the authorized company and branch')
    return null
  }

  // ==========================================
  // 2. MANUFACTURING ORDER
  // ==========================================

  async createManufacturingOrder(
    dto: CreateManufacturingOrderDto,
    companyId: string,
    branchId?: string | undefined,
    userId?: string | undefined
  ) {
    let orderBranchId = branchId
    const resolveBranch = (resourceBranchId: string | null) => {
      if (orderBranchId && resourceBranchId && orderBranchId !== resourceBranchId) {
        throw new Error('Manufacturing order references must belong to the selected branch')
      }
      if (!orderBranchId && resourceBranchId) orderBranchId = resourceBranchId
    }
    let resolvedBom: any = null
    if (dto.bomId) {
      resolvedBom = await prisma.billOfMaterial.findFirstOrThrow({
        where: { id: dto.bomId, companyId },
        include: { items: true },
      })
      resolveBranch(resolvedBom.branchId)
    }
    if (dto.productId) {
      await prisma.product.findFirstOrThrow({
        where: { id: dto.productId, OR: [{ companyId }, { companyId: null }] },
        select: { id: true },
      })
    }
    if (dto.employeeId) {
      await prisma.employee.findFirstOrThrow({
        where: {
          id: dto.employeeId,
          companyId,
          ...(orderBranchId && { OR: [{ branchId: orderBranchId }, { branchId: null }] }),
        },
        select: { id: true },
      })
    }
    const allSourceWarehouseIds = Array.from(new Set([
      ...(dto.sourceWarehouseIds || []),
      ...(dto.sourceWarehouseId ? [dto.sourceWarehouseId] : []),
    ]))

    for (const warehouseId of [...allSourceWarehouseIds, dto.targetWarehouseId].filter((id): id is string => Boolean(id))) {
      const warehouse = await prisma.warehouse.findFirstOrThrow({
        where: { id: warehouseId, companyId },
        select: { branchId: true },
      })
      if (orderBranchId && warehouse.branchId && warehouse.branchId !== orderBranchId) {
        throw new Error('Warehouse must belong to the selected manufacturing branch')
      }
      resolveBranch(warehouse.branchId)
    }
    for (const material of dto.materials ?? []) {
      if (material.productId) {
        await prisma.product.findFirstOrThrow({
          where: { id: material.productId, OR: [{ companyId }, { companyId: null }] },
          select: { id: true },
        })
      }
      if (material.inventoryItemId) {
        const inventoryItem = await prisma.inventoryItem.findFirstOrThrow({
          where: { id: material.inventoryItemId, companyId },
          select: { branchId: true, productId: true },
        })
        if (orderBranchId && inventoryItem.branchId && inventoryItem.branchId !== orderBranchId) {
          throw new Error('Planned inventory item must belong to the selected manufacturing branch')
        }
        resolveBranch(inventoryItem.branchId)
        if (material.productId && inventoryItem.productId && material.productId !== inventoryItem.productId) {
          throw new Error('Planned inventory item does not match the selected product')
        }
      }
    }
    const orderNumber = dto.orderNumber || `MO-${Date.now().toString(36).toUpperCase()}`
    const qty = new Prisma.Decimal(dto.quantity)
    const targetWt = new Prisma.Decimal(dto.targetWeight)

    let materialsData: Array<{
      itemType: string
      productId: string | null
      inventoryItemId: string | null
      description: string | null
      purity: string | null
      unit: string
      plannedQuantity: Prisma.Decimal
      plannedWeight: Prisma.Decimal
      unitCost: Prisma.Decimal
      totalCost: Prisma.Decimal
    }> = []

    if (dto.materials && dto.materials.length > 0) {
      materialsData = dto.materials.map((m) => {
        const uCost = new Prisma.Decimal(m.unitCost ?? 0)
        const pWt = new Prisma.Decimal(m.plannedWeight)
        const isPrecious = m.itemType?.toUpperCase() === 'METAL' ||
          ['GOLD', 'SILVER', 'PLATINUM'].includes((m.description || '').toUpperCase()) ||
          Boolean(m.purity && !m.purity.startsWith('N/A'))
        return {
          itemType: isPrecious ? 'METAL' : m.itemType,
          productId: m.productId ?? null,
          inventoryItemId: m.inventoryItemId ?? null,
          description: m.description ?? null,
          purity: m.purity ?? null,
          unit: m.unit ?? 'GRAM',
          plannedQuantity: new Prisma.Decimal(m.plannedQuantity ?? 1),
          plannedWeight: pWt,
          unitCost: uCost,
          totalCost: pWt.mul(uCost),
        }
      })
    } else if (resolvedBom && resolvedBom.items.length > 0) {
      materialsData = resolvedBom.items.map((bItem: any) => {
        const ratio = qty.div(resolvedBom.targetQuantity)
        const pWt = bItem.expectedWeight.mul(ratio)
        const pQty = bItem.quantity.mul(ratio)
        const isPrecious = bItem.itemType?.toUpperCase() === 'METAL' ||
          ['GOLD', 'SILVER', 'PLATINUM'].includes((bItem.metalType || '').toUpperCase()) ||
          Boolean(bItem.purity && !bItem.purity.startsWith('N/A'))
        return {
          itemType: isPrecious ? 'METAL' : bItem.itemType,
          productId: bItem.productId,
          inventoryItemId: null,
          description: bItem.description,
          purity: bItem.purity,
          unit: bItem.unit,
          plannedQuantity: pQty,
          plannedWeight: pWt,
          unitCost: bItem.estimatedCost,
          totalCost: bItem.estimatedCost.mul(pQty),
        }
      })
    }

    const inheritedProductId = dto.productId ?? resolvedBom?.productId ?? null

    const primarySourceWarehouseId = dto.sourceWarehouseId || allSourceWarehouseIds[0] || null
    const labourRateNum = typeof dto.labourRate === 'number' && Number.isFinite(dto.labourRate) ? dto.labourRate : 0
    const labourRateDec = new Prisma.Decimal(labourRateNum)
    const estimatedLabourCost = qty.mul(labourRateDec)

    const notesWithBespoke = serializeOrderBespokeNotes(dto.notes, {
      designDescription: dto.designDescription,
      customerRequirements: dto.customerRequirements,
      specialDesignInstructions: dto.specialDesignInstructions,
      referenceNotes: dto.referenceNotes,
      references: dto.references,
      sourceWarehouseIds: allSourceWarehouseIds,
      labourRate: labourRateNum,
    })

    const created = await prisma.manufacturingOrder.create({
      data: {
        orderNumber,
        orderType: dto.orderType ?? (dto.salesOrderId ? 'CUSTOMER_ORDER' : 'STOCK'),
        customerId: dto.customerId ?? null,
        salesOrderId: dto.salesOrderId ?? null,
        salesOrderItemId: dto.salesOrderItemId ?? null,
        companyId,
        branchId: orderBranchId || null,
        bomId: dto.bomId ?? null,
        productId: inheritedProductId,
        designId: dto.designId ?? resolvedBom?.designId ?? null,
        cadModelId: dto.cadModelId ?? resolvedBom?.cadModelId ?? null,
        sourceWarehouseId: primarySourceWarehouseId,
        targetWarehouseId: dto.targetWarehouseId ?? null,
        quantity: qty,
        targetWeight: targetWt,
        totalLabourCost: estimatedLabourCost,
        priority: dto.priority ?? 'MEDIUM',
        status: 'DRAFT',
        plannedStartDate: dto.plannedStartDate ? new Date(dto.plannedStartDate) : null,
        plannedEndDate: dto.plannedEndDate ? new Date(dto.plannedEndDate) : null,
        notes: notesWithBespoke,
        createdById: userId ?? null,
        materials: {
          create: materialsData,
        },
        ...(dto.employeeId || dto.karigarId ? {
          jobCards: {
            create: [{
              jobCardNumber: `JC-${Date.now().toString(36).toUpperCase()}`,
              companyId,
              branchId: orderBranchId || null,
              customerId: dto.customerId ?? null,
              salesOrderId: dto.salesOrderId ?? null,
              productId: inheritedProductId,
              designId: dto.designId ?? resolvedBom?.designId ?? null,
              cadModelId: dto.cadModelId ?? resolvedBom?.cadModelId ?? null,
              ...(dto.employeeId ? { employeeId: dto.employeeId } : {}),
              ...(dto.karigarId ? { karigarId: dto.karigarId } : {}),
              operation: 'Casting',
              priority: dto.priority ?? 'MEDIUM',
              sequence: 1,
              plannedQuantity: qty,
              labourRate: labourRateDec,
              labourCost: qty.mul(labourRateDec),
              status: 'ASSIGNED',
            }],
          },
        } : {}),
      },
      include: {
        materials: true,
        jobCards: {
          include: {
            employee: true,
            karigar: true,
          },
        },
        bom: true,
        product: true,
        sourceWarehouse: true,
        targetWarehouse: true,
        customer: { select: { id: true, firstName: true, lastName: true, mobile: true, email: true } },
        salesOrder: { select: { id: true, orderNumber: true, status: true, expectedDeliveryDate: true } },
        salesOrderItem: true,
      },
    })

    if (dto.salesOrderId) {
      await syncSalesOrderStatusFromManufacturing(dto.salesOrderId)
    }

    return enrichOrderWithBespokeData(created)
  }

  async findManufacturingOrders(
    scope: ScopeOptions,
    query?: {
      status?: string | undefined
      priority?: string | undefined
      productId?: string | undefined
      orderType?: string | undefined
      salesOrderId?: string | undefined
      customerId?: string | undefined
    }
  ) {
    const orders = await prisma.manufacturingOrder.findMany({
      where: {
        companyId: scope.companyId,
        ...(scope.branchId ? { OR: [{ branchId: scope.branchId }, { branchId: null }] } : {}),
        ...(query?.status && { status: query.status }),
        ...(query?.priority && { priority: query.priority }),
        ...(query?.productId && { productId: query.productId }),
        ...(query?.orderType && { orderType: query.orderType }),
        ...(query?.salesOrderId && { salesOrderId: query.salesOrderId }),
        ...(query?.customerId && { customerId: query.customerId }),
      },
      include: {
        materials: true,
        jobCards: {
          include: {
            employee: true,
            karigar: true,
          },
        },
        materialTransactions: {
          include: {
            warehouse: true,
            inventoryItem: true,
            jobCard: { include: { employee: true, karigar: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
        workOrders: true,
        productionOutputs: true,
        wastageRecoveries: true,
        product: true,
        bom: true,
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
        cadModel: {
          select: {
            id: true,
            cadNumber: true,
            name: true,
            version: true,
            status: true,
            previewUrl: true,
          },
        },
        sourceWarehouse: true,
        targetWarehouse: true,
        customer: { select: { id: true, firstName: true, lastName: true, mobile: true, email: true } },
        salesOrder: { select: { id: true, orderNumber: true, status: true, expectedDeliveryDate: true } },
        salesOrderItem: true,
      },
      orderBy: { createdAt: 'desc' },
    })
    return orders.map(enrichOrderWithBespokeData)
  }

  async findManufacturingOrderById(id: string, companyId: string, branchId?: string | undefined, operation?: string | undefined) {
    const order = await prisma.manufacturingOrder.findFirstOrThrow({
      where: { id, companyId, ...(branchId && { OR: [{ branchId }, { branchId: null }] }) },
      include: {
        materials: {
          include: {
            product: true,
            inventoryItem: true,
            transactions: true,
          },
        },
        jobCards: {
          include: {
            employee: true,
            karigar: true,
            department: true,
            workOrders: true,
            transactions: true,
          },
        },
        workOrders: {
          include: {
            employee: true,
          },
        },
        productionOutputs: {
          include: {
            product: true,
            inventoryItem: true,
            warehouse: true,
          },
        },
        wastageRecoveries: true,
        materialTransactions: {
          include: {
            warehouse: true,
            inventoryItem: true,
          },
        },
        product: true,
        bom: {
          include: {
            items: true,
            design: true,
            cadModel: true,
          },
        },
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
        cadModel: {
          select: {
            id: true,
            cadNumber: true,
            name: true,
            version: true,
            status: true,
            previewUrl: true,
          },
        },
        sourceWarehouse: true,
        targetWarehouse: true,
        customer: { select: { id: true, firstName: true, lastName: true, mobile: true, email: true } },
        salesOrder: { select: { id: true, orderNumber: true, status: true, expectedDeliveryDate: true } },
        salesOrderItem: true,
      },
    })
    const enriched = enrichOrderWithBespokeData(order)
    const activeCards = (order.jobCards || []).filter(jc => !['CANCELLED', 'REJECTED'].includes(jc.status))
    const orderQty = Number(order.quantity || 0)

    let totalAssignedActiveJobCardQuantity = enriched.totalAssignedActiveJobCardQuantity ?? 0
    let remainingUnassignedQuantity = enriched.remainingUnassignedQuantity ?? orderQty

    if (operation) {
      const targetOp = operation.trim().toLowerCase()
      const opCards = activeCards.filter(jc => (jc.operation || '').trim().toLowerCase() === targetOp)
      totalAssignedActiveJobCardQuantity = opCards.reduce((sum, jc) => sum + Number(jc.plannedQuantity || 0), 0)
      remainingUnassignedQuantity = Math.max(0, Number((orderQty - totalAssignedActiveJobCardQuantity).toFixed(4)))
    }

    return {
      ...enriched,
      totalAssignedActiveJobCardQuantity,
      remainingUnassignedQuantity,
      operationAllocations: enriched.operationAllocations,
    }
  }

  async updateManufacturingOrderStatus(id: string, newStatus: string, companyId: string, userId?: string | undefined, branchId?: string | undefined) {
    const order = await prisma.manufacturingOrder.findFirstOrThrow({
      where: { id, companyId, ...(branchId && { OR: [{ branchId }, { branchId: null }] }) },
    })

    const updateData: Prisma.ManufacturingOrderUpdateInput = {
      status: newStatus,
    }

    if (newStatus === 'APPROVED') {
      updateData.approvedById = userId ?? null
      updateData.approvedAt = new Date()
    } else if (newStatus === 'IN_PROGRESS') {
      if (!['APPROVED', 'ON_HOLD'].includes(order.status)) {
        throw new Error(`Cannot start order with status ${order.status}. Must be APPROVED or ON_HOLD.`)
      }
      if (!order.actualStartDate) updateData.actualStartDate = new Date()
    } else if (newStatus === 'COMPLETED' && !order.actualEndDate) {
      updateData.actualEndDate = new Date()
    }

    const updated = await prisma.manufacturingOrder.update({
      where: { id },
      data: updateData,
      include: {
        materials: true,
        jobCards: {
          include: {
            employee: true,
            karigar: true,
          },
        },
        product: true,
        customer: { select: { id: true, firstName: true, lastName: true, mobile: true, email: true } },
        salesOrder: { select: { id: true, orderNumber: true, status: true, expectedDeliveryDate: true } },
        salesOrderItem: true,
      },
    })

    if (order.salesOrderId) {
      await syncSalesOrderStatusFromManufacturing(order.salesOrderId)
    }

    return updated
  }

  async cancelManufacturingOrder(id: string, companyId: string, userId?: string | undefined, branchId?: string | undefined) {
    return prisma.$transaction(async (tx) => {
      const order = await tx.manufacturingOrder.findFirstOrThrow({
        where: { id, companyId, ...(branchId && { branchId }) },
        include: {
          jobCards: true,
          productionOutputs: true,
          materialTransactions: true,
        },
      })

      if (order.status === 'COMPLETED') {
        throw new Error('Cannot cancel a completed manufacturing order')
      }
      if (order.status === 'CANCELLED') {
        throw new Error('Manufacturing order is already cancelled')
      }
      if (order.productionOutputs && order.productionOutputs.some(o => o.qcStatus !== 'REJECTED')) {
        throw new Error('Cannot cancel order: finished goods production output has already been recorded and posted to inventory. Reverse production output first.')
      }

      const totalIssuedGross = (order.materialTransactions ?? [])
        .filter(t => t.transactionType === 'PRODUCTION_ISSUE')
        .reduce((sum, t) => sum.add(new Prisma.Decimal(t.grossWeight)), new Prisma.Decimal(0))
      const totalReturnedGross = (order.materialTransactions ?? [])
        .filter(t => t.transactionType === 'PRODUCTION_RETURN')
        .reduce((sum, t) => sum.add(new Prisma.Decimal(t.grossWeight)), new Prisma.Decimal(0))
      const netIssued = totalIssuedGross.sub(totalReturnedGross)
      if (netIssued.greaterThan(new Prisma.Decimal(0.001))) {
        throw new Error(`Cannot cancel manufacturing order with outstanding issued metal (${netIssued.toString()}g). Return all issued metal to vault before cancelling.`)
      }

      // Atomically cancel open job cards
      await tx.jobCard.updateMany({
        where: {
          manufacturingOrderId: order.id,
          status: { in: ['PENDING', 'ASSIGNED', 'IN_PROGRESS'] },
        },
        data: {
          status: 'CANCELLED',
        },
      })

      const cancelledMO = await tx.manufacturingOrder.update({
        where: { id: order.id },
        data: {
          status: 'CANCELLED',
        },
        include: {
          materials: true,
          jobCards: {
            include: {
              employee: true,
              karigar: true,
            },
          },
          product: true,
          customer: { select: { id: true, firstName: true, lastName: true, mobile: true, email: true } },
          salesOrder: { select: { id: true, orderNumber: true, status: true, expectedDeliveryDate: true } },
          salesOrderItem: true,
        },
      })

      if (order.salesOrderId) {
        await syncSalesOrderStatusFromManufacturing(order.salesOrderId, tx)
      }

      return cancelledMO
    })
  }

  async updateManufacturingOrder(id: string, dto: UpdateManufacturingOrderDto, companyId: string, branchId?: string | undefined) {
    const existing = await prisma.manufacturingOrder.findFirstOrThrow({
      where: { id, companyId, ...(branchId && { branchId }) },
    })
    if (dto.bomId) {
      const bom = await prisma.billOfMaterial.findFirstOrThrow({
        where: { id: dto.bomId, companyId },
        select: { branchId: true },
      })
      if (bom.branchId && existing.branchId && bom.branchId !== existing.branchId) {
        throw new Error('BOM must belong to the production order branch')
      }
      if (bom.branchId && !existing.branchId) {
        throw new Error('A branch-specific BOM cannot be assigned to an unassigned production order')
      }
    }
    if (dto.productId) {
      await prisma.product.findFirstOrThrow({
        where: { id: dto.productId, OR: [{ companyId }, { companyId: null }] },
        select: { id: true },
      })
    }
    const updatedSourceWarehouseIds = dto.sourceWarehouseIds !== undefined
      ? dto.sourceWarehouseIds
      : dto.sourceWarehouseId ? [dto.sourceWarehouseId] : undefined

    if (updatedSourceWarehouseIds) {
      for (const warehouseId of updatedSourceWarehouseIds) {
        const warehouse = await prisma.warehouse.findFirstOrThrow({
          where: { id: warehouseId, companyId },
          select: { branchId: true },
        })
        if (warehouse.branchId && existing.branchId && warehouse.branchId !== existing.branchId) {
          throw new Error('Warehouse must belong to the production order branch')
        }
      }
    }

    for (const warehouseId of [dto.sourceWarehouseId, dto.targetWarehouseId].filter((value): value is string => Boolean(value))) {
      const warehouse = await prisma.warehouse.findFirstOrThrow({
        where: { id: warehouseId, companyId },
        select: { branchId: true },
      })
      if (warehouse.branchId && existing.branchId && warehouse.branchId !== existing.branchId) {
        throw new Error('Warehouse must belong to the production order branch')
      }
    }

    let updatedNotes: string | null = existing.notes
    if (
      dto.notes !== undefined ||
      dto.designDescription !== undefined ||
      dto.customerRequirements !== undefined ||
      dto.specialDesignInstructions !== undefined ||
      dto.referenceNotes !== undefined ||
      dto.references !== undefined ||
      dto.sourceWarehouseIds !== undefined ||
      dto.labourRate !== undefined
    ) {
      const existingBespoke = parseOrderBespokeNotes(existing.notes)
      const mergedBespoke: BespokeOrderMetadata = {
        designDescription: dto.designDescription !== undefined ? dto.designDescription : existingBespoke.designDescription,
        customerRequirements: dto.customerRequirements !== undefined ? dto.customerRequirements : existingBespoke.customerRequirements,
        specialDesignInstructions: dto.specialDesignInstructions !== undefined ? dto.specialDesignInstructions : existingBespoke.specialDesignInstructions,
        referenceNotes: dto.referenceNotes !== undefined ? dto.referenceNotes : existingBespoke.referenceNotes,
        references: dto.references !== undefined ? dto.references : existingBespoke.references,
        sourceWarehouseIds: dto.sourceWarehouseIds !== undefined ? dto.sourceWarehouseIds : existingBespoke.sourceWarehouseIds,
        labourRate: dto.labourRate !== undefined ? dto.labourRate : existingBespoke.labourRate,
      }
      const baseNotes = dto.notes !== undefined ? dto.notes : (existing.notes?.replace(/\n?<!--BESPOKE_METADATA:.*?-->/g, '').trim() || null)
      updatedNotes = serializeOrderBespokeNotes(baseNotes, mergedBespoke)
    }

    const newQty = dto.quantity ? new Prisma.Decimal(dto.quantity) : existing.quantity
    let updatedTotalLabourCost = existing.totalLabourCost
    if (dto.labourRate !== undefined) {
      updatedTotalLabourCost = newQty.mul(new Prisma.Decimal(dto.labourRate))
    } else if (dto.quantity !== undefined && Number(existing.quantity) > 0) {
      const existingRate = existing.totalLabourCost.div(existing.quantity)
      updatedTotalLabourCost = newQty.mul(existingRate)
    }

    let finalSourceWarehouseId: string | null = existing.sourceWarehouseId ?? null
    if (dto.sourceWarehouseId !== undefined) {
      finalSourceWarehouseId = dto.sourceWarehouseId || null
    } else if (dto.sourceWarehouseIds && dto.sourceWarehouseIds.length > 0 && dto.sourceWarehouseIds[0]) {
      finalSourceWarehouseId = dto.sourceWarehouseIds[0]
    }

    const updated = await prisma.manufacturingOrder.update({
      where: { id },
      data: {
        bomId: dto.bomId !== undefined ? dto.bomId : existing.bomId,
        productId: dto.productId !== undefined ? dto.productId : existing.productId,
        sourceWarehouseId: finalSourceWarehouseId,
        targetWarehouseId: dto.targetWarehouseId !== undefined ? dto.targetWarehouseId : existing.targetWarehouseId,
        quantity: newQty,
        targetWeight: dto.targetWeight ? new Prisma.Decimal(dto.targetWeight) : existing.targetWeight,
        totalLabourCost: updatedTotalLabourCost,
        priority: dto.priority ?? existing.priority,
        plannedStartDate: dto.plannedStartDate !== undefined ? (dto.plannedStartDate ? new Date(dto.plannedStartDate) : null) : existing.plannedStartDate,
        plannedEndDate: dto.plannedEndDate !== undefined ? (dto.plannedEndDate ? new Date(dto.plannedEndDate) : null) : existing.plannedEndDate,
        notes: updatedNotes,
      },
      include: {
        materials: true,
        product: true,
      },
    })

    return enrichOrderWithBespokeData(updated)
  }

  // ==========================================
  // 3. MATERIAL ISSUE & RETURN
  // ==========================================

  async issueMaterial(
    orderId: string | null | undefined,
    dto: IssueMaterialDto,
    companyId: string,
    branchId?: string | undefined,
    userId?: string | undefined
  ) {
    try {
      return await prisma.$transaction(async (tx) => {
      const resolvedOrderId = (orderId && orderId !== 'direct' && orderId !== 'null') ? orderId : dto.manufacturingOrderId

      const previousMovement = await tx.manufacturingMaterialTransaction.findUnique({
        where: { idempotencyKey: dto.idempotencyKey },
      })
      if (previousMovement) {
        return reuseMaterialMovement(previousMovement, resolvedOrderId || 'direct', dto, 'PRODUCTION_ISSUE')
      }

      const order = resolvedOrderId
        ? await tx.manufacturingOrder.findFirstOrThrow({
            where: { id: resolvedOrderId, companyId, ...(branchId && { OR: [{ branchId }, { branchId: null }] }) },
          })
        : null

      if (order && order.status !== 'APPROVED' && order.status !== 'IN_PROGRESS') {
        throw new Error(`Cannot issue materials to an order with status ${order.status}. Order must be APPROVED or IN_PROGRESS.`)
      }

      const orderMaterial = (dto.orderMaterialId && order)
        ? await tx.manufacturingOrderMaterial.findFirstOrThrow({
          where: { id: dto.orderMaterialId, manufacturingOrderId: order.id },
        })
        : null

      const jobCard = dto.jobCardId
        ? await tx.jobCard.findFirstOrThrow({
          where: {
            id: dto.jobCardId,
            companyId,
            ...(order ? { manufacturingOrderId: order.id } : {}),
            ...(branchId && { OR: [{ branchId }, { branchId: null }] }),
          },
        })
        : null

      if (jobCard && !jobCard.karigarId && !jobCard.employeeId && !dto.karigarId) {
        throw new Error('Selected Job Card must be assigned to an artisan/karigar before raw metal can be issued.')
      }
      if (jobCard && (jobCard.status === 'COMPLETED' || jobCard.status === 'CANCELLED')) {
        throw new Error(`Cannot issue material to a job card with status ${jobCard.status}`)
      }
      if (!dto.inventoryItemId && !dto.productId) {
        throw new Error('An inventory item or product is required to update stock')
      }

      let itemProductId = dto.productId
      let sourceItem: any = null

      if (dto.inventoryItemId) {
        const item = await tx.inventoryItem.findFirst({
          where: { id: dto.inventoryItemId, companyId, ...(branchId && { OR: [{ branchId }, { branchId: null }] }) },
        })
        if (!item) {
          throw new Error('InventoryItem not found')
        }
        sourceItem = item
        if (item.status !== 'IN_STOCK') {
          throw new Error(`InventoryItem is not IN_STOCK (current status: ${item.status})`)
        }
        itemProductId = item.productId ?? itemProductId
      }

      const effectiveWarehouseId = sourceItem?.warehouseId || dto.warehouseId
      const warehouse = await tx.warehouse.findFirstOrThrow({
        where: { id: effectiveWarehouseId, companyId, ...(branchId && { OR: [{ branchId }, { branchId: null }] }) },
      })
      if (order?.branchId && warehouse.branchId && warehouse.branchId !== order.branchId) {
        throw new Error('Warehouse must belong to the production order branch')
      }

      const qty = new Prisma.Decimal(dto.quantity ?? 1)
      const grossWt = new Prisma.Decimal(dto.grossWeight)
      const netWt = dto.netWeight !== undefined ? new Prisma.Decimal(dto.netWeight) : grossWt
      const purityForCalc = sourceItem?.purity || orderMaterial?.purity || '22K (916)'
      const calculatedFine = new Prisma.Decimal(calculateFineWeight(netWt.toNumber(), purityForCalc))
      const fineWt = dto.fineWeight !== undefined ? new Prisma.Decimal(dto.fineWeight) : calculatedFine
      let unitCost = dto.unitCost !== undefined ? new Prisma.Decimal(dto.unitCost) : new Prisma.Decimal(0)
      let lineCost = grossWt.mul(unitCost)

      if (sourceItem) {
        if (order?.branchId && sourceItem.branchId && sourceItem.branchId !== order.branchId) {
          throw new Error('Inventory item must belong to the production order branch')
        }
        if (sourceItem.quantity.lessThan(qty)) {
          throw new Error(`Insufficient stock available: item quantity is ${sourceItem.quantity.toString()}, requested ${qty.toString()}`)
        }
        if (sourceItem.grossWeight.lessThan(grossWt)) {
          throw new Error(`Insufficient weight available: item weight is ${sourceItem.grossWeight.toString()}, requested ${grossWt.toString()}`)
        }
        if (sourceItem.netWeight.lessThan(netWt) || sourceItem.fineWeight.lessThan(fineWt)) {
          throw new Error('Requested net or fine weight exceeds the available inventory item weight')
        }

        const isPreciousMetalRequirement = Boolean(
          orderMaterial?.itemType === 'METAL' ||
          (orderMaterial as any)?.metalType ||
          (orderMaterial?.purity && !orderMaterial.purity.startsWith('N/A')) ||
          (orderMaterial?.description && /(gold|silver|platinum|bullion|metal)/i.test(orderMaterial.description))
        )
        if (!isPreciousMetalRequirement && orderMaterial?.productId && itemProductId && orderMaterial.productId !== itemProductId) {
          throw new Error('Inventory item does not match the production order material')
        }
        if (itemProductId) {
          await tx.product.findFirstOrThrow({
            where: { id: itemProductId, OR: [{ companyId }, { companyId: null }] },
          })
        }

        const newQty = sourceItem.quantity.sub(qty)
        const newGross = sourceItem.grossWeight.sub(grossWt)
        const newNet = sourceItem.netWeight.sub(netWt)
        const newFine = sourceItem.fineWeight.sub(fineWt)
        const isWeightBased = ['GRAM', 'GRAMS', 'G'].includes((sourceItem.unit ?? '').toUpperCase())
        const isExhausted = newGross.lessThanOrEqualTo(0.0001) || (!isWeightBased && newQty.lessThanOrEqualTo(0))
        const updatedStatus = isExhausted ? 'IN_PRODUCTION' : 'IN_STOCK'
        const updatedQty = isWeightBased ? (isExhausted ? new Prisma.Decimal(0) : sourceItem.quantity) : newQty

        const itemUpdate = await tx.inventoryItem.updateMany({
          where: {
            id: sourceItem.id,
            status: 'IN_STOCK',
            quantity: sourceItem.quantity,
            grossWeight: sourceItem.grossWeight,
            netWeight: sourceItem.netWeight,
            fineWeight: sourceItem.fineWeight,
          },
          data: {
            status: updatedStatus,
            quantity: updatedQty,
            grossWeight: newGross,
            netWeight: newNet,
            fineWeight: newFine,
          },
        })
        if (itemUpdate.count !== 1) {
          throw new Error('Inventory item changed while issuing material; refresh and retry')
        }
      }

      if (dto.unitCost === undefined) {
        if (sourceItem) {
          const inventoryValue = sourceItem.costPrice.mul(sourceItem.quantity)
          lineCost = sourceItem.unit.toUpperCase() === 'GRAM' && sourceItem.grossWeight.greaterThan(0)
            ? prorateCostByWeight(inventoryValue, sourceItem.grossWeight, grossWt)
            : sourceItem.costPrice.mul(qty)
        } else if (itemProductId) {
          const product = await tx.product.findFirstOrThrow({
            where: { id: itemProductId, OR: [{ companyId }, { companyId: null }] },
            select: { costPrice: true, unit: true },
          })
          lineCost = product.unit?.toUpperCase() === 'GRAM'
            ? product.costPrice.mul(grossWt)
            : product.costPrice.mul(qty)
        }
        unitCost = grossWt.greaterThan(0) ? lineCost.div(grossWt) : new Prisma.Decimal(0)
      }

      if (itemProductId) {
        await tx.product.findFirstOrThrow({
          where: { id: itemProductId, OR: [{ companyId }, { companyId: null }] },
        })
        const balance = await tx.stockBalance.findFirst({
          where: {
            companyId,
            warehouseId: effectiveWarehouseId,
            productId: itemProductId,
          },
        })

        if (balance) {
          await tx.stockBalance.update({
            where: { id: balance.id },
            data: {
              quantityOnHand: { decrement: Prisma.Decimal.min(balance.quantityOnHand, qty) },
              quantityAvailable: { decrement: Prisma.Decimal.min(balance.quantityAvailable, qty) },
              totalGrossWeight: { decrement: Prisma.Decimal.min(balance.totalGrossWeight, grossWt) },
              totalNetWeight: { decrement: Prisma.Decimal.min(balance.totalNetWeight, netWt) },
              totalFineWeight: { decrement: Prisma.Decimal.min(balance.totalFineWeight, fineWt) },
              lastMovementAt: new Date(),
            },
          })
        }
      }

      const movementNumber = `MOV-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
      const ledger = await tx.inventoryLedger.create({
        data: {
          movementNumber,
          companyId,
          branchId: branchId ?? order?.branchId ?? null,
          sourceWarehouseId: effectiveWarehouseId,
          sourceLocationId: dto.locationId ?? null,
          inventoryItemId: dto.inventoryItemId ?? null,
          productId: itemProductId ?? null,
          quantity: qty,
          unit: 'GRAM',
          grossWeight: grossWt,
          netWeight: netWt,
          fineWeight: fineWt,
          movementType: 'PRODUCTION_ISSUE',
          referenceType: order ? 'MANUFACTURING_ORDER' : 'STANDALONE_ISSUE',
          referenceId: order?.id ?? movementNumber,
          performedByUserId: userId ?? null,
          notes: dto.notes ?? null,
        },
      })

      const resolvedKarigarId = dto.karigarId || jobCard?.karigarId || null
      const transactionNumber = `MMTX-${Date.now().toString(36).toUpperCase()}`
      const materialTx = await tx.manufacturingMaterialTransaction.create({
        data: {
          transactionNumber,
          idempotencyKey: dto.idempotencyKey,
          companyId,
          branchId: branchId ?? order?.branchId ?? null,
          manufacturingOrderId: order?.id ?? null,
          orderMaterialId: dto.orderMaterialId ?? null,
          jobCardId: dto.jobCardId ?? null,
          productId: itemProductId ?? null,
          karigarId: resolvedKarigarId,
          inventoryItemId: dto.inventoryItemId ?? null,
          warehouseId: effectiveWarehouseId,
          locationId: dto.locationId ?? null,
          inventoryLedgerId: ledger.id,
          transactionType: 'PRODUCTION_ISSUE',
          quantity: qty,
          grossWeight: grossWt,
          netWeight: netWt,
          fineWeight: fineWt,
          unitCost,
          totalCost: lineCost,
          performedByUserId: userId ?? null,
          notes: dto.notes ?? null,
        },
      })

      // Precious metal ledger reference tracking
      const sourceProduct = itemProductId
        ? await tx.product.findFirst({ where: { id: itemProductId, OR: [{ companyId }, { companyId: null }] } })
        : null
      const resolvedMetal = (
        sourceProduct?.metalType ||
        sourceItem?.itemType ||
        (orderMaterial as any)?.metalType ||
        (orderMaterial?.itemType === 'METAL' ? 'GOLD' : null)
      )?.toUpperCase()

      if (resolvedMetal && ['GOLD', 'SILVER', 'PLATINUM'].includes(resolvedMetal)) {
        const resolvedPurity = (
          sourceProduct?.purity ||
          sourceItem?.purity ||
          orderMaterial?.purity ||
          '22K'
        ).toUpperCase()

        const companySuffix = companyId ? `-${companyId.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase()}` : ''
        const metalTxNo = await generateSequenceCode(
          tx,
          companyId,
          `MLREF${companySuffix}`,
          6,
          async (code) => !!(await tx.metalLedgerReference.findUnique({ where: { transactionNumber: code }, select: { id: true } }))
        )

        await tx.metalLedgerReference.create({
          data: {
            transactionNumber: metalTxNo,
            companyId,
            branchId: branchId ?? order?.branchId ?? null,
            transactionType: 'PRODUCTION_ISSUE',
            metalType: resolvedMetal,
            purity: resolvedPurity,
            debitWeight: netWt,
            creditWeight: new Prisma.Decimal(0),
            fineWeight: fineWt,
            referenceType: order ? 'MANUFACTURING_ORDER' : 'STANDALONE_ISSUE',
            referenceId: order?.id ?? transactionNumber,
            inventoryLedgerId: ledger.id,
            warehouseId: effectiveWarehouseId,
            notes: dto.notes ?? (order ? `Production Issue for MO ${order.orderNumber}` : `Direct Material Issue ${transactionNumber}`),
          },
        })
      }

      // Diamond and Gemstone stone ledger reference tracking
      const resolvedStone = (
        sourceItem?.itemType === 'DIAMOND' || (orderMaterial as any)?.stoneType === 'DIAMOND' || orderMaterial?.itemType === 'DIAMOND' || sourceProduct?.productType === 'DIAMOND'
          ? 'DIAMOND'
          : sourceItem?.itemType === 'GEMSTONE' || (orderMaterial as any)?.stoneType === 'GEMSTONE' || orderMaterial?.itemType === 'GEMSTONE' || sourceProduct?.productType === 'GEMSTONE'
            ? 'GEMSTONE'
            : null
      )

      if (resolvedStone && tx.stoneGemLedgerReference?.create) {
        const stoneTxNo = `TX-M-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 1000)}`
        await tx.stoneGemLedgerReference.create({
          data: {
            companyId,
            branchId: branchId ?? order?.branchId ?? null,
            transactionNumber: stoneTxNo,
            transactionType: resolvedStone === 'DIAMOND' ? 'DIAMOND_ISSUE' : 'GEMSTONE_ISSUE',
            stoneType: resolvedStone,
            referenceType: order ? 'MANUFACTURING_ORDER' : 'STANDALONE_ISSUE',
            referenceId: order?.id ?? transactionNumber,
            inventoryLedgerId: ledger.id,
            warehouseId: effectiveWarehouseId,
            carat: grossWt,
            quantity: qty,
            debitCarat: grossWt,
            creditCarat: new Prisma.Decimal(0),
            unitValue: unitCost,
            totalValue: lineCost,
            notes: dto.notes ?? (order ? `Production Issue for MO ${order.orderNumber}` : `Direct Material Issue ${transactionNumber}`),
          },
        })
      }

      if (dto.orderMaterialId && order) {
        const materialUpdate = await tx.manufacturingOrderMaterial.updateMany({
          where: {
            id: dto.orderMaterialId,
            manufacturingOrderId: order.id,
            issuedQuantity: orderMaterial!.issuedQuantity,
            returnedQuantity: orderMaterial!.returnedQuantity,
            issuedWeight: orderMaterial!.issuedWeight,
            returnedWeight: orderMaterial!.returnedWeight,
          },
          data: {
            issuedQuantity: { increment: qty },
            issuedWeight: { increment: grossWt },
            consumedWeight: { increment: grossWt },
            totalCost: { increment: lineCost },
            status: 'ISSUED',
          },
        })
        if (materialUpdate.count !== 1) throw new Error('Material issue changed concurrently; refresh and retry')
      }

      if (dto.jobCardId) {
        const cardUpdate = await tx.jobCard.updateMany({
          where: {
            id: dto.jobCardId,
            companyId,
            issuedWeight: jobCard!.issuedWeight,
            returnedWeight: jobCard!.returnedWeight,
          },
          data: {
            issuedWeight: { increment: grossWt },
            status: 'IN_PROGRESS',
          },
        })
        if (cardUpdate.count !== 1) throw new Error('Job card changed concurrently; refresh and retry')

        if (resolvedKarigarId) {
          let kmmProductId = itemProductId ?? order?.productId ?? sourceItem?.productId
          if (!kmmProductId) {
            const fallbackProd = await tx.product.findFirst({
              where: { companyId, OR: [{ productType: 'RAW_MATERIAL' }, { metalType: 'GOLD' }, {}] },
              select: { id: true },
            })
            kmmProductId = fallbackProd?.id || (await tx.product.findFirstOrThrow({ select: { id: true } })).id
          }
          const kmmNo = `KMM-ISS-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 1000)}`
          await tx.karigarMaterialMovement.create({
            data: {
              transactionNumber: kmmNo,
              idempotencyKey: `kmm-iss-${dto.idempotencyKey}`,
              companyId,
              branchId: branchId ?? order?.branchId ?? null,
              karigarId: resolvedKarigarId,
              productId: kmmProductId,
              warehouseId: effectiveWarehouseId,
              inventoryItemId: dto.inventoryItemId ?? null,
              inventoryLedgerId: ledger.id,
              jobCardId: jobCard!.id,
              manufacturingOrderId: order?.id ?? null,
              movementType: 'ISSUE',
              quantity: qty,
              unit: 'GRAM',
              grossWeight: grossWt,
              netWeight: netWt,
              fineWeight: fineWt,
              unitCost: unitCost,
              totalCost: lineCost,
              reference: order?.orderNumber ?? jobCard!.jobCardNumber,
              notes: dto.notes ?? `Issued for Job Card ${jobCard!.jobCardNumber}`,
              performedByUserId: userId ?? null,
            },
          })
        }
      } else if (resolvedKarigarId) {
        let kmmProductId = itemProductId ?? order?.productId ?? sourceItem?.productId
        if (!kmmProductId) {
          const fallbackProd = await tx.product.findFirst({
            where: { companyId, OR: [{ productType: 'RAW_MATERIAL' }, { metalType: 'GOLD' }, {}] },
            select: { id: true },
          })
          kmmProductId = fallbackProd?.id || (await tx.product.findFirstOrThrow({ select: { id: true } })).id
        }
        const kmmNo = `KMM-ISS-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 1000)}`
        await tx.karigarMaterialMovement.create({
          data: {
            transactionNumber: kmmNo,
            idempotencyKey: `kmm-iss-${dto.idempotencyKey}`,
            companyId,
            branchId: branchId ?? order?.branchId ?? null,
            karigarId: resolvedKarigarId,
            productId: kmmProductId,
            warehouseId: effectiveWarehouseId,
            inventoryItemId: dto.inventoryItemId ?? null,
            inventoryLedgerId: ledger.id,
            jobCardId: null,
            manufacturingOrderId: order?.id ?? null,
            movementType: 'ISSUE',
            quantity: qty,
            unit: 'GRAM',
            grossWeight: grossWt,
            netWeight: netWt,
            fineWeight: fineWt,
            unitCost: unitCost,
            totalCost: lineCost,
            reference: order?.orderNumber ?? transactionNumber,
            notes: dto.notes ?? `Direct Issue ${transactionNumber}`,
            performedByUserId: userId ?? null,
          },
        })
      }

      if (order) {
        await tx.manufacturingOrder.update({
          where: { id: order.id },
          data: {
            totalMaterialCost: { increment: lineCost },
            totalCost: { increment: lineCost },
            status: order.status === 'APPROVED' ? 'IN_PROGRESS' : order.status,
            actualStartDate: order.actualStartDate || new Date(),
          },
        })
      }

      // Automatic Double-Entry Accounting: WIP Recognition
      const rawCostVal = Number(lineCost) > 0 ? Number(lineCost) : Number(grossWt) * 6500
      if (rawCostVal > 0) {
        await accountingEngine.postManufacturingIssue(
          {
            id: materialTx.id,
            companyId,
            branchId: branchId ?? order?.branchId ?? null,
            issueNumber: materialTx.transactionNumber,
            orderNo: order?.orderNumber ?? materialTx.transactionNumber,
            amount: Math.round(rawCostVal),
          },
          tx
        )
      }

      return materialTx
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const previousMovement = await prisma.manufacturingMaterialTransaction.findUnique({
          where: { idempotencyKey: dto.idempotencyKey },
        })
        if (previousMovement) {
          return reuseMaterialMovement(previousMovement, orderId || 'direct', dto, 'PRODUCTION_ISSUE')
        }
      }
      throw error
    }
  }

  async returnMaterial(
    orderId: string | null | undefined,
    dto: ReturnMaterialDto,
    companyId: string,
    branchId?: string | undefined,
    userId?: string | undefined
  ) {
    try {
      return await prisma.$transaction(async (tx) => {
      let resolvedOrderId = (orderId && orderId !== 'direct' && orderId !== 'null') ? orderId : dto.manufacturingOrderId

      const previousMovement = await tx.manufacturingMaterialTransaction.findUnique({
        where: { idempotencyKey: dto.idempotencyKey },
      })
      if (previousMovement) {
        return reuseMaterialMovement(previousMovement, resolvedOrderId || 'direct', dto, 'PRODUCTION_RETURN')
      }

      let originalIssue: any = null
      if (dto.issueTransactionId) {
        originalIssue = await tx.manufacturingMaterialTransaction.findFirst({
          where: { id: dto.issueTransactionId, companyId, transactionType: 'PRODUCTION_ISSUE' },
          include: { returnedTransactions: true },
        })
        if (!originalIssue) {
          throw new Error(`Original material issue transaction "${dto.issueTransactionId}" not found`)
        }
      }

      const qty = new Prisma.Decimal(dto.quantity ?? 1)
      const grossWt = new Prisma.Decimal(dto.grossWeight)
      const netWt = dto.netWeight !== undefined ? new Prisma.Decimal(dto.netWeight) : grossWt
      const fineWt = dto.fineWeight !== undefined ? new Prisma.Decimal(dto.fineWeight) : netWt
      let unitCost = dto.unitCost !== undefined ? new Prisma.Decimal(dto.unitCost) : new Prisma.Decimal(0)
      let lineCost: Prisma.Decimal | null = dto.unitCost !== undefined ? grossWt.mul(unitCost) : null

      if (originalIssue) {
        const priorReturnedWeight = originalIssue.returnedTransactions.reduce(
          (acc: Prisma.Decimal, t: any) => acc.add(t.grossWeight),
          new Prisma.Decimal(0)
        )
        const remainingIssueBalance = originalIssue.grossWeight.sub(priorReturnedWeight)
        if (grossWt.greaterThan(remainingIssueBalance)) {
          throw new Error(`Material return gross weight (${grossWt.toFixed(3)}g) exceeds remaining unreturned balance (${remainingIssueBalance.toFixed(3)}g) on original issue ${originalIssue.transactionNumber}`)
        }
        if (!resolvedOrderId && originalIssue.manufacturingOrderId) {
          resolvedOrderId = originalIssue.manufacturingOrderId
        }
        if (!dto.jobCardId && originalIssue.jobCardId) {
          dto.jobCardId = originalIssue.jobCardId
        }
        if (!dto.productId && originalIssue.productId) {
          dto.productId = originalIssue.productId
        }
      }

      const order = resolvedOrderId
        ? await tx.manufacturingOrder.findFirstOrThrow({
            where: { id: resolvedOrderId, companyId, ...(branchId && { branchId }) },
          })
        : null

      if (!dto.orderMaterialId && !dto.jobCardId && !originalIssue) {
        throw new Error('A production order material, job card, or original issue transaction is required to validate a material return')
      }
      if (!dto.inventoryItemId && !dto.productId) {
        throw new Error('An inventory item or product is required to update stock')
      }

      const orderMaterial = (dto.orderMaterialId && order)
        ? await tx.manufacturingOrderMaterial.findFirstOrThrow({
          where: { id: dto.orderMaterialId, manufacturingOrderId: order.id },
        })
        : null
      if (orderMaterial && orderMaterial.productId && dto.productId && orderMaterial.productId !== dto.productId) {
        throw new Error('Returned product does not match the issued order material')
      }
      const warehouse = await tx.warehouse.findFirstOrThrow({
        where: { id: dto.warehouseId, companyId, ...(branchId && { OR: [{ branchId }, { branchId: null }] }) },
      })
      if (order?.branchId && warehouse.branchId && warehouse.branchId !== order.branchId) {
        throw new Error('Warehouse must belong to the production order branch')
      }
      const jobCard = dto.jobCardId
        ? await tx.jobCard.findFirstOrThrow({
          where: {
            id: dto.jobCardId,
            companyId,
            ...(order ? { manufacturingOrderId: order.id } : {}),
            ...(branchId && { branchId }),
          },
        })
        : null

      if (lineCost === null && order) {
        const issuedCost = await tx.manufacturingMaterialTransaction.aggregate({
          where: {
            manufacturingOrderId: order.id,
            transactionType: 'PRODUCTION_ISSUE',
            ...(dto.orderMaterialId ? { orderMaterialId: dto.orderMaterialId } : {}),
            ...(dto.jobCardId ? { jobCardId: dto.jobCardId } : {}),
          },
          _sum: {
            grossWeight: true,
            totalCost: true,
          },
        })
        const issuedWeight = issuedCost._sum.grossWeight ?? new Prisma.Decimal(0)
        if (issuedWeight.greaterThan(0)) {
          lineCost = prorateCostByWeight(
            issuedCost._sum.totalCost ?? new Prisma.Decimal(0),
            issuedWeight,
            grossWt
          )
        }
      } else if (lineCost === null && originalIssue && originalIssue.grossWeight.greaterThan(0)) {
        lineCost = prorateCostByWeight(originalIssue.totalCost, originalIssue.grossWeight, grossWt)
      }

      if (orderMaterial && (
        orderMaterial.issuedQuantity.sub(orderMaterial.returnedQuantity).lessThan(qty) ||
        orderMaterial.issuedWeight.sub(orderMaterial.returnedWeight).lessThan(grossWt)
      )) {
        throw new Error('Material return exceeds the quantity or weight issued for this order material')
      }
      if (jobCard && jobCard.issuedWeight.sub(jobCard.returnedWeight).lessThan(grossWt)) {
        throw new Error('Material return exceeds the weight issued to this job card')
      }

      let itemProductId = dto.productId
      let sourceItem: any = null

      if (dto.inventoryItemId) {
        const item = await tx.inventoryItem.findFirst({
          where: { id: dto.inventoryItemId, companyId, ...(branchId && { branchId }) },
        })
        if (!item) throw new Error('InventoryItem not found')
        sourceItem = item
        if (item.warehouseId !== dto.warehouseId) {
          throw new Error('InventoryItem does not belong to the selected warehouse')
        }
        if (order?.branchId && item.branchId && item.branchId !== order.branchId) {
          throw new Error('Inventory item must belong to the production order branch')
        }
        if (!['IN_PRODUCTION', 'IN_STOCK'].includes(item.status)) {
          throw new Error(`InventoryItem cannot receive a return (current status: ${item.status})`)
        }
        itemProductId = item.productId ?? itemProductId
        if (dto.productId && item.productId && dto.productId !== item.productId) {
          throw new Error('Inventory item does not match the selected product')
        }
        if (orderMaterial?.productId && orderMaterial.productId !== itemProductId) {
          throw new Error('Inventory item does not match the production order material')
        }
        const itemUpdate = await tx.inventoryItem.updateMany({
          where: {
            id: item.id,
            status: item.status,
            quantity: item.quantity,
            grossWeight: item.grossWeight,
            netWeight: item.netWeight,
            fineWeight: item.fineWeight,
          },
          data: {
            status: 'IN_STOCK',
            quantity: { increment: qty },
            grossWeight: { increment: grossWt },
            netWeight: { increment: netWt },
            fineWeight: { increment: fineWt },
          },
        })
        if (itemUpdate.count !== 1) {
          throw new Error('Inventory item changed while returning material; refresh and retry')
        }
      }

      if (lineCost === null) {
        if (sourceItem) {
          const inventoryValue = sourceItem.costPrice.mul(sourceItem.quantity)
          lineCost = sourceItem.unit.toUpperCase() === 'GRAM' && sourceItem.grossWeight.greaterThan(0)
            ? prorateCostByWeight(inventoryValue, sourceItem.grossWeight, grossWt)
            : sourceItem.costPrice.mul(qty)
        } else if (itemProductId) {
          const product = await tx.product.findFirstOrThrow({
            where: { id: itemProductId, OR: [{ companyId }, { companyId: null }] },
            select: { costPrice: true, unit: true },
          })
          lineCost = product.unit?.toUpperCase() === 'GRAM'
            ? product.costPrice.mul(grossWt)
            : product.costPrice.mul(qty)
        } else {
          lineCost = new Prisma.Decimal(0)
        }
      }
      if (lineCost === null) {
        throw new Error('Unable to determine material return cost')
      }
      const resolvedLineCost = lineCost
      if (dto.unitCost === undefined) {
        unitCost = resolvedLineCost.div(grossWt)
      }

      if (itemProductId) {
        await tx.product.findFirstOrThrow({
          where: { id: itemProductId, OR: [{ companyId }, { companyId: null }] },
        })
        const balance = await tx.stockBalance.findFirst({
          where: {
            companyId,
            warehouseId: dto.warehouseId,
            productId: itemProductId,
          },
        })

        if (balance) {
          await tx.stockBalance.update({
            where: { id: balance.id },
            data: {
              quantityOnHand: { increment: qty },
              quantityAvailable: { increment: qty },
              totalGrossWeight: { increment: grossWt },
              totalNetWeight: { increment: netWt },
              totalFineWeight: { increment: fineWt },
              lastMovementAt: new Date(),
            },
          })
        } else {
          await tx.stockBalance.create({
            data: {
              companyId,
              branchId: branchId ?? order?.branchId ?? null,
              warehouseId: dto.warehouseId,
              productId: itemProductId,
              quantityOnHand: qty,
              quantityAvailable: qty,
              totalGrossWeight: grossWt,
              totalNetWeight: netWt,
              totalFineWeight: fineWt,
            },
          })
        }
      }

      const movementNumber = `MOV-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
      const ledger = await tx.inventoryLedger.create({
        data: {
          movementNumber,
          companyId,
          branchId: branchId ?? order?.branchId ?? null,
          destWarehouseId: dto.warehouseId,
          destLocationId: dto.locationId ?? null,
          inventoryItemId: dto.inventoryItemId ?? null,
          productId: itemProductId ?? null,
          quantity: qty,
          unit: 'GRAM',
          grossWeight: grossWt,
          netWeight: netWt,
          fineWeight: fineWt,
          movementType: 'PRODUCTION_RETURN',
          referenceType: order ? 'MANUFACTURING_ORDER' : 'STANDALONE_RETURN',
          referenceId: order?.id ?? movementNumber,
          performedByUserId: userId ?? null,
          notes: dto.notes ?? null,
        },
      })

      const resolvedKarigarId = dto.karigarId || jobCard?.karigarId || originalIssue?.karigarId || null
      const transactionNumber = `MMTX-${Date.now().toString(36).toUpperCase()}`
      const materialTx = await tx.manufacturingMaterialTransaction.create({
        data: {
          transactionNumber,
          idempotencyKey: dto.idempotencyKey,
          companyId,
          branchId: branchId ?? order?.branchId ?? null,
          manufacturingOrderId: order?.id ?? null,
          orderMaterialId: dto.orderMaterialId ?? null,
          jobCardId: dto.jobCardId ?? null,
          productId: itemProductId ?? null,
          karigarId: resolvedKarigarId,
          issueTransactionId: originalIssue?.id ?? dto.issueTransactionId ?? null,
          inventoryItemId: dto.inventoryItemId ?? null,
          warehouseId: dto.warehouseId,
          locationId: dto.locationId ?? null,
          inventoryLedgerId: ledger.id,
          transactionType: 'PRODUCTION_RETURN',
          quantity: qty,
          grossWeight: grossWt,
          netWeight: netWt,
          fineWeight: fineWt,
          unitCost,
          totalCost: resolvedLineCost,
          performedByUserId: userId ?? null,
          notes: dto.notes ?? null,
        },
      })

      // Precious metal ledger reference tracking
      const sourceProduct = itemProductId
        ? await tx.product.findFirst({ where: { id: itemProductId, OR: [{ companyId }, { companyId: null }] } })
        : null
      const resolvedMetal = (
        sourceProduct?.metalType ||
        sourceItem?.itemType ||
        (orderMaterial as any)?.metalType ||
        (orderMaterial?.itemType === 'METAL' ? 'GOLD' : null)
      )?.toUpperCase()

      if (resolvedMetal && ['GOLD', 'SILVER', 'PLATINUM'].includes(resolvedMetal)) {
        const resolvedPurity = (
          sourceProduct?.purity ||
          sourceItem?.purity ||
          orderMaterial?.purity ||
          '22K'
        ).toUpperCase()

        const companySuffix = companyId ? `-${companyId.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase()}` : ''
        const metalTxNo = await generateSequenceCode(
          tx,
          companyId,
          `MLREF${companySuffix}`,
          6,
          async (code) => !!(await tx.metalLedgerReference.findUnique({ where: { transactionNumber: code }, select: { id: true } }))
        )

        await tx.metalLedgerReference.create({
          data: {
            transactionNumber: metalTxNo,
            companyId,
            branchId: branchId ?? order?.branchId ?? null,
            transactionType: 'PRODUCTION_RETURN',
            metalType: resolvedMetal,
            purity: resolvedPurity,
            debitWeight: new Prisma.Decimal(0),
            creditWeight: netWt,
            fineWeight: fineWt,
            referenceType: order ? 'MANUFACTURING_ORDER' : 'STANDALONE_RETURN',
            referenceId: order?.id ?? transactionNumber,
            inventoryLedgerId: ledger.id,
            warehouseId: dto.warehouseId,
            notes: dto.notes ?? (order ? `Production Return for MO ${order.orderNumber}` : `Direct Material Return ${transactionNumber}`),
          },
        })
      }

      // Diamond and Gemstone stone ledger reference tracking
      const resolvedStone = (
        sourceItem?.itemType === 'DIAMOND' || (orderMaterial as any)?.stoneType === 'DIAMOND' || orderMaterial?.itemType === 'DIAMOND' || sourceProduct?.productType === 'DIAMOND'
          ? 'DIAMOND'
          : sourceItem?.itemType === 'GEMSTONE' || (orderMaterial as any)?.stoneType === 'GEMSTONE' || orderMaterial?.itemType === 'GEMSTONE' || sourceProduct?.productType === 'GEMSTONE'
            ? 'GEMSTONE'
            : null
      )

      if (resolvedStone && tx.stoneGemLedgerReference?.create) {
        const stoneTxNo = `TX-M-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 1000)}`
        await tx.stoneGemLedgerReference.create({
          data: {
            companyId,
            branchId: branchId ?? order?.branchId ?? null,
            transactionNumber: stoneTxNo,
            transactionType: resolvedStone === 'DIAMOND' ? 'DIAMOND_RETURN' : 'GEMSTONE_RETURN',
            stoneType: resolvedStone,
            referenceType: order ? 'MANUFACTURING_ORDER' : 'STANDALONE_RETURN',
            referenceId: order?.id ?? transactionNumber,
            inventoryLedgerId: ledger.id,
            warehouseId: dto.warehouseId,
            carat: grossWt,
            quantity: qty,
            debitCarat: new Prisma.Decimal(0),
            creditCarat: grossWt,
            unitValue: unitCost,
            totalValue: resolvedLineCost,
            notes: dto.notes ?? (order ? `Production Return for MO ${order.orderNumber}` : `Direct Material Return ${transactionNumber}`),
          },
        })
      }

      if (dto.orderMaterialId && order) {
        const materialUpdate = await tx.manufacturingOrderMaterial.updateMany({
          where: {
            id: dto.orderMaterialId,
            manufacturingOrderId: order.id,
            issuedQuantity: orderMaterial!.issuedQuantity,
            returnedQuantity: orderMaterial!.returnedQuantity,
            issuedWeight: orderMaterial!.issuedWeight,
            returnedWeight: orderMaterial!.returnedWeight,
          },
          data: {
            returnedQuantity: { increment: qty },
            returnedWeight: { increment: grossWt },
            consumedWeight: { decrement: grossWt },
            totalCost: { decrement: resolvedLineCost },
          },
        })
        if (materialUpdate.count !== 1) throw new Error('Material return changed concurrently; refresh and retry')
      }

      if (dto.jobCardId) {
        const cardUpdate = await tx.jobCard.updateMany({
          where: {
            id: dto.jobCardId,
            companyId,
            issuedWeight: jobCard!.issuedWeight,
            returnedWeight: jobCard!.returnedWeight,
          },
          data: {
            returnedWeight: { increment: grossWt },
          },
        })
        if (cardUpdate.count !== 1) throw new Error('Job card return changed concurrently; refresh and retry')

        if (resolvedKarigarId) {
          const originalIssueMovement = dto.issueMovementId
            ? await tx.karigarMaterialMovement.findFirst({
              where: { id: dto.issueMovementId, companyId, karigarId: resolvedKarigarId, movementType: 'ISSUE' },
            })
            : await tx.karigarMaterialMovement.findFirst({
              where: {
                companyId,
                karigarId: resolvedKarigarId,
                jobCardId: jobCard!.id,
                movementType: 'ISSUE',
              },
              orderBy: { createdAt: 'desc' },
            }) ?? (order ? await tx.karigarMaterialMovement.findFirst({
              where: {
                companyId,
                karigarId: resolvedKarigarId,
                manufacturingOrderId: order.id,
                movementType: 'ISSUE',
              },
              orderBy: { createdAt: 'desc' },
            }) : null)

          if (originalIssueMovement) {
            const priorReturns = await tx.karigarMaterialMovement.aggregate({
              where: { issueMovementId: originalIssueMovement.id, movementType: { in: ['RETURN', 'LOSS'] } },
              _sum: { grossWeight: true },
            })
            const totalPriorReturned = priorReturns._sum.grossWeight ?? new Prisma.Decimal(0)
            const remainingIssueWeight = originalIssueMovement.grossWeight.sub(totalPriorReturned)
            if (grossWt.greaterThan(remainingIssueWeight)) {
              throw new Error(`Return gross weight (${grossWt.toFixed(3)}g) exceeds remaining unreturned custody balance (${remainingIssueWeight.toFixed(3)}g) for this issue`)
            }
          }

          let kmmProductId = itemProductId ?? order?.productId ?? sourceItem?.productId ?? originalIssueMovement?.productId
          if (!kmmProductId) {
            const fallbackProd = await tx.product.findFirst({
              where: { companyId, OR: [{ productType: 'RAW_MATERIAL' }, { metalType: 'GOLD' }, {}] },
              select: { id: true },
            })
            kmmProductId = fallbackProd?.id || (await tx.product.findFirstOrThrow({ select: { id: true } })).id
          }

          const kmmNo = `KMM-RET-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 1000)}`
          await tx.karigarMaterialMovement.create({
            data: {
              transactionNumber: kmmNo,
              idempotencyKey: `kmm-ret-${dto.idempotencyKey}`,
              companyId,
              branchId: branchId ?? order?.branchId ?? null,
              karigarId: resolvedKarigarId,
              productId: kmmProductId,
              warehouseId: dto.warehouseId,
              locationId: dto.locationId ?? null,
              inventoryItemId: dto.inventoryItemId ?? null,
              inventoryLedgerId: ledger.id,
              issueMovementId: originalIssueMovement?.id ?? null,
              jobCardId: jobCard!.id,
              manufacturingOrderId: order?.id ?? null,
              movementType: 'RETURN',
              quantity: qty,
              unit: 'GRAM',
              grossWeight: grossWt,
              netWeight: netWt,
              fineWeight: fineWt,
              unitCost,
              totalCost: resolvedLineCost,
              reference: order?.orderNumber ?? jobCard!.jobCardNumber,
              notes: dto.notes ?? `Returned from Job Card ${jobCard!.jobCardNumber}`,
              performedByUserId: userId ?? null,
            },
          })
        }
      } else if (resolvedKarigarId) {
        let kmmProductId = itemProductId ?? order?.productId ?? sourceItem?.productId
        if (!kmmProductId) {
          const fallbackProd = await tx.product.findFirst({
            where: { companyId, OR: [{ productType: 'RAW_MATERIAL' }, { metalType: 'GOLD' }, {}] },
            select: { id: true },
          })
          kmmProductId = fallbackProd?.id || (await tx.product.findFirstOrThrow({ select: { id: true } })).id
        }

        const kmmNo = `KMM-RET-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 1000)}`
        await tx.karigarMaterialMovement.create({
          data: {
            transactionNumber: kmmNo,
            idempotencyKey: `kmm-ret-${dto.idempotencyKey}`,
            companyId,
            branchId: branchId ?? order?.branchId ?? null,
            karigarId: resolvedKarigarId,
            productId: kmmProductId,
            warehouseId: dto.warehouseId,
            locationId: dto.locationId ?? null,
            inventoryItemId: dto.inventoryItemId ?? null,
            inventoryLedgerId: ledger.id,
            issueMovementId: null,
            jobCardId: null,
            manufacturingOrderId: order?.id ?? null,
            movementType: 'RETURN',
            quantity: qty,
            unit: 'GRAM',
            grossWeight: grossWt,
            netWeight: netWt,
            fineWeight: fineWt,
            unitCost,
            totalCost: resolvedLineCost,
            reference: order?.orderNumber ?? transactionNumber,
            notes: dto.notes ?? `Direct Return ${transactionNumber}`,
            performedByUserId: userId ?? null,
          },
        })
      }

      if (order) {
        await tx.manufacturingOrder.update({
          where: { id: order.id },
          data: {
            totalMaterialCost: { decrement: resolvedLineCost },
            totalCost: { decrement: resolvedLineCost },
          },
        })
      }

      return materialTx
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const previousMovement = await prisma.manufacturingMaterialTransaction.findUnique({
          where: { idempotencyKey: dto.idempotencyKey },
        })
        if (previousMovement) {
          return reuseMaterialMovement(previousMovement, orderId || 'direct', dto, 'PRODUCTION_RETURN')
        }
      }
      throw error
    }
  }

  async findMaterialTransactions(
    scope: ScopeOptions,
    query?: {
      manufacturingOrderId?: string | undefined
      jobCardId?: string | undefined
      karigarId?: string | undefined
      productId?: string | undefined
      warehouseId?: string | undefined
      transactionType?: 'PRODUCTION_ISSUE' | 'PRODUCTION_RETURN' | undefined
      search?: string | undefined
      startDate?: Date | undefined
      endDate?: Date | undefined
      limit?: number | undefined
      offset?: number | undefined
    }
  ) {
    const transactions = await prisma.manufacturingMaterialTransaction.findMany({
      where: {
        companyId: scope.companyId,
        ...(scope.branchId ? { OR: [{ branchId: scope.branchId }, { branchId: null }] } : {}),
        ...(query?.manufacturingOrderId && { manufacturingOrderId: query.manufacturingOrderId }),
        ...(query?.jobCardId && { jobCardId: query.jobCardId }),
        ...(query?.karigarId && { karigarId: query.karigarId }),
        ...(query?.productId && { productId: query.productId }),
        ...(query?.warehouseId && { warehouseId: query.warehouseId }),
        ...(query?.transactionType && { transactionType: query.transactionType }),
        ...(query?.startDate || query?.endDate ? {
          createdAt: {
            ...(query?.startDate && { gte: query.startDate }),
            ...(query?.endDate && { lte: query.endDate }),
          },
        } : {}),
        ...(query?.search && {
          OR: [
            { transactionNumber: { contains: query.search, mode: 'insensitive' } },
            { notes: { contains: query.search, mode: 'insensitive' } },
            { manufacturingOrder: { orderNumber: { contains: query.search, mode: 'insensitive' } } },
            { jobCard: { jobCardNumber: { contains: query.search, mode: 'insensitive' } } },
            { product: { name: { contains: query.search, mode: 'insensitive' } } },
            { karigar: { name: { contains: query.search, mode: 'insensitive' } } },
          ],
        }),
      },
      include: {
        manufacturingOrder: {
          select: {
            id: true,
            orderNumber: true,
            status: true,
            product: {
              select: {
                id: true,
                name: true,
                sku: true,
              },
            },
          },
        },
        jobCard: {
          select: {
            id: true,
            jobCardNumber: true,
            operation: true,
            status: true,
            karigarId: true,
            employeeId: true,
            product: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        orderMaterial: true,
        inventoryItem: true,
        product: true,
        warehouse: true,
        karigar: {
          select: {
            id: true,
            name: true,
            code: true,
            artisanType: true,
            phone: true,
          },
        },
        issueTransaction: true,
        returnedTransactions: true,
      },
      orderBy: { createdAt: 'desc' },
      ...(query?.limit ? { take: query.limit } : {}),
      ...(query?.offset ? { skip: query.offset } : {}),
    })

    return transactions.map((tx) => {
      let totalReturnedWeight = new Prisma.Decimal(0)
      if (tx.transactionType === 'PRODUCTION_ISSUE' && Array.isArray(tx.returnedTransactions)) {
        totalReturnedWeight = tx.returnedTransactions.reduce(
          (sum, ret) => sum.add(ret.grossWeight),
          new Prisma.Decimal(0)
        )
      }
      const remainingBalance = tx.transactionType === 'PRODUCTION_ISSUE'
        ? Prisma.Decimal.max(new Prisma.Decimal(0), tx.grossWeight.sub(totalReturnedWeight))
        : new Prisma.Decimal(0)

      const returnStatus = tx.transactionType === 'PRODUCTION_ISSUE'
        ? remainingBalance.lessThanOrEqualTo(0.0001)
          ? 'FULLY_RETURNED'
          : totalReturnedWeight.greaterThan(0)
            ? 'PARTIALLY_RETURNED'
            : 'UNRETURNED'
        : null

      return {
        ...tx,
        totalReturnedWeight,
        remainingBalance,
        returnStatus,
      }
    })
  }

  // ==========================================
  // 4. JOB CARD
  // ==========================================

  async createJobCard(dto: CreateJobCardDto, companyId: string, branchId?: string | undefined) {
    return prisma.$transaction(async (tx) => {
      let jobCardBranchId: string | null = branchId ?? null
      let resolvedProductId: string | null = dto.productId ?? null
      let linkedOrder: { customerId: string | null; salesOrderId: string | null } | null = null
      const plannedQty = new Prisma.Decimal(dto.plannedQuantity)
      if (plannedQty.lessThanOrEqualTo(0)) {
        throw new Error('Planned quantity must be greater than zero')
      }

      if (dto.manufacturingOrderId) {
        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "ManufacturingOrder"
          WHERE "id" = ${dto.manufacturingOrderId}
            AND "companyId" = ${companyId}
          FOR UPDATE
        `
        const order = await tx.manufacturingOrder.findFirstOrThrow({
          where: { id: dto.manufacturingOrderId, companyId, ...(branchId && { OR: [{ branchId }, { branchId: null }] }) },
          select: { id: true, branchId: true, quantity: true, status: true, orderNumber: true, productId: true, customerId: true, salesOrderId: true, designId: true, cadModelId: true },
        })
        linkedOrder = order
        if (order.status !== 'APPROVED' && order.status !== 'IN_PROGRESS') {
          throw new Error(`Cannot create job card for a manufacturing order with status ${order.status}. Order must be APPROVED or IN_PROGRESS.`)
        }

        const targetOp = (dto.operation || '').trim()
        const existingCards = await tx.jobCard.aggregate({
          where: {
            manufacturingOrderId: dto.manufacturingOrderId,
            companyId,
            status: { notIn: ['CANCELLED', 'REJECTED'] },
            ...(targetOp ? {
              operation: { equals: targetOp, mode: 'insensitive' },
            } : {}),
          },
          _sum: { plannedQuantity: true },
        })
        const alreadyPlanned = existingCards._sum.plannedQuantity ?? new Prisma.Decimal(0)
        const remainingQty = order.quantity.sub(alreadyPlanned)
        if (remainingQty.lessThanOrEqualTo(0)) {
          throw new Error(`Job card planned quantity (${plannedQty.toString()} pcs) exceeds remaining unassigned production quantity (0 pcs) for operation "${targetOp || 'stage'}". All production order quantity (${order.quantity.toString()} pcs) is already assigned to active job cards for this operation. Remaining unassigned quantity is 0.`)
        }
        if (plannedQty.greaterThan(remainingQty)) {
          throw new Error(`Job card planned quantity (${plannedQty.toString()} pcs) exceeds remaining unassigned production quantity (${remainingQty.toString()} pcs) for operation "${targetOp || 'stage'}". Maximum available: ${remainingQty.toString()} pcs.`)
        }
        jobCardBranchId = branchId ?? order.branchId ?? null
        if (!resolvedProductId) {
          resolvedProductId = order.productId
        }
      } else if (resolvedProductId) {
        await tx.product.findFirstOrThrow({
          where: { id: resolvedProductId, OR: [{ companyId }, { companyId: null }] },
          select: { id: true },
        })
      }

      let assignedKarigar: { id: string; labourRate: Prisma.Decimal; labourRateType: string; status: string } | null = null
      let assignedEmployeeId: string | null = null

      const rawArtisanId = dto.karigarId || dto.employeeId
      if (rawArtisanId) {
        const isKrgPrefix = rawArtisanId.startsWith('krg:')
        const isEmpPrefix = rawArtisanId.startsWith('emp:')
        const cleanId = isKrgPrefix ? rawArtisanId.slice(4) : isEmpPrefix ? rawArtisanId.slice(4) : rawArtisanId

        const branchScope = jobCardBranchId ? [{ OR: [{ branchId: jobCardBranchId }, { branchId: null }] }] : []
        const foundKarigar = !isEmpPrefix ? await tx.karigar.findFirst({
          where: {
            id: cleanId,
            companyId,
            status: 'ACTIVE',
            AND: branchScope,
          },
          select: { id: true, labourRate: true, labourRateType: true, status: true },
        }) : null

        if (foundKarigar) {
          assignedKarigar = foundKarigar
        } else {
          const foundEmployee = await tx.employee.findFirst({
            where: {
              id: cleanId,
              companyId,
              ...(jobCardBranchId && { OR: [{ branchId: jobCardBranchId }, { branchId: null }] }),
            },
            select: { id: true },
          })
          if (foundEmployee) {
            assignedEmployeeId = foundEmployee.id
          } else if (isEmpPrefix) {
            const fallbackKarigar = await tx.karigar.findFirst({
              where: { id: cleanId, companyId, status: 'ACTIVE', AND: branchScope },
              select: { id: true, labourRate: true, labourRateType: true, status: true },
            })
            if (fallbackKarigar) {
              assignedKarigar = fallbackKarigar
            } else {
              throw new Error(`Artisan or Karigar with ID "${cleanId}" not found in this company`)
            }
          } else {
            throw new Error(`Artisan or Karigar with ID "${cleanId}" not found in this company`)
          }
        }
      }
      if (dto.departmentId) {
        await tx.department.findFirstOrThrow({
          where: { id: dto.departmentId, companyId },
          select: { id: true },
        })
      }
      const jobCardNumber = dto.jobCardNumber || `JC-${Date.now().toString(36).toUpperCase()}`
      const labourRate = new Prisma.Decimal(dto.labourRate ?? assignedKarigar?.labourRate ?? 0)
      const labourRateType = dto.labourRateType ?? assignedKarigar?.labourRateType ?? 'PER_PIECE'
      const labourCost = labourRateType === 'PER_PIECE'
        ? plannedQty.mul(labourRate)
        : labourRateType === 'FIXED' ? labourRate : new Prisma.Decimal(0)

      return tx.jobCard.create({
        data: {
          jobCardNumber,
          companyId,
          branchId: jobCardBranchId,
          manufacturingOrderId: dto.manufacturingOrderId ?? null,
          customerId: dto.customerId ?? (dto.manufacturingOrderId ? linkedOrder?.customerId : null) ?? null,
          salesOrderId: dto.salesOrderId ?? (dto.manufacturingOrderId ? linkedOrder?.salesOrderId : null) ?? null,
          productId: resolvedProductId ?? null,
          designId: dto.designId ?? (dto.manufacturingOrderId ? (linkedOrder as any)?.designId : null) ?? null,
          cadModelId: dto.cadModelId ?? (dto.manufacturingOrderId ? (linkedOrder as any)?.cadModelId : null) ?? null,
          departmentId: dto.departmentId ?? null,
          employeeId: assignedEmployeeId ?? null,
          karigarId: assignedKarigar?.id ?? null,
          operation: dto.operation,
          priority: dto.priority ?? 'MEDIUM',
          sequence: dto.sequence ?? 1,
          plannedQuantity: plannedQty,
          labourRate,
          labourRateType,
          labourCost,
          status: assignedEmployeeId || assignedKarigar ? 'ASSIGNED' : 'PENDING',
          notes: dto.notes ?? null,
        },
        include: {
          product: true,
          manufacturingOrder: {
            include: {
              product: true,
            },
          },
          department: true,
          employee: true,
          karigar: true,
          customer: { select: { id: true, firstName: true, lastName: true, mobile: true, email: true } },
          salesOrder: { select: { id: true, orderNumber: true, status: true, expectedDeliveryDate: true } },
        },
      })
    })
  }

  async findJobCards(
    scope: ScopeOptions,
    query?: {
      manufacturingOrderId?: string | undefined
      employeeId?: string | undefined
      karigarId?: string | undefined
      productId?: string | undefined
      status?: string | undefined
      search?: string | undefined
    }
  ) {
    return prisma.jobCard.findMany({
      where: {
        companyId: scope.companyId,
        ...(scope.branchId ? { OR: [{ branchId: scope.branchId }, { branchId: null }] } : {}),
        ...(query?.manufacturingOrderId && { manufacturingOrderId: query.manufacturingOrderId }),
        ...(query?.employeeId && { employeeId: query.employeeId }),
        ...(query?.karigarId && { karigarId: query.karigarId }),
        ...(query?.productId && { productId: query.productId }),
        ...(query?.status && { status: query.status }),
        ...(query?.search && {
          OR: [
            { jobCardNumber: { contains: query.search, mode: 'insensitive' } },
            { operation: { contains: query.search, mode: 'insensitive' } },
            { manufacturingOrder: { orderNumber: { contains: query.search, mode: 'insensitive' } } },
            { product: { name: { contains: query.search, mode: 'insensitive' } } },
            { karigar: { name: { contains: query.search, mode: 'insensitive' } } },
            { employee: { name: { contains: query.search, mode: 'insensitive' } } },
          ],
        }),
      },
      include: {
        product: true,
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
        cadModel: {
          select: {
            id: true,
            cadNumber: true,
            name: true,
            version: true,
            status: true,
            previewUrl: true,
          },
        },
        manufacturingOrder: {
          include: {
            product: true,
            design: true,
            cadModel: true,
            bom: {
              include: {
                items: true,
                design: true,
                cadModel: true,
              },
            },
          },
        },
        department: true,
        employee: true,
        karigar: true,
        workOrders: true,
        transactions: {
          include: {
            warehouse: true,
            inventoryItem: true,
            product: true,
            karigar: true,
            issueTransaction: true,
            returnedTransactions: true,
          },
        },
        productionOutputs: true,
        customer: { select: { id: true, firstName: true, lastName: true, mobile: true, email: true } },
        salesOrder: { select: { id: true, orderNumber: true, status: true, expectedDeliveryDate: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findJobCardById(id: string, companyId: string, branchId?: string | undefined) {
    const jobCard = await prisma.jobCard.findFirstOrThrow({
      where: {
        AND: [
          { companyId },
          { OR: [{ id }, { jobCardNumber: id }] },
          ...(branchId ? [{ OR: [{ branchId }, { branchId: null }] }] : []),
        ],
      },
      include: {
        product: true,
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
        cadModel: {
          select: {
            id: true,
            cadNumber: true,
            name: true,
            version: true,
            status: true,
            previewUrl: true,
          },
        },
        manufacturingOrder: {
          include: {
            product: true,
            design: true,
            cadModel: true,
            bom: {
              include: {
                items: true,
                design: true,
                cadModel: true,
              },
            },
            materials: true,
          },
        },
        department: true,
        employee: true,
        karigar: true,
        workOrders: true,
        transactions: {
          include: {
            warehouse: true,
            inventoryItem: true,
            product: true,
            karigar: true,
            issueTransaction: true,
            returnedTransactions: true,
          },
        },
        productionOutputs: true,
        customer: { select: { id: true, firstName: true, lastName: true, mobile: true, email: true } },
        salesOrder: { select: { id: true, orderNumber: true, status: true, expectedDeliveryDate: true } },
      },
    })

    const bom = (jobCard as any).manufacturingOrder?.bom
    let scaledMaterials: any[] = []
    if (bom && Array.isArray(bom.items)) {
      const targetQty = Number(bom.targetQuantity || 1)
      const plannedQty = Number(jobCard.plannedQuantity || 1)
      const ratio = targetQty > 0 ? plannedQty / targetQty : 1
      scaledMaterials = bom.items.map((item: any) => ({
        id: item.id,
        itemType: item.itemType,
        metalType: item.metalType,
        purity: item.purity,
        stoneType: item.stoneType,
        description: item.description,
        unit: item.unit || 'GRAM',
        bomStandardQuantity: Number(item.quantity),
        bomStandardWeight: Number(item.expectedWeight),
        scaledQuantity: Math.round(Number(item.quantity) * ratio * 1000) / 1000,
        scaledExpectedWeight: Math.round(Number(item.expectedWeight) * ratio * 1000) / 1000,
      }))
    }

    return {
      ...jobCard,
      scaledMaterials,
    }
  }

  async updateJobCard(id: string, dto: UpdateJobCardDto, companyId: string, branchId?: string | undefined) {
    const existing = await prisma.jobCard.findFirstOrThrow({
      where: {
        AND: [
          { companyId },
          { OR: [{ id }, { jobCardNumber: id }] },
          ...(branchId ? [{ OR: [{ branchId }, { branchId: null }] }] : []),
        ],
      },
    })
    if (existing.status === 'COMPLETED' || existing.status === 'CANCELLED') {
      throw new Error(`Cannot update job card with status ${existing.status}`)
    }
    if (dto.employeeId) {
      await prisma.employee.findFirstOrThrow({
        where: {
          id: dto.employeeId,
          companyId,
          ...(existing.branchId && { OR: [{ branchId: existing.branchId }, { branchId: null }] }),
        },
        select: { id: true },
      })
    }
    const assignedKarigar = dto.karigarId ? await prisma.karigar.findFirstOrThrow({
        where: { id: dto.karigarId, companyId, status: 'ACTIVE', ...(existing.branchId && { branchId: existing.branchId }) },
        select: { id: true, labourRate: true, labourRateType: true },
      }) : null
    if (dto.departmentId) {
      await prisma.department.findFirstOrThrow({
        where: { id: dto.departmentId, companyId },
        select: { id: true },
      })
    }

    const updateData: Prisma.JobCardUpdateInput = {
      ...(dto.departmentId !== undefined && {
        department: dto.departmentId ? { connect: { id: dto.departmentId } } : { disconnect: true },
      }),
      ...(dto.employeeId !== undefined && {
        employee: dto.employeeId ? { connect: { id: dto.employeeId } } : { disconnect: true },
      }),
      ...(dto.karigarId !== undefined && {
        karigar: dto.karigarId ? { connect: { id: dto.karigarId } } : { disconnect: true },
      }),
      ...(dto.operation !== undefined && { operation: dto.operation }),
      ...(dto.priority !== undefined && { priority: dto.priority }),
      ...(dto.sequence !== undefined && { sequence: dto.sequence }),
      ...(dto.plannedQuantity !== undefined && { plannedQuantity: new Prisma.Decimal(dto.plannedQuantity) }),
      ...(dto.completedQuantity !== undefined && { completedQuantity: new Prisma.Decimal(dto.completedQuantity) }),
      ...(dto.issuedWeight !== undefined && { issuedWeight: new Prisma.Decimal(dto.issuedWeight) }),
      ...(dto.returnedWeight !== undefined && { returnedWeight: new Prisma.Decimal(dto.returnedWeight) }),
      ...(dto.lossWeight !== undefined && { lossWeight: new Prisma.Decimal(dto.lossWeight) }),
      ...(dto.labourRate !== undefined && { labourRate: new Prisma.Decimal(dto.labourRate) }),
      ...(dto.labourRateType !== undefined && { labourRateType: dto.labourRateType }),
      ...(dto.labourCost !== undefined && { labourCost: new Prisma.Decimal(dto.labourCost) }),
      ...(dto.status !== undefined && { status: dto.status }),
      ...(dto.notes !== undefined && { notes: dto.notes }),
    }
    if (assignedKarigar) {
      if (dto.labourRate === undefined) updateData.labourRate = assignedKarigar.labourRate
      if (dto.labourRateType === undefined) updateData.labourRateType = assignedKarigar.labourRateType
    }
    if (dto.labourCost === undefined && (assignedKarigar || dto.labourRate !== undefined ||
        dto.labourRateType !== undefined || dto.plannedQuantity !== undefined)) {
      const rate = dto.labourRate !== undefined ? new Prisma.Decimal(dto.labourRate) : assignedKarigar?.labourRate ?? existing.labourRate
      const rateType = dto.labourRateType ?? assignedKarigar?.labourRateType ?? existing.labourRateType
      const plannedQuantity = dto.plannedQuantity !== undefined ? new Prisma.Decimal(dto.plannedQuantity) : existing.plannedQuantity
      updateData.labourCost = rateType === 'PER_PIECE'
        ? plannedQuantity.mul(rate)
        : rateType === 'FIXED' ? rate : new Prisma.Decimal(0)
    }

    if (dto.status === 'IN_PROGRESS' && !existing.startTime) {
      updateData.startTime = new Date()
    } else if (dto.status === 'COMPLETED' && !existing.endTime) {
      updateData.endTime = new Date()
    }

    return prisma.jobCard.update({
      where: { id: existing.id },
      data: updateData,
      include: {
        manufacturingOrder: {
          include: { product: true },
        },
        employee: true,
        karigar: true,
        department: true,
      },
    })
  }

  async startJobCard(id: string, companyId: string, branchId?: string | undefined) {
    return prisma.$transaction(async (tx) => {
      const card = await tx.jobCard.findFirstOrThrow({
        where: {
          AND: [
            { companyId },
            { OR: [{ id }, { jobCardNumber: id }] },
            ...(branchId ? [{ OR: [{ branchId }, { branchId: null }] }] : []),
          ],
        },
        select: { id: true, manufacturingOrderId: true, status: true, employeeId: true, karigarId: true },
      })

      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "ManufacturingOrder"
        WHERE "id" = ${card.manufacturingOrderId}
          AND "companyId" = ${companyId}
        FOR UPDATE
      `
      if (!card.manufacturingOrderId) {
        throw new Error('Job Card is not linked to any manufacturing order')
      }
      const order = await tx.manufacturingOrder.findFirstOrThrow({
        where: {
          id: card.manufacturingOrderId,
          companyId,
          ...(branchId && { branchId }),
        },
        select: { id: true, status: true, actualStartDate: true },
      })

      if (card.status === 'COMPLETED' || card.status === 'CANCELLED') {
        throw new Error(`Cannot start a job card with status ${card.status}`)
      }
      if (!card.employeeId && !card.karigarId) {
        throw new Error('Cannot start an unassigned job card. Please assign an artisan or employee before starting.')
      }
      if (order.status === 'COMPLETED' || order.status === 'CANCELLED') {
        throw new Error(`Cannot start a job card for a manufacturing order with status ${order.status}`)
      }
      if (!['APPROVED', 'ON_HOLD', 'IN_PROGRESS'].includes(order.status)) {
        throw new Error(`Cannot start a job card until its manufacturing order is approved (current status: ${order.status})`)
      }

      const cardUpdate = await tx.jobCard.updateMany({
        where: { id: card.id, status: { notIn: ['COMPLETED', 'CANCELLED'] } },
        data: {
          status: 'IN_PROGRESS',
          ...(card.status !== 'IN_PROGRESS' && { startTime: new Date() }),
        },
      })
      if (cardUpdate.count !== 1) {
        throw new Error('Job card changed while starting; refresh and retry')
      }

      const started = await tx.jobCard.findUniqueOrThrow({
        where: { id: card.id },
        include: {
          manufacturingOrder: { include: { product: true } },
          employee: true,
          karigar: true,
          department: true,
        },
      })

      if (order.status === 'APPROVED' || order.status === 'ON_HOLD') {
        await tx.manufacturingOrder.update({
          where: { id: order.id },
          data: {
            status: 'IN_PROGRESS',
            ...(!order.actualStartDate && { actualStartDate: new Date() }),
          },
        })
      }

      return started
    })
  }

  async completeJobCard(
    id: string,
    dto: CompleteJobCardDto,
    companyId: string,
    branchId?: string | undefined
  ) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.jobCard.findFirstOrThrow({
        where: {
          AND: [
            { companyId },
            { OR: [{ id }, { jobCardNumber: id }] },
            ...(branchId ? [{ OR: [{ branchId }, { branchId: null }] }] : []),
          ],
        },
      })
      if (existing.status === 'COMPLETED') {
        throw new Error('Job card is already completed')
      }
      if (existing.status === 'CANCELLED') {
        throw new Error('Cannot complete a cancelled job card')
      }
      if (existing.status !== 'IN_PROGRESS' && existing.status !== 'PARTIALLY_COMPLETED') {
        throw new Error(`Cannot complete a job card with status ${existing.status}. Job card must be IN_PROGRESS.`)
      }

      const completedQty = new Prisma.Decimal(dto.completedQuantity)
      if (completedQty.greaterThan(existing.plannedQuantity)) {
        throw new Error(`Completed quantity (${completedQty.toString()}) cannot exceed planned quantity (${existing.plannedQuantity.toString()})`)
      }

      const lossWt = dto.lossWeight !== undefined ? new Prisma.Decimal(dto.lossWeight) : existing.lossWeight
      const returnedWt = dto.returnedWeight !== undefined ? new Prisma.Decimal(dto.returnedWeight) : existing.returnedWeight

      // Reconciliation guard if metal was issued
      if (existing.issuedWeight.greaterThan(0)) {
        if (returnedWt.add(lossWt).greaterThan(existing.issuedWeight.add(new Prisma.Decimal(0.001)))) {
          throw new Error(`Accounted weight (${returnedWt.add(lossWt).toString()}g) exceeds total issued weight (${existing.issuedWeight.toString()}g)`)
        }
      }


      return tx.jobCard.update({
        where: { id: existing.id },
        data: {
          completedQuantity: completedQty,
          labourCost: existing.labourRateType === 'PER_PIECE'
            ? existing.labourRate.mul(completedQty)
            : existing.labourRateType === 'FIXED' ? existing.labourRate : new Prisma.Decimal(0),
          returnedWeight: returnedWt,
          lossWeight: lossWt,
          status: 'COMPLETED',
          endTime: new Date(),
          ...(dto.notes && { notes: dto.notes }),
        },
        include: {
          manufacturingOrder: {
            include: { product: true },
          },
          employee: true,
          karigar: true,
          department: true,
          transactions: true,
          productionOutputs: true,
        },
      })
    })
  }

  async cancelJobCard(id: string, companyId: string, branchId?: string | undefined, reason?: string) {
    const existing = await prisma.jobCard.findFirstOrThrow({
      where: {
        AND: [
          { companyId },
          { OR: [{ id }, { jobCardNumber: id }] },
          ...(branchId ? [{ OR: [{ branchId }, { branchId: null }] }] : []),
        ],
      },
    })
    if (existing.status === 'COMPLETED') {
      throw new Error('Cannot cancel a completed job card')
    }
    if (existing.status === 'CANCELLED') {
      throw new Error('Job card is already cancelled')
    }
    const netIssued = existing.issuedWeight.sub(existing.returnedWeight)
    if (netIssued.greaterThan(new Prisma.Decimal(0.0001))) {
      throw new Error(`Cannot cancel job card with outstanding issued metal (${netIssued.toString()}g). Please return material to vault first.`)
    }

    return prisma.jobCard.update({
      where: { id: existing.id },
      data: {
        status: 'CANCELLED',
        notes: reason ? `${existing.notes ? existing.notes + ' | ' : ''}[CANCELLED: ${reason}]` : existing.notes,
      },
      include: {
        manufacturingOrder: {
          include: { product: true },
        },
        employee: true,
        department: true,
      },
    })
  }

  async assignJobCard(id: string, assignmentOrEmployeeId: string | { employeeId?: string | undefined; karigarId?: string | undefined }, companyId: string, branchId?: string | undefined, notes?: string) {
    const assignment = typeof assignmentOrEmployeeId === 'string' ? { employeeId: assignmentOrEmployeeId } : assignmentOrEmployeeId
    const existing = await prisma.jobCard.findFirstOrThrow({
      where: {
        companyId,
        OR: [{ id }, { jobCardNumber: id }],
      },
      include: {
        employee: true,
        karigar: true,
      },
    })
    if (existing.status === 'COMPLETED') {
      throw new Error('Cannot reassign karigar for a completed job card')
    }
    if (existing.status === 'CANCELLED') {
      throw new Error('Cannot reassign a cancelled job card')
    }

    const rawArtisanId = assignment.karigarId || assignment.employeeId
    if (!rawArtisanId) {
      throw new Error('An artisan or employee ID is required for reassignment')
    }
    const isKrgPrefix = rawArtisanId.startsWith('krg:') || rawArtisanId.startsWith('karigar:')
    const isEmpPrefix = rawArtisanId.startsWith('emp:')
    const cleanId = rawArtisanId.replace(/^(krg:|karigar:|emp:)/, '')

    let assignedKarigar: { id: string; labourRate: Prisma.Decimal; labourRateType: string } | null = null
    let assignedEmployeeId: string | null = null

    if (!isEmpPrefix) {
      assignedKarigar = await prisma.karigar.findFirst({
        where: { id: cleanId, companyId, status: 'ACTIVE' },
        select: { id: true, labourRate: true, labourRateType: true },
      })
    }
    if (!assignedKarigar) {
      const foundEmployee = await prisma.employee.findFirst({
        where: { id: cleanId, companyId, status: 'ACTIVE' },
        select: { id: true },
      })
      if (foundEmployee) {
        assignedEmployeeId = foundEmployee.id
      } else {
        assignedKarigar = await prisma.karigar.findFirst({
          where: { id: cleanId, companyId, status: 'ACTIVE' },
          select: { id: true, labourRate: true, labourRateType: true },
        })
        if (!assignedKarigar) {
          throw new Error(`Artisan or Karigar with ID "${cleanId}" not found in this company`)
        }
      }
    }

    const prevAssigneeName = existing.karigar ? `Karigar ${existing.karigar.name}` : (existing.employee ? `Employee ${existing.employee.name}` : 'Unassigned')
    let newAssigneeName = 'Unassigned'
    if (assignedKarigar) {
      newAssigneeName = `Karigar ${assignedKarigar.id}`
      const k = await prisma.karigar.findUnique({ where: { id: assignedKarigar.id }, select: { name: true } })
      if (k?.name) newAssigneeName = `Karigar ${k.name}`
    } else if (assignedEmployeeId) {
      const emp = await prisma.employee.findUnique({ where: { id: assignedEmployeeId }, select: { name: true } })
      newAssigneeName = `Employee ${emp ? emp.name : assignedEmployeeId}`
    }

    const timestamp = new Date().toISOString().slice(0, 16).replace('T', ' ')
    const auditEntry = `[Reassigned ${timestamp}]: ${prevAssigneeName} -> ${newAssigneeName}${notes ? ` (Reason: ${notes})` : ''}`
    const updatedNotes = existing.notes ? `${existing.notes} | ${auditEntry}` : auditEntry

    if (assignedKarigar) {
      await prisma.karigarAuditLog.create({
        data: {
          companyId,
          branchId: existing.branchId,
          karigarId: assignedKarigar.id,
          action: 'JOB_CARD_ASSIGNED',
          before: { previousAssignee: prevAssigneeName, jobCardId: existing.id, jobCardNumber: existing.jobCardNumber },
          after: { newAssignee: newAssigneeName, jobCardId: existing.id, jobCardNumber: existing.jobCardNumber, reason: notes ?? null },
        },
      }).catch(() => null)
    }

    return prisma.jobCard.update({
      where: { id: existing.id },
      data: {
        employeeId: assignedEmployeeId ?? null,
        karigarId: assignedKarigar ? assignedKarigar.id : null,
        ...(assignedKarigar ? {
          labourRate: assignedKarigar.labourRate,
          labourRateType: assignedKarigar.labourRateType,
          labourCost: assignedKarigar.labourRateType === 'PER_PIECE'
            ? existing.plannedQuantity.mul(assignedKarigar.labourRate)
            : assignedKarigar.labourRateType === 'FIXED'
              ? assignedKarigar.labourRate
              : new Prisma.Decimal(0),
        } : {}),
        status: existing.status === 'PENDING' ? 'ASSIGNED' : existing.status,
        notes: updatedNotes,
      },
      include: {
        manufacturingOrder: {
          include: { product: true },
        },
        employee: true,
        karigar: true,
        department: true,
      },
    })
  }

  // ==========================================
  // 5. WORK ORDER
  // ==========================================

  async createWorkOrder(dto: CreateWorkOrderDto, companyId: string, branchId?: string | undefined) {
    const order = await prisma.manufacturingOrder.findFirstOrThrow({
      where: { id: dto.manufacturingOrderId, companyId, ...(branchId && { branchId }) },
      select: { branchId: true },
    })
    if (dto.jobCardId) {
      await prisma.jobCard.findFirstOrThrow({
        where: {
          id: dto.jobCardId,
          manufacturingOrderId: dto.manufacturingOrderId,
          companyId,
          ...(branchId && { branchId }),
        },
        select: { id: true },
      })
    }
    if (dto.employeeId) {
      await prisma.employee.findFirstOrThrow({
        where: {
          id: dto.employeeId,
          companyId,
          ...((branchId ?? order.branchId) && {
            OR: [{ branchId: branchId ?? order.branchId }, { branchId: null }],
          }),
        },
        select: { id: true },
      })
    }
    const workOrderNumber = dto.workOrderNumber || `WO-${Date.now().toString(36).toUpperCase()}`

    return prisma.workOrder.create({
      data: {
        workOrderNumber,
        companyId,
        branchId: branchId ?? order.branchId,
        manufacturingOrderId: dto.manufacturingOrderId,
        jobCardId: dto.jobCardId ?? null,
        employeeId: dto.employeeId ?? null,
        operation: dto.operation ?? null,
        targetWeight: new Prisma.Decimal(dto.targetWeight ?? 0),
        startDate: dto.startDate ? new Date(dto.startDate) : null,
        endDate: dto.endDate ? new Date(dto.endDate) : null,
        instructions: dto.instructions ?? null,
        status: 'RELEASED',
      },
      include: {
        manufacturingOrder: true,
        jobCard: true,
        employee: true,
      },
    })
  }

  async findWorkOrders(
    scope: ScopeOptions,
    query?: { manufacturingOrderId?: string | undefined; status?: string | undefined }
  ) {
    return prisma.workOrder.findMany({
      where: {
        companyId: scope.companyId,
        ...(scope.branchId ? { OR: [{ branchId: scope.branchId }, { branchId: null }] } : {}),
        ...(query?.manufacturingOrderId && { manufacturingOrderId: query.manufacturingOrderId }),
        ...(query?.status && { status: query.status }),
      },
      include: {
        manufacturingOrder: true,
        jobCard: true,
        employee: true,
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findWorkOrderById(id: string, companyId: string, branchId?: string | undefined) {
    return prisma.workOrder.findFirstOrThrow({
      where: { id, companyId, ...(branchId && { branchId }) },
      include: {
        manufacturingOrder: true,
        jobCard: true,
        employee: true,
      },
    })
  }

  async updateWorkOrder(id: string, dto: UpdateWorkOrderDto, companyId: string, branchId?: string | undefined) {
    const existing = await prisma.workOrder.findFirstOrThrow({
      where: { id, companyId, ...(branchId && { branchId }) },
    })

    return prisma.workOrder.update({
      where: { id },
      data: {
        status: dto.status ?? existing.status,
        operation: dto.operation !== undefined ? dto.operation : existing.operation,
        targetWeight: dto.targetWeight !== undefined ? new Prisma.Decimal(dto.targetWeight) : existing.targetWeight,
        completedWeight: dto.completedWeight !== undefined ? new Prisma.Decimal(dto.completedWeight) : existing.completedWeight,
        startDate: dto.startDate !== undefined ? (dto.startDate ? new Date(dto.startDate) : null) : existing.startDate,
        endDate: dto.endDate !== undefined ? (dto.endDate ? new Date(dto.endDate) : null) : existing.endDate,
        instructions: dto.instructions !== undefined ? dto.instructions : existing.instructions,
      },
      include: {
        manufacturingOrder: true,
        jobCard: true,
        employee: true,
      },
    })
  }

  // ==========================================
  // 6. PRODUCTION OUTPUT
  // ==========================================

  async createProductionOutput(
    dto: CreateProductionOutputDto,
    companyId: string,
    branchId?: string | undefined,
    userId?: string | undefined
  ) {
    const scope: Prisma.ManufacturingProductionOutputWhereInput = {
      companyId,
      ...(branchId && { branchId }),
      idempotencyKey: dto.idempotencyKey,
    }
    const existing = await prisma.manufacturingProductionOutput.findFirst({
      where: scope,
      include: { inventoryItem: true, product: true, warehouse: true, manufacturingOrder: true },
    })
    if (existing) return reuseProductionOutput(existing, dto)

    try {
      return await prisma.$transaction(async (tx) => {
        const existing = await tx.manufacturingProductionOutput.findFirst({
          where: scope,
          include: { inventoryItem: true, product: true, warehouse: true, manufacturingOrder: true },
        })
        if (existing) return reuseProductionOutput(existing, dto)

      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "ManufacturingOrder"
        WHERE "id" = ${dto.manufacturingOrderId}
          AND "companyId" = ${companyId}
        FOR UPDATE
      `
      const order = await tx.manufacturingOrder.findFirstOrThrow({
        where: { id: dto.manufacturingOrderId, companyId, ...(branchId && { branchId }) },
      })
      if (!['IN_PROGRESS', 'IN_QC'].includes(order.status)) {
        throw new Error(
          `Production output receipt is restricted to Stage 6 (Production Output). Order status is currently ${order.status}. Order must be IN_PROGRESS.`
        )
      }

      // Stage 6 Entry Condition 1 & 2: Required Job Cards must exist and be completed
      const orderJobCards = await tx.jobCard.findMany({
        where: { manufacturingOrderId: order.id, companyId },
      })
      if (orderJobCards.length === 0) {
        throw new Error(
          'Production output receipt is restricted to Stage 6 (Production Output). Required Job Cards must be created and completed by artisans before receiving finished goods.'
        )
      }
      const incompleteJobCards = orderJobCards.filter((jc) => !['COMPLETED', 'CANCELLED'].includes(jc.status))
      if (incompleteJobCards.length > 0 && !dto.jobCardId) {
        const cardNumbers = incompleteJobCards.map((c) => c.jobCardNumber).join(', ')
        throw new Error(
          `Production output receipt is restricted to Stage 6 (Production Output). ${incompleteJobCards.length} Job Card(s) [${cardNumbers}] are still active or pending. Complete all artisan work first.`
        )
      }
      const completedJobCards = orderJobCards.filter((jc) => jc.status === 'COMPLETED')
      if (completedJobCards.length === 0) {
        throw new Error(
          'Production output receipt is restricted to Stage 6 (Production Output). At least one completed Job Card is required.'
        )
      }

      // Stage 6 Entry Condition 3: Karigar material returns & reconciliation
      if (dto.jobCardId) {
        const targetCard = completedJobCards.find((jc) => jc.id === dto.jobCardId)
        if (!targetCard) {
          throw new Error(
            `Specified Job Card ${dto.jobCardId} does not belong to this production order or is not completed.`
          )
        }
        if (targetCard.issuedWeight.greaterThan(0)) {
          const previousJcOutputs = await tx.manufacturingProductionOutput.aggregate({
            where: { jobCardId: targetCard.id, manufacturingOrderId: order.id, companyId, qcStatus: { not: 'REJECTED' } },
            _sum: { grossWeight: true },
          })
          const totalAccounted = (previousJcOutputs._sum.grossWeight ?? new Prisma.Decimal(0))
            .add(new Prisma.Decimal(dto.grossWeight))
            .add(targetCard.returnedWeight)
            .add(targetCard.lossWeight)
          if (targetCard.issuedWeight.sub(totalAccounted).greaterThan(new Prisma.Decimal(0.001))) {
            const outstanding = targetCard.issuedWeight.sub(totalAccounted)
            throw new Error(
              `Production output receipt is restricted to Stage 6 (Production Output). Job Card ${targetCard.jobCardNumber} has ${outstanding.toFixed(3)}g unaccounted raw metal with artisan. Record scrap return or process loss before receiving finished goods.`
            )
          }
        }
      } else {
        const totalIssuedToJobCards = completedJobCards.reduce((acc, jc) => acc.add(jc.issuedWeight), new Prisma.Decimal(0))
        if (totalIssuedToJobCards.greaterThan(0)) {
          const totalReturnedFromJobCards = completedJobCards.reduce((acc, jc) => acc.add(jc.returnedWeight), new Prisma.Decimal(0))
          const totalLossFromJobCards = completedJobCards.reduce((acc, jc) => acc.add(jc.lossWeight), new Prisma.Decimal(0))
          const previousOutputsWeight = await tx.manufacturingProductionOutput.aggregate({
            where: { manufacturingOrderId: order.id, companyId, qcStatus: { not: 'REJECTED' } },
            _sum: { grossWeight: true },
          })
          const totalAccounted = (previousOutputsWeight._sum.grossWeight ?? new Prisma.Decimal(0))
            .add(new Prisma.Decimal(dto.grossWeight))
            .add(totalReturnedFromJobCards)
            .add(totalLossFromJobCards)
          if (totalIssuedToJobCards.sub(totalAccounted).greaterThan(new Prisma.Decimal(0.001))) {
            const outstanding = totalIssuedToJobCards.sub(totalAccounted)
            throw new Error(
              `Production output receipt is restricted to Stage 6 (Production Output). ${outstanding.toFixed(3)}g unaccounted raw metal remains across artisan Job Cards. Record scrap returns or process losses before receiving finished goods.`
            )
          }
        }
      }
      const previousOrderOutputs = await tx.manufacturingProductionOutput.aggregate({
        where: { manufacturingOrderId: order.id, companyId, qcStatus: { not: 'REJECTED' } },
        _sum: { quantity: true },
      })
      const previousOrderQuantity = previousOrderOutputs._sum.quantity ?? new Prisma.Decimal(0)
      const qty = new Prisma.Decimal(dto.quantity ?? 1)
      assertOutputWithinRemainingQuantity(order.quantity, previousOrderQuantity, qty, 'the production order')
      const outputBranchId = branchId ?? order.branchId

      const product = await tx.product.findFirstOrThrow({
        where: { id: dto.productId, OR: [{ companyId }, { companyId: null }] },
      })
      let outputJobCard: { completedQuantity: Prisma.Decimal; plannedQuantity: Prisma.Decimal; labourRate: Prisma.Decimal; labourRateType: string } | null = null
      if (dto.jobCardId) {
        outputJobCard = await tx.jobCard.findFirstOrThrow({
          where: {
            id: dto.jobCardId,
            manufacturingOrderId: order.id,
            companyId,
            branchId: order.branchId,
            status: 'COMPLETED',
          },
          select: { completedQuantity: true, plannedQuantity: true, labourRate: true, labourRateType: true },
        })
        const previousJobCardOutputs = await tx.manufacturingProductionOutput.aggregate({
          where: {
            jobCardId: dto.jobCardId,
            manufacturingOrderId: order.id,
            companyId,
            qcStatus: { not: 'REJECTED' },
          },
          _sum: { quantity: true },
        })
        assertOutputWithinRemainingQuantity(
          outputJobCard.completedQuantity,
          previousJobCardOutputs._sum.quantity ?? new Prisma.Decimal(0),
          qty,
          'the completed job card'
        )
      }
      const warehouse = await tx.warehouse.findFirstOrThrow({
        where: { id: dto.warehouseId, companyId, ...(outputBranchId && { OR: [{ branchId: outputBranchId }, { branchId: null }] }) },
      })
      if (outputBranchId && warehouse.branchId && warehouse.branchId !== outputBranchId) {
        throw new Error('Output warehouse must belong to the production order branch')
      }
      if (dto.locationId) {
        await tx.warehouseLocation.findFirstOrThrow({
          where: { id: dto.locationId, warehouseId: warehouse.id, status: 'ACTIVE' },
        })
      }

      const outputNumber = `MOUT-${Date.now().toString(36).toUpperCase()}`
      const sku = `MFG-${Date.now().toString(36).toUpperCase()}`
      const grossWt = new Prisma.Decimal(dto.grossWeight)
      const netWt = new Prisma.Decimal(dto.netWeight)
      const fineWt = dto.fineWeight !== undefined ? new Prisma.Decimal(dto.fineWeight) : netWt
      const stoneWt = dto.stoneWeight !== undefined ? new Prisma.Decimal(dto.stoneWeight) : new Prisma.Decimal(0)

      const materialTransactionCosts = await tx.manufacturingMaterialTransaction.groupBy({
        by: ['transactionType'],
        where: {
          manufacturingOrderId: order.id,
          ...(dto.jobCardId ? { jobCardId: dto.jobCardId } : {}),
          transactionType: { in: ['PRODUCTION_ISSUE', 'PRODUCTION_RETURN'] },
        },
        _sum: { totalCost: true },
      })
      const issuedMaterialCost = materialTransactionCosts.find(row => row.transactionType === 'PRODUCTION_ISSUE')?._sum.totalCost
        ?? new Prisma.Decimal(0)
      const returnedMaterialCost = materialTransactionCosts.find(row => row.transactionType === 'PRODUCTION_RETURN')?._sum.totalCost
        ?? new Prisma.Decimal(0)
      const netMaterialCost = issuedMaterialCost.sub(returnedMaterialCost)
      const materialAllocationQuantity = outputJobCard?.completedQuantity ?? order.quantity
      const matCost = dto.allocatedMaterialCost !== undefined
        ? new Prisma.Decimal(dto.allocatedMaterialCost)
        : netMaterialCost.greaterThan(0) && materialAllocationQuantity.greaterThan(0)
          ? prorateCostByQuantity(netMaterialCost, materialAllocationQuantity, qty)
          : new Prisma.Decimal(0)

      let labCost: Prisma.Decimal
      if (dto.allocatedLabourCost !== undefined) {
        labCost = new Prisma.Decimal(dto.allocatedLabourCost)
      } else if (outputJobCard) {
        labCost = calculateLabourAmount(qty, grossWt, outputJobCard.labourRate, outputJobCard.labourRateType)
      } else {
        const completedLabour = await tx.jobCard.aggregate({
          where: { manufacturingOrderId: order.id, companyId, status: 'COMPLETED' },
          _sum: { labourCost: true, completedQuantity: true },
        })
        const totalCompletedQuantity = completedLabour._sum.completedQuantity ?? new Prisma.Decimal(0)
        labCost = (completedLabour._sum.labourCost ?? new Prisma.Decimal(0)).greaterThan(0) &&
          totalCompletedQuantity.greaterThan(0)
          ? prorateCostByQuantity(completedLabour._sum.labourCost!, totalCompletedQuantity, qty)
          : new Prisma.Decimal(0)
      }
      const othCost = new Prisma.Decimal(dto.allocatedOtherCost ?? 0)
      const totalCost = matCost.add(labCost).add(othCost)
      const unitCost = qty.isZero() ? totalCost : totalCost.div(qty)

      // Sequential unique barcode allocation
      let itemBarcode = dto.barcode
      if (!itemBarcode) {
        const companySuffix = companyId ? `-${companyId.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase()}` : ''
        itemBarcode = await generateSequenceCode(
          tx,
          companyId,
          `JWL${companySuffix}`,
          6,
          async (candidate) => Boolean(await tx.inventoryItem.findFirst({ where: { barcode: candidate }, select: { id: true } }))
        )
      }

      // Determine initial inventory status based on QC check
      let initialStatus: string = 'IN_STOCK'
      if (dto.qcStatus === 'REJECTED') {
        initialStatus = 'REJECTED'
      } else if (dto.qcStatus === 'REWORK_REQUIRED' || dto.qcStatus === 'PENDING') {
        initialStatus = 'IN_QC'
      }

      const resolvedDesignId = dto.designId || (order as any).designId || product.designId || null
      const resolvedCadModelId = dto.cadModelId || (order as any).cadModelId || null

      const inventoryItem = await tx.inventoryItem.create({
        data: {
          companyId,
          branchId: outputBranchId,
          productId: product.id,
          categoryId: product.categoryId ?? null,
          designId: resolvedDesignId,
          cadModelId: resolvedCadModelId,
          itemType: 'JEWELLERY',
          sku,
          barcode: itemBarcode,
          itemCode: `MFG-${product.sku}-${outputNumber}`,
          name: product.name,
          purity: product.purity ?? null,
          grossWeight: grossWt,
          netWeight: netWt,
          fineWeight: fineWt,
          stoneWeight: stoneWt,
          quantity: qty,
          unit: dto.unit ?? 'PIECE',
          costPrice: totalCost,
          sellingPrice: product.sellingPrice.isZero() ? totalCost : product.sellingPrice,
          warehouseId: dto.warehouseId,
          locationId: dto.locationId ?? null,
          status: initialStatus,
        },
      })

      const movementNumber = `MOV-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
      const ledger = await tx.inventoryLedger.create({
        data: {
          movementNumber,
          companyId,
          branchId: outputBranchId,
          destWarehouseId: dto.warehouseId,
          destLocationId: dto.locationId ?? null,
          inventoryItemId: inventoryItem.id,
          productId: product.id,
          quantity: qty,
          unit: dto.unit ?? 'PIECE',
          grossWeight: grossWt,
          netWeight: netWt,
          fineWeight: fineWt,
          movementType: 'PRODUCTION_OUTPUT',
          referenceType: 'MANUFACTURING_ORDER',
          referenceId: order.id,
          performedByUserId: userId ?? null,
          notes: dto.notes ?? null,
        },
      })

      const balance = await tx.stockBalance.findFirst({
        where: {
          companyId,
          warehouseId: dto.warehouseId,
          locationId: dto.locationId ?? null,
          productId: product.id,
        },
      })

      const isAvailable = initialStatus === 'IN_STOCK'

      if (balance) {
        await tx.stockBalance.update({
          where: { id: balance.id },
          data: {
            quantityOnHand: { increment: qty },
            ...(isAvailable ? { quantityAvailable: { increment: qty } } : {}),
            totalGrossWeight: { increment: grossWt },
            totalNetWeight: { increment: netWt },
            totalFineWeight: { increment: fineWt },
            lastMovementAt: new Date(),
          },
        })
      } else {
        await tx.stockBalance.create({
          data: {
            companyId,
            branchId: outputBranchId,
            warehouseId: dto.warehouseId,
            locationId: dto.locationId ?? null,
            productId: product.id,
            quantityOnHand: qty,
            quantityAvailable: isAvailable ? qty : new Prisma.Decimal(0),
            totalGrossWeight: grossWt,
            totalNetWeight: netWt,
            totalFineWeight: fineWt,
          },
        })
      }

      const output = await tx.manufacturingProductionOutput.create({
        data: {
          outputNumber,
          companyId,
          branchId: outputBranchId,
          manufacturingOrderId: order.id,
          jobCardId: dto.jobCardId ?? null,
          productId: product.id,
          designId: resolvedDesignId,
          cadModelId: resolvedCadModelId,
          inventoryItemId: inventoryItem.id,
          warehouseId: dto.warehouseId,
          locationId: dto.locationId ?? null,
          inventoryLedgerId: ledger.id,
          qcStatus: dto.qcStatus ?? 'APPROVED',
          quantity: qty,
          unit: dto.unit ?? 'PIECE',
          grossWeight: grossWt,
          netWeight: netWt,
          fineWeight: fineWt,
          stoneWeight: stoneWt,
          allocatedMaterialCost: matCost,
          allocatedLabourCost: labCost,
          allocatedOtherCost: othCost,
          unitCost,
          totalCost,
          idempotencyKey: dto.idempotencyKey,
          barcode: itemBarcode,
          certificateNumber: dto.certificateNumber ?? null,
          notes: dto.notes ?? null,
        },
        include: {
          inventoryItem: true,
          product: true,
          warehouse: true,
        },
      })

      // If finished goods passed quality approval (IN_STOCK) and is finished jewellery, auto-generate tag
      const isEligibleForRetailTag =
        initialStatus === 'IN_STOCK' &&
        inventoryItem.itemType === 'JEWELLERY' &&
        !['BULLION', 'RAW_METAL', 'LOOSE_DIAMOND', 'LOOSE_GEMSTONE'].includes(product.productType?.toUpperCase() ?? '')

      if (isEligibleForRetailTag) {
        try {
          const productCategory = product.categoryId
            ? await tx.productCategory.findFirst({
                where: { id: product.categoryId },
                select: { name: true },
              })
            : null
          await createTagInTransaction(tx, {
            inventoryItemId: inventoryItem.id,
            companyId,
            branchId: outputBranchId,
            categoryName: productCategory?.name ?? undefined,
            metalName: product.metalType ?? undefined,
            purity: product.purity ?? undefined,
            grossWeight: grossWt.toNumber(),
            netWeight: netWt.toNumber(),
            fineWeight: fineWt.toNumber(),
            price: product.sellingPrice.isZero() ? totalCost.toNumber() : product.sellingPrice.toNumber(),
          })
        } catch (tagErr) {
          console.warn('[createProductionOutput] Auto tag generation skipped or failed:', tagErr)
        }
      }

      const outputQuantityAfterCreate = previousOrderQuantity.add(qty)
      const isApprovedOutput = initialStatus === 'IN_STOCK'
      const shouldComplete = isApprovedOutput && outputQuantityAfterCreate.greaterThanOrEqualTo(order.quantity)
      const waitingForQc = !isApprovedOutput && outputQuantityAfterCreate.greaterThanOrEqualTo(order.quantity)

      await tx.manufacturingOrder.update({
        where: { id: order.id },
        data: {
          actualWeight: { increment: grossWt },
          totalLabourCost: { increment: labCost },
          totalOtherCost: { increment: othCost },
          totalCost: { increment: labCost.add(othCost) },
          ...(shouldComplete
            ? { status: 'COMPLETED', actualEndDate: new Date() }
            : waitingForQc
              ? { status: 'IN_QC' }
              : {}),
        },
      })

      if (order.salesOrderId) {
        await syncSalesOrderStatusFromManufacturing(order.salesOrderId, tx)
      }

      // Automatic Double-Entry Accounting
      const materialVal = Number(matCost) > 0 ? Number(matCost) : Number(netWt) * 6500
      const labourVal = Number(labCost) || 0
      if (materialVal > 0) {
        await accountingEngine.postManufacturingOutput(
          {
            id: output.id,
            companyId,
            branchId: outputBranchId,
            outputNumber: output.outputNumber,
            orderNo: order.orderNumber,
            materialCost: Math.round(materialVal),
            labourCost: Math.round(labourVal),
          },
          tx
        )
      }

      return output
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const existing = await prisma.manufacturingProductionOutput.findFirst({
          where: scope,
          include: { inventoryItem: true, product: true, warehouse: true, manufacturingOrder: true },
        })
        if (existing) return reuseProductionOutput(existing, dto)
      }
      throw error
    }
  }

  async findProductionOutputs(
    scope: ScopeOptions,
    query?: { manufacturingOrderId?: string | undefined; productId?: string | undefined }
  ) {
    return prisma.manufacturingProductionOutput.findMany({
      where: {
        companyId: scope.companyId,
        ...(scope.branchId ? { OR: [{ branchId: scope.branchId }, { branchId: null }] } : {}),
        ...(query?.manufacturingOrderId && { manufacturingOrderId: query.manufacturingOrderId }),
        ...(query?.productId && { productId: query.productId }),
      },
      include: {
        product: true,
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
        cadModel: {
          select: {
            id: true,
            cadNumber: true,
            name: true,
            version: true,
            status: true,
            previewUrl: true,
          },
        },
        inventoryItem: true,
        warehouse: true,
        manufacturingOrder: true,
        jobCard: true,
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async updateProductionOutputQc(
    id: string,
    qcStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | 'REWORK_REQUIRED',
    companyId: string,
    branchId?: string | undefined
  ) {
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "ManufacturingProductionOutput"
        WHERE "id" = ${id} AND "companyId" = ${companyId}
        FOR UPDATE
      `
      const output = await tx.manufacturingProductionOutput.findFirstOrThrow({
        where: { id, companyId, ...(branchId && { branchId }) },
        include: { inventoryItem: true, manufacturingOrder: true },
      })
      if (output.qcStatus === qcStatus) return output

      const wasAvailable = output.qcStatus === 'APPROVED'
      const becomesAvailable = qcStatus === 'APPROVED'
      const inventoryStatus = qcStatus === 'APPROVED'
        ? 'IN_STOCK'
        : qcStatus === 'REJECTED'
          ? 'REJECTED'
          : 'IN_QC'

      if (output.inventoryItemId) {
        const itemUpdate = await tx.inventoryItem.updateMany({
          where: { id: output.inventoryItemId, companyId },
          data: { status: inventoryStatus },
        })
        if (itemUpdate.count !== 1) {
          throw new Error('Production output inventory item could not be updated for QC')
        }
      }

      if (wasAvailable !== becomesAvailable) {
        const balanceWhere = {
          companyId,
          warehouseId: output.warehouseId,
          locationId: output.locationId,
          productId: output.productId,
        }
        if (becomesAvailable) {
          const balanceUpdate = await tx.stockBalance.updateMany({
            where: balanceWhere,
            data: { quantityAvailable: { increment: output.quantity } },
          })
          if (balanceUpdate.count !== 1) {
            throw new Error('Stock balance not found while approving production output')
          }
        } else {
          const balanceUpdate = await tx.stockBalance.updateMany({
            where: { ...balanceWhere, quantityAvailable: { gte: output.quantity } },
            data: { quantityAvailable: { decrement: output.quantity } },
          })
          if (balanceUpdate.count !== 1) {
            throw new Error('Insufficient available quantity to change production output QC status')
          }
        }
      }

      const updated = await tx.manufacturingProductionOutput.update({
        where: { id: output.id },
        data: { qcStatus },
        include: { inventoryItem: true, product: true, warehouse: true, manufacturingOrder: true },
      })
      const allOutputs = await tx.manufacturingProductionOutput.aggregate({
        where: {
          manufacturingOrderId: output.manufacturingOrderId,
          companyId,
          qcStatus: { not: 'REJECTED' },
        },
        _sum: { quantity: true },
      })
      const approvedOutputs = await tx.manufacturingProductionOutput.aggregate({
        where: { manufacturingOrderId: output.manufacturingOrderId, companyId, qcStatus: 'APPROVED' },
        _sum: { quantity: true },
      })
      const totalOutputQuantity = allOutputs._sum.quantity ?? new Prisma.Decimal(0)
      const approvedOutputQuantity = approvedOutputs._sum.quantity ?? new Prisma.Decimal(0)
      if (approvedOutputQuantity.greaterThanOrEqualTo(output.manufacturingOrder.quantity)) {
        await tx.manufacturingOrder.update({
          where: { id: output.manufacturingOrderId },
          data: { status: 'COMPLETED', actualEndDate: new Date() },
        })
      } else if (totalOutputQuantity.greaterThanOrEqualTo(output.manufacturingOrder.quantity)) {
        await tx.manufacturingOrder.update({
          where: { id: output.manufacturingOrderId },
          data: { status: 'IN_QC' },
        })
      } else if (['IN_QC', 'COMPLETED'].includes(output.manufacturingOrder.status)) {
        await tx.manufacturingOrder.update({
          where: { id: output.manufacturingOrderId },
          data: { status: 'IN_PROGRESS', actualEndDate: null },
        })
      }
      return updated
    })
  }

  // ==========================================
  // 7. WASTAGE & RECOVERY
  // ==========================================

  async createWastageRecovery(
    dto: CreateWastageRecoveryDto,
    companyId: string,
    branchId?: string | undefined,
    userId?: string | undefined
  ) {
    const existing = await prisma.manufacturingWastageRecovery.findUnique({
      where: { idempotencyKey: dto.idempotencyKey },
      include: { product: true, warehouse: true, inventoryLedger: true, manufacturingOrder: true },
    })
    if (existing) return reuseWastageRecovery(existing, companyId, dto)

    try {
      return await prisma.$transaction(async (tx) => {
        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "ManufacturingOrder"
          WHERE "id" = ${dto.manufacturingOrderId}
            AND "companyId" = ${companyId}
          FOR UPDATE
        `
        const order = await tx.manufacturingOrder.findFirstOrThrow({
          where: { id: dto.manufacturingOrderId, companyId, ...(branchId && { branchId }) },
          select: { id: true, branchId: true },
        })
        const priorRecovery = await tx.manufacturingWastageRecovery.findUnique({
          where: { idempotencyKey: dto.idempotencyKey },
          include: { product: true, warehouse: true, inventoryLedger: true, manufacturingOrder: true },
        })
        if (priorRecovery) return reuseWastageRecovery(priorRecovery, companyId, dto)
        let product = await tx.product.findFirst({
          where: {
            id: dto.productId,
            status: 'ACTIVE',
            unit: { in: ['GRAM', 'GRAMS', 'G', 'gram', 'grams', 'g'] },
            productType: { in: ['RAW_MATERIAL', 'GOLD_BULLION', 'SILVER_BULLION', 'PLATINUM_BULLION', 'SCRAP'] },
            AND: [
              { OR: [{ companyId }, { companyId: null }] },
              ...(branchId ? [{ OR: [{ branchId }, { branchId: null }] }] : []),
            ],
          },
        })
        if (!product) {
          product = await tx.product.findFirst({
            where: {
              id: dto.productId,
              status: 'ACTIVE',
              AND: [
                { OR: [{ companyId }, { companyId: null }] },
                ...(branchId ? [{ OR: [{ branchId }, { branchId: null }] }] : []),
              ],
            },
          })
        }
        if (!product) {
          throw new Error('Selected scrap or raw material inventory product was not found or is inactive for this company')
        }
        if (dto.metalType && product.metalType && dto.metalType.toUpperCase() !== product.metalType.toUpperCase()) {
          throw new Error('Selected scrap product does not match the recorded metal type')
        }
        if (dto.purity && product.purity &&
          calculateFineWeight(1, dto.purity) !== calculateFineWeight(1, product.purity)) {
          throw new Error('Selected scrap product does not match the recorded metal purity')
        }

        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "Product"
          WHERE "id" = ${product.id}
          FOR UPDATE
        `
        const warehouse = await tx.warehouse.findFirstOrThrow({
          where: {
            id: dto.warehouseId,
            companyId,
            status: 'ACTIVE',
            ...(branchId && { OR: [{ branchId }, { branchId: null }] }),
          },
          select: { id: true, branchId: true },
        })
        if (order.branchId && warehouse.branchId && warehouse.branchId !== order.branchId) {
          throw new Error('Wastage warehouse must belong to the production order branch')
        }

        const grossWt = new Prisma.Decimal(dto.grossWeight)
        const netWt = new Prisma.Decimal(dto.netWeight)
        const fineWt = dto.fineWeight !== undefined ? new Prisma.Decimal(dto.fineWeight) : netWt
        const expectedRec = dto.expectedRecoveryWeight !== undefined
          ? new Prisma.Decimal(dto.expectedRecoveryWeight)
          : fineWt
        const actualRec = dto.actualRecoveryWeight !== undefined
          ? new Prisma.Decimal(dto.actualRecoveryWeight)
          : fineWt
        if (actualRec.lessThanOrEqualTo(0)) {
          throw new Error('Actual recovered weight must be greater than zero to post a stock receipt')
        }
        const estVal = dto.estimatedValue !== undefined
          ? new Prisma.Decimal(dto.estimatedValue)
          : product.costPrice.mul(actualRec)

        const recovery = await tx.manufacturingWastageRecovery.create({
          data: {
            recoveryNumber: `REC-${randomUUID()}`,
            idempotencyKey: dto.idempotencyKey,
            companyId,
            branchId: branchId ?? order.branchId,
            manufacturingOrderId: order.id,
            productId: product.id,
            warehouseId: warehouse.id,
            itemType: dto.itemType,
            metalType: dto.metalType ?? product.metalType,
            purity: dto.purity ?? product.purity,
            grossWeight: grossWt,
            netWeight: netWt,
            fineWeight: fineWt,
            expectedRecoveryWeight: expectedRec,
            actualRecoveryWeight: actualRec,
            estimatedValue: estVal,
            dispositionStatus: 'HELD',
            notes: dto.notes ?? null,
          },
        })

        const stockFineWeight = new Prisma.Decimal(calculateFineWeight(actualRec.toNumber(), product.purity ?? dto.purity))
        const balance = await tx.stockBalance.findFirst({
          where: { companyId, warehouseId: warehouse.id, locationId: null, productId: product.id },
        })
        if (balance) {
          await tx.stockBalance.update({
            where: { id: balance.id },
            data: {
              quantityOnHand: { increment: actualRec },
              quantityAvailable: { increment: actualRec },
              totalGrossWeight: { increment: actualRec },
              totalNetWeight: { increment: actualRec },
              totalFineWeight: { increment: stockFineWeight },
              lastMovementAt: new Date(),
            },
          })
        } else {
          await tx.stockBalance.create({
            data: {
              companyId,
              branchId: branchId ?? order.branchId,
              warehouseId: warehouse.id,
              locationId: null,
              productId: product.id,
              quantityOnHand: actualRec,
              quantityAvailable: actualRec,
              totalGrossWeight: actualRec,
              totalNetWeight: actualRec,
              totalFineWeight: stockFineWeight,
            },
          })
        }

        const ledger = await tx.inventoryLedger.create({
          data: {
            movementNumber: `MOV-MFG-${randomUUID()}`,
            companyId,
            branchId: branchId ?? order.branchId,
            destWarehouseId: warehouse.id,
            productId: product.id,
            quantity: actualRec,
            unit: 'GRAM',
            grossWeight: actualRec,
            netWeight: actualRec,
            fineWeight: stockFineWeight,
            movementType: 'PRODUCTION_WASTAGE_RECOVERY',
            referenceType: 'MANUFACTURING_WASTAGE_RECOVERY',
            referenceId: recovery.id,
            performedByUserId: userId ?? null,
            notes: dto.notes ?? `Wastage recovery ${recovery.recoveryNumber} received into inventory`,
          },
        })
        return tx.manufacturingWastageRecovery.update({
          where: { id: recovery.id },
          data: { inventoryLedgerId: ledger.id },
          include: { product: true, warehouse: true, inventoryLedger: true, manufacturingOrder: true },
        })
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const priorRecovery = await prisma.manufacturingWastageRecovery.findUnique({
          where: { idempotencyKey: dto.idempotencyKey },
          include: { product: true, warehouse: true, inventoryLedger: true, manufacturingOrder: true },
        })
        if (priorRecovery) return reuseWastageRecovery(priorRecovery, companyId, dto)
      }
      throw error
    }
  }

  async findWastageRecoveries(
    scope: ScopeOptions,
    query?: { manufacturingOrderId?: string | undefined; dispositionStatus?: string | undefined }
  ) {
    return prisma.manufacturingWastageRecovery.findMany({
      where: {
        companyId: scope.companyId,
        ...(scope.branchId ? { OR: [{ branchId: scope.branchId }, { branchId: null }] } : {}),
        ...(query?.manufacturingOrderId && { manufacturingOrderId: query.manufacturingOrderId }),
        ...(query?.dispositionStatus && { dispositionStatus: query.dispositionStatus }),
      },
      include: {
        manufacturingOrder: true,
        product: true,
        warehouse: true,
        inventoryLedger: true,
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async updateWastageRecoveryStatus(
    id: string,
    dispositionStatus: string,
    companyId: string,
    branchId?: string | undefined,
    userId?: string | undefined
  ) {
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "ManufacturingWastageRecovery"
        WHERE "id" = ${id} AND "companyId" = ${companyId}
        FOR UPDATE
      `
      const recovery = await tx.manufacturingWastageRecovery.findFirstOrThrow({
        where: { id, companyId, ...(branchId && { branchId }) },
        include: { product: true, warehouse: true, manufacturingOrder: true },
      })
      if (recovery.dispositionStatus === dispositionStatus) return recovery
      if (!recovery.productId || !recovery.warehouseId) {
        throw new Error('This legacy wastage recovery has no inventory product or warehouse mapping')
      }

      const wasInStock = !['SENT_FOR_MELTING', 'DISCARDED'].includes(recovery.dispositionStatus)
      const becomesInStock = !['SENT_FOR_MELTING', 'DISCARDED'].includes(dispositionStatus)
      if (wasInStock !== becomesInStock) {
        const actualRec = recovery.actualRecoveryWeight
        const stockFineWeight = new Prisma.Decimal(
          calculateFineWeight(actualRec.toNumber(), recovery.product?.purity ?? recovery.purity)
        )
        const balanceWhere = {
          companyId,
          warehouseId: recovery.warehouseId,
          locationId: null,
          productId: recovery.productId,
        }
        if (becomesInStock) {
          const balance = await tx.stockBalance.findFirst({ where: balanceWhere })
          if (balance) {
            await tx.stockBalance.update({
              where: { id: balance.id },
              data: {
                quantityOnHand: { increment: actualRec },
                quantityAvailable: { increment: actualRec },
                totalGrossWeight: { increment: actualRec },
                totalNetWeight: { increment: actualRec },
                totalFineWeight: { increment: stockFineWeight },
                lastMovementAt: new Date(),
              },
            })
          } else {
            await tx.stockBalance.create({
              data: {
                companyId,
                branchId: recovery.branchId,
                warehouseId: recovery.warehouseId,
                locationId: null,
                productId: recovery.productId,
                quantityOnHand: actualRec,
                quantityAvailable: actualRec,
                totalGrossWeight: actualRec,
                totalNetWeight: actualRec,
                totalFineWeight: stockFineWeight,
              },
            })
          }
        } else {
          const balanceUpdate = await tx.stockBalance.updateMany({
            where: {
              ...balanceWhere,
              quantityOnHand: { gte: actualRec },
              quantityAvailable: { gte: actualRec },
              totalGrossWeight: { gte: actualRec },
              totalNetWeight: { gte: actualRec },
              totalFineWeight: { gte: stockFineWeight },
            },
            data: {
              quantityOnHand: { decrement: actualRec },
              quantityAvailable: { decrement: actualRec },
              totalGrossWeight: { decrement: actualRec },
              totalNetWeight: { decrement: actualRec },
              totalFineWeight: { decrement: stockFineWeight },
              lastMovementAt: new Date(),
            },
          })
          if (balanceUpdate.count !== 1) {
            throw new Error('Wastage recovery stock is not available for this disposition')
          }
        }

        await tx.inventoryLedger.create({
          data: {
            movementNumber: `MOV-MFG-${randomUUID()}`,
            companyId,
            branchId: recovery.branchId,
            ...(becomesInStock
              ? { destWarehouseId: recovery.warehouseId }
              : { sourceWarehouseId: recovery.warehouseId }),
            productId: recovery.productId,
            quantity: actualRec,
            unit: 'GRAM',
            grossWeight: actualRec,
            netWeight: actualRec,
            fineWeight: stockFineWeight,
            movementType: becomesInStock ? 'PRODUCTION_WASTAGE_RECOVERY' : 'PRODUCTION_WASTAGE_DISPOSITION',
            referenceType: 'MANUFACTURING_WASTAGE_RECOVERY',
            referenceId: recovery.id,
            performedByUserId: userId ?? null,
            notes: `Wastage recovery ${recovery.recoveryNumber} disposition changed from ${recovery.dispositionStatus} to ${dispositionStatus}`,
          },
        })
      }

      return tx.manufacturingWastageRecovery.update({
        where: { id: recovery.id },
        data: { dispositionStatus },
        include: { product: true, warehouse: true, inventoryLedger: true, manufacturingOrder: true },
      })
    })
  }

  // ==========================================
  // 8. COSTING & DASHBOARD METRICS
  // ==========================================

  async getManufacturingDashboardMetrics(scope: ScopeOptions) {
    const whereScope = {
      companyId: scope.companyId,
      ...(scope.branchId ? { OR: [{ branchId: scope.branchId }, { branchId: null }] } : {}),
    }

    const [
      totalOrders,
      draftOrders,
      submittedOrders,
      readyForIssueOrders,
      inProductionOrders,
      onHoldOrders,
      awaitingQcOrders,
      partiallyCompletedOrders,
      completedOrders,
      cancelledOrders,
      totalJobCards,
      inProgressJobCards,
      pendingJobCards,
      outputs,
      outputCosts,
      issuedAgg,
    ] = await Promise.all([
      prisma.manufacturingOrder.count({ where: whereScope }),
      prisma.manufacturingOrder.count({ where: { ...whereScope, status: 'DRAFT' } }),
      prisma.manufacturingOrder.count({ where: { ...whereScope, status: 'SUBMITTED' } }),
      prisma.manufacturingOrder.count({ where: { ...whereScope, status: 'APPROVED' } }),
      prisma.manufacturingOrder.count({ where: { ...whereScope, status: 'IN_PROGRESS' } }),
      prisma.manufacturingOrder.count({ where: { ...whereScope, status: 'ON_HOLD' } }),
      prisma.manufacturingOrder.count({ where: { ...whereScope, status: 'IN_QC' } }),
      prisma.manufacturingOrder.count({ where: { ...whereScope, status: 'PARTIALLY_COMPLETED' } }),
      prisma.manufacturingOrder.count({ where: { ...whereScope, status: 'COMPLETED' } }),
      prisma.manufacturingOrder.count({ where: { ...whereScope, status: 'CANCELLED' } }),
      prisma.jobCard.count({ where: whereScope }),
      prisma.jobCard.count({
        where: {
          ...whereScope,
          status: 'IN_PROGRESS',
        },
      }),
      prisma.jobCard.count({
        where: {
          ...whereScope,
          status: { in: ['PENDING', 'ASSIGNED'] },
        },
      }),
      prisma.manufacturingProductionOutput.aggregate({
        where: { ...whereScope, qcStatus: 'APPROVED' },
        _sum: {
          quantity: true,
          grossWeight: true,
        },
      }),
      prisma.manufacturingProductionOutput.aggregate({
        where: whereScope,
        _sum: { totalCost: true },
      }),
      prisma.manufacturingMaterialTransaction.aggregate({
        where: { ...whereScope, transactionType: 'PRODUCTION_ISSUE' },
        _sum: { grossWeight: true },
      }),
    ])

    const wastageAgg = await prisma.manufacturingWastageRecovery.aggregate({
      where: whereScope,
      _sum: {
        grossWeight: true,
        actualRecoveryWeight: true,
        estimatedValue: true,
      },
    })

    return {
      totalOrders,
      activeOrders: submittedOrders + readyForIssueOrders + inProductionOrders + onHoldOrders + awaitingQcOrders + partiallyCompletedOrders,
      draftOrders,
      submittedOrders,
      readyForIssueOrders,
      inProductionOrders,
      awaitingQcOrders,
      partiallyCompletedOrders,
      completedOrders,
      cancelledOrders,
      totalJobCards,
      inProgressJobCards,
      pendingJobCards,
      totalFinishedQty: outputs?._sum?.quantity != null ? Number(outputs._sum.quantity) : 0,
      totalFinishedWeight: outputs?._sum?.grossWeight != null ? Number(outputs._sum.grossWeight) : 0,
      totalProductionCost: outputCosts?._sum?.totalCost != null ? Number(outputCosts._sum.totalCost) : 0,
      totalIssuedWeight: issuedAgg?._sum?.grossWeight != null ? Number(issuedAgg._sum.grossWeight) : 0,
      totalScrapWeight: wastageAgg?._sum?.grossWeight != null ? Number(wastageAgg._sum.grossWeight) : 0,
      totalRecoveredWeight: wastageAgg?._sum?.actualRecoveryWeight != null ? Number(wastageAgg._sum.actualRecoveryWeight) : 0,
      totalRecoveredValue: wastageAgg?._sum?.estimatedValue != null ? Number(wastageAgg._sum.estimatedValue) : 0,
    }
  }
}
