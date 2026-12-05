import { test } from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma'
import { departmentsService } from '../departments/departments.service'
import { designationsService } from '../designations/designations.service'
import { holidayService } from './holiday.service'
import { leaveService } from './leave.service'

test('JEWELOS HR ENHANCEMENTS — Complete End-to-End Test Suite', async (t) => {
  // Use existing company with seeded departments and designations
  const company =
    (await prisma.company.findFirst({
      where: { departments: { some: {} }, designations: { some: {} } },
    })) || (await prisma.company.findFirst())
  assert.ok(company, 'A company must exist in the database')
  const companyId = company.id

  // ─── 1. Department Search ───────────────────────────────────────────────────
  await t.test('1. Department Search by Name and Description', async () => {
    // Search for existing departments
    const allDepts = await departmentsService.list(companyId)
    assert.ok(allDepts.length > 0, 'Departments should exist')

    const firstDept = allDepts[0]!
    const searchPart = firstDept.name.slice(0, 3).toLowerCase()

    // Case-insensitive partial search by name
    const foundByName = await departmentsService.list(companyId, { search: searchPart })
    assert.ok(foundByName.length > 0, 'Should find department by partial name')
    assert.ok(
      foundByName.some((d) => d.id === firstDept.id),
      'Should include matching department'
    )

    // Search with non-matching query returns empty list
    const nonMatching = await departmentsService.list(companyId, { search: 'XYZ_NONEXISTENT_9999' })
    assert.equal(nonMatching.length, 0, 'Non-matching query should return empty array')
  })

  // ─── 2. Designation Search and Filtering ────────────────────────────────────
  await t.test('2. Designation Search and Filters (Department & Status)', async () => {
    const allDesigs = await designationsService.list(companyId)
    assert.ok(allDesigs.length > 0, 'Designations should exist')

    const firstDesig = allDesigs[0]!
    const searchPart = firstDesig.name.slice(0, 3).toLowerCase()

    // Search by partial name
    const foundSearch = await designationsService.list(companyId, { search: searchPart })
    assert.ok(foundSearch.length > 0, 'Should find designation by partial name')
    assert.ok(
      foundSearch.some((d) => d.id === firstDesig.id),
      'Should include matching designation'
    )

    // Filter by department if designation has departmentId
    if (firstDesig.departmentId) {
      const byDept = await designationsService.list(companyId, { departmentId: firstDesig.departmentId })
      assert.ok(byDept.length > 0, 'Should filter by departmentId')
      assert.ok(byDept.every((d) => d.departmentId === firstDesig.departmentId))
    }

    // Filter by status
    const activeDesigs = await designationsService.list(companyId, { status: 'ACTIVE' })
    assert.ok(activeDesigs.every((d) => d.status === 'ACTIVE'))
  })

  // ─── 3. Holiday Calendar Management & Duplicate Protection ──────────────────
  let testCalendarId = ''
  let testHoliday1Id = ''
  await t.test('3. Holiday Calendar CRUD & Duplicate Date Protection', async () => {
    const testYear = 2027

    // Clean up any previous test calendar for 2027
    const oldCals = await prisma.holidayCalendar.findMany({
      where: { companyId, year: testYear, name: 'JewelOS 2027 Test Calendar' },
    })
    for (const c of oldCals) {
      await prisma.holidayCalendar.delete({ where: { id: c.id } })
    }

    // Create Calendar
    const cal = await holidayService.createCalendar(companyId, {
      name: 'JewelOS 2027 Test Calendar',
      year: testYear,
      description: 'National and corporate holidays for 2027',
      isDefault: true,
    })
    assert.ok(cal.id, 'Calendar should have an ID')
    assert.equal(cal.name, 'JewelOS 2027 Test Calendar')
    assert.equal(cal.year, testYear)
    testCalendarId = cal.id

    // Add Holiday: Republic Day (2027-01-26)
    const h1 = await holidayService.createHoliday(companyId, {
      holidayCalendarId: testCalendarId,
      name: 'Republic Day',
      date: '2027-01-26',
      type: 'NATIONAL',
      description: 'Republic Day celebration',
    })
    assert.ok(h1.id, 'Holiday should have an ID')
    assert.equal(h1.name, 'Republic Day')
    testHoliday1Id = h1.id

    // Duplicate Date Protection: Try adding another holiday on the same date (2027-01-26)
    await assert.rejects(
      async () => {
        await holidayService.createHoliday(companyId, {
          holidayCalendarId: testCalendarId,
          name: 'Duplicate Day',
          date: '2027-01-26',
          type: 'PUBLIC',
        })
      },
      /already defined for date/,
      'Should throw error preventing duplicate holiday on same date in calendar'
    )

    // Add second holiday: Diwali (2027-10-29)
    await holidayService.createHoliday(companyId, {
      holidayCalendarId: testCalendarId,
      name: 'Diwali',
      date: '2027-10-29',
      type: 'FESTIVAL',
    })

    // List holidays
    const holidays = await holidayService.listHolidays(companyId, {
      holidayCalendarId: testCalendarId,
    })
    assert.equal(holidays.length, 2, 'Should list both holidays')

    // Query active holidays in date range
    const rangeHolidays = await holidayService.getActiveHolidaysForDateRange(
      companyId,
      null,
      new Date('2027-01-01'),
      new Date('2027-01-31')
    )
    assert.equal(rangeHolidays.length, 1)
    assert.equal(rangeHolidays[0]!.name, 'Republic Day')
  })

  // ─── 4. Leave Calculation Engine ───────────────────────────────────────────
  await t.test('4. Leave Day Calculation (Auto-Excludes Sundays & Holidays + Half-Day)', async () => {
    let employee = await prisma.employee.findFirst({ where: { companyId } })
    if (!employee) {
      employee = await prisma.employee.create({
        data: {
          companyId,
          name: 'Leave Test Staff',
          phone: `987${Date.now().toString().slice(-7)}`,
          email: `leave-calc-${Date.now()}@jewelos.test`,
          status: 'ACTIVE',
        },
      })
    }
    assert.ok(employee, 'Employee must exist')

    // Period: Monday 2027-01-25 to Friday 2027-01-29 (5 calendar days)
    // 2027-01-25: Monday (working)
    // 2027-01-26: Tuesday (Republic Day Holiday in our calendar)
    // 2027-01-27: Wednesday (working)
    // 2027-01-28: Thursday (working)
    // 2027-01-29: Friday (working)
    // Total calendar days: 5
    // Holiday days: 1 (Republic Day)
    // Weekly off days: 0 (no weekend days in Mon-Fri)
    // Charged days should be: 4!
    const calc = await leaveService.calculateLeaveDays(companyId, {
      employeeId: employee.id,
      startDate: '2027-01-25',
      endDate: '2027-01-29',
    })

    assert.equal(calc.calendarDays, 5, 'Should count 5 calendar days')
    assert.equal(calc.holidayDays, 1, 'Should detect 1 holiday')
    assert.equal(calc.weeklyOffDays, 0, 'No weekend days in Mon-Fri')
    assert.equal(calc.chargedDays, 4, 'Charged days should be 4 (5 - 1 holiday)')
    assert.equal(calc.holidaysInRange.length, 1)
    assert.equal(calc.holidaysInRange[0]!.name, 'Republic Day')

    // Spanning weekend: Friday 2027-01-22 to Tuesday 2027-01-26 (5 calendar days)
    // 2027-01-22: Friday (working)
    // 2027-01-23: Saturday (working in standard shift)
    // 2027-01-24: Sunday (Weekly Off)
    // 2027-01-25: Monday (working)
    // 2027-01-26: Tuesday (Republic Day Holiday)
    // Calendar days: 5
    // Weekly off days: 1 (Sunday)
    // Holiday days: 1 (Tuesday)
    // Charged days: 3!
    const weekendCalc = await leaveService.calculateLeaveDays(companyId, {
      employeeId: employee.id,
      startDate: '2027-01-22',
      endDate: '2027-01-26',
    })
    assert.equal(weekendCalc.calendarDays, 5)
    assert.equal(weekendCalc.weeklyOffDays, 1, 'Should exclude Sunday')
    assert.equal(weekendCalc.holidayDays, 1, 'Should exclude Republic Day')
    assert.equal(weekendCalc.chargedDays, 3, 'Charged days should be 3')

    // Half-Day calculation
    const halfDayCalc = await leaveService.calculateLeaveDays(companyId, {
      employeeId: employee.id,
      startDate: '2027-01-25',
      endDate: '2027-01-25',
      isHalfDay: true,
      halfDayPeriod: 'FIRST_HALF',
    })
    assert.equal(halfDayCalc.chargedDays, 0.5, 'Half-day must charge exactly 0.5 days')
  })

  // ─── 5. Role-Scoped Leave Workflow & Balances ──────────────────────────────
  let testLeaveRequestId = ''
  await t.test('5. Role-Scoped Leave Workflow (Apply, Scoped Views, Approve, Cancel, Exception)', async () => {
    // Pick or create manager and reporting employee
    let employees = await prisma.employee.findMany({ where: { companyId }, take: 2 })
    while (employees.length < 2) {
      const idx = employees.length + 1
      const created = await prisma.employee.create({
        data: {
          companyId,
          name: `Staff${idx} Test`,
          phone: `987${idx}${Date.now().toString().slice(-6)}`,
          email: `leave-staff-${idx}-${Date.now()}@jewelos.test`,
          status: 'ACTIVE',
        },
      })
      employees.push(created)
    }
    const manager = employees[0]!
    const staff = employees[1]!

    // Ensure staff reports to manager
    await prisma.employee.update({
      where: { id: staff.id },
      data: { reportingManagerId: manager.id },
    })

    const testYear = 2027

    await prisma.leaveBalance.deleteMany({
      where: { employeeId: staff.id, year: testYear },
    })
    await prisma.leaveRequest.deleteMany({
      where: { employeeId: staff.id, startDate: { gte: new Date('2027-01-01T00:00:00.000Z') } },
    })

    // Set opening leave balance for staff for CASUAL leave: 10 days
    await leaveService.adjustLeaveBalance(
      companyId,
      {
        employeeId: staff.id,
        year: testYear,
        leaveType: 'CASUAL',
        openingDays: 10,
        accruedDays: 2,
        allocatedDays: 12,
      },
      { userId: 'admin-1', userName: 'HR Admin' }
    )

    // Verify balance shows Allocated: 12, Used: 0, Pending: 0, Available: 12
    const initBalances = await leaveService.getDetailedLeaveBalances(companyId, staff.id, testYear)
    const casualBal = initBalances.find((b) => b.leaveType === 'CASUAL')
    assert.ok(casualBal, 'Casual balance should exist')
    assert.equal(casualBal.allocatedDays, 12)
    assert.equal(casualBal.usedDays, 0)
    assert.equal(casualBal.availableDays, 12)

    // Staff applies for leave from 2027-01-27 to 2027-01-28 (2 working days)
    const appliedLeave = await leaveService.createLeaveRequest(
      companyId,
      staff.branchId || undefined,
      {
        employeeId: staff.id,
        leaveType: 'CASUAL',
        startDate: '2027-01-27',
        endDate: '2027-01-28',
        reason: 'Personal family event',
      },
      { userId: 'user-staff', userName: staff.name }
    )

    assert.ok(appliedLeave.id)
    assert.equal(appliedLeave.status, 'PENDING')
    assert.equal(Number(appliedLeave.totalDays), 2)
    assert.equal(appliedLeave.auditLogs.length, 1)
    assert.equal(appliedLeave.auditLogs[0]!.action, 'APPLIED')
    testLeaveRequestId = appliedLeave.id

    // Check balances with pending leave: Pending: 2, Available: 10 (12 - 0 - 2)
    const pendingBalances = await leaveService.getDetailedLeaveBalances(companyId, staff.id, testYear)
    const pendBal = pendingBalances.find((b) => b.leaveType === 'CASUAL')!
    assert.equal(pendBal.pendingDays, 2, 'Pending days should reflect submitted request')
    assert.equal(pendBal.availableDays, 10, 'Available days should deduct pending leaves')

    // Test Scoped Views:
    // 1) Employee view ('my'): should see staff's leave
    const myLeaves = await leaveService.listLeaveRequests(companyId, undefined, {
      scope: 'my',
      currentEmployeeId: staff.id,
    })
    assert.ok(myLeaves.some((l) => l.id === testLeaveRequestId), 'Employee sees own leave')

    // 2) Manager view ('team'): manager should see staff's leave
    const teamLeaves = await leaveService.listLeaveRequests(companyId, undefined, {
      scope: 'team',
      currentEmployeeId: manager.id,
    })
    assert.ok(teamLeaves.some((l) => l.id === testLeaveRequestId), 'Manager sees team member leave')

    // 3) Other employee should NOT see staff's leave in team scope
    const otherTeamLeaves = await leaveService.listLeaveRequests(companyId, undefined, {
      scope: 'team',
      currentEmployeeId: staff.id, // staff has no direct reports
    })
    assert.equal(otherTeamLeaves.length, 0, 'Employee with no reports sees empty team list')

    // Disallow Self-Approval: Staff/Manager cannot approve their own leave
    await assert.rejects(
      leaveService.approveLeaveRequest(companyId, testLeaveRequestId, {
        userId: 'user-staff',
        userName: staff.name,
        approverEmployeeId: staff.id,
      }),
      /Self-approval is not permitted/,
      'Applicant cannot self-approve their own leave request'
    )

    // Disallow Self-Rejection: Staff/Manager cannot review/reject their own leave
    await assert.rejects(
      leaveService.rejectLeaveRequest(companyId, testLeaveRequestId, 'Self reject', {
        userId: 'user-staff',
        userName: staff.name,
        rejecterEmployeeId: staff.id,
      }),
      /Self-review is not permitted/,
      'Applicant cannot self-reject their own leave request'
    )

    // Manager Approves the Leave (Another manager/admin approval)
    const approved = await leaveService.approveLeaveRequest(companyId, testLeaveRequestId, {
      userId: 'user-manager',
      userName: manager.name,
      approverEmployeeId: manager.id,
    })
    assert.equal(approved.status, 'APPROVED')
    assert.ok(approved.auditLogs.some((a) => a.action === 'APPROVED'))

    // Check balances after approval: Used: 2, Pending: 0, Available: 10
    const afterApprovalBalances = await leaveService.getDetailedLeaveBalances(companyId, staff.id, testYear)
    const appBal = afterApprovalBalances.find((b) => b.leaveType === 'CASUAL')!
    assert.equal(appBal.usedDays, 2, 'Used days should be updated to 2')
    assert.equal(appBal.pendingDays, 0, 'Pending days should be 0')
    assert.equal(appBal.availableDays, 10, 'Available days should be 10')

    // Exception Correction by HR Admin:
    // Convert the approved leave from 2 days to 1 day (2027-01-27 to 2027-01-27)
    const corrected = await leaveService.correctLeaveException(
      companyId,
      {
        leaveRequestId: testLeaveRequestId,
        newStartDate: '2027-01-27',
        newEndDate: '2027-01-27',
        reason: 'Employee reported back to work 1 day early',
      },
      { userId: 'admin-1', userName: 'HR Admin' }
    )
    assert.equal(Number(corrected.totalDays), 1, 'Total days updated to 1')
    assert.ok(corrected.auditLogs.some((a) => a.action === 'EXCEPTION_CORRECTED'))

    // Balance should automatically reflect corrected 1 day used!
    const afterCorrectionBalances = await leaveService.getDetailedLeaveBalances(companyId, staff.id, testYear)
    const corrBal = afterCorrectionBalances.find((b) => b.leaveType === 'CASUAL')!
    assert.equal(corrBal.usedDays, 1, 'Used days should now be 1 day')
    assert.equal(corrBal.availableDays, 11, 'Available days should now be 11')

    // Visual Calendar Query
    const visualCal = await leaveService.getVisualCalendar(
      companyId,
      undefined,
      2027,
      1,
      { scope: 'all' }
    )
    assert.equal(visualCal.year, 2027)
    assert.equal(visualCal.month, 1)
    assert.ok(visualCal.holidays.some((h) => h.name === 'Republic Day'), 'Visual calendar includes Republic Day')
    assert.ok(visualCal.leaves.some((l) => l.id === testLeaveRequestId), 'Visual calendar includes approved leave')
  })

  // ─── 6. Configurable Leave Types CRUD ──────────────────────────────────────
  await t.test('6. Configurable Leave Types CRUD', async () => {
    const types = await leaveService.listLeaveTypes(companyId)
    assert.ok(types.length >= 7, 'Default leave types should be auto-seeded')
    assert.ok(types.some((t) => t.code === 'CASUAL'))
    assert.ok(types.some((t) => t.code === 'SICK'))
    assert.ok(types.some((t) => t.code === 'UNPAID'))

    // Create a custom leave type
    const customCode = `CUSTOM_FEST_${Date.now()}_${Math.floor(Math.random() * 10000)}`
    const createdType = await leaveService.createLeaveType(companyId, {
      name: 'Festival Special Leave',
      code: customCode,
      daysPerYear: 3,
      isPaid: true,
      requiresApproval: true,
    })
    assert.ok(createdType.id)
    assert.equal(createdType.name, 'Festival Special Leave')

    // Update custom type
    const updatedType = await leaveService.updateLeaveType(createdType.id, companyId, {
      daysPerYear: 4,
    })
    assert.equal(Number(updatedType.daysPerYear), 4)
  })

  // ─── Cleanup Test Data ─────────────────────────────────────────────────────
  if (testLeaveRequestId) {
    await prisma.leaveAuditLog.deleteMany({ where: { leaveRequestId: testLeaveRequestId } })
    await prisma.leaveRequest.delete({ where: { id: testLeaveRequestId } }).catch(() => {})
  }
  if (testCalendarId) {
    await prisma.holiday.deleteMany({ where: { holidayCalendarId: testCalendarId } })
    await prisma.holidayCalendar.delete({ where: { id: testCalendarId } }).catch(() => {})
  }
  await prisma.leaveBalance.deleteMany({ where: { year: 2027 } }).catch(() => {})
})
