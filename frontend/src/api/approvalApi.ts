import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { apiClient } from './apiClient'

export const ApprovalRequestTypes = {
  DISCOUNT_EXCEPTION: 'DISCOUNT_EXCEPTION',
  INVOICE_CANCELLATION: 'INVOICE_CANCELLATION',
  STOCK_TRANSFER_EXCEPTION: 'STOCK_TRANSFER_EXCEPTION',
  PURCHASE_ORDER_EXCEPTION: 'PURCHASE_ORDER_EXCEPTION',
  STOCK_ADJUSTMENT_EXCEPTION: 'STOCK_ADJUSTMENT_EXCEPTION',
  CUSTOMER_CREDIT_LIMIT_EXCEPTION: 'CUSTOMER_CREDIT_LIMIT_EXCEPTION',
  PAYMENT_REFUND_EXCEPTION: 'PAYMENT_REFUND_EXCEPTION',
  COMPLIANCE_HALLMARKING_EXCEPTION: 'COMPLIANCE_HALLMARKING_EXCEPTION',
  MELTING_BATCH_APPROVAL: 'MELTING_BATCH_APPROVAL',
} as const

export type ApprovalRequestType = typeof ApprovalRequestTypes[keyof typeof ApprovalRequestTypes]

export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED'

export type ApprovalExecutionStatus = 'PENDING' | 'EXECUTED' | 'FAILED' | 'NOT_REQUIRED'

export interface ApprovalAuditLogItem {
  id: string
  approvalRequestId: string
  action: string
  performedById?: string | null
  performedByName?: string | null
  decisionReason?: string | null
  ipAddress?: string | null
  userAgent?: string | null
  metadata?: Record<string, any> | null
  createdAt: string
  performedBy?: {
    id: string
    name: string
    email: string
  } | null
}

export interface ApprovalRequestItem {
  id: string
  requestNumber: string
  requestType: ApprovalRequestType
  title: string
  reason: string
  amount: number | null
  status: ApprovalStatus
  isSensitive: boolean
  otpRequired: boolean
  payload: Record<string, any>
  executionStatus: ApprovalExecutionStatus
  executionResult?: Record<string, any> | null
  executionError?: string | null
  companyId: string
  branchId?: string | null
  requesterId: string
  approverId?: string | null
  decisionReason?: string | null
  decisionAt?: string | null
  createdAt: string
  updatedAt: string
  branch?: {
    id: string
    name: string
    code?: string
  } | null
  requester?: {
    id: string
    name: string
    email: string
  } | null
  approver?: {
    id: string
    name: string
    email: string
  } | null
  auditLogs?: ApprovalAuditLogItem[]
}

export interface ApprovalCounts {
  pending: number
  approved: number
  rejected: number
  cancelled: number
  total: number
}

export interface ListApprovalsParams {
  page?: number
  limit?: number
  status?: ApprovalStatus
  branchId?: string
  requestType?: ApprovalRequestType
  sensitive?: boolean
  search?: string
}

export interface CreateApprovalInput {
  requestType: ApprovalRequestType
  title: string
  reason: string
  amount?: number
  branchId?: string
  isSensitive?: boolean
  payload: Record<string, any>
}

export interface ApproveInput {
  otp?: string
  decisionReason?: string
}

export interface RejectInput {
  decisionReason: string
}

export interface SendOtpResult {
  message: string
  otpRequired: boolean
  expiresAt?: string
  debugOtp?: string
}

export const approvalApi = {
  async listRequests(params?: ListApprovalsParams): Promise<{ data: ApprovalRequestItem[]; meta: any }> {
    const queryParams: Record<string, string> = {}
    if (params?.page !== undefined) queryParams.page = String(params.page)
    if (params?.limit !== undefined) queryParams.limit = String(params.limit)
    if (params?.status) queryParams.status = params.status
    if (params?.branchId) queryParams.branchId = params.branchId
    if (params?.requestType) queryParams.requestType = params.requestType
    if (params?.sensitive !== undefined) queryParams.sensitive = String(params.sensitive)
    if (params?.search?.trim()) queryParams.search = params.search.trim()
    const res = await apiClient.get<{ data: ApprovalRequestItem[]; meta: any }>(
      '/approvals',
      Object.keys(queryParams).length > 0 ? queryParams : undefined,
    )
    return res
  },

  async getCounts(branchId?: string): Promise<ApprovalCounts> {
    const res = await apiClient.get<{ data: ApprovalCounts }>(
      '/approvals/counts',
      branchId ? { branchId } : undefined,
    )
    return res.data
  },

  async getById(id: string): Promise<ApprovalRequestItem> {
    const res = await apiClient.get<{ data: ApprovalRequestItem }>(`/approvals/${id}`)
    return res.data
  },

  async createRequest(input: CreateApprovalInput): Promise<ApprovalRequestItem> {
    const res = await apiClient.post<{ data: ApprovalRequestItem }>('/approvals', input)
    return res.data
  },

  async sendOtp(id: string): Promise<SendOtpResult> {
    const res = await apiClient.post<{ data: SendOtpResult }>(`/approvals/${id}/send-otp`)
    return res.data
  },

  async approveRequest(id: string, input: ApproveInput): Promise<ApprovalRequestItem> {
    const res = await apiClient.post<{ data: ApprovalRequestItem }>(`/approvals/${id}/approve`, input)
    return res.data
  },

  async rejectRequest(id: string, input: RejectInput): Promise<ApprovalRequestItem> {
    const res = await apiClient.post<{ data: ApprovalRequestItem }>(`/approvals/${id}/reject`, input)
    return res.data
  },
}

// ── TanStack Query Hooks ──────────────────────────────────────────────────────

export function useApprovals(params?: ListApprovalsParams) {
  return useQuery({
    queryKey: ['approvals', 'list', params],
    queryFn: () => approvalApi.listRequests(params),
  })
}

export function useApprovalCounts(branchId?: string) {
  return useQuery({
    queryKey: ['approvals', 'counts', branchId],
    queryFn: () => approvalApi.getCounts(branchId),
    refetchInterval: 30000,
  })
}

export function useApprovalDetails(id?: string) {
  return useQuery({
    queryKey: ['approvals', 'detail', id],
    queryFn: () => (id ? approvalApi.getById(id) : null),
    enabled: Boolean(id),
  })
}

export function useCreateApproval() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateApprovalInput) => approvalApi.createRequest(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['approvals'] })
    },
  })
}

export function useSendApprovalOtp() {
  return useMutation({
    mutationFn: (id: string) => approvalApi.sendOtp(id),
  })
}

export function useApproveApproval() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ApproveInput }) => approvalApi.approveRequest(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['approvals'] })
    },
  })
}

export function useRejectApproval() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: RejectInput }) => approvalApi.rejectRequest(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['approvals'] })
    },
  })
}
