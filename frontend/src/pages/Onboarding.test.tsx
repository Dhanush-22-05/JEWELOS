// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { Onboarding, OnboardingReview } from './Onboarding'
import { apiClient } from '@/api/apiClient'

const scenarios = [
  { form: 'employee', title: 'Employee application', field: 'Relevant experience or training' },
  { form: 'watchman', title: 'Watchman application', field: 'Security experience or training' },
  { form: 'manager', title: 'Manager application', field: 'Management experience' },
  { form: 'admin', title: 'Administrator application', field: 'Administrative experience' },
] as const

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('role-specific JewelOS application pages', () => {
  it.each(scenarios)('loads the $form form with server-confirmed role and branch', async scenario => {
    window.history.replaceState(null, '', '/onboarding/' + scenario.form + '?invite=sample-token')
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      formType: scenario.form,
      company: 'JewelOS Company',
      branch: 'Central Branch',
      branchId: 'branch-1',
      role: { code: scenario.form.toUpperCase(), name: scenario.form },
      expiresAt: '2026-10-11T00:00:00.000Z',
    }), { status: 200, headers: { 'content-type': 'application/json' } })))

    render(<BrowserRouter><Routes><Route path="/onboarding/:formType" element={<Onboarding />} /></Routes></BrowserRouter>)

    expect(await screen.findByRole('heading', { name: scenario.title })).toBeTruthy()
    expect(screen.getByText(/JewelOS Company/)).toBeTruthy()
    expect(screen.getAllByText(/Central Branch/).length).toBeGreaterThan(0)
    expect(screen.getByRole('textbox', { name: scenario.field })).toBeTruthy()
    expect(screen.getByLabelText(/Login email/)).toBeTruthy()
    expect(screen.getByLabelText(/Phone number/)).toBeTruthy()
    expect(screen.getByText(/30 day retention period/)).toBeTruthy()
    expect(screen.queryByText(/Aadhaar number/)).toBeNull()
    expect(screen.queryByText(/Start camera/)).toBeNull()
  })

  it('loads /onboarding/admin?invite=token directly with formTypeOverride and displays password setup fields', async () => {
    window.history.replaceState(null, '', '/onboarding/admin?invite=qR4EOUXeU-test')
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      formType: 'admin',
      company: 'JewelOS Flagship',
      branch: 'Salem Branch',
      branchId: 'salem-1',
      role: { code: 'ADMIN', name: 'Administrator' },
      candidateName: 'Dhanush',
      candidateEmail: 'salem@gmail.com',
      expiresAt: '2026-11-23T00:00:00.000Z',
    }), { status: 200, headers: { 'content-type': 'application/json' } })))

    render(<BrowserRouter><Routes><Route path="/onboarding/admin" element={<Onboarding formTypeOverride="admin" />} /></Routes></BrowserRouter>)

    expect(await screen.findByRole('heading', { name: 'Administrator application' })).toBeTruthy()
    expect(screen.getByText(/JewelOS Flagship/)).toBeTruthy()
    expect(screen.getAllByText(/Salem Branch/).length).toBeGreaterThan(0)
    expect(screen.getByDisplayValue('Dhanush')).toBeTruthy()
    expect(screen.getByDisplayValue('salem@gmail.com')).toBeTruthy()
    expect(screen.getByLabelText(/Create account password/)).toBeTruthy()
    expect(screen.getByLabelText(/Confirm account password/)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Submit application/i })).toBeTruthy()
  })

  it('maintains session when page is refreshed via sessionStorage token caching', async () => {
    sessionStorage.setItem('jewelos_onboarding_invite', 'cached-invite-token')
    window.history.replaceState(null, '', '/onboarding/admin') // No query param in URL on refresh

    vi.stubGlobal('fetch', vi.fn(async (url: any) => {
      expect(String(url)).toContain('cached-invite-token')
      return new Response(JSON.stringify({
        formType: 'admin',
        company: 'JewelOS Flagship',
        branch: 'Salem Branch',
        branchId: 'salem-1',
        role: { code: 'ADMIN', name: 'Administrator' },
        candidateName: 'Dhanush',
        candidateEmail: 'salem@gmail.com',
        expiresAt: '2026-11-23T00:00:00.000Z',
      }), { status: 200, headers: { 'content-type': 'application/json' } })
    }))

    render(<BrowserRouter><Routes><Route path="/onboarding/admin" element={<Onboarding formTypeOverride="admin" />} /></Routes></BrowserRouter>)

    expect(await screen.findByRole('heading', { name: 'Administrator application' })).toBeTruthy()
    expect(screen.getByDisplayValue('salem@gmail.com')).toBeTruthy()
  })
})

describe('OnboardingReview Management Onboarding page', () => {
  it('displays Main Branch first, groups other branches, and limits roles to Manager & Admin', async () => {
    const mockBranches = [
      {
        id: 'branch-1',
        name: 'Main Branch',
        companyId: 'company-1',
        company: { name: 'JewelOS Flagship' },
        roles: [
          { code: 'MANAGER', name: 'Branch Manager' },
          { code: 'ADMIN', name: 'Branch Admin' },
          { code: 'EMPLOYEE', name: 'Staff Employee' }, // Should be excluded
        ],
      },
      {
        id: 'branch-2',
        name: 'Tiruvannamalai Showroom',
        companyId: 'company-1',
        company: { name: 'JewelOS Flagship' },
        roles: [
          { code: 'MANAGER', name: 'Branch Manager' },
        ],
      },
      {
        id: 'branch-3',
        name: 'Test Timestamp Showroom 1792661668226', // Test branch should be filtered out
        companyId: 'company-1',
        company: { name: 'JewelOS Flagship' },
        roles: [{ code: 'MANAGER', name: 'Branch Manager' }],
      },
    ]

    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/onboarding/branches') return mockBranches as any
      if (url === '/onboarding/applications') return [] as any
      return [] as any
    })

    render(<BrowserRouter><OnboardingReview /></BrowserRouter>)

    // Verify Title
    expect(await screen.findByRole('heading', { name: /Branch Admin & Manager Onboarding/i })).toBeTruthy()

    // Verify Branch Dropdown
    const branchSelect = screen.getByLabelText('Branch') as HTMLSelectElement
    expect(branchSelect).toBeTruthy()

    // Main Branch should be the first option
    const options = Array.from(branchSelect.querySelectorAll('option'))
    expect(options[0].textContent).toContain('Main Branch')

    // Other Branches optgroup should exist and contain Tiruvannamalai Showroom
    const optgroup = branchSelect.querySelector('optgroup[label="Other Branches"]')
    expect(optgroup).toBeTruthy()
    expect(optgroup?.textContent).toContain('Tiruvannamalai Showroom')

    // Test timestamp branch should NOT be in the options
    expect(branchSelect.textContent).not.toContain('1792661668226')

    // Verify Role Dropdown strictly contains only Management roles
    const roleSelect = screen.getByLabelText('Role') as HTMLSelectElement
    const roleOptions = Array.from(roleSelect.querySelectorAll('option'))
    const roleValues = roleOptions.map(o => o.value)

    expect(roleValues).toContain('MANAGER')
    expect(roleValues).toContain('ADMIN')
    expect(roleValues).not.toContain('EMPLOYEE')
  })

  it('displays existing invitations list fetched from /onboarding/invites with candidate details, role, dates and badges', async () => {
    const mockBranches = [
      {
        id: 'branch-1',
        name: 'Main Branch',
        companyId: 'company-1',
        company: { name: 'JewelOS Flagship' },
        roles: [{ code: 'MANAGER', name: 'Branch Manager' }],
      },
    ]

    const mockInvites = [
      {
        id: 'inv-1',
        companyId: 'company-1',
        branchId: 'branch-1',
        authorizedRoleCode: 'MANAGER',
        candidateName: 'Vicky Anand',
        candidateEmail: 'vicky@example.com',
        deliveryStatus: 'SENT',
        deliveryError: null,
        status: 'ACTIVE',
        createdAt: '2026-11-20T10:00:00.000Z',
        expiresAt: '2026-11-22T10:00:00.000Z',
        usedAt: null,
        revokedAt: null,
        branch: { id: 'branch-1', name: 'Main Branch' },
      },
      {
        id: 'inv-2',
        companyId: 'company-1',
        branchId: 'branch-1',
        authorizedRoleCode: 'ADMIN',
        candidateName: 'Suresh Kumar',
        candidateEmail: 'suresh@example.com',
        deliveryStatus: 'FAILED',
        deliveryError: 'SMTP connect error',
        status: 'REVOKED',
        createdAt: '2026-11-19T08:00:00.000Z',
        expiresAt: '2026-11-21T08:00:00.000Z',
        usedAt: null,
        revokedAt: '2026-11-19T09:00:00.000Z',
        branch: { id: 'branch-1', name: 'Main Branch' },
      },
    ]

    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/onboarding/branches') return mockBranches as any
      if (url === '/onboarding/invites') return mockInvites as any
      if (url === '/onboarding/applications') return [] as any
      return [] as any
    })

    render(<BrowserRouter><OnboardingReview /></BrowserRouter>)

    // Verify Existing Invitations Section & Counts
    expect(await screen.findByRole('heading', { name: /Existing Invitations/i })).toBeTruthy()
    expect(await screen.findByText('2 total')).toBeTruthy()

    // Verify candidate details
    expect(screen.getByText('Vicky Anand')).toBeTruthy()
    expect(screen.getByText(/vicky@example\.com/)).toBeTruthy()
    expect(screen.getByText('Suresh Kumar')).toBeTruthy()
    expect(screen.getByText(/suresh@example\.com/)).toBeTruthy()

    // Verify Badges
    expect(screen.getAllByText('Email Sent').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Delivery Failed').length).toBeGreaterThan(0)
    expect(screen.getAllByText('ACTIVE').length).toBeGreaterThan(0)
    expect(screen.getAllByText('REVOKED').length).toBeGreaterThan(0)

    // Revoke button exists for ACTIVE invite only
    expect(screen.getByTestId('revoke-btn-inv-1')).toBeTruthy()
    expect(screen.queryByTestId('revoke-btn-inv-2')).toBeNull()
  })

  it('allows filtering existing invitations by search keyword and status', async () => {
    const mockBranches = [
      {
        id: 'branch-1',
        name: 'Main Branch',
        companyId: 'company-1',
        company: { name: 'JewelOS Flagship' },
        roles: [{ code: 'MANAGER', name: 'Branch Manager' }],
      },
    ]

    const mockInvites = [
      {
        id: 'inv-1',
        companyId: 'company-1',
        branchId: 'branch-1',
        authorizedRoleCode: 'MANAGER',
        candidateName: 'Vicky Anand',
        candidateEmail: 'vicky@example.com',
        deliveryStatus: 'SENT',
        deliveryError: null,
        status: 'ACTIVE',
        createdAt: '2026-11-20T10:00:00.000Z',
        expiresAt: '2026-11-22T10:00:00.000Z',
        usedAt: null,
        revokedAt: null,
        branch: { id: 'branch-1', name: 'Main Branch' },
      },
      {
        id: 'inv-2',
        companyId: 'company-1',
        branchId: 'branch-1',
        authorizedRoleCode: 'ADMIN',
        candidateName: 'Suresh Kumar',
        candidateEmail: 'suresh@example.com',
        deliveryStatus: 'FAILED',
        deliveryError: null,
        status: 'REVOKED',
        createdAt: '2026-11-19T08:00:00.000Z',
        expiresAt: '2026-11-21T08:00:00.000Z',
        usedAt: null,
        revokedAt: '2026-11-19T09:00:00.000Z',
        branch: { id: 'branch-1', name: 'Main Branch' },
      },
    ]

    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/onboarding/branches') return mockBranches as any
      if (url === '/onboarding/invites') return mockInvites as any
      if (url === '/onboarding/applications') return [] as any
      return [] as any
    })

    const { fireEvent } = await import('@testing-library/react')
    render(<BrowserRouter><OnboardingReview /></BrowserRouter>)

    await screen.findByRole('heading', { name: /Existing Invitations/i })

    // Search filter
    const searchInput = screen.getByLabelText('Search invitations')
    fireEvent.change(searchInput, { target: { value: 'Suresh' } })

    expect(screen.queryByText('Vicky Anand')).toBeNull()
    expect(screen.getByText('Suresh Kumar')).toBeTruthy()

    // Clear filter
    fireEvent.change(searchInput, { target: { value: '' } })
    expect(screen.getByText('Vicky Anand')).toBeTruthy()

    // Status filter: ACTIVE
    const statusSelect = screen.getByLabelText('Filter invitations by Status')
    fireEvent.change(statusSelect, { target: { value: 'ACTIVE' } })
    expect(screen.getByText('Vicky Anand')).toBeTruthy()
    expect(screen.queryByText('Suresh Kumar')).toBeNull()
  })

  it('prompts confirmation modal and invokes revoke endpoint upon confirmation', async () => {
    const mockBranches = [
      {
        id: 'branch-1',
        name: 'Main Branch',
        companyId: 'company-1',
        company: { name: 'JewelOS Flagship' },
        roles: [{ code: 'MANAGER', name: 'Branch Manager' }],
      },
    ]

    const mockInvites = [
      {
        id: 'inv-to-revoke',
        companyId: 'company-1',
        branchId: 'branch-1',
        authorizedRoleCode: 'MANAGER',
        candidateName: 'Target Revoke Candidate',
        candidateEmail: 'target.revoke@example.com',
        deliveryStatus: 'SENT',
        deliveryError: null,
        status: 'ACTIVE',
        createdAt: '2026-11-20T10:00:00.000Z',
        expiresAt: '2026-11-22T10:00:00.000Z',
        usedAt: null,
        revokedAt: null,
        branch: { id: 'branch-1', name: 'Main Branch' },
      },
    ]

    const getSpy = vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/onboarding/branches') return mockBranches as any
      if (url === '/onboarding/invites') return mockInvites as any
      if (url === '/onboarding/applications') return [] as any
      return [] as any
    })

    const postSpy = vi.spyOn(apiClient, 'post').mockImplementation(async () => {
      return {} as any
    })

    const { fireEvent } = await import('@testing-library/react')
    render(<BrowserRouter><OnboardingReview /></BrowserRouter>)

    await screen.findByRole('heading', { name: /Existing Invitations/i })

    // Click Revoke button
    const revokeBtn = screen.getByTestId('revoke-btn-inv-to-revoke')
    fireEvent.click(revokeBtn)

    // Confirmation modal should appear
    expect(await screen.findByText(/Revoke Invitation\?/i)).toBeTruthy()
    expect(screen.getByText(/Are you sure you want to revoke the invitation/i)).toBeTruthy()

    // Confirm revocation
    const confirmBtn = screen.getByTestId('confirm-revoke-btn')
    fireEvent.click(confirmBtn)

    expect(postSpy).toHaveBeenCalledWith('/onboarding/invites/inv-to-revoke/revoke', {})
  })

  it('displays submitted applications section with candidate name, email, branch, role, dates, document count, and status badge', async () => {
    const mockBranches = [
      {
        id: 'branch-1',
        name: 'Main Branch',
        companyId: 'company-1',
        company: { name: 'JewelOS Flagship' },
        roles: [{ code: 'MANAGER', name: 'Branch Manager' }],
      },
    ]

    const mockApps = [
      {
        id: 'app-1',
        companyId: 'company-1',
        branchId: 'branch-1',
        name: 'Priya Sharma',
        email: 'priya@example.com',
        phone: '9876543210',
        address: '123 Cross Cut Road, Gandhipuram',
        requestedRole: 'MANAGER',
        status: 'PENDING',
        verificationStatus: 'PENDING',
        documentReviewStatus: 'PENDING_REVIEW',
        documentCount: 6,
        verifiedDocumentCount: 2,
        mandatoryTotal: 6,
        submittedAt: '2026-11-20T12:00:00.000Z',
        reviewedAt: null,
        reviewedBy: null,
        reviewReason: null,
        branch: { id: 'branch-1', name: 'Main Branch' },
        activationStatus: 'PENDING',
      },
    ]

    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/onboarding/branches') return mockBranches as any
      if (url === '/onboarding/invites') return [] as any
      if (url === '/onboarding/applications') return mockApps as any
      return [] as any
    })

    render(<BrowserRouter><OnboardingReview /></BrowserRouter>)

    // Verify Submitted Applications section header
    expect(await screen.findByRole('heading', { name: /Submitted Applications/i })).toBeTruthy()
    expect(screen.getByText('1 total')).toBeTruthy()

    // Verify application card details
    expect(screen.getByText('Priya Sharma')).toBeTruthy()
    expect(screen.getByText(/priya@example\.com/)).toBeTruthy()
    expect(screen.getByText(/9876543210/)).toBeTruthy()
    expect(screen.getAllByText('Branch Manager').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Pending Review').length).toBeGreaterThan(0)
    expect(screen.getByText(/6\/6 Docs Uploaded/)).toBeTruthy()
    expect(screen.getByText(/\(2\/6 Verified\)/)).toBeTruthy()

    // Review button
    expect(screen.getByTestId('review-btn-app-1')).toBeTruthy()
  })

  it('filters submitted applications by status and search keyword', async () => {
    const mockBranches = [
      {
        id: 'branch-1',
        name: 'Main Branch',
        companyId: 'company-1',
        company: { name: 'JewelOS Flagship' },
        roles: [{ code: 'MANAGER', name: 'Branch Manager' }],
      },
    ]

    const mockApps = [
      {
        id: 'app-1',
        companyId: 'company-1',
        branchId: 'branch-1',
        name: 'Priya Sharma',
        email: 'priya@example.com',
        phone: '9876543210',
        requestedRole: 'MANAGER',
        status: 'PENDING',
        verificationStatus: 'PENDING',
        documentReviewStatus: 'PENDING_REVIEW',
        documentCount: 6,
        verifiedDocumentCount: 0,
        submittedAt: '2026-11-20T12:00:00.000Z',
        branch: { id: 'branch-1', name: 'Main Branch' },
        activationStatus: 'PENDING',
      },
      {
        id: 'app-2',
        companyId: 'company-1',
        branchId: 'branch-1',
        name: 'Rahul Verma',
        email: 'rahul@example.com',
        phone: '9123456789',
        requestedRole: 'ADMIN',
        status: 'UNDER_REVIEW',
        verificationStatus: 'UNDER_REVIEW',
        documentReviewStatus: 'UNDER_REVIEW',
        documentCount: 6,
        verifiedDocumentCount: 3,
        submittedAt: '2026-11-21T09:00:00.000Z',
        branch: { id: 'branch-1', name: 'Main Branch' },
        activationStatus: 'PENDING',
      },
    ]

    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/onboarding/branches') return mockBranches as any
      if (url === '/onboarding/invites') return [] as any
      if (url === '/onboarding/applications') return mockApps as any
      return [] as any
    })

    const { fireEvent } = await import('@testing-library/react')
    render(<BrowserRouter><OnboardingReview /></BrowserRouter>)

    await screen.findByRole('heading', { name: /Submitted Applications/i })

    // Search filter: 'Rahul'
    const searchInput = screen.getByLabelText('Search applications')
    fireEvent.change(searchInput, { target: { value: 'Rahul' } })

    expect(screen.queryByText('Priya Sharma')).toBeNull()
    expect(screen.getByText('Rahul Verma')).toBeTruthy()

    // Clear search
    fireEvent.change(searchInput, { target: { value: '' } })
    expect(screen.getByText('Priya Sharma')).toBeTruthy()
    expect(screen.getByText('Rahul Verma')).toBeTruthy()

    // Status filter: 'PENDING'
    const statusSelect = screen.getByLabelText('Filter applications by Status')
    fireEvent.change(statusSelect, { target: { value: 'PENDING' } })

    expect(screen.getByText('Priya Sharma')).toBeTruthy()
    expect(screen.queryByText('Rahul Verma')).toBeNull()
  })

  it('opens review modal, shows mandatory document slots, starts review, and locks approval when unverified', async () => {
    const mockBranches = [
      {
        id: 'branch-1',
        name: 'Main Branch',
        companyId: 'company-1',
        company: { name: 'JewelOS Flagship' },
        roles: [{ code: 'MANAGER', name: 'Branch Manager' }],
      },
    ]

    const mockDocs = [
      {
        id: 'doc-photo',
        documentType: 'PASSPORT_PHOTO',
        fileName: 'passport.jpg',
        fileSize: 102400,
        mimeType: 'image/jpeg',
        status: 'PENDING',
        rejectionReason: null,
        uploadedAt: '2026-11-20T12:00:00.000Z',
        verifiedAt: null,
      },
    ]

    const mockApp = {
      id: 'app-pending',
      companyId: 'company-1',
      branchId: 'branch-1',
      name: 'Anjali Menon',
      email: 'anjali@example.com',
      phone: '9988776655',
      address: '45 Lake View Road',
      requestedRole: 'MANAGER',
      status: 'PENDING',
      verificationStatus: 'PENDING',
      documentReviewStatus: 'PENDING_REVIEW',
      documentCount: 1,
      verifiedDocumentCount: 0,
      submittedAt: '2026-11-20T14:00:00.000Z',
      branch: { id: 'branch-1', name: 'Main Branch' },
      activationStatus: 'PENDING',
    }

    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/onboarding/branches') return mockBranches as any
      if (url === '/onboarding/invites') return [] as any
      if (url === '/onboarding/applications') return [mockApp] as any
      if (url === '/onboarding/applications/app-pending/documents') return mockDocs as any
      if (url === '/onboarding/applications/app-pending/audit') return [] as any
      return [] as any
    })

    const postSpy = vi.spyOn(apiClient, 'post').mockImplementation(async () => {
      return { id: 'app-pending', status: 'UNDER_REVIEW' } as any
    })

    const { fireEvent } = await import('@testing-library/react')
    render(<BrowserRouter><OnboardingReview /></BrowserRouter>)

    await screen.findByRole('heading', { name: /Submitted Applications/i })

    // Open Review Modal
    const reviewBtn = screen.getByTestId('review-btn-app-pending')
    fireEvent.click(reviewBtn)

    // Modal opens
    expect(await screen.findByRole('dialog', { name: /Review application/i })).toBeTruthy()
    expect(screen.getAllByText('Anjali Menon').length).toBeGreaterThan(0)
    expect(screen.getAllByText(/45 Lake View Road/).length).toBeGreaterThan(0)

    // Start Review button appears for PENDING app
    const startReviewBtn = screen.getByTestId('start-review-btn')
    expect(startReviewBtn).toBeTruthy()
    fireEvent.click(startReviewBtn)
    expect(postSpy).toHaveBeenCalledWith('/onboarding/applications/app-pending/start-review', {})

    // Check 6 mandatory document slots
    expect(screen.getByTestId('doc-row-PASSPORT_PHOTO')).toBeTruthy()
    expect(screen.getByTestId('doc-row-AADHAAR_FRONT')).toBeTruthy()
    expect(screen.getByTestId('doc-row-AADHAAR_BACK')).toBeTruthy()
    expect(screen.getByTestId('doc-row-PAN_FRONT')).toBeTruthy()
    expect(screen.getByTestId('doc-row-PAN_BACK')).toBeTruthy()
    expect(screen.getByTestId('doc-row-BANK_BOOK')).toBeTruthy()

    // Missing documents display Missing status
    expect(screen.getAllByText('Missing / Not Uploaded').length).toBe(5)

    // Approval button should be disabled / locked
    const approveBtn = screen.getByTestId('approve-application-btn') as HTMLButtonElement
    expect(approveBtn.disabled).toBe(true)
    expect(screen.getByText(/Approval is locked. All 6 mandatory documents must be uploaded and verified/i)).toBeTruthy()
  })

  it('allows verifying a document and enables approval when all 6 documents are verified', async () => {
    const mockBranches = [
      {
        id: 'branch-1',
        name: 'Main Branch',
        companyId: 'company-1',
        company: { name: 'JewelOS Flagship' },
        roles: [{ code: 'ADMIN', name: 'Branch Admin' }],
      },
    ]

    const allSixDocs = [
      { id: 'd-1', documentType: 'PASSPORT_PHOTO', fileName: 'photo.jpg', fileSize: 50000, mimeType: 'image/jpeg', status: 'VERIFIED', rejectionReason: null, uploadedAt: '2026-11-20T10:00:00.000Z', verifiedAt: '2026-11-20T11:00:00.000Z' },
      { id: 'd-2', documentType: 'AADHAAR_FRONT', fileName: 'aadhaar_f.jpg', fileSize: 80000, mimeType: 'image/jpeg', status: 'VERIFIED', rejectionReason: null, uploadedAt: '2026-11-20T10:00:00.000Z', verifiedAt: '2026-11-20T11:00:00.000Z' },
      { id: 'd-3', documentType: 'AADHAAR_BACK', fileName: 'aadhaar_b.jpg', fileSize: 80000, mimeType: 'image/jpeg', status: 'VERIFIED', rejectionReason: null, uploadedAt: '2026-11-20T10:00:00.000Z', verifiedAt: '2026-11-20T11:00:00.000Z' },
      { id: 'd-4', documentType: 'PAN_FRONT', fileName: 'pan_f.jpg', fileSize: 75000, mimeType: 'image/jpeg', status: 'VERIFIED', rejectionReason: null, uploadedAt: '2026-11-20T10:00:00.000Z', verifiedAt: '2026-11-20T11:00:00.000Z' },
      { id: 'd-5', documentType: 'PAN_BACK', fileName: 'pan_b.jpg', fileSize: 75000, mimeType: 'image/jpeg', status: 'VERIFIED', rejectionReason: null, uploadedAt: '2026-11-20T10:00:00.000Z', verifiedAt: '2026-11-20T11:00:00.000Z' },
      { id: 'd-6', documentType: 'BANK_BOOK', fileName: 'passbook.pdf', fileSize: 120000, mimeType: 'application/pdf', status: 'VERIFIED', rejectionReason: null, uploadedAt: '2026-11-20T10:00:00.000Z', verifiedAt: '2026-11-20T11:00:00.000Z' },
    ]

    const mockApp = {
      id: 'app-ready',
      companyId: 'company-1',
      branchId: 'branch-1',
      name: 'Karthik Raja',
      email: 'karthik@example.com',
      phone: '9840123456',
      requestedRole: 'ADMIN',
      status: 'UNDER_REVIEW',
      verificationStatus: 'UNDER_REVIEW',
      documentReviewStatus: 'UNDER_REVIEW',
      documentCount: 6,
      verifiedDocumentCount: 6,
      submittedAt: '2026-11-20T10:00:00.000Z',
      branch: { id: 'branch-1', name: 'Main Branch' },
      activationStatus: 'PENDING',
    }

    vi.spyOn(apiClient, 'get').mockImplementation(async (url: string) => {
      if (url === '/onboarding/branches') return mockBranches as any
      if (url === '/onboarding/invites') return [] as any
      if (url === '/onboarding/applications') return [mockApp] as any
      if (url === '/onboarding/applications/app-ready/documents') return allSixDocs as any
      if (url === '/onboarding/applications/app-ready/audit') return [] as any
      return [] as any
    })

    const postSpy = vi.spyOn(apiClient, 'post').mockImplementation(async () => {
      return { activationStatus: 'ACTIVE' } as any
    })

    const { fireEvent } = await import('@testing-library/react')
    render(<BrowserRouter><OnboardingReview /></BrowserRouter>)

    await screen.findByRole('heading', { name: /Submitted Applications/i })

    // Open Review Modal
    fireEvent.click(screen.getByTestId('review-btn-app-ready'))

    expect(await screen.findByRole('dialog', { name: /Review application/i })).toBeTruthy()

    // 6 of 6 Verified banner appears
    expect(await screen.findByText(/All 6 mandatory documents are verified/i)).toBeTruthy()

    // Approve button is enabled
    const approveBtn = screen.getByTestId('approve-application-btn') as HTMLButtonElement
    expect(approveBtn.disabled).toBe(false)

    // Click Approve
    fireEvent.click(approveBtn)

    // Confirmation dialog appears
    expect(await screen.findByText(/Approve Application & Provision User Account/i)).toBeTruthy()

    // Confirm approval
    const confirmBtn = screen.getByTestId('confirm-approve-action-btn')
    fireEvent.click(confirmBtn)

    expect(postSpy).toHaveBeenCalledWith('/onboarding/applications/app-ready/review', expect.objectContaining({
      decision: 'APPROVE',
    }))
  })
})
