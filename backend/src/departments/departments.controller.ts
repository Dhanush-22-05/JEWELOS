import type { Request, Response, NextFunction } from 'express'
import { departmentsService, DepartmentsService } from './departments.service'
import { createSuccessResponse } from '../common/types/api-response'
import { ForbiddenError, BadRequestError } from '../common/errors/app-error'
import type { AuthenticatedUser } from '../middleware/authorization'

export class DepartmentsController {
  constructor(private readonly service: DepartmentsService = departmentsService) {}

  private extractCompanyId(req: Request, res: Response): string {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    const queryCompanyId = typeof req.query.companyId === 'string' ? req.query.companyId.trim() : undefined
    const companyId = queryCompanyId || user?.grants?.[0]?.companyId
    if (!companyId) {
      throw new BadRequestError('Company ID is required to scope departments.')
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
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : undefined
      const records = await this.service.list(companyId, { search, status })
      res.json(createSuccessResponse(records, 'Departments retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const companyId = this.extractCompanyId(req, res)
      const id = req.params.id as string
      const record = await this.service.getById(id, companyId)
      res.json(createSuccessResponse(record, 'Department details retrieved successfully.', { requestId: req.id }))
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
      res.status(201).json(createSuccessResponse(record, 'Department created successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const companyId = this.extractCompanyId(req, res)
      const id = req.params.id as string
      const record = await this.service.update(id, req.body, companyId)
      res.json(createSuccessResponse(record, 'Department updated successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const companyId = this.extractCompanyId(req, res)
      const id = req.params.id as string
      await this.service.delete(id, companyId)
      res.json(createSuccessResponse({ id }, 'Department deleted successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }
}

export const departmentsController = new DepartmentsController()

