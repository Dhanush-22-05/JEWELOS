import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { prisma } from '../lib/prisma'
import { HrService } from './hr.service'
import { HrRepository } from './hr.repository'
import { ConflictError, BadRequestError, NotFoundError, ForbiddenError } from '../common/errors/app-error'

test('JEWELOS HR TRAINING REPORTS END-TO-END WORKFLOW SUITE', async (t) => {
  const hrRepo = new HrRepository()
  const hrService = new HrService(hrRepo)

  // 1. Fetch Company
  const company = await prisma.company.findFirst({ select: { id: true } })
  assert.ok(company, 'Company must exist in DB')
  const companyId = company.id

  // 2. Fetch or create Departments & Designations
  let dept = await prisma.department.findFirst({ where: { companyId, status: 'ACTIVE' } })
  if (!dept) {
    dept = await prisma.department.create({
      data: { companyId, name: `TEST_DEPT_${Date.now()}`, status: 'ACTIVE' }
    })
  }

  let desig = await prisma.designation.findFirst({ where: { companyId, status: 'ACTIVE' } })
  if (!desig) {
    desig = await prisma.designation.create({
      data: { companyId, name: `TEST_DESIG_${Date.now()}`, departmentId: dept.id, status: 'ACTIVE' }
    })
  }

  // 3. Create Branches for Scope Testing
  const branch1 = await prisma.branch.create({
    data: { companyId, name: `TRAIN_BRANCH_A_${Date.now()}` }
  })
  const branch2 = await prisma.branch.create({
    data: { companyId, name: `TRAIN_BRANCH_B_${Date.now()}` }
  })

  // 4. Create Employee with Department & Designation
  const employee = await prisma.employee.create({
    data: {
      companyId,
      branchId: branch1.id,
      departmentId: dept.id,
      designationId: desig.id,
      name: `Trainee Artisan ${Date.now()}`,
      phone: `998877${Math.floor(1000 + Math.random() * 9000)}`,
      email: `trainee.${Date.now()}@jewelos.internal`,
      status: 'ACTIVE',
    },
    include: { department: true, designation: true, branch: true }
  })

  const otherBranchEmployee = await prisma.employee.create({
    data: {
      companyId,
      branchId: branch2.id,
      name: `Other Branch Employee ${Date.now()}`,
      phone: `998811${Math.floor(1000 + Math.random() * 9000)}`,
      status: 'ACTIVE',
    }
  })

  let programId = ''
  const testCertFile = path.resolve(process.cwd(), 'uploads', 'training-certificates', `test-workflow-${Date.now()}.pdf`)

  t.after(async () => {
    if (fs.existsSync(testCertFile)) fs.unlinkSync(testCertFile)
    if (programId) {
      await prisma.trainingProgram.deleteMany({ where: { id: programId } })
    }
    await prisma.employee.deleteMany({ where: { id: { in: [employee.id, otherBranchEmployee.id] } } })
    await prisma.branch.deleteMany({ where: { id: { in: [branch1.id, branch2.id] } } })
  })

  // ─── STEP 1: Create Program & Verify Duplicate Program Prevention ─────────
  await t.test('1. Program creation and accidental duplicate prevention', async () => {
    const title = `Diamond Setting Workshop ${Date.now()}`
    const prog = await hrService.createTrainingProgram(companyId, {
      title,
      category: 'CRAFTSMANSHIP',
      trainer: 'Master Setter Anand',
      capacity: 10,
      branchId: branch1.id,
      startDate: '2026-11-10',
      endDate: '2026-11-15',
      description: 'Hands-on micro-pave setting training',
    })
    assert.ok(prog.id)
    programId = prog.id

    // Attempt creating identical active program in same branch
    await assert.rejects(
      async () => {
        await hrService.createTrainingProgram(companyId, {
          title,
          category: 'CRAFTSMANSHIP',
          branchId: branch1.id,
        })
      },
      (err: any) => {
        assert.ok(err instanceof ConflictError)
        assert.match(err.message, /already scheduled/i)
        return true
      }
    )
  })

  // ─── STEP 2: Enroll Employee & Verify Duplicate Enrollment Prevention ─────
  await t.test('2. Enroll employee and verify duplicate enrollment prevention', async () => {
    const enrollment = await hrService.enrollParticipant(companyId, programId, employee.id, branch1.id)
    assert.ok(enrollment.id)
    assert.equal(enrollment.attendanceStatus, 'ENROLLED')
    assert.equal(enrollment.certificationStatus, 'PENDING')

    // Cannot enroll again in same program
    await assert.rejects(
      async () => {
        await hrService.enrollParticipant(companyId, programId, employee.id, branch1.id)
      },
      (err: any) => {
        assert.ok(err instanceof ConflictError)
        assert.match(err.message, /already enrolled/i)
        return true
      }
    )

    // Cannot enroll employee from other branch in branch-scoped program
    await assert.rejects(
      async () => {
        await hrService.enrollParticipant(companyId, programId, otherBranchEmployee.id, branch1.id)
      },
      (err: any) => {
        assert.ok(err instanceof BadRequestError)
        return true
      }
    )
  })

  // ─── STEP 3: Record Attendance & Calculate Attendance Percentage ───────────
  await t.test('3. Record session attendance (Present, Absent, Late) and calculate percentage', async () => {
    // Day 1: Present
    await hrService.recordTrainingAttendance(companyId, programId, '2026-11-10', [
      { employeeId: employee.id, status: 'PRESENT', checkIn: '09:00', checkOut: '17:00', notes: 'Punctual' }
    ], branch1.id)

    // Day 2: Late
    await hrService.recordTrainingAttendance(companyId, programId, '2026-11-11', [
      { employeeId: employee.id, status: 'LATE', checkIn: '09:30', checkOut: '17:00', notes: 'Arrived 30m late' }
    ], branch1.id)

    // Day 3: Absent
    await hrService.recordTrainingAttendance(companyId, programId, '2026-11-12', [
      { employeeId: employee.id, status: 'ABSENT', notes: 'Sick leave' }
    ], branch1.id)

    // Report should calculate 2 out of 3 sessions = 67%
    const report = await hrService.getTrainingReport(companyId, { programId, branchId: branch1.id })
    assert.equal(report.length, 1)
    const row = report[0]!
    assert.equal(row.attendances.length, 3)
    assert.equal(row.attendancePercentage, 67)
    // Auto-progress from ENROLLED to ATTENDED (In Progress)
    assert.equal(row.attendanceStatus, 'ATTENDED')
  })

  // ─── STEP 4: Assessment Management (Pass, Fail, Pending, Evaluator, Score) ─
  await t.test('4. Assessment management with marks, maxMarks, evaluator and auto-status update', async () => {
    await hrService.updateTrainingProgram(companyId, programId, { status: 'ONGOING' }, branch1.id)

    // Assessment: 45 out of 50 = 90% PASS
    const assessment = await hrService.saveTrainingAssessment(companyId, programId, employee.id, {
      marks: 45,
      maxMarks: 50,
      result: 'PASS',
      evaluator: 'Master Setter Anand',
      trainerFeedback: 'High precision under stereo microscope',
      completedAt: '2026-11-13'
    }, branch1.id)

    assert.ok(assessment.id)
    assert.equal(assessment.result, 'PASS')
    assert.equal(Number(assessment.marks), 90) // 45/50 = 90%
    assert.match(assessment.trainerFeedback || '', /Master Setter Anand/)

    // Verify report reflects CERTIFIED status
    const report = await hrService.getTrainingReport(companyId, { programId, branchId: branch1.id })
    assert.equal(report[0]?.certificationStatus, 'CERTIFIED')
    assert.equal(report[0]?.assessment?.result, 'PASS')
    assert.equal(Number(report[0]?.score), 90)
  })

  // ─── STEP 5: Certificate Management (Upload, Status, Download) ─────────────
  await t.test('5. Certificate management: upload PDF, verify active status, and download', async () => {
    fs.mkdirSync(path.dirname(testCertFile), { recursive: true })
    fs.writeFileSync(testCertFile, '%PDF-1.4 simulated certificate payload')

    const cert = await hrService.saveTrainingCertificate(companyId, programId, employee.id, {
      fileName: 'diamond-setting-certified.pdf',
      filePath: path.relative(process.cwd(), testCertFile),
      mimeType: 'application/pdf',
    }, {
      issueDate: '2026-11-14',
      expiryDate: '2028-11-14', // 2 years expiry -> ACTIVE
    }, branch1.id)

    assert.ok(cert.id)
    assert.equal(cert.fileName, 'diamond-setting-certified.pdf')

    // Retrieve via service
    const retrieved = await hrService.getTrainingCertificate(companyId, cert.id, branch1.id)
    assert.equal(retrieved.id, cert.id)

    // Scope check: branch2 cannot access certificate of branch1
    await assert.rejects(
      () => hrService.getTrainingCertificate(companyId, cert.id, branch2.id),
      ForbiddenError
    )

    // Check report status
    const report = await hrService.getTrainingReport(companyId, { programId, branchId: branch1.id })
    assert.equal(report[0]?.certificateStatus, 'ACTIVE')
    assert.equal(report[0]?.attendanceStatus, 'COMPLETED')
  })

  // ─── STEP 6: Verify Employee Information (Department & Designation) ────────
  await t.test('6. Training Report includes Employee Department, Designation and Branch without duplicates', async () => {
    const report = await hrService.getTrainingReport(companyId, { programId, branchId: branch1.id })
    assert.equal(report.length, 1)
    const row = report[0]!

    // Employee department and designation must be fully populated
    assert.ok(row.employee)
    assert.equal(row.employee.name, employee.name)
    assert.equal(row.employee.department?.name, dept.name)
    assert.equal(row.employee.designation?.name, desig.name)
    assert.equal(row.employee.branch?.name, branch1.name)

    // Filter by department
    const deptReport = await hrService.getTrainingReport(companyId, { departmentId: dept.id, programId })
    assert.equal(deptReport.length, 1)

    // Filter by non-existent department
    const emptyReport = await hrService.getTrainingReport(companyId, { departmentId: 'non-existent-dept', programId })
    assert.equal(emptyReport.length, 0)
  })
})
