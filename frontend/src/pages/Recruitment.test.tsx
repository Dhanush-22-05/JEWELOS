// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { HR } from './HR'
import { hrApi } from '@/api/hrApi'

vi.mock('@/store/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'usr-1', firstName: 'Admin', role: 'ADMIN', branchId: 'branch-1' },
    isAuthenticated: true,
  }),
}))

vi.mock('@/api/branchApi', () => ({
  useBranches: () => ({
    data: [
      { id: 'branch-1', name: 'Main Showroom', status: 'ACTIVE' },
      { id: 'branch-2', name: 'Workshop Unit 1', status: 'ACTIVE' },
    ],
  }),
}))

const mockJobs = [
  {
    id: 'job-1',
    title: 'Senior Diamond Setter',
    departmentId: 'dept-1',
    designationId: 'desig-1',
    branchId: 'branch-1',
    openings: 3,
    employmentType: 'FULL_TIME',
    location: 'Zaveri Bazaar Showroom',
    experienceYears: '3-5 years',
    requirements: 'Prong setting, micro-pave, 4C knowledge',
    jobDescription: 'Master jeweler for bespoke diamond jewellery',
    status: 'OPEN',
    department: { id: 'dept-1', name: 'Manufacturing' },
    designation: { id: 'desig-1', name: 'Master Setter' },
    branch: { id: 'branch-1', name: 'Main Showroom' },
    _count: { candidates: 2 },
  },
]

const mockCandidates = [
  {
    id: 'cand-1',
    jobId: 'job-1',
    name: 'Suresh Vernekar',
    email: 'suresh@karigar.internal',
    phone: '9820011223',
    source: 'WALK_IN',
    stage: 'SELECTED',
    currentRole: 'Diamond Setter',
    skills: 'Prong setting, CAD',
    resumeUrl: 'https://example.com/suresh-resume.pdf',
    resumeFileName: 'suresh_bench_test.pdf',
    resumeFilePath: 'uploads/resumes/suresh-sample.pdf',
    resumeMimeType: 'application/pdf',
    resumeFileSize: 1048576,
    resumeUploadedBy: 'HR_LEAD',
    resumeUploadedAt: '2026-11-20T10:00:00.000Z',
    interviewDate: '2026-11-20T00:00:00.000Z',
    interviewTime: '11:00 AM',
    rating: 5,
    interviewNotes: 'Exceptional bench test precision',
    rejectionReason: null,
    onboardingId: null,
    employeeId: null,
    statusHistory: [
      { stage: 'APPLIED', timestamp: '2026-11-18T10:00:00Z', note: 'Walk-in' },
      { stage: 'SELECTED', timestamp: '2026-11-20T12:00:00Z', note: 'Selected after bench test' },
    ],
    job: mockJobs[0],
    interviewer: { id: 'emp-1', name: 'Anand Mehta' },
  },
  {
    id: 'cand-2',
    jobId: 'job-1',
    name: 'Vijay Soni',
    email: 'vijay@mail.internal',
    phone: '9820044556',
    source: 'ONLINE',
    stage: 'REJECTED',
    currentRole: 'Junior Karigar',
    skills: 'Polishing',
    resumeUrl: null,
    interviewDate: null,
    interviewTime: null,
    rating: null,
    interviewNotes: null,
    rejectionReason: 'Lacked required diamond setting experience',
    onboardingId: null,
    employeeId: null,
    statusHistory: [
      { stage: 'APPLIED', timestamp: '2026-11-19T09:00:00Z', note: 'Online portal' },
      { stage: 'REJECTED', timestamp: '2026-11-19T14:00:00Z', note: 'Lacked required diamond setting experience' },
    ],
    job: mockJobs[0],
    interviewer: null,
  },
]

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const renderWithProviders = (initialTab = 'recruitment') => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity },
    },
  })

  // Mock HR API calls
  vi.spyOn(hrApi, 'getDashboard').mockResolvedValue({
    totalEmployees: 25,
    activeEmployees: 24,
    onLeaveToday: 1,
    presentToday: 23,
    attendanceRate: 95.8,
    departmentCounts: [{ departmentId: 'dept-1', count: 12 }],
  } as any)
  vi.spyOn(hrApi, 'getEmployees').mockResolvedValue([
    { id: 'emp-1', name: 'Anand Mehta', email: 'anand@jewelos.com', phone: '9900112233', status: 'ACTIVE' },
  ] as any)
  vi.spyOn(hrApi, 'getDepartments').mockResolvedValue([
    { id: 'dept-1', name: 'Manufacturing', code: 'MFG', active: true },
  ] as any)
  vi.spyOn(hrApi, 'getDesignations').mockResolvedValue([
    { id: 'desig-1', name: 'Master Setter', code: 'SETTER', departmentId: 'dept-1', active: true },
  ] as any)
  vi.spyOn(hrApi, 'getRecruitmentJobs').mockResolvedValue(mockJobs as any)
  vi.spyOn(hrApi, 'getJobCandidates').mockResolvedValue(mockCandidates as any)

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[`/hr/${initialTab}`]}>
        <Routes>
          <Route path="/hr/:tab" element={<HR />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('JewelOS Recruitment Module Frontend', () => {
  it('shows readable metric and feedback details for Performance reviews', async () => {
    vi.spyOn(hrApi, 'getPerformanceReviews').mockResolvedValue([{
      id: 'review-1',
      companyId: 'company-1',
      employeeId: 'employee-1',
      reviewPeriod: 'ANNUAL_2026',
      reviewYear: 2026,
      craftsmanshipRating: 5,
      punctualityRating: 4,
      productivityRating: 4.5,
      overallRating: 4.5,
      strengths: 'Excellent finish quality.',
      improvementAreas: 'Improve punctuality.',
      comments: 'Ready for advanced assignments.',
      status: 'FINALIZED',
      employee: { id: 'employee-1', name: 'Ramesh Soni', trainingParticipants: [] },
      reviewer: { id: 'reviewer-1', name: 'Assigned Manager' },
    }] as any)
    const { container } = renderWithProviders('performance')

    expect(await screen.findByText('Staff & Karigar Appraisals & Performance Reviews')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Appraisal Records Log/i }))
    const tableViewport = container.querySelector('.sticky-table-scroll') as HTMLDivElement
    expect(tableViewport).toBeInTheDocument()
    expect(tableViewport.style.maxHeight).toBe('')

    Object.defineProperties(tableViewport, {
      scrollWidth: { configurable: true, value: 1600 },
      clientWidth: { configurable: true, value: 800 },
    })
    fireEvent(window, new Event('resize'))

    expect(await screen.findByRole('scrollbar', {
      name: 'Performance reviews table horizontal scrollbar',
    })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'View metric breakdown for Ramesh Soni' }))
    expect(await screen.findByText('Metric Breakdown — Ramesh Soni')).toBeInTheDocument()
    expect(screen.getByText('Craftsmanship')).toBeInTheDocument()
    expect(screen.getByText('Craftsmanship').parentElement).toHaveTextContent(/5\s*\/\s*5/)

    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }))
    fireEvent.click(screen.getByRole('button', { name: 'View feedback and development for Ramesh Soni' }))
    expect(await screen.findByText('Feedback & Development — Ramesh Soni')).toBeInTheDocument()
    expect(screen.getByText('Excellent finish quality.')).toBeInTheDocument()
    expect(screen.getByText('Improve punctuality.')).toBeInTheDocument()
    expect(screen.getByText('Ready for advanced assignments.')).toBeInTheDocument()
  })

  it('renders Recruitment & Talent Acquisition header, metrics, and pipeline table', async () => {
    renderWithProviders('recruitment')

    // Header
    expect(await screen.findByText('Recruitment & Talent Acquisition')).toBeTruthy()
    expect(screen.getByText(/Job requisitions, applicant pipeline tracking/)).toBeTruthy()

    // Metrics cards
    expect(screen.getByText('ACTIVE JOB OPENINGS')).toBeTruthy()
    expect(screen.getByText('TOTAL APPLICANTS')).toBeTruthy()
    expect(screen.getByText('IN EVALUATION PIPELINE')).toBeTruthy()
    expect(screen.getByText('SELECTED & HIRED')).toBeTruthy()

    // Candidates in table
    expect(await screen.findByText('Suresh Vernekar')).toBeTruthy()
    expect(await screen.findByText('Vijay Soni')).toBeTruthy()
    expect(screen.getByText('9820011223')).toBeTruthy()
    expect(screen.getByText('suresh@karigar.internal')).toBeTruthy()

    // Rejection reason rendered for rejected candidate
    expect(screen.getByText(/Lacked required diamond setting experience/)).toBeTruthy()

    // Action buttons visible
    expect(screen.getByRole('button', { name: /Add Applicant/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Post Opening/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Hire & Onboard/i })).toBeTruthy()
  })

  it('switches to Job Openings subtab and displays requisition card details', async () => {
    renderWithProviders('recruitment')

    expect(await screen.findByText('Recruitment & Talent Acquisition')).toBeTruthy()

    // Switch to Job Openings tab
    const openingsTabBtn = screen.getByRole('button', { name: /Job Openings/i })
    fireEvent.click(openingsTabBtn)

    // Verify requisition card details
    expect(await screen.findByText('Senior Diamond Setter')).toBeTruthy()
    expect(screen.getByText(/3 Vacancies/i)).toBeTruthy()
    expect(screen.getByText(/2 Applicants/i)).toBeTruthy()
    expect(screen.getByText(/Zaveri Bazaar Showroom/i)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Edit/i })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /Close/i }).length).toBeGreaterThan(0)
  })

  it('opens Applicant Details modal showing profile, resume and timeline history', async () => {
    renderWithProviders('recruitment')

    expect(await screen.findByText('Suresh Vernekar')).toBeTruthy()

    // Click Details on Suresh
    const detailsButtons = screen.getAllByRole('button', { name: /Details/i })
    fireEvent.click(detailsButtons[0])

    // Verify modal content
    expect(await screen.findByText('Applicant Profile & Recruitment Timeline')).toBeTruthy()
    expect(screen.getByText('POSITION APPLIED FOR')).toBeTruthy()
    expect(screen.getByText('EXPERIENCE & SKILLS')).toBeTruthy()
    expect(screen.getByText(/https:\/\/example\.com\/suresh-resume\.pdf/i)).toBeTruthy()
    expect(screen.getByText('CANDIDATE RESUME DOCUMENT')).toBeTruthy()
    expect(screen.getByText('suresh_bench_test.pdf')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Preview/i })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Download/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Replace/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Delete/i })).toBeTruthy()
    expect(screen.getByText('STATUS HISTORY TIMELINE')).toBeTruthy()
    expect(screen.getByText('Selected after bench test')).toBeTruthy()
  })

  it('opens Add Applicant modal with drag-and-drop resume upload field', async () => {
    renderWithProviders('recruitment')

    expect(await screen.findByText('Recruitment & Talent Acquisition')).toBeTruthy()

    const addApplicantBtn = screen.getByRole('button', { name: /Add Applicant/i })
    fireEvent.click(addApplicantBtn)

    expect(await screen.findByText('Add Applicant (Registration)')).toBeTruthy()
    expect(screen.getByText(/Candidate Resume \/ CV File/i)).toBeTruthy()
    expect(screen.getByText(/Drag & drop candidate resume here, or/i)).toBeTruthy()
    expect(screen.getAllByText(/PDF, DOC, DOCX up to 5 MB/i).length).toBeGreaterThan(0)
  })

  it('opens Hire Candidate modal with pre-populated department and designation', async () => {
    renderWithProviders('recruitment')

    expect(await screen.findByText('Suresh Vernekar')).toBeTruthy()

    // Click Hire & Onboard button
    const hireButton = screen.getByRole('button', { name: /Hire & Onboard/i })
    fireEvent.click(hireButton)

    // Verify modal content
    expect(await screen.findByText('Initiate Employee Onboarding (Hire Candidate)')).toBeTruthy()
    expect(screen.getByText(/Initiate Employee Onboarding for/)).toBeTruthy()
    expect(screen.getByText('Assigned Department *')).toBeTruthy()
    expect(screen.getByText('Assigned Designation *')).toBeTruthy()
    expect(screen.getByText('Authorized Branch *')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Initiate Onboarding & Hire/i })).toBeTruthy()
  })
})
