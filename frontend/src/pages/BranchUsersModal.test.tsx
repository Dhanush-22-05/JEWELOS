import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BranchUsersModal } from './BranchUsersModal'
import * as branchApiModule from '@/api/branchApi'
import { toast } from 'sonner'

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}))

const MOCK_BRANCH: branchApiModule.Branch = {
  id: 'branch-cbe-101',
  companyId: 'comp-1',
  name: 'Coimbatore Showroom',
  code: 'CBE',
  status: 'ACTIVE',
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-01T00:00:00.000Z',
  warehousesCount: 2,
  membersCount: 3,
  inventoryItemsCount: 150,
}

const MOCK_BRANCH_USERS: branchApiModule.BranchUser[] = [
  {
    id: 'user_1_branch',
    userId: 'usr-1',
    name: 'Senthil Murugan',
    email: 'senthil@jewelos.com',
    phone: '+91 9876543210',
    roleId: 'role-admin',
    roleCode: 'ADMIN',
    roleName: 'Administrator',
    status: 'ACTIVE',
    mustSetPassword: false,
    hasPendingInvite: false,
    assignedAt: '2025-01-10T10:00:00.000Z',
    branchId: 'branch-cbe-101',
    branchName: 'Coimbatore Showroom',
  },
  {
    id: 'user_2_branch',
    userId: 'usr-2',
    name: 'Meena Kumari',
    email: 'meena@jewelos.com',
    phone: '+91 9876543211',
    roleId: 'role-mgr',
    roleCode: 'MANAGER',
    roleName: 'Manager',
    status: 'PENDING_SETUP',
    mustSetPassword: true,
    hasPendingInvite: true,
    assignedAt: '2025-01-15T12:00:00.000Z',
    branchId: 'branch-cbe-101',
    branchName: 'Coimbatore Showroom',
  },
  {
    id: 'user_3_branch',
    userId: 'usr-3',
    name: 'Karthik Raja',
    email: 'karthik@jewelos.com',
    phone: null,
    roleId: 'role-emp',
    roleCode: 'EMPLOYEE',
    roleName: 'Employee',
    status: 'ACTIVE',
    mustSetPassword: false,
    hasPendingInvite: false,
    assignedAt: '2025-02-01T09:00:00.000Z',
    branchId: 'branch-cbe-101',
    branchName: 'Coimbatore Showroom',
  },
]

function renderModal(onClose = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <BranchUsersModal branch={MOCK_BRANCH} onClose={onClose} />
    </QueryClientProvider>,
  )
}

describe('BranchUsersModal Component Suite', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('renders modal header, branch code, and KPI summary statistics', async () => {
    vi.spyOn(branchApiModule.branchApi, 'listUsers').mockResolvedValue(MOCK_BRANCH_USERS)

    renderModal()

    expect(screen.getByText(/Branch Users (?:& Leadership )?— Coimbatore Showroom/i)).toBeInTheDocument()
    expect(screen.getByText('CBE')).toBeInTheDocument()

    // Wait for user list to load
    await waitFor(() => {
      expect(screen.getByText('Senthil Murugan')).toBeInTheDocument()
    })

    // Check KPI statistics
    expect(screen.getByText('Active Personnel')).toBeInTheDocument()
    expect(screen.getByText('Administrators')).toBeInTheDocument()
    expect(screen.getByText('Managers')).toBeInTheDocument()
    expect(screen.getByText('Hiring In Pipeline')).toBeInTheDocument()
  })

  it('filters users by search text across name and email', async () => {
    vi.spyOn(branchApiModule.branchApi, 'listUsers').mockImplementation(async (_id, params) => {
      if (params?.search) {
        const q = params.search.toLowerCase()
        return MOCK_BRANCH_USERS.filter((u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q))
      }
      return MOCK_BRANCH_USERS
    })

    renderModal()

    await waitFor(() => {
      expect(screen.getByText('Senthil Murugan')).toBeInTheDocument()
      expect(screen.getByText('Meena Kumari')).toBeInTheDocument()
    })

    const searchInput = screen.getByPlaceholderText(/Search by name, email, or phone/i)
    fireEvent.change(searchInput, { target: { value: 'Meena' } })

    await waitFor(() => {
      expect(screen.getByText('Meena Kumari')).toBeInTheDocument()
      expect(screen.queryByText('Senthil Murugan')).not.toBeInTheDocument()
    })
  })

  it('opens Add User form modal with preselected branch and submits invitation for existing/direct user', async () => {
    vi.spyOn(branchApiModule.branchApi, 'listUsers').mockResolvedValue(MOCK_BRANCH_USERS)
    const addUserSpy = vi.spyOn(branchApiModule.branchApi, 'addUser').mockResolvedValue({
      user: {
        id: 'new_user_branch',
        userId: 'usr-new',
        name: 'Anand Kumar',
        email: 'anand@jewelos.com',
        phone: '+91 9998887776',
        roleId: 'role-mgr',
        roleCode: 'MANAGER',
        roleName: 'Manager',
        status: 'PENDING_SETUP',
        mustSetPassword: true,
        hasPendingInvite: true,
        assignedAt: new Date().toISOString(),
        branchId: 'branch-cbe-101',
        branchName: 'Coimbatore Showroom',
      },
      assignedExisting: false,
      isNewAccount: true,
      inviteToken: 'mock-secure-token-12345',
      inviteUrl: '/auth/setup-password?token=mock-secure-token-12345',
    })

    renderModal()

    await waitFor(() => {
      expect(screen.getByText('Senthil Murugan')).toBeInTheDocument()
    })

    // Click Add User / Hire Leader button
    const addButton = screen.getByRole('button', { name: /Hire Leader \/ Add User/i })
    fireEvent.click(addButton)

    // Switch to Existing / Direct Invite mode
    const directTab = screen.getByRole('button', { name: /Assign Existing \/ Direct Invite/i })
    fireEvent.click(directTab)

    // Fill the Add User form
    fireEvent.change(screen.getByPlaceholderText('e.g. Staff Member'), {
      target: { value: 'Anand Kumar' },
    })
    fireEvent.change(screen.getByPlaceholderText('staff@jewelos.com'), {
      target: { value: 'anand@jewelos.com' },
    })
    fireEvent.change(screen.getByPlaceholderText('+91 9876543210'), {
      target: { value: '+91 9998887776' },
    })

    // Submit form
    const submitBtn = screen.getByRole('button', { name: /Assign User/i })
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(addUserSpy).toHaveBeenCalledWith('branch-cbe-101', {
        name: 'Anand Kumar',
        email: 'anand@jewelos.com',
        phone: '+91 9998887776',
        role: 'MANAGER',
      })
    })

    // Shows invitation link ready banner
    await waitFor(() => {
      expect(screen.getByText(/User Account Provisioned/i)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Copy/i })).toBeInTheDocument()
    })
  })

  it('completes the dedicated Branch Leader hiring workflow with review step and invitation dispatch', async () => {
    vi.spyOn(branchApiModule.branchApi, 'listUsers').mockResolvedValue(MOCK_BRANCH_USERS)
    const hireLeaderSpy = vi.spyOn(branchApiModule.branchApi, 'hireLeader').mockResolvedValue({
      candidate: {
        id: 'applicant-1',
        name: 'Anandha Krishnan',
        email: 'anandha.krishnan@jewelos.com',
        phone: '+91 9876543299',
        designation: 'Branch Administrator',
        branchId: 'branch-cbe-101',
        branchName: 'Coimbatore Showroom',
        branchCode: 'CBE',
      },
      inviteToken: 'secure-token-lead-123',
      inviteUrl: '/onboarding/secure-token-lead-123',
      delivery: {
        email: { status: 'SENT', recipient: 'anandha.krishnan@jewelos.com' },
        whatsapp: { status: 'SENT', recipient: '+91 9876543299' },
      },
    })

    renderModal()

    await waitFor(() => {
      expect(screen.getByText('Senthil Murugan')).toBeInTheDocument()
    })

    // Click Hire Leader / Add User button
    const addButton = screen.getByRole('button', { name: /Hire Leader \/ Add User/i })
    fireEvent.click(addButton)

    // Sub-modal opens in LEADER_HIRING mode by default
    expect(screen.getByText(/Store Branch \(Preselected\)/i)).toBeInTheDocument()
    expect(screen.getByText(/Hired Leadership Designation/i)).toBeInTheDocument()

    // Fill the leader hiring form
    fireEvent.change(screen.getByPlaceholderText('e.g. Anandha Krishnan'), {
      target: { value: 'Anandha Krishnan' },
    })
    fireEvent.change(screen.getByPlaceholderText('anand.k@jewelos.com'), {
      target: { value: 'anandha.krishnan@jewelos.com' },
    })
    fireEvent.change(screen.getByPlaceholderText('+91 9876543210'), {
      target: { value: '+91 9876543299' },
    })

    // Click Review Invitation Details
    const reviewBtn = screen.getByRole('button', { name: /Review Invitation Details/i })
    fireEvent.click(reviewBtn)

    // Review screen should be visible
    expect(screen.getByText(/Review & Confirm Invitation/i)).toBeInTheDocument()
    expect(screen.getByText('Anandha Krishnan')).toBeInTheDocument()
    expect(screen.getByText('anandha.krishnan@jewelos.com')).toBeInTheDocument()
    expect(screen.getByText('+91 9876543299')).toBeInTheDocument()

    // Dispatch invitations
    const dispatchBtn = screen.getByRole('button', { name: /Send Invitation & Dispatch Links/i })
    fireEvent.click(dispatchBtn)

    await waitFor(() => {
      expect(hireLeaderSpy).toHaveBeenCalledWith('branch-cbe-101', {
        name: 'Anandha Krishnan',
        email: 'anandha.krishnan@jewelos.com',
        phone: '+91 9876543299',
        designation: 'Branch Administrator',
      })
    })

    // Verifies success screen with delivery badges
    await waitFor(() => {
      expect(screen.getByText(/Invitation Dispatched Successfully/i)).toBeInTheDocument()
      expect(screen.getByText(/Sent via SMTP/i)).toBeInTheDocument()
      expect(screen.getByText(/Sent via Twilio/i)).toBeInTheDocument()
    })
  })

  it('triggers revoke confirmation dialog and invokes revokeUser mutation', async () => {
    vi.spyOn(branchApiModule.branchApi, 'listUsers').mockResolvedValue(MOCK_BRANCH_USERS)
    const revokeSpy = vi.spyOn(branchApiModule.branchApi, 'revokeUser').mockResolvedValue({
      success: true,
      message: "User 'Karthik Raja' branch access has been successfully revoked.",
    })

    renderModal()

    await waitFor(() => {
      expect(screen.getByText('Karthik Raja')).toBeInTheDocument()
    })

    // Find Revoke button for Karthik Raja (last user)
    const revokeButtons = screen.getAllByRole('button', { name: /Revoke/i })
    fireEvent.click(revokeButtons[2]!)

    // Check confirmation prompt
    expect(screen.getByText(/Revoke Branch Access\?/i)).toBeInTheDocument()
    expect(screen.getByText(/Are you sure you want to remove/i)).toBeInTheDocument()

    // Click confirm revoke
    const confirmBtn = screen.getByRole('button', { name: /Yes, Revoke Access/i })
    fireEvent.click(confirmBtn)

    await waitFor(() => {
      expect(revokeSpy).toHaveBeenCalledWith('branch-cbe-101', 'usr-3')
    })
  })
})

