import { prisma } from '../lib/prisma'
import { Prisma } from '@prisma/client'
import { BadRequestError, NotFoundError, ConflictError } from '../common/errors/app-error'
import { holidayService } from './holiday.service'
import { accountingEngine } from '../accounting/accounting-engine.service'
import type {
  SalaryStructureDto,
  PayrollConfigDto,
  ProcessIndustrialPayrollDto,
  SalaryPaymentDto,
  BulkSalaryPaymentDto,
  ReopenPayrollDto,
  PayrollException,
} from './payroll.types'

// Helper to reliably construct Prisma.Decimal
function toDec(val: number | string | Prisma.Decimal | null | undefined, defaultVal = '0'): Prisma.Decimal {
  if (val === null || val === undefined) return new Prisma.Decimal(defaultVal)
  if (val instanceof Prisma.Decimal) return val
  const str = String(val).trim()
  if (str === '' || isNaN(Number(str))) return new Prisma.Decimal(defaultVal)
  return new Prisma.Decimal(str)
}

function round2(d: Prisma.Decimal): Prisma.Decimal {
  return d.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
}

export class PayrollService {
  // ─── Payroll Configuration ──────────────────────────────────────────────────
  async getPayrollConfig(companyId: string) {
    let config = await prisma.payrollConfig.findUnique({
      where: { companyId },
    })

    if (!config) {
      config = await prisma.payrollConfig.create({
        data: {
          companyId,
          pfEmployeePercent: new Prisma.Decimal('12.0'),
          pfEmployerPercent: new Prisma.Decimal('12.0'),
          pfWageLimit: new Prisma.Decimal('15000.00'),
          esiEmployeePercent: new Prisma.Decimal('0.75'),
          esiEmployerPercent: new Prisma.Decimal('3.25'),
          esiWageLimit: new Prisma.Decimal('21000.00'),
          standardMonthlyDays: 30,
          daysCalculationBasis: 'CALENDAR_DAYS',
          overtimeMultiplier: new Prisma.Decimal('1.5'),
          ptSlabs: [
            { min: 0, max: 15000, pt: 0 },
            { min: 15001, max: 20000, pt: 150 },
            { min: 20001, max: 999999999, pt: 200 },
          ],
        },
      })
    }

    return config
  }

  async updatePayrollConfig(companyId: string, dto: PayrollConfigDto) {
    const data: Prisma.PayrollConfigUpdateInput = {}

    if (dto.pfEmployeePercent !== undefined) data.pfEmployeePercent = toDec(dto.pfEmployeePercent)
    if (dto.pfEmployerPercent !== undefined) data.pfEmployerPercent = toDec(dto.pfEmployerPercent)
    if (dto.pfWageLimit !== undefined) data.pfWageLimit = toDec(dto.pfWageLimit)
    if (dto.esiEmployeePercent !== undefined) data.esiEmployeePercent = toDec(dto.esiEmployeePercent)
    if (dto.esiEmployerPercent !== undefined) data.esiEmployerPercent = toDec(dto.esiEmployerPercent)
    if (dto.esiWageLimit !== undefined) data.esiWageLimit = toDec(dto.esiWageLimit)
    if (dto.standardMonthlyDays !== undefined) data.standardMonthlyDays = dto.standardMonthlyDays
    if (dto.daysCalculationBasis !== undefined) data.daysCalculationBasis = dto.daysCalculationBasis
    if (dto.overtimeMultiplier !== undefined) data.overtimeMultiplier = toDec(dto.overtimeMultiplier)
    if (dto.ptSlabs !== undefined) data.ptSlabs = dto.ptSlabs as unknown as Prisma.InputJsonValue

    return prisma.payrollConfig.upsert({
      where: { companyId },
      create: {
        companyId,
        pfEmployeePercent: dto.pfEmployeePercent ? toDec(dto.pfEmployeePercent) : new Prisma.Decimal('12.0'),
        pfEmployerPercent: dto.pfEmployerPercent ? toDec(dto.pfEmployerPercent) : new Prisma.Decimal('12.0'),
        pfWageLimit: dto.pfWageLimit ? toDec(dto.pfWageLimit) : new Prisma.Decimal('15000.00'),
        esiEmployeePercent: dto.esiEmployeePercent ? toDec(dto.esiEmployeePercent) : new Prisma.Decimal('0.75'),
        esiEmployerPercent: dto.esiEmployerPercent ? toDec(dto.esiEmployerPercent) : new Prisma.Decimal('3.25'),
        esiWageLimit: dto.esiWageLimit ? toDec(dto.esiWageLimit) : new Prisma.Decimal('21000.00'),
        standardMonthlyDays: dto.standardMonthlyDays ?? 30,
        daysCalculationBasis: dto.daysCalculationBasis ?? 'CALENDAR_DAYS',
        overtimeMultiplier: dto.overtimeMultiplier ? toDec(dto.overtimeMultiplier) : new Prisma.Decimal('1.5'),
        ptSlabs: (dto.ptSlabs as unknown as Prisma.InputJsonValue) ?? [
          { min: 0, max: 15000, pt: 0 },
          { min: 15001, max: 20000, pt: 150 },
          { min: 20001, max: 999999999, pt: 200 },
        ],
      },
      update: data,
    })
  }

  // ─── Salary Structure Management ────────────────────────────────────────────
  async getSalaryStructure(companyId: string, employeeId: string) {
    const employee = await prisma.employee.findFirst({
      where: { id: employeeId, companyId },
    })
    if (!employee) throw new NotFoundError('Employee not found.')

    const structure = await prisma.salaryStructure.findFirst({
      where: { employeeId, companyId, status: 'ACTIVE' },
      orderBy: { effectiveFrom: 'desc' },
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
      },
    })

    return structure
  }

  async listSalaryStructures(companyId: string, branchId?: string) {
    return prisma.salaryStructure.findMany({
      where: {
        companyId,
        ...(branchId ? { branchId } : {}),
      },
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
      },
      orderBy: [{ status: 'asc' }, { effectiveFrom: 'desc' }],
    })
  }

  async upsertSalaryStructure(companyId: string, branchId: string | undefined, dto: SalaryStructureDto) {
    const employee = await prisma.employee.findFirst({
      where: { id: dto.employeeId, companyId },
    })
    if (!employee) throw new NotFoundError('Employee not found.')

    const effectiveFrom = new Date(`${dto.effectiveFrom}T00:00:00.000Z`)
    const effectiveTo = dto.effectiveTo ? new Date(`${dto.effectiveTo}T00:00:00.000Z`) : null

    // Deactivate previous active structures if this new one is active
    if (dto.status !== 'INACTIVE') {
      await prisma.salaryStructure.updateMany({
        where: {
          employeeId: dto.employeeId,
          companyId,
          status: 'ACTIVE',
        },
        data: { status: 'REVISED' },
      })
    }

    return prisma.salaryStructure.create({
      data: {
        companyId,
        branchId: branchId ?? employee.branchId ?? null,
        employeeId: dto.employeeId,
        effectiveFrom,
        effectiveTo,
        basicSalary: round2(toDec(dto.basicSalary)),
        hra: round2(toDec(dto.hra)),
        conveyance: round2(toDec(dto.conveyance)),
        specialAllowance: round2(toDec(dto.specialAllowance)),
        otherAllowances: round2(toDec(dto.otherAllowances)),
        productionIncentive: round2(toDec(dto.productionIncentive)),
        salesIncentive: round2(toDec(dto.salesIncentive)),
        pieceWorkLabour: round2(toDec(dto.pieceWorkLabour)),
        attendanceIncentive: round2(toDec(dto.attendanceIncentive)),
        otherEarnings: round2(toDec(dto.otherEarnings)),
        pfApplicable: dto.pfApplicable ?? true,
        esiApplicable: dto.esiApplicable ?? true,
        ptApplicable: dto.ptApplicable ?? true,
        tdsMonthly: round2(toDec(dto.tdsMonthly)),
        overtimeApplicable: dto.overtimeApplicable ?? true,
        overtimeRateBasis: dto.overtimeRateBasis ?? 'FIXED_HOURLY',
        overtimeHourlyRate: round2(toDec(dto.overtimeHourlyRate)),
        status: dto.status ?? 'ACTIVE',
      },
      include: {
        employee: {
          select: { id: true, name: true },
        },
      },
    })
  }

  // ─── Payroll Periods ────────────────────────────────────────────────────────
  async getOrCreatePeriod(companyId: string, branchId: string | undefined, month: number, year: number, userId?: string) {
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ]
    const periodName = `${monthNames[month - 1]} ${year}`
    const startDate = new Date(Date.UTC(year, month - 1, 1))
    const endDate = new Date(Date.UTC(year, month, 0)) // last day of month
    const totalWorkingDays = endDate.getUTCDate()

    let period = await prisma.payrollPeriod.findUnique({
      where: {
        companyId_year_month: { companyId, year, month },
      },
    })

    if (!period) {
      period = await prisma.payrollPeriod.create({
        data: {
          companyId,
          branchId: branchId ?? null,
          month,
          year,
          periodName,
          startDate,
          endDate,
          totalWorkingDays,
          status: 'DRAFT',
          processedById: userId ?? null,
        },
      })
    }

    return period
  }

  async listPayrollPeriods(companyId: string, branchId?: string, year?: number) {
    return prisma.payrollPeriod.findMany({
      where: {
        companyId,
        ...(branchId ? { branchId } : {}),
        ...(year ? { year } : {}),
      },
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
      include: {
        _count: {
          select: { payrollRecords: true },
        },
      },
    })
  }

  async getPayrollPeriod(companyId: string, id: string) {
    const period = await prisma.payrollPeriod.findFirst({
      where: { id, companyId },
      include: {
        payrollRecords: {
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
            salaryPayments: true,
          },
          orderBy: { employee: { name: 'asc' } },
        },
        accountingEntries: true,
      },
    })

    if (!period) throw new NotFoundError('Payroll period not found.')
    return period
  }

  // ─── Industrial Payroll Calculation & Processing ────────────────────────────
  async processIndustrialPayroll(
    companyId: string,
    branchId: string | undefined,
    dto: ProcessIndustrialPayrollDto,
    userId?: string
  ) {
    const { month, year } = dto
    const period = await this.getOrCreatePeriod(companyId, branchId, month, year, userId)

    if (period.status === 'LOCKED') {
      throw new ConflictError(`Payroll period ${period.periodName} is LOCKED. Reopen the period to recalculate.`)
    }

    // Load company config
    const config = await this.getPayrollConfig(companyId)

    // Determine target employees
    const employeeFilter: Prisma.EmployeeWhereInput = {
      companyId,
      status: 'ACTIVE',
      ...(dto.branchId ? { branchId: dto.branchId } : branchId ? { branchId } : {}),
      ...(dto.employeeId ? { id: dto.employeeId } : {}),
    }

    const employees = await prisma.employee.findMany({
      where: employeeFilter,
      include: {
        department: true,
        designation: true,
        salaryStructures: {
          where: { status: 'ACTIVE' },
          orderBy: { effectiveFrom: 'desc' },
          take: 1,
        },
        employeeShifts: {
          where: {
            effectiveFrom: { lte: period.endDate },
            OR: [{ effectiveTo: null }, { effectiveTo: { gte: period.startDate } }],
          },
          include: { shiftMaster: true },
          take: 1,
        },
      },
      orderBy: { name: 'asc' },
    })

    if (employees.length === 0) {
      throw new BadRequestError('No eligible active employees found for the specified period.')
    }

    // Calculate days in month
    const daysInMonth = period.endDate.getUTCDate()
    const processedRecords = []

    let periodGrossPay = new Prisma.Decimal('0')
    let periodDeductions = new Prisma.Decimal('0')
    let periodNetSalary = new Prisma.Decimal('0')
    let periodEmployerCost = new Prisma.Decimal('0')

    // Mark period as PROCESSING
    await prisma.payrollPeriod.update({
      where: { id: period.id },
      data: { status: 'PROCESSING', processedAt: new Date(), processedById: userId ?? null },
    })

    for (const emp of employees) {
      const salaryStructure = emp.salaryStructures[0]
      const assignedShift = emp.employeeShifts[0]?.shiftMaster

      // Fetch monthly attendance records
      const attendance = await prisma.attendanceRecord.findMany({
        where: {
          employeeId: emp.id,
          date: { gte: period.startDate, lte: period.endDate },
        },
      })

      // Fetch monthly approved leaves
      const leaves = await prisma.leaveRequest.findMany({
        where: {
          employeeId: emp.id,
          status: 'APPROVED',
          startDate: { lte: period.endDate },
          endDate: { gte: period.startDate },
        },
      })

      // Calculate attendance statistics
      let presentCount = 0
      let halfDayCount = 0
      let absentCount = 0
      let attendanceLeaveCount = 0
      let weeklyOffCount = 0
      let holidayCount = 0
      let totalOvertimeHours = new Prisma.Decimal('0')
      let lateCount = 0
      let earlyCheckoutCount = 0

      for (const att of attendance) {
        if (att.status === 'PRESENT') presentCount++
        else if (att.status === 'HALF_DAY') halfDayCount++
        else if (att.status === 'ABSENT') absentCount++
        else if (att.status === 'LEAVE') attendanceLeaveCount++
        else if (att.status === 'WEEK_OFF') weeklyOffCount++
        else if (att.status === 'HOLIDAY') holidayCount++

        if (att.overtimeHours) {
          totalOvertimeHours = totalOvertimeHours.plus(att.overtimeHours)
        }

        // Late arrival check (if checkIn and shift are defined)
        if (att.checkIn && assignedShift) {
          const checkIn = new Date(att.checkIn)
          const shiftParts = assignedShift.startTime.split(':').map(Number)
          const shiftHour = shiftParts[0] ?? 9
          const shiftMinute = shiftParts[1] ?? 0
          const expectedCheckIn = new Date(checkIn)
          expectedCheckIn.setUTCHours(shiftHour, shiftMinute + (assignedShift.graceMinutes || 15), 0, 0)
          if (checkIn > expectedCheckIn) lateCount++
        }

        // Early checkout check (if checkOut and shift are defined)
        if (att.checkOut && assignedShift) {
          const checkOut = new Date(att.checkOut)
          const shiftEndParts = assignedShift.endTime.split(':').map(Number)
          const shiftEndHour = shiftEndParts[0] ?? 18
          const shiftEndMinute = shiftEndParts[1] ?? 0
          const expectedCheckOut = new Date(checkOut)
          expectedCheckOut.setUTCHours(shiftEndHour, shiftEndMinute - (assignedShift.earlyCheckoutMinutes || 15), 0, 0)
          if (checkOut < expectedCheckOut) earlyCheckoutCount++
        }
      }

      // Unpaid vs Paid leave days from approved LeaveRequests
      let paidLeaveDaysCount = 0
      let unpaidLeaveDaysCount = 0 // Loss of Pay (LOP)
      for (const leave of leaves) {
        const days = Number(leave.totalDays)
        if (leave.leaveType === 'UNPAID') {
          unpaidLeaveDaysCount += days
        } else {
          paidLeaveDaysCount += days
        }
      }

      // If no attendance records with status HOLIDAY, check HolidayCalendar
      if (holidayCount === 0) {
        const periodHolidays = await holidayService.getActiveHolidaysForDateRange(
          companyId,
          emp.branchId || branchId,
          period.startDate,
          period.endDate
        )
        holidayCount = periodHolidays.length
      }

      // Attendance summary numbers
      const presentDays = new Prisma.Decimal(presentCount).plus(new Prisma.Decimal(halfDayCount).times('0.5'))
      const halfDays = new Prisma.Decimal(halfDayCount)
      const absentDays = new Prisma.Decimal(absentCount)
      const paidLeaveDays = new Prisma.Decimal(paidLeaveDaysCount || attendanceLeaveCount)
      const unpaidLeaveDays = new Prisma.Decimal(unpaidLeaveDaysCount) // LOP days
      const weeklyOffDays = new Prisma.Decimal(weeklyOffCount || 4) // default fallback 4 Sundays
      const holidayDays = new Prisma.Decimal(holidayCount)
      const workingDays = new Prisma.Decimal(daysInMonth)

      // Base earnings from SalaryStructure or manual override
      const basicSalary = dto.basicSalary !== undefined
        ? round2(toDec(dto.basicSalary))
        : salaryStructure ? salaryStructure.basicSalary : new Prisma.Decimal('0')

      const hra = salaryStructure ? salaryStructure.hra : new Prisma.Decimal('0')
      const conveyance = salaryStructure ? salaryStructure.conveyance : new Prisma.Decimal('0')
      const specialAllowance = salaryStructure ? salaryStructure.specialAllowance : new Prisma.Decimal('0')
      const otherAllowances = salaryStructure ? salaryStructure.otherAllowances : new Prisma.Decimal('0')

      const allowances = dto.allowances !== undefined
        ? round2(toDec(dto.allowances))
        : hra.plus(conveyance).plus(specialAllowance).plus(otherAllowances)

      // Overtime calculation
      let overtimeHours = dto.overtimePay !== undefined
        ? new Prisma.Decimal('0')
        : totalOvertimeHours

      let overtimeRate = new Prisma.Decimal('0')
      let overtimePay = new Prisma.Decimal('0')

      if (dto.overtimePay !== undefined) {
        overtimePay = round2(toDec(dto.overtimePay))
      } else if (salaryStructure && salaryStructure.overtimeApplicable && overtimeHours.greaterThan(0)) {
        const standardDays = new Prisma.Decimal(config.standardMonthlyDays || 30)
        const shiftWorkingHours = assignedShift ? assignedShift.workingHours : new Prisma.Decimal('8.0')
        const otMultiplier = config.overtimeMultiplier || new Prisma.Decimal('1.5')

        if (salaryStructure.overtimeRateBasis === 'FIXED_HOURLY' && salaryStructure.overtimeHourlyRate.greaterThan(0)) {
          overtimeRate = salaryStructure.overtimeHourlyRate
        } else if (salaryStructure.overtimeRateBasis === 'GROSS_BASED') {
          const grossFixed = basicSalary.plus(allowances)
          const hourlyRate = grossFixed.dividedBy(standardDays.times(shiftWorkingHours))
          overtimeRate = round2(hourlyRate.times(otMultiplier))
        } else {
          // Default: BASIC_BASED
          const hourlyRate = basicSalary.dividedBy(standardDays.times(shiftWorkingHours))
          overtimeRate = round2(hourlyRate.times(otMultiplier))
        }

        overtimePay = round2(overtimeHours.times(overtimeRate))
      }

      // Incentives
      const productionIncentive = dto.productionIncentive !== undefined
        ? round2(toDec(dto.productionIncentive))
        : salaryStructure ? salaryStructure.productionIncentive : new Prisma.Decimal('0')

      const salesIncentive = dto.salesIncentive !== undefined
        ? round2(toDec(dto.salesIncentive))
        : salaryStructure ? salaryStructure.salesIncentive : new Prisma.Decimal('0')

      const pieceWorkLabour = dto.pieceWorkLabour !== undefined
        ? round2(toDec(dto.pieceWorkLabour))
        : salaryStructure ? salaryStructure.pieceWorkLabour : new Prisma.Decimal('0')

      const attendanceIncentive = dto.attendanceIncentive !== undefined
        ? round2(toDec(dto.attendanceIncentive))
        : salaryStructure ? salaryStructure.attendanceIncentive : new Prisma.Decimal('0')

      const bonus = dto.bonus !== undefined ? round2(toDec(dto.bonus)) : new Prisma.Decimal('0')
      const arrears = dto.arrears !== undefined ? round2(toDec(dto.arrears)) : new Prisma.Decimal('0')

      const incentives = dto.incentives !== undefined
        ? round2(toDec(dto.incentives))
        : productionIncentive.plus(salesIncentive).plus(pieceWorkLabour).plus(attendanceIncentive)

      // Loss of Pay (LOP) deduction calculation
      // Daily wage = (Basic + Fixed Allowances) / calendarDays
      let lopDeduction = new Prisma.Decimal('0')
      if (unpaidLeaveDays.greaterThan(0)) {
        const dailyWage = basicSalary.plus(allowances).dividedBy(new Prisma.Decimal(daysInMonth))
        lopDeduction = round2(dailyWage.times(unpaidLeaveDays))
      }

      // Gross Salary = Basic + Allowances + Overtime + Incentives + Bonus + Arrears
      const grossSalary = round2(
        basicSalary
          .plus(allowances)
          .plus(overtimePay)
          .plus(incentives)
          .plus(bonus)
          .plus(arrears)
      )

      // Statutory Deductions
      // 1. Provident Fund (PF) - Employee
      let pfDeduction = new Prisma.Decimal('0')
      if (dto.pfDeduction !== undefined) {
        pfDeduction = round2(toDec(dto.pfDeduction))
      } else if (salaryStructure?.pfApplicable) {
        const pfWageLimit = config.pfWageLimit
        const pfBaseWage = basicSalary.lessThan(pfWageLimit) ? basicSalary : pfWageLimit
        const pfPercent = config.pfEmployeePercent.dividedBy(new Prisma.Decimal('100'))
        pfDeduction = round2(pfBaseWage.times(pfPercent))
      }

      // 2. Employee State Insurance (ESI) - Employee
      let esiDeduction = new Prisma.Decimal('0')
      if (dto.esiDeduction !== undefined) {
        esiDeduction = round2(toDec(dto.esiDeduction))
      } else if (salaryStructure?.esiApplicable && grossSalary.lessThanOrEqualTo(config.esiWageLimit)) {
        const esiPercent = config.esiEmployeePercent.dividedBy(new Prisma.Decimal('100'))
        esiDeduction = round2(grossSalary.times(esiPercent))
      }

      // 3. Professional Tax (PT)
      let ptDeduction = new Prisma.Decimal('0')
      if (salaryStructure?.ptApplicable && config.ptSlabs) {
        const slabs = config.ptSlabs as Array<{ min: number; max: number; pt: number }>
        const grossNum = grossSalary.toNumber()
        const slab = slabs.find(s => grossNum >= s.min && grossNum <= s.max)
        if (slab) {
          ptDeduction = round2(toDec(slab.pt))
        }
      }

      // 4. TDS / Tax
      const taxDeduction = dto.taxDeduction !== undefined
        ? round2(toDec(dto.taxDeduction))
        : salaryStructure ? salaryStructure.tdsMonthly : new Prisma.Decimal('0')

      // 5. Advances & Loan Recovery
      const advances = dto.advances !== undefined ? round2(toDec(dto.advances)) : new Prisma.Decimal('0')
      const loanRecovery = dto.loanRecovery !== undefined ? round2(toDec(dto.loanRecovery)) : new Prisma.Decimal('0')
      const otherDeductions = dto.otherDeductions !== undefined ? round2(toDec(dto.otherDeductions)) : new Prisma.Decimal('0')

      // Total Deductions
      const totalEmployeeDeductions = round2(
        pfDeduction
          .plus(esiDeduction)
          .plus(ptDeduction)
          .plus(taxDeduction)
          .plus(lopDeduction)
          .plus(advances)
          .plus(loanRecovery)
          .plus(otherDeductions)
      )

      // Net Salary = max(0, Gross - Deductions)
      const calculatedNet = grossSalary.minus(totalEmployeeDeductions)
      const netSalary = round2(calculatedNet.greaterThan(0) ? calculatedNet : new Prisma.Decimal('0'))

      // Employer Contributions
      let employerPf = new Prisma.Decimal('0')
      if (salaryStructure?.pfApplicable) {
        const pfWageLimit = config.pfWageLimit
        const pfBaseWage = basicSalary.lessThan(pfWageLimit) ? basicSalary : pfWageLimit
        const pfEmpPercent = config.pfEmployerPercent.dividedBy(new Prisma.Decimal('100'))
        employerPf = round2(pfBaseWage.times(pfEmpPercent))
      }

      let employerEsi = new Prisma.Decimal('0')
      if (salaryStructure?.esiApplicable && grossSalary.lessThanOrEqualTo(config.esiWageLimit)) {
        const esiEmpPercent = config.esiEmployerPercent.dividedBy(new Prisma.Decimal('100'))
        employerEsi = round2(grossSalary.times(esiEmpPercent))
      }

      const totalEmployerCost = round2(grossSalary.plus(employerPf).plus(employerEsi))

      // Audit Exceptions check
      const exceptions: PayrollException[] = []
      if (!salaryStructure) {
        exceptions.push({
          code: 'MISSING_SALARY_STRUCTURE',
          employeeId: emp.id,
          employeeName: emp.name,
          severity: 'WARNING',
          message: 'No active Salary Structure configured. Processed with zero base wages.',
        })
      }
      if (unpaidLeaveDays.greaterThan(10)) {
        exceptions.push({
          code: 'HIGH_LOP',
          employeeId: emp.id,
          employeeName: emp.name,
          severity: 'WARNING',
          message: `High Loss of Pay (${unpaidLeaveDays.toString()} days). Deducted ${lopDeduction.toString()}.`,
        })
      }
      if (calculatedNet.lessThanOrEqualTo(0) && grossSalary.greaterThan(0)) {
        exceptions.push({
          code: 'ZERO_OR_NEGATIVE_NET_PAY',
          employeeId: emp.id,
          employeeName: emp.name,
          severity: 'ERROR',
          message: 'Total deductions equal or exceed gross salary, resulting in zero net pay.',
        })
      }
      if (overtimeHours.greaterThan(50)) {
        exceptions.push({
          code: 'EXCESS_OVERTIME',
          employeeId: emp.id,
          employeeName: emp.name,
          severity: 'WARNING',
          message: `Overtime exceeds 50 hours threshold (${overtimeHours.toString()} hrs).`,
        })
      }
      if (attendance.length === 0) {
        exceptions.push({
          code: 'NO_ATTENDANCE_LOGGED',
          employeeId: emp.id,
          employeeName: emp.name,
          severity: 'WARNING',
          message: 'No attendance records logged for this employee in this month.',
        })
      }

      const breakdown = {
        daysInMonth,
        presentDays: presentDays.toString(),
        unpaidLeaveDays: unpaidLeaveDays.toString(),
        paidLeaveDays: paidLeaveDays.toString(),
        overtimeHours: overtimeHours.toString(),
        overtimeRate: overtimeRate.toString(),
        lopDeduction: lopDeduction.toString(),
        ptDeduction: ptDeduction.toString(),
        pfWageBase: basicSalary.toString(),
        employerPf: employerPf.toString(),
        employerEsi: employerEsi.toString(),
        calculatedAt: new Date().toISOString(),
      }

      // Upsert PayrollRecord
      const payrollRecord = await prisma.payrollRecord.upsert({
        where: {
          employeeId_year_month: {
            employeeId: emp.id,
            year,
            month,
          },
        },
        create: {
          companyId,
          branchId: branchId ?? emp.branchId ?? null,
          employeeId: emp.id,
          payrollPeriodId: period.id,
          month,
          year,
          // Attendance
          workingDays,
          presentDays,
          paidLeaveDays,
          unpaidLeaveDays,
          absentDays,
          halfDays,
          weeklyOffDays,
          holidayDays,
          lateCount,
          earlyCheckoutCount,
          overtimeHours,
          // Earnings
          basicSalary,
          hra,
          conveyance,
          specialAllowance,
          otherAllowances,
          allowances,
          overtimePay,
          overtimeRate,
          incentives,
          bonus,
          arrears,
          productionIncentive,
          salesIncentive,
          pieceWorkLabour,
          attendanceIncentive,
          grossSalary,
          // Deductions
          pfDeduction,
          esiDeduction,
          ptDeduction,
          taxDeduction,
          lopDeduction,
          advances,
          loanRecovery,
          otherDeductions,
          totalDeductions: totalEmployeeDeductions,
          netSalary,
          // Employer
          employerPf,
          employerEsi,
          totalEmployerCost,
          // Metadata
          calculationBreakdown: breakdown as unknown as Prisma.InputJsonValue,
          exceptions: exceptions as unknown as Prisma.InputJsonValue,
          status: 'PROCESSED',
          isLocked: false,
          remarks: dto.remarks ?? null,
        },
        update: {
          payrollPeriodId: period.id,
          workingDays,
          presentDays,
          paidLeaveDays,
          unpaidLeaveDays,
          absentDays,
          halfDays,
          weeklyOffDays,
          holidayDays,
          lateCount,
          earlyCheckoutCount,
          overtimeHours,
          basicSalary,
          hra,
          conveyance,
          specialAllowance,
          otherAllowances,
          allowances,
          overtimePay,
          overtimeRate,
          incentives,
          bonus,
          arrears,
          productionIncentive,
          salesIncentive,
          pieceWorkLabour,
          attendanceIncentive,
          grossSalary,
          pfDeduction,
          esiDeduction,
          ptDeduction,
          taxDeduction,
          lopDeduction,
          advances,
          loanRecovery,
          otherDeductions,
          totalDeductions: totalEmployeeDeductions,
          netSalary,
          employerPf,
          employerEsi,
          totalEmployerCost,
          calculationBreakdown: breakdown as unknown as Prisma.InputJsonValue,
          exceptions: exceptions as unknown as Prisma.InputJsonValue,
          status: 'PROCESSED',
          ...(dto.remarks !== undefined ? { remarks: dto.remarks } : {}),
        },
        include: {
          employee: {
            select: { id: true, name: true, phone: true },
          },
        },
      })

      processedRecords.push(payrollRecord)
      periodGrossPay = periodGrossPay.plus(grossSalary)
      periodDeductions = periodDeductions.plus(totalEmployeeDeductions)
      periodNetSalary = periodNetSalary.plus(netSalary)
      periodEmployerCost = periodEmployerCost.plus(totalEmployerCost)
    }

    // Aggregate across all records in period to guarantee accurate totals (even on single-employee recalculation)
    const allPeriodRecords = await prisma.payrollRecord.findMany({
      where: { payrollPeriodId: period.id },
      select: {
        grossSalary: true,
        totalDeductions: true,
        netSalary: true,
        totalEmployerCost: true,
      },
    })

    let aggGross = new Prisma.Decimal('0')
    let aggDeductions = new Prisma.Decimal('0')
    let aggNet = new Prisma.Decimal('0')
    let aggEmployerCost = new Prisma.Decimal('0')

    for (const r of allPeriodRecords) {
      aggGross = aggGross.plus(r.grossSalary)
      aggDeductions = aggDeductions.plus(r.totalDeductions)
      aggNet = aggNet.plus(r.netSalary)
      aggEmployerCost = aggEmployerCost.plus(r.totalEmployerCost)
    }

    // Update Period Totals
    const updatedPeriod = await prisma.payrollPeriod.update({
      where: { id: period.id },
      data: {
        status: 'PROCESSED',
        totalEmployees: allPeriodRecords.length,
        totalGrossPay: round2(aggGross),
        totalDeductions: round2(aggDeductions),
        totalNetSalary: round2(aggNet),
        totalEmployerCost: round2(aggEmployerCost),
        processedAt: new Date(),
        processedById: userId ?? null,
      },
    })

    // Log Audit
    await prisma.payrollAuditLog.create({
      data: {
        companyId,
        branchId: branchId ?? null,
        payrollPeriodId: period.id,
        action: 'PROCESS',
        performedById: userId ?? null,
        details: {
          employeeCount: processedRecords.length,
          totalGross: periodGrossPay.toString(),
          totalNet: periodNetSalary.toString(),
        },
      },
    })

    return {
      period: updatedPeriod,
      recordsCount: processedRecords.length,
      records: processedRecords,
    }
  }

  // ─── Period Review & Exceptions ─────────────────────────────────────────────
  async reviewPeriod(companyId: string, periodId: string, userId?: string) {
    const period = await prisma.payrollPeriod.findFirst({
      where: { id: periodId, companyId },
    })
    if (!period) throw new NotFoundError('Payroll period not found.')
    if (period.status === 'LOCKED') throw new ConflictError('Payroll period is locked.')

    const updated = await prisma.payrollPeriod.update({
      where: { id: periodId },
      data: { status: 'UNDER_REVIEW' },
    })

    await prisma.payrollRecord.updateMany({
      where: { payrollPeriodId: periodId, companyId },
      data: { status: 'UNDER_REVIEW' },
    })

    await prisma.payrollAuditLog.create({
      data: {
        companyId,
        payrollPeriodId: periodId,
        action: 'RECALCULATE',
        performedById: userId ?? null,
        details: { note: 'Period moved to review' },
      },
    })

    return updated
  }

  async getPeriodExceptions(companyId: string, periodId: string) {
    const records = await prisma.payrollRecord.findMany({
      where: { payrollPeriodId: periodId, companyId },
      include: {
        employee: { select: { id: true, name: true, department: true } },
      },
    })

    const allExceptions: Array<{ recordId: string; employeeName: string; exception: PayrollException }> = []

    for (const rec of records) {
      if (rec.exceptions && Array.isArray(rec.exceptions)) {
        for (const ex of rec.exceptions as unknown as PayrollException[]) {
          allExceptions.push({
            recordId: rec.id,
            employeeName: rec.employee.name,
            exception: ex,
          })
        }
      }
    }

    return allExceptions
  }

  // ─── Approval & Accrual Accounting Posting ──────────────────────────────────
  async approvePeriod(companyId: string, periodId: string, userId?: string) {
    const period = await prisma.payrollPeriod.findFirst({
      where: { id: periodId, companyId },
      include: { payrollRecords: true },
    })

    if (!period) throw new NotFoundError('Payroll period not found.')
    if (period.status === 'LOCKED') throw new ConflictError('Payroll period is already locked.')

    // Update statuses to APPROVED
    const approvedAt = new Date()
    const updatedPeriod = await prisma.payrollPeriod.update({
      where: { id: periodId },
      data: {
        status: 'APPROVED',
        approvedAt,
        approvedById: userId ?? null,
      },
    })

    await prisma.payrollRecord.updateMany({
      where: { payrollPeriodId: periodId, companyId },
      data: {
        status: 'APPROVED',
        approvedAt,
        approvedById: userId ?? null,
      },
    })

    // Create / Post Double-Entry Accrual Accounting Entry
    // Aggregate all financial components from records
    let sumGross = new Prisma.Decimal('0')
    let sumNet = new Prisma.Decimal('0')
    let sumPfEmp = new Prisma.Decimal('0')
    let sumPfEmployer = new Prisma.Decimal('0')
    let sumEsiEmp = new Prisma.Decimal('0')
    let sumEsiEmployer = new Prisma.Decimal('0')
    let sumPt = new Prisma.Decimal('0')
    let sumTax = new Prisma.Decimal('0')
    let sumLop = new Prisma.Decimal('0')
    let sumOtherDeductions = new Prisma.Decimal('0')

    for (const r of period.payrollRecords) {
      sumGross = sumGross.plus(r.grossSalary)
      sumNet = sumNet.plus(r.netSalary)
      sumPfEmp = sumPfEmp.plus(r.pfDeduction)
      sumPfEmployer = sumPfEmployer.plus(r.employerPf)
      sumEsiEmp = sumEsiEmp.plus(r.esiDeduction)
      sumEsiEmployer = sumEsiEmployer.plus(r.employerEsi)
      sumPt = sumPt.plus(r.ptDeduction)
      sumTax = sumTax.plus(r.taxDeduction)
      sumLop = sumLop.plus(r.lopDeduction)
      sumOtherDeductions = sumOtherDeductions.plus(r.advances).plus(r.loanRecovery).plus(r.otherDeductions)
    }

    const debits = [
      { accountName: 'Salary & Wages Expense', accountType: 'EXPENSE', amount: round2(sumGross).toString() },
      { accountName: 'Employer PF Contribution Expense', accountType: 'EXPENSE', amount: round2(sumPfEmployer).toString() },
      { accountName: 'Employer ESI Contribution Expense', accountType: 'EXPENSE', amount: round2(sumEsiEmployer).toString() },
    ]

    const credits = [
      { accountName: 'Salaries Payable', accountType: 'LIABILITY', amount: round2(sumNet).toString() },
      { accountName: 'PF Payable (Employee & Employer)', accountType: 'LIABILITY', amount: round2(sumPfEmp.plus(sumPfEmployer)).toString() },
      { accountName: 'ESI Payable (Employee & Employer)', accountType: 'LIABILITY', amount: round2(sumEsiEmp.plus(sumEsiEmployer)).toString() },
      { accountName: 'Professional Tax Payable', accountType: 'LIABILITY', amount: round2(sumPt).toString() },
      { accountName: 'TDS / Income Tax Payable', accountType: 'LIABILITY', amount: round2(sumTax).toString() },
      { accountName: 'Staff Advance & Recovery Clearing', accountType: 'ASSET_CLEARING', amount: round2(sumOtherDeductions).toString() },
      ...(sumLop.greaterThan(0) ? [{ accountName: 'Loss of Pay (Unpaid Absence Adjustment)', accountType: 'EXPENSE_REDUCTION', amount: round2(sumLop).toString() }] : []),
    ]

    const totalAccrualAmount = round2(sumGross.plus(sumPfEmployer).plus(sumEsiEmployer))

    // Idempotent upsert of accrual journal entry
    const refNo = `JV-PAY-ACCRUAL-${period.year}${String(period.month).padStart(2, '0')}`
    await prisma.payrollAccountingEntry.upsert({
      where: {
        companyId_payrollPeriodId_entryType: {
          companyId,
          payrollPeriodId: periodId,
          entryType: 'ACCRUAL',
        },
      },
      create: {
        companyId,
        branchId: period.branchId,
        payrollPeriodId: periodId,
        entryType: 'ACCRUAL',
        entryDate: approvedAt,
        referenceNo: refNo,
        narration: `Accrual of Salaries and Statutory Liabilities for ${period.periodName}`,
        debits: debits as unknown as Prisma.InputJsonValue,
        credits: credits as unknown as Prisma.InputJsonValue,
        totalAmount: totalAccrualAmount,
        isPosted: true,
        postedById: userId ?? null,
      },
      update: {
        referenceNo: refNo,
        narration: `Accrual of Salaries and Statutory Liabilities for ${period.periodName}`,
        debits: debits as unknown as Prisma.InputJsonValue,
        credits: credits as unknown as Prisma.InputJsonValue,
        totalAmount: totalAccrualAmount,
        isPosted: true,
        postedById: userId ?? null,
      },
    })

    const finalPeriod = await prisma.payrollPeriod.update({
      where: { id: periodId },
      data: { accountingPosted: true },
    })

    // Post to Central Enterprise Double-Entry Accounting Engine
    const totalGrossNum = round2(sumGross.plus(sumPfEmployer).plus(sumEsiEmployer)).toNumber()
    const totalNetNum = round2(sumNet).toNumber()
    const totalDeductionsNum = round2(sumGross.plus(sumPfEmployer).plus(sumEsiEmployer).minus(sumNet)).toNumber()

    if (totalGrossNum > 0) {
      await accountingEngine.postPayrollAccrual({
        id: period.id,
        companyId,
        branchId: period.branchId,
        periodName: period.periodName,
        totalGross: totalGrossNum,
        totalNet: totalNetNum,
        totalDeductions: totalDeductionsNum,
      })
    }

    await prisma.payrollAuditLog.create({
      data: {
        companyId,
        payrollPeriodId: periodId,
        action: 'APPROVE',
        performedById: userId ?? null,
        details: { totalNet: sumNet.toString(), journalRef: refNo },
      },
    })

    return finalPeriod
  }

  // ─── Payroll Lock & Reopen ──────────────────────────────────────────────────
  async lockPeriod(companyId: string, periodId: string, userId?: string) {
    const period = await prisma.payrollPeriod.findFirst({
      where: { id: periodId, companyId },
    })
    if (!period) throw new NotFoundError('Payroll period not found.')
    if (period.status !== 'APPROVED' && period.status !== 'PAID') {
      throw new BadRequestError('Only APPROVED or PAID payroll periods can be locked.')
    }

    const lockedAt = new Date()
    const updated = await prisma.payrollPeriod.update({
      where: { id: periodId },
      data: {
        status: 'LOCKED',
        lockedAt,
        lockedById: userId ?? null,
      },
    })

    await prisma.payrollRecord.updateMany({
      where: { payrollPeriodId: periodId, companyId },
      data: {
        isLocked: true,
        lockedAt,
        lockedById: userId ?? null,
      },
    })

    await prisma.payrollAuditLog.create({
      data: {
        companyId,
        payrollPeriodId: periodId,
        action: 'LOCK',
        performedById: userId ?? null,
        details: { lockedAt: lockedAt.toISOString() },
      },
    })

    return updated
  }

  async reopenPeriod(companyId: string, periodId: string, dto: ReopenPayrollDto, userId?: string) {
    const period = await prisma.payrollPeriod.findFirst({
      where: { id: periodId, companyId },
    })
    if (!period) throw new NotFoundError('Payroll period not found.')
    if (period.status !== 'LOCKED') {
      throw new BadRequestError('Only LOCKED payroll periods can be reopened.')
    }

    const updated = await prisma.payrollPeriod.update({
      where: { id: periodId },
      data: {
        status: 'UNDER_REVIEW',
        lockedAt: null,
        lockedById: null,
      },
    })

    await prisma.payrollRecord.updateMany({
      where: { payrollPeriodId: periodId, companyId },
      data: {
        isLocked: false,
        status: 'UNDER_REVIEW',
        lockedAt: null,
        lockedById: null,
      },
    })

    await prisma.payrollAuditLog.create({
      data: {
        companyId,
        payrollPeriodId: periodId,
        action: 'REOPEN',
        performedById: userId ?? null,
        details: { reason: dto.reason },
      },
    })

    return updated
  }

  // ─── Salary Payments & Disbursement Accounting ──────────────────────────────
  async recordSalaryPayment(
    companyId: string,
    branchId: string | undefined,
    dto: SalaryPaymentDto,
    userId?: string
  ) {
    const record = await prisma.payrollRecord.findFirst({
      where: { id: dto.payrollRecordId, companyId },
      include: { employee: true, payrollPeriod: true },
    })
    if (!record) throw new NotFoundError('Payroll record not found.')

    const paymentAmount = round2(toDec(dto.amount))
    const paymentDate = new Date(`${dto.paymentDate}T00:00:00.000Z`)

    const payment = await prisma.salaryPaymentRecord.create({
      data: {
        companyId,
        branchId: branchId ?? record.branchId ?? null,
        payrollRecordId: record.id,
        payrollPeriodId: record.payrollPeriodId ?? null,
        employeeId: record.employeeId,
        amount: paymentAmount,
        paymentDate,
        paymentMode: dto.paymentMode,
        bankAccountId: dto.bankAccountId ?? null,
        transactionRef: dto.transactionRef ?? null,
        paymentStatus: 'PAID',
        remarks: dto.remarks ?? null,
        createdById: userId ?? null,
      },
    })

    // Update record payment status
    await prisma.payrollRecord.update({
      where: { id: record.id },
      data: {
        paymentStatus: 'PAID',
        paymentDate,
        paymentMethod: dto.paymentMode,
        paymentRef: dto.transactionRef ?? null,
        status: 'PAID',
      },
    })

    // Check if all records in period are now paid
    if (record.payrollPeriodId) {
      const unpaidCount = await prisma.payrollRecord.count({
        where: {
          payrollPeriodId: record.payrollPeriodId,
          companyId,
          paymentStatus: { not: 'PAID' },
        },
      })

      if (unpaidCount === 0) {
        await prisma.payrollPeriod.update({
          where: { id: record.payrollPeriodId },
          data: {
            status: 'PAID',
            paidAt: paymentDate,
            paidById: userId ?? null,
          },
        })
      }

      // Upsert / Update Disbursement Double-Entry Journal Entry for this period
      const allPaidRecords = await prisma.payrollRecord.findMany({
        where: {
          payrollPeriodId: record.payrollPeriodId,
          companyId,
          paymentStatus: 'PAID',
        },
        select: { netSalary: true },
      })
      const totalDisbursed = allPaidRecords.reduce((acc, r) => acc.plus(r.netSalary), new Prisma.Decimal('0'))
      if (totalDisbursed.greaterThan(0)) {
        const period = record.payrollPeriod || await prisma.payrollPeriod.findUnique({ where: { id: record.payrollPeriodId } })
        const disbRef = `JV-PAY-DISB-${period?.year ?? ''}${String(period?.month ?? '').padStart(2, '0')}`
        await prisma.payrollAccountingEntry.upsert({
          where: {
            companyId_payrollPeriodId_entryType: {
              companyId,
              payrollPeriodId: record.payrollPeriodId,
              entryType: 'DISBURSEMENT',
            },
          },
          create: {
            companyId,
            branchId: record.branchId,
            payrollPeriodId: record.payrollPeriodId,
            entryType: 'DISBURSEMENT',
            entryDate: paymentDate,
            referenceNo: disbRef,
            narration: `Disbursement of Salaries via ${dto.paymentMode} for ${period?.periodName || ''}`,
            debits: [
              { accountName: 'Salaries Payable', accountType: 'LIABILITY', amount: round2(totalDisbursed).toString() },
            ] as unknown as Prisma.InputJsonValue,
            credits: [
              { accountName: dto.paymentMode === 'CASH' ? 'Cash in Hand' : 'Bank Account', accountType: 'ASSET', amount: round2(totalDisbursed).toString() },
            ] as unknown as Prisma.InputJsonValue,
            totalAmount: round2(totalDisbursed),
            isPosted: true,
            postedById: userId ?? null,
          },
          update: {
            entryDate: paymentDate,
            totalAmount: round2(totalDisbursed),
            debits: [
              { accountName: 'Salaries Payable', accountType: 'LIABILITY', amount: round2(totalDisbursed).toString() },
            ] as unknown as Prisma.InputJsonValue,
            credits: [
              { accountName: dto.paymentMode === 'CASH' ? 'Cash in Hand' : 'Bank Account', accountType: 'ASSET', amount: round2(totalDisbursed).toString() },
            ] as unknown as Prisma.InputJsonValue,
            isPosted: true,
            postedById: userId ?? null,
          },
        })
      }
    }

    // Log Audit
    await prisma.payrollAuditLog.create({
      data: {
        companyId,
        payrollRecordId: record.id,
        payrollPeriodId: record.payrollPeriodId ?? null,
        action: 'PAY',
        performedById: userId ?? null,
        details: {
          amount: paymentAmount.toString(),
          mode: dto.paymentMode,
          ref: dto.transactionRef,
        },
      },
    })

    // Post disbursement to Central Enterprise Double-Entry Accounting Engine
    await accountingEngine.postPayrollDisbursement({
      id: payment.id,
      companyId,
      branchId: branchId ?? record.branchId ?? null,
      paymentNumber: payment.id,
      amount: paymentAmount.toNumber(),
      paymentMode: dto.paymentMode,
      employeeName: record.employee?.name,
      employeeId: record.employeeId,
    })

    return payment
  }

  async recordBulkSalaryPayment(
    companyId: string,
    branchId: string | undefined,
    dto: BulkSalaryPaymentDto,
    userId?: string
  ) {
    const period = await prisma.payrollPeriod.findFirst({
      where: { id: dto.payrollPeriodId, companyId },
      include: {
        payrollRecords: {
          where: { paymentStatus: { not: 'PAID' } },
        },
      },
    })

    if (!period) throw new NotFoundError('Payroll period not found.')
    if (period.payrollRecords.length === 0) {
      throw new BadRequestError('All employee records in this period are already paid.')
    }

    const paymentDate = new Date(`${dto.paymentDate}T00:00:00.000Z`)
    const payments = []
    let totalPaid = new Prisma.Decimal('0')

    for (const rec of period.payrollRecords) {
      const txRef = `${dto.transactionRefPrefix || 'PAY'}-${rec.id.slice(-6)}`

      const pmt = await prisma.salaryPaymentRecord.create({
        data: {
          companyId,
          branchId: branchId ?? rec.branchId ?? null,
          payrollRecordId: rec.id,
          payrollPeriodId: period.id,
          employeeId: rec.employeeId,
          amount: rec.netSalary,
          paymentDate,
          paymentMode: dto.paymentMode,
          bankAccountId: dto.bankAccountId ?? null,
          transactionRef: txRef,
          paymentStatus: 'PAID',
          remarks: dto.remarks ?? null,
          createdById: userId ?? null,
        },
      })

      await prisma.payrollRecord.update({
        where: { id: rec.id },
        data: {
          paymentStatus: 'PAID',
          paymentDate,
          paymentMethod: dto.paymentMode,
          paymentRef: txRef,
          status: 'PAID',
        },
      })

      payments.push(pmt)
      totalPaid = totalPaid.plus(rec.netSalary)
    }

    // Mark period PAID
    await prisma.payrollPeriod.update({
      where: { id: period.id },
      data: {
        status: 'PAID',
        paidAt: paymentDate,
        paidById: userId ?? null,
      },
    })

    // Create / Post Disbursement Double-Entry Journal Entry
    const disbRef = `JV-PAY-DISB-${period.year}${String(period.month).padStart(2, '0')}`
    await prisma.payrollAccountingEntry.upsert({
      where: {
        companyId_payrollPeriodId_entryType: {
          companyId,
          payrollPeriodId: period.id,
          entryType: 'DISBURSEMENT',
        },
      },
      create: {
        companyId,
        branchId: period.branchId,
        payrollPeriodId: period.id,
        entryType: 'DISBURSEMENT',
        entryDate: paymentDate,
        referenceNo: disbRef,
        narration: `Disbursement of Salaries via ${dto.paymentMode} for ${period.periodName}`,
        debits: [
          { accountName: 'Salaries Payable', accountType: 'LIABILITY', amount: round2(totalPaid).toString() },
        ] as unknown as Prisma.InputJsonValue,
        credits: [
          { accountName: dto.paymentMode === 'CASH' ? 'Cash in Hand' : 'Bank Account', accountType: 'ASSET', amount: round2(totalPaid).toString() },
        ] as unknown as Prisma.InputJsonValue,
        totalAmount: round2(totalPaid),
        isPosted: true,
        postedById: userId ?? null,
      },
      update: {
        referenceNo: disbRef,
        narration: `Disbursement of Salaries via ${dto.paymentMode} for ${period.periodName}`,
        debits: [
          { accountName: 'Salaries Payable', accountType: 'LIABILITY', amount: round2(totalPaid).toString() },
        ] as unknown as Prisma.InputJsonValue,
        credits: [
          { accountName: dto.paymentMode === 'CASH' ? 'Cash in Hand' : 'Bank Account', accountType: 'ASSET', amount: round2(totalPaid).toString() },
        ] as unknown as Prisma.InputJsonValue,
        totalAmount: round2(totalPaid),
        isPosted: true,
        postedById: userId ?? null,
      },
    })

    await prisma.payrollAuditLog.create({
      data: {
        companyId,
        payrollPeriodId: period.id,
        action: 'PAY',
        performedById: userId ?? null,
        details: { count: payments.length, totalPaid: totalPaid.toString(), mode: dto.paymentMode },
      },
    })

    return {
      periodId: period.id,
      paidCount: payments.length,
      totalPaid: totalPaid.toString(),
      payments,
    }
  }

  // ─── Itemized Payslip Generation ────────────────────────────────────────────
  async getPayslip(companyId: string, payrollRecordId: string, userId?: string) {
    const record = await prisma.payrollRecord.findFirst({
      where: { id: payrollRecordId, companyId },
      include: {
        company: {
          select: { id: true, name: true },
        },
        branch: { select: { id: true, name: true } },
        employee: {
          select: {
            id: true,
            name: true,
            phone: true,
            email: true,
            dateOfJoining: true,
            department: { select: { id: true, name: true } },
            designation: { select: { id: true, name: true } },
          },
        },
        payrollPeriod: true,
        salaryPayments: true,
      },
    })

    if (!record) throw new NotFoundError('Payroll record not found.')

    // Audit log payslip view
    await prisma.payrollAuditLog.create({
      data: {
        companyId,
        payrollRecordId: record.id,
        payrollPeriodId: record.payrollPeriodId,
        action: 'PAYSLIP_VIEW',
        performedById: userId ?? null,
        details: { employeeId: record.employeeId },
      },
    })

    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ]

    return {
      payslipHeader: {
        companyName: record.company.name,
        companyAddress: 'Head Office',
        companyPhone: '',
        branchName: record.branch?.name || 'Headquarters',
        periodName: `${monthNames[record.month - 1]} ${record.year}`,
        month: record.month,
        year: record.year,
      },
      employeeDetails: {
        id: record.employee.id,
        name: record.employee.name,
        phone: record.employee.phone,
        email: record.employee.email,
        department: record.employee.department?.name || 'General',
        designation: record.employee.designation?.name || 'Staff',
        dateOfJoining: record.employee.dateOfJoining ? record.employee.dateOfJoining.toISOString().split('T')[0] : null,
      },
      attendanceSummary: {
        workingDays: Number(record.workingDays),
        presentDays: Number(record.presentDays),
        paidLeaveDays: Number(record.paidLeaveDays),
        unpaidLeaveDays: Number(record.unpaidLeaveDays),
        absentDays: Number(record.absentDays),
        halfDays: Number(record.halfDays),
        overtimeHours: Number(record.overtimeHours),
        lateCount: record.lateCount,
        earlyCheckoutCount: record.earlyCheckoutCount,
      },
      earnings: [
        { name: 'Basic Salary', amount: Number(record.basicSalary) },
        { name: 'House Rent Allowance (HRA)', amount: Number(record.hra) },
        { name: 'Conveyance Allowance', amount: Number(record.conveyance) },
        { name: 'Special Allowance', amount: Number(record.specialAllowance) },
        { name: 'Other Allowances', amount: Number(record.otherAllowances) },
        { name: 'Overtime Pay', amount: Number(record.overtimePay) },
        { name: 'Production Incentive', amount: Number(record.productionIncentive) },
        { name: 'Sales Incentive', amount: Number(record.salesIncentive) },
        { name: 'Piece-work Labour', amount: Number(record.pieceWorkLabour) },
        { name: 'Attendance Incentive', amount: Number(record.attendanceIncentive) },
        { name: 'Bonus', amount: Number(record.bonus) },
        { name: 'Arrears', amount: Number(record.arrears) },
      ].filter(e => e.amount > 0),
      deductions: [
        { name: 'Provident Fund (PF)', amount: Number(record.pfDeduction) },
        { name: 'Employee State Insurance (ESI)', amount: Number(record.esiDeduction) },
        { name: 'Professional Tax (PT)', amount: Number(record.ptDeduction) },
        { name: 'Tax Deducted at Source (TDS)', amount: Number(record.taxDeduction) },
        { name: 'Loss of Pay (LOP)', amount: Number(record.lopDeduction) },
        { name: 'Salary Advances', amount: Number(record.advances) },
        { name: 'Loan Recovery', amount: Number(record.loanRecovery) },
        { name: 'Other Deductions', amount: Number(record.otherDeductions) },
      ].filter(d => d.amount > 0),
      employerContributions: [
        { name: 'Employer PF (12%)', amount: Number(record.employerPf) },
        { name: 'Employer ESI (3.25%)', amount: Number(record.employerEsi) },
      ].filter(c => c.amount > 0),
      totals: {
        grossSalary: Number(record.grossSalary),
        totalDeductions: Number(record.totalDeductions),
        netSalary: Number(record.netSalary),
        totalEmployerCost: Number(record.totalEmployerCost),
      },
      paymentStatus: {
        status: record.paymentStatus,
        paymentDate: record.paymentDate ? record.paymentDate.toISOString().split('T')[0] : null,
        paymentMethod: record.paymentMethod,
        paymentRef: record.paymentRef,
      },
    }
  }

  // ─── 13 Analytical Reports ──────────────────────────────────────────────────
  async getPayrollReports(companyId: string, periodId: string, reportType: string) {
    const period = await prisma.payrollPeriod.findFirst({
      where: { id: periodId, companyId },
      include: {
        payrollRecords: {
          include: {
            employee: {
              include: {
                department: true,
                designation: true,
              },
            },
            salaryPayments: true,
          },
          orderBy: { employee: { name: 'asc' } },
        },
        accountingEntries: true,
      },
    })

    if (!period) throw new NotFoundError('Payroll period not found.')
    const records = period.payrollRecords

    switch (reportType.toUpperCase()) {
      case 'SUMMARY':
        return {
          periodName: period.periodName,
          status: period.status,
          totalEmployees: period.totalEmployees,
          totalGrossPay: Number(period.totalGrossPay),
          totalDeductions: Number(period.totalDeductions),
          totalNetSalary: Number(period.totalNetSalary),
          totalEmployerCost: Number(period.totalEmployerCost),
          accountingPosted: period.accountingPosted,
        }

      case 'SALARY_REGISTER':
        return records.map(r => ({
          employeeId: r.employeeId,
          employeeName: r.employee.name,
          department: r.employee.department?.name || 'General',
          designation: r.employee.designation?.name || 'Staff',
          workingDays: Number(r.workingDays),
          presentDays: Number(r.presentDays),
          lopDays: Number(r.unpaidLeaveDays),
          basicSalary: Number(r.basicSalary),
          allowances: Number(r.allowances),
          overtimePay: Number(r.overtimePay),
          incentives: Number(r.incentives),
          bonus: Number(r.bonus),
          arrears: Number(r.arrears),
          grossSalary: Number(r.grossSalary),
          pfDeduction: Number(r.pfDeduction),
          esiDeduction: Number(r.esiDeduction),
          ptDeduction: Number(r.ptDeduction),
          taxDeduction: Number(r.taxDeduction),
          lopDeduction: Number(r.lopDeduction),
          advances: Number(r.advances),
          totalDeductions: Number(r.totalDeductions),
          netSalary: Number(r.netSalary),
          paymentStatus: r.paymentStatus,
        }))

      case 'EARNINGS_BREAKDOWN':
        return {
          basicSalary: records.reduce((s, r) => s + Number(r.basicSalary), 0),
          hra: records.reduce((s, r) => s + Number(r.hra), 0),
          conveyance: records.reduce((s, r) => s + Number(r.conveyance), 0),
          specialAllowance: records.reduce((s, r) => s + Number(r.specialAllowance), 0),
          otherAllowances: records.reduce((s, r) => s + Number(r.otherAllowances), 0),
          overtimePay: records.reduce((s, r) => s + Number(r.overtimePay), 0),
          productionIncentive: records.reduce((s, r) => s + Number(r.productionIncentive), 0),
          salesIncentive: records.reduce((s, r) => s + Number(r.salesIncentive), 0),
          pieceWorkLabour: records.reduce((s, r) => s + Number(r.pieceWorkLabour), 0),
          attendanceIncentive: records.reduce((s, r) => s + Number(r.attendanceIncentive), 0),
          bonus: records.reduce((s, r) => s + Number(r.bonus), 0),
          arrears: records.reduce((s, r) => s + Number(r.arrears), 0),
          totalGross: Number(period.totalGrossPay),
        }

      case 'DEDUCTIONS_BREAKDOWN':
        return {
          pfDeduction: records.reduce((s, r) => s + Number(r.pfDeduction), 0),
          esiDeduction: records.reduce((s, r) => s + Number(r.esiDeduction), 0),
          ptDeduction: records.reduce((s, r) => s + Number(r.ptDeduction), 0),
          taxDeduction: records.reduce((s, r) => s + Number(r.taxDeduction), 0),
          lopDeduction: records.reduce((s, r) => s + Number(r.lopDeduction), 0),
          advances: records.reduce((s, r) => s + Number(r.advances), 0),
          loanRecovery: records.reduce((s, r) => s + Number(r.loanRecovery), 0),
          otherDeductions: records.reduce((s, r) => s + Number(r.otherDeductions), 0),
          totalDeductions: Number(period.totalDeductions),
        }

      case 'OVERTIME':
        return records
          .filter(r => Number(r.overtimeHours) > 0 || Number(r.overtimePay) > 0)
          .map(r => ({
            employeeId: r.employeeId,
            employeeName: r.employee.name,
            overtimeHours: Number(r.overtimeHours),
            overtimeRate: Number(r.overtimeRate),
            overtimePay: Number(r.overtimePay),
          }))

      case 'INCENTIVES':
        return records
          .filter(r => Number(r.incentives) > 0)
          .map(r => ({
            employeeId: r.employeeId,
            employeeName: r.employee.name,
            productionIncentive: Number(r.productionIncentive),
            salesIncentive: Number(r.salesIncentive),
            pieceWorkLabour: Number(r.pieceWorkLabour),
            attendanceIncentive: Number(r.attendanceIncentive),
            totalIncentives: Number(r.incentives),
          }))

      case 'LOP':
        return records
          .filter(r => Number(r.unpaidLeaveDays) > 0)
          .map(r => ({
            employeeId: r.employeeId,
            employeeName: r.employee.name,
            unpaidLeaveDays: Number(r.unpaidLeaveDays),
            lopDeduction: Number(r.lopDeduction),
          }))

      case 'VARIANCE': {
        // Compare with previous month
        const prevMonth = period.month === 1 ? 12 : period.month - 1
        const prevYear = period.month === 1 ? period.year - 1 : period.year
        const prevPeriod = await prisma.payrollPeriod.findUnique({
          where: { companyId_year_month: { companyId, year: prevYear, month: prevMonth } },
        })
        return {
          currentPeriod: {
            name: period.periodName,
            gross: Number(period.totalGrossPay),
            net: Number(period.totalNetSalary),
            employees: period.totalEmployees,
          },
          previousPeriod: prevPeriod ? {
            name: prevPeriod.periodName,
            gross: Number(prevPeriod.totalGrossPay),
            net: Number(prevPeriod.totalNetSalary),
            employees: prevPeriod.totalEmployees,
          } : null,
          varianceGross: prevPeriod ? Number(period.totalGrossPay) - Number(prevPeriod.totalGrossPay) : 0,
          varianceNet: prevPeriod ? Number(period.totalNetSalary) - Number(prevPeriod.totalNetSalary) : 0,
        }
      }

      case 'DEPARTMENT_COST': {
        const deptMap = new Map<string, { departmentName: string; employees: number; gross: number; net: number; employerCost: number }>()
        for (const r of records) {
          const deptName = r.employee.department?.name || 'Unassigned'
          const curr = deptMap.get(deptName) || { departmentName: deptName, employees: 0, gross: 0, net: 0, employerCost: 0 }
          curr.employees += 1
          curr.gross += Number(r.grossSalary)
          curr.net += Number(r.netSalary)
          curr.employerCost += Number(r.totalEmployerCost)
          deptMap.set(deptName, curr)
        }
        return Array.from(deptMap.values())
      }

      case 'BRANCH_COST': {
        const branchMap = new Map<string, { branchId: string; employees: number; gross: number; net: number; employerCost: number }>()
        for (const r of records) {
          const branchKey = r.branchId || 'Headquarters'
          const curr = branchMap.get(branchKey) || { branchId: branchKey, employees: 0, gross: 0, net: 0, employerCost: 0 }
          curr.employees += 1
          curr.gross += Number(r.grossSalary)
          curr.net += Number(r.netSalary)
          curr.employerCost += Number(r.totalEmployerCost)
          branchMap.set(branchKey, curr)
        }
        return Array.from(branchMap.values())
      }

      case 'STATUTORY_COMPLIANCE':
        return {
          pf: {
            employeeDeduction: records.reduce((s, r) => s + Number(r.pfDeduction), 0),
            employerContribution: records.reduce((s, r) => s + Number(r.employerPf), 0),
            totalPayable: records.reduce((s, r) => s + Number(r.pfDeduction) + Number(r.employerPf), 0),
          },
          esi: {
            employeeDeduction: records.reduce((s, r) => s + Number(r.esiDeduction), 0),
            employerContribution: records.reduce((s, r) => s + Number(r.employerEsi), 0),
            totalPayable: records.reduce((s, r) => s + Number(r.esiDeduction) + Number(r.employerEsi), 0),
          },
          pt: {
            totalPayable: records.reduce((s, r) => s + Number(r.ptDeduction), 0),
          },
          tds: {
            totalPayable: records.reduce((s, r) => s + Number(r.taxDeduction), 0),
          },
        }

      case 'BANK_REGISTER':
        return records.map(r => ({
          employeeId: r.employeeId,
          employeeName: r.employee.name,
          phone: r.employee.phone,
          netSalary: Number(r.netSalary),
          paymentStatus: r.paymentStatus,
          paymentDate: r.paymentDate ? r.paymentDate.toISOString().split('T')[0] : null,
          paymentMode: r.paymentMethod,
          transactionRef: r.paymentRef,
        }))

      case 'AUDIT_TRAIL': {
        const logs = await prisma.payrollAuditLog.findMany({
          where: { companyId, payrollPeriodId: periodId },
          orderBy: { timestamp: 'desc' },
        })
        return logs
      }

      default:
        throw new BadRequestError(`Unknown report type: ${reportType}`)
    }
  }
}

export const payrollService = new PayrollService()
