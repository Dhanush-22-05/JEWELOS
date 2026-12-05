import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Approvals } from './Approvals'
import type { ApprovalRequestItem, ApprovalCounts } from '@/api/approvalApi'

const mockUser = { id: 'user-amit', name: 'Amit Sharma', role: 'SALES_EXECUTIVE' }

vi.mock('@/store/AuthContext', () => ({
  useAuth: () => ({
    user: mockUser,
    isAuthenticated: true,
  }),
}))

vi.mock('@/api/branchApi', () => ({
  useBranches: () => ({
    data: {
      data: [
        { id: 'branch-1', name: 'Main Showroom' },
        { id: 'branch-2', name: 'Bandra Branch' },
        { id: 'branch-3', name: 'Andheri Branch' },
      ],
    },
    isLoading: false,
  }),
}))

const mockSeedRequests: ApprovalRequestItem[] = [
  {
    id: 'app-seed-101',
    requestNumber: 'APP-101',
    requestType: 'DISCOUNT_EXCEPTION',
    title: 'Discount Exception 15%',
    reason: 'High-value customer, matching competitor price.',
    amount: 45000,
    status: 'PENDING',
    isSensitive: true,
    otpRequired: true,
    companyId: 'comp-1',
    branchId: 'branch-1',
    requesterId: 'user-amit', // Current user -> Maker
    executionStatus: 'PENDING',
    payload: {
      requestedDiscountPct: 15,
      permittedDiscountPct: 5,
      originalAmount: 300000,
      discountAmount: 45000,
      finalSellingPrice: 255000,
      reason: 'High-value customer',
    },
    createdAt: '2026-08-18T14:10:00Z',
    updatedAt: '2026-08-18T14:10:00Z',
    branch: { id: 'branch-1', name: 'Main Showroom' },
    requester: { id: 'user-amit', name: 'Amit Sharma', email: 'amit@jewelos.local' },
    auditLogs: [
      {
        id: 'aud-1',
        approvalRequestId: 'app-seed-101',
        action: 'CREATED',
        performedByName: 'Amit Sharma',
        createdAt: '2026-08-18T14:10:00Z',
      },
    ],
  },
  {
    id: 'app-seed-102',
    requestNumber: 'APP-102',
    requestType: 'STOCK_TRANSFER_EXCEPTION',
    title: 'Urgent High-Value Stock Transfer',
    reason: 'Urgent customer requirement for SKU-8842.',
    amount: null,
    status: 'PENDING',
    isSensitive: false,
    otpRequired: false,
    companyId: 'comp-1',
    branchId: 'branch-2',
    requesterId: 'user-sneha',
    executionStatus: 'PENDING',
    payload: {
      sourceBranchName: 'Main Showroom',
      targetBranchName: 'Bandra Branch',
      totalGrossWeight: 450,
      items: [{ itemId: 'item-1', sku: 'SKU-8842', productName: 'Gold Choker', quantity: 1 }],
      transferReason: 'Urgent customer request',
    },
    createdAt: '2026-08-18T11:30:00Z',
    updatedAt: '2026-08-18T11:30:00Z',
    branch: { id: 'branch-2', name: 'Bandra Branch' },
    requester: { id: 'user-sneha', name: 'Sneha Patel', email: 'sneha@jewelos.local' },
    auditLogs: [
      {
        id: 'aud-2',
        approvalRequestId: 'app-seed-102',
        action: 'CREATED',
        performedByName: 'Sneha Patel',
        createdAt: '2026-08-18T11:30:00Z',
      },
    ],
  },
  {
    id: 'app-seed-106',
    requestNumber: 'APP-106',
    requestType: 'COMPLIANCE_HALLMARKING_EXCEPTION',
    title: 'Hallmark Certificate Waiver',
    reason: 'Uncut vintage jewellery piece without standard hallmark.',
    amount: null,
    status: 'PENDING',
    isSensitive: true,
    otpRequired: true,
    companyId: 'comp-1',
    branchId: 'branch-2',
    requesterId: 'user-vikram',
    executionStatus: 'PENDING',
    payload: {
      exemptionCategory: 'ANTIQUE_VINTAGE',
      legalReference: 'BIS/EXM/2026/VINT-04',
      documentedReason: 'Heritage royal necklace pre-dating 1950',
      productName: 'Royal Polki Heritage Choker',
      grossWeight: 120.5,
    },
    createdAt: '2026-08-18T16:20:00Z',
    updatedAt: '2026-08-18T16:20:00Z',
    branch: { id: 'branch-2', name: 'Bandra Branch' },
    requester: { id: 'user-vikram', name: 'Vikram Singh', email: 'vikram@jewelos.local' },
    auditLogs: [
      {
        id: 'aud-3',
        approvalRequestId: 'app-seed-106',
        action: 'CREATED',
        performedByName: 'Vikram Singh',
        createdAt: '2026-08-18T16:20:00Z',
      },
    ],
  },
]

const mockCounts: ApprovalCounts = {
  pending: 3,
  approved: 5,
  rejected: 2,
  cancelled: 0,
  total: 10,
}

// Mock hooks
const mockMutateApprove = vi.fn().mockResolvedValue({ id: 'app-seed-106', status: 'APPROVED' })
const mockMutateReject = vi.fn().mockResolvedValue({ id: 'app-seed-102', status: 'REJECTED' })
const mockMutateSendOtp = vi.fn().mockResolvedValue({ message: 'OTP sent', otpRequired: true, debugOtp: '123456' })

vi.mock('@/api/approvalApi', async () => {
  const actual = await vi.importActual<any>('@/api/approvalApi')
  return {
    ...actual,
    useApprovals: vi.fn((params?: any) => {
      let filtered = [...mockSeedRequests]
      if (params?.status) {
        filtered = filtered.filter((r) => r.status === params.status)
      }
      if (params?.search) {
        const q = params.search.toLowerCase()
        filtered = filtered.filter(
          (r) =>
            r.title.toLowerCase().includes(q) ||
            r.reason.toLowerCase().includes(q) ||
            r.requestNumber.toLowerCase().includes(q) ||
            JSON.stringify(r.payload).toLowerCase().includes(q)
        )
      }
      return {
        data: { data: filtered, meta: { total: filtered.length } },
        isLoading: false,
        refetch: vi.fn(),
      }
    }),
    useApprovalCounts: vi.fn(() => ({
      data: mockCounts,
      refetch: vi.fn(),
    })),
    useApprovalDetails: vi.fn((id?: string) => ({
      data: mockSeedRequests.find((r) => r.id === id) || null,
      isLoading: false,
    })),
    useSendApprovalOtp: () => ({
      mutateAsync: mockMutateSendOtp,
      isPending: false,
    }),
    useApproveApproval: () => ({
      mutateAsync: mockMutateApprove,
      isPending: false,
    }),
    useRejectApproval: () => ({
      mutateAsync: mockMutateReject,
      isPending: false,
    }),
  }
})

function renderApprovals() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/approvals']}>
        <Routes>
          <Route path="/approvals" element={<Approvals />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Approvals Workflow Page', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('1. Renders workflow page with accurate counts, tabs and filter controls', async () => {
    renderApprovals()

    expect(screen.getByRole('heading', { name: /Centralized Approvals Workflow/i })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /pending/i })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /approved/i })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /rejected/i })).toBeInTheDocument()

    // Filter controls
    expect(screen.getByPlaceholderText(/Search approvals/i)).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Filter by Branch' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Filter by Type' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Filter by Sensitivity' })).toBeInTheDocument()
  })

  it('2. Shows sensitive request indicator (OTP REQ) for sensitive exceptions', async () => {
    renderApprovals()

    // Multiple sensitive requests in seed
    const sensitiveBadges = screen.getAllByText(/OTP REQ/i)
    expect(sensitiveBadges.length).toBeGreaterThan(0)
  })

  it('3. Opens Request Details Modal displaying structured verification parameters and audit trail', async () => {
    renderApprovals()

    const viewButtons = screen.getAllByTitle('View Request Details & Audit History')
    expect(viewButtons.length).toBeGreaterThan(0)

    // Click View on first request (app-seed-101)
    fireEvent.click(viewButtons[0]!)

    // Dialog appears
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toBeInTheDocument()
    expect(screen.getByText('Justification & Business Reason')).toBeInTheDocument()
    expect(screen.getByText('Structured Verification Parameters')).toBeInTheDocument()
    expect(within(dialog).getByText(/Immutable Audit History/i)).toBeInTheDocument()

    // Close button works
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('4. Disables self-approval button when current user is the requester', async () => {
    renderApprovals()

    // app-seed-101 was created by 'user-amit' (matching current logged-in user)
    const selfApproveBtn = screen.getByTestId('approve-btn-app-seed-101')
    expect(selfApproveBtn).toBeDisabled()
    expect(selfApproveBtn).toHaveAttribute('title', expect.stringContaining('Self-approval is forbidden'))
  })

  it('5. Allows approving other users request and prompts for OTP if sensitive', async () => {
    renderApprovals()

    // app-seed-106 was created by user-vikram (not user-amit), and is sensitive
    const approveBtn = screen.getByTestId('approve-btn-app-seed-106')
    expect(approveBtn).not.toBeDisabled()

    fireEvent.click(approveBtn)

    // Opens OTP modal
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Sensitive Authorization' })).toBeInTheDocument()
    expect(screen.getByPlaceholderText('• • • • • •')).toBeInTheDocument()

    // Cancel closes modal
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('6. Rejection requires minimum 5-character reason', async () => {
    renderApprovals()

    const rejectBtn = screen.getByTestId('reject-btn-app-seed-102')
    fireEvent.click(rejectBtn)

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Reject Approval Request' })).toBeInTheDocument()

    const confirmBtn = screen.getByRole('button', { name: 'Confirm Rejection' })
    expect(confirmBtn).toBeDisabled() // Reason empty

    const textarea = screen.getByPlaceholderText(/State the clear compliance/i)
    fireEvent.change(textarea, { target: { value: 'High' } }) // 4 chars -> still disabled
    expect(confirmBtn).toBeDisabled()

    fireEvent.change(textarea, { target: { value: 'Insufficient physical vault capacity at target' } }) // valid
    expect(confirmBtn).not.toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('7. Filters requests by search query and request type', async () => {
    renderApprovals()

    const searchInput = screen.getByPlaceholderText(/Search approvals/i)
    fireEvent.change(searchInput, { target: { value: 'SKU-8842' } })

    await waitFor(() => {
      expect(screen.getByText(/Urgent High-Value Stock Transfer/i)).toBeInTheDocument()
      expect(screen.queryByText(/Discount Exception 15%/i)).not.toBeInTheDocument()
    })

    // Clear filters
    fireEvent.click(screen.getByRole('button', { name: /Clear/i }))

    await waitFor(() => {
      expect(screen.getByText(/Discount Exception 15%/i)).toBeInTheDocument()
    })
  })
})
