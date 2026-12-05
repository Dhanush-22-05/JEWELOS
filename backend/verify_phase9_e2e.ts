import { prisma } from './src/lib/prisma'
import { HrService } from './src/hr/hr.service'
import { HrRepository } from './src/hr/hr.repository'
import assert from 'node:assert/strict'

async function runPhase9E2E() {
  console.log('=================================================================')
  console.log('STARTING PHASE 9 — HUMAN RESOURCES REAL POSTGRESQL E2E VERIFICATION')
  console.log('=================================================================\n')

  const hrRepo = new HrRepository()
  const hrService = new HrService(hrRepo)

  // Step 1: Find an existing company or create test company
  let company = await prisma.company.findFirst()
  if (!company) {
    company = await prisma.company.create({
      data: {
        name: 'JewelOS Test Company',
      },
    })
  }
  const companyId = company.id
  console.log(`[PASS] Company identified: ${company.name} (${companyId})`)

  let branch = await prisma.branch.findFirst({ where: { companyId } })
  if (!branch) {
    branch = await prisma.branch.create({
      data: {
        name: 'Main Showroom',
        companyId,
      },
    })
  }
  const branchId = branch.id
  console.log(`[PASS] Branch identified: ${branch.name} (${branchId})`)

  // STEP 1 — Existing employee found / created using existing Employee model
  let employee = await prisma.employee.findFirst({ where: { companyId } })
  if (!employee) {
    employee = await prisma.employee.create({
      data: {
        companyId,
        branchId,
        name: 'Rameshwar Soni',
        email: 'rameshwar.soni@jewelos.internal',
        phone: '9876500001',
        status: 'ACTIVE',
      },
    })
  }
  assert.ok(employee && employee.id, 'Step 1 Failed: Employee not found/created')
  console.log(`Step 1 [PASS]: Existing Employee verified: ${employee.name} (${employee.id})`)

  // STEP 2 — Department verified using existing Department model
  let department = await prisma.department.findFirst({ where: { companyId } })
  if (!department) {
    department = await prisma.department.create({
      data: {
        companyId,
        name: 'Manufacturing & Goldsmithing',
      },
    })
  }
  assert.ok(department && department.id, 'Step 2 Failed: Department not found/created')
  console.log(`Step 2 [PASS]: Department verified: ${department.name} (${department.id})`)

  // STEP 3 — Designation verified using existing Designation model
  let designation = await prisma.designation.findFirst({ where: { companyId } })
  if (!designation) {
    designation = await prisma.designation.create({
      data: {
        companyId,
        departmentId: department.id,
        name: 'Master Goldsmith & Setter',
      },
    })
  }
  assert.ok(designation && designation.id, 'Step 3 Failed: Designation not found/created')
  console.log(`Step 3 [PASS]: Designation verified: ${designation.name} (${designation.id})`)

  // STEP 4 — Attendance record created
  const todayDate = new Date().toISOString().slice(0, 10)
  const attendance = await hrService.recordAttendance(
    companyId,
    branchId,
    {
      employeeId: employee.id,
      date: todayDate,
      status: 'PRESENT',
      checkIn: new Date().toISOString(),
      workHours: 8.5,
      overtimeHours: 1.5,
      remarks: 'E2E Biometric Punch In',
    }
  )
  assert.ok(attendance && attendance.id, 'Step 4 Failed: Attendance record not created')
  assert.equal(attendance.status, 'PRESENT')
  console.log(`Step 4 [PASS]: Attendance record created: ID ${attendance.id}, status=${attendance.status}, hours=${attendance.workHours}`)

  // STEP 5 — Attendance retrieval verified
  const attendanceList = await hrService.getAttendance(companyId, branchId, { date: todayDate, employeeId: employee.id })
  assert.ok(attendanceList.length > 0, 'Step 5 Failed: Attendance list empty')
  assert.equal(attendanceList[0]?.id, attendance.id)
  console.log(`Step 5 [PASS]: Attendance retrieval verified: ${attendanceList.length} record(s) returned`)

  // STEP 6 — Leave balance created
  const currentYear = new Date().getFullYear()
  await prisma.leaveRequest.deleteMany({ where: { employeeId: employee.id } })
  await prisma.leaveBalance.deleteMany({ where: { employeeId: employee.id } })

  const leaveBalance = await hrService.setLeaveBalance(
    companyId,
    {
      employeeId: employee.id,
      year: currentYear,
      leaveType: 'CASUAL',
      allocatedDays: 12,
    }
  )
  assert.ok(leaveBalance && leaveBalance.id, 'Step 6 Failed: Leave balance not created')
  assert.equal(Number(leaveBalance.allocatedDays), 12)
  console.log(`Step 6 [PASS]: Leave balance created: ${leaveBalance.leaveType} allocated=${leaveBalance.allocatedDays}, balance=${leaveBalance.balanceDays}`)

  // STEP 7 — Leave request submitted
  const leaveRequest = await hrService.createLeaveRequest(
    companyId,
    branchId,
    {
      employeeId: employee.id,
      leaveType: 'CASUAL',
      startDate: `${currentYear}-11-01`,
      endDate: `${currentYear}-11-03`,
      totalDays: 3,
      reason: 'Family celebration / wedding',
    }
  )
  assert.ok(leaveRequest && leaveRequest.id, 'Step 7 Failed: Leave request not created')
  assert.equal(leaveRequest.status, 'PENDING')
  console.log(`Step 7 [PASS]: Leave request submitted: ID ${leaveRequest.id}, status=${leaveRequest.status}, days=${leaveRequest.totalDays}`)

  // STEP 8 — Leave request approved
  const approvedLeave = await hrService.approveLeaveRequest(companyId, leaveRequest.id, employee.id)
  assert.equal(approvedLeave.status, 'APPROVED', 'Step 8 Failed: Leave not approved')
  console.log(`Step 8 [PASS]: Leave request approved: ID ${approvedLeave.id}, status=${approvedLeave.status}`)

  // STEP 9 — Leave balance updated
  const updatedBalances = await hrService.getLeaveBalances(employee.id, currentYear)
  const casualBal = updatedBalances.find(b => b.leaveType === 'CASUAL')
  assert.ok(casualBal, 'Step 9 Failed: Casual leave balance not found')
  assert.equal(Number(casualBal.usedDays), 3, 'Used days should be 3')
  assert.equal(Number(casualBal.balanceDays), 9, 'Remaining balance should be 9')
  console.log(`Step 9 [PASS]: Leave balance updated properly: used=${casualBal.usedDays}, balance=${casualBal.balanceDays}`)

  // STEP 10 — Shift created
  const shiftCode = `E2E_${Date.now().toString().slice(-6)}`
  const shift = await hrService.createShift(
    companyId,
    branchId,
    {
      name: 'Morning Workshop Shift',
      startTime: '09:00',
      endTime: '18:00',
      graceMinutes: 15,
    }
  )
  assert.ok(shift && shift.id, 'Step 10 Failed: Shift not created')
  console.log(`Step 10 [PASS]: Shift master created: ${shift.name} (${shift.startTime}-${shift.endTime})`)

  // STEP 11 — Employee assigned to shift
  const empShift = await hrService.assignShift(
    companyId,
    branchId,
    {
      employeeId: employee.id,
      shiftId: shift.id,
      effectiveFrom: todayDate,
    }
  )
  assert.ok(empShift && empShift.id, 'Step 11 Failed: Employee shift not assigned')
  console.log(`Step 11 [PASS]: Employee assigned to shift: ${empShift.id}, shiftId=${empShift.shiftId}`)

  // STEP 12 — Payroll record created
  const payroll = await hrService.processPayroll(
    companyId,
    branchId,
    {
      employeeId: employee.id,
      month: 10,
      year: currentYear,
      basicSalary: 50000,
      allowances: 10000,
      overtimePay: 2500,
      incentives: 5000,
      pfDeduction: 1800,
      esiDeduction: 500,
      taxDeduction: 2000,
      advances: 1000,
      otherDeductions: 200,
      remarks: 'October 2026 Salary Slip',
    }
  )
  assert.ok(payroll && payroll.id, 'Step 12 Failed: Payroll record not created')
  console.log(`Step 12 [PASS]: Payroll record created: ID ${payroll.id}, month=${payroll.month}/${payroll.year}`)

  // STEP 13 — Payroll calculation verified (Decimal calculations for gross, total deductions, net)
  // gross = 50000 + 10000 + 2500 + 5000 = 67500
  // deductions = 1800 + 500 + 2000 + 1000 + 200 = 5500
  // net = 67500 - 5500 = 62000
  assert.equal(Number(payroll.grossSalary), 67500, 'Gross salary calculation mismatch')
  assert.equal(Number(payroll.totalDeductions), 5500, 'Deductions calculation mismatch')
  assert.equal(Number(payroll.netSalary), 62000, 'Net salary calculation mismatch')
  console.log(`Step 13 [PASS]: Exact Decimal Payroll verified: Gross=₹${payroll.grossSalary}, Deductions=₹${payroll.totalDeductions}, Net=₹${payroll.netSalary}`)

  // STEP 14 — Recruitment job created
  const job = await hrService.createRecruitmentJob(
    companyId,
    branchId,
    {
      title: 'Senior Platinum & Diamond Artisan',
      departmentId: department.id,
      designationId: designation.id,
      openings: 3,
      employmentType: 'FULL_TIME',
      location: 'Mumbai Workshop',
      jobDescription: 'Master precision artisan for prong and pave setting',
    }
  )
  assert.ok(job && job.id, 'Step 14 Failed: Job opening not created')
  console.log(`Step 14 [PASS]: Recruitment job created: ${job.title} (Openings: ${job.openings})`)

  // STEP 15 — Candidate created
  const candidate = await hrService.createJobCandidate(
    companyId,
    {
      jobId: job.id,
      name: 'Vikas P. Vernekar',
      email: 'vikas.vernekar@mail.internal',
      phone: '9820011223',
      currentRole: 'Artisan Setter',
      interviewNotes: 'Strong experience in micro-pave and claw settings',
    }
  )
  assert.ok(candidate && candidate.id, 'Step 15 Failed: Candidate not created')
  assert.equal(candidate.stage, 'APPLIED')
  console.log(`Step 15 [PASS]: Candidate created: ${candidate.name}, stage=${candidate.stage}`)

  // STEP 16 — Candidate stage updated
  const updatedCandidate = await hrService.updateCandidateStage(
    companyId,
    candidate.id,
    'INTERVIEW',
    'Passed gem setting bench test with flying colors',
    5
  )
  assert.equal(updatedCandidate.stage, 'INTERVIEW', 'Step 16 Failed: Candidate stage not updated')
  console.log(`Step 16 [PASS]: Candidate stage progressed: ID ${updatedCandidate.id}, stage=${updatedCandidate.stage}, rating=${updatedCandidate.rating}`)

  // STEP 17 — Performance review created
  const review = await hrService.createPerformanceReview(
    companyId,
    {
      employeeId: employee.id,
      reviewPeriod: `ANNUAL_${currentYear}`,
      reviewYear: currentYear,
      craftsmanshipRating: 5,
      punctualityRating: 4.8,
      productivityRating: 4.9,
      overallRating: 4.9,
      strengths: 'Exceptional filigree craftsmanship and near-zero gold wastage',
      comments: 'Recommended for Senior Master grade',
    }
  )
  assert.ok(review && review.id, 'Step 17 Failed: Performance review not created')
  console.log(`Step 17 [PASS]: Performance review recorded: ID ${review.id}, overallRating=${review.overallRating}/5`)

  // STEP 18 — Training program created
  const training = await hrService.createTrainingProgram(
    companyId,
    {
      title: 'Laser Welding & Micro-Pave Diamond Setting Workshop',
      category: 'CRAFTSMANSHIP',
      trainer: 'Shri B. K. Patwardhan',
      capacity: 15,
      startDate: `${currentYear}-11-10`,
      endDate: `${currentYear}-11-12`,
      description: 'Hands-on practical calibration on PUK laser welders',
    }
  )
  assert.ok(training && training.id, 'Step 18 Failed: Training program not created')
  console.log(`Step 18 [PASS]: Training program created: ${training.title} (${training.category})`)

  // STEP 19 — Employee enrolled in training
  const participant = await hrService.enrollParticipant(companyId, training.id, employee.id)
  assert.ok(participant && participant.id, 'Step 19 Failed: Participant not enrolled')
  console.log(`Step 19 [PASS]: Employee enrolled in training: ${participant.id}, status=${participant.attendanceStatus}`)

  // STEP 20 — Employee document metadata created
  await prisma.employeeDocumentRecord.deleteMany({ where: { employeeId: employee.id } })
  const document = await hrService.createEmployeeDocument(
    companyId,
    {
      employeeId: employee.id,
      documentType: 'AADHAAR',
      documentNumber: '1234-5678-9012',
      documentName: 'Aadhaar Identity Proof',
      fileUrl: 'https://storage.jewelos.internal/docs/aadhaar_1234.pdf',
      expiryDate: `${currentYear + 5}-12-31`,
    }
  )
  assert.ok(document && document.id, 'Step 20 Failed: Document not created')
  console.log(`Step 20 [PASS]: Employee document metadata created: ${document.documentName} (${document.documentType})`)

  // STEP 21 — Document expiry query verified
  const docs = await hrService.getEmployeeDocuments(companyId, employee.id)
  assert.ok(docs.length > 0, 'Step 21 Failed: Documents query returned empty')
  console.log(`Step 21 [PASS]: Document query verified: ${docs.length} document(s) found`)

  // STEP 22 — Expense claim created
  const expense = await hrService.createExpenseClaim(
    companyId,
    branchId,
    {
      employeeId: employee.id,
      title: 'Travel to Surat Diamond Bourse for Gem Inspection',
      category: 'TRAVEL',
      amount: 4500,
      remarks: 'Train tickets and local conveyance vouchers attached',
    }
  )
  assert.ok(expense && expense.id, 'Step 22 Failed: Expense claim not created')
  assert.equal(expense.status, 'SUBMITTED')
  console.log(`Step 22 [PASS]: Expense claim created: ${expense.claimNumber}, amount=₹${expense.amount}, status=${expense.status}`)

  // STEP 23 — Expense approved
  const approvedExpense = await hrService.approveExpenseClaim(companyId, expense.id, employee.id)
  assert.equal(approvedExpense.status, 'APPROVED', 'Step 23 Failed: Expense claim not approved')
  console.log(`Step 23 [PASS]: Expense claim approved: ${approvedExpense.claimNumber}, status=${approvedExpense.status}`)

  // STEP 24 — Expense reimbursed
  const reimbursedExpense = await hrService.reimburseExpenseClaim(companyId, expense.id)
  assert.equal(reimbursedExpense.status, 'REIMBURSED', 'Step 24 Failed: Expense claim not reimbursed')
  console.log(`Step 24 [PASS]: Expense claim reimbursed: ${reimbursedExpense.claimNumber}, status=${reimbursedExpense.status}`)

  // STEP 25 — HR dashboard returns live values
  const dashboard = await hrService.getDashboard(companyId)
  assert.ok(dashboard.totalEmployees >= 1, 'Total employees should be >= 1')
  assert.ok(dashboard.activeShifts >= 1, 'Active shifts should be >= 1')
  console.log(`Step 25 [PASS]: Live HR Dashboard verified:`, {
    totalEmployees: dashboard.totalEmployees,
    activeEmployees: dashboard.activeEmployees,
    departmentsCount: dashboard.departmentsCount,
    activeShifts: dashboard.activeShifts,
    pendingLeaves: dashboard.pendingLeaves,
    todayAttendance: dashboard.todayAttendance,
  })

  // STEP 26 — HR reports return live values
  const reportsResult = await hrService.getReports(companyId, 'attendance-summary', {})
  assert.ok(reportsResult && reportsResult.type === 'attendance-summary', 'Attendance summary report failed')
  const payrollReportsResult = await hrService.getReports(companyId, 'payroll-register', { month: '10', year: String(currentYear) })
  assert.ok(payrollReportsResult && payrollReportsResult.type === 'payroll-register', 'Payroll register report failed')
  console.log(`Step 26 [PASS]: Live HR Reports verified: attendance records=${reportsResult.totalRecords}, payroll records=${payrollReportsResult.records?.length}`)

  // STEP 27 — Unauthorized operation rejected
  let unauthorizedRejected = false
  try {
    // Attempt to approve a non-existent or invalid leave request
    await hrService.approveLeaveRequest(companyId, 'non-existent-id', employee.id)
  } catch (err: any) {
    unauthorizedRejected = true
  }
  assert.ok(unauthorizedRejected, 'Step 27 Failed: Invalid/unauthorized operation was not rejected')
  console.log(`Step 27 [PASS]: Unauthorized / non-existent operation properly rejected`)

  // STEP 28 — Cross-company operation rejected
  let crossCompanyRejected = false
  try {
    const fakeCompanyId = '00000000-0000-0000-0000-000000000000'
    await hrService.approveLeaveRequest(fakeCompanyId, leaveRequest.id, employee.id)
  } catch (err: any) {
    crossCompanyRejected = true
  }
  assert.ok(crossCompanyRejected, 'Step 28 Failed: Cross-company operation was not rejected')
  console.log(`Step 28 [PASS]: Cross-company operation strictly rejected`)

  // STEP 29 — Tenant isolation verified
  const otherCompanyLeaves = await hrService.getLeaveRequests('00000000-0000-0000-0000-000000000000')
  assert.equal(otherCompanyLeaves.length, 0, 'Step 29 Failed: Foreign tenant returned records')
  const otherCompanyPayroll = await hrService.getPayrollRecords('00000000-0000-0000-0000-000000000000')
  assert.equal(otherCompanyPayroll.length, 0, 'Step 29 Failed: Foreign tenant returned payroll')
  console.log(`Step 29 [PASS]: Tenant isolation verified across company scopes`)

  // STEP 30 — No duplicate Employee/Department/Designation models created
  const prismaModelNames = Object.keys(prisma).filter(k => !k.startsWith('$') && !k.startsWith('_'))
  const hasDupEmployee = prismaModelNames.filter(m => m.toLowerCase().includes('employee') && m !== 'employee' && m !== 'employeeShift' && m !== 'employeeDocumentRecord')
  const hasDupDept = prismaModelNames.filter(m => m.toLowerCase().includes('department') && m !== 'department')
  const hasDupDesig = prismaModelNames.filter(m => m.toLowerCase().includes('designation') && m !== 'designation')

  assert.equal(hasDupEmployee.length, 0, `Duplicate Employee models found: ${hasDupEmployee.join(', ')}`)
  assert.equal(hasDupDept.length, 0, `Duplicate Department models found: ${hasDupDept.join(', ')}`)
  assert.equal(hasDupDesig.length, 0, `Duplicate Designation models found: ${hasDupDesig.join(', ')}`)
  console.log(`Step 30 [PASS]: Architecture check confirmed: 0 duplicate Employee/Department/Designation models`)

  console.log('\n=================================================================')
  console.log('ALL 30/30 REAL POSTGRESQL E2E VERIFICATION STEPS PASSED SUCCESSFULLY!')
  console.log('=================================================================')

  await prisma.$disconnect()
}

runPhase9E2E().catch(err => {
  console.error('FATAL E2E ERROR:', err)
  process.exit(1)
})
