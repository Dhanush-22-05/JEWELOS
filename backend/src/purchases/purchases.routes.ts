import { Router } from 'express'
import { purchasesController } from './purchases.controller'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'

export const purchasesRoutes = Router()

purchasesRoutes.use(requireAuth)

// ─── Purchase Requests ──────────────────────────────────────────────────
purchasesRoutes.get('/requests', requirePermission(StandardPermissions.PURCHASES_VIEW), purchasesController.listRequests)
purchasesRoutes.post('/requests', requirePermission(StandardPermissions.PURCHASES_CREATE), purchasesController.createRequest)

// ─── Purchase Orders ────────────────────────────────────────────────────
purchasesRoutes.get('/orders', requirePermission(StandardPermissions.PURCHASES_VIEW), purchasesController.listOrders)
purchasesRoutes.post('/orders', requirePermission(StandardPermissions.PURCHASES_CREATE), purchasesController.createOrder)
purchasesRoutes.get('/orders/:id/items', requirePermission(StandardPermissions.PURCHASES_VIEW), purchasesController.getOrderItems)
purchasesRoutes.get('/orders/:id', requirePermission(StandardPermissions.PURCHASES_VIEW), purchasesController.getOrderById)
purchasesRoutes.put('/orders/:id', requirePermission(StandardPermissions.PURCHASES_UPDATE), purchasesController.updateOrder)
purchasesRoutes.post('/orders/:id/submit', requirePermission(StandardPermissions.PURCHASES_CREATE), purchasesController.submitOrder)
purchasesRoutes.post('/orders/:id/approve', requirePermission(StandardPermissions.PURCHASES_APPROVE), purchasesController.approveOrder)
purchasesRoutes.post('/orders/:id/cancel', requirePermission(StandardPermissions.PURCHASES_UPDATE), purchasesController.cancelOrder)

// ─── Goods Receipt Notes (GRN) ──────────────────────────────────────────
purchasesRoutes.get('/grn', requirePermission(StandardPermissions.PURCHASES_VIEW), purchasesController.listGoodsReceipts)
purchasesRoutes.get('/grn/:id', requirePermission(StandardPermissions.PURCHASES_VIEW), purchasesController.getGrnById)
purchasesRoutes.post('/grn', requirePermission(StandardPermissions.PURCHASES_POST), purchasesController.createGoodsReceipt)

// ─── Purchase Invoices ──────────────────────────────────────────────────
purchasesRoutes.get('/invoices', requirePermission(StandardPermissions.PURCHASES_VIEW), purchasesController.listInvoices)
purchasesRoutes.get('/invoices/:id', requirePermission(StandardPermissions.PURCHASES_VIEW), purchasesController.getInvoiceById)
purchasesRoutes.post('/invoices', requirePermission(StandardPermissions.PURCHASES_CREATE), purchasesController.createPurchaseInvoice)

// ─── Supplier Payments ──────────────────────────────────────────────────
purchasesRoutes.get('/payments', requirePermission(StandardPermissions.PURCHASES_VIEW), purchasesController.listPayments)
purchasesRoutes.post('/payments', requirePermission(StandardPermissions.PURCHASES_POST), purchasesController.createSupplierPayment)

// ─── Purchase Returns ───────────────────────────────────────────────────
purchasesRoutes.get('/returns', requirePermission(StandardPermissions.PURCHASES_VIEW), purchasesController.listPurchaseReturns)
purchasesRoutes.get('/returns/:id', requirePermission(StandardPermissions.PURCHASES_VIEW), purchasesController.getReturnById)
purchasesRoutes.post('/returns', requirePermission(StandardPermissions.PURCHASES_CREATE), purchasesController.createPurchaseReturn)
purchasesRoutes.put('/returns/:id', requirePermission(StandardPermissions.PURCHASES_UPDATE), purchasesController.updatePurchaseReturn)
purchasesRoutes.post('/returns/:id/submit', requirePermission(StandardPermissions.PURCHASES_CREATE), purchasesController.submitPurchaseReturn)
purchasesRoutes.post('/returns/:id/approve', requirePermission(StandardPermissions.PURCHASES_APPROVE), purchasesController.approvePurchaseReturn)
purchasesRoutes.post('/returns/:id/reject', requirePermission(StandardPermissions.PURCHASES_APPROVE), purchasesController.rejectPurchaseReturn)
purchasesRoutes.post('/returns/:id/post', requirePermission(StandardPermissions.PURCHASES_POST), purchasesController.postPurchaseReturn)
purchasesRoutes.post('/returns/:id/complete', requirePermission(StandardPermissions.PURCHASES_POST), purchasesController.completePurchaseReturn)
purchasesRoutes.post('/returns/:id/cancel', requirePermission(StandardPermissions.PURCHASES_UPDATE), purchasesController.cancelPurchaseReturn)
purchasesRoutes.post('/returns/:id/adjust-credit', requirePermission(StandardPermissions.PURCHASES_POST), purchasesController.adjustReturnCredit)
purchasesRoutes.post('/returns/:id/refund-credit', requirePermission(StandardPermissions.PURCHASES_POST), purchasesController.refundReturnCredit)

// ─── Supplier Ledger & Audit ────────────────────────────────────────────
purchasesRoutes.get('/suppliers/:supplierId/ledger', requirePermission(StandardPermissions.PURCHASES_VIEW), purchasesController.getSupplierLedger)
purchasesRoutes.get('/suppliers/:supplierId/payable', requirePermission(StandardPermissions.PURCHASES_VIEW), purchasesController.getSupplierPayableSummary)
purchasesRoutes.get('/audit', requirePermission(StandardPermissions.PURCHASES_VIEW), purchasesController.listAuditLogs)
