import type { Request, Response, NextFunction } from 'express'
import { suppliersService, SuppliersService } from './suppliers.service'
import { createSuccessResponse } from '../common/types/api-response'
import { buildTenantScopeTerms, isUserAuthorizedForBranch, type AuthenticatedUser } from '../middleware/authorization'
import { ForbiddenError } from '../common/errors/app-error'
import { StandardPermissions } from '../common/constants/permissions'
import type { Prisma } from '@prisma/client'

export class SuppliersController {
  constructor(private readonly service: SuppliersService = suppliersService) {}

  private extractTenantScope(req: Request, res: Response, permission: string): Prisma.SupplierWhereInput {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) {
      throw new ForbiddenError('Authentication required to scope suppliers.')
    }

    const companyId = typeof req.query.companyId === 'string' ? req.query.companyId.trim() : undefined
    const branchId = typeof req.query.branchId === 'string' ? req.query.branchId.trim() : undefined

    const terms = buildTenantScopeTerms(user.grants, permission, {
      ...(companyId ? { companyId } : {}),
      ...(branchId ? { branchId } : {}),
    })

    if (!terms) {
      throw new ForbiddenError('You do not have permission to access suppliers in this scope.')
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

    const expandedTerms: Prisma.SupplierWhereInput[] = normalizedTerms.flatMap((term: any) => {
      const base: Prisma.SupplierWhereInput = {
        ...(term.companyId ? { companyId: term.companyId } : {}),
        ...(term.branchId ? { branchId: term.branchId } : {}),
      }
      if (term.branchId) {
        const companyWide: Prisma.SupplierWhereInput = {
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
      const scope = this.extractTenantScope(req, res, StandardPermissions.PURCHASES_VIEW)
      const page = req.query.page ? Number(req.query.page) : 1
      const limit = req.query.limit ? Number(req.query.limit) : 25
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined

      const result = await this.service.list(scope, { page, limit, search })
      res.json(createSuccessResponse(result.items, 'Suppliers retrieved successfully.', {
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
      const scope = this.extractTenantScope(req, res, StandardPermissions.PURCHASES_VIEW)
      const record = await this.service.getById(id, scope)
      res.json(createSuccessResponse(record, 'Supplier details retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      if (!user) throw new ForbiddenError('Authentication required to create a supplier.')
      const targetCompanyId = req.body.companyId || user.grants?.[0]?.companyId
      const targetBranchId = req.body.branchId || user.grants?.[0]?.branchId
      if (targetBranchId && !isUserAuthorizedForBranch(user, targetBranchId)) {
        throw new ForbiddenError('You do not have permission to create suppliers in this branch.')
      }

      const record = await this.service.create({
        ...req.body,
        companyId: targetCompanyId,
        branchId: targetBranchId,
      })
      res.status(201).json(createSuccessResponse(record, 'Supplier created successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractTenantScope(req, res, StandardPermissions.PURCHASES_UPDATE)
      const record = await this.service.update(id, req.body, scope)
      res.json(createSuccessResponse(record, 'Supplier updated successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  toggleStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractTenantScope(req, res, StandardPermissions.PURCHASES_UPDATE)
      const record = await this.service.toggleStatus(id, scope)
      res.json(createSuccessResponse(record, `Supplier marked as ${record.status}.`, { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  // ─── Supplier Ledger ────────────────────────────────────────────────────────
  getLedger = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope(req, res, StandardPermissions.PURCHASES_VIEW)
      const page = req.query.page ? Number(req.query.page) : 1
      const limit = req.query.limit ? Number(req.query.limit) : 50
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined
      const supplierId = typeof req.query.supplierId === 'string' ? req.query.supplierId.trim() : (typeof req.params.id === 'string' ? req.params.id : undefined)

      const result = await this.service.getSupplierLedger(scope as any, { page, limit, search, supplierId })
      res.json(createSuccessResponse(result.items, 'Supplier ledger entries retrieved successfully.', {
        ...result.meta,
        requestId: req.id,
      }))
    } catch (err) {
      next(err)
    }
  }

  getLedgerSummary = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope(req, res, StandardPermissions.PURCHASES_VIEW)
      const result = await this.service.getLedgerSummary(scope as any)
      res.json(createSuccessResponse(result, 'Supplier ledger summary retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  // ─── Vendor Rate Contracts ──────────────────────────────────────────────────
  listContracts = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope(req, res, StandardPermissions.PURCHASES_VIEW)
      const page = req.query.page ? Number(req.query.page) : 1
      const limit = req.query.limit ? Number(req.query.limit) : 25
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined
      const supplierId = typeof req.query.supplierId === 'string' ? req.query.supplierId.trim() : undefined
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : undefined
      const metalType = typeof req.query.metalType === 'string' ? req.query.metalType.trim() : undefined

      const result = await this.service.listContracts(scope as any, { page, limit, search, supplierId, status, metalType })
      res.json(createSuccessResponse(result.items, 'Vendor rate contracts retrieved successfully.', {
        ...result.meta,
        requestId: req.id,
      }))
    } catch (err) {
      next(err)
    }
  }

  getContractById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractTenantScope(req, res, StandardPermissions.PURCHASES_VIEW)
      const record = await this.service.getContractById(id, scope as any)
      res.json(createSuccessResponse(record, 'Vendor rate contract retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  createContract = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      if (!user) throw new ForbiddenError('Authentication required to create a vendor contract.')
      const targetCompanyId = req.body.companyId || user.grants?.[0]?.companyId
      const targetBranchId = req.body.branchId || user.grants?.[0]?.branchId
      if (targetBranchId && !isUserAuthorizedForBranch(user, targetBranchId)) {
        throw new ForbiddenError('You do not have permission to create contracts in this branch.')
      }

      const record = await this.service.createContract({
        ...req.body,
        companyId: targetCompanyId,
        branchId: targetBranchId,
      })
      res.status(201).json(createSuccessResponse(record, 'Vendor rate contract created successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  updateContract = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractTenantScope(req, res, StandardPermissions.PURCHASES_UPDATE)
      const record = await this.service.updateContract(id, req.body, scope as any)
      res.json(createSuccessResponse(record, 'Vendor rate contract updated successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  toggleContractStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractTenantScope(req, res, StandardPermissions.PURCHASES_UPDATE)
      const record = await this.service.toggleContractStatus(id, scope as any)
      res.json(createSuccessResponse(record, `Vendor rate contract marked as ${record.status}.`, { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }
}

export const suppliersController = new SuppliersController()

