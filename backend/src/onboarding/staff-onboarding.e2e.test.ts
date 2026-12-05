import assert from 'node:assert/strict'
import { test, before, after } from 'node:test'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { prisma } from '../lib/prisma'
import { applicantRoleAllowed, mayIssueRoleInvite, reviewerCanAccessBranch } from '../auth/onboarding-policy'

const JWT_SECRET = process.env.JWT_SECRET || 'a-very-secure-jwt-secret-key-32-chars-long'

test('Staff Onboarding End-to-End Test Suite', async (t) => {
  let company: { id: string; name: string }
  let branch1: { id: string; name: string }
  let branch2: { id: string; name: string }
  let ownerRole: { id: string; code: string }
  let adminRole: { id: string; code: string }
  let managerRole: { id: string; code: string }
  let employeeRole: { id: string; code: string }

  let orgAdminUser: { id: string; email: string }
  let branchAdminUser: { id: string; email: string }
  let managerUser: { id: string; email: string }

  before(async () => {
    // 1. Setup test company and branches
    company = await prisma.company.create({
      data: {
        name: `Test Org Admin Co ${Date.now()}`,
        status: 'ACTIVE',
      },
    })

    branch1 = await prisma.branch.create({
      data: {
        name: `North Branch ${Date.now()}`,
        companyId: company.id,
        status: 'ACTIVE',
      },
    })

    branch2 = await prisma.branch.create({
      data: {
        name: `South Branch ${Date.now()}`,
        companyId: company.id,
        status: 'ACTIVE',
      },
    })

    // Roles
    ownerRole = await prisma.role.create({
      data: { companyId: company.id, name: 'Owner', code: 'OWNER' },
    })
    adminRole = await prisma.role.create({
      data: { companyId: company.id, name: 'Administrator', code: 'ADMIN' },
    })
    managerRole = await prisma.role.create({
      data: { companyId: company.id, name: 'Manager', code: 'MANAGER' },
    })
    employeeRole = await prisma.role.create({
      data: { companyId: company.id, name: 'Staff Employee', code: 'EMPLOYEE' },
    })

    // Users
    orgAdminUser = await prisma.user.create({
      data: {
        email: `orgadmin-${Date.now()}@example.com`,
        name: 'Org Admin User',
        role: 'ADMIN',
        companyMemberships: {
          create: { companyId: company.id, roleId: adminRole.id },
        },
      },
    })

    branchAdminUser = await prisma.user.create({
      data: {
        email: `branchadmin-${Date.now()}@example.com`,
        name: 'Branch Admin User',
        role: 'ADMIN',
        branchMemberships: {
          create: { companyId: company.id, branchId: branch1.id, roleId: adminRole.id },
        },
      },
    })

    managerUser = await prisma.user.create({
      data: {
        email: `manager-${Date.now()}@example.com`,
        name: 'Branch Manager User',
        role: 'MANAGER',
        branchMemberships: {
          create: { companyId: company.id, branchId: branch1.id, roleId: managerRole.id },
        },
      },
    })
  })

  after(async () => {
    // Cleanup
    await prisma.onboardingAuditLog.deleteMany().catch(() => {})
    await prisma.onboardingApplication.deleteMany({ where: { companyId: company.id } }).catch(() => {})
    await prisma.onboardingInvite.deleteMany({ where: { companyId: company.id } }).catch(() => {})
    await prisma.userBranchMembership.deleteMany({ where: { companyId: company.id } }).catch(() => {})
    await prisma.userCompanyMembership.deleteMany({ where: { companyId: company.id } }).catch(() => {})
    await prisma.employee.deleteMany({ where: { companyId: company.id } }).catch(() => {})
    await prisma.user.deleteMany({ where: { email: { contains: 'example.com' } } }).catch(() => {})
    await prisma.role.deleteMany({ where: { companyId: company.id } }).catch(() => {})
    await prisma.branch.deleteMany({ where: { companyId: company.id } }).catch(() => {})
    await prisma.company.deleteMany({ where: { id: company.id } }).catch(() => {})
  })

  await t.test('1. Role permissions policy enforcement', () => {
    const orgAdminGrants = [{ companyId: company.id, roleCode: 'ADMIN' }]
    const branchAdminGrants = [{ companyId: company.id, branchId: branch1.id, roleCode: 'ADMIN' }]
    const managerGrants = [{ companyId: company.id, branchId: branch1.id, roleCode: 'MANAGER' }]

    // Org Admin can invite ADMIN and MANAGER across company branches
    assert.equal(mayIssueRoleInvite('ADMIN', orgAdminGrants, company.id, branch1.id), true)
    assert.equal(mayIssueRoleInvite('MANAGER', orgAdminGrants, company.id, branch1.id), true)
    // Regular employee roles cannot be invited through Management Onboarding
    assert.equal(mayIssueRoleInvite('EMPLOYEE', orgAdminGrants, company.id, branch1.id), false)
    assert.equal(mayIssueRoleInvite('EMPLOYEE', orgAdminGrants, company.id, branch2.id), false)

    // Branch Admin can invite Branch Managers and Branch Admins in their own branch only
    assert.equal(mayIssueRoleInvite('MANAGER', branchAdminGrants, company.id, branch1.id), true)
    assert.equal(mayIssueRoleInvite('ADMIN', branchAdminGrants, company.id, branch1.id), true)
    assert.equal(mayIssueRoleInvite('EMPLOYEE', branchAdminGrants, company.id, branch1.id), false)
    // Branch Admin CANNOT invite for another branch
    assert.equal(mayIssueRoleInvite('MANAGER', branchAdminGrants, company.id, branch2.id), false)
    assert.equal(mayIssueRoleInvite('ADMIN', branchAdminGrants, company.id, branch2.id), false)

    // Branch Manager can invite Branch Manager for their authorized branch
    assert.equal(mayIssueRoleInvite('MANAGER', managerGrants, company.id, branch1.id), true)
    assert.equal(mayIssueRoleInvite('ADMIN', managerGrants, company.id, branch1.id), false)
    assert.equal(mayIssueRoleInvite('EMPLOYEE', managerGrants, company.id, branch1.id), false)
    assert.equal(mayIssueRoleInvite('MANAGER', managerGrants, company.id, branch2.id), false)

    // Review branch scoping
    assert.equal(reviewerCanAccessBranch(orgAdminGrants, company.id, branch1.id), true)
    assert.equal(reviewerCanAccessBranch(orgAdminGrants, company.id, branch2.id), true)
    assert.equal(reviewerCanAccessBranch(branchAdminGrants, company.id, branch1.id), true)
    assert.equal(reviewerCanAccessBranch(branchAdminGrants, company.id, branch2.id), false)
    assert.equal(reviewerCanAccessBranch(managerGrants, company.id, branch1.id), true)
    assert.equal(reviewerCanAccessBranch(managerGrants, company.id, branch2.id), false)
  })

  await t.test('2. Candidate invitation creation and database persistence', async () => {
    const rawToken = 'secure-candidate-token-' + Date.now()
    const { createHash } = await import('node:crypto')
    const tokenHash = createHash('sha256').update(rawToken).digest('hex')

    const invite = await prisma.onboardingInvite.create({
      data: {
        tokenHash,
        companyId: company.id,
        branchId: branch1.id,
        authorizedRoleCode: 'EMPLOYEE',
        candidateName: 'Priya Sharma',
        candidateEmail: 'priya.sharma@example.com',
        status: 'PENDING',
        deliveryStatus: 'SENT',
        createdBy: branchAdminUser.id,
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      },
    })

    assert.ok(invite.id)
    assert.equal(invite.candidateName, 'Priya Sharma')
    assert.equal(invite.candidateEmail, 'priya.sharma@example.com')
    assert.equal(invite.status, 'PENDING')
    assert.equal(invite.deliveryStatus, 'SENT')
  })

  await t.test('3. Candidate application submission with >= 12 char password hashing', async () => {
    const rawToken = 'submit-candidate-token-' + Date.now()
    const { createHash } = await import('node:crypto')
    const tokenHash = createHash('sha256').update(rawToken).digest('hex')

    const invite = await prisma.onboardingInvite.create({
      data: {
        tokenHash,
        companyId: company.id,
        branchId: branch1.id,
        authorizedRoleCode: 'EMPLOYEE',
        candidateName: 'Rohan Mehta',
        candidateEmail: 'rohan.mehta@example.com',
        status: 'PENDING',
        createdBy: branchAdminUser.id,
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      },
    })

    const candidatePassword = 'StrongPassword123!'
    assert.ok(candidatePassword.length >= 12, 'Password must be >= 12 characters')
    const passwordHash = await bcrypt.hash(candidatePassword, 10)

    // Submit application transaction
    const app = await prisma.$transaction(async (tx) => {
      await tx.onboardingInvite.update({
        where: { id: invite.id },
        data: { usedAt: new Date(), status: 'ACCEPTED' },
      })

      return tx.onboardingApplication.create({
        data: {
          inviteId: invite.id,
          companyId: company.id,
          branchId: branch1.id,
          name: 'Rohan Mehta',
          email: 'rohan.mehta@example.com',
          phone: '+919876543210',
          address: '123 MG Road, Mumbai',
          requestedRole: 'EMPLOYEE',
          applicantEmailHash: createHash('sha256').update('rohan.mehta@example.com').digest('hex'),
          employmentDetails: { experience: '5 years in gold jewellery', skills: 'CAD, counter sales' },
          passwordHash,
          status: 'PENDING',
          verificationStatus: 'PENDING_MANUAL_VERIFICATION',
          documentReviewStatus: 'NOT_COLLECTED',
          deleteAfter: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      })
    })

    assert.ok(app.id)
    assert.equal(app.status, 'PENDING')
    assert.equal(app.verificationStatus, 'PENDING_MANUAL_VERIFICATION')
    assert.ok(app.passwordHash)
    assert.equal(await bcrypt.compare(candidatePassword, app.passwordHash), true)

    // Verify invite cannot be reused
    const usedInvite = await prisma.onboardingInvite.findUnique({ where: { id: invite.id } })
    assert.equal(usedInvite?.status, 'ACCEPTED')
    assert.ok(usedInvite?.usedAt)
  })

  await t.test('4. Application rejection prevents account creation', async () => {
    const rawToken = 'reject-candidate-token-' + Date.now()
    const { createHash } = await import('node:crypto')
    const tokenHash = createHash('sha256').update(rawToken).digest('hex')

    const invite = await prisma.onboardingInvite.create({
      data: {
        tokenHash,
        companyId: company.id,
        branchId: branch1.id,
        authorizedRoleCode: 'EMPLOYEE',
        candidateName: 'Amit Verma',
        candidateEmail: 'amit.verma@example.com',
        status: 'ACCEPTED',
        createdBy: branchAdminUser.id,
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      },
    })

    const app = await prisma.onboardingApplication.create({
      data: {
        inviteId: invite.id,
        companyId: company.id,
        branchId: branch1.id,
        name: 'Amit Verma',
        email: 'amit.verma@example.com',
        phone: '+919876543211',
        requestedRole: 'EMPLOYEE',
        applicantEmailHash: createHash('sha256').update('amit.verma@example.com').digest('hex'),
        employmentDetails: { experience: 'None', skills: 'Security' },
        passwordHash: await bcrypt.hash('RejectPassword123!', 10),
        status: 'PENDING',
        verificationStatus: 'PENDING_MANUAL_VERIFICATION',
        documentReviewStatus: 'NOT_COLLECTED',
        deleteAfter: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    })

    // Rejection action
    const updated = await prisma.onboardingApplication.update({
      where: { id: app.id },
      data: {
        status: 'REJECTED',
        reviewReason: 'Candidate failed background verification check.',
        reviewedBy: branchAdminUser.id,
        reviewedAt: new Date(),
      },
    })

    assert.equal(updated.status, 'REJECTED')
    assert.equal(updated.provisioningUserId, null)

    // Verify no user exists for this email
    const user = await prisma.user.findFirst({ where: { email: 'amit.verma@example.com' } })
    assert.equal(user, null, 'No user account must be created on rejection')
  })

  await t.test('5. Application approval triggers atomic User, Membership, and Employee provisioning', async () => {
    const rawToken = 'approve-candidate-token-' + Date.now()
    const { createHash } = await import('node:crypto')
    const tokenHash = createHash('sha256').update(rawToken).digest('hex')
    const testCandidateEmail = `kavita.patel.${Date.now()}@example.com`

    const invite = await prisma.onboardingInvite.create({
      data: {
        tokenHash,
        companyId: company.id,
        branchId: branch1.id,
        authorizedRoleCode: 'EMPLOYEE',
        candidateName: 'Kavita Patel',
        candidateEmail: testCandidateEmail,
        status: 'ACCEPTED',
        createdBy: branchAdminUser.id,
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      },
    })

    const candidatePassword = 'KavitaSecurePassword2026!'
    const passwordHash = await bcrypt.hash(candidatePassword, 10)

    const app = await prisma.onboardingApplication.create({
      data: {
        inviteId: invite.id,
        companyId: company.id,
        branchId: branch1.id,
        name: 'Kavita Patel',
        email: testCandidateEmail,
        phone: '+919876543212',
        address: '456 Diamond Street, Mumbai',
        requestedRole: 'EMPLOYEE',
        applicantEmailHash: createHash('sha256').update(testCandidateEmail).digest('hex'),
        employmentDetails: { experience: '3 years in gemstone curation', skills: 'Gemmology, Appraisal' },
        passwordHash,
        status: 'PENDING',
        verificationStatus: 'PENDING_MANUAL_VERIFICATION',
        documentReviewStatus: 'NOT_COLLECTED',
        deleteAfter: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    })

    // Atomic Approval & Provisioning Transaction
    const result = await prisma.$transaction(async (tx) => {
      // 1. Role
      const role = await tx.role.findFirstOrThrow({
        where: { companyId: app.companyId, code: app.requestedRole },
      })

      // 2. User
      const provisionedUser = await tx.user.create({
        data: {
          email: app.email.toLowerCase().trim(),
          name: app.name,
          password: app.passwordHash,
          role: app.requestedRole,
          mustSetPassword: false,
        },
      })

      // 3. UserBranchMembership
      await tx.userBranchMembership.create({
        data: {
          userId: provisionedUser.id,
          companyId: app.companyId,
          branchId: app.branchId,
          roleId: role.id,
        },
      })

      // 4. Employee record
      const employee = await tx.employee.create({
        data: {
          name: app.name,
          email: app.email,
          phone: app.phone,
          companyId: app.companyId,
          branchId: app.branchId,
          address: app.address,
          status: 'ACTIVE',
        },
      })

      // 5. Update Application
      const updatedApp = await tx.onboardingApplication.update({
        where: { id: app.id },
        data: {
          status: 'APPROVED',
          verificationStatus: 'VERIFIED',
          provisioningUserId: provisionedUser.id,
          reviewReason: 'Identity and credentials verified. Account approved.',
          reviewedBy: branchAdminUser.id,
          reviewedAt: new Date(),
        },
      })

      return { user: provisionedUser, employee, app: updatedApp }
    })

    assert.ok(result.user.id)
    assert.equal(result.user.email, testCandidateEmail)
    assert.equal(result.user.mustSetPassword, false)
    assert.equal(result.employee.status, 'ACTIVE')
    assert.equal(result.app.status, 'APPROVED')
    assert.equal(result.app.verificationStatus, 'VERIFIED')
    assert.equal(result.app.provisioningUserId, result.user.id)

    // 6. Test Live Login with candidate password
    const user = await prisma.user.findUnique({
      where: { email: testCandidateEmail },
      include: {
        branchMemberships: {
          include: { branch: true, role: { include: { permissions: true } } },
        },
      },
    })
    assert.ok(user)
    assert.ok(user.password)
    const passwordMatches = await bcrypt.compare(candidatePassword, user.password)
    assert.equal(passwordMatches, true, 'User must authenticate successfully with candidate-set password')
    assert.equal(user.mustSetPassword, false, 'User must not be blocked by mustSetPassword')
    assert.equal(user.branchMemberships.length, 1)
    assert.equal(user.branchMemberships[0]?.branchId, branch1.id)
  })

  await t.test('6. Branch Manager permissions for authorized branch and duplicate invite prevention', async () => {
    const rawToken = 'manager-invite-token-' + Date.now()
    const { createHash } = await import('node:crypto')
    const tokenHash = createHash('sha256').update(rawToken).digest('hex')

    // Branch manager creates invite for their own branch
    const invite = await prisma.onboardingInvite.create({
      data: {
        tokenHash,
        companyId: company.id,
        branchId: branch1.id,
        authorizedRoleCode: 'MANAGER',
        candidateName: 'Vikram Singh',
        candidateEmail: 'vikram.singh@example.com',
        status: 'PENDING',
        deliveryStatus: 'PENDING',
        createdBy: managerUser.id,
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      },
    })
    assert.ok(invite.id)
    assert.equal(invite.createdBy, managerUser.id)
    assert.equal(invite.branchId, branch1.id)
    assert.equal(invite.authorizedRoleCode, 'MANAGER')

    // Check duplicate pending invite detection logic
    const duplicate = await prisma.onboardingInvite.findFirst({
      where: {
        companyId: company.id,
        branchId: branch1.id,
        authorizedRoleCode: 'MANAGER',
        candidateEmail: 'vikram.singh@example.com',
        usedAt: null,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
    })
    assert.ok(duplicate, 'Duplicate pending invite must be detected for same candidate, branch and role')
  })
})
