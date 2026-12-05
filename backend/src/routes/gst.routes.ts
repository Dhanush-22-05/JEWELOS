import { Router } from 'express'
import { accountingController } from '../accounting/accounting.controller'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'

export const gstRoutes = Router()

gstRoutes.use(requireAuth)

gstRoutes.get(
  '/dashboard',
  requirePermission(StandardPermissions.ACCOUNTING_VIEW),
  accountingController.getGstDashboard
)

gstRoutes.get(
  '/gstr1',
  requirePermission(StandardPermissions.ACCOUNTING_VIEW),
  accountingController.getGstr1
)

gstRoutes.get(
  '/gstr3b',
  requirePermission(StandardPermissions.ACCOUNTING_VIEW),
  accountingController.getGstr3b
)
