import { Router } from 'express'
import multer from 'multer'
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { requireAuth } from '../middleware/require-auth'
import { requirePermission } from '../middleware/authorization'
import { StandardPermissions } from '../common/constants/permissions'
import * as ctrl from './hr.controller'
import * as attendanceCtrl from '../attendance/attendance.controller'

const router = Router()

const resumeUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
})

// Public / Online candidate application endpoints (unauthenticated)
router.get('/recruitment/public/jobs/:id', ctrl.getPublicJobDetails)
router.get('/recruitment/public/jobs', ctrl.listPublicJobs)
router.post('/recruitment/apply', resumeUpload.single('resume'), ctrl.createJobCandidate)

router.use(requireAuth)
const trainingCertificateDir = path.resolve(process.cwd(), 'uploads', 'training-certificates')
fs.mkdirSync(trainingCertificateDir, { recursive: true })
const certificateUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, trainingCertificateDir),
    filename: (_req, file, cb) => cb(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    const allowed = (file.mimetype === 'application/pdf' && ext === '.pdf')
      || (file.mimetype === 'image/png' && ext === '.png')
      || (file.mimetype === 'image/jpeg' && ['.jpg', '.jpeg'].includes(ext))
    cb(null, allowed)
  },
})

const expenseReceiptDir = path.resolve(process.cwd(), 'uploads', 'expense-receipts')
fs.mkdirSync(expenseReceiptDir, { recursive: true })
const expenseReceiptUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, expenseReceiptDir),
    filename: (_req, file, cb) => cb(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    const allowed = ['.pdf', '.png', '.jpg', '.jpeg'].includes(ext)
      && ['application/pdf', 'image/png', 'image/jpeg'].includes(file.mimetype)
    if (allowed) cb(null, true)
    else cb(new Error('Receipt must be a PDF, PNG, or JPEG file.'))
  },
})

const employeeDocDir = path.resolve(process.cwd(), 'uploads', 'employee-documents')
fs.mkdirSync(employeeDocDir, { recursive: true })
const employeeDocUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, employeeDocDir),
    filename: (_req, file, cb) => cb(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    const allowed = (file.mimetype === 'application/pdf' && ext === '.pdf')
      || (file.mimetype === 'image/png' && ext === '.png')
      || (file.mimetype === 'image/jpeg' && ['.jpg', '.jpeg'].includes(ext))
    cb(null, allowed)
  },
})

// Dashboard
router.get('/dashboard', requirePermission(StandardPermissions.HR_VIEW), ctrl.getDashboard)

// Attendance
router.get('/attendance', requirePermission(StandardPermissions.HR_VIEW), attendanceCtrl.listAttendance)
router.post('/attendance', requirePermission(StandardPermissions.HR_CREATE), ctrl.recordAttendance)
router.post('/attendance/manual', requirePermission(StandardPermissions.HR_CREATE), attendanceCtrl.recordManualAttendance)
router.post('/attendance/:id/correct', requirePermission(StandardPermissions.HR_UPDATE), attendanceCtrl.correctAttendance)
router.get('/attendance/:id/audit', requirePermission(StandardPermissions.HR_VIEW), attendanceCtrl.getAttendanceAudit)
router.get('/attendance/devices', requirePermission(StandardPermissions.HR_VIEW), attendanceCtrl.listDevices)
router.post('/attendance/devices', requirePermission(StandardPermissions.HR_CREATE), attendanceCtrl.registerDevice)
router.get('/attendance/devices/:id', requirePermission(StandardPermissions.HR_VIEW), attendanceCtrl.getDevice)
router.put('/attendance/devices/:id', requirePermission(StandardPermissions.HR_UPDATE), attendanceCtrl.updateDevice)
router.patch('/attendance/devices/:id/status', requirePermission(StandardPermissions.HR_UPDATE), attendanceCtrl.toggleDeviceStatus)
router.delete('/attendance/devices/:id', requirePermission(StandardPermissions.HR_DELETE), attendanceCtrl.deleteDevice)
router.post('/attendance/devices/:id/test', requirePermission(StandardPermissions.HR_VIEW), attendanceCtrl.testDeviceConnection)
router.post('/attendance/devices/:id/sync', requirePermission(StandardPermissions.HR_UPDATE), attendanceCtrl.syncDevicePunches)
router.get('/attendance/devices/:id/sync-logs', requirePermission(StandardPermissions.HR_VIEW), attendanceCtrl.getDeviceSyncLogs)
router.post('/attendance/devices/:id/simulate-punch', requirePermission(StandardPermissions.HR_CREATE), attendanceCtrl.simulateDevicePunch)

// Leave Management
router.get('/leaves', requirePermission(StandardPermissions.HR_VIEW), ctrl.listLeaves)
router.post('/leaves', requirePermission(StandardPermissions.HR_CREATE), ctrl.createLeaveRequest)
router.post('/leaves/calculate', requirePermission(StandardPermissions.HR_VIEW), ctrl.calculateLeave)
router.post('/leaves/:id/approve', requirePermission(StandardPermissions.HR_APPROVE), ctrl.approveLeave)
router.post('/leaves/:id/reject', requirePermission(StandardPermissions.HR_APPROVE), ctrl.rejectLeave)
router.post('/leaves/:id/cancel', requirePermission(StandardPermissions.HR_UPDATE), ctrl.cancelLeave)
router.post('/leaves/:id/correct-exception', requirePermission(StandardPermissions.HR_APPROVE), ctrl.correctLeaveException)
router.get('/leaves/balances', requirePermission(StandardPermissions.HR_VIEW), ctrl.getLeaveBalances)
router.get('/leaves/balances/:employeeId', requirePermission(StandardPermissions.HR_VIEW), ctrl.getLeaveBalances)
router.post('/leaves/balances', requirePermission(StandardPermissions.HR_UPDATE), ctrl.setLeaveBalance)
router.post('/leaves/balances/adjust', requirePermission(StandardPermissions.HR_UPDATE), ctrl.adjustLeaveBalance)
router.get('/leaves/types', requirePermission(StandardPermissions.HR_VIEW), ctrl.listLeaveTypes)
router.post('/leaves/types', requirePermission(StandardPermissions.HR_UPDATE), ctrl.createLeaveType)
router.put('/leaves/types/:id', requirePermission(StandardPermissions.HR_UPDATE), ctrl.updateLeaveType)
router.get('/leaves/visual-calendar', requirePermission(StandardPermissions.HR_VIEW), ctrl.getVisualCalendar)

// Holiday Calendar Management
router.get('/holiday-calendars', requirePermission(StandardPermissions.HR_VIEW), ctrl.listHolidayCalendars)
router.post('/holiday-calendars', requirePermission(StandardPermissions.HR_CREATE), ctrl.createHolidayCalendar)
router.get('/holiday-calendars/:id', requirePermission(StandardPermissions.HR_VIEW), ctrl.getHolidayCalendar)
router.put('/holiday-calendars/:id', requirePermission(StandardPermissions.HR_UPDATE), ctrl.updateHolidayCalendar)
router.delete('/holiday-calendars/:id', requirePermission(StandardPermissions.HR_DELETE), ctrl.deleteHolidayCalendar)
router.get('/holidays', requirePermission(StandardPermissions.HR_VIEW), ctrl.listHolidays)
router.post('/holidays', requirePermission(StandardPermissions.HR_CREATE), ctrl.createHoliday)
router.put('/holidays/:id', requirePermission(StandardPermissions.HR_UPDATE), ctrl.updateHoliday)
router.delete('/holidays/:id', requirePermission(StandardPermissions.HR_DELETE), ctrl.deleteHoliday)

// Payroll
router.get('/payroll/config', requirePermission(StandardPermissions.HR_VIEW), ctrl.getPayrollConfig)
router.put('/payroll/config', requirePermission(StandardPermissions.HR_UPDATE), ctrl.updatePayrollConfig)
router.get('/payroll/structures', requirePermission(StandardPermissions.HR_VIEW), ctrl.listSalaryStructures)
router.get('/payroll/structures/:employeeId', requirePermission(StandardPermissions.HR_VIEW), ctrl.getSalaryStructure)
router.post('/payroll/structures', requirePermission(StandardPermissions.HR_UPDATE), ctrl.upsertSalaryStructure)
router.get('/payroll/periods', requirePermission(StandardPermissions.HR_VIEW), ctrl.listPayrollPeriods)
router.get('/payroll/periods/:id', requirePermission(StandardPermissions.HR_VIEW), ctrl.getPayrollPeriod)
router.get('/payroll/periods/:id/exceptions', requirePermission(StandardPermissions.HR_VIEW), ctrl.getPeriodExceptions)
router.post('/payroll/periods/:id/review', requirePermission(StandardPermissions.HR_APPROVE), ctrl.reviewPeriod)
router.post('/payroll/periods/:id/approve', requirePermission(StandardPermissions.HR_APPROVE), ctrl.approvePeriod)
router.post('/payroll/periods/:id/lock', requirePermission(StandardPermissions.HR_APPROVE), ctrl.lockPeriod)
router.post('/payroll/periods/:id/reopen', requirePermission(StandardPermissions.HR_APPROVE), ctrl.reopenPeriod)
router.post('/payroll/payments', requirePermission(StandardPermissions.HR_PAYROLL_PROCESS), ctrl.recordSalaryPayment)
router.post('/payroll/payments/bulk', requirePermission(StandardPermissions.HR_PAYROLL_PROCESS), ctrl.recordBulkSalaryPayment)
router.get('/payroll/records/:id/payslip', requirePermission(StandardPermissions.HR_VIEW), ctrl.getPayslip)
router.get('/payroll/periods/:id/reports/:reportType', requirePermission(StandardPermissions.HR_EXPORT), ctrl.getPayrollReport)
router.get('/payroll', requirePermission(StandardPermissions.HR_VIEW), ctrl.listPayroll)
router.post('/payroll/process', requirePermission(StandardPermissions.HR_PAYROLL_PROCESS), ctrl.processPayroll)
router.post('/payroll/:id/approve', requirePermission(StandardPermissions.HR_APPROVE), ctrl.approvePayroll)
router.post('/payroll/:id/mark-paid', requirePermission(StandardPermissions.HR_PAYROLL_PROCESS), ctrl.markPayrollPaid)

// Shift Management
router.get('/shifts', requirePermission(StandardPermissions.HR_VIEW), ctrl.listShifts)
router.post('/shifts', requirePermission(StandardPermissions.HR_CREATE), ctrl.createShift)
router.get('/shifts/assignments', requirePermission(StandardPermissions.HR_VIEW), ctrl.listEmployeeShifts)
router.post('/shifts/assign', requirePermission(StandardPermissions.HR_UPDATE), ctrl.assignShift)
router.post('/shifts/batch-assign', requirePermission(StandardPermissions.HR_UPDATE), ctrl.batchAssignShifts)

// Employee Documents
router.get('/documents', requirePermission(StandardPermissions.HR_VIEW), ctrl.listDocuments)
router.get('/documents/:id', requirePermission(StandardPermissions.HR_VIEW), ctrl.getDocumentById)
router.get('/documents/:id/file', requirePermission(StandardPermissions.HR_VIEW), ctrl.downloadDocumentFile)
router.post('/documents', requirePermission(StandardPermissions.HR_CREATE), employeeDocUpload.single('file'), ctrl.createDocument)
router.put('/documents/:id', requirePermission(StandardPermissions.HR_UPDATE), employeeDocUpload.single('file'), ctrl.updateDocument)
router.patch('/documents/:id', requirePermission(StandardPermissions.HR_UPDATE), employeeDocUpload.single('file'), ctrl.updateDocument)
router.post('/documents/:id/verify', requirePermission(StandardPermissions.HR_APPROVE), ctrl.verifyDocument)
router.patch('/documents/:id/verify', requirePermission(StandardPermissions.HR_APPROVE), ctrl.verifyDocument)
router.delete('/documents/:id', requirePermission(StandardPermissions.HR_DELETE), ctrl.deleteDocument)

// Expenses & Claims
router.get('/expenses/report', requirePermission(StandardPermissions.HR_VIEW), ctrl.getExpenseReport)
router.get('/expenses/references', requirePermission(StandardPermissions.HR_VIEW), ctrl.listRelatedReferences)
router.get('/expenses', requirePermission(StandardPermissions.HR_VIEW), ctrl.listExpenses)
router.get('/expenses/:id/receipt', requirePermission(StandardPermissions.HR_VIEW), ctrl.getExpenseReceipt)
router.get('/expenses/:id', requirePermission(StandardPermissions.HR_VIEW), ctrl.getExpenseClaim)
router.post('/expenses', requirePermission(StandardPermissions.HR_CREATE), expenseReceiptUpload.single('receipt'), ctrl.createExpenseClaim)
router.post('/expenses/:id/approve', requirePermission(StandardPermissions.HR_EXPENSE_APPROVE), ctrl.approveExpenseClaim)
router.post('/expenses/:id/reject', requirePermission(StandardPermissions.HR_EXPENSE_APPROVE), ctrl.rejectExpenseClaim)
router.post('/expenses/:id/correction', requirePermission(StandardPermissions.HR_EXPENSE_APPROVE), ctrl.requestCorrectionExpenseClaim)
router.post('/expenses/:id/resubmit', requirePermission(StandardPermissions.HR_CREATE), expenseReceiptUpload.single('receipt'), ctrl.resubmitExpenseClaim)
router.post('/expenses/:id/reimburse', requirePermission(StandardPermissions.HR_EXPENSE_REIMBURSE), ctrl.reimburseExpenseClaim)
router.post('/expenses/:id/reverse', requirePermission(StandardPermissions.HR_EXPENSE_REIMBURSE), ctrl.reverseExpenseReimbursement)

// Recruitment
router.get('/recruitment/jobs', requirePermission(StandardPermissions.HR_VIEW), ctrl.listRecruitmentJobs)
router.get('/recruitment/jobs/:id', requirePermission(StandardPermissions.HR_VIEW), ctrl.getRecruitmentJob)
router.post('/recruitment/jobs', requirePermission(StandardPermissions.HR_CREATE), ctrl.createRecruitmentJob)
router.put('/recruitment/jobs/:id', requirePermission(StandardPermissions.HR_UPDATE), ctrl.updateRecruitmentJob)
router.patch('/recruitment/jobs/:id', requirePermission(StandardPermissions.HR_UPDATE), ctrl.updateRecruitmentJob)
router.post('/recruitment/jobs/:id/close', requirePermission(StandardPermissions.HR_UPDATE), ctrl.closeRecruitmentJob)

router.get('/recruitment/candidates', requirePermission(StandardPermissions.HR_VIEW), ctrl.listJobCandidates)
router.get('/recruitment/candidates/:id', requirePermission(StandardPermissions.HR_VIEW), ctrl.getJobCandidate)
router.post('/recruitment/candidates', requirePermission(StandardPermissions.HR_CREATE), resumeUpload.single('resume'), ctrl.createJobCandidate)
router.post('/recruitment/candidates/:id/resume', requirePermission(StandardPermissions.HR_UPDATE), resumeUpload.single('resume'), ctrl.uploadCandidateResume)
router.get('/recruitment/candidates/:id/resume/download', requirePermission(StandardPermissions.HR_VIEW), ctrl.downloadCandidateResume)
router.get('/recruitment/candidates/:id/resume/preview', requirePermission(StandardPermissions.HR_VIEW), ctrl.previewCandidateResume)
router.delete('/recruitment/candidates/:id/resume', requirePermission(StandardPermissions.HR_UPDATE), ctrl.deleteCandidateResume)
router.post('/recruitment/candidates/:id/stage', requirePermission(StandardPermissions.HR_UPDATE), ctrl.updateCandidateStage)
router.post('/recruitment/candidates/:id/schedule-interview', requirePermission(StandardPermissions.HR_UPDATE), ctrl.scheduleCandidateInterview)
router.post('/recruitment/candidates/:id/interview-feedback', requirePermission(StandardPermissions.HR_UPDATE), ctrl.recordInterviewFeedback)
router.post('/recruitment/candidates/:id/reject', requirePermission(StandardPermissions.HR_UPDATE), ctrl.rejectCandidate)
router.post('/recruitment/candidates/:id/hire', requirePermission(StandardPermissions.HR_CREATE), ctrl.hireCandidate)

// Performance
router.get('/performance', requirePermission(StandardPermissions.HR_VIEW), ctrl.listPerformanceReviews)
router.post('/performance', requirePermission(StandardPermissions.HR_CREATE), ctrl.createPerformanceReview)
router.delete('/performance/:id', requirePermission(StandardPermissions.HR_DELETE), ctrl.deletePerformanceReview)

// Training
router.get('/training', requirePermission(StandardPermissions.HR_VIEW), ctrl.listTrainingPrograms)
router.post('/training', requirePermission(StandardPermissions.HR_CREATE), ctrl.createTrainingProgram)
router.patch('/training/:id', requirePermission(StandardPermissions.HR_UPDATE), ctrl.updateTrainingProgram)
router.get('/training/reports', requirePermission(StandardPermissions.HR_EXPORT), ctrl.getTrainingReport)
router.get('/training/employees/:employeeId/history', requirePermission(StandardPermissions.HR_VIEW), ctrl.getEmployeeTrainingHistory)
router.get('/training/certificates/:certificateId/file', requirePermission(StandardPermissions.HR_VIEW), ctrl.downloadTrainingCertificate)
router.post('/training/:id/attendance', requirePermission(StandardPermissions.HR_UPDATE), ctrl.recordTrainingAttendance)
router.put('/training/:id/participants/:employeeId/assessment', requirePermission(StandardPermissions.HR_UPDATE), ctrl.saveTrainingAssessment)
router.post('/training/:id/participants/:employeeId/certificates', requirePermission(StandardPermissions.HR_UPDATE), certificateUpload.single('file'), ctrl.uploadTrainingCertificate)
router.get('/training/:id', requirePermission(StandardPermissions.HR_VIEW), ctrl.getTrainingProgram)
router.delete('/training/:id', requirePermission(StandardPermissions.HR_DELETE), ctrl.deleteTrainingProgram)
router.post('/training/:id/enroll', requirePermission(StandardPermissions.HR_UPDATE), ctrl.enrollParticipant)
router.post('/training/:id/participants/:employeeId', requirePermission(StandardPermissions.HR_UPDATE), ctrl.updateParticipantStatus)
router.patch('/training/:id/participants/:employeeId', requirePermission(StandardPermissions.HR_UPDATE), ctrl.updateParticipantStatus)
router.delete('/training/:id/participants/:employeeId', requirePermission(StandardPermissions.HR_UPDATE), ctrl.removeParticipant)

// Reports
router.get('/reports/:type', requirePermission(StandardPermissions.HR_EXPORT), ctrl.getReports)

export default router
export { router as hrRoutes }

