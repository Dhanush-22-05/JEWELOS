import assert from 'node:assert/strict'
import { test, describe } from 'node:test'
import { createDesignationSchema, updateDesignationSchema } from './designations.validator'
import { DesignationsService } from './designations.service'
import type { DesignationsRepository } from './designations.repository'
import type { DesignationRecord } from './designations.types'
import { NotFoundError, BadRequestError } from '../common/errors/app-error'

describe('Designations Module Unit Tests', () => {
  describe('Validator Tests', () => {
    test('accepts valid designation creation payload', () => {
      const payload = {
        body: {
          name: 'Senior Gemologist',
          description: 'Responsible for diamond quality grading and hallmarking certification',
          status: 'ACTIVE' as const,
          departmentId: 'dept-123',
        },
      }
      const parsed = createDesignationSchema.parse(payload)
      assert.equal(parsed.body.name, 'Senior Gemologist')
      assert.equal(parsed.body.status, 'ACTIVE')
      assert.equal(parsed.body.departmentId, 'dept-123')
    })

    test('rejects designation name shorter than 2 characters', () => {
      const payload = {
        body: {
          name: 'A',
        },
      }
      assert.throws(() => createDesignationSchema.parse(payload))
    })

    test('accepts valid update payload', () => {
      const payload = {
        params: { id: 'desig-456' },
        body: {
          name: 'Lead Jewellery Designer',
          status: 'INACTIVE' as const,
        },
      }
      const parsed = updateDesignationSchema.parse(payload)
      assert.equal(parsed.params.id, 'desig-456')
      assert.equal(parsed.body.name, 'Lead Jewellery Designer')
      assert.equal(parsed.body.status, 'INACTIVE')
    })

    test('rejects update payload without designation ID in params', () => {
      const payload = {
        params: { id: '' },
        body: { name: 'Valid Name' },
      }
      assert.throws(() => updateDesignationSchema.parse(payload))
    })
  })

  describe('Service Tests (Isolated with Mock Repository)', () => {
    const mockDesignation: DesignationRecord = {
      id: 'desig-1',
      name: 'Master Karigar',
      description: 'Expert artisan in traditional filigree and Kundan setting',
      status: 'ACTIVE',
      companyId: 'comp-100',
      departmentId: 'dept-artisan',
      createdAt: new Date(),
      updatedAt: new Date(),
      company: { id: 'comp-100', name: 'JewelOS Flagship' },
      department: { id: 'dept-artisan', name: 'Manufacturing & Karigar' },
      _count: { employees: 3 },
    }

    const mockRepo: Partial<DesignationsRepository> = {
      findMany: async (where) => [mockDesignation],
      findById: async (id, companyId) => (id === 'desig-1' ? mockDesignation : null),
      create: async (dto) => ({
        ...mockDesignation,
        id: 'desig-new',
        name: dto.name,
        companyId: dto.companyId,
      }),
      update: async (id, dto) => {
        if (id !== 'desig-1') throw new Error('NOT_FOUND')
        return {
          ...mockDesignation,
          name: dto.name || mockDesignation.name,
          status: dto.status || mockDesignation.status,
        }
      },
      delete: async (id, companyId) => {},
    }

    const service = new DesignationsService(mockRepo as DesignationsRepository)

    test('list retrieves designations scoped to companyId', async () => {
      const results = await service.list('comp-100')
      assert.equal(results.length, 1)
      assert.equal(results[0]?.name, 'Master Karigar')
      assert.equal(results[0]?.companyId, 'comp-100')
    })

    test('getById returns existing designation', async () => {
      const record = await service.getById('desig-1', 'comp-100')
      assert.equal(record.id, 'desig-1')
      assert.equal(record.name, 'Master Karigar')
    })

    test('getById throws NotFoundError when designation does not exist', async () => {
      await assert.rejects(
        () => service.getById('non-existent-id', 'comp-100'),
        (err: Error) => err instanceof NotFoundError
      )
    })

    test('create returns newly created designation', async () => {
      const created = await service.create({
        name: 'Apprentice Karigar',
        companyId: 'comp-100',
      })
      assert.equal(created.id, 'desig-new')
      assert.equal(created.name, 'Apprentice Karigar')
    })

    test('update modifies designation fields', async () => {
      const updated = await service.update('desig-1', { name: 'Senior Master Karigar' }, 'comp-100')
      assert.equal(updated.name, 'Senior Master Karigar')
    })

    test('update throws NotFoundError if designation does not exist', async () => {
      await assert.rejects(
        () => service.update('unknown-id', { name: 'New Name' }, 'comp-100'),
        (err: Error) => err instanceof NotFoundError
      )
    })

    test('delete throws BadRequestError when designation has assigned employees', async () => {
      await assert.rejects(
        () => service.delete('desig-1', 'comp-100'),
        (err: Error) => err instanceof BadRequestError && err.message.includes('assigned employee')
      )
    })

    test('delete successfully removes designation when no employees assigned', async () => {
      mockRepo.findById = async (id) => ({
        ...mockDesignation,
        id: 'desig-empty',
        _count: { employees: 0 },
      })
      await assert.doesNotReject(() => service.delete('desig-empty', 'comp-100'))
    })

    test('delete throws NotFoundError if designation does not exist', async () => {
      mockRepo.findById = async () => null
      await assert.rejects(
        () => service.delete('non-existent-id', 'comp-100'),
        (err: Error) => err instanceof NotFoundError
      )
    })
  })
})
