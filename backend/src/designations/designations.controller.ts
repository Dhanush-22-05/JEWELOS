import type { Request, Response, NextFunction } from 'express'
import { designationsService, DesignationsService } from './designations.service'
import { createSuccessResponse } from '../common/types/api-response'
import { ForbiddenError, BadRequestError } from '../common/errors/app-error'
import type { AuthenticatedUser } from '../middleware/authorization'

export class DesignationsController {
  constructor(private readonly service: DesignationsService = designationsService) {}

  private extractCompanyId(req: Request, res: Response): string {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    const queryCompanyId = typeof req.query.companyId === 'string' ? req.query.companyId.trim() : undefined
    const companyId = queryCompanyId || user?.grants?.[0]?.companyId
    if (!companyId) {
      throw new BadRequestError('Company ID is required to scope designations.')
    }
    const isOwner = user?.grants?.some(g => g.roleCode === 'OWNER')
    const hasAccess = isOwner || user?.grants?.some(g => g.companyId === companyId)
    if (!hasAccess) {
      throw new ForbiddenError('You do not have access to this company.')
    }
    return companyId
  }

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const companyId = this.extractCompanyId(req, res)
      const departmentId = typeof req.query.departmentId === 'string' ? req.query.departmentId.trim() : undefined
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : undefined
      const records = await this.service.list(companyId, { departmentId, search, status })
      res.json(createSuccessResponse(records, 'Designations retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const companyId = this.extractCompanyId(req, res)
      const id = req.params.id as string
      const record = await this.service.getById(id, companyId)
      res.json(createSuccessResponse(record, 'Designation details retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const companyId = req.body.companyId || this.extractCompanyId(req, res)
      const record = await this.service.create({
        ...req.body,
        companyId,
      })
      res.status(201).json(createSuccessResponse(record, 'Designation created successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const companyId = this.extractCompanyId(req, res)
      const id = req.params.id as string
      const record = await this.service.update(id, req.body, companyId)
      res.json(createSuccessResponse(record, 'Designation updated successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const companyId = this.extractCompanyId(req, res)
      const id = req.params.id as string
      await this.service.delete(id, companyId)
      res.json(createSuccessResponse({ id }, 'Designation deleted successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }
}

export const designationsController = new DesignationsController()

