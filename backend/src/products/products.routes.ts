import { Router } from 'express'
import { productsController } from './products.controller'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'
import { validateRequest } from '../common/middleware/validate'
import {
  createCategorySchema,
  updateCategorySchema,
  createProductSchema,
  updateProductSchema,
  listProductsQuerySchema,
} from './products.validator'

export const productsRoutes = Router()

productsRoutes.use(requireAuth)

// ─── Categories ──────────────────────────────────────────────────────────────
productsRoutes.get('/categories', requirePermission(StandardPermissions.INVENTORY_VIEW), productsController.listCategories)
productsRoutes.post(
  '/categories',
  requirePermission(StandardPermissions.INVENTORY_CREATE),
  validateRequest(createCategorySchema),
  productsController.createCategory
)
productsRoutes.get('/categories/:id', requirePermission(StandardPermissions.INVENTORY_VIEW), productsController.getCategoryById)
productsRoutes.put(
  '/categories/:id',
  requirePermission(StandardPermissions.INVENTORY_UPDATE),
  validateRequest(updateCategorySchema),
  productsController.updateCategory
)

// ─── Products & Master Data ────────────────────────────────────────────────
productsRoutes.get('/article-types', requirePermission(StandardPermissions.INVENTORY_VIEW), productsController.getArticleTypes)
productsRoutes.get(
  '/',
  requirePermission(StandardPermissions.INVENTORY_VIEW),
  validateRequest(listProductsQuerySchema),
  productsController.listProducts
)
productsRoutes.post(
  '/',
  requirePermission(StandardPermissions.INVENTORY_CREATE),
  validateRequest(createProductSchema),
  productsController.createProduct
)
productsRoutes.get('/:id', requirePermission(StandardPermissions.INVENTORY_VIEW), productsController.getProductById)
productsRoutes.get('/:id/usage', requirePermission(StandardPermissions.INVENTORY_VIEW), productsController.getProductUsage)
productsRoutes.put(
  '/:id',
  requirePermission(StandardPermissions.INVENTORY_UPDATE),
  validateRequest(updateProductSchema),
  productsController.updateProduct
)
productsRoutes.patch(
  '/:id/toggle-status',
  requirePermission(StandardPermissions.INVENTORY_UPDATE),
  productsController.toggleProductStatus
)
productsRoutes.delete(
  '/:id',
  requirePermission(StandardPermissions.INVENTORY_DELETE || StandardPermissions.INVENTORY_UPDATE),
  productsController.deleteProduct
)
