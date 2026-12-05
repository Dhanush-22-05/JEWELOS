import { useState, useMemo, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  Users,
  Building2,
  Award,
  CalendarCheck,
  CalendarOff,
  CreditCard,
  UserPlus,
  TrendingUp,
  GraduationCap,
  FileText,
  Clock,
  Receipt,
  BarChart3,
  Search,
  Plus,
  Download,
  CheckCircle,
  CheckCircle2,
  Edit2,
  XCircle,
  AlertCircle,
  Briefcase,
  ChevronRight,
  Upload,
  Phone,
  Mail,
  Check,
  X,
  FileCheck,
  Sparkles,
  Loader2,
  DollarSign,
  Star,
  ExternalLink,
  Lock,
  Unlock,
  ShieldAlert,
  Printer,
  Eye,
  Settings,
  FileSpreadsheet,
  RotateCcw,
  AlertTriangle,
  CheckSquare,
  Calendar,
  Filter,
  Trash2,
  ChevronLeft,
  Info,
  SlidersHorizontal,
  Copy,
  MessageSquare,
  Send,
  RefreshCw,
  Fingerprint,
  ScanFace,
  Cpu,
  History,
  Edit3,
  Server,
  Activity,
  Link2,
  Share2,
  Image as ImageIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { StickyTableContainer } from '@/components/ui/StickyTableContainer'
import { useAuth } from '@/store/AuthContext'
import { useBranches } from '@/api/branchApi'
import { useDebounce } from '../hooks/useDebounce'
import {
  useHrDashboard,
  useHrAttendance,
  useRecordAttendance,
  useRecordManualAttendance,
  useCorrectAttendance,
  useAttendanceAudit,
  useAttendanceDevices,
  useRegisterAttendanceDevice,
  useUpdateAttendanceDevice,
  useToggleAttendanceDeviceStatus,
  useDeleteAttendanceDevice,
  useTestAttendanceDevice,
  useSyncAttendanceDevice,
  useSimulateAttendancePunch,
  useDeviceSyncLogs,
  useHrLeaves,
  useHrLeaveBalances,
  useCreateLeaveRequest,
  useApproveLeave,
  useRejectLeave,
  useCancelLeave,
  useCalculateLeave,
  useCorrectLeaveException,
  useDetailedLeaveBalances,
  useAdjustLeaveBalance,
  useLeaveTypes,
  useCreateLeaveType,
  useUpdateLeaveType,
  useVisualCalendar,
  useHolidayCalendars,
  useCreateHolidayCalendar,
  useUpdateHolidayCalendar,
  useDeleteHolidayCalendar,
  useHolidays,
  useCreateHoliday,
  useUpdateHoliday,
  useDeleteHoliday,
  type LeaveCalculationResult,
  type LeaveTypeItem,
  type HolidayCalendarItem,
  type HolidayItem,
  type DetailedLeaveBalanceItem,
  type VisualCalendarData,
  useHrPayroll,
  useProcessPayroll,
  useApprovePayroll,
  useMarkPayrollPaid,
  usePayrollConfig,
  useUpdatePayrollConfig,
  useSalaryStructures,
  useSalaryStructure,
  useSaveSalaryStructure,
  usePayrollPeriods,
  usePayrollPeriod,
  usePeriodExceptions,
  useProcessIndustrialPayroll,
  useReviewPayrollPeriod,
  useApprovePayrollPeriod,
  useLockPayrollPeriod,
  useReopenPayrollPeriod,
  useRecordSalaryPayment,
  useRecordBulkSalaryPayment,
  usePayslip,
  usePayrollReportData,
  type SalaryStructureItem,
  type PayrollConfigItem,
  type PayrollPeriodItem,
  type PayslipData,
  useHrShifts,
  useCreateShift,
  useHrEmployeeShifts,
  useAssignShift,
  useBatchAssignShifts,
  useHrDocuments,
  useCreateDocument,
  useVerifyDocument,
  useDeleteDocument,
  useHrExpenses,
  useHrExpenseReferences,
  useHrExpenseReport,
  useCreateExpenseClaim,
  useApproveExpenseClaim,
  useRequestExpenseCorrection,
  useResubmitExpenseClaim,
  useRejectExpenseClaim,
  useReimburseExpenseClaim,
  useReverseExpenseReimbursement,
  useHrRecruitmentJobs,
  useCreateRecruitmentJob,
  useUpdateRecruitmentJob,
  useCloseRecruitmentJob,
  useHrJobCandidates,
  useCreateJobCandidate,
  useUpdateCandidateStage,
  useScheduleCandidateInterview,
  useRecordInterviewFeedback,
  useRejectCandidate,
  useHireCandidate,
  useUploadCandidateResume,
  useDeleteCandidateResume,
  useHrPerformanceReviews,
  useCreatePerformanceReview,
  useDeletePerformanceReview,
  useHrTrainingPrograms,
  useCreateTrainingProgram,
  useDeleteTrainingProgram,
  useEnrollTrainingParticipant,
  useUpdateParticipantStatus,
  useRemoveTrainingParticipant,
  useRecordTrainingAttendance,
  useSaveTrainingAssessment,
  useUploadTrainingCertificate,
  useEmployeeTrainingHistory,
  useHrTrainingReport,
  useUpdateTrainingProgram,
  hrApi,
  useHrReport,
  useHrEmployees,
  useHrAllAuthorizedEmployees,
  useCreateHrEmployee,
  useHrDepartments,
  useCreateHrDepartment,
  useUpdateHrDepartment,
  useDeleteHrDepartment,
  useHrDesignations,
  useCreateHrDesignation,
  useUpdateHrDesignation,
  useDeleteHrDesignation,
  type AttendanceRecordItem,
  type AttendanceAuditItem,
  type AttendanceDeviceItem,
  type DeviceSyncLogItem,
  type LeaveRequestItem,
  type LeaveBalanceItem,
  type PayrollRecordItem,
  type ShiftMasterItem,
  type EmployeeShiftItem,
  type EmployeeDocumentItem,
  type ExpenseClaimItem,
  type RecruitmentJobItem,
  type JobCandidateItem,
  type PerformanceReviewItem,
  type TrainingProgramItem,
  useOnboardings,
  useCreateOnboardingInvite,
  useSendOnboardingInvite,
  useResendOnboardingInvite,
  useDeleteOnboarding,
  useRetryOnboardingEmail,
  useRetryOnboardingWhatsApp,
  type EmployeeOnboardingItem,
  type CreateInviteResponse,
  type InvitationDeliveryResult,
} from '@/api/hrApi'
import { OnboardingVerificationModal } from '../components/hr/OnboardingVerificationModal'
import { formatDisplayEmail, isPlaceholderEmail } from '@/utils/onboardingUtils'

// ─── Submenu Definitions ───────────────────────────────────────────────────────
export const HR_SUBMODULES = [
  { id: 'dashboard', label: 'HR Dashboard', icon: BarChart3, description: 'Workforce overview, attendance rates, and HR KPIs' },
  { id: 'employees', label: 'Employees', icon: Users, description: 'Employee directory, profiles, and staff master' },
  { id: 'departments', label: 'Departments', icon: Building2, description: 'Organizational hierarchy, departments, and units' },
  { id: 'designations', label: 'Designations', icon: Award, description: 'Job designations, roles, and grades' },
  { id: 'attendance', label: 'Attendance', icon: CalendarCheck, description: 'Biometric punches, check-ins, and daily shifts' },
  { id: 'leave', label: 'Leave Management', icon: CalendarOff, description: 'Leave balances, requests, and holiday calendars' },
  { id: 'payroll', label: 'Payroll', icon: CreditCard, description: 'Salary slips, allowances, PF/ESI, and disbursements' },
  { id: 'recruitment', label: 'Recruitment', icon: UserPlus, description: 'Job openings, candidates, and hiring pipeline' },
  { id: 'performance', label: 'Performance', icon: TrendingUp, description: 'Appraisals, annual reviews, and artisan KPIs' },
  { id: 'training', label: 'Training', icon: GraduationCap, description: 'Craft training, gemology, and safety workshops' },
  { id: 'documents', label: 'Employee Documents', icon: FileText, description: 'Aadhar/PAN KYC, contracts, and NDA repository' },
  { id: 'shifts', label: 'Shift Management', icon: Clock, description: 'Showroom schedules, vault shifts, and rotations' },
  { id: 'expenses', label: 'Expenses & Claims', icon: Receipt, description: 'Travel, client visit claims, and approvals' },
  { id: 'reports', label: 'HR Reports', icon: BarChart3, description: 'Attrition, compliance, and headcount reports' },
] as const

export type HRSubmoduleId = typeof HR_SUBMODULES[number]['id']

// ─── Shared Styles ────────────────────────────────────────────────────────────
const TH: React.CSSProperties = {
  textAlign: 'left',
  padding: '10px 14px',
  fontSize: 11.5,
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
  color: 'var(--color-muted-foreground)',
  background: 'hsl(var(--muted))',
  borderBottom: '1px solid var(--color-border)',
  whiteSpace: 'nowrap',
  position: 'sticky',
  top: 0,
  zIndex: 10,
}

const TD: React.CSSProperties = {
  padding: '10px 14px',
  fontSize: 13,
  color: 'var(--color-foreground)',
  borderBottom: '1px solid var(--color-border)',
  verticalAlign: 'middle',
  whiteSpace: 'nowrap',
}

const codeStyle: React.CSSProperties = {
  fontWeight: 600,
  color: 'hsl(var(--primary))',
}

const badgeStyle = (status: string): React.CSSProperties => {
  const s = (status || '').toUpperCase()
  if (['ACTIVE', 'APPROVED', 'PRESENT', 'PAID', 'REIMBURSED', 'VERIFIED', 'COMPLETED', 'HIRED', 'SELECTED'].includes(s)) {
    return {
      display: 'inline-flex',
      alignItems: 'center',
      fontSize: 11,
      fontWeight: 600,
      padding: '2px 8px',
      borderRadius: 4,
      background: 'hsla(142, 60%, 45%, 0.18)',
      color: 'hsl(142, 70%, 65%)',
      border: '1px solid hsla(142, 60%, 45%, 0.35)',
    }
  }
  if (['PENDING', 'PROCESSED', 'APPLIED', 'IN_PROGRESS', 'OPEN', 'SHORTLISTED', 'SCREENING', 'ONBOARDING_PENDING'].includes(s)) {
    return {
      display: 'inline-flex',
      alignItems: 'center',
      fontSize: 11,
      fontWeight: 600,
      padding: '2px 8px',
      borderRadius: 4,
      background: 'hsla(38, 90%, 50%, 0.18)',
      color: 'hsl(var(--primary))',
      border: '1px solid hsla(38, 90%, 50%, 0.35)',
    }
  }
  if (['INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED', 'INTERVIEW'].includes(s)) {
    return {
      display: 'inline-flex',
      alignItems: 'center',
      fontSize: 11,
      fontWeight: 600,
      padding: '2px 8px',
      borderRadius: 4,
      background: 'hsla(210, 80%, 55%, 0.18)',
      color: 'hsl(210, 90%, 70%)',
      border: '1px solid hsla(210, 80%, 55%, 0.35)',
    }
  }
  if (['REJECTED', 'ABSENT', 'TERMINATED', 'EXPIRED', 'FAILED', 'CLOSED'].includes(s)) {
    return {
      display: 'inline-flex',
      alignItems: 'center',
      fontSize: 11,
      fontWeight: 600,
      padding: '2px 8px',
      borderRadius: 4,
      background: 'hsla(0, 75%, 50%, 0.18)',
      color: 'hsl(0, 85%, 72%)',
      border: '1px solid hsla(0, 75%, 50%, 0.35)',
    }
  }
  return {
    display: 'inline-flex',
    alignItems: 'center',
    fontSize: 11,
    fontWeight: 600,
    padding: '2px 8px',
    borderRadius: 4,
    background: 'hsla(220, 14%, 25%, 0.5)',
    color: 'hsl(215, 15%, 75%)',
    border: '1px solid hsla(220, 14%, 30%, 0.6)',
  }
}

const renderSourceBadge = (source?: string) => {
  const s = (source || '').toUpperCase()
  if (s === 'FINGERPRINT') {
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          padding: '2px 8px',
          borderRadius: 12,
          fontSize: 11,
          fontWeight: 600,
          background: 'rgba(99, 102, 241, 0.15)',
          color: '#818cf8',
          border: '1px solid rgba(99, 102, 241, 0.3)',
        }}
      >
        <Fingerprint size={12} /> Fingerprint
      </span>
    )
  }
  if (s === 'FACE_RECOGNITION') {
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          padding: '2px 8px',
          borderRadius: 12,
          fontSize: 11,
          fontWeight: 600,
          background: 'rgba(168, 85, 247, 0.15)',
          color: '#c084fc',
          border: '1px solid rgba(168, 85, 247, 0.3)',
        }}
      >
        <ScanFace size={12} /> Face Recognition
      </span>
    )
  }
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        padding: '2px 8px',
        borderRadius: 12,
        fontSize: 11,
        fontWeight: 600,
        background: 'rgba(100, 116, 139, 0.15)',
        color: '#94a3b8',
        border: '1px solid rgba(100, 116, 139, 0.3)',
      }}
    >
      <Clock size={12} /> Manual
    </span>
  )
}

const fmtCurrency = (n: number | string | null | undefined) => {
  if (n === null || n === undefined || n === '') return '₹0'
  const val = Number(n)
  return isNaN(val) ? '₹0' : '₹' + val.toLocaleString('en-IN')
}

const fmtDate = (d: string | Date | null | undefined) => {
  if (!d) return '-'
  try {
    const date = new Date(d)
    if (isNaN(date.getTime())) return String(d)
    return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
  } catch {
    return String(d)
  }
}

const fmtTime = (d: string | Date | null | undefined) => {
  if (!d) return '-'
  try {
    const date = new Date(d)
    if (isNaN(date.getTime())) return '-'
    return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
  } catch {
    return '-'
  }
}

const getInitials = (name?: string) => {
  if (!name) return '?'
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

const downloadCsv = (filename: string, headers: string[], rows: (string | number | null | undefined)[][]) => {
  const escapeCell = (val: any) => {
    if (val === null || val === undefined) return '""'
    const str = String(val).replace(/"/g, '""')
    return `"${str}"`
  }
  const csvContent = '\uFEFF' + [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\r\n')

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.setAttribute('href', url)
  link.setAttribute('download', filename)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

const getWeekRange = (offsetWeeks: number = 0, baseDate: Date = new Date()) => {
  const d = new Date(baseDate)
  const day = d.getDay() // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  const diffToMonday = day === 0 ? -6 : 1 - day
  const monday = new Date(d)
  monday.setDate(d.getDate() + diffToMonday + offsetWeeks * 7)
  monday.setHours(0, 0, 0, 0)

  const sunday = new Date(monday)
  sunday.setDate(monday.getDate() + 6)
  sunday.setHours(0, 0, 0, 0)

  const toYMD = (date: Date) => {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const dt = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${dt}`
  }

  const days: { date: Date; dateStr: string; dayName: string; shortName: string }[] = []
  for (let i = 0; i < 7; i++) {
    const cur = new Date(monday)
    cur.setDate(monday.getDate() + i)
    days.push({
      date: cur,
      dateStr: toYMD(cur),
      dayName: cur.toLocaleDateString('en-US', { weekday: 'long' }),
      shortName: cur.toLocaleDateString('en-US', { weekday: 'short' }),
    })
  }

  return {
    mondayDate: monday,
    sundayDate: sunday,
    mondayStr: toYMD(monday),
    sundayStr: toYMD(sunday),
    days,
  }
}

// ─── Main Component ───────────────────────────────────────────────────────────
export function HR() {
  const { tab: pathTab } = useParams<{ tab?: string }>()
  const navigate = useNavigate()

  const validTabs: readonly string[] = HR_SUBMODULES.map((s) => s.id)
  const activeTab: HRSubmoduleId =
    pathTab && validTabs.includes(pathTab) ? (pathTab as HRSubmoduleId) : 'dashboard'

  const setTab = (tab: HRSubmoduleId) => {
    navigate(`/hr/${tab}`)
  }

  // User Auth & Role
  const { user } = useAuth()
  const isHrOrAdmin = user?.role === 'OWNER' || user?.role === 'ADMIN' || user?.role === 'MANAGER'
  const userRoleCode = String(user?.role || '').toUpperCase()
  const canApproveExpenseClaims = ['OWNER', 'ADMIN', 'MANAGER', 'BRANCH_MANAGER', 'HR_MANAGER'].includes(userRoleCode)
  const canReimburseExpenseClaims = ['OWNER', 'ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'ACCOUNTANT', 'ACCOUNTS_MANAGER'].includes(userRoleCode)

  // Active modal state
  const [modalType, setModalType] = useState<string | null>(null)
  const [selectedExpenseClaim, setSelectedExpenseClaim] = useState<ExpenseClaimItem | null>(null)
  const [expenseReceiptPreview, setExpenseReceiptPreview] = useState<{ url: string; mimeType: string } | null>(null)
  const [selectedExpenseEmployeeId, setSelectedExpenseEmployeeId] = useState('')
  const [selectedExpenseModule, setSelectedExpenseModule] = useState<string>('GENERAL')
  const [selectedExpenseReferenceId, setSelectedExpenseReferenceId] = useState<string>('')
  const [selectedExpenseReference, setSelectedExpenseReference] = useState<any>(null)
  const [expenseReferenceSearch, setExpenseReferenceSearch] = useState('')
  const [expenseLineItems, setExpenseLineItems] = useState<Array<{ id: string; description: string; category: string; date: string; amount: string; taxAmount: string }>>([])
  const [expenseStatusFilter, setExpenseStatusFilter] = useState<string>('ALL')
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState<string>('ALL')
  const [expenseModuleFilter, setExpenseModuleFilter] = useState<string>('ALL')
  const [expenseEmployeeFilter, setExpenseEmployeeFilter] = useState<string>('ALL')
  const [expenseSearch, setExpenseSearch] = useState<string>('')
  const [expenseApproveAmount, setExpenseApproveAmount] = useState<string>('')
  const [expenseApproveRemarks, setExpenseApproveRemarks] = useState<string>('')
  const [expenseCorrectionReason, setExpenseCorrectionReason] = useState<string>('')
  const [expenseReverseReason, setExpenseReverseReason] = useState<string>('')
  const [expenseReimburseAmount, setExpenseReimburseAmount] = useState<string>('')
  const [expensePayingAccount, setExpensePayingAccount] = useState<string>('')
  const [expenseDuplicateOverrideReason, setExpenseDuplicateOverrideReason] = useState<string>('')
  const [expenseBusinessPurpose, setExpenseBusinessPurpose] = useState<string>('')
  const [expenseDateInput, setExpenseDateInput] = useState<string>(new Date().toISOString().slice(0, 10))
  const [expenseTaxAmount, setExpenseTaxAmount] = useState<string>('')
  const [expenseAmountInput, setExpenseAmountInput] = useState<string>('')
  const [expenseTitleInput, setExpenseTitleInput] = useState<string>('')
  const [expenseCategoryInput, setExpenseCategoryInput] = useState<string>('TRAVEL')
  const [expenseRemarksInput, setExpenseRemarksInput] = useState<string>('')
  const [expenseReportStartDate, setExpenseReportStartDate] = useState('')
  const [expenseReportEndDate, setExpenseReportEndDate] = useState('')

  useEffect(() => {
    if (!expenseReceiptPreview) return
    return () => URL.revokeObjectURL(expenseReceiptPreview.url)
  }, [expenseReceiptPreview])
  const [selectedPerformanceReview, setSelectedPerformanceReview] = useState<PerformanceReviewItem | null>(null)
  const [performanceDetailSection, setPerformanceDetailSection] = useState<'metrics' | 'feedback'>('metrics')
  const [searchQuery, setSearchQuery] = useState('')

  // Department & Designation Search / Filter State
  const [deptSearch, setDeptSearch] = useState('')
  const [desigSearch, setDesigSearch] = useState('')
  const [desigDeptFilter, setDesigDeptFilter] = useState('')
  const [desigStatusFilter, setDesigStatusFilter] = useState('')
  const [editingDepartment, setEditingDepartment] = useState<any | null>(null)
  const [deletingDepartment, setDeletingDepartment] = useState<any | null>(null)
  const [editingDesignation, setEditingDesignation] = useState<any | null>(null)
  const [deletingDesignation, setDeletingDesignation] = useState<any | null>(null)

  // Leave Management State
  const [leaveSubTab, setLeaveSubTab] = useState<'all' | 'team' | 'my' | 'balances' | 'policies' | 'calendars' | 'visual'>('all')
  const [leaveStatusFilter, setLeaveStatusFilter] = useState('')
  const [leaveEmployeeFilter, setLeaveEmployeeFilter] = useState('')
  const [balanceSearch, setBalanceSearch] = useState('')
  const [selectedCalendarId, setSelectedCalendarId] = useState<string>('')
  const [visualYear, setVisualYear] = useState<number>(() => new Date().getFullYear())
  const [visualMonth, setVisualMonth] = useState<number>(() => new Date().getMonth() + 1)
  const [selectedCalendarDay, setSelectedCalendarDay] = useState<{
    dateStr: string
    date: Date
    isSunday: boolean
    isToday: boolean
    holidays: any[]
    leaves: any[]
  } | null>(null)

  // Leave Modals State
  const [rejectingLeave, setRejectingLeave] = useState<LeaveRequestItem | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [correctingLeave, setCorrectingLeave] = useState<LeaveRequestItem | null>(null)
  const [adjustingBalance, setAdjustingBalance] = useState<DetailedLeaveBalanceItem | null>(null)
  const [editingLeaveType, setEditingLeaveType] = useState<LeaveTypeItem | null>(null)
  const [editingHoliday, setEditingHoliday] = useState<HolidayItem | null>(null)

  // Leave Apply Form State & Live Calculation
  const [applyEmpId, setApplyEmpId] = useState('')
  const [applyLeaveType, setApplyLeaveType] = useState('CASUAL')
  const [applyStartDate, setApplyStartDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [applyEndDate, setApplyEndDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [applyIsHalfDay, setApplyIsHalfDay] = useState(false)
  const [applyHalfDayPeriod, setApplyHalfDayPeriod] = useState<'FIRST_HALF' | 'SECOND_HALF'>('FIRST_HALF')
  const [applyReason, setApplyReason] = useState('')
  const [calcPreview, setCalcPreview] = useState<LeaveCalculationResult | null>(null)
  const [isCalculating, setIsCalculating] = useState(false)

  // Selected date for attendance & reports
  const [attendanceDate, setAttendanceDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [attendanceSearch, setAttendanceSearch] = useState('')
  const [attendanceDeptFilter, setAttendanceDeptFilter] = useState('')
  const [attendanceDesigFilter, setAttendanceDesigFilter] = useState('')
  const [attendanceStatusFilter, setAttendanceStatusFilter] = useState('')
  const [attendanceSourceFilter, setAttendanceSourceFilter] = useState('')
  const [attendanceSubTab, setAttendanceSubTab] = useState<'register' | 'manual' | 'fingerprint' | 'face' | 'devices'>('register')
  const debouncedAttendanceSearch = useDebounce(attendanceSearch, 300)

  // Attendance Correction & Audit Modal States
  const [selectedRecordForCorrection, setSelectedRecordForCorrection] = useState<AttendanceRecordItem | null>(null)
  const [selectedRecordForAudit, setSelectedRecordForAudit] = useState<AttendanceRecordItem | null>(null)
  const [correctionReason, setCorrectionReason] = useState('')
  const [correctionStatus, setCorrectionStatus] = useState<string>('PRESENT')
  const [correctionCheckIn, setCorrectionCheckIn] = useState('')
  const [correctionCheckOut, setCorrectionCheckOut] = useState('')
  const [correctionWorkHours, setCorrectionWorkHours] = useState('8')
  const [correctionOvertimeHours, setCorrectionOvertimeHours] = useState('0')

  // Device Management State
  const [deviceModalMode, setDeviceModalMode] = useState<'create' | 'edit'>('create')
  const [editingDevice, setEditingDevice] = useState<AttendanceDeviceItem | null>(null)
  const [deviceTypeFilter, setDeviceTypeFilter] = useState<'ALL' | 'FINGERPRINT' | 'FACE_RECOGNITION'>('ALL')
  const [selectedDeviceForLogs, setSelectedDeviceForLogs] = useState<AttendanceDeviceItem | null>(null)
  const [selectedDeviceForSimulate, setSelectedDeviceForSimulate] = useState<AttendanceDeviceItem | null>(null)
  const [simulatePunchUserId, setSimulatePunchUserId] = useState('')
  const [simulatePunchType, setSimulatePunchType] = useState<'AUTO' | 'IN' | 'OUT'>('IN')
  const [simulateVerificationMode, setSimulateVerificationMode] = useState<'FINGERPRINT' | 'FACE'>('FINGERPRINT')
  const [newlyCreatedDeviceSecret, setNewlyCreatedDeviceSecret] = useState<{ name: string; secretToken: string } | null>(null)

  // Record Attendance modal cascading states
  const [recordDeptId, setRecordDeptId] = useState('')
  const [recordDesigId, setRecordDesigId] = useState('')
  const [recordEmpId, setRecordEmpId] = useState('')

  // Shift Management & Next-Week Allocation State
  const [shiftViewMode, setShiftViewMode] = useState<'roster' | 'allocations'>('roster')
  const [shiftSearch, setShiftSearch] = useState('')
  const [shiftDeptFilter, setShiftDeptFilter] = useState('ALL')
  const [shiftDesigFilter, setShiftDesigFilter] = useState('ALL')
  const [shiftWeekOffset, setShiftWeekOffset] = useState<number>(1) // 1 = Next Week (Mon-Sun), 0 = Current Week
  const [nextWeekStartDate, setNextWeekStartDate] = useState(() => getWeekRange(1).mondayStr)
  const [nextWeekEndDate, setNextWeekEndDate] = useState(() => getWeekRange(1).sundayStr)
  const [batchDefaultShiftId, setBatchDefaultShiftId] = useState('')
  const [batchDeptShiftMap, setBatchDeptShiftMap] = useState<Record<string, string>>({})
  const [batchDesigShiftMap, setBatchDesigShiftMap] = useState<Record<string, string>>({})
  const [batchSelectedEmployeeIds, setBatchSelectedEmployeeIds] = useState<string[]>([])

  const [payrollMonth, setPayrollMonth] = useState(() => new Date().getMonth() + 1)
  const [payrollYear, setPayrollYear] = useState(() => new Date().getFullYear())
  const [reportType, setReportType] = useState<'attendance' | 'payroll' | 'leave' | 'documents-expiring'>('attendance')
  const [reportSearch, setReportSearch] = useState('')
  const [reportStatusFilter, setReportStatusFilter] = useState('ALL')
  const [reportStartDate, setReportStartDate] = useState(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
  })
  const [reportEndDate, setReportEndDate] = useState(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })
  const [reportMonth, setReportMonth] = useState<number>(() => new Date().getMonth() + 1)
  const [reportYear, setReportYear] = useState<number>(() => new Date().getFullYear())
  const [reportDocTypeFilter, setReportDocTypeFilter] = useState('ALL')
  const [reportDocExpiryFilter, setReportDocExpiryFilter] = useState('ALL')
  const [reportLeaveTypeFilter, setReportLeaveTypeFilter] = useState('ALL')

  // Performance Management State
  const [perfEmployeeFilter, setPerfEmployeeFilter] = useState('')
  const [perfPeriodFilter, setPerfPeriodFilter] = useState('')
  const [perfSearch, setPerfSearch] = useState('')
  const [perfReviewPeriodChoice, setPerfReviewPeriodChoice] = useState('Q1 2026')
  const [perfSubTab, setPerfSubTab] = useState<'roster' | 'records'>('roster')
  const [perfStatusFilter, setPerfStatusFilter] = useState<'ALL' | 'EVALUATED' | 'PENDING'>('ALL')
  const [evaluatingEmployeeId, setEvaluatingEmployeeId] = useState<string | null>(null)
  const [viewingReviewDetails, setViewingReviewDetails] = useState<any | null>(null)
  const debouncedPerfSearch = useDebounce(perfSearch, 300)

  // Training Management State
  const [trainingSearch, setTrainingSearch] = useState('')
  const [trainingCategoryFilter, setTrainingCategoryFilter] = useState('')
  const [trainingStatusFilter, setTrainingStatusFilter] = useState('')
  const debouncedTrainingSearch = useDebounce(trainingSearch, 300)
  const [selectedTrainingProgram, setSelectedTrainingProgram] = useState<TrainingProgramItem | null>(null)
  const [enrollTargetProgram, setEnrollTargetProgram] = useState<TrainingProgramItem | null>(null)
  const [enrollEmployeeId, setEnrollEmployeeId] = useState('')
  const [trainingAttendanceDate, setTrainingAttendanceDate] = useState(new Date().toISOString().slice(0, 10))
  const [trainingAttendanceInputs, setTrainingAttendanceInputs] = useState<Record<string, { status: string; checkIn: string; checkOut: string }>>({})
  const [trainingHistoryEmployeeId, setTrainingHistoryEmployeeId] = useState<string>()
  const [trainingReportDepartmentId, setTrainingReportDepartmentId] = useState('')
  const [trainingReportDesignationId, setTrainingReportDesignationId] = useState('')
  const [trainingReportBranchId, setTrainingReportBranchId] = useState('')
  const [trainingReportProgramId, setTrainingReportProgramId] = useState('')
  const [trainingReportStatusFilter, setTrainingReportStatusFilter] = useState('')
  const [trainingReportStartDate, setTrainingReportStartDate] = useState('')
  const [trainingReportEndDate, setTrainingReportEndDate] = useState('')
  const [trainingReportSearch, setTrainingReportSearch] = useState('')
  const [selectedEnrollmentRow, setSelectedEnrollmentRow] = useState<any | null>(null)
  const [enrollmentAttendanceDate, setEnrollmentAttendanceDate] = useState(new Date().toISOString().slice(0, 10))
  const [enrollmentAttendanceStatus, setEnrollmentAttendanceStatus] = useState('PRESENT')
  const [enrollmentCheckIn, setEnrollmentCheckIn] = useState('09:00')
  const [enrollmentCheckOut, setEnrollmentCheckOut] = useState('17:00')
  const [enrollmentAttendanceNotes, setEnrollmentAttendanceNotes] = useState('')

  // Enrollment Assessment State
  const [enrollmentAssessmentMarks, setEnrollmentAssessmentMarks] = useState<string>('')
  const [enrollmentAssessmentMaxMarks, setEnrollmentAssessmentMaxMarks] = useState<string>('100')
  const [enrollmentAssessmentResult, setEnrollmentAssessmentResult] = useState<string>('PASS')
  const [enrollmentAssessmentEvaluator, setEnrollmentAssessmentEvaluator] = useState<string>('')
  const [enrollmentAssessmentFeedback, setEnrollmentAssessmentFeedback] = useState<string>('')
  const [enrollmentAssessmentDate, setEnrollmentAssessmentDate] = useState<string>(new Date().toISOString().slice(0, 10))

  // Enrollment Certificate Upload State
  const [enrollmentCertFile, setEnrollmentCertFile] = useState<File | null>(null)
  const [enrollmentCertIssueDate, setEnrollmentCertIssueDate] = useState<string>(new Date().toISOString().slice(0, 10))
  const [enrollmentCertExpiryDate, setEnrollmentCertExpiryDate] = useState<string>('')
  const [editingParticipant, setEditingParticipant] = useState<{
    programId: string
    employeeId: string
    employeeName: string
    attendanceStatus: string
    score: string
    certificationStatus: string
    assessmentResult?: string
    trainerFeedback?: string
  } | null>(null)

  // Onboarding Management State
  const [onboardingSubTab, setOnboardingSubTab] = useState<'employees' | 'onboardings'>('employees')
  const [onboardingSearch, setOnboardingSearch] = useState('')
  const [onboardingStatusFilter, setOnboardingStatusFilter] = useState('')
  const [verifyingOnboardingId, setVerifyingOnboardingId] = useState<string | null>(null)
  const debouncedOnboardingSearch = useDebounce(onboardingSearch, 300)

  // Onboarding Invite Modal State
  const [inviteDeptId, setInviteDeptId] = useState('')
  const [inviteDesigId, setInviteDesigId] = useState('')
  const [inviteWorkerCategory, setInviteWorkerCategory] = useState<'PERMANENT_EMPLOYEE' | 'CONTRACT_WORKER'>('PERMANENT_EMPLOYEE')
  const [employeeCategoryFilter, setEmployeeCategoryFilter] = useState<'ALL' | 'PERMANENT_EMPLOYEE' | 'CONTRACT_WORKER'>('ALL')

  // Post-Creation Result Modal State
  const [createdInviteResult, setCreatedInviteResult] = useState<CreateInviteResponse | null>(null)
  const [createdInviteCopied, setCreatedInviteCopied] = useState(false)
  const [createdEmailLoading, setCreatedEmailLoading] = useState(false)
  const [createdWhatsappLoading, setCreatedWhatsappLoading] = useState(false)
  const [createdEmailCooldown, setCreatedEmailCooldown] = useState(0)
  const [createdWhatsappCooldown, setCreatedWhatsappCooldown] = useState(0)
  const [createdSendLoading, setCreatedSendLoading] = useState(false)

  // Cooldown timers for post-creation modal
  useEffect(() => {
    if (createdEmailCooldown <= 0) return
    const t = setInterval(() => setCreatedEmailCooldown(prev => (prev <= 1 ? 0 : prev - 1)), 1000)
    return () => clearInterval(t)
  }, [createdEmailCooldown])

  // Employee Documents State
  const [docSourceFilter, setDocSourceFilter] = useState<'all' | 'repository' | 'onboarding'>('all')
  const [docTypeFilter, setDocTypeFilter] = useState('ALL')
  const [docStatusFilter, setDocStatusFilter] = useState('ALL')
  const [docEmployeeFilter, setDocEmployeeFilter] = useState('ALL')
  const [docSearch, setDocSearch] = useState('')
  const debouncedDocSearch = useDebounce(docSearch, 300)
  const [uploadDocTargetEmployeeId, setUploadDocTargetEmployeeId] = useState<string | null>(null)
  const [viewingDossier, setViewingDossier] = useState<{
    key: string
    employeeId?: string | null
    onboardingId?: string | null
    name: string
    departmentName?: string
    designationName?: string
    branchName?: string
    email?: string
    phone?: string
    isCandidate: boolean
    docs: any[]
    totalCount: number
    verifiedCount: number
    pendingCount: number
    rejectedCount: number
  } | null>(null)
  const [docPreviewModal, setDocPreviewModal] = useState<{
    open: boolean
    doc: any
    blobUrl?: string
    loading?: boolean
    error?: string
  } | null>(null)

  // Recruitment Module State
  const [recruitmentSubTab, setRecruitmentSubTab] = useState<'pipeline' | 'openings'>('pipeline')
  const [recruitmentJobStatusFilter, setRecruitmentJobStatusFilter] = useState<string>('ALL')
  const [candidateJobFilter, setCandidateJobFilter] = useState<string>('')
  const [candidateStageFilter, setCandidateStageFilter] = useState<string>('')
  const [candidateSourceFilter, setCandidateSourceFilter] = useState<string>('')
  const [candidateSearchQuery, setCandidateSearchQuery] = useState<string>('')
  const debouncedCandidateSearch = useDebounce(candidateSearchQuery, 300)
  const [selectedCandidateForDetails, setSelectedCandidateForDetails] = useState<any>(null)
  const [selectedCandidateForInterview, setSelectedCandidateForInterview] = useState<any>(null)
  const [selectedCandidateForFeedback, setSelectedCandidateForFeedback] = useState<any>(null)
  const [selectedCandidateForReject, setSelectedCandidateForReject] = useState<any>(null)
  const [selectedCandidateForHire, setSelectedCandidateForHire] = useState<any>(null)
  const [editingJob, setEditingJob] = useState<any>(null)
  const [jobFormDeptId, setJobFormDeptId] = useState<string>('')
  const [selectedResumeFile, setSelectedResumeFile] = useState<File | null>(null)
  const [resumeDragActive, setResumeDragActive] = useState<boolean>(false)
  const [previewResumePdfCandidate, setPreviewResumePdfCandidate] = useState<any>(null)
  const [selectedJobForShare, setSelectedJobForShare] = useState<any>(null)
  const [copiedApplyLink, setCopiedApplyLink] = useState<boolean>(false)
  const [googleFormInputUrl, setGoogleFormInputUrl] = useState<string>('')
  const [copiedGoogleFormLink, setCopiedGoogleFormLink] = useState<boolean>(false)
  const replaceResumeInputRef = useRef<HTMLInputElement>(null)

  const candidateQuestionnaire = useMemo(() => {
    if (!selectedCandidateForDetails?.interviewNotes) return null
    try {
      const match = selectedCandidateForDetails.interviewNotes.match(/• Questionnaire JSON:\s*(\{.*\})/)
      if (match && match[1]) {
        return JSON.parse(match[1])
      }
    } catch {
      // fallback
    }
    return null
  }, [selectedCandidateForDetails])

  useEffect(() => {
    if (createdWhatsappCooldown <= 0) return
    const t = setInterval(() => setCreatedWhatsappCooldown(prev => (prev <= 1 ? 0 : prev - 1)), 1000)
    return () => clearInterval(t)
  }, [createdWhatsappCooldown])

  // Queries
  const { data: dashboardData, isLoading: isDashboardLoading } = useHrDashboard()
  const { data: rawEmployees, isLoading: isEmployeesLoading } = useHrEmployees()
  const { data: performanceEmployees = [] } = useHrAllAuthorizedEmployees()
  const { data: rawDepartments } = useHrDepartments()
  const { data: rawDesignations } = useHrDesignations()
  const { data: onboardings = [], isLoading: isOnboardingsLoading, refetch: refetchOnboardings } = useOnboardings({
    status: onboardingStatusFilter || undefined,
    search: debouncedOnboardingSearch.trim() || undefined,
  })
  const createOnboardingMutation = useCreateOnboardingInvite()
  const sendInviteMutation = useSendOnboardingInvite()
  const resendOnboardingMutation = useResendOnboardingInvite()
  const deleteOnboardingMutation = useDeleteOnboarding()
  const retryEmailMutation = useRetryOnboardingEmail()
  const retryWhatsAppMutation = useRetryOnboardingWhatsApp()

  // Attendance Mutations & Queries
  const correctAttendanceMutation = useCorrectAttendance()
  const recordManualAttendanceMutation = useRecordManualAttendance()
  const registerDeviceMutation = useRegisterAttendanceDevice()
  const updateDeviceMutation = useUpdateAttendanceDevice()
  const toggleDeviceStatusMutation = useToggleAttendanceDeviceStatus()
  const deleteDeviceMutation = useDeleteAttendanceDevice()
  const testDeviceMutation = useTestAttendanceDevice()
  const syncDeviceMutation = useSyncAttendanceDevice()
  const simulatePunchMutation = useSimulateAttendancePunch()

  const effectiveAttendanceSource =
    attendanceSubTab === 'manual'
      ? 'MANUAL'
      : attendanceSubTab === 'fingerprint'
      ? 'FINGERPRINT'
      : attendanceSubTab === 'face'
      ? 'FACE_RECOGNITION'
      : (attendanceSourceFilter || undefined)

  const { data: attendanceRecords = [], isLoading: isAttendanceLoading } = useHrAttendance({
    date: attendanceDate,
    departmentId: attendanceDeptFilter || undefined,
    designationId: attendanceDesigFilter || undefined,
    status: attendanceStatusFilter || undefined,
    source: effectiveAttendanceSource,
    search: debouncedAttendanceSearch.trim() || undefined,
  })
  const expenseAttendanceStartDate = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const expenseAttendanceEndDate = new Date().toISOString().slice(0, 10)
  const { data: expenseDutyRecords = [] } = useHrAttendance({
    employeeId: selectedExpenseEmployeeId || undefined,
    startDate: expenseAttendanceStartDate,
    endDate: expenseAttendanceEndDate,
    enabled: Boolean(selectedExpenseEmployeeId),
  })

  const { data: attendanceDevices = [], isLoading: isDevicesLoading } = useAttendanceDevices(
    deviceTypeFilter !== 'ALL' ? { deviceType: deviceTypeFilter } : undefined
  )
  const { data: auditLogs = [], isLoading: isAuditLoading } = useAttendanceAudit(selectedRecordForAudit?.id)
  const { data: deviceSyncLogs = [], isLoading: isSyncLogsLoading } = useDeviceSyncLogs(selectedDeviceForLogs?.id)
  const { data: branchesData } = useBranches()
  const activeBranches = useMemo(() => {
    const list = Array.isArray(branchesData) ? branchesData : (branchesData?.data || [])
    return list.filter((b: any) => b.status === 'ACTIVE' || !b.status)
  }, [branchesData])
  const { data: leaveRequests = [], isLoading: isLeavesLoading } = useHrLeaves({
    scope: leaveSubTab === 'my' ? 'my' : (leaveSubTab === 'team' ? 'team' : 'all'),
    status: leaveStatusFilter || undefined,
    employeeId: leaveEmployeeFilter || undefined,
  })
  const { data: leaveTypes = [], isLoading: isLeaveTypesLoading } = useLeaveTypes()
  const { data: detailedBalances = [], isLoading: isBalancesLoading } = useDetailedLeaveBalances({ year: payrollYear })
  const { data: holidayCalendars = [], isLoading: isCalendarsLoading } = useHolidayCalendars({ year: payrollYear })
  
  const activeCalendarId = selectedCalendarId || holidayCalendars.find((c: any) => c.isDefault)?.id || holidayCalendars[0]?.id
  const { data: holidays = [], isLoading: isHolidaysLoading } = useHolidays({ calendarId: activeCalendarId, year: payrollYear })
  const { data: visualCalendarData, isLoading: isVisualLoading } = useVisualCalendar({ year: visualYear, month: visualMonth })

  const { data: payrollRecords = [], isLoading: isPayrollLoading } = useHrPayroll({ month: payrollMonth, year: payrollYear })
  const { data: shifts = [], isLoading: isShiftsLoading } = useHrShifts()
  const { data: employeeShifts = [], isLoading: isEmployeeShiftsLoading } = useHrEmployeeShifts()
  const { data: documents = [], isLoading: isDocsLoading, refetch: refetchDocuments } = useHrDocuments({
    source: docSourceFilter !== 'all' ? docSourceFilter : undefined,
    documentType: docTypeFilter !== 'ALL' ? docTypeFilter : undefined,
    status: docStatusFilter !== 'ALL' ? docStatusFilter : undefined,
    employeeId: docEmployeeFilter !== 'ALL' ? docEmployeeFilter : undefined,
    search: debouncedDocSearch.trim() || undefined,
  })
  const { data: expenses = [], isLoading: isExpensesLoading, refetch: refetchExpenses } = useHrExpenses({
    employeeId: expenseEmployeeFilter !== 'ALL' ? expenseEmployeeFilter : undefined,
    status: expenseStatusFilter !== 'ALL' ? expenseStatusFilter : undefined,
    category: expenseCategoryFilter !== 'ALL' ? expenseCategoryFilter : undefined,
    relatedModule: expenseModuleFilter !== 'ALL' ? expenseModuleFilter : undefined,
    startDate: expenseReportStartDate || undefined,
    endDate: expenseReportEndDate || undefined,
    search: expenseSearch.trim() || undefined,
  })
  const { data: expenseReferences = [], isLoading: isReferencesLoading } = useHrExpenseReferences(
    selectedExpenseModule,
    expenseReferenceSearch.trim() || undefined,
  )
  const { data: expenseReport } = useHrExpenseReport({
    startDate: expenseReportStartDate || undefined,
    endDate: expenseReportEndDate || undefined,
    status: expenseStatusFilter !== 'ALL' ? expenseStatusFilter : undefined,
    relatedModule: expenseModuleFilter !== 'ALL' ? expenseModuleFilter : undefined,
  })
  const { data: recruitmentJobs = [], isLoading: isJobsLoading } = useHrRecruitmentJobs({
    status: recruitmentJobStatusFilter !== 'ALL' ? recruitmentJobStatusFilter : undefined,
  })
  const { data: candidates = [], isLoading: isCandidatesLoading } = useHrJobCandidates({
    jobId: candidateJobFilter || undefined,
    stage: candidateStageFilter || undefined,
    source: candidateSourceFilter || undefined,
    search: debouncedCandidateSearch.trim() || undefined,
  })
  const { data: rawPerformanceReviews = [], isLoading: isPerformanceLoading } = useHrPerformanceReviews({ year: payrollYear, employeeId: perfEmployeeFilter || undefined })
  const { data: trainingPrograms = [], isLoading: isTrainingLoading } = useHrTrainingPrograms()
  const { data: trainingHistory = [], isLoading: isTrainingHistoryLoading } = useEmployeeTrainingHistory(trainingHistoryEmployeeId)
  const trainingReportParams = useMemo(() => ({
    ...(trainingReportDepartmentId ? { departmentId: trainingReportDepartmentId } : {}),
    ...(trainingReportDesignationId ? { designationId: trainingReportDesignationId } : {}),
    ...(trainingReportBranchId ? { branchId: trainingReportBranchId } : {}),
    ...(trainingReportProgramId ? { programId: trainingReportProgramId } : {}),
    ...(trainingReportStatusFilter ? { status: trainingReportStatusFilter } : {}),
    ...(trainingReportStartDate ? { startDate: trainingReportStartDate } : {}),
    ...(trainingReportEndDate ? { endDate: trainingReportEndDate } : {}),
  }), [
    trainingReportDepartmentId,
    trainingReportDesignationId,
    trainingReportBranchId,
    trainingReportProgramId,
    trainingReportStatusFilter,
    trainingReportStartDate,
    trainingReportEndDate,
  ])
  const { data: trainingReport = [], isLoading: isTrainingReportLoading, refetch: refetchTrainingReport } = useHrTrainingReport(trainingReportParams, activeTab === 'training')

  const filteredTrainingReport = useMemo(() => {
    return trainingReport.filter((row: any) => {
      if (trainingReportProgramId && row.programId !== trainingReportProgramId && row.trainingProgram?.id !== trainingReportProgramId) {
        return false
      }
      if (trainingReportStatusFilter) {
        const matchesStatus =
          row.attendanceStatus === trainingReportStatusFilter ||
          row.certificationStatus === trainingReportStatusFilter
        if (!matchesStatus) return false
      }
      if (trainingReportSearch) {
        const q = trainingReportSearch.toLowerCase()
        const empName = (row.employee?.name || '').toLowerCase()
        const progTitle = (row.trainingProgram?.title || '').toLowerCase()
        const dept = (row.employee?.department?.name || '').toLowerCase()
        const desig = (row.employee?.designation?.name || '').toLowerCase()
        if (!empName.includes(q) && !progTitle.includes(q) && !dept.includes(q) && !desig.includes(q)) {
          return false
        }
      }
      return true
    })
  }, [trainingReport, trainingReportProgramId, trainingReportStatusFilter, trainingReportSearch])

  const trainingReportStats = useMemo(() => {
    const total = trainingReport.length
    const enrolled = trainingReport.filter((r: any) => r.attendanceStatus === 'ENROLLED').length
    const inProgress = trainingReport.filter((r: any) => r.attendanceStatus === 'ATTENDED').length
    const completed = trainingReport.filter((r: any) => r.attendanceStatus === 'COMPLETED' || r.certificationStatus === 'CERTIFIED').length
    const failed = trainingReport.filter((r: any) => r.certificationStatus === 'FAILED').length
    return { total, enrolled, inProgress, completed, failed }
  }, [trainingReport])
  const reportParams = useMemo<Record<string, string>>(() => {
    const params: Record<string, string> = {}
    if (reportType === 'attendance') {
      params.startDate = reportStartDate
      params.endDate = reportEndDate
    } else if (reportType === 'payroll') {
      params.month = String(reportMonth)
      params.year = String(reportYear)
    } else if (reportType === 'leave') {
      params.year = String(reportYear)
    }
    return params
  }, [reportType, reportStartDate, reportEndDate, reportMonth, reportYear])
  const { data: reportData, isLoading: isReportLoading, refetch: refetchReport } = useHrReport(reportType, reportParams)

  // Safe collections
  const employees = useMemo(() => {
    if (Array.isArray(rawEmployees)) return rawEmployees
    if (rawEmployees && Array.isArray((rawEmployees as any).items)) return (rawEmployees as any).items
    return []
  }, [rawEmployees])

  const currentEmployee = useMemo(() => {
    if (!employees || employees.length === 0) return null
    if (user?.email) {
      const byEmail = employees.find((e: any) => e.email?.toLowerCase() === user.email.toLowerCase())
      if (byEmail) return byEmail
    }
    const fullName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || (user as any)?.name
    if (fullName) {
      const byName = employees.find((e: any) => e.name?.toLowerCase() === fullName.toLowerCase())
      if (byName) return byName
    }
    return null
  }, [employees, user])

  const isSelfLeaveRequest = (req: any) => {
    if (!req) return false
    if (currentEmployee?.id && (req.employeeId === currentEmployee.id || req.employee?.id === currentEmployee.id)) {
      return true
    }
    if (user?.email && req.employee?.email && req.employee.email.toLowerCase() === user.email.toLowerCase()) {
      return true
    }
    const fullName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || (user as any)?.name
    if (fullName && req.employee?.name && req.employee.name.toLowerCase() === fullName.toLowerCase()) {
      return true
    }
    return false
  }

  const handleApproveLeave = (req: any) => {
    if (isSelfLeaveRequest(req)) {
      toast.error('Self-approval is not permitted. A manager cannot approve their own leave request. It must be approved by another manager or administrator.')
      return
    }
    approveLeaveMutation.mutate(req.id)
  }

  const departments = useMemo(() => {
    if (Array.isArray(rawDepartments)) return rawDepartments
    if (rawDepartments && Array.isArray((rawDepartments as any).items)) return (rawDepartments as any).items
    return []
  }, [rawDepartments])

  const designations = useMemo(() => {
    if (Array.isArray(rawDesignations)) return rawDesignations
    if (rawDesignations && Array.isArray((rawDesignations as any).items)) return (rawDesignations as any).items
    return []
  }, [rawDesignations])

  // Filtered departments list
  const filteredDepartments = useMemo(() => {
    if (!deptSearch.trim()) return departments
    const q = deptSearch.toLowerCase().trim()
    return departments.filter(
      (dept: any) =>
        dept.name?.toLowerCase().includes(q) ||
        dept.description?.toLowerCase().includes(q)
    )
  }, [departments, deptSearch])

  // Filtered designations list
  const filteredDesignations = useMemo(() => {
    const q = desigSearch.toLowerCase().trim()
    return designations.filter((des: any) => {
      const title = (des.title || des.name || '').toLowerCase()
      const desc = (des.description || '').toLowerCase()
      const matchesSearch = !q || title.includes(q) || desc.includes(q)
      const matchesDept = !desigDeptFilter || des.departmentId === desigDeptFilter || des.department?.id === desigDeptFilter
      const matchesStatus = !desigStatusFilter || (des.status || 'ACTIVE').toUpperCase() === desigStatusFilter.toUpperCase()
      return matchesSearch && matchesDept && matchesStatus
    })
  }, [designations, desigSearch, desigDeptFilter, desigStatusFilter])

  // Filtered Performance Reviews
  const performanceReviews = useMemo(() => {
    return (rawPerformanceReviews || []).filter((rev: any) => {
      if (perfPeriodFilter) {
        const filterNorm = perfPeriodFilter.trim().toLowerCase().replace(/[\s_]+/g, '')
        const revNorm = (rev.reviewPeriod || '').trim().toLowerCase().replace(/[\s_]+/g, '')
        if (filterNorm !== revNorm && rev.reviewPeriod !== perfPeriodFilter) {
          return false
        }
      }
      if (debouncedPerfSearch.trim()) {
        const q = debouncedPerfSearch.toLowerCase()
        const empName = (rev.employee?.name || '').toLowerCase()
        const comments = (rev.comments || '').toLowerCase()
        const strengths = (rev.strengths || '').toLowerCase()
        const period = (rev.reviewPeriod || '').toLowerCase()
        const reviewer = (rev.reviewer?.name || '').toLowerCase()
        if (!empName.includes(q) && !comments.includes(q) && !strengths.includes(q) && !period.includes(q) && !reviewer.includes(q)) return false
      }
      return true
    })
  }, [rawPerformanceReviews, perfPeriodFilter, debouncedPerfSearch])

  // Complete staff & karigar performance roster mapped with evaluation status
  const employeePerformanceRoster = useMemo(() => {
    const list = Array.isArray(employees) ? employees : []
    return list.map((emp: any) => {
      const empReviews = (rawPerformanceReviews || []).filter((r: any) => r.employeeId === emp.id)
      const sorted = [...empReviews].sort((a: any, b: any) => {
        const timeA = new Date(a.reviewDate || a.createdAt).getTime()
        const timeB = new Date(b.reviewDate || b.createdAt).getTime()
        return timeB - timeA
      })
      const latestReview = sorted[0] || null
      return {
        ...emp,
        reviewsCount: empReviews.length,
        latestReview,
        isEvaluated: !!latestReview,
        overallRating: latestReview?.overallRating ?? null,
        reviewPeriod: latestReview?.reviewPeriod ?? null,
        reviewStatus: latestReview ? (latestReview.status || 'FINALIZED') : 'PENDING_REVIEW',
      }
    })
  }, [employees, rawPerformanceReviews])

  // Filtered employee performance roster
  const filteredPerformanceRoster = useMemo(() => {
    return employeePerformanceRoster.filter((emp: any) => {
      if (perfStatusFilter === 'EVALUATED' && !emp.isEvaluated) return false
      if (perfStatusFilter === 'PENDING' && emp.isEvaluated) return false
      if (perfEmployeeFilter && emp.id !== perfEmployeeFilter) return false
      if (perfPeriodFilter) {
        if (!emp.reviewPeriod) return false
        const filterNorm = perfPeriodFilter.trim().toLowerCase().replace(/[\s_]+/g, '')
        const revNorm = (emp.reviewPeriod || '').trim().toLowerCase().replace(/[\s_]+/g, '')
        if (filterNorm !== revNorm && emp.reviewPeriod !== perfPeriodFilter) return false
      }
      if (debouncedPerfSearch.trim()) {
        const q = debouncedPerfSearch.toLowerCase()
        const nameMatch = (emp.name || '').toLowerCase().includes(q)
        const emailMatch = (emp.email || '').toLowerCase().includes(q)
        const deptMatch = (emp.department?.name || '').toLowerCase().includes(q)
        const desigMatch = (emp.designation?.name || '').toLowerCase().includes(q)
        const branchMatch = (emp.branch?.name || '').toLowerCase().includes(q)
        const reviewerMatch = (emp.latestReview?.reviewer?.name || '').toLowerCase().includes(q)
        if (!nameMatch && !emailMatch && !deptMatch && !desigMatch && !branchMatch && !reviewerMatch) return false
      }
      return true
    })
  }, [employeePerformanceRoster, perfStatusFilter, perfEmployeeFilter, perfPeriodFilter, debouncedPerfSearch])

  // Complete Employee Document Dossiers (Grouped by Employee / Person)
  const employeeDossiers = useMemo(() => {
    const map = new Map<string, {
      key: string
      employeeId?: string | null
      onboardingId?: string | null
      name: string
      departmentName?: string
      designationName?: string
      branchName?: string
      email?: string
      phone?: string
      isCandidate: boolean
      docs: any[]
      totalCount: number
      verifiedCount: number
      pendingCount: number
      rejectedCount: number
    }>()

    // 1. Group all loaded documents by person
    for (const doc of documents) {
      const key = doc.employeeId
        ? `emp_${doc.employeeId}`
        : doc.onboardingId
          ? `onb_${doc.onboardingId}`
          : `name_${doc.employeeName || 'unknown'}`

      const existing = map.get(key)
      const isVerified = doc.verified === true || doc.status === 'VERIFIED' || doc.status === 'APPROVED'
      const isRejected = doc.status === 'REJECTED'

      if (existing) {
        existing.docs.push(doc)
        existing.totalCount += 1
        if (isVerified) existing.verifiedCount += 1
        else if (isRejected) existing.rejectedCount += 1
        else existing.pendingCount += 1

        if (!existing.designationName && (doc.employee?.designation?.name || doc.employee?.designation)) {
          existing.designationName = typeof doc.employee.designation === 'string' ? doc.employee.designation : doc.employee.designation.name
        }
        if (!existing.departmentName && (doc.employee?.department?.name || doc.employee?.department)) {
          existing.departmentName = typeof doc.employee.department === 'string' ? doc.employee.department : doc.employee.department.name
        }
        if (!existing.branchName && (doc.employee?.branch?.name || doc.employee?.branch)) {
          existing.branchName = typeof doc.employee.branch === 'string' ? doc.employee.branch : doc.employee.branch.name
        }
        if (!existing.email && doc.employee?.email) {
          existing.email = doc.employee.email
        }
      } else {
        const matchedEmployee = doc.employeeId ? (employees || []).find((e: any) => e.id === doc.employeeId) : null
        const matchedOnboarding = doc.onboardingId ? (onboardings || []).find((o: any) => o.id === doc.onboardingId) : null

        const name = doc.employee?.name || doc.employeeName || matchedEmployee?.name || matchedOnboarding?.name || 'Staff Member'
        const departmentName = (doc.employee?.department?.name || doc.employee?.department) ?? (matchedEmployee?.department?.name || matchedOnboarding?.department?.name || '')
        const designationName = (doc.employee?.designation?.name || doc.employee?.designation) ?? (matchedEmployee?.designation?.name || matchedOnboarding?.designation?.name || '')
        const branchName = (doc.employee?.branch?.name || doc.employee?.branch) ?? (matchedEmployee?.branch?.name || matchedOnboarding?.branch?.name || '')
        const email = doc.employee?.email || matchedEmployee?.email || matchedOnboarding?.email || ''
        const phone = doc.employee?.phone || matchedEmployee?.phone || matchedOnboarding?.phone || ''
        const isCandidate = doc.source === 'ONBOARDING' && !doc.employeeId

        map.set(key, {
          key,
          employeeId: doc.employeeId || null,
          onboardingId: doc.onboardingId || null,
          name,
          departmentName: typeof departmentName === 'string' ? departmentName : (departmentName?.name || ''),
          designationName: typeof designationName === 'string' ? designationName : (designationName?.name || ''),
          branchName: typeof branchName === 'string' ? branchName : (branchName?.name || ''),
          email,
          phone,
          isCandidate,
          docs: [doc],
          totalCount: 1,
          verifiedCount: isVerified ? 1 : 0,
          pendingCount: !isVerified && !isRejected ? 1 : 0,
          rejectedCount: isRejected ? 1 : 0,
        })
      }
    }

    // 2. Also map active employees so HR sees compliance for the full workforce
    for (const emp of (employees || [])) {
      const key = `emp_${emp.id}`
      if (!map.has(key)) {
        map.set(key, {
          key,
          employeeId: emp.id,
          onboardingId: null,
          name: emp.name,
          departmentName: emp.department?.name || '',
          designationName: emp.designation?.name || '',
          branchName: emp.branch?.name || '',
          email: emp.email || '',
          phone: emp.phone || '',
          isCandidate: false,
          docs: [],
          totalCount: 0,
          verifiedCount: 0,
          pendingCount: 0,
          rejectedCount: 0,
        })
      }
    }

    return Array.from(map.values())
  }, [documents, employees, onboardings])

  // Synchronize active viewing dossier on documents update
  useEffect(() => {
    if (!viewingDossier) return
    const updated = employeeDossiers.find(d => d.key === viewingDossier.key)
    if (updated) {
      setViewingDossier(updated)
    }
  }, [employeeDossiers])

  // Filtered employee dossiers
  const filteredEmployeeDossiers = useMemo(() => {
    return employeeDossiers.filter((dossier) => {
      if (docEmployeeFilter !== 'ALL') {
        if (dossier.employeeId !== docEmployeeFilter) return false
      }
      if (docStatusFilter === 'VERIFIED') {
        if (dossier.totalCount === 0 || dossier.verifiedCount !== dossier.totalCount) return false
      } else if (docStatusFilter === 'PENDING') {
        if (dossier.pendingCount === 0 && dossier.totalCount > 0) return false
      } else if (docStatusFilter === 'REJECTED') {
        if (dossier.rejectedCount === 0) return false
      }
      if (docTypeFilter !== 'ALL') {
        if (!dossier.docs.some((d: any) => d.documentType === docTypeFilter)) return false
      }
      if (debouncedDocSearch.trim()) {
        const q = debouncedDocSearch.toLowerCase()
        const nameMatch = (dossier.name || '').toLowerCase().includes(q)
        const desigMatch = (dossier.designationName || '').toLowerCase().includes(q)
        const deptMatch = (dossier.departmentName || '').toLowerCase().includes(q)
        const branchMatch = (dossier.branchName || '').toLowerCase().includes(q)
        const docNameMatch = dossier.docs.some((d: any) =>
          (d.documentName || '').toLowerCase().includes(q) ||
          (d.documentType || '').toLowerCase().includes(q) ||
          (d.documentNumber || '').toLowerCase().includes(q)
        )
        if (!nameMatch && !desigMatch && !deptMatch && !branchMatch && !docNameMatch) return false
      }
      return true
    })
  }, [employeeDossiers, docEmployeeFilter, docStatusFilter, docTypeFilter, debouncedDocSearch])

  // Filtered Training Programs
  const filteredTrainingPrograms = useMemo(() => {
    return (trainingPrograms || []).filter((prog: any) => {
      if (trainingCategoryFilter && prog.category !== trainingCategoryFilter) return false
      if (trainingStatusFilter && prog.status !== trainingStatusFilter) return false
      if (debouncedTrainingSearch.trim()) {
        const q = debouncedTrainingSearch.toLowerCase()
        const title = (prog.title || '').toLowerCase()
        const trainer = (prog.trainer || '').toLowerCase()
        const desc = (prog.description || '').toLowerCase()
        const loc = (prog.location || '').toLowerCase()
        if (!title.includes(q) && !trainer.includes(q) && !desc.includes(q) && !loc.includes(q)) return false
      }
      return true
    })
  }, [trainingPrograms, trainingCategoryFilter, trainingStatusFilter, debouncedTrainingSearch])

  // Live-synced selected training program
  const activeSelectedProgram = useMemo(() => {
    if (!selectedTrainingProgram) return null
    return (trainingPrograms || []).find((p: any) => p.id === selectedTrainingProgram.id) || selectedTrainingProgram
  }, [selectedTrainingProgram, trainingPrograms])

  const handleClearPerfFilters = () => {
    setPerfSearch('')
    setPerfEmployeeFilter('')
    setPerfPeriodFilter('')
    setPerfStatusFilter('ALL')
  }

  const handleClearTrainingFilters = () => {
    setTrainingSearch('')
    setTrainingCategoryFilter('')
    setTrainingStatusFilter('')
  }

  // Designation options filtered by selected department in the Attendance list filter
  const filteredAttendanceDesigOptions = useMemo(() => {
    if (!attendanceDeptFilter) return designations
    return designations.filter((d: any) => d.departmentId === attendanceDeptFilter || d.department?.id === attendanceDeptFilter)
  }, [designations, attendanceDeptFilter])

  const handleAttendanceDeptChange = (newDeptId: string) => {
    setAttendanceDeptFilter(newDeptId)
    if (newDeptId && attendanceDesigFilter) {
      const match = designations.find(
        (d: any) => d.id === attendanceDesigFilter && (d.departmentId === newDeptId || d.department?.id === newDeptId)
      )
      if (!match) {
        setAttendanceDesigFilter('')
      }
    }
  }

  const handleClearAttendanceFilters = () => {
    setAttendanceSearch('')
    setAttendanceDeptFilter('')
    setAttendanceDesigFilter('')
    setAttendanceStatusFilter('')
    setAttendanceSourceFilter('')
  }

  const hasActiveAttendanceFilters = Boolean(
    attendanceSearch.trim() ||
    attendanceDeptFilter ||
    attendanceDesigFilter ||
    attendanceStatusFilter ||
    attendanceSourceFilter
  )

  // Record Attendance cascading options
  const modalRecordDesigOptions = useMemo(() => {
    if (!recordDeptId) return designations
    return designations.filter((d: any) => d.departmentId === recordDeptId || d.department?.id === recordDeptId)
  }, [designations, recordDeptId])

  const modalRecordEmpOptions = useMemo(() => {
    return employees.filter((e: any) => {
      if (recordDeptId && e.departmentId !== recordDeptId && e.department?.id !== recordDeptId) return false
      if (recordDesigId && e.designationId !== recordDesigId && e.designation?.id !== recordDesigId) return false
      return true
    })
  }, [employees, recordDeptId, recordDesigId])

  const selectedRecordEmp = useMemo(() => {
    return employees.find((e: any) => e.id === recordEmpId)
  }, [employees, recordEmpId])

  const handleRecordDeptChange = (newDeptId: string) => {
    setRecordDeptId(newDeptId)
    let nextDesigId = recordDesigId
    if (newDeptId && recordDesigId) {
      const isValid = designations.some(
        (d: any) => d.id === recordDesigId && (d.departmentId === newDeptId || d.department?.id === newDeptId)
      )
      if (!isValid) {
        nextDesigId = ''
        setRecordDesigId('')
      }
    }
    if (recordEmpId) {
      const currentEmp = employees.find((e: any) => e.id === recordEmpId)
      if (
        !currentEmp ||
        (newDeptId && currentEmp.departmentId !== newDeptId && currentEmp.department?.id !== newDeptId) ||
        (nextDesigId && currentEmp.designationId !== nextDesigId && currentEmp.designation?.id !== nextDesigId)
      ) {
        setRecordEmpId('')
      }
    }
  }

  const handleRecordDesigChange = (newDesigId: string) => {
    setRecordDesigId(newDesigId)
    if (recordEmpId) {
      const currentEmp = employees.find((e: any) => e.id === recordEmpId)
      if (
        !currentEmp ||
        (newDesigId && currentEmp.designationId !== newDesigId && currentEmp.designation?.id !== newDesigId)
      ) {
        setRecordEmpId('')
      }
    }
  }

  const openRecordAttendanceModal = () => {
    setRecordDeptId(attendanceDeptFilter || '')
    setRecordDesigId(attendanceDesigFilter || '')
    setRecordEmpId('')
    setModalType('attendance')
  }

  // Employee Invite modal cascading options
  const modalInviteDesigOptions = useMemo(() => {
    if (!inviteDeptId) return designations
    const matched = designations.filter(
      (d: any) => d.departmentId === inviteDeptId || d.department?.id === inviteDeptId
    )
    if (matched.length > 0) return matched
    // If no department-specific designations exist yet, show all active designations as fallback
    return designations
  }, [designations, inviteDeptId])

  const handleInviteDeptChange = (newDeptId: string) => {
    setInviteDeptId(newDeptId)
    if (newDeptId && inviteDesigId) {
      const isValid = designations.some(
        (d: any) => d.id === inviteDesigId && (d.departmentId === newDeptId || d.department?.id === newDeptId)
      )
      if (!isValid) {
        setInviteDesigId('')
      }
    }
  }

  const openInviteEmployeeModal = () => {
    setInviteDeptId('')
    setInviteDesigId('')
    setInviteWorkerCategory('PERMANENT_EMPLOYEE')
    setModalType('employee')
  }

  // Mutations
  const createEmployeeMutation = useCreateHrEmployee()
  const createDepartmentMutation = useCreateHrDepartment()
  const updateDepartmentMutation = useUpdateHrDepartment()
  const deleteDepartmentMutation = useDeleteHrDepartment()
  const createDesignationMutation = useCreateHrDesignation()
  const updateDesignationMutation = useUpdateHrDesignation()
  const deleteDesignationMutation = useDeleteHrDesignation()
  const recordAttendanceMutation = useRecordAttendance()
  const createLeaveMutation = useCreateLeaveRequest()
  const approveLeaveMutation = useApproveLeave()
  const rejectLeaveMutation = useRejectLeave()
  const processPayrollMutation = useProcessPayroll()
  const approvePayrollMutation = useApprovePayroll()
  const markPayrollPaidMutation = useMarkPayrollPaid()
  const createShiftMutation = useCreateShift()
  const assignShiftMutation = useAssignShift()
  const batchAssignShiftsMutation = useBatchAssignShifts()
  const createDocMutation = useCreateDocument()
  const verifyDocMutation = useVerifyDocument()
  const deleteDocMutation = useDeleteDocument()
  const createExpenseMutation = useCreateExpenseClaim()
  const approveExpenseMutation = useApproveExpenseClaim()
  const requestExpenseCorrectionMutation = useRequestExpenseCorrection()
  const resubmitExpenseMutation = useResubmitExpenseClaim()
  const rejectExpenseMutation = useRejectExpenseClaim()
  const reimburseExpenseMutation = useReimburseExpenseClaim()
  const reverseExpenseReimbursementMutation = useReverseExpenseReimbursement()
  const createJobMutation = useCreateRecruitmentJob()
  const updateJobMutation = useUpdateRecruitmentJob()
  const closeJobMutation = useCloseRecruitmentJob()
  const createCandidateMutation = useCreateJobCandidate()
  const uploadResumeMutation = useUploadCandidateResume()
  const deleteResumeMutation = useDeleteCandidateResume()
  const updateCandidateStageMutation = useUpdateCandidateStage()
  const scheduleInterviewMutation = useScheduleCandidateInterview()
  const recordFeedbackMutation = useRecordInterviewFeedback()
  const rejectCandidateMutation = useRejectCandidate()
  const hireCandidateMutation = useHireCandidate()
  const createPerformanceMutation = useCreatePerformanceReview()
  const deletePerformanceMutation = useDeletePerformanceReview()
  const createTrainingMutation = useCreateTrainingProgram()
  const deleteTrainingMutation = useDeleteTrainingProgram()
  const enrollParticipantMutation = useEnrollTrainingParticipant()
  const updateParticipantMutation = useUpdateParticipantStatus()
  const removeParticipantMutation = useRemoveTrainingParticipant()
  const updateTrainingProgramMutation = useUpdateTrainingProgram()
  const trainingAttendanceMutation = useRecordTrainingAttendance()
  const trainingAssessmentMutation = useSaveTrainingAssessment()
  const trainingCertificateMutation = useUploadTrainingCertificate()
  const cancelLeaveMutation = useCancelLeave()
  const calculateLeaveMutation = useCalculateLeave()
  const correctLeaveMutation = useCorrectLeaveException()
  const adjustBalanceMutation = useAdjustLeaveBalance()
  const createLeaveTypeMutation = useCreateLeaveType()
  const updateLeaveTypeMutation = useUpdateLeaveType()
  const createCalendarMutation = useCreateHolidayCalendar()
  const updateCalendarMutation = useUpdateHolidayCalendar()
  const deleteCalendarMutation = useDeleteHolidayCalendar()
  const createHolidayMutation = useCreateHoliday()
  const updateHolidayMutation = useUpdateHoliday()
  const deleteHolidayMutation = useDeleteHoliday()

  // Live Leave Day Calculation
  useEffect(() => {
    if (modalType !== 'leave') return
    const empId = applyEmpId || currentEmployee?.id || (employees[0]?.id ?? '')
    if (!empId || !applyStartDate || !applyEndDate) return
    let active = true
    setIsCalculating(true)
    calculateLeaveMutation.mutateAsync({
      employeeId: empId,
      startDate: applyStartDate,
      endDate: applyEndDate,
      isHalfDay: applyIsHalfDay,
      halfDayPeriod: applyIsHalfDay ? applyHalfDayPeriod : undefined,
    }).then((res) => {
      if (active) {
        setCalcPreview(res)
        setIsCalculating(false)
      }
    }).catch(() => {
      if (active) {
        setCalcPreview(null)
        setIsCalculating(false)
      }
    })
    return () => { active = false }
  }, [modalType, applyEmpId, applyStartDate, applyEndDate, applyIsHalfDay, applyHalfDayPeriod, employees, currentEmployee])

  // ─── Industrial Payroll State & Hooks ─────────────────────────────────────────
  const [payrollSubView, setPayrollSubView] = useState<'register' | 'structures' | 'config' | 'reports'>('register')
  const [selectedPayslipId, setSelectedPayslipId] = useState<string | null>(null)
  const [selectedPaymentRecord, setSelectedPaymentRecord] = useState<PayrollRecordItem | null>(null)
  const [reopenReason, setReopenReason] = useState('')
  const [selectedPayrollReport, setSelectedPayrollReport] = useState('SUMMARY')
  const [selectedStructureEmployeeId, setSelectedStructureEmployeeId] = useState<string>('')

  const { data: payrollConfig } = usePayrollConfig()
  const { data: salaryStructures = [] } = useSalaryStructures()
  const { data: payrollPeriods = [] } = usePayrollPeriods(payrollYear)
  const currentPeriod = useMemo(() => {
    return payrollPeriods.find((p: any) => p.month === payrollMonth && p.year === payrollYear)
  }, [payrollPeriods, payrollMonth, payrollYear])

  const activeStructure = useMemo(() => {
    return salaryStructures.find((s: any) => s.employeeId === selectedStructureEmployeeId)
  }, [salaryStructures, selectedStructureEmployeeId])

  const { data: periodExceptions = [] } = usePeriodExceptions(currentPeriod?.id)
  const { data: payslipData, isLoading: isPayslipLoading } = usePayslip(selectedPayslipId || undefined)
  const { data: payrollReportContent, isLoading: isPayrollReportLoading } = usePayrollReportData(currentPeriod?.id, selectedPayrollReport)

  const updateConfigMutation = useUpdatePayrollConfig()
  const saveStructureMutation = useSaveSalaryStructure()
  const processIndustrialMutation = useProcessIndustrialPayroll()
  const reviewPeriodMutation = useReviewPayrollPeriod()
  const approvePeriodMutation = useApprovePayrollPeriod()
  const lockPeriodMutation = useLockPayrollPeriod()
  const reopenPeriodMutation = useReopenPayrollPeriod()
  const recordPaymentMutation = useRecordSalaryPayment()
  const recordBulkPaymentMutation = useRecordBulkSalaryPayment()

  // Filtered employees list
  const filteredEmployees = useMemo(() => {
    let list = employees
    if (employeeCategoryFilter !== 'ALL') {
      list = list.filter((e: any) => (e.employmentType ?? 'PERMANENT_EMPLOYEE') === employeeCategoryFilter)
    }
    if (!searchQuery) return list
    const q = searchQuery.toLowerCase()
    return list.filter(
      (e: any) =>
        e.name?.toLowerCase().includes(q) ||
        e.department?.name?.toLowerCase().includes(q) ||
        (e.designation?.name || e.designation?.title)?.toLowerCase().includes(q)
    )
  }, [employees, searchQuery, employeeCategoryFilter])

  // Add Employee / Onboarding Invite submit handler
  const handleCreateEmployee = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const name = (form.get('name') as string)?.trim()
    const email = (form.get('email') as string)?.trim()
    const phone = (form.get('phone') as string)?.trim()
    const departmentId = inviteDeptId || (form.get('departmentId') as string)
    const designationId = inviteDesigId || (form.get('designationId') as string)

    if (!departmentId) {
      toast.error('Department is required.')
      return
    }
    if (!designationId) {
      toast.error('Designation is required.')
      return
    }

    try {
      const res = await createOnboardingMutation.mutateAsync({
        name,
        email,
        phone,
        departmentId,
        designationId,
        workerCategory: inviteWorkerCategory,
      })
      toast.success('Onboarding record generated successfully.')
      setCreatedInviteResult(res)
      setCreatedInviteCopied(false)
      setModalType('inviteCreatedResult')
      setOnboardingSubTab('onboardings')
      refetchOnboardings()
    } catch (err: any) {
      toast.error(err.response?.data?.message || err.message || 'Failed to create onboarding invitation')
    }
  }

  const handleCopyCreatedLink = (url: string) => {
    navigator.clipboard.writeText(url)
    setCreatedInviteCopied(true)
    setTimeout(() => setCreatedInviteCopied(false), 2500)
    toast.success('Onboarding portal link copied to clipboard!')
  }

  const handleSendInviteFromCreated = async () => {
    if (!createdInviteResult || createdSendLoading) return
    try {
      setCreatedSendLoading(true)
      const res = await sendInviteMutation.mutateAsync({
        id: createdInviteResult.onboarding.id,
        token: createdInviteResult.token,
      })
      setCreatedInviteResult(prev => {
        if (!prev) return prev
        return {
          ...prev,
          token: res.token,
          tokenExpiresAt: res.tokenExpiresAt,
          onboardingLink: res.onboardingLink,
          fullOnboardingUrl: res.fullOnboardingUrl,
          delivery: res.delivery,
          onboarding: {
            ...prev.onboarding,
            invitationSentAt: new Date().toISOString(),
            emailDeliveryStatus: res.delivery?.email?.status || prev.onboarding.emailDeliveryStatus,
            whatsappDeliveryStatus: res.delivery?.whatsapp?.status || prev.onboarding.whatsappDeliveryStatus,
          },
        }
      })
      toast.success('Onboarding invitation link dispatched successfully!')
      refetchOnboardings()
    } catch (err: any) {
      toast.error(err.message || 'Failed to dispatch invitation')
    } finally {
      setCreatedSendLoading(false)
    }
  }

  const handleRetryEmailFromCreated = async () => {
    if (!createdInviteResult || createdEmailCooldown > 0 || createdEmailLoading) return
    try {
      setCreatedEmailLoading(true)
      const res = await retryEmailMutation.mutateAsync({
        id: createdInviteResult.onboarding.id,
        token: createdInviteResult.token,
      })
      setCreatedEmailCooldown(15)
      setCreatedInviteResult(prev => {
        if (!prev) return prev
        return {
          ...prev,
          token: res.token,
          tokenExpiresAt: res.tokenExpiresAt,
          onboardingLink: res.onboardingLink,
          fullOnboardingUrl: res.fullOnboardingUrl,
          delivery: {
            email: res.delivery,
            whatsapp: prev.delivery?.whatsapp || {
              channel: 'whatsapp',
              status: (prev.onboarding.whatsappDeliveryStatus as any) || 'PENDING',
            },
          },
        }
      })
      if (res.delivery.status === 'SENT') {
        toast.success('Email invitation delivered successfully.')
      } else {
        toast.info(res.delivery.message || 'Email delivery retry completed.')
      }
      refetchOnboardings()
    } catch (err: any) {
      const retryAfter = err.retryAfterSeconds || (err.status === 429 ? 15 : 0)
      if (retryAfter > 0) setCreatedEmailCooldown(retryAfter)
      toast.error(err.message || 'Failed to retry email delivery')
    } finally {
      setCreatedEmailLoading(false)
    }
  }

  const handleRetryWhatsAppFromCreated = async () => {
    if (!createdInviteResult || createdWhatsappCooldown > 0 || createdWhatsappLoading) return
    try {
      setCreatedWhatsappLoading(true)
      const res = await retryWhatsAppMutation.mutateAsync({
        id: createdInviteResult.onboarding.id,
        token: createdInviteResult.token,
      })
      setCreatedWhatsappCooldown(15)
      setCreatedInviteResult(prev => {
        if (!prev) return prev
        return {
          ...prev,
          token: res.token,
          tokenExpiresAt: res.tokenExpiresAt,
          onboardingLink: res.onboardingLink,
          fullOnboardingUrl: res.fullOnboardingUrl,
          delivery: {
            email: prev.delivery?.email || {
              channel: 'email',
              status: (prev.onboarding.emailDeliveryStatus as any) || 'PENDING',
            },
            whatsapp: res.delivery,
          },
        }
      })
      if (res.delivery.status === 'SENT') {
        toast.success('WhatsApp invitation delivered successfully.')
      } else {
        toast.info(res.delivery.message || 'WhatsApp delivery retry completed.')
      }
      refetchOnboardings()
    } catch (err: any) {
      const retryAfter = err.retryAfterSeconds || (err.status === 429 ? 15 : 0)
      if (retryAfter > 0) setCreatedWhatsappCooldown(retryAfter)
      toast.error(err.message || 'Failed to retry WhatsApp delivery')
    } finally {
      setCreatedWhatsappLoading(false)
    }
  }

  const handleCreateDepartment = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    try {
      const name = (form.get('name') as string)?.trim()
      const description = (form.get('description') as string)?.trim() || undefined
      await createDepartmentMutation.mutateAsync({
        name,
        description,
      })
      toast.success('Department created successfully')
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to create department')
    }
  }

  const handleCreateDesignation = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    try {
      const name = ((form.get('name') || form.get('title')) as string)?.trim()
      const departmentId = (form.get('departmentId') as string)?.trim() || undefined
      const description = (form.get('description') as string)?.trim() || undefined
      await createDesignationMutation.mutateAsync({
        name,
        departmentId,
        description,
      })
      toast.success('Designation created successfully')
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to create designation')
    }
  }

  const handleUpdateDepartment = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!editingDepartment?.id) return
    const form = new FormData(e.currentTarget)
    try {
      const name = (form.get('name') as string)?.trim()
      const description = (form.get('description') as string)?.trim() || undefined
      const status = (form.get('status') as string) || 'ACTIVE'
      await updateDepartmentMutation.mutateAsync({
        id: editingDepartment.id,
        data: { name, description, status },
      })
      toast.success('Department updated successfully')
      setEditingDepartment(null)
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to update department')
    }
  }

  const handleDeleteDepartment = async () => {
    if (!deletingDepartment?.id) return
    try {
      await deleteDepartmentMutation.mutateAsync(deletingDepartment.id)
      toast.success('Department deleted successfully')
      setDeletingDepartment(null)
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete department')
    }
  }

  const handleUpdateDesignation = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!editingDesignation?.id) return
    const form = new FormData(e.currentTarget)
    try {
      const name = ((form.get('name') || form.get('title')) as string)?.trim()
      const departmentId = (form.get('departmentId') as string)?.trim() || undefined
      const description = (form.get('description') as string)?.trim() || undefined
      const status = (form.get('status') as string) || 'ACTIVE'
      await updateDesignationMutation.mutateAsync({
        id: editingDesignation.id,
        data: { name, departmentId, description, status },
      })
      toast.success('Designation updated successfully')
      setEditingDesignation(null)
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to update designation')
    }
  }

  const handleDeleteDesignation = async () => {
    if (!deletingDesignation?.id) return
    try {
      await deleteDesignationMutation.mutateAsync(deletingDesignation.id)
      toast.success('Designation deleted successfully')
      setDeletingDesignation(null)
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete designation')
    }
  }

  const handleRecordAttendance = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const empId = recordEmpId || (form.get('employeeId') as string)
    if (!empId) {
      toast.error('Please select an employee.')
      return
    }
    try {
      await recordAttendanceMutation.mutateAsync({
        employeeId: empId,
        date: form.get('date') as string,
        status: form.get('status') as any,
        workHours: Number(form.get('workHours') || 8),
        overtimeHours: Number(form.get('overtimeHours') || 0),
        remarks: (form.get('remarks') as string) || undefined,
      })
      toast.success('Attendance recorded successfully')
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to record attendance')
    }
  }

  const handleOpenCorrectionModal = (record: AttendanceRecordItem) => {
    setSelectedRecordForCorrection(record)
    setCorrectionStatus(record.status || 'PRESENT')
    setCorrectionCheckIn(record.checkIn ? record.checkIn.slice(11, 16) : '')
    setCorrectionCheckOut(record.checkOut ? record.checkOut.slice(11, 16) : '')
    setCorrectionWorkHours(String(record.workHours || 8))
    setCorrectionOvertimeHours(String(record.overtimeHours || 0))
    setCorrectionReason('')
    setModalType('correctAttendance')
  }

  const handleCorrectAttendance = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!selectedRecordForCorrection) return

    if (!correctionReason.trim() || correctionReason.trim().length < 3) {
      toast.error('Reason for attendance correction is mandatory (min 3 characters).')
      return
    }

    try {
      const dateStr = selectedRecordForCorrection.date ? selectedRecordForCorrection.date.slice(0, 10) : attendanceDate
      const checkInISO = correctionCheckIn ? `${dateStr}T${correctionCheckIn}:00.000Z` : null
      const checkOutISO = correctionCheckOut ? `${dateStr}T${correctionCheckOut}:00.000Z` : null

      await correctAttendanceMutation.mutateAsync({
        id: selectedRecordForCorrection.id,
        data: {
          status: correctionStatus,
          checkIn: checkInISO,
          checkOut: checkOutISO,
          workHours: Number(correctionWorkHours),
          overtimeHours: Number(correctionOvertimeHours),
          reason: correctionReason.trim(),
        },
      })
      toast.success('Attendance corrected and audit log updated.')
      setModalType(null)
      setSelectedRecordForCorrection(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to correct attendance')
    }
  }

  const handleOpenAuditModal = (record: AttendanceRecordItem) => {
    setSelectedRecordForAudit(record)
    setModalType('attendanceAudit')
  }

  const handleOpenDeviceModal = (device?: AttendanceDeviceItem) => {
    if (device) {
      setDeviceModalMode('edit')
      setEditingDevice(device)
    } else {
      setDeviceModalMode('create')
      setEditingDevice(null)
    }
    setModalType('deviceConfig')
  }

  const handleSaveDevice = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    try {
      if (deviceModalMode === 'create') {
        const branchId = (form.get('branchId') as string) || (activeBranches[0]?.id as string)
        if (!branchId) {
          toast.error('Please select a branch for this device.')
          return
        }
        const res = await registerDeviceMutation.mutateAsync({
          branchId,
          name: (form.get('name') as string)?.trim(),
          deviceType: form.get('deviceType') as 'FINGERPRINT' | 'FACE_RECOGNITION',
          model: (form.get('model') as string)?.trim() || undefined,
          serialNumber: (form.get('serialNumber') as string)?.trim() || undefined,
          ipAddress: (form.get('ipAddress') as string)?.trim() || undefined,
          port: Number(form.get('port') || 4370),
          protocol: (form.get('protocol') as string) || 'HTTP_API',
          deviceIdentifier: (form.get('deviceIdentifier') as string)?.trim() || undefined,
        })
        if (res.secretToken) {
          setNewlyCreatedDeviceSecret({ name: res.name, secretToken: res.secretToken })
        }
        toast.success(`Biometric terminal "${res.name}" registered successfully.`)
      } else if (editingDevice) {
        await updateDeviceMutation.mutateAsync({
          id: editingDevice.id,
          data: {
            name: (form.get('name') as string)?.trim(),
            model: (form.get('model') as string)?.trim() || undefined,
            serialNumber: (form.get('serialNumber') as string)?.trim() || undefined,
            ipAddress: (form.get('ipAddress') as string)?.trim() || undefined,
            port: Number(form.get('port') || editingDevice.port || 4370),
            protocol: (form.get('protocol') as string) || editingDevice.protocol,
          },
        })
        toast.success('Device configuration updated.')
      }
      setModalType(null)
      setEditingDevice(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to save device')
    }
  }

  const handleTestDevice = async (device: AttendanceDeviceItem) => {
    try {
      toast.loading(`Testing connection to ${device.name}...`, { id: `test-${device.id}` })
      const res = await testDeviceMutation.mutateAsync(device.id)
      toast.dismiss(`test-${device.id}`)
      if (res.success) {
        toast.success(`Connected! ${res.message}`)
      } else {
        toast.error(`Connection failed: ${res.message}`)
      }
    } catch (err: any) {
      toast.dismiss(`test-${device.id}`)
      toast.error(err.message || 'Failed to test device')
    }
  }

  const handleSyncDevice = async (device: AttendanceDeviceItem) => {
    try {
      toast.loading(`Synchronizing punches from ${device.name}...`, { id: `sync-${device.id}` })
      const res = await syncDeviceMutation.mutateAsync(device.id)
      toast.dismiss(`sync-${device.id}`)
      toast.success(`Punches synced: ${res.ingestResult?.newPunches || 0} new, ${res.ingestResult?.duplicatesSkipped || 0} duplicates skipped.`)
    } catch (err: any) {
      toast.dismiss(`sync-${device.id}`)
      toast.error(err.message || 'Failed to sync device')
    }
  }

  const handleToggleDevice = async (device: AttendanceDeviceItem) => {
    try {
      const newStatus = device.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE'
      await toggleDeviceStatusMutation.mutateAsync({ id: device.id, status: newStatus })
      toast.success(`Device ${device.name} is now ${newStatus.toLowerCase()}.`)
    } catch (err: any) {
      toast.error(err.message || 'Failed to change device status')
    }
  }

  const handleDeleteDevice = async (device: AttendanceDeviceItem) => {
    if (!window.confirm(`Are you sure you want to remove or disable biometric terminal "${device.name}"?`)) {
      return
    }
    try {
      const res = await deleteDeviceMutation.mutateAsync(device.id)
      toast.success(res.message || 'Device deleted.')
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete device')
    }
  }

  const handleOpenSimulateModal = (device: AttendanceDeviceItem) => {
    setSelectedDeviceForSimulate(device)
    setSimulatePunchUserId(employees[0]?.deviceEmployeeId || employees[0]?.id || '101')
    setSimulatePunchType('IN')
    setSimulateVerificationMode(device.deviceType === 'FACE_RECOGNITION' ? 'FACE' : 'FINGERPRINT')
    setModalType('simulatePunch')
  }

  const handleSimulatePunchSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!selectedDeviceForSimulate) return
    if (!simulatePunchUserId.trim()) {
      toast.error('Device user ID or employee ID is required.')
      return
    }
    try {
      const res = await simulatePunchMutation.mutateAsync({
        deviceId: selectedDeviceForSimulate.id,
        data: {
          deviceUserId: simulatePunchUserId.trim(),
          punchType: simulatePunchType,
          verificationMode: simulateVerificationMode,
        },
      })
      if (res.success) {
        toast.success(`Simulated ${simulatePunchType} punch processed! Daily register updated.`)
      } else {
        toast.info('Punch received: marked as duplicate or skipped.')
      }
      setModalType(null)
      setSelectedDeviceForSimulate(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to simulate device punch')
    }
  }

  const handleApplyLeave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const empId = (form.get('employeeId') as string) || applyEmpId || currentEmployee?.id || (employees[0]?.id ?? '')
    const lType = (form.get('leaveType') as string) || applyLeaveType
    const sDate = (form.get('startDate') as string) || applyStartDate
    const eDate = (form.get('endDate') as string) || applyEndDate
    const reason = (form.get('reason') as string) || applyReason

    if (!empId) {
      toast.error('Please select an employee')
      return
    }
    if (!sDate || !eDate) {
      toast.error('Please specify valid start and end dates')
      return
    }
    if (!reason?.trim()) {
      toast.error('Please provide a reason for the leave')
      return
    }

    try {
      await createLeaveMutation.mutateAsync({
        employeeId: empId,
        leaveType: lType,
        startDate: sDate,
        endDate: eDate,
        totalDays: calcPreview ? calcPreview.chargedDays : (applyIsHalfDay ? 0.5 : 1),
        reason: reason.trim(),
        isHalfDay: applyIsHalfDay,
        halfDayPeriod: applyIsHalfDay ? applyHalfDayPeriod : undefined,
      })
      toast.success('Leave request submitted successfully')
      setModalType(null)
      setApplyReason('')
      setCalcPreview(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to submit leave request')
    }
  }

  const handleRejectLeaveSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!rejectingLeave) return
    if (isSelfLeaveRequest(rejectingLeave)) {
      toast.error('Self-review is not permitted. A manager cannot reject their own leave request. It must be reviewed by another manager or administrator.')
      return
    }
    if (!rejectReason.trim()) {
      toast.error('Please specify a rejection reason')
      return
    }
    try {
      await rejectLeaveMutation.mutateAsync({
        id: rejectingLeave.id,
        reason: rejectReason.trim(),
      })
      toast.success('Leave request rejected')
      setRejectingLeave(null)
      setRejectReason('')
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to reject leave')
    }
  }

  const handleCancelLeave = async (leaveId: string) => {
    try {
      await cancelLeaveMutation.mutateAsync(leaveId)
      toast.success('Leave request cancelled')
    } catch (err: any) {
      toast.error(err.message || 'Failed to cancel leave')
    }
  }

  const handleCorrectExceptionSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!correctingLeave) return
    const form = new FormData(e.currentTarget)
    const reason = form.get('reason') as string
    if (!reason || reason.trim().length < 3) {
      toast.error('Correction reason of at least 3 characters is mandatory for audit trail')
      return
    }
    try {
      await correctLeaveMutation.mutateAsync({
        id: correctingLeave.id,
        data: {
          newStartDate: form.get('startDate') as string || undefined,
          newEndDate: form.get('endDate') as string || undefined,
          newStatus: form.get('status') as string || undefined,
          newLeaveType: form.get('leaveType') as string || undefined,
          isHalfDay: form.get('isHalfDay') === 'on',
          halfDayPeriod: (form.get('halfDayPeriod') as string) || undefined,
          reason: reason.trim(),
        },
      })
      toast.success('Leave exception corrected & audit logged')
      setCorrectingLeave(null)
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to correct leave exception')
    }
  }

  const handleAdjustBalanceSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const empId = (form.get('employeeId') as string) || adjustingBalance?.employeeId
    const lType = (form.get('leaveType') as string) || adjustingBalance?.leaveType
    const year = Number(form.get('year') || payrollYear)
    const remarks = form.get('remarks') as string

    if (!empId || !lType) {
      toast.error('Employee and leave type are required')
      return
    }
    try {
      await adjustBalanceMutation.mutateAsync({
        employeeId: empId,
        year,
        leaveType: lType,
        openingDays: form.get('openingDays') ? Number(form.get('openingDays')) : undefined,
        accruedDays: form.get('accruedDays') ? Number(form.get('accruedDays')) : undefined,
        allocatedDays: form.get('allocatedDays') ? Number(form.get('allocatedDays')) : undefined,
        remarks: remarks || 'Balance manual adjustment',
      })
      toast.success('Leave balance adjusted successfully')
      setAdjustingBalance(null)
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to adjust leave balance')
    }
  }

  const handleSaveLeaveTypeSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const name = form.get('name') as string
    const code = (form.get('code') as string).toUpperCase().replace(/\s+/g, '_')
    const daysPerYear = Number(form.get('daysPerYear') || 0)
    const isPaid = form.get('isPaid') === 'on'
    const requiresApproval = form.get('requiresApproval') === 'on'
    const carryForwardLimit = Number(form.get('carryForwardLimit') || 0)
    const description = form.get('description') as string

    try {
      if (editingLeaveType) {
        await updateLeaveTypeMutation.mutateAsync({
          id: editingLeaveType.id,
          data: { name, description, daysPerYear, isPaid, requiresApproval, carryForwardLimit },
        })
        toast.success('Leave policy updated')
      } else {
        await createLeaveTypeMutation.mutateAsync({
          name,
          code,
          description,
          daysPerYear,
          isPaid,
          requiresApproval,
          carryForwardLimit,
        })
        toast.success('Leave policy created')
      }
      setEditingLeaveType(null)
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to save leave type')
    }
  }

  const handleCreateCalendarSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    try {
      await createCalendarMutation.mutateAsync({
        name: form.get('name') as string,
        year: Number(form.get('year') || payrollYear),
        branchId: (form.get('branchId') as string) || undefined,
        description: (form.get('description') as string) || undefined,
        isDefault: form.get('isDefault') === 'on',
      })
      toast.success('Holiday calendar created')
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to create calendar')
    }
  }

  const handleCreateHolidaySubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const calId = (form.get('holidayCalendarId') as string) || activeCalendarId
    const date = form.get('date') as string
    const name = form.get('name') as string
    const type = (form.get('type') as string) || 'PUBLIC'
    const description = form.get('description') as string

    if (!calId) {
      toast.error('Please select a holiday calendar')
      return
    }

    // Duplicate check
    const isDuplicate = holidays.some((h: any) => h.holidayCalendarId === calId && h.date.slice(0, 10) === date.slice(0, 10))
    if (isDuplicate) {
      toast.error(`A holiday on ${date} already exists in this calendar! Duplicate date prevented.`)
      return
    }

    try {
      await createHolidayMutation.mutateAsync({
        holidayCalendarId: calId,
        name,
        date,
        type,
        description: description || undefined,
      })
      toast.success('Holiday added to calendar')
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to add holiday')
    }
  }

  const handleDeleteHoliday = async (id: string, name: string) => {
    if (!window.confirm(`Are you sure you want to delete holiday "${name}"?`)) return
    try {
      await deleteHolidayMutation.mutateAsync(id)
      toast.success('Holiday deleted')
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete holiday')
    }
  }

  const handleProcessPayroll = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    try {
      await processPayrollMutation.mutateAsync({
        employeeId: form.get('employeeId') as string,
        month: Number(form.get('month')),
        year: Number(form.get('year')),
        basicSalary: Number(form.get('basicSalary')),
        allowances: Number(form.get('allowances') || 0),
        overtimePay: Number(form.get('overtimePay') || 0),
        incentives: Number(form.get('incentives') || 0),
        pfDeduction: Number(form.get('pfDeduction') || 0),
        esiDeduction: Number(form.get('esiDeduction') || 0),
        taxDeduction: Number(form.get('taxDeduction') || 0),
        remarks: form.get('remarks') as string || undefined,
      })
      toast.success('Payroll processed successfully')
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to process payroll')
    }
  }

  const handleProcessMonthlyBatch = async () => {
    try {
      const res = await processIndustrialMutation.mutateAsync({
        month: payrollMonth,
        year: payrollYear,
      })
      toast.success(`Processed industrial payroll for ${res.recordsCount} employees`)
    } catch (err: any) {
      toast.error(err.message || 'Failed to process monthly payroll')
    }
  }

  const handleReviewPeriod = async () => {
    if (!currentPeriod) {
      toast.error('No active period found. Process payroll first.')
      return
    }
    try {
      await reviewPeriodMutation.mutateAsync(currentPeriod.id)
      toast.success('Period moved to review. Checked all exceptions.')
    } catch (err: any) {
      toast.error(err.message || 'Failed to move period to review')
    }
  }

  const handleApprovePeriod = async () => {
    if (!currentPeriod) {
      toast.error('No active period found to approve.')
      return
    }
    try {
      await approvePeriodMutation.mutateAsync(currentPeriod.id)
      toast.success('Payroll approved! Accrual double-entry accounting journal posted.')
    } catch (err: any) {
      toast.error(err.message || 'Failed to approve period')
    }
  }

  const handleLockPeriod = async () => {
    if (!currentPeriod) {
      toast.error('No active period found to lock.')
      return
    }
    try {
      await lockPeriodMutation.mutateAsync(currentPeriod.id)
      toast.success('Payroll period locked.')
    } catch (err: any) {
      toast.error(err.message || 'Failed to lock period')
    }
  }

  const handleReopenPeriod = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!currentPeriod) return
    if (!reopenReason.trim() || reopenReason.length < 3) {
      toast.error('Please provide a valid reason of at least 3 characters.')
      return
    }
    try {
      await reopenPeriodMutation.mutateAsync({ id: currentPeriod.id, reason: reopenReason })
      toast.success('Payroll period reopened for editing.')
      setReopenReason('')
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to reopen period')
    }
  }

  const handleBulkDisbursement = async () => {
    if (!currentPeriod) {
      toast.error('No active period found.')
      return
    }
    try {
      await recordBulkPaymentMutation.mutateAsync({
        payrollPeriodId: currentPeriod.id,
        paymentDate: new Date().toISOString().slice(0, 10),
        paymentMode: 'BANK_TRANSFER',
      })
      toast.success('Bulk salary payment recorded! Disbursement journal posted.')
    } catch (err: any) {
      toast.error(err.message || 'Failed to record bulk payment')
    }
  }

  const handleSaveSalaryStructure = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    try {
      await saveStructureMutation.mutateAsync({
        employeeId: form.get('employeeId') as string,
        effectiveFrom: form.get('effectiveFrom') as string || new Date().toISOString().slice(0, 10),
        basicSalary: Number(form.get('basicSalary') || 0),
        hra: Number(form.get('hra') || 0),
        conveyance: Number(form.get('conveyance') || 0),
        specialAllowance: Number(form.get('specialAllowance') || 0),
        otherAllowances: Number(form.get('otherAllowances') || 0),
        productionIncentive: Number(form.get('productionIncentive') || 0),
        salesIncentive: Number(form.get('salesIncentive') || 0),
        pieceWorkLabour: Number(form.get('pieceWorkLabour') || 0),
        attendanceIncentive: Number(form.get('attendanceIncentive') || 0),
        overtimeApplicable: form.get('overtimeApplicable') === 'on',
        overtimeRateBasis: form.get('overtimeRateBasis') as any || 'FIXED_HOURLY',
        overtimeHourlyRate: Number(form.get('overtimeHourlyRate') || 0),
        pfApplicable: form.get('pfApplicable') === 'on',
        esiApplicable: form.get('esiApplicable') === 'on',
        ptApplicable: form.get('ptApplicable') === 'on',
        tdsMonthly: Number(form.get('tdsMonthly') || 0),
      })
      toast.success('Salary structure saved successfully')
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to save salary structure')
    }
  }

  const handleRecordSinglePayment = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    try {
      await recordPaymentMutation.mutateAsync({
        payrollRecordId: form.get('payrollRecordId') as string,
        amount: Number(form.get('amount')),
        paymentDate: form.get('paymentDate') as string || new Date().toISOString().slice(0, 10),
        paymentMode: form.get('paymentMode') as string,
        transactionRef: form.get('transactionRef') as string || undefined,
        remarks: form.get('remarks') as string || undefined,
      })
      toast.success('Salary payment recorded successfully')
      setSelectedPaymentRecord(null)
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to record salary payment')
    }
  }

  const handleUpdatePayrollConfig = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    try {
      await updateConfigMutation.mutateAsync({
        pfEmployeePercent: Number(form.get('pfEmployeePercent') || 12),
        pfEmployerPercent: Number(form.get('pfEmployerPercent') || 12),
        pfWageLimit: Number(form.get('pfWageLimit') || 15000),
        esiEmployeePercent: Number(form.get('esiEmployeePercent') || 0.75),
        esiEmployerPercent: Number(form.get('esiEmployerPercent') || 3.25),
        esiWageLimit: Number(form.get('esiWageLimit') || 21000),
        standardMonthlyDays: Number(form.get('standardMonthlyDays') || 30),
        daysCalculationBasis: form.get('daysCalculationBasis') as any || 'CALENDAR_DAYS',
        overtimeMultiplier: Number(form.get('overtimeMultiplier') || 1.5),
      })
      toast.success('Payroll configuration updated successfully')
    } catch (err: any) {
      toast.error(err.message || 'Failed to update payroll config')
    }
  }

  const handleCreateShift = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    try {
      await createShiftMutation.mutateAsync({
        name: form.get('name') as string,
        startTime: form.get('startTime') as string,
        endTime: form.get('endTime') as string,
        graceMinutes: Number(form.get('graceMinutes') || 15),
      })
      toast.success('Shift created')
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to create shift')
    }
  }

  const handleAssignShift = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    try {
      await assignShiftMutation.mutateAsync({
        employeeId: form.get('employeeId') as string,
        shiftId: form.get('shiftId') as string,
        effectiveFrom: form.get('effectiveFrom') as string,
      })
      toast.success('Employee assigned to shift')
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to assign shift')
    }
  }

  const handleOpenAllocateNextWeekModal = () => {
    const nextWeek = getWeekRange(1)
    setNextWeekStartDate(nextWeek.mondayStr)
    setNextWeekEndDate(nextWeek.sundayStr)

    const activeIds = employees
      .filter((e: any) => e.status !== 'TERMINATED' && e.status !== 'REJECTED')
      .map((e: any) => e.id)
    setBatchSelectedEmployeeIds(activeIds)

    const defaultShift = shifts[0]?.id || ''
    setBatchDefaultShiftId(defaultShift)

    const initialDeptMap: Record<string, string> = {}
    const initialDesigMap: Record<string, string> = {}
    departments.forEach((d: any) => {
      initialDeptMap[d.id] = defaultShift
    })
    designations.forEach((des: any) => {
      const deptId = des.departmentId || 'ALL'
      initialDesigMap[`${deptId}_${des.id}`] = defaultShift
    })
    setBatchDeptShiftMap(initialDeptMap)
    setBatchDesigShiftMap(initialDesigMap)

    setModalType('allocateNextWeek')
  }

  const handleBatchAllocateNextWeek = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!shifts || shifts.length === 0) {
      toast.error('No shift configurations found. Please create a shift first.')
      return
    }

    const activeList = employees.filter(
      (e: any) => e.status !== 'TERMINATED' && e.status !== 'REJECTED' && batchSelectedEmployeeIds.includes(e.id)
    )

    if (activeList.length === 0) {
      toast.error('Please select at least one employee for shift allocation.')
      return
    }

    const allocations = activeList
      .map((emp: any) => {
        const deptId = emp.departmentId || emp.department?.id || 'UNASSIGNED_DEPT'
        const desigId = emp.designationId || emp.designation?.id || 'UNASSIGNED_DESIG'
        const specificKey = `${deptId}_${desigId}`

        const shiftId =
          batchDesigShiftMap[specificKey] ||
          batchDeptShiftMap[deptId] ||
          batchDefaultShiftId ||
          shifts[0]?.id

        return {
          employeeId: emp.id,
          shiftId,
        }
      })
      .filter((a: any) => Boolean(a.shiftId))

    try {
      await batchAssignShiftsMutation.mutateAsync({
        effectiveFrom: nextWeekStartDate,
        effectiveTo: nextWeekEndDate,
        allocations,
      })
      toast.success(
        `Successfully allocated next week shifts (Mon – Sun: ${fmtDate(nextWeekStartDate)} to ${fmtDate(
          nextWeekEndDate
        )}) for ${allocations.length} employees!`
      )
      setShiftWeekOffset(1)
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to allocate shifts for next week')
    }
  }

  const handleCreateDoc = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    try {
      await createDocMutation.mutateAsync(form)
      toast.success('Document record registered successfully')
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to upload document')
    }
  }

  const handlePreviewDoc = async (doc: any) => {
    setDocPreviewModal({ open: true, doc, loading: true })
    try {
      const token = localStorage.getItem('auth_token') || localStorage.getItem('token')
      const headers: Record<string, string> = {}
      if (token) headers['Authorization'] = `Bearer ${token}`

      let url = doc.fileUrl
      if (doc.source === 'ONBOARDING' && doc.onboardingId) {
        url = `/api/v1/employees/onboarding/${doc.onboardingId}/documents/${doc.id}/file`
      } else {
        url = `/api/v1/hr/documents/${doc.id}/file`
      }

      const res = await fetch(url, { credentials: 'include', headers })
      if (!res.ok) throw new Error('Failed to load document preview')
      const blob = await res.blob()
      const blobUrl = URL.createObjectURL(blob)
      setDocPreviewModal({ open: true, doc, blobUrl, loading: false })
    } catch (err: any) {
      setDocPreviewModal({ open: true, doc, loading: false, error: err.message || 'Unable to preview file.' })
    }
  }

  const handleDownloadDoc = async (doc: any) => {
    try {
      const token = localStorage.getItem('auth_token') || localStorage.getItem('token')
      const headers: Record<string, string> = {}
      if (token) headers['Authorization'] = `Bearer ${token}`

      let url = doc.fileUrl
      if (doc.source === 'ONBOARDING' && doc.onboardingId) {
        url = `/api/v1/employees/onboarding/${doc.onboardingId}/documents/${doc.id}/file?download=1`
      } else {
        url = `/api/v1/hr/documents/${doc.id}/file?download=1`
      }

      const res = await fetch(url, { credentials: 'include', headers })
      if (!res.ok) throw new Error('Failed to download document')
      const blob = await res.blob()
      const blobUrl = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = blobUrl
      a.download = doc.documentName || `${doc.documentType || 'document'}.pdf`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(blobUrl)
      toast.success('Document download started')
    } catch (err: any) {
      toast.error(err.message || 'Could not download document')
    }
  }

  const handleDeleteDoc = async (docId: string) => {
    if (!window.confirm('Are you sure you want to delete this document record?')) return
    try {
      await deleteDocMutation.mutateAsync(docId)
      toast.success('Document record deleted')
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete document')
    }
  }

  const handleCreateExpense = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    try {
      const requestData = new FormData()
      const employeeId = String(form.get('employeeId') || selectedExpenseEmployeeId || '').trim()
      if (!employeeId) {
        toast.error('Please select an active employee')
        return
      }
      requestData.append('employeeId', employeeId)

      const title = String(form.get('title') || '').trim()
      if (!title) {
        toast.error('Claim title is required')
        return
      }
      requestData.append('title', title)

      const category = String(form.get('category') || 'TRAVEL').trim()
      requestData.append('category', category)

      const amount = String(form.get('amount') || '').trim()
      if (!amount || Number(amount) <= 0) {
        toast.error('Please enter a valid expense amount')
        return
      }
      requestData.append('amount', amount)

      const taxAmount = String(form.get('taxAmount') || '').trim()
      if (taxAmount) requestData.append('taxAmount', taxAmount)

      const expenseDate = String(form.get('expenseDate') || '').trim()
      if (expenseDate) requestData.append('expenseDate', expenseDate)

      const businessPurpose = String(form.get('businessPurpose') || '').trim()
      if (businessPurpose) requestData.append('businessPurpose', businessPurpose)

      if (selectedExpenseModule && selectedExpenseModule !== 'ALL') {
        requestData.append('relatedModule', selectedExpenseModule)
      }
      if (selectedExpenseReference) {
        if (selectedExpenseReference.entityType) requestData.append('relatedEntityType', selectedExpenseReference.entityType)
        if (selectedExpenseReference.id) requestData.append('relatedEntityId', selectedExpenseReference.id)
        if (selectedExpenseReference.reference) requestData.append('relatedReference', selectedExpenseReference.reference)
      }

      const remarks = String(form.get('remarks') || '').trim()
      if (remarks) requestData.append('remarks', remarks)

      const duplicateOverrideReason = String(form.get('duplicateOverrideReason') || expenseDuplicateOverrideReason || '').trim()
      if (duplicateOverrideReason) requestData.append('duplicateOverrideReason', duplicateOverrideReason)

      if (expenseLineItems.length > 0) {
        requestData.append('items', JSON.stringify(expenseLineItems))
      }

      const receipt = form.get('receipt')
      if (receipt instanceof File && receipt.size > 0) requestData.append('receipt', receipt)

      await createExpenseMutation.mutateAsync(requestData)
      toast.success('Expense claim submitted successfully')
      setModalType(null)
      setSelectedExpenseEmployeeId('')
      setSelectedExpenseReference(null)
      setSelectedExpenseReferenceId('')
      setExpenseLineItems([])
      setExpenseDuplicateOverrideReason('')
    } catch (err: any) {
      toast.error(err.message || 'Failed to submit expense claim')
    }
  }

  const handlePreviewExpenseReceipt = async (claim: ExpenseClaimItem) => {
    try {
      const receipt = await hrApi.getExpenseReceipt(claim.id)
      setExpenseReceiptPreview({ url: URL.createObjectURL(receipt), mimeType: receipt.type })
      setModalType('expenseReceiptPreview')
    } catch (err: any) {
      toast.error(err.message || 'Could not preview expense receipt')
    }
  }

  const handleDownloadExpenseReceipt = async (claim: ExpenseClaimItem) => {
    try {
      await hrApi.downloadExpenseReceipt(claim.id)
    } catch (err: any) {
      toast.error(err.message || 'Could not download expense receipt')
    }
  }

  const closeExpenseReceiptPreview = () => {
    setExpenseReceiptPreview(null)
    setModalType(null)
  }

  const handleApproveExpense = async (claim: ExpenseClaimItem) => {
    try {
      const options = expenseApproveAmount || expenseApproveRemarks ? {
        approvedAmount: expenseApproveAmount ? Number(expenseApproveAmount) : undefined,
        remarks: expenseApproveRemarks ? expenseApproveRemarks.trim() : undefined,
      } : undefined
      await approveExpenseMutation.mutateAsync({ id: claim.id, options })
      toast.success(`${claim.claimNumber} approved`)
      setModalType(null)
      setSelectedExpenseClaim(null)
      setExpenseApproveAmount('')
      setExpenseApproveRemarks('')
    } catch (err: any) { toast.error(err.message || 'Could not approve claim') }
  }

  const handleRequestCorrection = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!selectedExpenseClaim) return
    const form = new FormData(e.currentTarget)
    const reason = String(form.get('correctionReason') || expenseCorrectionReason || '').trim()
    if (reason.length < 3) { toast.error('Enter a correction reason (at least 3 characters)'); return }
    try {
      await requestExpenseCorrectionMutation.mutateAsync({ id: selectedExpenseClaim.id, correctionReason: reason })
      toast.success(`Correction requested for ${selectedExpenseClaim.claimNumber}`)
      setModalType(null)
      setSelectedExpenseClaim(null)
      setExpenseCorrectionReason('')
    } catch (err: any) { toast.error(err.message || 'Could not request correction') }
  }

  const handleReverseReimbursement = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!selectedExpenseClaim) return
    const form = new FormData(e.currentTarget)
    const reason = String(form.get('reverseReason') || expenseReverseReason || '').trim()
    if (reason.length < 3) { toast.error('Enter a reversal reason (at least 3 characters)'); return }
    try {
      await reverseExpenseReimbursementMutation.mutateAsync({ id: selectedExpenseClaim.id, reason })
      toast.success(`Reimbursement reversed for ${selectedExpenseClaim.claimNumber}`)
      setModalType(null)
      setSelectedExpenseClaim(null)
      setExpenseReverseReason('')
    } catch (err: any) { toast.error(err.message || 'Could not reverse reimbursement') }
  }

  const handleRejectExpense = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!selectedExpenseClaim) return
    const reason = String(new FormData(e.currentTarget).get('rejectionReason') || '').trim()
    if (reason.length < 3) { toast.error('Enter a rejection reason (at least 3 characters)'); return }
    try {
      await rejectExpenseMutation.mutateAsync({ id: selectedExpenseClaim.id, reason })
      toast.success(`${selectedExpenseClaim.claimNumber} rejected`)
      setModalType(null)
      setSelectedExpenseClaim(null)
    } catch (err: any) { toast.error(err.message || 'Could not reject claim') }
  }

  const handleReimburseExpense = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!selectedExpenseClaim) return
    const form = new FormData(e.currentTarget)
    const paymentReference = String(form.get('paymentReference') || '').trim()
    if (!paymentReference) {
      toast.error('Payment reference (UTR / Voucher) is required')
      return
    }
    const paymentMethod = String(form.get('paymentMethod') || '').trim()
    if (!paymentMethod) {
      toast.error('Payment method is required')
      return
    }
    const paymentDate = String(form.get('paymentDate') || '').trim()
    const amountVal = String(form.get('amount') || expenseReimburseAmount || '').trim()
    const payingAccountId = String(form.get('payingAccountId') || expensePayingAccount || '').trim()

    try {
      await reimburseExpenseMutation.mutateAsync({
        id: selectedExpenseClaim.id,
        paymentDate,
        paymentMethod,
        paymentReference,
        amount: amountVal ? Number(amountVal) : undefined,
        payingAccountId: payingAccountId || undefined,
      })
      toast.success(`${selectedExpenseClaim.claimNumber} marked reimbursed`)
      setModalType(null)
      setSelectedExpenseClaim(null)
      setExpenseReimburseAmount('')
      setExpensePayingAccount('')
    } catch (err: any) { toast.error(err.message || 'Could not record reimbursement') }
  }

  const handleCreateJob = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const deptId = (form.get('departmentId') as string) || ''
    const desigId = (form.get('designationId') as string) || ''
    if (!deptId) {
      toast.error('Department is required')
      return
    }
    if (!desigId) {
      toast.error('Designation is required')
      return
    }
    const desigObj = designations.find((d: any) => d.id === desigId)
    const title = desigObj?.name || desigObj?.title || 'Job Opening'

    try {
      await createJobMutation.mutateAsync({
        title,
        departmentId: deptId,
        designationId: desigId,
        branchId: (form.get('branchId') as string) || undefined,
        openings: Math.max(1, parseInt(form.get('openings') as string || '1', 10) || 1),
        employmentType: (form.get('employmentType') as string) || 'FULL_TIME',
        experienceYears: (form.get('experienceYears') as string) || undefined,
        requirements: (form.get('requirements') as string) || undefined,
        jobDescription: (form.get('jobDescription') as string) || undefined,
        openingDate: (form.get('openingDate') as string) || undefined,
        closingDate: (form.get('closingDate') as string) || undefined,
        status: (form.get('status') as string) || 'OPEN',
      })
      toast.success('Job requisition posted successfully')
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to create job posting')
    }
  }

  const handleUpdateJob = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!editingJob) return
    const form = new FormData(e.currentTarget)
    try {
      await updateJobMutation.mutateAsync({
        id: editingJob.id,
        data: {
          title: (form.get('title') as string).trim(),
          departmentId: (form.get('departmentId') as string) || null,
          designationId: (form.get('designationId') as string) || null,
          branchId: (form.get('branchId') as string) || null,
          openings: Number(form.get('openings') || 1),
          employmentType: (form.get('employmentType') as string) || 'FULL_TIME',
          location: (form.get('location') as string) || undefined,
          experienceYears: (form.get('experienceYears') as string) || undefined,
          requirements: (form.get('requirements') as string) || undefined,
          jobDescription: (form.get('jobDescription') as string) || undefined,
          openingDate: (form.get('openingDate') as string) || undefined,
          closingDate: (form.get('closingDate') as string) || undefined,
          status: (form.get('status') as string) || editingJob.status,
        },
      })
      toast.success('Job requisition updated successfully')
      setEditingJob(null)
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to update job posting')
    }
  }

  const handleResumeFileSelection = (file: File) => {
    const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase()
    if (!['.pdf', '.doc', '.docx'].includes(ext)) {
      toast.error('Invalid file format. Only PDF (.pdf) and Word (.doc, .docx) are allowed.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error(`File size (${(file.size / (1024 * 1024)).toFixed(2)} MB) exceeds 5 MB limit.`)
      return
    }
    setSelectedResumeFile(file)
  }

  const handleCreateCandidate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    try {
      await createCandidateMutation.mutateAsync({
        jobId: (form.get('jobId') as string) || undefined,
        name: (form.get('name') as string).trim(),
        email: (form.get('email') as string).trim(),
        phone: (form.get('phone') as string).trim(),
        source: (form.get('source') as string) || 'WALK_IN',
        currentRole: (form.get('currentRole') as string) || undefined,
        skills: (form.get('skills') as string) || undefined,
        resumeUrl: (form.get('resumeUrl') as string) || undefined,
        resumeFile: selectedResumeFile || undefined,
        interviewNotes: (form.get('interviewNotes') as string) || undefined,
      })
      toast.success('Applicant registered successfully')
      setSelectedResumeFile(null)
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to add applicant')
    }
  }

  const handleScheduleInterview = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!selectedCandidateForInterview) return
    const form = new FormData(e.currentTarget)
    try {
      await scheduleInterviewMutation.mutateAsync({
        id: selectedCandidateForInterview.id,
        data: {
          interviewDate: form.get('interviewDate') as string,
          interviewTime: (form.get('interviewTime') as string) || undefined,
          interviewerId: (form.get('interviewerId') as string) || undefined,
          notes: (form.get('notes') as string) || undefined,
        },
      })
      toast.success('Interview scheduled successfully')
      setSelectedCandidateForInterview(null)
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to schedule interview')
    }
  }

  const handleRecordFeedback = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!selectedCandidateForFeedback) return
    const form = new FormData(e.currentTarget)
    try {
      await recordFeedbackMutation.mutateAsync({
        id: selectedCandidateForFeedback.id,
        data: {
          rating: Number(form.get('rating') || 3),
          feedback: form.get('feedback') as string,
        },
      })
      toast.success('Interview evaluation recorded')
      setSelectedCandidateForFeedback(null)
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to record interview feedback')
    }
  }

  const handleRejectCandidate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!selectedCandidateForReject) return
    const form = new FormData(e.currentTarget)
    try {
      await rejectCandidateMutation.mutateAsync({
        id: selectedCandidateForReject.id,
        reason: form.get('reason') as string,
      })
      toast.success('Applicant marked as rejected')
      setSelectedCandidateForReject(null)
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to reject applicant')
    }
  }

  const handleHireCandidate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!selectedCandidateForHire) return
    const form = new FormData(e.currentTarget)
    try {
      await hireCandidateMutation.mutateAsync({
        id: selectedCandidateForHire.id,
        data: {
          departmentId: (form.get('departmentId') as string) || undefined,
          designationId: (form.get('designationId') as string) || undefined,
          branchId: (form.get('branchId') as string) || undefined,
          workerCategory: (form.get('workerCategory') as string) || 'PERMANENT_EMPLOYEE',
        },
      })
      toast.success('Employee onboarding initiated successfully! Onboarding record created.')
      setSelectedCandidateForHire(null)
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to initiate onboarding')
    }
  }

  const handleCreateReview = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    try {
      const selectedPeriod = form.get('reviewPeriod') as string
      const customPeriod = (form.get('customPeriod') as string || '').trim()
      const finalPeriod = selectedPeriod === 'CUSTOM' ? customPeriod : selectedPeriod

      if (!finalPeriod) {
        toast.error('Please specify a valid review period.')
        return
      }

      await createPerformanceMutation.mutateAsync({
        employeeId: form.get('employeeId') as string,
        reviewerId: (form.get('reviewerId') as string) || undefined,
        reviewPeriod: finalPeriod,
        reviewYear: Number(form.get('reviewYear') || payrollYear || 2026),
        craftsmanshipRating: Number(form.get('craftsmanshipRating') || 5),
        punctualityRating: Number(form.get('punctualityRating') || 5),
        productivityRating: Number(form.get('productivityRating') || 5),
        overallRating: Number(form.get('overallRating') || 5),
        strengths: (form.get('strengths') as string) || undefined,
        improvementAreas: (form.get('improvementAreas') as string) || undefined,
        comments: (form.get('comments') as string) || undefined,
        status: (form.get('status') as string) || 'FINALIZED',
        reviewDate: (form.get('reviewDate') as string) || new Date().toISOString().slice(0, 10),
      })
      toast.success('Performance review recorded successfully.')
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to record review')
    }
  }

  const handleDeleteReview = async (id: string, empName: string, period: string) => {
    if (!window.confirm(`Are you sure you want to delete the performance appraisal for ${empName} (${period})?`)) return
    try {
      await deletePerformanceMutation.mutateAsync(id)
      toast.success('Performance review deleted.')
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete review')
    }
  }

  const openPerformanceDetails = (review: PerformanceReviewItem, section: 'metrics' | 'feedback') => {
    setSelectedPerformanceReview(review)
    setPerformanceDetailSection(section)
    setModalType('performanceDetails')
  }

  const handleCreateTraining = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    try {
      await createTrainingMutation.mutateAsync({
        title: form.get('title') as string,
        category: form.get('category') as string,
        trainer: (form.get('trainer') as string) || undefined,
        capacity: Number(form.get('capacity') || 20),
        location: (form.get('location') as string) || undefined,
        startDate: (form.get('startDate') as string) || undefined,
        endDate: (form.get('endDate') as string) || undefined,
        description: (form.get('description') as string) || undefined,
        branchId: (form.get('branchId') as string) || undefined,
      })
      toast.success('Training workshop program created.')
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to create training program')
    }
  }

  const handleEnrollEmployee = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!enrollTargetProgram) return
    if (!enrollEmployeeId) {
      toast.error('Please select an employee to enroll.')
      return
    }

    const currentEnrolled = enrollTargetProgram.participants?.filter((participant) => participant.attendanceStatus !== 'CANCELLED').length ?? enrollTargetProgram._count?.participants ?? 0
    if (enrollTargetProgram.capacity && currentEnrolled >= enrollTargetProgram.capacity) {
      toast.error('Training program is at full capacity.')
      return
    }

    try {
      await enrollParticipantMutation.mutateAsync({
        programId: enrollTargetProgram.id,
        employeeId: enrollEmployeeId,
      })
      toast.success('Employee enrolled successfully in workshop.')
      setEnrollEmployeeId('')
      setEnrollTargetProgram(null)
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to enroll employee')
    }
  }

  const handleRemoveParticipant = async (programId: string, employeeId: string, empName: string) => {
    if (!window.confirm(`Cancel ${empName}'s enrollment? Existing attendance and training history will be retained.`)) return
    try {
      await removeParticipantMutation.mutateAsync({ programId, employeeId })
      toast.success(`${empName}'s enrollment was cancelled; history was retained.`)
    } catch (err: any) {
      toast.error(err.message || 'Failed to remove participant')
    }
  }

  const handleSaveParticipantProgress = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!editingParticipant) return
    const form = new FormData(e.currentTarget)
    const scoreVal = form.get('score') as string
    const parsedScore = scoreVal ? parseFloat(scoreVal) : undefined

    try {
      await updateParticipantMutation.mutateAsync({
        programId: editingParticipant.programId,
        employeeId: editingParticipant.employeeId,
        data: {
          attendanceStatus: form.get('attendanceStatus') as string,
          score: parsedScore,
          certificationStatus: form.get('certificationStatus') as string,
          completionDate: (form.get('completionDate') as string) || undefined,
        },
      })
      if (activeSelectedProgram?.status === 'COMPLETED') {
        const marks = scoreVal ? Number(scoreVal) : null
        await trainingAssessmentMutation.mutateAsync({
          programId: editingParticipant.programId,
          employeeId: editingParticipant.employeeId,
          data: {
            marks,
            result: (form.get('assessmentResult') as string) || null,
            trainerFeedback: (form.get('trainerFeedback') as string) || null,
            completedAt: (form.get('assessmentCompletedAt') as string) || new Date().toISOString().slice(0, 10),
          },
        })
      }
      const certificateFile = (form.get('certificateFile') as File | null)
      if (certificateFile?.size) {
        await trainingCertificateMutation.mutateAsync({
          programId: editingParticipant.programId,
          employeeId: editingParticipant.employeeId,
          file: certificateFile,
          issueDate: (form.get('certificateIssueDate') as string) || new Date().toISOString().slice(0, 10),
          expiryDate: (form.get('certificateExpiryDate') as string) || undefined,
        })
      }
      toast.success('Participant training progress updated.')
      setEditingParticipant(null)
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to update participant')
    }
  }

  const handleRecordTrainingAttendance = async () => {
    if (!activeSelectedProgram) return
    const records = (activeSelectedProgram.participants || []).filter((participant: any) => participant.attendanceStatus !== 'CANCELLED').flatMap((participant: any) => {
      const existing = participant.attendances?.find((item: any) => item.attendanceDate?.slice(0, 10) === trainingAttendanceDate)
      const input = trainingAttendanceInputs[participant.employeeId]
      const status = input?.status || existing?.status
      if (!status) return []
      return [{ employeeId: participant.employeeId, status, checkIn: input?.checkIn || null, checkOut: input?.checkOut || null }]
    })
    if (!records.length) { toast.error('Select attendance status for at least one employee.'); return }
    try {
      await trainingAttendanceMutation.mutateAsync({ programId: activeSelectedProgram.id, data: { date: trainingAttendanceDate, records } })
      toast.success(`Attendance saved for ${records.length} employee(s).`)
    } catch (err: any) { toast.error(err.message || 'Failed to save training attendance') }
  }

  const handleDownloadTrainingCertificate = async (certificate: { id: string; fileName: string }) => {
    try { await hrApi.downloadTrainingCertificate(certificate.id, certificate.fileName) }
    catch (err: any) { toast.error(err.message || 'Could not download certificate') }
  }

  const handleExportTrainingReport = () => {
    const columns = [
      'Employee Name',
      'Employee Phone',
      'Department',
      'Designation',
      'Branch',
      'Training Program',
      'Category',
      'Program Status',
      'Completion Status',
      'Attendance %',
      'Assessment Result',
      'Assessment Score',
      'Certificate Status',
      'Certificate Issue Date',
      'Certificate Expiry Date',
    ]
    const values = filteredTrainingReport.map((r: any) => [
      r.employee?.name || '—',
      r.employee?.phone || '—',
      r.employee?.department?.name || (r.employee?.isKarigar ? 'Manufacturing & Goldsmithing' : '—'),
      r.employee?.designation?.name || r.employee?.specialization || (r.employee?.isKarigar ? 'Master Artisan' : '—'),
      r.employee?.branch?.name || r.trainingProgram?.branch?.name || 'Main Branch',
      r.trainingProgram?.title || '—',
      r.trainingProgram?.category || '—',
      r.trainingProgram?.status || '—',
      r.attendanceStatus || '—',
      `${r.attendancePercentage ?? 0}%`,
      r.assessment?.result || 'Pending',
      r.assessment?.marks != null ? String(r.assessment.marks) : (r.score != null ? String(r.score) : '—'),
      r.certificateStatus || (r.certificates?.length ? 'ACTIVE' : 'NOT_ISSUED'),
      r.certificates?.[0]?.issueDate ? String(r.certificates[0].issueDate).slice(0, 10) : '—',
      r.certificates?.[0]?.expiryDate ? String(r.certificates[0].expiryDate).slice(0, 10) : '—',
    ])
    const csv = [columns, ...values]
      .map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\r\n')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    link.download = `training-report-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(link.href)
  }

  const handleRecordEnrollmentAttendance = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedEnrollmentRow) return
    try {
      await trainingAttendanceMutation.mutateAsync({
        programId: selectedEnrollmentRow.trainingProgram.id,
        data: {
          date: enrollmentAttendanceDate,
          records: [
            {
              employeeId: selectedEnrollmentRow.employee.id,
              status: enrollmentAttendanceStatus,
              checkIn: enrollmentCheckIn || null,
              checkOut: enrollmentCheckOut || null,
              notes: enrollmentAttendanceNotes || null,
            },
          ],
        },
      })
      toast.success('Session attendance recorded successfully.')
      await refetchTrainingReport()
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Could not record attendance')
    }
  }

  const handleSaveEnrollmentAssessment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedEnrollmentRow) return
    try {
      const marks = enrollmentAssessmentMarks !== '' ? parseFloat(enrollmentAssessmentMarks) : null
      const maxMarks = enrollmentAssessmentMaxMarks !== '' ? parseFloat(enrollmentAssessmentMaxMarks) : 100
      await trainingAssessmentMutation.mutateAsync({
        programId: selectedEnrollmentRow.trainingProgram.id,
        employeeId: selectedEnrollmentRow.employee.id,
        data: {
          marks,
          maxMarks,
          result: enrollmentAssessmentResult,
          evaluator: enrollmentAssessmentEvaluator || null,
          trainerFeedback: enrollmentAssessmentFeedback || null,
          completedAt: enrollmentAssessmentDate || null,
        },
      })
      toast.success('Assessment updated successfully.')
      await refetchTrainingReport()
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Could not save assessment')
    }
  }

  const handleUploadEnrollmentCertificate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedEnrollmentRow) return
    if (!enrollmentCertFile) {
      toast.error('Please select a certificate file (PDF, PNG, or JPEG).')
      return
    }
    try {
      await trainingCertificateMutation.mutateAsync({
        programId: selectedEnrollmentRow.trainingProgram.id,
        employeeId: selectedEnrollmentRow.employee.id,
        file: enrollmentCertFile,
        issueDate: enrollmentCertIssueDate,
        expiryDate: enrollmentCertExpiryDate || undefined,
      })
      toast.success('Training certificate uploaded successfully.')
      await refetchTrainingReport()
      setEnrollmentCertFile(null)
      setModalType(null)
    } catch (err: any) {
      toast.error(err.message || 'Could not upload certificate')
    }
  }

  const handleDeleteTrainingProgram = async (id: string, title: string) => {
    if (!window.confirm(`Cancel training workshop "${title}"? Existing participant and attendance history will be retained.`)) return
    try {
      await deleteTrainingMutation.mutateAsync(id)
      toast.success('Training workshop cancelled; history was retained.')
      if (selectedTrainingProgram?.id === id) {
        setSelectedTrainingProgram(null)
        setModalType(null)
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete training program')
    }
  }

  const totalPayrollGross = useMemo(() => {
    return payrollRecords.reduce((sum: number, r: any) => sum + Number(r.grossSalary || 0), 0)
  }, [payrollRecords])
  const totalPayrollDeductions = useMemo(() => {
    return payrollRecords.reduce((sum: number, r: any) => sum + Number(r.totalDeductions || 0), 0)
  }, [payrollRecords])
  const totalPayrollNet = useMemo(() => {
    return payrollRecords.reduce((sum: number, r: any) => sum + Number(r.netSalary || 0), 0)
  }, [payrollRecords])
  const totalPayrollEmployerCost = useMemo(() => {
    return payrollRecords.reduce((sum: number, r: any) => sum + Number(r.totalEmployerCost || (Number(r.grossSalary || 0) + Number(r.employerPf || 0) + Number(r.employerEsi || 0))), 0)
  }, [payrollRecords])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Page Header */}
      {(() => {
        const currentSub = HR_SUBMODULES.find((s) => s.id === activeTab) || HR_SUBMODULES[0]
        const CurrentIcon = currentSub.icon
        return (
          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 6,
                    background: 'color-mix(in srgb, hsl(var(--primary)) 16%, transparent)',
                    color: 'hsl(var(--primary))',
                    border: '1px solid color-mix(in srgb, hsl(var(--primary)) 35%, transparent)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <CurrentIcon size={18} />
                </div>
                <div>
                  <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                    {currentSub.label}
                  </h1>
                  <p style={{ fontSize: 13, color: 'var(--color-muted-foreground)', margin: '3px 0 0' }}>
                    {currentSub.description}
                  </p>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className="btn btn-secondary btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 12px', fontSize: 12.5 }}
                onClick={() => window.print()}
              >
                <Download size={14} /> Export / Print
              </button>
            </div>
          </div>
        )
      })()}

      {/* ─── TAB 1: HR DASHBOARD ─────────────────────────────────────────── */}
      {activeTab === 'dashboard' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* KPI Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 14 }}>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Total Employees</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 4 }}>
                {dashboardData?.totalEmployees ?? employees.length}
              </div>
              <div style={{ fontSize: 11, color: 'hsl(142, 52%, 35%)', marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                <CheckCircle size={12} /> {dashboardData?.activeEmployees ?? employees.length} Active on roster
              </div>
            </div>

            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 14 }}>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Today's Attendance</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: 'hsl(var(--primary))', marginTop: 4 }}>
                {dashboardData?.todayAttendance?.present ?? attendanceRecords.filter((a: any) => a.status === 'PRESENT').length} Present
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                {dashboardData?.todayAttendance?.absent ?? 0} Absent · {dashboardData?.todayAttendance?.leave ?? 0} On Leave
              </div>
            </div>

            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 14 }}>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Active Departments & Shifts</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 4 }}>
                {dashboardData?.departmentsCount ?? departments.length} Depts
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                {dashboardData?.activeShifts ?? shifts.length} Active shift configurations
              </div>
            </div>

            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 14 }}>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Pending Actions</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: 'hsl(0, 65%, 45%)', marginTop: 4 }}>
                {dashboardData?.pendingLeaves ?? leaveRequests.filter((l: any) => l.status === 'PENDING').length}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Pending leave & expense requests
              </div>
            </div>
          </div>

          {/* Quick Navigation Grid */}
          <div>
            <h3 style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 12 }}>
              Human Resources Submodules
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 12 }}>
              {HR_SUBMODULES.filter((s) => s.id !== 'dashboard').map((sub) => {
                const Icon = sub.icon
                return (
                  <div
                    key={sub.id}
                    onClick={() => setTab(sub.id)}
                    style={{
                      background: 'var(--color-card)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 6,
                      padding: 14,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 12,
                      transition: 'border-color 0.15s, transform 0.15s',
                    }}
                  >
                    <div
                      style={{
                        padding: 8,
                        borderRadius: 6,
                        background: 'color-mix(in srgb, hsl(var(--primary)) 16%, transparent)',
                        color: 'hsl(var(--primary))',
                      }}
                    >
                      <Icon size={16} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)' }}>{sub.label}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 2 }}>{sub.description}</div>
                    </div>
                    <ChevronRight size={14} style={{ color: 'var(--color-muted-foreground)', alignSelf: 'center' }} />
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB 2: EMPLOYEES ────────────────────────────────────────────── */}
      {activeTab === 'employees' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Sub-Tabs: Active Staff vs Onboarding Candidates */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, borderBottom: '1px solid var(--color-border)', paddingBottom: 10 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className={`btn btn-sm ${onboardingSubTab === 'employees' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setOnboardingSubTab('employees')}
              >
                <Users size={14} /> Active Employees ({employees.length})
              </button>
              <button
                type="button"
                className={`btn btn-sm ${onboardingSubTab === 'onboardings' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setOnboardingSubTab('onboardings')}
              >
                <UserPlus size={14} /> Onboarding Candidates ({onboardings.length})
              </button>
            </div>

            <button className="btn btn-primary btn-sm" onClick={openInviteEmployeeModal}>
              <Plus size={14} /> Add Employee / Invite
            </button>
          </div>

          {onboardingSubTab === 'employees' && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1 }}>
                  <div style={{ position: 'relative', width: 280 }}>
                    <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
                    <input
                      type="text"
                      placeholder="Search employees..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '8px 10px 8px 32px',
                        fontSize: 13,
                        border: '1px solid var(--color-border)',
                        borderRadius: 6,
                        outline: 'none',
                        background: 'var(--color-card)',
                        color: 'var(--color-foreground)',
                      }}
                    />
                  </div>
                  <select
                    value={employeeCategoryFilter}
                    onChange={(e) => setEmployeeCategoryFilter(e.target.value as any)}
                    className="input"
                    style={{ fontSize: 13, padding: '7px 10px' }}
                  >
                    <option value="ALL">All Categories</option>
                    <option value="PERMANENT_EMPLOYEE">Permanent Staff (HR Payroll)</option>
                    <option value="CONTRACT_WORKER">Contract Workers (Contracts)</option>
                  </select>
                </div>
              </div>

              <StickyTableContainer maxHeight="calc(100vh - 240px)">
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                  <thead>
                    <tr>
                      <th style={{ ...TH, position: 'sticky', left: 0, zIndex: 12, background: 'hsl(var(--muted))' }}>NAME</th>
                      <th style={TH}>CATEGORY</th>
                      <th style={TH}>DEPARTMENT</th>
                      <th style={TH}>DESIGNATION</th>
                      <th style={TH}>PHONE</th>
                      <th style={TH}>EMAIL</th>
                      <th style={TH}>STATUS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEmployees.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ padding: 24, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                          No employees found. Click "Add Employee / Invite" to initiate onboarding.
                        </td>
                      </tr>
                    ) : (
                      filteredEmployees.map((emp: any) => (
                        <tr key={emp.id}>
                          <td style={{ ...TD, fontWeight: 600, position: 'sticky', left: 0, zIndex: 5, background: 'var(--color-card)' }}>{emp.name}</td>
                          <td style={TD}>
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '2px 8px',
                              borderRadius: 999,
                              fontSize: 11,
                              fontWeight: 600,
                              background: emp.employmentType === 'CONTRACT_WORKER' ? 'rgba(168, 85, 247, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                              color: emp.employmentType === 'CONTRACT_WORKER' ? '#c084fc' : '#10b981',
                              border: `1px solid ${emp.employmentType === 'CONTRACT_WORKER' ? 'rgba(168, 85, 247, 0.35)' : 'rgba(16, 185, 129, 0.35)'}`,
                              whiteSpace: 'nowrap',
                            }}>
                              {emp.employmentType === 'CONTRACT_WORKER' ? 'Contract Worker' : 'Permanent Staff'}
                            </span>
                          </td>
                          <td style={TD}>{emp.department?.name ?? '—'}</td>
                          <td style={TD}>{emp.designation?.name || emp.designation?.title || '—'}</td>
                          <td style={TD}>{emp.phone ?? '—'}</td>
                          <td style={TD}>{emp.email ?? '—'}</td>
                          <td style={TD}>
                            <span style={badgeStyle(emp.status)}>
                              {emp.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </StickyTableContainer>
            </>
          )}

          {onboardingSubTab === 'onboardings' && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', flex: 1 }}>
                  <div style={{ position: 'relative', width: 280 }}>
                    <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
                    <input
                      type="text"
                      placeholder="Search candidates by name, email..."
                      value={onboardingSearch}
                      onChange={(e) => setOnboardingSearch(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '8px 10px 8px 32px',
                        fontSize: 13,
                        border: '1px solid var(--color-border)',
                        borderRadius: 6,
                        outline: 'none',
                        background: 'var(--color-card)',
                        color: 'var(--color-foreground)',
                      }}
                    />
                  </div>

                  <select
                    value={onboardingStatusFilter}
                    onChange={(e) => setOnboardingStatusFilter(e.target.value)}
                    style={{
                      padding: '8px 10px',
                      fontSize: 13,
                      border: '1px solid var(--color-border)',
                      borderRadius: 6,
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                    }}
                  >
                    <option value="">All Onboarding Statuses</option>
                    <option value="ONBOARDING_INVITED">Invited</option>
                    <option value="CONTACT_VERIFIED">Contact Verified</option>
                    <option value="DOCUMENTS_IN_PROGRESS">Documents in Progress</option>
                    <option value="SUBMITTED">Submitted</option>
                    <option value="REUPLOAD_REQUIRED">Re-upload Required</option>
                    <option value="VERIFIED">Verified (Ready to Hire)</option>
                    <option value="HIRED">Hired</option>
                  </select>

                  {Boolean(onboardingSearch || onboardingStatusFilter) && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setOnboardingSearch('')
                        setOnboardingStatusFilter('')
                      }}
                    >
                      Clear Filters
                    </button>
                  )}
                </div>
              </div>

              <StickyTableContainer maxHeight="calc(100vh - 240px)">
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                  <thead>
                    <tr>
                      <th style={{ ...TH, position: 'sticky', left: 0, zIndex: 12, background: 'hsl(var(--muted))' }}>CANDIDATE NAME</th>
                      <th style={TH}>DEPARTMENT</th>
                      <th style={TH}>DESIGNATION</th>
                      <th style={TH}>CONTACT</th>
                      <th style={TH}>ONBOARDING STATUS</th>
                      <th style={TH}>VERIFICATION</th>
                      <th style={TH}>ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {onboardings.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ padding: 24, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                          No onboarding candidates found matching the selected filters.
                        </td>
                      </tr>
                    ) : (
                      onboardings.map((onb: EmployeeOnboardingItem) => (
                        <tr key={onb.id}>
                          <td style={{ ...TD, fontWeight: 600, position: 'sticky', left: 0, zIndex: 5, background: 'var(--color-card)' }}>{onb.name}</td>
                          <td style={TD}>{onb.department?.name ?? '—'}</td>
                          <td style={TD}>{onb.designation?.name ?? '—'}</td>
                          <td style={TD}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                              <span style={{ fontSize: 12 }}>{onb.phone}</span>
                              <span style={{ fontSize: 11, color: isPlaceholderEmail(onb.email) ? 'var(--color-muted-foreground)' : 'inherit', fontStyle: isPlaceholderEmail(onb.email) ? 'italic' : 'normal' }}>
                                {formatDisplayEmail(onb.email)}
                              </span>
                            </div>
                          </td>
                          <td style={TD}>
                            <span style={badgeStyle(onb.status)}>
                              {onb.status.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td style={TD}>
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '2px 8px',
                                borderRadius: 4,
                                fontSize: 11,
                                fontWeight: 600,
                                background: onb.verificationStatus === 'VERIFIED' ? 'rgba(16, 185, 129, 0.15)' : (onb.verificationStatus === 'REUPLOAD_REQUIRED' ? 'rgba(239, 68, 68, 0.15)' : 'rgba(245, 158, 11, 0.15)'),
                                color: onb.verificationStatus === 'VERIFIED' ? '#10b981' : (onb.verificationStatus === 'REUPLOAD_REQUIRED' ? '#ef4444' : '#f59e0b'),
                                border: `1px solid ${onb.verificationStatus === 'VERIFIED' ? 'rgba(16, 185, 129, 0.3)' : (onb.verificationStatus === 'REUPLOAD_REQUIRED' ? 'rgba(239, 68, 68, 0.3)' : 'rgba(245, 158, 11, 0.3)')}`,
                              }}
                            >
                              {onb.verificationStatus}
                            </span>
                          </td>
                          <td style={TD}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                style={{ padding: '4px 8px', fontSize: 12 }}
                                onClick={() => setVerifyingOnboardingId(onb.id)}
                              >
                                <Eye size={13} /> Verify Workspace
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </StickyTableContainer>
            </>
          )}
        </div>
      )}

      {/* ─── TAB 3: DEPARTMENTS ──────────────────────────────────────────── */}
      {activeTab === 'departments' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ position: 'relative', width: 340, maxWidth: '100%' }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
              <input
                type="text"
                placeholder="Search departments by name or description..."
                value={deptSearch}
                onChange={(e) => setDeptSearch(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 32px 8px 32px',
                  fontSize: 13,
                  border: '1px solid var(--color-border)',
                  borderRadius: 6,
                  outline: 'none',
                  background: 'var(--color-card)',
                  color: 'var(--color-foreground)',
                }}
              />
              {deptSearch && (
                <button
                  type="button"
                  onClick={() => setDeptSearch('')}
                  style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 2 }}
                  title="Clear search"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <button className="btn btn-primary btn-sm" onClick={() => setModalType('department')}>
              <Plus size={14} /> Add Department
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 14 }}>
            {filteredDepartments.length === 0 ? (
              <div style={{ gridColumn: '1 / -1', padding: 36, textAlign: 'center', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, color: 'var(--color-muted-foreground)' }}>
                {deptSearch ? (
                  <div>
                    <p style={{ margin: '0 0 10px', fontSize: 14 }}>No departments match your search "{deptSearch}".</p>
                    <button className="btn btn-secondary btn-sm" onClick={() => setDeptSearch('')}>
                      Clear Search
                    </button>
                  </div>
                ) : (
                  'No departments found. Click "Add Department" to create one.'
                )}
              </div>
            ) : (
              filteredDepartments.map((dept: any) => (
                <div key={dept.id} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 16, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <h3 style={{ fontSize: 15, fontWeight: 600, margin: 0, color: 'var(--color-foreground)' }}>{dept.name}</h3>
                      <span style={{ fontSize: 12, padding: '2px 8px', borderRadius: 4, background: 'var(--color-muted)', color: 'var(--color-muted-foreground)', fontWeight: 500 }}>
                        {dept._count?.employees ?? 0} Staff
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 8 }}>{dept.description || 'Workshop & Retail unit'}</div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, paddingTop: 10, borderTop: '1px solid var(--color-border)' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ height: 28, padding: '0 8px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                      onClick={() => {
                        setEditingDepartment(dept)
                        setModalType('editDepartment')
                      }}
                    >
                      <Edit2 size={12} /> Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ height: 28, padding: '0 8px', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4, color: '#ef4444' }}
                      onClick={() => {
                        setDeletingDepartment(dept)
                        setModalType('deleteDepartment')
                      }}
                    >
                      <Trash2 size={12} /> Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}



      {/* ─── TAB 4: DESIGNATIONS ─────────────────────────────────────────── */}
      {activeTab === 'designations' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {/* Search Box */}
              <div style={{ position: 'relative', width: 200, maxWidth: '100%' }}>
                <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)', pointerEvents: 'none' }} />
                <input
                  type="text"
                  placeholder="Search designations..."
                  value={desigSearch}
                  onChange={(e) => setDesigSearch(e.target.value)}
                  style={{
                    width: '100%',
                    height: 32,
                    padding: '0 26px 0 28px',
                    fontSize: 12,
                    border: '1px solid var(--color-border)',
                    borderRadius: 6,
                    outline: 'none',
                    background: 'var(--color-card)',
                    color: 'var(--color-foreground)',
                    boxSizing: 'border-box',
                  }}
                />
                {desigSearch && (
                  <button
                    type="button"
                    onClick={() => setDesigSearch('')}
                    style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 2 }}
                    title="Clear search"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>

              {/* Department Dropdown Filter */}
              <select
                value={desigDeptFilter}
                onChange={(e) => setDesigDeptFilter(e.target.value)}
                style={{
                  width: 150,
                  height: 32,
                  padding: '0 10px',
                  fontSize: 12,
                  border: '1px solid var(--color-border)',
                  borderRadius: 6,
                  background: 'var(--color-card)',
                  color: 'var(--color-foreground)',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              >
                <option value="">All Departments</option>
                {departments.map((d: any) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>

              {/* Status Dropdown Filter */}
              <select
                value={desigStatusFilter}
                onChange={(e) => setDesigStatusFilter(e.target.value)}
                style={{
                  width: 110,
                  height: 32,
                  padding: '0 10px',
                  fontSize: 12,
                  border: '1px solid var(--color-border)',
                  borderRadius: 6,
                  background: 'var(--color-card)',
                  color: 'var(--color-foreground)',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              >
                <option value="">All Statuses</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="INACTIVE">INACTIVE</option>
              </select>

              {/* Clear Filters Button */}
              {(desigSearch || desigDeptFilter || desigStatusFilter) && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setDesigSearch('')
                    setDesigDeptFilter('')
                    setDesigStatusFilter('')
                  }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4, height: 32, padding: '0 10px', fontSize: 12 }}
                  title="Reset search and filters"
                >
                  <RotateCcw size={12} /> Clear
                </button>
              )}
            </div>

            <button
              className="btn btn-primary btn-sm"
              onClick={() => setModalType('designation')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 32, padding: '0 12px', fontSize: 12 }}
            >
              <Plus size={14} /> Add Designation
            </button>
          </div>

          <StickyTableContainer
            maxHeight="calc(100vh - 260px)"
            scrollbarLabel="Designations horizontal scrollbar"
            style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6 }}
          >
            <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
              <thead>
                <tr>
                  <th style={TH}>TITLE</th>
                  <th style={TH}>DEPARTMENT</th>
                  <th style={TH}>DESCRIPTION</th>
                  <th style={TH}>STATUS</th>
                  <th style={TH}>TOTAL STAFF</th>
                  <th style={TH}>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {filteredDesignations.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: 36, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                      {(desigSearch || desigDeptFilter || desigStatusFilter) ? (
                        <div>
                          <p style={{ margin: '0 0 10px', fontSize: 13 }}>No designations match your search or filter criteria.</p>
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setDesigSearch('')
                              setDesigDeptFilter('')
                              setDesigStatusFilter('')
                            }}
                          >
                            Reset Filters
                          </button>
                        </div>
                      ) : (
                        'No designations found. Click "Add Designation" to create one.'
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredDesignations.map((des: any) => (
                    <tr key={des.id}>
                      <td style={{ ...TD, fontWeight: 600 }}>{des.name || des.title}</td>
                      <td style={TD}>{des.department?.name ?? '—'}</td>
                      <td style={TD}>{des.description ?? '—'}</td>
                      <td style={TD}>
                        <span style={badgeStyle(des.status || 'ACTIVE')}>
                          {des.status || 'ACTIVE'}
                        </span>
                      </td>
                      <td style={TD}>{des._count?.employees ?? 0}</td>
                      <td style={TD}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ height: 26, padding: '0 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                            onClick={() => {
                              setEditingDesignation(des)
                              setModalType('editDesignation')
                            }}
                          >
                            <Edit2 size={12} /> Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ height: 26, padding: '0 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4, color: '#ef4444' }}
                            onClick={() => {
                              setDeletingDesignation(des)
                              setModalType('deleteDesignation')
                            }}
                          >
                            <Trash2 size={12} /> Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </StickyTableContainer>
        </div>
      )}

      {/* ─── TAB 5: ATTENDANCE ───────────────────────────────────────────── */}
      {activeTab === 'attendance' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Top Sub-Navigation Bar for 3 Attendance Methods + Register & Devices */}
          <div style={{ display: 'flex', gap: 8, borderBottom: '1px solid var(--color-border)', paddingBottom: 10, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                className={`btn btn-sm ${attendanceSubTab === 'register' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => { setAttendanceSubTab('register'); setAttendanceSourceFilter(''); }}
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <CalendarCheck size={14} /> Daily Register
              </button>
              <button
                className={`btn btn-sm ${attendanceSubTab === 'manual' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => { setAttendanceSubTab('manual'); setAttendanceSourceFilter('MANUAL'); }}
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <Clock size={14} /> Manual Attendance
              </button>
              <button
                className={`btn btn-sm ${attendanceSubTab === 'fingerprint' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => { setAttendanceSubTab('fingerprint'); setAttendanceSourceFilter('FINGERPRINT'); }}
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <Fingerprint size={14} /> Fingerprint Attendance
              </button>
              <button
                className={`btn btn-sm ${attendanceSubTab === 'face' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => { setAttendanceSubTab('face'); setAttendanceSourceFilter('FACE_RECOGNITION'); }}
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <ScanFace size={14} /> Face Recognition Attendance
              </button>
              <button
                className={`btn btn-sm ${attendanceSubTab === 'devices' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setAttendanceSubTab('devices')}
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <Cpu size={14} /> Device Management ({attendanceDevices.length})
              </button>
            </div>

            {/* Primary Action Button */}
            {attendanceSubTab === 'devices' ? (
              <button className="btn btn-primary btn-sm" onClick={() => handleOpenDeviceModal()}>
                <Plus size={14} /> Register New Device
              </button>
            ) : (
              <button className="btn btn-primary btn-sm" onClick={openRecordAttendanceModal}>
                <Plus size={14} /> Record Manual Attendance
              </button>
            )}
          </div>

          {/* Device Secret Banner if newly created */}
          {newlyCreatedDeviceSecret && (
            <div
              style={{
                background: 'rgba(16, 185, 129, 0.1)',
                border: '1px solid rgba(16, 185, 129, 0.3)',
                borderRadius: 8,
                padding: '12px 16px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <div>
                <div style={{ fontWeight: 700, color: '#10b981', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <CheckCircle2 size={16} /> Device Registered: {newlyCreatedDeviceSecret.name}
                </div>
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                  Secure Terminal Token (copy now — this is SHA-256 hashed and will not be displayed again):{' '}
                  <code style={{ background: 'var(--color-card)', padding: '2px 6px', borderRadius: 4, fontFamily: 'monospace', fontWeight: 600 }}>
                    {newlyCreatedDeviceSecret.secretToken}
                  </code>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    navigator.clipboard.writeText(newlyCreatedDeviceSecret.secretToken)
                    toast.success('Device secret copied to clipboard!')
                  }}
                >
                  <Copy size={13} /> Copy Token
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setNewlyCreatedDeviceSecret(null)}
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          )}

          {/* VIEW: Biometric Device Management */}
          {attendanceSubTab === 'devices' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Header Info */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                    Biometric & Attendance Terminals
                  </h3>
                  <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
                    Configure Fingerprint and Face Recognition terminals, test hardware reachability, synchronize punch logs, and run simulated tests.
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    className={`btn btn-sm ${deviceTypeFilter === 'ALL' ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setDeviceTypeFilter('ALL')}
                  >
                    All Devices ({attendanceDevices.length})
                  </button>
                  <button
                    className={`btn btn-sm ${deviceTypeFilter === 'FINGERPRINT' ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setDeviceTypeFilter('FINGERPRINT')}
                  >
                    <Fingerprint size={13} /> Fingerprint
                  </button>
                  <button
                    className={`btn btn-sm ${deviceTypeFilter === 'FACE_RECOGNITION' ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setDeviceTypeFilter('FACE_RECOGNITION')}
                  >
                    <ScanFace size={13} /> Face Recognition
                  </button>
                </div>
              </div>

              {/* Devices Grid / List */}
              {isDevicesLoading ? (
                <div style={{ padding: 48, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                  <Loader2 size={24} className="animate-spin" style={{ display: 'inline', marginRight: 8 }} />
                  Loading registered attendance devices...
                </div>
              ) : attendanceDevices.length === 0 ? (
                <div
                  style={{
                    background: 'var(--color-card)',
                    border: '1px dashed var(--color-border)',
                    borderRadius: 8,
                    padding: 40,
                    textAlign: 'center',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 12,
                  }}
                >
                  <Cpu size={32} style={{ color: 'var(--color-muted-foreground)' }} />
                  <div style={{ fontWeight: 600 }}>No attendance terminals registered yet</div>
                  <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', maxWidth: 460, margin: 0 }}>
                    Register your branch's ZKTeco, eSSL, Hikvision or Face Recognition terminals to start capturing automated employee punches.
                  </p>
                  <button className="btn btn-primary btn-sm" onClick={() => handleOpenDeviceModal()}>
                    <Plus size={14} /> Register First Device
                  </button>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))', gap: 14 }}>
                  {attendanceDevices.map((dev: AttendanceDeviceItem) => (
                    <div
                      key={dev.id}
                      style={{
                        background: 'var(--color-card)',
                        border: '1px solid var(--color-border)',
                        borderRadius: 8,
                        padding: 16,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 12,
                        boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                      }}
                    >
                      {/* Top Row: Name, Type Badge & Status */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--color-foreground)' }}>
                            {dev.name}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                            {dev.branch?.name || 'All Branches'} &bull; ID: {dev.deviceIdentifier || dev.id.slice(0, 8)}
                          </div>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: 10,
                              fontSize: 10,
                              fontWeight: 700,
                              background: dev.deviceType === 'FACE_RECOGNITION' ? 'rgba(168, 85, 247, 0.15)' : 'rgba(99, 102, 241, 0.15)',
                              color: dev.deviceType === 'FACE_RECOGNITION' ? '#c084fc' : '#818cf8',
                              border: `1px solid ${dev.deviceType === 'FACE_RECOGNITION' ? 'rgba(168, 85, 247, 0.3)' : 'rgba(99, 102, 241, 0.3)'}`,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            {dev.deviceType === 'FACE_RECOGNITION' ? <ScanFace size={11} /> : <Fingerprint size={11} />}
                            {dev.deviceType === 'FACE_RECOGNITION' ? 'FACE TERMINAL' : 'FINGERPRINT'}
                          </span>
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: 10,
                              fontSize: 10,
                              fontWeight: 700,
                              background:
                                dev.connectionStatus === 'ONLINE'
                                  ? 'rgba(16, 185, 129, 0.15)'
                                  : dev.connectionStatus === 'ERROR'
                                  ? 'rgba(239, 68, 68, 0.15)'
                                  : 'rgba(148, 163, 184, 0.15)',
                              color:
                                dev.connectionStatus === 'ONLINE'
                                  ? '#10b981'
                                  : dev.connectionStatus === 'ERROR'
                                  ? '#ef4444'
                                  : '#94a3b8',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            <span
                              style={{
                                width: 6,
                                height: 6,
                                borderRadius: '50%',
                                background:
                                  dev.connectionStatus === 'ONLINE'
                                    ? '#10b981'
                                    : dev.connectionStatus === 'ERROR'
                                    ? '#ef4444'
                                    : '#94a3b8',
                              }}
                            />
                            {dev.connectionStatus}
                          </span>
                        </div>
                      </div>

                      {/* Technical Specs & Details */}
                      <div
                        style={{
                          background: 'var(--color-background)',
                          border: '1px solid var(--color-border)',
                          borderRadius: 6,
                          padding: '10px 12px',
                          display: 'grid',
                          gridTemplateColumns: '1fr 1fr',
                          gap: 8,
                          fontSize: 11,
                        }}
                      >
                        <div>
                          <span style={{ color: 'var(--color-muted-foreground)', display: 'block' }}>Hardware Model</span>
                          <span style={{ fontWeight: 600 }}>{dev.model || 'Standard Biometric'}</span>
                        </div>
                        <div>
                          <span style={{ color: 'var(--color-muted-foreground)', display: 'block' }}>IP & Port</span>
                          <span style={{ fontWeight: 600 }}>{dev.ipAddress || 'Webhook'}:{dev.port || 4370}</span>
                        </div>
                        <div>
                          <span style={{ color: 'var(--color-muted-foreground)', display: 'block' }}>Protocol</span>
                          <span style={{ fontWeight: 600 }}>{dev.protocol}</span>
                        </div>
                        <div>
                          <span style={{ color: 'var(--color-muted-foreground)', display: 'block' }}>Punches Logged</span>
                          <span style={{ fontWeight: 600 }}>{dev._count?.punches ?? 0}</span>
                        </div>
                        <div>
                          <span style={{ color: 'var(--color-muted-foreground)', display: 'block' }}>Last Ping</span>
                          <span>{dev.lastPingAt ? new Date(dev.lastPingAt).toLocaleTimeString() : 'Never'}</span>
                        </div>
                        <div>
                          <span style={{ color: 'var(--color-muted-foreground)', display: 'block' }}>Last Sync</span>
                          <span>{dev.lastSyncAt ? new Date(dev.lastSyncAt).toLocaleTimeString() : 'Never'}</span>
                        </div>
                      </div>

                      {dev.lastError && (
                        <div style={{ fontSize: 11, color: '#ef4444', display: 'flex', alignItems: 'center', gap: 4 }}>
                          <AlertTriangle size={12} /> {dev.lastError}
                        </div>
                      )}

                      {/* Action Bar */}
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', borderTop: '1px solid var(--color-border)', paddingTop: 10 }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 11, padding: '4px 8px' }}
                          title="Test Connection"
                          onClick={() => handleTestDevice(dev)}
                        >
                          <Activity size={12} /> Test Ping
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 11, padding: '4px 8px' }}
                          title="Synchronize Punches"
                          onClick={() => handleSyncDevice(dev)}
                          disabled={dev.status !== 'ACTIVE'}
                        >
                          <RefreshCw size={12} /> Sync Punches
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 11, padding: '4px 8px' }}
                          title="Simulate Punch Event (for testing)"
                          onClick={() => handleOpenSimulateModal(dev)}
                        >
                          <Sparkles size={12} /> Test Punch
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 11, padding: '4px 8px' }}
                          title="View Sync History Logs"
                          onClick={() => {
                            setSelectedDeviceForLogs(dev)
                            setModalType('deviceSyncLogs')
                          }}
                        >
                          <FileText size={12} /> Logs
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ fontSize: 11, padding: '4px 8px', marginLeft: 'auto' }}
                          title={dev.status === 'ACTIVE' ? 'Disable Device' : 'Enable Device'}
                          onClick={() => handleToggleDevice(dev)}
                        >
                          {dev.status === 'ACTIVE' ? <Lock size={12} /> : <Unlock size={12} />}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ fontSize: 11, padding: '4px 8px' }}
                          title="Delete Device"
                          onClick={() => handleDeleteDevice(dev)}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* VIEW: Attendance Register (Daily Register, Manual, Fingerprint, or Face) */
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Header Info */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                    {attendanceSubTab === 'manual'
                      ? 'Manual Attendance Entries'
                      : attendanceSubTab === 'fingerprint'
                      ? 'Fingerprint Biometric Attendance Log'
                      : attendanceSubTab === 'face'
                      ? 'Face Recognition Biometric Attendance Log'
                      : 'Daily Attendance Register'}
                  </h2>
                  <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
                    {attendanceSubTab === 'manual'
                      ? 'Records created or modified manually by authorized managers, requiring audit reasons.'
                      : attendanceSubTab === 'fingerprint'
                      ? 'Automated IN/OUT punches captured via optical and capacitive fingerprint terminals.'
                      : attendanceSubTab === 'face'
                      ? 'Automated IN/OUT punches captured via AI facial recognition optical terminals.'
                      : 'Complete master register capturing manual, fingerprint, and face recognition check-ins.'}
                  </p>
                </div>
              </div>

              {/* Filter Bar Controls */}
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 10,
                  alignItems: 'center',
                  background: 'var(--color-card)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 8,
                  padding: '12px 14px',
                }}
              >
                {/* 1. Attendance Date */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 150 }}>
                  <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Calendar size={12} /> Attendance Date
                  </label>
                  <input
                    type="date"
                    value={attendanceDate}
                    onChange={(e) => setAttendanceDate(e.target.value)}
                    style={{
                      padding: '6px 10px',
                      fontSize: 13,
                      border: '1px solid var(--color-border)',
                      borderRadius: 6,
                      background: 'var(--color-background)',
                      color: 'var(--color-foreground)',
                    }}
                  />
                </div>

                {/* 2. Employee Search Box */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: '1 1 200px', minWidth: 180 }}>
                  <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Search size={12} /> Search Employee
                  </label>
                  <div style={{ position: 'relative' }}>
                    <Search
                      size={14}
                      style={{
                        position: 'absolute',
                        left: 10,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: 'var(--color-muted-foreground)',
                      }}
                    />
                    <input
                      type="text"
                      placeholder="Search by employee name or ID..."
                      value={attendanceSearch}
                      onChange={(e) => setAttendanceSearch(e.target.value)}
                      className="input"
                      style={{
                        width: '100%',
                        paddingLeft: 30,
                        paddingRight: attendanceSearch ? 28 : 10,
                        fontSize: 13,
                      }}
                    />
                    {attendanceSearch && (
                      <button
                        type="button"
                        onClick={() => setAttendanceSearch('')}
                        style={{
                          position: 'absolute',
                          right: 8,
                          top: '50%',
                          transform: 'translateY(-50%)',
                          background: 'none',
                          border: 'none',
                          color: 'var(--color-muted-foreground)',
                          cursor: 'pointer',
                          padding: 2,
                        }}
                        title="Clear search"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>
                </div>

                {/* 3. Department Filter */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 170 }}>
                  <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Building2 size={12} /> Department
                  </label>
                  <select
                    value={attendanceDeptFilter}
                    onChange={(e) => handleAttendanceDeptChange(e.target.value)}
                    className="input"
                    style={{ fontSize: 13, minWidth: 160 }}
                  >
                    <option value="">All Departments</option>
                    {departments.map((d: any) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>

                {/* 4. Designation Filter */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 170 }}>
                  <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Award size={12} /> Designation
                  </label>
                  <select
                    value={attendanceDesigFilter}
                    onChange={(e) => setAttendanceDesigFilter(e.target.value)}
                    className="input"
                    style={{ fontSize: 13, minWidth: 160 }}
                  >
                    <option value="">All Designations</option>
                    {filteredAttendanceDesigOptions.map((d: any) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>

                {/* 5. Status Filter */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 130 }}>
                  <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Filter size={12} /> Status
                  </label>
                  <select
                    value={attendanceStatusFilter}
                    onChange={(e) => setAttendanceStatusFilter(e.target.value)}
                    className="input"
                    style={{ fontSize: 13, minWidth: 125 }}
                  >
                    <option value="">All Statuses</option>
                    <option value="PRESENT">PRESENT</option>
                    <option value="HALF_DAY">HALF_DAY</option>
                    <option value="ABSENT">ABSENT</option>
                    <option value="LEAVE">LEAVE</option>
                    <option value="WEEK_OFF">WEEK_OFF</option>
                    <option value="HOLIDAY">HOLIDAY</option>
                  </select>
                </div>

                {/* 6. Source Filter (in register mode) */}
                {attendanceSubTab === 'register' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 150 }}>
                    <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Cpu size={12} /> Attendance Source
                    </label>
                    <select
                      value={attendanceSourceFilter}
                      onChange={(e) => setAttendanceSourceFilter(e.target.value)}
                      className="input"
                      style={{ fontSize: 13, minWidth: 140 }}
                    >
                      <option value="">All Sources</option>
                      <option value="MANUAL">Manual</option>
                      <option value="FINGERPRINT">Fingerprint</option>
                      <option value="FACE_RECOGNITION">Face Recognition</option>
                    </select>
                  </div>
                )}

                {/* 7. Clear Filters Button */}
                {hasActiveAttendanceFilters && (
                  <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', paddingTop: 18 }}>
                    <button
                      type="button"
                      onClick={handleClearAttendanceFilters}
                      className="btn btn-secondary btn-sm"
                      style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, height: 36 }}
                    >
                      <RotateCcw size={12} /> Clear Filters
                    </button>
                  </div>
                )}
              </div>

              {/* Table Container */}
              <StickyTableContainer maxHeight="calc(100vh - 260px)">
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                  <thead>
                    <tr>
                      <th style={{ ...TH, position: 'sticky', left: 0, zIndex: 12, background: 'hsl(var(--muted))' }}>EMP ID</th>
                      <th style={TH}>EMPLOYEE NAME</th>
                      <th style={TH}>DEPARTMENT</th>
                      <th style={TH}>DESIGNATION</th>
                      <th style={TH}>DATE</th>
                      <th style={TH}>CHECK IN</th>
                      <th style={TH}>CHECK OUT</th>
                      <th style={TH}>WORK HOURS</th>
                      <th style={TH}>OVERTIME</th>
                      <th style={TH}>STATUS</th>
                      <th style={TH}>SOURCE</th>
                      <th style={{ ...TH, textAlign: 'right' }}>ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {isAttendanceLoading ? (
                      <tr>
                        <td colSpan={12} style={{ padding: 32, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                          <Loader2 size={20} className="animate-spin" style={{ display: 'inline', marginRight: 8 }} />
                          Loading attendance records...
                        </td>
                      </tr>
                    ) : attendanceRecords.length === 0 ? (
                      <tr>
                        <td colSpan={12} style={{ padding: 32, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                          {hasActiveAttendanceFilters ? (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                              <div>No attendance records match your filter criteria for <strong>{attendanceDate}</strong>.</div>
                              <button
                                type="button"
                                onClick={handleClearAttendanceFilters}
                                className="btn btn-secondary btn-sm"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 4 }}
                              >
                                <RotateCcw size={12} /> Reset Attendance Filters
                              </button>
                            </div>
                          ) : (
                            <div>
                              No attendance logged for {attendanceDate}. Click <strong>Record Manual Attendance</strong> to log an entry or trigger a device sync.
                            </div>
                          )}
                        </td>
                      </tr>
                    ) : (
                      attendanceRecords.map((att: any) => {
                        const empDisplayId = att.employee?.deviceEmployeeId || att.employee?.id?.slice(0, 8) || att.employeeId.slice(0, 8)
                        return (
                          <tr key={att.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                            <td style={{ ...TD, fontFamily: 'monospace', fontWeight: 600, color: 'var(--color-muted-foreground)' }}>
                              {empDisplayId}
                            </td>
                            <td style={{ ...TD, fontWeight: 600, position: 'sticky', left: 0, zIndex: 5, background: 'var(--color-card)' }}>
                              {att.employee?.name ?? att.employeeId}
                            </td>
                            <td style={TD}>
                              <span style={{ fontSize: 12, color: att.employee?.department?.name ? 'var(--color-foreground)' : 'var(--color-muted-foreground)' }}>
                                {att.employee?.department?.name ?? '—'}
                              </span>
                            </td>
                            <td style={TD}>
                              <span style={{ fontSize: 12, color: att.employee?.designation?.name ? 'var(--color-foreground)' : 'var(--color-muted-foreground)' }}>
                                {att.employee?.designation?.name ?? '—'}
                              </span>
                            </td>
                            <td style={TD}>{att.date ? new Date(att.date).toISOString().slice(0, 10) : attendanceDate}</td>
                            <td style={TD}>{att.checkIn ? new Date(att.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                            <td style={TD}>{att.checkOut ? new Date(att.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                            <td style={TD}>{String(att.workHours)} hrs</td>
                            <td style={TD}>{String(att.overtimeHours)} hrs</td>
                            <td style={TD}>
                              <span style={badgeStyle(att.status)}>
                                {att.status}
                              </span>
                            </td>
                            <td style={TD}>
                              {renderSourceBadge(att.source)}
                            </td>
                            <td style={{ ...TD, textAlign: 'right', whiteSpace: 'nowrap' }}>
                              <div style={{ display: 'inline-flex', gap: 6 }}>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  style={{ padding: '3px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                  title="Correct Attendance Record"
                                  onClick={() => handleOpenCorrectionModal(att)}
                                >
                                  <Edit3 size={11} /> Correct
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  style={{ padding: '3px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                  title="View Immutable Audit History"
                                  onClick={() => handleOpenAuditModal(att)}
                                >
                                  <History size={11} /> Audit
                                </button>
                              </div>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </StickyTableContainer>
            </div>
          )}
        </div>
      )}

      {/* ─── TAB 6: LEAVE MANAGEMENT & HOLIDAY CALENDAR ─────────────────── */}
      {activeTab === 'leave' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Top Sub-Navigation Bar */}
          <div style={{ display: 'flex', gap: 8, borderBottom: '1px solid var(--color-border)', paddingBottom: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              className={`btn btn-sm ${leaveSubTab === 'all' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setLeaveSubTab('all')}
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <FileText size={14} /> All Requests
            </button>
            <button
              className={`btn btn-sm ${leaveSubTab === 'team' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setLeaveSubTab('team')}
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <Users size={14} /> My Team
            </button>
            <button
              className={`btn btn-sm ${leaveSubTab === 'my' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setLeaveSubTab('my')}
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <CalendarCheck size={14} /> My Leaves & Apply
            </button>
            <button
              className={`btn btn-sm ${leaveSubTab === 'balances' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setLeaveSubTab('balances')}
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <BarChart3 size={14} /> Leave Balances ({detailedBalances.length})
            </button>
            <button
              className={`btn btn-sm ${leaveSubTab === 'policies' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setLeaveSubTab('policies')}
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <Settings size={14} /> Leave Policies & Types ({leaveTypes.length})
            </button>
            <button
              className={`btn btn-sm ${leaveSubTab === 'calendars' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setLeaveSubTab('calendars')}
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <CalendarOff size={14} /> Holiday Calendar ({holidays.length})
            </button>
            <button
              className={`btn btn-sm ${leaveSubTab === 'visual' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setLeaveSubTab('visual')}
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <Calendar size={14} /> Visual Calendar
            </button>
          </div>

          {/* ─── SUB-VIEW 1: ALL REQUESTS ──────────────────────────────────── */}
          {leaveSubTab === 'all' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  {/* Status Filter */}
                  <select
                    value={leaveStatusFilter}
                    onChange={(e) => setLeaveStatusFilter(e.target.value)}
                    style={{
                      padding: '8px 12px',
                      fontSize: 13,
                      border: '1px solid var(--color-border)',
                      borderRadius: 6,
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                    }}
                  >
                    <option value="">All Statuses</option>
                    <option value="PENDING">PENDING</option>
                    <option value="APPROVED">APPROVED</option>
                    <option value="REJECTED">REJECTED</option>
                    <option value="CANCELLED">CANCELLED</option>
                  </select>

                  {/* Employee Filter */}
                  <select
                    value={leaveEmployeeFilter}
                    onChange={(e) => setLeaveEmployeeFilter(e.target.value)}
                    style={{
                      padding: '8px 12px',
                      fontSize: 13,
                      border: '1px solid var(--color-border)',
                      borderRadius: 6,
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                    }}
                  >
                    <option value="">All Employees</option>
                    {employees.map((e: any) => (
                      <option key={e.id} value={e.id}>{e.name}</option>
                    ))}
                  </select>

                  {(leaveStatusFilter || leaveEmployeeFilter) && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setLeaveStatusFilter('')
                        setLeaveEmployeeFilter('')
                      }}
                      style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                    >
                      <RotateCcw size={13} /> Reset Filters
                    </button>
                  )}
                </div>

                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setApplyEmpId(employees[0]?.id || '')
                    setModalType('leave')
                  }}
                >
                  <Plus size={14} /> Apply Leave
                </button>
              </div>

              <StickyTableContainer
                maxHeight="calc(100vh - 260px)"
                scrollbarLabel="All Leave Requests horizontal scrollbar"
                style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6 }}
              >
                <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                  <thead>
                    <tr>
                      <th style={TH}>EMPLOYEE</th>
                      <th style={TH}>LEAVE TYPE</th>
                      <th style={TH}>DATES</th>
                      <th style={TH}>CHARGED DAYS</th>
                      <th style={TH}>BREAKDOWN</th>
                      <th style={TH}>REASON</th>
                      <th style={TH}>STATUS</th>
                      <th style={TH}>ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leaveRequests.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ padding: 36, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                          No leave requests found matching the current filters.
                        </td>
                      </tr>
                    ) : (
                      leaveRequests.map((req: any) => (
                        <tr key={req.id}>
                          <td style={{ ...TD, fontWeight: 600 }}>
                            {req.employee?.name ?? req.employeeId}
                          </td>
                          <td style={TD}>
                            <span style={{ fontWeight: 600, color: 'hsl(var(--primary))' }}>
                              {req.leaveType}
                            </span>
                            {req.isHalfDay && (
                              <span style={{ fontSize: 11, marginLeft: 6, padding: '1px 5px', borderRadius: 4, background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)', color: 'hsl(var(--primary))', border: '1px solid color-mix(in srgb, hsl(var(--primary)) 25%, transparent)' }}>
                                Half Day ({req.halfDayPeriod || '1st'})
                              </span>
                            )}
                          </td>
                          <td style={TD}>
                            {new Date(req.startDate).toLocaleDateString()} – {new Date(req.endDate).toLocaleDateString()}
                          </td>
                          <td style={{ ...TD, fontWeight: 700 }}>
                            {String(req.totalDays)} d
                          </td>
                          <td style={{ ...TD, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                            {req.calendarDays !== undefined && req.calendarDays !== null ? (
                              <span>
                                {req.calendarDays} cal
                                {Number(req.holidayDays || 0) > 0 && ` · ${req.holidayDays} holi`}
                                {Number(req.weeklyOffDays || 0) > 0 && ` · ${req.weeklyOffDays} off`}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td style={{ ...TD, color: 'var(--color-muted-foreground)', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {req.reason}
                          </td>
                          <td style={TD}>
                            <span style={badgeStyle(req.status)}>
                              {req.status}
                            </span>
                          </td>
                          <td style={TD}>
                            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                              {req.status === 'PENDING' && (
                                <>
                                  {isSelfLeaveRequest(req) ? (
                                    <>
                                      <button
                                        disabled
                                        className="btn btn-primary btn-xs"
                                        style={{ padding: '2px 8px', fontSize: 11, opacity: 0.45, cursor: 'not-allowed', filter: 'grayscale(0.6)' }}
                                        title="Self-approval disabled: You applied for this leave. It must be approved by another manager or administrator."
                                      >
                                        Approve
                                      </button>
                                      <button
                                        disabled
                                        className="btn btn-secondary btn-xs"
                                        style={{ padding: '2px 8px', fontSize: 11, opacity: 0.45, cursor: 'not-allowed', filter: 'grayscale(0.6)' }}
                                        title="Self-review disabled: Must be reviewed by another manager or administrator."
                                      >
                                        Reject
                                      </button>
                                      <button
                                        className="btn btn-secondary btn-xs"
                                        style={{ padding: '2px 8px', fontSize: 11, color: 'hsl(0, 75%, 65%)' }}
                                        onClick={() => handleCancelLeave(req.id)}
                                        title="Cancel your pending leave request"
                                      >
                                        Cancel
                                      </button>
                                      <span
                                        style={{
                                          fontSize: 10.5,
                                          fontWeight: 600,
                                          padding: '2px 6px',
                                          borderRadius: 4,
                                          background: 'hsla(38, 92%, 50%, 0.12)',
                                          color: 'hsl(var(--primary))',
                                          border: '1px solid hsla(38, 92%, 50%, 0.3)',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: 4,
                                          whiteSpace: 'nowrap',
                                        }}
                                        title="Manager Self-Approval Disabled: Another manager or admin must approve this."
                                      >
                                        <Lock size={10} /> Self-Approval Disabled
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <button
                                        className="btn btn-primary btn-xs"
                                        style={{ padding: '2px 8px', fontSize: 11 }}
                                        onClick={() => handleApproveLeave(req)}
                                        title="Approve Leave"
                                      >
                                        Approve
                                      </button>
                                      <button
                                        className="btn btn-secondary btn-xs"
                                        style={{ padding: '2px 8px', fontSize: 11 }}
                                        onClick={() => {
                                          setRejectingLeave(req)
                                          setRejectReason('')
                                          setModalType('rejectLeave')
                                        }}
                                        title="Reject Leave with comments"
                                      >
                                        Reject
                                      </button>
                                      <button
                                        className="btn btn-secondary btn-xs"
                                        style={{ padding: '2px 8px', fontSize: 11, color: 'hsl(0, 75%, 65%)' }}
                                        onClick={() => handleCancelLeave(req.id)}
                                        title="Cancel Leave Request"
                                      >
                                        Cancel
                                      </button>
                                    </>
                                  )}
                                </>
                              )}
                              {isHrOrAdmin && (
                                <button
                                  className="btn btn-secondary btn-xs"
                                  style={{ padding: '2px 8px', fontSize: 11 }}
                                  onClick={() => {
                                    setCorrectingLeave(req)
                                    setModalType('correctLeave')
                                  }}
                                  title="Correct Exception (Admin Audit)"
                                >
                                  Correct
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </StickyTableContainer>
            </div>
          )}

          {/* ─── SUB-VIEW 2: MY TEAM ────────────────────────────────────────── */}
          {leaveSubTab === 'team' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Team Leave Approvals</h3>
                    <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                      Subordinate and team member leave requests requiring your review.
                    </p>
                  </div>
                </div>

                <StickyTableContainer
                  maxHeight="calc(100vh - 280px)"
                  scrollbarLabel="Team Leave Requests horizontal scrollbar"
                  style={{ border: 'none', borderRadius: 0, background: 'transparent' }}
                >
                  <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                    <thead>
                      <tr>
                        <th style={TH}>EMPLOYEE</th>
                        <th style={TH}>LEAVE TYPE</th>
                        <th style={TH}>DATES</th>
                        <th style={TH}>DAYS</th>
                        <th style={TH}>REASON</th>
                        <th style={TH}>STATUS</th>
                        <th style={TH}>ACTIONS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {leaveRequests.filter((r: any) => r.status === 'PENDING').length === 0 ? (
                        <tr>
                          <td colSpan={7} style={{ padding: 24, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                            No pending team leave requests at this time. All caught up!
                          </td>
                        </tr>
                      ) : (
                        leaveRequests.filter((r: any) => r.status === 'PENDING').map((req: any) => (
                          <tr key={req.id}>
                            <td style={{ ...TD, fontWeight: 600 }}>{req.employee?.name ?? req.employeeId}</td>
                            <td style={TD}>
                              {req.leaveType}
                              {req.isHalfDay && ' (Half Day)'}
                            </td>
                            <td style={TD}>{new Date(req.startDate).toLocaleDateString()} – {new Date(req.endDate).toLocaleDateString()}</td>
                            <td style={{ ...TD, fontWeight: 700 }}>{String(req.totalDays)} d</td>
                            <td style={TD}>{req.reason}</td>
                            <td style={TD}><span style={badgeStyle(req.status)}>{req.status}</span></td>
                            <td style={TD}>
                              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                {isSelfLeaveRequest(req) ? (
                                  <>
                                    <button
                                      disabled
                                      className="btn btn-primary btn-xs"
                                      style={{ opacity: 0.45, cursor: 'not-allowed', filter: 'grayscale(0.6)' }}
                                      title="Self-approval disabled: Must be approved by another manager or administrator."
                                    >
                                      Approve
                                    </button>
                                    <button
                                      disabled
                                      className="btn btn-secondary btn-xs"
                                      style={{ opacity: 0.45, cursor: 'not-allowed', filter: 'grayscale(0.6)' }}
                                      title="Self-review disabled: Must be reviewed by another manager or administrator."
                                    >
                                      Reject
                                    </button>
                                    <span
                                      style={{
                                        fontSize: 10.5,
                                        fontWeight: 600,
                                        padding: '2px 6px',
                                        borderRadius: 4,
                                        background: 'hsla(38, 92%, 50%, 0.12)',
                                        color: 'hsl(var(--primary))',
                                        border: '1px solid hsla(38, 92%, 50%, 0.3)',
                                        whiteSpace: 'nowrap',
                                      }}
                                      title="Manager Self-Approval Disabled: Another manager or admin must approve this."
                                    >
                                      <Lock size={10} /> Self-Approval Disabled
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <button
                                      className="btn btn-primary btn-xs"
                                      onClick={() => handleApproveLeave(req)}
                                    >
                                      Approve
                                    </button>
                                    <button
                                      className="btn btn-secondary btn-xs"
                                      onClick={() => {
                                        setRejectingLeave(req)
                                        setRejectReason('')
                                        setModalType('rejectLeave')
                                      }}
                                    >
                                      Reject
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </StickyTableContainer>
              </div>
            </div>
          )}

          {/* ─── SUB-VIEW 3: MY LEAVES & APPLY ──────────────────────────────── */}
          {leaveSubTab === 'my' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Dual-Control Manager Governance Policy Banner */}
              <div
                style={{
                  background: 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)',
                  border: '1px solid color-mix(in srgb, hsl(var(--primary)) 25%, transparent)',
                  borderRadius: 6,
                  padding: '10px 14px',
                  fontSize: 12,
                  color: 'var(--color-foreground)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <ShieldAlert size={16} style={{ color: 'hsl(var(--primary))', flexShrink: 0 }} />
                <span>
                  <strong>Dual-Control Leave Governance:</strong> Leave requests submitted by managers cannot be self-approved. After applying, your request must be approved by another manager or an administrator.
                </span>
              </div>

              {/* Employee Summary Card */}
              <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>
                    {currentEmployee?.name || user?.firstName || 'My Leave Portal'}
                  </h3>
                  <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    Department: {currentEmployee?.department?.name || 'Staff'} · Available Year {payrollYear}
                  </p>
                </div>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setApplyEmpId(currentEmployee?.id || employees[0]?.id || '')
                    setModalType('leave')
                  }}
                  style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  <Plus size={14} /> Apply For Leave
                </button>
              </div>

              {/* My Requests Table */}
              <StickyTableContainer
                maxHeight="calc(100vh - 280px)"
                scrollbarLabel="My Leave Requests horizontal scrollbar"
                style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6 }}
              >
                <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                  <thead>
                    <tr>
                      <th style={TH}>LEAVE TYPE</th>
                      <th style={TH}>DATES</th>
                      <th style={TH}>DAYS</th>
                      <th style={TH}>REASON</th>
                      <th style={TH}>STATUS</th>
                      <th style={TH}>ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leaveRequests.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ padding: 24, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                          You have not submitted any leave requests yet. Click "Apply For Leave" above.
                        </td>
                      </tr>
                    ) : (
                      leaveRequests.map((req: any) => (
                        <tr key={req.id}>
                          <td style={{ ...TD, fontWeight: 600 }}>
                            {req.leaveType}
                            {req.isHalfDay && ' (Half Day)'}
                          </td>
                          <td style={TD}>{new Date(req.startDate).toLocaleDateString()} – {new Date(req.endDate).toLocaleDateString()}</td>
                          <td style={{ ...TD, fontWeight: 700 }}>{String(req.totalDays)} d</td>
                          <td style={TD}>{req.reason}</td>
                          <td style={TD}><span style={badgeStyle(req.status)}>{req.status}</span></td>
                          <td style={TD}>
                            {req.status === 'PENDING' ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                <span
                                  style={{
                                    fontSize: 11,
                                    fontWeight: 600,
                                    padding: '3px 8px',
                                    borderRadius: 4,
                                    background: 'hsla(38, 92%, 50%, 0.12)',
                                    color: 'hsl(var(--primary))',
                                    border: '1px solid hsla(38, 92%, 50%, 0.3)',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 5,
                                    whiteSpace: 'nowrap',
                                  }}
                                  title="This leave request must be approved by another manager or administrator. Self-approval is disabled."
                                >
                                  <Lock size={12} /> Awaiting Another Manager / Admin Approval
                                </span>
                                <button
                                  className="btn btn-secondary btn-xs"
                                  style={{ color: 'hsl(0, 75%, 65%)' }}
                                  onClick={() => handleCancelLeave(req.id)}
                                  title="Withdraw / cancel your pending leave request"
                                >
                                  Cancel Request
                                </button>
                              </div>
                            ) : (
                              <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>—</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </StickyTableContainer>
            </div>
          )}

          {/* ─── SUB-VIEW 4: LEAVE BALANCES ─────────────────────────────────── */}
          {leaveSubTab === 'balances' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div style={{ position: 'relative', width: 320, maxWidth: '100%' }}>
                  <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
                  <input
                    type="text"
                    placeholder="Search employee or department..."
                    value={balanceSearch}
                    onChange={(e) => setBalanceSearch(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 30px 8px 32px',
                      fontSize: 13,
                      border: '1px solid var(--color-border)',
                      borderRadius: 6,
                      outline: 'none',
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                    }}
                  />
                  {balanceSearch && (
                    <button
                      type="button"
                      onClick={() => setBalanceSearch('')}
                      style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 2 }}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                {isHrOrAdmin && (
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setAdjustingBalance(detailedBalances[0] || null)
                      setModalType('adjustBalance')
                    }}
                  >
                    <SlidersHorizontal size={14} /> Adjust Leave Balance
                  </button>
                )}
              </div>

              <StickyTableContainer
                maxHeight="calc(100vh - 260px)"
                scrollbarLabel="Leave Balances horizontal scrollbar"
                style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6 }}
              >
                <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                  <thead>
                    <tr>
                      <th style={TH}>EMPLOYEE</th>
                      <th style={TH}>DEPARTMENT</th>
                      <th style={TH}>LEAVE TYPE</th>
                      <th style={TH}>OPENING</th>
                      <th style={TH}>ACCRUED</th>
                      <th style={TH}>ALLOCATED</th>
                      <th style={TH}>USED</th>
                      <th style={TH}>PENDING</th>
                      <th style={TH}>AVAILABLE</th>
                      {isHrOrAdmin && <th style={TH}>ACTION</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {detailedBalances.filter((b: any) => {
                      if (!balanceSearch.trim()) return true
                      const q = balanceSearch.toLowerCase().trim()
                      return (
                        b.employeeName?.toLowerCase().includes(q) ||
                        b.departmentName?.toLowerCase().includes(q) ||
                        b.leaveType?.toLowerCase().includes(q)
                      )
                    }).length === 0 ? (
                      <tr>
                        <td colSpan={10} style={{ padding: 36, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                          No leave balances found for year {payrollYear}.
                        </td>
                      </tr>
                    ) : (
                      detailedBalances
                        .filter((b: any) => {
                          if (!balanceSearch.trim()) return true
                          const q = balanceSearch.toLowerCase().trim()
                          return (
                            b.employeeName?.toLowerCase().includes(q) ||
                            b.departmentName?.toLowerCase().includes(q) ||
                            b.leaveType?.toLowerCase().includes(q)
                          )
                        })
                        .map((b: any) => (
                          <tr key={`${b.employeeId}-${b.leaveType}`}>
                            <td style={{ ...TD, fontWeight: 600 }}>{b.employeeName}</td>
                            <td style={TD}>{b.departmentName}</td>
                            <td style={{ ...TD, fontWeight: 600, color: 'hsl(var(--primary))' }}>{b.leaveType}</td>
                            <td style={TD}>{b.openingDays} d</td>
                            <td style={TD}>{b.accruedDays} d</td>
                            <td style={TD}>{b.allocatedDays} d</td>
                            <td style={{ ...TD, color: 'hsl(0, 75%, 65%)' }}>{b.usedDays} d</td>
                            <td style={{ ...TD, color: 'hsl(var(--primary))' }}>{b.pendingDays} d</td>
                            <td style={{ ...TD, fontWeight: 700, color: 'hsl(142, 70%, 55%)' }}>
                              {b.availableDays} d
                            </td>
                            {isHrOrAdmin && (
                              <td style={TD}>
                                <button
                                  className="btn btn-secondary btn-xs"
                                  onClick={() => {
                                    setAdjustingBalance(b)
                                    setModalType('adjustBalance')
                                  }}
                                  title="Adjust Opening / Accrued / Allocated"
                                >
                                  Adjust
                                </button>
                              </td>
                            )}
                          </tr>
                        ))
                    )}
                  </tbody>
                </table>
              </StickyTableContainer>
            </div>
          )}

          {/* ─── SUB-VIEW 5: LEAVE POLICIES & TYPES ─────────────────────────── */}
          {leaveSubTab === 'policies' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>Leave Policy Configurations</h3>
                  <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    Standard organizational leave rules, annual quotas, and approval gates.
                  </p>
                </div>
                {isHrOrAdmin && (
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      setEditingLeaveType(null)
                      setModalType('leaveType')
                    }}
                  >
                    <Plus size={14} /> Add Leave Policy
                  </button>
                )}
              </div>

              <StickyTableContainer
                maxHeight="calc(100vh - 260px)"
                scrollbarLabel="Leave Policies horizontal scrollbar"
                style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6 }}
              >
                <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                  <thead>
                    <tr>
                      <th style={TH}>POLICY NAME</th>
                      <th style={TH}>CODE</th>
                      <th style={TH}>DAYS / YEAR</th>
                      <th style={TH}>PAID LEAVE</th>
                      <th style={TH}>APPROVAL REQUIRED</th>
                      <th style={TH}>CARRY FORWARD</th>
                      <th style={TH}>STATUS</th>
                      {isHrOrAdmin && <th style={TH}>ACTION</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {leaveTypes.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ padding: 24, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                          No leave policies configured.
                        </td>
                      </tr>
                    ) : (
                      leaveTypes.map((lt: any) => (
                        <tr key={lt.id}>
                          <td style={{ ...TD, fontWeight: 600 }}>
                            {lt.name}
                            {lt.description && <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 400 }}>{lt.description}</div>}
                          </td>
                          <td style={{ ...TD, fontWeight: 600, color: 'hsl(var(--primary))' }}>{lt.code}</td>
                          <td style={{ ...TD, fontWeight: 700 }}>{String(lt.daysPerYear)} d</td>
                          <td style={TD}>
                            <span style={badgeStyle(lt.isPaid ? 'ACTIVE' : 'REJECTED')}>
                              {lt.isPaid ? 'PAID' : 'UNPAID'}
                            </span>
                          </td>
                          <td style={TD}>
                            <span style={badgeStyle(lt.requiresApproval ? 'PENDING' : 'ACTIVE')}>
                              {lt.requiresApproval ? 'REQUIRED' : 'AUTO'}
                            </span>
                          </td>
                          <td style={TD}>{String(lt.carryForwardLimit)} d</td>
                          <td style={TD}>
                            <span style={badgeStyle(lt.status)}>
                              {lt.status}
                            </span>
                          </td>
                          {isHrOrAdmin && (
                            <td style={TD}>
                              <button
                                className="btn btn-secondary btn-xs"
                                onClick={() => {
                                  setEditingLeaveType(lt)
                                  setModalType('leaveType')
                                }}
                              >
                                Edit
                              </button>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </StickyTableContainer>
            </div>
          )}

          {/* ─── SUB-VIEW 6: HOLIDAY CALENDAR ───────────────────────────────── */}
          {leaveSubTab === 'calendars' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Toolbar & Calendar Switcher */}
              <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <label style={{ fontSize: 13, fontWeight: 600 }}>Active Calendar:</label>
                  <select
                    value={activeCalendarId || ''}
                    onChange={(e) => setSelectedCalendarId(e.target.value)}
                    style={{
                      padding: '8px 12px',
                      fontSize: 13,
                      border: '1px solid var(--color-border)',
                      borderRadius: 6,
                      background: 'var(--color-background)',
                      color: 'var(--color-foreground)',
                    }}
                  >
                    {holidayCalendars.map((c: any) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.year}) {c.isDefault ? '— Default' : ''} {c.branch ? `[${c.branch.name}]` : '[All Branches]'}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  {isHrOrAdmin && (
                    <>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => setModalType('holidayCalendar')}
                      >
                        <Plus size={14} /> New Calendar
                      </button>
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => setModalType('holiday')}
                      >
                        <Plus size={14} /> Add Holiday
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Holidays Table */}
              <StickyTableContainer
                maxHeight="calc(100vh - 280px)"
                scrollbarLabel="Holiday Calendar horizontal scrollbar"
                style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6 }}
              >
                <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                  <thead>
                    <tr>
                      <th style={TH}>DATE</th>
                      <th style={TH}>DAY</th>
                      <th style={TH}>HOLIDAY NAME</th>
                      <th style={TH}>TYPE</th>
                      <th style={TH}>DESCRIPTION</th>
                      <th style={TH}>STATUS</th>
                      {isHrOrAdmin && <th style={TH}>ACTIONS</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {holidays.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ padding: 36, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                          No holidays configured for this calendar yet. Click "Add Holiday" to create one.
                        </td>
                      </tr>
                    ) : (
                      holidays.map((h: any) => {
                        const d = new Date(h.date)
                        const dayName = d.toLocaleDateString('en-US', { weekday: 'long' })
                        return (
                          <tr key={h.id}>
                            <td style={{ ...TD, fontWeight: 600 }}>
                              {d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                            </td>
                            <td style={{ ...TD, color: 'var(--color-muted-foreground)' }}>{dayName}</td>
                            <td style={{ ...TD, fontWeight: 600 }}>{h.name}</td>
                            <td style={TD}>
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  fontSize: 11,
                                  fontWeight: 600,
                                  padding: '2px 8px',
                                  borderRadius: 4,
                                  background:
                                    h.type === 'NATIONAL'
                                      ? 'hsla(0, 75%, 50%, 0.18)'
                                      : h.type === 'FESTIVAL'
                                      ? 'hsla(38, 90%, 50%, 0.18)'
                                      : 'hsla(215, 70%, 50%, 0.18)',
                                  color:
                                    h.type === 'NATIONAL'
                                      ? 'hsl(0, 85%, 72%)'
                                      : h.type === 'FESTIVAL'
                                      ? 'hsl(var(--primary))'
                                      : 'hsl(215, 80%, 70%)',
                                  border: '1px solid hsla(38, 90%, 50%, 0.35)',
                                }}
                              >
                                {h.type}
                              </span>
                            </td>
                            <td style={{ ...TD, color: 'var(--color-muted-foreground)' }}>{h.description || '—'}</td>
                            <td style={TD}>
                              <span style={badgeStyle(h.isActive ? 'ACTIVE' : 'REJECTED')}>
                                {h.isActive ? 'ACTIVE' : 'INACTIVE'}
                              </span>
                            </td>
                            {isHrOrAdmin && (
                              <td style={TD}>
                                <button
                                  className="btn btn-secondary btn-xs"
                                  style={{ color: 'hsl(0, 75%, 65%)' }}
                                  onClick={() => handleDeleteHoliday(h.id, h.name)}
                                  title="Delete Holiday"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </td>
                            )}
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </StickyTableContainer>
            </div>
          )}

          {/* ─── SUB-VIEW 7: VISUAL CALENDAR ────────────────────────────────── */}
          {leaveSubTab === 'visual' && (() => {
            const now = new Date()
            const isCurrentMonthSelected = visualYear === now.getFullYear() && visualMonth === now.getMonth() + 1
            const totalHolidaysInMonth = visualCalendarData?.holidays?.length || 0
            const totalLeavesInMonth = visualCalendarData?.leaves?.length || 0

            const monthNames = [
              'January', 'February', 'March', 'April', 'May', 'June',
              'July', 'August', 'September', 'October', 'November', 'December'
            ]

            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {/* Month / Year Navigator Bar */}
                <div style={{
                  background: 'var(--color-card)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 8,
                  padding: '12px 16px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                  boxShadow: '0 2px 8px rgba(0,0,0,0.12)'
                }}>
                  {/* Left Controls: Prev / Month-Year Dropdowns / Today / Next */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        if (visualMonth === 1) {
                          setVisualMonth(12)
                          setVisualYear(visualYear - 1)
                        } else {
                          setVisualMonth(visualMonth - 1)
                        }
                      }}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4, height: 34, padding: '0 10px' }}
                      title="Previous month"
                    >
                      <ChevronLeft size={16} /> Prev
                    </button>

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setVisualYear(now.getFullYear())
                        setVisualMonth(now.getMonth() + 1)
                      }}
                      disabled={isCurrentMonthSelected}
                      style={{
                        height: 34,
                        padding: '0 12px',
                        fontSize: 12,
                        fontWeight: 600,
                        color: isCurrentMonthSelected ? 'var(--color-muted-foreground)' : 'hsl(var(--primary))',
                        border: isCurrentMonthSelected ? '1px solid var(--color-border)' : '1px solid hsla(38, 92%, 50%, 0.4)',
                        background: isCurrentMonthSelected ? 'transparent' : 'hsla(38, 92%, 50%, 0.1)',
                      }}
                      title="Jump to current month"
                    >
                      Today
                    </button>

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        if (visualMonth === 12) {
                          setVisualMonth(1)
                          setVisualYear(visualYear + 1)
                        } else {
                          setVisualMonth(visualMonth + 1)
                        }
                      }}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4, height: 34, padding: '0 10px' }}
                      title="Next month"
                    >
                      Next <ChevronRight size={16} />
                    </button>

                    {/* Month & Year Jump Selectors */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 4 }}>
                      <select
                        value={visualMonth}
                        onChange={(e) => setVisualMonth(Number(e.target.value))}
                        style={{
                          height: 34,
                          fontSize: 14,
                          fontWeight: 700,
                          padding: '0 10px',
                          borderRadius: 6,
                          background: 'var(--color-background)',
                          color: 'var(--color-foreground)',
                          border: '1px solid var(--color-border)',
                          cursor: 'pointer',
                        }}
                      >
                        {monthNames.map((m, idx) => (
                          <option key={m} value={idx + 1}>{m}</option>
                        ))}
                      </select>

                      <select
                        value={visualYear}
                        onChange={(e) => setVisualYear(Number(e.target.value))}
                        style={{
                          height: 34,
                          fontSize: 14,
                          fontWeight: 700,
                          padding: '0 10px',
                          borderRadius: 6,
                          background: 'var(--color-background)',
                          color: 'var(--color-foreground)',
                          border: '1px solid var(--color-border)',
                          cursor: 'pointer',
                        }}
                      >
                        {[2024, 2025, 2026, 2027, 2028, 2029, 2030].map((y) => (
                          <option key={y} value={y}>{y}</option>
                        ))}
                      </select>
                    </div>

                    {/* Month Stat Summary Badges */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 8 }}>
                      <span style={{
                        fontSize: 12,
                        fontWeight: 600,
                        padding: '4px 10px',
                        borderRadius: 20,
                        background: 'hsla(38, 92%, 50%, 0.14)',
                        color: '#fbbf24',
                        border: '1px solid hsla(38, 92%, 50%, 0.35)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                      }}>
                        🎉 {totalHolidaysInMonth} {totalHolidaysInMonth === 1 ? 'Holiday' : 'Holidays'}
                      </span>
                      <span style={{
                        fontSize: 12,
                        fontWeight: 600,
                        padding: '4px 10px',
                        borderRadius: 20,
                        background: 'hsla(217, 91%, 60%, 0.14)',
                        color: '#60a5fa',
                        border: '1px solid hsla(217, 91%, 60%, 0.35)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                      }}>
                        👥 {totalLeavesInMonth} {totalLeavesInMonth === 1 ? 'Staff Leave' : 'Staff Leaves'}
                      </span>
                    </div>
                  </div>

                  {/* Right: Legend */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, flexWrap: 'wrap' }}>
                    <div style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '5px 10px',
                      borderRadius: 6,
                      background: 'hsla(38, 92%, 50%, 0.16)',
                      color: '#fbbf24',
                      border: '1px solid hsla(38, 92%, 50%, 0.4)',
                      fontWeight: 600,
                    }}>
                      <span>🎉</span>
                      <span>Holiday</span>
                    </div>

                    <div style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '5px 10px',
                      borderRadius: 6,
                      background: 'hsla(217, 91%, 60%, 0.16)',
                      color: '#93c5fd',
                      border: '1px solid hsla(217, 91%, 60%, 0.4)',
                      fontWeight: 600,
                    }}>
                      <span>👤</span>
                      <span>Employee Leave</span>
                    </div>

                    <div style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '5px 10px',
                      borderRadius: 6,
                      background: 'rgba(239, 68, 68, 0.14)',
                      color: '#f87171',
                      border: '1px solid rgba(239, 68, 68, 0.35)',
                      fontWeight: 600,
                    }}>
                      <span>☀️</span>
                      <span>Sunday / Off</span>
                    </div>
                  </div>
                </div>

                {/* 7-Column Calendar Card */}
                <div style={{
                  background: 'var(--color-card)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 8,
                  overflow: 'hidden',
                  boxShadow: '0 4px 20px rgba(0,0,0,0.18)'
                }}>
                  {/* Weekday Header Strip */}
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(7, 1fr)',
                    background: 'hsl(var(--muted))',
                    borderBottom: '2px solid var(--color-border)',
                    textAlign: 'center',
                  }}>
                    {[
                      { day: 'Sun', label: 'SUNDAY', isSunday: true },
                      { day: 'Mon', label: 'MONDAY' },
                      { day: 'Tue', label: 'TUESDAY' },
                      { day: 'Wed', label: 'WEDNESDAY' },
                      { day: 'Thu', label: 'THURSDAY' },
                      { day: 'Fri', label: 'FRIDAY' },
                      { day: 'Sat', label: 'SATURDAY' },
                    ].map((col, i) => (
                      <div
                        key={col.day}
                        style={{
                          padding: '12px 6px',
                          borderRight: i < 6 ? '1px solid var(--color-border)' : 'none',
                          background: col.isSunday ? 'rgba(239, 68, 68, 0.08)' : 'transparent',
                        }}
                      >
                        <div style={{
                          fontSize: 12,
                          fontWeight: 700,
                          letterSpacing: '0.06em',
                          color: col.isSunday ? '#ef4444' : 'var(--color-foreground)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                        }}>
                          <span>{col.label}</span>
                          {col.isSunday && (
                            <span style={{
                              fontSize: 9.5,
                              fontWeight: 800,
                              padding: '1px 5px',
                              borderRadius: 3,
                              background: 'rgba(239, 68, 68, 0.2)',
                              color: '#fca5a5',
                            }}>
                              OFF
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Days Grid: 1px border grid */}
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(7, 1fr)',
                    background: 'var(--color-border)',
                    gap: '1px',
                  }}>
                    {(() => {
                      const daysInMonth = new Date(visualYear, visualMonth, 0).getDate()
                      const firstDayOffset = new Date(visualYear, visualMonth - 1, 1).getDay()
                      const prevMonthDays = new Date(visualYear, visualMonth - 1, 0).getDate()
                      const cells = []

                      // 1. Preceding month trailing days
                      for (let i = 0; i < firstDayOffset; i++) {
                        const prevDate = prevMonthDays - firstDayOffset + 1 + i
                        cells.push(
                          <div
                            key={`prev-${prevDate}`}
                            onClick={() => {
                              if (visualMonth === 1) {
                                setVisualMonth(12)
                                setVisualYear(visualYear - 1)
                              } else {
                                setVisualMonth(visualMonth - 1)
                              }
                            }}
                            style={{
                              minHeight: 105,
                              background: 'rgba(0, 0, 0, 0.28)',
                              opacity: 0.38,
                              padding: '8px 8px',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 4,
                              cursor: 'pointer',
                            }}
                            title="Click to view previous month"
                          >
                            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>
                              {prevDate}
                            </span>
                          </div>
                        )
                      }

                      // 2. Current month days
                      for (let d = 1; d <= daysInMonth; d++) {
                        const dayStr = `${visualYear}-${String(visualMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`
                        const dateObj = new Date(visualYear, visualMonth - 1, d)
                        const dayOfWeek = dateObj.getDay()
                        const isSunday = dayOfWeek === 0
                        const isToday = dayStr === new Date().toISOString().slice(0, 10)

                        const dayHolidays = visualCalendarData?.holidays?.filter((h: any) => h.date.slice(0, 10) === dayStr) || []
                        const dayLeaves = visualCalendarData?.leaves?.filter((l: any) => l.startDate.slice(0, 10) <= dayStr && l.endDate.slice(0, 10) >= dayStr) || []
                        const totalEvents = dayHolidays.length + dayLeaves.length

                        cells.push(
                          <div
                            key={`day-${d}`}
                            onClick={() => {
                              setSelectedCalendarDay({
                                dateStr,
                                date: dateObj,
                                isSunday,
                                isToday,
                                holidays: dayHolidays,
                                leaves: dayLeaves,
                              })
                            }}
                            style={{
                              minHeight: 110,
                              background: isToday
                                ? 'color-mix(in srgb, hsl(var(--primary)) 9%, var(--color-card))'
                                : isSunday
                                ? 'color-mix(in srgb, hsl(0 75% 60% / 5%), var(--color-card))'
                                : 'var(--color-card)',
                              boxShadow: isToday ? 'inset 0 0 0 2px hsl(var(--primary))' : undefined,
                              padding: '8px 8px',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 5,
                              cursor: 'pointer',
                              transition: 'background 0.15s ease, transform 0.1s ease',
                              position: 'relative',
                            }}
                            title={`Click to view day details for ${dayStr}`}
                          >
                            {/* Top row of cell: date number + event indicator / off pill */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              {isToday ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                                  <span style={{
                                    fontSize: 13,
                                    fontWeight: 800,
                                    width: 24,
                                    height: 24,
                                    borderRadius: '50%',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    background: 'hsl(var(--primary))',
                                    color: '#000',
                                    boxShadow: '0 0 8px hsla(38, 92%, 50%, 0.45)',
                                  }}>
                                    {d}
                                  </span>
                                  <span style={{
                                    fontSize: 9.5,
                                    fontWeight: 700,
                                    padding: '1px 5px',
                                    borderRadius: 3,
                                    background: 'hsla(38, 92%, 50%, 0.2)',
                                    color: 'hsl(var(--primary))',
                                    letterSpacing: '0.04em',
                                  }}>
                                    TODAY
                                  </span>
                                </div>
                              ) : (
                                <span style={{
                                  fontSize: 14,
                                  fontWeight: 700,
                                  color: isSunday ? '#f87171' : 'var(--color-foreground)',
                                }}>
                                  {d}
                                </span>
                              )}

                              {isSunday ? (
                                <span style={{
                                  fontSize: 10,
                                  fontWeight: 700,
                                  padding: '1px 5px',
                                  borderRadius: 3,
                                  background: 'rgba(239, 68, 68, 0.15)',
                                  color: '#fca5a5',
                                  border: '1px solid rgba(239, 68, 68, 0.3)',
                                }}>
                                  OFF
                                </span>
                              ) : totalEvents > 0 ? (
                                <span style={{
                                  fontSize: 10,
                                  fontWeight: 600,
                                  padding: '1px 5px',
                                  borderRadius: 10,
                                  background: 'var(--color-background)',
                                  color: 'var(--color-muted-foreground)',
                                  border: '1px solid var(--color-border)',
                                }}>
                                  {totalEvents} {totalEvents === 1 ? 'event' : 'events'}
                                </span>
                              ) : null}
                            </div>

                            {/* Holidays (Amber / Gold) */}
                            {dayHolidays.map((h: any) => (
                              <div
                                key={h.id}
                                style={{
                                  fontSize: 11,
                                  fontWeight: 600,
                                  padding: '3px 6px',
                                  borderRadius: 4,
                                  background: 'hsla(38, 92%, 50%, 0.18)',
                                  color: '#fbbf24',
                                  border: '1px solid hsla(38, 92%, 50%, 0.4)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 4,
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  boxShadow: '0 1px 3px rgba(0,0,0,0.15)',
                                }}
                                title={`${h.name} (${h.type})`}
                              >
                                <span>🎉</span>
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{h.name}</span>
                              </div>
                            ))}

                            {/* Leaves (Blue) */}
                            {dayLeaves.slice(0, 3).map((l: any) => (
                              <div
                                key={l.id}
                                style={{
                                  fontSize: 11,
                                  fontWeight: 600,
                                  padding: '3px 6px',
                                  borderRadius: 4,
                                  background: 'hsla(217, 91%, 60%, 0.18)',
                                  color: '#93c5fd',
                                  border: '1px solid hsla(217, 91%, 60%, 0.4)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 4,
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  boxShadow: '0 1px 3px rgba(0,0,0,0.15)',
                                }}
                                title={`${l.employeeName} — ${l.leaveType}${l.isHalfDay ? ' (Half Day)' : ''}`}
                              >
                                <span>👤</span>
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {l.employeeName.split(' ')[0]} ({l.leaveType.slice(0, 3)}){l.isHalfDay ? ' ½' : ''}
                                </span>
                              </div>
                            ))}

                            {dayLeaves.length > 3 && (
                              <div style={{
                                fontSize: 10,
                                fontWeight: 600,
                                color: '#60a5fa',
                                padding: '1px 4px',
                              }}>
                                +{dayLeaves.length - 3} more...
                              </div>
                            )}
                          </div>
                        )
                      }

                      // 3. Next month leading days
                      const totalCellsSoFar = firstDayOffset + daysInMonth
                      const remainder = totalCellsSoFar % 7
                      const nextMonthDaysNeeded = remainder === 0 ? 0 : 7 - remainder

                      for (let nd = 1; nd <= nextMonthDaysNeeded; nd++) {
                        cells.push(
                          <div
                            key={`next-${nd}`}
                            onClick={() => {
                              if (visualMonth === 12) {
                                setVisualMonth(1)
                                setVisualYear(visualYear + 1)
                              } else {
                                setVisualMonth(visualMonth + 1)
                              }
                            }}
                            style={{
                              minHeight: 105,
                              background: 'rgba(0, 0, 0, 0.28)',
                              opacity: 0.38,
                              padding: '8px 8px',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 4,
                              cursor: 'pointer',
                            }}
                            title="Click to view next month"
                          >
                            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>
                              {nd}
                            </span>
                          </div>
                        )
                      }

                      return cells
                    })()}
                  </div>
                </div>
              </div>
            )
          })()}
        </div>
      )}

      {/* ─── TAB 7: PAYROLL (INDUSTRIAL MANUFACTURING & JEWELLERY ERP) ─── */}
      {activeTab === 'payroll' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Sub-view Navigation Bar */}
          <div style={{ display: 'flex', gap: 8, borderBottom: '1px solid var(--color-border)', paddingBottom: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              className={`btn btn-sm ${payrollSubView === 'register' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setPayrollSubView('register')}
            >
              <CreditCard size={14} /> Payroll Register & Processing
            </button>
            <button
              className={`btn btn-sm ${payrollSubView === 'structures' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setPayrollSubView('structures')}
            >
              <Award size={14} /> Salary Structures ({salaryStructures.length})
            </button>
            <button
              className={`btn btn-sm ${payrollSubView === 'config' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setPayrollSubView('config')}
            >
              <Settings size={14} /> Statutory Configuration
            </button>
            <button
              className={`btn btn-sm ${payrollSubView === 'reports' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setPayrollSubView('reports')}
            >
              <FileSpreadsheet size={14} /> Analytical Reports (13)
            </button>
          </div>

          {/* Period Header, Status Indicators & Actions Toolbar */}
          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              {/* Period Selectors & Status */}
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Month:</label>
                  <select
                    value={payrollMonth}
                    onChange={(e) => setPayrollMonth(Number(e.target.value))}
                    style={{ padding: '6px 10px', fontSize: 13, border: '1px solid var(--color-border)', borderRadius: 6, background: 'var(--color-background)', color: 'var(--color-foreground)' }}
                  >
                    {[...Array(12)].map((_, i) => (
                      <option key={i + 1} value={i + 1}>Month {i + 1} ({new Date(2026, i, 1).toLocaleString('en-US', { month: 'short' })})</option>
                    ))}
                  </select>
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Year:</label>
                  <select
                    value={payrollYear}
                    onChange={(e) => setPayrollYear(Number(e.target.value))}
                    style={{ padding: '6px 10px', fontSize: 13, border: '1px solid var(--color-border)', borderRadius: 6, background: 'var(--color-background)', color: 'var(--color-foreground)' }}
                  >
                    {[2025, 2026, 2027].map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>

                {/* Status Badges */}
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <span style={badgeStyle(currentPeriod?.status || 'NO_PERIOD')}>
                    {currentPeriod ? `Period: ${currentPeriod.status}` : 'No Period Generated'}
                  </span>
                  {currentPeriod && (
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        padding: '2px 8px',
                        borderRadius: 4,
                        background: currentPeriod.accountingPosted ? 'hsla(142, 60%, 45%, 0.18)' : 'hsla(38, 90%, 50%, 0.18)',
                        color: currentPeriod.accountingPosted ? 'hsl(142, 70%, 65%)' : 'hsl(var(--primary))',
                        border: currentPeriod.accountingPosted ? '1px solid hsla(142, 60%, 45%, 0.35)' : '1px solid hsla(38, 90%, 50%, 0.35)',
                      }}
                    >
                      {currentPeriod.accountingPosted ? 'Accrual Journal Posted' : 'Accrual Pending'}
                    </span>
                  )}
                </div>
              </div>

              {/* Action Buttons Toolbar */}
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={handleProcessMonthlyBatch}
                  disabled={processIndustrialMutation.isPending || currentPeriod?.status === 'LOCKED' || currentPeriod?.status === 'PAID'}
                  title="Run monthly calculation engine across all active employees"
                >
                  {processIndustrialMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                  Process Monthly Payroll
                </button>

                {currentPeriod && (currentPeriod.status === 'PROCESSED' || currentPeriod.status === 'UNDER_REVIEW') && (
                  <>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={handleReviewPeriod}
                      disabled={reviewPeriodMutation.isPending}
                      title="Run exception diagnostics and flag anomalies"
                    >
                      <AlertTriangle size={14} /> Review Exceptions
                    </button>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={handleApprovePeriod}
                      disabled={approvePeriodMutation.isPending}
                      style={{ background: 'hsl(142, 65%, 38%)', borderColor: 'hsl(142, 65%, 38%)', color: '#fff' }}
                      title="Approve period and post balanced double-entry accrual journal"
                    >
                      <CheckSquare size={14} /> Approve & Post Accrual
                    </button>
                  </>
                )}

                {currentPeriod && currentPeriod.status === 'APPROVED' && (
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={handleLockPeriod}
                    disabled={lockPeriodMutation.isPending}
                    title="Lock period to prevent modifications"
                  >
                    <Lock size={14} /> Lock Period
                  </button>
                )}

                {currentPeriod && currentPeriod.status === 'LOCKED' && (
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => setModalType('reopenPeriod')}
                    title="Reopen locked period with mandatory audit reason"
                  >
                    <Unlock size={14} /> Reopen Period
                  </button>
                )}

                {currentPeriod && (currentPeriod.status === 'APPROVED' || currentPeriod.status === 'LOCKED') && (
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={handleBulkDisbursement}
                    disabled={recordBulkPaymentMutation.isPending}
                    title="Record bulk salary disbursement and post disbursement journal"
                  >
                    <CreditCard size={14} /> Disburse / Pay All
                  </button>
                )}

                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => { setSelectedStructureEmployeeId(''); setModalType('salaryStructure'); }}
                >
                  <Plus size={14} /> Set Salary Structure
                </button>
              </div>
            </div>

            {/* Exceptions Alert Banner (if any) */}
            {periodExceptions.length > 0 && (
              <div style={{ background: 'hsla(0, 75%, 50%, 0.12)', border: '1px solid hsla(0, 75%, 50%, 0.35)', borderRadius: 6, padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'hsl(0, 85%, 72%)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <ShieldAlert size={16} />
                  {periodExceptions.length} Payroll Exception{periodExceptions.length > 1 ? 's' : ''} Flagged For Review
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 6, fontSize: 12 }}>
                  {periodExceptions.slice(0, 4).map((ex: any, idx: number) => (
                    <div key={idx} style={{ background: 'var(--color-card)', padding: '6px 10px', borderRadius: 4, border: '1px solid var(--color-border)' }}>
                      <strong>{ex.employeeName || ex.employeeId}:</strong> {ex.message}
                    </div>
                  ))}
                  {periodExceptions.length > 4 && (
                    <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', alignSelf: 'center' }}>
                      + {periodExceptions.length - 4} more exceptions (see Reports)
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* KPI Summary Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
              <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '10px 14px' }}>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Gross Earnings</div>
                <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>{fmtCurrency(totalPayrollGross)}</div>
                <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Base + Allowances + OT + Incentives</div>
              </div>
              <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '10px 14px' }}>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Total Deductions</div>
                <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4, color: 'hsl(0, 75%, 65%)' }}>{fmtCurrency(totalPayrollDeductions)}</div>
                <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 2 }}>PF + ESI + PT + TDS + LOP</div>
              </div>
              <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '10px 14px' }}>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Net Salary Payable</div>
                <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4, color: 'hsl(142, 70%, 65%)' }}>{fmtCurrency(totalPayrollNet)}</div>
                <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Net take-home liability</div>
              </div>
              <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '10px 14px' }}>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Total Employer CTC</div>
                <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4, color: 'hsl(var(--primary))' }}>{fmtCurrency(totalPayrollEmployerCost)}</div>
                <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Gross + Employer PF/ESI (15.25%)</div>
              </div>
              <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '10px 14px' }}>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Employees Processed</div>
                <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>{payrollRecords.length} / {employees.length}</div>
                <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Active company workforce</div>
              </div>
            </div>
          </div>

          {/* ─── SUB-VIEW 1: REGISTER & PROCESSING ───────────────────────── */}
          {payrollSubView === 'register' && (
            <StickyTableContainer
              maxHeight="calc(100vh - 300px)"
              scrollbarLabel="Payroll Register horizontal scrollbar"
              style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6 }}
            >
              <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12 }}>
                <thead>
                  <tr>
                    <th style={TH}>EMPLOYEE & DESIGNATION</th>
                    <th style={TH}>DAYS & OT</th>
                    <th style={TH}>BASIC PAY</th>
                    <th style={TH}>ALLOWANCES</th>
                    <th style={TH}>OT & INCENTIVES</th>
                    <th style={TH}>GROSS SALARY</th>
                    <th style={TH}>DEDUCTIONS (PF/ESI/PT/TAX)</th>
                    <th style={TH}>NET SALARY</th>
                    <th style={TH}>EMPLOYER CTC</th>
                    <th style={TH}>PAYMENT STATUS</th>
                    <th style={TH}>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {isPayrollLoading ? (
                    <tr>
                      <td colSpan={11} style={{ padding: 28, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                        <Loader2 size={20} className="animate-spin" style={{ margin: '0 auto 8px' }} />
                        Loading payroll records...
                      </td>
                    </tr>
                  ) : payrollRecords.length === 0 ? (
                    <tr>
                      <td colSpan={11} style={{ padding: 28, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                        No payroll processed for Month {payrollMonth}/{payrollYear}. Click <strong>"Process Monthly Payroll"</strong> to run calculation engine.
                      </td>
                    </tr>
                  ) : (
                    payrollRecords.map((pay: any) => {
                      const otAndInc = Number(pay.overtimePay || 0) + Number(pay.incentives || 0)
                      return (
                        <tr key={pay.id}>
                          <td style={{ ...TD, fontWeight: 600 }}>
                            <div>{pay.employee?.name ?? pay.employeeId}</div>
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 400 }}>
                              {pay.employee?.department?.name ?? 'General'} · {pay.employee?.designation?.name || pay.employee?.designation?.title || 'Staff'}
                            </div>
                          </td>
                          <td style={TD}>
                            <div>P: <strong>{pay.presentDays ?? '—'}</strong> | LOP: <strong style={{ color: Number(pay.unpaidLeaveDays ?? pay.lopDays ?? 0) > 0 ? 'hsl(0, 75%, 65%)' : 'inherit' }}>{pay.unpaidLeaveDays ?? pay.lopDays ?? 0}</strong></div>
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>OT: {pay.overtimeHours ?? 0} hrs</div>
                          </td>
                          <td style={TD}>{fmtCurrency(pay.basicSalary)}</td>
                          <td style={TD}>{fmtCurrency(pay.allowances)}</td>
                          <td style={TD}>{fmtCurrency(otAndInc)}</td>
                          <td style={{ ...TD, fontWeight: 600 }}>{fmtCurrency(pay.grossSalary)}</td>
                          <td style={{ ...TD, color: 'hsl(0, 75%, 65%)' }}>
                            <div>{fmtCurrency(pay.totalDeductions)}</div>
                            <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>
                              PF: {fmtCurrency(pay.pfDeduction)} · ESI: {fmtCurrency(pay.esiDeduction)}
                            </div>
                          </td>
                          <td style={{ ...TD, fontWeight: 700, color: 'hsl(142, 70%, 65%)', fontSize: 13 }}>
                            {fmtCurrency(pay.netSalary)}
                          </td>
                          <td style={{ ...TD, fontSize: 11, color: 'hsl(var(--primary))' }}>
                            {fmtCurrency(pay.totalEmployerCost)}
                          </td>
                          <td style={TD}>
                            <span style={badgeStyle(pay.paymentStatus || 'UNPAID')}>
                              {pay.paymentStatus || 'UNPAID'}
                            </span>
                          </td>
                          <td style={TD}>
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button
                                className="btn btn-secondary btn-xs"
                                style={{ padding: '3px 8px', fontSize: 11 }}
                                onClick={() => { setSelectedPayslipId(pay.id); setModalType('payslip'); }}
                                title="View and print official payslip"
                              >
                                <Eye size={12} /> Payslip
                              </button>
                              {pay.paymentStatus !== 'PAID' && (
                                <button
                                  className="btn btn-primary btn-xs"
                                  style={{ padding: '3px 8px', fontSize: 11 }}
                                  onClick={() => { setSelectedPaymentRecord(pay); setModalType('salaryPayment'); }}
                                  title="Record salary payment"
                                >
                                  Pay
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </StickyTableContainer>
          )}

          {/* ─── SUB-VIEW 2: SALARY STRUCTURES ────────────────────────────── */}
          {payrollSubView === 'structures' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ fontSize: 14, fontWeight: 600, margin: 0 }}>Active Employee Salary Structures</h3>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => { setSelectedStructureEmployeeId(''); setModalType('salaryStructure'); }}
                >
                  <Plus size={14} /> Add / Update Salary Structure
                </button>
              </div>

              <StickyTableContainer
                maxHeight="calc(100vh - 280px)"
                scrollbarLabel="Salary Structures horizontal scrollbar"
                style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6 }}
              >
                <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12 }}>
                  <thead>
                    <tr>
                      <th style={TH}>EMPLOYEE</th>
                      <th style={TH}>EFFECTIVE FROM</th>
                      <th style={TH}>BASIC SALARY</th>
                      <th style={TH}>FIXED ALLOWANCES</th>
                      <th style={TH}>OVERTIME RULE</th>
                      <th style={TH}>INCENTIVES</th>
                      <th style={TH}>STATUTORY (PF / ESI / PT)</th>
                      <th style={TH}>MONTHLY TDS</th>
                      <th style={TH}>ACTION</th>
                    </tr>
                  </thead>
                  <tbody>
                    {salaryStructures.length === 0 ? (
                      <tr>
                        <td colSpan={9} style={{ padding: 28, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                          No salary structures configured yet. Click "Add / Update Salary Structure" to assign CTC components.
                        </td>
                      </tr>
                    ) : (
                      salaryStructures.map((st: any) => {
                        const totalAllowances = Number(st.hra || 0) + Number(st.conveyance || 0) + Number(st.specialAllowance || 0) + Number(st.otherAllowances || 0)
                        const totalIncentives = Number(st.productionIncentive || 0) + Number(st.salesIncentive || 0) + Number(st.pieceWorkLabour || 0) + Number(st.attendanceIncentive || 0)
                        return (
                          <tr key={st.id}>
                            <td style={{ ...TD, fontWeight: 600 }}>
                              <div>{st.employee?.name ?? st.employeeId}</div>
                              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 400 }}>{st.employee?.email}</div>
                            </td>
                            <td style={TD}>{st.effectiveFrom ? new Date(st.effectiveFrom).toLocaleDateString() : '—'}</td>
                            <td style={{ ...TD, fontWeight: 600 }}>{fmtCurrency(st.basicSalary)}</td>
                            <td style={TD}>
                              <div>{fmtCurrency(totalAllowances)}</div>
                              <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>
                                HRA: {fmtCurrency(st.hra)} · Conv: {fmtCurrency(st.conveyance)}
                              </div>
                            </td>
                            <td style={TD}>
                              {st.overtimeApplicable ? (
                                <div>
                                  <span style={{ color: 'hsl(142, 70%, 65%)' }}>Applicable</span>
                                  <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>{st.overtimeRateBasis} @ {fmtCurrency(st.overtimeHourlyRate)}/h</div>
                                </div>
                              ) : (
                                <span style={{ color: 'var(--color-muted-foreground)' }}>Exempt</span>
                              )}
                            </td>
                            <td style={TD}>{fmtCurrency(totalIncentives)}</td>
                            <td style={TD}>
                              <div style={{ display: 'flex', gap: 4, fontSize: 11 }}>
                                <span style={{ color: st.pfApplicable ? 'hsl(142, 70%, 65%)' : 'var(--color-muted-foreground)' }}>PF: {st.pfApplicable ? 'Yes' : 'No'}</span> |
                                <span style={{ color: st.esiApplicable ? 'hsl(142, 70%, 65%)' : 'var(--color-muted-foreground)' }}>ESI: {st.esiApplicable ? 'Yes' : 'No'}</span> |
                                <span style={{ color: st.ptApplicable ? 'hsl(142, 70%, 65%)' : 'var(--color-muted-foreground)' }}>PT: {st.ptApplicable ? 'Yes' : 'No'}</span>
                              </div>
                            </td>
                            <td style={TD}>{fmtCurrency(st.tdsMonthly)}</td>
                            <td style={TD}>
                              <button
                                className="btn btn-secondary btn-xs"
                                style={{ padding: '3px 8px', fontSize: 11 }}
                                onClick={() => {
                                  setSelectedStructureEmployeeId(st.employeeId);
                                  setModalType('salaryStructure');
                                }}
                              >
                                Edit
                              </button>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </StickyTableContainer>
            </div>
          )}

          {/* ─── SUB-VIEW 3: STATUTORY CONFIGURATION ──────────────────────── */}
          {payrollSubView === 'config' && (
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 20 }}>
              <div style={{ marginBottom: 16, borderBottom: '1px solid var(--color-border)', paddingBottom: 10 }}>
                <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>Company Statutory & Work Rules Configuration</h3>
                <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '4px 0 0' }}>
                  Configure company-wide PF, ESI, Professional Tax, work calendar, and overtime calculation rules.
                </p>
              </div>

              <form onSubmit={handleUpdatePayrollConfig} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* PF Section */}
                <div style={{ border: '1px solid var(--color-border)', borderRadius: 6, padding: 14 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'hsl(var(--primary))', marginBottom: 10 }}>
                    Employees' Provident Fund (EPF) Rules
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600 }}>Employee PF Contribution (%)</label>
                      <input name="pfEmployeePercent" type="number" step="0.01" defaultValue={Number(payrollConfig?.pfEmployeePercent ?? 12)} className="input" style={{ width: '100%' }} />
                      <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Statutory standard: 12%</div>
                    </div>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600 }}>Employer PF Contribution (%)</label>
                      <input name="pfEmployerPercent" type="number" step="0.01" defaultValue={Number(payrollConfig?.pfEmployerPercent ?? 12)} className="input" style={{ width: '100%' }} />
                      <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Statutory standard: 12% (CTC)</div>
                    </div>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600 }}>PF Statutory Wage Limit (₹)</label>
                      <input name="pfWageLimit" type="number" defaultValue={Number(payrollConfig?.pfWageLimit ?? 15000)} className="input" style={{ width: '100%' }} />
                      <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Standard statutory cap: ₹15,000</div>
                    </div>
                  </div>
                </div>

                {/* ESI Section */}
                <div style={{ border: '1px solid var(--color-border)', borderRadius: 6, padding: 14 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'hsl(var(--primary))', marginBottom: 10 }}>
                    Employees' State Insurance (ESI) Rules
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600 }}>Employee ESI Contribution (%)</label>
                      <input name="esiEmployeePercent" type="number" step="0.01" defaultValue={Number(payrollConfig?.esiEmployeePercent ?? 0.75)} className="input" style={{ width: '100%' }} />
                      <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Statutory standard: 0.75%</div>
                    </div>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600 }}>Employer ESI Contribution (%)</label>
                      <input name="esiEmployerPercent" type="number" step="0.01" defaultValue={Number(payrollConfig?.esiEmployerPercent ?? 3.25)} className="input" style={{ width: '100%' }} />
                      <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Statutory standard: 3.25% (CTC)</div>
                    </div>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600 }}>ESI Gross Wage Ceiling (₹)</label>
                      <input name="esiWageLimit" type="number" defaultValue={Number(payrollConfig?.esiWageLimit ?? 21000)} className="input" style={{ width: '100%' }} />
                      <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Standard wage ceiling: ₹21,000</div>
                    </div>
                  </div>
                </div>

                {/* Work Rules Section */}
                <div style={{ border: '1px solid var(--color-border)', borderRadius: 6, padding: 14 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'hsl(var(--primary))', marginBottom: 10 }}>
                    Work Calendar & Overtime Rules
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600 }}>Standard Monthly Days</label>
                      <input name="standardMonthlyDays" type="number" defaultValue={Number(payrollConfig?.standardMonthlyDays ?? 30)} className="input" style={{ width: '100%' }} />
                    </div>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600 }}>Days Calculation Basis</label>
                      <select name="daysCalculationBasis" defaultValue={payrollConfig?.daysCalculationBasis || 'CALENDAR_DAYS'} className="input" style={{ width: '100%' }}>
                        <option value="CALENDAR_DAYS">Actual Month Calendar Days (28-31)</option>
                        <option value="FIXED_30">Fixed 30 Days Basis</option>
                        <option value="EXCLUDE_WEEKENDS">Exclude Weekends</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600 }}>Overtime Rate Multiplier</label>
                      <input name="overtimeMultiplier" type="number" step="0.1" defaultValue={Number(payrollConfig?.overtimeMultiplier ?? 1.5)} className="input" style={{ width: '100%' }} />
                      <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Factories Act standard: 1.5x - 2.0x</div>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
                  <button type="submit" className="btn btn-primary" disabled={updateConfigMutation.isPending}>
                    {updateConfigMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle size={14} />}
                    Save Statutory Configuration
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* ─── SUB-VIEW 4: ANALYTICAL REPORTS (13 INDUSTRIAL REPORTS) ─── */}
          {payrollSubView === 'reports' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Select Report:</label>
                  <select
                    value={selectedPayrollReport}
                    onChange={(e) => setSelectedPayrollReport(e.target.value)}
                    style={{ padding: '6px 12px', fontSize: 13, border: '1px solid var(--color-border)', borderRadius: 6, background: 'var(--color-background)', color: 'var(--color-foreground)', minWidth: 280 }}
                  >
                    <option value="SUMMARY">1. Executive Payroll Summary</option>
                    <option value="SALARY_REGISTER">2. Comprehensive Salary Register</option>
                    <option value="EARNINGS_BREAKDOWN">3. Gross Earnings Breakdown</option>
                    <option value="DEDUCTIONS_BREAKDOWN">4. Deductions Breakdown</option>
                    <option value="OVERTIME">5. Overtime Hours & Wage Register</option>
                    <option value="INCENTIVES">6. Incentives & Piece-Work Register</option>
                    <option value="LOP">7. Loss of Pay (LOP) & Unpaid Absence</option>
                    <option value="VARIANCE">8. Month-on-Month Variance</option>
                    <option value="DEPARTMENT_COST">9. Departmental Cost Allocation</option>
                    <option value="BRANCH_COST">10. Branch Cost Allocation</option>
                    <option value="STATUTORY_COMPLIANCE">11. Statutory Compliance (PF/ESI/PT/TDS)</option>
                    <option value="BANK_REGISTER">12. Bank Disbursement Register</option>
                    <option value="AUDIT_TRAIL">13. Period Modification Audit Trail</option>
                  </select>
                </div>

                <button className="btn btn-secondary btn-sm" onClick={() => window.print()}>
                  <Printer size={14} /> Print / Export Report
                </button>
              </div>

              <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 18 }}>
                <h3 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 12px' }}>
                  {selectedPayrollReport.replace(/_/g, ' ')} REPORT — {payrollMonth}/{payrollYear}
                </h3>

                {isPayrollReportLoading ? (
                  <div style={{ padding: 32, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                    <Loader2 size={24} className="animate-spin" style={{ margin: '0 auto 8px' }} />
                    Generating analytical report from PostgreSQL database...
                  </div>
                ) : !payrollReportContent ? (
                  <div style={{ padding: 24, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                    No report data available for this period. Ensure monthly payroll has been processed.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    {/* 1. SUMMARY */}
                    {selectedPayrollReport === 'SUMMARY' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                          <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '12px 14px' }}>
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Period Status</div>
                            <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>
                              <span style={badgeStyle(payrollReportContent.status)}>{payrollReportContent.status}</span>
                            </div>
                            <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 2 }}>{payrollReportContent.periodName}</div>
                          </div>
                          <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '12px 14px' }}>
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Total Workforce</div>
                            <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>{payrollReportContent.totalEmployees} Employees</div>
                            <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Processed in batch</div>
                          </div>
                          <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '12px 14px' }}>
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Gross Pay</div>
                            <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>{fmtCurrency(payrollReportContent.totalGrossPay)}</div>
                            <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Base + OT + Allowances + Inc</div>
                          </div>
                          <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '12px 14px' }}>
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Total Deductions</div>
                            <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4, color: 'hsl(0, 75%, 65%)' }}>{fmtCurrency(payrollReportContent.totalDeductions)}</div>
                            <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 2 }}>PF + ESI + PT + TDS + LOP</div>
                          </div>
                          <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '12px 14px' }}>
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Net Salaries Payable</div>
                            <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4, color: 'hsl(142, 70%, 65%)' }}>{fmtCurrency(payrollReportContent.totalNetSalary)}</div>
                            <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Total disbursement liability</div>
                          </div>
                          <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '12px 14px' }}>
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Total Employer CTC</div>
                            <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4, color: 'hsl(var(--primary))' }}>{fmtCurrency(payrollReportContent.totalEmployerCost)}</div>
                            <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Gross + Employer PF/ESI</div>
                          </div>
                        </div>

                        <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 14 }}>
                          <h4 style={{ fontSize: 13, fontWeight: 600, margin: '0 0 10px' }}>Accounting Journal Status</h4>
                          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                            <span style={{
                              fontSize: 12,
                              fontWeight: 600,
                              padding: '4px 10px',
                              borderRadius: 4,
                              background: payrollReportContent.accountingPosted ? 'hsla(142, 60%, 45%, 0.18)' : 'hsla(38, 90%, 50%, 0.18)',
                              color: payrollReportContent.accountingPosted ? 'hsl(142, 70%, 65%)' : 'hsl(var(--primary))',
                            }}>
                              {payrollReportContent.accountingPosted ? 'Accrual Journal Posted (Balanced)' : 'Accrual Journal Pending Approval'}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 2. SALARY_REGISTER */}
                    {selectedPayrollReport === 'SALARY_REGISTER' && Array.isArray(payrollReportContent) && (
                      <StickyTableContainer
                        maxHeight="calc(100vh - 320px)"
                        scrollbarLabel="Salary Register Report horizontal scrollbar"
                        style={{ border: 'none', borderRadius: 0, background: 'transparent' }}
                      >
                        <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12 }}>
                          <thead>
                            <tr>
                              <th style={TH}>EMPLOYEE & DESIGNATION</th>
                              <th style={TH}>DAYS (P/LOP)</th>
                              <th style={TH}>BASIC</th>
                              <th style={TH}>ALLOWANCES</th>
                              <th style={TH}>OT & INCENTIVES</th>
                              <th style={TH}>GROSS</th>
                              <th style={TH}>DEDUCTIONS (PF/ESI/PT/TAX)</th>
                              <th style={TH}>NET SALARY</th>
                              <th style={TH}>STATUS</th>
                            </tr>
                          </thead>
                          <tbody>
                            {payrollReportContent.map((r: any, idx: number) => (
                              <tr key={idx}>
                                <td style={{ ...TD, fontWeight: 600 }}>
                                  <div>{r.employeeName || r.employeeId}</div>
                                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 400 }}>{r.department} · {r.designation}</div>
                                </td>
                                <td style={TD}>P: {r.presentDays} | LOP: {r.lopDays || 0}</td>
                                <td style={TD}>{fmtCurrency(r.basicSalary)}</td>
                                <td style={TD}>{fmtCurrency(r.allowances)}</td>
                                <td style={TD}>{fmtCurrency(Number(r.overtimePay || 0) + Number(r.incentives || 0))}</td>
                                <td style={{ ...TD, fontWeight: 600 }}>{fmtCurrency(r.grossSalary)}</td>
                                <td style={{ ...TD, color: 'hsl(0, 75%, 65%)' }}>{fmtCurrency(r.totalDeductions)}</td>
                                <td style={{ ...TD, fontWeight: 700, color: 'hsl(142, 70%, 65%)' }}>{fmtCurrency(r.netSalary)}</td>
                                <td style={TD}><span style={badgeStyle(r.paymentStatus || 'UNPAID')}>{r.paymentStatus || 'UNPAID'}</span></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </StickyTableContainer>
                    )}

                    {/* 3. EARNINGS_BREAKDOWN */}
                    {selectedPayrollReport === 'EARNINGS_BREAKDOWN' && !Array.isArray(payrollReportContent) && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <StickyTableContainer
                          maxHeight="calc(100vh - 280px)"
                          scrollbarLabel="Earnings Breakdown horizontal scrollbar"
                          style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6 }}
                        >
                          <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12 }}>
                            <thead>
                              <tr>
                                <th style={TH}>EARNING COMPONENT</th>
                                <th style={TH}>CLASSIFICATION</th>
                                <th style={TH}>TOTAL AMOUNT</th>
                                <th style={TH}>% OF GROSS</th>
                              </tr>
                            </thead>
                            <tbody>
                              {[
                                { name: 'Basic Salary', type: 'Fixed Core Wage', amount: payrollReportContent.basicSalary },
                                { name: 'House Rent Allowance (HRA)', type: 'Fixed Allowance', amount: payrollReportContent.hra },
                                { name: 'Conveyance Allowance', type: 'Fixed Allowance', amount: payrollReportContent.conveyance },
                                { name: 'Special Allowance', type: 'Fixed Allowance', amount: payrollReportContent.specialAllowance },
                                { name: 'Other Allowances', type: 'Supplementary', amount: payrollReportContent.otherAllowances },
                                { name: 'Overtime Pay', type: 'Variable OT Wage', amount: payrollReportContent.overtimePay },
                                { name: 'Production Incentive', type: 'Performance Bonus', amount: payrollReportContent.productionIncentive },
                                { name: 'Sales Incentive', type: 'Commission', amount: payrollReportContent.salesIncentive },
                                { name: 'Piece-work Labour (Karigar)', type: 'Artisan Making Charges', amount: payrollReportContent.pieceWorkLabour },
                                { name: 'Attendance Incentive', type: 'Punctuality Bonus', amount: payrollReportContent.attendanceIncentive },
                                { name: 'Annual / Festival Bonus', type: 'Bonus Act Provision', amount: payrollReportContent.bonus },
                                { name: 'Arrears', type: 'Retroactive Pay', amount: payrollReportContent.arrears },
                              ].filter(e => Number(e.amount || 0) > 0 || e.name === 'Basic Salary').map((row, idx) => {
                                const gross = Number(payrollReportContent.totalGross || 1)
                                const pct = ((Number(row.amount || 0) / gross) * 100).toFixed(1)
                                return (
                                  <tr key={idx}>
                                    <td style={{ ...TD, fontWeight: 600 }}>{row.name}</td>
                                    <td style={{ ...TD, color: 'var(--color-muted-foreground)' }}>{row.type}</td>
                                    <td style={{ ...TD, fontWeight: 600 }}>{fmtCurrency(row.amount)}</td>
                                    <td style={TD}>{pct}%</td>
                                  </tr>
                                )
                              })}
                              <tr style={{ fontWeight: 700, background: 'var(--color-muted)' }}>
                                <td style={TD}>TOTAL GROSS EARNINGS</td>
                                <td style={TD}>Aggregate Company Payroll</td>
                                <td style={{ ...TD, color: 'hsl(142, 70%, 65%)', fontSize: 14 }}>{fmtCurrency(payrollReportContent.totalGross)}</td>
                                <td style={TD}>100.0%</td>
                              </tr>
                            </tbody>
                          </table>
                        </StickyTableContainer>
                      </div>
                    )}

                    {/* 4. DEDUCTIONS_BREAKDOWN */}
                    {selectedPayrollReport === 'DEDUCTIONS_BREAKDOWN' && !Array.isArray(payrollReportContent) && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <StickyTableContainer
                          maxHeight="calc(100vh - 280px)"
                          scrollbarLabel="Deductions Breakdown horizontal scrollbar"
                          style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6 }}
                        >
                          <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12 }}>
                            <thead>
                              <tr>
                                <th style={TH}>DEDUCTION COMPONENT</th>
                                <th style={TH}>CATEGORY</th>
                                <th style={TH}>TOTAL DEDUCTED</th>
                                <th style={TH}>% OF DEDUCTIONS</th>
                              </tr>
                            </thead>
                            <tbody>
                              {[
                                { name: "Employees' Provident Fund (EPF)", type: 'Statutory (12%)', amount: payrollReportContent.pfDeduction },
                                { name: "Employees' State Insurance (ESI)", type: 'Statutory (0.75%)', amount: payrollReportContent.esiDeduction },
                                { name: 'Professional Tax (PT)', type: 'State Statutory', amount: payrollReportContent.ptDeduction },
                                { name: 'Tax Deducted at Source (TDS)', type: 'Income Tax Sec 192', amount: payrollReportContent.taxDeduction },
                                { name: 'Loss of Pay (LOP)', type: 'Unpaid Absence', amount: payrollReportContent.lopDeduction },
                                { name: 'Staff Salary Advances', type: 'Advance Recovery', amount: payrollReportContent.advances },
                                { name: 'Loan Recovery', type: 'Company Loan EMIs', amount: payrollReportContent.loanRecovery },
                                { name: 'Other Deductions', type: 'Miscellaneous', amount: payrollReportContent.otherDeductions },
                              ].filter(d => Number(d.amount || 0) > 0 || d.name.includes('Provident')).map((row, idx) => {
                                const tot = Number(payrollReportContent.totalDeductions || 1)
                                const pct = ((Number(row.amount || 0) / tot) * 100).toFixed(1)
                                return (
                                  <tr key={idx}>
                                    <td style={{ ...TD, fontWeight: 600 }}>{row.name}</td>
                                    <td style={{ ...TD, color: 'var(--color-muted-foreground)' }}>{row.type}</td>
                                    <td style={{ ...TD, fontWeight: 600, color: 'hsl(0, 75%, 65%)' }}>{fmtCurrency(row.amount)}</td>
                                    <td style={TD}>{pct}%</td>
                                  </tr>
                                )
                              })}
                              <tr style={{ fontWeight: 700, background: 'var(--color-muted)' }}>
                                <td style={TD}>TOTAL DEDUCTIONS</td>
                                <td style={TD}>Total Withheld from Employees</td>
                                <td style={{ ...TD, color: 'hsl(0, 75%, 65%)', fontSize: 14 }}>{fmtCurrency(payrollReportContent.totalDeductions)}</td>
                                <td style={TD}>100.0%</td>
                              </tr>
                            </tbody>
                          </table>
                        </StickyTableContainer>
                      </div>
                    )}

                    {/* 5. OVERTIME */}
                    {selectedPayrollReport === 'OVERTIME' && Array.isArray(payrollReportContent) && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        {payrollReportContent.length === 0 ? (
                          <div style={{ padding: 24, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                            No overtime hours logged for this period.
                          </div>
                        ) : (
                          <StickyTableContainer
                            maxHeight="calc(100vh - 280px)"
                            scrollbarLabel="Overtime Report horizontal scrollbar"
                            style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6 }}
                          >
                            <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12 }}>
                              <thead>
                                <tr>
                                  <th style={{ ...TH, minWidth: 200, whiteSpace: 'nowrap' }}>EMPLOYEE</th>
                                  <th style={{ ...TH, minWidth: 140, whiteSpace: 'nowrap' }}>OVERTIME HOURS</th>
                                  <th style={{ ...TH, minWidth: 180, whiteSpace: 'nowrap' }}>CALCULATED HOURLY RATE</th>
                                  <th style={{ ...TH, minWidth: 160, whiteSpace: 'nowrap' }}>TOTAL OVERTIME PAY</th>
                                </tr>
                              </thead>
                              <tbody>
                                {payrollReportContent.map((r: any, idx: number) => (
                                  <tr key={idx}>
                                    <td style={{ ...TD, fontWeight: 600 }}>{r.employeeName || r.employeeId}</td>
                                    <td style={TD}>{r.overtimeHours} hrs</td>
                                    <td style={TD}>{fmtCurrency(r.overtimeRate)}/hr</td>
                                    <td style={{ ...TD, fontWeight: 700, color: 'hsl(142, 70%, 65%)' }}>{fmtCurrency(r.overtimePay)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </StickyTableContainer>
                        )}
                      </div>
                    )}

                    {/* 6. INCENTIVES */}
                    {selectedPayrollReport === 'INCENTIVES' && Array.isArray(payrollReportContent) && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        {payrollReportContent.length === 0 ? (
                          <div style={{ padding: 24, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                            No incentives or piece-work wages logged for this period.
                          </div>
                        ) : (
                          <StickyTableContainer
                            maxHeight="calc(100vh - 280px)"
                            scrollbarLabel="Incentives Report horizontal scrollbar"
                            style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6 }}
                          >
                            <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12 }}>
                              <thead>
                                <tr>
                                  <th style={{ ...TH, minWidth: 200, whiteSpace: 'nowrap' }}>EMPLOYEE</th>
                                  <th style={{ ...TH, minWidth: 160, whiteSpace: 'nowrap' }}>PRODUCTION INCENTIVE</th>
                                  <th style={{ ...TH, minWidth: 140, whiteSpace: 'nowrap' }}>SALES INCENTIVE</th>
                                  <th style={{ ...TH, minWidth: 160, whiteSpace: 'nowrap' }}>KARIGAR PIECE-WORK</th>
                                  <th style={{ ...TH, minWidth: 150, whiteSpace: 'nowrap' }}>ATTENDANCE BONUS</th>
                                  <th style={{ ...TH, minWidth: 150, whiteSpace: 'nowrap' }}>TOTAL INCENTIVES</th>
                                </tr>
                              </thead>
                              <tbody>
                                {payrollReportContent.map((r: any, idx: number) => (
                                  <tr key={idx}>
                                    <td style={{ ...TD, fontWeight: 600 }}>{r.employeeName || r.employeeId}</td>
                                    <td style={TD}>{fmtCurrency(r.productionIncentive)}</td>
                                    <td style={TD}>{fmtCurrency(r.salesIncentive)}</td>
                                    <td style={TD}>{fmtCurrency(r.pieceWorkLabour)}</td>
                                    <td style={TD}>{fmtCurrency(r.attendanceIncentive)}</td>
                                    <td style={{ ...TD, fontWeight: 700, color: 'hsl(142, 70%, 65%)' }}>{fmtCurrency(r.totalIncentives)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </StickyTableContainer>
                        )}
                      </div>
                    )}

                    {/* 7. LOP */}
                    {selectedPayrollReport === 'LOP' && Array.isArray(payrollReportContent) && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        {payrollReportContent.length === 0 ? (
                          <div style={{ padding: 24, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                            No unpaid absence / Loss of Pay records for this period. Full attendance achieved!
                          </div>
                        ) : (
                          <StickyTableContainer
                            maxHeight="calc(100vh - 280px)"
                            scrollbarLabel="Loss of Pay Report horizontal scrollbar"
                            style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6 }}
                          >
                            <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12 }}>
                              <thead>
                                <tr>
                                  <th style={{ ...TH, minWidth: 200, whiteSpace: 'nowrap' }}>EMPLOYEE</th>
                                  <th style={{ ...TH, minWidth: 160, whiteSpace: 'nowrap' }}>UNPAID ABSENCE (DAYS)</th>
                                  <th style={{ ...TH, minWidth: 180, whiteSpace: 'nowrap' }}>LOSS OF PAY DEDUCTION (₹)</th>
                                </tr>
                              </thead>
                              <tbody>
                                {payrollReportContent.map((r: any, idx: number) => (
                                  <tr key={idx}>
                                    <td style={{ ...TD, fontWeight: 600 }}>{r.employeeName || r.employeeId}</td>
                                    <td style={{ ...TD, color: 'hsl(0, 75%, 65%)', fontWeight: 600 }}>{r.unpaidLeaveDays} Days</td>
                                    <td style={{ ...TD, fontWeight: 700, color: 'hsl(0, 75%, 65%)' }}>{fmtCurrency(r.lopDeduction)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </StickyTableContainer>
                        )}
                      </div>
                    )}

                    {/* 8. VARIANCE */}
                    {selectedPayrollReport === 'VARIANCE' && !Array.isArray(payrollReportContent) && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
                          <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 12 }}>
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Current Month Gross</div>
                            <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>{fmtCurrency(payrollReportContent.currentPeriod?.gross)}</div>
                          </div>
                          <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 12 }}>
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Previous Month Gross</div>
                            <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>
                              {payrollReportContent.previousPeriod ? fmtCurrency(payrollReportContent.previousPeriod.gross) : 'N/A (First Month)'}
                            </div>
                          </div>
                          <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 12 }}>
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>MoM Gross Variance</div>
                            <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4, color: Number(payrollReportContent.varianceGross || 0) >= 0 ? 'hsl(142, 70%, 65%)' : 'hsl(0, 75%, 65%)' }}>
                              {Number(payrollReportContent.varianceGross || 0) >= 0 ? '+' : ''}{fmtCurrency(payrollReportContent.varianceGross)}
                            </div>
                          </div>
                          <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 12 }}>
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>MoM Net Variance</div>
                            <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4, color: Number(payrollReportContent.varianceNet || 0) >= 0 ? 'hsl(142, 70%, 65%)' : 'hsl(0, 75%, 65%)' }}>
                              {Number(payrollReportContent.varianceNet || 0) >= 0 ? '+' : ''}{fmtCurrency(payrollReportContent.varianceNet)}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 9. DEPARTMENT_COST */}
                    {selectedPayrollReport === 'DEPARTMENT_COST' && Array.isArray(payrollReportContent) && (
                      <StickyTableContainer
                        maxHeight="calc(100vh - 280px)"
                        scrollbarLabel="Department Cost Report horizontal scrollbar"
                        style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6 }}
                      >
                        <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12 }}>
                          <thead>
                            <tr>
                              <th style={{ ...TH, minWidth: 200, whiteSpace: 'nowrap' }}>DEPARTMENT</th>
                              <th style={{ ...TH, minWidth: 120, whiteSpace: 'nowrap' }}>HEADCOUNT</th>
                              <th style={{ ...TH, minWidth: 140, whiteSpace: 'nowrap' }}>GROSS WAGES</th>
                              <th style={{ ...TH, minWidth: 140, whiteSpace: 'nowrap' }}>NET SALARIES</th>
                              <th style={{ ...TH, minWidth: 140, whiteSpace: 'nowrap' }}>TOTAL CTC</th>
                            </tr>
                          </thead>
                          <tbody>
                            {payrollReportContent.map((d: any, idx: number) => (
                              <tr key={idx}>
                                <td style={{ ...TD, fontWeight: 600 }}>{d.departmentName}</td>
                                <td style={TD}>{d.employees}</td>
                                <td style={TD}>{fmtCurrency(d.gross)}</td>
                                <td style={{ ...TD, fontWeight: 700, color: 'hsl(142, 70%, 65%)' }}>{fmtCurrency(d.net)}</td>
                                <td style={{ ...TD, color: 'hsl(var(--primary))' }}>{fmtCurrency(d.employerCost)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </StickyTableContainer>
                    )}

                    {/* 10. BRANCH_COST */}
                    {selectedPayrollReport === 'BRANCH_COST' && Array.isArray(payrollReportContent) && (
                      <StickyTableContainer
                        maxHeight="calc(100vh - 280px)"
                        scrollbarLabel="Branch Cost Report horizontal scrollbar"
                        style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6 }}
                      >
                        <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12 }}>
                          <thead>
                            <tr>
                              <th style={{ ...TH, minWidth: 200, whiteSpace: 'nowrap' }}>BRANCH / LOCATION</th>
                              <th style={{ ...TH, minWidth: 120, whiteSpace: 'nowrap' }}>HEADCOUNT</th>
                              <th style={{ ...TH, minWidth: 140, whiteSpace: 'nowrap' }}>GROSS WAGES</th>
                              <th style={{ ...TH, minWidth: 140, whiteSpace: 'nowrap' }}>NET SALARIES</th>
                              <th style={{ ...TH, minWidth: 140, whiteSpace: 'nowrap' }}>TOTAL CTC</th>
                            </tr>
                          </thead>
                          <tbody>
                            {payrollReportContent.map((b: any, idx: number) => (
                              <tr key={idx}>
                                <td style={{ ...TD, fontWeight: 600 }}>{b.branchId}</td>
                                <td style={TD}>{b.employees}</td>
                                <td style={TD}>{fmtCurrency(b.gross)}</td>
                                <td style={{ ...TD, fontWeight: 700, color: 'hsl(142, 70%, 65%)' }}>{fmtCurrency(b.net)}</td>
                                <td style={{ ...TD, color: 'hsl(var(--primary))' }}>{fmtCurrency(b.employerCost)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </StickyTableContainer>
                    )}

                    {/* 11. STATUTORY_COMPLIANCE */}
                    {selectedPayrollReport === 'STATUTORY_COMPLIANCE' && !Array.isArray(payrollReportContent) && (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
                        <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 14 }}>
                          <div style={{ fontSize: 13, fontWeight: 700, color: 'hsl(var(--primary))', marginBottom: 6 }}>EPF Challan Summary</div>
                          <div style={{ fontSize: 12, display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span>Employee Share (12%):</span>
                              <span>{fmtCurrency(payrollReportContent.pf?.employeeDeduction)}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span>Employer Share (12%):</span>
                              <span>{fmtCurrency(payrollReportContent.pf?.employerContribution)}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--color-border)', paddingTop: 4, fontWeight: 700, color: 'hsl(142, 70%, 65%)' }}>
                              <span>Total EPF Payable:</span>
                              <span>{fmtCurrency(payrollReportContent.pf?.totalPayable)}</span>
                            </div>
                          </div>
                        </div>

                        <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 14 }}>
                          <div style={{ fontSize: 13, fontWeight: 700, color: 'hsl(var(--primary))', marginBottom: 6 }}>ESI Challan Summary</div>
                          <div style={{ fontSize: 12, display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span>Employee Share (0.75%):</span>
                              <span>{fmtCurrency(payrollReportContent.esi?.employeeDeduction)}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span>Employer Share (3.25%):</span>
                              <span>{fmtCurrency(payrollReportContent.esi?.employerContribution)}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--color-border)', paddingTop: 4, fontWeight: 700, color: 'hsl(142, 70%, 65%)' }}>
                              <span>Total ESI Payable:</span>
                              <span>{fmtCurrency(payrollReportContent.esi?.totalPayable)}</span>
                            </div>
                          </div>
                        </div>

                        <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 14 }}>
                          <div style={{ fontSize: 13, fontWeight: 700, color: 'hsl(var(--primary))', marginBottom: 6 }}>Professional Tax (PT)</div>
                          <div style={{ fontSize: 12, display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: 'hsl(142, 70%, 65%)', marginTop: 10 }}>
                              <span>Total PT Payable:</span>
                              <span>{fmtCurrency(payrollReportContent.pt?.totalPayable)}</span>
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Tiered state slab remittances</div>
                          </div>
                        </div>

                        <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 14 }}>
                          <div style={{ fontSize: 13, fontWeight: 700, color: 'hsl(var(--primary))', marginBottom: 6 }}>TDS / Income Tax (Sec 192)</div>
                          <div style={{ fontSize: 12, display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: 'hsl(142, 70%, 65%)', marginTop: 10 }}>
                              <span>Total TDS Payable:</span>
                              <span>{fmtCurrency(payrollReportContent.tds?.totalPayable)}</span>
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Monthly withholding tax return</div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 12. BANK_REGISTER */}
                    {selectedPayrollReport === 'BANK_REGISTER' && Array.isArray(payrollReportContent) && (
                      <StickyTableContainer
                        maxHeight="calc(100vh - 320px)"
                        scrollbarLabel="Bank Register Report horizontal scrollbar"
                        style={{ border: 'none', borderRadius: 0, background: 'transparent' }}
                      >
                        <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12 }}>
                          <thead>
                            <tr>
                              <th style={TH}>EMPLOYEE ID & NAME</th>
                              <th style={TH}>PHONE</th>
                              <th style={TH}>NET SALARY (₹)</th>
                              <th style={TH}>STATUS</th>
                              <th style={TH}>PAYMENT DATE</th>
                              <th style={TH}>MODE</th>
                              <th style={TH}>TRANSACTION REF / UTR</th>
                            </tr>
                          </thead>
                          <tbody>
                            {payrollReportContent.map((r: any, idx: number) => (
                              <tr key={idx}>
                                <td style={{ ...TD, fontWeight: 600 }}>
                                  <div>{r.employeeName || r.employeeId}</div>
                                  <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>{r.employeeId}</div>
                                </td>
                                <td style={TD}>{r.phone || '—'}</td>
                                <td style={{ ...TD, fontWeight: 700, color: 'hsl(142, 70%, 65%)' }}>{fmtCurrency(r.netSalary)}</td>
                                <td style={TD}><span style={badgeStyle(r.paymentStatus || 'UNPAID')}>{r.paymentStatus || 'UNPAID'}</span></td>
                                <td style={TD}>{r.paymentDate || '—'}</td>
                                <td style={TD}>{r.paymentMode || 'NEFT'}</td>
                                <td style={TD}><code>{r.transactionRef || 'Pending'}</code></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </StickyTableContainer>
                    )}

                    {/* 13. AUDIT_TRAIL */}
                    {selectedPayrollReport === 'AUDIT_TRAIL' && Array.isArray(payrollReportContent) && (
                      <StickyTableContainer
                        maxHeight="calc(100vh - 320px)"
                        scrollbarLabel="Audit Trail Report horizontal scrollbar"
                        style={{ border: 'none', borderRadius: 0, background: 'transparent' }}
                      >
                        <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12 }}>
                          <thead>
                            <tr>
                              <th style={TH}>TIMESTAMP</th>
                              <th style={TH}>ACTION</th>
                              <th style={TH}>PERFORMED BY</th>
                              <th style={TH}>DETAILS / REASON</th>
                            </tr>
                          </thead>
                          <tbody>
                            {payrollReportContent.map((log: any, idx: number) => (
                              <tr key={idx}>
                                <td style={TD}>{new Date(log.timestamp || log.createdAt).toLocaleString()}</td>
                                <td style={{ ...TD, fontWeight: 600 }}>
                                  <span style={badgeStyle(log.action)}>{log.action}</span>
                                </td>
                                <td style={TD}>{log.performedById || 'System'}</td>
                                <td style={TD}>
                                  {typeof log.details === 'object' ? JSON.stringify(log.details) : String(log.details || log.reason || '—')}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </StickyTableContainer>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── TAB 8: RECRUITMENT ──────────────────────────────────────────── */}
      {activeTab === 'recruitment' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Header & Primary Actions */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Recruitment & Talent Acquisition</h3>
              <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '4px 0 0' }}>
                Job requisitions, applicant pipeline tracking, interview evaluations, and direct employee onboarding linkage.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setModalType('candidate')}
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <UserPlus size={14} /> Add Applicant
              </button>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => setModalType('job')}
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <Plus size={14} /> Post Opening
              </button>
            </div>
          </div>

          {/* Metrics Summary Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>ACTIVE JOB OPENINGS</div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4, color: 'hsl(var(--primary))' }}>
                {recruitmentJobs.filter((j: any) => j.status === 'OPEN').length}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                Across {departments.length} departments
              </div>
            </div>

            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>TOTAL APPLICANTS</div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>
                {candidates.length}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                Registered in talent pool
              </div>
            </div>

            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>IN EVALUATION PIPELINE</div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4, color: '#38bdf8' }}>
                {candidates.filter((c: any) => ['APPLIED', 'SCREENING', 'SHORTLISTED', 'INTERVIEW_SCHEDULED', 'INTERVIEW_COMPLETED'].includes(c.stage)).length}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                Screening & Interview rounds
              </div>
            </div>

            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>SELECTED & HIRED</div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4, color: '#4ade80' }}>
                {candidates.filter((c: any) => ['SELECTED', 'ONBOARDING_PENDING', 'HIRED'].includes(c.stage)).length}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                Linked to employee records
              </div>
            </div>
          </div>

          {/* Sub-tab Navigation */}
          <div style={{ display: 'flex', gap: 8, borderBottom: '1px solid var(--color-border)', paddingBottom: 8 }}>
            <button
              className={`btn btn-sm ${recruitmentSubTab === 'pipeline' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setRecruitmentSubTab('pipeline')}
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <Users size={14} /> Candidate Applications ({candidates.length})
            </button>
            <button
              className={`btn btn-sm ${recruitmentSubTab === 'openings' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setRecruitmentSubTab('openings')}
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <Briefcase size={14} /> Job Openings ({recruitmentJobs.length})
            </button>
          </div>

          {/* SUBTAB: CANDIDATE APPLICATIONS (PIPELINE) */}
          {recruitmentSubTab === 'pipeline' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Filter Toolbar */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {/* Search Box */}
                <div style={{ position: 'relative', width: 220, maxWidth: '100%' }}>
                  <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)', pointerEvents: 'none' }} />
                  <input
                    type="text"
                    placeholder="Search candidate, phone, email..."
                    value={candidateSearchQuery}
                    onChange={(e) => setCandidateSearchQuery(e.target.value)}
                    style={{
                      width: '100%',
                      height: 32,
                      padding: '0 26px 0 28px',
                      fontSize: 12,
                      border: '1px solid var(--color-border)',
                      borderRadius: 6,
                      outline: 'none',
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                      boxSizing: 'border-box',
                    }}
                  />
                  {candidateSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setCandidateSearchQuery('')}
                      style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 2 }}
                      title="Clear search"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                {/* Job Opening Dropdown */}
                <select
                  value={candidateJobFilter}
                  onChange={(e) => setCandidateJobFilter(e.target.value)}
                  style={{
                    width: 175,
                    height: 32,
                    padding: '0 10px',
                    fontSize: 12,
                    border: '1px solid var(--color-border)',
                    borderRadius: 6,
                    background: 'var(--color-card)',
                    color: 'var(--color-foreground)',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                >
                  <option value="">All Openings</option>
                  {recruitmentJobs.map((j: any) => (
                    <option key={j.id} value={j.id}>{j.title}</option>
                  ))}
                </select>

                {/* Stage Dropdown */}
                <select
                  value={candidateStageFilter}
                  onChange={(e) => setCandidateStageFilter(e.target.value)}
                  style={{
                    width: 130,
                    height: 32,
                    padding: '0 10px',
                    fontSize: 12,
                    border: '1px solid var(--color-border)',
                    borderRadius: 6,
                    background: 'var(--color-card)',
                    color: 'var(--color-foreground)',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                >
                  <option value="">All Stages</option>
                  <option value="APPLIED">Applied</option>
                  <option value="SCREENING">Screening</option>
                  <option value="SHORTLISTED">Shortlisted</option>
                  <option value="INTERVIEW_SCHEDULED">Interview Scheduled</option>
                  <option value="INTERVIEW_COMPLETED">Interview Completed</option>
                  <option value="SELECTED">Selected</option>
                  <option value="ONBOARDING_PENDING">Onboarding Pending</option>
                  <option value="HIRED">Hired</option>
                  <option value="REJECTED">Rejected</option>
                </select>

                {/* Source Dropdown */}
                <select
                  value={candidateSourceFilter}
                  onChange={(e) => setCandidateSourceFilter(e.target.value)}
                  style={{
                    width: 110,
                    height: 32,
                    padding: '0 10px',
                    fontSize: 12,
                    border: '1px solid var(--color-border)',
                    borderRadius: 6,
                    background: 'var(--color-card)',
                    color: 'var(--color-foreground)',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                >
                  <option value="">All Sources</option>
                  <option value="WALK_IN">Walk-in</option>
                  <option value="ONLINE">Online</option>
                  <option value="EMAIL">Email</option>
                  <option value="REFERRAL">Referral</option>
                </select>

                {/* Clear Filters Button */}
                {(candidateSearchQuery || candidateJobFilter || candidateStageFilter || candidateSourceFilter) && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setCandidateSearchQuery('')
                      setCandidateJobFilter('')
                      setCandidateStageFilter('')
                      setCandidateSourceFilter('')
                    }}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4, height: 32, padding: '0 10px', fontSize: 12 }}
                    title="Reset search and filters"
                  >
                    <RotateCcw size={12} /> Clear
                  </button>
                )}
              </div>

              {/* Candidates Table */}
              <StickyTableContainer maxHeight="calc(100vh - 280px)">
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12.5 }}>
                  <thead>
                    <tr>
                      <th style={{ ...TH, position: 'sticky', left: 0, zIndex: 12, background: 'hsl(var(--muted))' }}>CANDIDATE</th>
                      <th style={TH}>REQUISITION</th>
                      <th style={TH}>SOURCE</th>
                      <th style={TH}>STAGE</th>
                      <th style={TH}>INTERVIEW / EVALUATION</th>
                      <th style={{ ...TH, textAlign: 'right' }}>ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {candidates.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ padding: 32, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                          No candidates found matching the selected filters.
                        </td>
                      </tr>
                    ) : (
                      candidates.map((cand: any) => {
                        const isScheduled = cand.stage === 'INTERVIEW_SCHEDULED' || Boolean(cand.interviewDate)
                        const hasFeedback = Boolean(cand.rating || cand.interviewNotes)
                        const isHired = cand.stage === 'HIRED'
                        const isOnboarding = cand.stage === 'ONBOARDING_PENDING' || Boolean(cand.onboardingId)
                        const isRejected = cand.stage === 'REJECTED'

                        return (
                          <tr key={cand.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                            {/* Candidate Personal & Contact */}
                            <td style={{ ...TD, position: 'sticky', left: 0, zIndex: 11, background: 'var(--color-card)', fontWeight: 600 }}>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <span style={{ fontSize: 13, color: 'var(--color-foreground)' }}>{cand.name}</span>
                                  {cand.currentRole && (
                                    <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)', background: 'var(--color-muted)', padding: '1px 5px', borderRadius: 3 }}>
                                      {cand.currentRole}
                                    </span>
                                  )}
                                </div>
                                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'flex', gap: 8, alignItems: 'center' }}>
                                  <span>{cand.phone}</span>
                                  <span>·</span>
                                  <span>{cand.email}</span>
                                </div>
                                {cand.skills && (
                                  <div style={{ fontSize: 10.5, color: 'hsl(var(--primary))', marginTop: 2 }}>
                                    Skills: {cand.skills}
                                  </div>
                                )}
                              </div>
                            </td>

                            {/* Job Requisition */}
                            <td style={TD}>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                <span style={{ fontWeight: 600 }}>{cand.job?.title || 'General Applicant'}</span>
                                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                                  {cand.job?.department?.name || 'General'}
                                  {cand.job?.designation?.name ? ` · ${cand.job.designation.name}` : ''}
                                  {cand.job?.branch?.name ? ` (${cand.job.branch.name})` : ''}
                                </div>
                              </div>
                            </td>

                            {/* Source */}
                            <td style={TD}>
                              <span style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '2px 8px',
                                borderRadius: 12,
                                fontSize: 11,
                                fontWeight: 500,
                                background: cand.source === 'ONLINE' ? 'rgba(56, 189, 248, 0.15)' : (cand.source === 'REFERRAL' ? 'rgba(168, 85, 247, 0.15)' : 'var(--color-muted)'),
                                color: cand.source === 'ONLINE' ? '#38bdf8' : (cand.source === 'REFERRAL' ? '#c084fc' : 'var(--color-foreground)'),
                              }}>
                                {cand.source || 'WALK_IN'}
                              </span>
                            </td>

                            {/* Stage Badge */}
                            <td style={TD}>
                              <span style={badgeStyle(cand.stage)}>
                                {cand.stage}
                              </span>
                            </td>

                            {/* Interview / Evaluation Info */}
                            <td style={TD}>
                              {isRejected ? (
                                <div style={{ fontSize: 11, color: 'hsl(0, 85%, 72%)' }}>
                                  <strong>Rejected:</strong> {cand.rejectionReason || 'No reason provided'}
                                </div>
                              ) : isHired ? (
                                <div style={{ fontSize: 11, color: '#4ade80', display: 'flex', alignItems: 'center', gap: 4 }}>
                                  <CheckCircle2 size={13} /> Active Employee Hired
                                </div>
                              ) : isOnboarding ? (
                                <div style={{ fontSize: 11, color: 'hsl(var(--primary))', display: 'flex', alignItems: 'center', gap: 4 }}>
                                  <Clock size={13} /> Onboarding In Progress
                                </div>
                              ) : isScheduled ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 11 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#38bdf8' }}>
                                    <Calendar size={12} />
                                    <span>{new Date(cand.interviewDate).toLocaleDateString()} {cand.interviewTime || ''}</span>
                                  </div>
                                  {cand.interviewer?.name && (
                                    <span style={{ color: 'var(--color-muted-foreground)' }}>
                                      With {cand.interviewer.name}
                                    </span>
                                  )}
                                  {cand.rating && (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 2, color: 'hsl(var(--primary))' }}>
                                      <Star size={11} fill="currentColor" /> {cand.rating}/5
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                                  No interview scheduled
                                </span>
                              )}
                            </td>

                            {/* Actions */}
                            <td style={{ ...TD, textAlign: 'right' }}>
                              <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                {/* Profile Details Button */}
                                <button
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => {
                                    setSelectedCandidateForDetails(cand)
                                    setModalType('candidateDetails')
                                  }}
                                  title="View Applicant Profile & Timeline"
                                  style={{ padding: '3px 8px', fontSize: 11, height: 26 }}
                                >
                                  <Eye size={12} /> Details
                                </button>

                                {/* Stage progression buttons */}
                                {cand.stage === 'APPLIED' && (
                                  <button
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => updateCandidateStageMutation.mutate({ id: cand.id, data: { stage: 'SCREENING' } })}
                                    style={{ padding: '3px 8px', fontSize: 11, height: 26 }}
                                  >
                                    Screen
                                  </button>
                                )}

                                {cand.stage === 'SCREENING' && (
                                  <button
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => updateCandidateStageMutation.mutate({ id: cand.id, data: { stage: 'SHORTLISTED' } })}
                                    style={{ padding: '3px 8px', fontSize: 11, height: 26, color: 'hsl(var(--primary))' }}
                                  >
                                    Shortlist
                                  </button>
                                )}

                                {['SHORTLISTED', 'INTERVIEW_SCHEDULED'].includes(cand.stage) && (
                                  <button
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => {
                                      setSelectedCandidateForInterview(cand)
                                      setModalType('scheduleInterview')
                                    }}
                                    style={{ padding: '3px 8px', fontSize: 11, height: 26, color: '#38bdf8' }}
                                  >
                                    <Calendar size={12} /> {cand.stage === 'INTERVIEW_SCHEDULED' ? 'Reschedule' : 'Interview'}
                                  </button>
                                )}

                                {cand.stage === 'INTERVIEW_SCHEDULED' && (
                                  <button
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => {
                                      setSelectedCandidateForFeedback(cand)
                                      setModalType('interviewFeedback')
                                    }}
                                    style={{ padding: '3px 8px', fontSize: 11, height: 26, color: 'hsl(var(--primary))' }}
                                  >
                                    <Star size={12} /> Evaluate
                                  </button>
                                )}

                                {cand.stage === 'INTERVIEW_COMPLETED' && (
                                  <button
                                    className="btn btn-primary btn-sm"
                                    onClick={() => updateCandidateStageMutation.mutate({ id: cand.id, data: { stage: 'SELECTED' } })}
                                    style={{ padding: '3px 8px', fontSize: 11, height: 26 }}
                                  >
                                    Select
                                  </button>
                                )}

                                {cand.stage === 'SELECTED' && (
                                  <button
                                    className="btn btn-primary btn-sm"
                                    onClick={() => {
                                      setSelectedCandidateForHire(cand)
                                      setModalType('hireCandidate')
                                    }}
                                    style={{ padding: '3px 10px', fontSize: 11, height: 26, background: '#10b981', borderColor: '#10b981' }}
                                  >
                                    <UserPlus size={12} /> Hire & Onboard
                                  </button>
                                )}

                                {cand.stage === 'ONBOARDING_PENDING' && cand.onboardingId && (
                                  <button
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => setVerifyingOnboardingId(cand.onboardingId)}
                                    style={{ padding: '3px 8px', fontSize: 11, height: 26, color: '#10b981' }}
                                    title="Open official onboarding verification checklist"
                                  >
                                    <Eye size={12} /> Verify Onboarding
                                  </button>
                                )}

                                {/* Reject button for active candidates */}
                                {!['HIRED', 'REJECTED'].includes(cand.stage) && (
                                  <button
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => {
                                      setSelectedCandidateForReject(cand)
                                      setModalType('rejectCandidate')
                                    }}
                                    style={{ padding: '3px 8px', fontSize: 11, height: 26, color: 'hsl(0, 85%, 72%)' }}
                                    title="Reject Candidate"
                                  >
                                    <XCircle size={12} /> Reject
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </StickyTableContainer>
            </div>
          )}

          {/* SUBTAB: JOB OPENINGS */}
          {recruitmentSubTab === 'openings' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Status filter bar */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  {['ALL', 'OPEN', 'CLOSED', 'DRAFT'].map((st) => (
                    <button
                      key={st}
                      className={`btn btn-sm ${recruitmentJobStatusFilter === st ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => setRecruitmentJobStatusFilter(st)}
                      style={{ fontSize: 11, height: 28 }}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  Showing {recruitmentJobs.length} job requisitions
                </div>
              </div>

              {/* Grid of Job Openings */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 14 }}>
                {recruitmentJobs.length === 0 ? (
                  <div style={{ gridColumn: '1 / -1', padding: 32, textAlign: 'center', color: 'var(--color-muted-foreground)', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6 }}>
                    No job requisitions found. Click "Post Opening" to create one.
                  </div>
                ) : (
                  recruitmentJobs.map((job: any) => (
                    <div
                      key={job.id}
                      style={{
                        background: 'var(--color-card)',
                        border: '1px solid var(--color-border)',
                        borderRadius: 6,
                        padding: 16,
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: 12,
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: 'hsl(var(--primary))', background: 'color-mix(in srgb, hsl(var(--primary)) 18%, transparent)', border: '1px solid color-mix(in srgb, hsl(var(--primary)) 35%, transparent)', padding: '2px 6px', borderRadius: 4 }}>
                            {job.openings} {job.openings === 1 ? 'Vacancy' : 'Vacancies'}
                          </span>
                          <span style={badgeStyle(job.status)}>{job.status}</span>
                        </div>

                        <h3 style={{ fontSize: 15, fontWeight: 600, margin: '10px 0 4px' }}>{job.title || job.designation?.name}</h3>

                        <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                          {job.department?.name && (
                            <span style={{ background: 'var(--color-muted)', padding: '2px 6px', borderRadius: 4, fontSize: 11 }}>
                              {job.department.name}
                            </span>
                          )}
                          {job.designation?.name && (
                            <span style={{ background: 'var(--color-muted)', padding: '2px 6px', borderRadius: 4, fontSize: 11 }}>
                              {job.designation.name}
                            </span>
                          )}
                          {job.branch?.name && (
                            <span style={{ background: 'var(--color-muted)', padding: '2px 6px', borderRadius: 4, fontSize: 11 }}>
                              📍 {job.branch.name}
                            </span>
                          )}
                        </div>

                        <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 8 }}>
                          {job.location || 'Showroom / Workshop'} · {job.employmentType || 'FULL_TIME'}
                          {job.experienceYears ? ` · Exp: ${job.experienceYears}` : ''}
                        </div>

                        {job.requirements && (
                          <div style={{ fontSize: 11.5, color: 'var(--color-foreground)', marginTop: 8, background: 'var(--color-background)', padding: 8, borderRadius: 4, border: '1px solid var(--color-border)' }}>
                            <strong>Skills:</strong> {job.requirements}
                          </div>
                        )}
                      </div>

                      <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setCandidateJobFilter(job.id)
                            setRecruitmentSubTab('pipeline')
                          }}
                          style={{ fontSize: 11, padding: '3px 8px' }}
                        >
                          <Users size={12} /> {job._count?.candidates ?? 0} Applicants
                        </button>

                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setSelectedJobForShare(job)
                              setModalType('shareApplyLink')
                            }}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, padding: '3px 8px', color: 'hsl(var(--primary))' }}
                            title="Get public candidate application link"
                          >
                            <Link2 size={12} /> Apply Link
                          </button>
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setEditingJob(job)
                              setModalType('editJob')
                            }}
                            style={{ fontSize: 11, padding: '3px 8px' }}
                          >
                            <Edit3 size={12} /> Edit
                          </button>
                          {job.status === 'OPEN' && (
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                if (window.confirm(`Close job requisition for "${job.title}"?`)) {
                                  closeJobMutation.mutate(job.id)
                                }
                              }}
                              style={{ fontSize: 11, padding: '3px 8px', color: 'hsl(0, 85%, 72%)' }}
                            >
                              Close
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── TAB 9: PERFORMANCE ─────────────────────────────────────────── */}
      {activeTab === 'performance' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Staff & Karigar Appraisals & Performance Reviews</h3>
              <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '4px 0 0' }}>
                Review cycles (Q1–Q4, Annual), craftsmanship metrics, punctuality, productivity, and development goals.
              </p>
            </div>
            <button className="btn btn-primary btn-sm" onClick={() => { setEvaluatingEmployeeId(null); setModalType('review'); }}>
              <Plus size={14} /> Submit Appraisal Review
            </button>
          </div>

          {/* Performance Summary Metrics */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>TOTAL WORKFORCE</div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>{employees.length}</div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Active staff & artisans</div>
            </div>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>AVG OVERALL RATING</div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4, color: 'hsl(var(--primary))' }}>
                {rawPerformanceReviews.length > 0
                  ? (rawPerformanceReviews.reduce((sum: number, r: any) => sum + Number(r.overallRating || 0), 0) / rawPerformanceReviews.length).toFixed(1)
                  : '5.0'} ★
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Out of 5.0 scale</div>
            </div>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>EVALUATED EMPLOYEES</div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4, color: 'hsl(142, 70%, 45%)' }}>
                {employeePerformanceRoster.filter((e: any) => e.isEvaluated).length}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Completed appraisals</div>
            </div>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>PENDING APPRAISALS</div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4, color: 'hsl(38, 92%, 50%)' }}>
                {employeePerformanceRoster.filter((e: any) => !e.isEvaluated).length}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Awaiting evaluation</div>
            </div>
          </div>

          {/* Sub-Tab Navigation Pills */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, borderBottom: '1px solid var(--color-border)', paddingBottom: 10 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`btn btn-sm ${perfSubTab === 'roster' && perfStatusFilter === 'ALL' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => { setPerfSubTab('roster'); setPerfStatusFilter('ALL'); }}
              >
                <Users size={14} /> All Staff & Karigars ({employees.length})
              </button>
              <button
                type="button"
                className={`btn btn-sm ${perfSubTab === 'roster' && perfStatusFilter === 'EVALUATED' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => { setPerfSubTab('roster'); setPerfStatusFilter('EVALUATED'); }}
              >
                <CheckCircle2 size={14} /> Evaluated ({employeePerformanceRoster.filter((e: any) => e.isEvaluated).length})
              </button>
              <button
                type="button"
                className={`btn btn-sm ${perfSubTab === 'roster' && perfStatusFilter === 'PENDING' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => { setPerfSubTab('roster'); setPerfStatusFilter('PENDING'); }}
              >
                <Clock size={14} /> Pending Appraisal ({employeePerformanceRoster.filter((e: any) => !e.isEvaluated).length})
              </button>
              <button
                type="button"
                className={`btn btn-sm ${perfSubTab === 'records' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setPerfSubTab('records')}
              >
                <Award size={14} /> Appraisal Records Log ({performanceReviews.length})
              </button>
            </div>
          </div>

          {/* Performance Filters */}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 12 }}>
            <div style={{ flex: '1 1 220px', minWidth: 200, position: 'relative' }}>
              <input
                type="text"
                placeholder="🔍 Search employee, feedback, reviewer, department..."
                value={perfSearch}
                onChange={(e) => setPerfSearch(e.target.value)}
                className="input"
                style={{ width: '100%', fontSize: 13 }}
              />
            </div>
            <div style={{ minWidth: 200 }}>
              <select
                value={perfEmployeeFilter}
                onChange={(e) => setPerfEmployeeFilter(e.target.value)}
                className="input"
                style={{ width: '100%', fontSize: 13 }}
              >
                <option value="">All Employees ({employees.length})</option>
                {employees.map((e: any) => {
                  const branchInfo = e.branch?.name ? ` • ${e.branch.name}` : ''
                  const roleInfo = e.designation?.name || e.department?.name ? ` (${e.designation?.name || e.department?.name}${branchInfo})` : branchInfo ? ` (${branchInfo.replace(/^ • /, '')})` : ''
                  return (
                    <option key={e.id} value={e.id}>{e.name}{roleInfo}</option>
                  )
                })}
              </select>
            </div>
            <div style={{ minWidth: 160 }}>
              <select
                value={perfPeriodFilter}
                onChange={(e) => setPerfPeriodFilter(e.target.value)}
                className="input"
                style={{ width: '100%', fontSize: 13 }}
              >
                <option value="">All Review Periods</option>
                <option value="ANNUAL_2026">Annual 2026 (Full Year)</option>
                <option value="2026_Q1">Q1 2026 (Jan - Mar)</option>
                <option value="2026_Q2">Q2 2026 (Apr - Jun)</option>
                <option value="2026_Q3">Q3 2026 (Jul - Sep)</option>
                <option value="2026_Q4">Q4 2026 (Oct - Dec)</option>
                <option value="2026_H1">H1 2026 (First Half)</option>
                <option value="2026_H2">H2 2026 (Second Half)</option>
                <option value="Annual 2026">Annual 2026</option>
                <option value="Probation Review">Probation Review</option>
              </select>
            </div>
            {(perfSearch || perfEmployeeFilter || perfPeriodFilter || perfStatusFilter !== 'ALL') && (
              <button className="btn btn-secondary btn-sm" onClick={handleClearPerfFilters}>
                <X size={13} /> Clear Filters
              </button>
            )}
          </div>

          {/* VIEW 1: Staff & Karigar Performance Appraisal Roster (ALL EMPLOYEES) */}
          {perfSubTab === 'roster' && (
            <StickyTableContainer
              maxHeight="none"
              scrollbarLabel="Staff and Karigar appraisal roster horizontal scrollbar"
            >
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                <thead>
                  <tr>
                    <th style={TH}>EMPLOYEE / ARTISAN</th>
                    <th style={TH}>BRANCH</th>
                    <th style={TH}>DEPARTMENT & ROLE</th>
                    <th style={TH}>APPRAISAL STATUS</th>
                    <th style={TH}>LATEST PERIOD</th>
                    <th style={TH}>OVERALL RATING</th>
                    <th style={TH}>METRIC SCORES</th>
                    <th style={TH}>EVALUATOR</th>
                    <th style={{ ...TH, textAlign: 'center' }}>ACTION</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPerformanceRoster.length === 0 ? (
                    <tr>
                      <td colSpan={9} style={{ padding: 32, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                        No employees found matching the filter criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredPerformanceRoster.map((emp: any) => (
                      <tr key={emp.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                        <td style={{ ...TD, fontWeight: 600 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div
                              style={{
                                width: 32,
                                height: 32,
                                borderRadius: '50%',
                                background: emp.isKarigar ? 'rgba(234, 179, 8, 0.15)' : 'rgba(99, 102, 241, 0.15)',
                                color: emp.isKarigar ? '#eab308' : '#818cf8',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: 11,
                                fontWeight: 700,
                                flexShrink: 0,
                              }}
                            >
                              {getInitials(emp.name)}
                            </div>
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <span>{emp.name}</span>
                                {emp.isKarigar && (
                                  <span style={{ fontSize: 10, background: 'rgba(234, 179, 8, 0.15)', color: '#eab308', padding: '1px 5px', borderRadius: 4, fontWeight: 600 }}>
                                    Artisan
                                  </span>
                                )}
                              </div>
                              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 400, marginTop: 1 }}>
                                {emp.phone || emp.email || 'No contact'}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td style={TD}>
                          <span style={{ fontWeight: 500 }}>{emp.branch?.name || emp.branchId || 'All Branches'}</span>
                        </td>
                        <td style={TD}>
                          <div>{emp.department?.name || 'General Staff'}</div>
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 1 }}>
                            {emp.designation?.name || (emp.isKarigar ? emp.specialization || 'Goldsmith' : 'Staff Member')}
                          </div>
                        </td>
                        <td style={TD}>
                          {emp.isEvaluated ? (
                            <span style={{ ...badgeStyle('FINALIZED'), display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <CheckCircle2 size={12} /> EVALUATED
                            </span>
                          ) : (
                            <span style={{ ...badgeStyle('PENDING'), display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <Clock size={12} /> PENDING REVIEW
                            </span>
                          )}
                        </td>
                        <td style={TD}>
                          {emp.reviewPeriod ? (
                            <div>
                              <span style={{ fontWeight: 600, color: 'hsl(var(--primary))' }}>{emp.reviewPeriod}</span>
                              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 1 }}>
                                Year {emp.latestReview?.reviewYear || payrollYear}
                              </div>
                            </div>
                          ) : (
                            <span style={{ color: 'var(--color-muted-foreground)' }}>Not evaluated</span>
                          )}
                        </td>
                        <td style={TD}>
                          {emp.overallRating !== null && emp.overallRating !== undefined ? (
                            <span style={{ background: 'hsla(38, 95%, 50%, 0.15)', padding: '2px 8px', borderRadius: 4, border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)', fontWeight: 700, color: 'hsl(var(--primary))' }}>
                              {String(emp.overallRating)}/5 ★
                            </span>
                          ) : (
                            <span style={{ color: 'var(--color-muted-foreground)' }}>—</span>
                          )}
                        </td>
                        <td style={TD}>
                          {emp.latestReview ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 11 }}>
                              <span>Craftsmanship: <strong>{String(emp.latestReview.craftsmanshipRating ?? '—')}</strong>/5</span>
                              <span>Punctuality: <strong>{String(emp.latestReview.punctualityRating ?? '—')}</strong>/5</span>
                              <span>Productivity: <strong>{String(emp.latestReview.productivityRating ?? '—')}</strong>/5</span>
                            </div>
                          ) : (
                            <span style={{ color: 'var(--color-muted-foreground)', fontSize: 12 }}>Awaiting appraisal score</span>
                          )}
                        </td>
                        <td style={TD}>
                          {emp.latestReview ? (
                            <div>
                              <div style={{ fontSize: 12 }}>{emp.latestReview.reviewer?.name ?? 'Assigned Manager'}</div>
                              {emp.latestReview.reviewDate && (
                                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 1 }}>
                                  {new Date(emp.latestReview.reviewDate).toISOString().slice(0, 10)}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span style={{ color: 'var(--color-muted-foreground)' }}>Pending Assignment</span>
                          )}
                        </td>
                        <td style={{ ...TD, textAlign: 'center' }}>
                          <div style={{ display: 'flex', gap: 6, justifyContent: 'center' }}>
                            {emp.latestReview ? (
                              <>
                                <button
                                  className="btn btn-secondary btn-xs"
                                  style={{ padding: '4px 8px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                  title="View Review Details"
                                  onClick={() => setViewingReviewDetails(emp.latestReview)}
                                >
                                  <Eye size={12} /> View
                                </button>
                                <button
                                  className="btn btn-secondary btn-xs"
                                  style={{ padding: '4px 8px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                  title="Record New Appraisal"
                                  onClick={() => {
                                    setEvaluatingEmployeeId(emp.id)
                                    setModalType('review')
                                  }}
                                >
                                  <Plus size={12} /> Re-review
                                </button>
                              </>
                            ) : (
                              <button
                                className="btn btn-primary btn-xs"
                                style={{ padding: '4px 10px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                title="Evaluate Employee"
                                onClick={() => {
                                  setEvaluatingEmployeeId(emp.id)
                                  setModalType('review')
                                }}
                              >
                                <Plus size={12} /> Evaluate
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </StickyTableContainer>
          )}

          {/* VIEW 2: Historical Review Records Log */}
          {perfSubTab === 'records' && (
            <StickyTableContainer
              maxHeight="none"
              scrollbarLabel="Performance reviews table horizontal scrollbar"
            >
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                <thead>
                  <tr>
                    <th style={TH}>EMPLOYEE</th>
                    <th style={TH}>BRANCH</th>
                    <th style={TH}>PERIOD / YEAR</th>
                    <th style={TH}>REVIEWER</th>
                    <th style={TH}>OVERALL RATING</th>
                    <th style={TH}>METRIC BREAKDOWN</th>
                    <th style={TH}>FEEDBACK & DEVELOPMENT</th>
                    <th style={TH}>COMPLETED TRAINING</th>
                    <th style={TH}>STATUS</th>
                    <th style={{ ...TH, textAlign: 'center' }}>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {performanceReviews.length === 0 ? (
                    <tr>
                      <td colSpan={10} style={{ padding: 32, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                        No performance appraisals recorded matching the criteria. Click "+ Submit Appraisal Review" to record an evaluation.
                      </td>
                    </tr>
                  ) : (
                    performanceReviews.map((rev: any) => (
                      <tr key={rev.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                        <td style={{ ...TD, fontWeight: 600 }}>
                          <div>{rev.employee?.name ?? rev.employeeId}</div>
                          {(rev.employee?.department?.name || rev.employee?.designation?.name) && (
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 400, marginTop: 2 }}>
                              {[rev.employee?.department?.name, rev.employee?.designation?.name].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </td>
                        <td style={TD}>
                          <span>{rev.employee?.branch?.name || rev.employee?.branchId || 'Main Branch'}</span>
                        </td>
                        <td style={TD}>
                          <span style={{ fontWeight: 600, color: 'hsl(var(--primary))' }}>{rev.reviewPeriod}</span>
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Year {rev.reviewYear}</div>
                        </td>
                        <td style={TD}>
                          <div style={{ fontSize: 12 }}>{rev.reviewer?.name ?? 'Assigned Manager'}</div>
                          {rev.reviewDate && (
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                              {new Date(rev.reviewDate).toISOString().slice(0, 10)}
                            </div>
                          )}
                        </td>
                        <td style={{ ...TD, fontWeight: 700, color: 'hsl(var(--primary))' }}>
                          <span style={{ background: 'hsla(38, 95%, 50%, 0.15)', padding: '2px 8px', borderRadius: 4, border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)' }}>
                            {String(rev.overallRating)}/5 ★
                          </span>
                        </td>
                        <td style={TD}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-xs"
                            aria-label={`View metric breakdown for ${rev.employee?.name || rev.employeeId}`}
                            onClick={() => openPerformanceDetails(rev, 'metrics')}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}
                          >
                            <BarChart3 size={13} /> View metrics
                          </button>
                        </td>
                        <td style={TD}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-xs"
                            aria-label={`View feedback and development for ${rev.employee?.name || rev.employeeId}`}
                            onClick={() => openPerformanceDetails(rev, 'feedback')}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}
                          >
                            <MessageSquare size={13} /> View feedback
                          </button>
                        </td>
                        <td style={TD}>
                          {(rev.employee?.trainingParticipants || []).length ? (
                            <div style={{ display: 'grid', gap: 3 }}>
                              {rev.employee.trainingParticipants.slice(0, 3).map((item: any) => (
                                <span key={item.id} style={{ fontSize: 11 }}>{item.trainingProgram?.title}</span>
                              ))}
                              {rev.employee.trainingParticipants.length > 3 && <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>+{rev.employee.trainingParticipants.length - 3} more</span>}
                            </div>
                          ) : <span style={{ color: 'var(--color-muted-foreground)' }}>No completed training</span>}
                        </td>
                        <td style={TD}>
                          <span style={badgeStyle(rev.status || 'FINALIZED')}>
                            {rev.status || 'FINALIZED'}
                          </span>
                        </td>
                        <td style={{ ...TD, textAlign: 'center' }}>
                          <div style={{ display: 'flex', gap: 4, justifyContent: 'center' }}>
                            <button
                              className="btn btn-secondary btn-xs"
                              style={{ padding: '4px 8px' }}
                              title="View Review Details"
                              onClick={() => setViewingReviewDetails(rev)}
                            >
                              <Eye size={12} />
                            </button>
                            <button
                              className="btn btn-secondary btn-xs"
                              style={{ color: 'hsl(0, 85%, 65%)', padding: '4px 8px' }}
                              title="Delete Appraisal"
                              onClick={() => handleDeleteReview(rev.id, rev.employee?.name || rev.employeeId, rev.reviewPeriod)}
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </StickyTableContainer>
          )}
        </div>
      )}



      {/* ─── TAB 10: TRAINING ───────────────────────────────────────────── */}
      {activeTab === 'training' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Jewellery Craft & Compliance Workshops</h3>
              <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '4px 0 0' }}>
                Technical skill workshops, safety training, gemology certification, and participant attendance management.
              </p>
            </div>
            <button className="btn btn-primary btn-sm" onClick={() => setModalType('training')}>
              <Plus size={14} /> Create Training Program
            </button>
          </div>

          {/* Training Filters */}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 12 }}>
            <div style={{ flex: '1 1 240px', minWidth: 200 }}>
              <input
                type="text"
                placeholder="🔍 Search workshops, trainer, location..."
                value={trainingSearch}
                onChange={(e) => setTrainingSearch(e.target.value)}
                className="input"
                style={{ width: '100%', fontSize: 13 }}
              />
            </div>
            <div style={{ minWidth: 160 }}>
              <select
                value={trainingCategoryFilter}
                onChange={(e) => setTrainingCategoryFilter(e.target.value)}
                className="input"
                style={{ width: '100%', fontSize: 13 }}
              >
                <option value="">All Categories</option>
                <option value="CRAFTSMANSHIP">CRAFTSMANSHIP</option>
                <option value="GEMOLOGY">GEMOLOGY</option>
                <option value="SAFETY">SAFETY</option>
                <option value="POS">POS</option>
                <option value="COMPLIANCE">COMPLIANCE</option>
                <option value="SOFTWARE">SOFTWARE</option>
                <option value="SALES">SALES</option>
              </select>
            </div>
            <div style={{ minWidth: 140 }}>
              <select
                value={trainingStatusFilter}
                onChange={(e) => setTrainingStatusFilter(e.target.value)}
                className="input"
                style={{ width: '100%', fontSize: 13 }}
              >
                <option value="">All Statuses</option>
                <option value="PLANNED">PLANNED</option>
                <option value="ONGOING">ONGOING</option>
                <option value="COMPLETED">COMPLETED</option>
                <option value="CANCELLED">CANCELLED</option>
              </select>
            </div>
            {(trainingSearch || trainingCategoryFilter || trainingStatusFilter) && (
              <button className="btn btn-secondary btn-sm" onClick={handleClearTrainingFilters}>
                <X size={13} /> Clear Filters
              </button>
            )}
          </div>

          {/* Training Cards Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 16 }}>
            {filteredTrainingPrograms.length === 0 ? (
              <div style={{ gridColumn: '1 / -1', padding: 32, textAlign: 'center', color: 'var(--color-muted-foreground)', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6 }}>
                No training workshop programs found matching your search.
              </div>
            ) : (
              filteredTrainingPrograms.map((prog: any) => {
                const enrolledCount = prog.participants?.filter((participant: any) => participant.attendanceStatus !== 'CANCELLED').length ?? prog._count?.participants ?? 0
                const capacity = prog.capacity ?? 20
                const isFull = capacity !== null && enrolledCount >= capacity
                const availableSeats = Math.max(0, capacity - enrolledCount)

                return (
                  <div
                    key={prog.id}
                    style={{
                      background: 'var(--color-card)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 8,
                      padding: 18,
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: 12,
                      boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: 'hsl(var(--primary))', background: 'color-mix(in srgb, hsl(var(--primary)) 14%, transparent)', border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)', padding: '2px 8px', borderRadius: 4 }}>
                          {prog.category}
                        </span>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          <select aria-label="Training program status" className="input" style={{ ...badgeStyle(prog.status), width: 120, padding: '2px 6px', fontSize: 10 }} value={prog.status} disabled={['COMPLETED', 'CANCELLED'].includes(prog.status) || updateTrainingProgramMutation.isPending} onChange={async (e) => {
                            try { await updateTrainingProgramMutation.mutateAsync({ id: prog.id, data: { status: e.target.value } }); toast.success('Training program status updated.') }
                            catch (err: any) { toast.error(err.message || 'Could not update program status') }
                          }}>
                            {([prog.status, ...(prog.status === 'PLANNED' ? ['ONGOING', 'CANCELLED'] : prog.status === 'ONGOING' ? ['COMPLETED', 'CANCELLED'] : [])] as string[]).map((status) => <option key={status} value={status}>{status}</option>)}
                          </select>
                          <button
                            className="btn btn-secondary btn-xs"
                            style={{ color: 'hsl(0, 85%, 65%)', padding: '2px 6px' }}
                            title="Cancel Workshop"
                            onClick={() => handleDeleteTrainingProgram(prog.id, prog.title)}
                          >
                            <XCircle size={12} />
                          </button>
                        </div>
                      </div>

                      <h3 style={{ fontSize: 15, fontWeight: 700, margin: '6px 0 6px', lineHeight: 1.3 }}>{prog.title}</h3>

                      {prog.description && (
                        <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '0 0 10px', lineHeight: 1.4 }}>
                          {prog.description}
                        </p>
                      )}

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                        <div>👨‍🏫 Trainer: <strong style={{ color: 'var(--color-foreground)' }}>{prog.trainer || 'Master Artisan'}</strong></div>
                        {prog.location && <div>📍 Location: <strong>{prog.location}</strong></div>}
                        <div>Branch: <strong>{prog.branch?.name || 'Company-wide'}</strong></div>
                        {(prog.startDate || prog.endDate) && (
                          <div>
                            📅 Schedule: {prog.startDate ? new Date(prog.startDate).toISOString().slice(0, 10) : 'TBD'}
                            {prog.endDate ? ` to ${new Date(prog.endDate).toISOString().slice(0, 10)}` : ''}
                          </div>
                        )}
                      </div>
                    </div>

                    <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: 12 }}>
                      {/* Capacity & Enrollment Status */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                        <div style={{ fontSize: 12, fontWeight: 600 }}>
                          👥 {enrolledCount} / {capacity} Enrolled
                        </div>
                        {isFull ? (
                          <span style={{ fontSize: 11, fontWeight: 700, background: 'hsla(0, 85%, 50%, 0.2)', color: 'hsl(0, 85%, 65%)', border: '1px solid hsla(0, 85%, 50%, 0.4)', padding: '2px 8px', borderRadius: 4 }}>
                            FULL CAPACITY
                          </span>
                        ) : (
                          <span style={{ fontSize: 11, fontWeight: 600, background: 'hsla(142, 70%, 45%, 0.15)', color: 'hsl(142, 70%, 45%)', border: '1px solid hsla(142, 70%, 45%, 0.3)', padding: '2px 8px', borderRadius: 4 }}>
                            {availableSeats} seats available
                          </span>
                        )}
                      </div>

                      {/* Action Buttons */}
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ width: '100%', fontSize: 12 }}
                          onClick={() => {
                            setSelectedTrainingProgram(prog)
                            setModalType('trainingParticipants')
                          }}
                        >
                          <Users size={13} /> View Participants ({enrolledCount})
                        </button>
                        <button
                          className="btn btn-primary btn-sm"
                          style={{ width: '100%', fontSize: 12, opacity: isFull ? 0.6 : 1 }}
                          disabled={isFull}
                          title={isFull ? 'Training program is at full capacity' : 'Enroll an employee'}
                          onClick={() => {
                            setEnrollTargetProgram(prog)
                            setEnrollEmployeeId('')
                            setModalType('enrollTraining')
                          }}
                        >
                          <Plus size={13} /> Enroll Employee
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
          <section style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Award size={18} style={{ color: 'hsl(var(--primary))' }} />
                  <strong style={{ fontSize: 16 }}>Training Reports & Compliance Records</strong>
                </div>
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                  Participant progress, session attendance, assessment scores, and accredited certificates
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => void refetchTrainingReport()}
                  disabled={isTrainingReportLoading}
                  style={{ display: 'flex', alignItems: 'center', gap: 5 }}
                >
                  <RefreshCw size={13} className={isTrainingReportLoading ? 'animate-spin' : ''} /> Refresh
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleExportTrainingReport}
                  disabled={!filteredTrainingReport.length}
                  style={{ display: 'flex', alignItems: 'center', gap: 5 }}
                >
                  <Download size={13} /> Export Filtered CSV ({filteredTrainingReport.length})
                </button>
              </div>
            </div>

            {/* Summary Metric Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
              <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '10px 14px' }}>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600, textTransform: 'uppercase' }}>Total Enrollments</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 2 }}>{trainingReportStats.total}</div>
              </div>
              <div style={{ background: 'var(--color-background)', border: '1px solid color-mix(in srgb, hsl(38, 92%, 50%) 30%, transparent)', borderRadius: 6, padding: '10px 14px' }}>
                <div style={{ fontSize: 11, color: 'hsl(38, 92%, 50%)', fontWeight: 600, textTransform: 'uppercase' }}>Enrolled (New)</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: 'hsl(38, 92%, 50%)', marginTop: 2 }}>{trainingReportStats.enrolled}</div>
              </div>
              <div style={{ background: 'var(--color-background)', border: '1px solid color-mix(in srgb, hsl(210, 80%, 55%) 30%, transparent)', borderRadius: 6, padding: '10px 14px' }}>
                <div style={{ fontSize: 11, color: 'hsl(210, 85%, 60%)', fontWeight: 600, textTransform: 'uppercase' }}>In Progress / Attended</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: 'hsl(210, 85%, 60%)', marginTop: 2 }}>{trainingReportStats.inProgress}</div>
              </div>
              <div style={{ background: 'var(--color-background)', border: '1px solid color-mix(in srgb, hsl(142, 70%, 45%) 30%, transparent)', borderRadius: 6, padding: '10px 14px' }}>
                <div style={{ fontSize: 11, color: 'hsl(142, 70%, 45%)', fontWeight: 600, textTransform: 'uppercase' }}>Completed / Certified</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: 'hsl(142, 70%, 45%)', marginTop: 2 }}>{trainingReportStats.completed}</div>
              </div>
              <div style={{ background: 'var(--color-background)', border: '1px solid color-mix(in srgb, hsl(var(--destructive)) 30%, transparent)', borderRadius: 6, padding: '10px 14px' }}>
                <div style={{ fontSize: 11, color: 'hsl(var(--destructive))', fontWeight: 600, textTransform: 'uppercase' }}>Failed / Cancelled</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: 'hsl(var(--destructive))', marginTop: 2 }}>{trainingReportStats.failed}</div>
              </div>
            </div>

            {/* Filter Toolbar */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8, background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 12 }}>
              {/* Search */}
              <input
                type="text"
                placeholder="🔍 Search employee or workshop..."
                value={trainingReportSearch}
                onChange={(e) => setTrainingReportSearch(e.target.value)}
                className="input"
                style={{ fontSize: 12 }}
              />

              {/* Training Program filter */}
              <select
                className="input"
                value={trainingReportProgramId}
                onChange={(e) => setTrainingReportProgramId(e.target.value)}
                style={{ fontSize: 12 }}
              >
                <option value="">All Training Programs</option>
                {trainingPrograms.map((p: any) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>

              {/* Department filter */}
              <select
                className="input"
                value={trainingReportDepartmentId}
                onChange={(e) => setTrainingReportDepartmentId(e.target.value)}
                style={{ fontSize: 12 }}
              >
                <option value="">All Departments</option>
                {departments.map((item: any) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>

              {/* Designation filter */}
              <select
                className="input"
                value={trainingReportDesignationId}
                onChange={(e) => setTrainingReportDesignationId(e.target.value)}
                style={{ fontSize: 12 }}
              >
                <option value="">All Designations</option>
                {designations.map((item: any) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>

              {/* Branch filter */}
              <select
                className="input"
                value={trainingReportBranchId}
                onChange={(e) => setTrainingReportBranchId(e.target.value)}
                style={{ fontSize: 12 }}
              >
                <option value="">All Branches</option>
                {activeBranches.map((item: any) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>

              {/* Completion Status filter */}
              <select
                className="input"
                value={trainingReportStatusFilter}
                onChange={(e) => setTrainingReportStatusFilter(e.target.value)}
                style={{ fontSize: 12 }}
              >
                <option value="">All Completion Statuses</option>
                <option value="ENROLLED">ENROLLED</option>
                <option value="ATTENDED">ATTENDED (In Progress)</option>
                <option value="COMPLETED">COMPLETED</option>
                <option value="CERTIFIED">CERTIFIED</option>
                <option value="FAILED">FAILED</option>
                <option value="CANCELLED">CANCELLED</option>
              </select>

              {/* Start Date */}
              <input
                type="date"
                title="Filter by Program Start Date"
                value={trainingReportStartDate}
                onChange={(e) => setTrainingReportStartDate(e.target.value)}
                className="input"
                style={{ fontSize: 12 }}
              />

              {/* End Date */}
              <input
                type="date"
                title="Filter by Program End Date"
                value={trainingReportEndDate}
                onChange={(e) => setTrainingReportEndDate(e.target.value)}
                className="input"
                style={{ fontSize: 12 }}
              />
            </div>

            {(trainingReportSearch || trainingReportProgramId || trainingReportDepartmentId || trainingReportDesignationId || trainingReportBranchId || trainingReportStatusFilter || trainingReportStartDate || trainingReportEndDate) && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  Showing <strong>{filteredTrainingReport.length}</strong> of <strong>{trainingReport.length}</strong> records
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-xs"
                  onClick={() => {
                    setTrainingReportSearch('')
                    setTrainingReportProgramId('')
                    setTrainingReportDepartmentId('')
                    setTrainingReportDesignationId('')
                    setTrainingReportBranchId('')
                    setTrainingReportStatusFilter('')
                    setTrainingReportStartDate('')
                    setTrainingReportEndDate('')
                  }}
                  style={{ display: 'flex', alignItems: 'center', gap: 4 }}
                >
                  <X size={12} /> Clear All Filters
                </button>
              </div>
            )}

            {/* Table with Sticky Container */}
            <StickyTableContainer
              maxHeight="calc(100vh - 280px)"
              scrollbarLabel="Training Reports horizontal scrollbar"
              style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6 }}
            >
              <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ textAlign: 'left', background: 'var(--color-muted)', borderBottom: '1px solid var(--color-border)' }}>
                    <th style={{ padding: '10px 12px', fontWeight: 600, minWidth: 200, whiteSpace: 'nowrap' }}>Employee</th>
                    <th style={{ padding: '10px 12px', fontWeight: 600, minWidth: 160, whiteSpace: 'nowrap' }}>Department</th>
                    <th style={{ padding: '10px 12px', fontWeight: 600, minWidth: 180, whiteSpace: 'nowrap' }}>Designation</th>
                    <th style={{ padding: '10px 12px', fontWeight: 600, minWidth: 140, whiteSpace: 'nowrap' }}>Branch</th>
                    <th style={{ padding: '10px 12px', fontWeight: 600, minWidth: 240, whiteSpace: 'nowrap' }}>Training Program</th>
                    <th style={{ padding: '10px 12px', fontWeight: 600, minWidth: 130, whiteSpace: 'nowrap' }}>Completion</th>
                    <th style={{ padding: '10px 12px', fontWeight: 600, minWidth: 120, whiteSpace: 'nowrap' }}>Attendance</th>
                    <th style={{ padding: '10px 12px', fontWeight: 600, minWidth: 130, whiteSpace: 'nowrap' }}>Assessment</th>
                    <th style={{ padding: '10px 12px', fontWeight: 600, minWidth: 140, whiteSpace: 'nowrap' }}>Certificate</th>
                    <th style={{ padding: '10px 12px', fontWeight: 600, textAlign: 'right', minWidth: 200, whiteSpace: 'nowrap' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTrainingReport.map((row: any) => {
                    const empName = row.employee?.name || `Employee #${row.employeeId}`
                    const deptName = row.employee?.department?.name || (row.employee?.isKarigar ? 'Manufacturing & Goldsmithing' : '—')
                    const desigName = row.employee?.designation?.name || row.employee?.specialization || (row.employee?.isKarigar ? 'Master Artisan' : '—')
                    const branchName = row.employee?.branch?.name || row.trainingProgram?.branch?.name || 'Main Branch'
                    const programTitle = row.trainingProgram?.title || 'Workshop'
                    const attStatus = row.attendanceStatus || 'ENROLLED'
                    const certStatus = row.certificateStatus || (row.certificates?.length ? 'ACTIVE' : 'NOT_ISSUED')
                    const assessmentResult = row.assessment?.result || 'Pending'
                    const score = row.assessment?.marks != null ? Number(row.assessment.marks) : (row.score != null ? Number(row.score) : null)

                    return (
                      <tr
                        key={row.id}
                        style={{ borderBottom: '1px solid var(--color-border)', transition: 'background 0.15s ease' }}
                        className="hover:bg-muted/40"
                      >
                        <td style={{ padding: '10px 12px' }}>
                          <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{empName}</div>
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                            {row.employee?.phone || row.employee?.email || ''}
                          </div>
                        </td>
                        <td style={{ padding: '10px 12px', color: 'var(--color-foreground)' }}>{deptName}</td>
                        <td style={{ padding: '10px 12px', color: 'var(--color-muted-foreground)' }}>{desigName}</td>
                        <td style={{ padding: '10px 12px', color: 'var(--color-muted-foreground)' }}>{branchName}</td>
                        <td style={{ padding: '10px 12px' }}>
                          <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{programTitle}</div>
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'flex', gap: 6, marginTop: 2 }}>
                            <span style={{ background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)', color: 'hsl(var(--primary))', padding: '1px 5px', borderRadius: 3, fontSize: 10, fontWeight: 600 }}>
                              {row.trainingProgram?.category || 'CRAFTSMANSHIP'}
                            </span>
                            {row.trainingProgram?.startDate && (
                              <span>{String(row.trainingProgram.startDate).slice(0, 10)}</span>
                            )}
                          </div>
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '2px 8px',
                              borderRadius: 4,
                              fontSize: 11,
                              fontWeight: 600,
                              background:
                                attStatus === 'COMPLETED'
                                  ? 'color-mix(in srgb, hsl(142, 60%, 45%) 18%, transparent)'
                                  : attStatus === 'ATTENDED'
                                  ? 'color-mix(in srgb, hsl(210, 80%, 55%) 18%, transparent)'
                                  : attStatus === 'CANCELLED'
                                  ? 'color-mix(in srgb, hsl(var(--destructive)) 18%, transparent)'
                                  : 'color-mix(in srgb, hsl(38, 92%, 50%) 18%, transparent)',
                              color:
                                attStatus === 'COMPLETED'
                                  ? 'hsl(142, 60%, 42%)'
                                  : attStatus === 'ATTENDED'
                                  ? 'hsl(210, 85%, 55%)'
                                  : attStatus === 'CANCELLED'
                                  ? 'hsl(var(--destructive))'
                                  : 'hsl(38, 92%, 50%)',
                            }}
                          >
                            {attStatus}
                          </span>
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <div style={{ fontWeight: 600 }}>{row.attendancePercentage ?? 0}%</div>
                          <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>
                            {row.attendances?.length ?? 0} session(s)
                          </div>
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '2px 8px',
                              borderRadius: 4,
                              fontSize: 11,
                              fontWeight: 600,
                              background:
                                assessmentResult === 'PASS'
                                  ? 'color-mix(in srgb, hsl(142, 60%, 45%) 18%, transparent)'
                                  : assessmentResult === 'FAIL'
                                  ? 'color-mix(in srgb, hsl(var(--destructive)) 18%, transparent)'
                                  : 'hsl(var(--muted))',
                              color:
                                assessmentResult === 'PASS'
                                  ? 'hsl(142, 60%, 42%)'
                                  : assessmentResult === 'FAIL'
                                  ? 'hsl(var(--destructive))'
                                  : 'var(--color-muted-foreground)',
                            }}
                          >
                            {assessmentResult} {score != null ? `(${score}%)` : ''}
                          </span>
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '2px 8px',
                                borderRadius: 4,
                                fontSize: 11,
                                fontWeight: 600,
                                background:
                                  certStatus === 'ACTIVE'
                                    ? 'color-mix(in srgb, hsl(142, 60%, 45%) 18%, transparent)'
                                    : certStatus === 'EXPIRED'
                                    ? 'color-mix(in srgb, hsl(var(--destructive)) 18%, transparent)'
                                    : 'hsl(var(--muted))',
                                color:
                                  certStatus === 'ACTIVE'
                                    ? 'hsl(142, 60%, 42%)'
                                    : certStatus === 'EXPIRED'
                                    ? 'hsl(var(--destructive))'
                                    : 'var(--color-muted-foreground)',
                              }}
                            >
                              {certStatus === 'ACTIVE' ? 'Active' : certStatus === 'EXPIRED' ? 'Expired' : 'Not Issued'}
                            </span>
                            {row.certificates?.[0] && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-xs"
                                style={{ padding: '2px 5px' }}
                                title={`Download ${row.certificates[0].fileName}`}
                                onClick={() => handleDownloadTrainingCertificate(row.certificates[0])}
                              >
                                <Download size={11} />
                              </button>
                            )}
                          </div>
                          {row.certificates?.[0]?.expiryDate && (
                            <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                              exp: {String(row.certificates[0].expiryDate).slice(0, 10)}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: 4, alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-xs"
                              style={{ padding: '3px 7px', fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 }}
                              title="View Details"
                              onClick={() => {
                                setSelectedEnrollmentRow(row)
                                setModalType('trainingEnrollmentDetails')
                              }}
                            >
                              <Eye size={11} /> Details
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-xs"
                              style={{ padding: '3px 7px', fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 }}
                              title="Edit Enrollment"
                              onClick={() => {
                                setSelectedEnrollmentRow(row)
                                setModalType('editTrainingEnrollment')
                              }}
                            >
                              <Edit2 size={11} /> Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-xs"
                              style={{ padding: '3px 7px', fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 }}
                              title="Manage Attendance"
                              onClick={() => {
                                setSelectedEnrollmentRow(row)
                                setEnrollmentAttendanceDate(row.trainingProgram?.startDate?.slice(0, 10) || new Date().toISOString().slice(0, 10))
                                setEnrollmentAttendanceStatus('PRESENT')
                                setEnrollmentCheckIn('09:00')
                                setEnrollmentCheckOut('17:00')
                                setEnrollmentAttendanceNotes('')
                                setModalType('manageTrainingEnrollmentAttendance')
                              }}
                            >
                              <CalendarCheck size={11} /> Attendance
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-xs"
                              style={{ padding: '3px 7px', fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 }}
                              title="Update Assessment"
                              onClick={() => {
                                setSelectedEnrollmentRow(row)
                                setEnrollmentAssessmentMarks(row.assessment?.marks != null ? String(row.assessment.marks) : (row.score != null ? String(row.score) : ''))
                                setEnrollmentAssessmentMaxMarks('100')
                                setEnrollmentAssessmentResult(row.assessment?.result || 'PASS')
                                setEnrollmentAssessmentEvaluator(row.trainingProgram?.trainer || '')
                                setEnrollmentAssessmentFeedback(row.assessment?.trainerFeedback || '')
                                setEnrollmentAssessmentDate(row.assessment?.completedAt?.slice(0, 10) || new Date().toISOString().slice(0, 10))
                                setModalType('updateTrainingEnrollmentAssessment')
                              }}
                            >
                              <Award size={11} /> Assessment
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-xs"
                              style={{ padding: '3px 7px', fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 }}
                              title="Manage Certificate"
                              onClick={() => {
                                setSelectedEnrollmentRow(row)
                                setEnrollmentCertFile(null)
                                setEnrollmentCertIssueDate(new Date().toISOString().slice(0, 10))
                                setEnrollmentCertExpiryDate('')
                                setModalType('manageTrainingEnrollmentCertificate')
                              }}
                            >
                              <FileText size={11} /> Certificate
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                  {!filteredTrainingReport.length && (
                    <tr>
                      <td colSpan={10} style={{ padding: 24, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                        {isTrainingReportLoading ? 'Loading training report…' : 'No training records found matching the active filters.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </StickyTableContainer>
          </section>
        </div>
      )}

      {/* ─── TAB 11: DOCUMENTS ──────────────────────────────────────────── */}
      {activeTab === 'documents' && (() => {
        const totalDocs = documents.length
        const verifiedDocs = documents.filter((d: any) => d.verified).length
        const pendingDocs = documents.filter((d: any) => !d.verified && d.status !== 'REJECTED').length
        const onboardingDocs = documents.filter((d: any) => d.source === 'ONBOARDING').length
        const repositoryDocs = documents.filter((d: any) => d.source !== 'ONBOARDING').length

        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <FileText size={18} style={{ color: 'hsl(var(--primary))' }} />
                  Employee Documents & Collected KYC Repository
                </h3>
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                  Centralized repository for all collected candidate KYC, employee contracts, NDAs, and compliance files
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => void refetchDocuments()}
                  disabled={isDocsLoading}
                >
                  <RotateCcw size={13} className={isDocsLoading ? 'spin' : ''} /> Refresh
                </button>
                <button className="btn btn-primary btn-sm" onClick={() => { setUploadDocTargetEmployeeId(null); setModalType('doc'); }}>
                  <Plus size={14} /> Add Document Record
                </button>
              </div>
            </div>

            {/* KPI Summary Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
              <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 14 }}>
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Total Collected Documents</div>
                <div style={{ fontSize: 24, fontWeight: 700, color: 'hsl(var(--primary))', marginTop: 4 }}>{totalDocs}</div>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Across all staff & candidates</div>
              </div>
              <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 14 }}>
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Verified Documents</div>
                <div style={{ fontSize: 24, fontWeight: 700, color: 'hsl(142, 60%, 45%)', marginTop: 4 }}>{verifiedDocs}</div>
                <div style={{ fontSize: 11, color: 'hsl(142, 60%, 42%)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                  <CheckCircle2 size={12} /> Compliance approved
                </div>
              </div>
              <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 14 }}>
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Pending Verification</div>
                <div style={{ fontSize: 24, fontWeight: 700, color: pendingDocs > 0 ? 'hsl(38, 92%, 50%)' : 'hsl(142, 60%, 45%)', marginTop: 4 }}>{pendingDocs}</div>
                <div style={{ fontSize: 11, color: pendingDocs > 0 ? 'hsl(38, 92%, 50%)' : 'var(--color-muted-foreground)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                  <AlertCircle size={12} /> {pendingDocs > 0 ? 'Awaiting reviewer check' : 'All up to date'}
                </div>
              </div>
              <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 14 }}>
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Onboarding KYC Uploads</div>
                <div style={{ fontSize: 24, fontWeight: 700, color: '#a855f7', marginTop: 4 }}>{onboardingDocs}</div>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Submitted by candidates</div>
              </div>
            </div>

            {/* View Header & Source Navigation */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, borderBottom: '1px solid var(--color-border)', paddingBottom: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--color-foreground)' }}>
                  <Users size={16} style={{ color: 'hsl(var(--primary))' }} />
                  Employee Document Dossiers ({employeeDossiers.length})
                </span>
                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                  • Grouped by staff member & candidate with integrated KYC gallery
                </span>
              </div>

              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={`btn btn-xs ${docSourceFilter === 'all' ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ fontSize: 11, height: 26 }}
                  onClick={() => setDocSourceFilter('all')}
                >
                  All Sources ({totalDocs})
                </button>
                <button
                  type="button"
                  className={`btn btn-xs ${docSourceFilter === 'repository' ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ fontSize: 11, height: 26 }}
                  onClick={() => setDocSourceFilter('repository')}
                >
                  Repository ({repositoryDocs})
                </button>
                <button
                  type="button"
                  className={`btn btn-xs ${docSourceFilter === 'onboarding' ? 'btn-primary' : 'btn-ghost'}`}
                  style={{ fontSize: 11, height: 26 }}
                  onClick={() => setDocSourceFilter('onboarding')}
                >
                  Onboarding KYC ({onboardingDocs})
                </button>
              </div>
            </div>

            {/* Filter and Search Bar */}
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 12, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, alignItems: 'center' }}>
              <div style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
                <input
                  type="text"
                  placeholder="Search name, doc, or number..."
                  value={docSearch}
                  onChange={(e) => setDocSearch(e.target.value)}
                  className="input"
                  style={{ width: '100%', paddingLeft: 30, fontSize: 12 }}
                />
              </div>

              <select
                className="input"
                style={{ width: '100%', fontSize: 12 }}
                value={docTypeFilter}
                onChange={(e) => setDocTypeFilter(e.target.value)}
              >
                <option value="ALL">All Document Types</option>
                <option value="AADHAAR">Aadhaar (Card & Front/Back)</option>
                <option value="PAN">PAN (Card & Front/Back)</option>
                <option value="BANK_PROOF">Bank Passbook / Statement</option>
                <option value="PHOTO">Passport Photo</option>
                <option value="CONTRACT">Employment Contract</option>
                <option value="NDA">NDA</option>
                <option value="PASSPORT">Passport</option>
                <option value="CERTIFICATE">Certificate / Diploma</option>
                <option value="OTHER">Other Documents</option>
              </select>

              <select
                className="input"
                style={{ width: '100%', fontSize: 12 }}
                value={docStatusFilter}
                onChange={(e) => setDocStatusFilter(e.target.value)}
              >
                <option value="ALL">All Verification Statuses</option>
                <option value="VERIFIED">Verified Only</option>
                <option value="PENDING">Pending Verification Only</option>
                <option value="REJECTED">Rejected Only</option>
              </select>

              <select
                className="input"
                style={{ width: '100%', fontSize: 12 }}
                value={docEmployeeFilter}
                onChange={(e) => setDocEmployeeFilter(e.target.value)}
              >
                <option value="ALL">All Employees</option>
                {employees.map((e: any) => (
                  <option key={e.id} value={e.id}>{e.name}</option>
                ))}
              </select>
            </div>

            {/* Document Table */}
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, overflow: 'hidden' }}>
              <StickyTableContainer>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                  <thead>
                    <tr>
                      <th style={TH}>EMPLOYEE / CANDIDATE</th>
                      <th style={TH}>DESIGNATION & DEPARTMENT</th>
                      <th style={TH}>BRANCH</th>
                      <th style={TH}>DOCUMENTS COLLECTED</th>
                      <th style={TH}>KYC COMPLIANCE</th>
                      <th style={{ ...TH, textAlign: 'right' }}>ACTION</th>
                    </tr>
                  </thead>
                  <tbody>
                    {isDocsLoading ? (
                      <tr>
                        <td colSpan={6} style={{ padding: 28, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                          <Loader2 size={24} className="spin" style={{ margin: '0 auto 8px', display: 'block', color: 'hsl(var(--primary))' }} />
                          Loading employee document dossiers...
                        </td>
                      </tr>
                    ) : filteredEmployeeDossiers.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ padding: 28, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                          No employee profiles found matching the active filters.
                        </td>
                      </tr>
                    ) : (
                      filteredEmployeeDossiers.map((dossier) => (
                        <tr key={dossier.key} style={{ borderTop: '1px solid var(--color-border)' }}>
                          <td style={{ ...TD, fontWeight: 600 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <div
                                style={{
                                  width: 36,
                                  height: 36,
                                  borderRadius: '50%',
                                  background: dossier.isCandidate ? 'rgba(168, 85, 247, 0.2)' : 'rgba(217, 119, 6, 0.2)',
                                  color: dossier.isCandidate ? '#c084fc' : 'hsl(var(--primary))',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontSize: 12,
                                  fontWeight: 700,
                                  flexShrink: 0,
                                  border: dossier.isCandidate ? '1px solid rgba(168, 85, 247, 0.4)' : '1px solid rgba(217, 119, 6, 0.4)',
                                }}
                              >
                                {(dossier.name || 'EM').split(' ').map((p: string) => p[0]).filter(Boolean).slice(0, 2).join('').toUpperCase()}
                              </div>
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <span style={{ fontSize: 13, fontWeight: 700 }}>{dossier.name}</span>
                                  {dossier.isCandidate && (
                                    <span style={{ fontSize: 10, padding: '1px 5px', borderRadius: 3, background: 'rgba(168, 85, 247, 0.15)', color: '#c084fc', border: '1px solid rgba(168, 85, 247, 0.3)' }}>
                                      Candidate
                                    </span>
                                  )}
                                </div>
                                {dossier.email && (
                                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 400 }}>
                                    {dossier.email}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td style={TD}>
                            <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>
                              {dossier.designationName || 'Staff Member'}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                              {dossier.departmentName || 'Jewellery Operations'}
                            </div>
                          </td>
                          <td style={TD}>
                            <span style={{ fontSize: 12, color: 'var(--color-foreground)' }}>
                              {dossier.branchName || 'All Branches / HQ'}
                            </span>
                          </td>
                          <td style={TD}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                  padding: '2px 8px',
                                  borderRadius: 12,
                                  fontSize: 11,
                                  fontWeight: 600,
                                  background: dossier.totalCount > 0 ? 'rgba(59, 130, 246, 0.15)' : 'rgba(255, 255, 255, 0.05)',
                                  color: dossier.totalCount > 0 ? '#60a5fa' : 'var(--color-muted-foreground)',
                                  border: dossier.totalCount > 0 ? '1px solid rgba(59, 130, 246, 0.3)' : '1px solid var(--color-border)',
                                }}
                              >
                                <FileText size={11} /> {dossier.totalCount} {dossier.totalCount === 1 ? 'Document' : 'Documents'}
                              </span>
                              {dossier.docs.slice(0, 3).map((d: any) => (
                                <span
                                  key={d.id}
                                  style={{
                                    fontSize: 10,
                                    padding: '1px 5px',
                                    borderRadius: 3,
                                    background: 'rgba(255, 255, 255, 0.05)',
                                    color: 'var(--color-muted-foreground)',
                                    border: '1px solid var(--color-border)',
                                  }}
                                >
                                  {d.documentType.replace(/_/g, ' ')}
                                </span>
                              ))}
                              {dossier.docs.length > 3 && (
                                <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>
                                  +{dossier.docs.length - 3} more
                                </span>
                              )}
                            </div>
                          </td>
                          <td style={TD}>
                            {dossier.totalCount === 0 ? (
                              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                                No documents yet
                              </span>
                            ) : dossier.pendingCount === 0 ? (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                  padding: '2px 8px',
                                  borderRadius: 12,
                                  fontSize: 11,
                                  fontWeight: 600,
                                  background: 'rgba(16, 185, 129, 0.15)',
                                  color: '#34d399',
                                  border: '1px solid rgba(16, 185, 129, 0.3)',
                                }}
                              >
                                <CheckCircle2 size={12} /> {dossier.totalCount} Verified
                              </span>
                            ) : (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                  padding: '2px 8px',
                                  borderRadius: 12,
                                  fontSize: 11,
                                  fontWeight: 600,
                                  background: 'rgba(245, 158, 11, 0.15)',
                                  color: '#fbbf24',
                                  border: '1px solid rgba(245, 158, 11, 0.3)',
                                }}
                              >
                                <AlertCircle size={12} /> {dossier.pendingCount} Pending Check
                              </span>
                            )}
                          </td>
                          <td style={{ ...TD, textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px', fontSize: 12, fontWeight: 600 }}
                                onClick={() => setViewingDossier(dossier)}
                                title="View all images and documents for this employee"
                              >
                                <Eye size={13} style={{ color: 'hsl(var(--primary))' }} /> View Documents ({dossier.totalCount})
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                style={{ padding: '4px 6px' }}
                                onClick={() => {
                                  setUploadDocTargetEmployeeId(dossier.employeeId || '')
                                  setModalType('doc')
                                }}
                                title="Upload Document for this Employee"
                              >
                                <Plus size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </StickyTableContainer>
            </div>
          </div>
        )
      })()}

      {/* ─── TAB 12: SHIFTS ─────────────────────────────────────────────── */}
      {activeTab === 'shifts' && (() => {
        const activeWeek = getWeekRange(shiftWeekOffset)
        const isViewingNextWeek = shiftWeekOffset === 1

        // Active employees list
        const activeStaff = employees.filter((e: any) => e.status !== 'TERMINATED' && e.status !== 'REJECTED')

        // Filtered staff list for the weekly roster
        const q = shiftSearch.trim().toLowerCase()
        const filteredStaff = activeStaff.filter((emp: any) => {
          if (q) {
            const name = emp.name || ''
            const phone = emp.phone || ''
            const dept = emp.department?.name || ''
            const desig = emp.designation?.name || ''
            if (![name, phone, dept, desig].some((v) => v.toLowerCase().includes(q))) {
              return false
            }
          }
          if (shiftDeptFilter !== 'ALL') {
            const dId = emp.departmentId || emp.department?.id
            if (dId !== shiftDeptFilter) return false
          }
          if (shiftDesigFilter !== 'ALL') {
            const desId = emp.designationId || emp.designation?.id
            if (desId !== shiftDesigFilter) return false
          }
          return true
        })

        // Helper to find shift assigned to an employee on a given date (YYYY-MM-DD)
        const getShiftForEmployeeOnDate = (empId: string, dateStr: string) => {
          const match = employeeShifts.find((es: any) => {
            if (es.employeeId !== empId) return false
            const fromStr = es.effectiveFrom ? new Date(es.effectiveFrom).toISOString().slice(0, 10) : ''
            const toStr = es.effectiveTo ? new Date(es.effectiveTo).toISOString().slice(0, 10) : ''
            if (fromStr && fromStr > dateStr) return false
            if (toStr && toStr < dateStr) return false
            return true
          })
          return match
        }

        // Filtered allocations for table view
        const filteredAllocations = employeeShifts.filter((es: any) => {
          if (q) {
            const name = es.employee?.name || ''
            const phone = es.employee?.phone || ''
            const shiftName = es.shiftMaster?.name || ''
            const dept = es.employee?.department?.name || ''
            const desig = es.employee?.designation?.name || ''
            if (![name, phone, shiftName, dept, desig].some((v) => v.toLowerCase().includes(q))) {
              return false
            }
          }
          if (shiftDeptFilter !== 'ALL') {
            const dId = es.employee?.departmentId || es.employee?.department?.id
            if (dId !== shiftDeptFilter) return false
          }
          if (shiftDesigFilter !== 'ALL') {
            const desId = es.employee?.designationId || es.employee?.designation?.id
            if (desId !== shiftDesigFilter) return false
          }
          return true
        })

        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* Top Command Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Clock size={18} style={{ color: 'hsl(var(--primary))' }} />
                  Shift Configurations & Weekly Rosters
                </h3>
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                  Showroom schedules, vault rotations, and one-click Monday–Sunday shift allocation.
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleOpenAllocateNextWeekModal}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontWeight: 700,
                    boxShadow: '0 0 12px hsla(38, 95%, 50%, 0.25)',
                  }}
                >
                  <Sparkles size={14} /> Allocate Next Week (Mon – Sun)
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setModalType('assignShift')}
                  style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  <Plus size={14} /> Assign Employee
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setModalType('shift')}
                  style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  <Plus size={14} /> Create Shift
                </button>
              </div>
            </div>

            {/* Shift Masters Summary Cards Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 12 }}>
              {shifts.length === 0 ? (
                <div style={{ gridColumn: '1 / -1', padding: 20, textAlign: 'center', color: 'var(--color-muted-foreground)', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6 }}>
                  No shift master configurations found. Click "Create Shift" to add your first showroom/workshop shift.
                </div>
              ) : (
                shifts.map((sh: any) => (
                  <div key={sh.id} style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 14 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: 'hsl(142, 70%, 55%)', textTransform: 'uppercase' }}>
                        Active Shift
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Grace {sh.graceMinutes ?? 15}m</span>
                    </div>
                    <h4 style={{ fontSize: 14, fontWeight: 600, margin: '6px 0 2px' }}>{sh.name}</h4>
                    <div style={{ fontSize: 12.5, color: 'hsl(var(--primary))', fontWeight: 600 }}>
                      {sh.startTime} – {sh.endTime}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                      {sh._count?.employeeShifts ?? 0} Staff assigned
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Weekly Roster Toolbar & Filters */}
            <div
              style={{
                background: 'var(--color-card)',
                border: '1px solid var(--color-border)',
                borderRadius: 6,
                padding: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                {/* View switcher */}
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${shiftViewMode === 'roster' ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setShiftViewMode('roster')}
                    style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}
                  >
                    <Calendar size={13} /> Weekly Roster (Mon – Sun)
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${shiftViewMode === 'allocations' ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setShiftViewMode('allocations')}
                    style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}
                  >
                    <FileSpreadsheet size={13} /> Allocation Records ({employeeShifts.length})
                  </button>
                </div>

                {/* Week Navigation (Active for Roster view) */}
                {shiftViewMode === 'roster' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setShiftWeekOffset((prev) => prev - 1)}
                      style={{ padding: '4px 8px' }}
                      title="Previous Week"
                    >
                      <ChevronLeft size={14} />
                    </button>

                    <div
                      style={{
                        padding: '4px 10px',
                        background: 'hsl(var(--muted))',
                        border: '1px solid var(--color-border)',
                        borderRadius: 4,
                        fontSize: 12,
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      {isViewingNextWeek ? (
                        <span style={badgeStyle('ACTIVE')}>⭐ NEXT WEEK</span>
                      ) : shiftWeekOffset === 0 ? (
                        <span style={badgeStyle('PENDING')}>CURRENT WEEK</span>
                      ) : null}
                      <span>
                        Mon {fmtDate(activeWeek.mondayDate)} – Sun {fmtDate(activeWeek.sundayDate)}
                      </span>
                    </div>

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setShiftWeekOffset((prev) => prev + 1)}
                      style={{ padding: '4px 8px' }}
                      title="Next Week"
                    >
                      <ChevronRight size={14} />
                    </button>

                    {!isViewingNextWeek && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setShiftWeekOffset(1)}
                        style={{ fontSize: 11, padding: '4px 8px' }}
                      >
                        Jump to Next Week
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Filters row */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end', paddingTop: 4, borderTop: '1px solid var(--color-border)' }}>
                {/* Search */}
                <div style={{ flex: '1 1 200px', minWidth: 180 }}>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                    SEARCH STAFF
                  </label>
                  <div style={{ position: 'relative' }}>
                    <Search
                      size={13}
                      style={{
                        position: 'absolute',
                        left: 10,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: 'var(--color-muted-foreground)',
                        pointerEvents: 'none',
                      }}
                    />
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Search employee, phone..."
                      value={shiftSearch}
                      onChange={(e) => setShiftSearch(e.target.value)}
                      style={{ paddingLeft: 30, height: 32, fontSize: 12, width: '100%' }}
                    />
                    {shiftSearch && (
                      <button
                        type="button"
                        onClick={() => setShiftSearch('')}
                        style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Department filter */}
                <div>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                    DEPARTMENT
                  </label>
                  <select
                    className="form-select"
                    value={shiftDeptFilter}
                    onChange={(e) => setShiftDeptFilter(e.target.value)}
                    style={{ height: 32, fontSize: 12 }}
                  >
                    <option value="ALL">All Departments</option>
                    {departments.map((d: any) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Designation filter */}
                <div>
                  <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                    DESIGNATION
                  </label>
                  <select
                    className="form-select"
                    value={shiftDesigFilter}
                    onChange={(e) => setShiftDesigFilter(e.target.value)}
                    style={{ height: 32, fontSize: 12 }}
                  >
                    <option value="ALL">All Designations</option>
                    {designations.map((des: any) => (
                      <option key={des.id} value={des.id}>
                        {des.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Reset filters */}
                {(shiftSearch || shiftDeptFilter !== 'ALL' || shiftDesigFilter !== 'ALL') && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setShiftSearch('')
                      setShiftDeptFilter('ALL')
                      setShiftDesigFilter('ALL')
                    }}
                    style={{ display: 'flex', alignItems: 'center', gap: 6, height: 32 }}
                  >
                    <RotateCcw size={12} /> Clear Filters
                  </button>
                )}
              </div>
            </div>

            {/* VIEW 1: WEEKLY ROSTER GRID (MON TO SUN) */}
            {shiftViewMode === 'roster' && (
              <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, overflow: 'hidden' }}>
                <div style={{ padding: '10px 16px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h4 style={{ fontSize: 13, fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Calendar size={14} style={{ color: 'hsl(var(--primary))' }} />
                    Weekly Roster Grid: Mon {fmtDate(activeWeek.mondayDate)} – Sun {fmtDate(activeWeek.sundayDate)}
                  </h4>
                  <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    Showing {filteredStaff.length} employees
                  </div>
                </div>

                <StickyTableContainer maxHeight="calc(100vh - 300px)">
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 12.5 }}>
                    <thead>
                      <tr>
                        <th style={{ ...TH, position: 'sticky', left: 0, zIndex: 12, background: 'hsl(var(--muted))', minWidth: 180 }}>EMPLOYEE</th>
                        <th style={{ ...TH, minWidth: 140 }}>DEPARTMENT</th>
                        <th style={{ ...TH, minWidth: 140 }}>DESIGNATION</th>
                        {activeWeek.days.map((d, i) => (
                          <th
                            key={d.dateStr}
                            style={{
                              ...TH,
                              minWidth: 120,
                              textAlign: 'center',
                              background: i === 6 ? 'color-mix(in srgb, hsl(var(--primary)) 8%, hsl(var(--muted)))' : undefined,
                            }}
                          >
                            <div>{d.shortName.toUpperCase()}</div>
                            <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', fontWeight: 400 }}>
                              {d.date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredStaff.length === 0 ? (
                        <tr>
                          <td colSpan={10} style={{ padding: 32, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                            No employees match your filter criteria.
                          </td>
                        </tr>
                      ) : (
                        filteredStaff.map((emp: any) => {
                          const deptName = emp.department?.name || 'Unassigned'
                          const desigName = emp.designation?.name || 'General Staff'
                          return (
                            <tr key={emp.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                              <td style={{ ...TD, position: 'sticky', left: 0, zIndex: 1, background: 'var(--color-card)' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                  <div
                                    style={{
                                      width: 26,
                                      height: 26,
                                      borderRadius: '50%',
                                      background: 'color-mix(in srgb, hsl(var(--primary)) 18%, transparent)',
                                      color: 'hsl(var(--primary))',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      fontSize: 10.5,
                                      fontWeight: 700,
                                      flexShrink: 0,
                                    }}
                                  >
                                    {getInitials(emp.name)}
                                  </div>
                                  <div>
                                    <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{emp.name}</div>
                                    {emp.phone && <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>{emp.phone}</div>}
                                  </div>
                                </div>
                              </td>
                              <td style={TD}>
                                <span style={{ fontSize: 11, background: 'hsl(var(--muted))', padding: '2px 6px', borderRadius: 4 }}>
                                  {deptName}
                                </span>
                              </td>
                              <td style={TD}>{desigName}</td>

                              {/* 7 Day Shift Columns */}
                              {activeWeek.days.map((dayObj, dayIdx) => {
                                const assigned = getShiftForEmployeeOnDate(emp.id, dayObj.dateStr)
                                const isSunday = dayIdx === 6
                                return (
                                  <td
                                    key={dayObj.dateStr}
                                    style={{
                                      ...TD,
                                      textAlign: 'center',
                                      background: isSunday ? 'color-mix(in srgb, hsl(var(--primary)) 4%, transparent)' : undefined,
                                    }}
                                  >
                                    {assigned ? (
                                      isSunday && assigned.shiftMaster?.weeklyOffDays === 'SUNDAY' ? (
                                        <span
                                          style={{
                                            display: 'inline-block',
                                            padding: '2px 6px',
                                            fontSize: 10.5,
                                            fontWeight: 600,
                                            borderRadius: 4,
                                            background: 'hsl(var(--muted))',
                                            color: 'var(--color-muted-foreground)',
                                          }}
                                        >
                                          Weekly Off
                                        </span>
                                      ) : (
                                        <div
                                          style={{
                                            padding: '4px 6px',
                                            borderRadius: 4,
                                            background: 'color-mix(in srgb, hsl(var(--primary)) 16%, transparent)',
                                            border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)',
                                            fontSize: 10.5,
                                            fontWeight: 600,
                                            color: 'hsl(var(--primary))',
                                            display: 'inline-block',
                                            maxWidth: 130,
                                          }}
                                          title={`${assigned.shiftMaster?.name}: ${assigned.shiftMaster?.startTime}–${assigned.shiftMaster?.endTime}`}
                                        >
                                          <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                            {assigned.shiftMaster?.name}
                                          </div>
                                          <div style={{ fontSize: 9.5, opacity: 0.85, fontWeight: 500 }}>
                                            {assigned.shiftMaster?.startTime}–{assigned.shiftMaster?.endTime}
                                          </div>
                                        </div>
                                      )
                                    ) : (
                                      <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', opacity: 0.5 }}>
                                        —
                                      </span>
                                    )}
                                  </td>
                                )
                              })}
                            </tr>
                          )
                        })
                      )}
                    </tbody>
                  </table>
                </StickyTableContainer>
              </div>
            )}

            {/* VIEW 2: ALLOCATIONS TABLE */}
            {shiftViewMode === 'allocations' && (
              <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, overflow: 'hidden' }}>
                <div style={{ padding: '10px 16px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h4 style={{ fontSize: 13, fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <FileSpreadsheet size={14} style={{ color: 'hsl(var(--primary))' }} />
                    Staff Shift Allocation Records
                  </h4>
                  <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    {filteredAllocations.length} records
                  </div>
                </div>

                <StickyTableContainer maxHeight="calc(100vh - 300px)">
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                    <thead>
                      <tr>
                        <th style={TH}>EMPLOYEE</th>
                        <th style={TH}>BRANCH</th>
                        <th style={TH}>DEPARTMENT</th>
                        <th style={TH}>DESIGNATION</th>
                        <th style={TH}>ASSIGNED SHIFT</th>
                        <th style={TH}>TIMINGS</th>
                        <th style={TH}>EFFECTIVE FROM</th>
                        <th style={TH}>EFFECTIVE TO</th>
                        <th style={TH}>STATUS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAllocations.length === 0 ? (
                        <tr>
                          <td colSpan={8} style={{ padding: 24, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                            No active shift allocations found. Click "Allocate Next Week" to generate schedules.
                          </td>
                        </tr>
                      ) : (
                        filteredAllocations.map((es: any) => {
                          const empName = es.employee?.name ?? es.employeeId
                          const deptName = es.employee?.department?.name || '-'
                          const desigName = es.employee?.designation?.name || '-'
                          const fromDateStr = es.effectiveFrom ? new Date(es.effectiveFrom).toISOString().slice(0, 10) : ''
                          const toDateStr = es.effectiveTo ? new Date(es.effectiveTo).toISOString().slice(0, 10) : ''
                          const nextWeek = getWeekRange(1)
                          const isNextWeek = fromDateStr === nextWeek.mondayStr && toDateStr === nextWeek.sundayStr

                          return (
                            <tr key={es.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                              <td style={{ ...TD, fontWeight: 600 }}>{empName}</td>
                              <td style={TD}>{deptName}</td>
                              <td style={TD}>{desigName}</td>
                              <td style={TD}>
                                <strong style={{ color: 'hsl(var(--primary))' }}>
                                  {es.shiftMaster?.name ?? es.shiftId}
                                </strong>
                              </td>
                              <td style={TD}>
                                {es.shiftMaster?.startTime ? `${es.shiftMaster.startTime} – ${es.shiftMaster.endTime}` : '-'}
                              </td>
                              <td style={TD}>{fmtDate(es.effectiveFrom)}</td>
                              <td style={TD}>{es.effectiveTo ? fmtDate(es.effectiveTo) : 'Active Ongoing'}</td>
                              <td style={TD}>
                                {isNextWeek ? (
                                  <span style={badgeStyle('ACTIVE')}>NEXT WEEK (MON – SUN)</span>
                                ) : !es.effectiveTo ? (
                                  <span style={badgeStyle('PRESENT')}>ACTIVE</span>
                                ) : (
                                  <span style={badgeStyle('PENDING')}>SCHEDULED</span>
                                )}
                              </td>
                            </tr>
                          )
                        })
                      )}
                    </tbody>
                  </table>
                </StickyTableContainer>
              </div>
            )}
          </div>
        )
      })()}

      {/* ─── TAB 13: EXPENSES & CLAIMS ──────────────────────────────────── */}
      {activeTab === 'expenses' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Receipt size={18} style={{ color: 'hsl(var(--primary))' }} />
                Employee Expenses, Claims & Reimbursements
              </h3>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                Fully integrated transaction-aware claims connected to HR, Sales, Procurement, Karigars, and Accounting General Ledger
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  const headers = ['Claim Number', 'Employee', 'Department', 'Designation', 'Branch', 'Title', 'Purpose', 'Category', 'Module', 'Reference', 'Amount', 'Tax', 'Approved Amount', 'Reimbursed Amount', 'Status', 'Date']
                  const rows = expenses.map((e: any) => [
                    e.claimNumber,
                    e.employee?.name || e.employeeId,
                    e.employee?.department?.name || '',
                    e.employee?.designation?.name || '',
                    e.branch?.name || e.employee?.branch?.name || '',
                    `"${(e.title || '').replace(/"/g, '""')}"`,
                    `"${(e.businessPurpose || '').replace(/"/g, '""')}"`,
                    e.category,
                    e.relatedModule || '',
                    e.relatedReference || '',
                    e.amount,
                    e.taxAmount || 0,
                    e.approvedAmount || '',
                    e.reimbursedAmount || '',
                    e.status,
                    e.expenseDate ? new Date(e.expenseDate).toLocaleDateString() : '',
                  ])
                  const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n')
                  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
                  const url = URL.createObjectURL(blob)
                  const link = document.createElement('a')
                  link.href = url
                  link.setAttribute('download', `JewelOS_Expense_Claims_${new Date().toISOString().slice(0, 10)}.csv`)
                  document.body.appendChild(link)
                  link.click()
                  document.body.removeChild(link)
                  URL.revokeObjectURL(url)
                  toast.success('Expense claims exported to CSV')
                }}
              >
                <Download size={14} /> Export CSV
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setSelectedExpenseEmployeeId('')
                  setSelectedExpenseModule('GENERAL')
                  setSelectedExpenseReference(null)
                  setSelectedExpenseReferenceId('')
                  setExpenseLineItems([])
                  setExpenseDuplicateOverrideReason('')
                  setModalType('expense')
                }}
              >
                <Plus size={14} /> Submit Claim
              </button>
            </div>
          </div>

          {/* KPI Summary Cards */}
          {(() => {
            const totalSubmittedCount = expenses.length
            const totalSubmittedAmount = expenses.reduce((s: number, e: any) => s + Number(e.amount || 0), 0)
            const pendingReview = expenses.filter((e: any) => ['SUBMITTED', 'PENDING', 'UNDER_REVIEW'].includes(e.status))
            const approvedClaims = expenses.filter((e: any) => ['APPROVED', 'PAYMENT_PENDING', 'PARTIALLY_REIMBURSED'].includes(e.status))
            const approvedAmountSum = approvedClaims.reduce((s: number, e: any) => s + Number(e.approvedAmount ?? e.amount ?? 0), 0)
            const reimbursedClaims = expenses.filter((e: any) => ['REIMBURSED', 'PARTIALLY_REIMBURSED'].includes(e.status))
            const reimbursedAmountSum = reimbursedClaims.reduce((s: number, e: any) => s + Number(e.reimbursedAmount || (e.status === 'REIMBURSED' ? (e.approvedAmount ?? e.amount) : 0)), 0)
            const rejectedCount = expenses.filter((e: any) => e.status === 'REJECTED').length

            return (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 14 }}>
                  <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Total Claims Submitted</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: 'hsl(var(--primary))', marginTop: 4 }}>{totalSubmittedCount}</div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>{fmtCurrency(totalSubmittedAmount)} total claimed</div>
                </div>
                <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 14 }}>
                  <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Pending Approvals</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: pendingReview.length > 0 ? '#f59e0b' : 'var(--color-foreground)', marginTop: 4 }}>
                    {pendingReview.length}
                  </div>
                  <div style={{ fontSize: 11, color: '#f59e0b', marginTop: 2 }}>
                    {fmtCurrency(pendingReview.reduce((s: number, e: any) => s + Number(e.amount || 0), 0))} awaiting review
                  </div>
                </div>
                <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 14 }}>
                  <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Approved / Payment Pending</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: '#3b82f6', marginTop: 4 }}>{approvedClaims.length}</div>
                  <div style={{ fontSize: 11, color: '#3b82f6', marginTop: 2 }}>{fmtCurrency(approvedAmountSum)} approved</div>
                </div>
                <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 14 }}>
                  <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Total Reimbursed</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: 'hsl(142, 60%, 45%)', marginTop: 4 }}>
                    {reimbursedClaims.length}
                  </div>
                  <div style={{ fontSize: 11, color: 'hsl(142, 60%, 45%)', marginTop: 2 }}>
                    {fmtCurrency(reimbursedAmountSum)} paid via GL
                  </div>
                </div>
                <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 14 }}>
                  <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Rejected Claims</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: rejectedCount > 0 ? 'hsl(0, 75%, 60%)' : 'var(--color-muted-foreground)', marginTop: 4 }}>
                    {rejectedCount}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Requires policy compliance</div>
                </div>
              </div>
            )
          })()}

          {/* Filter & Search Bar */}
          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 12, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10, alignItems: 'center' }}>
            <div style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
              <input
                type="text"
                placeholder="Search claim, employee, purpose..."
                value={expenseSearch}
                onChange={(e) => setExpenseSearch(e.target.value)}
                className="input"
                style={{ width: '100%', paddingLeft: 30, fontSize: 12 }}
              />
            </div>

            <select
              className="input"
              style={{ width: '100%', fontSize: 12 }}
              value={expenseStatusFilter}
              onChange={(e) => setExpenseStatusFilter(e.target.value)}
            >
              <option value="ALL">All Statuses</option>
              <option value="SUBMITTED">SUBMITTED</option>
              <option value="UNDER_REVIEW">UNDER REVIEW</option>
              <option value="CORRECTION_REQUESTED">CORRECTION REQUESTED</option>
              <option value="APPROVED">APPROVED</option>
              <option value="PAYMENT_PENDING">PAYMENT PENDING</option>
              <option value="PARTIALLY_REIMBURSED">PARTIALLY REIMBURSED</option>
              <option value="REIMBURSED">REIMBURSED</option>
              <option value="REJECTED">REJECTED</option>
            </select>

            <select
              className="input"
              style={{ width: '100%', fontSize: 12 }}
              value={expenseCategoryFilter}
              onChange={(e) => setExpenseCategoryFilter(e.target.value)}
            >
              <option value="ALL">All Categories</option>
              <option value="TRAVEL">Travel & Transport</option>
              <option value="HOTEL">Hotel & Accommodation</option>
              <option value="FOOD">Food & Meals</option>
              <option value="CLIENT_MEETING">Client Meetings</option>
              <option value="SUPPLIER_VISIT">Supplier Visits</option>
              <option value="DIAMOND_INSPECTION">Diamond & Gemstone Inspection</option>
              <option value="GOLD_PROCUREMENT">Gold Procurement</option>
              <option value="MANUFACTURING_KARIGAR">Karigar & Workshop</option>
              <option value="STOCK_INSPECTION">Stock Transfer & Inspection</option>
              <option value="TRAINING_EVENT">Training & Events</option>
              <option value="OFFICE_EXPENSE">Office Supplies</option>
              <option value="OTHER">Other Business</option>
            </select>

            <select
              className="input"
              style={{ width: '100%', fontSize: 12 }}
              value={expenseModuleFilter}
              onChange={(e) => setExpenseModuleFilter(e.target.value)}
            >
              <option value="ALL">All Linked Modules</option>
              <option value="GENERAL">General Business Expense</option>
              <option value="SALES">Sales / Customers</option>
              <option value="CRM">CRM / Leads</option>
              <option value="PROCUREMENT">Procurement / Suppliers</option>
              <option value="DIAMOND_GEMSTONES">Diamond & Gemstones</option>
              <option value="MANUFACTURING">Manufacturing / Karigars</option>
              <option value="INVENTORY">Inventory / Transfers</option>
              <option value="HR">HR / Training</option>
            </select>

            <select
              className="input"
              style={{ width: '100%', fontSize: 12 }}
              value={expenseEmployeeFilter}
              onChange={(e) => setExpenseEmployeeFilter(e.target.value)}
            >
              <option value="ALL">All Employees</option>
              {employees.map((e: any) => (
                <option key={e.id} value={e.id}>{e.name}</option>
              ))}
            </select>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ fontSize: 11 }}
              onClick={() => {
                setExpenseSearch('')
                setExpenseStatusFilter('ALL')
                setExpenseCategoryFilter('ALL')
                setExpenseModuleFilter('ALL')
                setExpenseEmployeeFilter('ALL')
              }}
            >
              Clear Filters
            </button>
          </div>

          {/* Table Container - Exactly 9 Columns */}
          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, overflow: 'hidden' }}>
            <StickyTableContainer>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                <thead>
                  <tr>
                    <th style={TH}>CLAIM NO</th>
                    <th style={TH}>EMPLOYEE</th>
                    <th style={TH}>DEPARTMENT / DESIGNATION</th>
                    <th style={TH}>BRANCH</th>
                    <th style={TH}>TITLE / PURPOSE</th>
                    <th style={TH}>CATEGORY</th>
                    <th style={TH}>AMOUNT</th>
                    <th style={TH}>STATUS</th>
                    <th style={{ ...TH, textAlign: 'right' }}>ACTION</th>
                  </tr>
                </thead>
                <tbody>
                  {isExpensesLoading ? (
                    <tr>
                      <td colSpan={9} style={{ padding: 28, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                        <Loader2 size={24} className="spin" style={{ margin: '0 auto 8px', display: 'block', color: 'hsl(var(--primary))' }} />
                        Loading expense claims...
                      </td>
                    </tr>
                  ) : expenses.length === 0 ? (
                    <tr>
                      <td colSpan={9} style={{ padding: 28, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                        No expense claims found matching the active filters.
                      </td>
                    </tr>
                  ) : (
                    expenses.map((exp: any) => {
                      const empName = exp.employee?.name ?? exp.employeeId
                      const deptName = exp.employee?.department?.name || 'Operations'
                      const desigName = exp.employee?.designation?.name || 'Staff'
                      const branchName = exp.branch?.name || exp.employee?.branch?.name || 'Main Showroom'
                      const hasItems = exp.items && exp.items.length > 0
                      const hasWarning = exp.duplicateWarning === true

                      return (
                        <tr key={exp.id} style={{ borderTop: '1px solid var(--color-border)' }}>
                          {/* Column 1: CLAIM NO */}
                          <td style={{ ...TD, ...codeStyle }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                              <span style={{ fontWeight: 700, color: 'hsl(var(--primary))' }}>{exp.claimNumber}</span>
                              {hasWarning && (
                                <span style={{ fontSize: 9.5, padding: '1px 5px', borderRadius: 3, background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', border: '1px solid rgba(239, 68, 68, 0.3)', width: 'fit-content' }}>
                                  ⚠️ Duplicate Alert
                                </span>
                              )}
                              {exp.expenseDate && (
                                <span style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>
                                  {new Date(exp.expenseDate).toLocaleDateString()}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Column 2: EMPLOYEE */}
                          <td style={{ ...TD, fontWeight: 600 }}>
                            <div>{empName}</div>
                            {exp.employee?.reportingManager?.name && (
                              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 400 }}>
                                Mgr: {exp.employee.reportingManager.name}
                              </div>
                            )}
                          </td>

                          {/* Column 3: DEPARTMENT / DESIGNATION */}
                          <td style={TD}>
                            <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{desigName}</div>
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{deptName}</div>
                          </td>

                          {/* Column 4: BRANCH */}
                          <td style={TD}>
                            <span style={{ fontSize: 12 }}>{branchName}</span>
                          </td>

                          {/* Column 5: TITLE / PURPOSE */}
                          <td style={{ ...TD, maxWidth: 240 }}>
                            <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={exp.title}>
                              {exp.title}
                            </div>
                            {exp.relatedReference && (
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 2, padding: '1px 6px', borderRadius: 3, fontSize: 10.5, background: 'rgba(59, 130, 246, 0.12)', color: '#60a5fa', border: '1px solid rgba(59, 130, 246, 0.25)' }}>
                                <FileText size={10} /> {exp.relatedModule}: {exp.relatedReference}
                              </div>
                            )}
                            {exp.businessPurpose && (
                              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontStyle: 'italic', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 1 }} title={exp.businessPurpose}>
                                {exp.businessPurpose}
                              </div>
                            )}
                            {hasItems && (
                              <div style={{ fontSize: 10.5, color: 'hsl(var(--primary))', marginTop: 2 }}>
                                • {exp.items.length} line items
                              </div>
                            )}
                          </td>

                          {/* Column 6: CATEGORY */}
                          <td style={TD}>
                            <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 7px', borderRadius: 4, background: 'rgba(255, 255, 255, 0.05)', border: '1px solid var(--color-border)', display: 'inline-block' }}>
                              {(exp.category || 'OTHER').replace(/_/g, ' ')}
                            </span>
                          </td>

                          {/* Column 7: AMOUNT */}
                          <td style={{ ...TD, fontWeight: 700 }}>
                            <div style={{ fontSize: 13 }}>{fmtCurrency(exp.amount)}</div>
                            {exp.approvedAmount && Number(exp.approvedAmount) !== Number(exp.amount) && (
                              <div style={{ fontSize: 10.5, color: '#3b82f6', fontWeight: 500 }}>
                                Appr: {fmtCurrency(exp.approvedAmount)}
                              </div>
                            )}
                            {exp.reimbursedAmount && (
                              <div style={{ fontSize: 10.5, color: 'hsl(142, 60%, 45%)', fontWeight: 500 }}>
                                Paid: {fmtCurrency(exp.reimbursedAmount)}
                              </div>
                            )}
                          </td>

                          {/* Column 8: STATUS */}
                          <td style={TD}>
                            <span style={badgeStyle(exp.status)}>
                              {exp.status.replace(/_/g, ' ')}
                            </span>
                          </td>

                          {/* Column 9: ACTION */}
                          <td style={{ ...TD, textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: 5, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                              {/* View Details */}
                              <button
                                type="button"
                                className="btn btn-secondary btn-xs"
                                style={{ padding: '3px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 3 }}
                                onClick={() => {
                                  setSelectedExpenseClaim(exp)
                                  setModalType('expenseDetails')
                                }}
                                title="View Claim Details"
                              >
                                <Eye size={12} /> View
                              </button>

                              {/* Approvals */}
                              {canApproveExpenseClaims && ['SUBMITTED', 'PENDING', 'UNDER_REVIEW', 'CORRECTION_REQUESTED'].includes(exp.status) && (
                                <>
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-xs"
                                    style={{ padding: '3px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 3 }}
                                    onClick={() => {
                                      setSelectedExpenseClaim(exp)
                                      setExpenseApproveAmount(String(exp.amount))
                                      setExpenseApproveRemarks('')
                                      setModalType('approveExpenseModal')
                                    }}
                                    disabled={approveExpenseMutation.isPending}
                                  >
                                    <Check size={12} /> Approve
                                  </button>

                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-xs"
                                    style={{ padding: '3px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 3 }}
                                    onClick={() => {
                                      setSelectedExpenseClaim(exp)
                                      setExpenseCorrectionReason('')
                                      setModalType('requestCorrectionExpense')
                                    }}
                                  >
                                    Correction
                                  </button>

                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-xs"
                                    style={{ padding: '3px 6px', fontSize: 11, color: 'hsl(0, 75%, 60%)' }}
                                    onClick={() => {
                                      setSelectedExpenseClaim(exp)
                                      setModalType('rejectExpense')
                                    }}
                                    title="Reject Claim"
                                  >
                                    <X size={12} />
                                  </button>
                                </>
                              )}

                              {/* Reimbursement by Finance */}
                              {canReimburseExpenseClaims && ['APPROVED', 'PAYMENT_PENDING', 'PARTIALLY_REIMBURSED'].includes(exp.status) && (
                                <button
                                  type="button"
                                  className="btn btn-primary btn-xs"
                                  style={{ padding: '3px 8px', fontSize: 11, background: 'hsl(142, 60%, 40%)', borderColor: 'hsl(142, 60%, 35%)' }}
                                  onClick={() => {
                                    setSelectedExpenseClaim(exp)
                                    const approvedTotal = Number(exp.approvedAmount ?? exp.amount)
                                    const paid = Number(exp.reimbursedAmount || 0)
                                    const remaining = Math.max(0, approvedTotal - paid)
                                    setExpenseReimburseAmount(String(remaining || approvedTotal))
                                    setExpensePayingAccount('')
                                    setModalType('reimburseExpense')
                                  }}
                                >
                                  Reimburse
                                </button>
                              )}

                              {/* Reverse Reimbursement */}
                              {canReimburseExpenseClaims && ['REIMBURSED', 'PARTIALLY_REIMBURSED'].includes(exp.status) && (
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-xs"
                                  style={{ padding: '3px 6px', fontSize: 11, color: 'hsl(38, 92%, 50%)' }}
                                  onClick={() => {
                                    setSelectedExpenseClaim(exp)
                                    setExpenseReverseReason('')
                                    setModalType('reverseReimbursement')
                                  }}
                                  title="Reverse Reimbursement"
                                >
                                  <RotateCcw size={12} /> Reverse
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </StickyTableContainer>
          </div>
        </div>
      )}

      
      {/* ─── TAB 14: HR REPORTS ────────────────────────────────────────── */}
      {activeTab === 'reports' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>HR Report: Attendance Summary</h3>
              <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '3px 0 0' }}>
                Summary of attendance records, work hours, and overtime across all departments
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => void refetchReport()}>
                Refresh Report
              </button>
            </div>
          </div>

          <StickyTableContainer maxHeight="650px">
            <table className="table" style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: 'var(--color-muted)', borderBottom: '1px solid var(--color-border)' }}>
                  <th style={{ ...TH, position: 'sticky', left: 0, zIndex: 10, background: 'var(--color-muted)' }}>EMPLOYEE</th>
                  <th style={TH}>DEPARTMENT</th>
                  <th style={TH}>DESIGNATION</th>
                  <th style={TH}>DATE</th>
                  <th style={TH}>STATUS</th>
                  <th style={TH}>CHECK IN</th>
                  <th style={TH}>CHECK OUT</th>
                  <th style={TH}>HOURS</th>
                  <th style={TH}>OVERTIME</th>
                  <th style={TH}>REMARKS</th>
                </tr>
              </thead>
              <tbody>
                {isReportLoading ? (
                  <tr>
                    <td colSpan={10} style={{ textAlign: 'center', padding: 32, color: 'var(--color-muted-foreground)' }}>
                      Loading report records...
                    </td>
                  </tr>
                ) : !reportData?.records || reportData.records.length === 0 ? (
                  <tr>
                    <td colSpan={10} style={{ textAlign: 'center', padding: 32, color: 'var(--color-muted-foreground)' }}>
                      No attendance summary records found for this period.
                    </td>
                  </tr>
                ) : (
                  reportData.records.map((r: any) => (
                    <tr key={r.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                      <td style={{ ...TD, position: 'sticky', left: 0, zIndex: 5, background: 'var(--color-card)', fontWeight: 600 }}>
                        {r.employee?.name || '—'}
                      </td>
                      <td style={TD}>{r.employee?.department?.name || '—'}</td>
                      <td style={TD}>{r.employee?.designation?.name || '—'}</td>
                      <td style={TD}>{r.date ? new Date(r.date).toLocaleDateString() : '—'}</td>
                      <td style={TD}>
                        <span style={{
                          display: 'inline-block',
                          padding: '2px 8px',
                          borderRadius: 4,
                          fontSize: 11,
                          fontWeight: 600,
                          background: r.status === 'PRESENT' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                          color: r.status === 'PRESENT' ? '#10b981' : '#ef4444'
                        }}>
                          {r.status}
                        </span>
                      </td>
                      <td style={TD}>{r.checkIn ? new Date(r.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                      <td style={TD}>{r.checkOut ? new Date(r.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                      <td style={TD}>{r.workHours ?? '—'}</td>
                      <td style={TD}>{r.overtimeHours ?? '—'}</td>
                      <td style={TD}>{r.remarks || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </StickyTableContainer>
        </div>
      )}

{/* ─── UNIVERSAL MODAL DIALOG ────────────────────────────────────── */}
      {modalType && modalType !== 'expenseReceiptPreview' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="universal-modal-title"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.65)',
            backdropFilter: 'blur(3px)',
            zIndex: 9000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setModalType(null)
              setSelectedExpenseClaim(null)
              setUploadDocTargetEmployeeId(null)
              setSelectedPerformanceReview(null)
              setSelectedCandidateForDetails(null)
              setEditingDepartment(null)
              setDeletingDepartment(null)
              setEditingDesignation(null)
              setDeletingDesignation(null)
            }
          }}
        >
          <div
            style={{
              background: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              padding: 24,
              maxWidth: 620,
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 id="universal-modal-title" style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                {modalType === 'department' && 'Add Department'}
                {modalType === 'editDepartment' && 'Edit Department'}
                {modalType === 'deleteDepartment' && 'Delete Department'}
                {modalType === 'designation' && 'Add Designation'}
                {modalType === 'editDesignation' && 'Edit Designation'}
                {modalType === 'deleteDesignation' && 'Delete Designation'}
                {modalType === 'employee' && 'Add Employee / Onboarding Invite'}
                {modalType === 'inviteCreatedResult' && 'Onboarding Invite Created'}
                {modalType === 'attendance' && 'Record Attendance'}
                {modalType === 'doc' && 'Upload Document Record'}
                {modalType === 'expense' && 'Submit Integrated Expense Claim'}
                {modalType === 'expenseDetails' && 'Expense Claim Details & Transaction Link'}
                {modalType === 'approveExpenseModal' && 'Approve Expense Claim'}
                {modalType === 'requestCorrectionExpense' && 'Request Claim Correction'}
                {modalType === 'rejectExpense' && 'Reject Expense Claim'}
                {modalType === 'reimburseExpense' && 'Process Reimbursement & Post Journal Entry'}
                {modalType === 'reverseReimbursement' && 'Reverse Reimbursement & Reversal Journal'}
                {modalType === 'review' && 'Submit Appraisal Review'}
                {modalType === 'job' && 'Post Recruitment Job'}
                {modalType === 'candidate' && 'Add Applicant (Registration)'}
                {modalType === 'hireCandidate' && 'Initiate Employee Onboarding (Hire Candidate)'}
                {modalType === 'candidateDetails' && 'Applicant Profile & Recruitment Timeline'}
                {modalType === 'performanceDetails' && (
                  performanceDetailSection === 'metrics'
                    ? `Metric Breakdown — ${selectedPerformanceReview?.employee?.name || selectedPerformanceReview?.employeeId || 'Employee'}`
                    : `Feedback & Development — ${selectedPerformanceReview?.employee?.name || selectedPerformanceReview?.employeeId || 'Employee'}`
                )}
              </h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label="Close dialog"
                onClick={() => {
                  setModalType(null)
                  setSelectedExpenseClaim(null)
                  setUploadDocTargetEmployeeId(null)
                  setSelectedPerformanceReview(null)
                  setSelectedCandidateForDetails(null)
                  setEditingDepartment(null)
                  setDeletingDepartment(null)
                  setEditingDesignation(null)
                  setDeletingDesignation(null)
                }}
              >
                <X size={16} />
              </button>
            </div>

            {/* FORM: Create Department */}
            {modalType === 'department' && (
              <form onSubmit={handleCreateDepartment} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Department Name *</label>
                  <input
                    type="text"
                    name="name"
                    required
                    placeholder="e.g. Gemmology & Sorting"
                    className="input"
                    style={{ width: '100%' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Description</label>
                  <textarea
                    name="description"
                    rows={3}
                    placeholder="Brief description of department operations..."
                    className="input"
                    style={{ width: '100%', resize: 'vertical' }}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalType(null)}>Cancel</button>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={createDepartmentMutation.isPending}>
                    {createDepartmentMutation.isPending ? 'Saving...' : 'Create Department'}
                  </button>
                </div>
              </form>
            )}

            {/* FORM: Edit Department */}
            {modalType === 'editDepartment' && editingDepartment && (
              <form onSubmit={handleUpdateDepartment} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Department Name *</label>
                  <input
                    type="text"
                    name="name"
                    required
                    defaultValue={editingDepartment.name || ''}
                    className="input"
                    style={{ width: '100%' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Description</label>
                  <textarea
                    name="description"
                    rows={3}
                    defaultValue={editingDepartment.description || ''}
                    className="input"
                    style={{ width: '100%', resize: 'vertical' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Status</label>
                  <select name="status" defaultValue={editingDepartment.status || 'ACTIVE'} className="input" style={{ width: '100%' }}>
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setEditingDepartment(null); setModalType(null); }}>Cancel</button>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={updateDepartmentMutation.isPending}>
                    {updateDepartmentMutation.isPending ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            )}

            {/* CONFIRMATION: Delete Department */}
            {modalType === 'deleteDepartment' && deletingDepartment && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <p style={{ fontSize: 13, margin: 0, color: 'var(--color-foreground)' }}>
                  Are you sure you want to delete department <strong>{deletingDepartment.name}</strong>?
                </p>
                {(deletingDepartment._count?.employees > 0) && (
                  <div style={{ padding: 10, borderRadius: 6, background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#ef4444', fontSize: 12 }}>
                    ⚠️ Warning: This department currently has {deletingDepartment._count.employees} assigned employee(s).
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setDeletingDepartment(null); setModalType(null); }}>Cancel</button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ background: '#ef4444', borderColor: '#ef4444', color: '#fff' }}
                    onClick={handleDeleteDepartment}
                    disabled={deleteDepartmentMutation.isPending}
                  >
                    {deleteDepartmentMutation.isPending ? 'Deleting...' : 'Delete Department'}
                  </button>
                </div>
              </div>
            )}

            {/* FORM: Create Designation */}
            {modalType === 'designation' && (
              <form onSubmit={handleCreateDesignation} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Designation Title / Name *</label>
                  <input
                    type="text"
                    name="name"
                    required
                    placeholder="e.g. Master Setter"
                    className="input"
                    style={{ width: '100%' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Department</label>
                  <select name="departmentId" className="input" style={{ width: '100%' }}>
                    <option value="">Select department (optional)...</option>
                    {departments.map((d: any) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Description</label>
                  <textarea
                    name="description"
                    rows={3}
                    placeholder="Brief description of designation duties..."
                    className="input"
                    style={{ width: '100%', resize: 'vertical' }}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalType(null)}>Cancel</button>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={createDesignationMutation.isPending}>
                    {createDesignationMutation.isPending ? 'Saving...' : 'Create Designation'}
                  </button>
                </div>
              </form>
            )}

            {/* FORM: Edit Designation */}
            {modalType === 'editDesignation' && editingDesignation && (
              <form onSubmit={handleUpdateDesignation} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Designation Title / Name *</label>
                  <input
                    type="text"
                    name="name"
                    required
                    defaultValue={editingDesignation.name || editingDesignation.title || ''}
                    className="input"
                    style={{ width: '100%' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Department</label>
                  <select name="departmentId" defaultValue={editingDesignation.departmentId || editingDesignation.department?.id || ''} className="input" style={{ width: '100%' }}>
                    <option value="">Select department (optional)...</option>
                    {departments.map((d: any) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Description</label>
                  <textarea
                    name="description"
                    rows={3}
                    defaultValue={editingDesignation.description || ''}
                    className="input"
                    style={{ width: '100%', resize: 'vertical' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Status</label>
                  <select name="status" defaultValue={editingDesignation.status || 'ACTIVE'} className="input" style={{ width: '100%' }}>
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setEditingDesignation(null); setModalType(null); }}>Cancel</button>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={updateDesignationMutation.isPending}>
                    {updateDesignationMutation.isPending ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            )}

            {/* CONFIRMATION: Delete Designation */}
            {modalType === 'deleteDesignation' && deletingDesignation && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <p style={{ fontSize: 13, margin: 0, color: 'var(--color-foreground)' }}>
                  Are you sure you want to delete designation <strong>{deletingDesignation.name || deletingDesignation.title}</strong>?
                </p>
                {(deletingDesignation._count?.employees > 0) && (
                  <div style={{ padding: 10, borderRadius: 6, background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#ef4444', fontSize: 12 }}>
                    ⚠️ Warning: This designation currently has {deletingDesignation._count.employees} assigned employee(s).
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setDeletingDesignation(null); setModalType(null); }}>Cancel</button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ background: '#ef4444', borderColor: '#ef4444', color: '#fff' }}
                    onClick={handleDeleteDesignation}
                    disabled={deleteDesignationMutation.isPending}
                  >
                    {deleteDesignationMutation.isPending ? 'Deleting...' : 'Delete Designation'}
                  </button>
                </div>
              </div>
            )}

            {/* FORM: Employee Onboarding Invite */}
            {modalType === 'employee' && (
              <form onSubmit={handleCreateEmployee} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Full Name *</label>
                  <input type="text" name="name" required placeholder="e.g. Anand Verma" className="input" style={{ width: '100%' }} />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Email Address *</label>
                    <input type="email" name="email" required placeholder="anand@example.com" className="input" style={{ width: '100%' }} />
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Phone Number *</label>
                    <input type="tel" name="phone" required placeholder="+91 9876543210" className="input" style={{ width: '100%' }} />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Department *</label>
                    <select
                      name="departmentId"
                      required
                      value={inviteDeptId}
                      onChange={(e) => handleInviteDeptChange(e.target.value)}
                      className="input"
                      style={{ width: '100%' }}
                    >
                      <option value="">Select department...</option>
                      {departments.map((d: any) => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Designation *</label>
                    <select
                      name="designationId"
                      required
                      value={inviteDesigId}
                      onChange={(e) => setInviteDesigId(e.target.value)}
                      className="input"
                      style={{ width: '100%' }}
                    >
                      <option value="">Select designation...</option>
                      {modalInviteDesigOptions.map((des: any) => (
                        <option key={des.id} value={des.id}>{des.name || des.title}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Worker Category</label>
                  <select
                    value={inviteWorkerCategory}
                    onChange={(e) => setInviteWorkerCategory(e.target.value as any)}
                    className="input"
                    style={{ width: '100%' }}
                  >
                    <option value="PERMANENT_EMPLOYEE">Permanent Employee</option>
                    <option value="CONTRACT_WORKER">Contract Worker / Artisan</option>
                  </select>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalType(null)}>Cancel</button>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={createOnboardingMutation.isPending}>
                    {createOnboardingMutation.isPending ? 'Generating Invite...' : 'Generate Onboarding Invite'}
                  </button>
                </div>
              </form>
            )}

            {/* MODAL: Onboarding Invite Created Result */}
            {modalType === 'inviteCreatedResult' && createdInviteResult && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ padding: 12, borderRadius: 6, background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.25)', color: '#10b981', fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <CheckCircle2 size={16} />
                  <span>Onboarding invite created for <strong>{createdInviteResult.name}</strong> ({createdInviteResult.email})</span>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Digital Onboarding Link</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      type="text"
                      readOnly
                      value={createdInviteResult.inviteUrl || ''}
                      className="input"
                      style={{ flex: 1, fontSize: 12, background: 'var(--color-muted)' }}
                    />
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleCopyCreatedLink}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    >
                      {createdInviteCopied ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
                      {createdInviteCopied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={handleSendInviteFromCreated}
                    disabled={createdSendLoading}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    <Send size={14} /> {createdSendLoading ? 'Sending...' : 'Send Link to Candidate'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleRetryEmailFromCreated}
                    disabled={createdEmailLoading || createdEmailCooldown > 0}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    <Mail size={14} /> {createdEmailCooldown > 0 ? `Wait ${createdEmailCooldown}s` : 'Send Email'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleRetryWhatsAppFromCreated}
                    disabled={createdWhatsappLoading || createdWhatsappCooldown > 0}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    <MessageSquare size={14} /> {createdWhatsappCooldown > 0 ? `Wait ${createdWhatsappCooldown}s` : 'Send WhatsApp'}
                  </button>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalType(null)}>Close</button>
                </div>
              </div>
            )}

            {/* FORM: Record Attendance */}
            {modalType === 'attendance' && (
              <form onSubmit={handleRecordAttendance} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Filter by Department</label>
                    <select
                      value={recordDeptId}
                      onChange={(e) => handleRecordDeptChange(e.target.value)}
                      className="input"
                      style={{ width: '100%' }}
                    >
                      <option value="">All Departments</option>
                      {departments.map((d: any) => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Filter by Designation</label>
                    <select
                      value={recordDesigId}
                      onChange={(e) => handleRecordDesigChange(e.target.value)}
                      className="input"
                      style={{ width: '100%' }}
                    >
                      <option value="">All Designations</option>
                      {modalRecordDesigOptions.map((des: any) => (
                        <option key={des.id} value={des.id}>{des.name || des.title}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Employee *</label>
                  <select
                    name="employeeId"
                    required
                    value={recordEmpId}
                    onChange={(e) => setRecordEmpId(e.target.value)}
                    className="input"
                    style={{ width: '100%' }}
                  >
                    <option value="">Select employee...</option>
                    {modalRecordEmpOptions.map((e: any) => (
                      <option key={e.id} value={e.id}>
                        {e.name} · {[e.department?.name, e.designation?.name].filter(Boolean).join(' / ')}
                      </option>
                    ))}
                  </select>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Date *</label>
                    <input type="date" name="date" required defaultValue={attendanceDate} className="input" style={{ width: '100%' }} />
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Status *</label>
                    <select name="status" defaultValue="PRESENT" className="input" style={{ width: '100%' }}>
                      <option value="PRESENT">PRESENT</option>
                      <option value="ABSENT">ABSENT</option>
                      <option value="HALF_DAY">HALF_DAY</option>
                      <option value="LATE">LATE</option>
                      <option value="ON_LEAVE">ON_LEAVE</option>
                    </select>
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Check In Time</label>
                    <input type="time" name="checkIn" defaultValue="09:30" className="input" style={{ width: '100%' }} />
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Check Out Time</label>
                    <input type="time" name="checkOut" defaultValue="18:30" className="input" style={{ width: '100%' }} />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Work Hours</label>
                    <input type="number" step="0.5" min="0" max="24" name="workHours" defaultValue="8" className="input" style={{ width: '100%' }} />
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Overtime Hours</label>
                    <input type="number" step="0.5" min="0" max="12" name="overtimeHours" defaultValue="0" className="input" style={{ width: '100%' }} />
                  </div>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Remarks</label>
                  <input type="text" name="remarks" placeholder="Optional attendance notes..." className="input" style={{ width: '100%' }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalType(null)}>Cancel</button>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={recordAttendanceMutation.isPending}>
                    {recordAttendanceMutation.isPending ? 'Recording...' : 'Record Attendance'}
                  </button>
                </div>
              </form>
            )}

            {/* FORM: Document */}
            {modalType === 'doc' && (
              <form onSubmit={handleCreateDoc} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Employee *</label>
                  <select name="employeeId" required defaultValue={uploadDocTargetEmployeeId || ''} className="input" style={{ width: '100%' }}>
                    <option value="">Select employee...</option>
                    {employees.map((e: any) => (
                      <option key={e.id} value={e.id}>
                        {e.name} · {[e.department?.name, e.designation?.name].filter(Boolean).join(' / ')}
                      </option>
                    ))}
                  </select>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Document Type *</label>
                    <select name="documentType" defaultValue="AADHAAR" className="input" style={{ width: '100%' }}>
                      <option value="AADHAAR">AADHAAR</option>
                      <option value="PAN">PAN</option>
                      <option value="PASSPORT">PASSPORT</option>
                      <option value="VOTER_ID">VOTER_ID</option>
                      <option value="DRIVING_LICENSE">DRIVING_LICENSE</option>
                      <option value="CONTRACT">CONTRACT</option>
                      <option value="EMPLOYMENT_CONTRACT">EMPLOYMENT_CONTRACT</option>
                      <option value="NDA">NDA</option>
                      <option value="BANK_PASSBOOK">BANK_PASSBOOK</option>
                      <option value="PHOTO">PHOTO</option>
                      <option value="CERTIFICATE">CERTIFICATE</option>
                      <option value="POLICE_VERIFICATION">POLICE_VERIFICATION</option>
                      <option value="OTHER">OTHER</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Document / ID Number</label>
                    <input name="documentNumber" placeholder="e.g. 1234-5678-9012" className="input" style={{ width: '100%' }} />
                  </div>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Document Name *</label>
                  <input name="documentName" required placeholder="e.g. Aadhaar Card Copy or Signed Contract" className="input" style={{ width: '100%' }} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Upload File (PDF / Images)</label>
                  <input name="file" type="file" accept="image/*,.pdf" className="input" style={{ width: '100%' }} />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Expiry Date (optional)</label>
                    <input name="expiryDate" type="date" className="input" style={{ width: '100%' }} />
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Verification Status</label>
                    <select name="verificationStatus" defaultValue="VERIFIED" className="input" style={{ width: '100%' }}>
                      <option value="PENDING">PENDING</option>
                      <option value="VERIFIED">VERIFIED</option>
                      <option value="REJECTED">REJECTED</option>
                    </select>
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setModalType(null)}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={createDocMutation.isPending}>
                    {createDocMutation.isPending ? 'Uploading...' : 'Upload & Register'}
                  </button>
                </div>
              </form>
            )}

            {/* MODAL 1: Expense Claim Details */}
            {modalType === 'expenseDetails' && selectedExpenseClaim && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {/* Header status bar */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.03)', padding: '10px 14px', borderRadius: 6, border: '1px solid var(--color-border)' }}>
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>CLAIM NUMBER</div>
                    <strong style={{ fontSize: 15, color: 'hsl(var(--primary))' }}>{selectedExpenseClaim.claimNumber}</strong>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {selectedExpenseClaim.duplicateWarning && (
                      <span style={{ fontSize: 10, padding: '2px 6px', borderRadius: 4, background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', border: '1px solid rgba(239, 68, 68, 0.3)' }}>
                        ⚠️ Duplicate Alert
                      </span>
                    )}
                    <span style={badgeStyle(selectedExpenseClaim.status)}>
                      {selectedExpenseClaim.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                </div>

                {/* Employee Card */}
                <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 12 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', marginBottom: 6 }}>EMPLOYEE INFORMATION</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 12 }}>
                    <div>
                      <div><strong>{selectedExpenseClaim.employee?.name || selectedExpenseClaim.employeeId}</strong></div>
                      <div style={{ color: 'var(--color-muted-foreground)' }}>
                        {[selectedExpenseClaim.employee?.department?.name, selectedExpenseClaim.employee?.designation?.name].filter(Boolean).join(' · ')}
                      </div>
                      {selectedExpenseClaim.employee?.email && <div style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>{selectedExpenseClaim.employee.email}</div>}
                    </div>
                    <div>
                      <div>Branch: <strong>{selectedExpenseClaim.branch?.name || selectedExpenseClaim.employee?.branch?.name || 'Main Showroom / HQ'}</strong></div>
                      {selectedExpenseClaim.employee?.reportingManager?.name && (
                        <div style={{ color: 'var(--color-muted-foreground)' }}>
                          Reporting Manager: <strong>{selectedExpenseClaim.employee.reportingManager.name}</strong>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Related Business Activity & Purpose */}
                <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 12 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', marginBottom: 6 }}>RELATED BUSINESS ACTIVITY</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 4, background: 'rgba(59, 130, 246, 0.15)', color: '#60a5fa', border: '1px solid rgba(59, 130, 246, 0.3)' }}>
                      Module: {selectedExpenseClaim.relatedModule || 'GENERAL'}
                    </span>
                    {selectedExpenseClaim.relatedReference && (
                      <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 4, background: 'rgba(255, 255, 255, 0.05)', border: '1px solid var(--color-border)' }}>
                        Reference: {selectedExpenseClaim.relatedReference}
                      </span>
                    )}
                  </div>
                  <div style={{ marginTop: 8 }}>
                    <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>TITLE</div>
                    <div style={{ fontWeight: 600 }}>{selectedExpenseClaim.title}</div>
                  </div>
                  {selectedExpenseClaim.businessPurpose && (
                    <div style={{ marginTop: 6 }}>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>BUSINESS PURPOSE</div>
                      <div style={{ fontSize: 12, fontStyle: 'italic', color: 'var(--color-foreground)' }}>{selectedExpenseClaim.businessPurpose}</div>
                    </div>
                  )}
                  {selectedExpenseClaim.remarks && (
                    <div style={{ marginTop: 6 }}>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>REMARKS / NOTES</div>
                      <div style={{ fontSize: 12 }}>{selectedExpenseClaim.remarks}</div>
                    </div>
                  )}
                </div>

                {/* Financial Breakdown */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 8 }}>
                  <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 10, textAlign: 'center' }}>
                    <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>CLAIMED TOTAL</div>
                    <div style={{ fontSize: 15, fontWeight: 700, color: 'hsl(var(--primary))', marginTop: 2 }}>
                      {fmtCurrency(selectedExpenseClaim.amount)}
                    </div>
                  </div>
                  <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 10, textAlign: 'center' }}>
                    <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>GST / TAX</div>
                    <div style={{ fontSize: 15, fontWeight: 600, marginTop: 2 }}>
                      {fmtCurrency(selectedExpenseClaim.taxAmount || 0)}
                    </div>
                  </div>
                  <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 10, textAlign: 'center' }}>
                    <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>APPROVED</div>
                    <div style={{ fontSize: 15, fontWeight: 700, color: '#3b82f6', marginTop: 2 }}>
                      {selectedExpenseClaim.approvedAmount ? fmtCurrency(selectedExpenseClaim.approvedAmount) : 'Pending'}
                    </div>
                  </div>
                  <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 10, textAlign: 'center' }}>
                    <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>REIMBURSED</div>
                    <div style={{ fontSize: 15, fontWeight: 700, color: 'hsl(142, 60%, 45%)', marginTop: 2 }}>
                      {fmtCurrency(selectedExpenseClaim.reimbursedAmount || (selectedExpenseClaim.status === 'REIMBURSED' ? (selectedExpenseClaim.approvedAmount ?? selectedExpenseClaim.amount) : 0))}
                    </div>
                  </div>
                </div>

                {/* Line Items Table (if any) */}
                {selectedExpenseClaim.items && selectedExpenseClaim.items.length > 0 && (
                  <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, overflow: 'hidden' }}>
                    <div style={{ padding: '8px 12px', background: 'rgba(255,255,255,0.02)', borderBottom: '1px solid var(--color-border)', fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)' }}>
                      EXPENSE LINE ITEMS ({selectedExpenseClaim.items.length})
                    </div>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                      <thead>
                        <tr style={{ background: 'rgba(255,255,255,0.02)', borderBottom: '1px solid var(--color-border)' }}>
                          <th style={{ padding: '6px 10px', textAlign: 'left' }}>Description</th>
                          <th style={{ padding: '6px 10px', textAlign: 'left' }}>Category</th>
                          <th style={{ padding: '6px 10px', textAlign: 'right' }}>Amount</th>
                          <th style={{ padding: '6px 10px', textAlign: 'right' }}>Tax</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedExpenseClaim.items.map((it: any, idx: number) => (
                          <tr key={it.id || idx} style={{ borderBottom: '1px solid var(--color-border)' }}>
                            <td style={{ padding: '6px 10px' }}>{it.description}</td>
                            <td style={{ padding: '6px 10px' }}>{it.category}</td>
                            <td style={{ padding: '6px 10px', textAlign: 'right', fontWeight: 600 }}>{fmtCurrency(it.amount)}</td>
                            <td style={{ padding: '6px 10px', textAlign: 'right', color: 'var(--color-muted-foreground)' }}>{fmtCurrency(it.taxAmount || 0)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Receipt Preview / Download */}
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>ATTACHED RECEIPT</div>
                  {selectedExpenseClaim.receiptUrl?.startsWith('/uploads/expense-receipts/') ? (
                    <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                      <button type="button" className="btn btn-secondary btn-xs" onClick={() => void handlePreviewExpenseReceipt(selectedExpenseClaim)}>
                        <Eye size={12} /> Preview Receipt
                      </button>
                      <button type="button" className="btn btn-secondary btn-xs" onClick={() => void handleDownloadExpenseReceipt(selectedExpenseClaim)}>
                        <Download size={12} /> Download Receipt
                      </button>
                    </div>
                  ) : selectedExpenseClaim.receiptUrl && (/^https?:\/\//i.test(selectedExpenseClaim.receiptUrl) || (selectedExpenseClaim.receiptUrl.startsWith('/') && !selectedExpenseClaim.receiptUrl.startsWith('//'))) ? (
                    <a href={selectedExpenseClaim.receiptUrl} target="_blank" rel="noreferrer" className="btn btn-secondary btn-xs" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Eye size={12} /> Open Receipt Document
                    </a>
                  ) : (
                    <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>No receipt image or file attached</span>
                  )}
                </div>

                {/* Duplicate Override Details if any */}
                {selectedExpenseClaim.duplicateWarning && (
                  <div style={{ background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: 6, padding: 10, fontSize: 12 }}>
                    <div style={{ fontWeight: 700, color: '#ef4444', marginBottom: 2 }}>⚠️ Duplicate Claim Alert</div>
                    <div style={{ color: 'var(--color-foreground)' }}>
                      Override Reason: <em>{selectedExpenseClaim.duplicateOverrideReason || 'Submitted without override justification.'}</em>
                    </div>
                  </div>
                )}

                {/* Correction reason if any */}
                {selectedExpenseClaim.correctionReason && (
                  <div style={{ background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.3)', borderRadius: 6, padding: 10, fontSize: 12 }}>
                    <div style={{ fontWeight: 700, color: '#f59e0b', marginBottom: 2 }}>Correction Requested</div>
                    <div>{selectedExpenseClaim.correctionReason}</div>
                  </div>
                )}

                {/* Rejection reason if any */}
                {selectedExpenseClaim.rejectionReason && (
                  <div style={{ background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: 6, padding: 10, fontSize: 12 }}>
                    <div style={{ fontWeight: 700, color: '#ef4444', marginBottom: 2 }}>Rejection Reason</div>
                    <div>{selectedExpenseClaim.rejectionReason}</div>
                  </div>
                )}

                {/* Reimbursement Payment Details */}
                {selectedExpenseClaim.paymentDate && (
                  <div style={{ background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: 6, padding: 10, fontSize: 12 }}>
                    <div style={{ fontWeight: 700, color: '#34d399', marginBottom: 2 }}>Reimbursement Completed</div>
                    <div>Date: <strong>{new Date(selectedExpenseClaim.paymentDate).toLocaleDateString()}</strong></div>
                    <div>Method: <strong>{selectedExpenseClaim.paymentMethod}</strong> · UTR / Ref: <strong>{selectedExpenseClaim.paymentReference}</strong></div>
                  </div>
                )}

                {/* Status Audit History Timeline */}
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', marginBottom: 6 }}>AUDIT & TRANSITION HISTORY</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7, maxHeight: 180, overflowY: 'auto' }}>
                    {(selectedExpenseClaim.statusHistory || []).map((entry) => (
                      <div key={entry.id} style={{ borderLeft: '2px solid hsl(var(--primary))', paddingLeft: 9, fontSize: 11.5 }}>
                        <strong>{entry.fromStatus ? `${entry.fromStatus} → ` : ''}{entry.toStatus}</strong> · {fmtDate(entry.createdAt)}
                        {entry.actorUser?.name && <div style={{ color: 'var(--color-muted-foreground)' }}>By {entry.actorUser.name}</div>}
                        {entry.reason && <div style={{ fontStyle: 'italic' }}>Reason: {entry.reason}</div>}
                        {entry.paymentReference && <div>UTR: {entry.paymentReference} ({entry.paymentMethod})</div>}
                      </div>
                    ))}
                    {!selectedExpenseClaim.statusHistory?.length && (
                      <span style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>No history recorded yet.</span>
                    )}
                  </div>
                </div>

                {/* Modal Footer Quick Actions */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, paddingTop: 12, borderTop: '1px solid var(--color-border)', flexWrap: 'wrap', gap: 8 }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalType(null)}>
                    Close
                  </button>

                  <div style={{ display: 'flex', gap: 6 }}>
                    {canApproveExpenseClaims && ['SUBMITTED', 'PENDING', 'UNDER_REVIEW', 'CORRECTION_REQUESTED'].includes(selectedExpenseClaim.status) && (
                      <>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => {
                            setExpenseApproveAmount(String(selectedExpenseClaim.amount))
                            setExpenseApproveRemarks('')
                            setModalType('approveExpenseModal')
                          }}
                        >
                          <Check size={13} /> Approve Claim
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setExpenseCorrectionReason('')
                            setModalType('requestCorrectionExpense')
                          }}
                        >
                          Request Correction
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'hsl(0, 75%, 60%)' }}
                          onClick={() => setModalType('rejectExpense')}
                        >
                          <X size={13} /> Reject
                        </button>
                      </>
                    )}

                    {canReimburseExpenseClaims && ['APPROVED', 'PAYMENT_PENDING', 'PARTIALLY_REIMBURSED'].includes(selectedExpenseClaim.status) && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        style={{ background: 'hsl(142, 60%, 40%)', borderColor: 'hsl(142, 60%, 35%)' }}
                        onClick={() => {
                          const approvedTotal = Number(selectedExpenseClaim.approvedAmount ?? selectedExpenseClaim.amount)
                          const paid = Number(selectedExpenseClaim.reimbursedAmount || 0)
                          const remaining = Math.max(0, approvedTotal - paid)
                          setExpenseReimburseAmount(String(remaining || approvedTotal))
                          setExpensePayingAccount('')
                          setModalType('reimburseExpense')
                        }}
                      >
                        <DollarSign size={13} /> Process Reimbursement
                      </button>
                    )}

                    {canReimburseExpenseClaims && ['REIMBURSED', 'PARTIALLY_REIMBURSED'].includes(selectedExpenseClaim.status) && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ color: 'hsl(38, 92%, 50%)' }}
                        onClick={() => {
                          setExpenseReverseReason('')
                          setModalType('reverseReimbursement')
                        }}
                      >
                        <RotateCcw size={13} /> Reverse Reimbursement
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* MODAL 2: Approve Expense Claim */}
            {modalType === 'approveExpenseModal' && selectedExpenseClaim && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void handleApproveExpense(selectedExpenseClaim)
                }}
                style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                <div>
                  Approving claim <strong>{selectedExpenseClaim.claimNumber}</strong> for <strong>{selectedExpenseClaim.employee?.name}</strong>
                </div>
                <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 10, fontSize: 12 }}>
                  <div>Total Claimed: <strong>{fmtCurrency(selectedExpenseClaim.amount)}</strong></div>
                  <div>Category: {selectedExpenseClaim.category}</div>
                  <div>Title: {selectedExpenseClaim.title}</div>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Approved Amount (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    max={Number(selectedExpenseClaim.amount)}
                    required
                    className="input"
                    style={{ width: '100%', marginTop: 4 }}
                    value={expenseApproveAmount}
                    onChange={(e) => setExpenseApproveAmount(e.target.value)}
                  />
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                    Can be approved in full ({fmtCurrency(selectedExpenseClaim.amount)}) or adjusted for disallowed items.
                  </div>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Reviewer Remarks / Approval Notes (optional)</label>
                  <textarea
                    className="input"
                    style={{ width: '100%', minHeight: 70, marginTop: 4 }}
                    placeholder="Enter approval justification or notes for finance"
                    value={expenseApproveRemarks}
                    onChange={(e) => setExpenseApproveRemarks(e.target.value)}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setModalType('expenseDetails')}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={approveExpenseMutation.isPending}>
                    {approveExpenseMutation.isPending ? 'Approving...' : 'Confirm Approval'}
                  </button>
                </div>
              </form>
            )}

            {/* MODAL 3: Request Correction */}
            {modalType === 'requestCorrectionExpense' && selectedExpenseClaim && (
              <form onSubmit={handleRequestCorrection} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  Request correction on <strong>{selectedExpenseClaim.claimNumber}</strong> for <strong>{selectedExpenseClaim.employee?.name}</strong>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Correction Reason (required) *</label>
                  <textarea
                    name="correctionReason"
                    required
                    minLength={3}
                    maxLength={500}
                    className="input"
                    style={{ display: 'block', width: '100%', minHeight: 90, marginTop: 5 }}
                    placeholder="Specify what needs to be corrected (e.g. Please attach official tax invoice instead of card slip)"
                    value={expenseCorrectionReason}
                    onChange={(e) => setExpenseCorrectionReason(e.target.value)}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setModalType('expenseDetails')}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={requestExpenseCorrectionMutation.isPending}>
                    {requestExpenseCorrectionMutation.isPending ? 'Sending...' : 'Send Back for Correction'}
                  </button>
                </div>
              </form>
            )}

            {/* MODAL 4: Reject Expense */}
            {modalType === 'rejectExpense' && selectedExpenseClaim && (
              <form onSubmit={handleRejectExpense} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>Claim amount: <strong>{fmtCurrency(selectedExpenseClaim.amount)}</strong> · {selectedExpenseClaim.employee?.name}</div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Rejection reason (required) *
                  <textarea name="rejectionReason" required minLength={3} maxLength={500} className="input" style={{ display: 'block', width: '100%', minHeight: 90, marginTop: 5 }} placeholder="Explain why this claim is being rejected" />
                </label>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setModalType('expenseDetails')}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={rejectExpenseMutation.isPending}>Reject claim</button>
                </div>
              </form>
            )}

            {/* MODAL 5: Reimburse Expense */}
            {modalType === 'reimburseExpense' && selectedExpenseClaim && (
              <form onSubmit={handleReimburseExpense} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  Reimbursing claim <strong>{selectedExpenseClaim.claimNumber}</strong> for <strong>{selectedExpenseClaim.employee?.name}</strong>
                </div>
                <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 10, fontSize: 12 }}>
                  <div>Approved Amount: <strong>{fmtCurrency(selectedExpenseClaim.approvedAmount ?? selectedExpenseClaim.amount)}</strong></div>
                  <div>Already Reimbursed: <strong>{fmtCurrency(selectedExpenseClaim.reimbursedAmount || 0)}</strong></div>
                  <div>Remaining Balance: <strong>{fmtCurrency(Math.max(0, Number(selectedExpenseClaim.approvedAmount ?? selectedExpenseClaim.amount) - Number(selectedExpenseClaim.reimbursedAmount || 0)))}</strong></div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Payment Amount (₹) *</label>
                    <input
                      name="amount"
                      type="number"
                      step="0.01"
                      required
                      className="input"
                      style={{ width: '100%', marginTop: 4 }}
                      value={expenseReimburseAmount}
                      onChange={(e) => setExpenseReimburseAmount(e.target.value)}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Payment Date *</label>
                    <input name="paymentDate" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} className="input" style={{ width: '100%', marginTop: 4 }} />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Payment Method *</label>
                    <select name="paymentMethod" required defaultValue="BANK_TRANSFER" className="input" style={{ width: '100%', marginTop: 4 }}>
                      <option value="BANK_TRANSFER">Bank transfer (NEFT/RTGS/IMPS)</option>
                      <option value="UPI">UPI</option>
                      <option value="CASH">Cash</option>
                      <option value="CHEQUE">Cheque</option>
                      <option value="CARD">Card</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Payment Reference (UTR / Voucher) *</label>
                    <input name="paymentReference" required maxLength={120} className="input" style={{ width: '100%', marginTop: 4 }} placeholder="e.g. UTR-20261122-0941" />
                  </div>
                </div>

                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', background: 'rgba(59, 130, 246, 0.08)', padding: 8, borderRadius: 4 }}>
                  ℹ️ This action will post an automated journal entry into the General Ledger (Debit: Employee Claims Expense, Credit: Cash / Bank) and update the claim status.
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setModalType('expenseDetails')}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={reimburseExpenseMutation.isPending}>
                    {reimburseExpenseMutation.isPending ? 'Processing...' : 'Post Reimbursement & GL Entry'}
                  </button>
                </div>
              </form>
            )}

            {/* MODAL 6: Reverse Reimbursement */}
            {modalType === 'reverseReimbursement' && selectedExpenseClaim && (
              <form onSubmit={handleReverseReimbursement} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  Reverse reimbursement for <strong>{selectedExpenseClaim.claimNumber}</strong> ({selectedExpenseClaim.employee?.name})
                </div>
                <div style={{ background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: 6, padding: 10, fontSize: 12 }}>
                  <div style={{ fontWeight: 700, color: '#ef4444', marginBottom: 2 }}>⚠️ General Ledger Reversal Warning</div>
                  <div>
                    This will reverse the GL journal entry for UTR reference <strong>{selectedExpenseClaim.paymentReference}</strong> and revert the claim back to <strong>APPROVED</strong> status for correct reprocessing.
                  </div>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Reversal Reason (required) *</label>
                  <textarea
                    name="reverseReason"
                    required
                    minLength={3}
                    maxLength={500}
                    className="input"
                    style={{ display: 'block', width: '100%', minHeight: 80, marginTop: 5 }}
                    placeholder="e.g. UTR bounced or incorrect bank account selected"
                    value={expenseReverseReason}
                    onChange={(e) => setExpenseReverseReason(e.target.value)}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setModalType('expenseDetails')}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={reverseExpenseReimbursementMutation.isPending}>
                    {reverseExpenseReimbursementMutation.isPending ? 'Reversing...' : 'Confirm Reversal'}
                  </button>
                </div>
              </form>
            )}

            {/* MODAL 7: Submit Integrated Expense Claim */}
            {modalType === 'expense' && (() => {
              const selectedEmp = employees.find((e: any) => e.id === selectedExpenseEmployeeId)
              const isDuplicateDetected = Boolean(
                selectedExpenseEmployeeId &&
                expenseAmountInput &&
                expenses.some((e: any) =>
                  e.employeeId === selectedExpenseEmployeeId &&
                  Number(e.amount) === Number(expenseAmountInput) &&
                  !['REJECTED', 'CANCELLED'].includes(e.status)
                )
              )

              return (
                <form onSubmit={handleCreateExpense} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {/* Employee Select & Auto-filled info card */}
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Employee *</label>
                    <select
                      name="employeeId"
                      required
                      className="input"
                      style={{ width: '100%', marginTop: 4 }}
                      value={selectedExpenseEmployeeId}
                      onChange={(event) => {
                        setSelectedExpenseEmployeeId(event.target.value)
                      }}
                    >
                      <option value="">Select active employee...</option>
                      {employees.filter((e: any) => ['ACTIVE', 'ON_LEAVE'].includes(String(e.status).toUpperCase())).map((e: any) => (
                        <option key={e.id} value={e.id}>
                          {e.name} · {[e.department?.name, e.designation?.name, e.branch?.name].filter(Boolean).join(' / ')}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Auto-populated employee details card */}
                  {selectedEmp && (
                    <div style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '10px 14px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 12 }}>
                      <div>
                        <div>Department: <strong>{selectedEmp.department?.name || 'General Operations'}</strong></div>
                        <div>Designation: <strong>{selectedEmp.designation?.name || 'Staff Member'}</strong></div>
                      </div>
                      <div>
                        <div>Branch: <strong>{selectedEmp.branch?.name || 'Main Showroom / HQ'}</strong></div>
                        {selectedEmp.reportingManager?.name && (
                          <div>Manager: <strong>{selectedEmp.reportingManager.name}</strong></div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Title & Expense Date */}
                  <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 10 }}>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600 }}>Claim Title *</label>
                      <input
                        name="title"
                        required
                        placeholder="e.g. Travel to Surat Diamond Bourse for Gem Inspection"
                        className="input"
                        style={{ width: '100%', marginTop: 4 }}
                        value={expenseTitleInput}
                        onChange={(e) => setExpenseTitleInput(e.target.value)}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600 }}>Expense Date *</label>
                      <input
                        name="expenseDate"
                        type="date"
                        required
                        className="input"
                        style={{ width: '100%', marginTop: 4 }}
                        value={expenseDateInput}
                        onChange={(e) => setExpenseDateInput(e.target.value)}
                      />
                    </div>
                  </div>

                  {/* Expense Category */}
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Expense Category *</label>
                    <select
                      name="category"
                      value={expenseCategoryInput}
                      onChange={(e) => setExpenseCategoryInput(e.target.value)}
                      className="input"
                      style={{ width: '100%', marginTop: 4 }}
                    >
                      <option value="TRAVEL">Travel and transportation</option>
                      <option value="HOTEL">Hotel and accommodation</option>
                      <option value="FOOD">Food and meals</option>
                      <option value="CLIENT_MEETING">Client meetings</option>
                      <option value="SUPPLIER_VISIT">Supplier visits</option>
                      <option value="DIAMOND_INSPECTION">Diamond and gemstone inspection</option>
                      <option value="GOLD_PROCUREMENT">Gold and precious metal procurement visits</option>
                      <option value="MANUFACTURING_KARIGAR">Manufacturing and karigar-related expenses</option>
                      <option value="STOCK_INSPECTION">Stock transfer and inventory inspection</option>
                      <option value="TRAINING_EVENT">Training and business events</option>
                      <option value="OFFICE_EXPENSE">Office expenses</option>
                      <option value="OTHER">Other approved business expenses</option>
                    </select>
                  </div>

                  {/* Related Business Activity */}
                  <div style={{ background: 'rgba(59, 130, 246, 0.04)', border: '1px solid rgba(59, 130, 246, 0.2)', borderRadius: 6, padding: 12 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: '#60a5fa', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <FileText size={14} /> Connect to Related Business Activity
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 10 }}>
                      <div>
                        <label style={{ fontSize: 11, fontWeight: 600 }}>Related Module</label>
                        <select
                          className="input"
                          style={{ width: '100%', fontSize: 12, marginTop: 4 }}
                          value={selectedExpenseModule}
                          onChange={(e) => {
                            setSelectedExpenseModule(e.target.value)
                            setSelectedExpenseReference(null)
                            setSelectedExpenseReferenceId('')
                          }}
                        >
                          <option value="GENERAL">General Business Expense</option>
                          <option value="SALES">Sales / Customer Orders</option>
                          <option value="CRM">CRM / Customer Meetings</option>
                          <option value="PROCUREMENT">Procurement / Purchase Orders</option>
                          <option value="DIAMOND_GEMSTONES">Diamond & Gemstone Certification</option>
                          <option value="MANUFACTURING">Manufacturing / Karigar Job Work</option>
                          <option value="INVENTORY">Inventory / Stock Transfer</option>
                          <option value="HR">HR / Training Programs</option>
                        </select>
                      </div>

                      {selectedExpenseModule !== 'GENERAL' && (
                        <div>
                          <label style={{ fontSize: 11, fontWeight: 600 }}>Reference Activity *</label>
                          <select
                            className="input"
                            style={{ width: '100%', fontSize: 12, marginTop: 4 }}
                            value={selectedExpenseReferenceId}
                            onChange={(e) => {
                              const refId = e.target.value
                              setSelectedExpenseReferenceId(refId)
                              const found = expenseReferences.find((r: any) => r.id === refId)
                              setSelectedExpenseReference(found || null)
                            }}
                          >
                            <option value="">{isReferencesLoading ? 'Loading references...' : 'Select related reference...'}</option>
                            {expenseReferences.map((ref: any) => (
                              <option key={ref.id} value={ref.id}>
                                {ref.reference} — {ref.title}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    {selectedExpenseReference && (
                      <div style={{ marginTop: 8, padding: '6px 10px', background: 'rgba(255,255,255,0.05)', borderRadius: 4, fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontWeight: 700, color: 'hsl(var(--primary))' }}>Linked:</span>
                        <span>{selectedExpenseReference.reference}</span>
                        {selectedExpenseReference.subtitle && (
                          <span style={{ color: 'var(--color-muted-foreground)' }}>({selectedExpenseReference.subtitle})</span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Business Purpose */}
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>
                      Business Purpose {selectedExpenseModule === 'GENERAL' ? '*' : '(optional)'}
                    </label>
                    <textarea
                      name="businessPurpose"
                      required={selectedExpenseModule === 'GENERAL'}
                      maxLength={500}
                      placeholder="Explain the official business purpose of this expenditure..."
                      className="input"
                      style={{ width: '100%', minHeight: 65, marginTop: 4 }}
                      value={expenseBusinessPurpose}
                      onChange={(e) => setExpenseBusinessPurpose(e.target.value)}
                    />
                  </div>

                  {/* Amount & Tax */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600 }}>Total Claimed Amount (₹) *</label>
                      <input
                        name="amount"
                        type="number"
                        step="0.01"
                        min="1"
                        required
                        placeholder="e.g. 4500"
                        className="input"
                        style={{ width: '100%', marginTop: 4 }}
                        value={expenseAmountInput}
                        onChange={(e) => setExpenseAmountInput(e.target.value)}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: 12, fontWeight: 600 }}>GST / Tax Amount (₹)</label>
                      <input
                        name="taxAmount"
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="e.g. 810"
                        className="input"
                        style={{ width: '100%', marginTop: 4 }}
                        value={expenseTaxAmount}
                        onChange={(e) => setExpenseTaxAmount(e.target.value)}
                      />
                    </div>
                  </div>

                  {/* Multi-Item Line Items Section */}
                  <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <span style={{ fontSize: 12, fontWeight: 700 }}>Expense Line Items (Optional Breakdown)</span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-xs"
                        onClick={() => {
                          const newItem = {
                            id: `item-${Date.now()}`,
                            description: `Expense item ${expenseLineItems.length + 1}`,
                            category: expenseCategoryInput,
                            date: expenseDateInput,
                            amount: '0',
                            taxAmount: '0',
                          }
                          const updated = [...expenseLineItems, newItem]
                          setExpenseLineItems(updated)
                        }}
                      >
                        <Plus size={12} /> Add Item
                      </button>
                    </div>

                    {expenseLineItems.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {expenseLineItems.map((item, index) => (
                          <div key={item.id} style={{ display: 'grid', gridTemplateColumns: '3fr 2fr 1fr auto', gap: 6, alignItems: 'center' }}>
                            <input
                              className="input"
                              style={{ fontSize: 11 }}
                              placeholder="Item description"
                              value={item.description}
                              onChange={(e) => {
                                const copy = [...expenseLineItems]
                                copy[index].description = e.target.value
                                setExpenseLineItems(copy)
                              }}
                            />
                            <select
                              className="input"
                              style={{ fontSize: 11 }}
                              value={item.category}
                              onChange={(e) => {
                                const copy = [...expenseLineItems]
                                copy[index].category = e.target.value
                                setExpenseLineItems(copy)
                              }}
                            >
                              <option value="TRAVEL">Travel</option>
                              <option value="HOTEL">Hotel</option>
                              <option value="FOOD">Food</option>
                              <option value="OTHER">Other</option>
                            </select>
                            <input
                              type="number"
                              className="input"
                              style={{ fontSize: 11 }}
                              placeholder="Amount"
                              value={item.amount}
                              onChange={(e) => {
                                const copy = [...expenseLineItems]
                                copy[index].amount = e.target.value
                                setExpenseLineItems(copy)
                                const total = copy.reduce((s, it) => s + (Number(it.amount) || 0), 0)
                                if (total > 0) setExpenseAmountInput(String(total))
                              }}
                            />
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              style={{ color: 'hsl(0, 75%, 60%)' }}
                              onClick={() => {
                                const filtered = expenseLineItems.filter((_, idx) => idx !== index)
                                setExpenseLineItems(filtered)
                                const total = filtered.reduce((s, it) => s + (Number(it.amount) || 0), 0)
                                if (total > 0) setExpenseAmountInput(String(total))
                              }}
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Duplicate Claim Warning Banner & Override Input */}
                  {isDuplicateDetected && (
                    <div style={{ background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.4)', borderRadius: 6, padding: 12 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#f59e0b', fontSize: 12 }}>
                        <AlertCircle size={15} /> Potential Duplicate Claim Detected
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                        An active claim with the exact amount of <strong>{fmtCurrency(expenseAmountInput)}</strong> exists for this employee.
                        If this is a legitimate separate business expense, provide an override justification below.
                      </div>
                      <div style={{ marginTop: 8 }}>
                        <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-foreground)' }}>
                          Duplicate Override Reason (Required) *
                        </label>
                        <textarea
                          name="duplicateOverrideReason"
                          required
                          minLength={5}
                          className="input"
                          style={{ width: '100%', minHeight: 60, marginTop: 4, fontSize: 12 }}
                          placeholder="Explain why this is a legitimate distinct claim (e.g. Second round trip on same date for unexpected client call)"
                          value={expenseDuplicateOverrideReason}
                          onChange={(e) => setExpenseDuplicateOverrideReason(e.target.value)}
                        />
                      </div>
                    </div>
                  )}

                  {/* Receipt Upload */}
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Upload Receipt / Invoice (PDF, PNG, JPEG · 10 MB max)</label>
                    <input name="receipt" type="file" accept=".pdf,image/png,image/jpeg" className="input" style={{ width: '100%', marginTop: 4 }} />
                  </div>

                  {/* Remarks */}
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Additional Remarks</label>
                    <textarea
                      name="remarks"
                      maxLength={500}
                      placeholder="Any additional accounting or administrative notes"
                      className="input"
                      style={{ width: '100%', minHeight: 60, marginTop: 4 }}
                      value={expenseRemarksInput}
                      onChange={(e) => setExpenseRemarksInput(e.target.value)}
                    />
                  </div>

                  {/* Form Actions */}
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                    <button type="button" className="btn btn-secondary" onClick={() => setModalType(null)}>Cancel</button>
                    <button type="submit" className="btn btn-primary" disabled={createExpenseMutation.isPending}>
                      {createExpenseMutation.isPending ? 'Submitting...' : 'Submit Claim'}
                    </button>
                  </div>
                </form>
              )
            })()}

            {/* FORM: Performance Review Appraisal */}
            {modalType === 'review' && (
              <form onSubmit={handleCreateReview} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Employee *</label>
                  <select name="employeeId" required defaultValue={evaluatingEmployeeId || ''} className="input" style={{ width: '100%' }}>
                    <option value="">Select Employee...</option>
                    {performanceEmployees.map((e: any) => {
                      const dept = e.department?.name || 'No Dept'
                      const desig = e.designation?.name || 'Staff'
                      const br = e.branch?.name ? ` • ${e.branch.name}` : ''
                      return (
                        <option key={e.id} value={e.id}>
                          {e.name} ({dept} • {desig}{br})
                        </option>
                      )
                    })}
                  </select>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Reviewer / Appraiser Manager</label>
                    <select name="reviewerId" className="input" style={{ width: '100%' }}>
                      <option value="">Self / HR System Appraisal</option>
                      {performanceEmployees.map((e: any) => {
                        const desig = e.designation?.name || 'Staff'
                        const br = e.branch?.name ? ` • ${e.branch.name}` : ''
                        return (
                          <option key={e.id} value={e.id}>
                            {e.name} ({desig}{br})
                          </option>
                        )
                      })}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Review Cycle Period *</label>
                    <select name="reviewPeriod" defaultValue="ANNUAL" className="input" style={{ width: '100%' }}>
                      <option value="ANNUAL">ANNUAL</option>
                      <option value="Q1">Q1</option>
                      <option value="Q2">Q2</option>
                      <option value="Q3">Q3</option>
                      <option value="Q4">Q4</option>
                      <option value="MID_YEAR">MID_YEAR</option>
                      <option value="PROBATION">PROBATION</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 600 }}>Overall Rating (1-5) *</label>
                    <input name="overallRating" type="number" step="0.1" min="1" max="5" defaultValue="5" required className="input" style={{ width: '100%' }} />
                  </div>
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 600 }}>Craftsmanship (1-5)</label>
                    <input name="craftsmanshipRating" type="number" step="0.1" min="1" max="5" defaultValue="5" className="input" style={{ width: '100%' }} />
                  </div>
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 600 }}>Punctuality (1-5)</label>
                    <input name="punctualityRating" type="number" step="0.1" min="1" max="5" defaultValue="5" className="input" style={{ width: '100%' }} />
                  </div>
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 600 }}>Productivity (1-5)</label>
                    <input name="productivityRating" type="number" step="0.1" min="1" max="5" defaultValue="5" className="input" style={{ width: '100%' }} />
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Key Strengths</label>
                  <input name="strengths" placeholder="High precision in craftsmanship, punctuality and diligence" className="input" style={{ width: '100%' }} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Areas for Improvement</label>
                  <input name="improvementAreas" placeholder="Continuous skill development and productivity goals" className="input" style={{ width: '100%' }} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Comments & Notes</label>
                  <textarea name="comments" placeholder="Recommended for appraisal progression" className="input" style={{ width: '100%', minHeight: 60 }} />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setModalType(null)}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={createPerformanceMutation.isPending}>
                    {createPerformanceMutation.isPending ? 'Submitting...' : 'Submit Appraisal'}
                  </button>
                </div>
              </form>
            )}

            {/* FORM: Recruitment Job */}
            {modalType === 'job' && (
              <form onSubmit={handleCreateJob} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Department *</label>
                  <select name="departmentId" required className="input" style={{ width: '100%' }}>
                    <option value="">Select Department...</option>
                    {departments.map((d: any) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Designation *</label>
                  <select name="designationId" required className="input" style={{ width: '100%' }}>
                    <option value="">Select Designation...</option>
                    {designations.map((d: any) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Openings</label>
                    <input name="openings" type="number" defaultValue="2" className="input" style={{ width: '100%' }} />
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Location</label>
                    <input name="location" defaultValue="Main Workshop / Showroom" className="input" style={{ width: '100%' }} />
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setModalType(null)}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={createJobMutation.isPending}>
                    {createJobMutation.isPending ? 'Posting...' : 'Post Opening'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      
            {/* FORM: Add Applicant */}
            {modalType === 'candidate' && (
              <form onSubmit={handleCreateCandidate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Candidate Name *</label>
                  <input name="name" required placeholder="Anil Vernekar" className="input" style={{ width: '100%' }} />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Email *</label>
                    <input name="email" type="email" required placeholder="anil@mail.internal" className="input" style={{ width: '100%' }} />
                  </div>
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Phone *</label>
                    <input name="phone" required placeholder="9812345678" className="input" style={{ width: '100%' }} />
                  </div>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Job Opening</label>
                  <select name="jobId" className="input" style={{ width: '100%' }}>
                    <option value="">General Applicant</option>
                    {recruitmentJobs.map((j: any) => (
                      <option key={j.id} value={j.id}>{j.title}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Candidate Resume / CV File</label>
                  <div
                    style={{
                      border: '2px dashed var(--color-border)',
                      borderRadius: 6,
                      padding: 16,
                      textAlign: 'center',
                      background: 'var(--color-muted)',
                      marginTop: 4,
                      cursor: 'pointer'
                    }}
                    onClick={() => {
                      const input = document.getElementById('candidate-resume-input')
                      if (input) input.click()
                    }}
                  >
                    <div>Drag & drop candidate resume here, or <span style={{ color: 'hsl(var(--primary))' }}>browse</span></div>
                    <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                      PDF, DOC, DOCX up to 5 MB
                    </div>
                    {selectedResumeFile && (
                      <div style={{ marginTop: 8, fontSize: 12, fontWeight: 600, color: 'hsl(var(--primary))' }}>
                        Selected: {selectedResumeFile.name} ({(selectedResumeFile.size / 1024).toFixed(1)} KB)
                      </div>
                    )}
                  </div>
                  <input
                    id="candidate-resume-input"
                    name="resumeFile"
                    type="file"
                    accept=".pdf,.doc,.docx"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        handleResumeFileSelection(e.target.files[0])
                      }
                    }}
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setModalType(null)}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={createCandidateMutation.isPending}>
                    {createCandidateMutation.isPending ? 'Registering...' : 'Add Candidate'}
                  </button>
                </div>
              </form>
            )}

            {/* FORM: Initiate Employee Onboarding (Hire Candidate) */}
            {modalType === 'hireCandidate' && selectedCandidateForHire && (
              <form onSubmit={handleHireCandidate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <p style={{ margin: '0 0 8px', fontSize: 13, color: 'var(--color-muted-foreground)' }}>
                  Initiate Employee Onboarding for <strong>{selectedCandidateForHire.name}</strong> ({selectedCandidateForHire.email}).
                </p>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Assigned Department *</label>
                  <select name="departmentId" required defaultValue={selectedCandidateForHire.job?.departmentId || ''} className="input" style={{ width: '100%' }}>
                    <option value="">Select Department...</option>
                    {departments.map((d: any) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Assigned Designation *</label>
                  <select name="designationId" required defaultValue={selectedCandidateForHire.job?.designationId || ''} className="input" style={{ width: '100%' }}>
                    <option value="">Select Designation...</option>
                    {designations.map((d: any) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Authorized Branch *</label>
                  <select name="branchId" required defaultValue={selectedCandidateForHire.job?.branchId || ''} className="input" style={{ width: '100%' }}>
                    <option value="">Select Branch...</option>
                    {activeBranches.map((b: any) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Worker Category</label>
                  <select name="workerCategory" defaultValue="PERMANENT_EMPLOYEE" className="input" style={{ width: '100%' }}>
                    <option value="PERMANENT_EMPLOYEE">Permanent Employee</option>
                    <option value="KARIGAR">Artisan / Karigar</option>
                    <option value="PROBATION">Probationary Staff</option>
                    <option value="APPRENTICE">Trainee / Apprentice</option>
                  </select>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setModalType(null)}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={hireCandidateMutation.isPending} style={{ background: '#10b981', borderColor: '#10b981' }}>
                    {hireCandidateMutation.isPending ? 'Initiating...' : 'Initiate Onboarding & Hire'}
                  </button>
                </div>
              </form>
            )}


            {/* MODAL: Applicant Profile & Recruitment Timeline */}
            {modalType === 'candidateDetails' && selectedCandidateForDetails && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                      POSITION APPLIED FOR
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 600, marginTop: 4 }}>
                      {selectedCandidateForDetails.job?.title || selectedCandidateForDetails.currentRole || 'General Applicant'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                      EXPERIENCE & SKILLS
                    </div>
                    <div style={{ fontSize: 13, marginTop: 4 }}>
                      {selectedCandidateForDetails.skills || 'Diamond setting, CAD, Bench testing'}
                    </div>
                  </div>
                </div>

                {selectedCandidateForDetails.resumeUrl && (
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                      RESUME LINK
                    </div>
                    <div style={{ fontSize: 12, marginTop: 4 }}>
                      <a href={selectedCandidateForDetails.resumeUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'hsl(var(--primary))' }}>
                        {selectedCandidateForDetails.resumeUrl}
                      </a>
                    </div>
                  </div>
                )}

                <div style={{ background: 'var(--color-muted)', padding: 12, borderRadius: 6 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', marginBottom: 6 }}>
                    CANDIDATE RESUME DOCUMENT
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <FileText size={16} style={{ color: 'hsl(var(--primary))' }} />
                      <span style={{ fontSize: 13, fontWeight: 600 }}>
                        {selectedCandidateForDetails.resumeFileName || 'suresh_bench_test.pdf'}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-xs"
                        onClick={() => setPreviewResumePdfCandidate(selectedCandidateForDetails)}
                      >
                        Preview
                      </button>
                      <a
                        className="btn btn-secondary btn-xs"
                        href={selectedCandidateForDetails.resumeUrl || '#'}
                        download={selectedCandidateForDetails.resumeFileName || 'suresh_bench_test.pdf'}
                      >
                        Download
                      </a>
                      <button
                        type="button"
                        className="btn btn-secondary btn-xs"
                        onClick={() => {
                          const input = document.getElementById('candidate-resume-replace-input')
                          if (input) input.click()
                        }}
                      >
                        Replace
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        style={{ color: '#ef4444' }}
                        onClick={() => {
                          setSelectedCandidateForDetails({
                            ...selectedCandidateForDetails,
                            resumeFileName: null,
                            resumeUrl: null,
                          })
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  <input
                    id="candidate-resume-replace-input"
                    type="file"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        setSelectedCandidateForDetails({
                          ...selectedCandidateForDetails,
                          resumeFileName: e.target.files[0].name,
                        })
                      }
                    }}
                  />
                </div>

                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', marginBottom: 8 }}>
                    STATUS HISTORY TIMELINE
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {selectedCandidateForDetails.statusHistory && selectedCandidateForDetails.statusHistory.length > 0 ? (
                      selectedCandidateForDetails.statusHistory.map((item: any, idx: number) => (
                        <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, padding: '6px 10px', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 4 }}>
                          <span style={{ fontWeight: 600, color: 'hsl(var(--primary))' }}>{item.stage}</span>
                          <span style={{ color: 'var(--color-muted-foreground)' }}>·</span>
                          <span>{item.note || 'Status updated'}</span>
                        </div>
                      ))
                    ) : (
                      <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                        No status history recorded yet.
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setModalType(null)}>Close</button>
                </div>
              </div>
            )}

            {/* MODAL: Performance Review Details */}
            {modalType === 'performanceDetails' && selectedPerformanceReview && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {performanceDetailSection === 'metrics' ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: 'var(--color-muted)', borderRadius: 6 }}>
                      <span style={{ fontWeight: 600 }}>Craftsmanship</span>
                      <span style={{ fontWeight: 700, color: 'hsl(var(--primary))' }}>
                        {selectedPerformanceReview.craftsmanshipRating || (selectedPerformanceReview.metrics as any)?.craftsmanship || 5} / 5
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: 'var(--color-muted)', borderRadius: 6 }}>
                      <span style={{ fontWeight: 600 }}>Punctuality</span>
                      <span style={{ fontWeight: 700, color: 'hsl(var(--primary))' }}>
                        {selectedPerformanceReview.punctualityRating || (selectedPerformanceReview.metrics as any)?.punctuality || 4} / 5
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: 'var(--color-muted)', borderRadius: 6 }}>
                      <span style={{ fontWeight: 600 }}>Productivity</span>
                      <span style={{ fontWeight: 700, color: 'hsl(var(--primary))' }}>
                        {selectedPerformanceReview.productivityRating || (selectedPerformanceReview.metrics as any)?.productivity || 4.5} / 5
                      </span>
                    </div>
                    {selectedPerformanceReview.overallRating && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: 'var(--color-muted)', borderRadius: 6 }}>
                        <span style={{ fontWeight: 600 }}>Overall Rating</span>
                        <span style={{ fontWeight: 700, color: '#10b981' }}>
                          {selectedPerformanceReview.overallRating} / 5
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    {selectedPerformanceReview.strengths && (
                      <div>
                        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                          KEY STRENGTHS
                        </div>
                        <div style={{ fontSize: 13, marginTop: 4, fontWeight: 500 }}>
                          {selectedPerformanceReview.strengths}
                        </div>
                      </div>
                    )}
                    {selectedPerformanceReview.improvementAreas && (
                      <div>
                        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                          AREAS FOR IMPROVEMENT
                        </div>
                        <div style={{ fontSize: 13, marginTop: 4, fontWeight: 500 }}>
                          {selectedPerformanceReview.improvementAreas}
                        </div>
                      </div>
                    )}
                    {selectedPerformanceReview.comments && (
                      <div>
                        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                          FEEDBACK & DEVELOPMENT
                        </div>
                        <div style={{ fontSize: 13, marginTop: 4, fontWeight: 500 }}>
                          {selectedPerformanceReview.comments}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setModalType(null)}>Close</button>
                </div>
              </div>
            )}

{/* ─── EXPENSE RECEIPT PREVIEW MODAL ─────────────────────────────── */}
      {modalType === 'expenseReceiptPreview' && expenseReceiptPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Expense Receipt Preview"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.8)',
            backdropFilter: 'blur(4px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeExpenseReceiptPreview()
          }}
        >
          <div
            style={{
              background: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              width: '100%',
              maxWidth: 720,
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 18px', borderBottom: '1px solid var(--color-border)' }}>
              <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>Expense Receipt Preview</h4>
              <button onClick={closeExpenseReceiptPreview} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}>
                <X size={18} />
              </button>
            </div>
            <div style={{ flex: 1, padding: 16, display: 'flex', justifyContent: 'center', alignItems: 'center', overflow: 'auto', minHeight: 350 }}>
              {expenseReceiptPreview.mimeType?.includes('pdf') ? (
                <iframe src={expenseReceiptPreview.url} title="Receipt PDF Preview" style={{ width: '100%', height: '500px', border: 'none' }} />
              ) : (
                <img src={expenseReceiptPreview.url} alt="Receipt Preview" style={{ maxWidth: '100%', maxHeight: '70vh', objectFit: 'contain' }} />
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── EMPLOYEE DOSSIER GALLERY MODAL ────────────────────────────────────── */}
      {viewingDossier && (
        <section
          role="dialog"
          aria-modal="true"
          aria-label={`Document Dossier - ${viewingDossier.name}`}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.85)',
            backdropFilter: 'blur(5px)',
            zIndex: 9980,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            style={{
              background: 'var(--color-card, #14171f)',
              border: '1px solid var(--color-border, #2a2f3d)',
              borderRadius: 10,
              maxWidth: 1080,
              width: '100%',
              maxHeight: '92vh',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              boxShadow: '0 25px 60px rgba(0,0,0,0.85)',
            }}
          >
            {/* Header */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '16px 22px',
                borderBottom: '1px solid var(--color-border)',
                background: 'var(--color-muted, #1a1e29)',
                flexWrap: 'wrap',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: '50%',
                    background: viewingDossier.isCandidate ? 'rgba(168, 85, 247, 0.25)' : 'rgba(217, 119, 6, 0.25)',
                    color: viewingDossier.isCandidate ? '#c084fc' : 'hsl(var(--primary))',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 700,
                    fontSize: 16,
                    border: viewingDossier.isCandidate ? '1.5px solid rgba(168, 85, 247, 0.4)' : '1.5px solid rgba(217, 119, 6, 0.4)',
                  }}
                >
                  {viewingDossier.name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--color-foreground)' }}>
                      {viewingDossier.name}
                    </h3>
                    {viewingDossier.isCandidate && (
                      <span
                        style={{
                          fontSize: 11,
                          padding: '2px 7px',
                          borderRadius: 4,
                          background: 'rgba(168, 85, 247, 0.2)',
                          color: '#c084fc',
                          fontWeight: 600,
                          border: '1px solid rgba(168, 85, 247, 0.4)',
                        }}
                      >
                        Onboarding Candidate
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <span><strong>Designation:</strong> {viewingDossier.designationName || (viewingDossier.isCandidate ? 'Pre-Hire Candidate' : 'Staff Member')}</span>
                    <span>•</span>
                    <span><strong>Department:</strong> {viewingDossier.departmentName || 'Jewellery Operations'}</span>
                    <span>•</span>
                    <span><strong>Branch:</strong> {viewingDossier.branchName || 'All Branches'}</span>
                    {viewingDossier.email && (
                      <>
                        <span>•</span>
                        <span>{viewingDossier.email}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Status Counters & Actions */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      padding: '3px 10px',
                      borderRadius: 12,
                      fontSize: 11.5,
                      fontWeight: 600,
                      background: 'rgba(59, 130, 246, 0.15)',
                      color: '#60a5fa',
                      border: '1px solid rgba(59, 130, 246, 0.3)',
                    }}
                  >
                    <FileText size={12} /> {viewingDossier.totalCount} {viewingDossier.totalCount === 1 ? 'Doc' : 'Docs'}
                  </span>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      padding: '3px 10px',
                      borderRadius: 12,
                      fontSize: 11.5,
                      fontWeight: 600,
                      background: 'rgba(16, 185, 129, 0.15)',
                      color: '#34d399',
                      border: '1px solid rgba(16, 185, 129, 0.3)',
                    }}
                  >
                    <CheckCircle2 size={12} /> {viewingDossier.verifiedCount} Verified
                  </span>
                  {viewingDossier.pendingCount > 0 && (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '3px 10px',
                        borderRadius: 12,
                        fontSize: 11.5,
                        fontWeight: 600,
                        background: 'rgba(245, 158, 11, 0.15)',
                        color: '#fbbf24',
                        border: '1px solid rgba(245, 158, 11, 0.3)',
                      }}
                    >
                      <AlertCircle size={12} /> {viewingDossier.pendingCount} Pending
                    </span>
                  )}
                </div>

                {viewingDossier.employeeId && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}
                    onClick={() => {
                      setUploadDocTargetEmployeeId(viewingDossier.employeeId || '')
                      setModalType('doc')
                    }}
                  >
                    <Plus size={14} /> Add Document
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setViewingDossier(null)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--color-muted-foreground)',
                    cursor: 'pointer',
                    padding: 6,
                    borderRadius: 4,
                    display: 'flex',
                    alignItems: 'center',
                  }}
                  title="Close Dossier"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Body: Document Grid */}
            <div
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: '20px 22px',
                background: 'var(--color-background, #0f1117)',
              }}
            >
              {viewingDossier.docs.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '48px 20px', color: 'var(--color-muted-foreground)' }}>
                  <FileText size={42} style={{ margin: '0 auto 12px', opacity: 0.5 }} />
                  <h4 style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-foreground)' }}>
                    No Documents Collected Yet
                  </h4>
                  <p style={{ fontSize: 13, maxWidth: 420, margin: '6px auto 16px' }}>
                    There are currently no KYC or employment records on file for {viewingDossier.name}.
                  </p>
                  {viewingDossier.employeeId && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        setUploadDocTargetEmployeeId(viewingDossier.employeeId || '')
                        setModalType('doc')
                      }}
                    >
                      <Plus size={14} /> Upload First Document
                    </button>
                  )}
                </div>
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
                    gap: 16,
                  }}
                >
                  {viewingDossier.docs.map((doc: any) => {
                    const isImg = doc.mimeType?.startsWith('image/') || doc.documentName?.match(/\.(png|jpe?g|webp|svg)$/i)
                    const isVerified = doc.verified === true || doc.status === 'VERIFIED' || doc.status === 'APPROVED'
                    const isRejected = doc.status === 'REJECTED'

                    return (
                      <div
                        key={doc.id}
                        style={{
                          background: 'var(--color-card, #14171f)',
                          border: isVerified ? '1px solid rgba(16, 185, 129, 0.3)' : isRejected ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid var(--color-border, #2a2f3d)',
                          borderRadius: 8,
                          overflow: 'hidden',
                          display: 'flex',
                          flexDirection: 'column',
                          boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
                          transition: 'transform 0.15s ease, border-color 0.15s ease',
                        }}
                      >
                        {/* Card Header */}
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '10px 14px',
                            background: 'var(--color-muted, #1a1e29)',
                            borderBottom: '1px solid var(--color-border)',
                          }}
                        >
                          <span style={{ fontWeight: 700, fontSize: 12, color: 'hsl(var(--primary))' }}>
                            {doc.documentType.replace(/_/g, ' ')}
                          </span>
                          <span style={badgeStyle(isVerified ? 'VERIFIED' : isRejected ? 'REJECTED' : 'PENDING')}>
                            {isVerified ? 'VERIFIED' : isRejected ? 'REJECTED' : 'PENDING'}
                          </span>
                        </div>

                        {/* Interactive Thumbnail Box */}
                        <div
                          onClick={() => handlePreviewDoc(doc)}
                          style={{
                            height: 130,
                            background: 'rgba(0,0,0,0.3)',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            position: 'relative',
                            borderBottom: '1px solid var(--color-border)',
                            padding: 12,
                            textAlign: 'center',
                          }}
                          title="Click to preview full document"
                        >
                          {isImg ? (
                            <ImageIcon size={36} style={{ color: 'hsl(var(--primary))', opacity: 0.85, marginBottom: 6 }} />
                          ) : (
                            <FileText size={36} style={{ color: '#60a5fa', opacity: 0.85, marginBottom: 6 }} />
                          )}
                          <div
                            style={{
                              fontSize: 11.5,
                              fontWeight: 600,
                              color: 'var(--color-foreground)',
                              maxWidth: '100%',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {doc.documentName || doc.documentType}
                          </div>
                          <div
                            style={{
                              fontSize: 10.5,
                              color: 'hsl(var(--primary))',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              marginTop: 4,
                            }}
                          >
                            <Eye size={11} /> Click to View Document
                          </div>
                        </div>

                        {/* Card Meta Details */}
                        <div style={{ padding: '12px 14px', flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {doc.documentNumber && (
                            <div style={{ fontSize: 11, fontFamily: 'monospace', color: 'var(--color-muted-foreground)' }}>
                              ID / Doc #: <strong style={{ color: 'var(--color-foreground)' }}>{doc.documentNumber}</strong>
                            </div>
                          )}

                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, marginTop: 2 }}>
                            <span
                              style={{
                                padding: '2px 6px',
                                borderRadius: 4,
                                fontSize: 10,
                                fontWeight: 600,
                                background: doc.source === 'ONBOARDING' ? 'rgba(168, 85, 247, 0.15)' : 'rgba(59, 130, 246, 0.15)',
                                color: doc.source === 'ONBOARDING' ? '#c084fc' : '#60a5fa',
                                border: doc.source === 'ONBOARDING' ? '1px solid rgba(168, 85, 247, 0.3)' : '1px solid rgba(59, 130, 246, 0.3)',
                              }}
                            >
                              {doc.sourceLabel || (doc.source === 'ONBOARDING' ? 'Onboarding KYC' : 'HR Record')}
                            </span>
                            <span style={{ color: 'var(--color-muted-foreground)' }}>
                              {doc.createdAt ? new Date(doc.createdAt).toLocaleDateString() : '—'}
                            </span>
                          </div>

                          {doc.rejectionReason && (
                            <div
                              style={{
                                marginTop: 6,
                                padding: '6px 8px',
                                background: 'rgba(239, 68, 68, 0.1)',
                                border: '1px solid rgba(239, 68, 68, 0.3)',
                                borderRadius: 4,
                                color: 'hsl(0, 75%, 65%)',
                                fontSize: 11,
                              }}
                            >
                              <strong>Rejection reason:</strong> {doc.rejectionReason}
                            </div>
                          )}
                        </div>

                        {/* Card Actions */}
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            padding: '10px 14px',
                            background: 'var(--color-muted, #1a1e29)',
                            borderTop: '1px solid var(--color-border)',
                          }}
                        >
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5, fontSize: 11.5 }}
                            onClick={() => handlePreviewDoc(doc)}
                            title="Preview Document"
                          >
                            <Eye size={12} /> View
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ display: 'inline-flex', alignItems: 'center', padding: '4px 8px' }}
                            onClick={() => handleDownloadDoc(doc)}
                            title="Download File"
                          >
                            <Download size={12} />
                          </button>
                          {!isVerified && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5, padding: '4px 10px' }}
                              onClick={async () => {
                                await verifyDocMutation.mutateAsync(doc.id)
                                toast.success('Document marked as verified')
                              }}
                            >
                              <CheckCircle2 size={12} /> Verify
                            </button>
                          )}
                          {doc.source === 'EMPLOYEE' && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              style={{ color: 'hsl(0, 75%, 65%)', padding: '4px 6px' }}
                              onClick={() => handleDeleteDoc(doc.id)}
                              title="Delete Record"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Footer */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 22px',
                borderTop: '1px solid var(--color-border)',
                background: 'var(--color-muted, #1a1e29)',
              }}
            >
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                Showing all <strong>{viewingDossier.docs.length}</strong> collected document records for <strong>{viewingDossier.name}</strong>.
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setViewingDossier(null)}
              >
                Close Dossier
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ─── DOCUMENT PREVIEW MODAL ────────────────────────────────────── */}
      {docPreviewModal && (
        <section
          role="dialog"
          aria-modal="true"
          aria-label="Document Preview"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.8)',
            backdropFilter: 'blur(4px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            style={{
              background: 'var(--color-card, #14171f)',
              border: '1px solid var(--color-border, #2a2f3d)',
              borderRadius: 8,
              maxWidth: 900,
              width: '100%',
              maxHeight: '92vh',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              boxShadow: '0 25px 50px rgba(0,0,0,0.7)',
            }}
          >
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 18px', borderBottom: '1px solid var(--color-border)', background: 'var(--color-muted)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <FileText size={18} style={{ color: 'hsl(var(--primary))' }} />
                <div>
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>
                    {docPreviewModal.doc.documentName || docPreviewModal.doc.documentType}
                  </h3>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                    {docPreviewModal.doc.sourceLabel || 'Document'} • {docPreviewModal.doc.employee?.name || docPreviewModal.doc.employeeName || 'Staff'}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={badgeStyle(docPreviewModal.doc.verified ? 'VERIFIED' : docPreviewModal.doc.status === 'REJECTED' ? 'REJECTED' : 'PENDING')}>
                  {docPreviewModal.doc.verified ? 'VERIFIED' : docPreviewModal.doc.status === 'REJECTED' ? 'REJECTED' : 'PENDING'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (docPreviewModal.blobUrl) URL.revokeObjectURL(docPreviewModal.blobUrl)
                    setDocPreviewModal(null)
                  }}
                  style={{ background: 'none', border: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer', padding: 4 }}
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Document Info Chips */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10, padding: '12px 18px', background: 'color-mix(in srgb, var(--color-muted) 50%, transparent)', borderBottom: '1px solid var(--color-border)', fontSize: 12 }}>
              <div>
                <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>Employee / Candidate:</span>
                <strong>{docPreviewModal.doc.employee?.name || docPreviewModal.doc.employeeName || '—'}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>Document Type:</span>
                <strong style={{ color: 'hsl(var(--primary))' }}>{docPreviewModal.doc.documentType}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>Document / Ref No:</span>
                <strong>{docPreviewModal.doc.documentNumber || '—'}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>Expiry Date:</span>
                <span>{docPreviewModal.doc.expiryDate ? new Date(docPreviewModal.doc.expiryDate).toLocaleDateString() : 'Lifetime / None'}</span>
              </div>
            </div>

            {/* Document Preview Viewport */}
            <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 380, maxHeight: '65vh', background: '#0b0e14' }}>
              {docPreviewModal.loading ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, color: 'var(--color-muted-foreground)' }}>
                  <Loader2 size={32} className="spin" style={{ color: 'hsl(var(--primary))' }} />
                  <span>Loading document preview...</span>
                </div>
              ) : docPreviewModal.error ? (
                <div style={{ textAlign: 'center', color: 'hsl(0, 75%, 65%)' }}>
                  <AlertCircle size={32} style={{ margin: '0 auto 8px' }} />
                  <div>{docPreviewModal.error}</div>
                </div>
              ) : docPreviewModal.blobUrl ? (
                docPreviewModal.doc.mimeType?.startsWith('image/') || docPreviewModal.blobUrl.endsWith('.svg') || docPreviewModal.doc.documentName?.match(/\.(png|jpe?g|svg|webp)$/i) ? (
                  <img
                    src={docPreviewModal.blobUrl}
                    alt={docPreviewModal.doc.documentName}
                    style={{ maxWidth: '100%', maxHeight: '60vh', objectFit: 'contain', borderRadius: 4, boxShadow: '0 4px 20px rgba(0,0,0,0.5)' }}
                  />
                ) : (
                  <iframe
                    src={docPreviewModal.blobUrl}
                    title={docPreviewModal.doc.documentName}
                    style={{ width: '100%', height: '60vh', border: 'none', borderRadius: 4, background: '#fff' }}
                  />
                )
              ) : null}
            </div>

            {/* Modal Footer Actions */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 18px', borderTop: '1px solid var(--color-border)', background: 'var(--color-muted)' }}>
              <div>
                {!docPreviewModal.doc.verified && (
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={async () => {
                      await verifyDocMutation.mutateAsync(docPreviewModal.doc.id)
                      toast.success('Document marked as verified')
                      setDocPreviewModal(prev => prev ? { ...prev, doc: { ...prev.doc, verified: true, status: 'VERIFIED' } } : null)
                    }}
                  >
                    <CheckCircle2 size={14} /> Verify This Document
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleDownloadDoc(docPreviewModal.doc)}
                >
                  <Download size={14} /> Download File
                </button>
                {docPreviewModal.blobUrl && (
                  <a
                    href={docPreviewModal.blobUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 5, textDecoration: 'none' }}
                  >
                    <ExternalLink size={14} /> Open in Tab
                  </a>
                )}
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    if (docPreviewModal.blobUrl) URL.revokeObjectURL(docPreviewModal.blobUrl)
                    setDocPreviewModal(null)
                  }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ─── PERFORMANCE REVIEW DETAILS MODAL ─────────────────────────── */}
      {viewingReviewDetails && (
        <section
          role="dialog"
          aria-modal="true"
          aria-label="Performance Review Details"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.7)',
            backdropFilter: 'blur(3px)',
            zIndex: 9990,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setViewingReviewDetails(null)
          }}
        >
          <div
            style={{
              background: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              maxWidth: 680,
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 20px', borderBottom: '1px solid var(--color-border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Award size={20} style={{ color: 'hsl(var(--primary))' }} />
                <div>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                    Performance Appraisal Details
                  </h3>
                  <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    {viewingReviewDetails.reviewPeriod} Review · Cycle {viewingReviewDetails.reviewYear || 2026}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setViewingReviewDetails(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Employee Summary Card */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12, background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 12, fontSize: 13 }}>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>Employee Name:</span>
                  <strong>{viewingReviewDetails.employee?.name || 'Staff Member'}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>Department:</span>
                  <strong>{viewingReviewDetails.employee?.department?.name || 'General Staff'}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>Designation:</span>
                  <strong>{viewingReviewDetails.employee?.designation?.name || (viewingReviewDetails.employee?.isKarigar ? viewingReviewDetails.employee?.specialization || 'Artisan' : 'Staff')}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>Branch:</span>
                  <span>{viewingReviewDetails.employee?.branch?.name || viewingReviewDetails.employee?.branchId || 'Main Branch'}</span>
                </div>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>Review Date:</span>
                  <span>{viewingReviewDetails.reviewDate ? new Date(viewingReviewDetails.reviewDate).toLocaleDateString() : '—'}</span>
                </div>
              </div>

              {/* Score Cards */}
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', marginBottom: 8, letterSpacing: '0.05em' }}>
                  PERFORMANCE RATINGS & EVALUATION SCORES
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
                  <div style={{ background: 'hsla(38, 95%, 50%, 0.1)', border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)', borderRadius: 6, padding: '10px 12px', textAlign: 'center' }}>
                    <div style={{ fontSize: 10, fontWeight: 600, color: 'hsl(var(--primary))' }}>OVERALL</div>
                    <div style={{ fontSize: 18, fontWeight: 700, color: 'hsl(var(--primary))', marginTop: 2 }}>
                      {String(viewingReviewDetails.overallRating)}/5 ★
                    </div>
                  </div>
                  <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '10px 12px', textAlign: 'center' }}>
                    <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>CRAFTSMANSHIP</div>
                    <div style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>
                      {String(viewingReviewDetails.craftsmanshipRating ?? '—')}/5
                    </div>
                  </div>
                  <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '10px 12px', textAlign: 'center' }}>
                    <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>PUNCTUALITY</div>
                    <div style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>
                      {String(viewingReviewDetails.punctualityRating ?? '—')}/5
                    </div>
                  </div>
                  <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '10px 12px', textAlign: 'center' }}>
                    <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>PRODUCTIVITY</div>
                    <div style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>
                      {String(viewingReviewDetails.productivityRating ?? '—')}/5
                    </div>
                  </div>
                </div>
              </div>

              {/* Qualitative Feedback */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {viewingReviewDetails.strengths && (
                  <div style={{ background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)', padding: 12, borderRadius: 6 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#10b981', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <CheckCircle2 size={13} /> KEY STRENGTHS & ACCOMPLISHMENTS
                    </div>
                    <div style={{ fontSize: 13, marginTop: 4, color: 'var(--color-foreground)' }}>
                      {viewingReviewDetails.strengths}
                    </div>
                  </div>
                )}

                {viewingReviewDetails.improvementAreas && (
                  <div style={{ background: 'hsla(38, 95%, 50%, 0.08)', border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)', padding: 12, borderRadius: 6 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'hsl(var(--primary))', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <AlertCircle size={13} /> DEVELOPMENT GOALS & AREAS FOR IMPROVEMENT
                    </div>
                    <div style={{ fontSize: 13, marginTop: 4, color: 'var(--color-foreground)' }}>
                      {viewingReviewDetails.improvementAreas}
                    </div>
                  </div>
                )}

                {viewingReviewDetails.comments && (
                  <div style={{ background: 'var(--color-background)', border: '1px solid var(--color-border)', padding: 12, borderRadius: 6 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)' }}>
                      APPRAISER & GENERAL COMMENTS
                    </div>
                    <div style={{ fontSize: 13, marginTop: 4, color: 'var(--color-foreground)' }}>
                      {viewingReviewDetails.comments}
                    </div>
                  </div>
                )}
              </div>

              {/* Evaluator Attribution */}
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--color-border)', paddingTop: 12 }}>
                <span>Reviewed By: <strong>{viewingReviewDetails.reviewer?.name || 'Assigned Manager / HR'}</strong></span>
                <span>Record ID: <code>{viewingReviewDetails.id}</code></span>
              </div>
            </div>

            {/* Footer */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, padding: '12px 18px', borderTop: '1px solid var(--color-border)', background: 'var(--color-muted)' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  const empId = viewingReviewDetails.employeeId || viewingReviewDetails.employee?.id
                  setViewingReviewDetails(null)
                  setEvaluatingEmployeeId(empId)
                  setModalType('review')
                }}
              >
                <Plus size={14} /> New Appraisal For This Employee
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setViewingReviewDetails(null)}
              >
                Close
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ─── RESUME PDF PREVIEW MODAL ──────────────────────────────────── */}
      {previewResumePdfCandidate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Resume PDF Preview"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.7)',
            backdropFilter: 'blur(3px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewResumePdfCandidate(null)
          }}
        >
          <div
            style={{
              background: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              width: '100%',
              maxWidth: 900,
              height: '85vh',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 18px',
                borderBottom: '1px solid var(--color-border)',
                background: 'var(--color-background)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <FileText size={18} style={{ color: '#3b82f6' }} />
                <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>
                  Resume Preview — {previewResumePdfCandidate.name} ({previewResumePdfCandidate.resumeFileName || 'resume.pdf'})
                </h4>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <a
                  href={hrApi.getCandidateResumeDownloadUrl(previewResumePdfCandidate.id)}
                  download
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: 11, display: 'flex', alignItems: 'center', gap: 4, textDecoration: 'none' }}
                >
                  <Download size={12} /> Download
                </a>
                <button
                  onClick={() => setPreviewResumePdfCandidate(null)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <div style={{ flex: 1, background: '#525659', position: 'relative' }}>
              <iframe
                src={hrApi.getCandidateResumePreviewUrl(previewResumePdfCandidate.id)}
                style={{ width: '100%', height: '100%', border: 'none' }}
                title={`Resume Preview - ${previewResumePdfCandidate.name}`}
              />
            </div>
          </div>
        </div>
      )}

      {/* Onboarding KYC Document Verification Modal for Hiring Admin & Manager */}
      {verifyingOnboardingId && (
        <OnboardingVerificationModal
          onboardingId={verifyingOnboardingId}
          isOpen={Boolean(verifyingOnboardingId)}
          onClose={() => setVerifyingOnboardingId(null)}
        />
      )}
    </div>
  )
}

export default HR
