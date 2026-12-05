import { test } from 'node:test'
import assert from 'node:assert/strict'
import { repairsRepository } from './repairs.repository'
import { repairsController } from './repairs.controller'

test('Live Verification Scenario: Active Branch Karigar Dropdown & Lifecycle in Repairs', async (t) => {
  repairsRepository.reset()

  const mainBranchId = 'branch-main-001'
  const companyId = 'comp-test-001'
  const otherBranchId = 'branch-north-002'

  // Seed test artisans
  repairsRepository.addTestArtisan({
    id: 'ARTISAN-M01',
    name: 'Gopal Soni (Master Goldsmith)',
    code: 'ART-M01',
    artisanType: 'CONTRACT_WORKER',
    phone: '+91 98111 22233',
    workshopName: 'Main Bench',
    specialization: 'Goldsmith',
    status: 'ACTIVE',
    companyId,
    branchId: mainBranchId,
  })

  repairsRepository.addTestArtisan({
    id: 'ARTISAN-M02',
    name: 'Kavita Plating (Specialist)',
    code: 'ART-M02',
    artisanType: 'EXTERNAL_ARTISAN',
    phone: '+91 98222 33344',
    workshopName: 'Electroplating Studio',
    specialization: 'Rhodium & Gold Plating',
    status: 'ACTIVE',
    companyId,
    branchId: mainBranchId,
  })

  repairsRepository.addTestArtisan({
    id: 'ARTISAN-OTHER',
    name: 'Devendra Other Branch',
    code: 'ART-OTH',
    artisanType: 'CONTRACT_WORKER',
    phone: '+91 98333 44455',
    workshopName: 'North Workshop',
    specialization: 'Stone Setter',
    status: 'ACTIVE',
    companyId,
    branchId: otherBranchId,
  })

  // 1 & 2. Query active artisans for Main Branch
  await t.test('1 & 2. Dropdown queries and returns only active Main Branch artisans', async () => {
    let statusCode = 200
    let resBody: any = null
    const req = {
      query: { branchId: mainBranchId },
      user: { companyId, branchId: mainBranchId },
    } as any
    const res = {
      status(c: number) { statusCode = c; return this },
      json(d: any) { resBody = d; return this },
    } as any

    await repairsController.listActiveArtisans(req, res)
    assert.equal(statusCode, 200)
    assert.ok(Array.isArray(resBody), 'resBody should be an array of artisans')

    const artisanIds = resBody.map((a: any) => a.id)
    assert.ok(artisanIds.includes('ARTISAN-M01'), 'Includes Main Branch Goldsmith')
    assert.ok(artisanIds.includes('ARTISAN-M02'), 'Includes Main Branch Plating specialist')
    assert.ok(!artisanIds.includes('ARTISAN-OTHER'), 'Excludes other branch artisan')
  })

  // 3, 4, 5 & 6. Create repair job assigned to ARTISAN-M01
  let createdRepairId = ''
  await t.test('3, 4, 5 & 6. Create repair job bound to selected artisan and verify persistence', async () => {
    let statusCode = 200
    let resBody: any = null
    const req = {
      body: {
        customerId: 'C001',
        item: '22K Gold Antique Choker',
        category: 'Necklaces',
        metal: 'Gold',
        purity: '22K',
        weight: 38.5,
        problem: 'Broken antique hook latch',
        expectedDelivery: '2026-11-20',
        assignedKarigarId: 'ARTISAN-M01',
      },
      user: { companyId, branchId: mainBranchId },
    } as any
    const res = {
      status(c: number) { statusCode = c; return this },
      json(d: any) { resBody = d; return this },
    } as any

    await repairsController.createRepair(req, res)
    assert.equal(statusCode, 201)
    assert.ok(resBody)
    createdRepairId = resBody.id

    assert.equal(resBody.assignedKarigarId, 'ARTISAN-M01')
    assert.equal(resBody.assignedTo, 'Gopal Soni (Master Goldsmith)')
    assert.ok(resBody.assignedKarigar)
    assert.equal(resBody.assignedKarigar.code, 'ART-M01')
    assert.equal(resBody.assignedKarigar.artisanType, 'CONTRACT_WORKER')
  })

  // 7. Reopen repair and verify persistence
  await t.test('7. Reopen repair and verify artisan persists', async () => {
    const fetched = await repairsRepository.getRepairById(createdRepairId)
    assert.ok(fetched)
    assert.equal(fetched.assignedKarigarId, 'ARTISAN-M01')
    assert.equal(fetched.assignedTo, 'Gopal Soni (Master Goldsmith)')
    assert.equal(fetched.assignedKarigar?.specialization, 'Goldsmith')
  })

  // 8. Reassign to another active artisan (ARTISAN-M02)
  await t.test('8. Change artisan and verify reassignment', async () => {
    let statusCode = 200
    let resBody: any = null
    const req = {
      params: { id: createdRepairId },
      body: {
        assignedKarigarId: 'ARTISAN-M02',
      },
      user: { companyId, branchId: mainBranchId },
    } as any
    const res = {
      status(c: number) { statusCode = c; return this },
      json(d: any) { resBody = d; return this },
    } as any

    await repairsController.updateRepair(req, res)
    assert.equal(statusCode, 200)
    assert.equal(resBody.assignedKarigarId, 'ARTISAN-M02')
    assert.equal(resBody.assignedTo, 'Kavita Plating (Specialist)')
    assert.equal(resBody.assignedKarigar?.artisanType, 'EXTERNAL_ARTISAN')
  })

  // 9 & 10. Deactivate artisan and confirm cannot be newly assigned
  await t.test('9 & 10. Deactivate artisan and reject new assignments to inactive artisan', async () => {
    repairsRepository.addTestArtisan({
      id: 'ARTISAN-M01',
      name: 'Gopal Soni (Master Goldsmith)',
      code: 'ART-M01',
      artisanType: 'CONTRACT_WORKER',
      phone: '+91 98111 22233',
      workshopName: 'Main Bench',
      specialization: 'Goldsmith',
      status: 'INACTIVE', // DEACTIVATED
      companyId,
      branchId: mainBranchId,
    })

    let statusCode = 200
    let resBody: any = null
    const req = {
      body: {
        customerId: 'C001',
        item: 'Gold Ring',
        category: 'Rings',
        metal: 'Gold',
        purity: '22K',
        weight: 5.2,
        problem: 'Loose stone',
        expectedDelivery: '2026-11-25',
        assignedKarigarId: 'ARTISAN-M01', // Inactive!
      },
      user: { companyId, branchId: mainBranchId },
    } as any
    const res = {
      status(c: number) { statusCode = c; return this },
      json(d: any) { resBody = d; return this },
    } as any

    await repairsController.createRepair(req, res)
    assert.equal(statusCode, 400)
    assert.equal(resBody.code, 'INVALID_ARTISAN')
  })

  // 11. Old repair still preserves historical artisan
  await t.test('11. Historic repair assignment remains intact and viewable', async () => {
    const historical = await repairsRepository.getRepairById(createdRepairId)
    assert.ok(historical)
    assert.equal(historical.assignedKarigarId, 'ARTISAN-M02')
    assert.equal(historical.assignedTo, 'Kavita Plating (Specialist)')
  })

  // 12 & 13. Unassigning artisan sets fields to null/empty without breaking order
  await t.test('12 & 13. Unassigning artisan works gracefully', async () => {
    let statusCode = 200
    let resBody: any = null
    const req = {
      params: { id: createdRepairId },
      body: {
        assignedKarigarId: null,
      },
      user: { companyId, branchId: mainBranchId },
    } as any
    const res = {
      status(c: number) { statusCode = c; return this },
      json(d: any) { resBody = d; return this },
    } as any

    await repairsController.updateRepair(req, res)
    assert.equal(statusCode, 200)
    assert.equal(resBody.assignedKarigarId, null)
    assert.equal(resBody.assignedTo, '')
    assert.equal(resBody.assignedKarigar, null)
  })
})
