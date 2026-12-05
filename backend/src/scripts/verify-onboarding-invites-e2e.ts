import { prisma } from '../lib/prisma'
import jwt from 'jsonwebtoken'
import assert from 'node:assert/strict'

async function run() {
  console.log('=== JewelOS Staff Onboarding Invitations E2E Verification ===\n')

  // 1. Fetch authorized admin user & active branch
  let membership = await prisma.userCompanyMembership.findFirst({
    where: {
      role: { code: { in: ['ADMIN', 'OWNER'] } },
      company: { status: 'ACTIVE' },
    },
    include: { user: true, company: true, role: true },
  })

  let adminUser: any
  let companyId: string

  if (membership) {
    adminUser = membership.user
    companyId = membership.companyId
  } else {
    const bMembership = await prisma.userBranchMembership.findFirst({
      where: {
        role: { code: { in: ['ADMIN', 'MANAGER'] } },
        company: { status: 'ACTIVE' },
        branch: { status: 'ACTIVE' },
      },
      include: { user: true, company: true, role: true },
    })
    if (bMembership) {
      adminUser = bMembership.user
      companyId = bMembership.companyId
    } else {
      // Find active company and create membership
      const company = await prisma.company.findFirst({ where: { status: 'ACTIVE' } })
      if (!company) throw new Error('No active company found.')
      companyId = company.id
      let adminRole = await prisma.role.findFirst({ where: { companyId, code: 'ADMIN' } })
      if (!adminRole) {
        adminRole = await prisma.role.create({
          data: { companyId, code: 'ADMIN', name: 'Branch Admin' },
        })
      }
      adminUser = await prisma.user.create({
        data: {
          name: 'Onboarding Test Admin',
          email: `onboarding_admin_${Date.now()}@test.internal`,
          password: 'dummyhashpassword',
          role: 'ADMIN',
          companyMemberships: {
            create: { companyId, roleId: adminRole.id },
          },
        },
      })
    }
  }

  const branch = await prisma.branch.findFirst({
    where: { companyId, status: 'ACTIVE' },
    select: { id: true, name: true, company: { select: { id: true, name: true } } },
  })
  if (!branch) throw new Error('No active branch found for company.')

  console.log(`Using Company: "${branch.company.name}" (${companyId})`)
  console.log(`Using Branch: "${branch.name}" (${branch.id})`)
  console.log(`Using Admin: "${adminUser.name}" (${adminUser.email})\n`)

  const jwtSecret = process.env.JWT_SECRET || 'dev_jwt_secret_jewelos_erp_secure_2026'
  const token = jwt.sign(
    {
      userId: adminUser.id,
      role: adminUser.role,
      tokenVersion: adminUser.tokenVersion,
      grants: [{ companyId, roleCode: 'ADMIN' }],
    },
    jwtSecret,
    { expiresIn: '2h' }
  )

  const baseUrl = 'http://127.0.0.1:3000'
  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  }

  const candidateEmail = `test.candidate.${Date.now()}@example.com`
  const candidateName = 'Vikram Singhania'
  let inviteId1: string

  // STEP A: Create invitation
  console.log('[STEP A] Creating invitation for candidate:', candidateName, candidateEmail)
  const createRes1 = await fetch(`${baseUrl}/api/v1/onboarding/invites`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      companyId,
      branchId: branch.id,
      roleCode: 'MANAGER',
      candidateName,
      candidateEmail,
    }),
  })

  console.log('Create Response Status:', createRes1.status)
  const createJson1 = await createRes1.json()
  assert.equal(createRes1.status, 201, `Expected 201 Created but got ${createRes1.status}: ${JSON.stringify(createJson1)}`)
  assert.ok(createJson1.id, 'Expected invite ID in response')
  assert.ok(createJson1.url, 'Expected invite URL in response')
  inviteId1 = createJson1.id
  console.log('✓ Invitation created successfully with ID:', inviteId1)
  console.log('  Registration URL:', createJson1.url)

  // STEP B: Immediately query GET /onboarding/invites to verify it appears immediately
  console.log('\n[STEP B] Fetching GET /api/v1/onboarding/invites immediately...')
  const listRes1 = await fetch(`${baseUrl}/api/v1/onboarding/invites`, { headers })
  assert.equal(listRes1.status, 200, `Expected 200 OK from GET /invites, got ${listRes1.status}`)
  const invites1 = await listRes1.json() as any[]
  assert.ok(Array.isArray(invites1), 'Expected JSON array of invitations')
  const found1 = invites1.find(i => i.id === inviteId1)
  assert.ok(found1, 'Newly created invitation MUST be in the existing invitations list immediately!')
  assert.equal(found1.candidateName, candidateName)
  assert.equal(found1.candidateEmail, candidateEmail)
  assert.equal(found1.authorizedRoleCode, 'MANAGER')
  assert.equal(found1.status, 'ACTIVE')
  console.log('✓ Found invitation immediately in Existing Invitations:')
  console.log('  Candidate:', found1.candidateName)
  console.log('  Email:', found1.candidateEmail)
  console.log('  Branch:', found1.branch?.name)
  console.log('  Role:', found1.authorizedRoleCode)
  console.log('  Status:', found1.status)
  console.log('  Expires At:', found1.expiresAt)

  // STEP C: Prevent duplicate active invitations for same candidate & branch
  console.log('\n[STEP C] Attempting to create duplicate active invitation for same candidate & branch...')
  const duplicateRes = await fetch(`${baseUrl}/api/v1/onboarding/invites`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      companyId,
      branchId: branch.id,
      roleCode: 'MANAGER',
      candidateName: 'Another Name',
      candidateEmail, // same email
    }),
  })
  console.log('Duplicate Create Response Status:', duplicateRes.status)
  assert.equal(duplicateRes.status, 409, `Expected 409 Conflict, got ${duplicateRes.status}`)
  const duplicateJson = await duplicateRes.json()
  assert.equal(duplicateJson.code, 'DUPLICATE_INVITATION')
  console.log('✓ Duplicate active invitation correctly blocked:', duplicateJson.message)

  // STEP D: Refresh page check (persistence check across calls)
  console.log('\n[STEP D] Simulating page refresh: re-fetching GET /api/v1/onboarding/invites...')
  const reloadRes = await fetch(`${baseUrl}/api/v1/onboarding/invites`, { headers })
  assert.equal(reloadRes.status, 200)
  const reloadInvites = await reloadRes.json() as any[]
  const reloadFound = reloadInvites.find(i => i.id === inviteId1)
  assert.ok(reloadFound, 'Invitation remains visible upon page reload')
  assert.equal(reloadFound.status, 'ACTIVE')
  console.log('✓ Invitation persisted across reload')

  // STEP E: Revoke invitation
  console.log('\n[STEP E] Revoking invitation ID:', inviteId1)
  const revokeRes = await fetch(`${baseUrl}/api/v1/onboarding/invites/${inviteId1}/revoke`, {
    method: 'POST',
    headers,
  })
  console.log('Revoke Response Status:', revokeRes.status)
  assert.equal(revokeRes.status, 204, `Expected 204 No Content, got ${revokeRes.status}`)
  console.log('✓ Revocation endpoint succeeded with 204 No Content')

  // Re-fetch to verify status is now REVOKED and historical record is preserved
  const listRes2 = await fetch(`${baseUrl}/api/v1/onboarding/invites`, { headers })
  const invites2 = await listRes2.json() as any[]
  const revokedInvite = invites2.find(i => i.id === inviteId1)
  assert.ok(revokedInvite, 'Historical invitation record is preserved!')
  assert.equal(revokedInvite.status, 'REVOKED')
  assert.ok(revokedInvite.revokedAt, 'revokedAt timestamp is recorded')
  console.log('✓ Historical invitation preserved with status REVOKED (revokedAt:', revokedInvite.revokedAt, ')')

  // STEP F: Reinvitation after revocation
  console.log('\n[STEP F] Reinviting same candidate for same branch after revocation...')
  const reinviteRes = await fetch(`${baseUrl}/api/v1/onboarding/invites`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      companyId,
      branchId: branch.id,
      roleCode: 'MANAGER',
      candidateName,
      candidateEmail,
    }),
  })
  console.log('Reinvite Response Status:', reinviteRes.status)
  assert.equal(reinviteRes.status, 201, `Expected 201 Created for reinvitation, got ${reinviteRes.status}`)
  const reinviteJson = await reinviteRes.json()
  const inviteId2 = reinviteJson.id
  assert.ok(inviteId2, 'Expected new invite ID')
  assert.notEqual(inviteId2, inviteId1, 'New invitation must have a distinct ID')
  console.log('✓ Reinvitation successfully created with ID:', inviteId2)

  // Verify list contains both historical revoked invite and new active invite
  const finalListRes = await fetch(`${baseUrl}/api/v1/onboarding/invites`, { headers })
  const finalInvites = await finalListRes.json() as any[]
  const hasRevoked = finalInvites.some(i => i.id === inviteId1 && i.status === 'REVOKED')
  const hasNewActive = finalInvites.some(i => i.id === inviteId2 && i.status === 'ACTIVE')
  assert.ok(hasRevoked, 'Old revoked invite remains in list for audit/history')
  assert.ok(hasNewActive, 'New invite is active in list')
  console.log('✓ Existing Invitations list contains both revoked historical invite and new active invite')

  // Clean up test invites
  await prisma.onboardingInvite.deleteMany({
    where: { id: { in: [inviteId1, inviteId2] } },
  }).catch(() => {})

  console.log('\n>>> ALL ONBOARDING INVITATION WORKFLOW TESTS PASSED SUCCESSFULLY! <<<')
}

run()
  .catch((err) => {
    console.error('Verification failed:', err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
