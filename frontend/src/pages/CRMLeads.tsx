import { useState, useMemo, useEffect } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import {
  Target,
  MessageSquare,
  Search,
  Plus,
  Filter,
  Star,
  Clock,
  CheckCircle2,
  AlertCircle,
  X,
  Phone,
  MessageCircle,
  Trash2,
  RotateCcw,
  User,
  Calendar,
  Sparkles,
  ChevronRight,
  TrendingUp,
  Tag,
  ShieldAlert,
  ArrowRight,
  QrCode,
  Copy,
  ExternalLink,
  Share2,
  History,
  Lock,
  RefreshCw,
  FileText,
  Check,
  Eye,
  Package,
  Mail,
  Send,
  ShoppingBag,
  Store,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  useFeedbacks,
  useFeedbackMetrics,
  useGenerateFeedbackLink,
  useSendFeedbackLink,
  useManageFeedbackTicket,
  useFeedbackAuditTrail,
  buildCustomerFeedbackUrl,
  type CustomerFeedbackItem,
  type FeedbackAuditLogItem,
} from '@/api/feedbackApi'
import { useCustomers, formatCustomerName, type Customer } from '@/api/customerApi'
import { useInvoices, useCustomerInvoices, type SalesInvoice } from '@/api/salesApi'
import { useProducts, type Product } from '@/api/productApi'
import { useWarehouses, type Warehouse } from '@/api/warehouseApi'
import { useInventoryItems, type InventoryItem } from '@/api/inventoryApi'
import {
  useCrmLeads,
  useCrmLeadMetrics,
  useCreateCrmLead,
  useUpdateCrmLead,
  useConvertCrmLead,
  useDeleteCrmLead,
  useAddCrmLeadInteraction,
} from '@/api/crmLeadApi'

// ─── Lead Types & Initial Data ────────────────────────────────────────────────
export type CrmLead = {
  id: string
  customerId?: string
  productId?: string
  productSku?: string
  customerName: string
  mobile: string
  stage: 'LEAD' | 'OPPORTUNITY' | 'NEGOTIATION' | 'WON' | 'LOST'
  productInterest: string
  estimatedValue: number
  source: 'WALK_IN' | 'WEBSITE' | 'REFERRAL' | 'EXHIBITION' | 'PHONE_CALL'
  leadScore: number
  lastInteraction: string
  nextFollowUp: string
  assignedTo: string
  notes?: string
}

const INITIAL_LEADS: CrmLead[] = [
  {
    id: 'lead-1',
    customerName: 'Simran Kaur',
    mobile: '+91 98765 43210',
    stage: 'LEAD',
    productInterest: '22K Bridal Necklace Set',
    estimatedValue: 350000,
    source: 'WALK_IN',
    leadScore: 45,
    lastInteraction: '2026-10-15T10:00:00Z',
    nextFollowUp: '2026-10-22',
    assignedTo: 'Rahul Sharma',
    notes: 'Inquired about bridal collection for wedding in December.'
  },
  {
    id: 'lead-2',
    customerName: 'Ravi Teja',
    mobile: '+91 98765 43211',
    stage: 'OPPORTUNITY',
    productInterest: '1.5 Carat Solitaire Diamond Ring',
    estimatedValue: 280000,
    source: 'WEBSITE',
    leadScore: 75,
    lastInteraction: '2026-10-16T14:30:00Z',
    nextFollowUp: '2026-10-20',
    assignedTo: 'Priya Mehta',
    notes: 'Interested in VVS1 EF grade diamond ring.'
  },
  {
    id: 'lead-3',
    customerName: 'Anita Desai',
    mobile: '+91 98765 43212',
    stage: 'NEGOTIATION',
    productInterest: 'Antique Gold Temple Jewellery',
    estimatedValue: 620000,
    source: 'REFERRAL',
    leadScore: 90,
    lastInteraction: '2026-10-17T11:15:00Z',
    nextFollowUp: '2026-10-19',
    assignedTo: 'Rahul Sharma',
    notes: 'Finalizing making charge discounts and Hallmark certification.'
  },
  {
    id: 'lead-4',
    customerName: 'Vikram Seth',
    mobile: '+91 98765 43213',
    stage: 'WON',
    productInterest: 'Platinum Men Kada & Ring',
    estimatedValue: 195000,
    source: 'EXHIBITION',
    leadScore: 100,
    lastInteraction: '2026-10-14T16:45:00Z',
    nextFollowUp: '',
    assignedTo: 'Priya Mehta',
    notes: 'Advance paid and order confirmed.'
  },
  {
    id: 'lead-5',
    customerName: 'Pooja Hegde',
    mobile: '+91 98765 43214',
    stage: 'LOST',
    productInterest: 'Lightweight Daily Wear Bangles',
    estimatedValue: 85000,
    source: 'PHONE_CALL',
    leadScore: 20,
    lastInteraction: '2026-10-10T09:20:00Z',
    nextFollowUp: '',
    assignedTo: 'Rahul Sharma',
    notes: 'Purchased from another local retailer.'
  },
]

// ─── Feedback Types & Fallback Data ──────────────────────────────────────────
export type CustomerFeedback = CustomerFeedbackItem

const FALLBACK_FEEDBACKS: CustomerFeedbackItem[] = [
  {
    id: 'fb-1',
    ticketNumber: 'FB-2026-081',
    companyId: 'comp-1',
    branchId: null,
    customerId: null,
    customerName: 'Meenakshi Sundaram',
    customerMobile: '+91 98451 11223',
    invoiceId: null,
    invoiceNumber: 'INV-2026-081',
    rating: 5,
    category: 'CUSTOMER_SERVICE',
    feedbackType: 'REVIEW',
    priority: 'LOW',
    status: 'CLOSED',
    feedbackComments: 'Excellent service by Rahul. He explained the gold purity and making charges transparently.',
    source: 'PUBLIC_PORTAL',
    feedbackToken: 'token-fb-1',
    isSubmitted: true,
    submittedAt: '2026-10-16T11:00:00Z',
    assignedToEmployeeId: null,
    assignedToEmployeeName: 'Rahul Sharma',
    internalNotes: 'Customer commended the showroom team.',
    staffResponse: 'Thank you for your warm words! We look forward to serving you again.',
    resolvedAt: '2026-10-16T12:00:00Z',
    resolvedById: null,
    createdAt: '2026-10-16T11:00:00Z',
    updatedAt: '2026-10-16T12:00:00Z',
  },
  {
    id: 'fb-2',
    ticketNumber: 'FB-2026-082',
    companyId: 'comp-1',
    branchId: null,
    customerId: null,
    customerName: 'Kavita Pillai',
    customerMobile: '+91 97412 33445',
    invoiceId: null,
    invoiceNumber: null,
    rating: 2,
    category: 'SIZING_CUSTOMIZATION',
    feedbackType: 'COMPLAINT',
    priority: 'HIGH',
    status: 'IN_PROGRESS',
    feedbackComments: 'The resized bangle does not match the requested 2.6 size and feels too tight.',
    source: 'PUBLIC_PORTAL',
    feedbackToken: 'token-fb-2',
    isSubmitted: true,
    submittedAt: '2026-10-17T09:30:00Z',
    assignedToEmployeeId: null,
    assignedToEmployeeName: 'Priya Mehta',
    internalNotes: 'Karigar assigned for express free resizing within 24 hours.',
    staffResponse: null,
    resolvedAt: null,
    resolvedById: null,
    createdAt: '2026-10-17T09:30:00Z',
    updatedAt: '2026-10-17T09:35:00Z',
  },
  {
    id: 'fb-3',
    ticketNumber: 'FB-2026-083',
    companyId: 'comp-1',
    branchId: null,
    customerId: null,
    customerName: 'Deepak Verma',
    customerMobile: '+91 99881 22334',
    invoiceId: null,
    invoiceNumber: 'INV-2026-092',
    rating: 4,
    category: 'PRODUCT_QUALITY',
    feedbackType: 'REVIEW',
    priority: 'MEDIUM',
    status: 'RESOLVED',
    feedbackComments: 'Diamond clarity is brilliant. Wish the packaging box was a velvet lock box instead of leatherette.',
    source: 'PUBLIC_PORTAL',
    feedbackToken: 'token-fb-3',
    isSubmitted: true,
    submittedAt: '2026-10-15T15:20:00Z',
    assignedToEmployeeId: null,
    assignedToEmployeeName: 'Rahul Sharma',
    internalNotes: 'Provided complimentary deluxe wooden velvet box.',
    staffResponse: 'We have dispatched a complimentary deluxe velvet box to your address.',
    resolvedAt: '2026-10-15T17:00:00Z',
    resolvedById: null,
    createdAt: '2026-10-15T15:20:00Z',
    updatedAt: '2026-10-15T17:00:00Z',
  },
  {
    id: 'fb-4',
    ticketNumber: 'FB-2026-084',
    companyId: 'comp-1',
    branchId: null,
    customerId: null,
    customerName: 'Sunita Agarwal',
    customerMobile: '+91 94432 55667',
    invoiceId: null,
    invoiceNumber: null,
    rating: 1,
    category: 'DELIVERY_DELAY',
    feedbackType: 'COMPLAINT',
    priority: 'URGENT',
    status: 'OPEN',
    feedbackComments: 'Ordered bridal earrings promised for yesterday but still pending hallmarking dispatch.',
    source: 'PUBLIC_PORTAL',
    feedbackToken: 'token-fb-4',
    isSubmitted: true,
    submittedAt: '2026-10-17T14:10:00Z',
    assignedToEmployeeId: null,
    assignedToEmployeeName: null,
    internalNotes: 'Escalated to manufacturing floor manager for same-day delivery.',
    staffResponse: null,
    resolvedAt: null,
    resolvedById: null,
    createdAt: '2026-10-17T14:10:00Z',
    updatedAt: '2026-10-17T14:10:00Z',
  }
]

const STAGE_ORDER: CrmLead['stage'][] = ['LEAD', 'OPPORTUNITY', 'NEGOTIATION', 'WON', 'LOST']
const STAGES: CrmLead['stage'][] = ['LEAD', 'OPPORTUNITY', 'NEGOTIATION', 'WON', 'LOST']

const STAGE_CONFIG = {
  LEAD: { label: 'Lead', color: '#60a5fa', bg: 'rgba(96, 165, 250, 0.12)', border: 'rgba(96, 165, 250, 0.28)' },
  OPPORTUNITY: { label: 'Opportunity', color: '#c084fc', bg: 'rgba(192, 132, 252, 0.12)', border: 'rgba(192, 132, 252, 0.28)' },
  NEGOTIATION: { label: 'Negotiation', color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.12)', border: 'rgba(251, 191, 36, 0.28)' },
  WON: { label: 'Won / Converted', color: '#34d399', bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.28)' },
  LOST: { label: 'Lost', color: '#f87171', bg: 'rgba(239, 68, 68, 0.12)', border: 'rgba(239, 68, 68, 0.28)' },
}

const CATEGORY_LABELS: Record<string, string> = {
  PRODUCT_QUALITY: 'Product Quality',
  SIZING_CUSTOMIZATION: 'Sizing & Customization',
  BILLING_PRICING: 'Billing & Pricing',
  CUSTOMER_SERVICE: 'Customer Service',
  DELIVERY_DELAY: 'Delivery Delay',
  OTHER: 'General Inquiry',
}

const PRIORITY_CONFIG = {
  LOW: { label: 'Low', color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.12)', border: 'rgba(148, 163, 184, 0.25)' },
  MEDIUM: { label: 'Medium', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.12)', border: 'rgba(56, 189, 248, 0.25)' },
  HIGH: { label: 'High', color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.12)', border: 'rgba(251, 191, 36, 0.25)' },
  URGENT: { label: 'Urgent', color: '#f87171', bg: 'rgba(239, 68, 68, 0.15)', border: 'rgba(239, 68, 68, 0.3)' },
}

const USERS = ['Rahul Sharma', 'Priya Mehta', 'Amit Joshi', 'Sunita Rao']
const SOURCES = [
  { id: 'WALK_IN', label: 'Walk-in Showroom' },
  { id: 'WEBSITE', label: 'Website Inquiry' },
  { id: 'REFERRAL', label: 'Customer Referral' },
  { id: 'EXHIBITION', label: 'Jewellery Exhibition' },
  { id: 'PHONE_CALL', label: 'Phone Inquiry' },
]

export function CRMLeads() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = searchParams.get('tab')?.toLowerCase()
  const [activeTab, setActiveTabState] = useState<'LEADS' | 'FEEDBACK'>(() => {
    return tabParam === 'feedback' ? 'FEEDBACK' : 'LEADS'
  })

  useEffect(() => {
    if (tabParam === 'feedback') {
      setActiveTabState('FEEDBACK')
    } else if (tabParam === 'leads') {
      setActiveTabState('LEADS')
    }
  }, [tabParam])

  const setActiveTab = (tab: 'LEADS' | 'FEEDBACK') => {
    setActiveTabState(tab)
    setSearchParams(tab === 'FEEDBACK' ? { tab: 'feedback' } : { tab: 'leads' })
  }

  // Leads State
  const [leads, setLeads] = useState<CrmLead[]>(() => {
    try {
      const saved = localStorage.getItem('jewelos_crm_leads')
      return saved ? JSON.parse(saved) : INITIAL_LEADS
    } catch {
      return INITIAL_LEADS
    }
  })

  // Filters for Leads
  const [leadSearch, setLeadSearch] = useState('')
  const [leadStageFilter, setLeadStageFilter] = useState<'ALL' | CrmLead['stage']>('ALL')
  const [leadSourceFilter, setLeadSourceFilter] = useState<string>('ALL')

  // Feedback State & Filters
  const [feedbackSearch, setFeedbackSearch] = useState('')
  const [feedbackStatusFilter, setFeedbackStatusFilter] = useState<'ALL' | CustomerFeedbackItem['status']>('ALL')
  const [feedbackCategoryFilter, setFeedbackCategoryFilter] = useState<string>('ALL')

  // Modals
  const [showNewLeadModal, setShowNewLeadModal] = useState(false)
  const [showGenerateLinkModal, setShowGenerateLinkModal] = useState(false)
  const [generatedLinkData, setGeneratedLinkData] = useState<{
    token: string
    ticketNumber: string
    link: string
    customerName: string
    customerMobile: string
    customerEmail?: string
    invoiceNumber?: string
    productName?: string
  } | null>(null)

  // Generate Link Form State
  const [linkCustomerId, setLinkCustomerId] = useState('')
  const [linkCustomerName, setLinkCustomerName] = useState('')
  const [linkCustomerMobile, setLinkCustomerMobile] = useState('')
  const [linkCustomerEmail, setLinkCustomerEmail] = useState('')
  const [linkInvoiceId, setLinkInvoiceId] = useState('')
  const [linkInvoiceNumber, setLinkInvoiceNumber] = useState('')
  const [linkSelectedProductText, setLinkSelectedProductText] = useState('')

  // Multi-Channel Dispatch States ("like a hiring link send")
  const [linkWhatsappStatus, setLinkWhatsappStatus] = useState<'READY' | 'SENT' | 'FAILED'>('READY')
  const [linkEmailStatus, setLinkEmailStatus] = useState<'READY' | 'SENT' | 'FAILED'>('READY')
  const [linkWhatsappCooldown, setLinkWhatsappCooldown] = useState(0)
  const [linkEmailCooldown, setLinkEmailCooldown] = useState(0)
  const [linkSendingWhatsapp, setLinkSendingWhatsapp] = useState(false)
  const [linkSendingEmail, setLinkSendingEmail] = useState(false)

  // Manage Feedback Modal State
  const [resolvingFeedback, setResolvingFeedback] = useState<CustomerFeedbackItem | null>(null)
  const [manageStatus, setManageStatus] = useState<CustomerFeedbackItem['status']>('RESOLVED')
  const [managePriority, setManagePriority] = useState<CustomerFeedbackItem['priority']>('MEDIUM')
  const [manageAssignee, setManageAssignee] = useState('')
  const [manageInternalNotes, setManageInternalNotes] = useState('')
  const [manageStaffResponse, setManageStaffResponse] = useState('')
  const [modalTab, setModalTab] = useState<'MANAGE' | 'AUDIT'>('MANAGE')

  // Quick QR Preview Modal State
  const [qrPreviewItem, setQrPreviewItem] = useState<CustomerFeedbackItem | null>(null)

  // Product Inspection Modal State ("visit the and see the product")
  const [inspectingProduct, setInspectingProduct] = useState<Product | null>(null)

  // Showroom / Warehouse selection for customer visit
  const [selectedWarehouseId, setSelectedWarehouseId] = useState('')

  // Convert to Sale Modal State
  const [convertingLead, setConvertingLead] = useState<CrmLead | null>(null)
  const [convertInvoiceId, setConvertInvoiceId] = useState('')
  const [convertRevenue, setConvertRevenue] = useState(0)
  const [convertNotes, setConvertNotes] = useState('')

  // New Lead Form State
  const [newLeadForm, setNewLeadForm] = useState({
    customerId: '',
    customerName: '',
    mobile: '',
    stage: 'LEAD' as CrmLead['stage'],
    productId: '',
    productSku: '',
    productInterest: '',
    estimatedValue: '',
    source: 'WALK_IN' as CrmLead['source'],
    leadScore: 50,
    nextFollowUp: '',
    assignedTo: USERS[0],
    notes: '',
  })

  // Feedback API Queries & Mutations
  const feedbackQueryParams = useMemo(() => {
    const p: Record<string, string> = {}
    if (feedbackStatusFilter !== 'ALL') p.status = feedbackStatusFilter
    if (feedbackCategoryFilter !== 'ALL') p.category = feedbackCategoryFilter
    if (feedbackSearch.trim()) p.search = feedbackSearch.trim()
    return p
  }, [feedbackStatusFilter, feedbackCategoryFilter, feedbackSearch])

  const {
    data: dbFeedbacks,
    isLoading: isLoadingFeedbacks,
    refetch: refetchFeedbacks,
  } = useFeedbacks(feedbackQueryParams)

  const {
    data: feedbackMetrics,
    refetch: refetchMetrics,
  } = useFeedbackMetrics()

  const generateLinkMutation = useGenerateFeedbackLink()
  const sendFeedbackLinkMutation = useSendFeedbackLink()
  const manageTicketMutation = useManageFeedbackTicket()

  // Invoices for currently selected customer in feedback link modal
  const { data: customerInvoicesRaw = [], isLoading: isLoadingCustomerInvoices } = useCustomerInvoices(linkCustomerId || undefined)
  const { data: invoiceList = [] } = useInvoices()

  const customerInvoices = useMemo<SalesInvoice[]>(() => {
    if (!linkCustomerId) return []
    if (Array.isArray(customerInvoicesRaw) && customerInvoicesRaw.length > 0) return customerInvoicesRaw
    return invoiceList.filter(inv => inv.customerId === linkCustomerId)
  }, [linkCustomerId, customerInvoicesRaw, invoiceList])

  // Auto-select most recent purchase when customer is selected
  useEffect(() => {
    if (linkCustomerId && customerInvoices.length > 0) {
      const latest = customerInvoices[0]
      if (latest && (!linkInvoiceId || !customerInvoices.some(inv => inv.id === linkInvoiceId))) {
        setLinkInvoiceId(latest.id)
        setLinkInvoiceNumber(latest.invoiceNumber)
        const itemsSummary = latest.items?.map(it => `${it.name}${it.grossWeight ? ` (${it.grossWeight}g)` : ''}`).join(', ') || ''
        setLinkSelectedProductText(itemsSummary)
      }
    }
  }, [linkCustomerId, customerInvoices, linkInvoiceId])

  // Cooldown timers for feedback invitation dispatch (like hiring invite in HR)
  useEffect(() => {
    if (linkWhatsappCooldown <= 0) return
    const t = setInterval(() => setLinkWhatsappCooldown(prev => (prev <= 1 ? 0 : prev - 1)), 1000)
    return () => clearInterval(t)
  }, [linkWhatsappCooldown])

  useEffect(() => {
    if (linkEmailCooldown <= 0) return
    const t = setInterval(() => setLinkEmailCooldown(prev => (prev <= 1 ? 0 : prev - 1)), 1000)
    return () => clearInterval(t)
  }, [linkEmailCooldown])

  const handleSendWhatsApp = async () => {
    if (!generatedLinkData || linkWhatsappCooldown > 0 || linkSendingWhatsapp) return
    try {
      setLinkSendingWhatsapp(true)
      const cleanPhone = generatedLinkData.customerMobile.replace(/\D/g, '')
      const phoneWithCountry = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone
      const productRef = generatedLinkData.productName || (generatedLinkData.invoiceNumber ? `Invoice #${generatedLinkData.invoiceNumber}` : '')
      const purchaseMsg = productRef ? ` for your purchase (${productRef})` : ''
      const msg = `Namaste ${generatedLinkData.customerName}! Thank you for choosing JewelOS${purchaseMsg}. We would love to hear your feedback on your experience. Please share your rating: ${generatedLinkData.link}`
      window.open(`https://api.whatsapp.com/send?phone=${phoneWithCountry}&text=${encodeURIComponent(msg)}`, '_blank')

      await sendFeedbackLinkMutation.mutateAsync({
        token: generatedLinkData.token,
        ticketNumber: generatedLinkData.ticketNumber,
        channel: 'WHATSAPP',
        customerMobile: generatedLinkData.customerMobile,
        customerName: generatedLinkData.customerName,
        invoiceNumber: generatedLinkData.invoiceNumber,
        productName: generatedLinkData.productName,
        feedbackUrl: generatedLinkData.link,
      })
      setLinkWhatsappStatus('SENT')
      setLinkWhatsappCooldown(15)
      toast.success('WhatsApp invitation link sent!')
    } catch (err: any) {
      toast.error(err?.message || 'Failed to dispatch WhatsApp invitation')
      setLinkWhatsappStatus('FAILED')
    } finally {
      setLinkSendingWhatsapp(false)
    }
  }

  const handleSendEmail = async () => {
    if (!generatedLinkData || linkEmailCooldown > 0 || linkSendingEmail) return
    const emailToUse = (generatedLinkData.customerEmail || linkCustomerEmail).trim()
    if (!emailToUse) {
      toast.error('Please enter customer email address')
      return
    }
    try {
      setLinkSendingEmail(true)
      const res = await sendFeedbackLinkMutation.mutateAsync({
        token: generatedLinkData.token,
        ticketNumber: generatedLinkData.ticketNumber,
        channel: 'EMAIL',
        customerEmail: emailToUse,
        customerName: generatedLinkData.customerName,
        invoiceNumber: generatedLinkData.invoiceNumber,
        productName: generatedLinkData.productName,
        feedbackUrl: generatedLinkData.link,
      })
      if (res.mailtoUrl && res.emailStatus !== 'SENT') {
        window.open(res.mailtoUrl, '_blank')
      }
      setLinkEmailStatus('SENT')
      setLinkEmailCooldown(15)
      toast.success('Feedback invitation emailed successfully.')
    } catch (err: any) {
      toast.error(err?.message || 'Failed to dispatch email')
      setLinkEmailStatus('FAILED')
    } finally {
      setLinkSendingEmail(false)
    }
  }

  // Audit trail for the currently opened ticket in management modal
  const { data: auditLogs = [], isLoading: isLoadingAudit } = useFeedbackAuditTrail(resolvingFeedback?.id)

  const { data: rawCustomers } = useCustomers()
  const customerList = useMemo<Customer[]>(() => {
    if (Array.isArray(rawCustomers)) return rawCustomers
    if (rawCustomers && Array.isArray((rawCustomers as any).items)) return (rawCustomers as any).items
    if (rawCustomers && Array.isArray((rawCustomers as any).data)) return (rawCustomers as any).data
    return []
  }, [rawCustomers])

  const { data: rawProducts } = useProducts({ limit: 500 })
  const productList = useMemo<Product[]>(() => {
    if (Array.isArray(rawProducts)) return rawProducts
    if (rawProducts && Array.isArray(rawProducts.items)) return rawProducts.items
    const nested = (rawProducts as any)?.data
    if (Array.isArray(nested)) return nested
    if (nested && Array.isArray(nested.items)) return nested.items
    return []
  }, [rawProducts])

  // Matching customers when typing in Customer Name (if not yet linked)
  const matchingCustomerSuggestions = useMemo(() => {
    if (!newLeadForm.customerName.trim() || newLeadForm.customerId) return []
    const q = newLeadForm.customerName.toLowerCase().trim()
    return customerList.filter(c => {
      const name = formatCustomerName(c).toLowerCase()
      const mobile = c.mobile || ''
      return name.includes(q) || mobile.includes(q)
    })
  }, [newLeadForm.customerName, newLeadForm.customerId, customerList])

  // Matching customers when typing in Mobile Number (if not yet linked)
  const matchingMobileSuggestions = useMemo(() => {
    if (!newLeadForm.mobile.trim() || newLeadForm.customerId) return []
    const digits = newLeadForm.mobile.replace(/\D/g, '')
    if (digits.length < 3) return []
    return customerList.filter(c => (c.mobile || '').replace(/\D/g, '').includes(digits))
  }, [newLeadForm.mobile, newLeadForm.customerId, customerList])

  // Currently selected existing customer object
  const selectedCustomer = useMemo(() => {
    if (!newLeadForm.customerId) return null
    return customerList.find(c => c.id === newLeadForm.customerId) || null
  }, [newLeadForm.customerId, customerList])

  // Warehouses list for showroom visits
  const { data: rawWarehouses } = useWarehouses()
  const warehouseList = useMemo<Warehouse[]>(() => {
    if (Array.isArray(rawWarehouses)) return rawWarehouses
    if (rawWarehouses && Array.isArray((rawWarehouses as any).data)) return (rawWarehouses as any).data
    return []
  }, [rawWarehouses])

  const selectedWarehouse = useMemo(() => {
    if (!selectedWarehouseId) return null
    return warehouseList.find(w => w.id === selectedWarehouseId) || null
  }, [selectedWarehouseId, warehouseList])

  // Warehouse-specific inventory for filtering inspected products
  const { data: rawWarehouseInventory } = useInventoryItems(
    selectedWarehouseId ? { warehouseId: selectedWarehouseId, limit: '200' } : undefined,
    { enabled: Boolean(selectedWarehouseId) }
  )

  // Filtered available products based on selected showroom / warehouse
  const availableProducts = useMemo<Product[]>(() => {
    if (!selectedWarehouseId) {
      return warehouseList.length === 0 ? productList : []
    }

    const inventoryItems: InventoryItem[] = Array.isArray(rawWarehouseInventory)
      ? rawWarehouseInventory
      : (rawWarehouseInventory?.items || [])

    if (inventoryItems.length > 0) {
      const warehouseProductIds = new Set(inventoryItems.map(item => item.productId).filter(Boolean))
      const matchedProducts = productList.filter(p => warehouseProductIds.has(p.id))

      const itemsAsProducts: Product[] = inventoryItems
        .filter(item => !matchedProducts.some(p => p.id === item.productId || p.sku === item.sku))
        .map(item => ({
          id: item.productId || item.id,
          sku: item.sku || item.itemCode || 'SKU-ITEM',
          name: item.name || 'Showroom Jewellery Piece',
          metalType: (item.product?.metalType || item.itemType || 'GOLD') as any,
          purity: item.purity || item.product?.purity || '22K',
          grossWeight: Number(item.grossWeight) || 0,
          netWeight: Number(item.netWeight) || 0,
          sellingPrice: Number(item.sellingPrice) || 0,
          status: 'ACTIVE',
          description: `Inspected at ${selectedWarehouse?.name || 'Showroom'}`,
        }))

      const combined = [...matchedProducts, ...itemsAsProducts]
      if (combined.length > 0) return combined
    }

    return productList
  }, [selectedWarehouseId, warehouseList, productList, rawWarehouseInventory, selectedWarehouse])

  // Currently selected product object
  const selectedProduct = useMemo(() => {
    if (!newLeadForm.productId) return null
    return availableProducts.find(p => p.id === newLeadForm.productId) || productList.find(p => p.id === newLeadForm.productId) || null
  }, [newLeadForm.productId, availableProducts, productList])

  // CRM Leads API Queries & Mutations
  const crmQueryParams = useMemo(() => {
    const p: Record<string, any> = {}
    if (leadStageFilter !== 'ALL') p.stage = leadStageFilter
    if (leadSourceFilter !== 'ALL') p.source = leadSourceFilter
    if (leadSearch.trim()) p.search = leadSearch.trim()
    return p
  }, [leadStageFilter, leadSourceFilter, leadSearch])

  const { data: dbLeads } = useCrmLeads(crmQueryParams)
  const { data: dbMetrics } = useCrmLeadMetrics()
  const createLeadMutation = useCreateCrmLead()
  const updateLeadMutation = useUpdateCrmLead()
  const convertLeadMutation = useConvertCrmLead()
  const deleteLeadMutation = useDeleteCrmLead()
  const addInteractionMutation = useAddCrmLeadInteraction()

  // Effective Leads combining DB leads or fallback to local state
  const effectiveLeads: CrmLead[] = useMemo(() => {
    if (dbLeads && dbLeads.length > 0) {
      return dbLeads.map(l => ({
        id: l.id,
        customerId: l.customerId || undefined,
        productId: l.productId || undefined,
        productSku: l.productSku || undefined,
        customerName: l.customerName,
        mobile: l.mobile,
        stage: l.stage,
        productInterest: l.productInterest,
        estimatedValue: Number(l.estimatedValue) || 0,
        source: l.source,
        leadScore: l.leadScore,
        lastInteraction: l.lastInteraction,
        nextFollowUp: l.nextFollowUp || '',
        assignedTo: l.assignedTo,
        notes: l.notes || undefined,
      }))
    }
    return leads
  }, [dbLeads, leads])

  // Invoices eligible for genuine conversion (POSTED, PARTIALLY_PAID, PAID)
  const eligibleInvoices = useMemo(() => {
    const validStatuses = ['POSTED', 'PARTIALLY_PAID', 'PAID']
    return invoiceList.filter(inv => validStatuses.includes(inv.status))
  }, [invoiceList])

  // Use database feedbacks if available, fallback to mock/local in test environment
  const effectiveFeedbacks: CustomerFeedbackItem[] = useMemo(() => {
    if (dbFeedbacks && dbFeedbacks.length > 0) return dbFeedbacks
    if (dbFeedbacks && Array.isArray(dbFeedbacks)) return dbFeedbacks
    return FALLBACK_FEEDBACKS
  }, [dbFeedbacks])

  // Leads KPI calculations
  const leadStats = useMemo(() => {
    if (dbMetrics && dbMetrics.totalInquiries > 0) {
      return {
        total: dbMetrics.totalInquiries,
        inPipeline: dbMetrics.activePipeline,
        won: dbMetrics.wonCount,
        lost: dbMetrics.lostCount,
        wonValue: dbMetrics.actualConvertedRevenue,
        conversionRate: dbMetrics.conversionRate,
      }
    }
    const total = effectiveLeads.length
    const inPipeline = effectiveLeads.filter(l => l.stage === 'LEAD' || l.stage === 'OPPORTUNITY' || l.stage === 'NEGOTIATION').length
    const won = effectiveLeads.filter(l => l.stage === 'WON').length
    const lost = effectiveLeads.filter(l => l.stage === 'LOST').length
    const wonValue = effectiveLeads.filter(l => l.stage === 'WON').reduce((sum, l) => sum + (l.estimatedValue || 0), 0)
    return { total, inPipeline, won, lost, wonValue }
  }, [dbMetrics, effectiveLeads])

  // Feedback KPI calculations driven by real database metrics
  const feedbackStats = useMemo(() => {
    if (feedbackMetrics) {
      return {
        total: feedbackMetrics.total,
        avgRating: feedbackMetrics.total > 0 ? feedbackMetrics.avgRating.toFixed(1) : '0.0',
        openCount: feedbackMetrics.openCount,
        resolvedCount: feedbackMetrics.resolvedCount,
        resolutionRate: feedbackMetrics.resolutionRate,
      }
    }
    const total = effectiveFeedbacks.length
    const totalRating = effectiveFeedbacks.reduce((sum, f) => sum + (f.rating || 0), 0)
    const avgRating = total > 0 ? (totalRating / total).toFixed(1) : '0.0'
    const openCount = effectiveFeedbacks.filter(f => f.status === 'OPEN' || f.status === 'IN_PROGRESS').length
    const resolvedCount = effectiveFeedbacks.filter(f => f.status === 'RESOLVED' || f.status === 'CLOSED').length
    const resolutionRate = total > 0 ? Math.round((resolvedCount / total) * 100) : 0
    return { total, avgRating, openCount, resolvedCount, resolutionRate }
  }, [feedbackMetrics, effectiveFeedbacks])

  // Filtered Leads
  const filteredLeads = useMemo(() => {
    return effectiveLeads.filter(l => {
      if (leadStageFilter !== 'ALL' && l.stage !== leadStageFilter) return false
      if (leadSourceFilter !== 'ALL' && l.source !== leadSourceFilter) return false
      if (leadSearch.trim()) {
        const q = leadSearch.toLowerCase().trim()
        const name = l.customerName.toLowerCase()
        const mobile = l.mobile
        const prod = l.productInterest.toLowerCase()
        if (!name.includes(q) && !mobile.includes(q) && !prod.includes(q)) return false
      }
      return true
    })
  }, [effectiveLeads, leadStageFilter, leadSourceFilter, leadSearch])

  // Filtered Feedback
  const filteredFeedback = useMemo(() => {
    return effectiveFeedbacks.filter(f => {
      if (feedbackStatusFilter !== 'ALL' && f.status !== feedbackStatusFilter) return false
      if (feedbackCategoryFilter !== 'ALL' && f.category !== feedbackCategoryFilter) return false
      if (feedbackSearch.trim()) {
        const q = feedbackSearch.toLowerCase().trim()
        const name = (f.customerName || '').toLowerCase()
        const ticket = (f.ticketNumber || '').toLowerCase()
        const text = (f.feedbackComments || '').toLowerCase()
        if (!name.includes(q) && !ticket.includes(q) && !text.includes(q)) return false
      }
      return true
    })
  }, [effectiveFeedbacks, feedbackStatusFilter, feedbackCategoryFilter, feedbackSearch])

  const fmt = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN')

  // Advance Lead Stage
  const handleAdvanceStage = (leadId: string) => {
    const lead = effectiveLeads.find(l => l.id === leadId)
    if (!lead) return
    const currentIndex = STAGE_ORDER.indexOf(lead.stage)
    if (currentIndex === STAGE_ORDER.indexOf('NEGOTIATION')) {
      // Transition to WON requires genuine completed invoice conversion!
      setConvertingLead(lead)
      return
    }
    if (currentIndex < STAGE_ORDER.length - 2) {
      const nextStage = STAGE_ORDER[currentIndex + 1]
      updateLeadMutation.mutate(
        { id: leadId, data: { stage: nextStage } },
        { onError: () => {} }
      )
      setLeads(prev => prev.map(l => (l.id === leadId ? { ...l, stage: nextStage } : l)))
      toast.success(`Advanced ${lead.customerName} to ${STAGE_CONFIG[nextStage].label}`)
    }
  }

  // Confirm Deal Won & Convert to Sales Invoice
  const handleConfirmConversion = () => {
    if (!convertingLead || !convertInvoiceId) {
      toast.error('Please select a valid completed sales invoice')
      return
    }

    const selectedInv = invoiceList.find(i => i.id === convertInvoiceId)
    const revenue = selectedInv ? selectedInv.grandTotal : convertRevenue

    convertLeadMutation.mutate(
      {
        id: convertingLead.id,
        data: {
          convertedInvoiceId: convertInvoiceId,
          notes: convertNotes.trim() || undefined,
        },
      },
      {
        onSuccess: () => {
          toast.success(`Deal WON! Lead '${convertingLead.customerName}' converted with ₹${Math.round(revenue).toLocaleString('en-IN')} revenue.`)
          setConvertingLead(null)
          setConvertInvoiceId('')
          setConvertRevenue(0)
          setConvertNotes('')
        },
        onError: (err: any) => {
          toast.error(err?.message || 'Failed to convert lead')
        },
      }
    )

    // Optimistically update local leads
    setLeads(prev =>
      prev.map(l =>
        l.id === convertingLead.id
          ? {
              ...l,
              stage: 'WON',
              leadScore: 100,
              estimatedValue: revenue || l.estimatedValue,
            }
          : l
      )
    )
  }

  // Save New Lead
  const handleCreateLead = () => {
    if (!newLeadForm.customerName.trim()) {
      toast.error('Customer name is required')
      return
    }
    if (!newLeadForm.mobile.trim()) {
      toast.error('Customer mobile is required')
      return
    }

    const warehouseNote = selectedWarehouse ? `[Showroom Visit: ${selectedWarehouse.name}]` : ''
    const combinedNotes = [warehouseNote, newLeadForm.notes.trim()].filter(Boolean).join(' - ') || undefined

    const lead: CrmLead = {
      id: `lead-${Date.now()}`,
      customerId: newLeadForm.customerId || undefined,
      productId: newLeadForm.productId || undefined,
      productSku: newLeadForm.productSku || undefined,
      customerName: newLeadForm.customerName.trim(),
      mobile: newLeadForm.mobile.trim(),
      stage: newLeadForm.stage,
      productInterest: newLeadForm.productInterest.trim() || 'General Jewellery Inquiry',
      estimatedValue: parseFloat(newLeadForm.estimatedValue) || 0,
      source: newLeadForm.source,
      leadScore: newLeadForm.leadScore,
      lastInteraction: new Date().toISOString(),
      nextFollowUp: newLeadForm.nextFollowUp,
      assignedTo: newLeadForm.assignedTo,
      notes: combinedNotes,
    }

    createLeadMutation.mutate(
      {
        customerId: newLeadForm.customerId || null,
        productId: newLeadForm.productId || null,
        productSku: newLeadForm.productSku || null,
        customerName: lead.customerName,
        mobile: lead.mobile,
        stage: lead.stage,
        productInterest: lead.productInterest,
        estimatedValue: lead.estimatedValue,
        source: lead.source,
        leadScore: lead.leadScore,
        nextFollowUp: lead.nextFollowUp || null,
        assignedTo: lead.assignedTo,
        notes: lead.notes || null,
      },
      {
        onError: () => {},
      }
    )

    setLeads(prev => [lead, ...prev])
    toast.success(`Lead '${lead.customerName}' created successfully!`)
    setShowNewLeadModal(false)
    setSelectedWarehouseId('')
    setNewLeadForm({
      customerId: '',
      customerName: '',
      mobile: '',
      stage: 'LEAD',
      productId: '',
      productSku: '',
      productInterest: '',
      estimatedValue: '',
      source: 'WALK_IN',
      leadScore: 50,
      nextFollowUp: '',
      assignedTo: USERS[0],
      notes: '',
    })
  }

  // Generate Customer Feedback Link Handler
  const handleGenerateLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!linkCustomerName.trim()) {
      toast.error('Customer name is required')
      return
    }
    if (!linkCustomerMobile.trim()) {
      toast.error('Customer mobile is required')
      return
    }

    try {
      const res = await generateLinkMutation.mutateAsync({
        customerName: linkCustomerName.trim(),
        customerMobile: linkCustomerMobile.trim(),
        customerEmail: linkCustomerEmail.trim() || undefined,
        customerId: linkCustomerId || undefined,
        invoiceNumber: linkInvoiceNumber.trim() || undefined,
        invoiceId: linkInvoiceId || undefined,
      })

      const token = res.feedbackToken || res.token
      const { url: fullUrl, error: urlError } = buildCustomerFeedbackUrl(token)

      if (urlError || !fullUrl) {
        toast.error(urlError || 'Could not construct customer feedback URL')
        return
      }

      setGeneratedLinkData({
        token,
        ticketNumber: res.ticketNumber,
        link: fullUrl,
        customerName: linkCustomerName.trim(),
        customerMobile: linkCustomerMobile.trim(),
        customerEmail: linkCustomerEmail.trim() || undefined,
        invoiceNumber: linkInvoiceNumber.trim() || undefined,
        productName: linkSelectedProductText.trim() || undefined,
      })
      setLinkWhatsappStatus('READY')
      setLinkEmailStatus('READY')
      setLinkWhatsappCooldown(0)
      setLinkEmailCooldown(0)

      toast.success(`Feedback link created for ${res.ticketNumber}!`)
      refetchFeedbacks()
      refetchMetrics()
    } catch (err: any) {
      toast.error(err?.message || 'Failed to generate feedback link')
    }
  }

  // Save Ticket Management Handler
  const handleSaveTicketManagement = async () => {
    if (!resolvingFeedback) return
    try {
      await manageTicketMutation.mutateAsync({
        id: resolvingFeedback.id,
        data: {
          status: manageStatus,
          priority: managePriority,
          assignedToEmployeeName: manageAssignee.trim() || null,
          internalNotes: manageInternalNotes.trim() || null,
          staffResponse: manageStaffResponse.trim() || null,
        },
      })
      toast.success(`Ticket ${resolvingFeedback.ticketNumber} updated successfully!`)
      setResolvingFeedback(null)
      refetchFeedbacks()
      refetchMetrics()
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update ticket')
    }
  }

  function formatDate(iso?: string | null) {
    if (!iso) return '—'
    try {
      const d = new Date(iso)
      return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    } catch {
      return iso
    }
  }

  function formatDateTime(iso?: string | null) {
    if (!iso) return '—'
    try {
      const d = new Date(iso)
      return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    } catch {
      return iso
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Page Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
              Sales Leads & Pipeline
            </h1>
            <span style={{
              fontSize: 11,
              fontWeight: 600,
              padding: '2px 8px',
              borderRadius: 12,
              background: 'color-mix(in srgb, #2563eb 14%, transparent)',
              color: '#2563eb',
              border: '1px solid color-mix(in srgb, #2563eb 30%, transparent)'
            }}>
              CRM Pipeline
            </span>
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--color-muted-foreground)', margin: '3px 0 0' }}>
            Nurture prospect sales inquiries, consultations, quotations, and deal conversions
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            onClick={() => setShowNewLeadModal(true)}
            className="btn btn-primary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: 6 }}
          >
            <Plus size={14} />
            <span>New Sales Lead</span>
          </button>
        </div>
      </div>

      {/* ────────────────────────────────────────────────────────────────────────
          SALES LEADS & PIPELINE VIEW
         ──────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'LEADS' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Leads KPI Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 16px' }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 6 }}>Total Inquiries</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-foreground)' }}>{leadStats.total}</div>
              <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 4 }}>Prospects tracked in CRM</div>
            </div>

            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 16px' }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 6 }}>Active in Pipeline</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#2563eb' }}>{leadStats.inPipeline}</div>
              <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 4 }}>In Lead, Opportunity & Negotiation</div>
            </div>

            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 16px' }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 6 }}>Deals Won / Converted</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: 'hsl(142, 70%, 42%)' }}>{leadStats.won}</div>
              <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 4 }}>{fmt(leadStats.wonValue)} revenue closed</div>
            </div>

            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 16px' }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 6 }}>Lost Opportunities</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: 'hsl(var(--destructive))' }}>{leadStats.lost}</div>
              <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 4 }}>Inquiries dropped or lost</div>
            </div>
          </div>

          {/* Leads Filter Bar - Compact, clean, single-row toolbar */}
          <div className="crm-filter-bar">
            <div className="search-container">
              <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)', pointerEvents: 'none' }} />
              <input
                type="text"
                placeholder="Search leads by name, mobile, item..."
                value={leadSearch}
                onChange={e => setLeadSearch(e.target.value)}
              />
              {leadSearch && (
                <button
                  onClick={() => setLeadSearch('')}
                  style={{ position: 'absolute', right: 7, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 2, display: 'flex' }}
                  title="Clear search"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <select
              value={leadStageFilter}
              onChange={e => setLeadStageFilter(e.target.value as any)}
            >
              <option value="ALL">All Stages</option>
              <option value="LEAD">Lead</option>
              <option value="OPPORTUNITY">Opportunity</option>
              <option value="NEGOTIATION">Negotiation</option>
              <option value="WON">Won</option>
              <option value="LOST">Lost</option>
            </select>

            <select
              value={leadSourceFilter}
              onChange={e => setLeadSourceFilter(e.target.value)}
            >
              <option value="ALL">All Sources</option>
              {SOURCES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>

            {(leadStageFilter !== 'ALL' || leadSourceFilter !== 'ALL' || leadSearch) && (
              <button
                onClick={() => { setLeadStageFilter('ALL'); setLeadSourceFilter('ALL'); setLeadSearch('') }}
                className="btn btn-ghost btn-sm"
                style={{ height: 30, padding: '0 8px', fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 4, flex: '0 0 auto' }}
              >
                <RotateCcw size={11} /> Reset
              </button>
            )}
          </div>

          {/* Leads Table */}
          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden' }}>
            {filteredLeads.length === 0 ? (
              <div style={{ padding: 40, textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 13 }}>
                No sales leads match your filters.
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
                      <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Customer</th>
                      <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Stage</th>
                      <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Product Interest</th>
                      <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Est. Value</th>
                      <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Score</th>
                      <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Source</th>
                      <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Assigned To</th>
                      <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Follow-Up</th>
                      <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLeads.map(lead => {
                      const sc = STAGE_CONFIG[lead.stage]
                      const scoreColor = lead.leadScore >= 80 ? 'hsl(142, 70%, 42%)' : lead.leadScore >= 50 ? 'hsl(var(--primary))' : 'hsl(var(--destructive))'
                      const isPast = lead.nextFollowUp && new Date(lead.nextFollowUp) < new Date()

                      return (
                        <tr
                          key={lead.id}
                          style={{ borderBottom: '1px solid var(--color-border)', transition: 'background 0.15s' }}
                          onMouseEnter={e => e.currentTarget.style.background = 'hsl(var(--muted) / 0.4)'}
                          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                        >
                          <td style={{ padding: '12px 14px' }}>
                            <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{lead.customerName}</div>
                            <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>{lead.mobile}</div>
                            {lead.customerId && (
                              <div style={{ marginTop: 3 }}>
                                <span style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 3,
                                  fontSize: 10,
                                  fontWeight: 700,
                                  padding: '1px 6px',
                                  borderRadius: 4,
                                  background: 'color-mix(in srgb, hsl(142, 70%, 42%) 14%, transparent)',
                                  color: 'hsl(142, 70%, 42%)',
                                  border: '1px solid color-mix(in srgb, hsl(142, 70%, 42%) 30%, transparent)'
                                }}>
                                  <Check size={10} /> Registered Client
                                </span>
                              </div>
                            )}
                          </td>

                          <td style={{ padding: '12px 14px' }}>
                            <span style={{
                              padding: '2px 8px',
                              borderRadius: 4,
                              fontSize: 11,
                              fontWeight: 700,
                              background: sc.bg,
                              color: sc.color,
                              border: `1px solid ${sc.border}`
                            }}>
                              {sc.label}
                            </span>
                          </td>

                          <td style={{ padding: '12px 14px', fontSize: 12.5, color: 'var(--color-foreground)', maxWidth: 200 }}>
                            <div>{lead.productInterest}</div>
                            {(lead.productId || lead.productSku || productList.some(pr => pr.name.toLowerCase() === (lead.productInterest || '').toLowerCase())) && (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 3 }}>
                                {lead.productSku && (
                                  <span style={{ fontSize: 10.5, fontWeight: 600, background: 'hsl(var(--muted))', padding: '1px 5px', borderRadius: 4, color: 'var(--color-foreground)' }}>
                                    🏷️ {lead.productSku}
                                  </span>
                                )}
                                <button
                                  onClick={() => {
                                    const p = productList.find(pr =>
                                      (lead.productId && pr.id === lead.productId) ||
                                      (lead.productSku && pr.sku === lead.productSku) ||
                                      (lead.productInterest && pr.name.toLowerCase() === lead.productInterest.toLowerCase())
                                    )
                                    if (p) {
                                      setInspectingProduct(p)
                                    } else if (lead.productInterest) {
                                      setInspectingProduct({
                                        id: lead.productId || 'temp-id',
                                        sku: lead.productSku || 'INTEREST',
                                        name: lead.productInterest,
                                        sellingPrice: lead.estimatedValue || 0,
                                        category: 'Jewellery',
                                        metalType: 'Gold',
                                        purity: '22K',
                                        grossWeight: 0,
                                        netWeight: 0,
                                        isActive: true,
                                      } as any)
                                    }
                                  }}
                                  title="Inspect Showroom Product"
                                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: '#2563eb', display: 'flex', alignItems: 'center', gap: 3, fontSize: 11 }}
                                >
                                  <Eye size={12} />
                                  <span>View Product</span>
                                </button>
                              </div>
                            )}
                            {lead.notes && (
                              <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', marginTop: 3, lineHeight: 1.3 }}>
                                {lead.notes}
                              </div>
                            )}
                          </td>

                          <td style={{ padding: '12px 14px', fontWeight: 600, fontSize: 13 }}>
                            {lead.estimatedValue ? fmt(lead.estimatedValue) : '—'}
                          </td>

                          <td style={{ padding: '12px 14px' }}>
                            <span style={{ fontWeight: 700, color: scoreColor, fontSize: 13 }}>{lead.leadScore}</span>
                          </td>

                          <td style={{ padding: '12px 14px', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                            {SOURCES.find(s => s.id === lead.source)?.label || lead.source}
                          </td>

                          <td style={{ padding: '12px 14px', fontSize: 12, color: 'var(--color-foreground)' }}>
                            {lead.assignedTo}
                          </td>

                          <td style={{ padding: '12px 14px', fontSize: 12, color: isPast ? 'hsl(var(--destructive))' : 'var(--color-muted-foreground)', fontWeight: isPast ? 600 : 400 }}>
                            {lead.nextFollowUp ? new Date(lead.nextFollowUp).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                          </td>

                          <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
                              {lead.stage !== 'WON' && lead.stage !== 'LOST' && (
                                <>
                                  <button
                                    onClick={() => handleAdvanceStage(lead.id)}
                                    title="Advance Stage"
                                    className="btn btn-secondary btn-sm"
                                    style={{ padding: '4px 6px', fontSize: 11, display: 'flex', alignItems: 'center', gap: 3 }}
                                  >
                                    <span>Advance</span>
                                    <ArrowRight size={11} />
                                  </button>
                                  <button
                                    onClick={() => {
                                      setConvertingLead(lead)
                                      setConvertInvoiceId('')
                                      setConvertRevenue(0)
                                      setConvertNotes('')
                                    }}
                                    title="Convert Lead to Won Sale with Sales Invoice"
                                    className="btn btn-sm"
                                    style={{ padding: '4px 8px', fontSize: 11, fontWeight: 700, background: 'color-mix(in srgb, hsl(142, 70%, 42%) 16%, transparent)', color: 'hsl(142, 70%, 42%)', border: '1px solid color-mix(in srgb, hsl(142, 70%, 42%) 35%, transparent)', display: 'flex', alignItems: 'center', gap: 3 }}
                                  >
                                    <CheckCircle2 size={11} />
                                    <span>Won / Convert</span>
                                  </button>
                                </>
                              )}
                              {lead.stage === 'WON' && (
                                <span style={{ fontSize: 11, fontWeight: 700, color: 'hsl(142, 70%, 42%)', display: 'flex', alignItems: 'center', gap: 3 }}>
                                  <Check size={12} /> Won
                                </span>
                              )}
                              <button
                                onClick={() => {
                                  deleteLeadMutation.mutate(lead.id, { onError: () => {} })
                                  setLeads(prev => prev.filter(l => l.id !== lead.id))
                                  toast.success(`Lead '${lead.customerName}' removed`)
                                }}
                                title="Delete Lead"
                                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'hsl(var(--destructive))', padding: 4 }}
                              >
                                <Trash2 size={13} />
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
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────────
          TAB 2: CUSTOMER FEEDBACK & COMPLAINTS
         ──────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'FEEDBACK' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Feedback KPI Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 16px' }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 6 }}>Total Feedback</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-foreground)' }}>{feedbackStats.total}</div>
              <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 4 }}>Customer reviews logged</div>
            </div>

            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 16px' }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 6 }}>Average Satisfaction</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: '#f59e0b', display: 'flex', alignItems: 'center', gap: 4 }}>
                <span>⭐ {feedbackStats.avgRating}</span>
                <span style={{ fontSize: 13, color: 'var(--color-muted-foreground)', fontWeight: 500 }}>/ 5.0</span>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 4 }}>Overall customer sentiment</div>
            </div>

            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 16px' }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 6 }}>Open Issues</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: feedbackStats.openCount > 0 ? 'hsl(var(--destructive))' : 'hsl(142, 70%, 42%)' }}>
                {feedbackStats.openCount}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 4 }}>Pending investigation / repair</div>
            </div>

            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 16px' }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 6 }}>Resolution Rate</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: 'hsl(142, 70%, 42%)' }}>{feedbackStats.resolutionRate}%</div>
              <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 4 }}>{feedbackStats.resolvedCount} tickets closed</div>
            </div>
          </div>

          {/* Feedback Filter Bar - Compact, clean, single-row toolbar */}
          <div className="crm-filter-bar">
            <div className="search-container">
              <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)', pointerEvents: 'none' }} />
              <input
                type="text"
                placeholder="Search ticket #, customer, feedback..."
                value={feedbackSearch}
                onChange={e => setFeedbackSearch(e.target.value)}
              />
              {feedbackSearch && (
                <button
                  onClick={() => setFeedbackSearch('')}
                  style={{ position: 'absolute', right: 7, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 2, display: 'flex' }}
                  title="Clear search"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <select
              value={feedbackStatusFilter}
              onChange={e => setFeedbackStatusFilter(e.target.value as any)}
            >
              <option value="ALL">All Statuses</option>
              <option value="OPEN">Open</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="RESOLVED">Resolved</option>
              <option value="CLOSED">Closed</option>
            </select>

            <select
              value={feedbackCategoryFilter}
              onChange={e => setFeedbackCategoryFilter(e.target.value)}
            >
              <option value="ALL">All Categories</option>
              {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>

            {(feedbackStatusFilter !== 'ALL' || feedbackCategoryFilter !== 'ALL' || feedbackSearch) && (
              <button
                onClick={() => { setFeedbackStatusFilter('ALL'); setFeedbackCategoryFilter('ALL'); setFeedbackSearch('') }}
                className="btn btn-ghost btn-sm"
                style={{ height: 30, padding: '0 8px', fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 4, flex: '0 0 auto' }}
              >
                <RotateCcw size={11} /> Reset
              </button>
            )}
          </div>

          {/* Feedback Table */}
          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden' }}>
            {isLoadingFeedbacks ? (
              <div style={{ padding: 40, textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 13 }}>
                Loading customer feedback records...
              </div>
            ) : filteredFeedback.length === 0 ? (
              <div style={{ padding: 40, textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 13 }}>
                No feedback tickets match your filters. Click <strong>Generate Feedback Link / QR</strong> to invite customers to submit genuine reviews.
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
                      <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Ticket # & Date</th>
                      <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Customer</th>
                      <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Rating</th>
                      <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Category</th>
                      <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Type</th>
                      <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Priority</th>
                      <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Status</th>
                      <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Customer Feedback</th>
                      <th style={{ padding: '10px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredFeedback.map(fb => {
                      const pc = PRIORITY_CONFIG[fb.priority] || PRIORITY_CONFIG.MEDIUM
                      let statusBadge = {
                        bg: 'rgba(56, 189, 248, 0.12)',
                        color: '#38bdf8',
                        border: '1px solid rgba(56, 189, 248, 0.28)',
                        label: fb.status
                      }
                      if (fb.status === 'RESOLVED' || fb.status === 'CLOSED') {
                        statusBadge = {
                          bg: 'rgba(16, 185, 129, 0.12)',
                          color: '#34d399',
                          border: '1px solid rgba(16, 185, 129, 0.28)',
                          label: fb.status === 'RESOLVED' ? 'Resolved' : 'Closed'
                        }
                      } else if (fb.status === 'OPEN') {
                        statusBadge = {
                          bg: 'rgba(239, 68, 68, 0.12)',
                          color: '#f87171',
                          border: '1px solid rgba(239, 68, 68, 0.28)',
                          label: 'Open'
                        }
                      } else if (fb.status === 'IN_PROGRESS') {
                        statusBadge = {
                          bg: 'rgba(245, 158, 11, 0.12)',
                          color: '#fbbf24',
                          border: '1px solid rgba(245, 158, 11, 0.28)',
                          label: 'In Progress'
                        }
                      }

                      const isComplaint = fb.feedbackType === 'COMPLAINT' || fb.rating <= 2

                      return (
                        <tr
                          key={fb.id}
                          style={{ borderBottom: '1px solid var(--color-border)', transition: 'background 0.15s' }}
                          onMouseEnter={e => e.currentTarget.style.background = 'hsl(var(--muted) / 0.4)'}
                          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                        >
                          <td style={{ padding: '12px 14px' }}>
                            <div style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: 12 }}>
                              {fb.ticketNumber}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                              {formatDate(fb.submittedAt || fb.createdAt)}
                            </div>
                          </td>

                          <td style={{ padding: '12px 14px' }}>
                            <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{fb.customerName}</div>
                            <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>{fb.customerMobile}</div>
                            {fb.invoiceNumber && (
                              <div style={{ marginTop: 3 }}>
                                <span style={{ fontSize: 10.5, fontWeight: 600, background: 'hsl(var(--muted))', padding: '1px 5px', borderRadius: 4, color: 'var(--color-foreground)' }}>
                                  🧾 {fb.invoiceNumber}
                                </span>
                              </div>
                            )}
                          </td>

                          <td style={{ padding: '12px 14px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 2, color: '#f59e0b' }}>
                              {[1, 2, 3, 4, 5].map(star => (
                                <Star
                                  key={star}
                                  size={13}
                                  fill={star <= fb.rating ? '#f59e0b' : 'none'}
                                  color={star <= fb.rating ? '#f59e0b' : '#d1d5db'}
                                />
                              ))}
                              <span style={{ fontSize: 11.5, fontWeight: 700, color: '#f59e0b', marginLeft: 4 }}>
                                {fb.rating}.0
                              </span>
                            </div>
                          </td>

                          <td style={{ padding: '12px 14px', fontSize: 12 }}>
                            {CATEGORY_LABELS[fb.category] || fb.category}
                          </td>

                          <td style={{ padding: '12px 14px' }}>
                            <span style={{
                              fontSize: 10.5,
                              fontWeight: 700,
                              padding: '2px 7px',
                              borderRadius: 4,
                              background: isComplaint ? 'rgba(239, 68, 68, 0.12)' : 'rgba(16, 185, 129, 0.12)',
                              color: isComplaint ? '#f87171' : '#34d399',
                              border: `1px solid ${isComplaint ? 'rgba(239, 68, 68, 0.28)' : 'rgba(16, 185, 129, 0.28)'}`
                            }}>
                              {isComplaint ? '⚠️ Complaint' : '⭐ Review'}
                            </span>
                          </td>

                          <td style={{ padding: '12px 14px' }}>
                            <span style={{
                              fontSize: 10.5,
                              fontWeight: 700,
                              padding: '2px 6px',
                              borderRadius: 4,
                              background: pc.bg,
                              color: pc.color,
                              border: `1px solid ${pc.border}`
                            }}>
                              {pc.label}
                            </span>
                          </td>

                          <td style={{ padding: '12px 14px' }}>
                            <span style={{
                              fontSize: 11,
                              fontWeight: 600,
                              padding: '2px 8px',
                              borderRadius: 10,
                              background: statusBadge.bg,
                              color: statusBadge.color,
                              border: statusBadge.border
                            }}>
                              {statusBadge.label}
                            </span>
                          </td>

                          <td style={{ padding: '12px 14px', fontSize: 12, color: 'var(--color-foreground)', maxWidth: 240 }}>
                            <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={fb.feedbackComments || ''}>
                              {fb.feedbackComments || <span style={{ color: 'var(--color-muted-foreground)', opacity: 0.65 }}>No comments provided</span>}
                            </div>
                            <div style={{ display: 'flex', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                              {fb.internalNotes && (
                                <span style={{ fontSize: 10, background: 'hsl(var(--muted))', padding: '1px 5px', borderRadius: 3, color: 'var(--color-muted-foreground)' }}>
                                  🔒 Internal Notes
                                </span>
                              )}
                              {fb.staffResponse && (
                                <span style={{ fontSize: 10, background: 'color-mix(in srgb, hsl(142, 70%, 42%) 14%, transparent)', padding: '1px 5px', borderRadius: 3, color: 'hsl(142, 70%, 42%)' }}>
                                  ✓ Responded
                                </span>
                              )}
                            </div>
                          </td>

                          <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
                              <button
                                onClick={() => setQrPreviewItem(fb)}
                                title="View Link / QR Code"
                                className="btn btn-ghost btn-sm"
                                style={{ padding: '3px 6px', color: 'var(--color-muted-foreground)' }}
                              >
                                <QrCode size={13} />
                              </button>
                              <button
                                onClick={() => {
                                  setResolvingFeedback(fb)
                                  setManageStatus(fb.status)
                                  setManagePriority(fb.priority)
                                  setManageAssignee(fb.assignedToEmployeeName || '')
                                  setManageInternalNotes(fb.internalNotes || '')
                                  setManageStaffResponse(fb.staffResponse || '')
                                  setModalTab('MANAGE')
                                }}
                                className="btn btn-secondary btn-sm"
                                style={{ padding: '3px 8px', fontSize: 11.5 }}
                              >
                                Manage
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
        </div>
      )}

      {/* New Lead Modal */}
      {showNewLeadModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(2px)' }}>
          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, width: 520, maxWidth: '92vw', maxHeight: '90vh', overflowY: 'auto', padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>Add New Sales Lead</h3>
              <button onClick={() => { setShowNewLeadModal(false); setSelectedWarehouseId('') }} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={15} /></button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {/* Registered Customer Selection & Auto-fill */}
              <div>
                <label htmlFor="crm-lead-customer-select" style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  Select Registered Customer (Optional Auto-Fill)
                </label>
                <select
                  id="crm-lead-customer-select"
                  aria-label="Select Registered Customer"
                  value={newLeadForm.customerId}
                  onChange={e => {
                    const cid = e.target.value
                    if (!cid) {
                      setNewLeadForm(p => ({ ...p, customerId: '' }))
                      return
                    }
                    const cust = customerList.find(c => c.id === cid)
                    if (cust) {
                      setNewLeadForm(p => ({
                        ...p,
                        customerId: cust.id,
                        customerName: formatCustomerName(cust),
                        mobile: cust.mobile || '',
                      }))
                    }
                  }}
                  style={{ width: '100%', padding: '7px 10px', fontSize: 12.5, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)' }}
                >
                  <option value="">— Walk-in / New Customer (Type below) —</option>
                  {customerList.map(c => (
                    <option key={c.id} value={c.id}>
                      {formatCustomerName(c)} ({c.mobile || 'No Phone'}) {c.city ? `— ${c.city}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Verified Customer Card */}
              {selectedCustomer && (
                <div style={{
                  padding: '10px 12px',
                  borderRadius: 6,
                  background: 'color-mix(in srgb, hsl(142, 70%, 42%) 10%, transparent)',
                  border: '1px solid color-mix(in srgb, hsl(142, 70%, 42%) 25%, transparent)',
                  fontSize: 12,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ width: 26, height: 26, borderRadius: '50%', background: 'hsl(142, 70%, 42%)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700 }}>
                      ✓
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, color: 'var(--color-foreground)' }}>
                        Verified Customer: {formatCustomerName(selectedCustomer)}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'flex', gap: 10, marginTop: 2 }}>
                        {selectedCustomer.city && <span>📍 {selectedCustomer.city}</span>}
                        <span>💰 Outstanding: ₹{(selectedCustomer.outstanding || 0).toLocaleString('en-IN')}</span>
                        <span>⭐ Loyalty: {selectedCustomer.loyaltyPoints || 0} pts</span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setNewLeadForm(p => ({ ...p, customerId: '', customerName: '', mobile: '' }))}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', fontSize: 11 }}
                  >
                    Clear
                  </button>
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Customer Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Ramesh Chandra"
                  value={newLeadForm.customerName}
                  onChange={e => setNewLeadForm(p => ({ ...p, customerName: e.target.value, customerId: '' }))}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', fontSize: 13, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)' }}
                />
                {/* Suggestions when typing name if not yet linked */}
                {matchingCustomerSuggestions.length > 0 && (
                  <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Existing Customer Directory Matches:</span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {matchingCustomerSuggestions.slice(0, 3).map(c => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setNewLeadForm(p => ({
                              ...p,
                              customerId: c.id,
                              customerName: formatCustomerName(c),
                              mobile: c.mobile || '',
                            }))
                          }}
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 11, padding: '3px 8px', borderRadius: 4 }}
                        >
                          + {formatCustomerName(c)} ({c.mobile})
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Mobile Number *</label>
                <input
                  type="text"
                  placeholder="e.g. +91 98765 43210"
                  value={newLeadForm.mobile}
                  onChange={e => setNewLeadForm(p => ({ ...p, mobile: e.target.value }))}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', fontSize: 13, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)' }}
                />
                {/* Suggestions when typing mobile if not yet linked */}
                {matchingMobileSuggestions.length > 0 && (
                  <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Matching Registered Customer:</span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {matchingMobileSuggestions.slice(0, 3).map(c => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setNewLeadForm(p => ({
                              ...p,
                              customerId: c.id,
                              customerName: formatCustomerName(c),
                              mobile: c.mobile || '',
                            }))
                          }}
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 11, padding: '3px 8px', borderRadius: 4 }}
                        >
                          + {formatCustomerName(c)} ({c.mobile})
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Pipeline Stage</label>
                  <select
                    value={newLeadForm.stage}
                    onChange={e => setNewLeadForm(p => ({ ...p, stage: e.target.value as any }))}
                    style={{ width: '100%', padding: '7px 10px', fontSize: 12.5, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)' }}
                  >
                    {STAGES.map(s => <option key={s} value={s}>{STAGE_CONFIG[s].label}</option>)}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Lead Source</label>
                  <select
                    value={newLeadForm.source}
                    onChange={e => setNewLeadForm(p => ({ ...p, source: e.target.value as any }))}
                    style={{ width: '100%', padding: '7px 10px', fontSize: 12.5, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)' }}
                  >
                    {SOURCES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                </div>
              </div>

              {/* Step 1: Warehouse / Showroom Location Selection */}
              <div>
                <label htmlFor="crm-lead-warehouse-select" style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  Select Showroom / Warehouse Location (Customer Visited)
                </label>
                <select
                  id="crm-lead-warehouse-select"
                  aria-label="Select Showroom / Warehouse Location"
                  value={selectedWarehouseId}
                  onChange={e => {
                    const whId = e.target.value
                    setSelectedWarehouseId(whId)
                    setNewLeadForm(p => ({
                      ...p,
                      productId: '',
                      productSku: '',
                      productInterest: p.productId ? '' : p.productInterest,
                      estimatedValue: p.productId ? '' : p.estimatedValue,
                    }))
                  }}
                  style={{ width: '100%', padding: '7px 10px', fontSize: 12.5, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)' }}
                >
                  <option value="">— Step 1: Select showroom / warehouse where customer visited —</option>
                  {warehouseList.map(w => (
                    <option key={w.id} value={w.id}>
                      {w.name} {w.city ? `(${w.city})` : ''}
                    </option>
                  ))}
                </select>
                {selectedWarehouseId && selectedWarehouse && (
                  <div style={{ fontSize: 11, color: '#2563eb', marginTop: 3, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Store size={12} />
                    <span>Selected Showroom: {selectedWarehouse.name} ({availableProducts.length} product{availableProducts.length === 1 ? '' : 's'} available)</span>
                  </div>
                )}
              </div>

              {/* Step 2: Product Catalog Selection & Auto-fill */}
              <div>
                <label htmlFor="crm-lead-product-select" style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  Select Catalog Product (Optional Showroom Inspection)
                </label>
                <select
                  id="crm-lead-product-select"
                  aria-label="Select Catalog Product"
                  value={newLeadForm.productId}
                  disabled={!selectedWarehouseId && warehouseList.length > 0}
                  onChange={e => {
                    const pid = e.target.value
                    if (!pid) {
                      setNewLeadForm(p => ({ ...p, productId: '', productSku: '' }))
                      return
                    }
                    const prod = availableProducts.find(p => p.id === pid) || productList.find(p => p.id === pid)
                    if (prod) {
                      setNewLeadForm(p => ({
                        ...p,
                        productId: prod.id,
                        productSku: prod.sku,
                        productInterest: `${prod.name} (${prod.sku})`,
                        estimatedValue: String(prod.sellingPrice || prod.costPrice || ''),
                      }))
                    }
                  }}
                  style={{
                    width: '100%',
                    padding: '7px 10px',
                    fontSize: 12.5,
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: (!selectedWarehouseId && warehouseList.length > 0) ? 'hsl(var(--muted) / 0.5)' : 'var(--color-background)',
                    color: 'var(--color-foreground)',
                    cursor: (!selectedWarehouseId && warehouseList.length > 0) ? 'not-allowed' : 'pointer'
                  }}
                >
                  {!selectedWarehouseId && warehouseList.length > 0 ? (
                    <option value="">— Please select a warehouse above first to choose product —</option>
                  ) : (
                    <option value="">— Select an active showroom product or type interest below —</option>
                  )}
                  {availableProducts.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name} [{p.sku}] — ₹{(p.sellingPrice || 0).toLocaleString('en-IN')} {p.purity ? `(${p.purity})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {/* Product Inspection Card */}
              {selectedProduct && (
                <div style={{
                  padding: '10px 12px',
                  borderRadius: 6,
                  background: 'color-mix(in srgb, #2563eb 8%, transparent)',
                  border: '1px solid color-mix(in srgb, #2563eb 20%, transparent)',
                  fontSize: 12,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Package size={20} style={{ color: '#2563eb', flexShrink: 0 }} />
                    <div>
                      <div style={{ fontWeight: 700, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span>{selectedProduct.name}</span>
                        <span style={{ fontSize: 11, background: 'hsl(var(--muted))', padding: '1px 5px', borderRadius: 3 }}>
                          {selectedProduct.sku}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'flex', gap: 8, marginTop: 2, flexWrap: 'wrap' }}>
                        {selectedWarehouse && (
                          <span style={{ color: '#2563eb', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                            <Store size={11} /> Showroom: {selectedWarehouse.name}
                          </span>
                        )}
                        {selectedProduct.metalType && <span>Metal: {selectedProduct.metalType}</span>}
                        {selectedProduct.purity && <span>Purity: {selectedProduct.purity}</span>}
                        {selectedProduct.grossWeight && <span>Weight: <span>{selectedProduct.grossWeight}g</span></span>}
                        <span>Price: ₹{(selectedProduct.sellingPrice || 0).toLocaleString('en-IN')}</span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectingProduct(selectedProduct)}
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: 11.5, padding: '3px 8px', display: 'flex', alignItems: 'center', gap: 4 }}
                  >
                    <Eye size={12} />
                    <span>See Product Details</span>
                  </button>
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Product Interest</label>
                <input
                  type="text"
                  placeholder="e.g. 22K Gold Antique Choker"
                  value={newLeadForm.productInterest}
                  onChange={e => setNewLeadForm(p => ({ ...p, productInterest: e.target.value }))}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', fontSize: 13, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Est. Budget / Value (₹)</label>
                  <input
                    type="number"
                    placeholder="e.g. 150000"
                    value={newLeadForm.estimatedValue}
                    onChange={e => setNewLeadForm(p => ({ ...p, estimatedValue: e.target.value }))}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', fontSize: 13, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Next Follow-Up</label>
                  <input
                    type="date"
                    value={newLeadForm.nextFollowUp}
                    onChange={e => setNewLeadForm(p => ({ ...p, nextFollowUp: e.target.value }))}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '6px 10px', fontSize: 12.5, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Assigned Salesperson</label>
                <select
                  value={newLeadForm.assignedTo}
                  onChange={e => setNewLeadForm(p => ({ ...p, assignedTo: e.target.value }))}
                  style={{ width: '100%', padding: '7px 10px', fontSize: 12.5, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)' }}
                >
                  {USERS.map(u => <option key={u} value={u}>{u}</option>)}
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
              <button onClick={() => { setShowNewLeadModal(false); setSelectedWarehouseId('') }} className="btn btn-secondary btn-sm">Cancel</button>
              <button onClick={handleCreateLead} className="btn btn-primary btn-sm">Create Lead</button>
            </div>
          </div>
        </div>
      )}

      {/* Generate Customer Feedback Link / QR Modal */}
      {showGenerateLinkModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(3px)' }}>
          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 10, width: 520, maxWidth: '94vw', maxHeight: '90vh', overflowY: 'auto', padding: 22, boxShadow: '0 10px 30px rgba(0,0,0,0.2)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ width: 32, height: 32, borderRadius: 8, background: 'color-mix(in srgb, #2563eb 15%, transparent)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#2563eb' }}>
                  <QrCode size={18} />
                </div>
                <div>
                  <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Customer Feedback Link & QR</h3>
                  <p style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>Generate a secure mobile feedback link for genuine customer ratings</p>
                </div>
              </div>
              <button onClick={() => setShowGenerateLinkModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}><X size={16} /></button>
            </div>

            {/* Authenticity Policy Banner */}
            <div style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 8,
              padding: '10px 12px',
              borderRadius: 6,
              background: 'color-mix(in srgb, #2563eb 10%, transparent)',
              border: '1px solid color-mix(in srgb, #2563eb 25%, transparent)',
              marginBottom: 16,
              fontSize: 12,
              color: 'var(--color-foreground)'
            }}>
              <Lock size={15} style={{ color: '#2563eb', flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Customer Authenticity Guarantee:</strong> Feedback and star ratings can only be submitted by customers on their own mobile devices. Staff members cannot rate purchases or log feedback on a customer's behalf.
              </div>
            </div>

            {!generatedLinkData ? (
              <form onSubmit={handleGenerateLinkSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {/* Select from existing customers if available */}
                {customerList.length > 0 && (
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Select Registered Customer (Optional)</label>
                    <select
                      value={linkCustomerId}
                      onChange={e => {
                        const cid = e.target.value
                        setLinkCustomerId(cid)
                        if (cid) {
                          const cust = customerList.find(c => c.id === cid)
                          if (cust) {
                            setLinkCustomerName(formatCustomerName(cust))
                            setLinkCustomerMobile(cust.mobile || '')
                            setLinkCustomerEmail(cust.email || '')
                          }
                        } else {
                          setLinkInvoiceId('')
                          setLinkInvoiceNumber('')
                          setLinkSelectedProductText('')
                        }
                      }}
                      style={{ width: '100%', padding: '7px 10px', fontSize: 12.5, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)' }}
                    >
                      <option value="">— Choose a customer from CRM or type manually below —</option>
                      {customerList.map(c => (
                        <option key={c.id} value={c.id}>
                          {formatCustomerName(c)} ({c.mobile})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Customer Recent Purchases / Invoices */}
                {linkCustomerId && (
                  <div style={{ background: 'color-mix(in srgb, var(--color-background) 70%, transparent)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <ShoppingBag size={15} style={{ color: 'hsl(var(--primary))' }} />
                        <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--color-foreground)' }}>
                          Customer Recent Purchases ({customerInvoices.length})
                        </span>
                      </div>
                      {linkInvoiceId && (
                        <button
                          type="button"
                          onClick={() => {
                            setLinkInvoiceId('')
                            setLinkInvoiceNumber('')
                            setLinkSelectedProductText('')
                          }}
                          style={{ background: 'none', border: 'none', color: 'hsl(var(--primary))', fontSize: 11, cursor: 'pointer', textDecoration: 'underline' }}
                        >
                          Clear (General Store Visit)
                        </button>
                      )}
                    </div>

                    {isLoadingCustomerInvoices ? (
                      <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', padding: '10px 0', textAlign: 'center' }}>
                        Loading customer purchase records...
                      </div>
                    ) : customerInvoices.length > 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 180, overflowY: 'auto', paddingRight: 4 }}>
                        {customerInvoices.map(inv => {
                          const isSelected = linkInvoiceId === inv.id || linkInvoiceNumber === inv.invoiceNumber
                          const itemsSummary = inv.items && inv.items.length > 0
                            ? inv.items.map(it => `${it.name}${it.grossWeight ? ` (${it.grossWeight}g)` : ''}`).join(', ')
                            : 'Jewellery Purchase'
                          return (
                            <div
                              key={inv.id}
                              onClick={() => {
                                setLinkInvoiceId(inv.id)
                                setLinkInvoiceNumber(inv.invoiceNumber)
                                setLinkSelectedProductText(itemsSummary)
                              }}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '8px 12px',
                                borderRadius: 6,
                                border: isSelected ? '2px solid hsl(var(--primary))' : '1px solid var(--color-border)',
                                background: isSelected ? 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)' : 'var(--color-card)',
                                cursor: 'pointer',
                                transition: 'all 0.15s ease',
                              }}
                            >
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <span style={{ fontWeight: 700, fontSize: 12.5, color: isSelected ? 'hsl(var(--primary))' : 'var(--color-foreground)' }}>
                                    {inv.invoiceNumber}
                                  </span>
                                  <span style={{ fontSize: 10, background: 'hsl(var(--muted))', padding: '1px 5px', borderRadius: 4, color: 'var(--color-muted-foreground)' }}>
                                    {inv.invoiceDate ? new Date(inv.invoiceDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : ''}
                                  </span>
                                  <span style={{ fontSize: 10, fontWeight: 700, color: inv.status === 'PAID' ? 'hsl(142, 70%, 42%)' : '#f59e0b' }}>
                                    {inv.status}
                                  </span>
                                </div>
                                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 4 }}>
                                  <Tag size={10} />
                                  <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 260 }}>
                                    {itemsSummary}
                                  </span>
                                </div>
                              </div>

                              <div style={{ textAlign: 'right' }}>
                                <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--color-foreground)' }}>
                                  ₹{Number(inv.grandTotal).toLocaleString('en-IN')}
                                </div>
                                {isSelected ? (
                                  <span style={{ fontSize: 10.5, fontWeight: 700, color: 'hsl(var(--primary))', display: 'flex', alignItems: 'center', gap: 3, justifyContent: 'flex-end', marginTop: 2 }}>
                                    <CheckCircle2 size={11} /> Selected
                                  </span>
                                ) : (
                                  <span style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>Click to link</span>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', padding: '10px 12px', background: 'var(--color-card)', borderRadius: 6, border: '1px dashed var(--color-border)' }}>
                        No prior purchase invoices on record for this customer. Feedback link will be created for showroom consultation / store visit.
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Customer Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Sangeetha Natarajan"
                    value={linkCustomerName}
                    onChange={e => setLinkCustomerName(e.target.value)}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px', fontSize: 13, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Customer Mobile *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 9876543210"
                      value={linkCustomerMobile}
                      onChange={e => setLinkCustomerMobile(e.target.value)}
                      style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px', fontSize: 13, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Customer Email (Optional)</label>
                    <input
                      type="email"
                      placeholder="e.g. customer@example.com"
                      value={linkCustomerEmail}
                      onChange={e => setLinkCustomerEmail(e.target.value)}
                      style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px', fontSize: 13, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)' }}
                    />
                  </div>
                </div>

                {/* Optional Invoice linking */}
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Linked Purchase Invoice (Optional)</label>
                  {invoiceList.length > 0 ? (
                    <select
                      value={linkInvoiceId}
                      onChange={e => {
                        const invId = e.target.value
                        setLinkInvoiceId(invId)
                        const inv = invoiceList.find(i => i.id === invId)
                        setLinkInvoiceNumber(inv ? inv.invoiceNumber : '')
                        if (inv) {
                          const itemsSummary = inv.items && inv.items.length > 0
                            ? inv.items.map(it => `${it.name}${it.grossWeight ? ` (${it.grossWeight}g)` : ''}`).join(', ')
                            : ''
                          setLinkSelectedProductText(itemsSummary)
                        }
                      }}
                      style={{ width: '100%', padding: '7px 10px', fontSize: 12.5, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', marginBottom: 6 }}
                    >
                      <option value="">— Select an invoice or enter number manually —</option>
                      {invoiceList.slice(0, 30).map(inv => (
                        <option key={inv.id} value={inv.id}>
                          {inv.invoiceNumber} — ₹{inv.grandTotal.toLocaleString('en-IN')} ({inv.customer ? `${inv.customer.firstName} ${inv.customer.lastName}` : 'Walk-in'})
                        </option>
                      ))}
                    </select>
                  ) : null}
                  <input
                    type="text"
                    placeholder="Or enter Invoice # e.g. INV-2026-0042"
                    value={linkInvoiceNumber}
                    onChange={e => setLinkInvoiceNumber(e.target.value)}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', fontSize: 12.5, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)' }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
                  <button type="button" onClick={() => setShowGenerateLinkModal(false)} className="btn btn-secondary btn-sm">Cancel</button>
                  <button
                    type="submit"
                    disabled={generateLinkMutation.isPending}
                    className="btn btn-primary btn-sm"
                    style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                  >
                    <QrCode size={14} />
                    <span>{generateLinkMutation.isPending ? 'Generating...' : 'Generate Link & QR'}</span>
                  </button>
                </div>
              </form>
            ) : (
              /* Success / Result View */
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{
                  padding: '14px 16px',
                  borderRadius: 8,
                  background: 'color-mix(in srgb, hsl(142, 70%, 42%) 12%, transparent)',
                  border: '1px solid color-mix(in srgb, hsl(142, 70%, 42%) 30%, transparent)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10
                }}>
                  <CheckCircle2 size={20} style={{ color: 'hsl(142, 70%, 42%)', flexShrink: 0 }} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--color-foreground)' }}>
                      Feedback Link & Ticket Created!
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                      Ticket #{generatedLinkData.ticketNumber} for {generatedLinkData.customerName} ({generatedLinkData.customerMobile})
                    </div>
                    {generatedLinkData.invoiceNumber && (
                      <div style={{ fontSize: 11.5, color: 'hsl(var(--primary))', marginTop: 3, fontWeight: 600 }}>
                        Linked Invoice: {generatedLinkData.invoiceNumber}
                        {generatedLinkData.productName ? ` · ${generatedLinkData.productName}` : ''}
                      </div>
                    )}
                  </div>
                </div>

                {/* Multi-Channel Dispatch ("like a hiring link send") */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 12, background: 'var(--color-background)', borderRadius: 8, border: '1px solid var(--color-border)' }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span>Direct Customer Dispatch Channels</span>
                    <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 400 }}>Automated delivery with audit tracking</span>
                  </div>

                  {/* WhatsApp Channel */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', background: 'var(--color-card)', borderRadius: 6, border: '1px solid var(--color-border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{ width: 32, height: 32, borderRadius: 6, background: '#25D36622', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#25D366' }}>
                        <MessageCircle size={18} />
                      </div>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--color-foreground)' }}>WhatsApp</span>
                          <span style={{
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '1px 6px',
                            borderRadius: 4,
                            background: linkWhatsappStatus === 'SENT' ? 'color-mix(in srgb, hsl(142, 70%, 42%) 15%, transparent)' : 'hsl(var(--muted))',
                            color: linkWhatsappStatus === 'SENT' ? 'hsl(142, 70%, 42%)' : 'var(--color-muted-foreground)',
                          }}>
                            {linkWhatsappStatus === 'SENT' ? 'SENT' : 'READY TO SEND'}
                          </span>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                          {generatedLinkData.customerMobile}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={linkWhatsappCooldown > 0 || linkSendingWhatsapp}
                      onClick={handleSendWhatsApp}
                      className="btn btn-secondary btn-sm"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        background: linkWhatsappCooldown > 0 ? 'var(--color-muted)' : '#25D366',
                        color: linkWhatsappCooldown > 0 ? 'var(--color-muted-foreground)' : '#ffffff',
                        border: 'none',
                        fontWeight: 600,
                        fontSize: 11.5,
                      }}
                    >
                      <Share2 size={13} />
                      <span>
                        {linkWhatsappCooldown > 0
                          ? `Resend in ${linkWhatsappCooldown}s`
                          : linkSendingWhatsapp
                          ? 'Sending...'
                          : 'WhatsApp Share'}
                      </span>
                    </button>
                  </div>

                  {/* Email Channel */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', background: 'var(--color-card)', borderRadius: 6, border: '1px solid var(--color-border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, marginRight: 10 }}>
                      <div style={{ width: 32, height: 32, borderRadius: 6, background: '#3b82f622', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#3b82f6' }}>
                        <Mail size={18} />
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--color-foreground)' }}>Email Invitation</span>
                          <span style={{
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '1px 6px',
                            borderRadius: 4,
                            background: linkEmailStatus === 'SENT' ? 'color-mix(in srgb, hsl(142, 70%, 42%) 15%, transparent)' : 'hsl(var(--muted))',
                            color: linkEmailStatus === 'SENT' ? 'hsl(142, 70%, 42%)' : 'var(--color-muted-foreground)',
                          }}>
                            {linkEmailStatus === 'SENT' ? 'SENT' : 'READY TO SEND'}
                          </span>
                        </div>
                        {generatedLinkData.customerEmail ? (
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                            {generatedLinkData.customerEmail}
                          </div>
                        ) : (
                          <input
                            type="email"
                            placeholder="Enter customer email to send"
                            value={linkCustomerEmail}
                            onChange={e => setLinkCustomerEmail(e.target.value)}
                            style={{ width: '100%', maxWidth: 220, fontSize: 11, padding: '2px 6px', borderRadius: 4, border: '1px solid var(--color-border)', marginTop: 2, background: 'var(--color-background)', color: 'var(--color-foreground)' }}
                          />
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={linkEmailCooldown > 0 || linkSendingEmail}
                      onClick={handleSendEmail}
                      className="btn btn-secondary btn-sm"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        background: linkEmailCooldown > 0 ? 'var(--color-muted)' : '#3b82f6',
                        color: linkEmailCooldown > 0 ? 'var(--color-muted-foreground)' : '#ffffff',
                        border: 'none',
                        fontWeight: 600,
                        fontSize: 11.5,
                      }}
                    >
                      <Send size={13} />
                      <span>
                        {linkEmailCooldown > 0
                          ? `Resend in ${linkEmailCooldown}s`
                          : linkSendingEmail
                          ? 'Dispatching...'
                          : 'Send via Email'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* QR Code display */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '16px', background: 'var(--color-background)', borderRadius: 8, border: '1px solid var(--color-border)' }}>
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(generatedLinkData.link)}`}
                    alt="Customer Feedback QR Code"
                    style={{ width: 150, height: 150, borderRadius: 4, background: '#ffffff', padding: 8 }}
                  />
                  <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 8, textAlign: 'center' }}>
                    Customer scans with mobile phone camera to rate their purchase
                  </div>
                </div>

                {/* Link input with Copy button */}
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Unique Customer Link</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      type="text"
                      readOnly
                      value={generatedLinkData.link}
                      style={{ flex: 1, padding: '7px 10px', fontSize: 12, fontFamily: 'monospace', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: 'var(--color-foreground)' }}
                    />
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(generatedLinkData.link)
                        toast.success('Link copied to clipboard!')
                      }}
                      className="btn btn-secondary btn-sm"
                      style={{ display: 'flex', alignItems: 'center', gap: 4 }}
                    >
                      <Copy size={13} />
                      <span>Copy</span>
                    </button>
                  </div>
                </div>

                {/* Open Portal button */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 8 }}>
                  <a
                    href={generatedLinkData.link}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-secondary btn-sm"
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, textDecoration: 'none' }}
                  >
                    <ExternalLink size={13} />
                    <span>Open Portal</span>
                  </a>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--color-border)' }}>
                  <button
                    onClick={() => {
                      setGeneratedLinkData(null)
                      setLinkCustomerName('')
                      setLinkCustomerMobile('')
                      setLinkCustomerEmail('')
                      setLinkInvoiceNumber('')
                      setLinkInvoiceId('')
                      setLinkCustomerId('')
                      setLinkSelectedProductText('')
                      setLinkWhatsappCooldown(0)
                      setLinkEmailCooldown(0)
                      setLinkWhatsappStatus('READY')
                      setLinkEmailStatus('READY')
                    }}
                    className="btn btn-ghost btn-sm"
                    style={{ fontSize: 12 }}
                  >
                    + Generate Another Link
                  </button>
                  <button onClick={() => setShowGenerateLinkModal(false)} className="btn btn-primary btn-sm">
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Manage Feedback Ticket Modal */}
      {resolvingFeedback && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(3px)' }}>
          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 10, width: 560, maxWidth: '94vw', maxHeight: '90vh', overflowY: 'auto', padding: 22, boxShadow: '0 10px 30px rgba(0,0,0,0.2)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Ticket {resolvingFeedback.ticketNumber}</h3>
                  <span style={{
                    fontSize: 11,
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: 10,
                    background: resolvingFeedback.status === 'RESOLVED' || resolvingFeedback.status === 'CLOSED'
                      ? 'rgba(16, 185, 129, 0.12)'
                      : 'rgba(239, 68, 68, 0.12)',
                    color: resolvingFeedback.status === 'RESOLVED' || resolvingFeedback.status === 'CLOSED'
                      ? '#34d399'
                      : '#f87171',
                    border: `1px solid ${resolvingFeedback.status === 'RESOLVED' || resolvingFeedback.status === 'CLOSED'
                      ? 'rgba(16, 185, 129, 0.28)'
                      : 'rgba(239, 68, 68, 0.28)'}`
                  }}>
                    {resolvingFeedback.status}
                  </span>
                </div>
                <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
                  Customer: <strong>{resolvingFeedback.customerName}</strong> ({resolvingFeedback.customerMobile})
                </p>
              </div>
              <button onClick={() => setResolvingFeedback(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}><X size={16} /></button>
            </div>

            {/* Modal Navigation Tabs */}
            <div style={{ display: 'flex', borderBottom: '1px solid var(--color-border)', marginBottom: 14 }}>
              <button
                onClick={() => setModalTab('MANAGE')}
                style={{
                  padding: '6px 14px',
                  fontSize: 12.5,
                  fontWeight: 600,
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  borderBottom: modalTab === 'MANAGE' ? '2px solid hsl(var(--primary))' : '2px solid transparent',
                  color: modalTab === 'MANAGE' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)'
                }}
              >
                Manage & Resolve
              </button>
              <button
                onClick={() => setModalTab('AUDIT')}
                style={{
                  padding: '6px 14px',
                  fontSize: 12.5,
                  fontWeight: 600,
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  borderBottom: modalTab === 'AUDIT' ? '2px solid hsl(var(--primary))' : '2px solid transparent',
                  color: modalTab === 'AUDIT' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)'
                }}
              >
                <History size={13} />
                <span>Audit Trail ({auditLogs.length})</span>
              </button>
            </div>

            {modalTab === 'MANAGE' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {/* 🛡️ Immutable Customer Feedback Section */}
                <div style={{
                  padding: 14,
                  borderRadius: 8,
                  background: 'hsl(var(--muted) / 0.5)',
                  border: '1px solid var(--color-border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 700, color: 'var(--color-foreground)' }}>
                      <Lock size={13} style={{ color: '#2563eb' }} />
                      <span>Original Customer Submission (Immutable)</span>
                    </div>
                    <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                      Submitted {formatDateTime(resolvingFeedback.submittedAt || resolvingFeedback.createdAt)}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                      {[1, 2, 3, 4, 5].map(star => (
                        <Star
                          key={star}
                          size={16}
                          fill={star <= resolvingFeedback.rating ? '#f59e0b' : 'none'}
                          color={star <= resolvingFeedback.rating ? '#f59e0b' : '#d1d5db'}
                        />
                      ))}
                      <span style={{ fontSize: 13, fontWeight: 700, color: '#f59e0b', marginLeft: 4 }}>
                        {resolvingFeedback.rating} / 5.0
                      </span>
                    </div>

                    <span style={{ fontSize: 11.5, fontWeight: 600, padding: '2px 8px', borderRadius: 4, background: 'hsl(var(--muted))' }}>
                      {CATEGORY_LABELS[resolvingFeedback.category] || resolvingFeedback.category}
                    </span>

                    {resolvingFeedback.invoiceNumber && (
                      <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 6px', borderRadius: 4, background: 'color-mix(in srgb, #2563eb 12%, transparent)', color: '#2563eb' }}>
                        Verified Invoice: {resolvingFeedback.invoiceNumber}
                      </span>
                    )}
                  </div>

                  <div style={{
                    fontSize: 13,
                    fontStyle: 'italic',
                    color: 'var(--color-foreground)',
                    background: 'var(--color-card)',
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    marginTop: 2
                  }}>
                    "{resolvingFeedback.feedbackComments || 'No written comments provided by customer.'}"
                  </div>

                  <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span>ℹ️ Customer rating and feedback comments cannot be modified by staff.</span>
                  </div>
                </div>

                {/* Staff Management Controls */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Status</label>
                    <select
                      aria-label="Status"
                      value={manageStatus}
                      onChange={e => setManageStatus(e.target.value as any)}
                      style={{ width: '100%', padding: '7px 10px', fontSize: 12.5, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)' }}
                    >
                      <option value="OPEN">Open (Requires Action)</option>
                      <option value="IN_PROGRESS">In Progress (Investigating)</option>
                      <option value="RESOLVED">Resolved (Action Taken)</option>
                      <option value="CLOSED">Closed (Archived)</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Priority</label>
                    <select
                      aria-label="Priority"
                      value={managePriority}
                      onChange={e => setManagePriority(e.target.value as any)}
                      style={{ width: '100%', padding: '7px 10px', fontSize: 12.5, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)' }}
                    >
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                      <option value="URGENT">Urgent</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Assigned Staff</label>
                  <input
                    type="text"
                    placeholder="e.g. Rahul Sharma"
                    value={manageAssignee}
                    onChange={e => setManageAssignee(e.target.value)}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', fontSize: 12.5, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)' }}
                  />
                </div>

                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Internal Staff Resolution Notes</label>
                    <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Private — Staff Only</span>
                  </div>
                  <textarea
                    rows={2}
                    placeholder="Document internal investigation, manufacturer communication, karigar actions... (never visible to customer)"
                    value={manageInternalNotes}
                    onChange={e => setManageInternalNotes(e.target.value)}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', fontSize: 12.5, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', resize: 'vertical' }}
                  />
                </div>

                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <label style={{ fontSize: 12, fontWeight: 600 }}>Store Response to Customer</label>
                    <span style={{ fontSize: 11, color: 'hsl(142, 70%, 42%)' }}>Public — Visible to Customer</span>
                  </div>
                  <textarea
                    rows={2}
                    placeholder="Official response sent to the customer on their feedback portal..."
                    value={manageStaffResponse}
                    onChange={e => setManageStaffResponse(e.target.value)}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', fontSize: 12.5, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', resize: 'vertical' }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                  <button onClick={() => setResolvingFeedback(null)} className="btn btn-secondary btn-sm">Cancel</button>
                  <button
                    onClick={handleSaveTicketManagement}
                    disabled={manageTicketMutation.isPending}
                    className="btn btn-primary btn-sm"
                  >
                    {manageTicketMutation.isPending ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </div>
            ) : (
              /* Audit Trail Tab */
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {isLoadingAudit ? (
                  <div style={{ padding: 20, textAlign: 'center', fontSize: 12, color: 'var(--color-muted-foreground)' }}>Loading audit history...</div>
                ) : auditLogs.length === 0 ? (
                  <div style={{ padding: 20, textAlign: 'center', fontSize: 12, color: 'var(--color-muted-foreground)' }}>No audit history recorded yet.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 300, overflowY: 'auto' }}>
                    {auditLogs.map(log => (
                      <div
                        key={log.id}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 6,
                          background: 'hsl(var(--muted) / 0.5)',
                          border: '1px solid var(--color-border)',
                          fontSize: 12
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                          <span style={{ fontWeight: 700, color: 'var(--color-foreground)' }}>
                            {log.action.replace(/_/g, ' ')}
                          </span>
                          <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                            {formatDateTime(log.createdAt)}
                          </span>
                        </div>
                        <div style={{ color: 'var(--color-muted-foreground)', fontSize: 11.5 }}>
                          By: <strong>{log.performedByName || 'System / Customer'}</strong>
                        </div>
                        {log.details && (
                          <div style={{ marginTop: 4, fontSize: 12, color: 'var(--color-foreground)' }}>
                            {log.details}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
                  <button onClick={() => setModalTab('MANAGE')} className="btn btn-secondary btn-sm">Back to Manage</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick QR Preview & Share Modal */}
      {qrPreviewItem && (() => {
        const { url: previewUrl, error: previewError } = buildCustomerFeedbackUrl(qrPreviewItem.feedbackToken)
        return (
          <div style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(3px)' }}>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 10, width: 440, maxWidth: '92vw', padding: 20, boxShadow: '0 10px 30px rgba(0,0,0,0.2)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                <div>
                  <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>Ticket {qrPreviewItem.ticketNumber}</h3>
                  <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 2 }}>{qrPreviewItem.customerName} ({qrPreviewItem.customerMobile})</div>
                </div>
                <button onClick={() => setQrPreviewItem(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}><X size={16} /></button>
              </div>

              {previewError ? (
                <div style={{ padding: 12, background: 'rgba(239, 68, 68, 0.12)', color: '#f87171', border: '1px solid rgba(239, 68, 68, 0.28)', borderRadius: 8, fontSize: 12, marginBottom: 14 }}>
                  ⚠️ {previewError}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '16px', background: 'var(--color-background)', borderRadius: 8, border: '1px solid var(--color-border)', marginBottom: 14 }}>
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(previewUrl)}`}
                    alt="QR Code"
                    style={{ width: 150, height: 150, borderRadius: 4, background: '#ffffff', padding: 8 }}
                  />
                  <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 8 }}>
                    Scan to open customer feedback portal
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    type="text"
                    readOnly
                    value={previewUrl || ''}
                    style={{ flex: 1, padding: '7px 10px', fontSize: 11.5, fontFamily: 'monospace', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))' }}
                  />
                  <button
                    onClick={() => {
                      if (!previewUrl) return
                      navigator.clipboard.writeText(previewUrl)
                      toast.success('Link copied to clipboard!')
                    }}
                    className="btn btn-secondary btn-sm"
                  >
                    <Copy size={13} />
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <button
                    onClick={() => {
                      if (!previewUrl) return
                      const cleanPhone = qrPreviewItem.customerMobile.replace(/\D/g, '')
                      const phoneWithCountry = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone
                      const msg = `Namaste ${qrPreviewItem.customerName}! Thank you for visiting JewelOS. We would love to hear your feedback on your recent purchase: ${previewUrl}`
                      window.open(`https://api.whatsapp.com/send?phone=${phoneWithCountry}&text=${encodeURIComponent(msg)}`, '_blank')
                    }}
                    className="btn btn-secondary btn-sm"
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, background: '#25D366', color: '#ffffff', border: 'none' }}
                  >
                    <Share2 size={13} />
                    <span>WhatsApp</span>
                  </button>

                  <a
                    href={previewUrl || '#'}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-secondary btn-sm"
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, textDecoration: 'none', pointerEvents: previewUrl ? 'auto' : 'none', opacity: previewUrl ? 1 : 0.5 }}
                  >
                    <ExternalLink size={13} />
                    <span>Open Portal</span>
                  </a>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}>
                <button onClick={() => setQrPreviewItem(null)} className="btn btn-primary btn-sm">Close</button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* Product Inspection / Preview Modal */}
      {inspectingProduct && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 250, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(3px)' }}>
          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 10, width: 480, maxWidth: '92vw', padding: 22, boxShadow: '0 10px 30px rgba(0,0,0,0.2)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Package size={20} style={{ color: '#2563eb' }} />
                <div>
                  <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>{inspectingProduct.name}</h3>
                  <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>SKU: {inspectingProduct.sku}</div>
                </div>
              </div>
              <button onClick={() => setInspectingProduct(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}><X size={16} /></button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {inspectingProduct.description && (
                <div style={{ fontSize: 12.5, color: 'var(--color-foreground)', padding: '10px 12px', background: 'hsl(var(--muted) / 0.5)', borderRadius: 6 }}>
                  {inspectingProduct.description}
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 12 }}>
                <div style={{ padding: '8px 10px', background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6 }}>
                  <div style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>Metal / Category</div>
                  <div style={{ fontWeight: 600, marginTop: 2 }}>{inspectingProduct.metalType || 'Gold'} / {inspectingProduct.category || 'Jewellery'}</div>
                </div>
                <div style={{ padding: '8px 10px', background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6 }}>
                  <div style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>Purity</div>
                  <div style={{ fontWeight: 600, marginTop: 2 }}>{inspectingProduct.purity || '22K'}</div>
                </div>
                <div style={{ padding: '8px 10px', background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6 }}>
                  <div style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>Gross / Net Weight</div>
                  <div style={{ fontWeight: 600, marginTop: 2 }}>{inspectingProduct.grossWeight || 0}g / {inspectingProduct.netWeight || 0}g</div>
                </div>
                <div style={{ padding: '8px 10px', background: 'var(--color-background)', border: '1px solid var(--color-border)', borderRadius: 6 }}>
                  <div style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>Selling Price</div>
                  <div style={{ fontWeight: 700, color: 'hsl(142, 70%, 42%)', marginTop: 2 }}>₹{(inspectingProduct.sellingPrice || 0).toLocaleString('en-IN')}</div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
                <button
                  type="button"
                  onClick={() => setInspectingProduct(null)}
                  className="btn btn-secondary btn-sm"
                >
                  Close Preview
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Lead-to-Sales Won Conversion Modal */}
      {convertingLead && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 250, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(3px)' }}>
          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 10, width: 500, maxWidth: '92vw', padding: 22, boxShadow: '0 10px 30px rgba(0,0,0,0.2)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ width: 32, height: 32, borderRadius: 8, background: 'color-mix(in srgb, hsl(142, 70%, 42%) 15%, transparent)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'hsl(142, 70%, 42%)' }}>
                  <TrendingUp size={18} />
                </div>
                <div>
                  <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Convert Lead to Won Sale</h3>
                  <p style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
                    Connect lead to a genuine completed sales invoice for financial integrity
                  </p>
                </div>
              </div>
              <button onClick={() => setConvertingLead(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}><X size={16} /></button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ padding: '10px 12px', background: 'hsl(var(--muted) / 0.5)', borderRadius: 6, fontSize: 12 }}>
                <div style={{ fontWeight: 700, color: 'var(--color-foreground)' }}>{convertingLead.customerName} ({convertingLead.mobile})</div>
                <div style={{ color: 'var(--color-muted-foreground)', marginTop: 2 }}>Interest: {convertingLead.productInterest} — Est: ₹{Math.round(convertingLead.estimatedValue).toLocaleString('en-IN')}</div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Select Completed Sales Invoice *</label>
                <select
                  value={convertInvoiceId}
                  onChange={e => {
                    const invId = e.target.value
                    setConvertInvoiceId(invId)
                    const inv = invoiceList.find(i => i.id === invId)
                    if (inv) {
                      setConvertRevenue(inv.grandTotal)
                    }
                  }}
                  style={{ width: '100%', padding: '8px 10px', fontSize: 12.5, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)' }}
                >
                  <option value="">— Select an eligible sales invoice —</option>
                  {eligibleInvoices.map(inv => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber} — ₹{inv.grandTotal.toLocaleString('en-IN')} ({inv.status}) {inv.customer ? `[${inv.customer.firstName} ${inv.customer.lastName}]` : ''}
                    </option>
                  ))}
                </select>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                  Only invoices in POSTED, PARTIALLY_PAID, or PAID status can be converted. Cancelled/returned invoices are excluded.
                </div>
              </div>

              {convertRevenue > 0 && (
                <div style={{ padding: '10px 12px', borderRadius: 6, background: 'color-mix(in srgb, hsl(142, 70%, 42%) 10%, transparent)', border: '1px solid color-mix(in srgb, hsl(142, 70%, 42%) 25%, transparent)', fontSize: 12 }}>
                  <div style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>Verified Sales Revenue to be Booked:</div>
                  <div style={{ fontSize: 18, fontWeight: 700, color: 'hsl(142, 70%, 42%)', marginTop: 2 }}>₹{convertRevenue.toLocaleString('en-IN')}</div>
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Conversion / Closing Notes</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Paid in full via Card and UPI. Customer delighted with 22K finish."
                  value={convertNotes}
                  onChange={e => setConvertNotes(e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', fontSize: 12.5, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
                <button type="button" onClick={() => setConvertingLead(null)} className="btn btn-secondary btn-sm">Cancel</button>
                <button
                  type="button"
                  disabled={!convertInvoiceId || convertLeadMutation.isPending}
                  onClick={handleConfirmConversion}
                  className="btn btn-primary btn-sm"
                  style={{ background: 'hsl(142, 70%, 42%)', border: 'none', color: '#fff' }}
                >
                  {convertLeadMutation.isPending ? 'Converting...' : 'Confirm Sale (Mark WON)'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

