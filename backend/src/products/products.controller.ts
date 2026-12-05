import type { Request, Response, NextFunction } from 'express'
import { productsService, ProductsService } from './products.service'
import { createSuccessResponse } from '../common/types/api-response'
import { buildTenantScopeTerms, type AuthenticatedUser } from '../middleware/authorization'
import { ForbiddenError } from '../common/errors/app-error'
import { StandardPermissions } from '../common/constants/permissions'
import type { Prisma } from '@prisma/client'
import type { ProductListOptions, AuditContext } from './products.types'
import { ensureStandardScrapProductsForCompany } from '../manufacturing/scrap-products.util'

export class ProductsController {
  constructor(private readonly service: ProductsService = productsService) {}

  private extractTenantScope(req: Request, res: Response, permission: string): Prisma.ProductWhereInput {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) {
      throw new ForbiddenError('Authentication required to scope products.')
    }

    const companyId = typeof req.query.companyId === 'string' ? req.query.companyId.trim() : undefined
    const branchId = typeof req.query.branchId === 'string' ? req.query.branchId.trim() : undefined

    const terms = buildTenantScopeTerms(user.grants, permission, {
      ...(companyId ? { companyId } : {}),
      ...(branchId ? { branchId } : {}),
    })

    if (!terms) {
      throw new ForbiddenError('You do not have permission to access products in this scope.')
    }

    const userCompanyIds = Array.from(new Set(user.grants.map((g) => g.companyId).filter(Boolean)))

    const productTerms: Prisma.ProductWhereInput[] = terms.flatMap((term) => {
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

    if (productTerms.length === 1 && productTerms[0]) {
      return productTerms[0]
    }

    return productTerms.length > 0 ? { OR: productTerms } : {}
  }

  private extractAuditContext(req: Request, res: Response): AuditContext {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    return {
      userId: user?.id,
      actor: user?.id || 'SYSTEM',
      clientIp: (req.ip || (req.headers['x-forwarded-for'] as string) || null) as string | null,
    }
  }

  // ─── Categories ────────────────────────────────────────────────────────────
  listCategories = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const companyId = typeof req.query.companyId === 'string' ? req.query.companyId.trim() : undefined
      const records = await this.service.listCategories(companyId ? { companyId } : {})
      res.json(createSuccessResponse(records, 'Categories retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  getCategoryById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const record = await this.service.getCategoryById(id)
      res.json(createSuccessResponse(record, 'Category details retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  createCategory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      const targetCompanyId = req.body.companyId || user?.grants?.[0]?.companyId
      const record = await this.service.createCategory({
        ...req.body,
        companyId: targetCompanyId,
      })
      res.status(201).json(createSuccessResponse(record, 'Category created successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  updateCategory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const record = await this.service.updateCategory(id, req.body)
      res.json(createSuccessResponse(record, 'Category updated successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  // ─── Products ──────────────────────────────────────────────────────────────
  listProducts = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      const tenantCompanyId = (typeof req.query.companyId === 'string' ? req.query.companyId.trim() : undefined) || user?.grants?.[0]?.companyId
      if (tenantCompanyId) {
        await ensureStandardScrapProductsForCompany(tenantCompanyId).catch(() => {})
      }

      const scope = this.extractTenantScope(req, res, StandardPermissions.INVENTORY_VIEW)
      const page = req.query.page ? Number(req.query.page) : 1
      const limit = req.query.limit ? Number(req.query.limit) : 25
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined
      const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId.trim() : undefined
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : undefined
      const metalType = typeof req.query.metalType === 'string' ? req.query.metalType.trim() : undefined
      const purity = typeof req.query.purity === 'string' ? req.query.purity.trim() : undefined
      const productType = typeof req.query.productType === 'string' ? req.query.productType.trim() : undefined
      const masterType =
        req.query.masterType === 'PRODUCT' || req.query.masterType === 'MATERIAL'
          ? req.query.masterType
          : undefined
      const sortBy = typeof req.query.sortBy === 'string' ? (req.query.sortBy as ProductListOptions['sortBy']) : undefined
      const sortOrder = req.query.sortOrder === 'asc' ? 'asc' : req.query.sortOrder === 'desc' ? 'desc' : undefined

      const options: ProductListOptions = {
        page,
        limit,
        search,
        categoryId,
        status,
        metalType,
        purity,
        productType,
        masterType,
        sortBy,
        sortOrder,
      }

      const result = await this.service.listProducts(scope, options)
      res.json(
        createSuccessResponse(result.items, 'Products retrieved successfully.', {
          ...result.meta,
          requestId: req.id,
        })
      )
    } catch (err) {
      next(err)
    }
  }

  getProductById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractTenantScope(req, res, StandardPermissions.INVENTORY_VIEW)
      const record = await this.service.getProductById(id, scope)
      res.json(createSuccessResponse(record, 'Product details retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  createProduct = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      const targetCompanyId = req.body.companyId || user?.grants?.[0]?.companyId
      const targetBranchId = req.body.branchId || user?.grants?.[0]?.branchId
      const auditContext = this.extractAuditContext(req, res)

      const record = await this.service.createProduct(
        {
          ...req.body,
          companyId: targetCompanyId,
          branchId: targetBranchId,
        },
        auditContext
      )
      res.status(201).json(createSuccessResponse(record, 'Product created successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  updateProduct = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractTenantScope(req, res, StandardPermissions.INVENTORY_UPDATE)
      const auditContext = this.extractAuditContext(req, res)
      const record = await this.service.updateProduct(id, req.body, scope, auditContext)
      res.json(createSuccessResponse(record, 'Product updated successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  toggleProductStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractTenantScope(req, res, StandardPermissions.INVENTORY_UPDATE)
      const auditContext = this.extractAuditContext(req, res)
      const record = await this.service.toggleProductStatus(id, scope, auditContext)
      res.json(createSuccessResponse(record, `Product marked as ${record.status}.`, { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  getArticleTypes = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const metal = typeof req.query.metal === 'string' ? req.query.metal.trim() : undefined
      const data = await this.service.getArticleTypes(metal)
      res.json(createSuccessResponse(data, 'Article types retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  getProductUsage = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractTenantScope(req, res, StandardPermissions.INVENTORY_VIEW)
      const data = await this.service.getProductUsage(id, scope)
      res.json(createSuccessResponse(data, 'Product usage and references retrieved successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }

  deleteProduct = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractTenantScope(req, res, StandardPermissions.INVENTORY_DELETE || StandardPermissions.INVENTORY_UPDATE)
      const auditContext = this.extractAuditContext(req, res)
      const deleted = await this.service.deleteProduct(id, scope, auditContext)
      res.json(createSuccessResponse(deleted, 'Product deleted successfully.', { requestId: req.id }))
    } catch (err) {
      next(err)
    }
  }
}

export const productsController = new ProductsController()
