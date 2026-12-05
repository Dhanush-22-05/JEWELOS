import { useState, useMemo, useEffect } from 'react'
import {
  Star,
  Search,
  Filter,
  RefreshCw,
  QrCode,
  Send,
  MessageSquare,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  ChevronRight,
  ShieldCheck,
  UserCheck,
  Building2,
  TrendingUp,
  X,
  Copy,
  Check,
  Smartphone,
  Mail,
  Share2,
} from 'lucide-react'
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
import { useInvoices, type SalesInvoice } from '@/api/salesApi'
import { toast } from 'sonner'

export type CustomerFeedback = CustomerFeedbackItem

const FALLBACK_FEEDBACKS: CustomerFeedbackItem[] = [
  {
    id: 'fb-1',
    ticketNumber: 'FB-2026-081',
    customerName: 'Meenakshi Sundaram',
    customerMobile: '+91 98451 23456',
    customerEmail: 'meenakshi@example.com',
    rating: 5,
    category: 'CUSTOMER_SERVICE',
    feedbackType: 'REVIEW',
    feedbackComments: 'Excellent service by Rahul. He explained the gold purity and making charges transparently.',
    status: 'RESOLVED',
    priority: 'LOW',
    feedbackToken: 'token-fb-1',
    invoiceNumber: 'INV-2026-0042',
    productName: 'Kundan Antique Choker Set',
    submittedAt: '2026-10-18T10:30:00Z',
    createdAt: '2026-10-18T09:00:00Z',
    updatedAt: '2026-10-18T11:00:00Z',
    assignedToEmployeeName: 'Rahul Verma',
    staffResponse: 'Thank you for your kind words! We look forward to serving you again.',
    resolutionNotes: 'Customer satisfied with counter service.',
  },
  {
    id: 'fb-2',
    ticketNumber: 'FB-2026-082',
    customerName: 'Rajesh Sharma',
    customerMobile: '+91 98200 11223',
    customerEmail: 'rajesh.sharma@example.com',
    rating: 2,
    category: 'PRODUCT_QUALITY',
    feedbackType: 'COMPLAINT',
    feedbackComments: 'The resized bangle does not match the requested 2.6 size and feels too tight.',
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    feedbackToken: 'token-fb-2',
    invoiceNumber: 'INV-2026-0038',
    productName: '22K Gold Daily Wear Bangle',
    submittedAt: '2026-10-18T11:15:00Z',
    createdAt: '2026-10-18T10:00:00Z',
    updatedAt: '2026-10-18T11:45:00Z',
    assignedToEmployeeName: 'Pooja Hegde',
    staffResponse: 'Apologies for the inconvenience. Our master goldsmith will resize it free of cost today.',
  },
  {
    id: 'fb-3',
    ticketNumber: 'FB-2026-083',
    customerName: 'Sunita Agarwal',
    customerMobile: '+91 97111 55443',
    customerEmail: 'sunita.agarwal@example.com',
    rating: 4,
    category: 'STORE_EXPERIENCE',
    feedbackType: 'REVIEW',
    feedbackComments: 'Diamond clarity is brilliant. Wish the packaging box was a velvet lock box instead of leatherette.',
    status: 'RESOLVED',
    priority: 'LOW',
    feedbackToken: 'token-fb-3',
    invoiceNumber: 'INV-2026-0045',
    productName: 'Solitaire Diamond Ring 1.02ct',
    submittedAt: '2026-10-18T12:00:00Z',
    createdAt: '2026-10-18T11:00:00Z',
    updatedAt: '2026-10-18T12:30:00Z',
    assignedToEmployeeName: 'Anita Desai',
    staffResponse: 'Noted! We have upgraded your complimentary presentation case to velvet on your next visit.',
  },
  {
    id: 'fb-4',
    ticketNumber: 'FB-2026-084',
    customerName: 'Vikram Seth',
    customerMobile: '+91 99887 66554',
    customerEmail: 'vikram.seth@example.com',
    rating: 1,
    category: 'DELIVERY',
    feedbackType: 'COMPLAINT',
    feedbackComments: 'Ordered bridal earrings promised for yesterday but still pending hallmarking dispatch.',
    status: 'OPEN',
    priority: 'URGENT',
    feedbackToken: 'token-fb-4',
    invoiceNumber: 'INV-2026-0049',
    productName: 'Temple Jhumkas 22K',
    submittedAt: '2026-10-18T13:45:00Z',
    createdAt: '2026-10-18T13:00:00Z',
    updatedAt: '2026-10-18T13:45:00Z',
    assignedToEmployeeName: 'Rahul Verma',
  },
]

const CATEGORY_LABELS: Record<string, string> = {
  PRODUCT_QUALITY: 'Product & Craft Quality',
  CUSTOMER_SERVICE: 'Staff Service & Hospitality',
  PRICING: 'Pricing & Making Charges',
  DELIVERY: 'Delivery & Turnaround Time',
  STORE_EXPERIENCE: 'Showroom & Ambience',
  OTHER: 'General Experience',
}

const USERS = ['Rahul Verma', 'Pooja Hegde', 'Anita Desai', 'Vikram Rathore', 'Admin / Manager']

export function CRMFeedback() {
  // Filters & State
  const [feedbackSearch, setFeedbackSearch] = useState('')
  const [feedbackStatusFilter, setFeedbackStatusFilter] = useState<'ALL' | CustomerFeedbackItem['status']>('ALL')
  const [feedbackCategoryFilter, setFeedbackCategoryFilter] = useState<string>('ALL')

  // Generate Link Modal State
  const [showGenerateLinkModal, setShowGenerateLinkModal] = useState(false)
  const [linkCustomerName, setLinkCustomerName] = useState('')
  const [linkCustomerMobile, setLinkCustomerMobile] = useState('')
  const [linkCustomerEmail, setLinkCustomerEmail] = useState('')
  const [linkCustomerId, setLinkCustomerId] = useState('')
  const [linkInvoiceNumber, setLinkInvoiceNumber] = useState('')
  const [linkInvoiceId, setLinkInvoiceId] = useState('')
  const [linkSelectedProductText, setLinkSelectedProductText] = useState('')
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
  const [linkWhatsappStatus, setLinkWhatsappStatus] = useState<string>('READY')
  const [linkEmailStatus, setLinkEmailStatus] = useState<string>('READY')
  const [linkWhatsappCooldown, setLinkWhatsappCooldown] = useState<number>(0)
  const [linkEmailCooldown, setLinkEmailCooldown] = useState<number>(0)
  const [copiedLink, setCopiedLink] = useState(false)

  // Manage Feedback Modal State
  const [resolvingFeedback, setResolvingFeedback] = useState<CustomerFeedbackItem | null>(null)
  const [manageStatus, setManageStatus] = useState<CustomerFeedbackItem['status']>('RESOLVED')
  const [managePriority, setManagePriority] = useState<CustomerFeedbackItem['priority']>('MEDIUM')
  const [manageAssignee, setManageAssignee] = useState<string>('')
  const [manageInternalNotes, setManageInternalNotes] = useState<string>('')
  const [manageStaffResponse, setManageStaffResponse] = useState<string>('')

  // QR Modal State
  const [qrPreviewItem, setQrPreviewItem] = useState<CustomerFeedbackItem | null>(null)

  // API Queries & Mutations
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

  const { data: auditTrail = [] } = useFeedbackAuditTrail(resolvingFeedback?.id)

  const { data: rawCustomers } = useCustomers()
  const customerList = useMemo<Customer[]>(() => {
    if (Array.isArray(rawCustomers)) return rawCustomers
    return []
  }, [rawCustomers])

  const { data: rawInvoices } = useInvoices()
  const invoiceList = useMemo<SalesInvoice[]>(() => {
    if (Array.isArray(rawInvoices)) return rawInvoices
    return []
  }, [rawInvoices])

  const effectiveFeedbacks: CustomerFeedbackItem[] = useMemo(() => {
    if (dbFeedbacks && dbFeedbacks.length > 0) return dbFeedbacks
    if (dbFeedbacks && Array.isArray(dbFeedbacks)) return dbFeedbacks
    return FALLBACK_FEEDBACKS
  }, [dbFeedbacks])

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

  const filteredFeedback = useMemo(() => {
    return effectiveFeedbacks.filter(f => {
      if (feedbackStatusFilter !== 'ALL' && f.status !== feedbackStatusFilter) return false
      if (feedbackCategoryFilter !== 'ALL' && f.category !== feedbackCategoryFilter) return false
      if (feedbackSearch.trim()) {
        const q = feedbackSearch.toLowerCase().trim()
        const name = (f.customerName || '').toLowerCase()
        const mobile = f.customerMobile || ''
        const ticket = (f.ticketNumber || '').toLowerCase()
        const comment = (f.feedbackComments || '').toLowerCase()
        if (!name.includes(q) && !mobile.includes(q) && !ticket.includes(q) && !comment.includes(q)) return false
      }
      return true
    })
  }, [effectiveFeedbacks, feedbackStatusFilter, feedbackCategoryFilter, feedbackSearch])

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
              Feedback & Complaints
            </h1>
            <span style={{
              fontSize: 11,
              fontWeight: 600,
              padding: '2px 8px',
              borderRadius: 12,
              background: 'color-mix(in srgb, #f59e0b 14%, transparent)',
              color: '#d97706',
              border: '1px solid color-mix(in srgb, #f59e0b 30%, transparent)'
            }}>
              Customer Experience
            </span>
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--color-muted-foreground)', margin: '3px 0 0' }}>
            Collect authenticated customer ratings, track feedback scores, and resolve service tickets
          </p>
        </div>

        <button
          onClick={() => {
            setGeneratedLinkData(null)
            setShowGenerateLinkModal(true)
          }}
          className="btn btn-primary btn-sm"
          style={{ display: 'flex', alignItems: 'center', gap: 6 }}
        >
          <QrCode size={14} />
          <span>Generate Feedback Link & QR</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
        <div className="card" style={{ padding: 14, background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8 }}>
          <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', fontWeight: 500 }}>Total Feedbacks</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 4 }}>{feedbackStats.total}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Logged submissions</div>
        </div>

        <div className="card" style={{ padding: 14, background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8 }}>
          <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', fontWeight: 500 }}>Average Rating</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: '#f59e0b', marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
            <span>{feedbackStats.avgRating}</span>
            <Star size={16} fill="#f59e0b" color="#f59e0b" />
          </div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Out of 5.0 stars</div>
        </div>

        <div className="card" style={{ padding: 14, background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8 }}>
          <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', fontWeight: 500 }}>Open Issues / Complaints</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: feedbackStats.openCount > 0 ? '#ef4444' : 'var(--color-foreground)', marginTop: 4 }}>{feedbackStats.openCount}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Require team follow-up</div>
        </div>

        <div className="card" style={{ padding: 14, background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8 }}>
          <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', fontWeight: 500 }}>Resolution Rate</div>
          <div style={{ fontSize: 22, fontWeight: 700, color: '#10b981', marginTop: 4 }}>{feedbackStats.resolutionRate}%</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>{feedbackStats.resolvedCount} tickets resolved</div>
        </div>
      </div>

      {/* Authenticity Guarantee Banner */}
      <div style={{
        background: 'color-mix(in srgb, #2563eb 8%, transparent)',
        border: '1px solid color-mix(in srgb, #2563eb 25%, transparent)',
        borderRadius: 8,
        padding: '10px 14px',
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        fontSize: 12,
        color: 'var(--color-foreground)'
      }}>
        <ShieldCheck size={18} style={{ color: '#2563eb', flexShrink: 0 }} />
        <div>
          <strong>Authenticity Protection:</strong> Customer star ratings and reviews are tamper-proof and can only be submitted directly by customers on their mobile phones via secure one-time links. Staff members cannot forge ratings on a customer's behalf.
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="card" style={{ padding: 12, background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
          <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
          <input
            type="text"
            placeholder="Search feedback by customer, mobile, ticket #..."
            value={feedbackSearch}
            onChange={e => setFeedbackSearch(e.target.value)}
            className="form-input"
            style={{ paddingLeft: 30, fontSize: 12, height: 32, width: '100%' }}
          />
        </div>

        <select
          value={feedbackStatusFilter}
          onChange={e => setFeedbackStatusFilter(e.target.value as any)}
          style={{ padding: '6px 10px', fontSize: 12, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', height: 32 }}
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
          style={{ padding: '6px 10px', fontSize: 12, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', height: 32 }}
        >
          <option value="ALL">All Categories</option>
          {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>

        <button
          onClick={() => {
            refetchFeedbacks()
            refetchMetrics()
          }}
          className="btn btn-secondary btn-sm"
          style={{ display: 'flex', alignItems: 'center', gap: 4, height: 32 }}
        >
          <RefreshCw size={12} className={isLoadingFeedbacks ? 'animate-spin' : ''} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Feedbacks Table */}
      <div className="card" style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)', textAlign: 'left' }}>
                <th style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Ticket #</th>
                <th style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Customer</th>
                <th style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Rating</th>
                <th style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Category</th>
                <th style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Comments</th>
                <th style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Status</th>
                <th style={{ padding: '10px 12px', fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredFeedback.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: 32, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                    No customer feedbacks found matching your filters.
                  </td>
                </tr>
              ) : (
                filteredFeedback.map(fb => (
                  <tr key={fb.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                    <td style={{ padding: '10px 12px', fontWeight: 700, color: 'hsl(var(--primary))' }}>
                      {fb.ticketNumber}
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{fb.customerName}</div>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{fb.customerMobile}</div>
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                        <span style={{ fontWeight: 700, color: '#f59e0b' }}>{fb.rating}</span>
                        <Star size={13} fill="#f59e0b" color="#f59e0b" />
                      </div>
                    </td>
                    <td style={{ padding: '10px 12px', color: 'var(--color-foreground)' }}>
                      {CATEGORY_LABELS[fb.category] || fb.category}
                    </td>
                    <td style={{ padding: '10px 12px', maxWidth: 260 }}>
                      <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={fb.feedbackComments || ''}>
                        {fb.feedbackComments || <span style={{ color: 'var(--color-muted-foreground)', opacity: 0.65 }}>No written comments</span>}
                      </div>
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <span style={{
                        fontSize: 10,
                        fontWeight: 700,
                        padding: '2px 6px',
                        borderRadius: 4,
                        background: fb.status === 'RESOLVED' || fb.status === 'CLOSED'
                          ? 'rgba(16, 185, 129, 0.12)'
                          : fb.status === 'IN_PROGRESS'
                          ? 'rgba(245, 158, 11, 0.12)'
                          : 'rgba(239, 68, 68, 0.12)',
                        color: fb.status === 'RESOLVED' || fb.status === 'CLOSED'
                          ? '#10b981'
                          : fb.status === 'IN_PROGRESS'
                          ? '#d97706'
                          : '#ef4444',
                      }}>
                        {fb.status}
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <button
                        onClick={() => {
                          setResolvingFeedback(fb)
                          setManageStatus(fb.status)
                          setManagePriority(fb.priority)
                          setManageAssignee(fb.assignedToEmployeeName || '')
                          setManageInternalNotes(fb.internalNotes || '')
                          setManageStaffResponse(fb.staffResponse || '')
                        }}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '3px 8px', fontSize: 11 }}
                      >
                        Manage Ticket
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Generate Customer Feedback Link / QR Modal */}
      {showGenerateLinkModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.5)',
          backdropFilter: 'blur(3px)',
          zIndex: 100,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
        }} onClick={() => setShowGenerateLinkModal(false)}>
          <div style={{
            background: 'var(--color-card)',
            border: '1px solid var(--color-border)',
            borderRadius: 8,
            width: '100%',
            maxWidth: 520,
            padding: 20,
            boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
          }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <QrCode size={18} style={{ color: 'hsl(var(--primary))' }} />
                <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                  Customer Feedback Link & QR
                </h3>
              </div>
              <button onClick={() => setShowGenerateLinkModal(false)} style={{ background: 'none', border: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer', padding: 2 }}>
                <X size={16} />
              </button>
            </div>

            {!generatedLinkData ? (
              <form onSubmit={handleGenerateLinkSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{
                  background: 'color-mix(in srgb, #2563eb 8%, transparent)',
                  border: '1px solid color-mix(in srgb, #2563eb 25%, transparent)',
                  borderRadius: 6,
                  padding: '8px 10px',
                  fontSize: 11,
                  color: 'var(--color-foreground)'
                }}>
                  <strong>Customer Authenticity Guarantee:</strong> Feedback and star ratings can only be submitted by customers on their own mobile devices. Staff members cannot rate purchases or log feedback on a customer's behalf.
                </div>

                <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <label style={{ fontSize: 11, fontWeight: 600 }}>Select Registered Customer (Optional)</label>
                  <select
                    value={linkCustomerId}
                    onChange={e => {
                      const cid = e.target.value
                      setLinkCustomerId(cid)
                      const c = customerList.find(x => x.id === cid)
                      if (c) {
                        setLinkCustomerName(formatCustomerName(c))
                        setLinkCustomerMobile(c.mobile || '')
                        setLinkCustomerEmail(c.email || '')
                      }
                    }}
                    style={{ padding: '7px 9px', fontSize: 12, borderRadius: 5, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                  >
                    <option value="">— Choose a customer or type manually below —</option>
                    {customerList.map(c => (
                      <option key={c.id} value={c.id}>
                        {formatCustomerName(c)} ({c.mobile})
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <label style={{ fontSize: 11, fontWeight: 600 }}>Customer Name *</label>
                    <input
                      type="text"
                      required
                      value={linkCustomerName}
                      onChange={e => setLinkCustomerName(e.target.value)}
                      placeholder="e.g. Meenakshi Sundaram"
                      className="form-input"
                      style={{ padding: '7px 9px', fontSize: 12 }}
                    />
                  </div>
                  <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <label style={{ fontSize: 11, fontWeight: 600 }}>Customer Mobile *</label>
                    <input
                      type="text"
                      required
                      value={linkCustomerMobile}
                      onChange={e => setLinkCustomerMobile(e.target.value)}
                      placeholder="+91 98451 23456"
                      className="form-input"
                      style={{ padding: '7px 9px', fontSize: 12 }}
                    />
                  </div>
                </div>

                <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <label style={{ fontSize: 11, fontWeight: 600 }}>Linked Purchase Invoice (Optional)</label>
                  <select
                    value={linkInvoiceNumber}
                    onChange={e => setLinkInvoiceNumber(e.target.value)}
                    style={{ padding: '7px 9px', fontSize: 12, borderRadius: 5, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                  >
                    <option value="">— Select an invoice or leave empty —</option>
                    {invoiceList.map(inv => (
                      <option key={inv.id} value={inv.invoiceNumber}>
                        {inv.invoiceNumber} - ₹{Math.round(inv.finalAmount || inv.totalAmount || 0).toLocaleString('en-IN')}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                  <button type="button" onClick={() => setShowGenerateLinkModal(false)} className="btn btn-secondary btn-sm">
                    Cancel
                  </button>
                  <button type="submit" disabled={generateLinkMutation.isPending} className="btn btn-primary btn-sm" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <QrCode size={13} />
                    <span>{generateLinkMutation.isPending ? 'Generating...' : 'Generate Link & QR'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ background: 'color-mix(in srgb, #10b981 10%, transparent)', border: '1px solid color-mix(in srgb, #10b981 30%, transparent)', borderRadius: 6, padding: '10px 12px', fontSize: 12, color: 'var(--color-foreground)' }}>
                  <div style={{ fontWeight: 700, color: '#10b981' }}>Feedback Link & Ticket Created!</div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Ticket No: {generatedLinkData.ticketNumber}</div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'hsl(var(--muted))', padding: '6px 10px', borderRadius: 5, border: '1px solid var(--color-border)' }}>
                  <input
                    type="text"
                    readOnly
                    value={generatedLinkData.link}
                    style={{ background: 'none', border: 'none', fontSize: 11.5, flex: 1, outline: 'none', color: 'var(--color-foreground)' }}
                  />
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(generatedLinkData.link)
                      setCopiedLink(true)
                      toast.success('Link copied to clipboard')
                      setTimeout(() => setCopiedLink(false), 2000)
                    }}
                    className="btn btn-secondary btn-sm"
                    style={{ padding: '3px 8px', fontSize: 11 }}
                  >
                    {copiedLink ? <Check size={12} /> : <Copy size={12} />}
                  </button>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                  <button onClick={() => setGeneratedLinkData(null)} className="btn btn-secondary btn-sm">
                    Generate Another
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

      {/* Manage Ticket Modal */}
      {resolvingFeedback && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.5)',
          backdropFilter: 'blur(3px)',
          zIndex: 100,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
        }} onClick={() => setResolvingFeedback(null)}>
          <div style={{
            background: 'var(--color-card)',
            border: '1px solid var(--color-border)',
            borderRadius: 8,
            width: '100%',
            maxWidth: 580,
            padding: 20,
            boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
          }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                  Manage Ticket {resolvingFeedback.ticketNumber}
                </h3>
                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                  Customer: {resolvingFeedback.customerName} ({resolvingFeedback.customerMobile})
                </span>
              </div>
              <button onClick={() => setResolvingFeedback(null)} style={{ background: 'none', border: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer' }}>
                <X size={16} />
              </button>
            </div>

            {/* Customer Rating & Comments (Immutable) */}
            <div style={{ background: 'hsl(var(--muted))', padding: '10px 12px', borderRadius: 6, border: '1px solid var(--color-border)', marginBottom: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ fontWeight: 700, color: '#f59e0b' }}>{resolvingFeedback.rating} / 5.0</span>
                  <Star size={13} fill="#f59e0b" color="#f59e0b" />
                </div>
                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                  Category: {CATEGORY_LABELS[resolvingFeedback.category] || resolvingFeedback.category}
                </span>
              </div>
              <div style={{ fontSize: 12, marginTop: 6, color: 'var(--color-foreground)', fontStyle: 'italic' }}>
                "{resolvingFeedback.feedbackComments || 'No written comments provided by customer.'}"
              </div>
            </div>

            {/* Resolution Fields */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <label style={{ fontSize: 11, fontWeight: 600 }}>Ticket Status</label>
                  <select
                    value={manageStatus}
                    onChange={e => setManageStatus(e.target.value as any)}
                    style={{ padding: '6px 8px', fontSize: 12, borderRadius: 5, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                  >
                    <option value="OPEN">OPEN</option>
                    <option value="IN_PROGRESS">IN_PROGRESS</option>
                    <option value="RESOLVED">RESOLVED</option>
                    <option value="CLOSED">CLOSED</option>
                  </select>
                </div>

                <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <label style={{ fontSize: 11, fontWeight: 600 }}>Assignee</label>
                  <select
                    value={manageAssignee}
                    onChange={e => setManageAssignee(e.target.value)}
                    style={{ padding: '6px 8px', fontSize: 12, borderRadius: 5, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                  >
                    <option value="">— Unassigned —</option>
                    {USERS.map(u => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label style={{ fontSize: 11, fontWeight: 600 }}>Official Staff Response to Customer</label>
                <textarea
                  rows={2}
                  value={manageStaffResponse}
                  onChange={e => setManageStaffResponse(e.target.value)}
                  placeholder="Response sent to customer on portal..."
                  style={{ padding: '6px 8px', fontSize: 12, borderRadius: 5, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', resize: 'vertical' }}
                />
              </div>

              <div className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <label style={{ fontSize: 11, fontWeight: 600 }}>Internal Notes / Resolution Details</label>
                <textarea
                  rows={2}
                  value={manageInternalNotes}
                  onChange={e => setManageInternalNotes(e.target.value)}
                  placeholder="Internal team notes..."
                  style={{ padding: '6px 8px', fontSize: 12, borderRadius: 5, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', resize: 'vertical' }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
              <button onClick={() => setResolvingFeedback(null)} className="btn btn-secondary btn-sm">
                Cancel
              </button>
              <button
                onClick={handleSaveTicketManagement}
                disabled={manageTicketMutation.isPending}
                className="btn btn-primary btn-sm"
              >
                {manageTicketMutation.isPending ? 'Saving...' : 'Save Ticket Changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
