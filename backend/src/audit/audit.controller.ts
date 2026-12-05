import type { NextFunction, Request, Response } from 'express'
import { createSuccessResponse } from '../common/types/api-response'
import { auditService, AuditService } from './audit.service'
import type { AlertStatus } from './audit.types'

export class AuditController {
  constructor(private readonly service: AuditService = auditService) {}

  private extractActor(res: Response): { id: string; name: string } {
    const user = res.locals.authenticatedUser as { id: string } | undefined
    return {
      id: user?.id || 'SYSTEM',
      name: user?.id ? `User #${user.id.slice(-6)}` : 'Admin',
    }
  }

  getAuditTrail = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.service.listAuditTrail({
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        user: typeof req.query.user === 'string' ? req.query.user : undefined,
        branch: typeof req.query.branch === 'string' ? req.query.branch : undefined,
        entity: typeof req.query.entity === 'string' ? req.query.entity : undefined,
        action: typeof req.query.action === 'string' ? req.query.action : undefined,
        riskLevel: typeof req.query.riskLevel === 'string' ? req.query.riskLevel : undefined,
        startDate: typeof req.query.startDate === 'string' ? req.query.startDate : undefined,
        endDate: typeof req.query.endDate === 'string' ? req.query.endDate : undefined,
        page: req.query.page ? Number(req.query.page) : undefined,
        limit: req.query.limit ? Number(req.query.limit) : undefined,
        sortOrder: req.query.sortOrder === 'asc' ? 'asc' : 'desc',
      })
      res.json(createSuccessResponse(data, 'Audit trail records retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getAuditDetail = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const record = await this.service.getAuditDetail(id)
      if (!record) {
        res.status(404).json({ code: 'NOT_FOUND', message: 'Audit record not found.', status: 404 })
        return
      }
      res.json(createSuccessResponse(record, 'Audit record detail retrieved.'))
    } catch (err) {
      next(err)
    }
  }

  getSecurityLogs = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.service.listSecurityLogs({
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        actor: typeof req.query.actor === 'string' ? req.query.actor : undefined,
        branch: typeof req.query.branch === 'string' ? req.query.branch : undefined,
        action: typeof req.query.action === 'string' ? req.query.action : undefined,
        severity: typeof req.query.severity === 'string' ? req.query.severity : undefined,
        startDate: typeof req.query.startDate === 'string' ? req.query.startDate : undefined,
        endDate: typeof req.query.endDate === 'string' ? req.query.endDate : undefined,
        page: req.query.page ? Number(req.query.page) : undefined,
        limit: req.query.limit ? Number(req.query.limit) : undefined,
      })
      res.json(createSuccessResponse(data, 'Security access logs retrieved.'))
    } catch (err) {
      next(err)
    }
  }

  getActiveSessions = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.service.listActiveSessions()
      res.json(createSuccessResponse(data, 'Active user sessions retrieved.'))
    } catch (err) {
      next(err)
    }
  }

  revokeSession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const sessionId = req.params.id as string
      const actor = this.extractActor(res)
      const result = await this.service.revokeSession(sessionId, actor.name)
      res.json(createSuccessResponse(result, 'Session revoked.'))
    } catch (err) {
      next(err)
    }
  }

  revokeUserSessions = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.body?.userId as string
      if (!userId) {
        res.status(400).json({ code: 'INVALID_REQUEST', message: 'userId is required.', status: 400 })
        return
      }
      const actor = this.extractActor(res)
      const result = await this.service.revokeAllUserSessions(userId, actor.name)
      res.json(createSuccessResponse(result, 'All user sessions revoked.'))
    } catch (err) {
      next(err)
    }
  }

  getSecurityAlerts = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.service.listSecurityAlerts()
      res.json(createSuccessResponse(data, 'Security alerts retrieved.'))
    } catch (err) {
      next(err)
    }
  }

  updateAlertStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const alertId = req.params.id as string
      const status = req.body?.status as AlertStatus
      const notes = req.body?.notes as string | undefined
      if (!status || !['OPEN', 'INVESTIGATING', 'RESOLVED', 'DISMISSED'].includes(status)) {
        res.status(400).json({ code: 'INVALID_STATUS', message: 'Valid alert status is required.', status: 400 })
        return
      }
      const actor = this.extractActor(res)
      const result = await this.service.updateAlertStatus(alertId, status, notes, actor.name)
      res.json(createSuccessResponse(result, 'Alert status updated.'))
    } catch (err) {
      next(err)
    }
  }

  getKPIs = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.service.getAuditKPIs()
      res.json(createSuccessResponse(data, 'Audit KPIs and metrics retrieved.'))
    } catch (err) {
      next(err)
    }
  }

  exportAudit = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const type = (req.body?.type === 'security' ? 'security' : 'audit') as 'audit' | 'security'
      const format = (req.body?.format === 'json' ? 'json' : 'csv') as 'csv' | 'json'
      const filters = (req.body?.filters as Record<string, unknown>) || {}
      const actor = this.extractActor(res)

      const content = await this.service.exportAuditLog(type, format, filters, actor.name)

      if (format === 'csv') {
        res.setHeader('Content-Type', 'text/csv')
        res.setHeader('Content-Disposition', `attachment; filename="${type}_log_${Date.now()}.csv"`)
        res.send(content)
      } else {
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Content-Disposition', `attachment; filename="${type}_log_${Date.now()}.json"`)
        res.send(content)
      }
    } catch (err) {
      next(err)
    }
  }
}

export const auditController = new AuditController()
