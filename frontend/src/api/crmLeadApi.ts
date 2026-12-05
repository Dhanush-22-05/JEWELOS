import { apiClient } from './apiClient'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'

export interface CrmLeadItem {
  id: string
  companyId?: string
  branchId?: string | null
  customerId?: string | null
  productId?: string | null
  productSku?: string | null
  customerName: string
  mobile: string
  stage: 'LEAD' | 'OPPORTUNITY' | 'NEGOTIATION' | 'WON' | 'LOST'
  productInterest: string
  estimatedValue: number
  source: 'WALK_IN' | 'WEBSITE' | 'REFERRAL' | 'EXHIBITION' | 'PHONE_CALL'
  leadScore: number
  lastInteraction: string
  nextFollowUp: string | null
  assignedTo: string
  notes?: string | null
  convertedInvoiceId?: string | null
  convertedInvoiceNumber?: string | null
  convertedRevenue?: number | null
  convertedAt?: string | null
  lostReason?: string | null
  createdAt?: string
  updatedAt?: string
  customer?: {
    id: string
    firstName: string
    lastName: string
    mobile: string
    city?: string | null
    outstanding?: number
    loyaltyPoints?: number
  } | null
  product?: {
    id: string
    sku: string
    name: string
    metalType?: string | null
    purity?: string | null
    grossWeight?: number | null
    netWeight?: number | null
    sellingPrice?: number | null
    status?: string | null
    description?: string | null
  } | null
  convertedInvoice?: {
    id: string
    invoiceNumber: string
    grandTotal: number
    status: string
    invoiceDate: string
  } | null
  interactions?: Array<{
    id: string
    type: string
    summary: string
    outcome?: string | null
    completedAt?: string | null
    performedBy?: string | null
  }>
}

export interface CrmLeadMetrics {
  totalInquiries: number
  activePipeline: number
  wonCount: number
  lostCount: number
  actualConvertedRevenue: number
  conversionRate: number
  overdueFollowUpCount: number
}

export interface CreateCrmLeadInput {
  customerId?: string | null
  productId?: string | null
  productSku?: string | null
  customerName: string
  mobile: string
  stage?: 'LEAD' | 'OPPORTUNITY' | 'NEGOTIATION' | 'WON' | 'LOST'
  productInterest: string
  estimatedValue?: number
  source?: 'WALK_IN' | 'WEBSITE' | 'REFERRAL' | 'EXHIBITION' | 'PHONE_CALL'
  leadScore?: number
  nextFollowUp?: string | null
  assignedTo?: string | null
  notes?: string | null
}

export interface UpdateCrmLeadInput {
  stage?: 'LEAD' | 'OPPORTUNITY' | 'NEGOTIATION' | 'WON' | 'LOST'
  productInterest?: string
  estimatedValue?: number
  source?: 'WALK_IN' | 'WEBSITE' | 'REFERRAL' | 'EXHIBITION' | 'PHONE_CALL'
  leadScore?: number
  nextFollowUp?: string | null
  assignedTo?: string | null
  notes?: string | null
  lostReason?: string | null
}

export interface ConvertCrmLeadInput {
  convertedInvoiceId: string
  notes?: string | null
}

export interface AddCrmLeadInteractionInput {
  type: 'CALL' | 'STORE_VISIT' | 'WHATSAPP' | 'EMAIL' | 'NOTE' | 'QUOTE_SENT'
  summary: string
  outcome?: string | null
  scheduledAt?: string | null
  completedAt?: string | null
  performedBy?: string | null
  nextFollowUp?: string | null
}

export const crmLeadApi = {
  listLeads: async (params?: Record<string, any>): Promise<CrmLeadItem[]> => {
    const res = await apiClient.get<any>('/crm/leads', { params })
    if (res && typeof res === 'object' && 'data' in res) {
      const payload = res.data
      if (Array.isArray(payload)) return payload
      if (payload && Array.isArray(payload.items)) return payload.items
    }
    if (Array.isArray(res)) return res
    return []
  },

  getMetrics: async (): Promise<CrmLeadMetrics> => {
    const res = await apiClient.get<any>('/crm/leads/metrics')
    if (res && typeof res === 'object' && 'data' in res) {
      return res.data
    }
    return {
      totalInquiries: 0,
      activePipeline: 0,
      wonCount: 0,
      lostCount: 0,
      actualConvertedRevenue: 0,
      conversionRate: 0,
      overdueFollowUpCount: 0,
    }
  },

  getLeadById: async (id: string): Promise<CrmLeadItem> => {
    const res = await apiClient.get<any>(`/crm/leads/${id}`)
    return (res && typeof res === 'object' && 'data' in res) ? res.data : res
  },

  createLead: async (data: CreateCrmLeadInput): Promise<CrmLeadItem> => {
    const res = await apiClient.post<any>('/crm/leads', data)
    return (res && typeof res === 'object' && 'data' in res) ? res.data : res
  },

  updateLead: async (id: string, data: UpdateCrmLeadInput): Promise<CrmLeadItem> => {
    const res = await apiClient.patch<any>(`/crm/leads/${id}`, data)
    return (res && typeof res === 'object' && 'data' in res) ? res.data : res
  },

  convertLead: async (id: string, data: ConvertCrmLeadInput): Promise<CrmLeadItem> => {
    const res = await apiClient.post<any>(`/crm/leads/${id}/convert`, data)
    return (res && typeof res === 'object' && 'data' in res) ? res.data : res
  },

  addInteraction: async (id: string, data: AddCrmLeadInteractionInput) => {
    const res = await apiClient.post<any>(`/crm/leads/${id}/interactions`, data)
    return (res && typeof res === 'object' && 'data' in res) ? res.data : res
  },

  deleteLead: async (id: string) => {
    const res = await apiClient.delete<any>(`/crm/leads/${id}`)
    return (res && typeof res === 'object' && 'data' in res) ? res.data : res
  },
}

// React Query Hooks
export function useCrmLeads(params?: Record<string, any>) {
  return useQuery({
    queryKey: ['crm', 'leads', params],
    queryFn: () => crmLeadApi.listLeads(params),
  })
}

export function useCrmLeadMetrics() {
  return useQuery({
    queryKey: ['crm', 'leads', 'metrics'],
    queryFn: () => crmLeadApi.getMetrics(),
  })
}

export function useCreateCrmLead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: CreateCrmLeadInput) => crmLeadApi.createLead(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crm', 'leads'] })
    },
  })
}

export function useUpdateCrmLead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateCrmLeadInput }) => crmLeadApi.updateLead(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crm', 'leads'] })
    },
  })
}

export function useConvertCrmLead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: ConvertCrmLeadInput }) => crmLeadApi.convertLead(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crm', 'leads'] })
    },
  })
}

export function useAddCrmLeadInteraction() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: AddCrmLeadInteractionInput }) => crmLeadApi.addInteraction(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crm', 'leads'] })
    },
  })
}

export function useDeleteCrmLead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => crmLeadApi.deleteLead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crm', 'leads'] })
    },
  })
}
