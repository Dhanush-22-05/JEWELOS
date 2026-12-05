import { render, screen, fireEvent, act } from '@testing-library/react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { Topbar } from '../layouts/Topbar'
import * as BranchContextModule from '../store/BranchContext'
import * as AuthContextModule from '../store/AuthContext'
import * as NotificationContextModule from '../store/NotificationContext'
import * as ThemeContextModule from '../store/ThemeContext'

vi.mock('../components/GoldRateWidget', () => ({
  GoldRateWidget: () => <div data-testid="gold-rate-widget">GoldRate</div>,
}))

vi.mock('../components/GlobalSearch', () => ({
  GlobalSearch: () => null,
  useGlobalSearch: () => ({ open: false, setOpen: vi.fn() }),
}))

describe('Topbar Global Branch Switching UI Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks()

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { id: 'u1', name: 'Admin User', role: 'ADMIN', firstName: 'Admin', lastName: 'User' } as any,
      token: 'mock-token',
      isAuthenticated: true,
      isLoading: false,
      login: vi.fn(),
      logout: vi.fn(),
      hasPermission: vi.fn().mockReturnValue(true),
    })

    vi.spyOn(NotificationContextModule, 'useNotifications').mockReturnValue({
      notifications: [],
      unreadCount: 0,
      unreadAlertsCount: 0,
      isLoading: false,
      error: null,
      fetchNotifications: vi.fn(),
      markAsRead: vi.fn(),
      markAllAsRead: vi.fn(),
    })

    vi.spyOn(ThemeContextModule, 'useTheme').mockReturnValue({
      theme: 'dark',
      setTheme: vi.fn(),
    })
  })

  it('renders active branch name and code badge when user has an active branch', () => {
    vi.spyOn(BranchContextModule, 'useBranchContext').mockReturnValue({
      branches: [
        { id: 'b1', name: 'Main Showroom', code: 'MS', status: 'ACTIVE' },
        { id: 'b2', name: 'Bandra Store', code: 'BS', status: 'ACTIVE' },
      ],
      activeBranchId: 'b1',
      activeBranch: { id: 'b1', name: 'Main Showroom', code: 'MS', status: 'ACTIVE' },
      isOrgAdmin: true,
      canSwitchBranch: true,
      hasNoBranch: false,
      isLoading: false,
      error: null,
      setActiveBranchId: vi.fn(),
      refreshBranches: vi.fn(),
    })

    render(
      <MemoryRouter>
        <Topbar />
      </MemoryRouter>
    )

    expect(screen.getByText('Branch:')).toBeTruthy()
    expect(screen.getByText('Main Showroom')).toBeTruthy()
    expect(screen.getByText('MS')).toBeTruthy()
    expect(screen.getByText('ALL')).toBeTruthy()
  })

  it('shows locked icon and prevents opening dropdown for single assigned branch user', () => {
    vi.spyOn(BranchContextModule, 'useBranchContext').mockReturnValue({
      branches: [{ id: 'b1', name: 'Bandra Store', code: 'BS', status: 'ACTIVE' }],
      activeBranchId: 'b1',
      activeBranch: { id: 'b1', name: 'Bandra Store', code: 'BS', status: 'ACTIVE' },
      isOrgAdmin: false,
      canSwitchBranch: false, // Locked!
      hasNoBranch: false,
      isLoading: false,
      error: null,
      setActiveBranchId: vi.fn(),
      refreshBranches: vi.fn(),
    })

    render(
      <MemoryRouter>
        <Topbar />
      </MemoryRouter>
    )

    const branchSelector = screen.getByTitle(/Branch locked/i)
    expect(branchSelector).toBeTruthy()

    // Clicking should NOT open dropdown
    fireEvent.click(branchSelector)
    expect(screen.queryByText(/Organization Branches/i)).toBeNull()
    expect(screen.queryByText(/Assigned Branches/i)).toBeNull()
  })

  it('displays warning badge when user has no assigned branch', () => {
    vi.spyOn(BranchContextModule, 'useBranchContext').mockReturnValue({
      branches: [],
      activeBranchId: null,
      activeBranch: null,
      isOrgAdmin: false,
      canSwitchBranch: false,
      hasNoBranch: true, // No branch!
      isLoading: false,
      error: null,
      setActiveBranchId: vi.fn(),
      refreshBranches: vi.fn(),
    })

    render(
      <MemoryRouter>
        <Topbar />
      </MemoryRouter>
    )

    expect(screen.getByText('No Assigned Branch')).toBeTruthy()
  })

  it('opens dropdown and allows selecting another branch when permitted', async () => {
    const setActiveBranchId = vi.fn().mockResolvedValue(undefined)

    vi.spyOn(BranchContextModule, 'useBranchContext').mockReturnValue({
      branches: [
        { id: 'b1', name: 'Main Showroom', code: 'MS', status: 'ACTIVE' },
        { id: 'b2', name: 'Bandra Store', code: 'BS', status: 'ACTIVE' },
      ],
      activeBranchId: 'b1',
      activeBranch: { id: 'b1', name: 'Main Showroom', code: 'MS', status: 'ACTIVE' },
      isOrgAdmin: true,
      canSwitchBranch: true,
      hasNoBranch: false,
      isLoading: false,
      error: null,
      setActiveBranchId,
      refreshBranches: vi.fn(),
    })

    render(
      <MemoryRouter>
        <Topbar />
      </MemoryRouter>
    )

    const branchSelector = screen.getByTitle(/Organization Administrator/i)
    await act(async () => {
      fireEvent.click(branchSelector)
    })

    expect(screen.getByText('Organization Branches')).toBeTruthy()
    expect(screen.getByText('ORG ADMIN')).toBeTruthy()

    // Click on Bandra Store
    const bandraOption = screen.getByText('Bandra Store')
    await act(async () => {
      fireEvent.click(bandraOption)
    })

    expect(setActiveBranchId).toHaveBeenCalledWith('b2')
  })

  it('displays Assigned Branches and assigned count without ALL badge for multi-branch scoped user', async () => {
    vi.spyOn(BranchContextModule, 'useBranchContext').mockReturnValue({
      branches: [
        { id: 'b1', name: 'Bandra Store', code: 'BS', status: 'ACTIVE' },
        { id: 'b2', name: 'Andheri Store', code: 'AS', status: 'ACTIVE' },
      ],
      activeBranchId: 'b1',
      activeBranch: { id: 'b1', name: 'Bandra Store', code: 'BS', status: 'ACTIVE' },
      isOrgAdmin: false,
      canSwitchBranch: true,
      hasNoBranch: false,
      isLoading: false,
      error: null,
      setActiveBranchId: vi.fn(),
      refreshBranches: vi.fn(),
    })

    render(
      <MemoryRouter>
        <Topbar />
      </MemoryRouter>
    )

    expect(screen.getByText('Bandra Store')).toBeTruthy()
    expect(screen.queryByText('ALL')).toBeNull() // ALL badge must NOT be present!

    const branchSelector = screen.getByTitle(/Click to switch between your assigned branches/i)
    await act(async () => {
      fireEvent.click(branchSelector)
    })

    expect(screen.getByText('Assigned Branches')).toBeTruthy()
    expect(screen.getByText('2 Assigned')).toBeTruthy()
    expect(screen.queryByText('ORG ADMIN')).toBeNull() // ORG ADMIN badge must NOT be present!
  })
})
