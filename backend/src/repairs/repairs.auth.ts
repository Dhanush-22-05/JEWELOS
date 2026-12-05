import type { Request, Response } from 'express'
import { prisma } from '../lib/prisma'
import type { RepairOrderRecord, RepairStatus } from './repairs.types'
import type { AuthenticatedUser } from '../middleware/authorization'

export interface RepairCallerContext {
  userId: string
  companyId?: string
  branchId?: string
  isManager: boolean
  isKarigar: boolean
  karigarId?: string
  role: string
  isOrgAdmin: boolean
}

export async function getCallerContext(req: Request, res: Response): Promise<RepairCallerContext> {
  const headers = req?.headers || {}
  const query = req?.query || {}
  const authUser = (res?.locals?.authenticatedUser || (req as any)?.user) as AuthenticatedUser | undefined
  const headerRole = headers['x-user-role'] ? String(headers['x-user-role']).trim().toUpperCase() : undefined
  const headerKarigarId = headers['x-karigar-id'] ? String(headers['x-karigar-id']).trim() : undefined
  const headerCompanyId = headers['x-company-id'] ? String(headers['x-company-id']).trim() : undefined
  const headerBranchId = headers['x-branch-id'] ? String(headers['x-branch-id']).trim() : undefined

  const grantRole = authUser?.grants?.[0]?.roleCode?.toUpperCase()
  const resolvedRole = headerRole || grantRole || (req as any)?.user?.role?.toUpperCase() || 'MANAGER'

  const isOrgAdmin = Boolean(
    authUser?.grants?.some(g => (g.roleCode === 'OWNER' || g.roleCode === 'ADMIN') && !g.branchId)
  )

  const isManagerRole = ['OWNER', 'ADMIN', 'MANAGER', 'BRANCH_MANAGER', 'STORE_MANAGER', 'SALESPERSON', 'CASHIER', 'KARIGAR_MANAGER'].includes(resolvedRole)
  const isKarigarRole = resolvedRole === 'KARIGAR' || resolvedRole === 'ARTISAN'

  const companyId = headerCompanyId || authUser?.grants?.[0]?.companyId || (req as any)?.user?.companyId
  const branchId = headerBranchId || authUser?.grants?.[0]?.branchId || (req as any)?.user?.branchId

  let karigarId = headerKarigarId || (req as any)?.user?.karigarId || (query?.karigarId as string) || undefined

  if (isKarigarRole && !karigarId && authUser?.id) {
    try {
      const match = await prisma.karigar.findFirst({
        where: {
          OR: [
            { id: authUser.id },
            { phone: authUser.id },
          ],
        },
        select: { id: true },
      })
      if (match) karigarId = match.id
    } catch {}
  }

  return {
    userId: authUser?.id || 'anonymous',
    companyId,
    branchId,
    isManager: isManagerRole && !isKarigarRole,
    isKarigar: isKarigarRole,
    karigarId,
    role: resolvedRole,
    isOrgAdmin,
  }
}

export interface TransitionResult {
  allowed: boolean
  code: string
  message: string
  httpStatus: number
}

export function verifyTenantScope(
  caller: RepairCallerContext,
  repair: RepairOrderRecord
): { allowed: boolean; message?: string } {
  if (caller.companyId && repair.companyId && caller.companyId !== repair.companyId) {
    return { allowed: false, message: 'Access denied: Company tenant mismatch' }
  }
  if (!caller.isOrgAdmin && caller.branchId && repair.branchId && caller.branchId !== repair.branchId) {
    return { allowed: false, message: 'Access denied: Branch mismatch' }
  }
  return { allowed: true }
}

export function verifyStageTransition(
  caller: RepairCallerContext,
  currentStatus: RepairStatus,
  targetStatus: RepairStatus,
  repair: RepairOrderRecord,
  meta?: { quoteStatus?: string; qcPassed?: boolean; deliveredWeight?: number }
): TransitionResult {
  // If no change, allowed
  if (currentStatus === targetStatus) {
    return { allowed: true, code: 'OK', message: 'No status change', httpStatus: 200 }
  }

  // 1. RECEIVED -> INSPECTION (Manager only)
  if (currentStatus === 'RECEIVED' && targetStatus === 'INSPECTION') {
    if (!caller.isManager) {
      return {
        allowed: false,
        code: 'FORBIDDEN_TRANSITION',
        message: 'Artisans cannot perform intake inspection transitions. Store manager role required.',
        httpStatus: 403,
      }
    }
    return { allowed: true, code: 'OK', message: 'Stage transition allowed', httpStatus: 200 }
  }

  // 2. INSPECTION -> ESTIMATE (Manager only)
  if (currentStatus === 'INSPECTION' && targetStatus === 'ESTIMATE') {
    if (!caller.isManager) {
      return {
        allowed: false,
        code: 'FORBIDDEN_TRANSITION',
        message: 'Artisans cannot generate repair quotations/estimates. Store manager role required.',
        httpStatus: 403,
      }
    }
    return { allowed: true, code: 'OK', message: 'Stage transition allowed', httpStatus: 200 }
  }

  // 3. ESTIMATE -> APPROVED (Manager only, requires customer quote agreement)
  if (['RECEIVED', 'INSPECTION', 'ESTIMATE'].includes(currentStatus) && targetStatus === 'APPROVED') {
    if (!caller.isManager) {
      return {
        allowed: false,
        code: 'FORBIDDEN_TRANSITION',
        message: 'Artisans cannot record customer quotation approval. Store manager role required.',
        httpStatus: 403,
      }
    }
    const quoteStatus = meta?.quoteStatus || repair.quoteStatus
    if (quoteStatus === 'REJECTED') {
      return {
        allowed: false,
        code: 'REJECTED_QUOTATION',
        message: 'Cannot approve repair with a rejected quotation. Please create a revised estimate.',
        httpStatus: 400,
      }
    }
    return { allowed: true, code: 'OK', message: 'Stage transition allowed', httpStatus: 200 }
  }

  // 4. APPROVED (or ASSIGNED) -> IN_REPAIR (Manager or assigned Karigar)
  if ((currentStatus === 'APPROVED' || currentStatus === 'ASSIGNED') && targetStatus === 'IN_REPAIR') {
    if (!repair.assignedKarigarId) {
      return {
        allowed: false,
        code: 'ARTISAN_NOT_ASSIGNED',
        message: 'An active artisan must be assigned before starting repair work.',
        httpStatus: 400,
      }
    }
    if (caller.isKarigar) {
      if (!caller.karigarId || caller.karigarId !== repair.assignedKarigarId) {
        return {
          allowed: false,
          code: 'FORBIDDEN_ARTISAN',
          message: 'Access denied: You can only start repairs assigned to your artisan workbench.',
          httpStatus: 403,
        }
      }
    }
    return { allowed: true, code: 'OK', message: 'Stage transition allowed', httpStatus: 200 }
  }

  // 5. IN_REPAIR -> QC (Manager or assigned Karigar)
  if (currentStatus === 'IN_REPAIR' && targetStatus === 'QC') {
    if (caller.isKarigar) {
      if (!caller.karigarId || caller.karigarId !== repair.assignedKarigarId) {
        return {
          allowed: false,
          code: 'FORBIDDEN_ARTISAN',
          message: 'Access denied: You can only submit QC for repairs assigned to your artisan workbench.',
          httpStatus: 403,
        }
      }
    }
    return { allowed: true, code: 'OK', message: 'Stage transition allowed', httpStatus: 200 }
  }

  // 6. QC -> READY (Manager or assigned Karigar after QC pass)
  if (currentStatus === 'QC' && targetStatus === 'READY') {
    const isQcPassed = meta?.qcPassed !== undefined ? meta.qcPassed : repair.qcPassed
    if (!isQcPassed) {
      return {
        allowed: false,
        code: 'QC_PASS_REQUIRED',
        message: 'Quality check must pass before marking repair as READY.',
        httpStatus: 400,
      }
    }
    if (caller.isKarigar) {
      if (!caller.karigarId || caller.karigarId !== repair.assignedKarigarId) {
        return {
          allowed: false,
          code: 'FORBIDDEN_ARTISAN',
          message: 'Access denied: You can only update repairs assigned to your artisan workbench.',
          httpStatus: 403,
        }
      }
    }
    return { allowed: true, code: 'OK', message: 'Stage transition allowed', httpStatus: 200 }
  }

  // 7. QC -> IN_REPAIR (Manager or assigned Karigar after QC failure / rework)
  if (currentStatus === 'QC' && targetStatus === 'IN_REPAIR') {
    if (caller.isKarigar) {
      if (!caller.karigarId || caller.karigarId !== repair.assignedKarigarId) {
        return {
          allowed: false,
          code: 'FORBIDDEN_ARTISAN',
          message: 'Access denied: You can only update repairs assigned to your artisan workbench.',
          httpStatus: 403,
        }
      }
    }
    return { allowed: true, code: 'OK', message: 'Returned to artisan for rework', httpStatus: 200 }
  }

  // 8. READY -> DELIVERED (Manager only)
  if (currentStatus === 'READY' && targetStatus === 'DELIVERED') {
    if (!caller.isManager) {
      return {
        allowed: false,
        code: 'FORBIDDEN_TRANSITION',
        message: 'Artisans cannot deliver repairs to customers. Store manager or delivery staff required.',
        httpStatus: 403,
      }
    }
    return { allowed: true, code: 'OK', message: 'Stage transition allowed', httpStatus: 200 }
  }

  // Sequence violation
  return {
    allowed: false,
    code: 'INVALID_STAGE_TRANSITION',
    message: `Invalid stage transition from ${currentStatus} to ${targetStatus}. The repair workflow stages must be followed in sequence.`,
    httpStatus: 400,
  }
}
