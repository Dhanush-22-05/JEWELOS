import { renderHook, act, waitFor } from '@testing-library/react'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { BranchProvider, useBranchContext, ACTIVE_BRANCH_STORAGE_KEY } from '../store/BranchContext'
import { branchApi } from '../api/branchApi'

// Mock useAuth
let mockAuth: {
  isAuthenticated: boolean
  user: any
  isLoading: boolean
} = {
  isAuthenticated: true,
  user: {
    id: 'u1',
    name: 'Admin',
    role: 'ADMIN',
    isOrgAdmin: true,
    branchId: 'b1',
    authorizedBranches: [
      { id: 'b1', name: 'Main Showroom', code: 'MS', status: 'ACTIVE' },
      { id: 'b2', name: 'Bandra Branch', code: 'BB', status: 'ACTIVE' },
    ],
  },
  isLoading: false,
}

vi.mock('../store/AuthContext', () => ({
  useAuth: () => mockAuth,
}))

vi.mock('../api/branchApi', () => ({
  branchApi: {
    getAuthorized: vi.fn(),
    switchBranch: vi.fn(),
  },
}))

describe('BranchContext & RBAC Suite', () => {
  let queryClient: QueryClient

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
  })

  afterEach(() => {
    localStorage.clear()
  })

  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <BranchProvider>{children}</BranchProvider>
    </QueryClientProvider>
  )

  it('loads authorized branches and sets default branch for Organization Admin', async () => {
    vi.mocked(branchApi.getAuthorized).mockResolvedValue({
      isOrgAdmin: true,
      primaryCompanyId: 'comp-1',
      branches: [
        { id: 'b1', name: 'Main Showroom', code: 'MS', status: 'ACTIVE' },
        { id: 'b2', name: 'Bandra Branch', code: 'BB', status: 'ACTIVE' },
      ],
      defaultBranchId: 'b1',
    })

    const { result } = renderHook(() => useBranchContext(), { wrapper })

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })

    expect(result.current.isOrgAdmin).toBe(true)
    expect(result.current.canSwitchBranch).toBe(true)
    expect(result.current.hasNoBranch).toBe(false)
    expect(result.current.branches).toHaveLength(2)
    expect(result.current.activeBranchId).toBe('b1')
    expect(result.current.activeBranch?.name).toBe('Main Showroom')
    expect(localStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY)).toBe('b1')
  })

  it('marks canSwitchBranch false for single-branch scoped user', async () => {
    vi.mocked(branchApi.getAuthorized).mockResolvedValue({
      isOrgAdmin: false,
      primaryCompanyId: 'comp-1',
      branches: [
        { id: 'b2', name: 'Bandra Branch', code: 'BB', status: 'ACTIVE' },
      ],
      defaultBranchId: 'b2',
    })

    const { result } = renderHook(() => useBranchContext(), { wrapper })

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })

    expect(result.current.isOrgAdmin).toBe(false)
    expect(result.current.canSwitchBranch).toBe(false) // Locked to single branch!
    expect(result.current.activeBranchId).toBe('b2')
  })

  it('sets hasNoBranch true when user has zero assigned branches', async () => {
    vi.mocked(branchApi.getAuthorized).mockResolvedValue({
      isOrgAdmin: false,
      primaryCompanyId: 'comp-1',
      branches: [],
      defaultBranchId: null,
    })

    const { result } = renderHook(() => useBranchContext(), { wrapper })

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })

    expect(result.current.hasNoBranch).toBe(true)
    expect(result.current.activeBranchId).toBeNull()
    expect(result.current.activeBranch).toBeNull()
  })

  it('switches branch successfully and dispatches jwl:branch-changed event', async () => {
    vi.mocked(branchApi.getAuthorized).mockResolvedValue({
      isOrgAdmin: true,
      primaryCompanyId: 'comp-1',
      branches: [
        { id: 'b1', name: 'Main Showroom', code: 'MS', status: 'ACTIVE' },
        { id: 'b2', name: 'Bandra Branch', code: 'BB', status: 'ACTIVE' },
      ],
      defaultBranchId: 'b1',
    })
    vi.mocked(branchApi.switchBranch).mockResolvedValue({
      success: true,
      branchId: 'b2',
      branchName: 'Bandra Branch',
      branchCode: 'BB',
    })

    let eventDetail: any = null
    const handler = (e: any) => {
      eventDetail = e.detail
    }
    window.addEventListener('jwl:branch-changed', handler)

    const { result } = renderHook(() => useBranchContext(), { wrapper })

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })

    await act(async () => {
      await result.current.setActiveBranchId('b2')
    })

    expect(branchApi.switchBranch).toHaveBeenCalledWith('b2', 'b1')
    expect(result.current.activeBranchId).toBe('b2')
    expect(result.current.activeBranch?.name).toBe('Bandra Branch')
    expect(localStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY)).toBe('b2')

    expect(eventDetail).toEqual({
      previousBranchId: 'b1',
      branchId: 'b2',
      branchName: 'Bandra Branch',
      branchCode: 'BB',
    })

    window.removeEventListener('jwl:branch-changed', handler)
  })

  it('auto-corrects stale unauthorized branch in localStorage when a scoped user logs in', async () => {
    // Simulate previous session leaving "Main Branch" (b1) in localStorage
    localStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, 'b1')

    // Current user is scoped ONLY to Tiruvannamalai (b-tvm)
    mockAuth = {
      isAuthenticated: true,
      user: {
        id: 'u-tvm',
        name: 'Bhuvi',
        role: 'ADMIN',
        isOrgAdmin: false,
        branchId: 'b-tvm',
        authorizedBranches: [
          { id: 'b-tvm', name: 'Tiruvannamalai', code: 'TIR', status: 'ACTIVE' },
        ],
      },
      isLoading: false,
    }

    vi.mocked(branchApi.getAuthorized).mockResolvedValue({
      isOrgAdmin: false,
      primaryCompanyId: 'comp-1',
      branches: [
        { id: 'b-tvm', name: 'Tiruvannamalai', code: 'TIR', status: 'ACTIVE' },
      ],
      defaultBranchId: 'b-tvm',
    })

    const { result } = renderHook(() => useBranchContext(), { wrapper })

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })

    // Stale unauthorized 'b1' must be wiped and auto-corrected to 'b-tvm'
    expect(result.current.isOrgAdmin).toBe(false)
    expect(result.current.canSwitchBranch).toBe(false)
    expect(result.current.activeBranchId).toBe('b-tvm')
    expect(result.current.activeBranch?.name).toBe('Tiruvannamalai')
    expect(localStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY)).toBe('b-tvm')
  })

  it('rejects switching to an unauthorized branch with an explicit error', async () => {
    mockAuth = {
      isAuthenticated: true,
      user: {
        id: 'u-tvm',
        name: 'Bhuvi',
        role: 'ADMIN',
        isOrgAdmin: false,
        branchId: 'b-tvm',
        authorizedBranches: [
          { id: 'b-tvm', name: 'Tiruvannamalai', code: 'TIR', status: 'ACTIVE' },
        ],
      },
      isLoading: false,
    }

    vi.mocked(branchApi.getAuthorized).mockResolvedValue({
      isOrgAdmin: false,
      primaryCompanyId: 'comp-1',
      branches: [
        { id: 'b-tvm', name: 'Tiruvannamalai', code: 'TIR', status: 'ACTIVE' },
      ],
      defaultBranchId: 'b-tvm',
    })

    const { result } = renderHook(() => useBranchContext(), { wrapper })

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })

    await expect(result.current.setActiveBranchId('unauthorized-b1')).rejects.toThrow(
      'Selected branch is not in your authorized branches list.',
    )
    expect(branchApi.switchBranch).not.toHaveBeenCalled()
  })

  it('clears branch state and storage when unauthenticated', async () => {
    localStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, 'b1')

    mockAuth = {
      isAuthenticated: false,
      user: null,
      isLoading: false,
    }

    const { result } = renderHook(() => useBranchContext(), { wrapper })

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })

    expect(result.current.branches).toHaveLength(0)
    expect(result.current.activeBranchId).toBeNull()
    expect(result.current.activeBranch).toBeNull()
    expect(localStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY)).toBeNull()
  })
})

