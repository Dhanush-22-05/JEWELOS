import { useState, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Wallet,
  Search,
  Plus,
  RotateCcw,
  Printer,
  X,
  CreditCard,
  Building,
  User,
  FileText,
  AlertCircle,
  Receipt,
  Edit2,
  Sparkles,
  Layers,
  ArrowRight,
  Package,
  CheckCircle2,
  Gem,
  Coins,
  Trash2
} from 'lucide-react'
import { toast } from 'sonner'
import {
  useCustomerAdvances,
  useCreateCustomerAdvance,
  useUpdateCustomerAdvance,
  useApplyCustomerAdvance,
  useDeleteCustomerAdvance,
  useInvoices
} from '@/api/salesApi'
import type {
  CustomerAdvance,
  CustomerAdvanceCategory,
  CreateCustomerAdvanceInput,
  UpdateCustomerAdvanceInput,
  ApplyCustomerAdvanceInput,
  SalesInvoice
} from '@/api/salesApi'
import { useCustomers, useCreateCustomer, formatCustomerName, type Customer } from '@/api/customerApi'
import { useProducts, type Product } from '@/api/productApi'
import { CustomerForm } from '@/components/CustomerForm'
import { useAuth, useHasPermission } from '@/store/AuthContext'
import { LoadingState } from '@/components/ui/states/LoadingState'
import { EmptyState } from '@/components/ui/states/EmptyState'
import { ErrorState } from '@/components/ui/states/ErrorState'
import { downloadCSV, sanitizeCSVValue } from '@/utils/csvExport'

// Number to Indian Rupees words converter
function numberToWords(n: number): string {
  const num = Math.round(n)
  if (num === 0) return 'Zero Rupees Only'
  
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']
  
  function convertLessThanOneThousand(n: number): string {
    if (n === 0) return ''
    if (n < 20) return a[n] + ' '
    if (n < 100) return b[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + a[n % 10] : '') + ' '
    return a[Math.floor(n / 100)] + ' Hundred ' + (n % 100 !== 0 ? 'and ' + convertLessThanOneThousand(n % 100) : '')
  }
  
  let result = ''
  let crore = Math.floor(num / 10000000)
  let lakh = Math.floor((num % 10000000) / 100000)
  let thousand = Math.floor((num % 100000) / 1000)
  let remainder = num % 1000

  if (crore > 0) result += convertLessThanOneThousand(crore) + 'Crore '
  if (lakh > 0) result += convertLessThanOneThousand(lakh) + 'Lakh '
  if (thousand > 0) result += convertLessThanOneThousand(thousand) + 'Thousand '
  if (remainder > 0) result += convertLessThanOneThousand(remainder)

  return 'Rupees ' + result.trim() + ' Only'
}

export const MATERIAL_CATEGORIES: { id: CustomerAdvanceCategory; label: string; color: string; bg: string; border: string }[] = [
  { id: 'GOLD', label: 'Gold', color: '#b45309', bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.3)' },
  { id: 'SILVER', label: 'Silver', color: '#475569', bg: 'rgba(100, 116, 139, 0.12)', border: 'rgba(100, 116, 139, 0.3)' },
  { id: 'PLATINUM', label: 'Platinum', color: '#4338ca', bg: 'rgba(99, 102, 241, 0.12)', border: 'rgba(99, 102, 241, 0.3)' },
  { id: 'DIAMOND', label: 'Diamond', color: '#0e7490', bg: 'rgba(6, 182, 212, 0.12)', border: 'rgba(6, 182, 212, 0.3)' },
  { id: 'OTHER', label: 'Other', color: '#7e22ce', bg: 'rgba(168, 85, 247, 0.12)', border: 'rgba(168, 85, 247, 0.3)' },
  { id: 'NOT_SPECIFIED', label: 'Not Specified', color: '#64748b', bg: 'rgba(148, 163, 184, 0.12)', border: 'rgba(148, 163, 184, 0.3)' },
]

export function getCategoryBadge(category?: string | null) {
  const cat = (category || 'NOT_SPECIFIED').toUpperCase() as CustomerAdvanceCategory
  const found = MATERIAL_CATEGORIES.find(m => m.id === cat) || MATERIAL_CATEGORIES[5]
  return found
}

export function getProductMaterialCategory(product: {
  metalType?: string | null
  productType?: string | null
  metal?: string | null
  category?: string | { name?: string | null } | null
} | null | undefined): CustomerAdvanceCategory {
  if (!product) return 'NOT_SPECIFIED'

  const metalType = (product.metalType || '').trim().toUpperCase()
  const productType = (product.productType || '').trim().toUpperCase()
  const metal = (product.metal || '').trim().toUpperCase()
  const categoryName = (typeof product.category === 'string' ? product.category : product.category?.name || '').trim().toUpperCase()

  // 1. Diamond Check
  if (
    metalType === 'DIAMOND' ||
    productType === 'DIAMOND' ||
    metal === 'DIAMOND' ||
    categoryName === 'DIAMOND' ||
    categoryName === 'DIAMONDS'
  ) {
    return 'DIAMOND'
  }

  // 2. Platinum Check
  if (
    metalType === 'PLATINUM' ||
    productType === 'PLATINUM' ||
    metal === 'PLATINUM' ||
    categoryName === 'PLATINUM'
  ) {
    return 'PLATINUM'
  }

  // 3. Silver Check
  if (
    metalType === 'SILVER' ||
    productType === 'SILVER_BULLION' ||
    metal === 'SILVER' ||
    categoryName === 'SILVER'
  ) {
    return 'SILVER'
  }

  // 4. Gold Check
  if (
    metalType === 'GOLD' ||
    productType === 'GOLD_BULLION' ||
    metal === 'GOLD' ||
    categoryName === 'GOLD'
  ) {
    return 'GOLD'
  }

  // 5. Other Check
  if (
    metalType === 'OTHER' ||
    ['GEMSTONE', 'RAW_MATERIAL', 'CONSUMABLE'].includes(productType) ||
    metal === 'OTHER' ||
    categoryName === 'OTHERS' ||
    categoryName === 'OTHER'
  ) {
    return 'OTHER'
  }

  return 'OTHER'
}

export function CustomerAdvance() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const canViewSales = useHasPermission('sales:view')
  const hasSalesCreatePermission = useHasPermission('sales:create')
  const hasWritePermission = useHasPermission('WRITE')
  const isPrivilegedRole = Boolean(user?.isOrgAdmin || user?.role === 'OWNER' || user?.role === 'ADMIN')
  const canCreateSales = hasSalesCreatePermission || hasWritePermission || isPrivilegedRole

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'CONVERTED' | 'REFUNDED' | 'PENDING'>('ALL')
  const [paymentModeFilter, setPaymentModeFilter] = useState<string>('ALL')
  const [dateFilter, setDateFilter] = useState<'ALL' | 'TODAY' | 'THIS_WEEK' | 'THIS_MONTH' | 'LAST_MONTH' | 'CUSTOM'>('ALL')
  const [customStartDate, setCustomStartDate] = useState<string>('')
  const [customEndDate, setCustomEndDate] = useState<string>('')

  // Modals
  const [showRecordModal, setShowRecordModal] = useState(false)
  const [showCustomerFormModal, setShowCustomerFormModal] = useState(false)
  const [selectedAdvanceForPrint, setSelectedAdvanceForPrint] = useState<CustomerAdvance | null>(null)
  const [selectedAdvanceForEdit, setSelectedAdvanceForEdit] = useState<CustomerAdvance | null>(null)
  const [selectedAdvanceForApply, setSelectedAdvanceForApply] = useState<CustomerAdvance | null>(null)

  // API Data
  const { data: rawAdvances, isLoading, isError, error: advancesError, refetch } = useCustomerAdvances()
  const { data: rawCustomers } = useCustomers()
  const { data: rawProducts } = useProducts({ limit: 500 })
  const { data: rawInvoices } = useInvoices()

  const advances = useMemo<CustomerAdvance[]>(() => {
    if (Array.isArray(rawAdvances)) return rawAdvances
    const nested = (rawAdvances as any)?.data
    return Array.isArray(nested) ? nested : []
  }, [rawAdvances])

  const customers = useMemo<Customer[]>(() => {
    if (Array.isArray(rawCustomers)) return rawCustomers
    const nested = (rawCustomers as any)?.data ?? (rawCustomers as any)?.items
    return Array.isArray(nested) ? nested : []
  }, [rawCustomers])

  const products = useMemo<Product[]>(() => {
    if (Array.isArray(rawProducts)) return rawProducts
    if (rawProducts && Array.isArray(rawProducts.items)) return rawProducts.items
    const nested = (rawProducts as any)?.data
    return Array.isArray(nested) ? nested : []
  }, [rawProducts])

  const allInvoices = useMemo<SalesInvoice[]>(() => {
    if (Array.isArray(rawInvoices)) return rawInvoices
    const nested = (rawInvoices as any)?.data ?? (rawInvoices as any)?.items
    return Array.isArray(nested) ? nested : []
  }, [rawInvoices])

  const createAdvanceMutation = useCreateCustomerAdvance()
  const updateAdvanceMutation = useUpdateCustomerAdvance()
  const applyAdvanceMutation = useApplyCustomerAdvance()
  const deleteAdvanceMutation = useDeleteCustomerAdvance()
  const createCustomerMutation = useCreateCustomer()

  // Form State: Record Advance
  const [formCustomerId, setFormCustomerId] = useState('')
  const [formCustomerSearch, setFormCustomerSearch] = useState('')
  const [formAdvanceDate, setFormAdvanceDate] = useState<string>(() => new Date().toISOString().slice(0, 10))
  const [formCategory, setFormCategory] = useState<CustomerAdvanceCategory>('NOT_SPECIFIED')
  const [formProductId, setFormProductId] = useState<string>('')
  const [formProductSearch, setFormProductSearch] = useState<string>('')
  const [formItemDescription, setFormItemDescription] = useState<string>('')
  const [formAmount, setFormAmount] = useState<string>('')
  const [formPaymentMode, setFormPaymentMode] = useState<'CASH' | 'CARD' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE'>('CASH')
  const [formReferenceNo, setFormReferenceNo] = useState('')
  const [formNotes, setFormNotes] = useState('')
  const [formCustomerDropdownOpen, setFormCustomerDropdownOpen] = useState(false)
  const [formProductDropdownOpen, setFormProductDropdownOpen] = useState(false)

  // Edit Modal State
  const [editCategory, setEditCategory] = useState<CustomerAdvanceCategory>('NOT_SPECIFIED')
  const [editProductId, setEditProductId] = useState<string>('')
  const [editProductSearch, setEditProductSearch] = useState<string>('')
  const [editItemDescription, setEditItemDescription] = useState<string>('')
  const [editNotes, setEditNotes] = useState<string>('')
  const [editProductDropdownOpen, setEditProductDropdownOpen] = useState(false)

  // Apply Modal State
  const [applyInvoiceId, setApplyInvoiceId] = useState<string>('')
  const [applyAmount, setApplyAmount] = useState<string>('')

  const printReceiptRef = useRef<HTMLDivElement>(null)

  // Selected customer object for the form
  const selectedCustomer = useMemo(() => {
    return customers.find(c => c.id === formCustomerId) || null
  }, [customers, formCustomerId])

  // Selected product object for the form
  const selectedProduct = useMemo(() => {
    return products.find(p => p.id === formProductId) || null
  }, [products, formProductId])

  // Selected product for edit modal
  const editSelectedProduct = useMemo(() => {
    return products.find(p => p.id === editProductId) || null
  }, [products, editProductId])

  // Check product category mismatch
  const formProductMismatch = useMemo(() => {
    if (!formProductId || !selectedProduct) return false
    return formCategory === 'NOT_SPECIFIED' || getProductMaterialCategory(selectedProduct) !== formCategory
  }, [formProductId, selectedProduct, formCategory])

  const editProductMismatch = useMemo(() => {
    if (!editProductId || !editSelectedProduct) return false
    return editCategory === 'NOT_SPECIFIED' || getProductMaterialCategory(editSelectedProduct) !== editCategory
  }, [editProductId, editSelectedProduct, editCategory])

  // Filtered customers for autocomplete
  const filteredCustomerOptions = useMemo(() => {
    if (!formCustomerSearch.trim()) return customers.slice(0, 10)
    const q = formCustomerSearch.toLowerCase().trim()
    return customers.filter(c =>
      `${c.firstName || ''} ${c.lastName || ''}`.toLowerCase().includes(q) ||
      (c.mobile || '').includes(q) ||
      (c.id || '').toLowerCase().includes(q)
    ).slice(0, 15)
  }, [customers, formCustomerSearch])

  // Filtered products for autocomplete (Record Form) - restricted to formCategory
  const filteredProductOptions = useMemo(() => {
    if (formCategory === 'NOT_SPECIFIED') return []
    const categoryProducts = products.filter(p => getProductMaterialCategory(p) === formCategory)
    if (!formProductSearch.trim()) return categoryProducts.slice(0, 10)
    const q = formProductSearch.toLowerCase().trim()
    return categoryProducts.filter(p =>
      (p.sku && p.sku.toLowerCase().includes(q)) ||
      (p.name && p.name.toLowerCase().includes(q)) ||
      (p.metalType && p.metalType.toLowerCase().includes(q))
    ).slice(0, 15)
  }, [products, formCategory, formProductSearch])

  // Filtered products for autocomplete (Edit Form) - restricted to editCategory
  const editFilteredProductOptions = useMemo(() => {
    if (editCategory === 'NOT_SPECIFIED') return []
    const categoryProducts = products.filter(p => getProductMaterialCategory(p) === editCategory)
    if (!editProductSearch.trim()) return categoryProducts.slice(0, 10)
    const q = editProductSearch.toLowerCase().trim()
    return categoryProducts.filter(p =>
      (p.sku && p.sku.toLowerCase().includes(q)) ||
      (p.name && p.name.toLowerCase().includes(q)) ||
      (p.metalType && p.metalType.toLowerCase().includes(q))
    ).slice(0, 15)
  }, [products, editCategory, editProductSearch])

  // Eligible invoices for Apply Modal (same customer, posted/partially paid, positive balance)
  const eligibleCustomerInvoices = useMemo(() => {
    if (!selectedAdvanceForApply) return []
    const custId = selectedAdvanceForApply.customerId
    return allInvoices.filter(inv => {
      if (inv.customerId !== custId) return false
      const st = (inv.status || '').toUpperCase()
      if (st === 'CANCELLED' || st === 'RETURNED' || st === 'PAID') return false
      const bal = Number(inv.balanceAmount)
      return bal > 0
    })
  }, [allInvoices, selectedAdvanceForApply])

  // KPI Calculations
  const stats = useMemo(() => {
    let totalCount = advances.length
    let totalAmount = 0
    let activeAmount = 0
    let activeCount = 0
    let adjustedAmount = 0
    let adjustedCount = 0
    let refundedAmount = 0
    let refundedCount = 0

    advances.forEach(a => {
      const amt = Number(a.amount) || 0
      const adj = Number(a.adjustedAmount) || 0
      totalAmount += amt
      adjustedAmount += adj
      const unadjusted = Math.max(0, amt - adj)

      const st = (a.status || 'FULLY_PAID').toUpperCase()
      if (st === 'REFUNDED' || st === 'CANCELLED') {
        refundedAmount += amt
        refundedCount++
      } else if (st === 'CONVERTED' || unadjusted === 0) {
        adjustedCount++
      } else {
        activeAmount += unadjusted
        activeCount++
      }
    })

    return {
      totalCount,
      totalAmount,
      activeCount,
      activeAmount,
      adjustedCount,
      adjustedAmount,
      refundedCount,
      refundedAmount,
    }
  }, [advances])

  // Filtered Advances List
  const filteredAdvances = useMemo(() => {
    return advances.filter(adv => {
      // Category filter
      if (categoryFilter !== 'ALL') {
        const cat = (adv.category || 'NOT_SPECIFIED').toUpperCase()
        if (cat !== categoryFilter) return false
      }

      // Status filter
      const st = (adv.status || 'FULLY_PAID').toUpperCase()
      const totalAmt = Number(adv.amount) || 0
      const adjAmt = Number(adv.adjustedAmount) || 0
      const unadjusted = Math.max(0, totalAmt - adjAmt)

      if (statusFilter === 'ACTIVE') {
        if (st === 'REFUNDED' || st === 'CANCELLED' || st === 'CONVERTED' || unadjusted <= 0) return false
      } else if (statusFilter === 'CONVERTED') {
        if (st !== 'CONVERTED' && adjAmt <= 0) return false
      } else if (statusFilter === 'REFUNDED') {
        if (st !== 'REFUNDED' && st !== 'CANCELLED') return false
      } else if (statusFilter === 'PENDING') {
        if (st !== 'PENDING') return false
      }

      // Payment Mode filter
      if (paymentModeFilter !== 'ALL' && adv.paymentMode !== paymentModeFilter) {
        return false
      }

      // Date Range filter
      if (dateFilter !== 'ALL') {
        const rawDate = adv.advanceDate || adv.createdAt
        if (!rawDate) return false
        const itemDateStr = new Date(rawDate).toISOString().slice(0, 10)
        const now = new Date()
        const todayStr = now.toISOString().slice(0, 10)

        if (dateFilter === 'TODAY') {
          if (itemDateStr !== todayStr) return false
        } else if (dateFilter === 'THIS_WEEK') {
          const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
          if (itemDateStr < weekAgo || itemDateStr > todayStr) return false
        } else if (dateFilter === 'THIS_MONTH') {
          const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10)
          if (itemDateStr < firstDayOfMonth || itemDateStr > todayStr) return false
        } else if (dateFilter === 'LAST_MONTH') {
          const firstDayLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString().slice(0, 10)
          const lastDayLastMonth = new Date(now.getFullYear(), now.getMonth(), 0).toISOString().slice(0, 10)
          if (itemDateStr < firstDayLastMonth || itemDateStr > lastDayLastMonth) return false
        } else if (dateFilter === 'CUSTOM') {
          if (customStartDate && itemDateStr < customStartDate) return false
          if (customEndDate && itemDateStr > customEndDate) return false
        }
      }

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        const advNum = (adv.advanceNumber || '').toLowerCase()
        const custName = adv.customer ? `${adv.customer.firstName} ${adv.customer.lastName || ''}`.toLowerCase() : ''
        const custMobile = adv.customer?.mobile || ''
        const refNo = (adv.referenceNo || '').toLowerCase()
        const notes = (adv.notes || '').toLowerCase()
        const category = (adv.category || '').toLowerCase()
        const prodSku = adv.product?.sku?.toLowerCase() || ''
        const prodName = adv.product?.name?.toLowerCase() || ''
        const itemDesc = (adv.itemDescription || '').toLowerCase()

        if (
          !advNum.includes(q) &&
          !custName.includes(q) &&
          !custMobile.includes(q) &&
          !refNo.includes(q) &&
          !notes.includes(q) &&
          !category.includes(q) &&
          !prodSku.includes(q) &&
          !prodName.includes(q) &&
          !itemDesc.includes(q)
        ) {
          return false
        }
      }

      return true
    })
  }, [advances, categoryFilter, statusFilter, paymentModeFilter, dateFilter, customStartDate, customEndDate, searchQuery])

  // Active filter count
  const activeFiltersCount =
    (categoryFilter !== 'ALL' ? 1 : 0) +
    (statusFilter !== 'ALL' ? 1 : 0) +
    (paymentModeFilter !== 'ALL' ? 1 : 0) +
    (dateFilter !== 'ALL' ? 1 : 0)

  const handleResetFilters = () => {
    setCategoryFilter('ALL')
    setStatusFilter('ALL')
    setPaymentModeFilter('ALL')
    setDateFilter('ALL')
    setCustomStartDate('')
    setCustomEndDate('')
    setSearchQuery('')
  }

  // Category change handlers: switch category and clear incompatible product
  const handleFormCategoryChange = (newCategory: CustomerAdvanceCategory) => {
    setFormCategory(newCategory)
    if (formProductId) {
      const selected = products.find(p => p.id === formProductId)
      if (!selected || getProductMaterialCategory(selected) !== newCategory) {
        setFormProductId('')
        setFormProductSearch('')
        if (selected && formItemDescription === `${selected.sku} - ${selected.name}`) {
          setFormItemDescription('')
        }
      }
    }
    setFormProductSearch('')
    setFormProductDropdownOpen(false)
  }

  const handleEditCategoryChange = (newCategory: CustomerAdvanceCategory) => {
    setEditCategory(newCategory)
    if (editProductId) {
      const selected = products.find(p => p.id === editProductId)
      if (!selected || getProductMaterialCategory(selected) !== newCategory) {
        setEditProductId('')
        setEditProductSearch('')
        if (selected && editItemDescription === `${selected.sku} - ${selected.name}`) {
          setEditItemDescription('')
        }
      }
    }
    setEditProductSearch('')
    setEditProductDropdownOpen(false)
  }

  // Handle Product Select in Record Form
  const handleSelectProduct = (product: Product) => {
    const prodCat = getProductMaterialCategory(product)
    if (formCategory !== 'NOT_SPECIFIED' && prodCat !== formCategory) {
      toast.error(`Product ${product.sku} belongs to ${prodCat}, not ${formCategory}`)
      return
    }
    setFormProductId(product.id)
    setFormProductSearch('')
    setFormProductDropdownOpen(false)

    if (formCategory === 'NOT_SPECIFIED') {
      setFormCategory(prodCat)
    }

    // Set default item description
    if (!formItemDescription.trim()) {
      setFormItemDescription(`${product.sku} - ${product.name}`)
    }
  }

  // Handle Product Select in Edit Form
  const handleEditSelectProduct = (product: Product) => {
    const prodCat = getProductMaterialCategory(product)
    if (editCategory !== 'NOT_SPECIFIED' && prodCat !== editCategory) {
      toast.error(`Product ${product.sku} belongs to ${prodCat}, not ${editCategory}`)
      return
    }
    setEditProductId(product.id)
    setEditProductSearch('')
    setEditProductDropdownOpen(false)

    if (editCategory === 'NOT_SPECIFIED') {
      setEditCategory(prodCat)
    }

    if (!editItemDescription.trim()) {
      setEditItemDescription(`${product.sku} - ${product.name}`)
    }
  }

  // Open Edit Modal
  const handleOpenEdit = (adv: CustomerAdvance) => {
    setSelectedAdvanceForEdit(adv)
    setEditCategory((adv.category as CustomerAdvanceCategory) || 'NOT_SPECIFIED')
    setEditProductId(adv.productId || '')
    setEditProductSearch('')
    setEditItemDescription(adv.itemDescription || '')
    setEditNotes(adv.notes || '')
  }

  // Save Edit Intended Item
  const handleSaveEdit = async () => {
    if (!selectedAdvanceForEdit) return
    if (editProductId) {
      const linkedProd = products.find(p => p.id === editProductId)
      if (editCategory === 'NOT_SPECIFIED') {
        toast.error('Please specify a material category before saving a linked product.')
        return
      }
      if (linkedProd && getProductMaterialCategory(linkedProd) !== editCategory) {
        toast.error(`Cannot save: Product '${linkedProd.sku}' does not match the material category '${editCategory}'. Please resolve the mismatch.`)
        return
      }
    }
    try {
      const payload: UpdateCustomerAdvanceInput = {
        category: editCategory,
        productId: editProductId || null,
        itemDescription: editItemDescription.trim() || null,
        notes: editNotes.trim() || undefined,
      }
      await updateAdvanceMutation.mutateAsync({ id: selectedAdvanceForEdit.id, data: payload })
      toast.success('Intended item and material category updated successfully!')
      setSelectedAdvanceForEdit(null)
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update advance intended item')
    }
  }

  // Open Apply to Invoice Modal
  const handleOpenApply = (adv: CustomerAdvance) => {
    setSelectedAdvanceForApply(adv)
    setApplyInvoiceId('')
    const totalAmt = Number(adv.amount) || 0
    const adjAmt = Number(adv.adjustedAmount) || 0
    const remaining = Math.max(0, totalAmt - adjAmt)
    setApplyAmount(String(remaining))
  }

  // Apply to Invoice Submit
  const handleSaveApply = async () => {
    if (!selectedAdvanceForApply) return
    if (!applyInvoiceId) {
      toast.error('Please select an eligible sales invoice')
      return
    }
    const amt = parseFloat(applyAmount)
    if (isNaN(amt) || amt <= 0) {
      toast.error('Please enter a valid application amount greater than ₹0')
      return
    }

    const totalAdv = Number(selectedAdvanceForApply.amount) || 0
    const adjustedAdv = Number(selectedAdvanceForApply.adjustedAmount) || 0
    const remainingAdv = Math.max(0, Math.round((totalAdv - adjustedAdv) * 100) / 100)
    if (amt > remainingAdv) {
      toast.error(`Adjustment amount cannot exceed remaining advance balance (${fmt(remainingAdv)})`)
      return
    }

    const selectedInv = eligibleCustomerInvoices.find(inv => inv.id === applyInvoiceId)
    if (selectedInv) {
      const invBal = Math.round((Number(selectedInv.balanceAmount) || 0) * 100) / 100
      if (amt > invBal) {
        toast.error(`Adjustment amount cannot exceed invoice balance (${fmt(invBal)})`)
        return
      }
    }

    try {
      const payload: ApplyCustomerAdvanceInput = {
        invoiceId: applyInvoiceId,
        amount: amt,
      }
      const res = await applyAdvanceMutation.mutateAsync({
        id: selectedAdvanceForApply.id,
        data: payload,
      })
      toast.success(`Advance successfully adjusted against Invoice ${res.invoiceNumber}!`)
      setSelectedAdvanceForApply(null)
    } catch (err: any) {
      toast.error(err?.message || 'Failed to apply advance to sales invoice')
    }
  }

  // Cancel / Reverse an unadjusted Customer Advance
  const handleCancelAdvance = async (adv: CustomerAdvance) => {
    const confirmed = window.confirm(
      `Cancel advance ${adv.advanceNumber} (${fmt(Number(adv.amount || 0))})? This will reverse its accounting and customer ledger entries.`
    )
    if (!confirmed) return
    try {
      await deleteAdvanceMutation.mutateAsync(adv.id)
      toast.success(`Advance ${adv.advanceNumber} cancelled and reversed successfully.`)
    } catch (err: any) {
      toast.error(err?.message || 'Failed to cancel customer advance')
    }
  }

  // Handle Save Advance
  const handleSaveAdvance = async () => {
    if (!formCustomerId) {
      toast.error('Please select a customer')
      return
    }
    const amt = parseFloat(formAmount)
    if (isNaN(amt) || amt <= 0) {
      toast.error('Please enter a valid advance amount greater than ₹0')
      return
    }

    if (formProductId) {
      const linkedProd = products.find(p => p.id === formProductId)
      if (formCategory === 'NOT_SPECIFIED') {
        toast.error('Please specify a material category before saving a linked product.')
        return
      }
      if (linkedProd && getProductMaterialCategory(linkedProd) !== formCategory) {
        toast.error(`Cannot save: Product '${linkedProd.sku}' does not match the material category '${formCategory}'.`)
        return
      }
    }

    try {
      const payload: CreateCustomerAdvanceInput = {
        customerId: formCustomerId,
        amount: amt,
        advanceDate: formAdvanceDate || undefined,
        category: formCategory,
        productId: formProductId || undefined,
        itemDescription: formItemDescription.trim() || undefined,
        paymentMode: formPaymentMode,
        referenceNo: formReferenceNo.trim() || undefined,
        notes: formNotes.trim() || undefined,
      }

      const created = await createAdvanceMutation.mutateAsync(payload)
      toast.success(`Advance ${created.advanceNumber || 'receipt'} recorded successfully!`)
      setShowRecordModal(false)

      // Reset form
      setFormCustomerId('')
      setFormCustomerSearch('')
      setFormAdvanceDate(new Date().toISOString().slice(0, 10))
      setFormCategory('NOT_SPECIFIED')
      setFormProductId('')
      setFormProductSearch('')
      setFormItemDescription('')
      setFormAmount('')
      setFormPaymentMode('CASH')
      setFormReferenceNo('')
      setFormNotes('')

      // Offer print
      setSelectedAdvanceForPrint(created)
    } catch (err: any) {
      toast.error(err?.message || 'Failed to record customer advance')
    }
  }

  // Export advances to CSV
  const handleExportCSV = () => {
    if (filteredAdvances.length === 0) {
      toast.error('No advances available to export')
      return
    }

    const headers = [
      'Advance No',
      'Date',
      'Customer Name',
      'Mobile',
      'Material / Category',
      'Product SKU',
      'Product Name',
      'Item Description',
      'Advance Amount (INR)',
      'Adjusted Amount (INR)',
      'Remaining Balance (INR)',
      'Payment Mode',
      'Reference No',
      'Status',
      'Linked Invoice',
      'Notes'
    ]
    const headerLine = headers.map(h => sanitizeCSVValue(h)).join(',')

    const rows = filteredAdvances.map(a => {
      const custName = a.customer ? `${a.customer.firstName} ${a.customer.lastName || ''}`.trim() : 'Customer'
      const mobile = a.customer?.mobile ? `'${a.customer.mobile}` : ''
      const date = a.advanceDate || a.createdAt ? new Date(a.advanceDate || a.createdAt).toISOString().slice(0, 10) : ''
      const total = Number(a.amount || 0)
      const adjusted = Number(a.adjustedAmount || 0)
      const balance = Math.max(0, total - adjusted)
      const catBadge = getCategoryBadge(a.category)
      const prodSku = a.product?.sku || ''
      const prodName = a.product?.name || ''
      const invNum = a.invoice?.invoiceNumber || ''

      return [
        sanitizeCSVValue(a.advanceNumber),
        sanitizeCSVValue(date),
        sanitizeCSVValue(custName),
        sanitizeCSVValue(mobile),
        sanitizeCSVValue(catBadge.label),
        sanitizeCSVValue(prodSku),
        sanitizeCSVValue(prodName),
        sanitizeCSVValue(a.itemDescription || ''),
        total.toFixed(2),
        adjusted.toFixed(2),
        balance.toFixed(2),
        sanitizeCSVValue(a.paymentMode),
        sanitizeCSVValue(a.referenceNo || ''),
        sanitizeCSVValue(a.status || 'ACTIVE'),
        sanitizeCSVValue(invNum),
        sanitizeCSVValue(a.notes || ''),
      ].join(',')
    })

    const csvContent = [headerLine, ...rows].join('\r\n')
    const filename = `JewelOS_Customer_Advances_${new Date().toISOString().slice(0, 10)}.csv`
    downloadCSV(csvContent, filename)
    toast.success(`Exported ${filteredAdvances.length} advance records to CSV`)
  }

  // Print voucher
  const handlePrintVoucher = () => {
    window.print()
  }

  const fmt = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN')

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Page Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
              Customer Advances
            </h1>
            <span style={{
              fontSize: 11,
              fontWeight: 600,
              padding: '2px 8px',
              borderRadius: 12,
              background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)',
              color: 'hsl(var(--primary))',
              border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)'
            }}>
              Material & Product Linked
            </span>
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--color-muted-foreground)', margin: '3px 0 0' }}>
            Record customer advance deposits with intended jewellery material & catalogue products, issue vouchers, and apply to sales invoices
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            onClick={handleExportCSV}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: 6 }}
          >
            <span>Export CSV</span>
          </button>

          {canCreateSales && (
            <button
              onClick={() => setShowRecordModal(true)}
              className="btn btn-primary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <Plus size={14} />
              <span>Record Advance</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: 14
      }}>
        {/* Total Advances */}
        <div style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 8,
          padding: '14px 16px',
          boxShadow: 'var(--shadow-sm)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)', fontWeight: 500 }}>
              Total Advances Received
            </span>
            <div style={{
              width: 28,
              height: 28,
              borderRadius: 6,
              background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)',
              color: 'hsl(var(--primary))',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Wallet size={15} />
            </div>
          </div>
          <div style={{ fontSize: 22, fontWeight: 700, margin: '6px 0 2px', color: 'var(--color-foreground)' }}>
            {fmt(stats.totalAmount)}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
            {stats.totalCount} total receipts issued
          </div>
        </div>

        {/* Active Unadjusted */}
        <div style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 8,
          padding: '14px 16px',
          boxShadow: 'var(--shadow-sm)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)', fontWeight: 500 }}>
              Active (Unadjusted)
            </span>
            <div style={{
              width: 28,
              height: 28,
              borderRadius: 6,
              background: 'color-mix(in srgb, hsl(142, 70%, 45%) 15%, transparent)',
              color: 'hsl(142, 70%, 45%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Coins size={15} />
            </div>
          </div>
          <div style={{ fontSize: 22, fontWeight: 700, margin: '6px 0 2px', color: 'hsl(142, 70%, 40%)' }}>
            {fmt(stats.activeAmount)}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
            {stats.activeCount} advances available to settle
          </div>
        </div>

        {/* Adjusted to Invoices */}
        <div style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 8,
          padding: '14px 16px',
          boxShadow: 'var(--shadow-sm)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)', fontWeight: 500 }}>
              Adjusted to Invoices
            </span>
            <div style={{
              width: 28,
              height: 28,
              borderRadius: 6,
              background: 'color-mix(in srgb, hsl(217, 75%, 55%) 15%, transparent)',
              color: 'hsl(217, 75%, 55%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Receipt size={15} />
            </div>
          </div>
          <div style={{ fontSize: 22, fontWeight: 700, margin: '6px 0 2px', color: 'hsl(217, 75%, 55%)' }}>
            {fmt(stats.adjustedAmount)}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
            {stats.adjustedCount} settlements completed
          </div>
        </div>

        {/* Refunded */}
        <div style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 8,
          padding: '14px 16px',
          boxShadow: 'var(--shadow-sm)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)', fontWeight: 500 }}>
              Refunded / Cancelled
            </span>
            <div style={{
              width: 28,
              height: 28,
              borderRadius: 6,
              background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)',
              color: 'hsl(var(--destructive))',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <RotateCcw size={15} />
            </div>
          </div>
          <div style={{ fontSize: 22, fontWeight: 700, margin: '6px 0 2px', color: 'hsl(var(--destructive))' }}>
            {fmt(stats.refundedAmount)}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
            {stats.refundedCount} returned to customer
          </div>
        </div>
      </div>

      {/* Search & Filter Bar - Simple, Compact, Single-Row */}
      <div
        className="customer-advance-filter-bar"
        style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 8,
          padding: '8px 12px',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          width: '100%',
          boxSizing: 'border-box'
        }}
      >
        {/* Search Input */}
        <div style={{ position: 'relative', flex: '1 1 auto', minWidth: 180 }}>
          <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)', pointerEvents: 'none' }} />
          <input
            type="text"
            placeholder="Search advance #, customer, mobile, SKU or note..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              height: 32,
              boxSizing: 'border-box',
              padding: searchQuery ? '4px 28px 4px 30px' : '4px 10px 4px 30px',
              fontSize: 12,
              borderRadius: 6,
              border: '1px solid var(--color-border)',
              background: 'var(--color-background)',
              color: 'var(--color-foreground)',
              outline: 'none'
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              title="Clear search"
              style={{
                position: 'absolute',
                right: 8,
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'transparent',
                border: 'none',
                padding: 2,
                cursor: 'pointer',
                color: 'var(--color-muted-foreground)',
                display: 'flex',
                alignItems: 'center',
                borderRadius: 4
              }}
            >
              <X size={12} />
            </button>
          )}
        </div>

        {/* Material Category Filter */}
        <select
          value={categoryFilter}
          onChange={e => setCategoryFilter(e.target.value)}
          aria-label="Filter by Material"
          style={{
            width: 'auto',
            minWidth: 125,
            maxWidth: 155,
            height: 32,
            padding: '0 8px',
            fontSize: 12,
            borderRadius: 6,
            border: '1px solid var(--color-border)',
            background: 'var(--color-background)',
            color: 'var(--color-foreground)',
            cursor: 'pointer',
            outline: 'none',
            flex: '0 0 auto'
          }}
        >
          <option value="ALL">All Materials</option>
          <option value="GOLD">Gold</option>
          <option value="SILVER">Silver</option>
          <option value="PLATINUM">Platinum</option>
          <option value="DIAMOND">Diamond</option>
          <option value="OTHER">Other</option>
          <option value="NOT_SPECIFIED">Not Specified</option>
        </select>

        {/* Status Filter */}
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value as any)}
          aria-label="Filter by Status"
          style={{
            width: 'auto',
            minWidth: 120,
            maxWidth: 155,
            height: 32,
            padding: '0 8px',
            fontSize: 12,
            borderRadius: 6,
            border: '1px solid var(--color-border)',
            background: 'var(--color-background)',
            color: 'var(--color-foreground)',
            cursor: 'pointer',
            outline: 'none',
            flex: '0 0 auto'
          }}
        >
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">Active (Unadjusted)</option>
          <option value="CONVERTED">Adjusted to Invoice</option>
          <option value="REFUNDED">Refunded</option>
          <option value="PENDING">Pending</option>
        </select>

        {/* Payment Mode Filter */}
        <select
          value={paymentModeFilter}
          onChange={e => setPaymentModeFilter(e.target.value)}
          aria-label="Filter by Payment Mode"
          style={{
            width: 'auto',
            minWidth: 130,
            maxWidth: 160,
            height: 32,
            padding: '0 8px',
            fontSize: 12,
            borderRadius: 6,
            border: '1px solid var(--color-border)',
            background: 'var(--color-background)',
            color: 'var(--color-foreground)',
            cursor: 'pointer',
            outline: 'none',
            flex: '0 0 auto'
          }}
        >
          <option value="ALL">All Payment Modes</option>
          <option value="CASH">Cash</option>
          <option value="UPI">UPI</option>
          <option value="CARD">Card</option>
          <option value="BANK_TRANSFER">Bank Transfer</option>
          <option value="CHEQUE">Cheque</option>
        </select>

        {/* Date Filter */}
        <select
          value={dateFilter}
          onChange={e => setDateFilter(e.target.value as any)}
          aria-label="Filter by Date"
          style={{
            width: 'auto',
            minWidth: 105,
            maxWidth: 130,
            height: 32,
            padding: '0 8px',
            fontSize: 12,
            borderRadius: 6,
            border: '1px solid var(--color-border)',
            background: 'var(--color-background)',
            color: 'var(--color-foreground)',
            cursor: 'pointer',
            outline: 'none',
            flex: '0 0 auto'
          }}
        >
          <option value="ALL">All Dates</option>
          <option value="TODAY">Today</option>
          <option value="THIS_WEEK">This Week</option>
          <option value="THIS_MONTH">This Month</option>
          <option value="LAST_MONTH">Last Month</option>
          <option value="CUSTOM">Custom Date</option>
        </select>

        {dateFilter === 'CUSTOM' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flex: '0 0 auto' }}>
            <input
              type="date"
              aria-label="Start Date"
              value={customStartDate}
              onChange={e => setCustomStartDate(e.target.value)}
              style={{
                height: 32,
                padding: '0 6px',
                fontSize: 11.5,
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-background)',
                color: 'var(--color-foreground)',
                outline: 'none',
                width: 120
              }}
            />
            <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>to</span>
            <input
              type="date"
              aria-label="End Date"
              value={customEndDate}
              onChange={e => setCustomEndDate(e.target.value)}
              style={{
                height: 32,
                padding: '0 6px',
                fontSize: 11.5,
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-background)',
                color: 'var(--color-foreground)',
                outline: 'none',
                width: 120
              }}
            />
          </div>
        )}

        {/* Reset Filter Button */}
        {(activeFiltersCount > 0 || searchQuery.trim() !== '') && (
          <button
            type="button"
            onClick={handleResetFilters}
            title="Reset all filters"
            className="btn btn-ghost btn-sm"
            style={{
              height: 32,
              padding: '0 10px',
              fontSize: 11.5,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              flex: '0 0 auto',
              color: 'var(--color-muted-foreground)',
              whiteSpace: 'nowrap',
              borderRadius: 6,
              border: '1px solid var(--color-border)'
            }}
          >
            <RotateCcw size={12} />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Main Advances Table */}
      <div style={{
        background: 'var(--color-card)',
        border: '1px solid var(--color-border)',
        borderRadius: 8,
        overflow: 'hidden',
        boxShadow: 'var(--shadow-sm)'
      }}>
        {isLoading ? (
          <div style={{ padding: 40 }}><LoadingState /></div>
        ) : isError ? (
          <div style={{ padding: 30 }}>
            <ErrorState
              message={(advancesError instanceof Error && advancesError.message) || 'Could not load customer advances.'}
              onRetry={refetch}
            />
          </div>
        ) : filteredAdvances.length === 0 ? (
          <div style={{ padding: 40 }}>
            <EmptyState
              title={searchQuery || activeFiltersCount > 0 ? "No matching advances found" : "No customer advances recorded yet"}
              message={searchQuery || activeFiltersCount > 0 ? "Try adjusting your search criteria or resetting filters." : "Record customer advance payments for orders and custom jewellery bookings."}
              action={
                canCreateSales && !searchQuery && activeFiltersCount === 0 ? (
                  <button onClick={() => setShowRecordModal(true)} className="btn btn-primary btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 12 }}>
                    <Plus size={14} />
                    <span>Record First Advance</span>
                  </button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
              <thead>
                <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
                  <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Advance No</th>
                  <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Date</th>
                  <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Customer</th>
                  <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Intended Material & Item</th>
                  <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Payment Mode</th>
                  <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Amount</th>
                  <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Adjusted / Balance</th>
                  <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Status</th>
                  <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredAdvances.map((adv) => {
                  const dateStr = adv.advanceDate || adv.createdAt
                  const formattedDate = dateStr ? new Date(dateStr).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'
                  const customerName = adv.customer ? `${adv.customer.firstName} ${adv.customer.lastName || ''}`.trim() : 'Customer'
                  const mobile = adv.customer?.mobile || ''
                  const st = (adv.status || 'FULLY_PAID').toUpperCase()
                  const total = Number(adv.amount || 0)
                  const adjusted = Number(adv.adjustedAmount || 0)
                  const remaining = Math.max(0, total - adjusted)

                  const catBadge = getCategoryBadge(adv.category)

                  let statusBadge = { bg: 'color-mix(in srgb, hsl(142, 70%, 42%) 14%, transparent)', color: 'hsl(142, 70%, 42%)', border: 'color-mix(in srgb, hsl(142, 70%, 42%) 30%, transparent)', label: 'Active / Unadjusted' }
                  if (st === 'CONVERTED' || (remaining === 0 && adjusted > 0)) {
                    statusBadge = { bg: 'color-mix(in srgb, hsl(217, 75%, 55%) 14%, transparent)', color: 'hsl(217, 75%, 55%)', border: 'color-mix(in srgb, hsl(217, 75%, 55%) 30%, transparent)', label: 'Adjusted to Invoice' }
                  } else if (st === 'REFUNDED' || st === 'CANCELLED') {
                    statusBadge = { bg: 'color-mix(in srgb, hsl(var(--destructive)) 14%, transparent)', color: 'hsl(var(--destructive))', border: 'color-mix(in srgb, hsl(var(--destructive)) 30%, transparent)', label: 'Refunded' }
                  } else if (st === 'PARTIALLY_PAID' || (adjusted > 0 && remaining > 0)) {
                    statusBadge = { bg: 'color-mix(in srgb, hsl(38, 90%, 50%) 14%, transparent)', color: 'hsl(38, 90%, 50%)', border: 'color-mix(in srgb, hsl(38, 90%, 50%) 30%, transparent)', label: 'Partially Adjusted' }
                  } else if (st === 'PENDING') {
                    statusBadge = { bg: 'color-mix(in srgb, hsl(38, 90%, 50%) 14%, transparent)', color: 'hsl(38, 90%, 50%)', border: 'color-mix(in srgb, hsl(38, 90%, 50%) 30%, transparent)', label: 'Pending' }
                  }

                  const canApply = remaining > 0 && st !== 'REFUNDED' && st !== 'CANCELLED'

                  return (
                    <tr
                      key={adv.id}
                      style={{ borderBottom: '1px solid var(--color-border)', transition: 'background 0.15s' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'hsl(var(--muted) / 0.4)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                    >
                      {/* Advance No */}
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{
                            fontFamily: 'monospace',
                            fontWeight: 700,
                            fontSize: 12.5,
                            color: 'hsl(var(--primary))'
                          }}>
                            {adv.advanceNumber}
                          </span>
                        </div>
                      </td>

                      {/* Date */}
                      <td style={{ padding: '12px 14px', color: 'var(--color-muted-foreground)', fontSize: 12.5 }}>
                        {formattedDate}
                      </td>

                      {/* Customer */}
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>
                            {customerName}
                          </span>
                          {mobile && (
                            <span style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                              {mobile}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Intended Material & Item */}
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            width: 'fit-content',
                            padding: '2px 7px',
                            borderRadius: 4,
                            fontSize: 11,
                            fontWeight: 700,
                            color: catBadge.color,
                            background: catBadge.bg,
                            border: `1px solid ${catBadge.border}`
                          }}>
                            {catBadge.label}
                          </span>
                          {adv.product ? (
                            <div style={{ fontSize: 11.5, color: 'var(--color-foreground)', fontWeight: 500 }}>
                              <span style={{ fontFamily: 'monospace', fontWeight: 600, color: 'hsl(var(--primary))' }}>
                                {adv.product.sku}
                              </span>
                              {' '}{adv.product.name}
                            </div>
                          ) : adv.itemDescription ? (
                            <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={adv.itemDescription}>
                              {adv.itemDescription}
                            </div>
                          ) : (
                            <span style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                              Not specified
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Payment Mode */}
                      <td style={{ padding: '12px 14px' }}>
                        <span style={{
                          fontSize: 11,
                          fontWeight: 600,
                          padding: '2px 7px',
                          borderRadius: 4,
                          background: 'hsl(var(--muted))',
                          border: '1px solid var(--color-border)',
                          color: 'var(--color-foreground)'
                        }}>
                          {adv.paymentMode}
                        </span>
                        {adv.referenceNo && (
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                            {adv.referenceNo}
                          </div>
                        )}
                      </td>

                      {/* Amount */}
                      <td style={{ padding: '12px 14px', fontWeight: 700, fontSize: 13.5, color: 'var(--color-foreground)' }}>
                        {fmt(total)}
                      </td>

                      {/* Adjusted / Balance */}
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                          <span style={{ fontSize: 12.5, fontWeight: 600, color: remaining > 0 ? 'hsl(142, 70%, 40%)' : 'var(--color-muted-foreground)' }}>
                            Bal: {fmt(remaining)}
                          </span>
                          {adjusted > 0 && (
                            <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                              Adj: {fmt(adjusted)}
                            </span>
                          )}
                          {adv.invoice?.invoiceNumber && (
                            <span style={{ fontSize: 10.5, color: 'hsl(var(--primary))', fontFamily: 'monospace' }}>
                              → {adv.invoice.invoiceNumber}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Status */}
                      <td style={{ padding: '12px 14px' }}>
                        <span style={{
                          fontSize: 11,
                          fontWeight: 600,
                          padding: '2px 8px',
                          borderRadius: 12,
                          background: statusBadge.bg,
                          color: statusBadge.color,
                          border: `1px solid ${statusBadge.border}`,
                          display: 'inline-block'
                        }}>
                          {statusBadge.label}
                        </span>
                      </td>

                      {/* Actions */}
                      <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
                          {/* Apply to Invoice */}
                          {canApply && canCreateSales && (
                            <button
                              onClick={() => handleOpenApply(adv)}
                              title="Apply Advance to Customer Sales Invoice"
                              className="btn btn-primary btn-sm"
                              style={{ padding: '4px 8px', display: 'flex', alignItems: 'center', gap: 4, fontSize: 11.5 }}
                            >
                              <Receipt size={13} />
                              <span>Apply</span>
                            </button>
                          )}

                          {/* Edit Intended Item */}
                          {canCreateSales && st !== 'CANCELLED' && st !== 'REFUNDED' && (
                            <button
                              onClick={() => handleOpenEdit(adv)}
                              title="Edit Intended Jewellery Material / Product"
                              className="btn btn-ghost btn-sm"
                              style={{ padding: '4px 6px', color: 'var(--color-foreground)' }}
                            >
                              <Edit2 size={13} />
                            </button>
                          )}

                          {/* Cancel Unadjusted Advance */}
                          {canCreateSales && adjusted === 0 && st !== 'CANCELLED' && st !== 'REFUNDED' && st !== 'CONVERTED' && (
                            <button
                              onClick={() => handleCancelAdvance(adv)}
                              disabled={deleteAdvanceMutation.isPending}
                              title="Cancel Advance & Reverse Accounting"
                              className="btn btn-ghost btn-sm"
                              style={{ padding: '4px 6px', color: 'hsl(var(--destructive))' }}
                            >
                              <Trash2 size={13} />
                            </button>
                          )}

                          {/* Print Voucher */}
                          <button
                            onClick={() => setSelectedAdvanceForPrint(adv)}
                            title="Print / View Advance Voucher"
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '4px 8px', display: 'flex', alignItems: 'center', gap: 4, fontSize: 11.5 }}
                          >
                            <Printer size={13} />
                            <span>Voucher</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Record Advance Modal */}
      {showRecordModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          zIndex: 200,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'rgba(0,0,0,0.4)',
          backdropFilter: 'blur(2px)'
        }}>
          <div style={{
            background: 'var(--color-card)',
            border: '1px solid var(--color-border)',
            borderRadius: 8,
            width: 580,
            maxWidth: '92vw',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: 'var(--shadow-xl)',
            overflow: 'hidden'
          }}>
            {/* Header */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '16px 20px',
              borderBottom: '1px solid var(--color-border)',
              background: 'hsl(var(--muted) / 0.5)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Wallet size={18} style={{ color: 'hsl(var(--primary))' }} />
                <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                  Record Customer Advance
                </h3>
              </div>
              <button
                onClick={() => setShowRecordModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 4 }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Form Body */}
            <div style={{ padding: '18px 20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Customer Selector */}
              <div style={{ position: 'relative' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                  <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>
                    Customer <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowCustomerFormModal(true)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'hsl(var(--primary))',
                      fontSize: 11.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 3
                    }}
                  >
                    <Plus size={12} />
                    <span>New Customer</span>
                  </button>
                </div>

                {selectedCustomer ? (
                  <div style={{
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'hsl(var(--muted) / 0.5)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--color-foreground)' }}>
                        {formatCustomerName(selectedCustomer)}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                        Mobile: {selectedCustomer.mobile} {selectedCustomer.city ? `· ${selectedCustomer.city}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setFormCustomerId('')
                        setFormCustomerSearch('')
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        color: 'var(--color-muted-foreground)',
                        padding: 4
                      }}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <div>
                    <input
                      type="text"
                      placeholder="Type name or mobile to search customer..."
                      value={formCustomerSearch}
                      onChange={e => {
                        setFormCustomerSearch(e.target.value)
                        setFormCustomerDropdownOpen(true)
                      }}
                      onFocus={() => setFormCustomerDropdownOpen(true)}
                      style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        padding: '8px 10px',
                        fontSize: 13,
                        borderRadius: 6,
                        border: '1px solid var(--color-border)',
                        background: 'var(--color-background)',
                        color: 'var(--color-foreground)',
                        outline: 'none'
                      }}
                    />

                    {formCustomerDropdownOpen && filteredCustomerOptions.length > 0 && (
                      <div style={{
                        position: 'absolute',
                        top: '100%',
                        left: 0,
                        right: 0,
                        zIndex: 30,
                        marginTop: 4,
                        maxHeight: 180,
                        overflowY: 'auto',
                        background: 'var(--color-card)',
                        border: '1px solid var(--color-border)',
                        borderRadius: 6,
                        boxShadow: 'var(--shadow-lg)'
                      }}>
                        {filteredCustomerOptions.map(c => (
                          <div
                            key={c.id}
                            onClick={() => {
                              setFormCustomerId(c.id)
                              setFormCustomerSearch('')
                              setFormCustomerDropdownOpen(false)
                            }}
                            style={{
                              padding: '8px 12px',
                              cursor: 'pointer',
                              borderBottom: '1px solid var(--color-border)',
                              fontSize: 12.5,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between'
                            }}
                            onMouseEnter={e => e.currentTarget.style.background = 'hsl(var(--muted))'}
                            onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                          >
                            <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>
                              {formatCustomerName(c)}
                            </span>
                            <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11.5 }}>
                              {c.mobile}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Advance Date & Material Category */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 4 }}>
                    Advance Date
                  </label>
                  <input
                    type="date"
                    value={formAdvanceDate}
                    onChange={e => setFormAdvanceDate(e.target.value)}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '8px 10px',
                      fontSize: 13,
                      borderRadius: 6,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-background)',
                      color: 'var(--color-foreground)',
                      outline: 'none'
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 4 }}>
                    Intended Material
                  </label>
                  <select
                    value={formCategory}
                    onChange={e => handleFormCategoryChange(e.target.value as CustomerAdvanceCategory)}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '8px 10px',
                      fontSize: 13,
                      borderRadius: 6,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-background)',
                      color: 'var(--color-foreground)',
                      outline: 'none'
                    }}
                  >
                    <option value="NOT_SPECIFIED">Not Specified</option>
                    <option value="GOLD">Gold</option>
                    <option value="SILVER">Silver</option>
                    <option value="PLATINUM">Platinum</option>
                    <option value="DIAMOND">Diamond</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
              </div>

              {/* Material Chips Quick Selection */}
              <div>
                <label style={{ display: 'block', fontSize: 11.5, color: 'var(--color-muted-foreground)', marginBottom: 6 }}>
                  Quick Material Select:
                </label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {MATERIAL_CATEGORIES.map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleFormCategoryChange(m.id)}
                      style={{
                        padding: '4px 10px',
                        fontSize: 11.5,
                        fontWeight: 600,
                        borderRadius: 6,
                        border: `1px solid ${formCategory === m.id ? m.color : 'var(--color-border)'}`,
                        background: formCategory === m.id ? m.bg : 'var(--color-background)',
                        color: formCategory === m.id ? m.color : 'var(--color-foreground)',
                        cursor: 'pointer',
                        transition: 'all 0.15s'
                      }}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Optional Product Selection from Inventory Catalogue */}
              <div style={{ position: 'relative' }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 4 }}>
                  Intended Product from Catalogue <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 400 }}>(Optional)</span>
                </label>

                {selectedProduct ? (
                  <div style={{
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: `1px solid ${formProductMismatch ? '#ef4444' : 'var(--color-border)'}`,
                    background: formProductMismatch ? 'rgba(239, 68, 68, 0.08)' : 'hsl(var(--muted) / 0.5)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Package size={16} style={{ color: formProductMismatch ? '#ef4444' : 'hsl(var(--primary))' }} />
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--color-foreground)' }}>
                          <span style={{ fontFamily: 'monospace', color: formProductMismatch ? '#ef4444' : 'hsl(var(--primary))' }}>{selectedProduct.sku}</span> · {selectedProduct.name}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                          {selectedProduct.metalType || 'Jewellery'} {selectedProduct.purity ? `(${selectedProduct.purity})` : ''} · Category: <span style={{ fontWeight: 600 }}>{getProductMaterialCategory(selectedProduct)}</span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setFormProductId('')
                        setFormProductSearch('')
                      }}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 4 }}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <div>
                    <input
                      type="text"
                      placeholder={formCategory === 'NOT_SPECIFIED' ? 'Select a material category above to link catalogue product...' : `Search SKU or product name from ${formCategory} catalogue...`}
                      value={formProductSearch}
                      onChange={e => {
                        setFormProductSearch(e.target.value)
                        setFormProductDropdownOpen(true)
                      }}
                      onFocus={() => setFormProductDropdownOpen(true)}
                      style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        padding: '8px 10px',
                        fontSize: 13,
                        borderRadius: 6,
                        border: '1px solid var(--color-border)',
                        background: 'var(--color-background)',
                        color: 'var(--color-foreground)',
                        outline: 'none'
                      }}
                    />

                    {formProductDropdownOpen && (
                      <div
                        data-testid="form-product-dropdown"
                        style={{
                        position: 'absolute',
                        top: '100%',
                        left: 0,
                        right: 0,
                        zIndex: 30,
                        marginTop: 4,
                        maxHeight: 180,
                        overflowY: 'auto',
                        background: 'var(--color-card)',
                        border: '1px solid var(--color-border)',
                        borderRadius: 6,
                        boxShadow: 'var(--shadow-lg)'
                      }}>
                        {formCategory === 'NOT_SPECIFIED' ? (
                          <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--color-muted-foreground)', textAlign: 'center' }}>
                            Please select a material category (Gold, Silver, Platinum, Diamond, or Other) above to browse catalogue products.
                          </div>
                        ) : filteredProductOptions.length === 0 ? (
                          <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--color-muted-foreground)', textAlign: 'center' }}>
                            No {formCategory} catalogue products found{formProductSearch.trim() ? ` matching "${formProductSearch}"` : ''}.
                          </div>
                        ) : (
                          filteredProductOptions.map(p => (
                            <div
                              key={p.id}
                              onClick={() => handleSelectProduct(p)}
                              style={{
                                padding: '8px 12px',
                                cursor: 'pointer',
                                borderBottom: '1px solid var(--color-border)',
                                fontSize: 12.5,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between'
                              }}
                              onMouseEnter={e => e.currentTarget.style.background = 'hsl(var(--muted))'}
                              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                            >
                              <div>
                                <span style={{ fontFamily: 'monospace', fontWeight: 600, color: 'hsl(var(--primary))', marginRight: 6 }}>
                                  {p.sku}
                                </span>
                                <span style={{ fontWeight: 500, color: 'var(--color-foreground)' }}>
                                  {p.name}
                                </span>
                              </div>
                              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                                {p.metalType || ''} {p.purity || ''}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Item Description (Custom or when not in catalogue) */}
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 4 }}>
                  Item Description / Custom Jewellery Specifications <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 400 }}>(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. 22K Bridal Necklace with ruby highlights, 45g est."
                  value={formItemDescription}
                  onChange={e => setFormItemDescription(e.target.value)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '8px 10px',
                    fontSize: 13,
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-background)',
                    color: 'var(--color-foreground)',
                    outline: 'none'
                  }}
                />
              </div>

              {/* Amount */}
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 4 }}>
                  Advance Amount (₹) <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                </label>
                <div style={{ position: 'relative' }}>
                  <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', fontWeight: 600, color: 'var(--color-muted-foreground)' }}>₹</span>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    placeholder="e.g. 25000"
                    value={formAmount}
                    onChange={e => setFormAmount(e.target.value)}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '8px 10px 8px 24px',
                      fontSize: 14,
                      fontWeight: 600,
                      borderRadius: 6,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-background)',
                      color: 'var(--color-foreground)',
                      outline: 'none'
                    }}
                  />
                </div>
                {formAmount && parseFloat(formAmount) > 0 && (
                  <div style={{ fontSize: 11, color: 'hsl(var(--primary))', marginTop: 4, fontWeight: 500 }}>
                    {numberToWords(parseFloat(formAmount))}
                  </div>
                )}
              </div>

              {/* Payment Mode */}
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 4 }}>
                  Payment Mode <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                  {(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'CHEQUE'] as const).map(mode => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setFormPaymentMode(mode)}
                      style={{
                        padding: '6px 8px',
                        fontSize: 12,
                        fontWeight: 600,
                        borderRadius: 6,
                        border: `1px solid ${formPaymentMode === mode ? 'hsl(var(--primary))' : 'var(--color-border)'}`,
                        background: formPaymentMode === mode ? 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)' : 'var(--color-background)',
                        color: formPaymentMode === mode ? 'hsl(var(--primary))' : 'var(--color-foreground)',
                        cursor: 'pointer',
                        textAlign: 'center'
                      }}
                    >
                      {mode.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              {/* Reference Number */}
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 4 }}>
                  Reference No / Cheque No / Trx ID <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 400 }}>(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. UPI Ref / Cheque # / POS Auth code"
                  value={formReferenceNo}
                  onChange={e => setFormReferenceNo(e.target.value)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '8px 10px',
                    fontSize: 13,
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-background)',
                    color: 'var(--color-foreground)',
                    outline: 'none'
                  }}
                />
              </div>

              {/* Notes */}
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 4 }}>
                  Notes / Internal Instructions <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 400 }}>(Optional)</span>
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Advance deposit towards Diwali custom booking..."
                  value={formNotes}
                  onChange={e => setFormNotes(e.target.value)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '8px 10px',
                    fontSize: 13,
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-background)',
                    color: 'var(--color-foreground)',
                    outline: 'none',
                    resize: 'none'
                  }}
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 10,
              padding: '12px 20px',
              borderTop: '1px solid var(--color-border)',
              background: 'hsl(var(--muted) / 0.5)'
            }}>
              <button
                type="button"
                onClick={() => setShowRecordModal(false)}
                className="btn btn-secondary btn-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveAdvance}
                disabled={createAdvanceMutation.isPending}
                className="btn btn-primary btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              >
                {createAdvanceMutation.isPending ? 'Saving...' : 'Save & Issue Receipt'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Intended Item Modal */}
      {selectedAdvanceForEdit && (
        <div style={{
          position: 'fixed',
          inset: 0,
          zIndex: 210,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'rgba(0,0,0,0.4)',
          backdropFilter: 'blur(2px)'
        }}>
          <div style={{
            background: 'var(--color-card)',
            border: '1px solid var(--color-border)',
            borderRadius: 8,
            width: 540,
            maxWidth: '92vw',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: 'var(--shadow-xl)',
            overflow: 'hidden'
          }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '14px 18px',
              borderBottom: '1px solid var(--color-border)',
              background: 'hsl(var(--muted) / 0.5)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Edit2 size={16} style={{ color: 'hsl(var(--primary))' }} />
                <h3 style={{ fontSize: 14.5, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                  Update Intended Item & Material ({selectedAdvanceForEdit.advanceNumber})
                </h3>
              </div>
              <button
                onClick={() => setSelectedAdvanceForEdit(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 4 }}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ padding: '16px 18px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                Customer: <strong>{selectedAdvanceForEdit.customer ? `${selectedAdvanceForEdit.customer.firstName} ${selectedAdvanceForEdit.customer.lastName || ''}`.trim() : 'Customer'}</strong> · Amount: <strong>{fmt(Number(selectedAdvanceForEdit.amount || 0))}</strong>
              </div>

              {/* Material Category */}
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 6 }}>
                  Intended Material Category
                </label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {MATERIAL_CATEGORIES.map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleEditCategoryChange(m.id)}
                      style={{
                        padding: '4px 10px',
                        fontSize: 11.5,
                        fontWeight: 600,
                        borderRadius: 6,
                        border: `1px solid ${editCategory === m.id ? m.color : 'var(--color-border)'}`,
                        background: editCategory === m.id ? m.bg : 'var(--color-background)',
                        color: editCategory === m.id ? m.color : 'var(--color-foreground)',
                        cursor: 'pointer'
                      }}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Product Picker */}
              <div style={{ position: 'relative' }}>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 4 }}>
                  Linked Catalogue Product
                </label>

                {editProductMismatch && (
                  <div
                    data-testid="edit-product-mismatch-warning"
                    style={{
                      padding: '10px 12px',
                      borderRadius: 6,
                      background: 'rgba(239, 68, 68, 0.1)',
                      border: '1px solid rgba(239, 68, 68, 0.3)',
                      color: '#b91c1c',
                      fontSize: 12,
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 8,
                      marginBottom: 8,
                    }}
                  >
                    <AlertCircle size={15} style={{ marginTop: 2, flexShrink: 0 }} />
                    <div>
                      <strong>Category / Product Mismatch:</strong> The linked product ({editSelectedProduct ? `${editSelectedProduct.sku} - ${editSelectedProduct.name}` : editProductId}) belongs to <strong>{editSelectedProduct ? getProductMaterialCategory(editSelectedProduct) : 'another category'}</strong>, not <strong>{editCategory}</strong>. Please update the category, choose a matching catalogue product, or unlink the product before saving.
                    </div>
                  </div>
                )}

                {editSelectedProduct ? (
                  <div style={{
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: `1px solid ${editProductMismatch ? '#ef4444' : 'var(--color-border)'}`,
                    background: editProductMismatch ? 'rgba(239, 68, 68, 0.08)' : 'hsl(var(--muted) / 0.5)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                  }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--color-foreground)' }}>
                        <span style={{ fontFamily: 'monospace', color: editProductMismatch ? '#ef4444' : 'hsl(var(--primary))' }}>{editSelectedProduct.sku}</span> · {editSelectedProduct.name}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                        {editSelectedProduct.metalType || 'Jewellery'} · Category: <span style={{ fontWeight: 600 }}>{getProductMaterialCategory(editSelectedProduct)}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditProductId('')
                        setEditProductSearch('')
                      }}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 4 }}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <div>
                    <input
                      type="text"
                      placeholder={editCategory === 'NOT_SPECIFIED' ? 'Select a material category above to link catalogue product...' : `Search catalogue product for ${editCategory}...`}
                      value={editProductSearch}
                      onChange={e => {
                        setEditProductSearch(e.target.value)
                        setEditProductDropdownOpen(true)
                      }}
                      onFocus={() => setEditProductDropdownOpen(true)}
                      style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        padding: '8px 10px',
                        fontSize: 13,
                        borderRadius: 6,
                        border: '1px solid var(--color-border)',
                        background: 'var(--color-background)',
                        color: 'var(--color-foreground)',
                        outline: 'none'
                      }}
                    />

                    {editProductDropdownOpen && (
                      <div
                        data-testid="edit-product-dropdown"
                        style={{
                        position: 'absolute',
                        top: '100%',
                        left: 0,
                        right: 0,
                        zIndex: 30,
                        marginTop: 4,
                        maxHeight: 160,
                        overflowY: 'auto',
                        background: 'var(--color-card)',
                        border: '1px solid var(--color-border)',
                        borderRadius: 6,
                        boxShadow: 'var(--shadow-lg)'
                      }}>
                        {editCategory === 'NOT_SPECIFIED' ? (
                          <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--color-muted-foreground)', textAlign: 'center' }}>
                            Please select a material category (Gold, Silver, Platinum, Diamond, or Other) above to browse catalogue products.
                          </div>
                        ) : editFilteredProductOptions.length === 0 ? (
                          <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--color-muted-foreground)', textAlign: 'center' }}>
                            No {editCategory} catalogue products found{editProductSearch.trim() ? ` matching "${editProductSearch}"` : ''}.
                          </div>
                        ) : (
                          editFilteredProductOptions.map(p => (
                            <div
                              key={p.id}
                              onClick={() => handleEditSelectProduct(p)}
                              style={{
                                padding: '8px 12px',
                                cursor: 'pointer',
                                borderBottom: '1px solid var(--color-border)',
                                fontSize: 12.5,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between'
                              }}
                              onMouseEnter={e => e.currentTarget.style.background = 'hsl(var(--muted))'}
                              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                            >
                              <span style={{ fontWeight: 500 }}>
                                <strong style={{ fontFamily: 'monospace' }}>{p.sku}</strong> · {p.name}
                              </span>
                              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                                {p.metalType || ''}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Item Description */}
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 4 }}>
                  Item Description / Details
                </label>
                <input
                  type="text"
                  placeholder="e.g. 18K Diamond Solitaire Ring, size 14"
                  value={editItemDescription}
                  onChange={e => setEditItemDescription(e.target.value)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '8px 10px',
                    fontSize: 13,
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-background)',
                    color: 'var(--color-foreground)',
                    outline: 'none'
                  }}
                />
              </div>

              {/* Notes */}
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 4 }}>
                  Audit Notes / Reason for change
                </label>
                <textarea
                  rows={2}
                  placeholder="Reason for changing intended product or material..."
                  value={editNotes}
                  onChange={e => setEditNotes(e.target.value)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '8px 10px',
                    fontSize: 13,
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-background)',
                    color: 'var(--color-foreground)',
                    outline: 'none',
                    resize: 'none'
                  }}
                />
              </div>
            </div>

            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 10,
              padding: '12px 18px',
              borderTop: '1px solid var(--color-border)',
              background: 'hsl(var(--muted) / 0.5)'
            }}>
              <button
                type="button"
                onClick={() => setSelectedAdvanceForEdit(null)}
                className="btn btn-secondary btn-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                disabled={updateAdvanceMutation.isPending || editProductMismatch}
                className="btn btn-primary btn-sm"
              >
                {updateAdvanceMutation.isPending ? 'Updating...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Apply to Invoice Modal */}
      {selectedAdvanceForApply && (
        <div style={{
          position: 'fixed',
          inset: 0,
          zIndex: 220,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'rgba(0,0,0,0.4)',
          backdropFilter: 'blur(2px)'
        }}>
          <div style={{
            background: 'var(--color-card)',
            border: '1px solid var(--color-border)',
            borderRadius: 8,
            width: 560,
            maxWidth: '92vw',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: 'var(--shadow-xl)',
            overflow: 'hidden'
          }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '14px 18px',
              borderBottom: '1px solid var(--color-border)',
              background: 'hsl(var(--muted) / 0.5)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Receipt size={16} style={{ color: 'hsl(var(--primary))' }} />
                <h3 style={{ fontSize: 14.5, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                  Apply Advance to Sales Invoice ({selectedAdvanceForApply.advanceNumber})
                </h3>
              </div>
              <button
                onClick={() => setSelectedAdvanceForApply(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 4 }}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ padding: '16px 18px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{
                padding: '10px 14px',
                borderRadius: 6,
                background: 'hsl(var(--muted) / 0.6)',
                border: '1px solid var(--color-border)',
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: 12.5
              }}>
                <div>
                  Customer: <strong>{selectedAdvanceForApply.customer ? `${selectedAdvanceForApply.customer.firstName} ${selectedAdvanceForApply.customer.lastName || ''}`.trim() : 'Customer'}</strong>
                </div>
                <div>
                  Available Advance: <strong style={{ color: 'hsl(142, 70%, 40%)' }}>{fmt(Math.max(0, Number(selectedAdvanceForApply.amount || 0) - Number(selectedAdvanceForApply.adjustedAmount || 0)))}</strong>
                </div>
              </div>

              {/* Invoices List */}
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 6 }}>
                  Select Eligible Invoice to Settle <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                </label>

                {eligibleCustomerInvoices.length === 0 ? (
                  <div style={{ padding: 16, textAlign: 'center', borderRadius: 6, border: '1px dashed var(--color-border)', color: 'var(--color-muted-foreground)', fontSize: 12.5 }}>
                    No unpaid sales invoices found for this customer.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 180, overflowY: 'auto' }}>
                    {eligibleCustomerInvoices.map(inv => {
                      const isSelected = applyInvoiceId === inv.id
                      const dateStr = inv.invoiceDate ? new Date(inv.invoiceDate).toLocaleDateString('en-IN') : ''
                      return (
                        <div
                          key={inv.id}
                          onClick={() => {
                            setApplyInvoiceId(inv.id)
                            const remainingAdv = Math.max(0, Number(selectedAdvanceForApply.amount || 0) - Number(selectedAdvanceForApply.adjustedAmount || 0))
                            const invBal = Number(inv.balanceAmount || 0)
                            setApplyAmount(String(Math.min(remainingAdv, invBal)))
                          }}
                          style={{
                            padding: '10px 12px',
                            borderRadius: 6,
                            border: `1px solid ${isSelected ? 'hsl(var(--primary))' : 'var(--color-border)'}`,
                            background: isSelected ? 'color-mix(in srgb, hsl(var(--primary)) 10%, transparent)' : 'var(--color-background)',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between'
                          }}
                        >
                          <div>
                            <span style={{ fontFamily: 'monospace', fontWeight: 700, color: 'hsl(var(--primary))' }}>
                              {inv.invoiceNumber}
                            </span>
                            <span style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginLeft: 8 }}>
                              {dateStr}
                            </span>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                              Total: {fmt(Number(inv.grandTotal || 0))}
                            </div>
                            <div style={{ fontSize: 12.5, fontWeight: 700, color: 'hsl(var(--destructive))' }}>
                              Balance: {fmt(Number(inv.balanceAmount || 0))}
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Apply Amount */}
              {applyInvoiceId && (
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 4 }}>
                    Adjustment Amount (₹) <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={applyAmount}
                    onChange={e => setApplyAmount(e.target.value)}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '8px 10px',
                      fontSize: 14,
                      fontWeight: 600,
                      borderRadius: 6,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-background)',
                      color: 'var(--color-foreground)',
                      outline: 'none'
                    }}
                  />
                  {applyAmount && parseFloat(applyAmount) > 0 && (
                    <div style={{ fontSize: 11, color: 'hsl(var(--primary))', marginTop: 4, fontWeight: 500 }}>
                      {numberToWords(parseFloat(applyAmount))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 10,
              padding: '12px 18px',
              borderTop: '1px solid var(--color-border)',
              background: 'hsl(var(--muted) / 0.5)'
            }}>
              <button
                type="button"
                onClick={() => setSelectedAdvanceForApply(null)}
                className="btn btn-secondary btn-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveApply}
                disabled={applyAdvanceMutation.isPending || !applyInvoiceId}
                className="btn btn-primary btn-sm"
              >
                {applyAdvanceMutation.isPending ? 'Applying...' : 'Confirm & Apply Adjustment'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Add Customer Modal */}
      {showCustomerFormModal && (
        <CustomerForm
          isOpen={showCustomerFormModal}
          zIndex={1250}
          onClose={() => setShowCustomerFormModal(false)}
          onSuccess={async (formData) => {
            try {
              const savedCustomer = await createCustomerMutation.mutateAsync({
                data: {
                  firstName: formData.firstName,
                  lastName: formData.lastName || undefined,
                  mobile: formData.mobile,
                  email: formData.email || undefined,
                  panNo: formData.panNo || undefined,
                  city: formData.city || undefined,
                  state: formData.state || undefined,
                  pincode: formData.pincode || undefined,
                },
              })
              toast.success('Customer created and selected!')
              setShowCustomerFormModal(false)
              if (savedCustomer?.id) {
                setFormCustomerId(savedCustomer.id)
                setFormCustomerSearch('')
                setFormCustomerDropdownOpen(false)
              }
            } catch (err: any) {
              toast.error(err?.message || 'Failed to create customer')
            }
          }}
        />
      )}

      {/* Printable Receipt / Voucher Modal */}
      {selectedAdvanceForPrint && (
        <div style={{
          position: 'fixed',
          inset: 0,
          zIndex: 250,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'rgba(0,0,0,0.5)',
          backdropFilter: 'blur(3px)'
        }}>
          <div style={{
            background: '#ffffff',
            color: '#111827',
            borderRadius: 8,
            width: 600,
            maxWidth: '95vw',
            maxHeight: '92vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)',
            overflow: 'hidden'
          }}>
            {/* Modal Controls (Not Printed) */}
            <div className="no-print" style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 18px',
              borderBottom: '1px solid #e5e7eb',
              background: '#f9fafb'
            }}>
              <span style={{ fontWeight: 700, fontSize: 13, color: '#374151' }}>
                Customer Advance Receipt Voucher
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button
                  onClick={handlePrintVoucher}
                  className="btn btn-primary btn-sm"
                  style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  <Printer size={14} />
                  <span>Print Receipt</span>
                </button>
                <button
                  onClick={() => setSelectedAdvanceForPrint(null)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6b7280', padding: 4 }}
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Printable Content */}
            <div ref={printReceiptRef} style={{ padding: '24px 28px', overflowY: 'auto' }}>
              {/* Store Header */}
              <div style={{ textAlign: 'center', borderBottom: '2px solid #111827', paddingBottom: 14, marginBottom: 16 }}>
                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '0.05em', color: '#111827' }}>
                  JEWELOS FINE JEWELLERY
                </h2>
                <div style={{ fontSize: 11.5, color: '#4b5563', marginTop: 2 }}>
                  Certified Gold, Diamond & Silver Jewellers
                </div>
                <div style={{ fontSize: 11, color: '#6b7280', marginTop: 2 }}>
                  GSTIN: 33AAAAA0000A1Z5 · Branch: Main Flagship Showroom
                </div>
              </div>

              {/* Voucher Title & Number */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <div>
                  <span style={{
                    display: 'inline-block',
                    background: '#f3f4f6',
                    border: '1px solid #d1d5db',
                    padding: '3px 8px',
                    borderRadius: 4,
                    fontSize: 11,
                    fontWeight: 700,
                    letterSpacing: '0.05em',
                    color: '#1f2937'
                  }}>
                    ADVANCE PAYMENT RECEIPT
                  </span>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, fontFamily: 'monospace', color: '#111827' }}>
                    {selectedAdvanceForPrint.advanceNumber}
                  </div>
                  <div style={{ fontSize: 11, color: '#6b7280' }}>
                    Date: {new Date(selectedAdvanceForPrint.advanceDate || selectedAdvanceForPrint.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </div>
                </div>
              </div>

              {/* Customer Box */}
              <div style={{
                border: '1px solid #e5e7eb',
                borderRadius: 6,
                padding: '12px 14px',
                marginBottom: 14,
                background: '#f9fafb'
              }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', marginBottom: 4 }}>
                  Received With Thanks From:
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#111827' }}>
                  {selectedAdvanceForPrint.customer ? `${selectedAdvanceForPrint.customer.firstName} ${selectedAdvanceForPrint.customer.lastName || ''}`.trim() : 'Customer'}
                </div>
                <div style={{ fontSize: 12, color: '#4b5563', marginTop: 2 }}>
                  Mobile: {selectedAdvanceForPrint.customer?.mobile || '—'} {selectedAdvanceForPrint.customer?.city ? `· City: ${selectedAdvanceForPrint.customer.city}` : ''}
                </div>
              </div>

              {/* Intended Material & Product Box */}
              <div style={{
                border: '1px solid #e5e7eb',
                borderRadius: 6,
                padding: '10px 14px',
                marginBottom: 14,
                background: '#f8fafc',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}>
                <div>
                  <div style={{ fontSize: 10.5, fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
                    Intended Jewellery Material:
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', marginTop: 2 }}>
                    {getCategoryBadge(selectedAdvanceForPrint.category).label}
                  </div>
                </div>
                <div style={{ textAlign: 'right', maxWidth: 320 }}>
                  <div style={{ fontSize: 10.5, fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
                    Intended Item / Description:
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: '#0f172a', marginTop: 2 }}>
                    {selectedAdvanceForPrint.product ? (
                      <span>{selectedAdvanceForPrint.product.sku} - {selectedAdvanceForPrint.product.name}</span>
                    ) : (
                      selectedAdvanceForPrint.itemDescription || 'Not Specified'
                    )}
                  </div>
                </div>
              </div>

              {/* Amount Box */}
              <div style={{
                border: '2px dashed #9ca3af',
                borderRadius: 8,
                padding: '14px 18px',
                marginBottom: 14,
                textAlign: 'center',
                background: '#f8fafc'
              }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
                  Amount Received
                </div>
                <div style={{ fontSize: 26, fontWeight: 800, color: '#0f172a', margin: '4px 0' }}>
                  {fmt(Number(selectedAdvanceForPrint.amount || 0))}
                </div>
                <div style={{ fontSize: 12, fontWeight: 600, color: '#475569', fontStyle: 'italic' }}>
                  {numberToWords(Number(selectedAdvanceForPrint.amount || 0))}
                </div>
              </div>

              {/* Payment Details Table */}
              <div style={{ marginBottom: 16 }}>
                <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
                  <tbody>
                    <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '6px 0', color: '#64748b', width: 140 }}>Payment Mode:</td>
                      <td style={{ padding: '6px 0', fontWeight: 600, color: '#1e293b' }}>{selectedAdvanceForPrint.paymentMode}</td>
                    </tr>
                    {selectedAdvanceForPrint.referenceNo && (
                      <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '6px 0', color: '#64748b' }}>Reference / Trx #:</td>
                        <td style={{ padding: '6px 0', fontWeight: 600, color: '#1e293b' }}>{selectedAdvanceForPrint.referenceNo}</td>
                      </tr>
                    )}
                    {selectedAdvanceForPrint.adjustedAmount && Number(selectedAdvanceForPrint.adjustedAmount) > 0 ? (
                      <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '6px 0', color: '#64748b' }}>Adjusted to Invoice:</td>
                        <td style={{ padding: '6px 0', fontWeight: 600, color: '#059669' }}>
                          {fmt(Number(selectedAdvanceForPrint.adjustedAmount))} {selectedAdvanceForPrint.invoice?.invoiceNumber ? `(${selectedAdvanceForPrint.invoice.invoiceNumber})` : ''}
                        </td>
                      </tr>
                    ) : null}
                    {selectedAdvanceForPrint.notes && (
                      <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '6px 0', color: '#64748b' }}>Notes / Order Ref:</td>
                        <td style={{ padding: '6px 0', color: '#334155' }}>{selectedAdvanceForPrint.notes}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Terms & Conditions */}
              <div style={{ fontSize: 10, color: '#64748b', borderTop: '1px solid #e2e8f0', paddingTop: 10, marginBottom: 24 }}>
                <div><strong>Terms & Conditions:</strong></div>
                <div>1. This advance receipt is non-transferable and must be presented during final invoice settlement.</div>
                <div>2. Intended product or material specification may be customized prior to invoice generation.</div>
                <div>3. Advance amounts will be adjusted against final sales invoices or custom orders as agreed upon.</div>
                <div>4. In case of order cancellation, deductions as per showroom policy may apply.</div>
              </div>

              {/* Signatures */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', paddingTop: 20 }}>
                <div style={{ textAlign: 'center', width: 160, borderTop: '1px solid #94a3b8', paddingTop: 4, fontSize: 11, color: '#475569' }}>
                  Customer Signature
                </div>
                <div style={{ textAlign: 'center', width: 160, borderTop: '1px solid #94a3b8', paddingTop: 4, fontSize: 11, color: '#475569' }}>
                  Authorised Signatory
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}