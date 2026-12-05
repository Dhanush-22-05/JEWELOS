export type AuditAction =
  | 'CREATE'
  | 'UPDATE'
  | 'DELETE'
  | 'LOGIN'
  | 'LOGOUT'
  | 'EXPORT'
  | 'POST'
  | 'CANCEL'
  | 'ADJUST'
  | 'TRANSFER'
  | 'APPROVE'
  | 'REJECT'
  | 'REVOKE'
  | string

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
export type SecuritySeverity = 'INFO' | 'WARNING' | 'CRITICAL' | 'SUCCESS'
export type AlertStatus = 'OPEN' | 'INVESTIGATING' | 'RESOLVED' | 'DISMISSED'

export interface FieldChange {
  field: string
  previous: string | number | boolean | null
  new: string | number | boolean | null
}

export interface AuditRecordDto {
  id: string
  date: string
  timestamp: string
  user: string
  userId: string | null
  userRole?: string | undefined
  action: string
  entity: string
  entityId?: string | null | undefined
  reference: string
  before: string
  after: string
  branch: string
  branchId?: string | null | undefined
  companyId?: string | null | undefined
  riskLevel: RiskLevel
  sourceModule: string
  ip?: string | undefined
  device?: string | undefined
  reason?: string | undefined
  changes: FieldChange[]
  rawDetails?: Record<string, unknown> | undefined
  relatedUrl?: string | undefined
}

export interface SecurityRecordDto {
  id: string
  date: string
  timestamp: string
  actor: string
  userId: string | null
  action: string
  target: string
  targetType?: string | undefined
  ip: string
  device: string
  branch: string
  branchId?: string | null | undefined
  severity: SecuritySeverity
  details: string
  riskLevel: RiskLevel
  metadata?: Record<string, unknown> | undefined
}

export interface ActiveSessionDto {
  id: string
  userId: string
  userName: string
  userEmail: string
  role: string
  branch: string
  ip: string
  device: string
  loginTime: string
  lastActivity: string
  status: 'ACTIVE' | 'REVOKED'
}

export interface SecurityAlertDto {
  id: string
  severity: 'INFO' | 'WARNING' | 'CRITICAL'
  title: string
  description: string
  userOrAccount: string
  timestamp: string
  relatedLogId?: string | undefined
  status: AlertStatus
  assignedTo?: string | undefined
  investigationNotes?: string | undefined
  resolvedAt?: string | undefined
}

export interface AuditKPIDto {
  totalActivities: number
  highRiskActivities: number
  criticalChanges: number
  activitiesToday: number
  successfulLogins: number
  failedLogins: number
  activeSessions: number
  openSecurityAlerts: number
  activityTrend: Array<{ date: string; count: number; highRisk: number }>
  moduleBreakdown: Array<{ module: string; count: number }>
  actionBreakdown: Array<{ action: string; count: number }>
  securityTrend: Array<{ date: string; success: number; failed: number }>
  alertSeverityBreakdown: Array<{ severity: string; count: number }>
}

export interface AuditQueryParams {
  search?: string | undefined
  user?: string | undefined
  branch?: string | undefined
  branchId?: string | undefined
  companyId?: string | undefined
  entity?: string | undefined
  action?: string | undefined
  riskLevel?: string | undefined
  startDate?: string | undefined
  endDate?: string | undefined
  page?: number | undefined
  limit?: number | undefined
  sortBy?: string | undefined
  sortOrder?: 'asc' | 'desc' | undefined
}

export interface SecurityQueryParams {
  search?: string | undefined
  actor?: string | undefined
  branch?: string | undefined
  branchId?: string | undefined
  companyId?: string | undefined
  action?: string | undefined
  severity?: string | undefined
  startDate?: string | undefined
  endDate?: string | undefined
  page?: number | undefined
  limit?: number | undefined
}
