import assert from 'node:assert/strict'
import test, { describe, beforeEach, afterEach } from 'node:test'
import { BranchesService } from './branches.service'
import { BranchesRepository, deriveBranchCode } from './branches.repository'
import { ConflictError, BadRequestError, NotFoundError } from '../common/errors/app-error'
import { createBranchSchema, updateBranchSchema } from './branches.validator'

describe('JewelOS — Branch Management Module Suite', () => {
  describe('Branch Code Derivation & Helpers', () => {
    test('derives uppercase initials for multi-word branch names', () => {
      assert.equal(deriveBranchCode('Main Showroom'), 'MS')
      assert.equal(deriveBranchCode('Bandra Branch'), 'BB')
      assert.equal(deriveBranchCode('Andheri West Branch'), 'AWB')
      assert.equal(deriveBranchCode('Goregaon Store'), 'GS')
      assert.equal(deriveBranchCode('Pune Branch'), 'PB')
    })

    test('derives 3-letter prefix for single-word branch names', () => {
      assert.equal(deriveBranchCode('Surat'), 'SUR')
      assert.equal(deriveBranchCode('Delhi'), 'DEL')
    })

    test('prefers custom code when provided', () => {
      assert.equal(deriveBranchCode('Main Showroom', 'HQ01'), 'HQ01')
      assert.equal(deriveBranchCode('Bandra Branch', 'bb-2'), 'BB-2')
    })
  })

  describe('Validation Schemas', () => {
    test('createBranchSchema accepts valid payload and trims name', () => {
      const parsed = createBranchSchema.parse({
        body: {
          name: '  South Extension Branch  ',
          code: 'seb',
          status: 'ACTIVE',
        },
      })
      assert.equal(parsed.body.name, 'South Extension Branch')
      assert.equal(parsed.body.code, 'SEB')
      assert.equal(parsed.body.status, 'ACTIVE')
    })

    test('createBranchSchema rejects name shorter than 2 characters', () => {
      assert.throws(
        () => createBranchSchema.parse({ body: { name: 'A' } }),
        /Branch name must be at least 2 characters/,
      )
    })

    test('createBranchSchema rejects invalid code format', () => {
      assert.throws(
        () => createBranchSchema.parse({ body: { name: 'Valid Branch', code: 'A' } }),
        /Branch code must be 2-10 alphanumeric characters/,
      )
    })

    test('updateBranchSchema accepts partial updates', () => {
      const parsed = updateBranchSchema.parse({
        params: { id: 'br-123' },
        body: { status: 'INACTIVE' },
      })
      assert.equal(parsed.params.id, 'br-123')
      assert.equal(parsed.body.status, 'INACTIVE')
    })
  })

  describe('BranchesService Business Logic & Duplicate Prevention', () => {
    let mockRepo: any
    let service: BranchesService

    beforeEach(() => {
      mockRepo = {
        findBranches: async () => [],
        findBranchById: async () => null,
        findDuplicateBranch: async () => null,
        createBranch: async (_cid: string, dto: any) => ({
          id: 'br-new',
          companyId: 'comp-1',
          name: dto.name,
          code: deriveBranchCode(dto.name, dto.code),
          status: dto.status || 'ACTIVE',
          createdAt: new Date(),
          updatedAt: new Date(),
          warehousesCount: 0,
          membersCount: 0,
          inventoryItemsCount: 0,
        }),
        updateBranch: async (id: string, cid: string, dto: any) => ({
          id,
          companyId: cid,
          name: dto.name || 'Existing Branch',
          code: deriveBranchCode(dto.name || 'Existing Branch', dto.code),
          status: dto.status || 'ACTIVE',
          createdAt: new Date(),
          updatedAt: new Date(),
          warehousesCount: 1,
          membersCount: 2,
          inventoryItemsCount: 50,
        }),
        getBranchStats: async () => ({
          totalBranches: 3,
          activeBranches: 2,
          inactiveBranches: 1,
          totalWarehouses: 5,
          totalAssignedStaff: 12,
        }),
      }
      service = new BranchesService(mockRepo as any)
    })

    test('creates branch successfully when no duplicates exist', async () => {
      const result = await service.create('comp-1', {
        name: 'Kolhapur Branch',
        code: 'KB',
        status: 'ACTIVE',
      })
      assert.equal(result.name, 'Kolhapur Branch')
      assert.equal(result.code, 'KB')
      assert.equal(result.status, 'ACTIVE')
    })

    test('prevents creating branch with duplicate name in the same company', async () => {
      mockRepo.findDuplicateBranch = async () => ({
        duplicateField: 'name',
        existingName: 'Main Showroom',
        existingCode: 'MS',
      })

      await assert.rejects(
        () => service.create('comp-1', { name: 'Main Showroom' }),
        (err: any) => {
          assert.ok(err instanceof ConflictError)
          assert.match(err.message, /already exists in this company/)
          return true
        },
      )
    })

    test('prevents creating branch with duplicate branch code in the same company', async () => {
      mockRepo.findDuplicateBranch = async () => ({
        duplicateField: 'code',
        existingName: 'Main Showroom',
        existingCode: 'MS',
      })

      await assert.rejects(
        () => service.create('comp-1', { name: 'Modern Store', code: 'MS' }),
        (err: any) => {
          assert.ok(err instanceof ConflictError)
          assert.match(err.message, /Branch code 'MS' is already used by branch 'Main Showroom'/)
          return true
        },
      )
    })

    test('updates branch details and validates uniqueness on edit', async () => {
      mockRepo.findBranchById = async () => ({
        id: 'br-1',
        companyId: 'comp-1',
        name: 'Old Name',
        code: 'ON',
        status: 'ACTIVE',
      })

      const updated = await service.update('br-1', 'comp-1', {
        name: 'Renamed Branch',
        code: 'RB',
      })
      assert.equal(updated.name, 'Renamed Branch')
      assert.equal(updated.code, 'RB')
    })

    test('rejects update with duplicate code of another branch', async () => {
      mockRepo.findBranchById = async () => ({
        id: 'br-1',
        companyId: 'comp-1',
        name: 'Branch One',
        code: 'B1',
        status: 'ACTIVE',
      })
      mockRepo.findDuplicateBranch = async () => ({
        duplicateField: 'code',
        existingName: 'Branch Two',
        existingCode: 'B2',
      })

      await assert.rejects(
        () => service.update('br-1', 'comp-1', { code: 'B2' }),
        (err: any) => {
          assert.ok(err instanceof ConflictError)
          assert.match(err.message, /already used by branch 'Branch Two'/)
          return true
        },
      )
    })

    test('toggles branch status between ACTIVE and INACTIVE', async () => {
      mockRepo.findBranchById = async () => ({
        id: 'br-1',
        companyId: 'comp-1',
        name: 'Showroom',
        code: 'SH',
        status: 'ACTIVE',
      })

      const result = await service.toggleStatus('br-1', 'comp-1', 'INACTIVE')
      assert.equal(result.status, 'INACTIVE')
    })

    test('retrieves accurate branch KPI statistics', async () => {
      const stats = await service.getStats({ companyId: 'comp-1' })
      assert.equal(stats.totalBranches, 3)
      assert.equal(stats.activeBranches, 2)
      assert.equal(stats.inactiveBranches, 1)
      assert.equal(stats.totalWarehouses, 5)
      assert.equal(stats.totalAssignedStaff, 12)
    })
  })
})
