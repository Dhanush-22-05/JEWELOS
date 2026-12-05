import assert from 'node:assert/strict'
import test, { describe, beforeEach } from 'node:test'
import {
  isOrganizationAdmin,
  isMainBranchUser,
  canUserSwitchBranches,
  isUserAuthorizedForBranch,
  getUserAuthorizedBranchIds,
  extractRequestedBranchId,
  enforceBranchAuthorization,
  requirePermission,
  AuthenticatedUser,
} from '../middleware/authorization'
import { BranchesController } from './branches.controller'
import { BranchesService } from './branches.service'
import { ForbiddenError, BadRequestError } from '../common/errors/app-error'

describe('JewelOS — Branch Switching & Role-Based Access Control Suite', () => {
  describe('Authorization Helpers', () => {
    const orgOwnerUser: AuthenticatedUser = {
      id: 'user-owner-1',
      grants: [
        {
          companyId: 'comp-1',
          roleCode: 'OWNER',
          permissions: ['branches:read', 'branches:create', 'inventory:read'],
        },
      ],
    }

    const orgAdminUser: AuthenticatedUser = {
      id: 'user-admin-1',
      grants: [
        {
          companyId: 'comp-1',
          roleCode: 'ADMIN',
          permissions: ['branches:read', 'branches:create', 'inventory:read'],
        },
      ],
    }

    const branchAdminUser: AuthenticatedUser = {
      id: 'user-br-admin-1',
      grants: [
        {
          companyId: 'comp-1',
          branchId: 'branch-bandra',
          roleCode: 'ADMIN',
          permissions: ['branches:read', 'inventory:read'],
        },
      ],
    }

    const multiBranchManager: AuthenticatedUser = {
      id: 'user-manager-1',
      grants: [
        {
          companyId: 'comp-1',
          branchId: 'branch-bandra',
          roleCode: 'MANAGER',
          permissions: ['inventory:read'],
        },
        {
          companyId: 'comp-1',
          branchId: 'branch-andheri',
          roleCode: 'MANAGER',
          permissions: ['inventory:read'],
        },
      ],
    }

    const unassignedEmployee: AuthenticatedUser = {
      id: 'user-emp-1',
      grants: [],
    }

    test('isOrganizationAdmin returns true for company-wide OWNER and ADMIN', () => {
      assert.equal(isOrganizationAdmin(orgOwnerUser), true)
      assert.equal(isOrganizationAdmin(orgAdminUser), true)
    })

    test('isOrganizationAdmin returns false for branch-scoped admins and managers', () => {
      assert.equal(isOrganizationAdmin(branchAdminUser), false)
      assert.equal(isOrganizationAdmin(multiBranchManager), false)
      assert.equal(isOrganizationAdmin(unassignedEmployee), false)
    })

    test('isUserAuthorizedForBranch permits Org Admin to access any branch', () => {
      assert.equal(isUserAuthorizedForBranch(orgOwnerUser, 'branch-bandra'), true)
      assert.equal(isUserAuthorizedForBranch(orgOwnerUser, 'branch-andheri'), true)
      assert.equal(isUserAuthorizedForBranch(orgAdminUser, 'branch-random'), true)
    })

    test('isUserAuthorizedForBranch restricts scoped users to assigned branches', () => {
      assert.equal(isUserAuthorizedForBranch(branchAdminUser, 'branch-bandra'), true)
      assert.equal(isUserAuthorizedForBranch(branchAdminUser, 'branch-andheri'), false)

      assert.equal(isUserAuthorizedForBranch(multiBranchManager, 'branch-bandra'), true)
      assert.equal(isUserAuthorizedForBranch(multiBranchManager, 'branch-andheri'), true)
      assert.equal(isUserAuthorizedForBranch(multiBranchManager, 'branch-goregaon'), false)
    })

    test('getUserAuthorizedBranchIds extracts list of assigned branch IDs', () => {
      assert.deepEqual(getUserAuthorizedBranchIds(multiBranchManager), [
        'branch-bandra',
        'branch-andheri',
      ])
      assert.deepEqual(getUserAuthorizedBranchIds(branchAdminUser), ['branch-bandra'])
      assert.deepEqual(getUserAuthorizedBranchIds(unassignedEmployee), [])
    })

    test('extractRequestedBranchId parses branchId from query or x-branch-id header', () => {
      assert.equal(
        extractRequestedBranchId({ query: { branchId: '  branch-123  ' } }),
        'branch-123',
      )
      assert.equal(
        extractRequestedBranchId({ headers: { 'x-branch-id': 'branch-456' } }),
        'branch-456',
      )
      // Query takes precedence over header if both present
      assert.equal(
        extractRequestedBranchId({
          query: { branchId: 'branch-query' },
          headers: { 'x-branch-id': 'branch-header' },
        }),
        'branch-query',
      )
      // Safely handles undefined or empty
      assert.equal(extractRequestedBranchId({}), undefined)
      assert.equal(extractRequestedBranchId({ query: {} }), undefined)
      assert.equal(extractRequestedBranchId({ headers: {} }), undefined)
    })
  })

  describe('BranchesController Authorized Branches & Switching', () => {
    let mockService: any
    let controller: BranchesController

    const mockBranches = [
      { id: 'branch-1', name: 'Main Showroom', code: 'MS', status: 'ACTIVE', companyId: 'comp-1' },
      { id: 'branch-2', name: 'Bandra Store', code: 'BS', status: 'ACTIVE', companyId: 'comp-1' },
      { id: 'branch-3', name: 'Andheri Outlet', code: 'AO', status: 'INACTIVE', companyId: 'comp-1' },
      { id: 'branch-other', name: 'Other Corp Branch', code: 'OCB', status: 'ACTIVE', companyId: 'comp-2' },
    ]

    beforeEach(() => {
      mockService = {
        list: async (criteria: any) => {
          return mockBranches.filter((b) => {
            if (criteria.companyId && b.companyId !== criteria.companyId) return false
            if (criteria.status && b.status !== criteria.status) return false
            if (criteria.id?.in && !criteria.id.in.includes(b.id)) return false
            return true
          })
        },
        getById: async (id: string) => {
          const found = mockBranches.find((b) => b.id === id)
          if (!found) throw new Error('Not found')
          return found
        },
      }
      controller = new BranchesController(mockService as unknown as BranchesService)
    })

    test('getAuthorizedBranches returns all active branches in company for Org Admin', async () => {
      const req: any = { query: {}, headers: {} }
      let jsonResult: any = null
      const res: any = {
        locals: {
          authenticatedUser: {
            id: 'owner-1',
            grants: [{ companyId: 'comp-1', roleCode: 'OWNER', permissions: ['branches:view'] }],
          },
        },
        json: (val: any) => {
          jsonResult = val
        },
      }

      await controller.getAuthorizedBranches(req, res, (err) => {
        if (err) throw err
      })

      assert.ok(jsonResult)
      assert.equal(jsonResult.success, true)
      assert.equal(jsonResult.data.isOrgAdmin, true)
      assert.equal(jsonResult.data.primaryCompanyId, 'comp-1')
      // Only active branches in comp-1: branch-1 and branch-2 (branch-3 is inactive, branch-other is comp-2)
      assert.equal(jsonResult.data.branches.length, 2)
      assert.equal(jsonResult.data.branches[0].id, 'branch-1')
      assert.equal(jsonResult.data.branches[1].id, 'branch-2')
      assert.equal(jsonResult.data.defaultBranchId, 'branch-1')
    })

    test('getAuthorizedBranches returns only explicitly assigned active branches for scoped users', async () => {
      const req: any = { query: {}, headers: {} }
      let jsonResult: any = null
      const res: any = {
        locals: {
          authenticatedUser: {
            id: 'manager-1',
            grants: [
              { companyId: 'comp-1', branchId: 'branch-2', roleCode: 'MANAGER', permissions: ['branches:view'] },
              { companyId: 'comp-1', branchId: 'branch-3', roleCode: 'MANAGER', permissions: ['branches:view'] },
            ],
          },
        },
        json: (val: any) => {
          jsonResult = val
        },
      }

      await controller.getAuthorizedBranches(req, res, (err) => {
        if (err) throw err
      })

      assert.ok(jsonResult)
      assert.equal(jsonResult.data.isOrgAdmin, false)
      // Assigned branch-2 and branch-3, but branch-3 is INACTIVE, so only branch-2 is returned
      assert.equal(jsonResult.data.branches.length, 1)
      assert.equal(jsonResult.data.branches[0].id, 'branch-2')
      assert.equal(jsonResult.data.defaultBranchId, 'branch-2')
    })

    test('getAuthorizedBranches returns empty list when user has no assigned branches', async () => {
      const req: any = { query: {}, headers: {} }
      let jsonResult: any = null
      const res: any = {
        locals: {
          authenticatedUser: {
            id: 'emp-unassigned',
            grants: [],
          },
        },
        json: (val: any) => {
          jsonResult = val
        },
      }

      await controller.getAuthorizedBranches(req, res, (err) => {
        if (err) throw err
      })

      assert.ok(jsonResult)
      assert.equal(jsonResult.data.isOrgAdmin, false)
      assert.equal(jsonResult.data.branches.length, 0)
      assert.equal(jsonResult.data.defaultBranchId, null)
    })

    test('switchBranch succeeds for Org Admin switching to active branch in same company', async () => {
      const req: any = { body: { branchId: 'branch-2' }, headers: {} }
      let jsonResult: any = null
      const res: any = {
        locals: {
          authenticatedUser: {
            id: 'owner-1',
            grants: [{ companyId: 'comp-1', roleCode: 'OWNER', permissions: ['branches:view'] }],
          },
        },
        json: (val: any) => {
          jsonResult = val
        },
      }

      await controller.switchBranch(req, res, (err) => {
        if (err) throw err
      })

      assert.ok(jsonResult)
      assert.equal(jsonResult.success, true)
      assert.equal(jsonResult.data.branchId, 'branch-2')
      assert.equal(jsonResult.data.branchName, 'Bandra Store')
    })

    test('switchBranch rejects switching to inactive branch with BadRequestError', async () => {
      const req: any = { body: { branchId: 'branch-3' }, headers: {} }
      let errorThrown: any = null
      const res: any = {
        locals: {
          authenticatedUser: {
            id: 'owner-1',
            grants: [{ companyId: 'comp-1', roleCode: 'OWNER', permissions: ['branches:view'] }],
          },
        },
        json: () => {},
      }

      await controller.switchBranch(req, res, (err) => {
        errorThrown = err
      })

      assert.ok(errorThrown instanceof BadRequestError)
      assert.match(errorThrown.message, /inactive or does not exist/i)
    })

    test('switchBranch rejects non-admin switching to unassigned branch with ForbiddenError', async () => {
      const req: any = { body: { branchId: 'branch-1' }, headers: {} }
      let errorThrown: any = null
      const res: any = {
        locals: {
          authenticatedUser: {
            id: 'manager-1',
            grants: [
              { companyId: 'comp-1', branchId: 'branch-2', roleCode: 'MANAGER', permissions: ['branches:view'] },
            ],
          },
        },
        json: () => {},
      }

      await controller.switchBranch(req, res, (err) => {
        errorThrown = err
      })

      assert.ok(errorThrown instanceof ForbiddenError)
      assert.match(errorThrown.message, /do not have authorization to access branch/i)
    })

    test('switchBranch rejects switching to branch of different company with ForbiddenError', async () => {
      const req: any = { body: { branchId: 'branch-other' }, headers: {} }
      let errorThrown: any = null
      const res: any = {
        locals: {
          authenticatedUser: {
            id: 'owner-comp1',
            grants: [{ companyId: 'comp-1', roleCode: 'OWNER', permissions: ['branches:view'] }],
          },
        },
        json: () => {},
      }

      await controller.switchBranch(req, res, (err) => {
        errorThrown = err
      })

      assert.ok(errorThrown instanceof ForbiddenError)
      assert.match(errorThrown.message, /belonging to another organization/i)
    })
  })

  describe('Cross-Branch & Cross-Tenant Server-Side Enforcement Across Modules', () => {
    const branch1User: AuthenticatedUser = {
      id: 'user-b1-only',
      grants: [
        {
          companyId: 'comp-1',
          branchId: 'branch-1',
          roleCode: 'MANAGER',
          permissions: [
            'warehouses:view',
            'inventory:view',
            'inventory:transfer',
            'inventory:approve',
            'sales:view',
            'purchases:view',
            'users:view',
          ],
        },
      ],
    }

    const orgAdminUser: AuthenticatedUser = {
      id: 'user-org-admin',
      grants: [
        {
          companyId: 'comp-1',
          roleCode: 'ADMIN',
          permissions: [
            'warehouses:view',
            'inventory:view',
            'inventory:transfer',
            'inventory:approve',
            'sales:view',
            'purchases:view',
            'users:view',
          ],
        },
      ],
    }

    test('Warehouses: Scoped user with forged x-branch-id throws ForbiddenError', async () => {
      const { WarehousesController } = await import('../warehouses/warehouses.controller.js')
      const whController = new WarehousesController({} as any)
      const req: any = {
        query: {},
        headers: { 'x-branch-id': 'branch-2-unauthorized' },
      }
      let thrown: any = null
      const res: any = {
        locals: { authenticatedUser: branch1User },
      }

      await whController.list(req, res, (err: any) => {
        thrown = err
      })

      assert.ok(thrown instanceof ForbiddenError)
      assert.match(thrown.message, /permission to access warehouses in this scope/i)
    })

    test('Warehouses: Org Admin querying with x-branch-id strictly binds companyId and branchId', async () => {
      const { WarehousesController } = await import('../warehouses/warehouses.controller.js')
      let capturedScope: any = null
      const mockService: any = {
        list: async (scope: any) => {
          capturedScope = scope
          return []
        },
      }
      const whController = new WarehousesController(mockService)
      const req: any = {
        query: {},
        headers: { 'x-branch-id': 'branch-2' },
      }
      const res: any = {
        locals: { authenticatedUser: orgAdminUser },
        json: () => {},
      }

      await whController.list(req, res, (err: any) => {
        if (err) throw err
      })

      assert.ok(capturedScope)
      assert.ok(capturedScope.OR)
      assert.equal(capturedScope.OR[0].companyId, 'comp-1')
      assert.equal(capturedScope.OR[0].branchId, 'branch-2')
    })

    test('Inventory: Scoped user with forged x-branch-id throws ForbiddenError', async () => {
      const { InventoryController } = await import('../inventory/inventory.controller.js')
      const invController = new InventoryController({} as any)
      const req: any = {
        query: {},
        headers: { 'x-branch-id': 'branch-forged-999' },
      }
      let thrown: any = null
      const res: any = {
        locals: { authenticatedUser: branch1User },
      }

      await invController.list(req, res, (err: any) => {
        thrown = err
      })

      assert.ok(thrown instanceof ForbiddenError)
      assert.match(thrown.message, /permission to access inventory in this scope/i)
    })

    test('Sales: Scoped user with unauthorized branch throws ForbiddenError', async () => {
      const { SalesController } = await import('../sales/sales.controller.js')
      const salesController = new SalesController({} as any)
      const req: any = {
        query: {},
        headers: { 'x-branch-id': 'branch-2-unauthorized' },
      }
      let thrown: any = null
      const res: any = {
        locals: { authenticatedUser: branch1User },
      }

      await salesController.listInvoices(req, res, (err: any) => {
        thrown = err
      })

      assert.ok(thrown instanceof ForbiddenError)
      assert.match(thrown.message, /permission to access sales data in this scope/i)
    })

    test('Sales Reports: Scoped user requesting unauthorized branch throws ForbiddenError', async () => {
      const { SalesReportsController } = await import('../sales/sales.reports.controller.js')
      const reportsController = new SalesReportsController({} as any)
      const req: any = {
        query: {},
        headers: { 'x-branch-id': 'branch-2-unauthorized' },
      }
      let thrown: any = null
      const res: any = {
        locals: { authenticatedUser: branch1User },
      }

      await reportsController.getSalesSummary(req, res, (err: any) => {
        thrown = err
      })

      assert.ok(thrown instanceof ForbiddenError)
      assert.match(thrown.message, /permission to access sales reports in this scope/i)
    })

    test('Purchases: Scoped user requesting unauthorized branch throws ForbiddenError', async () => {
      const { PurchasesController } = await import('../purchases/purchases.controller.js')
      const purchasesController = new PurchasesController({} as any)
      const req: any = {
        query: {},
        headers: { 'x-branch-id': 'branch-2-unauthorized' },
      }
      let thrown: any = null
      const res: any = {
        locals: { authenticatedUser: branch1User },
      }

      await purchasesController.listRequests(req, res, (err: any) => {
        thrown = err
      })

      assert.ok(thrown instanceof ForbiddenError)
      assert.match(thrown.message, /permission to access purchase data in this scope/i)
    })

    test('Employees: Scoped user querying employees of another branch throws ForbiddenError', async () => {
      const { EmployeesController } = await import('../employees/employees.controller.js')
      const employeesController = new EmployeesController({} as any)
      const req: any = {
        query: {},
        headers: { 'x-branch-id': 'branch-2-unauthorized' },
      }
      let thrown: any = null
      const res: any = {
        locals: { authenticatedUser: branch1User },
      }

      await employeesController.list(req, res, (err: any) => {
        thrown = err
      })

      assert.ok(thrown instanceof ForbiddenError)
      assert.match(thrown.message, /permission to access employees in this scope/i)
    })
  })

  describe('Stock Transfers Multi-Branch RBAC & Cross-Branch Isolation', () => {
    const branch1User: AuthenticatedUser = {
      id: 'user-branch-1',
      grants: [
        {
          companyId: 'comp-1',
          branchId: 'branch-1',
          roleCode: 'MANAGER',
          permissions: ['inventory:transfer', 'inventory:approve', 'inventory:view'],
        },
      ],
    }

    const branch2User: AuthenticatedUser = {
      id: 'user-branch-2',
      grants: [
        {
          companyId: 'comp-1',
          branchId: 'branch-2',
          roleCode: 'MANAGER',
          permissions: ['inventory:transfer', 'inventory:approve', 'inventory:view'],
        },
      ],
    }

    const branch3User: AuthenticatedUser = {
      id: 'user-branch-3',
      grants: [
        {
          companyId: 'comp-1',
          branchId: 'branch-3',
          roleCode: 'MANAGER',
          permissions: ['inventory:transfer', 'inventory:approve', 'inventory:view'],
        },
      ],
    }

    const interBranchTransfer = {
      id: 'trf-inter-1',
      companyId: 'comp-1',
      transferType: 'INTER_BRANCH',
      sourceBranchId: 'branch-1', // Requesting branch
      destBranchId: 'branch-2',   // Supplying branch
    }

    test('Inter-Branch: Supplying branch (branch-2 / destBranchId / Sender) has permission to approve, reject, allocate, readyForDispatch, and dispatch', async () => {
      const { InventoryController } = await import('../inventory/inventory.controller.js')
      const inv = new InventoryController({} as any)
      const perms = (inv as any).transferActionPermissions(branch2User, interBranchTransfer)

      assert.equal(perms.approve, true)
      assert.equal(perms.reject, true)
      assert.equal(perms.allocate, true)
      assert.equal(perms.readyForDispatch, true)
      assert.equal(perms.dispatch, true)
      assert.equal(perms.receive, false)
      assert.equal(perms.cancel, false)
    })

    test('Inter-Branch: Requesting branch (branch-1 / sourceBranchId / Receiver) has permission to cancel and receive', async () => {
      const { InventoryController } = await import('../inventory/inventory.controller.js')
      const inv = new InventoryController({} as any)
      const perms = (inv as any).transferActionPermissions(branch1User, interBranchTransfer)

      assert.equal(perms.cancel, true)
      assert.equal(perms.receive, true)
      assert.equal(perms.approve, false)
      assert.equal(perms.reject, false)
      assert.equal(perms.allocate, false)
      assert.equal(perms.readyForDispatch, false)
      assert.equal(perms.dispatch, false)
    })

    test('Inter-Branch: Third-party branch (branch-3) has ZERO permissions on transfer', async () => {
      const { InventoryController } = await import('../inventory/inventory.controller.js')
      const inv = new InventoryController({} as any)
      const perms = (inv as any).transferActionPermissions(branch3User, interBranchTransfer)

      assert.equal(perms.approve, false)
      assert.equal(perms.reject, false)
      assert.equal(perms.allocate, false)
      assert.equal(perms.readyForDispatch, false)
      assert.equal(perms.cancel, false)
      assert.equal(perms.dispatch, false)
      assert.equal(perms.receive, false)
    })

    test('Inter-Branch: Owner in Requesting branch context (branch-1 / Receiver) has cancel and receive only (no approve or reject)', async () => {
      const { InventoryController } = await import('../inventory/inventory.controller.js')
      const inv = new InventoryController({} as any)
      const ownerUser: AuthenticatedUser = {
        id: 'owner-1',
        grants: [
          {
            companyId: 'comp-1',
            roleCode: 'OWNER',
            permissions: ['inventory:transfer', 'inventory:approve', 'inventory:view'],
          },
        ],
      }
      const perms = (inv as any).transferActionPermissions(ownerUser, interBranchTransfer, 'branch-1')

      assert.equal(perms.approve, false, 'Receiver side must not have approve/accept permission')
      assert.equal(perms.reject, false, 'Receiver side must not have reject permission')
      assert.equal(perms.allocate, false)
      assert.equal(perms.dispatch, false)
      assert.equal(perms.cancel, true)
      assert.equal(perms.receive, true)
    })

    test('Inter-Branch: Owner in Supplying branch context (branch-2 / Sender) has approve, reject, allocate, dispatch (no cancel or receive)', async () => {
      const { InventoryController } = await import('../inventory/inventory.controller.js')
      const inv = new InventoryController({} as any)
      const ownerUser: AuthenticatedUser = {
        id: 'owner-1',
        grants: [
          {
            companyId: 'comp-1',
            roleCode: 'OWNER',
            permissions: ['inventory:transfer', 'inventory:approve', 'inventory:view'],
          },
        ],
      }
      const perms = (inv as any).transferActionPermissions(ownerUser, interBranchTransfer, 'branch-2')

      assert.equal(perms.approve, true, 'Sender side must have approve/accept permission')
      assert.equal(perms.reject, true, 'Sender side must have reject permission')
      assert.equal(perms.allocate, true)
      assert.equal(perms.dispatch, true)
      assert.equal(perms.cancel, false, 'Sender side cannot cancel the request')
      assert.equal(perms.receive, false, 'Sender side cannot receive its own dispatched stock')
    })

    describe('Inter-Branch Controller Endpoint Enforcement (Accept, Reject, Cancel)', () => {
      const interBranchTransferRecord = {
        id: 'trf-inter-1',
        transferNumber: 'TRF-INTER-1',
        companyId: 'comp-1',
        transferType: 'INTER_BRANCH',
        sourceBranchId: 'branch-1', // Requesting store (Receiver)
        destBranchId: 'branch-2',   // Supplying store (Sender)
        status: 'REQUESTED',
      }

      const mockService = {
        getTransfer: async () => ({ ...interBranchTransferRecord }),
        approveTransfer: async () => ({ ...interBranchTransferRecord, status: 'APPROVED' }),
        rejectTransfer: async (_id: string, _uid: string, reason: string) => ({ ...interBranchTransferRecord, status: 'REJECTED', rejectionReason: reason }),
        cancelTransferWithReason: async (_id: string, _uid: string, reason: string) => ({ ...interBranchTransferRecord, status: 'CANCELLED', cancellationReason: reason }),
      }

      const createReqRes = (user: AuthenticatedUser, branchHeader?: string, body: any = {}) => {
        let capturedError: any = null
        let jsonResult: any = null
        const req: any = {
          params: { id: 'trf-inter-1' },
          headers: branchHeader ? { 'x-branch-id': branchHeader } : {},
          query: {},
          body,
          id: 'req-1',
        }
        const res: any = {
          locals: { authenticatedUser: user },
          json: (data: any) => { jsonResult = data },
        }
        const next = (err?: any) => { if (err) capturedError = err }
        return { req, res, next, getError: () => capturedError, getResult: () => jsonResult }
      }

      test('1. Receiver attempts to accept: denied (ForbiddenError)', async () => {
        const { InventoryController } = await import('../inventory/inventory.controller.js')
        const controller = new InventoryController(mockService as any, {} as any)
        const { req, res, next, getError } = createReqRes(branch1User, 'branch-1')
        await controller.approveTransfer(req, res, next)
        const err = getError()
        assert.ok(err, 'Expected error to be thrown')
        assert.equal(err.statusCode || err.status, 403)
      })

      test('2. Receiver attempts to reject: denied (ForbiddenError)', async () => {
        const { InventoryController } = await import('../inventory/inventory.controller.js')
        const controller = new InventoryController(mockService as any, {} as any)
        const { req, res, next, getError } = createReqRes(branch1User, 'branch-1', { reason: 'Rejecting as receiver' })
        await controller.rejectTransfer(req, res, next)
        const err = getError()
        assert.ok(err, 'Expected error to be thrown')
        assert.equal(err.statusCode || err.status, 403)
      })

      test('3. Receiver cancels an eligible pending request: allowed (succeeds)', async () => {
        const { InventoryController } = await import('../inventory/inventory.controller.js')
        const controller = new InventoryController(mockService as any, {} as any)
        const { req, res, next, getError, getResult } = createReqRes(branch1User, 'branch-1', { reason: 'No longer required' })
        await controller.cancelTransfer(req, res, next)
        assert.equal(getError(), null)
        assert.ok(getResult()?.data)
        assert.equal(getResult()?.data.status, 'CANCELLED')
      })

      test('4. Sender accepts an eligible pending request: allowed (succeeds)', async () => {
        const { InventoryController } = await import('../inventory/inventory.controller.js')
        const controller = new InventoryController(mockService as any, {} as any)
        const { req, res, next, getError, getResult } = createReqRes(branch2User, 'branch-2', {})
        await controller.approveTransfer(req, res, next)
        assert.equal(getError(), null)
        assert.ok(getResult()?.data)
        assert.equal(getResult()?.data.status, 'APPROVED')
      })

      test('5. Sender rejects an eligible pending request: allowed (succeeds)', async () => {
        const { InventoryController } = await import('../inventory/inventory.controller.js')
        const controller = new InventoryController(mockService as any, {} as any)
        const { req, res, next, getError, getResult } = createReqRes(branch2User, 'branch-2', { reason: 'Item out of stock in vault' })
        await controller.rejectTransfer(req, res, next)
        assert.equal(getError(), null)
        assert.ok(getResult()?.data)
        assert.equal(getResult()?.data.status, 'REJECTED')
      })

      test('6. Sender attempts to cancel: denied (ForbiddenError)', async () => {
        const { InventoryController } = await import('../inventory/inventory.controller.js')
        const controller = new InventoryController(mockService as any, {} as any)
        const { req, res, next, getError } = createReqRes(branch2User, 'branch-2', { reason: 'Attempting cancel as sender' })
        await controller.cancelTransfer(req, res, next)
        const err = getError()
        assert.ok(err, 'Expected error to be thrown')
        assert.equal(err.statusCode || err.status, 403)
      })

      test('7. Owner/Admin on the receiver side attempts to accept or reject: denied (ForbiddenError)', async () => {
        const { InventoryController } = await import('../inventory/inventory.controller.js')
        const controller = new InventoryController(mockService as any, {} as any)
        const ownerUser: AuthenticatedUser = {
          id: 'owner-org',
          grants: [{ companyId: 'comp-1', roleCode: 'OWNER', permissions: ['inventory:transfer', 'inventory:approve', 'inventory:view'] }],
        }
        // Attempt accept from receiver side
        const acceptCtx = createReqRes(ownerUser, 'branch-1')
        await controller.approveTransfer(acceptCtx.req, acceptCtx.res, acceptCtx.next)
        assert.ok(acceptCtx.getError(), 'Owner on receiver side must be denied accept')
        assert.equal(acceptCtx.getError().statusCode || acceptCtx.getError().status, 403)

        // Attempt reject from receiver side
        const rejectCtx = createReqRes(ownerUser, 'branch-1', { reason: 'Owner rejecting from receiver' })
        await controller.rejectTransfer(rejectCtx.req, rejectCtx.res, rejectCtx.next)
        assert.ok(rejectCtx.getError(), 'Owner on receiver side must be denied reject')
        assert.equal(rejectCtx.getError().statusCode || rejectCtx.getError().status, 403)
      })

      test('8. Owner/Admin on the sender side acts only if authorized: allowed (succeeds)', async () => {
        const { InventoryController } = await import('../inventory/inventory.controller.js')
        const controller = new InventoryController(mockService as any, {} as any)
        const ownerUser: AuthenticatedUser = {
          id: 'owner-org',
          grants: [{ companyId: 'comp-1', roleCode: 'OWNER', permissions: ['inventory:transfer', 'inventory:approve', 'inventory:view'] }],
        }
        const { req, res, next, getError, getResult } = createReqRes(ownerUser, 'branch-2')
        await controller.approveTransfer(req, res, next)
        assert.equal(getError(), null)
        assert.equal(getResult()?.data.status, 'APPROVED')
      })

      test('9. Missing or invalid active branch context: privileged actions denied', async () => {
        const { InventoryController } = await import('../inventory/inventory.controller.js')
        const controller = new InventoryController(mockService as any, {} as any)

        // Missing active branch context -> 400 Bad Request
        const missingCtx = createReqRes(branch2User, undefined)
        await controller.approveTransfer(missingCtx.req, missingCtx.res, missingCtx.next)
        assert.ok(missingCtx.getError(), 'Missing branch context must be rejected')
        assert.equal(missingCtx.getError().statusCode || missingCtx.getError().status, 400)

        // Invalid / unauthorized active branch context -> 403 Forbidden
        const invalidCtx = createReqRes(branch1User, 'branch-unauthorized')
        await controller.approveTransfer(invalidCtx.req, invalidCtx.res, invalidCtx.next)
        assert.ok(invalidCtx.getError(), 'Unauthorized branch context must be rejected')
        assert.equal(invalidCtx.getError().statusCode || invalidCtx.getError().status, 403)
      })

      test('10. Switching branches: context dynamically switches permitted actions', async () => {
        const { InventoryController } = await import('../inventory/inventory.controller.js')
        const controller = new InventoryController(mockService as any, {} as any)
        const multiBranchLeader: AuthenticatedUser = {
          id: 'multi-leader',
          grants: [
            { companyId: 'comp-1', branchId: 'branch-1', roleCode: 'MANAGER', permissions: ['inventory:transfer', 'inventory:approve', 'inventory:view'] },
            { companyId: 'comp-1', branchId: 'branch-2', roleCode: 'MANAGER', permissions: ['inventory:transfer', 'inventory:approve', 'inventory:view'] },
          ],
        }

        // Switched to branch-1 (Receiver): cancel is allowed, approve is denied
        const rcvApprove = createReqRes(multiBranchLeader, 'branch-1')
        await controller.approveTransfer(rcvApprove.req, rcvApprove.res, rcvApprove.next)
        assert.equal(rcvApprove.getError()?.statusCode || rcvApprove.getError()?.status, 403)

        const rcvCancel = createReqRes(multiBranchLeader, 'branch-1', { reason: 'Cancelled by requester' })
        await controller.cancelTransfer(rcvCancel.req, rcvCancel.res, rcvCancel.next)
        assert.equal(rcvCancel.getError(), null)
        assert.equal(rcvCancel.getResult()?.data.status, 'CANCELLED')

        // Switched to branch-2 (Sender): cancel is denied, approve is allowed
        const sndCancel = createReqRes(multiBranchLeader, 'branch-2', { reason: 'Sender cannot cancel' })
        await controller.cancelTransfer(sndCancel.req, sndCancel.res, sndCancel.next)
        assert.equal(sndCancel.getError()?.statusCode || sndCancel.getError()?.status, 403)

        const sndApprove = createReqRes(multiBranchLeader, 'branch-2')
        await controller.approveTransfer(sndApprove.req, sndApprove.res, sndApprove.next)
        assert.equal(sndApprove.getError(), null)
        assert.equal(sndApprove.getResult()?.data.status, 'APPROVED')
      })
    })
  })

  describe('Inter-Branch Destination Branches & Transfer RBAC Enforcement', () => {
    const orgAdminUser: AuthenticatedUser = {
      id: 'owner-org-admin',
      grants: [
        {
          companyId: 'comp-1',
          roleCode: 'OWNER',
          permissions: ['inventory:transfer', 'inventory:view', 'branches:view'],
        },
      ],
    }

    const multiBranchUser: AuthenticatedUser = {
      id: 'user-multi-branch',
      grants: [
        {
          companyId: 'comp-1',
          branchId: 'branch-1',
          roleCode: 'MANAGER',
          permissions: ['inventory:transfer', 'inventory:view'],
        },
        {
          companyId: 'comp-1',
          branchId: 'branch-2',
          roleCode: 'MANAGER',
          permissions: ['inventory:transfer', 'inventory:view'],
        },
      ],
    }

    const singleBranchUser: AuthenticatedUser = {
      id: 'user-single-branch',
      grants: [
        {
          companyId: 'comp-1',
          branchId: 'branch-1',
          roleCode: 'EMPLOYEE',
          permissions: ['inventory:transfer', 'inventory:view'],
        },
      ],
    }

    const testBranches = [
      { id: 'branch-1', name: 'Main Showroom', code: 'MS', status: 'ACTIVE', companyId: 'comp-1' },
      { id: 'branch-2', name: 'Bandra Store', code: 'BS', status: 'ACTIVE', companyId: 'comp-1' },
      { id: 'branch-3', name: 'Andheri Outlet', code: 'AO', status: 'INACTIVE', companyId: 'comp-1' },
      { id: 'branch-other', name: 'Other Corp Branch', code: 'OCB', status: 'ACTIVE', companyId: 'comp-2' },
    ]

    const mockBranchService: any = {
      list: async (criteria: any) => {
        return testBranches.filter((b) => {
          if (criteria.companyId && b.companyId !== criteria.companyId) return false
          if (criteria.status && b.status !== criteria.status) return false
          if (criteria.id?.in && !criteria.id.in.includes(b.id)) return false
          return true
        })
      },
      getById: async (id: string) => {
        const found = testBranches.find((b) => b.id === id)
        if (!found) throw new Error('Not found')
        return found
      },
    }

    test('Org Admin: returns all active branches in company except current requesting branch', async () => {
      const { InventoryController } = await import('../inventory/inventory.controller.js')
      const inv = new InventoryController({} as any, mockBranchService)
      const req: any = {
        query: { currentBranchId: 'branch-1' },
        headers: {},
      }
      let jsonResult: any = null
      const res: any = {
        locals: { authenticatedUser: orgAdminUser },
        json: (val: any) => { jsonResult = val },
      }

      await inv.getEligibleTransferBranches(req, res, (err: any) => {
        if (err) throw err
      })

      assert.ok(jsonResult)
      assert.equal(jsonResult.success, true)
      // comp-1 active branches are branch-1 and branch-2 (branch-3 is inactive, branch-other is comp-2)
      // Excluding current branch-1 leaves branch-2
      assert.equal(jsonResult.data.branches.length, 1)
      assert.equal(jsonResult.data.branches[0].id, 'branch-2')
      assert.ok(jsonResult.data.branches[0].code)
    })

    test('Scoped user with multiple authorized branches: returns only other assigned branches', async () => {
      const { InventoryController } = await import('../inventory/inventory.controller.js')
      const inv = new InventoryController({} as any, mockBranchService)
      const req: any = {
        query: { currentBranchId: 'branch-1' },
        headers: {},
      }
      let jsonResult: any = null
      const res: any = {
        locals: { authenticatedUser: multiBranchUser },
        json: (val: any) => { jsonResult = val },
      }

      await inv.getEligibleTransferBranches(req, res, (err: any) => {
        if (err) throw err
      })

      assert.ok(jsonResult)
      assert.equal(jsonResult.data.branches.length, 1)
      assert.equal(jsonResult.data.branches[0].id, 'branch-2')
    })

    test('Scoped user with single branch: returns other active branches in company excluding current branch', async () => {
      const { InventoryController } = await import('../inventory/inventory.controller.js')
      const inv = new InventoryController({} as any, mockBranchService)
      const req: any = {
        query: { currentBranchId: 'branch-1' },
        headers: {},
      }
      let jsonResult: any = null
      const res: any = {
        locals: { authenticatedUser: singleBranchUser },
        json: (val: any) => { jsonResult = val },
      }

      await inv.getEligibleTransferBranches(req, res, (err: any) => {
        if (err) throw err
      })

      assert.ok(jsonResult)
      assert.equal(jsonResult.data.branches.length, 1)
      assert.equal(jsonResult.data.branches[0].id, 'branch-2')
    })

    test('Tenant Isolation: never exposes branches belonging to another tenant/company', async () => {
      const { InventoryController } = await import('../inventory/inventory.controller.js')
      const inv = new InventoryController({} as any, mockBranchService)
      const req: any = {
        query: {},
        headers: {},
      }
      let jsonResult: any = null
      const res: any = {
        locals: { authenticatedUser: orgAdminUser },
        json: (val: any) => { jsonResult = val },
      }

      await inv.getEligibleTransferBranches(req, res, (err: any) => {
        if (err) throw err
      })

      assert.ok(jsonResult)
      // Must not contain 'branch-other' which belongs to comp-2
      const branchIds = jsonResult.data.branches.map((b: any) => b.id)
      assert.ok(!branchIds.includes('branch-other'))
    })

    test('BranchesController.getTransferDestinations returns identical scoped results', async () => {
      const { BranchesController } = await import('../branches/branches.controller.js')
      const controller = new BranchesController(mockBranchService)
      const req: any = {
        query: { currentBranchId: 'branch-1' },
        headers: {},
      }
      let jsonResult: any = null
      const res: any = {
        locals: { authenticatedUser: multiBranchUser },
        json: (val: any) => { jsonResult = val },
      }

      await controller.getTransferDestinations(req, res, (err: any) => {
        if (err) throw err
      })

      assert.ok(jsonResult)
      assert.equal(jsonResult.data.branches.length, 1)
      assert.equal(jsonResult.data.branches[0].id, 'branch-2')
    })

    test('Direct API: requestTransfer rejects unauthorized destination branch for scoped user with ForbiddenError', async () => {
      const { InventoryController } = await import('../inventory/inventory.controller.js')
      const inv = new InventoryController({} as any, mockBranchService)
      const req: any = {
        body: {
          transferType: 'INTER_BRANCH',
          sourceBranchId: 'branch-1',
          destBranchId: 'branch-unauthorized-999',
          reason: 'Direct API test bypass attempt',
          items: [{ requestedSku: 'RING-01', quantity: 1, grossWeight: 5.0 }],
        },
        headers: { 'x-branch-id': 'branch-1' },
      }
      let thrown: any = null
      const res: any = {
        locals: { authenticatedUser: singleBranchUser },
      }

      await inv.requestTransfer(req, res, (err: any) => {
        thrown = err
      })

      assert.ok(thrown)
      assert.ok(thrown.status === 400 || thrown.status === 403)
    })

    test('Direct API: requestTransfer rejects same source and destination branch with BadRequestError', async () => {
      const { InventoryController } = await import('../inventory/inventory.controller.js')
      const inv = new InventoryController({} as any, mockBranchService)
      const req: any = {
        body: {
          transferType: 'INTER_BRANCH',
          sourceBranchId: 'branch-1',
          destBranchId: 'branch-1',
          reason: 'Invalid self-transfer',
          items: [{ requestedSku: 'RING-01', quantity: 1, grossWeight: 5.0 }],
        },
        headers: { 'x-branch-id': 'branch-1' },
      }
      let thrown: any = null
      const res: any = {
        locals: { authenticatedUser: multiBranchUser },
      }

      await inv.requestTransfer(req, res, (err: any) => {
        thrown = err
      })

      assert.ok(thrown)
      assert.equal(thrown.status, 400)
      assert.match(thrown.message, /distinct source and destination branches/i)
    })

    test('Direct API: requestTransfer rejects unauthorized source branch with ForbiddenError', async () => {
      const { InventoryController } = await import('../inventory/inventory.controller.js')
      const inv = new InventoryController({} as any, mockBranchService)
      const req: any = {
        body: {
          transferType: 'INTER_BRANCH',
          sourceBranchId: 'branch-2', // singleBranchUser is only authorized for branch-1
          destBranchId: 'branch-1',
          reason: 'Forged source branch',
          items: [{ requestedSku: 'RING-01', quantity: 1, grossWeight: 5.0 }],
        },
        headers: { 'x-branch-id': 'branch-2' },
      }
      let thrown: any = null
      const res: any = {
        locals: { authenticatedUser: singleBranchUser },
      }

      await inv.requestTransfer(req, res, (err: any) => {
        thrown = err
      })

      assert.ok(thrown)
      assert.equal(thrown.status, 403)
      assert.match(thrown.message, /permission to initiate transfers from this source branch/i)
    })
  })

  // ─────────────────────────────────────────────────────────────────────────────
  // 8 CANONICAL BUSINESS SCENARIOS: COMPLETE BRANCH-BASED ACCESS CONTROL
  // ─────────────────────────────────────────────────────────────────────────────
  describe('8 Canonical Business Scenarios — Complete Branch-Based Access Control', () => {
    const mainBranchAdmin: AuthenticatedUser = {
      id: 'main-admin-01',
      grants: [
        {
          companyId: 'comp-jewelos',
          branchId: 'branch-main',
          roleCode: 'ADMIN',
          permissions: [
            'branches:view',
            'branches:switch',
            'inventory:view',
            'inventory:create',
            'sales:view',
            'sales:create',
            'sales:post',
            'accounting:view',
            'purchases:view',
            'purchases:create',
          ],
        },
      ],
    }

    const mainBranchCashier: AuthenticatedUser = {
      id: 'main-cashier-01',
      grants: [
        {
          companyId: 'comp-jewelos',
          branchId: 'branch-main',
          roleCode: 'CASHIER',
          permissions: ['sales:view', 'sales:create', 'sales:post'],
        },
      ],
    }

    const subBranch1Manager: AuthenticatedUser = {
      id: 'sub1-mgr-01',
      grants: [
        {
          companyId: 'comp-jewelos',
          branchId: 'branch-sub-1',
          roleCode: 'MANAGER',
          permissions: [
            'sales:view',
            'sales:create',
            'sales:post',
            'inventory:view',
            'inventory:create',
            'purchases:view',
            'purchases:create',
            'accounting:view',
            'accounting:create',
          ],
        },
      ],
    }

    const subBranch2Cashier: AuthenticatedUser = {
      id: 'sub2-cashier-01',
      grants: [
        {
          companyId: 'comp-jewelos',
          branchId: 'branch-sub-2',
          roleCode: 'CASHIER',
          permissions: ['sales:view', 'sales:create'],
        },
      ],
    }

    // SCENARIO 1: Main Branch authorized multi-branch access
    test('Scenario 1: Main Branch user with switching role may access all branches & switch', async () => {
      assert.equal(isMainBranchUser(mainBranchAdmin, 'branch-main'), true)
      assert.equal(canUserSwitchBranches(mainBranchAdmin), true)

      // Querying with no branch yields multi-branch scope (branchId: undefined)
      const scopeAll = enforceBranchAuthorization(mainBranchAdmin, undefined, 'sales:view', 'branch-main')
      assert.equal(scopeAll.companyId, 'comp-jewelos')
      assert.equal(scopeAll.branchId, undefined)
      assert.equal(scopeAll.isMultiBranchAllowed, true)

      // Querying specific sub-branch is permitted
      const scopeSub1 = enforceBranchAuthorization(mainBranchAdmin, 'branch-sub-1', 'sales:view', 'branch-main')
      assert.equal(scopeSub1.branchId, 'branch-sub-1')
      assert.equal(scopeSub1.isMultiBranchAllowed, true)
    })

    // SCENARIO 2: Main Branch role restrictions enforced (cannot bypass role)
    test('Scenario 2: Main Branch access must NOT automatically bypass role restrictions', async () => {
      // Cashier is at Main Branch, but lacks 'accounting:view' and 'purchases:create'
      assert.throws(
        () => enforceBranchAuthorization(mainBranchCashier, 'branch-main', 'accounting:view', 'branch-main'),
        (err: any) => {
          assert.equal(err.status, 403)
          assert.match(err.message, /role permission/i)
          return true
        }
      )

      assert.throws(
        () => enforceBranchAuthorization(mainBranchCashier, undefined, 'purchases:create', 'branch-main'),
        (err: any) => {
          assert.equal(err.status, 403)
          assert.match(err.message, /role permission/i)
          return true
        }
      )
    })

    // SCENARIO 3: Sub-Branch own access
    test('Scenario 3: Sub-Branch user can access own assigned branch cleanly', async () => {
      const scope = enforceBranchAuthorization(subBranch1Manager, 'branch-sub-1', 'sales:view')
      assert.equal(scope.companyId, 'comp-jewelos')
      assert.equal(scope.branchId, 'branch-sub-1')
      assert.equal(scope.isMultiBranchAllowed, false)

      // When branchId is omitted by frontend, it is automatically locked to assigned branch
      const scopeDefault = enforceBranchAuthorization(subBranch1Manager, undefined, 'sales:view')
      assert.equal(scopeDefault.branchId, 'branch-sub-1')
      assert.equal(scopeDefault.isMultiBranchAllowed, false)
    })

    // SCENARIO 4: Sub-Branch rejection of foreign branch
    test('Scenario 4: Sub-Branch user cannot access another branch (ForbiddenError 403)', async () => {
      assert.throws(
        () => enforceBranchAuthorization(subBranch1Manager, 'branch-sub-2', 'sales:view'),
        (err: any) => {
          assert.equal(err.status, 403)
          assert.match(err.message, /outside your assigned branch/i)
          return true
        }
      )

      assert.throws(
        () => enforceBranchAuthorization(subBranch2Cashier, 'branch-sub-1', 'sales:view'),
        (err: any) => {
          assert.equal(err.status, 403)
          assert.match(err.message, /outside your assigned branch/i)
          return true
        }
      )
    })

    // SCENARIO 5: Employee effective permissions = Role Permissions + Branch Access Restrictions
    test('Scenario 5: Effective permissions enforce BOTH role permission AND branch match', async () => {
      // Sub-branch 2 cashier has sales:view, but does NOT have inventory:create
      assert.throws(
        () => enforceBranchAuthorization(subBranch2Cashier, 'branch-sub-2', 'inventory:create'),
        (err: any) => {
          assert.equal(err.status, 403)
          assert.match(err.message, /role permission/i)
          return true
        }
      )

      // Even with role permission (sales:view), asking for foreign branch fails
      assert.throws(
        () => enforceBranchAuthorization(subBranch2Cashier, 'branch-sub-1', 'sales:view'),
        (err: any) => {
          assert.equal(err.status, 403)
          assert.match(err.message, /outside your assigned branch/i)
          return true
        }
      )
    })

    // SCENARIO 6: API manipulation attempts (URL, headers, query, body)
    test('Scenario 6: Sub-branch user cannot tamper with branch via URL, header, or query', async () => {
      // 1. Attempting __all__ or company-wide scope
      assert.throws(
        () => enforceBranchAuthorization(subBranch1Manager, '__all__', 'sales:view'),
        (err: any) => {
          assert.equal(err.status, 403)
          assert.match(err.message, /cannot access cross-branch or company-wide/i)
          return true
        }
      )

      // 2. Accounting Controller: Sub-branch user requesting foreign branch in query is rejected
      const { AccountingController } = await import('../accounting/accounting.controller.js')
      const acctController = new AccountingController({} as any)
      const req: any = {
        query: { branchId: 'branch-sub-2' },
        headers: {},
      }
      let thrown: any = null
      const res: any = {
        locals: { authenticatedUser: subBranch1Manager },
      }

      await acctController.getDashboard(req, res, (err: any) => {
        thrown = err
      })

      assert.ok(thrown)
      assert.equal(thrown.status, 403)
      assert.match(thrown.message, /outside your assigned branch/i)
    })

    // SCENARIO 7: Cross-branch CRUD restrictions
    test('Scenario 7: Cross-branch mutations in Sales, Accounting, and Inventory are rejected', async () => {
      // 1. Sales: Sub-branch user attempting to create an invoice in foreign branch
      const { SalesController } = await import('../sales/sales.controller.js')
      const salesController = new SalesController({} as any)
      const salesReq: any = {
        body: {
          customerId: 'cust-1',
          branchId: 'branch-sub-2', // User is only authorized for branch-sub-1
          discountAmount: 0,
          items: [
            {
              name: 'Gold Ring 22K',
              quantity: 1,
              unitRate: 5000,
            },
          ],
        },
      }
      let salesThrown: any = null
      const salesRes: any = {
        locals: { authenticatedUser: subBranch1Manager },
      }

      await salesController.createSalesInvoice(salesReq, salesRes, (err: any) => {
        salesThrown = err
      })

      assert.ok(salesThrown)
      assert.equal(salesThrown.status, 403)
      assert.match(salesThrown.message, /outside your assigned branch/i)

      // 2. Accounting: Sub-branch user attempting to record payment in foreign branch
      const { AccountingController } = await import('../accounting/accounting.controller.js')
      const acctController = new AccountingController({} as any)
      const acctReq: any = {
        body: {
          branchId: 'branch-sub-2',
          amount: 5000,
          paymentDate: new Date().toISOString(),
          paymentMode: 'CASH',
        },
      }
      let acctThrown: any = null
      const acctRes: any = {
        locals: { authenticatedUser: subBranch1Manager },
      }

      await acctController.createPayment(acctReq, acctRes, (err: any) => {
        acctThrown = err
      })

      assert.ok(acctThrown)
      assert.equal(acctThrown.status, 403)
      assert.match(acctThrown.message, /outside your assigned branch/i)
    })

    // SCENARIO 8: Reports and dashboard isolation
    test('Scenario 8: Reports & Dashboards strictly isolate branch data', async () => {
      const { AccountingController } = await import('../accounting/accounting.controller.js')
      let capturedBranchId: any = 'UNSET'
      const mockAcctService: any = {
        getDashboard: async (comp: string, branch?: string) => {
          capturedBranchId = branch
          return { receivables: 0, payables: 0 }
        },
      }
      const acctController = new AccountingController(mockAcctService)
      const req: any = { query: {}, headers: {} }
      const res: any = {
        locals: { authenticatedUser: subBranch1Manager },
        json: () => {},
      }

      await acctController.getDashboard(req, res, (err: any) => {
        if (err) throw err
      })

      // Must be automatically and strictly scoped to branch-sub-1
      assert.equal(capturedBranchId, 'branch-sub-1')
    })
  })
})

