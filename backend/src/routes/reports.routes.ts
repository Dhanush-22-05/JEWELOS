import { Router } from 'express'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'
import { salesReportsController } from '../sales/sales.reports.controller'

export const reportsRoutes = Router()

reportsRoutes.use(requireAuth)

// ─── Sales Reports ─────────────────────────────────────────────────────
reportsRoutes.get('/sales/summary', requirePermission(StandardPermissions.SALES_VIEW), salesReportsController.getSalesSummary)
reportsRoutes.get('/sales/invoices', requirePermission(StandardPermissions.SALES_VIEW), salesReportsController.getInvoiceDetails)
reportsRoutes.get('/sales/metal-weights', requirePermission(StandardPermissions.SALES_VIEW), salesReportsController.getMetalWeights)
reportsRoutes.get('/sales/payments-outstanding', requirePermission(StandardPermissions.SALES_VIEW), salesReportsController.getPaymentsOutstanding)
reportsRoutes.get('/sales/profit-making-charges', requirePermission(StandardPermissions.SALES_VIEW), salesReportsController.getProfitMakingCharges)
reportsRoutes.get('/sales', requirePermission(StandardPermissions.SALES_VIEW), salesReportsController.getOverview)

