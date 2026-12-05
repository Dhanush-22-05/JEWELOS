import type { Request, Response, NextFunction } from 'express'
import { companiesService, CompaniesService } from './companies.service'
import { createSuccessResponse } from '../common/types/api-response'
import { ForbiddenError } from '../common/errors/app-error'
import type { AuthenticatedUser } from '../middleware/authorization'

export class CompaniesController {
  constructor(private readonly service: CompaniesService = companiesService) {}

  private getAuthorizedCompanyIds(res: Response): string[] | undefined {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) return []
    const isOwner = user.grants.some(g => g.roleCode === 'OWNER')
    if (isOwner) return undefined // unrestricted
    const companyIds = user.grants.map(g => g.companyId).filter((id): id is string => Boolean(id))
    return [...new Set(companyIds)]
  }

  listCompanies = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const authorizedIds = this.getAuthorizedCompanyIds(res)
      const companies = await this.service.listCompanies(authorizedIds)
      res.json(createSuccessResponse(companies, 'Companies retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getCompany = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const authorizedIds = this.getAuthorizedCompanyIds(res)
      if (authorizedIds !== undefined && !authorizedIds.includes(id)) {
        throw new ForbiddenError('You do not have access to this company.')
      }
      const company = await this.service.getCompany(id)
      res.json(createSuccessResponse(company, 'Company details retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  createCompany = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const created = await this.service.createCompany(req.body)
      res.status(201).json(createSuccessResponse(created, 'Company created successfully.'))
    } catch (err) {
      next(err)
    }
  }

  updateCompany = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const authorizedIds = this.getAuthorizedCompanyIds(res)
      if (authorizedIds !== undefined && !authorizedIds.includes(id)) {
        throw new ForbiddenError('You do not have access to modify this company.')
      }
      const updated = await this.service.updateCompany(id, req.body)
      res.json(createSuccessResponse(updated, 'Company updated successfully.'))
    } catch (err) {
      next(err)
    }
  }

  listBranches = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const companyId = req.params.companyId as string
      const authorizedIds = this.getAuthorizedCompanyIds(res)
      if (authorizedIds !== undefined && !authorizedIds.includes(companyId)) {
        throw new ForbiddenError('You do not have access to this company.')
      }
      const branches = await this.service.listBranches(companyId)
      res.json(createSuccessResponse(branches, 'Branches retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getBranch = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const companyId = req.params.companyId as string
      const branchId = req.params.branchId as string
      const authorizedIds = this.getAuthorizedCompanyIds(res)
      if (authorizedIds !== undefined && !authorizedIds.includes(companyId)) {
        throw new ForbiddenError('You do not have access to this company.')
      }
      const branch = await this.service.getBranch(companyId, branchId)
      res.json(createSuccessResponse(branch, 'Branch details retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  createBranch = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const companyId = req.params.companyId as string
      const authorizedIds = this.getAuthorizedCompanyIds(res)
      if (authorizedIds !== undefined && !authorizedIds.includes(companyId)) {
        throw new ForbiddenError('You do not have permission to create branches in this company.')
      }
      const created = await this.service.createBranch(companyId, req.body)
      res.status(201).json(createSuccessResponse(created, 'Branch created successfully.'))
    } catch (err) {
      next(err)
    }
  }

  updateBranch = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const companyId = req.params.companyId as string
      const branchId = req.params.branchId as string
      const authorizedIds = this.getAuthorizedCompanyIds(res)
      if (authorizedIds !== undefined && !authorizedIds.includes(companyId)) {
        throw new ForbiddenError('You do not have permission to modify branches in this company.')
      }
      const updated = await this.service.updateBranch(companyId, branchId, req.body)
      res.json(createSuccessResponse(updated, 'Branch updated successfully.'))
    } catch (err) {
      next(err)
    }
  }
}

export const companiesController = new CompaniesController()

