import test from 'node:test'
import assert from 'node:assert/strict'
import { HrService } from './hr.service'
import { Prisma } from '@prisma/client'

test('HrService initializes and exposes all required HR methods', () => {
  const service = new HrService()

  // Dashboard
  assert.equal(typeof service.getDashboard, 'function')

  // Attendance
  assert.equal(typeof service.getAttendance, 'function')
  assert.equal(typeof service.recordAttendance, 'function')

  // Leaves
  assert.equal(typeof service.getLeaveRequests, 'function')
  assert.equal(typeof service.createLeaveRequest, 'function')
  assert.equal(typeof service.approveLeaveRequest, 'function')
  assert.equal(typeof service.rejectLeaveRequest, 'function')
  assert.equal(typeof service.cancelLeaveRequest, 'function')
  assert.equal(typeof service.getLeaveBalances, 'function')
  assert.equal(typeof service.setLeaveBalance, 'function')

  // Payroll
  assert.equal(typeof service.getPayrollRecords, 'function')
  assert.equal(typeof service.processPayroll, 'function')
  assert.equal(typeof service.approvePayroll, 'function')
  assert.equal(typeof service.markPayrollPaid, 'function')

  // Shifts
  assert.equal(typeof service.getShifts, 'function')
  assert.equal(typeof service.createShift, 'function')
  assert.equal(typeof service.assignShift, 'function')
  assert.equal(typeof service.getEmployeeShifts, 'function')

  // Documents
  assert.equal(typeof service.getEmployeeDocuments, 'function')
  assert.equal(typeof service.createEmployeeDocument, 'function')
  assert.equal(typeof service.verifyEmployeeDocument, 'function')

  // Expenses
  assert.equal(typeof service.getExpenseClaims, 'function')
  assert.equal(typeof service.createExpenseClaim, 'function')
  assert.equal(typeof service.approveExpenseClaim, 'function')
  assert.equal(typeof service.rejectExpenseClaim, 'function')
  assert.equal(typeof service.reimburseExpenseClaim, 'function')

  // Recruitment
  assert.equal(typeof service.getRecruitmentJobs, 'function')
  assert.equal(typeof service.createRecruitmentJob, 'function')
  assert.equal(typeof service.getJobCandidates, 'function')
  assert.equal(typeof service.createJobCandidate, 'function')
  assert.equal(typeof service.updateCandidateStage, 'function')

  // Performance
  assert.equal(typeof service.getPerformanceReviews, 'function')
  assert.equal(typeof service.createPerformanceReview, 'function')

  // Training
  assert.equal(typeof service.getTrainingPrograms, 'function')
  assert.equal(typeof service.createTrainingProgram, 'function')
  assert.equal(typeof service.enrollParticipant, 'function')
  assert.equal(typeof service.updateParticipantStatus, 'function')

  // Reports
  assert.equal(typeof service.getReports, 'function')
})

test('Leave request validation rejects end date prior to start date', async () => {
  const service = new HrService()
  await assert.rejects(
    async () => {
      await service.createLeaveRequest('comp-1', undefined, {
        employeeId: 'emp-1',
        leaveType: 'CASUAL',
        startDate: '2026-10-15',
        endDate: '2026-10-10', // Invalid: end before start
        totalDays: 5,
        reason: 'Vacation',
      })
    },
    { message: 'Leave end date cannot be earlier than start date.' }
  )
})

test('Payroll computation performs exact decimal calculation', async () => {
  const mockRepo = {
    upsertPayrollRecord: async (data: any) => data,
  } as any
  const service = new HrService(mockRepo)

  const result = await service.processPayroll('comp-1', 'branch-1', {
    employeeId: 'emp-1',
    month: 10,
    year: 2026,
    basicSalary: 45000,
    allowances: 8500,
    overtimePay: 1500,
    incentives: 3000,
    pfDeduction: 1800,
    esiDeduction: 450,
    taxDeduction: 2250,
    advances: 1000,
    otherDeductions: 500,
    remarks: 'October payroll',
  })

  // gross = 45000 + 8500 + 1500 + 3000 = 58000
  // deductions = 1800 + 450 + 2250 + 1000 + 500 = 6000
  // net = 58000 - 6000 = 52000
  assert.equal(result.grossSalary.toString(), '58000')
  assert.equal(result.totalDeductions.toString(), '6000')
  assert.equal(result.netSalary.toString(), '52000')
  assert.equal(result.status, 'PROCESSED')
})

test('Approve leave rejects non-pending leave request', async () => {
  const mockRepo = {
    findLeaveRequestById: async () => ({
      id: 'lr-1',
      companyId: 'comp-1',
      status: 'APPROVED', // already approved
      startDate: new Date('2026-10-01'),
      employeeId: 'emp-1',
      leaveType: 'CASUAL',
      totalDays: new Prisma.Decimal(2),
    }),
  } as any
  const service = new HrService(mockRepo)

  await assert.rejects(
    async () => {
      await service.approveLeaveRequest('comp-1', 'lr-1', 'admin-1')
    },
    { message: 'Cannot approve leave request in APPROVED status.' }
  )
})

