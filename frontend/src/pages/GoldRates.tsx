import { useState, useMemo, useEffect, useRef } from 'react'
import { useSearchParams, useNavigate, useLocation, Navigate, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Coins,
  Plus,
  Clock,
  AlertCircle,
  CheckCircle2,
  Flame,
  ShieldCheck,
  RefreshCw,
  Search,
  X,
  Save,
  Check,
  Pencil,
  LayoutDashboard,
  History,
  PackageCheck,
  Eye,
} from 'lucide-react'
import { RefiningOperationsTab } from '@/components/metals/RefiningOperationsTab'
import { RefiningBatchModal } from '@/components/metals/RefiningBatchModal'
import { ReceiveRefinedMetalModal } from '@/components/metals/ReceiveRefinedMetalModal'
import { RefiningDetailsModal, RefiningDetailsContent } from '@/components/metals/RefiningDetailsModal'
import { MeltingBatchFormModal } from '@/components/metals/MeltingBatchFormModal'
import {
  metalsApi,
  type MetalRate,
  type MetalMelting,
  type MetalRefining,
} from '@/api/metalsApi'
import { useAuth } from '@/store/AuthContext'
import { useWarehouses, warehouseApi } from '@/api/warehouseApi'
import { toast } from 'sonner'
import { StickyTableContainer } from '@/components/ui/StickyTableContainer'

type MetalsTab = 'overview' | 'rates' | 'melting' | 'refining'

const TH: React.CSSProperties = {
  textAlign: 'left',
  padding: '9px 10px',
  fontSize: 10.75,
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
  color: 'var(--color-muted-foreground)',
  background: 'hsl(var(--muted))',
  borderBottom: '1px solid var(--color-border)',
  whiteSpace: 'nowrap',
}

const TD: React.CSSProperties = {
  padding: '9px 10px',
  fontSize: 12.25,
  color: 'var(--color-foreground)',
  borderBottom: '1px solid var(--color-border)',
  verticalAlign: 'middle',
  whiteSpace: 'nowrap',
}

export function GoldRates() {
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()

  // Tab State
  const tabParam = searchParams.get('tab')
  if (tabParam === 'ledger' || tabParam === 'history') {
    const qParam = searchParams.get('q')
    const targetUrl = `/inventory/ledger?report=metals${qParam ? `&q=${encodeURIComponent(qParam)}` : ''}`
    return <Navigate to={targetUrl} replace />
  }

  const defaultTab: MetalsTab = location.pathname === '/gold-rates' ? 'rates' : 'overview'
  const activeTab: MetalsTab = tabParam && ['overview', 'rates', 'melting', 'refining'].includes(tabParam)
    ? (tabParam as MetalsTab)
    : defaultTab

  const tablistRef = useRef<HTMLDivElement | null>(null)
  const tabButtonRefs = useRef<Partial<Record<MetalsTab, HTMLButtonElement | null>>>({})

  const handleTabChange = (tab: MetalsTab) => {
    if (tab === 'overview' && location.pathname === '/metals') {
      setSearchParams({})
    } else {
      setSearchParams({ tab })
    }
  }

  // Modals state
  const [isRateModalOpen, setRateModalOpen] = useState(false)
  const [editingRate, setEditingRate] = useState<MetalRate | null>(null)
  const [isMeltingModalOpen, setMeltingModalOpen] = useState(false)
  const [editingMeltingBatch, setEditingMeltingBatch] = useState<MetalMelting | null>(null)
  const [meltingStatusFilter, setMeltingStatusFilter] = useState<string>('ALL')
  const [meltingMetalFilter, setMeltingMetalFilter] = useState<string>('ALL')
  const [meltingSearchQuery, setMeltingSearchQuery] = useState('')
  const [isRefiningModalOpen, setRefiningModalOpen] = useState(false)
  const [isReceiveModalOpen, setReceiveModalOpen] = useState(false)
  const [receiveBatchId, setReceiveBatchId] = useState<string | undefined>(undefined)
  const [detailsBatch, setDetailsBatch] = useState<MetalRefining | null>(null)

  // Filters state (Rates tab)
  const [filterMetal, setFilterMetal] = useState<string>('ALL')
  const [filterPurity, setFilterPurity] = useState<string>('ALL')
  const [searchQuery, setSearchQuery] = useState('')

  // ─── Queries ─────────────────────────────────────────────────────────────
  // Always load unfiltered active/draft benchmark rates so Spot Rate cards stay live across tab filters
  const {
    data: rates = [],
    isLoading: isRatesLoading,
    refetch: refetchRates,
  } = useQuery({
    queryKey: ['metal-rates'],
    queryFn: () => metalsApi.getRates(),
    staleTime: 30000,
  })

  const {
    data: meltings = [],
    isLoading: isMeltingsLoading,
    refetch: refetchMeltings,
  } = useQuery({
    queryKey: ['metal-meltings'],
    queryFn: () => metalsApi.getMeltings(),
    enabled: activeTab === 'melting' || activeTab === 'overview',
  })

  const {
    data: refinings = [],
    isLoading: isRefiningsLoading,
    refetch: refetchRefinings,
  } = useQuery({
    queryKey: ['metal-refinings'],
    queryFn: () => metalsApi.getRefinings(),
    enabled: activeTab === 'refining' || activeTab === 'overview',
  })

  // Keep active tab scrolled visibly into view if tabs overflow on narrower viewports
  useEffect(() => {
    const activeEl = tabButtonRefs.current[activeTab]
    const container = tablistRef.current
    if (!activeEl) return
    if (container && container.scrollWidth > container.clientWidth) {
      const elLeft = activeEl.offsetLeft
      const elRight = elLeft + activeEl.offsetWidth
      if (elRight > container.scrollLeft + container.clientWidth) {
        container.scrollLeft = elRight - container.clientWidth + 16
      } else if (elLeft < container.scrollLeft) {
        container.scrollLeft = Math.max(0, elLeft - 16)
      }
    }
    if (typeof activeEl.scrollIntoView === 'function') {
      try {
        activeEl.scrollIntoView({ block: 'nearest', inline: 'nearest', container: 'nearest' } as ScrollIntoViewOptions)
      } catch {
        activeEl.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      }
    }
  }, [activeTab, rates.length, meltings.length, refinings.length])

  const { data: rawWarehouses = [] } = useWarehouses()
  const warehouses = Array.isArray(rawWarehouses)
    ? rawWarehouses
    : ((rawWarehouses as any)?.items || (rawWarehouses as any)?.data || [])

  // ─── Mutations ───────────────────────────────────────────────────────────
  const approveRateMutation = useMutation({
    mutationFn: (id: string) => metalsApi.approveRate(id),
    onSuccess: () => {
      toast.success('Rate approved and set active successfully.')
      queryClient.invalidateQueries({ queryKey: ['metal-rates'] })
      queryClient.invalidateQueries({ queryKey: ['gold-rates'] })
    },
    onError: (err: any) => {
      toast.error(err.message || 'Failed to approve rate.')
    },
  })

  // Format helpers
  const fmt = (n: number | string | undefined) => '₹' + Number(n || 0).toLocaleString('en-IN')
  const fmtWeight = (n: number | string | undefined) => Number(n || 0).toFixed(3) + ' g'
  const fmtDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
  const fmtTime = (iso: string) =>
    new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })

  // Active Rate Cards (Latest Active Gold, Silver, Platinum)
  const activeRatesSummary = useMemo(() => {
    const activeOnly = rates.filter((r) => r.status === 'ACTIVE' || r.status === 'APPROVED')
    const findRate = (metal: string, purity: string) =>
      activeOnly.find(
        (r) =>
          r.metalType.toUpperCase() === metal.toUpperCase() &&
          r.purity.toUpperCase() === purity.toUpperCase()
      )

    return {
      gold24K: findRate('GOLD', '24K') || findRate('GOLD', '999'),
      gold22K: findRate('GOLD', '22K') || findRate('GOLD', '916'),
      gold18K: findRate('GOLD', '18K') || findRate('GOLD', '750'),
      silver999: findRate('SILVER', '999') || findRate('SILVER', 'SILVER'),
      silver925: findRate('SILVER', '925'),
      platinum950: findRate('PLATINUM', '950') || findRate('PLATINUM', 'Pt950'),
    }
  }, [rates])

  // Filtered rates list
  const filteredRates = useMemo(() => {
    let list = [...rates]
    if (filterMetal !== 'ALL') {
      list = list.filter((r) => r.metalType.toUpperCase() === filterMetal.toUpperCase())
    }
    if (filterPurity !== 'ALL') {
      list = list.filter((r) => r.purity.toUpperCase() === filterPurity.toUpperCase())
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      list = list.filter(
        (r) =>
          r.metalType.toLowerCase().includes(q) ||
          r.purity.toLowerCase().includes(q) ||
          (r.source && r.source.toLowerCase().includes(q))
      )
    }
    return list
  }, [rates, filterMetal, filterPurity, searchQuery])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* ─── Page Header ────────────────────────────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
          padding: '12px 16px',
          background: 'var(--color-card)',
          borderRadius: 10,
          border: '1px solid var(--color-border)',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 36,
                height: 36,
                borderRadius: 8,
                background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.22) 0%, rgba(217, 119, 6, 0.08) 100%)',
                color: '#f59e0b',
                border: '1px solid rgba(245, 158, 11, 0.35)',
                boxShadow: '0 0 12px rgba(245, 158, 11, 0.14)',
                flexShrink: 0,
              }}
            >
              <Coins size={18} />
            </span>
            <h1 style={{ fontSize: 19, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', letterSpacing: '-0.015em' }}>
              Gold & Precious Metals Hub
            </h1>
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                padding: '2px 9px',
                borderRadius: 999,
                background: 'rgba(16, 185, 129, 0.12)',
                color: '#10b981',
                border: '1px solid rgba(16, 185, 129, 0.28)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                whiteSpace: 'nowrap',
              }}
            >
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981', boxShadow: '0 0 6px #10b981' }} />
              Live Trading & Vault Desk
            </span>
          </div>
          <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '4px 0 0' }}>
            Bullion spot benchmark rates, melting recovery, and refining operations
          </p>
        </div>

        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => {
              refetchRates()
              if (activeTab === 'melting') refetchMeltings()
              if (activeTab === 'refining') refetchRefinings()
            }}
            className="btn btn-secondary btn-sm"
            title="Refresh current data"
            style={{ display: 'inline-flex', gap: 5, alignItems: 'center', height: 32, padding: '0 10px', borderRadius: 6, fontSize: 12, whiteSpace: 'nowrap' }}
          >
            <RefreshCw size={12.5} /> Refresh
          </button>

          <button
            type="button"
            onClick={() => navigate('/inventory/ledger?report=metals')}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', gap: 5, alignItems: 'center', height: 32, padding: '0 10px', borderRadius: 6, fontSize: 12, whiteSpace: 'nowrap' }}
          >
            <History size={12.5} /> Inventory Metal Ledger
          </button>

          {(activeTab === 'overview' || activeTab === 'rates') && (
            <button
              type="button"
              onClick={() => {
                handleTabChange('rates')
                setEditingRate(null)
                setRateModalOpen(true)
              }}
              className="btn btn-primary btn-sm"
              style={{ display: 'inline-flex', gap: 5, alignItems: 'center', height: 32, padding: '0 10px', borderRadius: 6, fontSize: 12, whiteSpace: 'nowrap' }}
            >
              <Plus size={13} /> Set Today's Rates
            </button>
          )}

          {activeTab === 'melting' && (
            <button
              type="button"
              onClick={() => {
                setEditingMeltingBatch(null)
                setMeltingModalOpen(true)
              }}
              className="btn btn-primary btn-sm"
              style={{ display: 'inline-flex', gap: 5, alignItems: 'center', height: 32, padding: '0 10px', borderRadius: 6, fontSize: 12, whiteSpace: 'nowrap' }}
            >
              <Flame size={13} /> New Melting Batch
            </button>
          )}

          {activeTab === 'refining' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setReceiveBatchId(undefined)
                  setReceiveModalOpen(true)
                }}
                className="btn btn-secondary btn-sm"
                style={{ display: 'inline-flex', gap: 5, alignItems: 'center', height: 32, padding: '0 10px', borderRadius: 6, fontSize: 12, whiteSpace: 'nowrap' }}
              >
                <PackageCheck size={13} /> Receive Refined Metal
              </button>
              <button
                type="button"
                onClick={() => setRefiningModalOpen(true)}
                className="btn btn-primary btn-sm"
                style={{ display: 'inline-flex', gap: 5, alignItems: 'center', height: 32, padding: '0 10px', borderRadius: 6, fontSize: 12, whiteSpace: 'nowrap' }}
              >
                <ShieldCheck size={13} /> Send For Refining
              </button>
            </>
          )}
        </div>
      </div>

      {/* ─── Active Rates Ribbon / Benchmark Cards ─────────────────────────── */}
      <div className="metals-rate-grid">
        <RateCard
          label="24K Gold (Fine 999)"
          metal="GOLD"
          purity="24K"
          rate={activeRatesSummary.gold24K ? Number(activeRatesSummary.gold24K.ratePerGram) : 7870}
          unit="₹/g"
          effectiveDate={activeRatesSummary.gold24K?.effectiveDate}
          status={activeRatesSummary.gold24K?.status || 'BENCHMARK'}
        />
        <RateCard
          label="22K Gold (916 Hallmark)"
          metal="GOLD"
          purity="22K"
          rate={activeRatesSummary.gold22K ? Number(activeRatesSummary.gold22K.ratePerGram) : 7250}
          unit="₹/g"
          effectiveDate={activeRatesSummary.gold22K?.effectiveDate}
          status={activeRatesSummary.gold22K?.status || 'BENCHMARK'}
          highlight
        />
        <RateCard
          label="18K Gold (750 Hallmark)"
          metal="GOLD"
          purity="18K"
          rate={activeRatesSummary.gold18K ? Number(activeRatesSummary.gold18K.ratePerGram) : 5900}
          unit="₹/g"
          effectiveDate={activeRatesSummary.gold18K?.effectiveDate}
          status={activeRatesSummary.gold18K?.status || 'BENCHMARK'}
        />
        <RateCard
          label="Silver (999 Fine Bullion)"
          metal="SILVER"
          purity="999"
          rate={activeRatesSummary.silver999 ? Number(activeRatesSummary.silver999.ratePerGram) : 95}
          unit="₹/g"
          effectiveDate={activeRatesSummary.silver999?.effectiveDate}
          status={activeRatesSummary.silver999?.status || 'BENCHMARK'}
        />
        <RateCard
          label="Platinum (Pt 950)"
          metal="PLATINUM"
          purity="950"
          rate={activeRatesSummary.platinum950 ? Number(activeRatesSummary.platinum950.ratePerGram) : 3450}
          unit="₹/g"
          effectiveDate={activeRatesSummary.platinum950?.effectiveDate}
          status={activeRatesSummary.platinum950?.status || 'BENCHMARK'}
        />
      </div>

      {/* ─── Navigation Tabs ─────────────────────────────────────────────────── */}
      <div className="metals-tablist-wrap">
        <div ref={tablistRef} role="tablist" aria-label="Gold and Precious Metals Sections" className="metals-tablist">
          {[
            { id: 'overview', label: 'Overview', icon: <LayoutDashboard size={13.5} />, count: null },
            { id: 'rates', label: 'Gold & Metal Rates', icon: <Coins size={13.5} />, count: rates.length },
            { id: 'melting', label: 'Melting & Recovery', icon: <Flame size={13.5} />, count: meltings.length },
            { id: 'refining', label: 'Refining Operations', icon: <ShieldCheck size={13.5} />, count: refinings.length },
          ].map((tab) => {
            const isSelected = activeTab === tab.id
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabButtonRefs.current[tab.id as MetalsTab] = el
                }}
                id={`metals-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleTabChange(tab.id as MetalsTab)}
                className="metals-tab"
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.count !== null && tab.count > 0 && (
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      padding: '1px 5px',
                      borderRadius: 999,
                      background: isSelected ? 'hsl(var(--primary))' : 'hsl(var(--muted))',
                      color: isSelected ? 'hsl(var(--primary-foreground))' : 'var(--color-muted-foreground)',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* ─── TAB 0: OVERVIEW DASHBOARD ──────────────────────────────────────── */}
      {activeTab === 'overview' && (
        <div role="tabpanel" aria-labelledby="metals-tab-overview" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Executive KPI Cards (Rates, Melting & Refining Only — Stock Balances live in Inventory) */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 12,
            }}
          >
            <div
              onClick={() => handleTabChange('rates')}
              style={{
                background: 'var(--color-card)',
                padding: '16px 20px',
                borderRadius: 8,
                border: '1px solid var(--color-border)',
                display: 'flex',
                alignItems: 'center',
                gap: 14,
                cursor: 'pointer',
              }}
            >
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 10,
                  background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)',
                  color: 'hsl(var(--primary))',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Coins size={22} />
              </div>
              <div>
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', fontWeight: 500 }}>
                  24K Gold Benchmark
                </div>
                <div style={{ fontSize: 22, fontWeight: 700, color: 'hsl(var(--primary))', marginTop: 2 }}>
                  {fmt(activeRatesSummary.gold24K ? Number(activeRatesSummary.gold24K.ratePerGram) : 7870)}/g
                </div>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                  22K Standard: {fmt(activeRatesSummary.gold22K ? Number(activeRatesSummary.gold22K.ratePerGram) : 7250)}/g
                </div>
              </div>
            </div>

            <div
              onClick={() => handleTabChange('rates')}
              style={{
                background: 'var(--color-card)',
                padding: '16px 20px',
                borderRadius: 8,
                border: '1px solid var(--color-border)',
                display: 'flex',
                alignItems: 'center',
                gap: 14,
                cursor: 'pointer',
              }}
            >
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 10,
                  background: 'rgba(16, 185, 129, 0.15)',
                  color: '#10b981',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <CheckCircle2 size={22} />
              </div>
              <div>
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', fontWeight: 500 }}>
                  Published Spot Rates
                </div>
                <div style={{ fontSize: 22, fontWeight: 700, color: '#10b981', marginTop: 2 }}>
                  {rates.filter((r) => r.status === 'ACTIVE' || r.status === 'APPROVED').length} Active
                </div>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                  {rates.length} total rate records
                </div>
              </div>
            </div>

            <div
              onClick={() => handleTabChange('refining')}
              style={{
                background: 'var(--color-card)',
                padding: '16px 20px',
                borderRadius: 8,
                border: '1px solid var(--color-border)',
                display: 'flex',
                alignItems: 'center',
                gap: 14,
                cursor: 'pointer',
              }}
            >
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 10,
                  background: 'rgba(139, 92, 246, 0.15)',
                  color: '#a78bfa',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <ShieldCheck size={22} />
              </div>
              <div>
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', fontWeight: 500 }}>
                  Refining Operations
                </div>
                <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 2 }}>
                  {refinings.length} {refinings.length === 1 ? 'Lot' : 'Lots'}
                </div>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                  Chemical refining &amp; assay lots
                </div>
              </div>
            </div>

            <div
              onClick={() => handleTabChange('melting')}
              style={{
                background: 'var(--color-card)',
                padding: '16px 20px',
                borderRadius: 8,
                border: '1px solid var(--color-border)',
                display: 'flex',
                alignItems: 'center',
                gap: 14,
                cursor: 'pointer',
              }}
            >
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 10,
                  background: 'rgba(56, 189, 248, 0.15)',
                  color: '#38bdf8',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Flame size={22} />
              </div>
              <div>
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', fontWeight: 500 }}>
                  Melting Batches
                </div>
                <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 2 }}>
                  {meltings.length} {meltings.length === 1 ? 'Batch' : 'Batches'}
                </div>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                  Average recovery 98%+
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: Today's Active Bullion Benchmark Table */}
          <div
            style={{
              background: 'var(--color-card)',
              borderRadius: 8,
              border: '1px solid var(--color-border)',
              padding: '18px 20px',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div>
                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Coins size={16} style={{ color: '#f59e0b' }} />
                  Today's Active Bullion Benchmark Spot Rates
                </div>
                <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
                  Official company benchmark rates applied to POS billing, estimations, and customer buybacks
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleTabChange('rates')}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <Coins size={13} /> View Full Rates History
              </button>
            </div>

            <div style={{ overflowX: 'auto' }} role="region" aria-label="Today's Active Bullion Benchmark Spot Rates" tabIndex={0}>
              <table className="metals-table" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
                <thead>
                  <tr>
                    <th style={TH}>Commodity / Category</th>
                    <th style={TH}>Purity / Fineness</th>
                    <th style={{ ...TH, textAlign: 'right' }}>Rate / Gram</th>
                    <th style={{ ...TH, textAlign: 'right' }}>Rate / 10g or Kg</th>
                    <th style={TH}>Scope & Source</th>
                    <th style={TH}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { label: 'Gold 24K (Fine Ingot 999.9)', purity: '24K (999)', rate: activeRatesSummary.gold24K ? Number(activeRatesSummary.gold24K.ratePerGram) : 7870, unit: '₹/g', bulk: '₹' + ((activeRatesSummary.gold24K ? Number(activeRatesSummary.gold24K.ratePerGram) : 7870) * 10).toLocaleString('en-IN') + ' / 10g', scope: 'Company Benchmark', status: 'ACTIVE', color: '#f59e0b', highlight: false },
                    { label: 'Gold 22K (Hallmark 916)', purity: '22K (916)', rate: activeRatesSummary.gold22K ? Number(activeRatesSummary.gold22K.ratePerGram) : 7250, unit: '₹/g', bulk: '₹' + ((activeRatesSummary.gold22K ? Number(activeRatesSummary.gold22K.ratePerGram) : 7250) * 10).toLocaleString('en-IN') + ' / 10g', scope: 'Company Benchmark', status: 'ACTIVE', color: '#f59e0b', highlight: true },
                    { label: 'Gold 18K (Hallmark 750)', purity: '18K (750)', rate: activeRatesSummary.gold18K ? Number(activeRatesSummary.gold18K.ratePerGram) : 5900, unit: '₹/g', bulk: '₹' + ((activeRatesSummary.gold18K ? Number(activeRatesSummary.gold18K.ratePerGram) : 5900) * 10).toLocaleString('en-IN') + ' / 10g', scope: 'Company Benchmark', status: 'ACTIVE', color: '#f59e0b', highlight: false },
                    { label: 'Silver Bullion (Fine 999 Ingot)', purity: '999 Fine', rate: activeRatesSummary.silver999 ? Number(activeRatesSummary.silver999.ratePerGram) : 95, unit: '₹/g', bulk: '₹' + ((activeRatesSummary.silver999 ? Number(activeRatesSummary.silver999.ratePerGram) : 95) * 1000).toLocaleString('en-IN') + ' / kg', scope: 'Company Benchmark', status: 'ACTIVE', color: 'var(--color-foreground)', highlight: false },
                    { label: 'Platinum (Pt 950 Fine)', purity: 'Pt 950', rate: activeRatesSummary.platinum950 ? Number(activeRatesSummary.platinum950.ratePerGram) : 3450, unit: '₹/g', bulk: '₹' + ((activeRatesSummary.platinum950 ? Number(activeRatesSummary.platinum950.ratePerGram) : 3450) * 10).toLocaleString('en-IN') + ' / 10g', scope: 'Company Benchmark', status: 'ACTIVE', color: '#38bdf8', highlight: false },
                  ].map((row, idx) => (
                    <tr key={idx} style={{ background: row.highlight ? 'rgba(245, 158, 11, 0.05)' : undefined }}>
                      <td style={{ ...TD, fontWeight: row.highlight ? 700 : 600, color: row.color }}>
                        {row.label}
                      </td>
                      <td style={TD}>
                        <span style={{ fontSize: 11.5, padding: '2px 6px', borderRadius: 4, background: 'hsl(var(--muted))', color: 'var(--color-foreground)' }}>
                          {row.purity}
                        </span>
                      </td>
                      <td style={{ ...TD, textAlign: 'right', fontWeight: 700, color: row.highlight ? '#f59e0b' : 'var(--color-foreground)', fontSize: 14 }}>
                        ₹{row.rate.toLocaleString('en-IN')}
                        <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--color-muted-foreground)', marginLeft: 4 }}>/g</span>
                      </td>
                      <td style={{ ...TD, textAlign: 'right', fontSize: 12, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>
                        {row.bulk}
                      </td>
                      <td style={{ ...TD, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                        {row.scope}
                      </td>
                      <td style={TD}>
                        <StatusBadge status={row.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 3: Workshop Operations & Recent Bullion Movements */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
              gap: 16,
            }}
          >
            {/* Left Column: Refining Operations Summary */}
            <div
              style={{
                background: 'var(--color-card)',
                borderRadius: 8,
                border: '1px solid var(--color-border)',
                padding: '18px 20px',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <ShieldCheck size={15} style={{ color: '#a78bfa' }} />
                    Refining Operations
                  </div>
                  <p style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
                    Recent bullion refining lots and fine metal recoveries
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleTabChange('refining')}
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: 11.5, padding: '4px 8px' }}
                >
                  View All ({refinings.length})
                </button>
              </div>

              {refinings.length === 0 ? (
                <div style={{ padding: '24px 16px', textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 12.5 }}>
                  <ShieldCheck size={24} style={{ margin: '0 auto 8px', opacity: 0.4 }} />
                  No refining operations recorded
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {refinings.slice(0, 4).map((refItem) => (
                    <button
                      type="button"
                      key={refItem.id}
                      onClick={() => {
                        handleTabChange('refining')
                        setDetailsBatch(refItem)
                      }}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 6,
                        border: '1px solid var(--color-border)',
                        background: 'color-mix(in srgb, hsl(var(--card)) 95%, transparent)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        width: '100%',
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-foreground)' }}>
                            {refItem.refiningNumber}
                          </span>
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 600,
                              padding: '1px 5px',
                              borderRadius: 3,
                              background: 'rgba(139, 92, 246, 0.12)',
                              color: '#a78bfa',
                            }}
                          >
                            {refItem.metalType} {refItem.inputPurity} → {refItem.targetPurity}
                          </span>
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                          {refItem.refinerVendorName || 'External Refinery'} • In: {fmtWeight(refItem.inputNetWeight)}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: '#10b981' }}>
                          {Number(refItem.recoveryPercentage).toFixed(1)}%
                        </div>
                        <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>
                          Out: {fmtWeight(refItem.outputNetWeight)}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Right Column: Melting & Recovery Pipeline */}
            <div
              style={{
                background: 'var(--color-card)',
                borderRadius: 8,
                border: '1px solid var(--color-border)',
                padding: '18px 20px',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Flame size={15} style={{ color: '#38bdf8' }} />
                    Melting & Recovery Monitoring
                  </div>
                  <p style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
                    Recent crucible batches and metallurgical recovery rates
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleTabChange('melting')}
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: 11.5, padding: '4px 8px' }}
                >
                  View All ({meltings.length})
                </button>
              </div>

              {meltings.length === 0 ? (
                <div style={{ padding: '24px 16px', textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 12.5 }}>
                  <Flame size={24} style={{ margin: '0 auto 8px', opacity: 0.4 }} />
                  No recent melting batches recorded
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {meltings.slice(0, 4).map((m) => {
                    const recoveryPct = Number(m.inputNetWeight) > 0
                      ? ((Number(m.outputNetWeight) / Number(m.inputNetWeight)) * 100).toFixed(1)
                      : '100.0'
                    return (
                      <div
                        key={m.id}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 6,
                          border: '1px solid var(--color-border)',
                          background: 'color-mix(in srgb, hsl(var(--card)) 95%, transparent)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-foreground)' }}>
                              {m.batchNumber}
                            </span>
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 600,
                                padding: '1px 5px',
                                borderRadius: 3,
                                background: 'rgba(56, 189, 248, 0.1)',
                                color: '#38bdf8',
                              }}
                            >
                              {m.metalType}
                            </span>
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                            In: {fmtWeight(m.inputNetWeight)} → Out: {fmtWeight(m.outputNetWeight)}
                          </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: 13, fontWeight: 700, color: '#10b981' }}>
                            {recoveryPct}%
                          </div>
                          <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>
                            Recovery
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

        </div>
      )}

      {/* ─── TAB 1: DAILY RATES & AUDIT HISTORY ──────────────────────────────── */}
      {activeTab === 'rates' && (
        <div role="tabpanel" aria-labelledby="metals-tab-rates" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Filters Bar */}
          <div className="metals-filter-bar">
            <div className="metals-search-box">
              <Search size={14} style={{ color: 'var(--color-muted-foreground)', flexShrink: 0 }} />
              <input
                type="text"
                aria-label="Search metal, purity, or source"
                placeholder="Search metal, purity, or source..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  border: 'none',
                  outline: 'none',
                  fontSize: 13,
                  background: 'transparent',
                  color: 'var(--color-foreground)',
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery('')}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', display: 'flex', padding: 2 }}
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <select
                aria-label="Filter rates by metal"
                className="metals-select"
                value={filterMetal}
                onChange={(e) => setFilterMetal(e.target.value)}
              >
                <option value="ALL">All Metals</option>
                <option value="GOLD">Gold</option>
                <option value="SILVER">Silver</option>
                <option value="PLATINUM">Platinum</option>
              </select>

              <select
                aria-label="Filter rates by purity"
                className="metals-select"
                value={filterPurity}
                onChange={(e) => setFilterPurity(e.target.value)}
              >
                <option value="ALL">All Purities</option>
                <option value="24K">24K (Fine)</option>
                <option value="22K">22K (916)</option>
                <option value="18K">18K (750)</option>
                <option value="14K">14K (585)</option>
                <option value="999">999 Silver</option>
                <option value="925">925 Sterling</option>
                <option value="950">950 Platinum</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div
            data-testid="metal-rates-table-region"
            role="region"
            aria-label="Daily metal rates history"
            className="metals-table-card"
          >
            <StickyTableContainer
              maxHeight="none"
              scrollbarLabel="Metal rates table horizontal scrollbar"
              hideNativeScrollbar
              style={{ border: 'none', borderRadius: 0, background: 'transparent' }}
            >
              <table className="metals-table" style={{ width: 'max-content', minWidth: '100%' }}>
              <thead>
                <tr>
                  <th style={TH}>Effective Date</th>
                  <th style={TH}>Time</th>
                  <th style={TH}>Metal</th>
                  <th style={TH}>Purity</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Rate / Gram</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Per Kg</th>
                  <th style={TH}>Scope</th>
                  <th style={TH}>Source</th>
                  <th style={TH}>Status</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {isRatesLoading ? (
                  <tr>
                    <td colSpan={10} style={{ ...TD, textAlign: 'center', padding: 32 }}>
                      Loading metal rate records...
                    </td>
                  </tr>
                ) : filteredRates.length === 0 ? (
                  <tr>
                    <td colSpan={10} style={{ ...TD, textAlign: 'center', padding: 32, color: 'var(--color-muted-foreground)' }}>
                      No metal rate history matching your filters. Click <strong>Set Today&apos;s Rates</strong> to record today&apos;s rates.
                    </td>
                  </tr>
                ) : (
                  filteredRates.map((r) => {
                    const isDraft = r.status === 'DRAFT'
                    const isActive = r.status === 'ACTIVE' || r.status === 'APPROVED'

                    return (
                      <tr key={r.id}>
                        <td style={TD}>{fmtDate(r.effectiveDate)}</td>
                        <td style={{ ...TD, color: 'var(--color-muted-foreground)', fontSize: 12 }}>
                          {fmtTime(r.effectiveDate)}
                        </td>
                        <td style={{ ...TD, fontWeight: 600 }}>{r.metalType}</td>
                        <td style={TD}>{r.purity}</td>
                        <td style={{ ...TD, textAlign: 'right', fontWeight: 700, color: 'hsl(var(--primary))' }}>
                          {fmt(r.ratePerGram)}
                        </td>
                        <td style={{ ...TD, textAlign: 'right', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                          ₹{(Number(r.ratePerGram || 0) * 1000).toLocaleString('en-IN')}
                        </td>
                        <td style={{ ...TD, fontSize: 12 }}>
                          {r.branchId ? 'Branch' : 'Company'}
                        </td>
                        <td style={{ ...TD, color: 'var(--color-muted-foreground)', fontSize: 12 }}>
                          {r.source || 'MANUAL'}
                        </td>
                        <td style={TD}>
                          <StatusBadge status={r.status} />
                        </td>
                        <td style={{ ...TD, textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, justifyContent: 'flex-end' }}>
                            {isDraft && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingRate(r)
                                    setRateModalOpen(true)
                                  }}
                                  className="btn btn-secondary btn-sm"
                                  style={{
                                    padding: '4px 6px',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    borderRadius: 4,
                                    border: '1px solid var(--color-border)',
                                    color: 'var(--color-foreground)',
                                    background: 'var(--color-card)',
                                    cursor: 'pointer',
                                  }}
                                  title="Edit draft rate"
                                  aria-label="Edit draft rate"
                                >
                                  <Pencil size={12} />
                                </button>
                                <button
                                  onClick={() => approveRateMutation.mutate(r.id)}
                                  disabled={approveRateMutation.isPending}
                                  className="btn btn-primary btn-sm"
                                  style={{ padding: '3px 8px', fontSize: 11.5 }}
                                  title="Approve and activate this rate"
                                >
                                  <Check size={12} /> Approve
                                </button>
                              </>
                            )}
                            {isActive && (
                              <span style={{ fontSize: 11, color: '#10b981', fontWeight: 600 }}>
                                Current Active
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </StickyTableContainer>
        </div>
      </div>
    )}

      {/* ─── TAB 4: MELTING & RECOVERY ────────────────────────────────────────── */}
      {activeTab === 'melting' && (() => {
        const filteredMeltings = meltings.filter((m) => {
          if (meltingStatusFilter !== 'ALL' && m.status !== meltingStatusFilter) return false
          if (meltingMetalFilter !== 'ALL' && (m.metalType || '').toUpperCase() !== meltingMetalFilter) return false
          if (meltingSearchQuery.trim()) {
            const q = meltingSearchQuery.trim().toLowerCase()
            const hay = [
              m.meltingNumber,
              m.referenceDocumentNumber,
              m.outputBatchNumber,
              m.operatorName,
              m.warehouse?.name,
              m.counterpartyName,
              m.customer ? `${m.customer.firstName} ${m.customer.lastName || ''}` : '',
              m.supplier?.businessName || m.supplier?.name,
              m.karigar?.name,
            ]
              .filter(Boolean)
              .join(' ')
              .toLowerCase()
            if (!hay.includes(q)) return false
          }
          return true
        })

        const pendingCount = meltings.filter((m) => m.status === 'PENDING_APPROVAL').length
        const activeRunCount = meltings.filter((m) => ['APPROVED', 'IN_PROGRESS', 'COMPLETED'].includes(m.status)).length
        const postedCount = meltings.filter((m) => ['POSTED', 'COMPLETED'].includes(m.status)).length
        const validRecs = meltings.filter((m) => Number(m.recoveryPercentage || 0) > 0)
        const avgRec =
          validRecs.length > 0
            ? validRecs.reduce((sum, m) => sum + Number(m.recoveryPercentage || 0), 0) / validRecs.length
            : 0

        const statusTabs = ['ALL', 'DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'IN_PROGRESS', 'COMPLETED', 'POSTED', 'REJECTED', 'CANCELLED']

        return (
          <div role="tabpanel" aria-labelledby="metals-tab-melting" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Summary Strip */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
              <div className="metals-table-card" style={{ padding: '10px 14px' }}>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Total Batches</div>
                <div style={{ fontSize: 20, fontWeight: 700 }}>{meltings.length}</div>
              </div>
              <div className="metals-table-card" style={{ padding: '10px 14px' }}>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Pending Approval</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: '#f59e0b' }}>{pendingCount}</div>
              </div>
              <div className="metals-table-card" style={{ padding: '10px 14px' }}>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Approved / In Process</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: '#38bdf8' }}>{activeRunCount}</div>
              </div>
              <div className="metals-table-card" style={{ padding: '10px 14px' }}>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Posted to Inventory</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: '#10b981' }}>{postedCount}</div>
              </div>
              <div className="metals-table-card" style={{ padding: '10px 14px' }}>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Average Recovery %</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: '#a7f3d0' }}>{avgRec.toFixed(2)}%</div>
              </div>
            </div>

            {/* Filters & Status Pills */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {statusTabs.map((st) => {
                  const active = meltingStatusFilter === st
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setMeltingStatusFilter(st)}
                      style={{
                        padding: '4px 10px',
                        borderRadius: 999,
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: 'pointer',
                        border: active ? '1px solid hsl(var(--primary))' : '1px solid var(--color-border)',
                        background: active ? 'hsl(var(--primary) / 0.16)' : 'transparent',
                        color: active ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                      }}
                    >
                      {st === 'ALL' ? `All (${meltings.length})` : st.replace(/_/g, ' ')}
                    </button>
                  )
                })}
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <select
                  aria-label="Filter melting by metal"
                  value={meltingMetalFilter}
                  onChange={(e) => setMeltingMetalFilter(e.target.value)}
                  style={{ ...inputStyle, width: 130, height: 32, fontSize: 12 }}
                >
                  <option value="ALL">All Metals</option>
                  <option value="GOLD">Gold</option>
                  <option value="SILVER">Silver</option>
                  <option value="PLATINUM">Platinum</option>
                </select>
                <input
                  type="search"
                  aria-label="Search melting batches"
                  value={meltingSearchQuery}
                  onChange={(e) => setMeltingSearchQuery(e.target.value)}
                  placeholder="Search batch #, lot, doc, operator..."
                  style={{ ...inputStyle, width: 230, height: 32, fontSize: 12 }}
                />
              </div>
            </div>

            <div
              data-testid="metal-melting-table-region"
              role="region"
              aria-label="Melting and recovery batches"
              className="metals-table-card"
            >
              <StickyTableContainer
                maxHeight="none"
                scrollbarLabel="Melting batches table horizontal scrollbar"
                hideNativeScrollbar
                style={{ border: 'none', borderRadius: 0, background: 'transparent' }}
              >
                <table className="metals-table" style={{ width: 'max-content', minWidth: '100%' }}>
                  <thead>
                    <tr>
                      <th style={TH}>Melting Batch #</th>
                      <th style={TH}>Date & Time</th>
                      <th style={TH}>Metal & Process</th>
                      <th style={TH}>Source / Custody</th>
                      <th style={{ ...TH, textAlign: 'right' }}>Input (Net / Fine)</th>
                      <th style={TH}>Target & Output Purity / Form</th>
                      <th style={{ ...TH, textAlign: 'right' }}>Alloys (Wt)</th>
                      <th style={{ ...TH, textAlign: 'right' }}>Output (Net / Fine)</th>
                      <th style={{ ...TH, textAlign: 'right' }}>Recovery %</th>
                      <th style={{ ...TH, textAlign: 'right' }}>Fine Loss</th>
                      <th style={TH}>Destination</th>
                      <th style={TH}>Status</th>
                      <th style={TH}>Operator / Approver</th>
                      <th style={{ ...TH, textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {isMeltingsLoading ? (
                      <tr>
                        <td colSpan={14} style={{ ...TD, textAlign: 'center', padding: 32 }}>
                          Loading melting batches...
                        </td>
                      </tr>
                    ) : filteredMeltings.length === 0 ? (
                      <tr>
                        <td colSpan={14} style={{ ...TD, textAlign: 'center', padding: 32, color: 'var(--color-muted-foreground)' }}>
                          No melting records found. Click{' '}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMeltingBatch(null)
                              setMeltingModalOpen(true)
                            }}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: 'hsl(var(--primary))',
                              fontWeight: 700,
                              cursor: 'pointer',
                              padding: 0,
                              textDecoration: 'underline',
                            }}
                          >
                            New Melting Batch
                          </button>{' '}
                          to record a melting, alloying, or recovery operation.
                        </td>
                      </tr>
                    ) : (
                      filteredMeltings.map((m) => {
                        const counterparty = m.customer
                          ? `${m.customer.firstName} ${m.customer.lastName || ''}`.trim()
                          : m.supplier?.businessName || m.supplier?.name || m.karigar?.name || m.counterpartyName
                        const recPct = Number(m.recoveryPercentage || 0)
                        const lossVal = Number(m.fineMetalLossWeight ?? m.meltingLossWeight ?? 0)
                        const alloyWt = Number(m.totalAlloyWeight || 0)
                        return (
                          <tr key={m.id}>
                            <td style={{ ...TD, fontWeight: 700 }}>
                              <Link
                                to={`/metals/melting/${m.id}`}
                                style={{ color: 'hsl(var(--primary))', textDecoration: 'underline', fontFamily: 'monospace' }}
                              >
                                {m.meltingNumber}
                              </Link>
                              {m.outputBatchNumber && (
                                <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', fontFamily: 'monospace' }}>
                                  {m.outputBatchNumber}
                                </div>
                              )}
                            </td>
                            <td style={TD}>{fmtDate(m.meltingDateTime || m.createdAt)}</td>
                            <td style={TD}>
                              <div style={{ fontWeight: 600 }}>{m.metalType}</div>
                              <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>
                                {(m.processType || 'MELTING').replace(/_/g, ' ')}
                              </div>
                            </td>
                            <td style={TD}>
                              <div>{(m.inputSource || 'EXISTING_INVENTORY').replace(/_/g, ' ')}</div>
                              {counterparty && (
                                <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>{counterparty}</div>
                              )}
                              {m.ownershipType && m.ownershipType !== 'COMPANY' && (
                                <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 4, background: 'rgba(245, 158, 11, 0.16)', color: '#fbbf24' }}>
                                  {m.ownershipType.replace(/_/g, ' ')}
                                </span>
                              )}
                            </td>
                            <td style={{ ...TD, textAlign: 'right' }}>
                              <div style={{ fontWeight: 600 }}>{fmtWeight(m.inputNetWeight)}</div>
                              <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>
                                Fine {fmtWeight(m.inputFineWeight)} ({m.inputPurity || '22K'})
                              </div>
                            </td>
                            <td style={TD}>
                              <div>
                                {m.outputPurity} {m.targetOutputPurity && m.targetOutputPurity !== m.outputPurity ? `(Target ${m.targetOutputPurity})` : ''}
                              </div>
                              <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>
                                {(m.targetOutputFormCustom || m.targetOutputForm || 'HALLMARK_INGOT').replace(/_/g, ' ')}
                              </div>
                            </td>
                            <td style={{ ...TD, textAlign: 'right', color: '#38bdf8' }}>
                              {alloyWt > 0 ? fmtWeight(alloyWt) : '—'}
                            </td>
                            <td style={{ ...TD, textAlign: 'right' }}>
                              <div style={{ fontWeight: 600 }}>
                                {Number(m.outputNetWeight) > 0 ? fmtWeight(m.outputNetWeight) : 'Pending'}
                              </div>
                              {Number(m.outputFineWeight) > 0 && (
                                <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>
                                  Fine {fmtWeight(m.outputFineWeight)}
                                </div>
                              )}
                            </td>
                            <td style={{ ...TD, textAlign: 'right', fontWeight: 700, color: recPct > 100 ? '#f43f5e' : '#10b981' }}>
                              {Number(m.outputNetWeight) > 0 ? `${recPct.toFixed(2)}%` : '—'}
                              {m.requiresVarianceApproval && !m.varianceApprovedAt && (
                                <div style={{ fontSize: 10, color: '#fb7185' }}>Needs Override</div>
                              )}
                            </td>
                            <td style={{ ...TD, textAlign: 'right', color: '#ef4444' }}>
                              {Number(m.outputNetWeight) > 0 ? fmtWeight(lossVal) : '—'}
                            </td>
                            <td style={TD}>
                              <div>{m.warehouse?.name || 'Main Vault'}</div>
                              {(m.destinationVaultName || m.destinationLocation?.bin) && (
                                <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>
                                  {[m.destinationVaultName, m.destinationLocation?.bin].filter(Boolean).join(' / ')}
                                </div>
                              )}
                            </td>
                            <td style={TD}>
                              <StatusBadge status={m.status} />
                            </td>
                            <td style={TD}>
                              <div>{m.operatorEmployee?.name || m.operatorName || 'Workshop Smith'}</div>
                              {m.approvedByName && (
                                <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>
                                  Appr: {m.approvedByName}
                                </div>
                              )}
                            </td>
                            <td style={{ ...TD, textAlign: 'right', whiteSpace: 'nowrap' }}>
                              <div style={{ display: 'inline-flex', gap: 6 }}>
                                <Link
                                  to={`/metals/melting/${m.id}`}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    padding: '4px 8px',
                                    borderRadius: 6,
                                    border: '1px solid var(--color-border)',
                                    fontSize: 11.5,
                                    color: 'var(--color-foreground)',
                                    textDecoration: 'none',
                                  }}
                                >
                                  <Eye size={12} /> View
                                </Link>
                                {['DRAFT', 'REJECTED'].includes(m.status) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingMeltingBatch(m)
                                      setMeltingModalOpen(true)
                                    }}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 4,
                                      padding: '4px 8px',
                                      borderRadius: 6,
                                      border: '1px solid hsl(var(--primary) / 0.45)',
                                      background: 'hsl(var(--primary) / 0.1)',
                                      color: 'hsl(var(--primary))',
                                      fontSize: 11.5,
                                      cursor: 'pointer',
                                    }}
                                  >
                                    <Pencil size={12} /> Edit
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </StickyTableContainer>
            </div>
          </div>
        )
      })()}

      {/* ─── TAB 5: REFINING ─────────────────────────────────────────────────── */}
      {activeTab === 'refining' && (
        searchParams.get('batch') ? (
          <RefiningDetailsContent
            batchId={searchParams.get('batch')!}
            isFullPage
            onBack={() => setSearchParams({ tab: 'refining' })}
            onOpenReceive={(batch) => {
              setReceiveBatchId(batch.id)
              setReceiveModalOpen(true)
            }}
            onOpenTraceability={(refNum) => {
              setDetailsBatch(null)
              navigate(`/inventory/ledger?report=metals&q=${encodeURIComponent(refNum)}`)
            }}
            onUpdated={() => {
              refetchRefinings()
            }}
          />
        ) : (
          <RefiningOperationsTab
            refinings={refinings}
            isLoading={isRefiningsLoading}
            onOpenSendModal={() => setRefiningModalOpen(true)}
            onOpenReceiveModal={(batchId) => {
              setReceiveBatchId(batchId)
              setReceiveModalOpen(true)
            }}
            onOpenDetailsModal={(batch) => setDetailsBatch(batch)}
          />
        )
      )}

      {/* ─── MODAL 1: SET NEW METAL RATE ─────────────────────────────────────── */}
      {isRateModalOpen && (
        <SetRateModal
          editingRate={editingRate}
          onClose={() => {
            setRateModalOpen(false)
            setEditingRate(null)
          }}
          onSuccess={() => {
            setRateModalOpen(false)
            setEditingRate(null)
            refetchRates()
            queryClient.invalidateQueries({ queryKey: ['gold-rates'] })
          }}
        />
      )}

      {/* ─── MODAL 4: MELTING BATCH ──────────────────────────────────────────── */}
      <MeltingBatchFormModal
        isOpen={isMeltingModalOpen}
        editBatch={editingMeltingBatch}
        onClose={() => {
          setMeltingModalOpen(false)
          setEditingMeltingBatch(null)
        }}
        onSuccess={() => {
          setMeltingModalOpen(false)
          setEditingMeltingBatch(null)
          refetchMeltings()
          queryClient.invalidateQueries({ queryKey: ['inventory'] })
        }}
      />

      {/* ─── MODAL 5: REFINING BATCH ─────────────────────────────────────────── */}
      {isRefiningModalOpen && (
        <RefiningBatchModal
          onClose={() => setRefiningModalOpen(false)}
          onSuccess={() => {
            setRefiningModalOpen(false)
            refetchRefinings()
            queryClient.invalidateQueries({ queryKey: ['refining-reports'] })
            queryClient.invalidateQueries({ queryKey: ['inventory'] })
          }}
        />
      )}

      {/* ─── MODAL 5B: RECEIVE REFINED METAL ─────────────────────────────────── */}
      {isReceiveModalOpen && (
        <ReceiveRefinedMetalModal
          batches={refinings}
          initialBatchId={receiveBatchId}
          warehouses={warehouses}
          onClose={() => {
            setReceiveModalOpen(false)
            setReceiveBatchId(undefined)
          }}
          onSuccess={() => {
            setReceiveModalOpen(false)
            setReceiveBatchId(undefined)
            refetchRefinings()
            queryClient.invalidateQueries({ queryKey: ['refining-reports'] })
            queryClient.invalidateQueries({ queryKey: ['inventory'] })
          }}
        />
      )}

      {/* ─── MODAL 5C: REFINING BATCH DETAILS & TIMELINE ─────────────────────── */}
      {detailsBatch && (
        <RefiningDetailsModal
          batchId={detailsBatch.id}
          initialBatch={detailsBatch}
          onClose={() => setDetailsBatch(null)}
          onOpenFullPage={(refNum) => {
            setDetailsBatch(null)
            setSearchParams({ tab: 'refining', batch: refNum })
          }}
          onOpenReceive={(batch) => {
            setDetailsBatch(null)
            setReceiveBatchId(batch.id)
            setReceiveModalOpen(true)
          }}
          onOpenTraceability={(refNum) => {
            setDetailsBatch(null)
            navigate(`/inventory/ledger?report=metals&q=${encodeURIComponent(refNum)}`)
          }}
          onUpdated={() => {
            refetchRefinings()
          }}
        />
      )}
    </div>
  )
}

// ─── Subcomponents ────────────────────────────────────────────────────────────

function RateCard({
  label,
  metal,
  purity,
  rate,
  unit,
  effectiveDate,
  status,
  highlight,
}: {
  label: string
  metal: string
  purity: string
  rate: number
  unit: string
  effectiveDate?: string
  status: string
  highlight?: boolean
}) {
  const isGold = metal === 'GOLD'
  const isSilver = metal === 'SILVER'
  const upperStatus = (status || '').toUpperCase()
  const isLive = upperStatus === 'ACTIVE' || upperStatus === 'APPROVED'

  const symbolCode = isGold
    ? purity === '22K'
      ? 'AU · 916'
      : purity === '18K'
      ? 'AU · 750'
      : `AU · ${purity}`
    : isSilver
    ? `AG · ${purity}`
    : `PT · ${purity}`

  const accentColor = isGold ? '#f59e0b' : isSilver ? '#94a3b8' : '#38bdf8'
  const barGradient = isGold
    ? highlight
      ? 'linear-gradient(90deg, #f59e0b, #fbbf24, #d97706)'
      : 'linear-gradient(90deg, #d97706, #f59e0b)'
    : isSilver
    ? 'linear-gradient(90deg, #64748b, #cbd5e1)'
    : 'linear-gradient(90deg, #0284c7, #38bdf8)'

  const updatedLabel = effectiveDate
    ? new Date(effectiveDate).toLocaleTimeString('en-IN', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      })
    : 'Benchmark'

  return (
    <article
      className="metals-rate-card"
      data-highlight={highlight ? 'true' : undefined}
    >
      {/* Top metal accent shimmer bar */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: highlight ? 3 : 2,
          background: barGradient,
        }}
      />

      <div>
        {/* Row 1: Metal code badge + status pill */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 10.5,
              fontWeight: 700,
              letterSpacing: '0.06em',
              color: isSilver ? 'var(--color-muted-foreground)' : accentColor,
              whiteSpace: 'nowrap',
            }}
          >
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: accentColor,
                display: 'inline-block',
                boxShadow: `0 0 6px ${accentColor}`,
                flexShrink: 0,
              }}
            />
            {symbolCode}
          </span>

          <span
            style={{
              fontSize: 10,
              fontWeight: 700,
              padding: '2px 7px',
              borderRadius: 999,
              background: isLive ? 'rgba(16, 185, 129, 0.14)' : 'hsl(var(--muted))',
              color: isLive ? '#10b981' : 'var(--color-muted-foreground)',
              border: isLive ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid var(--color-border)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              letterSpacing: '0.03em',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            {isLive && (
              <span style={{ width: 5, height: 5, borderRadius: '50%', background: '#10b981', flexShrink: 0 }} />
            )}
            {upperStatus}
          </span>
        </div>

        {/* Row 2: Full commodity title on single balanced line */}
        <div
          title={label}
          style={{
            marginTop: 8,
            fontSize: 12.5,
            fontWeight: 600,
            color: 'var(--color-foreground)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {label}
        </div>

        {/* Row 3: Spot price figure */}
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 5, marginTop: 8 }}>
          <span className="metals-rate-value">₹{rate.toLocaleString('en-IN')}</span>
          <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>
            {unit}
          </span>
        </div>
      </div>

      {/* Row 4: Clean single-line footer */}
      <div
        style={{
          marginTop: 12,
          paddingTop: 9,
          borderTop: '1px solid color-mix(in srgb, var(--color-border) 65%, transparent)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
        }}
      >
        {isSilver && rate > 0 ? (
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 700,
              color: 'var(--color-foreground)',
              background: 'color-mix(in srgb, hsl(var(--muted)) 70%, transparent)',
              padding: '2px 7px',
              borderRadius: 4,
              border: '1px solid var(--color-border)',
              whiteSpace: 'nowrap',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            ₹{(rate * 1000).toLocaleString('en-IN')}/kg
          </span>
        ) : highlight ? (
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 700,
              color: '#f59e0b',
              background: 'rgba(245, 158, 11, 0.12)',
              padding: '2px 7px',
              borderRadius: 4,
              border: '1px solid rgba(245, 158, 11, 0.28)',
              whiteSpace: 'nowrap',
            }}
          >
            ★ Hallmark
          </span>
        ) : (
          <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>
            {purity ? `${purity} Std` : 'Spot'}
          </span>
        )}

        <div
          style={{
            fontSize: 11,
            color: 'var(--color-muted-foreground)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            whiteSpace: 'nowrap',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          <Clock size={11} style={{ opacity: 0.75, flexShrink: 0 }} />
          <span>{updatedLabel}</span>
        </div>
      </div>
    </article>
  )
}

function StatusBadge({ status }: { status: string }) {
  const upper = (status || '').toUpperCase()
  let bg = 'hsl(var(--muted))'
  let color = 'var(--color-foreground)'
  let border = '1px solid var(--color-border)'

  if (upper === 'ACTIVE' || upper === 'APPROVED' || upper === 'COMPLETED' || upper === 'POSTED') {
    bg = 'rgba(16, 185, 129, 0.14)'
    color = '#10b981'
    border = '1px solid rgba(16, 185, 129, 0.3)'
  } else if (upper === 'DRAFT' || upper === 'PENDING') {
    bg = 'rgba(245, 158, 11, 0.14)'
    color = '#f59e0b'
    border = '1px solid rgba(245, 158, 11, 0.3)'
  } else if (upper === 'EXPIRED' || upper === 'CANCELLED' || upper === 'REJECTED') {
    bg = 'rgba(239, 68, 68, 0.14)'
    color = '#ef4444'
    border = '1px solid rgba(239, 68, 68, 0.3)'
  }

  return (
    <span
      style={{
        fontSize: 10.5,
        fontWeight: 600,
        padding: '2px 8px',
        borderRadius: 999,
        background: bg,
        color,
        border,
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        whiteSpace: 'nowrap',
      }}
    >
      {(upper === 'ACTIVE' || upper === 'APPROVED' || upper === 'COMPLETED' || upper === 'POSTED') && (
        <span style={{ width: 5, height: 5, borderRadius: '50%', background: '#10b981' }} />
      )}
      {upper}
    </span>
  )
}

// ─── Modal 1: Set Rate ─────────────────────────────────────────────────────────

function SetRateModal({
  editingRate,
  onClose,
  onSuccess,
}: {
  editingRate?: MetalRate | null
  onClose: () => void
  onSuccess: () => void
}) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [modalMode, setModalMode] = useState<'single' | 'batch'>('single')

  // Single Rate State
  const [metalType, setMetalType] = useState(() => editingRate?.metalType || 'GOLD')
  const [purity, setPurity] = useState(() => editingRate?.purity || '22K')
  const [rateUnit, setRateUnit] = useState<'GRAM' | 'KG'>('GRAM')
  const [inputRate, setInputRate] = useState(() => (editingRate?.ratePerGram ? String(editingRate.ratePerGram) : '7250'))
  const [effectiveDate, setEffectiveDate] = useState(() =>
    editingRate?.effectiveDate
      ? new Date(editingRate.effectiveDate).toISOString().split('T')[0]
      : new Date().toISOString().split('T')[0]
  )
  const [effectiveTime, setEffectiveTime] = useState(() =>
    editingRate?.effectiveDate
      ? new Date(editingRate.effectiveDate).toTimeString().slice(0, 5)
      : new Date().toTimeString().slice(0, 5)
  )
  const [source, setSource] = useState(() => editingRate?.source || 'MANUAL')
  const [scope, setScope] = useState<'ALL' | 'BRANCH'>(() => (editingRate?.branchId ? 'BRANCH' : 'ALL'))
  const [status, setStatus] = useState<'ACTIVE' | 'DRAFT'>(() => (editingRate?.status === 'ACTIVE' ? 'ACTIVE' : 'DRAFT'))

  // Batch Rates State (covering all categories of Gold, Silver, and Platinum)
  // 1. Gold (6 categories)
  const [batchGold24, setBatchGold24] = useState('7870')
  const [batchGold22, setBatchGold22] = useState('7250')
  const [batchGold20, setBatchGold20] = useState('6600')
  const [batchGold18, setBatchGold18] = useState('5900')
  const [batchGold14, setBatchGold14] = useState('4620')
  const [batchGold9, setBatchGold9] = useState('2950')

  // 2. Silver (4 categories + Unit selector)
  const [batchSilverUnit, setBatchSilverUnit] = useState<'GRAM' | 'KG'>('KG')
  const [batchSilver999, setBatchSilver999] = useState('95000') // 95,000 / kg = 95 / g
  const [batchSilver925, setBatchSilver925] = useState('88000') // 88,000 / kg = 88 / g
  const [batchSilver900, setBatchSilver900] = useState('85500') // 85,500 / kg = 85.5 / g
  const [batchSilver800, setBatchSilver800] = useState('76000') // 76,000 / kg = 76 / g

  // 3. Platinum (2 categories)
  const [batchPlatinum950, setBatchPlatinum950] = useState('3450')
  const [batchPlatinum900, setBatchPlatinum900] = useState('3100')

  // 4. Batch Activation, Audit & Governance (matches Single Metal Rate)
  const [batchStatus, setBatchStatus] = useState<'ACTIVE' | 'DRAFT'>('ACTIVE')
  const [batchScope, setBatchScope] = useState<'ALL' | 'BRANCH'>('ALL')
  const [batchEffectiveDate, setBatchEffectiveDate] = useState(() => new Date().toISOString().split('T')[0])
  const [batchEffectiveTime, setBatchEffectiveTime] = useState(() => new Date().toTimeString().slice(0, 5))
  const [batchSource, setBatchSource] = useState('IBJA')

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Derived rate per gram for single mode
  const rawNum = parseFloat(inputRate) || 0
  const ratePerGramCalculated = rateUnit === 'KG' ? rawNum / 1000 : rawNum
  const equivalentKgCalculated = rateUnit === 'KG' ? rawNum : rawNum * 1000

  // Derived silver rate per gram for batch mode
  const getBatchSilverPerGram = (val: string) => {
    const raw = parseFloat(val) || 0
    return batchSilverUnit === 'KG' ? raw / 1000 : raw
  }

  // Auto-calculation functions for all categories
  const autoDeriveGoldFrom24K = (g24Val: string) => {
    setBatchGold24(g24Val)
    const base = parseFloat(g24Val) || 0
    if (base > 0) {
      setBatchGold22(String(Math.round(base * 0.916)))
      setBatchGold20(String(Math.round(base * 0.833)))
      setBatchGold18(String(Math.round(base * 0.750)))
      setBatchGold14(String(Math.round(base * 0.585)))
      setBatchGold9(String(Math.round(base * 0.375)))
    }
  }

  const autoDeriveSilverFrom999 = (s999Val: string) => {
    setBatchSilver999(s999Val)
    const base = parseFloat(s999Val) || 0
    if (base > 0) {
      const f925 = 0.925 / 0.999
      const f900 = 0.900 / 0.999
      const f800 = 0.800 / 0.999
      setBatchSilver925(String(Math.round(base * f925)))
      setBatchSilver900(String(Math.round(base * f900)))
      setBatchSilver800(String(Math.round(base * f800)))
    }
  }

  const autoDerivePlatinumFrom950 = (pt950Val: string) => {
    setBatchPlatinum950(pt950Val)
    const base = parseFloat(pt950Val) || 0
    if (base > 0) {
      const f900 = 0.900 / 0.950
      setBatchPlatinum900(String(Math.round(base * f900)))
    }
  }

  const handleToggleBatchSilverUnit = (newUnit: 'GRAM' | 'KG') => {
    if (newUnit === batchSilverUnit) return
    const factor = newUnit === 'KG' ? 1000 : 0.001
    const convert = (str: string) => {
      const n = parseFloat(str) || 0
      return newUnit === 'KG' ? String(Math.round(n * factor)) : String(Number((n * factor).toFixed(2)))
    }
    setBatchSilver999(convert(batchSilver999))
    setBatchSilver925(convert(batchSilver925))
    setBatchSilver900(convert(batchSilver900))
    setBatchSilver800(convert(batchSilver800))
    setBatchSilverUnit(newUnit)
  }

  const handleSingleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      if (ratePerGramCalculated <= 0) {
        throw new Error('Please enter a valid positive metal rate.')
      }

      const isoEffectiveDate = new Date(`${effectiveDate}T${effectiveTime}:00`).toISOString()
      const branchId = scope === 'BRANCH' ? user?.branchId || null : null

      if (editingRate?.id) {
        await metalsApi.updateRate(editingRate.id, {
          metalType,
          purity,
          ratePerGram: Number(ratePerGramCalculated.toFixed(2)),
          effectiveDate: isoEffectiveDate,
          source,
          branchId: branchId || undefined,
          status,
          autoApprove: status === 'ACTIVE',
        })
        toast.success(`${metalType} ${purity} draft rate updated successfully.`)
        onSuccess()
      } else {
        const created = await metalsApi.createRate({
          metalType,
          purity,
          ratePerGram: Number(ratePerGramCalculated.toFixed(2)),
          effectiveDate: isoEffectiveDate,
          source,
          branchId: branchId || undefined,
          autoApprove: status === 'ACTIVE',
          status,
        })

        if (created?.id && status === 'ACTIVE') {
          try {
            await metalsApi.approveRate(created.id)
          } catch {
            // If backend already approved atomically via autoApprove
          }
        }

        toast.success(`${metalType} ${purity} rate updated successfully.`)
        onSuccess()
      }
    } catch (err: any) {
      setError(err.message || 'Failed to save rate.')
    } finally {
      setSaving(false)
    }
  }

  const handleBatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const g24 = parseFloat(batchGold24) || 0
      const g22 = parseFloat(batchGold22) || 0
      const g20 = parseFloat(batchGold20) || 0
      const g18 = parseFloat(batchGold18) || 0
      const g14 = parseFloat(batchGold14) || 0
      const g9 = parseFloat(batchGold9) || 0

      const s999 = getBatchSilverPerGram(batchSilver999)
      const s925 = getBatchSilverPerGram(batchSilver925)
      const s900 = getBatchSilverPerGram(batchSilver900)
      const s800 = getBatchSilverPerGram(batchSilver800)

      const pt950 = parseFloat(batchPlatinum950) || 0
      const pt900 = parseFloat(batchPlatinum900) || 0

      if (g24 <= 0 || s999 <= 0 || pt950 <= 0) {
        throw new Error('Please enter valid positive benchmark rates for base Gold 24K, Silver 999, and Platinum Pt 950.')
      }

      const ratesPayload: Array<{ metalType: 'GOLD' | 'SILVER' | 'PLATINUM'; purity: string; ratePerGram: number }> = []

      // Gold: all 6 categories
      if (g24 > 0) ratesPayload.push({ metalType: 'GOLD', purity: '24K', ratePerGram: g24 })
      if (g22 > 0) ratesPayload.push({ metalType: 'GOLD', purity: '22K', ratePerGram: g22 })
      if (g20 > 0) ratesPayload.push({ metalType: 'GOLD', purity: '20K', ratePerGram: g20 })
      if (g18 > 0) ratesPayload.push({ metalType: 'GOLD', purity: '18K', ratePerGram: g18 })
      if (g14 > 0) ratesPayload.push({ metalType: 'GOLD', purity: '14K', ratePerGram: g14 })
      if (g9 > 0) ratesPayload.push({ metalType: 'GOLD', purity: '9K', ratePerGram: g9 })

      // Silver: all 4 categories
      if (s999 > 0) ratesPayload.push({ metalType: 'SILVER', purity: '999', ratePerGram: Number(s999.toFixed(2)) })
      if (s925 > 0) ratesPayload.push({ metalType: 'SILVER', purity: '925', ratePerGram: Number(s925.toFixed(2)) })
      if (s900 > 0) ratesPayload.push({ metalType: 'SILVER', purity: '900', ratePerGram: Number(s900.toFixed(2)) })
      if (s800 > 0) ratesPayload.push({ metalType: 'SILVER', purity: '800', ratePerGram: Number(s800.toFixed(2)) })

      // Platinum: all 2 categories
      if (pt950 > 0) ratesPayload.push({ metalType: 'PLATINUM', purity: '950', ratePerGram: pt950 })
      if (pt900 > 0) ratesPayload.push({ metalType: 'PLATINUM', purity: '900', ratePerGram: pt900 })

      const isoEffectiveDate = new Date(`${batchEffectiveDate}T${batchEffectiveTime}:00`).toISOString()
      const branchId = batchScope === 'BRANCH' ? user?.branchId || null : null

      await metalsApi.createBatchRates({
        effectiveDate: isoEffectiveDate,
        source: batchSource,
        branchId: branchId || undefined,
        status: batchStatus,
        autoApprove: batchStatus === 'ACTIVE',
        rates: ratesPayload,
      })

      toast.success(
        batchStatus === 'ACTIVE'
          ? "Today's benchmark rates across all Gold, Silver & Platinum categories published and activated."
          : 'Benchmark rates across all categories saved as Draft for audit approval.'
      )
      onSuccess()
    } catch (err: any) {
      setError(err.message || 'Failed to save benchmark rates matrix.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <ModalBackdrop
      onClose={onClose}
      title={editingRate ? `Edit Draft Metal Rate (${editingRate.metalType} ${editingRate.purity})` : 'Set Daily Metal Rate'}
      width={modalMode === 'batch' ? 660 : 520}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* Mode selector tab (hidden when editing a draft rate) */}
        {!editingRate ? (
          <div style={{ display: 'flex', gap: 8, borderBottom: '1px solid var(--color-border)', paddingBottom: 10 }}>
            <button
              type="button"
              onClick={() => setModalMode('single')}
              style={{
                flex: 1,
                padding: '7px 12px',
                borderRadius: 4,
                fontSize: 12.5,
                fontWeight: 600,
                cursor: 'pointer',
                border: modalMode === 'single' ? '1px solid hsl(var(--primary))' : '1px solid var(--color-border)',
                background: modalMode === 'single' ? 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)' : 'var(--color-card)',
                color: modalMode === 'single' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
              }}
            >
              Single Metal Rate
            </button>
            <button
              type="button"
              onClick={() => setModalMode('batch')}
              style={{
                flex: 1,
                padding: '7px 12px',
                borderRadius: 4,
                fontSize: 12.5,
                fontWeight: 600,
                cursor: 'pointer',
                border: modalMode === 'batch' ? '1px solid hsl(var(--primary))' : '1px solid var(--color-border)',
                background: modalMode === 'batch' ? 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)' : 'var(--color-card)',
                color: modalMode === 'batch' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
              }}
            >
              Daily Benchmark Matrix (All 3 Metals)
            </button>
          </div>
        ) : (
          <div
            style={{
              padding: '6px 10px',
              borderRadius: 4,
              fontSize: 12,
              background: 'color-mix(in srgb, hsl(var(--primary)) 10%, transparent)',
              color: 'hsl(var(--primary))',
              border: '1px solid color-mix(in srgb, hsl(var(--primary)) 25%, transparent)',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <span>✏️</span> Editing draft rate before approval. Changes take effect upon saving.
          </div>
        )}

        {error && <div className="alert alert-error" style={{ fontSize: 12.5, color: '#dc2626' }}>{error}</div>}

        {modalMode === 'single' ? (
          <form onSubmit={handleSingleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Metal Type *</label>
                <select
                  value={metalType}
                  onChange={(e) => {
                    const m = e.target.value
                    setMetalType(m)
                    if (m === 'GOLD') {
                      setPurity('22K')
                      setInputRate('7250')
                      setRateUnit('GRAM')
                    } else if (m === 'SILVER') {
                      setPurity('999')
                      setInputRate('95000')
                      setRateUnit('KG')
                    } else if (m === 'PLATINUM') {
                      setPurity('950')
                      setInputRate('3450')
                      setRateUnit('GRAM')
                    }
                  }}
                  style={inputStyle}
                >
                  <option value="GOLD">Gold (Au)</option>
                  <option value="SILVER">Silver (Ag)</option>
                  <option value="PLATINUM">Platinum (Pt)</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Purity / Fineness *</label>
                <select value={purity} onChange={(e) => setPurity(e.target.value)} style={inputStyle}>
                  {metalType === 'GOLD' && (
                    <>
                      <option value="24K">24K (99.9% Fine Gold)</option>
                      <option value="22K">22K (91.6% Hallmark 916)</option>
                      <option value="20K">20K (83.3% Hallmark 833)</option>
                      <option value="18K">18K (75.0% Hallmark 750)</option>
                      <option value="14K">14K (58.5% Hallmark 585)</option>
                      <option value="9K">9K (37.5% Hallmark 375)</option>
                    </>
                  )}
                  {metalType === 'SILVER' && (
                    <>
                      <option value="999">999 Fine Silver Bullion (99.9%)</option>
                      <option value="925">925 Sterling Silver (92.5%)</option>
                      <option value="900">900 Coin Silver (90.0%)</option>
                      <option value="800">800 German Silver (80.0%)</option>
                    </>
                  )}
                  {metalType === 'PLATINUM' && (
                    <>
                      <option value="950">Pt 950 (95.0% Fine Platinum)</option>
                      <option value="900">Pt 900 (90.0% Platinum)</option>
                    </>
                  )}
                </select>
              </div>
            </div>

            {/* Rate input with unit selector */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Rate Value *</label>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    onClick={() => {
                      if (rateUnit === 'KG') {
                        setInputRate(String(Number(ratePerGramCalculated.toFixed(2))))
                      }
                      setRateUnit('GRAM')
                    }}
                    style={{
                      padding: '2px 8px', borderRadius: 3, fontSize: 11, fontWeight: 600, cursor: 'pointer',
                      border: rateUnit === 'GRAM' ? '1px solid hsl(var(--primary))' : '1px solid var(--color-border)',
                      background: rateUnit === 'GRAM' ? 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)' : 'var(--color-card)',
                      color: rateUnit === 'GRAM' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                    }}
                  >
                    ₹ / gram
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (rateUnit === 'GRAM') {
                        setInputRate(String(Math.round(ratePerGramCalculated * 1000)))
                      }
                      setRateUnit('KG')
                    }}
                    style={{
                      padding: '2px 8px', borderRadius: 3, fontSize: 11, fontWeight: 600, cursor: 'pointer',
                      border: rateUnit === 'KG' ? '1px solid hsl(var(--primary))' : '1px solid var(--color-border)',
                      background: rateUnit === 'KG' ? 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)' : 'var(--color-card)',
                      color: rateUnit === 'KG' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                    }}
                  >
                    ₹ / kg
                  </button>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 13, color: 'var(--color-muted-foreground)' }}>₹</span>
                <input
                  type="number"
                  step="0.01"
                  value={inputRate}
                  onChange={(e) => setInputRate(e.target.value)}
                  placeholder={rateUnit === 'KG' ? 'e.g. 95000' : 'e.g. 7250'}
                  style={inputStyle}
                  required
                />
                <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>
                  / {rateUnit === 'KG' ? 'kg' : 'gram'}
                </span>
              </div>

              {/* Explicit unit conversion preview badge */}
              <div style={{
                marginTop: 6, padding: '6px 10px', borderRadius: 4,
                background: 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)',
                border: '1px solid color-mix(in srgb, hsl(var(--primary)) 25%, transparent)',
                fontSize: 11.5, display: 'flex', justifyContent: 'space-between',
              }}>
                <span>
                  System stored rate: <strong>₹{ratePerGramCalculated.toFixed(2)} / gram</strong>
                </span>
                <span style={{ color: 'var(--color-muted-foreground)' }}>
                  Equivalent: ₹{equivalentKgCalculated.toLocaleString('en-IN', { maximumFractionDigits: 2 })} / kg
                </span>
              </div>
            </div>

            {/* Effective Date & Time */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Effective Date *</label>
                <input
                  type="date"
                  value={effectiveDate}
                  onChange={(e) => setEffectiveDate(e.target.value)}
                  style={inputStyle}
                  required
                />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Effective Time *</label>
                <input
                  type="time"
                  value={effectiveTime}
                  onChange={(e) => setEffectiveTime(e.target.value)}
                  style={inputStyle}
                  required
                />
              </div>
            </div>

            {/* Source & Scope */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Source / Market Benchmark</label>
                <select value={source} onChange={(e) => setSource(e.target.value)} style={inputStyle}>
                  <option value="MANUAL">Manual Store Update</option>
                  <option value="IBJA">IBJA Morning Benchmark</option>
                  <option value="MCX">MCX Spot Market</option>
                  <option value="BOARD_RATE">Association Board Rate</option>
                  <option value="REUTERS">Reuters Spot Feed</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Applicable Scope</label>
                <select value={scope} onChange={(e) => setScope(e.target.value as any)} style={inputStyle}>
                  <option value="ALL">All Showrooms (Company-wide)</option>
                  <option value="BRANCH">Active Showroom Only</option>
                </select>
              </div>
            </div>

            {/* Activation status */}
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Activation & Audit</label>
              <select value={status} onChange={(e) => setStatus(e.target.value as any)} style={inputStyle}>
                <option value="ACTIVE">Publish & Activate Immediately (Atomically expires prior rate)</option>
                <option value="DRAFT">Save as Draft (Requires separate approval)</option>
              </select>
            </div>

            <ModalFooter
              onClose={onClose}
              saving={saving}
              submitLabel={
                editingRate
                  ? status === 'ACTIVE'
                    ? 'Update & Activate Rate'
                    : 'Update Draft Rate'
                  : status === 'ACTIVE'
                  ? 'Save & Publish Rate'
                  : 'Save as Draft'
              }
            />
          </form>
        ) : (
          <form onSubmit={handleBatchSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              Set today's standard rates across all primary bullion benchmarks and fineness categories in one step. Previous active benchmark rates will be cleanly retired into audit history.
            </div>

            {/* ─── 1. GOLD SECTION (All 6 Categories) ─── */}
            <div
              style={{
                background: 'color-mix(in srgb, hsl(var(--primary)) 4%, var(--color-card))',
                border: '1px solid color-mix(in srgb, hsl(var(--primary)) 20%, var(--color-border))',
                borderRadius: 6,
                padding: 12,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 14 }}>🥇</span>
                  <strong style={{ fontSize: 13, color: 'var(--color-foreground)' }}>Gold (Au) Categories</strong>
                  <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>(6 Purities • ₹/g)</span>
                </div>
                <button
                  type="button"
                  onClick={() => autoDeriveGoldFrom24K(batchGold24)}
                  style={{
                    fontSize: 11,
                    color: 'hsl(var(--primary))',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    fontWeight: 600,
                  }}
                  title="Auto-calculate 22K, 20K, 18K, 14K, 9K based on 24K rate"
                >
                  ⚡ Auto-Derive from 24K
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 3 }}>24K (Fine 999) *</label>
                  <input
                    type="number"
                    step="0.01"
                    value={batchGold24}
                    onChange={(e) => autoDeriveGoldFrom24K(e.target.value)}
                    style={inputStyle}
                    required
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 3 }}>22K (Hallmark 916) *</label>
                  <input
                    type="number"
                    step="0.01"
                    value={batchGold22}
                    onChange={(e) => setBatchGold22(e.target.value)}
                    style={inputStyle}
                    required
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 3 }}>20K (Hallmark 833)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={batchGold20}
                    onChange={(e) => setBatchGold20(e.target.value)}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 3 }}>18K (Hallmark 750) *</label>
                  <input
                    type="number"
                    step="0.01"
                    value={batchGold18}
                    onChange={(e) => setBatchGold18(e.target.value)}
                    style={inputStyle}
                    required
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 3 }}>14K (Hallmark 585)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={batchGold14}
                    onChange={(e) => setBatchGold14(e.target.value)}
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 3 }}>9K (Hallmark 375)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={batchGold9}
                    onChange={(e) => setBatchGold9(e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>
            </div>

            {/* ─── 2. SILVER SECTION (All 4 Categories + Unit Selector) ─── */}
            <div
              style={{
                background: 'color-mix(in srgb, hsl(var(--muted)) 20%, var(--color-card))',
                border: '1px solid var(--color-border)',
                borderRadius: 6,
                padding: 12,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 14 }}>🥈</span>
                  <strong style={{ fontSize: 13, color: 'var(--color-foreground)' }}>Silver (Ag) Categories</strong>
                  <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>(4 Purities)</span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => autoDeriveSilverFrom999(batchSilver999)}
                    style={{
                      fontSize: 11,
                      color: 'hsl(var(--primary))',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      fontWeight: 600,
                    }}
                    title="Auto-calculate 925, 900, 800 based on 999 fine rate"
                  >
                    ⚡ Auto-Derive from 999
                  </button>

                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      onClick={() => handleToggleBatchSilverUnit('GRAM')}
                      style={{
                        padding: '2px 8px',
                        borderRadius: 3,
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: 'pointer',
                        border: batchSilverUnit === 'GRAM' ? '1px solid hsl(var(--primary))' : '1px solid var(--color-border)',
                        background: batchSilverUnit === 'GRAM' ? 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)' : 'var(--color-card)',
                        color: batchSilverUnit === 'GRAM' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                      }}
                    >
                      ₹ / gram
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleBatchSilverUnit('KG')}
                      style={{
                        padding: '2px 8px',
                        borderRadius: 3,
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: 'pointer',
                        border: batchSilverUnit === 'KG' ? '1px solid hsl(var(--primary))' : '1px solid var(--color-border)',
                        background: batchSilverUnit === 'KG' ? 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)' : 'var(--color-card)',
                        color: batchSilverUnit === 'KG' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                      }}
                    >
                      ₹ / kg
                    </button>
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 3 }}>999 Fine Bullion *</label>
                  <input
                    type="number"
                    step="0.01"
                    value={batchSilver999}
                    onChange={(e) => autoDeriveSilverFrom999(e.target.value)}
                    style={inputStyle}
                    required
                  />
                  <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                    Stored: <strong>₹{getBatchSilverPerGram(batchSilver999).toFixed(2)}/g</strong>
                  </div>
                </div>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 3 }}>925 Sterling Silver</label>
                  <input
                    type="number"
                    step="0.01"
                    value={batchSilver925}
                    onChange={(e) => setBatchSilver925(e.target.value)}
                    style={inputStyle}
                  />
                  <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                    Stored: <strong>₹{getBatchSilverPerGram(batchSilver925).toFixed(2)}/g</strong>
                  </div>
                </div>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 3 }}>900 Coin Silver</label>
                  <input
                    type="number"
                    step="0.01"
                    value={batchSilver900}
                    onChange={(e) => setBatchSilver900(e.target.value)}
                    style={inputStyle}
                  />
                  <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                    Stored: <strong>₹{getBatchSilverPerGram(batchSilver900).toFixed(2)}/g</strong>
                  </div>
                </div>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 3 }}>800 German / Articles</label>
                  <input
                    type="number"
                    step="0.01"
                    value={batchSilver800}
                    onChange={(e) => setBatchSilver800(e.target.value)}
                    style={inputStyle}
                  />
                  <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                    Stored: <strong>₹{getBatchSilverPerGram(batchSilver800).toFixed(2)}/g</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* ─── 3. PLATINUM SECTION (All 2 Categories) ─── */}
            <div
              style={{
                background: 'color-mix(in srgb, hsl(215, 65%, 65%) 4%, var(--color-card))',
                border: '1px solid color-mix(in srgb, hsl(215, 65%, 65%) 20%, var(--color-border))',
                borderRadius: 6,
                padding: 12,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 14 }}>⚪</span>
                  <strong style={{ fontSize: 13, color: 'var(--color-foreground)' }}>Platinum (Pt) Categories</strong>
                  <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>(2 Purities • ₹/g)</span>
                </div>
                <button
                  type="button"
                  onClick={() => autoDerivePlatinumFrom950(batchPlatinum950)}
                  style={{
                    fontSize: 11,
                    color: 'hsl(var(--primary))',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    fontWeight: 600,
                  }}
                  title="Auto-calculate Pt 900 based on Pt 950 rate"
                >
                  ⚡ Auto-Derive from Pt 950
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 3 }}>Pt 950 (Fine Platinum 95.0%) *</label>
                  <input
                    type="number"
                    step="0.01"
                    value={batchPlatinum950}
                    onChange={(e) => autoDerivePlatinumFrom950(e.target.value)}
                    style={inputStyle}
                    required
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 3 }}>Pt 900 (Platinum 90.0%)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={batchPlatinum900}
                    onChange={(e) => setBatchPlatinum900(e.target.value)}
                    style={inputStyle}
                  />
                </div>
              </div>
            </div>

            {/* ─── 4. EFFECTIVE SCHEDULE & SOURCE ─── */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Effective Date *</label>
                <input
                  type="date"
                  value={batchEffectiveDate}
                  onChange={(e) => setBatchEffectiveDate(e.target.value)}
                  style={inputStyle}
                  required
                />
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Effective Time *</label>
                <input
                  type="time"
                  value={batchEffectiveTime}
                  onChange={(e) => setBatchEffectiveTime(e.target.value)}
                  style={inputStyle}
                  required
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Benchmark Source</label>
                <select value={batchSource} onChange={(e) => setBatchSource(e.target.value)} style={inputStyle}>
                  <option value="IBJA">IBJA Morning Benchmark</option>
                  <option value="MANUAL">Manual Store Update</option>
                  <option value="MCX">MCX Spot Market</option>
                  <option value="BOARD_RATE">Association Board Rate</option>
                  <option value="REUTERS">Reuters Spot Feed</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Applicable Scope</label>
                <select value={batchScope} onChange={(e) => setBatchScope(e.target.value as any)} style={inputStyle}>
                  <option value="ALL">All Showrooms (Company-wide)</option>
                  <option value="BRANCH">Active Showroom Only</option>
                </select>
              </div>
            </div>

            {/* ─── 5. ACTIVATION & AUDIT (Exact match with Single Metal Rate) ─── */}
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Activation & Audit</label>
              <select value={batchStatus} onChange={(e) => setBatchStatus(e.target.value as any)} style={inputStyle}>
                <option value="ACTIVE">Publish & Activate Immediately (Atomically expires prior rate)</option>
                <option value="DRAFT">Save as Draft (Requires separate approval)</option>
              </select>
            </div>

            <ModalFooter
              onClose={onClose}
              saving={saving}
              submitLabel={batchStatus === 'ACTIVE' ? 'Publish All Benchmark Rates' : 'Save Benchmark Rates as Draft'}
            />
          </form>
        )}
      </div>
    </ModalBackdrop>
  )
}

// ─── Modal 4: Melting ─────────────────────────────────────────────────────────

// ─── Modal Shell & Styles ─────────────────────────────────────────────────────

function ModalBackdrop({
  title,
  children,
  onClose,
  width = 520,
}: {
  title: string
  children: React.ReactNode
  onClose: () => void
  width?: number | string
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 500,
        background: 'rgba(0,0,0,0.5)',
        backdropFilter: 'blur(2px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <div
        style={{
          background: 'var(--color-card)',
          borderRadius: 8,
          width,
          maxWidth: '95vw',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 10px 40px rgba(0,0,0,0.25)',
          border: '1px solid var(--color-border)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            padding: '14px 18px',
            borderBottom: '1px solid var(--color-border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: 'hsl(var(--muted) / 0.3)',
          }}
        >
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-foreground)' }}>{title}</div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--color-muted-foreground)',
              padding: 4,
            }}
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: 18, overflowY: 'auto', flex: 1 }}>{children}</div>
      </div>
    </div>
  )
}

function ModalFooter({
  onClose,
  saving,
  submitLabel,
  disabled = false,
}: {
  onClose: () => void
  saving: boolean
  submitLabel: string
  disabled?: boolean
}) {
  return (
    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
      <button
        type="button"
        onClick={onClose}
        disabled={saving}
        className="btn btn-secondary btn-sm"
        style={{ padding: '7px 14px', borderRadius: 4 }}
      >
        Cancel
      </button>
      <button
        type="submit"
        disabled={saving || disabled}
        className="btn btn-primary btn-sm"
        style={{
          padding: '7px 18px',
          borderRadius: 4,
          fontWeight: 600,
          display: 'flex',
          gap: 6,
          alignItems: 'center',
          opacity: disabled ? 0.6 : 1,
          cursor: disabled ? 'not-allowed' : 'pointer',
        }}
      >
        <Save size={13} /> {saving ? 'Saving...' : submitLabel}
      </button>
    </div>
  )
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  height: 34,
  fontSize: 13,
  padding: '0 10px',
  borderRadius: 6,
  border: '1px solid var(--color-border)',
  background: 'var(--color-card)',
  color: 'var(--color-foreground)',
  outline: 'none',
}
