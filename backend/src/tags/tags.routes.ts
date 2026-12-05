import { Router } from 'express'
import { tagsController } from './tags.controller'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'
import { validateRequest } from '../common/middleware/validate'
import { generateTagSchema, generateBatchTagSchema, recordPrintSchema, assignHuidSchema } from './tags.validator'

export const tagsRoutes = Router()

tagsRoutes.use(requireAuth)

// Specific non-ID routes must come BEFORE /:id
tagsRoutes.get('/summary', requirePermission(StandardPermissions.INVENTORY_VIEW), tagsController.getSummary)
tagsRoutes.get('/resolve/:code', tagsController.resolveTag)

tagsRoutes.post(
  '/generate',
  requirePermission(StandardPermissions.INVENTORY_CREATE),
  validateRequest(generateTagSchema),
  tagsController.generateTag
)

tagsRoutes.post(
  '/generate-batch',
  requirePermission(StandardPermissions.INVENTORY_CREATE),
  validateRequest(generateBatchTagSchema),
  tagsController.generateBatchTags
)

tagsRoutes.post(
  '/print-batch',
  requirePermission(StandardPermissions.INVENTORY_VIEW),
  validateRequest(recordPrintSchema),
  tagsController.recordBatchPrint
)

tagsRoutes.post(
  '/printable-batch',
  requirePermission(StandardPermissions.INVENTORY_VIEW),
  validateRequest(recordPrintSchema),
  tagsController.getPrintableTagsBatch
)

tagsRoutes.get('/', requirePermission(StandardPermissions.INVENTORY_VIEW), tagsController.listTags)
tagsRoutes.get('/:id/printable', requirePermission(StandardPermissions.INVENTORY_VIEW), tagsController.getPrintableTag)
tagsRoutes.post('/:id/print', requirePermission(StandardPermissions.INVENTORY_VIEW), tagsController.recordPrint)
tagsRoutes.post(
  '/:id/huid',
  requirePermission(StandardPermissions.INVENTORY_UPDATE),
  validateRequest(assignHuidSchema),
  tagsController.assignHuid
)
tagsRoutes.get('/:id', requirePermission(StandardPermissions.INVENTORY_VIEW), tagsController.getTagById)
