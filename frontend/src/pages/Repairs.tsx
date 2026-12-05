import { useState, useCallback, useMemo, useEffect, useRef, useContext } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import {
  LayoutGrid, List, Plus, Search, X, User, Calendar, IndianRupee,
  Camera, Wrench, AlertTriangle, CheckCircle2, ChevronRight, Save,
  Calculator, Receipt, Truck, PackageCheck, Scale, Clock, Phone,
  FileText, Printer, MessageSquare, Share2, ArrowRight, BadgeCheck,
  Check, Sparkles, RefreshCw, FileCheck2, UserPlus, XCircle,
  RotateCcw, ClipboardCheck, Trash2, CreditCard, Banknote, Landmark,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  MOCK_REPAIRS, REPAIR_STATUSES, repairApi, type RepairItem, type RepairStatus, type QuoteStatus, type CustomerPurchaseHistoryItem,
  type ArtisanSummary, MOCK_ACTIVE_ARTISANS, type DeliverRepairInput, type SplitPaymentLine,
} from '@/api/repairApi'
import {
  useCustomers, useCreateCustomer, formatCustomerName, type Customer, MOCK_CUSTOMERS, customerApi,
} from '@/api/customerApi'
import { CustomerForm } from '@/components/CustomerForm'
import { AuthContext } from '@/store/AuthContext'
import { StickyTableContainer } from '@/components/ui/StickyTableContainer'
import { cn } from '@/lib/utils'

// ─── Helpers & Formatting ─────────────────────────────────────────────────────

const fmt = (n?: number | null) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN')
const fmtWt = (n?: number | null) => (typeof n === 'number' && !isNaN(n) ? n.toFixed(3) + 'g' : '0.000g')

const statusMeta = Object.fromEntries(REPAIR_STATUSES.map(s => [s.id, s]))

export const REPAIRS_STORAGE_KEY = 'jewelos_repairs_store_v1'

export function getArtisanTypeMeta(artisanType?: string) {
  switch (artisanType) {
    case 'PERMANENT_EMPLOYEE':
      return {
        label: 'Permanent Employee',
        shortLabel: 'Perm',
        bg: 'rgba(16, 185, 129, 0.12)',
        color: '#34d399',
        border: 'rgba(16, 185, 129, 0.3)',
      }
    case 'CONTRACT_WORKER':
      return {
        label: 'Contract Worker',
        shortLabel: 'Contract',
        bg: 'rgba(59, 130, 246, 0.12)',
        color: '#60a5fa',
        border: 'rgba(59, 130, 246, 0.3)',
      }
    case 'EXTERNAL_ARTISAN':
      return {
        label: 'External Artisan',
        shortLabel: 'Ext',
        bg: 'rgba(168, 85, 247, 0.12)',
        color: '#c084fc',
        border: 'rgba(168, 85, 247, 0.3)',
      }
    default:
      return {
        label: artisanType?.replaceAll('_', ' ') || 'Artisan',
        shortLabel: 'Artisan',
        bg: 'hsl(var(--muted))',
        color: 'var(--color-muted-foreground)',
        border: 'var(--color-border)',
      }
  }
}

export const isRepairApproved = (r: RepairItem): boolean => {
  return (
    r.status === 'APPROVED' ||
    r.quoteStatus === 'APPROVED' ||
    r.status === 'IN_REPAIR' ||
    r.status === 'QC' ||
    r.status === 'READY' ||
    r.status === 'DELIVERED'
  )
}

export const isRepairAwaitingApproval = (r: RepairItem): boolean => {
  if (isRepairApproved(r)) return false
  return r.status === 'ESTIMATE' || r.quoteStatus === 'SENT'
}

export const isRepairPendingEstimate = (r: RepairItem): boolean => {
  if (isRepairApproved(r) || isRepairAwaitingApproval(r)) return false
  return r.status === 'RECEIVED' || r.status === 'INSPECTION' || ((r.estimate || 0) === 0 && r.status !== 'DELIVERED')
}

// Allowed transitions for drag-and-drop
const VALID_TRANSITIONS: Record<RepairStatus, RepairStatus[]> = {
  RECEIVED:   ['INSPECTION'],
  INSPECTION: ['ESTIMATE', 'RECEIVED'],
  ESTIMATE:   ['APPROVED', 'INSPECTION'],
  APPROVED:   ['IN_REPAIR', 'ESTIMATE'],
  IN_REPAIR:  ['QC', 'IN_REPAIR'],
  QC:         ['READY', 'IN_REPAIR'],
  READY:      ['DELIVERED', 'QC'],
  DELIVERED:  [], // terminal
}

// ─── Shared Styles ────────────────────────────────────────────────────────────

const TH: React.CSSProperties = {
  textAlign: 'left',
  padding: '12px 16px',
  fontSize: 11.5,
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  color: 'var(--color-muted-foreground)',
  background: 'hsl(var(--muted))',
  borderBottom: '1px solid var(--color-border)',
  whiteSpace: 'nowrap',
}

const TD: React.CSSProperties = {
  padding: '12px 16px',
  fontSize: 13,
  color: 'var(--color-foreground)',
  borderBottom: '1px solid var(--color-border)',
  verticalAlign: 'middle',
  whiteSpace: 'nowrap',
}

// ─── Reusable Components ──────────────────────────────────────────────────────

export function StatusBadge({ status }: { status: RepairStatus }) {
  const meta = statusMeta[status] || { label: status, color: '#94a3b8' }
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '3px 10px',
        borderRadius: 20,
        fontSize: 11.5,
        fontWeight: 600,
        letterSpacing: '0.02em',
        background: `color-mix(in srgb, ${meta.color} 15%, var(--color-card))`,
        color: meta.color,
        border: `1px solid color-mix(in srgb, ${meta.color} 30%, transparent)`,
        whiteSpace: 'nowrap',
        minWidth: 92,
        justifyContent: 'center',
      }}
    >
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: meta.color, flexShrink: 0 }} />
      {meta.label}
    </span>
  )
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>
      {children}
    </div>
  )
}

function MetricCard({
  title,
  value,
  sub,
  icon: Icon,
  color,
}: {
  title: string
  value: string | number
  sub?: string
  icon: React.ComponentType<{ size: number; style?: React.CSSProperties }>
  color?: string
}) {
  const accent = color || 'hsl(var(--primary))'
  return (
    <div
      style={{
        background: 'var(--color-card)',
        border: '1px solid var(--color-border)',
        borderRadius: 8,
        padding: '16px 20px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
      }}
    >
      <div>
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          {title}
        </div>
        <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--color-foreground)', marginTop: 4 }}>
          {value}
        </div>
        {sub && <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>{sub}</div>}
      </div>
      <div
        style={{
          width: 44,
          height: 44,
          borderRadius: 10,
          background: `color-mix(in srgb, ${accent} 14%, var(--color-card))`,
          border: `1px solid color-mix(in srgb, ${accent} 30%, transparent)`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: accent,
        }}
      >
        <Icon size={22} />
      </div>
    </div>
  )
}

// ─── Main Page Component ──────────────────────────────────────────────────────

export function Repairs() {
  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = searchParams.get('tab')
  const activeTab: 'orders' | 'estimate' | 'delivery' =
    rawTab === 'estimate' || rawTab === 'quote' ? 'estimate' :
    rawTab === 'delivery' || rawTab === 'handover' ? 'delivery' : 'orders'

  const authContext = useContext(AuthContext)
  const user = authContext?.user

  const [repairs, setRepairs] = useState<RepairItem[]>(() => {
    try {
      const cached = localStorage.getItem(REPAIRS_STORAGE_KEY)
      if (cached) {
        const parsed = JSON.parse(cached)
        if (Array.isArray(parsed) && parsed.length > 0) return parsed
      }
    } catch {}
    return MOCK_REPAIRS
  })

  // Live data sync from PostgreSQL Backend API
  useEffect(() => {
    let active = true
    repairApi.getRepairs().then(data => {
      if (active && Array.isArray(data) && data.length > 0) {
        setRepairs(data)
      }
    }).catch(() => null)
    return () => { active = false }
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(REPAIRS_STORAGE_KEY, JSON.stringify(repairs))
    } catch {}
  }, [repairs])

  const [selectedRepair, setSelectedRepair] = useState<RepairItem | null>(null)
  const [isNewRepairOpen, setIsNewRepairOpen] = useState(false)
  const [editingQuoteRepair, setEditingQuoteRepair] = useState<RepairItem | null>(null)
  const [deliveringRepair, setDeliveringRepair] = useState<RepairItem | null>(null)
  const [gatePassRepair, setGatePassRepair] = useState<RepairItem | null>(null)

  const handleTabChange = (newTab: 'orders' | 'estimate' | 'delivery') => {
    if (newTab === 'orders') {
      searchParams.delete('tab')
      setSearchParams(searchParams)
    } else {
      searchParams.set('tab', newTab)
      setSearchParams(searchParams)
    }
  }

  const handleStatusChange = useCallback((id: string, newStatus: RepairStatus) => {
    const isNowApproved =
      newStatus === 'APPROVED' ||
      newStatus === 'IN_REPAIR' ||
      newStatus === 'QC' ||
      newStatus === 'READY' ||
      newStatus === 'DELIVERED'

    setRepairs(prev =>
      prev.map(r => {
        if (r.id !== id) return r
        const nextQuoteStatus: QuoteStatus = isNowApproved
          ? 'APPROVED'
          : (newStatus === 'ESTIMATE' ? (r.quoteStatus === 'APPROVED' ? 'APPROVED' : 'SENT') : r.quoteStatus || 'PENDING')
        const updated: RepairItem = { ...r, status: newStatus, quoteStatus: nextQuoteStatus }
        repairApi.updateRepairStatus(id, newStatus).catch(() => null)
        return updated
      })
    )
    setSelectedRepair(prev => {
      if (prev?.id !== id) return prev
      const nextQuoteStatus: QuoteStatus = isNowApproved
        ? 'APPROVED'
        : (newStatus === 'ESTIMATE' ? (prev.quoteStatus === 'APPROVED' ? 'APPROVED' : 'SENT') : prev.quoteStatus || 'PENDING')
      return { ...prev, status: newStatus, quoteStatus: nextQuoteStatus }
    })
  }, [])

  const handleUpdateRepair = useCallback((updated: RepairItem) => {
    const isNowApproved =
      updated.status === 'APPROVED' ||
      updated.quoteStatus === 'APPROVED' ||
      updated.status === 'IN_REPAIR' ||
      updated.status === 'QC' ||
      updated.status === 'READY' ||
      updated.status === 'DELIVERED'

    const normalized: RepairItem = {
      ...updated,
      quoteStatus: isNowApproved ? 'APPROVED' : (updated.quoteStatus || 'SENT'),
    }

    setRepairs(prev => prev.map(r => r.id === normalized.id ? normalized : r))
    if (selectedRepair?.id === normalized.id) setSelectedRepair(normalized)
    if (editingQuoteRepair?.id === normalized.id) setEditingQuoteRepair(normalized)
    if (deliveringRepair?.id === normalized.id) setDeliveringRepair(normalized)

    repairApi.updateRepair(normalized.id, normalized).catch(() => null)
  }, [selectedRepair, editingQuoteRepair, deliveringRepair])

  // Tab Badge Counters
  const counters = useMemo(() => {
    const totalActive = repairs.filter(r => r.status !== 'DELIVERED').length
    const pendingQuotes = repairs.filter(r => isRepairPendingEstimate(r) || isRepairAwaitingApproval(r)).length
    const readyForDelivery = repairs.filter(r => r.status === 'READY').length
    return { totalActive, pendingQuotes, readyForDelivery }
  }, [repairs])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minHeight: '100%', paddingBottom: 40 }}>

      {/* Top Header & Breadcrumb */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
          <span>Repair & Service</span>
          <ChevronRight size={12} />
          <span style={{ color: 'hsl(var(--primary))', fontWeight: 600 }}>
            {activeTab === 'orders' ? 'Repair Orders' :
             activeTab === 'estimate' ? 'Estimation & Quote' : 'Customer Delivery'}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 800, margin: 0, color: 'var(--color-foreground)', letterSpacing: '-0.02em' }}>
              {activeTab === 'orders' ? 'Repair Orders & Workbench' :
               activeTab === 'estimate' ? 'Repair Estimation & Quotations' : 'Customer Delivery & Handover'}
            </h1>
            <p style={{ fontSize: 13, color: 'var(--color-muted-foreground)', margin: '4px 0 0' }}>
              {activeTab === 'orders' ? 'Track customer repairs from intake to delivery across workshops and artisans.' :
               activeTab === 'estimate' ? 'Defect inspection, labour & material costing, and customer quotation approvals.' :
               'Verify finished weights, settle balance payments, and generate delivery gate passes.'}
            </p>
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {activeTab !== 'delivery' ? (
              <button
                onClick={() => setIsNewRepairOpen(true)}
                className="btn btn-primary btn-sm"
                style={{ display: 'flex', gap: 6, alignItems: 'center', padding: '8px 14px', borderRadius: 6, fontWeight: 600 }}
              >
                <Plus size={15} /> New Repair Job
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Primary Section Tabs Bar */}
      <div
        role="tablist"
        aria-label="Repair and Service Sections"
        style={{
          display: 'flex',
          gap: 8,
          borderBottom: '1px solid var(--color-border)',
          paddingBottom: 0,
          background: 'transparent',
        }}
      >
        <button
          role="tab"
          aria-selected={activeTab === 'orders'}
          onClick={() => handleTabChange('orders')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 18px',
            fontSize: 13.5,
            fontWeight: activeTab === 'orders' ? 700 : 500,
            color: activeTab === 'orders' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'orders' ? '3px solid hsl(var(--primary))' : '3px solid transparent',
            cursor: 'pointer',
            transition: 'all 0.15s ease',
            outline: 'none',
          }}
        >
          <Wrench size={16} />
          <span>Repair Orders</span>
          <span
            style={{
              padding: '1px 7px',
              borderRadius: 12,
              fontSize: 11,
              fontWeight: 700,
              background: activeTab === 'orders' ? 'hsl(var(--primary))' : 'hsl(var(--muted))',
              color: activeTab === 'orders' ? '#000' : 'var(--color-muted-foreground)',
            }}
          >
            {counters.totalActive}
          </span>
        </button>

        <button
          role="tab"
          aria-selected={activeTab === 'estimate'}
          onClick={() => handleTabChange('estimate')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 18px',
            fontSize: 13.5,
            fontWeight: activeTab === 'estimate' ? 700 : 500,
            color: activeTab === 'estimate' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'estimate' ? '3px solid hsl(var(--primary))' : '3px solid transparent',
            cursor: 'pointer',
            transition: 'all 0.15s ease',
            outline: 'none',
          }}
        >
          <Receipt size={16} />
          <span>Estimation & Quote</span>
          <span
            style={{
              padding: '1px 7px',
              borderRadius: 12,
              fontSize: 11,
              fontWeight: 700,
              background: activeTab === 'estimate' ? 'hsl(var(--primary))' : 'hsl(var(--muted))',
              color: activeTab === 'estimate' ? '#000' : 'var(--color-muted-foreground)',
            }}
          >
            {counters.pendingQuotes}
          </span>
        </button>

        <button
          role="tab"
          aria-selected={activeTab === 'delivery'}
          onClick={() => handleTabChange('delivery')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 18px',
            fontSize: 13.5,
            fontWeight: activeTab === 'delivery' ? 700 : 500,
            color: activeTab === 'delivery' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'delivery' ? '3px solid hsl(var(--primary))' : '3px solid transparent',
            cursor: 'pointer',
            transition: 'all 0.15s ease',
            outline: 'none',
          }}
        >
          <Truck size={16} />
          <span>Customer Delivery</span>
          <span
            style={{
              padding: '1px 7px',
              borderRadius: 12,
              fontSize: 11,
              fontWeight: 700,
              background: activeTab === 'delivery' ? 'hsl(142, 60%, 45%)' : 'hsl(var(--muted))',
              color: activeTab === 'delivery' ? '#fff' : 'var(--color-muted-foreground)',
            }}
          >
            {counters.readyForDelivery}
          </span>
        </button>
      </div>

      {/* Main Tab Views */}
      {activeTab === 'orders' && (
        <RepairOrdersTab
          repairs={repairs}
          onSelect={setSelectedRepair}
          onStatusChange={handleStatusChange}
          onOpenNew={() => setIsNewRepairOpen(true)}
          onOpenEstimate={(r) => setEditingQuoteRepair(r)}
        />
      )}

      {activeTab === 'estimate' && (
        <EstimationTab
          repairs={repairs}
          onOpenEstimate={(r) => setEditingQuoteRepair(r)}
          onQuickApprove={(id) => {
            const target = repairs.find(r => r.id === id)
            if (target) {
              const nextStatus: RepairStatus = ['IN_REPAIR', 'QC', 'READY', 'DELIVERED'].includes(target.status)
                ? target.status
                : 'APPROVED'
              const approved: RepairItem = {
                ...target,
                quoteStatus: 'APPROVED',
                status: nextStatus,
              }
              handleUpdateRepair(approved)
              toast.success(`Customer quotation approved for ${target.repairNo}!`)
            }
          }}
          onSelect={setSelectedRepair}
        />
      )}

      {activeTab === 'delivery' && (
        <CustomerDeliveryTab
          repairs={repairs}
          onDeliver={(r) => setDeliveringRepair(r)}
          onPrintGatePass={(r) => setGatePassRepair(r)}
          onSelect={setSelectedRepair}
        />
      )}

      {/* Detail Modal */}
      {selectedRepair && (
        <RepairDetailModal
          repair={selectedRepair}
          onClose={() => setSelectedRepair(null)}
          onStatusChange={handleStatusChange}
          onOpenEstimate={() => {
            setEditingQuoteRepair(selectedRepair)
            setSelectedRepair(null)
          }}
          onOpenDelivery={() => {
            setDeliveringRepair(selectedRepair)
            setSelectedRepair(null)
          }}
          onUpdateRepair={(updated) => {
            handleUpdateRepair(updated)
            setSelectedRepair(updated)
          }}
          isEstimationMode={activeTab === 'estimate'}
          onApproveQuote={(repairToApprove) => {
            const nextStatus: RepairStatus = ['IN_REPAIR', 'QC', 'READY', 'DELIVERED'].includes(repairToApprove.status)
              ? repairToApprove.status
              : 'APPROVED'
            const approved: RepairItem = {
              ...repairToApprove,
              quoteStatus: 'APPROVED',
              status: nextStatus,
            }
            handleUpdateRepair(approved)
            setSelectedRepair(approved)
            toast.success(`Quotation approved for ${approved.repairNo}!`)
          }}
        />
      )}

      {/* New Repair Modal */}
      {isNewRepairOpen && (
        <NewRepairForm
          nextRepairNo={`RPR-${1000 + repairs.length + 1}`}
          onClose={() => setIsNewRepairOpen(false)}
          onSave={(newRepair) => {
            setRepairs(prev => [newRepair, ...prev])
            setIsNewRepairOpen(false)
            toast.success(`Job ${newRepair.repairNo} created for ${newRepair.customer}`)
          }}
        />
      )}

      {/* Estimate & Quotation Generator Modal */}
      {editingQuoteRepair && (
        <EstimateQuoteModal
          repair={editingQuoteRepair}
          onClose={() => setEditingQuoteRepair(null)}
          onSave={(updated) => {
            handleUpdateRepair(updated)
            setEditingQuoteRepair(null)
            toast.success(`Quotation updated for ${updated.repairNo}`)
          }}
          onApprove={(updated) => {
            const approved: RepairItem = {
              ...updated,
              status: ['IN_REPAIR', 'QC', 'READY', 'DELIVERED'].includes(updated.status) ? updated.status : 'APPROVED',
              quoteStatus: 'APPROVED',
            }
            handleUpdateRepair(approved)
            setEditingQuoteRepair(null)
            toast.success(`Quotation approved for ${approved.repairNo}! Ready for workbench.`)
          }}
        />
      )}

      {/* Customer Delivery & Settlement Modal */}
      {deliveringRepair && (
        <DeliverySettlementModal
          repair={deliveringRepair}
          onClose={() => setDeliveringRepair(null)}
          onCompleteDelivery={(deliveredItem) => {
            handleUpdateRepair(deliveredItem)
            setDeliveringRepair(null)
            setGatePassRepair(deliveredItem)
            toast.success(`Delivery completed for ${deliveredItem.repairNo}! Gate pass generated.`)
          }}
        />
      )}

      {/* Gate Pass Printable Modal */}
      {gatePassRepair && (
        <GatePassModal
          repair={gatePassRepair}
          onClose={() => setGatePassRepair(null)}
        />
      )}
    </div>
  )
}

// ═════════════════════════════════════════════════════════════════════════════════
// ─── TAB 1: REPAIR ORDERS & TRACKING ─────────────────────────────────────────────
// ═════════════════════════════════════════════════════════════════════════════════

function RepairOrdersTab({
  repairs,
  onSelect,
  onStatusChange,
  onOpenNew,
  onOpenEstimate,
}: {
  repairs: RepairItem[]
  onSelect: (r: RepairItem) => void
  onStatusChange: (id: string, status: RepairStatus) => void
  onOpenNew: () => void
  onOpenEstimate: (r: RepairItem) => void
}) {
  const [view, setView] = useState<'KANBAN' | 'TABLE'>('TABLE')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('ALL')

  const metrics = useMemo(() => {
    const active = repairs.filter(r => r.status !== 'DELIVERED').length
    const onWorkbench = repairs.filter(r => r.status === 'IN_REPAIR').length
    const inQC = repairs.filter(r => r.status === 'QC').length
    const ready = repairs.filter(r => r.status === 'READY').length
    return { active, onWorkbench, inQC, ready }
  }, [repairs])

  const filtered = useMemo(() => {
    return repairs.filter(r => {
      const matchQuery =
        r.repairNo.toLowerCase().includes(query.toLowerCase()) ||
        r.customer.toLowerCase().includes(query.toLowerCase()) ||
        r.item.toLowerCase().includes(query.toLowerCase()) ||
        r.assignedTo.toLowerCase().includes(query.toLowerCase())
      const matchStatus = statusFilter === 'ALL' || r.status === statusFilter
      return matchQuery && matchStatus
    })
  }, [repairs, query, statusFilter])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* KPI Metrics */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
        <MetricCard title="Active Repairs" value={metrics.active} sub="In workshop pipeline" icon={Wrench} color="hsl(var(--primary))" />
        <MetricCard title="On Workbench" value={metrics.onWorkbench} sub="Artisan in-progress" icon={Clock} color="hsl(15, 80%, 50%)" />
        <MetricCard title="Quality Check" value={metrics.inQC} sub="Purity & defect audit" icon={BadgeCheck} color="hsl(180, 50%, 40%)" />
        <MetricCard title="Ready for Delivery" value={metrics.ready} sub="Awaiting customer pickup" icon={CheckCircle2} color="hsl(142, 60%, 40%)" />
      </div>

      {/* Filters and Controls */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>

        {/* Status Filter Pills */}
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4, maxWidth: '100%' }}>
          <button
            onClick={() => setStatusFilter('ALL')}
            style={{
              padding: '6px 12px',
              borderRadius: 6,
              fontSize: 12,
              fontWeight: 600,
              border: statusFilter === 'ALL' ? '1px solid hsl(var(--primary))' : '1px solid var(--color-border)',
              background: statusFilter === 'ALL' ? 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)' : 'var(--color-card)',
              color: statusFilter === 'ALL' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            All ({repairs.length})
          </button>
          {REPAIR_STATUSES.map(s => {
            const count = repairs.filter(r => r.status === s.id).length
            const isSel = statusFilter === s.id
            return (
              <button
                key={s.id}
                onClick={() => setStatusFilter(s.id)}
                style={{
                  padding: '6px 12px',
                  borderRadius: 6,
                  fontSize: 12,
                  fontWeight: 600,
                  border: isSel ? `1px solid ${s.color}` : '1px solid var(--color-border)',
                  background: isSel ? `color-mix(in srgb, ${s.color} 15%, transparent)` : 'var(--color-card)',
                  color: isSel ? s.color : 'var(--color-muted-foreground)',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {s.label} ({count})
              </button>
            )
          })}
        </div>

        {/* Right side search & view switcher */}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <div style={{ position: 'relative', width: 260 }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
            <input
              type="text"
              placeholder="Search repair no, customer..."
              value={query}
              onChange={e => setQuery(e.target.value)}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '7px 10px 7px 32px',
                fontSize: 12.5,
                border: '1px solid var(--color-border)',
                borderRadius: 6,
                outline: 'none',
                fontFamily: 'inherit',
                color: 'var(--color-foreground)',
                background: 'var(--color-card)',
              }}
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}
              >
                <X size={12} />
              </button>
            )}
          </div>

          <div style={{ display: 'flex', background: 'hsl(var(--muted))', borderRadius: 6, padding: 3 }}>
            <button
              onClick={() => setView('TABLE')}
              title="Table View"
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                width: 30, height: 26, borderRadius: 4, border: 'none',
                background: view === 'TABLE' ? 'hsl(var(--card))' : 'transparent',
                boxShadow: view === 'TABLE' ? '0 1px 3px rgba(0,0,0,0.15)' : 'none',
                color: view === 'TABLE' ? 'var(--color-foreground)' : 'var(--color-muted-foreground)',
                cursor: 'pointer',
              }}
            >
              <List size={15} />
            </button>
            <button
              onClick={() => setView('KANBAN')}
              title="Kanban Board"
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                width: 30, height: 26, borderRadius: 4, border: 'none',
                background: view === 'KANBAN' ? 'hsl(var(--card))' : 'transparent',
                boxShadow: view === 'KANBAN' ? '0 1px 3px rgba(0,0,0,0.15)' : 'none',
                color: view === 'KANBAN' ? 'var(--color-foreground)' : 'var(--color-muted-foreground)',
                cursor: 'pointer',
              }}
            >
              <LayoutGrid size={15} />
            </button>
          </div>
        </div>

      </div>

      {/* Main View Area */}
      <div style={{ minHeight: 480 }}>
        {view === 'KANBAN' ? (
          <KanbanBoard repairs={filtered} onSelect={onSelect} onStatusChange={onStatusChange} />
        ) : (
          <RepairTableView repairs={filtered} onSelect={onSelect} onOpenEstimate={onOpenEstimate} />
        )}
      </div>

    </div>
  )
}

// ─── Table View (Fixed clipping & width) ──────────────────────────────────────

function RepairTableView({
  repairs,
  onSelect,
  onOpenEstimate,
}: {
  repairs: RepairItem[]
  onSelect: (r: RepairItem) => void
  onOpenEstimate: (r: RepairItem) => void
}) {
  return (
    <StickyTableContainer
      maxHeight="none"
      scrollbarLabel="Repair orders horizontal scrollbar"
      showStickyScrollbar={true}
      hideNativeScrollbar={true}
      style={{
        background: 'var(--color-card)',
        border: '1px solid var(--color-border)',
        borderRadius: 8,
        boxShadow: '0 4px 14px rgba(0,0,0,0.03)',
      }}
    >
      <table style={{ width: '100%', minWidth: 1100, borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th scope="col" style={{ ...TH, width: 110 }}>Repair No</th>
            <th scope="col" style={{ ...TH, width: 160 }}>Customer</th>
            <th scope="col" style={{ ...TH, width: 220 }}>Jewellery Item</th>
            <th scope="col" style={{ ...TH, width: 90 }}>Weight</th>
            <th scope="col" style={{ ...TH, textAlign: 'right', width: 110 }}>Estimate</th>
            <th scope="col" style={{ ...TH, textAlign: 'right', width: 110 }}>Actual Cost</th>
            <th scope="col" style={{ ...TH, width: 150 }}>Assigned To</th>
            <th scope="col" style={{ ...TH, width: 100 }}>Received</th>
            <th scope="col" style={{ ...TH, width: 100 }}>Expected</th>
            <th scope="col" style={{ ...TH, width: 140, textAlign: 'center' }}>Status</th>
            <th scope="col" style={{ ...TH, width: 90, textAlign: 'right' }}>Action</th>
          </tr>
        </thead>
        <tbody>
          {repairs.map(r => (
            <tr
              key={r.id}
              onClick={() => onSelect(r)}
              style={{ cursor: 'pointer', transition: 'background 0.12s' }}
              onMouseEnter={e => (e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 6%, transparent)')}
              onMouseLeave={e => (e.currentTarget.style.background = '')}
            >
              <td style={{ ...TD, fontWeight: 700, color: 'hsl(var(--primary))' }}>{r.repairNo}</td>
              <td style={TD}>
                <div style={{ fontWeight: 600 }}>{r.customer}</div>
                {r.phone && <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{r.phone}</div>}
              </td>
              <td style={TD}>
                <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{r.item}</div>
                <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>{r.category} · {r.metal} {r.purity}</div>
              </td>
              <td style={{ ...TD, fontWeight: 600 }}>{fmtWt(r.weight)}</td>
              <td style={{ ...TD, textAlign: 'right', fontWeight: 600, color: r.estimate > 0 ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)' }}>
                {r.estimate > 0 ? fmt(r.estimate) : '—'}
              </td>
              <td style={{ ...TD, textAlign: 'right', fontWeight: r.actualCost > 0 ? 600 : 400, color: r.actualCost > 0 ? 'hsl(142,65%,45%)' : 'var(--color-muted-foreground)' }}>
                {r.actualCost > 0 ? fmt(r.actualCost) : '—'}
              </td>
              <td style={{ ...TD, fontSize: 12 }}>
                {r.assignedTo ? (
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600, color: 'var(--color-foreground)' }}>
                      <Wrench size={12} style={{ color: 'hsl(var(--primary))' }} /> {r.assignedTo}
                    </span>
                    {(r.assignedKarigar?.artisanType || (r.assignedKarigarId && MOCK_ACTIVE_ARTISANS.find(a => a.id === r.assignedKarigarId)?.artisanType)) && (
                      <span
                        data-testid="table-artisan-badge"
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          padding: '1px 6px',
                          borderRadius: 4,
                          background: getArtisanTypeMeta(r.assignedKarigar?.artisanType || MOCK_ACTIVE_ARTISANS.find(a => a.id === r.assignedKarigarId)?.artisanType).bg,
                          color: getArtisanTypeMeta(r.assignedKarigar?.artisanType || MOCK_ACTIVE_ARTISANS.find(a => a.id === r.assignedKarigarId)?.artisanType).color,
                          border: `1px solid ${getArtisanTypeMeta(r.assignedKarigar?.artisanType || MOCK_ACTIVE_ARTISANS.find(a => a.id === r.assignedKarigarId)?.artisanType).border}`,
                        }}
                      >
                        {getArtisanTypeMeta(r.assignedKarigar?.artisanType || MOCK_ACTIVE_ARTISANS.find(a => a.id === r.assignedKarigarId)?.artisanType).shortLabel}
                      </span>
                    )}
                  </div>
                ) : (
                  <span style={{ color: 'var(--color-muted-foreground)', fontStyle: 'italic' }}>Unassigned</span>
                )}
              </td>
              <td style={{ ...TD, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                {new Date(r.receivedDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
              </td>
              <td style={{ ...TD, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                {new Date(r.expectedDelivery).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
              </td>
              <td style={{ ...TD, textAlign: 'center' }}>
                <StatusBadge status={r.status} />
              </td>
              <td style={{ ...TD, textAlign: 'right' }} onClick={e => e.stopPropagation()}>
                <button
                  onClick={() => onSelect(r)}
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: 11, padding: '4px 8px' }}
                >
                  View
                </button>
              </td>
            </tr>
          ))}
          {repairs.length === 0 && (
            <tr>
              <td colSpan={11} style={{ padding: '60px 0', textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 13 }}>
                No repair orders found matching your search.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </StickyTableContainer>
  )
}

// ─── Kanban Board ─────────────────────────────────────────────────────────────

function KanbanBoard({
  repairs,
  onSelect,
  onStatusChange,
}: {
  repairs: RepairItem[]
  onSelect: (r: RepairItem) => void
  onStatusChange: (id: string, status: RepairStatus) => void
}) {
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [dragOverCol, setDragOverCol] = useState<RepairStatus | null>(null)

  const handleDragStart = (e: React.DragEvent, id: string) => {
    e.dataTransfer.setData('text/plain', id)
    e.dataTransfer.effectAllowed = 'move'
    setDraggedId(id)
  }

  const handleDragOver = (e: React.DragEvent, targetStatus: RepairStatus) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    setDragOverCol(targetStatus)
  }

  const handleDragLeave = () => setDragOverCol(null)

  const handleDrop = (e: React.DragEvent, targetStatus: RepairStatus) => {
    e.preventDefault()
    setDragOverCol(null)
    const id = e.dataTransfer.getData('text/plain')
    if (!id) return

    const repair = repairs.find(r => r.id === id)
    if (!repair) return

    const allowed = VALID_TRANSITIONS[repair.status] ?? []
    if (allowed.includes(targetStatus)) {
      onStatusChange(id, targetStatus)
      toast.success(`${repair.repairNo} moved to ${statusMeta[targetStatus]?.label}`)
    } else {
      toast.error(`Invalid transition from ${statusMeta[repair.status]?.label} to ${statusMeta[targetStatus]?.label}`)
    }
    setDraggedId(null)
  }

  const handleDragEnd = () => {
    setDraggedId(null)
    setDragOverCol(null)
  }

  return (
    <div style={{ display: 'flex', gap: 14, overflowX: 'auto', paddingBottom: 16 }}>
      {REPAIR_STATUSES.map(status => {
        const colRepairs = repairs.filter(r => r.status === status.id)
        const isDragOver = dragOverCol === status.id
        return (
          <div
            key={status.id}
            onDragOver={e => handleDragOver(e, status.id)}
            onDragLeave={handleDragLeave}
            onDrop={e => handleDrop(e, status.id)}
            style={{
              width: 290,
              minWidth: 290,
              display: 'flex',
              flexDirection: 'column',
              background: isDragOver ? 'hsla(38,90%,50%,0.15)' : 'hsl(var(--muted))',
              borderRadius: 8,
              border: isDragOver ? '2px dashed hsl(var(--primary))' : '1px solid var(--color-border)',
              transition: 'all 0.15s ease',
              maxHeight: 'calc(100vh - 280px)',
            }}
          >
            {/* Column Header */}
            <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--color-card)', borderTopLeftRadius: 8, borderTopRightRadius: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: status.color }} />
                <span style={{ fontSize: 12, fontWeight: 700, color: status.color, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  {status.label}
                </span>
              </div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', background: 'hsl(var(--muted))', padding: '2px 8px', borderRadius: 12 }}>
                {colRepairs.length}
              </div>
            </div>

            {/* Column Cards */}
            <div style={{ flex: 1, padding: 10, display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto' }}>
              {colRepairs.map(repair => {
                const canDrag = (VALID_TRANSITIONS[repair.status]?.length ?? 0) > 0
                return (
                  <div
                    key={repair.id}
                    draggable={canDrag}
                    onDragStart={e => handleDragStart(e, repair.id)}
                    onDragEnd={handleDragEnd}
                    onClick={() => onSelect(repair)}
                    style={{
                      background: 'var(--color-card)',
                      padding: 12,
                      borderRadius: 6,
                      border: draggedId === repair.id ? '2px solid hsl(var(--primary))' : '1px solid var(--color-border)',
                      boxShadow: '0 2px 5px rgba(0,0,0,0.03)',
                      cursor: canDrag ? 'grab' : 'pointer',
                      opacity: draggedId === repair.id ? 0.4 : 1,
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
                      <span style={{ fontSize: 12, fontWeight: 800, color: 'hsl(var(--primary))' }}>{repair.repairNo}</span>
                      <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Calendar size={11} />
                        {new Date(repair.expectedDelivery).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                      </span>
                    </div>

                    <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 2 }}>
                      {repair.item}
                    </div>

                    <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 4, marginBottom: 6 }}>
                      <User size={11} /> {repair.customer} • {fmtWt(repair.weight)}
                    </div>

                    {repair.assignedTo && (
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 4, marginBottom: 6, flexWrap: 'wrap' }}>
                        <Wrench size={10} style={{ color: 'hsl(var(--primary))' }} />
                        <span>{repair.assignedTo}</span>
                        {(repair.assignedKarigar?.artisanType || (repair.assignedKarigarId && MOCK_ACTIVE_ARTISANS.find(a => a.id === repair.assignedKarigarId)?.artisanType)) && (
                          <span
                            data-testid="kanban-artisan-badge"
                            style={{
                              fontSize: 9.5,
                              fontWeight: 700,
                              padding: '0 4px',
                              borderRadius: 3,
                              background: getArtisanTypeMeta(repair.assignedKarigar?.artisanType || MOCK_ACTIVE_ARTISANS.find(a => a.id === repair.assignedKarigarId)?.artisanType).bg,
                              color: getArtisanTypeMeta(repair.assignedKarigar?.artisanType || MOCK_ACTIVE_ARTISANS.find(a => a.id === repair.assignedKarigarId)?.artisanType).color,
                              border: `1px solid ${getArtisanTypeMeta(repair.assignedKarigar?.artisanType || MOCK_ACTIVE_ARTISANS.find(a => a.id === repair.assignedKarigarId)?.artisanType).border}`,
                            }}
                          >
                            {getArtisanTypeMeta(repair.assignedKarigar?.artisanType || MOCK_ACTIVE_ARTISANS.find(a => a.id === repair.assignedKarigarId)?.artisanType).shortLabel}
                          </span>
                        )}
                      </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--color-border)', paddingTop: 6, marginTop: 4 }}>
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: repair.estimate > 0 ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)' }}>
                        {repair.estimate > 0 ? fmt(repair.estimate) : 'Pending Est.'}
                      </span>
                      <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>{repair.category}</span>
                    </div>
                  </div>
                )
              })}
              {colRepairs.length === 0 && (
                <div style={{ padding: '24px 12px', textAlign: 'center', fontSize: 11.5, color: 'var(--color-muted-foreground)', fontStyle: 'italic' }}>
                  No jobs in {status.label}
                </div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ═════════════════════════════════════════════════════════════════════════════════
// ─── TAB 2: ESTIMATION & QUOTATIONS ──────────────────────────────────────────────
// ═════════════════════════════════════════════════════════════════════════════════

function EstimationTab({
  repairs,
  onOpenEstimate,
  onQuickApprove,
  onSelect,
}: {
  repairs: RepairItem[]
  onOpenEstimate: (r: RepairItem) => void
  onQuickApprove: (id: string) => void
  onSelect: (r: RepairItem) => void
}) {
  const [filter, setFilter] = useState<'ALL' | 'PENDING' | 'SENT' | 'APPROVED'>('ALL')
  const [search, setSearch] = useState('')

  const metrics = useMemo(() => {
    const needsEstimate = repairs.filter(r => isRepairPendingEstimate(r)).length
    const awaitingApproval = repairs.filter(r => isRepairAwaitingApproval(r)).length
    const approved = repairs.filter(r => isRepairApproved(r)).length
    const totalPipelineValue = repairs.reduce((acc, r) => acc + (r.estimate || 0), 0)
    return { needsEstimate, awaitingApproval, approved, totalPipelineValue }
  }, [repairs])

  const filtered = useMemo(() => {
    return repairs.filter(r => {
      const matchSearch =
        r.repairNo.toLowerCase().includes(search.toLowerCase()) ||
        r.customer.toLowerCase().includes(search.toLowerCase()) ||
        r.item.toLowerCase().includes(search.toLowerCase())

      if (!matchSearch) return false

      if (filter === 'PENDING') {
        return isRepairPendingEstimate(r)
      }
      if (filter === 'SENT') {
        return isRepairAwaitingApproval(r)
      }
      if (filter === 'APPROVED') {
        return isRepairApproved(r)
      }
      return true
    })
  }, [repairs, search, filter])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
        <MetricCard title="Needs Inspection / Quote" value={metrics.needsEstimate} sub="Awaiting diagnosis & rates" icon={Calculator} color="hsl(217, 65%, 50%)" />
        <MetricCard title="Awaiting Customer Approval" value={metrics.awaitingApproval} sub="Quote sent to customer" icon={MessageSquare} color="hsl(262, 50%, 52%)" />
        <MetricCard title="Approved Quotes" value={metrics.approved} sub="Work authorized" icon={CheckCircle2} color="hsl(142, 60%, 40%)" />
        <MetricCard title="Total Pipeline Value" value={fmt(metrics.totalPipelineValue)} sub="Estimated repair billings" icon={IndianRupee} color="hsl(var(--primary))" />
      </div>

      {/* Controls Bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={() => setFilter('ALL')}
            style={{
              padding: '6px 14px', borderRadius: 6, fontSize: 12.5, fontWeight: 600,
              border: filter === 'ALL' ? '1px solid hsl(var(--primary))' : '1px solid var(--color-border)',
              background: filter === 'ALL' ? 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)' : 'var(--color-card)',
              color: filter === 'ALL' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
              cursor: 'pointer',
            }}
          >
            All Quotes ({repairs.length})
          </button>
          <button
            onClick={() => setFilter('PENDING')}
            style={{
              padding: '6px 14px', borderRadius: 6, fontSize: 12.5, fontWeight: 600,
              border: filter === 'PENDING' ? '1px solid hsl(217,65%,50%)' : '1px solid var(--color-border)',
              background: filter === 'PENDING' ? 'color-mix(in srgb, hsl(217,65%,50%) 15%, transparent)' : 'var(--color-card)',
              color: filter === 'PENDING' ? 'hsl(217,65%,50%)' : 'var(--color-muted-foreground)',
              cursor: 'pointer',
            }}
          >
            Needs Estimate ({metrics.needsEstimate})
          </button>
          <button
            onClick={() => setFilter('SENT')}
            style={{
              padding: '6px 14px', borderRadius: 6, fontSize: 12.5, fontWeight: 600,
              border: filter === 'SENT' ? '1px solid hsl(262,50%,52%)' : '1px solid var(--color-border)',
              background: filter === 'SENT' ? 'color-mix(in srgb, hsl(262,50%,52%) 15%, transparent)' : 'var(--color-card)',
              color: filter === 'SENT' ? 'hsl(262,50%,52%)' : 'var(--color-muted-foreground)',
              cursor: 'pointer',
            }}
          >
            Awaiting Approval ({metrics.awaitingApproval})
          </button>
          <button
            onClick={() => setFilter('APPROVED')}
            style={{
              padding: '6px 14px', borderRadius: 6, fontSize: 12.5, fontWeight: 600,
              border: filter === 'APPROVED' ? '1px solid hsl(142,60%,40%)' : '1px solid var(--color-border)',
              background: filter === 'APPROVED' ? 'color-mix(in srgb, hsl(142,60%,40%) 15%, transparent)' : 'var(--color-card)',
              color: filter === 'APPROVED' ? 'hsl(142,60%,40%)' : 'var(--color-muted-foreground)',
              cursor: 'pointer',
            }}
          >
            Approved ({metrics.approved})
          </button>
        </div>

        <div style={{ position: 'relative', width: 260 }}>
          <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
          <input
            type="text"
            placeholder="Search quotes..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{
              width: '100%', boxSizing: 'border-box', padding: '7px 10px 7px 32px', fontSize: 12.5,
              border: '1px solid var(--color-border)', borderRadius: 6, outline: 'none',
              fontFamily: 'inherit', color: 'var(--color-foreground)', background: 'var(--color-card)',
            }}
          />
        </div>
      </div>

      {/* Quotation Table */}
      <StickyTableContainer
        maxHeight="none"
        scrollbarLabel="Repair estimates horizontal scrollbar"
        showStickyScrollbar={true}
        hideNativeScrollbar={true}
        style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 8,
          boxShadow: '0 4px 14px rgba(0,0,0,0.03)',
        }}
      >
        <table style={{ width: '100%', minWidth: 1150, borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th scope="col" style={{ ...TH, width: 110 }}>Quote / Repair</th>
              <th scope="col" style={{ ...TH, width: 180 }}>Customer</th>
              <th scope="col" style={{ ...TH, width: 220 }}>Jewellery & Defect</th>
              <th scope="col" style={{ ...TH, width: 80 }}>Weight</th>
              <th scope="col" style={{ ...TH, textAlign: 'right', width: 100 }}>Metal Cost</th>
              <th scope="col" style={{ ...TH, textAlign: 'right', width: 100 }}>Labour / Artisan</th>
              <th scope="col" style={{ ...TH, textAlign: 'right', width: 110 }}>Total Estimate</th>
              <th scope="col" style={{ ...TH, textAlign: 'right', width: 100 }}>Advance Paid</th>
              <th scope="col" style={{ ...TH, width: 140, textAlign: 'center' }}>Approval Status</th>
              <th scope="col" style={{ ...TH, width: 180, textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(r => {
              const quoteStatus: 'APPROVED' | 'SENT' | 'PENDING' = isRepairApproved(r)
                ? 'APPROVED'
                : isRepairAwaitingApproval(r)
                ? 'SENT'
                : 'PENDING'

              return (
                <tr
                  key={r.id}
                  onClick={() => onSelect(r)}
                  style={{ cursor: 'pointer', transition: 'background 0.12s' }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 6%, transparent)')}
                  onMouseLeave={e => (e.currentTarget.style.background = '')}
                >
                  <td style={{ ...TD, fontWeight: 700, color: 'hsl(var(--primary))' }}>
                    {r.repairNo}
                  </td>
                  <td style={TD}>
                    <div style={{ fontWeight: 600 }}>{r.customer}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Phone size={10} /> {r.phone || '+91 98XXX XXXXX'}
                    </div>
                  </td>
                  <td style={TD}>
                    <div style={{ fontWeight: 600 }}>{r.item}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {r.problem}
                    </div>
                  </td>
                  <td style={{ ...TD, fontWeight: 600 }}>{fmtWt(r.weight)}</td>
                  <td style={{ ...TD, textAlign: 'right', fontSize: 12.5 }}>
                    {r.metalCost ? fmt(r.metalCost) : '—'}
                  </td>
                  <td style={{ ...TD, textAlign: 'right', fontSize: 12.5 }}>
                    {r.labourCost ? fmt(r.labourCost) : '—'}
                  </td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: 700, color: r.estimate > 0 ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)' }}>
                    {r.estimate > 0 ? fmt(r.estimate) : 'Pending'}
                  </td>
                  <td style={{ ...TD, textAlign: 'right', fontSize: 12.5, color: r.advancePaid ? 'hsl(142,60%,40%)' : 'var(--color-muted-foreground)' }}>
                    {r.advancePaid ? fmt(r.advancePaid) : '₹0'}
                  </td>
                  <td style={{ ...TD, textAlign: 'center' }}>
                    {quoteStatus === 'APPROVED' ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 8px', borderRadius: 12, fontSize: 11, fontWeight: 700, background: 'hsla(142,60%,45%,0.15)', color: 'hsl(142,65%,40%)' }}>
                        <CheckCircle2 size={11} /> Approved
                      </span>
                    ) : quoteStatus === 'SENT' ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 8px', borderRadius: 12, fontSize: 11, fontWeight: 700, background: 'hsla(262,50%,52%,0.15)', color: 'hsl(262,50%,52%)' }}>
                        <Clock size={11} /> Awaiting Cust.
                      </span>
                    ) : (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 8px', borderRadius: 12, fontSize: 11, fontWeight: 700, background: 'hsla(38,90%,50%,0.15)', color: 'hsl(38,90%,40%)' }}>
                        <AlertTriangle size={11} /> Needs Quote
                      </span>
                    )}
                  </td>
                  <td style={{ ...TD, textAlign: 'right' }} onClick={e => e.stopPropagation()}>
                    <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                      <button
                        onClick={() => onOpenEstimate(r)}
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: 11.5, padding: '4px 8px', display: 'flex', alignItems: 'center', gap: 4 }}
                      >
                        <Calculator size={12} /> {quoteStatus === 'APPROVED' ? 'Edit Approved Quote' : r.estimate > 0 ? 'Edit Quote' : 'Create Quote'}
                      </button>
                      {quoteStatus !== 'APPROVED' && (
                        <button
                          onClick={() => onQuickApprove(r.id)}
                          className="btn btn-primary btn-sm"
                          style={{ fontSize: 11.5, padding: '4px 8px', display: 'flex', alignItems: 'center', gap: 4 }}
                        >
                          <Check size={12} /> Approve
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={10} style={{ padding: '60px 0', textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 13 }}>
                  No quotations found matching your criteria.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </StickyTableContainer>

    </div>
  )
}

// ═════════════════════════════════════════════════════════════════════════════════
// ─── TAB 3: CUSTOMER DELIVERY & HANDOVER ─────────────────────────────────────────
// ═════════════════════════════════════════════════════════════════════════════════

function CustomerDeliveryTab({
  repairs,
  onDeliver,
  onPrintGatePass,
  onSelect,
}: {
  repairs: RepairItem[]
  onDeliver: (r: RepairItem) => void
  onPrintGatePass: (r: RepairItem) => void
  onSelect: (r: RepairItem) => void
}) {
  const [filter, setFilter] = useState<'READY' | 'DELIVERED' | 'ALL'>('READY')
  const [search, setSearch] = useState('')

  const metrics = useMemo(() => {
    const readyCount = repairs.filter(r => r.status === 'READY').length
    const deliveredCount = repairs.filter(r => r.status === 'DELIVERED').length
    const pendingBalance = repairs
      .filter(r => r.status === 'READY')
      .reduce((acc, r) => acc + Math.max(0, (r.actualCost || r.estimate || 0) - (r.advancePaid || 0)), 0)
    const completedRevenue = repairs
      .filter(r => r.status === 'DELIVERED')
      .reduce((acc, r) => acc + (r.actualCost || r.estimate || 0), 0)

    return { readyCount, deliveredCount, pendingBalance, completedRevenue }
  }, [repairs])

  // Copy WhatsApp pickup notification to clipboard
  const handleCopyPickupWhatsApp = (r: RepairItem) => {
    const finalWt = r.deliveredWeight || r.weight
    const totalCost = r.actualCost > 0 ? r.actualCost : r.estimate
    const advance = r.advancePaid || 0
    const balanceDue = Math.max(0, totalCost - advance)

    const text = `*JewelOS — Your Jewellery is Ready for Pickup!* 💍✨\n` +
      `Dear ${r.customer},\n` +
      `Your repair order *${r.repairNo}* (${r.item}) has passed inspection and is packaged and ready for collection at our showroom.\n\n` +
      `• Certified Weight: ${fmtWt(finalWt)} (${r.metal} ${r.purity})\n` +
      `• Total Bill: ${fmt(totalCost)}\n` +
      `• Advance Paid: ${fmt(advance)}\n` +
      `• Balance Due on Handover: ${fmt(balanceDue)}\n\n` +
      `Please visit our Main Branch showroom to inspect and receive your jewellery with official gate pass voucher.`

    navigator.clipboard.writeText(text)
    toast.success(`Pickup notification copied to clipboard for ${r.customer}!`)
  }

  const filtered = useMemo(() => {
    return repairs.filter(r => {
      const matchSearch =
        r.repairNo.toLowerCase().includes(search.toLowerCase()) ||
        r.customer.toLowerCase().includes(search.toLowerCase()) ||
        r.item.toLowerCase().includes(search.toLowerCase()) ||
        (r.deliveredTo && r.deliveredTo.toLowerCase().includes(search.toLowerCase())) ||
        (r.phone && r.phone.includes(search))

      if (!matchSearch) return false

      if (filter === 'READY') return r.status === 'READY'
      if (filter === 'DELIVERED') return r.status === 'DELIVERED'
      return r.status === 'READY' || r.status === 'DELIVERED'
    })
  }, [repairs, search, filter])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* Interactive Delivery KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
        <div
          data-testid="delivery-kpi-ready"
          onClick={() => setFilter('READY')}
          style={{
            cursor: 'pointer',
            borderRadius: 8,
            transition: 'all 0.15s ease',
            outline: filter === 'READY' ? '2px solid hsl(142, 60%, 40%)' : 'none',
          }}
          title="Filter to items ready for customer pickup"
        >
          <MetricCard
            title="Ready for Handover"
            value={metrics.readyCount}
            sub="QC passed & packaged"
            icon={PackageCheck}
            color="hsl(142, 60%, 40%)"
          />
        </div>

        <div
          data-testid="delivery-kpi-delivered"
          onClick={() => setFilter('DELIVERED')}
          style={{
            cursor: 'pointer',
            borderRadius: 8,
            transition: 'all 0.15s ease',
            outline: filter === 'DELIVERED' ? '2px solid hsl(var(--primary))' : 'none',
          }}
          title="Filter to completed delivery handovers"
        >
          <MetricCard
            title="Delivered Jobs"
            value={metrics.deliveredCount}
            sub="Completed handovers"
            icon={Truck}
            color="hsl(220, 13%, 40%)"
          />
        </div>

        <div
          data-testid="delivery-kpi-balance"
          onClick={() => setFilter('READY')}
          style={{ cursor: 'pointer', borderRadius: 8 }}
          title="View balance to collect on pickup"
        >
          <MetricCard
            title="Pending Balance Collection"
            value={fmt(metrics.pendingBalance)}
            sub="Due on pickup"
            icon={IndianRupee}
            color="hsl(38, 90%, 50%)"
          />
        </div>

        <div
          data-testid="delivery-kpi-revenue"
          onClick={() => setFilter('DELIVERED')}
          style={{ cursor: 'pointer', borderRadius: 8 }}
          title="View total delivered revenue"
        >
          <MetricCard
            title="Delivered Revenue"
            value={fmt(metrics.completedRevenue)}
            sub="Total settled repairs"
            icon={FileCheck2}
            color="hsl(var(--primary))"
          />
        </div>
      </div>

      {/* Controls Bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            data-testid="filter-ready-btn"
            onClick={() => setFilter('READY')}
            style={{
              padding: '6px 14px', borderRadius: 6, fontSize: 12.5, fontWeight: 600,
              border: filter === 'READY' ? '1px solid hsl(142,60%,40%)' : '1px solid var(--color-border)',
              background: filter === 'READY' ? 'color-mix(in srgb, hsl(142,60%,40%) 15%, transparent)' : 'var(--color-card)',
              color: filter === 'READY' ? 'hsl(142,60%,40%)' : 'var(--color-muted-foreground)',
              cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 6,
            }}
          >
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'hsl(142,60%,40%)' }} />
            Ready for Pickup ({metrics.readyCount})
          </button>
          <button
            type="button"
            data-testid="filter-delivered-btn"
            onClick={() => setFilter('DELIVERED')}
            style={{
              padding: '6px 14px', borderRadius: 6, fontSize: 12.5, fontWeight: 600,
              border: filter === 'DELIVERED' ? '1px solid hsl(var(--primary))' : '1px solid var(--color-border)',
              background: filter === 'DELIVERED' ? 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)' : 'var(--color-card)',
              color: filter === 'DELIVERED' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
              cursor: 'pointer',
            }}
          >
            Delivered History ({metrics.deliveredCount})
          </button>
          <button
            type="button"
            data-testid="filter-all-btn"
            onClick={() => setFilter('ALL')}
            style={{
              padding: '6px 14px', borderRadius: 6, fontSize: 12.5, fontWeight: 600,
              border: filter === 'ALL' ? '1px solid var(--color-foreground)' : '1px solid var(--color-border)',
              background: filter === 'ALL' ? 'hsl(var(--muted))' : 'var(--color-card)',
              color: filter === 'ALL' ? 'var(--color-foreground)' : 'var(--color-muted-foreground)',
              cursor: 'pointer',
            }}
          >
            All Handover Records ({metrics.readyCount + metrics.deliveredCount})
          </button>
        </div>

        <div style={{ position: 'relative', width: 280 }}>
          <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
          <input
            type="text"
            data-testid="delivery-search-input"
            placeholder="Search customer, repair #, item..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{
              width: '100%', boxSizing: 'border-box', padding: '7px 10px 7px 32px', fontSize: 12.5,
              border: '1px solid var(--color-border)', borderRadius: 6, outline: 'none',
              fontFamily: 'inherit', color: 'var(--color-foreground)', background: 'var(--color-card)',
            }}
          />
        </div>
      </div>

      {/* Delivery Table */}
      <StickyTableContainer
        maxHeight="none"
        scrollbarLabel="Customer delivery horizontal scrollbar"
        showStickyScrollbar={true}
        hideNativeScrollbar={true}
        style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 8,
          boxShadow: '0 4px 14px rgba(0,0,0,0.03)',
        }}
      >
        <table style={{ width: '100%', minWidth: 1060, borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th scope="col" style={{ ...TH, width: 110, position: 'sticky', left: 0, zIndex: 3, background: 'hsl(var(--muted))' }}>Repair No</th>
              <th scope="col" style={{ ...TH, width: 170 }}>Customer</th>
              <th scope="col" style={{ ...TH, width: 200 }}>Jewellery Item</th>
              <th scope="col" style={{ ...TH, width: 150 }}>Weight Verification</th>
              <th scope="col" style={{ ...TH, textAlign: 'right', width: 95 }}>Total Cost</th>
              <th scope="col" style={{ ...TH, textAlign: 'right', width: 95 }}>Advance Paid</th>
              <th scope="col" style={{ ...TH, textAlign: 'right', width: 100 }}>Balance Due</th>
              <th scope="col" style={{ ...TH, width: 140, textAlign: 'center' }}>Delivery Status</th>
              <th scope="col" style={{ ...TH, width: 180, textAlign: 'right', position: 'sticky', right: 0, zIndex: 3, background: 'hsl(var(--muted))' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(r => {
              const totalCost = r.actualCost > 0 ? r.actualCost : r.estimate
              const advance = r.advancePaid || 0
              const balanceDue = Math.max(0, totalCost - advance)
              const isReady = r.status === 'READY'
              const isDelivered = r.status === 'DELIVERED'

              const finalWt = r.deliveredWeight || r.weight
              const wtDiff = finalWt - r.weight

              return (
                <tr
                  key={r.id}
                  onClick={() => {
                    if (isReady) {
                      onDeliver(r)
                    } else {
                      onPrintGatePass(r)
                    }
                  }}
                  style={{ cursor: 'pointer', transition: 'background 0.12s' }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 6%, transparent)')}
                  onMouseLeave={e => (e.currentTarget.style.background = '')}
                >
                  <td style={{ ...TD, fontWeight: 700, color: 'hsl(var(--primary))', position: 'sticky', left: 0, zIndex: 1, background: 'var(--color-card)' }}>
                    {r.repairNo}
                  </td>
                  <td style={TD}>
                    <div style={{ fontWeight: 600 }}>{r.customer}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>{r.phone || '+91 98XXX XXXXX'}</div>
                  </td>
                  <td style={TD}>
                    <div style={{ fontWeight: 600 }}>{r.item}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>{r.metal} {r.purity}</div>
                  </td>
                  <td style={TD}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                      <Scale size={12} style={{ color: 'hsl(var(--primary))' }} />
                      <span>{fmtWt(r.weight)}</span>
                      <ArrowRight size={10} style={{ color: 'var(--color-muted-foreground)' }} />
                      <span style={{ fontWeight: 600 }}>{fmtWt(finalWt)}</span>
                    </div>
                    <div style={{ fontSize: 10.5, color: Math.abs(wtDiff) > 0.001 ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)', marginTop: 2 }}>
                      {wtDiff > 0.001 ? `+${fmtWt(wtDiff)} (Added metal/clasp)` :
                       wtDiff < -0.001 ? `${fmtWt(wtDiff)} (Polishing loss)` : 'Exact match ±0.000g'}
                    </div>
                  </td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: 600 }}>
                    {fmt(totalCost)}
                  </td>
                  <td style={{ ...TD, textAlign: 'right', fontSize: 12.5, color: advance > 0 ? 'hsl(142,60%,40%)' : 'var(--color-muted-foreground)' }}>
                    {advance > 0 ? fmt(advance) : '₹0'}
                  </td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: 700, color: balanceDue > 0 ? 'hsl(0, 75%, 50%)' : 'hsl(142,65%,40%)' }}>
                    {balanceDue > 0 ? fmt(balanceDue) : 'Settled ✓'}
                  </td>
                  <td style={{ ...TD, textAlign: 'center' }}>
                    {isReady ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 20, fontSize: 11, fontWeight: 700, background: 'hsla(142,60%,45%,0.18)', color: 'hsl(142,70%,35%)', border: '1px solid hsla(142,60%,45%,0.4)' }}>
                        <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'hsl(142,70%,40%)', animation: 'pulse 1.8s infinite' }} />
                        Ready for Handover
                      </span>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 8px', borderRadius: 12, fontSize: 11, fontWeight: 600, background: 'hsl(var(--muted))', color: 'var(--color-muted-foreground)' }}>
                          Delivered {r.deliveredDate ? new Date(r.deliveredDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : ''}
                        </span>
                        {r.deliveredTo && (
                          <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>
                            To: {r.deliveredTo} {r.paymentMode ? `(${r.paymentMode})` : ''}
                          </span>
                        )}
                      </div>
                    )}
                  </td>
                  <td style={{ ...TD, textAlign: 'right', position: 'sticky', right: 0, zIndex: 1, background: 'var(--color-card)' }} onClick={e => e.stopPropagation()}>
                    {isReady ? (
                      <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                        <button
                          type="button"
                          data-testid={`notify-whatsapp-btn-${r.id}`}
                          onClick={() => handleCopyPickupWhatsApp(r)}
                          className="btn btn-secondary btn-sm"
                          title="Copy WhatsApp pickup ready alert for customer"
                          style={{ fontSize: 11, padding: '4px 8px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        >
                          <Share2 size={12} style={{ color: '#25D366' }} /> WhatsApp
                        </button>
                        <button
                          type="button"
                          data-testid={`deliver-settle-btn-${r.repairNo}`}
                          data-repair-id={r.id}
                          onClick={() => onDeliver(r)}
                          className="btn btn-primary btn-sm"
                          style={{ fontSize: 11.5, padding: '5px 10px', display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700 }}
                        >
                          <Check size={13} /> Deliver & Settle
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onPrintGatePass(r)}
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: 11.5, padding: '5px 10px', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                      >
                        <Printer size={13} /> Gate Pass
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={9} style={{ padding: '48px 20px', textAlign: 'center' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, maxWidth: 460, margin: '0 auto' }}>
                    <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'hsl(var(--primary))' }}>
                      <PackageCheck size={24} />
                    </div>
                    <div>
                      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-foreground)' }}>
                        {filter === 'READY'
                          ? 'No Repairs Currently Awaiting Pickup'
                          : filter === 'DELIVERED'
                          ? 'No Delivered Records in History'
                          : 'No Delivery Records Found'}
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--color-muted-foreground)', marginTop: 4, lineHeight: 1.5 }}>
                        {filter === 'READY' && metrics.deliveredCount > 0
                          ? `All finished repairs have been handed over to customers. You have ${metrics.deliveredCount} completed delivery records in history.`
                          : search
                          ? `No delivery orders matched "${search}". Try clearing the search query.`
                          : 'Orders appear here once workshop repairs pass QC inspection and are packaged for customer handover.'}
                      </div>
                    </div>
                    {filter === 'READY' && metrics.deliveredCount > 0 && (
                      <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                        <button
                          type="button"
                          onClick={() => setFilter('DELIVERED')}
                          className="btn btn-secondary btn-sm"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}
                        >
                          <Truck size={13} /> View Delivered History ({metrics.deliveredCount})
                        </button>
                        <button
                          type="button"
                          onClick={() => setFilter('ALL')}
                          className="btn btn-primary btn-sm"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}
                        >
                          View All Handover Records
                        </button>
                      </div>
                    )}
                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch('')}
                        className="btn btn-secondary btn-xs"
                        style={{ fontSize: 11 }}
                      >
                        Clear Search
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </StickyTableContainer>

    </div>
  )
}

// ═════════════════════════════════════════════════════════════════════════════════
// ─── MODAL: REPAIR DETAILS & LIFECYCLE ───────────────────────────────────────────
// ═════════════════════════════════════════════════════════════════════════════════

function RepairDetailModal({
  repair,
  onClose,
  onStatusChange,
  onOpenEstimate,
  onOpenDelivery,
  onUpdateRepair,
  isEstimationMode = false,
  onApproveQuote,
}: {
  repair: RepairItem
  onClose: () => void
  onStatusChange: (id: string, status: RepairStatus) => void
  onOpenEstimate: () => void
  onOpenDelivery: () => void
  onUpdateRepair?: (updated: RepairItem) => void
  isEstimationMode?: boolean
  onApproveQuote?: (repair: RepairItem) => void
}) {
  const { user } = useContext(AuthContext) || {}
  const [isReassigning, setIsReassigning] = useState(false)
  const [reassignSearch, setReassignSearch] = useState('')
  const [activeArtisans, setActiveArtisans] = useState<ArtisanSummary[]>([])
  const [isLoadingArtisans, setIsLoadingArtisans] = useState(false)

  // QC modal state
  const [showQcModal, setShowQcModal] = useState(false)
  const [qcWeightInput, setQcWeightInput] = useState(
    repair.deliveredWeight ? String(repair.deliveredWeight) : String(repair.originalWeight ?? repair.weight)
  )
  const [qcNotesInput, setQcNotesInput] = useState(repair.qcNotes || '')

  const isKarigar = user?.role === 'KARIGAR' || (user as any)?.role === 'ARTISAN'
  const isManager = !isKarigar

  useEffect(() => {
    let isMounted = true
    setIsLoadingArtisans(true)
    repairApi.getActiveArtisans(user?.branchId)
      .then(list => {
        if (isMounted) {
          const activeList = (list || []).filter(a => a.status === 'ACTIVE' || (!a.status && a.status !== 'INACTIVE' && a.status !== 'SUSPENDED'))
          setActiveArtisans(activeList.length ? activeList : MOCK_ACTIVE_ARTISANS.filter(a => a.status === 'ACTIVE'))
        }
      })
      .catch(() => {
        if (isMounted) setActiveArtisans(MOCK_ACTIVE_ARTISANS.filter(a => a.status === 'ACTIVE'))
      })
      .finally(() => {
        if (isMounted) setIsLoadingArtisans(false)
      })
    return () => { isMounted = false }
  }, [user?.branchId])

  const filteredReassignArtisans = useMemo(() => {
    const q = reassignSearch.trim().toLowerCase()
    if (!q) return activeArtisans
    return activeArtisans.filter(a =>
      a.name.toLowerCase().includes(q) ||
      (a.code && a.code.toLowerCase().includes(q)) ||
      (a.specialization && a.specialization.toLowerCase().includes(q)) ||
      (a.phone && a.phone.includes(q)) ||
      (a.workshopName && a.workshopName.toLowerCase().includes(q))
    )
  }, [reassignSearch, activeArtisans])

  const handleAssignArtisan = (artisan: ArtisanSummary | null) => {
    const now = new Date().toISOString()
    const updated: RepairItem = {
      ...repair,
      assignedTo: artisan ? artisan.name : '',
      assignedKarigarId: artisan ? artisan.id : null,
      assignedKarigar: artisan || null,
      assignedAt: artisan ? now : null,
      status: artisan && repair.status === 'APPROVED' ? 'ASSIGNED' : repair.status,
    }
    if (artisan) {
      repairApi.assignArtisan(repair.id, artisan.id).catch(() => null)
    } else {
      repairApi.updateRepair(repair.id, {
        assignedTo: '',
        assignedKarigarId: null,
      }).catch(() => null)
    }
    if (onUpdateRepair) onUpdateRepair(updated)
    setIsReassigning(false)
    setReassignSearch('')
    if (artisan) {
      toast.success(`Assigned to ${artisan.name}`)
    } else {
      toast.info(`Artisan unassigned for ${repair.repairNo}`)
    }
  }

  const handleStartInspection = async () => {
    const updated: RepairItem = { ...repair, status: 'INSPECTION' }
    try {
      await repairApi.updateRepair(repair.id, { status: 'INSPECTION' })
    } catch {}
    if (onUpdateRepair) onUpdateRepair(updated)
    onStatusChange(repair.id, 'INSPECTION')
    toast.success(`${repair.repairNo} moved to INSPECTION.`)
  }

  const handleApproveQuoteAction = async () => {
    const updated: RepairItem = { ...repair, status: 'APPROVED', quoteStatus: 'APPROVED' }
    try {
      await repairApi.updateRepair(repair.id, { status: 'APPROVED', quoteStatus: 'APPROVED' })
    } catch {}
    if (onUpdateRepair) onUpdateRepair(updated)
    onStatusChange(repair.id, 'APPROVED')
    toast.success(`Customer quotation approved for ${repair.repairNo}.`)
  }

  const handleStartRepair = async () => {
    if (!repair.assignedKarigarId && !repair.assignedTo) {
      toast.error('An active artisan must be assigned before starting repair work.')
      setIsReassigning(true)
      return
    }
    const updated: RepairItem = { ...repair, status: 'IN_REPAIR' }
    try {
      await repairApi.startRepair(repair.id)
    } catch {}
    if (onUpdateRepair) onUpdateRepair(updated)
    onStatusChange(repair.id, 'IN_REPAIR')
    toast.success(`${repair.repairNo} repair work started in workshop.`)
  }

  const handlePassQc = async () => {
    const numWeight = parseFloat(qcWeightInput)
    if (isNaN(numWeight) || numWeight <= 0) {
      toast.error('Please enter a valid final delivered gross weight.')
      return
    }
    const origWt = repair.originalWeight ?? repair.weight
    const wtDiff = Number((numWeight - origWt).toFixed(3))
    const now = new Date().toISOString()
    const updated: RepairItem = {
      ...repair,
      status: 'READY',
      qcPassed: true,
      qcPassedDate: now,
      deliveredWeight: numWeight,
      weightDifference: wtDiff,
      qcNotes: qcNotesInput || 'QC Passed. Ready for delivery.',
    }
    try {
      await repairApi.submitQc(repair.id, {
        passed: true,
        deliveredWeight: numWeight,
        notes: qcNotesInput || 'QC Passed. Ready for delivery.',
      })
    } catch {}
    if (onUpdateRepair) onUpdateRepair(updated)
    onStatusChange(repair.id, 'READY')
    setShowQcModal(false)
    toast.success(`${repair.repairNo} passed QC! Marked READY for customer delivery.`)
  }

  const handleFailQc = async (notes?: string) => {
    const reason = notes || qcNotesInput || 'QC failed. Returned to artisan for rework.'
    const updated: RepairItem = {
      ...repair,
      status: 'IN_REPAIR',
      qcPassed: false,
      qcNotes: reason,
    }
    try {
      await repairApi.submitQc(repair.id, {
        passed: false,
        notes: reason,
      })
    } catch {}
    if (onUpdateRepair) onUpdateRepair(updated)
    onStatusChange(repair.id, 'IN_REPAIR')
    setShowQcModal(false)
    toast.info(`${repair.repairNo} returned to artisan bench for rework.`)
  }

  const currentStatusIdx = REPAIR_STATUSES.findIndex(s => s.id === repair.status)
  const canAdvance = currentStatusIdx < REPAIR_STATUSES.length - 1
  const canRetreat  = currentStatusIdx > 0

  const advance = () => {
    if (canAdvance) {
      const next = REPAIR_STATUSES[currentStatusIdx + 1].id
      onStatusChange(repair.id, next)
      toast.success(`${repair.repairNo} advanced to ${statusMeta[next]?.label}`)
    }
  }
  const retreat = () => {
    if (canRetreat) {
      const prev = REPAIR_STATUSES[currentStatusIdx - 1].id
      onStatusChange(repair.id, prev)
      toast.info(`${repair.repairNo} moved back to ${statusMeta[prev]?.label}`)
    }
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(3px)' }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{ background: 'var(--color-card)', borderRadius: 12, width: 760, maxHeight: '90vh', boxShadow: '0 24px 52px rgba(0,0,0,0.3)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
      >

        {/* Modal Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '18px 24px', borderBottom: '1px solid var(--color-border)', background: 'var(--color-card)' }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 2 }}>
              {isEstimationMode ? 'Quotation & Repair Overview' : 'Repair Job Overview'}
            </div>
            <h2 style={{ fontSize: 20, fontWeight: 800, color: 'var(--color-foreground)', margin: 0, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span>{repair.repairNo}</span>
              <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--color-muted-foreground)' }}>· {repair.item}</span>
              {isEstimationMode && (
                <span
                  data-testid="quote-approval-status-badge"
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    padding: '3px 10px',
                    borderRadius: 12,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    background: isRepairApproved(repair)
                      ? 'hsla(142,60%,45%,0.15)'
                      : isRepairAwaitingApproval(repair)
                      ? 'hsla(262,50%,52%,0.15)'
                      : repair.quoteStatus === 'REJECTED'
                      ? 'hsla(0,70%,50%,0.15)'
                      : 'hsla(38,90%,50%,0.15)',
                    color: isRepairApproved(repair)
                      ? 'hsl(142,65%,40%)'
                      : isRepairAwaitingApproval(repair)
                      ? 'hsl(262,50%,52%)'
                      : repair.quoteStatus === 'REJECTED'
                      ? 'hsl(0,70%,50%)'
                      : 'hsl(38,90%,40%)',
                    border: `1px solid ${
                      isRepairApproved(repair)
                        ? 'hsla(142,60%,45%,0.3)'
                        : isRepairAwaitingApproval(repair)
                        ? 'hsla(262,50%,52%,0.3)'
                        : repair.quoteStatus === 'REJECTED'
                        ? 'hsla(0,70%,50%,0.3)'
                        : 'hsla(38,90%,50%,0.3)'
                    }`,
                  }}
                >
                  {isRepairApproved(repair) ? (
                    <>
                      <CheckCircle2 size={12} /> Approved Quotation
                    </>
                  ) : isRepairAwaitingApproval(repair) ? (
                    <>
                      <Clock size={12} /> Awaiting Customer Approval
                    </>
                  ) : repair.quoteStatus === 'REJECTED' ? (
                    <>
                      <AlertTriangle size={12} /> Quotation Rejected / Needs Revision
                    </>
                  ) : (
                    <>
                      <Calculator size={12} /> Pending Quote Creation
                    </>
                  )}
                </span>
              )}
            </h2>
          </div>
          <button
            type="button"
            data-testid="close-repair-detail-btn"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onClose()
            }}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        {/* Progress Stepper OR Estimation Review Banner */}
        {!isEstimationMode ? (
          <div style={{ padding: '16px 20px', background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)', overflowX: 'auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', minWidth: 640 }}>
              {REPAIR_STATUSES.map((s, i) => {
                const isPassed = i < currentStatusIdx
                const isCurrent = s.id === repair.status
                return (
                  <div key={s.id} style={{ display: 'flex', alignItems: 'center', flex: 1 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, flex: 1 }}>
                      <div style={{
                        width: 24, height: 24, borderRadius: '50%',
                        background: isPassed ? s.color : isCurrent ? s.color : 'var(--color-card)',
                        color: isPassed || isCurrent ? '#fff' : 'var(--color-muted-foreground)',
                        fontSize: 10, fontWeight: 700,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        border: isCurrent ? `2px solid ${s.color}` : '1px solid var(--color-border)',
                        boxShadow: isCurrent ? `0 0 0 3px ${s.color}35` : 'none',
                      }}>
                        {isPassed ? '✓' : i + 1}
                      </div>
                      <span style={{ fontSize: 9.5, fontWeight: isCurrent ? 800 : 600, color: isCurrent ? s.color : 'var(--color-muted-foreground)', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>
                        {s.label}
                      </span>
                    </div>
                    {i < REPAIR_STATUSES.length - 1 && (
                      <div style={{ height: 2, flex: 1, background: i < currentStatusIdx ? REPAIR_STATUSES[i + 1].color : 'var(--color-border)', margin: '0 4px', marginTop: -14 }} />
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        ) : (
          <div
            data-testid="estimation-mode-banner"
            style={{
              padding: '12px 20px',
              background: 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)',
              borderBottom: '1px solid color-mix(in srgb, hsl(var(--primary)) 20%, transparent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  background: 'color-mix(in srgb, hsl(var(--primary)) 20%, transparent)',
                  color: 'hsl(var(--primary))',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Calculator size={18} />
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)' }}>
                  Estimation & Quotation Review Mode
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                  Review jewellery estimate breakdown, rates, and record customer quotation authorization.
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                data-testid="estimation-banner-edit-quote-btn"
                onClick={onOpenEstimate}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: 11.5, padding: '4px 10px', display: 'flex', alignItems: 'center', gap: 5 }}
              >
                <Calculator size={12} /> {isRepairApproved(repair) ? 'Edit Approved Quote' : repair.estimate > 0 ? 'Edit Quotation' : 'Create Quotation'}
              </button>
              {!isRepairApproved(repair) && onApproveQuote && (
                <button
                  type="button"
                  data-testid="estimation-banner-approve-quote-btn"
                  onClick={() => onApproveQuote(repair)}
                  className="btn btn-primary btn-sm"
                  style={{ fontSize: 11.5, padding: '4px 10px', display: 'flex', alignItems: 'center', gap: 5 }}
                >
                  <Check size={12} /> Approve Quote
                </button>
              )}
            </div>
          </div>
        )}

        {/* Modal Scrollable Body */}
        <div style={{ padding: 24, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 20 }}>

          {/* Row 1: Customer + Jewellery Details */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
            <div style={{ background: 'hsl(var(--muted))', padding: 14, borderRadius: 8, border: '1px solid var(--color-border)' }}>
              <SectionLabel>Customer Contact</SectionLabel>
              <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <User size={15} style={{ color: 'hsl(var(--primary))' }} /> {repair.customer}
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--color-muted-foreground)', marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Phone size={12} /> {repair.phone || '+91 98401 23456'}
              </div>
            </div>

            <div style={{ background: 'hsl(var(--muted))', padding: 14, borderRadius: 8, border: '1px solid var(--color-border)' }}>
              <SectionLabel>Jewellery Specs</SectionLabel>
              <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-foreground)' }}>{repair.item}</div>
              <div style={{ fontSize: 12.5, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                {repair.category} · {repair.metal} {repair.purity} · Gross Wt: <strong style={{ color: 'var(--color-foreground)' }}>{fmtWt(repair.weight)}</strong>
              </div>
            </div>
          </div>

          {/* Row 2: Problem & Defect Description */}
          <div>
            <SectionLabel>Defect & Repair Instructions</SectionLabel>
            <div style={{ fontSize: 13, color: 'var(--color-foreground)', background: 'hsl(var(--muted))', padding: 14, borderRadius: 8, border: '1px solid var(--color-border)', lineHeight: 1.6 }}>
              {repair.problem}
            </div>
          </div>

          {/* Row 3: Financials & Quotation */}
          {!isEstimationMode ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 14 }}>
              <div style={{ background: 'hsl(var(--muted))', padding: 14, borderRadius: 8, border: '1px solid var(--color-border)' }}>
                <SectionLabel>Estimated Bill</SectionLabel>
                <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(var(--primary))' }}>
                  {repair.estimate > 0 ? fmt(repair.estimate) : 'Not Estimated'}
                </div>
                <button
                  onClick={onOpenEstimate}
                  style={{ fontSize: 11.5, color: 'hsl(var(--primary))', background: 'none', border: 'none', padding: 0, marginTop: 4, cursor: 'pointer', fontWeight: 600, textDecoration: 'underline' }}
                >
                  {isRepairApproved(repair) ? 'View Approved Quotation →' : 'Open Quotation Tool →'}
                </button>
              </div>

              <div style={{ background: 'hsl(var(--muted))', padding: 14, borderRadius: 8, border: '1px solid var(--color-border)' }}>
                <SectionLabel>Actual Work Cost</SectionLabel>
                <div style={{ fontSize: 20, fontWeight: 800, color: repair.actualCost > 0 ? 'hsl(142,65%,45%)' : 'var(--color-muted-foreground)' }}>
                  {repair.actualCost > 0 ? fmt(repair.actualCost) : 'Pending Final'}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                  Karigar & materials
                </div>
              </div>

              <div style={{ background: 'hsl(var(--muted))', padding: 14, borderRadius: 8, border: '1px solid var(--color-border)' }}>
                <SectionLabel>Advance Paid</SectionLabel>
                <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(142,60%,40%)' }}>
                  {repair.advancePaid ? fmt(repair.advancePaid) : '₹0'}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                  Balance: {fmt(Math.max(0, (repair.actualCost || repair.estimate || 0) - (repair.advancePaid || 0)))}
                </div>
              </div>
            </div>
          ) : (
            <div
              data-testid="estimation-financials-card"
              style={{
                background: 'hsl(var(--muted))',
                padding: 16,
                borderRadius: 8,
                border: '1px solid var(--color-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border)', paddingBottom: 10 }}>
                <div>
                  <SectionLabel>Quotation Valuation & Cost Breakdown</SectionLabel>
                  <div style={{ fontSize: 22, fontWeight: 800, color: 'hsl(var(--primary))' }}>
                    {repair.estimate > 0 ? fmt(repair.estimate) : '₹0 (Quotation Pending)'}
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="detail-open-quote-btn"
                  onClick={onOpenEstimate}
                  style={{
                    fontSize: 12,
                    color: 'hsl(var(--primary))',
                    background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)',
                    border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)',
                    padding: '6px 12px',
                    borderRadius: 6,
                    cursor: 'pointer',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <Calculator size={13} /> {isRepairApproved(repair) ? 'View / Edit Approved Quotation' : 'Open Quotation Tool'}
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
                <div style={{ background: 'var(--color-card)', padding: '10px 12px', borderRadius: 6, border: '1px solid var(--color-border)' }}>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Metal / Solder</div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 2 }}>
                    {repair.metalCost ? fmt(repair.metalCost) : '₹0'}
                  </div>
                </div>
                <div style={{ background: 'var(--color-card)', padding: '10px 12px', borderRadius: 6, border: '1px solid var(--color-border)' }}>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Artisan Labour</div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 2 }}>
                    {repair.labourCost ? fmt(repair.labourCost) : '₹0'}
                  </div>
                </div>
                <div style={{ background: 'var(--color-card)', padding: '10px 12px', borderRadius: 6, border: '1px solid var(--color-border)' }}>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Stones & Parts</div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 2 }}>
                    {repair.stoneCost ? fmt(repair.stoneCost) : '₹0'}
                  </div>
                </div>
                <div style={{ background: 'var(--color-card)', padding: '10px 12px', borderRadius: 6, border: '1px solid var(--color-border)' }}>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Finishing / Misc</div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 2 }}>
                    {repair.otherCost ? fmt(repair.otherCost) : '₹0'}
                  </div>
                </div>
              </div>

              {repair.advancePaid ? (
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span>Advance Deposit Noted: <strong style={{ color: 'hsl(142,60%,40%)' }}>{fmt(repair.advancePaid)}</strong></span>
                  <span>•</span>
                  <span>Balance Payable on Approval: <strong style={{ color: 'var(--color-foreground)' }}>{fmt(Math.max(0, repair.estimate - repair.advancePaid))}</strong></span>
                </div>
              ) : null}
            </div>
          )}

          {/* Row 4: Assigned Karigar & Dates */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            <div style={{ background: 'hsl(var(--muted))', padding: 14, borderRadius: 8, border: '1px solid var(--color-border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <SectionLabel>Assigned Artisan / Technician</SectionLabel>
                {!isEstimationMode && onUpdateRepair && isManager && (
                  <button
                    type="button"
                    data-testid="reassign-artisan-btn"
                    onClick={() => setIsReassigning(!isReassigning)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'hsl(var(--primary))',
                      fontSize: 11.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  >
                    {isReassigning ? 'Cancel' : (repair.assignedTo ? 'Change / Reassign' : '+ Assign Karigar')}
                  </button>
                )}
              </div>

              {(!isReassigning || isEstimationMode) ? (
                <div>
                  {repair.assignedTo ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <Wrench size={14} style={{ color: 'hsl(var(--primary))' }} />
                        <span>{repair.assignedTo}</span>
                        {(repair.assignedKarigar?.artisanType || (repair.assignedKarigarId && MOCK_ACTIVE_ARTISANS.find(a => a.id === repair.assignedKarigarId)?.artisanType)) && (
                          <span
                            data-testid="detail-artisan-badge"
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              padding: '1px 6px',
                              borderRadius: 4,
                              background: getArtisanTypeMeta(repair.assignedKarigar?.artisanType || MOCK_ACTIVE_ARTISANS.find(a => a.id === repair.assignedKarigarId)?.artisanType).bg,
                              color: getArtisanTypeMeta(repair.assignedKarigar?.artisanType || MOCK_ACTIVE_ARTISANS.find(a => a.id === repair.assignedKarigarId)?.artisanType).color,
                              border: `1px solid ${getArtisanTypeMeta(repair.assignedKarigar?.artisanType || MOCK_ACTIVE_ARTISANS.find(a => a.id === repair.assignedKarigarId)?.artisanType).border}`,
                            }}
                          >
                            {getArtisanTypeMeta(repair.assignedKarigar?.artisanType || MOCK_ACTIVE_ARTISANS.find(a => a.id === repair.assignedKarigarId)?.artisanType).label}
                          </span>
                        )}
                      </div>
                      {(repair.assignedKarigar?.code || (repair.assignedKarigarId && MOCK_ACTIVE_ARTISANS.find(a => a.id === repair.assignedKarigarId)?.code)) && (
                        <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                          ID / Code: <strong>{repair.assignedKarigar?.code || MOCK_ACTIVE_ARTISANS.find(a => a.id === repair.assignedKarigarId)?.code}</strong>
                          {(repair.assignedKarigar?.workshopName || MOCK_ACTIVE_ARTISANS.find(a => a.id === repair.assignedKarigarId)?.workshopName) && ` • ${repair.assignedKarigar?.workshopName || MOCK_ACTIVE_ARTISANS.find(a => a.id === repair.assignedKarigarId)?.workshopName}`}
                        </div>
                      )}
                      {(repair.assignedKarigar?.specialization || (repair.assignedKarigarId && MOCK_ACTIVE_ARTISANS.find(a => a.id === repair.assignedKarigarId)?.specialization)) && (
                        <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                          Specialization: {repair.assignedKarigar?.specialization || MOCK_ACTIVE_ARTISANS.find(a => a.id === repair.assignedKarigarId)?.specialization}
                        </div>
                      )}
                      {(repair.assignedKarigar?.phone || (repair.assignedKarigarId && MOCK_ACTIVE_ARTISANS.find(a => a.id === repair.assignedKarigarId)?.phone)) && (
                        <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                          Contact: {repair.assignedKarigar?.phone || MOCK_ACTIVE_ARTISANS.find(a => a.id === repair.assignedKarigarId)?.phone}
                        </div>
                      )}
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 4, marginTop: 2 }}>
                        <Clock size={11} /> Assigned: <strong>{repair.assignedAt ? new Date(repair.assignedAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Recorded upon intake'}</strong>
                      </div>
                      {isKarigar && (
                        <div style={{ marginTop: 4, display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', borderRadius: 4, background: 'rgba(59, 130, 246, 0.15)', color: '#60a5fa', fontSize: 11, fontWeight: 600 }}>
                          <CheckCircle2 size={12} /> Assigned to your artisan bench
                        </div>
                      )}
                    </div>
                  ) : (
                    <div style={{ fontSize: 13, color: 'var(--color-muted-foreground)', fontStyle: 'italic', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Wrench size={14} style={{ color: 'var(--color-muted-foreground)' }} /> Unassigned — No technician assigned
                    </div>
                  )}
                </div>
              ) : (
                <div data-testid="reassign-artisan-panel" style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
                  <input
                    type="text"
                    data-testid="reassign-artisan-search-input"
                    value={reassignSearch}
                    onChange={e => setReassignSearch(e.target.value)}
                    placeholder="Search active artisans..."
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '6px 10px',
                      fontSize: 12,
                      border: '1px solid var(--color-border)',
                      borderRadius: 6,
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                    }}
                  />
                  <div style={{ maxHeight: 180, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4, background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 4 }}>
                    {repair.assignedTo && (
                      <button
                        type="button"
                        data-testid="unassign-artisan-btn"
                        onClick={() => handleAssignArtisan(null)}
                        style={{
                          padding: '6px 8px',
                          textAlign: 'left',
                          background: 'none',
                          border: 'none',
                          borderRadius: 4,
                          fontSize: 11.5,
                          color: 'hsl(0, 65%, 52%)',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        ✕ Unassign / Clear Current Karigar
                      </button>
                    )}
                    {filteredReassignArtisans.map(artisan => {
                      const meta = getArtisanTypeMeta(artisan.artisanType)
                      const isCurrent = (repair.assignedKarigarId === artisan.id) || (repair.assignedTo === artisan.name)
                      return (
                        <div
                          key={artisan.id}
                          data-testid={`reassign-option-${artisan.id}`}
                          onClick={() => handleAssignArtisan(artisan)}
                          style={{
                            padding: '6px 8px',
                            cursor: 'pointer',
                            borderRadius: 4,
                            background: isCurrent ? 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)' : 'transparent',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 2,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-foreground)' }}>
                                {artisan.name}
                              </span>
                              <span
                                style={{
                                  fontSize: 9,
                                  fontWeight: 700,
                                  padding: '1px 4px',
                                  borderRadius: 3,
                                  background: meta.bg,
                                  color: meta.color,
                                  border: `1px solid ${meta.border}`,
                                }}
                              >
                                {meta.shortLabel}
                              </span>
                            </div>
                            <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>
                              {artisan.code}
                            </span>
                          </div>
                          <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>
                            {artisan.specialization || artisan.workshopName || 'Artisan'}
                          </div>
                        </div>
                      )
                    })}
                    {!filteredReassignArtisans.length && !isLoadingArtisans && (
                      <div style={{ padding: 8, fontSize: 11, color: 'var(--color-muted-foreground)', textAlign: 'center' }}>
                        No active artisans found
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div>
              <SectionLabel>Intake & Promised Date</SectionLabel>
              <div style={{ fontSize: 13, color: 'var(--color-foreground)' }}>
                Received: {new Date(repair.receivedDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                <span style={{ margin: '0 8px', color: 'var(--color-muted-foreground)' }}>•</span>
                Promise: <strong>{new Date(repair.expectedDelivery).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</strong>
              </div>
            </div>
          </div>

          {/* Internal Notes */}
          {repair.notes && (
            <div>
              <SectionLabel>Internal Workshop Notes</SectionLabel>
              <div style={{ fontSize: 12.5, color: 'var(--color-foreground)', background: 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)', padding: 12, borderRadius: 6, border: '1px solid color-mix(in srgb, hsl(var(--primary)) 25%, transparent)', lineHeight: 1.5 }}>
                {repair.notes}
              </div>
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div style={{ padding: '16px 24px', borderTop: '1px solid var(--color-border)', background: 'var(--color-card)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          {!isEstimationMode ? (
            <>
              {/* Role-Aware Stage Controls */}
              {isManager ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  {/* Stage 1: RECEIVED -> Can start inspection */}
                  {repair.status === 'RECEIVED' && (
                    <button
                      type="button"
                      data-testid="stage-action-start-inspection"
                      className="btn btn-primary btn-sm"
                      onClick={handleStartInspection}
                      style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                    >
                      <Search size={14} /> Start Inspection
                    </button>
                  )}

                  {/* Stage 2: INSPECTION -> Can generate estimate or confirm customer approval */}
                  {repair.status === 'INSPECTION' && (
                    <>
                      <button
                        type="button"
                        data-testid="stage-action-generate-estimate"
                        className="btn btn-secondary btn-sm"
                        onClick={onOpenEstimate}
                        style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                      >
                        <Calculator size={14} /> Generate Estimate
                      </button>
                      {repair.estimate > 0 && !isRepairApproved(repair) && (
                        <button
                          type="button"
                          data-testid="stage-action-approve-quote"
                          className="btn btn-primary btn-sm"
                          onClick={handleApproveQuoteAction}
                          style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                        >
                          <Check size={14} /> Confirm Customer Approval
                        </button>
                      )}
                    </>
                  )}

                  {/* Stage 3: ESTIMATE -> Can confirm customer approval or edit estimate */}
                  {repair.status === 'ESTIMATE' && (
                    <>
                      <button
                        type="button"
                        data-testid="stage-action-approve-quote"
                        className="btn btn-primary btn-sm"
                        onClick={handleApproveQuoteAction}
                        style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                      >
                        <Check size={14} /> Confirm Customer Approval
                      </button>
                      <button
                        type="button"
                        data-testid="stage-action-generate-estimate"
                        className="btn btn-secondary btn-sm"
                        onClick={onOpenEstimate}
                        style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                      >
                        <Calculator size={14} /> Edit Estimate
                      </button>
                    </>
                  )}

                  {/* Stage 4: APPROVED or ASSIGNED -> Can assign artisan and start repair */}
                  {(repair.status === 'APPROVED' || (repair.status as string) === 'ASSIGNED') && (
                    <>
                      {(!repair.assignedKarigarId && !repair.assignedTo) && (
                        <button
                          type="button"
                          data-testid="stage-action-assign-karigar"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setIsReassigning(true)}
                          style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                        >
                          <User size={14} /> Assign Karigar
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid="stage-action-start-repair"
                        className="btn btn-primary btn-sm"
                        onClick={handleStartRepair}
                        style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                      >
                        <Wrench size={14} /> Start Repair
                      </button>
                    </>
                  )}

                  {/* Stage 5: IN_REPAIR -> Can submit to QC */}
                  {repair.status === 'IN_REPAIR' && (
                    <button
                      type="button"
                      data-testid="stage-action-submit-qc"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        onStatusChange(repair.id, 'QC')
                        repairApi.updateRepair(repair.id, { status: 'QC' }).catch(() => null)
                        toast.success(`${repair.repairNo} submitted for Quality Check (QC).`)
                      }}
                      style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                    >
                      <ClipboardCheck size={14} /> Submit QC
                    </button>
                  )}

                  {/* Stage 6: QC -> Can pass or fail */}
                  {repair.status === 'QC' && (
                    <>
                      <button
                        type="button"
                        data-testid="stage-action-qc-pass"
                        className="btn btn-primary btn-sm"
                        onClick={() => setShowQcModal(true)}
                        style={{ background: 'hsl(142,60%,40%)', borderColor: 'hsl(142,60%,40%)', color: '#fff', display: 'flex', alignItems: 'center', gap: 6 }}
                      >
                        <CheckCircle2 size={14} /> Pass QC & Mark Ready
                      </button>
                      <button
                        type="button"
                        data-testid="stage-action-qc-fail"
                        className="btn btn-danger btn-sm"
                        onClick={() => handleFailQc()}
                        style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                      >
                        <RotateCcw size={14} /> Fail QC (Rework)
                      </button>
                    </>
                  )}

                  {/* Stage 7: READY -> Can deliver to customer */}
                  {repair.status === 'READY' && (
                    <button
                      type="button"
                      data-testid="stage-action-deliver"
                      onClick={onOpenDelivery}
                      className="btn btn-primary btn-sm"
                      style={{ background: 'hsl(142,60%,40%)', borderColor: 'hsl(142,60%,40%)', color: '#fff', display: 'flex', alignItems: 'center', gap: 6 }}
                    >
                      <Truck size={14} /> Deliver to Customer
                    </button>
                  )}

                  {/* Stage 8: DELIVERED */}
                  {repair.status === 'DELIVERED' && (
                    <span
                      data-testid="stage-action-delivered-badge"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '4px 10px',
                        borderRadius: 6,
                        background: 'hsla(142,60%,45%,0.15)',
                        color: 'hsl(142,65%,40%)',
                        fontSize: 12,
                        fontWeight: 700,
                      }}
                    >
                      <CheckCircle2 size={14} /> Delivered to Customer
                    </span>
                  )}
                </div>
              ) : (
                /* Karigar View Controls */
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  {/* If Received/Inspection/Estimate: Informational badge */}
                  {(repair.status === 'RECEIVED' || repair.status === 'INSPECTION' || repair.status === 'ESTIMATE') && (
                    <span
                      data-testid="karigar-pending-manager-badge"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '4px 10px',
                        borderRadius: 6,
                        background: 'hsla(38,90%,50%,0.15)',
                        color: 'hsl(38,90%,40%)',
                        fontSize: 11.5,
                        fontWeight: 600,
                      }}
                    >
                      <Clock size={13} /> Intake / Quotation in Progress by Manager
                    </span>
                  )}

                  {/* If Approved or Assigned: Start repair */}
                  {(repair.status === 'APPROVED' || (repair.status as string) === 'ASSIGNED') && (
                    <button
                      type="button"
                      data-testid="stage-action-karigar-start"
                      className="btn btn-primary btn-sm"
                      onClick={handleStartRepair}
                      style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                    >
                      <Wrench size={14} /> Start Repair Work
                    </button>
                  )}

                  {/* If IN_REPAIR: Submit for QC */}
                  {repair.status === 'IN_REPAIR' && (
                    <button
                      type="button"
                      data-testid="stage-action-karigar-submit-qc"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        onStatusChange(repair.id, 'QC')
                        repairApi.updateRepair(repair.id, { status: 'QC' }).catch(() => null)
                        toast.success(`${repair.repairNo} work completed! Submitted for QC inspection.`)
                      }}
                      style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                    >
                      <ClipboardCheck size={14} /> Submit Work for QC Inspection
                    </button>
                  )}

                  {/* If QC: Can sign-off QC or request rework */}
                  {repair.status === 'QC' && (
                    <>
                      <button
                        type="button"
                        data-testid="stage-action-karigar-qc"
                        className="btn btn-primary btn-sm"
                        onClick={() => setShowQcModal(true)}
                        style={{ background: 'hsl(142,60%,40%)', borderColor: 'hsl(142,60%,40%)', color: '#fff', display: 'flex', alignItems: 'center', gap: 6 }}
                      >
                        <CheckCircle2 size={14} /> QC Inspection & Sign-off
                      </button>
                      <button
                        type="button"
                        data-testid="stage-action-karigar-rework"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleFailQc()}
                        style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                      >
                        <RotateCcw size={14} /> Acknowledge Rework
                      </button>
                    </>
                  )}

                  {/* If READY: Wait for manager handover */}
                  {repair.status === 'READY' && (
                    <span
                      data-testid="karigar-ready-badge"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '4px 10px',
                        borderRadius: 6,
                        background: 'hsla(142,60%,45%,0.15)',
                        color: 'hsl(142,65%,40%)',
                        fontSize: 11.5,
                        fontWeight: 600,
                      }}
                    >
                      <CheckCircle2 size={13} /> Ready for Customer Delivery (Manager Handover Required)
                    </span>
                  )}

                  {/* If DELIVERED */}
                  {repair.status === 'DELIVERED' && (
                    <span
                      data-testid="karigar-delivered-badge"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '4px 10px',
                        borderRadius: 6,
                        background: 'hsla(142,60%,45%,0.15)',
                        color: 'hsl(142,65%,40%)',
                        fontSize: 11.5,
                        fontWeight: 600,
                      }}
                    >
                      <CheckCircle2 size={13} /> Completed & Handed Over
                    </span>
                  )}
                </div>
              )}

              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-secondary btn-sm" onClick={onClose}>
                  Close
                </button>
              </div>
            </>
          ) : (
            <>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  data-testid="detail-footer-edit-quote-btn"
                  className="btn btn-secondary btn-sm"
                  onClick={onOpenEstimate}
                  style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  <Calculator size={14} />
                  {isRepairApproved(repair) ? 'Edit Approved Quotation' : repair.estimate > 0 ? 'Edit Quotation' : 'Create Quotation'}
                </button>
                {!isRepairApproved(repair) && onApproveQuote && (
                  <button
                    type="button"
                    data-testid="detail-footer-approve-quote-btn"
                    className="btn btn-primary btn-sm"
                    onClick={() => onApproveQuote(repair)}
                    style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                  >
                    <Check size={14} /> Approve Quotation
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-secondary btn-sm" onClick={onClose}>
                  Close
                </button>
              </div>
            </>
          )}
        </div>

        {/* Quality Check Verification Modal Overlay */}
        {showQcModal && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 1100,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'rgba(0,0,0,0.72)',
              backdropFilter: 'blur(3px)',
            }}
            onClick={() => setShowQcModal(false)}
          >
            <div
              onClick={e => e.stopPropagation()}
              style={{
                background: 'var(--color-card)',
                borderRadius: 12,
                width: 480,
                padding: 24,
                boxShadow: '0 20px 48px rgba(0,0,0,0.4)',
                border: '1px solid var(--color-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: 16,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <ClipboardCheck size={18} style={{ color: 'hsl(var(--primary))' }} /> Quality Check & Final Inspection
                </h3>
                <button
                  type="button"
                  onClick={() => setShowQcModal(false)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}
                  aria-label="Close QC"
                >
                  <X size={18} />
                </button>
              </div>

              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', lineHeight: 1.5 }}>
                Verify final craftsmanship, stone tightening, solder finish, and record delivered gross weight against intake weight.
              </div>

              <div style={{ background: 'hsl(var(--muted))', padding: 12, borderRadius: 8, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Intake Gross Weight</div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-foreground)' }}>
                    {fmtWt(repair.originalWeight ?? repair.weight)}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Weight Variance</div>
                  <div
                    style={{
                      fontSize: 15,
                      fontWeight: 700,
                      color:
                        Number(parseFloat(qcWeightInput) - (repair.originalWeight ?? repair.weight)) > 0
                          ? 'hsl(142,60%,40%)'
                          : Number(parseFloat(qcWeightInput) - (repair.originalWeight ?? repair.weight)) < 0
                          ? 'hsl(0,70%,50%)'
                          : 'var(--color-foreground)',
                    }}
                  >
                    {!isNaN(parseFloat(qcWeightInput))
                      ? `${(parseFloat(qcWeightInput) - (repair.originalWeight ?? repair.weight)) >= 0 ? '+' : ''}${(
                          parseFloat(qcWeightInput) - (repair.originalWeight ?? repair.weight)
                        ).toFixed(3)}g`
                      : '0.000g'}
                  </div>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 6 }}>
                  Delivered Gross Weight (g) *
                </label>
                <input
                  type="number"
                  step="0.001"
                  data-testid="qc-delivered-weight-input"
                  value={qcWeightInput}
                  onChange={e => setQcWeightInput(e.target.value)}
                  className="form-control"
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 6 }}>
                  QC Inspection Remarks
                </label>
                <textarea
                  data-testid="qc-notes-input"
                  value={qcNotesInput}
                  onChange={e => setQcNotesInput(e.target.value)}
                  placeholder="e.g. Clasp spring tested, prongs tightened, ultrasonic cleaned, ready for delivery."
                  rows={3}
                  className="form-control"
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-background)', color: 'var(--color-foreground)', resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setShowQcModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-testid="qc-modal-fail-btn"
                  className="btn btn-danger btn-sm"
                  onClick={() => handleFailQc()}
                  style={{ display: 'flex', alignItems: 'center', gap: 5 }}
                >
                  <RotateCcw size={13} /> Fail QC (Return for Rework)
                </button>
                <button
                  type="button"
                  data-testid="qc-modal-pass-btn"
                  className="btn btn-primary btn-sm"
                  style={{ background: 'hsl(142,60%,40%)', borderColor: 'hsl(142,60%,40%)', color: '#fff', display: 'flex', alignItems: 'center', gap: 5 }}
                  onClick={handlePassQc}
                >
                  <CheckCircle2 size={13} /> Pass QC & Mark Ready
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  )
}

// ═════════════════════════════════════════════════════════════════════════════════
// ─── MODAL: ESTIMATION & QUOTATION GENERATOR ─────────────────────────────────────
// ═════════════════════════════════════════════════════════════════════════════════

function EstimateQuoteModal({
  repair,
  onClose,
  onSave,
  onApprove,
}: {
  repair: RepairItem
  onClose: () => void
  onSave: (updated: RepairItem) => void
  onApprove: (updated: RepairItem) => void
}) {
  const [metalCost, setMetalCost] = useState<number>(repair.metalCost || 0)
  const [labourCost, setLabourCost] = useState<number>(repair.labourCost || 1200)
  const [stoneCost, setStoneCost] = useState<number>(repair.stoneCost || 0)
  const [otherCost, setOtherCost] = useState<number>(repair.otherCost || 0)
  const [advancePaid, setAdvancePaid] = useState<number>(repair.advancePaid || 0)
  const [notes, setNotes] = useState<string>(repair.notes || '')

  const isAlreadyApproved = isRepairApproved(repair)
  const totalEstimate = metalCost + labourCost + stoneCost + otherCost

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const inp: React.CSSProperties = {
    width: '100%', boxSizing: 'border-box', border: '1px solid var(--color-border)',
    borderRadius: 6, padding: '8px 12px', fontSize: 13, outline: 'none',
    fontFamily: 'inherit', color: 'var(--color-foreground)', background: 'var(--color-card)',
  }
  const lbl: React.CSSProperties = { display: 'block', fontSize: 11.5, fontWeight: 700, color: 'var(--color-foreground)', marginBottom: 4 }

  const handleSaveOnly = () => {
    const updated: RepairItem = {
      ...repair,
      metalCost,
      labourCost,
      stoneCost,
      otherCost,
      estimate: totalEstimate,
      advancePaid,
      notes,
      quoteStatus: isAlreadyApproved ? 'APPROVED' : (totalEstimate > 0 ? 'SENT' : (repair.quoteStatus || 'PENDING')),
      status: repair.status,
    }
    onSave(updated)
  }

  const handleApproveAction = () => {
    const updated: RepairItem = {
      ...repair,
      metalCost,
      labourCost,
      stoneCost,
      otherCost,
      estimate: totalEstimate,
      advancePaid,
      notes,
      quoteStatus: 'APPROVED',
      status: ['IN_REPAIR', 'QC', 'READY', 'DELIVERED'].includes(repair.status) ? repair.status : 'APPROVED',
    }
    onApprove(updated)
  }

  const handleCancelApproval = () => {
    const updated: RepairItem = {
      ...repair,
      metalCost,
      labourCost,
      stoneCost,
      otherCost,
      estimate: totalEstimate,
      advancePaid,
      notes: notes ? `${notes} (Approval revoked on ${new Date().toLocaleDateString()})` : `Approval revoked on ${new Date().toLocaleDateString()}`,
      quoteStatus: 'REJECTED',
      status: 'ESTIMATE',
    }
    onSave(updated)
    toast.info(`Quotation approval cancelled for ${repair.repairNo}. Reverted to Needs Revision.`)
    onClose()
  }

  const handleRejectQuote = () => {
    const updated: RepairItem = {
      ...repair,
      metalCost,
      labourCost,
      stoneCost,
      otherCost,
      estimate: totalEstimate,
      advancePaid,
      notes: notes ? `${notes} (Quotation rejected by customer)` : 'Quotation rejected by customer',
      quoteStatus: 'REJECTED',
      status: 'ESTIMATE',
    }
    onSave(updated)
    toast.info(`Quotation rejected for ${repair.repairNo}`)
    onClose()
  }

  const copyWhatsApp = () => {
    const text = `*JewelOS Repair Estimate — ${repair.repairNo}*\nCustomer: ${repair.customer}\nItem: ${repair.item} (${repair.metal} ${repair.purity})\nIntake Weight: ${fmtWt(repair.weight)}\n\n*Cost Breakdown:*\n• Metal & Findings: ${fmt(metalCost)}\n• Artisan Labour & Polishing: ${fmt(labourCost)}\n• Stones / Parts: ${fmt(stoneCost + otherCost)}\n*Total Estimate: ${fmt(totalEstimate)}*\nAdvance Paid: ${fmt(advancePaid)}\nBalance Due: ${fmt(Math.max(0, totalEstimate - advancePaid))}\n\nPlease reply with *APPROVE* to authorize our workshop to proceed.`
    navigator.clipboard.writeText(text)
    toast.success('Quotation summary copied! You can paste directly into WhatsApp.')
  }

  return (
    <div
      data-testid="estimate-quote-overlay"
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 1050, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(3px)' }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{ background: 'var(--color-card)', borderRadius: 12, width: 680, maxHeight: '90vh', boxShadow: '0 24px 52px rgba(0,0,0,0.3)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
      >

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '18px 24px', borderBottom: '1px solid var(--color-border)' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: 'hsl(var(--primary))', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Quotation Generator
              </span>
              {isAlreadyApproved ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', borderRadius: 12, fontSize: 10.5, fontWeight: 700, background: 'hsla(142,60%,45%,0.15)', color: 'hsl(142,65%,40%)', border: '1px solid hsla(142,60%,45%,0.3)' }}>
                  <CheckCircle2 size={11} /> Approved
                </span>
              ) : repair.status === 'ESTIMATE' || repair.quoteStatus === 'SENT' ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', borderRadius: 12, fontSize: 10.5, fontWeight: 700, background: 'hsla(262,50%,52%,0.15)', color: 'hsl(262,50%,52%)', border: '1px solid hsla(262,50%,52%,0.3)' }}>
                  <Clock size={11} /> Awaiting Cust.
                </span>
              ) : null}
            </div>
            <h2 style={{ fontSize: 19, fontWeight: 800, color: 'var(--color-foreground)', margin: '2px 0 0' }}>
              {repair.repairNo} · {repair.item}
            </h2>
          </div>
          <button
            type="button"
            data-testid="close-estimate-modal-btn"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onClose()
            }}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div style={{ padding: 24, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 18 }}>

          {/* Already Approved Status Notice */}
          {isAlreadyApproved && (
            <div style={{
              background: 'hsla(142, 60%, 45%, 0.1)',
              border: '1px solid hsla(142, 60%, 45%, 0.3)',
              padding: '10px 14px',
              borderRadius: 8,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              fontSize: 12.5,
              color: 'hsl(142, 65%, 40%)',
            }}>
              <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
              <div>
                <strong>Customer quotation is already approved.</strong>
                <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                  Approved estimate is {fmt(totalEstimate)}. Work is authorized for workbench. Updating will retain approved status.
                </div>
              </div>
            </div>
          )}

          {/* Customer / Item Summary Banner */}
          <div style={{ background: 'hsl(var(--muted))', padding: '12px 16px', borderRadius: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
            <div>
              <span style={{ color: 'var(--color-muted-foreground)' }}>Customer: </span>
              <strong>{repair.customer}</strong> ({repair.phone || '+91 98XXX XXXXX'})
            </div>
            <div>
              <span style={{ color: 'var(--color-muted-foreground)' }}>Intake Weight: </span>
              <strong>{fmtWt(repair.weight)}</strong> ({repair.metal} {repair.purity})
            </div>
          </div>

          {/* Pricing Breakdown Inputs */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <div>
              <label style={lbl}>Additional Metal & Solder (₹)</label>
              <input
                type="number"
                min="0"
                style={inp}
                value={metalCost || ''}
                onChange={e => setMetalCost(parseFloat(e.target.value) || 0)}
                placeholder="e.g. 1500"
              />
              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2, display: 'block' }}>
                Replacement clasp, gold wire, solder alloy
              </span>
            </div>

            <div>
              <label style={lbl}>Karigar / Artisan Labour (₹)</label>
              <input
                type="number"
                min="0"
                style={inp}
                value={labourCost || ''}
                onChange={e => setLabourCost(parseFloat(e.target.value) || 0)}
                placeholder="e.g. 1200"
              />
              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2, display: 'block' }}>
                Resizing, stone setting, rhodium plating
              </span>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <div>
              <label style={lbl}>Stones & Replacement Gems (₹)</label>
              <input
                type="number"
                min="0"
                style={inp}
                value={stoneCost || ''}
                onChange={e => setStoneCost(parseFloat(e.target.value) || 0)}
                placeholder="e.g. 500"
              />
            </div>

            <div>
              <label style={lbl}>Finishing / Ultrasonic / Misc (₹)</label>
              <input
                type="number"
                min="0"
                style={inp}
                value={otherCost || ''}
                onChange={e => setOtherCost(parseFloat(e.target.value) || 0)}
                placeholder="e.g. 200"
              />
            </div>
          </div>

          {/* Advance Collection */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, borderTop: '1px solid var(--color-border)', paddingTop: 16 }}>
            <div>
              <label style={lbl}>Advance Deposit Collected (₹)</label>
              <input
                type="number"
                min="0"
                style={inp}
                value={advancePaid || ''}
                onChange={e => setAdvancePaid(parseFloat(e.target.value) || 0)}
                placeholder="e.g. 1000"
              />
            </div>

            <div style={{ background: 'color-mix(in srgb, hsl(var(--primary)) 12%, var(--color-card))', padding: 14, borderRadius: 8, border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Total Estimate:</span>
                <strong style={{ fontSize: 18, color: 'hsl(var(--primary))' }}>{fmt(totalEstimate)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <span style={{ color: 'var(--color-muted-foreground)' }}>Balance on Pickup:</span>
                <strong style={{ color: totalEstimate - advancePaid > 0 ? 'hsl(var(--foreground))' : 'hsl(142,65%,40%)' }}>
                  {fmt(Math.max(0, totalEstimate - advancePaid))}
                </strong>
              </div>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label style={lbl}>Quotation Notes & Customer Terms</label>
            <textarea
              rows={2}
              style={{ ...inp, resize: 'vertical', lineHeight: 1.5 }}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="e.g. Customer approved via phone. Expected turnaround 3 business days."
            />
          </div>

        </div>

        {/* Footer */}
        <div style={{ padding: '16px 24px', borderTop: '1px solid var(--color-border)', background: 'var(--color-card)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <button
            type="button"
            onClick={copyWhatsApp}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: 6 }}
          >
            <Share2 size={13} /> Copy WhatsApp Quote
          </button>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              data-testid="cancel-estimate-btn"
              className="btn btn-secondary btn-sm"
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                onClose()
              }}
            >
              Cancel
            </button>
            {isAlreadyApproved ? (
              <button
                type="button"
                data-testid="revoke-approval-btn"
                onClick={handleCancelApproval}
                className="btn btn-secondary btn-sm"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  color: 'hsl(0, 65%, 52%)',
                  borderColor: 'hsla(0, 65%, 52%, 0.3)',
                }}
              >
                <XCircle size={13} /> Cancel Approval
              </button>
            ) : (repair.status === 'ESTIMATE' || repair.quoteStatus === 'SENT') ? (
              <button
                type="button"
                data-testid="reject-quote-btn"
                onClick={handleRejectQuote}
                className="btn btn-secondary btn-sm"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  color: 'hsl(0, 65%, 52%)',
                  borderColor: 'hsla(0, 65%, 52%, 0.3)',
                }}
              >
                <XCircle size={13} /> Reject Quote
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleSaveOnly}
              className="btn btn-secondary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <Save size={13} /> Save Estimate
            </button>
            {isAlreadyApproved ? (
              <button
                type="button"
                onClick={handleApproveAction}
                className="btn btn-primary btn-sm"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontWeight: 700,
                  background: 'hsl(142, 60%, 40%)',
                  borderColor: 'hsl(142, 60%, 40%)',
                  color: '#fff',
                }}
              >
                <CheckCircle2 size={14} /> Update Approved Quote
              </button>
            ) : (
              <button
                type="button"
                onClick={handleApproveAction}
                className="btn btn-primary btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}
              >
                <Check size={14} /> Record Customer Approval
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  )
}

// ═════════════════════════════════════════════════════════════════════════════════
// ─── MODAL: CUSTOMER DELIVERY & SETTLEMENT ───────────────────────────────────────
// ═════════════════════════════════════════════════════════════════════════════════

function DeliverySettlementModal({
  repair,
  onClose,
  onCompleteDelivery,
}: {
  repair: RepairItem
  onClose: () => void
  onCompleteDelivery: (delivered: RepairItem) => void
}) {
  const totalCost = repair.actualCost > 0 ? repair.actualCost : repair.estimate
  const advance = repair.advancePaid || 0
  const balanceDue = Math.max(0, totalCost - advance)

  const [returnWeight, setReturnWeight] = useState<number>(repair.deliveredWeight || repair.weight)
  const [paymentMode, setPaymentMode] = useState<string>(
    repair.paymentMode && ['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'CHEQUE', 'SPLIT'].includes(repair.paymentMode)
      ? repair.paymentMode
      : 'UPI'
  )
  const [singleAmount, setSingleAmount] = useState<number | string>(balanceDue)
  const [referenceNo, setReferenceNo] = useState<string>('')

  // Split payment state
  const [splitLines, setSplitLines] = useState<Array<{ paymentMode: string; amount: number | ''; referenceNo: string; notes: string }>>([
    { paymentMode: 'CASH', amount: Math.floor(balanceDue / 2), referenceNo: '', notes: '' },
    { paymentMode: 'UPI', amount: Math.ceil(balanceDue / 2), referenceNo: '', notes: '' },
  ])

  const [receivedBy, setReceivedBy] = useState<string>(repair.customer)
  const [checkWeight, setCheckWeight] = useState(true)
  const [checkDefect, setCheckDefect] = useState(true)
  const [checkOldParts, setCheckOldParts] = useState(true)
  const [deliveryNotes, setDeliveryNotes] = useState('')
  const [validationError, setValidationError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const isSplit = paymentMode === 'SPLIT'

  const totalCollected = useMemo(() => {
    if (balanceDue === 0) return 0
    if (isSplit) {
      return splitLines.reduce((acc, line) => acc + (Number(line.amount) || 0), 0)
    }
    return Number(singleAmount) || 0
  }, [balanceDue, isSplit, splitLines, singleAmount])

  const finalDue = Math.max(0, balanceDue - totalCollected)

  const handleAddSplitLine = () => {
    const remainingToAllocate = Math.max(0, balanceDue - totalCollected)
    setSplitLines(prev => [
      ...prev,
      { paymentMode: 'CARD', amount: remainingToAllocate > 0 ? remainingToAllocate : '', referenceNo: '', notes: '' },
    ])
  }

  const handleRemoveSplitLine = (index: number) => {
    if (splitLines.length <= 1) return
    setSplitLines(prev => prev.filter((_, i) => i !== index))
  }

  const handleUpdateSplitLine = (index: number, field: string, val: any) => {
    setSplitLines(prev => prev.map((line, i) => (i === index ? { ...line, [field]: val } : line)))
  }

  const handleFinish = async () => {
    if (isSubmitting) return

    setValidationError(null)

    if (!receivedBy.trim()) {
      const err = 'Recipient name (Customer / Representative) is required.'
      setValidationError(err)
      toast.error(err)
      return
    }

    if (!checkWeight || !checkDefect) {
      const err = 'Please complete mandatory verification checks before handover.'
      setValidationError(err)
      toast.error(err)
      return
    }

    if (balanceDue > 0) {
      if (totalCollected < balanceDue) {
        const err = `Payment collected (${fmt(totalCollected)}) cannot be less than outstanding balance (${fmt(balanceDue)}). Please collect full balance before completing delivery.`
        setValidationError(err)
        toast.error(err)
        return
      }

      if (totalCollected > balanceDue) {
        const err = `Payment collected (${fmt(totalCollected)}) cannot exceed outstanding balance (${fmt(balanceDue)}).`
        setValidationError(err)
        toast.error(err)
        return
      }

      if (isSplit) {
        for (let i = 0; i < splitLines.length; i++) {
          const amt = Number(splitLines[i]?.amount) || 0
          if (amt <= 0) {
            const err = `Split payment line #${i + 1} must have a valid positive amount.`
            setValidationError(err)
            toast.error(err)
            return
          }
        }
      }
    }

    setIsSubmitting(true)

    const payload: DeliverRepairInput = {
      deliveredTo: receivedBy.trim(),
      deliveredWeight: returnWeight,
      deliveryNotes: deliveryNotes.trim() || undefined,
      paymentMode: balanceDue === 0 ? 'CUSTOMER_ADVANCE' : (isSplit ? 'SPLIT' : paymentMode),
      amountPaid: balanceDue === 0 ? 0 : totalCollected,
      referenceNo: !isSplit && referenceNo.trim() ? referenceNo.trim() : undefined,
      splitPayments: isSplit && balanceDue > 0 ? splitLines.map(line => ({
        paymentMode: line.paymentMode,
        amount: Number(line.amount) || 0,
        referenceNo: line.referenceNo.trim() || undefined,
        notes: line.notes.trim() || undefined,
      })) : undefined,
    }

    const delivered: RepairItem = {
      ...repair,
      status: 'DELIVERED',
      deliveredDate: new Date().toISOString().slice(0, 10),
      deliveredWeight: returnWeight,
      paymentMode: payload.paymentMode as any,
      deliveredTo: receivedBy.trim(),
      deliveryNotes: deliveryNotes.trim() || undefined,
      qcPassed: true,
      actualCost: totalCost,
      advancePaid: totalCost,
    }

    onCompleteDelivery(delivered)

    // Fire backend persistence for database update, SalesPayment, and CustomerLedger
    repairApi.deliverRepair(repair.id, payload).then((res) => {
      if (res) onCompleteDelivery(res)
    }).catch(() => null)

    setIsSubmitting(false)
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div
      onClick={onClose}
      data-testid="settlement-modal"
      style={{ position: 'fixed', inset: 0, zIndex: 1060, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(3px)' }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{ background: 'var(--color-card)', borderRadius: 12, width: 720, maxHeight: '90vh', boxShadow: '0 24px 52px rgba(0,0,0,0.3)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
      >

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '18px 24px', borderBottom: '1px solid var(--color-border)', background: 'var(--color-card)' }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'hsl(142,65%,40%)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Customer Handover & Settlement
            </div>
            <h2 style={{ fontSize: 19, fontWeight: 800, color: 'var(--color-foreground)', margin: '2px 0 0' }}>
              Deliver {repair.repairNo} · {repair.item}
            </h2>
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
              Customer: <strong>{repair.customer}</strong> {repair.phone && `(${repair.phone})`}
            </div>
          </div>
          <button
            type="button"
            data-testid="close-delivery-modal-btn"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onClose()
            }}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: 24, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 18 }}>

          {/* Validation Error Alert */}
          {validationError && (
            <div
              data-testid="settlement-error-alert"
              style={{
                padding: '10px 14px',
                fontSize: 12.5,
                fontWeight: 600,
                color: 'hsl(0,72%,51%)',
                background: 'hsla(0,72%,51%,0.12)',
                borderRadius: 6,
                border: '1px solid hsla(0,72%,51%,0.3)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <AlertTriangle size={15} style={{ flexShrink: 0 }} />
              <span>{validationError}</span>
            </div>
          )}

          {/* Financial Breakdown Cards */}
          <div>
            <SectionLabel>Financial Breakdown</SectionLabel>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8, marginTop: 6 }}>
              <div style={{ background: 'hsl(var(--muted))', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--color-border)' }}>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Total Cost</div>
                <div data-testid="settlement-total-cost" style={{ fontSize: 15, fontWeight: 800, color: 'var(--color-foreground)', marginTop: 2 }}>
                  {fmt(totalCost)}
                </div>
              </div>
              <div style={{ background: 'hsl(var(--muted))', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--color-border)' }}>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Advance Paid</div>
                <div data-testid="settlement-advance-paid" style={{ fontSize: 15, fontWeight: 800, color: 'hsl(142,60%,40%)', marginTop: 2 }}>
                  {fmt(advance)}
                </div>
              </div>
              <div style={{ background: 'color-mix(in srgb, hsl(var(--primary)) 10%, var(--color-card))', padding: '10px 12px', borderRadius: 8, border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)' }}>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Remaining Balance</div>
                <div data-testid="settlement-remaining-balance" style={{ fontSize: 15, fontWeight: 800, color: balanceDue > 0 ? 'hsl(var(--primary))' : 'hsl(142,65%,40%)', marginTop: 2 }}>
                  {balanceDue > 0 ? fmt(balanceDue) : '₹0'}
                </div>
              </div>
              <div style={{ background: 'color-mix(in srgb, hsl(142,60%,40%) 10%, var(--color-card))', padding: '10px 12px', borderRadius: 8, border: '1px solid color-mix(in srgb, hsl(142,60%,40%) 30%, transparent)' }}>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Being Collected</div>
                <div data-testid="settlement-amount-collected" style={{ fontSize: 15, fontWeight: 800, color: 'hsl(142,65%,40%)', marginTop: 2 }}>
                  {fmt(totalCollected)}
                </div>
              </div>
              <div style={{ background: finalDue > 0 ? 'hsla(0,72%,51%,0.1)' : 'hsl(var(--muted))', padding: '10px 12px', borderRadius: 8, border: finalDue > 0 ? '1px solid hsla(0,72%,51%,0.3)' : '1px solid var(--color-border)' }}>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Final Due</div>
                <div data-testid="settlement-final-due" style={{ fontSize: 15, fontWeight: 800, color: finalDue > 0 ? 'hsl(0,72%,51%)' : 'hsl(142,60%,40%)', marginTop: 2 }}>
                  {fmt(finalDue)}
                </div>
              </div>
            </div>
          </div>

          {/* 1. Scale & Weight Verification */}
          <div style={{ background: 'hsl(var(--muted))', padding: 16, borderRadius: 8, border: '1px solid var(--color-border)' }}>
            <SectionLabel>Scale & Weight Verification</SectionLabel>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginTop: 8 }}>
              <div>
                <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Intake Gross Weight:</span>
                <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--color-foreground)' }}>{fmtWt(repair.weight)}</div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--color-foreground)', marginBottom: 4 }}>
                  Final Certified Weight on Delivery (g)
                </label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  data-testid="delivery-delivered-weight-input"
                  value={returnWeight || ''}
                  onChange={e => setReturnWeight(parseFloat(e.target.value) || 0)}
                  style={{
                    width: '100%', boxSizing: 'border-box', border: '1px solid var(--color-border)',
                    borderRadius: 6, padding: '7px 10px', fontSize: 13, outline: 'none',
                    color: 'var(--color-foreground)', background: 'var(--color-card)', fontWeight: 700,
                  }}
                />
              </div>
            </div>

            <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid var(--color-border)', paddingTop: 10 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  data-testid="check-weight-input"
                  checked={checkWeight}
                  onChange={e => setCheckWeight(e.target.checked)}
                />
                <span>Physical scale reading verified in presence of customer</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  data-testid="check-defect-input"
                  checked={checkDefect}
                  onChange={e => setCheckDefect(e.target.checked)}
                />
                <span>Repair rectification inspected and approved by customer</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  data-testid="check-scrap-input"
                  checked={checkOldParts}
                  onChange={e => setCheckOldParts(e.target.checked)}
                />
                <span>Replaced scrap parts or worn clasp handed back to customer</span>
              </label>
            </div>
          </div>

          {/* 2. Financial Settlement */}
          <div style={{ background: 'color-mix(in srgb, hsl(var(--primary)) 8%, var(--color-card))', padding: 16, borderRadius: 8, border: '1px solid color-mix(in srgb, hsl(var(--primary)) 25%, transparent)' }}>
            <SectionLabel>Financial Settlement</SectionLabel>
            
            {balanceDue === 0 ? (
              <div
                data-testid="settlement-pre-settled-badge"
                style={{
                  marginTop: 8,
                  padding: '12px 14px',
                  fontSize: 13,
                  fontWeight: 700,
                  color: 'hsl(142,65%,40%)',
                  background: 'hsla(142,60%,45%,0.12)',
                  borderRadius: 8,
                  border: '1px solid hsla(142,60%,45%,0.25)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <CheckCircle2 size={16} /> ✓ Full Amount Pre-Settled via Advance (₹0 Due)
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
                <div style={{ display: 'grid', gridTemplateColumns: isSplit ? '1fr' : '1fr 1fr', gap: 14 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: 'var(--color-foreground)', marginBottom: 4 }}>
                      Payment Method <span style={{ color: 'hsl(0,65%,52%)' }}>*</span>
                    </label>
                    <select
                      data-testid="payment-mode-selector"
                      value={paymentMode}
                      onChange={e => {
                        setPaymentMode(e.target.value)
                        setValidationError(null)
                      }}
                      style={{
                        width: '100%', boxSizing: 'border-box', border: '1px solid var(--color-border)',
                        borderRadius: 6, padding: '7px 10px', fontSize: 13, outline: 'none',
                        color: 'var(--color-foreground)', background: 'var(--color-card)', fontWeight: 600,
                      }}
                    >
                      <option value="UPI">UPI / QR Code</option>
                      <option value="CASH">Cash</option>
                      <option value="CARD">Credit / Debit Card</option>
                      <option value="BANK_TRANSFER">Bank Transfer / NEFT</option>
                      <option value="CHEQUE">Cheque</option>
                      <option value="SPLIT">Split Payment (Multiple Methods)</option>
                    </select>
                  </div>

                  {!isSplit && (
                    <div>
                      <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: 'var(--color-foreground)', marginBottom: 4 }}>
                        Amount to Collect (₹) <span style={{ color: 'hsl(0,65%,52%)' }}>*</span>
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        data-testid="settlement-amount-input"
                        value={singleAmount}
                        onChange={e => {
                          setSingleAmount(e.target.value === '' ? '' : Number(e.target.value))
                          setValidationError(null)
                        }}
                        placeholder={`Due: ${balanceDue}`}
                        style={{
                          width: '100%', boxSizing: 'border-box', border: '1px solid var(--color-border)',
                          borderRadius: 6, padding: '7px 10px', fontSize: 13, outline: 'none',
                          color: 'var(--color-foreground)', background: 'var(--color-card)', fontWeight: 700,
                        }}
                      />
                    </div>
                  )}
                </div>

                {!isSplit && (
                  <div>
                    <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: 'var(--color-foreground)', marginBottom: 4 }}>
                      Reference No / Transaction ID / Cheque No
                    </label>
                    <input
                      type="text"
                      data-testid="settlement-ref-input"
                      value={referenceNo}
                      onChange={e => setReferenceNo(e.target.value)}
                      placeholder={paymentMode === 'CHEQUE' ? 'e.g. CHQ-984012' : paymentMode === 'CARD' ? 'e.g. Auth Code / Card Last 4' : 'e.g. UPI Ref / UTR / Transaction ID'}
                      style={{
                        width: '100%', boxSizing: 'border-box', border: '1px solid var(--color-border)',
                        borderRadius: 6, padding: '7px 10px', fontSize: 13, outline: 'none',
                        color: 'var(--color-foreground)', background: 'var(--color-card)',
                      }}
                    />
                  </div>
                )}

                {isSplit && (
                  <div
                    data-testid="split-payment-container"
                    style={{
                      display: 'flex', flexDirection: 'column', gap: 10,
                      background: 'var(--color-card)', border: '1px solid var(--color-border)',
                      borderRadius: 8, padding: 14,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <IndianRupee size={14} /> Split Payment Breakdown
                      </span>
                      <button
                        type="button"
                        data-testid="add-split-line-btn"
                        onClick={handleAddSplitLine}
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: 11, padding: '3px 8px', display: 'flex', alignItems: 'center', gap: 4 }}
                      >
                        <Plus size={12} /> Add Method
                      </button>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {splitLines.map((line, idx) => (
                        <div key={idx} style={{ display: 'grid', gridTemplateColumns: '130px 110px 1fr auto', gap: 8, alignItems: 'center' }}>
                          <select
                            data-testid={`split-mode-${idx}`}
                            value={line.paymentMode}
                            onChange={e => handleUpdateSplitLine(idx, 'paymentMode', e.target.value)}
                            style={{
                              width: '100%', boxSizing: 'border-box', border: '1px solid var(--color-border)',
                              borderRadius: 6, padding: '6px 8px', fontSize: 12, outline: 'none',
                              color: 'var(--color-foreground)', background: 'var(--color-card)',
                            }}
                          >
                            <option value="CASH">Cash</option>
                            <option value="UPI">UPI</option>
                            <option value="CARD">Card</option>
                            <option value="BANK_TRANSFER">Bank Transfer</option>
                            <option value="CHEQUE">Cheque</option>
                          </select>

                          <input
                            type="number"
                            min="0"
                            step="any"
                            data-testid={`split-amount-${idx}`}
                            value={line.amount}
                            onChange={e => {
                              handleUpdateSplitLine(idx, 'amount', e.target.value === '' ? '' : Number(e.target.value))
                              setValidationError(null)
                            }}
                            placeholder="Amount"
                            style={{
                              width: '100%', boxSizing: 'border-box', border: '1px solid var(--color-border)',
                              borderRadius: 6, padding: '6px 8px', fontSize: 12, outline: 'none',
                              color: 'var(--color-foreground)', background: 'var(--color-card)', fontWeight: 700,
                            }}
                          />

                          <input
                            type="text"
                            data-testid={`split-ref-${idx}`}
                            value={line.referenceNo}
                            onChange={e => handleUpdateSplitLine(idx, 'referenceNo', e.target.value)}
                            placeholder="Ref / Cheque #"
                            style={{
                              width: '100%', boxSizing: 'border-box', border: '1px solid var(--color-border)',
                              borderRadius: 6, padding: '6px 8px', fontSize: 12, outline: 'none',
                              color: 'var(--color-foreground)', background: 'var(--color-card)',
                            }}
                          />

                          <button
                            type="button"
                            data-testid={`remove-split-line-${idx}`}
                            onClick={() => handleRemoveSplitLine(idx)}
                            disabled={splitLines.length <= 1}
                            style={{
                              background: 'none', border: 'none', cursor: splitLines.length > 1 ? 'pointer' : 'not-allowed',
                              color: splitLines.length > 1 ? 'hsl(0,72%,51%)' : 'var(--color-muted-foreground)',
                              opacity: splitLines.length > 1 ? 1 : 0.4, padding: 4,
                            }}
                            title="Remove row"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--color-border)', paddingTop: 10, marginTop: 4 }}>
                      <div style={{ fontSize: 12, display: 'flex', gap: 12, alignItems: 'center' }}>
                        <span>Total Collected: <strong data-testid="split-total-collected">{fmt(totalCollected)}</strong></span>
                        <span>Remaining: <strong data-testid="split-remaining-due" style={{ color: finalDue > 0 ? 'hsl(var(--primary))' : 'hsl(142,65%,40%)' }}>{fmt(finalDue)}</strong></span>
                      </div>

                      {totalCollected === balanceDue && (
                        <span style={{ fontSize: 11, fontWeight: 700, color: 'hsl(142,65%,40%)', background: 'hsla(142,60%,45%,0.12)', padding: '2px 8px', borderRadius: 4 }}>
                          ✓ Exact Balance Matched
                        </span>
                      )}
                      {totalCollected < balanceDue && (
                        <span style={{ fontSize: 11, fontWeight: 700, color: 'hsl(38,92%,50%)', background: 'hsla(38,92%,50%,0.12)', padding: '2px 8px', borderRadius: 4 }}>
                          Underpaid by {fmt(balanceDue - totalCollected)}
                        </span>
                      )}
                      {totalCollected > balanceDue && (
                        <span style={{ fontSize: 11, fontWeight: 700, color: 'hsl(0,72%,51%)', background: 'hsla(0,72%,51%,0.12)', padding: '2px 8px', borderRadius: 4 }}>
                          Overpaid by {fmt(totalCollected - balanceDue)}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 3. Handover Details */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: 'var(--color-foreground)', marginBottom: 4 }}>
                Received By (Customer / Representative) <span style={{ color: 'hsl(0,65%,52%)' }}>*</span>
              </label>
              <input
                data-testid="delivery-received-by-input"
                value={receivedBy}
                onChange={e => {
                  setReceivedBy(e.target.value)
                  setValidationError(null)
                }}
                placeholder="Customer or Authorized Representative"
                style={{
                  width: '100%', boxSizing: 'border-box', border: '1px solid var(--color-border)',
                  borderRadius: 6, padding: '7px 10px', fontSize: 13, outline: 'none',
                  color: 'var(--color-foreground)', background: 'var(--color-card)',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: 'var(--color-foreground)', marginBottom: 4 }}>
                Delivery Notes / Customer Feedback
              </label>
              <textarea
                rows={2}
                data-testid="delivery-notes-input"
                value={deliveryNotes}
                onChange={e => setDeliveryNotes(e.target.value)}
                placeholder="e.g. Clasp fit verified, customer satisfied with finish."
                style={{
                  width: '100%', boxSizing: 'border-box', border: '1px solid var(--color-border)',
                  borderRadius: 6, padding: '8px 10px', fontSize: 13, outline: 'none',
                  color: 'var(--color-foreground)', background: 'var(--color-card)', resize: 'vertical',
                }}
              />
            </div>
          </div>

        </div>

        {/* Footer */}
        <div style={{ padding: '16px 24px', borderTop: '1px solid var(--color-border)', background: 'var(--color-card)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button
            type="button"
            data-testid="cancel-delivery-modal-btn"
            className="btn btn-secondary btn-sm"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onClose()
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="confirm-delivery-btn"
            onClick={handleFinish}
            disabled={isSubmitting}
            className="btn btn-primary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}
          >
            <CheckCircle2 size={15} />
            {isSubmitting ? 'Processing Handover...' : 'Complete Handover & Generate Gate Pass'}
          </button>
        </div>

      </div>
    </div>
  )
}

// ═════════════════════════════════════════════════════════════════════════════════
// ─── MODAL: GATE PASS & DELIVERY RECEIPT ─────────────────────────────────────────
// ═════════════════════════════════════════════════════════════════════════════════

function GatePassModal({
  repair,
  onClose,
}: {
  repair: RepairItem
  onClose: () => void
}) {
  const handlePrint = () => {
    window.print()
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const finalCost = repair.actualCost > 0 ? repair.actualCost : repair.estimate
  const advance = repair.advancePaid || 0
  const balancePaid = Math.max(0, finalCost - advance)

  return (
    <div
      data-testid="gate-pass-overlay"
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(3px)' }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{ background: '#ffffff', color: '#0f172a', borderRadius: 12, width: 620, maxHeight: '92vh', boxShadow: '0 24px 52px rgba(0,0,0,0.4)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
      >

        {/* Header toolbar */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 20px', borderBottom: '1px solid #e2e8f0', background: '#f8fafc' }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
            Official Delivery Gate Pass
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              onClick={handlePrint}
              className="btn btn-primary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}
            >
              <Printer size={13} /> Print Gate Pass
            </button>
            <button
              type="button"
              aria-label="Close"
              data-testid="close-gate-pass-btn"
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                onClose()
              }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Printable Voucher Body */}
        <div style={{ padding: 28, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 18, fontFamily: 'serif' }}>

          {/* Store Brand */}
          <div style={{ textAlign: 'center', borderBottom: '2px double #cbd5e1', paddingBottom: 16 }}>
            <h1 style={{ fontSize: 22, fontWeight: 900, margin: 0, letterSpacing: '0.04em', color: '#1e293b' }}>
              JEWELOS JEWELLERY PLATFORM
            </h1>
            <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
              CERTIFIED REPAIR & SERVICE DIVISION · GATE PASS VOUCHER
            </div>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#d97706', marginTop: 6 }}>
              GATE PASS NO: GP-{repair.repairNo}
            </div>
          </div>

          {/* Info Matrix */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, fontSize: 12, borderBottom: '1px solid #e2e8f0', paddingBottom: 14 }}>
            <div>
              <div style={{ color: '#64748b' }}>Customer Name:</div>
              <strong style={{ fontSize: 13, color: '#0f172a' }}>{repair.customer}</strong>
              <div style={{ color: '#64748b', marginTop: 2 }}>Phone: {repair.phone || '+91 98401 23456'}</div>
            </div>
            <div>
              <div style={{ color: '#64748b' }}>Date of Delivery:</div>
              <strong style={{ fontSize: 13, color: '#0f172a' }}>
                {new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })}
              </strong>
              <div style={{ color: '#64748b', marginTop: 2 }}>Received By: {repair.deliveredTo || repair.customer}</div>
            </div>
          </div>

          {/* Jewellery Description & Certified Weights */}
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#0f172a', marginBottom: 6 }}>
              JEWELLERY & WEIGHT VERIFICATION
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: '#f1f5f9', borderBottom: '1px solid #cbd5e1', textAlign: 'left' }}>
                  <th style={{ padding: '6px 8px' }}>Description</th>
                  <th style={{ padding: '6px 8px' }}>Metal / Purity</th>
                  <th style={{ padding: '6px 8px', textAlign: 'right' }}>Intake Wt</th>
                  <th style={{ padding: '6px 8px', textAlign: 'right' }}>Return Wt</th>
                </tr>
              </thead>
              <tbody>
                <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                  <td style={{ padding: '8px 8px' }}>{repair.item}</td>
                  <td style={{ padding: '8px 8px' }}>{repair.metal} {repair.purity}</td>
                  <td style={{ padding: '8px 8px', textAlign: 'right' }}>{fmtWt(repair.weight)}</td>
                  <td style={{ padding: '8px 8px', textAlign: 'right', fontWeight: 700 }}>
                    {fmtWt(repair.deliveredWeight || repair.weight)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Work Summary */}
          <div style={{ fontSize: 12 }}>
            <span style={{ color: '#64748b' }}>Work Undertaken: </span>
            <span>{repair.problem}</span>
          </div>

          {/* Billing & Settlement Receipt */}
          <div style={{ background: '#f8fafc', padding: 12, borderRadius: 6, border: '1px solid #e2e8f0', fontSize: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span>Total Repair & Artisan Charges:</span>
              <strong>{fmt(finalCost)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span>Less Advance Deposit:</span>
              <span>- {fmt(advance)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px dashed #cbd5e1', paddingTop: 6, fontSize: 13 }}>
              <strong>Net Balance Paid upon Handover:</strong>
              <strong style={{ color: '#059669' }}>{fmt(balancePaid)} ({repair.paymentMode || 'UPI'})</strong>
            </div>
          </div>

          {/* Signatures */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 40, marginTop: 24, paddingTop: 10 }}>
            <div style={{ textAlign: 'center', borderTop: '1px solid #94a3b8', paddingTop: 6, fontSize: 11, color: '#475569' }}>
              Customer Signature & Acceptance
            </div>
            <div style={{ textAlign: 'center', borderTop: '1px solid #94a3b8', paddingTop: 6, fontSize: 11, color: '#475569' }}>
              Authorized Signatory / Store Manager
            </div>
          </div>

        </div>

      </div>
    </div>
  )
}

// ═════════════════════════════════════════════════════════════════════════════════
// ─── MODAL: CREATE NEW REPAIR JOB ────────────────────────────────────────────────
// ═════════════════════════════════════════════════════════════════════════════════

function NewRepairForm({
  nextRepairNo,
  onClose,
  onSave,
}: {
  nextRepairNo: string
  onClose: () => void
  onSave: (r: RepairItem) => void
}) {
  const auth = useContext(AuthContext)
  const user = auth?.user
  const { data: dbCustomers, isLoading: isCustomersLoading } = useCustomers()
  const createCustomerMutation = useCreateCustomer()

  // Combined customers from canonical customer directory & fallbacks
  const allCustomers: Customer[] = useMemo(() => {
    const list = Array.isArray(dbCustomers) ? [...dbCustomers] : []
    const existingIds = new Set(list.map(c => c.id))
    for (const mc of MOCK_CUSTOMERS) {
      if (!existingIds.has(mc.id)) {
        list.push(mc)
      }
    }
    return list
  }, [dbCustomers])

  const [customerQuery, setCustomerQuery] = useState('')
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null)
  const [isSuggestionsOpen, setSuggestionsOpen] = useState(false)
  const [isCustomerModalOpen, setCustomerModalOpen] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState(-1)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Customer Purchase History state
  const [purchases, setPurchases] = useState<CustomerPurchaseHistoryItem[]>([])
  const [isPurchasesLoading, setIsPurchasesLoading] = useState(false)
  const [selectedPurchase, setSelectedPurchase] = useState<CustomerPurchaseHistoryItem | null>(null)
  const [purchaseSearch, setPurchaseSearch] = useState('')
  const [purchaseCategoryFilter, setPurchaseCategoryFilter] = useState('ALL')

  const customerDropdownRef = useRef<HTMLDivElement>(null)

  // Active Karigar Directory state
  const [activeArtisans, setActiveArtisans] = useState<ArtisanSummary[]>([])
  const [isArtisansLoading, setIsArtisansLoading] = useState(false)
  const [artisanQuery, setArtisanQuery] = useState('')
  const [isArtisanDropdownOpen, setArtisanDropdownOpen] = useState(false)
  const [selectedArtisan, setSelectedArtisan] = useState<ArtisanSummary | null>(null)
  const artisanDropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let isMounted = true
    setIsArtisansLoading(true)
    repairApi.getActiveArtisans(user?.branchId)
      .then(list => {
        if (isMounted) {
          const activeList = (list || []).filter(a => a.status === 'ACTIVE' || (!a.status && a.status !== 'INACTIVE' && a.status !== 'SUSPENDED'))
          setActiveArtisans(activeList.length ? activeList : MOCK_ACTIVE_ARTISANS.filter(a => a.status === 'ACTIVE'))
        }
      })
      .catch(() => {
        if (isMounted) {
          setActiveArtisans(MOCK_ACTIVE_ARTISANS.filter(a => a.status === 'ACTIVE'))
        }
      })
      .finally(() => {
        if (isMounted) setIsArtisansLoading(false)
      })
    return () => { isMounted = false }
  }, [user?.branchId])

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (artisanDropdownRef.current && !artisanDropdownRef.current.contains(e.target as Node)) {
        setArtisanDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const matchingArtisans = useMemo(() => {
    const q = artisanQuery.trim().toLowerCase()
    if (!q) return activeArtisans
    return activeArtisans.filter(a =>
      a.name.toLowerCase().includes(q) ||
      (a.code && a.code.toLowerCase().includes(q)) ||
      (a.specialization && a.specialization.toLowerCase().includes(q)) ||
      (a.phone && a.phone.includes(q)) ||
      (a.workshopName && a.workshopName.toLowerCase().includes(q))
    )
  }, [artisanQuery, activeArtisans])

  const handleSelectArtisan = (artisan: ArtisanSummary) => {
    setSelectedArtisan(artisan)
    setForm(p => ({ ...p, assignedTo: artisan.name }))
    setArtisanQuery('')
    setArtisanDropdownOpen(false)
    toast.success(`Assigned karigar: ${artisan.name}`)
  }

  const handleClearArtisan = () => {
    setSelectedArtisan(null)
    setForm(p => ({ ...p, assignedTo: '' }))
    setArtisanQuery('')
  }

  const [form, setForm] = useState({
    phone: '',
    item: '',
    category: '',
    metal: 'Gold',
    purity: '22K',
    weight: '',
    problem: '',
    expectedDelivery: '',
    assignedTo: '',
    notes: '',
  })

  // Automatically fetch customer purchases when customer changes
  const loadPurchases = useCallback(async (customerId: string) => {
    setIsPurchasesLoading(true)
    try {
      const list = await repairApi.getCustomerPurchases(customerId)
      setPurchases(list || [])
    } catch {
      setPurchases([])
    } finally {
      setIsPurchasesLoading(false)
    }
  }, [])

  useEffect(() => {
    if (selectedCustomer?.id) {
      loadPurchases(selectedCustomer.id)
    } else {
      setPurchases([])
      setSelectedPurchase(null)
    }
  }, [selectedCustomer?.id, loadPurchases])

  // Close suggestions on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (customerDropdownRef.current && !customerDropdownRef.current.contains(e.target as Node)) {
        setSuggestionsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isCustomerModalOpen) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose, isCustomerModalOpen])

  // Filter autocomplete suggestions based on query
  const matchingCustomers = useMemo(() => {
    const q = customerQuery.trim().toLowerCase()
    if (!q) return allCustomers.slice(0, 8)
    return allCustomers.filter(c => {
      const fullName = formatCustomerName(c).toLowerCase()
      return (
        c.id.toLowerCase().includes(q) ||
        (c.mobile && c.mobile.includes(q)) ||
        fullName.includes(q) ||
        (c.city && c.city.toLowerCase().includes(q))
      )
    }).slice(0, 8)
  }, [customerQuery, allCustomers])

  const handleSelectCustomer = (customer: Customer) => {
    setSelectedCustomer(customer)
    setCustomerQuery(formatCustomerName(customer))
    setForm(prev => ({
      ...prev,
      phone: customer.mobile || prev.phone,
    }))
    setSelectedPurchase(null)
    setPurchaseSearch('')
    setPurchaseCategoryFilter('ALL')
    setSuggestionsOpen(false)
    setHighlightedIndex(-1)
    toast.success(`Selected customer: ${formatCustomerName(customer)}`)
  }

  const handleClearCustomer = () => {
    setSelectedCustomer(null)
    setSelectedPurchase(null)
    setPurchases([])
    setCustomerQuery('')
    setPurchaseSearch('')
    setPurchaseCategoryFilter('ALL')
    setHighlightedIndex(-1)
  }

  // Filter purchases by search query and category
  const filteredPurchases = useMemo(() => {
    let list = purchases
    if (purchaseCategoryFilter !== 'ALL') {
      list = list.filter(p => (p.category || '').toLowerCase() === purchaseCategoryFilter.toLowerCase())
    }
    const q = purchaseSearch.trim().toLowerCase()
    if (q) {
      list = list.filter(p =>
        (p.itemName || '').toLowerCase().includes(q) ||
        (p.itemDescription || '').toLowerCase().includes(q) ||
        (p.invoiceNumber || '').toLowerCase().includes(q) ||
        (p.designRef || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.metal || '').toLowerCase().includes(q) ||
        (p.purity || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q)
      )
    }
    return list
  }, [purchases, purchaseCategoryFilter, purchaseSearch])

  const purchaseCategories = useMemo(() => {
    const set = new Set<string>()
    for (const p of purchases) {
      if (p.category) set.add(p.category)
    }
    return Array.from(set)
  }, [purchases])

  const categoryOptions = useMemo(() => {
    const base = ['Necklaces', 'Rings', 'Bangles', 'Earrings', 'Chains', 'Pendants', 'Bracelets', 'Others']
    if (form.category && !base.includes(form.category)) {
      return [...base, form.category]
    }
    return base
  }, [form.category])

  const normalizeCategory = (cat?: string | null): string => {
    if (!cat) return ''
    const c = cat.trim()
    const base = ['Necklaces', 'Rings', 'Bangles', 'Earrings', 'Chains', 'Pendants', 'Bracelets', 'Others']
    const exact = base.find(b => b.toLowerCase() === c.toLowerCase())
    if (exact) return exact
    const plural = base.find(b => b.toLowerCase() === `${c.toLowerCase()}s`)
    if (plural) return plural
    const singular = base.find(b => b.toLowerCase().slice(0, -1) === c.toLowerCase())
    if (singular) return singular
    return c
  }

  // Auto-populate repair form from historical purchase data without overwriting customer selection
  const handleSelectPurchaseItem = (item: CustomerPurchaseHistoryItem) => {
    setSelectedPurchase(item)
    const normCat = normalizeCategory(item.category)
    setForm(prev => ({
      ...prev,
      item: item.itemDescription || item.itemName,
      category: normCat || prev.category || 'Others',
      metal: item.metal || prev.metal || 'Gold',
      purity: item.purity || prev.purity || '22K',
      // Dynamically update intake weight to the newly selected purchase item's gross weight
      weight: item.grossWeight ? item.grossWeight.toFixed(3) : prev.weight,
      // problem, expectedDelivery, assignedTo, notes remain independently editable!
    }))
    toast.success(`Selected purchase: ${item.itemName} (${item.invoiceNumber})`)
  }

  const handleClearPurchaseItem = () => {
    setSelectedPurchase(null)
    toast.info('Historical purchase unlinked. Details can be entered or edited manually.')
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (!isSuggestionsOpen) {
        setSuggestionsOpen(true)
        setHighlightedIndex(0)
      } else {
        setHighlightedIndex(prev => (prev < matchingCustomers.length - 1 ? prev + 1 : 0))
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (isSuggestionsOpen) {
        setHighlightedIndex(prev => (prev > 0 ? prev - 1 : matchingCustomers.length - 1))
      }
    } else if (e.key === 'Enter') {
      if (isSuggestionsOpen && highlightedIndex >= 0 && matchingCustomers[highlightedIndex]) {
        e.preventDefault()
        handleSelectCustomer(matchingCustomers[highlightedIndex])
      } else if (isSuggestionsOpen && matchingCustomers.length === 1) {
        e.preventDefault()
        handleSelectCustomer(matchingCustomers[0])
      }
    } else if (e.key === 'Escape') {
      setSuggestionsOpen(false)
    }
  }

  const handleCreateCustomerSuccess = async (data: any) => {
    try {
      const created = await createCustomerMutation.mutateAsync({
        data: {
          firstName: data.firstName,
          lastName: data.lastName || undefined,
          mobile: data.mobile,
          email: data.email || undefined,
          panNo: data.panNo || undefined,
          city: data.city || undefined,
          state: data.state || undefined,
          pincode: data.pincode || undefined,
        },
        ...(user?.branchId ? { params: { branchId: user.branchId } } : {}),
      })
      toast.success(`Customer ${formatCustomerName(created)} created successfully`)
      setCustomerModalOpen(false)
      handleSelectCustomer(created)
    } catch {
      // Fallback in mock / offline environment
      const fallbackCustomer: Customer = {
        id: `C${Date.now().toString().slice(-4)}`,
        firstName: data.firstName,
        lastName: data.lastName || '',
        mobile: data.mobile,
        email: data.email || null,
        city: data.city || null,
        state: data.state || null,
        pincode: data.pincode || null,
        status: 'ACTIVE',
        outstanding: 0,
        loyaltyPoints: 0,
        lastPurchase: null,
        createdAt: new Date().toISOString(),
      }
      toast.success(`Customer ${formatCustomerName(fallbackCustomer)} created successfully`)
      setCustomerModalOpen(false)
      handleSelectCustomer(fallbackCustomer)
    }
  }

  const inp: React.CSSProperties = {
    width: '100%', boxSizing: 'border-box', border: '1px solid var(--color-border)',
    borderRadius: 6, padding: '7px 10px', fontSize: 13, outline: 'none',
    fontFamily: 'inherit', color: 'var(--color-foreground)', background: 'var(--color-card)',
  }
  const lbl: React.CSSProperties = { display: 'block', fontSize: 11.5, fontWeight: 700, color: 'var(--color-foreground)', marginBottom: 4 }

  const handleSave = async () => {
    if (!selectedCustomer) {
      toast.error('Please select a customer from the Customer Directory or create a new customer')
      return
    }
    if (!form.item.trim())     { toast.error('Item description is required'); return }
    if (!form.problem.trim())  { toast.error('Problem description is required'); return }
    if (!form.expectedDelivery) { toast.error('Expected delivery date is required'); return }

    const newRepair: RepairItem = {
      id: `R-${Date.now()}`,
      repairNo: nextRepairNo,
      customer: formatCustomerName(selectedCustomer),
      customerId: selectedCustomer.id,
      phone: form.phone.trim() || selectedCustomer.mobile || '+91 98401 23456',
      item: form.item.trim(),
      category: form.category || 'Other',
      metal: form.metal || 'Gold',
      purity: form.purity || '22K',
      weight: parseFloat(form.weight) || 0,
      problem: form.problem.trim(),
      photos: [],
      estimate: 0,
      actualCost: 0,
      assignedTo: selectedArtisan ? selectedArtisan.name : form.assignedTo.trim(),
      assignedKarigarId: selectedArtisan ? selectedArtisan.id : null,
      assignedKarigar: selectedArtisan || null,
      status: 'RECEIVED',
      receivedDate: new Date().toISOString().slice(0, 10),
      expectedDelivery: form.expectedDelivery,
      deliveredDate: null,
      notes: form.notes.trim(),
      // Historical purchase linkage
      originalInvoiceRef: selectedPurchase ? selectedPurchase.invoiceNumber : null,
      originalPurchaseDate: selectedPurchase ? selectedPurchase.purchaseDate : null,
      originalWeight: selectedPurchase ? selectedPurchase.grossWeight : null,
      designRef: selectedPurchase ? selectedPurchase.designRef : null,
      salesInvoiceItemId: selectedPurchase ? selectedPurchase.id : null,
    }

    try {
      setIsSubmitting(true)
      await repairApi.createRepair(newRepair).catch(() => null)
    } finally {
      setIsSubmitting(false)
      onSave(newRepair)
    }
  }

  return (
    <>
      <div style={{ position: 'fixed', inset: 0, zIndex: 1050, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(3px)', padding: 16 }}>
        <div style={{ background: 'var(--color-card)', borderRadius: 12, width: 1140, maxWidth: '96vw', maxHeight: '92vh', display: 'flex', flexDirection: 'column', boxShadow: '0 24px 52px rgba(0,0,0,0.4)', border: '1px solid var(--color-border)', overflow: 'hidden' }}>

          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 22px', borderBottom: '1px solid var(--color-border)', background: 'var(--color-card)' }}>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--color-foreground)' }}>New Jewellery Repair Job</div>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Repair No: {nextRepairNo}</div>
            </div>
            <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}><X size={18} /></button>
          </div>

          {/* Body */}
          <div style={{ padding: '18px 22px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 14 }}>

            {/* Customer Directory Integration */}
            <div ref={customerDropdownRef}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <label htmlFor="customer-search-input" style={lbl}>
                  Customer (Canonical Directory) <span style={{ color: 'hsl(0,65%,52%)' }}>*</span>
                </label>
                <button
                  type="button"
                  data-testid="create-customer-btn"
                  onClick={() => {
                    setSuggestionsOpen(false)
                    setCustomerModalOpen(true)
                  }}
                  className="btn btn-secondary btn-xs"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '3px 8px',
                    fontSize: 11,
                    fontWeight: 600,
                    color: 'hsl(var(--primary))',
                    cursor: 'pointer',
                    borderRadius: 4,
                  }}
                >
                  <UserPlus size={13} /> + Create Customer
                </button>
              </div>

              {selectedCustomer ? (
                /* Selected Customer Card */
                <div
                  data-testid="selected-customer-card"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 14px',
                    borderRadius: 8,
                    background: 'hsl(var(--muted) / 0.5)',
                    border: '1px solid hsl(var(--primary) / 0.5)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: '50%',
                        background: 'hsl(var(--primary) / 0.15)',
                        color: 'hsl(var(--primary))',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 700,
                        fontSize: 13,
                      }}
                    >
                      {selectedCustomer.firstName.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--color-foreground)' }}>
                          {formatCustomerName(selectedCustomer)}
                        </span>
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '1px 6px',
                            borderRadius: 4,
                            background: 'hsl(var(--primary) / 0.15)',
                            color: 'hsl(var(--primary))',
                          }}
                        >
                          {selectedCustomer.id}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                        {selectedCustomer.mobile} {selectedCustomer.city ? `• ${selectedCustomer.city}` : ''}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="change-customer-btn"
                    onClick={handleClearCustomer}
                    className="btn btn-secondary btn-xs"
                    style={{ fontSize: 11, padding: '4px 10px' }}
                  >
                    Change
                  </button>
                </div>
              ) : (
                /* Autocomplete Search Input */
                <div style={{ position: 'relative' }}>
                  <div style={{ position: 'relative' }}>
                    <Search
                      size={14}
                      style={{
                        position: 'absolute',
                        left: 10,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: 'var(--color-muted-foreground)',
                        pointerEvents: 'none',
                      }}
                    />
                    <input
                      id="customer-search-input"
                      data-testid="customer-search-input"
                      type="text"
                      role="combobox"
                      aria-expanded={isSuggestionsOpen}
                      aria-autocomplete="list"
                      aria-controls="customer-suggestions-list"
                      autoComplete="off"
                      style={{ ...inp, paddingLeft: 32, paddingRight: customerQuery ? 32 : 10 }}
                      value={customerQuery}
                      placeholder="Search customer by name, mobile, or customer ID..."
                      onChange={e => {
                        setCustomerQuery(e.target.value)
                        setSuggestionsOpen(true)
                        setHighlightedIndex(0)
                      }}
                      onFocus={() => setSuggestionsOpen(true)}
                      onKeyDown={handleKeyDown}
                    />
                    {customerQuery && (
                      <button
                        type="button"
                        aria-label="Clear customer search"
                        onClick={() => {
                          setCustomerQuery('')
                          setHighlightedIndex(-1)
                        }}
                        style={{
                          position: 'absolute',
                          right: 8,
                          top: '50%',
                          transform: 'translateY(-50%)',
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          color: 'var(--color-muted-foreground)',
                          padding: 2,
                        }}
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>

                  {/* Suggestions Dropdown */}
                  {isSuggestionsOpen && (
                    <div
                      id="customer-suggestions-list"
                      role="listbox"
                      data-testid="customer-suggestions-list"
                      style={{
                        position: 'absolute',
                        top: '100%',
                        left: 0,
                        right: 0,
                        marginTop: 4,
                        background: 'var(--color-card)',
                        border: '1px solid var(--color-border)',
                        borderRadius: 6,
                        boxShadow: '0 10px 28px rgba(0,0,0,0.3)',
                        zIndex: 1100,
                        maxHeight: 240,
                        overflowY: 'auto',
                      }}
                    >
                      {matchingCustomers.length > 0 ? (
                        <div>
                          {matchingCustomers.map((c, index) => {
                            const isHighlighted = highlightedIndex === index
                            return (
                              <div
                                key={c.id}
                                role="option"
                                aria-selected={isHighlighted}
                                data-testid={`customer-option-${c.id}`}
                                onMouseDown={e => {
                                  e.preventDefault()
                                  handleSelectCustomer(c)
                                }}
                                onMouseEnter={() => setHighlightedIndex(index)}
                                style={{
                                  padding: '8px 12px',
                                  cursor: 'pointer',
                                  borderBottom: '1px solid var(--color-border)',
                                  fontSize: 12.5,
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  background: isHighlighted ? 'hsl(var(--muted))' : 'transparent',
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                  <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>
                                    {formatCustomerName(c)}
                                  </span>
                                  <span
                                    style={{
                                      fontSize: 10,
                                      padding: '1px 5px',
                                      borderRadius: 3,
                                      background: 'hsl(var(--muted))',
                                      color: 'var(--color-muted-foreground)',
                                      fontWeight: 700,
                                    }}
                                  >
                                    {c.id}
                                  </span>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                                  <span>{c.mobile}</span>
                                  {c.city && <span>• {c.city}</span>}
                                </div>
                              </div>
                            )
                          })}
                          <div
                            onMouseDown={e => {
                              e.preventDefault()
                              setSuggestionsOpen(false)
                              setCustomerModalOpen(true)
                            }}
                            style={{
                              padding: '8px 12px',
                              cursor: 'pointer',
                              fontSize: 11.5,
                              color: 'hsl(var(--primary))',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              fontWeight: 600,
                              background: 'hsl(var(--card))',
                            }}
                          >
                            <UserPlus size={13} /> + Create Customer
                          </div>
                        </div>
                      ) : isCustomersLoading ? (
                        <div style={{ padding: '12px 14px', fontSize: 12, color: 'var(--color-muted-foreground)', textAlign: 'center' }}>
                          Loading customer directory...
                        </div>
                      ) : (
                        <div style={{ padding: 12, textAlign: 'center' }}>
                          <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginBottom: 8 }}>
                            No customer found matching "{customerQuery}"
                          </div>
                          <button
                            type="button"
                            className="btn btn-primary btn-xs"
                            data-testid="no-results-create-customer-btn"
                            onMouseDown={e => {
                              e.preventDefault()
                              setSuggestionsOpen(false)
                              setCustomerModalOpen(true)
                            }}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, padding: '4px 10px' }}
                          >
                            <UserPlus size={12} /> + Create Customer "{customerQuery}"
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Customer Jewellery Purchase History Integration */}
            {selectedCustomer && (
              <div
                data-testid="purchase-history-panel"
                style={{
                  background: 'hsl(var(--muted) / 0.35)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 8,
                  padding: '12px 14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                {/* Panel Header */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Receipt size={16} style={{ color: 'hsl(var(--primary))' }} />
                    <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--color-foreground)' }}>
                      Customer Jewellery Purchase History
                    </span>
                    <span
                      style={{
                        fontSize: 11,
                        padding: '2px 8px',
                        borderRadius: 12,
                        background: 'hsl(var(--primary) / 0.15)',
                        color: 'hsl(var(--primary))',
                        fontWeight: 700,
                      }}
                    >
                      {purchases.length} {purchases.length === 1 ? 'item' : 'items'}
                    </span>
                  </div>

                  {selectedPurchase && (
                    <span
                      style={{
                        fontSize: 11.5,
                        color: 'hsl(142,52%,45%)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        fontWeight: 600,
                      }}
                    >
                      <CheckCircle2 size={14} /> Item Selected from History
                    </span>
                  )}
                </div>

                {/* Loading State */}
                {isPurchasesLoading && (
                  <div style={{ padding: '12px 14px', fontSize: 12, color: 'var(--color-muted-foreground)', textAlign: 'center' }}>
                    Loading customer purchase history...
                  </div>
                )}

                {/* Zero Purchases State */}
                {!isPurchasesLoading && purchases.length === 0 && (
                  <div
                    data-testid="zero-purchases-notice"
                    style={{
                      padding: '12px 14px',
                      borderRadius: 6,
                      background: 'hsl(var(--muted) / 0.4)',
                      border: '1px dashed var(--color-border)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      fontSize: 12,
                      color: 'var(--color-muted-foreground)',
                    }}
                  >
                    <AlertTriangle size={16} style={{ color: 'hsl(38,65%,50%)', flexShrink: 0 }} />
                    <div>
                      <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>
                        No prior purchase history found for this customer.
                      </span>{' '}
                      You can enter external jewellery repair details manually below.
                    </div>
                  </div>
                )}

                {/* Purchases Table & Filters */}
                {!isPurchasesLoading && purchases.length > 0 && (
                  <>
                    {/* Search & Filter Bar */}
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <div style={{ position: 'relative', flex: 1 }}>
                        <Search
                          size={13}
                          style={{
                            position: 'absolute',
                            left: 8,
                            top: '50%',
                            transform: 'translateY(-50%)',
                            color: 'var(--color-muted-foreground)',
                            pointerEvents: 'none',
                          }}
                        />
                        <input
                          data-testid="purchase-search-input"
                          type="text"
                          style={{ ...inp, paddingLeft: 28, fontSize: 12, padding: '5px 8px 5px 28px' }}
                          value={purchaseSearch}
                          onChange={e => setPurchaseSearch(e.target.value)}
                          placeholder="Search purchases by item, invoice #, design ref, metal..."
                        />
                      </div>
                      {purchaseCategories.length > 1 && (
                        <select
                          data-testid="purchase-category-filter"
                          value={purchaseCategoryFilter}
                          onChange={e => setPurchaseCategoryFilter(e.target.value)}
                          style={{
                            ...inp,
                            width: 'auto',
                            minWidth: 140,
                            padding: '5px 8px',
                            fontSize: 12,
                          }}
                        >
                          <option value="ALL">All Categories ({purchases.length})</option>
                          {purchaseCategories.map(cat => (
                            <option key={cat} value={cat}>{cat}</option>
                          ))}
                        </select>
                      )}
                    </div>

                    {/* Table Container - Fits 100% width with no horizontal scrollbar */}
                    <div
                      style={{
                        border: '1px solid var(--color-border)',
                        borderRadius: 6,
                        overflowX: 'auto',
                        maxHeight: filteredPurchases.length > 3 ? 240 : undefined,
                        overflowY: filteredPurchases.length > 3 ? 'auto' : 'visible',
                        background: 'var(--color-card)',
                      }}
                    >
                      <table
                        style={{
                          width: '100%',
                          borderCollapse: 'collapse',
                          fontSize: 12,
                          textAlign: 'left',
                          tableLayout: 'fixed',
                        }}
                      >
                        <colgroup>
                          <col style={{ width: '11%' }} />
                          <col style={{ width: '9%' }} />
                          <col style={{ width: '24%' }} />
                          <col style={{ width: '9%' }} />
                          <col style={{ width: '11%' }} />
                          <col style={{ width: '8%' }} />
                          <col style={{ width: '8%' }} />
                          <col style={{ width: '8%' }} />
                          <col style={{ width: '12%' }} />
                        </colgroup>
                        <thead>
                          <tr>
                            <th style={{ ...TH, padding: '8px 10px', fontSize: 10.5, whiteSpace: 'nowrap' }}>Invoice #</th>
                            <th style={{ ...TH, padding: '8px 10px', fontSize: 10.5, whiteSpace: 'nowrap' }}>Date</th>
                            <th style={{ ...TH, padding: '8px 10px', fontSize: 10.5, whiteSpace: 'nowrap' }}>Item / Description</th>
                            <th style={{ ...TH, padding: '8px 10px', fontSize: 10.5, whiteSpace: 'nowrap' }}>Category</th>
                            <th style={{ ...TH, padding: '8px 10px', fontSize: 10.5, whiteSpace: 'nowrap' }}>Metal & Purity</th>
                            <th style={{ ...TH, padding: '8px 10px', fontSize: 10.5, whiteSpace: 'nowrap' }}>Gross Wt</th>
                            <th style={{ ...TH, padding: '8px 10px', fontSize: 10.5, whiteSpace: 'nowrap' }}>Net Wt</th>
                            <th style={{ ...TH, padding: '8px 10px', fontSize: 10.5, whiteSpace: 'nowrap' }}>Design Ref</th>
                            <th style={{ ...TH, padding: '8px 10px', fontSize: 10.5, textAlign: 'center', whiteSpace: 'nowrap' }}>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredPurchases.length === 0 ? (
                            <tr>
                              <td colSpan={9} style={{ ...TD, textAlign: 'center', padding: '16px', color: 'var(--color-muted-foreground)' }}>
                                No purchase items match "{purchaseSearch}".
                              </td>
                            </tr>
                          ) : (
                            filteredPurchases.map(p => {
                              const isSelected = selectedPurchase?.id === p.id
                              return (
                                <tr
                                  key={p.id}
                                  data-testid={`purchase-row-${p.id}`}
                                  style={{
                                    background: isSelected
                                      ? 'color-mix(in srgb, hsl(var(--primary)) 12%, var(--color-card))'
                                      : 'transparent',
                                    transition: 'background 0.15s ease',
                                  }}
                                >
                                  <td style={{ ...TD, padding: '8px 10px', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    {p.invoiceNumber}
                                  </td>
                                  <td style={{ ...TD, padding: '8px 10px', color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>
                                    {p.purchaseDate}
                                  </td>
                                  <td style={{ ...TD, padding: '8px 10px', whiteSpace: 'normal', lineHeight: 1.35 }}>
                                    <span style={{ fontWeight: 600, color: 'var(--color-foreground)', display: 'block' }}>
                                      {p.itemName}
                                    </span>
                                    {p.itemDescription && p.itemDescription !== p.itemName && (
                                      <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'block', marginTop: 1 }}>
                                        {p.itemDescription}
                                      </span>
                                    )}
                                  </td>
                                  <td style={{ ...TD, padding: '8px 10px', whiteSpace: 'nowrap' }}>
                                    <span
                                      style={{
                                        fontSize: 10.5,
                                        fontWeight: 600,
                                        padding: '2px 6px',
                                        borderRadius: 4,
                                        background: 'hsl(var(--muted))',
                                      }}
                                    >
                                      {p.category}
                                    </span>
                                  </td>
                                  <td style={{ ...TD, padding: '8px 10px', whiteSpace: 'nowrap' }}>
                                    {p.metal} • {p.purity}
                                  </td>
                                  <td style={{ ...TD, padding: '8px 10px', fontWeight: 600, whiteSpace: 'nowrap' }}>
                                    {fmtWt(p.grossWeight)}
                                  </td>
                                  <td style={{ ...TD, padding: '8px 10px', whiteSpace: 'nowrap' }}>
                                    {fmtWt(p.netWeight)}
                                  </td>
                                  <td style={{ ...TD, padding: '8px 10px', color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    {p.designRef || '—'}
                                  </td>
                                  <td style={{ ...TD, padding: '8px 10px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                                    <button
                                      type="button"
                                      data-testid={`select-purchase-btn-${p.id}`}
                                      onClick={() => handleSelectPurchaseItem(p)}
                                      className={isSelected ? 'btn btn-primary btn-xs' : 'btn btn-secondary btn-xs'}
                                      style={{
                                        fontSize: 11,
                                        padding: '3px 8px',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 4,
                                        fontWeight: 600,
                                        whiteSpace: 'nowrap',
                                      }}
                                    >
                                      {isSelected ? (
                                        <>
                                          <Check size={12} /> Selected
                                        </>
                                      ) : (
                                        'Select for Repair'
                                      )}
                                    </button>
                                  </td>
                                </tr>
                              )
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Selected Purchase Banner / Summary Card */}
            {selectedPurchase && (
              <div
                data-testid="selected-purchase-card"
                style={{
                  padding: '12px 14px',
                  borderRadius: 8,
                  background: 'color-mix(in srgb, hsl(var(--primary)) 8%, var(--color-card))',
                  border: '1px solid color-mix(in srgb, hsl(var(--primary)) 35%, transparent)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <BadgeCheck size={16} style={{ color: 'hsl(var(--primary))' }} />
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)' }}>
                      Linked to Purchase: {selectedPurchase.itemName}
                    </span>
                    <span
                      style={{
                        fontSize: 10.5,
                        fontWeight: 700,
                        padding: '2px 7px',
                        borderRadius: 4,
                        background: 'hsl(var(--primary) / 0.15)',
                        color: 'hsl(var(--primary))',
                      }}
                    >
                      {selectedPurchase.invoiceNumber}
                    </span>
                  </div>
                  <button
                    type="button"
                    data-testid="clear-purchase-selection-btn"
                    onClick={handleClearPurchaseItem}
                    className="btn btn-secondary btn-xs"
                    style={{ fontSize: 11, padding: '3px 8px' }}
                  >
                    Unlink / Clear
                  </button>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                    gap: '6px 12px',
                    fontSize: 11.5,
                    color: 'var(--color-muted-foreground)',
                    background: 'hsl(var(--card))',
                    padding: '8px 10px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                  }}
                >
                  <div>
                    <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>Invoice:</span>{' '}
                    {selectedPurchase.invoiceNumber}
                  </div>
                  <div>
                    <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>Purchase Date:</span>{' '}
                    {selectedPurchase.purchaseDate}
                  </div>
                  <div>
                    <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>Original Gross Wt:</span>{' '}
                    {fmtWt(selectedPurchase.grossWeight)}
                  </div>
                  <div>
                    <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>Original Net Wt:</span>{' '}
                    {fmtWt(selectedPurchase.netWeight)}
                  </div>
                  {selectedPurchase.designRef && (
                    <div>
                      <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>Design Ref:</span>{' '}
                      {selectedPurchase.designRef}
                    </div>
                  )}
                  <div>
                    <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>Purity:</span>{' '}
                    {selectedPurchase.purity}
                  </div>
                </div>
              </div>
            )}

            {/* Repair Intake Parameters Form - Multi-column responsive layout */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: 12 }}>

                {/* Contact Phone (3 cols) */}
                <div style={{ gridColumn: 'span 3' }}>
                  <label htmlFor="repairPhone" style={lbl}>Contact Phone</label>
                  <input
                    id="repairPhone"
                    style={inp}
                    value={form.phone}
                    onChange={e => setForm(p => ({ ...p, phone: e.target.value }))}
                    placeholder="e.g. +91 98401 23456"
                  />
                </div>

                {/* Item Description (6 cols) */}
                <div style={{ gridColumn: 'span 6' }}>
                  <label htmlFor="repairItem" style={lbl}>
                    Item Description <span style={{ color: 'hsl(0,65%,52%)' }}>*</span>
                  </label>
                  <input
                    id="repairItem"
                    style={inp}
                    value={form.item}
                    onChange={e => setForm(p => ({ ...p, item: e.target.value }))}
                    placeholder="e.g. Gold Necklace (clasp broken)"
                  />
                </div>

                {/* Category (3 cols) */}
                <div style={{ gridColumn: 'span 3' }}>
                  <label htmlFor="repairCategory" style={lbl}>Category</label>
                  <select
                    id="repairCategory"
                    style={inp}
                    value={form.category}
                    onChange={e => setForm(p => ({ ...p, category: e.target.value }))}
                  >
                    <option value="">Select...</option>
                    {categoryOptions.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                {/* Metal (2 cols) */}
                <div style={{ gridColumn: 'span 2' }}>
                  <label htmlFor="repairMetal" style={lbl}>Metal</label>
                  <select
                    id="repairMetal"
                    style={inp}
                    value={form.metal}
                    onChange={e => setForm(p => ({ ...p, metal: e.target.value }))}
                  >
                    {['Gold','Silver','Platinum','Diamond'].map(m => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>

                {/* Purity (2 cols) */}
                <div style={{ gridColumn: 'span 2' }}>
                  <label htmlFor="repairPurity" style={lbl}>Purity</label>
                  <select
                    id="repairPurity"
                    style={inp}
                    value={form.purity}
                    onChange={e => setForm(p => ({ ...p, purity: e.target.value }))}
                  >
                    {['24K','22K','18K','14K','925 Silver','950 Platinum'].map(p => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>

                {/* Intake Weight (2 cols) */}
                <div style={{ gridColumn: 'span 2' }}>
                  <label htmlFor="repairWeight" style={lbl}>Intake Weight (g)</label>
                  <input
                    id="repairWeight"
                    type="number"
                    step="0.001"
                    min="0"
                    style={inp}
                    value={form.weight}
                    onChange={e => setForm(p => ({ ...p, weight: e.target.value }))}
                    placeholder="e.g. 45.200"
                  />
                </div>

                {/* Promised Delivery (3 cols) */}
                <div style={{ gridColumn: 'span 3' }}>
                  <label htmlFor="expectedDelivery" style={lbl}>
                    Promised Delivery <span style={{ color: 'hsl(0,65%,52%)' }}>*</span>
                  </label>
                  <input
                    id="expectedDelivery"
                    type="date"
                    style={inp}
                    value={form.expectedDelivery}
                    onChange={e => setForm(p => ({ ...p, expectedDelivery: e.target.value }))}
                  />
                </div>

                {/* Assigned Karigar (3 cols) - Searchable Active Artisan Dropdown */}
                <div style={{ gridColumn: 'span 3', position: 'relative' }} ref={artisanDropdownRef}>
                  <label htmlFor="repairArtisanSearch" style={lbl}>
                    Assigned Karigar / Artisan
                  </label>

                  {selectedArtisan ? (
                    <div
                      data-testid="selected-artisan-chip"
                      style={{
                        ...inp,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        background: 'color-mix(in srgb, hsl(var(--primary)) 8%, var(--color-card))',
                        border: '1px solid color-mix(in srgb, hsl(var(--primary)) 40%, transparent)',
                        padding: '4px 8px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, overflow: 'hidden' }}>
                        <Wrench size={13} style={{ color: 'hsl(var(--primary))', flexShrink: 0 }} />
                        <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--color-foreground)' }}>
                            {selectedArtisan.name}
                          </span>
                          <span
                            style={{
                              marginLeft: 6,
                              fontSize: 10,
                              fontWeight: 700,
                              padding: '1px 5px',
                              borderRadius: 4,
                              background: getArtisanTypeMeta(selectedArtisan.artisanType).bg,
                              color: getArtisanTypeMeta(selectedArtisan.artisanType).color,
                              border: `1px solid ${getArtisanTypeMeta(selectedArtisan.artisanType).border}`,
                            }}
                          >
                            {getArtisanTypeMeta(selectedArtisan.artisanType).shortLabel}
                          </span>
                          {selectedArtisan.code && (
                            <span style={{ marginLeft: 4, fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>
                              ({selectedArtisan.code})
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid="clear-artisan-btn"
                        onClick={handleClearArtisan}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 2,
                          cursor: 'pointer',
                          color: 'var(--color-muted-foreground)',
                          display: 'flex',
                          alignItems: 'center',
                        }}
                        aria-label="Remove assigned artisan"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ) : (
                    <div style={{ position: 'relative' }}>
                      <Search
                        size={13}
                        style={{
                          position: 'absolute',
                          left: 9,
                          top: '50%',
                          transform: 'translateY(-50%)',
                          color: 'var(--color-muted-foreground)',
                          pointerEvents: 'none',
                        }}
                      />
                      <input
                        id="repairArtisanSearch"
                        data-testid="repair-artisan-search-input"
                        type="text"
                        style={{ ...inp, paddingLeft: 28 }}
                        placeholder="Select active artisan (e.g. Rajesh)..."
                        value={artisanQuery}
                        onChange={e => {
                          setArtisanQuery(e.target.value)
                          setArtisanDropdownOpen(true)
                        }}
                        onFocus={() => setArtisanDropdownOpen(true)}
                        autoComplete="off"
                      />

                      {/* Dropdown Menu */}
                      {isArtisanDropdownOpen && (
                        <div
                          data-testid="artisan-suggestions-dropdown"
                          style={{
                            position: 'absolute',
                            top: 'calc(100% + 4px)',
                            left: 0,
                            right: 0,
                            background: 'var(--color-card)',
                            border: '1px solid var(--color-border)',
                            borderRadius: 8,
                            boxShadow: '0 12px 28px rgba(0,0,0,0.3)',
                            maxHeight: 250,
                            overflowY: 'auto',
                            zIndex: 1150,
                          }}
                        >
                          <div
                            style={{
                              padding: '6px 10px',
                              fontSize: 10.5,
                              fontWeight: 700,
                              textTransform: 'uppercase',
                              letterSpacing: '0.04em',
                              color: 'var(--color-muted-foreground)',
                              borderBottom: '1px solid var(--color-border)',
                              background: 'hsl(var(--muted))',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                            }}
                          >
                            <span>Active Karigar Directory</span>
                            <span>{matchingArtisans.length} active</span>
                          </div>

                          {matchingArtisans.length > 0 ? (
                            matchingArtisans.map(artisan => {
                              const meta = getArtisanTypeMeta(artisan.artisanType)
                              return (
                                <div
                                  key={artisan.id}
                                  data-testid={`artisan-option-${artisan.id}`}
                                  onClick={() => handleSelectArtisan(artisan)}
                                  style={{
                                    padding: '8px 10px',
                                    cursor: 'pointer',
                                    borderBottom: '1px solid var(--color-border)',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 3,
                                    transition: 'background 0.12s ease',
                                  }}
                                  onMouseEnter={e => (e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)')}
                                  onMouseLeave={e => (e.currentTarget.style.background = '')}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                      <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--color-foreground)' }}>
                                        {artisan.name}
                                      </span>
                                      <span
                                        style={{
                                          fontSize: 9.5,
                                          fontWeight: 700,
                                          padding: '1px 5px',
                                          borderRadius: 4,
                                          background: meta.bg,
                                          color: meta.color,
                                          border: `1px solid ${meta.border}`,
                                        }}
                                      >
                                        {meta.shortLabel}
                                      </span>
                                    </div>
                                    <span style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>
                                      {artisan.code}
                                    </span>
                                  </div>

                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                                    <span>{artisan.specialization || artisan.workshopName || 'General Jewellery Artisan'}</span>
                                    {artisan.phone && <span>{artisan.phone}</span>}
                                  </div>
                                </div>
                              )
                            })
                          ) : isArtisansLoading ? (
                            <div style={{ padding: '12px 10px', fontSize: 11.5, color: 'var(--color-muted-foreground)', textAlign: 'center' }}>
                              Loading active artisans...
                            </div>
                          ) : (
                            <div style={{ padding: '12px 10px', textAlign: 'center' }}>
                              <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginBottom: 6 }}>
                                {artisanQuery ? `No active karigars found matching "${artisanQuery}"` : 'No active karigars registered in this branch'}
                              </div>
                              <a
                                href="/karigars"
                                target="_blank"
                                rel="noreferrer"
                                style={{
                                  fontSize: 11,
                                  fontWeight: 600,
                                  color: 'hsl(var(--primary))',
                                  textDecoration: 'underline',
                                }}
                              >
                                Go to Karigar Directory →
                              </a>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Problem / Defect Description (7 cols) */}
                <div style={{ gridColumn: 'span 7' }}>
                  <label htmlFor="repairProblem" style={lbl}>
                    Problem / Defect Description <span style={{ color: 'hsl(0,65%,52%)' }}>*</span>
                  </label>
                  <textarea
                    id="repairProblem"
                    rows={2}
                    style={{ ...inp, resize: 'vertical', lineHeight: 1.4 }}
                    value={form.problem}
                    onChange={e => setForm(p => ({ ...p, problem: e.target.value }))}
                    placeholder="Describe the clasp, solder joint, or stone defect requiring repair..."
                  />
                </div>

                {/* Internal Notes (5 cols) */}
                <div style={{ gridColumn: 'span 5' }}>
                  <label htmlFor="repairNotes" style={lbl}>Internal Notes</label>
                  <textarea
                    id="repairNotes"
                    rows={2}
                    style={{ ...inp, resize: 'vertical', lineHeight: 1.4 }}
                    value={form.notes}
                    onChange={e => setForm(p => ({ ...p, notes: e.target.value }))}
                    placeholder="Special customer requests, urgency, etc."
                  />
                </div>

              </div>
            </div>

          </div>

          {/* Footer */}
          <div style={{ padding: '14px 22px', borderTop: '1px solid var(--color-border)', background: 'var(--color-card)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button className="btn btn-secondary btn-sm" onClick={onClose} disabled={isSubmitting}>Cancel</button>
            <button
              className="btn btn-primary btn-sm"
              onClick={handleSave}
              disabled={isSubmitting}
              style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}
            >
              <Save size={13} /> {isSubmitting ? 'Creating...' : 'Create Repair Job'}
            </button>
          </div>

        </div>
      </div>

      {/* Customer Creation Modal */}
      {isCustomerModalOpen && (
        <CustomerForm
          zIndex={1300}
          isOpen={true}
          initialData={{
            firstName: customerQuery.trim() || undefined,
          }}
          onClose={() => setCustomerModalOpen(false)}
          onSuccess={handleCreateCustomerSuccess}
        />
      )}
    </>
  )
}
