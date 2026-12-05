import { randomUUID } from 'node:crypto'
import { prisma } from '../lib/prisma'
import { Prisma } from '@prisma/client'
import { generateSequenceCode } from '../common/utils/sequence'
import {
  getMetalFinenessFactor,
  inferMetalFromItem,
} from './refining.workflow'
import type {
  CreateMetalRateDto,
  CreateBatchMetalRatesDto,
  UpdateMetalRateDto,
  CreateMetalReceiptDto,
  CreateMetalIssueDto,
  CreateMetalMeltingDto,
  CreateMetalRefiningDto,
  CreateMetalReturnDto,
  CreateMetalTransferDto,
  CreateMetalAdjustmentDto,
  MetalStockCommoditySummary,
  MetalStockPuritySummary,
  MetalStockSummary,
  EligibleMeltingScrapItem,
  EligibleRefiningBarItem,
  OldGoldTraceabilityNode,
  OldGoldTraceabilityGraph,
} from './metals.types'

function stripInternalLedgerTags(raw?: string | null): string | null {
  if (!raw) return null
  const cleaned = raw
    .replace(/\[(?:IDEM|INPUT_PURITY|OUTPUT_PURITY|RET_NO|TRANSFER_NO|RETURNER|ISSUE):[^\]]*\]/g, '')
    .replace(/\s*\|\s*(?=\||$)/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
  return cleaned.length > 0 ? cleaned : null
}

function collectRefIds(
  entries: Array<{ referenceType?: string | null; referenceId?: string | null }>,
  types: string[]
): string[] {
  const ids = new Set<string>()
  for (const e of entries) {
    if (e.referenceType && types.includes(e.referenceType) && e.referenceId) {
      ids.add(e.referenceId)
    }
  }
  return Array.from(ids)
}

export class MetalsRepository {
  // ─── Fineness & Fine Weight Calculator (Decimal Precision) ─────────────────
  getFinenessFactor(purity: string, metalType: string = 'GOLD'): Prisma.Decimal {
    return getMetalFinenessFactor(purity, metalType)
  }

  calculateFineWeight(netWeight: number, purity: string, metalType: string = 'GOLD'): Prisma.Decimal {
    const factor = this.getFinenessFactor(purity, metalType)
    const net = new Prisma.Decimal(netWeight)
    return net.mul(factor).toDecimalPlaces(4)
  }

  // ─── Sequence Generators (Guaranteed Globally Unique via checkExists) ──────
  async generateReceiptNumber(tx: Prisma.TransactionClient, companyId: string) {
    return generateSequenceCode(
      tx,
      companyId,
      'MRCP',
      6,
      async (code) => !!(await tx.metalReceipt.findUnique({ where: { receiptNumber: code }, select: { id: true } }))
    )
  }

  async generateIssueNumber(tx: Prisma.TransactionClient, companyId: string) {
    return generateSequenceCode(
      tx,
      companyId,
      'MISS',
      6,
      async (code) => !!(await tx.metalIssue.findUnique({ where: { issueNumber: code }, select: { id: true } }))
    )
  }

  async generateMeltingNumber(tx: Prisma.TransactionClient, companyId: string) {
    return generateSequenceCode(
      tx,
      companyId,
      'MELT',
      6,
      async (code) => !!(await tx.metalMelting.findUnique({ where: { meltingNumber: code }, select: { id: true } }))
    )
  }

  async generateRefiningNumber(tx: Prisma.TransactionClient, companyId: string) {
    return generateSequenceCode(
      tx,
      companyId,
      'REFINE',
      6,
      async (code) => !!(await tx.metalRefining.findUnique({ where: { refiningNumber: code }, select: { id: true } }))
    )
  }

  async generateSku(tx: Prisma.TransactionClient, companyId: string, prefix = 'M-SKU') {
    return generateSequenceCode(
      tx,
      companyId,
      prefix,
      6,
      async (code) => !!(await tx.inventoryItem.findUnique({ where: { sku: code }, select: { id: true } }))
    )
  }

  async generateMovementNumber(tx: Prisma.TransactionClient, companyId: string, prefix = 'LEDGER') {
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

  // ─── Metal Rates ─────────────────────────────────────────────────────────
  async createMetalRate(dto: CreateMetalRateDto, createdById?: string) {
    const resolvedCompanyId: string =
      dto.companyId || (await prisma.company.findFirst({ select: { id: true } }))?.id || ''
    if (!resolvedCompanyId) {
      throw new Error('Company is required to register metal rates.')
    }

    const isImmediateActive = dto.autoApprove || dto.status === 'ACTIVE'
    const effectiveDate = dto.effectiveDate ? new Date(dto.effectiveDate) : new Date()

    if (isImmediateActive) {
      return prisma.$transaction(async (tx) => {
        // Expire previous active rates for this company, branch scope, metalType & purity
        await tx.metalRate.updateMany({
          where: {
            companyId: resolvedCompanyId,
            branchId: dto.branchId ?? null,
            metalType: dto.metalType,
            purity: dto.purity,
            status: 'ACTIVE',
          },
          data: { status: 'EXPIRED' },
        })

        return tx.metalRate.create({
          data: {
            companyId: resolvedCompanyId,
            branchId: dto.branchId ?? null,
            metalType: dto.metalType,
            purity: dto.purity,
            ratePerGram: new Prisma.Decimal(dto.ratePerGram),
            effectiveDate,
            source: dto.source || 'MANUAL',
            status: 'ACTIVE',
            createdById: createdById ?? null,
            approvedById: createdById ?? null,
          },
        })
      })
    }

    return prisma.metalRate.create({
      data: {
        companyId: resolvedCompanyId,
        branchId: dto.branchId ?? null,
        metalType: dto.metalType,
        purity: dto.purity,
        ratePerGram: new Prisma.Decimal(dto.ratePerGram),
        effectiveDate,
        source: dto.source || 'MANUAL',
        status: 'DRAFT',
        createdById: createdById ?? null,
      },
    })
  }

  async createBatchMetalRates(dto: CreateBatchMetalRatesDto, userId?: string) {
    const resolvedCompanyId: string =
      dto.companyId || (await prisma.company.findFirst({ select: { id: true } }))?.id || ''
    if (!resolvedCompanyId) {
      throw new Error('Company is required to register metal rates.')
    }

    const isImmediateActive = dto.status ? dto.status === 'ACTIVE' : dto.autoApprove !== false
    const effectiveDate = dto.effectiveDate ? new Date(dto.effectiveDate) : new Date()

    return prisma.$transaction(async (tx) => {
      const createdList = []
      for (const item of dto.rates) {
        if (isImmediateActive) {
          await tx.metalRate.updateMany({
            where: {
              companyId: resolvedCompanyId,
              branchId: dto.branchId ?? null,
              metalType: item.metalType,
              purity: item.purity,
              status: 'ACTIVE',
            },
            data: { status: 'EXPIRED' },
          })
        }

        const created = await tx.metalRate.create({
          data: {
            companyId: resolvedCompanyId,
            branchId: dto.branchId ?? null,
            metalType: item.metalType,
            purity: item.purity,
            ratePerGram: new Prisma.Decimal(item.ratePerGram),
            effectiveDate,
            source: dto.source || 'MANUAL',
            status: isImmediateActive ? 'ACTIVE' : 'DRAFT',
            createdById: userId ?? null,
            approvedById: isImmediateActive ? (userId ?? null) : null,
          },
        })
        createdList.push(created)
      }
      return createdList
    })
  }

  async approveMetalRate(rateId: string, companyId: string, approvedById?: string) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.metalRate.findFirst({
        where: { id: rateId, companyId },
      })

      if (!existing) {
        throw new Error('RATE_NOT_FOUND: Metal rate record not found.')
      }

      // Expire previous ACTIVE rates for the same metalType & purity in this specific branch/company scope
      await tx.metalRate.updateMany({
        where: {
          companyId,
          branchId: existing.branchId ?? null,
          metalType: existing.metalType,
          purity: existing.purity,
          status: 'ACTIVE',
        },
        data: { status: 'EXPIRED' },
      })

      // Mark target rate as APPROVED then ACTIVE
      return tx.metalRate.update({
        where: { id: rateId },
        data: {
          status: 'ACTIVE',
          approvedById: approvedById ?? null,
        },
      })
    })
  }

  async updateDraftMetalRate(dto: UpdateMetalRateDto, userId?: string) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.metalRate.findFirst({
        where: { id: dto.rateId, companyId: dto.companyId },
      })

      if (!existing) {
        throw new Error('RATE_NOT_FOUND: Metal rate record not found.')
      }

      if (existing.status !== 'DRAFT') {
        throw new Error('CANNOT_EDIT_APPROVED_RATE: Only DRAFT rates can be edited before approval.')
      }

      const isImmediateActive = dto.status === 'ACTIVE' || dto.autoApprove === true
      const targetMetalType = dto.metalType || existing.metalType
      const targetPurity = dto.purity || existing.purity
      const targetBranchId = dto.branchId !== undefined ? dto.branchId : existing.branchId

      if (isImmediateActive) {
        await tx.metalRate.updateMany({
          where: {
            companyId: dto.companyId,
            branchId: targetBranchId ?? null,
            metalType: targetMetalType,
            purity: targetPurity,
            status: 'ACTIVE',
          },
          data: { status: 'EXPIRED' },
        })
      }

      return tx.metalRate.update({
        where: { id: dto.rateId },
        data: {
          ...(dto.ratePerGram ? { ratePerGram: new Prisma.Decimal(dto.ratePerGram) } : {}),
          ...(dto.metalType ? { metalType: dto.metalType } : {}),
          ...(dto.purity ? { purity: dto.purity } : {}),
          ...(dto.effectiveDate ? { effectiveDate: new Date(dto.effectiveDate) } : {}),
          ...(dto.source !== undefined ? { source: dto.source } : {}),
          ...(dto.branchId !== undefined ? { branchId: dto.branchId } : {}),
          status: isImmediateActive ? 'ACTIVE' : 'DRAFT',
          ...(isImmediateActive && userId ? { approvedById: userId } : {}),
        },
      })
    })
  }

  async findMetalRates(scope: Prisma.MetalRateWhereInput) {
    return prisma.metalRate.findMany({
      where: scope,
      orderBy: { effectiveDate: 'desc' },
    })
  }

  async getLatestApprovedRate(companyId: string, metalType: string, purity: string) {
    return prisma.metalRate.findFirst({
      where: {
        companyId,
        metalType,
        purity,
        status: 'ACTIVE',
      },
      orderBy: { effectiveDate: 'desc' },
    })
  }

  // ─── Metal Receipt (Purchase / Physical Inward) ──────────────────────────
  async createMetalReceipt(dto: CreateMetalReceiptDto, receivedById?: string) {
    const MAX_WEIGHT = new Prisma.Decimal('99999999.9999')
    const calculatedFine = dto.fineWeight !== undefined
      ? Prisma.Decimal.min(new Prisma.Decimal(dto.fineWeight), MAX_WEIGHT)
      : Prisma.Decimal.min(this.calculateFineWeight(dto.netWeight, dto.purity, dto.metalType), MAX_WEIGHT)

    const gross = Prisma.Decimal.min(new Prisma.Decimal(dto.grossWeight), MAX_WEIGHT)
    const net = Prisma.Decimal.min(new Prisma.Decimal(dto.netWeight), MAX_WEIGHT)
    const rate = Prisma.Decimal.min(new Prisma.Decimal(dto.ratePerGram || 0), MAX_WEIGHT)
    const valuation = net.mul(rate)

    return prisma.$transaction(async (tx) => {
      // 0. Idempotency Check
      if (dto.idempotencyKey) {
        const existingReceipt = await tx.metalReceipt.findFirst({
          where: {
            companyId: dto.companyId,
            notes: { contains: `[IDEM:${dto.idempotencyKey}]` },
          },
        })
        if (existingReceipt) {
          const metalLedger = await tx.metalLedgerReference.findFirst({
            where: {
              referenceType: 'METAL_RECEIPT',
              referenceId: existingReceipt.id,
            },
          })
          const inventoryItem = await tx.inventoryItem.findFirst({
            where: {
              companyId: dto.companyId,
              itemCode: `M-CODE-${existingReceipt.receiptNumber}`,
            },
          })
          const ledger = await tx.inventoryLedger.findFirst({
            where: {
              referenceType: 'METAL_RECEIPT',
              referenceId: existingReceipt.id,
            },
          })
          return { receipt: existingReceipt, inventoryItem, ledger, metalLedger, isDuplicate: true }
        }
      }

      let receiptNumber = (dto as any).receiptNumber?.trim()
      if (!receiptNumber) {
        receiptNumber = await this.generateReceiptNumber(tx, dto.companyId)
      }

      // 1. Create MetalReceipt Record
      const taggedNotes = dto.idempotencyKey
        ? `${dto.notes ? dto.notes + ' ' : ''}[IDEM:${dto.idempotencyKey}]`
        : dto.notes ?? null

      const receipt = await tx.metalReceipt.create({
        data: {
          receiptNumber,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          supplierId: dto.supplierId ?? null,
          purchaseOrderId: dto.purchaseOrderId ?? null,
          metalType: dto.metalType,
          purity: dto.purity,
          grossWeight: gross,
          netWeight: net,
          fineWeight: calculatedFine,
          warehouseId: dto.warehouseId,
          locationId: dto.locationId ?? null,
          batchLot: dto.batchLot ?? null,
          ratePerGram: rate,
          metalValue: valuation,
          receivedById: receivedById ?? null,
          notes: taggedNotes,
        },
      })

      // 2. Create physical InventoryItem tagged record
      const sku = await this.generateSku(tx, dto.companyId, 'M-SKU')
      const inventoryItem = await tx.inventoryItem.create({
        data: {
          sku,
          itemCode: `M-CODE-${receiptNumber}`,
          name: `${dto.metalType} Bullion Bar (${dto.purity})`,
          itemType: `${dto.metalType}_BULLION`,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          warehouseId: dto.warehouseId,
          locationId: dto.locationId ?? null,
          batchLot: dto.batchLot ?? null,
          purity: dto.purity,
          grossWeight: gross,
          netWeight: net,
          fineWeight: calculatedFine,
          quantity: new Prisma.Decimal(1),
          unit: 'PIECE',
          costPrice: rate,
          status: 'IN_STOCK',
          metadata: {
            metalType: dto.metalType,
            purity: dto.purity,
            referenceType: 'METAL_RECEIPT',
            referenceId: receipt.id,
            referenceNumber: receiptNumber,
            supplierId: dto.supplierId ?? null,
            purchaseOrderId: dto.purchaseOrderId ?? null,
          },
        },
      })

      // 3. Create Immutable InventoryLedger Movement (RECEIPT)
      const movementNumber = await this.generateMovementNumber(tx, dto.companyId, 'LEDGER-MRCP')
      const ledger = await tx.inventoryLedger.create({
        data: {
          movementNumber,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          destWarehouseId: dto.warehouseId,
          destLocationId: dto.locationId ?? null,
          inventoryItemId: inventoryItem.id,
          quantity: new Prisma.Decimal(1),
          unit: 'PIECE',
          grossWeight: gross,
          netWeight: net,
          fineWeight: calculatedFine,
          movementType: 'RECEIPT',
          referenceType: 'METAL_RECEIPT',
          referenceId: receipt.id,
          batchLot: dto.batchLot ?? null,
          performedByUserId: receivedById ?? null,
          reason: `Metal Receipt Inward (${receiptNumber})`,
          notes: dto.notes ?? `${dto.metalType} ${dto.purity} bullion receipt`,
        },
      })

      // 4. Update StockBalance if product master attached
      if (inventoryItem.productId) {
        const existingBalance = await tx.stockBalance.findFirst({
          where: {
            companyId: dto.companyId,
            branchId: dto.branchId ?? null,
            warehouseId: dto.warehouseId,
            productId: inventoryItem.productId,
          },
        })

        if (existingBalance) {
          await tx.stockBalance.update({
            where: { id: existingBalance.id },
            data: {
              quantityOnHand: { increment: 1 },
              quantityAvailable: { increment: 1 },
              totalGrossWeight: { increment: gross },
              totalNetWeight: { increment: net },
              totalFineWeight: { increment: calculatedFine },
              lastMovementAt: new Date(),
            },
          })
        } else {
          await tx.stockBalance.create({
            data: {
              companyId: dto.companyId,
              branchId: dto.branchId ?? null,
              warehouseId: dto.warehouseId,
              locationId: dto.locationId ?? null,
              productId: inventoryItem.productId,
              quantityOnHand: new Prisma.Decimal(1),
              quantityAvailable: new Prisma.Decimal(1),
              totalGrossWeight: gross,
              totalNetWeight: net,
              totalFineWeight: calculatedFine,
              lastMovementAt: new Date(),
            },
          })
        }
      }

      // 5. Create MetalLedgerReference (with deduplication guard)
      const existingLedger = await tx.metalLedgerReference.findFirst({
        where: {
          referenceType: 'METAL_RECEIPT',
          referenceId: receipt.id,
        },
      })
      const metalLedger = existingLedger ?? await (async () => {
        const metalTxNo = await this.generateMetalLedgerTxNumber(tx, dto.companyId)
        return tx.metalLedgerReference.create({
          data: {
            transactionNumber: metalTxNo,
            companyId: dto.companyId,
            branchId: dto.branchId ?? null,
            transactionType: 'METAL_RECEIPT',
            metalType: dto.metalType,
            purity: dto.purity,
            debitWeight: new Prisma.Decimal(0),
            creditWeight: net,
            fineWeight: calculatedFine,
            referenceType: 'METAL_RECEIPT',
            referenceId: receipt.id,
            inventoryLedgerId: ledger.id,
            warehouseId: dto.warehouseId,
            notes: dto.notes ?? null,
          },
        })
      })()

      return { receipt, inventoryItem, ledger, metalLedger }
    })
  }

  // ─── Metal Issue (Controlled Outward Issue) ──────────────────────────────
  async createMetalIssue(dto: CreateMetalIssueDto, issuedById?: string) {
    const MAX_WEIGHT = new Prisma.Decimal('99999999.9999')
    const calculatedFine = dto.fineWeight !== undefined
      ? Prisma.Decimal.min(new Prisma.Decimal(dto.fineWeight), MAX_WEIGHT)
      : Prisma.Decimal.min(this.calculateFineWeight(dto.netWeight, dto.purity, dto.metalType), MAX_WEIGHT)

    const gross = Prisma.Decimal.min(new Prisma.Decimal(dto.grossWeight), MAX_WEIGHT)
    const net = Prisma.Decimal.min(new Prisma.Decimal(dto.netWeight), MAX_WEIGHT)

    return prisma.$transaction(async (tx) => {
      // 0. Idempotency Check
      if (dto.idempotencyKey) {
        const existingIssue = await tx.metalIssue.findFirst({
          where: {
            companyId: dto.companyId,
            notes: { contains: `[IDEM:${dto.idempotencyKey}]` },
          },
        })
        if (existingIssue) {
          const metalLedger = await tx.metalLedgerReference.findFirst({
            where: {
              referenceType: 'METAL_ISSUE',
              referenceId: existingIssue.id,
            },
          })
          const ledger = await tx.inventoryLedger.findFirst({
            where: {
              referenceType: 'METAL_ISSUE',
              referenceId: existingIssue.id,
            },
          })
          return { issueRecord: existingIssue, ledger, metalLedger, isDuplicate: true }
        }
      }

      // 1. Lock & verify available item stock in source warehouse
      await tx.$queryRaw`
        SELECT id FROM "InventoryItem"
        WHERE "companyId" = ${dto.companyId} AND "warehouseId" = ${dto.sourceWarehouseId} AND purity = ${dto.purity} AND status = 'IN_STOCK'
        FOR UPDATE
      `
      const availableItems = await tx.inventoryItem.findMany({
        where: {
          companyId: dto.companyId,
          warehouseId: dto.sourceWarehouseId,
          purity: dto.purity,
          status: 'IN_STOCK',
        },
        orderBy: { createdAt: 'asc' }, // FIFO
      })

      const totalAvailableNet = availableItems.reduce(
        (sum, it) => sum.add(it.netWeight || 0),
        new Prisma.Decimal(0)
      )

      if (totalAvailableNet.lt(net)) {
        throw new Error(
          `INSUFFICIENT_STOCK: Available stock in source warehouse is ${totalAvailableNet.toFixed(4)}g, but requested issue is ${net.toFixed(4)}g for ${dto.metalType} ${dto.purity}.`
        )
      }

      const issueNumber = await this.generateIssueNumber(tx, dto.companyId)

      // 2. Create MetalIssue Record
      const issueRecord = await tx.metalIssue.create({
        data: {
          issueNumber,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          metalType: dto.metalType,
          purity: dto.purity,
          grossWeight: gross,
          netWeight: net,
          fineWeight: calculatedFine,
          sourceWarehouseId: dto.sourceWarehouseId,
          sourceLocationId: dto.sourceLocationId ?? null,
          destination: dto.destination.trim(),
          recipientName: dto.recipientName ?? null,
          employeeId: dto.employeeId ?? null,
          purpose: dto.purpose ?? null,
          status: 'POSTED',
          issuedById: issuedById ?? null,
          notes: dto.idempotencyKey
            ? `${dto.notes ? dto.notes + ' ' : ''}[IDEM:${dto.idempotencyKey}]`
            : dto.notes ?? null,
        },
      })

      // 3. Deduct FIFO across available items
      let remainingToDeduct = net
      let primaryInventoryItemId = availableItems[0]?.id || null
      const consumedDetails: Array<{
        itemId: string
        productId: string | null
        locationId: string | null
        fullConsume: boolean
        dedGross: Prisma.Decimal
        dedNet: Prisma.Decimal
        dedFine: Prisma.Decimal
        batchLot: string | null
      }> = []

      for (const it of availableItems) {
        if (remainingToDeduct.lte(0)) break

        const itemNet = new Prisma.Decimal(it.netWeight || 0)
        const itemGross = new Prisma.Decimal(it.grossWeight || 0)
        const itemFine = new Prisma.Decimal(it.fineWeight || 0)
        const existingMeta = ((it.metadata as Record<string, unknown> | null) ?? {})

        if (itemNet.lte(remainingToDeduct)) {
          // Fully consumed
          await tx.inventoryItem.update({
            where: { id: it.id },
            data: {
              status: 'IN_PRODUCTION',
              grossWeight: new Prisma.Decimal(0),
              netWeight: new Prisma.Decimal(0),
              fineWeight: new Prisma.Decimal(0),
              metadata: {
                ...existingMeta,
                metalType: dto.metalType,
                lastIssueId: issueRecord.id,
                lastIssueNumber: issueNumber,
                preIssueGrossWeight: itemGross.toNumber(),
                preIssueNetWeight: itemNet.toNumber(),
                preIssueFineWeight: itemFine.toNumber(),
              },
            },
          })
          consumedDetails.push({
            itemId: it.id,
            productId: it.productId,
            locationId: it.locationId,
            fullConsume: true,
            dedGross: itemGross,
            dedNet: itemNet,
            dedFine: itemFine,
            batchLot: it.batchLot,
          })
          remainingToDeduct = remainingToDeduct.sub(itemNet)
        } else {
          // Partial deduction: remaining net stays in stock
          const newNet = itemNet.sub(remainingToDeduct)
          const ratio = remainingToDeduct.div(itemNet)
          const deductedGross = itemGross.mul(ratio).toDecimalPlaces(4)
          const deductedFine = itemFine.mul(ratio).toDecimalPlaces(4)

          await tx.inventoryItem.update({
            where: { id: it.id },
            data: {
              netWeight: newNet,
              grossWeight: Prisma.Decimal.max(new Prisma.Decimal(0), itemGross.sub(deductedGross)),
              fineWeight: Prisma.Decimal.max(new Prisma.Decimal(0), itemFine.sub(deductedFine)),
              metadata: {
                ...existingMeta,
                metalType: dto.metalType,
                lastIssueId: issueRecord.id,
                lastIssueNumber: issueNumber,
              },
            },
          })
          consumedDetails.push({
            itemId: it.id,
            productId: it.productId,
            locationId: it.locationId,
            fullConsume: false,
            dedGross: deductedGross,
            dedNet: remainingToDeduct,
            dedFine: deductedFine,
            batchLot: it.batchLot,
          })
          remainingToDeduct = new Prisma.Decimal(0)
        }
      }

      // 4. Create InventoryLedger ISSUE movements per consumed inventory item so lot reconciliation stays exact
      let primaryLedger: any = null
      for (const detail of consumedDetails) {
        const movementNumber = await this.generateMovementNumber(tx, dto.companyId, 'LEDGER-MISS')
        const lotLedger = await tx.inventoryLedger.create({
          data: {
            movementNumber,
            companyId: dto.companyId,
            branchId: dto.branchId ?? null,
            sourceWarehouseId: dto.sourceWarehouseId,
            sourceLocationId: detail.locationId ?? dto.sourceLocationId ?? null,
            inventoryItemId: detail.itemId,
            productId: detail.productId,
            quantity: new Prisma.Decimal(detail.fullConsume ? 1 : 0),
            unit: 'PIECE',
            grossWeight: detail.dedGross,
            netWeight: detail.dedNet,
            fineWeight: detail.dedFine,
            movementType: 'ISSUE',
            referenceType: 'METAL_ISSUE',
            referenceId: issueRecord.id,
            batchLot: detail.batchLot,
            performedByUserId: issuedById ?? null,
            reason: `Metal Issue to ${dto.destination.trim()}`,
            notes: dto.notes ?? `${issueNumber} · ${dto.metalType} ${dto.purity} issued${dto.recipientName ? ` to ${dto.recipientName}` : ''}`,
          },
        })
        if (!primaryLedger) primaryLedger = lotLedger

        // 5. Update StockBalance for every affected product master
        if (detail.productId) {
          const existingBalance = await tx.stockBalance.findFirst({
            where: {
              companyId: dto.companyId,
              warehouseId: dto.sourceWarehouseId,
              productId: detail.productId,
            },
          })

          if (existingBalance) {
            await tx.stockBalance.update({
              where: { id: existingBalance.id },
              data: {
                ...(detail.fullConsume ? { quantityOnHand: { decrement: 1 }, quantityAvailable: { decrement: 1 } } : {}),
                totalGrossWeight: { decrement: detail.dedGross },
                totalNetWeight: { decrement: detail.dedNet },
                totalFineWeight: { decrement: detail.dedFine },
                lastMovementAt: new Date(),
              },
            })
          }
        }
      }

      const ledger =
        primaryLedger ??
        (await tx.inventoryLedger.create({
          data: {
            movementNumber: await this.generateMovementNumber(tx, dto.companyId, 'LEDGER-MISS'),
            companyId: dto.companyId,
            branchId: dto.branchId ?? null,
            sourceWarehouseId: dto.sourceWarehouseId,
            sourceLocationId: dto.sourceLocationId ?? null,
            inventoryItemId: primaryInventoryItemId,
            quantity: new Prisma.Decimal(1),
            unit: 'PIECE',
            grossWeight: gross,
            netWeight: net,
            fineWeight: calculatedFine,
            movementType: 'ISSUE',
            referenceType: 'METAL_ISSUE',
            referenceId: issueRecord.id,
            performedByUserId: issuedById ?? null,
            reason: `Metal Issue to ${dto.destination.trim()}`,
            notes: dto.notes ?? `${issueNumber} · ${dto.metalType} ${dto.purity}`,
          },
        }))

      // 6. Create MetalLedgerReference (with deduplication guard)
      const existingLedger = await tx.metalLedgerReference.findFirst({
        where: {
          referenceType: 'METAL_ISSUE',
          referenceId: issueRecord.id,
        },
      })
      const metalLedger = existingLedger ?? await (async () => {
        const metalTxNo = await this.generateMetalLedgerTxNumber(tx, dto.companyId)
        return tx.metalLedgerReference.create({
          data: {
            transactionNumber: metalTxNo,
            companyId: dto.companyId,
            branchId: dto.branchId ?? null,
            transactionType: 'METAL_ISSUE',
            metalType: dto.metalType,
            purity: dto.purity,
            debitWeight: net,
            creditWeight: new Prisma.Decimal(0),
            fineWeight: calculatedFine,
            referenceType: 'METAL_ISSUE',
            referenceId: issueRecord.id,
            inventoryLedgerId: ledger.id,
            warehouseId: dto.sourceWarehouseId,
            notes: dto.notes ?? null,
          },
        })
      })()

      return { issueRecord, ledger, metalLedger }
    })
  }

  // ─── Metal Return (Return unworked metal / scrap from Karigar to Vault) ─────
  async createMetalReturn(dto: CreateMetalReturnDto, returnedById?: string) {
    const MAX_WEIGHT = new Prisma.Decimal('99999999.9999')
    const calculatedFine = dto.fineWeight !== undefined
      ? Prisma.Decimal.min(new Prisma.Decimal(dto.fineWeight), MAX_WEIGHT)
      : Prisma.Decimal.min(this.calculateFineWeight(dto.netWeight, dto.purity, dto.metalType), MAX_WEIGHT)

    const gross = Prisma.Decimal.min(new Prisma.Decimal(dto.grossWeight), MAX_WEIGHT)
    const net = Prisma.Decimal.min(new Prisma.Decimal(dto.netWeight), MAX_WEIGHT)

    return prisma.$transaction(async (tx) => {
      // 0. Idempotency Check
      if (dto.idempotencyKey) {
        const existingReturn = await tx.metalLedgerReference.findFirst({
          where: {
            companyId: dto.companyId,
            notes: { contains: `[IDEM:${dto.idempotencyKey}]` },
          },
        })
        if (existingReturn) {
          const item = await tx.inventoryItem.findFirst({
            where: {
              companyId: dto.companyId,
              itemCode: { contains: dto.idempotencyKey },
            },
          })
          return { item, metalLedger: existingReturn, isDuplicate: true }
        }
      }

      const returnNumber = `MRET-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`
      const itemCode = `RET-${returnNumber}`

      // Create physical inventory item returned into the destination vault
      const returnItem = await tx.inventoryItem.create({
        data: {
          sku: itemCode,
          itemCode,
          name: `${dto.metalType} Return - ${dto.purity} (${dto.returnerName || 'Workshop'})`,
          itemType: `${dto.metalType}_BULLION` as any,
          purity: dto.purity,
          grossWeight: gross,
          netWeight: net,
          fineWeight: calculatedFine,
          costPrice: 0,
          sellingPrice: 0,
          status: 'IN_STOCK',
          warehouseId: dto.destinationWarehouseId,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          metadata: {
            metalType: dto.metalType,
            purity: dto.purity,
            wastageWeight: 0,
            referenceType: 'METAL_RETURN',
            referenceId: returnNumber,
            referenceNumber: returnNumber,
            returnerName: dto.returnerName || 'Workshop',
            sourceIssueId: dto.sourceIssueId ?? null,
          },
        },
      })

      // Create InventoryLedger RECEIPT movement
      const movementNumber = await this.generateMovementNumber(tx, dto.companyId, 'LEDGER-MRET')
      const ledger = await tx.inventoryLedger.create({
        data: {
          movementNumber,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          destWarehouseId: dto.destinationWarehouseId,
          inventoryItemId: returnItem.id,
          quantity: new Prisma.Decimal(1),
          unit: 'PIECE',
          grossWeight: gross,
          netWeight: net,
          fineWeight: calculatedFine,
          movementType: 'METAL_RETURN',
          referenceType: 'METAL_RETURN',
          referenceId: returnNumber,
          performedByUserId: returnedById ?? null,
          reason: `Metal return from ${dto.returnerName || 'Karigar'}${dto.reason ? ': ' + dto.reason : ''}`,
          notes: dto.notes ?? `${dto.metalType} ${dto.purity} return (${returnNumber})`,
        },
      })

      // Create MetalLedgerReference entry
      const metalTxNo = await this.generateMetalLedgerTxNumber(tx, dto.companyId)
      const metalLedger = await tx.metalLedgerReference.create({
        data: {
          transactionNumber: metalTxNo,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          transactionType: 'METAL_RETURN',
          metalType: dto.metalType,
          purity: dto.purity,
          debitWeight: new Prisma.Decimal(0),
          creditWeight: net,
          fineWeight: calculatedFine,
          referenceType: 'METAL_RETURN',
          referenceId: returnNumber,
          inventoryLedgerId: ledger.id,
          warehouseId: dto.destinationWarehouseId,
          notes: `${dto.notes ? dto.notes + ' ' : ''}[RETURNER:${dto.returnerName || 'Karigar'}][RET_NO:${returnNumber}]${dto.sourceIssueId ? '[ISSUE:' + dto.sourceIssueId + ']' : ''}${dto.idempotencyKey ? '[IDEM:' + dto.idempotencyKey + ']' : ''}`.trim(),
        },
      })

      return { returnItem, ledger, metalLedger, returnNumber }
    })
  }

  // ─── Metal Transfer (Inter-Vault Bullion Transfer) ────────────────────────
  async createMetalTransfer(dto: CreateMetalTransferDto, transferredById?: string) {
    if (dto.sourceWarehouseId === dto.destinationWarehouseId) {
      throw new Error('Source and destination warehouse must be different.')
    }
    const MAX_WEIGHT = new Prisma.Decimal('99999999.9999')
    const calculatedFine = dto.fineWeight !== undefined
      ? Prisma.Decimal.min(new Prisma.Decimal(dto.fineWeight), MAX_WEIGHT)
      : Prisma.Decimal.min(this.calculateFineWeight(dto.netWeight, dto.purity, dto.metalType), MAX_WEIGHT)

    const gross = Prisma.Decimal.min(new Prisma.Decimal(dto.grossWeight), MAX_WEIGHT)
    const net = Prisma.Decimal.min(new Prisma.Decimal(dto.netWeight), MAX_WEIGHT)

    return prisma.$transaction(async (tx) => {
      // 0. Idempotency Check
      if (dto.idempotencyKey) {
        const existingTransfer = await tx.metalLedgerReference.findFirst({
          where: {
            companyId: dto.companyId,
            notes: { contains: `[IDEM:${dto.idempotencyKey}]` },
          },
        })
        if (existingTransfer) {
          return { metalLedger: existingTransfer, isDuplicate: true }
        }
      }

      // 1. Verify available stock in source warehouse FIFO
      const availableItems = await tx.inventoryItem.findMany({
        where: {
          companyId: dto.companyId,
          warehouseId: dto.sourceWarehouseId,
          purity: dto.purity,
          status: 'IN_STOCK',
        },
        orderBy: { createdAt: 'asc' },
      })

      const totalAvailableNet = availableItems.reduce(
        (sum, it) => sum.add(it.netWeight || 0),
        new Prisma.Decimal(0)
      )

      if (totalAvailableNet.lt(net)) {
        throw new Error(
          `INSUFFICIENT_STOCK: Available stock in source warehouse is ${totalAvailableNet.toFixed(4)}g, but requested transfer is ${net.toFixed(4)}g.`
        )
      }

      // Deduct FIFO from source warehouse
      let remaining = net
      for (const it of availableItems) {
        if (remaining.lte(0)) break
        const itemNet = new Prisma.Decimal(it.netWeight || 0)
        const itemGross = new Prisma.Decimal(it.grossWeight || 0)
        const itemFine = new Prisma.Decimal(it.fineWeight || 0)

        if (itemNet.lte(remaining)) {
          await tx.inventoryItem.update({
            where: { id: it.id },
            data: { status: 'TRANSFERRED' },
          })
          remaining = remaining.sub(itemNet)
        } else {
          const newNet = itemNet.sub(remaining)
          const ratio = remaining.div(itemNet)
          const deductedGross = itemGross.mul(ratio).toDecimalPlaces(4)
          const deductedFine = itemFine.mul(ratio).toDecimalPlaces(4)
          await tx.inventoryItem.update({
            where: { id: it.id },
            data: {
              netWeight: newNet,
              grossWeight: Prisma.Decimal.max(new Prisma.Decimal(0), itemGross.sub(deductedGross)),
              fineWeight: Prisma.Decimal.max(new Prisma.Decimal(0), itemFine.sub(deductedFine)),
            },
          })
          remaining = new Prisma.Decimal(0)
        }
      }

      const transferNumber = `XFER-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`

      // Create new inventory item in destination warehouse
      const destItem = await tx.inventoryItem.create({
        data: {
          sku: `ITM-${transferNumber}`,
          itemCode: `ITM-${transferNumber}`,
          name: `${dto.metalType} Bar ${dto.purity} (Transferred)`,
          itemType: `${dto.metalType}_BULLION` as any,
          purity: dto.purity,
          grossWeight: gross,
          netWeight: net,
          fineWeight: calculatedFine,
          costPrice: 0,
          sellingPrice: 0,
          status: 'IN_STOCK',
          warehouseId: dto.destinationWarehouseId,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
        },
      })

      // InventoryLedger movement
      const movementNumber = await this.generateMovementNumber(tx, dto.companyId, 'LEDGER-XFER')
      const ledger = await tx.inventoryLedger.create({
        data: {
          movementNumber,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          sourceWarehouseId: dto.sourceWarehouseId,
          destWarehouseId: dto.destinationWarehouseId,
          inventoryItemId: destItem.id,
          quantity: new Prisma.Decimal(1),
          unit: 'PIECE',
          grossWeight: gross,
          netWeight: net,
          fineWeight: calculatedFine,
          movementType: 'TRANSFER',
          referenceType: 'STOCK_TRANSFER',
          referenceId: transferNumber,
          reason: dto.reason || `Metal Transfer between vaults`,
        },
      })

      // Two MetalLedgerReference legs:
      // Outward leg:
      const txOut = await this.generateMetalLedgerTxNumber(tx, dto.companyId)
      const outLedger = await tx.metalLedgerReference.create({
        data: {
          transactionNumber: `${txOut}-OUT`,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          transactionType: 'METAL_TRANSFER',
          metalType: dto.metalType,
          purity: dto.purity,
          debitWeight: net,
          creditWeight: new Prisma.Decimal(0),
          fineWeight: calculatedFine,
          referenceType: 'STOCK_TRANSFER',
          referenceId: transferNumber,
          inventoryLedgerId: ledger.id,
          warehouseId: dto.sourceWarehouseId,
          notes: `Transfer Out to destination vault [TRANSFER_NO:${transferNumber}]${dto.idempotencyKey ? '[IDEM:' + dto.idempotencyKey + ']' : ''}`,
        },
      })

      // Inward leg:
      const txIn = await this.generateMetalLedgerTxNumber(tx, dto.companyId)
      const inLedger = await tx.metalLedgerReference.create({
        data: {
          transactionNumber: `${txIn}-IN`,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          transactionType: 'METAL_TRANSFER',
          metalType: dto.metalType,
          purity: dto.purity,
          debitWeight: new Prisma.Decimal(0),
          creditWeight: net,
          fineWeight: calculatedFine,
          referenceType: 'STOCK_TRANSFER',
          referenceId: transferNumber,
          inventoryLedgerId: ledger.id,
          warehouseId: dto.destinationWarehouseId,
          notes: `Transfer In from source vault [TRANSFER_NO:${transferNumber}]${dto.idempotencyKey ? '[IDEM:' + dto.idempotencyKey + ']' : ''}`,
        },
      })

      return { destItem, ledger, outLedger, inLedger, transferNumber }
    })
  }

  // ─── Metal Adjustment (Audit Surplus / Shrinkage) ─────────────────────────
  async createMetalAdjustment(dto: CreateMetalAdjustmentDto, adjustedById?: string) {
    const MAX_WEIGHT = new Prisma.Decimal('99999999.9999')
    const gross = Prisma.Decimal.min(new Prisma.Decimal(dto.grossWeight ?? dto.netWeight), MAX_WEIGHT)
    const net = Prisma.Decimal.min(new Prisma.Decimal(dto.netWeight), MAX_WEIGHT)
    const calculatedFine = dto.fineWeight !== undefined
      ? Prisma.Decimal.min(new Prisma.Decimal(dto.fineWeight), MAX_WEIGHT)
      : Prisma.Decimal.min(this.calculateFineWeight(dto.netWeight, dto.purity, dto.metalType), MAX_WEIGHT)

    return prisma.$transaction(async (tx) => {
      if (dto.idempotencyKey) {
        const existingAdj = await tx.metalLedgerReference.findFirst({
          where: {
            companyId: dto.companyId,
            notes: { contains: `[IDEM:${dto.idempotencyKey}]` },
          },
        })
        if (existingAdj) {
          return { metalLedger: existingAdj, isDuplicate: true }
        }
      }

      const adjNumber = `ADJ-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`

      if (dto.adjustmentType === 'INCREASE') {
        const adjItem = await tx.inventoryItem.create({
          data: {
            sku: `ADJ-ITM-${adjNumber}`,
            itemCode: `ADJ-ITM-${adjNumber}`,
            name: `${dto.metalType} Stock Adjustment Increase (${dto.purity})`,
            itemType: `${dto.metalType}_BULLION` as any,
            purity: dto.purity,
            grossWeight: gross,
            netWeight: net,
            fineWeight: calculatedFine,
            costPrice: 0,
            sellingPrice: 0,
            status: 'IN_STOCK',
            warehouseId: dto.warehouseId,
            companyId: dto.companyId,
            branchId: dto.branchId ?? null,
          },
        })

        const movementNumber = await this.generateMovementNumber(tx, dto.companyId, 'LEDGER-ADJ')
        const ledger = await tx.inventoryLedger.create({
          data: {
            movementNumber,
            companyId: dto.companyId,
            branchId: dto.branchId ?? null,
            destWarehouseId: dto.warehouseId,
            inventoryItemId: adjItem.id,
            quantity: new Prisma.Decimal(1),
            unit: 'PIECE',
            grossWeight: gross,
            netWeight: net,
            fineWeight: calculatedFine,
            movementType: 'ADJUSTMENT',
            referenceType: 'ADJUSTMENT',
            referenceId: adjNumber,
            reason: dto.reason,
          },
        })

        const metalTxNo = await this.generateMetalLedgerTxNumber(tx, dto.companyId)
        const metalLedger = await tx.metalLedgerReference.create({
          data: {
            transactionNumber: metalTxNo,
            companyId: dto.companyId,
            branchId: dto.branchId ?? null,
            transactionType: 'ADJUSTMENT',
            metalType: dto.metalType,
            purity: dto.purity,
            debitWeight: new Prisma.Decimal(0),
            creditWeight: net,
            fineWeight: calculatedFine,
            referenceType: 'ADJUSTMENT',
            referenceId: adjNumber,
            inventoryLedgerId: ledger.id,
            warehouseId: dto.warehouseId,
            notes: `Stock Adjustment (+): ${dto.reason}${dto.idempotencyKey ? ' [IDEM:' + dto.idempotencyKey + ']' : ''}`,
          },
        })

        return { adjItem, ledger, metalLedger, adjNumber }
      } else {
        // DECREASE
        const availableItems = await tx.inventoryItem.findMany({
          where: {
            companyId: dto.companyId,
            warehouseId: dto.warehouseId,
            purity: dto.purity,
            status: 'IN_STOCK',
          },
          orderBy: { createdAt: 'asc' },
        })

        const totalAvailable = availableItems.reduce(
          (sum, it) => sum.add(it.netWeight || 0),
          new Prisma.Decimal(0)
        )

        if (totalAvailable.lt(net)) {
          throw new Error(
            `INSUFFICIENT_STOCK: Available stock in vault is ${totalAvailable.toFixed(4)}g, cannot decrease by ${net.toFixed(4)}g.`
          )
        }

        let remaining = net
        for (const it of availableItems) {
          if (remaining.lte(0)) break
          const itemNet = new Prisma.Decimal(it.netWeight || 0)
          const itemGross = new Prisma.Decimal(it.grossWeight || 0)
          const itemFine = new Prisma.Decimal(it.fineWeight || 0)

          if (itemNet.lte(remaining)) {
            await tx.inventoryItem.update({
              where: { id: it.id },
              data: { status: 'WRITTEN_OFF' },
            })
            remaining = remaining.sub(itemNet)
          } else {
            const newNet = itemNet.sub(remaining)
            const ratio = remaining.div(itemNet)
            const deductedGross = itemGross.mul(ratio).toDecimalPlaces(4)
            const deductedFine = itemFine.mul(ratio).toDecimalPlaces(4)
            await tx.inventoryItem.update({
              where: { id: it.id },
              data: {
                netWeight: newNet,
                grossWeight: Prisma.Decimal.max(new Prisma.Decimal(0), itemGross.sub(deductedGross)),
                fineWeight: Prisma.Decimal.max(new Prisma.Decimal(0), itemFine.sub(deductedFine)),
              },
            })
            remaining = new Prisma.Decimal(0)
          }
        }

        const movementNumber = await this.generateMovementNumber(tx, dto.companyId, 'LEDGER-ADJ')
        const ledger = await tx.inventoryLedger.create({
          data: {
            movementNumber,
            companyId: dto.companyId,
            branchId: dto.branchId ?? null,
            sourceWarehouseId: dto.warehouseId,
            quantity: new Prisma.Decimal(1),
            unit: 'PIECE',
            grossWeight: gross,
            netWeight: net,
            fineWeight: calculatedFine,
            movementType: 'ADJUSTMENT',
            referenceType: 'ADJUSTMENT',
            referenceId: adjNumber,
            reason: dto.reason,
          },
        })

        const metalTxNo = await this.generateMetalLedgerTxNumber(tx, dto.companyId)
        const metalLedger = await tx.metalLedgerReference.create({
          data: {
            transactionNumber: metalTxNo,
            companyId: dto.companyId,
            branchId: dto.branchId ?? null,
            transactionType: 'ADJUSTMENT',
            metalType: dto.metalType,
            purity: dto.purity,
            debitWeight: net,
            creditWeight: new Prisma.Decimal(0),
            fineWeight: calculatedFine,
            referenceType: 'ADJUSTMENT',
            referenceId: adjNumber,
            inventoryLedgerId: ledger.id,
            warehouseId: dto.warehouseId,
            notes: `Stock Adjustment (-): ${dto.reason}${dto.idempotencyKey ? ' [IDEM:' + dto.idempotencyKey + ']' : ''}`,
          },
        })

        return { ledger, metalLedger, adjNumber }
      }
    })
  }

  // ─── Melting (Input items -> Molten Bar Output + Loss/Recovery %) ─────────
  async createMetalMelting(dto: CreateMetalMeltingDto, operatorName?: string) {
    const MAX_WEIGHT = new Prisma.Decimal('99999999.9999')
    const MAX_PCT = new Prisma.Decimal('9999.99')

    if (dto.inputNetWeight <= 0 || dto.outputNetWeight <= 0) {
      throw new Error('Input and output net weights must be positive.')
    }

    if (dto.inputNetWeight >= 100000000 || dto.outputNetWeight >= 100000000) {
      throw new Error('Weight exceeds maximum allowed database limit (< 100,000,000 g).')
    }

    if (new Prisma.Decimal(dto.outputNetWeight).gt(new Prisma.Decimal(dto.inputNetWeight))) {
      throw new Error('INVALID_RECOVERY: Output net weight cannot exceed input net weight in a melting batch.')
    }

    const rawInputFine = dto.inputFineWeight !== undefined
      ? new Prisma.Decimal(dto.inputFineWeight)
      : this.calculateFineWeight(dto.inputNetWeight, dto.inputPurity, dto.metalType)
    const inputFine = Prisma.Decimal.min(rawInputFine, MAX_WEIGHT)

    const rawOutputFine = dto.outputFineWeight !== undefined
      ? new Prisma.Decimal(dto.outputFineWeight)
      : this.calculateFineWeight(dto.outputNetWeight, dto.outputPurity, dto.metalType)
    const outputFine = Prisma.Decimal.min(rawOutputFine, MAX_WEIGHT)

    // Formula: Recovery % = (Output Fine Weight / Input Fine Weight) * 100
    const rawRecoveryPct = inputFine.gt(0)
      ? outputFine.div(inputFine).mul(100)
      : new Prisma.Decimal(100)

    if (rawRecoveryPct.gt(new Prisma.Decimal(100))) {
      throw new Error(
        `INVALID_RECOVERY: Recovery rate of ${rawRecoveryPct.toFixed(2)}% cannot exceed 100% in a melting batch.`
      )
    }

    const recoveryPct = Prisma.Decimal.min(rawRecoveryPct, new Prisma.Decimal('100.00')).toDecimalPlaces(2)
    const rawLossWeight = inputFine.gt(outputFine) ? inputFine.sub(outputFine) : new Prisma.Decimal(0)
    const lossWeight = Prisma.Decimal.min(rawLossWeight, MAX_WEIGHT).toDecimalPlaces(4)

    return prisma.$transaction(async (tx) => {
      // 0. Idempotency Check
      if (dto.idempotencyKey) {
        const existingMelting = await tx.metalMelting.findFirst({
          where: {
            companyId: dto.companyId,
            notes: { contains: `[IDEM:${dto.idempotencyKey}]` },
          },
        })
        if (existingMelting) {
          const metalLedger = await tx.metalLedgerReference.findFirst({
            where: {
              referenceType: 'STOCK_MELTING',
              referenceId: existingMelting.id,
            },
          })
          const outputItem = await tx.inventoryItem.findFirst({
            where: {
              companyId: dto.companyId,
              itemCode: `BAR-CODE-${existingMelting.meltingNumber}`,
            },
          })
          const ledger = await tx.inventoryLedger.findFirst({
            where: {
              referenceType: 'STOCK_MELTING',
              referenceId: existingMelting.id,
            },
          })
          return { melting: existingMelting, outputItem, ledger, metalLedger, isDuplicate: true }
        }
      }

      const meltingNumber = await this.generateMeltingNumber(tx, dto.companyId)

      // 1. Verify input stock availability and handle source scrap items
      const resolvedInputs: Array<{
        inventoryItemId?: string | null
        purity: string
        grossWeight: Prisma.Decimal
        netWeight: Prisma.Decimal
        fineWeight: Prisma.Decimal
      }> = []

      let buybackNote = ''
      if (dto.sourceBuybackNumber) {
        const cleanBNum = dto.sourceBuybackNumber.trim()
        const scrapItem = await tx.inventoryItem.findFirst({
          where: {
            companyId: dto.companyId,
            itemCode: `SCRAP-${cleanBNum}`,
          },
        })
        if (scrapItem) {
          if (scrapItem.status !== 'IN_STOCK') {
            throw new Error(`ITEM_NOT_AVAILABLE: Scrap gold from ${cleanBNum} is not IN_STOCK (status: ${scrapItem.status}).`)
          }
          await tx.inventoryItem.update({
            where: { id: scrapItem.id },
            data: { status: 'MELTED' },
          })
          resolvedInputs.push({
            inventoryItemId: scrapItem.id,
            purity: scrapItem.purity || dto.inputPurity,
            grossWeight: scrapItem.grossWeight,
            netWeight: scrapItem.netWeight,
            fineWeight: scrapItem.fineWeight,
          })
          buybackNote = `[SOURCE_BUYBACK:${cleanBNum}]`
        }
      }

      if (dto.inputs && dto.inputs.length > 0) {
        for (const input of dto.inputs) {
          if (input.inventoryItemId) {
            const item = await tx.inventoryItem.findUnique({ where: { id: input.inventoryItemId } })
            if (!item || item.status !== 'IN_STOCK' || item.companyId !== dto.companyId) {
              throw new Error(`ITEM_NOT_AVAILABLE: Item ${input.inventoryItemId} is not IN_STOCK for melting.`)
            }
            await tx.inventoryItem.update({
              where: { id: item.id },
              data: { status: 'MELTED' },
            })
            resolvedInputs.push({
              inventoryItemId: item.id,
              purity: input.purity,
              grossWeight: new Prisma.Decimal(input.grossWeight),
              netWeight: new Prisma.Decimal(input.netWeight),
              fineWeight: input.fineWeight !== undefined ? new Prisma.Decimal(input.fineWeight) : this.calculateFineWeight(input.netWeight, input.purity, dto.metalType),
            })
            if (item.itemCode.startsWith('SCRAP-OGB-')) {
              const bNum = item.itemCode.replace('SCRAP-', '')
              if (!buybackNote.includes(bNum)) {
                buybackNote = `${buybackNote ? buybackNote + ' ' : ''}[SOURCE_BUYBACK:${bNum}]`
              }
            }
          }
        }
      } else if (!dto.sourceBuybackNumber) {
        // Bulk melting without explicit item list: deduct from warehouse stock if available
        const availableItems = await tx.inventoryItem.findMany({
          where: {
            companyId: dto.companyId,
            warehouseId: dto.warehouseId,
            purity: dto.inputPurity,
            status: 'IN_STOCK',
          },
          orderBy: { createdAt: 'asc' },
        })

        const totalAvail = availableItems.reduce(
          (sum, it) => sum.add(it.netWeight || 0),
          new Prisma.Decimal(0)
        )

        const requestedInput = new Prisma.Decimal(dto.inputNetWeight)
        if (totalAvail.lt(requestedInput)) {
          throw new Error(
            `INSUFFICIENT_STOCK: Available stock in warehouse is ${totalAvail.toFixed(4)}g, but melting batch requires ${requestedInput.toFixed(4)}g for ${dto.metalType} ${dto.inputPurity}.`
          )
        }

        let remaining = requestedInput
        for (const it of availableItems) {
          if (remaining.lte(0)) break
          const itemNet = new Prisma.Decimal(it.netWeight || 0)
          if (itemNet.lte(remaining)) {
            await tx.inventoryItem.update({
              where: { id: it.id },
              data: { status: 'MELTED' },
            })
            remaining = remaining.sub(itemNet)
          } else {
            const newNet = itemNet.sub(remaining)
            const ratio = remaining.div(itemNet)
            const itemGross = new Prisma.Decimal(it.grossWeight || 0)
            const itemFine = new Prisma.Decimal(it.fineWeight || 0)
            await tx.inventoryItem.update({
              where: { id: it.id },
              data: {
                netWeight: newNet,
                grossWeight: Prisma.Decimal.max(new Prisma.Decimal(0), itemGross.sub(itemGross.mul(ratio).toDecimalPlaces(4))),
                fineWeight: Prisma.Decimal.max(new Prisma.Decimal(0), itemFine.sub(itemFine.mul(ratio).toDecimalPlaces(4))),
              },
            })
            remaining = new Prisma.Decimal(0)
          }
        }
      }

      const combinedMeltingNotes = [
        dto.notes,
        buybackNote,
        dto.idempotencyKey ? `[IDEM:${dto.idempotencyKey}]` : null,
      ].filter(Boolean).join(' ') || null

      // 2. Create MetalMelting Record
      const melting = await tx.metalMelting.create({
        data: {
          meltingNumber,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          metalType: dto.metalType,
          inputGrossWeight: new Prisma.Decimal(dto.inputGrossWeight),
          inputNetWeight: new Prisma.Decimal(dto.inputNetWeight),
          inputFineWeight: inputFine,
          inputPurity: dto.inputPurity,
          outputGrossWeight: new Prisma.Decimal(dto.outputGrossWeight),
          outputNetWeight: new Prisma.Decimal(dto.outputNetWeight),
          outputFineWeight: outputFine,
          outputPurity: dto.outputPurity,
          meltingLossWeight: lossWeight.gt(0) ? lossWeight : new Prisma.Decimal(0),
          wastageWeight: new Prisma.Decimal(dto.wastageWeight || 0),
          recoveryPercentage: recoveryPct,
          operatorName: operatorName || dto.operatorName || 'System Melting Op',
          warehouseId: dto.warehouseId,
          status: 'COMPLETED',
          notes: combinedMeltingNotes,
          ...(resolvedInputs.length > 0 ? {
            inputs: {
              create: resolvedInputs,
            },
          } : {}),
        },
      })

      // 3. Create new Output InventoryItem for Molten Bar
      const outputSku = await this.generateSku(tx, dto.companyId, 'BAR-SKU')
      const outputItem = await tx.inventoryItem.create({
        data: {
          sku: outputSku,
          itemCode: `BAR-CODE-${meltingNumber}`,
          name: `Molten ${dto.metalType} Bar (${dto.outputPurity})`,
          itemType: `${dto.metalType}_BULLION`,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          warehouseId: dto.warehouseId,
          purity: dto.outputPurity,
          grossWeight: new Prisma.Decimal(dto.outputGrossWeight),
          netWeight: new Prisma.Decimal(dto.outputNetWeight),
          fineWeight: outputFine,
          quantity: new Prisma.Decimal(1),
          unit: 'PIECE',
          status: 'IN_STOCK',
        },
      })

      // 4. Create InventoryLedger Movement (RECEIPT for melted bar)
      const movementNumber = await this.generateMovementNumber(tx, dto.companyId, 'LEDGER-MELT')
      const ledger = await tx.inventoryLedger.create({
        data: {
          movementNumber,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          destWarehouseId: dto.warehouseId,
          inventoryItemId: outputItem.id,
          quantity: new Prisma.Decimal(1),
          unit: 'PIECE',
          grossWeight: new Prisma.Decimal(dto.outputGrossWeight),
          netWeight: new Prisma.Decimal(dto.outputNetWeight),
          fineWeight: outputFine,
          movementType: 'RECEIPT',
          referenceType: 'STOCK_MELTING',
          referenceId: melting.id,
          reason: `Melting Output Receipt (${meltingNumber})`,
        },
      })

      // 5. Create MetalLedgerReference (with deduplication guard)
      const existingLedger = await tx.metalLedgerReference.findFirst({
        where: {
          referenceType: 'STOCK_MELTING',
          referenceId: melting.id,
        },
      })
      const metalLedger = existingLedger ?? await (async () => {
        const metalTxNo = await this.generateMetalLedgerTxNumber(tx, dto.companyId)
        return tx.metalLedgerReference.create({
          data: {
            transactionNumber: metalTxNo,
            companyId: dto.companyId,
            branchId: dto.branchId ?? null,
            transactionType: 'MELTING',
            metalType: dto.metalType,
            purity: dto.outputPurity,
            debitWeight: new Prisma.Decimal(dto.inputNetWeight),
            creditWeight: new Prisma.Decimal(dto.outputNetWeight),
            fineWeight: outputFine,
            referenceType: 'STOCK_MELTING',
            referenceId: melting.id,
            inventoryLedgerId: ledger.id,
            warehouseId: dto.warehouseId,
            notes: `Melting Recovery ${recoveryPct}% [INPUT_PURITY:${dto.inputPurity}][OUTPUT_PURITY:${dto.outputPurity}]${dto.sourceBuybackNumber ? ' | Source: ' + dto.sourceBuybackNumber : ''}`,
          },
        })
      })()

      return { melting, outputItem, ledger, metalLedger }
    })
  }

  // ─── Refining (Raw Metal -> High Purity Output) ───────────────────────────
  async createMetalRefining(dto: CreateMetalRefiningDto, vendorName?: string) {
    const MAX_WEIGHT = new Prisma.Decimal('99999999.9999')
    const MAX_PCT = new Prisma.Decimal('9999.99')

    if (dto.inputNetWeight <= 0 || dto.outputNetWeight <= 0) {
      throw new Error('Input and output net weights must be positive.')
    }

    if (dto.inputNetWeight >= 100000000 || dto.outputNetWeight >= 100000000) {
      throw new Error('Weight exceeds maximum allowed database limit (< 100,000,000 g).')
    }

    const rawInputFine = dto.inputFineWeight !== undefined
      ? new Prisma.Decimal(dto.inputFineWeight)
      : this.calculateFineWeight(dto.inputNetWeight, dto.inputPurity, dto.metalType)
    const inputFine = Prisma.Decimal.min(rawInputFine, MAX_WEIGHT)

    const rawOutputFine = dto.outputFineWeight !== undefined
      ? new Prisma.Decimal(dto.outputFineWeight)
      : this.calculateFineWeight(dto.outputNetWeight, dto.targetPurity, dto.metalType)
    const outputFine = Prisma.Decimal.min(rawOutputFine, MAX_WEIGHT)

    const rawRecoveryPct = inputFine.gt(0)
      ? outputFine.div(inputFine).mul(100)
      : new Prisma.Decimal(100)

    if (rawRecoveryPct.gt(new Prisma.Decimal(115))) {
      throw new Error(
        `INVALID_RECOVERY: Refined output fine weight (${outputFine.toFixed(4)}g) cannot exceed input fine weight (${inputFine.toFixed(4)}g). Recovery rate of ${rawRecoveryPct.toFixed(2)}% exceeds physical limits.`
      )
    }

    const recoveryPct = Prisma.Decimal.min(rawRecoveryPct, MAX_PCT).toDecimalPlaces(2)

    const rawLossWeight = inputFine.gt(outputFine) ? inputFine.sub(outputFine) : new Prisma.Decimal(0)
    const lossWeight = Prisma.Decimal.min(rawLossWeight, MAX_WEIGHT).toDecimalPlaces(4)

    return prisma.$transaction(async (tx) => {
      // 0. Idempotency Check
      if (dto.idempotencyKey) {
        const existingRefining = await tx.metalRefining.findFirst({
          where: {
            companyId: dto.companyId,
            notes: { contains: `[IDEM:${dto.idempotencyKey}]` },
          },
        })
        if (existingRefining) {
          const metalLedger = await tx.metalLedgerReference.findFirst({
            where: {
              referenceType: 'STOCK_REFINING',
              referenceId: existingRefining.id,
            },
          })
          const outputItem = await tx.inventoryItem.findFirst({
            where: {
              companyId: dto.companyId,
              itemCode: `REF-CODE-${existingRefining.refiningNumber}`,
            },
          })
          const ledger = await tx.inventoryLedger.findFirst({
            where: {
              referenceType: 'STOCK_REFINING',
              referenceId: existingRefining.id,
            },
          })
          return { refining: existingRefining, outputItem, ledger, metalLedger, isDuplicate: true }
        }
      }

      // 1. Verify and consume source item if provided
      let sourceMeltingNote = ''
      const targetMeltingNumber = dto.sourceMeltingNumber?.trim()
      let sourceItemToConsume = null

      if (dto.sourceInventoryItemId) {
        sourceItemToConsume = await tx.inventoryItem.findFirst({
          where: {
            id: dto.sourceInventoryItemId,
            companyId: dto.companyId,
          },
          include: { warehouse: true },
        })
        if (!sourceItemToConsume) {
          throw new Error('ITEM_NOT_FOUND: Selected stock item was not found in this company.')
        }
      } else if (targetMeltingNumber) {
        sourceItemToConsume = await tx.inventoryItem.findFirst({
          where: {
            companyId: dto.companyId,
            itemCode: `BAR-CODE-${targetMeltingNumber}`,
          },
          include: { warehouse: true },
        })
      }

      if (sourceItemToConsume) {
        if (sourceItemToConsume.status !== 'IN_STOCK') {
          throw new Error(`ITEM_NOT_AVAILABLE: Stock item ${sourceItemToConsume.itemCode} is ${sourceItemToConsume.status}, not available for refining.`)
        }

        const availableNet = new Prisma.Decimal(sourceItemToConsume.netWeight || 0)
        const requestedInput = new Prisma.Decimal(dto.inputNetWeight)
        if (requestedInput.lte(0)) {
          throw new Error('Input net weight must be positive.')
        }
        if (requestedInput.gt(availableNet)) {
          throw new Error(
            `INSUFFICIENT_STOCK: Selected stock item has ${availableNet.toFixed(4)}g available, but ${requestedInput.toFixed(4)}g was requested for refining.`
          )
        }

        const sourceWarehouseId = sourceItemToConsume.warehouseId || dto.warehouseId

        if (requestedInput.gte(availableNet)) {
          // Fully consumed
          await tx.inventoryItem.update({
            where: { id: sourceItemToConsume.id },
            data: { status: 'REFINED' },
          })
        } else {
          // Partial deduction: remaining net stays in stock
          const newNet = availableNet.sub(requestedInput)
          const ratio = requestedInput.div(availableNet)
          const itemGross = new Prisma.Decimal(sourceItemToConsume.grossWeight || 0)
          const itemFine = new Prisma.Decimal(sourceItemToConsume.fineWeight || 0)
          await tx.inventoryItem.update({
            where: { id: sourceItemToConsume.id },
            data: {
              netWeight: newNet,
              grossWeight: Prisma.Decimal.max(new Prisma.Decimal(0), itemGross.sub(itemGross.mul(ratio).toDecimalPlaces(4))),
              fineWeight: Prisma.Decimal.max(new Prisma.Decimal(0), itemFine.sub(itemFine.mul(ratio).toDecimalPlaces(4))),
            },
          })
        }

        // Record InventoryLedger ISSUE movement for the consumed input stock
        const issueMovementNumber = await this.generateMovementNumber(tx, dto.companyId, 'LEDGER-REF-IN')
        await tx.inventoryLedger.create({
          data: {
            movementNumber: issueMovementNumber,
            companyId: dto.companyId,
            branchId: dto.branchId ?? sourceItemToConsume.branchId ?? null,
            sourceWarehouseId: sourceWarehouseId,
            inventoryItemId: sourceItemToConsume.id,
            quantity: new Prisma.Decimal(1),
            unit: 'PIECE',
            grossWeight: new Prisma.Decimal(dto.inputGrossWeight),
            netWeight: requestedInput,
            fineWeight: inputFine,
            movementType: 'ISSUE',
            referenceType: 'STOCK_REFINING',
            referenceId: dto.idempotencyKey || sourceItemToConsume.itemCode,
            reason: `Metal Dispatched for Chemical Refining (${sourceItemToConsume.itemCode})`,
          },
        })

        const sourceMeltingRecord = await tx.metalMelting.findFirst({
          where: {
            companyId: dto.companyId,
            OR: [
              { meltingNumber: targetMeltingNumber || '' },
              { id: dto.sourceMeltingId || '' },
            ],
          },
        })

        sourceMeltingNote = `[SOURCE_ITEM:${sourceItemToConsume.itemCode}]`
        if (targetMeltingNumber) {
          sourceMeltingNote += ` [SOURCE_MELTING:${targetMeltingNumber}]`
        }
        if (sourceMeltingRecord?.notes?.includes('[SOURCE_BUYBACK:')) {
          const buybackMatch = sourceMeltingRecord.notes.match(/\[SOURCE_BUYBACK:([^\]]+)\]/)
          if (buybackMatch) {
            sourceMeltingNote += ` [SOURCE_BUYBACK:${buybackMatch[1]}]`
          }
        }
      } else {
        // Bulk refining: deduct from warehouse stock if available
        const availableItems = await tx.inventoryItem.findMany({
          where: {
            companyId: dto.companyId,
            warehouseId: dto.warehouseId,
            purity: dto.inputPurity,
            status: 'IN_STOCK',
          },
          orderBy: { createdAt: 'asc' },
        })

        const totalAvail = availableItems.reduce(
          (sum, it) => sum.add(it.netWeight || 0),
          new Prisma.Decimal(0)
        )

        const requestedInput = new Prisma.Decimal(dto.inputNetWeight)
        if (totalAvail.lt(requestedInput)) {
          throw new Error(
            `INSUFFICIENT_STOCK: Available stock in warehouse is ${totalAvail.toFixed(4)}g, but refining lot requires ${requestedInput.toFixed(4)}g for ${dto.metalType} ${dto.inputPurity}.`
          )
        }

        let remaining = requestedInput
        for (const it of availableItems) {
          if (remaining.lte(0)) break
          const itemNet = new Prisma.Decimal(it.netWeight || 0)
          if (itemNet.lte(remaining)) {
            await tx.inventoryItem.update({
              where: { id: it.id },
              data: { status: 'REFINED' },
            })
            remaining = remaining.sub(itemNet)
          } else {
            const newNet = itemNet.sub(remaining)
            const ratio = remaining.div(itemNet)
            const itemGross = new Prisma.Decimal(it.grossWeight || 0)
            const itemFine = new Prisma.Decimal(it.fineWeight || 0)
            await tx.inventoryItem.update({
              where: { id: it.id },
              data: {
                netWeight: newNet,
                grossWeight: Prisma.Decimal.max(new Prisma.Decimal(0), itemGross.sub(itemGross.mul(ratio).toDecimalPlaces(4))),
                fineWeight: Prisma.Decimal.max(new Prisma.Decimal(0), itemFine.sub(itemFine.mul(ratio).toDecimalPlaces(4))),
              },
            })
            remaining = new Prisma.Decimal(0)
          }
        }
      }

      const combinedRefiningNotes = [
        dto.notes,
        sourceMeltingNote,
        dto.refineryCharges ? `[CHARGES:${dto.refineryCharges}]` : null,
        dto.idempotencyKey ? `[IDEM:${dto.idempotencyKey}]` : null,
      ].filter(Boolean).join(' ') || null

      const refiningNumber = await this.generateRefiningNumber(tx, dto.companyId)

      // 2. Create MetalRefining Record
      const refining = await tx.metalRefining.create({
        data: {
          refiningNumber,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          batchType: 'DIRECT',
          metalType: dto.metalType,
          inputPurity: dto.inputPurity,
          inputGrossWeight: new Prisma.Decimal(dto.inputGrossWeight),
          inputNetWeight: new Prisma.Decimal(dto.inputNetWeight),
          inputFineWeight: inputFine,
          targetPurity: dto.targetPurity,
          outputGrossWeight: new Prisma.Decimal(dto.outputGrossWeight),
          outputNetWeight: new Prisma.Decimal(dto.outputNetWeight),
          outputFineWeight: outputFine,
          recoveryPercentage: recoveryPct,
          refiningLossWeight: lossWeight.gt(0) ? lossWeight : new Prisma.Decimal(0),
          refinerVendorName: vendorName || dto.refinerVendorName || 'Standard Refinery',
          warehouseId: dto.warehouseId,
          status: 'COMPLETED',
          notes: combinedRefiningNotes,
        },
      })

      // 3. Create output refined inventory bar
      const outputSku = await this.generateSku(tx, dto.companyId, 'REF-SKU')
      const outputItem = await tx.inventoryItem.create({
        data: {
          sku: outputSku,
          itemCode: `REF-CODE-${refiningNumber}`,
          name: `Refined ${dto.metalType} Bar (${dto.targetPurity})`,
          itemType: `${dto.metalType}_BULLION`,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          warehouseId: dto.warehouseId,
          purity: dto.targetPurity,
          grossWeight: new Prisma.Decimal(dto.outputGrossWeight),
          netWeight: new Prisma.Decimal(dto.outputNetWeight),
          fineWeight: outputFine,
          quantity: new Prisma.Decimal(1),
          unit: 'PIECE',
          status: 'IN_STOCK',
        },
      })

      // 4. Create InventoryLedger Movement (RECEIPT for refined metal)
      const movementNumber = await this.generateMovementNumber(tx, dto.companyId, 'LEDGER-REF')
      const ledger = await tx.inventoryLedger.create({
        data: {
          movementNumber,
          companyId: dto.companyId,
          branchId: dto.branchId ?? null,
          destWarehouseId: dto.warehouseId,
          inventoryItemId: outputItem.id,
          quantity: new Prisma.Decimal(1),
          unit: 'PIECE',
          grossWeight: new Prisma.Decimal(dto.outputGrossWeight),
          netWeight: new Prisma.Decimal(dto.outputNetWeight),
          fineWeight: outputFine,
          movementType: 'RECEIPT',
          referenceType: 'STOCK_REFINING',
          referenceId: refining.id,
          reason: `Refined Metal Output Receipt (${refiningNumber})`,
        },
      })

      // 5. Create MetalLedgerReference (with deduplication guard)
      const existingLedger = await tx.metalLedgerReference.findFirst({
        where: {
          referenceType: 'STOCK_REFINING',
          referenceId: refining.id,
        },
      })
      const sourceWarehouseId = sourceItemToConsume?.warehouseId || dto.warehouseId
      const destWarehouseId = dto.warehouseId

      const metalLedger = existingLedger ?? await (async () => {
        const metalTxNo = await this.generateMetalLedgerTxNumber(tx, dto.companyId)
        if (sourceWarehouseId === destWarehouseId) {
          return tx.metalLedgerReference.create({
            data: {
              transactionNumber: metalTxNo,
              companyId: dto.companyId,
              branchId: dto.branchId ?? null,
              transactionType: 'REFINING',
              metalType: dto.metalType,
              purity: dto.targetPurity,
              debitWeight: new Prisma.Decimal(dto.inputNetWeight),
              creditWeight: new Prisma.Decimal(dto.outputNetWeight),
              fineWeight: outputFine,
              referenceType: 'STOCK_REFINING',
              referenceId: refining.id,
              inventoryLedgerId: ledger.id,
              warehouseId: destWarehouseId,
              notes: `Refining Recovery ${recoveryPct}% [INPUT_PURITY:${dto.inputPurity}][OUTPUT_PURITY:${dto.targetPurity}]${dto.sourceMeltingNumber ? ' | Source: ' + dto.sourceMeltingNumber : ''}${sourceItemToConsume ? ' | Item: ' + sourceItemToConsume.itemCode : ''}`,
            },
          })
        } else {
          await tx.metalLedgerReference.create({
            data: {
              transactionNumber: `${metalTxNo}-OUT`,
              companyId: dto.companyId,
              branchId: dto.branchId ?? null,
              transactionType: 'REFINING',
              metalType: dto.metalType,
              purity: dto.inputPurity,
              debitWeight: new Prisma.Decimal(dto.inputNetWeight),
              creditWeight: new Prisma.Decimal(0),
              fineWeight: inputFine,
              referenceType: 'STOCK_REFINING',
              referenceId: refining.id,
              inventoryLedgerId: ledger.id,
              warehouseId: sourceWarehouseId,
              notes: `Refining Input Dispatch [INPUT_PURITY:${dto.inputPurity}]${sourceItemToConsume ? ' | Item: ' + sourceItemToConsume.itemCode : ''}`,
            },
          })
          return tx.metalLedgerReference.create({
            data: {
              transactionNumber: `${metalTxNo}-IN`,
              companyId: dto.companyId,
              branchId: dto.branchId ?? null,
              transactionType: 'REFINING',
              metalType: dto.metalType,
              purity: dto.targetPurity,
              debitWeight: new Prisma.Decimal(0),
              creditWeight: new Prisma.Decimal(dto.outputNetWeight),
              fineWeight: outputFine,
              referenceType: 'STOCK_REFINING',
              referenceId: refining.id,
              inventoryLedgerId: ledger.id,
              warehouseId: destWarehouseId,
              notes: `Refined Ingot Intake [OUTPUT_PURITY:${dto.targetPurity}] Recovery ${recoveryPct}%`,
            },
          })
        }
      })()

      return { refining, outputItem, ledger, metalLedger }
    })
  }

  // ─── Eligible Scrap & Molten Bars for Workflow Pipeline ────────────────────
  async getEligibleMeltingScrap(companyId: string, branchId?: string): Promise<EligibleMeltingScrapItem[]> {
    const scrapItems = await prisma.inventoryItem.findMany({
      where: {
        companyId,
        ...(branchId ? { branchId } : {}),
        status: 'IN_STOCK',
        OR: [
          { itemCode: { startsWith: 'SCRAP-OGB-' } },
          { itemType: { in: ['GOLD_BULLION', 'RAW_MATERIAL'] } },
        ],
      },
      include: {
        warehouse: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    })

    const buybackNumbers = scrapItems
      .filter((i) => i.itemCode.startsWith('SCRAP-OGB-'))
      .map((i) => i.itemCode.replace('SCRAP-', ''))

    const buybacks = buybackNumbers.length > 0
      ? await prisma.oldGoldBuyback.findMany({
          where: { companyId, buybackNumber: { in: buybackNumbers } },
          include: {
            customer: { select: { firstName: true, lastName: true, mobile: true } },
          },
        })
      : []

    const buybackMap = new Map(buybacks.map((b) => [b.buybackNumber, b]))

    return scrapItems.map((item) => {
      const bNum = item.itemCode.startsWith('SCRAP-') ? item.itemCode.replace('SCRAP-', '') : undefined
      const bb = bNum ? buybackMap.get(bNum) : undefined
      const customerName = bb?.customer
        ? `${bb.customer.firstName || ''} ${bb.customer.lastName || ''}`.trim()
        : undefined

      return {
        id: item.id,
        itemCode: item.itemCode,
        buybackNumber: bNum,
        customerName: customerName || 'Walk-in Customer',
        customerPhone: bb?.customer?.mobile || undefined,
        itemDescription: bb?.itemDescription || item.name,
        metalType: item.itemType.startsWith('SILVER') ? 'SILVER' : item.itemType.startsWith('PLATINUM') ? 'PLATINUM' : 'GOLD',
        purity: item.purity || '22K',
        grossWeight: Number(item.grossWeight),
        netWeight: Number(item.netWeight),
        fineWeight: Number(item.fineWeight),
        status: item.status,
        warehouseId: item.warehouseId || '',
        warehouseName: item.warehouse?.name || 'Main Vault',
        createdAt: item.createdAt,
      }
    })
  }

  async getEligibleRefiningBars(companyId: string, branchId?: string): Promise<EligibleRefiningBarItem[]> {
    const stockItems = await prisma.inventoryItem.findMany({
      where: {
        companyId,
        ...(branchId ? { OR: [{ branchId }, { branchId: null }] } : {}),
        status: 'IN_STOCK',
        netWeight: { gt: 0 },
        NOT: { warehouse: { name: 'Refining Transit Vault' } },
        OR: [
          { itemCode: { startsWith: 'BAR-CODE-MELT-' } },
          { itemCode: { startsWith: 'SCRAP-' } },
          { itemType: { in: ['GOLD_BULLION', 'SILVER_BULLION', 'PLATINUM_BULLION', 'RAW_MATERIAL', 'GOLD', 'SILVER', 'PLATINUM', 'BULLION'] } },
        ],
      },
      include: {
        warehouse: { select: { id: true, name: true } },
        location: { select: { id: true, bin: true, zone: true, rack: true } },
      },
      orderBy: { createdAt: 'desc' },
    })

    const meltingNumbers = stockItems
      .filter((b) => b.itemCode.startsWith('BAR-CODE-MELT-'))
      .map((b) => b.itemCode.replace('BAR-CODE-', ''))

    const meltings = meltingNumbers.length > 0
      ? await prisma.metalMelting.findMany({
          where: { companyId, meltingNumber: { in: meltingNumbers } },
          select: { meltingNumber: true, operatorName: true, notes: true },
        })
      : []

    const meltingMap = new Map(meltings.map((m) => [m.meltingNumber, m]))

    return stockItems.map((item) => {
      const isMelt = item.itemCode.startsWith('BAR-CODE-MELT-')
      const meltNum = isMelt ? item.itemCode.replace('BAR-CODE-', '') : undefined
      const melt = meltNum ? meltingMap.get(meltNum) : undefined
      const buybackMatch = melt?.notes?.match(/\[SOURCE_BUYBACK:([^\]]+)\]/)
      const sourceBuybackNumber = buybackMatch
        ? buybackMatch[1]
        : item.itemCode.startsWith('SCRAP-')
        ? item.itemCode.replace('SCRAP-', '')
        : undefined

      const metalType = inferMetalFromItem(item)

      return {
        id: item.id,
        itemCode: item.itemCode,
        sku: item.sku,
        barcode: item.barcode,
        batchLot: item.batchLot,
        name: item.name,
        itemType: item.itemType,
        meltingNumber: meltNum,
        metalType,
        purity: item.purity || (metalType === 'SILVER' ? '925' : metalType === 'PLATINUM' ? '950' : '22K'),
        grossWeight: Number(item.grossWeight),
        netWeight: Number(item.netWeight),
        fineWeight: Number(item.fineWeight),
        status: item.status,
        warehouseId: item.warehouseId || '',
        warehouseName: item.warehouse?.name || 'Main Vault',
        locationId: item.locationId,
        binCode: item.location?.bin || null,
        vaultZone: item.location?.zone || null,
        rackCode: item.location?.rack || null,
        sourceBuybackNumber,
        operatorName: melt?.operatorName || undefined,
        createdAt: item.createdAt,
      }
    })
  }

  async getOldGoldTraceability(companyId: string, rawIdentifier: string): Promise<OldGoldTraceabilityGraph> {
    const id = rawIdentifier.trim()
    let buybackNumber = id.startsWith('OGB-') ? id : undefined
    let meltingNumber = id.startsWith('MELT-') ? id : undefined
    let refiningNumber = id.startsWith('REFINE-') || id.startsWith('REF-') ? id : undefined

    if (id.startsWith('SCRAP-OGB-')) {
      buybackNumber = id.replace('SCRAP-', '')
    } else if (id.startsWith('BAR-CODE-MELT-')) {
      meltingNumber = id.replace('BAR-CODE-', '')
    } else if (id.startsWith('REF-CODE-REFINE-')) {
      refiningNumber = id.replace('REF-CODE-', '')
    }

    let refiningRecord = null
    if (refiningNumber) {
      refiningRecord = await prisma.metalRefining.findFirst({
        where: { companyId, refiningNumber },
      })
      if (refiningRecord?.notes) {
        const meltMatch = refiningRecord.notes.match(/\[SOURCE_MELTING:([^\]]+)\]/)
        if (meltMatch && meltMatch[1] && !meltingNumber) meltingNumber = meltMatch[1].replace('BAR-CODE-', '')
        const bbMatch = refiningRecord.notes.match(/\[SOURCE_BUYBACK:([^\]]+)\]/)
        if (bbMatch && bbMatch[1] && !buybackNumber) buybackNumber = bbMatch[1]
      }
    }

    let meltingRecord = null
    if (meltingNumber) {
      meltingRecord = await prisma.metalMelting.findFirst({
        where: { companyId, meltingNumber },
      })
      if (meltingRecord?.notes) {
        const bbMatch = meltingRecord.notes.match(/\[SOURCE_BUYBACK:([^\]]+)\]/)
        if (bbMatch && bbMatch[1] && !buybackNumber) buybackNumber = bbMatch[1]
      }
      if (!refiningRecord) {
        refiningRecord = await prisma.metalRefining.findFirst({
          where: { companyId, notes: { contains: meltingNumber } },
        })
        if (refiningRecord) refiningNumber = refiningRecord.refiningNumber
      }
    }

    let buybackRecord = null
    if (buybackNumber) {
      buybackRecord = await prisma.oldGoldBuyback.findFirst({
        where: { companyId, buybackNumber },
        include: {
          customer: { select: { id: true, firstName: true, lastName: true, mobile: true } },
        },
      })
      if (!meltingRecord) {
        meltingRecord = await prisma.metalMelting.findFirst({
          where: { companyId, notes: { contains: buybackNumber } },
        })
        if (meltingRecord) meltingNumber = meltingRecord.meltingNumber
      }
      if (!refiningRecord && meltingNumber) {
        refiningRecord = await prisma.metalRefining.findFirst({
          where: { companyId, notes: { contains: meltingNumber } },
        })
        if (refiningRecord) refiningNumber = refiningRecord.refiningNumber
      }
    }

    const scrapItem = buybackNumber
      ? await prisma.inventoryItem.findFirst({
          where: { companyId, itemCode: `SCRAP-${buybackNumber}` },
          include: { warehouse: { select: { name: true } } },
        })
      : null

    const moltenBar = meltingNumber
      ? await prisma.inventoryItem.findFirst({
          where: { companyId, itemCode: `BAR-CODE-${meltingNumber}` },
          include: { warehouse: { select: { name: true } } },
        })
      : null

    const refinedBullion = refiningNumber
      ? await prisma.inventoryItem.findFirst({
          where: {
            companyId,
            OR: [
              { itemCode: `REF-CODE-${refiningNumber}` },
              { itemCode: { startsWith: `${refiningNumber}-RET-` } },
            ],
          },
          include: { warehouse: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
        })
      : null

    const stages: OldGoldTraceabilityNode[] = []

    if (buybackRecord) {
      stages.push({
        stage: 'BUYBACK',
        title: 'Old Gold Customer Buyback',
        referenceNumber: buybackRecord.buybackNumber,
        status: 'RECORDED',
        date: buybackRecord.createdAt,
        grossWeight: Number(buybackRecord.grossWeight),
        netWeight: Number(buybackRecord.netWeight),
        purity: buybackRecord.purity,
        fineWeight: Number(buybackRecord.fineWeight),
        customer: buybackRecord.customer ? {
          id: buybackRecord.customer.id,
          name: `${buybackRecord.customer.firstName || ''} ${buybackRecord.customer.lastName || ''}`.trim(),
          phone: buybackRecord.customer.mobile,
        } : undefined,
        details: {
          itemDescription: buybackRecord.itemDescription,
          ratePerGram: Number(buybackRecord.ratePerGram),
          assessedValue: Number(buybackRecord.assessedValue),
          finalPayableValue: Number(buybackRecord.finalPayableValue),
          paymentStatus: buybackRecord.paymentStatus,
        },
      })
    }

    if (scrapItem) {
      const scrapMeta = (scrapItem.metadata && typeof scrapItem.metadata === 'object' ? scrapItem.metadata : {}) as Record<string, any>
      const displayGross = Number(scrapItem.grossWeight) > 0 ? Number(scrapItem.grossWeight) : Number(scrapMeta.preMeltGrossWeight ?? scrapItem.grossWeight)
      const displayNet = Number(scrapItem.netWeight) > 0 ? Number(scrapItem.netWeight) : Number(scrapMeta.preMeltNetWeight ?? scrapItem.netWeight)
      const displayFine = Number(scrapItem.fineWeight) > 0 ? Number(scrapItem.fineWeight) : Number(scrapMeta.preMeltFineWeight ?? scrapItem.fineWeight)
      stages.push({
        stage: 'SCRAP_INVENTORY',
        title: 'Old Gold Scrap Intake',
        referenceNumber: scrapItem.itemCode,
        status: scrapItem.status === 'IN_STOCK' ? 'READY_FOR_MELTING' : scrapItem.status === 'MELTED' ? 'MELTED' : scrapItem.status,
        date: scrapItem.createdAt,
        grossWeight: displayGross,
        netWeight: displayNet,
        purity: scrapItem.purity || '22K',
        fineWeight: displayFine,
        warehouseOrLocation: scrapItem.warehouse?.name || 'Main Vault',
      })
    }

    if (meltingRecord) {
      stages.push({
        stage: 'MELTING',
        title: 'Melting & Recovery Batch',
        referenceNumber: meltingRecord.meltingNumber,
        status: meltingRecord.status,
        date: meltingRecord.createdAt,
        grossWeight: Number(meltingRecord.outputGrossWeight),
        netWeight: Number(meltingRecord.outputNetWeight),
        purity: meltingRecord.outputPurity,
        fineWeight: Number(meltingRecord.outputFineWeight),
        operatorOrVendor: meltingRecord.operatorName || 'Workshop Melter',
        details: {
          inputNetWeight: Number(meltingRecord.inputNetWeight),
          inputPurity: meltingRecord.inputPurity,
          recoveryPercentage: Number(meltingRecord.recoveryPercentage),
          meltingLossWeight: Number(meltingRecord.meltingLossWeight),
        },
      })
    }

    if (moltenBar) {
      stages.push({
        stage: 'MOLTEN_BAR',
        title: 'Recovered Molten Bar',
        referenceNumber: moltenBar.itemCode,
        status: moltenBar.status === 'IN_STOCK' ? 'READY_FOR_REFINING' : moltenBar.status === 'REFINED' ? 'REFINED' : moltenBar.status,
        date: moltenBar.createdAt,
        grossWeight: Number(moltenBar.grossWeight),
        netWeight: Number(moltenBar.netWeight),
        purity: moltenBar.purity || '24K',
        fineWeight: Number(moltenBar.fineWeight),
        warehouseOrLocation: moltenBar.warehouse?.name || 'Main Vault',
      })
    }

    if (refiningRecord) {
      stages.push({
        stage: 'REFINING',
        title: 'Refining Operations Lot',
        referenceNumber: refiningRecord.refiningNumber,
        status: refiningRecord.status,
        date: refiningRecord.createdAt,
        grossWeight: Number(refiningRecord.outputGrossWeight),
        netWeight: Number(refiningRecord.outputNetWeight),
        purity: refiningRecord.targetPurity,
        fineWeight: Number(refiningRecord.outputFineWeight),
        operatorOrVendor: refiningRecord.refinerVendorName || 'Standard Refinery',
        details: {
          inputNetWeight: Number(refiningRecord.inputNetWeight),
          inputPurity: refiningRecord.inputPurity,
          recoveryPercentage: Number(refiningRecord.recoveryPercentage),
          refiningLossWeight: Number(refiningRecord.refiningLossWeight),
        },
      })
    }

    if (refinedBullion) {
      stages.push({
        stage: 'REFINED_BULLION',
        title: 'Fine Bullion Stock (Vault)',
        referenceNumber: refinedBullion.itemCode,
        status: refinedBullion.status,
        date: refinedBullion.createdAt,
        grossWeight: Number(refinedBullion.grossWeight),
        netWeight: Number(refinedBullion.netWeight),
        purity: refinedBullion.purity || '24K',
        fineWeight: Number(refinedBullion.fineWeight),
        warehouseOrLocation: refinedBullion.warehouse?.name || 'Main Vault',
      })
    }

    let currentStage = 'BUYBACK'
    if (refinedBullion) currentStage = 'REFINED_BULLION_IN_VAULT'
    else if (refiningRecord) currentStage = 'REFINING_COMPLETED'
    else if (moltenBar && moltenBar.status === 'IN_STOCK') currentStage = 'READY_FOR_REFINING'
    else if (meltingRecord) currentStage = 'MELTING_COMPLETED'
    else if (scrapItem && scrapItem.status === 'IN_STOCK') currentStage = 'READY_FOR_MELTING'

    const inBuybackNet = buybackRecord ? Number(buybackRecord.netWeight) : 0
    const inBuybackFine = buybackRecord ? Number(buybackRecord.fineWeight) : 0
    const recMeltNet = meltingRecord ? Number(meltingRecord.outputNetWeight) : inBuybackNet
    const recMeltFine = meltingRecord ? Number(meltingRecord.outputFineWeight) : inBuybackFine
    const finalRefNet = refiningRecord ? Number(refiningRecord.outputNetWeight) : recMeltNet
    const finalRefFine = refiningRecord ? Number(refiningRecord.outputFineWeight) : recMeltFine

    const totalWeightDiff = inBuybackNet > 0 ? Number((inBuybackNet - finalRefNet).toFixed(4)) : 0
    const totalFineDiff = inBuybackFine > 0 ? Number((inBuybackFine - finalRefFine).toFixed(4)) : 0
    const overallRecovery = inBuybackFine > 0 ? Number(((finalRefFine / inBuybackFine) * 100).toFixed(2)) : 100

    const isFlagged = totalFineDiff < 0 || overallRecovery > 102
    const flagReason = isFlagged
      ? `Fine gold output (${finalRefFine}g) exceeds input fine gold (${inBuybackFine}g). Requires supervisory assay audit.`
      : undefined

    return {
      buybackNumber,
      meltingNumber,
      refiningNumber,
      currentStage,
      stages,
      reconciliation: {
        inputBuybackNetWeight: inBuybackNet,
        inputBuybackFineWeight: inBuybackFine,
        recoveredMeltNetWeight: recMeltNet,
        recoveredMeltFineWeight: recMeltFine,
        finalRefinedNetWeight: finalRefNet,
        finalRefinedFineWeight: finalRefFine,
        totalWeightDifference: totalWeightDiff,
        totalFineGoldDifference: totalFineDiff,
        overallRecoveryPercent: overallRecovery,
        isFlaggedForAudit: isFlagged,
        flagReason,
      },
    }
  }

  // ─── Metal Ledger & Stock Reports ─────────────────────────────────────────
  async getMetalLedger(scope: Prisma.MetalLedgerReferenceWhereInput) {
    const entries = await prisma.metalLedgerReference.findMany({
      where: scope,
      include: {
        warehouse: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    })

    if (entries.length === 0) return entries

    const receiptIds = collectRefIds(entries, ['METAL_RECEIPT'])
    const issueIds = collectRefIds(entries, ['METAL_ISSUE'])
    const meltingIds = collectRefIds(entries, ['STOCK_MELTING', 'METAL_MELTING'])
    const refiningIds = collectRefIds(entries, [
      'STOCK_REFINING',
      'METAL_REFINING',
      'METAL_REFINING_DISPATCH',
      'METAL_REFINING_TRANSIT',
      'METAL_REFINING_RETURN',
      'METAL_REFINING_CLOSURE',
      'METAL_REFINING_CANCEL',
    ])
    const buybackIds = collectRefIds(entries, ['OLD_GOLD_BUYBACK'])
    const exchangeIds = collectRefIds(entries, ['JEWELLERY_EXCHANGE'])
    const moIds = collectRefIds(entries, ['MANUFACTURING_ORDER'])

    const [receipts, issues, meltings, refinings, buybacks, exchanges, orders] = await Promise.all([
      receiptIds.length > 0
        ? prisma.metalReceipt.findMany({
            where: { id: { in: receiptIds } },
            select: { id: true, receiptNumber: true, notes: true, supplier: { select: { name: true } } },
          })
        : Promise.resolve([]),
      issueIds.length > 0
        ? prisma.metalIssue.findMany({
            where: { id: { in: issueIds } },
            select: { id: true, issueNumber: true, destination: true, recipientName: true, purpose: true, notes: true },
          })
        : Promise.resolve([]),
      meltingIds.length > 0
        ? prisma.metalMelting.findMany({
            where: { id: { in: meltingIds } },
            select: {
              id: true,
              meltingNumber: true,
              inputPurity: true,
              outputPurity: true,
              inputFineWeight: true,
              recoveryPercentage: true,
              operatorName: true,
              notes: true,
            },
          })
        : Promise.resolve([]),
      refiningIds.length > 0
        ? prisma.metalRefining.findMany({
            where: { id: { in: refiningIds } },
            select: {
              id: true,
              refiningNumber: true,
              inputPurity: true,
              targetPurity: true,
              inputFineWeight: true,
              recoveryPercentage: true,
              refinerVendorName: true,
              notes: true,
            },
          })
        : Promise.resolve([]),
      buybackIds.length > 0
        ? prisma.oldGoldBuyback.findMany({
            where: { id: { in: buybackIds } },
            select: {
              id: true,
              buybackNumber: true,
              customer: { select: { firstName: true, lastName: true } },
            },
          })
        : Promise.resolve([]),
      exchangeIds.length > 0
        ? prisma.jewelleryExchange.findMany({
            where: { id: { in: exchangeIds } },
            select: {
              id: true,
              exchangeNumber: true,
              customer: { select: { firstName: true, lastName: true } },
            },
          })
        : Promise.resolve([]),
      moIds.length > 0
        ? prisma.manufacturingOrder.findMany({
            where: { id: { in: moIds } },
            select: { id: true, orderNumber: true },
          })
        : Promise.resolve([]),
    ])

    // Resolve operator CUIDs stored on historical melting rows to readable user names
    const possibleUserIds = Array.from(
      new Set(
        meltings
          .map((m) => m.operatorName)
          .filter((op): op is string => Boolean(op && /^c[a-z0-9]{20,}$/i.test(op)))
      )
    )
    const operatorUsers = possibleUserIds.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: possibleUserIds } },
          select: { id: true, name: true },
        })
      : []

    const receiptMap = new Map(receipts.map((r) => [r.id, r]))
    const issueMap = new Map(issues.map((i) => [i.id, i]))
    const meltingMap = new Map(meltings.map((m) => [m.id, m]))
    const refiningMap = new Map(refinings.map((r) => [r.id, r]))
    const buybackMap = new Map(buybacks.map((b) => [b.id, b]))
    const exchangeMap = new Map(exchanges.map((x) => [x.id, x]))
    const orderMap = new Map(orders.map((o) => [o.id, o]))
    const userMap = new Map(operatorUsers.map((u) => [u.id, u.name]))

    return entries.map((entry) => {
      const refType = entry.referenceType || ''
      const refId = entry.referenceId || ''
      const inputPurityTag = entry.notes?.match(/\[INPUT_PURITY:([^\]]+)\]/)?.[1]?.trim() || null
      const outputPurityTag = entry.notes?.match(/\[OUTPUT_PURITY:([^\]]+)\]/)?.[1]?.trim() || null
      const returnerTag = entry.notes?.match(/\[RETURNER:([^\]]+)\]/)?.[1]?.trim() || null
      const retNoTag = entry.notes?.match(/\[RET_NO:([^\]]+)\]/)?.[1]?.trim() || null
      const trfNoTag = entry.notes?.match(/\[TRANSFER_NO:([^\]]+)\]/)?.[1]?.trim() || null

      let referenceNumber: string | null = null
      let inputPurity: string | null = inputPurityTag
      let outputPurity: string | null = outputPurityTag || entry.purity
      let inputFineWeight: string | null = null
      let recoveryPercentage: string | null = null
      let counterparty: string | null = returnerTag
      let linkedNotes: string | null = null

      if (refType === 'METAL_RECEIPT' && refId) {
        const rec = receiptMap.get(refId)
        referenceNumber = rec?.receiptNumber || null
        counterparty = rec?.supplier?.name || null
        linkedNotes = rec?.notes || null
      } else if (refType === 'METAL_ISSUE' && refId) {
        const iss = issueMap.get(refId)
        referenceNumber = iss?.issueNumber || null
        counterparty = [iss?.destination, iss?.recipientName].filter(Boolean).join(' · ') || null
        linkedNotes = iss?.purpose || iss?.notes || null
      } else if ((refType === 'STOCK_MELTING' || refType === 'METAL_MELTING') && refId) {
        const melt = meltingMap.get(refId)
        referenceNumber = melt?.meltingNumber || null
        inputPurity = melt?.inputPurity || inputPurity
        outputPurity = melt?.outputPurity || outputPurity
        inputFineWeight = melt?.inputFineWeight ? melt.inputFineWeight.toString() : null
        recoveryPercentage = melt?.recoveryPercentage ? melt.recoveryPercentage.toString() : null
        const opRaw = melt?.operatorName || null
        counterparty = (opRaw && userMap.get(opRaw)) || opRaw
        linkedNotes = melt?.notes || null
      } else if (refId && (refType === 'STOCK_REFINING' || refType.startsWith('METAL_REFINING'))) {
        const ref = refiningMap.get(refId)
        referenceNumber = ref?.refiningNumber || null
        inputPurity = ref?.inputPurity || inputPurity
        outputPurity =
          refType === 'METAL_REFINING_RETURN'
            ? (outputPurityTag || entry.purity || ref?.targetPurity || outputPurity)
            : refType === 'STOCK_REFINING' || refType === 'METAL_REFINING'
            ? (ref?.targetPurity || outputPurity)
            : (entry.purity || outputPurity)
        inputFineWeight = ref?.inputFineWeight ? ref.inputFineWeight.toString() : null
        recoveryPercentage = ref?.recoveryPercentage ? ref.recoveryPercentage.toString() : null
        counterparty = ref?.refinerVendorName || null
        linkedNotes = ref?.notes || null
      } else if (refType === 'OLD_GOLD_BUYBACK' && refId) {
        const bb = buybackMap.get(refId)
        referenceNumber = bb?.buybackNumber || null
        counterparty = bb?.customer ? `${bb.customer.firstName} ${bb.customer.lastName}`.trim() : null
      } else if (refType === 'JEWELLERY_EXCHANGE' && refId) {
        const exc = exchangeMap.get(refId)
        referenceNumber = exc?.exchangeNumber || null
        counterparty = exc?.customer ? `${exc.customer.firstName} ${exc.customer.lastName}`.trim() : null
      } else if (refType === 'MANUFACTURING_ORDER' && refId) {
        const ord = orderMap.get(refId)
        referenceNumber = ord?.orderNumber || null
      }

      if (!referenceNumber) {
        referenceNumber =
          retNoTag ||
          trfNoTag ||
          (refId && !/^c[a-z0-9]{20,}$/i.test(refId) ? refId : null)
      }

      const cleanNotes =
        stripInternalLedgerTags(entry.notes) ||
        stripInternalLedgerTags(linkedNotes) ||
        null

      return {
        ...entry,
        referenceNumber,
        inputPurity,
        outputPurity,
        inputFineWeight,
        recoveryPercentage,
        counterparty,
        cleanNotes,
      }
    })
  }

  async getMetalStockSummary(companyId: string, branchId?: string, warehouseId?: string): Promise<MetalStockSummary> {
    const where: Prisma.InventoryItemWhereInput = {
      companyId,
      status: 'IN_STOCK',
      itemType: {
        in: [
          'GOLD_BULLION',
          'SILVER_BULLION',
          'PLATINUM_BULLION',
          'RAW_MATERIAL',
          'GOLD',
          'SILVER',
          'PLATINUM',
          'BULLION',
        ],
      },
      ...(branchId ? { branchId } : {}),
      ...(warehouseId ? { warehouseId } : {}),
    }

    const items = await prisma.inventoryItem.findMany({
      where,
      select: {
        id: true,
        sku: true,
        itemCode: true,
        name: true,
        itemType: true,
        purity: true,
        grossWeight: true,
        netWeight: true,
        fineWeight: true,
        costPrice: true,
        warehouseId: true,
      },
    })

    let totalGrossWeight = new Prisma.Decimal(0)
    let totalNetWeight = new Prisma.Decimal(0)
    let totalFineWeight = new Prisma.Decimal(0)
    let totalValuation = new Prisma.Decimal(0)

    const commodityTotals: Record<'GOLD' | 'SILVER' | 'PLATINUM', {
      itemCount: number
      gross: Prisma.Decimal
      net: Prisma.Decimal
      fine: Prisma.Decimal
      val: Prisma.Decimal
    }> = {
      GOLD: { itemCount: 0, gross: new Prisma.Decimal(0), net: new Prisma.Decimal(0), fine: new Prisma.Decimal(0), val: new Prisma.Decimal(0) },
      SILVER: { itemCount: 0, gross: new Prisma.Decimal(0), net: new Prisma.Decimal(0), fine: new Prisma.Decimal(0), val: new Prisma.Decimal(0) },
      PLATINUM: { itemCount: 0, gross: new Prisma.Decimal(0), net: new Prisma.Decimal(0), fine: new Prisma.Decimal(0), val: new Prisma.Decimal(0) },
    }

    const purityMap = new Map<string, {
      metalType: string
      purity: string
      itemCount: number
      gross: Prisma.Decimal
      net: Prisma.Decimal
      fine: Prisma.Decimal
      val: Prisma.Decimal
    }>()

    for (const item of items) {
      const gross = new Prisma.Decimal(item.grossWeight || 0)
      const net = new Prisma.Decimal(item.netWeight || 0)
      const fine = new Prisma.Decimal(item.fineWeight || 0)
      const val = net.mul(item.costPrice || 0)

      totalGrossWeight = totalGrossWeight.add(gross)
      totalNetWeight = totalNetWeight.add(net)
      totalFineWeight = totalFineWeight.add(fine)
      totalValuation = totalValuation.add(val)

      const metal = item.itemType.startsWith('SILVER') || item.purity === '925' || (item.name && item.name.toUpperCase().includes('SILVER'))
        ? 'SILVER'
        : item.itemType.startsWith('PLATINUM') || item.purity === '950' || (item.name && item.name.toUpperCase().includes('PLATINUM'))
        ? 'PLATINUM'
        : 'GOLD'

      commodityTotals[metal].itemCount += 1
      commodityTotals[metal].gross = commodityTotals[metal].gross.add(gross)
      commodityTotals[metal].net = commodityTotals[metal].net.add(net)
      commodityTotals[metal].fine = commodityTotals[metal].fine.add(fine)
      commodityTotals[metal].val = commodityTotals[metal].val.add(val)

      const purityKey = `${metal}:${item.purity || 'STANDARD'}`
      const pEntry = purityMap.get(purityKey) || {
        metalType: metal,
        purity: item.purity || 'STANDARD',
        itemCount: 0,
        gross: new Prisma.Decimal(0),
        net: new Prisma.Decimal(0),
        fine: new Prisma.Decimal(0),
        val: new Prisma.Decimal(0),
      }
      pEntry.itemCount += 1
      pEntry.gross = pEntry.gross.add(gross)
      pEntry.net = pEntry.net.add(net)
      pEntry.fine = pEntry.fine.add(fine)
      pEntry.val = pEntry.val.add(val)
      purityMap.set(purityKey, pEntry)
    }

    const byMetal = {
      GOLD: {
        itemCount: commodityTotals.GOLD.itemCount,
        totalGrossWeight: commodityTotals.GOLD.gross.toNumber(),
        totalNetWeight: commodityTotals.GOLD.net.toNumber(),
        totalFineWeight: commodityTotals.GOLD.fine.toNumber(),
        totalValuation: commodityTotals.GOLD.val.toNumber(),
      },
      SILVER: {
        itemCount: commodityTotals.SILVER.itemCount,
        totalGrossWeight: commodityTotals.SILVER.gross.toNumber(),
        totalNetWeight: commodityTotals.SILVER.net.toNumber(),
        totalFineWeight: commodityTotals.SILVER.fine.toNumber(),
        totalValuation: commodityTotals.SILVER.val.toNumber(),
      },
      PLATINUM: {
        itemCount: commodityTotals.PLATINUM.itemCount,
        totalGrossWeight: commodityTotals.PLATINUM.gross.toNumber(),
        totalNetWeight: commodityTotals.PLATINUM.net.toNumber(),
        totalFineWeight: commodityTotals.PLATINUM.fine.toNumber(),
        totalValuation: commodityTotals.PLATINUM.val.toNumber(),
      },
    }

    const byPurity: MetalStockPuritySummary[] = Array.from(purityMap.values()).map((p) => ({
      metalType: p.metalType,
      purity: p.purity,
      itemCount: p.itemCount,
      grossWeight: p.gross.toNumber(),
      netWeight: p.net.toNumber(),
      fineWeight: p.fine.toNumber(),
      valuation: p.val.toNumber(),
    }))

    return {
      itemCount: items.length,
      totalGrossWeight: totalGrossWeight.toNumber(),
      totalNetWeight: totalNetWeight.toNumber(),
      totalFineWeight: totalFineWeight.toNumber(),
      totalValuation: totalValuation.toNumber(),
      byMetal,
      byPurity,
      items,
    }
  }

  async findReceipts(scope: Prisma.MetalReceiptWhereInput) {
    return prisma.metalReceipt.findMany({
      where: scope,
      include: {
        supplier: { select: { id: true, name: true } },
        warehouse: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findIssues(scope: Prisma.MetalIssueWhereInput) {
    return prisma.metalIssue.findMany({
      where: scope,
      include: {
        sourceWarehouse: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findMeltings(scope: Prisma.MetalMeltingWhereInput) {
    return prisma.metalMelting.findMany({
      where: scope,
      include: {
        warehouse: { select: { id: true, name: true } },
        inputs: true,
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findRefinings(scope: Prisma.MetalRefiningWhereInput) {
    return prisma.metalRefining.findMany({
      where: scope,
      include: {
        warehouse: { select: { id: true, name: true } },
        supplier: { select: { id: true, name: true, phone: true, gstin: true } },
        inputItems: true,
        returns: {
          include: {
            receivingWarehouse: { select: { id: true, name: true } },
            receivingLocation: { select: { id: true, bin: true } },
          },
          orderBy: { actualReturnDate: 'desc' },
        },
        statusLogs: { orderBy: { createdAt: 'desc' } },
        documents: true,
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  // ─── Stock & Ledger Reconciliation ─────────────────────────────────────────
  async reconcileMetalStock(companyId: string, branchId?: string, warehouseId?: string) {
    // 1. Fetch physical bullion and raw material items (excluding finished JEWELLERY which belongs to POS; includes IN_REFINING transit)
    const items = await prisma.inventoryItem.findMany({
      where: {
        companyId,
        status: { in: ['IN_STOCK', 'RESERVED', 'IN_REFINING'] },
        itemType: {
        in: [
          'GOLD_BULLION',
          'SILVER_BULLION',
          'PLATINUM_BULLION',
          'RAW_MATERIAL',
          'GOLD',
          'SILVER',
          'PLATINUM',
          'BULLION',
        ],
      },
        ...(branchId ? { branchId } : {}),
        ...(warehouseId ? { warehouseId } : {}),
      },
      include: {
        warehouse: { select: { id: true, name: true } },
      },
    })

    // 2. Fetch metal ledger entries
    const ledgers = await prisma.metalLedgerReference.findMany({
      where: {
        companyId,
        ...(branchId ? { branchId } : {}),
        ...(warehouseId ? { warehouseId } : {}),
      },
      include: {
        warehouse: { select: { id: true, name: true } },
      },
    })

    // 3. Group physical items
    const physicalMap = new Map<
      string,
      {
        warehouseId: string
        warehouseName: string
        metalType: string
        purity: string
        physicalNetWeight: Prisma.Decimal
        physicalFineWeight: Prisma.Decimal
        itemCount: number
      }
    >()

    for (const item of items) {
      const whId = item.warehouseId || 'NONE'
      const whName = item.warehouse?.name || 'Default Vault'
      const metal = item.itemType.startsWith('SILVER') || item.purity === '925' || (item.name && item.name.toUpperCase().includes('SILVER'))
        ? 'SILVER'
        : item.itemType.startsWith('PLATINUM') || item.purity === '950' || (item.name && item.name.toUpperCase().includes('PLATINUM'))
        ? 'PLATINUM'
        : 'GOLD'
      const purity = item.purity || 'STANDARD'
      const key = `${whId}:${metal}:${purity}`

      const existing = physicalMap.get(key) || {
        warehouseId: whId,
        warehouseName: whName,
        metalType: metal,
        purity,
        physicalNetWeight: new Prisma.Decimal(0),
        physicalFineWeight: new Prisma.Decimal(0),
        itemCount: 0,
      }

      existing.physicalNetWeight = existing.physicalNetWeight.add(item.netWeight || 0)
      existing.physicalFineWeight = existing.physicalFineWeight.add(item.fineWeight || 0)
      existing.itemCount += 1
      physicalMap.set(key, existing)
    }

    // 4. Group ledgers
    const ledgerMap = new Map<
      string,
      {
        warehouseId: string
        warehouseName: string
        metalType: string
        purity: string
        creditWeight: Prisma.Decimal
        debitWeight: Prisma.Decimal
        txCount: number
      }
    >()

    for (const entry of ledgers) {
      const whId = entry.warehouseId || 'NONE'
      const whName = entry.warehouse?.name || 'Default Vault'
      const metal = entry.metalType || 'GOLD'

      const inputPurityMatch = entry.notes?.match(/\[INPUT_PURITY:([^\]]+)\]/)
      const outputPurityMatch = entry.notes?.match(/\[OUTPUT_PURITY:([^\]]+)\]/)

      const inputPurity: string = (inputPurityMatch?.[1] || entry.purity || 'STANDARD').trim()
      const outputPurity: string = (outputPurityMatch?.[1] || entry.purity || 'STANDARD').trim()

      if ((entry.transactionType === 'MELTING' || entry.transactionType === 'REFINING') && inputPurity !== outputPurity) {
        // Attribute input consumption debit to inputPurity
        if (entry.debitWeight && new Prisma.Decimal(entry.debitWeight).gt(0)) {
          const inKey = `${whId}:${metal}:${inputPurity}`
          const existingIn = ledgerMap.get(inKey) || {
            warehouseId: whId,
            warehouseName: whName,
            metalType: metal,
            purity: inputPurity,
            creditWeight: new Prisma.Decimal(0),
            debitWeight: new Prisma.Decimal(0),
            txCount: 0,
          }
          existingIn.debitWeight = existingIn.debitWeight.add(entry.debitWeight)
          existingIn.txCount += 1
          ledgerMap.set(inKey, existingIn)
        }

        // Attribute recovered ingot credit to outputPurity
        if (entry.creditWeight && new Prisma.Decimal(entry.creditWeight).gt(0)) {
          const outKey = `${whId}:${metal}:${outputPurity}`
          const existingOut = ledgerMap.get(outKey) || {
            warehouseId: whId,
            warehouseName: whName,
            metalType: metal,
            purity: outputPurity,
            creditWeight: new Prisma.Decimal(0),
            debitWeight: new Prisma.Decimal(0),
            txCount: 0,
          }
          existingOut.creditWeight = existingOut.creditWeight.add(entry.creditWeight)
          existingOut.txCount += 1
          ledgerMap.set(outKey, existingOut)
        }
      } else {
        const key = `${whId}:${metal}:${outputPurity}`
        const existing = ledgerMap.get(key) || {
          warehouseId: whId,
          warehouseName: whName,
          metalType: metal,
          purity: outputPurity,
          creditWeight: new Prisma.Decimal(0),
          debitWeight: new Prisma.Decimal(0),
          txCount: 0,
        }

        existing.creditWeight = existing.creditWeight.add(entry.creditWeight || 0)
        existing.debitWeight = existing.debitWeight.add(entry.debitWeight || 0)
        existing.txCount += 1
        ledgerMap.set(key, existing)
      }
    }

    // 5. Build reconciliation summary
    const allKeys = new Set([...physicalMap.keys(), ...ledgerMap.keys()])
    const breakdown = []
    let hasDiscrepancy = false
    const anomalies: string[] = []

    let totalPhysicalNet = new Prisma.Decimal(0)
    let totalPhysicalFine = new Prisma.Decimal(0)
    let totalLedgerNet = new Prisma.Decimal(0)

    for (const key of allKeys) {
      const phys = physicalMap.get(key)
      const led = ledgerMap.get(key)

      const whId = phys?.warehouseId || led?.warehouseId || 'NONE'
      const whName = phys?.warehouseName || led?.warehouseName || 'Default Vault'
      const metal = phys?.metalType || led?.metalType || 'GOLD'
      const purity = phys?.purity || led?.purity || 'STANDARD'

      const physicalNet = phys?.physicalNetWeight || new Prisma.Decimal(0)
      const physicalFine = phys?.physicalFineWeight || new Prisma.Decimal(0)
      const ledgerNet = led ? led.creditWeight.sub(led.debitWeight) : new Prisma.Decimal(0)

      totalPhysicalNet = totalPhysicalNet.add(physicalNet)
      totalPhysicalFine = totalPhysicalFine.add(physicalFine)
      totalLedgerNet = totalLedgerNet.add(ledgerNet)

      const diff = physicalNet.sub(ledgerNet)
      const isBalanced = diff.abs().lte(new Prisma.Decimal('0.005'))

      if (!isBalanced) {
        hasDiscrepancy = true
        anomalies.push(
          `Discrepancy in ${whName} for ${metal} (${purity}): Physical = ${physicalNet.toFixed(4)}g vs Ledger = ${ledgerNet.toFixed(4)}g (Diff: ${diff.toFixed(4)}g)`
        )
      }

      if (physicalNet.lt(0) || ledgerNet.lt(0)) {
        anomalies.push(`Negative stock detected in ${whName} for ${metal} (${purity})`)
      }

      breakdown.push({
        warehouseId: whId,
        warehouseName: whName,
        metalType: metal,
        purity,
        physicalNetWeight: physicalNet.toNumber(),
        physicalFineWeight: physicalFine.toNumber(),
        ledgerNetBalance: ledgerNet.toNumber(),
        discrepancy: diff.toNumber(),
        status: isBalanced ? ('BALANCED' as const) : ('DISCREPANCY' as const),
      })
    }

    return {
      isBalanced: !hasDiscrepancy,
      totalPhysicalNetWeight: totalPhysicalNet.toNumber(),
      totalPhysicalFineWeight: totalPhysicalFine.toNumber(),
      totalLedgerNetBalance: totalLedgerNet.toNumber(),
      netDiscrepancy: totalPhysicalNet.sub(totalLedgerNet).toNumber(),
      breakdown,
      anomalies,
      reconciledAt: new Date(),
    }
  }
}

export const metalsRepository = new MetalsRepository()
