import { prisma } from '../lib/prisma'
import { Prisma, PrismaClient } from '@prisma/client'
import type { ListApprovalsQuery } from './approvals.types'

const defaultInclude = {
  requester: {
    select: { id: true, name: true, email: true, role: true },
  },
  approver: {
    select: { id: true, name: true, email: true, role: true },
  },
  branch: {
    select: { id: true, name: true },
  },
  auditLogs: {
    orderBy: { createdAt: 'desc' as const },
    include: {
      performedBy: {
        select: { id: true, name: true, email: true },
      },
    },
  },
}

export class ApprovalsRepository {
  async generateNextRequestNumber(companyId: string, db: PrismaClient | Prisma.TransactionClient = prisma): Promise<string> {
    const count = await db.approvalRequest.count({
      where: { companyId },
    })
    let seqNum = count + 1
    while (seqNum < count + 500) {
      const candidate = `APP-${String(seqNum).padStart(5, '0')}`
      const exists = await db.approvalRequest.findUnique({
        where: { requestNumber: candidate },
        select: { id: true },
      })
      if (!exists) return candidate
      seqNum++
    }
    return `APP-${Date.now().toString().slice(-6)}`
  }

  async create(data: {
    requestNumber: string
    requestType: string
    title: string
    reason: string
    amount?: number | null | undefined
    status?: string | undefined
    isSensitive: boolean
    otpRequired: boolean
    otpCodeHash?: string | null | undefined
    otpExpiresAt?: Date | null | undefined
    payload: any
    companyId: string
    branchId?: string | null | undefined
    requesterId: string
    approverId?: string | null | undefined
  }) {
    return prisma.approvalRequest.create({
      data: {
        requestNumber: data.requestNumber,
        requestType: data.requestType,
        title: data.title,
        reason: data.reason,
        amount: data.amount !== undefined && data.amount !== null ? new Prisma.Decimal(data.amount) : null,
        status: data.status || 'PENDING',
        isSensitive: data.isSensitive,
        otpRequired: data.otpRequired,
        otpCodeHash: data.otpCodeHash ?? null,
        otpExpiresAt: data.otpExpiresAt ?? null,
        payload: data.payload || {},
        executionStatus: 'PENDING',
        companyId: data.companyId,
        branchId: data.branchId ?? null,
        requesterId: data.requesterId,
        approverId: data.approverId ?? null,
      },
      include: defaultInclude,
    })
  }

  async findById(
    id: string,
    scope?: { companyId?: string | undefined; branchIds?: string[] | undefined; allowedRequestTypes?: string[] | undefined }
  ) {
    const where: Prisma.ApprovalRequestWhereInput = { id }
    if (scope?.companyId) where.companyId = scope.companyId
    if (scope?.allowedRequestTypes && scope.allowedRequestTypes.length > 0) {
      where.requestType = { in: scope.allowedRequestTypes }
    }
    if (scope?.branchIds && scope.branchIds.length > 0) {
      where.OR = [
        { branchId: { in: scope.branchIds } },
        { branchId: null },
      ]
    }

    return prisma.approvalRequest.findFirst({
      where,
      include: defaultInclude,
    })
  }

  async findMany(
    query: ListApprovalsQuery,
    scope: { companyId: string; branchIds?: string[] | undefined; allowedRequestTypes?: string[] | undefined }
  ) {
    const page = query.page || 1
    const limit = query.limit || 20
    const skip = (page - 1) * limit

    const where: Prisma.ApprovalRequestWhereInput = {
      companyId: scope.companyId,
    }

    if (query.status) {
      where.status = query.status
    }

    if (query.requestType) {
      where.requestType =
        scope.allowedRequestTypes && scope.allowedRequestTypes.length > 0 && !scope.allowedRequestTypes.includes(query.requestType)
          ? '__NONE__'
          : query.requestType
    } else if (scope.allowedRequestTypes && scope.allowedRequestTypes.length > 0) {
      where.requestType = { in: scope.allowedRequestTypes }
    }

    if (query.sensitive !== undefined) {
      where.isSensitive = query.sensitive
    }

    if (query.branchId) {
      where.branchId = query.branchId
    } else if (scope.branchIds && scope.branchIds.length > 0) {
      where.OR = [
        { branchId: { in: scope.branchIds } },
        { branchId: null },
      ]
    }

    if (query.search?.trim()) {
      const q = query.search.trim()
      where.AND = [
        {
          OR: [
            { requestNumber: { contains: q, mode: 'insensitive' } },
            { title: { contains: q, mode: 'insensitive' } },
            { reason: { contains: q, mode: 'insensitive' } },
            { requester: { name: { contains: q, mode: 'insensitive' } } },
            { requester: { email: { contains: q, mode: 'insensitive' } } },
            { approver: { name: { contains: q, mode: 'insensitive' } } },
            { approver: { email: { contains: q, mode: 'insensitive' } } },
          ],
        },
      ]
    }

    const [items, total] = await Promise.all([
      prisma.approvalRequest.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: defaultInclude,
      }),
      prisma.approvalRequest.count({ where }),
    ])

    return { items, total, page, limit, totalPages: Math.ceil(total / limit) }
  }

  async getCounts(scope: { companyId: string; branchIds?: string[] | undefined; allowedRequestTypes?: string[] | undefined }) {
    const baseWhere: Prisma.ApprovalRequestWhereInput = {
      companyId: scope.companyId,
    }

    if (scope.allowedRequestTypes && scope.allowedRequestTypes.length > 0) {
      baseWhere.requestType = { in: scope.allowedRequestTypes }
    }

    if (scope.branchIds && scope.branchIds.length > 0) {
      baseWhere.OR = [
        { branchId: { in: scope.branchIds } },
        { branchId: null },
      ]
    }

    const [pending, approved, rejected, total] = await Promise.all([
      prisma.approvalRequest.count({ where: { ...baseWhere, status: 'PENDING' } }),
      prisma.approvalRequest.count({ where: { ...baseWhere, status: 'APPROVED' } }),
      prisma.approvalRequest.count({ where: { ...baseWhere, status: 'REJECTED' } }),
      prisma.approvalRequest.count({ where: baseWhere }),
    ])

    return { pending, approved, rejected, total }
  }

  async isSelfApprovalAllowed(companyId: string): Promise<boolean> {
    try {
      const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: { allowSelfApproval: true },
      })
      return Boolean(company?.allowSelfApproval)
    } catch {
      return false
    }
  }

  async updateOtp(id: string, otpCodeHash: string, otpExpiresAt: Date) {
    return prisma.approvalRequest.update({
      where: { id },
      data: {
        otpCodeHash,
        otpExpiresAt,
      },
    })
  }

  async atomicApprove(
    id: string,
    approverId: string,
    decisionReason?: string | null | undefined,
    executionStatus: string = 'PENDING',
    executionResult?: any,
    executionError?: string | null | undefined,
  ) {
    return prisma.$transaction(async (tx) => {
      const current = await tx.approvalRequest.findUnique({
        where: { id },
        select: { status: true, requesterId: true },
      })
      if (!current) throw new Error('REQUEST_NOT_FOUND')
      if (current.status !== 'PENDING') throw new Error('ALREADY_RESOLVED')

      return tx.approvalRequest.update({
        where: { id },
        data: {
          status: 'APPROVED',
          approverId,
          decisionReason: decisionReason || null,
          decisionAt: new Date(),
          executionStatus,
          executionResult: executionResult !== undefined ? executionResult : undefined,
          executionError: executionError || null,
        },
        include: defaultInclude,
      })
    })
  }

  async atomicReject(id: string, approverId: string, decisionReason: string) {
    return prisma.$transaction(async (tx) => {
      const current = await tx.approvalRequest.findUnique({
        where: { id },
        select: { status: true },
      })
      if (!current) throw new Error('REQUEST_NOT_FOUND')
      if (current.status !== 'PENDING') throw new Error('ALREADY_RESOLVED')

      return tx.approvalRequest.update({
        where: { id },
        data: {
          status: 'REJECTED',
          approverId,
          decisionReason,
          decisionAt: new Date(),
          executionStatus: 'NOT_REQUIRED',
        },
        include: defaultInclude,
      })
    })
  }

  async updateExecution(id: string, executionStatus: string, executionResult?: any, executionError?: string | null | undefined) {
    return prisma.approvalRequest.update({
      where: { id },
      data: {
        executionStatus,
        executionResult: executionResult !== undefined ? executionResult : undefined,
        executionError: executionError || null,
      },
      include: defaultInclude,
    })
  }

  async createAuditLog(data: {
    approvalRequestId: string
    action: string
    performedById?: string | null | undefined
    performedByName?: string | null | undefined
    decisionReason?: string | null | undefined
    ipAddress?: string | null | undefined
    userAgent?: string | null | undefined
    metadata?: any
  }) {
    return prisma.approvalAuditLog.create({
      data: {
        approvalRequestId: data.approvalRequestId,
        action: data.action,
        performedById: data.performedById ?? null,
        performedByName: data.performedByName ?? null,
        decisionReason: data.decisionReason ?? null,
        ipAddress: data.ipAddress ?? null,
        userAgent: data.userAgent ?? null,
        metadata: data.metadata ?? {},
      },
    })
  }
}

export const approvalsRepository = new ApprovalsRepository()
