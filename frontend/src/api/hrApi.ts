/**
 * Human Resources API — /api/v1/hr
 * JewelOS ERP: Phase 9 Human Resources
 */

import { apiClient } from './apiClient'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'

export interface ApiResponse<T> {
  success: boolean
  data: T
  message?: string
}

// ─── Domain Models ────────────────────────────────────────────────────────────

export interface HrDashboardMetrics {
  totalEmployees: number
  activeEmployees: number
  departmentsCount: number
  activeShifts: number
  pendingLeaves: number
  todayAttendance: {
    present: number
    absent: number
    halfDay: number
    leave: number
    holiday: number
    weekOff: number
  }
}

export interface AttendanceRecordItem {
  id: string
  companyId: string
  branchId?: string | null
  employeeId: string
  date: string
  checkIn?: string | null
  checkOut?: string | null
  status: 'PRESENT' | 'ABSENT' | 'HALF_DAY' | 'LEAVE' | 'HOLIDAY' | 'WEEK_OFF'
  workHours: number | string
  overtimeHours: number | string
  source?: 'MANUAL' | 'FINGERPRINT' | 'FACE_RECOGNITION'
  deviceId?: string | null
  remarks?: string | null
  device?: {
    id: string
    name: string
    deviceType: string
  } | null
  employee?: {
    id: string
    name: string
    phone?: string
    deviceEmployeeId?: string | null
    departmentId?: string | null
    designationId?: string | null
    department?: { id: string; name: string } | null
    designation?: { id: string; name: string } | null
  }
}

export interface AttendanceAuditItem {
  id: string
  attendanceId: string
  companyId: string
  branchId?: string | null
  employeeId: string
  action: string
  previousStatus: string | null
  newStatus: string
  previousCheckIn: string | null
  newCheckIn: string | null
  previousCheckOut: string | null
  newCheckOut: string | null
  previousWorkHours: number | null
  newWorkHours: number | null
  previousOvertime: number | null
  newOvertime: number | null
  reason: string | null
  performedById: string
  performedByName: string | null
  performedByRole: string | null
  source: string
  createdAt: string
}

export interface AttendanceDeviceItem {
  id: string
  companyId: string
  branchId: string
  name: string
  deviceType: 'FINGERPRINT' | 'FACE_RECOGNITION'
  model?: string | null
  serialNumber?: string | null
  ipAddress?: string | null
  port?: number | null
  protocol: string
  status: 'ACTIVE' | 'DISABLED'
  connectionStatus: 'ONLINE' | 'OFFLINE' | 'ERROR'
  deviceIdentifier?: string | null
  lastSyncAt?: string | null
  lastPingAt?: string | null
  lastError?: string | null
  config?: any
  branch?: { id: string; name: string }
  _count?: { punches: number; syncLogs?: number }
  createdAt: string
  updatedAt: string
}

export interface DeviceSyncLogItem {
  id: string
  deviceId: string
  companyId: string
  branchId: string
  syncType: string
  status: string
  punchesCount: number
  newPunchesCount: number
  duplicateCount: number
  errorMessage?: string | null
  startedAt: string
  completedAt?: string | null
}

export interface LeaveRequestItem {
  id: string
  companyId: string
  branchId?: string | null
  employeeId: string
  leaveType: string
  startDate: string
  endDate: string
  totalDays: number | string
  reason: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED'
  rejectionReason?: string | null
  approvedById?: string | null
  approvedAt?: string | null
  isHalfDay?: boolean
  halfDayPeriod?: string | null
  calendarDays?: number | string | null
  workingDays?: number | string | null
  holidayDays?: number | string | null
  weeklyOffDays?: number | string | null
  createdAt: string
  employee?: { id: string; name: string }
  approvedBy?: { id: string; name: string } | null
}

export interface LeaveCalculationResult {
  calendarDays: number
  workingDays: number
  holidayDays: number
  weeklyOffDays: number
  chargedDays: number
  holidaysInRange: Array<{ name: string; date: string; type: string }>
}

export interface LeaveTypeItem {
  id: string
  name: string
  code: string
  description?: string | null
  daysPerYear: number | string
  isPaid: boolean
  requiresApproval: boolean
  carryForwardLimit: number | string
  status: string
}

export interface HolidayCalendarItem {
  id: string
  name: string
  year: number
  branchId?: string | null
  description?: string | null
  isDefault: boolean
  isActive: boolean
  branch?: { id: string; name: string } | null
  _count?: { holidays: number }
  holidays?: HolidayItem[]
}

export interface HolidayItem {
  id: string
  holidayCalendarId: string
  name: string
  date: string
  type: 'PUBLIC' | 'NATIONAL' | 'FESTIVAL' | 'COMPANY' | 'OPTIONAL' | 'SPECIAL'
  description?: string | null
  isActive: boolean
  holidayCalendar?: { id: string; name: string; year: number; branchId?: string | null }
}

export interface DetailedLeaveBalanceItem {
  id: string
  companyId: string
  employeeId: string
  employeeName: string
  departmentName: string
  year: number
  leaveType: string
  openingDays: number
  accruedDays: number
  allocatedDays: number
  usedDays: number
  pendingDays: number
  availableDays: number
  balanceDays: number
}

export interface VisualCalendarData {
  year: number
  month: number
  holidays: Array<{ id: string; name: string; date: string; type: string }>
  leaves: Array<{
    id: string
    employeeId: string
    employeeName: string
    leaveType: string
    startDate: string
    endDate: string
    totalDays: number
    status: string
    isHalfDay: boolean
  }>
}

export interface LeaveBalanceItem {
  id: string
  companyId: string
  employeeId: string
  year: number
  leaveType: string
  openingDays?: number | string
  accruedDays?: number | string
  allocatedDays: number | string
  usedDays: number | string
  balanceDays: number | string
}

export interface SalaryStructureItem {
  id: string
  companyId: string
  branchId?: string | null
  employeeId: string
  effectiveFrom: string
  effectiveTo?: string | null
  basicSalary: number | string
  hra: number | string
  conveyance: number | string
  specialAllowance: number | string
  otherAllowances: number | string
  productionIncentive: number | string
  salesIncentive: number | string
  pieceWorkLabour: number | string
  attendanceIncentive: number | string
  otherEarnings: number | string
  pfApplicable: boolean
  esiApplicable: boolean
  ptApplicable: boolean
  tdsMonthly: number | string
  overtimeApplicable: boolean
  overtimeRateBasis: string
  overtimeHourlyRate: number | string
  status: string
  employee?: {
    id: string
    name: string
    phone?: string
    department?: { id: string; name: string } | null
    designation?: { id: string; name: string } | null
  }
}

export interface PayrollConfigItem {
  id: string
  companyId: string
  pfEmployeePercent: number | string
  pfEmployerPercent: number | string
  pfWageLimit: number | string
  esiEmployeePercent: number | string
  esiEmployerPercent: number | string
  esiWageLimit: number | string
  standardMonthlyDays: number
  daysCalculationBasis: string
  overtimeMultiplier: number | string
  ptSlabs: Array<{ min: number; max: number; pt: number }>
}

export interface PayrollPeriodItem {
  id: string
  companyId: string
  branchId?: string | null
  month: number
  year: number
  periodName: string
  startDate: string
  endDate: string
  totalWorkingDays: number
  status: 'DRAFT' | 'PROCESSING' | 'PROCESSED' | 'UNDER_REVIEW' | 'APPROVED' | 'LOCKED' | 'PAID'
  totalEmployees: number
  totalGrossPay: number | string
  totalDeductions: number | string
  totalNetSalary: number | string
  totalEmployerCost: number | string
  processedAt?: string | null
  approvedAt?: string | null
  lockedAt?: string | null
  paidAt?: string | null
  accountingPosted: boolean
  payrollRecords?: PayrollRecordItem[]
}

export interface PayslipData {
  payslipHeader: {
    companyName: string
    companyAddress: string
    companyPhone: string
    branchName: string
    periodName: string
    month: number
    year: number
  }
  employeeDetails: {
    id: string
    name: string
    phone: string
    email?: string | null
    department: string
    designation: string
    dateOfJoining?: string | null
  }
  attendanceSummary: {
    workingDays: number
    presentDays: number
    paidLeaveDays: number
    unpaidLeaveDays: number
    absentDays: number
    halfDays: number
    overtimeHours: number
    lateCount: number
    earlyCheckoutCount: number
  }
  earnings: Array<{ name: string; amount: number }>
  deductions: Array<{ name: string; amount: number }>
  employerContributions: Array<{ name: string; amount: number }>
  totals: {
    grossSalary: number
    totalDeductions: number
    netSalary: number
    totalEmployerCost: number
  }
  paymentStatus: {
    status: string
    paymentDate?: string | null
    paymentMethod?: string | null
    paymentRef?: string | null
  }
}

export interface PayrollRecordItem {
  id: string
  companyId: string
  branchId?: string | null
  employeeId: string
  payrollPeriodId?: string | null
  month: number
  year: number
  // Attendance
  workingDays?: number | string
  presentDays?: number | string
  paidLeaveDays?: number | string
  unpaidLeaveDays?: number | string
  absentDays?: number | string
  halfDays?: number | string
  overtimeHours?: number | string
  lateCount?: number
  earlyCheckoutCount?: number
  // Earnings
  basicSalary: number | string
  hra?: number | string
  conveyance?: number | string
  specialAllowance?: number | string
  otherAllowances?: number | string
  allowances: number | string
  overtimePay: number | string
  overtimeRate?: number | string
  incentives: number | string
  productionIncentive?: number | string
  salesIncentive?: number | string
  pieceWorkLabour?: number | string
  attendanceIncentive?: number | string
  bonus?: number | string
  arrears?: number | string
  grossSalary: number | string
  // Deductions
  pfDeduction: number | string
  esiDeduction: number | string
  ptDeduction?: number | string
  taxDeduction: number | string
  lopDeduction?: number | string
  advances: number | string
  loanRecovery?: number | string
  otherDeductions: number | string
  totalDeductions: number | string
  netSalary: number | string
  // Employer Cost
  employerPf?: number | string
  employerEsi?: number | string
  totalEmployerCost?: number | string
  // Status & Flags
  status: 'DRAFT' | 'PROCESSING' | 'PROCESSED' | 'UNDER_REVIEW' | 'APPROVED' | 'LOCKED' | 'PAID' | 'CANCELLED'
  isLocked?: boolean
  paymentDate?: string | null
  paymentMethod?: string | null
  paymentRef?: string | null
  paymentStatus?: string
  remarks?: string | null
  exceptions?: any
  employee?: {
    id: string
    name: string
    phone?: string
    department?: { id: string; name: string } | null
    designation?: { id: string; name: string } | null
  }
}

export interface ShiftMasterItem {
  id: string
  companyId: string
  branchId?: string | null
  name: string
  startTime: string
  endTime: string
  graceMinutes: number
  weeklyOffDays?: string | null
  status: string
  _count?: { employeeShifts: number }
}

export interface EmployeeShiftItem {
  id: string
  companyId: string
  branchId?: string | null
  employeeId: string
  shiftId: string
  effectiveFrom: string
  effectiveTo?: string | null
  employee?: { id: string; name: string }
  shiftMaster?: ShiftMasterItem
}

export interface EmployeeDocumentItem {
  id: string
  companyId: string
  employeeId?: string | null
  documentType: string
  documentNumber?: string | null
  documentName: string
  fileUrl: string
  rawFileUrl?: string
  verified: boolean
  status?: string
  source?: 'EMPLOYEE' | 'ONBOARDING'
  sourceLabel?: string
  onboardingId?: string
  employeeName?: string
  mimeType?: string
  fileSize?: number
  rejectionReason?: string | null
  verifiedById?: string | null
  verifiedAt?: string | null
  expiryDate?: string | null
  createdAt: string
  updatedAt?: string
  employee?: {
    id: string
    name: string
    email?: string
    department?: { id?: string; name: string } | null
    branch?: { id?: string; name: string } | null
  }
}

export interface ExpenseClaimLineItem {
  id: string
  description: string
  category: string
  date?: string | null
  amount: number | string
  taxAmount?: number | string | null
  receiptUrl?: string | null
  remarks?: string | null
}

export interface ExpenseClaimItem {
  id: string
  companyId: string
  branchId?: string | null
  employeeId: string
  claimNumber: string
  title: string
  category: string
  amount: number | string
  taxAmount?: number | string | null
  approvedAmount?: number | string | null
  reimbursedAmount?: number | string | null
  businessPurpose?: string | null
  expenseDate?: string | null
  relatedModule?: string | null
  relatedEntityType?: string | null
  relatedEntityId?: string | null
  relatedReference?: string | null
  duplicateWarning?: boolean
  duplicateOverrideReason?: string | null
  duplicateOverrideById?: string | null
  correctionReason?: string | null
  payingAccountId?: string | null
  receiptUrl?: string | null
  status: 'DRAFT' | 'SUBMITTED' | 'UNDER_REVIEW' | 'CORRECTION_REQUESTED' | 'APPROVED' | 'PAYMENT_PENDING' | 'PARTIALLY_REIMBURSED' | 'REIMBURSED' | 'REJECTED' | 'CANCELLED'
  attendanceRecordId?: string | null
  attendanceRecord?: { id: string; date: string; status: string; remarks?: string | null } | null
  submittedAt?: string | null
  approvedById?: string | null
  approvedAt?: string | null
  rejectionReason?: string | null
  reimbursedAt?: string | null
  paymentDate?: string | null
  paymentMethod?: string | null
  paymentReference?: string | null
  remarks?: string | null
  items?: ExpenseClaimLineItem[]
  employee?: {
    id: string
    name: string
    phone?: string | null
    email?: string | null
    status?: string
    employmentType?: string
    department?: { id: string; name: string } | null
    designation?: { id: string; name: string } | null
    branch?: { id: string; name: string } | null
    reportingManager?: { id: string; name: string } | null
  }
  branch?: { id: string; name: string } | null
  approvedBy?: { id: string; name: string } | null
  statusHistory?: Array<{
    id: string
    fromStatus?: string | null
    toStatus: string
    reason?: string | null
    amount?: number | string | null
    paymentDate?: string | null
    paymentMethod?: string | null
    paymentReference?: string | null
    actorUserId?: string | null
    actorUser?: { id: string; name: string; email: string } | null
    createdAt: string
  }>
}

export interface ExpenseReportData {
  totalClaims: number
  totalAmount: number
  branchSummary: Array<{ key: string; name: string; claimCount: number; totalAmount: number }>
  employeeSummary: Array<{ key: string; name: string; claimCount: number; totalAmount: number }>
  categorySummary: Array<{ key: string; claimCount: number; totalAmount: number }>
  monthlySummary: Array<{ key: string; claimCount: number; totalAmount: number }>
}

export interface RecruitmentJobItem {
  id: string
  companyId: string
  branchId?: string | null
  title: string
  departmentId?: string | null
  designationId?: string | null
  openings: number
  employmentType: string
  location?: string | null
  experienceYears?: string | null
  status: string
  jobDescription?: string | null
  requirements?: string | null
  openingDate?: string | null
  closingDate?: string | null
  department?: { id: string; name: string } | null
  designation?: { id: string; name: string } | null
  branch?: { id: string; name: string } | null
  _count?: { candidates: number }
}

export interface JobCandidateItem {
  id: string
  companyId: string
  jobId?: string | null
  name: string
  email: string
  phone: string
  source?: 'ONLINE' | 'WALK_IN' | 'EMAIL' | 'REFERRAL' | string
  currentRole?: string | null
  skills?: string | null
  stage: string
  rating?: number | null
  resumeUrl?: string | null
  resumeFileName?: string | null
  resumeFilePath?: string | null
  resumeMimeType?: string | null
  resumeFileSize?: number | null
  resumeUploadedBy?: string | null
  resumeUploadedAt?: string | null
  interviewDate?: string | null
  interviewTime?: string | null
  interviewerId?: string | null
  interviewer?: { id: string; name: string; email?: string } | null
  interviewNotes?: string | null
  rejectionReason?: string | null
  statusHistory?: Array<{
    stage: string
    timestamp: string
    changedBy?: string
    notes?: string
    reason?: string
  }>
  onboardingId?: string | null
  onboarding?: {
    id: string
    status: string
    verificationStatus?: string
    employeeId?: string | null
  } | null
  employeeId?: string | null
  employee?: {
    id: string
    name: string
    email?: string | null
    status?: string
  } | null
  job?: {
    id: string
    title: string
    departmentId?: string | null
    designationId?: string | null
    branchId?: string | null
    department?: { id: string; name: string } | null
    designation?: { id: string; name: string } | null
    branch?: { id: string; name: string } | null
  } | null
}

export interface PerformanceReviewItem {
  id: string
  companyId: string
  employeeId: string
  reviewerId?: string | null
  reviewPeriod: string
  reviewYear: number
  craftsmanshipRating?: number | string | null
  punctualityRating?: number | string | null
  productivityRating?: number | string | null
  overallRating: number | string
  strengths?: string | null
  improvementAreas?: string | null
  comments?: string | null
  status: string
  reviewDate?: string | null
  employee?: {
    id: string
    name: string
    department?: { id: string; name: string } | null
    designation?: { id: string; name: string } | null
    trainingParticipants?: Array<{ id: string; completionDate?: string | null; trainingProgram?: { id: string; title: string; category: string } }>
  }
  reviewer?: {
    id: string
    name: string
    department?: { id: string; name: string } | null
    designation?: { id: string; name: string } | null
  } | null
}

export interface TrainingProgramItem {
  id: string
  companyId: string
  title: string
  category: string
  trainer?: string | null
  capacity?: number | null
  location?: string | null
  startDate?: string | null
  endDate?: string | null
  status: string
  description?: string | null
  branchId?: string | null
  branch?: { id: string; name: string } | null
  participants?: Array<{
    id: string
    employeeId: string
    attendanceStatus: string
    score?: number | string | null
    certificationStatus: string
    completionDate?: string | null
    attendances?: Array<{ id: string; attendanceDate: string; status: string; checkIn?: string | null; checkOut?: string | null; notes?: string | null }>
    assessment?: { id: string; marks?: number | string | null; result?: string | null; trainerFeedback?: string | null; completedAt?: string | null } | null
    certificates?: Array<{ id: string; fileName: string; issueDate: string; expiryDate?: string | null }>
    employee?: {
      id: string
      name: string
      email?: string | null
      phone?: string | null
      department?: { id: string; name: string } | null
      designation?: { id: string; name: string } | null
    }
  }>
  _count?: { participants: number }
}

// ─── API Client Methods ───────────────────────────────────────────────────────

export const hrApi = {
  // Dashboard
  getDashboard: async (): Promise<HrDashboardMetrics> => {
    const res = await apiClient.get<ApiResponse<HrDashboardMetrics>>('/hr/dashboard')
    return res.data
  },

  // Attendance
  getAttendance: async (params?: Record<string, string>): Promise<AttendanceRecordItem[]> => {
    const res = await apiClient.get<ApiResponse<AttendanceRecordItem[]>>('/hr/attendance', params)
    return res.data
  },
  recordAttendance: async (data: {
    employeeId: string
    date: string
    checkIn?: string
    checkOut?: string
    status?: string
    workHours?: number
    overtimeHours?: number
    remarks?: string
  }): Promise<AttendanceRecordItem> => {
    const res = await apiClient.post<ApiResponse<AttendanceRecordItem>>('/hr/attendance', data)
    return res.data
  },
  recordManualAttendance: async (data: {
    employeeId: string
    date: string
    checkIn?: string | null
    checkOut?: string | null
    status?: string
    workHours?: number | string
    overtimeHours?: number | string
    remarks?: string
  }): Promise<AttendanceRecordItem> => {
    const res = await apiClient.post<ApiResponse<AttendanceRecordItem>>('/attendance/manual', data)
    return res.data
  },
  correctAttendance: async (id: string, data: {
    status?: string
    checkIn?: string | null
    checkOut?: string | null
    workHours?: number | string
    overtimeHours?: number | string
    reason: string
    remarks?: string
  }): Promise<AttendanceRecordItem> => {
    const res = await apiClient.post<ApiResponse<AttendanceRecordItem>>(`/attendance/${id}/correct`, data)
    return res.data
  },
  getAttendanceAudit: async (id: string): Promise<AttendanceAuditItem[]> => {
    const res = await apiClient.get<ApiResponse<AttendanceAuditItem[]>>(`/attendance/${id}/audit`)
    return res.data
  },
  getAttendanceDevices: async (params?: { branchId?: string; deviceType?: string }): Promise<AttendanceDeviceItem[]> => {
    const res = await apiClient.get<ApiResponse<AttendanceDeviceItem[]>>('/attendance/devices', params as Record<string, string>)
    return res.data
  },
  registerAttendanceDevice: async (data: {
    branchId: string
    name: string
    deviceType: 'FINGERPRINT' | 'FACE_RECOGNITION'
    model?: string
    serialNumber?: string
    ipAddress?: string
    port?: number
    protocol?: string
    deviceIdentifier?: string
  }): Promise<AttendanceDeviceItem & { secretToken?: string }> => {
    const res = await apiClient.post<ApiResponse<AttendanceDeviceItem & { secretToken?: string }>>('/attendance/devices', data)
    return res.data
  },
  updateAttendanceDevice: async (id: string, data: Partial<AttendanceDeviceItem>): Promise<AttendanceDeviceItem> => {
    const res = await apiClient.put<ApiResponse<AttendanceDeviceItem>>(`/attendance/devices/${id}`, data)
    return res.data
  },
  toggleAttendanceDeviceStatus: async (id: string, status: 'ACTIVE' | 'DISABLED'): Promise<AttendanceDeviceItem> => {
    const res = await apiClient.patch<ApiResponse<AttendanceDeviceItem>>(`/attendance/devices/${id}/status`, { status })
    return res.data
  },
  deleteAttendanceDevice: async (id: string): Promise<{ success: boolean; message: string }> => {
    const res = await apiClient.delete<ApiResponse<{ success: boolean; message: string }>>(`/attendance/devices/${id}`)
    return res.data
  },
  testAttendanceDevice: async (id: string): Promise<{ success: boolean; connectionStatus: string; latencyMs?: number; message: string }> => {
    const res = await apiClient.post<ApiResponse<{ success: boolean; connectionStatus: string; latencyMs?: number; message: string }>>(`/attendance/devices/${id}/test`, {})
    return res.data
  },
  syncAttendanceDevice: async (id: string): Promise<any> => {
    const res = await apiClient.post<ApiResponse<any>>(`/attendance/devices/${id}/sync`, {})
    return res.data
  },
  getDeviceSyncLogs: async (id: string): Promise<DeviceSyncLogItem[]> => {
    const res = await apiClient.get<ApiResponse<DeviceSyncLogItem[]>>(`/attendance/devices/${id}/sync-logs`)
    return res.data
  },
  simulateAttendancePunch: async (deviceId: string, data: {
    deviceUserId: string
    timestamp?: string
    punchType?: string
    verificationMode?: string
  }): Promise<any> => {
    const res = await apiClient.post<ApiResponse<any>>(`/attendance/devices/${deviceId}/simulate-punch`, data)
    return res.data
  },

  // Leaves
  getLeaves: async (params?: Record<string, string>): Promise<LeaveRequestItem[]> => {
    const res = await apiClient.get<ApiResponse<LeaveRequestItem[]>>('/hr/leaves', params)
    return res.data
  },
  calculateLeave: async (data: {
    employeeId: string
    startDate: string
    endDate: string
    isHalfDay?: boolean
    halfDayPeriod?: string
  }): Promise<LeaveCalculationResult> => {
    const res = await apiClient.post<ApiResponse<LeaveCalculationResult>>('/hr/leaves/calculate', data)
    return res.data
  },
  createLeaveRequest: async (data: {
    employeeId: string
    leaveType: string
    startDate: string
    endDate: string
    totalDays?: number
    reason: string
    isHalfDay?: boolean
    halfDayPeriod?: string
  }): Promise<LeaveRequestItem> => {
    const res = await apiClient.post<ApiResponse<LeaveRequestItem>>('/hr/leaves', data)
    return res.data
  },
  approveLeave: async (id: string): Promise<LeaveRequestItem> => {
    const res = await apiClient.post<ApiResponse<LeaveRequestItem>>(`/hr/leaves/${id}/approve`, {})
    return res.data
  },
  rejectLeave: async (id: string, rejectionReason: string): Promise<LeaveRequestItem> => {
    const res = await apiClient.post<ApiResponse<LeaveRequestItem>>(`/hr/leaves/${id}/reject`, { rejectionReason })
    return res.data
  },
  cancelLeave: async (id: string): Promise<LeaveRequestItem> => {
    const res = await apiClient.post<ApiResponse<LeaveRequestItem>>(`/hr/leaves/${id}/cancel`, {})
    return res.data
  },
  correctLeaveException: async (id: string, data: {
    newStartDate?: string
    newEndDate?: string
    newStatus?: string
    newLeaveType?: string
    isHalfDay?: boolean
    halfDayPeriod?: string
    reason: string
  }): Promise<LeaveRequestItem> => {
    const res = await apiClient.post<ApiResponse<LeaveRequestItem>>(`/hr/leaves/${id}/correct-exception`, data)
    return res.data
  },
  getLeaveBalances: async (employeeId: string, year?: number): Promise<LeaveBalanceItem[]> => {
    const params = year ? { year: year.toString() } : undefined
    const res = await apiClient.get<ApiResponse<LeaveBalanceItem[]>>(`/hr/leaves/balances/${employeeId}`, params)
    return res.data
  },
  getDetailedLeaveBalances: async (params?: { employeeId?: string; year?: number }): Promise<DetailedLeaveBalanceItem[]> => {
    const queryParams: Record<string, string> = {}
    if (params?.employeeId) queryParams.employeeId = params.employeeId
    if (params?.year) queryParams.year = params.year.toString()
    const res = await apiClient.get<ApiResponse<DetailedLeaveBalanceItem[]>>('/hr/leaves/balances', queryParams)
    return res.data
  },
  setLeaveBalance: async (data: {
    employeeId: string
    year: number
    leaveType: string
    allocatedDays: number
  }): Promise<LeaveBalanceItem> => {
    const res = await apiClient.post<ApiResponse<LeaveBalanceItem>>('/hr/leaves/balances', data)
    return res.data
  },
  adjustLeaveBalance: async (data: {
    employeeId: string
    year: number
    leaveType: string
    openingDays?: number
    accruedDays?: number
    allocatedDays?: number
    remarks?: string
  }): Promise<any> => {
    const res = await apiClient.post<ApiResponse<any>>('/hr/leaves/balances/adjust', data)
    return res.data
  },
  getLeaveTypes: async (): Promise<LeaveTypeItem[]> => {
    const res = await apiClient.get<ApiResponse<LeaveTypeItem[]>>('/hr/leaves/types')
    return res.data
  },
  createLeaveType: async (data: any): Promise<LeaveTypeItem> => {
    const res = await apiClient.post<ApiResponse<LeaveTypeItem>>('/hr/leaves/types', data)
    return res.data
  },
  updateLeaveType: async (id: string, data: any): Promise<LeaveTypeItem> => {
    const res = await apiClient.put<ApiResponse<LeaveTypeItem>>(`/hr/leaves/types/${id}`, data)
    return res.data
  },
  getVisualCalendar: async (params: { year: number; month: number; scope?: string }): Promise<VisualCalendarData> => {
    const res = await apiClient.get<ApiResponse<VisualCalendarData>>('/hr/leaves/visual-calendar', {
      year: params.year.toString(),
      month: params.month.toString(),
      ...(params.scope ? { scope: params.scope } : {}),
    })
    return res.data
  },

  // Holiday Calendars
  getHolidayCalendars: async (params?: { year?: number; branchId?: string }): Promise<HolidayCalendarItem[]> => {
    const queryParams: Record<string, string> = {}
    if (params?.year) queryParams.year = params.year.toString()
    if (params?.branchId) queryParams.branchId = params.branchId
    const res = await apiClient.get<ApiResponse<HolidayCalendarItem[]>>('/hr/holiday-calendars', queryParams)
    return res.data
  },
  getHolidayCalendar: async (id: string): Promise<HolidayCalendarItem> => {
    const res = await apiClient.get<ApiResponse<HolidayCalendarItem>>(`/hr/holiday-calendars/${id}`)
    return res.data
  },
  createHolidayCalendar: async (data: any): Promise<HolidayCalendarItem> => {
    const res = await apiClient.post<ApiResponse<HolidayCalendarItem>>('/hr/holiday-calendars', data)
    return res.data
  },
  updateHolidayCalendar: async (id: string, data: any): Promise<HolidayCalendarItem> => {
    const res = await apiClient.put<ApiResponse<HolidayCalendarItem>>(`/hr/holiday-calendars/${id}`, data)
    return res.data
  },
  deleteHolidayCalendar: async (id: string): Promise<any> => {
    const res = await apiClient.delete<ApiResponse<any>>(`/hr/holiday-calendars/${id}`)
    return res.data
  },
  getHolidays: async (params?: { calendarId?: string; year?: number; startDate?: string; endDate?: string }): Promise<HolidayItem[]> => {
    const queryParams: Record<string, string> = {}
    if (params?.calendarId) queryParams.calendarId = params.calendarId
    if (params?.year) queryParams.year = params.year.toString()
    if (params?.startDate) queryParams.startDate = params.startDate
    if (params?.endDate) queryParams.endDate = params.endDate
    const res = await apiClient.get<ApiResponse<HolidayItem[]>>('/hr/holidays', queryParams)
    return res.data
  },
  createHoliday: async (data: any): Promise<HolidayItem> => {
    const res = await apiClient.post<ApiResponse<HolidayItem>>('/hr/holidays', data)
    return res.data
  },
  updateHoliday: async (id: string, data: any): Promise<HolidayItem> => {
    const res = await apiClient.put<ApiResponse<HolidayItem>>(`/hr/holidays/${id}`, data)
    return res.data
  },
  deleteHoliday: async (id: string): Promise<any> => {
    const res = await apiClient.delete<ApiResponse<any>>(`/hr/holidays/${id}`)
    return res.data
  },

  // Payroll
  getPayroll: async (params?: Record<string, string>): Promise<PayrollRecordItem[]> => {
    const res = await apiClient.get<ApiResponse<PayrollRecordItem[]>>('/hr/payroll', params)
    return res.data
  },
  processPayroll: async (data: {
    employeeId: string
    month: number
    year: number
    basicSalary: number | string
    allowances?: number | string
    overtimePay?: number | string
    incentives?: number | string
    pfDeduction?: number | string
    esiDeduction?: number | string
    taxDeduction?: number | string
    advances?: number | string
    otherDeductions?: number | string
    remarks?: string
  }): Promise<PayrollRecordItem> => {
    const res = await apiClient.post<ApiResponse<PayrollRecordItem>>('/hr/payroll/process', data)
    return res.data
  },
  approvePayroll: async (id: string): Promise<PayrollRecordItem> => {
    const res = await apiClient.post<ApiResponse<PayrollRecordItem>>(`/hr/payroll/${id}/approve`, {})
    return res.data
  },
  markPayrollPaid: async (id: string, data: { paymentDate?: string; paymentMethod: string; paymentRef?: string }): Promise<PayrollRecordItem> => {
    const res = await apiClient.post<ApiResponse<PayrollRecordItem>>(`/hr/payroll/${id}/mark-paid`, data)
    return res.data
  },

  // Industrial Payroll Config
  getPayrollConfig: async (): Promise<PayrollConfigItem> => {
    const res = await apiClient.get<ApiResponse<PayrollConfigItem>>('/hr/payroll/config')
    return res.data
  },
  updatePayrollConfig: async (data: Partial<PayrollConfigItem>): Promise<PayrollConfigItem> => {
    const res = await apiClient.put<ApiResponse<PayrollConfigItem>>('/hr/payroll/config', data)
    return res.data
  },

  // Salary Structures
  getSalaryStructures: async (params?: Record<string, string>): Promise<SalaryStructureItem[]> => {
    const res = await apiClient.get<ApiResponse<SalaryStructureItem[]>>('/hr/payroll/structures', params)
    return res.data
  },
  getSalaryStructure: async (employeeId: string): Promise<SalaryStructureItem | null> => {
    const res = await apiClient.get<ApiResponse<SalaryStructureItem | null>>(`/hr/payroll/structures/${employeeId}`)
    return res.data
  },
  saveSalaryStructure: async (data: any): Promise<SalaryStructureItem> => {
    const res = await apiClient.post<ApiResponse<SalaryStructureItem>>('/hr/payroll/structures', data)
    return res.data
  },

  // Payroll Periods
  getPayrollPeriods: async (year?: number): Promise<PayrollPeriodItem[]> => {
    const params = year ? { year: String(year) } : undefined
    const res = await apiClient.get<ApiResponse<PayrollPeriodItem[]>>('/hr/payroll/periods', params)
    return res.data
  },
  getPayrollPeriod: async (id: string): Promise<PayrollPeriodItem> => {
    const res = await apiClient.get<ApiResponse<PayrollPeriodItem>>(`/hr/payroll/periods/${id}`)
    return res.data
  },
  getPeriodExceptions: async (id: string): Promise<any[]> => {
    const res = await apiClient.get<ApiResponse<any[]>>(`/hr/payroll/periods/${id}/exceptions`)
    return res.data
  },
  processIndustrialPayroll: async (data: {
    month: number
    year: number
    employeeId?: string
    branchId?: string
    remarks?: string
  }): Promise<{ period: PayrollPeriodItem; recordsCount: number; records: PayrollRecordItem[] }> => {
    const res = await apiClient.post<ApiResponse<any>>('/hr/payroll/process', data)
    return res.data
  },
  reviewPayrollPeriod: async (id: string): Promise<PayrollPeriodItem> => {
    const res = await apiClient.post<ApiResponse<PayrollPeriodItem>>(`/hr/payroll/periods/${id}/review`, {})
    return res.data
  },
  approvePayrollPeriod: async (id: string): Promise<PayrollPeriodItem> => {
    const res = await apiClient.post<ApiResponse<PayrollPeriodItem>>(`/hr/payroll/periods/${id}/approve`, {})
    return res.data
  },
  lockPayrollPeriod: async (id: string): Promise<PayrollPeriodItem> => {
    const res = await apiClient.post<ApiResponse<PayrollPeriodItem>>(`/hr/payroll/periods/${id}/lock`, {})
    return res.data
  },
  reopenPayrollPeriod: async (id: string, reason: string): Promise<PayrollPeriodItem> => {
    const res = await apiClient.post<ApiResponse<PayrollPeriodItem>>(`/hr/payroll/periods/${id}/reopen`, { reason })
    return res.data
  },

  // Salary Payments
  recordSalaryPayment: async (data: {
    payrollRecordId: string
    amount: number | string
    paymentDate: string
    paymentMode: string
    bankAccountId?: string | null
    transactionRef?: string | null
    remarks?: string | null
  }): Promise<any> => {
    const res = await apiClient.post<ApiResponse<any>>('/hr/payroll/payments', data)
    return res.data
  },
  recordBulkSalaryPayment: async (data: {
    payrollPeriodId: string
    paymentDate: string
    paymentMode: string
    bankAccountId?: string | null
    transactionRefPrefix?: string | null
    remarks?: string | null
  }): Promise<any> => {
    const res = await apiClient.post<ApiResponse<any>>('/hr/payroll/payments/bulk', data)
    return res.data
  },

  // Payslip
  getPayslip: async (payrollRecordId: string): Promise<PayslipData> => {
    const res = await apiClient.get<ApiResponse<PayslipData>>(`/hr/payroll/records/${payrollRecordId}/payslip`)
    return res.data
  },

  // Payroll Reports
  getPayrollReport: async (periodId: string, reportType: string): Promise<any> => {
    const res = await apiClient.get<ApiResponse<any>>(`/hr/payroll/periods/${periodId}/reports/${reportType}`)
    return res.data
  },

  // Shifts
  getShifts: async (): Promise<ShiftMasterItem[]> => {
    const res = await apiClient.get<ApiResponse<ShiftMasterItem[]>>('/hr/shifts')
    return res.data
  },
  createShift: async (data: {
    name: string
    startTime: string
    endTime: string
    graceMinutes?: number
  }): Promise<ShiftMasterItem> => {
    const res = await apiClient.post<ApiResponse<ShiftMasterItem>>('/hr/shifts', data)
    return res.data
  },
  getEmployeeShifts: async (params?: Record<string, string>): Promise<EmployeeShiftItem[]> => {
    const res = await apiClient.get<ApiResponse<EmployeeShiftItem[]>>('/hr/shifts/assignments', params)
    return res.data
  },
  assignShift: async (data: {
    employeeId: string
    shiftId: string
    effectiveFrom: string
    effectiveTo?: string
  }): Promise<EmployeeShiftItem> => {
    const res = await apiClient.post<ApiResponse<EmployeeShiftItem>>('/hr/shifts/assign', data)
    return res.data
  },
  batchAssignShifts: async (data: {
    effectiveFrom: string
    effectiveTo?: string | null
    allocations: Array<{ employeeId: string; shiftId: string }>
  }): Promise<EmployeeShiftItem[]> => {
    const res = await apiClient.post<ApiResponse<EmployeeShiftItem[]>>('/hr/shifts/batch-assign', data)
    return res.data
  },

  // Documents
  getDocuments: async (params?: Record<string, string>): Promise<EmployeeDocumentItem[]> => {
    const res = await apiClient.get<ApiResponse<EmployeeDocumentItem[]>>('/hr/documents', params)
    return res.data
  },
  getDocumentById: async (id: string): Promise<EmployeeDocumentItem> => {
    const res = await apiClient.get<ApiResponse<EmployeeDocumentItem>>(`/hr/documents/${id}`)
    return res.data
  },
  createDocument: async (data: FormData | {
    employeeId: string
    documentType: string
    documentNumber?: string
    documentName: string
    fileUrl?: string
    expiryDate?: string
  }): Promise<EmployeeDocumentItem> => {
    const res = await apiClient.post<ApiResponse<EmployeeDocumentItem>>('/hr/documents', data)
    return res.data
  },
  updateDocument: async (id: string, data: FormData | {
    documentType?: string
    documentNumber?: string
    documentName?: string
    fileUrl?: string
    expiryDate?: string
  }): Promise<EmployeeDocumentItem> => {
    const res = await apiClient.put<ApiResponse<EmployeeDocumentItem>>(`/hr/documents/${id}`, data)
    return res.data
  },
  verifyDocument: async (id: string): Promise<EmployeeDocumentItem> => {
    const res = await apiClient.post<ApiResponse<EmployeeDocumentItem>>(`/hr/documents/${id}/verify`, {})
    return res.data
  },
  deleteDocument: async (id: string): Promise<boolean> => {
    await apiClient.delete(`/hr/documents/${id}`)
    return true
  },

  // Expenses & Claims
  getExpenses: async (params?: Record<string, string>): Promise<ExpenseClaimItem[]> => {
    const res = await apiClient.get<ApiResponse<ExpenseClaimItem[]>>('/hr/expenses', params)
    return res.data
  },
  getExpenseReport: async (params?: Record<string, string>): Promise<ExpenseReportData> => {
    const res = await apiClient.get<ApiResponse<ExpenseReportData>>('/hr/expenses/report', params)
    return res.data
  },
  getExpenseClaim: async (id: string): Promise<ExpenseClaimItem> => {
    const res = await apiClient.get<ApiResponse<ExpenseClaimItem>>(`/hr/expenses/${id}`)
    return res.data
  },
  getExpenseReceipt: async (id: string): Promise<Blob> => apiClient.getBlob(`/hr/expenses/${id}/receipt`),
  downloadExpenseReceipt: async (id: string): Promise<void> => apiClient.downloadFile(`/hr/expenses/${id}/receipt`, `expense-receipt-${id}`),
  createExpenseClaim: async (data: FormData | {
    employeeId: string
    attendanceRecordId?: string
    title: string
    category: string
    amount: number | string
    receiptUrl?: string
    remarks?: string
  }): Promise<ExpenseClaimItem> => {
    const res = data instanceof FormData
      ? await apiClient.postForm<ApiResponse<ExpenseClaimItem>>('/hr/expenses', data)
      : await apiClient.post<ApiResponse<ExpenseClaimItem>>('/hr/expenses', data)
    return res.data
  },
  getExpenseReferences: async (module: string, search?: string): Promise<Array<{ id: string; reference: string; title: string; module: string; entityType: string; subtitle?: string }>> => {
    const res = await apiClient.get<ApiResponse<Array<{ id: string; reference: string; title: string; module: string; entityType: string; subtitle?: string }>>>('/hr/expenses/references', { module, ...(search ? { search } : {}) })
    return res.data
  },
  approveExpenseClaim: async (id: string, options?: { approvedAmount?: number | string; remarks?: string }): Promise<ExpenseClaimItem> => {
    const res = await apiClient.post<ApiResponse<ExpenseClaimItem>>(`/hr/expenses/${id}/approve`, options || {})
    return res.data
  },
  requestExpenseCorrection: async (id: string, correctionReason: string): Promise<ExpenseClaimItem> => {
    const res = await apiClient.post<ApiResponse<ExpenseClaimItem>>(`/hr/expenses/${id}/correction`, { correctionReason })
    return res.data
  },
  resubmitExpenseClaim: async (id: string, data: any): Promise<ExpenseClaimItem> => {
    const res = await apiClient.post<ApiResponse<ExpenseClaimItem>>(`/hr/expenses/${id}/resubmit`, data)
    return res.data
  },
  rejectExpenseClaim: async (id: string, rejectionReason: string): Promise<ExpenseClaimItem> => {
    const res = await apiClient.post<ApiResponse<ExpenseClaimItem>>(`/hr/expenses/${id}/reject`, { rejectionReason })
    return res.data
  },
  reimburseExpenseClaim: async (id: string, payload: { paymentDate: string; paymentMethod: string; paymentReference: string; amount?: number | string; payingAccountId?: string }): Promise<ExpenseClaimItem> => {
    const res = await apiClient.post<ApiResponse<ExpenseClaimItem>>(`/hr/expenses/${id}/reimburse`, payload)
    return res.data
  },
  reverseExpenseReimbursement: async (id: string, reason: string): Promise<ExpenseClaimItem> => {
    const res = await apiClient.post<ApiResponse<ExpenseClaimItem>>(`/hr/expenses/${id}/reverse`, { reason })
    return res.data
  },

  // Recruitment
  getRecruitmentJobs: async (params?: Record<string, string>): Promise<RecruitmentJobItem[]> => {
    const res = await apiClient.get<ApiResponse<RecruitmentJobItem[]>>('/hr/recruitment/jobs', params)
    return res.data
  },
  createRecruitmentJob: async (data: {
    title: string
    departmentId?: string | null
    designationId?: string | null
    branchId?: string | null
    openings?: number
    employmentType?: string
    location?: string
    experienceYears?: string
    jobDescription?: string
    requirements?: string
    openingDate?: string
    closingDate?: string
    status?: string
  }): Promise<RecruitmentJobItem> => {
    const res = await apiClient.post<ApiResponse<RecruitmentJobItem>>('/hr/recruitment/jobs', data)
    return res.data
  },
  updateRecruitmentJob: async (id: string, data: Partial<{
    title: string
    departmentId?: string | null
    designationId?: string | null
    branchId?: string | null
    openings?: number
    employmentType?: string
    location?: string
    experienceYears?: string
    jobDescription?: string
    requirements?: string
    openingDate?: string
    closingDate?: string
    status?: string
  }>): Promise<RecruitmentJobItem> => {
    const res = await apiClient.patch<ApiResponse<RecruitmentJobItem>>(`/hr/recruitment/jobs/${id}`, data)
    return res.data
  },
  closeRecruitmentJob: async (id: string): Promise<RecruitmentJobItem> => {
    const res = await apiClient.post<ApiResponse<RecruitmentJobItem>>(`/hr/recruitment/jobs/${id}/close`, {})
    return res.data
  },
  getJobCandidates: async (params?: Record<string, string>): Promise<JobCandidateItem[]> => {
    const res = await apiClient.get<ApiResponse<JobCandidateItem[]>>('/hr/recruitment/candidates', params)
    return res.data
  },
  createJobCandidate: async (data: {
    jobId?: string | null
    name: string
    email: string
    phone: string
    source?: string
    currentRole?: string
    skills?: string
    resumeUrl?: string
    resumeFile?: File
    interviewNotes?: string
  }): Promise<JobCandidateItem> => {
    if (data.resumeFile) {
      const formData = new FormData()
      formData.append('resume', data.resumeFile)
      if (data.jobId) formData.append('jobId', data.jobId)
      formData.append('name', data.name)
      formData.append('email', data.email)
      formData.append('phone', data.phone)
      if (data.source) formData.append('source', data.source)
      if (data.currentRole) formData.append('currentRole', data.currentRole)
      if (data.skills) formData.append('skills', data.skills)
      if (data.resumeUrl) formData.append('resumeUrl', data.resumeUrl)
      if (data.interviewNotes) formData.append('interviewNotes', data.interviewNotes)

      const token = localStorage.getItem('token')
      const activeBranchId = localStorage.getItem('activeBranchId')
      const headers: Record<string, string> = {}
      if (token) headers['Authorization'] = `Bearer ${token}`
      if (activeBranchId) headers['x-branch-id'] = activeBranchId

      const res = await fetch('/api/v1/hr/recruitment/candidates', {
        method: 'POST',
        body: formData,
        headers,
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json.message || json.error || 'Failed to create candidate')
      }
      return json.data
    }
    const res = await apiClient.post<ApiResponse<JobCandidateItem>>('/hr/recruitment/candidates', data)
    return res.data
  },
  uploadCandidateResume: async (id: string, file: File): Promise<JobCandidateItem> => {
    const formData = new FormData()
    formData.append('resume', file)
    const token = localStorage.getItem('token')
    const activeBranchId = localStorage.getItem('activeBranchId')
    const headers: Record<string, string> = {}
    if (token) headers['Authorization'] = `Bearer ${token}`
    if (activeBranchId) headers['x-branch-id'] = activeBranchId

    const res = await fetch(`/api/v1/hr/recruitment/candidates/${id}/resume`, {
      method: 'POST',
      body: formData,
      headers,
    })
    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.message || json.error || 'Failed to upload resume')
    }
    return json.data
  },
  deleteCandidateResume: async (id: string): Promise<JobCandidateItem> => {
    const res = await apiClient.delete<ApiResponse<JobCandidateItem>>(`/hr/recruitment/candidates/${id}/resume`)
    return res.data
  },
  getPublicJobDetails: async (id: string): Promise<RecruitmentJobItem> => {
    const res = await fetch(`/api/v1/hr/recruitment/public/jobs/${id}`)
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || json.error || 'Job not found')
    return json.data
  },
  getPublicJobs: async (companyId?: string): Promise<RecruitmentJobItem[]> => {
    const url = companyId ? `/api/v1/hr/recruitment/public/jobs?companyId=${encodeURIComponent(companyId)}` : '/api/v1/hr/recruitment/public/jobs'
    const res = await fetch(url)
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || json.error || 'Failed to retrieve open jobs')
    return json.data
  },
  applyForJobOnline: async (data: {
    jobId?: string | null
    name: string
    email: string
    phone: string
    currentRole?: string
    skills?: string
    resumeUrl?: string
    resumeFile?: File
    interviewNotes?: string
  }): Promise<JobCandidateItem> => {
    const formData = new FormData()
    if (data.resumeFile) formData.append('resume', data.resumeFile)
    if (data.jobId) formData.append('jobId', data.jobId)
    formData.append('name', data.name)
    formData.append('email', data.email)
    formData.append('phone', data.phone)
    formData.append('source', 'ONLINE')
    if (data.currentRole) formData.append('currentRole', data.currentRole)
    if (data.skills) formData.append('skills', data.skills)
    if (data.resumeUrl) formData.append('resumeUrl', data.resumeUrl)
    if (data.interviewNotes) formData.append('interviewNotes', data.interviewNotes)

    const res = await fetch('/api/v1/hr/recruitment/apply', {
      method: 'POST',
      body: formData,
    })
    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.message || json.error || 'Failed to submit application')
    }
    return json.data
  },
  getCandidateResumeDownloadUrl: (id: string): string => {
    return `/api/v1/hr/recruitment/candidates/${id}/resume/download`
  },
  getCandidateResumePreviewUrl: (id: string): string => {
    return `/api/v1/hr/recruitment/candidates/${id}/resume/preview`
  },
  updateCandidateStage: async (id: string, data: { stage: string; rating?: number; interviewNotes?: string; rejectionReason?: string }): Promise<JobCandidateItem> => {
    const res = await apiClient.post<ApiResponse<JobCandidateItem>>(`/hr/recruitment/candidates/${id}/stage`, data)
    return res.data
  },
  scheduleCandidateInterview: async (id: string, data: { interviewDate: string; interviewTime?: string; interviewerId?: string | null; notes?: string }): Promise<JobCandidateItem> => {
    const res = await apiClient.post<ApiResponse<JobCandidateItem>>(`/hr/recruitment/candidates/${id}/schedule-interview`, data)
    return res.data
  },
  recordInterviewFeedback: async (id: string, data: { rating: number; feedback: string }): Promise<JobCandidateItem> => {
    const res = await apiClient.post<ApiResponse<JobCandidateItem>>(`/hr/recruitment/candidates/${id}/interview-feedback`, data)
    return res.data
  },
  rejectCandidate: async (id: string, reason: string): Promise<JobCandidateItem> => {
    const res = await apiClient.post<ApiResponse<JobCandidateItem>>(`/hr/recruitment/candidates/${id}/reject`, { reason })
    return res.data
  },
  hireCandidate: async (id: string, data: { departmentId?: string; designationId?: string; branchId?: string; workerCategory?: string }): Promise<{ candidate: JobCandidateItem; onboarding: any; inviteUrl?: string; token?: string }> => {
    const res = await apiClient.post<ApiResponse<any>>(`/hr/recruitment/candidates/${id}/hire`, data)
    return res.data
  },

  // Performance
  getPerformanceReviews: async (params?: Record<string, string>): Promise<PerformanceReviewItem[]> => {
    const res = await apiClient.get<ApiResponse<PerformanceReviewItem[]>>('/hr/performance', params)
    return res.data
  },
  createPerformanceReview: async (data: {
    employeeId: string
    reviewerId?: string
    reviewPeriod: string
    reviewYear: number
    craftsmanshipRating?: number
    punctualityRating?: number
    productivityRating?: number
    overallRating: number
    strengths?: string
    improvementAreas?: string
    comments?: string
    status?: string
    reviewDate?: string
  }): Promise<PerformanceReviewItem> => {
    const res = await apiClient.post<ApiResponse<PerformanceReviewItem>>('/hr/performance', data)
    return res.data
  },
  deletePerformanceReview: async (id: string): Promise<any> => {
    const res = await apiClient.delete<ApiResponse<any>>(`/hr/performance/${id}`)
    return res.data
  },

  // Training
  getTrainingPrograms: async (params?: Record<string, string>): Promise<TrainingProgramItem[]> => {
    const res = await apiClient.get<ApiResponse<TrainingProgramItem[]>>('/hr/training', params)
    return res.data
  },
  getTrainingProgram: async (id: string): Promise<TrainingProgramItem> => {
    const res = await apiClient.get<ApiResponse<TrainingProgramItem>>(`/hr/training/${id}`)
    return res.data
  },
  createTrainingProgram: async (data: {
    title: string
    category: string
    trainer?: string
    capacity?: number
    location?: string
    startDate?: string
    endDate?: string
    description?: string
  }): Promise<TrainingProgramItem> => {
    const res = await apiClient.post<ApiResponse<TrainingProgramItem>>('/hr/training', data)
    return res.data
  },
  deleteTrainingProgram: async (id: string): Promise<any> => {
    const res = await apiClient.delete<ApiResponse<any>>(`/hr/training/${id}`)
    return res.data
  },
  updateTrainingProgram: async (id: string, data: { status?: string; title?: string; branchId?: string | null }): Promise<TrainingProgramItem> => {
    const res = await apiClient.patch<ApiResponse<TrainingProgramItem>>(`/hr/training/${id}`, data)
    return res.data
  },
  enrollParticipant: async (programId: string, employeeId: string): Promise<any> => {
    const res = await apiClient.post<ApiResponse<any>>(`/hr/training/${programId}/enroll`, { employeeId })
    return res.data
  },
  updateParticipantStatus: async (programId: string, employeeId: string, data: {
    attendanceStatus?: string
    score?: number
    certificationStatus?: string
    completionDate?: string
  }): Promise<any> => {
    const res = await apiClient.post<ApiResponse<any>>(`/hr/training/${programId}/participants/${employeeId}`, data)
    return res.data
  },
  recordTrainingAttendance: async (programId: string, data: { date: string; records: Array<{ employeeId: string; status: string; checkIn?: string | null; checkOut?: string | null; notes?: string | null }> }) => {
    const res = await apiClient.post<ApiResponse<any>>(`/hr/training/${programId}/attendance`, data)
    return res.data
  },
  saveTrainingAssessment: async (programId: string, employeeId: string, data: { marks?: number | null; maxMarks?: number | null; result?: string | null; evaluator?: string | null; trainerFeedback?: string | null; completedAt?: string | null }) => {
    const res = await apiClient.put<ApiResponse<any>>(`/hr/training/${programId}/participants/${employeeId}/assessment`, data)
    return res.data
  },
  uploadTrainingCertificate: async (programId: string, employeeId: string, file: File, issueDate: string, expiryDate?: string) => {
    const form = new FormData()
    form.append('file', file)
    form.append('issueDate', issueDate)
    if (expiryDate) form.append('expiryDate', expiryDate)
    const res = await apiClient.postForm<ApiResponse<any>>(`/hr/training/${programId}/participants/${employeeId}/certificates`, form)
    return res.data
  },
  getEmployeeTrainingHistory: async (employeeId: string) => {
    const res = await apiClient.get<ApiResponse<any[]>>(`/hr/training/employees/${employeeId}/history`)
    return res.data
  },
  getTrainingReport: async (params?: Record<string, string>) => {
    const res = await apiClient.get<ApiResponse<any[]>>('/hr/training/reports', params)
    return res.data
  },
  downloadTrainingCertificate: (id: string, fileName: string) => apiClient.downloadFile(`/hr/training/certificates/${id}/file`, fileName),
  removeParticipant: async (programId: string, employeeId: string): Promise<any> => {
    const res = await apiClient.delete<ApiResponse<any>>(`/hr/training/${programId}/participants/${employeeId}`)
    return res.data
  },

  // Reports
  getReports: async (type: string, params?: Record<string, string>): Promise<any> => {
    const res = await apiClient.get<ApiResponse<any>>(`/hr/reports/${type}`, params)
    return res.data
  },

  // Base Employee, Department, Designation
  getEmployees: async (params?: Record<string, string>): Promise<any> => {
    const res = await apiClient.get<ApiResponse<any>>('/employees', params)
    return res.data
  },
  getAllAuthorizedEmployees: async (params: Record<string, string> = {}): Promise<any[]> => {
    const items: any[] = []
    let page = 1
    let totalPages = 1
    do {
      const result = await hrApi.getEmployees({ ...params, page: String(page), limit: '100' })
      const pageItems = Array.isArray(result) ? result : Array.isArray(result?.items) ? result.items : []
      items.push(...pageItems)
      totalPages = Number(result?.meta?.totalPages || 1)
      page += 1
    } while (page <= totalPages)
    return items
  },
  createEmployee: async (data: any): Promise<any> => {
    const res = await apiClient.post<ApiResponse<any>>('/employees', data)
    return res.data
  },
  getDepartments: async (params?: Record<string, string>): Promise<any> => {
    const res = await apiClient.get<ApiResponse<any>>('/departments', params)
    return res.data
  },
  createDepartment: async (data: any): Promise<any> => {
    const res = await apiClient.post<ApiResponse<any>>('/departments', data)
    return res.data
  },
  updateDepartment: async (id: string, data: any): Promise<any> => {
    const res = await apiClient.put<ApiResponse<any>>(`/departments/${id}`, data)
    return res.data
  },
  deleteDepartment: async (id: string): Promise<any> => {
    const res = await apiClient.delete<ApiResponse<any>>(`/departments/${id}`)
    return res.data
  },
  getDesignations: async (params?: Record<string, string>): Promise<any> => {
    const res = await apiClient.get<ApiResponse<any>>('/designations', params)
    return res.data
  },
  createDesignation: async (data: any): Promise<any> => {
    const res = await apiClient.post<ApiResponse<any>>('/designations', data)
    return res.data
  },
  updateDesignation: async (id: string, data: any): Promise<any> => {
    const res = await apiClient.put<ApiResponse<any>>(`/designations/${id}`, data)
    return res.data
  },
  deleteDesignation: async (id: string): Promise<any> => {
    const res = await apiClient.delete<ApiResponse<any>>(`/designations/${id}`)
    return res.data
  },
}

// ─── TanStack Query Hooks ─────────────────────────────────────────────────────

export function useHrDashboard() {
  return useQuery({
    queryKey: ['hr', 'dashboard'],
    queryFn: () => hrApi.getDashboard(),
  })
}

export function useHrAttendance(params?: {
  date?: string
  employeeId?: string
  departmentId?: string
  designationId?: string
  status?: string
  source?: string
  search?: string
  startDate?: string
  endDate?: string
  enabled?: boolean
}) {
  return useQuery({
    queryKey: ['hr', 'attendance', params],
    queryFn: () => hrApi.getAttendance(params ? Object.fromEntries(Object.entries(params).filter(([key, value]) => key !== 'enabled' && value !== undefined && value !== '')) as Record<string, string> : undefined),
    enabled: params?.enabled ?? true,
  })
}

export function useRecordAttendance() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Parameters<typeof hrApi.recordAttendance>[0]) => hrApi.recordAttendance(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'attendance'] })
      qc.invalidateQueries({ queryKey: ['hr', 'dashboard'] })
    },
  })
}

export function useAttendanceAudit(attendanceId?: string | null) {
  return useQuery({
    queryKey: ['hr', 'attendance', 'audit', attendanceId],
    queryFn: () => hrApi.getAttendanceAudit(attendanceId!),
    enabled: Boolean(attendanceId),
  })
}

export function useCorrectAttendance() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof hrApi.correctAttendance>[1] }) =>
      hrApi.correctAttendance(id, data),
    onSuccess: (_, variables) => {
      qc.invalidateQueries({ queryKey: ['hr', 'attendance'] })
      qc.invalidateQueries({ queryKey: ['hr', 'attendance', 'audit', variables.id] })
    },
  })
}

export function useRecordManualAttendance() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Parameters<typeof hrApi.recordManualAttendance>[0]) =>
      hrApi.recordManualAttendance(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'attendance'] })
      qc.invalidateQueries({ queryKey: ['hr', 'dashboard'] })
    },
  })
}

export function useAttendanceDevices(params?: { branchId?: string; deviceType?: string }) {
  return useQuery({
    queryKey: ['hr', 'attendance', 'devices', params],
    queryFn: () => hrApi.getAttendanceDevices(params),
  })
}

export function useRegisterAttendanceDevice() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Parameters<typeof hrApi.registerAttendanceDevice>[0]) =>
      hrApi.registerAttendanceDevice(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'attendance', 'devices'] })
    },
  })
}

export function useUpdateAttendanceDevice() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof hrApi.updateAttendanceDevice>[1] }) =>
      hrApi.updateAttendanceDevice(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'attendance', 'devices'] })
    },
  })
}

export function useToggleAttendanceDeviceStatus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'ACTIVE' | 'DISABLED' }) =>
      hrApi.toggleAttendanceDeviceStatus(id, status),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'attendance', 'devices'] })
    },
  })
}

export function useDeleteAttendanceDevice() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => hrApi.deleteAttendanceDevice(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'attendance', 'devices'] })
    },
  })
}

export function useTestAttendanceDevice() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => hrApi.testAttendanceDevice(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'attendance', 'devices'] })
    },
  })
}

export function useSyncAttendanceDevice() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => hrApi.syncAttendanceDevice(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'attendance'] })
      qc.invalidateQueries({ queryKey: ['hr', 'attendance', 'devices'] })
    },
  })
}

export function useSimulateAttendancePunch() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ deviceId, data }: { deviceId: string; data: Parameters<typeof hrApi.simulateAttendancePunch>[1] }) =>
      hrApi.simulateAttendancePunch(deviceId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'attendance'] })
    },
  })
}

export function useDeviceSyncLogs(deviceId?: string | null) {
  return useQuery({
    queryKey: ['hr', 'attendance', 'devices', deviceId, 'sync-logs'],
    queryFn: () => hrApi.getDeviceSyncLogs(deviceId!),
    enabled: Boolean(deviceId),
  })
}

export function useHrLeaves(params?: { employeeId?: string; status?: string; scope?: string; year?: number }) {
  return useQuery({
    queryKey: ['hr', 'leaves', params],
    queryFn: () => hrApi.getLeaves(params ? Object.fromEntries(Object.entries(params).filter(([_, v]) => v !== undefined).map(([k, v]) => [k, String(v)])) : undefined),
  })
}

export function useHrLeaveBalances(employeeId?: string, year?: number) {
  return useQuery({
    queryKey: ['hr', 'leave-balances', employeeId, year],
    queryFn: () => employeeId ? hrApi.getLeaveBalances(employeeId, year) : Promise.resolve([]),
    enabled: Boolean(employeeId),
  })
}

export function useCreateLeaveRequest() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Parameters<typeof hrApi.createLeaveRequest>[0]) => hrApi.createLeaveRequest(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'leaves'] })
      qc.invalidateQueries({ queryKey: ['hr', 'leave-balances'] })
      qc.invalidateQueries({ queryKey: ['hr', 'dashboard'] })
    },
  })
}

export function useApproveLeave() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => hrApi.approveLeave(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'leaves'] })
      qc.invalidateQueries({ queryKey: ['hr', 'leave-balances'] })
      qc.invalidateQueries({ queryKey: ['hr', 'dashboard'] })
    },
  })
}

export function useRejectLeave() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => hrApi.rejectLeave(id, reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'leaves'] })
      qc.invalidateQueries({ queryKey: ['hr', 'leave-balances'] })
      qc.invalidateQueries({ queryKey: ['hr', 'dashboard'] })
    },
  })
}

export function useCancelLeave() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => hrApi.cancelLeave(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'leaves'] })
      qc.invalidateQueries({ queryKey: ['hr', 'leave-balances'] })
      qc.invalidateQueries({ queryKey: ['hr', 'detailedLeaveBalances'] })
      qc.invalidateQueries({ queryKey: ['hr', 'visualCalendar'] })
      qc.invalidateQueries({ queryKey: ['hr', 'dashboard'] })
    },
  })
}

export function useHrPayroll(params?: { month?: number; year?: number; status?: string }) {
  return useQuery({
    queryKey: ['hr', 'payroll', params],
    queryFn: () => hrApi.getPayroll(params ? Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])) as Record<string, string> : undefined),
  })
}

export function useProcessPayroll() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Parameters<typeof hrApi.processPayroll>[0]) => hrApi.processPayroll(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'payroll'] })
    },
  })
}

export function useApprovePayroll() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => hrApi.approvePayroll(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'payroll'] })
    },
  })
}

export function useMarkPayrollPaid() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof hrApi.markPayrollPaid>[1] }) => hrApi.markPayrollPaid(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'payroll'] })
    },
  })
}

// ─── Industrial Payroll Hooks ─────────────────────────────────────────────────
export function usePayrollConfig() {
  return useQuery({
    queryKey: ['hr', 'payroll-config'],
    queryFn: () => hrApi.getPayrollConfig(),
  })
}

export function useUpdatePayrollConfig() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Parameters<typeof hrApi.updatePayrollConfig>[0]) => hrApi.updatePayrollConfig(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'payroll-config'] })
    },
  })
}

export function useSalaryStructures(params?: Record<string, string>) {
  return useQuery({
    queryKey: ['hr', 'salary-structures', params],
    queryFn: () => hrApi.getSalaryStructures(params),
  })
}

export function useSalaryStructure(employeeId?: string) {
  return useQuery({
    queryKey: ['hr', 'salary-structure', employeeId],
    queryFn: () => employeeId ? hrApi.getSalaryStructure(employeeId) : Promise.resolve(null),
    enabled: Boolean(employeeId),
  })
}

export function useSaveSalaryStructure() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Parameters<typeof hrApi.saveSalaryStructure>[0]) => hrApi.saveSalaryStructure(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'salary-structures'] })
      qc.invalidateQueries({ queryKey: ['hr', 'salary-structure'] })
    },
  })
}

export function usePayrollPeriods(year?: number) {
  return useQuery({
    queryKey: ['hr', 'payroll-periods', year],
    queryFn: () => hrApi.getPayrollPeriods(year),
  })
}

export function usePayrollPeriod(id?: string) {
  return useQuery({
    queryKey: ['hr', 'payroll-period', id],
    queryFn: () => id ? hrApi.getPayrollPeriod(id) : Promise.resolve(null),
    enabled: Boolean(id),
  })
}

export function usePeriodExceptions(id?: string) {
  return useQuery({
    queryKey: ['hr', 'payroll-exceptions', id],
    queryFn: () => id ? hrApi.getPeriodExceptions(id) : Promise.resolve([]),
    enabled: Boolean(id),
  })
}

export function useProcessIndustrialPayroll() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Parameters<typeof hrApi.processIndustrialPayroll>[0]) => hrApi.processIndustrialPayroll(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'payroll-periods'] })
      qc.invalidateQueries({ queryKey: ['hr', 'payroll-period'] })
      qc.invalidateQueries({ queryKey: ['hr', 'payroll'] })
    },
  })
}

export function useReviewPayrollPeriod() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => hrApi.reviewPayrollPeriod(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'payroll-periods'] })
      qc.invalidateQueries({ queryKey: ['hr', 'payroll-period'] })
      qc.invalidateQueries({ queryKey: ['hr', 'payroll'] })
    },
  })
}

export function useApprovePayrollPeriod() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => hrApi.approvePayrollPeriod(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'payroll-periods'] })
      qc.invalidateQueries({ queryKey: ['hr', 'payroll-period'] })
      qc.invalidateQueries({ queryKey: ['hr', 'payroll'] })
    },
  })
}

export function useLockPayrollPeriod() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => hrApi.lockPayrollPeriod(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'payroll-periods'] })
      qc.invalidateQueries({ queryKey: ['hr', 'payroll-period'] })
      qc.invalidateQueries({ queryKey: ['hr', 'payroll'] })
    },
  })
}

export function useReopenPayrollPeriod() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => hrApi.reopenPayrollPeriod(id, reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'payroll-periods'] })
      qc.invalidateQueries({ queryKey: ['hr', 'payroll-period'] })
      qc.invalidateQueries({ queryKey: ['hr', 'payroll'] })
    },
  })
}

export function useRecordSalaryPayment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Parameters<typeof hrApi.recordSalaryPayment>[0]) => hrApi.recordSalaryPayment(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'payroll-periods'] })
      qc.invalidateQueries({ queryKey: ['hr', 'payroll-period'] })
      qc.invalidateQueries({ queryKey: ['hr', 'payroll'] })
    },
  })
}

export function useRecordBulkSalaryPayment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Parameters<typeof hrApi.recordBulkSalaryPayment>[0]) => hrApi.recordBulkSalaryPayment(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'payroll-periods'] })
      qc.invalidateQueries({ queryKey: ['hr', 'payroll-period'] })
      qc.invalidateQueries({ queryKey: ['hr', 'payroll'] })
    },
  })
}

export function usePayslip(payrollRecordId?: string) {
  return useQuery({
    queryKey: ['hr', 'payslip', payrollRecordId],
    queryFn: () => payrollRecordId ? hrApi.getPayslip(payrollRecordId) : Promise.resolve(null),
    enabled: Boolean(payrollRecordId),
  })
}

export function usePayrollReportData(periodId?: string, reportType?: string) {
  return useQuery({
    queryKey: ['hr', 'payroll-report', periodId, reportType],
    queryFn: () => (periodId && reportType) ? hrApi.getPayrollReport(periodId, reportType) : Promise.resolve(null),
    enabled: Boolean(periodId && reportType),
  })
}

export function useHrShifts() {
  return useQuery({
    queryKey: ['hr', 'shifts'],
    queryFn: () => hrApi.getShifts(),
  })
}

export function useCreateShift() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Parameters<typeof hrApi.createShift>[0]) => hrApi.createShift(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'shifts'] })
    },
  })
}

export function useHrEmployeeShifts(params?: { employeeId?: string; shiftId?: string }) {
  return useQuery({
    queryKey: ['hr', 'employee-shifts', params],
    queryFn: () => hrApi.getEmployeeShifts(params ? Object.fromEntries(Object.entries(params).filter(([_, v]) => v !== undefined)) as Record<string, string> : undefined),
  })
}

export function useAssignShift() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Parameters<typeof hrApi.assignShift>[0]) => hrApi.assignShift(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'employee-shifts'] })
    },
  })
}

export function useBatchAssignShifts() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Parameters<typeof hrApi.batchAssignShifts>[0]) => hrApi.batchAssignShifts(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'employee-shifts'] })
      qc.invalidateQueries({ queryKey: ['hr', 'shifts'] })
    },
  })
}

export function useHrDocuments(params?: {
  employeeId?: string
  documentType?: string
  status?: string
  source?: string
  search?: string
}) {
  return useQuery({
    queryKey: ['hr', 'documents', params],
    queryFn: () => hrApi.getDocuments(params ? Object.fromEntries(Object.entries(params).filter(([_, v]) => v !== undefined && v !== 'ALL' && v !== '')) as Record<string, string> : undefined),
  })
}

export function useCreateDocument() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Parameters<typeof hrApi.createDocument>[0]) => hrApi.createDocument(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'documents'] })
    },
  })
}

export function useUpdateDocument() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof hrApi.updateDocument>[1] }) => hrApi.updateDocument(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'documents'] })
    },
  })
}

export function useVerifyDocument() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => hrApi.verifyDocument(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'documents'] })
    },
  })
}

export function useDeleteDocument() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => hrApi.deleteDocument(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'documents'] })
    },
  })
}

export function useHrExpenses(params?: {
  employeeId?: string
  status?: string
  category?: string
  relatedModule?: string
  startDate?: string
  endDate?: string
  search?: string
}) {
  return useQuery({
    queryKey: ['hr', 'expenses', params],
    queryFn: () => hrApi.getExpenses(params ? Object.fromEntries(Object.entries(params).filter(([_, v]) => v !== undefined && v !== '')) as Record<string, string> : undefined),
  })
}

export function useHrExpenseReferences(module: string, search?: string) {
  return useQuery({
    queryKey: ['hr', 'expense-references', module, search],
    queryFn: () => hrApi.getExpenseReferences(module, search),
    enabled: Boolean(module && module !== 'GENERAL'),
  })
}

export function useHrExpenseReport(params?: { startDate?: string; endDate?: string; status?: string; branchId?: string; relatedModule?: string }) {
  return useQuery({
    queryKey: ['hr', 'expense-report', params],
    queryFn: () => hrApi.getExpenseReport(
      params
        ? Object.fromEntries(Object.entries(params).filter(([_, value]) => value !== undefined && value !== '')) as Record<string, string>
        : undefined,
    ),
  })
}

export function useCreateExpenseClaim() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Parameters<typeof hrApi.createExpenseClaim>[0]) => hrApi.createExpenseClaim(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'expenses'] })
      qc.invalidateQueries({ queryKey: ['hr', 'expense-report'] })
    },
  })
}

export function useApproveExpenseClaim() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, options }: { id: string; options?: { approvedAmount?: number | string; remarks?: string } }) =>
      hrApi.approveExpenseClaim(id, options),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'expenses'] })
      qc.invalidateQueries({ queryKey: ['hr', 'expense-report'] })
    },
  })
}

export function useRequestExpenseCorrection() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, correctionReason }: { id: string; correctionReason: string }) =>
      hrApi.requestExpenseCorrection(id, correctionReason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'expenses'] })
      qc.invalidateQueries({ queryKey: ['hr', 'expense-report'] })
    },
  })
}

export function useResubmitExpenseClaim() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) =>
      hrApi.resubmitExpenseClaim(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'expenses'] })
      qc.invalidateQueries({ queryKey: ['hr', 'expense-report'] })
    },
  })
}

export function useRejectExpenseClaim() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => hrApi.rejectExpenseClaim(id, reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'expenses'] })
      qc.invalidateQueries({ queryKey: ['hr', 'expense-report'] })
    },
  })
}

export function useReimburseExpenseClaim() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: { id: string; paymentDate: string; paymentMethod: string; paymentReference: string; amount?: number | string; payingAccountId?: string }) => {
      const { id, ...data } = payload
      return hrApi.reimburseExpenseClaim(id, data)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'expenses'] })
      qc.invalidateQueries({ queryKey: ['hr', 'expense-report'] })
    },
  })
}

export function useReverseExpenseReimbursement() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      hrApi.reverseExpenseReimbursement(id, reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'expenses'] })
      qc.invalidateQueries({ queryKey: ['hr', 'expense-report'] })
    },
  })
}

export function useHrRecruitmentJobs(params?: { status?: string }) {
  return useQuery({
    queryKey: ['hr', 'recruitment-jobs', params],
    queryFn: () => hrApi.getRecruitmentJobs(params ? Object.fromEntries(Object.entries(params).filter(([_, v]) => v !== undefined)) as Record<string, string> : undefined),
  })
}

export function useCreateRecruitmentJob() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Parameters<typeof hrApi.createRecruitmentJob>[0]) => hrApi.createRecruitmentJob(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'recruitment-jobs'] })
    },
  })
}

export function useUpdateRecruitmentJob() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof hrApi.updateRecruitmentJob>[1] }) =>
      hrApi.updateRecruitmentJob(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'recruitment-jobs'] })
    },
  })
}

export function useCloseRecruitmentJob() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => hrApi.closeRecruitmentJob(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'recruitment-jobs'] })
    },
  })
}

export function useHrJobCandidates(params?: { jobId?: string; stage?: string; source?: string; search?: string }) {
  return useQuery({
    queryKey: ['hr', 'job-candidates', params],
    queryFn: () => hrApi.getJobCandidates(params ? Object.fromEntries(Object.entries(params).filter(([_, v]) => v !== undefined && v !== '')) as Record<string, string> : undefined),
  })
}

export function useCreateJobCandidate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Parameters<typeof hrApi.createJobCandidate>[0]) => hrApi.createJobCandidate(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'job-candidates'] })
      qc.invalidateQueries({ queryKey: ['hr', 'recruitment-jobs'] })
    },
  })
}

export function useUpdateCandidateStage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof hrApi.updateCandidateStage>[1] }) => hrApi.updateCandidateStage(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'job-candidates'] })
      qc.invalidateQueries({ queryKey: ['hr', 'recruitment-jobs'] })
    },
  })
}

export function useScheduleCandidateInterview() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof hrApi.scheduleCandidateInterview>[1] }) =>
      hrApi.scheduleCandidateInterview(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'job-candidates'] })
    },
  })
}

export function useRecordInterviewFeedback() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof hrApi.recordInterviewFeedback>[1] }) =>
      hrApi.recordInterviewFeedback(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'job-candidates'] })
    },
  })
}

export function useRejectCandidate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => hrApi.rejectCandidate(id, reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'job-candidates'] })
      qc.invalidateQueries({ queryKey: ['hr', 'recruitment-jobs'] })
    },
  })
}

export function useHireCandidate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof hrApi.hireCandidate>[1] }) =>
      hrApi.hireCandidate(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'job-candidates'] })
      qc.invalidateQueries({ queryKey: ['hr', 'onboardings'] })
      qc.invalidateQueries({ queryKey: ['employees'] })
    },
  })
}

export function useUploadCandidateResume() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, file }: { id: string; file: File }) => hrApi.uploadCandidateResume(id, file),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'job-candidates'] })
    },
  })
}

export function useDeleteCandidateResume() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => hrApi.deleteCandidateResume(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'job-candidates'] })
    },
  })
}

export function useHrPerformanceReviews(params?: { employeeId?: string; year?: number }) {
  return useQuery({
    queryKey: ['hr', 'performance-reviews', params],
    queryFn: () => hrApi.getPerformanceReviews(
      params
        ? (Object.fromEntries(
            Object.entries(params)
              .filter(([_, v]) => v !== undefined && v !== '' && v !== 'undefined' && v !== 'null')
              .map(([k, v]) => [k, String(v)])
          ) as Record<string, string>)
        : undefined
    ),
  })
}

export function useCreatePerformanceReview() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Parameters<typeof hrApi.createPerformanceReview>[0]) => hrApi.createPerformanceReview(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'performance-reviews'] })
    },
  })
}

export function useHrTrainingPrograms() {
  return useQuery({
    queryKey: ['hr', 'training-programs'],
    queryFn: () => hrApi.getTrainingPrograms(),
  })
}

export function useCreateTrainingProgram() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Parameters<typeof hrApi.createTrainingProgram>[0]) => hrApi.createTrainingProgram(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'training-programs'] })
    },
  })
}

export function useEnrollTrainingParticipant() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ programId, employeeId }: { programId: string; employeeId: string }) => hrApi.enrollParticipant(programId, employeeId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'training-programs'] })
      qc.invalidateQueries({ queryKey: ['hr', 'training-report'] })
    },
  })
}

export function useUpdateParticipantStatus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ programId, employeeId, data }: { programId: string; employeeId: string; data: Parameters<typeof hrApi.updateParticipantStatus>[2] }) => hrApi.updateParticipantStatus(programId, employeeId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'training-programs'] })
      qc.invalidateQueries({ queryKey: ['hr', 'training-report'] })
    },
  })
}

export function useRecordTrainingAttendance() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ programId, data }: { programId: string; data: Parameters<typeof hrApi.recordTrainingAttendance>[1] }) => hrApi.recordTrainingAttendance(programId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'training-programs'] })
      qc.invalidateQueries({ queryKey: ['hr', 'training-report'] })
    },
  })
}

export function useSaveTrainingAssessment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ programId, employeeId, data }: { programId: string; employeeId: string; data: Parameters<typeof hrApi.saveTrainingAssessment>[2] }) => hrApi.saveTrainingAssessment(programId, employeeId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'training-programs'] })
      qc.invalidateQueries({ queryKey: ['hr', 'training-report'] })
    },
  })
}

export function useUploadTrainingCertificate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ programId, employeeId, file, issueDate, expiryDate }: { programId: string; employeeId: string; file: File; issueDate: string; expiryDate?: string }) => hrApi.uploadTrainingCertificate(programId, employeeId, file, issueDate, expiryDate),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'training-programs'] })
      qc.invalidateQueries({ queryKey: ['hr', 'training-report'] })
    },
  })
}

export function useEmployeeTrainingHistory(employeeId?: string) {
  return useQuery({
    queryKey: ['hr', 'training-history', employeeId],
    queryFn: () => hrApi.getEmployeeTrainingHistory(employeeId!),
    enabled: Boolean(employeeId),
  })
}

export function useHrTrainingReport(params: Record<string, string>, enabled = true) {
  return useQuery({
    queryKey: ['hr', 'training-report', params],
    queryFn: () => hrApi.getTrainingReport(params),
    enabled,
  })
}

export function useRemoveTrainingParticipant() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ programId, employeeId }: { programId: string; employeeId: string }) => hrApi.removeParticipant(programId, employeeId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'training-programs'] })
    },
  })
}

export function useDeleteTrainingProgram() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => hrApi.deleteTrainingProgram(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'training-programs'] })
    },
  })
}

export function useUpdateTrainingProgram() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof hrApi.updateTrainingProgram>[1] }) => hrApi.updateTrainingProgram(id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['hr', 'training-programs'] }),
  })
}

export function useDeletePerformanceReview() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => hrApi.deletePerformanceReview(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'performance-reviews'] })
    },
  })
}

export function useHrReport(type: string, params?: Record<string, string>) {
  return useQuery({
    queryKey: ['hr', 'reports', type, params],
    queryFn: () => hrApi.getReports(type, params),
    enabled: Boolean(type),
  })
}

export function useHrEmployees(params?: Record<string, string>) {
  return useQuery({
    queryKey: ['hr', 'employees', params],
    queryFn: () => hrApi.getEmployees(params),
  })
}

export function useHrAllAuthorizedEmployees() {
  return useQuery({
    queryKey: ['hr', 'employees', 'all-authorized-branches'],
    queryFn: () => hrApi.getAllAuthorizedEmployees({ branchId: 'ALL', status: 'ACTIVE' }),
  })
}

export function useCreateHrEmployee() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: any) => hrApi.createEmployee(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'employees'] })
      qc.invalidateQueries({ queryKey: ['hr', 'dashboard'] })
    },
  })
}

export function useHrDepartments(params?: Record<string, string>) {
  return useQuery({
    queryKey: ['hr', 'departments', params],
    queryFn: () => hrApi.getDepartments(params),
  })
}

export function useCreateHrDepartment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: any) => hrApi.createDepartment(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'departments'] })
      qc.invalidateQueries({ queryKey: ['hr', 'dashboard'] })
    },
  })
}

export function useUpdateHrDepartment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => hrApi.updateDepartment(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'departments'] })
      qc.invalidateQueries({ queryKey: ['hr', 'dashboard'] })
    },
  })
}

export function useDeleteHrDepartment() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => hrApi.deleteDepartment(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'departments'] })
      qc.invalidateQueries({ queryKey: ['hr', 'dashboard'] })
    },
  })
}

export function useHrDesignations(params?: Record<string, string>) {
  return useQuery({
    queryKey: ['hr', 'designations', params],
    queryFn: () => hrApi.getDesignations(params),
  })
}

export function useCreateHrDesignation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: any) => hrApi.createDesignation(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'designations'] })
    },
  })
}

export function useUpdateHrDesignation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => hrApi.updateDesignation(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'designations'] })
    },
  })
}

export function useDeleteHrDesignation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => hrApi.deleteDesignation(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'designations'] })
    },
  })
}

// ─── Leave Enhancements & Holiday Hooks ──────────────────────────────────────

export function useCalculateLeave() {
  return useMutation({
    mutationFn: (data: {
      employeeId: string
      startDate: string
      endDate: string
      isHalfDay?: boolean
      halfDayPeriod?: string
    }) => hrApi.calculateLeave(data),
  })
}

export function useCorrectLeaveException() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => hrApi.correctLeaveException(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'leaves'] })
      qc.invalidateQueries({ queryKey: ['hr', 'leaveBalances'] })
      qc.invalidateQueries({ queryKey: ['hr', 'detailedLeaveBalances'] })
      qc.invalidateQueries({ queryKey: ['hr', 'visualCalendar'] })
      qc.invalidateQueries({ queryKey: ['hr', 'dashboard'] })
    },
  })
}

export function useDetailedLeaveBalances(params?: { employeeId?: string; year?: number }) {
  return useQuery({
    queryKey: ['hr', 'detailedLeaveBalances', params],
    queryFn: () => hrApi.getDetailedLeaveBalances(params),
  })
}

export function useAdjustLeaveBalance() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: any) => hrApi.adjustLeaveBalance(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'detailedLeaveBalances'] })
      qc.invalidateQueries({ queryKey: ['hr', 'leaveBalances'] })
    },
  })
}

export function useLeaveTypes() {
  return useQuery({
    queryKey: ['hr', 'leaveTypes'],
    queryFn: () => hrApi.getLeaveTypes(),
  })
}

export function useCreateLeaveType() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: any) => hrApi.createLeaveType(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'leaveTypes'] })
    },
  })
}

export function useUpdateLeaveType() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => hrApi.updateLeaveType(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'leaveTypes'] })
    },
  })
}

export function useVisualCalendar(params: { year: number; month: number; scope?: string }) {
  return useQuery({
    queryKey: ['hr', 'visualCalendar', params],
    queryFn: () => hrApi.getVisualCalendar(params),
  })
}

export function useHolidayCalendars(params?: { year?: number; branchId?: string }) {
  return useQuery({
    queryKey: ['hr', 'holidayCalendars', params],
    queryFn: () => hrApi.getHolidayCalendars(params),
  })
}

export function useHolidayCalendar(id?: string) {
  return useQuery({
    queryKey: ['hr', 'holidayCalendar', id],
    queryFn: () => hrApi.getHolidayCalendar(id!),
    enabled: Boolean(id),
  })
}

export function useCreateHolidayCalendar() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: any) => hrApi.createHolidayCalendar(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'holidayCalendars'] })
      qc.invalidateQueries({ queryKey: ['hr', 'holidays'] })
    },
  })
}

export function useUpdateHolidayCalendar() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => hrApi.updateHolidayCalendar(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'holidayCalendars'] })
      qc.invalidateQueries({ queryKey: ['hr', 'holidayCalendar'] })
    },
  })
}

export function useDeleteHolidayCalendar() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => hrApi.deleteHolidayCalendar(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'holidayCalendars'] })
      qc.invalidateQueries({ queryKey: ['hr', 'holidays'] })
    },
  })
}

export function useHolidays(params?: { calendarId?: string; year?: number; startDate?: string; endDate?: string }) {
  return useQuery({
    queryKey: ['hr', 'holidays', params],
    queryFn: () => hrApi.getHolidays(params),
  })
}

export function useCreateHoliday() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: any) => hrApi.createHoliday(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'holidays'] })
      qc.invalidateQueries({ queryKey: ['hr', 'holidayCalendars'] })
      qc.invalidateQueries({ queryKey: ['hr', 'holidayCalendar'] })
      qc.invalidateQueries({ queryKey: ['hr', 'visualCalendar'] })
    },
  })
}

export function useUpdateHoliday() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => hrApi.updateHoliday(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'holidays'] })
      qc.invalidateQueries({ queryKey: ['hr', 'holidayCalendars'] })
      qc.invalidateQueries({ queryKey: ['hr', 'holidayCalendar'] })
      qc.invalidateQueries({ queryKey: ['hr', 'visualCalendar'] })
    },
  })
}

export function useDeleteHoliday() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => hrApi.deleteHoliday(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'holidays'] })
      qc.invalidateQueries({ queryKey: ['hr', 'holidayCalendars'] })
      qc.invalidateQueries({ queryKey: ['hr', 'holidayCalendar'] })
      qc.invalidateQueries({ queryKey: ['hr', 'visualCalendar'] })
    },
  })
}

// ─── Employee Onboarding Types & Hooks ─────────────────────────────────────────

export interface EmployeeOnboardingItem {
  id: string
  companyId: string
  branchId?: string | null
  departmentId: string
  designationId: string
  name: string
  email: string
  phone: string
  normalizedPhone: string
  workerCategory?: string
  status: string
  verificationStatus: string
  emailVerified: boolean
  phoneVerified: boolean
  emailDeliveryStatus: string
  whatsappDeliveryStatus: string
  invitationSentAt?: string | null
  tokenExpiresAt?: string | null
  submittedAt?: string | null
  reviewedAt?: string | null
  reviewedById?: string | null
  rejectionReason?: string | null
  hiredAt?: string | null
  employeeId?: string | null
  createdAt: string
  updatedAt: string
  department?: { id: string; name: string } | null
  designation?: { id: string; name: string } | null
  googleFormConfigured?: boolean
  googleFormUrl?: string | null
  googleFormSubmitted?: boolean
  googleFormResponseId?: string | null
  googleFormSubmittedAt?: string | null
  correctionRound?: number
  documents?: OnboardingDocumentItem[]
  bankDetails?: {
    accountHolderName: string
    maskedAccountNumber: string
    ifscCode: string
    bankName?: string
    branchName?: string
  } | null
  auditLogs?: Array<{
    id: string
    action: string
    performedBy?: string | null
    performedByName?: string | null
    details?: any
    reason?: string | null
    createdAt: string
  }>
}

export interface OnboardingDocumentItem {
  id: string
  onboardingId?: string
  documentType: 'PASSPORT_PHOTO' | 'AADHAAR_FRONT' | 'AADHAAR_BACK' | 'PAN_FRONT' | 'PAN_BACK' | 'BANK_BOOK'
  fileName: string
  fileSize: number
  mimeType?: string
  status: 'PENDING_VERIFICATION' | 'APPROVED' | 'REJECTED'
  rejectionReason?: string | null
  version: number
  isLatest?: boolean
  correctionRound?: number | null
  verifiedAt?: string | null
  verifiedById?: string | null
  createdAt: string
}

export interface DeliveryChannelStatus {
  status:
    | 'SENT'
    | 'SENT_TO_PROVIDER'
    | 'NOT_CONFIGURED'
    | 'TRIAL_NOT_CONFIGURED'
    | 'SANDBOX_RECIPIENT_REQUIRED'
    | 'WAITING_MANUAL_SEND'
    | 'FAILED'
    | 'PENDING'
  message?: string
  recipient?: string
}

export interface InvitationDeliveryResult {
  email: DeliveryChannelStatus
  whatsapp: DeliveryChannelStatus
}

export interface CreateInviteResponse {
  onboarding: EmployeeOnboardingItem
  onboardingLink: string
  fullOnboardingUrl?: string
  token: string
  tokenExpiresAt?: string
  delivery?: InvitationDeliveryResult
}

export interface ResendInviteResponse {
  token: string
  tokenExpiresAt?: string
  onboardingLink: string
  fullOnboardingUrl?: string
  delivery?: InvitationDeliveryResult
  onboarding?: EmployeeOnboardingItem
}

export interface RetryDeliveryResponse {
  channel: 'email' | 'whatsapp'
  delivery: DeliveryChannelStatus
  token: string
  tokenExpiresAt: string
  onboardingLink: string
  fullOnboardingUrl: string
  onboarding: EmployeeOnboardingItem
}

export const onboardingApi = {
  getOnboardings: async (params?: { status?: string; search?: string; page?: number; limit?: number }) => {
    const queryParams: Record<string, string> = {}
    if (params?.status) queryParams.status = params.status
    if (params?.search) queryParams.search = params.search
    if (params?.page) queryParams.page = String(params.page)
    if (params?.limit) queryParams.limit = String(params.limit)

    const res = await apiClient.get<ApiResponse<EmployeeOnboardingItem[]>>('/employees/onboarding', queryParams)
    return res.data ?? []
  },

  getOnboardingById: async (id: string) => {
    const res = await apiClient.get<ApiResponse<EmployeeOnboardingItem>>(`/employees/onboarding/${id}`)
    return res.data
  },

  getOnboardingDocuments: async (id: string) => {
    const res = await apiClient.get<ApiResponse<OnboardingDocumentItem[]>>(`/employees/onboarding/${id}/documents`)
    return res.data ?? []
  },

  createInvite: async (data: {
    name: string
    email: string
    phone: string
    departmentId: string
    designationId: string
    workerCategory?: string
    companyId?: string
    branchId?: string
  }) => {
    const res = await apiClient.post<ApiResponse<CreateInviteResponse>>(
      '/employees/onboarding/invite',
      data,
    )
    return res.data
  },

  sendInvite: async (id: string, token?: string) => {
    const res = await apiClient.post<ApiResponse<ResendInviteResponse>>(`/employees/onboarding/${id}/send-invite`, { token })
    return res.data
  },

  resendInvite: async (id: string) => {
    const res = await apiClient.post<ApiResponse<ResendInviteResponse>>(`/employees/onboarding/${id}/resend-invite`)
    return res.data
  },

  deleteOnboarding: async (id: string) => {
    const res = await apiClient.delete<ApiResponse<{ success: boolean; message: string }>>(`/employees/onboarding/${id}`)
    return res.data
  },

  retryEmail: async (id: string, token?: string) => {
    const res = await apiClient.post<ApiResponse<RetryDeliveryResponse>>(`/employees/onboarding/${id}/retry-email`, { token })
    return res.data
  },

  retryWhatsApp: async (id: string, token?: string) => {
    const res = await apiClient.post<ApiResponse<RetryDeliveryResponse>>(`/employees/onboarding/${id}/retry-whatsapp`, { token })
    return res.data
  },

  recordManualWhatsAppOpened: async (id: string) => {
    const res = await apiClient.post<ApiResponse<EmployeeOnboardingItem>>(`/employees/onboarding/${id}/manual-whatsapp-opened`)
    return res.data
  },

  verifyDocument: async (id: string, docId: string, action: 'APPROVE' | 'REJECT', rejectionReason?: string) => {
    const res = await apiClient.post<ApiResponse<{ success: boolean; action: string }>>(
      `/employees/onboarding/${id}/documents/${docId}/verify`,
      { action, rejectionReason },
    )
    return res.data
  },

  verifyOverall: async (id: string) => {
    const res = await apiClient.post<ApiResponse<{ success: boolean; status: string }>>(`/employees/onboarding/${id}/verify`)
    return res.data
  },

  rejectOverall: async (id: string, reason: string) => {
    const res = await apiClient.post<ApiResponse<{ success: boolean; status: string }>>(`/employees/onboarding/${id}/reject`, { reason })
    return res.data
  },

  hireEmployee: async (id: string, dateOfJoining?: string) => {
    const res = await apiClient.post<ApiResponse<any>>(`/employees/onboarding/${id}/hire`, { dateOfJoining })
    return res.data
  },

  checkEmail: async (email: string, companyId?: string) => {
    const queryParams: Record<string, string> = { email }
    if (companyId) queryParams.companyId = companyId
    const res = await apiClient.get<ApiResponse<{ available: boolean }>>('/employees/onboarding/check-email', queryParams)
    return res.data?.available ?? true
  },

  checkPhone: async (phone: string, companyId?: string) => {
    const queryParams: Record<string, string> = { phone }
    if (companyId) queryParams.companyId = companyId
    const res = await apiClient.get<ApiResponse<{ available: boolean }>>('/employees/onboarding/check-phone', queryParams)
    return res.data?.available ?? true
  },

  recordGoogleFormResponse: async (id: string, responseId?: string, submittedAt?: string) => {
    const res = await apiClient.post<ApiResponse<EmployeeOnboardingItem>>(
      `/employees/onboarding/${id}/google-form-response`,
      { responseId, submittedAt }
    )
    return res.data
  },
}

export function useOnboardings(params?: { status?: string; search?: string }) {
  return useQuery({
    queryKey: ['hr', 'onboardings', params],
    queryFn: () => onboardingApi.getOnboardings(params),
  })
}

export function useOnboardingDetails(id: string | null) {
  return useQuery({
    queryKey: ['hr', 'onboarding', id],
    queryFn: () => (id ? onboardingApi.getOnboardingById(id) : null),
    enabled: Boolean(id),
  })
}

export function useCreateOnboardingInvite() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Parameters<typeof onboardingApi.createInvite>[0]) => onboardingApi.createInvite(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'onboardings'] })
      qc.invalidateQueries({ queryKey: ['employees'] })
    },
  })
}

export function useResendOnboardingInvite() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => onboardingApi.resendInvite(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'onboardings'] })
    },
  })
}

export function useRetryOnboardingEmail() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, token }: { id: string; token?: string }) => onboardingApi.retryEmail(id, token),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ['hr', 'onboardings'] })
      qc.invalidateQueries({ queryKey: ['hr', 'onboarding', variables.id] })
    },
  })
}

export function useRetryOnboardingWhatsApp() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, token }: { id: string; token?: string }) => onboardingApi.retryWhatsApp(id, token),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ['hr', 'onboardings'] })
      qc.invalidateQueries({ queryKey: ['hr', 'onboarding', variables.id] })
    },
  })
}

export function useRecordManualWhatsAppOpened() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => onboardingApi.recordManualWhatsAppOpened(id),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: ['hr', 'onboardings'] })
      qc.invalidateQueries({ queryKey: ['hr', 'onboarding', id] })
    },
  })
}

export function useVerifyOnboardingDocument() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, docId, action, rejectionReason }: { id: string; docId: string; action: 'APPROVE' | 'REJECT'; rejectionReason?: string }) =>
      onboardingApi.verifyDocument(id, docId, action, rejectionReason),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ['hr', 'onboardings'] })
      qc.invalidateQueries({ queryKey: ['hr', 'onboarding', variables.id] })
    },
  })
}

export function useVerifyOnboardingOverall() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => onboardingApi.verifyOverall(id),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: ['hr', 'onboardings'] })
      qc.invalidateQueries({ queryKey: ['hr', 'onboarding', id] })
    },
  })
}

export function useRejectOnboardingOverall() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => onboardingApi.rejectOverall(id, reason),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ['hr', 'onboardings'] })
      qc.invalidateQueries({ queryKey: ['hr', 'onboarding', variables.id] })
    },
  })
}

export function useHireOnboardedEmployee() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, dateOfJoining }: { id: string; dateOfJoining?: string }) => onboardingApi.hireEmployee(id, dateOfJoining),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['hr', 'onboardings'] })
      qc.invalidateQueries({ queryKey: ['employees'] })
      qc.invalidateQueries({ queryKey: ['hr', 'employees'] })
    },
  })
}

export function useSendOnboardingInvite() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, token }: { id: string; token?: string }) => onboardingApi.sendInvite(id, token),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ['hr', 'onboardings'] })
      qc.invalidateQueries({ queryKey: ['hr', 'onboarding', variables.id] })
    },
  })
}

export function useDeleteOnboarding() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => onboardingApi.deleteOnboarding(id),
    onSuccess: (_data, id) => {
      qc.invalidateQueries({ queryKey: ['hr', 'onboardings'] })
      qc.invalidateQueries({ queryKey: ['hr', 'onboarding', id] })
    },
  })
}

export function useRecordGoogleFormResponse() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, responseId, submittedAt }: { id: string; responseId?: string; submittedAt?: string }) =>
      onboardingApi.recordGoogleFormResponse(id, responseId, submittedAt),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ['hr', 'onboardings'] })
      qc.invalidateQueries({ queryKey: ['hr', 'onboarding', variables.id] })
    },
  })
}



