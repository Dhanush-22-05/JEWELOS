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
} as const

export type ApprovalRequestType = typeof ApprovalRequestTypes[keyof typeof ApprovalRequestTypes]

export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED'

export interface ApprovalAuditLog {
  id: string
  approvalRequestId: string
  action: string
  performedById?: string | null
  performedByName?: string | null
  decisionReason?: string | null
  ipAddress?: string | null
  userAgent?: string | null
  metadata?: any
  createdAt: string
  performedBy?: {
    id: string
    name: string
    email: string
  } | null
}

export interface ApprovalRequest {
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
  executionStatus: 'PENDING' | 'EXECUTED' | 'FAILED' | 'NOT_REQUIRED'
  executionResult?: any
  executionError?: string | null
  companyId: string
  branchId?: string | null
  requesterId: string
  approverId?: string | null
  decisionReason?: string | null
  decisionAt?: string | null
  createdAt: string
  updatedAt: string
  requester?: {
    id: string
    name: string
    email: string
    role?: string
  }
  approver?: {
    id: string
    name: string
    email: string
    role?: string
  } | null
  branch?: {
    id: string
    name: string
  } | null
  auditLogs?: ApprovalAuditLog[]
}

export interface ApprovalCounts {
  pending: number
  approved: number
  rejected: number
  total: number
}

export interface ListApprovalsResponse {
  items: ApprovalRequest[]
  total: number
  page: number
  limit: number
  totalPages: number
}

export interface CreateApprovalRequestInput {
  requestType: ApprovalRequestType
  title: string
  reason: string
  amount?: number
  branchId?: string
  isSensitive?: boolean
  payload: Record<string, any>
}

export interface SendOtpResponse {
  message: string
  otpRequired: boolean
  expiresAt?: string
  debugOtp?: string
}

export const approvalsApi = {
  list: async (params?: Record<string, string>): Promise<ListApprovalsResponse> => {
    return apiClient.get<ListApprovalsResponse>('/approvals', params)
  },

  getCounts: async (): Promise<ApprovalCounts> => {
    const res = await apiClient.get<{ data: ApprovalCounts }>('/approvals/counts')
    return res.data
  },

  getById: async (id: string): Promise<ApprovalRequest> => {
    const res = await apiClient.get<{ data: ApprovalRequest }>(`/approvals/${id}`)
    return res.data
  },

  create: async (data: CreateApprovalRequestInput): Promise<ApprovalRequest> => {
    const res = await apiClient.post<{ data: ApprovalRequest }>('/approvals', data)
    return res.data
  },

  sendOtp: async (id: string): Promise<SendOtpResponse> => {
    const res = await apiClient.post<{ data: SendOtpResponse }>(`/approvals/${id}/send-otp`)
    return res.data
  },

  approve: async (id: string, data: { otp?: string; decisionReason?: string }): Promise<ApprovalRequest> => {
    const res = await apiClient.post<{ data: ApprovalRequest }>(`/approvals/${id}/approve`, data)
    return res.data
  },

  reject: async (id: string, data: { decisionReason: string }): Promise<ApprovalRequest> => {
    const res = await apiClient.post<{ data: ApprovalRequest }>(`/approvals/${id}/reject`, data)
    return res.data
  },
}

