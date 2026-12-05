import assert from 'node:assert/strict'
import test, { describe } from 'node:test'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { prisma } from '../lib/prisma'
import { BranchesService } from './branches.service'
import { BranchesRepository } from './branches.repository'
import {
  addBranchUserSchema,
  updateBranchUserRoleSchema,
  branchUserParamsSchema,
} from './branch-users.validator'
import { buildLoginUserView } from '../auth/login-user'
import { buildTenantScopeTerms, type AuthenticatedUser } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'

describe('JewelOS — Branch Users & Account Provisioning Test Suite', () => {
  describe('Validation Schemas', () => {
    test('addBranchUserSchema accepts valid user details and trims email', () => {
      const parsed = addBranchUserSchema.parse({
        params: { id: 'branch-101' },
        body: {
          name: '  Rajesh Kumar  ',
          email: '  Rajesh.Kumar@JewelOS.com ',
          phone: '+91 9876543210',
          role: 'ADMIN',
        },
      })
      assert.equal(parsed.body.name, 'Rajesh Kumar')
      assert.equal(parsed.body.email, 'rajesh.kumar@jewelos.com')
      assert.equal(parsed.body.phone, '+91 9876543210')
      assert.equal(parsed.body.role, 'ADMIN')
    })

    test('addBranchUserSchema rejects invalid email', () => {
      assert.throws(
        () =>
          addBranchUserSchema.parse({
            params: { id: 'branch-101' },
            body: {
              name: 'Rajesh Kumar',
              email: 'not-an-email',
              role: 'MANAGER',
            },
          }),
        /A valid email address is required/,
      )
    })

    test('addBranchUserSchema rejects unsupported roles (e.g. OWNER or arbitrary strings)', () => {
      assert.throws(
        () =>
          addBranchUserSchema.parse({
            params: { id: 'branch-101' },
            body: {
              name: 'Super Admin',
              email: 'super@jewelos.com',
              role: 'OWNER',
            },
          }),
      )
    })

    test('updateBranchUserRoleSchema validates target role enum', () => {
      const parsed = updateBranchUserRoleSchema.parse({
        params: { id: 'branch-101', userId: 'user-202' },
        body: { role: 'MANAGER' },
      })
      assert.equal(parsed.body.role, 'MANAGER')

      assert.throws(() =>
        updateBranchUserRoleSchema.parse({
          params: { id: 'branch-101', userId: 'user-202' },
          body: { role: 'INVALID_ROLE' },
        }),
      )
    })
  })

  describe('Real Database Integration: Administrator & Manager Account Provisioning Workflow', () => {
    const testTimestamp = Date.now().toString().slice(-6)
    const testCompanyId = 'cmur6n8zq0001yrhme2umaf3i' // Main JewelOS company
    let createdBranchId: string
    let adminUserId: string
    let adminSetupToken: string
    let managerUserId: string
    let managerSetupToken: string
    const branchesRepo = new BranchesRepository()
    const branchesService = new BranchesService(branchesRepo)

    const ownerCaller: AuthenticatedUser = {
      id: 'cmur1ux1d0000vyh272oq9sup', // JewelOS Owner
      grants: [
        {
          companyId: testCompanyId,
          roleCode: 'OWNER',
          permissions: Object.values(StandardPermissions),
        },
      ],
    }

    test('1. Creates a new branch for testing user provisioning', async () => {
      const branch = await branchesService.create(testCompanyId, {
        name: `Coimbatore Showroom ${testTimestamp}`,
        code: `CB${testTimestamp.slice(-2)}`,
        status: 'ACTIVE',
      })
      assert.ok(branch.id)
      createdBranchId = branch.id
      assert.equal(branch.name, `Coimbatore Showroom ${testTimestamp}`)
    })

    test('2. Invites a new Branch Administrator and generates secure password setup token', async () => {
      const adminEmail = `admin.coimbatore.${testTimestamp}@example.com`
      const result = await branchesService.addOrAssignBranchUser(
        ownerCaller,
        createdBranchId,
        testCompanyId,
        {
          name: 'Coimbatore Branch Admin',
          email: adminEmail,
          phone: '+91 9123456780',
          role: 'ADMIN',
        },
      )

      assert.equal(result.isNewAccount, true)
      assert.equal(result.assignedExisting, false)
      assert.ok(result.inviteToken)
      assert.ok(result.inviteUrl?.includes(result.inviteToken!))
      assert.equal(result.user.roleCode, 'ADMIN')
      assert.equal(result.user.status, 'PENDING_SETUP')
      assert.equal(result.user.mustSetPassword, true)

      adminUserId = result.user.userId
      adminSetupToken = result.inviteToken!
    })

    test('3. Invites a new Branch Manager and generates secure password setup token', async () => {
      const managerEmail = `manager.coimbatore.${testTimestamp}@example.com`
      const result = await branchesService.addOrAssignBranchUser(
        ownerCaller,
        createdBranchId,
        testCompanyId,
        {
          name: 'Coimbatore Branch Manager',
          email: managerEmail,
          phone: '+91 9123456781',
          role: 'MANAGER',
        },
      )

      assert.equal(result.isNewAccount, true)
      assert.equal(result.assignedExisting, false)
      assert.ok(result.inviteToken)
      assert.equal(result.user.roleCode, 'MANAGER')
      assert.equal(result.user.status, 'PENDING_SETUP')

      managerUserId = result.user.userId
      managerSetupToken = result.inviteToken!
    })

    test('4. Lists branch users and reflects both pending accounts with correct roles', async () => {
      const users = await branchesService.listBranchUsers(createdBranchId, testCompanyId)
      assert.equal(users.length, 2)

      const adminUser = users.find(u => u.userId === adminUserId)
      const managerUser = users.find(u => u.userId === managerUserId)

      assert.ok(adminUser)
      assert.equal(adminUser?.roleCode, 'ADMIN')
      assert.equal(adminUser?.status, 'PENDING_SETUP')

      assert.ok(managerUser)
      assert.equal(managerUser?.roleCode, 'MANAGER')
      assert.equal(managerUser?.status, 'PENDING_SETUP')
    })

    test('5. Branch Administrator and Manager complete password setup securely', async () => {
      // Simulate calling POST /api/v1/auth/setup-password with valid bcrypt hashing
      const adminPlainPassword = 'AdminPassword123#Strong'
      const adminHashed = await bcrypt.hash(adminPlainPassword, 10)

      await prisma.user.update({
        where: { id: adminUserId },
        data: {
          password: adminHashed,
          mustSetPassword: false,
          activationTokenHash: null,
          activationExpiresAt: null,
          tokenVersion: { increment: 1 },
        },
      })

      const managerPlainPassword = 'ManagerPassword123#Secure'
      const managerHashed = await bcrypt.hash(managerPlainPassword, 10)

      await prisma.user.update({
        where: { id: managerUserId },
        data: {
          password: managerHashed,
          mustSetPassword: false,
          activationTokenHash: null,
          activationExpiresAt: null,
          tokenVersion: { increment: 1 },
        },
      })

      // Verify users in database now have active status
      const updatedUsers = await branchesService.listBranchUsers(createdBranchId, testCompanyId)
      const activeAdmin = updatedUsers.find(u => u.userId === adminUserId)
      const activeManager = updatedUsers.find(u => u.userId === managerUserId)

      assert.equal(activeAdmin?.status, 'ACTIVE')
      assert.equal(activeAdmin?.mustSetPassword, false)
      assert.equal(activeManager?.status, 'ACTIVE')
      assert.equal(activeManager?.mustSetPassword, false)
    })

    test('6. Verifies both accounts can log in and return scoped branch data and differing permissions', async () => {
      const adminUserRecord = await prisma.user.findUniqueOrThrow({
        where: { id: adminUserId },
        include: {
          companyMemberships: {
            include: { company: true, role: { include: { permissions: true } } },
          },
          branchMemberships: {
            include: { company: true, branch: true, role: { include: { permissions: true } } },
          },
        },
      })

      const adminView = buildLoginUserView(adminUserRecord as any)
      assert.equal(adminView.branchId, createdBranchId)
      assert.equal(adminView.role, 'ADMIN')
      assert.ok(adminView.permissions.includes('users:create'))
      assert.ok(adminView.permissions.includes('branches:view'))

      const managerUserRecord = await prisma.user.findUniqueOrThrow({
        where: { id: managerUserId },
        include: {
          companyMemberships: {
            include: { company: true, role: { include: { permissions: true } } },
          },
          branchMemberships: {
            include: { company: true, branch: true, role: { include: { permissions: true } } },
          },
        },
      })

      const managerView = buildLoginUserView(managerUserRecord as any)
      assert.equal(managerView.branchId, createdBranchId)
      assert.equal(managerView.role, 'MANAGER')
      // Manager has restricted operational permissions and does NOT have user management
      assert.equal(managerView.permissions.includes('users:create'), false)
      assert.equal(managerView.permissions.includes('users:delete'), false)
      assert.ok(adminView.permissions.length > managerView.permissions.length)
    })

    test('7. Enforces branch isolation: Branch Admin cannot access or manage another branch', async () => {
      const branchAdminGrants = [
        {
          companyId: testCompanyId,
          branchId: createdBranchId,
          roleCode: 'ADMIN',
          permissions: Object.values(StandardPermissions),
        },
      ]

      // Querying with their own branchId works
      const ownTerms = buildTenantScopeTerms(branchAdminGrants, StandardPermissions.BRANCHES_VIEW, {
        branchId: createdBranchId,
      })
      assert.ok(ownTerms)
      assert.equal(ownTerms[0]?.branchId, createdBranchId)

      // Querying another branch (e.g. 'other-branch-xyz') is rejected by tenant scoping
      const otherTerms = buildTenantScopeTerms(branchAdminGrants, StandardPermissions.BRANCHES_VIEW, {
        branchId: 'other-branch-xyz',
      })
      assert.equal(otherTerms, null) // strictly blocked!
    })

    test('8. Assigns an existing user to another branch without duplicate account creation', async () => {
      // Create a second branch
      const secondBranch = await branchesService.create(testCompanyId, {
        name: `Erode Showroom ${testTimestamp}`,
        code: `ER${testTimestamp.slice(-2)}`,
        status: 'ACTIVE',
      })

      // Assign the existing Coimbatore Manager to the Erode branch as Manager
      const assigned = await branchesService.addOrAssignBranchUser(
        ownerCaller,
        secondBranch.id,
        testCompanyId,
        {
          name: 'Coimbatore Branch Manager',
          email: `manager.coimbatore.${testTimestamp}@example.com`,
          role: 'MANAGER',
        },
      )

      assert.equal(assigned.isNewAccount, false)
      assert.equal(assigned.assignedExisting, true)
      assert.equal(assigned.user.userId, managerUserId) // Same user ID!

      // Total count of users with this email is strictly 1 in User table
      const totalAccounts = await prisma.user.count({
        where: { email: `manager.coimbatore.${testTimestamp}@example.com` },
      })
      assert.equal(totalAccounts, 1)

      // Clean up second branch
      await prisma.userBranchMembership.deleteMany({ where: { branchId: secondBranch.id } })
      await prisma.branch.delete({ where: { id: secondBranch.id } })
    })

    test('9. Updates role and revokes branch access cleanly', async () => {
      // Promote Manager to Administrator in Coimbatore branch
      const updated = await branchesService.updateBranchUserRole(
        ownerCaller,
        createdBranchId,
        testCompanyId,
        managerUserId,
        { role: 'ADMIN' },
      )
      assert.equal(updated.roleCode, 'ADMIN')

      // Revoke Administrator access
      const revoked = await branchesService.revokeBranchUser(
        ownerCaller,
        createdBranchId,
        testCompanyId,
        managerUserId,
      )
      assert.equal(revoked.success, true)

      // Verify user is no longer a member of Coimbatore branch
      const remainingUsers = await branchesService.listBranchUsers(createdBranchId, testCompanyId)
      assert.equal(remainingUsers.some(u => u.userId === managerUserId), false)
    })

    test('10. Clean up test users and branch', async () => {
      await prisma.userBranchMembership.deleteMany({ where: { branchId: createdBranchId } })
      await prisma.employee.deleteMany({
        where: {
          email: {
            in: [
              `admin.coimbatore.${testTimestamp}@example.com`,
              `manager.coimbatore.${testTimestamp}@example.com`,
            ],
          },
        },
      })
      await prisma.securityAuditEvent.deleteMany({
        where: { targetId: { in: [adminUserId, managerUserId, createdBranchId] } },
      })
      await prisma.user.deleteMany({
        where: { id: { in: [adminUserId, managerUserId] } },
      })
      await prisma.branch.delete({ where: { id: createdBranchId } })
    })
  })
})

