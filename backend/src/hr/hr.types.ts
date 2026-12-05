export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'HALF_DAY' | 'LEAVE' | 'HOLIDAY' | 'WEEK_OFF'
export type LeaveType = 'CASUAL' | 'SICK' | 'EARNED' | 'UNPAID' | 'MATERNITY' | 'PATERNITY' | 'COMP_OFF'
export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED'
export type PayrollStatus = 'DRAFT' | 'PROCESSING' | 'PROCESSED' | 'PAID' | 'CANCELLED'
export type DocumentType = 'AADHAAR' | 'PAN' | 'PASSPORT' | 'CONTRACT' | 'EMPLOYMENT_CONTRACT' | 'NDA' | 'CERTIFICATE' | 'POLICE_VERIFICATION' | 'OTHER'
export type ExpenseCategory =
  | 'TRAVEL'
  | 'HOTEL'
  | 'FOOD'
  | 'CLIENT_MEETING'
  | 'SUPPLIER_VISIT'
  | 'DIAMOND_INSPECTION'
  | 'GOLD_PROCUREMENT'
  | 'MANUFACTURING_KARIGAR'
  | 'STOCK_INSPECTION'
  | 'TRAINING_EVENT'
  | 'OFFICE_EXPENSE'
  | 'OTHER'
  | 'CLIENT_VISIT'
  | 'LODGING'
  | 'TOOLS'
export type ExpenseStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'PAYMENT_PENDING'
  | 'PARTIALLY_REIMBURSED'
  | 'REIMBURSED'
  | 'CORRECTION_REQUESTED'
  | 'REJECTED'
  | 'CANCELLED'
export type ExpensePaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'UPI' | 'CHEQUE' | 'CARD'
export type ExpenseModule =
  | 'SALES'
  | 'CRM'
  | 'PROCUREMENT'
  | 'DIAMOND_GEMSTONES'
  | 'MANUFACTURING'
  | 'INVENTORY'
  | 'HR'
  | 'GENERAL'
export type CandidateStage =
  | 'APPLIED'
  | 'SCREENING'
  | 'SHORTLISTED'
  | 'INTERVIEW_SCHEDULED'
  | 'INTERVIEW_COMPLETED'
  | 'SELECTED'
  | 'ONBOARDING_PENDING'
  | 'HIRED'
  | 'REJECTED'
export type JobStatus = 'DRAFT' | 'OPEN' | 'ON_HOLD' | 'CLOSED'
export type TrainingCategory = 'CRAFTSMANSHIP' | 'SAFETY' | 'GEMOLOGY' | 'POS' | 'COMPLIANCE' | 'SOFTWARE' | 'SALES'
export type TrainingStatus = 'PLANNED' | 'ONGOING' | 'COMPLETED' | 'CANCELLED'

export interface AttendanceFilters {
  employeeId?: string | undefined
  date?: string | undefined
  startDate?: string | undefined
  endDate?: string | undefined
  departmentId?: string | undefined
  designationId?: string | undefined
  status?: AttendanceStatus | undefined
  source?: string | undefined
  search?: string | undefined
}

export interface RecordAttendanceDto {
  employeeId: string
  date: string // YYYY-MM-DD
  checkIn?: string | null | undefined
  checkOut?: string | null | undefined
  status?: AttendanceStatus | undefined
  workHours?: number | undefined
  overtimeHours?: number | undefined
  remarks?: string | undefined
}

export interface CreateLeaveRequestDto {
  employeeId: string
  leaveType: LeaveType
  startDate: string // YYYY-MM-DD
  endDate: string // YYYY-MM-DD
  totalDays: number
  reason: string
}

export interface ProcessPayrollDto {
  employeeId: string
  month: number
  year: number
  basicSalary: number | string
  allowances?: number | string | undefined
  overtimePay?: number | string | undefined
  incentives?: number | string | undefined
  pfDeduction?: number | string | undefined
  esiDeduction?: number | string | undefined
  taxDeduction?: number | string | undefined
  advances?: number | string | undefined
  otherDeductions?: number | string | undefined
  remarks?: string | undefined
}

export interface CreateShiftDto {
  name: string
  startTime: string // HH:mm
  endTime: string // HH:mm
  graceMinutes?: number | undefined
}

export interface AssignShiftDto {
  employeeId: string
  shiftId: string
  effectiveFrom: string // YYYY-MM-DD
  effectiveTo?: string | null | undefined
}

export interface BatchAssignShiftsDto {
  effectiveFrom: string // YYYY-MM-DD
  effectiveTo?: string | null | undefined
  allocations: Array<{
    employeeId: string
    shiftId: string
  }>
}

export interface CreateEmployeeDocumentDto {
  employeeId: string
  documentType: DocumentType
  documentNumber?: string | null | undefined
  documentName: string
  fileUrl: string
  expiryDate?: string | null | undefined
}

export interface UpdateEmployeeDocumentDto {
  documentType?: DocumentType | undefined
  documentNumber?: string | null | undefined
  documentName?: string | undefined
  fileUrl?: string | undefined
  expiryDate?: string | null | undefined
}

export interface ExpenseClaimItemDto {
  description: string
  category?: string | undefined
  date?: string | undefined
  amount: number | string
  taxAmount?: number | string | undefined
  receiptUrl?: string | undefined
  remarks?: string | undefined
}

export interface CreateExpenseClaimDto {
  employeeId: string
  attendanceRecordId?: string | null | undefined
  title: string
  category: ExpenseCategory
  businessPurpose?: string | undefined
  expenseDate?: string | undefined
  amount: number | string
  taxAmount?: number | string | undefined
  receiptUrl?: string | null | undefined
  remarks?: string | null | undefined

  relatedModule?: ExpenseModule | undefined
  relatedEntityType?: string | undefined
  relatedEntityId?: string | undefined
  relatedReference?: string | undefined
  duplicateOverrideReason?: string | undefined
  items?: ExpenseClaimItemDto[] | undefined
}

export interface ExpenseReportFilters {
  startDate?: string | undefined
  endDate?: string | undefined
  employeeId?: string | undefined
  category?: ExpenseCategory | undefined
  status?: string | undefined
  branchId?: string | undefined
  relatedModule?: ExpenseModule | undefined
}

export interface CreateRecruitmentJobDto {
  title?: string | undefined
  departmentId: string
  designationId: string
  branchId?: string | null | undefined
  openings?: number | undefined
  employmentType?: string | undefined
  location?: string | undefined
  experienceYears?: string | undefined
  jobDescription?: string | undefined
  requirements?: string | undefined
  openingDate?: string | null | undefined
  closingDate?: string | null | undefined
  status?: 'DRAFT' | 'OPEN' | 'ON_HOLD' | 'CLOSED' | undefined
  createdBy?: string | null | undefined
}

export interface UpdateRecruitmentJobDto {
  title?: string | undefined
  departmentId?: string | null | undefined
  designationId?: string | null | undefined
  branchId?: string | null | undefined
  openings?: number | undefined
  employmentType?: string | undefined
  location?: string | undefined
  experienceYears?: string | undefined
  jobDescription?: string | undefined
  requirements?: string | undefined
  openingDate?: string | null | undefined
  closingDate?: string | null | undefined
  status?: 'DRAFT' | 'OPEN' | 'ON_HOLD' | 'CLOSED' | undefined
}

export type CandidateSource = 'ONLINE' | 'WALK_IN' | 'EMAIL' | 'REFERRAL'

export interface CandidateResumeMetadata {
  resumeFileName?: string | null
  resumeFilePath?: string | null
  resumeMimeType?: string | null
  resumeFileSize?: number | null
  resumeUploadedBy?: string | null
  resumeUploadedAt?: Date | null
}

export interface CreateCandidateDto {
  jobId?: string | null | undefined
  name: string
  email: string
  phone: string
  source?: CandidateSource | undefined
  currentRole?: string | undefined
  skills?: string | undefined
  resumeUrl?: string | undefined
  resumeFileName?: string | null | undefined
  resumeFilePath?: string | null | undefined
  resumeMimeType?: string | null | undefined
  resumeFileSize?: number | null | undefined
  resumeUploadedBy?: string | null | undefined
  resumeUploadedAt?: Date | null | undefined
  interviewNotes?: string | undefined
}

export interface ScheduleInterviewDto {
  interviewDate: string
  interviewTime?: string | undefined
  interviewerId?: string | null | undefined
  notes?: string | undefined
}

export interface InterviewFeedbackDto {
  rating: number
  feedback: string
}

export interface RejectCandidateDto {
  reason: string
}

export interface HireCandidateDto {
  departmentId?: string | null | undefined
  designationId?: string | null | undefined
  branchId?: string | null | undefined
  workerCategory?: 'PERMANENT_EMPLOYEE' | 'CONTRACT_WORKER' | undefined
  dateOfJoining?: string | undefined
}

export interface CreatePerformanceReviewDto {
  employeeId: string
  reviewerId?: string | null | undefined
  reviewPeriod: string
  reviewYear: number
  craftsmanshipRating?: number | undefined
  punctualityRating?: number | undefined
  productivityRating?: number | undefined
  overallRating: number
  strengths?: string | undefined
  improvementAreas?: string | undefined
  comments?: string | undefined
  status?: 'DRAFT' | 'SUBMITTED' | 'FINALIZED' | undefined
  reviewDate?: string | undefined
}

export interface CreateTrainingProgramDto {
  title: string
  category: TrainingCategory
  trainer?: string | undefined
  capacity?: number | undefined
  location?: string | undefined
  startDate?: string | null | undefined
  endDate?: string | null | undefined
  description?: string | undefined
  branchId?: string | null | undefined
}

export interface EnrollParticipantDto {
  employeeId: string
}

