import { randomUUID } from 'node:crypto'
import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { generateSequenceCode } from '../common/utils/sequence'
import { recordAuditEvent } from '../audit/audit.service'
import {
  METAL_PURITY_CATALOG,
  assertPurityMatchesMetal,
  calculateMeltingMassBalance,
  resolveAlloyPreciousContributionPercent,
  type MeltingMetalType,
  type MeltingProcessType,
} from './melting-calculations'
import {
  getCompanyAllowSelfApproval,
  resolveAssignedMeltingApprover,
  resolveEligibleMeltingApprovers,
  syncMeltingApprovalRequestOnSubmit,
} from './melting-approval.helper'
import { notificationsRepository } from '../notifications/notifications.repository'
import type {
  CompleteMeltingBatchDto,
  CreateMeltingAttachmentDto,
  CreateMetalMeltingDto,
  UpdateMetalMeltingDto,
} from './metals.types'

const MAX_WEIGHT = new Prisma.Decimal('99999999.9999')

const MELTING_BULLION_ITEM_TYPES = new Set([
  'GOLD_BULLION',
  'SILVER_BULLION',
  'PLATINUM_BULLION',
  'RAW_MATERIAL',
  'GOLD',
  'SILVER',
  'PLATINUM',
  'BULLION',
])

const MELTING_FULL_INCLUDE = {
  warehouse: { select: { id: true, name: true, status: true, branchId: true, branch: { select: { id: true, name: true } } } },
  sourceWarehouse: { select: { id: true, name: true, status: true, branchId: true } },
  sourceLocation: { select: { id: true, warehouseId: true, zone: true, rack: true, bin: true, barcode: true, status: true, description: true } },
  destinationLocation: { select: { id: true, warehouseId: true, zone: true, rack: true, bin: true, barcode: true, status: true, description: true } },
  operatorEmployee: { select: { id: true, name: true, phone: true, department: { select: { name: true } }, designation: { select: { name: true } } } },
  supervisor: { select: { id: true, name: true, email: true, role: true } },
  approvalRequest: {
    select: {
      id: true,
      requestNumber: true,
      status: true,
      approverId: true,
      decisionReason: true,
      decisionAt: true,
      approver: { select: { id: true, name: true, email: true } },
      requester: { select: { id: true, name: true, email: true } },
      auditLogs: { orderBy: { createdAt: 'desc' as const } },
    },
  },
  supplier: { select: { id: true, name: true, businessName: true, phone: true } },
  customer: { select: { id: true, firstName: true, lastName: true, mobile: true } },
  karigar: { select: { id: true, code: true, name: true, workshopName: true, phone: true } },
  inputs: {
    include: {
      inventoryItem: {
        select: { id: true, itemCode: true, sku: true, name: true, batchLot: true, status: true, warehouseId: true, locationId: true, purity: true, grossWeight: true, netWeight: true, fineWeight: true },
      },
    },
    orderBy: { createdAt: 'asc' as const },
  },
  alloys: {
    include: {
      inventoryItem: {
        select: { id: true, itemCode: true, sku: true, name: true, batchLot: true, status: true, warehouseId: true, locationId: true, purity: true, netWeight: true },
      },
    },
    orderBy: { createdAt: 'asc' as const },
  },
  attachments: {
    orderBy: { uploadedAt: 'desc' as const },
  },
  auditLogs: {
    orderBy: { createdAt: 'desc' as const },
  },
} satisfies Prisma.MetalMeltingInclude

export interface MeltingActor {
  userId?: string | undefined
  actorName?: string | undefined
  companyId: string
  branchId?: string | undefined
  ip?: string | undefined
  device?: string | undefined
}

function resolveBullionMetalType(itemType?: string | null, purity?: string | null, name?: string | null): MeltingMetalType {
  const upperType = (itemType || '').toUpperCase()
  const upperPurity = (purity || '').toUpperCase()
  const upperName = (name || '').toUpperCase()
  if (upperType.includes('SILVER') || ['925', '900', '800'].includes(upperPurity) || upperName.includes('SILVER')) {
    if (!upperType.includes('PLATINUM') && !upperName.includes('PLATINUM')) return 'SILVER'
  }
  if (upperType.includes('PLATINUM') || ['950', '850'].includes(upperPurity) || upperName.includes('PLATINUM')) {
    return 'PLATINUM'
  }
  return 'GOLD'
}

export class MeltingRepository {
  async generateMeltingNumber(tx: Prisma.TransactionClient, companyId: string) {
    return generateSequenceCode(
      tx,
      companyId,
      'MELT',
      6,
      async (code) => !!(await tx.metalMelting.findUnique({ where: { meltingNumber: code }, select: { id: true } }))
    )
  }

  async generateMovementNumber(tx: Prisma.TransactionClient, companyId: string, prefix = 'LEDGER-MELT') {
    return generateSequenceCode(
      tx,
      companyId,
      prefix,
      6,
      async (code) => !!(await tx.inventoryLedger.findUnique({ where: { movementNumber: code }, select: { id: true } }))
    )
  }

  async generateMetalLedgerTxNumber(tx: Prisma.TransactionClient, companyId: string) {
    return generateSequenceCode(
      tx,
      companyId,
      'MLREF',
      6,
      async (code) => !!(await tx.metalLedgerReference.findUnique({ where: { transactionNumber: code }, select: { id: true } }))
    )
  }

  async generateSku(tx: Prisma.TransactionClient, companyId: string, prefix = 'BAR-SKU') {
    return generateSequenceCode(
      tx,
      companyId,
      prefix,
      6,
      async (code) => !!(await tx.inventoryItem.findUnique({ where: { sku: code }, select: { id: true } }))
    )
  }

  async generateReceiptNumber(tx: Prisma.TransactionClient, companyId: string) {
    return generateSequenceCode(
      tx,
      companyId,
      'MRCP',
      6,
      async (code) => !!(await tx.metalReceipt.findUnique({ where: { receiptNumber: code }, select: { id: true } }))
    )
  }

  async previewNextMeltingNumber(companyId: string): Promise<{ nextMeltingNumber: string; nextBatchLot: string }> {
    const [counter, latest] = await Promise.all([
      prisma.tagCounter.findFirst({ where: { prefix: 'MELT' }, orderBy: { lastValue: 'desc' } }),
      prisma.metalMelting.findFirst({
        where: { companyId, meltingNumber: { startsWith: 'MELT-' } },
        orderBy: { createdAt: 'desc' },
        select: { meltingNumber: true },
      }),
    ])
    let nextVal = (counter?.lastValue ?? 0) + 1
    if (latest?.meltingNumber) {
      const m = latest.meltingNumber.match(/^MELT-(\d+)$/)
      if (m?.[1]) {
        const parsed = parseInt(m[1], 10)
        if (!Number.isNaN(parsed) && parsed >= nextVal) {
          nextVal = parsed + 1
        }
      }
    }
    const numStr = String(nextVal).padStart(6, '0')
    return {
      nextMeltingNumber: `MELT-${numStr}`,
      nextBatchLot: `MELT-LOT-${numStr}`,
    }
  }

  async getMeltingLookups(companyId: string, branchId?: string) {
    const branchScope = branchId ? { OR: [{ branchId }, { branchId: null }] } : {}
    const [
      warehouses,
      stockItems,
      activeBatches,
      employees,
      users,
      karigars,
      karigarIssues,
      suppliers,
      customers,
      preview,
    ] = await Promise.all([
      prisma.warehouse.findMany({
        where: { companyId, status: 'ACTIVE', ...branchScope },
        include: {
          branch: { select: { id: true, name: true } },
          locations: {
            where: { status: 'ACTIVE' },
            orderBy: [{ zone: 'asc' }, { bin: 'asc' }],
          },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.inventoryItem.findMany({
        where: {
          companyId,
          ...branchScope,
          status: 'IN_STOCK',
          netWeight: { gt: 0 },
          OR: [
            { itemType: { in: Array.from(MELTING_BULLION_ITEM_TYPES) } },
            { itemCode: { startsWith: 'SCRAP-' } },
            { itemCode: { startsWith: 'BAR-CODE-' } },
            { itemCode: { startsWith: 'RET-' } },
          ],
        },
        include: {
          warehouse: { select: { id: true, name: true, status: true } },
          location: { select: { id: true, zone: true, rack: true, bin: true, barcode: true, status: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.metalMelting.findMany({
        where: {
          companyId,
          status: { in: ['APPROVED', 'IN_PROGRESS', 'COMPLETED'] },
          postedAt: null,
        },
        include: {
          inputs: { select: { inventoryItemId: true, netWeight: true } },
          alloys: { select: { sourceType: true, inventoryItemId: true, alloyWeight: true } },
        },
      }),
      prisma.employee.findMany({
        where: { companyId, status: 'ACTIVE', ...branchScope },
        select: {
          id: true,
          name: true,
          phone: true,
          department: { select: { name: true } },
          designation: { select: { name: true } },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.user.findMany({
        where: {
          OR: [
            { companyMemberships: { some: { companyId } } },
            { branchMemberships: { some: { companyId } } },
          ],
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          companyMemberships: {
            where: { companyId },
            select: { role: { select: { code: true, permissions: { select: { permissionCode: true } } } } },
          },
          branchMemberships: {
            where: { companyId },
            select: { branchId: true, role: { select: { code: true, permissions: { select: { permissionCode: true } } } } },
          },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.karigar.findMany({
        where: { companyId, status: 'ACTIVE', ...branchScope },
        select: { id: true, code: true, name: true, workshopName: true, phone: true, specialization: true },
        orderBy: { name: 'asc' },
      }),
      prisma.karigarMaterialMovement.findMany({
        where: { companyId, movementType: 'ISSUE', ...branchScope },
        include: {
          karigar: { select: { id: true, name: true, code: true } },
          product: { select: { id: true, name: true, sku: true, metalType: true, purity: true } },
          warehouse: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 40,
      }),
      prisma.supplier.findMany({
        where: { companyId, status: 'ACTIVE', ...branchScope },
        select: { id: true, name: true, businessName: true, phone: true },
        orderBy: { name: 'asc' },
      }),
      prisma.customer.findMany({
        where: { companyId, status: 'ACTIVE', ...branchScope },
        select: { id: true, firstName: true, lastName: true, mobile: true },
        orderBy: { firstName: 'asc' },
        take: 100,
      }),
      this.previewNextMeltingNumber(companyId),
    ])

    // Compute reserved net weights across unposted active batches
    const reservedByItem = new Map<string, Prisma.Decimal>()
    for (const b of activeBatches) {
      for (const inp of b.inputs) {
        if (inp.inventoryItemId) {
          const prev = reservedByItem.get(inp.inventoryItemId) || new Prisma.Decimal(0)
          reservedByItem.set(inp.inventoryItemId, prev.add(inp.netWeight || 0))
        }
      }
      for (const al of b.alloys) {
        if (al.sourceType === 'INVENTORY_ITEM' && al.inventoryItemId) {
          const prev = reservedByItem.get(al.inventoryItemId) || new Prisma.Decimal(0)
          reservedByItem.set(al.inventoryItemId, prev.add(al.alloyWeight || 0))
        }
      }
    }

    const eligibleStock = stockItems
      .map((item) => {
        const net = new Prisma.Decimal(item.netWeight || 0)
        const reserved = reservedByItem.get(item.id) || new Prisma.Decimal(0)
        const availableNet = Prisma.Decimal.max(new Prisma.Decimal(0), net.sub(reserved))
        const metalType = resolveBullionMetalType(item.itemType, item.purity, item.name)
        return {
          id: item.id,
          itemCode: item.itemCode,
          sku: item.sku,
          name: item.name,
          itemType: item.itemType,
          metalType,
          purity: item.purity || (metalType === 'SILVER' ? '925' : metalType === 'PLATINUM' ? '950' : '22K'),
          batchLot: item.batchLot,
          grossWeight: Number(item.grossWeight),
          netWeight: Number(item.netWeight),
          fineWeight: Number(item.fineWeight),
          reservedNetWeight: reserved.toNumber(),
          availableNetWeight: availableNet.toNumber(),
          warehouseId: item.warehouseId,
          warehouseName: item.warehouse?.name || 'Main Vault',
          locationId: item.locationId,
          binCode: item.location?.bin || null,
          vaultZone: item.location?.zone || null,
        }
      })
      .filter((s) => s.availableNetWeight > 0)

    const [approvers, allowSelfApproval] = await Promise.all([
      resolveEligibleMeltingApprovers(prisma, companyId, branchId),
      getCompanyAllowSelfApproval(prisma, companyId),
    ])

    return {
      nextMeltingNumber: preview.nextMeltingNumber,
      nextBatchLot: preview.nextBatchLot,
      purities: METAL_PURITY_CATALOG,
      warehouses,
      eligibleStock,
      employees,
      approvers: approvers.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        isBranchScopedMatch: u.isBranchScopedMatch,
      })),
      approvalPolicy: {
        allowSelfApproval,
        enforceMakerChecker: !allowSelfApproval,
      },
      karigars,
      karigarIssues,
      suppliers,
      customers,
    }
  }

  private async validateCascadingDestination(
    tx: Prisma.TransactionClient,
    companyId: string,
    branchId: string | undefined | null,
    warehouseId: string,
    destinationLocationId?: string | null,
    destinationVaultName?: string | null,
    requireBinIfConfigured = false
  ) {
    const warehouse = await tx.warehouse.findFirst({
      where: { id: warehouseId, companyId },
      include: {
        locations: { select: { id: true, zone: true, rack: true, bin: true, status: true, barcode: true } },
      },
    })
    if (!warehouse) {
      throw new Error(`INVALID_DESTINATION: Destination warehouse '${warehouseId}' was not found in this company.`)
    }
    if (warehouse.status !== 'ACTIVE') {
      throw new Error(`INVALID_DESTINATION: Destination warehouse '${warehouse.name}' is ${warehouse.status} and cannot receive stock.`)
    }
    if (branchId && warehouse.branchId && warehouse.branchId !== branchId) {
      throw new Error(`INVALID_DESTINATION: Destination warehouse '${warehouse.name}' belongs to another branch.`)
    }

    let destinationLocation: { id: string; warehouseId: string; zone: string | null; bin: string; status: string } | null = null
    if (destinationLocationId?.trim()) {
      const loc = await tx.warehouseLocation.findUnique({
        where: { id: destinationLocationId.trim() },
      })
      if (!loc) {
        throw new Error(`INVALID_DESTINATION: Destination bin '${destinationLocationId}' was not found.`)
      }
      if (loc.warehouseId !== warehouse.id) {
        throw new Error(`INVALID_DESTINATION: Destination bin '${loc.bin}' does not belong to warehouse '${warehouse.name}'.`)
      }
      if (loc.status !== 'ACTIVE') {
        throw new Error(`INVALID_DESTINATION: Destination bin '${loc.bin}' is ${loc.status} and cannot receive stock.`)
      }
      if (
        destinationVaultName?.trim() &&
        loc.zone?.trim() &&
        destinationVaultName.trim().toLowerCase() !== 'default / general vault' &&
        loc.zone.trim().toUpperCase() !== destinationVaultName.trim().toUpperCase()
      ) {
        throw new Error(
          `INVALID_DESTINATION: Bin '${loc.bin}' belongs to vault '${loc.zone}', not '${destinationVaultName}'.`
        )
      }
      destinationLocation = loc
    } else if (requireBinIfConfigured && warehouse.locations.some((l) => l.status === 'ACTIVE')) {
      throw new Error(`INVALID_DESTINATION: Please select an active Destination Bin inside warehouse '${warehouse.name}'.`)
    }

    return { warehouse, destinationLocation }
  }

  private async getReservedWeightsByItem(tx: Prisma.TransactionClient, companyId: string, excludeMeltingId?: string) {
    const activeBatches = await tx.metalMelting.findMany({
      where: {
        companyId,
        ...(excludeMeltingId ? { id: { not: excludeMeltingId } } : {}),
        status: { in: ['APPROVED', 'IN_PROGRESS', 'COMPLETED'] },
        postedAt: null,
      },
      include: {
        inputs: { select: { inventoryItemId: true, netWeight: true } },
        alloys: { select: { sourceType: true, inventoryItemId: true, alloyWeight: true } },
      },
    })

    const map = new Map<string, Prisma.Decimal>()
    for (const b of activeBatches) {
      for (const inp of b.inputs) {
        if (inp.inventoryItemId) {
          map.set(inp.inventoryItemId, (map.get(inp.inventoryItemId) || new Prisma.Decimal(0)).add(inp.netWeight || 0))
        }
      }
      for (const al of b.alloys) {
        if (al.sourceType === 'INVENTORY_ITEM' && al.inventoryItemId) {
          map.set(al.inventoryItemId, (map.get(al.inventoryItemId) || new Prisma.Decimal(0)).add(al.alloyWeight || 0))
        }
      }
    }
    return map
  }

  private async validateInputAndAlloyAvailability(
    tx: Prisma.TransactionClient,
    companyId: string,
    metalType: MeltingMetalType,
    inputs: Array<{
      inventoryItemId?: string | null
      karigarMovementId?: string | null
      ownershipType?: string | null
      netWeight: Prisma.Decimal
      purity: string
    }>,
    alloys: Array<{
      sourceType?: string | null
      inventoryItemId?: string | null
      alloyWeight: Prisma.Decimal
      alloyType: string
    }>,
    excludeMeltingId?: string
  ) {
    const reservedMap = await this.getReservedWeightsByItem(tx, companyId, excludeMeltingId)
    const claimedPerItem = new Map<string, Prisma.Decimal>()

    for (const inp of inputs) {
      if (inp.inventoryItemId) {
        const item = await tx.inventoryItem.findFirst({
          where: { id: inp.inventoryItemId, companyId },
        })
        if (!item) {
          throw new Error(`ITEM_NOT_FOUND: Input stock item '${inp.inventoryItemId}' was not found.`)
        }
        if (item.status !== 'IN_STOCK') {
          throw new Error(`ITEM_NOT_AVAILABLE: Input item '${item.itemCode}' is currently ${item.status}, not IN_STOCK.`)
        }
        const alreadyClaimed = claimedPerItem.get(item.id) || new Prisma.Decimal(0)
        const otherBatchReserved = reservedMap.get(item.id) || new Prisma.Decimal(0)
        const totalRequested = alreadyClaimed.add(otherBatchReserved).add(inp.netWeight)
        const itemAvail = new Prisma.Decimal(item.netWeight || 0)
        if (totalRequested.gt(itemAvail)) {
          const usable = Prisma.Decimal.max(new Prisma.Decimal(0), itemAvail.sub(otherBatchReserved).sub(alreadyClaimed))
          throw new Error(
            `INSUFFICIENT_STOCK: Item '${item.itemCode}' only has ${usable.toFixed(4)}g available (${otherBatchReserved.toFixed(4)}g reserved in other active batches), requested ${inp.netWeight.toFixed(4)}g.`
          )
        }
        claimedPerItem.set(item.id, alreadyClaimed.add(inp.netWeight))
      } else if (inp.karigarMovementId) {
        const issueMov = await tx.karigarMaterialMovement.findFirst({
          where: { id: inp.karigarMovementId, companyId, movementType: 'ISSUE' },
        })
        if (!issueMov) {
          throw new Error(`ITEM_NOT_FOUND: Referenced Karigar issue movement '${inp.karigarMovementId}' was not found.`)
        }
        const retAgg = await tx.karigarMaterialMovement.aggregate({
          where: { issueMovementId: issueMov.id, movementType: { in: ['RETURN', 'LOSS'] } },
          _sum: { netWeight: true },
        })
        const alreadyReturned = retAgg._sum.netWeight ?? new Prisma.Decimal(0)
        const unreturnedNet = Prisma.Decimal.max(new Prisma.Decimal(0), new Prisma.Decimal(issueMov.netWeight).sub(alreadyReturned))
        if (inp.netWeight.gt(unreturnedNet)) {
          throw new Error(
            `INSUFFICIENT_STOCK: Karigar unreturned balance for ${issueMov.transactionNumber} is ${unreturnedNet.toFixed(4)}g, requested ${inp.netWeight.toFixed(4)}g.`
          )
        }
      }
    }

    for (const al of alloys) {
      if (al.sourceType === 'INVENTORY_ITEM') {
        if (!al.inventoryItemId) {
          throw new Error(`INVALID_ALLOY: Alloy '${al.alloyType}' is marked Inventory Sourced but no inventory item was selected.`)
        }
        const item = await tx.inventoryItem.findFirst({
          where: { id: al.inventoryItemId, companyId },
        })
        if (!item) {
          throw new Error(`ITEM_NOT_FOUND: Alloy inventory item '${al.inventoryItemId}' was not found.`)
        }
        if (item.status !== 'IN_STOCK') {
          throw new Error(`ITEM_NOT_AVAILABLE: Alloy item '${item.itemCode}' is ${item.status}, not IN_STOCK.`)
        }
        const alreadyClaimed = claimedPerItem.get(item.id) || new Prisma.Decimal(0)
        const otherReserved = reservedMap.get(item.id) || new Prisma.Decimal(0)
        const totalReq = alreadyClaimed.add(otherReserved).add(al.alloyWeight)
        const itemAvail = new Prisma.Decimal(item.netWeight || 0)
        if (totalReq.gt(itemAvail)) {
          const usable = Prisma.Decimal.max(new Prisma.Decimal(0), itemAvail.sub(otherReserved).sub(alreadyClaimed))
          throw new Error(
            `INSUFFICIENT_STOCK: Alloy item '${item.itemCode}' only has ${usable.toFixed(4)}g available, requested ${al.alloyWeight.toFixed(4)}g.`
          )
        }
        claimedPerItem.set(item.id, alreadyClaimed.add(al.alloyWeight))
      }
    }
  }

  private async logAudit(
    tx: Prisma.TransactionClient,
    params: {
      meltingId: string
      companyId: string
      branchId?: string | null
      action: string
      fromStatus?: string | null
      toStatus: string
      actorId?: string | null
      actorName?: string | null
      reason?: string | null
      details?: Record<string, unknown>
    }
  ) {
    await tx.metalMeltingAuditLog.create({
      data: {
        meltingId: params.meltingId,
        companyId: params.companyId,
        action: params.action,
        fromStatus: params.fromStatus ?? null,
        toStatus: params.toStatus,
        actorId: params.actorId ?? null,
        actorName: params.actorName ?? null,
        reason: params.reason ?? null,
        details: params.details ? (params.details as Prisma.InputJsonValue) : Prisma.JsonNull,
      },
    })

    await recordAuditEvent(tx, {
      action: `METAL_MELTING_${params.action}`,
      actor: params.actorName || params.actorId || 'System',
      userId: params.actorId ?? null,
      targetType: 'METAL_MELTING',
      targetId: params.meltingId,
      companyId: params.companyId,
      branchId: params.branchId ?? null,
      ...(params.reason ? { reason: params.reason } : {}),
      details: {
        fromStatus: params.fromStatus ?? null,
        toStatus: params.toStatus,
        ...(params.details || {}),
      },
    })
  }

  async createBatch(dto: CreateMetalMeltingDto, actor: MeltingActor) {
    const workflowMode = dto.workflowMode || 'PENDING_APPROVAL'
    if (workflowMode === 'LEGACY_DIRECT') {
      throw new Error('Use legacy direct helper for legacy flow.')
    }

    const metalType = dto.metalType
    const inPurityCheck = assertPurityMatchesMetal(metalType, dto.inputPurity, dto.inputPurityPercent)
    const outPurityCheck = assertPurityMatchesMetal(metalType, dto.outputPurity, dto.outputPurityPercent)
    const targetPurityCheck = dto.targetOutputPurity
      ? assertPurityMatchesMetal(metalType, dto.targetOutputPurity, dto.targetOutputPurityPercent)
      : outPurityCheck

    const inputLines = dto.inputs && dto.inputs.length > 0
      ? dto.inputs.map((inp) => {
          const check = assertPurityMatchesMetal(metalType, inp.purity, inp.purityPercent)
          return { ...inp, normalizedPurity: check.normalizedPurity, resolvedPercent: check.purityPercent }
        })
      : []

    const alloyLines = (dto.alloys || []).map((al) => {
      const pct = al.alloyPurityPercent ?? 0
      if (pct < 0 || pct > 100) throw new Error('INVALID_ALLOY: Alloy purity percentage must be between 0% and 100%.')
      return { ...al, resolvedPercent: pct }
    })

    const calc = calculateMeltingMassBalance({
      metalType,
      inputPurity: inPurityCheck.normalizedPurity,
      inputPurityPercent: inPurityCheck.purityPercent,
      inputGrossWeight: dto.inputGrossWeight,
      inputNetWeight: dto.inputNetWeight,
      inputs: inputLines.map((i) => ({
        grossWeight: i.grossWeight,
        netWeight: i.netWeight,
        purity: i.normalizedPurity,
        purityPercent: i.resolvedPercent,
      })),
      outputPurity: outPurityCheck.normalizedPurity,
      outputPurityPercent: outPurityCheck.purityPercent,
      targetOutputPurity: targetPurityCheck.normalizedPurity,
      targetOutputPurityPercent: targetPurityCheck.purityPercent,
      outputGrossWeight: dto.outputGrossWeight || 0,
      outputNetWeight: dto.outputNetWeight || 0,
      expectedOutputWeight: dto.expectedOutputWeight ?? null,
      alloys: alloyLines.map((a) => ({
        alloyType: a.alloyType,
        alloyPurity: a.alloyPurity,
        alloyPurityPercent: a.resolvedPercent,
        alloyWeight: a.alloyWeight,
      })),
    })

    const processType: MeltingProcessType = dto.processType || (alloyLines.length > 0 ? 'MELTING_AND_ALLOYING' : 'MELTING')
    if (processType === 'MELTING' && calc.isPurityIncreaseOverMix) {
      throw new Error(
        `PURITY_UPGRADE_NOT_ALLOWED: Melting alone cannot automatically increase purity from ${calc.effectiveMixPurityPercent.toFixed(2)}% to ${targetPurityCheck.purityPercent.toFixed(2)}%. Either add higher-purity metal under Alloy Additions (Alloying) or classify this batch as Refining with process details.`
      )
    }

    if (workflowMode === 'PENDING_APPROVAL' && calc.requiresVarianceApproval) {
      if (!dto.varianceExplanation?.trim() || dto.varianceExplanation.trim().length < 5) {
        throw new Error(
          `OVER_RECOVERY_REQUIRES_EXPLANATION: Calculated recovery (${calc.recoveryPercentage.toFixed(2)}%) exceeds 100% or physical weight increased. A written explanation and supporting evidence are required before submitting for approval.`
        )
      }
    }

    if (dto.startTime && dto.completionTime) {
      const start = new Date(dto.startTime)
      const end = new Date(dto.completionTime)
      if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end < start) {
        throw new Error('INVALID_TIME: Completion time cannot be earlier than start time.')
      }
    }

    return prisma.$transaction(async (tx) => {
      if (dto.idempotencyKey?.trim()) {
        const existing = await tx.metalMelting.findFirst({
          where: { companyId: dto.companyId, idempotencyKey: dto.idempotencyKey.trim() },
          include: MELTING_FULL_INCLUDE,
        })
        if (existing) {
          return { melting: existing, isDuplicate: true }
        }
      }

      const { warehouse: destWh, destinationLocation } = await this.validateCascadingDestination(
        tx,
        dto.companyId,
        dto.branchId,
        dto.warehouseId,
        dto.destinationLocationId,
        dto.destinationVaultName
      )

      let resolvedSourceWhId = dto.sourceWarehouseId?.trim() || null
      if (resolvedSourceWhId) {
        const srcWh = await tx.warehouse.findFirst({
          where: { id: resolvedSourceWhId, companyId: dto.companyId },
          select: { id: true },
        })
        if (!srcWh) throw new Error(`INVALID_SOURCE: Source warehouse '${resolvedSourceWhId}' was not found.`)
      }
      if (dto.sourceLocationId?.trim()) {
        const srcLoc = await tx.warehouseLocation.findUnique({ where: { id: dto.sourceLocationId.trim() } })
        if (!srcLoc || (resolvedSourceWhId && srcLoc.warehouseId !== resolvedSourceWhId)) {
          throw new Error('INVALID_SOURCE: Selected source bin does not belong to the selected source warehouse.')
        }
        if (!resolvedSourceWhId) resolvedSourceWhId = srcLoc.warehouseId
      }

      // Resolve operator & supervisor names safely
      let resolvedOpName = dto.operatorName?.trim() || null
      if (dto.operatorEmployeeId?.trim()) {
        const emp = await tx.employee.findFirst({
          where: { id: dto.operatorEmployeeId.trim(), companyId: dto.companyId },
          select: { id: true, name: true },
        })
        if (!emp) throw new Error('EMPLOYEE_NOT_FOUND: Selected melting operator was not found in this company.')
        resolvedOpName = emp.name
      }

      const initialStatus = workflowMode === 'DRAFT' ? 'DRAFT' : 'PENDING_APPROVAL'
      let resolvedSupervisorId = dto.supervisorId?.trim() || null
      let resolvedSupervisorName = dto.supervisorName?.trim() || null
      let resolvedAssignedApprover: Awaited<ReturnType<typeof resolveAssignedMeltingApprover>>['approver'] = null
      if (initialStatus === 'PENDING_APPROVAL') {
        const routed = await resolveAssignedMeltingApprover(tx, {
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          requesterId: actor.userId ?? null,
          preferredSupervisorId: resolvedSupervisorId,
        })
        resolvedAssignedApprover = routed.approver
        resolvedSupervisorId = routed.approver?.id ?? resolvedSupervisorId ?? null
        resolvedSupervisorName =
          routed.approver?.name ??
          (routed.allowSelfApproval ? resolvedSupervisorName : 'Pending Authorized Peer Approver')
      } else if (resolvedSupervisorId) {
        const routed = await resolveAssignedMeltingApprover(tx, {
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          requesterId: actor.userId ?? null,
          preferredSupervisorId: resolvedSupervisorId,
        })
        resolvedSupervisorId = routed.approver?.id ?? resolvedSupervisorId
        resolvedSupervisorName = routed.approver?.name ?? resolvedSupervisorName
      }

      await this.validateInputAndAlloyAvailability(
        tx,
        dto.companyId,
        metalType,
        inputLines.map((i) => ({
          inventoryItemId: i.inventoryItemId ?? null,
          karigarMovementId: i.karigarMovementId ?? null,
          ownershipType: i.ownershipType ?? dto.ownershipType ?? 'COMPANY',
          netWeight: new Prisma.Decimal(i.netWeight),
          purity: i.normalizedPurity,
        })),
        alloyLines.map((a) => ({
          sourceType: a.sourceType ?? 'WORKSHOP_CONSUMABLE',
          inventoryItemId: a.inventoryItemId ?? null,
          alloyWeight: new Prisma.Decimal(a.alloyWeight),
          alloyType: a.alloyType,
        }))
      )

      const meltingNumber = await this.generateMeltingNumber(tx, dto.companyId)
      const batchLot = dto.outputBatchNumber?.trim() || `MELT-LOT-${meltingNumber.replace('MELT-', '')}`

      const inputsToCreate =
        inputLines.length > 0
          ? inputLines.map((inp) => ({
              inventoryItemId: inp.inventoryItemId ?? null,
              karigarMovementId: inp.karigarMovementId ?? null,
              buybackId: inp.buybackId ?? null,
              inputSource: inp.inputSource || dto.inputSource || 'EXISTING_INVENTORY',
              ownershipType: inp.ownershipType || dto.ownershipType || 'COMPANY',
              warehouseId: inp.warehouseId || resolvedSourceWhId,
              locationId: inp.locationId || dto.sourceLocationId || null,
              itemCode: inp.itemCode ?? (inp.buybackNumber ? `SCRAP-${inp.buybackNumber}` : null),
              itemName: inp.itemName ?? null,
              batchLot: inp.batchLot ?? null,
              purity: inp.normalizedPurity,
              purityPercent: new Prisma.Decimal(inp.resolvedPercent),
              grossWeight: new Prisma.Decimal(inp.grossWeight),
              netWeight: new Prisma.Decimal(inp.netWeight),
              fineWeight: new Prisma.Decimal(inp.netWeight).mul(inp.resolvedPercent).div(100).toDecimalPlaces(4),
              consumedQuantity: new Prisma.Decimal(inp.consumedQuantity ?? 1),
              referenceDocNumber: inp.referenceDocNumber ?? dto.referenceDocumentNumber ?? null,
              notes: inp.notes ?? null,
            }))
          : [
              {
                inputSource: dto.inputSource || 'EXISTING_INVENTORY',
                ownershipType: dto.ownershipType || 'COMPANY',
                warehouseId: resolvedSourceWhId || destWh.id,
                locationId: dto.sourceLocationId ?? null,
                purity: inPurityCheck.normalizedPurity,
                purityPercent: calc.inputPurityPercent,
                grossWeight: calc.inputGrossWeight,
                netWeight: calc.inputNetWeight,
                fineWeight: calc.inputFineWeight,
                referenceDocNumber: dto.referenceDocumentNumber ?? null,
              },
            ]

      const alloysToCreate = alloyLines.map((al) => {
        const preciousPct = resolveAlloyPreciousContributionPercent(metalType, al.alloyType, al.resolvedPercent)
        const preciousFine = new Prisma.Decimal(al.alloyWeight).mul(preciousPct).div(100).toDecimalPlaces(4)
        return {
          alloyType: al.alloyType.trim(),
          alloyPurity: al.alloyPurity.trim(),
          alloyPurityPercent: new Prisma.Decimal(al.resolvedPercent),
          alloyWeight: new Prisma.Decimal(al.alloyWeight),
          preciousFineWeight: preciousFine,
          sourceType: al.sourceType || 'WORKSHOP_CONSUMABLE',
          inventoryItemId: al.inventoryItemId ?? null,
          warehouseId: al.warehouseId ?? null,
          locationId: al.locationId ?? null,
          notes: al.notes ?? null,
        }
      })

      const melting = await tx.metalMelting.create({
        data: {
          meltingNumber,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          meltingDateTime: dto.meltingDateTime ? new Date(dto.meltingDateTime) : new Date(),
          metalType,
          processType,
          inputSource: dto.inputSource || 'EXISTING_INVENTORY',
          ownershipType: dto.ownershipType || 'COMPANY',
          inputGrossWeight: Prisma.Decimal.min(calc.inputGrossWeight, MAX_WEIGHT),
          inputNetWeight: Prisma.Decimal.min(calc.inputNetWeight, MAX_WEIGHT),
          inputFineWeight: Prisma.Decimal.min(calc.inputFineWeight, MAX_WEIGHT),
          inputPurity: inPurityCheck.normalizedPurity,
          inputPurityPercent: calc.inputPurityPercent,
          sourceWarehouseId: resolvedSourceWhId || destWh.id,
          sourceLocationId: dto.sourceLocationId ?? null,
          supplierId: dto.supplierId ?? null,
          customerId: dto.customerId ?? null,
          karigarId: dto.karigarId ?? null,
          counterpartyName: dto.counterpartyName?.trim() || null,
          referenceDocumentNumber: dto.referenceDocumentNumber?.trim() || null,
          targetOutputPurity: targetPurityCheck.normalizedPurity,
          targetOutputPurityPercent: new Prisma.Decimal(targetPurityCheck.purityPercent),
          targetOutputForm: dto.targetOutputForm || 'HALLMARK_INGOT',
          targetOutputFormCustom: dto.targetOutputForm === 'CUSTOM' ? dto.targetOutputFormCustom?.trim() || null : null,
          expectedOutputWeight: calc.expectedOutputWeight,
          outputGrossWeight: Prisma.Decimal.min(calc.outputGrossWeight, MAX_WEIGHT),
          outputNetWeight: Prisma.Decimal.min(calc.outputNetWeight, MAX_WEIGHT),
          outputFineWeight: Prisma.Decimal.min(calc.outputFineWeight, MAX_WEIGHT),
          outputPurity: outPurityCheck.normalizedPurity,
          outputPurityPercent: calc.outputPurityPercent,
          totalAlloyWeight: calc.totalAlloyWeight,
          addedPreciousFineWeight: calc.addedPreciousFineWeight,
          totalFineInputWeight: calc.totalFineInputWeight,
          meltingLossWeight: Prisma.Decimal.min(calc.meltingLossWeight, MAX_WEIGHT),
          fineMetalLossWeight: calc.fineMetalLossWeight,
          physicalWeightDifference: calc.physicalWeightDifference,
          wastageWeight: new Prisma.Decimal(dto.wastageWeight || 0),
          recoveryPercentage: calc.recoveryPercentage,
          lossPercentage: calc.lossPercentage,
          operatorName: resolvedOpName || actor.actorName || 'System Melting Op',
          operatorEmployeeId: dto.operatorEmployeeId ?? null,
          supervisorId: resolvedSupervisorId,
          supervisorName: resolvedSupervisorName,
          furnaceId: dto.furnaceId?.trim() || null,
          startTime: dto.startTime ? new Date(dto.startTime) : null,
          completionTime: dto.completionTime ? new Date(dto.completionTime) : null,
          temperatureC: dto.temperatureC !== undefined ? new Prisma.Decimal(dto.temperatureC) : null,
          fluxMaterialDetails: dto.fluxMaterialDetails?.trim() || null,
          fluxWeight: dto.fluxWeight !== undefined ? new Prisma.Decimal(dto.fluxWeight) : null,
          warehouseId: destWh.id,
          destinationVaultName: dto.destinationVaultName?.trim() || destinationLocation?.zone || destWh.name,
          destinationLocationId: destinationLocation?.id ?? null,
          outputBatchNumber: batchLot,
          requiresVarianceApproval: calc.requiresVarianceApproval,
          varianceExplanation: dto.varianceExplanation?.trim() || null,
          submittedById: initialStatus === 'PENDING_APPROVAL' ? actor.userId ?? null : null,
          submittedAt: initialStatus === 'PENDING_APPROVAL' ? new Date() : null,
          createdById: actor.userId ?? null,
          idempotencyKey: dto.idempotencyKey?.trim() || null,
          status: initialStatus,
          notes: dto.notes?.trim() || null,
          inputs: { create: inputsToCreate },
          ...(alloysToCreate.length > 0 ? { alloys: { create: alloysToCreate } } : {}),
          ...(dto.attachments && dto.attachments.length > 0
            ? {
                attachments: {
                  create: dto.attachments.map((att) => ({
                    companyId: dto.companyId,
                    category: att.category,
                    fileName: att.fileName,
                    originalName: att.originalName,
                    mimeType: att.mimeType,
                    fileSize: att.fileSize ?? 0,
                    fileUrl: att.fileUrl,
                    notes: att.notes ?? null,
                    uploadedById: actor.userId ?? null,
                  })),
                },
              }
            : {}),
        },
        include: MELTING_FULL_INCLUDE,
      })

      await this.logAudit(tx, {
        meltingId: melting.id,
        companyId: dto.companyId,
        branchId: dto.branchId ?? null,
        action: initialStatus === 'PENDING_APPROVAL' ? 'CREATED_AND_SUBMITTED' : 'CREATED_DRAFT',
        fromStatus: null,
        toStatus: initialStatus,
        actorId: actor.userId ?? null,
        actorName: actor.actorName ?? resolvedOpName ?? 'System',
        details: {
          meltingNumber: melting.meltingNumber,
          metalType,
          inputNetWeight: calc.inputNetWeight.toNumber(),
          inputFineWeight: calc.inputFineWeight.toNumber(),
          outputNetWeight: calc.outputNetWeight.toNumber(),
          outputFineWeight: calc.outputFineWeight.toNumber(),
          recoveryPercentage: calc.recoveryPercentage.toNumber(),
          requiresVarianceApproval: calc.requiresVarianceApproval,
          assignedApproverId: resolvedSupervisorId,
          assignedApproverName: resolvedSupervisorName,
        },
      })

      if (initialStatus === 'PENDING_APPROVAL') {
        const requesterId = actor.userId || resolvedSupervisorId
        if (requesterId) {
          await syncMeltingApprovalRequestOnSubmit(tx, {
            melting,
            requesterId,
            requesterName: actor.actorName || resolvedOpName || 'Operator',
            assignedApprover: resolvedAssignedApprover,
          })
        }
      }

      const full = await tx.metalMelting.findUniqueOrThrow({
        where: { id: melting.id },
        include: MELTING_FULL_INCLUDE,
      })
      return { melting: full, isDuplicate: false }
    })
  }

  async updateDraftBatch(dto: UpdateMetalMeltingDto, actor: MeltingActor) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.metalMelting.findFirst({
        where: { id: dto.meltingId, companyId: dto.companyId },
        include: { inputs: true, alloys: true, attachments: true },
      })
      if (!existing) {
        throw new Error('NOT_FOUND: Melting batch not found.')
      }
      if (!['DRAFT', 'REJECTED'].includes(existing.status)) {
        throw new Error(`INVALID_STATE: Only DRAFT or REJECTED batches can be edited (current status: ${existing.status}).`)
      }

      const metalType = (dto.metalType || existing.metalType) as MeltingMetalType
      const inPurityCheck = assertPurityMatchesMetal(
        metalType,
        dto.inputPurity || existing.inputPurity,
        dto.inputPurityPercent ?? Number(existing.inputPurityPercent)
      )
      const outPurityCheck = assertPurityMatchesMetal(
        metalType,
        dto.outputPurity || existing.outputPurity,
        dto.outputPurityPercent ?? Number(existing.outputPurityPercent)
      )
      const targetPurityCheck = assertPurityMatchesMetal(
        metalType,
        dto.targetOutputPurity || existing.targetOutputPurity || outPurityCheck.normalizedPurity,
        dto.targetOutputPurityPercent ?? (existing.targetOutputPurityPercent ? Number(existing.targetOutputPurityPercent) : outPurityCheck.purityPercent)
      )

      const nextInputs = dto.inputs
        ? dto.inputs.map((inp) => {
            const c = assertPurityMatchesMetal(metalType, inp.purity, inp.purityPercent)
            return { ...inp, normalizedPurity: c.normalizedPurity, resolvedPercent: c.purityPercent }
          })
        : existing.inputs.map((inp) => ({
            inventoryItemId: inp.inventoryItemId ?? undefined,
            karigarMovementId: inp.karigarMovementId ?? undefined,
            buybackId: inp.buybackId ?? undefined,
            inputSource: (inp.inputSource as any) || undefined,
            ownershipType: (inp.ownershipType as any) || undefined,
            warehouseId: inp.warehouseId ?? undefined,
            locationId: inp.locationId ?? undefined,
            itemCode: inp.itemCode ?? undefined,
            itemName: inp.itemName ?? undefined,
            batchLot: inp.batchLot ?? undefined,
            grossWeight: Number(inp.grossWeight),
            netWeight: Number(inp.netWeight),
            purity: inp.purity,
            purityPercent: Number(inp.purityPercent),
            normalizedPurity: inp.purity,
            resolvedPercent: Number(inp.purityPercent),
            consumedQuantity: Number(inp.consumedQuantity),
            referenceDocNumber: inp.referenceDocNumber ?? undefined,
            notes: inp.notes ?? undefined,
          }))

      const nextAlloys = dto.alloys
        ? dto.alloys.map((al) => ({ ...al, resolvedPercent: al.alloyPurityPercent ?? 0 }))
        : existing.alloys.map((al) => ({
            alloyType: al.alloyType,
            alloyPurity: al.alloyPurity,
            alloyPurityPercent: Number(al.alloyPurityPercent),
            resolvedPercent: Number(al.alloyPurityPercent),
            alloyWeight: Number(al.alloyWeight),
            sourceType: (al.sourceType as 'INVENTORY_ITEM' | 'WORKSHOP_CONSUMABLE') || 'WORKSHOP_CONSUMABLE',
            inventoryItemId: al.inventoryItemId ?? undefined,
            warehouseId: al.warehouseId ?? undefined,
            locationId: al.locationId ?? undefined,
            notes: al.notes ?? undefined,
          }))

      const calc = calculateMeltingMassBalance({
        metalType,
        inputPurity: inPurityCheck.normalizedPurity,
        inputPurityPercent: inPurityCheck.purityPercent,
        inputGrossWeight: dto.inputGrossWeight ?? Number(existing.inputGrossWeight),
        inputNetWeight: dto.inputNetWeight ?? Number(existing.inputNetWeight),
        inputs: nextInputs.map((i) => ({
          grossWeight: i.grossWeight,
          netWeight: i.netWeight,
          purity: i.normalizedPurity,
          purityPercent: i.resolvedPercent,
        })),
        outputPurity: outPurityCheck.normalizedPurity,
        outputPurityPercent: outPurityCheck.purityPercent,
        targetOutputPurity: targetPurityCheck.normalizedPurity,
        targetOutputPurityPercent: targetPurityCheck.purityPercent,
        outputGrossWeight: dto.outputGrossWeight ?? Number(existing.outputGrossWeight),
        outputNetWeight: dto.outputNetWeight ?? Number(existing.outputNetWeight),
        expectedOutputWeight: dto.expectedOutputWeight ?? (existing.expectedOutputWeight ? Number(existing.expectedOutputWeight) : null),
        alloys: nextAlloys.map((a) => ({
          alloyType: a.alloyType,
          alloyPurity: a.alloyPurity,
          alloyPurityPercent: a.resolvedPercent,
          alloyWeight: a.alloyWeight,
        })),
      })

      const processType: MeltingProcessType = (dto.processType || existing.processType || 'MELTING') as MeltingProcessType
      if (processType === 'MELTING' && calc.isPurityIncreaseOverMix) {
        throw new Error(
          `PURITY_UPGRADE_NOT_ALLOWED: Melting alone cannot automatically increase purity. Classify as Alloying (with fine additions) or Refining.`
        )
      }

      const destWhId = dto.warehouseId || existing.warehouseId
      const destLocId = dto.destinationLocationId !== undefined ? dto.destinationLocationId : existing.destinationLocationId
      const destVault = dto.destinationVaultName !== undefined ? dto.destinationVaultName : existing.destinationVaultName
      const { warehouse: destWh, destinationLocation } = await this.validateCascadingDestination(
        tx,
        dto.companyId,
        dto.branchId ?? existing.branchId,
        destWhId,
        destLocId,
        destVault
      )

      await this.validateInputAndAlloyAvailability(
        tx,
        dto.companyId,
        metalType,
        nextInputs.map((i) => ({
          inventoryItemId: i.inventoryItemId ?? null,
          karigarMovementId: i.karigarMovementId ?? null,
          ownershipType: i.ownershipType ?? existing.ownershipType,
          netWeight: new Prisma.Decimal(i.netWeight),
          purity: i.normalizedPurity,
        })),
        nextAlloys.map((a) => ({
          sourceType: a.sourceType ?? 'WORKSHOP_CONSUMABLE',
          inventoryItemId: a.inventoryItemId ?? null,
          alloyWeight: new Prisma.Decimal(a.alloyWeight),
          alloyType: a.alloyType,
        })),
        existing.id
      )

      if (dto.inputs) {
        await tx.metalMeltingInputItem.deleteMany({ where: { meltingId: existing.id } })
        await tx.metalMeltingInputItem.createMany({
          data: nextInputs.map((inp) => ({
            meltingId: existing.id,
            inventoryItemId: inp.inventoryItemId ?? null,
            karigarMovementId: inp.karigarMovementId ?? null,
            buybackId: inp.buybackId ?? null,
            inputSource: inp.inputSource || dto.inputSource || existing.inputSource,
            ownershipType: inp.ownershipType || dto.ownershipType || existing.ownershipType,
            warehouseId: inp.warehouseId || dto.sourceWarehouseId || existing.sourceWarehouseId,
            locationId: inp.locationId || dto.sourceLocationId || existing.sourceLocationId,
            itemCode: inp.itemCode ?? null,
            itemName: inp.itemName ?? null,
            batchLot: inp.batchLot ?? null,
            purity: inp.normalizedPurity,
            purityPercent: new Prisma.Decimal(inp.resolvedPercent),
            grossWeight: new Prisma.Decimal(inp.grossWeight),
            netWeight: new Prisma.Decimal(inp.netWeight),
            fineWeight: new Prisma.Decimal(inp.netWeight).mul(inp.resolvedPercent).div(100).toDecimalPlaces(4),
            consumedQuantity: new Prisma.Decimal(inp.consumedQuantity ?? 1),
            referenceDocNumber: inp.referenceDocNumber ?? dto.referenceDocumentNumber ?? existing.referenceDocumentNumber ?? null,
            notes: inp.notes ?? null,
          })),
        })
      }

      if (dto.alloys) {
        await tx.metalMeltingAlloy.deleteMany({ where: { meltingId: existing.id } })
        if (nextAlloys.length > 0) {
          await tx.metalMeltingAlloy.createMany({
            data: nextAlloys.map((al) => {
              const preciousPct = resolveAlloyPreciousContributionPercent(metalType, al.alloyType, al.resolvedPercent)
              return {
                meltingId: existing.id,
                alloyType: al.alloyType.trim(),
                alloyPurity: al.alloyPurity.trim(),
                alloyPurityPercent: new Prisma.Decimal(al.resolvedPercent),
                alloyWeight: new Prisma.Decimal(al.alloyWeight),
                preciousFineWeight: new Prisma.Decimal(al.alloyWeight).mul(preciousPct).div(100).toDecimalPlaces(4),
                sourceType: al.sourceType || 'WORKSHOP_CONSUMABLE',
                inventoryItemId: al.inventoryItemId ?? null,
                warehouseId: al.warehouseId ?? null,
                locationId: al.locationId ?? null,
                notes: al.notes ?? null,
              }
            }),
          })
        }
      }

      let resolvedOpName = dto.operatorName !== undefined ? dto.operatorName : existing.operatorName
      if (dto.operatorEmployeeId) {
        const emp = await tx.employee.findFirst({
          where: { id: dto.operatorEmployeeId, companyId: dto.companyId },
          select: { name: true },
        })
        if (emp) resolvedOpName = emp.name
      }

      const updated = await tx.metalMelting.update({
        where: { id: existing.id },
        data: {
          ...(dto.meltingDateTime ? { meltingDateTime: new Date(dto.meltingDateTime) } : {}),
          metalType,
          processType,
          ...(dto.inputSource ? { inputSource: dto.inputSource } : {}),
          ...(dto.ownershipType ? { ownershipType: dto.ownershipType } : {}),
          inputGrossWeight: calc.inputGrossWeight,
          inputNetWeight: calc.inputNetWeight,
          inputFineWeight: calc.inputFineWeight,
          inputPurity: inPurityCheck.normalizedPurity,
          inputPurityPercent: calc.inputPurityPercent,
          ...(dto.sourceWarehouseId !== undefined ? { sourceWarehouseId: dto.sourceWarehouseId || null } : {}),
          ...(dto.sourceLocationId !== undefined ? { sourceLocationId: dto.sourceLocationId || null } : {}),
          ...(dto.supplierId !== undefined ? { supplierId: dto.supplierId || null } : {}),
          ...(dto.customerId !== undefined ? { customerId: dto.customerId || null } : {}),
          ...(dto.karigarId !== undefined ? { karigarId: dto.karigarId || null } : {}),
          ...(dto.counterpartyName !== undefined ? { counterpartyName: dto.counterpartyName?.trim() || null } : {}),
          ...(dto.referenceDocumentNumber !== undefined ? { referenceDocumentNumber: dto.referenceDocumentNumber?.trim() || null } : {}),
          targetOutputPurity: targetPurityCheck.normalizedPurity,
          targetOutputPurityPercent: new Prisma.Decimal(targetPurityCheck.purityPercent),
          ...(dto.targetOutputForm ? { targetOutputForm: dto.targetOutputForm } : {}),
          ...(dto.targetOutputFormCustom !== undefined ? { targetOutputFormCustom: dto.targetOutputFormCustom?.trim() || null } : {}),
          expectedOutputWeight: calc.expectedOutputWeight,
          outputGrossWeight: calc.outputGrossWeight,
          outputNetWeight: calc.outputNetWeight,
          outputFineWeight: calc.outputFineWeight,
          outputPurity: outPurityCheck.normalizedPurity,
          outputPurityPercent: calc.outputPurityPercent,
          totalAlloyWeight: calc.totalAlloyWeight,
          addedPreciousFineWeight: calc.addedPreciousFineWeight,
          totalFineInputWeight: calc.totalFineInputWeight,
          meltingLossWeight: calc.meltingLossWeight,
          fineMetalLossWeight: calc.fineMetalLossWeight,
          physicalWeightDifference: calc.physicalWeightDifference,
          recoveryPercentage: calc.recoveryPercentage,
          lossPercentage: calc.lossPercentage,
          operatorName: resolvedOpName,
          ...(dto.operatorEmployeeId !== undefined ? { operatorEmployeeId: dto.operatorEmployeeId || null } : {}),
          ...(dto.supervisorId !== undefined ? { supervisorId: dto.supervisorId || null } : {}),
          ...(dto.supervisorName !== undefined ? { supervisorName: dto.supervisorName?.trim() || null } : {}),
          ...(dto.furnaceId !== undefined ? { furnaceId: dto.furnaceId?.trim() || null } : {}),
          ...(dto.startTime !== undefined ? { startTime: dto.startTime ? new Date(dto.startTime) : null } : {}),
          ...(dto.completionTime !== undefined ? { completionTime: dto.completionTime ? new Date(dto.completionTime) : null } : {}),
          ...(dto.temperatureC !== undefined ? { temperatureC: dto.temperatureC !== null ? new Prisma.Decimal(dto.temperatureC) : null } : {}),
          ...(dto.fluxMaterialDetails !== undefined ? { fluxMaterialDetails: dto.fluxMaterialDetails?.trim() || null } : {}),
          ...(dto.fluxWeight !== undefined ? { fluxWeight: dto.fluxWeight !== null ? new Prisma.Decimal(dto.fluxWeight) : null } : {}),
          warehouseId: destWh.id,
          destinationVaultName: destVault?.trim() || destinationLocation?.zone || destWh.name,
          destinationLocationId: destinationLocation?.id ?? null,
          ...(dto.outputBatchNumber !== undefined ? { outputBatchNumber: dto.outputBatchNumber?.trim() || null } : {}),
          requiresVarianceApproval: calc.requiresVarianceApproval,
          ...(dto.varianceExplanation !== undefined ? { varianceExplanation: dto.varianceExplanation?.trim() || null } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
          status: 'DRAFT',
        },
        include: MELTING_FULL_INCLUDE,
      })

      await this.logAudit(tx, {
        meltingId: updated.id,
        companyId: dto.companyId,
        branchId: updated.branchId,
        action: existing.status === 'REJECTED' ? 'REOPENED_AND_UPDATED' : 'UPDATED_DRAFT',
        fromStatus: existing.status,
        toStatus: 'DRAFT',
        actorId: actor.userId ?? null,
        actorName: actor.actorName ?? null,
      })

      return updated
    })
  }

  async submitBatch(companyId: string, meltingId: string, actor: MeltingActor) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.metalMelting.findFirst({
        where: { id: meltingId, companyId },
        include: { inputs: true, alloys: true, attachments: true },
      })
      if (!existing) throw new Error('NOT_FOUND: Melting batch not found.')
      if (!['DRAFT', 'REJECTED'].includes(existing.status)) {
        throw new Error(`INVALID_STATE: Only DRAFT or REJECTED batches can be submitted (current status: ${existing.status}).`)
      }

      await this.validateCascadingDestination(
        tx,
        companyId,
        existing.branchId,
        existing.warehouseId,
        existing.destinationLocationId,
        existing.destinationVaultName
      )

      const metalType = existing.metalType as MeltingMetalType
      const calc = calculateMeltingMassBalance({
        metalType,
        inputPurity: existing.inputPurity,
        inputPurityPercent: Number(existing.inputPurityPercent),
        inputGrossWeight: Number(existing.inputGrossWeight),
        inputNetWeight: Number(existing.inputNetWeight),
        inputs: existing.inputs.map((i) => ({
          grossWeight: Number(i.grossWeight),
          netWeight: Number(i.netWeight),
          purity: i.purity,
          purityPercent: Number(i.purityPercent),
        })),
        outputPurity: existing.outputPurity,
        outputPurityPercent: Number(existing.outputPurityPercent),
        targetOutputPurity: existing.targetOutputPurity,
        targetOutputPurityPercent: existing.targetOutputPurityPercent ? Number(existing.targetOutputPurityPercent) : null,
        outputGrossWeight: Number(existing.outputGrossWeight),
        outputNetWeight: Number(existing.outputNetWeight),
        expectedOutputWeight: existing.expectedOutputWeight ? Number(existing.expectedOutputWeight) : null,
        alloys: existing.alloys.map((a) => ({
          alloyType: a.alloyType,
          alloyPurity: a.alloyPurity,
          alloyPurityPercent: Number(a.alloyPurityPercent),
          alloyWeight: Number(a.alloyWeight),
        })),
      })

      if (existing.processType === 'MELTING' && calc.isPurityIncreaseOverMix) {
        throw new Error('PURITY_UPGRADE_NOT_ALLOWED: Melting alone cannot increase purity without Alloying additions or Refining.')
      }

      if (calc.requiresVarianceApproval && (!existing.varianceExplanation || existing.varianceExplanation.trim().length < 5)) {
        throw new Error(
          'OVER_RECOVERY_REQUIRES_EXPLANATION: Recovery exceeds 100% or physical weight increased. Enter a variance explanation before submitting.'
        )
      }

      await this.validateInputAndAlloyAvailability(
        tx,
        companyId,
        metalType,
        existing.inputs.map((i) => ({
          inventoryItemId: i.inventoryItemId,
          karigarMovementId: i.karigarMovementId,
          ownershipType: i.ownershipType,
          netWeight: i.netWeight,
          purity: i.purity,
        })),
        existing.alloys.map((a) => ({
          sourceType: a.sourceType,
          inventoryItemId: a.inventoryItemId,
          alloyWeight: a.alloyWeight,
          alloyType: a.alloyType,
        })),
        existing.id
      )

      const routed = await resolveAssignedMeltingApprover(tx, {
        companyId,
        branchId: existing.branchId,
        requesterId: actor.userId ?? existing.createdById ?? null,
        preferredSupervisorId: existing.supervisorId,
      })

      const resolvedSupervisorId = routed.approver?.id ?? existing.supervisorId ?? null
      const resolvedSupervisorName =
        routed.approver?.name ??
        existing.supervisorName ??
        (routed.allowSelfApproval ? null : 'Pending Authorized Peer Approver')

      const claimed = await tx.metalMelting.updateMany({
        where: { id: meltingId, companyId, status: { in: ['DRAFT', 'REJECTED'] } },
        data: {
          status: 'PENDING_APPROVAL',
          submittedById: actor.userId ?? null,
          submittedAt: new Date(),
          supervisorId: resolvedSupervisorId,
          supervisorName: resolvedSupervisorName,
          requiresVarianceApproval: calc.requiresVarianceApproval,
        },
      })
      if (claimed.count !== 1) throw new Error('CONFLICT: Batch status changed concurrently.')

      await this.logAudit(tx, {
        meltingId,
        companyId,
        branchId: existing.branchId,
        action: 'SUBMITTED',
        fromStatus: existing.status,
        toStatus: 'PENDING_APPROVAL',
        actorId: actor.userId ?? null,
        actorName: actor.actorName ?? null,
        details: {
          assignedApproverId: resolvedSupervisorId,
          assignedApproverName: resolvedSupervisorName,
        },
      })

      const refreshedForSync = await tx.metalMelting.findUniqueOrThrow({
        where: { id: meltingId },
        include: MELTING_FULL_INCLUDE,
      })

      const requesterId = actor.userId || existing.createdById || resolvedSupervisorId
      if (requesterId) {
        await syncMeltingApprovalRequestOnSubmit(tx, {
          melting: refreshedForSync,
          requesterId,
          requesterName: actor.actorName || refreshedForSync.operatorName || 'Operator',
          assignedApprover: routed.approver,
        })
      }

      return tx.metalMelting.findUniqueOrThrow({ where: { id: meltingId }, include: MELTING_FULL_INCLUDE })
    })
  }

  async approveBatch(
    companyId: string,
    meltingId: string,
    actor: MeltingActor,
    payload?: {
      approvalNotes?: string | undefined
      confirmVarianceOverride?: boolean | undefined
      varianceExplanation?: string | undefined
      skipApprovalRequestSync?: boolean | undefined
    }
  ) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.metalMelting.findFirst({
        where: { id: meltingId, companyId },
        include: { inputs: true, alloys: true, attachments: true },
      })
      if (!existing) throw new Error('NOT_FOUND: Melting batch not found.')

      const requesterId = existing.submittedById || existing.createdById
      if (actor.userId && requesterId && actor.userId === requesterId) {
        const allowSelfApproval = await getCompanyAllowSelfApproval(tx, companyId)
        if (!allowSelfApproval) {
          throw new Error(
            'FORBIDDEN: Self-approval is forbidden by company policy. Another authorized approver must approve this batch.'
          )
        }
      }

      const isPreMeltingApprove = existing.status === 'PENDING_APPROVAL'
      const isPostCompletionVarianceApprove =
        existing.status === 'COMPLETED' && existing.requiresVarianceApproval && !existing.varianceApprovedAt

      if (!isPreMeltingApprove && !isPostCompletionVarianceApprove) {
        throw new Error(`INVALID_STATE: Batch cannot be approved in status '${existing.status}'.`)
      }

      const resolvedExplanation = payload?.varianceExplanation?.trim() || existing.varianceExplanation?.trim() || ''
      const willApproveVariance = existing.requiresVarianceApproval
      if (willApproveVariance) {
        if (!payload?.confirmVarianceOverride) {
          throw new Error(
            `VARIANCE_OVERRIDE_REQUIRED: This batch shows recovery ${Number(existing.recoveryPercentage).toFixed(2)}% (> 100%) or weight gain. Explicit variance override confirmation is required.`
          )
        }
        if (resolvedExplanation.length < 5) {
          throw new Error('VARIANCE_EXPLANATION_REQUIRED: A detailed explanation is required to approve recovery > 100%.')
        }
        if (existing.attachments.length === 0) {
          throw new Error(
            'SUPPORTING_EVIDENCE_REQUIRED: At least one supporting attachment (weighing slip, assay report, or photo) is required before approving recovery above 100%.'
          )
        }
      }

      const nextStatus = isPreMeltingApprove ? 'APPROVED' : 'COMPLETED'
      const updated = await tx.metalMelting.update({
        where: { id: meltingId },
        data: {
          status: nextStatus,
          ...(isPreMeltingApprove
            ? {
                approvedById: actor.userId ?? null,
                approvedByName: actor.actorName ?? null,
                approvedAt: new Date(),
                approvalNotes: payload?.approvalNotes?.trim() || null,
              }
            : {}),
          ...(willApproveVariance
            ? {
                varianceExplanation: resolvedExplanation,
                varianceApprovedById: actor.userId ?? null,
                varianceApprovedByName: actor.actorName ?? null,
                varianceApprovedAt: new Date(),
              }
            : {}),
        },
        include: MELTING_FULL_INCLUDE,
      })

      await this.logAudit(tx, {
        meltingId,
        companyId,
        branchId: existing.branchId,
        action: willApproveVariance ? 'VARIANCE_APPROVED' : 'APPROVED',
        fromStatus: existing.status,
        toStatus: nextStatus,
        actorId: actor.userId ?? null,
        actorName: actor.actorName ?? null,
        reason: payload?.approvalNotes?.trim() || (willApproveVariance ? resolvedExplanation : null),
      })

      if (!payload?.skipApprovalRequestSync && existing.approvalRequestId) {
        const synced = await tx.approvalRequest.updateMany({
          where: { id: existing.approvalRequestId, status: 'PENDING' },
          data: {
            status: 'APPROVED',
            approverId: actor.userId ?? null,
            decisionReason: payload?.approvalNotes?.trim() || 'Approved on melting batch',
            decisionAt: new Date(),
            executionStatus: 'EXECUTED',
            executionResult: {
              meltingId,
              meltingNumber: existing.meltingNumber,
              status: nextStatus,
            },
          },
        })
        if (synced.count > 0) {
          await tx.approvalAuditLog.create({
            data: {
              approvalRequestId: existing.approvalRequestId,
              action: 'APPROVED',
              performedById: actor.userId ?? null,
              performedByName: actor.actorName || 'Approver',
              decisionReason: payload?.approvalNotes?.trim() || 'Approved on melting batch',
              metadata: { source: 'MELTING_MODULE', meltingId },
            },
          })
        }
      }

      const targetNotifyUserId = existing.submittedById || existing.createdById
      if (targetNotifyUserId && targetNotifyUserId !== actor.userId) {
        await notificationsRepository.create(
          {
            companyId,
            branchId: existing.branchId ?? null,
            userId: targetNotifyUserId,
            type: 'APPROVAL',
            priority: 'MEDIUM',
            title: `Melting Batch Approved: ${existing.meltingNumber}`,
            message: `${actor.actorName || 'Approver'} approved melting batch ${existing.meltingNumber}. You can now proceed with starting melting.`,
            actionLabel: 'Open Batch',
            actionUrl: `/metals/melting/${existing.id}`,
            link: `/metals/melting/${existing.id}`,
            metadata: {
              meltingId: existing.id,
              meltingNumber: existing.meltingNumber,
              decision: 'APPROVED',
              approvedById: actor.userId ?? null,
              approvedByName: actor.actorName ?? null,
            },
          },
          tx
        )
      }

      return tx.metalMelting.findUniqueOrThrow({ where: { id: meltingId }, include: MELTING_FULL_INCLUDE })
    })
  }

  async rejectBatch(
    companyId: string,
    meltingId: string,
    actor: MeltingActor,
    reason: string,
    options?: { skipApprovalRequestSync?: boolean | undefined }
  ) {
    return prisma.$transaction(async (tx) => {
      if (!reason || reason.trim().length < 5) {
        throw new Error('REJECTION_REASON_REQUIRED: Rejection reason must be at least 5 characters.')
      }
      const existing = await tx.metalMelting.findFirst({ where: { id: meltingId, companyId } })
      if (!existing) throw new Error('NOT_FOUND: Melting batch not found.')
      if (!['PENDING_APPROVAL', 'APPROVED', 'COMPLETED'].includes(existing.status)) {
        throw new Error(`INVALID_STATE: Only unposted Pending, Approved, or Completed batches can be rejected (current: ${existing.status}).`)
      }
      if (existing.postedAt) {
        throw new Error('INVALID_STATE: Already posted batches must be cancelled through controlled reversal, not rejected.')
      }

      const updated = await tx.metalMelting.update({
        where: { id: meltingId },
        data: {
          status: 'REJECTED',
          rejectedById: actor.userId ?? null,
          rejectedByName: actor.actorName ?? null,
          rejectedAt: new Date(),
          rejectionReason: reason.trim(),
        },
        include: MELTING_FULL_INCLUDE,
      })

      await this.logAudit(tx, {
        meltingId,
        companyId,
        branchId: existing.branchId,
        action: 'REJECTED',
        fromStatus: existing.status,
        toStatus: 'REJECTED',
        actorId: actor.userId ?? null,
        actorName: actor.actorName ?? null,
        reason: reason.trim(),
      })

      if (!options?.skipApprovalRequestSync && existing.approvalRequestId) {
        const synced = await tx.approvalRequest.updateMany({
          where: { id: existing.approvalRequestId, status: 'PENDING' },
          data: {
            status: 'REJECTED',
            approverId: actor.userId ?? null,
            decisionReason: reason.trim(),
            decisionAt: new Date(),
            executionStatus: 'NOT_REQUIRED',
          },
        })
        if (synced.count > 0) {
          await tx.approvalAuditLog.create({
            data: {
              approvalRequestId: existing.approvalRequestId,
              action: 'REJECTED',
              performedById: actor.userId ?? null,
              performedByName: actor.actorName || 'Approver',
              decisionReason: reason.trim(),
              metadata: { source: 'MELTING_MODULE', meltingId },
            },
          })
        }
      }

      const targetNotifyUserId = existing.submittedById || existing.createdById
      if (targetNotifyUserId && targetNotifyUserId !== actor.userId) {
        await notificationsRepository.create(
          {
            companyId,
            branchId: existing.branchId ?? null,
            userId: targetNotifyUserId,
            type: 'APPROVAL',
            priority: 'HIGH',
            title: `Melting Batch Rejected: ${existing.meltingNumber}`,
            message: `${actor.actorName || 'Approver'} rejected melting batch ${existing.meltingNumber}. Reason: ${reason.trim()}`,
            actionLabel: 'Review & Revise',
            actionUrl: `/metals/melting/${existing.id}`,
            link: `/metals/melting/${existing.id}`,
            metadata: {
              meltingId: existing.id,
              meltingNumber: existing.meltingNumber,
              decision: 'REJECTED',
              rejectionReason: reason.trim(),
              rejectedById: actor.userId ?? null,
              rejectedByName: actor.actorName ?? null,
            },
          },
          tx
        )
      }

      return updated
    })
  }

  async startMeltingBatch(
    companyId: string,
    meltingId: string,
    actor: MeltingActor,
    payload?: { furnaceId?: string | undefined; operatorEmployeeId?: string | undefined; operatorName?: string | undefined; startTime?: string | undefined }
  ) {
    return prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('MELT_STOCK'), hashtext(${companyId}))`

      const existing = await tx.metalMelting.findFirst({
        where: { id: meltingId, companyId },
        include: { inputs: true, alloys: true },
      })
      if (!existing) throw new Error('NOT_FOUND: Melting batch not found.')
      if (existing.status !== 'APPROVED') {
        throw new Error(`INVALID_STATE: Batch must be APPROVED before starting melting (current: ${existing.status}).`)
      }

      // Critical Rule 7: Validate available input stock before starting
      await this.validateInputAndAlloyAvailability(
        tx,
        companyId,
        existing.metalType as MeltingMetalType,
        existing.inputs.map((i) => ({
          inventoryItemId: i.inventoryItemId,
          karigarMovementId: i.karigarMovementId,
          ownershipType: i.ownershipType,
          netWeight: i.netWeight,
          purity: i.purity,
        })),
        existing.alloys.map((a) => ({
          sourceType: a.sourceType,
          inventoryItemId: a.inventoryItemId,
          alloyWeight: a.alloyWeight,
          alloyType: a.alloyType,
        })),
        existing.id
      )

      await this.validateCascadingDestination(
        tx,
        companyId,
        existing.branchId,
        existing.warehouseId,
        existing.destinationLocationId,
        existing.destinationVaultName
      )

      let resolvedOpName = payload?.operatorName?.trim() || existing.operatorName
      if (payload?.operatorEmployeeId) {
        const emp = await tx.employee.findFirst({
          where: { id: payload.operatorEmployeeId, companyId },
          select: { name: true },
        })
        if (emp) resolvedOpName = emp.name
      }

      const updated = await tx.metalMelting.update({
        where: { id: meltingId },
        data: {
          status: 'IN_PROGRESS',
          startTime: payload?.startTime ? new Date(payload.startTime) : existing.startTime || new Date(),
          ...(payload?.furnaceId ? { furnaceId: payload.furnaceId.trim() } : {}),
          ...(payload?.operatorEmployeeId ? { operatorEmployeeId: payload.operatorEmployeeId } : {}),
          operatorName: resolvedOpName,
        },
        include: MELTING_FULL_INCLUDE,
      })

      await this.logAudit(tx, {
        meltingId,
        companyId,
        branchId: existing.branchId,
        action: 'STARTED',
        fromStatus: 'APPROVED',
        toStatus: 'IN_PROGRESS',
        actorId: actor.userId ?? null,
        actorName: actor.actorName ?? null,
        details: { furnaceId: updated.furnaceId, operatorName: updated.operatorName },
      })

      return updated
    })
  }

  async completeMeltingBatch(dto: CompleteMeltingBatchDto, actor: MeltingActor) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.metalMelting.findFirst({
        where: { id: dto.meltingId, companyId: dto.companyId },
        include: { inputs: true, alloys: true, attachments: true },
      })
      if (!existing) throw new Error('NOT_FOUND: Melting batch not found.')
      if (existing.status !== 'IN_PROGRESS') {
        throw new Error(`INVALID_STATE: Only IN_PROGRESS melting batches can be marked COMPLETED (current: ${existing.status}).`)
      }

      const metalType = existing.metalType as MeltingMetalType
      const outPurityCheck = assertPurityMatchesMetal(
        metalType,
        dto.outputPurity || existing.outputPurity,
        dto.outputPurityPercent ?? Number(existing.outputPurityPercent)
      )

      const alloysToUse = dto.alloys
        ? dto.alloys.map((al) => ({ ...al, resolvedPercent: al.alloyPurityPercent ?? 0 }))
        : existing.alloys.map((al) => ({
            alloyType: al.alloyType,
            alloyPurity: al.alloyPurity,
            alloyPurityPercent: Number(al.alloyPurityPercent),
            resolvedPercent: Number(al.alloyPurityPercent),
            alloyWeight: Number(al.alloyWeight),
            sourceType: (al.sourceType as 'INVENTORY_ITEM' | 'WORKSHOP_CONSUMABLE') || 'WORKSHOP_CONSUMABLE',
            inventoryItemId: al.inventoryItemId ?? undefined,
            warehouseId: al.warehouseId ?? undefined,
            locationId: al.locationId ?? undefined,
            notes: al.notes ?? undefined,
          }))

      const calc = calculateMeltingMassBalance({
        metalType,
        inputPurity: existing.inputPurity,
        inputPurityPercent: Number(existing.inputPurityPercent),
        inputGrossWeight: Number(existing.inputGrossWeight),
        inputNetWeight: Number(existing.inputNetWeight),
        inputs: existing.inputs.map((i) => ({
          grossWeight: Number(i.grossWeight),
          netWeight: Number(i.netWeight),
          purity: i.purity,
          purityPercent: Number(i.purityPercent),
        })),
        outputPurity: outPurityCheck.normalizedPurity,
        outputPurityPercent: outPurityCheck.purityPercent,
        targetOutputPurity: existing.targetOutputPurity,
        targetOutputPurityPercent: existing.targetOutputPurityPercent ? Number(existing.targetOutputPurityPercent) : null,
        outputGrossWeight: dto.outputGrossWeight ?? dto.outputNetWeight,
        outputNetWeight: dto.outputNetWeight,
        expectedOutputWeight: existing.expectedOutputWeight ? Number(existing.expectedOutputWeight) : null,
        alloys: alloysToUse.map((a) => ({
          alloyType: a.alloyType,
          alloyPurity: a.alloyPurity,
          alloyPurityPercent: a.resolvedPercent,
          alloyWeight: a.alloyWeight,
        })),
      })

      const processType = (dto.processType || existing.processType) as MeltingProcessType
      if (processType === 'MELTING' && calc.isPurityIncreaseOverMix) {
        throw new Error(
          `PURITY_UPGRADE_NOT_ALLOWED: Actual output purity (${outPurityCheck.purityPercent.toFixed(2)}%) exceeds input mix purity (${calc.effectiveMixPurityPercent.toFixed(2)}%). Melting alone cannot raise purity; record alloying additions or classify as Refining.`
        )
      }

      const completionDt = dto.completionTime ? new Date(dto.completionTime) : new Date()
      if (existing.startTime && completionDt < existing.startTime) {
        throw new Error('INVALID_TIME: Completion time cannot be earlier than start time.')
      }

      const explanation = dto.varianceExplanation?.trim() || existing.varianceExplanation?.trim() || null
      if (calc.requiresVarianceApproval && (!explanation || explanation.length < 5)) {
        throw new Error(
          `OVER_RECOVERY_REQUIRES_EXPLANATION: Actual recovery (${calc.recoveryPercentage.toFixed(2)}%) exceeds 100% or output weight exceeds charged weight. Provide a written explanation before completing.`
        )
      }

      if (dto.alloys) {
        await this.validateInputAndAlloyAvailability(
          tx,
          dto.companyId,
          metalType,
          existing.inputs.map((i) => ({
            inventoryItemId: i.inventoryItemId,
            karigarMovementId: i.karigarMovementId,
            ownershipType: i.ownershipType,
            netWeight: i.netWeight,
            purity: i.purity,
          })),
          alloysToUse.map((a) => ({
            sourceType: a.sourceType ?? 'WORKSHOP_CONSUMABLE',
            inventoryItemId: a.inventoryItemId ?? null,
            alloyWeight: new Prisma.Decimal(a.alloyWeight),
            alloyType: a.alloyType,
          })),
          existing.id
        )

        await tx.metalMeltingAlloy.deleteMany({ where: { meltingId: existing.id } })
        if (alloysToUse.length > 0) {
          await tx.metalMeltingAlloy.createMany({
            data: alloysToUse.map((al) => {
              const preciousPct = resolveAlloyPreciousContributionPercent(metalType, al.alloyType, al.resolvedPercent)
              return {
                meltingId: existing.id,
                alloyType: al.alloyType.trim(),
                alloyPurity: al.alloyPurity.trim(),
                alloyPurityPercent: new Prisma.Decimal(al.resolvedPercent),
                alloyWeight: new Prisma.Decimal(al.alloyWeight),
                preciousFineWeight: new Prisma.Decimal(al.alloyWeight).mul(preciousPct).div(100).toDecimalPlaces(4),
                sourceType: al.sourceType || 'WORKSHOP_CONSUMABLE',
                inventoryItemId: al.inventoryItemId ?? null,
                warehouseId: al.warehouseId ?? null,
                locationId: al.locationId ?? null,
                notes: al.notes ?? null,
              }
            }),
          })
        }
      }

      if (dto.attachments && dto.attachments.length > 0) {
        await tx.metalMeltingAttachment.createMany({
          data: dto.attachments.map((att) => ({
            meltingId: existing.id,
            companyId: dto.companyId,
            category: att.category,
            fileName: att.fileName,
            originalName: att.originalName,
            mimeType: att.mimeType,
            fileSize: att.fileSize ?? 0,
            fileUrl: att.fileUrl,
            notes: att.notes ?? null,
            uploadedById: actor.userId ?? null,
          })),
        })
      }

      let resolvedOpName = dto.operatorName?.trim() || existing.operatorName
      if (dto.operatorEmployeeId) {
        const emp = await tx.employee.findFirst({
          where: { id: dto.operatorEmployeeId, companyId: dto.companyId },
          select: { name: true },
        })
        if (emp) resolvedOpName = emp.name
      }

      const updated = await tx.metalMelting.update({
        where: { id: existing.id },
        data: {
          status: 'COMPLETED',
          processType,
          outputPurity: outPurityCheck.normalizedPurity,
          outputPurityPercent: calc.outputPurityPercent,
          outputGrossWeight: calc.outputGrossWeight,
          outputNetWeight: calc.outputNetWeight,
          outputFineWeight: calc.outputFineWeight,
          totalAlloyWeight: calc.totalAlloyWeight,
          addedPreciousFineWeight: calc.addedPreciousFineWeight,
          totalFineInputWeight: calc.totalFineInputWeight,
          meltingLossWeight: calc.meltingLossWeight,
          fineMetalLossWeight: calc.fineMetalLossWeight,
          physicalWeightDifference: calc.physicalWeightDifference,
          wastageWeight: dto.wastageWeight !== undefined ? new Prisma.Decimal(dto.wastageWeight) : existing.wastageWeight,
          recoveryPercentage: calc.recoveryPercentage,
          lossPercentage: calc.lossPercentage,
          completionTime: completionDt,
          ...(dto.temperatureC !== undefined ? { temperatureC: new Prisma.Decimal(dto.temperatureC) } : {}),
          ...(dto.fluxMaterialDetails !== undefined ? { fluxMaterialDetails: dto.fluxMaterialDetails?.trim() || null } : {}),
          ...(dto.fluxWeight !== undefined ? { fluxWeight: new Prisma.Decimal(dto.fluxWeight) } : {}),
          ...(dto.furnaceId !== undefined ? { furnaceId: dto.furnaceId?.trim() || null } : {}),
          ...(dto.operatorEmployeeId !== undefined ? { operatorEmployeeId: dto.operatorEmployeeId || null } : {}),
          operatorName: resolvedOpName,
          requiresVarianceApproval: calc.requiresVarianceApproval,
          varianceExplanation: explanation,
          // Reset variance sign-off if actual metrics crossed >100% at completion
          ...(calc.requiresVarianceApproval ? { varianceApprovedById: null, varianceApprovedByName: null, varianceApprovedAt: null } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
        },
        include: MELTING_FULL_INCLUDE,
      })

      await this.logAudit(tx, {
        meltingId: existing.id,
        companyId: dto.companyId,
        branchId: existing.branchId,
        action: 'COMPLETED',
        fromStatus: 'IN_PROGRESS',
        toStatus: 'COMPLETED',
        actorId: actor.userId ?? null,
        actorName: actor.actorName ?? null,
        details: {
          outputNetWeight: calc.outputNetWeight.toNumber(),
          outputPurity: outPurityCheck.normalizedPurity,
          outputFineWeight: calc.outputFineWeight.toNumber(),
          recoveryPercentage: calc.recoveryPercentage.toNumber(),
          fineMetalLossWeight: calc.fineMetalLossWeight.toNumber(),
          requiresVarianceApproval: calc.requiresVarianceApproval,
        },
      })

      return updated
    })
  }

  async postMeltingBatch(
    companyId: string,
    meltingId: string,
    actor: MeltingActor,
    payload?: { approveVariance?: boolean | undefined; varianceExplanation?: string | undefined; notes?: string | undefined; idempotencyKey?: string | undefined }
  ) {
    return prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('MELT_POST'), hashtext(${companyId}))`

      const existing = await tx.metalMelting.findFirst({
        where: { id: meltingId, companyId },
        include: { inputs: true, alloys: true, attachments: true },
      })
      if (!existing) throw new Error('NOT_FOUND: Melting batch not found.')

      if (existing.status === 'POSTED' || existing.postedAt) {
        if (payload?.idempotencyKey && existing.idempotencyKey === payload.idempotencyKey) {
          const fullExisting = await tx.metalMelting.findUniqueOrThrow({ where: { id: existing.id }, include: MELTING_FULL_INCLUDE })
          return { melting: fullExisting, isDuplicate: true }
        }
        throw new Error(`DUPLICATE_POSTING: Batch '${existing.meltingNumber}' has already been posted to inventory and ledger.`)
      }

      if (existing.status !== 'COMPLETED') {
        throw new Error(`INVALID_STATE: Only COMPLETED melting batches can be posted to Inventory (current status: ${existing.status}).`)
      }

      const metalType = existing.metalType as MeltingMetalType
      const calc = calculateMeltingMassBalance({
        metalType,
        inputPurity: existing.inputPurity,
        inputPurityPercent: Number(existing.inputPurityPercent),
        inputGrossWeight: Number(existing.inputGrossWeight),
        inputNetWeight: Number(existing.inputNetWeight),
        inputs: existing.inputs.map((i) => ({
          grossWeight: Number(i.grossWeight),
          netWeight: Number(i.netWeight),
          purity: i.purity,
          purityPercent: Number(i.purityPercent),
        })),
        outputPurity: existing.outputPurity,
        outputPurityPercent: Number(existing.outputPurityPercent),
        targetOutputPurity: existing.targetOutputPurity,
        targetOutputPurityPercent: existing.targetOutputPurityPercent ? Number(existing.targetOutputPurityPercent) : null,
        outputGrossWeight: Number(existing.outputGrossWeight),
        outputNetWeight: Number(existing.outputNetWeight),
        expectedOutputWeight: existing.expectedOutputWeight ? Number(existing.expectedOutputWeight) : null,
        alloys: existing.alloys.map((a) => ({
          alloyType: a.alloyType,
          alloyPurity: a.alloyPurity,
          alloyPurityPercent: Number(a.alloyPurityPercent),
          alloyWeight: Number(a.alloyWeight),
        })),
      })

      if (existing.processType === 'MELTING' && calc.isPurityIncreaseOverMix) {
        throw new Error('PURITY_UPGRADE_NOT_ALLOWED: Simple melting cannot raise purity without Alloying additions or Refining.')
      }

      if (calc.requiresVarianceApproval) {
        const explanation = payload?.varianceExplanation?.trim() || existing.varianceExplanation?.trim() || ''
        if (!explanation || explanation.length < 5) {
          throw new Error('VARIANCE_EXPLANATION_REQUIRED: Recovery above 100% requires a written explanation before posting.')
        }
        if (existing.attachments.length === 0) {
          throw new Error(
            'SUPPORTING_EVIDENCE_REQUIRED: Recovery above 100% cannot be posted without supporting attachment evidence (weighing slip / assay report / photo).'
          )
        }
        if (!existing.varianceApprovedAt && !payload?.approveVariance) {
          throw new Error(
            'VARIANCE_APPROVAL_REQUIRED: Recovery percentage exceeds 100%. Authorized supervisor approval of the variance is required before posting.'
          )
        }
      }

      const { warehouse: destWh, destinationLocation } = await this.validateCascadingDestination(
        tx,
        companyId,
        existing.branchId,
        existing.warehouseId,
        existing.destinationLocationId,
        existing.destinationVaultName
      )

      // Atomic state transition lock BEFORE modifying inventory
      const claimed = await tx.metalMelting.updateMany({
        where: { id: existing.id, companyId, status: 'COMPLETED', postedAt: null },
        data: {
          status: 'POSTED',
          postedById: actor.userId ?? null,
          postedByName: actor.actorName ?? null,
          postedAt: new Date(),
          ...(calc.requiresVarianceApproval && !existing.varianceApprovedAt
            ? {
                varianceExplanation: payload?.varianceExplanation?.trim() || existing.varianceExplanation,
                varianceApprovedById: actor.userId ?? null,
                varianceApprovedByName: actor.actorName ?? null,
                varianceApprovedAt: new Date(),
              }
            : {}),
        },
      })
      if (claimed.count !== 1) {
        throw new Error('DUPLICATE_POSTING: Batch was already posted by another request.')
      }

      const isCustomerCustody = existing.ownershipType === 'CUSTOMER_CUSTODY'
      const warehouseDebitTotals = new Map<string, { warehouseId: string; metalType: string; purity: string; net: Prisma.Decimal; fine: Prisma.Decimal }>()

      const accumulateLedgerDebit = (whId: string, mType: string, purity: string, netW: Prisma.Decimal, fineW: Prisma.Decimal) => {
        const k = `${whId}:${mType}:${purity}`
        const cur = warehouseDebitTotals.get(k) || { warehouseId: whId, metalType: mType, purity, net: new Prisma.Decimal(0), fine: new Prisma.Decimal(0) }
        cur.net = cur.net.add(netW)
        cur.fine = cur.fine.add(fineW)
        warehouseDebitTotals.set(k, cur)
      }

      // 1. Deduct / Consume Inputs (Atomic negative-stock safe)
      for (const inp of existing.inputs) {
        if (inp.inventoryItemId) {
          const item = await tx.inventoryItem.findFirst({ where: { id: inp.inventoryItemId, companyId } })
          if (!item || item.status !== 'IN_STOCK') {
            throw new Error(`ITEM_NOT_AVAILABLE: Input item '${inp.itemCode || inp.inventoryItemId}' is not IN_STOCK.`)
          }

          const availNet = new Prisma.Decimal(item.netWeight || 0)
          const availGross = new Prisma.Decimal(item.grossWeight || 0)
          const availFine = new Prisma.Decimal(item.fineWeight || 0)
          const reqNet = new Prisma.Decimal(inp.netWeight)
          if (reqNet.gt(availNet)) {
            throw new Error(
              `INSUFFICIENT_STOCK: Item '${item.itemCode}' has ${availNet.toFixed(4)}g available, required ${reqNet.toFixed(4)}g.`
            )
          }

          const isFullConsume = availNet.sub(reqNet).abs().lte(new Prisma.Decimal('0.0005'))
          const consumeGross = isFullConsume ? availGross : Prisma.Decimal.min(availGross, new Prisma.Decimal(inp.grossWeight))
          const consumeFine = isFullConsume ? availFine : Prisma.Decimal.min(availFine, new Prisma.Decimal(inp.fineWeight))
          const consumeQty = isFullConsume ? new Prisma.Decimal(item.quantity) : new Prisma.Decimal(0)

          const existingMeta = (item.metadata && typeof item.metadata === 'object' && !Array.isArray(item.metadata))
            ? (item.metadata as Record<string, unknown>)
            : {}

          const itemClaim = await tx.inventoryItem.updateMany({
            where: { id: item.id, companyId, status: 'IN_STOCK', netWeight: { gte: reqNet } },
            data: isFullConsume
              ? {
                  status: 'MELTED',
                  grossWeight: new Prisma.Decimal(0),
                  netWeight: new Prisma.Decimal(0),
                  fineWeight: new Prisma.Decimal(0),
                  quantity: new Prisma.Decimal(0),
                  metadata: {
                    ...existingMeta,
                    meltedInBatch: existing.meltingNumber,
                    preMeltGrossWeight: availGross.toNumber(),
                    preMeltNetWeight: availNet.toNumber(),
                    preMeltFineWeight: availFine.toNumber(),
                    preMeltQuantity: Number(item.quantity),
                  },
                }
              : {
                  netWeight: availNet.sub(reqNet),
                  grossWeight: Prisma.Decimal.max(new Prisma.Decimal(0), availGross.sub(consumeGross)),
                  fineWeight: Prisma.Decimal.max(new Prisma.Decimal(0), availFine.sub(consumeFine)),
                },
          })
          if (itemClaim.count !== 1) {
            throw new Error(`INSUFFICIENT_STOCK: Concurrent modification prevented deduction for '${item.itemCode}'.`)
          }

          if (item.productId && item.warehouseId) {
            await tx.stockBalance.updateMany({
              where: { warehouseId: item.warehouseId, locationId: item.locationId, productId: item.productId },
              data: {
                ...(isFullConsume ? { quantityOnHand: { decrement: consumeQty }, quantityAvailable: { decrement: consumeQty } } : {}),
                totalGrossWeight: { decrement: consumeGross },
                totalNetWeight: { decrement: reqNet },
                totalFineWeight: { decrement: consumeFine },
                lastMovementAt: new Date(),
              },
            })
          }

          const moveNo = await this.generateMovementNumber(tx, companyId, 'LEDGER-MELT-IN')
          const issueLedger = await tx.inventoryLedger.create({
            data: {
              movementNumber: moveNo,
              companyId,
              branchId: existing.branchId ?? item.branchId ?? null,
              sourceWarehouseId: item.warehouseId ?? null,
              sourceLocationId: item.locationId ?? null,
              inventoryItemId: item.id,
              productId: item.productId ?? null,
              quantity: consumeQty,
              unit: item.unit,
              grossWeight: consumeGross,
              netWeight: reqNet,
              fineWeight: consumeFine,
              movementType: 'ISSUE',
              referenceType: 'STOCK_MELTING',
              referenceId: existing.id,
              batchLot: item.batchLot ?? null,
              performedByUserId: actor.userId ?? null,
              reason: `Melted Input Consumed (${existing.meltingNumber})`,
              notes: `Consumed from ${item.itemCode}`,
            },
          })

          // If input was Jewellery (excluded from reconcileMetalStock bullion physical items), record reclassification credit so MetalLedger stays balanced
          const itemMetal = resolveBullionMetalType(item.itemType, item.purity, item.name)
          if (!MELTING_BULLION_ITEM_TYPES.has(item.itemType) && !isCustomerCustody) {
            const adjTxNo = await this.generateMetalLedgerTxNumber(tx, companyId)
            await tx.metalLedgerReference.create({
              data: {
                transactionNumber: adjTxNo,
                companyId,
                branchId: existing.branchId ?? null,
                transactionType: 'ADJUSTMENT',
                metalType: itemMetal,
                purity: inp.purity,
                debitWeight: new Prisma.Decimal(0),
                creditWeight: reqNet,
                fineWeight: consumeFine,
                referenceType: 'STOCK_MELTING_RECLASSIFY',
                referenceId: existing.id,
                inventoryLedgerId: issueLedger.id,
                warehouseId: item.warehouseId || destWh.id,
                notes: `Reclassify Jewellery (${item.itemCode}) into Melting Batch ${existing.meltingNumber}`,
              },
            })
          }

          if (!isCustomerCustody) {
            accumulateLedgerDebit(item.warehouseId || destWh.id, itemMetal, inp.purity, reqNet, consumeFine)
          }
        } else if (inp.karigarMovementId) {
          // Karigar Return Custody Workflow -> Return into vault -> Consume in melting
          const issueMov = await tx.karigarMaterialMovement.findFirst({
            where: { id: inp.karigarMovementId, companyId, movementType: 'ISSUE' },
          })
          if (!issueMov) throw new Error(`ITEM_NOT_FOUND: Karigar issue movement '${inp.karigarMovementId}' missing.`)

          const retNo = `KRET-MELT-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`
          const retMov = await tx.karigarMaterialMovement.create({
            data: {
              transactionNumber: retNo,
              idempotencyKey: `MELT-KRET-${existing.id}-${inp.id}`,
              companyId,
              branchId: existing.branchId ?? issueMov.branchId,
              karigarId: issueMov.karigarId,
              productId: issueMov.productId,
              warehouseId: inp.warehouseId || issueMov.warehouseId,
              locationId: inp.locationId ?? issueMov.locationId,
              issueMovementId: issueMov.id,
              movementType: 'RETURN',
              quantity: new Prisma.Decimal(1),
              unit: issueMov.unit,
              grossWeight: inp.grossWeight,
              netWeight: inp.netWeight,
              fineWeight: inp.fineWeight,
              unitCost: issueMov.unitCost,
              totalCost: issueMov.unitCost.mul(inp.grossWeight),
              reference: existing.meltingNumber,
              notes: `Karigar return directly charged into melting ${existing.meltingNumber}`,
              performedByUserId: actor.userId ?? null,
            },
          })

          const kretLedgNo = await this.generateMovementNumber(tx, companyId, 'MOV-KRET')
          await tx.inventoryLedger.create({
            data: {
              movementNumber: kretLedgNo,
              companyId,
              branchId: existing.branchId ?? issueMov.branchId,
              destWarehouseId: inp.warehouseId || issueMov.warehouseId,
              destLocationId: inp.locationId ?? issueMov.locationId,
              productId: issueMov.productId,
              quantity: new Prisma.Decimal(1),
              unit: issueMov.unit,
              grossWeight: inp.grossWeight,
              netWeight: inp.netWeight,
              fineWeight: inp.fineWeight,
              movementType: 'KARIGAR_RETURN',
              referenceType: 'KARIGAR_MATERIAL_MOVEMENT',
              referenceId: retMov.id,
              performedByUserId: actor.userId ?? null,
              reason: `Karigar Return for Melting (${existing.meltingNumber})`,
            },
          })

          const mlrInNo = await this.generateMetalLedgerTxNumber(tx, companyId)
          await tx.metalLedgerReference.create({
            data: {
              transactionNumber: mlrInNo,
              companyId,
              branchId: existing.branchId ?? null,
              transactionType: 'METAL_RETURN',
              metalType,
              purity: inp.purity,
              debitWeight: new Prisma.Decimal(0),
              creditWeight: inp.netWeight,
              fineWeight: inp.fineWeight,
              referenceType: 'KARIGAR_MATERIAL_MOVEMENT',
              referenceId: retMov.id,
              warehouseId: inp.warehouseId || issueMov.warehouseId,
              notes: `Karigar return intake for ${existing.meltingNumber}`,
            },
          })
          accumulateLedgerDebit(inp.warehouseId || issueMov.warehouseId, metalType, inp.purity, inp.netWeight, inp.fineWeight)
        } else if (
          existing.ownershipType === 'SUPPLIER_INWARD' ||
          existing.ownershipType === 'SUPPLIER_CONSIGNMENT' ||
          inp.ownershipType === 'SUPPLIER_INWARD' ||
          inp.ownershipType === 'SUPPLIER_CONSIGNMENT'
        ) {
          // External supplier inward workflow: create MetalReceipt first so company bullion stock increases legitimately before melt deduction
          const rcpNo = await this.generateReceiptNumber(tx, companyId)
          const srcWhId = inp.warehouseId || existing.sourceWarehouseId || destWh.id
          const receipt = await tx.metalReceipt.create({
            data: {
              receiptNumber: rcpNo,
              companyId,
              branchId: existing.branchId ?? null,
              supplierId: existing.supplierId ?? null,
              metalType,
              purity: inp.purity,
              grossWeight: inp.grossWeight,
              netWeight: inp.netWeight,
              fineWeight: inp.fineWeight,
              warehouseId: srcWhId,
              locationId: inp.locationId || existing.sourceLocationId || null,
              batchLot: existing.referenceDocumentNumber || rcpNo,
              ratePerGram: new Prisma.Decimal(0),
              metalValue: new Prisma.Decimal(0),
              receivedById: actor.userId ?? null,
              notes: `External inward metal receipt linked to melting ${existing.meltingNumber} (Doc: ${existing.referenceDocumentNumber || 'N/A'})`,
            },
          })

          const inSku = await this.generateSku(tx, companyId, 'M-SKU')
          const recItem = await tx.inventoryItem.create({
            data: {
              sku: inSku,
              itemCode: `M-CODE-${rcpNo}`,
              name: `${metalType} External Inward (${inp.purity})`,
              itemType: `${metalType}_BULLION`,
              companyId,
              branchId: existing.branchId ?? null,
              warehouseId: srcWhId,
              locationId: inp.locationId || existing.sourceLocationId || null,
              batchLot: existing.referenceDocumentNumber || rcpNo,
              purity: inp.purity,
              grossWeight: new Prisma.Decimal(0),
              netWeight: new Prisma.Decimal(0),
              fineWeight: new Prisma.Decimal(0),
              quantity: new Prisma.Decimal(0),
              unit: 'PIECE',
              status: 'MELTED',
              metadata: {
                preMeltGrossWeight: Number(inp.grossWeight),
                preMeltNetWeight: Number(inp.netWeight),
                preMeltFineWeight: Number(inp.fineWeight),
                preMeltQuantity: 1,
                receiptId: receipt.id,
                meltedInBatch: existing.meltingNumber,
              },
            },
          })
          await tx.metalMeltingInputItem.update({
            where: { id: inp.id },
            data: { inventoryItemId: recItem.id, itemCode: recItem.itemCode },
          })

          const recMoveNo = await this.generateMovementNumber(tx, companyId, 'LEDGER-MRCP')
          const recLedger = await tx.inventoryLedger.create({
            data: {
              movementNumber: recMoveNo,
              companyId,
              branchId: existing.branchId ?? null,
              destWarehouseId: srcWhId,
              destLocationId: inp.locationId || existing.sourceLocationId || null,
              inventoryItemId: recItem.id,
              quantity: new Prisma.Decimal(1),
              unit: 'PIECE',
              grossWeight: inp.grossWeight,
              netWeight: inp.netWeight,
              fineWeight: inp.fineWeight,
              movementType: 'RECEIPT',
              referenceType: 'METAL_RECEIPT',
              referenceId: receipt.id,
              reason: `Supplier Inward Metal Receipt (${existing.referenceDocumentNumber || rcpNo})`,
            },
          })

          const issueMoveNo = await this.generateMovementNumber(tx, companyId, 'LEDGER-MELT-IN')
          await tx.inventoryLedger.create({
            data: {
              movementNumber: issueMoveNo,
              companyId,
              branchId: existing.branchId ?? null,
              sourceWarehouseId: srcWhId,
              sourceLocationId: inp.locationId || existing.sourceLocationId || null,
              inventoryItemId: recItem.id,
              quantity: new Prisma.Decimal(1),
              unit: 'PIECE',
              grossWeight: inp.grossWeight,
              netWeight: inp.netWeight,
              fineWeight: inp.fineWeight,
              movementType: 'ISSUE',
              referenceType: 'STOCK_MELTING',
              referenceId: existing.id,
              reason: `Melted External Inward (${existing.meltingNumber})`,
            },
          })

          const mlrRecNo = await this.generateMetalLedgerTxNumber(tx, companyId)
          await tx.metalLedgerReference.create({
            data: {
              transactionNumber: mlrRecNo,
              companyId,
              branchId: existing.branchId ?? null,
              transactionType: 'METAL_RECEIPT',
              metalType,
              purity: inp.purity,
              debitWeight: new Prisma.Decimal(0),
              creditWeight: inp.netWeight,
              fineWeight: inp.fineWeight,
              referenceType: 'METAL_RECEIPT',
              referenceId: receipt.id,
              inventoryLedgerId: recLedger.id,
              warehouseId: srcWhId,
              notes: `Supplier inward receipt for ${existing.meltingNumber}`,
            },
          })

          accumulateLedgerDebit(srcWhId, metalType, inp.purity, inp.netWeight, inp.fineWeight)
        } else if (isCustomerCustody) {
          // Customer-owned metal: track via custody workflow, NEVER treat as company bullion inventory asset
          const custSku = await this.generateSku(tx, companyId, 'CUST-MELT')
          const custItem = await tx.inventoryItem.create({
            data: {
              sku: custSku,
              itemCode: `CUST-IN-${existing.meltingNumber}-${inp.id.slice(-4)}`,
              name: `Customer Custody ${metalType} (${inp.purity})`,
              itemType: 'CUSTOMER_CUSTODY_METAL',
              companyId,
              branchId: existing.branchId ?? null,
              warehouseId: inp.warehouseId || existing.sourceWarehouseId || destWh.id,
              locationId: inp.locationId || existing.sourceLocationId || null,
              purity: inp.purity,
              grossWeight: new Prisma.Decimal(0),
              netWeight: new Prisma.Decimal(0),
              fineWeight: new Prisma.Decimal(0),
              quantity: new Prisma.Decimal(0),
              unit: 'PIECE',
              status: 'MELTED',
              metadata: {
                ownership: 'CUSTOMER_CUSTODY',
                customerId: existing.customerId,
                referenceDocumentNumber: existing.referenceDocumentNumber,
                preMeltGrossWeight: Number(inp.grossWeight),
                preMeltNetWeight: Number(inp.netWeight),
                preMeltFineWeight: Number(inp.fineWeight),
              },
            },
          })
          await tx.metalMeltingInputItem.update({
            where: { id: inp.id },
            data: { inventoryItemId: custItem.id, itemCode: custItem.itemCode },
          })

          const custodyInNo = await this.generateMovementNumber(tx, companyId, 'LEDGER-CUST-IN')
          await tx.inventoryLedger.create({
            data: {
              movementNumber: custodyInNo,
              companyId,
              branchId: existing.branchId ?? null,
              destWarehouseId: inp.warehouseId || existing.sourceWarehouseId || destWh.id,
              inventoryItemId: custItem.id,
              quantity: new Prisma.Decimal(1),
              unit: 'PIECE',
              grossWeight: inp.grossWeight,
              netWeight: inp.netWeight,
              fineWeight: inp.fineWeight,
              movementType: 'RECEIPT',
              referenceType: 'STOCK_MELTING',
              referenceId: existing.id,
              reason: `Customer Custody Metal Intake (${existing.referenceDocumentNumber || existing.meltingNumber})`,
            },
          })
          const custodyIssueNo = await this.generateMovementNumber(tx, companyId, 'LEDGER-CUST-MELT')
          await tx.inventoryLedger.create({
            data: {
              movementNumber: custodyIssueNo,
              companyId,
              branchId: existing.branchId ?? null,
              sourceWarehouseId: inp.warehouseId || existing.sourceWarehouseId || destWh.id,
              inventoryItemId: custItem.id,
              quantity: new Prisma.Decimal(1),
              unit: 'PIECE',
              grossWeight: inp.grossWeight,
              netWeight: inp.netWeight,
              fineWeight: inp.fineWeight,
              movementType: 'ISSUE',
              referenceType: 'STOCK_MELTING',
              referenceId: existing.id,
              reason: `Customer Custody Metal Charged to Furnace (${existing.meltingNumber})`,
            },
          })
        } else {
          // Fallback COMPANY mode without explicit item ID: FIFO deduct from sourceWarehouseId + purity
          const srcWhId = inp.warehouseId || existing.sourceWarehouseId || destWh.id
          const availItems = await tx.inventoryItem.findMany({
            where: {
              companyId,
              warehouseId: srcWhId,
              purity: inp.purity,
              status: 'IN_STOCK',
              netWeight: { gt: 0 },
            },
            orderBy: { createdAt: 'asc' },
          })
          const totalAvail = availItems.reduce((acc, it) => acc.add(it.netWeight || 0), new Prisma.Decimal(0))
          const reqNet = new Prisma.Decimal(inp.netWeight)
          if (totalAvail.lt(reqNet)) {
            throw new Error(
              `INSUFFICIENT_STOCK: Available stock in source vault is ${totalAvail.toFixed(4)}g, but melting requires ${reqNet.toFixed(4)}g for ${metalType} ${inp.purity}.`
            )
          }
          let rem = reqNet
          for (const it of availItems) {
            if (rem.lte(0)) break
            const itNet = new Prisma.Decimal(it.netWeight || 0)
            const itGross = new Prisma.Decimal(it.grossWeight || 0)
            const itFine = new Prisma.Decimal(it.fineWeight || 0)
            if (itNet.lte(rem)) {
              const claim = await tx.inventoryItem.updateMany({
                where: { id: it.id, companyId, status: 'IN_STOCK', netWeight: { gte: itNet } },
                data: { status: 'MELTED', grossWeight: 0, netWeight: 0, fineWeight: 0, quantity: 0 },
              })
              if (claim.count !== 1) throw new Error(`INSUFFICIENT_STOCK: Item '${it.itemCode}' modified concurrently.`)
              const movNo = await this.generateMovementNumber(tx, companyId, 'LEDGER-MELT-IN')
              await tx.inventoryLedger.create({
                data: {
                  movementNumber: movNo,
                  companyId,
                  branchId: existing.branchId ?? it.branchId ?? null,
                  sourceWarehouseId: srcWhId,
                  sourceLocationId: it.locationId ?? null,
                  inventoryItemId: it.id,
                  quantity: it.quantity,
                  unit: it.unit,
                  grossWeight: itGross,
                  netWeight: itNet,
                  fineWeight: itFine,
                  movementType: 'ISSUE',
                  referenceType: 'STOCK_MELTING',
                  referenceId: existing.id,
                  reason: `Melted Input Consumed (${existing.meltingNumber})`,
                },
              })
              rem = rem.sub(itNet)
            } else {
              const ratio = rem.div(itNet)
              const dedG = itGross.mul(ratio).toDecimalPlaces(4)
              const dedF = itFine.mul(ratio).toDecimalPlaces(4)
              const claim = await tx.inventoryItem.updateMany({
                where: { id: it.id, companyId, status: 'IN_STOCK', netWeight: { gte: rem } },
                data: {
                  netWeight: itNet.sub(rem),
                  grossWeight: Prisma.Decimal.max(new Prisma.Decimal(0), itGross.sub(dedG)),
                  fineWeight: Prisma.Decimal.max(new Prisma.Decimal(0), itFine.sub(dedF)),
                },
              })
              if (claim.count !== 1) throw new Error(`INSUFFICIENT_STOCK: Item '${it.itemCode}' modified concurrently.`)
              const movNo = await this.generateMovementNumber(tx, companyId, 'LEDGER-MELT-IN')
              await tx.inventoryLedger.create({
                data: {
                  movementNumber: movNo,
                  companyId,
                  branchId: existing.branchId ?? it.branchId ?? null,
                  sourceWarehouseId: srcWhId,
                  sourceLocationId: it.locationId ?? null,
                  inventoryItemId: it.id,
                  quantity: new Prisma.Decimal(0),
                  unit: it.unit,
                  grossWeight: dedG,
                  netWeight: rem,
                  fineWeight: dedF,
                  movementType: 'ISSUE',
                  referenceType: 'STOCK_MELTING',
                  referenceId: existing.id,
                  reason: `Partial Melted Input Consumed (${existing.meltingNumber})`,
                },
              })
              rem = new Prisma.Decimal(0)
            }
          }
          accumulateLedgerDebit(srcWhId, metalType, inp.purity, reqNet, inp.fineWeight)
        }
      }

      // 2. Deduct Inventory-Sourced Alloy Additions (Critical Rule 7)
      for (const al of existing.alloys) {
        if (al.sourceType === 'INVENTORY_ITEM' && al.inventoryItemId) {
          const item = await tx.inventoryItem.findFirst({ where: { id: al.inventoryItemId, companyId } })
          if (!item || item.status !== 'IN_STOCK') {
            throw new Error(`ITEM_NOT_AVAILABLE: Alloy stock item '${al.inventoryItemId}' is not IN_STOCK.`)
          }
          const availNet = new Prisma.Decimal(item.netWeight || 0)
          const availGross = new Prisma.Decimal(item.grossWeight || 0)
          const availFine = new Prisma.Decimal(item.fineWeight || 0)
          const reqAlloyWt = new Prisma.Decimal(al.alloyWeight)
          if (reqAlloyWt.gt(availNet)) {
            throw new Error(`INSUFFICIENT_STOCK: Alloy '${item.itemCode}' has ${availNet.toFixed(4)}g available, required ${reqAlloyWt.toFixed(4)}g.`)
          }

          const isFullAlloy = availNet.sub(reqAlloyWt).abs().lte(new Prisma.Decimal('0.0005'))
          const ratio = availNet.gt(0) ? reqAlloyWt.div(availNet) : new Prisma.Decimal(1)
          const dedGross = isFullAlloy ? availGross : availGross.mul(ratio).toDecimalPlaces(4)
          const dedFine = isFullAlloy ? availFine : availFine.mul(ratio).toDecimalPlaces(4)
          const dedQty = isFullAlloy ? item.quantity : new Prisma.Decimal(0)

          const alloyClaim = await tx.inventoryItem.updateMany({
            where: { id: item.id, companyId, status: 'IN_STOCK', netWeight: { gte: reqAlloyWt } },
            data: isFullAlloy
              ? { status: 'CONSUMED', grossWeight: 0, netWeight: 0, fineWeight: 0, quantity: 0 }
              : {
                  netWeight: availNet.sub(reqAlloyWt),
                  grossWeight: Prisma.Decimal.max(new Prisma.Decimal(0), availGross.sub(dedGross)),
                  fineWeight: Prisma.Decimal.max(new Prisma.Decimal(0), availFine.sub(dedFine)),
                },
          })
          if (alloyClaim.count !== 1) {
            throw new Error(`INSUFFICIENT_STOCK: Alloy '${item.itemCode}' changed concurrently before posting.`)
          }

          if (item.productId && item.warehouseId) {
            await tx.stockBalance.updateMany({
              where: { warehouseId: item.warehouseId, locationId: item.locationId, productId: item.productId },
              data: {
                ...(isFullAlloy ? { quantityOnHand: { decrement: dedQty }, quantityAvailable: { decrement: dedQty } } : {}),
                totalGrossWeight: { decrement: dedGross },
                totalNetWeight: { decrement: reqAlloyWt },
                totalFineWeight: { decrement: dedFine },
                lastMovementAt: new Date(),
              },
            })
          }

          const alloyMovNo = await this.generateMovementNumber(tx, companyId, 'LEDGER-MELT-ALY')
          const alloyLedger = await tx.inventoryLedger.create({
            data: {
              movementNumber: alloyMovNo,
              companyId,
              branchId: existing.branchId ?? item.branchId ?? null,
              sourceWarehouseId: item.warehouseId ?? null,
              sourceLocationId: item.locationId ?? null,
              inventoryItemId: item.id,
              productId: item.productId ?? null,
              quantity: dedQty,
              unit: item.unit,
              grossWeight: dedGross,
              netWeight: reqAlloyWt,
              fineWeight: dedFine,
              movementType: 'ISSUE',
              referenceType: 'STOCK_MELTING_ALLOY',
              referenceId: existing.id,
              performedByUserId: actor.userId ?? null,
              reason: `Alloy Addition Consumed (${existing.meltingNumber}: ${al.alloyType})`,
            },
          })

          // If alloy item was tracked in precious bullion pool (reconcileMetalStock), post debit to keep reconciliation 100% exact
          if (MELTING_BULLION_ITEM_TYPES.has(item.itemType)) {
            const alMetal = resolveBullionMetalType(item.itemType, item.purity, item.name)
            const alPurity = item.purity || al.alloyPurity
            const alMlrNo = await this.generateMetalLedgerTxNumber(tx, companyId)
            await tx.metalLedgerReference.create({
              data: {
                transactionNumber: alMlrNo,
                companyId,
                branchId: existing.branchId ?? null,
                transactionType: 'MELTING',
                metalType: alMetal,
                purity: alPurity,
                debitWeight: reqAlloyWt,
                creditWeight: new Prisma.Decimal(0),
                fineWeight: dedFine,
                referenceType: 'STOCK_MELTING_ALLOY',
                referenceId: existing.id,
                inventoryLedgerId: alloyLedger.id,
                warehouseId: item.warehouseId || destWh.id,
                notes: `Alloy addition consumed (${al.alloyType}) for ${existing.meltingNumber}`,
              },
            })
          }
        }
      }

      // 3. Credit Recovered Output Molten Ingot into Destination Warehouse & Bin
      const outSku = await this.generateSku(tx, companyId, 'BAR-SKU')
      const batchLot = existing.outputBatchNumber?.trim() || `MELT-LOT-${existing.meltingNumber.replace('MELT-', '')}`
      const outputItem = await tx.inventoryItem.create({
        data: {
          sku: outSku,
          itemCode: `BAR-CODE-${existing.meltingNumber}`,
          name: isCustomerCustody
            ? `Customer Custody Molten ${metalType} Bar (${existing.outputPurity})`
            : `Molten ${metalType} Bar (${existing.outputPurity})`,
          itemType: isCustomerCustody ? 'CUSTOMER_CUSTODY_METAL' : `${metalType}_BULLION`,
          companyId,
          branchId: existing.branchId ?? destWh.branchId ?? null,
          warehouseId: destWh.id,
          locationId: destinationLocation?.id ?? null,
          batchLot,
          purity: existing.outputPurity,
          grossWeight: existing.outputGrossWeight,
          netWeight: existing.outputNetWeight,
          fineWeight: existing.outputFineWeight,
          quantity: new Prisma.Decimal(1),
          unit: 'PIECE',
          status: 'IN_STOCK',
          metadata: {
            meltingId: existing.id,
            meltingNumber: existing.meltingNumber,
            metalType,
            purity: existing.outputPurity,
            targetOutputForm: existing.targetOutputForm,
            outputPurityPercent: Number(existing.outputPurityPercent),
            wastageWeight: Number(existing.wastageWeight || 0),
            meltingLossWeight: Number(existing.meltingLossWeight || 0),
            recoveryPercentage: Number(existing.recoveryPercentage || 0),
            processType: existing.processType,
            ownership: existing.ownershipType,
            referenceType: 'STOCK_MELTING',
            referenceId: existing.id,
            referenceNumber: existing.meltingNumber,
            ...(isCustomerCustody && existing.customerId ? { customerId: existing.customerId } : {}),
          },
        },
      })

      const receiptMovNo = await this.generateMovementNumber(tx, companyId, 'LEDGER-MELT')
      const outputLedger = await tx.inventoryLedger.create({
        data: {
          movementNumber: receiptMovNo,
          companyId,
          branchId: existing.branchId ?? destWh.branchId ?? null,
          destWarehouseId: destWh.id,
          destLocationId: destinationLocation?.id ?? null,
          inventoryItemId: outputItem.id,
          quantity: new Prisma.Decimal(1),
          unit: 'PIECE',
          grossWeight: existing.outputGrossWeight,
          netWeight: existing.outputNetWeight,
          fineWeight: existing.outputFineWeight,
          movementType: 'RECEIPT',
          referenceType: 'STOCK_MELTING',
          referenceId: existing.id,
          batchLot,
          performedByUserId: actor.userId ?? null,
          reason: `Melting Output Receipt (${existing.meltingNumber})`,
          notes: `Form: ${existing.targetOutputFormCustom || existing.targetOutputForm} | Wastage: ${Number(existing.wastageWeight || 0).toFixed(3)}g | Recovery: ${Number(existing.recoveryPercentage || 0).toFixed(2)}% | Dest: ${destWh.name}${destinationLocation ? ` / ${destinationLocation.bin}` : ''}`,
        },
      })

      // 4. Post MetalLedgerReference for Company-Owned metal (supports multi-warehouse split so reconcileMetalStock balances 100%)
      if (!isCustomerCustody) {
        const debitEntries = Array.from(warehouseDebitTotals.values())
        const canUseSingleRow =
          debitEntries.length === 1 &&
          debitEntries[0]?.warehouseId === destWh.id &&
          debitEntries[0]?.metalType === metalType

        if (canUseSingleRow && debitEntries[0]) {
          const metalTxNo = await this.generateMetalLedgerTxNumber(tx, companyId)
          await tx.metalLedgerReference.create({
            data: {
              transactionNumber: metalTxNo,
              companyId,
              branchId: existing.branchId ?? null,
              transactionType: 'MELTING',
              metalType,
              purity: existing.outputPurity,
              debitWeight: debitEntries[0].net,
              creditWeight: existing.outputNetWeight,
              fineWeight: existing.outputFineWeight,
              referenceType: 'STOCK_MELTING',
              referenceId: existing.id,
              inventoryLedgerId: outputLedger.id,
              warehouseId: destWh.id,
              notes: `Melting Recovery ${Number(existing.recoveryPercentage).toFixed(2)}% [INPUT_PURITY:${debitEntries[0].purity}][OUTPUT_PURITY:${existing.outputPurity}]`,
            },
          })
        } else {
          for (const d of debitEntries) {
            const outTxNo = await this.generateMetalLedgerTxNumber(tx, companyId)
            await tx.metalLedgerReference.create({
              data: {
                transactionNumber: outTxNo,
                companyId,
                branchId: existing.branchId ?? null,
                transactionType: 'MELTING',
                metalType: d.metalType,
                purity: d.purity,
                debitWeight: d.net,
                creditWeight: new Prisma.Decimal(0),
                fineWeight: d.fine,
                referenceType: 'STOCK_MELTING',
                referenceId: existing.id,
                inventoryLedgerId: outputLedger.id,
                warehouseId: d.warehouseId,
                notes: `Melting Input Consumed (${existing.meltingNumber}) [INPUT_PURITY:${d.purity}]`,
              },
            })
          }
          const inTxNo = await this.generateMetalLedgerTxNumber(tx, companyId)
          await tx.metalLedgerReference.create({
            data: {
              transactionNumber: inTxNo,
              companyId,
              branchId: existing.branchId ?? null,
              transactionType: 'MELTING',
              metalType,
              purity: existing.outputPurity,
              debitWeight: new Prisma.Decimal(0),
              creditWeight: existing.outputNetWeight,
              fineWeight: existing.outputFineWeight,
              referenceType: 'STOCK_MELTING',
              referenceId: existing.id,
              inventoryLedgerId: outputLedger.id,
              warehouseId: destWh.id,
              notes: `Melting Output Ingot Intake (${existing.meltingNumber}) [OUTPUT_PURITY:${existing.outputPurity}] Recovery ${Number(existing.recoveryPercentage).toFixed(2)}%`,
            },
          })
        }
      }

      const finalMelting = await tx.metalMelting.update({
        where: { id: existing.id },
        data: {
          outputInventoryItemId: outputItem.id,
          outputBatchNumber: batchLot,
          ...(payload?.idempotencyKey ? { idempotencyKey: payload.idempotencyKey } : {}),
          ...(payload?.notes ? { notes: `${existing.notes ? existing.notes + ' | ' : ''}${payload.notes.trim()}` } : {}),
        },
        include: MELTING_FULL_INCLUDE,
      })

      await this.logAudit(tx, {
        meltingId: existing.id,
        companyId,
        branchId: existing.branchId,
        action: 'POSTED',
        fromStatus: 'COMPLETED',
        toStatus: 'POSTED',
        actorId: actor.userId ?? null,
        actorName: actor.actorName ?? null,
        details: {
          outputInventoryItemId: outputItem.id,
          outputItemCode: outputItem.itemCode,
          outputBatchNumber: batchLot,
          destinationWarehouseId: destWh.id,
          destinationLocationId: destinationLocation?.id ?? null,
          inventoryLedgerId: outputLedger.id,
        },
      })

      return { melting: finalMelting, outputItem, ledger: outputLedger, isDuplicate: false }
    })
  }

  async cancelMeltingBatch(
    companyId: string,
    meltingId: string,
    actor: MeltingActor,
    reason: string,
    isApprover: boolean
  ) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.metalMelting.findFirst({
        where: { id: meltingId, companyId },
        include: { inputs: true, alloys: true },
      })
      if (!existing) throw new Error('NOT_FOUND: Melting batch not found.')
      if (existing.status === 'CANCELLED') {
        throw new Error('INVALID_STATE: Batch is already cancelled.')
      }

      const wasPosted = existing.status === 'POSTED' || Boolean(existing.postedAt)
      if (!wasPosted) {
        const updated = await tx.metalMelting.update({
          where: { id: meltingId },
          data: {
            status: 'CANCELLED',
            reversedById: actor.userId ?? null,
            reversedByName: actor.actorName ?? null,
            reversedAt: new Date(),
            reversalReason: reason.trim(),
          },
          include: MELTING_FULL_INCLUDE,
        })

        if (existing.approvalRequestId) {
          await tx.approvalRequest.updateMany({
            where: { id: existing.approvalRequestId, status: 'PENDING' },
            data: {
              status: 'CANCELLED',
              decisionReason: reason.trim(),
              decisionAt: new Date(),
              executionStatus: 'NOT_REQUIRED',
            },
          })
        }

        await this.logAudit(tx, {
          meltingId,
          companyId,
          branchId: existing.branchId,
          action: 'CANCELLED',
          fromStatus: existing.status,
          toStatus: 'CANCELLED',
          actorId: actor.userId ?? null,
          actorName: actor.actorName ?? null,
          reason: reason.trim(),
        })
        return updated
      }

      // Controlled Reversal of a POSTED batch requires approver permission
      if (!isApprover) {
        throw new Error('FORBIDDEN: Only authorized approvers can cancel and reverse a POSTED melting batch.')
      }

      const revClaim = await tx.metalMelting.updateMany({
        where: { id: meltingId, companyId, status: 'POSTED', reversedAt: null },
        data: {
          status: 'CANCELLED',
          reversedById: actor.userId ?? null,
          reversedByName: actor.actorName ?? null,
          reversedAt: new Date(),
          reversalReason: reason.trim(),
        },
      })
      if (revClaim.count !== 1) {
        throw new Error('CONFLICT: Batch was already reversed or status changed concurrently.')
      }

      // 1. Verify and reverse output molten ingot
      const outputItem = existing.outputInventoryItemId
        ? await tx.inventoryItem.findUnique({ where: { id: existing.outputInventoryItemId } })
        : await tx.inventoryItem.findFirst({ where: { companyId, itemCode: `BAR-CODE-${existing.meltingNumber}` } })

      if (!outputItem || outputItem.status !== 'IN_STOCK' || new Prisma.Decimal(outputItem.netWeight).lt(existing.outputNetWeight)) {
        throw new Error(
          `REVERSAL_BLOCKED: Recovered output ingot (${outputItem?.itemCode || 'missing'}) is no longer untouched IN_STOCK (status: ${outputItem?.status || 'UNKNOWN'}). Cannot reverse after downstream consumption/transfer.`
        )
      }

      await tx.inventoryItem.update({
        where: { id: outputItem.id },
        data: { status: 'CANCELLED', quantity: 0, grossWeight: 0, netWeight: 0, fineWeight: 0 },
      })

      const revOutLedgNo = await this.generateMovementNumber(tx, companyId, 'LEDGER-MELT-REV')
      await tx.inventoryLedger.create({
        data: {
          movementNumber: revOutLedgNo,
          companyId,
          branchId: existing.branchId ?? null,
          sourceWarehouseId: outputItem.warehouseId ?? existing.warehouseId,
          sourceLocationId: outputItem.locationId ?? null,
          inventoryItemId: outputItem.id,
          quantity: new Prisma.Decimal(1),
          unit: outputItem.unit,
          grossWeight: existing.outputGrossWeight,
          netWeight: existing.outputNetWeight,
          fineWeight: existing.outputFineWeight,
          movementType: 'ADJUSTMENT_OUT',
          referenceType: 'STOCK_MELTING_REVERSAL',
          referenceId: existing.id,
          performedByUserId: actor.userId ?? null,
          reason: `Reversal of Melting Output (${existing.meltingNumber}): ${reason.trim()}`,
        },
      })

      // 2. Restore input inventory items via InventoryLedger ISSUE records linked to STOCK_MELTING
      const inputIssueMovements = await tx.inventoryLedger.findMany({
        where: { companyId, referenceType: 'STOCK_MELTING', referenceId: existing.id, movementType: 'ISSUE' },
      })

      for (const mov of inputIssueMovements) {
        if (!mov.inventoryItemId) continue
        const item = await tx.inventoryItem.findUnique({ where: { id: mov.inventoryItemId } })
        if (!item) continue

        await tx.inventoryItem.update({
          where: { id: item.id },
          data: {
            status: 'IN_STOCK',
            quantity: { increment: mov.quantity },
            grossWeight: { increment: mov.grossWeight },
            netWeight: { increment: mov.netWeight },
            fineWeight: { increment: mov.fineWeight },
          },
        })

        if (item.productId && item.warehouseId) {
          await tx.stockBalance.updateMany({
            where: { warehouseId: item.warehouseId, locationId: item.locationId, productId: item.productId },
            data: {
              ...(Number(mov.quantity) > 0 ? { quantityOnHand: { increment: mov.quantity }, quantityAvailable: { increment: mov.quantity } } : {}),
              totalGrossWeight: { increment: mov.grossWeight },
              totalNetWeight: { increment: mov.netWeight },
              totalFineWeight: { increment: mov.fineWeight },
              lastMovementAt: new Date(),
            },
          })
        }

        const restMovNo = await this.generateMovementNumber(tx, companyId, 'LEDGER-MELT-REV')
        await tx.inventoryLedger.create({
          data: {
            movementNumber: restMovNo,
            companyId,
            branchId: existing.branchId ?? null,
            destWarehouseId: mov.sourceWarehouseId ?? item.warehouseId,
            destLocationId: mov.sourceLocationId ?? item.locationId,
            inventoryItemId: item.id,
            productId: item.productId ?? null,
            quantity: mov.quantity,
            unit: mov.unit,
            grossWeight: mov.grossWeight,
            netWeight: mov.netWeight,
            fineWeight: mov.fineWeight,
            movementType: 'ADJUSTMENT_IN',
            referenceType: 'STOCK_MELTING_REVERSAL',
            referenceId: existing.id,
            performedByUserId: actor.userId ?? null,
            reason: `Input Stock Restored from Cancelled Melting (${existing.meltingNumber})`,
          },
        })
      }

      // 3. Restore consumed inventory alloy additions
      const alloyIssueMovements = await tx.inventoryLedger.findMany({
        where: { companyId, referenceType: 'STOCK_MELTING_ALLOY', referenceId: existing.id, movementType: 'ISSUE' },
      })
      for (const mov of alloyIssueMovements) {
        if (!mov.inventoryItemId) continue
        const item = await tx.inventoryItem.findUnique({ where: { id: mov.inventoryItemId } })
        if (!item) continue
        await tx.inventoryItem.update({
          where: { id: item.id },
          data: {
            status: 'IN_STOCK',
            quantity: { increment: mov.quantity },
            grossWeight: { increment: mov.grossWeight },
            netWeight: { increment: mov.netWeight },
            fineWeight: { increment: mov.fineWeight },
          },
        })
        const restAlyNo = await this.generateMovementNumber(tx, companyId, 'LEDGER-ALY-REV')
        await tx.inventoryLedger.create({
          data: {
            movementNumber: restAlyNo,
            companyId,
            branchId: existing.branchId ?? null,
            destWarehouseId: mov.sourceWarehouseId ?? item.warehouseId,
            destLocationId: mov.sourceLocationId ?? item.locationId,
            inventoryItemId: item.id,
            productId: item.productId ?? null,
            quantity: mov.quantity,
            unit: mov.unit,
            grossWeight: mov.grossWeight,
            netWeight: mov.netWeight,
            fineWeight: mov.fineWeight,
            movementType: 'ADJUSTMENT_IN',
            referenceType: 'STOCK_MELTING_REVERSAL',
            referenceId: existing.id,
            performedByUserId: actor.userId ?? null,
            reason: `Alloy Stock Restored from Cancelled Melting (${existing.meltingNumber})`,
          },
        })
      }

      // 4. Mirror-reverse all MetalLedgerReference entries posted for this melting batch
      const originalMetalLedgers = await tx.metalLedgerReference.findMany({
        where: {
          companyId,
          referenceType: { in: ['STOCK_MELTING', 'STOCK_MELTING_ALLOY', 'STOCK_MELTING_RECLASSIFY'] },
          referenceId: existing.id,
        },
      })

      for (const ml of originalMetalLedgers) {
        const revTxNo = await this.generateMetalLedgerTxNumber(tx, companyId)
        await tx.metalLedgerReference.create({
          data: {
            transactionNumber: revTxNo,
            companyId,
            branchId: existing.branchId ?? ml.branchId,
            transactionType: 'ADJUSTMENT',
            metalType: ml.metalType,
            purity: ml.purity,
            // Exact mirror reversal of previous debit/credit
            debitWeight: ml.creditWeight,
            creditWeight: ml.debitWeight,
            fineWeight: ml.fineWeight,
            referenceType: 'STOCK_MELTING_REVERSAL',
            referenceId: existing.id,
            warehouseId: ml.warehouseId,
            notes: `Controlled Reversal of ${existing.meltingNumber} (Original ${ml.transactionNumber}): ${reason.trim()}`,
          },
        })
      }

      await this.logAudit(tx, {
        meltingId,
        companyId,
        branchId: existing.branchId,
        action: 'REVERSED_AND_CANCELLED',
        fromStatus: 'POSTED',
        toStatus: 'CANCELLED',
        actorId: actor.userId ?? null,
        actorName: actor.actorName ?? null,
        reason: reason.trim(),
        details: {
          reversedOutputItemId: outputItem.id,
          restoredInputMovements: inputIssueMovements.length,
          restoredAlloyMovements: alloyIssueMovements.length,
          reversedMetalLedgerEntries: originalMetalLedgers.length,
        },
      })

      return tx.metalMelting.findUniqueOrThrow({ where: { id: meltingId }, include: MELTING_FULL_INCLUDE })
    })
  }

  async addAttachments(
    companyId: string,
    meltingId: string,
    actor: MeltingActor,
    attachments: CreateMeltingAttachmentDto[]
  ) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.metalMelting.findFirst({ where: { id: meltingId, companyId } })
      if (!existing) throw new Error('NOT_FOUND: Melting batch not found.')
      if (['CANCELLED'].includes(existing.status)) {
        throw new Error('INVALID_STATE: Cannot attach documents to a cancelled batch.')
      }

      const created = await Promise.all(
        attachments.map((att) =>
          tx.metalMeltingAttachment.create({
            data: {
              meltingId,
              companyId,
              category: att.category,
              fileName: att.fileName,
              originalName: att.originalName,
              mimeType: att.mimeType,
              fileSize: att.fileSize ?? 0,
              fileUrl: att.fileUrl,
              notes: att.notes ?? null,
              uploadedById: actor.userId ?? null,
            },
          })
        )
      )

      await this.logAudit(tx, {
        meltingId,
        companyId,
        branchId: existing.branchId,
        action: 'ATTACHMENT_ADDED',
        fromStatus: existing.status,
        toStatus: existing.status,
        actorId: actor.userId ?? null,
        actorName: actor.actorName ?? null,
        details: { count: created.length, files: created.map((c) => `${c.category}:${c.originalName}`) },
      })

      return created
    })
  }

  async findMeltingsDetailed(scope: Prisma.MetalMeltingWhereInput) {
    return prisma.metalMelting.findMany({
      where: scope,
      include: MELTING_FULL_INCLUDE,
      orderBy: { createdAt: 'desc' },
    })
  }

  async findMeltingById(id: string, scope: Prisma.MetalMeltingWhereInput) {
    const batch = await prisma.metalMelting.findFirst({
      where: {
        AND: [
          { OR: [{ id }, { meltingNumber: id }] },
          scope,
        ],
      },
      include: MELTING_FULL_INCLUDE,
    })
    if (!batch) return null

    const [inventoryLedgers, metalLedgers, outputItem] = await Promise.all([
      prisma.inventoryLedger.findMany({
        where: {
          companyId: batch.companyId,
          referenceType: { in: ['STOCK_MELTING', 'STOCK_MELTING_ALLOY', 'STOCK_MELTING_REVERSAL'] },
          referenceId: batch.id,
        },
        include: {
          inventoryItem: { select: { id: true, itemCode: true, sku: true, name: true, status: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.metalLedgerReference.findMany({
        where: {
          companyId: batch.companyId,
          referenceType: { in: ['STOCK_MELTING', 'STOCK_MELTING_ALLOY', 'STOCK_MELTING_RECLASSIFY', 'STOCK_MELTING_REVERSAL'] },
          referenceId: batch.id,
        },
        include: {
          warehouse: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      batch.outputInventoryItemId
        ? prisma.inventoryItem.findUnique({
            where: { id: batch.outputInventoryItemId },
            include: {
              warehouse: { select: { id: true, name: true } },
              location: { select: { id: true, zone: true, rack: true, bin: true, barcode: true } },
            },
          })
        : prisma.inventoryItem.findFirst({
            where: { companyId: batch.companyId, itemCode: `BAR-CODE-${batch.meltingNumber}` },
            include: {
              warehouse: { select: { id: true, name: true } },
              location: { select: { id: true, zone: true, rack: true, bin: true, barcode: true } },
            },
          }),
    ])

    return {
      ...batch,
      stockMovements: {
        inventoryLedgers,
        metalLedgers,
        outputItem,
      },
    }
  }

  async findAttachmentById(attachmentIdOrFileName: string, companyId: string) {
    return prisma.metalMeltingAttachment.findFirst({
      where: {
        companyId,
        OR: [{ id: attachmentIdOrFileName }, { fileName: attachmentIdOrFileName }],
      },
      include: {
        melting: { select: { id: true, branchId: true, companyId: true } },
      },
    })
  }
}

export const meltingRepository = new MeltingRepository()
