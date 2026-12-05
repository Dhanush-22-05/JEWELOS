import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'
import jwt from 'jsonwebtoken'
import { app } from '../app'
import { prisma } from '../lib/prisma'
import { StandardPermissions } from '../common/constants/permissions'
import type { Server } from 'http'

describe('Settings & Organization Profile E2E Integration Suite', () => {
  let server: Server
  let baseUrl: string
  let companyId: string
  let adminToken: string
  let unauthorizedToken: string

  const jwtSecret = process.env.JWT_SECRET || 'dev_jwt_secret_jewelos_erp_secure_2026'

  before(async () => {
    // 1. Create isolated test company
    const company = await prisma.company.create({
      data: {
        name: 'Initial Settings Test Co',
        status: 'ACTIVE',
        legalName: 'Initial Legal Name Ltd',
        currency: 'INR',
        country: 'India',
        timezone: 'Asia/Kolkata',
      },
    })
    companyId = company.id

    // 2. Create roles: Admin (has settings permissions) and Staff (no settings permissions)
    const adminRole = await prisma.role.create({
      data: {
        code: `ADMIN_${Date.now()}`,
        name: 'Admin Settings Tester',
        companyId,
      },
    })

    const staffRole = await prisma.role.create({
      data: {
        code: `STAFF_${Date.now()}`,
        name: 'Staff No Settings',
        companyId,
      },
    })

    // Seed permissions for adminRole
    await prisma.permission.upsert({
      where: { code: StandardPermissions.SETTINGS_VIEW },
      create: { code: StandardPermissions.SETTINGS_VIEW, description: 'View Settings' },
      update: {},
    })
    await prisma.permission.upsert({
      where: { code: StandardPermissions.SETTINGS_UPDATE },
      create: { code: StandardPermissions.SETTINGS_UPDATE, description: 'Update Settings' },
      update: {},
    })

    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionCode: {
          roleId: adminRole.id,
          permissionCode: StandardPermissions.SETTINGS_VIEW,
        },
      },
      create: {
        roleId: adminRole.id,
        permissionCode: StandardPermissions.SETTINGS_VIEW,
      },
      update: {},
    })

    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionCode: {
          roleId: adminRole.id,
          permissionCode: StandardPermissions.SETTINGS_UPDATE,
        },
      },
      create: {
        roleId: adminRole.id,
        permissionCode: StandardPermissions.SETTINGS_UPDATE,
      },
      update: {},
    })

    // 3. Create users
    const adminUser = await prisma.user.create({
      data: {
        name: 'Settings Admin',
        email: `admin_settings_${Date.now()}@test.com`,
        password: 'dummyhash',
        role: 'ADMIN',
        companyMemberships: {
          create: {
            companyId,
            roleId: adminRole.id,
          },
        },
      },
    })

    const staffUser = await prisma.user.create({
      data: {
        name: 'Staff User',
        email: `staff_settings_${Date.now()}@test.com`,
        password: 'dummyhash',
        role: 'STAFF',
        companyMemberships: {
          create: {
            companyId,
            roleId: staffRole.id,
          },
        },
      },
    })

    // 4. Generate JWT tokens
    adminToken = jwt.sign(
      { userId: adminUser.id, role: adminUser.role, tokenVersion: adminUser.tokenVersion },
      jwtSecret,
      { expiresIn: '2h' }
    )

    unauthorizedToken = jwt.sign(
      { userId: staffUser.id, role: staffUser.role, tokenVersion: staffUser.tokenVersion },
      jwtSecret,
      { expiresIn: '2h' }
    )

    // 5. Start ephemeral HTTP server
    server = app.listen(0, '127.0.0.1')
    await new Promise<void>((resolve, reject) => {
      server.once('listening', resolve)
      server.once('error', reject)
    })
    const addr = server.address()
    if (!addr || typeof addr === 'string') throw new Error('Failed to obtain server address')
    baseUrl = `http://127.0.0.1:${addr.port}`
  })

  after(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
    // Cleanup test records
    await prisma.taxRate.deleteMany({ where: { companyId } }).catch(() => {})
    await prisma.company.deleteMany({ where: { id: companyId } }).catch(() => {})
  })

  test('GET /api/v1/settings/organization returns organization profile backed by PostgreSQL', async () => {
    const res = await fetch(`${baseUrl}/api/v1/settings/organization?companyId=${companyId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    assert.equal(res.status, 200)
    const json = await res.json()
    assert.equal(json.success, true)
    assert.equal(json.data.id, companyId)
    assert.equal(json.data.name, 'Initial Settings Test Co')
    assert.equal(json.data.legalName, 'Initial Legal Name Ltd')
    assert.equal(json.data.currency, 'INR')
  })

  test('PUT /api/v1/settings/organization updates all sections and persists to PostgreSQL', async () => {
    const updatePayload = {
      name: 'JewelOS Flagship Emporium',
      legalName: 'JewelOS Fine Jewels Private Limited',
      gstin: '27AAACB1234M1Z5',
      pan: 'AAACB1234M',
      registrationNumber: 'U36911MH2025PTC999888',
      addressLine1: '456, Jewellery Boulevard',
      addressLine2: 'Floor 2, Gold Souk',
      city: 'Mumbai',
      state: 'Maharashtra',
      pincode: '400002',
      country: 'India',
      phone: '+91 22 9988 7766',
      email: 'corporate@jewelos.com',
      website: 'https://jewelos.com',
      timezone: 'Asia/Kolkata',
      financialYearStart: '2026-04-01',
      currency: 'INR',
    }

    const res = await fetch(`${baseUrl}/api/v1/settings/organization?companyId=${companyId}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(updatePayload),
    })

    assert.equal(res.status, 200)
    const json = await res.json()
    assert.equal(json.success, true)
    assert.equal(json.data.name, 'JewelOS Flagship Emporium')
    assert.equal(json.data.legalName, 'JewelOS Fine Jewels Private Limited')
    assert.equal(json.data.gstin, '27AAACB1234M1Z5')
    assert.equal(json.data.pan, 'AAACB1234M')
    assert.equal(json.data.pincode, '400002')
    assert.equal(json.data.phone, '+91 22 9988 7766')
    assert.equal(json.data.email, 'corporate@jewelos.com')

    // Confirm direct PostgreSQL database persistence
    const inDb = await prisma.company.findUnique({ where: { id: companyId } })
    assert.ok(inDb)
    assert.equal(inDb.name, 'JewelOS Flagship Emporium')
    assert.equal(inDb.legalName, 'JewelOS Fine Jewels Private Limited')
    assert.equal(inDb.gstin, '27AAACB1234M1Z5')
    assert.equal(inDb.pan, 'AAACB1234M')
    assert.equal(inDb.registrationNumber, 'U36911MH2025PTC999888')
    assert.equal(inDb.addressLine1, '456, Jewellery Boulevard')
    assert.equal(inDb.pincode, '400002')
    assert.equal(inDb.phone, '+91 22 9988 7766')
    assert.equal(inDb.email, 'corporate@jewelos.com')
    assert.equal(inDb.website, 'https://jewelos.com')
  })

  test('PUT /api/v1/settings/organization rejects invalid email format', async () => {
    const invalidPayload = {
      name: 'Valid Name',
      email: 'not-an-email',
      financialYearStart: '2026-04-01',
    }

    const res = await fetch(`${baseUrl}/api/v1/settings/organization?companyId=${companyId}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(invalidPayload),
    })

    assert.equal(res.status, 400)
    const json = await res.json()
    assert.equal(json.code, 'INVALID_REQUEST')
  })

  test('PUT /api/v1/settings/organization rejects invalid Indian PIN code (<6 digits or letters)', async () => {
    const invalidPayload = {
      name: 'Valid Name',
      country: 'India',
      pincode: '4000', // only 4 digits
      financialYearStart: '2026-04-01',
    }

    const res = await fetch(`${baseUrl}/api/v1/settings/organization?companyId=${companyId}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(invalidPayload),
    })

    assert.equal(res.status, 400)
    const json = await res.json()
    assert.equal(json.code, 'INVALID_REQUEST')
  })

  test('PUT /api/v1/settings/organization rejects invalid GSTIN format', async () => {
    const invalidPayload = {
      name: 'Valid Name',
      gstin: 'INVALID123',
      financialYearStart: '2026-04-01',
    }

    const res = await fetch(`${baseUrl}/api/v1/settings/organization?companyId=${companyId}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(invalidPayload),
    })

    assert.equal(res.status, 400)
    const json = await res.json()
    assert.equal(json.code, 'INVALID_REQUEST')
  })

  test('GET & PUT /api/v1/settings/tax-rates persists and retrieves tax rates in PostgreSQL', async () => {
    const newRates = [
      { id: 'rate-3pct', name: 'Gold GST 3%', ratePercent: 3, hsnCode: '7113', isDefault: true },
      { id: 'rate-5pct', name: 'Making GST 5%', ratePercent: 5, hsnCode: '9988', isDefault: false },
    ]

    const putRes = await fetch(`${baseUrl}/api/v1/settings/tax-rates?companyId=${companyId}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ taxRates: newRates }),
    })

    assert.equal(putRes.status, 200)
    const putJson = await putRes.json()
    assert.equal(putJson.success, true)
    assert.equal(putJson.data.length, 2)

    // Verify GET retrieves the newly persisted rates
    const getRes = await fetch(`${baseUrl}/api/v1/settings/tax-rates?companyId=${companyId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    assert.equal(getRes.status, 200)
    const getJson = await getRes.json()
    assert.equal(getJson.success, true)
    assert.ok(getJson.data.some((r: any) => r.ratePercent === 3))
    assert.ok(getJson.data.some((r: any) => r.ratePercent === 5))
  })

  test('Authorization: unauthenticated requests receive 401 Unauthorized', async () => {
    const res = await fetch(`${baseUrl}/api/v1/settings/organization?companyId=${companyId}`)
    assert.equal(res.status, 401)
  })

  test('Authorization: user without settings permissions receives 403 Forbidden', async () => {
    const res = await fetch(`${baseUrl}/api/v1/settings/organization?companyId=${companyId}`, {
      headers: { Authorization: `Bearer ${unauthorizedToken}` },
    })
    assert.equal(res.status, 403)
  })
})
