import { test } from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma.js'
import { HrService } from './hr.service.js'
import { employeesService } from '../employees/employees.service.js'

test('JEWELOS HR ATTENDANCE ENHANCEMENTS — Complete End-to-End Test Suite', async (t) => {
  const hrService = new HrService()

  // Use real company & employees
  const company = await prisma.company.findFirst()
  assert.ok(company, 'A company must exist in PostgreSQL')
  const companyId = company.id

  const employees = await prisma.employee.findMany({
    where: { companyId },
    include: { department: true, designation: true },
  })
  assert.ok(employees.length > 0, 'Employees must exist in database')

  // Find an employee with both department and designation if available
  const empWithDetails = employees.find((e) => e.departmentId && e.designationId) || employees[0]!
  const testDate = '2026-10-15'

  // Ensure an attendance record exists for this employee on testDate
  const punch = await hrService.recordAttendance(companyId, undefined, {
    employeeId: empWithDetails.id,
    date: testDate,
    status: 'PRESENT',
    workHours: 8,
    overtimeHours: 1.5,
    remarks: 'Test Punch for Filters',
  })
  assert.ok(punch)
  assert.equal(punch.employeeId, empWithDetails.id)

  // ─── 1. Attendance list without filters ──────────────────────────────────────
  await t.test('1. Attendance list without filters', async () => {
    const records = await hrService.getAttendance(companyId, undefined, { date: testDate })
    assert.ok(records.length >= 1, 'Should find at least 1 record for testDate')
    const found = records.find((r) => r.employeeId === empWithDetails.id)
    assert.ok(found, 'Should find recorded attendance')
    assert.ok(found.employee, 'Record must include employee relationship')
    assert.equal(found.employee.id, empWithDetails.id)
  })

  // ─── 2. Department filter ───────────────────────────────────────────────────
  await t.test('2. Department filter', async () => {
    if (!empWithDetails.departmentId) return

    const records = await hrService.getAttendance(companyId, undefined, {
      date: testDate,
      departmentId: empWithDetails.departmentId,
    })
    assert.ok(records.length >= 1, 'Should find records for the matching department')
    for (const r of records) {
      assert.equal(r.employee.departmentId, empWithDetails.departmentId)
    }

    // Non-existent department filter returns empty array
    const emptyRecords = await hrService.getAttendance(companyId, undefined, {
      date: testDate,
      departmentId: 'non_existent_dept_id_9999',
    })
    assert.equal(emptyRecords.length, 0, 'Should return 0 records for non-matching department')
  })

  // ─── 3. Designation filter ──────────────────────────────────────────────────
  await t.test('3. Designation filter', async () => {
    if (!empWithDetails.designationId) return

    const records = await hrService.getAttendance(companyId, undefined, {
      date: testDate,
      designationId: empWithDetails.designationId,
    })
    assert.ok(records.length >= 1, 'Should find records for the matching designation')
    for (const r of records) {
      assert.equal(r.employee.designationId, empWithDetails.designationId)
    }

    // Non-existent designation filter returns empty array
    const emptyRecords = await hrService.getAttendance(companyId, undefined, {
      date: testDate,
      designationId: 'non_existent_desig_id_9999',
    })
    assert.equal(emptyRecords.length, 0, 'Should return 0 records for non-matching designation')
  })

  // ─── 4. Department + Designation combined filter ────────────────────────────
  await t.test('4. Department + Designation combined filter', async () => {
    if (!empWithDetails.departmentId || !empWithDetails.designationId) return

    const records = await hrService.getAttendance(companyId, undefined, {
      date: testDate,
      departmentId: empWithDetails.departmentId,
      designationId: empWithDetails.designationId,
    })
    assert.ok(records.length >= 1, 'Should find records matching both department and designation')
    for (const r of records) {
      assert.equal(r.employee.departmentId, empWithDetails.departmentId)
      assert.equal(r.employee.designationId, empWithDetails.designationId)
    }
  })

  // ─── 5. Employee search (case-insensitive partial match) ────────────────────
  await t.test('5. Employee search (case-insensitive partial match)', async () => {
    const searchPart = empWithDetails.name.slice(0, 3).toLowerCase()
    const records = await hrService.getAttendance(companyId, undefined, {
      date: testDate,
      search: searchPart,
    })
    assert.ok(records.length >= 1, 'Should find records matching partial employee name')
    const match = records.find((r) => r.employeeId === empWithDetails.id)
    assert.ok(match, 'Must match target employee')

    // Non-matching search returns 0
    const emptyRecords = await hrService.getAttendance(companyId, undefined, {
      date: testDate,
      search: 'ZZZZ_NONEXISTENT_NAME_9999',
    })
    assert.equal(emptyRecords.length, 0)
  })

  // ─── 6. Status filter ───────────────────────────────────────────────────────
  await t.test('6. Status filter', async () => {
    const presentRecords = await hrService.getAttendance(companyId, undefined, {
      date: testDate,
      status: 'PRESENT',
    })
    assert.ok(presentRecords.length >= 1)
    for (const r of presentRecords) {
      assert.equal(r.status, 'PRESENT')
    }

    const absentRecords = await hrService.getAttendance(companyId, undefined, {
      date: testDate,
      status: 'ABSENT',
    })
    for (const r of absentRecords) {
      assert.equal(r.status, 'ABSENT')
    }
  })

  // ─── 7. Clear filters behavior ──────────────────────────────────────────────
  await t.test('7. Clear filters behavior', async () => {
    // When no filters are passed except date, all date records are returned
    const allForDate = await hrService.getAttendance(companyId, undefined, { date: testDate })
    assert.ok(allForDate.length >= 1)
  })

  // ─── 8. Employee Service department & designation filtering ─────────────────
  await t.test('8. Employee Service department & designation filtering', async () => {
    if (empWithDetails.departmentId) {
      const deptEmployees = await employeesService.list({ companyId }, {
        departmentId: empWithDetails.departmentId,
      })
      assert.ok(deptEmployees.items.length >= 1)
      for (const emp of deptEmployees.items) {
        assert.equal(emp.departmentId, empWithDetails.departmentId)
      }
    }

    if (empWithDetails.designationId) {
      const desigEmployees = await employeesService.list({ companyId }, {
        designationId: empWithDetails.designationId,
      })
      assert.ok(desigEmployees.items.length >= 1)
      for (const emp of desigEmployees.items) {
        assert.equal(emp.designationId, empWithDetails.designationId)
      }
    }
  })

  // ─── 9. Record Attendance with Employee Relation Confirmation ───────────────
  await t.test('9. Record Attendance with Employee Relation Confirmation', async () => {
    const secondDate = '2026-10-16'
    const newRecord = await hrService.recordAttendance(companyId, undefined, {
      employeeId: empWithDetails.id,
      date: secondDate,
      status: 'HALF_DAY',
      workHours: 4,
      overtimeHours: 0,
      remarks: 'Half day punch',
    })
    assert.ok(newRecord)
    assert.equal(newRecord.status, 'HALF_DAY')
    assert.equal(Number(newRecord.workHours), 4)
    assert.ok(newRecord.employee)
    assert.equal(newRecord.employee.name, empWithDetails.name)

    // Clean up test punch for secondDate
    await prisma.attendanceRecord.delete({
      where: { employeeId_date: { employeeId: empWithDetails.id, date: new Date(`${secondDate}T00:00:00.000Z`) } },
    })
  })

  // ─── 10. Tenant isolation ───────────────────────────────────────────────────
  await t.test('10. Tenant isolation prevents cross-company attendance access and creation', async () => {
    const otherCompanyId = 'comp_fake_other_tenant_9999'

    // Cannot read from another company
    const otherRecords = await hrService.getAttendance(otherCompanyId, undefined, { date: testDate })
    assert.equal(otherRecords.length, 0)

    // Cannot record attendance for employee using wrong companyId
    await assert.rejects(
      async () => {
        await hrService.recordAttendance(otherCompanyId, undefined, {
          employeeId: empWithDetails.id,
          date: '2026-10-17',
          status: 'PRESENT',
        })
      },
      { message: /not found or unauthorized/ }
    )
  })

  // Clean up test punch for testDate
  await prisma.attendanceRecord.delete({
    where: { employeeId_date: { employeeId: empWithDetails.id, date: new Date(`${testDate}T00:00:00.000Z`) } },
  })
})

