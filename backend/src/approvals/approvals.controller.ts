import type { Request, Response, NextFunction } from 'express'
import { approvalsService, ApprovalsService } from './approvals.service'
import {
  createApprovalRequestSchema,
  approveRequestSchema,
  rejectRequestSchema,
  listApprovalsQuerySchema,
} from './approvals.validator'
import {
  enforceBranchAuthorization,
  extractRequestedBranchId,
  hasPermission,
  isOrganizationAdmin,
  type AuthenticatedUser,
} from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'
import { ApprovalRequestTypes } from './approvals.types'
import { ForbiddenError, BadRequestError } from '../common/errors/app-error'

const VIEW_APPROVAL_PERMS = [
  StandardPermissions.APPROVALS_VIEW,
  StandardPermissions.APPROVALS_APPROVE,
  StandardPermissions.METALS_APPROVE,
  StandardPermissions.METAL_RATES_APPROVE,
]

const DECIDE_APPROVAL_PERMS = [
  StandardPermissions.APPROVALS_APPROVE,
  StandardPermissions.METALS_APPROVE,
  StandardPermissions.METAL_RATES_APPROVE,
]

const REJECT_APPROVAL_PERMS = [
  StandardPermissions.APPROVALS_REJECT,
  StandardPermissions.APPROVALS_APPROVE,
  StandardPermissions.METALS_APPROVE,
  StandardPermissions.METAL_RATES_APPROVE,
]

export class ApprovalsController {
  constructor(private readonly service: ApprovalsService = approvalsService) {}

  private resolveScope(req: Request, res: Response, perm: string | string[], overrideBranchId?: string) {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) {
      throw new ForbiddenError('Authentication required to access approvals.')
    }
    const requestedBranch =
      overrideBranchId ||
      extractRequestedBranchId(req) ||
      (typeof req.query.branchId === 'string' ? req.query.branchId.trim() : undefined)
    return enforceBranchAuthorization(user, requestedBranch, perm)
  }

  private resolveAllowedRequestTypes(user: AuthenticatedUser): string[] | undefined {
    if (
      isOrganizationAdmin(user) ||
      hasPermission(user, StandardPermissions.APPROVALS_VIEW) ||
      hasPermission(user, StandardPermissions.APPROVALS_APPROVE)
    ) {
      return undefined
    }
    if (
      hasPermission(user, StandardPermissions.METALS_APPROVE) ||
      hasPermission(user, StandardPermissions.METAL_RATES_APPROVE)
    ) {
      return [ApprovalRequestTypes.MELTING_BATCH_APPROVAL]
    }
    return undefined
  }

  createRequest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const validated = createApprovalRequestSchema.parse(req.body)
      const scope = this.resolveScope(req, res, StandardPermissions.APPROVALS_CREATE, validated.branchId)

      const clientIp = req.ip || req.socket.remoteAddress || undefined
      const userAgent = req.get('user-agent') || undefined

      const result = await this.service.createRequest(
        {
          requestType: validated.requestType,
          title: validated.title,
          reason: validated.reason,
          amount: validated.amount,
          branchId: validated.branchId,
          isSensitive: validated.isSensitive,
          payload: validated.payload,
        },
        user,
        scope.companyId,
        scope.branchId,
        clientIp,
        userAgent,
      )

      res.status(201).json({
        data: result,
        message: 'Approval request created successfully.',
      })
    } catch (err) {
      next(err)
    }
  }

  listRequests = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const query = listApprovalsQuerySchema.parse(req.query)
      const scope = this.resolveScope(req, res, VIEW_APPROVAL_PERMS, query.branchId)

      const authorizedBranchIds = scope.isMainBranch && !scope.branchId
        ? undefined
        : scope.branchId ? [scope.branchId] : scope.authorizedBranchIds

      const result = await this.service.listRequests(
        {
          page: query.page,
          limit: query.limit,
          status: query.status,
          branchId: query.branchId,
          requestType: query.requestType,
          sensitive: query.sensitive,
          search: query.search,
        },
        scope.companyId,
        authorizedBranchIds,
        this.resolveAllowedRequestTypes(user),
      )

      res.status(200).json(result)
    } catch (err) {
      next(err)
    }
  }

  getCounts = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const scope = this.resolveScope(req, res, VIEW_APPROVAL_PERMS)

      const authorizedBranchIds = scope.isMainBranch && !scope.branchId
        ? undefined
        : scope.branchId ? [scope.branchId] : scope.authorizedBranchIds

      const counts = await this.service.getCounts(
        scope.companyId,
        authorizedBranchIds,
        this.resolveAllowedRequestTypes(user),
      )

      res.status(200).json({ data: counts })
    } catch (err) {
      next(err)
    }
  }

  getRequestById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const id = req.params.id
      if (!id || typeof id !== 'string') {
        throw new BadRequestError('Invalid request ID.')
      }
      const scope = this.resolveScope(req, res, VIEW_APPROVAL_PERMS)

      const authorizedBranchIds = scope.isMainBranch && !scope.branchId
        ? undefined
        : scope.branchId ? [scope.branchId] : scope.authorizedBranchIds

      const request = await this.service.getById(
        id,
        scope.companyId,
        authorizedBranchIds,
        this.resolveAllowedRequestTypes(user),
      )

      res.status(200).json({ data: request })
    } catch (err) {
      next(err)
    }
  }

  sendOtp = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const id = req.params.id
      if (!id || typeof id !== 'string') {
        throw new BadRequestError('Invalid request ID.')
      }
      const scope = this.resolveScope(req, res, StandardPermissions.APPROVALS_APPROVE)

      const clientIp = req.ip || req.socket.remoteAddress || undefined
      const userAgent = req.get('user-agent') || undefined

      const result = await this.service.sendOtp(id, user, scope.companyId, clientIp, userAgent)

      res.status(200).json({
        data: result,
        message: result.message,
      })
    } catch (err) {
      next(err)
    }
  }

  approveRequest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const id = req.params.id
      if (!id || typeof id !== 'string') {
        throw new BadRequestError('Invalid request ID.')
      }
      const validated = approveRequestSchema.parse(req.body)
      const scope = this.resolveScope(req, res, DECIDE_APPROVAL_PERMS)

      const clientIp = req.ip || req.socket.remoteAddress || undefined
      const userAgent = req.get('user-agent') || undefined

      const updated = await this.service.approve(
        id,
        {
          otp: validated.otp,
          decisionReason: validated.decisionReason,
        },
        user,
        scope.companyId,
        clientIp,
        userAgent,
      )

      res.status(200).json({
        data: updated,
        message: `Approval request ${updated.requestNumber} approved successfully.`,
      })
    } catch (err) {
      next(err)
    }
  }

  rejectRequest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = res.locals.authenticatedUser as AuthenticatedUser
      const id = req.params.id
      if (!id || typeof id !== 'string') {
        throw new BadRequestError('Invalid request ID.')
      }
      const validated = rejectRequestSchema.parse(req.body)
      const scope = this.resolveScope(req, res, REJECT_APPROVAL_PERMS)

      const clientIp = req.ip || req.socket.remoteAddress || undefined
      const userAgent = req.get('user-agent') || undefined

      const updated = await this.service.reject(
        id,
        validated,
        user,
        scope.companyId,
        clientIp,
        userAgent,
      )

      res.status(200).json({
        data: updated,
        message: `Approval request ${updated.requestNumber} rejected.`,
      })
    } catch (err) {
      next(err)
    }
  }
}

export const approvalsController = new ApprovalsController()
