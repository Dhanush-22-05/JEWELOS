import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { apiClient } from './apiClient'

export interface Branch {
  id: string
  companyId: string
  name: string
  code: string
  status: 'ACTIVE' | 'INACTIVE'
  createdAt: string
  updatedAt: string
  warehousesCount: number
  membersCount: number
  inventoryItemsCount: number
  warehouses?: Array<{ id: string; name: string; status: string; city: string | null }>
  members?: Array<{
    userId: string
    userName: string
    userEmail: string
    roleCode: string
    roleName: string
  }>
  activeTransfersCount?: number
}

export interface BranchUser {
  id: string
  userId: string
  name: string
  email: string
  phone: string | null
  roleId: string
  roleCode: 'ADMIN' | 'MANAGER' | 'EMPLOYEE' | string
  roleName: string
  status: 'ACTIVE' | 'PENDING_SETUP'
  mustSetPassword: boolean
  hasPendingInvite: boolean
  assignedAt: string
  branchId: string
  branchName: string
}

export interface AddBranchUserInput {
  name: string
  email: string
  phone?: string
  role: 'ADMIN' | 'MANAGER' | 'EMPLOYEE'
}

export interface AddBranchUserResponse {
  user: BranchUser
  assignedExisting: boolean
  isNewAccount: boolean
  inviteToken: string | null
  inviteUrl: string | null
}

export interface UpdateBranchUserRoleInput {
  role: 'ADMIN' | 'MANAGER' | 'EMPLOYEE'
}

export interface BranchStats {
  totalBranches: number
  activeBranches: number
  inactiveBranches: number
  totalWarehouses: number
  totalAssignedStaff: number
}

export interface CreateBranchInput {
  name: string
  code?: string
  status?: 'ACTIVE' | 'INACTIVE'
  companyId?: string
}

export interface UpdateBranchInput {
  name?: string
  code?: string
  status?: 'ACTIVE' | 'INACTIVE'
}

export interface BranchQueryParams {
  search?: string
  status?: 'ACTIVE' | 'INACTIVE'
  companyId?: string
}

export interface BranchUsersQueryParams {
  search?: string
  role?: 'ADMIN' | 'MANAGER' | 'EMPLOYEE'
  status?: 'ACTIVE' | 'PENDING_SETUP'
}

export interface VerifySetupTokenResponse {
  valid: boolean
  email: string
  name: string
  role: string
  branches: Array<{
    branchId: string
    branchName: string
    roleCode: string
    roleName: string
  }>
}

export interface SetupPasswordInput {
  token: string
  password: string
  confirmPassword: string
}

export interface AuthorizedBranchItem {
  id: string
  name: string
  code: string
  status: string
}

// ─────────────────────────────────────────────────────────────────────────────
// BRANCH LEADER (ADMIN & MANAGER) HIRING & ONBOARDING INTERFACES
// ─────────────────────────────────────────────────────────────────────────────

export interface HireBranchLeaderInput {
  name: string
  email: string
  phone: string
  designation: 'Branch Administrator' | 'Branch Manager'
}

export interface BranchLeaderDocument {
  id: string
  documentType: string
  fileName: string
  fileSize: number
  mimeType: string
  status: 'PENDING' | 'PENDING_VERIFICATION' | 'APPROVED' | 'REJECTED' | string
  rejectionReason?: string | null
  version: number
  isLatest: boolean
  verifiedAt?: string | null
  createdAt: string
}

export interface BranchLeaderApplicant {
  id: string
  companyId: string
  branchId: string
  branchName: string
  branchCode: string
  name: string
  email: string
  phone: string
  normalizedPhone: string
  designation: string
  roleCode: 'ADMIN' | 'MANAGER'
  status: string
  verificationStatus: string
  emailDeliveryStatus: string
  whatsappDeliveryStatus: string
  emailVerified: boolean
  phoneVerified: boolean
  passwordSet: boolean
  bankDetailsSubmitted: boolean
  uploadedDocumentsCount: number
  approvedDocumentsCount: number
  totalRequiredDocuments: number
  allDocumentsApproved: boolean
  submittedAt: string | null
  reviewedAt: string | null
  reviewedByName: string | null
  rejectionReason: string | null
  hiredAt: string | null
  employeeId: string | null
  userId: string | null
  userAccountActive: boolean
  createdAt: string
  inviteUrl: string | null
  documents?: BranchLeaderDocument[]
}

export interface HireBranchLeaderResponse {
  onboardingId: string
  token: string
  inviteUrl: string
  delivery: {
    email: { status: string; message?: string }
    whatsapp: { status: string; message?: string }
  }
  candidate: {
    id: string
    name: string
    email: string
    phone: string
    designation: string
    branchId: string
    branchName: string
    status: string
  }
}


export interface AuthorizedBranchesResponse {
  isOrgAdmin: boolean
  isMainBranch?: boolean
  canSwitchBranch?: boolean
  primaryCompanyId: string | null
  branches: AuthorizedBranchItem[]
  defaultBranchId: string | null
}

export interface SwitchBranchResponse {
  success: boolean
  branchId: string
  branchName: string
  branchCode: string
}

export const branchApi = {
  getAuthorized: async (): Promise<AuthorizedBranchesResponse> => {
    const res = await apiClient.get<any>('/branches/authorized')
    return (res?.data ?? res) as AuthorizedBranchesResponse
  },

  switchBranch: async (branchId: string, fromBranchId?: string): Promise<SwitchBranchResponse> => {
    const res = await apiClient.post<any>('/branches/switch', { branchId, fromBranchId })
    return (res?.data ?? res) as SwitchBranchResponse
  },

  list: async (params?: BranchQueryParams): Promise<Branch[]> => {
    const q = new URLSearchParams()
    if (params?.search) q.set('search', params.search)
    if (params?.status) q.set('status', params.status)
    if (params?.companyId) q.set('companyId', params.companyId)
    const queryStr = q.toString() ? `?${q.toString()}` : ''
    const res = await apiClient.get<any>(`/branches${queryStr}`)
    return (res?.data ?? (Array.isArray(res) ? res : [])) as Branch[]
  },

  getStats: async (companyId?: string): Promise<BranchStats> => {
    const q = companyId ? `?companyId=${encodeURIComponent(companyId)}` : ''
    const res = await apiClient.get<any>(`/branches/stats${q}`)
    return (res?.data ?? res) as BranchStats
  },

  getById: async (id: string): Promise<Branch> => {
    const res = await apiClient.get<any>(`/branches/${id}`)
    return (res?.data ?? res) as Branch
  },

  create: async (payload: CreateBranchInput): Promise<Branch> => {
    const res = await apiClient.post<any>('/branches', payload)
    return (res?.data ?? res) as Branch
  },

  update: async (id: string, payload: UpdateBranchInput): Promise<Branch> => {
    const res = await apiClient.put<any>(`/branches/${id}`, payload)
    return (res?.data ?? res) as Branch
  },

  toggleStatus: async (id: string, status: 'ACTIVE' | 'INACTIVE'): Promise<Branch> => {
    const res = await apiClient.patch<any>(`/branches/${id}/status`, { status })
    return (res?.data ?? res) as Branch
  },

  // ─── Branch Users API ────────────────────────────────────────────────────────
  listUsers: async (branchId: string, params?: BranchUsersQueryParams): Promise<BranchUser[]> => {
    const q = new URLSearchParams()
    if (params?.search) q.set('search', params.search)
    if (params?.role) q.set('role', params.role)
    if (params?.status) q.set('status', params.status)
    const queryStr = q.toString() ? `?${q.toString()}` : ''
    const res = await apiClient.get<any>(`/branches/${branchId}/users${queryStr}`)
    return (res?.data ?? (Array.isArray(res) ? res : [])) as BranchUser[]
  },

  addUser: async (branchId: string, payload: AddBranchUserInput): Promise<AddBranchUserResponse> => {
    const res = await apiClient.post<any>(`/branches/${branchId}/users`, payload)
    return (res?.data ?? res) as AddBranchUserResponse
  },

  updateUserRole: async (
    branchId: string,
    userId: string,
    payload: UpdateBranchUserRoleInput,
  ): Promise<BranchUser> => {
    const res = await apiClient.put<any>(`/branches/${branchId}/users/${userId}/role`, payload)
    return (res?.data ?? res) as BranchUser
  },

  revokeUser: async (branchId: string, userId: string): Promise<{ success: boolean; message: string }> => {
    const res = await apiClient.delete<any>(`/branches/${branchId}/users/${userId}`)
    return (res?.data ?? res) as { success: boolean; message: string }
  },

  resendInvite: async (
    branchId: string,
    userId: string,
  ): Promise<{ inviteToken: string; inviteUrl: string; expiresAt: string }> => {
    const res = await apiClient.post<any>(`/branches/${branchId}/users/${userId}/resend-invite`, {})
    return (res?.data ?? res) as { inviteToken: string; inviteUrl: string; expiresAt: string }
  },

  // ─── Password Setup API ──────────────────────────────────────────────────────
  verifySetupToken: async (token: string): Promise<VerifySetupTokenResponse> => {
    const res = await apiClient.get<any>(`/auth/setup-password/verify?token=${encodeURIComponent(token)}`)
    return res as VerifySetupTokenResponse
  },

  submitSetupPassword: async (payload: SetupPasswordInput): Promise<{ success: boolean; message: string }> => {
    const res = await apiClient.post<any>('/auth/setup-password', payload)
    return res as { success: boolean; message: string }
  },

  // ─── Branch Leader Hiring & Document Onboarding API ──────────────────────────
  listHiring: async (branchId: string): Promise<BranchLeaderApplicant[]> => {
    const res = await apiClient.get<any>(`/branches/${branchId}/hiring`)
    return (res?.data ?? res) as BranchLeaderApplicant[]
  },

  hireLeader: async (branchId: string, payload: HireBranchLeaderInput): Promise<HireBranchLeaderResponse> => {
    const res = await apiClient.post<any>(`/branches/${branchId}/hiring/invite`, payload)
    return (res?.data ?? res) as HireBranchLeaderResponse
  },

  getHiringDetail: async (branchId: string, onboardingId: string): Promise<BranchLeaderApplicant> => {
    const res = await apiClient.get<any>(`/branches/${branchId}/hiring/${onboardingId}`)
    return (res?.data ?? res) as BranchLeaderApplicant
  },

  resendLeaderInvite: async (
    branchId: string,
    onboardingId: string,
  ): Promise<{ token: string; inviteUrl: string; delivery: any }> => {
    const res = await apiClient.post<any>(`/branches/${branchId}/hiring/${onboardingId}/resend`, {})
    return (res?.data ?? res) as { token: string; inviteUrl: string; delivery: any }
  },

  verifyLeaderDocument: async (
    branchId: string,
    onboardingId: string,
    docId: string,
    payload: { action: 'APPROVE' | 'REJECT'; rejectionReason?: string },
  ): Promise<any> => {
    const res = await apiClient.post<any>(
      `/branches/${branchId}/hiring/${onboardingId}/documents/${docId}/verify`,
      payload,
    )
    return res?.data ?? res
  },

  reviewLeader: async (
    branchId: string,
    onboardingId: string,
    payload: { decision: 'APPROVE' | 'REJECT' | 'CORRECTION_REQUESTED'; reason?: string },
  ): Promise<any> => {
    const res = await apiClient.post<any>(`/branches/${branchId}/hiring/${onboardingId}/review`, payload)
    return res?.data ?? res
  },

  finalizeHire: async (
    branchId: string,
    onboardingId: string,
  ): Promise<{ success: boolean; message: string; employee: any; user: any }> => {
    const res = await apiClient.post<any>(`/branches/${branchId}/hiring/${onboardingId}/hire`, {})
    return (res?.data ?? res) as { success: boolean; message: string; employee: any; user: any }
  },
}

export function useBranches(params?: BranchQueryParams) {
  return useQuery({
    queryKey: ['branches', params],
    queryFn: () => branchApi.list(params),
  })
}

export function useBranchStats(companyId?: string) {
  return useQuery({
    queryKey: ['branches', 'stats', companyId],
    queryFn: () => branchApi.getStats(companyId),
  })
}

export function useBranch(id: string) {
  return useQuery({
    queryKey: ['branches', id],
    queryFn: () => branchApi.getById(id),
    enabled: Boolean(id),
  })
}

export function useCreateBranch() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreateBranchInput) => branchApi.create(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['branches'] })
      queryClient.invalidateQueries({ queryKey: ['warehouses'] })
    },
  })
}

export function useUpdateBranch() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateBranchInput }) =>
      branchApi.update(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['branches'] })
      queryClient.invalidateQueries({ queryKey: ['warehouses'] })
    },
  })
}

export function useToggleBranchStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'ACTIVE' | 'INACTIVE' }) =>
      branchApi.toggleStatus(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['branches'] })
      queryClient.invalidateQueries({ queryKey: ['warehouses'] })
    },
  })
}

export function useBranchUsers(branchId: string, params?: BranchUsersQueryParams) {
  return useQuery({
    queryKey: ['branch-users', branchId, params],
    queryFn: () => branchApi.listUsers(branchId, params),
    enabled: Boolean(branchId),
  })
}

export function useAddBranchUser() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ branchId, payload }: { branchId: string; payload: AddBranchUserInput }) =>
      branchApi.addUser(branchId, payload),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['branch-users', variables.branchId] })
      queryClient.invalidateQueries({ queryKey: ['branches'] })
    },
  })
}

export function useUpdateBranchUserRole() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      branchId,
      userId,
      payload,
    }: {
      branchId: string
      userId: string
      payload: UpdateBranchUserRoleInput
    }) => branchApi.updateUserRole(branchId, userId, payload),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['branch-users', variables.branchId] })
      queryClient.invalidateQueries({ queryKey: ['branches'] })
    },
  })
}

export function useRevokeBranchUser() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ branchId, userId }: { branchId: string; userId: string }) =>
      branchApi.revokeUser(branchId, userId),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['branch-users', variables.branchId] })
      queryClient.invalidateQueries({ queryKey: ['branches'] })
    },
  })
}

export function useResendBranchUserInvite() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ branchId, userId }: { branchId: string; userId: string }) =>
      branchApi.resendInvite(branchId, userId),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['branch-users', variables.branchId] })
    },
  })
}

// ─────────────────────────────────────────────────────────────────────────────
// BRANCH LEADER (ADMIN & MANAGER) HIRING QUERY & MUTATION HOOKS
// ─────────────────────────────────────────────────────────────────────────────

export function useBranchHiring(branchId: string) {
  return useQuery({
    queryKey: ['branch-hiring', branchId],
    queryFn: () => branchApi.listHiring(branchId),
    enabled: Boolean(branchId),
  })
}

export function useHireBranchLeader() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ branchId, payload }: { branchId: string; payload: HireBranchLeaderInput }) =>
      branchApi.hireLeader(branchId, payload),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['branch-hiring', variables.branchId] })
      queryClient.invalidateQueries({ queryKey: ['branch-users', variables.branchId] })
    },
  })
}

export function useBranchLeaderDetail(branchId: string, onboardingId?: string) {
  return useQuery({
    queryKey: ['branch-hiring-detail', branchId, onboardingId],
    queryFn: () => (onboardingId ? branchApi.getHiringDetail(branchId, onboardingId) : null),
    enabled: Boolean(branchId && onboardingId),
  })
}

export function useResendBranchLeaderInvite() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ branchId, onboardingId }: { branchId: string; onboardingId: string }) =>
      branchApi.resendLeaderInvite(branchId, onboardingId),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['branch-hiring', variables.branchId] })
    },
  })
}

export function useVerifyBranchLeaderDocument() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      branchId,
      onboardingId,
      docId,
      payload,
    }: {
      branchId: string
      onboardingId: string
      docId: string
      payload: { action: 'APPROVE' | 'REJECT'; rejectionReason?: string }
    }) => branchApi.verifyLeaderDocument(branchId, onboardingId, docId, payload),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['branch-hiring', variables.branchId] })
      queryClient.invalidateQueries({
        queryKey: ['branch-hiring-detail', variables.branchId, variables.onboardingId],
      })
    },
  })
}

export function useReviewBranchLeader() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      branchId,
      onboardingId,
      payload,
    }: {
      branchId: string
      onboardingId: string
      payload: { decision: 'APPROVE' | 'REJECT' | 'CORRECTION_REQUESTED'; reason?: string }
    }) => branchApi.reviewLeader(branchId, onboardingId, payload),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['branch-hiring', variables.branchId] })
      queryClient.invalidateQueries({
        queryKey: ['branch-hiring-detail', variables.branchId, variables.onboardingId],
      })
    },
  })
}

export function useFinalizeBranchLeaderHire() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ branchId, onboardingId }: { branchId: string; onboardingId: string }) =>
      branchApi.finalizeHire(branchId, onboardingId),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['branch-hiring', variables.branchId] })
      queryClient.invalidateQueries({ queryKey: ['branch-users', variables.branchId] })
      queryClient.invalidateQueries({ queryKey: ['branches'] })
    },
  })
}

