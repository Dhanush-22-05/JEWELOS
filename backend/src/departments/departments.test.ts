import assert from 'node:assert/strict'
import { test, describe } from 'node:test'
import { createDepartmentSchema, updateDepartmentSchema } from './departments.validator'
import { DepartmentsService } from './departments.service'
import type { DepartmentsRepository } from './departments.repository'
import type { DepartmentRecord } from './departments.types'
import { NotFoundError } from '../common/errors/app-error'

describe('Departments Module Unit Tests', () => {
  describe('Validator Tests', () => {
    test('accepts valid department creation payload', () => {
      const payload = {
        body: {
          name: 'Gemstones & Hallmarking',
          description: 'Diamond grading and BIS hallmarking operations',
          status: 'ACTIVE' as const,
        },
      }
      const parsed = createDepartmentSchema.parse(payload)
      assert.equal(parsed.body.name, 'Gemstones & Hallmarking')
      assert.equal(parsed.body.status, 'ACTIVE')
    })

    test('rejects department name shorter than 2 characters', () => {
      const payload = {
        body: {
          name: 'G',
        },
      }
      assert.throws(() => createDepartmentSchema.parse(payload))
    })

    test('accepts valid update payload', () => {
      const payload = {
        params: { id: 'dept-456' },
        body: {
          name: 'CAD & Design Lab',
          status: 'ACTIVE' as const,
        },
      }
      const parsed = updateDepartmentSchema.parse(payload)
      assert.equal(parsed.params.id, 'dept-456')
      assert.equal(parsed.body.name, 'CAD & Design Lab')
    })
  })

  describe('Service Tests (Isolated with Mock Repository)', () => {
    const mockDepartment: DepartmentRecord = {
      id: 'dept-1',
      name: 'Showroom Sales',
      description: 'Retail showroom counter and bridal lounge sales',
      status: 'ACTIVE',
      companyId: 'comp-100',
      createdAt: new Date(),
      updatedAt: new Date(),
      company: { id: 'comp-100', name: 'JewelOS Flagship' },
      designations: [],
      _count: { employees: 5 },
    }

    const mockRepo: Partial<DepartmentsRepository> = {
      findMany: async (where) => [mockDepartment],
      findById: async (id, companyId) => (id === 'dept-1' ? mockDepartment : null),
      create: async (dto) => ({
        ...mockDepartment,
        id: 'dept-new',
        name: dto.name,
        companyId: dto.companyId,
      }),
      update: async (id, dto) => {
        if (id !== 'dept-1') throw new Error('NOT_FOUND')
        return {
          ...mockDepartment,
          name: dto.name || mockDepartment.name,
          status: dto.status || mockDepartment.status,
        }
      },
    }

    const service = new DepartmentsService(mockRepo as DepartmentsRepository)

    test('list retrieves departments scoped to companyId', async () => {
      const results = await service.list('comp-100')
      assert.equal(results.length, 1)
      const first = results[0]
      assert.ok(first)
      assert.equal(first.name, 'Showroom Sales')
      assert.equal(first.companyId, 'comp-100')
    })

    test('getById returns existing department', async () => {
      const record = await service.getById('dept-1', 'comp-100')
      assert.equal(record.id, 'dept-1')
      assert.equal(record.name, 'Showroom Sales')
    })

    test('getById throws NotFoundError when department does not exist', async () => {
      await assert.rejects(
        () => service.getById('non-existent-id', 'comp-100'),
        (err: Error) => err instanceof NotFoundError
      )
    })

    test('create returns newly created department', async () => {
      const created = await service.create({
        name: 'Inventory & Vault',
        companyId: 'comp-100',
      })
      assert.equal(created.id, 'dept-new')
      assert.equal(created.name, 'Inventory & Vault')
    })

    test('update modifies department fields', async () => {
      const updated = await service.update('dept-1', { name: 'Retail & VIP Lounge' }, 'comp-100')
      assert.equal(updated.name, 'Retail & VIP Lounge')
    })

    test('update throws NotFoundError if department does not exist', async () => {
      await assert.rejects(
        () => service.update('unknown-id', { name: 'New Name' }, 'comp-100'),
        (err: Error) => err instanceof NotFoundError
      )
    })
  })
})
