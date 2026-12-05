import { Prisma, PrismaClient } from '@prisma/client'
import { StandardPermissions } from '../common/constants/permissions'
import { approvalsRepository } from '../approvals/approvals.repository'
import { ApprovalRequestTypes } from '../approvals/approvals.types'
import { notificationsRepository } from '../notifications/notifications.repository'

type DbClient = PrismaClient | Prisma.TransactionClient

export interface EligibleMeltingApprover {
  id: string
  name: string
  email: string
  role: string
  branchAuthorized: boolean
  isBranchScopedMatch: boolean
  isCompanyAdmin: boolean
  rank: number
}

const MELTING_APPROVE_PERMS = new Set([
  StandardPermissions.METALS_APPROVE.toLowerCase(),
  StandardPermissions.APPROVALS_APPROVE.toLowerCase(),
  StandardPermissions.METAL_RATES_APPROVE.toLowerCase(),
  'approve',
])

const BRANCH_WIDE_PERMS = new Set([
  StandardPermissions.BRANCHES_VIEW.toLowerCase(),
  'branches:switch',
  'admin:access',
])

const ADMIN_ROLE_CODES = new Set(['OWNER', 'ADMIN', 'SUPER_ADMIN'])
const MANAGER_ROLE_CODES = new Set(['MANAGER'])

/**
 * Evaluates all active users in a company and returns those authorized to approve
 * melting batches for the requested branch scope, ordered deterministically by routing priority.
 */
export async function resolveEligibleMeltingApprovers(
  db: DbClient,
  companyId: string,
  branchId?: string | null
): Promise<EligibleMeltingApprover[]> {
  const users = await db.user.findMany({
    where: {
      OR: [
        { companyMemberships: { some: { companyId } } },
        { branchMemberships: { some: { companyId } } },
      ],
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      permissions: true,
      companyMemberships: {
        where: { companyId },
        select: {
          role: {
            select: {
              code: true,
              permissions: { select: { permissionCode: true } },
            },
          },
        },
      },
      branchMemberships: {
        where: { companyId },
        select: {
          branchId: true,
          role: {
            select: {
              code: true,
              permissions: { select: { permissionCode: true } },
            },
          },
        },
      },
    },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  })

  const results: EligibleMeltingApprover[] = []

  for (const u of users) {
    const companyRoles = u.companyMemberships.map((m) => (m.role.code || '').toUpperCase())
    const matchingBranchMemberships = branchId
      ? u.branchMemberships.filter((bm) => bm.branchId === branchId)
      : u.branchMemberships
    const matchingBranchRoles = matchingBranchMemberships.map((m) => (m.role.code || '').toUpperCase())

    const isCompanyAdmin = companyRoles.some((rc) => ADMIN_ROLE_CODES.has(rc))
    const hasBranchAdmin = matchingBranchRoles.some((rc) => ADMIN_ROLE_CODES.has(rc))

    const companyPerms = new Set(
      u.companyMemberships.flatMap((m) => m.role.permissions.map((p) => p.permissionCode.toLowerCase()))
    )
    const matchingBranchPerms = new Set(
      matchingBranchMemberships.flatMap((m) => m.role.permissions.map((p) => p.permissionCode.toLowerCase()))
    )
    const directUserPerms = new Set((u.permissions || []).map((p) => p.toLowerCase()))

    const hasBranchAccess = !branchId
      ? true
      : isCompanyAdmin ||
        matchingBranchMemberships.length > 0 ||
        (u.branchMemberships.length === 0 &&
          (Array.from(companyPerms).some((p) => BRANCH_WIDE_PERMS.has(p)) ||
            Array.from(directUserPerms).some((p) => BRANCH_WIDE_PERMS.has(p))))

    if (!hasBranchAccess) continue

    const effectivePerms = new Set([
      ...directUserPerms,
      ...companyPerms,
      ...matchingBranchPerms,
    ])

    const hasExplicitApprovePerm = Array.from(effectivePerms).some((p) => MELTING_APPROVE_PERMS.has(p))
    const hasManagerRoleAtMatchingScope =
      matchingBranchRoles.some((rc) => MANAGER_ROLE_CODES.has(rc)) ||
      (u.branchMemberships.length === 0 && companyRoles.some((rc) => MANAGER_ROLE_CODES.has(rc)))

    const canApprove = isCompanyAdmin || hasBranchAdmin || hasExplicitApprovePerm || hasManagerRoleAtMatchingScope
    if (!canApprove) continue

    const isBranchScopedMatch = Boolean(branchId && matchingBranchMemberships.length > 0)

    let rank = 4
    if (isBranchScopedMatch && !isCompanyAdmin) {
      rank = 1
    } else if (isBranchScopedMatch && (hasBranchAdmin || isCompanyAdmin)) {
      rank = 2
    } else if (!isCompanyAdmin) {
      rank = 3
    } else {
      rank = 4
    }

    results.push({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      branchAuthorized: true,
      isBranchScopedMatch,
      isCompanyAdmin,
      rank,
    })
  }

  return results.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name))
}

/**
 * Resolves the assigned approver for a submitted melting batch, honoring branch scope,
 * explicit supervisor selection (validated for authority), and company Maker-Checker policy.
 */
export async function resolveAssignedMeltingApprover(
  db: DbClient,
  params: {
    companyId: string
    branchId?: string | null | undefined
    requesterId?: string | null | undefined
    preferredSupervisorId?: string | null | undefined
  }
): Promise<{
  approver: EligibleMeltingApprover | null
  allowSelfApproval: boolean
}> {
  const company = await db.company.findUnique({
    where: { id: params.companyId },
    select: { allowSelfApproval: true },
  })
  const allowSelfApproval = Boolean(company?.allowSelfApproval)

  const candidates = await resolveEligibleMeltingApprovers(db, params.companyId, params.branchId)
  if (candidates.length === 0) {
    throw new Error(
      'NO_AUTHORIZED_APPROVER: No authorized melting approver is configured for this company and branch.'
    )
  }

  const preferredId = params.preferredSupervisorId?.trim()
  if (preferredId) {
    const matched = candidates.find((c) => c.id === preferredId)
    if (!matched) {
      throw new Error(
        'FORBIDDEN: Selected supervisor/approver does not hold melting approval permissions for this company or branch.'
      )
    }
    if (params.requesterId && matched.id === params.requesterId && !allowSelfApproval) {
      throw new Error(
        'FORBIDDEN: Self-approval is forbidden by company policy. Select another authorized approver.'
      )
    }
    return { approver: matched, allowSelfApproval }
  }

  const peerCandidates = params.requesterId
    ? candidates.filter((c) => c.id !== params.requesterId)
    : candidates

  if (peerCandidates.length > 0) {
    return { approver: peerCandidates[0]!, allowSelfApproval }
  }

  if (allowSelfApproval && candidates.length > 0) {
    return { approver: candidates[0]!, allowSelfApproval }
  }

  return { approver: null, allowSelfApproval }
}

export async function getCompanyAllowSelfApproval(db: DbClient, companyId: string): Promise<boolean> {
  const company = await db.company.findUnique({
    where: { id: companyId },
    select: { allowSelfApproval: true },
  })
  return Boolean(company?.allowSelfApproval)
}

/**
 * Creates or updates the centralized ApprovalRequest linked to a MetalMelting batch,
 * records an ApprovalAuditLog entry, and notifies the assigned approver in-app.
 */
export async function syncMeltingApprovalRequestOnSubmit(
  tx: Prisma.TransactionClient,
  params: {
    melting: {
      id: string
      meltingNumber: string
      companyId: string
      branchId: string | null
      metalType: string
      processType: string
      inputNetWeight: Prisma.Decimal | number
      inputGrossWeight: Prisma.Decimal | number
      inputPurity: string
      targetOutputPurity: string | null
      outputPurity: string
      expectedOutputWeight: Prisma.Decimal | number | null
      outputNetWeight: Prisma.Decimal | number
      destinationVaultName: string | null
      operatorName: string | null
      submittedAt: Date | null
      supervisorId: string | null
      supervisorName: string | null
      approvalRequestId: string | null
      requiresVarianceApproval: boolean
      warehouse?: { name?: string | null } | null
      destinationLocation?: { bin?: string | null } | null
      operatorEmployee?: { name?: string | null } | null
    }
    requesterId: string
    requesterName: string
    assignedApprover: EligibleMeltingApprover | null
  }
) {
  const { melting, requesterId, requesterName, assignedApprover } = params
  const destinationLabel = [
    melting.warehouse?.name || melting.destinationVaultName || 'Main Vault',
    melting.destinationLocation?.bin || null,
  ]
    .filter(Boolean)
    .join(' · ')

  const operatorLabel = melting.operatorEmployee?.name || melting.operatorName || requesterName
  const expectedOut = Number(melting.expectedOutputWeight ?? melting.outputNetWeight ?? 0)
  const inputNet = Number(melting.inputNetWeight ?? 0)
  const inputGross = Number(melting.inputGrossWeight ?? 0)
  const targetPurity = melting.targetOutputPurity || melting.outputPurity

  const payload: Prisma.InputJsonObject = {
    meltingId: melting.id,
    meltingNumber: melting.meltingNumber,
    metalType: melting.metalType,
    processType: melting.processType,
    inputNetWeight: inputNet,
    inputGrossWeight: inputGross,
    inputPurity: melting.inputPurity,
    outputPurity: melting.outputPurity,
    targetOutputPurity: targetPurity,
    expectedOutputWeight: expectedOut,
    destination: destinationLabel,
    destinationWarehouseName: melting.warehouse?.name || melting.destinationVaultName || 'Main Vault',
    destinationBinCode: melting.destinationLocation?.bin || null,
    operatorName: operatorLabel,
    submittedAt: (melting.submittedAt || new Date()).toISOString(),
    submittedByName: requesterName,
    assignedApproverId: assignedApprover?.id ?? melting.supervisorId ?? null,
    assignedApproverName: assignedApprover?.name ?? melting.supervisorName ?? null,
    requiresVarianceApproval: Boolean(melting.requiresVarianceApproval),
  }

  const title = `Melting Batch ${melting.meltingNumber} (${melting.metalType} · ${inputNet.toFixed(2)}g ${melting.inputPurity})`
  const reason = `Approve ${melting.metalType} ${melting.processType.replace(/_/g, ' ').toLowerCase()} batch ${melting.meltingNumber} (${inputNet.toFixed(3)}g ${melting.inputPurity} -> ${targetPurity}, destination ${destinationLabel}).`

  let approvalRequestId = melting.approvalRequestId
  let requestNumber = ''

  if (approvalRequestId) {
    const updatedReq = await tx.approvalRequest.update({
      where: { id: approvalRequestId },
      data: {
        title,
        reason,
        status: 'PENDING',
        isSensitive: Boolean(melting.requiresVarianceApproval),
        otpRequired: false,
        payload,
        executionStatus: 'PENDING',
        executionResult: Prisma.DbNull,
        executionError: null,
        requesterId,
        approverId: assignedApprover?.id ?? null,
        decisionReason: null,
        decisionAt: null,
        branchId: melting.branchId ?? null,
      },
    })
    requestNumber = updatedReq.requestNumber
    await tx.approvalAuditLog.create({
      data: {
        approvalRequestId: updatedReq.id,
        action: 'RESUBMITTED',
        performedById: requesterId,
        performedByName: requesterName,
        decisionReason: assignedApprover
          ? `Resubmitted melting batch ${melting.meltingNumber}; assigned to ${assignedApprover.name}.`
          : `Resubmitted melting batch ${melting.meltingNumber}.`,
        metadata: { meltingId: melting.id, assignedApproverId: assignedApprover?.id ?? null },
      },
    })
  } else {
    requestNumber = await approvalsRepository.generateNextRequestNumber(melting.companyId, tx)
    const createdReq = await tx.approvalRequest.create({
      data: {
        requestNumber,
        requestType: ApprovalRequestTypes.MELTING_BATCH_APPROVAL,
        title,
        reason,
        amount: null,
        status: 'PENDING',
        isSensitive: Boolean(melting.requiresVarianceApproval),
        otpRequired: false,
        payload,
        executionStatus: 'PENDING',
        companyId: melting.companyId,
        branchId: melting.branchId ?? null,
        requesterId,
        approverId: assignedApprover?.id ?? null,
      },
    })
    approvalRequestId = createdReq.id

    await tx.approvalAuditLog.create({
      data: {
        approvalRequestId: createdReq.id,
        action: 'CREATED',
        performedById: requesterId,
        performedByName: requesterName,
        decisionReason: assignedApprover
          ? `Melting batch ${melting.meltingNumber} submitted and assigned to ${assignedApprover.name}.`
          : `Melting batch ${melting.meltingNumber} submitted for approval.`,
        metadata: {
          meltingId: melting.id,
          meltingNumber: melting.meltingNumber,
          assignedApproverId: assignedApprover?.id ?? null,
          assignedApproverName: assignedApprover?.name ?? null,
        },
      },
    })

    await tx.metalMelting.update({
      where: { id: melting.id },
      data: { approvalRequestId: createdReq.id },
    })
  }

  if (assignedApprover) {
    await notificationsRepository.create(
      {
        companyId: melting.companyId,
        branchId: melting.branchId ?? null,
        userId: assignedApprover.id,
        type: 'APPROVAL',
        priority: melting.requiresVarianceApproval ? 'CRITICAL' : 'HIGH',
        title: `Melting Approval Required: ${melting.meltingNumber}`,
        message: `${operatorLabel} submitted ${melting.meltingNumber} (${inputNet.toFixed(3)}g ${melting.metalType} ${melting.inputPurity} -> ${targetPurity}, Dest: ${destinationLabel}) for your approval.`,
        actionLabel: 'Review & Approve',
        actionUrl: `/approvals`,
        link: `/metals/melting/${melting.id}`,
        metadata: {
          meltingId: melting.id,
          meltingNumber: melting.meltingNumber,
          approvalRequestId,
          requestNumber,
          assignedApproverId: assignedApprover.id,
          assignedApproverName: assignedApprover.name,
        },
      },
      tx
    )
  }

  return { approvalRequestId, requestNumber }
}
