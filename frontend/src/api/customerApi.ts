/**
 * Customer API — /api/v1/customers
 */

import { apiClient } from './apiClient'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'

export interface Customer {
  id:            string
  firstName:     string
  lastName:      string
  mobile:        string
  email:         string | null
  city:          string | null
  state:         string | null
  pincode:       string | null
  status:        'ACTIVE' | 'INACTIVE'
  outstanding:   number
  loyaltyPoints: number
  lastPurchase:  string | null
  createdAt:     string
  updatedAt?:    string
  companyId?:    string | null
  branchId?:     string | null
}

export interface CreateCustomerInput {
  firstName:     string
  lastName?:     string
  mobile:        string
  email?:        string
  dob?:          string
  anniversary?:  string
  panNo?:        string
  city?:         string
  state?:        string
  pincode?:      string
}

export function formatCustomerName(c: { firstName?: string | null; lastName?: string | null } | null | undefined): string {
  if (!c) return 'Walk-in Customer'
  const first = (c.firstName || '').trim()
  const last = (c.lastName || '').trim()
  return [first, last].filter(Boolean).join(' ') || 'Customer'
}

export interface CustomerProfileData extends Customer {
  dateOfBirth: string | null
  anniversary: string | null
}

// ─── Mock Data for prototype views ────────────────────────────────────────────

export const MOCK_CUSTOMERS: Customer[] = [
  { id: 'C001', firstName: 'Arun', lastName: 'Kumar', mobile: '9876543210', email: 'arun@example.com', city: 'Mumbai', state: 'Maharashtra', pincode: '400001', status: 'ACTIVE', outstanding: 124500, loyaltyPoints: 450, lastPurchase: '2026-08-15', createdAt: '2020-01-10' },
  { id: 'C002', firstName: 'Priya', lastName: 'Mehta', mobile: '9845123456', email: 'priya@example.com', city: 'Pune', state: 'Maharashtra', pincode: '411001', status: 'ACTIVE', outstanding: 0, loyaltyPoints: 1200, lastPurchase: '2026-08-18', createdAt: '2021-03-15' },
  { id: 'C003', firstName: 'Ramesh', lastName: 'Iyer', mobile: '9912345678', email: 'ramesh@example.com', city: 'Chennai', state: 'Tamil Nadu', pincode: '600001', status: 'ACTIVE', outstanding: 52050, loyaltyPoints: 300, lastPurchase: '2026-08-18', createdAt: '2019-06-22' },
  { id: 'C004', firstName: 'Sunita', lastName: 'Verma', mobile: '9988776655', email: 'sunita@example.com', city: 'Delhi', state: 'Delhi', pincode: '110001', status: 'ACTIVE', outstanding: 230000, loyaltyPoints: 850, lastPurchase: '2026-08-10', createdAt: '2022-11-05' },
  { id: 'C005', firstName: 'Arjun', lastName: 'Patel', mobile: '9765432109', email: 'arjun@example.com', city: 'Ahmedabad', state: 'Gujarat', pincode: '380001', status: 'INACTIVE', outstanding: 60000, loyaltyPoints: 150, lastPurchase: '2025-12-20', createdAt: '2023-01-12' },
]

export type CustomerTier = 'VIP' | 'DIAMOND' | 'PLATINUM' | 'GOLD' | 'SILVER' | 'REGULAR'

export interface VipCustomer extends Customer {
  lifetimeSpend: number
  grossSpend?: number
  totalReturns?: number
  netSpend?: number
  purchaseCount: number
  avgOrderValue: number
  tier: CustomerTier
  tierReason?: string
  nextTier?: CustomerTier | null
  spendNeededForNextTier?: number
  purchasesNeededForNextTier?: number
  progressPercent?: number
}

export const customerApi = {
  getCustomers:    (params?: Record<string, string>) => apiClient.get<Customer[]>('/customers', params),
  getVipCustomers: () => apiClient.get<VipCustomer[]>('/customers/vip-analytics'),
  getCustomerById: (id: string) => apiClient.get<CustomerProfileData>(`/customers/${id}`),
  createCustomer:  (data: CreateCustomerInput, params?: Record<string, string>) => apiClient.post<Customer>('/customers', data, params),
  updateCustomer:  (id: string, data: CreateCustomerInput, params?: Record<string, string>) => apiClient.put<Customer>(`/customers/${id}`, data, params),
  deleteCustomer:  (id: string) => apiClient.delete<{ success: boolean; id: string }>(`/customers/${id}`),
}

export function useCustomers(params?: Record<string, string>) {
  return useQuery({
    queryKey: ['customers', params],
    queryFn: () => customerApi.getCustomers(params),
  })
}

export function useCustomer(id: string | undefined) {
  return useQuery({
    queryKey: ['customers', id],
    queryFn: () => {
      if (!id) throw new Error('A customer ID is required.')
      return customerApi.getCustomerById(id)
    },
    enabled: Boolean(id),
  })
}

export function useCreateCustomer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ data, params }: { data: CreateCustomerInput; params?: Record<string, string> }) => customerApi.createCustomer(data, params),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] })
    },
  })
}

export function useUpdateCustomer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data, params }: { id: string; data: CreateCustomerInput; params?: Record<string, string> }) => customerApi.updateCustomer(id, data, params),
    onSuccess: (_customer, variables) => {
      queryClient.invalidateQueries({ queryKey: ['customers'] })
      queryClient.invalidateQueries({ queryKey: ['customers', variables.id] })
    },
  })
}

export function useDeleteCustomer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => customerApi.deleteCustomer(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] })
    },
  })
}

export function useVipCustomers() {
  return useQuery({
    queryKey: ['customers', 'vip-analytics'],
    queryFn: () => customerApi.getVipCustomers(),
  })
}


