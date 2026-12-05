import type { Request, Response, NextFunction } from 'express'
import path from 'path'
import fs from 'fs'
import type { Prisma } from '@prisma/client'
import { cadService, CadService } from './cad.service'
import { createSuccessResponse, createErrorResponse } from '../common/types/api-response'
import { buildTenantScopeTerms, type AuthenticatedUser } from '../middleware/authorization'
import { ForbiddenError, NotFoundError } from '../common/errors/app-error'
import { StandardPermissions } from '../common/constants/permissions'
import { createCadModelSchema, updateCadModelSchema, updateCadStatusSchema, cadQuerySchema } from './cad.validator'

export class CadController {
  constructor(private readonly service: CadService = cadService) {}

  private extractTenantScope(req: Request, res: Response, permission: string): Prisma.CadModelWhereInput {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) {
      throw new ForbiddenError('Authentication required to scope CAD models.')
    }

    const companyId = typeof req.query.companyId === 'string' ? req.query.companyId.trim() : undefined
    const branchId = typeof req.query.branchId === 'string' ? req.query.branchId.trim() : undefined

    const terms = buildTenantScopeTerms(user.grants, permission, {
      ...(companyId ? { companyId } : {}),
      ...(branchId ? { branchId } : {}),
    })

    if (!terms) {
      throw new ForbiddenError('You do not have permission to access CAD models in this scope.')
    }

    const userCompanyIds = Array.from(new Set(user.grants.map((g) => g.companyId).filter(Boolean)))

    const cadTerms: Prisma.CadModelWhereInput[] = terms.flatMap((term) => {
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

    if (cadTerms.length === 1 && cadTerms[0]) {
      return cadTerms[0]
    }

    return cadTerms.length > 0 ? { OR: cadTerms } : {}
  }

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = cadQuerySchema.safeParse(req.query)
      if (!parsed.success) {
        res.status(400).json(createErrorResponse('Invalid query parameters', 'VALIDATION_FAILED'))
        return
      }

      const tenantScope = this.extractTenantScope(req, res, StandardPermissions.CAD_VIEW)
      const result = await this.service.listCadModels(parsed.data, tenantScope)

      res.json(
        createSuccessResponse(result.items, 'CAD models retrieved successfully', {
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
      const cad = await this.service.getCadModelById(id)
      res.json(createSuccessResponse(cad, 'CAD model details retrieved'))
    } catch (err) {
      next(err)
    }
  }

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      if (!user) {
        throw new ForbiddenError('Authentication required to create CAD models.')
      }

      const file = req.file
      if (!file) {
        res.status(400).json(createErrorResponse('A CAD file must be uploaded.', 'VALIDATION_FAILED'))
        return
      }

      const parsed = createCadModelSchema.safeParse(req.body)
      if (!parsed.success) {
        if (fs.existsSync(file.path)) fs.unlinkSync(file.path)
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
        if (fs.existsSync(file.path)) fs.unlinkSync(file.path)
        res.status(400).json(createErrorResponse('companyId is required to create a CAD model', 'VALIDATION_FAILED'))
        return
      }

      const ext = path.extname(file.originalname).replace('.', '').toUpperCase() || 'CAD'

      const created = await this.service.createCadModel(
        {
          name: parsed.data.name,
          cadNumber: parsed.data.cadNumber,
          version: parsed.data.version,
          designId: parsed.data.designId,
          software: parsed.data.software,
          description: parsed.data.description,
          metalWeightEstimate: parsed.data.metalWeightEstimate,
          diamondWeightEstimate: parsed.data.diamondWeightEstimate,
          gemstoneWeightEstimate: parsed.data.gemstoneWeightEstimate,
          previewUrl: parsed.data.previewUrl,
          fileName: file.originalname,
          filePath: file.path,
          fileSize: file.size,
          fileFormat: ext,
        },
        companyId,
        parsed.data.branchId ?? user.grants[0]?.branchId ?? null,
        user.id
      )

      res.status(201).json(createSuccessResponse(created, 'CAD model uploaded successfully'))
    } catch (err) {
      next(err)
    }
  }

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const parsed = updateCadModelSchema.safeParse(req.body)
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

      const updated = await this.service.updateCadModel(id, parsed.data)
      res.json(createSuccessResponse(updated, 'CAD model updated successfully'))
    } catch (err) {
      next(err)
    }
  }

  updateStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      const parsed = updateCadStatusSchema.safeParse(req.body)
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

      const updated = await this.service.updateCadStatus(id, parsed.data, user?.id)
      res.json(createSuccessResponse(updated, `CAD model status updated to ${parsed.data.status}`))
    } catch (err) {
      next(err)
    }
  }

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const result = await this.service.deleteCadModel(id)
      res.json(createSuccessResponse(result, 'CAD model deleted successfully'))
    } catch (err) {
      next(err)
    }
  }

  download = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const cad = await this.service.getCadModelById(id)

      let resolvedPath = path.resolve(cad.filePath)
      if (!fs.existsSync(resolvedPath)) {
        resolvedPath = path.resolve(process.cwd(), cad.filePath)
      }

      if (!fs.existsSync(resolvedPath)) {
        throw new NotFoundError(`CAD physical file was not found on the server (${cad.fileName}).`)
      }

      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(cad.fileName)}"`)
      res.setHeader('Content-Type', 'application/octet-stream')
      res.download(resolvedPath, cad.fileName)
    } catch (err) {
      next(err)
    }
  }
}

export const cadController = new CadController()
