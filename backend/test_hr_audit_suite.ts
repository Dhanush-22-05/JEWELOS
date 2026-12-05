import 'dotenv/config'
import jwt from 'jsonwebtoken'
import assert from 'node:assert/strict'
import { prisma } from './src/lib/prisma'

const API_BASE = 'http://127.0.0.1:3000/api/v1'
const JWT_SECRET = process.env.JWT_SECRET!

interface TestResult {
  category: string
  submodule: string
  testName: string
  passed: boolean
  details?: string
  error?: string
}

const results: TestResult[] = []

function logResult(r: TestResult) {
  results.push(r)
  const tag = r.passed ? '✓ PASS' : '✗ FAIL'
  console.log(`[${tag}] [${r.submodule}] ${r.testName}${r.details ? ` - ${r.details}` : ''}${r.error ? ` | ERROR: ${r.error}` : ''}`)
}

async function apiFetch(endpoint: string, options: { method?: string; token?: string; body?: any; query?: Record<string, string> } = {}) {
  const method = options.method ?? 'GET'
  let url = `${API_BASE}${endpoint}`
  if (options.query) {
    const q = new URLSearchParams(options.query).toString()
    if (q) url += `?${q}`
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`
  }

  const res = await fetch(url, {
    method,
    headers,
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  })

  let json: any = null
  try {
    json = await res.json()
  } catch {
    // response not JSON
  }

  return { status: res.status, ok: res.ok, data: json }
}

async function runAudit() {
  console.log('======================================================================')
  console.log('JEWELOS HUMAN RESOURCES — FULL END-TO-END FUNCTIONAL AUDIT')
  console.log('======================================================================')

  const timestamp = Date.now()
  const createdIds: {
    companyId?: string
    companyBId?: string
    userBId?: string
    roleBId?: string
    departmentId?: string
    designationId?: string
    employeeId?: string
    reportingManagerId?: string
    shiftId?: string
    employeeShiftId?: string
    leaveRequestId?: string
    payrollRecordId?: string
    recruitmentJobId?: string
    candidateId?: string
    performanceReviewId?: string
    trainingProgramId?: string
    documentId?: string
    expenseClaimId?: string
  } = {}

  try {
    // 1. SETUP AUTH & TENANT CONTEXT
    console.log('\n--- 1. AUTHENTICATION & TENANT CONTEXT SETUP ---')
    const ownerUser = await prisma.user.findFirst({
      where: { email: 'sankardhanush93@gmail.com' },
      include: {
        companyMemberships: {
          include: { company: true, role: { include: { permissions: true } } }
        }
      }
    })
    assert.ok(ownerUser, 'Owner user sankardhanush93@gmail.com must exist')
    const primaryCompany = ownerUser.companyMemberships[0]?.company
    assert.ok(primaryCompany, 'Primary company must exist')
    createdIds.companyId = primaryCompany.id

    const primaryBranch = await prisma.branch.findFirst({
      where: { companyId: primaryCompany.id, status: 'ACTIVE' }
    })
    assert.ok(primaryBranch, 'Primary branch must exist')

    const ownerToken = jwt.sign(
      { userId: ownerUser.id, email: ownerUser.email, tokenVersion: ownerUser.tokenVersion },
      JWT_SECRET,
      { expiresIn: '1h' }
    )

    logResult({
      category: 'Auth',
      submodule: 'Setup',
      testName: 'Owner Token Generation',
      passed: true,
      details: `User: ${ownerUser.email}, Company: ${primaryCompany.name}`
    })

    // Create Company B and User B for RBAC / Tenant isolation testing
    const companyB = await prisma.company.create({
      data: { name: `Competitor Jewels Corp ${timestamp}`, status: 'ACTIVE' }
    })
    createdIds.companyBId = companyB.id

    const roleB = await prisma.role.create({
      data: {
        companyId: companyB.id,
        code: `SALES_REP_${timestamp}`,
        name: 'Sales Representative',
        description: 'No HR permissions',
      }
    })
    createdIds.roleBId = roleB.id

    const userB = await prisma.user.create({
      data: {
        name: `Competitor Sales Rep ${timestamp}`,
        email: `sales.rep.${timestamp}@competitor.com`,
        password: '$2a$10$abcdefghijklmnopqrstuvwxyzA1B2C3D4E5F6G7H8I9J0',
        tokenVersion: 1,
      }
    })
    createdIds.userBId = userB.id

    await prisma.userCompanyMembership.create({
      data: {
        userId: userB.id,
        companyId: companyB.id,
        roleId: roleB.id,
      }
    })

    const userBToken = jwt.sign(
      { userId: userB.id, email: userB.email, tokenVersion: userB.tokenVersion },
      JWT_SECRET,
      { expiresIn: '1h' }
    )

    logResult({
      category: 'Auth',
      submodule: 'Setup',
      testName: 'Non-HR Tenant User (Company B) Setup',
      passed: true,
      details: `User B: ${userB.email}, Company B: ${companyB.id}`
    })

    // ─── SUBMODULE 1: HR DASHBOARD ───────────────────────────────────────────
    console.log('\n--- 2. HR DASHBOARD AUDIT ---')
    const dashRes = await apiFetch('/hr/dashboard', { token: ownerToken, query: { companyId: primaryCompany.id } })
    const dashMetrics = dashRes.data?.data
    const dashPass = dashRes.status === 200 &&
      typeof dashMetrics?.totalEmployees === 'number' &&
      typeof dashMetrics?.activeEmployees === 'number' &&
      typeof dashMetrics?.departmentsCount === 'number' &&
      typeof dashMetrics?.activeShifts === 'number' &&
      typeof dashMetrics?.pendingLeaves === 'number' &&
      typeof dashMetrics?.todayAttendance?.present === 'number'

    logResult({
      category: 'Submodule',
      submodule: 'HR Dashboard',
      testName: 'GET /api/v1/hr/dashboard live metrics',
      passed: dashPass,
      details: `Employees: ${dashMetrics?.totalEmployees}, Depts: ${dashMetrics?.departmentsCount}, PendingLeaves: ${dashMetrics?.pendingLeaves}, PresentToday: ${dashMetrics?.todayAttendance?.present}`
    })

    // Compare with direct DB query
    const dbEmpCount = await prisma.employee.count({ where: { companyId: primaryCompany.id } })
    const dbDeptCount = await prisma.department.count({ where: { companyId: primaryCompany.id, status: 'ACTIVE' } })
    const dbMatch = dashMetrics?.totalEmployees === dbEmpCount && dashMetrics?.departmentsCount === dbDeptCount
    logResult({
      category: 'Submodule',
      submodule: 'HR Dashboard',
      testName: 'Dashboard metrics match PostgreSQL database counts exactly',
      passed: dbMatch,
      details: `API totalEmployees (${dashMetrics?.totalEmployees}) == DB count (${dbEmpCount}), API depts (${dashMetrics?.departmentsCount}) == DB count (${dbDeptCount})`
    })

    // ─── SUBMODULE 3: DEPARTMENTS ────────────────────────────────────────────
    console.log('\n--- 3. DEPARTMENTS AUDIT ---')
    // List departments
    const listDeptRes = await apiFetch('/departments', { token: ownerToken, query: { companyId: primaryCompany.id } })
    logResult({
      category: 'Submodule',
      submodule: 'Departments',
      testName: 'GET /api/v1/departments',
      passed: listDeptRes.status === 200 && Array.isArray(listDeptRes.data?.data),
      details: `Returned ${listDeptRes.data?.data?.length} departments`
    })

    // Create department (No departmentCode!)
    const deptName = `Audit Diamond Polishing & QA ${timestamp}`
    const createDeptRes = await apiFetch('/departments', {
      method: 'POST',
      token: ownerToken,
      body: {
        name: deptName,
        description: 'High precision diamond facet polishing and setting verification',
        companyId: primaryCompany.id,
      }
    })
    const deptCreated = createDeptRes.data?.data
    createdIds.departmentId = deptCreated?.id
    const deptNoCode = deptCreated && !('code' in deptCreated) && !('departmentCode' in deptCreated)
    logResult({
      category: 'Submodule',
      submodule: 'Departments',
      testName: 'POST /api/v1/departments creates department without code',
      passed: createDeptRes.status === 201 && !!deptCreated?.id && deptNoCode,
      details: `Created ID: ${deptCreated?.id}, Name: ${deptCreated?.name}`
    })

    // Get department by ID
    const getDeptRes = await apiFetch(`/departments/${deptCreated.id}`, { token: ownerToken })
    logResult({
      category: 'Submodule',
      submodule: 'Departments',
      testName: 'GET /api/v1/departments/:id',
      passed: getDeptRes.status === 200 && getDeptRes.data?.data?.id === deptCreated.id,
      details: `Fetched department: ${getDeptRes.data?.data?.name}`
    })

    // Update department
    const updateDeptRes = await apiFetch(`/departments/${deptCreated.id}`, {
      method: 'PUT',
      token: ownerToken,
      body: {
        name: `${deptName} (Updated)`,
        description: 'Updated department description with ISO 9001 quality compliance',
        status: 'ACTIVE',
      }
    })
    logResult({
      category: 'Submodule',
      submodule: 'Departments',
      testName: 'PUT /api/v1/departments/:id updates department',
      passed: updateDeptRes.status === 200 && updateDeptRes.data?.data?.name.includes('(Updated)')
    })

    // ─── SUBMODULE 4: DESIGNATIONS ───────────────────────────────────────────
    console.log('\n--- 4. DESIGNATIONS AUDIT ---')
    // List designations
    const listDesigRes = await apiFetch('/designations', { token: ownerToken, query: { companyId: primaryCompany.id } })
    logResult({
      category: 'Submodule',
      submodule: 'Designations',
      testName: 'GET /api/v1/designations',
      passed: listDesigRes.status === 200 && Array.isArray(listDesigRes.data?.data),
      details: `Returned ${listDesigRes.data?.data?.length} designations`
    })

    // Create designation (No designationCode!)
    const desigName = `Senior Micro-Pave Master Artisan ${timestamp}`
    const createDesigRes = await apiFetch('/designations', {
      method: 'POST',
      token: ownerToken,
      body: {
        name: desigName,
        description: 'Responsible for 18K and Platinum microscopic pave diamond setting',
        departmentId: deptCreated.id,
        companyId: primaryCompany.id,
      }
    })
    const desigCreated = createDesigRes.data?.data
    createdIds.designationId = desigCreated?.id
    const desigNoCode = desigCreated && !('code' in desigCreated) && !('designationCode' in desigCreated)
    logResult({
      category: 'Submodule',
      submodule: 'Designations',
      testName: 'POST /api/v1/designations creates designation without code',
      passed: createDesigRes.status === 201 && !!desigCreated?.id && desigNoCode,
      details: `Created ID: ${desigCreated?.id}, Name: ${desigCreated?.name}`
    })

    // Get designation by ID
    const getDesigRes = await apiFetch(`/designations/${desigCreated.id}`, { token: ownerToken })
    logResult({
      category: 'Submodule',
      submodule: 'Designations',
      testName: 'GET /api/v1/designations/:id',
      passed: getDesigRes.status === 200 && getDesigRes.data?.data?.id === desigCreated.id,
      details: `Fetched designation: ${getDesigRes.data?.data?.name}`
    })

    // Update designation
    const updateDesigRes = await apiFetch(`/designations/${desigCreated.id}`, {
      method: 'PUT',
      token: ownerToken,
      body: {
        name: `${desigName} (Grade I)`,
        description: 'Certified Master Artisan Grade I',
        status: 'ACTIVE',
      }
    })
    logResult({
      category: 'Submodule',
      submodule: 'Designations',
      testName: 'PUT /api/v1/designations/:id updates designation',
      passed: updateDesigRes.status === 200 && updateDesigRes.data?.data?.name.includes('(Grade I)')
    })

    // ─── SUBMODULE 2: EMPLOYEES ──────────────────────────────────────────────
    console.log('\n--- 5. EMPLOYEES AUDIT ---')
    // List employees
    const listEmpRes = await apiFetch('/employees', { token: ownerToken, query: { companyId: primaryCompany.id } })
    logResult({
      category: 'Submodule',
      submodule: 'Employees',
      testName: 'GET /api/v1/employees',
      passed: listEmpRes.status === 200 && Array.isArray(listEmpRes.data?.data),
      details: `Returned ${listEmpRes.data?.data?.length} employees`
    })

    // Create Manager Employee
    const mgrPhone = `98${Math.floor(10000000 + Math.random() * 90000000)}`
    const mgrRes = await apiFetch('/employees', {
      method: 'POST',
      token: ownerToken,
      body: {
        name: `Production Supervisor Vikram ${timestamp}`,
        phone: mgrPhone,
        email: `vikram.${timestamp}@jewelos.local`,
        dateOfJoining: '2026-01-15',
        status: 'ACTIVE',
        departmentId: deptCreated.id,
        designationId: desigCreated.id,
        branchId: primaryBranch.id,
        companyId: primaryCompany.id,
        address: '102 Karigar Colony, Zaveri Bazaar',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400002',
      }
    })
    const mgrEmp = mgrRes.data?.data
    createdIds.reportingManagerId = mgrEmp?.id
    logResult({
      category: 'Submodule',
      submodule: 'Employees',
      testName: 'POST /api/v1/employees creates reporting manager',
      passed: mgrRes.status === 201 && !!mgrEmp?.id,
      details: `Manager ID: ${mgrEmp?.id}, Name: ${mgrEmp?.name}`
    })

    // Create Staff Employee with reporting manager link (No employeeCode!)
    const empPhone = `97${Math.floor(10000000 + Math.random() * 90000000)}`
    const createEmpRes = await apiFetch('/employees', {
      method: 'POST',
      token: ownerToken,
      body: {
        name: `Senior Artisan Devendra ${timestamp}`,
        phone: empPhone,
        email: `devendra.${timestamp}@jewelos.local`,
        dateOfJoining: '2026-03-01',
        status: 'ACTIVE',
        departmentId: deptCreated.id,
        designationId: desigCreated.id,
        reportingManagerId: mgrEmp.id,
        branchId: primaryBranch.id,
        companyId: primaryCompany.id,
        address: '404 Jewellers Enclave, Kalbadevi',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400002',
        emergencyContact: { name: 'Kavita Devendra', relation: 'Spouse', phone: '9820011223' },
        notes: 'Specialist in emerald and ruby claw setting',
      }
    })
    const empCreated = createEmpRes.data?.data
    createdIds.employeeId = empCreated?.id
    const empNoCode = empCreated && !('employeeCode' in empCreated) && !('code' in empCreated)
    logResult({
      category: 'Submodule',
      submodule: 'Employees',
      testName: 'POST /api/v1/employees creates employee without employeeCode',
      passed: createEmpRes.status === 201 && !!empCreated?.id && empNoCode,
      details: `Employee ID: ${empCreated?.id}, Manager: ${empCreated?.reportingManagerId}`
    })

    // Get employee by ID
    const getEmpRes = await apiFetch(`/employees/${empCreated.id}`, { token: ownerToken })
    const fetchedEmp = getEmpRes.data?.data
    logResult({
      category: 'Submodule',
      submodule: 'Employees',
      testName: 'GET /api/v1/employees/:id with relations',
      passed: getEmpRes.status === 200 && fetchedEmp?.id === empCreated.id && fetchedEmp?.department?.id === deptCreated.id,
      details: `Fetched: ${fetchedEmp?.name}, Dept: ${fetchedEmp?.department?.name}, Manager: ${fetchedEmp?.reportingManager?.name}`
    })

    // Update employee
    const updateEmpRes = await apiFetch(`/employees/${empCreated.id}`, {
      method: 'PUT',
      token: ownerToken,
      body: {
        name: `Master Artisan Devendra ${timestamp} (Senior)`,
        notes: 'Promoted to Senior Lead Artisan with verified skill endorsements',
      }
    })
    logResult({
      category: 'Submodule',
      submodule: 'Employees',
      testName: 'PUT /api/v1/employees/:id updates employee',
      passed: updateEmpRes.status === 200 && updateEmpRes.data?.data?.name.includes('(Senior)')
    })

    // Toggle employee status
    const toggleRes = await apiFetch(`/employees/${empCreated.id}/toggle-status`, {
      method: 'PATCH',
      token: ownerToken,
      body: { status: 'ON_LEAVE' }
    })
    logResult({
      category: 'Submodule',
      submodule: 'Employees',
      testName: 'PATCH /api/v1/employees/:id/toggle-status',
      passed: toggleRes.status === 200 && toggleRes.data?.data?.status === 'ON_LEAVE'
    })
    // Reset back to ACTIVE
    await apiFetch(`/employees/${empCreated.id}/toggle-status`, {
      method: 'PATCH',
      token: ownerToken,
      body: { status: 'ACTIVE' }
    })

    // ─── SUBMODULE 12: SHIFT MANAGEMENT ──────────────────────────────────────
    console.log('\n--- 6. SHIFT MANAGEMENT AUDIT ---')
    // Create shift master (No shiftCode!)
    const shiftName = `Vault Morning Shift ${timestamp}`
    const createShiftRes = await apiFetch('/hr/shifts', {
      method: 'POST',
      token: ownerToken,
      body: {
        name: shiftName,
        startTime: '08:30',
        endTime: '17:30',
        graceMinutes: 20,
        companyId: primaryCompany.id,
        branchId: primaryBranch.id,
      }
    })
    const shiftCreated = createShiftRes.data?.data
    createdIds.shiftId = shiftCreated?.id
    const shiftNoCode = shiftCreated && !('code' in shiftCreated) && !('shiftCode' in shiftCreated)
    logResult({
      category: 'Submodule',
      submodule: 'Shift Management',
      testName: 'POST /api/v1/hr/shifts creates shift without code',
      passed: createShiftRes.status === 201 && !!shiftCreated?.id && shiftNoCode,
      details: `Shift ID: ${shiftCreated?.id}, Timings: 08:30-17:30, Grace: 20m`
    })

    // List shifts
    const listShiftsRes = await apiFetch('/hr/shifts', { token: ownerToken, query: { companyId: primaryCompany.id } })
    logResult({
      category: 'Submodule',
      submodule: 'Shift Management',
      testName: 'GET /api/v1/hr/shifts lists shifts',
      passed: listShiftsRes.status === 200 && Array.isArray(listShiftsRes.data?.data),
      details: `Found ${listShiftsRes.data?.data?.length} shifts`
    })

    // Assign shift to employee
    const assignShiftRes = await apiFetch('/hr/shifts/assign', {
      method: 'POST',
      token: ownerToken,
      body: {
        employeeId: empCreated.id,
        shiftId: shiftCreated.id,
        effectiveFrom: '2026-10-01',
        effectiveTo: '2026-12-31',
        companyId: primaryCompany.id,
        branchId: primaryBranch.id,
      }
    })
    const empShift = assignShiftRes.data?.data
    createdIds.employeeShiftId = empShift?.id
    logResult({
      category: 'Submodule',
      submodule: 'Shift Management',
      testName: 'POST /api/v1/hr/shifts/assign assigns shift to employee',
      passed: (assignShiftRes.status === 200 || assignShiftRes.status === 201) && !!empShift?.id,
      details: `Assigned employee ${empCreated.id} to shift ${shiftCreated.id}`
    })

    // List employee shift assignments
    const listAssignRes = await apiFetch('/hr/shifts/assignments', {
      token: ownerToken,
      query: { companyId: primaryCompany.id, employeeId: empCreated.id }
    })
    logResult({
      category: 'Submodule',
      submodule: 'Shift Management',
      testName: 'GET /api/v1/hr/shifts/assignments queries roster',
      passed: listAssignRes.status === 200 && Array.isArray(listAssignRes.data?.data) && listAssignRes.data.data.length > 0,
      details: `Assignments found: ${listAssignRes.data?.data?.length}`
    })

    // ─── SUBMODULE 5: ATTENDANCE ─────────────────────────────────────────────
    console.log('\n--- 7. ATTENDANCE AUDIT ---')
    // Record check-in / check-out with automatic hours computation
    const attDate = '2026-10-07'
    const recordAttRes = await apiFetch('/hr/attendance', {
      method: 'POST',
      token: ownerToken,
      body: {
        employeeId: empCreated.id,
        date: attDate,
        checkIn: `${attDate}T08:35:00.000Z`,
        checkOut: `${attDate}T17:35:00.000Z`,
        status: 'PRESENT',
        overtimeHours: 1.0,
        remarks: 'Ontime arrival within grace period; 1 hour overtime for Diwali rush',
        companyId: primaryCompany.id,
        branchId: primaryBranch.id,
      }
    })
    const attRec = recordAttRes.data?.data
    const workHoursCalculated = attRec && Number(attRec.workHours) === 9.0
    logResult({
      category: 'Submodule',
      submodule: 'Attendance',
      testName: 'POST /api/v1/hr/attendance records biometric attendance with calculated work hours',
      passed: recordAttRes.status === 201 && workHoursCalculated,
      details: `Work Hours: ${attRec?.workHours}h, Overtime: ${attRec?.overtimeHours}h, Status: ${attRec?.status}`
    })

    // Query attendance with filters
    const listAttRes = await apiFetch('/hr/attendance', {
      token: ownerToken,
      query: { companyId: primaryCompany.id, employeeId: empCreated.id, date: attDate }
    })
    logResult({
      category: 'Submodule',
      submodule: 'Attendance',
      testName: 'GET /api/v1/hr/attendance filters by employee and date',
      passed: listAttRes.status === 200 && listAttRes.data?.data?.length === 1,
      details: `Found 1 record on date ${attDate}`
    })

    // Duplicate check on same date (should upsert gracefully)
    const duplicateAttRes = await apiFetch('/hr/attendance', {
      method: 'POST',
      token: ownerToken,
      body: {
        employeeId: empCreated.id,
        date: attDate,
        status: 'PRESENT',
        workHours: 9.5,
        overtimeHours: 1.5,
        remarks: 'Updated punch out timestamp',
        companyId: primaryCompany.id,
        branchId: primaryBranch.id,
      }
    })
    logResult({
      category: 'Submodule',
      submodule: 'Attendance',
      testName: 'Attendance upsert prevents duplicate rows on same employee + date',
      passed: duplicateAttRes.status === 201 && Number(duplicateAttRes.data?.data?.workHours) === 9.5,
      details: `Updated existing row cleanly: ${duplicateAttRes.data?.data?.id === attRec.id}`
    })

    // ─── SUBMODULE 6: LEAVE MANAGEMENT ───────────────────────────────────────
    console.log('\n--- 8. LEAVE MANAGEMENT AUDIT ---')
    // Set leave balance: 14 days annual paid leave
    const setBalRes = await apiFetch('/hr/leaves/balances', {
      method: 'POST',
      token: ownerToken,
      body: {
        employeeId: empCreated.id,
        year: 2026,
        leaveType: 'CASUAL',
        allocatedDays: 14,
        companyId: primaryCompany.id,
      }
    })
    logResult({
      category: 'Submodule',
      submodule: 'Leave Management',
      testName: 'POST /api/v1/hr/leaves/balances initializes annual leave balance',
      passed: setBalRes.status === 200 && Number(setBalRes.data?.data?.allocatedDays) === 14,
      details: `Allocated: 14, Balance: ${setBalRes.data?.data?.balanceDays}`
    })

    // Check balances
    const getBalRes = await apiFetch(`/hr/leaves/balances/${empCreated.id}?year=2026`, { token: ownerToken })
    logResult({
      category: 'Submodule',
      submodule: 'Leave Management',
      testName: 'GET /api/v1/hr/leaves/balances/:employeeId queries balance',
      passed: getBalRes.status === 200 && getBalRes.data?.data?.some((b: any) => b.leaveType === 'CASUAL' && Number(b.balanceDays) === 14),
      details: 'Balance retrieved successfully'
    })

    // Validation check: end date < start date must be rejected with 400 Bad Request
    const invalidLeaveRes = await apiFetch('/hr/leaves', {
      method: 'POST',
      token: ownerToken,
      body: {
        employeeId: empCreated.id,
        leaveType: 'CASUAL',
        startDate: '2026-11-10',
        endDate: '2026-11-05',
        totalDays: 5,
        reason: 'Invalid chronological dates',
        companyId: primaryCompany.id,
      }
    })
    logResult({
      category: 'Submodule',
      submodule: 'Leave Management',
      testName: 'Validation: rejects leave end date before start date with 400',
      passed: invalidLeaveRes.status === 400,
      details: `Response status: ${invalidLeaveRes.status}, error: ${invalidLeaveRes.data?.message}`
    })

    // Submit valid leave request
    const createLeaveRes = await apiFetch('/hr/leaves', {
      method: 'POST',
      token: ownerToken,
      body: {
        employeeId: empCreated.id,
        leaveType: 'CASUAL',
        startDate: '2026-11-10',
        endDate: '2026-11-12',
        totalDays: 3,
        reason: 'Family festival celebration',
        companyId: primaryCompany.id,
        branchId: primaryBranch.id,
      }
    })
    const leaveReq = createLeaveRes.data?.data
    createdIds.leaveRequestId = leaveReq?.id
    logResult({
      category: 'Submodule',
      submodule: 'Leave Management',
      testName: 'POST /api/v1/hr/leaves submits pending leave request',
      passed: createLeaveRes.status === 201 && leaveReq?.status === 'PENDING',
      details: `Leave Request ID: ${leaveReq?.id}, Days: ${leaveReq?.totalDays}, Status: ${leaveReq?.status}`
    })

    // Approve leave request and verify balance deduction
    const approveLeaveRes = await apiFetch(`/hr/leaves/${leaveReq.id}/approve`, {
      method: 'POST',
      token: ownerToken,
    })
    logResult({
      category: 'Submodule',
      submodule: 'Leave Management',
      testName: 'POST /api/v1/hr/leaves/:id/approve approves leave request',
      passed: approveLeaveRes.status === 200 && approveLeaveRes.data?.data?.status === 'APPROVED',
      details: `Status is now APPROVED, ApprovedBy: ${approveLeaveRes.data?.data?.approvedById}`
    })

    // Verify balance deduction in DB
    const freshBal = await prisma.leaveBalance.findUnique({
      where: {
        employeeId_year_leaveType: {
          employeeId: empCreated.id,
          year: 2026,
          leaveType: 'CASUAL',
        }
      }
    })
    const balDeducted = freshBal && Number(freshBal.usedDays) === 3 && Number(freshBal.balanceDays) === 11
    logResult({
      category: 'Submodule',
      submodule: 'Leave Management',
      testName: 'Leave approval automatically deducts 3 days from employee balance (14 - 3 = 11)',
      passed: !!balDeducted,
      details: `Allocated: ${freshBal?.allocatedDays}, Used: ${freshBal?.usedDays}, Remaining: ${freshBal?.balanceDays}`
    })

    // ─── SUBMODULE 7: PAYROLL ────────────────────────────────────────────────
    console.log('\n--- 9. PAYROLL AUDIT ---')
    // Exact Decimal math test based on user prompt specification:
    // Basic = ₹20,000, Allowances (HRA) = ₹5,000, Incentive = ₹2,500, Overtime = ₹1,000
    // Gross = ₹28,500
    // Deductions (PF/ESI/Tax) = ₹2,000
    // Net = ₹26,500
    const payrollRes = await apiFetch('/hr/payroll/process', {
      method: 'POST',
      token: ownerToken,
      body: {
        employeeId: empCreated.id,
        month: 10,
        year: 2026,
        basicSalary: 20000,
        allowances: 5000,
        incentives: 2500,
        overtimePay: 1000,
        pfDeduction: 1200,
        esiDeduction: 300,
        taxDeduction: 500,
        advances: 0,
        otherDeductions: 0,
        remarks: 'October 2026 Diwali operational payroll',
        companyId: primaryCompany.id,
        branchId: primaryBranch.id,
      }
    })
    const prRec = payrollRes.data?.data
    createdIds.payrollRecordId = prRec?.id

    const grossCorrect = prRec && Number(prRec.grossSalary) === 28500
    const dedCorrect = prRec && Number(prRec.totalDeductions) === 2000
    const netCorrect = prRec && Number(prRec.netSalary) === 26500

    logResult({
      category: 'Submodule',
      submodule: 'Payroll',
      testName: 'POST /api/v1/hr/payroll/process performs exact decimal computation (Gross ₹28500 - Ded ₹2000 = Net ₹26500)',
      passed: (payrollRes.status === 200 || payrollRes.status === 201) && grossCorrect && dedCorrect && netCorrect,
      details: `Gross: ₹${prRec?.grossSalary}, Deductions: ₹${prRec?.totalDeductions}, Net: ₹${prRec?.netSalary}, Status: ${prRec?.status}`
    })

    // Approve payroll
    const approvePayRes = await apiFetch(`/hr/payroll/${prRec.id}/approve`, {
      method: 'POST',
      token: ownerToken,
    })
    logResult({
      category: 'Submodule',
      submodule: 'Payroll',
      testName: 'POST /api/v1/hr/payroll/:id/approve updates status to APPROVED',
      passed: approvePayRes.status === 200 && approvePayRes.data?.data?.status === 'APPROVED'
    })

    // Mark payroll as paid with payment reference
    const markPaidRes = await apiFetch(`/hr/payroll/${prRec.id}/mark-paid`, {
      method: 'POST',
      token: ownerToken,
      body: {
        paymentDate: '2026-10-31',
        paymentMethod: 'NEFT_BANK_TRANSFER',
        paymentRef: 'NEFT-HDFC-9988224411',
      }
    })
    logResult({
      category: 'Submodule',
      submodule: 'Payroll',
      testName: 'POST /api/v1/hr/payroll/:id/mark-paid marks status as PAID with bank transaction reference',
      passed: markPaidRes.status === 200 && markPaidRes.data?.data?.status === 'PAID' && markPaidRes.data?.data?.paymentRef === 'NEFT-HDFC-9988224411'
    })

    // Prevent duplicate payroll rows on same employee + year + month
    const dupPayRes = await apiFetch('/hr/payroll/process', {
      method: 'POST',
      token: ownerToken,
      body: {
        employeeId: empCreated.id,
        month: 10,
        year: 2026,
        basicSalary: 21000,
        allowances: 5000,
        companyId: primaryCompany.id,
      }
    })
    logResult({
      category: 'Submodule',
      submodule: 'Payroll',
      testName: 'Payroll generation idempotency prevents duplicate rows via upsert on (employeeId, year, month)',
      passed: (dupPayRes.status === 200 || dupPayRes.status === 201) && dupPayRes.data?.data?.id === prRec.id,
      details: `Preserved primary key without creating duplicate records`
    })

    // ─── SUBMODULE 8: RECRUITMENT ────────────────────────────────────────────
    console.log('\n--- 10. RECRUITMENT AUDIT ---')
    // Create Job Opening
    const jobRes = await apiFetch('/hr/recruitment/jobs', {
      method: 'POST',
      token: ownerToken,
      body: {
        title: `CAD Jewellery Designer (Matrix / Rhino) ${timestamp}`,
        departmentId: deptCreated.id,
        designationId: desigCreated.id,
        openings: 2,
        employmentType: 'FULL_TIME',
        location: 'Mumbai Showroom Studio',
        experienceYears: '3-5 years',
        jobDescription: 'Design intricate bridal jewellery collections in 22K gold and diamond settings',
        requirements: 'Mastery in MatrixGold, Rhino 3D, and stereolithography 3D print slicing',
        openingDate: '2026-10-01',
        companyId: primaryCompany.id,
        branchId: primaryBranch.id,
      }
    })
    const jobCreated = jobRes.data?.data
    createdIds.recruitmentJobId = jobCreated?.id
    logResult({
      category: 'Submodule',
      submodule: 'Recruitment',
      testName: 'POST /api/v1/hr/recruitment/jobs creates job opening',
      passed: jobRes.status === 201 && !!jobCreated?.id && jobCreated?.status === 'OPEN',
      details: `Job: ${jobCreated?.title}, Openings: ${jobCreated?.openings}`
    })

    // Create Candidate
    const candidateRes = await apiFetch('/hr/recruitment/candidates', {
      method: 'POST',
      token: ownerToken,
      body: {
        jobId: jobCreated.id,
        name: `Rohit Verma ${timestamp}`,
        email: `rohit.${timestamp}@gmail.com`,
        phone: '9819922881',
        currentRole: 'Junior CAD Modeler',
        resumeUrl: 'https://storage.jewelos.local/resumes/rohit_portfolio.pdf',
        interviewNotes: 'Strong portfolio in traditional temple jewellery CAD rendering',
        companyId: primaryCompany.id,
      }
    })
    const candidate = candidateRes.data?.data
    createdIds.candidateId = candidate?.id
    logResult({
      category: 'Submodule',
      submodule: 'Recruitment',
      testName: 'POST /api/v1/hr/recruitment/candidates registers candidate in APPLIED stage',
      passed: candidateRes.status === 201 && candidate?.stage === 'APPLIED',
      details: `Candidate: ${candidate?.name}, Email: ${candidate?.email}`
    })

    // Progress candidate through hiring stages: APPLIED -> INTERVIEW -> SELECTED
    const stageRes = await apiFetch(`/hr/recruitment/candidates/${candidate.id}/stage`, {
      method: 'POST',
      token: ownerToken,
      body: {
        stage: 'INTERVIEW',
        notes: 'Passed technical CAD practical test with 95% accuracy in stone prong tolerances',
        rating: 5,
      }
    })
    logResult({
      category: 'Submodule',
      submodule: 'Recruitment',
      testName: 'POST /api/v1/hr/recruitment/candidates/:id/stage advances candidate to INTERVIEW stage',
      passed: stageRes.status === 200 && stageRes.data?.data?.stage === 'INTERVIEW' && stageRes.data?.data?.rating === 5
    })

    // Progress to SELECTED
    await apiFetch(`/hr/recruitment/candidates/${candidate.id}/stage`, {
      method: 'POST',
      token: ownerToken,
      body: { stage: 'SELECTED', notes: 'Offer rolled out' }
    })

    // WORKFLOW 1: Recruitment -> Employee Creation from Selected Candidate
    const hireEmpRes = await apiFetch('/employees', {
      method: 'POST',
      token: ownerToken,
      body: {
        name: candidate.name,
        email: candidate.email,
        phone: candidate.phone,
        dateOfJoining: '2026-11-01',
        departmentId: deptCreated.id,
        designationId: desigCreated.id,
        branchId: primaryBranch.id,
        companyId: primaryCompany.id,
        notes: `Hired through Job Opening ${jobCreated.id}`,
      }
    })
    const hiredEmployee = hireEmpRes.data?.data
    logResult({
      category: 'Cross-Module',
      submodule: 'Recruitment -> Employee',
      testName: 'Recruitment candidate progression leads to active Employee creation',
      passed: hireEmpRes.status === 201 && !!hiredEmployee?.id && hiredEmployee?.name === candidate.name,
      details: `Created Employee ID: ${hiredEmployee?.id} from Candidate ${candidate.id}`
    })
    // Clean up extra hired employee if created
    if (hiredEmployee?.id) {
      await prisma.employee.delete({ where: { id: hiredEmployee.id } }).catch(() => {})
    }

    // ─── SUBMODULE 9: PERFORMANCE REVIEWS ────────────────────────────────────
    console.log('\n--- 11. PERFORMANCE REVIEWS AUDIT ---')
    const perfRes = await apiFetch('/hr/performance', {
      method: 'POST',
      token: ownerToken,
      body: {
        employeeId: empCreated.id,
        reviewerId: mgrEmp.id,
        reviewPeriod: 'ANNUAL-2026',
        reviewYear: 2026,
        craftsmanshipRating: 4.8,
        punctualityRating: 4.9,
        productivityRating: 4.7,
        overallRating: 4.8,
        strengths: 'Exceptional diamond setting precision with zero stone breakage in 2026',
        improvementAreas: 'Can mentor junior apprentices in laser welding techniques',
        comments: 'Outstanding performance; recommended for craftsmanship leadership bonus',
        reviewDate: '2026-10-07',
        companyId: primaryCompany.id,
      }
    })
    const perfRec = perfRes.data?.data
    createdIds.performanceReviewId = perfRec?.id
    logResult({
      category: 'Submodule',
      submodule: 'Performance',
      testName: 'POST /api/v1/hr/performance records appraisal review with KPI ratings (4.8/5.0)',
      passed: perfRes.status === 201 && Number(perfRec?.overallRating) === 4.8 && perfRec?.status === 'FINALIZED',
      details: `Review ID: ${perfRec?.id}, Overall: ${perfRec?.overallRating}/5`
    })

    const listPerfRes = await apiFetch('/hr/performance', {
      token: ownerToken,
      query: { companyId: primaryCompany.id, employeeId: empCreated.id }
    })
    logResult({
      category: 'Submodule',
      submodule: 'Performance',
      testName: 'GET /api/v1/hr/performance lists employee appraisal history',
      passed: listPerfRes.status === 200 && listPerfRes.data?.data?.length > 0,
      details: `Found ${listPerfRes.data?.data?.length} review records`
    })

    // ─── SUBMODULE 10: TRAINING PROGRAMS ─────────────────────────────────────
    console.log('\n--- 12. TRAINING AUDIT ---')
    const trainRes = await apiFetch('/hr/training', {
      method: 'POST',
      token: ownerToken,
      body: {
        title: `Advanced Micro-Pave Diamond Setting & Laser Welding ${timestamp}`,
        category: 'CRAFTSMANSHIP',
        trainer: 'Master Gemologist R. K. Singhania',
        capacity: 10,
        location: 'JewelOS Master Goldsmith Studio',
        startDate: '2026-11-05',
        endDate: '2026-11-08',
        description: 'Comprehensive 4-day intensive workshop covering microscopic channel and invisible setting',
        companyId: primaryCompany.id,
      }
    })
    const trainProg = trainRes.data?.data
    createdIds.trainingProgramId = trainProg?.id
    logResult({
      category: 'Submodule',
      submodule: 'Training',
      testName: 'POST /api/v1/hr/training creates skill workshop program',
      passed: trainRes.status === 201 && !!trainProg?.id && trainProg?.status === 'PLANNED',
      details: `Program ID: ${trainProg?.id}, Category: ${trainProg?.category}`
    })

    // Enroll employee in program
    const enrollRes = await apiFetch(`/hr/training/${trainProg.id}/enroll`, {
      method: 'POST',
      token: ownerToken,
      body: { employeeId: empCreated.id }
    })
    logResult({
      category: 'Submodule',
      submodule: 'Training',
      testName: 'POST /api/v1/hr/training/:id/enroll enrolls employee in workshop',
      passed: (enrollRes.status === 200 || enrollRes.status === 201) && enrollRes.data?.data?.attendanceStatus === 'ENROLLED'
    })

    // Complete training and certify participant
    const certifyRes = await apiFetch(`/hr/training/${trainProg.id}/participants/${empCreated.id}`, {
      method: 'POST',
      token: ownerToken,
      body: {
        attendanceStatus: 'COMPLETED',
        score: 98.5,
        certificationStatus: 'CERTIFIED',
        completionDate: '2026-11-08',
      }
    })
    logResult({
      category: 'Submodule',
      submodule: 'Training',
      testName: 'POST /api/v1/hr/training/:id/participants/:employeeId marks completion with score 98.5 and CERTIFIED',
      passed: certifyRes.status === 200 && certifyRes.data?.data?.certificationStatus === 'CERTIFIED' && Number(certifyRes.data?.data?.score) === 98.5
    })

    // ─── SUBMODULE 11: EMPLOYEE DOCUMENTS ────────────────────────────────────
    console.log('\n--- 13. EMPLOYEE DOCUMENTS AUDIT ---')
    const docRes = await apiFetch('/hr/documents', {
      method: 'POST',
      token: ownerToken,
      body: {
        employeeId: empCreated.id,
        documentType: 'AADHAAR',
        documentName: 'Government Aadhaar KYC Identity Proof',
        documentNumber: 'XXXX-XXXX-9821',
        fileUrl: 'https://secure-docs.jewelos.local/hr/kyc_aadhaar_devendra.pdf',
        expiryDate: '2035-12-31',
        companyId: primaryCompany.id,
      }
    })
    const docCreated = docRes.data?.data
    createdIds.documentId = docCreated?.id
    logResult({
      category: 'Submodule',
      submodule: 'Employee Documents',
      testName: 'POST /api/v1/hr/documents uploads KYC document metadata',
      passed: docRes.status === 201 && !!docCreated?.id && docCreated?.verified === false,
      details: `Doc ID: ${docCreated?.id}, Type: ${docCreated?.documentType}`
    })

    // Verify document
    const verifyDocRes = await apiFetch(`/hr/documents/${docCreated.id}/verify`, {
      method: 'POST',
      token: ownerToken,
    })
    logResult({
      category: 'Submodule',
      submodule: 'Employee Documents',
      testName: 'POST /api/v1/hr/documents/:id/verify verifies document',
      passed: verifyDocRes.status === 200 && verifyDocRes.data?.data?.verified === true && !!verifyDocRes.data?.data?.verifiedById
    })

    // ─── SUBMODULE 13: EXPENSES & CLAIMS ─────────────────────────────────────
    console.log('\n--- 14. EXPENSES & CLAIMS AUDIT ---')
    const expenseRes = await apiFetch('/hr/expenses', {
      method: 'POST',
      token: ownerToken,
      body: {
        employeeId: empCreated.id,
        title: 'Artisan Precision Tools & Loupe Lens Replacement',
        category: 'TOOLS',
        amount: 3850,
        receiptUrl: 'https://receipts.jewelos.local/exp_tools_lens.jpg',
        remarks: '10x achromatic triplet loupe lens and tungsten carbide tweezers',
        companyId: primaryCompany.id,
        branchId: primaryBranch.id,
      }
    })
    const expClaim = expenseRes.data?.data
    createdIds.expenseClaimId = expClaim?.id
    logResult({
      category: 'Submodule',
      submodule: 'Expenses & Claims',
      testName: 'POST /api/v1/hr/expenses submits claim with unique claim number',
      passed: expenseRes.status === 201 && !!expClaim?.id && expClaim?.status === 'SUBMITTED',
      details: `Claim No: ${expClaim?.claimNumber}, Amount: ₹${expClaim?.amount}`
    })

    // Approve claim
    const approveExpRes = await apiFetch(`/hr/expenses/${expClaim.id}/approve`, {
      method: 'POST',
      token: ownerToken,
    })
    logResult({
      category: 'Submodule',
      submodule: 'Expenses & Claims',
      testName: 'POST /api/v1/hr/expenses/:id/approve marks claim APPROVED',
      passed: approveExpRes.status === 200 && approveExpRes.data?.data?.status === 'APPROVED'
    })

    // Reimburse claim
    const reimburseExpRes = await apiFetch(`/hr/expenses/${expClaim.id}/reimburse`, {
      method: 'POST',
      token: ownerToken,
    })
    logResult({
      category: 'Submodule',
      submodule: 'Expenses & Claims',
      testName: 'POST /api/v1/hr/expenses/:id/reimburse marks claim REIMBURSED',
      passed: reimburseExpRes.status === 200 && reimburseExpRes.data?.data?.status === 'REIMBURSED'
    })

    // ─── SUBMODULE 14: HR REPORTS ────────────────────────────────────────────
    console.log('\n--- 15. HR REPORTS AUDIT ---')
    // Attendance Report
    const attRepRes = await apiFetch('/hr/reports/attendance', {
      token: ownerToken,
      query: { companyId: primaryCompany.id, startDate: '2026-10-01', endDate: '2026-10-31' }
    })
    logResult({
      category: 'Submodule',
      submodule: 'HR Reports',
      testName: 'GET /api/v1/hr/reports/attendance returns date-range records',
      passed: attRepRes.status === 200 && attRepRes.data?.data?.totalRecords >= 1,
      details: `Total records in report: ${attRepRes.data?.data?.totalRecords}`
    })

    // Leave Report
    const leaveRepRes = await apiFetch('/hr/reports/leave', {
      token: ownerToken,
      query: { companyId: primaryCompany.id, year: '2026' }
    })
    logResult({
      category: 'Submodule',
      submodule: 'HR Reports',
      testName: 'GET /api/v1/hr/reports/leave returns annual leave register',
      passed: leaveRepRes.status === 200 && Array.isArray(leaveRepRes.data?.data?.requests),
      details: `Requests found: ${leaveRepRes.data?.data?.requests?.length}`
    })

    // Payroll Report
    const payRepRes = await apiFetch('/hr/reports/payroll', {
      token: ownerToken,
      query: { companyId: primaryCompany.id, month: '10', year: '2026' }
    })
    logResult({
      category: 'Submodule',
      submodule: 'HR Reports',
      testName: 'GET /api/v1/hr/reports/payroll returns monthly payroll register',
      passed: payRepRes.status === 200 && Array.isArray(payRepRes.data?.data?.records),
      details: `Payroll rows: ${payRepRes.data?.data?.records?.length}`
    })

    // Document Expiry Report
    const docRepRes = await apiFetch('/hr/reports/document-expiry', {
      token: ownerToken,
      query: { companyId: primaryCompany.id }
    })
    logResult({
      category: 'Submodule',
      submodule: 'HR Reports',
      testName: 'GET /api/v1/hr/reports/document-expiry returns KYC documents',
      passed: docRepRes.status === 200 && docRepRes.data?.data?.totalDocuments >= 1,
      details: `Total documents: ${docRepRes.data?.data?.totalDocuments}`
    })

    // Invalid Report Type Handling
    const invRepRes = await apiFetch('/hr/reports/invalid-type', {
      token: ownerToken,
      query: { companyId: primaryCompany.id }
    })
    logResult({
      category: 'Submodule',
      submodule: 'HR Reports',
      testName: 'GET /api/v1/hr/reports/:type rejects invalid type with 400 Bad Request',
      passed: invRepRes.status === 400
    })

    // ─── SECURITY, RBAC & TENANT ISOLATION AUDIT ─────────────────────────────
    console.log('\n--- 16. SECURITY, RBAC & TENANT ISOLATION AUDIT ---')
    // 1. Unauthenticated request without token -> 401
    const unauthRes = await apiFetch('/hr/dashboard')
    logResult({
      category: 'Security',
      submodule: 'Authentication',
      testName: 'Unauthenticated request denied with 401 Unauthorized',
      passed: unauthRes.status === 401
    })

    // 2. User B without HR permissions -> 403 Forbidden
    const unauthPermRes = await apiFetch('/hr/dashboard', { token: userBToken })
    logResult({
      category: 'Security',
      submodule: 'RBAC Authorization',
      testName: 'User without HR permissions denied with 403 Forbidden',
      passed: unauthPermRes.status === 403
    })

    // 3. User B attempting to mutate HR records -> 403 Forbidden
    const unauthPostRes = await apiFetch('/hr/attendance', {
      method: 'POST',
      token: userBToken,
      body: {
        employeeId: empCreated.id,
        date: '2026-10-08',
        status: 'PRESENT',
      }
    })
    logResult({
      category: 'Security',
      submodule: 'RBAC Authorization',
      testName: 'User without HR permissions denied POST mutation with 403 Forbidden',
      passed: unauthPostRes.status === 403
    })

    // 4. Cross-company tenant isolation: querying Company A records using Company B scope
    const crossCompanyRes = await apiFetch('/hr/attendance', {
      token: ownerToken,
      query: { companyId: companyB.id }
    })
    // Company B has 0 attendance records
    logResult({
      category: 'Security',
      submodule: 'Tenant Isolation',
      testName: 'Tenant query isolation returns empty set for unpopulated company scope',
      passed: crossCompanyRes.status === 200 && crossCompanyRes.data?.data?.length === 0,
      details: `Company B records returned: ${crossCompanyRes.data?.data?.length}`
    })

  } catch (err: any) {
    console.error('Audit execution error:', err)
  } finally {
    // ─── SAFE TEARDOWN (CLEAN UP AUDIT FIXTURES ONLY) ─────────────────────────
    console.log('\n--- 17. SAFE TEARDOWN ---')
    try {
      if (createdIds.documentId) {
        await prisma.employeeDocumentRecord.delete({ where: { id: createdIds.documentId } }).catch(() => {})
      }
      if (createdIds.expenseClaimId) {
        await prisma.expenseClaim.delete({ where: { id: createdIds.expenseClaimId } }).catch(() => {})
      }
      if (createdIds.trainingProgramId) {
        await prisma.trainingProgram.delete({ where: { id: createdIds.trainingProgramId } }).catch(() => {})
      }
      if (createdIds.performanceReviewId) {
        await prisma.performanceReview.delete({ where: { id: createdIds.performanceReviewId } }).catch(() => {})
      }
      if (createdIds.candidateId) {
        await prisma.jobCandidate.delete({ where: { id: createdIds.candidateId } }).catch(() => {})
      }
      if (createdIds.recruitmentJobId) {
        await prisma.recruitmentJob.delete({ where: { id: createdIds.recruitmentJobId } }).catch(() => {})
      }
      if (createdIds.payrollRecordId) {
        await prisma.payrollRecord.delete({ where: { id: createdIds.payrollRecordId } }).catch(() => {})
      }
      if (createdIds.leaveRequestId) {
        await prisma.leaveRequest.delete({ where: { id: createdIds.leaveRequestId } }).catch(() => {})
      }
      if (createdIds.employeeId) {
        await prisma.attendanceRecord.deleteMany({ where: { employeeId: createdIds.employeeId } }).catch(() => {})
        await prisma.leaveBalance.deleteMany({ where: { employeeId: createdIds.employeeId } }).catch(() => {})
        await prisma.employeeShift.deleteMany({ where: { employeeId: createdIds.employeeId } }).catch(() => {})
      }
      if (createdIds.shiftId) {
        await prisma.shiftMaster.delete({ where: { id: createdIds.shiftId } }).catch(() => {})
      }
      if (createdIds.employeeId) {
        await prisma.employee.delete({ where: { id: createdIds.employeeId } }).catch(() => {})
      }
      if (createdIds.reportingManagerId) {
        await prisma.employee.delete({ where: { id: createdIds.reportingManagerId } }).catch(() => {})
      }
      if (createdIds.designationId) {
        await prisma.designation.delete({ where: { id: createdIds.designationId } }).catch(() => {})
      }
      if (createdIds.departmentId) {
        await prisma.department.delete({ where: { id: createdIds.departmentId } }).catch(() => {})
      }
      if (createdIds.userBId) {
        await prisma.userCompanyMembership.deleteMany({ where: { userId: createdIds.userBId } }).catch(() => {})
        await prisma.user.delete({ where: { id: createdIds.userBId } }).catch(() => {})
      }
      if (createdIds.roleBId) {
        await prisma.role.delete({ where: { id: createdIds.roleBId } }).catch(() => {})
      }
      if (createdIds.companyBId) {
        await prisma.company.delete({ where: { id: createdIds.companyBId } }).catch(() => {})
      }
      console.log('Teardown complete: All temporary audit test records cleaned up safely.')
    } catch (cleanErr) {
      console.error('Teardown notice:', cleanErr)
    }

    console.log('\n======================================================================')
    console.log(`AUDIT FINISHED: ${results.filter(r => r.passed).length} / ${results.length} CHECKS PASSED`)
    console.log('======================================================================')
  }
}

runAudit().catch(console.error)
