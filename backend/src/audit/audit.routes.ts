import { Router } from 'express'
import { StandardPermissions } from '../common/constants/permissions'
import { requirePermission } from '../middleware/authorization'
import { requireAuth } from '../middleware/require-auth'
import { auditController } from './audit.controller'

export const auditRoutes = Router()

auditRoutes.use(requireAuth)

// ─── KPI & Analytics ──────────────────────────────────────────────────────────
auditRoutes.get('/kpis', requirePermission(StandardPermissions.AUDIT_VIEW), auditController.getKPIs)

// ─── Audit Trail ──────────────────────────────────────────────────────────────
auditRoutes.get('/trail', requirePermission(StandardPermissions.AUDIT_VIEW), auditController.getAuditTrail)
auditRoutes.get('/trail/:id', requirePermission(StandardPermissions.AUDIT_VIEW), auditController.getAuditDetail)

// ─── Security Logs ────────────────────────────────────────────────────────────
auditRoutes.get('/security', requirePermission(StandardPermissions.SECURITY_VIEW), auditController.getSecurityLogs)

// ─── Active Sessions ──────────────────────────────────────────────────────────
auditRoutes.get('/sessions', requirePermission(StandardPermissions.SECURITY_VIEW), auditController.getActiveSessions)
auditRoutes.post('/sessions/:id/revoke', requirePermission(StandardPermissions.SECURITY_UPDATE), auditController.revokeSession)
auditRoutes.post('/sessions/revoke-user', requirePermission(StandardPermissions.SECURITY_UPDATE), auditController.revokeUserSessions)

// ─── Security Alerts ──────────────────────────────────────────────────────────
auditRoutes.get('/alerts', requirePermission(StandardPermissions.SECURITY_VIEW), auditController.getSecurityAlerts)
auditRoutes.patch('/alerts/:id/status', requirePermission(StandardPermissions.SECURITY_UPDATE), auditController.updateAlertStatus)

// ─── Export ───────────────────────────────────────────────────────────────────
auditRoutes.post('/export', requirePermission(StandardPermissions.AUDIT_EXPORT), auditController.exportAudit)
