import { z } from 'zod'

export const listAttendanceQuerySchema = z.object({
  employeeId: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format').optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be in YYYY-MM-DD format').optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'End date must be in YYYY-MM-DD format').optional(),
  departmentId: z.string().optional(),
  designationId: z.string().optional(),
  status: z.enum(['PRESENT', 'ABSENT', 'HALF_DAY', 'LEAVE', 'HOLIDAY', 'WEEK_OFF']).optional(),
  search: z.string().optional(),
})

export const recordAttendanceSchema = z.object({
  employeeId: z.string().min(1, 'Employee ID is required'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'),
  checkIn: z.string().datetime().optional().nullable(),
  checkOut: z.string().datetime().optional().nullable(),
  status: z.enum(['PRESENT', 'ABSENT', 'HALF_DAY', 'LEAVE', 'HOLIDAY', 'WEEK_OFF']).optional(),
  workHours: z.number().min(0).max(24).optional(),
  overtimeHours: z.number().min(0).max(24).optional(),
  remarks: z.string().max(500).optional(),
})

export const createLeaveRequestSchema = z.object({
  employeeId: z.string().min(1, 'Employee ID is required'),
  leaveType: z.string().min(1, 'Leave type is required'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be in YYYY-MM-DD format'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'End date must be in YYYY-MM-DD format'),
  totalDays: z.number().positive('Total days must be positive').optional(),
  reason: z.string().min(3, 'Reason must be at least 3 characters'),
  isHalfDay: z.boolean().optional(),
  halfDayPeriod: z.enum(['FIRST_HALF', 'SECOND_HALF']).optional(),
})

export const calculateLeaveSchema = z.object({
  employeeId: z.string().min(1, 'Employee ID is required'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be in YYYY-MM-DD format'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'End date must be in YYYY-MM-DD format'),
  isHalfDay: z.boolean().optional(),
  halfDayPeriod: z.enum(['FIRST_HALF', 'SECOND_HALF']).optional(),
})

export const correctLeaveExceptionSchema = z.object({
  newStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be in YYYY-MM-DD format').optional(),
  newEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'End date must be in YYYY-MM-DD format').optional(),
  newStatus: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']).optional(),
  newLeaveType: z.string().optional(),
  isHalfDay: z.boolean().optional(),
  halfDayPeriod: z.enum(['FIRST_HALF', 'SECOND_HALF']).optional(),
  reason: z.string().min(3, 'Correction reason is required'),
})

export const adjustLeaveBalanceSchema = z.object({
  employeeId: z.string().min(1, 'Employee ID is required'),
  year: z.number().int().min(2000).max(2100),
  leaveType: z.string().min(1, 'Leave type is required'),
  openingDays: z.number().min(0).optional(),
  accruedDays: z.number().min(0).optional(),
  allocatedDays: z.number().min(0).optional(),
  remarks: z.string().optional(),
})

export const createHolidayCalendarSchema = z.object({
  name: z.string().min(2, 'Calendar name must be at least 2 characters'),
  year: z.number().int().min(2000).max(2100),
  branchId: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  isDefault: z.boolean().optional(),
})

export const updateHolidayCalendarSchema = z.object({
  name: z.string().min(2).optional(),
  year: z.number().int().min(2000).max(2100).optional(),
  branchId: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  isDefault: z.boolean().optional(),
  isActive: z.boolean().optional(),
})

export const createHolidaySchema = z.object({
  holidayCalendarId: z.string().min(1, 'Holiday calendar ID is required'),
  name: z.string().min(2, 'Holiday name must be at least 2 characters'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'),
  type: z.enum(['PUBLIC', 'NATIONAL', 'FESTIVAL', 'COMPANY', 'OPTIONAL', 'SPECIAL']).optional(),
  description: z.string().optional().nullable(),
  isActive: z.boolean().optional(),
})

export const updateHolidaySchema = z.object({
  name: z.string().min(2).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  type: z.enum(['PUBLIC', 'NATIONAL', 'FESTIVAL', 'COMPANY', 'OPTIONAL', 'SPECIAL']).optional(),
  description: z.string().optional().nullable(),
  isActive: z.boolean().optional(),
})

export const createLeaveTypeSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  code: z.string().min(2, 'Code must be at least 2 characters').max(50),
  description: z.string().optional().nullable(),
  daysPerYear: z.number().min(0).optional(),
  isPaid: z.boolean().optional(),
  requiresApproval: z.boolean().optional(),
  carryForwardLimit: z.number().min(0).optional(),
})

export const updateLeaveTypeSchema = z.object({
  name: z.string().min(2).optional(),
  description: z.string().optional().nullable(),
  daysPerYear: z.number().min(0).optional(),
  isPaid: z.boolean().optional(),
  requiresApproval: z.boolean().optional(),
  carryForwardLimit: z.number().min(0).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
})

export const rejectLeaveSchema = z.object({
  rejectionReason: z.string().min(3, 'Rejection reason is required'),
})

export const processPayrollSchema = z.object({
  employeeId: z.string().min(1, 'Employee ID is required'),
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2000).max(2100),
  basicSalary: z.union([z.number().min(0), z.string()]),
  allowances: z.union([z.number().min(0), z.string()]).optional(),
  overtimePay: z.union([z.number().min(0), z.string()]).optional(),
  incentives: z.union([z.number().min(0), z.string()]).optional(),
  pfDeduction: z.union([z.number().min(0), z.string()]).optional(),
  esiDeduction: z.union([z.number().min(0), z.string()]).optional(),
  taxDeduction: z.union([z.number().min(0), z.string()]).optional(),
  advances: z.union([z.number().min(0), z.string()]).optional(),
  otherDeductions: z.union([z.number().min(0), z.string()]).optional(),
  remarks: z.string().max(500).optional(),
})

export const markPayrollPaidSchema = z.object({
  paymentDate: z.string().optional(),
  paymentMethod: z.string().min(1, 'Payment method is required'),
  paymentRef: z.string().optional(),
})

export const createShiftSchema = z.object({
  name: z.string().min(2).max(100),
  startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Start time must be HH:mm'),
  endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'End time must be HH:mm'),
  graceMinutes: z.number().int().min(0).max(120).optional(),
})

export const assignShiftSchema = z.object({
  employeeId: z.string().min(1, 'Employee ID is required'),
  shiftId: z.string().min(1, 'Shift ID is required'),
  effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Effective from must be YYYY-MM-DD'),
  effectiveTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Effective to must be YYYY-MM-DD').optional().nullable(),
})

export const batchAssignShiftsSchema = z.object({
  effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Effective from must be YYYY-MM-DD'),
  effectiveTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Effective to must be YYYY-MM-DD').optional().nullable(),
  allocations: z.array(
    z.object({
      employeeId: z.string().min(1, 'Employee ID is required'),
      shiftId: z.string().min(1, 'Shift ID is required'),
    })
  ).min(1, 'At least one allocation is required'),
})

export const createEmployeeDocumentSchema = z.object({
  employeeId: z.string().min(1, 'Employee ID is required'),
  documentType: z.enum(['AADHAAR', 'PAN', 'PASSPORT', 'CONTRACT', 'EMPLOYMENT_CONTRACT', 'NDA', 'CERTIFICATE', 'POLICE_VERIFICATION', 'OTHER']),
  documentNumber: z.string().max(100).optional().nullable(),
  documentName: z.string().min(2).max(200),
  fileUrl: z.string().optional(),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expiry date must be YYYY-MM-DD').optional().nullable(),
})

export const updateEmployeeDocumentSchema = z.object({
  documentType: z.enum(['AADHAAR', 'PAN', 'PASSPORT', 'CONTRACT', 'EMPLOYMENT_CONTRACT', 'NDA', 'CERTIFICATE', 'POLICE_VERIFICATION', 'OTHER']).optional(),
  documentNumber: z.string().max(100).optional().nullable(),
  documentName: z.string().min(2).max(200).optional(),
  fileUrl: z.string().optional(),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expiry date must be YYYY-MM-DD').optional().nullable(),
})

export const EXPENSE_CATEGORIES = [
  'TRAVEL',
  'HOTEL',
  'FOOD',
  'CLIENT_MEETING',
  'SUPPLIER_VISIT',
  'DIAMOND_INSPECTION',
  'GOLD_PROCUREMENT',
  'MANUFACTURING_KARIGAR',
  'STOCK_INSPECTION',
  'TRAINING_EVENT',
  'OFFICE_EXPENSE',
  'OTHER',
  // Backwards compatibility
  'CLIENT_VISIT',
  'LODGING',
  'TOOLS',
] as const

export const EXPENSE_MODULES = [
  'SALES',
  'CRM',
  'PROCUREMENT',
  'DIAMOND_GEMSTONES',
  'MANUFACTURING',
  'INVENTORY',
  'HR',
  'GENERAL',
] as const

export const expenseClaimItemSchema = z.object({
  description: z.string().min(1, 'Description is required'),
  category: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD').optional(),
  amount: z.union([z.number().positive(), z.string()]),
  taxAmount: z.union([z.number().min(0), z.string()]).optional(),
  receiptUrl: z.string().optional(),
  remarks: z.string().max(500).optional(),
})

export const createExpenseClaimSchema = z.object({
  employeeId: z.string().min(1, 'Employee ID is required'),
  attendanceRecordId: z.string().min(1).optional().nullable(),
  title: z.string().min(3).max(200),
  category: z.enum(EXPENSE_CATEGORIES),
  businessPurpose: z.string().max(1000).optional(),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expense date must be YYYY-MM-DD').optional(),
  amount: z.union([z.number().positive(), z.string()]),
  taxAmount: z.union([z.number().min(0), z.string()]).optional(),
  receiptUrl: z.string().optional().nullable(),
  remarks: z.string().max(500).optional().nullable(),

  // Related Business Activity
  relatedModule: z.enum(EXPENSE_MODULES).optional(),
  relatedEntityType: z.string().optional(),
  relatedEntityId: z.string().optional(),
  relatedReference: z.string().optional(),

  // Duplicate Override
  duplicateOverrideReason: z.string().max(500).optional(),

  // Multi-item support
  items: z.array(expenseClaimItemSchema).optional(),
})

export const approveExpenseClaimSchema = z.object({
  approvedAmount: z.union([z.number().positive(), z.string()]).optional(),
  remarks: z.string().max(500).optional(),
})

export const rejectExpenseClaimSchema = z.object({
  rejectionReason: z.string().trim().min(3, 'Rejection reason is required').max(500),
})

export const requestCorrectionSchema = z.object({
  correctionReason: z.string().trim().min(3, 'Correction reason is required').max(500),
})

export const reimburseExpenseClaimSchema = z.object({
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Payment date must be YYYY-MM-DD'),
  paymentMethod: z.enum(['CASH', 'BANK_TRANSFER', 'UPI', 'CHEQUE', 'CARD']),
  paymentReference: z.string().trim().min(1, 'Payment reference is required').max(120),
  amount: z.union([z.number().positive(), z.string()]).optional(),
  payingAccountId: z.string().optional(),
})

export const reverseReimbursementSchema = z.object({
  reason: z.string().trim().min(3, 'Reversal reason is required').max(500),
})

export const expenseReportQuerySchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  employeeId: z.string().min(1).optional(),
  category: z.enum(EXPENSE_CATEGORIES).optional(),
  status: z.string().optional(),
  branchId: z.string().optional(),
  relatedModule: z.enum(EXPENSE_MODULES).optional(),
})

export const createRecruitmentJobSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  departmentId: z.string().min(1, 'Department is required'),
  designationId: z.string().min(1, 'Designation is required'),
  branchId: z.string().optional().nullable(),
  openings: z.number().int().min(1).default(1),
  employmentType: z.string().optional(),
  location: z.string().optional(),
  experienceYears: z.string().optional(),
  jobDescription: z.string().optional(),
  requirements: z.string().optional(),
  openingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  closingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  status: z.enum(['DRAFT', 'OPEN', 'ON_HOLD', 'CLOSED']).optional(),
})

export const updateRecruitmentJobSchema = z.object({
  title: z.string().min(3).max(200).optional(),
  departmentId: z.string().optional().nullable(),
  designationId: z.string().optional().nullable(),
  branchId: z.string().optional().nullable(),
  openings: z.number().int().min(1).optional(),
  employmentType: z.string().optional(),
  location: z.string().optional(),
  experienceYears: z.string().optional(),
  jobDescription: z.string().optional(),
  requirements: z.string().optional(),
  openingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  closingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  status: z.enum(['DRAFT', 'OPEN', 'ON_HOLD', 'CLOSED']).optional(),
})

export const createJobCandidateSchema = z.object({
  jobId: z.string().optional().nullable(),
  name: z.string().min(2).max(100),
  email: z.string().email(),
  phone: z.string().min(10).max(15),
  source: z.enum(['ONLINE', 'WALK_IN', 'EMAIL', 'REFERRAL']).optional(),
  currentRole: z.string().optional(),
  skills: z.string().optional(),
  resumeUrl: z.string().optional(),
  resumeFileName: z.string().optional().nullable(),
  resumeFilePath: z.string().optional().nullable(),
  resumeMimeType: z.string().optional().nullable(),
  resumeFileSize: z.number().optional().nullable(),
  resumeUploadedBy: z.string().optional().nullable(),
  interviewNotes: z.string().optional(),
})

export const updateCandidateStageSchema = z.object({
  stage: z.enum([
    'APPLIED',
    'SCREENING',
    'SHORTLISTED',
    'INTERVIEW_SCHEDULED',
    'INTERVIEW_COMPLETED',
    'SELECTED',
    'ONBOARDING_PENDING',
    'HIRED',
    'REJECTED',
  ]),
  rating: z.number().int().min(1).max(5).optional(),
  interviewNotes: z.string().optional(),
  rejectionReason: z.string().optional(),
})

export const scheduleInterviewSchema = z.object({
  interviewDate: z.string().min(4),
  interviewTime: z.string().optional(),
  interviewerId: z.string().optional().nullable(),
  notes: z.string().optional(),
})

export const interviewFeedbackSchema = z.object({
  rating: z.number().int().min(1).max(5),
  feedback: z.string().min(2, 'Feedback is required'),
})

export const rejectCandidateSchema = z.object({
  reason: z.string().min(2, 'Rejection reason is required'),
})

export const hireCandidateSchema = z.object({
  departmentId: z.string().optional().nullable(),
  designationId: z.string().optional().nullable(),
  branchId: z.string().optional().nullable(),
  workerCategory: z.enum(['PERMANENT_EMPLOYEE', 'CONTRACT_WORKER']).optional(),
  dateOfJoining: z.string().optional(),
})

export const createPerformanceReviewSchema = z.object({
  employeeId: z.string().min(1, 'Employee ID is required'),
  reviewerId: z.string().optional().nullable(),
  reviewPeriod: z.string().min(2).max(50),
  reviewYear: z.number().int().min(2000).max(2100),
  craftsmanshipRating: z.number().min(0).max(5).optional(),
  punctualityRating: z.number().min(0).max(5).optional(),
  productivityRating: z.number().min(0).max(5).optional(),
  overallRating: z.number().min(0).max(5),
  strengths: z.string().optional(),
  improvementAreas: z.string().optional(),
  comments: z.string().optional(),
  status: z.enum(['DRAFT', 'SUBMITTED', 'FINALIZED']).optional(),
  reviewDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
})

export const createTrainingProgramSchema = z.object({
  title: z.string().min(3).max(200),
  category: z.enum(['CRAFTSMANSHIP', 'SAFETY', 'GEMOLOGY', 'POS', 'COMPLIANCE', 'SOFTWARE', 'SALES']),
  trainer: z.string().optional(),
  capacity: z.number().int().min(1).optional(),
  location: z.string().optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  description: z.string().optional(),
  branchId: z.string().min(1).nullable().optional(),
})

export const updateTrainingProgramSchema = createTrainingProgramSchema.partial().extend({
  status: z.enum(['PLANNED', 'ONGOING', 'COMPLETED', 'CANCELLED']).optional(),
}).refine((data) => Object.keys(data).length > 0, 'At least one field is required.')

export const enrollTrainingParticipantSchema = z.object({
  employeeId: z.string().min(1, 'Employee ID is required'),
})

export const updateTrainingParticipantSchema = z.object({
  attendanceStatus: z.enum(['ENROLLED', 'ATTENDED', 'ABSENT', 'COMPLETED']).optional(),
  score: z.number().min(0).max(100).optional(),
  certificationStatus: z.enum(['PENDING', 'CERTIFIED', 'FAILED']).optional(),
  completionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
})

export const trainingAttendanceSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  records: z.array(z.object({
    employeeId: z.string().min(1),
    status: z.enum(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED']),
    checkIn: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable(),
    checkOut: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable(),
    notes: z.string().max(1000).optional().nullable(),
  })).min(1).max(500),
})

export const trainingAssessmentSchema = z.object({
  marks: z.number().min(0).max(1000).nullable().optional(),
  maxMarks: z.number().min(1).max(1000).nullable().optional(),
  result: z.enum(['PASS', 'FAIL', 'PENDING']).nullable().optional(),
  evaluator: z.string().max(255).nullable().optional(),
  trainerFeedback: z.string().max(4000).nullable().optional(),
  completedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
})

export const trainingCertificateSchema = z.object({
  issueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
})

