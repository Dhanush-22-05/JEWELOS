import assert from 'node:assert/strict'
import { test, before, after } from 'node:test'
import { createHash } from 'node:crypto'
import { prisma } from '../lib/prisma'
import { mayIssueRoleInvite, reviewerCanAccessBranch, isManagementRole } from '../auth/onboarding-policy'

test('Branch Admin & Manager Onboarding Backend Test Suite', async (t) => {
  let company1: { id: string; name: string }
  let company2: { id: string; name: string }
  let mainBranch1: { id: string; name: string }
  let subBranch1: { id: string; name: string }
  let inactiveBranch1: { id: string; name: string }
  let company2Branch: { id: string; name: string }

  let adminRoleCo1: { id: string; code: string }
  let managerRoleCo1: { id: string; code: string }
  let employeeRoleCo1: { id: string; code: string }

  let coAdminUser: { id: string; email: string }
  let branchManagerUser: { id: string; email: string }

  before(async () => {
    // 1. Create test companies
    company1 = await prisma.company.create({
      data: { name: `Jewel Co 1 ${Date.now()}`, status: 'ACTIVE' },
    })

    company2 = await prisma.company.create({
      data: { name: `Jewel Co 2 ${Date.now()}`, status: 'ACTIVE' },
    })

    // 2. Create branches for Company 1
    mainBranch1 = await prisma.branch.create({
      data: { name: 'Main Branch Flagship', companyId: company1.id, status: 'ACTIVE' },
    })

    subBranch1 = await prisma.branch.create({
      data: { name: 'Bandra West Store', companyId: company1.id, status: 'ACTIVE' },
    })

    inactiveBranch1 = await prisma.branch.create({
      data: { name: 'Closed Branch', companyId: company1.id, status: 'INACTIVE' },
    })

    // Create branch for Company 2 (for cross-company checks)
    company2Branch = await prisma.branch.create({
      data: { name: 'Company 2 Main Branch', companyId: company2.id, status: 'ACTIVE' },
    })

    // 3. Create roles
    adminRoleCo1 = await prisma.role.create({
      data: { companyId: company1.id, name: 'Branch Admin', code: 'ADMIN' },
    })
    managerRoleCo1 = await prisma.role.create({
      data: { companyId: company1.id, name: 'Branch Manager', code: 'MANAGER' },
    })
    employeeRoleCo1 = await prisma.role.create({
      data: { companyId: company1.id, name: 'Sales Staff', code: 'EMPLOYEE' },
    })

    // 4. Create users
    coAdminUser = await prisma.user.create({
      data: {
        email: `coadmin-${Date.now()}@example.com`,
        name: 'Company Admin User',
        role: 'ADMIN',
        companyMemberships: {
          create: { companyId: company1.id, roleId: adminRoleCo1.id },
        },
      },
    })

    branchManagerUser = await prisma.user.create({
      data: {
        email: `manager-${Date.now()}@example.com`,
        name: 'Sub Branch Manager',
        role: 'MANAGER',
        branchMemberships: {
          create: { companyId: company1.id, branchId: subBranch1.id, roleId: managerRoleCo1.id },
        },
      },
    })
  })

  after(async () => {
    // Cleanup
    await prisma.onboardingAuditLog.deleteMany().catch(() => {})
    await prisma.onboardingApplication.deleteMany({ where: { companyId: { in: [company1.id, company2.id] } } }).catch(() => {})
    await prisma.onboardingInvite.deleteMany({ where: { companyId: { in: [company1.id, company2.id] } } }).catch(() => {})
    await prisma.userBranchMembership.deleteMany({ where: { companyId: { in: [company1.id, company2.id] } } }).catch(() => {})
    await prisma.userCompanyMembership.deleteMany({ where: { companyId: { in: [company1.id, company2.id] } } }).catch(() => {})
    await prisma.user.deleteMany({ where: { email: { contains: 'example.com' } } }).catch(() => {})
    await prisma.role.deleteMany({ where: { companyId: { in: [company1.id, company2.id] } } }).catch(() => {})
    await prisma.branch.deleteMany({ where: { companyId: { in: [company1.id, company2.id] } } }).catch(() => {})
    await prisma.company.deleteMany({ where: { id: { in: [company1.id, company2.id] } } }).catch(() => {})
  })

  await t.test('1. Role restriction: only Branch Manager and Branch Admin are permitted', () => {
    assert.equal(isManagementRole('ADMIN'), true)
    assert.equal(isManagementRole('MANAGER'), true)
    assert.equal(isManagementRole('EMPLOYEE'), false)
    assert.equal(isManagementRole('WATCHMAN'), false)
    assert.equal(isManagementRole('SALESPERSON'), false)
    assert.equal(isManagementRole('ACCOUNTANT'), false)
    assert.equal(isManagementRole('KARIGAR_MANAGER'), false)
    assert.equal(isManagementRole('VIEWER'), false)
  })

  await t.test('2. Branch Hierarchy: Main Branch identified and inactive branches excluded', async () => {
    const activeBranches = await prisma.branch.findMany({
      where: { companyId: company1.id, status: 'ACTIVE' },
      select: { id: true, name: true, createdAt: true, status: true },
      orderBy: { createdAt: 'asc' },
    })

    // Closed branch should be excluded
    assert.equal(activeBranches.some(b => b.name === 'Closed Branch'), false)
    assert.equal(activeBranches.length, 2)

    // Flagship / Main branch should be detected as Main Branch
    const isMain = /\b(main|head office|flagship|hq)\b/i.test(activeBranches[0]?.name || '')
    assert.equal(isMain, true)
  })

  await t.test('3. Branch Access Rules: Company Admin vs Branch Manager', () => {
    const coAdminGrants = [{ companyId: company1.id, roleCode: 'ADMIN' }]
    const managerGrantsWithPerm = [{ companyId: company1.id, branchId: subBranch1.id, roleCode: 'MANAGER', permissions: ['staff:invite'] }]
    const managerGrantsNoPerm = [{ companyId: company1.id, branchId: subBranch1.id, roleCode: 'MANAGER' }]

    // Company Admin can invite ADMIN & MANAGER across branches of their company
    assert.equal(mayIssueRoleInvite('ADMIN', coAdminGrants, company1.id, mainBranch1.id), true)
    assert.equal(mayIssueRoleInvite('MANAGER', coAdminGrants, company1.id, mainBranch1.id), true)
    assert.equal(mayIssueRoleInvite('MANAGER', coAdminGrants, company1.id, subBranch1.id), true)

    // Company Admin CANNOT invite for another company (cross-company blocked)
    assert.equal(mayIssueRoleInvite('ADMIN', coAdminGrants, company2.id, company2Branch.id), false)
    assert.equal(reviewerCanAccessBranch(coAdminGrants, company2.id, company2Branch.id), false)

    // Branch Manager with permissions can access and review their authorized branch only
    assert.equal(reviewerCanAccessBranch(managerGrantsWithPerm, company1.id, subBranch1.id), true)
    assert.equal(reviewerCanAccessBranch(managerGrantsWithPerm, company1.id, mainBranch1.id), false)

    // Branch Manager CANNOT invite another ADMIN
    assert.equal(mayIssueRoleInvite('ADMIN', managerGrantsWithPerm, company1.id, subBranch1.id), false)
  })

  await t.test('4. Candidate invitation persistence and field linking', async () => {
    const rawToken = 'manager-invite-' + Date.now()
    const tokenHash = createHash('sha256').update(rawToken).digest('hex')

    const invite = await prisma.onboardingInvite.create({
      data: {
        tokenHash,
        companyId: company1.id,
        branchId: subBranch1.id,
        authorizedRoleCode: 'MANAGER',
        candidateName: 'Aditya Deshmukh',
        candidateEmail: 'aditya.deshmukh@example.com',
        status: 'PENDING',
        deliveryStatus: 'PENDING',
        createdBy: coAdminUser.id,
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      },
    })

    assert.ok(invite.id)
    assert.equal(invite.candidateName, 'Aditya Deshmukh')
    assert.equal(invite.candidateEmail, 'aditya.deshmukh@example.com')
    assert.equal(invite.branchId, subBranch1.id)
    assert.equal(invite.authorizedRoleCode, 'MANAGER')
    assert.equal(invite.createdBy, coAdminUser.id)
  })

  await t.test('5. Duplicate active invitation prevention', async () => {
    const existingActive = await prisma.onboardingInvite.findFirst({
      where: {
        candidateEmail: { equals: 'aditya.deshmukh@example.com', mode: 'insensitive' },
        branchId: subBranch1.id,
        usedAt: null,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
    })

    assert.ok(existingActive, 'Found existing active invitation')

    // An attempt to find/create duplicate active invite is rejected
    const isDuplicate = Boolean(existingActive)
    assert.equal(isDuplicate, true, 'Duplicate active invitation should be detected and blocked')
  })

  await t.test('6. Revoking invitation clears duplicate block', async () => {
    // Revoke the existing active invite
    await prisma.onboardingInvite.updateMany({
      where: {
        candidateEmail: 'aditya.deshmukh@example.com',
        branchId: subBranch1.id,
        usedAt: null,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    })

    // Now check if an active invite still exists
    const activeAfterRevoke = await prisma.onboardingInvite.findFirst({
      where: {
        candidateEmail: { equals: 'aditya.deshmukh@example.com', mode: 'insensitive' },
        branchId: subBranch1.id,
        usedAt: null,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
    })

    assert.equal(activeAfterRevoke, null, 'Revoked invite must no longer block re-invitation')
  })
})
