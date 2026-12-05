// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { HR } from './HR'
import { hrApi, onboardingApi } from '@/api/hrApi'

vi.mock('@/store/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'usr-admin', firstName: 'HR Admin', role: 'ADMIN', branchId: 'branch-1' },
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

const mockEmployees = [
  {
    id: 'emp-101',
    name: 'Rameshwar Soni',
    email: 'rameshwar@jewelos.com',
    phone: '9876543210',
    status: 'ACTIVE',
    branchId: 'branch-1',
    department: { id: 'dept-1', name: 'Artisan Workshop' },
    designation: { id: 'desig-1', name: 'Head Karigar' },
    branch: { id: 'branch-1', name: 'Main Showroom' },
  },
  {
    id: 'emp-102',
    name: 'Pooja Verma',
    email: 'pooja@jewelos.com',
    phone: '9876543211',
    status: 'ACTIVE',
    branchId: 'branch-2',
    department: { id: 'dept-2', name: 'Retail Sales' },
    designation: { id: 'desig-2', name: 'Sales Executive' },
    branch: { id: 'branch-2', name: 'Workshop Unit 1' },
  },
]

const mockDocuments = [
  {
    id: 'doc-1',
    employeeId: 'emp-101',
    employeeName: 'Rameshwar Soni',
    documentType: 'AADHAAR_FRONT',
    documentName: 'rameshwar_aadhaar_front.jpg',
    documentNumber: '1234-5678-9012',
    fileUrl: '/api/v1/hr/documents/doc-1/file',
    mimeType: 'image/jpeg',
    verified: true,
    status: 'VERIFIED',
    source: 'EMPLOYEE',
    sourceLabel: 'HR Record',
    createdAt: '2026-11-20T10:00:00.000Z',
    employee: mockEmployees[0],
  },
  {
    id: 'doc-2',
    employeeId: 'emp-101',
    employeeName: 'Rameshwar Soni',
    documentType: 'PAN_FRONT',
    documentName: 'rameshwar_pan.jpg',
    documentNumber: 'ABCDE1234F',
    fileUrl: '/api/v1/hr/documents/doc-2/file',
    mimeType: 'image/jpeg',
    verified: true,
    status: 'VERIFIED',
    source: 'EMPLOYEE',
    sourceLabel: 'HR Record',
    createdAt: '2026-11-20T10:05:00.000Z',
    employee: mockEmployees[0],
  },
  {
    id: 'doc-3',
    employeeId: 'emp-101',
    employeeName: 'Rameshwar Soni',
    documentType: 'EMPLOYMENT_CONTRACT',
    documentName: 'rameshwar_agreement.pdf',
    documentNumber: 'CTR-2026-88',
    fileUrl: '/api/v1/hr/documents/doc-3/file',
    mimeType: 'application/pdf',
    verified: false,
    status: 'PENDING',
    source: 'EMPLOYEE',
    sourceLabel: 'HR Record',
    createdAt: '2026-11-20T10:10:00.000Z',
    employee: mockEmployees[0],
  },
  {
    id: 'doc-4',
    onboardingId: 'onb-candidate-1',
    employeeId: null,
    employeeName: 'Kavita Patel',
    documentType: 'AADHAAR_FRONT',
    documentName: 'kavita_aadhaar.jpg',
    documentNumber: null,
    fileUrl: '/api/v1/employees/onboarding/onb-candidate-1/documents/doc-4/file',
    mimeType: 'image/jpeg',
    verified: true,
    status: 'VERIFIED',
    source: 'ONBOARDING',
    sourceLabel: 'Onboarding KYC',
    createdAt: '2026-11-21T08:00:00.000Z',
    employee: {
      id: 'onb-candidate-1',
      name: 'Kavita Patel',
      email: 'kavita@example.com',
      department: { name: 'Manufacturing' },
      designation: { name: 'Artisan Trainee' },
      branch: { name: 'Main Showroom' },
    },
  },
]

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const renderDocumentsTab = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity },
    },
  })

  vi.spyOn(hrApi, 'getDashboard').mockResolvedValue({
    totalEmployees: 2,
    activeEmployees: 2,
    onLeaveToday: 0,
    presentToday: 2,
    attendanceRate: 100,
    departmentCounts: [],
  } as any)
  vi.spyOn(hrApi, 'getEmployees').mockResolvedValue(mockEmployees as any)
  vi.spyOn(hrApi, 'getDepartments').mockResolvedValue([
    { id: 'dept-1', name: 'Artisan Workshop' },
    { id: 'dept-2', name: 'Retail Sales' },
  ] as any)
  vi.spyOn(hrApi, 'getDesignations').mockResolvedValue([
    { id: 'desig-1', name: 'Head Karigar' },
    { id: 'desig-2', name: 'Sales Executive' },
  ] as any)
  vi.spyOn(hrApi, 'getDocuments').mockResolvedValue(mockDocuments as any)
  vi.spyOn(onboardingApi, 'getOnboardings').mockResolvedValue([] as any)

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/hr/documents']}>
        <Routes>
          <Route path="/hr/:tab" element={<HR />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  )
}

describe('JewelOS Employee Documents Dossier & Gallery UI', () => {
  it('groups documents into employee dossiers instead of flat repetitive rows', async () => {
    renderDocumentsTab()

    // Verify sub-view switcher displays dossiers count
    await waitFor(() => {
      expect(screen.getByText(/Employee Document Dossiers/i)).toBeInTheDocument()
    })

    // Rameshwar Soni appears as ONE employee row with aggregated document count (3 documents)
    expect(screen.getAllByText('Rameshwar Soni').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('Head Karigar')).toBeInTheDocument()
    expect(screen.getByText('Artisan Workshop')).toBeInTheDocument()

    // View button on the side with document count
    const rameshwarViewBtn = screen.getByRole('button', { name: /View Documents \(3\)/i })
    expect(rameshwarViewBtn).toBeInTheDocument()

    // Candidate Kavita Patel also appears as ONE dossier with 1 document
    expect(screen.getByText('Kavita Patel')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /View Documents \(1\)/i })).toBeInTheDocument()
  })

  it('opens the Employee Dossier Gallery modal when clicking View Documents and displays all documents', async () => {
    renderDocumentsTab()

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /View Documents \(3\)/i })).toBeInTheDocument()
    })

    // Click View Documents for Rameshwar Soni
    const viewBtn = screen.getByRole('button', { name: /View Documents \(3\)/i })
    fireEvent.click(viewBtn)

    // Modal dialog opens
    let modalEl: HTMLElement | null = null
    await waitFor(() => {
      const modal = screen.getByRole('dialog', { name: /Document Dossier - Rameshwar Soni/i })
      expect(modal).toBeInTheDocument()
      modalEl = modal
    })

    // Displays all 3 documents for Rameshwar inside the modal
    const m = within(modalEl!)
    expect(m.getByText('rameshwar_aadhaar_front.jpg')).toBeInTheDocument()
    expect(m.getByText('rameshwar_pan.jpg')).toBeInTheDocument()
    expect(m.getByText('rameshwar_agreement.pdf')).toBeInTheDocument()

    // Document types
    expect(m.getByText('AADHAAR FRONT')).toBeInTheDocument()
    expect(m.getByText('PAN FRONT')).toBeInTheDocument()
    expect(m.getByText('EMPLOYMENT CONTRACT')).toBeInTheDocument()

    // Document numbers
    expect(m.getByText('1234-5678-9012')).toBeInTheDocument()
    expect(m.getByText('ABCDE1234F')).toBeInTheDocument()
    expect(m.getByText('CTR-2026-88')).toBeInTheDocument()

    // Action buttons inside cards: View and Download
    const viewButtons = m.getAllByRole('button', { name: /^View$/i })
    expect(viewButtons.length).toBe(3)

    // Close dossier modal
    const closeBtns = screen.getAllByRole('button', { name: /Close Dossier/i })
    fireEvent.click(closeBtns[0])

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Document Dossier - Rameshwar Soni/i })).not.toBeInTheDocument()
    })
  })

  it('does not render flat individual files toggle and exclusively displays employee dossiers', async () => {
    renderDocumentsTab()

    await waitFor(() => {
      expect(screen.getByText(/Employee Document Dossiers/i)).toBeInTheDocument()
    })

    expect(screen.queryByRole('button', { name: /All Individual Files/i })).not.toBeInTheDocument()
    expect(screen.getByText('EMPLOYEE / CANDIDATE')).toBeInTheDocument()
    expect(screen.getByText('DOCUMENTS COLLECTED')).toBeInTheDocument()
    expect(screen.getByText('KYC COMPLIANCE')).toBeInTheDocument()
  })
})
