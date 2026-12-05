import { Router } from 'express'
import { approvalsController } from './approvals.controller'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'

export const approvalsRoutes = Router()

// All approval routes require valid authenticated user session
approvalsRoutes.use(requireAuth)

// List & counts
approvalsRoutes.get('/counts', requirePermission([StandardPermissions.APPROVALS_VIEW, StandardPermissions.APPROVALS_APPROVE, StandardPermissions.METALS_APPROVE, StandardPermissions.METAL_RATES_APPROVE]), approvalsController.getCounts)
approvalsRoutes.get('/', requirePermission([StandardPermissions.APPROVALS_VIEW, StandardPermissions.APPROVALS_APPROVE, StandardPermissions.METALS_APPROVE, StandardPermissions.METAL_RATES_APPROVE]), approvalsController.listRequests)
approvalsRoutes.get('/:id', requirePermission([StandardPermissions.APPROVALS_VIEW, StandardPermissions.APPROVALS_APPROVE, StandardPermissions.METALS_APPROVE, StandardPermissions.METAL_RATES_APPROVE]), approvalsController.getRequestById)

// Create approval request
approvalsRoutes.post('/', requirePermission([StandardPermissions.APPROVALS_CREATE, StandardPermissions.APPROVALS_VIEW]), approvalsController.createRequest)

// Send OTP for sensitive requests
approvalsRoutes.post('/:id/send-otp', requirePermission(StandardPermissions.APPROVALS_APPROVE), approvalsController.sendOtp)

// Approve & Reject
approvalsRoutes.post('/:id/approve', requirePermission([StandardPermissions.APPROVALS_APPROVE, StandardPermissions.METALS_APPROVE, StandardPermissions.METAL_RATES_APPROVE]), approvalsController.approveRequest)
approvalsRoutes.post('/:id/reject', requirePermission([StandardPermissions.APPROVALS_REJECT, StandardPermissions.APPROVALS_APPROVE, StandardPermissions.METALS_APPROVE, StandardPermissions.METAL_RATES_APPROVE]), approvalsController.rejectRequest)
