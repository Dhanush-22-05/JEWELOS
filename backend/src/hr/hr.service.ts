import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { HrRepository } from './hr.repository'
import { Prisma } from '@prisma/client'
import { BadRequestError, NotFoundError, ConflictError, ForbiddenError } from '../common/errors/app-error'
import { prisma } from '../lib/prisma'
import { deleteStoredResumeFile, getSafeResumePath } from './resume-storage'
import { accountingEngine } from '../accounting/accounting-engine.service'
import type {
  AttendanceFilters,
  RecordAttendanceDto,
  CreateLeaveRequestDto,
  ProcessPayrollDto,
  CreateShiftDto,
  AssignShiftDto,
  BatchAssignShiftsDto,
  CreateEmployeeDocumentDto,
  UpdateEmployeeDocumentDto,
  CreateExpenseClaimDto,
  ExpenseReportFilters,
  CreateRecruitmentJobDto,
  UpdateRecruitmentJobDto,
  CreateCandidateDto,
  ScheduleInterviewDto,
  InterviewFeedbackDto,
  RejectCandidateDto,
  HireCandidateDto,
  CreatePerformanceReviewDto,
  CreateTrainingProgramDto,
} from './hr.types'
import { OnboardingService } from '../onboarding/onboarding.service'

export class HrService {
  constructor(private readonly repo: HrRepository = new HrRepository()) {}

  // ─── Dashboard ──────────────────────────────────────────────────────────────
  async getDashboard(companyId: string, branchId?: string | undefined) {
    return this.repo.getDashboardMetrics(companyId, branchId)
  }

  // ─── Attendance ─────────────────────────────────────────────────────────────
  async getAttendance(
    companyId: string,
    branchId?: string | undefined,
    filters?: AttendanceFilters
  ) {
    const where: Prisma.AttendanceRecordWhereInput = {
      companyId,
      ...(branchId ? { branchId } : {}),
      ...(filters?.employeeId ? { employeeId: filters.employeeId } : {}),
      ...(filters?.status ? { status: filters.status } : {}),
      ...(filters?.source ? { source: filters.source } : {}),
    }

    if (filters?.date) {
      where.date = new Date(`${filters.date}T00:00:00.000Z`)
    } else if (filters?.startDate || filters?.endDate) {
      where.date = {
        ...(filters.startDate ? { gte: new Date(`${filters.startDate}T00:00:00.000Z`) } : {}),
        ...(filters.endDate ? { lte: new Date(`${filters.endDate}T23:59:59.999Z`) } : {}),
      }
    }

    if (filters?.departmentId || filters?.designationId || filters?.search) {
      where.employee = {
        ...(where.employee as Prisma.EmployeeWhereInput || {}),
        ...(filters.departmentId ? { departmentId: filters.departmentId } : {}),
        ...(filters.designationId ? { designationId: filters.designationId } : {}),
        ...(filters.search
          ? {
              name: {
                contains: filters.search.trim(),
                mode: 'insensitive',
              },
            }
          : {}),
      }
    }

    return this.repo.findAttendance(where)
  }

  async recordAttendance(companyId: string, branchId: string | undefined, dto: RecordAttendanceDto) {
    const employee = await prisma.employee.findFirst({
      where: {
        id: dto.employeeId,
        companyId,
        ...(branchId ? { branchId } : {}),
      },
    })
    if (!employee) {
      throw new NotFoundError('Employee not found or unauthorized for this tenant scope.')
    }

    const dateObj = new Date(`${dto.date}T00:00:00.000Z`)
    const checkInDate = dto.checkIn ? new Date(dto.checkIn) : null
    const checkOutDate = dto.checkOut ? new Date(dto.checkOut) : null

    let workHours = new Prisma.Decimal(dto.workHours ?? 0)
    if (!dto.workHours && checkInDate && checkOutDate) {
      const diffMs = checkOutDate.getTime() - checkInDate.getTime()
      if (diffMs > 0) {
        const hrs = (diffMs / (1000 * 60 * 60)).toFixed(2)
        workHours = new Prisma.Decimal(hrs)
      }
    }

    return this.repo.upsertAttendance({
      companyId,
      branchId: branchId ?? employee.branchId ?? null,
      employeeId: dto.employeeId,
      date: dateObj,
      checkIn: checkInDate,
      checkOut: checkOutDate,
      status: dto.status ?? 'PRESENT',
      workHours,
      overtimeHours: new Prisma.Decimal(dto.overtimeHours ?? 0),
      remarks: dto.remarks ?? null,
    })
  }

  // ─── Leave Management ───────────────────────────────────────────────────────
  async getLeaveRequests(
    companyId: string,
    branchId?: string | undefined,
    filters?: { employeeId?: string | undefined; status?: string | undefined; leaveType?: string | undefined }
  ) {
    const where: Prisma.LeaveRequestWhereInput = {
      companyId,
      ...(branchId ? { branchId } : {}),
      ...(filters?.employeeId ? { employeeId: filters.employeeId } : {}),
      ...(filters?.status ? { status: filters.status } : {}),
      ...(filters?.leaveType ? { leaveType: filters.leaveType } : {}),
    }
    return this.repo.findLeaveRequests(where)
  }

  async createLeaveRequest(companyId: string, branchId: string | undefined, dto: CreateLeaveRequestDto) {
    const start = new Date(`${dto.startDate}T00:00:00.000Z`)
    const end = new Date(`${dto.endDate}T00:00:00.000Z`)
    if (end < start) {
      throw new BadRequestError('Leave end date cannot be earlier than start date.')
    }

    return this.repo.createLeaveRequest({
      company: { connect: { id: companyId } },
      ...(branchId ? { branch: { connect: { id_companyId: { id: branchId, companyId } } } } : {}),
      employee: { connect: { id: dto.employeeId } },
      leaveType: dto.leaveType,
      startDate: start,
      endDate: end,
      totalDays: new Prisma.Decimal(dto.totalDays),
      reason: dto.reason,
      status: 'PENDING',
    })
  }

  async approveLeaveRequest(companyId: string, id: string, approvedById: string) {
    const leave = await this.repo.findLeaveRequestById(id, companyId)
    if (!leave) throw new NotFoundError('Leave request not found.')
    if (leave.status !== 'PENDING') {
      throw new BadRequestError(`Cannot approve leave request in ${leave.status} status.`)
    }

    // Deduct from LeaveBalance if exists
    const year = leave.startDate.getFullYear()
    const balance = await this.repo.findLeaveBalance(leave.employeeId, year, leave.leaveType)
    if (balance) {
      const used = balance.usedDays.plus(leave.totalDays)
      const avail = balance.allocatedDays.minus(used)
      await this.repo.upsertLeaveBalance({
        companyId,
        employeeId: leave.employeeId,
        year,
        leaveType: leave.leaveType,
        allocatedDays: balance.allocatedDays,
        usedDays: used,
        balanceDays: avail,
      })
    }

    const approverEmployee = approvedById ? await this.repo.findEmployeeById(approvedById) : null

    return this.repo.updateLeaveRequest(id, {
      status: 'APPROVED',
      ...(approverEmployee ? { approvedBy: { connect: { id: approverEmployee.id } } } : {}),
      approvedAt: new Date(),
    })
  }

  async rejectLeaveRequest(companyId: string, id: string, rejectionReason: string) {
    const leave = await this.repo.findLeaveRequestById(id, companyId)
    if (!leave) throw new NotFoundError('Leave request not found.')
    if (leave.status !== 'PENDING') {
      throw new BadRequestError(`Cannot reject leave request in ${leave.status} status.`)
    }

    return this.repo.updateLeaveRequest(id, {
      status: 'REJECTED',
      rejectionReason,
    })
  }

  async cancelLeaveRequest(companyId: string, id: string) {
    const leave = await this.repo.findLeaveRequestById(id, companyId)
    if (!leave) throw new NotFoundError('Leave request not found.')
    if (leave.status === 'CANCELLED') {
      throw new BadRequestError('Leave request is already cancelled.')
    }

    // If previously approved, reverse the deducted balance
    if (leave.status === 'APPROVED') {
      const year = leave.startDate.getFullYear()
      const balance = await this.repo.findLeaveBalance(leave.employeeId, year, leave.leaveType)
      if (balance) {
        const used = balance.usedDays.minus(leave.totalDays)
        const avail = balance.allocatedDays.minus(used)
        await this.repo.upsertLeaveBalance({
          companyId,
          employeeId: leave.employeeId,
          year,
          leaveType: leave.leaveType,
          allocatedDays: balance.allocatedDays,
          usedDays: used,
          balanceDays: avail,
        })
      }
    }

    return this.repo.updateLeaveRequest(id, {
      status: 'CANCELLED',
    })
  }

  async getLeaveBalances(employeeId: string, year: number) {
    return this.repo.findLeaveBalances(employeeId, year)
  }

  async setLeaveBalance(companyId: string, data: { employeeId: string; year: number; leaveType: string; allocatedDays: number }) {
    const allocated = new Prisma.Decimal(data.allocatedDays)
    const existing = await this.repo.findLeaveBalance(data.employeeId, data.year, data.leaveType)
    const used = existing ? existing.usedDays : new Prisma.Decimal(0)
    const balance = allocated.minus(used)

    return this.repo.upsertLeaveBalance({
      companyId,
      employeeId: data.employeeId,
      year: data.year,
      leaveType: data.leaveType,
      allocatedDays: allocated,
      usedDays: used,
      balanceDays: balance,
    })
  }

  // ─── Payroll ────────────────────────────────────────────────────────────────
  async getPayrollRecords(
    companyId: string,
    branchId?: string | undefined,
    filters?: { month?: number | undefined; year?: number | undefined; status?: string | undefined; employeeId?: string | undefined }
  ) {
    const where: Prisma.PayrollRecordWhereInput = {
      companyId,
      ...(branchId ? { branchId } : {}),
      ...(filters?.month ? { month: filters.month } : {}),
      ...(filters?.year ? { year: filters.year } : {}),
      ...(filters?.status ? { status: filters.status } : {}),
      ...(filters?.employeeId ? { employeeId: filters.employeeId } : {}),
    }
    return this.repo.findPayrollRecords(where)
  }

  async processPayroll(companyId: string, branchId: string | undefined, dto: ProcessPayrollDto) {
    const employee = typeof this.repo.findEmployeeById === 'function' ? await this.repo.findEmployeeById(dto.employeeId) : null
    if (employee && employee.employmentType === 'CONTRACT_WORKER') {
      throw new BadRequestError('Contract workers must be settled through Contract Settlement, not permanent employee monthly payroll.')
    }

    const basic = new Prisma.Decimal(dto.basicSalary.toString())
    const allowances = new Prisma.Decimal((dto.allowances ?? 0).toString())
    const overtime = new Prisma.Decimal((dto.overtimePay ?? 0).toString())
    const incentives = new Prisma.Decimal((dto.incentives ?? 0).toString())

    const gross = basic.plus(allowances).plus(overtime).plus(incentives)

    const pf = new Prisma.Decimal((dto.pfDeduction ?? 0).toString())
    const esi = new Prisma.Decimal((dto.esiDeduction ?? 0).toString())
    const tax = new Prisma.Decimal((dto.taxDeduction ?? 0).toString())
    const advances = new Prisma.Decimal((dto.advances ?? 0).toString())
    const otherDeductions = new Prisma.Decimal((dto.otherDeductions ?? 0).toString())

    const totalDeductions = pf.plus(esi).plus(tax).plus(advances).plus(otherDeductions)
    const netSalary = gross.minus(totalDeductions)

    return this.repo.upsertPayrollRecord({
      companyId,
      branchId: branchId ?? null,
      employeeId: dto.employeeId,
      month: dto.month,
      year: dto.year,
      basicSalary: basic,
      allowances,
      overtimePay: overtime,
      incentives,
      grossSalary: gross,
      pfDeduction: pf,
      esiDeduction: esi,
      taxDeduction: tax,
      advances,
      otherDeductions,
      totalDeductions,
      netSalary,
      status: 'PROCESSED',
      remarks: dto.remarks ?? null,
    })
  }

  async approvePayroll(companyId: string, id: string) {
    const record = await this.repo.findPayrollRecordById(id, companyId)
    if (!record) throw new NotFoundError('Payroll record not found.')
    return this.repo.updatePayrollRecord(id, { status: 'APPROVED' })
  }

  async markPayrollPaid(companyId: string, id: string, data: { paymentDate?: string | undefined; paymentMethod: string; paymentRef?: string | undefined }) {
    const record = await this.repo.findPayrollRecordById(id, companyId)
    if (!record) throw new NotFoundError('Payroll record not found.')

    return this.repo.updatePayrollRecord(id, {
      status: 'PAID',
      paymentStatus: 'PAID',
      paymentDate: data.paymentDate ? new Date(data.paymentDate) : new Date(),
      paymentMethod: data.paymentMethod,
      paymentRef: data.paymentRef ?? null,
    })
  }

  // ─── Shifts ─────────────────────────────────────────────────────────────────
  async getShifts(companyId: string, branchId?: string | undefined) {
    return this.repo.findShifts({ companyId, ...(branchId ? { branchId } : {}) })
  }

  async createShift(companyId: string, branchId: string | undefined, dto: CreateShiftDto) {
    return this.repo.createShift({
      company: { connect: { id: companyId } },
      ...(branchId ? { branch: { connect: { id_companyId: { id: branchId, companyId } } } } : {}),
      name: dto.name.trim(),
      startTime: dto.startTime,
      endTime: dto.endTime,
      graceMinutes: dto.graceMinutes ?? 15,
      status: 'ACTIVE',
    })
  }

  async assignShift(companyId: string, branchId: string | undefined, dto: AssignShiftDto) {
    const effectiveFromDate = new Date(`${dto.effectiveFrom}T00:00:00.000Z`)
    const effectiveToDate = dto.effectiveTo ? new Date(`${dto.effectiveTo}T00:00:00.000Z`) : null

    return this.repo.createEmployeeShift({
      company: { connect: { id: companyId } },
      ...(branchId ? { branch: { connect: { id_companyId: { id: branchId, companyId } } } } : {}),
      employee: { connect: { id: dto.employeeId } },
      shiftMaster: { connect: { id: dto.shiftId } },
      effectiveFrom: effectiveFromDate,
      effectiveTo: effectiveToDate,
    })
  }

  async batchAssignShifts(companyId: string, branchId: string | undefined, dto: BatchAssignShiftsDto) {
    const effectiveFromDate = new Date(`${dto.effectiveFrom}T00:00:00.000Z`)
    const effectiveToDate = dto.effectiveTo ? new Date(`${dto.effectiveTo}T00:00:00.000Z`) : null

    const results = await Promise.all(
      dto.allocations.map((alloc) =>
        this.repo.upsertEmployeeShiftAllocation({
          companyId,
          branchId,
          employeeId: alloc.employeeId,
          shiftId: alloc.shiftId,
          effectiveFrom: effectiveFromDate,
          effectiveTo: effectiveToDate,
        })
      )
    )
    return results
  }

  async getEmployeeShifts(companyId: string, filters?: { employeeId?: string | undefined; shiftId?: string | undefined }) {
    return this.repo.findEmployeeShifts({
      companyId,
      ...(filters?.employeeId ? { employeeId: filters.employeeId } : {}),
      ...(filters?.shiftId ? { shiftId: filters.shiftId } : {}),
    })
  }

  // ─── Employee Documents ─────────────────────────────────────────────────────
  async getEmployeeDocuments(
    companyId: string,
    employeeId?: string | undefined,
    documentType?: string | undefined,
    options?: { source?: string | undefined; status?: string | undefined; search?: string | undefined; branchId?: string | undefined },
  ) {
    const source = (options?.source || 'all').toLowerCase()
    const statusFilter = options?.status ? options.status.toUpperCase() : 'ALL'
    const search = options?.search ? options.search.trim().toLowerCase() : ''
    const docTypeFilter = documentType && documentType !== 'ALL' ? documentType.toUpperCase() : null

    const records: any[] = []

    // 1. Direct EmployeeDocumentRecord repository items
    if (source !== 'onboarding') {
      const empDocs = await this.repo.findEmployeeDocuments({
        companyId,
        ...(employeeId ? { employeeId } : {}),
        ...(options?.branchId ? { employee: { branchId: options.branchId } } : {}),
      })

      for (const d of empDocs) {
        records.push({
          id: d.id,
          companyId: d.companyId,
          source: 'EMPLOYEE',
          sourceLabel: 'Employee Record',
          employeeId: d.employeeId,
          employeeName: d.employee?.name || d.employeeId,
          employee: d.employee,
          documentType: d.documentType,
          documentNumber: d.documentNumber,
          documentName: d.documentName,
          fileUrl: `/api/v1/hr/documents/${d.id}/file`,
          rawFileUrl: d.fileUrl,
          verified: d.verified,
          status: d.verified ? 'VERIFIED' : 'PENDING',
          verifiedAt: d.verifiedAt,
          verifiedById: d.verifiedById,
          expiryDate: d.expiryDate,
          createdAt: d.createdAt,
          updatedAt: d.updatedAt,
        })
      }
    }

    // 2. Onboarding Collected KYC Documents
    if (source !== 'repository') {
      const onbDocs = await this.repo.findOnboardingDocumentsForCompany(companyId, {
        employeeId,
        isLatest: true,
        branchId: options?.branchId,
      })

      for (const od of onbDocs) {
        const isVerified = od.status === 'APPROVED' || od.status === 'VERIFIED'
        const normalizedStatus = isVerified ? 'VERIFIED' : od.status === 'REJECTED' ? 'REJECTED' : 'PENDING'

        records.push({
          id: od.id,
          companyId,
          source: 'ONBOARDING',
          sourceLabel: 'Onboarding KYC',
          onboardingId: od.onboardingId,
          employeeId: od.onboarding?.employeeId || null,
          employeeName: od.onboarding?.name || 'Onboarding Candidate',
          employee: {
            id: od.onboarding?.employeeId || od.onboardingId,
            name: od.onboarding?.name || 'Onboarding Candidate',
            email: od.onboarding?.email,
            department: od.onboarding?.department ? { name: od.onboarding.department.name } : null,
            designation: od.onboarding?.designation ? { name: od.onboarding.designation.name } : null,
            branch: od.onboarding?.employee?.branch ? { name: od.onboarding.employee.branch.name } : null,
          },
          documentType: od.documentType,
          documentNumber: null,
          documentName: od.fileName,
          fileUrl: `/api/v1/employees/onboarding/${od.onboardingId}/documents/${od.id}/file`,
          verified: isVerified,
          status: normalizedStatus,
          rejectionReason: od.rejectionReason,
          mimeType: od.mimeType,
          fileSize: od.fileSize,
          expiryDate: null,
          verifiedAt: od.verifiedAt,
          verifiedById: od.verifiedById,
          createdAt: od.createdAt,
          updatedAt: od.updatedAt,
        })
      }
    }

    // 3. Apply Filters
    let filtered = records

    if (docTypeFilter) {
      filtered = filtered.filter(item => {
        const t = (item.documentType || '').toUpperCase()
        if (docTypeFilter === 'AADHAAR') {
          return t === 'AADHAAR' || t.startsWith('AADHAAR_')
        }
        if (docTypeFilter === 'PAN') {
          return t === 'PAN' || t.startsWith('PAN_')
        }
        if (docTypeFilter === 'BANK_PROOF') {
          return t === 'BANK_BOOK' || t.includes('BANK')
        }
        if (docTypeFilter === 'PHOTO') {
          return t === 'PASSPORT_PHOTO' || t.includes('PHOTO')
        }
        return t === docTypeFilter
      })
    }

    if (statusFilter && statusFilter !== 'ALL') {
      if (statusFilter === 'VERIFIED') {
        filtered = filtered.filter(item => item.verified === true || item.status === 'VERIFIED')
      } else if (statusFilter === 'PENDING') {
        filtered = filtered.filter(item => !item.verified && item.status !== 'REJECTED')
      } else if (statusFilter === 'REJECTED') {
        filtered = filtered.filter(item => item.status === 'REJECTED')
      }
    }

    if (search) {
      filtered = filtered.filter(item => {
        const empName = (item.employeeName || '').toLowerCase()
        const docName = (item.documentName || '').toLowerCase()
        const docNum = (item.documentNumber || '').toLowerCase()
        const docType = (item.documentType || '').toLowerCase()
        return empName.includes(search) || docName.includes(search) || docNum.includes(search) || docType.includes(search)
      })
    }

    filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    return filtered
  }

  async getEmployeeDocumentById(companyId: string, id: string) {
    return this.repo.findEmployeeDocumentById(id, companyId)
  }

  async createEmployeeDocument(companyId: string, dto: CreateEmployeeDocumentDto) {
    const expiry = dto.expiryDate ? new Date(`${dto.expiryDate}T00:00:00.000Z`) : null
    return this.repo.createEmployeeDocument({
      company: { connect: { id: companyId } },
      employee: { connect: { id: dto.employeeId } },
      documentType: dto.documentType,
      documentNumber: dto.documentNumber ?? null,
      documentName: dto.documentName,
      fileUrl: dto.fileUrl,
      expiryDate: expiry,
      verified: false,
    })
  }

  async verifyEmployeeDocument(companyId: string, id: string, verifiedById: string) {
    const doc = await this.repo.findEmployeeDocumentById(id, companyId)
    if (doc) {
      return this.repo.updateEmployeeDocument(id, {
        verified: true,
        verifiedById,
        verifiedAt: new Date(),
      })
    }
    const onbDoc = await prisma.onboardingDocument.findUnique({
      where: { id },
      include: { onboarding: { select: { companyId: true } } },
    })
    if (onbDoc && onbDoc.onboarding.companyId === companyId) {
      return prisma.onboardingDocument.update({
        where: { id },
        data: {
          status: 'APPROVED',
          verifiedAt: new Date(),
          verifiedById,
        },
      })
    }
    throw new NotFoundError('Document record not found.')
  }

  async updateEmployeeDocument(companyId: string, id: string, dto: UpdateEmployeeDocumentDto) {
    const doc = await this.repo.findEmployeeDocumentById(id, companyId)
    if (!doc) throw new NotFoundError('Employee document record not found.')
    const expiry = dto.expiryDate ? new Date(`${dto.expiryDate}T00:00:00.000Z`) : dto.expiryDate === null ? null : undefined
    return this.repo.updateEmployeeDocument(id, {
      ...(dto.documentType ? { documentType: dto.documentType } : {}),
      ...(dto.documentName ? { documentName: dto.documentName } : {}),
      ...(dto.documentNumber !== undefined ? { documentNumber: dto.documentNumber } : {}),
      ...(dto.fileUrl ? { fileUrl: dto.fileUrl } : {}),
      ...(expiry !== undefined ? { expiryDate: expiry } : {}),
    })
  }

  async deleteEmployeeDocument(companyId: string, id: string) {
    const doc = await this.repo.findEmployeeDocumentById(id, companyId)
    if (doc) {
      if (doc.fileUrl && doc.fileUrl.startsWith('/uploads/employee-documents/')) {
        const fullPath = path.resolve(process.cwd(), doc.fileUrl.replace(/^\//, ''))
        try {
          if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath)
        } catch {}
      }
      return this.repo.deleteEmployeeDocument(id, companyId)
    }

    const onbDoc = await prisma.onboardingDocument.findUnique({
      where: { id },
      include: { onboarding: { select: { companyId: true } } },
    })
    if (onbDoc && onbDoc.onboarding.companyId === companyId) {
      if (onbDoc.filePath) {
        const fullPath = path.resolve(process.cwd(), onbDoc.filePath.replace(/^\//, ''))
        try {
          if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath)
        } catch {}
      }
      return prisma.onboardingDocument.delete({ where: { id } })
    }

    throw new NotFoundError('Document record not found.')
  }

  // ─── Expenses & Claims ──────────────────────────────────────────────────────
  async getExpenseClaims(
    companyId: string,
    branchId?: string | null,
    filters?: {
      employeeId?: string | undefined
      status?: string | undefined
      category?: string | undefined
      relatedModule?: string | undefined
      startDate?: string | undefined
      endDate?: string | undefined
      search?: string | undefined
    },
  ) {
    if (branchId === null) return []
    const startDate = filters?.startDate ? new Date(`${filters.startDate}T00:00:00.000Z`) : undefined
    const endDate = filters?.endDate ? new Date(`${filters.endDate}T23:59:59.999Z`) : undefined

    return this.repo.findExpenseClaims({
      companyId,
      ...(branchId ? { branchId } : {}),
      ...(filters?.employeeId ? { employeeId: filters.employeeId } : {}),
      ...(filters?.status && filters.status !== 'ALL' ? { status: filters.status } : {}),
      ...(filters?.category && filters.category !== 'ALL' ? { category: filters.category } : {}),
      ...(filters?.relatedModule && filters.relatedModule !== 'ALL' ? { relatedModule: filters.relatedModule } : {}),
      ...(startDate || endDate ? {
        createdAt: {
          ...(startDate ? { gte: startDate } : {}),
          ...(endDate ? { lte: endDate } : {}),
        },
      } : {}),
      ...(filters?.search ? {
        OR: [
          { title: { contains: filters.search, mode: 'insensitive' } },
          { claimNumber: { contains: filters.search, mode: 'insensitive' } },
          { relatedReference: { contains: filters.search, mode: 'insensitive' } },
          { businessPurpose: { contains: filters.search, mode: 'insensitive' } },
          { employee: { name: { contains: filters.search, mode: 'insensitive' } } },
        ],
      } : {}),
    })
  }

  async getExpenseClaim(companyId: string, id: string) {
    const claim = await this.repo.findExpenseClaimById(id, companyId)
    if (!claim) throw new NotFoundError('Expense claim not found.')
    return claim
  }

  async getRelatedReferences(
    companyId: string,
    branchId: string | null | undefined,
    module: string,
    search?: string,
  ) {
    const term = search?.trim() || undefined
    const results: Array<{ id: string; reference: string; title: string; module: string; entityType: string; subtitle?: string }> = []

    switch (module.toUpperCase()) {
      case 'SALES': {
        const orders = await prisma.salesOrder.findMany({
          where: {
            companyId,
            ...(branchId ? { branchId } : {}),
            ...(term ? { OR: [{ orderNumber: { contains: term, mode: 'insensitive' } }] } : {}),
          },
          select: { id: true, orderNumber: true, status: true, totalAmount: true, customer: { select: { firstName: true, lastName: true } } },
          take: 15,
          orderBy: { createdAt: 'desc' },
        })
        for (const o of orders) {
          results.push({
            id: o.id,
            reference: `SO: ${o.orderNumber}`,
            title: `Sales Order #${o.orderNumber}`,
            module: 'SALES',
            entityType: 'SALES_ORDER',
            subtitle: `${o.customer ? `Customer: ${o.customer.firstName} ${o.customer.lastName} · ` : ''}₹${o.totalAmount} · ${o.status}`,
          })
        }
        const customers = await prisma.customer.findMany({
          where: {
            companyId,
            ...(term ? { OR: [{ firstName: { contains: term, mode: 'insensitive' } }, { lastName: { contains: term, mode: 'insensitive' } }, { mobile: { contains: term, mode: 'insensitive' } }] } : {}),
          },
          select: { id: true, firstName: true, lastName: true, mobile: true, city: true },
          take: 10,
          orderBy: { firstName: 'asc' },
        })
        for (const c of customers) {
          const cName = `${c.firstName} ${c.lastName}`.trim()
          results.push({
            id: c.id,
            reference: `Client: ${cName}`,
            title: `Client Visit: ${cName}`,
            module: 'SALES',
            entityType: 'CUSTOMER',
            subtitle: [c.mobile, c.city].filter(Boolean).join(' · '),
          })
        }
        break
      }

      case 'CRM': {
        const customers = await prisma.customer.findMany({
          where: {
            companyId,
            ...(term ? { OR: [{ firstName: { contains: term, mode: 'insensitive' } }, { lastName: { contains: term, mode: 'insensitive' } }, { mobile: { contains: term, mode: 'insensitive' } }] } : {}),
          },
          select: { id: true, firstName: true, lastName: true, mobile: true, city: true },
          take: 15,
          orderBy: { firstName: 'asc' },
        })
        for (const c of customers) {
          const cName = `${c.firstName} ${c.lastName}`.trim()
          results.push({
            id: c.id,
            reference: `CRM: ${cName}`,
            title: `Customer Meeting: ${cName}`,
            module: 'CRM',
            entityType: 'CUSTOMER',
            subtitle: [c.mobile, c.city].filter(Boolean).join(' · '),
          })
        }
        break
      }

      case 'PROCUREMENT': {
        const pos = await prisma.purchaseOrder.findMany({
          where: {
            companyId,
            ...(branchId ? { branchId } : {}),
            ...(term ? { OR: [{ poNumber: { contains: term, mode: 'insensitive' } }] } : {}),
          },
          select: { id: true, poNumber: true, status: true, totalAmount: true, supplier: { select: { name: true } } },
          take: 15,
          orderBy: { createdAt: 'desc' },
        })
        for (const po of pos) {
          results.push({
            id: po.id,
            reference: `PO: ${po.poNumber}`,
            title: `Purchase Order #${po.poNumber}`,
            module: 'PROCUREMENT',
            entityType: 'PURCHASE_ORDER',
            subtitle: `${po.supplier?.name ? `Supplier: ${po.supplier.name} · ` : ''}₹${po.totalAmount} · ${po.status}`,
          })
        }
        const suppliers = await prisma.supplier.findMany({
          where: {
            companyId,
            ...(term ? { OR: [{ name: { contains: term, mode: 'insensitive' } }, { contactPerson: { contains: term, mode: 'insensitive' } }] } : {}),
          },
          select: { id: true, name: true, phone: true, contactPerson: true },
          take: 10,
          orderBy: { name: 'asc' },
        })
        for (const s of suppliers) {
          results.push({
            id: s.id,
            reference: `Supplier: ${s.name}`,
            title: `Supplier Visit: ${s.name}`,
            module: 'PROCUREMENT',
            entityType: 'SUPPLIER',
            subtitle: [s.contactPerson, s.phone].filter(Boolean).join(' · '),
          })
        }
        break
      }

      case 'DIAMOND_GEMSTONES': {
        const diamonds = await prisma.diamondMaster.findMany({
          where: {
            companyId,
            ...(term ? { OR: [{ sku: { contains: term, mode: 'insensitive' } }] } : {}),
          },
          select: { id: true, sku: true, shape: true, carat: true, status: true },
          take: 15,
          orderBy: { createdAt: 'desc' },
        })
        for (const d of diamonds) {
          results.push({
            id: d.id,
            reference: `Diamond: ${d.sku}`,
            title: `Diamond Inspection: ${d.sku}`,
            module: 'DIAMOND_GEMSTONES',
            entityType: 'DIAMOND_MASTER',
            subtitle: `${d.shape || 'Round'} · ${d.carat} ct · ${d.status}`,
          })
        }
        const certs = await prisma.diamondCertification.findMany({
          where: {
            companyId,
            ...(term ? { OR: [{ certificateNumber: { contains: term, mode: 'insensitive' } }] } : {}),
          },
          select: { id: true, certificateNumber: true, certifyingLab: true },
          take: 10,
        })
        for (const cert of certs) {
          results.push({
            id: cert.id,
            reference: `Cert: ${cert.certificateNumber}`,
            title: `Certification: ${cert.certificateNumber}`,
            module: 'DIAMOND_GEMSTONES',
            entityType: 'DIAMOND_CERTIFICATION',
            subtitle: `Lab: ${cert.certifyingLab}`,
          })
        }
        break
      }

      case 'MANUFACTURING': {
        const jobCards = await prisma.jobCard.findMany({
          where: {
            companyId,
            ...(branchId ? { branchId } : {}),
            ...(term ? { OR: [{ jobCardNumber: { contains: term, mode: 'insensitive' } }] } : {}),
          },
          select: { id: true, jobCardNumber: true, status: true, priority: true, karigar: { select: { name: true } } },
          take: 15,
          orderBy: { createdAt: 'desc' },
        })
        for (const jc of jobCards) {
          results.push({
            id: jc.id,
            reference: `JobCard: ${jc.jobCardNumber}`,
            title: `Production Order #${jc.jobCardNumber}`,
            module: 'MANUFACTURING',
            entityType: 'JOB_CARD',
            subtitle: `${jc.karigar?.name ? `Karigar: ${jc.karigar.name} · ` : ''}${jc.status} · Priority: ${jc.priority}`,
          })
        }
        const karigars = await prisma.karigar.findMany({
          where: {
            companyId,
            ...(branchId ? { branchId } : {}),
            ...(term ? { OR: [{ name: { contains: term, mode: 'insensitive' } }, { phone: { contains: term, mode: 'insensitive' } }] } : {}),
          },
          select: { id: true, name: true, phone: true, specialization: true },
          take: 10,
          orderBy: { name: 'asc' },
        })
        for (const k of karigars) {
          results.push({
            id: k.id,
            reference: `Karigar: ${k.name}`,
            title: `Karigar Activity: ${k.name}`,
            module: 'MANUFACTURING',
            entityType: 'KARIGAR',
            subtitle: [k.specialization, k.phone].filter(Boolean).join(' · '),
          })
        }
        break
      }

      case 'INVENTORY': {
        const transfers = await prisma.stockTransfer.findMany({
          where: {
            companyId,
            ...(branchId ? { OR: [{ sourceBranchId: branchId }, { destBranchId: branchId }] } : {}),
            ...(term ? { OR: [{ transferNumber: { contains: term, mode: 'insensitive' } }] } : {}),
          },
          select: { id: true, transferNumber: true, status: true, sourceWarehouse: { select: { name: true } }, destWarehouse: { select: { name: true } } },
          take: 15,
          orderBy: { createdAt: 'desc' },
        })
        for (const st of transfers) {
          results.push({
            id: st.id,
            reference: `Transfer: ${st.transferNumber}`,
            title: `Stock Transfer #${st.transferNumber}`,
            module: 'INVENTORY',
            entityType: 'STOCK_TRANSFER',
            subtitle: `${st.sourceWarehouse?.name || 'Main Warehouse'} → ${st.destWarehouse?.name || 'Destination'} · ${st.status}`,
          })
        }
        break
      }

      case 'HR': {
        const trainings = await prisma.trainingProgram.findMany({
          where: {
            companyId,
            ...(branchId ? { branchId } : {}),
            ...(term ? { OR: [{ title: { contains: term, mode: 'insensitive' } }] } : {}),
          },
          select: { id: true, title: true, category: true, status: true, startDate: true },
          take: 15,
          orderBy: { createdAt: 'desc' },
        })
        for (const tp of trainings) {
          results.push({
            id: tp.id,
            reference: `Training: ${tp.title}`,
            title: `Training: ${tp.title}`,
            module: 'HR',
            entityType: 'TRAINING_PROGRAM',
            subtitle: `${tp.category} · ${tp.status}${tp.startDate ? ` · ${tp.startDate.toISOString().slice(0, 10)}` : ''}`,
          })
        }
        break
      }

      default:
        break
    }

    return results
  }

  async validateRelatedActivity(
    companyId: string,
    branchId: string | null | undefined,
    module?: string,
    entityType?: string,
    entityId?: string,
    businessPurpose?: string,
  ): Promise<{ reference: string }> {
    if (!module || module === 'GENERAL') {
      if (!businessPurpose || businessPurpose.trim().length < 3) {
        throw new BadRequestError('A clear business purpose is required for general business expenses.')
      }
      return { reference: 'General Business Expense' }
    }

    if (!entityId) {
      if (!businessPurpose || businessPurpose.trim().length < 3) {
        throw new BadRequestError(`A specific transaction reference or clear business purpose is required for ${module} expenses.`)
      }
      return { reference: `${module} Expense` }
    }

    switch (module.toUpperCase()) {
      case 'SALES': {
        if (entityType === 'CUSTOMER') {
          const cust = await prisma.customer.findFirst({ where: { id: entityId, companyId } })
          if (!cust) throw new BadRequestError('The selected client reference does not exist or belongs to another company.')
          return { reference: `Client: ${cust.firstName} ${cust.lastName}`.trim() }
        }
        const order = await prisma.salesOrder.findFirst({ where: { id: entityId, companyId } })
        if (!order) throw new BadRequestError('The selected sales order does not exist or belongs to another company.')
        return { reference: `Sales Order #${order.orderNumber}` }
      }

      case 'CRM': {
        const cust = await prisma.customer.findFirst({ where: { id: entityId, companyId } })
        if (!cust) throw new BadRequestError('The selected customer meeting reference does not exist or belongs to another company.')
        return { reference: `Customer Meeting: ${cust.firstName} ${cust.lastName}`.trim() }
      }

      case 'PROCUREMENT': {
        if (entityType === 'SUPPLIER') {
          const supp = await prisma.supplier.findFirst({ where: { id: entityId, companyId } })
          if (!supp) throw new BadRequestError('The selected supplier visit reference does not exist or belongs to another company.')
          return { reference: `Supplier: ${supp.name}` }
        }
        const po = await prisma.purchaseOrder.findFirst({ where: { id: entityId, companyId } })
        if (!po) throw new BadRequestError('The selected purchase order does not exist or belongs to another company.')
        return { reference: `PO #${po.poNumber}` }
      }

      case 'DIAMOND_GEMSTONES': {
        if (entityType === 'DIAMOND_CERTIFICATION') {
          const cert = await prisma.diamondCertification.findFirst({ where: { id: entityId, companyId } })
          if (!cert) throw new BadRequestError('The selected diamond certification does not exist.')
          return { reference: `Cert: ${cert.certificateNumber}` }
        }
        if (entityType === 'GEMSTONE_MASTER') {
          const gem = await prisma.gemstoneMaster.findFirst({ where: { id: entityId, companyId } })
          if (!gem) throw new BadRequestError('The selected gemstone lot does not exist.')
          return { reference: `Gemstone: ${gem.code || gem.id}` }
        }
        const diamond = await prisma.diamondMaster.findFirst({ where: { id: entityId, companyId } })
        if (!diamond) throw new BadRequestError('The selected diamond lot does not exist.')
        return { reference: `Diamond: ${diamond.sku || diamond.id}` }
      }

      case 'MANUFACTURING': {
        if (entityType === 'KARIGAR') {
          const karigar = await prisma.karigar.findFirst({ where: { id: entityId, companyId } })
          if (!karigar) throw new BadRequestError('The selected karigar reference does not exist.')
          return { reference: `Karigar: ${karigar.name}` }
        }
        const jc = await prisma.jobCard.findFirst({ where: { id: entityId, companyId } })
        if (!jc) throw new BadRequestError('The selected production order / job card does not exist.')
        return { reference: `JobCard #${jc.jobCardNumber}` }
      }

      case 'INVENTORY': {
        const transfer = await prisma.stockTransfer.findFirst({ where: { id: entityId, companyId } })
        if (!transfer) throw new BadRequestError('The selected stock transfer does not exist.')
        return { reference: `Stock Transfer #${transfer.transferNumber}` }
      }

      case 'HR': {
        if (entityType === 'DUTY_RECORD') {
          const duty = await prisma.attendanceRecord.findFirst({ where: { id: entityId, companyId } })
          if (!duty) throw new BadRequestError('The selected duty record does not exist.')
          return { reference: `Duty Record: ${duty.date ? new Date(duty.date).toLocaleDateString() : entityId}` }
        }
        const tp = await prisma.trainingProgram.findFirst({ where: { id: entityId, companyId } })
        if (!tp) throw new BadRequestError('The selected training program does not exist.')
        return { reference: `Training: ${tp.title}` }
      }

      default:
        return { reference: `${module} Activity` }
    }
  }

  async createExpenseClaim(companyId: string, branchId: string | undefined, dto: CreateExpenseClaimDto, actorUserId?: string) {
    const employee = await prisma.employee.findFirst({
      where: { id: dto.employeeId, companyId },
      select: {
        id: true,
        branchId: true,
        status: true,
        name: true,
        department: { select: { name: true } },
        designation: { select: { name: true } },
        reportingManager: { select: { id: true, name: true } },
      },
    })
    if (!employee) throw new NotFoundError('Employee not found or unauthorized for this branch.')
    if (!['ACTIVE', 'ON_LEAVE'].includes(employee.status.toUpperCase())) {
      throw new BadRequestError('Expense claims can only be submitted for active employees.')
    }
    if (branchId && employee.branchId && employee.branchId !== branchId) {
      throw new NotFoundError('Employee not found or unauthorized for this branch.')
    }

    if (dto.attendanceRecordId) {
      const attendance = await prisma.attendanceRecord.findFirst({
        where: {
          id: dto.attendanceRecordId,
          companyId,
          employeeId: employee.id,
          branchId: employee.branchId,
        },
        select: { id: true },
      })
      if (!attendance) throw new BadRequestError('The selected duty reference does not belong to this employee and branch.')
    }

    // Validate related activity
    let validatedReference = dto.relatedReference
    if (dto.relatedModule) {
      const validation = await this.validateRelatedActivity(
        companyId,
        employee.branchId,
        dto.relatedModule,
        dto.relatedEntityType,
        dto.relatedEntityId,
        dto.businessPurpose || dto.remarks || dto.title,
      )
      validatedReference = validation.reference
    }

    // Amount & multi-item calculation
    let calculatedTotal = new Prisma.Decimal(dto.amount.toString())
    if (dto.items && dto.items.length > 0) {
      const itemSum = dto.items.reduce((sum, it) => sum + Number(it.amount), 0)
      if (itemSum <= 0) throw new BadRequestError('Expense line items must sum to a positive amount.')
      calculatedTotal = new Prisma.Decimal(itemSum.toFixed(2))
    }

    const expenseDate = dto.expenseDate ? new Date(`${dto.expenseDate}T00:00:00.000Z`) : new Date()

    // Duplicate detection:
    // Check if an identical claim was submitted recently (within 2 days, same employee, same amount, not rejected)
    const duplicateCandidate = await prisma.expenseClaim.findFirst({
      where: {
        companyId,
        employeeId: employee.id,
        amount: calculatedTotal,
        status: { notIn: ['REJECTED', 'CANCELLED'] },
        OR: [
          { title: { equals: dto.title.trim(), mode: 'insensitive' } },
          ...(dto.relatedEntityId ? [{ relatedEntityId: dto.relatedEntityId }] : []),
          {
            createdAt: {
              gte: new Date(Date.now() - 48 * 60 * 60 * 1000),
            },
          },
        ],
      },
      select: { id: true, claimNumber: true, title: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    })

    const hasDuplicateWarning = Boolean(duplicateCandidate)
    const overrideReason = dto.duplicateOverrideReason?.trim() || null

    const claimNumber = `EXP-${Date.now().toString().slice(-6)}-${randomUUID().slice(0, 6).toUpperCase()}`

    return this.repo.createExpenseClaim({
      company: { connect: { id: companyId } },
      ...(employee.branchId ? { branch: { connect: { id_companyId: { id: employee.branchId, companyId } } } } : {}),
      employee: { connect: { id: dto.employeeId } },
      ...(dto.attendanceRecordId ? { attendanceRecord: { connect: { id: dto.attendanceRecordId } } } : {}),
      claimNumber,
      title: dto.title.trim(),
      category: dto.category,
      businessPurpose: dto.businessPurpose?.trim() || null,
      expenseDate,
      amount: calculatedTotal,
      taxAmount: dto.taxAmount ? new Prisma.Decimal(dto.taxAmount.toString()) : new Prisma.Decimal(0),
      receiptUrl: dto.receiptUrl ?? null,
      remarks: dto.remarks ?? null,
      relatedModule: dto.relatedModule || null,
      relatedEntityType: dto.relatedEntityType || null,
      relatedEntityId: dto.relatedEntityId || null,
      relatedReference: validatedReference || null,
      duplicateWarning: hasDuplicateWarning,
      duplicateOverrideReason: overrideReason,
      duplicateOverrideById: overrideReason && actorUserId ? actorUserId : null,
      status: 'SUBMITTED',
      submittedAt: new Date(),
      ...(dto.items && dto.items.length > 0 ? {
        items: {
          create: dto.items.map((it) => ({
            description: it.description.trim(),
            category: it.category || dto.category,
            date: it.date ? new Date(`${it.date}T00:00:00.000Z`) : expenseDate,
            amount: new Prisma.Decimal(it.amount.toString()),
            taxAmount: it.taxAmount ? new Prisma.Decimal(it.taxAmount.toString()) : new Prisma.Decimal(0),
            receiptUrl: it.receiptUrl || null,
            remarks: it.remarks || null,
          })),
        },
      } : {}),
    }, actorUserId)
  }

  async approveExpenseClaim(
    companyId: string,
    id: string,
    approvedById: string,
    actorUserId?: string,
    options?: { approvedAmount?: number | string | undefined; remarks?: string | undefined },
  ) {
    const claim = await this.repo.findExpenseClaimById(id, companyId)
    if (!claim) throw new NotFoundError('Expense claim not found.')
    if (!['SUBMITTED', 'PENDING', 'UNDER_REVIEW', 'CORRECTION_REQUESTED'].includes(claim.status)) {
      throw new BadRequestError(`Cannot approve claim in ${claim.status} status.`)
    }

    // Prevent employee from approving their own claim
    const approverEmployee = approvedById ? await this.repo.findEmployeeById(approvedById) : null
    if (approverEmployee && approverEmployee.id === claim.employeeId) {
      throw new ForbiddenError('Employees are strictly prohibited from approving their own expense claims.')
    }

    const approvedAmount = options?.approvedAmount
      ? new Prisma.Decimal(options.approvedAmount.toString())
      : claim.amount

    if (Number(approvedAmount) > Number(claim.amount)) {
      throw new BadRequestError('Approved amount cannot exceed the total claimed amount.')
    }

    return this.repo.transitionExpenseClaim({
      id,
      companyId,
      fromStatus: claim.status,
      toStatus: 'APPROVED',
      actorUserId,
      amount: approvedAmount,
      reason: options?.remarks || 'Claim approved by authorized reviewer.',
      update: {
        status: 'APPROVED',
        approvedById: approverEmployee?.id ?? null,
        approvedAt: new Date(),
        approvedAmount,
      },
    })
  }

  async rejectExpenseClaim(companyId: string, id: string, rejectionReason: string, actorUserId?: string) {
    const claim = await this.repo.findExpenseClaimById(id, companyId)
    if (!claim) throw new NotFoundError('Expense claim not found.')
    if (!['SUBMITTED', 'PENDING', 'UNDER_REVIEW', 'APPROVED'].includes(claim.status)) {
      throw new BadRequestError(`Cannot reject claim in ${claim.status} status.`)
    }
    const reason = rejectionReason.trim()
    if (reason.length < 3) throw new BadRequestError('A rejection reason of at least 3 characters is required.')
    return this.repo.transitionExpenseClaim({
      id, companyId, fromStatus: claim.status, toStatus: 'REJECTED', actorUserId, reason,
      update: { status: 'REJECTED', rejectionReason: reason },
    })
  }

  async requestCorrectionExpenseClaim(companyId: string, id: string, correctionReason: string, actorUserId?: string) {
    const claim = await this.repo.findExpenseClaimById(id, companyId)
    if (!claim) throw new NotFoundError('Expense claim not found.')
    if (!['SUBMITTED', 'PENDING', 'UNDER_REVIEW'].includes(claim.status)) {
      throw new BadRequestError(`Cannot request correction for claim in ${claim.status} status.`)
    }
    const reason = correctionReason.trim()
    if (reason.length < 3) throw new BadRequestError('A correction reason of at least 3 characters is required.')
    return this.repo.transitionExpenseClaim({
      id, companyId, fromStatus: claim.status, toStatus: 'CORRECTION_REQUESTED', actorUserId, reason,
      update: { status: 'CORRECTION_REQUESTED', correctionReason: reason },
    })
  }

  async resubmitExpenseClaim(
    companyId: string,
    id: string,
    dto: Partial<CreateExpenseClaimDto>,
    actorUserId?: string,
  ) {
    const claim = await this.repo.findExpenseClaimById(id, companyId)
    if (!claim) throw new NotFoundError('Expense claim not found.')
    if (!['CORRECTION_REQUESTED', 'DRAFT'].includes(claim.status)) {
      throw new BadRequestError(`Only claims pending correction or in draft can be resubmitted. Current status: ${claim.status}`)
    }

    const newAmount = dto.amount ? new Prisma.Decimal(dto.amount.toString()) : claim.amount

    return this.repo.transitionExpenseClaim({
      id,
      companyId,
      fromStatus: claim.status,
      toStatus: 'SUBMITTED',
      actorUserId,
      reason: 'Employee resubmitted corrected claim.',
      update: {
        status: 'SUBMITTED',
        submittedAt: new Date(),
        ...(dto.title ? { title: dto.title.trim() } : {}),
        ...(dto.category ? { category: dto.category } : {}),
        ...(dto.businessPurpose ? { businessPurpose: dto.businessPurpose.trim() } : {}),
        ...(dto.remarks ? { remarks: dto.remarks } : {}),
        ...(dto.receiptUrl ? { receiptUrl: dto.receiptUrl } : {}),
        amount: newAmount,
        correctionReason: null,
      },
    })
  }

  async reimburseExpenseClaim(
    companyId: string,
    id: string,
    actorUserId: string | undefined,
    paymentDateText: string,
    paymentMethod: 'CASH' | 'BANK_TRANSFER' | 'UPI' | 'CHEQUE' | 'CARD',
    paymentReference: string,
    reimburseAmountInput?: number | string | undefined,
    payingAccountId?: string | undefined,
  ) {
    const claim = await this.repo.findExpenseClaimById(id, companyId)
    if (!claim) throw new NotFoundError('Expense claim not found.')
    if (!['APPROVED', 'PAYMENT_PENDING', 'PARTIALLY_REIMBURSED'].includes(claim.status)) {
      throw new BadRequestError(`Only approved expense claims can be reimbursed. Current status: ${claim.status}`)
    }

    const paymentDate = new Date(`${paymentDateText}T00:00:00.000Z`)
    if (!Number.isFinite(paymentDate.getTime()) || paymentDate.toISOString().slice(0, 10) !== paymentDateText) {
      throw new BadRequestError('A valid payment date is required.')
    }
    const reference = paymentReference.trim()
    if (!reference) throw new BadRequestError('Payment reference is required.')

    const approvedTotal = Number(claim.approvedAmount || claim.amount)
    const currentReimbursed = Number(claim.reimbursedAmount || 0)
    const remaining = Math.max(0, approvedTotal - currentReimbursed)

    if (remaining <= 0) {
      throw new BadRequestError('This expense claim has already been fully reimbursed.')
    }

    const payAmount = reimburseAmountInput ? Number(reimburseAmountInput) : remaining
    if (payAmount <= 0) {
      throw new BadRequestError('Reimbursement amount must be greater than zero.')
    }
    if (payAmount > remaining + 0.001) {
      throw new BadRequestError(`Reimbursement amount (₹${payAmount}) cannot exceed the remaining approved balance of ₹${remaining.toFixed(2)}.`)
    }

    const newReimbursedTotal = currentReimbursed + payAmount
    const isFullyPaid = Math.abs(newReimbursedTotal - approvedTotal) < 0.01 || newReimbursedTotal >= approvedTotal
    const nextStatus = isFullyPaid ? 'REIMBURSED' : 'PARTIALLY_REIMBURSED'

    return this.repo.transitionExpenseClaim({
      id,
      companyId,
      fromStatus: claim.status,
      toStatus: nextStatus,
      actorUserId,
      paymentDate,
      paymentMethod,
      paymentReference: reference,
      amount: payAmount,
      reason: `${nextStatus === 'REIMBURSED' ? 'Full' : 'Partial'} reimbursement of ₹${payAmount.toFixed(2)} recorded.`,
      update: {
        status: nextStatus,
        reimbursedAt: new Date(),
        paymentDate,
        paymentMethod,
        paymentReference: reference,
        payingAccountId: payingAccountId || null,
        reimbursedAmount: new Prisma.Decimal(newReimbursedTotal.toFixed(2)),
      },
      beforeCommit: async (tx) => {
        const referenceLockKey = reference.toUpperCase()
        await tx.$queryRaw`WITH reference_lock AS MATERIALIZED (
          SELECT pg_advisory_xact_lock(hashtext(${companyId}), hashtext(${referenceLockKey}))
        )
        SELECT 1 FROM reference_lock`

        const duplicateReference = await tx.expenseClaim.findFirst({
          where: {
            companyId,
            paymentReference: { equals: reference, mode: 'insensitive' },
            status: { in: ['REIMBURSED', 'PARTIALLY_REIMBURSED'] },
            id: { not: id },
          },
          select: { id: true },
        })
        if (duplicateReference) throw new ConflictError('This payment reference has already been used for another reimbursement.')

        const isCash = paymentMethod === 'CASH'
        const isDigital = paymentMethod === 'UPI' || paymentMethod === 'CARD'

        await accountingEngine.postJournalEntry({
          companyId,
          branchId: claim.branchId,
          sourceModule: 'HR',
          sourceTransactionType: 'EXPENSE_CLAIM_REIMBURSEMENT',
          sourceTransactionId: claim.id,
          referenceNo: reference,
          entryDate: paymentDate,
          narration: `Expense claim reimbursement ${claim.claimNumber} — ${claim.title}`,
          createdById: actorUserId,
          metadata: {
            expenseClaimId: claim.id,
            employeeId: claim.employeeId,
            category: claim.category,
            paymentMethod,
            reimbursementType: nextStatus,
            amount: payAmount,
          },
          lines: [
            {
              mappingKey: 'EXPENSE_EMPLOYEE_CLAIMS',
              accountCode: '6065',
              type: 'DEBIT',
              amount: payAmount,
              narration: `${claim.category} reimbursement for ${claim.employee.name}`,
              branchId: claim.branchId ?? undefined,
              partyType: 'EMPLOYEE',
              partyId: claim.employeeId,
            },
            {
              mappingKey: isCash ? 'CASH_COUNTER' : isDigital ? 'BANK_POS' : 'BANK_DEFAULT',
              type: 'CREDIT',
              amount: payAmount,
              narration: `${paymentMethod} reimbursement ${reference}`,
              branchId: claim.branchId ?? undefined,
              partyType: 'EMPLOYEE',
              partyId: claim.employeeId,
            },
          ],
        }, tx)
      },
    })
  }

  async reverseExpenseReimbursement(companyId: string, id: string, reason: string, actorUserId?: string) {
    const claim = await this.repo.findExpenseClaimById(id, companyId)
    if (!claim) throw new NotFoundError('Expense claim not found.')
    if (!['REIMBURSED', 'PARTIALLY_REIMBURSED'].includes(claim.status)) {
      throw new BadRequestError('Only reimbursed or partially reimbursed expense claims can have their reimbursement reversed.')
    }
    const cleanReason = reason.trim()
    if (cleanReason.length < 3) throw new BadRequestError('A reversal reason of at least 3 characters is required.')

    return this.repo.transitionExpenseClaim({
      id,
      companyId,
      fromStatus: claim.status,
      toStatus: 'APPROVED',
      actorUserId,
      reason: `Reimbursement reversed: ${cleanReason}`,
      update: {
        status: 'APPROVED',
        reimbursedAmount: new Prisma.Decimal(0),
        paymentReference: null,
        paymentDate: null,
        paymentMethod: null,
        reimbursedAt: null,
      },
      beforeCommit: async (tx) => {
        const journal = await tx.journalEntry.findFirst({
          where: {
            companyId,
            sourceTransactionType: 'EXPENSE_CLAIM_REIMBURSEMENT',
            sourceTransactionId: claim.id,
          },
          select: { id: true },
        })
        if (journal) {
          await accountingEngine.reverseJournalEntry({
            companyId,
            sourceTransactionType: 'EXPENSE_CLAIM_REIMBURSEMENT',
            sourceTransactionId: claim.id,
            reason: cleanReason,
            userId: actorUserId,
          }, tx)
        }
      },
    })
  }

  async getExpenseReport(companyId: string, branchId: string | null | undefined, filters: ExpenseReportFilters = {}) {
    const startDate = filters.startDate ? new Date(`${filters.startDate}T00:00:00.000Z`) : undefined
    const endDate = filters.endDate ? new Date(`${filters.endDate}T23:59:59.999Z`) : undefined
    if (startDate && (!Number.isFinite(startDate.getTime()) || startDate.toISOString().slice(0, 10) !== filters.startDate)) {
      throw new BadRequestError('A valid report start date is required.')
    }
    if (endDate && (!Number.isFinite(endDate.getTime()) || endDate.toISOString().slice(0, 10) !== filters.endDate)) {
      throw new BadRequestError('A valid report end date is required.')
    }
    if (startDate && endDate && startDate > endDate) throw new BadRequestError('Report start date must be on or before end date.')

    const effectiveBranchId = filters.branchId || branchId

    const claims = effectiveBranchId === null ? [] : await this.repo.findExpenseClaims({
      companyId,
      ...(effectiveBranchId ? { branchId: effectiveBranchId } : {}),
      ...(filters.employeeId ? { employeeId: filters.employeeId } : {}),
      ...(filters.category ? { category: filters.category } : {}),
      ...(filters.status && filters.status !== 'ALL' ? { status: filters.status } : {}),
      ...(filters.relatedModule && (filters.relatedModule as any) !== 'ALL' ? { relatedModule: filters.relatedModule } : {}),
      ...(startDate || endDate ? { createdAt: { ...(startDate ? { gte: startDate } : {}), ...(endDate ? { lte: endDate } : {}) } } : {}),
    })

    const grouped = (keyOf: (claim: typeof claims[number]) => string) => {
      const groups = new Map<string, { key: string; claimCount: number; totalAmount: number }>()
      for (const claim of claims) {
        const key = keyOf(claim)
        const entry = groups.get(key) ?? { key, claimCount: 0, totalAmount: 0 }
        entry.claimCount += 1
        entry.totalAmount += Number(claim.amount)
        groups.set(key, entry)
      }
      return Array.from(groups.values()).sort((a, b) => b.totalAmount - a.totalAmount)
    }

    const branchNames = new Map(claims.map((claim) => [claim.branch?.id ?? '', claim.branch?.name ?? 'Company-wide']))
    const employeeNames = new Map(claims.map((claim) => [
      claim.employeeId,
      `${claim.employee.name}${claim.employee.department?.name ? ` · ${claim.employee.department.name}` : ''}${claim.employee.designation?.name ? ` · ${claim.employee.designation.name}` : ''}`,
    ]))

    const branchSummary = grouped((claim) => claim.branch?.id ?? '')
      .map((entry) => ({ ...entry, name: branchNames.get(entry.key) ?? 'Company-wide' }))
    const employeeSummary = grouped((claim) => claim.employeeId)
      .map((entry) => ({ ...entry, name: employeeNames.get(entry.key) ?? entry.key }))
    const categorySummary = grouped((claim) => claim.category)
    const moduleSummary = grouped((claim) => claim.relatedModule || 'GENERAL')
    const departmentSummary = grouped((claim) => claim.employee.department?.name || 'Unassigned')
    const monthlySummary = grouped((claim) => claim.createdAt.toISOString().slice(0, 7))
      .sort((a, b) => a.key.localeCompare(b.key))

    const totalSubmitted = claims.length
    const totalAmount = claims.reduce((total, claim) => total + Number(claim.amount), 0)

    const pendingApprovals = claims.filter((c) => ['SUBMITTED', 'PENDING', 'UNDER_REVIEW', 'CORRECTION_REQUESTED'].includes(c.status))
    const pendingApprovalsCount = pendingApprovals.length
    const pendingApprovalsAmount = pendingApprovals.reduce((s, c) => s + Number(c.amount), 0)

    const approvedClaims = claims.filter((c) => ['APPROVED', 'PAYMENT_PENDING', 'PARTIALLY_REIMBURSED', 'REIMBURSED'].includes(c.status))
    const approvedAmount = approvedClaims.reduce((s, c) => s + Number(c.approvedAmount || c.amount), 0)

    const totalReimbursedAmount = claims.reduce((s, c) => s + Number(c.reimbursedAmount || 0), 0)
    const pendingReimbursementAmount = Math.max(0, approvedAmount - totalReimbursedAmount)
    const rejectedClaimsCount = claims.filter((c) => c.status === 'REJECTED').length

    return {
      totalClaims: totalSubmitted,
      totalAmount,
      totalSubmitted,
      pendingApprovalsCount,
      pendingApprovalsAmount,
      approvedAmount,
      pendingReimbursementAmount,
      totalReimbursedAmount,
      rejectedClaimsCount,
      branchSummary,
      employeeSummary,
      categorySummary,
      moduleSummary,
      departmentSummary,
      monthlySummary,
    }
  }

  // ─── Recruitment ────────────────────────────────────────────────────────────
  async getRecruitmentJobs(companyId: string, branchId?: string | undefined, status?: string | undefined) {
    return this.repo.findRecruitmentJobs({
      companyId,
      ...(branchId ? { branchId } : {}),
      ...(status && status !== 'ALL' ? { status } : {}),
    })
  }

  async getRecruitmentJobById(companyId: string, id: string) {
    const job = await this.repo.findRecruitmentJobById(id)
    if (!job || job.companyId !== companyId) {
      throw new NotFoundError('Job opening not found.')
    }
    return job
  }

  async getPublicJobDetails(id: string) {
    const job = await this.repo.findRecruitmentJobById(id)
    if (!job || job.status !== 'OPEN') {
      throw new NotFoundError('Job opening not found or is no longer accepting applications.')
    }
    return job
  }

  async getPublicJobs(companyId?: string) {
    return this.repo.findPublicOpenJobs(companyId)
  }

  async createRecruitmentJob(companyId: string, callerBranchId: string | undefined, dto: CreateRecruitmentJobDto, userId?: string) {
    if (callerBranchId && dto.branchId && dto.branchId !== callerBranchId) {
      throw new ForbiddenError('You can only post recruitment openings for your assigned branch.')
    }
    const effectiveBranchId = callerBranchId || dto.branchId || null

    if (effectiveBranchId) {
      const branch = await prisma.branch.findFirst({
        where: { id: effectiveBranchId, companyId, status: 'ACTIVE' },
      })
      if (!branch) throw new BadRequestError('Specified branch does not exist or is inactive in this company.')
    }

    const dept = await prisma.department.findFirst({
      where: { id: dto.departmentId, companyId, status: 'ACTIVE' },
    })
    if (!dept) throw new BadRequestError('Specified department does not exist or is inactive in this company.')

    const desig = await prisma.designation.findFirst({
      where: { id: dto.designationId, companyId, status: 'ACTIVE' },
    })
    if (!desig) throw new BadRequestError('Specified designation does not exist or is inactive in this company.')

    if (desig.departmentId && desig.departmentId !== dto.departmentId) {
      throw new BadRequestError('Selected designation does not belong to the selected department.')
    }

    const title = (dto.title?.trim() || desig.name).trim()

    return this.repo.createRecruitmentJob({
      company: { connect: { id: companyId } },
      ...(effectiveBranchId ? { branch: { connect: { id_companyId: { id: effectiveBranchId, companyId } } } } : {}),
      department: { connect: { id: dto.departmentId } },
      designation: { connect: { id: dto.designationId } },
      title,
      openings: dto.openings ?? 1,
      employmentType: dto.employmentType ?? 'FULL_TIME',
      location: dto.location?.trim() ?? null,
      experienceYears: dto.experienceYears?.trim() ?? null,
      jobDescription: dto.jobDescription?.trim() ?? null,
      requirements: dto.requirements?.trim() ?? null,
      openingDate: dto.openingDate ? new Date(`${dto.openingDate}T00:00:00.000Z`) : new Date(),
      closingDate: dto.closingDate ? new Date(`${dto.closingDate}T00:00:00.000Z`) : null,
      status: dto.status ?? 'OPEN',
      createdBy: userId ?? null,
    })
  }

  async updateRecruitmentJob(companyId: string, id: string, dto: UpdateRecruitmentJobDto) {
    const existing = await this.repo.findRecruitmentJobById(id)
    if (!existing || existing.companyId !== companyId) {
      throw new NotFoundError('Job opening not found.')
    }

    if (dto.departmentId) {
      const dept = await prisma.department.findFirst({
        where: { id: dto.departmentId, companyId },
      })
      if (!dept) throw new BadRequestError('Specified department does not exist in this company.')
    }

    if (dto.designationId) {
      const desig = await prisma.designation.findFirst({
        where: { id: dto.designationId, companyId },
      })
      if (!desig) throw new BadRequestError('Specified designation does not exist in this company.')
    }

    return this.repo.updateRecruitmentJob(id, {
      ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
      ...(dto.departmentId !== undefined
        ? dto.departmentId
          ? { department: { connect: { id: dto.departmentId } } }
          : { department: { disconnect: true } }
        : {}),
      ...(dto.designationId !== undefined
        ? dto.designationId
          ? { designation: { connect: { id: dto.designationId } } }
          : { designation: { disconnect: true } }
        : {}),
      ...(dto.branchId !== undefined
        ? dto.branchId
          ? { branch: { connect: { id_companyId: { id: dto.branchId, companyId } } } }
          : { branch: { disconnect: true } }
        : {}),
      ...(dto.openings !== undefined ? { openings: dto.openings } : {}),
      ...(dto.employmentType !== undefined ? { employmentType: dto.employmentType } : {}),
      ...(dto.location !== undefined ? { location: dto.location?.trim() ?? null } : {}),
      ...(dto.experienceYears !== undefined ? { experienceYears: dto.experienceYears?.trim() ?? null } : {}),
      ...(dto.jobDescription !== undefined ? { jobDescription: dto.jobDescription?.trim() ?? null } : {}),
      ...(dto.requirements !== undefined ? { requirements: dto.requirements?.trim() ?? null } : {}),
      ...(dto.openingDate !== undefined
        ? { openingDate: dto.openingDate ? new Date(`${dto.openingDate}T00:00:00.000Z`) : null }
        : {}),
      ...(dto.closingDate !== undefined
        ? { closingDate: dto.closingDate ? new Date(`${dto.closingDate}T00:00:00.000Z`) : null }
        : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
    })
  }

  async closeRecruitmentJob(companyId: string, id: string) {
    const existing = await this.repo.findRecruitmentJobById(id)
    if (!existing || existing.companyId !== companyId) {
      throw new NotFoundError('Job opening not found.')
    }
    return this.repo.updateRecruitmentJob(id, {
      status: 'CLOSED',
      closingDate: existing.closingDate || new Date(),
    })
  }

  async getJobCandidates(
    companyId: string,
    filters?: { jobId?: string | undefined; stage?: string | undefined; source?: string | undefined; search?: string | undefined } | undefined
  ) {
    const where: Prisma.JobCandidateWhereInput = {
      companyId,
      ...(filters?.jobId ? { jobId: filters.jobId } : {}),
      ...(filters?.stage && filters.stage !== 'ALL' ? { stage: filters.stage } : {}),
      ...(filters?.source && filters.source !== 'ALL' ? { source: filters.source } : {}),
    }

    if (filters?.search && filters.search.trim()) {
      const q = filters.search.trim()
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q, mode: 'insensitive' } },
      ]
    }

    return this.repo.findJobCandidates(where)
  }

  async getJobCandidateById(companyId: string, id: string) {
    const candidate = await this.repo.findJobCandidateById(id)
    if (!candidate || candidate.companyId !== companyId) {
      throw new NotFoundError('Candidate not found.')
    }
    return candidate
  }

  async createJobCandidate(companyId: string, dto: CreateCandidateDto, actor: string = 'HR_USER') {
    const emailNorm = dto.email.trim().toLowerCase()
    const phoneNorm = dto.phone.trim()

    // If applying for a specific job, verify opening exists and check for duplicates
    if (dto.jobId) {
      const job = await prisma.recruitmentJob.findFirst({
        where: { id: dto.jobId, companyId },
      })
      if (!job) throw new NotFoundError('Selected job opening does not exist.')

      // Check duplicate candidate for this job
      const duplicate = await prisma.jobCandidate.findFirst({
        where: {
          companyId,
          jobId: dto.jobId,
          OR: [
            { email: { equals: emailNorm, mode: 'insensitive' } },
            { phone: phoneNorm },
          ],
        },
      })

      if (duplicate) {
        throw new ConflictError('A candidate with this email or phone number has already applied for this opening.')
      }
    }

    const initialHistory = [
      {
        stage: 'APPLIED',
        timestamp: new Date().toISOString(),
        changedBy: actor,
        notes: `Application received via ${dto.source || 'WALK_IN'}.`,
      },
    ]

    return this.repo.createJobCandidate({
      company: { connect: { id: companyId } },
      ...(dto.jobId ? { job: { connect: { id: dto.jobId } } } : {}),
      name: dto.name.trim(),
      email: emailNorm,
      phone: phoneNorm,
      source: dto.source || 'WALK_IN',
      currentRole: dto.currentRole?.trim() ?? null,
      skills: dto.skills?.trim() ?? null,
      resumeUrl: dto.resumeUrl?.trim() ?? null,
      resumeFileName: dto.resumeFileName ?? null,
      resumeFilePath: dto.resumeFilePath ?? null,
      resumeMimeType: dto.resumeMimeType ?? null,
      resumeFileSize: dto.resumeFileSize ?? null,
      resumeUploadedBy: dto.resumeUploadedBy ?? null,
      resumeUploadedAt: dto.resumeFilePath ? (dto.resumeUploadedAt || new Date()) : null,
      interviewNotes: dto.interviewNotes?.trim() ?? null,
      stage: 'APPLIED',
      statusHistory: initialHistory,
    })
  }

  async updateCandidateStage(
    companyId: string,
    id: string,
    targetStage: string,
    notes?: string | undefined,
    rating?: number | undefined,
    rejectionReason?: string | undefined,
    actor: string = 'HR_USER'
  ) {
    const candidate = await this.repo.findJobCandidateById(id)
    if (!candidate || candidate.companyId !== companyId) {
      throw new NotFoundError('Candidate not found.')
    }

    // Valid transitions
    const validTransitions: Record<string, string[]> = {
      APPLIED: ['SCREENING', 'SHORTLISTED', 'REJECTED'],
      SCREENING: ['SHORTLISTED', 'REJECTED'],
      SHORTLISTED: ['INTERVIEW_SCHEDULED', 'REJECTED'],
      INTERVIEW_SCHEDULED: ['INTERVIEW_COMPLETED', 'REJECTED'],
      INTERVIEW_COMPLETED: ['SELECTED', 'INTERVIEW_SCHEDULED', 'REJECTED'],
      SELECTED: ['ONBOARDING_PENDING', 'HIRED', 'REJECTED'],
      ONBOARDING_PENDING: ['HIRED', 'REJECTED'],
      HIRED: [], // Terminal stage
      REJECTED: ['APPLIED', 'SCREENING'], // Can reopen
    }

    const allowed = validTransitions[candidate.stage] || []
    if (candidate.stage !== targetStage && !allowed.includes(targetStage)) {
      throw new BadRequestError(`Invalid stage transition from ${candidate.stage} to ${targetStage}.`)
    }

    if (targetStage === 'REJECTED' && !rejectionReason && !notes) {
      throw new BadRequestError('Rejection reason is required when rejecting a candidate.')
    }

    const history = Array.isArray(candidate.statusHistory) ? [...(candidate.statusHistory as any[])] : []
    history.push({
      stage: targetStage,
      timestamp: new Date().toISOString(),
      changedBy: actor,
      notes: notes || undefined,
      reason: rejectionReason || undefined,
    })

    return this.repo.updateJobCandidate(id, {
      stage: targetStage,
      ...(notes !== undefined ? { interviewNotes: notes } : {}),
      ...(rating !== undefined ? { rating } : {}),
      ...(rejectionReason !== undefined ? { rejectionReason } : {}),
      statusHistory: history,
    })
  }

  async scheduleCandidateInterview(
    companyId: string,
    id: string,
    dto: ScheduleInterviewDto,
    actor: string = 'HR_USER'
  ) {
    const candidate = await this.repo.findJobCandidateById(id)
    if (!candidate || candidate.companyId !== companyId) {
      throw new NotFoundError('Candidate not found.')
    }

    if (dto.interviewerId) {
      const emp = await prisma.employee.findFirst({
        where: { id: dto.interviewerId, companyId },
      })
      if (!emp) throw new BadRequestError('Specified interviewer employee not found.')
    }

    const history = Array.isArray(candidate.statusHistory) ? [...(candidate.statusHistory as any[])] : []
    history.push({
      stage: 'INTERVIEW_SCHEDULED',
      timestamp: new Date().toISOString(),
      changedBy: actor,
      notes: `Interview scheduled on ${dto.interviewDate}${dto.interviewTime ? ` at ${dto.interviewTime}` : ''}. ${dto.notes || ''}`.trim(),
    })

    return this.repo.updateJobCandidate(id, {
      stage: 'INTERVIEW_SCHEDULED',
      interviewDate: new Date(dto.interviewDate),
      interviewTime: dto.interviewTime ?? null,
      ...(dto.interviewerId ? { interviewer: { connect: { id: dto.interviewerId } } } : {}),
      interviewNotes: dto.notes ?? candidate.interviewNotes,
      statusHistory: history,
    })
  }

  async recordInterviewFeedback(
    companyId: string,
    id: string,
    dto: InterviewFeedbackDto,
    actor: string = 'HR_USER'
  ) {
    const candidate = await this.repo.findJobCandidateById(id)
    if (!candidate || candidate.companyId !== companyId) {
      throw new NotFoundError('Candidate not found.')
    }

    const history = Array.isArray(candidate.statusHistory) ? [...(candidate.statusHistory as any[])] : []
    history.push({
      stage: 'INTERVIEW_COMPLETED',
      timestamp: new Date().toISOString(),
      changedBy: actor,
      rating: dto.rating,
      notes: dto.feedback,
    })

    return this.repo.updateJobCandidate(id, {
      stage: 'INTERVIEW_COMPLETED',
      rating: dto.rating,
      interviewNotes: dto.feedback,
      statusHistory: history,
    })
  }

  async rejectCandidate(
    companyId: string,
    id: string,
    dto: RejectCandidateDto,
    actor: string = 'HR_USER'
  ) {
    const candidate = await this.repo.findJobCandidateById(id)
    if (!candidate || candidate.companyId !== companyId) {
      throw new NotFoundError('Candidate not found.')
    }

    const history = Array.isArray(candidate.statusHistory) ? [...(candidate.statusHistory as any[])] : []
    history.push({
      stage: 'REJECTED',
      timestamp: new Date().toISOString(),
      changedBy: actor,
      reason: dto.reason,
    })

    return this.repo.updateJobCandidate(id, {
      stage: 'REJECTED',
      rejectionReason: dto.reason,
      statusHistory: history,
    })
  }

  async hireCandidate(
    companyId: string,
    id: string,
    dto: HireCandidateDto,
    actor: string = 'HR_USER'
  ) {
    const candidate = await this.repo.findJobCandidateById(id)
    if (!candidate || candidate.companyId !== companyId) {
      throw new NotFoundError('Candidate not found.')
    }

    // Prevent duplicate hire
    if (candidate.stage === 'HIRED' || candidate.employeeId) {
      throw new ConflictError('Candidate has already been hired as an active employee.')
    }

    // Check if onboarding is already pending
    if (candidate.onboardingId) {
      const existingOnb = await prisma.employeeOnboarding.findUnique({
        where: { id: candidate.onboardingId },
      })
      if (existingOnb) {
        if (existingOnb.status === 'HIRED' || existingOnb.employeeId) {
          throw new ConflictError('Employee record has already been created from onboarding.')
        }
        return {
          candidate,
          onboarding: existingOnb,
          message: 'Onboarding invitation is already active for this candidate.',
        }
      }
    }

    // Determine department and designation (from DTO override or candidate's job)
    const departmentId = dto.departmentId || candidate.job?.departmentId
    const designationId = dto.designationId || candidate.job?.designationId
    const branchId = dto.branchId !== undefined ? dto.branchId : candidate.job?.branchId

    if (!departmentId || !designationId) {
      throw new BadRequestError(
        'Department and Designation are required to initiate onboarding. Please ensure the job opening or hire payload specifies both.'
      )
    }

    // Verify department and designation exist
    const [dept, desig] = await Promise.all([
      prisma.department.findFirst({ where: { id: departmentId, companyId } }),
      prisma.designation.findFirst({ where: { id: designationId, companyId } }),
    ])
    if (!dept) throw new BadRequestError('Specified department does not exist in this company.')
    if (!desig) throw new BadRequestError('Specified designation does not exist in this company.')

    // Initiate onboarding via the existing OnboardingService
    const onboardingService = new OnboardingService()
    const invitePayload: Parameters<typeof onboardingService.createInvite>[0] = {
      companyId,
      departmentId,
      designationId,
      name: candidate.name,
      email: candidate.email,
      phone: candidate.phone,
      workerCategory: dto.workerCategory || 'PERMANENT_EMPLOYEE',
      ...(branchId ? { branchId } : {}),
    }
    const inviteResult = await onboardingService.createInvite(invitePayload)

    const history = Array.isArray(candidate.statusHistory) ? [...(candidate.statusHistory as any[])] : []
    history.push({
      stage: 'ONBOARDING_PENDING',
      timestamp: new Date().toISOString(),
      changedBy: actor,
      notes: `Hiring approved. Onboarding invitation generated (ID: ${inviteResult.onboarding.id}).`,
    })

    // Update candidate to ONBOARDING_PENDING and link onboardingId
    const updatedCandidate = await prisma.jobCandidate.update({
      where: { id: candidate.id },
      data: {
        stage: 'ONBOARDING_PENDING',
        onboardingId: inviteResult.onboarding.id,
        statusHistory: history,
      },
      include: {
        job: true,
        onboarding: true,
      },
    })

    return {
      candidate: updatedCandidate,
      onboarding: inviteResult.onboarding,
      inviteUrl: (inviteResult as any).inviteUrl || `/onboarding/${inviteResult.token}`,
      token: inviteResult.token,
    }
  }

  async uploadCandidateResume(
    companyId: string,
    candidateId: string,
    metadata: {
      fileName: string
      filePath: string
      mimeType: string
      fileSize: number
    },
    actor: string = 'HR_USER',
    branchId?: string
  ) {
    const candidate = await this.repo.findJobCandidateById(candidateId)
    if (!candidate || candidate.companyId !== companyId) {
      throw new NotFoundError('Candidate not found.')
    }
    if (branchId && candidate.job?.branchId && candidate.job.branchId !== branchId) {
      throw new ForbiddenError('Unauthorized branch access for this candidate.')
    }

    // Delete existing resume file if any
    if (candidate.resumeFilePath) {
      deleteStoredResumeFile(candidate.resumeFilePath)
    }

    const history = Array.isArray(candidate.statusHistory) ? [...(candidate.statusHistory as any[])] : []
    history.push({
      stage: candidate.stage,
      timestamp: new Date().toISOString(),
      changedBy: actor,
      notes: `Resume uploaded: ${metadata.fileName} (${(metadata.fileSize / 1024).toFixed(1)} KB)`,
    })

    return this.repo.updateJobCandidate(candidateId, {
      resumeFileName: metadata.fileName,
      resumeFilePath: metadata.filePath,
      resumeMimeType: metadata.mimeType,
      resumeFileSize: metadata.fileSize,
      resumeUploadedBy: actor,
      resumeUploadedAt: new Date(),
      statusHistory: history,
    })
  }

  async getCandidateResume(companyId: string, candidateId: string, branchId?: string) {
    const candidate = await this.repo.findJobCandidateById(candidateId)
    if (!candidate || candidate.companyId !== companyId) {
      throw new NotFoundError('Candidate not found.')
    }
    if (branchId && candidate.job?.branchId && candidate.job.branchId !== branchId) {
      throw new ForbiddenError('Unauthorized branch access for this candidate.')
    }

    if (!candidate.resumeFilePath) {
      throw new NotFoundError('Candidate does not have an uploaded resume file.')
    }

    const absolutePath = getSafeResumePath(candidate.resumeFilePath)
    return {
      candidate,
      absolutePath,
      fileName: candidate.resumeFileName || 'resume.pdf',
      mimeType: candidate.resumeMimeType || 'application/pdf',
      fileSize: candidate.resumeFileSize || 0,
    }
  }

  async deleteCandidateResume(companyId: string, candidateId: string, actor: string = 'HR_USER', branchId?: string) {
    const candidate = await this.repo.findJobCandidateById(candidateId)
    if (!candidate || candidate.companyId !== companyId) {
      throw new NotFoundError('Candidate not found.')
    }
    if (branchId && candidate.job?.branchId && candidate.job.branchId !== branchId) {
      throw new ForbiddenError('Unauthorized branch access for this candidate.')
    }

    if (!candidate.resumeFilePath) {
      throw new NotFoundError('Candidate does not have an uploaded resume file to delete.')
    }

    deleteStoredResumeFile(candidate.resumeFilePath)

    const history = Array.isArray(candidate.statusHistory) ? [...(candidate.statusHistory as any[])] : []
    history.push({
      stage: candidate.stage,
      timestamp: new Date().toISOString(),
      changedBy: actor,
      notes: 'Resume deleted.',
    })

    return this.repo.updateJobCandidate(candidateId, {
      resumeFileName: null,
      resumeFilePath: null,
      resumeMimeType: null,
      resumeFileSize: null,
      resumeUploadedBy: null,
      resumeUploadedAt: null,
      statusHistory: history,
    })
  }

  // ─── Performance ────────────────────────────────────────────────────
  async getPerformanceReviews(companyId: string, filters?: { employeeId?: string | undefined; reviewYear?: number | undefined; reviewPeriod?: string | undefined }) {
    const where: Prisma.PerformanceReviewWhereInput = {
      companyId,
      ...(filters?.employeeId ? { employeeId: filters.employeeId } : {}),
      ...(filters?.reviewYear ? { reviewYear: filters.reviewYear } : {}),
    }

    if (filters?.reviewPeriod) {
      const p = filters.reviewPeriod.trim()
      const normalizedCodes = Array.from(new Set([
        p,
        p.replace(/\s+/g, '_').toUpperCase(),
        p.replace(/_/g, ' '),
        p.toUpperCase(),
      ]))
      where.reviewPeriod = { in: normalizedCodes }
    }

    return this.repo.findPerformanceReviews(where)
  }

  async getPerformanceReviewById(companyId: string, id: string) {
    const review = await this.repo.findPerformanceReviewById(id, companyId)
    if (!review) {
      throw new NotFoundError('Performance review not found.')
    }
    return review
  }

  async createPerformanceReview(companyId: string, dto: CreatePerformanceReviewDto) {
    const employee = await prisma.employee.findFirst({
      where: { id: dto.employeeId, companyId },
    })
    if (!employee) {
      throw new NotFoundError('Employee not found.')
    }

    // Industrial duplicate review prevention for same employee + review period
    const existing = await this.repo.findPerformanceReviews({
      companyId,
      employeeId: dto.employeeId,
      reviewPeriod: dto.reviewPeriod,
    })
    if (existing.length > 0) {
      throw new ConflictError('This employee already has a performance review for this period.')
    }

    // Validate reviewer if provided
    let validReviewerId: string | null = null
    if (dto.reviewerId) {
      const reviewer = await prisma.employee.findFirst({
        where: { id: dto.reviewerId, companyId },
      })
      if (reviewer) {
        validReviewerId = reviewer.id
      }
    }

    return this.repo.createPerformanceReview({
      company: { connect: { id: companyId } },
      employee: { connect: { id: dto.employeeId } },
      ...(validReviewerId ? { reviewer: { connect: { id: validReviewerId } } } : {}),
      reviewPeriod: dto.reviewPeriod,
      reviewYear: dto.reviewYear,
      craftsmanshipRating: dto.craftsmanshipRating !== undefined ? new Prisma.Decimal(dto.craftsmanshipRating) : null,
      punctualityRating: dto.punctualityRating !== undefined ? new Prisma.Decimal(dto.punctualityRating) : null,
      productivityRating: dto.productivityRating !== undefined ? new Prisma.Decimal(dto.productivityRating) : null,
      overallRating: new Prisma.Decimal(dto.overallRating),
      strengths: dto.strengths ?? null,
      improvementAreas: dto.improvementAreas ?? null,
      comments: dto.comments ?? null,
      reviewDate: dto.reviewDate ? new Date(`${dto.reviewDate}T00:00:00.000Z`) : new Date(),
      status: dto.status || 'FINALIZED',
    })
  }

  async deletePerformanceReview(companyId: string, id: string) {
    const review = await this.repo.findPerformanceReviewById(id, companyId)
    if (!review) {
      throw new NotFoundError('Performance review not found.')
    }
    return this.repo.deletePerformanceReview(id)
  }

  // ─── Training ───────────────────────────────────────────────────────────────
  async getTrainingPrograms(companyId: string, filters?: { category?: string | undefined; status?: string | undefined; branchId?: string | undefined }) {
    return this.repo.findTrainingPrograms({
      companyId,
      ...(filters?.branchId ? { OR: [{ branchId: filters.branchId }, { branchId: null }] } : {}),
      ...(filters?.category ? { category: filters.category } : {}),
      ...(filters?.status ? { status: filters.status } : {}),
    })
  }

  async getTrainingProgramById(companyId: string, id: string, branchId?: string) {
    const program = await this.repo.findTrainingProgramById(id, companyId, branchId)
    if (!program) {
      throw new NotFoundError('Training program not found.')
    }
    if (branchId && program.branchId && program.branchId !== branchId) throw new ForbiddenError('Training program is outside your branch scope.')
    return program
  }

  async createTrainingProgram(companyId: string, dto: CreateTrainingProgramDto) {
    if (dto.startDate && dto.endDate && dto.endDate < dto.startDate) throw new BadRequestError('Training end date must be on or after its start date.')

    // Accidental duplicate program creation prevention
    const existingActive = await prisma.trainingProgram.findFirst({
      where: {
        companyId,
        title: { equals: dto.title.trim(), mode: 'insensitive' },
        category: dto.category,
        status: { in: ['PLANNED', 'ONGOING'] },
        ...(dto.branchId ? { branchId: dto.branchId } : { branchId: null }),
      },
    })
    if (existingActive) {
      throw new ConflictError(`An active workshop "${dto.title}" is already scheduled in this branch. Please use the existing program or rename the session.`)
    }

    return this.repo.createTrainingProgram({
      company: { connect: { id: companyId } },
      ...(dto.branchId ? { branch: { connect: { id_companyId: { id: dto.branchId, companyId } } } } : {}),
      title: dto.title.trim(),
      category: dto.category,
      trainer: dto.trainer ?? null,
      capacity: dto.capacity ?? null,
      location: dto.location ?? null,
      startDate: dto.startDate ? new Date(`${dto.startDate}T00:00:00.000Z`) : null,
      endDate: dto.endDate ? new Date(`${dto.endDate}T00:00:00.000Z`) : null,
      description: dto.description ?? null,
      status: 'PLANNED',
    })
  }

  async updateTrainingProgram(companyId: string, id: string, data: { title?: string | undefined; category?: string | undefined; trainer?: string | undefined; capacity?: number | undefined; location?: string | undefined; startDate?: string | null | undefined; endDate?: string | null | undefined; description?: string | undefined; status?: string | undefined; branchId?: string | null | undefined }, branchId?: string) {
    const program = await this.getTrainingProgramById(companyId, id, branchId)
    if (branchId && data.branchId !== undefined && data.branchId !== branchId) throw new ForbiddenError('You can only assign training programs to your authorized branch.')
    const allowedNext: Record<string, string[]> = { PLANNED: ['PLANNED', 'ONGOING', 'CANCELLED'], ONGOING: ['ONGOING', 'COMPLETED', 'CANCELLED'], COMPLETED: ['COMPLETED'], CANCELLED: ['CANCELLED'] }
    if (data.status && !allowedNext[program.status]?.includes(data.status)) throw new BadRequestError(`Training program cannot move from ${program.status} to ${data.status}.`)
    const nextStart = data.startDate === undefined ? program.startDate : data.startDate ? new Date(`${data.startDate}T00:00:00.000Z`) : null
    const nextEnd = data.endDate === undefined ? program.endDate : data.endDate ? new Date(`${data.endDate}T00:00:00.000Z`) : null
    if (nextStart && nextEnd && nextEnd < nextStart) throw new BadRequestError('Training end date must be on or after its start date.')
    if (typeof data.capacity === 'number' && data.capacity < program.participants.filter((participant) => participant.attendanceStatus !== 'CANCELLED').length) throw new BadRequestError('Capacity cannot be reduced below the current enrollment count.')
    return this.repo.updateTrainingProgram(id, {
      ...(data.title !== undefined ? { title: data.title } : {}),
      ...(data.category !== undefined ? { category: data.category } : {}),
      ...(data.trainer !== undefined ? { trainer: data.trainer } : {}),
      ...(data.capacity !== undefined ? { capacity: data.capacity } : {}),
      ...(data.location !== undefined ? { location: data.location } : {}),
      ...(data.description !== undefined ? { description: data.description } : {}),
      ...(data.status !== undefined ? { status: data.status } : {}),
      ...(data.startDate !== undefined ? { startDate: nextStart } : {}),
      ...(data.endDate !== undefined ? { endDate: nextEnd } : {}),
      ...(data.branchId !== undefined ? (data.branchId ? { branch: { connect: { id_companyId: { id: data.branchId, companyId } } } } : { branch: { disconnect: true } }) : {}),
    })
  }

  async enrollParticipant(companyId: string, programId: string, employeeId: string, branchId?: string) {
    const program = await this.repo.findTrainingProgramById(programId, companyId)
    if (!program) {
      throw new NotFoundError('Training program not found.')
    }

    if (program.status === 'CANCELLED' || program.status === 'COMPLETED') {
      throw new BadRequestError('Employees cannot be enrolled in a cancelled or completed training program.')
    }
    if (branchId && program.branchId && program.branchId !== branchId) throw new ForbiddenError('Training program is outside your branch scope.')

    const employee = await prisma.employee.findFirst({
      where: { id: employeeId, companyId, status: 'ACTIVE' },
    })
    if (!employee) {
      throw new NotFoundError('Employee not found.')
    }
    if (program.branchId && employee.branchId !== program.branchId) throw new BadRequestError('Employee does not belong to the training program branch.')

    // Duplicate enrollment check
    const existing = await this.repo.findTrainingParticipant(programId, employeeId)
    if (existing) {
      throw new ConflictError('Employee is already enrolled in this training program.')
    }

    // Capacity validation
    const activeEnrollmentCount = program.participants.filter((participant) => participant.attendanceStatus !== 'CANCELLED').length
    if (program.capacity !== null && program.capacity !== undefined && activeEnrollmentCount >= program.capacity) {
      throw new BadRequestError('Training program is at full capacity.')
    }

    return this.repo.createTrainingParticipant({
      company: { connect: { id: companyId } },
      trainingProgram: { connect: { id: programId } },
      employee: { connect: { id: employeeId } },
      attendanceStatus: 'ENROLLED',
      certificationStatus: 'PENDING',
    })
  }

  async updateParticipantStatus(
    programId: string,
    employeeId: string,
    data: { attendanceStatus?: string | undefined; score?: number | undefined; certificationStatus?: string | undefined; completionDate?: string | null | undefined },
    companyId: string,
    branchId?: string,
  ) {
    const program = await this.getTrainingProgramById(companyId, programId, branchId)
    if (data.attendanceStatus === 'COMPLETED' && program.status !== 'COMPLETED') {
      throw new BadRequestError('Participants can only be marked completed after the program is completed.')
    }
    const existing = await this.repo.findTrainingParticipant(programId, employeeId)
    if (!existing) {
      throw new NotFoundError('Participant enrollment not found.')
    }
    if (existing.attendanceStatus === 'CANCELLED') throw new BadRequestError('Cancelled enrollment cannot be updated.')

    return this.repo.updateTrainingParticipant(programId, employeeId, {
      ...(data.attendanceStatus ? { attendanceStatus: data.attendanceStatus } : {}),
      ...(data.score !== undefined ? { score: new Prisma.Decimal(data.score) } : {}),
      ...(data.certificationStatus ? { certificationStatus: data.certificationStatus } : {}),
      ...(data.completionDate ? { completionDate: new Date(`${data.completionDate}T00:00:00.000Z`) } : {}),
    })
  }

  async removeParticipant(companyId: string, programId: string, employeeId: string, branchId?: string) {
    const program = await this.repo.findTrainingProgramById(programId, companyId, branchId)
    if (!program) {
      throw new NotFoundError('Training program not found.')
    }

    const existing = await this.repo.findTrainingParticipant(programId, employeeId)
    if (!existing) {
      throw new NotFoundError('Participant enrollment not found.')
    }

    if (existing.attendanceStatus === 'CANCELLED') return existing
    return this.repo.updateTrainingParticipant(programId, employeeId, { attendanceStatus: 'CANCELLED' })
  }

  async getEmployeeTrainingHistory(companyId: string, employeeId: string, branchId?: string) {
    const employee = await prisma.employee.findFirst({ where: { id: employeeId, companyId, ...(branchId ? { branchId } : {}) }, select: { id: true } })
    if (!employee) throw new NotFoundError('Employee not found.')
    const records = await this.repo.findTrainingHistory(companyId, employeeId, branchId)
    return records.map((record) => {
      const attended = record.attendances.filter((item) => item.status === 'PRESENT' || item.status === 'LATE').length
      const countsToward = record.attendances.filter((item) => item.status !== 'EXCUSED').length
      const attendancePct = countsToward ? Math.round(attended * 100 / countsToward) : 0
      return { ...record, attendancePercentage: attendancePct }
    })
  }

  async recordTrainingAttendance(companyId: string, programId: string, dateText: string, records: Array<{ employeeId: string; status: string; checkIn?: string | null | undefined; checkOut?: string | null | undefined; notes?: string | null | undefined }>, branchId?: string) {
    const program = await this.getTrainingProgramById(companyId, programId, branchId)
    const attendanceDate = new Date(`${dateText}T00:00:00.000Z`)
    const participants = new Map(program.participants.filter((participant) => participant.attendanceStatus !== 'CANCELLED').map((participant) => [participant.employeeId, participant]))
    if (new Set(records.map((record) => record.employeeId)).size !== records.length) throw new BadRequestError('Each employee can only have one attendance record per date.')
    const unknownEmployee = records.find((record) => !participants.has(record.employeeId))
    if (unknownEmployee) throw new BadRequestError('Attendance can only be recorded for enrolled employees.')
    const result = await prisma.$transaction(records.map((record) => {
      const participant = participants.get(record.employeeId)!
      const time = (value?: string | null) => value ? new Date(`${dateText}T${value}:00.000Z`) : null
      return prisma.trainingAttendance.upsert({
        where: { participantId_attendanceDate: { participantId: participant.id, attendanceDate } },
        create: { companyId, participantId: participant.id, attendanceDate, status: record.status, checkIn: time(record.checkIn), checkOut: time(record.checkOut), notes: record.notes ?? null },
        update: { status: record.status, checkIn: time(record.checkIn), checkOut: time(record.checkOut), notes: record.notes ?? null },
      })
    }))

    // If participant is currently ENROLLED and attendance is recorded as PRESENT or LATE, auto-progress to ATTENDED
    for (const record of records) {
      const participant = participants.get(record.employeeId)
      if (participant && participant.attendanceStatus === 'ENROLLED' && (record.status === 'PRESENT' || record.status === 'LATE')) {
        await this.repo.updateTrainingParticipant(programId, record.employeeId, { attendanceStatus: 'ATTENDED' })
      }
    }

    return result
  }

  async saveTrainingAssessment(companyId: string, programId: string, employeeId: string, data: { marks?: number | null | undefined; maxMarks?: number | null | undefined; result?: string | null | undefined; evaluator?: string | null | undefined; trainerFeedback?: string | null | undefined; completedAt?: string | null | undefined }, branchId?: string) {
    const program = await this.getTrainingProgramById(companyId, programId, branchId)
    const participant = program.participants.find((entry) => entry.employeeId === employeeId)
    if (!participant) throw new NotFoundError('Training enrollment not found.')
    if (participant.attendanceStatus === 'CANCELLED') throw new BadRequestError('Cancelled enrollment cannot be assessed.')
    if (program.status === 'PLANNED') throw new BadRequestError('Assessments can only be recorded once the training workshop begins or completes.')

    // Format combined feedback with evaluator and max marks
    let combinedFeedback = data.trainerFeedback ?? ''
    if (data.evaluator && !combinedFeedback.includes('[Evaluator:')) {
      combinedFeedback = `[Evaluator: ${data.evaluator.trim()}] ${combinedFeedback}`.trim()
    }
    if (data.maxMarks && !combinedFeedback.includes('Max Marks:')) {
      combinedFeedback = `${combinedFeedback} (Max Marks: ${data.maxMarks})`.trim()
    }

    // Normalized percentage score (0-100)
    let computedScore: Prisma.Decimal | null = null
    if (data.marks !== undefined && data.marks !== null) {
      if (data.maxMarks && data.maxMarks > 0) {
        computedScore = new Prisma.Decimal(Math.min(100, Math.round(((data.marks / data.maxMarks) * 100) * 100) / 100))
      } else {
        computedScore = new Prisma.Decimal(data.marks)
      }
    }

    const assessmentResult = data.result ? data.result.toUpperCase() : null

    const assessment = await this.repo.upsertTrainingAssessment(participant.id, companyId, {
      ...(computedScore !== null ? { marks: computedScore } : {}),
      ...(assessmentResult ? { result: assessmentResult } : {}),
      ...(combinedFeedback ? { trainerFeedback: combinedFeedback } : {}),
      ...(data.completedAt !== undefined ? { completedAt: data.completedAt ? new Date(`${data.completedAt}T00:00:00.000Z`) : null } : {}),
    })

    // Auto-update participant completion & certification status
    if (assessmentResult === 'PASS') {
      await this.repo.updateTrainingParticipant(programId, employeeId, {
        certificationStatus: 'CERTIFIED',
        ...(computedScore !== null ? { score: computedScore } : {}),
        completionDate: data.completedAt ? new Date(`${data.completedAt}T00:00:00.000Z`) : new Date(),
        attendanceStatus: 'COMPLETED'
      })
    } else if (assessmentResult === 'FAIL') {
      await this.repo.updateTrainingParticipant(programId, employeeId, {
        certificationStatus: 'FAILED',
        ...(computedScore !== null ? { score: computedScore } : {}),
        completionDate: data.completedAt ? new Date(`${data.completedAt}T00:00:00.000Z`) : new Date(),
      })
    } else if (assessmentResult === 'PENDING') {
      await this.repo.updateTrainingParticipant(programId, employeeId, {
        certificationStatus: 'PENDING',
        ...(computedScore !== null ? { score: computedScore } : {}),
      })
    }

    return assessment
  }

  async saveTrainingCertificate(companyId: string, programId: string, employeeId: string, file: { fileName: string; filePath: string; mimeType: string }, dates: { issueDate: string; expiryDate?: string | null | undefined }, branchId?: string) {
    const program = await this.getTrainingProgramById(companyId, programId, branchId)
    const participant = program.participants.find((entry) => entry.employeeId === employeeId)
    if (!participant) throw new NotFoundError('Training enrollment not found.')
    if (participant.attendanceStatus === 'CANCELLED') throw new BadRequestError('Cannot upload certificate for cancelled enrollment.')
    if (dates.expiryDate && dates.expiryDate < dates.issueDate) throw new BadRequestError('Certificate expiry date must be after its issue date.')
    
    const cert = await this.repo.createTrainingCertificate({
      company: { connect: { id: companyId } },
      participant: { connect: { id: participant.id } },
      ...file,
      issueDate: new Date(`${dates.issueDate}T00:00:00.000Z`),
      expiryDate: dates.expiryDate ? new Date(`${dates.expiryDate}T00:00:00.000Z`) : null,
    })

    // Automatically mark participant certified and completed upon certificate issuance
    await this.repo.updateTrainingParticipant(programId, employeeId, {
      certificationStatus: 'CERTIFIED',
      attendanceStatus: 'COMPLETED',
      completionDate: new Date(`${dates.issueDate}T00:00:00.000Z`)
    })

    return cert
  }

  async getTrainingCertificate(companyId: string, certificateId: string, branchId?: string) {
    const certificate = await this.repo.findTrainingCertificate(certificateId, companyId)
    if (!certificate) throw new NotFoundError('Training certificate not found.')
    if (branchId && certificate.participant.trainingProgram.branchId && certificate.participant.trainingProgram.branchId !== branchId) {
      throw new ForbiddenError('Training certificate is outside your branch scope.')
    }
    return certificate
  }

  async getTrainingReport(companyId: string, filters: { branchId?: string | undefined; departmentId?: string | undefined; designationId?: string | undefined; programId?: string | undefined; status?: string | undefined; category?: string | undefined; startDate?: string | undefined; endDate?: string | undefined }) {
    const records = await prisma.trainingParticipant.findMany({
      where: {
        companyId,
        ...(filters.programId ? { programId: filters.programId } : {}),
        ...(filters.departmentId || filters.designationId || filters.branchId ? {
          employee: {
            ...(filters.departmentId ? { departmentId: filters.departmentId } : {}),
            ...(filters.designationId ? { designationId: filters.designationId } : {}),
            ...(filters.branchId ? { branchId: filters.branchId } : {}),
          },
        } : {}),
        trainingProgram: {
          ...(filters.branchId ? { OR: [{ branchId: filters.branchId }, { branchId: null }] } : {}),
          ...(filters.status ? { status: filters.status } : {}),
          ...(filters.category ? { category: filters.category } : {}),
          ...(filters.startDate ? { startDate: { gte: new Date(`${filters.startDate}T00:00:00.000Z`) } } : {}),
          ...(filters.endDate ? { endDate: { lte: new Date(`${filters.endDate}T23:59:59.999Z`) } } : {}),
        },
      },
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
            designation: { select: { id: true, name: true } }
          }
        },
        trainingProgram: {
          select: {
            id: true,
            title: true,
            category: true,
            trainer: true,
            location: true,
            capacity: true,
            status: true,
            branchId: true,
            startDate: true,
            endDate: true,
            branch: { select: { id: true, name: true } }
          }
        },
        attendances: {
          select: {
            id: true,
            attendanceDate: true,
            status: true,
            checkIn: true,
            checkOut: true,
            notes: true,
            createdAt: true
          },
          orderBy: { attendanceDate: 'asc' }
        },
        assessment: true,
        certificates: {
          select: {
            id: true,
            fileName: true,
            mimeType: true,
            issueDate: true,
            expiryDate: true,
            createdAt: true
          },
          orderBy: { createdAt: 'desc' }
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 2000,
    })
    return records.map((record) => {
      const countsToward = record.attendances.filter((entry) => entry.status !== 'EXCUSED').length
      const attended = record.attendances.filter((entry) => entry.status === 'PRESENT' || entry.status === 'LATE').length
      const attendancePercentage = countsToward ? Math.round(attended * 100 / countsToward) : 0

      // Certificate status calculation
      let certificateStatus: 'NOT_ISSUED' | 'ACTIVE' | 'EXPIRED' = 'NOT_ISSUED'
      const activeCert = record.certificates?.[0]
      if (activeCert) {
        if (activeCert.expiryDate && new Date(activeCert.expiryDate) < new Date()) {
          certificateStatus = 'EXPIRED'
        } else {
          certificateStatus = 'ACTIVE'
        }
      }

      return {
        ...record,
        attendancePercentage,
        certificateStatus,
        activeCertificate: activeCert || null
      }
    })
  }

  async deleteTrainingProgram(companyId: string, id: string, branchId?: string) {
    const program = await this.repo.findTrainingProgramById(id, companyId, branchId)
    if (!program) {
      throw new NotFoundError('Training program not found.')
    }
    if (program.status === 'COMPLETED') throw new BadRequestError('Completed training programs cannot be cancelled.')

    // Preserve participant history when a program is cancelled; do not cascade-delete HR records.
    return this.repo.updateTrainingProgram(id, { status: 'CANCELLED' })
  }

  // ─── Reports ────────────────────────────────────────────────────────────────
  async getReports(companyId: string, type: string, params: Record<string, string | undefined>) {
    switch (type) {
      case 'attendance':
      case 'attendance-summary': {
        const startDate = params.startDate ?? new Date(new Date().setDate(1)).toISOString().slice(0, 10)
        const endDate = params.endDate ?? new Date().toISOString().slice(0, 10)
        const records = await this.getAttendance(companyId, params.branchId, { startDate, endDate })
        return { type, startDate, endDate, totalRecords: records.length, records }
      }
      case 'leave':
      case 'leave-register': {
        const year = params.year ? parseInt(params.year) : new Date().getFullYear()
        const requests = await this.getLeaveRequests(companyId, params.branchId)
        return { type, year, requests }
      }
      case 'payroll':
      case 'payroll-register': {
        const month = params.month ? parseInt(params.month) : new Date().getMonth() + 1
        const year = params.year ? parseInt(params.year) : new Date().getFullYear()
        const records = await this.getPayrollRecords(companyId, params.branchId, { month, year })
        return { type, month, year, records }
      }
      case 'documents-expiring':
      case 'document-expiry': {
        const docs = await this.getEmployeeDocuments(companyId, undefined, undefined, { branchId: params.branchId })
        return { type, totalDocuments: docs.length, documents: docs }
      }
      default:
        throw new BadRequestError(`Unknown report type: ${type}`)
    }
  }
}

export const hrService = new HrService()
