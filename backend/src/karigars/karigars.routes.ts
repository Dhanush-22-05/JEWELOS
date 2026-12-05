import { Router } from 'express'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'
import { validateRequest } from '../common/middleware/validate'
import { karigarsController } from './karigars.controller'
import {
  assignEmployeeKarigarSchema,
  createKarigarSchema,
  karigarListHttpSchema,
  karigarStatusSchema,
  ledgerListHttpSchema,
  materialIssueSchema,
  materialReturnSchema,
  settlementListHttpSchema,
  settlementPaymentSchema,
  settlementSchema,
  updateKarigarSchema,
  wastageApprovalSchema,
  wastageLimitSchema,
  wastageRecordSchema,
  wastageRecoverySchema,
} from './karigars.validator'

export const karigarsRoutes = Router()
karigarsRoutes.use(requireAuth)

karigarsRoutes.get('/lookups', requirePermission(StandardPermissions.KARIGAR_VIEW), karigarsController.lookups)
karigarsRoutes.get('/permanent-candidates', requirePermission(StandardPermissions.KARIGAR_VIEW), karigarsController.permanentCandidates)
karigarsRoutes.post('/employees/:employeeId/assign', requirePermission(StandardPermissions.KARIGAR_CREATE), validateRequest(assignEmployeeKarigarSchema), karigarsController.assignEmployee)
karigarsRoutes.delete('/employees/:employeeId/assign', requirePermission(StandardPermissions.KARIGAR_UPDATE), karigarsController.unassignEmployee)
karigarsRoutes.get('/ledger', requirePermission(StandardPermissions.KARIGAR_VIEW), validateRequest(ledgerListHttpSchema), karigarsController.ledger)
karigarsRoutes.post('/materials/issue', requirePermission(StandardPermissions.KARIGAR_MATERIAL_ISSUE), validateRequest(materialIssueSchema), karigarsController.issue)
karigarsRoutes.post('/materials/return', requirePermission(StandardPermissions.KARIGAR_MATERIAL_RETURN), validateRequest(materialReturnSchema), karigarsController.returnMaterial)

karigarsRoutes.get('/settlements', requirePermission(StandardPermissions.KARIGAR_VIEW), validateRequest(settlementListHttpSchema), karigarsController.settlements)
karigarsRoutes.get('/eligible-job-cards/:karigarId', requirePermission(StandardPermissions.KARIGAR_VIEW), karigarsController.eligibleJobCards)
karigarsRoutes.post('/settlements', requirePermission(StandardPermissions.KARIGAR_SETTLEMENT), validateRequest(settlementSchema), karigarsController.createSettlement)
karigarsRoutes.post('/settlements/:id/payments', requirePermission(StandardPermissions.KARIGAR_PAYMENT), validateRequest(settlementPaymentSchema), karigarsController.recordPayment)

karigarsRoutes.get('/wastage/limits', requirePermission(StandardPermissions.KARIGAR_VIEW), karigarsController.wastageLimits)
karigarsRoutes.post('/wastage/limits', requirePermission(StandardPermissions.KARIGAR_UPDATE), validateRequest(wastageLimitSchema), karigarsController.createWastageLimit)
karigarsRoutes.put('/wastage/limits/:id', requirePermission(StandardPermissions.KARIGAR_UPDATE), validateRequest(wastageLimitSchema), karigarsController.updateWastageLimit)
karigarsRoutes.get('/wastage/dashboard', requirePermission(StandardPermissions.KARIGAR_VIEW), karigarsController.wastageDashboard)
karigarsRoutes.get('/wastage/records', requirePermission(StandardPermissions.KARIGAR_VIEW), karigarsController.wastageRecords)
karigarsRoutes.post('/wastage/records', requirePermission(StandardPermissions.KARIGAR_MATERIAL_RETURN), validateRequest(wastageRecordSchema), karigarsController.recordWastage)
karigarsRoutes.post('/wastage/records/:id/review', requirePermission(StandardPermissions.KARIGAR_WASTAGE_APPROVE), validateRequest(wastageApprovalSchema), karigarsController.approveWastage)
karigarsRoutes.post('/wastage/records/:id/recover', requirePermission(StandardPermissions.KARIGAR_WASTAGE_APPROVE), validateRequest(wastageRecoverySchema), karigarsController.recoverWastage)

karigarsRoutes.get('/', requirePermission(StandardPermissions.KARIGAR_VIEW), validateRequest(karigarListHttpSchema), karigarsController.list)
karigarsRoutes.post('/', requirePermission(StandardPermissions.KARIGAR_CREATE), validateRequest(createKarigarSchema), karigarsController.create)
karigarsRoutes.get('/:id', requirePermission(StandardPermissions.KARIGAR_VIEW), karigarsController.getById)
karigarsRoutes.put('/:id', requirePermission(StandardPermissions.KARIGAR_UPDATE), validateRequest(updateKarigarSchema), karigarsController.update)
karigarsRoutes.patch('/:id/status', requirePermission(StandardPermissions.KARIGAR_UPDATE), validateRequest(karigarStatusSchema), karigarsController.setStatus)
