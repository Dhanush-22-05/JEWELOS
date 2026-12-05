import type { Request, Response, NextFunction } from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { HrService } from './hr.service'
import { validateResumeContent, saveResumeBuffer } from './resume-storage'
import {
  extractRequestedBranchId,
  isOrganizationAdmin,
  isUserAuthorizedForBranch,
  type AuthenticatedUser,
} from '../middleware/authorization'
import { BadRequestError, ForbiddenError, NotFoundError } from '../common/errors/app-error'
import { createSuccessResponse } from '../common/types/api-response'
import { leaveService } from './leave.service'
import { holidayService } from './holiday.service'
import { prisma } from '../lib/prisma'
import {
  listAttendanceQuerySchema,
  recordAttendanceSchema,
  createLeaveRequestSchema,
  calculateLeaveSchema,
  correctLeaveExceptionSchema,
  adjustLeaveBalanceSchema,
  createHolidayCalendarSchema,
  updateHolidayCalendarSchema,
  createHolidaySchema,
  updateHolidaySchema,
  createLeaveTypeSchema,
  updateLeaveTypeSchema,
  rejectLeaveSchema,
  processPayrollSchema,
  markPayrollPaidSchema,
  createShiftSchema,
  assignShiftSchema,
  batchAssignShiftsSchema,
  createEmployeeDocumentSchema,
  updateEmployeeDocumentSchema,
  createExpenseClaimSchema,
  approveExpenseClaimSchema,
  rejectExpenseClaimSchema,
  requestCorrectionSchema,
  reimburseExpenseClaimSchema,
  reverseReimbursementSchema,
  expenseReportQuerySchema,
  createRecruitmentJobSchema,
  updateRecruitmentJobSchema,
  createJobCandidateSchema,
  updateCandidateStageSchema,
  scheduleInterviewSchema,
  interviewFeedbackSchema,
  rejectCandidateSchema,
  hireCandidateSchema,
  createPerformanceReviewSchema,
  createTrainingProgramSchema,
  updateTrainingProgramSchema,
  enrollTrainingParticipantSchema,
  updateTrainingParticipantSchema,
  trainingAttendanceSchema,
  trainingAssessmentSchema,
  trainingCertificateSchema,
} from './hr.validator'
import { payrollService } from './payroll.service'
import {
  salaryStructureSchema,
  payrollConfigSchema,
  processIndustrialPayrollSchema,
  salaryPaymentSchema,
  bulkSalaryPaymentSchema,
  reopenPayrollSchema,
} from './payroll.validator'

export const hrService = new HrService()

interface AuthContext {
  userId?: string | undefined
  companyId: string
  branchId?: string | undefined
}

function getAuthContext(req: Request, res: Response): AuthContext {
  const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
  if (!user) throw new ForbiddenError('Authentication required.')

  const userCompanyIds = Array.from(new Set(user.grants.map((g) => g.companyId).filter(Boolean)))
  const requestedCompanyId =
    (typeof req.query.companyId === 'string' && req.query.companyId.trim()) ||
    (typeof req.body?.companyId === 'string' && req.body.companyId.trim()) ||
    undefined

  if (requestedCompanyId && !userCompanyIds.includes(requestedCompanyId)) {
    throw new ForbiddenError('You do not have permission to access data in this company.')
  }

  const companyId = requestedCompanyId || userCompanyIds[0] || ''
  if (!companyId) {
    throw new ForbiddenError('No authorized company found for this user.')
  }

  const requestedBranchId =
    extractRequestedBranchId(req) ||
    (typeof req.body?.branchId === 'string' && req.body.branchId.trim()) ||
    undefined

  if (requestedBranchId) {
    if (!isUserAuthorizedForBranch(user, requestedBranchId)) {
      throw new ForbiddenError('You do not have permission to access this branch.')
    }
  }

  const branchId = requestedBranchId || (isOrganizationAdmin(user) ? undefined : user.grants[0]?.branchId)

  return { userId: user.id, companyId, branchId }
}

function claimGrantHasPermission(user: AuthenticatedUser, companyId: string, permission: string): boolean {
  const normalized = permission.toLowerCase()
  return user.grants.some((grant) => grant.companyId === companyId && grant.permissions.some((p) => p.toLowerCase() === normalized))
}

function assertCanViewExpense(user: AuthenticatedUser, companyId: string, branchId: string | null) {
  if (isOrganizationAdmin(user) && claimGrantHasPermission(user, companyId, 'hr:view')) return
  const financeRoles = new Set(['FINANCE', 'FINANCE_MANAGER', 'ACCOUNTANT', 'ACCOUNTS_MANAGER'])
  const permitted = user.grants.some((grant) => grant.companyId === companyId && grant.branchId === branchId
    && grant.permissions.some((p) => p.toLowerCase() === 'hr:view'))
    || user.grants.some((grant) => grant.companyId === companyId && !grant.branchId
      && financeRoles.has((grant.roleCode || '').toUpperCase())
      && grant.permissions.some((p) => p.toLowerCase() === 'hr:view'))
  if (!permitted) throw new ForbiddenError('You do not have permission to view this branch expense claim.')
}

function getExpenseBranchScope(
  user: AuthenticatedUser,
  companyId: string,
  branchId: string | undefined,
): string | null | undefined {
  if (isOrganizationAdmin(user)) return undefined
  const companyFinance = user.grants.some((grant) => grant.companyId === companyId && !grant.branchId
    && ['FINANCE', 'FINANCE_MANAGER', 'ACCOUNTANT', 'ACCOUNTS_MANAGER'].includes((grant.roleCode || '').toUpperCase())
    && grant.permissions.some((p) => p.toLowerCase() === 'hr:view'))
  if (companyFinance) return undefined
  return branchId ?? null
}

export function assertCanDecideExpense(user: AuthenticatedUser, companyId: string, branchId: string | null) {
  if (isOrganizationAdmin(user) && claimGrantHasPermission(user, companyId, 'hr:expense_approve')) return
  if (!branchId) throw new ForbiddenError('A branch manager can only approve or reject a claim assigned to their branch.')
  const managerRoles = new Set(['MANAGER', 'BRANCH_MANAGER', 'HR_MANAGER'])
  const permitted = user.grants.some((grant) => grant.companyId === companyId && grant.branchId === branchId
    && managerRoles.has((grant.roleCode || '').toUpperCase())
    && grant.permissions.some((p) => p.toLowerCase() === 'hr:expense_approve'))
  if (!permitted) throw new ForbiddenError('Only an authorized branch manager or company admin can approve or reject this claim.')
}

export function assertCanReimburseExpense(user: AuthenticatedUser, companyId: string, branchId: string | null) {
  if (isOrganizationAdmin(user) && claimGrantHasPermission(user, companyId, 'hr:expense_reimburse')) return
  const financeRoles = new Set(['FINANCE', 'FINANCE_MANAGER', 'ACCOUNTANT', 'ACCOUNTS_MANAGER'])
  const permitted = user.grants.some((grant) => grant.companyId === companyId
    && (!grant.branchId || grant.branchId === branchId)
    && financeRoles.has((grant.roleCode || '').toUpperCase())
    && grant.permissions.some((p) => p.toLowerCase() === 'hr:expense_reimburse'))
  if (!permitted) throw new ForbiddenError('Only authorized Finance users or company admins can mark claims reimbursed.')
}

async function resolveCurrentEmployee(companyId: string, user?: AuthenticatedUser) {
  if (!user?.id) return null
  const dbUser = await prisma.user.findUnique({ where: { id: user.id } })
  if (!dbUser) return null
  const employee = await prisma.employee.findFirst({
    where: {
      companyId,
      OR: [
        { email: dbUser.email },
        { name: { equals: dbUser.name, mode: 'insensitive' } },
      ],
    },
  })
  return employee
}

function isUserHrAdmin(user?: AuthenticatedUser): boolean {
  return (
    user?.grants?.some(
      (g) =>
        g.roleCode === 'OWNER' ||
        g.roleCode === 'ADMIN' ||
        g.roleCode === 'HR_MANAGER' ||
        g.permissions.includes('hr:approve')
    ) || false
  )
}

// ─── Dashboard ────────────────────────────────────────────────────────────────
export async function getDashboard(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const data = await hrService.getDashboard(companyId, branchId)
    res.json(createSuccessResponse(data, 'HR dashboard metrics retrieved.'))
  } catch (err) {
    next(err)
  }
}

// ─── Attendance ───────────────────────────────────────────────────────────────
export async function listAttendance(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const query = listAttendanceQuerySchema.parse(req.query)
    const data = await hrService.getAttendance(companyId, branchId, query)
    res.json(createSuccessResponse(data, 'Attendance records retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function recordAttendance(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const validated = recordAttendanceSchema.parse(req.body)
    const data = await hrService.recordAttendance(companyId, branchId, validated)
    res.status(201).json(createSuccessResponse(data, 'Attendance recorded successfully.'))
  } catch (err) {
    next(err)
  }
}

// ─── Leave Management ─────────────────────────────────────────────────────────
export async function listLeaves(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    const currentEmp = await resolveCurrentEmployee(companyId, user)
    const { employeeId, status, leaveType, scope } = req.query as Record<string, string | undefined>

    const data = await leaveService.listLeaveRequests(companyId, branchId, {
      employeeId,
      status,
      leaveType,
      scope: scope as 'all' | 'team' | 'my' | undefined,
      currentEmployeeId: currentEmp?.id,
    })
    res.json(createSuccessResponse(data, 'Leave requests retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function calculateLeave(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const validated = calculateLeaveSchema.parse(req.body)
    const data = await leaveService.calculateLeaveDays(companyId, validated)
    res.json(createSuccessResponse(data, 'Leave days breakdown calculated successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function createLeaveRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    const validated = createLeaveRequestSchema.parse(req.body)
    const data = await leaveService.createLeaveRequest(companyId, branchId, validated, {
      userId: user?.id,
      userName: (req as any).user?.name || 'Employee',
    })
    res.status(201).json(createSuccessResponse(data, 'Leave request submitted successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function approveLeave(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    const currentEmp = await resolveCurrentEmployee(companyId, user)
    const id = req.params.id as string
    const userEmail = (req as any).user?.email
    const userName = (req as any).user?.name || 'Approver'
    const data = await leaveService.approveLeaveRequest(companyId, id, {
      userId: user?.id,
      userEmail,
      userName,
      approverEmployeeId: currentEmp?.id,
    })
    res.json(createSuccessResponse(data, 'Leave request approved successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function rejectLeave(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    const currentEmp = await resolveCurrentEmployee(companyId, user)
    const id = req.params.id as string
    const { rejectionReason } = rejectLeaveSchema.parse(req.body)
    const userEmail = (req as any).user?.email
    const userName = (req as any).user?.name || 'Approver'
    const data = await leaveService.rejectLeaveRequest(companyId, id, rejectionReason, {
      userId: user?.id,
      userEmail,
      userName,
      rejecterEmployeeId: currentEmp?.id,
    })
    res.json(createSuccessResponse(data, 'Leave request rejected.'))
  } catch (err) {
    next(err)
  }
}

export async function cancelLeave(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    const currentEmp = await resolveCurrentEmployee(companyId, user)
    const id = req.params.id as string
    const data = await leaveService.cancelLeaveRequest(companyId, id, {
      userId: user?.id,
      userName: (req as any).user?.name || 'Employee',
      employeeId: currentEmp?.id,
      isHrAdmin: isUserHrAdmin(user),
    })
    res.json(createSuccessResponse(data, 'Leave request cancelled.'))
  } catch (err) {
    next(err)
  }
}

export async function correctLeaveException(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    const id = req.params.id as string
    const validated = correctLeaveExceptionSchema.parse(req.body)
    const data = await leaveService.correctLeaveException(
      companyId,
      { ...validated, leaveRequestId: id },
      { userId: user?.id, userName: (req as any).user?.name || 'HR Admin' }
    )
    res.json(createSuccessResponse(data, 'Leave exception corrected successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function getLeaveBalances(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const employeeId = (req.params.employeeId || req.query.employeeId) as string | undefined
    const year = req.query.year ? parseInt(req.query.year as string) : new Date().getFullYear()
    const data = await leaveService.getDetailedLeaveBalances(companyId, employeeId, year)
    res.json(createSuccessResponse(data, 'Leave balances retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function setLeaveBalance(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const { employeeId, year, leaveType, allocatedDays } = req.body
    const data = await hrService.setLeaveBalance(companyId, {
      employeeId,
      year: Number(year),
      leaveType,
      allocatedDays: Number(allocatedDays),
    })
    res.json(createSuccessResponse(data, 'Leave balance set successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function adjustLeaveBalance(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    const validated = adjustLeaveBalanceSchema.parse(req.body)
    const data = await leaveService.adjustLeaveBalance(companyId, validated, {
      userId: user?.id,
      userName: (req as any).user?.name || 'HR Admin',
    })
    res.json(createSuccessResponse(data, 'Leave balance adjusted successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function listLeaveTypes(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const data = await leaveService.listLeaveTypes(companyId)
    res.json(createSuccessResponse(data, 'Leave types retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function createLeaveType(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const validated = createLeaveTypeSchema.parse(req.body)
    const data = await leaveService.createLeaveType(companyId, validated)
    res.status(201).json(createSuccessResponse(data, 'Leave type created successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function updateLeaveType(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const id = req.params.id as string
    const validated = updateLeaveTypeSchema.parse(req.body)
    const data = await leaveService.updateLeaveType(id, companyId, validated)
    res.json(createSuccessResponse(data, 'Leave type updated successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function getVisualCalendar(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    const currentEmp = await resolveCurrentEmployee(companyId, user)
    const year = req.query.year ? parseInt(req.query.year as string) : new Date().getFullYear()
    const month = req.query.month ? parseInt(req.query.month as string) : new Date().getMonth() + 1
    const scope = (req.query.scope as string) || 'all'

    const data = await leaveService.getVisualCalendar(companyId, branchId, year, month, {
      scope,
      currentEmployeeId: currentEmp?.id,
    })
    res.json(createSuccessResponse(data, 'Visual calendar retrieved.'))
  } catch (err) {
    next(err)
  }
}

// ─── Holiday Calendar Management ──────────────────────────────────────────────
export async function listHolidayCalendars(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const year = req.query.year ? parseInt(req.query.year as string) : undefined
    const data = await holidayService.listCalendars(companyId, branchId, year)
    res.json(createSuccessResponse(data, 'Holiday calendars retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function getHolidayCalendar(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await holidayService.getCalendarById(id, companyId)
    res.json(createSuccessResponse(data, 'Holiday calendar retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function createHolidayCalendar(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const validated = createHolidayCalendarSchema.parse(req.body)
    const data = await holidayService.createCalendar(companyId, validated)
    res.status(201).json(createSuccessResponse(data, 'Holiday calendar created successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function updateHolidayCalendar(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const id = req.params.id as string
    const validated = updateHolidayCalendarSchema.parse(req.body)
    const data = await holidayService.updateCalendar(id, companyId, validated)
    res.json(createSuccessResponse(data, 'Holiday calendar updated successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function deleteHolidayCalendar(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await holidayService.deleteCalendar(id, companyId)
    res.json(createSuccessResponse(data, 'Holiday calendar deleted successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function listHolidays(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const { calendarId, year, startDate, endDate, isActive } = req.query as Record<string, string | undefined>
    const data = await holidayService.listHolidays(companyId, {
      holidayCalendarId: calendarId,
      branchId,
      year: year ? parseInt(year) : undefined,
      startDate,
      endDate,
      isActive: isActive === 'false' ? false : undefined,
    })
    res.json(createSuccessResponse(data, 'Holidays retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function createHoliday(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const validated = createHolidaySchema.parse(req.body)
    const data = await holidayService.createHoliday(companyId, validated)
    res.status(201).json(createSuccessResponse(data, 'Holiday created successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function updateHoliday(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const id = req.params.id as string
    const validated = updateHolidaySchema.parse(req.body)
    const data = await holidayService.updateHoliday(id, companyId, validated)
    res.json(createSuccessResponse(data, 'Holiday updated successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function deleteHoliday(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await holidayService.deleteHoliday(id, companyId)
    res.json(createSuccessResponse(data, 'Holiday removed successfully.'))
  } catch (err) {
    next(err)
  }
}

// ─── Payroll ──────────────────────────────────────────────────────────────────
export async function listPayroll(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const month = req.query.month ? parseInt(req.query.month as string) : undefined
    const year = req.query.year ? parseInt(req.query.year as string) : undefined
    const { status, employeeId } = req.query as Record<string, string | undefined>
    const data = await hrService.getPayrollRecords(companyId, branchId, { month, year, status, employeeId })
    res.json(createSuccessResponse(data, 'Payroll records retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function processPayroll(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId, userId } = getAuthContext(req, res)
    // If request specifies industrial batch processing or modern payroll payload
    if (!req.body.employeeId || req.body.employeeId === '' || (req.body.month && req.body.year && !req.body.basicSalary)) {
      const validated = processIndustrialPayrollSchema.parse(req.body)
      const data = await payrollService.processIndustrialPayroll(companyId, branchId, validated, userId)
      return res.status(201).json(createSuccessResponse(data, 'Industrial payroll processed successfully.'))
    }
    const validated = processPayrollSchema.parse(req.body)
    const data = await hrService.processPayroll(companyId, branchId, validated)
    res.status(201).json(createSuccessResponse(data, 'Payroll processed successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function approvePayroll(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, userId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await hrService.approvePayroll(companyId, id)
    res.json(createSuccessResponse(data, 'Payroll record approved.'))
  } catch (err) {
    next(err)
  }
}

export async function markPayrollPaid(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const id = req.params.id as string
    const validated = markPayrollPaidSchema.parse(req.body)
    const data = await hrService.markPayrollPaid(companyId, id, validated)
    res.json(createSuccessResponse(data, 'Payroll record marked as paid.'))
  } catch (err) {
    next(err)
  }
}

// ─── Industrial Payroll Endpoints ─────────────────────────────────────────────
export async function getPayrollConfig(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const data = await payrollService.getPayrollConfig(companyId)
    res.json(createSuccessResponse(data, 'Payroll configuration retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function updatePayrollConfig(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const validated = payrollConfigSchema.parse(req.body)
    const data = await payrollService.updatePayrollConfig(companyId, validated)
    res.json(createSuccessResponse(data, 'Payroll configuration updated.'))
  } catch (err) {
    next(err)
  }
}

export async function listSalaryStructures(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const data = await payrollService.listSalaryStructures(companyId, branchId)
    res.json(createSuccessResponse(data, 'Salary structures retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function getSalaryStructure(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const employeeId = req.params.employeeId as string
    const data = await payrollService.getSalaryStructure(companyId, employeeId)
    res.json(createSuccessResponse(data, 'Salary structure retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function upsertSalaryStructure(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const validated = salaryStructureSchema.parse(req.body)
    const data = await payrollService.upsertSalaryStructure(companyId, branchId, validated)
    res.status(201).json(createSuccessResponse(data, 'Salary structure saved successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function listPayrollPeriods(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const year = req.query.year ? parseInt(req.query.year as string) : undefined
    const data = await payrollService.listPayrollPeriods(companyId, branchId, year)
    res.json(createSuccessResponse(data, 'Payroll periods retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function getPayrollPeriod(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await payrollService.getPayrollPeriod(companyId, id)
    res.json(createSuccessResponse(data, 'Payroll period retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function getPeriodExceptions(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await payrollService.getPeriodExceptions(companyId, id)
    res.json(createSuccessResponse(data, 'Payroll period exceptions retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function reviewPeriod(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, userId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await payrollService.reviewPeriod(companyId, id, userId)
    res.json(createSuccessResponse(data, 'Payroll period moved to review.'))
  } catch (err) {
    next(err)
  }
}

export async function approvePeriod(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, userId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await payrollService.approvePeriod(companyId, id, userId)
    res.json(createSuccessResponse(data, 'Payroll period approved and accrual journal posted.'))
  } catch (err) {
    next(err)
  }
}

export async function lockPeriod(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, userId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await payrollService.lockPeriod(companyId, id, userId)
    res.json(createSuccessResponse(data, 'Payroll period locked.'))
  } catch (err) {
    next(err)
  }
}

export async function reopenPeriod(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, userId } = getAuthContext(req, res)
    const id = req.params.id as string
    const validated = reopenPayrollSchema.parse(req.body)
    const data = await payrollService.reopenPeriod(companyId, id, validated, userId)
    res.json(createSuccessResponse(data, 'Payroll period reopened successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function recordSalaryPayment(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId, userId } = getAuthContext(req, res)
    const validated = salaryPaymentSchema.parse(req.body)
    const data = await payrollService.recordSalaryPayment(companyId, branchId, validated, userId)
    res.status(201).json(createSuccessResponse(data, 'Salary payment recorded successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function recordBulkSalaryPayment(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId, userId } = getAuthContext(req, res)
    const validated = bulkSalaryPaymentSchema.parse(req.body)
    const data = await payrollService.recordBulkSalaryPayment(companyId, branchId, validated, userId)
    res.status(201).json(createSuccessResponse(data, 'Bulk salary payment processed successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function getPayslip(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, userId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await payrollService.getPayslip(companyId, id, userId)
    res.json(createSuccessResponse(data, 'Payslip generated successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function getPayrollReport(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const id = req.params.id as string
    const reportType = req.params.reportType as string
    const data = await payrollService.getPayrollReports(companyId, id, reportType)
    res.json(createSuccessResponse(data, `Payroll report (${reportType}) retrieved.`))
  } catch (err) {
    next(err)
  }
}

// ─── Shifts ───────────────────────────────────────────────────────────────────
export async function listShifts(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const data = await hrService.getShifts(companyId, branchId)
    res.json(createSuccessResponse(data, 'Shifts retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function createShift(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const validated = createShiftSchema.parse(req.body)
    const data = await hrService.createShift(companyId, branchId, validated)
    res.status(201).json(createSuccessResponse(data, 'Shift created successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function listEmployeeShifts(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const { employeeId, shiftId } = req.query as Record<string, string | undefined>
    const data = await hrService.getEmployeeShifts(companyId, { employeeId, shiftId })
    res.json(createSuccessResponse(data, 'Employee shift assignments retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function assignShift(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const validated = assignShiftSchema.parse(req.body)
    const data = await hrService.assignShift(companyId, branchId, validated)
    res.status(201).json(createSuccessResponse(data, 'Shift assigned to employee successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function batchAssignShifts(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const validated = batchAssignShiftsSchema.parse(req.body)
    const data = await hrService.batchAssignShifts(companyId, branchId, validated)
    res.status(201).json(createSuccessResponse(data, `${data.length} employee shift allocations created successfully.`))
  } catch (err) {
    next(err)
  }
}

// ─── Employee Documents ───────────────────────────────────────────────────────
function escapeXml(str: string): string {
  return str.replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '\'': '&apos;', '"': '&quot;' })[c] || c)
}

function generateKycDocumentCardSvg(data: {
  documentName: string
  documentType: string
  documentNumber?: string | null
  employeeName: string
  verified: boolean
  verifiedAt?: Date | null
  expiryDate?: Date | null
}): string {
  const verifiedText = data.verified ? 'VERIFIED & AUTHENTICATED' : 'PENDING VERIFICATION'
  const badgeColor = data.verified ? '#22c55e' : '#eab308'
  const docTypeLabel = (data.documentType || 'IDENTITY DOCUMENT').replace(/_/g, ' ')
  const docNumber = data.documentNumber || 'REF: COMPLIANCE RECORD'
  const expiryFormatted = data.expiryDate ? new Date(data.expiryDate).toLocaleDateString('en-IN') : 'Lifetime (No Expiry)'
  const verifiedFormatted = data.verifiedAt ? new Date(data.verifiedAt).toLocaleDateString('en-IN') : (data.verified ? 'Verified by HR Compliance' : 'Pending Review')

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="100%" height="100%">
    <defs>
      <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#0f172a" />
        <stop offset="50%" stop-color="#1e293b" />
        <stop offset="100%" stop-color="#090d16" />
      </linearGradient>
      <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#d97706" />
        <stop offset="50%" stop-color="#f59e0b" />
        <stop offset="100%" stop-color="#b45309" />
      </linearGradient>
      <linearGradient id="chipGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fef08a" />
        <stop offset="100%" stop-color="#ca8a04" />
      </linearGradient>
    </defs>
    <!-- Background Card -->
    <rect x="20" y="20" width="760" height="460" rx="20" ry="20" fill="url(#bgGrad)" stroke="#334155" stroke-width="2" />
    <!-- Gold Header Ribbon -->
    <rect x="20" y="20" width="760" height="70" rx="20" ry="20" fill="url(#goldGrad)" />
    <rect x="20" y="70" width="760" height="20" fill="url(#goldGrad)" />
    <!-- Header Text -->
    <text x="50" y="62" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="800" fill="#ffffff" letter-spacing="2">JEWELOS ERP • SECURE KYC REPOSITORY</text>
    <text x="730" y="62" text-anchor="end" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="700" fill="#ffffff" opacity="0.9">COMPLIANCE RECORD</text>
    
    <!-- Chip Graphic -->
    <rect x="60" y="125" width="75" height="55" rx="8" fill="url(#chipGrad)" stroke="#a16207" stroke-width="1.5" />
    <line x1="60" y1="145" x2="135" y2="145" stroke="#78350f" stroke-width="1.5" />
    <line x1="60" y1="160" x2="135" y2="160" stroke="#78350f" stroke-width="1.5" />
    <line x1="97" y1="125" x2="97" y2="180" stroke="#78350f" stroke-width="1.5" />

    <!-- Document Type -->
    <text x="160" y="145" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="600" fill="#94a3b8" letter-spacing="1">DOCUMENT TYPE</text>
    <text x="160" y="172" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="700" fill="#f8fafc">${escapeXml(docTypeLabel)}</text>

    <!-- Document Name -->
    <text x="60" y="230" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="600" fill="#94a3b8">RECORD TITLE</text>
    <text x="60" y="255" font-family="system-ui, -apple-system, sans-serif" font-size="18" font-weight="600" fill="#e2e8f0">${escapeXml(data.documentName)}</text>

    <!-- Document Number (Hero Field) -->
    <rect x="60" y="275" width="680" height="60" rx="8" fill="#0f172a" stroke="#334155" stroke-width="1.5" />
    <text x="80" y="314" font-family="monospace, 'Courier New', sans-serif" font-size="26" font-weight="700" fill="#38bdf8" letter-spacing="4">${escapeXml(docNumber)}</text>

    <!-- Employee Name & Expiry -->
    <text x="60" y="375" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="600" fill="#94a3b8">AUTHORIZED EMPLOYEE / HOLDER</text>
    <text x="60" y="405" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="700" fill="#ffffff">${escapeXml(data.employeeName)}</text>

    <text x="420" y="375" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="600" fill="#94a3b8">EXPIRY DATE</text>
    <text x="420" y="405" font-family="system-ui, -apple-system, sans-serif" font-size="18" font-weight="600" fill="#cbd5e1">${escapeXml(expiryFormatted)}</text>

    <!-- Verification Badge Box -->
    <rect x="60" y="435" width="680" height="32" rx="6" fill="${badgeColor}15" stroke="${badgeColor}" stroke-width="1.5" />
    <circle cx="80" cy="451" r="5" fill="${badgeColor}" />
    <text x="96" y="456" font-family="system-ui, -apple-system, sans-serif" font-size="12" font-weight="700" fill="${badgeColor}" letter-spacing="1">${escapeXml(verifiedText)}</text>
    <text x="720" y="456" text-anchor="end" font-family="system-ui, -apple-system, sans-serif" font-size="11" font-weight="600" fill="#94a3b8">${escapeXml(verifiedFormatted)}</text>
  </svg>`
}

export async function listDocuments(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const { employeeId, documentType, status, source, search } = req.query as Record<string, string | undefined>
    const data = await hrService.getEmployeeDocuments(companyId, employeeId, documentType, {
      status,
      source,
      search,
    })
    res.json(createSuccessResponse(data, 'Employee documents retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function createDocument(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const body: any = { ...req.body }
    if (req.file) {
      body.fileUrl = `/uploads/employee-documents/${req.file.filename}`
    } else if (!body.fileUrl) {
      body.fileUrl = `/api/v1/hr/documents/preview`
    }
    if (!body.expiryDate) {
      delete body.expiryDate
    }
    if (!body.documentNumber) {
      delete body.documentNumber
    }
    const validated = createEmployeeDocumentSchema.parse(body)
    const data = await hrService.createEmployeeDocument(companyId, {
      ...validated,
      fileUrl: validated.fileUrl || body.fileUrl,
    })
    res.status(201).json(createSuccessResponse(data, 'Employee document uploaded successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function verifyDocument(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, userId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await hrService.verifyEmployeeDocument(companyId, id, userId || 'admin')
    res.json(createSuccessResponse(data, 'Employee document verified.'))
  } catch (err) {
    next(err)
  }
}

export async function downloadDocumentFile(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const id = req.params.id as string
    const doc = await hrService.getEmployeeDocumentById(companyId, id)
    if (!doc) {
      const onbDoc = await prisma.onboardingDocument.findUnique({
        where: { id },
        include: { onboarding: { select: { companyId: true, name: true } } },
      })
      if (onbDoc && onbDoc.onboarding.companyId === companyId) {
        const fullPath = path.resolve(process.cwd(), onbDoc.filePath.replace(/^\//, ''))
        if (fs.existsSync(fullPath)) {
          res.setHeader('Content-Type', onbDoc.mimeType || 'application/octet-stream')
          res.setHeader('Content-Disposition', `inline; filename="${path.basename(onbDoc.fileName)}"`)
          res.sendFile(fullPath)
          return
        }
      }
      res.status(404).json({ code: 'NOT_FOUND', message: 'Document not found.', status: 404 })
      return
    }

    if (doc.fileUrl && (doc.fileUrl.startsWith('/uploads/') || doc.fileUrl.startsWith('uploads/'))) {
      const fullPath = path.resolve(process.cwd(), doc.fileUrl.replace(/^\//, ''))
      if (fs.existsSync(fullPath)) {
        res.setHeader('Content-Disposition', `inline; filename="${path.basename(doc.documentName || 'document.pdf')}"`)
        res.sendFile(fullPath)
        return
      }
    }

    if (doc.fileUrl && (doc.fileUrl.startsWith('http://') || doc.fileUrl.startsWith('https://')) && !doc.fileUrl.includes('storage.jewelos.internal')) {
      res.redirect(doc.fileUrl)
      return
    }

    const svgContent = generateKycDocumentCardSvg({
      documentName: doc.documentName,
      documentType: doc.documentType,
      documentNumber: doc.documentNumber,
      employeeName: doc.employee?.name || 'Employee',
      verified: doc.verified,
      verifiedAt: doc.verifiedAt,
      expiryDate: doc.expiryDate,
    })

    res.setHeader('Content-Type', 'image/svg+xml')
    res.setHeader('Content-Disposition', `inline; filename="${doc.documentType.toLowerCase()}_${id}.svg"`)
    res.send(svgContent)
  } catch (err) {
    next(err)
  }
}

export async function getDocumentById(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const id = req.params.id as string
    const doc = await hrService.getEmployeeDocumentById(companyId, id)
    if (doc) {
      res.json(createSuccessResponse(doc, 'Employee document retrieved.'))
      return
    }
    const onbDoc = await prisma.onboardingDocument.findUnique({
      where: { id },
      include: {
        onboarding: {
          select: {
            id: true,
            name: true,
            email: true,
            companyId: true,
            employeeId: true,
            department: { select: { id: true, name: true } },
            employee: { select: { id: true, name: true } },
          },
        },
      },
    })
    if (onbDoc && onbDoc.onboarding.companyId === companyId) {
      res.json(createSuccessResponse({
        id: onbDoc.id,
        companyId,
        source: 'ONBOARDING',
        sourceLabel: 'Onboarding KYC',
        onboardingId: onbDoc.onboardingId,
        employeeId: onbDoc.onboarding.employeeId,
        employeeName: onbDoc.onboarding.name,
        employee: {
          id: onbDoc.onboarding.employeeId || onbDoc.onboardingId,
          name: onbDoc.onboarding.name,
          email: onbDoc.onboarding.email,
          department: onbDoc.onboarding.department,
        },
        documentType: onbDoc.documentType,
        documentName: onbDoc.fileName,
        documentNumber: null,
        fileUrl: `/api/v1/employees/onboarding/${onbDoc.onboardingId}/documents/${onbDoc.id}/file`,
        verified: onbDoc.status === 'APPROVED' || onbDoc.status === 'VERIFIED',
        status: onbDoc.status,
        mimeType: onbDoc.mimeType,
        fileSize: onbDoc.fileSize,
        expiryDate: null,
        createdAt: onbDoc.createdAt,
      }, 'Onboarding document retrieved.'))
      return
    }
    res.status(404).json({ code: 'NOT_FOUND', message: 'Document record not found.', status: 404 })
  } catch (err) {
    next(err)
  }
}

export async function updateDocument(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const id = req.params.id as string
    const body: any = { ...req.body }
    if (req.file) {
      body.fileUrl = `/uploads/employee-documents/${req.file.filename}`
    }
    const validated = updateEmployeeDocumentSchema.parse(body)
    const data = await hrService.updateEmployeeDocument(companyId, id, validated)
    res.json(createSuccessResponse(data, 'Employee document updated successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function deleteDocument(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const id = req.params.id as string
    await hrService.deleteEmployeeDocument(companyId, id)
    res.json(createSuccessResponse(null, 'Employee document deleted successfully.'))
  } catch (err) {
    next(err)
  }
}

// ─── Expenses & Claims ────────────────────────────────────────────────────────
export async function listExpenses(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    if (!user) throw new ForbiddenError('Authentication required.')
    const { employeeId, status, category, relatedModule, startDate, endDate, search } = req.query as Record<string, string | undefined>
    const data = await hrService.getExpenseClaims(
      companyId,
      getExpenseBranchScope(user, companyId, branchId),
      { employeeId, status, category, relatedModule, startDate, endDate, search },
    )
    res.json(createSuccessResponse(data, 'Expense claims retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function listRelatedReferences(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const module = String(req.query.module || 'SALES')
    const search = req.query.search as string | undefined
    const data = await hrService.getRelatedReferences(companyId, branchId, module, search)
    res.json(createSuccessResponse(data, 'Related references retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function getExpenseReport(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const user = res.locals.authenticatedUser as AuthenticatedUser
    const filters = expenseReportQuerySchema.parse(req.query)
    const data = await hrService.getExpenseReport(companyId, getExpenseBranchScope(user, companyId, branchId), filters)
    res.json(createSuccessResponse(data, 'Expense report retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function createExpenseClaim(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId, userId } = getAuthContext(req, res)
    // Parse items if sent as JSON string in multipart form
    let body = { ...req.body }
    if (typeof body.items === 'string') {
      try { body.items = JSON.parse(body.items) } catch {}
    }
    const validated = createExpenseClaimSchema.parse(body)
    const receiptUrl = req.file ? `/uploads/expense-receipts/${path.basename(req.file.path)}` : validated.receiptUrl
    const data = await hrService.createExpenseClaim(companyId, branchId, { ...validated, receiptUrl }, userId)
    res.status(201).json(createSuccessResponse(data, 'Expense claim submitted successfully.'))
  } catch (err) {
    try { if (req.file?.path && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path) } catch {}
    next(err)
  }
}

export async function getExpenseClaim(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const user = res.locals.authenticatedUser as AuthenticatedUser
    const claim = await hrService.getExpenseClaim(companyId, req.params.id as string)
    assertCanViewExpense(user, companyId, claim.branchId)
    res.json(createSuccessResponse(claim, 'Expense claim details retrieved.'))
  } catch (err) { next(err) }
}

export async function getExpenseReceipt(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const user = res.locals.authenticatedUser as AuthenticatedUser
    const claim = await hrService.getExpenseClaim(companyId, req.params.id as string)
    assertCanViewExpense(user, companyId, claim.branchId)
    const receiptUrl = claim.receiptUrl || ''
    if (!receiptUrl.startsWith('/uploads/expense-receipts/')) throw new NotFoundError('Uploaded receipt not found.')
    const receiptRoot = path.resolve(process.cwd(), 'uploads', 'expense-receipts')
    const receiptPath = path.resolve(process.cwd(), receiptUrl.replace(/^\//, ''))
    if (!receiptPath.startsWith(`${receiptRoot}${path.sep}`) || !fs.existsSync(receiptPath)) throw new NotFoundError('Uploaded receipt not found.')
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('Content-Disposition', `inline; filename="${path.basename(receiptPath)}"`)
    res.sendFile(receiptPath)
  } catch (err) { next(err) }
}

export async function approveExpenseClaim(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, userId } = getAuthContext(req, res)
    const user = res.locals.authenticatedUser as AuthenticatedUser
    const id = req.params.id as string
    const options = req.body && Object.keys(req.body).length > 0 ? approveExpenseClaimSchema.parse(req.body) : undefined
    const claim = await hrService.getExpenseClaim(companyId, id)
    assertCanDecideExpense(user, companyId, claim.branchId)
    const actorEmployee = await resolveCurrentEmployee(companyId, user)
    const data = await hrService.approveExpenseClaim(companyId, id, actorEmployee?.id || '', userId, options)
    res.json(createSuccessResponse(data, 'Expense claim approved.'))
  } catch (err) {
    next(err)
  }
}

export async function rejectExpenseClaim(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, userId } = getAuthContext(req, res)
    const user = res.locals.authenticatedUser as AuthenticatedUser
    const id = req.params.id as string
    const { rejectionReason } = rejectExpenseClaimSchema.parse(req.body)
    const claim = await hrService.getExpenseClaim(companyId, id)
    assertCanDecideExpense(user, companyId, claim.branchId)
    const data = await hrService.rejectExpenseClaim(companyId, id, rejectionReason, userId)
    res.json(createSuccessResponse(data, 'Expense claim rejected.'))
  } catch (err) {
    next(err)
  }
}

export async function requestCorrectionExpenseClaim(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, userId } = getAuthContext(req, res)
    const user = res.locals.authenticatedUser as AuthenticatedUser
    const id = req.params.id as string
    const { correctionReason } = requestCorrectionSchema.parse(req.body)
    const claim = await hrService.getExpenseClaim(companyId, id)
    assertCanDecideExpense(user, companyId, claim.branchId)
    const data = await hrService.requestCorrectionExpenseClaim(companyId, id, correctionReason, userId)
    res.json(createSuccessResponse(data, 'Correction requested for expense claim.'))
  } catch (err) {
    next(err)
  }
}

export async function resubmitExpenseClaim(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, userId } = getAuthContext(req, res)
    const id = req.params.id as string
    const claim = await hrService.getExpenseClaim(companyId, id)
    const receiptUrl = req.file ? `/uploads/expense-receipts/${path.basename(req.file.path)}` : undefined
    const data = await hrService.resubmitExpenseClaim(companyId, id, { ...req.body, ...(receiptUrl ? { receiptUrl } : {}) }, userId)
    res.json(createSuccessResponse(data, 'Expense claim resubmitted successfully.'))
  } catch (err) {
    try { if (req.file?.path && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path) } catch {}
    next(err)
  }
}

export async function reimburseExpenseClaim(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, userId } = getAuthContext(req, res)
    const user = res.locals.authenticatedUser as AuthenticatedUser
    const id = req.params.id as string
    const { paymentDate, paymentMethod, paymentReference, amount, payingAccountId } = reimburseExpenseClaimSchema.parse(req.body)
    const claim = await hrService.getExpenseClaim(companyId, id)
    assertCanReimburseExpense(user, companyId, claim.branchId)
    const data = await hrService.reimburseExpenseClaim(
      companyId,
      id,
      userId,
      paymentDate,
      paymentMethod,
      paymentReference,
      amount,
      payingAccountId,
    )
    res.json(createSuccessResponse(data, 'Expense claim reimbursed successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function reverseExpenseReimbursement(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, userId } = getAuthContext(req, res)
    const user = res.locals.authenticatedUser as AuthenticatedUser
    const id = req.params.id as string
    const { reason } = reverseReimbursementSchema.parse(req.body)
    const claim = await hrService.getExpenseClaim(companyId, id)
    assertCanReimburseExpense(user, companyId, claim.branchId)
    const data = await hrService.reverseExpenseReimbursement(companyId, id, reason, userId)
    res.json(createSuccessResponse(data, 'Expense reimbursement reversed successfully.'))
  } catch (err) {
    next(err)
  }
}

// ─── Recruitment ──────────────────────────────────────────────────────────────
export async function listRecruitmentJobs(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const status = req.query.status as string | undefined
    const data = await hrService.getRecruitmentJobs(companyId, branchId, status)
    res.json(createSuccessResponse(data, 'Recruitment jobs retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function getRecruitmentJob(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await hrService.getRecruitmentJobById(companyId, id)
    res.json(createSuccessResponse(data, 'Job requisition retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function getPublicJobDetails(req: Request, res: Response, next: NextFunction) {
  try {
    const id = req.params.id as string
    const data = await hrService.getPublicJobDetails(id)
    res.json(createSuccessResponse(data, 'Job opening details retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function listPublicJobs(req: Request, res: Response, next: NextFunction) {
  try {
    const companyId = typeof req.query.companyId === 'string' ? req.query.companyId : undefined
    const data = await hrService.getPublicJobs(companyId)
    res.json(createSuccessResponse(data, 'Public job openings retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function createRecruitmentJob(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId, userId } = getAuthContext(req, res)
    const validated = createRecruitmentJobSchema.parse(req.body)
    const data = await hrService.createRecruitmentJob(companyId, branchId, validated, userId)
    res.status(201).json(createSuccessResponse(data, 'Job requisition created successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function updateRecruitmentJob(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const id = req.params.id as string
    const validated = updateRecruitmentJobSchema.parse(req.body)
    const data = await hrService.updateRecruitmentJob(companyId, id, validated)
    res.json(createSuccessResponse(data, 'Job requisition updated successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function closeRecruitmentJob(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await hrService.closeRecruitmentJob(companyId, id)
    res.json(createSuccessResponse(data, 'Job requisition closed successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function listJobCandidates(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const { jobId, stage, source, search } = req.query as Record<string, string | undefined>
    const data = await hrService.getJobCandidates(companyId, { jobId, stage, source, search })
    res.json(createSuccessResponse(data, 'Job candidates retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function getJobCandidate(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await hrService.getJobCandidateById(companyId, id)
    res.json(createSuccessResponse(data, 'Job candidate retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function createJobCandidate(req: Request, res: Response, next: NextFunction) {
  try {
    let companyId = ''
    let userId = 'HR_USER'
    if (res.locals.authenticatedUser) {
      const auth = getAuthContext(req, res)
      companyId = auth.companyId
      userId = auth.userId || 'HR_USER'
    } else {
      companyId =
        (typeof req.query.companyId === 'string' && req.query.companyId.trim()) ||
        (typeof req.body?.companyId === 'string' && req.body.companyId.trim()) ||
        ''
      userId = 'ONLINE_APPLICANT'
    }

    if (!companyId && req.body?.jobId) {
      const job = await prisma.recruitmentJob.findUnique({ where: { id: req.body.jobId } })
      if (job) companyId = job.companyId
    }

    if (!companyId) {
      throw new ForbiddenError('No authorized company found for candidate registration.')
    }

    let fileMetadata: { fileName: string; filePath: string; mimeType: string; fileSize: number } | undefined
    if (req.file) {
      const validation = validateResumeContent(req.file.buffer, req.file.originalname, req.file.mimetype)
      if (!validation.valid) {
        throw new BadRequestError(validation.error || 'Invalid resume file.')
      }
      const saved = saveResumeBuffer(req.file.buffer, req.file.originalname)
      fileMetadata = {
        fileName: saved.originalName,
        filePath: saved.relativePath,
        mimeType: validation.mimeType,
        fileSize: saved.size,
      }
    }

    const payload = {
      ...req.body,
      source: req.body?.source || (res.locals.authenticatedUser ? 'WALK_IN' : 'ONLINE'),
      ...(fileMetadata
        ? {
            resumeFileName: fileMetadata.fileName,
            resumeFilePath: fileMetadata.filePath,
            resumeMimeType: fileMetadata.mimeType,
            resumeFileSize: fileMetadata.fileSize,
            resumeUploadedBy: userId,
          }
        : {}),
    }

    const validated = createJobCandidateSchema.parse(payload)
    const data = await hrService.createJobCandidate(companyId, validated, userId)
    res.status(201).json(createSuccessResponse(data, 'Applicant added successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function updateCandidateStage(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, userId } = getAuthContext(req, res)
    const id = req.params.id as string
    const { stage, rating, interviewNotes, rejectionReason } = updateCandidateStageSchema.parse(req.body)
    const data = await hrService.updateCandidateStage(
      companyId,
      id,
      stage,
      interviewNotes,
      rating,
      rejectionReason,
      userId || 'HR_USER'
    )
    res.json(createSuccessResponse(data, 'Candidate stage updated.'))
  } catch (err) {
    next(err)
  }
}

export async function scheduleCandidateInterview(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, userId } = getAuthContext(req, res)
    const id = req.params.id as string
    const validated = scheduleInterviewSchema.parse(req.body)
    const data = await hrService.scheduleCandidateInterview(companyId, id, validated, userId || 'HR_USER')
    res.json(createSuccessResponse(data, 'Interview scheduled successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function recordInterviewFeedback(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, userId } = getAuthContext(req, res)
    const id = req.params.id as string
    const validated = interviewFeedbackSchema.parse(req.body)
    const data = await hrService.recordInterviewFeedback(companyId, id, validated, userId || 'HR_USER')
    res.json(createSuccessResponse(data, 'Interview feedback recorded.'))
  } catch (err) {
    next(err)
  }
}

export async function rejectCandidate(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, userId } = getAuthContext(req, res)
    const id = req.params.id as string
    const validated = rejectCandidateSchema.parse(req.body)
    const data = await hrService.rejectCandidate(companyId, id, validated, userId || 'HR_USER')
    res.json(createSuccessResponse(data, 'Candidate marked as rejected.'))
  } catch (err) {
    next(err)
  }
}

export async function hireCandidate(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, userId } = getAuthContext(req, res)
    const id = req.params.id as string
    const validated = hireCandidateSchema.parse(req.body)
    const data = await hrService.hireCandidate(companyId, id, validated, userId || 'HR_USER')
    res.status(200).json(createSuccessResponse(data, 'Candidate onboarding initiated successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function uploadCandidateResume(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, userId, branchId } = getAuthContext(req, res)
    const id = req.params.id as string
    if (!req.file) {
      throw new BadRequestError('Resume file is required. Please provide a file in the "resume" field.')
    }
    const validation = validateResumeContent(req.file.buffer, req.file.originalname, req.file.mimetype)
    if (!validation.valid) {
      throw new BadRequestError(validation.error || 'Invalid resume file.')
    }
    const saved = saveResumeBuffer(req.file.buffer, req.file.originalname)
    const data = await hrService.uploadCandidateResume(
      companyId,
      id,
      {
        fileName: saved.originalName,
        filePath: saved.relativePath,
        mimeType: validation.mimeType,
        fileSize: saved.size,
      },
      userId || 'HR_USER',
      branchId
    )
    res.json(createSuccessResponse(data, 'Resume uploaded successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function downloadCandidateResume(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const id = req.params.id as string
    const resume = await hrService.getCandidateResume(companyId, id, branchId)
    const safeName = (resume.fileName || 'resume').replace(/["\r\n]/g, '')
    const stats = fs.statSync(resume.absolutePath)
    res.setHeader('Content-Type', resume.mimeType)
    res.setHeader('Content-Length', stats.size)
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`)
    fs.createReadStream(resume.absolutePath).pipe(res)
  } catch (err) {
    next(err)
  }
}

export async function previewCandidateResume(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const id = req.params.id as string
    const resume = await hrService.getCandidateResume(companyId, id, branchId)
    if (resume.mimeType !== 'application/pdf') {
      throw new BadRequestError('Inline preview is only supported for PDF documents. Please use Download Resume instead.')
    }
    const safeName = (resume.fileName || 'resume.pdf').replace(/["\r\n]/g, '')
    const stats = fs.statSync(resume.absolutePath)
    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Length', stats.size)
    res.setHeader('Content-Disposition', `inline; filename="${safeName}"`)
    fs.createReadStream(resume.absolutePath).pipe(res)
  } catch (err) {
    next(err)
  }
}

export async function deleteCandidateResume(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, userId, branchId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await hrService.deleteCandidateResume(companyId, id, userId || 'HR_USER', branchId)
    res.json(createSuccessResponse(data, 'Resume deleted successfully.'))
  } catch (err) {
    next(err)
  }
}

// ─── Performance ──────────────────────────────────────────────────────────────
export async function listPerformanceReviews(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const rawYear = req.query.reviewYear || req.query.year
    const reviewYear =
      rawYear && rawYear !== 'undefined' && rawYear !== 'null' && !isNaN(Number(rawYear))
        ? parseInt(rawYear as string, 10)
        : undefined
    const rawEmp = req.query.employeeId
    const employeeId =
      rawEmp && rawEmp !== 'undefined' && rawEmp !== 'null' && rawEmp !== 'ALL' && rawEmp !== '__all__'
        ? (rawEmp as string).trim()
        : undefined
    const rawPeriod = req.query.reviewPeriod
    const reviewPeriod =
      rawPeriod && rawPeriod !== 'undefined' && rawPeriod !== 'null' && rawPeriod !== 'ALL' && rawPeriod !== '__all__'
        ? (rawPeriod as string).trim()
        : undefined
    const data = await hrService.getPerformanceReviews(companyId, { reviewYear, employeeId, reviewPeriod })
    res.json(createSuccessResponse(data, 'Performance reviews retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function createPerformanceReview(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const user = res.locals.authenticatedUser as AuthenticatedUser | undefined
    const validated = createPerformanceReviewSchema.parse(req.body)

    let reviewerId: string | null = null
    if (validated.reviewerId) {
      reviewerId = validated.reviewerId
    } else {
      const currentEmployee = await resolveCurrentEmployee(companyId, user)
      reviewerId = currentEmployee?.id || null
    }

    const data = await hrService.createPerformanceReview(companyId, {
      ...validated,
      reviewerId,
    })
    res.status(201).json(createSuccessResponse(data, 'Performance review submitted successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function deletePerformanceReview(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await hrService.deletePerformanceReview(companyId, id)
    res.json(createSuccessResponse(data, 'Performance review deleted successfully.'))
  } catch (err) {
    next(err)
  }
}

// ─── Training ─────────────────────────────────────────────────────────────────
export async function listTrainingPrograms(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const { category, status } = req.query as Record<string, string | undefined>
    const data = await hrService.getTrainingPrograms(companyId, { category, status, branchId })
    res.json(createSuccessResponse(data, 'Training programs retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function getTrainingProgram(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await hrService.getTrainingProgramById(companyId, id, branchId)
    res.json(createSuccessResponse(data, 'Training program retrieved.'))
  } catch (err) {
    next(err)
  }
}

export async function createTrainingProgram(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const validated = createTrainingProgramSchema.parse(req.body)
    const data = await hrService.createTrainingProgram(companyId, { ...validated, branchId: branchId ?? validated.branchId })
    res.status(201).json(createSuccessResponse(data, 'Training program created successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function updateTrainingProgram(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const validated = updateTrainingProgramSchema.parse(req.body)
    const data = await hrService.updateTrainingProgram(companyId, req.params.id as string, validated, branchId)
    res.json(createSuccessResponse(data, 'Training program updated.'))
  } catch (err) { next(err) }
}

export async function deleteTrainingProgram(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const id = req.params.id as string
    const data = await hrService.deleteTrainingProgram(companyId, id, branchId)
    res.json(createSuccessResponse(data, 'Training program deleted successfully.'))
  } catch (err) {
    next(err)
  }
}

export async function enrollParticipant(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const id = req.params.id as string
    const { employeeId } = enrollTrainingParticipantSchema.parse(req.body)
    const data = await hrService.enrollParticipant(companyId, id, employeeId, branchId)
    res.status(201).json(createSuccessResponse(data, 'Employee enrolled in training program.'))
  } catch (err) {
    next(err)
  }
}

export async function updateParticipantStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const id = req.params.id as string
    const employeeId = req.params.employeeId as string
    const validated = updateTrainingParticipantSchema.parse(req.body)
    const data = await hrService.updateParticipantStatus(id, employeeId, validated, companyId, branchId)
    res.json(createSuccessResponse(data, 'Participant progress updated.'))
  } catch (err) {
    next(err)
  }
}

export async function removeParticipant(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const id = req.params.id as string
    const employeeId = req.params.employeeId as string
    const data = await hrService.removeParticipant(companyId, id, employeeId, branchId)
    res.json(createSuccessResponse(data, 'Participant removed from training program.'))
  } catch (err) {
    next(err)
  }
}

export async function getEmployeeTrainingHistory(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const data = await hrService.getEmployeeTrainingHistory(companyId, req.params.employeeId as string, branchId)
    res.json(createSuccessResponse(data, 'Employee training history retrieved.'))
  } catch (err) { next(err) }
}

export async function recordTrainingAttendance(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const validated = trainingAttendanceSchema.parse(req.body)
    const data = await hrService.recordTrainingAttendance(companyId, req.params.id as string, validated.date, validated.records, branchId)
    res.json(createSuccessResponse(data, 'Training attendance saved.'))
  } catch (err) { next(err) }
}

export async function saveTrainingAssessment(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const validated = trainingAssessmentSchema.parse(req.body)
    const data = await hrService.saveTrainingAssessment(companyId, req.params.id as string, req.params.employeeId as string, validated, branchId)
    res.json(createSuccessResponse(data, 'Training assessment saved.'))
  } catch (err) { next(err) }
}

export async function uploadTrainingCertificate(req: Request, res: Response, next: NextFunction) {
  const file = req.file
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    if (!file) throw new BadRequestError('A PDF, PNG or JPEG certificate file is required.')
    const dates = trainingCertificateSchema.parse(req.body)
    const data = await hrService.saveTrainingCertificate(companyId, req.params.id as string, req.params.employeeId as string,
      { fileName: file.originalname, filePath: path.relative(process.cwd(), file.path), mimeType: file.mimetype }, dates, branchId)
    const { filePath: _filePath, ...safeData } = data
    res.status(201).json(createSuccessResponse(safeData, 'Training certificate uploaded.'))
  } catch (err) {
    if (file) fs.promises.unlink(file.path).catch(() => undefined)
    next(err)
  }
}

export async function downloadTrainingCertificate(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const certificate = await hrService.getTrainingCertificate(companyId, req.params.certificateId as string, branchId)
    const uploadRoot = path.resolve(process.cwd(), 'uploads', 'training-certificates')
    const fullPath = path.resolve(process.cwd(), certificate.filePath)
    if (!fullPath.startsWith(`${uploadRoot}${path.sep}`) || !fs.existsSync(fullPath)) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'Certificate file not found.', status: 404 })
      return
    }
    res.download(fullPath, path.basename(certificate.fileName))
  } catch (err) { next(err) }
}

export async function getTrainingReport(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const data = await hrService.getTrainingReport(companyId, {
      branchId,
      departmentId: typeof req.query.departmentId === 'string' ? req.query.departmentId : undefined,
      designationId: typeof req.query.designationId === 'string' ? req.query.designationId : undefined,
      programId: typeof req.query.programId === 'string' ? req.query.programId : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
      startDate: typeof req.query.startDate === 'string' ? req.query.startDate : undefined,
      endDate: typeof req.query.endDate === 'string' ? req.query.endDate : undefined,
    })
    res.json(createSuccessResponse(data, 'Training report generated.'))
  } catch (err) { next(err) }
}

// ─── Reports ──────────────────────────────────────────────────────────────────
export async function getReports(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyId, branchId } = getAuthContext(req, res)
    const reportType = req.params.type as string
    const data = await hrService.getReports(companyId, reportType, {
      ...(req.query as Record<string, string | undefined>),
      branchId,
    })
    res.json(createSuccessResponse(data, `Report ${reportType} generated.`))
  } catch (err) {
    next(err)
  }
}
