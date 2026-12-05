import { z } from 'zod'

const decimalOrNumber = z.union([z.number().min(0), z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be a valid non-negative number')])

export const salaryStructureSchema = z.object({
  employeeId: z.string().min(1, 'Employee ID is required'),
  effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Effective from must be YYYY-MM-DD'),
  effectiveTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Effective to must be YYYY-MM-DD').optional().nullable(),
  basicSalary: decimalOrNumber,
  hra: decimalOrNumber.optional(),
  conveyance: decimalOrNumber.optional(),
  specialAllowance: decimalOrNumber.optional(),
  otherAllowances: decimalOrNumber.optional(),
  productionIncentive: decimalOrNumber.optional(),
  salesIncentive: decimalOrNumber.optional(),
  pieceWorkLabour: decimalOrNumber.optional(),
  attendanceIncentive: decimalOrNumber.optional(),
  otherEarnings: decimalOrNumber.optional(),
  pfApplicable: z.boolean().optional(),
  esiApplicable: z.boolean().optional(),
  ptApplicable: z.boolean().optional(),
  tdsMonthly: decimalOrNumber.optional(),
  overtimeApplicable: z.boolean().optional(),
  overtimeRateBasis: z.enum(['FIXED_HOURLY', 'BASIC_BASED', 'GROSS_BASED']).optional(),
  overtimeHourlyRate: decimalOrNumber.optional(),
  status: z.enum(['ACTIVE', 'INACTIVE', 'REVISED']).optional(),
})

export const payrollConfigSchema = z.object({
  pfEmployeePercent: decimalOrNumber.optional(),
  pfEmployerPercent: decimalOrNumber.optional(),
  pfWageLimit: decimalOrNumber.optional(),
  esiEmployeePercent: decimalOrNumber.optional(),
  esiEmployerPercent: decimalOrNumber.optional(),
  esiWageLimit: decimalOrNumber.optional(),
  ptSlabs: z.array(z.object({
    min: z.number().min(0),
    max: z.number().min(0),
    pt: z.number().min(0),
  })).optional(),
  standardMonthlyDays: z.number().int().min(20).max(31).optional(),
  daysCalculationBasis: z.enum(['CALENDAR_DAYS', 'FIXED_30', 'WORKING_DAYS']).optional(),
  overtimeMultiplier: decimalOrNumber.optional(),
})

export const processIndustrialPayrollSchema = z.object({
  employeeId: z.string().min(1).optional(),
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2000).max(2100),
  branchId: z.string().optional(),
  // Optional manual overrides
  basicSalary: decimalOrNumber.optional(),
  allowances: decimalOrNumber.optional(),
  overtimePay: decimalOrNumber.optional(),
  incentives: decimalOrNumber.optional(),
  bonus: decimalOrNumber.optional(),
  arrears: decimalOrNumber.optional(),
  productionIncentive: decimalOrNumber.optional(),
  salesIncentive: decimalOrNumber.optional(),
  pieceWorkLabour: decimalOrNumber.optional(),
  attendanceIncentive: decimalOrNumber.optional(),
  pfDeduction: decimalOrNumber.optional(),
  esiDeduction: decimalOrNumber.optional(),
  taxDeduction: decimalOrNumber.optional(),
  advances: decimalOrNumber.optional(),
  loanRecovery: decimalOrNumber.optional(),
  otherDeductions: decimalOrNumber.optional(),
  remarks: z.string().max(500).optional(),
})

export const salaryPaymentSchema = z.object({
  payrollRecordId: z.string().min(1, 'Payroll record ID is required'),
  amount: decimalOrNumber,
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Payment date must be YYYY-MM-DD'),
  paymentMode: z.enum(['BANK_TRANSFER', 'NEFT', 'RTGS', 'CHEQUE', 'CASH', 'UPI']),
  bankAccountId: z.string().optional().nullable(),
  transactionRef: z.string().max(100).optional().nullable(),
  remarks: z.string().max(500).optional().nullable(),
})

export const bulkSalaryPaymentSchema = z.object({
  payrollPeriodId: z.string().min(1, 'Payroll period ID is required'),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Payment date must be YYYY-MM-DD'),
  paymentMode: z.enum(['BANK_TRANSFER', 'NEFT', 'RTGS', 'CHEQUE', 'CASH', 'UPI']),
  bankAccountId: z.string().optional().nullable(),
  transactionRefPrefix: z.string().max(50).optional().nullable(),
  remarks: z.string().max(500).optional().nullable(),
})

export const reopenPayrollSchema = z.object({
  reason: z.string().min(3, 'A valid reason of at least 3 characters is required'),
})

