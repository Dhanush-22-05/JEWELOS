import test from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma'
import { branchesService } from './branches.service'
import { onboardingService } from '../onboarding/onboarding.service'
import { hireBranchLeaderSchema } from './branch-users.validator'
import type { AuthenticatedUser } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'
import bcrypt from 'bcryptjs'

test('JewelOS — Branch Leader (Administrator & Manager) Hiring & Onboarding Suite', async (t) => {
  let testCompanyId = ''
  let testBranchId = ''
  let callerUserId = ''
  let adminUserId = ''
  let adminRole: { id: string; code: string } | null = null
  let managerRole: { id: string; code: string } | null = null

  const caller: AuthenticatedUser = {
    id: '',
    grants: [],
  }

  // Pre-test setup: Find or use company and roles
  await t.test('0. Setup test environment with branch and roles', async () => {
    let company = await prisma.company.findFirst()
    if (!company) {
      company = await prisma.company.create({
        data: { name: 'JewelOS Leader Test Co' },
      })
    }
    testCompanyId = company.id

    // Ensure ADMIN and MANAGER roles exist
    adminRole = await prisma.role.findFirst({
      where: { companyId: testCompanyId, code: 'ADMIN' },
      select: { id: true, code: true },
    })
    if (!adminRole) {
      adminRole = await prisma.role.create({
        data: { companyId: testCompanyId, code: 'ADMIN', name: 'Administrator' },
        select: { id: true, code: true },
      })
    }

    managerRole = await prisma.role.findFirst({
      where: { companyId: testCompanyId, code: 'MANAGER' },
      select: { id: true, code: true },
    })
    if (!managerRole) {
      managerRole = await prisma.role.create({
        data: { companyId: testCompanyId, code: 'MANAGER', name: 'Manager' },
        select: { id: true, code: true },
      })
    }

    // Create a real caller user in the database
    const callerUser = await prisma.user.create({
      data: {
        name: 'Hiring Executive Caller',
        email: `hiring.caller.${Date.now()}@jewelos.test`,
        role: 'ADMIN',
        mustSetPassword: false,
      },
    })
    callerUserId = callerUser.id
    caller.id = callerUserId

    // Create a new branch
    const branch = await branchesService.create(testCompanyId, {
      name: 'Leader Hiring Branch ' + Date.now(),
      code: 'LHB' + Math.floor(Math.random() * 900 + 100),
      status: 'ACTIVE',
    })
    testBranchId = branch.id

    caller.grants = [
      {
        companyId: testCompanyId,
        roleCode: 'ADMIN',
        permissions: [
          StandardPermissions.BRANCHES_VIEW,
          StandardPermissions.BRANCHES_CREATE,
          StandardPermissions.USERS_CREATE,
          StandardPermissions.USERS_UPDATE,
        ],
      },
    ]

    assert.ok(testBranchId, 'Test branch was created')
  })

  // Validation tests
  await t.test('1. Validation: hireBranchLeaderSchema accepts valid input and rejects invalid', () => {
    // Valid
    const valid = hireBranchLeaderSchema.safeParse({
      params: { id: testBranchId },
      body: {
        name: 'Ramesh Sundaram',
        email: 'ramesh.leader@jewelos.test',
        phone: '+919876543210',
        designation: 'Branch Administrator',
      },
    })
    assert.equal(valid.success, true, 'Valid administrator payload is accepted')

    // Invalid designation (e.g. Employee)
    const invalidDesig = hireBranchLeaderSchema.safeParse({
      params: { id: testBranchId },
      body: {
        name: 'Ramesh Sundaram',
        email: 'ramesh.leader@jewelos.test',
        phone: '+919876543210',
        designation: 'Employee',
      },
    })
    assert.equal(invalidDesig.success, false, 'Non-leader designation is rejected')

    // Invalid email
    const invalidEmail = hireBranchLeaderSchema.safeParse({
      params: { id: testBranchId },
      body: {
        name: 'Ramesh Sundaram',
        email: 'not-an-email',
        phone: '+919876543210',
        designation: 'Branch Manager',
      },
    })
    assert.equal(invalidEmail.success, false, 'Invalid email is rejected')
  })

  let adminOnboardingId = ''
  let adminRawToken = ''
  const testAdminEmail = `admin.leader.${Date.now()}@jewelos.test`
  const testAdminPhone = `+9198${Date.now().toString().slice(-8)}`

  await t.test('2. Hires a Branch Administrator: dispatches invite and creates onboarding record', async () => {
    const result = await branchesService.hireBranchLeader(caller, testBranchId, testCompanyId, {
      name: 'Priya Sharma',
      email: testAdminEmail,
      phone: testAdminPhone,
      designation: 'Branch Administrator',
    })

    adminOnboardingId = result.onboardingId
    adminRawToken = result.token

    assert.ok(adminOnboardingId, 'Onboarding record created')
    assert.ok(adminRawToken, 'Secure token returned')
    assert.ok(result.inviteUrl.includes('/onboarding/'), 'Invite URL directs to candidate onboarding')
    assert.equal(result.candidate.name, 'Priya Sharma')
    assert.equal(result.candidate.designation, 'Branch Administrator')
    assert.ok(result.delivery.email.status, 'Email status recorded')
    assert.ok(result.delivery.whatsapp.status, 'WhatsApp status recorded')

    // Verify DB record
    const record = await prisma.employeeOnboarding.findUnique({
      where: { id: adminOnboardingId },
    })
    assert.equal(record?.branchId, testBranchId, 'Linked to branch')
    assert.equal(record?.status, 'ONBOARDING_INVITED')
  })

  await t.test('3. Prevents duplicate leader onboarding invitation with same email or phone', async () => {
    await assert.rejects(
      async () => {
        await branchesService.hireBranchLeader(caller, testBranchId, testCompanyId, {
          name: 'Duplicate Candidate',
          email: testAdminEmail,
          phone: '+919999999999',
          designation: 'Branch Administrator',
        })
      },
      (err: any) => err.statusCode === 409,
      'Duplicate email is rejected with ConflictError (409)',
    )
  })

  await t.test('4. Candidate accesses onboarding by token and verifies branch context is returned', async () => {
    const candidateData: any = await onboardingService.getOnboardingByToken(adminRawToken)
    assert.equal(candidateData.name, 'Priya Sharma')
    assert.equal(candidateData.email, testAdminEmail)
    assert.ok(candidateData.branch, 'Branch info is included in candidate view')
    assert.equal(candidateData.branch.id, testBranchId)
  })

  await t.test('5. Candidate completes password setup, profile, and all 6 required documents', async () => {
    // 5.1 Mark contact verified
    await prisma.employeeOnboarding.update({
      where: { id: adminOnboardingId },
      data: {
        emailVerified: true,
        phoneVerified: true,
      },
    })

    // 5.2 Set candidate password
    const testPassword = 'StrongPassword!2026'
    await onboardingService.setPassword(adminOnboardingId, testPassword, testCompanyId)

    const updated = await prisma.employeeOnboarding.findUnique({
      where: { id: adminOnboardingId },
      select: { passwordHash: true },
    })
    assert.ok(updated?.passwordHash, 'Password hash saved')
    const match = await bcrypt.compare(testPassword, updated!.passwordHash!)
    assert.equal(match, true, 'Bcrypt hash verifies entered password')

    // 5.3 Set bank details
    await onboardingService.updateBankDetails(
      {
        onboardingId: adminOnboardingId,
        accountHolderName: 'Priya Sharma',
        accountNumber: '123456789012',
        ifscCode: 'SBIN0001234',
        bankName: 'State Bank of India',
        branchName: 'Main Branch',
      },
      testCompanyId,
    )

    // 5.4 Upload all 6 required documents
    const docTypes = [
      { type: 'PASSPORT_PHOTO', bytes: 350 * 1024, mime: 'image/jpeg' },
      { type: 'AADHAAR_FRONT', bytes: 600 * 1024, mime: 'image/jpeg' },
      { type: 'AADHAAR_BACK', bytes: 600 * 1024, mime: 'image/jpeg' },
      { type: 'PAN_FRONT', bytes: 550 * 1024, mime: 'image/jpeg' },
      { type: 'PAN_BACK', bytes: 550 * 1024, mime: 'image/jpeg' },
      { type: 'BANK_BOOK', bytes: 700 * 1024, mime: 'image/jpeg' },
    ]

    for (const doc of docTypes) {
      await onboardingService.uploadDocument(
        adminOnboardingId,
        doc.type as any,
        `${doc.type.toLowerCase()}.jpg`,
        doc.bytes,
        doc.mime,
        `/uploads/test/${doc.type.toLowerCase()}.jpg`,
        testCompanyId,
      )
    }

    // 5.5 Submit application
    const submitResult = await onboardingService.submitOnboarding(adminOnboardingId, testCompanyId)
    assert.equal(submitResult.status, 'SUBMITTED', 'Candidate submission transitions status to SUBMITTED')
  })

  await t.test('6. Branch administrator lists pipeline and verifies candidate progress', async () => {
    const pipeline = await branchesService.listBranchHiring(caller, testBranchId, testCompanyId)
    assert.ok(pipeline.length >= 1, 'Applicant appears in branch pipeline')

    const applicant = pipeline.find((p) => p.id === adminOnboardingId)
    assert.ok(applicant, 'Target applicant found')
    assert.equal(applicant?.roleCode, 'ADMIN')
    assert.equal(applicant?.uploadedDocumentsCount, 6, 'All 6 documents are uploaded')
    assert.equal(applicant?.passwordSet, true, 'Password was configured by candidate')
    assert.equal(applicant?.status, 'SUBMITTED', 'Status is SUBMITTED')
  })

  await t.test('7. Reviewer approves all documents and verifies onboarding', async () => {
    const applicant = await branchesService.getBranchLeaderOnboarding(
      caller,
      testBranchId,
      testCompanyId,
      adminOnboardingId,
    )
    assert.ok(applicant.documents && applicant.documents.length === 6)

    // Approve each document
    for (const doc of applicant.documents) {
      await branchesService.verifyBranchLeaderDocument(
        caller,
        testBranchId,
        testCompanyId,
        adminOnboardingId,
        doc.id,
        'APPROVE',
      )
    }

    // Verify overall onboarding
    const reviewResult = await branchesService.reviewBranchLeader(
      caller,
      testBranchId,
      testCompanyId,
      adminOnboardingId,
      'APPROVE',
    )
    assert.equal(reviewResult.status, 'VERIFIED', 'Onboarding verified after all documents approved')
  })

  await t.test('8. Final Approval: activates User account and provisions branch-scoped UserBranchMembership', async () => {
    const hireResult = await branchesService.hireAndActivateBranchLeader(
      caller,
      testBranchId,
      testCompanyId,
      adminOnboardingId,
    )

    assert.equal(hireResult.success, true)
    assert.ok(hireResult.employee, 'Employee record created')

    // Verify User account
    const user = await prisma.user.findUnique({
      where: { email: testAdminEmail },
      include: {
        branchMemberships: {
          where: { branchId: testBranchId },
          include: { role: true },
        },
      },
    })

    assert.ok(user, 'User login account created')
    assert.equal(user?.mustSetPassword, false, 'Candidate already set password, mustSetPassword is false')
    assert.equal(user?.branchMemberships.length, 1, 'Assigned to branch')
    assert.equal(user?.branchMemberships[0]?.role.code, 'ADMIN', 'Role is ADMIN scoped to this branch')

    // Verify user can authenticate with the password they set during onboarding
    const isPwValid = await bcrypt.compare('StrongPassword!2026', user!.password!)
    assert.equal(isPwValid, true, 'Stored password matches password set by candidate in portal')

    adminUserId = user!.id
  })

  // Clean up
  await t.test('9. Clean up test records', async () => {
    if (adminUserId) {
      await prisma.userBranchMembership.deleteMany({ where: { userId: adminUserId } })
      await prisma.user.delete({ where: { id: adminUserId } }).catch(() => {})
    }
    if (adminOnboardingId) {
      await prisma.onboardingDocument.deleteMany({ where: { onboardingId: adminOnboardingId } })
      await prisma.onboardingAuditLog.deleteMany({ where: { onboardingId: adminOnboardingId } })
      await prisma.employee.deleteMany({ where: { email: testAdminEmail } })
      await prisma.employeeOnboarding.delete({ where: { id: adminOnboardingId } }).catch(() => {})
    }
    if (callerUserId) {
      await prisma.user.delete({ where: { id: callerUserId } }).catch(() => {})
    }
    if (testBranchId) {
      await prisma.branch.delete({ where: { id: testBranchId } }).catch(() => {})
    }
  })
})
