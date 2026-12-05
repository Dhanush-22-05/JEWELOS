import { Router } from 'express'
import { requireAuth } from '../middleware/require-auth.js'
import { requirePermission } from '../middleware/authorization.js'
import { StandardPermissions } from '../common/constants/permissions.js'
import * as ctrl from './attendance.controller.js'

const router = Router()

// Public / Token-authenticated hardware webhook for physical attendance terminals
router.post('/webhook/punch', ctrl.handleDeviceWebhookPunch)

// All user-facing attendance routes require standard authentication
router.use(requireAuth)

// ─── Attendance Records ──────────────────────────────────────────────────────────
router.get('/', requirePermission(StandardPermissions.HR_VIEW), ctrl.listAttendance)
router.post('/manual', requirePermission(StandardPermissions.HR_CREATE), ctrl.recordManualAttendance)
router.post('/:id/correct', requirePermission(StandardPermissions.HR_UPDATE), ctrl.correctAttendance)
router.get('/:id/audit', requirePermission(StandardPermissions.HR_VIEW), ctrl.getAttendanceAudit)

// ─── Device Management ───────────────────────────────────────────────────────────
router.get('/devices', requirePermission(StandardPermissions.HR_VIEW), ctrl.listDevices)
router.post('/devices', requirePermission(StandardPermissions.HR_CREATE), ctrl.registerDevice)
router.get('/devices/:id', requirePermission(StandardPermissions.HR_VIEW), ctrl.getDevice)
router.put('/devices/:id', requirePermission(StandardPermissions.HR_UPDATE), ctrl.updateDevice)
router.patch('/devices/:id/status', requirePermission(StandardPermissions.HR_UPDATE), ctrl.toggleDeviceStatus)
router.delete('/devices/:id', requirePermission(StandardPermissions.HR_DELETE), ctrl.deleteDevice)
router.post('/devices/:id/test', requirePermission(StandardPermissions.HR_VIEW), ctrl.testDeviceConnection)
router.post('/devices/:id/sync', requirePermission(StandardPermissions.HR_UPDATE), ctrl.syncDevicePunches)
router.get('/devices/:id/sync-logs', requirePermission(StandardPermissions.HR_VIEW), ctrl.getDeviceSyncLogs)
router.post('/devices/:id/simulate-punch', requirePermission(StandardPermissions.HR_CREATE), ctrl.simulateDevicePunch)

export default router
export { router as attendanceRoutes }
