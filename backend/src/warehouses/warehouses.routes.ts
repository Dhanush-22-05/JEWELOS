import { Router } from 'express'
import { warehousesController } from './warehouses.controller'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { validateRequest } from '../common/middleware/validate'
import { StandardPermissions } from '../common/constants/permissions'
import {
  createWarehouseSchema,
  updateWarehouseSchema,
  createWarehouseLocationSchema,
  updateWarehouseLocationSchema,
  createBarcodeBinSchema,
  moveStockLocationSchema,
  bulkAssignStockLocationSchema,
} from './warehouses.validator'

export const warehousesRoutes = Router()

warehousesRoutes.use(requireAuth)

// ─── All Bins & Barcode Operations (must be registered BEFORE /:id) ─────────
warehousesRoutes.get('/bins', requirePermission(StandardPermissions.INVENTORY_VIEW), warehousesController.listAllBins)
warehousesRoutes.get('/bins/history', requirePermission(StandardPermissions.INVENTORY_VIEW), warehousesController.listBinHistory)
warehousesRoutes.get('/bins/barcode/:barcode', requirePermission(StandardPermissions.INVENTORY_VIEW), warehousesController.scanBin)
warehousesRoutes.get('/bins/product-lookup', requirePermission(StandardPermissions.INVENTORY_VIEW), warehousesController.scanProduct)
warehousesRoutes.post(
  '/bins/barcode',
  requirePermission(StandardPermissions.INVENTORY_CREATE),
  validateRequest(createBarcodeBinSchema),
  warehousesController.createBarcodeBin
)
warehousesRoutes.post(
  '/bins/move-stock',
  requirePermission([StandardPermissions.INVENTORY_TRANSFER, StandardPermissions.INVENTORY_UPDATE]),
  validateRequest(moveStockLocationSchema),
  warehousesController.moveStock
)
warehousesRoutes.post(
  '/bins/bulk-assign',
  requirePermission([StandardPermissions.INVENTORY_TRANSFER, StandardPermissions.INVENTORY_UPDATE]),
  validateRequest(bulkAssignStockLocationSchema),
  warehousesController.bulkAssign
)
warehousesRoutes.get('/bins/:binId/items', requirePermission(StandardPermissions.INVENTORY_VIEW), warehousesController.listBinItems)
warehousesRoutes.put(
  '/bins/:locationId',
  requirePermission([StandardPermissions.INVENTORY_UPDATE, StandardPermissions.INVENTORY_TRANSFER]),
  validateRequest(updateWarehouseLocationSchema),
  warehousesController.updateLocation
)

// ─── Warehouses CRUD ────────────────────────────────────────────────────────
warehousesRoutes.get('/', requirePermission(StandardPermissions.INVENTORY_VIEW), warehousesController.list)
warehousesRoutes.get('/:id', requirePermission(StandardPermissions.INVENTORY_VIEW), warehousesController.getById)
warehousesRoutes.post('/', requirePermission(StandardPermissions.INVENTORY_CREATE), validateRequest(createWarehouseSchema), warehousesController.create)
warehousesRoutes.put('/:id', requirePermission(StandardPermissions.INVENTORY_UPDATE), validateRequest(updateWarehouseSchema), warehousesController.update)

// ─── Warehouse-specific bins / locations ────────────────────────────────────
warehousesRoutes.get('/:id/bins', requirePermission(StandardPermissions.INVENTORY_VIEW), warehousesController.listLocations)
warehousesRoutes.post('/:id/bins', requirePermission(StandardPermissions.INVENTORY_CREATE), validateRequest(createWarehouseLocationSchema.omit({ warehouseId: true })), warehousesController.createLocation)
warehousesRoutes.put('/:id/bins/:locationId', requirePermission(StandardPermissions.INVENTORY_UPDATE), validateRequest(updateWarehouseLocationSchema), warehousesController.updateLocation)
