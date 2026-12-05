import { apiClient } from './apiClient'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'

export interface PublicFeedbackView {
  token: string
  ticketNumber: string
  isSubmitted: boolean
  submittedAt: string | null
  rating: number | null
  category: string | null
  feedbackComments: string | null
  staffResponse: string | null
  companyName: string
  branchName: string | null
  invoiceNumber: string | null
  invoiceDate: string | null
  invoiceGrandTotal?: number | null
  items?: Array<{
    id: string
    name: string
    quantity: number
    grossWeight?: number | null
    netWeight?: number | null
    purity?: string | null
    itemType?: string | null
  }>
  customerName: string
  customerMobile: string
}

export interface CustomerFeedbackItem {
  id: string
  ticketNumber: string
  companyId: string
  branchId: string | null
  customerId: string | null
  customerName: string
  customerMobile: string
  invoiceId: string | null
  invoiceNumber: string | null
  rating: number
  category: 'PRODUCT_QUALITY' | 'SIZING_CUSTOMIZATION' | 'BILLING_PRICING' | 'CUSTOMER_SERVICE' | 'DELIVERY_DELAY' | 'OTHER'
  feedbackType: 'REVIEW' | 'COMPLAINT'
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED'
  feedbackComments: string | null
  source: string
  feedbackToken: string
  isSubmitted: boolean
  submittedAt: string | null
  assignedToEmployeeId: string | null
  assignedToEmployeeName: string | null
  internalNotes: string | null
  staffResponse: string | null
  resolvedAt: string | null
  resolvedById: string | null
  createdAt: string
  updatedAt: string
  customer?: { id: string; firstName: string; lastName: string; email: string | null }
  invoice?: { id: string; invoiceNumber: string; grandTotal: number }
  auditLogs?: FeedbackAuditLogItem[]
}

export interface FeedbackAuditLogItem {
  id: string
  feedbackId: string
  action: string
  performedById: string | null
  performedByName: string | null
  previousStatus: string | null
  newStatus: string | null
  details: string | null
  createdAt: string
}

export interface FeedbackMetrics {
  total: number
  avgRating: number
  openCount: number
  resolvedCount: number
  resolutionRate: number
  totalComplaints: number
  ratingBreakdown: Record<number, number>
}

export interface GenerateFeedbackLinkInput {
  customerName: string
  customerMobile: string
  customerEmail?: string | null
  invoiceId?: string
  invoiceNumber?: string
  customerId?: string
  companyId?: string
  branchId?: string | null
}

export interface SendFeedbackLinkInput {
  token?: string
  ticketNumber?: string
  feedbackId?: string
  channel: 'WHATSAPP' | 'EMAIL' | 'BOTH'
  customerMobile?: string
  customerEmail?: string | null
  customerName?: string
  invoiceNumber?: string
  productName?: string
  feedbackUrl?: string
}

export interface SendFeedbackLinkResult {
  channel: string
  whatsAppStatus?: string
  emailStatus?: string
  whatsAppUrl?: string
  mailtoUrl?: string
  message?: string
}

export interface SubmitPublicFeedbackInput {
  token: string
  rating: number
  category: string
  comments?: string | null
}

export interface ManageTicketInput {
  status?: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED'
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'
  assignedToEmployeeId?: string | null
  assignedToEmployeeName?: string | null
  internalNotes?: string | null
  staffResponse?: string | null
}

export const feedbackApi = {
  // Public customer methods
  getPublicFeedback: async (token: string): Promise<PublicFeedbackView> => {
    const res = await apiClient.get<any>(`/feedback/public/${encodeURIComponent(token)}`)
    return (res && typeof res === 'object' && 'data' in res) ? res.data : res
  },

  submitPublicFeedback: async (data: SubmitPublicFeedbackInput) => {
    const res = await apiClient.post<any>(`/feedback/public/${encodeURIComponent(data.token)}/submit`, data)
    return (res && typeof res === 'object' && 'data' in res) ? res.data : res
  },

  // Staff management methods
  getFeedbacks: async (params?: Record<string, string>): Promise<CustomerFeedbackItem[]> => {
    const res = await apiClient.get<any>('/feedback', params)
    const list = (res && typeof res === 'object' && 'data' in res && Array.isArray(res.data))
      ? res.data
      : (Array.isArray(res) ? res : [])
    return list
  },

  getMetrics: async (): Promise<FeedbackMetrics> => {
    const res = await apiClient.get<any>('/feedback/metrics')
    return (res && typeof res === 'object' && 'data' in res)
      ? res.data
      : {
          total: 0,
          avgRating: 0.0,
          openCount: 0,
          resolvedCount: 0,
          resolutionRate: 0,
          totalComplaints: 0,
          ratingBreakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
        }
  },

  generateFeedbackLink: async (data: GenerateFeedbackLinkInput) => {
    const res = await apiClient.post<any>('/feedback/generate-link', data)
    return (res && typeof res === 'object' && 'data' in res) ? res.data : res
  },

  sendFeedbackLink: async (data: SendFeedbackLinkInput): Promise<SendFeedbackLinkResult> => {
    const res = await apiClient.post<any>('/feedback/send-link', data)
    return (res && typeof res === 'object' && 'data' in res) ? res.data : res
  },

  manageTicket: async (id: string, data: ManageTicketInput) => {
    const res = await apiClient.patch<any>(`/feedback/${id}/manage`, data)
    return (res && typeof res === 'object' && 'data' in res) ? res.data : res
  },

  getAuditTrail: async (id: string): Promise<FeedbackAuditLogItem[]> => {
    const res = await apiClient.get<any>(`/feedback/${id}/audit-trail`)
    return (res && typeof res === 'object' && 'data' in res && Array.isArray(res.data))
      ? res.data
      : (Array.isArray(res) ? res : [])
  },
}

// React Query Hooks
export function usePublicFeedback(token?: string) {
  return useQuery({
    queryKey: ['feedback', 'public', token],
    queryFn: () => {
      if (!token) throw new Error('Token is required')
      return feedbackApi.getPublicFeedback(token)
    },
    enabled: Boolean(token),
    retry: 1,
  })
}

export function useSubmitFeedback() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: SubmitPublicFeedbackInput) => feedbackApi.submitPublicFeedback(data),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['feedback', 'public', variables.token] })
      queryClient.invalidateQueries({ queryKey: ['feedback', 'list'] })
      queryClient.invalidateQueries({ queryKey: ['feedback', 'metrics'] })
    },
  })
}

export function useFeedbacks(params?: Record<string, string>) {
  return useQuery({
    queryKey: ['feedback', 'list', params],
    queryFn: () => feedbackApi.getFeedbacks(params),
  })
}

export function useFeedbackMetrics() {
  return useQuery({
    queryKey: ['feedback', 'metrics'],
    queryFn: () => feedbackApi.getMetrics(),
  })
}

export function useGenerateFeedbackLink() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: GenerateFeedbackLinkInput) => feedbackApi.generateFeedbackLink(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['feedback', 'list'] })
    },
  })
}

export function useSendFeedbackLink() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: SendFeedbackLinkInput) => feedbackApi.sendFeedbackLink(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['feedback', 'list'] })
    },
  })
}

export function useManageFeedbackTicket() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: ManageTicketInput }) =>
      feedbackApi.manageTicket(id, data),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['feedback', 'list'] })
      queryClient.invalidateQueries({ queryKey: ['feedback', 'metrics'] })
      queryClient.invalidateQueries({ queryKey: ['feedback', 'audit', variables.id] })
    },
  })
}

export function useFeedbackAuditTrail(id?: string) {
  return useQuery({
    queryKey: ['feedback', 'audit', id],
    queryFn: () => {
      if (!id) throw new Error('Ticket ID is required')
      return feedbackApi.getAuditTrail(id)
    },
    enabled: Boolean(id),
  })
}

/**
 * Resolves the public base URL for customer feedback links.
 * - In production: Uses VITE_PUBLIC_URL (or VITE_APP_URL) or active non-localhost window.location.origin.
 * - In development: Uses configured VITE_PUBLIC_URL (for LAN/tunnel testing) or current window.location.origin.
 */
export function getPublicFeedbackBaseUrl(): { baseUrl: string; error?: string } {
  const configured = (import.meta.env.VITE_PUBLIC_URL || import.meta.env.VITE_APP_URL || '').trim().replace(/\/+$/, '')
  const isProd = import.meta.env.PROD

  if (isProd) {
    if (configured) {
      return { baseUrl: configured }
    }
    if (typeof window !== 'undefined' && window.location?.origin && !window.location.origin.includes('localhost') && !window.location.origin.includes('127.0.0.1')) {
      return { baseUrl: window.location.origin }
    }
    return {
      baseUrl: '',
      error: 'VITE_PUBLIC_URL is not configured for production. Please set VITE_PUBLIC_URL to your public domain.',
    }
  }

  // Development mode:
  if (configured) {
    return { baseUrl: configured }
  }

  if (typeof window !== 'undefined' && window.location?.origin) {
    return { baseUrl: window.location.origin }
  }

  return { baseUrl: 'http://localhost:5174' }
}

/**
 * Builds a standardized, single-source-of-truth customer feedback URL.
 */
export function buildCustomerFeedbackUrl(token: string): { url: string; error?: string } {
  const { baseUrl, error } = getPublicFeedbackBaseUrl()
  if (error || !baseUrl) {
    return { url: '', error: error || 'Public feedback URL could not be resolved.' }
  }
  return { url: `${baseUrl}/feedback/${encodeURIComponent(token)}` }
}

