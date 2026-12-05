export type HiringForm = 'employee' | 'watchman' | 'manager' | 'admin'

const employeeRoleCodes = new Set(['EMPLOYEE', 'SALESPERSON', 'ACCOUNTANT', 'KARIGAR_MANAGER', 'VIEWER'])

export function formForRole(code: string): HiringForm | null {
  if (code === 'ADMIN') return 'admin'
  if (code === 'MANAGER') return 'manager'
  if (code === 'WATCHMAN') return 'watchman'
  if (employeeRoleCodes.has(code)) return 'employee'
  return null
}

export function applicantRoleAllowed(code: string) {
  return formForRole(code) !== null
}

export function isInviteAvailable(
  invite: { expiresAt: Date; usedAt: Date | null; revokedAt: Date | null },
  now = new Date(),
) {
  return !invite.usedAt && !invite.revokedAt && invite.expiresAt > now
}

type GrantScope = { companyId: string; branchId?: string; roleCode?: string }

export function isGlobalOwner(grants: GrantScope[]) {
  return grants.some(grant => grant.roleCode === 'OWNER')
}

export function isOrgAdmin(grants: GrantScope[], companyId: string) {
  return isGlobalOwner(grants) || grants.some(grant => grant.roleCode === 'OWNER' || (grant.companyId === companyId && grant.roleCode === 'ADMIN' && !grant.branchId))
}

export function isBranchAdmin(grants: GrantScope[], companyId: string, branchId: string) {
  return grants.some(grant => grant.companyId === companyId && grant.roleCode === 'ADMIN' && grant.branchId === branchId)
}

export const MANAGEMENT_ROLES = new Set(['ADMIN', 'MANAGER'])

export function isManagementRole(code: string): boolean {
  return MANAGEMENT_ROLES.has(code)
}

export function isBranchManager(grants: GrantScope[], companyId: string, branchId: string) {
  return grants.some(grant => grant.companyId === companyId && grant.roleCode === 'MANAGER' && grant.branchId === branchId)
}

export function isReviewer(grants: GrantScope[]) {
  return grants.some(grant => grant.roleCode === 'OWNER' || grant.roleCode === 'ADMIN' || grant.roleCode === 'MANAGER')
}

export function reviewerCanAccessBranch(grants: GrantScope[], companyId: string, branchId: string) {
  // Global Owner can access any branch
  if (isGlobalOwner(grants)) return true
  // Org Admin can access any branch in their company
  if (isOrgAdmin(grants, companyId)) return true
  // Branch Admin can access their assigned branch
  if (isBranchAdmin(grants, companyId, branchId)) return true
  // Branch Manager can access their assigned branch
  if (isBranchManager(grants, companyId, branchId)) return true
  // Regular employees cannot review applications
  return false
}

export function mayIssueRoleInvite(
  role: string,
  grants: GrantScope[],
  companyId: string,
  branchId: string,
) {
  // Management Onboarding only allows Branch Admin (ADMIN) and Branch Manager (MANAGER)
  if (!isManagementRole(role)) return false

  // Organization Admin or Global Owner can invite Branch Admins (ADMIN) and Managers (MANAGER) within their company
  if (isOrgAdmin(grants, companyId)) {
    return true
  }

  // Branch Admin can invite Branch Managers or Branch Admins in their own authorized branch only
  if (isBranchAdmin(grants, companyId, branchId)) {
    return isManagementRole(role)
  }

  // Branch Manager can invite Branch Managers in their own authorized branch only
  if (isBranchManager(grants, companyId, branchId)) {
    return role === 'MANAGER'
  }

  // Manager or regular employee cannot invite for other branches or unauthorized roles
  return false
}

export function mayProvisionRole(decision: string, role: string, authorizedRole: string, reviewerRoles: string[]) {
  if (decision !== 'APPROVE' || role !== authorizedRole || !applicantRoleAllowed(role)) return false
  const hasElevatedReviewer = reviewerRoles.includes('OWNER') || reviewerRoles.includes('ADMIN')
  return hasElevatedReviewer
}

export function verificationFallback() {
  return 'PENDING_MANUAL_VERIFICATION'
}

export function validatePublicAppUrl(value: string | undefined, nodeEnv = process.env.NODE_ENV) {
  if (!value) return null
  try {
    const parsed = new URL(value)
    if (parsed.username || parsed.password || parsed.search || parsed.hash
        || (parsed.pathname !== '' && parsed.pathname !== '/')) return null
    const loopback = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(parsed.hostname)
    if (parsed.protocol === 'https:' && (nodeEnv !== 'production' || !loopback)) return parsed.origin
    if (parsed.protocol === 'http:' && nodeEnv !== 'production' && loopback) return parsed.origin
    return null
  } catch {
    return null
  }
}

export function safeOnboardingAudit(action: string, actorId: string) {
  return { action, actor: actorId }
}

export function sanitizeAuditReason(reason: string, applicant?: { name: string; email: string; phone: string }) {
  let safe = reason.trim()
  for (const value of [applicant?.name, applicant?.email, applicant?.phone]) {
    if (value) safe = safe.replace(new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '[redacted]')
  }
  return safe
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/gi, '[redacted ID]')
    .replace(/\b\d{12}\b/g, '[redacted number]')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[redacted email]')
    .replace(/\b(password|passcode|token|secret)\s*[:=]\s*\S+/gi, '$1=[redacted]')
    .slice(0, 500)
}
