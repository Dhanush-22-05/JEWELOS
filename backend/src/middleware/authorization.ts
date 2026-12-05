import type { RequestHandler } from 'express'
import { ForbiddenError } from '../common/errors/app-error'

export const permissionCodes = {
  customersRead: 'customers:read',
  tagsRead: 'tags:read',
  expenseReimburse: 'hr:expense_reimburse',
} as const

export interface AuthorizationGrant {
  companyId: string
  branchId?: string
  roleCode?: string
  permissions: string[]
}

export interface AuthenticatedUser {
  id: string
  name?: string
  email?: string
  grants: AuthorizationGrant[]
}

export interface TenantScopeFilters {
  companyId?: string
  branchId?: string
}

export interface TenantScopeTerm {
  companyId?: string
  branchId?: string
}

export function hasPermission(user: AuthenticatedUser, permissionCode: string): boolean {
  const targetLower = permissionCode.toLowerCase().replace(/_/g, ':')
  const targetUpper = permissionCode.toUpperCase().replace(/:/g, '_')
  return user.grants.some(grant =>
    grant.permissions.includes(permissionCode)
    || grant.permissions.includes(targetLower)
    || grant.permissions.includes(targetUpper)
  )
}

export function isOrganizationAdmin(user: AuthenticatedUser): boolean {
  return user.grants.some(grant => (grant.roleCode === 'OWNER' || grant.roleCode === 'ADMIN') && !grant.branchId)
}

export function isMainBranchUser(user: AuthenticatedUser, mainBranchId?: string): boolean {
  if (isOrganizationAdmin(user)) return true
  if (user.grants.some(grant => !grant.branchId)) return true
  if (mainBranchId && user.grants.some(grant => grant.branchId === mainBranchId)) return true
  return false
}

export function canUserSwitchBranches(user: AuthenticatedUser): boolean {
  return (
    isOrganizationAdmin(user) ||
    hasPermission(user, 'branches:view') ||
    hasPermission(user, 'branches:switch') ||
    hasPermission(user, 'BRANCHES_VIEW') ||
    hasPermission(user, 'BRANCHES_SWITCH')
  )
}

export function getUserAuthorizedBranchIds(user: AuthenticatedUser): string[] {
  return Array.from(new Set(
    user.grants
      .map(grant => grant.branchId)
      .filter((id): id is string => Boolean(id))
  ))
}

export function isUserAuthorizedForBranch(user: AuthenticatedUser, branchId: string): boolean {
  if (isOrganizationAdmin(user)) return true
  if (isMainBranchUser(user) && canUserSwitchBranches(user)) return true
  return user.grants.some(grant => grant.branchId === branchId)
}

export function extractRequestedBranchId(req: { query?: Record<string, unknown>; headers?: Record<string, unknown> }): string | undefined {
  const queryBranch = typeof req.query?.branchId === 'string' ? req.query.branchId.trim() : undefined
  const headerBranch = typeof req.headers?.['x-branch-id'] === 'string' ? (req.headers['x-branch-id'] as string).trim() : undefined
  const raw = queryBranch || headerBranch || undefined
  if (!raw) return undefined
  const lower = raw.toLowerCase()
  if (lower === '__all__' || lower === '__company__' || lower === 'all' || lower === 'null' || lower === 'undefined') {
    return undefined
  }
  return raw
}

export interface EnforcedBranchScope {
  companyId: string
  branchId: string | undefined
  isMainBranch: boolean
  isMultiBranchAllowed: boolean
  authorizedBranchIds: string[]
}

/**
 * Centralized Branch-Based Access Control Enforcer
 * Enforces:
 * 1. Role Permissions (effective permissions = Role Permissions + Branch Access Restrictions)
 *    - Main Branch users CANNOT bypass role permissions!
 * 2. Sub-Branch users may access ONLY their assigned branch.
 *    - Cross-branch requests, parameter manipulation, or __all__ queries throw ForbiddenError (403).
 *    - Omitted branchId is strictly forced to their assigned branch.
 * 3. Main Branch users may access all branches IF their role allows branch switching.
 */
export function enforceBranchAuthorization(
  user: AuthenticatedUser,
  requestedBranchId?: string | null,
  requiredPermission?: string | string[],
  mainBranchId?: string,
): EnforcedBranchScope {
  if (!user || !user.grants || user.grants.length === 0) {
    throw new ForbiddenError('Authentication required to access branch resources.')
  }

  // 1. Check functional role permission
  if (requiredPermission) {
    const codes = Array.isArray(requiredPermission) ? requiredPermission : [requiredPermission]
    const authorized = codes.some(c => hasPermission(user, c))
    if (!authorized) {
      const isOwner = user.grants.some(g => g.roleCode === 'OWNER')
      if (!isOwner) {
        throw new ForbiddenError('You do not have the required role permission to access this resource.')
      }
    }
  }

  const userCompanyIds = Array.from(new Set(user.grants.map(g => g.companyId).filter((id): id is string => Boolean(id))))
  const companyId = userCompanyIds[0]
  if (!companyId) {
    throw new ForbiddenError('No authorized company found for this user.')
  }

  const userBranchIds = getUserAuthorizedBranchIds(user)
  const isMain = isMainBranchUser(user, mainBranchId)
  const canSwitch = canUserSwitchBranches(user)

  const cleanRequested = requestedBranchId?.trim()
  const lower = cleanRequested?.toLowerCase()
  const isAllRequest = lower === '__all__' || lower === 'all' || lower === '__company__'

  // Sub-branch user or Main-branch user without branch-switching role permission:
  if (!isMain || !canSwitch) {
    if (isAllRequest) {
      throw new ForbiddenError('Sub-branch users cannot access cross-branch or company-wide data.')
    }

    if (cleanRequested && cleanRequested !== 'null' && cleanRequested !== 'undefined') {
      if (!userBranchIds.includes(cleanRequested)) {
        throw new ForbiddenError('Access to branch data outside your assigned branch is forbidden.')
      }
      return {
        companyId,
        branchId: cleanRequested,
        isMainBranch: false,
        isMultiBranchAllowed: false,
        authorizedBranchIds: userBranchIds,
      }
    }

    // Force strictly to assigned branch when not specified
    const defaultBranch = userBranchIds[0]
    if (!defaultBranch) {
      throw new ForbiddenError('User has no assigned branch.')
    }
    return {
      companyId,
      branchId: defaultBranch,
      isMainBranch: false,
      isMultiBranchAllowed: false,
      authorizedBranchIds: userBranchIds,
    }
  }

  // Main Branch user with branch-switching role permission:
  if (cleanRequested && !isAllRequest && cleanRequested !== 'null' && cleanRequested !== 'undefined') {
    return {
      companyId,
      branchId: cleanRequested,
      isMainBranch: true,
      isMultiBranchAllowed: true,
      authorizedBranchIds: userBranchIds,
    }
  }

  return {
    companyId,
    branchId: undefined, // multi-branch scope allowed
    isMainBranch: true,
    isMultiBranchAllowed: true,
    authorizedBranchIds: userBranchIds,
  }
}

export function resolveTenantScope(user: AuthenticatedUser, requestedBranch?: string): { companyId: string; branchId: string } {
  const scope = enforceBranchAuthorization(user, requestedBranch)
  return { companyId: scope.companyId, branchId: scope.branchId || (user.grants[0]?.branchId || '') }
}

export function buildTenantScopeTerms(
  grants: AuthorizationGrant[],
  permissionCode: string,
  filters: TenantScopeFilters = {},
): TenantScopeTerm[] | null {
  const targetLower = permissionCode.toLowerCase().replace(/_/g, ':')
  const targetUpper = permissionCode.toUpperCase().replace(/:/g, '_')
  const matchesPerm = (perms: string[]) =>
    perms.includes(permissionCode) || perms.includes(targetLower) || perms.includes(targetUpper)

  const rawBranch = filters.branchId?.trim()
  const lowerBranch = rawBranch?.toLowerCase()
  const sanitizedBranchId =
    rawBranch &&
    lowerBranch !== '__all__' &&
    lowerBranch !== '__company__' &&
    lowerBranch !== 'all' &&
    lowerBranch !== 'null' &&
    lowerBranch !== 'undefined'
      ? rawBranch
      : undefined

  const globalOwner = grants.some(grant => (grant.roleCode === 'OWNER' || grant.roleCode === 'ADMIN')
    && !grant.branchId
    && matchesPerm(grant.permissions))
  if (globalOwner) {
    return [{
      ...(filters.companyId ? { companyId: filters.companyId } : {}),
      ...(sanitizedBranchId ? { branchId: sanitizedBranchId } : {}),
    }]
  }

  const terms = new Map<string, TenantScopeTerm>()

  for (const grant of grants) {
    if (!matchesPerm(grant.permissions)
        || (filters.companyId && filters.companyId !== grant.companyId)
        || (sanitizedBranchId && grant.branchId && sanitizedBranchId !== grant.branchId)) {
      continue
    }

    const term: TenantScopeTerm = {
      companyId: grant.companyId,
      ...(grant.branchId ? { branchId: grant.branchId } : {}),
      ...(sanitizedBranchId ? { branchId: sanitizedBranchId } : {}),
    }
    terms.set(`${term.companyId}:${term.branchId ?? '*'}`, term)
  }

  return terms.size > 0 ? [...terms.values()] : null
}

export function requirePermission(permissionCode: string | string[]): RequestHandler {
  return (_req, res, next) => {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) {
      res.status(403).json({ code: 'FORBIDDEN', message: 'You do not have permission to access this resource.', status: 403 })
      return
    }

    const codes = Array.isArray(permissionCode) ? permissionCode : [permissionCode]
    const authorized = codes.some(c => hasPermission(user, c))
    if (!authorized) {
      const isOwner = user.grants.some(g => g.roleCode === 'OWNER')
      if (!isOwner) {
        res.status(403).json({ code: 'FORBIDDEN', message: 'You do not have permission to access this resource.', status: 403 })
        return
      }
    }

    next()
  }
}
