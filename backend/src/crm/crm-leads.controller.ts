import type { Request, Response, NextFunction } from 'express'
import { Prisma } from '@prisma/client'
import { crmLeadsService, CrmLeadsService } from './crm-leads.service'
import { createSuccessResponse } from '../common/types/api-response'
import { buildTenantScopeTerms, extractRequestedBranchId, type AuthenticatedUser } from '../middleware/authorization'
import { ForbiddenError } from '../common/errors/app-error'
import { StandardPermissions } from '../common/constants/permissions'
import {
  createCrmLeadSchema,
  updateCrmLeadSchema,
  convertCrmLeadSchema,
  addCrmLeadInteractionSchema,
  listCrmLeadsQuerySchema,
} from './crm-leads.types'

export class CrmLeadsController {
  constructor(private readonly service: CrmLeadsService = crmLeadsService) {}

  private extractTenantScope(
    req: Request,
    res: Response,
    permission: string
  ): { scopeWhere: Prisma.CrmLeadWhereInput; companyId: string; branchId?: string | null } {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) {
      throw new ForbiddenError('Authentication required.')
    }

    const companyIdParam = typeof req.query.companyId === 'string' ? req.query.companyId.trim() : undefined
    const branchId = extractRequestedBranchId(req)

    const terms = buildTenantScopeTerms(user.grants, permission, {
      ...(companyIdParam ? { companyId: companyIdParam } : {}),
      ...(branchId ? { branchId } : {}),
    })

    if (!terms) {
      throw new ForbiddenError('You do not have permission to access CRM leads in this scope.')
    }

    const userCompanyIds = Array.from(new Set(user.grants.map(g => g.companyId).filter(Boolean)))
    const activeCompanyId = companyIdParam || userCompanyIds[0] || ''

    const normalizedTerms = terms.map(term => {
      const termWithCompany: Prisma.CrmLeadWhereInput = { ...term }
      if (!termWithCompany.companyId) {
        if (userCompanyIds.length === 1 && userCompanyIds[0]) {
          termWithCompany.companyId = userCompanyIds[0]
        } else if (userCompanyIds.length > 1) {
          termWithCompany.companyId = { in: userCompanyIds }
        }
      }
      return termWithCompany
    })

    return {
      scopeWhere: { OR: normalizedTerms },
      companyId: activeCompanyId,
      branchId: branchId || null,
    }
  }

  listLeads = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { scopeWhere } = this.extractTenantScope(req, res, StandardPermissions.CUSTOMERS_VIEW)
      const query = listCrmLeadsQuerySchema.parse(req.query)
      const result = await this.service.listLeads(scopeWhere, query)
      res.json(createSuccessResponse(result, 'CRM Leads retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getMetrics = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { scopeWhere } = this.extractTenantScope(req, res, StandardPermissions.CUSTOMERS_VIEW)
      const metrics = await this.service.getMetrics(scopeWhere)
      res.json(createSuccessResponse(metrics, 'CRM Lead metrics computed successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getLead = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { scopeWhere } = this.extractTenantScope(req, res, StandardPermissions.CUSTOMERS_VIEW)
      const id = req.params.id as string
      const lead = await this.service.getLeadById(id, scopeWhere)
      res.json(createSuccessResponse(lead, 'CRM Lead retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  createLead = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { companyId, branchId } = this.extractTenantScope(req, res, StandardPermissions.CUSTOMERS_CREATE)
      const body = createCrmLeadSchema.parse(req.body)
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const lead = await this.service.createLead(
        body,
        { companyId, branchId },
        { id: user.id, name: user.name || 'Staff' }
      )
      res.status(201).json(createSuccessResponse(lead, 'CRM Lead created successfully.'))
    } catch (err) {
      next(err)
    }
  }

  updateLead = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { scopeWhere } = this.extractTenantScope(req, res, StandardPermissions.CUSTOMERS_UPDATE)
      const id = req.params.id as string
      const body = updateCrmLeadSchema.parse(req.body)
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const updated = await this.service.updateLead(
        id,
        body,
        scopeWhere,
        { id: user.id, name: user.name || 'Staff' }
      )
      res.json(createSuccessResponse(updated, 'CRM Lead updated successfully.'))
    } catch (err) {
      next(err)
    }
  }

  convertLead = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { scopeWhere, companyId, branchId } = this.extractTenantScope(
        req,
        res,
        StandardPermissions.CUSTOMERS_UPDATE
      )
      const id = req.params.id as string
      const body = convertCrmLeadSchema.parse(req.body)
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const wonLead = await this.service.convertLeadToSale(
        id,
        body,
        scopeWhere,
        { companyId, branchId },
        { id: user.id, name: user.name || 'Staff' }
      )
      res.json(createSuccessResponse(wonLead, 'CRM Lead converted to sale successfully.'))
    } catch (err) {
      next(err)
    }
  }

  addInteraction = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { scopeWhere } = this.extractTenantScope(req, res, StandardPermissions.CUSTOMERS_UPDATE)
      const id = req.params.id as string
      const body = addCrmLeadInteractionSchema.parse(req.body)
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const interaction = await this.service.addInteraction(
        id,
        body,
        scopeWhere,
        { id: user.id, name: user.name || 'Staff' }
      )
      res.status(201).json(createSuccessResponse(interaction, 'Interaction logged successfully.'))
    } catch (err) {
      next(err)
    }
  }

  deleteLead = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { scopeWhere } = this.extractTenantScope(req, res, StandardPermissions.CUSTOMERS_DELETE)
      const id = req.params.id as string
      await this.service.deleteLead(id, scopeWhere)
      res.json(createSuccessResponse({ id }, 'CRM Lead deleted successfully.'))
    } catch (err) {
      next(err)
    }
  }
}

export const crmLeadsController = new CrmLeadsController()
