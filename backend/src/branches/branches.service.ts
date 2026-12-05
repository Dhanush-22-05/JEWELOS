import { branchesRepository, BranchesRepository, deriveBranchCode } from './branches.repository'
import type {
  BranchView,
  CreateBranchDto,
  UpdateBranchDto,
  BranchStatsDto,
  BranchUserView,
  AddBranchUserDto,
  AddBranchUserResult,
  UpdateBranchUserRoleDto,
  HireBranchLeaderDto,
  BranchLeaderApplicantView,
  BranchLeaderHiringResult,
} from './branches.types'
import { NotFoundError, ConflictError, BadRequestError } from '../common/errors/app-error'
import { prisma } from '../lib/prisma'
import type { Prisma } from '@prisma/client'
import type { AuthenticatedUser } from '../middleware/authorization'

export class BranchesService {
  constructor(private readonly repo: BranchesRepository = branchesRepository) {}

  async list(
    scopeWhere: Prisma.BranchWhereInput,
    search?: string,
    statusFilter?: string,
  ): Promise<BranchView[]> {
    return this.repo.findBranches(scopeWhere, search, statusFilter)
  }

  async getById(id: string, scopeWhere: Prisma.BranchWhereInput = {}): Promise<BranchView> {
    const branch = await this.repo.findBranchById(id, scopeWhere)
    if (!branch) {
      throw new NotFoundError(`Branch with ID '${id}' was not found or is outside your authorized scope.`)
    }
    return branch
  }

  async create(companyId: string, dto: CreateBranchDto): Promise<BranchView> {
    const duplicate = await this.repo.findDuplicateBranch(companyId, dto.name, dto.code)
    if (duplicate) {
      if (duplicate.duplicateField === 'code') {
        const attemptedCode = deriveBranchCode(dto.name, dto.code)
        throw new ConflictError(
          `Branch code '${attemptedCode}' is already used by branch '${duplicate.existingName}'. Please use a unique code.`,
        )
      }
      throw new ConflictError(`Branch with name '${dto.name.trim()}' already exists in this company.`)
    }

    return this.repo.createBranch(companyId, dto)
  }

  async update(id: string, companyId: string, dto: UpdateBranchDto): Promise<BranchView> {
    const existing = await this.getById(id, { companyId })

    // Safety guard: cannot deactivate a branch with active stock in transit
    if (dto.status === 'INACTIVE' && existing.status === 'ACTIVE') {
      const inTransitCount = await prisma.stockTransfer.count({
        where: {
          status: 'TRANSFERRED',
          OR: [{ sourceBranchId: id }, { destBranchId: id }],
        },
      })
      if (inTransitCount > 0) {
        throw new BadRequestError(
          `Cannot deactivate branch '${existing.name}' while ${inTransitCount} stock transfer(s) are in transit. Complete or cancel active transfers first.`,
        )
      }
    }

    if (dto.name !== undefined || dto.code !== undefined) {
      const nameToCheck = dto.name !== undefined ? dto.name : existing.name
      const duplicate = await this.repo.findDuplicateBranch(companyId, nameToCheck, dto.code, id)
      if (duplicate) {
        if (duplicate.duplicateField === 'code') {
          const attemptedCode = deriveBranchCode(nameToCheck, dto.code)
          throw new ConflictError(
            `Branch code '${attemptedCode}' is already used by branch '${duplicate.existingName}'. Please use a unique code.`,
          )
        }
        throw new ConflictError(`Branch with name '${nameToCheck.trim()}' already exists in this company.`)
      }
    }

    return this.repo.updateBranch(id, companyId, dto)
  }

  async toggleStatus(id: string, companyId: string, status: 'ACTIVE' | 'INACTIVE'): Promise<BranchView> {
    return this.update(id, companyId, { status })
  }

  async getStats(scopeWhere: Prisma.BranchWhereInput): Promise<BranchStatsDto> {
    return this.repo.getBranchStats(scopeWhere)
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // BRANCH USERS MANAGEMENT
  // ─────────────────────────────────────────────────────────────────────────────

  async listBranchUsers(
    branchId: string,
    companyId: string,
    search?: string,
    roleFilter?: string,
    statusFilter?: string,
  ): Promise<BranchUserView[]> {
    return this.repo.listBranchUsers(branchId, companyId, search, roleFilter, statusFilter)
  }

  async addOrAssignBranchUser(
    caller: AuthenticatedUser,
    branchId: string,
    companyId: string,
    dto: AddBranchUserDto,
  ): Promise<AddBranchUserResult> {
    return this.repo.addOrAssignBranchUser(caller, branchId, companyId, dto)
  }

  async updateBranchUserRole(
    caller: AuthenticatedUser,
    branchId: string,
    companyId: string,
    userId: string,
    dto: UpdateBranchUserRoleDto,
  ): Promise<BranchUserView> {
    return this.repo.updateBranchUserRole(caller, branchId, companyId, userId, dto)
  }

  async revokeBranchUser(
    caller: AuthenticatedUser,
    branchId: string,
    companyId: string,
    userId: string,
  ): Promise<{ success: boolean; message: string }> {
    return this.repo.revokeBranchUser(caller, branchId, companyId, userId)
  }

  async resendBranchUserInvite(
    caller: AuthenticatedUser,
    branchId: string,
    companyId: string,
    userId: string,
  ): Promise<{ inviteToken: string; inviteUrl: string; expiresAt: Date }> {
    return this.repo.resendBranchUserInvite(caller, branchId, companyId, userId)
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // BRANCH LEADER (ADMIN & MANAGER) HIRING & ONBOARDING
  // ─────────────────────────────────────────────────────────────────────────────

  async hireBranchLeader(
    caller: AuthenticatedUser,
    branchId: string,
    companyId: string,
    dto: HireBranchLeaderDto,
  ): Promise<BranchLeaderHiringResult> {
    return this.repo.hireBranchLeader(caller, branchId, companyId, dto)
  }

  async listBranchHiring(
    caller: AuthenticatedUser,
    branchId: string,
    companyId: string,
  ): Promise<BranchLeaderApplicantView[]> {
    return this.repo.listBranchHiring(caller, branchId, companyId)
  }

  async getBranchLeaderOnboarding(
    caller: AuthenticatedUser,
    branchId: string,
    companyId: string,
    onboardingId: string,
  ): Promise<BranchLeaderApplicantView> {
    return this.repo.getBranchLeaderOnboarding(caller, branchId, companyId, onboardingId)
  }

  async resendBranchLeaderInvite(
    caller: AuthenticatedUser,
    branchId: string,
    companyId: string,
    onboardingId: string,
  ): Promise<{ token: string; inviteUrl: string; delivery: any }> {
    return this.repo.resendBranchLeaderInvite(caller, branchId, companyId, onboardingId)
  }

  async verifyBranchLeaderDocument(
    caller: AuthenticatedUser,
    branchId: string,
    companyId: string,
    onboardingId: string,
    docId: string,
    action: 'APPROVE' | 'REJECT',
    rejectionReason?: string,
  ) {
    return this.repo.verifyBranchLeaderDocument(
      caller,
      branchId,
      companyId,
      onboardingId,
      docId,
      action,
      rejectionReason,
    )
  }

  async reviewBranchLeader(
    caller: AuthenticatedUser,
    branchId: string,
    companyId: string,
    onboardingId: string,
    decision: 'APPROVE' | 'REJECT' | 'CORRECTION_REQUESTED',
    reason?: string,
  ) {
    return this.repo.reviewBranchLeader(
      caller,
      branchId,
      companyId,
      onboardingId,
      decision,
      reason,
    )
  }

  async hireAndActivateBranchLeader(
    caller: AuthenticatedUser,
    branchId: string,
    companyId: string,
    onboardingId: string,
  ) {
    return this.repo.hireAndActivateBranchLeader(caller, branchId, companyId, onboardingId)
  }
}

export const branchesService = new BranchesService()
