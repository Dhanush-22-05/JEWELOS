import test from 'node:test'
import assert from 'node:assert/strict'
import { WarehousesController } from './warehouses.controller'
import { ForbiddenError } from '../common/errors/app-error'
import { StandardPermissions } from '../common/constants/permissions'
import type { AuthenticatedUser } from '../middleware/authorization'

test('Warehouse Scoping & Branch Authorization Suite', async (t) => {
  const company1 = 'comp-tenant-1'
  const company2 = 'comp-tenant-2'
  const branch1A = 'branch-1A'
  const branch1B = 'branch-1B'

  // Mock service capturing the scope where clause passed to it
  let capturedScope: any = null
  const mockService: any = {
    list: async (scope: any) => {
      capturedScope = scope
      return []
    },
    getById: async (id: string, scope: any) => {
      capturedScope = scope
      return { id, name: 'Vault 1' }
    },
  }

  const controller = new WarehousesController(mockService)

  await t.test('1. Branch user querying without branch filter includes branch warehouses and company-wide vaults within authorized company', async () => {
    const branchUser: AuthenticatedUser = {
      id: 'usr-branch-mgr',
      grants: [
        {
          companyId: company1,
          branchId: branch1A,
          roleCode: 'BRANCH_MANAGER',
          permissions: [StandardPermissions.INVENTORY_VIEW],
        },
      ],
    }

    const req: any = { query: {}, id: 'req-1' }
    const res: any = {
      locals: { authenticatedUser: branchUser },
      json: () => {},
    }
    const next = (err?: any) => { if (err) throw err }

    await controller.list(req, res, next)

    assert.ok(capturedScope?.OR, 'Scope must use OR array')
    assert.equal(capturedScope.OR.length, 2)
    // First term: their specific branch in company 1
    assert.deepEqual(capturedScope.OR[0], { companyId: company1, branchId: branch1A })
    // Second term: company-wide warehouses in company 1 only
    assert.deepEqual(capturedScope.OR[1], { companyId: company1, branchId: null })
  })

  await t.test('2. Branch user querying WITH explicit authorized branch filter strictly scopes to that branch and excludes company-wide vaults', async () => {
    const branchUser: AuthenticatedUser = {
      id: 'usr-branch-mgr',
      grants: [
        {
          companyId: company1,
          branchId: branch1A,
          roleCode: 'BRANCH_MANAGER',
          permissions: [StandardPermissions.INVENTORY_VIEW],
        },
      ],
    }

    const req: any = { query: { branchId: branch1A }, id: 'req-2' }
    const res: any = {
      locals: { authenticatedUser: branchUser },
      json: () => {},
    }
    const next = (err?: any) => { if (err) throw err }

    await controller.list(req, res, next)

    assert.ok(capturedScope?.OR)
    assert.equal(capturedScope.OR.length, 1)
    // Strictly limited to branch1A
    assert.deepEqual(capturedScope.OR[0], { companyId: company1, branchId: branch1A })
  })

  await t.test('3. Branch user attempting to query an unauthorized branch throws ForbiddenError', async () => {
    const branchUser: AuthenticatedUser = {
      id: 'usr-branch-mgr',
      grants: [
        {
          companyId: company1,
          branchId: branch1A,
          roleCode: 'BRANCH_MANAGER',
          permissions: [StandardPermissions.INVENTORY_VIEW],
        },
      ],
    }

    const req: any = { query: { branchId: branch1B }, id: 'req-3' } // Branch 1B is not in user grants
    const res: any = {
      locals: { authenticatedUser: branchUser },
      json: () => {},
    }
    let caughtErr: any = null
    const next = (err?: any) => { caughtErr = err }

    await controller.list(req, res, next)

    assert.ok(caughtErr instanceof ForbiddenError)
    assert.match(caughtErr.message, /You do not have permission to access warehouses in this scope/i)
  })

  await t.test('4. Cross-company protection: never exposes warehouses belonging to another company', async () => {
    const tenant2Admin: AuthenticatedUser = {
      id: 'usr-tenant2',
      grants: [
        {
          companyId: company2,
          roleCode: 'ADMIN',
          permissions: [StandardPermissions.INVENTORY_VIEW],
        },
      ],
    }

    const req: any = { query: {}, id: 'req-4' }
    const res: any = {
      locals: { authenticatedUser: tenant2Admin },
      json: () => {},
    }
    const next = (err?: any) => { if (err) throw err }

    await controller.list(req, res, next)

    assert.ok(capturedScope?.OR)
    // Every OR term must strictly belong to company2
    for (const term of capturedScope.OR) {
      assert.equal(term.companyId, company2)
      assert.notEqual(term.companyId, company1)
    }

    // Also verify owner querying explicit company2
    const ownerUser: AuthenticatedUser = {
      id: 'usr-owner',
      grants: [
        {
          companyId: company2,
          roleCode: 'OWNER',
          permissions: [StandardPermissions.INVENTORY_VIEW],
        },
      ],
    }

    const reqOwner: any = { query: { companyId: company2 }, id: 'req-5' }
    const resOwner: any = {
      locals: { authenticatedUser: ownerUser },
      json: () => {},
    }
    await controller.list(reqOwner, resOwner, next)
    assert.ok(capturedScope?.OR)
    for (const term of capturedScope.OR) {
      assert.equal(term.companyId, company2)
      assert.notEqual(term.companyId, company1)
    }
  })

  await t.test('5. Global Owner querying without any query parameters normalizes to owner companyId and never generates empty OR terms', async () => {
    const ownerUser: AuthenticatedUser = {
      id: 'usr-owner-global',
      grants: [
        {
          companyId: company1,
          roleCode: 'OWNER',
          permissions: [StandardPermissions.INVENTORY_VIEW],
        },
      ],
    }

    const req: any = { query: {}, id: 'req-6' }
    const res: any = {
      locals: { authenticatedUser: ownerUser },
      json: () => {},
    }
    const next = (err?: any) => { if (err) throw err }
    await controller.list(req, res, next)

    assert.ok(capturedScope?.OR, 'capturedScope must have OR')
    assert.equal(capturedScope.OR.length, 1)
    assert.deepEqual(capturedScope.OR[0], { companyId: company1 })
    assert.notDeepEqual(capturedScope.OR[0], {}, 'Must never return empty term {}')
  })
})
