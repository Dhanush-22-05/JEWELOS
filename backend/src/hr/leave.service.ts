import { prisma } from '../lib/prisma'
import { Prisma } from '@prisma/client'
import { BadRequestError, NotFoundError } from '../common/errors/app-error'
import { holidayService } from './holiday.service'

export interface CalculateLeaveDto {
  employeeId: string
  startDate: string
  endDate: string
  isHalfDay?: boolean | undefined
  halfDayPeriod?: string | undefined // FIRST_HALF, SECOND_HALF
}

export interface CreateLeaveRequestEnhancedDto {
  employeeId: string
  leaveType: string
  startDate: string
  endDate: string
  reason: string
  isHalfDay?: boolean | undefined
  halfDayPeriod?: string | undefined
  totalDays?: number | undefined
}

export interface AdjustLeaveBalanceDto {
  employeeId: string
  year: number
  leaveType: string
  openingDays?: number | undefined
  accruedDays?: number | undefined
  allocatedDays?: number | undefined
  remarks?: string | undefined
}

export interface CorrectLeaveExceptionDto {
  leaveRequestId: string
  newStartDate?: string | undefined
  newEndDate?: string | undefined
  newStatus?: string | undefined // PENDING, APPROVED, REJECTED, CANCELLED
  newLeaveType?: string | undefined
  isHalfDay?: boolean | undefined
  halfDayPeriod?: string | undefined
  reason: string
}

export class LeaveService {
  /**
   * Calculate leave days by excluding weekly offs and holidays automatically.
   */
  async calculateLeaveDays(companyId: string, dto: CalculateLeaveDto) {
    const employee = await prisma.employee.findFirst({
      where: { id: dto.employeeId, companyId },
      include: {
        employeeShifts: {
          orderBy: { effectiveFrom: 'desc' },
          take: 1,
          include: { shiftMaster: true },
        },
      },
    })
    if (!employee) {
      throw new NotFoundError('Employee not found.')
    }

    const start = new Date(`${dto.startDate}T00:00:00.000Z`)
    const end = new Date(`${dto.endDate}T00:00:00.000Z`)
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      throw new BadRequestError('Invalid start date or end date format.')
    }
    if (end < start) {
      throw new BadRequestError('Leave end date cannot be earlier than start date.')
    }

    // Determine weekly off days from active shift (default SUNDAY)
    const activeShift = employee.employeeShifts[0]?.shiftMaster
    const weeklyOffDaysConfig = activeShift?.weeklyOffDays?.toUpperCase() || 'SUNDAY'
    const offDayNames = weeklyOffDaysConfig.split(',').map((s: string) => s.trim())
    const dayOfWeekNames = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY']

    // Fetch active holidays in date range for employee branch/company
    const holidays = await holidayService.getActiveHolidaysForDateRange(
      companyId,
      employee.branchId,
      start,
      end
    )
    const holidayDateSet = new Set(holidays.map((h) => h.date.toISOString().slice(0, 10)))

    let calendarDays = 0
    let weeklyOffDays = 0
    let holidayDays = 0
    let workingDays = 0
    const matchedHolidays: { name: string; date: string; type: string }[] = []

    const cur = new Date(start)
    while (cur <= end) {
      calendarDays++
      const dayName = dayOfWeekNames[cur.getUTCDay()] || 'SUNDAY'
      const dateKey = cur.toISOString().slice(0, 10)
      const isOffDay = offDayNames.includes(dayName)
      const isHoliday = holidayDateSet.has(dateKey)

      if (isOffDay) {
        weeklyOffDays++
      } else if (isHoliday) {
        holidayDays++
        const found = holidays.find((h) => h.date.toISOString().slice(0, 10) === dateKey)
        if (found) {
          matchedHolidays.push({ name: found.name, date: dateKey, type: found.type })
        }
      } else {
        workingDays++
      }

      cur.setUTCDate(cur.getUTCDate() + 1)
    }

    let chargedDays = workingDays
    if (dto.isHalfDay) {
      chargedDays = 0.5
      workingDays = 0.5
    }

    return {
      calendarDays,
      workingDays,
      holidayDays,
      weeklyOffDays,
      chargedDays,
      holidaysInRange: matchedHolidays,
    }
  }

  /**
   * List leave requests with role-based scoping and filters.
   */
  async listLeaveRequests(
    companyId: string,
    branchId?: string | undefined,
    filters?: {
      employeeId?: string | undefined
      status?: string | undefined
      leaveType?: string | undefined
      scope?: 'all' | 'team' | 'my' | undefined
      currentEmployeeId?: string | undefined
    } | undefined
  ) {
    const where: Prisma.LeaveRequestWhereInput = {
      companyId,
      ...(branchId ? { OR: [{ branchId }, { branchId: null }] } : {}),
      ...(filters?.status ? { status: filters.status } : {}),
      ...(filters?.leaveType ? { leaveType: filters.leaveType } : {}),
    }

    if (filters?.scope === 'my' && filters.currentEmployeeId) {
      where.employeeId = filters.currentEmployeeId
    } else if (filters?.scope === 'team' && filters.currentEmployeeId) {
      // Find all employees reporting to current employee
      const reports = await prisma.employee.findMany({
        where: { companyId, reportingManagerId: filters.currentEmployeeId },
        select: { id: true },
      })
      const reportIds = reports.map((r) => r.id)
      where.employeeId = { in: reportIds }
    } else if (filters?.employeeId) {
      where.employeeId = filters.employeeId
    }

    return prisma.leaveRequest.findMany({
      where,
      include: {
        employee: {
          select: {
            id: true,
            name: true,
            phone: true,
            email: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
          },
        },
        approvedBy: { select: { id: true, name: true } },
        auditLogs: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  /**
   * Apply / Create leave request with auto-breakdown calculation and balance validation.
   */
  async createLeaveRequest(
    companyId: string,
    branchId: string | undefined,
    dto: CreateLeaveRequestEnhancedDto,
    applicantContext?: { userId?: string | undefined; userName?: string | undefined } | undefined
  ) {
    // Calculate leave days
    const breakdown = await this.calculateLeaveDays(companyId, {
      employeeId: dto.employeeId,
      startDate: dto.startDate,
      endDate: dto.endDate,
      isHalfDay: dto.isHalfDay,
      halfDayPeriod: dto.halfDayPeriod,
    })

    const finalChargedDays = dto.totalDays !== undefined && dto.totalDays > 0
      ? dto.totalDays
      : breakdown.chargedDays

    const start = new Date(`${dto.startDate}T00:00:00.000Z`)
    const end = new Date(`${dto.endDate}T00:00:00.000Z`)
    const year = start.getUTCFullYear()

    // Validate balance for paid/limited leave types
    const leaveConfig = await prisma.leaveTypeConfig.findFirst({
      where: { companyId, code: dto.leaveType },
    })
    const isPaid = leaveConfig ? leaveConfig.isPaid : dto.leaveType !== 'UNPAID'

    if (isPaid && dto.leaveType !== 'UNPAID') {
      const balance = await prisma.leaveBalance.findUnique({
        where: {
          employeeId_year_leaveType: {
            employeeId: dto.employeeId,
            year,
            leaveType: dto.leaveType,
          },
        },
      })
      if (balance) {
        const available = Number(balance.balanceDays)
        if (available < finalChargedDays) {
          // Check if pending leaves also exist
          throw new BadRequestError(
            `Insufficient ${dto.leaveType} leave balance. Available: ${available} day(s), Requested: ${finalChargedDays} day(s).`
          )
        }
      }
    }

    const created = await prisma.leaveRequest.create({
      data: {
        companyId,
        branchId: branchId || null,
        employeeId: dto.employeeId,
        leaveType: dto.leaveType,
        startDate: start,
        endDate: end,
        totalDays: new Prisma.Decimal(finalChargedDays),
        isHalfDay: dto.isHalfDay ?? false,
        halfDayPeriod: dto.halfDayPeriod || null,
        calendarDays: new Prisma.Decimal(breakdown.calendarDays),
        workingDays: new Prisma.Decimal(breakdown.workingDays),
        holidayDays: new Prisma.Decimal(breakdown.holidayDays),
        weeklyOffDays: new Prisma.Decimal(breakdown.weeklyOffDays),
        reason: dto.reason,
        status: 'PENDING',
        auditLogs: {
          create: {
            companyId,
            action: 'APPLIED',
            performedById: applicantContext?.userId || null,
            performedByName: applicantContext?.userName || 'Employee',
            newStatus: 'PENDING',
            remarks: `Applied for ${finalChargedDays} day(s). ${dto.reason}`,
            metadata: {
              calendarDays: breakdown.calendarDays,
              workingDays: breakdown.workingDays,
              holidayDays: breakdown.holidayDays,
              weeklyOffDays: breakdown.weeklyOffDays,
            },
          },
        },
      },
      include: {
        employee: { select: { id: true, name: true } },
        auditLogs: true,
      },
    })

    return created
  }

  /**
   * Approve leave request with balance deduction, approver audit log, and optional comments.
   */
  async approveLeaveRequest(
    companyId: string,
    id: string,
    approverContext: {
      userId?: string | undefined
      userName?: string | undefined
      approverEmployeeId?: string | undefined
      userEmail?: string | undefined
    }
  ) {
    const leave = await prisma.leaveRequest.findFirst({
      where: { id, companyId },
      include: { employee: true },
    })
    if (!leave) throw new NotFoundError('Leave request not found.')
    if (leave.status !== 'PENDING') {
      throw new BadRequestError(`Cannot approve leave request in ${leave.status} status.`)
    }

    // Check self-approval: A manager or employee cannot approve their own leave request
    let isSelfApproval = false
    if (approverContext.approverEmployeeId && leave.employeeId === approverContext.approverEmployeeId) {
      isSelfApproval = true
    } else if (
      approverContext.userEmail &&
      leave.employee?.email &&
      approverContext.userEmail.trim().toLowerCase() === leave.employee.email.trim().toLowerCase()
    ) {
      isSelfApproval = true
    } else if (approverContext.userId) {
      const userRecord = await prisma.user.findUnique({
        where: { id: approverContext.userId },
        select: { email: true },
      })
      if (
        userRecord?.email &&
        leave.employee?.email &&
        userRecord.email.trim().toLowerCase() === leave.employee.email.trim().toLowerCase()
      ) {
        isSelfApproval = true
      }
    }

    if (isSelfApproval) {
      throw new BadRequestError(
        'Self-approval is not permitted. A manager cannot approve their own leave request. It must be approved by another manager or administrator.'
      )
    }

    // Deduct from LeaveBalance if exists
    const year = leave.startDate.getUTCFullYear()
    const balance = await prisma.leaveBalance.findUnique({
      where: {
        employeeId_year_leaveType: {
          employeeId: leave.employeeId,
          year,
          leaveType: leave.leaveType,
        },
      },
    })

    if (balance) {
      const used = balance.usedDays.plus(leave.totalDays)
      const avail = balance.allocatedDays.minus(used)
      await prisma.leaveBalance.update({
        where: { id: balance.id },
        data: {
          usedDays: used,
          balanceDays: avail,
        },
      })
    }

    const approverEmployee = approverContext.approverEmployeeId
      ? await prisma.employee.findUnique({ where: { id: approverContext.approverEmployeeId } })
      : null

    const updated = await prisma.leaveRequest.update({
      where: { id },
      data: {
        status: 'APPROVED',
        approvedById: approverEmployee?.id || null,
        approvedAt: new Date(),
        auditLogs: {
          create: {
            companyId,
            action: 'APPROVED',
            performedById: approverContext.userId || null,
            performedByName: approverContext.userName || 'Approver',
            previousStatus: 'PENDING',
            newStatus: 'APPROVED',
            remarks: 'Leave approved.',
          },
        },
      },
      include: {
        employee: { select: { id: true, name: true } },
        approvedBy: { select: { id: true, name: true } },
        auditLogs: true,
      },
    })

    return updated
  }

  /**
   * Reject leave request with rejection reason and audit log.
   */
  async rejectLeaveRequest(
    companyId: string,
    id: string,
    rejectionReason: string,
    rejecterContext: {
      userId?: string | undefined
      userName?: string | undefined
      rejecterEmployeeId?: string | undefined
      userEmail?: string | undefined
    }
  ) {
    const leave = await prisma.leaveRequest.findFirst({
      where: { id, companyId },
      include: { employee: true },
    })
    if (!leave) throw new NotFoundError('Leave request not found.')
    if (leave.status !== 'PENDING') {
      throw new BadRequestError(`Cannot reject leave request in ${leave.status} status.`)
    }

    // Check self-rejection: A manager or employee cannot review/reject their own leave request
    let isSelfReview = false
    if (rejecterContext.rejecterEmployeeId && leave.employeeId === rejecterContext.rejecterEmployeeId) {
      isSelfReview = true
    } else if (
      rejecterContext.userEmail &&
      leave.employee?.email &&
      rejecterContext.userEmail.trim().toLowerCase() === leave.employee.email.trim().toLowerCase()
    ) {
      isSelfReview = true
    } else if (rejecterContext.userId) {
      const userRecord = await prisma.user.findUnique({
        where: { id: rejecterContext.userId },
        select: { email: true },
      })
      if (
        userRecord?.email &&
        leave.employee?.email &&
        userRecord.email.trim().toLowerCase() === leave.employee.email.trim().toLowerCase()
      ) {
        isSelfReview = true
      }
    }

    if (isSelfReview) {
      throw new BadRequestError(
        'Self-review is not permitted. A manager cannot reject their own leave request. It must be reviewed by another manager or administrator.'
      )
    }

    const updated = await prisma.leaveRequest.update({
      where: { id },
      data: {
        status: 'REJECTED',
        rejectionReason: rejectionReason.trim(),
        auditLogs: {
          create: {
            companyId,
            action: 'REJECTED',
            performedById: rejecterContext.userId || null,
            performedByName: rejecterContext.userName || 'Approver',
            previousStatus: 'PENDING',
            newStatus: 'REJECTED',
            remarks: rejectionReason.trim(),
          },
        },
      },
      include: {
        employee: { select: { id: true, name: true } },
        auditLogs: true,
      },
    })

    return updated
  }

  /**
   * Cancel leave request: employee cancels own pending leave, or restores balance if already approved.
   */
  async cancelLeaveRequest(
    companyId: string,
    id: string,
    cancellerContext: { userId?: string | undefined; userName?: string | undefined; employeeId?: string | undefined; isHrAdmin?: boolean | undefined }
  ) {
    const leave = await prisma.leaveRequest.findFirst({
      where: { id, companyId },
    })
    if (!leave) throw new NotFoundError('Leave request not found.')
    if (leave.status === 'CANCELLED') {
      throw new BadRequestError('Leave request is already cancelled.')
    }

    // If regular employee, can only cancel own pending leave
    if (!cancellerContext.isHrAdmin && leave.status !== 'PENDING') {
      throw new BadRequestError('Only pending leave requests can be cancelled by employee.')
    }

    // If was APPROVED, reverse the deducted balance
    if (leave.status === 'APPROVED') {
      const year = leave.startDate.getUTCFullYear()
      const balance = await prisma.leaveBalance.findUnique({
        where: {
          employeeId_year_leaveType: {
            employeeId: leave.employeeId,
            year,
            leaveType: leave.leaveType,
          },
        },
      })
      if (balance) {
        const used = balance.usedDays.minus(leave.totalDays)
        const avail = balance.allocatedDays.minus(used)
        await prisma.leaveBalance.update({
          where: { id: balance.id },
          data: {
            usedDays: used,
            balanceDays: avail,
          },
        })
      }
    }

    const updated = await prisma.leaveRequest.update({
      where: { id },
      data: {
        status: 'CANCELLED',
        auditLogs: {
          create: {
            companyId,
            action: 'CANCELLED',
            performedById: cancellerContext.userId || null,
            performedByName: cancellerContext.userName || 'Employee',
            previousStatus: leave.status,
            newStatus: 'CANCELLED',
            remarks: 'Leave cancelled.',
          },
        },
      },
      include: {
        employee: { select: { id: true, name: true } },
        auditLogs: true,
      },
    })

    return updated
  }

  /**
   * Exception correction by HR / Admin.
   * Adjusts dates, leave type, or status after the fact with full audit log and balance adjustment.
   */
  async correctLeaveException(
    companyId: string,
    dto: CorrectLeaveExceptionDto,
    adminContext: { userId?: string | undefined; userName?: string | undefined }
  ) {
    const leave = await prisma.leaveRequest.findFirst({
      where: { id: dto.leaveRequestId, companyId },
    })
    if (!leave) throw new NotFoundError('Leave request not found.')

    const oldStatus = leave.status
    const oldTotalDays = Number(leave.totalDays)
    const oldLeaveType = leave.leaveType
    const oldYear = leave.startDate.getUTCFullYear()

    let newStart = leave.startDate
    let newEnd = leave.endDate
    let newTotalDays = oldTotalDays
    let calendarDays = leave.calendarDays
    let workingDays = leave.workingDays
    let holidayDays = leave.holidayDays
    let weeklyOffDays = leave.weeklyOffDays

    if (dto.newStartDate || dto.newEndDate) {
      const startStr = dto.newStartDate || leave.startDate.toISOString().slice(0, 10)
      const endStr = dto.newEndDate || leave.endDate.toISOString().slice(0, 10)
      const breakdown = await this.calculateLeaveDays(companyId, {
        employeeId: leave.employeeId,
        startDate: startStr,
        endDate: endStr,
        isHalfDay: dto.isHalfDay ?? leave.isHalfDay,
        halfDayPeriod: dto.halfDayPeriod || leave.halfDayPeriod || undefined,
      })
      newStart = new Date(`${startStr}T00:00:00.000Z`)
      newEnd = new Date(`${endStr}T00:00:00.000Z`)
      newTotalDays = breakdown.chargedDays
      calendarDays = new Prisma.Decimal(breakdown.calendarDays)
      workingDays = new Prisma.Decimal(breakdown.workingDays)
      holidayDays = new Prisma.Decimal(breakdown.holidayDays)
      weeklyOffDays = new Prisma.Decimal(breakdown.weeklyOffDays)
    }

    const targetStatus = dto.newStatus || oldStatus
    const targetLeaveType = dto.newLeaveType || oldLeaveType

    // Handle Leave Balance reversal and re-application if status was/is APPROVED
    if (oldStatus === 'APPROVED') {
      const oldBal = await prisma.leaveBalance.findUnique({
        where: {
          employeeId_year_leaveType: {
            employeeId: leave.employeeId,
            year: oldYear,
            leaveType: oldLeaveType,
          },
        },
      })
      if (oldBal) {
        const revertedUsed = oldBal.usedDays.minus(leave.totalDays)
        await prisma.leaveBalance.update({
          where: { id: oldBal.id },
          data: {
            usedDays: revertedUsed,
            balanceDays: oldBal.allocatedDays.minus(revertedUsed),
          },
        })
      }
    }

    if (targetStatus === 'APPROVED') {
      const newYear = newStart.getUTCFullYear()
      const newBal = await prisma.leaveBalance.findUnique({
        where: {
          employeeId_year_leaveType: {
            employeeId: leave.employeeId,
            year: newYear,
            leaveType: targetLeaveType,
          },
        },
      })
      if (newBal) {
        const addedUsed = newBal.usedDays.plus(newTotalDays)
        await prisma.leaveBalance.update({
          where: { id: newBal.id },
          data: {
            usedDays: addedUsed,
            balanceDays: newBal.allocatedDays.minus(addedUsed),
          },
        })
      }
    }

    const updated = await prisma.leaveRequest.update({
      where: { id: dto.leaveRequestId },
      data: {
        startDate: newStart,
        endDate: newEnd,
        totalDays: new Prisma.Decimal(newTotalDays),
        status: targetStatus,
        leaveType: targetLeaveType,
        ...(dto.isHalfDay !== undefined ? { isHalfDay: dto.isHalfDay } : {}),
        ...(dto.halfDayPeriod !== undefined ? { halfDayPeriod: dto.halfDayPeriod } : {}),
        ...(calendarDays ? { calendarDays } : {}),
        ...(workingDays ? { workingDays } : {}),
        ...(holidayDays ? { holidayDays } : {}),
        ...(weeklyOffDays ? { weeklyOffDays } : {}),
        auditLogs: {
          create: {
            companyId,
            action: 'EXCEPTION_CORRECTED',
            performedById: adminContext.userId || null,
            performedByName: adminContext.userName || 'HR Admin',
            previousStatus: oldStatus,
            newStatus: targetStatus,
            remarks: `Exception correction: ${dto.reason}`,
            metadata: {
              oldStartDate: leave.startDate.toISOString().slice(0, 10),
              newStartDate: newStart.toISOString().slice(0, 10),
              oldTotalDays,
              newTotalDays,
              oldLeaveType,
              newLeaveType: targetLeaveType,
            },
          },
        },
      },
      include: {
        employee: { select: { id: true, name: true } },
        auditLogs: true,
      },
    })

    return updated
  }

  /**
   * Leave Balances with Opening, Accrued, Allocated, Used, Pending, Available.
   */
  async getDetailedLeaveBalances(companyId: string, employeeId?: string, year?: number) {
    const queryYear = year || new Date().getUTCFullYear()

    const balances = await prisma.leaveBalance.findMany({
      where: {
        companyId,
        year: queryYear,
        ...(employeeId ? { employeeId } : {}),
      },
      include: {
        employee: { select: { id: true, name: true, department: { select: { name: true } } } },
      },
    })

    // Fetch pending leave requests for these employees to compute pending days in the query year
    const startOfYear = new Date(Date.UTC(queryYear, 0, 1))
    const endOfYear = new Date(Date.UTC(queryYear, 11, 31, 23, 59, 59, 999))
    const pendingLeaves = await prisma.leaveRequest.findMany({
      where: {
        companyId,
        status: 'PENDING',
        startDate: { gte: startOfYear, lte: endOfYear },
        ...(employeeId ? { employeeId } : {}),
      },
      select: {
        employeeId: true,
        leaveType: true,
        totalDays: true,
      },
    })

    const pendingMap = new Map<string, number>()
    for (const pl of pendingLeaves) {
      const key = `${pl.employeeId}:${pl.leaveType}`
      pendingMap.set(key, (pendingMap.get(key) || 0) + Number(pl.totalDays))
    }

    return balances.map((b) => {
      const opening = Number(b.openingDays || 0)
      const accrued = Number(b.accruedDays || 0)
      const allocated = Number(b.allocatedDays || 0) || (opening + accrued)
      const used = Number(b.usedDays || 0)
      const pending = pendingMap.get(`${b.employeeId}:${b.leaveType}`) || 0
      const available = Math.max(0, allocated - used - pending)

      return {
        id: b.id,
        companyId: b.companyId,
        employeeId: b.employeeId,
        employeeName: b.employee.name,
        departmentName: b.employee.department?.name || '—',
        year: b.year,
        leaveType: b.leaveType,
        openingDays: opening,
        accruedDays: accrued,
        allocatedDays: allocated,
        usedDays: used,
        pendingDays: pending,
        availableDays: available,
        balanceDays: Number(b.balanceDays),
      }
    })
  }

  /**
   * HR Adjust leave balance (Opening, Accrued, Allocated).
   */
  async adjustLeaveBalance(
    companyId: string,
    dto: AdjustLeaveBalanceDto,
    adminContext: { userId?: string | undefined; userName?: string | undefined }
  ) {
    const existing = await prisma.leaveBalance.findUnique({
      where: {
        employeeId_year_leaveType: {
          employeeId: dto.employeeId,
          year: dto.year,
          leaveType: dto.leaveType,
        },
      },
    })

    const opening = dto.openingDays !== undefined
      ? new Prisma.Decimal(dto.openingDays)
      : existing?.openingDays || new Prisma.Decimal(0)

    const accrued = dto.accruedDays !== undefined
      ? new Prisma.Decimal(dto.accruedDays)
      : existing?.accruedDays || new Prisma.Decimal(0)

    const allocated = dto.allocatedDays !== undefined
      ? new Prisma.Decimal(dto.allocatedDays)
      : opening.plus(accrued)

    const used = existing?.usedDays || new Prisma.Decimal(0)
    const balance = allocated.minus(used)

    return prisma.leaveBalance.upsert({
      where: {
        employeeId_year_leaveType: {
          employeeId: dto.employeeId,
          year: dto.year,
          leaveType: dto.leaveType,
        },
      },
      create: {
        companyId,
        employeeId: dto.employeeId,
        year: dto.year,
        leaveType: dto.leaveType,
        openingDays: opening,
        accruedDays: accrued,
        allocatedDays: allocated,
        usedDays: used,
        balanceDays: balance,
      },
      update: {
        openingDays: opening,
        accruedDays: accrued,
        allocatedDays: allocated,
        balanceDays: balance,
      },
    })
  }

  // ─── Configurable Leave Types CRUD ──────────────────────────────────────────
  async listLeaveTypes(companyId: string) {
    let types = await prisma.leaveTypeConfig.findMany({
      where: { companyId },
      orderBy: { name: 'asc' },
    })

    // Auto-seed default types if none exist yet for the company
    if (types.length === 0) {
      const defaults = [
        { name: 'Casual Leave', code: 'CASUAL', daysPerYear: 12, isPaid: true, requiresApproval: true },
        { name: 'Sick Leave', code: 'SICK', daysPerYear: 10, isPaid: true, requiresApproval: true },
        { name: 'Privilege / Earned Leave', code: 'EARNED', daysPerYear: 15, isPaid: true, requiresApproval: true },
        { name: 'Maternity Leave', code: 'MATERNITY', daysPerYear: 180, isPaid: true, requiresApproval: true },
        { name: 'Paternity Leave', code: 'PATERNITY', daysPerYear: 15, isPaid: true, requiresApproval: true },
        { name: 'Compensatory Off', code: 'COMP_OFF', daysPerYear: 0, isPaid: true, requiresApproval: true },
        { name: 'Unpaid Leave (LOP)', code: 'UNPAID', daysPerYear: 0, isPaid: false, requiresApproval: true },
      ]
      for (const d of defaults) {
        await prisma.leaveTypeConfig.create({
          data: {
            companyId,
            name: d.name,
            code: d.code,
            daysPerYear: new Prisma.Decimal(d.daysPerYear),
            isPaid: d.isPaid,
            requiresApproval: d.requiresApproval,
          },
        })
      }
      types = await prisma.leaveTypeConfig.findMany({
        where: { companyId },
        orderBy: { name: 'asc' },
      })
    }

    return types
  }

  async createLeaveType(
    companyId: string,
    data: {
      name: string
      code: string
      description?: string | null | undefined
      daysPerYear?: number | undefined
      isPaid?: boolean | undefined
      requiresApproval?: boolean | undefined
      carryForwardLimit?: number | undefined
    }
  ) {
    const existing = await prisma.leaveTypeConfig.findFirst({
      where: { companyId, code: data.code.toUpperCase().trim() },
    })
    if (existing) {
      throw new BadRequestError(`Leave type code '${data.code}' already exists.`)
    }

    return prisma.leaveTypeConfig.create({
      data: {
        companyId,
        name: data.name.trim(),
        code: data.code.toUpperCase().trim(),
        description: data.description?.trim() || null,
        daysPerYear: new Prisma.Decimal(data.daysPerYear || 0),
        isPaid: data.isPaid ?? true,
        requiresApproval: data.requiresApproval ?? true,
        carryForwardLimit: new Prisma.Decimal(data.carryForwardLimit || 0),
      },
    })
  }

  async updateLeaveType(
    id: string,
    companyId: string,
    data: {
      name?: string | undefined
      description?: string | null | undefined
      daysPerYear?: number | undefined
      isPaid?: boolean | undefined
      requiresApproval?: boolean | undefined
      carryForwardLimit?: number | undefined
      status?: string | undefined
    }
  ) {
    return prisma.leaveTypeConfig.update({
      where: { id },
      data: {
        ...(data.name ? { name: data.name.trim() } : {}),
        ...(data.description !== undefined ? { description: data.description?.trim() || null } : {}),
        ...(data.daysPerYear !== undefined ? { daysPerYear: new Prisma.Decimal(data.daysPerYear) } : {}),
        ...(data.isPaid !== undefined ? { isPaid: data.isPaid } : {}),
        ...(data.requiresApproval !== undefined ? { requiresApproval: data.requiresApproval } : {}),
        ...(data.carryForwardLimit !== undefined ? { carryForwardLimit: new Prisma.Decimal(data.carryForwardLimit) } : {}),
        ...(data.status ? { status: data.status } : {}),
      },
    })
  }

  // ─── Visual Leave & Holiday Calendar ─────────────────────────────────────────
  async getVisualCalendar(
    companyId: string,
    branchId: string | undefined,
    year: number,
    month: number, // 1 - 12
    filters?: { scope?: string | undefined; currentEmployeeId?: string | undefined } | undefined
  ) {
    const startOfMonth = new Date(Date.UTC(year, month - 1, 1))
    const endOfMonth = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999))

    // 1. Fetch holidays
    const holidays = await holidayService.getActiveHolidaysForDateRange(
      companyId,
      branchId,
      startOfMonth,
      endOfMonth
    )

    // 2. Fetch leaves active in this month
    const where: Prisma.LeaveRequestWhereInput = {
      companyId,
      status: { in: ['APPROVED', 'PENDING'] },
      startDate: { lte: endOfMonth },
      endDate: { gte: startOfMonth },
    }

    if (filters?.scope === 'my' && filters.currentEmployeeId) {
      where.employeeId = filters.currentEmployeeId
    } else if (filters?.scope === 'team' && filters.currentEmployeeId) {
      const reports = await prisma.employee.findMany({
        where: { companyId, reportingManagerId: filters.currentEmployeeId },
        select: { id: true },
      })
      where.employeeId = { in: reports.map((r) => r.id) }
    }

    const leaves = await prisma.leaveRequest.findMany({
      where,
      include: {
        employee: { select: { id: true, name: true } },
      },
    })

    return {
      year,
      month,
      holidays: holidays.map((h) => ({
        id: h.id,
        name: h.name,
        date: h.date.toISOString().slice(0, 10),
        type: h.type,
      })),
      leaves: leaves.map((l) => ({
        id: l.id,
        employeeId: l.employeeId,
        employeeName: l.employee.name,
        leaveType: l.leaveType,
        startDate: l.startDate.toISOString().slice(0, 10),
        endDate: l.endDate.toISOString().slice(0, 10),
        totalDays: Number(l.totalDays),
        status: l.status,
        isHalfDay: l.isHalfDay,
      })),
    }
  }
}

export const leaveService = new LeaveService()
