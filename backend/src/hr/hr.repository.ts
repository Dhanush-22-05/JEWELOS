import { prisma } from '../lib/prisma'
import { Prisma } from '@prisma/client'
import { ConflictError } from '../common/errors/app-error'

export class HrRepository {
  // ─── Dashboard Metrics ──────────────────────────────────────────────────────
  async getDashboardMetrics(companyId: string, branchId?: string) {
    const today = new Date()
    today.setHours(0, 0, 0, 0)

    const empFilter: Prisma.EmployeeWhereInput = {
      companyId,
      ...(branchId ? { branchId } : {}),
    }

    const [totalEmployees, activeEmployees, todayAttendance, pendingLeaves, activeShifts, departmentsCount] =
      await Promise.all([
        prisma.employee.count({ where: empFilter }),
        prisma.employee.count({ where: { ...empFilter, status: 'ACTIVE' } }),
        prisma.attendanceRecord.groupBy({
          by: ['status'],
          where: {
            companyId,
            ...(branchId ? { branchId } : {}),
            date: today,
          },
          _count: { status: true },
        }),
        prisma.leaveRequest.count({
          where: {
            companyId,
            ...(branchId ? { branchId } : {}),
            status: 'PENDING',
          },
        }),
        prisma.shiftMaster.count({
          where: { companyId, status: 'ACTIVE' },
        }),
        prisma.department.count({
          where: { companyId, status: 'ACTIVE' },
        }),
      ])

    // Attendance breakdown
    const attendanceStats = {
      present: 0,
      absent: 0,
      halfDay: 0,
      leave: 0,
      holiday: 0,
      weekOff: 0,
    }

    for (const group of todayAttendance) {
      if (group.status === 'PRESENT') attendanceStats.present = group._count.status
      else if (group.status === 'ABSENT') attendanceStats.absent = group._count.status
      else if (group.status === 'HALF_DAY') attendanceStats.halfDay = group._count.status
      else if (group.status === 'LEAVE') attendanceStats.leave = group._count.status
      else if (group.status === 'HOLIDAY') attendanceStats.holiday = group._count.status
      else if (group.status === 'WEEK_OFF') attendanceStats.weekOff = group._count.status
    }

    return {
      totalEmployees,
      activeEmployees,
      departmentsCount,
      activeShifts,
      pendingLeaves,
      todayAttendance: attendanceStats,
    }
  }

  async findEmployeeById(id: string) {
    return prisma.employee.findUnique({
      where: { id },
      select: { id: true, name: true, employmentType: true, companyId: true, branchId: true },
    })
  }

  // ─── Attendance ─────────────────────────────────────────────────────────────
  async findAttendance(where: Prisma.AttendanceRecordWhereInput) {
    return prisma.attendanceRecord.findMany({
      where,
      include: {
        device: {
          select: {
            id: true,
            name: true,
            deviceType: true,
          },
        },
        employee: {
          select: {
            id: true,
            name: true,
            phone: true,
            departmentId: true,
            designationId: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { date: 'desc' },
    })
  }

  async findAttendanceRecord(employeeId: string, date: Date) {
    return prisma.attendanceRecord.findUnique({
      where: { employeeId_date: { employeeId, date } },
    })
  }

  async upsertAttendance(data: {
    companyId: string
    branchId?: string | null
    employeeId: string
    date: Date
    checkIn?: Date | null
    checkOut?: Date | null
    status: string
    workHours: Prisma.Decimal
    overtimeHours: Prisma.Decimal
    remarks?: string | null
  }) {
    const updateData: Prisma.AttendanceRecordUpdateInput = {
      status: data.status,
      workHours: data.workHours,
      overtimeHours: data.overtimeHours,
    }
    if (data.checkIn !== undefined) updateData.checkIn = data.checkIn
    if (data.checkOut !== undefined) updateData.checkOut = data.checkOut
    if (data.remarks !== undefined) updateData.remarks = data.remarks

    return prisma.attendanceRecord.upsert({
      where: { employeeId_date: { employeeId: data.employeeId, date: data.date } },
      create: {
        companyId: data.companyId,
        ...(data.branchId !== undefined ? { branchId: data.branchId } : {}),
        employeeId: data.employeeId,
        date: data.date,
        status: data.status,
        workHours: data.workHours,
        overtimeHours: data.overtimeHours,
        ...(data.checkIn !== undefined ? { checkIn: data.checkIn } : {}),
        ...(data.checkOut !== undefined ? { checkOut: data.checkOut } : {}),
        ...(data.remarks !== undefined ? { remarks: data.remarks } : {}),
      },
      update: updateData,
      include: {
        employee: {
          select: {
            id: true,
            name: true,
            phone: true,
            departmentId: true,
            designationId: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
          },
        },
      },
    })
  }

  // ─── Leave Requests & Balances ──────────────────────────────────────────────
  async findLeaveRequests(where: Prisma.LeaveRequestWhereInput) {
    return prisma.leaveRequest.findMany({
      where,
      include: {
        employee: { select: { id: true, name: true, phone: true } },
        approvedBy: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findLeaveRequestById(id: string, companyId: string) {
    return prisma.leaveRequest.findFirst({
      where: { id, companyId },
      include: { employee: true },
    })
  }

  async createLeaveRequest(data: Prisma.LeaveRequestCreateInput) {
    return prisma.leaveRequest.create({ data })
  }

  async updateLeaveRequest(id: string, data: Prisma.LeaveRequestUpdateInput) {
    return prisma.leaveRequest.update({ where: { id }, data })
  }

  async findLeaveBalances(employeeId: string, year: number) {
    return prisma.leaveBalance.findMany({
      where: { employeeId, year },
    })
  }

  async findLeaveBalance(employeeId: string, year: number, leaveType: string) {
    return prisma.leaveBalance.findUnique({
      where: { employeeId_year_leaveType: { employeeId, year, leaveType } },
    })
  }

  async upsertLeaveBalance(data: {
    companyId: string
    employeeId: string
    year: number
    leaveType: string
    allocatedDays: Prisma.Decimal
    usedDays: Prisma.Decimal
    balanceDays: Prisma.Decimal
  }) {
    return prisma.leaveBalance.upsert({
      where: {
        employeeId_year_leaveType: {
          employeeId: data.employeeId,
          year: data.year,
          leaveType: data.leaveType,
        },
      },
      create: data,
      update: {
        allocatedDays: data.allocatedDays,
        usedDays: data.usedDays,
        balanceDays: data.balanceDays,
      },
    })
  }

  // ─── Payroll ────────────────────────────────────────────────────────────────
  async findPayrollRecords(where: Prisma.PayrollRecordWhereInput) {
    return prisma.payrollRecord.findMany({
      where,
      include: {
        employee: {
          select: {
            id: true,
            name: true,
            phone: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
          },
        },
        salaryPayments: true,
      },
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
    })
  }

  async findPayrollRecordById(id: string, companyId: string) {
    return prisma.payrollRecord.findFirst({
      where: { id, companyId },
      include: { employee: true },
    })
  }

  async upsertPayrollRecord(data: {
    companyId: string
    branchId?: string | null
    employeeId: string
    month: number
    year: number
    basicSalary: Prisma.Decimal
    allowances: Prisma.Decimal
    overtimePay: Prisma.Decimal
    incentives: Prisma.Decimal
    grossSalary: Prisma.Decimal
    pfDeduction: Prisma.Decimal
    esiDeduction: Prisma.Decimal
    taxDeduction: Prisma.Decimal
    advances: Prisma.Decimal
    otherDeductions: Prisma.Decimal
    totalDeductions: Prisma.Decimal
    netSalary: Prisma.Decimal
    status: string
    remarks?: string | null
  }) {
    const updateData: Prisma.PayrollRecordUpdateInput = {
      basicSalary: data.basicSalary,
      allowances: data.allowances,
      overtimePay: data.overtimePay,
      incentives: data.incentives,
      grossSalary: data.grossSalary,
      pfDeduction: data.pfDeduction,
      esiDeduction: data.esiDeduction,
      taxDeduction: data.taxDeduction,
      advances: data.advances,
      otherDeductions: data.otherDeductions,
      totalDeductions: data.totalDeductions,
      netSalary: data.netSalary,
      status: data.status,
    }
    if (data.remarks !== undefined) updateData.remarks = data.remarks

    return prisma.payrollRecord.upsert({
      where: {
        employeeId_year_month: {
          employeeId: data.employeeId,
          year: data.year,
          month: data.month,
        },
      },
      create: {
        companyId: data.companyId,
        ...(data.branchId !== undefined ? { branchId: data.branchId } : {}),
        employeeId: data.employeeId,
        month: data.month,
        year: data.year,
        basicSalary: data.basicSalary,
        allowances: data.allowances,
        overtimePay: data.overtimePay,
        incentives: data.incentives,
        grossSalary: data.grossSalary,
        pfDeduction: data.pfDeduction,
        esiDeduction: data.esiDeduction,
        taxDeduction: data.taxDeduction,
        advances: data.advances,
        otherDeductions: data.otherDeductions,
        totalDeductions: data.totalDeductions,
        netSalary: data.netSalary,
        status: data.status,
        ...(data.remarks !== undefined ? { remarks: data.remarks } : {}),
      },
      update: updateData,
      include: {
        employee: { select: { id: true, name: true } },
      },
    })
  }

  async updatePayrollRecord(id: string, data: Prisma.PayrollRecordUpdateInput) {
    return prisma.payrollRecord.update({ where: { id }, data })
  }

  // ─── Shifts ─────────────────────────────────────────────────────────────────
  async findShifts(where: Prisma.ShiftMasterWhereInput) {
    return prisma.shiftMaster.findMany({
      where,
      include: {
        _count: { select: { employeeShifts: true } },
      },
      orderBy: { name: 'asc' },
    })
  }

  async createShift(data: Prisma.ShiftMasterCreateInput) {
    return prisma.shiftMaster.create({ data })
  }

  async updateShift(id: string, data: Prisma.ShiftMasterUpdateInput) {
    return prisma.shiftMaster.update({ where: { id }, data })
  }

  async findEmployeeShifts(where: Prisma.EmployeeShiftWhereInput) {
    return prisma.employeeShift.findMany({
      where,
      include: {
        employee: {
          select: {
            id: true,
            name: true,
            phone: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
          },
        },
        shiftMaster: true,
      },
      orderBy: { effectiveFrom: 'desc' },
    })
  }

  async createEmployeeShift(data: Prisma.EmployeeShiftCreateInput) {
    return prisma.employeeShift.create({
      data,
      include: {
        employee: {
          select: {
            id: true,
            name: true,
            phone: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
          },
        },
        shiftMaster: true,
      },
    })
  }

  async upsertEmployeeShiftAllocation(data: {
    companyId: string
    branchId?: string | null | undefined
    employeeId: string
    shiftId: string
    effectiveFrom: Date
    effectiveTo?: Date | null | undefined
  }) {
    const existing = await prisma.employeeShift.findFirst({
      where: {
        companyId: data.companyId,
        employeeId: data.employeeId,
        effectiveFrom: data.effectiveFrom,
      },
    })
    if (existing) {
      const updateData: Prisma.EmployeeShiftUpdateInput = {
        shiftMaster: { connect: { id: data.shiftId } },
      }
      if (data.effectiveTo !== undefined) {
        updateData.effectiveTo = data.effectiveTo
      }
      if (data.branchId) {
        updateData.branch = { connect: { id_companyId: { id: data.branchId, companyId: data.companyId } } }
      }
      return prisma.employeeShift.update({
        where: { id: existing.id },
        data: updateData,
        include: {
          employee: {
            select: {
              id: true,
              name: true,
              phone: true,
              department: { select: { id: true, name: true } },
              designation: { select: { id: true, name: true } },
            },
          },
          shiftMaster: true,
        },
      })
    }
    const createData: Prisma.EmployeeShiftCreateInput = {
      company: { connect: { id: data.companyId } },
      employee: { connect: { id: data.employeeId } },
      shiftMaster: { connect: { id: data.shiftId } },
      effectiveFrom: data.effectiveFrom,
      effectiveTo: data.effectiveTo ?? null,
    }
    if (data.branchId) {
      createData.branch = { connect: { id_companyId: { id: data.branchId, companyId: data.companyId } } }
    }
    return prisma.employeeShift.create({
      data: createData,
      include: {
        employee: {
          select: {
            id: true,
            name: true,
            phone: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
          },
        },
        shiftMaster: true,
      },
    })
  }

  // ─── Employee Documents ─────────────────────────────────────────────────────
  async findEmployeeDocuments(where: Prisma.EmployeeDocumentRecordWhereInput) {
    return prisma.employeeDocumentRecord.findMany({
      where,
      include: {
        employee: {
          select: {
            id: true,
            name: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
            branch: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findEmployeeDocumentById(id: string, companyId?: string) {
    return prisma.employeeDocumentRecord.findFirst({
      where: {
        id,
        ...(companyId ? { companyId } : {}),
      },
      include: {
        employee: {
          select: {
            id: true,
            name: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
            branch: { select: { id: true, name: true } },
          },
        },
      },
    })
  }

  async findOnboardingDocumentsForCompany(companyId: string, options?: { employeeId?: string | undefined; isLatest?: boolean | undefined; branchId?: string | undefined }) {
    return prisma.onboardingDocument.findMany({
      where: {
        onboarding: {
          companyId,
          ...(options?.employeeId ? { employeeId: options.employeeId } : {}),
          ...(options?.branchId ? { branchId: options.branchId } : {}),
        },
        ...(options?.isLatest !== false ? { isLatest: true } : {}),
      },
      include: {
        onboarding: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            employeeId: true,
            branchId: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
            employee: { select: { id: true, name: true, branch: { select: { id: true, name: true } } } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async createEmployeeDocument(data: Prisma.EmployeeDocumentRecordCreateInput) {
    return prisma.employeeDocumentRecord.create({ data })
  }

  async updateEmployeeDocument(id: string, data: Prisma.EmployeeDocumentRecordUpdateInput) {
    return prisma.employeeDocumentRecord.update({ where: { id }, data })
  }

  async deleteEmployeeDocument(id: string, companyId?: string) {
    return prisma.employeeDocumentRecord.deleteMany({
      where: {
        id,
        ...(companyId ? { companyId } : {}),
      },
    })
  }

  // ─── Expense Claims ─────────────────────────────────────────────────────────
  async findExpenseClaims(where: Prisma.ExpenseClaimWhereInput) {
    return prisma.expenseClaim.findMany({
      where,
      include: {
        employee: {
          select: {
            id: true, name: true, phone: true, email: true, status: true, employmentType: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
            branch: { select: { id: true, name: true } },
            reportingManager: { select: { id: true, name: true, email: true } },
          },
        },
        branch: { select: { id: true, name: true } },
        approvedBy: { select: { id: true, name: true } },
        attendanceRecord: { select: { id: true, date: true, status: true, remarks: true } },
        items: true,
        statusHistory: { include: { actorUser: { select: { id: true, name: true, email: true } } }, orderBy: { createdAt: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findExpenseClaimById(id: string, companyId: string) {
    return prisma.expenseClaim.findFirst({
      where: { id, companyId },
      include: {
        employee: {
          include: {
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
            branch: { select: { id: true, name: true } },
            reportingManager: { select: { id: true, name: true, email: true } },
          },
        },
        branch: { select: { id: true, name: true } },
        approvedBy: { select: { id: true, name: true } },
        attendanceRecord: { select: { id: true, date: true, status: true, remarks: true } },
        items: true,
        statusHistory: { include: { actorUser: { select: { id: true, name: true, email: true } } }, orderBy: { createdAt: 'asc' } },
      },
    })
  }

  async createExpenseClaim(data: Prisma.ExpenseClaimCreateInput, actorUserId?: string) {
    return prisma.$transaction(async (tx) => {
      const claim = await tx.expenseClaim.create({ data })
      await tx.expenseClaimHistory.create({ data: { expenseClaimId: claim.id, toStatus: 'SUBMITTED', actorUserId: actorUserId ?? null } })
      return tx.expenseClaim.findUniqueOrThrow({
        where: { id: claim.id },
        include: {
          employee: {
            select: {
              id: true, name: true, phone: true, email: true, status: true, employmentType: true,
              department: { select: { id: true, name: true } },
              designation: { select: { id: true, name: true } },
              branch: { select: { id: true, name: true } },
              reportingManager: { select: { id: true, name: true, email: true } },
            },
          },
          branch: { select: { id: true, name: true } },
          attendanceRecord: { select: { id: true, date: true, status: true, remarks: true } },
          items: true,
          statusHistory: { include: { actorUser: { select: { id: true, name: true, email: true } } }, orderBy: { createdAt: 'asc' } },
        },
      })
    })
  }

  async transitionExpenseClaim(input: {
    id: string
    companyId: string
    fromStatus: string | string[]
    toStatus: string
    actorUserId?: string | undefined
    reason?: string | undefined
    paymentDate?: Date | undefined
    paymentMethod?: string | undefined
    paymentReference?: string | undefined
    amount?: number | Prisma.Decimal | undefined
    beforeCommit?: ((tx: Prisma.TransactionClient) => Promise<void>) | undefined
    update: Prisma.ExpenseClaimUncheckedUpdateManyInput
  }) {
    return prisma.$transaction(async (tx) => {
      const statusCondition = Array.isArray(input.fromStatus) ? { in: input.fromStatus } : input.fromStatus
      const result = await tx.expenseClaim.updateMany({ where: { id: input.id, companyId: input.companyId, status: statusCondition }, data: input.update })
      if (result.count !== 1) throw new ConflictError('This claim was updated by another user or is not in a valid state. Refresh and try again.')
      await tx.expenseClaimHistory.create({ data: {
        expenseClaimId: input.id,
        fromStatus: Array.isArray(input.fromStatus) ? input.fromStatus.join('/') : input.fromStatus,
        toStatus: input.toStatus,
        actorUserId: input.actorUserId ?? null,
        reason: input.reason ?? null,
        paymentDate: input.paymentDate ?? null,
        paymentMethod: input.paymentMethod ?? null,
        paymentReference: input.paymentReference ?? null,
        amount: input.amount ? new Prisma.Decimal(input.amount.toString()) : null,
      } })
      if (input.beforeCommit) await input.beforeCommit(tx)
      return tx.expenseClaim.findFirstOrThrow({
        where: { id: input.id, companyId: input.companyId },
        include: {
          employee: {
            select: {
              id: true, name: true, phone: true, email: true, status: true, employmentType: true,
              department: { select: { id: true, name: true } },
              designation: { select: { id: true, name: true } },
              branch: { select: { id: true, name: true } },
              reportingManager: { select: { id: true, name: true, email: true } },
            },
          },
          branch: { select: { id: true, name: true } },
          approvedBy: { select: { id: true, name: true } },
          attendanceRecord: { select: { id: true, date: true, status: true, remarks: true } },
          items: true,
          statusHistory: { include: { actorUser: { select: { id: true, name: true, email: true } } }, orderBy: { createdAt: 'asc' } },
        },
      })
    })
  }

  // ─── Recruitment ────────────────────────────────────────────────────────────
  async findRecruitmentJobs(where: Prisma.RecruitmentJobWhereInput) {
    return prisma.recruitmentJob.findMany({
      where,
      include: {
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        _count: { select: { candidates: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findRecruitmentJobById(id: string) {
    return prisma.recruitmentJob.findUnique({
      where: { id },
      include: {
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        company: { select: { id: true, name: true } },
        _count: { select: { candidates: true } },
      },
    })
  }

  async findPublicOpenJobs(companyId?: string) {
    return prisma.recruitmentJob.findMany({
      where: {
        status: 'OPEN',
        ...(companyId ? { companyId } : {}),
      },
      include: {
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
        company: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async createRecruitmentJob(data: Prisma.RecruitmentJobCreateInput) {
    return prisma.recruitmentJob.create({
      data,
      include: {
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
      },
    })
  }

  async updateRecruitmentJob(id: string, data: Prisma.RecruitmentJobUpdateInput) {
    return prisma.recruitmentJob.update({
      where: { id },
      data,
      include: {
        department: { select: { id: true, name: true } },
        designation: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true } },
      },
    })
  }

  async findJobCandidates(where: Prisma.JobCandidateWhereInput) {
    return prisma.jobCandidate.findMany({
      where,
      include: {
        job: {
          select: {
            id: true,
            title: true,
            departmentId: true,
            designationId: true,
            branchId: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
            branch: { select: { id: true, name: true } },
          },
        },
        interviewer: {
          select: { id: true, name: true, email: true },
        },
        onboarding: {
          select: { id: true, status: true, verificationStatus: true, employeeId: true },
        },
        employee: {
          select: { id: true, name: true, email: true, status: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findJobCandidateById(id: string) {
    return prisma.jobCandidate.findUnique({
      where: { id },
      include: {
        job: {
          select: {
            id: true,
            title: true,
            departmentId: true,
            designationId: true,
            branchId: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
            branch: { select: { id: true, name: true } },
          },
        },
        interviewer: {
          select: { id: true, name: true, email: true },
        },
        onboarding: {
          select: { id: true, status: true, verificationStatus: true, employeeId: true },
        },
        employee: {
          select: { id: true, name: true, email: true, status: true },
        },
      },
    })
  }

  async createJobCandidate(data: Prisma.JobCandidateCreateInput) {
    return prisma.jobCandidate.create({
      data,
      include: {
        job: {
          select: {
            id: true,
            title: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
          },
        },
      },
    })
  }

  async updateJobCandidate(id: string, data: Prisma.JobCandidateUpdateInput) {
    return prisma.jobCandidate.update({
      where: { id },
      data,
      include: {
        job: {
          select: {
            id: true,
            title: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
          },
        },
        interviewer: {
          select: { id: true, name: true, email: true },
        },
        onboarding: {
          select: { id: true, status: true, verificationStatus: true, employeeId: true },
        },
        employee: {
          select: { id: true, name: true, email: true, status: true },
        },
      },
    })
  }

  // ─── Performance ────────────────────────────────────────────────────────────
  async findPerformanceReviews(where: Prisma.PerformanceReviewWhereInput) {
    return prisma.performanceReview.findMany({
      where,
      include: {
        employee: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            isKarigar: true,
            specialization: true,
            branchId: true,
            branch: { select: { id: true, name: true } },
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
            trainingParticipants: {
              where: { attendanceStatus: 'COMPLETED' },
              select: { id: true, completionDate: true, trainingProgram: { select: { id: true, title: true, category: true } } },
              orderBy: { completionDate: 'desc' },
            },
          },
        },
        reviewer: {
          select: {
            id: true,
            name: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findPerformanceReviewById(id: string, companyId?: string) {
    return prisma.performanceReview.findFirst({
      where: { id, ...(companyId ? { companyId } : {}) },
      include: {
        employee: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            isKarigar: true,
            specialization: true,
            branchId: true,
            branch: { select: { id: true, name: true } },
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
          },
        },
        reviewer: {
          select: {
            id: true,
            name: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
          },
        },
      },
    })
  }

  async createPerformanceReview(data: Prisma.PerformanceReviewCreateInput) {
    return prisma.performanceReview.create({ data })
  }

  async updatePerformanceReview(id: string, data: Prisma.PerformanceReviewUpdateInput) {
    return prisma.performanceReview.update({ where: { id }, data })
  }

  async deletePerformanceReview(id: string) {
    return prisma.performanceReview.delete({ where: { id } })
  }

  // ─── Training ───────────────────────────────────────────────────────────────
  async findTrainingPrograms(where: Prisma.TrainingProgramWhereInput) {
    return prisma.trainingProgram.findMany({
      where,
      include: {
        branch: { select: { id: true, name: true } },
        participants: {
          include: {
            employee: {
              select: {
                id: true,
                name: true,
                    department: { select: { id: true, name: true } },
                designation: { select: { id: true, name: true } },
                email: true,
                phone: true,
                branchId: true,
                branch: { select: { id: true, name: true } },
              },
            },
            attendances: { orderBy: { attendanceDate: 'asc' } },
            assessment: true,
            certificates: { select: { id: true, fileName: true, mimeType: true, issueDate: true, expiryDate: true }, orderBy: { issueDate: 'desc' } },
          },
          orderBy: { createdAt: 'asc' },
        },
        _count: { select: { participants: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findTrainingHistory(companyId: string, employeeId: string, branchId?: string) {
    return prisma.trainingParticipant.findMany({
      where: {
        companyId,
        employeeId,
        ...(branchId ? { trainingProgram: { OR: [{ branchId }, { branchId: null }] } } : {}),
      },
      include: {
        trainingProgram: { include: { branch: { select: { id: true, name: true } } } },
        attendances: { orderBy: { attendanceDate: 'asc' } },
        assessment: true,
        certificates: { select: { id: true, fileName: true, mimeType: true, issueDate: true, expiryDate: true }, orderBy: { issueDate: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async upsertTrainingAttendance(participantId: string, companyId: string, attendanceDate: Date, data: { checkIn?: Date | null; checkOut?: Date | null; status: string; notes?: string | null }) {
    return prisma.trainingAttendance.upsert({
      where: { participantId_attendanceDate: { participantId, attendanceDate } },
      create: { participantId, companyId, attendanceDate, ...data },
      update: data,
    })
  }

  async upsertTrainingAssessment(participantId: string, companyId: string, data: { marks?: Prisma.Decimal | null; result?: string | null; trainerFeedback?: string | null; completedAt?: Date | null }) {
    return prisma.trainingAssessment.upsert({
      where: { participantId },
      create: { participantId, companyId, ...data },
      update: data,
    })
  }

  async createTrainingCertificate(data: Prisma.TrainingCertificateCreateInput) {
    return prisma.trainingCertificate.create({ data })
  }

  async findTrainingCertificate(id: string, companyId: string) {
    return prisma.trainingCertificate.findFirst({
      where: { id, companyId },
      include: { participant: { include: { trainingProgram: true } } },
    })
  }

  async findTrainingProgramById(id: string, companyId?: string, branchId?: string) {
    return prisma.trainingProgram.findFirst({
      where: { id, ...(companyId ? { companyId } : {}), ...(branchId ? { OR: [{ branchId }, { branchId: null }] } : {}) },
      include: {
        branch: { select: { id: true, name: true } },
        participants: {
          include: {
            employee: {
              select: {
                id: true,
                name: true,
                    department: { select: { id: true, name: true } },
                designation: { select: { id: true, name: true } },
                email: true,
                phone: true,
                branchId: true,
                branch: { select: { id: true, name: true } },
              },
            },
            attendances: { orderBy: { attendanceDate: 'asc' } },
            assessment: true,
            certificates: { select: { id: true, fileName: true, mimeType: true, issueDate: true, expiryDate: true }, orderBy: { issueDate: 'desc' } },
          },
          orderBy: { createdAt: 'asc' },
        },
        _count: { select: { participants: true } },
      },
    })
  }

  async createTrainingProgram(data: Prisma.TrainingProgramCreateInput) {
    return prisma.trainingProgram.create({ data })
  }

  async updateTrainingProgram(id: string, data: Prisma.TrainingProgramUpdateInput) {
    return prisma.trainingProgram.update({ where: { id }, data })
  }

  async deleteTrainingProgram(id: string) {
    return prisma.trainingProgram.delete({ where: { id } })
  }

  async findTrainingParticipant(programId: string, employeeId: string) {
    return prisma.trainingParticipant.findUnique({
      where: { programId_employeeId: { programId, employeeId } },
      include: {
        employee: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            isKarigar: true,
            specialization: true,
            branchId: true,
            branch: { select: { id: true, name: true } },
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
          },
        },
      },
    })
  }

  async createTrainingParticipant(data: Prisma.TrainingParticipantCreateInput) {
    return prisma.trainingParticipant.create({ data })
  }

  async updateTrainingParticipant(programId: string, employeeId: string, data: Prisma.TrainingParticipantUpdateInput) {
    return prisma.trainingParticipant.update({
      where: { programId_employeeId: { programId, employeeId } },
      data,
    })
  }

  async deleteTrainingParticipant(programId: string, employeeId: string) {
    return prisma.trainingParticipant.delete({
      where: { programId_employeeId: { programId, employeeId } },
    })
  }
}

