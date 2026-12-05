import { Router } from 'express'
import { inventoryController } from './inventory.controller'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { validateRequest } from '../common/middleware/validate'
import { StandardPermissions } from '../common/constants/permissions'
import {
  stockReceiptSchema,
  stockIssueSchema,
  stockTransferRequestSchema,
  stockTransferReasonSchema,
  stockTransferReceiveSchema,
  stockAdjustmentSchema,
  updateStockAdjustmentSchema,
  stockCountSessionSchema,
  updateStockCountItemSchema,
  lowStockThresholdSchema,
  createReadyMadeJewellerySchema,
  createGenericMaterialSchema,
} from './inventory.validator'

export const inventoryRoutes = Router()

inventoryRoutes.use(requireAuth)

// Ready-Made Finished Jewellery (Gold, Silver, Diamond)
inventoryRoutes.get(
  '/ready-made-jewellery',
  requirePermission(StandardPermissions.INVENTORY_VIEW),
  inventoryController.listReadyMadeJewellery
)
inventoryRoutes.post(
  '/ready-made-jewellery',
  requirePermission(StandardPermissions.INVENTORY_CREATE),
  validateRequest(createReadyMadeJewellerySchema),
  inventoryController.createReadyMadeJewellery
)

// Quick Generic Item (Loose Bullion & Workshop Raw Materials)
inventoryRoutes.get(
  '/generic-materials',
  requirePermission(StandardPermissions.INVENTORY_VIEW),
  inventoryController.listGenericMaterials
)
inventoryRoutes.post(
  '/generic-materials',
  requirePermission(StandardPermissions.INVENTORY_CREATE),
  validateRequest(createGenericMaterialSchema),
  inventoryController.createGenericMaterial
)

// Summary & Reconciliation & Lookups (Must be registered BEFORE /:id)
inventoryRoutes.get('/summary', requirePermission(StandardPermissions.INVENTORY_VIEW), inventoryController.getSummary)
inventoryRoutes.get('/reconciliation', requirePermission(StandardPermissions.INVENTORY_VIEW), inventoryController.getReconciliation)
inventoryRoutes.get('/search', requirePermission(StandardPermissions.INVENTORY_VIEW), inventoryController.lookup)
inventoryRoutes.get('/ledger', requirePermission(StandardPermissions.INVENTORY_VIEW), inventoryController.getLedgerMovements)
inventoryRoutes.get('/balance', requirePermission(StandardPermissions.INVENTORY_VIEW), inventoryController.getStockBalances)
inventoryRoutes.get('/low-stock', requirePermission(StandardPermissions.INVENTORY_VIEW), inventoryController.getLowStockAlerts)
inventoryRoutes.post('/low-stock', requirePermission(StandardPermissions.INVENTORY_CREATE), validateRequest(lowStockThresholdSchema), inventoryController.setLowStockThreshold)

// Receipts & Issues
inventoryRoutes.get('/next-item-code', requirePermission(StandardPermissions.INVENTORY_CREATE), inventoryController.nextItemCode)
inventoryRoutes.post('/receipts', requirePermission(StandardPermissions.INVENTORY_CREATE), validateRequest(stockReceiptSchema), inventoryController.receiveStock)
inventoryRoutes.post('/issues', requirePermission(StandardPermissions.INVENTORY_CREATE), validateRequest(stockIssueSchema), inventoryController.issueStock)

// Transfers
inventoryRoutes.get('/transfers', requirePermission(StandardPermissions.INVENTORY_VIEW), inventoryController.listTransfers)
inventoryRoutes.get('/transfers/summary', requirePermission(StandardPermissions.INVENTORY_VIEW), inventoryController.transferSummary)
inventoryRoutes.get('/transfers/eligible-branches', requirePermission(StandardPermissions.INVENTORY_VIEW), inventoryController.getEligibleTransferBranches)
inventoryRoutes.post('/transfers', requirePermission(StandardPermissions.INVENTORY_TRANSFER), validateRequest(stockTransferRequestSchema), inventoryController.requestTransfer)
inventoryRoutes.get('/transfers/:id', requirePermission(StandardPermissions.INVENTORY_VIEW), inventoryController.getTransfer)
inventoryRoutes.post('/transfers/:id/approve', requirePermission(StandardPermissions.INVENTORY_APPROVE), inventoryController.approveTransfer)
inventoryRoutes.post('/transfers/:id/allocate', requirePermission(StandardPermissions.INVENTORY_TRANSFER), inventoryController.allocateTransfer)
inventoryRoutes.post('/transfers/:id/ready-for-dispatch', requirePermission(StandardPermissions.INVENTORY_TRANSFER), inventoryController.markReadyForDispatch)
inventoryRoutes.post('/transfers/:id/dispatch', requirePermission(StandardPermissions.INVENTORY_TRANSFER), inventoryController.dispatchTransfer)
inventoryRoutes.post('/transfers/:id/receive', requirePermission(StandardPermissions.INVENTORY_TRANSFER), validateRequest(stockTransferReceiveSchema), inventoryController.receiveTransfer)
inventoryRoutes.post('/transfers/:id/reject', requirePermission(StandardPermissions.INVENTORY_APPROVE), validateRequest(stockTransferReasonSchema), inventoryController.rejectTransfer)
inventoryRoutes.post('/transfers/:id/cancel', requirePermission(StandardPermissions.INVENTORY_TRANSFER), validateRequest(stockTransferReasonSchema), inventoryController.cancelTransfer)

// Adjustments
inventoryRoutes.get('/adjustments', requirePermission(StandardPermissions.INVENTORY_VIEW), inventoryController.listAdjustments)
inventoryRoutes.post('/adjustments', requirePermission(StandardPermissions.INVENTORY_ADJUST), validateRequest(stockAdjustmentSchema), inventoryController.createAdjustment)
inventoryRoutes.get('/adjustments/:id/history', requirePermission(StandardPermissions.INVENTORY_VIEW), inventoryController.getAdjustmentHistory)
inventoryRoutes.put('/adjustments/:id', requirePermission(StandardPermissions.INVENTORY_ADJUST), validateRequest(updateStockAdjustmentSchema), inventoryController.updateAdjustment)

// Physical Counts & Audits
inventoryRoutes.get('/counts', requirePermission(StandardPermissions.INVENTORY_VIEW), inventoryController.listCountSessions)
inventoryRoutes.post('/counts', requirePermission(StandardPermissions.INVENTORY_ADJUST), validateRequest(stockCountSessionSchema), inventoryController.createCountSession)
inventoryRoutes.get('/counts/:id/search', requirePermission(StandardPermissions.INVENTORY_VIEW), inventoryController.searchCountItem)
inventoryRoutes.get('/counts/:id', requirePermission(StandardPermissions.INVENTORY_VIEW), inventoryController.getCountSessionById)
inventoryRoutes.post('/counts/:id/items/:itemId', requirePermission(StandardPermissions.INVENTORY_UPDATE), validateRequest(updateStockCountItemSchema), inventoryController.recordCountItem)
inventoryRoutes.post('/counts/:id/approve', requirePermission(StandardPermissions.INVENTORY_APPROVE), inventoryController.approveCountSession)
inventoryRoutes.post('/counts/:id/reopen', requirePermission(StandardPermissions.INVENTORY_APPROVE), inventoryController.reopenCountSession)

// Items Listing & Details
inventoryRoutes.get('/', requirePermission(StandardPermissions.INVENTORY_VIEW), inventoryController.list)
inventoryRoutes.get('/:id', requirePermission(StandardPermissions.INVENTORY_VIEW), inventoryController.getById)
