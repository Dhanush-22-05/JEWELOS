import 'dotenv/config'
import http from 'node:http'
import { app } from '../app'
import { prisma } from '../lib/prisma'
import bcrypt from 'bcryptjs'
import assert from 'node:assert/strict'

const TEST_PASSWORD = 'TestPassword!2026'

async function runVerification() {
  console.log('=================================================================')
  console.log('   JEWELOS — COMPREHENSIVE LIVE E2E VERIFICATION RUNNER')
  console.log('=================================================================')

  const server = http.createServer(app)
  await new Promise<void>((resolve) => server.listen(0, resolve))
  const port = (server.address() as any).port
  const baseUrl = `http://localhost:${port}/api/v1`
  console.log(`Ephemeral API server active on: ${baseUrl}\n`)

  const companyId = 'cmur6n8zq0001yrhme2umaf3i' // JewelOS Jewellery ERP
  const mainBranchId = 'cmur6n96l0003yrhm1xkl1wuo' // Main Branch
  const tvmBranchId = 'cmvj76cut0001qb1v68ylrdrm' // Tiruvannamalai

  const testHashedPassword = await bcrypt.hash(TEST_PASSWORD, 10)

  // Track created test resources for deterministic cleanup
  const createdUserIds: string[] = []
  const createdTransferIds: string[] = []

  try {
    // Create an ephemeral test Owner under company & main branch
    const ownerRole = await prisma.role.findFirst({ where: { companyId, code: 'OWNER' } })
    const testOwnerUser = await prisma.user.create({
      data: {
        email: `owner.e2e.${Date.now()}@jewelos.test`,
        name: 'E2E Test Owner',
        password: testHashedPassword,
        role: 'OWNER',
        mustSetPassword: false,
        companyMemberships: {
          create: {
            companyId,
            roleId: ownerRole!.id,
          },
        },
        branchMemberships: {
          create: {
            companyId,
            branchId: mainBranchId,
            roleId: ownerRole!.id,
          },
        },
      },
    })
    createdUserIds.push(testOwnerUser.id)

    // Create an ephemeral test Branch Admin under Tiruvannamalai
    const adminRole = await prisma.role.findFirst({ where: { companyId, code: 'ADMIN' } })
    const testAdminUser = await prisma.user.create({
      data: {
        email: `admin.tvm.${Date.now()}@jewelos.test`,
        name: 'TVM Branch Admin',
        password: testHashedPassword,
        role: 'ADMIN',
        mustSetPassword: false,
        branchMemberships: {
          create: {
            companyId,
            branchId: tvmBranchId,
            roleId: adminRole!.id,
          },
        },
      },
    })
    createdUserIds.push(testAdminUser.id)

    // Create a temporary Branch Manager and a temporary Employee under Tiruvannamalai
    const managerRole = await prisma.role.findFirst({ where: { companyId, code: 'MANAGER' } })
    const employeeRole = await prisma.role.findFirst({ where: { companyId, code: 'EMPLOYEE' } })

    const testManagerUser = await prisma.user.create({
      data: {
        email: `manager.tvm.${Date.now()}@jewelos.test`,
        name: 'TVM Branch Manager',
        password: testHashedPassword,
        role: 'MANAGER',
        mustSetPassword: false,
        branchMemberships: {
          create: {
            companyId,
            branchId: tvmBranchId,
            roleId: managerRole!.id,
          },
        },
      },
    })
    createdUserIds.push(testManagerUser.id)

    const testEmployeeUser = await prisma.user.create({
      data: {
        email: `employee.tvm.${Date.now()}@jewelos.test`,
        name: 'TVM Branch Employee',
        password: testHashedPassword,
        role: 'EMPLOYEE',
        mustSetPassword: false,
        branchMemberships: {
          create: {
            companyId,
            branchId: tvmBranchId,
            roleId: employeeRole!.id,
          },
        },
      },
    })
    createdUserIds.push(testEmployeeUser.id)

    // ─────────────────────────────────────────────────────────────────────────
    // SECTION 1: AUTHENTICATION AND SESSION ISOLATION
    // ─────────────────────────────────────────────────────────────────────────
    console.log('[SECTION 1] Authentication and Session Isolation')

    // 1.1 Owner login
    const ownerLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testOwnerUser.email, password: TEST_PASSWORD }),
    })
    assert.equal(ownerLoginRes.status, 200, 'Owner login failed')
    const ownerData = await ownerLoginRes.json()
    assert.equal(ownerData.user.isOrgAdmin, true, 'Owner isOrgAdmin must be true')
    assert.equal(ownerData.user.role, 'OWNER')
    const ownerToken = ownerData.accessToken

    // 1.2 Branch Admin login
    const adminLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testAdminUser.email, password: TEST_PASSWORD }),
    })
    assert.equal(adminLoginRes.status, 200, 'Branch Admin login failed')
    const adminData = await adminLoginRes.json()
    assert.equal(adminData.user.isOrgAdmin, false, 'Branch Admin isOrgAdmin must be false')
    assert.equal(adminData.user.branchId, tvmBranchId, 'Branch Admin must be bound to Tiruvannamalai')
    const adminToken = adminData.accessToken

    // 1.3 Branch Manager login
    const managerLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testManagerUser.email, password: TEST_PASSWORD }),
    })
    assert.equal(managerLoginRes.status, 200, 'Branch Manager login failed')
    const managerData = await managerLoginRes.json()
    assert.equal(managerData.user.isOrgAdmin, false, 'Manager isOrgAdmin must be false')
    assert.equal(managerData.user.branchId, tvmBranchId, 'Manager must be bound to Tiruvannamalai')
    const managerToken = managerData.accessToken

    // 1.4 Employee login
    const employeeLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmployeeUser.email, password: TEST_PASSWORD }),
    })
    assert.equal(employeeLoginRes.status, 200, 'Employee login failed')
    const employeeData = await employeeLoginRes.json()
    assert.equal(employeeData.user.isOrgAdmin, false, 'Employee isOrgAdmin must be false')
    assert.equal(employeeData.user.branchId, tvmBranchId, 'Employee must be bound to Tiruvannamalai')
    const employeeToken = employeeData.accessToken

    // 1.5 Invalid credentials rejection
    const invalidLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testOwnerUser.email, password: 'WrongPassword123' }),
    })
    assert.equal(invalidLoginRes.status, 401, 'Invalid password must return 401')

    // 1.6 Malformed and unauthorized token rejection
    const unauthRes = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: 'Bearer invalid.token.value' },
    })
    assert.equal(unauthRes.status, 401, 'Malformed token must return 401')

    console.log('  ✔ All 4 roles authenticated cleanly with authoritative role, branch binding, and isOrgAdmin flags.')
    console.log('  ✔ Invalid credentials and unauthorized requests properly rejected with 401.')

    // ─────────────────────────────────────────────────────────────────────────
    // SECTION 2: GLOBAL BRANCH SWITCHING
    // ─────────────────────────────────────────────────────────────────────────
    console.log('\n[SECTION 2] Global Branch Switching')

    // 2.1 Owner retrieves authorized branches
    const ownerAuthRes = await fetch(`${baseUrl}/branches/authorized`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    })
    assert.equal(ownerAuthRes.status, 200)
    const ownerAuthData = await ownerAuthRes.json()
    assert.equal(ownerAuthData.data.isOrgAdmin, true)
    assert.ok(ownerAuthData.data.branches.length >= 2, 'Owner must see all active branches in the organization')
    const allOrgBranchIds = ownerAuthData.data.branches.map((b: any) => b.id)
    assert.ok(allOrgBranchIds.includes(mainBranchId), 'Owner authorized branches must include Main Branch')
    assert.ok(allOrgBranchIds.includes(tvmBranchId), 'Owner authorized branches must include Tiruvannamalai')

    // 2.2 Scoped Branch Admin retrieves authorized branches
    const adminAuthRes = await fetch(`${baseUrl}/branches/authorized`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    assert.equal(adminAuthRes.status, 200)
    const adminAuthData = await adminAuthRes.json()
    assert.equal(adminAuthData.data.isOrgAdmin, false)
    assert.equal(adminAuthData.data.branches.length, 1, 'Branch Admin must see only 1 assigned branch')
    assert.equal(adminAuthData.data.branches[0].id, tvmBranchId)

    // 2.3 Scoped Manager retrieves authorized branches
    const mgrAuthRes = await fetch(`${baseUrl}/branches/authorized`, {
      headers: { Authorization: `Bearer ${managerToken}` },
    })
    assert.equal(mgrAuthRes.status, 200)
    const mgrAuthData = await mgrAuthRes.json()
    assert.equal(mgrAuthData.data.isOrgAdmin, false)
    assert.equal(mgrAuthData.data.branches.length, 1)
    assert.equal(mgrAuthData.data.branches[0].id, tvmBranchId)

    // 2.4 Owner switches between branches successfully
    const ownerSwitchTvm = await fetch(`${baseUrl}/branches/switch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ branchId: tvmBranchId }),
    })
    assert.equal(ownerSwitchTvm.status, 200, 'Owner can switch to Tiruvannamalai')

    const ownerSwitchMain = await fetch(`${baseUrl}/branches/switch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ branchId: mainBranchId }),
    })
    assert.equal(ownerSwitchMain.status, 200, 'Owner can switch to Main Branch')

    // 2.5 Scoped users CANNOT switch to unauthorized branches
    const adminSwitchIllegal = await fetch(`${baseUrl}/branches/switch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ branchId: mainBranchId }),
    })
    assert.equal(adminSwitchIllegal.status, 403, 'Branch Admin cannot switch to unauthorized branch')

    const mgrSwitchIllegal = await fetch(`${baseUrl}/branches/switch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${managerToken}` },
      body: JSON.stringify({ branchId: mainBranchId }),
    })
    assert.equal(mgrSwitchIllegal.status, 403, 'Branch Manager cannot switch to unauthorized branch')

    // 2.6 Switching to inactive / non-existent branch rejected
    const switchNonexistent = await fetch(`${baseUrl}/branches/switch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({ branchId: 'non-existent-branch-id' }),
    })
    assert.equal(switchNonexistent.status, 400, 'Switching to non-existent branch must return 400')

    // 2.7 Verify Cache-Control headers
    assert.equal(ownerAuthRes.headers.get('cache-control'), 'no-store, no-cache, must-revalidate, proxy-revalidate')
    assert.equal(ownerSwitchTvm.headers.get('cache-control'), 'no-store, no-cache, must-revalidate, proxy-revalidate')

    console.log('  ✔ Org Owner accesses and switches across all organization branches.')
    console.log('  ✔ Branch Admin and Manager are strictly prevented from switching to unassigned branches.')
    console.log('  ✔ Cache-Control: no-store enforced on branch context endpoints.')

    // ─────────────────────────────────────────────────────────────────────────
    // SECTION 3: STOCK TRANSFER (HIGHEST PRIORITY)
    // ─────────────────────────────────────────────────────────────────────────
    console.log('\n[SECTION 3] Stock Transfer — Destination Dropdown & Workflow')

    // 3.1 Trace endpoint /inventory/transfers/eligible-branches for Branch Admin at Tiruvannamalai
    const tvmEligibleRes = await fetch(`${baseUrl}/inventory/transfers/eligible-branches?currentBranchId=${tvmBranchId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    assert.equal(tvmEligibleRes.status, 200, 'Eligible branches endpoint returned error')
    const tvmEligibleData = await tvmEligibleRes.json()
    console.log('  -> TVM eligible destination branches count:', tvmEligibleData.data.branches.length)
    console.log('  -> Sample destination branch:', tvmEligibleData.data.branches[0])

    assert.ok(tvmEligibleData.data.branches.length > 0, 'Destination branch dropdown must NOT be empty')
    const tvmEligibleIds = tvmEligibleData.data.branches.map((b: any) => b.id)
    assert.ok(tvmEligibleIds.includes(mainBranchId), 'Main Branch must be present in destination dropdown')
    assert.ok(!tvmEligibleIds.includes(tvmBranchId), 'Current branch (Tiruvannamalai) must be excluded')

    // Confirm names and codes are present for clean UI display
    for (const b of tvmEligibleData.data.branches) {
      assert.ok(b.id, 'Branch must have id')
      assert.ok(b.name, 'Branch must have name')
      assert.ok(b.code, 'Branch must have code')
      assert.equal(b.status, 'ACTIVE', 'Branch must be active')
    }

    // 3.2 Trace endpoint for Owner requesting from Main Branch
    const ownerEligibleRes = await fetch(`${baseUrl}/inventory/transfers/eligible-branches?currentBranchId=${mainBranchId}`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    })
    assert.equal(ownerEligibleRes.status, 200)
    const ownerEligibleData = await ownerEligibleRes.json()
    const ownerEligibleIds = ownerEligibleData.data.branches.map((b: any) => b.id)
    assert.ok(ownerEligibleIds.includes(tvmBranchId), 'Tiruvannamalai must be present in destination dropdown for Main Branch')
    assert.ok(!ownerEligibleIds.includes(mainBranchId), 'Main Branch must be excluded')

    // 3.3 Verify stock catalogue lookup for supplying branch (Tiruvannamalai has SKU-5742)
    const tvmStockRes = await fetch(`${baseUrl}/inventory?branchId=${tvmBranchId}`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    })
    assert.equal(tvmStockRes.status, 200)
    const tvmStockData = await tvmStockRes.json()
    const sku5742 = tvmStockData.data?.items?.find((i: any) => i.sku === 'SKU-5742')
    console.log('  -> Supplying branch catalogue verified: SKU-5742 present in stock =', Boolean(sku5742))

    // 3.4 Direct API: Scoped user attempting forged source branch is rejected with 403
    const forgedTransferRes = await fetch(`${baseUrl}/inventory/transfers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        transferType: 'INTER_BRANCH',
        sourceBranchId: mainBranchId, // Forged source!
        destBranchId: tvmBranchId,
        reason: 'Attempted forged transfer',
        items: [{ requestedSku: 'RING-01', quantity: 1, grossWeight: 5.0 }],
      }),
    })
    assert.equal(forgedTransferRes.status, 403, 'Forged source branch must return 403 Forbidden')

    // 3.5 Direct API: Direct dispatch on INTER_BRANCH is rejected with 400
    const directDispatchRes = await fetch(`${baseUrl}/inventory/transfers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        transferType: 'INTER_BRANCH',
        directDispatch: true,
        sourceBranchId: tvmBranchId,
        destBranchId: mainBranchId,
        reason: 'Illegal direct dispatch on inter-branch',
        items: [{ requestedSku: 'RING-01', quantity: 1, grossWeight: 5.0 }],
      }),
    })
    assert.equal(directDispatchRes.status, 400, 'Direct dispatch on INTER_BRANCH must return 400')

    // 3.6 Direct API: Self-transfer rejected with 400
    const selfTransferRes = await fetch(`${baseUrl}/inventory/transfers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        transferType: 'INTER_BRANCH',
        sourceBranchId: tvmBranchId,
        destBranchId: tvmBranchId,
        reason: 'Self-transfer attempt',
        items: [{ requestedSku: 'RING-01', quantity: 1, grossWeight: 5.0 }],
      }),
    })
    assert.equal(selfTransferRes.status, 400, 'Self-transfer must return 400')

    // 3.7 Direct API: Legitimate inter-branch request from TVM user to Main Branch
    const legitimateTransferRes = await fetch(`${baseUrl}/inventory/transfers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        transferType: 'INTER_BRANCH',
        sourceBranchId: tvmBranchId,
        destBranchId: mainBranchId,
        reason: 'Live E2E Verification Request',
        items: [{
          requestedSku: 'SKU-REQ-01',
          requestedName: 'Gold Necklace 22k',
          quantity: 2,
          grossWeight: 24.5,
          netWeight: 24.5,
          fineWeight: 22.44,
        }],
      }),
    })
    assert.equal(legitimateTransferRes.status, 201, 'Legitimate transfer request must return 201')
    const legitimateData = await legitimateTransferRes.json()
    assert.equal(legitimateData.data.status, 'REQUESTED')
    assert.equal(legitimateData.data.transferType, 'INTER_BRANCH')
    createdTransferIds.push(legitimateData.data.id)

    console.log('  ✔ Destination dropdown is reliably populated with active supplying branches.')
    console.log('  ✔ Current requesting branch is strictly excluded.')
    console.log('  ✔ Branch names and derived codes are included.')
    console.log('  ✔ Forged source branch returns 403 Forbidden.')
    console.log('  ✔ Direct dispatch and self-transfer rejected with 400 BadRequest.')
    console.log('  ✔ Legitimate inter-branch transfer request created successfully (201 Created).')

    // ─────────────────────────────────────────────────────────────────────────
    // SECTION 4: BACKEND SECURITY & DATA ISOLATION ACROSS MODULES
    // ─────────────────────────────────────────────────────────────────────────
    console.log('\n[SECTION 4] Backend Security and Data Isolation Audit')

    // 4.1 Warehouses
    const whScopedIllegal = await fetch(`${baseUrl}/warehouses?branchId=${mainBranchId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    assert.equal(whScopedIllegal.status, 403, 'Warehouses unauthorized branch query must throw 403')

    // 4.2 Inventory
    const invScopedIllegal = await fetch(`${baseUrl}/inventory?branchId=${mainBranchId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    assert.equal(invScopedIllegal.status, 403, 'Inventory unauthorized branch query must throw 403')

    // 4.3 Sales Invoices
    const salesScopedIllegal = await fetch(`${baseUrl}/sales/invoices?branchId=${mainBranchId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    assert.equal(salesScopedIllegal.status, 403, 'Sales invoices unauthorized branch query must throw 403')

    // 4.4 Sales Reports
    const repScopedIllegal = await fetch(`${baseUrl}/reports/sales/summary?branchId=${mainBranchId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    assert.equal(repScopedIllegal.status, 403, 'Sales reports unauthorized branch query must throw 403')

    // 4.5 Employees
    const empScopedIllegal = await fetch(`${baseUrl}/employees?branchId=${mainBranchId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
    assert.equal(empScopedIllegal.status, 403, 'Employees unauthorized branch query must throw 403')

    // 4.6 Forged x-branch-id header on Inventory
    const forgedHeaderRes = await fetch(`${baseUrl}/inventory`, {
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'x-branch-id': mainBranchId,
      },
    })
    assert.equal(forgedHeaderRes.status, 403, 'Forged x-branch-id on inventory must throw 403')

    console.log('  ✔ Warehouses, Inventory, Sales, Sales Reports, and Employees enforce branch RBAC server-side.')
    console.log('  ✔ Forged x-branch-id headers strictly rejected with 403 Forbidden.')

    console.log('\n=================================================================')
    console.log('   >>> ALL LIVE INTEGRATION CHECKS PASSED WITH ZERO ERRORS <<<')
    console.log('=================================================================')
  } finally {
    // Deterministic cleanup of test stock transfers
    for (const transferId of createdTransferIds) {
      await prisma.stockTransferItem.deleteMany({ where: { stockTransferId: transferId } }).catch(() => {})
      await prisma.stockTransfer.delete({ where: { id: transferId } }).catch(() => {})
    }

    // Deterministic cleanup of test users
    for (const userId of createdUserIds) {
      await prisma.userCompanyMembership.deleteMany({ where: { userId } }).catch(() => {})
      await prisma.userBranchMembership.deleteMany({ where: { userId } }).catch(() => {})
      await prisma.user.delete({ where: { id: userId } }).catch(() => {})
    }

    server.close()
    await prisma.$disconnect()
  }
}

runVerification().catch(err => {
  console.error('\n>>> LIVE VERIFICATION FAILED <<<', err)
  process.exit(1)
})
