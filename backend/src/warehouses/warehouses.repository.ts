import { prisma } from '../lib/prisma'
import type {
  CreateWarehouseDto,
  UpdateWarehouseDto,
  CreateWarehouseLocationDto,
  UpdateWarehouseLocationDto,
  CreateBarcodeBinDto,
  MoveStockLocationDto,
  BulkAssignStockLocationDto,
  WarehouseRecord,
  WarehouseLocationRecord,
  BinDetailRecord,
  BinMovementHistoryRecord,
} from './warehouses.types'
import { Prisma } from '@prisma/client'
import { NotFoundError, ConflictError, BadRequestError, ForbiddenError } from '../common/errors/app-error'

export interface BinOperationAuthContext {
  companyIds?: string[]
  warehouseScope?: Prisma.WarehouseWhereInput
  inventoryScope?: Prisma.InventoryItemWhereInput
  assertBranchAuthorized?: (companyId: string, branchId: string | null | undefined, actionLabel?: string) => void
  userId?: string
  actorLabel?: string
}

function buildCompanyFilter(companyIds?: string[]): { companyId: string | { in: string[] } } | undefined {
  if (!companyIds || companyIds.length === 0) return undefined
  if (companyIds.length === 1) {
    const only = companyIds[0]
    return only ? { companyId: only } : undefined
  }
  return { companyId: { in: companyIds } }
}

function buildWarehouseScopeFilter(scopeOrCompany?: string | BinOperationAuthContext): Prisma.WarehouseWhereInput | undefined {
  if (!scopeOrCompany) return undefined
  if (typeof scopeOrCompany === 'string') {
    return { companyId: scopeOrCompany }
  }
  if (scopeOrCompany.warehouseScope) {
    return scopeOrCompany.warehouseScope
  }
  return buildCompanyFilter(scopeOrCompany.companyIds)
}

function buildInventoryScopeFilter(scopeOrCompany?: string | BinOperationAuthContext): Prisma.InventoryItemWhereInput | undefined {
  if (!scopeOrCompany) return undefined
  if (typeof scopeOrCompany === 'string') {
    return { companyId: scopeOrCompany }
  }
  if (scopeOrCompany.inventoryScope) {
    return scopeOrCompany.inventoryScope
  }
  return buildCompanyFilter(scopeOrCompany.companyIds)
}

async function recordVaultSecurityAudit(
  tx: Prisma.TransactionClient,
  params: {
    action: string
    userId?: string | null
    actorLabel?: string | null
    targetType: string
    targetId: string
    details: Record<string, unknown>
  }
) {
  let validUserId: string | null = null
  let actor = params.actorLabel || params.userId || 'SYSTEM'
  if (params.userId) {
    const existingUser = await tx.user.findUnique({
      where: { id: params.userId },
      select: { id: true, name: true, email: true },
    })
    if (existingUser) {
      validUserId = existingUser.id
      actor = existingUser.name || existingUser.email || actor
    }
  }
  await tx.securityAuditEvent.create({
    data: {
      userId: validUserId,
      action: params.action,
      actor,
      targetType: params.targetType,
      targetId: params.targetId,
      details: params.details as Prisma.InputJsonValue,
    },
  })
}

const warehouseInclude = {
  company: { select: { id: true, name: true } },
  branch: { select: { id: true, name: true } },
  locations: true,
  _count: { select: { inventoryItems: true, stockBalances: true } },
} satisfies Prisma.WarehouseInclude

const locationWarehouseSelect = {
  warehouse: { select: { id: true, name: true, companyId: true, branchId: true } },
} as const

export class WarehousesRepository {
  async findMany(whereScope: Prisma.WarehouseWhereInput): Promise<WarehouseRecord[]> {
    return prisma.warehouse.findMany({
      where: whereScope,
      include: warehouseInclude,
      orderBy: { name: 'asc' },
    })
  }

  async findById(id: string, whereScope: Prisma.WarehouseWhereInput = {}): Promise<WarehouseRecord | null> {
    return prisma.warehouse.findFirst({
      where: { id, ...whereScope },
      include: warehouseInclude,
    })
  }

  async create(dto: CreateWarehouseDto): Promise<WarehouseRecord> {
    const trimmedName = dto.name.trim()
    const existing = await prisma.warehouse.findFirst({
      where: {
        companyId: dto.companyId,
        branchId: dto.branchId || null,
        name: { equals: trimmedName, mode: 'insensitive' },
      },
      include: warehouseInclude,
    })

    if (existing) {
      if (existing.status !== 'ACTIVE' && (dto.status || 'ACTIVE') === 'ACTIVE') {
        return prisma.warehouse.update({
          where: { id: existing.id },
          data: { status: 'ACTIVE' },
          include: warehouseInclude,
        })
      }
      return existing
    }

    return prisma.warehouse.create({
      data: {
        name: trimmedName,
        description: dto.description?.trim() || null,
        address: dto.address?.trim() || null,
        city: dto.city?.trim() || null,
        state: dto.state?.trim() || null,
        status: dto.status || 'ACTIVE',
        companyId: dto.companyId,
        branchId: dto.branchId || null,
      },
      include: warehouseInclude,
    })
  }

  async update(id: string, dto: UpdateWarehouseDto, whereScope: Prisma.WarehouseWhereInput = {}): Promise<WarehouseRecord> {
    const existing = await this.findById(id, whereScope)
    if (!existing) {
      throw new Error('NOT_FOUND')
    }

    return prisma.warehouse.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.address !== undefined ? { address: dto.address?.trim() || null } : {}),
        ...(dto.city !== undefined ? { city: dto.city?.trim() || null } : {}),
        ...(dto.state !== undefined ? { state: dto.state?.trim() || null } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.branchId !== undefined ? { branchId: dto.branchId || null } : {}),
      },
      include: {
        company: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        locations: true,
        _count: { select: { inventoryItems: true, stockBalances: true } },
      },
    })
  }

  // ─── Locations / Bins ──────────────────────────────────────────────────────
  async findLocations(warehouseId: string): Promise<WarehouseLocationRecord[]> {
    return prisma.warehouseLocation.findMany({
      where: { warehouseId },
      include: locationWarehouseSelect,
      orderBy: [{ zone: 'asc' }, { bin: 'asc' }],
    })
  }

  async findAllLocations(whereScope: Prisma.WarehouseLocationWhereInput): Promise<any[]> {
    return prisma.warehouseLocation.findMany({
      where: whereScope,
      include: {
        warehouse: {
          select: {
            id: true,
            name: true,
            companyId: true,
            branchId: true,
            branch: { select: { id: true, name: true } },
          },
        },
        _count: {
          select: { inventoryItems: true },
        },
      },
      orderBy: [{ warehouse: { name: 'asc' } }, { zone: 'asc' }, { bin: 'asc' }],
    })
  }

  async findByBarcodeOrCode(identifier: string, scopeOrCompany?: string | BinOperationAuthContext): Promise<BinDetailRecord | null> {
    const trimmed = (identifier || '').trim()
    if (!trimmed) return null

    const warehouseFilter = buildWarehouseScopeFilter(scopeOrCompany)

    return prisma.warehouseLocation.findFirst({
      where: {
        AND: [
          warehouseFilter ? { warehouse: warehouseFilter } : {},
          {
            OR: [
              { barcode: { equals: trimmed, mode: 'insensitive' } },
              { bin: { equals: trimmed, mode: 'insensitive' } },
              { id: trimmed },
            ],
          },
        ],
      },
      include: {
        warehouse: {
          select: {
            id: true,
            name: true,
            description: true,
            address: true,
            city: true,
            state: true,
            companyId: true,
            branchId: true,
            branch: { select: { id: true, name: true } },
          },
        },
        inventoryItems: {
          select: {
            id: true,
            sku: true,
            barcode: true,
            itemCode: true,
            name: true,
            grossWeight: true,
            netWeight: true,
            purity: true,
            quantity: true,
            unit: true,
            sellingPrice: true,
            status: true,
            product: { select: { id: true, name: true, sku: true } },
          },
          orderBy: { name: 'asc' },
        },
        _count: {
          select: { inventoryItems: true },
        },
      },
    })
  }

  async findLocationBarcodeConflict(
    barcode: string,
    excludeId?: string,
    companyId?: string,
    tx: Prisma.TransactionClient | typeof prisma = prisma
  ): Promise<any | null> {
    const trimmed = (barcode || '').trim()
    if (!trimmed) return null

    return tx.warehouseLocation.findFirst({
      where: {
        barcode: { equals: trimmed, mode: 'insensitive' },
        ...(excludeId ? { id: { not: excludeId } } : {}),
        ...(companyId ? { warehouse: { companyId } } : {}),
      },
      include: {
        warehouse: { select: { id: true, name: true, companyId: true } },
      },
    })
  }

  async findProductBarcodeConflict(
    barcode: string,
    companyId?: string,
    tx: Prisma.TransactionClient | typeof prisma = prisma
  ): Promise<any | null> {
    const trimmed = (barcode || '').trim()
    if (!trimmed) return null

    return tx.inventoryItem.findFirst({
      where: {
        ...(companyId ? { companyId } : {}),
        OR: [
          { barcode: { equals: trimmed, mode: 'insensitive' } },
          { sku: { equals: trimmed, mode: 'insensitive' } },
          { itemCode: { equals: trimmed, mode: 'insensitive' } },
        ],
      },
      select: { id: true, name: true, sku: true, barcode: true, itemCode: true },
    })
  }

  private async generateNextUniqueBinCode(
    tx: Prisma.TransactionClient,
    warehouseId: string,
    zone?: string | null
  ): Promise<string> {
    const rawPrefix = zone?.trim().replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase()
    const prefix = rawPrefix || 'BIN'
    const existingBins = await tx.warehouseLocation.findMany({
      where: { warehouseId },
      select: { bin: true },
    })
    const existingSet = new Set(existingBins.map((b) => b.bin.toUpperCase()))

    let maxNum = 100
    for (const existing of existingSet) {
      const match = existing.match(/^([A-Z0-9]+)-(\d+)$/)
      if (match && match[1] === prefix && match[2]) {
        const parsed = parseInt(match[2], 10)
        if (!Number.isNaN(parsed) && parsed >= maxNum) {
          maxNum = parsed
        }
      }
    }

    for (let offset = 1; offset <= 500; offset++) {
      const candidate = `${prefix}-${String(maxNum + offset).padStart(3, '0')}`
      if (!existingSet.has(candidate.toUpperCase())) {
        return candidate
      }
    }

    return `${prefix}-${Date.now().toString().slice(-6)}`
  }

  private async generateNextUniqueBinBarcode(
    tx: Prisma.TransactionClient,
    warehouse: { id: string; name: string; companyId: string },
    binCode: string
  ): Promise<string> {
    const whPrefix = warehouse.name.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase() || 'VLT'
    const binSuffix = binCode.replace(/[^A-Za-z0-9]/g, '').slice(-4).toUpperCase()

    for (let attempt = 0; attempt < 15; attempt++) {
      const entropy = `${Date.now().toString().slice(-4)}${Math.floor(10 + Math.random() * 90)}`
      const candidate = `BIN-${whPrefix}-${binSuffix}-${entropy}`
      const binConflict = await this.findLocationBarcodeConflict(candidate, undefined, warehouse.companyId, tx)
      if (binConflict) continue
      const prodConflict = await this.findProductBarcodeConflict(candidate, warehouse.companyId, tx)
      if (!prodConflict) return candidate
    }
    return `BIN-${whPrefix}-${Date.now()}`
  }

  async createLocation(
    dto: CreateWarehouseLocationDto,
    auth?: BinOperationAuthContext
  ): Promise<WarehouseLocationRecord> {
    return prisma.$transaction(async (tx) => {
      const warehouse = await tx.warehouse.findUnique({
        where: { id: dto.warehouseId },
        select: { id: true, name: true, companyId: true, branchId: true },
      })
      if (!warehouse) {
        throw new NotFoundError(`Warehouse with ID '${dto.warehouseId}' was not found.`)
      }
      if (auth?.assertBranchAuthorized) {
        auth.assertBranchAuthorized(warehouse.companyId, warehouse.branchId, 'create bin in this warehouse')
      }

      if (dto.barcode?.trim()) {
        const conflict = await this.findLocationBarcodeConflict(dto.barcode.trim(), undefined, warehouse.companyId, tx)
        if (conflict) {
          throw new ConflictError(
            `Barcode '${dto.barcode.trim()}' is already assigned to bin '${conflict.bin}' in warehouse '${conflict.warehouse.name}'.`
          )
        }
        const prodConflict = await this.findProductBarcodeConflict(dto.barcode.trim(), warehouse.companyId, tx)
        if (prodConflict) {
          throw new ConflictError(
            `Barcode '${dto.barcode.trim()}' belongs to product '${prodConflict.name}' (${prodConflict.sku}). Bin and product barcodes must be separate.`
          )
        }
      }

      const existingBin = await tx.warehouseLocation.findFirst({
        where: {
          warehouseId: dto.warehouseId,
          bin: { equals: dto.bin.trim(), mode: 'insensitive' },
        },
      })
      if (existingBin) {
        throw new ConflictError(`Bin code '${dto.bin.trim()}' already exists in this warehouse.`)
      }

      try {
        const created = await tx.warehouseLocation.create({
          data: {
            warehouseId: dto.warehouseId,
            zone: dto.zone?.trim().toUpperCase() || null,
            rack: dto.rack?.trim().toUpperCase() || null,
            bin: dto.bin.trim().toUpperCase(),
            barcode: dto.barcode?.trim() || null,
            description: dto.description?.trim() || null,
            status: dto.status || 'ACTIVE',
          },
          include: locationWarehouseSelect,
        })

        await recordVaultSecurityAudit(tx, {
          action: 'VAULT_BIN_CREATED',
          userId: auth?.userId ?? null,
          actorLabel: auth?.actorLabel ?? null,
          targetType: 'WarehouseLocation',
          targetId: created.id,
          details: {
            warehouseId: created.warehouseId,
            bin: created.bin,
            barcode: created.barcode,
            zone: created.zone,
            rack: created.rack,
          },
        })

        return created
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw new ConflictError(`Bin code '${dto.bin.trim()}' already exists in this warehouse.`)
        }
        throw err
      }
    })
  }

  async createBarcodeBin(dto: CreateBarcodeBinDto, scopeOrCompany?: string | BinOperationAuthContext): Promise<BinDetailRecord> {
    const auth: BinOperationAuthContext =
      typeof scopeOrCompany === 'string'
        ? { companyIds: [scopeOrCompany] }
        : scopeOrCompany || {}

    return prisma.$transaction(async (tx) => {
      const warehouseScope = buildWarehouseScopeFilter(scopeOrCompany)
      const warehouse = await tx.warehouse.findFirst({
        where: {
          id: dto.warehouseId,
          ...(warehouseScope || {}),
        },
      })
      if (!warehouse) {
        // Check if it actually exists in another branch/company to return 403 Forbidden vs 404 NotFound
        const anyWarehouse = await tx.warehouse.findUnique({
          where: { id: dto.warehouseId },
          select: { id: true, companyId: true, branchId: true },
        })
        if (anyWarehouse) {
          throw new ForbiddenError('You do not have permission to create vault bins in this warehouse.')
        }
        throw new NotFoundError(`Target warehouse with ID '${dto.warehouseId}' was not found.`)
      }

      if (auth.assertBranchAuthorized) {
        auth.assertBranchAuthorized(warehouse.companyId, warehouse.branchId, 'create vault bin')
      }

      // 1. Validate uniqueness for scanned/entered barcode (across bins AND products)
      let resolvedBarcode = dto.barcode?.trim() || null
      if (resolvedBarcode) {
        const conflict = await this.findLocationBarcodeConflict(resolvedBarcode, undefined, warehouse.companyId, tx)
        if (conflict) {
          throw new ConflictError(
            `Barcode '${resolvedBarcode}' is already assigned to bin '${conflict.bin}' in warehouse '${conflict.warehouse.name}'.`
          )
        }
        const prodConflict = await this.findProductBarcodeConflict(resolvedBarcode, warehouse.companyId, tx)
        if (prodConflict) {
          throw new ConflictError(
            `Barcode '${resolvedBarcode}' is registered to jewellery product '${prodConflict.name}' (${prodConflict.sku}). Bin and product barcodes must stay separate.`
          )
        }
      }

      // 2. Validate or auto-generate unique bin code (Bin ID)
      let resolvedBin = dto.bin?.trim().toUpperCase() || ''
      if (resolvedBin) {
        const existing = await tx.warehouseLocation.findFirst({
          where: {
            warehouseId: dto.warehouseId,
            bin: { equals: resolvedBin, mode: 'insensitive' },
          },
        })
        if (existing) {
          throw new ConflictError(`Bin code '${resolvedBin}' already exists in this warehouse.`)
        }
      } else {
        resolvedBin = await this.generateNextUniqueBinCode(tx, dto.warehouseId, dto.zone)
      }

      // 3. Auto-generate barcode if omitted after resolvedBin is known
      if (!resolvedBarcode) {
        resolvedBarcode = await this.generateNextUniqueBinBarcode(tx, warehouse, resolvedBin)
      }

      try {
        const created = await tx.warehouseLocation.create({
          data: {
            warehouseId: dto.warehouseId,
            zone: dto.zone?.trim().toUpperCase() || null,
            rack: dto.rack?.trim().toUpperCase() || null,
            bin: resolvedBin,
            barcode: resolvedBarcode,
            description: dto.description?.trim() || null,
            status: dto.status || 'ACTIVE',
          },
          include: {
            warehouse: {
              select: {
                id: true,
                name: true,
                description: true,
                address: true,
                city: true,
                state: true,
                companyId: true,
                branchId: true,
                branch: { select: { id: true, name: true } },
              },
            },
            inventoryItems: {
              select: {
                id: true,
                sku: true,
                barcode: true,
                itemCode: true,
                name: true,
                grossWeight: true,
                netWeight: true,
                purity: true,
                quantity: true,
                unit: true,
                sellingPrice: true,
                status: true,
                product: { select: { id: true, name: true, sku: true } },
              },
            },
            _count: {
              select: { inventoryItems: true },
            },
          },
        })

        await recordVaultSecurityAudit(tx, {
          action: 'VAULT_BIN_CREATED',
          userId: auth.userId ?? null,
          actorLabel: auth.actorLabel ?? null,
          targetType: 'WarehouseLocation',
          targetId: created.id,
          details: {
            warehouseId: created.warehouseId,
            warehouseName: created.warehouse.name,
            bin: created.bin,
            barcode: created.barcode,
            zone: created.zone,
            rack: created.rack,
          },
        })

        return created as BinDetailRecord
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw new ConflictError(`Bin code '${resolvedBin}' already exists in this warehouse.`)
        }
        throw err
      }
    })
  }

  async updateLocation(
    id: string,
    dto: UpdateWarehouseLocationDto,
    auth?: BinOperationAuthContext
  ): Promise<WarehouseLocationRecord> {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.warehouseLocation.findUnique({
        where: { id },
        include: { warehouse: true },
      })
      if (!existing) {
        throw new NotFoundError(`Location with ID '${id}' was not found.`)
      }

      if (auth?.companyIds && auth.companyIds.length > 0 && !auth.companyIds.includes(existing.warehouse.companyId)) {
        throw new ForbiddenError('Cross-company violation: You do not have permission to update this vault bin.')
      }
      if (auth?.assertBranchAuthorized) {
        auth.assertBranchAuthorized(existing.warehouse.companyId, existing.warehouse.branchId, 'update this vault bin')
      }

      const targetWarehouseId = dto.warehouseId?.trim() || existing.warehouseId
      const isRelocatingWarehouse = targetWarehouseId !== existing.warehouseId

      let targetWarehouse = existing.warehouse
      if (isRelocatingWarehouse) {
        const foundTarget = await tx.warehouse.findUnique({
          where: { id: targetWarehouseId },
        })
        if (!foundTarget) {
          throw new NotFoundError(`Target warehouse with ID '${targetWarehouseId}' was not found.`)
        }
        if (foundTarget.companyId !== existing.warehouse.companyId) {
          throw new ForbiddenError('Cross-company violation: Cannot relocate a vault bin to a warehouse in another company.')
        }
        if (auth?.assertBranchAuthorized) {
          auth.assertBranchAuthorized(foundTarget.companyId, foundTarget.branchId, 'relocate vault bin into this target warehouse')
        }
        if (foundTarget.status !== 'ACTIVE') {
          throw new BadRequestError(`Destination warehouse '${foundTarget.name}' is ${foundTarget.status} and cannot receive relocated bins.`)
        }
        targetWarehouse = foundTarget
      }

      if (dto.barcode?.trim() && dto.barcode.trim().toLowerCase() !== (existing.barcode || '').toLowerCase()) {
        const conflict = await this.findLocationBarcodeConflict(dto.barcode.trim(), id, existing.warehouse.companyId, tx)
        if (conflict) {
          throw new ConflictError(
            `Barcode '${dto.barcode.trim()}' is already assigned to bin '${conflict.bin}' in warehouse '${conflict.warehouse.name}'.`
          )
        }
        const prodConflict = await this.findProductBarcodeConflict(dto.barcode.trim(), existing.warehouse.companyId, tx)
        if (prodConflict) {
          throw new ConflictError(
            `Barcode '${dto.barcode.trim()}' belongs to product '${prodConflict.name}' (${prodConflict.sku}). Bin and product barcodes must be separate.`
          )
        }
      }

      const resolvedBinCode = dto.bin?.trim() ? dto.bin.trim().toUpperCase() : existing.bin
      if (resolvedBinCode !== existing.bin || isRelocatingWarehouse) {
        const binConflict = await tx.warehouseLocation.findFirst({
          where: {
            warehouseId: targetWarehouseId,
            bin: { equals: resolvedBinCode, mode: 'insensitive' },
            id: { not: id },
          },
        })
        if (binConflict) {
          throw new ConflictError(
            `Bin code '${resolvedBinCode}' already exists in warehouse '${targetWarehouse.name}'.`
          )
        }
      }

      const updated = await tx.warehouseLocation.update({
        where: { id },
        data: {
          warehouseId: targetWarehouseId,
          ...(dto.zone !== undefined ? { zone: dto.zone?.trim().toUpperCase() || null } : {}),
          ...(dto.rack !== undefined ? { rack: dto.rack?.trim().toUpperCase() || null } : {}),
          ...(dto.bin !== undefined ? { bin: resolvedBinCode } : {}),
          ...(dto.barcode !== undefined ? { barcode: dto.barcode?.trim() || null } : {}),
          ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
        },
        include: {
          warehouse: {
            select: {
              id: true,
              name: true,
              companyId: true,
              branchId: true,
              branch: { select: { id: true, name: true } },
            },
          },
          _count: { select: { inventoryItems: true } },
        },
      })

      let movedInventoryCount = 0
      if (isRelocatingWarehouse) {
        const binItems = await tx.inventoryItem.findMany({
          where: { locationId: id },
        })

        for (const item of binItems) {
          await tx.inventoryItem.update({
            where: { id: item.id },
            data: {
              warehouseId: targetWarehouseId,
              branchId: targetWarehouse.branchId ?? item.branchId,
            },
          })

          const movementNumber = `MOV-BINLOC-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`
          await tx.inventoryLedger.create({
            data: {
              movementNumber,
              companyId: item.companyId,
              branchId: targetWarehouse.branchId || item.branchId,
              sourceWarehouseId: existing.warehouseId,
              sourceLocationId: existing.id,
              destWarehouseId: targetWarehouseId,
              destLocationId: existing.id,
              inventoryItemId: item.id,
              productId: item.productId,
              quantity: item.quantity,
              grossWeight: item.grossWeight,
              netWeight: item.netWeight,
              fineWeight: item.fineWeight,
              movementType: 'TRANSFER_IN',
              referenceType: 'BIN_WAREHOUSE_RELOCATION',
              referenceId: existing.id,
              performedByUserId: auth?.userId || null,
              reason: 'Vault bin relocated between warehouses',
              notes:
                dto.notes?.trim() ||
                `Bin '${resolvedBinCode}' relocated from warehouse '${existing.warehouse.name}' to '${targetWarehouse.name}'.`,
            },
          })
          movedInventoryCount++
        }

        // Synchronize aggregated StockBalance rows attached to this bin across warehouses
        const binBalances = await tx.stockBalance.findMany({
          where: {
            warehouseId: existing.warehouseId,
            locationId: id,
          },
        })
        for (const bal of binBalances) {
          const existingDestBal = await tx.stockBalance.findFirst({
            where: {
              warehouseId: targetWarehouseId,
              locationId: id,
              productId: bal.productId,
            },
          })
          if (existingDestBal) {
            await tx.stockBalance.update({
              where: { id: existingDestBal.id },
              data: {
                quantityOnHand: { increment: bal.quantityOnHand },
                quantityReserved: { increment: bal.quantityReserved },
                quantityAvailable: { increment: bal.quantityAvailable },
                totalGrossWeight: { increment: bal.totalGrossWeight },
                totalNetWeight: { increment: bal.totalNetWeight },
                totalFineWeight: { increment: bal.totalFineWeight },
                lastMovementAt: new Date(),
              },
            })
            await tx.stockBalance.delete({ where: { id: bal.id } })
          } else {
            await tx.stockBalance.update({
              where: { id: bal.id },
              data: {
                warehouseId: targetWarehouseId,
                branchId: targetWarehouse.branchId ?? bal.branchId,
                lastMovementAt: new Date(),
              },
            })
          }
        }
      }

      await recordVaultSecurityAudit(tx, {
        action: isRelocatingWarehouse ? 'VAULT_BIN_RELOCATED' : 'VAULT_BIN_UPDATED',
        userId: auth?.userId ?? null,
        actorLabel: auth?.actorLabel ?? null,
        targetType: 'WarehouseLocation',
        targetId: updated.id,
        details: {
          previousWarehouseId: existing.warehouseId,
          previousWarehouseName: existing.warehouse.name,
          newWarehouseId: targetWarehouseId,
          newWarehouseName: targetWarehouse.name,
          movedInventoryCount,
          previousBin: existing.bin,
          previousBarcode: existing.barcode,
          newBin: updated.bin,
          newBarcode: updated.barcode,
          zone: updated.zone,
          rack: updated.rack,
          status: updated.status,
          notes: dto.notes?.trim() || null,
        },
      })

      return updated
    })
  }

  async lookupProductForLocation(identifier: string, scopeOrCompany?: string | BinOperationAuthContext): Promise<any | null> {
    const trimmed = (identifier || '').trim()
    if (!trimmed) return null

    const inventoryFilter = buildInventoryScopeFilter(scopeOrCompany)

    return prisma.inventoryItem.findFirst({
      where: {
        AND: [
          inventoryFilter || {},
          {
            OR: [
              { barcode: { equals: trimmed, mode: 'insensitive' } },
              { sku: { equals: trimmed, mode: 'insensitive' } },
              { itemCode: { equals: trimmed, mode: 'insensitive' } },
              { id: trimmed },
            ],
          },
        ],
      },
      include: {
        warehouse: { select: { id: true, name: true, branchId: true } },
        location: {
          select: {
            id: true,
            bin: true,
            zone: true,
            rack: true,
            barcode: true,
            description: true,
            status: true,
          },
        },
        product: { select: { id: true, name: true, sku: true, metalType: true, purity: true } },
        category: { select: { id: true, name: true } },
      },
    })
  }

  async moveStockToLocation(
    dto: MoveStockLocationDto,
    userId?: string,
    scopeOrCompany?: string | BinOperationAuthContext
  ): Promise<any> {
    const productBarcode = dto.productBarcode.trim()
    const destinationWarehouseId = dto.destinationWarehouseId?.trim() || ''
    const destinationBinBarcode = dto.destinationBinBarcode?.trim() || ''
    const auth: BinOperationAuthContext =
      typeof scopeOrCompany === 'string'
        ? { companyIds: [scopeOrCompany] }
        : scopeOrCompany || {}

    if (!destinationBinBarcode && !destinationWarehouseId) {
      throw new BadRequestError('Destination warehouse is required.')
    }

    return prisma.$transaction(async (tx) => {
      // 1. Locate product (within authorized company first, then verify branch permission)
      const companyFilter: Prisma.InventoryItemWhereInput = buildCompanyFilter(auth.companyIds) || {}

      const item = await tx.inventoryItem.findFirst({
        where: {
          AND: [
            companyFilter,
            {
              OR: [
                { barcode: { equals: productBarcode, mode: 'insensitive' } },
                { sku: { equals: productBarcode, mode: 'insensitive' } },
                { itemCode: { equals: productBarcode, mode: 'insensitive' } },
                { id: productBarcode },
              ],
            },
          ],
        },
        include: {
          warehouse: { select: { id: true, name: true, branchId: true } },
          location: { select: { id: true, bin: true, zone: true, rack: true, barcode: true } },
          product: { select: { id: true, name: true, sku: true } },
        },
      })

      if (!item) {
        throw new NotFoundError(`Product item with barcode/code '${productBarcode}' was not found.`)
      }

      if (auth.assertBranchAuthorized) {
        auth.assertBranchAuthorized(item.companyId, item.branchId ?? item.warehouse?.branchId, 'move this inventory item')
      }

      if (item.status === 'SOLD') {
        throw new BadRequestError(`Product '${item.name}' (${item.sku}) is marked SOLD and cannot be relocated.`)
      }

      // 2. Locate destination bin (via explicit bin barcode or automatic safe allocation inside selected warehouse)
      const warehouseCompanyFilter = buildCompanyFilter(auth.companyIds)
      const binScopeFilter: Prisma.WarehouseLocationWhereInput = warehouseCompanyFilter
        ? { warehouse: warehouseCompanyFilter }
        : {}

      let destinationBin: any = null

      if (destinationBinBarcode) {
        destinationBin = await tx.warehouseLocation.findFirst({
          where: {
            AND: [
              binScopeFilter,
              {
                OR: [
                  { barcode: { equals: destinationBinBarcode, mode: 'insensitive' } },
                  { bin: { equals: destinationBinBarcode, mode: 'insensitive' } },
                  { id: destinationBinBarcode },
                ],
              },
            ],
          },
          include: {
            warehouse: { select: { id: true, name: true, status: true, companyId: true, branchId: true } },
          },
        })

        if (!destinationBin) {
          throw new NotFoundError(`Destination bin with barcode/code '${destinationBinBarcode}' was not found.`)
        }

        if (auth.assertBranchAuthorized) {
          auth.assertBranchAuthorized(
            destinationBin.warehouse.companyId,
            destinationBin.warehouse.branchId,
            'move stock into this destination bin'
          )
        }

        if (destinationBin.warehouse.status !== 'ACTIVE') {
          throw new BadRequestError(
            `Destination warehouse '${destinationBin.warehouse.name}' is ${destinationBin.warehouse.status} and cannot accept stock.`
          )
        }

        if (destinationBin.status !== 'ACTIVE') {
          throw new BadRequestError(`Destination bin '${destinationBin.bin}' is INACTIVE and cannot accept stock.`)
        }

        if (destinationWarehouseId && destinationBin.warehouseId !== destinationWarehouseId) {
          throw new BadRequestError(
            `Destination bin '${destinationBin.bin}' belongs to warehouse '${destinationBin.warehouse?.name || destinationBin.warehouseId}', not the selected destination warehouse.`
          )
        }

        if (item.locationId === destinationBin.id && item.warehouseId === destinationBin.warehouseId) {
          throw new BadRequestError(`Product '${item.name}' (${item.sku}) is already stored in bin '${destinationBin.bin}'.`)
        }
      } else {
        const destWarehouse = await tx.warehouse.findFirst({
          where: {
            id: destinationWarehouseId,
            ...(warehouseCompanyFilter || {}),
          },
          select: { id: true, name: true, status: true, companyId: true, branchId: true },
        })

        if (!destWarehouse) {
          const existsInAnotherCompany = await tx.warehouse.findUnique({
            where: { id: destinationWarehouseId },
            select: { id: true },
          })
          if (existsInAnotherCompany) {
            throw new ForbiddenError('You do not have permission to move stock into this destination warehouse.')
          }
          throw new NotFoundError(`Destination warehouse with ID '${destinationWarehouseId}' was not found.`)
        }

        if (auth.assertBranchAuthorized) {
          auth.assertBranchAuthorized(
            destWarehouse.companyId,
            destWarehouse.branchId,
            'move stock into this destination warehouse'
          )
        }

        if (destWarehouse.status !== 'ACTIVE') {
          throw new BadRequestError(
            `Destination warehouse '${destWarehouse.name}' is ${destWarehouse.status} and cannot accept stock.`
          )
        }

        if (item.warehouseId === destWarehouse.id) {
          throw new BadRequestError(
            `Product '${item.name}' (${item.sku}) is already stored in warehouse '${destWarehouse.name}'. Select a different destination warehouse.`
          )
        }

        // Safely allocate an active bin inside the destination warehouse; never invent or force an invalid bin
        const activeBins = await tx.warehouseLocation.findMany({
          where: {
            warehouseId: destWarehouse.id,
            status: 'ACTIVE',
          },
          include: {
            warehouse: { select: { id: true, name: true, status: true, companyId: true, branchId: true } },
          },
          orderBy: [{ zone: 'asc' }, { bin: 'asc' }, { createdAt: 'asc' }],
        })

        if (activeBins.length === 0) {
          throw new BadRequestError(
            `No active storage bin is available in destination warehouse '${destWarehouse.name}'. Please create or activate a bin in that warehouse first.`
          )
        }

        destinationBin =
          activeBins.find(
            (b) =>
              /^(DEFAULT|GENERAL|MAIN|RECEIVING|STAGING)/i.test(b.bin) ||
              /default/i.test(b.description || '')
          ) || activeBins[0]!
      }

      // 3. Update product location, warehouse, and branch (preserving quantities & metadata)
      const previousLocation = item.location
      const previousWarehouse = item.warehouse

      const updatedItem = await tx.inventoryItem.update({
        where: { id: item.id },
        data: {
          locationId: destinationBin.id,
          warehouseId: destinationBin.warehouseId,
          branchId: destinationBin.warehouse.branchId ?? item.branchId,
        },
        include: {
          warehouse: { select: { id: true, name: true } },
          location: {
            select: {
              id: true,
              bin: true,
              zone: true,
              rack: true,
              barcode: true,
              description: true,
              status: true,
            },
          },
          product: { select: { id: true, name: true, sku: true } },
        },
      })

      const resolvedNotes =
        dto.notes?.trim() ||
        `Relocated from ${previousLocation?.bin || 'Unassigned'} (${previousWarehouse?.name || 'N/A'}) to ${destinationBin.bin} (${destinationBin.warehouse.name}) via barcode scan.`

      // 4. Record audit entry in InventoryLedger
      const movementNumber = `MOV-BIN-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`
      const ledgerEntry = await tx.inventoryLedger.create({
        data: {
          movementNumber,
          companyId: item.companyId,
          branchId: destinationBin.warehouse.branchId || item.branchId,
          sourceWarehouseId: previousWarehouse?.id || null,
          sourceLocationId: previousLocation?.id || null,
          destWarehouseId: destinationBin.warehouseId,
          destLocationId: destinationBin.id,
          inventoryItemId: item.id,
          productId: item.productId,
          quantity: item.quantity,
          grossWeight: item.grossWeight,
          netWeight: item.netWeight,
          fineWeight: item.fineWeight,
          movementType: 'TRANSFER_IN',
          referenceType: 'BIN_BARCODE_TRANSFER',
          referenceId: destinationBin.id,
          performedByUserId: userId || null,
          reason: destinationBinBarcode
            ? 'Vault bin stock relocation'
            : 'Warehouse stock relocation (auto-bin allocated)',
          notes: resolvedNotes,
        },
      })

      await recordVaultSecurityAudit(tx, {
        action: 'STOCK_WAREHOUSE_MOVED',
        userId: auth.userId ?? userId ?? null,
        actorLabel: auth.actorLabel ?? null,
        targetType: 'InventoryItem',
        targetId: item.id,
        details: {
          sku: item.sku,
          barcode: item.barcode,
          fromWarehouseId: previousWarehouse?.id || null,
          fromWarehouseName: previousWarehouse?.name || null,
          fromLocationId: previousLocation?.id || null,
          fromBin: previousLocation?.bin || null,
          toWarehouseId: destinationBin.warehouseId,
          toWarehouseName: destinationBin.warehouse.name,
          toLocationId: destinationBin.id,
          toBin: destinationBin.bin,
          allocationMode: destinationBinBarcode ? 'EXPLICIT_BIN' : 'AUTO_WAREHOUSE_BIN',
          notes: dto.notes?.trim() || null,
          movementNumber,
        },
      })

      return {
        item: updatedItem,
        ledger: ledgerEntry,
        from: {
          warehouse: previousWarehouse,
          location: previousLocation,
        },
        to: {
          warehouse: destinationBin.warehouse,
          location: {
            id: destinationBin.id,
            bin: destinationBin.bin,
            zone: destinationBin.zone,
            rack: destinationBin.rack,
            barcode: destinationBin.barcode,
          },
        },
      }
    })
  }

  async bulkAssignStockToLocation(
    dto: BulkAssignStockLocationDto,
    userId?: string,
    scopeOrCompany?: string | BinOperationAuthContext
  ): Promise<{ updatedCount: number; destination: any; items: any[] }> {
    const destinationBinBarcode = dto.destinationBinBarcode.trim()
    const auth: BinOperationAuthContext =
      typeof scopeOrCompany === 'string'
        ? { companyIds: [scopeOrCompany] }
        : scopeOrCompany || {}

    return prisma.$transaction(async (tx) => {
      const companyFilter: Prisma.InventoryItemWhereInput = buildCompanyFilter(auth.companyIds) || {}
      const warehouseCompanyFilter = buildCompanyFilter(auth.companyIds)
      const binScopeFilter: Prisma.WarehouseLocationWhereInput = warehouseCompanyFilter
        ? { warehouse: warehouseCompanyFilter }
        : {}

      // 1. Locate destination bin
      const destinationBin = await tx.warehouseLocation.findFirst({
        where: {
          AND: [
            binScopeFilter,
            {
              OR: [
                { barcode: { equals: destinationBinBarcode, mode: 'insensitive' } },
                { bin: { equals: destinationBinBarcode, mode: 'insensitive' } },
                { id: destinationBinBarcode },
              ],
            },
          ],
        },
        include: {
          warehouse: { select: { id: true, name: true, companyId: true, branchId: true } },
        },
      })

      if (!destinationBin) {
        throw new NotFoundError(`Destination bin with barcode/code '${destinationBinBarcode}' was not found.`)
      }

      if (auth.assertBranchAuthorized) {
        auth.assertBranchAuthorized(
          destinationBin.warehouse.companyId,
          destinationBin.warehouse.branchId,
          'assign stock into this vault bin'
        )
      }

      if (destinationBin.status !== 'ACTIVE') {
        throw new BadRequestError(`Destination bin '${destinationBin.bin}' is INACTIVE and cannot accept stock.`)
      }

      // 2. Locate and verify ALL target items (never silently skip unknown barcodes)
      const requestedIds = Array.from(new Set((dto.inventoryItemIds || []).map((s) => s.trim()).filter(Boolean)))
      const requestedCodes = Array.from(new Set((dto.productBarcodes || []).map((s) => s.trim()).filter(Boolean)))

      if (requestedIds.length === 0 && requestedCodes.length === 0) {
        throw new BadRequestError('No valid items provided for bulk assignment.')
      }

      const orConditions: Prisma.InventoryItemWhereInput[] = []
      if (requestedIds.length > 0) {
        orConditions.push({ id: { in: requestedIds } })
      }
      for (const code of requestedCodes) {
        orConditions.push(
          { barcode: { equals: code, mode: 'insensitive' } },
          { sku: { equals: code, mode: 'insensitive' } },
          { itemCode: { equals: code, mode: 'insensitive' } },
          { id: code }
        )
      }

      const items = await tx.inventoryItem.findMany({
        where: {
          AND: [
            companyFilter,
            { OR: orConditions },
          ],
        },
        include: {
          warehouse: { select: { id: true, name: true, branchId: true } },
          location: { select: { id: true, bin: true } },
        },
      })

      if (items.length === 0) {
        throw new NotFoundError('No matching inventory items found for the given identifiers.')
      }

      // Check for unknown identifiers
      const missingIds = requestedIds.filter((id) => !items.some((it) => it.id === id))
      const missingCodes = requestedCodes.filter((code) => {
        const lower = code.toLowerCase()
        return !items.some(
          (it) =>
            it.id === code ||
            it.barcode?.toLowerCase() === lower ||
            it.sku.toLowerCase() === lower ||
            it.itemCode.toLowerCase() === lower
        )
      })
      const unknownIdentifiers = [...missingIds, ...missingCodes]
      if (unknownIdentifiers.length > 0) {
        throw new NotFoundError(
          `Unknown or unauthorized product(s) cannot be assigned to bin: ${unknownIdentifiers.join(', ')}`
        )
      }

      // Validate permissions, status & prevent duplicate assignments
      for (const it of items) {
        if (auth.assertBranchAuthorized) {
          auth.assertBranchAuthorized(it.companyId, it.branchId ?? it.warehouse?.branchId, `assign item ${it.sku}`)
        }
        if (it.status === 'SOLD') {
          throw new BadRequestError(`Item '${it.name}' (${it.sku}) is marked SOLD and cannot be assigned to a vault bin.`)
        }
        if (it.locationId === destinationBin.id && it.warehouseId === destinationBin.warehouseId) {
          throw new BadRequestError(`Duplicate assignment blocked: Item '${it.name}' (${it.sku}) is already stored in bin '${destinationBin.bin}'.`)
        }
      }

      const updatedResults: any[] = []

      for (const it of items) {
        const previousLocation = it.location
        const previousWarehouse = it.warehouse

        const updated = await tx.inventoryItem.update({
          where: { id: it.id },
          data: {
            locationId: destinationBin.id,
            warehouseId: destinationBin.warehouseId,
          },
          select: {
            id: true,
            sku: true,
            barcode: true,
            itemCode: true,
            name: true,
            grossWeight: true,
            netWeight: true,
            status: true,
          },
        })

        const movementNumber = `MOV-BULK-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`
        await tx.inventoryLedger.create({
          data: {
            movementNumber,
            companyId: it.companyId,
            branchId: destinationBin.warehouse.branchId || it.branchId,
            sourceWarehouseId: previousWarehouse?.id || null,
            sourceLocationId: previousLocation?.id || null,
            destWarehouseId: destinationBin.warehouseId,
            destLocationId: destinationBin.id,
            inventoryItemId: it.id,
            productId: it.productId,
            quantity: it.quantity,
            grossWeight: it.grossWeight,
            netWeight: it.netWeight,
            fineWeight: it.fineWeight,
            movementType: 'TRANSFER_IN',
            referenceType: 'BULK_BIN_ASSIGNMENT',
            referenceId: destinationBin.id,
            performedByUserId: userId || null,
            reason: 'Bulk stock assignment to vault bin',
            notes:
              dto.notes ||
              `Bulk assigned from ${previousLocation?.bin || 'Unassigned'} to ${destinationBin.bin} (${destinationBin.warehouse.name})`,
          },
        })

        updatedResults.push(updated)
      }

      return {
        updatedCount: updatedResults.length,
        destination: {
          id: destinationBin.id,
          bin: destinationBin.bin,
          barcode: destinationBin.barcode,
          warehouseName: destinationBin.warehouse.name,
        },
        items: updatedResults,
      }
    })
  }

  async listBinMovementHistory(
    scope: Prisma.InventoryLedgerWhereInput,
    options: { binId?: string; warehouseId?: string; limit?: number } = {}
  ): Promise<BinMovementHistoryRecord[]> {
    const limit = Math.min(Math.max(options.limit || 25, 1), 100)

    const entries = await prisma.inventoryLedger.findMany({
      where: {
        AND: [
          scope,
          {
            referenceType: { in: ['BIN_BARCODE_TRANSFER', 'BULK_BIN_ASSIGNMENT', 'BIN_WAREHOUSE_RELOCATION'] },
          },
          options.binId
            ? {
                OR: [
                  { sourceLocationId: options.binId },
                  { destLocationId: options.binId },
                ],
              }
            : {},
          options.warehouseId
            ? {
                OR: [
                  { sourceWarehouseId: options.warehouseId },
                  { destWarehouseId: options.warehouseId },
                ],
              }
            : {},
        ],
      },
      include: {
        inventoryItem: {
          select: {
            id: true,
            sku: true,
            barcode: true,
            itemCode: true,
            name: true,
            purity: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    })

    if (entries.length === 0) return []

    const warehouseIds = Array.from(
      new Set(entries.flatMap((e) => [e.sourceWarehouseId, e.destWarehouseId]).filter((x): x is string => Boolean(x)))
    )
    const locationIds = Array.from(
      new Set(entries.flatMap((e) => [e.sourceLocationId, e.destLocationId]).filter((x): x is string => Boolean(x)))
    )
    const userIds = Array.from(
      new Set(entries.map((e) => e.performedByUserId).filter((x): x is string => Boolean(x)))
    )

    const [warehouses, locations, users] = await Promise.all([
      warehouseIds.length
        ? prisma.warehouse.findMany({
            where: { id: { in: warehouseIds } },
            select: { id: true, name: true },
          })
        : Promise.resolve([]),
      locationIds.length
        ? prisma.warehouseLocation.findMany({
            where: { id: { in: locationIds } },
            select: { id: true, bin: true, barcode: true, zone: true },
          })
        : Promise.resolve([]),
      userIds.length
        ? prisma.user.findMany({
            where: { id: { in: userIds } },
            select: { id: true, name: true, email: true },
          })
        : Promise.resolve([]),
    ])

    const whMap = new Map(warehouses.map((w) => [w.id, w]))
    const locMap = new Map(locations.map((l) => [l.id, l]))
    const usrMap = new Map(users.map((u) => [u.id, u.name || u.email]))

    return entries.map((e) => ({
      id: e.id,
      movementNumber: e.movementNumber,
      movementType: e.movementType,
      referenceType: e.referenceType,
      referenceId: e.referenceId,
      performedByUserId: e.performedByUserId,
      performedByName: e.performedByUserId ? usrMap.get(e.performedByUserId) || e.performedByUserId : 'System',
      reason: e.reason,
      notes: e.notes,
      quantity: e.quantity,
      grossWeight: e.grossWeight,
      netWeight: e.netWeight,
      createdAt: e.createdAt,
      inventoryItem: e.inventoryItem,
      sourceWarehouse: e.sourceWarehouseId ? whMap.get(e.sourceWarehouseId) || null : null,
      sourceLocation: e.sourceLocationId ? locMap.get(e.sourceLocationId) || null : null,
      destWarehouse: e.destWarehouseId ? whMap.get(e.destWarehouseId) || null : null,
      destLocation: e.destLocationId ? locMap.get(e.destLocationId) || null : null,
    }))
  }
}

export const warehousesRepository = new WarehousesRepository()
