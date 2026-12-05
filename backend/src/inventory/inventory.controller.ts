import type { Request, Response, NextFunction } from 'express'
import { inventoryService, InventoryService } from './inventory.service'
import { createSuccessResponse } from '../common/types/api-response'
import {
  buildTenantScopeTerms,
  extractRequestedBranchId,
  getUserAuthorizedBranchIds,
  isOrganizationAdmin,
  isUserAuthorizedForBranch,
  type AuthenticatedUser,
} from '../middleware/authorization'
import { BadRequestError, ForbiddenError } from '../common/errors/app-error'
import { StandardPermissions } from '../common/constants/permissions'
import type { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { stockTransferAllocateSchema } from './inventory.validator'
import { branchesService, BranchesService } from '../branches/branches.service'
import type { BranchView } from '../branches/branches.types'

export class InventoryController {
  constructor(
    private readonly service: InventoryService = inventoryService,
    private readonly branchSvc: BranchesService = branchesService,
  ) {}

  private extractTenantScope<T>(req: Request, res: Response, permission: string): T {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) {
      throw new ForbiddenError('Authentication required to scope inventory.')
    }

    const companyId = typeof req.query?.companyId === 'string' ? req.query.companyId.trim() : undefined
    const branchId = extractRequestedBranchId(req)

    const terms = buildTenantScopeTerms(user.grants, permission, {
      ...(companyId ? { companyId } : {}),
      ...(branchId ? { branchId } : {}),
    })

    if (!terms || terms.length === 0) {
      throw new ForbiddenError('You do not have permission to access inventory in this scope.')
    }

    const userCompanyIds = Array.from(new Set(user.grants.map(g => g.companyId).filter(Boolean)))
    const normalizedTerms = terms.map(term => {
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

    const expandedTerms = normalizedTerms.flatMap((term: any) => {
      if (term.branchId && !branchId) {
        return [term, { ...term, branchId: null }]
      }
      return [term]
    })

    if (expandedTerms.length === 1) {
      return expandedTerms[0] as unknown as T
    }

    return { OR: expandedTerms } as unknown as T
  }

  private extractCountSessionScope(
    req: Request,
    res: Response,
    permission: string,
  ): Prisma.StockCountSessionWhereInput {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) {
      throw new ForbiddenError('Authentication required to scope stock count sessions.')
    }

    const companyId = typeof req.query?.companyId === 'string' ? req.query.companyId.trim() : undefined
    // For stock count sessions, an explicit query parameter `?branchId=...` is respected.
    // However, the active navbar header `x-branch-id` must NOT restrict Owners, Admins, or
    // authorized users from accessing/managing count sessions created across their warehouses.
    const queryBranch = typeof req.query?.branchId === 'string' ? req.query.branchId.trim() : undefined
    const branchId = queryBranch && !['all', '__all__', '__company__'].includes(queryBranch.toLowerCase())
      ? queryBranch
      : undefined

    const terms = buildTenantScopeTerms(user.grants, permission, {
      ...(companyId ? { companyId } : {}),
      ...(branchId ? { branchId } : {}),
    })

    if (!terms || terms.length === 0) {
      throw new ForbiddenError('You do not have permission to access stock count sessions in this scope.')
    }

    const userCompanyIds = Array.from(new Set(user.grants.map(g => g.companyId).filter(Boolean)))
    const normalizedTerms = terms.map(term => {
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

    const expandedTerms = normalizedTerms.flatMap((term: any) => {
      if (term.branchId && !branchId) {
        return [term, { ...term, branchId: null }]
      }
      return [term]
    })

    if (expandedTerms.length === 1) {
      return expandedTerms[0] as unknown as Prisma.StockCountSessionWhereInput
    }

    return { OR: expandedTerms } as unknown as Prisma.StockCountSessionWhereInput
  }

  private resolveCompanyId(req: Request, res: Response, permission: string | string[], requestedCompanyId?: string): string {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) throw new ForbiddenError('Authentication required to scope inventory.')

    const perms = Array.isArray(permission) ? permission : [permission]
    const grant = user.grants.find(candidate =>
      perms.some(p => candidate.permissions.includes(p))
      && (!requestedCompanyId || candidate.companyId === requestedCompanyId),
    )
    if (!grant) throw new ForbiddenError('You do not have permission to access inventory in this company.')
    return requestedCompanyId || grant.companyId
  }

  private extractTransferScope(req: Request, res: Response, permission: string, side: 'any' | 'source' | 'destination' = 'any'): Prisma.StockTransferWhereInput {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) throw new ForbiddenError('Authentication required to scope stock transfers.')
    const companyId = typeof req.query?.companyId === 'string' ? req.query.companyId.trim() : undefined
    const branchId = extractRequestedBranchId(req)
    const terms = buildTenantScopeTerms(user.grants, permission, {
      ...(companyId ? { companyId } : {}),
      ...(branchId ? { branchId } : {}),
    })
    if (!terms?.length) throw new ForbiddenError('You do not have permission to access transfers in this scope.')

    const userCompanyIds = Array.from(new Set(user.grants.map(g => g.companyId).filter(Boolean)))
    const normalizedTerms = terms.map(term => {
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

    return { OR: normalizedTerms.flatMap(term => {
      const termBranchId = 'branchId' in term && typeof term.branchId === 'string' ? term.branchId : undefined
      const company: Prisma.StockTransferWhereInput = 'companyId' in term && typeof term.companyId === 'string' && term.companyId
        ? { companyId: term.companyId }
        : {}
      if (!termBranchId) {
        if ('companyId' in term && typeof term.companyId === 'string' && term.companyId) {
          return [{ companyId: term.companyId }]
        }
        if (userCompanyIds.length === 1 && userCompanyIds[0]) {
          return [{ companyId: userCompanyIds[0] }]
        }
        if (userCompanyIds.length > 1) {
          return [{ companyId: { in: userCompanyIds } }]
        }
        return []
      }
      if (side === 'source') {
        const sourceTerms: Prisma.StockTransferWhereInput[] = [{ ...company, sourceBranchId: termBranchId }]
        if (!branchId) sourceTerms.push({ ...company, sourceBranchId: null })
        return sourceTerms
      }
      if (side === 'destination') {
        const destTerms: Prisma.StockTransferWhereInput[] = [{ ...company, destBranchId: termBranchId }]
        if (!branchId) destTerms.push({ ...company, destBranchId: null })
        return destTerms
      }
      const base: Prisma.StockTransferWhereInput[] = [
        { ...company, sourceBranchId: termBranchId },
        { ...company, destBranchId: termBranchId },
      ]
      if (!branchId) {
        base.push(
          { ...company, sourceBranchId: null },
          { ...company, destBranchId: null },
        )
      }
      return base
    }) }
  }

  private extractTransferMutationScope(req: Request, res: Response, permission: string): Prisma.StockTransferWhereInput {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) throw new ForbiddenError('Authentication required to scope stock transfers.')
    const companyId = typeof req.query?.companyId === 'string' ? req.query.companyId.trim() : undefined
    const terms = buildTenantScopeTerms(user.grants, permission, {
      ...(companyId ? { companyId } : {}),
    })
    if (!terms?.length) throw new ForbiddenError('You do not have permission to access transfers in this scope.')

    const userCompanyIds = Array.from(new Set(user.grants.map(g => g.companyId).filter((id): id is string => Boolean(id))))
    const companyIds = Array.from(new Set(terms.map((t: any) => t.companyId).filter((id): id is string => Boolean(id))))
    if (companyIds.length === 1 && companyIds[0]) {
      return { companyId: companyIds[0] }
    }
    if (companyIds.length > 1) {
      return { companyId: { in: companyIds } }
    }
    if (userCompanyIds.length === 1 && userCompanyIds[0]) {
      return { companyId: userCompanyIds[0] }
    }
    return { companyId: { in: userCompanyIds } }
  }

  private transferActionPermissions(
    user: AuthenticatedUser | undefined,
    transfer: {
      companyId: string
      sourceBranchId: string | null
      destBranchId: string | null
      transferType?: string
    },
    userBranchId?: string | null,
  ) {
    const hasBranchPermission = (permission: string, branchId: string | null) => Boolean(user?.grants.some(grant =>
      grant.companyId === transfer.companyId
      && grant.permissions.includes(permission)
      && (!grant.branchId || !branchId || grant.branchId === branchId),
    ))

    const isInterBranch = transfer.transferType === 'INTER_BRANCH'

    if (isInterBranch) {
      // In inter-branch transfers:
      // transfer.sourceBranchId = Requesting Store (RECEIVER of physical stock)
      // transfer.destBranchId = Supplying Store (SENDER of physical stock)
      const canApproveSender = hasBranchPermission(StandardPermissions.INVENTORY_APPROVE, transfer.destBranchId)
      const canTransferSender = hasBranchPermission(StandardPermissions.INVENTORY_TRANSFER, transfer.destBranchId)
      const canTransferReceiver = hasBranchPermission(StandardPermissions.INVENTORY_TRANSFER, transfer.sourceBranchId)
      const canApproveReceiver = hasBranchPermission(StandardPermissions.INVENTORY_APPROVE, transfer.sourceBranchId)

      const isContextReceiver = Boolean(userBranchId && transfer.sourceBranchId && userBranchId === transfer.sourceBranchId)
      const isContextSender = Boolean(userBranchId && transfer.destBranchId && userBranchId === transfer.destBranchId)

      if (userBranchId && !isContextReceiver && !isContextSender) {
        // Active branch context is an unrelated third branch: ZERO permissions on this inter-branch transfer
        return {
          approve: false,
          reject: false,
          allocate: false,
          readyForDispatch: false,
          dispatch: false,
          cancel: false,
          receive: false,
        }
      }

      if (isContextReceiver && !isContextSender) {
        // Requesting store context (RECEIVER): only receiver actions allowed!
        return {
          approve: false,
          reject: false,
          allocate: false,
          readyForDispatch: false,
          dispatch: false,
          cancel: canTransferReceiver || canApproveReceiver,
          receive: canTransferReceiver || canApproveReceiver,
        }
      }

      if (isContextSender && !isContextReceiver) {
        // Supplying store context (SENDER): only sender actions allowed!
        return {
          approve: canApproveSender || canTransferSender,
          reject: canApproveSender || canTransferSender,
          allocate: canTransferSender || canApproveSender,
          readyForDispatch: canTransferSender || canApproveSender,
          dispatch: canTransferSender || canApproveSender,
          cancel: false,
          receive: false,
        }
      }

      return {
        // Sender-only actions (Supplying branch / destBranchId):
        approve: canApproveSender || canTransferSender,
        reject: canApproveSender || canTransferSender,
        allocate: canTransferSender || canApproveSender,
        readyForDispatch: canTransferSender || canApproveSender,
        dispatch: canTransferSender || canApproveSender,
        // Receiver-only actions (Requesting branch / sourceBranchId):
        cancel: canTransferReceiver || canApproveReceiver,
        receive: canTransferReceiver || canApproveReceiver,
      }
    }

    // Intra-branch (same branch): Only the same branch manager / staff can receive
    const sameBranchId = transfer.destBranchId || transfer.sourceBranchId
    const canApprove = hasBranchPermission(StandardPermissions.INVENTORY_APPROVE, sameBranchId)
    const canTransfer = hasBranchPermission(StandardPermissions.INVENTORY_TRANSFER, sameBranchId)

    return {
      approve: canApprove,
      reject: canApprove,
      allocate: canTransfer,
      readyForDispatch: canTransfer,
      cancel: canTransfer,
      dispatch: canTransfer,
      receive: canTransfer,
    }
  }

  // ─── Inventory Items Listing & Search ─────────────────────────────────────
  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope<Prisma.InventoryItemWhereInput>(req, res, StandardPermissions.INVENTORY_VIEW)
      const page = req.query.page ? Number(req.query.page) : 1
      const limit = req.query.limit ? Number(req.query.limit) : 25
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined
      const warehouseId = typeof req.query.warehouseId === 'string' ? req.query.warehouseId.trim() : undefined
      const locationId = typeof req.query.locationId === 'string' ? req.query.locationId.trim() : undefined
      const itemType = typeof req.query.itemType === 'string' ? req.query.itemType.trim() : undefined
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : undefined
      const eligibleOnly = req.query.eligibleOnly === 'true'
      const branchId = typeof req.query.branchId === 'string' ? req.query.branchId.trim() : undefined
      const sortBy = typeof req.query.sortBy === 'string' && ['createdAt', 'updatedAt'].includes(req.query.sortBy.trim()) ? (req.query.sortBy.trim() as 'createdAt' | 'updatedAt') : undefined
      const sortOrder = typeof req.query.sortOrder === 'string' && ['asc', 'desc'].includes(req.query.sortOrder.trim().toLowerCase()) ? (req.query.sortOrder.trim().toLowerCase() as 'asc' | 'desc') : undefined
      const startDate = typeof req.query.startDate === 'string' && !isNaN(Date.parse(req.query.startDate)) ? req.query.startDate : undefined
      const endDate = typeof req.query.endDate === 'string' && !isNaN(Date.parse(req.query.endDate)) ? req.query.endDate : undefined

      const result = await this.service.listItems(scope, {
        page,
        limit,
        search,
        branchId,
        warehouseId,
        locationId,
        itemType,
        status,
        eligibleOnly,
        sortBy,
        sortOrder,
        startDate,
        endDate,
      })

      res.json(createSuccessResponse(result.items, 'Inventory items retrieved successfully.', {
        ...result.meta,
        requestId: req.id,
      }))
    } catch (err) {
      next(err)
    }
  }

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractTenantScope<Prisma.InventoryItemWhereInput>(req, res, StandardPermissions.INVENTORY_VIEW)
      const record = await this.service.getItemById(id, scope)
      res.json(createSuccessResponse(record, 'Inventory item details retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  lookup = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const identifier =
        (req.query.q as string) ||
        (req.query.sku as string) ||
        (req.query.barcode as string) ||
        (req.query.itemCode as string) ||
        (req.query.query as string) ||
        ''
      if (!identifier.trim()) {
        throw new BadRequestError('Search query or identifier is required.')
      }
      const scope = this.extractTenantScope<Prisma.InventoryItemWhereInput>(req, res, StandardPermissions.INVENTORY_VIEW)
      const record = await this.service.lookupBarcodeOrSku(identifier.trim(), scope)
      res.json(createSuccessResponse(record, 'Inventory item lookup successful.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  // ─── Stock Receipts ───────────────────────────────────────────────────────
  nextItemCode = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const itemType = typeof req.query.type === 'string' ? req.query.type.trim() : ''
      const requestedCompanyId = typeof req.query.companyId === 'string' ? req.query.companyId.trim() : undefined
      const companyId = this.resolveCompanyId(req, res, StandardPermissions.INVENTORY_CREATE, requestedCompanyId)
      const reservation = await this.service.reserveNextItemCode(companyId, itemType)
      res.json(createSuccessResponse(reservation, 'Next Item Code reserved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  receiveStock = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      const requestedCompanyId = typeof req.body.companyId === 'string' ? req.body.companyId.trim() : undefined
      const targetCompanyId = this.resolveCompanyId(req, res, StandardPermissions.INVENTORY_CREATE, requestedCompanyId)
      const requestedBranchId = typeof req.body.branchId === 'string' ? req.body.branchId.trim() : undefined
      const companyGrant = user?.grants.find(grant =>
        grant.companyId === targetCompanyId && grant.permissions.includes(StandardPermissions.INVENTORY_CREATE),
      )
      if (requestedBranchId && companyGrant?.branchId && requestedBranchId !== companyGrant.branchId) {
        throw new ForbiddenError('You do not have permission to receive stock in this branch.')
      }
      const targetBranchId = requestedBranchId || companyGrant?.branchId

      const result = await this.service.receiveStock({
        ...req.body,
        companyId: targetCompanyId,
        branchId: targetBranchId,
      }, user?.id)

      res.status(201).json(createSuccessResponse(result, 'Stock received and ledger updated successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  // ─── Stock Issues ─────────────────────────────────────────────────────────
  issueStock = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      const scope = this.extractTenantScope<Prisma.InventoryItemWhereInput>(req, res, StandardPermissions.INVENTORY_CREATE)
      const result = await this.service.issueStock(req.body, scope, user?.id)

      res.status(201).json(createSuccessResponse(result, 'Stock issued and ledger updated successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  // ─── Transfers ────────────────────────────────────────────────────────────
  getEligibleTransferBranches = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (typeof res.set === 'function') {
        res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate')
        res.set('Pragma', 'no-cache')
        res.set('Expires', '0')
      }
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      if (!user) throw new ForbiddenError('Authentication required to retrieve eligible transfer branches.')

      const hasTransferPerm = user.grants.some(g =>
        g.permissions.includes(StandardPermissions.INVENTORY_TRANSFER) ||
        g.permissions.includes(StandardPermissions.INVENTORY_VIEW) ||
        g.permissions.includes(StandardPermissions.BRANCHES_VIEW),
      )
      if (!hasTransferPerm) {
        throw new ForbiddenError('You do not have permission to access transfer branches.')
      }

      const userCompanyIds = Array.from(new Set(user.grants.map(g => g.companyId).filter((id): id is string => Boolean(id))))
      const requestedCompanyId = typeof req.query.companyId === 'string' ? req.query.companyId.trim() : ''
      const companyId = (requestedCompanyId && userCompanyIds.includes(requestedCompanyId))
        ? requestedCompanyId
        : userCompanyIds[0]
      if (!companyId) {
        throw new ForbiddenError('You do not have access to any company.')
      }

      const requestedBranch = extractRequestedBranchId(req)
      const currentBranchId = typeof req.query.currentBranchId === 'string'
        ? req.query.currentBranchId.trim()
        : (typeof req.query.sourceBranchId === 'string'
          ? req.query.sourceBranchId.trim()
          : (typeof req.query.excludeBranchId === 'string'
            ? req.query.excludeBranchId.trim()
            : requestedBranch))

      // In an inter-branch transfer workflow, any user with transfer/inventory/branches permission in their authorized
      // company may view all active branches within that company to select as a destination/requested-from branch.
      const branches = await this.branchSvc.list({
        companyId,
        status: 'ACTIVE',
      })

      const excludeBranch = req.query.excludeCurrent !== 'false'
      const eligibleBranches = excludeBranch && currentBranchId
        ? branches.filter(b => b.id !== currentBranchId)
        : branches

      const mappedBranches = eligibleBranches.map(b => ({
        id: b.id,
        name: b.name,
        code: b.code,
        status: b.status,
      }))

      res.json(createSuccessResponse({
        branches: mappedBranches,
        total: mappedBranches.length,
      }, 'Eligible transfer branches retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  requestTransfer = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      if (!user) throw new ForbiddenError('Authentication required to request a transfer.')
      const transferGrant = user.grants.find(grant => grant.permissions.includes(StandardPermissions.INVENTORY_TRANSFER))
      const userCompanyIds = Array.from(new Set(user.grants.map(g => g.companyId).filter((id): id is string => Boolean(id))))
      const requestedCompanyId = typeof req.body.companyId === 'string' ? req.body.companyId.trim() : ''
      const targetCompanyId = (requestedCompanyId && userCompanyIds.includes(requestedCompanyId))
        ? requestedCompanyId
        : (transferGrant?.companyId || userCompanyIds[0])
      if (!targetCompanyId) throw new ForbiddenError('A permitted company is required to request a transfer.')
      const terms = buildTenantScopeTerms(user.grants, StandardPermissions.INVENTORY_TRANSFER, { companyId: targetCompanyId })
      if (!terms?.length) throw new ForbiddenError('You do not have permission to transfer stock for this company.')
      const warehouseScope: Prisma.WarehouseWhereInput = { OR: terms }

      if (req.body.directDispatch && req.body.transferType === 'INTER_BRANCH') {
        throw new BadRequestError('Direct dispatch is only permitted for same-branch intra-warehouse transfers.')
      }

      let resolvedSourceBranchId: string | undefined = undefined

      if (req.body.transferType === 'INTER_BRANCH') {
        const destBranchId = typeof req.body.destBranchId === 'string' ? req.body.destBranchId.trim() : ''
        if (!destBranchId) {
          throw new BadRequestError('Destination branch is required for inter-branch transfers.')
        }

        let sourceBranchId = typeof req.body.sourceBranchId === 'string'
          ? req.body.sourceBranchId.trim()
          : (extractRequestedBranchId(req) || undefined)

        if (sourceBranchId === '__company__' || sourceBranchId === '__all__') {
          sourceBranchId = undefined
        }

        // For branch-scoped users, default to their authorized branch if none was provided
        if (!sourceBranchId && !isOrganizationAdmin(user)) {
          const authorizedBranchIds = getUserAuthorizedBranchIds(user)
          if (authorizedBranchIds.length === 1) {
            sourceBranchId = authorizedBranchIds[0]
          }
        }

        if (sourceBranchId && destBranchId === sourceBranchId) {
          throw new BadRequestError('Inter-branch transfers require distinct source and destination branches.')
        }

        if (sourceBranchId && !isUserAuthorizedForBranch(user, sourceBranchId)) {
          throw new ForbiddenError('You do not have permission to initiate transfers from this source branch.')
        }

        resolvedSourceBranchId = sourceBranchId

        const destBranch = (await this.branchSvc.getById(destBranchId).catch(() => null))
          || (await prisma.branch.findFirst({
            where: { id: destBranchId, companyId: targetCompanyId, status: 'ACTIVE' },
          }).catch(() => null))
        if (!destBranch || destBranch.companyId !== targetCompanyId || destBranch.status !== 'ACTIVE') {
          throw new BadRequestError('Destination branch not found, inactive, or belongs to another company.')
        }
      }

      const record = await this.service.requestTransfer({
        ...req.body,
        ...(req.body.transferType === 'INTER_BRANCH' ? { sourceBranchId: resolvedSourceBranchId || null } : {}),
        companyId: targetCompanyId,
      }, user.id, warehouseScope)

      const message = record.status === 'TRANSFERRED'
        ? 'Stock transfer directly dispatched successfully.'
        : 'Stock transfer requested successfully.'
      res.status(201).json(createSuccessResponse(record, message, { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  listTransfers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTransferScope(req, res, StandardPermissions.INVENTORY_VIEW)
      const page = Math.max(1, Number(req.query.page) || 1)
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25))
      const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 120) : undefined
      const status = typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : undefined
      const validStatuses = [
        'REQUESTED',
        'ACCEPTED',
        'APPROVED',
        'PREPARING',
        'READY_FOR_DISPATCH',
        'IN_TRANSIT',
        'TRANSFERRED',
        'RECEIVED',
        'REJECTED',
        'CANCELLED',
      ]
      if (status) {
        const statuses = status.split(',').map(s => s.trim().toUpperCase()).filter(Boolean)
        for (const s of statuses) {
          if (!validStatuses.includes(s)) {
            throw new BadRequestError(`Choose a valid stock transfer status. '${s}' is invalid.`)
          }
        }
      }
      const transferType = (req.query.transferType === 'INTRA_BRANCH' || req.query.transferType === 'INTER_BRANCH')
        ? req.query.transferType
        : undefined
      const category = (req.query.category === 'READY_MADE' || req.query.category === 'LOOSE' || req.query.category === 'ALL')
        ? (req.query.category as 'READY_MADE' | 'LOOSE' | 'ALL')
        : undefined
      const direction = (req.query.direction === 'OUTGOING' || req.query.direction === 'INCOMING')
        ? req.query.direction
        : undefined
      const from = typeof req.query.from === 'string' ? new Date(req.query.from) : undefined
      const to = typeof req.query.to === 'string' ? new Date(req.query.to) : undefined
      if ((from && Number.isNaN(from.getTime())) || (to && Number.isNaN(to.getTime())) || (from && to && from > to)) throw new BadRequestError('Choose a valid transfer date range.')
      const sourceWarehouseId = typeof req.query.sourceWarehouseId === 'string' ? req.query.sourceWarehouseId : undefined
      const destWarehouseId = typeof req.query.destWarehouseId === 'string' ? req.query.destWarehouseId : undefined
      const sourceBranchId = typeof req.query.sourceBranchId === 'string' ? req.query.sourceBranchId : undefined
      const destBranchId = typeof req.query.destBranchId === 'string' ? req.query.destBranchId : undefined

      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      const userBranchId = extractRequestedBranchId(req)
        || user?.grants.find(g => g.branchId)?.branchId

      const result = await this.service.listTransfers(scope, {
        page,
        limit,
        ...(search ? { search } : {}),
        ...(status ? { status } : {}),
        ...(transferType ? { transferType } : {}),
        ...(category ? { category } : {}),
        ...(sourceWarehouseId ? { sourceWarehouseId } : {}),
        ...(destWarehouseId ? { destWarehouseId } : {}),
        ...(sourceBranchId ? { sourceBranchId } : {}),
        ...(destBranchId ? { destBranchId } : {}),
        ...(direction ? { direction, userBranchId } : {}),
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
        overdue: req.query.overdue === 'true',
      })
      const items = result.items.map(transfer => ({ ...transfer, actionPermissions: this.transferActionPermissions(user, transfer, userBranchId) }))
      res.json(createSuccessResponse(items, 'Stock transfers retrieved successfully.', { ...result.meta, requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  transferSummary = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTransferScope(req, res, StandardPermissions.INVENTORY_VIEW)
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      const userBranchId = extractRequestedBranchId(req)
        || user?.grants.find(g => g.branchId)?.branchId
      const summary = await this.service.getTransferSummary(scope, userBranchId)
      res.json(createSuccessResponse(summary, 'Stock transfer metrics retrieved successfully.', { requestId: req.id }))
    } catch (err) { next(err) }
  }

  getTransfer = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTransferScope(req, res, StandardPermissions.INVENTORY_VIEW)
      const record = await this.service.getTransfer(req.params.id as string, scope)
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      const userBranchId = extractRequestedBranchId(req)
        || user?.grants.find(g => g.branchId)?.branchId
      res.json(createSuccessResponse({ ...record, actionPermissions: this.transferActionPermissions(user, record, userBranchId) }, 'Stock transfer details retrieved successfully.', { requestId: req.id }))
    } catch (err) { next(err) }
  }

  approveTransfer = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      if (!user) throw new ForbiddenError('Authentication required.')

      const companyScope = this.extractTransferMutationScope(req, res, StandardPermissions.INVENTORY_VIEW)
      const existing = await this.service.getTransfer(id, companyScope)

      const activeBranchId = extractRequestedBranchId(req)
      if (!activeBranchId) {
        throw new BadRequestError('Active branch context (x-branch-id) is required to accept this transfer.')
      }
      if (!isUserAuthorizedForBranch(user, activeBranchId)) {
        throw new ForbiddenError('You are not authorized for the requested branch context.')
      }

      if (existing.status !== 'REQUESTED') {
        throw new BadRequestError(`Cannot accept transfer in '${existing.status}' status. Only pending REQUESTED transfers can be accepted.`)
      }

      if (existing.transferType === 'INTER_BRANCH') {
        if (!existing.destBranchId || activeBranchId !== existing.destBranchId) {
          throw new ForbiddenError('Only authorized supplying branch users (sender) can accept this inter-branch transfer request.')
        }
      } else {
        const sameBranch = existing.destBranchId || existing.sourceBranchId
        if (sameBranch && activeBranchId !== sameBranch) {
          throw new ForbiddenError('Only the assigned branch can approve this transfer.')
        }
      }

      const permissions = this.transferActionPermissions(user, existing, activeBranchId)
      if (!permissions.approve) {
        throw new ForbiddenError('Only authorized supplying branch users (sender) can accept this inter-branch transfer request.')
      }

      const allocation = req.body && typeof req.body === 'object' ? req.body : undefined
      const record = await this.service.approveTransfer(id, user.id, companyScope, allocation)
      res.json(createSuccessResponse(record, 'Stock transfer approved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  allocateTransfer = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      if (!user) throw new ForbiddenError('Authentication required.')

      const companyScope = this.extractTransferMutationScope(req, res, StandardPermissions.INVENTORY_VIEW)
      const existing = await this.service.getTransfer(id, companyScope)

      const activeBranchId = extractRequestedBranchId(req)
      if (!activeBranchId) {
        throw new BadRequestError('Active branch context (x-branch-id) is required to allocate stock for this transfer.')
      }
      if (!isUserAuthorizedForBranch(user, activeBranchId)) {
        throw new ForbiddenError('You are not authorized for the requested branch context.')
      }

      if (existing.transferType === 'INTER_BRANCH') {
        if (!existing.destBranchId || activeBranchId !== existing.destBranchId) {
          throw new ForbiddenError('Only the authorized supplying branch (sender) can allocate stock for this transfer.')
        }
      } else {
        const sameBranch = existing.destBranchId || existing.sourceBranchId
        if (sameBranch && activeBranchId !== sameBranch) {
          throw new ForbiddenError('Only the assigned branch can allocate stock for this transfer.')
        }
      }

      const permissions = this.transferActionPermissions(user, existing, activeBranchId)
      if (!permissions.allocate) {
        throw new ForbiddenError('Only the authorized supplying branch (sender) can allocate stock for this transfer.')
      }

      const body = stockTransferAllocateSchema.parse(req.body)
      const record = await this.service.allocateTransfer(id, user.id, companyScope, body)
      res.json(createSuccessResponse(record, 'Stock allocated successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  markReadyForDispatch = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      if (!user) throw new ForbiddenError('Authentication required.')

      const companyScope = this.extractTransferMutationScope(req, res, StandardPermissions.INVENTORY_VIEW)
      const existing = await this.service.getTransfer(id, companyScope)

      const activeBranchId = extractRequestedBranchId(req)
      if (!activeBranchId) {
        throw new BadRequestError('Active branch context (x-branch-id) is required to mark this transfer ready for dispatch.')
      }
      if (!isUserAuthorizedForBranch(user, activeBranchId)) {
        throw new ForbiddenError('You are not authorized for the requested branch context.')
      }

      if (existing.transferType === 'INTER_BRANCH') {
        if (!existing.destBranchId || activeBranchId !== existing.destBranchId) {
          throw new ForbiddenError('Only the authorized supplying branch (sender) can mark this transfer ready for dispatch.')
        }
      }

      const permissions = this.transferActionPermissions(user, existing, activeBranchId)
      if (!permissions.readyForDispatch) {
        throw new ForbiddenError('Only the authorized supplying branch (sender) can mark this transfer ready for dispatch.')
      }

      const record = await this.service.markReadyForDispatch(id, user.id, companyScope)
      res.json(createSuccessResponse(record, 'Transfer marked ready for dispatch.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  dispatchTransfer = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      if (!user) throw new ForbiddenError('Authentication required.')

      const companyScope = this.extractTransferMutationScope(req, res, StandardPermissions.INVENTORY_VIEW)
      const existing = await this.service.getTransfer(id, companyScope)

      const activeBranchId = extractRequestedBranchId(req)
      if (!activeBranchId) {
        throw new BadRequestError('Active branch context (x-branch-id) is required to dispatch this transfer.')
      }
      if (!isUserAuthorizedForBranch(user, activeBranchId)) {
        throw new ForbiddenError('You are not authorized for the requested branch context.')
      }

      if (existing.transferType === 'INTER_BRANCH') {
        throw new BadRequestError('Inter-branch stock transfers must be dispatched from Logistics Transit Dispatches.')
      }

      const permissions = this.transferActionPermissions(user, existing, activeBranchId)
      if (!permissions.dispatch) {
        throw new ForbiddenError('Only authorized supplying branch users (sender) can dispatch this transfer.')
      }

      const record = await this.service.dispatchTransfer(id, user.id, companyScope)
      res.json(createSuccessResponse(record, 'Stock transfer dispatched successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  cancelTransfer = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      if (!user) throw new ForbiddenError('Authentication required.')

      const companyScope = this.extractTransferMutationScope(req, res, StandardPermissions.INVENTORY_VIEW)
      const existing = await this.service.getTransfer(id, companyScope)

      const activeBranchId = extractRequestedBranchId(req)
      if (!activeBranchId) {
        throw new BadRequestError('Active branch context (x-branch-id) is required to cancel this transfer.')
      }
      if (!isUserAuthorizedForBranch(user, activeBranchId)) {
        throw new ForbiddenError('You are not authorized for the requested branch context.')
      }

      if (['TRANSFERRED', 'RECEIVED', 'REJECTED', 'CANCELLED'].includes(existing.status)) {
        throw new BadRequestError(`Cannot cancel transfer in '${existing.status}' status.`)
      }

      if (existing.transferType === 'INTER_BRANCH') {
        if (!existing.sourceBranchId || activeBranchId !== existing.sourceBranchId) {
          throw new ForbiddenError('Only authorized requesting branch users (receiver) can cancel this transfer request.')
        }
      } else {
        const sameBranch = existing.sourceBranchId || existing.destBranchId
        if (sameBranch && activeBranchId !== sameBranch) {
          throw new ForbiddenError('Only the assigned branch can cancel this transfer.')
        }
      }

      const permissions = this.transferActionPermissions(user, existing, activeBranchId)
      if (!permissions.cancel) {
        throw new ForbiddenError('Only authorized requesting branch users (receiver) can cancel this transfer request.')
      }

      const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : ''
      if (!reason) throw new BadRequestError('A cancellation reason is required.')

      const record = await this.service.cancelTransferWithReason(id, user.id, reason, companyScope)
      res.json(createSuccessResponse(record, 'Stock transfer cancelled successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  rejectTransfer = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      if (!user) throw new ForbiddenError('Authentication required.')

      const companyScope = this.extractTransferMutationScope(req, res, StandardPermissions.INVENTORY_VIEW)
      const existing = await this.service.getTransfer(id, companyScope)

      const activeBranchId = extractRequestedBranchId(req)
      if (!activeBranchId) {
        throw new BadRequestError('Active branch context (x-branch-id) is required to reject this transfer.')
      }
      if (!isUserAuthorizedForBranch(user, activeBranchId)) {
        throw new ForbiddenError('You are not authorized for the requested branch context.')
      }

      if (existing.status !== 'REQUESTED') {
        throw new BadRequestError(`Cannot reject transfer in '${existing.status}' status. Only pending REQUESTED transfers can be rejected.`)
      }

      if (existing.transferType === 'INTER_BRANCH') {
        if (!existing.destBranchId || activeBranchId !== existing.destBranchId) {
          throw new ForbiddenError('Only authorized supplying branch users (sender) can reject this inter-branch transfer request.')
        }
      } else {
        const sameBranch = existing.destBranchId || existing.sourceBranchId
        if (sameBranch && activeBranchId !== sameBranch) {
          throw new ForbiddenError('Only the assigned branch can reject this transfer.')
        }
      }

      const permissions = this.transferActionPermissions(user, existing, activeBranchId)
      if (!permissions.reject) {
        throw new ForbiddenError('Only authorized supplying branch users (sender) can reject this inter-branch transfer request.')
      }

      const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : ''
      if (!reason) throw new BadRequestError('A rejection reason is required.')

      const record = await this.service.rejectTransfer(id, user.id, reason, companyScope)
      res.json(createSuccessResponse(record, 'Stock transfer rejected successfully.', { requestId: req.id }))
    } catch (err) { next(err) }
  }

  receiveTransfer = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      if (!user) throw new ForbiddenError('Authentication required.')

      const companyScope = this.extractTransferMutationScope(req, res, StandardPermissions.INVENTORY_VIEW)
      const existing = await this.service.getTransfer(id, companyScope)

      const activeBranchId = extractRequestedBranchId(req)
      if (!activeBranchId) {
        throw new BadRequestError('Active branch context (x-branch-id) is required to receive this transfer.')
      }
      if (!isUserAuthorizedForBranch(user, activeBranchId)) {
        throw new ForbiddenError('You are not authorized for the requested branch context.')
      }

      if (existing.transferType === 'INTER_BRANCH') {
        if (!existing.sourceBranchId || activeBranchId !== existing.sourceBranchId) {
          throw new ForbiddenError('Only authorized requesting branch users (receiver) can confirm receipt of this inter-branch transfer.')
        }
      } else {
        const sameBranch = existing.destBranchId || existing.sourceBranchId
        if (sameBranch && activeBranchId !== sameBranch) {
          throw new ForbiddenError('Only the assigned branch can receive this transfer.')
        }
      }

      const permissions = this.transferActionPermissions(user, existing, activeBranchId)
      if (!permissions.receive) {
        throw new ForbiddenError('Only authorized requesting branch users (receiver) can confirm receipt of this inter-branch transfer.')
      }

      const discrepancyNotes = typeof req.body?.discrepancyNotes === 'string' ? req.body.discrepancyNotes.trim() : undefined
      const record = await this.service.receiveTransfer(id, user.id, companyScope, {
        discrepancyNotes,
        ...(Array.isArray(req.body?.items) ? { items: req.body.items } : {}),
      })
      res.json(createSuccessResponse(record, 'Stock transfer received and relocated successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  // ─── Adjustments ──────────────────────────────────────────────────────────
  listAdjustments = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope<Prisma.StockAdjustmentWhereInput>(req, res, StandardPermissions.INVENTORY_VIEW)
      const page = req.query.page ? Number(req.query.page) : 1
      const limit = req.query.limit ? Number(req.query.limit) : 25
      const reason = typeof req.query.reason === 'string' ? req.query.reason.trim() : undefined

      const result = await this.service.listAdjustments(scope, { page, limit, reason })
      res.json(createSuccessResponse(result.items, 'Stock adjustments retrieved successfully.', {
        ...result.meta,
        requestId: req.id,
      }))
    } catch (err) {
      next(err)
    }
  }

  createAdjustment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      const requestedCompanyId = typeof req.body.companyId === 'string' ? req.body.companyId.trim() : undefined
      let targetCompanyId = requestedCompanyId
      let targetBranchId = typeof req.body.branchId === 'string' ? req.body.branchId.trim() : undefined

      if (user && user.grants && user.grants.length > 0) {
        targetCompanyId = this.resolveCompanyId(req, res, StandardPermissions.INVENTORY_ADJUST, requestedCompanyId)
        const companyGrant = user.grants.find(grant =>
          grant.companyId === targetCompanyId && grant.permissions.includes(StandardPermissions.INVENTORY_ADJUST),
        )
        if (targetBranchId && companyGrant?.branchId && targetBranchId !== companyGrant.branchId) {
          throw new ForbiddenError('You do not have permission to adjust stock in this branch.')
        }
        targetBranchId = targetBranchId || companyGrant?.branchId
      } else if (!targetCompanyId) {
        targetCompanyId = 'default-company'
      }

      const record = await this.service.createAdjustment({
        ...req.body,
        companyId: targetCompanyId,
        branchId: targetBranchId,
      }, user?.id || 'system')

      res.status(201).json(createSuccessResponse(record, 'Stock adjustment recorded successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  updateAdjustment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      const userId = user?.id || 'system'
      const scope = this.extractTenantScope<Prisma.StockAdjustmentWhereInput>(req, res, StandardPermissions.INVENTORY_ADJUST)
      const id = req.params.id as string
      const record = await this.service.updateAdjustment(id, req.body, userId, scope)
      res.json(createSuccessResponse(record, 'Stock adjustment updated successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  getAdjustmentHistory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope<Prisma.StockAdjustmentWhereInput>(req, res, StandardPermissions.INVENTORY_VIEW)
      const id = req.params.id as string
      const result = await this.service.getAdjustmentHistory(id, scope)
      res.json(createSuccessResponse(result, 'Stock adjustment history retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  // ─── Stock Count Sessions ─────────────────────────────────────────────────
  listCountSessions = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractCountSessionScope(req, res, StandardPermissions.INVENTORY_VIEW)
      const page = req.query.page ? Number(req.query.page) : 1
      const limit = req.query.limit ? Number(req.query.limit) : 25
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : undefined

      const result = await this.service.listCountSessions(scope, { page, limit, status })
      res.json(createSuccessResponse(result.items, 'Stock count sessions retrieved successfully.', {
        ...result.meta,
        requestId: req.id,
      }))
    } catch (err) {
      next(err)
    }
  }

  getCountSessionById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractCountSessionScope(req, res, StandardPermissions.INVENTORY_VIEW)
      const record = await this.service.getCountSessionById(id, scope)
      res.json(createSuccessResponse(record, 'Stock count session details retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  createCountSession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      const requestedCompanyId = typeof req.body.companyId === 'string' ? req.body.companyId.trim() : undefined
      const targetCompanyId = this.resolveCompanyId(
        req,
        res,
        [StandardPermissions.INVENTORY_ADJUST, StandardPermissions.INVENTORY_CREATE],
        requestedCompanyId,
      )

      const requestedBranchId = typeof req.body.branchId === 'string' ? req.body.branchId.trim() : undefined
      const companyGrant = user?.grants.find(grant =>
        grant.companyId === targetCompanyId &&
        (grant.permissions.includes(StandardPermissions.INVENTORY_ADJUST) ||
         grant.permissions.includes(StandardPermissions.INVENTORY_CREATE)),
      )
      if (requestedBranchId && companyGrant?.branchId && requestedBranchId !== companyGrant.branchId) {
        throw new ForbiddenError('You do not have permission to count inventory in this branch.')
      }
      const targetBranchId = requestedBranchId || companyGrant?.branchId

      const record = await this.service.createCountSession({
        ...req.body,
        companyId: targetCompanyId,
        branchId: targetBranchId,
      }, user?.id || 'system')

      res.status(201).json(createSuccessResponse(record, 'Stock count session initiated successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  searchCountItem = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const sessionId = req.params.id as string
      const identifier =
        (req.query.q as string) ||
        (req.query.sku as string) ||
        (req.query.barcode as string) ||
        (req.query.itemCode as string) ||
        (req.query.query as string) ||
        ''
      if (!identifier.trim()) {
        throw new BadRequestError('Search query or barcode is required.')
      }
      const scope = this.extractCountSessionScope(req, res, StandardPermissions.INVENTORY_VIEW)
      const result = await this.service.searchCountItem(sessionId, identifier.trim(), scope)
      res.json(createSuccessResponse(result, result.message, { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  recordCountItem = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const sessionId = req.params.id as string
      const itemId = req.params.itemId as string
      const scope = this.extractCountSessionScope(req, res, StandardPermissions.INVENTORY_UPDATE)
      const record = await this.service.updateCountItem(sessionId, itemId, req.body, scope)
      res.json(createSuccessResponse(record, 'Count item recorded successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  approveCountSession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      const scope = this.extractCountSessionScope(req, res, StandardPermissions.INVENTORY_APPROVE)
      const record = await this.service.approveCountSession(id, user?.id || 'system', scope)
      res.json(createSuccessResponse(record, 'Stock count session approved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  reopenCountSession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      const notes = typeof req.body.notes === 'string' ? req.body.notes : undefined
      const scope = this.extractCountSessionScope(req, res, StandardPermissions.INVENTORY_APPROVE)
      const record = await this.service.reopenCountSession(id, user?.id || 'system', notes, scope)
      res.json(createSuccessResponse(record, 'Stock count session reopened for recount successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  // ─── Balances & Ledgers ───────────────────────────────────────────────────
  getStockBalances = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope<Prisma.StockBalanceWhereInput>(req, res, StandardPermissions.INVENTORY_VIEW)
      const records = await this.service.getStockBalances(scope)
      res.json(createSuccessResponse(records, 'Stock balances retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  getLedgerMovements = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope<Prisma.InventoryLedgerWhereInput>(req, res, StandardPermissions.INVENTORY_VIEW)
      const page = req.query.page ? Number(req.query.page) : 1
      const limit = req.query.limit ? Number(req.query.limit) : 25
      const movementType = typeof req.query.movementType === 'string' ? req.query.movementType.trim() : undefined
      const warehouseId = typeof req.query.warehouseId === 'string' ? req.query.warehouseId.trim() : undefined
      const metalType = typeof req.query.metalType === 'string' ? req.query.metalType.trim() : undefined
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined

      const result = await this.service.getLedgerMovements(scope, {
        page,
        limit,
        movementType,
        warehouseId,
        metalType,
        search,
      })
      res.json(createSuccessResponse(result.items, 'Inventory ledger movements retrieved successfully.', {
        ...result.meta,
        requestId: req.id,
      }))
    } catch (err) {
      next(err)
    }
  }

  // ─── Low Stock Alerts ─────────────────────────────────────────────────────
  setLowStockThreshold = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      const targetCompanyId = req.body.companyId || user?.grants?.[0]?.companyId
      const targetBranchId = req.body.branchId || user?.grants?.[0]?.branchId
      if (targetBranchId && user && !isUserAuthorizedForBranch(user, targetBranchId)) {
        throw new ForbiddenError('You do not have permission to manage inventory in this branch.')
      }

      const record = await this.service.setLowStockThreshold({
        ...req.body,
        companyId: targetCompanyId,
        branchId: targetBranchId,
      })

      res.status(201).json(createSuccessResponse(record, 'Low stock threshold configured successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  getLowStockAlerts = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      const companyId = (req.query.companyId as string) || user?.grants?.[0]?.companyId
      if (!companyId) {
        throw new ForbiddenError('Company scope is required for low stock alerts.')
      }

      const alerts = await this.service.getLowStockAlerts(companyId)
      res.json(createSuccessResponse(alerts, 'Low stock alerts retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  // ─── Summary & KPIs ───────────────────────────────────────────────────────
  getSummary = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope<Prisma.InventoryItemWhereInput>(req, res, StandardPermissions.INVENTORY_VIEW)
      const metrics = await this.service.getSummaryMetrics(scope)
      res.json(createSuccessResponse(metrics, 'Inventory summary metrics retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  // ─── Reconciliation Report ────────────────────────────────────────────────
  getReconciliation = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope<Prisma.InventoryItemWhereInput>(req, res, StandardPermissions.INVENTORY_VIEW)
      const warehouseId = typeof req.query.warehouseId === 'string' ? req.query.warehouseId.trim() : undefined

      const report = await this.service.getReconciliationReport(scope, warehouseId)
      res.json(createSuccessResponse(report, 'Inventory reconciliation report generated successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  // ─── Ready-Made Finished Jewellery ─────────────────────────────────────────
  createReadyMadeJewellery = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      const companyId = (req.body.companyId as string) || (req.query.companyId as string) || user?.grants[0]?.companyId
      if (!companyId) {
        throw new BadRequestError('Company ID is required to receive ready-made finished jewellery.')
      }
      const branchId = (req.body.branchId as string) || (req.query.branchId as string) || user?.grants[0]?.branchId
      if (branchId && user && !isUserAuthorizedForBranch(user, branchId)) {
        throw new ForbiddenError('You do not have permission to manage inventory in this branch.')
      }

      const result = await this.service.createReadyMadeJewellery(req.body, companyId, branchId, user?.id)
      res.status(201).json(createSuccessResponse(result, result.message, { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  listReadyMadeJewellery = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      const companyId = (req.query.companyId as string) || user?.grants[0]?.companyId
      if (!companyId) {
        throw new BadRequestError('Company ID is required.')
      }
      const branchId = (req.query.branchId as string) || user?.grants[0]?.branchId
      if (branchId && user && !isUserAuthorizedForBranch(user, branchId)) {
        throw new ForbiddenError('You do not have permission to view inventory in this branch.')
      }

      const items = await this.service.listReadyMadeJewellery(
        { companyId, ...(branchId ? { branchId } : {}) },
        {
          metalType: req.query.metalType,
          status: req.query.status,
          productType: req.query.productType,
          purity: req.query.purity,
          warehouseId: req.query.warehouseId,
          search: req.query.search,
          limit: req.query.limit,
        }
      )
      res.json(createSuccessResponse(items, 'Ready-made jewellery retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  // ─── Quick Generic Item (Loose Bullion & Workshop Raw Materials) ────────────
  createGenericMaterial = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      const companyId = (req.body.companyId as string) || (req.query.companyId as string) || user?.grants[0]?.companyId
      if (!companyId) {
        throw new BadRequestError('Company ID is required to inward generic material or bullion.')
      }
      const branchId = (req.body.branchId as string) || (req.query.branchId as string) || user?.grants[0]?.branchId
      if (branchId && user && !isUserAuthorizedForBranch(user, branchId)) {
        throw new ForbiddenError('You do not have permission to manage inventory in this branch.')
      }

      const result = await this.service.createGenericMaterial(req.body, companyId, branchId, user?.id)
      res.status(201).json(createSuccessResponse(result, result.message, { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  listGenericMaterials = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      const companyId = (req.query.companyId as string) || user?.grants[0]?.companyId
      if (!companyId) {
        throw new BadRequestError('Company ID is required.')
      }
      const branchId = (req.query.branchId as string) || user?.grants[0]?.branchId
      if (branchId && user && !isUserAuthorizedForBranch(user, branchId)) {
        throw new ForbiddenError('You do not have permission to view inventory in this branch.')
      }

      const items = await this.service.listGenericMaterials(
        { companyId, ...(branchId ? { branchId } : {}) },
        {
          materialCategory: req.query.materialCategory,
          metalType: req.query.metalType,
          status: req.query.status,
          warehouseId: req.query.warehouseId,
          search: req.query.search,
          limit: req.query.limit,
        }
      )
      res.json(createSuccessResponse(items, 'Generic materials retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }
}

export const inventoryController = new InventoryController()
