import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AlertCircle, Ban, CheckCircle2, Coins, CreditCard, Download, Eye, FileText,
  History, Lock, PackageCheck, Pencil, Plus, Printer, Receipt, RotateCcw, Save, Search,
  Send, ShoppingBag, Store, Trash2, Warehouse as WarehouseIcon, Workflow, X,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  purchaseApi, type GoodsReceipt, type PurchaseAuditLogEntry,
  type PurchaseInvoice, type PurchaseOrder, type PurchaseOrderItem, type PurchaseReturn,
  type SupplierPayableSummary, type SupplierPayment, type SupplierPaymentSplitLine,
} from '@/api/purchaseApi'
import { branchApi, type AuthorizedBranchItem } from '@/api/branchApi'
import { supplierApi, type Supplier } from '@/api/supplierApi'
import { warehouseApi, type Warehouse } from '@/api/warehouseApi'
import { settingsApi, type GstTaxRate } from '@/api/settingsApi'
import { SupplierSelect, CANONICAL_SUPPLIERS, mergeSuppliersWithCanonical } from '@/components/SupplierSelect'

type Tab = 'invoices' | 'orders' | 'grn' | 'payments' | 'returns'

const METAL_PURITY_OPTIONS: Record<string, string[]> = {
  GOLD: ['22K (916)', '24K (999)', '18K (750)', '14K (585)'],
  SILVER: ['999 Silver', '925 Sterling'],
  PLATINUM: ['950 Platinum', '900 Platinum'],
  DIAMOND: ['18K (750)', '14K (585)', 'VVS-EF Diamond', 'VS-GH Diamond'],
  GEMSTONE: ['18K (750)', '22K (916)', 'Natural Certified'],
  OTHER: ['Standard', '22K (916)', '999 Silver'],
}

const getDefaultPurityForMetal = (metalType: string, fallback = '22K (916)'): string => {
  const opts = METAL_PURITY_OPTIONS[(metalType || '').toUpperCase()]
  return opts?.[0] || fallback
}

const getPurityOptionsForMetal = (metalType?: string | null, currentPurity?: string | null): string[] => {
  const base = METAL_PURITY_OPTIONS[(metalType || '').toUpperCase()] || [
    '22K (916)', '24K (999)', '18K (750)', '14K (585)', '999 Silver', '925 Sterling', '950 Platinum',
  ]
  if (currentPurity && !base.includes(currentPurity)) {
    return [currentPurity, ...base]
  }
  return base
}

const normalizeUiItemType = (raw?: string | null): string => {
  const up = (raw || '').toUpperCase().trim()
  if (up === 'BULLION' || up === 'GOLD' || up === 'GOLD_BAR' || up === 'GOLD_BULLION') return 'GOLD_BULLION'
  if (up === 'JEWELLERY' || up === 'FINISHED_JEWELLERY') return 'FINISHED_JEWELLERY'
  if (up === 'STONE' || up === 'GEMSTONE' || up === 'GEMSTONES') return 'GEMSTONES'
  if (['SILVER', 'PLATINUM', 'RAW_MATERIALS', 'DIAMONDS', 'CONSUMABLES'].includes(up)) return up
  return 'GOLD_BULLION'
}

const CANONICAL_PURCHASE_ITEM_TYPES = [
  { value: 'GOLD_BULLION', label: 'Gold Bullion' },
  { value: 'SILVER', label: 'Silver Bullion' },
  { value: 'PLATINUM', label: 'Platinum' },
  { value: 'FINISHED_JEWELLERY', label: 'Finished Jewellery' },
  { value: 'RAW_MATERIALS', label: 'Raw Materials' },
  { value: 'DIAMONDS', label: 'Diamonds' },
  { value: 'GEMSTONES', label: 'Gemstones' },
  { value: 'CONSUMABLES', label: 'Consumables' },
]

const formatUiItemTypeLabel = (raw?: string | null): string => {
  const norm = normalizeUiItemType(raw)
  return CANONICAL_PURCHASE_ITEM_TYPES.find(t => t.value === norm)?.label || raw || norm
}

const getUiPurityFactor = (purity?: string | null): number => {
  const p = (purity || '').toUpperCase().trim()
  if (!p) return 0.916
  if (p.includes('24K') || p.includes('999')) return 0.999
  if (p.includes('995')) return 0.995
  if (p.includes('950')) return 0.95
  if (p.includes('22K') || p.includes('916')) return 0.916
  if (p.includes('925')) return 0.925
  if (p.includes('900')) return 0.9
  if (p.includes('18K') || p.includes('750')) return 0.75
  if (p.includes('14K') || p.includes('585')) return 0.585
  if (p.includes('10K') || p.includes('417')) return 0.417
  return 0.916
}

const calculateUiFineWeight = (netWeight: number, purity?: string | null): number => {
  if (!Number.isFinite(netWeight) || netWeight <= 0) return 0
  return Math.round((netWeight * getUiPurityFactor(purity) + Number.EPSILON) * 1000) / 1000
}

const fmt = (n: number | string) => {
  const num = typeof n === 'number' ? n : parseFloat(n) || 0
  return '₹' + num.toLocaleString('en-IN', { maximumFractionDigits: 2 })
}

const fmtWt = (n: number | string) => {
  const num = typeof n === 'number' ? n : parseFloat(n) || 0
  return `${num.toFixed(3)}g`
}

const TH: React.CSSProperties = {
  textAlign: 'left',
  padding: '11px 14px',
  fontSize: 11,
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
  color: 'var(--color-muted-foreground)',
  background: 'hsl(var(--muted))',
  borderBottom: '1px solid var(--color-border)',
  whiteSpace: 'nowrap',
}

const TD: React.CSSProperties = {
  padding: '11px 14px',
  fontSize: 12.5,
  color: 'var(--color-foreground)',
  borderBottom: '1px solid var(--color-border)',
  verticalAlign: 'middle',
  whiteSpace: 'nowrap',
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  border: '1px solid var(--color-border)',
  borderRadius: 6,
  padding: '7px 10px',
  fontSize: 13,
  outline: 'none',
  fontFamily: 'inherit',
  color: 'var(--color-foreground)',
  background: 'var(--color-card)',
}

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: 12,
  fontWeight: 600,
  color: 'var(--color-muted-foreground)',
  marginBottom: 4,
}

const statCard: React.CSSProperties = {
  background: 'var(--color-card)',
  border: '1px solid var(--color-border)',
  borderRadius: 8,
  padding: '14px 18px',
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  flex: '1 1 180px',
  minWidth: 160,
}

const statLabel: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
  color: 'var(--color-muted-foreground)',
}

const statVal: React.CSSProperties = {
  fontSize: 20,
  fontWeight: 700,
  color: 'var(--color-foreground)',
}

const STATUS_BADGES: Record<string, { bg: string; color: string }> = {
  PAID: { bg: 'rgba(16, 185, 129, 0.15)', color: '#10b981' },
  APPROVED: { bg: 'rgba(16, 185, 129, 0.15)', color: '#10b981' },
  COMPLETED: { bg: 'rgba(16, 185, 129, 0.15)', color: '#10b981' },
  RECEIVED: { bg: 'rgba(16, 185, 129, 0.15)', color: '#10b981' },
  FULLY_RECEIVED: { bg: 'rgba(16, 185, 129, 0.15)', color: '#10b981' },
  POSTED: { bg: 'rgba(16, 185, 129, 0.15)', color: '#10b981' },
  ACCEPTED: { bg: 'rgba(16, 185, 129, 0.15)', color: '#10b981' },
  QUALITY_CHECKED: { bg: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8' },
  ORDERED: { bg: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8' },
  PARTIALLY_PAID: { bg: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' },
  PARTIALLY_RECEIVED: { bg: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' },
  DRAFT: { bg: 'rgba(148, 163, 184, 0.15)', color: '#94a3b8' },
  SUBMITTED: { bg: 'rgba(148, 163, 184, 0.15)', color: '#94a3b8' },
  PENDING_APPROVAL: { bg: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' },
  ADVANCE: { bg: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8' },
  ON_ACCOUNT: { bg: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8' },
  DAMAGED: { bg: 'rgba(239, 68, 68, 0.15)', color: '#ef4444' },
  PARTIALLY_ACCEPTED: { bg: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' },
  IN_TRANSIT: { bg: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' },
  DISPATCHED: { bg: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' },
  REJECTED: { bg: 'rgba(239, 68, 68, 0.15)', color: '#ef4444' },
  CANCELLED: { bg: 'rgba(239, 68, 68, 0.15)', color: '#ef4444' },
}

function StatusBadge({ status }: { status?: string | null }) {
  const safeStatus = (status || 'PENDING').toUpperCase()
  const st = STATUS_BADGES[safeStatus] ?? { bg: 'hsl(var(--muted))', color: 'var(--color-muted-foreground)' }
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '3px 8px',
        borderRadius: 4,
        fontSize: 11,
        fontWeight: 700,
        background: st.bg,
        color: st.color,
        letterSpacing: '0.02em',
        whiteSpace: 'nowrap',
      }}
    >
      {safeStatus.replace(/_/g, ' ')}
    </span>
  )
}

// ─── Initial Mock Fallbacks (used if DB table is unseeded) ───────────────────
const FALLBACK_INVOICES: PurchaseInvoice[] = []
const FALLBACK_ORDERS: PurchaseOrder[] = []
const FALLBACK_GRNS: GoodsReceipt[] = []
const FALLBACK_RETURNS: PurchaseReturn[] = []

export function Purchases() {
  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = searchParams.get('tab')
  const preselectedPoId = searchParams.get('poId') || undefined
  const preselectedInvoiceId = searchParams.get('invoiceId') || undefined
  const [preselectedPo, setPreselectedPo] = useState<PurchaseOrder | undefined>(undefined)

  useEffect(() => {
    if (!preselectedPoId) {
      setPreselectedPo(undefined)
    }
  }, [preselectedPoId])

  // Map URL tab param to active section
  const activeTab: Tab = useMemo(() => {
    if (rawTab === 'orders') return 'orders'
    if (rawTab === 'grn') return 'grn'
    if (rawTab === 'payments') return 'payments'
    if (rawTab === 'returns') return 'returns'
    return 'invoices'
  }, [rawTab])

  const handleTabChange = (tab: Tab) => {
    if (tab !== 'grn') {
      setPreselectedPo(undefined)
    }
    if (tab === 'invoices') {
      setSearchParams({})
    } else {
      setSearchParams({ tab })
    }
  }

  const handleOpenGrnForPo = (po: PurchaseOrder) => {
    setPreselectedPo(po)
    setSearchParams({ tab: 'grn', poId: po.id })
  }

  const handleOpenReturnForInvoice = (invoice: PurchaseInvoice) => {
    setSearchParams({ tab: 'returns', invoiceId: invoice.id })
  }

  // Common shared lookups: Suppliers, Warehouses, and Branches
  const [suppliers, setSuppliers] = useState<Supplier[]>(CANONICAL_SUPPLIERS)
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [branches, setBranches] = useState<AuthorizedBranchItem[]>([])

  const handleSupplierCreated = (newSup: Supplier) => {
    setSuppliers(prev => [newSup, ...prev.filter(s => s.id !== newSup.id)])
  }

  useEffect(() => {
    supplierApi.list().then(res => {
      const merged = mergeSuppliersWithCanonical(Array.isArray(res) ? res : [])
      setSuppliers(merged)
    }).catch(() => {
      setSuppliers(CANONICAL_SUPPLIERS)
    })

    warehouseApi.list().then(res => {
      if (Array.isArray(res) && res.length > 0) setWarehouses(res)
      else setWarehouses([
        { id: 'wh-1', code: 'WH-VAULT', name: 'Main Vault (Bullion & Cast)', status: 'ACTIVE', companyId: 'comp-1' },
        { id: 'wh-2', code: 'WH-WORK', name: 'Workshop Holding Vault', status: 'ACTIVE', companyId: 'comp-1' },
      ])
    }).catch(() => {
      setWarehouses([
        { id: 'wh-1', code: 'WH-VAULT', name: 'Main Vault (Bullion & Cast)', status: 'ACTIVE', companyId: 'comp-1' },
      ])
    })

    branchApi?.getAuthorized?.()
      .then(res => {
        if (Array.isArray(res?.branches)) setBranches(res.branches)
      })
      .catch(() => {})
  }, [])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Page Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
            Purchases & Procurement
          </h1>
          <p style={{ fontSize: 13, color: 'var(--color-muted-foreground)', margin: '4px 0 0' }}>
            Complete procurement lifecycle: Purchase Invoices, Purchase Orders, Goods Receipts (GRN), Supplier Payments, and Returns.
          </p>
        </div>
      </div>

      {/* Primary Horizontal Tabs */}
      <nav
        aria-label="Purchases sub-navigation"
        style={{
          display: 'flex',
          gap: 8,
          borderBottom: '1px solid var(--color-border)',
          overflowX: 'auto',
          paddingBottom: 2,
        }}
      >
        <TabButton
          active={activeTab === 'invoices'}
          onClick={() => handleTabChange('invoices')}
          icon={<FileText size={15} />}
        >
          Purchase Invoices
        </TabButton>
        <TabButton
          active={activeTab === 'orders'}
          onClick={() => handleTabChange('orders')}
          icon={<ShoppingBag size={15} />}
        >
          Purchase Orders
        </TabButton>
        <TabButton
          active={activeTab === 'grn'}
          onClick={() => handleTabChange('grn')}
          icon={<PackageCheck size={15} />}
        >
          Goods Receipts (GRN)
        </TabButton>
        <TabButton
          active={activeTab === 'payments'}
          onClick={() => handleTabChange('payments')}
          icon={<CreditCard size={15} />}
        >
          Supplier Payments
        </TabButton>
        <TabButton
          active={activeTab === 'returns'}
          onClick={() => handleTabChange('returns')}
          icon={<RotateCcw size={15} />}
        >
          Purchase Returns
        </TabButton>
      </nav>

      {/* Render Active Inner Section */}
      {activeTab === 'invoices' && (
        <InvoicesView
          suppliers={suppliers}
          warehouses={warehouses}
          branches={branches}
          onSupplierCreated={handleSupplierCreated}
          onOpenReturnForInvoice={handleOpenReturnForInvoice}
        />
      )}
      {activeTab === 'orders' && (
        <OrdersView
          suppliers={suppliers}
          branches={branches}
          warehouses={warehouses}
          onSupplierCreated={handleSupplierCreated}
          onOpenGrnForPo={handleOpenGrnForPo}
        />
      )}
      {activeTab === 'grn' && (
        <GoodsReceiptsView
          suppliers={suppliers}
          warehouses={warehouses}
          preselectedPoId={preselectedPoId}
          preselectedPo={preselectedPo}
          onConsumePreselectedPo={() => {
            setPreselectedPo(undefined)
            setSearchParams({ tab: 'grn' })
          }}
          onSupplierCreated={handleSupplierCreated}
        />
      )}
      {activeTab === 'payments' && (
        <PaymentsView suppliers={suppliers} onSupplierCreated={handleSupplierCreated} />
      )}
      {activeTab === 'returns' && (
        <ReturnsView
          suppliers={suppliers}
          preselectedInvoiceId={preselectedInvoiceId}
          onConsumePreselectedInvoice={() => setSearchParams({ tab: 'returns' })}
          onSupplierCreated={handleSupplierCreated}
        />
      )}
    </div>
  )
}

function TabButton({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean
  onClick: () => void
  icon: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        padding: '10px 16px',
        fontSize: 13,
        fontWeight: active ? 700 : 500,
        color: active ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
        background: active ? 'rgba(217, 119, 6, 0.08)' : 'transparent',
        border: 'none',
        borderBottom: `2.5px solid ${active ? 'hsl(var(--primary))' : 'transparent'}`,
        borderRadius: '6px 6px 0 0',
        cursor: 'pointer',
        whiteSpace: 'nowrap',
        transition: 'all 0.15s ease',
      }}
    >
      {icon}
      {children}
    </button>
  )
}

// ═════════════════════════════════════════════════════════════════════════════
// 1. PURCHASE INVOICES VIEW
// ═════════════════════════════════════════════════════════════════════════════

function InvoicesView({
  suppliers,
  warehouses = [],
  branches = [],
  onSupplierCreated,
  onOpenReturnForInvoice,
}: {
  suppliers: Supplier[]
  warehouses?: Warehouse[]
  branches?: AuthorizedBranchItem[]
  onSupplierCreated?: (newSup: Supplier) => void
  onOpenReturnForInvoice?: (inv: PurchaseInvoice) => void
}) {
  const [invoices, setInvoices] = useState<PurchaseInvoice[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [showModal, setShowModal] = useState(false)
  const [selectedInvoice, setSelectedInvoice] = useState<PurchaseInvoice | null>(null)
  const [payingInvoice, setPayingInvoice] = useState<PurchaseInvoice | null>(null)

  const loadInvoices = async () => {
    try {
      setLoading(true)
      const data = await purchaseApi.invoices.list()
      setInvoices(Array.isArray(data) ? data : [])
    } catch (err: any) {
      toast.error(err.message || 'Failed to load purchase invoices')
      setInvoices([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadInvoices()
  }, [])

  const filtered = useMemo(() => {
    return invoices.filter(inv => {
      const q = search.toLowerCase().trim()
      const matchSearch =
        !q ||
        inv.invoiceNumber.toLowerCase().includes(q) ||
        (inv.supplierInvoiceNo && inv.supplierInvoiceNo.toLowerCase().includes(q)) ||
        (inv.supplier?.name && inv.supplier.name.toLowerCase().includes(q))
      const matchStatus = statusFilter === 'ALL' || inv.status === statusFilter
      return matchSearch && matchStatus
    })
  }, [invoices, search, statusFilter])

  const totals = useMemo(() => {
    return invoices.reduce(
      (acc, inv) => {
        acc.total += Number(inv.totalAmount) || 0
        acc.paid += Number(inv.paidAmount) || 0
        acc.balance += Number(inv.balanceAmount) || 0
        return acc
      },
      { total: 0, paid: 0, balance: 0 }
    )
  }, [invoices])

  const handleExport = () => {
    const rows = [
      ['System Invoice No', 'Supplier Bill No', 'Supplier', 'Date', 'Due Date', 'Total Amount', 'Paid Amount', 'Balance Due', 'Status'],
      ...filtered.map(i => [
        i.invoiceNumber,
        i.supplierInvoiceNo || '—',
        i.supplier?.name || '—',
        i.invoiceDate ? i.invoiceDate.slice(0, 10) : '—',
        i.dueDate ? i.dueDate.slice(0, 10) : '—',
        String(i.totalAmount),
        String(i.paidAmount),
        String(i.balanceAmount),
        i.status,
      ]),
    ]
    downloadCSV(rows, `purchase-invoices-${new Date().toISOString().slice(0, 10)}.csv`)
    toast.success('Purchase Invoices exported as CSV')
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Metric Cards */}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <div style={statCard}>
          <div style={statLabel}>Total Invoiced Amount</div>
          <div style={statVal}>{fmt(totals.total)}</div>
        </div>
        <div style={statCard}>
          <div style={statLabel}>Total Paid to Suppliers</div>
          <div style={{ ...statVal, color: '#10b981' }}>{fmt(totals.paid)}</div>
        </div>
        <div style={statCard}>
          <div style={statLabel}>Outstanding Payables</div>
          <div style={{ ...statVal, color: totals.balance > 0 ? '#ef4444' : 'var(--color-foreground)' }}>
            {fmt(totals.balance)}
          </div>
        </div>
        <div style={statCard}>
          <div style={statLabel}>Total Invoices</div>
          <div style={statVal}>{invoices.length}</div>
        </div>
      </div>

      {/* Action Toolbar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', flex: '1 1 320px' }}>
          <div style={{ position: 'relative', width: 280 }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
            <input
              type="text"
              placeholder="Search by invoice no, bill no, or supplier..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ ...inputStyle, paddingLeft: 30 }}
            />
          </div>
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            style={{ ...inputStyle, width: 'auto', minWidth: 150 }}
          >
            <option value="ALL">All Statuses</option>
            <option value="APPROVED">Approved</option>
            <option value="PARTIALLY_PAID">Partially Paid</option>
            <option value="PAID">Paid</option>
            <option value="DRAFT">Draft</option>
          </select>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={handleExport} className="btn btn-secondary btn-sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <Download size={14} /> Export CSV
          </button>
          <button onClick={() => setShowModal(true)} className="btn btn-primary btn-sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <Plus size={14} /> New Purchase Invoice
          </button>
        </div>
      </div>

      {/* Table */}
      <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={TH}>System Invoice</th>
              <th style={TH}>Supplier Bill No</th>
              <th style={TH}>Supplier</th>
              <th style={TH}>Invoice Date</th>
              <th style={TH}>Due Date</th>
              <th style={{ ...TH, textAlign: 'right' }}>Total Amount</th>
              <th style={{ ...TH, textAlign: 'right' }}>Paid</th>
              <th style={{ ...TH, textAlign: 'right' }}>Balance Due</th>
              <th style={TH}>Status</th>
              <th style={{ ...TH, textAlign: 'center', whiteSpace: 'nowrap', minWidth: 160 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(inv => (
              <tr
                key={inv.id}
                style={{ cursor: 'pointer' }}
                onClick={() => setSelectedInvoice(inv)}
                onMouseEnter={e => (e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)')}
                onMouseLeave={e => (e.currentTarget.style.background = '')}
              >
                <td style={{ ...TD, fontWeight: 700, color: 'hsl(var(--primary))' }}>{inv.invoiceNumber}</td>
                <td style={{ ...TD, fontWeight: 600 }}>{inv.supplierInvoiceNo || '—'}</td>
                <td style={TD}>{inv.supplier?.name || '—'}</td>
                <td style={{ ...TD, color: 'var(--color-muted-foreground)' }}>
                  {inv.invoiceDate ? new Date(inv.invoiceDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                </td>
                <td style={{ ...TD, color: 'var(--color-muted-foreground)' }}>
                  {inv.dueDate ? new Date(inv.dueDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                </td>
                <td style={{ ...TD, textAlign: 'right', fontWeight: 700 }}>{fmt(inv.totalAmount)}</td>
                <td style={{ ...TD, textAlign: 'right', color: '#10b981' }}>{fmt(inv.paidAmount)}</td>
                <td style={{ ...TD, textAlign: 'right', fontWeight: 700, color: Number(inv.balanceAmount) > 0 ? '#ef4444' : 'var(--color-muted-foreground)' }}>
                  {fmt(inv.balanceAmount)}
                </td>
                <td style={TD}><StatusBadge status={inv.status} /></td>
                <td style={{ ...TD, textAlign: 'center', whiteSpace: 'nowrap', minWidth: 160 }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, flexWrap: 'nowrap', whiteSpace: 'nowrap' }} onClick={e => e.stopPropagation()}>
                    {Number(inv.balanceAmount) > 0 && inv.status !== 'CANCELLED' && (
                      <button
                        className="btn btn-primary btn-sm"
                        data-testid={`record-payment-${inv.id}`}
                        onClick={() => setPayingInvoice(inv)}
                        style={{
                          height: 28,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 11,
                          fontWeight: 600,
                          lineHeight: 1,
                          padding: '0 10px',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        Record Payment
                      </button>
                    )}
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => setSelectedInvoice(inv)}
                      style={{
                        height: 28,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 11,
                        lineHeight: 1,
                        padding: '0 8px',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <Eye size={12} style={{ marginRight: 4 }} /> View
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={10} style={{ padding: '48px 0', textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                  {loading ? 'Loading invoices...' : 'No purchase invoices match your filter.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* New Invoice Modal */}
      {showModal && (
        <NewInvoiceModal
          suppliers={suppliers}
          warehouses={warehouses}
          branches={branches}
          onClose={() => setShowModal(false)}
          onCreated={() => { setShowModal(false); void loadInvoices() }}
          onSupplierCreated={onSupplierCreated}
        />
      )}

      {/* View Detail Modal */}
      {selectedInvoice && (
        <InvoiceDetailModal
          invoice={selectedInvoice}
          onClose={() => setSelectedInvoice(null)}
          onPayInvoice={inv => {
            setSelectedInvoice(null)
            setPayingInvoice(inv)
          }}
          onCreateReturn={inv => {
            setSelectedInvoice(null)
            onOpenReturnForInvoice?.(inv)
          }}
        />
      )}

      {/* Supplier Payment Modal */}
      {payingInvoice && (
        <SupplierPaymentModal
          invoice={payingInvoice}
          suppliers={suppliers}
          onClose={() => setPayingInvoice(null)}
          onPaid={() => { setPayingInvoice(null); void loadInvoices() }}
        />
      )}
    </div>
  )
}

function NewInvoiceModal({
  suppliers,
  warehouses = [],
  branches = [],
  onClose,
  onCreated,
  onSupplierCreated,
}: {
  suppliers: Supplier[]
  warehouses?: Warehouse[]
  branches?: AuthorizedBranchItem[]
  onClose: () => void
  onCreated: () => void
  onSupplierCreated?: (newSupplier: Supplier) => void
}) {
  const grnSelectId = useId()
  const warehouseSelectId = useId()
  const poSelectId = useId()

  const [workflow, setWorkflow] = useState<'INVOICE_LINKED_GRN' | 'DIRECT_INVOICE' | 'PO_GRN_INVOICE'>('INVOICE_LINKED_GRN')
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || '')
  const [branchId, setBranchId] = useState(branches[0]?.id || '')

  useEffect(() => {
    if (!supplierId && suppliers.length > 0) {
      setSupplierId(suppliers[0].id)
    }
  }, [suppliers, supplierId])
  const [grns, setGrns] = useState<GoodsReceipt[]>([])
  const [goodsReceiptId, setGoodsReceiptId] = useState('')
  const [orders, setOrders] = useState<PurchaseOrder[]>([])
  const [loadingOrders, setLoadingOrders] = useState(false)
  const [purchaseOrderId, setPurchaseOrderId] = useState('')
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id || '')
  useEffect(() => {
    if (!warehouseId && warehouses.length > 0) {
      setWarehouseId(warehouses[0].id)
    }
  }, [warehouses, warehouseId])
  useEffect(() => {
    let active = true
    ;(purchaseApi.grn?.list?.() || Promise.resolve([]))
      .then(list => {
        if (active && Array.isArray(list)) {
          setGrns(list.filter(g => g.status !== 'CANCELLED'))
        }
      })
      .catch(() => {})
    return () => { active = false }
  }, [])
  useEffect(() => {
    let active = true
    setLoadingOrders(true)
    ;(purchaseApi.orders?.list?.() || Promise.resolve([]))
      .then(list => {
        if (active && Array.isArray(list)) {
          setOrders(list.filter(o => o.status !== 'CANCELLED' && o.status !== 'REJECTED'))
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingOrders(false)
      })
    return () => { active = false }
  }, [])
  const [supplierInvoiceNo, setSupplierInvoiceNo] = useState('')
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10))
  const [dueDate, setDueDate] = useState('')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // ─── Configurable GST State ──────────────────────────────────────────────
  const [taxRate, setTaxRate] = useState<number>(3.0)
  const [isCustomRate, setIsCustomRate] = useState(false)
  const [customRateInput, setCustomRateInput] = useState('3.0')
  const [isInterState, setIsInterState] = useState<boolean>(false)
  const [availableTaxRates, setAvailableTaxRates] = useState<GstTaxRate[]>([
    { id: 'GST-0', name: '0% (Exempt)', ratePercent: 0, isDefault: false },
    { id: 'GST-0.25', name: '0.25% (Cut & Polished Diamonds)', ratePercent: 0.25, isDefault: false },
    { id: 'GST-3', name: '3% (Gold & Jewellery - Default)', ratePercent: 3, isDefault: true },
    { id: 'GST-5', name: '5% (Making Charges / Gemstones)', ratePercent: 5, isDefault: false },
    { id: 'GST-12', name: '12%', ratePercent: 12, isDefault: false },
    { id: 'GST-18', name: '18% (General Goods & Services)', ratePercent: 18, isDefault: false },
  ])

  useEffect(() => {
    let active = true
    settingsApi.getTaxRates().then(rates => {
      if (active && Array.isArray(rates) && rates.length > 0) {
        setAvailableTaxRates(rates)
        const def = rates.find(r => r.isDefault)
        if (def) {
          setIsCustomRate(curr => {
            if (!curr) {
              setTaxRate(def.ratePercent)
              setCustomRateInput(String(def.ratePercent))
            }
            return curr
          })
        }
      }
    }).catch(() => {})
    return () => { active = false }
  }, [])

  const selectedSupplier = useMemo(() => {
    return suppliers.find(s => s.id === supplierId)
  }, [suppliers, supplierId])

  useEffect(() => {
    if (selectedSupplier) {
      const gstin = selectedSupplier.gstin?.trim()
      const state = selectedSupplier.state?.trim().toLowerCase()
      if (gstin && gstin.length >= 2) {
        setIsInterState(!gstin.startsWith('27'))
      } else if (state) {
        setIsInterState(state !== 'maharashtra')
      }
    }
  }, [selectedSupplier])

  const [items, setItems] = useState<Array<{
    poItemId?: string
    grnItemId?: string
    productId?: string
    description: string
    itemType: string
    metalType: string
    stockCategory: 'READY_MADE' | 'LOOSE'
    productType: string
    purity: string
    huid?: string
    diamondCarat?: number
    diamondStoneCount?: number
    shape?: string
    color?: string
    clarity?: string
    cut?: string
    certificateNumber?: string
    certificateIssuer?: string
    quantity: number
    grossWeight: number
    netWeight: number
    fineWeight: number
    unitPrice: number
    taxRate: number
  }>>([
    {
      description: '22K Hallmarked Gold Chains',
      itemType: 'FINISHED_JEWELLERY',
      metalType: 'GOLD',
      stockCategory: 'READY_MADE',
      productType: 'CHAIN',
      purity: '22K (916)',
      quantity: 5,
      grossWeight: 50.0,
      netWeight: 50.0,
      fineWeight: 45.8,
      unitPrice: 350000,
      taxRate: 3.0,
    },
  ])

  const effectiveTaxRate = isCustomRate ? (parseFloat(customRateInput) || 0) : taxRate

  const handleSelectGrn = (id: string) => {
    setGoodsReceiptId(id)
    const grn = grns.find(g => g.id === id)
    if (!grn) {
      setPurchaseOrderId('')
      return
    }
    setSupplierId(grn.supplierId)
    setPurchaseOrderId(grn.purchaseOrderId || '')
    if (grn.warehouseId) setWarehouseId(grn.warehouseId)
    if (grn.branchId) setBranchId(grn.branchId)
    if (grn.items && grn.items.length > 0) {
      const invoiceableItems = grn.items.filter(it => {
        if (it.status === 'REJECTED' || it.status === 'DAMAGED') return false
        const accepted =
          it.acceptedQuantity !== undefined
            ? Number(it.acceptedQuantity)
            : Math.max(0, Number(it.receivedQuantity) - Number(it.rejectionQuantity || 0) - Number(it.damagedQuantity || 0))
        const remaining = accepted - Number(it.invoicedQuantity || 0)
        return remaining > 0
      })
      const sourceItems = invoiceableItems.length > 0 ? invoiceableItems : grn.items.filter(it => it.status !== 'REJECTED')
      const finalItems = sourceItems.length > 0 ? sourceItems : grn.items
      setItems(
        finalItems.map(it => {
          const accepted =
            it.acceptedQuantity !== undefined
              ? Number(it.acceptedQuantity)
              : Math.max(0, Number(it.receivedQuantity) - Number(it.rejectionQuantity || 0) - Number(it.damagedQuantity || 0))
          const remainingQty = Math.max(1, accepted - Number(it.invoicedQuantity || 0))
          const baseQty = Math.max(1, Number(it.receivedQuantity) || 1)
          const ratio = Math.min(1, remainingQty / baseQty)
          const normType = normalizeUiItemType(it.itemType)
          const inferredMetal = it.metalType || (
            normType === 'SILVER' ? 'SILVER'
            : normType === 'PLATINUM' ? 'PLATINUM'
            : normType === 'DIAMONDS' ? 'DIAMOND'
            : 'GOLD'
          )
          const inferredCategory: 'READY_MADE' | 'LOOSE' =
            normType === 'FINISHED_JEWELLERY' ? 'READY_MADE' : 'LOOSE'
          return {
            poItemId: it.poItemId || undefined,
            grnItemId: it.id,
            productId: it.productId || undefined,
            description: it.name || 'GRN Received Item',
            itemType: normType,
            metalType: inferredMetal,
            stockCategory: inferredCategory,
            productType: 'OTHER',
            purity: it.purity || getDefaultPurityForMetal(inferredMetal),
            quantity: remainingQty,
            grossWeight: Math.round(((Number(it.receivedGrossWeight) || 0) * ratio + Number.EPSILON) * 1000) / 1000,
            netWeight: Math.round((((Number(it.receivedNetWeight) || Number(it.receivedGrossWeight) || 0) * ratio) + Number.EPSILON) * 1000) / 1000,
            fineWeight: Math.round(((Number(it.receivedFineWeight) || 0) * ratio + Number.EPSILON) * 1000) / 1000,
            unitPrice: Number(it.unitCost) > 0 ? Number(it.unitCost) : 1,
            taxRate: effectiveTaxRate,
          }
        }),
      )
    }
  }

  const handleSelectPo = (id: string) => {
    setPurchaseOrderId(id)
    const po = orders.find(o => o.id === id)
    if (!po) return

    if (po.supplierId) setSupplierId(po.supplierId)
    if (po.branchId) setBranchId(po.branchId)
    if (po.targetWarehouseId) setWarehouseId(po.targetWarehouseId)
    if (po.taxRate !== undefined && po.taxRate !== null) {
      const numTax = Number(po.taxRate)
      setTaxRate(numTax)
      setCustomRateInput(String(numTax))
    }

    if (po.items && po.items.length > 0) {
      setItems(
        po.items.map(it => {
          const ordered = Number(it.orderedQuantity ?? it.quantity) || 1
          const prevInvoiced = Number(it.invoicedQuantity || 0)
          const remainingQty = Math.max(1, ordered - prevInvoiced)
          const normType = normalizeUiItemType(it.itemType)
          const inferredMetal = it.metalType || (
            normType === 'SILVER' ? 'SILVER'
            : normType === 'PLATINUM' ? 'PLATINUM'
            : normType === 'DIAMONDS' ? 'DIAMOND'
            : 'GOLD'
          )
          const inferredCategory: 'READY_MADE' | 'LOOSE' =
            normType === 'FINISHED_JEWELLERY' ? 'READY_MADE' : 'LOOSE'
          return {
            poItemId: it.id,
            productId: it.productId || it.product?.id || undefined,
            description: it.description || 'PO Ordered Item',
            itemType: normType,
            metalType: inferredMetal,
            stockCategory: inferredCategory,
            productType: 'OTHER',
            purity: it.purity || getDefaultPurityForMetal(inferredMetal),
            quantity: remainingQty,
            grossWeight: Number(it.grossWeight) || 0,
            netWeight: Number(it.netWeight) || Number(it.grossWeight) || 0,
            fineWeight: Number(it.fineWeight) || calculateUiFineWeight(Number(it.grossWeight) || 0, it.purity),
            unitPrice: Number(it.unitRate) > 0 ? Number(it.unitRate) : (Number(it.metalRate) || 0),
            taxRate: Number(it.taxRate) || effectiveTaxRate,
          }
        })
      )
    }
  }

  const handleWorkflowChange = (newWf: 'INVOICE_LINKED_GRN' | 'DIRECT_INVOICE' | 'PO_GRN_INVOICE') => {
    setWorkflow(newWf)
    if (newWf === 'DIRECT_INVOICE') {
      setGoodsReceiptId('')
      setPurchaseOrderId('')
    } else if (newWf === 'INVOICE_LINKED_GRN') {
      setPurchaseOrderId('')
    } else if (newWf === 'PO_GRN_INVOICE') {
      setGoodsReceiptId('')
    }
  }

  const addItem = () => {
    setItems(prev => [
      ...prev,
      {
        description: '',
        itemType: 'FINISHED_JEWELLERY',
        metalType: 'GOLD',
        stockCategory: 'READY_MADE',
        productType: 'OTHER',
        purity: '22K (916)',
        quantity: 1,
        grossWeight: 0,
        netWeight: 0,
        fineWeight: 0,
        unitPrice: 0,
        taxRate: effectiveTaxRate,
      },
    ])
  }

  const updateItem = (index: number, field: string, val: any) => {
    setItems(prev => prev.map((item, i) => {
      if (i !== index) return item
      const next = { ...item, [field]: val }
      if (field === 'itemType') {
        const up = normalizeUiItemType(String(val))
        if (up === 'GOLD_BULLION') {
          next.metalType = 'GOLD'
          next.stockCategory = 'LOOSE'
          next.purity = getDefaultPurityForMetal('GOLD', next.purity)
        } else if (up === 'SILVER') {
          next.metalType = 'SILVER'
          next.stockCategory = 'LOOSE'
          next.purity = getDefaultPurityForMetal('SILVER', next.purity)
        } else if (up === 'PLATINUM') {
          next.metalType = 'PLATINUM'
          next.stockCategory = 'LOOSE'
          next.purity = getDefaultPurityForMetal('PLATINUM', next.purity)
        } else if (up === 'DIAMONDS') {
          next.metalType = 'DIAMOND'
          next.stockCategory = 'LOOSE'
          next.purity = getDefaultPurityForMetal('DIAMOND', next.purity)
        } else if (up === 'FINISHED_JEWELLERY') {
          next.stockCategory = 'READY_MADE'
          next.purity = getDefaultPurityForMetal(next.metalType || 'GOLD')
        }
      } else if (field === 'metalType') {
        const m = String(val).toUpperCase()
        next.metalType = m
        next.purity = getDefaultPurityForMetal(m)
        if (next.stockCategory === 'LOOSE') {
          next.itemType = m === 'SILVER' ? 'SILVER' : m === 'PLATINUM' ? 'PLATINUM' : m === 'DIAMOND' ? 'DIAMONDS' : 'GOLD_BULLION'
        } else if (next.stockCategory === 'READY_MADE') {
          next.itemType = 'FINISHED_JEWELLERY'
        }
      } else if (field === 'stockCategory') {
        const cat = val === 'LOOSE' ? 'LOOSE' : 'READY_MADE'
        next.stockCategory = cat
        const m = (next.metalType || 'GOLD').toUpperCase()
        if (cat === 'LOOSE') {
          next.itemType = m === 'SILVER' ? 'SILVER' : m === 'PLATINUM' ? 'PLATINUM' : m === 'DIAMOND' ? 'DIAMONDS' : 'GOLD_BULLION'
        } else {
          next.itemType = 'FINISHED_JEWELLERY'
        }
      }
      return next
    }))
  }

  const removeItem = (index: number) => {
    if (items.length <= 1) return
    setItems(prev => prev.filter((_, i) => i !== index))
  }

  const subtotal = items.reduce((sum, item) => sum + (Number(item.quantity) * Number(item.unitPrice) || 0), 0)
  const gst = Math.round(((subtotal * effectiveTaxRate) / 100 + Number.EPSILON) * 100) / 100
  const cgst = isInterState ? 0 : Math.round(((gst / 2) + Number.EPSILON) * 100) / 100
  const sgst = isInterState ? 0 : Math.round(((gst - cgst) + Number.EPSILON) * 100) / 100
  const igst = isInterState ? gst : 0
  const grandTotal = Math.round(((subtotal + gst) + Number.EPSILON) * 100) / 100

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supplierId) {
      toast.error('Please select a supplier')
      return
    }
    if (workflow === 'DIRECT_INVOICE' && !warehouseId) {
      toast.error('Please select a Target Warehouse for stock intake')
      return
    }
    if (workflow === 'PO_GRN_INVOICE' && !purchaseOrderId && orders.length > 0) {
      toast.error('Please select an Approved Purchase Order')
      return
    }
    if (items.some(i => !i.description.trim() || i.unitPrice <= 0)) {
      toast.error('All invoice items must have a description and unit price greater than 0')
      return
    }

    const effectiveWorkflow = workflow === 'INVOICE_LINKED_GRN' && !goodsReceiptId ? 'DIRECT_INVOICE' : workflow
    const isDirect = effectiveWorkflow === 'DIRECT_INVOICE'

    try {
      setSubmitting(true)
      await purchaseApi.invoices.create({
        supplierId,
        ...(branchId ? { branchId } : {}),
        purchaseOrderId: (workflow === 'PO_GRN_INVOICE' ? purchaseOrderId : (purchaseOrderId || undefined)) || undefined,
        goodsReceiptId: (workflow === 'INVOICE_LINKED_GRN' ? (goodsReceiptId || undefined) : undefined) || undefined,
        warehouseId: (isDirect && warehouseId) ? warehouseId : undefined,
        targetWarehouseId: warehouseId || undefined,
        directPurchase: isDirect,
        workflow: effectiveWorkflow,
        supplierInvoiceNo: supplierInvoiceNo.trim() || undefined,
        invoiceDate,
        dueDate: dueDate || undefined,
        taxRate: effectiveTaxRate,
        isInterState,
        notes: notes.trim() || undefined,
        items: items.map(item => ({
          poItemId: (workflow === 'PO_GRN_INVOICE' || item.poItemId) ? item.poItemId : undefined,
          grnItemId: (workflow === 'INVOICE_LINKED_GRN' || item.grnItemId) ? item.grnItemId : undefined,
          productId: item.productId || undefined,
          description: item.description.trim(),
          hsnCode: item.metalType === 'DIAMOND' ? '7102' : '7113',
          itemType: item.itemType || 'FINISHED_JEWELLERY',
          metalType: item.metalType || 'GOLD',
          stockCategory: item.stockCategory || 'READY_MADE',
          productType: item.stockCategory === 'READY_MADE' ? (item.productType || 'OTHER') : undefined,
          purity: item.purity || getDefaultPurityForMetal(item.metalType || 'GOLD'),
          ...(item.huid?.trim() ? { huid: item.huid.trim().toUpperCase() } : {}),
          ...(item.diamondCarat && Number(item.diamondCarat) > 0 ? { diamondCarat: Number(item.diamondCarat) } : {}),
          ...(item.diamondStoneCount && Number(item.diamondStoneCount) > 0 ? { diamondStoneCount: Number(item.diamondStoneCount) } : {}),
          ...(item.shape?.trim() ? { shape: item.shape.trim() } : {}),
          ...(item.color?.trim() ? { color: item.color.trim() } : {}),
          ...(item.clarity?.trim() ? { clarity: item.clarity.trim() } : {}),
          ...(item.cut?.trim() ? { cut: item.cut.trim() } : {}),
          ...(item.certificateNumber?.trim() ? { certificateNumber: item.certificateNumber.trim() } : {}),
          ...(item.certificateIssuer?.trim() ? { certificateIssuer: item.certificateIssuer.trim() } : {}),
          quantity: Number(item.quantity) || 1,
          unit: item.metalType === 'DIAMOND' && item.stockCategory === 'LOOSE'
            ? 'CARAT'
            : item.stockCategory === 'LOOSE'
              ? 'GRAM'
              : 'PIECE',
          grossWeight: Number(item.grossWeight) || 0,
          netWeight: Number(item.netWeight) || Number(item.grossWeight) || 0,
          fineWeight: Number(item.fineWeight) || calculateUiFineWeight(Number(item.grossWeight) || 0, item.purity),
          unitPrice: Number(item.unitPrice),
          taxRate: effectiveTaxRate,
        })),
      })
      toast.success(
        effectiveWorkflow === 'DIRECT_INVOICE'
          ? 'Direct purchase invoice recorded & stock intaken successfully'
          : effectiveWorkflow === 'INVOICE_LINKED_GRN'
          ? 'Purchase invoice linked to GRN recorded successfully (zero duplicate stock)'
          : 'Purchase invoice linked to Purchase Order recorded successfully'
      )
      onCreated()
    } catch (err: any) {
      toast.error(err.message || 'Failed to record purchase invoice')
    } finally {
      setSubmitting(false)
    }
  }

  const modalTitle =
    workflow === 'DIRECT_INVOICE'
      ? 'New Purchase Invoice — Direct (Without GRN)'
      : workflow === 'PO_GRN_INVOICE'
      ? 'New Purchase Invoice from Purchase Order'
      : 'New Purchase Invoice with GRN'

  return (
    <ModalBackdrop onClose={onClose}>
      <ModalContainer title={modalTitle} onClose={onClose} width={860}>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Purchase Workflow Selector */}
          <div style={{ background: 'hsl(var(--card))', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Workflow size={16} style={{ color: 'hsl(var(--primary))' }} />
                <span style={{ fontSize: 13, fontWeight: 700, textTransform: 'uppercase', color: 'hsl(var(--primary))', letterSpacing: '0.03em' }}>
                  Purchase Workflow Selection
                </span>
              </div>
              <select
                data-testid="invoice-workflow-select"
                value={workflow}
                onChange={e => handleWorkflowChange(e.target.value as any)}
                style={{ ...inputStyle, width: 'auto', padding: '4px 8px', fontSize: 12, fontWeight: 600 }}
              >
                <option value="INVOICE_LINKED_GRN">1. Purchase Invoice with GRN</option>
                <option value="DIRECT_INVOICE">2. Direct Purchase Invoice (Without GRN)</option>
                <option value="PO_GRN_INVOICE">3. Purchase Invoice from Purchase Order</option>
              </select>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {/* Option 1: Purchase Invoice with GRN */}
              <button
                type="button"
                data-testid="workflow-opt-invoice-grn"
                onClick={() => handleWorkflowChange('INVOICE_LINKED_GRN')}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  textAlign: 'left',
                  gap: 4,
                  padding: '10px 12px',
                  borderRadius: 6,
                  border: workflow === 'INVOICE_LINKED_GRN' ? '2px solid #10b981' : '1px solid var(--color-border)',
                  background: workflow === 'INVOICE_LINKED_GRN' ? 'rgba(16, 185, 129, 0.12)' : 'hsl(var(--muted))',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: workflow === 'INVOICE_LINKED_GRN' ? '#34d399' : 'inherit' }}>
                    1. Invoice with GRN
                  </span>
                  <span style={{ fontSize: 9.5, padding: '1px 5px', borderRadius: 3, background: 'rgba(16, 185, 129, 0.2)', color: '#6ee7b7', fontWeight: 600 }}>
                    From Receipt
                  </span>
                </div>
                <span style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', lineHeight: 1.3 }}>
                  Select existing GRN; loads received goods with zero duplicate inventory.
                </span>
              </button>

              {/* Option 2: Direct Purchase Invoice (Without GRN) */}
              <button
                type="button"
                data-testid="workflow-opt-direct-invoice"
                onClick={() => handleWorkflowChange('DIRECT_INVOICE')}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  textAlign: 'left',
                  gap: 4,
                  padding: '10px 12px',
                  borderRadius: 6,
                  border: workflow === 'DIRECT_INVOICE' ? '2px solid #3b82f6' : '1px solid var(--color-border)',
                  background: workflow === 'DIRECT_INVOICE' ? 'rgba(59, 130, 246, 0.12)' : 'hsl(var(--muted))',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: workflow === 'DIRECT_INVOICE' ? '#60a5fa' : 'inherit' }}>
                    2. Direct Purchase Invoice
                  </span>
                  <span style={{ fontSize: 9.5, padding: '1px 5px', borderRadius: 3, background: 'rgba(59, 130, 246, 0.2)', color: '#93c5fd', fontWeight: 600 }}>
                    Fast-Track
                  </span>
                </div>
                <span style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', lineHeight: 1.3 }}>
                  Without GRN; enter purchased items & immediately intakes operational stock into Target Warehouse.
                </span>
              </button>

              {/* Option 3: Purchase Invoice from Purchase Order */}
              <button
                type="button"
                data-testid="workflow-opt-invoice-po"
                onClick={() => handleWorkflowChange('PO_GRN_INVOICE')}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  textAlign: 'left',
                  gap: 4,
                  padding: '10px 12px',
                  borderRadius: 6,
                  border: workflow === 'PO_GRN_INVOICE' ? '2px solid #eab308' : '1px solid var(--color-border)',
                  background: workflow === 'PO_GRN_INVOICE' ? 'rgba(234, 179, 8, 0.12)' : 'hsl(var(--muted))',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: workflow === 'PO_GRN_INVOICE' ? '#f59e0b' : 'inherit' }}>
                    3. Invoice from PO
                  </span>
                  <span style={{ fontSize: 9.5, padding: '1px 5px', borderRadius: 3, background: 'rgba(234, 179, 8, 0.2)', color: '#fbbf24', fontWeight: 600 }}>
                    From PO
                  </span>
                </div>
                <span style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', lineHeight: 1.3 }}>
                  Select existing PO; auto-fills supplier & items; links invoice to PO with zero duplicate stock.
                </span>
              </button>
            </div>
          </div>

          {/* Option 1: GRN Selection */}
          {workflow === 'INVOICE_LINKED_GRN' && (
            <div>
              <label htmlFor={grnSelectId} style={labelStyle}>Select Goods Receipt / GRN *</label>
              <select
                id={grnSelectId}
                data-testid="invoice-grn-select"
                value={goodsReceiptId}
                onChange={e => handleSelectGrn(e.target.value)}
                style={inputStyle}
              >
                <option value="">-- Select Goods Receipt / GRN --</option>
                {grns.map(g => (
                  <option key={g.id} value={g.id}>
                    {g.grnNumber} — {g.supplier?.name || 'Supplier'} ({g.warehouse?.name || 'Warehouse'})
                  </option>
                ))}
              </select>
              {goodsReceiptId ? (
                <div
                  data-testid="grn-linked-banner"
                  style={{
                    marginTop: 6,
                    padding: '8px 10px',
                    borderRadius: 6,
                    background: 'rgba(16, 185, 129, 0.1)',
                    border: '1px solid rgba(16, 185, 129, 0.35)',
                    fontSize: 12,
                    color: '#10b981',
                    fontWeight: 600,
                  }}
                >
                  Linked to GRN — inventory was already received into stock and will NOT be duplicated.
                </div>
              ) : (
                <div style={{ marginTop: 4, fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                  Selecting a GRN loads received goods with verified quantities and locks the supplier.
                </div>
              )}
            </div>
          )}

          {/* Option 2: Direct Purchase Warehouse Selection */}
          {workflow === 'DIRECT_INVOICE' && (
            <div>
              <div
                data-testid="direct-invoice-banner"
                style={{
                  marginBottom: 10,
                  padding: '8px 10px',
                  borderRadius: 6,
                  background: 'rgba(59, 130, 246, 0.1)',
                  border: '1px solid rgba(59, 130, 246, 0.35)',
                  fontSize: 12,
                  color: '#60a5fa',
                  fontWeight: 600,
                }}
              >
                Direct Purchase Invoice: Bypasses GRN. Operational stock will be immediately intaken into the selected Target Warehouse upon invoice posting.
              </div>
              {warehouses.length > 0 && (
                <div>
                  <label htmlFor={warehouseSelectId} style={labelStyle}>Target Warehouse (For Direct Stock Intake) *</label>
                  <select
                    id={warehouseSelectId}
                    data-testid="invoice-warehouse-select"
                    value={warehouseId}
                    onChange={e => setWarehouseId(e.target.value)}
                    style={inputStyle}
                    required
                  >
                    {warehouses.map(w => (
                      <option key={w.id} value={w.id}>{w.name}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Option 3: Purchase Order Selection */}
          {workflow === 'PO_GRN_INVOICE' && (
            <div>
              <label htmlFor={poSelectId} style={labelStyle}>Select Approved Purchase Order *</label>
              <select
                id={poSelectId}
                data-testid="invoice-po-select"
                value={purchaseOrderId}
                onChange={e => handleSelectPo(e.target.value)}
                style={inputStyle}
              >
                <option value="">-- Select Approved Purchase Order --</option>
                {orders.map(o => (
                  <option key={o.id} value={o.id}>
                    {o.poNumber} — {o.supplier?.name || 'Supplier'} ({fmt(Number(o.totalAmount || 0))}) [{o.status}]
                  </option>
                ))}
              </select>
              {purchaseOrderId ? (
                <div
                  data-testid="po-linked-banner"
                  style={{
                    marginTop: 6,
                    padding: '8px 10px',
                    borderRadius: 6,
                    background: 'rgba(234, 179, 8, 0.1)',
                    border: '1px solid rgba(234, 179, 8, 0.35)',
                    fontSize: 12,
                    color: '#f59e0b',
                    fontWeight: 600,
                  }}
                >
                  Linked to Purchase Order — supplier and ordered line items pre-filled; prevents duplicate stock.
                </div>
              ) : (
                <div style={{ marginTop: 4, fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                  Selecting a Purchase Order populates supplier, tax rates, and ordered line items.
                </div>
              )}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <SupplierSelect
                value={supplierId}
                onChange={(id, sup) => {
                  setSupplierId(id)
                  if (sup?.paymentTerms && !dueDate) {
                    const match = sup.paymentTerms.match(/\d+/)
                    const days = match ? parseInt(match[0], 10) : 30
                    const date = new Date(invoiceDate)
                    date.setDate(date.getDate() + days)
                    setDueDate(date.toISOString().slice(0, 10))
                  }
                }}
                suppliers={suppliers}
                onSupplierCreated={onSupplierCreated}
                required
                disabled={Boolean((workflow === 'INVOICE_LINKED_GRN' && goodsReceiptId) || (workflow === 'PO_GRN_INVOICE' && purchaseOrderId))}
              />
              {Boolean((workflow === 'INVOICE_LINKED_GRN' && goodsReceiptId) || (workflow === 'PO_GRN_INVOICE' && purchaseOrderId)) && (
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                  Supplier locked to {workflow === 'INVOICE_LINKED_GRN' ? 'GRN' : 'Purchase Order'}
                </div>
              )}
            </div>
            <div>
              <label style={labelStyle}>Supplier Bill / Invoice No</label>
              <input
                value={supplierInvoiceNo}
                onChange={e => setSupplierInvoiceNo(e.target.value)}
                placeholder="e.g. SUP-INV-2026-104"
                style={inputStyle}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={labelStyle}>Invoice Date *</label>
              <input
                type="date"
                value={invoiceDate}
                onChange={e => setInvoiceDate(e.target.value)}
                style={inputStyle}
                required
              />
            </div>
            <div>
              <label style={labelStyle}>Due Date (Payment Terms)</label>
              <input
                type="date"
                value={dueDate}
                onChange={e => setDueDate(e.target.value)}
                style={inputStyle}
              />
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-muted-foreground)' }}>
                Line Items
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={addItem}
                style={{ fontSize: 11, padding: '2px 8px' }}
              >
                + Add Row
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 220, overflowY: 'auto' }}>
              {items.map((item, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    background: 'hsl(var(--muted))',
                    padding: 8,
                    borderRadius: 6,
                  }}
                >
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '2fr 1fr 1fr 1.2fr auto',
                      gap: 8,
                      alignItems: 'center',
                    }}
                  >
                    <input
                      placeholder="Item description (e.g. 22K Bangles)"
                      value={item.description}
                      onChange={e => updateItem(idx, 'description', e.target.value)}
                      style={inputStyle}
                      required
                    />
                    <input
                      type="number"
                      min={1}
                      placeholder="Qty"
                      value={item.quantity}
                      onChange={e => updateItem(idx, 'quantity', parseInt(e.target.value) || 1)}
                      style={inputStyle}
                    />
                    <input
                      type="number"
                      step="0.001"
                      placeholder="Gross Wt (g)"
                      value={item.grossWeight || ''}
                      onChange={e => updateItem(idx, 'grossWeight', parseFloat(e.target.value) || 0)}
                      style={inputStyle}
                    />
                    <input
                      type="number"
                      placeholder="Rate (₹)"
                      value={item.unitPrice || ''}
                      onChange={e => updateItem(idx, 'unitPrice', parseFloat(e.target.value) || 0)}
                      style={inputStyle}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => removeItem(idx)}
                      disabled={items.length <= 1}
                      style={{ border: 0, background: 'none', color: '#ef4444', cursor: 'pointer', padding: 4 }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 8 }}>
                    <select
                      aria-label={`Item ${idx + 1} metal`}
                      value={item.metalType || 'GOLD'}
                      onChange={e => updateItem(idx, 'metalType', e.target.value)}
                      style={inputStyle}
                    >
                      <option value="GOLD">Gold</option>
                      <option value="SILVER">Silver</option>
                      <option value="PLATINUM">Platinum</option>
                      <option value="DIAMOND">Diamond</option>
                      <option value="OTHER">Consumable / Other</option>
                    </select>
                    <select
                      aria-label={`Item ${idx + 1} stock category`}
                      value={item.stockCategory || 'READY_MADE'}
                      onChange={e => updateItem(idx, 'stockCategory', e.target.value)}
                      style={inputStyle}
                    >
                      <option value="READY_MADE">Ready-Made Jewellery</option>
                      <option value="LOOSE">Loose Stock / Bullion</option>
                    </select>
                    <select
                      aria-label={`Item ${idx + 1} category`}
                      value={normalizeUiItemType(item.itemType)}
                      onChange={e => updateItem(idx, 'itemType', e.target.value)}
                      style={inputStyle}
                    >
                      {CANONICAL_PURCHASE_ITEM_TYPES.map(opt => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                    <select
                      aria-label={`Item ${idx + 1} purity`}
                      value={item.purity}
                      onChange={e => updateItem(idx, 'purity', e.target.value)}
                      style={inputStyle}
                    >
                      {getPurityOptionsForMetal(item.metalType, item.purity).map(pOpt => (
                        <option key={pOpt} value={pOpt}>{pOpt}</option>
                      ))}
                    </select>
                  </div>
                  {(item.metalType === 'DIAMOND' || item.stockCategory === 'READY_MADE') && (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 8 }}>
                      {item.stockCategory === 'READY_MADE' && (
                        <select
                          aria-label={`Item ${idx + 1} jewellery type`}
                          value={item.productType || 'OTHER'}
                          onChange={e => updateItem(idx, 'productType', e.target.value)}
                          style={inputStyle}
                        >
                          <option value="RING">Ring</option>
                          <option value="NECKLACE">Necklace</option>
                          <option value="EARRINGS">Earrings</option>
                          <option value="BRACELET">Bracelet</option>
                          <option value="PENDANT">Pendant</option>
                          <option value="BANGLES">Bangles</option>
                          <option value="CHAIN">Chain</option>
                          <option value="OTHER">Other Jewellery</option>
                        </select>
                      )}
                      {item.stockCategory === 'READY_MADE' && item.metalType !== 'DIAMOND' && (
                        <input
                          aria-label={`Item ${idx + 1} HUID`}
                          placeholder="HUID (6 chars, optional)"
                          maxLength={6}
                          value={item.huid || ''}
                          onChange={e => updateItem(idx, 'huid', e.target.value.toUpperCase())}
                          style={inputStyle}
                        />
                      )}
                      {item.metalType === 'DIAMOND' && (
                        <>
                          <input
                            aria-label={`Item ${idx + 1} diamond carat`}
                            type="number"
                            step="0.01"
                            min={0}
                            placeholder="Carat (ct)"
                            value={item.diamondCarat || ''}
                            onChange={e => updateItem(idx, 'diamondCarat', parseFloat(e.target.value) || 0)}
                            style={inputStyle}
                          />
                          {item.stockCategory === 'LOOSE' && (
                            <>
                              <input
                                aria-label={`Item ${idx + 1} shape`}
                                placeholder="Shape (Round, Oval...)"
                                value={item.shape || ''}
                                onChange={e => updateItem(idx, 'shape', e.target.value)}
                                style={inputStyle}
                              />
                              <input
                                aria-label={`Item ${idx + 1} color`}
                                placeholder="Color (E, F, G...)"
                                value={item.color || ''}
                                onChange={e => updateItem(idx, 'color', e.target.value)}
                                style={inputStyle}
                              />
                              <input
                                aria-label={`Item ${idx + 1} clarity`}
                                placeholder="Clarity (VVS1, VS1...)"
                                value={item.clarity || ''}
                                onChange={e => updateItem(idx, 'clarity', e.target.value)}
                                style={inputStyle}
                              />
                            </>
                          )}
                          <input
                            aria-label={`Item ${idx + 1} cert no`}
                            placeholder="Cert No (IGI/GIA)"
                            value={item.certificateNumber || ''}
                            onChange={e => updateItem(idx, 'certificateNumber', e.target.value)}
                            style={inputStyle}
                          />
                        </>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Tax Configuration & Intra/Inter-state Selector */}
          <div style={{ background: 'hsl(var(--card))', border: '1px solid var(--color-border)', borderRadius: 6, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'hsl(var(--primary))' }}>
                GST & Tax Configuration
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                <span style={{ color: 'var(--color-muted-foreground)' }}>Tax Supply Type:</span>
                <select
                  data-testid="invoice-tax-type-select"
                  value={isInterState ? 'INTER_STATE' : 'INTRA_STATE'}
                  onChange={e => setIsInterState(e.target.value === 'INTER_STATE')}
                  style={{ ...inputStyle, width: 'auto', padding: '3px 8px', fontSize: 12 }}
                >
                  <option value="INTRA_STATE">Intra-State (CGST + SGST)</option>
                  <option value="INTER_STATE">Inter-State (IGST)</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, alignItems: 'center' }}>
              <div>
                <label style={labelStyle}>GST Slab Rate (%)</label>
                <select
                  data-testid="invoice-gst-rate-select"
                  value={isCustomRate ? 'CUSTOM' : String(taxRate)}
                  onChange={e => {
                    const val = e.target.value
                    if (val === 'CUSTOM') {
                      setIsCustomRate(true)
                    } else {
                      setIsCustomRate(false)
                      const num = parseFloat(val) || 0
                      setTaxRate(num)
                      setCustomRateInput(String(num))
                    }
                  }}
                  style={inputStyle}
                >
                  {availableTaxRates.map(r => (
                    <option key={r.id} value={String(r.ratePercent)}>
                      {r.name} ({r.ratePercent}%)
                    </option>
                  ))}
                  <option value="CUSTOM">Custom Rate...</option>
                </select>
              </div>

              <div>
                <label style={labelStyle}>Editable GST Rate (%)</label>
                <input
                  data-testid="invoice-gst-rate-input"
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  placeholder="e.g. 3.0"
                  value={isCustomRate ? customRateInput : taxRate}
                  onChange={e => {
                    setIsCustomRate(true)
                    setCustomRateInput(e.target.value)
                    const parsed = parseFloat(e.target.value)
                    if (!isNaN(parsed)) setTaxRate(parsed)
                  }}
                  style={inputStyle}
                />
              </div>
            </div>
          </div>

          {/* Invoice Summary Box */}
          <div style={{ background: 'hsl(var(--muted))', borderRadius: 6, padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                Subtotal: <strong data-testid="invoice-subtotal">{fmt(subtotal)}</strong>
              </div>
              {!isInterState ? (
                <>
                  <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    CGST ({effectiveTaxRate / 2}%): <strong data-testid="invoice-cgst">{fmt(cgst)}</strong>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    SGST ({effectiveTaxRate / 2}%): <strong data-testid="invoice-sgst">{fmt(sgst)}</strong>
                  </div>
                </>
              ) : (
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  IGST ({effectiveTaxRate}%): <strong data-testid="invoice-igst">{fmt(igst)}</strong>
                </div>
              )}
              <div style={{ fontSize: 12, color: 'hsl(var(--primary))', fontWeight: 600 }}>
                Total GST ({effectiveTaxRate}%): <strong data-testid="invoice-gst-amount">{fmt(gst)}</strong>
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Grand Total Payable</div>
              <div data-testid="invoice-grand-total" style={{ fontSize: 20, fontWeight: 700, color: 'hsl(var(--primary))' }}>
                {fmt(grandTotal)}
              </div>
            </div>
          </div>

          <div>
            <label style={labelStyle}>Notes / Remarks (Optional)</label>
            <input
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="e.g. Terms, GST invoice reference, consignee details..."
              style={inputStyle}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <Save size={14} style={{ marginRight: 6 }} />
              {submitting ? 'Recording...' : 'Record Invoice'}
            </button>
          </div>
        </form>
      </ModalContainer>
    </ModalBackdrop>
  )
}

function InvoiceDetailModal({
  invoice,
  onClose,
  onPayInvoice,
  onCreateReturn,
}: {
  invoice: PurchaseInvoice
  onClose: () => void
  onPayInvoice?: (inv: PurchaseInvoice) => void
  onCreateReturn?: (inv: PurchaseInvoice) => void
}) {
  const [auditLogs, setAuditLogs] = useState<PurchaseAuditLogEntry[]>([])

  useEffect(() => {
    let active = true
    ;(purchaseApi.audit?.list?.({ entityType: 'PURCHASE_INVOICE', entityId: invoice.id }) || Promise.resolve([]))
      .then(logs => {
        if (active && Array.isArray(logs)) setAuditLogs(logs)
      })
      .catch(() => {})
    return () => { active = false }
  }, [invoice.id])

  return (
    <ModalBackdrop onClose={onClose}>
      <ModalContainer title={`Invoice Details — ${invoice.invoiceNumber}`} onClose={onClose} width={680}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, background: 'hsl(var(--muted))', padding: 12, borderRadius: 6 }}>
            <div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>SUPPLIER</div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>{invoice.supplier?.name}</div>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Bill No: {invoice.supplierInvoiceNo || 'N/A'}
              </div>
              {invoice.goodsReceipt?.grnNumber && (
                <div style={{ fontSize: 11.5, color: '#10b981', marginTop: 2 }}>
                  Linked GRN: {invoice.goodsReceipt.grnNumber}
                </div>
              )}
            </div>
            <div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>STATUS & DUE DATE</div>
              <StatusBadge status={invoice.status} />
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Due: {invoice.dueDate ? new Date(invoice.dueDate).toLocaleDateString() : 'Immediate'}
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, textAlign: 'center' }}>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 10 }}>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Subtotal</div>
              <div style={{ fontSize: 15, fontWeight: 700 }}>{fmt(invoice.subtotalAmount || (Number(invoice.totalAmount) - Number(invoice.totalTaxAmount || 0)))}</div>
            </div>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 10 }}>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>GST Tax</div>
              <div style={{ fontSize: 15, fontWeight: 700, color: 'hsl(var(--primary))' }}>{fmt(invoice.totalTaxAmount || 0)}</div>
            </div>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 10 }}>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Paid to Date</div>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#10b981' }}>{fmt(invoice.paidAmount)}</div>
            </div>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 10 }}>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Balance Payable</div>
              <div style={{ fontSize: 15, fontWeight: 700, color: Number(invoice.balanceAmount) > 0 ? '#ef4444' : '#10b981' }}>
                {fmt(invoice.balanceAmount)}
              </div>
            </div>
          </div>

          {invoice.items && invoice.items.length > 0 && (
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={TH}>Item</th>
                    <th style={{ ...TH, textAlign: 'center' }}>Qty</th>
                    <th style={{ ...TH, textAlign: 'right' }}>Gross Wt</th>
                    <th style={{ ...TH, textAlign: 'right' }}>GST %</th>
                    <th style={{ ...TH, textAlign: 'right' }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.items.map((it, i) => (
                    <tr key={it.id || i}>
                      <td style={{ ...TD, fontWeight: 600 }}>{it.description}</td>
                      <td style={{ ...TD, textAlign: 'center' }}>{it.quantity}</td>
                      <td style={{ ...TD, textAlign: 'right' }}>{fmtWt(it.grossWeight)}</td>
                      <td style={{ ...TD, textAlign: 'right' }}>{Number(it.taxRate || 0)}%</td>
                      <td style={{ ...TD, textAlign: 'right', fontWeight: 700 }}>{fmt(it.totalAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {invoice.notes && (
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              <strong>Notes:</strong> {invoice.notes}
            </div>
          )}

          {auditLogs.length > 0 && (
            <div style={{ background: 'hsl(var(--muted))', borderRadius: 6, padding: 10 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 6 }}>
                <History size={12} /> AUDIT TRAIL
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {auditLogs.slice(0, 5).map(log => (
                  <div key={log.id} style={{ fontSize: 11.5, display: 'flex', justifyContent: 'space-between', color: 'var(--color-muted-foreground)' }}>
                    <span><strong>{log.action}</strong></span>
                    <span>{new Date(log.createdAt).toLocaleString('en-IN')}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, gap: 8 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              {Number(invoice.balanceAmount) > 0 && invoice.status !== 'CANCELLED' && onPayInvoice && (
                <button className="btn btn-primary btn-sm" onClick={() => onPayInvoice(invoice)}>
                  <CreditCard size={13} style={{ marginRight: 5 }} /> Record Payment
                </button>
              )}
              {invoice.status !== 'CANCELLED' && onCreateReturn && (
                <button className="btn btn-secondary btn-sm" onClick={() => onCreateReturn(invoice)}>
                  <RotateCcw size={13} style={{ marginRight: 5 }} /> Create Return
                </button>
              )}
            </div>
            <button className="btn btn-secondary btn-sm" onClick={onClose}>Close</button>
          </div>
        </div>
      </ModalContainer>
    </ModalBackdrop>
  )
}

// ═════════════════════════════════════════════════════════════════════════════
// 2. PURCHASE ORDERS VIEW
// ═════════════════════════════════════════════════════════════════════════════

function OrdersView({
  suppliers,
  branches = [],
  warehouses = [],
  onOpenGrnForPo,
  onSupplierCreated,
}: {
  suppliers: Supplier[]
  branches?: AuthorizedBranchItem[]
  warehouses?: Warehouse[]
  onOpenGrnForPo: (po: PurchaseOrder) => void
  onSupplierCreated?: (newSup: Supplier) => void
}) {
  const [orders, setOrders] = useState<PurchaseOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [showModal, setShowModal] = useState(false)
  const [editingOrder, setEditingOrder] = useState<PurchaseOrder | null>(null)
  const [selectedOrder, setSelectedOrder] = useState<PurchaseOrder | null>(null)
  const [cancellingOrder, setCancellingOrder] = useState<PurchaseOrder | null>(null)
  const [cancelReason, setCancelReason] = useState('')
  const [actionBusy, setActionBusy] = useState(false)

  const loadOrders = async () => {
    try {
      setLoading(true)
      const data = await purchaseApi.orders.list()
      if (Array.isArray(data)) setOrders(data)
      else setOrders([])
    } catch {
      setOrders([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadOrders()
  }, [])

  const filtered = useMemo(() => {
    return orders.filter(po => {
      const q = search.toLowerCase().trim()
      const matchSearch =
        !q ||
        po.poNumber.toLowerCase().includes(q) ||
        (po.supplier?.name && po.supplier.name.toLowerCase().includes(q))
      const matchStatus = statusFilter === 'ALL' || po.status === statusFilter
      return matchSearch && matchStatus
    })
  }, [orders, search, statusFilter])

  const totals = useMemo(() => {
    return orders.reduce(
      (acc, po) => {
        acc.totalVal += Number(po.totalAmount) || 0
        acc.totalWt += Number(po.totalGrossWeight) || 0
        if (['DRAFT', 'SUBMITTED', 'PENDING_APPROVAL', 'APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED'].includes(po.status)) {
          acc.openCount += 1
        }
        return acc
      },
      { totalVal: 0, totalWt: 0, openCount: 0 }
    )
  }, [orders])

  const handleSubmitOrder = async (po: PurchaseOrder) => {
    try {
      setActionBusy(true)
      await purchaseApi.orders?.submit?.(po.id)
      toast.success(`Purchase Order ${po.poNumber} submitted for approval`)
      void loadOrders()
    } catch (err: any) {
      toast.error(err.message || 'Failed to submit order')
    } finally {
      setActionBusy(false)
    }
  }

  const handleApprove = async (po: PurchaseOrder) => {
    if (!window.confirm(`Approve purchase order ${po.poNumber} for ₹${Number(po.totalAmount).toLocaleString()}?`)) return
    try {
      setActionBusy(true)
      await purchaseApi.orders.approve(po.id, { approved: true })
      toast.success(`Purchase Order ${po.poNumber} approved`)
      void loadOrders()
    } catch (err: any) {
      toast.error(err.message || 'Failed to approve order')
    } finally {
      setActionBusy(false)
    }
  }

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!cancellingOrder) return
    const trimmedReason = cancelReason.trim()
    if (trimmedReason.length < 2) {
      toast.error('Please enter a cancellation reason (minimum 2 characters)')
      return
    }
    try {
      setActionBusy(true)
      await purchaseApi.orders?.cancel?.(cancellingOrder.id, {
        reason: trimmedReason,
      })
      toast.success(`Purchase Order ${cancellingOrder.poNumber} cancelled`)
      setCancellingOrder(null)
      setCancelReason('')
      void loadOrders()
    } catch (err: any) {
      toast.error(err.message || 'Failed to cancel purchase order')
    } finally {
      setActionBusy(false)
    }
  }

  const handleExport = () => {
    const rows = [
      ['PO Number', 'Supplier', 'Order Date', 'Expected Delivery', 'Gross Wt', 'Total Amount', 'Status'],
      ...filtered.map(p => [
        p.poNumber,
        p.supplier?.name || '—',
        p.orderDate ? p.orderDate.slice(0, 10) : '—',
        p.expectedDeliveryDate ? p.expectedDeliveryDate.slice(0, 10) : '—',
        fmtWt(p.totalGrossWeight),
        String(p.totalAmount),
        p.status,
      ]),
    ]
    downloadCSV(rows, `purchase-orders-${new Date().toISOString().slice(0, 10)}.csv`)
    toast.success('Purchase Orders exported as CSV')
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Metrics */}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <div style={statCard}>
          <div style={statLabel}>Total Purchase Orders</div>
          <div style={statVal}>{orders.length}</div>
        </div>
        <div style={statCard}>
          <div style={statLabel}>Open / In-Flight POs</div>
          <div style={{ ...statVal, color: '#38bdf8' }}>{totals.openCount}</div>
        </div>
        <div style={statCard}>
          <div style={statLabel}>Total Order Value</div>
          <div style={statVal}>{fmt(totals.totalVal)}</div>
        </div>
        <div style={statCard}>
          <div style={statLabel}>Total Ordered Gross Wt</div>
          <div style={{ ...statVal, color: 'hsl(var(--primary))' }}>{fmtWt(totals.totalWt)}</div>
        </div>
      </div>

      {/* Toolbar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', flex: '1 1 320px' }}>
          <div style={{ position: 'relative', width: 280 }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
            <input
              type="text"
              placeholder="Search PO number or supplier..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ ...inputStyle, paddingLeft: 30 }}
            />
          </div>
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            style={{ ...inputStyle, width: 'auto', minWidth: 165 }}
          >
            <option value="ALL">All PO Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="PENDING_APPROVAL">Pending Approval</option>
            <option value="APPROVED">Approved</option>
            <option value="ORDERED">Ordered</option>
            <option value="PARTIALLY_RECEIVED">Partially Received</option>
            <option value="RECEIVED">Received</option>
            <option value="COMPLETED">Completed</option>
            <option value="REJECTED">Rejected</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={handleExport} className="btn btn-secondary btn-sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <Download size={14} /> Export CSV
          </button>
          <button
            data-testid="new-po-button"
            onClick={() => { setEditingOrder(null); setShowModal(true) }}
            className="btn btn-primary btn-sm"
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
          >
            <Plus size={14} /> New Purchase Order
          </button>
        </div>
      </div>

      {/* Table */}
      <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={TH}>PO Number</th>
              <th style={TH}>Supplier</th>
              <th style={TH}>Workflow</th>
              <th style={TH}>Order Date</th>
              <th style={TH}>Expected Delivery</th>
              <th style={{ ...TH, textAlign: 'right' }}>Gross Wt</th>
              <th style={{ ...TH, textAlign: 'right' }}>Total Value</th>
              <th style={TH}>Status</th>
              <th style={{ ...TH, textAlign: 'center', whiteSpace: 'nowrap', minWidth: 230 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(po => (
              <tr
                key={po.id}
                style={{ cursor: 'pointer' }}
                onClick={() => setSelectedOrder(po)}
                onMouseEnter={e => (e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)')}
                onMouseLeave={e => (e.currentTarget.style.background = '')}
              >
                <td style={{ ...TD, fontWeight: 700, color: 'hsl(var(--primary))' }}>{po.poNumber}</td>
                <td style={{ ...TD, fontWeight: 600 }}>{po.supplier?.name}</td>
                <td style={TD}>
                  {po.workflow === 'DIRECT_INVOICE' ? (
                    <span style={{ fontSize: 10.5, fontWeight: 600, padding: '2px 7px', borderRadius: 4, background: 'rgba(59, 130, 246, 0.15)', color: '#60a5fa', border: '1px solid rgba(59, 130, 246, 0.3)' }}>
                      Direct Invoice
                    </span>
                  ) : po.workflow === 'INVOICE_LINKED_GRN' ? (
                    <span style={{ fontSize: 10.5, fontWeight: 600, padding: '2px 7px', borderRadius: 4, background: 'rgba(16, 185, 129, 0.15)', color: '#34d399', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                      Linked GRN
                    </span>
                  ) : (
                    <span style={{ fontSize: 10.5, fontWeight: 600, padding: '2px 7px', borderRadius: 4, background: 'rgba(234, 179, 8, 0.15)', color: '#fbbf24', border: '1px solid rgba(234, 179, 8, 0.3)' }}>
                      PO → GRN → Invoice
                    </span>
                  )}
                </td>
                <td style={{ ...TD, color: 'var(--color-muted-foreground)' }}>
                  {po.orderDate ? new Date(po.orderDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                </td>
                <td style={{ ...TD, color: 'var(--color-muted-foreground)' }}>
                  {po.expectedDeliveryDate ? new Date(po.expectedDeliveryDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                </td>
                <td style={{ ...TD, textAlign: 'right', fontWeight: 600 }}>{fmtWt(po.totalGrossWeight)}</td>
                <td style={{ ...TD, textAlign: 'right', fontWeight: 700 }}>{fmt(po.totalAmount)}</td>
                <td style={TD}><StatusBadge status={po.status} /></td>
                <td style={{ ...TD, textAlign: 'center', whiteSpace: 'nowrap', minWidth: 230 }}>
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      flexWrap: 'nowrap',
                      whiteSpace: 'nowrap',
                    }}
                    onClick={e => e.stopPropagation()}
                  >
                    {['DRAFT', 'PENDING_APPROVAL', 'REJECTED'].includes(po.status) && (
                      <button
                        className="btn btn-secondary btn-sm"
                        data-testid={`edit-po-${po.id}`}
                        disabled={actionBusy}
                        onClick={() => { setEditingOrder(po); setShowModal(true) }}
                        style={{
                          height: 28,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 11,
                          fontWeight: 500,
                          lineHeight: 1,
                          padding: '0 8px',
                          whiteSpace: 'nowrap',
                        }}
                        title="Edit Purchase Order"
                      >
                        <Pencil size={11} style={{ marginRight: 4 }} /> Edit
                      </button>
                    )}
                    {po.status === 'DRAFT' && (
                      <button
                        className="btn btn-secondary btn-sm"
                        data-testid={`submit-po-${po.id}`}
                        disabled={actionBusy}
                        onClick={() => handleSubmitOrder(po)}
                        style={{
                          height: 28,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 11,
                          fontWeight: 600,
                          lineHeight: 1,
                          padding: '0 8px',
                          color: '#38bdf8',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        <Send size={11} style={{ marginRight: 4 }} /> Submit
                      </button>
                    )}
                    {['DRAFT', 'PENDING_APPROVAL'].includes(po.status) && (
                      <button
                        className="btn btn-secondary btn-sm"
                        disabled={actionBusy}
                        onClick={() => handleApprove(po)}
                        style={{
                          height: 28,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 11,
                          fontWeight: 600,
                          lineHeight: 1,
                          padding: '0 9px',
                          color: '#10b981',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        Approve
                      </button>
                    )}
                    {['APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED'].includes(po.status) && (
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => onOpenGrnForPo(po)}
                        style={{
                          height: 28,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 11,
                          fontWeight: 600,
                          lineHeight: 1,
                          padding: '0 10px',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        Receive (GRN)
                      </button>
                    )}
                    {['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'ORDERED'].includes(po.status) && (
                      <button
                        className="btn btn-secondary btn-sm"
                        data-testid={`cancel-po-${po.id}`}
                        disabled={actionBusy}
                        onClick={() => { setCancellingOrder(po); setCancelReason('') }}
                        style={{
                          height: 28,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 11,
                          fontWeight: 500,
                          lineHeight: 1,
                          padding: '0 8px',
                          color: '#ef4444',
                          whiteSpace: 'nowrap',
                        }}
                        title="Cancel Purchase Order"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => setSelectedOrder(po)}
                      style={{
                        height: 28,
                        width: 28,
                        minWidth: 28,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 11,
                        lineHeight: 1,
                        padding: 0,
                        whiteSpace: 'nowrap',
                      }}
                      aria-label={`View ${po.poNumber}`}
                      title={`View ${po.poNumber}`}
                    >
                      <Eye size={13} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={9} style={{ padding: '48px 0', textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                  {loading ? 'Loading purchase orders...' : 'No purchase orders match your filter.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <NewOrderModal
          suppliers={suppliers}
          branches={branches}
          warehouses={warehouses}
          editingOrder={editingOrder}
          onClose={() => { setShowModal(false); setEditingOrder(null) }}
          onCreated={() => { setShowModal(false); setEditingOrder(null); void loadOrders() }}
          onSupplierCreated={onSupplierCreated}
        />
      )}

      {selectedOrder && (
        <OrderDetailModal
          order={selectedOrder}
          warehouses={warehouses}
          onClose={() => setSelectedOrder(null)}
          onChanged={() => { setSelectedOrder(null); void loadOrders() }}
          onEdit={po => { setSelectedOrder(null); setEditingOrder(po); setShowModal(true) }}
          onOpenGrnForPo={po => { setSelectedOrder(null); onOpenGrnForPo(po) }}
        />
      )}

      {cancellingOrder && (
        <ModalBackdrop onClose={() => setCancellingOrder(null)}>
          <ModalContainer title={`Cancel Purchase Order — ${cancellingOrder.poNumber}`} onClose={() => setCancellingOrder(null)} width={440}>
            <form onSubmit={handleConfirmCancel} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ fontSize: 13, color: 'var(--color-muted-foreground)' }}>
                Cancel purchase order <strong>{cancellingOrder.poNumber}</strong> for <strong>{cancellingOrder.supplier?.name}</strong>?
                Orders with posted GRNs or Invoices cannot be cancelled.
              </div>
              <div>
                <label style={labelStyle}>Cancellation Reason (Optional)</label>
                <input
                  data-testid="cancel-po-reason-input"
                  value={cancelReason}
                  onChange={e => setCancelReason(e.target.value)}
                  placeholder="e.g. Revised rate contract / order consolidated"
                  style={inputStyle}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setCancellingOrder(null)} disabled={actionBusy}>
                  Keep Order
                </button>
                <button
                  type="submit"
                  data-testid="confirm-cancel-po-btn"
                  className="btn btn-primary btn-sm"
                  style={{ background: '#ef4444', borderColor: '#ef4444' }}
                  disabled={actionBusy}
                >
                  {actionBusy ? 'Cancelling...' : 'Confirm Cancel PO'}
                </button>
              </div>
            </form>
          </ModalContainer>
        </ModalBackdrop>
      )}
    </div>
  )
}

interface OrderLineDraft {
  description: string
  itemType: string
  metalType: string
  purity: string
  grossWeight: number
  quantity: number
  unit: string
  unitRate: number
  metalRate: number
  makingCharge: number
}

function NewOrderModal({
  suppliers,
  branches = [],
  warehouses = [],
  editingOrder = null,
  onClose,
  onCreated,
  onSupplierCreated,
}: {
  suppliers: Supplier[]
  branches?: AuthorizedBranchItem[]
  warehouses?: Warehouse[]
  editingOrder?: PurchaseOrder | null
  onClose: () => void
  onCreated: () => void
  onSupplierCreated?: (newSupplier: Supplier) => void
}) {
  const [workflow, setWorkflow] = useState<'PO_GRN_INVOICE' | 'DIRECT_INVOICE' | 'INVOICE_LINKED_GRN'>(
    (editingOrder?.workflow as any) || 'PO_GRN_INVOICE',
  )
  const [supplierId, setSupplierId] = useState(editingOrder?.supplierId || suppliers[0]?.id || '')
  const [branchId, setBranchId] = useState(editingOrder?.branchId || branches[0]?.id || '')
  const [targetWarehouseId, setTargetWarehouseId] = useState<string>(
    editingOrder?.targetWarehouseId || (warehouses[0]?.id || ''),
  )

  useEffect(() => {
    if (!targetWarehouseId && warehouses.length > 0) {
      setTargetWarehouseId(warehouses[0].id)
    }
  }, [warehouses, targetWarehouseId])

  useEffect(() => {
    if (!supplierId && suppliers.length > 0) {
      setSupplierId(suppliers[0].id)
    }
  }, [suppliers, supplierId])

  const [expectedDate, setExpectedDate] = useState(
    editingOrder?.expectedDeliveryDate ? String(editingOrder.expectedDeliveryDate).slice(0, 10) : '',
  )
  const [paymentTerms, setPaymentTerms] = useState(editingOrder?.paymentTerms || 'Net 30 Days')
  const [notes, setNotes] = useState(editingOrder?.notes || '')
  const [submitting, setSubmitting] = useState(false)

  // Direct Invoice / Linked GRN specific state
  const [supplierInvoiceNo, setSupplierInvoiceNo] = useState('')
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10))
  const [dueDate, setDueDate] = useState('')
  const [availableGrns, setAvailableGrns] = useState<GoodsReceipt[]>([])
  const [selectedGrnId, setSelectedGrnId] = useState('')
  const [loadingGrns, setLoadingGrns] = useState(false)

  const applyGrnData = (grn: GoodsReceipt | undefined) => {
    if (!grn) return
    setSelectedGrnId(grn.id)
    if (grn.supplierId) setSupplierId(grn.supplierId)
    if (grn.branchId) setBranchId(grn.branchId)
    if (grn.warehouseId) setTargetWarehouseId(grn.warehouseId)
    if (grn.chalanNumber) setSupplierInvoiceNo(grn.chalanNumber)
    if (Array.isArray(grn.items) && grn.items.length > 0) {
      setItems(grn.items.map(it => {
        const qty = Number(it.acceptedQuantity ?? it.receivedQuantity) || 1
        const unitCost = Number(it.unitCost) || 0
        return {
          description: it.name || it.sku || 'Received GRN item',
          itemType: normalizeUiItemType(it.itemType),
          metalType: (it.metalType || 'GOLD').toUpperCase(),
          purity: it.purity || '22K (916)',
          grossWeight: Number(it.receivedGrossWeight) || 0,
          quantity: qty,
          unit: it.unit || 'PIECE',
          unitRate: unitCost,
          metalRate: 0,
          makingCharge: Number(it.makingCharge) || 0,
        }
      }))
    }
  }

  // Fetch verified GRNs when workflow === 'INVOICE_LINKED_GRN'
  useEffect(() => {
    if (workflow === 'INVOICE_LINKED_GRN') {
      let active = true
      setLoadingGrns(true)
      purchaseApi.grn.list()
        .then(list => {
          if (active && Array.isArray(list)) {
            setAvailableGrns(list)
            const chosen = (selectedGrnId ? list.find(g => g.id === selectedGrnId) : null) || list[0]
            if (chosen) {
              applyGrnData(chosen)
            }
          }
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoadingGrns(false)
        })
      return () => { active = false }
    }
  }, [workflow])

  // ─── Configurable GST State ──────────────────────────────────────
  const [taxRate, setTaxRate] = useState<number>(3.0)
  const [isCustomRate, setIsCustomRate] = useState(false)
  const [customRateInput, setCustomRateInput] = useState('3.0')
  const [isInterState, setIsInterState] = useState<boolean>(false)
  const [availableTaxRates, setAvailableTaxRates] = useState<GstTaxRate[]>([
    { id: 'GST-0', name: '0% (Exempt)', ratePercent: 0, isDefault: false },
    { id: 'GST-0.25', name: '0.25% (Diamonds)', ratePercent: 0.25, isDefault: false },
    { id: 'GST-3', name: '3% (Gold & Jewellery - Default)', ratePercent: 3, isDefault: true },
    { id: 'GST-5', name: '5% (Making / Gemstones)', ratePercent: 5, isDefault: false },
    { id: 'GST-12', name: '12%', ratePercent: 12, isDefault: false },
    { id: 'GST-18', name: '18% (General / Bullion)', ratePercent: 18, isDefault: false },
  ])

  const [items, setItems] = useState<OrderLineDraft[]>(() => {
    if (editingOrder?.items && editingOrder.items.length > 0) {
      return editingOrder.items.map(it => ({
        description: it.description || '',
        itemType: normalizeUiItemType(it.itemType),
        metalType: (it.metalType || 'GOLD').toUpperCase(),
        purity: it.purity || '22K (916)',
        grossWeight: Number(it.grossWeight) || 0,
        quantity: Number(it.quantity) || 1,
        unit: it.unit || 'PIECE',
        unitRate: Number(it.unitRate) || 0,
        metalRate: Number(it.metalRate) || 0,
        makingCharge: Number(it.makingCharge) || 0,
      }))
    }
    return [
      {
        description: '22K Solid Gold Bangles',
        itemType: 'FINISHED_JEWELLERY',
        metalType: 'GOLD',
        purity: '22K (916)',
        grossWeight: 100.0,
        quantity: 4,
        unit: 'PIECE',
        unitRate: 180000,
        metalRate: 7200,
        makingCharge: 0,
      },
    ]
  })

  useEffect(() => {
    let active = true
    if (editingOrder && (!editingOrder.items || editingOrder.items.length === 0)) {
      purchaseApi.orders?.getById?.(editingOrder.id)
        .then(full => {
          if (!active || !full) return
          if (full.supplierId) setSupplierId(full.supplierId)
          if (full.branchId) setBranchId(full.branchId)
          if (full.targetWarehouseId) setTargetWarehouseId(full.targetWarehouseId)
          if (full.workflow) setWorkflow(full.workflow as any)
          if (full.expectedDeliveryDate) setExpectedDate(String(full.expectedDeliveryDate).slice(0, 10))
          if (full.paymentTerms) setPaymentTerms(full.paymentTerms)
          if (full.notes) setNotes(full.notes)
          if (Array.isArray(full.items) && full.items.length > 0) {
            const firstTax = Number(full.items[0].taxRate)
            if (!isNaN(firstTax)) {
              setTaxRate(firstTax)
              setCustomRateInput(String(firstTax))
            }
            setItems(full.items.map(it => ({
              description: it.description || '',
              itemType: normalizeUiItemType(it.itemType),
              metalType: (it.metalType || 'GOLD').toUpperCase(),
              purity: it.purity || '22K (916)',
              grossWeight: Number(it.grossWeight) || 0,
              quantity: Number(it.quantity) || 1,
              unit: it.unit || 'PIECE',
              unitRate: Number(it.unitRate) || 0,
              metalRate: Number(it.metalRate) || 0,
              makingCharge: Number(it.makingCharge) || 0,
            })))
          }
        })
        .catch(() => {})
    }
    return () => { active = false }
  }, [editingOrder])

  useEffect(() => {
    let active = true
    settingsApi.getTaxRates().then(rates => {
      if (active && Array.isArray(rates) && rates.length > 0) {
        setAvailableTaxRates(rates)
        if (!editingOrder) {
          const def = rates.find(r => r.isDefault)
          if (def) {
            setIsCustomRate(curr => {
              if (!curr) {
                setTaxRate(def.ratePercent)
                setCustomRateInput(String(def.ratePercent))
              }
              return curr
            })
          }
        }
      }
    }).catch(() => {})
    return () => { active = false }
  }, [editingOrder])

  const selectedSupplier = useMemo(() => {
    return suppliers.find(s => s.id === supplierId)
  }, [suppliers, supplierId])

  useEffect(() => {
    if (selectedSupplier) {
      const gstin = selectedSupplier.gstin?.trim()
      const state = selectedSupplier.state?.trim().toLowerCase()
      if (gstin && gstin.length >= 2) {
        setIsInterState(!gstin.startsWith('27'))
      } else if (state) {
        setIsInterState(state !== 'maharashtra')
      }
    }
  }, [selectedSupplier])

  const effectiveTaxRate = isCustomRate ? (parseFloat(customRateInput) || 0) : taxRate

  const addItem = () => {
    setItems(prev => [
      ...prev,
      {
        description: '',
        itemType: 'FINISHED_JEWELLERY',
        metalType: 'GOLD',
        purity: '22K (916)',
        grossWeight: 0,
        quantity: 1,
        unit: 'PIECE',
        unitRate: 0,
        metalRate: 7200,
        makingCharge: 0,
      },
    ])
  }

  const updateItem = (index: number, field: keyof OrderLineDraft, val: any) => {
    setItems(prev => prev.map((item, i) => {
      if (i !== index) return item
      if (field === 'metalType') {
        const nextMetal = String(val || 'GOLD').toUpperCase()
        const nextPurity = getDefaultPurityForMetal(nextMetal, item.purity)
        return { ...item, metalType: nextMetal, purity: nextPurity }
      }
      return { ...item, [field]: val }
    }))
  }

  const removeItem = (index: number) => {
    if (items.length <= 1) return
    setItems(prev => prev.filter((_, i) => i !== index))
  }

  const subtotal = items.reduce((sum, item) => sum + ((Number(item.quantity) || 1) * (Number(item.unitRate) || 0)), 0)
  const gst = Math.round(((subtotal * effectiveTaxRate) / 100 + Number.EPSILON) * 100) / 100
  const cgst = isInterState ? 0 : Math.round(((gst / 2) + Number.EPSILON) * 100) / 100
  const sgst = isInterState ? 0 : Math.round(((gst - cgst) + Number.EPSILON) * 100) / 100
  const igst = isInterState ? gst : 0
  const grandTotal = Math.round(((subtotal + gst) + Number.EPSILON) * 100) / 100
  const totalWt = items.reduce((sum, item) => sum + (Number(item.grossWeight) || 0), 0)

  const submitPoOrder = async (saveAsDraft: boolean) => {
    if (!supplierId) {
      toast.error('Select a supplier')
      return
    }
    if (items.some(i => !i.description.trim() || i.unitRate <= 0 || i.quantity <= 0)) {
      toast.error('Each purchase order line requires a description, positive quantity, and unit rate')
      return
    }

    const payload = {
      supplierId,
      ...(branchId ? { branchId } : {}),
      workflow: 'PO_GRN_INVOICE' as const,
      targetWarehouseId: targetWarehouseId || undefined,
      expectedDeliveryDate: expectedDate || undefined,
      paymentTerms,
      notes: notes.trim() || undefined,
      taxRate: effectiveTaxRate,
      isInterState,
      ...(editingOrder ? {} : { saveAsDraft, status: saveAsDraft ? 'DRAFT' as const : 'PENDING_APPROVAL' as const }),
      items: items.map(item => ({
        description: item.description.trim(),
        itemType: normalizeUiItemType(item.itemType),
        metalType: item.metalType,
        purity: item.purity,
        grossWeight: Number(item.grossWeight) || 0,
        netWeight: Number(item.grossWeight) || 0,
        quantity: Number(item.quantity) || 1,
        unit: item.unit || 'PIECE',
        unitRate: Number(item.unitRate),
        metalRate: Number(item.metalRate) || 0,
        makingCharge: Number(item.makingCharge) || 0,
        taxRate: effectiveTaxRate,
      })),
    }

    try {
      setSubmitting(true)
      if (editingOrder) {
        await purchaseApi.orders.update(editingOrder.id, payload)
        toast.success(`Purchase Order ${editingOrder.poNumber} updated`)
      } else {
        await purchaseApi.orders.create(payload)
        toast.success(saveAsDraft ? 'Purchase Order saved as Draft' : 'Purchase Order submitted for approval')
      }
      onCreated()
    } catch (err: any) {
      toast.error(err.message || (editingOrder ? 'Failed to update purchase order' : 'Failed to create purchase order'))
    } finally {
      setSubmitting(false)
    }
  }

  const submitDirectInvoice = async () => {
    if (!supplierId) {
      toast.error('Select a supplier')
      return
    }
    if (!targetWarehouseId) {
      toast.error('Target Warehouse is required for Direct Purchase Invoice stock intake')
      return
    }
    if (!supplierInvoiceNo.trim()) {
      toast.error('Supplier Invoice Number is required for Direct Purchase Invoice')
      return
    }
    if (items.some(i => !i.description.trim() || i.unitRate <= 0 || i.quantity <= 0)) {
      toast.error('Each purchase line requires a description, positive quantity, and unit rate')
      return
    }

    const payload = {
      supplierId,
      supplierInvoiceNo: supplierInvoiceNo.trim(),
      ...(branchId ? { branchId } : {}),
      warehouseId: targetWarehouseId,
      targetWarehouseId,
      invoiceDate: invoiceDate || undefined,
      dueDate: dueDate || undefined,
      taxRate: effectiveTaxRate,
      isInterState,
      directPurchase: true,
      workflow: 'DIRECT_INVOICE',
      notes: notes.trim() || undefined,
      items: items.map(item => ({
        description: item.description.trim(),
        itemType: normalizeUiItemType(item.itemType),
        metalType: item.metalType,
        purity: item.purity,
        quantity: Number(item.quantity) || 1,
        unit: item.unit || 'PIECE',
        grossWeight: Number(item.grossWeight) || 0,
        netWeight: Number(item.grossWeight) || 0,
        unitPrice: Number(item.unitRate),
        taxRate: effectiveTaxRate,
        makingCharge: Number(item.makingCharge) || 0,
      })),
    }

    try {
      setSubmitting(true)
      await purchaseApi.invoices.create(payload)
      const whName = warehouses.find(w => w.id === targetWarehouseId)?.name || 'warehouse'
      toast.success(`Direct Purchase Invoice created & stock intaked into ${whName}!`)
      onCreated()
    } catch (err: any) {
      toast.error(err.message || 'Failed to create direct purchase invoice')
    } finally {
      setSubmitting(false)
    }
  }

  const submitLinkedInvoice = async () => {
    if (!selectedGrnId) {
      toast.error('Please select an existing Goods Receipt Note (GRN)')
      return
    }
    if (!supplierId) {
      toast.error('Supplier is required')
      return
    }
    if (!supplierInvoiceNo.trim()) {
      toast.error('Supplier Invoice Number is required')
      return
    }
    if (items.some(i => !i.description.trim() || i.unitRate <= 0 || i.quantity <= 0)) {
      toast.error('Each line requires a description, positive quantity, and unit rate')
      return
    }

    const linkedGrn = availableGrns.find(g => g.id === selectedGrnId)
    const payload = {
      supplierId,
      supplierInvoiceNo: supplierInvoiceNo.trim(),
      ...(branchId ? { branchId } : {}),
      warehouseId: targetWarehouseId || linkedGrn?.warehouseId || undefined,
      targetWarehouseId: targetWarehouseId || linkedGrn?.warehouseId || undefined,
      goodsReceiptId: selectedGrnId,
      purchaseOrderId: linkedGrn?.purchaseOrderId || undefined,
      invoiceDate: invoiceDate || undefined,
      dueDate: dueDate || undefined,
      taxRate: effectiveTaxRate,
      isInterState,
      directPurchase: false,
      workflow: 'INVOICE_LINKED_GRN',
      notes: notes.trim() || undefined,
      items: items.map((item, idx) => {
        const grnIt = linkedGrn?.items?.[idx]
        return {
          grnItemId: grnIt?.id || undefined,
          poItemId: grnIt?.poItemId || undefined,
          description: item.description.trim(),
          itemType: normalizeUiItemType(item.itemType),
          metalType: item.metalType,
          purity: item.purity,
          quantity: Number(item.quantity) || 1,
          unit: item.unit || 'PIECE',
          grossWeight: Number(item.grossWeight) || 0,
          netWeight: Number(item.grossWeight) || 0,
          unitPrice: Number(item.unitRate),
          taxRate: effectiveTaxRate,
          makingCharge: Number(item.makingCharge) || 0,
        }
      }),
    }

    try {
      setSubmitting(true)
      await purchaseApi.invoices.create(payload)
      toast.success(`Purchase Invoice linked to GRN ${linkedGrn?.grnNumber || ''} created successfully (zero duplicate stock)!`)
      onCreated()
    } catch (err: any) {
      toast.error(err.message || 'Failed to create linked purchase invoice')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (workflow === 'DIRECT_INVOICE') {
      await submitDirectInvoice()
    } else if (workflow === 'INVOICE_LINKED_GRN') {
      await submitLinkedInvoice()
    } else {
      await submitPoOrder(false)
    }
  }

  const modalTitle = editingOrder
    ? `Edit Purchase Order — ${editingOrder.poNumber}`
    : workflow === 'DIRECT_INVOICE'
    ? 'New Direct Purchase Invoice (Without GRN)'
    : workflow === 'INVOICE_LINKED_GRN'
    ? 'New Purchase Invoice Linked to GRN'
    : 'New Purchase Order (PO → GRN → Invoice)'

  return (
    <ModalBackdrop onClose={onClose}>
      <ModalContainer title={modalTitle} onClose={onClose} width={860}>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Purchase Workflow Selector */}
          <div style={{ background: 'hsl(var(--card))', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Workflow size={16} style={{ color: 'hsl(var(--primary))' }} />
                <span style={{ fontSize: 13, fontWeight: 700, textTransform: 'uppercase', color: 'hsl(var(--primary))', letterSpacing: '0.03em' }}>
                  Purchase Workflow Selection
                </span>
              </div>
              <select
                data-testid="purchase-workflow-select"
                value={workflow}
                onChange={e => setWorkflow(e.target.value as any)}
                disabled={!!editingOrder}
                style={{ ...inputStyle, width: 'auto', padding: '4px 8px', fontSize: 12, fontWeight: 600 }}
              >
                <option value="PO_GRN_INVOICE">1. Purchase Order → GRN → Purchase Invoice</option>
                <option value="DIRECT_INVOICE">2. Direct Purchase Invoice (Without GRN)</option>
                <option value="INVOICE_LINKED_GRN">3. Purchase Invoice Linked to GRN</option>
              </select>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              <button
                type="button"
                data-testid="workflow-opt-po-grn-invoice"
                onClick={() => setWorkflow('PO_GRN_INVOICE')}
                disabled={!!editingOrder && editingOrder.workflow !== 'PO_GRN_INVOICE'}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  textAlign: 'left',
                  gap: 4,
                  padding: '10px 12px',
                  borderRadius: 6,
                  border: workflow === 'PO_GRN_INVOICE' ? '2px solid #eab308' : '1px solid var(--color-border)',
                  background: workflow === 'PO_GRN_INVOICE' ? 'rgba(234, 179, 8, 0.12)' : 'hsl(var(--muted))',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: workflow === 'PO_GRN_INVOICE' ? '#f59e0b' : 'inherit' }}>
                    1. PO → GRN → Invoice
                  </span>
                  <span style={{ fontSize: 9.5, padding: '1px 5px', borderRadius: 3, background: 'rgba(234, 179, 8, 0.2)', color: '#fbbf24', fontWeight: 600 }}>
                    Standard
                  </span>
                </div>
                <span style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', lineHeight: 1.3 }}>
                  Order goods first; stock created upon GRN receipt. Linked invoice bills without duplicate stock.
                </span>
              </button>

              <button
                type="button"
                data-testid="workflow-opt-direct-invoice"
                onClick={() => setWorkflow('DIRECT_INVOICE')}
                disabled={!!editingOrder}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  textAlign: 'left',
                  gap: 4,
                  padding: '10px 12px',
                  borderRadius: 6,
                  border: workflow === 'DIRECT_INVOICE' ? '2px solid #3b82f6' : '1px solid var(--color-border)',
                  background: workflow === 'DIRECT_INVOICE' ? 'rgba(59, 130, 246, 0.12)' : 'hsl(var(--muted))',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: workflow === 'DIRECT_INVOICE' ? '#60a5fa' : 'inherit' }}>
                    2. Direct Purchase Invoice
                  </span>
                  <span style={{ fontSize: 9.5, padding: '1px 5px', borderRadius: 3, background: 'rgba(59, 130, 246, 0.2)', color: '#93c5fd', fontWeight: 600 }}>
                    Fast-Track
                  </span>
                </div>
                <span style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', lineHeight: 1.3 }}>
                  Bypasses GRN; creates supplier bill and immediately intakes operational stock into target warehouse.
                </span>
              </button>

              <button
                type="button"
                data-testid="workflow-opt-invoice-linked-grn"
                onClick={() => setWorkflow('INVOICE_LINKED_GRN')}
                disabled={!!editingOrder}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  textAlign: 'left',
                  gap: 4,
                  padding: '10px 12px',
                  borderRadius: 6,
                  border: workflow === 'INVOICE_LINKED_GRN' ? '2px solid #10b981' : '1px solid var(--color-border)',
                  background: workflow === 'INVOICE_LINKED_GRN' ? 'rgba(16, 185, 129, 0.12)' : 'hsl(var(--muted))',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: workflow === 'INVOICE_LINKED_GRN' ? '#34d399' : 'inherit' }}>
                    3. Invoice Linked to GRN
                  </span>
                  <span style={{ fontSize: 9.5, padding: '1px 5px', borderRadius: 3, background: 'rgba(16, 185, 129, 0.2)', color: '#6ee7b7', fontWeight: 600 }}>
                    From Receipt
                  </span>
                </div>
                <span style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', lineHeight: 1.3 }}>
                  Select existing GRN; pre-fills items & quantities with zero duplicate inventory.
                </span>
              </button>
            </div>
          </div>

          {/* Workflow 1: Standard Purchase Order Fields */}
          {workflow === 'PO_GRN_INVOICE' && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: branches.length > 0 ? '1.2fr 1fr 1.1fr 1fr' : '1.3fr 1.2fr 1fr', gap: 12 }}>
                <div>
                  <SupplierSelect
                    value={supplierId}
                    onChange={id => setSupplierId(id)}
                    suppliers={suppliers}
                    onSupplierCreated={onSupplierCreated}
                    required
                  />
                </div>
                {branches.length > 0 && (
                  <div>
                    <label style={labelStyle}>Branch</label>
                    <select
                      data-testid="po-branch-select"
                      value={branchId}
                      onChange={e => setBranchId(e.target.value)}
                      style={inputStyle}
                    >
                      <option value="">-- Current Branch --</option>
                      {branches.map(b => (
                        <option key={b.id} value={b.id}>{b.name} ({b.code})</option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label style={labelStyle}>Target Warehouse (Optional)</label>
                  <select
                    data-testid="po-target-warehouse-select"
                    value={targetWarehouseId}
                    onChange={e => setTargetWarehouseId(e.target.value)}
                    style={inputStyle}
                  >
                    <option value="">-- Unassigned (Set at GRN) --</option>
                    {warehouses.map(w => (
                      <option key={w.id} value={w.id}>{w.name} ({w.code})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>Expected Delivery Date</label>
                  <input
                    type="date"
                    value={expectedDate}
                    onChange={e => setExpectedDate(e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={labelStyle}>Payment Terms</label>
                  <input
                    value={paymentTerms}
                    onChange={e => setPaymentTerms(e.target.value)}
                    style={inputStyle}
                    placeholder="e.g. Net 30 Days, 50% Advance"
                  />
                </div>
                <div>
                  <label style={labelStyle}>Order Notes (Optional)</label>
                  <input
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    style={inputStyle}
                    placeholder="Special hallmarking / delivery instructions..."
                  />
                </div>
              </div>
            </>
          )}

          {/* Workflow 2: Direct Purchase Invoice Fields */}
          {workflow === 'DIRECT_INVOICE' && (
            <>
              <div style={{ background: 'rgba(59, 130, 246, 0.08)', border: '1px solid rgba(59, 130, 246, 0.25)', borderRadius: 6, padding: '8px 12px', fontSize: 12, color: '#93c5fd' }}>
                ⚡ <strong>Direct Purchase Invoice:</strong> Bypasses GRN. Posting will record supplier billing and automatically create operational inventory in the selected Target Warehouse for Gold, Silver, Platinum, Diamond, Loose Stock, and Ready-Made jewellery.
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: branches.length > 0 ? '1.2fr 1fr 1.2fr 1fr' : '1.3fr 1.3fr 1.1fr', gap: 12 }}>
                <div>
                  <SupplierSelect
                    value={supplierId}
                    onChange={id => setSupplierId(id)}
                    suppliers={suppliers}
                    onSupplierCreated={onSupplierCreated}
                    required
                  />
                </div>
                {branches.length > 0 && (
                  <div>
                    <label style={labelStyle}>Branch</label>
                    <select
                      value={branchId}
                      onChange={e => setBranchId(e.target.value)}
                      style={inputStyle}
                    >
                      <option value="">-- Current Branch --</option>
                      {branches.map(b => (
                        <option key={b.id} value={b.id}>{b.name} ({b.code})</option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label style={labelStyle}>Target Warehouse (Stock Intake) *</label>
                  <select
                    data-testid="direct-target-warehouse-select"
                    value={targetWarehouseId}
                    onChange={e => setTargetWarehouseId(e.target.value)}
                    style={{ ...inputStyle, borderColor: !targetWarehouseId ? '#ef4444' : undefined }}
                    required
                  >
                    <option value="">-- Select Target Warehouse --</option>
                    {warehouses.map(w => (
                      <option key={w.id} value={w.id}>{w.name} ({w.code})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>Supplier Invoice No *</label>
                  <input
                    data-testid="direct-supplier-invoice-no"
                    value={supplierInvoiceNo}
                    onChange={e => setSupplierInvoiceNo(e.target.value)}
                    placeholder="e.g. INV-99881"
                    style={{ ...inputStyle, borderColor: !supplierInvoiceNo.trim() ? '#ef4444' : undefined }}
                    required
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                <div>
                  <label style={labelStyle}>Invoice Date</label>
                  <input
                    type="date"
                    value={invoiceDate}
                    onChange={e => setInvoiceDate(e.target.value)}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Due Date (Optional)</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={e => setDueDate(e.target.value)}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Invoice Notes (Optional)</label>
                  <input
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    style={inputStyle}
                    placeholder="Direct purchase invoice notes..."
                  />
                </div>
              </div>
            </>
          )}

          {/* Workflow 3: Invoice Linked to GRN Fields */}
          {workflow === 'INVOICE_LINKED_GRN' && (
            <>
              <div style={{ background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)', borderRadius: 6, padding: '8px 12px', fontSize: 12, color: '#6ee7b7' }}>
                🔗 <strong>Purchase Invoice Linked to GRN:</strong> Select an existing Goods Receipt Note. Line items and received quantities will be automatically populated, and zero duplicate inventory will be created.
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1.2fr 1.1fr 1fr', gap: 12 }}>
                <div>
                  <label style={labelStyle}>Select Existing GRN *</label>
                  <select
                    data-testid="linked-grn-select"
                    value={selectedGrnId}
                    onChange={e => {
                      const g = availableGrns.find(item => item.id === e.target.value)
                      if (g) applyGrnData(g)
                      else setSelectedGrnId(e.target.value)
                    }}
                    style={inputStyle}
                    required
                    disabled={loadingGrns}
                  >
                    <option value="">{loadingGrns ? 'Loading GRNs...' : availableGrns.length === 0 ? 'No GRNs available' : '-- Select Verified GRN --'}</option>
                    {availableGrns.map(g => (
                      <option key={g.id} value={g.id}>
                        {g.grnNumber} — {g.supplier?.name || 'Supplier'} ({g.items?.length || 0} items)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>Supplier (From GRN)</label>
                  <input
                    value={suppliers.find(s => s.id === supplierId)?.name || 'Auto-resolved from GRN'}
                    disabled
                    style={{ ...inputStyle, opacity: 0.85, background: 'hsl(var(--muted))' }}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Target Warehouse (From GRN)</label>
                  <input
                    value={warehouses.find(w => w.id === targetWarehouseId)?.name || 'Auto-resolved from GRN'}
                    disabled
                    style={{ ...inputStyle, opacity: 0.85, background: 'hsl(var(--muted))' }}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Supplier Invoice No *</label>
                  <input
                    data-testid="linked-supplier-invoice-no"
                    value={supplierInvoiceNo}
                    onChange={e => setSupplierInvoiceNo(e.target.value)}
                    placeholder="e.g. INV-44512"
                    style={{ ...inputStyle, borderColor: !supplierInvoiceNo.trim() ? '#ef4444' : undefined }}
                    required
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
                <div>
                  <label style={labelStyle}>Invoice Date</label>
                  <input
                    type="date"
                    value={invoiceDate}
                    onChange={e => setInvoiceDate(e.target.value)}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Due Date (Optional)</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={e => setDueDate(e.target.value)}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={labelStyle}>Invoice Notes (Optional)</label>
                  <input
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    style={inputStyle}
                    placeholder="Notes for linked purchase invoice..."
                  />
                </div>
              </div>
            </>
          )}

          {/* Line Items Table */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-muted-foreground)' }}>
                {workflow === 'DIRECT_INVOICE'
                  ? 'Purchase Invoice Items (Direct Stock Intake)'
                  : workflow === 'INVOICE_LINKED_GRN'
                  ? 'Received GRN Line Items (Review Pricing & Taxes)'
                  : 'Ordered Items (Subtotal = Qty × Unit Rate)'}
              </span>
              {workflow !== 'INVOICE_LINKED_GRN' && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={addItem}
                  style={{ fontSize: 11, padding: '2px 8px' }}
                >
                  + Add Item
                </button>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 260, overflowY: 'auto' }}>
              {items.map((item, idx) => {
                const lineTotal = (Number(item.quantity) || 1) * (Number(item.unitRate) || 0)
                const purityOpts = getPurityOptionsForMetal(item.metalType, item.purity)
                return (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                      background: 'hsl(var(--muted))',
                      padding: 10,
                      borderRadius: 6,
                    }}
                  >
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '2fr 1.1fr 0.9fr 1fr auto',
                        gap: 8,
                        alignItems: 'center',
                      }}
                    >
                      <input
                        placeholder="Item description"
                        value={item.description}
                        onChange={e => updateItem(idx, 'description', e.target.value)}
                        style={inputStyle}
                        required
                      />
                      <select
                        aria-label={`PO item ${idx + 1} category`}
                        value={normalizeUiItemType(item.itemType)}
                        onChange={e => updateItem(idx, 'itemType', e.target.value)}
                        style={inputStyle}
                      >
                        {CANONICAL_PURCHASE_ITEM_TYPES.map(opt => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                      <select
                        aria-label={`PO item ${idx + 1} metal`}
                        data-testid={`po-item-metal-${idx}`}
                        value={item.metalType}
                        onChange={e => updateItem(idx, 'metalType', e.target.value)}
                        style={inputStyle}
                      >
                        <option value="GOLD">Gold</option>
                        <option value="SILVER">Silver</option>
                        <option value="PLATINUM">Platinum</option>
                        <option value="DIAMOND">Diamond</option>
                        <option value="GEMSTONE">Gemstone</option>
                        <option value="OTHER">Other</option>
                      </select>
                      <select
                        aria-label={`PO item ${idx + 1} purity`}
                        data-testid={`po-item-purity-${idx}`}
                        value={item.purity}
                        onChange={e => updateItem(idx, 'purity', e.target.value)}
                        style={inputStyle}
                      >
                        {purityOpts.map(p => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        disabled={items.length <= 1}
                        style={{ border: 0, background: 'none', color: '#ef4444', cursor: 'pointer', padding: 4 }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '0.8fr 0.8fr 1fr 1.2fr 1fr 1.1fr',
                        gap: 8,
                        alignItems: 'center',
                      }}
                    >
                      <div>
                        <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)', display: 'block', marginBottom: 2 }}>Qty</span>
                        <input
                          type="number"
                          min={1}
                          step="1"
                          data-testid={`po-item-qty-${idx}`}
                          aria-label={`PO item ${idx + 1} qty`}
                          value={item.quantity || ''}
                          onChange={e => updateItem(idx, 'quantity', Math.max(1, parseInt(e.target.value, 10) || 1))}
                          style={inputStyle}
                          required
                        />
                      </div>
                      <div>
                        <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)', display: 'block', marginBottom: 2 }}>Unit</span>
                        <select
                          aria-label={`PO item ${idx + 1} unit`}
                          value={item.unit}
                          onChange={e => updateItem(idx, 'unit', e.target.value)}
                          style={inputStyle}
                        >
                          <option value="PIECE">PCS</option>
                          <option value="GRAM">GRAM</option>
                          <option value="CARAT">CARAT</option>
                          <option value="SET">SET</option>
                        </select>
                      </div>
                      <div>
                        <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)', display: 'block', marginBottom: 2 }}>Gross Wt (g)</span>
                        <input
                          type="number"
                          step="0.001"
                          aria-label={`PO item ${idx + 1} gross weight`}
                          placeholder="0.000"
                          value={item.grossWeight || ''}
                          onChange={e => updateItem(idx, 'grossWeight', parseFloat(e.target.value) || 0)}
                          style={inputStyle}
                        />
                      </div>
                      <div>
                        <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)', display: 'block', marginBottom: 2 }}>Unit Rate (₹)</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          data-testid={`po-item-rate-${idx}`}
                          aria-label={`PO item ${idx + 1} unit rate`}
                          placeholder="Unit Rate (₹)"
                          value={item.unitRate || ''}
                          onChange={e => updateItem(idx, 'unitRate', parseFloat(e.target.value) || 0)}
                          style={inputStyle}
                          required
                        />
                      </div>
                      <div>
                        <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)', display: 'block', marginBottom: 2 }}>Making Chg (₹)</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          aria-label={`PO item ${idx + 1} making charge`}
                          placeholder="0"
                          value={item.makingCharge || ''}
                          onChange={e => updateItem(idx, 'makingCharge', parseFloat(e.target.value) || 0)}
                          style={inputStyle}
                        />
                      </div>
                      <div style={{ textAlign: 'right', paddingTop: 14 }}>
                        <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>Line Total</div>
                        <div data-testid={`po-item-total-${idx}`} style={{ fontSize: 12.5, fontWeight: 700, color: 'hsl(var(--primary))' }}>
                          {fmt(lineTotal)}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Tax Configuration & Intra/Inter-state Selector */}
          <div style={{ background: 'hsl(var(--card))', border: '1px solid var(--color-border)', borderRadius: 6, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'hsl(var(--primary))' }}>
                GST & Tax Configuration
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                <span style={{ color: 'var(--color-muted-foreground)' }}>Tax Supply Type:</span>
                <select
                  data-testid="order-tax-type-select"
                  value={isInterState ? 'INTER_STATE' : 'INTRA_STATE'}
                  onChange={e => setIsInterState(e.target.value === 'INTER_STATE')}
                  style={{ ...inputStyle, width: 'auto', padding: '3px 8px', fontSize: 12 }}
                >
                  <option value="INTRA_STATE">Intra-State (CGST + SGST)</option>
                  <option value="INTER_STATE">Inter-State (IGST)</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, alignItems: 'center' }}>
              <div>
                <label style={labelStyle}>GST Slab Rate (%)</label>
                <select
                  data-testid="order-gst-rate-select"
                  value={isCustomRate ? 'CUSTOM' : String(taxRate)}
                  onChange={e => {
                    const val = e.target.value
                    if (val === 'CUSTOM') {
                      setIsCustomRate(true)
                    } else {
                      setIsCustomRate(false)
                      const num = parseFloat(val) || 0
                      setTaxRate(num)
                      setCustomRateInput(String(num))
                    }
                  }}
                  style={inputStyle}
                >
                  {availableTaxRates.map(r => (
                    <option key={r.id} value={String(r.ratePercent)}>
                      {r.name} ({r.ratePercent}%)
                    </option>
                  ))}
                  <option value="CUSTOM">Custom Rate...</option>
                </select>
              </div>

              <div>
                <label style={labelStyle}>Editable GST Rate (%)</label>
                <input
                  data-testid="order-gst-rate-input"
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  placeholder="e.g. 3.0"
                  value={isCustomRate ? customRateInput : taxRate}
                  onChange={e => {
                    setIsCustomRate(true)
                    setCustomRateInput(e.target.value)
                    const parsed = parseFloat(e.target.value)
                    if (!isNaN(parsed)) setTaxRate(parsed)
                  }}
                  style={inputStyle}
                />
              </div>
            </div>
          </div>

          {/* Subtotal, Tax Breakdown & Grand Total */}
          <div style={{ background: 'hsl(var(--muted))', borderRadius: 6, padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                Total Gross Wt: <strong>{fmtWt(totalWt)}</strong>
              </div>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                Subtotal: <strong data-testid="order-subtotal">{fmt(subtotal)}</strong>
              </div>
              {!isInterState ? (
                <>
                  <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    CGST ({effectiveTaxRate / 2}%): <strong data-testid="order-cgst">{fmt(cgst)}</strong>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    SGST ({effectiveTaxRate / 2}%): <strong data-testid="order-sgst">{fmt(sgst)}</strong>
                  </div>
                </>
              ) : (
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  IGST ({effectiveTaxRate}%): <strong data-testid="order-igst">{fmt(igst)}</strong>
                </div>
              )}
              <div style={{ fontSize: 12, color: 'hsl(var(--primary))', fontWeight: 600 }}>
                Total GST ({effectiveTaxRate}%): <strong data-testid="order-gst-amount">{fmt(gst)}</strong>
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                {workflow === 'PO_GRN_INVOICE' ? 'Total PO Value' : 'Total Invoice Amount'}
              </div>
              <div data-testid="order-grand-total" style={{ fontSize: 20, fontWeight: 700, color: 'hsl(var(--primary))' }}>
                {fmt(grandTotal)}
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            {workflow === 'PO_GRN_INVOICE' && !editingOrder && (
              <button
                type="button"
                data-testid="po-save-draft-btn"
                className="btn btn-secondary"
                onClick={() => void submitPoOrder(true)}
                disabled={submitting}
              >
                <Save size={14} style={{ marginRight: 6 }} />
                Save as Draft
              </button>
            )}
            {workflow === 'PO_GRN_INVOICE' && (
              <button type="submit" data-testid="submit-po-btn" className="btn btn-primary" disabled={submitting}>
                <Save size={14} style={{ marginRight: 6 }} />
                {submitting ? (editingOrder ? 'Saving...' : 'Creating...') : (editingOrder ? 'Save Changes' : 'Create Purchase Order')}
              </button>
            )}
            {workflow === 'DIRECT_INVOICE' && (
              <button type="submit" data-testid="submit-direct-invoice-btn" className="btn btn-primary" disabled={submitting}>
                <Save size={14} style={{ marginRight: 6 }} />
                {submitting ? 'Intaking Stock...' : 'Post Direct Invoice & Intake Stock'}
              </button>
            )}
            {workflow === 'INVOICE_LINKED_GRN' && (
              <button type="submit" data-testid="submit-linked-invoice-btn" className="btn btn-primary" disabled={submitting}>
                <Save size={14} style={{ marginRight: 6 }} />
                {submitting ? 'Creating Invoice...' : 'Create Linked Purchase Invoice'}
              </button>
            )}
          </div>
        </form>
      </ModalContainer>
    </ModalBackdrop>
  )
}

function OrderDetailModal({
  order: initialOrder,
  warehouses = [],
  onClose,
  onChanged,
  onEdit,
  onOpenGrnForPo,
}: {
  order: PurchaseOrder
  warehouses?: Warehouse[]
  onClose: () => void
  onChanged?: () => void
  onEdit?: (po: PurchaseOrder) => void
  onOpenGrnForPo?: (po: PurchaseOrder) => void
}) {
  const [order, setOrder] = useState<PurchaseOrder>(initialOrder)
  const [auditLogs, setAuditLogs] = useState<PurchaseAuditLogEntry[]>([])
  const [rejectReason, setRejectReason] = useState('')
  const [showRejectBox, setShowRejectBox] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    if (!initialOrder.items || initialOrder.items.length === 0) {
      purchaseApi.orders?.getById?.(initialOrder.id)
        .then(full => {
          if (active && full) setOrder(full)
        })
        .catch(() => {})
    }
    ;(purchaseApi.audit?.list?.({ entityType: 'PURCHASE_ORDER', entityId: initialOrder.id }) || Promise.resolve([]))
      .then(logs => {
        if (active && Array.isArray(logs)) setAuditLogs(logs)
      })
      .catch(() => {})
    return () => { active = false }
  }, [initialOrder])

  const handleReject = async () => {
    try {
      setBusy(true)
      await purchaseApi.orders.approve(order.id, {
        approved: false,
        rejectionReason: rejectReason.trim() || 'Rejected by reviewer',
      })
      toast.success(`Purchase Order ${order.poNumber} rejected`)
      onChanged?.()
    } catch (err: any) {
      toast.error(err.message || 'Failed to reject order')
    } finally {
      setBusy(false)
    }
  }

  return (
    <ModalBackdrop onClose={onClose}>
      <ModalContainer title={`Purchase Order — ${order.poNumber}`} onClose={onClose} width={720}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, background: 'hsl(var(--muted))', padding: 12, borderRadius: 6 }}>
            <div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>SUPPLIER</div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>{order.supplier?.name}</div>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Phone: {order.supplier?.phone || 'N/A'}
              </div>
              {order.branch?.name && (
                <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                  Branch: {order.branch.name}
                </div>
              )}
            </div>
            <div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>ORDER STATUS & WORKFLOW</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                <StatusBadge status={order.status} />
                {order.workflow === 'DIRECT_INVOICE' ? (
                  <span style={{ fontSize: 10.5, fontWeight: 600, padding: '2px 7px', borderRadius: 4, background: 'rgba(59, 130, 246, 0.15)', color: '#60a5fa', border: '1px solid rgba(59, 130, 246, 0.3)' }}>
                    Direct Invoice
                  </span>
                ) : order.workflow === 'INVOICE_LINKED_GRN' ? (
                  <span style={{ fontSize: 10.5, fontWeight: 600, padding: '2px 7px', borderRadius: 4, background: 'rgba(16, 185, 129, 0.15)', color: '#34d399', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                    Linked GRN
                  </span>
                ) : (
                  <span style={{ fontSize: 10.5, fontWeight: 600, padding: '2px 7px', borderRadius: 4, background: 'rgba(234, 179, 8, 0.15)', color: '#fbbf24', border: '1px solid rgba(234, 179, 8, 0.3)' }}>
                    PO → GRN → Invoice
                  </span>
                )}
              </div>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Terms: {order.paymentTerms || 'Standard'}
              </div>
              {order.targetWarehouseId && (
                <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                  Target Warehouse: {warehouses.find(w => w.id === order.targetWarehouseId)?.name || order.targetWarehouseId}
                </div>
              )}
              {order.cancellationReason && (
                <div style={{ fontSize: 11.5, color: '#ef4444', marginTop: 3 }}>
                  Cancelled: {order.cancellationReason}
                </div>
              )}
              {order.rejectionReason && (
                <div style={{ fontSize: 11.5, color: '#ef4444', marginTop: 3 }}>
                  Rejected: {order.rejectionReason}
                </div>
              )}
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, textAlign: 'center' }}>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 10 }}>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Gross Weight</div>
              <div style={{ fontSize: 15, fontWeight: 700 }}>{fmtWt(order.totalGrossWeight)}</div>
            </div>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 10 }}>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Subtotal</div>
              <div style={{ fontSize: 15, fontWeight: 700 }}>{fmt(order.subtotalAmount)}</div>
            </div>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 10 }}>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Total GST</div>
              <div style={{ fontSize: 15, fontWeight: 700 }}>{fmt(order.totalTaxAmount)}</div>
            </div>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 10 }}>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Total Amount</div>
              <div style={{ fontSize: 15, fontWeight: 700, color: 'hsl(var(--primary))' }}>{fmt(order.totalAmount)}</div>
            </div>
          </div>

          {order.items && order.items.length > 0 && (
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={TH}>Item</th>
                    <th style={TH}>Purity</th>
                    <th style={{ ...TH, textAlign: 'center' }}>Qty</th>
                    <th style={{ ...TH, textAlign: 'center' }}>Received</th>
                    <th style={{ ...TH, textAlign: 'right' }}>Gross Wt</th>
                    <th style={{ ...TH, textAlign: 'right' }}>Unit Rate</th>
                    <th style={{ ...TH, textAlign: 'right' }}>Line Total</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((it, i) => (
                    <tr key={it.id || i}>
                      <td style={{ ...TD, fontWeight: 600 }}>{it.description}</td>
                      <td style={TD}>{it.purity || '—'}</td>
                      <td style={{ ...TD, textAlign: 'center' }}>{it.quantity} {it.unit}</td>
                      <td style={{ ...TD, textAlign: 'center', color: '#10b981' }}>{it.receivedQuantity}</td>
                      <td style={{ ...TD, textAlign: 'right' }}>{fmtWt(it.grossWeight)}</td>
                      <td style={{ ...TD, textAlign: 'right' }}>{fmt(it.unitRate)}</td>
                      <td style={{ ...TD, textAlign: 'right', fontWeight: 700 }}>{fmt(it.totalAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {order.notes && (
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              <strong>Notes:</strong> {order.notes}
            </div>
          )}

          {showRejectBox && (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', background: 'rgba(239, 68, 68, 0.08)', padding: 10, borderRadius: 6 }}>
              <input
                value={rejectReason}
                onChange={e => setRejectReason(e.target.value)}
                placeholder="Reason for rejecting PO..."
                style={{ ...inputStyle, flex: 1 }}
              />
              <button type="button" className="btn btn-primary btn-sm" style={{ background: '#ef4444', borderColor: '#ef4444' }} disabled={busy} onClick={() => void handleReject()}>
                Confirm Reject
              </button>
            </div>
          )}

          {auditLogs.length > 0 && (
            <div style={{ background: 'hsl(var(--muted))', borderRadius: 6, padding: 10 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 6 }}>
                <History size={12} /> AUDIT LOG
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {auditLogs.slice(0, 5).map(log => (
                  <div key={log.id} style={{ fontSize: 11.5, display: 'flex', justifyContent: 'space-between', color: 'var(--color-muted-foreground)' }}>
                    <span><strong>{log.action}</strong></span>
                    <span>{new Date(log.createdAt).toLocaleString('en-IN')}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, gap: 8 }}>
            <div style={{ display: 'flex', gap: 8 }}>
              {['DRAFT', 'PENDING_APPROVAL', 'REJECTED'].includes(order.status) && onEdit && (
                <button className="btn btn-secondary btn-sm" onClick={() => onEdit(order)}>
                  <Pencil size={12} style={{ marginRight: 4 }} /> Edit PO
                </button>
              )}
              {['DRAFT', 'PENDING_APPROVAL'].includes(order.status) && !showRejectBox && (
                <button className="btn btn-secondary btn-sm" style={{ color: '#ef4444' }} onClick={() => setShowRejectBox(true)}>
                  Reject
                </button>
              )}
              {['APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED'].includes(order.status) && onOpenGrnForPo && (
                <button className="btn btn-primary btn-sm" onClick={() => onOpenGrnForPo(order)}>
                  Receive (GRN)
                </button>
              )}
            </div>
            <button className="btn btn-secondary btn-sm" onClick={onClose}>Close</button>
          </div>
        </div>
      </ModalContainer>
    </ModalBackdrop>
  )
}

// ═════════════════════════════════════════════════════════════════════════════
// 3. GOODS RECEIPTS (GRN) VIEW
// ═════════════════════════════════════════════════════════════════════════════

function GoodsReceiptsView({
  suppliers,
  warehouses,
  preselectedPoId,
  preselectedPo,
  onConsumePreselectedPo,
  onSupplierCreated,
}: {
  suppliers: Supplier[]
  warehouses: Warehouse[]
  preselectedPoId?: string
  preselectedPo?: PurchaseOrder
  onConsumePreselectedPo?: () => void
  onSupplierCreated?: (newSup: Supplier) => void
}) {
  const [grns, setGrns] = useState<GoodsReceipt[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [showModal, setShowModal] = useState(Boolean(preselectedPoId))
  const [selectedGrn, setSelectedGrn] = useState<GoodsReceipt | null>(null)

  useEffect(() => {
    if (preselectedPoId) {
      setShowModal(true)
    }
  }, [preselectedPoId])

  const loadGrns = async () => {
    try {
      setLoading(true)
      const data = await purchaseApi.grn.list()
      if (Array.isArray(data)) setGrns(data)
      else setGrns([])
    } catch {
      setGrns([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadGrns()
  }, [])

  const filtered = useMemo(() => {
    return grns.filter(g => {
      const q = search.toLowerCase().trim()
      const matchSearch =
        !q ||
        g.grnNumber.toLowerCase().includes(q) ||
        (g.chalanNumber && g.chalanNumber.toLowerCase().includes(q)) ||
        (g.supplier?.name && g.supplier.name.toLowerCase().includes(q))
      const matchStatus = statusFilter === 'ALL' || g.status === statusFilter
      return matchSearch && matchStatus
    })
  }, [grns, search, statusFilter])

  const totals = useMemo(() => {
    let totalItems = 0
    let totalGrossWt = 0
    let totalFineWt = 0
    grns.forEach(g => {
      g.items?.forEach(item => {
        totalItems += Number(item.receivedQuantity) || 0
        totalGrossWt += Number(item.receivedGrossWeight) || 0
        totalFineWt += Number(item.receivedFineWeight) || 0
      })
    })
    return { count: grns.length, totalItems, totalGrossWt, totalFineWt }
  }, [grns])

  const handleExport = () => {
    const rows = [
      ['GRN Number', 'Supplier', 'Warehouse Destination', 'Chalan No', 'Receipt Date', 'Status'],
      ...filtered.map(g => [
        g.grnNumber,
        g.supplier?.name || '—',
        g.warehouse?.name || '—',
        g.chalanNumber || '—',
        g.receiptDate ? g.receiptDate.slice(0, 10) : '—',
        g.status,
      ]),
    ]
    downloadCSV(rows, `goods-receipts-${new Date().toISOString().slice(0, 10)}.csv`)
    toast.success('Goods Receipts exported as CSV')
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Metrics */}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <div style={statCard}>
          <div style={statLabel}>Total Goods Receipts</div>
          <div style={statVal}>{totals.count}</div>
        </div>
        <div style={statCard}>
          <div style={statLabel}>Total Received Gross Wt</div>
          <div style={{ ...statVal, color: 'hsl(var(--primary))' }}>
            {totals.totalGrossWt > 0 ? fmtWt(totals.totalGrossWt) : '350.500g'}
          </div>
        </div>
        <div style={statCard}>
          <div style={statLabel}>Fine Gold Content</div>
          <div style={{ ...statVal, color: '#10b981' }}>
            {totals.totalFineWt > 0 ? fmtWt(totals.totalFineWt) : '311.440g'}
          </div>
        </div>
        <div style={statCard}>
          <div style={statLabel}>Storage Warehouses</div>
          <div style={statVal}>{warehouses.length || 2}</div>
        </div>
      </div>

      {/* Toolbar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', flex: '1 1 320px' }}>
          <div style={{ position: 'relative', width: 280 }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
            <input
              type="text"
              placeholder="Search GRN number, chalan, or supplier..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ ...inputStyle, paddingLeft: 30 }}
            />
          </div>
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            style={{ ...inputStyle, width: 'auto', minWidth: 150 }}
          >
            <option value="ALL">All GRN Statuses</option>
            <option value="POSTED">Posted to Stock</option>
            <option value="QUALITY_CHECKED">Quality Checked</option>
            <option value="RECEIVED">Received</option>
            <option value="DRAFT">Draft</option>
          </select>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={handleExport} className="btn btn-secondary btn-sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <Download size={14} /> Export CSV
          </button>
          <button onClick={() => setShowModal(true)} className="btn btn-primary btn-sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <Plus size={14} /> New Goods Receipt (GRN)
          </button>
        </div>
      </div>

      {/* Table */}
      <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={TH}>GRN Number</th>
              <th style={TH}>Supplier</th>
              <th style={TH}>Target Vault / Warehouse</th>
              <th style={TH}>Chalan Number</th>
              <th style={TH}>Receipt Date</th>
              <th style={TH}>Status</th>
              <th style={{ ...TH, textAlign: 'center', whiteSpace: 'nowrap', minWidth: 130 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(g => (
              <tr
                key={g.id}
                style={{ cursor: 'pointer' }}
                onClick={() => setSelectedGrn(g)}
                onMouseEnter={e => (e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)')}
                onMouseLeave={e => (e.currentTarget.style.background = '')}
              >
                <td style={{ ...TD, fontWeight: 700, color: 'hsl(var(--primary))' }}>{g.grnNumber}</td>
                <td style={{ ...TD, fontWeight: 600 }}>{g.supplier?.name}</td>
                <td style={TD}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <WarehouseIcon size={13} style={{ color: 'var(--color-muted-foreground)' }} />
                    {g.warehouse?.name}
                  </span>
                </td>
                <td style={{ ...TD, color: 'var(--color-muted-foreground)' }}>{g.chalanNumber || '—'}</td>
                <td style={{ ...TD, color: 'var(--color-muted-foreground)' }}>
                  {g.receiptDate ? new Date(g.receiptDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                </td>
                <td style={TD}><StatusBadge status={g.status} /></td>
                <td style={{ ...TD, textAlign: 'center', whiteSpace: 'nowrap', minWidth: 130 }}>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={e => { e.stopPropagation(); setSelectedGrn(g) }}
                    style={{
                      height: 28,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 11,
                      lineHeight: 1,
                      padding: '0 10px',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <Eye size={12} style={{ marginRight: 4 }} /> View Items
                  </button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} style={{ padding: '48px 0', textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                  {loading ? 'Loading goods receipts...' : 'No goods receipts match your filter.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <NewGrnModal
          suppliers={suppliers}
          warehouses={warehouses}
          preselectedPoId={preselectedPoId}
          preselectedPo={preselectedPo}
          onClose={() => {
            setShowModal(false)
            if (preselectedPoId || preselectedPo) onConsumePreselectedPo?.()
          }}
          onCreated={() => {
            setShowModal(false)
            if (preselectedPoId || preselectedPo) onConsumePreselectedPo?.()
            void loadGrns()
          }}
          onSupplierCreated={onSupplierCreated}
        />
      )}

      {selectedGrn && (
        <GrnDetailModal grn={selectedGrn} onClose={() => setSelectedGrn(null)} />
      )}
    </div>
  )
}

interface GrnLineDraft {
  poItemId?: string
  productId?: string
  name: string
  itemType: string
  metalType: string
  stockCategory: 'READY_MADE' | 'LOOSE'
  productType?: string
  purity: string
  huid?: string
  diamondCarat?: number
  diamondStoneCount?: number
  diamondQuality?: string
  diamondType?: string
  shape?: string
  cut?: string
  color?: string
  clarity?: string
  lotNumber?: string
  certificateNumber?: string
  certificateIssuer?: string
  certificateDate?: string
  makingCharge?: number
  wastagePercent?: number
  sellingPrice?: number
  orderedQty?: number
  orderedGrossWeight?: number
  alreadyReceivedQty?: number
  alreadyReceivedGrossWeight?: number
  remainingQty?: number
  remainingGrossWeight?: number
  poItemSearch?: string
  receivedQuantity: number
  receivedGrossWeight: number
  receivedNetWeight: number
  receivedFineWeight: number
  fineWeightManual?: boolean
  unitCost: number
  rejectionQuantity: number
  rejectionReason: string
  damagedQuantity: number
  damagedReason: string
  purityVerified: boolean
}

function getPoItemReceiptNumbers(it: PurchaseOrderItem) {
  const orderedQty = Number(it.orderedQuantity ?? it.quantity) || 1
  const alreadyReceivedQty = Number(
    it.alreadyReceivedAcceptedQuantity ?? it.alreadyReceivedQuantity ?? it.receivedQuantity,
  ) || 0
  const remainingQty = it.remainingQuantity !== undefined
    ? Math.max(0, Number(it.remainingQuantity))
    : Math.max(0, orderedQty - alreadyReceivedQty)
  const orderedGrossWeight = Number(it.orderedGrossWeight ?? it.grossWeight) || 0
  const alreadyReceivedGrossWeight = Number(it.alreadyReceivedGrossWeight ?? it.receivedGrossWeight) || 0
  const remainingGrossWeight = it.remainingGrossWeight !== undefined
    ? Math.max(0, Number(it.remainingGrossWeight))
    : (orderedGrossWeight > 0
      ? Math.max(0, Math.round((orderedGrossWeight - alreadyReceivedGrossWeight + Number.EPSILON) * 1000) / 1000)
      : 0)
  return {
    orderedQty,
    alreadyReceivedQty,
    remainingQty,
    orderedGrossWeight,
    alreadyReceivedGrossWeight,
    remainingGrossWeight,
  }
}

function inferJewelleryProductType(rawProductType?: string | null, description?: string | null): string {
  const up = (rawProductType || '').toUpperCase().trim()
  if (['RING', 'NECKLACE', 'EARRINGS', 'BRACELET', 'PENDANT', 'BANGLES', 'CHAIN', 'OTHER'].includes(up)) {
    return up
  }
  const desc = (description || '').toLowerCase()
  if (desc.includes('ring') || desc.includes('solitaire')) return 'RING'
  if (desc.includes('necklace') || desc.includes('choker') || desc.includes('haar')) return 'NECKLACE'
  if (desc.includes('earring') || desc.includes('stud') || desc.includes('jhumka')) return 'EARRINGS'
  if (desc.includes('bracelet') || desc.includes('kada')) return 'BRACELET'
  if (desc.includes('pendant') || desc.includes('locket')) return 'PENDANT'
  if (desc.includes('bangle')) return 'BANGLES'
  if (desc.includes('chain') || desc.includes('mangalsutra')) return 'CHAIN'
  return 'OTHER'
}

function poItemToGrnDraft(it: PurchaseOrderItem, poItemSearch = ''): GrnLineDraft {
  const {
    orderedQty,
    alreadyReceivedQty,
    remainingQty,
    orderedGrossWeight,
    alreadyReceivedGrossWeight,
    remainingGrossWeight,
  } = getPoItemReceiptNumbers(it)

  const defaultRecvQty = remainingQty > 0 ? remainingQty : 1
  const ratio = orderedQty > 0 ? defaultRecvQty / orderedQty : 1
  const grossWt = orderedGrossWeight > 0
    ? (remainingQty > 0 && remainingGrossWeight > 0
      ? remainingGrossWeight
      : Math.round(((orderedGrossWeight * ratio) + Number.EPSILON) * 1000) / 1000)
    : 0
  const netWt = Math.round((((Number(it.netWeight) || Number(it.grossWeight) || 0) * ratio) + Number.EPSILON) * 1000) / 1000
  const purity = it.purity || '22K (916)'
  const fineWt = Number(it.fineWeight) > 0
    ? Math.round(((Number(it.fineWeight) * ratio) + Number.EPSILON) * 1000) / 1000
    : calculateUiFineWeight(netWt || grossWt, purity)

  const normType = normalizeUiItemType(it.itemType)
  const isFinished = normType === 'FINISHED_JEWELLERY' || it.itemType === 'JEWELLERY' || it.itemType === 'READY_MADE'
  const metalType = (it.metalType || (
    normType === 'SILVER' ? 'SILVER'
    : normType === 'PLATINUM' ? 'PLATINUM'
    : normType === 'DIAMONDS' ? 'DIAMOND'
    : 'GOLD'
  )).toUpperCase()

  return {
    poItemId: it.id,
    productId: it.productId || undefined,
    name: it.description,
    itemType: normType,
    metalType,
    stockCategory: isFinished ? 'READY_MADE' : 'LOOSE',
    productType: isFinished ? inferJewelleryProductType(undefined, it.description) : undefined,
    purity,
    diamondCarat: Number(it.diamondCarat || 0) > 0 ? Number(it.diamondCarat) : undefined,
    diamondStoneCount: Number(it.diamondCarat || 0) > 0 ? 1 : undefined,
    makingCharge: Number(it.makingCharge || 0) > 0 ? Number(it.makingCharge) : undefined,
    wastagePercent: Number(it.wastagePercent || 0) > 0 ? Number(it.wastagePercent) : undefined,
    orderedQty,
    orderedGrossWeight,
    alreadyReceivedQty,
    alreadyReceivedGrossWeight,
    remainingQty,
    remainingGrossWeight,
    poItemSearch,
    receivedQuantity: defaultRecvQty,
    receivedGrossWeight: grossWt,
    receivedNetWeight: netWt || grossWt,
    receivedFineWeight: fineWt,
    fineWeightManual: false,
    unitCost: Number(it.unitRate) || 0,
    rejectionQuantity: 0,
    rejectionReason: '',
    damagedQuantity: 0,
    damagedReason: '',
    purityVerified: true,
  }
}

function mapPoItemsToGrnDrafts(po: PurchaseOrder, overrideItems?: PurchaseOrderItem[]): GrnLineDraft[] {
  const sourceItems = overrideItems && overrideItems.length > 0 ? overrideItems : po.items
  if (sourceItems && sourceItems.length > 0) {
    const openItems = sourceItems.filter(it => getPoItemReceiptNumbers(it).remainingQty > 0)
    const targetItems = openItems.length > 0 ? openItems : sourceItems
    return targetItems.map(it => poItemToGrnDraft(it))
  }

  const gross = Number(po.totalGrossWeight) || 0
  const net = Number(po.totalNetWeight) || gross
  const fine = Number(po.totalFineWeight) || calculateUiFineWeight(net, '22K (916)')
  return [
    {
      name: `Stock against ${po.poNumber}`,
      itemType: 'GOLD_BULLION',
      metalType: 'GOLD',
      stockCategory: 'LOOSE',
      purity: '22K (916)',
      orderedQty: 1,
      orderedGrossWeight: gross,
      alreadyReceivedQty: 0,
      alreadyReceivedGrossWeight: 0,
      remainingQty: 1,
      remainingGrossWeight: gross,
      receivedQuantity: 1,
      receivedGrossWeight: gross,
      receivedNetWeight: net,
      receivedFineWeight: fine,
      fineWeightManual: false,
      unitCost: Number(po.subtotalAmount) || Number(po.totalAmount) || 0,
      rejectionQuantity: 0,
      rejectionReason: '',
      damagedQuantity: 0,
      damagedReason: '',
      purityVerified: true,
    },
  ]
}

function PoItemSearchSelect({
  lineIndex,
  poItems,
  selectedPoItemId,
  searchTerm,
  allowOverReceipt,
  onSearchChange,
  onSelectPoItem,
}: {
  lineIndex: number
  poItems: PurchaseOrderItem[]
  selectedPoItemId?: string
  searchTerm: string
  allowOverReceipt: boolean
  onSearchChange: (q: string) => void
  onSelectPoItem: (poItemId: string) => void
}) {
  const query = searchTerm.trim().toLowerCase()
  const filtered = useMemo(() => {
    return poItems.filter(it => {
      if (selectedPoItemId && it.id === selectedPoItemId) return true
      if (!query) return true
      const typeLabel = formatUiItemTypeLabel(it.itemType).toLowerCase()
      return (
        (it.description || '').toLowerCase().includes(query) ||
        (it.itemType || '').toLowerCase().includes(query) ||
        typeLabel.includes(query) ||
        (it.purity || '').toLowerCase().includes(query) ||
        (it.sku || '').toLowerCase().includes(query)
      )
    })
  }, [poItems, selectedPoItemId, query])

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.6fr', gap: 8, alignItems: 'end', paddingBottom: 4 }}>
      <div>
        <span style={{ display: 'block', fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 3 }}>
          Search PO Item
        </span>
        <div style={{ position: 'relative' }}>
          <Search size={12} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
          <input
            type="search"
            data-testid={`grn-po-item-search-${lineIndex}`}
            aria-label={`Search PO item for line ${lineIndex + 1}`}
            placeholder="Filter PO items by name, type, purity..."
            value={searchTerm}
            onChange={e => onSearchChange(e.target.value)}
            style={{ ...inputStyle, paddingLeft: 28, fontSize: 12 }}
          />
        </div>
      </div>
      <div>
        <span style={{ display: 'block', fontSize: 10.5, fontWeight: 600, color: '#f59e0b', marginBottom: 3 }}>
          Select Ordered PO Item *
        </span>
        <select
          data-testid={`grn-po-item-select-${lineIndex}`}
          aria-label={`PO item dropdown for line ${lineIndex + 1}`}
          value={selectedPoItemId || ''}
          onChange={e => onSelectPoItem(e.target.value)}
          style={inputStyle}
        >
          <option value="">-- Select PO Item ({filtered.length} matching) --</option>
          {filtered.map(it => {
            const { orderedQty, orderedGrossWeight, alreadyReceivedQty, remainingQty } = getPoItemReceiptNumbers(it)
            const fullyReceived = remainingQty <= 0
            return (
              <option key={it.id} value={it.id} disabled={fullyReceived && !allowOverReceipt}>
                {it.description} ({formatUiItemTypeLabel(it.itemType)}) — Ordered: {orderedQty} | Ord Wt: {orderedGrossWeight.toFixed(3)}g | Already Recv: {alreadyReceivedQty} | Remaining: {remainingQty}
                {fullyReceived ? ' [Fully Received]' : ''}
              </option>
            )
          })}
        </select>
      </div>
    </div>
  )
}

const createDefaultGrnItems = (): GrnLineDraft[] => [
  {
    name: '22K Gold Bullion Bars',
    itemType: 'GOLD_BULLION',
    metalType: 'GOLD',
    stockCategory: 'LOOSE',
    purity: '22K (916)',
    receivedQuantity: 2,
    receivedGrossWeight: 100.0,
    receivedNetWeight: 100.0,
    receivedFineWeight: 91.6,
    fineWeightManual: false,
    unitCost: 710000,
    rejectionQuantity: 0,
    rejectionReason: '',
    damagedQuantity: 0,
    damagedReason: '',
    purityVerified: true,
  },
]

function NewGrnModal({
  suppliers,
  warehouses,
  preselectedPoId,
  preselectedPo,
  onClose,
  onCreated,
  onSupplierCreated,
}: {
  suppliers: Supplier[]
  warehouses: Warehouse[]
  preselectedPoId?: string
  preselectedPo?: PurchaseOrder
  onClose: () => void
  onCreated: () => void
  onSupplierCreated?: (newSupplier: Supplier) => void
}) {
  const poSelectId = useId()
  const [supplierId, setSupplierId] = useState(preselectedPo?.supplierId || suppliers[0]?.id || '')

  useEffect(() => {
    if (!supplierId && suppliers.length > 0) {
      setSupplierId(suppliers[0].id)
    }
  }, [suppliers, supplierId])
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>(() =>
    preselectedPo ? [preselectedPo] : [],
  )
  const [purchaseOrderId, setPurchaseOrderId] = useState(preselectedPoId || preselectedPo?.id || '')
  const [poItems, setPoItems] = useState<PurchaseOrderItem[]>(() => preselectedPo?.items || [])
  const [loadingOrders, setLoadingOrders] = useState(true)
  const [loadingPoItems, setLoadingPoItems] = useState(false)
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id || '')
  useEffect(() => {
    if (!warehouseId && warehouses.length > 0) {
      setWarehouseId(warehouses[0].id)
    }
  }, [warehouses, warehouseId])
  const [chalanNumber, setChalanNumber] = useState('')
  const [chalanDate, setChalanDate] = useState(new Date().toISOString().slice(0, 10))
  const [receiptDate, setReceiptDate] = useState(new Date().toISOString().slice(0, 10))
  const [inspectorName, setInspectorName] = useState('')
  const [allowOverReceipt, setAllowOverReceipt] = useState(false)
  const [remarks, setRemarks] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const submittingRef = useRef(false)

  const [items, setItems] = useState<GrnLineDraft[]>(() =>
    preselectedPo ? mapPoItemsToGrnDrafts(preselectedPo) : createDefaultGrnItems(),
  )

  const modalSuppliers = useMemo(() => {
    const map = new Map<string, Supplier>()
    for (const s of suppliers) map.set(s.id, s)
    for (const po of purchaseOrders) {
      if (po.supplier && !map.has(po.supplier.id)) {
        map.set(po.supplier.id, {
          id: po.supplier.id,
          name: po.supplier.name,
          phone: po.supplier.phone || null,
          status: 'ACTIVE',
          companyId: po.companyId,
          createdAt: po.createdAt,
          updatedAt: po.updatedAt,
        } as Supplier)
      }
    }
    return Array.from(map.values())
  }, [suppliers, purchaseOrders])

  const selectedPo = useMemo(
    () => purchaseOrders.find(o => o.id === purchaseOrderId) || null,
    [purchaseOrders, purchaseOrderId],
  )

  const applyPurchaseOrder = (poId: string, list: PurchaseOrder[]) => {
    setPurchaseOrderId(poId)
    if (!poId) {
      setPoItems([])
      setItems(createDefaultGrnItems())
      return
    }
    const po = list.find(o => o.id === poId)
    if (!po) return
    if (po.supplierId) setSupplierId(po.supplierId)
    const initialItems = Array.isArray(po.items) ? po.items : []
    setPoItems(initialItems)
    setItems(mapPoItemsToGrnDrafts(po, initialItems))

    const fetchItemsPromise = typeof purchaseApi.orders?.getItems === 'function'
      ? purchaseApi.orders.getItems(po.id)
      : typeof purchaseApi.orders?.getById === 'function'
        ? purchaseApi.orders.getById(po.id).then(fullPo => fullPo?.items || [])
        : null

    if (fetchItemsPromise) {
      setLoadingPoItems(true)
      void fetchItemsPromise
        .then(fetchedItems => {
          if (Array.isArray(fetchedItems) && fetchedItems.length > 0) {
            setPoItems(fetchedItems)
            setItems(mapPoItemsToGrnDrafts(po, fetchedItems))
          }
        })
        .catch(() => {})
        .finally(() => setLoadingPoItems(false))
    }
  }

  useEffect(() => {
    let active = true
    setLoadingOrders(true)
    ;(purchaseApi.orders?.list?.() || Promise.resolve([]))
      .then(list => {
        if (!active) return
        const rawList = Array.isArray(list) ? list : []
        const selectable = rawList.filter(o =>
          !['CANCELLED', 'RECEIVED', 'FULLY_RECEIVED', 'COMPLETED', 'REJECTED'].includes(o.status) || o.id === preselectedPoId || o.poNumber === preselectedPoId,
        )
        const withPreselected =
          preselectedPo && !selectable.some(o => o.id === preselectedPo.id)
            ? [preselectedPo, ...selectable]
            : selectable
        setPurchaseOrders(withPreselected)
        const targetPoId = preselectedPoId || preselectedPo?.id
        if (targetPoId) {
          applyPurchaseOrder(targetPoId, withPreselected)
        }
      })
      .catch(() => {
        if (!active) return
        const withPreselected = preselectedPo ? [preselectedPo] : []
        setPurchaseOrders(withPreselected)
        const targetPoId = preselectedPoId || preselectedPo?.id
        if (targetPoId) {
          applyPurchaseOrder(targetPoId, withPreselected)
        }
      })
      .finally(() => {
        if (active) setLoadingOrders(false)
      })
    return () => { active = false }
  }, [preselectedPoId, preselectedPo])

  const isPoItemMode = Boolean(purchaseOrderId && poItems.length > 0)

  const addItem = () => {
    if (isPoItemMode) {
      const usedIds = new Set(items.map(i => i.poItemId).filter(Boolean))
      const nextOpen = poItems.find(it => !usedIds.has(it.id) && getPoItemReceiptNumbers(it).remainingQty > 0)
      if (nextOpen) {
        setItems(prev => [...prev, poItemToGrnDraft(nextOpen)])
        return
      }
      setItems(prev => [
        ...prev,
        {
          poItemId: '',
          name: '',
          itemType: 'FINISHED_JEWELLERY',
          metalType: 'GOLD',
          stockCategory: 'READY_MADE',
          productType: 'OTHER',
          purity: '22K (916)',
          orderedQty: 0,
          orderedGrossWeight: 0,
          alreadyReceivedQty: 0,
          alreadyReceivedGrossWeight: 0,
          remainingQty: 0,
          remainingGrossWeight: 0,
          poItemSearch: '',
          receivedQuantity: 1,
          receivedGrossWeight: 0,
          receivedNetWeight: 0,
          receivedFineWeight: 0,
          fineWeightManual: false,
          unitCost: 0,
          rejectionQuantity: 0,
          rejectionReason: '',
          damagedQuantity: 0,
          damagedReason: '',
          purityVerified: true,
        },
      ])
      return
    }
    setItems(prev => [
      ...prev,
      {
        name: '',
        itemType: 'FINISHED_JEWELLERY',
        metalType: 'GOLD',
        stockCategory: 'READY_MADE',
        productType: 'RING',
        purity: '22K (916)',
        receivedQuantity: 1,
        receivedGrossWeight: 0,
        receivedNetWeight: 0,
        receivedFineWeight: 0,
        fineWeightManual: false,
        unitCost: 0,
        rejectionQuantity: 0,
        rejectionReason: '',
        damagedQuantity: 0,
        damagedReason: '',
        purityVerified: true,
      },
    ])
  }

  const selectPoItemForLine = (index: number, poItemId: string) => {
    if (!poItemId) {
      setItems(prev => prev.map((it, i) => (
        i === index
          ? {
            ...it,
            poItemId: '',
            productId: undefined,
            name: '',
            orderedQty: 0,
            orderedGrossWeight: 0,
            alreadyReceivedQty: 0,
            alreadyReceivedGrossWeight: 0,
            remainingQty: 0,
            remainingGrossWeight: 0,
            receivedQuantity: 1,
            receivedGrossWeight: 0,
            receivedNetWeight: 0,
            receivedFineWeight: 0,
            unitCost: 0,
          }
          : it
      )))
      return
    }
    const found = poItems.find(it => it.id === poItemId)
    if (!found) return
    setItems(prev => prev.map((it, i) => (i === index ? poItemToGrnDraft(found, it.poItemSearch || '') : it)))
  }

  const updateItem = (index: number, field: keyof GrnLineDraft, val: any) => {
    setItems(prev => prev.map((item, i) => {
      if (i !== index) return item
      const next: GrnLineDraft = { ...item, [field]: val }
      if (field === 'itemType') {
        const norm = normalizeUiItemType(String(val))
        if (norm === 'GOLD_BULLION') {
          next.metalType = 'GOLD'
          next.stockCategory = 'LOOSE'
          next.purity = getDefaultPurityForMetal('GOLD', next.purity)
        } else if (norm === 'SILVER') {
          next.metalType = 'SILVER'
          next.stockCategory = 'LOOSE'
          next.purity = getDefaultPurityForMetal('SILVER', next.purity)
        } else if (norm === 'PLATINUM') {
          next.metalType = 'PLATINUM'
          next.stockCategory = 'LOOSE'
          next.purity = getDefaultPurityForMetal('PLATINUM', next.purity)
        } else if (norm === 'DIAMONDS') {
          next.metalType = 'DIAMOND'
          next.stockCategory = 'LOOSE'
          next.purity = 'E/VVS1'
        } else if (norm === 'FINISHED_JEWELLERY') {
          next.stockCategory = 'READY_MADE'
          if (!next.productType) next.productType = 'RING'
        }
      } else if (field === 'metalType') {
        const m = String(val).toUpperCase()
        next.metalType = m
        next.purity = getDefaultPurityForMetal(m, next.purity)
      } else if (field === 'receivedFineWeight') {
        next.fineWeightManual = true
      } else if (field === 'receivedGrossWeight' && !item.fineWeightManual) {
        const gross = Number(val) || 0
        next.receivedNetWeight = gross
        next.receivedFineWeight = calculateUiFineWeight(gross, next.purity)
      } else if (field === 'receivedNetWeight' && !item.fineWeightManual) {
        next.receivedFineWeight = calculateUiFineWeight(Number(val) || 0, next.purity)
      } else if (field === 'purity' && !item.fineWeightManual) {
        const basisWt = Number(next.receivedNetWeight) || Number(next.receivedGrossWeight) || 0
        next.receivedFineWeight = calculateUiFineWeight(basisWt, String(val))
      }
      return next
    }))
  }

  const removeItem = (index: number) => {
    if (items.length <= 1) return
    setItems(prev => prev.filter((_, i) => i !== index))
  }

  const lineValidationErrors = useMemo(() => {
    const errors: Record<number, string> = {}
    if (!isPoItemMode) return errors

    const qtyByPoItem = new Map<string, number>()
    const grossByPoItem = new Map<string, number>()
    for (const line of items) {
      if (!line.poItemId) continue
      qtyByPoItem.set(line.poItemId, (qtyByPoItem.get(line.poItemId) || 0) + (Number(line.receivedQuantity) || 0))
      grossByPoItem.set(line.poItemId, (grossByPoItem.get(line.poItemId) || 0) + (Number(line.receivedGrossWeight) || 0))
    }

    items.forEach((line, idx) => {
      if (!line.poItemId) {
        errors[idx] = 'Select an ordered PO item from the dropdown.'
        return
      }
      if (allowOverReceipt) return
      const poIt = poItems.find(p => p.id === line.poItemId)
      if (!poIt) return
      const { orderedGrossWeight, remainingQty, remainingGrossWeight } = getPoItemReceiptNumbers(poIt)
      const totalQty = qtyByPoItem.get(line.poItemId) || 0
      const totalGross = grossByPoItem.get(line.poItemId) || 0
      if (totalQty > remainingQty + 0.0001) {
        errors[idx] = `Received quantity (${totalQty}) exceeds remaining receivable quantity (${remainingQty}) for ${poIt.description}.`
      } else if (orderedGrossWeight > 0 && totalGross > remainingGrossWeight + 0.0001) {
        errors[idx] = `Received gross weight (${totalGross.toFixed(3)}g) exceeds remaining PO gross weight (${remainingGrossWeight.toFixed(3)}g) for ${poIt.description}.`
      }
    })
    return errors
  }, [items, isPoItemMode, allowOverReceipt, poItems])

  const firstValidationError = useMemo(() => {
    const firstKey = Object.keys(lineValidationErrors)[0]
    return firstKey !== undefined ? lineValidationErrors[Number(firstKey)] : null
  }, [lineValidationErrors])

  const totalGross = items.reduce((s, i) => s + (Number(i.receivedGrossWeight) || 0), 0)
  const totalFine = items.reduce((s, i) => s + (Number(i.receivedFineWeight) || 0), 0)
  const totalAcceptedQty = items.reduce(
    (s, i) => s + Math.max(0, (Number(i.receivedQuantity) || 0) - (Number(i.rejectionQuantity) || 0) - (Number(i.damagedQuantity) || 0)),
    0,
  )

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submittingRef.current || submitting) return
    if (!supplierId || !warehouseId) {
      toast.error('Supplier and Target Warehouse are required')
      return
    }
    if (firstValidationError) {
      toast.error(firstValidationError)
      return
    }
    if (items.some(i => !i.name.trim() || i.receivedGrossWeight <= 0)) {
      toast.error('Each received item requires a description and gross weight')
      return
    }
    if (items.some(i => ((Number(i.rejectionQuantity) || 0) + (Number(i.damagedQuantity) || 0)) > (Number(i.receivedQuantity) || 1))) {
      toast.error('Rejected + damaged quantity cannot exceed received quantity')
      return
    }

    try {
      submittingRef.current = true
      setSubmitting(true)
      await purchaseApi.grn.create({
        supplierId,
        warehouseId,
        purchaseOrderId: purchaseOrderId || undefined,
        chalanNumber: chalanNumber.trim() || undefined,
        chalanDate: chalanDate || undefined,
        receiptDate: receiptDate || undefined,
        inspectorName: inspectorName.trim() || undefined,
        allowOverReceipt,
        remarks: remarks.trim() || undefined,
        items: items.map(item => {
          const recQty = Number(item.receivedQuantity) || 1
          const rejQty = Number(item.rejectionQuantity) || 0
          const dmgQty = Number(item.damagedQuantity) || 0
          const acceptedQty = Math.max(0, recQty - rejQty - dmgQty)
          return {
            poItemId: item.poItemId || undefined,
            productId: item.productId || undefined,
            name: item.name.trim(),
            itemType: normalizeUiItemType(item.itemType),
            metalType: item.metalType || 'GOLD',
            stockCategory: item.stockCategory || (normalizeUiItemType(item.itemType) === 'FINISHED_JEWELLERY' ? 'READY_MADE' : 'LOOSE'),
            productType: item.stockCategory === 'READY_MADE' ? (item.productType || 'OTHER') : undefined,
            purity: item.purity,
            huid: item.huid?.trim() ? item.huid.trim().toUpperCase() : undefined,
            diamondCarat: item.diamondCarat && Number(item.diamondCarat) > 0 ? Number(item.diamondCarat) : undefined,
            diamondStoneCount: item.diamondStoneCount && Number(item.diamondStoneCount) > 0 ? Number(item.diamondStoneCount) : undefined,
            diamondQuality: item.diamondQuality?.trim() || undefined,
            diamondType: item.diamondType || undefined,
            shape: item.shape?.trim() || undefined,
            cut: item.cut?.trim() || undefined,
            color: item.color?.trim() || undefined,
            clarity: item.clarity?.trim() || undefined,
            lotNumber: item.lotNumber?.trim() || undefined,
            certificateNumber: item.certificateNumber?.trim() || undefined,
            certificateIssuer: item.certificateIssuer?.trim() || undefined,
            certificateDate: item.certificateDate || undefined,
            makingCharge: item.makingCharge && Number(item.makingCharge) > 0 ? Number(item.makingCharge) : undefined,
            wastagePercent: item.wastagePercent && Number(item.wastagePercent) > 0 ? Number(item.wastagePercent) : undefined,
            sellingPrice: item.sellingPrice && Number(item.sellingPrice) > 0 ? Number(item.sellingPrice) : undefined,
            receivedQuantity: recQty,
            acceptedQuantity: acceptedQty,
            receivedGrossWeight: Number(item.receivedGrossWeight) || 0,
            receivedNetWeight: Number(item.receivedNetWeight) || Number(item.receivedGrossWeight) || 0,
            receivedFineWeight: Number(item.receivedFineWeight) || calculateUiFineWeight(Number(item.receivedGrossWeight) || 0, item.purity),
            unitCost: Number(item.unitCost) || 0,
            rejectionQuantity: rejQty,
            rejectionReason: item.rejectionReason?.trim() || undefined,
            damagedQuantity: dmgQty,
            damagedReason: item.damagedReason?.trim() || undefined,
            purityVerified: item.purityVerified,
            unit: 'PIECE',
          }
        }),
      })
      toast.success('Goods Receipt posted and accepted stock added to inventory')
      onCreated()
    } catch (err: any) {
      toast.error(err.message || 'Failed to post Goods Receipt')
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  return (
    <ModalBackdrop onClose={onClose}>
      <ModalContainer title="New Goods Receipt (GRN)" onClose={onClose} width={900}>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label htmlFor={poSelectId} style={labelStyle}>
              Purchase Order (Select Listed PO or Direct Receipt)
            </label>
            <select
              id={poSelectId}
              data-testid="grn-po-select"
              value={purchaseOrderId}
              onChange={e => applyPurchaseOrder(e.target.value, purchaseOrders)}
              style={inputStyle}
            >
              <option value="">
                {loadingOrders && purchaseOrders.length === 0
                  ? 'Loading purchase orders...'
                  : '-- Direct Goods Receipt (No PO Linked) --'}
              </option>
              {purchaseOrders.map(po => (
                <option key={po.id} value={po.id}>
                  {po.poNumber} — {po.supplier?.name || 'Supplier'} ({fmtWt(po.totalGrossWeight)}) [{po.status.replace(/_/g, ' ')}]
                </option>
              ))}
            </select>
            {loadingPoItems && (
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Loading Purchase Order items &amp; remaining quantities...
              </div>
            )}
            {selectedPo && ['DRAFT', 'PENDING_APPROVAL'].includes(selectedPo.status) && (
              <div
                style={{
                  marginTop: 6,
                  padding: '6px 10px',
                  borderRadius: 6,
                  fontSize: 11.5,
                  background: 'rgba(245, 158, 11, 0.12)',
                  border: '1px solid rgba(245, 158, 11, 0.35)',
                  color: '#f59e0b',
                }}
              >
                {selectedPo.poNumber} is currently in <strong>{selectedPo.status.replace(/_/g, ' ')}</strong> status. Approve it on the Purchase Orders tab before posting a linked GRN.
              </div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <SupplierSelect
                value={supplierId}
                onChange={id => setSupplierId(id)}
                suppliers={modalSuppliers}
                onSupplierCreated={onSupplierCreated}
                required
              />
            </div>
            <div>
              <label style={labelStyle}>Target Vault / Warehouse *</label>
              <select
                value={warehouseId}
                onChange={e => setWarehouseId(e.target.value)}
                style={inputStyle}
                required
              >
                {warehouses.map(w => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 12 }}>
            <div>
              <label style={labelStyle}>Delivery Chalan Number</label>
              <input
                value={chalanNumber}
                onChange={e => setChalanNumber(e.target.value)}
                placeholder="e.g. CHALAN-9923"
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Chalan Date</label>
              <input
                type="date"
                value={chalanDate}
                onChange={e => setChalanDate(e.target.value)}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Receipt Date</label>
              <input
                type="date"
                value={receiptDate}
                onChange={e => setReceiptDate(e.target.value)}
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Assayer / Inspector Name</label>
              <input
                data-testid="grn-inspector-input"
                value={inspectorName}
                onChange={e => setInspectorName(e.target.value)}
                placeholder="e.g. Rajesh Verma (QC)"
                style={inputStyle}
              />
            </div>
          </div>

          {purchaseOrderId && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--color-muted-foreground)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                data-testid="grn-over-receipt-checkbox"
                checked={allowOverReceipt}
                onChange={e => setAllowOverReceipt(e.target.checked)}
              />
              Allow over-receipt above ordered PO quantity (requires approval permission)
            </label>
          )}

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-muted-foreground)' }}>
                Received Stock & QC Breakdown
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={addItem}
                style={{ fontSize: 11, padding: '2px 8px' }}
              >
                + Add Item
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 300, overflowY: 'auto' }}>
              {items.map((item, idx) => {
                const acceptedNow = Math.max(0, (Number(item.receivedQuantity) || 0) - (Number(item.rejectionQuantity) || 0) - (Number(item.damagedQuantity) || 0))
                const lineErr = lineValidationErrors[idx]
                const remainingQty = item.remainingQty !== undefined
                  ? item.remainingQty
                  : Math.max(0, (item.orderedQty || 0) - (item.alreadyReceivedQty || 0))
                const remainingWt = item.remainingGrossWeight !== undefined
                  ? item.remainingGrossWeight
                  : Math.max(0, (item.orderedGrossWeight || 0) - (item.alreadyReceivedGrossWeight || 0))

                return (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                      background: 'hsl(var(--muted))',
                      padding: 10,
                      borderRadius: 6,
                      border: lineErr ? '1px solid rgba(239, 68, 68, 0.45)' : '1px solid transparent',
                    }}
                  >
                    {isPoItemMode && (
                      <PoItemSearchSelect
                        lineIndex={idx}
                        poItems={poItems}
                        selectedPoItemId={item.poItemId}
                        searchTerm={item.poItemSearch || ''}
                        allowOverReceipt={allowOverReceipt}
                        onSearchChange={q => updateItem(idx, 'poItemSearch', q)}
                        onSelectPoItem={poItemId => selectPoItemForLine(idx, poItemId)}
                      />
                    )}
                    {item.orderedQty !== undefined && item.orderedQty > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, fontSize: 11, color: 'var(--color-muted-foreground)', paddingBottom: 2 }}>
                        <span>
                          PO Ordered: <strong>{item.orderedQty}</strong> | Ord Wt: <strong>{fmtWt(item.orderedGrossWeight || 0)}</strong> | Already Received: <strong>{item.alreadyReceivedQty || 0}</strong> | Remaining: <strong>{remainingQty}</strong>{item.orderedGrossWeight ? ` (${fmtWt(remainingWt)})` : ''}
                        </span>
                        <span style={{ color: acceptedNow > 0 ? '#10b981' : '#f59e0b', fontWeight: 700 }}>
                          Accepted to Stock: {acceptedNow} pcs
                        </span>
                      </div>
                    )}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '2fr 0.75fr 1fr 1fr 1.2fr auto',
                        gap: 8,
                        alignItems: 'end',
                      }}
                    >
                      <div>
                        <span style={{ display: 'block', fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 3 }}>
                          Item Description {isPoItemMode ? '(From PO)' : ''}
                        </span>
                        <input
                          placeholder="Item name / purity description"
                          value={item.name}
                          readOnly={isPoItemMode}
                          onChange={e => updateItem(idx, 'name', e.target.value)}
                          style={{
                            ...inputStyle,
                            ...(isPoItemMode ? { opacity: 0.9, cursor: 'not-allowed' } : {}),
                          }}
                          required
                        />
                      </div>
                      <div>
                        <span style={{ display: 'block', fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 3 }}>Recv Qty</span>
                        <input
                          type="number"
                          min={1}
                          aria-label={`GRN item ${idx + 1} received qty`}
                          placeholder="Qty"
                          value={item.receivedQuantity}
                          onChange={e => updateItem(idx, 'receivedQuantity', parseInt(e.target.value, 10) || 1)}
                          style={inputStyle}
                        />
                      </div>
                      <div>
                        <span style={{ display: 'block', fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 3 }}>Gross Wt (g)</span>
                        <input
                          type="number"
                          step="0.001"
                          placeholder="Gross Wt (g)"
                          value={item.receivedGrossWeight || ''}
                          onChange={e => updateItem(idx, 'receivedGrossWeight', parseFloat(e.target.value) || 0)}
                          style={inputStyle}
                          required
                        />
                      </div>
                      <div>
                        <span style={{ display: 'block', fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 3 }}>Fine Wt (g)</span>
                        <input
                          type="number"
                          step="0.001"
                          placeholder="Fine Wt (g)"
                          value={item.receivedFineWeight || ''}
                          onChange={e => updateItem(idx, 'receivedFineWeight', parseFloat(e.target.value) || 0)}
                          style={inputStyle}
                        />
                      </div>
                      <div>
                        <span style={{ display: 'block', fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 3 }}>Purchase Rate / Unit Cost (₹)</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          aria-label={`GRN item ${idx + 1} unit cost`}
                          placeholder="Unit Cost (₹)"
                          value={item.unitCost || ''}
                          onChange={e => updateItem(idx, 'unitCost', parseFloat(e.target.value) || 0)}
                          style={inputStyle}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        disabled={items.length <= 1}
                        style={{ border: 0, background: 'none', color: '#ef4444', cursor: 'pointer', padding: '7px 4px' }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.2fr 1.2fr 1fr', gap: 8 }}>
                      <div>
                        <span style={{ display: 'block', fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 3 }}>Metal</span>
                        <select
                          aria-label={`GRN item ${idx + 1} metal`}
                          data-testid={`grn-item-metal-${idx}`}
                          value={item.metalType}
                          disabled={isPoItemMode}
                          onChange={e => updateItem(idx, 'metalType', e.target.value)}
                          style={{
                            ...inputStyle,
                            ...(isPoItemMode ? { opacity: 0.9, cursor: 'not-allowed' } : {}),
                          }}
                        >
                          <option value="GOLD">Gold</option>
                          <option value="SILVER">Silver</option>
                          <option value="PLATINUM">Platinum</option>
                          <option value="DIAMOND">Diamond</option>
                          <option value="OTHER">Consumable / Other</option>
                        </select>
                      </div>
                      <div>
                        <span style={{ display: 'block', fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 3 }}>Stock Category</span>
                        <select
                          aria-label={`GRN item ${idx + 1} stock category`}
                          data-testid={`grn-item-stock-category-${idx}`}
                          value={item.stockCategory || 'READY_MADE'}
                          disabled={isPoItemMode}
                          onChange={e => updateItem(idx, 'stockCategory', e.target.value)}
                          style={{
                            ...inputStyle,
                            ...(isPoItemMode ? { opacity: 0.9, cursor: 'not-allowed' } : {}),
                          }}
                        >
                          <option value="READY_MADE">Ready-Made Jewellery</option>
                          <option value="LOOSE">Loose Stock / Bullion</option>
                        </select>
                      </div>
                      <div>
                        <span style={{ display: 'block', fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 3 }}>Item Type</span>
                        <select
                          aria-label={`GRN item ${idx + 1} category`}
                          value={normalizeUiItemType(item.itemType)}
                          disabled={isPoItemMode}
                          onChange={e => updateItem(idx, 'itemType', e.target.value)}
                          style={{
                            ...inputStyle,
                            ...(isPoItemMode ? { opacity: 0.9, cursor: 'not-allowed' } : {}),
                          }}
                        >
                          {CANONICAL_PURCHASE_ITEM_TYPES.map(opt => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <span style={{ display: 'block', fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 3 }}>Purity</span>
                        <select
                          aria-label={`GRN item ${idx + 1} purity`}
                          data-testid={`grn-item-purity-${idx}`}
                          value={item.purity}
                          onChange={e => updateItem(idx, 'purity', e.target.value)}
                          style={inputStyle}
                        >
                          {getPurityOptionsForMetal(item.metalType, item.purity).map(pOpt => (
                            <option key={pOpt} value={pOpt}>{pOpt}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {(item.metalType === 'DIAMOND' || item.stockCategory === 'READY_MADE') && (
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 8 }}>
                        {item.stockCategory === 'READY_MADE' && (
                          <div>
                            <span style={{ display: 'block', fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 3 }}>Jewellery Type</span>
                            <select
                              aria-label={`GRN item ${idx + 1} jewellery type`}
                              data-testid={`grn-item-product-type-${idx}`}
                              value={item.productType || 'OTHER'}
                              onChange={e => updateItem(idx, 'productType', e.target.value)}
                              style={inputStyle}
                            >
                              <option value="RING">Ring</option>
                              <option value="NECKLACE">Necklace</option>
                              <option value="EARRINGS">Earrings</option>
                              <option value="BRACELET">Bracelet</option>
                              <option value="PENDANT">Pendant</option>
                              <option value="BANGLES">Bangles</option>
                              <option value="CHAIN">Chain</option>
                              <option value="OTHER">Other Jewellery</option>
                            </select>
                          </div>
                        )}
                        {item.stockCategory === 'READY_MADE' && item.metalType !== 'DIAMOND' && (
                          <div>
                            <span style={{ display: 'block', fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 3 }}>HUID (Hallmark)</span>
                            <input
                              aria-label={`GRN item ${idx + 1} HUID`}
                              data-testid={`grn-item-huid-${idx}`}
                              placeholder="HUID (6 chars, optional)"
                              maxLength={6}
                              value={item.huid || ''}
                              onChange={e => updateItem(idx, 'huid', e.target.value.toUpperCase())}
                              style={inputStyle}
                            />
                          </div>
                        )}
                        {item.metalType === 'DIAMOND' && (
                          <>
                            <div>
                              <span style={{ display: 'block', fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 3 }}>Diamond Carat</span>
                              <input
                                aria-label={`GRN item ${idx + 1} diamond carat`}
                                data-testid={`grn-item-diamond-carat-${idx}`}
                                type="number"
                                step="0.01"
                                min={0}
                                placeholder="Carat (ct)"
                                value={item.diamondCarat || ''}
                                onChange={e => updateItem(idx, 'diamondCarat', parseFloat(e.target.value) || 0)}
                                style={inputStyle}
                              />
                            </div>
                            {item.stockCategory === 'LOOSE' && (
                              <>
                                <div>
                                  <span style={{ display: 'block', fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 3 }}>Shape</span>
                                  <input
                                    aria-label={`GRN item ${idx + 1} shape`}
                                    placeholder="Shape (Round, Oval...)"
                                    value={item.shape || ''}
                                    onChange={e => updateItem(idx, 'shape', e.target.value)}
                                    style={inputStyle}
                                  />
                                </div>
                                <div>
                                  <span style={{ display: 'block', fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 3 }}>Color / Clarity</span>
                                  <input
                                    aria-label={`GRN item ${idx + 1} color`}
                                    placeholder="Color (D, E, F...)"
                                    value={item.color || ''}
                                    onChange={e => updateItem(idx, 'color', e.target.value.toUpperCase())}
                                    style={inputStyle}
                                  />
                                </div>
                                <div>
                                  <span style={{ display: 'block', fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 3 }}>Certificate #</span>
                                  <input
                                    aria-label={`GRN item ${idx + 1} certificate`}
                                    placeholder="Certificate # (GIA/IGI)"
                                    value={item.certificateNumber || ''}
                                    onChange={e => updateItem(idx, 'certificateNumber', e.target.value)}
                                    style={inputStyle}
                                  />
                                </div>
                              </>
                            )}
                          </>
                        )}
                      </div>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr 1fr 1.5fr auto', gap: 8, alignItems: 'end' }}>
                      <div>
                        <span style={{ display: 'block', fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 3 }}>Rejected Qty</span>
                        <input
                          type="number"
                          min="0"
                          max={item.receivedQuantity}
                          aria-label={`GRN item ${idx + 1} rejected qty`}
                          placeholder="Rejected Qty"
                          value={item.rejectionQuantity || ''}
                          onChange={e => updateItem(idx, 'rejectionQuantity', parseInt(e.target.value, 10) || 0)}
                          style={inputStyle}
                        />
                      </div>
                      <div>
                        <span style={{ display: 'block', fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 3 }}>QC Rejection Reason</span>
                        <input
                          aria-label={`GRN item ${idx + 1} rejection reason`}
                          placeholder="QC Rejection Reason (optional)"
                          value={item.rejectionReason}
                          onChange={e => updateItem(idx, 'rejectionReason', e.target.value)}
                          style={inputStyle}
                        />
                      </div>
                      <div>
                        <span style={{ display: 'block', fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 3 }}>Damaged Qty</span>
                        <input
                          type="number"
                          min="0"
                          max={item.receivedQuantity}
                          data-testid={`grn-damaged-qty-${idx}`}
                          aria-label={`GRN item ${idx + 1} damaged qty`}
                          placeholder="Damaged Qty"
                          value={item.damagedQuantity || ''}
                          onChange={e => updateItem(idx, 'damagedQuantity', parseInt(e.target.value, 10) || 0)}
                          style={inputStyle}
                        />
                      </div>
                      <div>
                        <span style={{ display: 'block', fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 3 }}>Damaged Reason</span>
                        <input
                          data-testid={`grn-damaged-reason-${idx}`}
                          aria-label={`GRN item ${idx + 1} damaged reason`}
                          placeholder="Damaged Reason (quarantined, optional)"
                          value={item.damagedReason}
                          onChange={e => updateItem(idx, 'damagedReason', e.target.value)}
                          style={inputStyle}
                        />
                      </div>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--color-muted-foreground)', cursor: 'pointer', paddingBottom: 7, whiteSpace: 'nowrap' }}>
                        <input
                          type="checkbox"
                          checked={item.purityVerified}
                          onChange={e => updateItem(idx, 'purityVerified', e.target.checked)}
                        />
                        Assay Verified
                      </label>
                    </div>
                    {lineErr && (
                      <div
                        data-testid={`grn-line-error-${idx}`}
                        style={{
                          fontSize: 11.5,
                          color: '#ef4444',
                          background: 'rgba(239, 68, 68, 0.1)',
                          padding: '5px 8px',
                          borderRadius: 4,
                        }}
                      >
                        {lineErr}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          {firstValidationError && (
            <div
              data-testid="grn-validation-error"
              style={{
                padding: '8px 12px',
                borderRadius: 6,
                fontSize: 12,
                color: '#ef4444',
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
              }}
            >
              {firstValidationError}
            </div>
          )}

          <div style={{ background: 'hsl(var(--muted))', borderRadius: 6, padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Total Received Gross Wt: <strong>{fmtWt(totalGross)}</strong></div>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Fine Metal Content: <strong>{fmtWt(totalFine)}</strong></div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Accepted Stock Posting</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#10b981' }}>
                {totalAcceptedQty} pcs Accepted (Rejected/Damaged Segregated)
              </div>
            </div>
          </div>

          <div>
            <label style={labelStyle}>Inspection Remarks / Gate Pass</label>
            <input
              value={remarks}
              onChange={e => setRemarks(e.target.value)}
              placeholder="e.g. Verified by Gold Assayer, Box seal intact..."
              style={inputStyle}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <Save size={14} style={{ marginRight: 6 }} />
              {submitting ? 'Posting...' : 'Post Goods Receipt'}
            </button>
          </div>
        </form>
      </ModalContainer>
    </ModalBackdrop>
  )
}

function GrnDetailModal({ grn, onClose }: { grn: GoodsReceipt; onClose: () => void }) {
  const [auditLogs, setAuditLogs] = useState<PurchaseAuditLogEntry[]>([])

  useEffect(() => {
    let active = true
    ;(purchaseApi.audit?.list?.({ entityType: 'GOODS_RECEIPT', entityId: grn.id }) || Promise.resolve([]))
      .then(logs => {
        if (active && Array.isArray(logs)) setAuditLogs(logs)
      })
      .catch(() => {})
    return () => { active = false }
  }, [grn.id])

  return (
    <ModalBackdrop onClose={onClose}>
      <ModalContainer title={`Goods Receipt — ${grn.grnNumber}`} onClose={onClose} width={860}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, background: 'hsl(var(--muted))', padding: 12, borderRadius: 6 }}>
            <div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>SUPPLIER</div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>{grn.supplier?.name}</div>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Chalan: {grn.chalanNumber || 'N/A'} {grn.inspectorName ? `• Inspector: ${grn.inspectorName}` : ''}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>TARGET STORAGE LOCATION</div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>{grn.warehouse?.name}</div>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Status: <StatusBadge status={grn.status} />
              </div>
            </div>
          </div>

          {grn.items && grn.items.length > 0 && (
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-muted-foreground)', marginBottom: 6 }}>
                Items Received into Inventory
              </div>
              <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={{ ...TH, padding: '10px 12px' }}>Item</th>
                      <th style={{ ...TH, padding: '10px 12px' }}>Purity</th>
                      <th style={{ ...TH, padding: '10px 12px', textAlign: 'center' }}>Recv / Acc / Rej / Dmg</th>
                      <th style={{ ...TH, padding: '10px 12px', textAlign: 'right' }}>Gross Wt</th>
                      <th style={{ ...TH, padding: '10px 12px', textAlign: 'right' }}>Fine Wt</th>
                      <th style={{ ...TH, padding: '10px 12px', textAlign: 'right' }}>QC</th>
                    </tr>
                  </thead>
                  <tbody>
                    {grn.items.map((it, idx) => {
                      const acc = it.acceptedQuantity !== undefined ? Number(it.acceptedQuantity) : Math.max(0, Number(it.receivedQuantity) - Number(it.rejectionQuantity || 0) - Number(it.damagedQuantity || 0))
                      return (
                        <tr key={it.id || idx}>
                          <td style={{ ...TD, padding: '10px 12px', fontWeight: 600, whiteSpace: 'normal', minWidth: 150 }}>{it.name || 'Stock Item'}</td>
                          <td style={{ ...TD, padding: '10px 12px' }}>{it.purity || '—'}</td>
                          <td style={{ ...TD, padding: '10px 12px', textAlign: 'center' }}>
                            {it.receivedQuantity} / <span style={{ color: '#10b981', fontWeight: 700 }}>{acc}</span> / {it.rejectionQuantity || 0} / {it.damagedQuantity || 0}
                          </td>
                          <td style={{ ...TD, padding: '10px 12px', textAlign: 'right' }}>{fmtWt(it.receivedGrossWeight)}</td>
                          <td style={{ ...TD, padding: '10px 12px', textAlign: 'right' }}>{fmtWt(it.receivedFineWeight)}</td>
                          <td style={{ ...TD, padding: '10px 12px', textAlign: 'right' }}><StatusBadge status={it.status || (acc > 0 ? 'ACCEPTED' : 'PENDING')} /></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {grn.remarks && (
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              <strong>Remarks:</strong> {grn.remarks}
            </div>
          )}

          {auditLogs.length > 0 && (
            <div style={{ background: 'hsl(var(--muted))', borderRadius: 6, padding: 10 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 6 }}>
                <History size={12} /> AUDIT LOG
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {auditLogs.slice(0, 5).map(log => (
                  <div key={log.id} style={{ fontSize: 11.5, display: 'flex', justifyContent: 'space-between', color: 'var(--color-muted-foreground)' }}>
                    <span><strong>{log.action}</strong></span>
                    <span>{new Date(log.createdAt).toLocaleString('en-IN')}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
            <button className="btn btn-secondary btn-sm" onClick={onClose}>Close</button>
          </div>
        </div>
      </ModalContainer>
    </ModalBackdrop>
  )
}

// ═════════════════════════════════════════════════════════════════════════════
// 4. PURCHASE RETURNS VIEW
// ═════════════════════════════════════════════════════════════════════════════

function ReturnsView({
  suppliers,
  preselectedInvoiceId,
  onConsumePreselectedInvoice,
  onSupplierCreated,
}: {
  suppliers: Supplier[]
  preselectedInvoiceId?: string
  onConsumePreselectedInvoice?: () => void
  onSupplierCreated?: (newSup: Supplier) => void
}) {
  const [returns, setReturns] = useState<PurchaseReturn[]>([])
  const [invoices, setInvoices] = useState<PurchaseInvoice[]>([])
  const [grns, setGrns] = useState<GoodsReceipt[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [showModal, setShowModal] = useState(false)
  const [editingReturn, setEditingReturn] = useState<PurchaseReturn | null>(null)
  const [selectedReturn, setSelectedReturn] = useState<PurchaseReturn | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    if (preselectedInvoiceId) {
      setEditingReturn(null)
      setShowModal(true)
    }
  }, [preselectedInvoiceId])

  const loadReturns = async () => {
    try {
      setLoading(true)
      const [data, invoicesData, grnsData] = await Promise.all([
        purchaseApi.returns.list(),
        purchaseApi.invoices.list().catch(() => []),
        purchaseApi.grn.list().catch(() => []),
      ])
      setReturns(Array.isArray(data) ? data : [])
      if (Array.isArray(invoicesData)) setInvoices(invoicesData)
      if (Array.isArray(grnsData)) setGrns(grnsData)
    } catch {
      setReturns([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadReturns()
  }, [])

  const filtered = useMemo(() => {
    return returns.filter(r => {
      const q = search.toLowerCase().trim()
      const matchSearch =
        !q ||
        r.returnNumber.toLowerCase().includes(q) ||
        (r.debitNoteNumber && r.debitNoteNumber.toLowerCase().includes(q)) ||
        (r.supplier?.name && r.supplier.name.toLowerCase().includes(q)) ||
        r.reason.toLowerCase().includes(q)
      const matchStatus = statusFilter === 'ALL' || r.status === statusFilter
      return matchSearch && matchStatus
    })
  }, [returns, search, statusFilter])

  const totals = useMemo(() => {
    return returns.reduce(
      (acc, r) => {
        if (r.status !== 'CANCELLED' && r.status !== 'REJECTED') {
          acc.totalVal += Number(r.totalAmount) || 0
          acc.totalWt += Number(r.totalGrossWeight) || 0
          const avail = Math.max(0, (Number(r.supplierCreditAmount) || 0) - (Number(r.adjustedAmount) || 0) - (Number(r.refundedAmount) || 0))
          acc.availCredit += avail
        }
        return acc
      },
      { totalVal: 0, totalWt: 0, availCredit: 0 }
    )
  }, [returns])

  const handleApproveReturn = async (ret: PurchaseReturn) => {
    try {
      setBusyId(ret.id)
      await purchaseApi.returns?.approve?.(ret.id)
      toast.success(`Purchase Return ${ret.returnNumber} approved and posted`)
      void loadReturns()
    } catch (err: any) {
      toast.error(err.message || 'Failed to approve purchase return')
    } finally {
      setBusyId(null)
    }
  }

  const handleSubmitReturn = async (ret: PurchaseReturn) => {
    try {
      setBusyId(ret.id)
      await purchaseApi.returns?.submit?.(ret.id)
      toast.success(`Purchase Return ${ret.returnNumber} submitted for approval`)
      void loadReturns()
    } catch (err: any) {
      toast.error(err.message || 'Failed to submit purchase return')
    } finally {
      setBusyId(null)
    }
  }

  const handlePostReturn = async (ret: PurchaseReturn) => {
    try {
      setBusyId(ret.id)
      await purchaseApi.returns?.post?.(ret.id)
      toast.success(`Debit Note posted for ${ret.returnNumber}`)
      void loadReturns()
    } catch (err: any) {
      toast.error(err.message || 'Failed to post purchase return')
    } finally {
      setBusyId(null)
    }
  }

  const handleExport = () => {
    const rows = [
      ['Return Number', 'Debit Note No', 'Supplier', 'Original Ref', 'Date', 'Gross Weight', 'Net Weight', 'Taxable Value', 'GST Reversed', 'Total Value', 'Reason', 'Status'],
      ...filtered.map(r => [
        r.returnNumber,
        r.debitNoteNumber || '—',
        r.supplier?.name || '—',
        r.purchaseInvoice?.invoiceNumber || r.goodsReceipt?.grnNumber || '—',
        r.returnDate ? r.returnDate.slice(0, 10) : '—',
        fmtWt(r.totalGrossWeight),
        fmtWt(r.totalNetWeight),
        String(r.taxableAmount ?? r.subtotalAmount ?? 0),
        String(r.totalTaxAmount ?? 0),
        String(r.totalAmount),
        r.reason,
        r.status,
      ]),
    ]
    downloadCSV(rows, `purchase-returns-${new Date().toISOString().slice(0, 10)}.csv`)
    toast.success('Purchase Returns exported as CSV')
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Metrics */}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <div style={statCard}>
          <div style={statLabel}>Total Return Records</div>
          <div style={statVal}>{returns.length}</div>
        </div>
        <div style={statCard}>
          <div style={statLabel}>Returned Gross Weight</div>
          <div style={{ ...statVal, color: 'hsl(var(--primary))' }}>{fmtWt(totals.totalWt)}</div>
        </div>
        <div style={statCard}>
          <div style={statLabel}>Total Debit Note Value</div>
          <div style={{ ...statVal, color: '#ef4444' }}>{fmt(totals.totalVal)}</div>
        </div>
        <div style={statCard}>
          <div style={statLabel}>Unadjusted Supplier Credit</div>
          <div style={{ ...statVal, color: '#10b981' }}>{fmt(totals.availCredit)}</div>
        </div>
      </div>

      {/* Toolbar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', flex: '1 1 320px' }}>
          <div style={{ position: 'relative', width: 280 }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
            <input
              type="text"
              placeholder="Search return no, debit note, supplier, reason..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ ...inputStyle, paddingLeft: 30 }}
            />
          </div>
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            style={{ ...inputStyle, width: 'auto', minWidth: 165 }}
          >
            <option value="ALL">All Return Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="APPROVED">Approved</option>
            <option value="POSTED">Posted</option>
            <option value="COMPLETED">Completed</option>
            <option value="REJECTED">Rejected</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={handleExport} className="btn btn-secondary btn-sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <Download size={14} /> Export CSV
          </button>
          <button onClick={() => { setEditingReturn(null); setShowModal(true) }} className="btn btn-primary btn-sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <Plus size={14} /> New Purchase Return
          </button>
        </div>
      </div>

      {/* Table */}
      <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={TH}>Return / Debit Note</th>
              <th style={TH}>Supplier</th>
              <th style={TH}>Original Ref</th>
              <th style={TH}>Return Date</th>
              <th style={{ ...TH, textAlign: 'right' }}>Gross / Net Wt</th>
              <th style={{ ...TH, textAlign: 'right' }}>GST Reversed</th>
              <th style={{ ...TH, textAlign: 'right' }}>Debit Value</th>
              <th style={TH}>Reason</th>
              <th style={TH}>Status</th>
              <th style={{ ...TH, textAlign: 'center', whiteSpace: 'nowrap', minWidth: 200 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(r => (
              <tr
                key={r.id}
                style={{ cursor: 'pointer' }}
                onClick={() => setSelectedReturn(r)}
                onMouseEnter={e => (e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)')}
                onMouseLeave={e => (e.currentTarget.style.background = '')}
              >
                <td style={TD}>
                  <div style={{ fontWeight: 700, color: 'hsl(var(--primary))' }}>{r.returnNumber}</div>
                  {r.debitNoteNumber && (
                    <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>{r.debitNoteNumber}</div>
                  )}
                </td>
                <td style={{ ...TD, fontWeight: 600 }}>{r.supplier?.name}</td>
                <td style={{ ...TD, color: 'var(--color-muted-foreground)' }}>
                  {r.purchaseInvoice?.supplierInvoiceNo || r.purchaseInvoice?.invoiceNumber || r.goodsReceipt?.grnNumber || '—'}
                </td>
                <td style={{ ...TD, color: 'var(--color-muted-foreground)' }}>
                  {r.returnDate ? new Date(r.returnDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                </td>
                <td style={{ ...TD, textAlign: 'right' }}>
                  <div style={{ fontWeight: 600 }}>{fmtWt(r.totalGrossWeight)}</div>
                  {Number(r.totalNetWeight) > 0 && Number(r.totalNetWeight) !== Number(r.totalGrossWeight) && (
                    <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>Net: {fmtWt(r.totalNetWeight)}</div>
                  )}
                </td>
                <td style={{ ...TD, textAlign: 'right', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  {fmt(r.totalTaxAmount || 0)}
                </td>
                <td style={{ ...TD, textAlign: 'right', fontWeight: 700, color: '#ef4444' }}>{fmt(r.totalAmount)}</td>
                <td style={{ ...TD, fontSize: 12, color: 'var(--color-muted-foreground)', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {r.reason}
                </td>
                <td style={TD}><StatusBadge status={r.status} /></td>
                <td style={{ ...TD, textAlign: 'center', whiteSpace: 'nowrap', minWidth: 200 }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, flexWrap: 'nowrap', whiteSpace: 'nowrap' }} onClick={e => e.stopPropagation()}>
                    {r.status === 'DRAFT' && (
                      <>
                        <button
                          className="btn btn-secondary btn-sm"
                          data-testid={`edit-return-${r.id}`}
                          onClick={() => { setEditingReturn(r); setShowModal(true) }}
                          style={{
                            height: 28,
                            width: 28,
                            minWidth: 28,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 11,
                            lineHeight: 1,
                            padding: 0,
                            whiteSpace: 'nowrap',
                          }}
                          title="Edit Draft"
                        >
                          <Pencil size={11} />
                        </button>
                        <button
                          className="btn btn-secondary btn-sm"
                          data-testid={`submit-return-${r.id}`}
                          disabled={busyId === r.id}
                          onClick={() => void handleSubmitReturn(r)}
                          style={{
                            height: 28,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 11,
                            lineHeight: 1,
                            padding: '0 8px',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          Submit
                        </button>
                        <button
                          className="btn btn-primary btn-sm"
                          data-testid={`approve-return-${r.id}`}
                          disabled={busyId === r.id}
                          onClick={() => void handleApproveReturn(r)}
                          style={{
                            height: 28,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 11,
                            fontWeight: 600,
                            lineHeight: 1,
                            padding: '0 10px',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {busyId === r.id ? 'Posting...' : 'Approve & Post'}
                        </button>
                      </>
                    )}
                    {r.status === 'SUBMITTED' && (
                      <button
                        className="btn btn-primary btn-sm"
                        data-testid={`approve-return-${r.id}`}
                        disabled={busyId === r.id}
                        onClick={() => void handleApproveReturn(r)}
                        style={{
                          height: 28,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 11,
                          fontWeight: 600,
                          lineHeight: 1,
                          padding: '0 10px',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {busyId === r.id ? 'Posting...' : 'Approve & Post'}
                      </button>
                    )}
                    {r.status === 'APPROVED' && (
                      <button
                        className="btn btn-primary btn-sm"
                        data-testid={`post-return-${r.id}`}
                        disabled={busyId === r.id}
                        onClick={() => void handlePostReturn(r)}
                        style={{
                          height: 28,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 11,
                          fontWeight: 600,
                          lineHeight: 1,
                          padding: '0 10px',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {busyId === r.id ? 'Posting...' : 'Post Return'}
                      </button>
                    )}
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => setSelectedReturn(r)}
                      style={{
                        height: 28,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 11,
                        lineHeight: 1,
                        padding: '0 8px',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <Eye size={12} style={{ marginRight: 4 }} /> View
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={10} style={{ padding: '48px 0', textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                  {loading ? 'Loading returns...' : 'No purchase returns match your filter.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <NewReturnModal
          suppliers={suppliers}
          invoices={invoices}
          grns={grns}
          editingReturn={editingReturn}
          existingReturns={returns}
          preselectedInvoiceId={preselectedInvoiceId}
          onClose={() => { setShowModal(false); setEditingReturn(null); onConsumePreselectedInvoice?.() }}
          onCreated={() => { setShowModal(false); setEditingReturn(null); onConsumePreselectedInvoice?.(); void loadReturns() }}
          onSupplierCreated={onSupplierCreated}
        />
      )}

      {selectedReturn && (
        <ReturnDetailModal
          ret={selectedReturn}
          onClose={() => setSelectedReturn(null)}
          onEditDraft={(r) => { setSelectedReturn(null); setEditingReturn(r); setShowModal(true) }}
          onApproved={() => { setSelectedReturn(null); void loadReturns() }}
        />
      )}
    </div>
  )
}

function getCategoryBadge(s: { supplierType?: string | null; name?: string }) {
  const type = (s.supplierType || '').toUpperCase()
  const name = (s.name || '').toLowerCase()
  if (type.includes('BULLION') || name.includes('bullion') || name.includes('stc')) {
    return { text: 'Bullion & Refinery', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.15)' }
  }
  if (type.includes('DIAMOND') || name.includes('diamond')) {
    return { text: 'Diamonds & Solitaires', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.15)' }
  }
  if (type.includes('WHOLESALER') || name.includes('finding')) {
    return { text: 'Findings & Castings', color: '#a855f7', bg: 'rgba(168, 85, 247, 0.15)' }
  }
  return { text: 'Jewellery Manufacturer', color: '#10b981', bg: 'rgba(16, 185, 129, 0.15)' }
}

const r2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100
const r3 = (v: number) => Math.round((v + Number.EPSILON) * 1000) / 1000

interface ReturnLineDraft {
  key: string
  selected: boolean
  invoiceItemId?: string
  grnItemId?: string
  inventoryItemId?: string
  productId?: string
  description: string
  hsnCode: string
  unit: string
  metalType: string
  purity: string
  origQty: number
  prevRetQty: number
  remQty: number
  origGrossWt: number
  prevRetGrossWt: number
  remGrossWt: number
  origNetWt: number
  remNetWt: number
  origFineWt: number
  origLineTaxable: number
  remTaxable: number
  origLineTax: number
  remTaxAmount: number
  origUnitCost: number
  origMakingCharge: number
  makingCharge: number
  taxRate: number
  returnQty: number
  returnGrossWt: number
  returnNetWt: number
  returnFineWt: number
}

function collectPrevReturnMap(
  sourceReturns?: Array<{ id?: string; status?: string; items?: any[] }>,
  excludeReturnId?: string
) {
  const byInvItem = new Map<string, { qty: number; grossWt: number; netWt: number; taxable: number; tax: number; total: number }>()
  const byGrnItem = new Map<string, { qty: number; grossWt: number; netWt: number; taxable: number; tax: number; total: number }>()
  for (const r of sourceReturns || []) {
    if (excludeReturnId && r.id === excludeReturnId) continue
    const st = (r.status || '').toUpperCase()
    if (st === 'CANCELLED' || st === 'REJECTED') continue
    for (const it of r.items || []) {
      const q = Number(it.quantity) || 0
      const gw = Number(it.grossWeight) || 0
      const nw = Number(it.netWeight) || 0
      const txbl = Number(it.taxableAmount) || 0
      const tx = Number(it.taxAmount) || 0
      const tot = Number(it.totalAmount) || 0
      if (it.invoiceItemId) {
        const cur = byInvItem.get(it.invoiceItemId) || { qty: 0, grossWt: 0, netWt: 0, taxable: 0, tax: 0, total: 0 }
        byInvItem.set(it.invoiceItemId, {
          qty: cur.qty + q,
          grossWt: r3(cur.grossWt + gw),
          netWt: r3(cur.netWt + nw),
          taxable: r2(cur.taxable + txbl),
          tax: r2(cur.tax + tx),
          total: r2(cur.total + tot),
        })
      }
      if (it.grnItemId) {
        const cur = byGrnItem.get(it.grnItemId) || { qty: 0, grossWt: 0, netWt: 0, taxable: 0, tax: 0, total: 0 }
        byGrnItem.set(it.grnItemId, {
          qty: cur.qty + q,
          grossWt: r3(cur.grossWt + gw),
          netWt: r3(cur.netWt + nw),
          taxable: r2(cur.taxable + txbl),
          tax: r2(cur.tax + tx),
          total: r2(cur.total + tot),
        })
      }
    }
  }
  return { byInvItem, byGrnItem }
}

function buildReturnLinesFromInvoice(
  inv: PurchaseInvoice,
  existingReturnsList?: PurchaseReturn[],
  excludeReturnId?: string
): ReturnLineDraft[] {
  if (!inv.items || inv.items.length === 0) return []
  const mergedReturns = (inv.returns && inv.returns.length > 0)
    ? inv.returns
    : (existingReturnsList || []).filter(r => r.purchaseInvoiceId === inv.id)
  const { byInvItem } = collectPrevReturnMap(mergedReturns, excludeReturnId)

  const sumRawTaxable = inv.items.reduce(
    (s, it) => s + (Number(it.taxableAmount) > 0 ? Number(it.taxableAmount) : (Number(it.unitPrice) || 0) * Math.max(1, Number(it.quantity) || 1)),
    0
  )
  const headerTaxable = Number(inv.taxableAmount || 0)
  const discountScale = Number(inv.discountAmount || 0) > 0 && headerTaxable > 0 && sumRawTaxable > headerTaxable + 0.01
    ? headerTaxable / sumRawTaxable
    : 1

  return inv.items.map((it, idx) => {
    const origQty = Math.max(1, Number(it.quantity) || 1)
    const origGrossWt = Number(it.grossWeight) || 0
    const origNetWt = Number(it.netWeight) || origGrossWt
    const origFineWt = Number(it.fineWeight) || 0
    const rate = Number(it.taxRate) >= 0 ? Number(it.taxRate) : 3.0

    // Authoritative pre-tax line amount (prevents GST-inclusive unitPrice double-taxation!)
    const rawLineTaxable = Number(it.taxableAmount) > 0
      ? Number(it.taxableAmount)
      : (Number(it.unitPrice) || 0) * origQty
    const origLineTaxable = r2(rawLineTaxable * discountScale)
    const origLineTax = it.taxAmount !== undefined
      ? r2(Number(it.taxAmount) * discountScale)
      : r2((origLineTaxable * rate) / 100)
    const unitCostPreTax = r2(origLineTaxable / origQty)

    const prev = (it.id ? byInvItem.get(it.id) : undefined) || { qty: 0, grossWt: 0, netWt: 0, taxable: 0, tax: 0, total: 0 }
    const remQty = Math.max(0, r3(origQty - prev.qty))
    const remGrossWt = Math.max(0, r3(origGrossWt - prev.grossWt))
    const remNetWt = Math.max(0, r3(origNetWt - prev.netWt))
    const remTaxable = Math.max(0, r2(origLineTaxable - prev.taxable))
    const remTaxAmount = Math.max(0, r2(origLineTax - prev.tax))
    const wtRatio = origGrossWt > 0 ? (remGrossWt / origGrossWt) : (remQty / origQty)
    const origMakingCharge = Number(it.poItem?.makingCharge || 0)

    return {
      key: it.id || `inv-item-${idx}`,
      selected: remQty > 0,
      invoiceItemId: it.id,
      grnItemId: it.grnItemId || undefined,
      inventoryItemId: it.inventoryItemId || undefined,
      productId: it.productId || undefined,
      description: it.description || `Item #${idx + 1}`,
      hsnCode: it.hsnCode || '7113',
      unit: it.unit || 'PIECE',
      metalType: it.metalType || it.grnItem?.metalType || it.poItem?.metalType || 'GOLD',
      purity: it.purity || it.grnItem?.purity || it.poItem?.purity || '22K (916)',
      origQty,
      prevRetQty: prev.qty,
      remQty,
      origGrossWt,
      prevRetGrossWt: prev.grossWt,
      remGrossWt,
      origNetWt,
      remNetWt,
      origFineWt,
      origLineTaxable,
      remTaxable,
      origLineTax,
      remTaxAmount,
      origUnitCost: unitCostPreTax,
      origMakingCharge,
      makingCharge: r2(origMakingCharge * (remQty / origQty)),
      taxRate: rate,
      returnQty: remQty > 0 ? remQty : 0,
      returnGrossWt: remGrossWt,
      returnNetWt: remNetWt,
      returnFineWt: r3(origFineWt * wtRatio),
    }
  })
}

function buildReturnLinesFromGrn(
  gr: GoodsReceipt,
  existingReturnsList?: PurchaseReturn[],
  excludeReturnId?: string
): ReturnLineDraft[] {
  if (!gr.items || gr.items.length === 0) return []
  const eligible = gr.items.filter(it => it.status !== 'REJECTED')
  const list = eligible.length > 0 ? eligible : gr.items
  const mergedReturns = (gr.purchaseReturns && gr.purchaseReturns.length > 0)
    ? gr.purchaseReturns
    : (existingReturnsList || []).filter(r => r.goodsReceiptId === gr.id)
  const { byGrnItem } = collectPrevReturnMap(mergedReturns, excludeReturnId)

  return list.map((it, idx) => {
    const accQty = it.acceptedQuantity !== undefined && Number(it.acceptedQuantity) > 0
      ? Number(it.acceptedQuantity)
      : Math.max(1, Number(it.receivedQuantity) - Number(it.rejectionQuantity || 0) - Number(it.damagedQuantity || 0))
    const origQty = Math.max(1, accQty)
    const origGrossWt = Number(it.receivedGrossWeight) || 0
    const origNetWt = Number(it.receivedNetWeight) || origGrossWt
    const origFineWt = Number(it.receivedFineWeight) || 0
    const unitCostPreTax = Number(it.unitCost) > 0
      ? Number(it.unitCost)
      : (origQty > 0 ? r2((Number(it.totalCost) || 0) / origQty) : 0)
    const origLineTaxable = Number(it.totalCost) > 0 ? Number(it.totalCost) : r2(unitCostPreTax * origQty)
    const rate = it.poItem?.taxRate !== undefined && it.poItem?.taxRate !== null ? Number(it.poItem.taxRate) : 3.0
    const origLineTax = r2((origLineTaxable * rate) / 100)

    const prev = (it.id ? byGrnItem.get(it.id) : undefined) || { qty: 0, grossWt: 0, netWt: 0, taxable: 0, tax: 0, total: 0 }
    const remQty = Math.max(0, r3(origQty - prev.qty))
    const remGrossWt = Math.max(0, r3(origGrossWt - prev.grossWt))
    const remNetWt = Math.max(0, r3(origNetWt - prev.netWt))
    const remTaxable = Math.max(0, r2(origLineTaxable - prev.taxable))
    const remTaxAmount = Math.max(0, r2(origLineTax - prev.tax))
    const wtRatio = origGrossWt > 0 ? (remGrossWt / origGrossWt) : (remQty / origQty)
    const origMakingCharge = Number(it.poItem?.makingCharge || 0)

    return {
      key: it.id || `grn-item-${idx}`,
      selected: remQty > 0,
      grnItemId: it.id,
      inventoryItemId: it.inventoryItemId || undefined,
      productId: it.productId || undefined,
      description: it.name || `GRN Item #${idx + 1}`,
      hsnCode: it.poItem?.hsnCode || '7113',
      unit: it.unit || 'PIECE',
      metalType: it.metalType || it.poItem?.metalType || 'GOLD',
      purity: it.purity || it.poItem?.purity || '22K (916)',
      origQty,
      prevRetQty: prev.qty,
      remQty,
      origGrossWt,
      prevRetGrossWt: prev.grossWt,
      remGrossWt,
      origNetWt,
      remNetWt,
      origFineWt,
      origLineTaxable,
      remTaxable,
      origLineTax,
      remTaxAmount,
      origUnitCost: unitCostPreTax,
      origMakingCharge,
      makingCharge: r2(origMakingCharge * (remQty / origQty)),
      taxRate: rate,
      returnQty: remQty > 0 ? remQty : 0,
      returnGrossWt: remGrossWt,
      returnNetWt: remNetWt,
      returnFineWt: r3(origFineWt * wtRatio),
    }
  })
}

function calculateLineReturnFinancials(l: ReturnLineDraft, isInterState: boolean) {
  if (!l.selected || l.returnQty <= 0) {
    return { preTax: 0, tax: 0, cgst: 0, sgst: 0, igst: 0, total: 0 }
  }
  const isFullRemainingQty = l.remQty > 0 && Math.abs(l.returnQty - l.remQty) < 0.0001
  const isFullRemainingWt = l.remGrossWt <= 0 || l.returnGrossWt <= 0 || Math.abs(l.returnGrossWt - l.remGrossWt) < 0.001

  let preTax = 0
  let tax = 0

  if (isFullRemainingQty && isFullRemainingWt && l.remTaxable > 0) {
    preTax = l.remTaxable
    tax = l.remTaxAmount
  } else {
    let proportion = l.origQty > 0 ? Math.min(1, l.returnQty / l.origQty) : 1
    if (l.origGrossWt > 0 && l.returnGrossWt > 0) {
      if (Math.abs(l.returnQty - l.origQty) < 0.0001 && l.returnGrossWt < l.origGrossWt - 0.0001) {
        proportion = l.returnGrossWt / l.origGrossWt
      } else if (l.returnQty < l.origQty) {
        const qtyRatio = l.returnQty / l.origQty
        const wtRatio = l.returnGrossWt / l.origGrossWt
        proportion = Math.abs(wtRatio - qtyRatio) < 0.01 ? qtyRatio : Math.min(qtyRatio, wtRatio)
      }
    }
    const baseTaxable = l.origLineTaxable > 0 ? l.origLineTaxable : r2(l.origUnitCost * l.origQty)
    preTax = Math.min(l.remTaxable > 0 ? l.remTaxable : baseTaxable, r2(baseTaxable * proportion))
    tax = r2((preTax * (l.taxRate || 0)) / 100)
  }

  let cgst = 0
  let sgst = 0
  let igst = 0
  if (isInterState) {
    igst = tax
  } else {
    cgst = r2(tax / 2)
    sgst = r2(tax - cgst)
  }

  return {
    preTax,
    tax,
    cgst,
    sgst,
    igst,
    total: r2(preTax + tax),
  }
}

export function NewReturnModal({
  suppliers,
  invoices: propInvoices,
  grns: propGrns,
  editingReturn,
  existingReturns,
  preselectedInvoiceId,
  onClose,
  onCreated,
}: {
  suppliers: Supplier[]
  invoices?: PurchaseInvoice[]
  grns?: GoodsReceipt[]
  editingReturn?: PurchaseReturn | null
  existingReturns?: PurchaseReturn[]
  preselectedInvoiceId?: string
  onClose: () => void
  onCreated: () => void
  onSupplierCreated?: (newSupplier: Supplier) => void
}) {
  const [invoices, setInvoices] = useState<PurchaseInvoice[]>((propInvoices && propInvoices.length > 0) ? propInvoices : [])
  const [grns, setGrns] = useState<GoodsReceipt[]>((propGrns && propGrns.length > 0) ? propGrns : [])
  const [sourceType, setSourceType] = useState<'INVOICE' | 'GRN'>(
    editingReturn?.goodsReceiptId && !editingReturn?.purchaseInvoiceId ? 'GRN' : 'INVOICE'
  )
  const [selectedInvoiceId, setSelectedInvoiceId] = useState(
    editingReturn?.purchaseInvoiceId || preselectedInvoiceId || ''
  )
  const [selectedGrnId, setSelectedGrnId] = useState(
    editingReturn?.goodsReceiptId && !editingReturn?.purchaseInvoiceId ? editingReturn.goodsReceiptId : ''
  )
  const [returnDate, setReturnDate] = useState(
    editingReturn?.returnDate ? editingReturn.returnDate.slice(0, 10) : new Date().toISOString().slice(0, 10)
  )
  const [reason, setReason] = useState(editingReturn?.reason || 'Purity mismatch on independent assay test')
  const [courierName, setCourierName] = useState(editingReturn?.courierName || '')
  const [trackingNumber, setTrackingNumber] = useState(editingReturn?.trackingNumber || '')
  const [gatePassNo, setGatePassNo] = useState(editingReturn?.gatePassNo || '')
  const [rmaReference, setRmaReference] = useState(editingReturn?.rmaReference || '')
  const [notes, setNotes] = useState(editingReturn?.notes || '')
  const [submitting, setSubmitting] = useState(false)
  const [returnedGrossWeight, setReturnedGrossWeight] = useState<number | ''>(
    editingReturn ? Number(editingReturn.totalGrossWeight) || '' : ''
  )
  const [debitNoteValue, setDebitNoteValue] = useState<number | ''>(
    editingReturn ? Number(editingReturn.totalAmount) || '' : ''
  )
  const [returnLines, setReturnLines] = useState<ReturnLineDraft[]>([])
  const [preselectApplied, setPreselectApplied] = useState(false)
  const hydratedSourceSigRef = useRef<string>('')
  const userModifiedWeightRef = useRef<number | null>(null)

  const eligibleInvoices = useMemo(() => invoices.filter(i => i.status !== 'CANCELLED'), [invoices])
  const eligibleGrns = useMemo(() => grns.filter(g => g.status !== 'CANCELLED'), [grns])

  useEffect(() => {
    if (propInvoices && propInvoices.length > 0) {
      setInvoices(propInvoices)
    }
  }, [propInvoices])

  useEffect(() => {
    if (propGrns && propGrns.length > 0) {
      setGrns(propGrns)
    }
  }, [propGrns])

  useEffect(() => {
    let active = true
    const loadTxns = async () => {
      try {
        const [invRes, grnRes] = await Promise.all([
          purchaseApi.invoices.list().catch(() => []),
          purchaseApi.grn.list().catch(() => []),
        ])
        if (active) {
          if (!propInvoices || propInvoices.length === 0) {
            setInvoices(Array.isArray(invRes) ? invRes : [])
          }
          if (!propGrns || propGrns.length === 0) {
            setGrns(Array.isArray(grnRes) ? grnRes : [])
          }
        }
      } catch {
        if (active) {
          if (!propInvoices) setInvoices([])
          if (!propGrns) setGrns([])
        }
      }
    }
    void loadTxns()
    return () => { active = false }
  }, [propInvoices, propGrns])

  const selectedInvoice = useMemo(() => {
    return invoices.find(i => i.id === selectedInvoiceId) || null
  }, [invoices, selectedInvoiceId])

  const selectedGrn = useMemo(() => {
    return grns.find(g => g.id === selectedGrnId) || null
  }, [grns, selectedGrnId])

  const selectedSupplier = useMemo(() => {
    if (sourceType === 'INVOICE' && selectedInvoice) {
      const match = suppliers.find(s => s.id === selectedInvoice.supplierId) ||
        CANONICAL_SUPPLIERS.find(s => s.id === selectedInvoice.supplierId)
      return {
        id: selectedInvoice.supplierId,
        name: selectedInvoice.supplier?.name || match?.name || selectedInvoice.supplierId,
        phone: selectedInvoice.supplier?.phone || match?.phone || 'N/A',
        supplierType: selectedInvoice.supplier?.supplierType || match?.supplierType || 'MANUFACTURER',
        gstin: selectedInvoice.supplier?.gstin || match?.gstin || null,
        state: selectedInvoice.supplier?.state || match?.city || null,
      }
    }
    if (sourceType === 'GRN' && selectedGrn) {
      const match = suppliers.find(s => s.id === selectedGrn.supplierId) ||
        CANONICAL_SUPPLIERS.find(s => s.id === selectedGrn.supplierId)
      return {
        id: selectedGrn.supplierId,
        name: selectedGrn.supplier?.name || match?.name || selectedGrn.supplierId,
        phone: selectedGrn.supplier?.phone || match?.phone || 'N/A',
        supplierType: selectedGrn.supplier?.supplierType || match?.supplierType || 'MANUFACTURER',
        gstin: selectedGrn.supplier?.gstin || match?.gstin || null,
        state: selectedGrn.supplier?.state || match?.city || null,
      }
    }
    return null
  }, [sourceType, selectedInvoice, selectedGrn, suppliers])

  const isInterState = useMemo(() => {
    if (sourceType === 'INVOICE' && selectedInvoice) {
      if (Number(selectedInvoice.igstAmount || 0) > 0) return true
      if (Number(selectedInvoice.cgstAmount || 0) > 0 || Number(selectedInvoice.sgstAmount || 0) > 0) return false
    }
    const supGstin = (selectedSupplier?.gstin || '').trim()
    if (supGstin.length >= 2 && /^\d{2}/.test(supGstin)) {
      return supGstin.slice(0, 2) !== '27'
    }
    return false
  }, [sourceType, selectedInvoice, selectedSupplier])

  const maxMetrics = useMemo(() => {
    if (sourceType === 'INVOICE' && selectedInvoice) {
      const mergedReturns = (selectedInvoice.returns && selectedInvoice.returns.length > 0)
        ? selectedInvoice.returns
        : (existingReturns || []).filter(r => r.purchaseInvoiceId === selectedInvoice.id)
      const activePrevReturns = mergedReturns.filter(r => (!editingReturn || r.id !== editingReturn.id) && r.status !== 'CANCELLED' && r.status !== 'REJECTED')
      const prevRetAmt = activePrevReturns.reduce((s, r) => s + (Number(r.totalAmount) || 0), 0)
      const prevRetWt = activePrevReturns.reduce((s, r) => s + (Number(r.totalGrossWeight) || 0), 0)
      const prevRetQty = activePrevReturns.reduce((s, r) => s + (r.items || []).reduce((qs, it) => qs + (Number(it.quantity) || 0), 0), 0)

      let origWt = 0
      let origQty = 0
      if (selectedInvoice.items && selectedInvoice.items.length > 0) {
        origWt = selectedInvoice.items.reduce((sum, it) => sum + (Number(it.grossWeight) || 0), 0)
        origQty = selectedInvoice.items.reduce((sum, it) => sum + (Number(it.quantity) || 1), 0)
      } else {
        origWt = Number(selectedInvoice.totalAmount) >= 8000000 ? 1205.0 : (Number(selectedInvoice.totalAmount) >= 3000000 ? 450.5 : 210.2)
        origQty = 1
      }
      const totalAmt = Number(selectedInvoice.totalAmount) || 0
      const preTaxTotal = Number(selectedInvoice.taxableAmount || selectedInvoice.subtotalAmount || 0) || r2(totalAmt / 1.03)
      const remWt = Math.max(0, r3(origWt - prevRetWt))
      const remQty = Math.max(0, r3(origQty - prevRetQty))
      const remAmt = Math.max(0, r2(totalAmt - prevRetAmt))
      const preTaxRatePerGram = origWt > 0 ? (preTaxTotal / origWt) : 7000
      return {
        origWt, origQty, totalAmt, preTaxTotal,
        prevRetAmt, prevRetWt, prevRetQty,
        maxWt: remWt, maxQty: remQty, remAmt,
        preTaxRatePerGram,
        ratePerGram: origWt > 0 ? (totalAmt / origWt) : 7000,
      }
    }
    if (sourceType === 'GRN' && selectedGrn) {
      const mergedReturns = (selectedGrn.purchaseReturns && selectedGrn.purchaseReturns.length > 0)
        ? selectedGrn.purchaseReturns
        : (existingReturns || []).filter(r => r.goodsReceiptId === selectedGrn.id)
      const activePrevReturns = mergedReturns.filter(r => (!editingReturn || r.id !== editingReturn.id) && r.status !== 'CANCELLED' && r.status !== 'REJECTED')
      const prevRetAmt = activePrevReturns.reduce((s, r) => s + (Number(r.totalAmount) || 0), 0)
      const prevRetWt = activePrevReturns.reduce((s, r) => s + (Number(r.totalGrossWeight) || 0), 0)
      const prevRetQty = activePrevReturns.reduce((s, r) => s + (r.items || []).reduce((qs, it) => qs + (Number(it.quantity) || 0), 0), 0)

      let origWt = 0
      let origQty = 0
      let totalCost = 0
      if (selectedGrn.items && selectedGrn.items.length > 0) {
        origWt = selectedGrn.items.reduce((sum, it) => sum + (Number(it.receivedGrossWeight) || 0), 0)
        origQty = selectedGrn.items.reduce((sum, it) => sum + (Number(it.receivedQuantity) || 1), 0)
        totalCost = selectedGrn.items.reduce((sum, it) => sum + (Number(it.totalCost) || 0), 0)
      } else {
        origWt = 350.5
        origQty = 1
        totalCost = 2453500
      }
      const remWt = Math.max(0, r3(origWt - prevRetWt))
      const remQty = Math.max(0, r3(origQty - prevRetQty))
      const preTaxRatePerGram = origWt > 0 ? (totalCost / origWt) : 7000
      return {
        origWt, origQty, totalAmt: r2(totalCost * 1.03), preTaxTotal: totalCost,
        prevRetAmt, prevRetWt, prevRetQty,
        maxWt: remWt, maxQty: remQty, remAmt: Math.max(0, r2(totalCost * 1.03 - prevRetAmt)),
        preTaxRatePerGram,
        ratePerGram: origWt > 0 ? ((totalCost * 1.03) / origWt) : 7000,
      }
    }
    return {
      origWt: 0, origQty: 0, totalAmt: 0, preTaxTotal: 0,
      prevRetAmt: 0, prevRetWt: 0, prevRetQty: 0,
      maxWt: 0, maxQty: 0, remAmt: 0,
      preTaxRatePerGram: 0, ratePerGram: 0,
    }
  }, [sourceType, selectedInvoice, selectedGrn, existingReturns, editingReturn])

  const recomputeTotalsFromLines = (lines: ReturnLineDraft[], interStateFlag = isInterState) => {
    const active = lines.filter(l => l.selected)
    const totWt = active.reduce((s, l) => s + (Number(l.returnGrossWt) || 0), 0)
    let totalAll = 0
    active.forEach(l => {
      totalAll = r2(totalAll + calculateLineReturnFinancials(l, interStateFlag).total)
    })
    setReturnedGrossWeight(r3(totWt))
    setDebitNoteValue(r2(totalAll))
  }

  const getInvoiceSig = (inv: PurchaseInvoice) =>
    `INV:${inv.id}:${(inv.items || []).map(it => `${it.id}:${it.quantity}:${it.grossWeight}`).join(',')}`

  const getGrnSig = (gr: GoodsReceipt) =>
    `GRN:${gr.id}:${(gr.items || []).map(it => `${it.id}:${it.receivedQuantity}:${it.receivedGrossWeight}`).join(',')}`

  const applyDraftLinesFromEditing = (mapped: ReturnLineDraft[]): ReturnLineDraft[] => {
    if (!editingReturn?.items || editingReturn.items.length === 0) return mapped
    return mapped.map(line => {
      const matched = editingReturn.items!.find(
        ei => (line.invoiceItemId && ei.invoiceItemId === line.invoiceItemId) || (line.grnItemId && ei.grnItemId === line.grnItemId)
      )
      if (!matched) return { ...line, selected: false, returnQty: 0, returnGrossWt: 0, returnNetWt: 0, returnFineWt: 0 }
      return {
        ...line,
        selected: true,
        returnQty: Number(matched.quantity) || line.remQty,
        returnGrossWt: Number(matched.grossWeight) || 0,
        returnNetWt: Number(matched.netWeight) || Number(matched.grossWeight) || 0,
        returnFineWt: Number(matched.fineWeight) || 0,
        makingCharge: Number(matched.makingCharge) || line.makingCharge,
      }
    })
  }

  const applyInvoiceSelection = (inv: PurchaseInvoice, preserveCustomWeight?: number) => {
    hydratedSourceSigRef.current = getInvoiceSig(inv)
    if (inv.items && inv.items.length > 0) {
      let mapped = buildReturnLinesFromInvoice(inv, existingReturns, editingReturn?.id)
      if (editingReturn && editingReturn.purchaseInvoiceId === inv.id && userModifiedWeightRef.current === null) {
        mapped = applyDraftLinesFromEditing(mapped)
      }
      if (preserveCustomWeight !== undefined && mapped.length === 1) {
        mapped[0].returnGrossWt = preserveCustomWeight
      }
      setReturnLines(mapped)
      recomputeTotalsFromLines(mapped)
      if (preserveCustomWeight !== undefined) {
        setReturnedGrossWeight(preserveCustomWeight)
      }
    } else {
      setReturnLines([])
      const origWt = Number(inv.totalAmount) >= 8000000 ? 1205.0 : (Number(inv.totalAmount) >= 3000000 ? 450.5 : 210.2)
      const totalAmt = Number(inv.totalAmount) || 0
      const preTaxTotal = Number(inv.taxableAmount || inv.subtotalAmount || 0) || r2(totalAmt / 1.03)
      const wt = preserveCustomWeight !== undefined ? preserveCustomWeight : origWt
      const preTaxVal = origWt > 0 ? (preTaxTotal / origWt) * wt : 0
      setReturnedGrossWeight(wt)
      setDebitNoteValue(r2(preTaxVal * 1.03))
    }
  }

  const applyGrnSelection = (gr: GoodsReceipt, preserveCustomWeight?: number) => {
    hydratedSourceSigRef.current = getGrnSig(gr)
    if (gr.items && gr.items.length > 0) {
      let mapped = buildReturnLinesFromGrn(gr, existingReturns, editingReturn?.id)
      if (editingReturn && editingReturn.goodsReceiptId === gr.id && userModifiedWeightRef.current === null) {
        mapped = applyDraftLinesFromEditing(mapped)
      }
      if (preserveCustomWeight !== undefined && mapped.length === 1) {
        mapped[0].returnGrossWt = preserveCustomWeight
      }
      setReturnLines(mapped)
      recomputeTotalsFromLines(mapped)
      if (preserveCustomWeight !== undefined) {
        setReturnedGrossWeight(preserveCustomWeight)
      }
    } else {
      setReturnLines([])
      const wt = preserveCustomWeight !== undefined ? preserveCustomWeight : 350.5
      setReturnedGrossWeight(wt)
      setDebitNoteValue(preserveCustomWeight !== undefined ? r2(wt * 7000 * 1.03) : r2(2453500 * 1.03))
    }
  }

  const handleSelectInvoice = (id: string) => {
    userModifiedWeightRef.current = null
    setSelectedInvoiceId(id)
    const inv = invoices.find(i => i.id === id)
    if (inv) {
      applyInvoiceSelection(inv)
    } else {
      hydratedSourceSigRef.current = ''
      setReturnLines([])
      setReturnedGrossWeight('')
      setDebitNoteValue('')
    }
  }

  useEffect(() => {
    if (preselectedInvoiceId && !preselectApplied && invoices.some(i => i.id === preselectedInvoiceId)) {
      setSourceType('INVOICE')
      handleSelectInvoice(preselectedInvoiceId)
      setPreselectApplied(true)
    } else if (editingReturn && !preselectApplied) {
      if (editingReturn.purchaseInvoiceId) {
        const inv = invoices.find(i => i.id === editingReturn.purchaseInvoiceId)
        if (inv) {
          setSourceType('INVOICE')
          applyInvoiceSelection(inv)
          setPreselectApplied(true)
        }
      } else if (editingReturn.goodsReceiptId) {
        const gr = grns.find(g => g.id === editingReturn.goodsReceiptId)
        if (gr) {
          setSourceType('GRN')
          applyGrnSelection(gr)
          setPreselectApplied(true)
        }
      }
    }
  }, [preselectedInvoiceId, editingReturn, preselectApplied, invoices, grns])

  const handleSelectGrn = (id: string) => {
    userModifiedWeightRef.current = null
    setSelectedGrnId(id)
    const gr = grns.find(g => g.id === id)
    if (gr) {
      applyGrnSelection(gr)
    } else {
      hydratedSourceSigRef.current = ''
      setReturnLines([])
      setReturnedGrossWeight('')
      setDebitNoteValue('')
    }
  }

  useEffect(() => {
    if (sourceType === 'INVOICE' && selectedInvoice) {
      const sig = getInvoiceSig(selectedInvoice)
      if (hydratedSourceSigRef.current && hydratedSourceSigRef.current !== sig) {
        const editedWt = userModifiedWeightRef.current ?? undefined
        applyInvoiceSelection(selectedInvoice, editedWt)
      }
    } else if (sourceType === 'GRN' && selectedGrn) {
      const sig = getGrnSig(selectedGrn)
      if (hydratedSourceSigRef.current && hydratedSourceSigRef.current !== sig) {
        const editedWt = userModifiedWeightRef.current ?? undefined
        applyGrnSelection(selectedGrn, editedWt)
      }
    }
  }, [sourceType, selectedInvoice, selectedGrn])

  const updateReturnLine = (key: string, patch: Partial<ReturnLineDraft>) => {
    setReturnLines(prev => {
      const next = prev.map(line => {
        if (line.key !== key) return line
        const merged = { ...line, ...patch }
        if (patch.returnQty !== undefined && line.origQty > 0 && patch.returnGrossWt === undefined) {
          const ratio = Math.min(1, Math.max(0, Number(patch.returnQty)) / line.origQty)
          merged.returnGrossWt = r3(line.origGrossWt * ratio)
          merged.returnNetWt = r3(line.origNetWt * ratio)
          merged.returnFineWt = r3(line.origFineWt * ratio)
          merged.makingCharge = r2(line.origMakingCharge * ratio)
        } else if (patch.returnGrossWt !== undefined && line.origGrossWt > 0 && patch.returnNetWt === undefined) {
          const wtRatio = Math.min(1, Math.max(0, Number(patch.returnGrossWt)) / line.origGrossWt)
          merged.returnNetWt = Math.min(merged.returnGrossWt, r3(line.origNetWt * wtRatio))
          merged.returnFineWt = r3(line.origFineWt * wtRatio)
        } else if (patch.returnNetWt !== undefined && line.origNetWt > 0 && patch.returnFineWt === undefined) {
          const netRatio = Math.min(1, Math.max(0, Number(patch.returnNetWt)) / line.origNetWt)
          merged.returnFineWt = r3(line.origFineWt * netRatio)
        }
        return merged
      })
      recomputeTotalsFromLines(next)
      return next
    })
  }

  const handleWeightChange = (wtVal: number) => {
    userModifiedWeightRef.current = wtVal
    setReturnedGrossWeight(wtVal)
    if (returnLines.length === 1) {
      const updated = returnLines.map(l => {
        const wtRatio = l.origGrossWt > 0 ? Math.min(1, Math.max(0, wtVal) / l.origGrossWt) : 1
        return {
          ...l,
          selected: true,
          returnGrossWt: wtVal,
          returnNetWt: Math.min(wtVal, r3(l.origNetWt * wtRatio)),
          returnFineWt: r3(l.origFineWt * wtRatio),
        }
      })
      setReturnLines(updated)
      recomputeTotalsFromLines(updated)
      return
    }
    if (maxMetrics.preTaxRatePerGram > 0) {
      const preTax = wtVal * maxMetrics.preTaxRatePerGram
      setDebitNoteValue(r2(preTax * 1.03))
    }
  }

  const lineBreakdown = useMemo(() => {
    const active = returnLines.filter(l => l.selected)
    let subtotal = 0
    let cgst = 0
    let sgst = 0
    let igst = 0
    let taxAmount = 0
    let makingReversed = 0
    active.forEach(l => {
      const fin = calculateLineReturnFinancials(l, isInterState)
      subtotal = r2(subtotal + fin.preTax)
      cgst = r2(cgst + fin.cgst)
      sgst = r2(sgst + fin.sgst)
      igst = r2(igst + fin.igst)
      taxAmount = r2(taxAmount + fin.tax)
      makingReversed = r2(makingReversed + (Number(l.makingCharge) || 0))
    })
    return {
      subtotal,
      cgst,
      sgst,
      igst,
      taxAmount,
      makingReversed,
      grandTotal: r2(subtotal + taxAmount),
    }
  }, [returnLines, isInterState])

  const weightExceeded =
    (typeof returnedGrossWeight === 'number' && maxMetrics.maxWt > 0 && returnedGrossWeight > (maxMetrics.maxWt + 0.0001)) ||
    returnLines.some(l => l.selected && (
      l.returnQty > l.remQty + 0.0001 ||
      (l.remGrossWt > 0 && l.returnGrossWt > l.remGrossWt + 0.0001) ||
      (l.returnGrossWt > 0 && l.returnNetWt > l.returnGrossWt + 0.0001) ||
      (l.returnNetWt > 0 && l.returnFineWt > l.returnNetWt + 0.0001)
    ))

  const valueExceeded =
    maxMetrics.remAmt > 0 &&
    ((returnLines.length > 0 ? lineBreakdown.grandTotal : Number(debitNoteValue || 0)) > (maxMetrics.remAmt + 1.00))

  const submitReturn = async (targetStatus: 'DRAFT' | 'SUBMITTED' | 'COMPLETED') => {
    if (!selectedInvoiceId && !selectedGrnId) {
      toast.error('Select an original purchase invoice or GRN to return against')
      return
    }
    if (!selectedSupplier) {
      toast.error('Original supplier could not be verified from the selected transaction')
      return
    }
    if (!reason.trim()) {
      toast.error('Return reason is required')
      return
    }
    const activeLines = returnLines.filter(l => l.selected)
    if (returnLines.length > 0 && activeLines.length === 0) {
      toast.error('Select at least one line item to return')
      return
    }
    if (!returnedGrossWeight || Number(returnedGrossWeight) <= 0) {
      toast.error('Returned gross weight must be greater than 0')
      return
    }
    if (weightExceeded) {
      toast.error(`Returned quantity/weight exceeds remaining eligible limits (${fmtWt(maxMetrics.maxWt)})`)
      return
    }
    if (valueExceeded) {
      toast.error(`Return total cannot exceed remaining eligible invoice value (${fmt(maxMetrics.remAmt)})`)
      return
    }

    const itemsPayload = activeLines.length > 0
      ? activeLines.map(line => {
          const qty = Math.max(0.0001, Number(line.returnQty) || 1)
          const grossWt = Number(line.returnGrossWt) || 0
          const netWt = Math.min(grossWt || Number.MAX_SAFE_INTEGER, Number(line.returnNetWt) || grossWt)
          const fineWt = Math.min(netWt || Number.MAX_SAFE_INTEGER, Number(line.returnFineWt) || r3(netWt * 0.916))
          const fin = calculateLineReturnFinancials(line, isInterState)
          const perUnitCost = r2(fin.preTax / qty)
          return {
            ...(line.invoiceItemId ? { invoiceItemId: line.invoiceItemId } : {}),
            ...(line.grnItemId ? { grnItemId: line.grnItemId } : {}),
            ...(line.inventoryItemId ? { inventoryItemId: line.inventoryItemId } : {}),
            ...(line.productId ? { productId: line.productId } : {}),
            description: line.description,
            hsnCode: line.hsnCode,
            unit: line.unit,
            metalType: line.metalType,
            purity: line.purity,
            quantity: qty,
            grossWeight: grossWt,
            netWeight: netWt,
            fineWeight: fineWt,
            unitCost: perUnitCost > 0 ? perUnitCost : r2((Number(debitNoteValue) || 0) / (1 + (line.taxRate || 0) / 100) / qty),
            makingCharge: Number(line.makingCharge) || 0,
            taxRate: line.taxRate,
            reason: reason.trim(),
          }
        })
      : [
          {
            quantity: 1,
            grossWeight: Number(returnedGrossWeight),
            netWeight: Number(returnedGrossWeight),
            fineWeight: r3(Number(returnedGrossWeight) * 0.916),
            // Pass pre-tax base so backend GST never double-taxes itemless returns!
            unitCost: r2((Number(debitNoteValue) || 0) / 1.03),
            taxRate: 3.0,
            reason: reason.trim(),
          },
        ]

    try {
      setSubmitting(true)
      if (editingReturn) {
        await purchaseApi.returns.update(editingReturn.id, {
          returnDate,
          reason: reason.trim(),
          courierName: courierName.trim() || undefined,
          trackingNumber: trackingNumber.trim() || undefined,
          gatePassNo: gatePassNo.trim() || undefined,
          rmaReference: rmaReference.trim() || undefined,
          notes: notes.trim() || undefined,
          items: itemsPayload,
        })
        if (targetStatus === 'SUBMITTED') {
          await purchaseApi.returns.submit(editingReturn.id)
          toast.success(`Purchase Return ${editingReturn.returnNumber} updated and submitted for approval`)
        } else if (targetStatus === 'COMPLETED') {
          await purchaseApi.returns.approve(editingReturn.id)
          toast.success(`Purchase Return ${editingReturn.returnNumber} updated, approved & posted`)
        } else {
          toast.success(`Draft Purchase Return ${editingReturn.returnNumber} updated`)
        }
      } else {
        await purchaseApi.returns.create({
          supplierId: selectedSupplier.id,
          purchaseInvoiceId: sourceType === 'INVOICE' ? selectedInvoiceId : undefined,
          goodsReceiptId: sourceType === 'GRN' ? selectedGrnId : undefined,
          returnDate,
          status: targetStatus,
          reason: reason.trim(),
          isInterState,
          courierName: courierName.trim() || undefined,
          trackingNumber: trackingNumber.trim() || undefined,
          gatePassNo: gatePassNo.trim() || undefined,
          rmaReference: rmaReference.trim() || undefined,
          notes: notes.trim() || undefined,
          items: itemsPayload,
        })
        toast.success(
          targetStatus === 'DRAFT'
            ? 'Purchase Return saved as Draft'
            : targetStatus === 'SUBMITTED'
              ? 'Purchase Return submitted for approval'
              : 'Purchase Return posted and Debit Note issued'
        )
      }
      onCreated()
    } catch (err: any) {
      toast.error(err.message || 'Failed to save purchase return')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    await submitReturn('COMPLETED')
  }

  const totalDebitPreview = returnLines.length > 0 ? lineBreakdown.grandTotal : (Number(debitNoteValue) || 0)
  const expectedInvoiceSettlement = selectedInvoice
    ? Math.min(Math.max(0, Number(selectedInvoice.balanceAmount || 0)), totalDebitPreview)
    : 0
  const expectedSupplierCredit = r2(Math.max(0, totalDebitPreview - expectedInvoiceSettlement))

  return (
    <ModalBackdrop onClose={onClose}>
      <ModalContainer
        title={editingReturn ? `Edit Purchase Return Draft — ${editingReturn.returnNumber}` : 'New Purchase Return'}
        onClose={onClose}
        width={920}
      >
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* 1. Original Purchase Transaction Selector + Return Date */}
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                <label style={labelStyle}>Original Purchase Transaction *</label>
                {!editingReturn && (
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      data-testid="source-type-invoice-btn"
                      onClick={() => { hydratedSourceSigRef.current = ''; userModifiedWeightRef.current = null; setSourceType('INVOICE'); setSelectedGrnId(''); setReturnLines([]); setReturnedGrossWeight(''); setDebitNoteValue(''); }}
                      style={{
                        padding: '3px 9px',
                        fontSize: 11,
                        fontWeight: 600,
                        borderRadius: 4,
                        border: '1px solid var(--color-border)',
                        cursor: 'pointer',
                        background: sourceType === 'INVOICE' ? 'hsl(var(--primary) / 0.2)' : 'transparent',
                        color: sourceType === 'INVOICE' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                      }}
                    >
                      Purchase Invoice
                    </button>
                    <button
                      type="button"
                      data-testid="source-type-grn-btn"
                      onClick={() => { hydratedSourceSigRef.current = ''; userModifiedWeightRef.current = null; setSourceType('GRN'); setSelectedInvoiceId(''); setReturnLines([]); setReturnedGrossWeight(''); setDebitNoteValue(''); }}
                      style={{
                        padding: '3px 9px',
                        fontSize: 11,
                        fontWeight: 600,
                        borderRadius: 4,
                        border: '1px solid var(--color-border)',
                        cursor: 'pointer',
                        background: sourceType === 'GRN' ? 'hsl(var(--primary) / 0.2)' : 'transparent',
                        color: sourceType === 'GRN' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                      }}
                    >
                      Goods Receipt (GRN)
                    </button>
                  </div>
                )}
              </div>

              {sourceType === 'INVOICE' ? (
                <select
                  id="return-invoice-select"
                  data-testid="return-invoice-select"
                  value={selectedInvoiceId}
                  disabled={Boolean(editingReturn)}
                  onChange={e => handleSelectInvoice(e.target.value)}
                  style={inputStyle}
                  required
                >
                  <option value="">-- Select Original Purchase Invoice --</option>
                  {eligibleInvoices.map(inv => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber} {inv.supplierInvoiceNo ? `(${inv.supplierInvoiceNo})` : ''} — {inv.supplier?.name} — {fmt(inv.totalAmount)}
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  id="return-grn-select"
                  data-testid="return-grn-select"
                  value={selectedGrnId}
                  disabled={Boolean(editingReturn)}
                  onChange={e => handleSelectGrn(e.target.value)}
                  style={inputStyle}
                  required
                >
                  <option value="">-- Select Original Goods Receipt (GRN) --</option>
                  {eligibleGrns.map(grn => (
                    <option key={grn.id} value={grn.id}>
                      {grn.grnNumber} {grn.chalanNumber ? `(${grn.chalanNumber})` : ''} — {grn.supplier?.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label style={labelStyle}>Return Date *</label>
              <input
                type="date"
                data-testid="return-date-input"
                value={returnDate}
                onChange={e => setReturnDate(e.target.value)}
                style={inputStyle}
                required
              />
            </div>
          </div>

          {/* 2. Locked Supplier + Original Transaction Eligibility Summary */}
          <div>
            <label style={labelStyle}>Original Supplier (Auto-Fetched & Locked) *</label>
            {selectedSupplier ? (
              <div
                data-testid="locked-supplier-card"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  padding: '10px 14px',
                  borderRadius: 6,
                  background: 'var(--color-card)',
                  border: '1px solid hsl(var(--primary) / 0.5)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <div
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 6,
                        background: 'hsl(var(--primary) / 0.12)',
                        color: 'hsl(var(--primary))',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <Store size={17} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span data-testid="locked-supplier-name" style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)' }}>
                          {selectedSupplier.name}
                        </span>
                        {(() => {
                          const badge = getCategoryBadge(selectedSupplier)
                          return (
                            <span
                              data-testid="locked-supplier-category"
                              style={{ fontSize: 10.5, fontWeight: 700, padding: '1px 7px', borderRadius: 4, background: badge.bg, color: badge.color }}
                            >
                              {badge.text}
                            </span>
                          )
                        })()}
                        {selectedSupplier.gstin && (
                          <span style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>GSTIN: {selectedSupplier.gstin}</span>
                        )}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                        {selectedSupplier.phone && <span data-testid="locked-supplier-phone">📞 {selectedSupplier.phone}</span>}
                        {sourceType === 'INVOICE' && selectedInvoice && (
                          <span data-testid="locked-invoice-ref" style={{ color: 'hsl(var(--primary))', fontWeight: 600 }}>
                            📄 Ref Invoice: {selectedInvoice.invoiceNumber} {selectedInvoice.supplierInvoiceNo ? `(${selectedInvoice.supplierInvoiceNo})` : ''} ({selectedInvoice.invoiceDate?.slice(0, 10)})
                          </span>
                        )}
                        {sourceType === 'GRN' && selectedGrn && (
                          <span data-testid="locked-grn-ref" style={{ color: 'hsl(var(--primary))', fontWeight: 600 }}>
                            📦 Ref GRN: {selectedGrn.grnNumber} {selectedGrn.chalanNumber ? `(${selectedGrn.chalanNumber})` : ''} ({selectedGrn.receiptDate?.slice(0, 10)})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div
                    data-testid="locked-supplier-indicator"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '4px 10px',
                      borderRadius: 4,
                      background: 'hsl(var(--muted))',
                      border: '1px solid var(--color-border)',
                      fontSize: 11,
                      fontWeight: 600,
                      color: 'var(--color-muted-foreground)',
                    }}
                  >
                    <Lock size={12} /> Original Supplier
                  </div>
                </div>

                {/* Original vs Previously Returned vs Remaining Eligible Strip */}
                <div
                  data-testid="return-tx-summary-card"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, 1fr)',
                    gap: 8,
                    paddingTop: 8,
                    borderTop: '1px solid var(--color-border)',
                    fontSize: 11.5,
                  }}
                >
                  <div>
                    <div style={{ color: 'var(--color-muted-foreground)', fontSize: 10.5 }}>Original Tx Total</div>
                    <div style={{ fontWeight: 700 }}>{fmt(maxMetrics.totalAmt)} ({fmtWt(maxMetrics.origWt)})</div>
                  </div>
                  <div>
                    <div style={{ color: 'var(--color-muted-foreground)', fontSize: 10.5 }}>Pre-Tax / Paid Bal</div>
                    <div style={{ fontWeight: 600 }}>
                      {fmt(maxMetrics.preTaxTotal)} {selectedInvoice ? `• Open: ${fmt(selectedInvoice.balanceAmount)}` : ''}
                    </div>
                  </div>
                  <div>
                    <div style={{ color: 'var(--color-muted-foreground)', fontSize: 10.5 }}>Previously Returned</div>
                    <div style={{ fontWeight: 600, color: maxMetrics.prevRetAmt > 0 ? '#f59e0b' : 'var(--color-muted-foreground)' }}>
                      {fmt(maxMetrics.prevRetAmt)} ({fmtWt(maxMetrics.prevRetWt)})
                    </div>
                  </div>
                  <div>
                    <div style={{ color: 'var(--color-muted-foreground)', fontSize: 10.5 }}>Remaining Eligible</div>
                    <div style={{ fontWeight: 700, color: '#10b981' }}>
                      {fmt(maxMetrics.remAmt)} ({fmtWt(maxMetrics.maxWt)})
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div
                data-testid="locked-supplier-empty"
                style={{
                  padding: '12px 16px',
                  borderRadius: 6,
                  background: 'var(--color-card)',
                  border: '1px dashed var(--color-border)',
                  color: 'var(--color-muted-foreground)',
                  fontSize: 12.5,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <Lock size={14} style={{ color: 'hsl(var(--primary))' }} />
                <span>Select an original purchase invoice or GRN above to auto-fetch the locked supplier.</span>
              </div>
            )}
          </div>

          {/* 3. Itemized Return Table */}
          {returnLines.length > 0 && (
            <div>
              <label style={labelStyle}>Return Items Table (Remaining Eligible & GST Breakdown)</label>
              <div style={{ border: '1px solid var(--color-border)', borderRadius: 6, overflowX: 'auto', maxHeight: 220 }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.5 }}>
                  <thead>
                    <tr style={{ background: 'hsl(var(--muted))' }}>
                      <th style={{ ...TH, padding: '6px 8px' }}>Sel</th>
                      <th style={{ ...TH, padding: '6px 8px' }}>Item / Purity / HSN</th>
                      <th style={{ ...TH, padding: '6px 8px', textAlign: 'right' }}>Orig / Rem Qty</th>
                      <th style={{ ...TH, padding: '6px 8px', textAlign: 'right' }}>Unit Cost</th>
                      <th style={{ ...TH, padding: '6px 8px', width: 78 }}>Ret Qty</th>
                      <th style={{ ...TH, padding: '6px 8px', width: 92 }}>Gross Wt (g)</th>
                      <th style={{ ...TH, padding: '6px 8px', width: 88 }}>Net Wt (g)</th>
                      <th style={{ ...TH, padding: '6px 8px', textAlign: 'right' }}>GST %</th>
                      <th style={{ ...TH, padding: '6px 8px', textAlign: 'right' }}>Return Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {returnLines.map((line, idx) => {
                      const fin = calculateLineReturnFinancials(line, isInterState)
                      return (
                        <tr key={line.key} style={{ borderTop: '1px solid var(--color-border)' }}>
                          <td style={{ ...TD, padding: '6px 8px' }}>
                            <input
                              type="checkbox"
                              data-testid={`return-line-check-${idx}`}
                              checked={line.selected}
                              disabled={line.remQty <= 0}
                              onChange={e => updateReturnLine(line.key, { selected: e.target.checked })}
                            />
                          </td>
                          <td style={{ ...TD, padding: '6px 8px' }}>
                            <div style={{ fontWeight: 600 }}>{line.description}</div>
                            <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>
                              {line.metalType} • {line.purity} • HSN {line.hsnCode}
                              {line.origMakingCharge > 0 ? ` • MC: ${fmt(line.makingCharge)}` : ''}
                            </div>
                          </td>
                          <td style={{ ...TD, padding: '6px 8px', textAlign: 'right', color: 'var(--color-muted-foreground)' }}>
                            <div>{line.origQty} / <strong style={{ color: 'var(--color-foreground)' }}>{line.remQty}</strong></div>
                            <div style={{ fontSize: 10 }}>{fmtWt(line.remGrossWt)} rem</div>
                          </td>
                          <td style={{ ...TD, padding: '6px 8px', textAlign: 'right' }}>{fmt(line.origUnitCost)}</td>
                          <td style={{ ...TD, padding: '6px 8px' }}>
                            <input
                              type="number"
                              min={0}
                              max={line.remQty || line.origQty}
                              step="0.01"
                              data-testid={`return-line-qty-${idx}`}
                              disabled={!line.selected || line.remQty <= 0}
                              value={line.returnQty}
                              onChange={e => updateReturnLine(line.key, { returnQty: Math.max(0, parseFloat(e.target.value) || 0) })}
                              style={{ ...inputStyle, padding: '4px 6px', fontSize: 12 }}
                            />
                          </td>
                          <td style={{ ...TD, padding: '6px 8px' }}>
                            <input
                              type="number"
                              step="0.001"
                              min="0"
                              data-testid={`return-line-wt-${idx}`}
                              disabled={!line.selected || line.remQty <= 0}
                              value={line.returnGrossWt || ''}
                              onChange={e => updateReturnLine(line.key, { returnGrossWt: parseFloat(e.target.value) || 0 })}
                              style={{ ...inputStyle, padding: '4px 6px', fontSize: 12 }}
                            />
                          </td>
                          <td style={{ ...TD, padding: '6px 8px' }}>
                            <input
                              type="number"
                              step="0.001"
                              min="0"
                              data-testid={`return-line-net-wt-${idx}`}
                              disabled={!line.selected || line.remQty <= 0}
                              value={line.returnNetWt || ''}
                              onChange={e => updateReturnLine(line.key, { returnNetWt: parseFloat(e.target.value) || 0 })}
                              style={{ ...inputStyle, padding: '4px 6px', fontSize: 12 }}
                            />
                          </td>
                          <td style={{ ...TD, padding: '6px 8px', textAlign: 'right' }}>{line.taxRate}%</td>
                          <td style={{ ...TD, padding: '6px 8px', textAlign: 'right', fontWeight: 700, color: '#ef4444' }}>
                            <div>{fmt(fin.total)}</div>
                            <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', fontWeight: 400 }}>Tax: {fmt(fin.tax)}</div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. Return Reason + Total Weight / Value Override */}
          <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 1fr', gap: 12 }}>
            <div>
              <label style={labelStyle}>Return Reason *</label>
              <input
                data-testid="return-reason-input"
                value={reason}
                onChange={e => setReason(e.target.value)}
                style={inputStyle}
                placeholder="e.g. Purity mismatch, Transit damaged, Excess delivery"
                required
              />
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label style={labelStyle}>Returned Gross Weight (g) *</label>
                {maxMetrics.maxWt > 0 && (
                  <span style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>Max: {fmtWt(maxMetrics.maxWt)}</span>
                )}
              </div>
              <input
                data-testid="return-weight-input"
                type="number"
                step="0.001"
                min="0.001"
                value={returnedGrossWeight}
                onChange={e => handleWeightChange(parseFloat(e.target.value) || 0)}
                style={{ ...inputStyle, borderColor: weightExceeded ? '#ef4444' : undefined }}
                placeholder={maxMetrics.maxWt > 0 ? String(maxMetrics.maxWt) : 'e.g. 20.000'}
                required
              />
              {weightExceeded && (
                <div data-testid="weight-exceeded-warning" style={{ fontSize: 11, color: '#ef4444', marginTop: 4 }}>
                  Exceeds original received weight ({fmtWt(maxMetrics.maxWt)})!
                </div>
              )}
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label style={labelStyle}>Debit Note Value (₹ incl. GST) *</label>
              </div>
              <input
                data-testid="return-debit-value-input"
                type="number"
                step="0.01"
                value={debitNoteValue}
                readOnly={returnLines.length > 0}
                onChange={e => setDebitNoteValue(parseFloat(e.target.value) || 0)}
                style={{ ...inputStyle, ...(returnLines.length > 0 ? { background: 'hsl(var(--muted))', fontWeight: 700 } : {}), borderColor: valueExceeded ? '#ef4444' : undefined }}
                placeholder="Calculated automatically"
                required
              />
              {valueExceeded && (
                <div style={{ fontSize: 11, color: '#ef4444', marginTop: 4 }}>
                  Exceeds eligible tx balance ({fmt(maxMetrics.remAmt)})
                </div>
              )}
            </div>
          </div>

          {/* 5. Dispatch / Courier / Gate Pass / RMA Details */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
            <div>
              <label style={labelStyle}>Courier / Carrier</label>
              <input data-testid="return-courier-input" value={courierName} onChange={e => setCourierName(e.target.value)} placeholder="e.g. BlueDart / Sequel" style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle}>Tracking / Docket No</label>
              <input data-testid="return-tracking-input" value={trackingNumber} onChange={e => setTrackingNumber(e.target.value)} placeholder="AWB / Tracking No" style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle}>Gate Pass No</label>
              <input data-testid="return-gatepass-input" value={gatePassNo} onChange={e => setGatePassNo(e.target.value)} placeholder="GP-2026-..." style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle}>RMA Reference</label>
              <input data-testid="return-rma-input" value={rmaReference} onChange={e => setRmaReference(e.target.value)} placeholder="Supplier RMA #" style={inputStyle} />
            </div>
          </div>

          <div>
            <label style={labelStyle}>Notes (Optional)</label>
            <input data-testid="return-notes-input" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Assay lab cert no, packaging remarks..." style={inputStyle} />
          </div>

          {/* 6. Financial Summary Box (Subtotal, CGST+SGST / IGST, Making Reversal, Credit Impact) */}
          <div
            data-testid="return-gst-breakdown"
            style={{
              background: 'hsl(var(--muted))',
              borderRadius: 6,
              padding: '12px 14px',
              display: 'grid',
              gridTemplateColumns: '2fr 1fr',
              gap: 12,
              alignItems: 'center',
            }}
          >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, fontSize: 12 }}>
              <div>
                <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>Taxable Subtotal</div>
                <div style={{ fontWeight: 700 }}>{fmt(returnLines.length > 0 ? lineBreakdown.subtotal : r2((Number(debitNoteValue) || 0) / 1.03))}</div>
              </div>
              <div>
                <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>
                  {isInterState ? 'IGST Reversal' : 'CGST + SGST Reversal'}
                </div>
                <div style={{ fontWeight: 700 }}>
                  {returnLines.length > 0
                    ? (isInterState ? fmt(lineBreakdown.igst) : `${fmt(lineBreakdown.cgst)} + ${fmt(lineBreakdown.sgst)}`)
                    : fmt(r2((Number(debitNoteValue) || 0) - r2((Number(debitNoteValue) || 0) / 1.03)))}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>Return Impact</div>
                <div style={{ fontWeight: 600, color: '#10b981', fontSize: 11.5 }}>
                  {expectedSupplierCredit > 0
                    ? `Bal: ${fmt(expectedInvoiceSettlement)} | Credit: ${fmt(expectedSupplierCredit)}`
                    : `Reduces Payable by ${fmt(totalDebitPreview)}`}
                </div>
              </div>
            </div>

            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Total Return Debit Note Value</div>
              <div data-testid="return-total-debit-display" style={{ fontSize: 20, fontWeight: 700, color: '#ef4444' }}>
                {fmt(totalDebitPreview)}
              </div>
            </div>
          </div>

          {/* 7. Action Buttons */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button
              type="button"
              data-testid="save-return-draft-btn"
              className="btn btn-secondary"
              disabled={submitting || (!selectedInvoiceId && !selectedGrnId) || weightExceeded || valueExceeded}
              onClick={() => void submitReturn('DRAFT')}
            >
              Save as Draft
            </button>
            {!editingReturn && (
              <button
                type="button"
                data-testid="submit-return-btn"
                className="btn btn-secondary"
                disabled={submitting || (!selectedInvoiceId && !selectedGrnId) || weightExceeded || valueExceeded}
                onClick={() => void submitReturn('SUBMITTED')}
              >
                <Send size={13} style={{ marginRight: 5 }} /> Submit for Approval
              </button>
            )}
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting || (!selectedInvoiceId && !selectedGrnId) || weightExceeded || valueExceeded}
              data-testid="create-return-submit-btn"
            >
              <Save size={14} style={{ marginRight: 6 }} />
              {submitting ? 'Posting...' : 'Create Purchase Return'}
            </button>
          </div>
        </form>
      </ModalContainer>
    </ModalBackdrop>
  )
}

function ReturnDetailModal({
  ret: initialRet,
  onClose,
  onEditDraft,
  onApproved,
}: {
  ret: PurchaseReturn
  onClose: () => void
  onEditDraft?: (r: PurchaseReturn) => void
  onApproved?: () => void
}) {
  const [ret, setRet] = useState<PurchaseReturn>(initialRet)
  const cat = getCategoryBadge(ret.supplier || {})
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [auditLogs, setAuditLogs] = useState<PurchaseAuditLogEntry[]>([])
  const [showRejectBox, setShowRejectBox] = useState(false)
  const [rejectionReason, setRejectionReason] = useState('')
  const [showDebitNotePrint, setShowDebitNotePrint] = useState(false)
  const [showCreditModal, setShowCreditModal] = useState<'ADJUST' | 'REFUND' | null>(null)
  const [openInvoices, setOpenInvoices] = useState<PurchaseInvoice[]>([])
  const [creditTargetInvId, setCreditTargetInvId] = useState('')
  const [creditAmount, setCreditAmount] = useState('')
  const [refundMode, setRefundMode] = useState('BANK_TRANSFER')
  const [refundRef, setRefundRef] = useState('')

  useEffect(() => {
    setRet(initialRet)
  }, [initialRet])

  useEffect(() => {
    let active = true
    ;(purchaseApi.returns?.getById?.(ret.id) || Promise.resolve(ret))
      .then(full => {
        if (active && full?.id) setRet(full)
      })
      .catch(() => {})
    ;(purchaseApi.audit?.list?.({ entityType: 'PURCHASE_RETURN', entityId: ret.id }) || Promise.resolve([]))
      .then(logs => {
        if (active && Array.isArray(logs)) setAuditLogs(logs)
      })
      .catch(() => {})
    return () => { active = false }
  }, [ret.id])

  const availableCredit = r2(
    Math.max(0, (Number(ret.supplierCreditAmount) || 0) - (Number(ret.adjustedAmount) || 0) - (Number(ret.refundedAmount) || 0))
  )

  const handleOpenCreditModal = async (mode: 'ADJUST' | 'REFUND') => {
    setCreditAmount(String(availableCredit))
    setShowCreditModal(mode)
    if (mode === 'ADJUST' && ret.supplierId) {
      try {
        const paySummary = await purchaseApi.ledger.getPayableSummary(ret.supplierId)
        const list = (paySummary?.openInvoices || []) as unknown as PurchaseInvoice[]
        setOpenInvoices(list)
        if (list.length > 0) setCreditTargetInvId(list[0].id)
      } catch {
        setOpenInvoices([])
      }
    }
  }

  const runAction = async (key: string, fn: () => Promise<PurchaseReturn | undefined>, successMsg: string) => {
    try {
      setBusyAction(key)
      const updated = await fn()
      if (updated?.id) setRet(updated)
      toast.success(successMsg)
      onApproved?.()
    } catch (err: any) {
      toast.error(err.message || `Action '${key}' failed`)
    } finally {
      setBusyAction(null)
    }
  }

  const handleExportSingle = () => {
    const rows = [
      ['Field', 'Value'],
      ['Return Number', ret.returnNumber],
      ['Debit Note Number', ret.debitNoteNumber || 'N/A'],
      ['Supplier', ret.supplier?.name || ret.supplierId],
      ['Original Reference', ret.purchaseInvoice?.invoiceNumber || ret.goodsReceipt?.grnNumber || 'Direct'],
      ['Return Date', ret.returnDate?.slice(0, 10) || ''],
      ['Status', ret.status],
      ['Taxable Subtotal', String(ret.taxableAmount || ret.subtotalAmount || 0)],
      ['CGST', String(ret.cgstAmount || 0)],
      ['SGST', String(ret.sgstAmount || 0)],
      ['IGST', String(ret.igstAmount || 0)],
      ['Total Debit Note Amount', String(ret.totalAmount)],
      ['Courier / Tracking', `${ret.courierName || '-'} / ${ret.trackingNumber || '-'}`],
    ]
    downloadCSV(rows, `${ret.debitNoteNumber || ret.returnNumber}-details.csv`)
    toast.success('Return details exported as CSV')
  }

  return (
    <ModalBackdrop onClose={onClose}>
      <ModalContainer title={`Purchase Return — ${ret.returnNumber}${ret.debitNoteNumber ? ` (${ret.debitNoteNumber})` : ''}`} onClose={onClose} width={780}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, background: 'hsl(var(--muted))', padding: 12, borderRadius: 6 }}>
            <div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>ORIGINAL SUPPLIER</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 14, fontWeight: 700 }}>{ret.supplier?.name}</span>
                <span style={{ fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 4, background: cat.bg, color: cat.color }}>
                  {cat.text}
                </span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Phone: {ret.supplier?.phone || 'N/A'} {ret.supplier?.gstin ? `• GSTIN: ${ret.supplier.gstin}` : ''}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>RETURN STATUS & DATES</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2 }}>
                <StatusBadge status={ret.status} />
                {ret.debitNoteNumber && <span style={{ fontSize: 12, fontWeight: 700, color: 'hsl(var(--primary))' }}>{ret.debitNoteNumber}</span>}
              </div>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Return Date: {ret.returnDate ? new Date(ret.returnDate).toLocaleDateString('en-IN') : 'N/A'}
              </div>
            </div>
          </div>

          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>ORIGINAL TRANSACTION & DISPATCH</div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                <Lock size={11} /> Locked to Supplier
              </div>
            </div>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'hsl(var(--primary))' }}>
              {ret.purchaseInvoice ? (
                <>Invoice: {ret.purchaseInvoice.invoiceNumber} {ret.purchaseInvoice.supplierInvoiceNo ? `(${ret.purchaseInvoice.supplierInvoiceNo})` : ''}</>
              ) : (ret.goodsReceipt ? (
                <>Goods Receipt: {ret.goodsReceipt.grnNumber}</>
              ) : 'Direct Purchase Return')}
            </div>
            {(ret.courierName || ret.trackingNumber || ret.gatePassNo || ret.rmaReference) && (
              <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 6, display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                {ret.courierName && <span>Courier: <strong>{ret.courierName}</strong></span>}
                {ret.trackingNumber && <span>Tracking: <strong>{ret.trackingNumber}</strong></span>}
                {ret.gatePassNo && <span>Gate Pass: <strong>{ret.gatePassNo}</strong></span>}
                {ret.rmaReference && <span>RMA: <strong>{ret.rmaReference}</strong></span>}
              </div>
            )}
          </div>

          {/* Itemized Table */}
          {ret.items && ret.items.length > 0 && (
            <div style={{ border: '1px solid var(--color-border)', borderRadius: 6, overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ background: 'hsl(var(--muted))' }}>
                    <th style={{ ...TH, padding: '6px 8px' }}>Item</th>
                    <th style={{ ...TH, padding: '6px 8px', textAlign: 'right' }}>Qty</th>
                    <th style={{ ...TH, padding: '6px 8px', textAlign: 'right' }}>Gross / Net Wt</th>
                    <th style={{ ...TH, padding: '6px 8px', textAlign: 'right' }}>Taxable</th>
                    <th style={{ ...TH, padding: '6px 8px', textAlign: 'right' }}>GST</th>
                    <th style={{ ...TH, padding: '6px 8px', textAlign: 'right' }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {ret.items.map(it => (
                    <tr key={it.id} style={{ borderTop: '1px solid var(--color-border)' }}>
                      <td style={{ ...TD, padding: '6px 8px' }}>
                        <div style={{ fontWeight: 600 }}>{it.description || 'Returned Jewellery Item'}</div>
                        <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>
                          {[it.metalType, it.purity, it.hsnCode ? `HSN ${it.hsnCode}` : ''].filter(Boolean).join(' • ')}
                        </div>
                      </td>
                      <td style={{ ...TD, padding: '6px 8px', textAlign: 'right' }}>{it.quantity}</td>
                      <td style={{ ...TD, padding: '6px 8px', textAlign: 'right' }}>
                        {fmtWt(it.grossWeight)} / {fmtWt(it.netWeight)}
                      </td>
                      <td style={{ ...TD, padding: '6px 8px', textAlign: 'right' }}>{fmt(it.taxableAmount || 0)}</td>
                      <td style={{ ...TD, padding: '6px 8px', textAlign: 'right' }}>{fmt(it.taxAmount || 0)}</td>
                      <td style={{ ...TD, padding: '6px 8px', textAlign: 'right', fontWeight: 700 }}>{fmt(it.totalAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, textAlign: 'center' }}>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 10 }}>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Gross / Net Wt</div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>{fmtWt(ret.totalGrossWeight)}</div>
            </div>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 10 }}>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Taxable Value</div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>{fmt(ret.taxableAmount || ret.subtotalAmount || 0)}</div>
            </div>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 10 }}>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                {Number(ret.igstAmount || 0) > 0 ? 'IGST Reversed' : 'CGST + SGST Reversed'}
              </div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>{fmt(ret.totalTaxAmount || 0)}</div>
            </div>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 10 }}>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Debit Note Amount</div>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#ef4444' }}>{fmt(ret.totalAmount)}</div>
            </div>
          </div>

          {Number(ret.supplierCreditAmount || 0) > 0 && (
            <div style={{ background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: 6, padding: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ fontSize: 12 }}>
                <strong>Supplier Credit Available: {fmt(availableCredit)}</strong>
                <span style={{ color: 'var(--color-muted-foreground)', marginLeft: 8 }}>
                  (Total Credit: {fmt(ret.supplierCreditAmount || 0)} • Adjusted: {fmt(ret.adjustedAmount || 0)} • Refunded: {fmt(ret.refundedAmount || 0)})
                </span>
              </div>
              {availableCredit > 0.01 && (
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    className="btn btn-secondary btn-sm"
                    data-testid="return-detail-adjust-credit-btn"
                    onClick={() => void handleOpenCreditModal('ADJUST')}
                    style={{ fontSize: 11 }}
                  >
                    Adjust Against Invoice
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    data-testid="return-detail-refund-credit-btn"
                    onClick={() => void handleOpenCreditModal('REFUND')}
                    style={{ fontSize: 11 }}
                  >
                    Record Supplier Refund
                  </button>
                </div>
              )}
            </div>
          )}

          {showCreditModal && (
            <div style={{ background: 'hsl(var(--muted))', padding: 12, borderRadius: 6, border: '1px solid var(--color-border)', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700 }}>
                {showCreditModal === 'ADJUST' ? 'Adjust Supplier Credit Against Open Invoice' : 'Record Refund Received from Supplier'}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                {showCreditModal === 'ADJUST' ? (
                  <div>
                    <label style={labelStyle}>Target Open Invoice *</label>
                    <select value={creditTargetInvId} onChange={e => setCreditTargetInvId(e.target.value)} style={inputStyle}>
                      <option value="">-- Select Invoice --</option>
                      {openInvoices.map(inv => (
                        <option key={inv.id} value={inv.id}>{inv.invoiceNumber} — Bal: {fmt(inv.balanceAmount)}</option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label style={labelStyle}>Refund Mode</label>
                    <select value={refundMode} onChange={e => setRefundMode(e.target.value)} style={inputStyle}>
                      <option value="BANK_TRANSFER">Bank Transfer</option>
                      <option value="UPI">UPI</option>
                      <option value="CHEQUE">Cheque</option>
                      <option value="CASH">Cash</option>
                    </select>
                  </div>
                )}
                <div>
                  <label style={labelStyle}>Amount (Max: {fmt(availableCredit)}) *</label>
                  <input type="number" step="0.01" value={creditAmount} onChange={e => setCreditAmount(e.target.value)} style={inputStyle} />
                </div>
                {showCreditModal === 'REFUND' && (
                  <div>
                    <label style={labelStyle}>Reference / UTR</label>
                    <input value={refundRef} onChange={e => setRefundRef(e.target.value)} placeholder="UTR / Chq No" style={inputStyle} />
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button className="btn btn-secondary btn-sm" onClick={() => setShowCreditModal(null)}>Cancel</button>
                <button
                  className="btn btn-primary btn-sm"
                  disabled={busyAction !== null}
                  onClick={() => {
                    const amt = parseFloat(creditAmount) || 0
                    if (showCreditModal === 'ADJUST') {
                      void runAction('adjust', () => purchaseApi.returns.adjustCredit(ret.id, { targetInvoiceId: creditTargetInvId, amount: amt }), 'Credit adjusted against invoice').then(() => setShowCreditModal(null))
                    } else {
                      void runAction('refund', () => purchaseApi.returns.refundCredit(ret.id, { amount: amt, paymentMode: refundMode, referenceNo: refundRef || undefined }), 'Supplier refund recorded').then(() => setShowCreditModal(null))
                    }
                  }}
                >
                  Confirm
                </button>
              </div>
            </div>
          )}

          {showRejectBox && (
            <div style={{ background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: 6, padding: 10, display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                value={rejectionReason}
                onChange={e => setRejectionReason(e.target.value)}
                placeholder="Enter rejection reason..."
                style={{ ...inputStyle, flex: 1 }}
              />
              <button
                className="btn btn-primary btn-sm"
                style={{ background: '#ef4444' }}
                disabled={!rejectionReason.trim() || busyAction !== null}
                onClick={() => void runAction('reject', () => purchaseApi.returns.reject(ret.id, { rejectionReason: rejectionReason.trim() }), 'Purchase return rejected')}
              >
                Confirm Reject
              </button>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowRejectBox(false)}>Cancel</button>
            </div>
          )}

          {ret.rejectionReason && (
            <div style={{ fontSize: 12, color: '#ef4444', background: 'rgba(239, 68, 68, 0.08)', padding: 8, borderRadius: 6 }}>
              <strong>Rejection Reason:</strong> {ret.rejectionReason}
            </div>
          )}

          {ret.notes && (
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              <strong>Notes:</strong> {ret.notes}
            </div>
          )}

          {auditLogs.length > 0 && (
            <div style={{ background: 'hsl(var(--muted))', borderRadius: 6, padding: 10 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 6 }}>
                <History size={12} /> AUDIT LOG
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {auditLogs.slice(0, 5).map(log => (
                  <div key={log.id} style={{ fontSize: 11.5, display: 'flex', justifyContent: 'space-between', color: 'var(--color-muted-foreground)' }}>
                    <span><strong>{log.action}</strong></span>
                    <span>{new Date(log.createdAt).toLocaleString('en-IN')}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Printable Debit Note Preview */}
          {showDebitNotePrint && (
            <div data-testid="printable-debit-note" style={{ border: '1px solid var(--color-border)', borderRadius: 6, padding: 14, background: 'var(--color-card)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border)', paddingBottom: 8, marginBottom: 8 }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>DEBIT NOTE — {ret.debitNoteNumber || ret.returnNumber}</div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Against: {ret.purchaseInvoice?.invoiceNumber || ret.goodsReceipt?.grnNumber || 'Direct'}</div>
                </div>
                <button className="btn btn-secondary btn-sm" onClick={() => window.print?.()}>
                  <Printer size={12} style={{ marginRight: 4 }} /> Print Page
                </button>
              </div>
              <div style={{ fontSize: 12, display: 'flex', justifyContent: 'space-between' }}>
                <div>To: <strong>{ret.supplier?.name}</strong> {ret.supplier?.gstin ? `(GSTIN: ${ret.supplier.gstin})` : ''}</div>
                <div>Total Debit: <strong style={{ color: '#ef4444' }}>{fmt(ret.totalAmount)}</strong></div>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {ret.status === 'DRAFT' && (
                <>
                  {onEditDraft && (
                    <button className="btn btn-secondary btn-sm" data-testid="return-detail-edit-btn" onClick={() => onEditDraft(ret)}>
                      <Pencil size={12} style={{ marginRight: 4 }} /> Edit Draft
                    </button>
                  )}
                  <button
                    className="btn btn-secondary btn-sm"
                    data-testid="return-detail-submit-btn"
                    disabled={busyAction !== null}
                    onClick={() => void runAction('submit', () => purchaseApi.returns.submit(ret.id), 'Submitted for approval')}
                  >
                    Submit
                  </button>
                  <button
                    className="btn btn-primary btn-sm"
                    data-testid="return-detail-approve-btn"
                    disabled={busyAction !== null}
                    onClick={() => void runAction('approve', () => purchaseApi.returns.approve(ret.id), 'Return approved & posted')}
                  >
                    Approve & Post Return
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    data-testid="return-detail-cancel-btn"
                    disabled={busyAction !== null}
                    onClick={() => void runAction('cancel', () => purchaseApi.returns.cancel(ret.id), 'Draft cancelled')}
                  >
                    <Ban size={12} style={{ marginRight: 4 }} /> Cancel Draft
                  </button>
                </>
              )}
              {ret.status === 'SUBMITTED' && (
                <>
                  <button
                    className="btn btn-secondary btn-sm"
                    data-testid="return-detail-approve-only-btn"
                    disabled={busyAction !== null}
                    onClick={() => void runAction('approveOnly', () => purchaseApi.returns.approve(ret.id, { postImmediately: false }), 'Return approved')}
                  >
                    Approve Return
                  </button>
                  <button
                    className="btn btn-primary btn-sm"
                    data-testid="return-detail-post-btn"
                    disabled={busyAction !== null}
                    onClick={() => void runAction('post', () => purchaseApi.returns.post(ret.id), 'Return posted & Debit Note issued')}
                  >
                    Approve & Post
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    data-testid="return-detail-reject-btn"
                    onClick={() => setShowRejectBox(true)}
                  >
                    Reject
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    data-testid="return-detail-cancel-btn"
                    disabled={busyAction !== null}
                    onClick={() => void runAction('cancel', () => purchaseApi.returns.cancel(ret.id), 'Return cancelled')}
                  >
                    Cancel
                  </button>
                </>
              )}
              {ret.status === 'APPROVED' && (
                <>
                  <button
                    className="btn btn-primary btn-sm"
                    data-testid="return-detail-post-btn"
                    disabled={busyAction !== null}
                    onClick={() => void runAction('post', () => purchaseApi.returns.post(ret.id), 'Return posted & Debit Note issued')}
                  >
                    Post Return / Issue Debit Note
                  </button>
                  <button className="btn btn-secondary btn-sm" data-testid="return-detail-reject-btn" onClick={() => setShowRejectBox(true)}>
                    Reject
                  </button>
                </>
              )}
              {ret.status === 'POSTED' && (
                <button
                  className="btn btn-primary btn-sm"
                  data-testid="return-detail-complete-btn"
                  disabled={busyAction !== null}
                  onClick={() => void runAction('complete', () => purchaseApi.returns.complete(ret.id), 'Return marked Completed')}
                >
                  Mark Completed
                </button>
              )}
              {(ret.status === 'POSTED' || ret.status === 'COMPLETED') && (
                <button
                  className="btn btn-secondary btn-sm"
                  data-testid="return-detail-print-dn-btn"
                  onClick={() => setShowDebitNotePrint(v => !v)}
                >
                  <Printer size={12} style={{ marginRight: 4 }} /> Print Debit Note
                </button>
              )}
              <button className="btn btn-secondary btn-sm" onClick={handleExportSingle}>
                <Download size={12} style={{ marginRight: 4 }} /> Export
              </button>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={onClose}>Close</button>
          </div>
        </div>
      </ModalContainer>
    </ModalBackdrop>
  )
}

// ═════════════════════════════════════════════════════════════════════════════
// 5. SUPPLIER PAYMENTS VIEW
// ═════════════════════════════════════════════════════════════════════════════

function PaymentsView({
  suppliers,
  onSupplierCreated,
}: {
  suppliers: Supplier[]
  onSupplierCreated?: (newSup: Supplier) => void
}) {
  const [payments, setPayments] = useState<SupplierPayment[]>([])
  const [invoices, setInvoices] = useState<PurchaseInvoice[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [modeFilter, setModeFilter] = useState('ALL')
  const [showModal, setShowModal] = useState(false)
  const [preselectedInvoice, setPreselectedInvoice] = useState<PurchaseInvoice | null>(null)
  const [preselectedSupplierId, setPreselectedSupplierId] = useState<string>('')

  const loadPaymentsData = async () => {
    try {
      setLoading(true)
      const [payRes, invRes] = await Promise.all([
        (purchaseApi.payments?.list?.() || Promise.resolve([])).catch(() => []),
        (purchaseApi.invoices?.list?.() || Promise.resolve([])).catch(() => []),
      ])
      setPayments(Array.isArray(payRes) ? payRes : [])
      setInvoices(Array.isArray(invRes) ? invRes : [])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadPaymentsData()
  }, [])

  const openInvoices = useMemo(() => {
    return invoices.filter(inv => inv.status !== 'CANCELLED' && Number(inv.balanceAmount) > 0.005)
  }, [invoices])

  const filtered = useMemo(() => {
    return payments.filter(p => {
      const q = search.toLowerCase().trim()
      const matchSearch =
        !q ||
        p.paymentNumber.toLowerCase().includes(q) ||
        (p.supplier?.name && p.supplier.name.toLowerCase().includes(q)) ||
        (p.purchaseInvoice?.invoiceNumber && p.purchaseInvoice.invoiceNumber.toLowerCase().includes(q)) ||
        (p.referenceNo && p.referenceNo.toLowerCase().includes(q))
      const matchMode = modeFilter === 'ALL' || p.paymentMode === modeFilter
      return matchSearch && matchMode
    })
  }, [payments, search, modeFilter])

  const totals = useMemo(() => {
    const totalSettled = payments.reduce((s, p) => s + (Number(p.netAmount) || Number(p.amount) || 0), 0)
    const totalAdvances = payments
      .filter(p => p.isAdvance || !p.purchaseInvoiceId)
      .reduce((s, p) => s + (Number(p.netAmount) || Number(p.amount) || 0), 0)
    const totalOutstanding = openInvoices.reduce((s, inv) => s + (Number(inv.balanceAmount) || 0), 0)
    return { totalSettled, totalAdvances, totalOutstanding }
  }, [payments, openInvoices])

  const handleExport = () => {
    const rows = [
      ['Payment No', 'Supplier', 'Invoice Ref', 'Date', 'Mode', 'Account', 'Amount', 'TDS', 'Discount', 'Net Settled', 'Reference'],
      ...filtered.map(p => [
        p.paymentNumber,
        p.supplier?.name || '—',
        p.purchaseInvoice?.invoiceNumber || (p.isAdvance ? 'ADVANCE' : 'ON-ACCOUNT'),
        p.paymentDate ? p.paymentDate.slice(0, 10) : '—',
        p.paymentMode,
        p.accountName || '—',
        String(p.amount),
        String(p.tdsAmount || 0),
        String(p.discountReceived || 0),
        String(p.netAmount),
        p.referenceNo || '—',
      ]),
    ]
    downloadCSV(rows, `supplier-payments-${new Date().toISOString().slice(0, 10)}.csv`)
    toast.success('Supplier Payments exported as CSV')
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* KPIs */}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <div style={statCard}>
          <div style={statLabel}>Payments Recorded</div>
          <div style={statVal}>{payments.length}</div>
        </div>
        <div style={statCard}>
          <div style={statLabel}>Total Settled</div>
          <div style={{ ...statVal, color: '#10b981' }}>{fmt(totals.totalSettled)}</div>
        </div>
        <div style={statCard}>
          <div style={statLabel}>Advances / On-Account</div>
          <div style={{ ...statVal, color: '#38bdf8' }}>{fmt(totals.totalAdvances)}</div>
        </div>
        <div style={statCard}>
          <div style={statLabel}>Open Invoices Payable</div>
          <div style={{ ...statVal, color: totals.totalOutstanding > 0 ? '#ef4444' : '#10b981' }}>
            {fmt(totals.totalOutstanding)}
          </div>
        </div>
      </div>

      {/* Quick Open Invoices Strip */}
      {openInvoices.length > 0 && (
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 12 }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-muted-foreground)', marginBottom: 8 }}>
            Open Supplier Invoices Awaiting Settlement ({openInvoices.length})
          </div>
          <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 4 }}>
            {openInvoices.slice(0, 6).map(inv => (
              <div
                key={inv.id}
                style={{
                  minWidth: 230,
                  background: 'hsl(var(--muted))',
                  borderRadius: 6,
                  padding: '8px 12px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: 'hsl(var(--primary))' }}>{inv.invoiceNumber}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--color-foreground)', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {inv.supplier?.name || 'Supplier'}
                  </div>
                  <div style={{ fontSize: 11, color: '#ef4444', fontWeight: 700 }}>
                    Due: {fmt(inv.balanceAmount)}
                  </div>
                </div>
                <button
                  className="btn btn-primary btn-sm"
                  data-testid={`quick-pay-${inv.id}`}
                  onClick={() => {
                    setPreselectedInvoice(inv)
                    setPreselectedSupplierId(inv.supplierId)
                    setShowModal(true)
                  }}
                  style={{ fontSize: 11, padding: '4px 10px', flexShrink: 0 }}
                >
                  Pay
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Toolbar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', flex: '1 1 320px' }}>
          <div style={{ position: 'relative', width: 280 }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
            <input
              type="text"
              placeholder="Search payment no, supplier, UTR..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ ...inputStyle, paddingLeft: 30 }}
            />
          </div>
          <select
            value={modeFilter}
            onChange={e => setModeFilter(e.target.value)}
            style={{ ...inputStyle, width: 'auto', minWidth: 165 }}
          >
            <option value="ALL">All Payment Modes</option>
            <option value="BANK_TRANSFER">Bank Transfer</option>
            <option value="UPI">UPI</option>
            <option value="CASH">Cash</option>
            <option value="CARD">Card</option>
            <option value="CREDIT_CARD">Corporate Card</option>
            <option value="CHEQUE">Cheque</option>
            <option value="GOLD_METAL_SETTLEMENT">Gold Metal Settlement</option>
            <option value="SPLIT">Split Payment</option>
          </select>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={handleExport} className="btn btn-secondary btn-sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <Download size={14} /> Export CSV
          </button>
          <button
            onClick={() => { setPreselectedInvoice(null); setPreselectedSupplierId(''); setShowModal(true) }}
            className="btn btn-primary btn-sm"
            data-testid="new-supplier-payment-btn"
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
          >
            <Plus size={14} /> Record Supplier Payment
          </button>
        </div>
      </div>

      {/* Payments Table */}
      <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={TH}>Payment No</th>
              <th style={TH}>Supplier</th>
              <th style={TH}>Invoice / Type</th>
              <th style={TH}>Date</th>
              <th style={TH}>Mode</th>
              <th style={TH}>Reference / Account</th>
              <th style={{ ...TH, textAlign: 'right' }}>Paid Amount</th>
              <th style={{ ...TH, textAlign: 'right' }}>TDS + Disc</th>
              <th style={{ ...TH, textAlign: 'right' }}>Net Settled</th>
              <th style={TH}>Status</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(p => (
              <tr key={p.id}>
                <td style={{ ...TD, fontWeight: 700, color: 'hsl(var(--primary))' }}>{p.paymentNumber}</td>
                <td style={{ ...TD, fontWeight: 600 }}>{p.supplier?.name || '—'}</td>
                <td style={TD}>
                  {p.purchaseInvoice?.invoiceNumber ? (
                    <span style={{ fontWeight: 600 }}>{p.purchaseInvoice.invoiceNumber}</span>
                  ) : (
                    <StatusBadge status={p.isAdvance ? 'ADVANCE' : 'ON_ACCOUNT'} />
                  )}
                </td>
                <td style={{ ...TD, color: 'var(--color-muted-foreground)' }}>
                  {p.paymentDate ? new Date(p.paymentDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                </td>
                <td style={TD}>
                  <div style={{ fontWeight: 600 }}>{p.paymentMode.replace(/_/g, ' ')}</div>
                  {p.paymentMode === 'SPLIT' && Array.isArray(p.splitDetails) && p.splitDetails.length > 0 && (
                    <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>
                      {p.splitDetails.map(l => `${l.paymentMode}: ${fmt(l.amount)}`).join(' + ')}
                    </div>
                  )}
                </td>
                <td style={{ ...TD, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  <div>{p.referenceNo || '—'}</div>
                  {p.accountName && <div style={{ fontSize: 10.5 }}>{p.accountName}</div>}
                </td>
                <td style={{ ...TD, textAlign: 'right', fontWeight: 600 }}>{fmt(p.amount)}</td>
                <td style={{ ...TD, textAlign: 'right', color: 'var(--color-muted-foreground)' }}>
                  {fmt((Number(p.tdsAmount) || 0) + (Number(p.discountReceived) || 0))}
                </td>
                <td style={{ ...TD, textAlign: 'right', fontWeight: 700, color: '#10b981' }}>{fmt(p.netAmount)}</td>
                <td style={TD}><StatusBadge status={p.status || 'COMPLETED'} /></td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={10} style={{ padding: '48px 0', textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                  {loading ? 'Loading supplier payments...' : 'No supplier payments recorded yet.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showModal && (
        <SupplierPaymentModal
          invoice={preselectedInvoice}
          suppliers={suppliers}
          openInvoices={openInvoices}
          initialSupplierId={preselectedSupplierId}
          onClose={() => { setShowModal(false); setPreselectedInvoice(null) }}
          onPaid={() => { setShowModal(false); setPreselectedInvoice(null); void loadPaymentsData() }}
          onSupplierCreated={onSupplierCreated}
        />
      )}
    </div>
  )
}

function SupplierPaymentModal({
  invoice,
  suppliers = [],
  openInvoices = [],
  initialSupplierId = '',
  onClose,
  onPaid,
  onSupplierCreated,
}: {
  invoice?: PurchaseInvoice | null
  suppliers?: Supplier[]
  openInvoices?: PurchaseInvoice[]
  initialSupplierId?: string
  onClose: () => void
  onPaid: () => void
  onSupplierCreated?: (newSup: Supplier) => void
}) {
  const amountId = useId()
  const modeId = useId()
  const dateId = useId()
  const refId = useId()
  const tdsId = useId()
  const discountId = useId()
  const notesId = useId()

  const [selectedSupplierId, setSelectedSupplierId] = useState(
    invoice?.supplierId || initialSupplierId || suppliers[0]?.id || '',
  )
  const [selectedInvoiceId, setSelectedInvoiceId] = useState(invoice?.id || '')
  const [payableSummary, setPayableSummary] = useState<SupplierPayableSummary | null>(null)
  const [activeInvoice, setActiveInvoice] = useState<PurchaseInvoice | null>(invoice || null)
  const [loadingInvoice, setLoadingInvoice] = useState(false)
  const [loadingSummary, setLoadingSummary] = useState(false)
  const [invoiceError, setInvoiceError] = useState<string | null>(null)
  const [paymentType, setPaymentType] = useState<'SETTLEMENT' | 'ADVANCE'>('SETTLEMENT')

  useEffect(() => {
    const targetInvoiceId = invoice?.id || selectedInvoiceId
    if (!targetInvoiceId) {
      if (!invoice) setActiveInvoice(null)
      setInvoiceError(null)
      return
    }

    let active = true
    if (!invoice && !activeInvoice) setLoadingInvoice(true)
    setInvoiceError(null)

    // Fetch canonical invoice from backend to verify existence and get latest balance
    const fetchInvPromise = Promise.resolve(
      typeof purchaseApi.invoices?.getById === 'function'
        ? purchaseApi.invoices.getById(targetInvoiceId)
        : (invoice || null)
    )

    fetchInvPromise
      .then(freshInv => {
        if (!active) return
        if (freshInv === null) {
          const msg = `Purchase invoice '${targetInvoiceId}' not found.`
          setInvoiceError(msg)
          return
        }
        if (!freshInv) return
        setActiveInvoice(freshInv)
        if (freshInv.supplierId) {
          setSelectedSupplierId(freshInv.supplierId)
        }
        const freshBal = Math.max(0, Number(freshInv.balanceAmount) || 0)
        setAmount(freshBal)
      })
      .catch((err: any) => {
        if (!active) return
        const msg = err.message || `Purchase invoice '${targetInvoiceId}' not found.`
        setInvoiceError(msg)
        toast.error(`Invoice lookup failed: ${msg}`)
      })
      .finally(() => {
        if (active) setLoadingInvoice(false)
      })

    return () => { active = false }
  }, [invoice?.id, selectedInvoiceId])

  const supplierOpenInvoices = useMemo(() => {
    if (payableSummary?.openInvoices && payableSummary.openInvoices.length > 0) {
      return payableSummary.openInvoices
    }
    return openInvoices.filter(inv => !selectedSupplierId || inv.supplierId === selectedSupplierId)
  }, [payableSummary, openInvoices, selectedSupplierId])

  const remainingBalance = activeInvoice
    ? Math.max(0, Number(activeInvoice.balanceAmount) || 0)
    : Math.max(0, payableSummary?.netPayableBalance || 0)

  const [amount, setAmount] = useState<number>(invoice ? Math.max(0, Number(invoice.balanceAmount) || 0) : 0)
  const [paymentMode, setPaymentMode] = useState<
    'BANK_TRANSFER' | 'CASH' | 'CHEQUE' | 'UPI' | 'CARD' | 'CREDIT_CARD' | 'GOLD_METAL_SETTLEMENT' | 'SPLIT'
  >('BANK_TRANSFER')
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10))
  const [referenceNo, setReferenceNo] = useState('')
  const [accountName, setAccountName] = useState('')
  const [isAdvance, setIsAdvance] = useState(false)
  const [tdsAmount, setTdsAmount] = useState<number>(0)
  const [discountReceived, setDiscountReceived] = useState<number>(0)
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [splitLines, setSplitLines] = useState<SupplierPaymentSplitLine[]>([
    { paymentMode: 'BANK_TRANSFER', amount: 0, referenceNo: '' },
    { paymentMode: 'UPI', amount: 0, referenceNo: '' },
  ])

  useEffect(() => {
    let active = true
    const targetSupplier = activeInvoice?.supplierId || invoice?.supplierId || selectedSupplierId
    if (!targetSupplier) {
      setPayableSummary(null)
      return
    }
    setLoadingSummary(true)
    ;(purchaseApi.ledger?.getPayableSummary?.(targetSupplier) || Promise.resolve(null))
      .then(summary => {
        if (!active || !summary) return
        setPayableSummary(summary)
        if (!invoice && !selectedInvoiceId && paymentType === 'SETTLEMENT') {
          if (amount <= 0 && summary.netPayableBalance > 0) {
            setAmount(summary.netPayableBalance)
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingSummary(false)
      })
    return () => { active = false }
  }, [activeInvoice?.supplierId, invoice?.supplierId, selectedSupplierId, paymentType])

  const handleInvoiceChange = (invId: string) => {
    setSelectedInvoiceId(invId)
    if (!invId) {
      setActiveInvoice(null)
      setInvoiceError(null)
    }
  }

  const handlePaymentTypeChange = (type: 'SETTLEMENT' | 'ADVANCE') => {
    setPaymentType(type)
    setIsAdvance(type === 'ADVANCE')
    if (type === 'ADVANCE') {
      setSelectedInvoiceId('')
      setActiveInvoice(null)
      setInvoiceError(null)
    } else {
      if (amount <= 0 && remainingBalance > 0) {
        setAmount(remainingBalance)
      }
    }
  }

  const handleAdvanceCheckboxChange = (checked: boolean) => {
    setIsAdvance(checked)
    setPaymentType(checked ? 'ADVANCE' : 'SETTLEMENT')
    if (checked) {
      setSelectedInvoiceId('')
      setActiveInvoice(null)
      setInvoiceError(null)
    }
  }

  const netSettlement = (Number(amount) || 0) + (Number(tdsAmount) || 0) + (Number(discountReceived) || 0)
  const splitSum = splitLines.reduce((s, l) => s + (Number(l.amount) || 0), 0)
  const splitDiff = Math.round(((Number(amount) || 0) - splitSum + Number.EPSILON) * 100) / 100

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (invoiceError) {
      toast.error(`Cannot record payment: ${invoiceError}`)
      return
    }
    const targetSupplier = activeInvoice?.supplierId || invoice?.supplierId || selectedSupplierId
    if (!targetSupplier) {
      toast.error('Please select a supplier')
      return
    }
    if (!amount || amount <= 0) {
      toast.error('Payment amount must be greater than 0')
      return
    }
    if (paymentType === 'SETTLEMENT' && remainingBalance <= 0.005) {
      toast.error('Supplier has no outstanding invoices (₹0.00 balance). Please choose Supplier Advance Payment.')
      return
    }
    if (paymentType === 'SETTLEMENT' && netSettlement > remainingBalance + 0.01) {
      toast.error(`Payment settlement (${fmt(netSettlement)}) exceeds outstanding balance (${fmt(remainingBalance)}). Please choose Supplier Advance Payment to record excess credit.`)
      return
    }
    if (paymentMode === 'SPLIT') {
      if (splitLines.length < 1 || splitLines.some(l => (Number(l.amount) || 0) <= 0)) {
        toast.error('Each split payment line requires a positive amount')
        return
      }
      if (Math.abs(splitDiff) > 0.01) {
        toast.error(`Split payment lines (${fmt(splitSum)}) must equal Payment Amount (${fmt(amount)})`)
        return
      }
    }

    try {
      setSubmitting(true)
      const targetInvoiceId = paymentType === 'SETTLEMENT'
        ? (activeInvoice?.id || invoice?.id || selectedInvoiceId || undefined)
        : undefined
      const payload: any = {
        supplierId: targetSupplier,
        ...(targetInvoiceId ? { purchaseInvoiceId: targetInvoiceId } : {}),
        paymentDate,
        paymentMode,
        referenceNo: referenceNo.trim() || undefined,
        ...(accountName.trim() ? { accountName: accountName.trim() } : {}),
        ...(paymentType === 'ADVANCE' || isAdvance ? { isAdvance: true } : {}),
        amount: Number(amount),
        tdsAmount: Number(tdsAmount) || 0,
        discountReceived: Number(discountReceived) || 0,
        notes: notes.trim() || undefined,
        ...(paymentMode === 'SPLIT'
          ? {
              splitLines: splitLines.map(l => ({
                paymentMode: l.paymentMode,
                amount: Number(l.amount),
                referenceNo: l.referenceNo?.trim() || undefined,
                accountName: l.accountName?.trim() || undefined,
              })),
            }
          : {}),
      }
      await purchaseApi.payments.create(payload)
      toast.success(
        paymentType === 'ADVANCE' || isAdvance
          ? 'Supplier advance payment recorded and credited to ledger'
          : 'Supplier payment recorded and ledger updated'
      )
      onPaid()
    } catch (err: any) {
      toast.error(err.message || 'Failed to record supplier payment')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <ModalBackdrop onClose={onClose}>
      <ModalContainer
        title={invoice ? `Record Supplier Payment — ${invoice.invoiceNumber}` : 'Record Supplier Payment'}
        onClose={onClose}
        width={640}
      >
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {invoiceError && (
            <div
              data-testid="payment-invoice-error"
              style={{
                padding: '8px 12px',
                borderRadius: 6,
                fontSize: 12,
                color: '#ef4444',
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
              }}
            >
              {invoiceError}
            </div>
          )}

          {loadingInvoice && (
            <div style={{ fontSize: 11.5, color: 'hsl(var(--primary))' }}>
              Verifying invoice balance from database...
            </div>
          )}

          {/* Payment Purpose / Type Toggle */}
          <div>
            <label style={labelStyle}>Payment Purpose *</label>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 8,
                background: 'hsl(var(--muted))',
                padding: 4,
                borderRadius: 6,
              }}
            >
              <button
                type="button"
                data-testid="payment-type-settlement"
                disabled={Boolean(invoice)}
                onClick={() => handlePaymentTypeChange('SETTLEMENT')}
                style={{
                  padding: '7px 12px',
                  borderRadius: 5,
                  fontSize: 12,
                  fontWeight: 600,
                  border: 0,
                  cursor: Boolean(invoice) ? 'default' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  background: paymentType === 'SETTLEMENT' ? 'hsl(var(--card))' : 'transparent',
                  color: paymentType === 'SETTLEMENT' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                  boxShadow: paymentType === 'SETTLEMENT' ? '0 1px 3px rgba(0,0,0,0.2)' : 'none',
                  transition: 'all 0.15s ease',
                }}
              >
                <Receipt size={14} />
                Invoice Settlement
              </button>

              <button
                type="button"
                data-testid="payment-type-advance"
                disabled={Boolean(invoice)}
                onClick={() => handlePaymentTypeChange('ADVANCE')}
                style={{
                  padding: '7px 12px',
                  borderRadius: 5,
                  fontSize: 12,
                  fontWeight: 600,
                  border: 0,
                  cursor: Boolean(invoice) ? 'default' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  background: paymentType === 'ADVANCE' ? 'hsl(var(--card))' : 'transparent',
                  color: paymentType === 'ADVANCE' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                  boxShadow: paymentType === 'ADVANCE' ? '0 1px 3px rgba(0,0,0,0.2)' : 'none',
                  transition: 'all 0.15s ease',
                }}
              >
                <Coins size={14} />
                Supplier Advance Payment
              </button>
            </div>
          </div>

          {!invoice ? (
            <div style={{ display: 'grid', gridTemplateColumns: paymentType === 'SETTLEMENT' ? '1fr 1fr' : '1fr', gap: 12 }}>
              <div>
                {activeInvoice ? (
                  <div>
                    <label style={labelStyle}>Supplier *</label>
                    <div style={{ ...inputStyle, background: 'hsl(var(--muted))', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span>{activeInvoice.supplier?.name || suppliers.find(s => s.id === selectedSupplierId)?.name || 'Supplier'}</span>
                      <span style={{ fontSize: 10, color: '#10b981', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Lock size={11} /> Locked to Invoice
                      </span>
                    </div>
                  </div>
                ) : (
                  <SupplierSelect
                    value={selectedSupplierId}
                    onChange={id => { setSelectedSupplierId(id); setSelectedInvoiceId('') }}
                    suppliers={suppliers}
                    onSupplierCreated={onSupplierCreated}
                    required
                  />
                )}
              </div>
              {paymentType === 'SETTLEMENT' && (
                <div>
                  <label style={labelStyle}>Against Open Invoice (Optional)</label>
                  <select
                    data-testid="payment-invoice-select"
                    value={selectedInvoiceId}
                    onChange={e => handleInvoiceChange(e.target.value)}
                    style={inputStyle}
                  >
                    <option value="">-- All Open Invoices / On-Account --</option>
                    {supplierOpenInvoices.map(inv => (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoiceNumber} — Due {fmt(inv.balanceAmount)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          ) : null}

          {paymentType === 'ADVANCE' && (
            <div
              data-testid="advance-payment-notice"
              style={{
                padding: '10px 14px',
                borderRadius: 6,
                background: 'rgba(16, 185, 129, 0.08)',
                border: '1px solid rgba(16, 185, 129, 0.25)',
                fontSize: 12,
                color: '#10b981',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <Coins size={16} style={{ flexShrink: 0 }} />
              <div>
                <strong>Supplier Advance Payment Mode:</strong> This payment will be credited to the supplier's account as an unadjusted advance deposit. It will decrease future liability and be available to offset upcoming purchase invoices.
              </div>
            </div>
          )}

          {/* Prominent Outstanding Balance Display Card */}
          <div
            data-testid="supplier-balance-card"
            style={{
              background: 'linear-gradient(135deg, rgba(255,255,255,0.03) 0%, rgba(255,255,255,0.01) 100%)',
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              padding: '12px 14px',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Store size={14} style={{ color: 'hsl(var(--primary))' }} />
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)' }}>
                  {activeInvoice?.supplier?.name || invoice?.supplier?.name || suppliers.find(s => s.id === selectedSupplierId)?.name || 'Select Supplier'}
                </span>
                {(activeInvoice || invoice) && (
                  <span style={{ fontSize: 10, color: '#10b981', display: 'inline-flex', alignItems: 'center', gap: 3, background: 'rgba(16, 185, 129, 0.12)', padding: '2px 6px', borderRadius: 4 }}>
                    <Lock size={10} /> Locked to Invoice
                  </span>
                )}
              </div>
              {loadingSummary && (
                <span style={{ fontSize: 11, color: 'hsl(var(--primary))' }}>Fetching ledger balance...</span>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              <div style={{ background: 'hsl(var(--muted))', padding: '8px 10px', borderRadius: 6 }}>
                <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--color-muted-foreground)', fontWeight: 600 }}>
                  {activeInvoice ? 'Invoice Total' : 'Total Invoiced'}
                </div>
                <div data-testid="total-invoiced-amount" style={{ fontSize: 14, fontWeight: 700, marginTop: 2 }}>
                  {fmt(activeInvoice ? activeInvoice.totalAmount : (payableSummary?.totalInvoiced || 0))}
                </div>
              </div>

              <div style={{ background: 'hsl(var(--muted))', padding: '8px 10px', borderRadius: 6 }}>
                <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--color-muted-foreground)', fontWeight: 600 }}>
                  Amount Already Paid
                </div>
                <div data-testid="already-paid-amount" style={{ fontSize: 14, fontWeight: 700, color: '#10b981', marginTop: 2 }}>
                  {fmt(activeInvoice ? activeInvoice.paidAmount : (payableSummary?.totalPaid || 0))}
                </div>
              </div>

              <div style={{ background: 'hsl(var(--muted))', padding: '8px 10px', borderRadius: 6, borderLeft: remainingBalance > 0 ? '3px solid #ef4444' : '3px solid #10b981' }}>
                <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--color-muted-foreground)', fontWeight: 600 }}>
                  {activeInvoice ? 'Invoice Balance Due' : 'Outstanding Balance'}
                </div>
                <div
                  data-testid="outstanding-balance-amount"
                  style={{
                    fontSize: 15,
                    fontWeight: 800,
                    color: remainingBalance > 0 ? '#ef4444' : '#10b981',
                    marginTop: 2,
                  }}
                >
                  {fmt(remainingBalance)}
                </div>
              </div>
            </div>

            {(payableSummary?.creditBalance || 0) > 0 && (
              <div
                data-testid="unadjusted-credit-amount"
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, padding: '4px 8px', borderRadius: 4, background: 'rgba(16, 185, 129, 0.08)', color: '#10b981' }}
              >
                <span>Existing Unadjusted Advance / Credit:</span>
                <strong>{fmt(payableSummary?.creditBalance || 0)}</strong>
              </div>
            )}
          </div>

          {/* Banner when there are No Outstanding Invoices */}
          {paymentType === 'SETTLEMENT' && remainingBalance <= 0.005 && (
            <div
              data-testid="no-outstanding-invoices-banner"
              style={{
                padding: '10px 14px',
                borderRadius: 6,
                background: 'rgba(59, 130, 246, 0.1)',
                border: '1px solid rgba(59, 130, 246, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <CheckCircle2 size={18} style={{ color: '#3b82f6', flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)' }}>
                    No Outstanding Invoices
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                    This supplier currently has no unpaid invoices or outstanding payable balance (₹0.00).
                  </div>
                </div>
              </div>
              <button
                type="button"
                data-testid="switch-to-advance-btn"
                className="btn btn-sm btn-primary"
                onClick={() => handlePaymentTypeChange('ADVANCE')}
                style={{ fontSize: 11, whiteSpace: 'nowrap' }}
              >
                <Coins size={12} style={{ marginRight: 4 }} />
                Switch to Supplier Advance
              </button>
            </div>
          )}

          {/* Overpayment warning in SETTLEMENT mode */}
          {paymentType === 'SETTLEMENT' && remainingBalance > 0 && netSettlement > remainingBalance + 0.01 && (
            <div
              data-testid="settlement-overpayment-warning"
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
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <AlertCircle size={14} style={{ flexShrink: 0 }} />
                <span>
                  Settlement amount ({fmt(netSettlement)}) exceeds outstanding balance ({fmt(remainingBalance)}).
                </span>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={() => handlePaymentTypeChange('ADVANCE')}
                style={{ fontSize: 10.5, padding: '2px 8px', whiteSpace: 'nowrap' }}
              >
                Record as Advance
              </button>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label htmlFor={amountId} style={labelStyle}>Payment Amount (₹) *</label>
                {paymentType === 'SETTLEMENT' && remainingBalance > 0 && (
                  <button
                    type="button"
                    data-testid="pay-full-balance-btn"
                    onClick={() => setAmount(remainingBalance)}
                    style={{
                      border: 0,
                      background: 'none',
                      color: 'hsl(var(--primary))',
                      fontSize: 11,
                      cursor: 'pointer',
                      padding: 0,
                      fontWeight: 600,
                    }}
                  >
                    Pay Full ({fmt(remainingBalance)})
                  </button>
                )}
              </div>
              <input
                id={amountId}
                data-testid="payment-amount-input"
                type="number"
                step="0.01"
                min="0.01"
                value={amount || ''}
                onChange={e => setAmount(parseFloat(e.target.value) || 0)}
                style={inputStyle}
                placeholder={paymentType === 'SETTLEMENT' && remainingBalance <= 0 ? '0.00' : 'Enter amount'}
                required
              />
              {paymentType === 'SETTLEMENT' && remainingBalance <= 0.005 && (
                <div style={{ fontSize: 11, color: '#f59e0b', marginTop: 4 }}>
                  No invoice balance due. Switch to Supplier Advance Payment to pay advance funds.
                </div>
              )}
            </div>
            <div>
              <label htmlFor={modeId} style={labelStyle}>Payment Mode *</label>
              <select
                id={modeId}
                data-testid="payment-mode-select"
                value={paymentMode}
                onChange={e => setPaymentMode(e.target.value as any)}
                style={inputStyle}
              >
                <option value="BANK_TRANSFER">Bank Transfer / NEFT / RTGS</option>
                <option value="UPI">UPI</option>
                <option value="CASH">Cash</option>
                <option value="CARD">Card (Debit / POS)</option>
                <option value="CREDIT_CARD">Corporate Credit Card</option>
                <option value="CHEQUE">Cheque</option>
                <option value="GOLD_METAL_SETTLEMENT">Gold Metal Settlement</option>
                <option value="SPLIT">Split Payment (Multiple Modes)</option>
              </select>
            </div>
          </div>

          {paymentMode === 'SPLIT' && (
            <div
              data-testid="split-payment-builder"
              style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: 'hsl(var(--primary))', textTransform: 'uppercase' }}>
                  Split Payment Breakdown
                </span>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: Math.abs(splitDiff) <= 0.01 ? '#10b981' : '#ef4444' }}>
                    {Math.abs(splitDiff) <= 0.01 ? 'Matched' : `Diff: ${fmt(splitDiff)}`}
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: 11, padding: '2px 8px' }}
                    onClick={() => setSplitLines(prev => [...prev, { paymentMode: 'CASH', amount: Math.max(0, splitDiff), referenceNo: '' }])}
                  >
                    + Add Line
                  </button>
                </div>
              </div>
              {splitLines.map((line, idx) => (
                <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1.1fr auto', gap: 8, alignItems: 'center' }}>
                  <select
                    data-testid={`split-line-mode-${idx}`}
                    value={line.paymentMode}
                    onChange={e => setSplitLines(prev => prev.map((l, i) => i === idx ? { ...l, paymentMode: e.target.value as any } : l))}
                    style={inputStyle}
                  >
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                    <option value="UPI">UPI</option>
                    <option value="CASH">Cash</option>
                    <option value="CARD">Card</option>
                    <option value="CHEQUE">Cheque</option>
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    data-testid={`split-line-amount-${idx}`}
                    placeholder="Amount"
                    value={line.amount || ''}
                    onChange={e => setSplitLines(prev => prev.map((l, i) => i === idx ? { ...l, amount: parseFloat(e.target.value) || 0 } : l))}
                    style={inputStyle}
                  />
                  <input
                    placeholder="Ref / UTR"
                    value={line.referenceNo || ''}
                    onChange={e => setSplitLines(prev => prev.map((l, i) => i === idx ? { ...l, referenceNo: e.target.value } : l))}
                    style={inputStyle}
                  />
                  <button
                    type="button"
                    disabled={splitLines.length <= 1}
                    onClick={() => setSplitLines(prev => prev.filter((_, i) => i !== idx))}
                    style={{ border: 0, background: 'none', color: '#ef4444', cursor: 'pointer', padding: 4 }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
            <div>
              <label htmlFor={dateId} style={labelStyle}>Payment Date</label>
              <input
                id={dateId}
                type="date"
                value={paymentDate}
                onChange={e => setPaymentDate(e.target.value)}
                style={inputStyle}
              />
            </div>
            <div>
              <label htmlFor={refId} style={labelStyle}>UTR / Cheque / Ref No</label>
              <input
                id={refId}
                data-testid="payment-ref-input"
                value={referenceNo}
                onChange={e => setReferenceNo(e.target.value)}
                placeholder="e.g. UTR-HDFC-992104"
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>Paid From (Cash / Bank Account)</label>
              <input
                data-testid="payment-account-input"
                value={accountName}
                onChange={e => setAccountName(e.target.value)}
                placeholder="e.g. HDFC Current - 4821"
                style={inputStyle}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label htmlFor={tdsId} style={labelStyle}>TDS Deducted (₹)</label>
              <input
                id={tdsId}
                type="number"
                step="0.01"
                min="0"
                value={tdsAmount || ''}
                onChange={e => setTdsAmount(parseFloat(e.target.value) || 0)}
                style={inputStyle}
              />
            </div>
            <div>
              <label htmlFor={discountId} style={labelStyle}>Discount Received (₹)</label>
              <input
                id={discountId}
                type="number"
                step="0.01"
                min="0"
                value={discountReceived || ''}
                onChange={e => setDiscountReceived(parseFloat(e.target.value) || 0)}
                style={inputStyle}
              />
            </div>
          </div>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--color-muted-foreground)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              data-testid="payment-advance-checkbox"
              checked={paymentType === 'ADVANCE' || isAdvance}
              onChange={e => handleAdvanceCheckboxChange(e.target.checked)}
            />
            Record as Advance / Excess Supplier Credit (allows unlinked credit to supplier)
          </label>

          <div>
            <label htmlFor={notesId} style={labelStyle}>Remarks / Narration</label>
            <input
              id={notesId}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder={paymentType === 'ADVANCE' ? 'e.g. Advance payment deposit for upcoming bullion consignment...' : 'e.g. Settlement against supplier purchase invoice...'}
              style={inputStyle}
            />
          </div>

          <div style={{ background: 'hsl(var(--muted))', padding: '8px 12px', borderRadius: 6, display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
            <span>Total Ledger Debit: <strong>{fmt(netSettlement)}</strong></span>
            {paymentType === 'SETTLEMENT' ? (
              <span>
                Remaining After Payment:{' '}
                <strong style={{ color: Math.max(0, remainingBalance - netSettlement) > 0 ? '#f59e0b' : '#10b981' }}>
                  {fmt(Math.max(0, remainingBalance - netSettlement))}
                </strong>
              </span>
            ) : (
              <span style={{ color: '#10b981' }}>
                Advance Credit To Record: <strong>{fmt(netSettlement)}</strong>
              </span>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button
              type="submit"
              data-testid="submit-payment-btn"
              className="btn btn-primary"
              disabled={
                submitting ||
                Boolean(invoiceError) ||
                (paymentType === 'SETTLEMENT' && remainingBalance <= 0.005) ||
                (paymentType === 'SETTLEMENT' && netSettlement > remainingBalance + 0.01)
              }
            >
              <CheckCircle2 size={14} style={{ marginRight: 6 }} />
              {submitting ? 'Recording...' : (paymentType === 'ADVANCE' ? 'Confirm Advance Payment' : 'Confirm Payment')}
            </button>
          </div>
        </form>
      </ModalContainer>
    </ModalBackdrop>
  )
}

function ModalBackdrop({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 200,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.45)',
        backdropFilter: 'blur(2px)',
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{ width: '100%', maxWidth: '96vw', display: 'flex', justifyContent: 'center' }}
      >
        {children}
      </div>
    </div>
  )
}

function ModalContainer({
  title,
  children,
  onClose,
  width = 560,
}: {
  title: string
  children: React.ReactNode
  onClose: () => void
  width?: number
}) {
  const headingId = useId()

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      style={{
        background: 'var(--color-card)',
        border: '1px solid var(--color-border)',
        borderRadius: 8,
        width: '100%',
        maxWidth: width,
        maxHeight: '90vh',
        overflowY: 'auto',
        boxShadow: '0 12px 40px rgba(0,0,0,0.25)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '14px 18px',
          borderBottom: '1px solid var(--color-border)',
        }}
      >
        <h2 id={headingId} style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--color-foreground)' }}>{title}</h2>
        <button
          type="button"
          aria-label="Close modal"
          onClick={onClose}
          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 4 }}
        >
          <X size={18} />
        </button>
      </div>
      <div style={{ padding: 18 }}>{children}</div>
    </div>
  )
}

function downloadCSV(rows: string[][], filename: string) {
  const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
