import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from './apiClient'

export interface Supplier {
  id: string
  name: string
  businessName?: string | null
  contactPerson?: string | null
  phone: string
  alternatePhone?: string | null
  email?: string | null
  address?: string | null
  city?: string | null
  state?: string | null
  country?: string | null
  pincode?: string | null
  gstin?: string | null
  panNo?: string | null
  supplierType?: string | null
  status: 'ACTIVE' | 'INACTIVE'
  paymentTerms?: string | null
  creditLimit?: number | null
  bankDetails?: Record<string, unknown> | null
  notes?: string | null
  companyId: string
  branchId?: string | null
  createdAt: string
  updatedAt: string
}

export interface SupplierLedgerEntry {
  id: string
  transactionNumber: string
  companyId: string
  branchId?: string | null
  supplierId: string
  transactionDate: string
  transactionType: 'OPENING_BALANCE' | 'PURCHASE_INVOICE' | 'SUPPLIER_PAYMENT' | 'PURCHASE_RETURN' | 'DEBIT_NOTE' | 'CREDIT_NOTE'
  referenceType?: string | null
  referenceId?: string | null
  debitAmount: number | string
  creditAmount: number | string
  balanceAmount: number | string
  notes?: string | null
  createdAt: string
  supplier?: {
    id: string
    name: string
    phone?: string
    businessName?: string | null
    gstin?: string | null
  }
}

export interface SupplierLedgerSummaryItem {
  supplierId: string
  supplierName: string
  businessName?: string | null
  phone: string
  status: string
  totalDebit: number
  totalCredit: number
  currentBalance: number
  transactionCount: number
  lastTransactionDate?: string | null
}

export interface SupplierLedgerSummary {
  suppliers: SupplierLedgerSummaryItem[]
  totalPayable: number
  totalAdvance: number
  netBalance: number
}

export interface VendorRateContract {
  id: string
  contractNumber: string
  companyId: string
  branchId?: string | null
  supplierId: string
  title: string
  metalType: 'GOLD' | 'SILVER' | 'PLATINUM' | 'DIAMOND' | 'ALL'
  purity?: string | null
  rateType: 'FIXED_RATE' | 'MC_DISCOUNT_PERCENT' | 'PREMIUM_OVER_SPOT' | 'FIXED_MC_PER_GRAM' | 'CUSTOM'
  rateValue: number | string
  mcPerGram?: number | string | null
  wastagePercent?: number | string | null
  minOrderQty?: number | string | null
  maxOrderQty?: number | string | null
  startDate: string
  endDate: string
  status: 'ACTIVE' | 'EXPIRED' | 'PENDING' | 'TERMINATED'
  terms?: string | null
  notes?: string | null
  createdAt: string
  updatedAt: string
  supplier?: {
    id: string
    name: string
    phone?: string
    businessName?: string | null
    gstin?: string | null
  }
}

export const supplierApi = {
  list: async (params?: Record<string, string>): Promise<Supplier[]> => {
    const res = await apiClient.get<{ success: boolean; data: Supplier[] }>('/suppliers', params)
    return res.data || (res as unknown as Supplier[])
  },

  getById: async (id: string): Promise<Supplier> => {
    const res = await apiClient.get<{ success: boolean; data: Supplier }>(`/suppliers/${id}`)
    return res.data || (res as unknown as Supplier)
  },

  create: async (data: Partial<Supplier>): Promise<Supplier> => {
    const res = await apiClient.post<{ success: boolean; data: Supplier }>('/suppliers', data)
    return res.data || (res as unknown as Supplier)
  },

  update: async (id: string, data: Partial<Supplier>): Promise<Supplier> => {
    const res = await apiClient.put<{ success: boolean; data: Supplier }>(`/suppliers/${id}`, data)
    return res.data || (res as unknown as Supplier)
  },

  toggleStatus: async (id: string): Promise<Supplier> => {
    const res = await apiClient.patch<{ success: boolean; data: Supplier }>(`/suppliers/${id}/toggle-status`, {})
    return res.data || (res as unknown as Supplier)
  },

  // ─── Supplier Ledger ────────────────────────────────────────────────────────
  getLedger: async (params?: Record<string, string>): Promise<SupplierLedgerEntry[]> => {
    const res = await apiClient.get<{ success: boolean; data: SupplierLedgerEntry[] }>('/suppliers/ledger', params)
    return res.data || (res as unknown as SupplierLedgerEntry[])
  },

  getLedgerSummary: async (): Promise<SupplierLedgerSummary> => {
    const res = await apiClient.get<{ success: boolean; data: SupplierLedgerSummary }>('/suppliers/ledger/summary')
    return res.data || (res as unknown as SupplierLedgerSummary)
  },

  getPayableSummary: async (supplierId: string): Promise<{
    supplierId: string
    supplierName?: string
    totalInvoiced: number
    totalPaid: number
    outstandingBalance: number
    existingSupplierCredit: number
    availableAdvanceCredit: number
    totalAdvance: number
    totalReturned: number
    totalReturnCredit?: number
    totalAdjustedCredit?: number
    totalRefundedCredit?: number
    invoiceOutstanding: number
    netPayableBalance: number
    creditBalance: number
    ledgerBalance: number
    openInvoices?: any[]
  }> => {
    const res = await apiClient.get<{ success: boolean; data: any }>(`/purchases/suppliers/${supplierId}/payable`)
    return res.data || (res as any)
  },

  recordPayment: async (data: {
    supplierId: string
    amount: number
    paymentMode?: string
    referenceNo?: string
    purchaseInvoiceId?: string
    notes?: string
    paymentDate?: string
    isAdvance?: boolean
    accountName?: string
  }): Promise<any> => {
    const res = await apiClient.post<{ success: boolean; data: any }>('/purchases/payments', data)
    return res.data || res
  },

  // ─── Vendor Rate Contracts ──────────────────────────────────────────────────
  contracts: {
    list: async (params?: Record<string, string>): Promise<VendorRateContract[]> => {
      const res = await apiClient.get<{ success: boolean; data: VendorRateContract[] }>('/suppliers/contracts', params)
      return res.data || (res as unknown as VendorRateContract[])
    },

    getById: async (id: string): Promise<VendorRateContract> => {
      const res = await apiClient.get<{ success: boolean; data: VendorRateContract }>(`/suppliers/contracts/${id}`)
      return res.data || (res as unknown as VendorRateContract)
    },

    create: async (data: Partial<VendorRateContract>): Promise<VendorRateContract> => {
      const res = await apiClient.post<{ success: boolean; data: VendorRateContract }>('/suppliers/contracts', data)
      return res.data || (res as unknown as VendorRateContract)
    },

    update: async (id: string, data: Partial<VendorRateContract>): Promise<VendorRateContract> => {
      const res = await apiClient.put<{ success: boolean; data: VendorRateContract }>(`/suppliers/contracts/${id}`, data)
      return res.data || (res as unknown as VendorRateContract)
    },

    toggleStatus: async (id: string): Promise<VendorRateContract> => {
      const res = await apiClient.patch<{ success: boolean; data: VendorRateContract }>(`/suppliers/contracts/${id}/toggle-status`, {})
      return res.data || (res as unknown as VendorRateContract)
    },
  },
}

export function useSuppliers(params?: Record<string, string>) {
  return useQuery({
    queryKey: ['suppliers', params],
    queryFn: () => supplierApi.list(params),
  })
}

export function useCreateSupplier() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: Partial<Supplier>) => supplierApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] })
      queryClient.invalidateQueries({ queryKey: ['active-suppliers-dropdown'] })
    },
  })
}

export function useSupplierLedger(params?: Record<string, string>) {
  return useQuery({
    queryKey: ['supplier-ledger', params],
    queryFn: () => supplierApi.getLedger(params),
  })
}

export function useSupplierLedgerSummary() {
  return useQuery({
    queryKey: ['supplier-ledger-summary'],
    queryFn: () => supplierApi.getLedgerSummary(),
  })
}

export function useVendorRateContracts(params?: Record<string, string>) {
  return useQuery({
    queryKey: ['vendor-rate-contracts', params],
    queryFn: () => supplierApi.contracts.list(params),
  })
}
