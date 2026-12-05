import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { prisma } from '../lib/prisma'
import { karigarsService } from './karigars.service'

test('JewelOS Permanent Karigar Directory Integration & Search Test Suite', async (t) => {
  const ts = Date.now()
  const company = await prisma.company.create({
    data: { name: `Permanent Karigar Test Co ${ts}` },
  })
  const branch = await prisma.branch.create({
    data: { name: `Main Workshop Branch ${ts}`, companyId: company.id },
  })
  const dept = await prisma.department.create({
    data: { companyId: company.id, name: `Bench Jewellery Division ${ts}` },
  })
  const designation = await prisma.designation.create({
    data: { companyId: company.id, departmentId: dept.id, name: `Master Goldsmith ${ts}` },
  })

  const scope = {
    companyId: company.id,
    branchId: branch.id,
    userId: 'test-admin',
  }

  // 1. Create 2 permanent HR employees
  const emp1 = await prisma.employee.create({
    data: {
      name: `Rameshwar Soni ${ts}`,
      phone: `91${String(ts).slice(-8)}`,
      companyId: company.id,
      branchId: branch.id,
      departmentId: dept.id,
      designationId: designation.id,
      employmentType: 'PERMANENT_EMPLOYEE',
      status: 'ACTIVE',
      isKarigar: false,
    },
  })

  const emp2 = await prisma.employee.create({
    data: {
      name: `Gopal Goldsmith ${ts}`,
      phone: `92${String(ts).slice(-8)}`,
      companyId: company.id,
      branchId: branch.id,
      departmentId: dept.id,
      designationId: designation.id,
      employmentType: 'PERMANENT_EMPLOYEE',
      status: 'ACTIVE',
      isKarigar: false,
    },
  })

  // 2. Create a contract worker and external artisan
  const contractWorker = await karigarsService.create(scope, {
    name: `Suresh Contract Worker ${ts}`,
    phone: `93${String(ts).slice(-8)}`,
    artisanType: 'CONTRACT_WORKER',
    specialization: 'Stone Setting',
    labourRate: 250,
    labourRateType: 'PER_PIECE',
  })

  const externalArtisan = await karigarsService.create(scope, {
    name: `Kailash External Artisan ${ts}`,
    workshopName: `Kailash Ornaments ${ts}`,
    phone: `94${String(ts).slice(-8)}`,
    artisanType: 'EXTERNAL_ARTISAN',
    specialization: 'Hand Enamelling & Meenakari',
    labourRate: 500,
    labourRateType: 'PER_PIECE',
  })

  await t.test('1. List available HR candidates before assignment', async () => {
    const candidates = await karigarsService.listEmployeeCandidates(scope)
    const candIds = candidates.map(c => c.id)
    assert.ok(candIds.includes(emp1.id))
    assert.ok(candIds.includes(emp2.id))

    // Search candidate by partial name
    const searchResult = await karigarsService.listEmployeeCandidates(scope, 'Rameshwar')
    assert.ok(searchResult.some(c => c.id === emp1.id))
    assert.ok(!searchResult.some(c => c.id === emp2.id))
  })

  await t.test('2. Assign permanent employee as Karigar with specialization', async () => {
    const assigned = await karigarsService.assignEmployeeAsKarigar(scope, emp1.id, {
      specialization: 'Master Goldsmith / Casting',
      notes: 'Allocated to Bench #4',
    })

    assert.equal(assigned.id, emp1.id)
    assert.equal(assigned.artisanType, 'PERMANENT_EMPLOYEE')
    assert.equal(assigned.specialization, 'Master Goldsmith / Casting')
    assert.equal(assigned.payrollReference, 'HR Payroll')
    assert.equal(assigned.labourOwed, 0)

    // After assignment, emp1 should no longer be in unassigned candidates
    const candidatesAfter = await karigarsService.listEmployeeCandidates(scope)
    assert.ok(!candidatesAfter.some(c => c.id === emp1.id))
    assert.ok(candidatesAfter.some(c => c.id === emp2.id))
  })

  await t.test('3. Query directory by PERMANENT_EMPLOYEE filter', async () => {
    const listResult = await karigarsService.list(scope, {
      artisanType: 'PERMANENT_EMPLOYEE',
      page: 1,
      limit: 25,
    })

    assert.equal(listResult.items.length, 1)
    const item = listResult.items[0]!
    assert.equal(item.id, emp1.id)
    assert.equal(item.name, emp1.name)
    assert.equal(item.artisanType, 'PERMANENT_EMPLOYEE')
    assert.equal(item.specialization, 'Master Goldsmith / Casting')
    assert.ok(item.code.startsWith('EMP-'))
  })

  await t.test('4. All Artisans tab combines Permanent Employees, Contract Workers, and External Artisans without duplicates', async () => {
    const allResult = await karigarsService.list(scope, {
      page: 1,
      limit: 25,
    })

    const types = allResult.items.map(i => i.artisanType)
    assert.ok(types.includes('PERMANENT_EMPLOYEE'))
    assert.ok(types.includes('CONTRACT_WORKER'))
    assert.ok(types.includes('EXTERNAL_ARTISAN'))

    const empItem = allResult.items.find(i => i.id === emp1.id)
    assert.ok(empItem)
    assert.equal(empItem.artisanType, 'PERMANENT_EMPLOYEE')

    const cwItem = allResult.items.find(i => i.id === contractWorker.id)
    assert.ok(cwItem)
    assert.equal(cwItem.artisanType, 'CONTRACT_WORKER')

    const eaItem = allResult.items.find(i => i.id === externalArtisan.id)
    assert.ok(eaItem)
    assert.equal(eaItem.artisanType, 'EXTERNAL_ARTISAN')

    // Verify no duplicates by ID
    const uniqueIds = new Set(allResult.items.map(i => i.id))
    assert.equal(uniqueIds.size, allResult.items.length)
  })

  await t.test('5. Search works case-insensitively across Name, Employee ID, Worker Code, Phone, Specialization, and Workshop', async () => {
    // 5a. Search by partial name (case-insensitive)
    const nameSearch = await karigarsService.list(scope, { search: 'rameshwar', page: 1, limit: 10 })
    assert.equal(nameSearch.items.length, 1)
    assert.equal(nameSearch.items[0]!.id, emp1.id)

    // 5b. Search by employee ID / code
    const empIdSearch = await karigarsService.list(scope, { search: emp1.id.slice(-4), page: 1, limit: 10 })
    assert.ok(empIdSearch.items.some(i => i.id === emp1.id))

    // 5c. Search by phone
    const phoneSearch = await karigarsService.list(scope, { search: emp1.phone.slice(-6), page: 1, limit: 10 })
    assert.ok(phoneSearch.items.some(i => i.id === emp1.id))

    // 5d. Search by specialization
    const specSearch = await karigarsService.list(scope, { search: 'meenakari', page: 1, limit: 10 })
    assert.equal(specSearch.items.length, 1)
    assert.equal(specSearch.items[0]!.id, externalArtisan.id)

    // 5e. Search by workshop name
    const wsSearch = await karigarsService.list(scope, { search: 'kailash ornaments', page: 1, limit: 10 })
    assert.equal(wsSearch.items.length, 1)
    assert.equal(wsSearch.items[0]!.id, externalArtisan.id)

    // 5f. Clear search resets results
    const clearedSearch = await karigarsService.list(scope, { search: '', page: 1, limit: 10 })
    assert.ok(clearedSearch.items.length >= 3)
  })

  await t.test('6. getById returns permanent employee profile and update edits specialization without touching HR records', async () => {
    const profile = await karigarsService.getById(emp1.id, scope)
    assert.equal(profile.id, emp1.id)
    assert.equal(profile.artisanType, 'PERMANENT_EMPLOYEE')
    assert.equal(profile.specialization, 'Master Goldsmith / Casting')
    assert.equal(profile.labourOwed, 0)

    // Update specialization
    const updated = await karigarsService.update(emp1.id, scope, {
      specialization: 'Senior Master Goldsmith & Diamond Setter',
    })
    assert.equal(updated.specialization, 'Senior Master Goldsmith & Diamond Setter')

    // Verify employee still exists in HR table with same name and phone
    const hrRecord = await prisma.employee.findUnique({ where: { id: emp1.id } })
    assert.ok(hrRecord)
    assert.equal(hrRecord.name, emp1.name)
    assert.equal(hrRecord.phone, emp1.phone)
    assert.equal(hrRecord.specialization, 'Senior Master Goldsmith & Diamond Setter')
  })

  await t.test('7. Removal of Karigar assignment sets isKarigar=false without deleting employee from HR', async () => {
    const result = await karigarsService.removeEmployeeKarigarAssignment(scope, emp1.id)
    assert.ok(result.success)

    // Employee is no longer in Karigar directory
    const listAfterRemoval = await karigarsService.list(scope, {
      artisanType: 'PERMANENT_EMPLOYEE',
      page: 1,
      limit: 10,
    })
    assert.ok(!listAfterRemoval.items.some(i => i.id === emp1.id))

    // But employee still completely exists in Employee HR!
    const hrRecordAfter = await prisma.employee.findUnique({ where: { id: emp1.id } })
    assert.ok(hrRecordAfter)
    assert.equal(hrRecordAfter.status, 'ACTIVE')
    assert.equal(hrRecordAfter.isKarigar, false)

    // Now employee appears back in candidates
    const candAfterRemoval = await karigarsService.listEmployeeCandidates(scope)
    assert.ok(candAfterRemoval.some(c => c.id === emp1.id))
  })
})
