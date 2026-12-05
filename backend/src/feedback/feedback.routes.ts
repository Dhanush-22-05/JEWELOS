import { Router } from 'express'
import { feedbackController } from './feedback.controller'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'

export const feedbackRoutes = Router()

// ─── Public Endpoints (Customer-Facing — No Auth Required) ───────────────────
feedbackRoutes.get('/public/:token', feedbackController.getPublicFeedbackByToken)
feedbackRoutes.get('/public/token/:token', feedbackController.getPublicFeedbackByToken)
feedbackRoutes.post('/public/:token/submit', feedbackController.submitCustomerFeedback)
feedbackRoutes.post('/public/submit', feedbackController.submitCustomerFeedback)

// ─── Staff Management Endpoints (Requires Auth & Permissions) ────────────────
feedbackRoutes.use(requireAuth)

feedbackRoutes.get('/', requirePermission(StandardPermissions.CUSTOMERS_VIEW), feedbackController.listFeedbacks)
feedbackRoutes.get('/metrics', requirePermission(StandardPermissions.CUSTOMERS_VIEW), feedbackController.getMetrics)
feedbackRoutes.post('/generate-link', requirePermission(StandardPermissions.CUSTOMERS_UPDATE), feedbackController.generateFeedbackLink)
feedbackRoutes.post('/send-link', requirePermission(StandardPermissions.CUSTOMERS_UPDATE), feedbackController.sendFeedbackLink)
feedbackRoutes.patch('/:id/manage', requirePermission(StandardPermissions.CUSTOMERS_UPDATE), feedbackController.manageTicket)
feedbackRoutes.get('/:id/audit-trail', requirePermission(StandardPermissions.CUSTOMERS_VIEW), feedbackController.getAuditHistory)

