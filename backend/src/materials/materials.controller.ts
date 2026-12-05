import type { Request, Response, NextFunction } from 'express'
import { materialsService, MaterialsService } from './materials.service'
import { createSuccessResponse } from '../common/types/api-response'
import { buildTenantScopeTerms, type AuthenticatedUser } from '../middleware/authorization'
import { ForbiddenError } from '../common/errors/app-error'
import { StandardPermissions } from '../common/constants/permissions'
import type { Prisma } from '@prisma/client'

export class MaterialsController {
  constructor(private readonly service: MaterialsService = materialsService) {}

  private extractDiamondScope(req: Request, res: Response): Prisma.DiamondMasterWhereInput {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) {
      throw new ForbiddenError('Authentication required to access diamonds.')
    }

    const companyId = typeof req.query.companyId === 'string' ? req.query.companyId.trim() : undefined
    const branchId = typeof req.query.branchId === 'string' ? req.query.branchId.trim() : undefined

    const terms = buildTenantScopeTerms(user.grants, StandardPermissions.DIAMONDS_VIEW, {
      ...(companyId ? { companyId } : {}),
      ...(branchId ? { branchId } : {}),
    })

    if (!terms) {
      throw new ForbiddenError('You do not have permission to access diamonds in this scope.')
    }

    return { OR: terms }
  }

  // ─── Purities ──────────────────────────────────────────────────────────────
  listPurities = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const metal = typeof req.query.metal === 'string' ? req.query.metal.trim() : undefined
      const records = await this.service.listPurities(metal)
      res.json(createSuccessResponse(records, 'Purity master retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  createPurity = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const record = await this.service.createPurity(req.body)
      res.status(201).json(createSuccessResponse(record, 'Purity created successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  // ─── Diamonds ──────────────────────────────────────────────────────────────
  listDiamonds = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractDiamondScope(req, res)
      const page = req.query.page ? Number(req.query.page) : 1
      const limit = req.query.limit ? Number(req.query.limit) : 25
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined

      const result = await this.service.listDiamonds(scope, { page, limit, search })
      res.json(createSuccessResponse(result.items, 'Diamonds retrieved successfully.', {
        ...result.meta,
        requestId: req.id,
      }))
    } catch (err) {
      next(err)
    }
  }

  getDiamondById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractDiamondScope(req, res)
      const record = await this.service.getDiamondById(id, scope)
      res.json(createSuccessResponse(record, 'Diamond details retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  createDiamond = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      const targetCompanyId = req.body.companyId || user?.grants?.[0]?.companyId
      const targetBranchId = req.body.branchId || user?.grants?.[0]?.branchId

      const record = await this.service.createDiamond({
        ...req.body,
        companyId: targetCompanyId,
        branchId: targetBranchId,
      })
      res.status(201).json(createSuccessResponse(record, 'Diamond registered successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  // ─── Gemstones ─────────────────────────────────────────────────────────────
  listGemstones = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const records = await this.service.listGemstones()
      res.json(createSuccessResponse(records, 'Gemstone master retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  createGemstone = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const record = await this.service.createGemstone(req.body)
      res.status(201).json(createSuccessResponse(record, 'Gemstone created successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  // ─── UOM ───────────────────────────────────────────────────────────────────
  listUoms = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const records = await this.service.listUoms()
      res.json(createSuccessResponse(records, 'Units of measurement retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  createUom = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const record = await this.service.createUom(req.body)
      res.status(201).json(createSuccessResponse(record, 'Unit of measurement created successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }
}

export const materialsController = new MaterialsController()

