import type { Request, Response, NextFunction } from 'express'
import type { Prisma } from '@prisma/client'
import { collectionsService, CollectionsService } from './collections.service'
import { createSuccessResponse, createErrorResponse } from '../common/types/api-response'
import { buildTenantScopeTerms, type AuthenticatedUser } from '../middleware/authorization'
import { ForbiddenError } from '../common/errors/app-error'
import { StandardPermissions } from '../common/constants/permissions'
import {
  createCollectionSchema,
  updateCollectionSchema,
  addDesignsSchema,
  collectionQuerySchema,
} from './collections.validator'

export class CollectionsController {
  constructor(private readonly service: CollectionsService = collectionsService) {}

  private extractTenantScope(req: Request, res: Response, permission: string): Prisma.SeasonalCollectionWhereInput {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) {
      throw new ForbiddenError('Authentication required to scope collections.')
    }

    const companyId = typeof req.query.companyId === 'string' ? req.query.companyId.trim() : undefined
    const branchId = typeof req.query.branchId === 'string' ? req.query.branchId.trim() : undefined

    const terms = buildTenantScopeTerms(user.grants, permission, {
      ...(companyId ? { companyId } : {}),
      ...(branchId ? { branchId } : {}),
    })

    if (!terms) {
      throw new ForbiddenError('You do not have permission to access collections in this scope.')
    }

    const userCompanyIds = Array.from(new Set(user.grants.map((g) => g.companyId).filter(Boolean)))

    const colTerms: Prisma.SeasonalCollectionWhereInput[] = terms.flatMap((term) => {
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

    if (colTerms.length === 1 && colTerms[0]) {
      return colTerms[0]
    }

    return colTerms.length > 0 ? { OR: colTerms } : {}
  }

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = collectionQuerySchema.safeParse(req.query)
      if (!parsed.success) {
        res.status(400).json(createErrorResponse('Invalid query parameters', 'VALIDATION_FAILED'))
        return
      }

      const tenantScope = this.extractTenantScope(req, res, StandardPermissions.COLLECTIONS_VIEW)
      const result = await this.service.listCollections(parsed.data, tenantScope)

      res.json(
        createSuccessResponse(result.items, 'Seasonal collections retrieved successfully', {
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
      const collection = await this.service.getCollectionById(id)
      res.json(createSuccessResponse(collection, 'Collection details retrieved'))
    } catch (err) {
      next(err)
    }
  }

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      if (!user) {
        throw new ForbiddenError('Authentication required to create collections.')
      }

      const parsed = createCollectionSchema.safeParse(req.body)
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
        res.status(400).json(createErrorResponse('companyId is required to create a collection', 'VALIDATION_FAILED'))
        return
      }

      const created = await this.service.createCollection(
        parsed.data,
        companyId,
        parsed.data.branchId ?? user.grants[0]?.branchId ?? undefined
      )

      res.status(201).json(createSuccessResponse(created, 'Collection created successfully'))
    } catch (err) {
      next(err)
    }
  }

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const parsed = updateCollectionSchema.safeParse(req.body)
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

      const updated = await this.service.updateCollection(id, parsed.data)
      res.json(createSuccessResponse(updated, 'Collection updated successfully'))
    } catch (err) {
      next(err)
    }
  }

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const result = await this.service.deleteCollection(id)
      res.json(createSuccessResponse(result, 'Collection deleted successfully'))
    } catch (err) {
      next(err)
    }
  }

  addDesigns = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const parsed = addDesignsSchema.safeParse(req.body)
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

      const updated = await this.service.addDesigns(id, parsed.data.designIds, parsed.data.notes)
      res.json(createSuccessResponse(updated, 'Designs added to collection successfully'))
    } catch (err) {
      next(err)
    }
  }

  removeDesign = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const designId = req.params.designId as string
      const updated = await this.service.removeDesign(id, designId)
      res.json(createSuccessResponse(updated, 'Design removed from collection successfully'))
    } catch (err) {
      next(err)
    }
  }

  uploadImage = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const file = req.file
      if (!file) {
        res.status(400).json(createErrorResponse('No image was uploaded', 'NO_FILE'))
        return
      }

      const url = `/uploads/collections/${file.filename}`
      res.json(createSuccessResponse({ url }, 'Collection image uploaded successfully'))
    } catch (err) {
      next(err)
    }
  }
}

export const collectionsController = new CollectionsController()
