import type { Request, Response, NextFunction } from 'express'
import { employeesService, EmployeesService } from './employees.service'
import { createSuccessResponse } from '../common/types/api-response'
import {
  buildTenantScopeTerms,
  extractRequestedBranchId,
  isOrganizationAdmin,
  isUserAuthorizedForBranch,
  type AuthenticatedUser,
} from '../middleware/authorization'
import { ForbiddenError } from '../common/errors/app-error'
import { StandardPermissions } from '../common/constants/permissions'
import type { Prisma } from '@prisma/client'

export class EmployeesController {
  constructor(private readonly service: EmployeesService = employeesService) {}

  private extractTenantScope(req: Request, res: Response, permission: string): Prisma.EmployeeWhereInput {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) {
      throw new ForbiddenError('Authentication required to scope employees.')
    }

    const isOrgAdmin = isOrganizationAdmin(user)
    const companyId = typeof req.query.companyId === 'string' ? req.query.companyId.trim() : undefined
    const explicitBranchId = typeof req.query.branchId === 'string' ? req.query.branchId.trim() : undefined
    const allBranchesRequested = explicitBranchId && (explicitBranchId.toUpperCase() === 'ALL' || explicitBranchId === '__all__')

    let targetBranchId: string | undefined = undefined
    if (explicitBranchId && !allBranchesRequested) {
      targetBranchId = explicitBranchId
    } else if (!isOrgAdmin) {
      targetBranchId = extractRequestedBranchId(req)
    }

    const terms = buildTenantScopeTerms(user.grants, permission, {
      ...(companyId ? { companyId } : {}),
      ...(targetBranchId ? { branchId: targetBranchId } : {}),
    })

    if (!terms) {
      throw new ForbiddenError('You do not have permission to access employees in this scope.')
    }

    const userCompanyIds = Array.from(new Set(user.grants.map(g => g.companyId).filter(Boolean)))
    const normalizedTerms: Prisma.EmployeeWhereInput[] = terms.map(term => {
      const termCompanyId = term.companyId || (userCompanyIds.length === 1 ? userCompanyIds[0] : undefined)
      const companyClause = termCompanyId
        ? { companyId: termCompanyId }
        : (userCompanyIds.length > 1 ? { companyId: { in: userCompanyIds } } : {})

      if (term.branchId) {
        // When filtered to a branch, also include company-wide unassigned employees (branchId: null)
        return {
          ...companyClause,
          OR: [
            { branchId: term.branchId },
            { branchId: null },
          ],
        }
      }

      return {
        ...companyClause,
      }
    })

    return normalizedTerms.length === 1 ? normalizedTerms[0]! : { OR: normalizedTerms }
  }

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope(req, res, StandardPermissions.USERS_VIEW)
      const page = req.query.page ? Number(req.query.page) : 1
      const limit = req.query.limit ? Number(req.query.limit) : 25
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined
      const departmentId = typeof req.query.departmentId === 'string' ? req.query.departmentId.trim() : undefined
      const designationId = typeof req.query.designationId === 'string' ? req.query.designationId.trim() : undefined
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : undefined

      const result = await this.service.list(scope, { page, limit, search, departmentId, designationId, status })
      res.json(createSuccessResponse(result.items, 'Employees retrieved successfully.', {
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
      const scope = this.extractTenantScope(req, res, StandardPermissions.USERS_VIEW)
      const record = await this.service.getById(id, scope)
      res.json(createSuccessResponse(record, 'Employee details retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      if (!user) throw new ForbiddenError('Authentication required to create an employee.')
      const targetCompanyId = req.body.companyId || user.grants?.[0]?.companyId
      const targetBranchId = req.body.branchId || user.grants?.[0]?.branchId
      if (targetBranchId && !isUserAuthorizedForBranch(user, targetBranchId)) {
        throw new ForbiddenError('You do not have permission to create employees in this branch.')
      }

      const record = await this.service.create({
        ...req.body,
        companyId: targetCompanyId,
        branchId: targetBranchId,
      })
      res.status(201).json(createSuccessResponse(record, 'Employee created successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractTenantScope(req, res, StandardPermissions.USERS_UPDATE)
      const record = await this.service.update(id, req.body, scope)
      res.json(createSuccessResponse(record, 'Employee updated successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  toggleStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractTenantScope(req, res, StandardPermissions.USERS_UPDATE)
      const targetStatus = typeof req.body?.status === 'string' ? req.body.status : undefined
      const record = await this.service.toggleStatus(id, scope, targetStatus)
      res.json(createSuccessResponse(record, `Employee status changed to ${record.status}.`, { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }
}

export const employeesController = new EmployeesController()

