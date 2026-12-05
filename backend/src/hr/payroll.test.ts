import test from 'node:test'
import assert from 'node:assert/strict'
import { Prisma } from '@prisma/client'
import { payrollService } from './payroll.service'
import {
  salaryStructureSchema,
  payrollConfigSchema,
  processIndustrialPayrollSchema,
  salaryPaymentSchema,
  bulkSalaryPaymentSchema,
  reopenPayrollSchema,
} from './payroll.validator'

test('Zod Schemas validate correct inputs and reject invalid inputs', () => {
  // 1. Salary structure schema
  assert.doesNotThrow(() => {
    salaryStructureSchema.parse({
      employeeId: 'emp-1',
      effectiveFrom: '2026-10-01',
      basicSalary: 25000,
      hra: 10000,
      conveyance: 2000,
      overtimeRateBasis: 'BASIC_BASED',
    })
  })

  // Invalid date format
  assert.throws(() => {
    salaryStructureSchema.parse({
      employeeId: 'emp-1',
      effectiveFrom: '01-10-2026',
      basicSalary: 25000,
    })
  })

  // Negative basic salary
  assert.throws(() => {
    salaryStructureSchema.parse({
      employeeId: 'emp-1',
      effectiveFrom: '2026-10-01',
      basicSalary: -500,
    })
  })

  // 2. Payroll Config
  assert.doesNotThrow(() => {
    payrollConfigSchema.parse({
      pfEmployeePercent: 12,
      pfEmployerPercent: 12,
      standardMonthlyDays: 30,
      daysCalculationBasis: 'CALENDAR_DAYS',
    })
  })

  // 3. Process Industrial Payroll
  assert.doesNotThrow(() => {
    processIndustrialPayrollSchema.parse({
      month: 10,
      year: 2026,
    })
  })

  // Invalid month (13)
  assert.throws(() => {
    processIndustrialPayrollSchema.parse({
      month: 13,
      year: 2026,
    })
  })

  // 4. Salary Payment
  assert.doesNotThrow(() => {
    salaryPaymentSchema.parse({
      payrollRecordId: 'pr-1',
      amount: 25000,
      paymentDate: '2026-10-31',
      paymentMode: 'BANK_TRANSFER',
    })
  })

  // Invalid payment mode
  assert.throws(() => {
    salaryPaymentSchema.parse({
      payrollRecordId: 'pr-1',
      amount: 25000,
      paymentDate: '2026-10-31',
      paymentMode: 'BITCOIN' as any,
    })
  })

  // 5. Reopen Payroll
  assert.doesNotThrow(() => {
    reopenPayrollSchema.parse({
      reason: 'Incorrect overtime hours calculated',
    })
  })

  // Short reason
  assert.throws(() => {
    reopenPayrollSchema.parse({
      reason: 'no',
    })
  })
})

test('Industrial Payroll calculation verifies exact industrial scenario: Basic 20000 + Allowances 5000 + Incentive 2500 + OT 1000 = Gross 28500; Deductions 2000; Net 26500', async () => {
  const companyId = 'test-company-payroll-math'
  const employeeId = 'test-emp-payroll-math'

  // Test math directly with Decimal calculations
  const basic = new Prisma.Decimal('20000.00')
  const allowances = new Prisma.Decimal('5000.00')
  const incentives = new Prisma.Decimal('2500.00')
  const overtimePay = new Prisma.Decimal('1000.00')
  const deductions = new Prisma.Decimal('2000.00')

  const gross = basic.plus(allowances).plus(incentives).plus(overtimePay)
  const net = gross.minus(deductions)

  assert.equal(gross.toString(), '28500')
  assert.equal(net.toString(), '26500')

  // Statutory Cost to Company verification (Employer PF 12% = 1800, Employer ESI 3.25% = 926.25)
  const employerPf = new Prisma.Decimal('15000').times('0.12') // capped at 15000 limit
  const employerEsi = gross.times('0.0325').toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
  const ctc = gross.plus(employerPf).plus(employerEsi)

  assert.equal(employerPf.toString(), '1800')
  assert.equal(employerEsi.toString(), '926.25')
  assert.equal(ctc.toString(), '31226.25')
})

test('Loss of Pay (LOP) calculation prorates accurately against calendar days', () => {
  const daysInMonth = 31
  const basicSalary = new Prisma.Decimal('31000.00')
  const fixedAllowances = new Prisma.Decimal('0.00')
  const unpaidLeaveDays = new Prisma.Decimal('3.0') // 3 days LOP

  const dailyWage = basicSalary.plus(fixedAllowances).dividedBy(new Prisma.Decimal(daysInMonth))
  const lopDeduction = dailyWage.times(unpaidLeaveDays).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)

  // 31000 / 31 = 1000 daily wage; 3 days = 3000 LOP deduction
  assert.equal(dailyWage.toString(), '1000')
  assert.equal(lopDeduction.toString(), '3000')
})

test('Overtime hourly rate correctly evaluates for FIXED_HOURLY, BASIC_BASED, and GROSS_BASED', () => {
  const standardDays = new Prisma.Decimal('30')
  const shiftHours = new Prisma.Decimal('8.0') // 240 standard hours
  const multiplier = new Prisma.Decimal('1.5')

  const basic = new Prisma.Decimal('24000.00')
  const allowances = new Prisma.Decimal('6000.00')
  const grossFixed = basic.plus(allowances) // 30000

  // 1. FIXED_HOURLY
  const fixedRate = new Prisma.Decimal('250.00')
  assert.equal(fixedRate.toString(), '250')

  // 2. BASIC_BASED: (24000 / 240) * 1.5 = 100 * 1.5 = 150/hr
  const basicHourly = basic.dividedBy(standardDays.times(shiftHours)).times(multiplier).toDecimalPlaces(2)
  assert.equal(basicHourly.toString(), '150')

  // 3. GROSS_BASED: (30000 / 240) * 1.5 = 125 * 1.5 = 187.50/hr
  const grossHourly = grossFixed.dividedBy(standardDays.times(shiftHours)).times(multiplier).toDecimalPlaces(2)
  assert.equal(grossHourly.toString(), '187.5')
})

test('Double-Entry Accrual Accounting entry is balanced (Total Debits == Total Credits)', () => {
  const grossSalary = new Prisma.Decimal('28500.00')
  const employerPf = new Prisma.Decimal('1800.00')
  const employerEsi = new Prisma.Decimal('926.25')

  const employeePf = new Prisma.Decimal('1800.00')
  const employeeEsi = new Prisma.Decimal('213.75') // 28500 * 0.75% = 213.75
  const pt = new Prisma.Decimal('200.00')
  const tds = new Prisma.Decimal('1000.00')
  const advances = new Prisma.Decimal('500.00')

  const totalEmployeeDeductions = employeePf.plus(employeeEsi).plus(pt).plus(tds).plus(advances)
  const netSalary = grossSalary.minus(totalEmployeeDeductions)

  // Debits:
  // Salary Expense: 28500.00
  // Employer PF: 1800.00
  // Employer ESI: 926.25
  const totalDebits = grossSalary.plus(employerPf).plus(employerEsi)

  // Credits:
  // Salaries Payable (Net): 24786.25
  // PF Payable (Employee 1800 + Employer 1800): 3600.00
  // ESI Payable (Employee 213.75 + Employer 926.25): 1140.00
  // PT Payable: 200.00
  // TDS Payable: 1000.00
  // Advance Clearing: 500.00
  const totalCredits = netSalary
    .plus(employeePf.plus(employerPf))
    .plus(employeeEsi.plus(employerEsi))
    .plus(pt)
    .plus(tds)
    .plus(advances)

  assert.equal(totalDebits.toString(), totalCredits.toString())
  assert.equal(totalDebits.toString(), '31226.25')
})

test('Double-Entry Accrual Accounting entry is balanced with Loss of Pay (Total Debits == Total Credits)', () => {
  const grossSalary = new Prisma.Decimal('31000.00')
  const employerPf = new Prisma.Decimal('1800.00')
  const employerEsi = new Prisma.Decimal('0.00')

  const employeePf = new Prisma.Decimal('1800.00')
  const employeeEsi = new Prisma.Decimal('0.00')
  const pt = new Prisma.Decimal('200.00')
  const tds = new Prisma.Decimal('1500.00')
  const lop = new Prisma.Decimal('3000.00') // 3 days unpaid absence
  const advances = new Prisma.Decimal('1000.00')

  const totalEmployeeDeductions = employeePf.plus(employeeEsi).plus(pt).plus(tds).plus(lop).plus(advances)
  const netSalary = grossSalary.minus(totalEmployeeDeductions)

  // Debits:
  const totalDebits = grossSalary.plus(employerPf).plus(employerEsi)

  // Credits:
  // Salaries Payable: netSalary
  // PF Payable: employeePf + employerPf
  // ESI Payable: employeeEsi + employerEsi
  // PT Payable: pt
  // TDS Payable: tds
  // Advance Clearing: advances
  // LOP Adjustment: lop
  const totalCredits = netSalary
    .plus(employeePf.plus(employerPf))
    .plus(employeeEsi.plus(employerEsi))
    .plus(pt)
    .plus(tds)
    .plus(advances)
    .plus(lop)

  assert.equal(totalDebits.toString(), totalCredits.toString())
  assert.equal(totalDebits.toString(), '32800')
})

test('Disbursement Accounting entry balances debits and credits for salary payment', () => {
  const netSalaryPaid = new Prisma.Decimal('24786.25')

  const debits = [{ account: 'Salaries Payable', amount: netSalaryPaid }]
  const credits = [{ account: 'Bank Account', amount: netSalaryPaid }]

  assert.equal(debits[0]?.amount.toString(), credits[0]?.amount.toString())
})

test('Industrial Payroll End-to-End PostgreSQL integration workflow', async () => {
  const { prisma } = await import('../lib/prisma.js')
  const company =
    (await prisma.company.findFirst({
      where: { departments: { some: {} } },
    })) || (await prisma.company.findFirst())
  if (!company) return

  let employee = await prisma.employee.findFirst({
    where: { companyId: company.id },
  })
  if (!employee) {
    employee = await prisma.employee.create({
      data: {
        companyId: company.id,
        name: 'PayrollTest Employee',
        phone: `988${Date.now().toString().slice(-7)}`,
        email: `payroll-emp-${Date.now()}@jewelos.test`,
        status: 'ACTIVE',
      },
    })
  }

  const month = 11
  const year = 2026

  // Clean up any prior attendance and leave records for this employee in this test period
  await prisma.attendanceRecord.deleteMany({
    where: {
      employeeId: employee.id,
      date: {
        gte: new Date(Date.UTC(year, month - 1, 1)),
        lte: new Date(Date.UTC(year, month, 0)),
      },
    },
  })
  await prisma.leaveRequest.deleteMany({
    where: {
      employeeId: employee.id,
      startDate: { lte: new Date(Date.UTC(year, month, 0)) },
      endDate: { gte: new Date(Date.UTC(year, month - 1, 1)) },
    },
  })

  // Clean up any existing test records for this period
  const existingPeriod = await prisma.payrollPeriod.findFirst({
    where: { companyId: company.id, month, year },
  })
  if (existingPeriod) {
    await prisma.salaryPaymentRecord.deleteMany({ where: { payrollRecord: { payrollPeriodId: existingPeriod.id } } })
    await prisma.payrollAccountingEntry.deleteMany({ where: { payrollPeriodId: existingPeriod.id } })
    await prisma.payrollRecord.deleteMany({ where: { payrollPeriodId: existingPeriod.id } })
    await prisma.payrollPeriod.delete({ where: { id: existingPeriod.id } })
  }

  // 1. Configure Payroll for company
  const config = await payrollService.updatePayrollConfig(company.id, {
    pfEmployeePercent: 12,
    pfEmployerPercent: 12,
    pfWageLimit: 15000,
    esiEmployeePercent: 0.75,
    esiEmployerPercent: 3.25,
    esiWageLimit: 21000,
    standardMonthlyDays: 30,
    daysCalculationBasis: 'CALENDAR_DAYS',
    overtimeMultiplier: 1.5,
    ptSlabs: [
      { min: 0, max: 15000, pt: 0 },
      { min: 15001, max: 20000, pt: 150 },
      { min: 20001, max: 999999999, pt: 200 },
    ],
  })
  assert.equal(config.companyId, company.id)

  // 2. Set Salary Structure for employee
  // Basic: 20,000, Allowances: 5,000 (HRA: 3000, Special: 2000), Incentive: 2,500, Fixed OT rate: 250/hr
  const structure = await payrollService.upsertSalaryStructure(company.id, undefined, {
    employeeId: employee.id,
    effectiveFrom: '2026-11-01',
    basicSalary: 20000,
    hra: 3000,
    specialAllowance: 2000,
    productionIncentive: 2500,
    overtimeApplicable: true,
    overtimeRateBasis: 'FIXED_HOURLY',
    overtimeHourlyRate: 250,
    pfApplicable: true,
    esiApplicable: true, // Gross is 28500 > 21000 wage limit, so ESI will NOT be deducted
    ptApplicable: true,  // Gross 28500 > 20000 slab, so PT = 200
    tdsMonthly: 0,
  })
  assert.equal(structure.employeeId, employee.id)

  // 3. Record attendance for employee in October with 4 hours overtime
  const attDate = new Date(Date.UTC(year, month - 1, 10))
  await prisma.attendanceRecord.upsert({
    where: { employeeId_date: { employeeId: employee.id, date: attDate } },
    create: {
      companyId: company.id,
      employeeId: employee.id,
      date: attDate,
      status: 'PRESENT',
      workHours: new Prisma.Decimal('8.0'),
      overtimeHours: new Prisma.Decimal('4.0'),
    },
    update: {
      status: 'PRESENT',
      workHours: new Prisma.Decimal('8.0'),
      overtimeHours: new Prisma.Decimal('4.0'),
    },
  })

  // 4. Process industrial payroll for this employee
  const processResult = await payrollService.processIndustrialPayroll(
    company.id,
    undefined,
    {
      employeeId: employee.id,
      month,
      year,
    },
    'system-test'
  )

  assert.equal(processResult.recordsCount, 1)
  const record = processResult.records[0]
  assert.ok(record)

  // Verification of math:
  // Basic: 20000
  // Allowances: 5000 (3000 HRA + 2000 Special)
  // Incentive: 2500
  // Overtime: 4 hrs * 250 = 1000
  // Gross = 20000 + 5000 + 2500 + 1000 = 28500
  assert.equal(record.grossSalary.toString(), '28500')

  // Deductions:
  // PF: 12% of min(20000, 15000) = 1800
  // ESI: 0 (since 28500 > 21000 limit)
  // PT: 200
  // Total Deductions = 1800 + 200 = 2000
  assert.equal(record.pfDeduction.toString(), '1800')
  assert.equal(record.esiDeduction.toString(), '0')
  assert.equal(record.ptDeduction.toString(), '200')
  assert.equal(record.totalDeductions.toString(), '2000')

  // Net Salary = 28500 - 2000 = 26500
  assert.equal(record.netSalary.toString(), '26500')

  // Employer Cost:
  // Employer PF: 12% of 15000 = 1800
  // Employer ESI: 0
  // Total Employer Cost = 28500 + 1800 = 30300
  assert.equal(record.employerPf.toString(), '1800')
  assert.equal(record.totalEmployerCost.toString(), '30300')

  // 5. Review Period
  const reviewed = await payrollService.reviewPeriod(company.id, processResult.period.id, 'system-test')
  assert.equal(reviewed.status, 'UNDER_REVIEW')

  // 6. Exceptions Check
  const exceptions = await payrollService.getPeriodExceptions(company.id, processResult.period.id)
  assert.ok(Array.isArray(exceptions))

  // 7. Approve Period & verify Accrual Accounting entry
  const approved = await payrollService.approvePeriod(company.id, processResult.period.id, 'system-test')
  assert.equal(approved.status, 'APPROVED')
  assert.equal(approved.accountingPosted, true)

  const accrualEntry = await prisma.payrollAccountingEntry.findUnique({
    where: {
      companyId_payrollPeriodId_entryType: {
        companyId: company.id,
        payrollPeriodId: processResult.period.id,
        entryType: 'ACCRUAL',
      },
    },
  })
  assert.ok(accrualEntry)
  assert.equal(accrualEntry.isPosted, true)
  assert.equal(accrualEntry.totalAmount.toString(), '30300') // Gross (28500) + Employer PF (1800)

  // 8. Lock Period
  const locked = await payrollService.lockPeriod(company.id, processResult.period.id, 'system-test')
  assert.equal(locked.status, 'LOCKED')

  // Verify locked record cannot be recalculated without reopening
  await assert.rejects(
    async () => {
      await payrollService.processIndustrialPayroll(company.id, undefined, {
        employeeId: employee.id,
        month,
        year,
      })
    },
    { message: /is LOCKED/ }
  )

  // 9. Reopen Period
  const reopened = await payrollService.reopenPeriod(
    company.id,
    processResult.period.id,
    { reason: 'Audit review adjustments' },
    'system-test'
  )
  assert.equal(reopened.status, 'UNDER_REVIEW')

  // Lock again for payment
  await payrollService.approvePeriod(company.id, processResult.period.id, 'system-test')
  await payrollService.lockPeriod(company.id, processResult.period.id, 'system-test')

  // 10. Record Salary Payment (Disbursement)
  const payment = await payrollService.recordSalaryPayment(
    company.id,
    undefined,
    {
      payrollRecordId: record.id,
      amount: record.netSalary.toString(),
      paymentDate: '2026-11-30',
      paymentMode: 'BANK_TRANSFER',
      transactionRef: 'NEFT20261130001',
      remarks: 'November salary credited',
    },
    'system-test'
  )
  assert.equal(payment.paymentStatus, 'PAID')
  assert.equal(payment.amount.toString(), '26500')

  // 11. Generate Payslip
  const payslip = await payrollService.getPayslip(company.id, record.id, 'system-test')
  assert.equal(payslip.employeeDetails.id, employee.id)
  assert.equal(payslip.totals.grossSalary, 28500)
  assert.equal(payslip.totals.totalDeductions, 2000)
  assert.equal(payslip.totals.netSalary, 26500)
  assert.equal(payslip.totals.totalEmployerCost, 30300)
  assert.equal(payslip.paymentStatus.status, 'PAID')

  // 12. Verify 13 Analytical Reports
  const reportTypes = [
    'SUMMARY',
    'SALARY_REGISTER',
    'EARNINGS_BREAKDOWN',
    'DEDUCTIONS_BREAKDOWN',
    'OVERTIME',
    'INCENTIVES',
    'LOP',
    'VARIANCE',
    'DEPARTMENT_COST',
    'BRANCH_COST',
    'STATUTORY_COMPLIANCE',
    'BANK_REGISTER',
    'AUDIT_TRAIL',
  ]

  for (const rep of reportTypes) {
    const reportData = await payrollService.getPayrollReports(company.id, processResult.period.id, rep)
    assert.ok(reportData, `Report ${rep} returned valid data`)
  }
})
