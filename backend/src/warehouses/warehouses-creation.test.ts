import test from 'node:test'
import assert from 'node:assert/strict'
import { WarehousesController } from './warehouses.controller'
import { WarehousesRepository } from './warehouses.repository'
import { WarehousesService } from './warehouses.service'
import { ForbiddenError, BadRequestError } from '../common/errors/app-error'
import { StandardPermissions } from '../common/constants/permissions'
import type { AuthenticatedUser } from '../middleware/authorization'
import { prisma } from '../lib/prisma'

test('Warehouse Creation & Branch Integration Backend Suite', async (t) => {
  const company1 = 'comp-tenant-alpha'
  const company2 = 'comp-tenant-beta'
  const branch1A = 'branch-alpha-1'
  const branch1B = 'branch-alpha-2'
  const branch2A = 'branch-beta-1'

  let capturedCreatedDto: any = null
  const mockService: any = {
    create: async (dto: any) => {
      capturedCreatedDto = dto
      return { id: 'wh-created-1', ...dto }
    },
    update: async (id: string, dto: any) => ({ id, ...dto }),
    list: async () => [],
    getById: async (id: string) => ({ id, name: 'Vault' }),
  }

  const controller = new WarehousesController(mockService)

  await t.test('1. Valid warehouse creation with authorized branchId and default ACTIVE status', async () => {
    const branchUser: AuthenticatedUser = {
      id: 'usr-branch-mgr-1',
      grants: [
        {
          companyId: company1,
          branchId: branch1A,
          roleCode: 'BRANCH_MANAGER',
          permissions: [StandardPermissions.INVENTORY_CREATE],
        },
      ],
    }

    const req: any = {
      body: {
        name: 'New Diamond Safe',
        branchId: branch1A,
        address: '2nd Floor Vault',
        description: 'Certified diamonds locker',
      },
      id: 'req-create-1',
    }

    let responseData: any = null
    let responseStatus: number | null = null
    const res: any = {
      locals: { authenticatedUser: branchUser },
      status: (code: number) => {
        responseStatus = code
        return res
      },
      json: (payload: any) => {
        responseData = payload
        return res
      },
    }
    const next = (err?: any) => { if (err) throw err }

    await controller.create(req, res, next)

    assert.equal(responseStatus, 201)
    assert.ok(responseData?.success)
    assert.equal(capturedCreatedDto.name, 'New Diamond Safe')
    assert.equal(capturedCreatedDto.branchId, branch1A)
    assert.equal(capturedCreatedDto.companyId, company1)
    assert.equal(capturedCreatedDto.status, 'ACTIVE')
  })

  await t.test('2. Missing branchId rejection: rejects with BadRequestError', async () => {
    const branchUser: AuthenticatedUser = {
      id: 'usr-branch-mgr-1',
      grants: [
        {
          companyId: company1,
          branchId: branch1A,
          roleCode: 'BRANCH_MANAGER',
          permissions: [StandardPermissions.INVENTORY_CREATE],
        },
      ],
    }

    const req: any = {
      body: {
        name: 'Safe without branch',
      },
      id: 'req-create-no-branch',
    }
    const res: any = {
      locals: { authenticatedUser: branchUser },
      status: () => res,
      json: () => res,
    }
    let caughtErr: any = null
    const next = (err?: any) => { caughtErr = err }

    await controller.create(req, res, next)

    assert.ok(caughtErr instanceof BadRequestError)
    assert.match(caughtErr.message, /Branch ID is required/i)
  })

  await t.test('3. Unauthorized branch rejection: sub-branch user cannot create warehouse in another branch', async () => {
    const subBranchUser: AuthenticatedUser = {
      id: 'usr-subbranch-mgr',
      grants: [
        {
          companyId: company1,
          branchId: branch1A, // Only authorized for 1A
          roleCode: 'BRANCH_MANAGER',
          permissions: [StandardPermissions.INVENTORY_CREATE],
        },
      ],
    }

    const req: any = {
      body: {
        name: 'Unauthorized Warehouse',
        branchId: branch1B, // Attempting to create in 1B
      },
      id: 'req-create-unauth-branch',
    }
    const res: any = {
      locals: { authenticatedUser: subBranchUser },
      status: () => res,
      json: () => res,
    }
    let caughtErr: any = null
    const next = (err?: any) => { caughtErr = err }

    await controller.create(req, res, next)

    assert.ok(caughtErr instanceof ForbiddenError)
    assert.match(caughtErr.message, /You do not have permission to create warehouses in this branch/i)
  })

  await t.test('4. Cross-company branch rejection: user cannot target a foreign company', async () => {
    const adminUser: AuthenticatedUser = {
      id: 'usr-admin-comp1',
      grants: [
        {
          companyId: company1,
          roleCode: 'ADMIN',
          permissions: [StandardPermissions.INVENTORY_CREATE],
        },
      ],
    }

    const req: any = {
      body: {
        name: 'Foreign Company Warehouse',
        branchId: branch2A,
        companyId: company2, // Target different company
      },
      id: 'req-cross-company',
    }
    const res: any = {
      locals: { authenticatedUser: adminUser },
      status: () => res,
      json: () => res,
    }
    let caughtErr: any = null
    const next = (err?: any) => { caughtErr = err }

    await controller.create(req, res, next)

    assert.ok(caughtErr instanceof ForbiddenError)
    assert.match(caughtErr.message, /Cross-company violation/i)
  })

  await t.test('5. Unauthenticated request rejection: throws ForbiddenError', async () => {
    const req: any = { body: { name: 'Unauth Vault', branchId: branch1A }, id: 'req-no-auth' }
    const res: any = { locals: {}, status: () => res, json: () => res }
    let caughtErr: any = null
    const next = (err?: any) => { caughtErr = err }

    await controller.create(req, res, next)

    assert.ok(caughtErr instanceof ForbiddenError)
    assert.match(caughtErr.message, /Authentication required/i)
  })

  // ─────────────────────────────────────────────────────────────────────────────
  // LIVE POSTGRESQL DATABASE PERSISTENCE & DUPLICATE HANDLING TESTS
  // ─────────────────────────────────────────────────────────────────────────────
  await t.test('6. PostgreSQL Live Integration: warehouse creation, ACTIVE status, and duplicate idempotency', async () => {
    const repo = new WarehousesRepository()

    // Find or create test company
    let testCompany = await prisma.company.findFirst({
      where: { name: 'JewelOS Automated Test Company' },
    })
    if (!testCompany) {
      testCompany = await prisma.company.create({
        data: { name: 'JewelOS Automated Test Company' },
      })
    }

    // Find or create two test branches
    let testBranch1 = await prisma.branch.findFirst({
      where: { companyId: testCompany.id, name: 'Automated Test Branch 1' },
    })
    if (!testBranch1) {
      testBranch1 = await prisma.branch.create({
        data: {
          name: 'Automated Test Branch 1',
          companyId: testCompany.id,
          status: 'ACTIVE',
        },
      })
    }

    let testBranch2 = await prisma.branch.findFirst({
      where: { companyId: testCompany.id, name: 'Automated Test Branch 2' },
    })
    if (!testBranch2) {
      testBranch2 = await prisma.branch.create({
        data: {
          name: 'Automated Test Branch 2',
          companyId: testCompany.id,
          status: 'ACTIVE',
        },
      })
    }

    const uniqueWhName = `Automated Vault ${Date.now()}`
    let createdWhId = ''

    try {
      // 6a. Create warehouse in testBranch1
      const created = await repo.create({
        name: uniqueWhName,
        address: 'Floor 1 Room 101',
        description: 'Automated test warehouse',
        companyId: testCompany.id,
        branchId: testBranch1.id,
      })

      createdWhId = created.id
      assert.ok(created.id, 'Created warehouse must have an ID')
      assert.equal(created.name, uniqueWhName)
      assert.equal(created.branchId, testBranch1.id)
      assert.equal(created.companyId, testCompany.id)
      assert.equal(created.status, 'ACTIVE', 'Status must default to ACTIVE')

      // Verify row persisted in PostgreSQL directly via Prisma
      const dbRow = await prisma.warehouse.findUnique({
        where: { id: created.id },
      })
      assert.ok(dbRow, 'Record must exist in PostgreSQL')
      assert.equal(dbRow.name, uniqueWhName)
      assert.equal(dbRow.branchId, testBranch1.id)
      assert.equal(dbRow.status, 'ACTIVE')

      // 6b. Duplicate handling: creating same name in same branch should NOT duplicate row
      const duplicateAttempt = await repo.create({
        name: uniqueWhName,
        companyId: testCompany.id,
        branchId: testBranch1.id,
      })
      assert.equal(duplicateAttempt.id, created.id, 'Duplicate attempt returns existing warehouse ID')

      const count = await prisma.warehouse.count({
        where: {
          companyId: testCompany.id,
          branchId: testBranch1.id,
          name: uniqueWhName,
        },
      })
      assert.equal(count, 1, 'PostgreSQL row count must remain 1 (no duplicate row created)')

      // 6c. Existing warehouse records unaffected: warehouse in branch2 is independent
      const branch2Wh = await repo.create({
        name: `${uniqueWhName} - Branch 2`,
        companyId: testCompany.id,
        branchId: testBranch2.id,
      })
      assert.notEqual(branch2Wh.id, created.id)
      assert.equal(branch2Wh.branchId, testBranch2.id)

      // Ensure branch1 warehouse is unaffected
      const branch1Recheck = await prisma.warehouse.findUnique({
        where: { id: created.id },
      })
      assert.equal(branch1Recheck?.branchId, testBranch1.id)
      assert.equal(branch1Recheck?.name, uniqueWhName)

      // Clean up branch 2 warehouse
      await prisma.warehouse.delete({ where: { id: branch2Wh.id } })
    } finally {
      if (createdWhId) {
        try {
          await prisma.warehouse.delete({ where: { id: createdWhId } })
        } catch {}
      }
    }
  })
})
