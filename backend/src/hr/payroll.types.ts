import { Prisma } from '@prisma/client'

export type OvertimeRateBasis = 'FIXED_HOURLY' | 'BASIC_BASED' | 'GROSS_BASED'
export type DaysCalculationBasis = 'CALENDAR_DAYS' | 'FIXED_30' | 'WORKING_DAYS'
export type PeriodStatus = 'DRAFT' | 'PROCESSING' | 'PROCESSED' | 'UNDER_REVIEW' | 'APPROVED' | 'LOCKED' | 'PAID'
export type PaymentMode = 'BANK_TRANSFER' | 'NEFT' | 'RTGS' | 'CHEQUE' | 'CASH' | 'UPI'
export type PaymentStatus = 'PENDING' | 'PROCESSING' | 'PAID' | 'FAILED' | 'CANCELLED'

export interface SalaryStructureDto {
  employeeId: string
  effectiveFrom: string // YYYY-MM-DD
  effectiveTo?: string | null | undefined
  basicSalary: number | string
  hra?: number | string | undefined
  conveyance?: number | string | undefined
  specialAllowance?: number | string | undefined
  otherAllowances?: number | string | undefined
  productionIncentive?: number | string | undefined
  salesIncentive?: number | string | undefined
  pieceWorkLabour?: number | string | undefined
  attendanceIncentive?: number | string | undefined
  otherEarnings?: number | string | undefined
  pfApplicable?: boolean | undefined
  esiApplicable?: boolean | undefined
  ptApplicable?: boolean | undefined
  tdsMonthly?: number | string | undefined
  overtimeApplicable?: boolean | undefined
  overtimeRateBasis?: OvertimeRateBasis | undefined
  overtimeHourlyRate?: number | string | undefined
  status?: string | undefined
}

export interface PayrollConfigDto {
  pfEmployeePercent?: number | string | undefined
  pfEmployerPercent?: number | string | undefined
  pfWageLimit?: number | string | undefined
  esiEmployeePercent?: number | string | undefined
  esiEmployerPercent?: number | string | undefined
  esiWageLimit?: number | string | undefined
  ptSlabs?: Array<{ min: number; max: number; pt: number }> | undefined
  standardMonthlyDays?: number | undefined
  daysCalculationBasis?: DaysCalculationBasis | undefined
  overtimeMultiplier?: number | string | undefined
}

export interface ProcessIndustrialPayrollDto {
  employeeId?: string | undefined // If omitted, processes all eligible employees in company/branch
  month: number
  year: number
  branchId?: string | undefined
  // Optional manual overrides
  basicSalary?: number | string | undefined
  allowances?: number | string | undefined
  overtimePay?: number | string | undefined
  incentives?: number | string | undefined
  bonus?: number | string | undefined
  arrears?: number | string | undefined
  productionIncentive?: number | string | undefined
  salesIncentive?: number | string | undefined
  pieceWorkLabour?: number | string | undefined
  attendanceIncentive?: number | string | undefined
  pfDeduction?: number | string | undefined
  esiDeduction?: number | string | undefined
  taxDeduction?: number | string | undefined
  advances?: number | string | undefined
  loanRecovery?: number | string | undefined
  otherDeductions?: number | string | undefined
  remarks?: string | undefined
}

export interface SalaryPaymentDto {
  payrollRecordId: string
  amount: number | string
  paymentDate: string // YYYY-MM-DD
  paymentMode: PaymentMode
  bankAccountId?: string | null | undefined
  transactionRef?: string | null | undefined
  remarks?: string | null | undefined
}

export interface BulkSalaryPaymentDto {
  payrollPeriodId: string
  paymentDate: string // YYYY-MM-DD
  paymentMode: PaymentMode
  bankAccountId?: string | null | undefined
  transactionRefPrefix?: string | null | undefined
  remarks?: string | null | undefined
}

export interface ReopenPayrollDto {
  reason: string
}

export interface PayrollException {
  code: string
  employeeId: string
  employeeName: string
  severity: 'WARNING' | 'ERROR'
  message: string
}

export interface CalculatedPayrollRecord {
  employeeId: string
  employeeName: string
  departmentName?: string
  designationName?: string
  // Attendance
  workingDays: Prisma.Decimal
  presentDays: Prisma.Decimal
  paidLeaveDays: Prisma.Decimal
  unpaidLeaveDays: Prisma.Decimal
  absentDays: Prisma.Decimal
  halfDays: Prisma.Decimal
  weeklyOffDays: Prisma.Decimal
  holidayDays: Prisma.Decimal
  lateCount: number
  earlyCheckoutCount: number
  overtimeHours: Prisma.Decimal
  // Earnings
  basicSalary: Prisma.Decimal
  hra: Prisma.Decimal
  conveyance: Prisma.Decimal
  specialAllowance: Prisma.Decimal
  otherAllowances: Prisma.Decimal
  allowances: Prisma.Decimal
  overtimePay: Prisma.Decimal
  overtimeRate: Prisma.Decimal
  incentives: Prisma.Decimal
  bonus: Prisma.Decimal
  arrears: Prisma.Decimal
  productionIncentive: Prisma.Decimal
  salesIncentive: Prisma.Decimal
  pieceWorkLabour: Prisma.Decimal
  attendanceIncentive: Prisma.Decimal
  grossSalary: Prisma.Decimal
  // Deductions
  pfDeduction: Prisma.Decimal
  esiDeduction: Prisma.Decimal
  ptDeduction: Prisma.Decimal
  taxDeduction: Prisma.Decimal
  lopDeduction: Prisma.Decimal
  advances: Prisma.Decimal
  loanRecovery: Prisma.Decimal
  otherDeductions: Prisma.Decimal
  totalDeductions: Prisma.Decimal
  netSalary: Prisma.Decimal
  // Employer Cost
  employerPf: Prisma.Decimal
  employerEsi: Prisma.Decimal
  totalEmployerCost: Prisma.Decimal
  // Breakdown & Exceptions
  calculationBreakdown: Record<string, unknown>
  exceptions: PayrollException[]
}
