import { prisma } from '../lib/prisma'
import type { Prisma } from '@prisma/client'
import { randomBytes, createHash } from 'node:crypto'
import type {
  BranchView,
  BranchUserView,
  CreateBranchDto,
  UpdateBranchDto,
  BranchStatsDto,
  AddBranchUserDto,
  AddBranchUserResult,
  UpdateBranchUserRoleDto,
  HireBranchLeaderDto,
  BranchLeaderApplicantView,
  BranchLeaderHiringResult,
} from './branches.types'
import { NotFoundError, ConflictError, BadRequestError, ForbiddenError } from '../common/errors/app-error'
import { isOrganizationAdmin, isUserAuthorizedForBranch, type AuthenticatedUser } from '../middleware/authorization'
import { onboardingNotificationService } from '../onboarding/onboarding-notification.service'
import { normalizePhone, onboardingService } from '../onboarding/onboarding.service'
import { ACTIVE_ONBOARDING_STATUSES } from '../onboarding/onboarding.types'

/**
 * Derives a clean uppercase branch code (e.g. "Main Showroom" -> "MS", "Bandra Branch" -> "BB")
 */
export function deriveBranchCode(name: string, customCode?: string): string {
  if (customCode && customCode.trim()) {
    return customCode.trim().toUpperCase()
  }
  const clean = name.trim().replace(/[^a-zA-Z0-9\s]/g, '')
  const words = clean.split(/\s+/).filter(Boolean)
  if (words.length >= 2) {
    const initials = words.map(w => (w && w[0] ? w[0] : '')).join('')
    if (initials) return initials.slice(0, 4).toUpperCase()
  }
  const firstWord = words[0]
  if (firstWord && firstWord.length >= 3) {
    return firstWord.slice(0, 3).toUpperCase()
  }
  return clean.slice(0, 3).toUpperCase() || 'BR'
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export class BranchesRepository {
  async findBranches(
    scopeWhere: Prisma.BranchWhereInput,
    search?: string,
    statusFilter?: string,
  ): Promise<BranchView[]> {
    const where: Prisma.BranchWhereInput = {
      ...scopeWhere,
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(search && search.trim()
        ? {
            OR: [
              { name: { contains: search.trim(), mode: 'insensitive' } },
              { id: { contains: search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    }

    const records = await prisma.branch.findMany({
      where,
      include: {
        warehouses: {
          select: { id: true, name: true, status: true, city: true },
          orderBy: { name: 'asc' },
        },
        members: {
          select: {
            userId: true,
            user: { select: { id: true, name: true, email: true } },
            role: { select: { code: true, name: true } },
          },
        },
        _count: {
          select: {
            warehouses: true,
            members: true,
            inventoryItems: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    })

    let result = records.map(r => this.mapToView(r))
    if (search && search.trim()) {
      const q = search.trim().toUpperCase()
      const codeMatched = records.filter(r => deriveBranchCode(r.name).includes(q)).map(r => this.mapToView(r))
      const combined = new Map<string, BranchView>()
      result.forEach(b => combined.set(b.id, b))
      codeMatched.forEach(b => combined.set(b.id, b))
      result = Array.from(combined.values())
    }

    return result
  }

  async findBranchById(
    id: string,
    scopeWhere: Prisma.BranchWhereInput = {},
  ): Promise<BranchView | null> {
    const record = await prisma.branch.findFirst({
      where: {
        id,
        ...scopeWhere,
      },
      include: {
        warehouses: {
          select: { id: true, name: true, status: true, city: true },
          orderBy: { name: 'asc' },
        },
        members: {
          select: {
            userId: true,
            user: { select: { id: true, name: true, email: true } },
            role: { select: { code: true, name: true } },
          },
        },
        _count: {
          select: {
            warehouses: true,
            members: true,
            inventoryItems: true,
          },
        },
      },
    })

    if (!record) return null

    const activeTransfersCount = await prisma.stockTransfer.count({
      where: {
        status: 'TRANSFERRED',
        OR: [{ sourceBranchId: id }, { destBranchId: id }],
      },
    })

    return this.mapToView(record, activeTransfersCount)
  }

  async findDuplicateBranch(
    companyId: string,
    name: string,
    code?: string,
    excludeBranchId?: string,
  ): Promise<{ duplicateField: 'name' | 'code'; existingName: string; existingCode: string } | null> {
    const existing = await prisma.branch.findMany({
      where: {
        companyId,
        ...(excludeBranchId ? { id: { not: excludeBranchId } } : {}),
      },
      select: { id: true, name: true },
    })

    const targetCode = deriveBranchCode(name, code)
    const targetNameNorm = name.trim().toLowerCase()

    for (const b of existing) {
      if (b.name.trim().toLowerCase() === targetNameNorm) {
        return {
          duplicateField: 'name',
          existingName: b.name,
          existingCode: deriveBranchCode(b.name),
        }
      }
      const existingBranchCode = deriveBranchCode(b.name)
      if (existingBranchCode === targetCode) {
        return {
          duplicateField: 'code',
          existingName: b.name,
          existingCode: existingBranchCode,
        }
      }
    }

    return null
  }

  async createBranch(companyId: string, dto: CreateBranchDto): Promise<BranchView> {
    const created = await prisma.branch.create({
      data: {
        companyId,
        name: dto.name.trim(),
        status: dto.status ?? 'ACTIVE',
      },
      include: {
        warehouses: {
          select: { id: true, name: true, status: true, city: true },
        },
        members: {
          select: {
            userId: true,
            user: { select: { id: true, name: true, email: true } },
            role: { select: { code: true, name: true } },
          },
        },
        _count: {
          select: {
            warehouses: true,
            members: true,
            inventoryItems: true,
          },
        },
      },
    })

    return this.mapToView(created, 0, dto.code)
  }

  async updateBranch(id: string, companyId: string, dto: UpdateBranchDto): Promise<BranchView> {
    const data: Prisma.BranchUpdateInput = {}
    if (dto.name !== undefined) data.name = dto.name.trim()
    if (dto.status !== undefined) data.status = dto.status

    const updated = await prisma.branch.update({
      where: {
        id_companyId: { id, companyId },
      },
      data,
      include: {
        warehouses: {
          select: { id: true, name: true, status: true, city: true },
        },
        members: {
          select: {
            userId: true,
            user: { select: { id: true, name: true, email: true } },
            role: { select: { code: true, name: true } },
          },
        },
        _count: {
          select: {
            warehouses: true,
            members: true,
            inventoryItems: true,
          },
        },
      },
    })

    return this.mapToView(updated, 0, dto.code)
  }

  async getBranchStats(scopeWhere: Prisma.BranchWhereInput): Promise<BranchStatsDto> {
    const branches = await prisma.branch.findMany({
      where: scopeWhere,
      select: {
        id: true,
        status: true,
        _count: {
          select: { warehouses: true, members: true },
        },
      },
    })

    const totalBranches = branches.length
    const activeBranches = branches.filter(b => b.status === 'ACTIVE').length
    const inactiveBranches = totalBranches - activeBranches
    const totalWarehouses = branches.reduce((acc, b) => acc + (b._count?.warehouses || 0), 0)
    const totalAssignedStaff = branches.reduce((acc, b) => acc + (b._count?.members || 0), 0)

    return {
      totalBranches,
      activeBranches,
      inactiveBranches,
      totalWarehouses,
      totalAssignedStaff,
    }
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
    const branch = await prisma.branch.findUnique({
      where: { id: branchId },
      select: { id: true, name: true },
    })
    if (!branch) {
      throw new NotFoundError(`Branch with ID '${branchId}' does not exist.`)
    }

    const memberships = await prisma.userBranchMembership.findMany({
      where: {
        branchId,
        companyId,
        ...(roleFilter ? { role: { code: roleFilter } } : {}),
        ...(search && search.trim()
          ? {
              OR: [
                { user: { name: { contains: search.trim(), mode: 'insensitive' } } },
                { user: { email: { contains: search.trim(), mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            mustSetPassword: true,
            activationExpiresAt: true,
            createdAt: true,
          },
        },
        role: {
          select: {
            id: true,
            code: true,
            name: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    // Fetch matching phone numbers from Employee records in bulk
    const userEmails = memberships.map(m => m.user.email)
    const employees = userEmails.length > 0
      ? await prisma.employee.findMany({
          where: {
            companyId,
            email: { in: userEmails },
          },
          select: { email: true, phone: true },
        })
      : []
    const phoneMap = new Map<string, string>()
    employees.forEach(e => {
      if (e.email && e.phone) phoneMap.set(e.email.toLowerCase(), e.phone)
    })

    const views: BranchUserView[] = memberships.map(m => {
      const isPending = m.user.mustSetPassword
      const hasPendingInvite = Boolean(isPending && m.user.activationExpiresAt && m.user.activationExpiresAt > new Date())
      return {
        id: `${m.userId}_${m.branchId}_${m.roleId}`,
        userId: m.userId,
        name: m.user.name,
        email: m.user.email,
        phone: phoneMap.get(m.user.email.toLowerCase()) ?? null,
        roleId: m.roleId,
        roleCode: m.role.code,
        roleName: m.role.name,
        status: isPending ? 'PENDING_SETUP' : 'ACTIVE',
        mustSetPassword: m.user.mustSetPassword,
        hasPendingInvite,
        assignedAt: m.createdAt,
        branchId: branch.id,
        branchName: branch.name,
      }
    })

    if (statusFilter) {
      return views.filter(v => v.status === statusFilter)
    }

    return views
  }

  async addOrAssignBranchUser(
    caller: AuthenticatedUser,
    branchId: string,
    companyId: string,
    dto: AddBranchUserDto,
  ): Promise<AddBranchUserResult> {
    const branch = await prisma.branch.findUnique({
      where: { id: branchId },
      select: { id: true, name: true, companyId: true },
    })
    if (!branch || branch.companyId !== companyId) {
      throw new NotFoundError(`Branch with ID '${branchId}' not found.`)
    }

    const role = await prisma.role.findFirst({
      where: { companyId, code: dto.role },
      select: { id: true, code: true, name: true },
    })
    if (!role) {
      throw new BadRequestError(`Role '${dto.role}' is not configured for this organization.`)
    }

    const emailNorm = dto.email.trim().toLowerCase()
    const nameTrimmed = dto.name.trim()
    const phoneTrimmed = dto.phone?.trim() || null

    const existingUser = await prisma.user.findUnique({
      where: { email: emailNorm },
      include: {
        branchMemberships: {
          where: { branchId },
          include: { role: true },
        },
      },
    })

    // CASE 1: User already exists
    if (existingUser) {
      const existingBranchMembership = existingUser.branchMemberships[0]

      if (existingBranchMembership) {
        if (existingBranchMembership.roleId === role.id) {
          throw new ConflictError(
            `User '${emailNorm}' is already assigned to ${branch.name} with role '${role.name}'.`,
          )
        }

        // Role update for existing branch user
        await prisma.$transaction(async tx => {
          await tx.userBranchMembership.delete({
            where: {
              userId_branchId_roleId: {
                userId: existingUser.id,
                branchId,
                roleId: existingBranchMembership.roleId,
              },
            },
          })
          await tx.userBranchMembership.create({
            data: {
              userId: existingUser.id,
              companyId,
              branchId,
              roleId: role.id,
            },
          })
          await tx.user.update({
            where: { id: existingUser.id },
            data: { tokenVersion: { increment: 1 } },
          })
          await tx.securityAuditEvent.create({
            data: {
              userId: caller.id,
              actor: caller.id,
              action: 'BRANCH_USER_ROLE_UPDATED',
              targetType: 'USER',
              targetId: existingUser.id,
              details: {
                branchId,
                branchName: branch.name,
                previousRole: existingBranchMembership.role.code,
                newRole: role.code,
              },
            },
          })
        })

        const updatedUsers = await this.listBranchUsers(branchId, companyId)
        const updated = updatedUsers.find(u => u.userId === existingUser.id)
        if (!updated) throw new Error('Failed to retrieve updated user record.')

        return {
          user: updated,
          assignedExisting: true,
          isNewAccount: false,
          inviteToken: null,
          inviteUrl: null,
        }
      }

      // Assign existing user to this new branch
      await prisma.$transaction(async tx => {
        await tx.userBranchMembership.create({
          data: {
            userId: existingUser.id,
            companyId,
            branchId,
            roleId: role.id,
          },
        })

        if (phoneTrimmed) {
          const existingEmployee = await tx.employee.findFirst({
            where: { companyId, email: emailNorm },
          })
          if (existingEmployee) {
            await tx.employee.update({
              where: { id: existingEmployee.id },
              data: { phone: phoneTrimmed, branchId: existingEmployee.branchId ?? branchId },
            })
          } else {
            await tx.employee.create({
              data: {
                name: existingUser.name,
                email: emailNorm,
                phone: phoneTrimmed,
                companyId,
                branchId,
                status: 'ACTIVE',
              },
            })
          }
        }

        await tx.securityAuditEvent.create({
          data: {
            userId: caller.id,
            actor: caller.id,
            action: 'BRANCH_USER_ASSIGNED',
            targetType: 'USER',
            targetId: existingUser.id,
            details: {
              branchId,
              branchName: branch.name,
              roleCode: role.code,
            },
          },
        })
      })

      const branchUsers = await this.listBranchUsers(branchId, companyId)
      const assigned = branchUsers.find(u => u.userId === existingUser.id)
      if (!assigned) throw new Error('Failed to retrieve assigned user record.')

      return {
        user: assigned,
        assignedExisting: true,
        isNewAccount: false,
        inviteToken: null,
        inviteUrl: null,
      }
    }

    // CASE 2: Brand new user account with secure invitation token
    const rawToken = randomBytes(32).toString('base64url')
    const tokenDigest = hashToken(rawToken)
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000) // 48-hour validity

    const created = await prisma.$transaction(async tx => {
      const newUser = await tx.user.create({
        data: {
          name: nameTrimmed,
          email: emailNorm,
          password: null,
          role: role.code,
          mustSetPassword: true,
          activationTokenHash: tokenDigest,
          activationExpiresAt: expiresAt,
        },
      })

      await tx.userBranchMembership.create({
        data: {
          userId: newUser.id,
          companyId,
          branchId,
          roleId: role.id,
        },
      })

      if (phoneTrimmed) {
        await tx.employee.create({
          data: {
            name: nameTrimmed,
            email: emailNorm,
            phone: phoneTrimmed,
            companyId,
            branchId,
            status: 'ACTIVE',
          },
        })
      }

      await tx.securityAuditEvent.create({
        data: {
          userId: caller.id,
          actor: caller.id,
          action: 'BRANCH_USER_INVITED',
          targetType: 'USER',
          targetId: newUser.id,
          details: {
            branchId,
            branchName: branch.name,
            roleCode: role.code,
            expiresAt: expiresAt.toISOString(),
          },
        },
      })

      return newUser
    })

    const branchUsers = await this.listBranchUsers(branchId, companyId)
    const newUserView = branchUsers.find(u => u.userId === created.id)
    if (!newUserView) throw new Error('Failed to retrieve newly created user record.')

    return {
      user: newUserView,
      assignedExisting: false,
      isNewAccount: true,
      inviteToken: rawToken,
      inviteUrl: `/auth/setup-password?token=${rawToken}`,
    }
  }

  async updateBranchUserRole(
    caller: AuthenticatedUser,
    branchId: string,
    companyId: string,
    userId: string,
    dto: UpdateBranchUserRoleDto,
  ): Promise<BranchUserView> {
    const membership = await prisma.userBranchMembership.findFirst({
      where: { userId, branchId, companyId },
      include: { role: true, branch: true },
    })
    if (!membership) {
      throw new NotFoundError('User membership in this branch was not found.')
    }

    const newRole = await prisma.role.findFirst({
      where: { companyId, code: dto.role },
      select: { id: true, code: true, name: true },
    })
    if (!newRole) {
      throw new BadRequestError(`Role '${dto.role}' is not configured for this organization.`)
    }

    if (membership.roleId === newRole.id) {
      const current = await this.listBranchUsers(branchId, companyId)
      return current.find(u => u.userId === userId)!
    }

    await prisma.$transaction(async tx => {
      await tx.userBranchMembership.delete({
        where: {
          userId_branchId_roleId: {
            userId,
            branchId,
            roleId: membership.roleId,
          },
        },
      })
      await tx.userBranchMembership.create({
        data: {
          userId,
          companyId,
          branchId,
          roleId: newRole.id,
        },
      })
      await tx.user.update({
        where: { id: userId },
        data: { tokenVersion: { increment: 1 } },
      })
      await tx.securityAuditEvent.create({
        data: {
          userId: caller.id,
          actor: caller.id,
          action: 'BRANCH_USER_ROLE_UPDATED',
          targetType: 'USER',
          targetId: userId,
          details: {
            branchId,
            branchName: membership.branch.name,
            previousRole: membership.role.code,
            newRole: newRole.code,
          },
        },
      })
    })

    const list = await this.listBranchUsers(branchId, companyId)
    const updated = list.find(u => u.userId === userId)
    if (!updated) throw new Error('User record could not be retrieved.')
    return updated
  }

  async revokeBranchUser(
    caller: AuthenticatedUser,
    branchId: string,
    companyId: string,
    userId: string,
  ): Promise<{ success: boolean; message: string }> {
    if (caller.id === userId) {
      throw new BadRequestError('You cannot revoke your own branch membership.')
    }

    const membership = await prisma.userBranchMembership.findFirst({
      where: { userId, branchId, companyId },
      include: { user: true, branch: true, role: true },
    })
    if (!membership) {
      throw new NotFoundError('User membership for this branch was not found.')
    }

    await prisma.$transaction(async tx => {
      await tx.userBranchMembership.deleteMany({
        where: {
          userId,
          branchId,
        },
      })

      // Invalidate active JWTs for revoked user
      await tx.user.update({
        where: { id: userId },
        data: { tokenVersion: { increment: 1 } },
      })

      // Mark any employee records associated with this branch as INACTIVE
      await tx.employee.updateMany({
        where: {
          companyId,
          branchId,
          email: membership.user.email,
        },
        data: { status: 'INACTIVE' },
      })

      await tx.securityAuditEvent.create({
        data: {
          userId: caller.id,
          actor: caller.id,
          action: 'BRANCH_USER_REVOKED',
          targetType: 'USER',
          targetId: userId,
          details: {
            branchId,
            branchName: membership.branch.name,
            revokedRole: membership.role.code,
            revokedUserEmail: membership.user.email,
          },
        },
      })
    })

    return {
      success: true,
      message: `User '${membership.user.name}' branch access has been successfully revoked.`,
    }
  }

  async resendBranchUserInvite(
    caller: AuthenticatedUser,
    branchId: string,
    companyId: string,
    userId: string,
  ): Promise<{ inviteToken: string; inviteUrl: string; expiresAt: Date }> {
    const membership = await prisma.userBranchMembership.findFirst({
      where: { userId, branchId, companyId },
      include: { user: true, branch: true },
    })
    if (!membership) {
      throw new NotFoundError('User membership for this branch was not found.')
    }

    if (!membership.user.mustSetPassword) {
      throw new BadRequestError('User has already completed account setup and active password.')
    }

    const rawToken = randomBytes(32).toString('base64url')
    const tokenDigest = hashToken(rawToken)
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000)

    await prisma.$transaction(async tx => {
      await tx.user.update({
        where: { id: userId },
        data: {
          activationTokenHash: tokenDigest,
          activationExpiresAt: expiresAt,
        },
      })

      await tx.securityAuditEvent.create({
        data: {
          userId: caller.id,
          actor: caller.id,
          action: 'BRANCH_USER_INVITE_RESENT',
          targetType: 'USER',
          targetId: userId,
          details: {
            branchId,
            branchName: membership.branch.name,
            expiresAt: expiresAt.toISOString(),
          },
        },
      })
    })

    return {
      inviteToken: rawToken,
      inviteUrl: `/auth/setup-password?token=${rawToken}`,
      expiresAt,
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // BRANCH LEADER (ADMIN & MANAGER) HIRING & DOCUMENT ONBOARDING
  // ─────────────────────────────────────────────────────────────────────────────

  async hireBranchLeader(
    caller: AuthenticatedUser,
    branchId: string,
    companyId: string,
    dto: HireBranchLeaderDto,
  ): Promise<BranchLeaderHiringResult> {
    if (!isOrganizationAdmin(caller) && !isUserAuthorizedForBranch(caller, branchId)) {
      throw new ForbiddenError('You do not have permission to hire personnel for this branch.')
    }

    const branch = await prisma.branch.findUnique({
      where: { id: branchId },
      select: { id: true, name: true, companyId: true },
    })
    if (!branch || branch.companyId !== companyId) {
      throw new NotFoundError(`Branch with ID '${branchId}' not found.`)
    }

    const targetRoleCode = dto.designation === 'Branch Administrator' ? 'ADMIN' : 'MANAGER'
    const role = await prisma.role.findFirst({
      where: { companyId, code: targetRoleCode },
      select: { id: true, code: true, name: true },
    })
    if (!role) {
      throw new BadRequestError(`Role '${targetRoleCode}' is not configured for this organization.`)
    }

    const emailLower = dto.email.trim().toLowerCase()
    const normalizedPhone = normalizePhone(dto.phone)

    // Check if user already exists in this branch
    const existingUser = await prisma.user.findUnique({
      where: { email: emailLower },
      include: {
        branchMemberships: {
          where: { branchId },
          include: { role: true },
        },
      },
    })
    if (existingUser && existingUser.branchMemberships.length > 0) {
      const assignedRole = existingUser.branchMemberships[0]?.role?.name || 'Staff'
      throw new ConflictError(
        `User '${emailLower}' is already assigned to ${branch.name} as ${assignedRole}.`,
      )
    }

    // Check active onboarding
    const activeOnboarding = await prisma.employeeOnboarding.findFirst({
      where: {
        OR: [{ email: emailLower }, { normalizedPhone }],
        companyId,
        status: { in: ACTIVE_ONBOARDING_STATUSES },
      },
      select: { id: true },
    })
    if (activeOnboarding) {
      throw new ConflictError(
        `An active onboarding application already exists for this email or phone number in this company.`,
      )
    }

    // Find or create Department
    let dept = await prisma.department.findFirst({
      where: {
        companyId,
        name: { in: ['Store Operations', 'Showroom Operations', 'Branch Operations', 'Operations', 'Administration'], mode: 'insensitive' },
      },
    })
    if (!dept) {
      dept = await prisma.department.findFirst({ where: { companyId } })
    }
    if (!dept) {
      dept = await prisma.department.create({
        data: {
          companyId,
          name: 'Store Operations',
        },
      })
    }

    // Find or create Designation
    let desig = await prisma.designation.findFirst({
      where: {
        companyId,
        name: { equals: dto.designation, mode: 'insensitive' },
      },
    })
    if (!desig) {
      desig = await prisma.designation.create({
        data: {
          companyId,
          departmentId: dept.id,
          name: dto.designation,
        },
      })
    }

    // Generate single-use invitation token
    const rawToken = randomBytes(32).toString('base64url')
    const tokenHash = createHash('sha256').update(rawToken).digest('hex')
    const tokenExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days

    const onboarding = await prisma.employeeOnboarding.create({
      data: {
        companyId,
        branchId,
        departmentId: dept.id,
        designationId: desig.id,
        name: dto.name.trim(),
        email: emailLower,
        phone: dto.phone.trim(),
        normalizedPhone,
        tokenHash,
        tokenExpiresAt,
        emailDeliveryStatus: 'PENDING',
        whatsappDeliveryStatus: 'PENDING',
        status: 'ONBOARDING_INVITED',
        createdBy: caller.id,
      },
      include: {
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
      },
    })

    // Dispatch invitation via Email (SMTP) & WhatsApp (Twilio)
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { name: true },
    })

    const delivery = await onboardingNotificationService.deliverInvitation({
      name: dto.name.trim(),
      email: emailLower,
      phone: normalizedPhone,
      token: rawToken,
      tokenExpiresAt,
      companyName: company?.name || 'JewelOS',
    })

    await prisma.employeeOnboarding.update({
      where: { id: onboarding.id },
      data: {
        emailDeliveryStatus: delivery.email.status,
        whatsappDeliveryStatus: delivery.whatsapp.status,
        invitationSentAt: new Date(),
      },
    })

    await prisma.onboardingAuditLog.create({
      data: {
        onboardingId: onboarding.id,
        action: 'INVITATION_SENT',
        performedBy: caller.id,
        performedByName: caller.id,
        details: {
          branchId,
          branchName: branch.name,
          designation: dto.designation,
          emailStatus: delivery.email.status,
          whatsappStatus: delivery.whatsapp.status,
        },
      },
    })

    await prisma.securityAuditEvent.create({
      data: {
        userId: caller.id,
        actor: caller.id,
        action: 'BRANCH_LEADER_INVITED',
        targetType: 'ONBOARDING',
        targetId: onboarding.id,
        details: {
          branchId,
          branchName: branch.name,
          designation: dto.designation,
          email: emailLower,
        },
      },
    })

    return {
      onboardingId: onboarding.id,
      token: rawToken,
      inviteUrl: `/onboarding/${rawToken}`,
      delivery,
      candidate: {
        id: onboarding.id,
        name: onboarding.name,
        email: onboarding.email,
        phone: onboarding.phone,
        designation: desig.name,
        branchId,
        branchName: branch.name,
        status: onboarding.status,
      },
    }
  }

  async listBranchHiring(
    caller: AuthenticatedUser,
    branchId: string,
    companyId: string,
  ): Promise<BranchLeaderApplicantView[]> {
    if (!isOrganizationAdmin(caller) && !isUserAuthorizedForBranch(caller, branchId)) {
      throw new ForbiddenError('You do not have permission to access hiring pipeline for this branch.')
    }

    const branch = await prisma.branch.findUnique({
      where: { id: branchId },
      select: { id: true, name: true, companyId: true },
    })
    if (!branch || branch.companyId !== companyId) {
      throw new NotFoundError(`Branch with ID '${branchId}' not found.`)
    }

    const records = await prisma.employeeOnboarding.findMany({
      where: {
        branchId,
        companyId,
      },
      include: {
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
        documents: {
          where: { isLatest: true },
          select: {
            id: true,
            documentType: true,
            fileName: true,
            fileSize: true,
            mimeType: true,
            status: true,
            rejectionReason: true,
            version: true,
            isLatest: true,
            verifiedAt: true,
            createdAt: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    const emails = records.map(r => r.email)
    const existingUsers = await prisma.user.findMany({
      where: { email: { in: emails, mode: 'insensitive' } },
      select: { id: true, email: true, mustSetPassword: true },
    })
    const userMap = new Map(existingUsers.map(u => [u.email.toLowerCase(), u]))

    return records.map(r => {
      const user = userMap.get(r.email.toLowerCase())
      const roleCode = (r.designation?.name?.toLowerCase().includes('admin') ? 'ADMIN' : 'MANAGER') as 'ADMIN' | 'MANAGER'
      const uploadedDocs = r.documents || []
      const uploadedCount = uploadedDocs.length
      const approvedCount = uploadedDocs.filter(d => d.status === 'APPROVED').length

      return {
        id: r.id,
        companyId: r.companyId,
        branchId: branch.id,
        branchName: branch.name,
        branchCode: deriveBranchCode(branch.name),
        name: r.name,
        email: r.email,
        phone: r.phone,
        normalizedPhone: r.normalizedPhone,
        designation: r.designation?.name || (roleCode === 'ADMIN' ? 'Branch Administrator' : 'Branch Manager'),
        roleCode,
        status: r.status,
        verificationStatus: r.verificationStatus,
        emailDeliveryStatus: r.emailDeliveryStatus,
        whatsappDeliveryStatus: r.whatsappDeliveryStatus,
        emailVerified: r.emailVerified,
        phoneVerified: r.phoneVerified,
        passwordSet: Boolean(r.passwordHash),
        bankDetailsSubmitted: Boolean(r.bankDetails),
        uploadedDocumentsCount: uploadedCount,
        approvedDocumentsCount: approvedCount,
        totalRequiredDocuments: 6,
        allDocumentsApproved: approvedCount >= 6,
        submittedAt: r.submittedAt,
        reviewedAt: r.reviewedAt,
        reviewedByName: null,
        rejectionReason: r.rejectionReason,
        hiredAt: r.hiredAt,
        employeeId: r.employeeId,
        userId: user?.id || null,
        userAccountActive: Boolean(user && !user.mustSetPassword),
        createdAt: r.createdAt,
        inviteUrl: r.tokenExpiresAt > new Date() && r.status !== 'HIRED' ? `/onboarding/${r.tokenHash}` : null,
        documents: uploadedDocs.map(d => ({
          id: d.id,
          documentType: d.documentType,
          fileName: d.fileName,
          fileSize: d.fileSize,
          mimeType: d.mimeType,
          status: d.status,
          rejectionReason: d.rejectionReason,
          version: d.version,
          isLatest: d.isLatest,
          verifiedAt: d.verifiedAt,
          createdAt: d.createdAt,
        })),
      }
    })
  }

  async getBranchLeaderOnboarding(
    caller: AuthenticatedUser,
    branchId: string,
    companyId: string,
    onboardingId: string,
  ): Promise<BranchLeaderApplicantView> {
    const list = await this.listBranchHiring(caller, branchId, companyId)
    const found = list.find(item => item.id === onboardingId)
    if (!found) {
      throw new NotFoundError(`Branch leader onboarding record with ID '${onboardingId}' not found.`)
    }
    return found
  }

  async resendBranchLeaderInvite(
    caller: AuthenticatedUser,
    branchId: string,
    companyId: string,
    onboardingId: string,
  ) {
    const record = await prisma.employeeOnboarding.findFirst({
      where: { id: onboardingId, branchId, companyId },
    })
    if (!record) {
      throw new NotFoundError('Branch leader onboarding record not found.')
    }
    const result = await onboardingService.resendInvitation(onboardingId, companyId)
    return {
      token: result.token,
      inviteUrl: `/onboarding/${result.token}`,
      delivery: result.delivery,
    }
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
    if (!isOrganizationAdmin(caller) && !isUserAuthorizedForBranch(caller, branchId)) {
      throw new ForbiddenError('You do not have permission to review documents for this branch.')
    }

    const record = await prisma.employeeOnboarding.findFirst({
      where: { id: onboardingId, branchId, companyId },
    })
    if (!record) throw new NotFoundError('Onboarding record not found.')
    return onboardingService.verifyDocument(
      onboardingId,
      docId,
      action,
      rejectionReason,
      caller.id,
      companyId,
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
    if (!isOrganizationAdmin(caller) && !isUserAuthorizedForBranch(caller, branchId)) {
      throw new ForbiddenError('You do not have permission to review candidate for this branch.')
    }

    const record = await prisma.employeeOnboarding.findFirst({
      where: { id: onboardingId, branchId, companyId },
    })
    if (!record) throw new NotFoundError('Onboarding record not found.')

    if (decision === 'CORRECTION_REQUESTED') {
      const updated = await prisma.employeeOnboarding.update({
        where: { id: onboardingId },
        data: {
          status: 'CORRECTION_REQUIRED',
          verificationStatus: 'REUPLOAD_REQUIRED',
          rejectionReason: reason || 'Correction requested by branch reviewer.',
          reviewedAt: new Date(),
          reviewedById: caller.id,
        },
      })
      await prisma.onboardingAuditLog.create({
        data: {
          onboardingId,
          action: 'CORRECTION_REQUESTED',
          performedBy: caller.id,
          performedByName: caller.id,
          details: { reason: reason || 'Correction requested by branch reviewer.' },
        },
      })
      return { success: true, status: updated.status }
    }

    if (decision === 'REJECT') {
      return onboardingService.rejectOnboarding(
        onboardingId,
        reason || 'Rejected by branch reviewer.',
        caller.id,
        companyId,
      )
    }

    // APPROVE
    return onboardingService.verifyOnboarding(onboardingId, caller.id, companyId)
  }

  async hireAndActivateBranchLeader(
    caller: AuthenticatedUser,
    branchId: string,
    companyId: string,
    onboardingId: string,
  ) {
    if (!isOrganizationAdmin(caller) && !isUserAuthorizedForBranch(caller, branchId)) {
      throw new ForbiddenError('You do not have permission to activate candidate for this branch.')
    }

    const record = await prisma.employeeOnboarding.findFirst({
      where: { id: onboardingId, branchId, companyId },
      include: { designation: true },
    })
    if (!record) throw new NotFoundError('Onboarding record not found.')

    const employee = await onboardingService.hireEmployee(
      { onboardingId },
      caller.id,
      companyId,
    )

    const users = await this.listBranchUsers(branchId, companyId)
    const user = users.find(u => u.email.toLowerCase() === record.email.toLowerCase())

    return {
      success: true,
      message: `Branch Leader ${record.name} successfully hired and provisioned!`,
      employee,
      user,
    }
  }

  private mapToView(
    r: any,
    activeTransfersCount = 0,
    preferredCode?: string,
  ): BranchView {
    return {
      id: r.id,
      companyId: r.companyId,
      name: r.name,
      code: preferredCode ? preferredCode.toUpperCase() : deriveBranchCode(r.name),
      status: r.status,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      warehousesCount: r._count?.warehouses ?? (r.warehouses?.length || 0),
      membersCount: r._count?.members ?? (r.members?.length || 0),
      inventoryItemsCount: r._count?.inventoryItems ?? 0,
      warehouses: r.warehouses || [],
      members: (r.members || []).map((m: any) => ({
        userId: m.userId,
        userName: m.user?.name || 'Staff Member',
        userEmail: m.user?.email || '',
        roleCode: m.role?.code || 'USER',
        roleName: m.role?.name || 'Staff',
      })),
      activeTransfersCount,
    }
  }
}

export const branchesRepository = new BranchesRepository()
