import test from 'node:test'
import assert from 'node:assert/strict'
import { prisma } from '../lib/prisma'
import { HrService } from './hr.service'
import { HrRepository } from './hr.repository'
import { ConflictError, BadRequestError, NotFoundError } from '../common/errors/app-error'

test('JEWELOS HR PERFORMANCE & TRAINING ENROLLED SUITE', async (t) => {
  const hrRepo = new HrRepository()
  const hrService = new HrService(hrRepo)

  // Fetch company and 2 real employees
  const company = await prisma.company.findFirst({ select: { id: true } })
  assert.ok(company, 'Company must exist in DB')
  const companyId = company.id

  let employees = await prisma.employee.findMany({
    where: { companyId, status: 'ACTIVE' },
    take: 3,
    select: { id: true, name: true, branchId: true, departmentId: true, designationId: true },
  })
  const temporaryEmployeeIds: string[] = []
  while (employees.length < 2) {
    const number = temporaryEmployeeIds.length + 1
    const employee = await prisma.employee.create({
      data: { companyId, name: `TEST_TRAINING_EMPLOYEE_${Date.now()}_${number}`, phone: `TRAIN-${Date.now()}-${number}`, status: 'ACTIVE' },
      select: { id: true, name: true, branchId: true, departmentId: true, designationId: true },
    })
    temporaryEmployeeIds.push(employee.id)
    employees = [...employees, employee]
  }
  const employee1 = employees[0]!
  const reviewerEmployee = employees[1]!

  const testPeriodQ1 = 'TEST_PERF_Q1_2026'
  const testPeriodQ2 = 'TEST_PERF_Q2_2026'
  let testProgramId = ''
  let scopedProgramId = ''
  const testBranchIds: string[] = []
  t.after(async () => {
    await prisma.trainingProgram.deleteMany({ where: { id: { in: [testProgramId, scopedProgramId].filter(Boolean) } } })
    await prisma.performanceReview.deleteMany({ where: { companyId, employeeId: { in: [employee1.id, reviewerEmployee.id] }, reviewPeriod: { in: [testPeriodQ1, testPeriodQ2] } } })
    if (testBranchIds.length) await prisma.branch.deleteMany({ where: { id: { in: testBranchIds } } })
    if (temporaryEmployeeIds.length) await prisma.employee.deleteMany({ where: { id: { in: temporaryEmployeeIds } } })
  })

  // Clean up any test reviews from earlier runs
  await prisma.performanceReview.deleteMany({
    where: {
      companyId,
      employeeId: employee1.id,
      reviewPeriod: { in: [testPeriodQ1, testPeriodQ2] },
    },
  })

  // ─── 1. PERFORMANCE: Multiple review periods for an employee ────────────────
  await t.test('1. Employee can receive performance reviews across different periods', async () => {
    // Submit Q1 Review
    const q1Review = await hrService.createPerformanceReview(companyId, {
      employeeId: employee1.id,
      reviewerId: reviewerEmployee.id,
      reviewPeriod: testPeriodQ1,
      reviewYear: 2026,
      overallRating: 4.5,
      craftsmanshipRating: 4.8,
      punctualityRating: 4.0,
      productivityRating: 4.5,
      strengths: 'Exceptional pave setting speed and diamond alignment',
      improvementAreas: 'Tool hygiene and daily bench log documentation',
      comments: 'Recommended for Senior Karigar upgrade',
      status: 'FINALIZED',
    })

    assert.ok(q1Review.id, 'Q1 review must be created')
    assert.equal(q1Review.employeeId, employee1.id)
    assert.equal(q1Review.reviewerId, reviewerEmployee.id)
    assert.equal(q1Review.reviewPeriod, testPeriodQ1)

    // Submit Q2 Review for the SAME employee (industrial cycle continuity)
    const q2Review = await hrService.createPerformanceReview(companyId, {
      employeeId: employee1.id,
      reviewerId: reviewerEmployee.id,
      reviewPeriod: testPeriodQ2,
      reviewYear: 2026,
      overallRating: 4.9,
      craftsmanshipRating: 5.0,
      punctualityRating: 4.8,
      productivityRating: 4.9,
      strengths: 'Flawless prong setting on bridal solitaire collection',
      comments: 'Demonstrated mastery in micro-claw setting',
      status: 'FINALIZED',
    })

    assert.ok(q2Review.id, 'Q2 review must be created')
    assert.equal(q2Review.reviewPeriod, testPeriodQ2)

    // Verify employee has both reviews in history
    const reviews = await hrService.getPerformanceReviews(companyId, {
      employeeId: employee1.id,
      reviewYear: 2026,
    })
    const periods = reviews.map((r) => r.reviewPeriod)
    assert.ok(periods.includes(testPeriodQ1), 'History must include Q1')
    assert.ok(periods.includes(testPeriodQ2), 'History must include Q2')
  })

  // ─── 2. PERFORMANCE: Duplicate period rejection ────────────────────────────
  await t.test('2. Rejects duplicate performance review for same employee and period', async () => {
    await assert.rejects(
      async () => {
        await hrService.createPerformanceReview(companyId, {
          employeeId: employee1.id,
          reviewerId: reviewerEmployee.id,
          reviewPeriod: testPeriodQ1, // already submitted above
          reviewYear: 2026,
          overallRating: 3.5,
        })
      },
      (err: any) => {
        assert.ok(err instanceof ConflictError, 'Error must be ConflictError')
        assert.equal(err.message, 'This employee already has a performance review for this period.')
        return true
      }
    )
  })

  // ─── 3. PERFORMANCE: Reviewer relation and department/designation inclusion ──
  await t.test('3. Reviews include employee and reviewer relations with department and designation', async () => {
    const reviews = await hrService.getPerformanceReviews(companyId, {
      employeeId: employee1.id,
      reviewPeriod: testPeriodQ1,
    })
    assert.equal(reviews.length, 1)
    const review = reviews[0]!
    assert.ok(review.employee, 'Must include employee object')
    assert.ok(review.reviewer, 'Must include reviewer object')
    assert.equal(review.reviewer?.id, reviewerEmployee.id)
  })

  // ─── 4. TRAINING: Program creation with capacity ───────────────────────────
  await t.test('4. Creates training program with capacity limit', async () => {
    const program = await hrService.createTrainingProgram(companyId, {
      title: 'TEST_ADVANCED_DIAMOND_GRADING_WORKSHOP',
      category: 'GEMOLOGY',
      trainer: 'GIA Senior Instructor',
      capacity: 1, // capacity of 1 to test full capacity enforcement
      location: 'Training Hall B',
      startDate: '2026-11-01',
      endDate: '2026-11-03',
      description: 'Hands-on diamond color, clarity and proportions grading',
    })

    assert.ok(program.id, 'Training program must have an ID')
    assert.equal(program.capacity, 1)
    testProgramId = program.id
  })

  await t.test('4a. Restricts a branch program to its branch scope', async () => {
    const first = await prisma.branch.create({ data: { companyId, name: `TEST_TRAINING_BRANCH_A_${Date.now()}` }, select: { id: true } })
    const second = await prisma.branch.create({ data: { companyId, name: `TEST_TRAINING_BRANCH_B_${Date.now()}` }, select: { id: true } })
    testBranchIds.push(first.id, second.id)
    const program = await hrService.createTrainingProgram(companyId, { title: 'TEST_BRANCH_SCOPED_TRAINING', category: 'SAFETY', branchId: first.id })
    scopedProgramId = program.id
    assert.equal((await hrService.getTrainingProgramById(companyId, program.id, first.id)).branchId, first.id)
    await assert.rejects(() => hrService.getTrainingProgramById(companyId, program.id, second.id), NotFoundError)
  })

  // ─── 5. TRAINING: Enroll employee and view participants ────────────────────
  await t.test('5. Enrolls participant and retrieves participants list', async () => {
    const participant = await hrService.enrollParticipant(companyId, testProgramId, employee1.id)
    assert.ok(participant.id, 'Participant enrollment must be created')
    assert.equal(participant.attendanceStatus, 'ENROLLED')
    assert.equal(participant.certificationStatus, 'PENDING')

    // Retrieve program details and check participants list
    const program = await hrService.getTrainingProgramById(companyId, testProgramId)
    assert.equal(program.participants.length, 1)
    assert.equal(program.participants[0]!.employee.id, employee1.id)
  })

  await t.test('5a. Records separate attendance for multiple training days', async () => {
    await hrService.recordTrainingAttendance(companyId, testProgramId, '2026-11-01', [{ employeeId: employee1.id, status: 'PRESENT', checkIn: '09:05', checkOut: '17:00' }])
    await hrService.recordTrainingAttendance(companyId, testProgramId, '2026-11-02', [{ employeeId: employee1.id, status: 'LATE', checkIn: '09:25' }])
    await hrService.recordTrainingAttendance(companyId, testProgramId, '2026-11-03', [{ employeeId: employee1.id, status: 'ABSENT' }])
    const history = await hrService.getEmployeeTrainingHistory(companyId, employee1.id)
    const training = history.find((record) => record.programId === testProgramId)
    assert.equal(training?.attendances.length, 3)
    assert.equal(training?.attendancePercentage, 67)
    const emp1 = employee1 as any
    const report = await hrService.getTrainingReport(companyId, {
      ...(emp1.branchId ? { branchId: emp1.branchId } : {}),
      ...(emp1.departmentId ? { departmentId: emp1.departmentId } : {}),
      ...(emp1.designationId ? { designationId: emp1.designationId } : {}),
    })
    assert.ok(report.some((row) => row.programId === testProgramId), 'Training report contains the enrolled employee and program')
  })

  // ─── 6. TRAINING: Duplicate enrollment rejection ───────────────────────────
  await t.test('6. Rejects duplicate enrollment for the same employee', async () => {
    await assert.rejects(
      async () => {
        await hrService.enrollParticipant(companyId, testProgramId, employee1.id)
      },
      (err: any) => {
        assert.ok(err instanceof ConflictError, 'Error must be ConflictError')
        assert.equal(err.message, 'Employee is already enrolled in this training program.')
        return true
      }
    )
  })

  // ─── 7. TRAINING: Capacity validation (FULL program) ───────────────────────
  await t.test('7. Enforces capacity limit and rejects enrollment when full', async () => {
    await assert.rejects(
      async () => {
        // Attempt enrolling second employee when capacity is 1
        await hrService.enrollParticipant(companyId, testProgramId, reviewerEmployee.id)
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError, 'Error must be BadRequestError')
        assert.equal(err.message, 'Training program is at full capacity.')
        return true
      }
    )
  })

  // ─── 8. TRAINING: Update participant status and score ──────────────────────
  await t.test('8. Updates participant attendance status and certification score', async () => {
    await hrService.updateTrainingProgram(companyId, testProgramId, { status: 'ONGOING' })
    await hrService.updateTrainingProgram(companyId, testProgramId, { status: 'COMPLETED' })
    const updated = await hrService.updateParticipantStatus(testProgramId, employee1.id, {
      attendanceStatus: 'COMPLETED',
      score: 96.5,
      certificationStatus: 'CERTIFIED',
      completionDate: '2026-11-03',
    }, companyId)

    assert.equal(updated.attendanceStatus, 'COMPLETED')
    assert.equal(updated.certificationStatus, 'CERTIFIED')
    assert.equal(Number(updated.score), 96.5)
    const assessment = await hrService.saveTrainingAssessment(companyId, testProgramId, employee1.id, {
      marks: 96.5,
      result: 'PASS',
      trainerFeedback: 'Excellent practical work',
      completedAt: '2026-11-03',
    })
    assert.equal(assessment.result, 'PASS')
    const certificate = await hrService.saveTrainingCertificate(companyId, testProgramId, employee1.id,
      { fileName: 'test-certificate.pdf', filePath: 'uploads/training-certificates/test-certificate.pdf', mimeType: 'application/pdf' },
      { issueDate: '2026-11-03', expiryDate: '2028-11-03' })
    assert.equal(certificate.fileName, 'test-certificate.pdf')
  })

  // ─── 9. TRAINING: Remove participant and program cleanup ───────────────────
  await t.test('9. Removes participant and cleans up test training program', async () => {
    await hrService.removeParticipant(companyId, testProgramId, employee1.id)

    const program = await hrService.getTrainingProgramById(companyId, testProgramId)
    assert.equal(program.participants.length, 1, 'Cancelled enrollment remains available as training history')
    assert.equal(program.participants[0]?.attendanceStatus, 'CANCELLED')
    assert.equal(program.participants[0]?.attendances.length, 3, 'Attendance history must remain attached to cancelled enrollment')

    // Clean up test program
    await prisma.trainingProgram.delete({ where: { id: testProgramId } })

    // Clean up test reviews
    await prisma.performanceReview.deleteMany({
      where: {
        companyId,
        employeeId: employee1.id,
        reviewPeriod: { in: [testPeriodQ1, testPeriodQ2] },
      },
    })
  })
})

