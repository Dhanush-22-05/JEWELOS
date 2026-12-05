import 'dotenv/config'
import bcrypt from 'bcryptjs'
import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma'

const BACKEND_URL = 'http://localhost:3000/api/v1'
const FRONTEND_URL = 'http://localhost:5174'
const TEST_EMAIL = `auth.verifier.${Date.now()}@jewelos.test`
const TEST_PASSWORD = 'TestPassword!2026'

async function runAuthVerification() {
  console.log('=================================================================')
  console.log('   JEWELOS — LIVE AUTHENTICATION ENDPOINT VERIFICATION')
  console.log('=================================================================')

  // Step 1: Test invalid credentials against running port 3000
  console.log('\n[1/3] Testing invalid credentials against POST http://localhost:3000/api/v1/auth/login...')
  const invalidRes = await fetch(`${BACKEND_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'sankardhanush93@gmail.com', password: 'DefinitivelyWrongPassword999!' }),
  })
  const invalidJson = await invalidRes.json() as any
  console.log(`  HTTP Status: ${invalidRes.status}`)
  console.log(`  Response:`, invalidJson)
  assert.equal(invalidRes.status, 401, 'Invalid password must return HTTP 401')
  assert.equal(invalidJson.code, 'INVALID_CREDENTIALS', 'Code must be INVALID_CREDENTIALS')
  assert.equal(invalidJson.message, 'Invalid email or password.', 'Message must state invalid credentials')
  console.log('  ✔ Invalid credentials rejected with clean 401 (no 503, no database error).')

  // Step 2: Setup temporary test user under active company for valid login test
  console.log('\n[2/3] Setting up ephemeral test user for valid authentication...')
  const ownerRole = await prisma.role.findFirstOrThrow({ where: { code: 'OWNER' } })
  const company = await prisma.company.findUniqueOrThrow({ where: { id: ownerRole.companyId } })
  const hashedPassword = await bcrypt.hash(TEST_PASSWORD, 10)

  const testUser = await prisma.user.create({
    data: {
      email: TEST_EMAIL,
      name: 'Auth Verifier',
      password: hashedPassword,
      mustSetPassword: false,
      role: 'OWNER',
      companyMemberships: {
        create: {
          companyId: company.id,
          roleId: ownerRole.id,
        },
      },
    },
  })

  try {
    // Step 3: Test valid credentials against running port 3000
    console.log(`\n[3/3] Testing valid login for ${TEST_EMAIL}...`)
    const validRes = await fetch(`${BACKEND_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD }),
    })
    const validJson = await validRes.json() as any
    console.log(`  HTTP Status: ${validRes.status}`)
    assert.equal(validRes.status, 200, 'Valid credentials must return HTTP 200')
    assert.ok(validJson.accessToken, 'Access token must be returned')
    assert.equal(validJson.user.email, TEST_EMAIL, 'User email must match')
    assert.equal(validJson.user.role, 'OWNER', 'Role must be OWNER')
    assert.equal(validJson.user.isOrgAdmin, true, 'isOrgAdmin must be true for OWNER')
    console.log('  ✔ Valid login authenticated with HTTP 200, valid JWT accessToken, and full RBAC profile.')

    // Step 4: Test /auth/me with the issued access token
    console.log('  Testing GET /auth/me with issued Bearer token...')
    const meRes = await fetch(`${BACKEND_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${validJson.accessToken}` },
    })
    const meJson = await meRes.json() as any
    assert.equal(meRes.status, 200, '/auth/me must return HTTP 200')
    assert.equal(meJson.user.id, testUser.id, 'Profile ID must match test user')
    console.log('  ✔ GET /auth/me returned HTTP 200 and matches session.')

    // Step 5: Test frontend proxy forwarding from port 5174
    console.log('\nTesting Frontend Proxy on http://localhost:5174/api/v1/auth/login...')
    const proxyRes = await fetch(`${FRONTEND_URL}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD }),
    })
    const proxyJson = await proxyRes.json() as any
    assert.equal(proxyRes.status, 200, 'Frontend proxy must return HTTP 200')
    assert.ok(proxyJson.accessToken, 'Frontend proxy must return accessToken')
    console.log('  ✔ Frontend Vite reverse proxy on port 5174 successfully routes to backend port 3000.')

    console.log('\n=================================================================')
    console.log('   🎉 ALL AUTHENTICATION ENDPOINTS VERIFIED 100% OPERATIONAL')
    console.log('=================================================================')
  } finally {
    // Deterministic cleanup
    await prisma.userCompanyMembership.deleteMany({ where: { userId: testUser.id } }).catch(() => {})
    await prisma.user.delete({ where: { id: testUser.id } }).catch(() => {})
    await prisma.$disconnect()
  }
}

runAuthVerification().catch((err) => {
  console.error('❌ Authentication verification failed:', err)
  process.exit(1)
})

