import type { Request, Response, NextFunction } from 'express'
import type { Prisma } from '@prisma/client'
import { designsService, DesignsService } from './designs.service'
import { createSuccessResponse, createErrorResponse } from '../common/types/api-response'
import { buildTenantScopeTerms, type AuthenticatedUser } from '../middleware/authorization'
import { ForbiddenError } from '../common/errors/app-error'
import { StandardPermissions } from '../common/constants/permissions'
import { createDesignSchema, updateDesignSchema, designQuerySchema } from './designs.validator'

export class DesignsController {
  constructor(private readonly service: DesignsService = designsService) {}

  private extractTenantScope(req: Request, res: Response, permission: string): Prisma.DesignWhereInput {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) {
      throw new ForbiddenError('Authentication required to scope designs.')
    }

    const companyId = typeof req.query.companyId === 'string' ? req.query.companyId.trim() : undefined
    const branchId = typeof req.query.branchId === 'string' ? req.query.branchId.trim() : undefined

    const terms = buildTenantScopeTerms(user.grants, permission, {
      ...(companyId ? { companyId } : {}),
      ...(branchId ? { branchId } : {}),
    })

    if (!terms) {
      throw new ForbiddenError('You do not have permission to access designs in this scope.')
    }

    const userCompanyIds = Array.from(new Set(user.grants.map((g) => g.companyId).filter(Boolean)))

    const designTerms: Prisma.DesignWhereInput[] = terms.flatMap((term) => {
      if (term.companyId) {
        if (term.branchId) {
          return [
            { companyId: term.companyId, branchId: term.branchId },
            { companyId: term.companyId, branchId: null },
          ]
        }
        return [{ companyId: term.companyId }]
      }

      if (term.branchId) {
        return [{ branchId: term.branchId }, { branchId: null }]
      }

      if (userCompanyIds.length > 0) {
        return userCompanyIds.map((cId) => ({ companyId: cId }))
      }

      return [{}]
    })

    if (designTerms.length === 1 && designTerms[0]) {
      return designTerms[0]
    }

    return designTerms.length > 0 ? { OR: designTerms } : {}
  }

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = designQuerySchema.safeParse(req.query)
      if (!parsed.success) {
        res.status(400).json(createErrorResponse('Invalid query parameters', 'VALIDATION_FAILED'))
        return
      }

      const tenantScope = this.extractTenantScope(req, res, StandardPermissions.DESIGNS_VIEW)
      const result = await this.service.listDesigns(parsed.data, tenantScope)

      res.json(
        createSuccessResponse(result.items, 'Designs retrieved successfully', {
          page: result.page,
          limit: result.limit,
          total: result.total,
          totalPages: result.totalPages,
        })
      )
    } catch (err) {
      next(err)
    }
  }

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const design = await this.service.getDesignById(id)
      res.json(createSuccessResponse(design, 'Design details retrieved'))
    } catch (err) {
      next(err)
    }
  }

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      if (!user) {
        throw new ForbiddenError('Authentication required to create designs.')
      }

      const parsed = createDesignSchema.safeParse(req.body)
      if (!parsed.success) {
        res.status(400).json(
          createErrorResponse(
            'Validation failed',
            'VALIDATION_FAILED',
            parsed.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }))
          )
        )
        return
      }

      const companyId =
        parsed.data.companyId ||
        (typeof req.query.companyId === 'string' ? req.query.companyId : undefined) ||
        user.grants[0]?.companyId

      if (!companyId) {
        res.status(400).json(createErrorResponse('companyId is required to create a design', 'VALIDATION_FAILED'))
        return
      }

      const branchId = parsed.data.branchId ?? user.grants[0]?.branchId ?? null

      const created = await this.service.createDesign(parsed.data, companyId, branchId)
      res.status(201).json(createSuccessResponse(created, 'Design created successfully'))
    } catch (err) {
      next(err)
    }
  }

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const parsed = updateDesignSchema.safeParse(req.body)
      if (!parsed.success) {
        res.status(400).json(
          createErrorResponse(
            'Validation failed',
            'VALIDATION_FAILED',
            parsed.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }))
          )
        )
        return
      }

      const updated = await this.service.updateDesign(id, parsed.data)
      res.json(createSuccessResponse(updated, 'Design updated successfully'))
    } catch (err) {
      next(err)
    }
  }

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const result = await this.service.deleteDesign(id)
      res.json(createSuccessResponse(result, 'Design removed or archived successfully'))
    } catch (err) {
      next(err)
    }
  }

  uploadImages = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const files = req.files as Express.Multer.File[] | undefined
      if (!files || files.length === 0) {
        res.status(400).json(createErrorResponse('No files were uploaded', 'NO_FILES'))
        return
      }

      const urls = files.map((file) => `/uploads/designs/${file.filename}`)
      res.json(createSuccessResponse({ urls, mainImage: urls[0] }, 'Images uploaded successfully'))
    } catch (err) {
      next(err)
    }
  }
}

export const designsController = new DesignsController()
