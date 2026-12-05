import type { Request, Response, NextFunction } from 'express'
import { branchesService, BranchesService } from './branches.service'
import { createSuccessResponse } from '../common/types/api-response'
import {
  buildTenantScopeTerms,
  extractRequestedBranchId,
  isOrganizationAdmin,
  isMainBranchUser,
  canUserSwitchBranches,
  isUserAuthorizedForBranch,
  type AuthenticatedUser,
} from '../middleware/authorization'
import { ForbiddenError, BadRequestError } from '../common/errors/app-error'
import { StandardPermissions } from '../common/constants/permissions'
import { prisma } from '../lib/prisma'
import type { Prisma } from '@prisma/client'
import type { BranchView } from './branches.types'

export class BranchesController {
  constructor(private readonly service: BranchesService = branchesService) {}

  private extractTenantScope(req: Request, res: Response, permission: string): Prisma.BranchWhereInput {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) {
      throw new ForbiddenError('Authentication required to access branch management.')
    }

    const companyId = typeof req.query.companyId === 'string' ? req.query.companyId.trim() : undefined
    const branchId = typeof req.query.branchId === 'string'
      ? req.query.branchId.trim()
      : (typeof req.headers['x-branch-id'] === 'string' ? (req.headers['x-branch-id'] as string).trim() : undefined)

    const terms = buildTenantScopeTerms(user.grants, permission, {
      ...(companyId ? { companyId } : {}),
      ...(branchId ? { branchId } : {}),
    })

    if (!terms) {
      throw new ForbiddenError('You do not have permission to access branches in this scope.')
    }

    const userCompanyIds = Array.from(new Set(user.grants.map((g) => g.companyId).filter((id): id is string => Boolean(id))))
    const normalizedTerms: Prisma.BranchWhereInput[] = terms.map((term: any) => {
      const condition: Prisma.BranchWhereInput = {}
      if (term.companyId) {
        condition.companyId = term.companyId
      } else if (userCompanyIds.length === 1 && userCompanyIds[0]) {
        condition.companyId = userCompanyIds[0]
      } else if (userCompanyIds.length > 1) {
        condition.companyId = { in: userCompanyIds }
      }

      if (term.branchId) {
        condition.id = term.branchId
      }

      return condition
    })

    return { OR: normalizedTerms }
  }

  private resolveCompanyId(req: Request, res: Response, permission: string): string {
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) {
      throw new ForbiddenError('Authentication required to perform branch operations.')
    }

    const requestedCompanyId = req.body?.companyId || req.query?.companyId
    const authorizedCompanyIds = Array.from(
      new Set(
        user.grants
          .filter(g => g.permissions.includes(permission))
          .map(g => g.companyId)
          .filter((id): id is string => Boolean(id)),
      ),
    )

    if (authorizedCompanyIds.length === 0) {
      throw new ForbiddenError('You do not have permission to manage branches in any company.')
    }

    if (requestedCompanyId && typeof requestedCompanyId === 'string') {
      if (!authorizedCompanyIds.includes(requestedCompanyId)) {
        throw new ForbiddenError('You do not have permission to manage branches in this company.')
      }
      return requestedCompanyId
    }

    const firstCompanyId = authorizedCompanyIds[0]
    if (!firstCompanyId) {
      throw new ForbiddenError('You do not have permission to manage branches in any company.')
    }
    return firstCompanyId
  }

  private async assertBranchAccess(
    req: Request,
    res: Response,
    branchId: string,
    permission: string,
  ): Promise<{ companyId: string; branch: BranchView; caller: AuthenticatedUser }> {
    const caller = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!caller) {
      throw new ForbiddenError('Authentication required.')
    }
    if (!isUserAuthorizedForBranch(caller, branchId)) {
      throw new ForbiddenError('Access to branch data outside your assigned branch is forbidden.')
    }
    const scope = this.extractTenantScope(req, res, permission)
    const branch = await this.service.getById(branchId, scope)
    return { companyId: branch.companyId, branch, caller }
  }

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope(req, res, StandardPermissions.BRANCHES_VIEW)
      const search = typeof req.query.search === 'string' ? req.query.search : undefined
      const status = typeof req.query.status === 'string' ? req.query.status : undefined

      const records = await this.service.list(scope, search, status)
      res.json(createSuccessResponse(records, 'Branches retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  stats = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const scope = this.extractTenantScope(req, res, StandardPermissions.BRANCHES_VIEW)
      const stats = await this.service.getStats(scope)
      res.json(createSuccessResponse(stats, 'Branch statistics retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const scope = this.extractTenantScope(req, res, StandardPermissions.BRANCHES_VIEW)
      const record = await this.service.getById(id, scope)
      res.json(createSuccessResponse(record, 'Branch details retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const companyId = this.resolveCompanyId(req, res, StandardPermissions.BRANCHES_CREATE)
      const record = await this.service.create(companyId, req.body)
      res.status(201).json(createSuccessResponse(record, 'Branch created successfully.'))
    } catch (err) {
      next(err)
    }
  }

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const companyId = this.resolveCompanyId(req, res, StandardPermissions.BRANCHES_UPDATE)
      const record = await this.service.update(id, companyId, req.body)
      res.json(createSuccessResponse(record, 'Branch updated successfully.'))
    } catch (err) {
      next(err)
    }
  }

  toggleStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string
      const companyId = this.resolveCompanyId(req, res, StandardPermissions.BRANCHES_UPDATE)
      const status = req.body.status
      if (status !== 'ACTIVE' && status !== 'INACTIVE') {
        throw new BadRequestError('Status must be either ACTIVE or INACTIVE.')
      }
      const record = await this.service.toggleStatus(id, companyId, status)
      res.json(
        createSuccessResponse(
          record,
          `Branch successfully marked as ${status === 'ACTIVE' ? 'Active' : 'Inactive'}.`,
        ),
      )
    } catch (err) {
      next(err)
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // BRANCH USERS
  // ─────────────────────────────────────────────────────────────────────────────

  listUsers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const branchId = req.params.id as string
      const { companyId } = await this.assertBranchAccess(req, res, branchId, StandardPermissions.BRANCHES_VIEW)
      const search = typeof req.query.search === 'string' ? req.query.search : undefined
      const role = typeof req.query.role === 'string' ? req.query.role : undefined
      const status = typeof req.query.status === 'string' ? req.query.status : undefined

      const users = await this.service.listBranchUsers(branchId, companyId, search, role, status)
      res.json(createSuccessResponse(users, 'Branch users retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  addUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const branchId = req.params.id as string
      const { companyId, caller } = await this.assertBranchAccess(req, res, branchId, StandardPermissions.USERS_CREATE)
      const result = await this.service.addOrAssignBranchUser(caller, branchId, companyId, req.body)
      res.status(result.isNewAccount ? 201 : 200).json(
        createSuccessResponse(
          result,
          result.isNewAccount
            ? 'Branch user invited successfully.'
            : 'Existing user successfully assigned to branch.',
        ),
      )
    } catch (err) {
      next(err)
    }
  }

  updateUserRole = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const branchId = req.params.id as string
      const userId = req.params.userId as string
      const { companyId, caller } = await this.assertBranchAccess(req, res, branchId, StandardPermissions.USERS_UPDATE)
      const result = await this.service.updateBranchUserRole(caller, branchId, companyId, userId, req.body)
      res.json(createSuccessResponse(result, `Branch role updated to '${result.roleName}'.`))
    } catch (err) {
      next(err)
    }
  }

  revokeUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const branchId = req.params.id as string
      const userId = req.params.userId as string
      const { companyId, caller } = await this.assertBranchAccess(req, res, branchId, StandardPermissions.USERS_DELETE)
      const result = await this.service.revokeBranchUser(caller, branchId, companyId, userId)
      res.json(createSuccessResponse(result, result.message))
    } catch (err) {
      next(err)
    }
  }

  resendInvite = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const branchId = req.params.id as string
      const userId = req.params.userId as string
      const { companyId, caller } = await this.assertBranchAccess(req, res, branchId, StandardPermissions.USERS_CREATE)
      const result = await this.service.resendBranchUserInvite(caller, branchId, companyId, userId)
      res.json(createSuccessResponse(result, 'Invitation link refreshed successfully.'))
    } catch (err) {
      next(err)
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // BRANCH LEADER (ADMIN & MANAGER) HIRING & ONBOARDING CONTROLLERS
  // ─────────────────────────────────────────────────────────────────────────────

  listBranchHiring = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const branchId = req.params.id as string
      const { companyId, caller } = await this.assertBranchAccess(req, res, branchId, StandardPermissions.BRANCHES_VIEW)
      const list = await this.service.listBranchHiring(caller, branchId, companyId)
      res.json(createSuccessResponse(list, 'Branch leader hiring pipeline retrieved.'))
    } catch (err) {
      next(err)
    }
  }

  hireBranchLeader = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const branchId = req.params.id as string
      const { companyId, caller } = await this.assertBranchAccess(req, res, branchId, StandardPermissions.USERS_CREATE)
      const result = await this.service.hireBranchLeader(caller, branchId, companyId, req.body)
      res.status(201).json(
        createSuccessResponse(
          result,
          `Invitation sent to ${result.candidate.name} for position '${result.candidate.designation}'!`,
        ),
      )
    } catch (err) {
      next(err)
    }
  }

  getBranchLeaderOnboarding = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const branchId = req.params.id as string
      const onboardingId = req.params.onboardingId as string
      const { companyId, caller } = await this.assertBranchAccess(req, res, branchId, StandardPermissions.BRANCHES_VIEW)
      const applicant = await this.service.getBranchLeaderOnboarding(caller, branchId, companyId, onboardingId)
      res.json(createSuccessResponse(applicant, 'Branch leader onboarding details retrieved.'))
    } catch (err) {
      next(err)
    }
  }

  resendBranchLeaderInvite = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const branchId = req.params.id as string
      const onboardingId = req.params.onboardingId as string
      const { companyId, caller } = await this.assertBranchAccess(req, res, branchId, StandardPermissions.USERS_CREATE)
      const result = await this.service.resendBranchLeaderInvite(caller, branchId, companyId, onboardingId)
      res.json(createSuccessResponse(result, 'Branch leader invitation link refreshed and dispatched.'))
    } catch (err) {
      next(err)
    }
  }

  verifyBranchLeaderDocument = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const branchId = req.params.id as string
      const onboardingId = req.params.onboardingId as string
      const docId = req.params.docId as string
      const { companyId, caller } = await this.assertBranchAccess(req, res, branchId, StandardPermissions.USERS_UPDATE)
      const { action, rejectionReason } = req.body
      const result = await this.service.verifyBranchLeaderDocument(
        caller,
        branchId,
        companyId,
        onboardingId,
        docId,
        action,
        rejectionReason,
      )
      res.json(createSuccessResponse(result, `Document marked as ${action}.`))
    } catch (err) {
      next(err)
    }
  }

  reviewBranchLeader = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const branchId = req.params.id as string
      const onboardingId = req.params.onboardingId as string
      const { companyId, caller } = await this.assertBranchAccess(req, res, branchId, StandardPermissions.USERS_UPDATE)
      const { decision, reason } = req.body
      const result = await this.service.reviewBranchLeader(
        caller,
        branchId,
        companyId,
        onboardingId,
        decision,
        reason,
      )
      res.json(createSuccessResponse(result, `Candidate review updated to ${decision}.`))
    } catch (err) {
      next(err)
    }
  }

  hireAndActivateBranchLeader = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const branchId = req.params.id as string
      const onboardingId = req.params.onboardingId as string
      const { companyId, caller } = await this.assertBranchAccess(req, res, branchId, StandardPermissions.USERS_UPDATE)
      const result = await this.service.hireAndActivateBranchLeader(caller, branchId, companyId, onboardingId)
      res.json(createSuccessResponse(result, result.message))
    } catch (err) {
      next(err)
    }
  }


  getAuthorizedBranches = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (typeof res.set === 'function') {
        res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate')
        res.set('Pragma', 'no-cache')
        res.set('Expires', '0')
      }
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      if (!user) {
        throw new ForbiddenError('Authentication required to retrieve authorized branches.')
      }

      const isOrgAdmin = isOrganizationAdmin(user)
      const isMain = isMainBranchUser(user)
      const canSwitch = canUserSwitchBranches(user)
      const allowMultiBranch = (isOrgAdmin || isMain) && canSwitch
      const companyIds = Array.from(new Set(user.grants.map((g) => g.companyId).filter((id): id is string => Boolean(id))))
      const primaryCompanyId = companyIds[0] || null

      let branches: Array<{ id: string; name: string; code: string; status: string }> = []

      if (allowMultiBranch && primaryCompanyId) {
        // Main Branch users with role permission to switch branches can access all active branches in the organization
        branches = await this.service.list({
          companyId: primaryCompanyId,
          status: 'ACTIVE',
        })
      } else {
        // Sub-Branch users or users without switching permissions can only access their assigned branches
        const assignedBranchIds = Array.from(
          new Set(user.grants.map((g) => g.branchId).filter((id): id is string => Boolean(id))),
        )

        if (assignedBranchIds.length > 0) {
          branches = await this.service.list({
            id: { in: assignedBranchIds },
            status: 'ACTIVE',
          })
        }
      }

      const mappedBranches = branches.map(b => ({
        id: b.id,
        name: b.name,
        code: b.code,
        status: b.status,
      }))

      res.json(createSuccessResponse({
        isOrgAdmin,
        isMainBranch: isMain,
        canSwitchBranch: allowMultiBranch,
        primaryCompanyId,
        branches: mappedBranches,
        defaultBranchId: mappedBranches[0]?.id || null,
      }, 'Authorized branches retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  getTransferDestinations = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (typeof res.set === 'function') {
        res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate')
        res.set('Pragma', 'no-cache')
        res.set('Expires', '0')
      }
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      if (!user) {
        throw new ForbiddenError('Authentication required to retrieve transfer destination branches.')
      }

      const hasTransferPerm = user.grants.some(g =>
        g.permissions.includes(StandardPermissions.INVENTORY_TRANSFER) ||
        g.permissions.includes(StandardPermissions.INVENTORY_VIEW) ||
        g.permissions.includes(StandardPermissions.BRANCHES_VIEW),
      )
      if (!hasTransferPerm) {
        throw new ForbiddenError('You do not have permission to access transfer branches.')
      }

      const userCompanyIds = Array.from(new Set(user.grants.map((g) => g.companyId).filter((id): id is string => Boolean(id))))
      if (userCompanyIds.length === 0) {
        throw new ForbiddenError('You do not have access to any company.')
      }
      const primaryCompanyId = userCompanyIds[0]
      if (!primaryCompanyId) {
        throw new ForbiddenError('You do not have access to any company.')
      }

      const requestedBranch = extractRequestedBranchId(req)
      const currentBranchId = typeof req.query.currentBranchId === 'string'
        ? req.query.currentBranchId.trim()
        : (typeof req.query.sourceBranchId === 'string'
          ? req.query.sourceBranchId.trim()
          : (typeof req.query.excludeBranchId === 'string'
            ? req.query.excludeBranchId.trim()
            : requestedBranch))

      // In an inter-branch transfer workflow, any user with transfer/inventory/branches permission in their authorized
      // company may view all active branches within that company to select as a destination/requested-from branch.
      const branches = await this.service.list({
        companyId: primaryCompanyId,
        status: 'ACTIVE',
      })

      const excludeBranch = req.query.excludeCurrent !== 'false'
      const eligibleBranches = excludeBranch && currentBranchId
        ? branches.filter(b => b.id !== currentBranchId)
        : branches

      const mappedBranches = eligibleBranches.map(b => ({
        id: b.id,
        name: b.name,
        code: b.code,
        status: b.status,
      }))

      res.json(createSuccessResponse({
        branches: mappedBranches,
        total: mappedBranches.length,
      }, 'Transfer destination branches retrieved successfully.'))
    } catch (err) {
      next(err)
    }
  }

  switchBranch = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (typeof res.set === 'function') {
        res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate')
        res.set('Pragma', 'no-cache')
        res.set('Expires', '0')
      }
      const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
      if (!user) {
        throw new ForbiddenError('Authentication required to switch branches.')
      }

      const targetBranchId = typeof req.body?.branchId === 'string' ? req.body.branchId.trim() : ''
      if (!targetBranchId) {
        throw new BadRequestError('Target branch ID is required.')
      }

      // 1. Verify that target branch exists and is active
      const branch = await this.service.getById(targetBranchId).catch(() => null)
      if (!branch || branch.status !== 'ACTIVE') {
        throw new BadRequestError('The selected branch is inactive or does not exist.')
      }

      // 2. Validate user authorization for this branch
      if (!isUserAuthorizedForBranch(user, targetBranchId)) {
        throw new ForbiddenError(`You do not have authorization to access branch '${branch.name}'.`)
      }

      // 3. Verify tenant boundary (must belong to user's authorized company)
      const userCompanyIds = Array.from(new Set(user.grants.map(g => g.companyId).filter(Boolean)))
      if (!userCompanyIds.includes(branch.companyId)) {
        throw new ForbiddenError('Cannot switch to a branch belonging to another organization.')
      }

      // 4. Record security audit event for traceability
      try {
        await prisma.securityAuditEvent.create({
          data: {
            userId: user.id,
            actor: user.id,
            action: 'BRANCH_CONTEXT_SWITCHED',
            targetType: 'BRANCH',
            targetId: targetBranchId,
            details: {
              targetBranchName: branch.name,
              targetBranchCode: branch.code,
              fromBranchId: req.body?.fromBranchId || null,
            },
          },
        })
      } catch {
        // non-blocking
      }

      res.json(createSuccessResponse({
        success: true,
        branchId: targetBranchId,
        branchName: branch.name,
        branchCode: branch.code,
      }, `Active branch switched to '${branch.name}'.`))
    } catch (err) {
      next(err)
    }
  }
}

export const branchesController = new BranchesController()
