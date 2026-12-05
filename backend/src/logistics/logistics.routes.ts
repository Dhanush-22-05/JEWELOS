import { Router } from 'express'
import { logisticsController } from './logistics.controller'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'

export const logisticsRoutes = Router()

logisticsRoutes.use(requireAuth)

// Summary
logisticsRoutes.get('/summary', logisticsController.getSummary)

// 1. Delivery Notes
logisticsRoutes.get(
  '/eligible-orders',
  requirePermission(StandardPermissions.SALES_VIEW),
  logisticsController.getEligibleOrders
)
logisticsRoutes.get(
  '/delivery-notes',
  requirePermission(StandardPermissions.SALES_VIEW),
  logisticsController.getDeliveryNotes
)
logisticsRoutes.get(
  '/delivery-notes/:id',
  requirePermission(StandardPermissions.SALES_VIEW),
  logisticsController.getDeliveryNoteById
)
logisticsRoutes.post(
  '/delivery-notes',
  requirePermission(StandardPermissions.SALES_CREATE),
  logisticsController.createDeliveryNote
)
logisticsRoutes.patch(
  '/delivery-notes/:id/status',
  requirePermission(StandardPermissions.SALES_CREATE),
  logisticsController.updateDeliveryNoteStatus
)

// 2. Transit Dispatches
logisticsRoutes.get(
  '/transit-dispatches',
  requirePermission(StandardPermissions.INVENTORY_VIEW),
  logisticsController.getTransitDispatches
)
logisticsRoutes.get(
  '/transit-dispatches/eligible-stock-transfers',
  requirePermission(StandardPermissions.INVENTORY_VIEW),
  logisticsController.getEligibleStockTransfers
)
logisticsRoutes.post(
  '/transit-dispatches',
  requirePermission(StandardPermissions.INVENTORY_TRANSFER),
  logisticsController.createTransitDispatch
)
logisticsRoutes.patch(
  '/transit-dispatches/:id/status',
  requirePermission(StandardPermissions.INVENTORY_TRANSFER),
  logisticsController.updateTransitDispatchStatus
)

// 3. Cargo Consignments
logisticsRoutes.get(
  '/cargo-consignments/eligible-sources',
  requirePermission([StandardPermissions.INVENTORY_VIEW, StandardPermissions.SALES_VIEW]),
  logisticsController.getEligibleCargoSources
)
logisticsRoutes.get(
  '/cargo-consignments',
  requirePermission([StandardPermissions.INVENTORY_VIEW, StandardPermissions.SALES_VIEW]),
  logisticsController.getCargoConsignments
)
logisticsRoutes.get(
  '/cargo-consignments/:id',
  requirePermission([StandardPermissions.INVENTORY_VIEW, StandardPermissions.SALES_VIEW]),
  logisticsController.getCargoById
)
logisticsRoutes.post(
  '/cargo-consignments',
  requirePermission([StandardPermissions.INVENTORY_TRANSFER, StandardPermissions.SALES_CREATE]),
  logisticsController.createCargoConsignment
)
logisticsRoutes.patch(
  '/cargo-consignments/:id/status',
  requirePermission([StandardPermissions.INVENTORY_TRANSFER, StandardPermissions.SALES_CREATE]),
  logisticsController.updateCargoStatus
)
