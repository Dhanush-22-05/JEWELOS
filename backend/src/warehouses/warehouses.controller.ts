import type { Request, Response, NextFunction } from 'express'
import { warehousesService, WarehousesService } from './warehouses.service'
import type { BinOperationAuthContext } from './warehouses.repository'
import { createSuccessResponse } from '../common/types/api-response'
import {
  buildTenantScopeTerms,
  extractRequestedBranchId,
  hasPermission,
  isOrganizationAdmin,
  isMainBranchUser,
  canUserSwitchBranches,
  isUserAuthorizedForBranch,
  type AuthenticatedUser,
} from '../middleware/authorization'
import { ForbiddenError, BadRequestError } from '../common/errors/app-error'
import { StandardPermissions } from '../common/constants/permissions'
import type { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'

export class WarehousesController {
  constructor(private readonly service: WarehousesService = warehousesService) {}

  private buildBinAuthContext(req: Request, res: Response, permission: string | string[]): BinOperationAuthContext {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) {
      throw new ForbiddenError('Authentication required for vault bin operations.')
    }

    const perms = Array.isArray(permission) ? permission : [permission]
    const companyId = typeof req.query?.companyId === 'string' ? req.query.companyId.trim() : undefined
    const requestedBranchId = extractRequestedBranchId(req)

    const matchedTerms = perms.flatMap((perm) =>
      buildTenantScopeTerms(user.grants, perm, {
        ...(companyId ? { companyId } : {}),
        ...(requestedBranchId ? { branchId: requestedBranchId } : {}),
      }) || []
    )

    if (matchedTerms.length === 0) {
      throw new ForbiddenError('You do not have permission to access vault bins in this scope.')
    }

    const userCompanyIds = Array.from(new Set(user.grants.map((g) => g.companyId).filter(Boolean)))
    const normalizedTerms = matchedTerms.map((term) => {
      const termWithCompany = { ...term }
      if (!termWithCompany.companyId) {
        if (userCompanyIds.length === 1 && userCompanyIds[0]) {
          termWithCompany.companyId = userCompanyIds[0]
        } else if (userCompanyIds.length > 1) {
          termWithCompany.companyId = { in: userCompanyIds } as any
        }
      }
      return termWithCompany
    })

    const expandedWarehouseTerms: Prisma.WarehouseWhereInput[] = normalizedTerms.flatMap((term: any) => {
      const base: Prisma.WarehouseWhereInput = {
        ...(term.companyId ? { companyId: term.companyId } : {}),
        ...(term.branchId ? { branchId: term.branchId } : {}),
      }
      if (!requestedBranchId && term.branchId) {
        const companyWide: Prisma.WarehouseWhereInput = {
          ...(term.companyId ? { companyId: term.companyId } : {}),
          branchId: null,
        }
        return [base, companyWide]
      }
      return [base]
    })

    return {
      companyIds: userCompanyIds,
      warehouseScope: { OR: expandedWarehouseTerms },
      inventoryScope: { OR: expandedWarehouseTerms as Prisma.InventoryItemWhereInput[] },
      userId: user.id,
      actorLabel: user.name || user.email || user.id,
      assertBranchAuthorized: (targetCompanyId: string, targetBranchId: string | null | undefined, actionLabel = 'access this resource') => {
        if (userCompanyIds.length > 0 && !userCompanyIds.includes(targetCompanyId)) {
          throw new ForbiddenError(`Cross-company violation: You do not have permission to ${actionLabel}.`)
        }
        if (targetBranchId) {
          if (!isUserAuthorizedForBranch(user, targetBranchId)) {
            throw new ForbiddenError(`Branch isolation violation: You do not have permission to ${actionLabel} in another branch.`)
          }
          const isOwnerInCompany = user.grants.some(
            (g) => g.companyId === targetCompanyId && g.roleCode === 'OWNER' && (!g.branchId || g.branchId === targetBranchId)
          )
          if (!isOwnerInCompany && !isOrganizationAdmin(user)) {
            const hasBranchOrMultiPerm = user.grants.some((g) => {
              if (g.companyId !== targetCompanyId) return false
              const coversBranch =
                g.branchId === targetBranchId ||
                (!g.branchId && isMainBranchUser(user) && canUserSwitchBranches(user))
              if (!coversBranch) return false
              return perms.some((p) => hasPermission({ ...user, grants: [g] }, p))
            })
            if (!hasBranchOrMultiPerm) {
              throw new ForbiddenError(`Permission violation: Your grant for this branch does not allow you to ${actionLabel}.`)
            }
          }
        }
      },
    }
  }

  private extractTenantScope(req: Request, res: Response, permission: string): Prisma.WarehouseWhereInput {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) {
      throw new ForbiddenError('Authentication required to scope warehouses.')
    }

    const companyId = typeof req.query?.companyId === 'string' ? req.query.companyId.trim() : undefined
    const branchId = extractRequestedBranchId(req)

    const terms = buildTenantScopeTerms(user.grants, permission, {
      ...(companyId ? { companyId } : {}),
      ...(branchId ? { branchId } : {}),
    })

    if (!terms) {
      throw new ForbiddenError('You do not have permission to access warehouses in this scope.')
    }

    const userCompanyIds = Array.from(new Set(user.grants.map((g) => g.companyId).filter(Boolean)))
    const normalizedTerms = terms.map((term) => {
      const termWithCompany = { ...term }
      if (!termWithCompany.companyId) {
        if (userCompanyIds.length === 1 && userCompanyIds[0]) {
          termWithCompany.companyId = userCompanyIds[0]
        } else if (userCompanyIds.length > 1) {
          termWithCompany.companyId = { in: userCompanyIds } as any
        }
      }
      return termWithCompany
    })

    // If the client did not explicitly filter by branchId in query parameters,
    // users scoped to a branch can also access company-wide warehouses (branchId: null)
    // within their authorized company.
    const expandedTerms: Prisma.WarehouseWhereInput[] = normalizedTerms.flatMap((term: any) => {
      const base: Prisma.WarehouseWhereInput = {
        ...(term.companyId ? { companyId: term.companyId } : {}),
        ...(term.branchId ? { branchId: term.branchId } : {}),
      }
      if (!branchId && term.branchId) {
        const companyWide: Prisma.WarehouseWhereInput = {
          ...(term.companyId ? { companyId: term.companyId } : {}),
          branchId: null,
        }
        return [base, companyWide]
      }
      return [base]
    })

    return { OR: expandedTerms }
  }

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope(req, res, StandardPermissions.INVENTORY_VIEW)
      const records = await this.service.list(scope)
      res.json(createSuccessResponse(records, 'Warehouses retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractTenantScope(req, res, StandardPermissions.INVENTORY_VIEW)
      const record = await this.service.getById(id, scope)
      res.json(createSuccessResponse(record, 'Warehouse details retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      if (!user) throw new ForbiddenError('Authentication required to create a warehouse.')

      const targetBranchId = req.body.branchId
      if (!targetBranchId || typeof targetBranchId !== 'string' || !targetBranchId.trim()) {
        throw new BadRequestError('Branch ID is required to create a warehouse.')
      }

      const userCompanyIds = Array.from(new Set(user.grants?.map((g) => g.companyId).filter(Boolean)))
      if (userCompanyIds.length === 0) {
        throw new ForbiddenError('User has no authorized company context.')
      }

      // 1. Check user branch authorization:
      // Sub-branch users are restricted to their authorized branch;
      // Main branch users and org admins can create for branches within their authorized company.
      if (!isUserAuthorizedForBranch(user, targetBranchId)) {
        throw new ForbiddenError('You do not have permission to create warehouses in this branch.')
      }

      // 2. Cross-company validation
      let targetCompanyId = req.body.companyId || userCompanyIds[0]
      if (targetCompanyId && !userCompanyIds.includes(targetCompanyId)) {
        throw new ForbiddenError('Cross-company violation: You cannot create warehouses for another company.')
      }

      try {
        const branch = await prisma.branch.findUnique({
          where: { id: targetBranchId },
          select: { id: true, companyId: true },
        })
        if (branch) {
          if (!userCompanyIds.includes(branch.companyId)) {
            throw new ForbiddenError('Cross-company violation: The specified branch belongs to another company.')
          }
          targetCompanyId = branch.companyId
        }
      } catch (dbErr) {
        if (dbErr instanceof ForbiddenError) throw dbErr
      }

      const record = await this.service.create({
        ...req.body,
        companyId: targetCompanyId,
        branchId: targetBranchId,
        status: req.body.status || 'ACTIVE',
      })
      res.status(201).json(createSuccessResponse(record, 'Warehouse created successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      if (!user) throw new ForbiddenError('Authentication required to update a warehouse.')

      if (req.body.branchId && !isUserAuthorizedForBranch(user, req.body.branchId)) {
        throw new ForbiddenError('You do not have permission to assign warehouses to this branch.')
      }

      const scope = this.extractTenantScope(req, res, StandardPermissions.INVENTORY_UPDATE)
      const record = await this.service.update(id, req.body, scope)
      res.json(createSuccessResponse(record, 'Warehouse updated successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  // ─── Locations / Bins ──────────────────────────────────────────────────────
  listLocations = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const warehouseId = req.params.id as string
      const scope = this.extractTenantScope(req, res, StandardPermissions.INVENTORY_VIEW)
      const records = await this.service.listLocations(warehouseId, scope)
      res.json(createSuccessResponse(records, 'Warehouse bins retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  listAllBins = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const warehouseScope = this.extractTenantScope(req, res, StandardPermissions.INVENTORY_VIEW)
      const warehouseId = typeof req.query.warehouseId === 'string' && req.query.warehouseId !== 'ALL' ? req.query.warehouseId.trim() : undefined
      const status = typeof req.query.status === 'string' && req.query.status !== 'ALL' ? req.query.status.trim() : undefined
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined

      const locationScope: Prisma.WarehouseLocationWhereInput = {
        warehouse: warehouseScope,
        ...(warehouseId ? { warehouseId } : {}),
        ...(status ? { status } : {}),
        ...(search
          ? {
              OR: [
                { bin: { contains: search, mode: 'insensitive' } },
                { barcode: { contains: search, mode: 'insensitive' } },
                { zone: { contains: search, mode: 'insensitive' } },
                { rack: { contains: search, mode: 'insensitive' } },
                { description: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      }

      const records = await this.service.listAllLocations(locationScope)
      res.json(createSuccessResponse(records, 'Vault bins retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  scanBin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const authCtx = this.buildBinAuthContext(req, res, StandardPermissions.INVENTORY_VIEW)
      const barcode = req.params.barcode as string

      const record = await this.service.scanBin(barcode, authCtx)
      res.json(createSuccessResponse(record, 'Vault bin scanned successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  scanProduct = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const authCtx = this.buildBinAuthContext(req, res, StandardPermissions.INVENTORY_VIEW)
      const barcode = ((req.query.barcode as string) || (req.query.q as string) || '').trim()

      if (!barcode) {
        throw new BadRequestError('Product barcode or query is required.')
      }

      const record = await this.service.lookupProduct(barcode, authCtx)
      res.json(createSuccessResponse(record, 'Product item located successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  createBarcodeBin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const authCtx = this.buildBinAuthContext(req, res, StandardPermissions.INVENTORY_CREATE)
      const record = await this.service.createBarcodeBin(req.body, authCtx)
      res.status(201).json(createSuccessResponse(record, 'Vault bin created successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  moveStock = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const authCtx = this.buildBinAuthContext(req, res, [
        StandardPermissions.INVENTORY_TRANSFER,
        StandardPermissions.INVENTORY_UPDATE,
      ])
      const result = await this.service.moveStock(req.body, authCtx.userId, authCtx)
      res.json(createSuccessResponse(result, 'Stock relocated to destination warehouse successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  bulkAssign = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const authCtx = this.buildBinAuthContext(req, res, [
        StandardPermissions.INVENTORY_TRANSFER,
        StandardPermissions.INVENTORY_UPDATE,
      ])
      const result = await this.service.bulkAssignStock(req.body, authCtx.userId, authCtx)
      res.json(createSuccessResponse(result, 'Bulk stock assignment to vault bin completed successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  listBinItems = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const authCtx = this.buildBinAuthContext(req, res, StandardPermissions.INVENTORY_VIEW)
      const binId = req.params.binId as string

      const record = await this.service.scanBin(binId, authCtx)
      res.json(createSuccessResponse(record.inventoryItems || [], 'Vault bin items retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  listBinHistory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const authCtx = this.buildBinAuthContext(req, res, StandardPermissions.INVENTORY_VIEW)
      const binId = typeof req.query?.binId === 'string' ? req.query.binId.trim() : undefined
      const warehouseId = typeof req.query?.warehouseId === 'string' && req.query.warehouseId !== 'ALL' ? req.query.warehouseId.trim() : undefined
      const limit = typeof req.query?.limit === 'string' ? parseInt(req.query.limit, 10) : undefined

      const ledgerScope = (authCtx.inventoryScope || {}) as Prisma.InventoryLedgerWhereInput
      const records = await this.service.listBinHistory(ledgerScope, {
        ...(binId ? { binId } : {}),
        ...(warehouseId ? { warehouseId } : {}),
        ...(limit !== undefined && Number.isFinite(limit) ? { limit } : { limit: 25 }),
      })
      res.json(createSuccessResponse(records, 'Vault bin movement audit history retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  createLocation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const warehouseId = req.params.id as string
      const scope = this.extractTenantScope(req, res, StandardPermissions.INVENTORY_CREATE)
      const authCtx = this.buildBinAuthContext(req, res, StandardPermissions.INVENTORY_CREATE)
      const record = await this.service.createLocation({ ...req.body, warehouseId }, scope, authCtx)
      res.status(201).json(createSuccessResponse(record, 'Warehouse bin created successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  updateLocation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const locationId = req.params.locationId as string
      const authCtx = this.buildBinAuthContext(req, res, [
        StandardPermissions.INVENTORY_UPDATE,
        StandardPermissions.INVENTORY_TRANSFER,
      ])
      const record = await this.service.updateLocation(locationId, req.body, authCtx)
      res.json(createSuccessResponse(record, 'Warehouse bin updated successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }
}

export const warehousesController = new WarehousesController()
