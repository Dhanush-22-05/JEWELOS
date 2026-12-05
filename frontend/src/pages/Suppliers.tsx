import { useState, useMemo, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  Store, Plus, Search, Filter, Edit2, RotateCcw, Check, X, FileText,
  CreditCard, ArrowUpRight, ArrowDownRight, Building2, Calendar,
  ShieldCheck, AlertCircle, RefreshCw, Download, ChevronRight, Coins, Lock,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  supplierApi,
  useSuppliers,
  useSupplierLedger,
  useSupplierLedgerSummary,
  useVendorRateContracts,
  type Supplier,
  type SupplierLedgerEntry,
  type VendorRateContract,
} from '@/api/supplierApi'
import { StickyTableContainer } from '@/components/ui/StickyTableContainer'
import { downloadCSV, sanitizeCSVValue } from '@/utils/csvExport'

type TabType = 'directory' | 'ledger' | 'contracts'

const TH: React.CSSProperties = {
  textAlign: 'left',
  padding: '12px 14px',
  fontSize: 11.5,
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
  color: 'var(--color-muted-foreground)',
  background: 'hsl(var(--muted))',
  borderBottom: '1px solid var(--color-border)',
  whiteSpace: 'nowrap',
}

const TD: React.CSSProperties = {
  padding: '12px 14px',
  fontSize: 13,
  color: 'var(--color-foreground)',
  borderBottom: '1px solid var(--color-border)',
  verticalAlign: 'middle',
  whiteSpace: 'nowrap',
}

export const CONTRACT_PURITIES_BY_METAL: Record<string, string[]> = {
  GOLD: ['24K (999)', '22K (916)', '18K (750)', '14K (585)', '9K (375)'],
  SILVER: ['999 (Fine Silver)', '925 (Sterling)', '900 Silver', '800 Silver'],
  PLATINUM: ['950 Platinum', '900 Platinum', '850 Platinum'],
  DIAMOND: ['VVS-EF', 'VS-GH', 'SI-GH', 'SI-IJ', 'I1-I2', 'Flawless (FL/IF)'],
  ALL: ['All Purities', 'Standard Purity', '24K (999)', '22K (916)', '999 (Fine Silver)', '950 Platinum', 'VVS-EF'],
}

export const DEFAULT_PURITY_BY_METAL: Record<string, string> = {
  GOLD: '24K (999)',
  SILVER: '999 (Fine Silver)',
  PLATINUM: '950 Platinum',
  DIAMOND: 'VVS-EF',
  ALL: 'All Purities',
}

export function Suppliers() {
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = searchParams.get('tab')

  const activeTab: TabType = useMemo(() => {
    if (rawTab === 'ledger') return 'ledger'
    if (rawTab === 'contracts') return 'contracts'
    return 'directory'
  }, [rawTab])

  const handleTabChange = (tab: TabType) => {
    if (tab === 'directory') {
      searchParams.delete('tab')
      setSearchParams(searchParams)
    } else {
      setSearchParams({ tab })
    }
  }

  // ─── Directory State ────────────────────────────────────────────────────────
  const [dirSearch, setDirSearch] = useState('')
  const [dirTypeFilter, setDirTypeFilter] = useState('ALL')
  const [dirStatusFilter, setDirStatusFilter] = useState('ALL')
  const [isSupplierModalOpen, setIsSupplierModalOpen] = useState(false)
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null)

  // ─── Ledger State ───────────────────────────────────────────────────────────
  const [ledgerSearch, setLedgerSearch] = useState('')
  const [selectedLedgerSupplierId, setSelectedLedgerSupplierId] = useState<string>('')
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false)

  // ─── Contracts State ────────────────────────────────────────────────────────
  const [contractSearch, setContractSearch] = useState('')
  const [contractMetalFilter, setContractMetalFilter] = useState('ALL')
  const [contractStatusFilter, setContractStatusFilter] = useState('ALL')
  const [isContractModalOpen, setIsContractModalOpen] = useState(false)
  const [editingContract, setEditingContract] = useState<VendorRateContract | null>(null)

  // ─── Data Queries ───────────────────────────────────────────────────────────
  const { data: suppliers = [], isLoading: isSuppliersLoading, refetch: refetchSuppliers } = useSuppliers()
  const { data: ledgerEntries = [], isLoading: isLedgerLoading, refetch: refetchLedger } = useSupplierLedger(
    selectedLedgerSupplierId ? { supplierId: selectedLedgerSupplierId } : undefined
  )
  const { data: ledgerSummary, refetch: refetchSummary } = useSupplierLedgerSummary()
  const { data: contracts = [], isLoading: isContractsLoading, refetch: refetchContracts } = useVendorRateContracts()

  // ─── Filtered Data ──────────────────────────────────────────────────────────
  const filteredSuppliers = useMemo(() => {
    return suppliers.filter((s) => {
      const q = dirSearch.toLowerCase().trim()
      const matchSearch =
        !q ||
        s.name.toLowerCase().includes(q) ||
        (s.businessName && s.businessName.toLowerCase().includes(q)) ||
        s.phone.includes(q) ||
        (s.city && s.city.toLowerCase().includes(q)) ||
        (s.gstin && s.gstin.toLowerCase().includes(q))
      const matchType = dirTypeFilter === 'ALL' || s.supplierType === dirTypeFilter
      const matchStatus = dirStatusFilter === 'ALL' || s.status === dirStatusFilter
      return matchSearch && matchType && matchStatus
    })
  }, [suppliers, dirSearch, dirTypeFilter, dirStatusFilter])

  const filteredLedger = useMemo(() => {
    return ledgerEntries.filter((e) => {
      const q = ledgerSearch.toLowerCase().trim()
      const matchSearch =
        !q ||
        e.transactionNumber.toLowerCase().includes(q) ||
        (e.notes && e.notes.toLowerCase().includes(q)) ||
        (e.supplier?.name && e.supplier.name.toLowerCase().includes(q)) ||
        (e.referenceType && e.referenceType.toLowerCase().includes(q))
      return matchSearch
    })
  }, [ledgerEntries, ledgerSearch])

  const filteredContracts = useMemo(() => {
    return contracts.filter((c) => {
      const q = contractSearch.toLowerCase().trim()
      const matchSearch =
        !q ||
        c.contractNumber.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        (c.supplier?.name && c.supplier.name.toLowerCase().includes(q)) ||
        (c.purity && c.purity.toLowerCase().includes(q))
      const matchMetal = contractMetalFilter === 'ALL' || c.metalType === contractMetalFilter
      const matchStatus = contractStatusFilter === 'ALL' || c.status === contractStatusFilter
      return matchSearch && matchMetal && matchStatus
    })
  }, [contracts, contractSearch, contractMetalFilter, contractStatusFilter])

  // ─── Supplier Form Modal State ──────────────────────────────────────────────
  const [supplierForm, setSupplierForm] = useState({
    name: '',
    businessName: '',
    contactPerson: '',
    phone: '',
    alternatePhone: '',
    email: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
    gstin: '',
    panNo: '',
    supplierType: 'WHOLESALER',
    status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE',
    paymentTerms: 'Net 30',
    creditLimit: 0,
    notes: '',
  })

  const openNewSupplierModal = () => {
    setEditingSupplier(null)
    setSupplierForm({
      name: '',
      businessName: '',
      contactPerson: '',
      phone: '',
      alternatePhone: '',
      email: '',
      address: '',
      city: '',
      state: '',
      pincode: '',
      gstin: '',
      panNo: '',
      supplierType: 'WHOLESALER',
      status: 'ACTIVE',
      paymentTerms: 'Net 30',
      creditLimit: 0,
      notes: '',
    })
    setIsSupplierModalOpen(true)
  }

  const openEditSupplierModal = (supplier: Supplier) => {
    setEditingSupplier(supplier)
    setSupplierForm({
      name: supplier.name,
      businessName: supplier.businessName || '',
      contactPerson: supplier.contactPerson || '',
      phone: supplier.phone,
      alternatePhone: supplier.alternatePhone || '',
      email: supplier.email || '',
      address: supplier.address || '',
      city: supplier.city || '',
      state: supplier.state || '',
      pincode: supplier.pincode || '',
      gstin: supplier.gstin || '',
      panNo: supplier.panNo || '',
      supplierType: supplier.supplierType || 'WHOLESALER',
      status: supplier.status,
      paymentTerms: supplier.paymentTerms || '',
      creditLimit: Number(supplier.creditLimit || 0),
      notes: supplier.notes || '',
    })
    setIsSupplierModalOpen(true)
  }

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supplierForm.name.trim() || !supplierForm.phone.trim()) {
      toast.error('Supplier name and valid phone are required')
      return
    }

    try {
      if (editingSupplier) {
        await supplierApi.update(editingSupplier.id, supplierForm)
        toast.success(`Supplier '${supplierForm.name}' updated successfully`)
      } else {
        await supplierApi.create(supplierForm)
        toast.success(`Supplier '${supplierForm.name}' registered successfully`)
      }
      setIsSupplierModalOpen(false)
      refetchSuppliers()
      refetchSummary()
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save supplier')
    }
  }

  const handleToggleSupplierStatus = async (supplier: Supplier) => {
    try {
      await supplierApi.toggleStatus(supplier.id)
      toast.success(`Supplier status updated`)
      refetchSuppliers()
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update status')
    }
  }

  // ─── Payment Form Modal State ───────────────────────────────────────────────
  const [paymentForm, setPaymentForm] = useState({
    supplierId: '',
    amount: 0,
    paymentMode: 'BANK_TRANSFER',
    referenceNo: '',
    paymentDate: new Date().toISOString().slice(0, 10),
    notes: '',
    isAdvance: false,
    accountName: '',
  })
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false)

  const [paymentBalance, setPaymentBalance] = useState<{
    loading: boolean
    error: string | null
    supplierId: string | null
    totalInvoiced: number
    totalPaid: number
    outstandingBalance: number
    existingSupplierCredit: number
    availableAdvanceCredit: number
    creditBalance: number
    ledgerBalance: number
  }>({
    loading: false,
    error: null,
    supplierId: null,
    totalInvoiced: 0,
    totalPaid: 0,
    outstandingBalance: 0,
    existingSupplierCredit: 0,
    availableAdvanceCredit: 0,
    creditBalance: 0,
    ledgerBalance: 0,
  })

  // Global Escape key listener to close active modals
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPaymentModalOpen(false)
        setIsSupplierModalOpen(false)
        setIsContractModalOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  useEffect(() => {
    if (!isPaymentModalOpen || !paymentForm.supplierId) {
      setPaymentBalance({
        loading: false,
        error: null,
        supplierId: null,
        totalInvoiced: 0,
        totalPaid: 0,
        outstandingBalance: 0,
        existingSupplierCredit: 0,
        availableAdvanceCredit: 0,
        creditBalance: 0,
        ledgerBalance: 0,
      })
      return
    }

    let active = true
    const currentSupplierId = paymentForm.supplierId

    // Clear previous balance immediately, show loading
    setPaymentBalance({
      loading: true,
      error: null,
      supplierId: currentSupplierId,
      totalInvoiced: 0,
      totalPaid: 0,
      outstandingBalance: 0,
      existingSupplierCredit: 0,
      availableAdvanceCredit: 0,
      creditBalance: 0,
      ledgerBalance: 0,
    })

    // Load actual payable balance from backend API
    if (typeof supplierApi.getPayableSummary === 'function') {
      supplierApi.getPayableSummary(currentSupplierId)
        .then(res => {
          if (!active) return
          const totalInvoiced = Number(res?.totalInvoiced) || 0
          const totalPaid = Number(res?.totalPaid) || 0
          const outstanding = Math.max(0, Number(res?.outstandingBalance ?? res?.netPayableBalance ?? res?.invoiceOutstanding ?? 0))
          const existingCredit = Math.max(0, Number(res?.existingSupplierCredit ?? res?.totalReturnCredit ?? 0))
          const advanceCredit = Math.max(0, Number(res?.availableAdvanceCredit ?? res?.totalAdvance ?? 0))
          const credit = Math.max(0, Number(res?.creditBalance ?? (existingCredit + advanceCredit)))
          const ledgerBal = Number(res?.ledgerBalance) || 0

          setPaymentBalance({
            loading: false,
            error: null,
            supplierId: currentSupplierId,
            totalInvoiced,
            totalPaid,
            outstandingBalance: outstanding,
            existingSupplierCredit: existingCredit,
            availableAdvanceCredit: advanceCredit,
            creditBalance: credit,
            ledgerBalance: ledgerBal,
          })

          // Convenient auto-fill when opening or changing supplier if amount is 0 and not in advance mode
          setPaymentForm(prev => {
            if (prev.supplierId === currentSupplierId && !prev.isAdvance && (prev.amount === 0 || !prev.amount) && outstanding > 0) {
              return { ...prev, amount: outstanding }
            }
            return prev
          })
        })
        .catch((err: any) => {
          if (!active) return
          setPaymentBalance({
            loading: false,
            error: err?.message || 'Failed to load supplier account summary. Please retry.',
            supplierId: currentSupplierId,
            totalInvoiced: 0,
            totalPaid: 0,
            outstandingBalance: 0,
            existingSupplierCredit: 0,
            availableAdvanceCredit: 0,
            creditBalance: 0,
            ledgerBalance: 0,
          })
        })
    } else {
      setPaymentBalance(prev => ({ ...prev, loading: false }))
    }

    return () => { active = false }
  }, [isPaymentModalOpen, paymentForm.supplierId])

  const [overpaymentAttempt, setOverpaymentAttempt] = useState<{ attempted: number; max: number } | null>(null)

  const openRecordPaymentModal = (preselectedSupplierId?: string) => {
    const targetSupplier = preselectedSupplierId || selectedLedgerSupplierId || suppliers[0]?.id || ''
    setOverpaymentAttempt(null)
    setPaymentForm({
      supplierId: targetSupplier,
      amount: 0,
      paymentMode: 'BANK_TRANSFER',
      referenceNo: '',
      paymentDate: new Date().toISOString().slice(0, 10),
      notes: '',
      isAdvance: false,
      accountName: '',
    })
    setIsPaymentModalOpen(true)
  }

  const handlePaymentAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value
    if (raw === '') {
      setOverpaymentAttempt(null)
      setPaymentForm(prev => ({ ...prev, amount: 0 }))
      return
    }
    const val = Number(raw)
    if (isNaN(val)) return
    if (val < 0) {
      setOverpaymentAttempt(null)
      setPaymentForm(prev => ({ ...prev, amount: 0 }))
      return
    }

    if (!paymentForm.isAdvance) {
      const maxAllowed = Math.max(0, paymentBalance.outstandingBalance || 0)
      if (val > maxAllowed) {
        setOverpaymentAttempt({ attempted: val, max: maxAllowed })
        if (maxAllowed <= 0.005) {
          toast.error('Supplier has no outstanding balance (₹0.00). Restricted to ₹0.00. Please switch to Advance Payment.')
          setPaymentForm(prev => ({ ...prev, amount: 0 }))
        } else {
          toast.error(`Amount paid cannot exceed outstanding balance of ${fmt(maxAllowed)}. Restricted to ${fmt(maxAllowed)}. Switch to Advance Payment to record excess payment.`)
          setPaymentForm(prev => ({ ...prev, amount: maxAllowed }))
        }
        return
      }
    }

    setOverpaymentAttempt(null)
    setPaymentForm(prev => ({ ...prev, amount: val }))
  }

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!paymentForm.supplierId) {
      toast.error('Please select a supplier')
      return
    }
    const enteredAmount = Number(paymentForm.amount)
    if (!enteredAmount || enteredAmount <= 0) {
      toast.error('Payment amount must be greater than 0')
      return
    }

    // Enforce outstanding balance validation unless Advance Payment is explicitly selected
    if (!paymentForm.isAdvance) {
      if (paymentBalance.outstandingBalance <= 0.005) {
        toast.error('Supplier has no outstanding balance (₹0.00). Please select Advance Payment to record advance credit.')
        return
      }
      if (enteredAmount > paymentBalance.outstandingBalance + 0.01) {
        toast.error(`Payment amount (${fmt(enteredAmount)}) exceeds outstanding balance (${fmt(paymentBalance.outstandingBalance)}). Please enable Advance Payment to record excess credit.`)
        return
      }
    }

    setIsSubmittingPayment(true)
    try {
      await supplierApi.recordPayment({
        supplierId: paymentForm.supplierId,
        amount: enteredAmount,
        paymentMode: paymentForm.paymentMode,
        referenceNo: paymentForm.referenceNo.trim() || undefined,
        paymentDate: paymentForm.paymentDate,
        notes: paymentForm.notes.trim() || undefined,
        isAdvance: Boolean(paymentForm.isAdvance),
        accountName: paymentForm.accountName?.trim() || undefined,
      })
      toast.success(
        paymentForm.isAdvance
          ? 'Supplier advance payment recorded and credited to ledger'
          : 'Supplier payment recorded and ledger debited'
      )
      setIsPaymentModalOpen(false)
      refetchLedger()
      refetchSummary()
      queryClient.invalidateQueries({ queryKey: ['supplier-ledger'] })
      queryClient.invalidateQueries({ queryKey: ['supplier-ledger-summary'] })
      queryClient.invalidateQueries({ queryKey: ['purchase-invoices'] })
      queryClient.invalidateQueries({ queryKey: ['purchases'] })
      queryClient.invalidateQueries({ queryKey: ['supplier-payable'] })
    } catch (err: any) {
      toast.error(err?.message || 'Failed to record payment')
    } finally {
      setIsSubmittingPayment(false)
    }
  }

  // ─── Contract Form Modal State ──────────────────────────────────────────────
  const [isCustomPurity, setIsCustomPurity] = useState(false)
  const [contractForm, setContractForm] = useState({
    supplierId: '',
    title: '',
    metalType: 'GOLD' as 'GOLD' | 'SILVER' | 'PLATINUM' | 'DIAMOND' | 'ALL',
    purity: DEFAULT_PURITY_BY_METAL.GOLD,
    rateType: 'FIXED_RATE' as 'FIXED_RATE' | 'MC_DISCOUNT_PERCENT' | 'PREMIUM_OVER_SPOT' | 'FIXED_MC_PER_GRAM' | 'CUSTOM',
    rateValue: 0,
    mcPerGram: 0,
    wastagePercent: 0,
    minOrderQty: 0,
    maxOrderQty: 0,
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    status: 'ACTIVE' as 'ACTIVE' | 'EXPIRED' | 'PENDING' | 'TERMINATED',
    terms: '',
    notes: '',
  })

  const handleContractMetalChange = (newMetal: 'GOLD' | 'SILVER' | 'PLATINUM' | 'DIAMOND' | 'ALL') => {
    const nextDefaultPurity = DEFAULT_PURITY_BY_METAL[newMetal] || '24K (999)'
    setIsCustomPurity(false)
    setContractForm((prev) => ({
      ...prev,
      metalType: newMetal,
      purity: nextDefaultPurity,
    }))
  }

  const handleWastageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value
    if (raw === '') {
      setContractForm((prev) => ({ ...prev, wastagePercent: 0 }))
      return
    }
    const val = Number(raw)
    if (isNaN(val)) return
    if (val < 0) {
      setContractForm((prev) => ({ ...prev, wastagePercent: 0 }))
      return
    }
    if (val >= 100) {
      toast.error('Agreed wastage percentage must be less than 100%')
      setContractForm((prev) => ({ ...prev, wastagePercent: 99.99 }))
      return
    }
    setContractForm((prev) => ({ ...prev, wastagePercent: val }))
  }

  const openNewContractModal = (preselectedSupplierId?: string) => {
    setEditingContract(null)
    setIsCustomPurity(false)
    setContractForm({
      supplierId: preselectedSupplierId || suppliers[0]?.id || '',
      title: '',
      metalType: 'GOLD',
      purity: DEFAULT_PURITY_BY_METAL.GOLD,
      rateType: 'FIXED_RATE',
      rateValue: 0,
      mcPerGram: 0,
      wastagePercent: 0,
      minOrderQty: 0,
      maxOrderQty: 0,
      startDate: new Date().toISOString().slice(0, 10),
      endDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      status: 'ACTIVE',
      terms: '',
      notes: '',
    })
    setIsContractModalOpen(true)
  }

  const openEditContractModal = (contract: VendorRateContract) => {
    setEditingContract(contract)
    const availablePurities = CONTRACT_PURITIES_BY_METAL[contract.metalType] || CONTRACT_PURITIES_BY_METAL.GOLD
    const isCustom = Boolean(contract.purity && !availablePurities.includes(contract.purity))
    setIsCustomPurity(isCustom)
    setContractForm({
      supplierId: contract.supplierId,
      title: contract.title,
      metalType: contract.metalType,
      purity: contract.purity || (DEFAULT_PURITY_BY_METAL[contract.metalType] || '24K (999)'),
      rateType: contract.rateType,
      rateValue: Number(contract.rateValue || 0),
      mcPerGram: contract.mcPerGram ? Number(contract.mcPerGram) : 0,
      wastagePercent: contract.wastagePercent ? Math.min(99.99, Number(contract.wastagePercent)) : 0,
      minOrderQty: contract.minOrderQty ? Number(contract.minOrderQty) : 0,
      maxOrderQty: contract.maxOrderQty ? Number(contract.maxOrderQty) : 0,
      startDate: contract.startDate.slice(0, 10),
      endDate: contract.endDate.slice(0, 10),
      status: contract.status,
      terms: contract.terms || '',
      notes: contract.notes || '',
    })
    setIsContractModalOpen(true)
  }

  const handleSaveContract = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!contractForm.supplierId) {
      toast.error('Please select a supplier')
      return
    }
    if (!contractForm.title.trim()) {
      toast.error('Contract title is required')
      return
    }
    const enteredWastage = Number(contractForm.wastagePercent || 0)
    if (enteredWastage >= 100) {
      toast.error('Agreed wastage percentage must be less than 100%')
      return
    }

    try {
      if (editingContract) {
        await supplierApi.contracts.update(editingContract.id, contractForm)
        toast.success(`Rate contract '${contractForm.title}' updated successfully`)
      } else {
        await supplierApi.contracts.create(contractForm)
        toast.success(`Rate contract '${contractForm.title}' created successfully`)
      }
      setIsContractModalOpen(false)
      refetchContracts()
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save rate contract')
    }
  }

  const handleToggleContractStatus = async (contract: VendorRateContract) => {
    try {
      await supplierApi.contracts.toggleStatus(contract.id)
      toast.success('Contract status toggled')
      refetchContracts()
    } catch (err: any) {
      toast.error(err?.message || 'Failed to toggle contract status')
    }
  }

  // Helper formatters
  const fmt = (n: number | string | null | undefined) => {
    const val = Number(n || 0)
    return '₹' + val.toLocaleString('en-IN', { maximumFractionDigits: 2 })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* ─── Top Header ──────────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 34, height: 34, borderRadius: 8, background: 'rgba(217, 119, 6, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#d97706' }}>
              <Store size={20} />
            </div>
            <div>
              <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>Suppliers & Vendors</h1>
              <p style={{ fontSize: 12.5, color: 'var(--color-muted-foreground)', margin: 0 }}>
                Manage bullion dealers, diamond merchants, manufacturers, supplier ledgers, and agreed rate contracts.
              </p>
            </div>
          </div>
        </div>

        {/* Global Action Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {activeTab === 'directory' && (
            <button
              onClick={openNewSupplierModal}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '8px 16px', background: 'var(--color-primary, #d97706)',
                color: '#fff', border: 'none', borderRadius: 6, fontWeight: 600,
                fontSize: 13, cursor: 'pointer',
              }}
            >
              <Plus size={16} /> Add Supplier
            </button>
          )}

          {activeTab === 'ledger' && (
            <button
              onClick={() => openRecordPaymentModal(selectedLedgerSupplierId)}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '8px 16px', background: 'var(--color-primary, #d97706)',
                color: '#fff', border: 'none', borderRadius: 6, fontWeight: 600,
                fontSize: 13, cursor: 'pointer',
              }}
            >
              <CreditCard size={16} /> Record Payment
            </button>
          )}

          {activeTab === 'contracts' && (
            <button
              onClick={() => openNewContractModal()}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '8px 16px', background: 'var(--color-primary, #d97706)',
                color: '#fff', border: 'none', borderRadius: 6, fontWeight: 600,
                fontSize: 13, cursor: 'pointer',
              }}
            >
              <Plus size={16} /> New Rate Contract
            </button>
          )}
        </div>
      </div>

      {/* ─── Horizontal Tabs Navigation ──────────────────────────────────────── */}
      <div style={{ display: 'flex', borderBottom: '1px solid var(--color-border)', gap: 4 }}>
        <button
          onClick={() => handleTabChange('directory')}
          style={{
            padding: '10px 18px',
            fontSize: 13.5,
            fontWeight: activeTab === 'directory' ? 600 : 500,
            color: activeTab === 'directory' ? 'var(--color-primary, #d97706)' : 'var(--color-muted-foreground)',
            borderBottom: activeTab === 'directory' ? '2px solid var(--color-primary, #d97706)' : '2px solid transparent',
            background: 'none',
            borderTop: 'none',
            borderLeft: 'none',
            borderRight: 'none',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <Building2 size={16} />
          Supplier Directory
          <span style={{ fontSize: 11, background: 'rgba(255,255,255,0.08)', padding: '2px 7px', borderRadius: 10 }}>
            {suppliers.length}
          </span>
        </button>

        <button
          onClick={() => handleTabChange('ledger')}
          style={{
            padding: '10px 18px',
            fontSize: 13.5,
            fontWeight: activeTab === 'ledger' ? 600 : 500,
            color: activeTab === 'ledger' ? 'var(--color-primary, #d97706)' : 'var(--color-muted-foreground)',
            borderBottom: activeTab === 'ledger' ? '2px solid var(--color-primary, #d97706)' : '2px solid transparent',
            background: 'none',
            borderTop: 'none',
            borderLeft: 'none',
            borderRight: 'none',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <CreditCard size={16} />
          Supplier Ledger
          {ledgerSummary && (
            <span style={{ fontSize: 11, background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', padding: '2px 7px', borderRadius: 10 }}>
              {fmt(ledgerSummary.totalPayable)}
            </span>
          )}
        </button>

        <button
          onClick={() => handleTabChange('contracts')}
          style={{
            padding: '10px 18px',
            fontSize: 13.5,
            fontWeight: activeTab === 'contracts' ? 600 : 500,
            color: activeTab === 'contracts' ? 'var(--color-primary, #d97706)' : 'var(--color-muted-foreground)',
            borderBottom: activeTab === 'contracts' ? '2px solid var(--color-primary, #d97706)' : '2px solid transparent',
            background: 'none',
            borderTop: 'none',
            borderLeft: 'none',
            borderRight: 'none',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <FileText size={16} />
          Vendor Rate Contracts
          <span style={{ fontSize: 11, background: 'rgba(255,255,255,0.08)', padding: '2px 7px', borderRadius: 10 }}>
            {contracts.length}
          </span>
        </button>
      </div>

      {/* ─── TAB 1: SUPPLIER DIRECTORY ────────────────────────────────────────── */}
      {activeTab === 'directory' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* KPI Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <div style={{ background: 'var(--color-card)', padding: '14px 18px', borderRadius: 8, border: '1px solid var(--color-border)' }}>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Total Registered</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 4 }}>{suppliers.length}</div>
            </div>
            <div style={{ background: 'var(--color-card)', padding: '14px 18px', borderRadius: 8, border: '1px solid var(--color-border)' }}>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Active Suppliers</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#10b981', marginTop: 4 }}>
                {suppliers.filter((s) => s.status === 'ACTIVE').length}
              </div>
            </div>
            <div style={{ background: 'var(--color-card)', padding: '14px 18px', borderRadius: 8, border: '1px solid var(--color-border)' }}>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Bullion & Diamonds</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#f59e0b', marginTop: 4 }}>
                {suppliers.filter((s) => s.supplierType === 'BULLION_DEALER' || s.supplierType === 'DIAMOND_MERCHANT').length}
              </div>
            </div>
            <div style={{ background: 'var(--color-card)', padding: '14px 18px', borderRadius: 8, border: '1px solid var(--color-border)' }}>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Wholesalers & Makers</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#3b82f6', marginTop: 4 }}>
                {suppliers.filter((s) => s.supplierType === 'WHOLESALER' || s.supplierType === 'MANUFACTURER').length}
              </div>
            </div>
          </div>

          {/* Search & Filter Toolbar */}
          <div
            className="supplier-filter-row"
            style={{
              display: 'flex',
              gap: 10,
              alignItems: 'center',
              width: '100%',
              flexWrap: 'nowrap',
            }}
          >
            <div className="search-container" style={{ position: 'relative', flex: 1, minWidth: 180 }}>
              <Search
                size={15}
                style={{
                  position: 'absolute',
                  left: 12,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--color-muted-foreground)',
                  pointerEvents: 'none',
                }}
              />
              <input
                type="text"
                placeholder="Search by name, business, phone, city, GSTIN..."
                value={dirSearch}
                onChange={(e) => setDirSearch(e.target.value)}
                style={{
                  width: '100%',
                  height: 38,
                  padding: '8px 12px 8px 36px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-card)',
                  color: 'var(--color-foreground)',
                  fontSize: 13,
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <select
              value={dirTypeFilter}
              onChange={(e) => setDirTypeFilter(e.target.value)}
              style={{
                width: 'auto',
                minWidth: 165,
                maxWidth: 195,
                flex: '0 0 auto',
                height: 38,
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 13,
                boxSizing: 'border-box',
                cursor: 'pointer',
              }}
            >
              <option value="ALL">All Supplier Types</option>
              <option value="BULLION_DEALER">Bullion Dealer</option>
              <option value="DIAMOND_MERCHANT">Diamond Merchant</option>
              <option value="MANUFACTURER">Manufacturer</option>
              <option value="WHOLESALER">Wholesaler</option>
              <option value="ARTISAN">Artisan</option>
              <option value="OTHER">Other</option>
            </select>

            <select
              value={dirStatusFilter}
              onChange={(e) => setDirStatusFilter(e.target.value)}
              style={{
                width: 'auto',
                minWidth: 120,
                maxWidth: 140,
                flex: '0 0 auto',
                height: 38,
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 13,
                boxSizing: 'border-box',
                cursor: 'pointer',
              }}
            >
              <option value="ALL">All Status</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>

            {(dirSearch || dirTypeFilter !== 'ALL' || dirStatusFilter !== 'ALL') && (
              <button
                onClick={() => {
                  setDirSearch('')
                  setDirTypeFilter('ALL')
                  setDirStatusFilter('ALL')
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  height: 38,
                  padding: '8px 12px',
                  background: 'none',
                  border: '1px solid var(--color-border)',
                  borderRadius: 6,
                  color: 'var(--color-muted-foreground)',
                  cursor: 'pointer',
                  fontSize: 12.5,
                  whiteSpace: 'nowrap',
                  flex: '0 0 auto',
                  boxSizing: 'border-box',
                }}
              >
                <RotateCcw size={13} /> Reset
              </button>
            )}
          </div>

          {/* Suppliers Table */}
          <StickyTableContainer maxHeight="calc(100vh - 340px)">
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr>
                  <th style={TH}>Supplier Name</th>
                  <th style={TH}>Type</th>
                  <th style={TH}>Phone & Contact</th>
                  <th style={TH}>Location</th>
                  <th style={TH}>GSTIN / PAN</th>
                  <th style={TH}>Credit Limit</th>
                  <th style={TH}>Status</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredSuppliers.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: 40, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                      No suppliers found matching the criteria.
                    </td>
                  </tr>
                ) : (
                  filteredSuppliers.map((s) => (
                    <tr key={s.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                      <td style={TD}>
                        <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{s.name}</div>
                        {s.businessName && (
                          <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>{s.businessName}</div>
                        )}
                      </td>
                      <td style={TD}>
                        <span style={{ fontSize: 11, padding: '3px 8px', borderRadius: 4, background: 'rgba(59, 130, 246, 0.12)', color: '#60a5fa', fontWeight: 500 }}>
                          {s.supplierType || 'WHOLESALER'}
                        </span>
                      </td>
                      <td style={TD}>
                        <div>{s.phone}</div>
                        {s.contactPerson && (
                          <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>{s.contactPerson}</div>
                        )}
                      </td>
                      <td style={TD}>
                        <div>{s.city || '—'}</div>
                        {s.state && <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>{s.state}</div>}
                      </td>
                      <td style={TD}>
                        <div style={{ fontFamily: 'monospace', fontSize: 12 }}>{s.gstin || '—'}</div>
                        {s.panNo && <div style={{ fontFamily: 'monospace', fontSize: 11, color: 'var(--color-muted-foreground)' }}>PAN: {s.panNo}</div>}
                      </td>
                      <td style={TD}>{fmt(s.creditLimit)}</td>
                      <td style={TD}>
                        <span
                          style={{
                            fontSize: 11,
                            padding: '3px 8px',
                            borderRadius: 12,
                            fontWeight: 600,
                            background: s.status === 'ACTIVE' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                            color: s.status === 'ACTIVE' ? '#10b981' : '#ef4444',
                          }}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td style={{ ...TD, textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button
                            onClick={() => {
                              setSelectedLedgerSupplierId(s.id)
                              handleTabChange('ledger')
                            }}
                            title="View Ledger"
                            style={{
                              padding: '5px 8px', background: 'rgba(217, 119, 6, 0.1)', color: '#d97706',
                              border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: 11.5, fontWeight: 500,
                            }}
                          >
                            Ledger
                          </button>
                          <button
                            onClick={() => openNewContractModal(s.id)}
                            title="Add Rate Contract"
                            style={{
                              padding: '5px 8px', background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6',
                              border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: 11.5, fontWeight: 500,
                            }}
                          >
                            Contract
                          </button>
                          <button
                            onClick={() => openEditSupplierModal(s)}
                            title="Edit Supplier"
                            style={{
                              padding: '5px 8px', background: 'var(--color-card)', color: 'var(--color-foreground)',
                              border: '1px solid var(--color-border)', borderRadius: 4, cursor: 'pointer',
                            }}
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            onClick={() => handleToggleSupplierStatus(s)}
                            title={s.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                            style={{
                              padding: '5px 8px',
                              background: s.status === 'ACTIVE' ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)',
                              color: s.status === 'ACTIVE' ? '#ef4444' : '#10b981',
                              border: 'none', borderRadius: 4, cursor: 'pointer',
                            }}
                          >
                            {s.status === 'ACTIVE' ? <X size={13} /> : <Check size={13} />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </StickyTableContainer>
        </div>
      )}

      {/* ─── TAB 2: SUPPLIER LEDGER ───────────────────────────────────────────── */}
      {activeTab === 'ledger' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Summary KPI Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <div style={{ background: 'var(--color-card)', padding: '14px 18px', borderRadius: 8, border: '1px solid var(--color-border)' }}>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Total Payable Liability</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#ef4444', marginTop: 4 }}>
                {fmt(ledgerSummary?.totalPayable)}
              </div>
            </div>
            <div style={{ background: 'var(--color-card)', padding: '14px 18px', borderRadius: 8, border: '1px solid var(--color-border)' }}>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Total Advance Paid</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#10b981', marginTop: 4 }}>
                {fmt(ledgerSummary?.totalAdvance)}
              </div>
            </div>
            <div style={{ background: 'var(--color-card)', padding: '14px 18px', borderRadius: 8, border: '1px solid var(--color-border)' }}>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Net Supplier Balance</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 4 }}>
                {fmt(ledgerSummary?.netBalance)}
              </div>
            </div>
            <div style={{ background: 'var(--color-card)', padding: '14px 18px', borderRadius: 8, border: '1px solid var(--color-border)' }}>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Active Supplier Accounts</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#3b82f6', marginTop: 4 }}>
                {ledgerSummary?.suppliers.length || suppliers.length}
              </div>
            </div>
          </div>

          {/* Supplier Selector & Toolbar */}
          <div
            className="supplier-filter-row"
            style={{
              display: 'flex',
              gap: 10,
              alignItems: 'center',
              justifyContent: 'space-between',
              width: '100%',
              flexWrap: 'nowrap',
            }}
          >
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flex: 1, minWidth: 0, flexWrap: 'nowrap' }}>
              <select
                value={selectedLedgerSupplierId}
                onChange={(e) => setSelectedLedgerSupplierId(e.target.value)}
                style={{
                  width: 'auto',
                  minWidth: 220,
                  maxWidth: 290,
                  flex: '0 0 auto',
                  height: 38,
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-card)',
                  color: 'var(--color-foreground)',
                  fontSize: 13,
                  fontWeight: 600,
                  boxSizing: 'border-box',
                  cursor: 'pointer',
                }}
              >
                <option value="">All Suppliers (Consolidated Ledger)</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} {s.city ? `(${s.city})` : ''}
                  </option>
                ))}
              </select>

              <div className="search-container" style={{ position: 'relative', flex: 1, minWidth: 180 }}>
                <Search
                  size={15}
                  style={{
                    position: 'absolute',
                    left: 12,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--color-muted-foreground)',
                    pointerEvents: 'none',
                  }}
                />
                <input
                  type="text"
                  placeholder="Filter by ref, notes, supplier..."
                  value={ledgerSearch}
                  onChange={(e) => setLedgerSearch(e.target.value)}
                  style={{
                    width: '100%',
                    height: 38,
                    padding: '8px 12px 8px 36px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-card)',
                    color: 'var(--color-foreground)',
                    fontSize: 13,
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              {selectedLedgerSupplierId && (
                <button
                  onClick={() => setSelectedLedgerSupplierId('')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    height: 38,
                    padding: '8px 12px',
                    background: 'none',
                    border: '1px solid var(--color-border)',
                    borderRadius: 6,
                    color: 'var(--color-muted-foreground)',
                    cursor: 'pointer',
                    fontSize: 12.5,
                    whiteSpace: 'nowrap',
                    flex: '0 0 auto',
                    boxSizing: 'border-box',
                  }}
                >
                  Clear Selection
                </button>
              )}
            </div>
          </div>

          {/* Ledger Table */}
          <StickyTableContainer maxHeight="calc(100vh - 350px)">
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr>
                  <th style={TH}>Date</th>
                  <th style={TH}>Transaction #</th>
                  <th style={TH}>Supplier</th>
                  <th style={TH}>Type</th>
                  <th style={TH}>Reference</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Debit (Payment/Return)</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Credit (Invoice)</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Running Balance</th>
                  <th style={TH}>Notes</th>
                </tr>
              </thead>
              <tbody>
                {filteredLedger.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ padding: 40, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                      No ledger transactions found for the selected supplier.
                    </td>
                  </tr>
                ) : (
                  filteredLedger.map((e) => {
                    const debit = Number(e.debitAmount || 0)
                    const credit = Number(e.creditAmount || 0)
                    const balance = Number(e.balanceAmount || 0)
                    return (
                      <tr key={e.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                        <td style={TD}>
                          {new Date(e.transactionDate).toLocaleDateString('en-IN', {
                            day: '2-digit', month: 'short', year: 'numeric',
                          })}
                        </td>
                        <td style={{ ...TD, fontFamily: 'monospace', fontWeight: 600 }}>
                          {e.transactionNumber}
                        </td>
                        <td style={TD}>
                          <div style={{ fontWeight: 600 }}>{e.supplier?.name || '—'}</div>
                          {e.supplier?.phone && (
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{e.supplier.phone}</div>
                          )}
                        </td>
                        <td style={TD}>
                          <span
                            style={{
                              fontSize: 11, padding: '3px 8px', borderRadius: 4, fontWeight: 600,
                              background:
                                e.transactionType === 'PURCHASE_INVOICE'
                                  ? 'rgba(239, 68, 68, 0.12)'
                                  : e.transactionType === 'SUPPLIER_PAYMENT'
                                  ? 'rgba(16, 185, 129, 0.12)'
                                  : 'rgba(59, 130, 246, 0.12)',
                              color:
                                e.transactionType === 'PURCHASE_INVOICE'
                                  ? '#ef4444'
                                  : e.transactionType === 'SUPPLIER_PAYMENT'
                                  ? '#10b981'
                                  : '#3b82f6',
                            }}
                          >
                            {e.transactionType}
                          </span>
                        </td>
                        <td style={TD}>
                          <div>{e.referenceType || '—'}</div>
                          {e.referenceId && (
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{e.referenceId}</div>
                          )}
                        </td>
                        <td style={{ ...TD, textAlign: 'right', color: debit > 0 ? '#10b981' : 'var(--color-muted-foreground)', fontWeight: debit > 0 ? 600 : 400 }}>
                          {debit > 0 ? fmt(debit) : '—'}
                        </td>
                        <td style={{ ...TD, textAlign: 'right', color: credit > 0 ? '#ef4444' : 'var(--color-muted-foreground)', fontWeight: credit > 0 ? 600 : 400 }}>
                          {credit > 0 ? fmt(credit) : '—'}
                        </td>
                        <td style={{ ...TD, textAlign: 'right', fontWeight: 700, color: balance > 0 ? '#ef4444' : '#10b981' }}>
                          {fmt(balance)}
                        </td>
                        <td style={{ ...TD, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {e.notes || '—'}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </StickyTableContainer>
        </div>
      )}

      {/* ─── TAB 3: VENDOR RATE CONTRACTS ─────────────────────────────────────── */}
      {activeTab === 'contracts' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Contracts KPI Summary */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <div style={{ background: 'var(--color-card)', padding: '14px 18px', borderRadius: 8, border: '1px solid var(--color-border)' }}>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Total Agreements</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 4 }}>{contracts.length}</div>
            </div>
            <div style={{ background: 'var(--color-card)', padding: '14px 18px', borderRadius: 8, border: '1px solid var(--color-border)' }}>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Active Contracts</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#10b981', marginTop: 4 }}>
                {contracts.filter((c) => c.status === 'ACTIVE').length}
              </div>
            </div>
            <div style={{ background: 'var(--color-card)', padding: '14px 18px', borderRadius: 8, border: '1px solid var(--color-border)' }}>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Gold Bullion Contracts</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#f59e0b', marginTop: 4 }}>
                {contracts.filter((c) => c.metalType === 'GOLD').length}
              </div>
            </div>
            <div style={{ background: 'var(--color-card)', padding: '14px 18px', borderRadius: 8, border: '1px solid var(--color-border)' }}>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Diamond & Gemstone Agreements</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#3b82f6', marginTop: 4 }}>
                {contracts.filter((c) => c.metalType === 'DIAMOND').length}
              </div>
            </div>
          </div>

          {/* Search & Filter Toolbar */}
          <div
            className="supplier-filter-row"
            style={{
              display: 'flex',
              gap: 10,
              alignItems: 'center',
              width: '100%',
              flexWrap: 'nowrap',
            }}
          >
            <div className="search-container" style={{ position: 'relative', flex: 1, minWidth: 180 }}>
              <Search
                size={15}
                style={{
                  position: 'absolute',
                  left: 12,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--color-muted-foreground)',
                  pointerEvents: 'none',
                }}
              />
              <input
                type="text"
                placeholder="Search by contract number, title, vendor..."
                value={contractSearch}
                onChange={(e) => setContractSearch(e.target.value)}
                style={{
                  width: '100%',
                  height: 38,
                  padding: '8px 12px 8px 36px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-card)',
                  color: 'var(--color-foreground)',
                  fontSize: 13,
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <select
              value={contractMetalFilter}
              onChange={(e) => setContractMetalFilter(e.target.value)}
              style={{
                width: 'auto',
                minWidth: 125,
                maxWidth: 145,
                flex: '0 0 auto',
                height: 38,
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 13,
                boxSizing: 'border-box',
                cursor: 'pointer',
              }}
            >
              <option value="ALL">All Metals</option>
              <option value="GOLD">Gold</option>
              <option value="SILVER">Silver</option>
              <option value="PLATINUM">Platinum</option>
              <option value="DIAMOND">Diamond</option>
            </select>

            <select
              value={contractStatusFilter}
              onChange={(e) => setContractStatusFilter(e.target.value)}
              style={{
                width: 'auto',
                minWidth: 120,
                maxWidth: 140,
                flex: '0 0 auto',
                height: 38,
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 13,
                boxSizing: 'border-box',
                cursor: 'pointer',
              }}
            >
              <option value="ALL">All Status</option>
              <option value="ACTIVE">Active</option>
              <option value="PENDING">Pending</option>
              <option value="EXPIRED">Expired</option>
              <option value="TERMINATED">Terminated</option>
            </select>
          </div>

          {/* Contracts Table */}
          <StickyTableContainer maxHeight="calc(100vh - 340px)">
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr>
                  <th style={TH}>Contract # & Title</th>
                  <th style={TH}>Supplier</th>
                  <th style={TH}>Metal & Purity</th>
                  <th style={TH}>Pricing Mechanism</th>
                  <th style={TH}>MC / Wastage</th>
                  <th style={TH}>Validity Period</th>
                  <th style={TH}>Status</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredContracts.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: 40, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                      No vendor rate contracts found. Click &quot;New Rate Contract&quot; to establish an agreement.
                    </td>
                  </tr>
                ) : (
                  filteredContracts.map((c) => (
                    <tr key={c.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                      <td style={TD}>
                        <div style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--color-foreground)' }}>
                          {c.contractNumber}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>{c.title}</div>
                      </td>
                      <td style={TD}>
                        <div style={{ fontWeight: 600 }}>{c.supplier?.name || '—'}</div>
                        {c.supplier?.phone && (
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{c.supplier.phone}</div>
                        )}
                      </td>
                      <td style={TD}>
                        <span style={{ fontSize: 11.5, padding: '2px 8px', borderRadius: 4, background: 'rgba(245, 158, 11, 0.12)', color: '#f59e0b', fontWeight: 600 }}>
                          {c.metalType}
                        </span>
                        {c.purity && (
                          <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                            {c.purity}
                          </div>
                        )}
                      </td>
                      <td style={TD}>
                        <div style={{ fontWeight: 600 }}>{c.rateType.replace(/_/g, ' ')}</div>
                        <div style={{ fontSize: 12, color: '#10b981' }}>{fmt(c.rateValue)}</div>
                      </td>
                      <td style={TD}>
                        <div>MC: {c.mcPerGram ? `${fmt(c.mcPerGram)}/g` : 'Standard'}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                          Wastage: {c.wastagePercent ? `${c.wastagePercent}%` : '0%'}
                        </div>
                      </td>
                      <td style={TD}>
                        <div style={{ fontSize: 12 }}>
                          {new Date(c.startDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                          to {new Date(c.endDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </div>
                      </td>
                      <td style={TD}>
                        <span
                          style={{
                            fontSize: 11,
                            padding: '3px 8px',
                            borderRadius: 12,
                            fontWeight: 600,
                            background:
                              c.status === 'ACTIVE'
                                ? 'rgba(16, 185, 129, 0.15)'
                                : c.status === 'PENDING'
                                ? 'rgba(245, 158, 11, 0.15)'
                                : 'rgba(107, 114, 128, 0.15)',
                            color:
                              c.status === 'ACTIVE'
                                ? '#10b981'
                                : c.status === 'PENDING'
                                ? '#f59e0b'
                                : '#9ca3af',
                          }}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td style={{ ...TD, textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button
                            onClick={() => openEditContractModal(c)}
                            title="Edit Contract"
                            style={{
                              padding: '5px 8px', background: 'var(--color-card)', color: 'var(--color-foreground)',
                              border: '1px solid var(--color-border)', borderRadius: 4, cursor: 'pointer',
                            }}
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            onClick={() => handleToggleContractStatus(c)}
                            title={c.status === 'ACTIVE' ? 'Expire Agreement' : 'Activate Agreement'}
                            style={{
                              padding: '5px 8px',
                              background: c.status === 'ACTIVE' ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)',
                              color: c.status === 'ACTIVE' ? '#ef4444' : '#10b981',
                              border: 'none', borderRadius: 4, cursor: 'pointer',
                            }}
                          >
                            {c.status === 'ACTIVE' ? <X size={13} /> : <Check size={13} />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </StickyTableContainer>
        </div>
      )}

      {/* ─── MODAL: ADD / EDIT SUPPLIER ───────────────────────────────────────── */}
      {isSupplierModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsSupplierModalOpen(false)
          }}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 10, width: '100%', maxWidth: 640, maxHeight: '90vh', overflowY: 'auto', padding: 24 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
              <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                {editingSupplier ? 'Edit Supplier' : 'Register New Supplier'}
              </h2>
              <button onClick={() => setIsSupplierModalOpen(false)} style={{ background: 'none', border: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveSupplier} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>Supplier Name *</label>
                  <input
                    type="text"
                    required
                    value={supplierForm.name}
                    onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })}
                    placeholder="e.g. Manoj Jewellers Ltd"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>Business / Trade Name</label>
                  <input
                    type="text"
                    value={supplierForm.businessName}
                    onChange={(e) => setSupplierForm({ ...supplierForm, businessName: e.target.value })}
                    placeholder="e.g. Manoj Bullion Refinery"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>Phone Number *</label>
                  <input
                    type="text"
                    required
                    value={supplierForm.phone}
                    onChange={(e) => setSupplierForm({ ...supplierForm, phone: e.target.value })}
                    placeholder="+91 98765 11111"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>Contact Person</label>
                  <input
                    type="text"
                    value={supplierForm.contactPerson}
                    onChange={(e) => setSupplierForm({ ...supplierForm, contactPerson: e.target.value })}
                    placeholder="e.g. Manoj Sharma"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>Email</label>
                  <input
                    type="email"
                    value={supplierForm.email}
                    onChange={(e) => setSupplierForm({ ...supplierForm, email: e.target.value })}
                    placeholder="vendor@example.com"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>Supplier Type</label>
                  <select
                    value={supplierForm.supplierType}
                    onChange={(e) => setSupplierForm({ ...supplierForm, supplierType: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                  >
                    <option value="BULLION_DEALER">Bullion Dealer</option>
                    <option value="DIAMOND_MERCHANT">Diamond Merchant</option>
                    <option value="MANUFACTURER">Manufacturer</option>
                    <option value="WHOLESALER">Wholesaler</option>
                    <option value="ARTISAN">Artisan</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>GSTIN</label>
                  <input
                    type="text"
                    value={supplierForm.gstin}
                    onChange={(e) => setSupplierForm({ ...supplierForm, gstin: e.target.value.toUpperCase() })}
                    placeholder="27AAAAA0000A1Z5"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13, fontFamily: 'monospace' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>PAN Number</label>
                  <input
                    type="text"
                    value={supplierForm.panNo}
                    onChange={(e) => setSupplierForm({ ...supplierForm, panNo: e.target.value.toUpperCase() })}
                    placeholder="ABCDE1234F"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13, fontFamily: 'monospace' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>City</label>
                  <input
                    type="text"
                    value={supplierForm.city}
                    onChange={(e) => setSupplierForm({ ...supplierForm, city: e.target.value })}
                    placeholder="e.g. Mumbai"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>State</label>
                  <input
                    type="text"
                    value={supplierForm.state}
                    onChange={(e) => setSupplierForm({ ...supplierForm, state: e.target.value })}
                    placeholder="e.g. Maharashtra"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>Credit Limit (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={supplierForm.creditLimit}
                    onChange={(e) => setSupplierForm({ ...supplierForm, creditLimit: Number(e.target.value) })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>Address</label>
                <textarea
                  rows={2}
                  value={supplierForm.address}
                  onChange={(e) => setSupplierForm({ ...supplierForm, address: e.target.value })}
                  placeholder="Street, locality, landmark..."
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
                <button
                  type="button"
                  onClick={() => setIsSupplierModalOpen(false)}
                  style={{ padding: '8px 16px', background: 'none', border: '1px solid var(--color-border)', borderRadius: 6, color: 'var(--color-foreground)', cursor: 'pointer', fontSize: 13 }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{ padding: '8px 20px', background: 'var(--color-primary, #d97706)', color: '#fff', border: 'none', borderRadius: 6, fontWeight: 600, cursor: 'pointer', fontSize: 13 }}
                >
                  {editingSupplier ? 'Update Supplier' : 'Save Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL: RECORD SUPPLIER PAYMENT ───────────────────────────────────── */}
      {isPaymentModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsPaymentModalOpen(false)
          }}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.65)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 16,
            overflowY: 'auto',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              borderRadius: 10,
              width: '100%',
              maxWidth: 580,
              maxHeight: 'min(90vh, 720px)',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5), 0 8px 10px -6px rgba(0, 0, 0, 0.5)',
              overflow: 'hidden',
              margin: 'auto',
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '16px 22px',
                borderBottom: '1px solid var(--color-border)',
                flexShrink: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CreditCard size={20} style={{ color: 'var(--color-primary, #d97706)' }} />
                <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>Record Supplier Payment</h2>
              </div>
              <button
                type="button"
                data-testid="close-payment-modal-btn"
                onClick={() => setIsPaymentModalOpen(false)}
                aria-label="Close dialog"
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--color-muted-foreground)',
                  cursor: 'pointer',
                  padding: 4,
                  display: 'flex',
                  alignItems: 'center',
                  borderRadius: 4,
                }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <form
              id="supplier-payment-form"
              onSubmit={handleSavePayment}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
                padding: '18px 22px',
                overflowY: 'auto',
                flex: 1,
              }}
            >
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>Supplier *</label>
                <select
                  required
                  data-testid="supplier-select"
                  value={paymentForm.supplierId}
                  onChange={(e) => {
                    const nextId = e.target.value
                    setOverpaymentAttempt(null)
                    setPaymentBalance({
                      loading: Boolean(nextId),
                      error: null,
                      supplierId: nextId,
                      totalInvoiced: 0,
                      totalPaid: 0,
                      outstandingBalance: 0,
                      existingSupplierCredit: 0,
                      availableAdvanceCredit: 0,
                      creditBalance: 0,
                      ledgerBalance: 0,
                    })
                    setPaymentForm(prev => ({ ...prev, supplierId: nextId, amount: 0 }))
                  }}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                >
                  <option value="">Select Supplier</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.phone})</option>
                  ))}
                </select>
              </div>

              {/* Outstanding Balance Breakdown Card */}
              {paymentForm.supplierId && (
                <div
                  data-testid="supplier-balance-card"
                  style={{
                    background: 'linear-gradient(135deg, rgba(255,255,255,0.03) 0%, rgba(255,255,255,0.01) 100%)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 8,
                    padding: '12px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                    <span style={{ fontWeight: 700, letterSpacing: '0.04em' }}>SUPPLIER ACCOUNT SUMMARY</span>
                    {paymentBalance.loading && (
                      <span data-testid="supplier-balance-loading" style={{ color: 'var(--color-primary, #d97706)', fontSize: 10.5, display: 'flex', alignItems: 'center', gap: 4 }}>
                        <RefreshCw size={12} className="animate-spin" /> Loading balance...
                      </span>
                    )}
                    {paymentBalance.error && (
                      <span data-testid="supplier-balance-error" style={{ color: '#ef4444', fontSize: 10.5, display: 'flex', alignItems: 'center', gap: 4 }}>
                        <AlertCircle size={12} /> {paymentBalance.error}
                        <button
                          type="button"
                          onClick={() => setPaymentForm(p => ({ ...p }))}
                          style={{ marginLeft: 6, fontSize: 10, textDecoration: 'underline', background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}
                        >
                          Retry
                        </button>
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                    <div style={{ background: 'hsl(var(--muted))', padding: '8px 10px', borderRadius: 6 }}>
                      <div style={{ fontSize: 10, textTransform: 'uppercase', color: 'var(--color-muted-foreground)', fontWeight: 600 }}>
                        Total Invoiced
                      </div>
                      <div data-testid="supplier-total-invoiced" style={{ fontSize: 13, fontWeight: 700, marginTop: 2 }}>
                        {fmt(paymentBalance.totalInvoiced)}
                      </div>
                    </div>

                    <div style={{ background: 'hsl(var(--muted))', padding: '8px 10px', borderRadius: 6 }}>
                      <div style={{ fontSize: 10, textTransform: 'uppercase', color: 'var(--color-muted-foreground)', fontWeight: 600 }}>
                        Total Paid / Allocated
                      </div>
                      <div data-testid="supplier-total-paid" style={{ fontSize: 13, fontWeight: 700, color: '#10b981', marginTop: 2 }}>
                        {fmt(paymentBalance.totalPaid)}
                      </div>
                    </div>

                    <div style={{ background: 'hsl(var(--muted))', padding: '8px 10px', borderRadius: 6, borderLeft: paymentBalance.outstandingBalance > 0 ? '3px solid #ef4444' : '3px solid #10b981' }}>
                      <div style={{ fontSize: 10, textTransform: 'uppercase', color: 'var(--color-muted-foreground)', fontWeight: 600 }}>
                        Outstanding Balance
                      </div>
                      <div
                        data-testid="supplier-outstanding-balance"
                        style={{
                          fontSize: 14,
                          fontWeight: 800,
                          color: paymentBalance.outstandingBalance > 0 ? '#ef4444' : '#10b981',
                          marginTop: 2,
                        }}
                      >
                        {fmt(paymentBalance.outstandingBalance)}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, marginTop: 2 }}>
                    <div
                      data-testid="supplier-existing-credit"
                      style={{
                        padding: '6px 10px',
                        borderRadius: 6,
                        background: paymentBalance.existingSupplierCredit > 0 ? 'rgba(16, 185, 129, 0.08)' : 'hsl(var(--muted))',
                        border: paymentBalance.existingSupplierCredit > 0 ? '1px solid rgba(16, 185, 129, 0.25)' : '1px solid transparent',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: 11,
                      }}
                    >
                      <span style={{ color: 'var(--color-muted-foreground)' }}>Existing Supplier Credit:</span>
                      <strong style={{ color: paymentBalance.existingSupplierCredit > 0 ? '#10b981' : 'var(--color-foreground)' }}>
                        {fmt(paymentBalance.existingSupplierCredit)}
                      </strong>
                    </div>

                    <div
                      data-testid="supplier-advance-credit"
                      style={{
                        padding: '6px 10px',
                        borderRadius: 6,
                        background: paymentBalance.availableAdvanceCredit > 0 ? 'rgba(59, 130, 246, 0.08)' : 'hsl(var(--muted))',
                        border: paymentBalance.availableAdvanceCredit > 0 ? '1px solid rgba(59, 130, 246, 0.25)' : '1px solid transparent',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: 11,
                      }}
                    >
                      <span style={{ color: 'var(--color-muted-foreground)' }}>Available Advance Credit:</span>
                      <strong style={{ color: paymentBalance.availableAdvanceCredit > 0 ? '#3b82f6' : 'var(--color-foreground)' }}>
                        {fmt(paymentBalance.availableAdvanceCredit)}
                      </strong>
                    </div>
                  </div>

                  {paymentBalance.creditBalance > 0 && (
                    <div
                      data-testid="supplier-credit-balance"
                      style={{ display: 'none' }}
                    >
                      {fmt(paymentBalance.creditBalance)}
                    </div>
                  )}
                </div>
              )}

              {/* No Outstanding Invoices Alert */}
              {paymentForm.supplierId && !paymentForm.isAdvance && paymentBalance.outstandingBalance <= 0.005 && (
                <div
                  data-testid="no-outstanding-balance-banner"
                  style={{
                    padding: '8px 12px',
                    borderRadius: 6,
                    background: 'rgba(59, 130, 246, 0.1)',
                    border: '1px solid rgba(59, 130, 246, 0.3)',
                    fontSize: 12,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <AlertCircle size={15} style={{ color: '#3b82f6', flexShrink: 0 }} />
                    <span>This supplier has no outstanding invoices or pending balance (₹0.00).</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const restoreAmount = overpaymentAttempt?.attempted
                      setOverpaymentAttempt(null)
                      setPaymentForm(prev => ({
                        ...prev,
                        isAdvance: true,
                        ...(restoreAmount ? { amount: restoreAmount } : {})
                      }))
                    }}
                    style={{
                      fontSize: 11,
                      padding: '3px 8px',
                      background: 'var(--color-primary, #d97706)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: 4,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      fontWeight: 600,
                    }}
                  >
                    Switch to Advance
                  </button>
                </div>
              )}

              {/* Overpayment warning when not in advance mode */}
              {paymentForm.supplierId && !paymentForm.isAdvance && (overpaymentAttempt !== null || (paymentBalance.outstandingBalance > 0 && Number(paymentForm.amount) > paymentBalance.outstandingBalance + 0.01)) && (
                <div
                  data-testid="supplier-overpayment-warning"
                  style={{
                    padding: '8px 12px',
                    borderRadius: 6,
                    background: 'rgba(239, 68, 68, 0.1)',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    color: '#ef4444',
                    fontSize: 12,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <span>
                    Payment ({fmt(overpaymentAttempt ? overpaymentAttempt.attempted : paymentForm.amount)}) exceeds outstanding ({fmt(paymentBalance.outstandingBalance)}).
                    {overpaymentAttempt && ` Restricted to ${fmt(overpaymentAttempt.max)}.`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const restoreAmount = overpaymentAttempt?.attempted || paymentForm.amount
                      setOverpaymentAttempt(null)
                      setPaymentForm(prev => ({ ...prev, isAdvance: true, amount: restoreAmount }))
                    }}
                    style={{ fontSize: 10.5, padding: '2px 8px', background: 'transparent', border: '1px solid #ef4444', color: '#ef4444', borderRadius: 4, cursor: 'pointer', whiteSpace: 'nowrap' }}
                  >
                    Record as Advance
                  </button>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>Amount Paid (₹) *</label>
                    {!paymentForm.isAdvance && paymentBalance.outstandingBalance > 0 && (
                      <button
                        type="button"
                        data-testid="pay-full-balance-btn"
                        onClick={() => {
                          setOverpaymentAttempt(null)
                          setPaymentForm(prev => ({ ...prev, amount: paymentBalance.outstandingBalance }))
                        }}
                        style={{ background: 'none', border: 'none', color: 'var(--color-primary, #d97706)', fontSize: 11, fontWeight: 600, cursor: 'pointer', padding: 0 }}
                      >
                        Pay Full ({fmt(paymentBalance.outstandingBalance)})
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={!paymentForm.isAdvance ? Math.max(0, paymentBalance.outstandingBalance) : undefined}
                    required
                    data-testid="payment-amount-input"
                    value={paymentForm.amount || ''}
                    onChange={handlePaymentAmountChange}
                    placeholder="0.00"
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: 6,
                      border: `1px solid ${
                        !paymentForm.isAdvance && (overpaymentAttempt !== null || (paymentBalance.outstandingBalance > 0 && Number(paymentForm.amount) > paymentBalance.outstandingBalance + 0.01))
                          ? 'var(--color-destructive, #ef4444)'
                          : 'var(--color-border)'
                      }`,
                      background: 'hsl(var(--muted))',
                      color: 'var(--color-foreground)',
                      fontSize: 13,
                    }}
                  />
                  {!paymentForm.isAdvance && (
                    <div
                      style={{
                        fontSize: 11,
                        color: paymentBalance.outstandingBalance <= 0.005 || overpaymentAttempt !== null
                          ? 'var(--color-destructive, #ef4444)'
                          : 'var(--color-muted-foreground)',
                        marginTop: 3,
                      }}
                    >
                      {paymentBalance.outstandingBalance <= 0.005
                        ? 'No outstanding balance (enable Advance Payment to record credit)'
                        : `Max payable against invoices: ${fmt(paymentBalance.outstandingBalance)}`}
                    </div>
                  )}
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>Payment Mode</label>
                  <select
                    value={paymentForm.paymentMode}
                    onChange={(e) => setPaymentForm({ ...paymentForm, paymentMode: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                  >
                    <option value="BANK_TRANSFER">Bank Transfer (NEFT/RTGS)</option>
                    <option value="CHEQUE">Cheque</option>
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="CREDIT_CARD">Credit Card</option>
                    <option value="GOLD_METAL_SETTLEMENT">Gold Metal Settlement</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>Payment Date</label>
                  <input
                    type="date"
                    required
                    value={paymentForm.paymentDate}
                    onChange={(e) => setPaymentForm({ ...paymentForm, paymentDate: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>Reference / UTR / Cheque #</label>
                  <input
                    type="text"
                    data-testid="payment-ref-input"
                    value={paymentForm.referenceNo}
                    onChange={(e) => setPaymentForm({ ...paymentForm, referenceNo: e.target.value })}
                    placeholder="UTR-998822"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                  />
                </div>
              </div>

              {/* Advance Payment Checkbox */}
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--color-muted-foreground)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  data-testid="advance-payment-checkbox"
                  checked={paymentForm.isAdvance}
                  onChange={(e) => {
                    const isChecked = e.target.checked
                    if (isChecked) {
                      const restoreAmount = overpaymentAttempt?.attempted
                      setOverpaymentAttempt(null)
                      setPaymentForm(prev => ({
                        ...prev,
                        isAdvance: true,
                        ...(restoreAmount ? { amount: restoreAmount } : {})
                      }))
                    } else {
                      setOverpaymentAttempt(null)
                      const maxAllowed = Math.max(0, paymentBalance.outstandingBalance || 0)
                      setPaymentForm(prev => ({
                        ...prev,
                        isAdvance: false,
                        amount: Math.min(prev.amount, maxAllowed),
                      }))
                    }
                  }}
                />
                Record as Supplier Advance Payment (allows unlinked credit to supplier)
              </label>

              {paymentForm.isAdvance && (
                <div
                  data-testid="advance-payment-notice"
                  style={{
                    padding: '8px 12px',
                    borderRadius: 6,
                    background: 'rgba(16, 185, 129, 0.08)',
                    border: '1px solid rgba(16, 185, 129, 0.25)',
                    fontSize: 12,
                    color: '#10b981',
                  }}
                >
                  <strong>Supplier Advance:</strong> This payment will be credited to the supplier's ledger as an unadjusted advance deposit to offset future purchase invoices.
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>Notes</label>
                <textarea
                  rows={2}
                  value={paymentForm.notes}
                  onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                  placeholder={paymentForm.isAdvance ? "e.g. Advance payment for upcoming shipment..." : "Payment notes or remarks..."}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                />
              </div>

              {/* Bottom balance summary */}
              {paymentForm.supplierId && (
                <div style={{ background: 'hsl(var(--muted))', padding: '8px 12px', borderRadius: 6, display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span>Payment Amount: <strong>{fmt(paymentForm.amount)}</strong></span>
                  {!paymentForm.isAdvance ? (
                    <span>
                      Remaining After Payment:{' '}
                      <strong style={{ color: Math.max(0, paymentBalance.outstandingBalance - Number(paymentForm.amount || 0)) > 0 ? '#f59e0b' : '#10b981' }}>
                        {fmt(Math.max(0, paymentBalance.outstandingBalance - Number(paymentForm.amount || 0)))}
                      </strong>
                    </span>
                  ) : (
                    <span style={{ color: '#10b981' }}>
                      Advance Credit To Record: <strong>{fmt(paymentForm.amount)}</strong>
                    </span>
                  )}
                </div>
              )}

            </form>

            {/* Modal Fixed Footer */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                alignItems: 'center',
                gap: 10,
                padding: '14px 22px',
                borderTop: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                flexShrink: 0,
              }}
            >
              <button
                type="button"
                onClick={() => setIsPaymentModalOpen(false)}
                style={{
                  padding: '8px 16px',
                  background: 'none',
                  border: '1px solid var(--color-border)',
                  borderRadius: 6,
                  color: 'var(--color-foreground)',
                  cursor: 'pointer',
                  fontSize: 13,
                  fontWeight: 500,
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="supplier-payment-form"
                data-testid="post-payment-submit-btn"
                disabled={
                  isSubmittingPayment ||
                  (!paymentForm.isAdvance &&
                    (paymentBalance.outstandingBalance <= 0.005 ||
                     overpaymentAttempt !== null ||
                     Number(paymentForm.amount) > paymentBalance.outstandingBalance + 0.01 ||
                     Number(paymentForm.amount) <= 0))
                }
                style={{
                  padding: '8px 20px',
                  background: (!paymentForm.isAdvance && (paymentBalance.outstandingBalance <= 0.005 || overpaymentAttempt !== null || Number(paymentForm.amount) > paymentBalance.outstandingBalance + 0.01 || Number(paymentForm.amount) <= 0))
                    ? 'var(--color-muted-foreground)'
                    : 'var(--color-primary, #d97706)',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 6,
                  fontWeight: 600,
                  cursor: (!paymentForm.isAdvance && (paymentBalance.outstandingBalance <= 0.005 || overpaymentAttempt !== null || Number(paymentForm.amount) > paymentBalance.outstandingBalance + 0.01 || Number(paymentForm.amount) <= 0)) || isSubmittingPayment
                    ? 'not-allowed'
                    : 'pointer',
                  fontSize: 13,
                  opacity: (!paymentForm.isAdvance && (paymentBalance.outstandingBalance <= 0.005 || overpaymentAttempt !== null || Number(paymentForm.amount) > paymentBalance.outstandingBalance + 0.01 || Number(paymentForm.amount) <= 0)) || isSubmittingPayment
                    ? 0.5
                    : 1,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                {isSubmittingPayment ? 'Posting Payment...' : 'Post Payment'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL: ADD / EDIT VENDOR RATE CONTRACT ───────────────────────────── */}
      {isContractModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsContractModalOpen(false)
          }}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 10, width: '100%', maxWidth: 640, maxHeight: '90vh', overflowY: 'auto', padding: 24 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
              <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                {editingContract ? 'Edit Vendor Rate Contract' : 'New Vendor Rate Contract'}
              </h2>
              <button onClick={() => setIsContractModalOpen(false)} style={{ background: 'none', border: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveContract} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>Supplier *</label>
                  <select
                    required
                    value={contractForm.supplierId}
                    onChange={(e) => setContractForm({ ...contractForm, supplierId: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                  >
                    <option value="">Select Supplier</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>{s.name} ({s.supplierType})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>Agreement Title *</label>
                  <input
                    type="text"
                    required
                    value={contractForm.title}
                    onChange={(e) => setContractForm({ ...contractForm, title: e.target.value })}
                    placeholder="e.g. 24K Bullion Fixing Agreement"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>Metal Type *</label>
                  <select
                    value={contractForm.metalType}
                    onChange={(e) => handleContractMetalChange(e.target.value as any)}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                  >
                    <option value="GOLD">Gold</option>
                    <option value="SILVER">Silver</option>
                    <option value="PLATINUM">Platinum</option>
                    <option value="DIAMOND">Diamond</option>
                    <option value="ALL">All Categories</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>Purity / Grade</label>
                  {!isCustomPurity ? (
                    <select
                      value={
                        (CONTRACT_PURITIES_BY_METAL[contractForm.metalType] || CONTRACT_PURITIES_BY_METAL.GOLD).includes(contractForm.purity)
                          ? contractForm.purity
                          : (contractForm.purity ? '__CUSTOM__' : (DEFAULT_PURITY_BY_METAL[contractForm.metalType] || '24K (999)'))
                      }
                      onChange={(e) => {
                        if (e.target.value === '__CUSTOM__') {
                          setIsCustomPurity(true)
                          setContractForm((prev) => ({ ...prev, purity: '' }))
                        } else {
                          setContractForm((prev) => ({ ...prev, purity: e.target.value }))
                        }
                      }}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                    >
                      {(CONTRACT_PURITIES_BY_METAL[contractForm.metalType] || CONTRACT_PURITIES_BY_METAL.GOLD).map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                      <option value="__CUSTOM__">Other / Custom Grade...</option>
                    </select>
                  ) : (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        type="text"
                        autoFocus
                        value={contractForm.purity}
                        onChange={(e) => setContractForm((prev) => ({ ...prev, purity: e.target.value }))}
                        placeholder="e.g. 23K or Custom Grade"
                        style={{ flex: 1, padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setIsCustomPurity(false)
                          setContractForm((prev) => ({ ...prev, purity: DEFAULT_PURITY_BY_METAL[prev.metalType] || '24K (999)' }))
                        }}
                        style={{ padding: '0 8px', fontSize: 11, borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--secondary))', color: 'var(--color-muted-foreground)', cursor: 'pointer' }}
                        title="Back to standard purities list"
                      >
                        Reset
                      </button>
                    </div>
                  )}
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>Rate Mechanism</label>
                  <select
                    value={contractForm.rateType}
                    onChange={(e) => setContractForm({ ...contractForm, rateType: e.target.value as any })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                  >
                    <option value="FIXED_RATE">Fixed Rate (₹/g or total)</option>
                    <option value="PREMIUM_OVER_SPOT">Premium Over Spot (₹/g)</option>
                    <option value="MC_DISCOUNT_PERCENT">Making Charge Discount (%)</option>
                    <option value="FIXED_MC_PER_GRAM">Fixed MC per Gram (₹/g)</option>
                    <option value="CUSTOM">Custom Sourcing Contract</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>Base Rate / Value (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={contractForm.rateValue || ''}
                    onChange={(e) => setContractForm({ ...contractForm, rateValue: Number(e.target.value) })}
                    placeholder="0.00"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>Agreed MC (₹/g)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={contractForm.mcPerGram || ''}
                    onChange={(e) => setContractForm({ ...contractForm, mcPerGram: Number(e.target.value) })}
                    placeholder="0.00"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>Agreed Wastage (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="99.99"
                    value={contractForm.wastagePercent || ''}
                    onChange={handleWastageChange}
                    placeholder="e.g. 2.5"
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                  />
                  <div style={{ fontSize: 11, color: (contractForm.wastagePercent && Number(contractForm.wastagePercent) >= 99.99) ? 'var(--color-destructive)' : 'var(--color-muted-foreground)', marginTop: 3 }}>
                    Must be &lt; 100% (0 – 99.99%)
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>Start Date *</label>
                  <input
                    type="date"
                    required
                    value={contractForm.startDate}
                    onChange={(e) => setContractForm({ ...contractForm, startDate: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>End Date *</label>
                  <input
                    type="date"
                    required
                    value={contractForm.endDate}
                    onChange={(e) => setContractForm({ ...contractForm, endDate: e.target.value })}
                    style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>Terms & Conditions</label>
                <textarea
                  rows={2}
                  value={contractForm.terms}
                  onChange={(e) => setContractForm({ ...contractForm, terms: e.target.value })}
                  placeholder="Special pricing terms, delivery SLAs, penalty clauses..."
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)', fontSize: 13 }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
                <button
                  type="button"
                  onClick={() => setIsContractModalOpen(false)}
                  style={{ padding: '8px 16px', background: 'none', border: '1px solid var(--color-border)', borderRadius: 6, color: 'var(--color-foreground)', cursor: 'pointer', fontSize: 13 }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{ padding: '8px 20px', background: 'var(--color-primary, #d97706)', color: '#fff', border: 'none', borderRadius: 6, fontWeight: 600, cursor: 'pointer', fontSize: 13 }}
                >
                  {editingContract ? 'Update Contract' : 'Create Contract'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
