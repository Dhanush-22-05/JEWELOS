import React, { useState, useMemo, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Gem,
  Sparkles,
  Search,
  Plus,
  RefreshCw,
  Calculator,
  ShieldCheck,
  FileText,
  Edit2,
  Save,
  X,
  Tag,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  Printer,
  Barcode,
  Eye,
  RotateCcw,
  SlidersHorizontal,
  Filter,
} from 'lucide-react'
import { PrintTagModal } from '@/components/PrintTagModal'
import { DiamondStockEntryForm } from '@/components/DiamondStockEntryForm'
import { LooseDiamondStockEntryForm } from '@/components/LooseDiamondStockEntryForm'
import {
  stonesApi,
  type DiamondMasterItem,
  type ReadyMadeDiamondJewelleryItem,
  type GemstoneMasterItem,
  type DiamondCertificationItem,
  type DiamondPricingCalculationResult,
} from '@/api/stonesApi'
import { toast } from 'sonner'
import { StickyTableContainer } from '@/components/ui/StickyTableContainer'

type StonesTab = 'entry' | 'diamonds' | 'gemstones' | 'certifications' | 'valuation' | 'ledger'

const SECTION_META: Record<StonesTab, { label: string; description: string; icon: typeof Gem }> = {
  entry: {
    label: 'New Diamond Stock Entry',
    description: 'Inward finished diamond jewellery or certified loose diamond parcels directly into vault inventory.',
    icon: Plus,
  },
  diamonds: {
    label: 'Diamond Inventory',
    description: 'Track ready-made diamond articles and loose certified diamonds with pricing and tag printing.',
    icon: Gem,
  },
  gemstones: {
    label: 'Gemstone Inventory',
    description: 'Manage precious & semi-precious gemstone varieties, origin records, and benchmark rates.',
    icon: Sparkles,
  },
  certifications: {
    label: '4C Grading & Certification',
    description: 'Link and audit GIA, IGI, HRD, and SGL laboratory certificates across diamond stock.',
    icon: ShieldCheck,
  },
  valuation: {
    label: 'Stone Valuation',
    description: 'Simulate retail pricing with GST & markup and inspect indicative 4C wholesale benchmarks.',
    icon: Calculator,
  },
  ledger: {
    label: 'Stone Ledger',
    description: 'Chronological audit trail of stone inflows, issuances, transfers, and billing movements.',
    icon: FileText,
  },
}

function getStatusBadgeStyle(tone: 'success' | 'danger' | 'neutral' | 'info' = 'neutral'): React.CSSProperties {
  if (tone === 'success') {
    return {
      fontSize: 11,
      fontWeight: 600,
      padding: '2px 8px',
      borderRadius: 4,
      background: 'color-mix(in srgb, hsl(142, 65%, 45%) 15%, transparent)',
      color: 'hsl(142, 70%, 45%)',
      border: '1px solid color-mix(in srgb, hsl(142, 65%, 45%) 30%, transparent)',
      whiteSpace: 'nowrap',
    }
  }
  if (tone === 'danger') {
    return {
      fontSize: 11,
      fontWeight: 600,
      padding: '2px 8px',
      borderRadius: 4,
      background: 'color-mix(in srgb, hsl(var(--destructive)) 14%, transparent)',
      color: 'hsl(var(--destructive))',
      border: '1px solid color-mix(in srgb, hsl(var(--destructive)) 30%, transparent)',
      whiteSpace: 'nowrap',
    }
  }
  if (tone === 'info') {
    return {
      fontSize: 11,
      fontWeight: 600,
      padding: '2px 8px',
      borderRadius: 4,
      background: 'color-mix(in srgb, hsl(var(--primary)) 14%, transparent)',
      color: 'hsl(var(--primary))',
      border: '1px solid color-mix(in srgb, hsl(var(--primary)) 28%, transparent)',
      whiteSpace: 'nowrap',
    }
  }
  return {
    fontSize: 11,
    fontWeight: 600,
    padding: '2px 8px',
    borderRadius: 4,
    background: 'hsl(var(--muted))',
    color: 'var(--color-muted-foreground)',
    border: '1px solid var(--color-border)',
    whiteSpace: 'nowrap',
  }
}

const fmt = (n: number | string | undefined) => '₹' + Number(n || 0).toLocaleString('en-IN')

const TH: React.CSSProperties = {
  textAlign: 'left',
  padding: '10px 14px',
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
  padding: '10px 14px',
  fontSize: 13,
  color: 'var(--color-foreground)',
  borderBottom: '1px solid var(--color-border)',
  verticalAlign: 'middle',
  whiteSpace: 'nowrap',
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

// ─── Default 4C Benchmark Rates (₹/Carat) for Matrix Display ─────────────────
const MATRIX_WEIGHT_TIERS = ['0.30 - 0.49 ct', '0.50 - 0.69 ct', '0.70 - 0.99 ct', '1.00 - 1.49 ct', '1.50 - 1.99 ct', '2.00+ ct']
const MATRIX_COLORS = ['D - F', 'G - H', 'I - J', 'K - M']
const MATRIX_CLARITIES = ['IF - VVS', 'VS1 - VS2', 'SI1 - SI2', 'I1 - I3']

const BASE_MATRIX_RATES: Record<string, number> = {
  '1.00 - 1.49 ct_D - F_IF - VVS': 485000,
  '1.00 - 1.49 ct_D - F_VS1 - VS2': 380000,
  '1.00 - 1.49 ct_D - F_SI1 - SI2': 295000,
  '1.00 - 1.49 ct_G - H_IF - VVS': 365000,
  '1.00 - 1.49 ct_G - H_VS1 - VS2': 290000,
  '1.00 - 1.49 ct_G - H_SI1 - SI2': 230000,
  '1.00 - 1.49 ct_I - J_IF - VVS': 275000,
  '1.00 - 1.49 ct_I - J_VS1 - VS2': 225000,
  '1.00 - 1.49 ct_I - J_SI1 - SI2': 185000,
  '0.50 - 0.69 ct_D - F_IF - VVS': 165000,
  '0.50 - 0.69 ct_G - H_VS1 - VS2': 115000,
  '0.50 - 0.69 ct_I - J_SI1 - SI2': 78000,
}

export function DiamondGemstones() {
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()

  const rawTab = searchParams.get('tab')
  const activeTab: StonesTab = useMemo(() => {
    if (rawTab === 'entry' || rawTab === 'stock-entry' || rawTab === 'new') return 'entry'
    if (rawTab === 'gemstones') return 'gemstones'
    if (rawTab === 'certifications' || rawTab === '4c') return 'certifications'
    if (rawTab === 'valuation' || rawTab === 'pricing') return 'valuation'
    if (rawTab === 'ledger') return 'ledger'
    return 'diamonds'
  }, [rawTab])

  const rawType = searchParams.get('type')
  const [diamondEntryType, setDiamondEntryType] = useState<'READY_MADE' | 'LOOSE'>(
    rawType === 'loose' ? 'LOOSE' : 'READY_MADE'
  )

  useEffect(() => {
    if (rawType === 'loose') setDiamondEntryType('LOOSE')
    else if (rawType === 'ready-made' || rawType === 'ready') setDiamondEntryType('READY_MADE')
  }, [rawType])

  const handleTabChange = (tab: StonesTab) => {
    setSearchParams({ tab })
  }

  // Modals state
  const [isAddModalOpen, setAddModalOpen] = useState(false)
  const [isAddGemstoneModalOpen, setAddGemstoneModalOpen] = useState(false)
  const [isAddCertificationModalOpen, setAddCertificationModalOpen] = useState(false)
  const [editingDiamond, setEditingDiamond] = useState<DiamondMasterItem | null>(null)
  const [printingDiamond, setPrintingDiamond] = useState<DiamondMasterItem | null>(null)
  const [printingGemstone, setPrintingGemstone] = useState<GemstoneMasterItem | null>(null)
  const [viewingDiamond, setViewingDiamond] = useState<DiamondMasterItem | null>(null)

  // Filters state - Diamonds
  const [diamondViewMode, setDiamondViewMode] = useState<'READY_MADE' | 'LOOSE'>('READY_MADE')
  const [filterJewelleryType, setFilterJewelleryType] = useState('ALL')
  const [filterMetalType, setFilterMetalType] = useState('ALL')
  const [printingReadyMade, setPrintingReadyMade] = useState<ReadyMadeDiamondJewelleryItem | null>(null)
  const [viewingReadyMade, setViewingReadyMade] = useState<ReadyMadeDiamondJewelleryItem | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [filterShape, setFilterShape] = useState('ALL')
  const [filterColor, setFilterColor] = useState('ALL')
  const [filterClarity, setFilterClarity] = useState('ALL')
  const [filterStatus, setFilterStatus] = useState('ALL')

  // Debounce search query update
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput)
    }, 250)
    return () => clearTimeout(timer)
  }, [searchInput])

  // Active filters count for Ready-Made Diamond Jewellery
  const readyMadeActiveFilterCount = useMemo(() => {
    let count = 0
    if (searchQuery.trim()) count++
    if (filterJewelleryType !== 'ALL') count++
    if (filterMetalType !== 'ALL') count++
    if (filterStatus !== 'ALL') count++
    return count
  }, [searchQuery, filterJewelleryType, filterMetalType, filterStatus])

  const handleClearReadyMadeFilters = () => {
    setSearchInput('')
    setSearchQuery('')
    setFilterJewelleryType('ALL')
    setFilterMetalType('ALL')
    setFilterStatus('ALL')
  }

  // Filters state - Gemstones & Ledger
  const [gemstoneSearchQuery, setGemstoneSearchQuery] = useState('')
  const [gemstoneFilterVariety, setGemstoneFilterVariety] = useState('ALL')
  const [gemstoneFilterStatus, setGemstoneFilterStatus] = useState('ALL')
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState<'ALL' | 'CREDIT' | 'DEBIT'>('ALL')

  // Matrix display controls
  const [matrixType, setMatrixType] = useState<'NATURAL' | 'LAB_GROWN'>('NATURAL')
  const [matrixShape, setMatrixShape] = useState('ROUND')

  // ─── Calculator State ──────────────────────────────────────────────────────
  const [calcType, setCalcType] = useState<'NATURAL' | 'LAB_GROWN'>('NATURAL')
  const [calcShape, setCalcShape] = useState('ROUND')
  const [calcCarat, setCalcCarat] = useState('1.00')
  const [calcCut, setCalcCut] = useState('EXCELLENT')
  const [calcColor, setCalcColor] = useState('F')
  const [calcClarity, setCalcClarity] = useState('VS1')
  const [calcCert, setCalcCert] = useState('GIA')
  const [calcCustomRate, setCalcCustomRate] = useState('')
  const [calcMarkup, setCalcMarkup] = useState('15')
  const [calcTax, setCalcTax] = useState('3')
  const [calcResult, setCalcResult] = useState<DiamondPricingCalculationResult | null>(null)
  const [isCalculating, setIsCalculating] = useState(false)

  // ─── Queries ───────────────────────────────────────────────────────────────
  const {
    data: readyMadeJewellery = [],
    isLoading: isReadyMadeLoading,
    refetch: refetchReadyMade,
  } = useQuery({
    queryKey: ['ready-made-jewellery-list'],
    queryFn: () => stonesApi.listReadyMadeJewellery(),
  })

  const {
    data: diamonds = [],
    isLoading: isDiamondsLoading,
    refetch: refetchDiamonds,
  } = useQuery({
    queryKey: ['diamonds-list'],
    queryFn: () => stonesApi.listDiamonds(),
  })

  const {
    data: gemstones = [],
    isLoading: isGemstonesLoading,
    refetch: refetchGemstones,
  } = useQuery({
    queryKey: ['gemstones-list', gemstoneFilterStatus],
    queryFn: () =>
      stonesApi.listGemstones({
        status: gemstoneFilterStatus !== 'ALL' ? gemstoneFilterStatus : undefined,
      }),
  })

  const {
    data: certifications = [],
    isLoading: isCertsLoading,
    refetch: refetchCerts,
  } = useQuery({
    queryKey: ['diamonds-certifications'],
    queryFn: () => stonesApi.listCertifications(),
    enabled: activeTab === 'certifications',
  })

  const {
    data: ledger = [],
    isLoading: isLedgerLoading,
    refetch: refetchLedger,
  } = useQuery({
    queryKey: ['stones-ledger'],
    queryFn: () => stonesApi.getStoneLedger(),
    enabled: activeTab === 'ledger',
  })

  // Ledger filtering
  const filteredLedger = useMemo(() => {
    if (ledgerTypeFilter === 'ALL') return ledger
    return ledger.filter((l: any) => {
      const isCredit = Number(l.creditCarat || 0) > 0 || l.transactionType?.includes('RECEIPT') || l.transactionType?.includes('RETURN')
      return ledgerTypeFilter === 'CREDIT' ? isCredit : !isCredit
    })
  }, [ledger, ledgerTypeFilter])

  // Execute dynamic calculator
  const handleCalculate = async () => {
    setIsCalculating(true)
    try {
      const c = parseFloat(calcCarat)
      if (isNaN(c) || c <= 0) throw new Error('Carat weight must be positive.')

      const customRate = calcCustomRate.trim() ? parseFloat(calcCustomRate) : undefined

      const result = await stonesApi.calculateDiamondPrice({
        carat: c,
        ratePerCarat: customRate,
        diamondType: calcType,
        shape: calcShape,
        cut: calcCut,
        color: calcColor,
        clarity: calcClarity,
        certificateIssuer: calcCert,
        markupPercent: parseFloat(calcMarkup) || 0,
        taxRate: parseFloat(calcTax) || 3,
      })

      setCalcResult(result)
    } catch (err: any) {
      toast.error(err.message || 'Pricing calculation failed.')
    } finally {
      setIsCalculating(false)
    }
  }

  // Filtered Ready-Made Diamond Jewellery list
  const filteredReadyMadeJewellery = useMemo(() => {
    let list = [...readyMadeJewellery]
    if (filterJewelleryType !== 'ALL') {
      list = list.filter((item) => (item.productType || '').toUpperCase() === filterJewelleryType.toUpperCase())
    }
    if (filterMetalType !== 'ALL') {
      list = list.filter((item) => (item.metalType || '').toUpperCase() === filterMetalType.toUpperCase())
    }
    if (filterStatus !== 'ALL') {
      list = list.filter((item) => (item.status || '').toUpperCase() === filterStatus.toUpperCase())
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      list = list.filter(
        (item) =>
          item.sku.toLowerCase().includes(q) ||
          (item.barcode && item.barcode.toLowerCase().includes(q)) ||
          item.name.toLowerCase().includes(q) ||
          (item.designName && item.designName.toLowerCase().includes(q)) ||
          (item.certificateNumber && item.certificateNumber.toLowerCase().includes(q)) ||
          (item.supplierName && item.supplierName.toLowerCase().includes(q))
      )
    }
    return list
  }, [readyMadeJewellery, filterJewelleryType, filterMetalType, filterStatus, searchQuery])

  // Filtered diamonds list
  const filteredDiamonds = useMemo(() => {
    let list = [...diamonds]
    if (filterShape !== 'ALL') list = list.filter((d) => d.shape.toUpperCase() === filterShape.toUpperCase())
    if (filterColor !== 'ALL') list = list.filter((d) => d.color.toUpperCase() === filterColor.toUpperCase())
    if (filterClarity !== 'ALL') list = list.filter((d) => d.clarity.toUpperCase() === filterClarity.toUpperCase())
    if (filterStatus !== 'ALL') list = list.filter((d) => d.status.toUpperCase() === filterStatus.toUpperCase())
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      list = list.filter(
        (d) =>
          d.sku.toLowerCase().includes(q) ||
          (d.barcode && d.barcode.toLowerCase().includes(q)) ||
          d.shape.toLowerCase().includes(q) ||
          d.color.toLowerCase().includes(q) ||
          d.clarity.toLowerCase().includes(q) ||
          (d.certificateNumber && d.certificateNumber.toLowerCase().includes(q))
      )
    }
    return list
  }, [diamonds, filterShape, filterColor, filterClarity, filterStatus, searchQuery])

  // Gemstones filtering
  const filteredGemstones = useMemo(() => {
    return (gemstones || []).filter((gem) => {
      const matchSearch =
        !gemstoneSearchQuery.trim() ||
        (gem.name && gem.name.toLowerCase().includes(gemstoneSearchQuery.toLowerCase())) ||
        (gem.code && gem.code.toLowerCase().includes(gemstoneSearchQuery.toLowerCase())) ||
        (gem.origin && gem.origin.toLowerCase().includes(gemstoneSearchQuery.toLowerCase())) ||
        (gem.color && gem.color.toLowerCase().includes(gemstoneSearchQuery.toLowerCase()))
      const matchVariety =
        gemstoneFilterVariety === 'ALL' ||
        (gem.variety && gem.variety.toUpperCase() === gemstoneFilterVariety.toUpperCase())
      return matchSearch && matchVariety
    })
  }, [gemstones, gemstoneSearchQuery, gemstoneFilterVariety])

  const gemstoneStats = useMemo(() => {
    const totalStones = gemstones.length
    const activeStones = gemstones.filter((g) => g.status === 'ACTIVE').length
    const varieties = new Set(gemstones.map((g) => g.variety).filter(Boolean)).size
    return { totalStones, activeStones, varieties }
  }, [gemstones])

  // Summary Metrics
  const totalCarats = useMemo(() => {
    const looseCarats = diamonds.reduce((acc, d) => acc + Number(d.carat || 0), 0)
    const readyMadeCarats = readyMadeJewellery.reduce((acc, r) => acc + Number(r.diamondCarat || 0), 0)
    return (looseCarats + readyMadeCarats).toFixed(2)
  }, [diamonds, readyMadeJewellery])

  const totalValuation = useMemo(() => {
    const looseVal = diamonds.reduce((acc, d) => acc + Number(d.sellingPrice || 0), 0)
    const readyMadeVal = readyMadeJewellery.reduce((acc, r) => acc + Number(r.sellingPrice || 0), 0)
    return looseVal + readyMadeVal
  }, [diamonds, readyMadeJewellery])

  const activeSection = SECTION_META[activeTab]
  const ActiveSectionIcon = activeSection.icon

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* ─── Header ────────────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 8,
              background: 'color-mix(in srgb, hsl(var(--primary)) 14%, transparent)',
              border: '1px solid color-mix(in srgb, hsl(var(--primary)) 28%, transparent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Gem size={19} style={{ color: 'hsl(var(--primary))' }} aria-hidden="true" />
          </div>
          <div>
            <h1 style={{ fontSize: 21, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
              Diamond &amp; Gemstone Management
            </h1>
            <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--color-muted-foreground)' }}>
              4C pricing matrix, stone-specific inventory valuation, dynamic pricing calculator, and certification registry
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => {
              refetchReadyMade()
              refetchDiamonds()
              refetchGemstones()
              refetchCerts()
              refetchLedger()
            }}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}
          >
            <RefreshCw size={13} aria-hidden="true" /> Refresh
          </button>

          {activeTab === 'entry' ? (
            <button
              type="button"
              onClick={() => handleTabChange('diamonds')}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}
            >
              <Tag size={14} aria-hidden="true" /> View Diamond Inventory
            </button>
          ) : activeTab === 'gemstones' ? (
            <button
              type="button"
              onClick={() => setAddGemstoneModalOpen(true)}
              className="btn btn-primary btn-sm"
              style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}
            >
              <Plus size={14} aria-hidden="true" /> Add Gemstone
            </button>
          ) : activeTab === 'certifications' ? (
            <button
              type="button"
              onClick={() => setAddCertificationModalOpen(true)}
              className="btn btn-primary btn-sm"
              style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}
            >
              <ShieldCheck size={14} aria-hidden="true" /> Add Certification
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleTabChange('entry')}
              className="btn btn-primary btn-sm"
              style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}
            >
              <Plus size={14} aria-hidden="true" /> New Diamond Stock Entry
            </button>
          )}
        </div>
      </div>

      {/* ─── Summary Ribbon Cards ─────────────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
        <div style={{ background: 'var(--color-card)', padding: '14px 16px', borderRadius: 8, border: '1px solid var(--color-border)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
            Total Diamond Stock
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 6, fontVariantNumeric: 'tabular-nums' }}>
            <span style={{ fontSize: 22, fontWeight: 800, color: 'var(--color-foreground)' }}>{totalCarats}</span>
            <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>carats</span>
          </div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
            {readyMadeJewellery.length} finished · {diamonds.length} loose ({gemstones.length} gemstones)
          </div>
        </div>

        <div style={{ background: 'var(--color-card)', padding: '14px 16px', borderRadius: 8, border: '1px solid var(--color-border)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
            Inventory Valuation
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 6, fontVariantNumeric: 'tabular-nums' }}>
            <span style={{ fontSize: 22, fontWeight: 800, color: 'hsl(var(--primary))' }}>{fmt(totalValuation)}</span>
          </div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>Finished &amp; loose retail valuation</div>
        </div>

        <div style={{ background: 'var(--color-card)', padding: '14px 16px', borderRadius: 8, border: '1px solid var(--color-border)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.03em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            Natural 1.0ct (F, VS1)
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 6, fontVariantNumeric: 'tabular-nums' }}>
            <span style={{ fontSize: 20, fontWeight: 800, color: 'var(--color-foreground)' }}>₹3,80,000</span>
            <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>/ ct</span>
          </div>
          <div style={{ fontSize: 11, color: 'hsl(142, 65%, 42%)', marginTop: 4 }}>GIA Triple Excellent benchmark</div>
        </div>

        <div style={{ background: 'var(--color-card)', padding: '14px 16px', borderRadius: 8, border: '1px solid var(--color-border)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.03em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            Lab-Grown 1.0ct (E, VVS)
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 6, fontVariantNumeric: 'tabular-nums' }}>
            <span style={{ fontSize: 20, fontWeight: 800, color: 'var(--color-foreground)' }}>₹48,000</span>
            <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>/ ct</span>
          </div>
          <div style={{ fontSize: 11, color: 'hsl(var(--primary))', marginTop: 4 }}>IGI certified CVD benchmark</div>
        </div>
      </div>

      {/* ─── Single Active Section Context Bar (sidebar drives navigation) ─── */}
      <div
        style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 8,
          padding: '10px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <ActiveSectionIcon size={17} style={{ color: 'hsl(var(--primary))', flexShrink: 0 }} aria-hidden="true" />
          <div>
            <h2 style={{ fontSize: 14, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
              {activeSection.label}
            </h2>
            <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '1px 0 0' }}>
              {activeSection.description}
            </p>
          </div>
        </div>

        {activeTab === 'entry' && (
          <div
            role="group"
            aria-label="Diamond stock entry type"
            style={{
              display: 'inline-flex',
              gap: 4,
              padding: 3,
              borderRadius: 6,
              background: 'hsl(var(--muted))',
              border: '1px solid var(--color-border)',
            }}
          >
            <button
              type="button"
              data-testid="diamond-stock-entry-tab-ready-made"
              aria-pressed={diamondEntryType === 'READY_MADE'}
              onClick={() => setDiamondEntryType('READY_MADE')}
              style={{
                padding: '6px 14px',
                borderRadius: 4,
                fontSize: 12.5,
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                border: 'none',
                background: diamondEntryType === 'READY_MADE' ? 'hsl(var(--primary))' : 'transparent',
                color: diamondEntryType === 'READY_MADE' ? 'hsl(var(--primary-foreground))' : 'var(--color-muted-foreground)',
                whiteSpace: 'nowrap',
              }}
            >
              <Sparkles size={13} aria-hidden="true" />
              <span>Ready-Made Diamond Stock Entry</span>
            </button>

            <button
              type="button"
              data-testid="diamond-stock-entry-tab-loose"
              aria-pressed={diamondEntryType === 'LOOSE'}
              onClick={() => setDiamondEntryType('LOOSE')}
              style={{
                padding: '6px 14px',
                borderRadius: 4,
                fontSize: 12.5,
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                border: 'none',
                background: diamondEntryType === 'LOOSE' ? 'hsl(var(--primary))' : 'transparent',
                color: diamondEntryType === 'LOOSE' ? 'hsl(var(--primary-foreground))' : 'var(--color-muted-foreground)',
                whiteSpace: 'nowrap',
              }}
            >
              <Tag size={13} aria-hidden="true" />
              <span>Loose Diamond Stock Entry</span>
            </button>
          </div>
        )}
      </div>

      {/* ─── VIEW 0: DIAMOND NEW STOCK ENTRY (READY-MADE & LOOSE) ────────── */}
      {activeTab === 'entry' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

          {diamondEntryType === 'READY_MADE' ? (
            <DiamondStockEntryForm
              onSuccess={(created) => {
                refetchReadyMade()
                refetchDiamonds()
                queryClient.invalidateQueries({ queryKey: ['ready-made-jewellery-list'] })
                queryClient.invalidateQueries({ queryKey: ['diamonds-list'] })
                queryClient.invalidateQueries({ queryKey: ['diamonds-stock'] })
                queryClient.invalidateQueries({ queryKey: ['stone-ledger'] })
                if (created && created.items && created.items.length > 0) {
                  setPrintingReadyMade(created.items[0])
                }
                handleTabChange('diamonds')
              }}
              onCancel={() => handleTabChange('diamonds')}
            />
          ) : (
            <LooseDiamondStockEntryForm
              onSuccess={(created) => {
                refetchDiamonds()
                refetchReadyMade()
                queryClient.invalidateQueries({ queryKey: ['diamonds-list'] })
                queryClient.invalidateQueries({ queryKey: ['diamonds-overview'] })
                queryClient.invalidateQueries({ queryKey: ['diamonds-stock'] })
                queryClient.invalidateQueries({ queryKey: ['diamond-stock-summary'] })
                queryClient.invalidateQueries({ queryKey: ['stones-ledger'] })
                handleTabChange('diamonds')
              }}
              onCancel={() => handleTabChange('diamonds')}
            />
          )}
        </div>
      )}

      {/* ─── TAB 1: STONE VALUATION & 4C CALCULATOR ─────────────────────── */}
      {activeTab === 'valuation' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Section A: Live Dynamic 4C Pricing Calculator */}
          <div
            style={{
              background: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              padding: 18,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--color-foreground)' }}>
                  Interactive 4C Diamond Pricing Simulator
                </h3>
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                  Calculates real-time price-per-carat, retail markup, and 3% GST based on 4C specifications & certification
                </div>
              </div>
              <button
                type="button"
                onClick={handleCalculate}
                disabled={isCalculating}
                className="btn btn-primary btn-sm"
                style={{ display: 'flex', gap: 6, alignItems: 'center', fontWeight: 600 }}
              >
                <Calculator size={14} /> {isCalculating ? 'Computing…' : 'Calculate Valuation'}
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12 }}>
              <div>
                <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 4 }}>Diamond Origin</label>
                <select value={calcType} onChange={(e) => setCalcType(e.target.value as any)} style={inputStyle}>
                  <option value="NATURAL">Natural Mined</option>
                  <option value="LAB_GROWN">Lab-Grown (CVD/HPHT)</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 4 }}>Shape</label>
                <select value={calcShape} onChange={(e) => setCalcShape(e.target.value)} style={inputStyle}>
                  <option value="ROUND">Round Brilliant</option>
                  <option value="PRINCESS">Princess</option>
                  <option value="CUSHION">Cushion</option>
                  <option value="OVAL">Oval</option>
                  <option value="EMERALD">Emerald Cut</option>
                  <option value="PEAR">Pear</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 4 }}>Carat Weight *</label>
                <input
                  type="number"
                  step="0.01"
                  value={calcCarat}
                  onChange={(e) => setCalcCarat(e.target.value)}
                  style={inputStyle}
                  placeholder="1.00"
                />
              </div>

              <div>
                <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 4 }}>Cut Grade</label>
                <select value={calcCut} onChange={(e) => setCalcCut(e.target.value)} style={inputStyle}>
                  <option value="EXCELLENT">Excellent / Ideal</option>
                  <option value="VERY_GOOD">Very Good</option>
                  <option value="GOOD">Good</option>
                  <option value="FAIR">Fair</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 4 }}>Color Grade</label>
                <select value={calcColor} onChange={(e) => setCalcColor(e.target.value)} style={inputStyle}>
                  <option value="D">D (Colorless)</option>
                  <option value="E">E (Colorless)</option>
                  <option value="F">F (Colorless)</option>
                  <option value="G">G (Near Colorless)</option>
                  <option value="H">H (Near Colorless)</option>
                  <option value="I">I (Near Colorless)</option>
                  <option value="J">J (Slightly Tinted)</option>
                  <option value="K">K (Faint Yellow)</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 4 }}>Clarity Grade</label>
                <select value={calcClarity} onChange={(e) => setCalcClarity(e.target.value)} style={inputStyle}>
                  <option value="FL">FL / IF (Flawless)</option>
                  <option value="VVS1">VVS1</option>
                  <option value="VVS2">VVS2</option>
                  <option value="VS1">VS1</option>
                  <option value="VS2">VS2</option>
                  <option value="SI1">SI1</option>
                  <option value="SI2">SI2</option>
                  <option value="I1">I1</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 4 }}>Certification</label>
                <select value={calcCert} onChange={(e) => setCalcCert(e.target.value)} style={inputStyle}>
                  <option value="GIA">GIA Certified</option>
                  <option value="IGI">IGI Certified</option>
                  <option value="SGL">SGL Certified</option>
                  <option value="NONE">In-House / Uncertified</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: 11.5, fontWeight: 600, display: 'block', marginBottom: 4 }}>Markup %</label>
                <input
                  type="number"
                  step="1"
                  value={calcMarkup}
                  onChange={(e) => setCalcMarkup(e.target.value)}
                  style={inputStyle}
                  placeholder="15"
                />
              </div>
            </div>

            {/* Calculated Breakdown Display */}
            {calcResult && (
              <div
                style={{
                  marginTop: 16,
                  padding: '14px 18px',
                  borderRadius: 6,
                  background: 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)',
                  border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Rate / Carat</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--color-foreground)' }}>
                    ₹{calcResult.ratePerCarat.toLocaleString('en-IN')}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Base Stone Value</div>
                  <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--color-foreground)' }}>
                    ₹{calcResult.baseValue.toLocaleString('en-IN')}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Retail Markup ({calcMarkup}%)</div>
                  <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--color-foreground)' }}>
                    +₹{calcResult.markupAmount.toLocaleString('en-IN')}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>GST (3%)</div>
                  <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--color-foreground)' }}>
                    +₹{calcResult.taxAmount.toLocaleString('en-IN')}
                  </div>
                </div>

                <div style={{ borderLeft: '1px solid var(--color-border)', paddingLeft: 12 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'hsl(var(--primary))' }}>Total Retail Billing Price</div>
                  <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(var(--primary))' }}>
                    ₹{calcResult.totalValue.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Section B: Configurable 4C Price Matrix Table */}
          <div
            style={{
              background: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              padding: 18,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--color-foreground)' }}>
                  Indicative 4C Benchmark Price-Per-Carat Matrix (₹/ct)
                </h3>
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                  Standard Indian market wholesale benchmark rates per carat by weight tier, color, and clarity
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <select
                  value={matrixType}
                  onChange={(e) => setMatrixType(e.target.value as any)}
                  style={{ ...inputStyle, width: 'auto', height: 30, fontSize: 12 }}
                >
                  <option value="NATURAL">Natural Diamonds</option>
                  <option value="LAB_GROWN">Lab-Grown Diamonds</option>
                </select>

                <select
                  value={matrixShape}
                  onChange={(e) => setMatrixShape(e.target.value)}
                  style={{ ...inputStyle, width: 'auto', height: 30, fontSize: 12 }}
                >
                  <option value="ROUND">Round Brilliant</option>
                  <option value="FANCY">Fancy Shapes (Princess, Cushion, Oval)</option>
                </select>
              </div>
            </div>

            <div
              data-testid="diamond-pricing-matrix-table-region"
              style={{
                background: 'var(--color-card)',
                border: '1px solid var(--color-border)',
                borderRadius: 6,
                overflow: 'hidden',
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <StickyTableContainer
                maxHeight="none"
                scrollbarLabel="Diamond 4C pricing matrix table horizontal scrollbar"
                hideNativeScrollbar
                style={{ border: 'none', borderRadius: 0, background: 'transparent' }}
              >
                <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={TH}>Carat Tier</th>
                    <th style={TH}>Color Tier</th>
                    <th style={{ ...TH, textAlign: 'right' }}>IF - VVS</th>
                    <th style={{ ...TH, textAlign: 'right' }}>VS1 - VS2</th>
                    <th style={{ ...TH, textAlign: 'right' }}>SI1 - SI2</th>
                    <th style={{ ...TH, textAlign: 'right' }}>I1 - I3</th>
                  </tr>
                </thead>
                <tbody>
                  {MATRIX_WEIGHT_TIERS.map((tier) => {
                    const tierMultiplier = tier.startsWith('0.30') ? 0.35 : tier.startsWith('0.50') ? 0.55 : tier.startsWith('0.70') ? 0.78 : tier.startsWith('1.00') ? 1.0 : tier.startsWith('1.50') ? 1.6 : 2.4
                    const typeMultiplier = matrixType === 'LAB_GROWN' ? 0.12 : 1.0
                    const shapeMultiplier = matrixShape === 'FANCY' ? 0.88 : 1.0

                    return MATRIX_COLORS.map((color, cIdx) => {
                      const colorMultiplier = cIdx === 0 ? 1.0 : cIdx === 1 ? 0.8 : cIdx === 2 ? 0.62 : 0.48

                      return (
                        <tr key={`${tier}-${color}`}>
                          {cIdx === 0 ? (
                            <td rowSpan={MATRIX_COLORS.length} style={{ ...TD, fontWeight: 700, background: 'hsl(var(--muted) / 0.2)' }}>
                              {tier}
                            </td>
                          ) : null}
                          <td style={{ ...TD, fontWeight: 600 }}>{color}</td>
                          {MATRIX_CLARITIES.map((clarity, clIdx) => {
                            const clarityMultiplier = clIdx === 0 ? 1.0 : clIdx === 1 ? 0.82 : clIdx === 2 ? 0.64 : 0.42
                            const baseRate = 420000
                            const ratePerCt = Math.round(baseRate * tierMultiplier * colorMultiplier * clarityMultiplier * typeMultiplier * shapeMultiplier)

                            return (
                              <td key={clarity} style={{ ...TD, textAlign: 'right', fontWeight: 600 }}>
                                ₹{ratePerCt.toLocaleString('en-IN')}
                              </td>
                            )
                          })}
                        </tr>
                      )
                    })
                  })}
                </tbody>
              </table>
            </StickyTableContainer>
          </div>
        </div>
      </div>
      )}

      {/* ─── TAB 2: DIAMOND INVENTORY & INDIVIDUAL PRICING ─────────────── */}
      {activeTab === 'diamonds' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Sub-View Switcher Ribbon */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
              background: 'var(--color-card)',
              padding: '10px 14px',
              borderRadius: 6,
              border: '1px solid var(--color-border)',
            }}
          >
            <div style={{ display: 'inline-flex', gap: 6, background: 'hsl(var(--muted))', padding: 4, borderRadius: 6 }}>
              <button
                type="button"
                onClick={() => setDiamondViewMode('READY_MADE')}
                style={{
                  padding: '6px 14px',
                  fontSize: 12.5,
                  fontWeight: diamondViewMode === 'READY_MADE' ? 700 : 500,
                  background: diamondViewMode === 'READY_MADE' ? 'hsl(var(--primary))' : 'transparent',
                  color: diamondViewMode === 'READY_MADE' ? 'hsl(var(--primary-foreground))' : 'var(--color-muted-foreground)',
                  borderRadius: 4,
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Sparkles size={14} /> Ready-Made Diamond Jewellery ({readyMadeJewellery.length})
              </button>
              <button
                type="button"
                onClick={() => setDiamondViewMode('LOOSE')}
                style={{
                  padding: '6px 14px',
                  fontSize: 12.5,
                  fontWeight: diamondViewMode === 'LOOSE' ? 700 : 500,
                  background: diamondViewMode === 'LOOSE' ? 'hsl(var(--primary))' : 'transparent',
                  color: diamondViewMode === 'LOOSE' ? 'hsl(var(--primary-foreground))' : 'var(--color-muted-foreground)',
                  borderRadius: 4,
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Tag size={14} /> Loose Diamonds ({diamonds.length})
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleTabChange('entry')}
              className="btn btn-primary btn-sm"
              style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}
            >
              <Plus size={13} /> Stock Entry Workbench
            </button>
          </div>

          {diamondViewMode === 'READY_MADE' ? (
            <>
              {/* Ready-Made Jewellery Compact Search & Filters Toolbar */}
              <div
                role="search"
                data-testid="ready-made-jewellery-search-toolbar"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  background: 'var(--color-card)',
                  padding: '12px 16px',
                  borderRadius: 8,
                  border: '1px solid var(--color-border)',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
                }}
              >
                {/* Row 1: Full-width search bar */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    background: 'var(--color-background)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 6,
                    padding: '0 12px',
                    height: 36,
                    position: 'relative',
                  }}
                >
                  <Search size={15} style={{ color: 'var(--color-muted-foreground)', flexShrink: 0 }} aria-hidden="true" />
                  <input
                    type="search"
                    aria-label="Search Diamond Jewellery"
                    placeholder="Search barcode, SKU, product, design, certificate..."
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    style={{
                      flex: 1,
                      border: 'none',
                      outline: 'none',
                      fontSize: 13,
                      background: 'transparent',
                      color: 'var(--color-foreground)',
                    }}
                  />
                  {searchInput && (
                    <button
                      type="button"
                      aria-label="Clear Search Input"
                      onClick={() => setSearchInput('')}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        cursor: 'pointer',
                        color: 'var(--color-muted-foreground)',
                        display: 'flex',
                        alignItems: 'center',
                      }}
                    >
                      <X size={15} aria-hidden="true" />
                    </button>
                  )}
                </div>

                {/* Row 2: Filters on left, result info & active filter badge on right */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 10,
                  }}
                >
                  {/* Left Filters */}
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    {/* Filter 1: Article Type */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>
                        Article Type:
                      </span>
                      <select
                        aria-label="Article Type"
                        value={filterJewelleryType}
                        onChange={(e) => setFilterJewelleryType(e.target.value)}
                        style={{
                          height: 34,
                          padding: '0 10px',
                          fontSize: 12.5,
                          borderRadius: 6,
                          border: '1px solid var(--color-border)',
                          background: 'var(--color-card)',
                          color: 'var(--color-foreground)',
                          outline: 'none',
                          cursor: 'pointer',
                        }}
                      >
                        <option value="ALL">All Types</option>
                        <option value="RING">Rings</option>
                        <option value="NECKLACE">Necklaces</option>
                        <option value="EARRINGS">Earrings</option>
                        <option value="BRACELET">Bracelets</option>
                        <option value="PENDANT">Pendants</option>
                        <option value="BANGLES">Bangles</option>
                        <option value="CHAIN">Chains</option>
                        <option value="OTHER">Other Finished Jewellery</option>
                      </select>
                    </div>

                    {/* Filter 2: Metal */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>
                        Metal:
                      </span>
                      <select
                        aria-label="Metal"
                        value={filterMetalType}
                        onChange={(e) => setFilterMetalType(e.target.value)}
                        style={{
                          height: 34,
                          padding: '0 10px',
                          fontSize: 12.5,
                          borderRadius: 6,
                          border: '1px solid var(--color-border)',
                          background: 'var(--color-card)',
                          color: 'var(--color-foreground)',
                          outline: 'none',
                          cursor: 'pointer',
                        }}
                      >
                        <option value="ALL">All Metals</option>
                        <option value="GOLD">Yellow Gold</option>
                        <option value="WHITE_GOLD">White Gold</option>
                        <option value="ROSE_GOLD">Rose Gold</option>
                        <option value="PLATINUM">Platinum</option>
                        <option value="SILVER">Silver</option>
                      </select>
                    </div>

                    {/* Filter 3: Status */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>
                        Status:
                      </span>
                      <select
                        aria-label="Status"
                        value={filterStatus}
                        onChange={(e) => setFilterStatus(e.target.value)}
                        style={{
                          height: 34,
                          padding: '0 10px',
                          fontSize: 12.5,
                          borderRadius: 6,
                          border: '1px solid var(--color-border)',
                          background: 'var(--color-card)',
                          color: 'var(--color-foreground)',
                          outline: 'none',
                          cursor: 'pointer',
                        }}
                      >
                        <option value="ALL">All Statuses</option>
                        <option value="IN_STOCK">In Stock</option>
                        <option value="SOLD">Sold</option>
                        <option value="RESERVED">Reserved</option>
                      </select>
                    </div>

                    {/* Clear Filters Action (Rendered only when filter or search active) */}
                    {readyMadeActiveFilterCount > 0 && (
                      <button
                        type="button"
                        aria-label="Clear Filters"
                        onClick={handleClearReadyMadeFilters}
                        className="btn btn-secondary btn-sm"
                        style={{
                          height: 34,
                          padding: '0 12px',
                          fontSize: 12,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          color: 'hsl(var(--destructive))',
                          borderColor: 'color-mix(in srgb, hsl(var(--destructive)) 30%, transparent)',
                          cursor: 'pointer',
                        }}
                      >
                        <RotateCcw size={13} aria-hidden="true" />
                        <span>Clear Filters</span>
                      </button>
                    )}
                  </div>

                  {/* Right: Result Information */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    <span style={getStatusBadgeStyle('info')}>
                      Ready-Made Diamond Jewellery
                    </span>
                    <span>
                      Showing <strong>{filteredReadyMadeJewellery.length}</strong> of <strong>{readyMadeJewellery.length}</strong> pieces
                    </span>
                    {readyMadeActiveFilterCount > 0 && (
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: 999,
                          background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)',
                          color: 'hsl(var(--primary))',
                          fontWeight: 600,
                          fontSize: 11,
                        }}
                      >
                        {readyMadeActiveFilterCount} filter{readyMadeActiveFilterCount > 1 ? 's' : ''} active
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Ready-Made Jewellery Table */}
              <div
                data-testid="ready-made-jewellery-table-region"
                style={{
                  background: 'var(--color-card)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 6,
                  overflow: 'hidden',
                  position: 'relative',
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                <StickyTableContainer
                  maxHeight="none"
                  scrollbarLabel="Ready-Made Diamond Jewellery table horizontal scrollbar"
                  hideNativeScrollbar
                  style={{ border: 'none', borderRadius: 0, background: 'transparent' }}
                >
                  <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr>
                        <th style={TH}>Barcode / Tag #</th>
                        <th style={TH}>SKU</th>
                        <th style={TH}>Product & Design</th>
                        <th style={TH}>Article Type</th>
                        <th style={TH}>Metal & Purity</th>
                        <th style={TH}>Weights (Gross / Net)</th>
                        <th style={TH}>Diamond Specs</th>
                        <th style={TH}>Certificate</th>
                        <th style={{ ...TH, textAlign: 'right' }}>Cost Price</th>
                        <th style={{ ...TH, textAlign: 'right' }}>Selling Price</th>
                        <th style={TH}>Status</th>
                        <th style={{ ...TH, textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {isReadyMadeLoading ? (
                        <tr>
                          <td colSpan={12} style={{ ...TD, textAlign: 'center', padding: 32 }}>
                            Loading finished diamond jewellery inventory…
                          </td>
                        </tr>
                      ) : filteredReadyMadeJewellery.length === 0 ? (
                        <tr>
                          <td colSpan={12} style={{ ...TD, textAlign: 'center', padding: 32, color: 'var(--color-muted-foreground)' }}>
                            No ready-made diamond jewellery found. Click <strong>Stock Entry Workbench</strong> to receive finished goods from suppliers.
                            <div style={{ marginTop: 8 }}>
                              <button
                                type="button"
                                onClick={() => handleTabChange('entry')}
                                className="btn btn-secondary btn-sm"
                                style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}
                              >
                                <Plus size={13} /> Open Stock Entry Workbench
                              </button>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        filteredReadyMadeJewellery.map((item) => (
                          <tr key={item.id}>
                            <td style={{ ...TD, fontFamily: 'monospace', fontWeight: 600, color: 'var(--color-foreground)' }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'hsl(var(--muted))', padding: '2px 8px', borderRadius: 4 }}>
                                <Barcode size={13} color="#f59e0b" />
                                {item.barcode}
                              </span>
                            </td>
                            <td style={{ ...TD, fontWeight: 700 }}>
                              <button
                                type="button"
                                onClick={() => setViewingReadyMade(item)}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  padding: 0,
                                  fontWeight: 700,
                                  color: 'hsl(var(--primary))',
                                  cursor: 'pointer',
                                  textAlign: 'left',
                                  textDecoration: 'underline',
                                }}
                              >
                                {item.sku}
                              </button>
                            </td>
                            <td style={TD}>
                              <div style={{ fontWeight: 600 }}>{item.name}</div>
                              {item.designName && (
                                <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                                  {item.designName}
                                </div>
                              )}
                            </td>
                            <td style={TD}>
                              <span
                                style={{
                                  fontSize: 11,
                                  fontWeight: 600,
                                  padding: '2px 8px',
                                  borderRadius: 4,
                                  background: 'hsl(var(--muted))',
                                  color: 'var(--color-foreground)',
                                }}
                              >
                                {item.productType}
                              </span>
                            </td>
                            <td style={TD}>
                              {item.metalType} · {item.purity}
                            </td>
                            <td style={TD}>
                              <div>
                                <span style={{ fontWeight: 600 }}>{Number(item.grossWeight).toFixed(3)}g</span>{' '}
                                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>(Gross)</span>
                              </div>
                              <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                                {Number(item.netWeight).toFixed(3)}g (Net)
                              </div>
                            </td>
                            <td style={TD}>
                              <div style={{ fontWeight: 700, color: 'hsl(var(--primary))' }}>
                                {Number(item.diamondCarat).toFixed(2)} ct
                              </div>
                              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                                {item.diamondStoneCount || 1} stones · {item.diamondQuality || 'Graded'}
                              </div>
                            </td>
                            <td style={TD}>
                              {item.certificateIssuer && item.certificateNumber ? (
                                <span style={{ fontSize: 11.5, fontWeight: 600, color: '#16a34a' }}>
                                  {item.certificateIssuer}: {item.certificateNumber}
                                </span>
                              ) : (
                                <span style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>In-House</span>
                              )}
                            </td>
                            <td style={{ ...TD, textAlign: 'right', color: 'var(--color-muted-foreground)' }}>
                              {fmt(item.costPrice)}
                            </td>
                            <td style={{ ...TD, textAlign: 'right', fontWeight: 700, color: 'var(--color-foreground)' }}>
                              {fmt(item.sellingPrice)}
                            </td>
                            <td style={TD}>
                              <span style={getStatusBadgeStyle(item.status === 'IN_STOCK' ? 'success' : 'neutral')}>
                                {item.status}
                              </span>
                            </td>
                            <td style={{ ...TD, textAlign: 'right' }}>
                              <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center', justifyContent: 'flex-end' }}>
                                <button
                                  type="button"
                                  onClick={() => setViewingReadyMade(item)}
                                  className="btn btn-secondary btn-sm"
                                  style={{ padding: '3px 8px', fontSize: 11.5, display: 'inline-flex', gap: 4, alignItems: 'center' }}
                                  title="View Jewellery Specs"
                                >
                                  <Eye size={12} /> View
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPrintingReadyMade(item)}
                                  className="btn btn-secondary btn-sm"
                                  style={{ padding: '3px 8px', fontSize: 11.5, display: 'inline-flex', gap: 4, alignItems: 'center' }}
                                  title="Print Ready-Made Barcode Tag"
                                >
                                  <Printer size={12} /> Print Tag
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
            </>
          ) : (
            <>
              {/* Loose Diamonds Filters Bar */}
              <div
                role="search"
                style={{
                  display: 'flex',
                  gap: 10,
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  background: 'var(--color-card)',
                  padding: '12px 16px',
                  borderRadius: 8,
                  border: '1px solid var(--color-border)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    flex: '1 1 240px',
                    background: 'var(--color-background)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 6,
                    padding: '0 10px',
                    height: 34,
                  }}
                >
                  <Search size={14} style={{ color: 'var(--color-muted-foreground)', flexShrink: 0 }} aria-hidden="true" />
                  <input
                    type="search"
                    aria-label="Search loose diamonds"
                    placeholder="Search diamond SKU, shape, certificate #..."
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    style={{ width: '100%', border: 'none', outline: 'none', fontSize: 13, background: 'transparent', color: 'var(--color-foreground)' }}
                  />
                </div>

                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <select
                    aria-label="Filter diamonds by shape"
                    value={filterShape}
                    onChange={(e) => setFilterShape(e.target.value)}
                    style={{ height: 34, padding: '0 10px', fontSize: 12.5, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                  >
                    <option value="ALL">All Shapes</option>
                    <option value="ROUND">Round</option>
                    <option value="PRINCESS">Princess</option>
                    <option value="OVAL">Oval</option>
                    <option value="CUSHION">Cushion</option>
                    <option value="EMERALD">Emerald</option>
                  </select>

                  <select
                    aria-label="Filter diamonds by status"
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value)}
                    style={{ height: 34, padding: '0 10px', fontSize: 12.5, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="IN_STOCK">In Stock</option>
                    <option value="MOUNTED">Mounted</option>
                    <option value="SOLD">Sold</option>
                  </select>

                  {(searchInput || filterShape !== 'ALL' || filterStatus !== 'ALL') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput('')
                        setSearchQuery('')
                        setFilterShape('ALL')
                        setFilterStatus('ALL')
                      }}
                      className="btn btn-secondary btn-sm"
                      style={{ height: 34, fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                    >
                      <RotateCcw size={12} aria-hidden="true" /> Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Diamonds Table */}
              <div
                data-testid="diamond-inventory-table-region"
                style={{
                  background: 'var(--color-card)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 6,
                  overflow: 'hidden',
                  position: 'relative',
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                <StickyTableContainer
                  maxHeight="none"
                  scrollbarLabel="Diamond inventory table horizontal scrollbar"
                  hideNativeScrollbar
                  style={{ border: 'none', borderRadius: 0, background: 'transparent' }}
                >
                  <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={TH}>SKU / Stone ID</th>
                      <th style={TH}>Barcode</th>
                      <th style={TH}>Shape & Cut</th>
                      <th style={TH}>Carat</th>
                      <th style={TH}>Color / Clarity</th>
                      <th style={TH}>Certificate (GIA/IGI)</th>
                      <th style={{ ...TH, textAlign: 'right' }}>Cost Price</th>
                      <th style={{ ...TH, textAlign: 'right' }}>Selling Price</th>
                      <th style={{ ...TH, textAlign: 'right' }}>Rate / Carat</th>
                      <th style={TH}>Status</th>
                      <th style={{ ...TH, textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {isDiamondsLoading ? (
                      <tr>
                        <td colSpan={11} style={{ ...TD, textAlign: 'center', padding: 32 }}>
                          Loading diamond inventory…
                        </td>
                      </tr>
                    ) : filteredDiamonds.length === 0 ? (
                      <tr>
                        <td colSpan={11} style={{ ...TD, textAlign: 'center', padding: 32, color: 'var(--color-muted-foreground)' }}>
                          No diamonds found matching criteria. Click <strong>Stock Entry Workbench</strong> to register stones.
                          <div style={{ marginTop: 8 }}>
                            <button
                              type="button"
                              onClick={() => handleTabChange('entry')}
                              className="btn btn-secondary btn-sm"
                              style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}
                            >
                              <Plus size={13} /> Open Stock Entry Workbench
                            </button>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      filteredDiamonds.map((d) => {
                        const c = Number(d.carat || 0)
                        const sell = Number(d.sellingPrice || 0)
                        const ratePerCt = c > 0 ? Math.round(sell / c) : 0

                        return (
                          <tr key={d.id}>
                            <td style={{ ...TD, fontWeight: 700 }}>
                              <button
                                type="button"
                                onClick={() => setViewingDiamond(d)}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  padding: 0,
                                  fontWeight: 700,
                                  color: 'hsl(var(--primary))',
                                  cursor: 'pointer',
                                  textAlign: 'left',
                                  textDecoration: 'underline',
                                }}
                                title="Click to view full diamond details & certificate"
                              >
                                {d.sku}
                              </button>
                            </td>
                            <td style={{ ...TD, fontFamily: 'monospace', fontWeight: 600, color: 'var(--color-foreground)' }}>
                              {d.barcode ? (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'hsl(var(--muted))', padding: '2px 6px', borderRadius: 4 }}>
                                  <Barcode size={13} color="hsl(var(--primary))" />
                                  {d.barcode}
                                </span>
                              ) : (
                                <span style={{ color: 'var(--color-muted-foreground)' }}>—</span>
                              )}
                            </td>
                            <td style={TD}>
                              {d.shape} ({d.cut})
                            </td>
                            <td style={{ ...TD, fontWeight: 700 }}>{Number(d.carat).toFixed(2)} ct</td>
                            <td style={TD}>
                              {d.color} / {d.clarity}
                            </td>
                            <td style={TD}>
                              {d.certificateIssuer && d.certificateNumber ? (
                                <span style={{ fontSize: 11.5, fontWeight: 600, color: '#16a34a' }}>
                                  {d.certificateIssuer}: {d.certificateNumber}
                                </span>
                              ) : (
                                <span style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>Uncertified</span>
                              )}
                            </td>
                            <td style={{ ...TD, textAlign: 'right', color: 'var(--color-muted-foreground)' }}>
                              {fmt(d.costPrice)}
                            </td>
                            <td style={{ ...TD, textAlign: 'right', fontWeight: 700 }}>{fmt(d.sellingPrice)}</td>
                            <td style={{ ...TD, textAlign: 'right', fontSize: 12, color: 'hsl(var(--primary))', fontWeight: 600 }}>
                              {fmt(ratePerCt)}/ct
                            </td>
                            <td style={TD}>
                              <span style={getStatusBadgeStyle(d.status === 'IN_STOCK' ? 'success' : 'neutral')}>
                                {d.status}
                              </span>
                            </td>
                            <td style={{ ...TD, textAlign: 'right' }}>
                              <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center', justifyContent: 'flex-end' }}>
                                <button
                                  type="button"
                                  onClick={() => setViewingDiamond(d)}
                                  className="btn btn-secondary btn-sm"
                                  style={{ padding: '3px 8px', fontSize: 11.5, display: 'inline-flex', gap: 4, alignItems: 'center' }}
                                  title="View Diamond Dossier & Certificate"
                                >
                                  <Eye size={12} aria-hidden="true" /> View Details
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPrintingDiamond(d)}
                                  className="btn btn-secondary btn-sm"
                                  style={{ padding: '3px 8px', fontSize: 11.5, display: 'inline-flex', gap: 4, alignItems: 'center' }}
                                  title="Print Diamond Barcode Label"
                                >
                                  <Printer size={12} aria-hidden="true" /> Print Barcode
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingDiamond(d)}
                                  className="btn btn-secondary btn-sm"
                                  style={{ padding: '3px 8px', fontSize: 11.5, display: 'inline-flex', gap: 4, alignItems: 'center' }}
                                  title="Edit Stone-Specific Prices"
                                >
                                  <Edit2 size={12} aria-hidden="true" /> Edit Price
                                </button>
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
          </>
          )}
        </div>
      )}

      {/* ─── TAB 2: GEMSTONE INVENTORY ───────────────────────────────────── */}
      {activeTab === 'gemstones' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Filters Bar */}
          <div
            role="search"
            style={{
              display: 'flex',
              gap: 10,
              alignItems: 'center',
              flexWrap: 'wrap',
              background: 'var(--color-card)',
              padding: '12px 16px',
              borderRadius: 8,
              border: '1px solid var(--color-border)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flex: '1 1 240px',
                background: 'var(--color-background)',
                border: '1px solid var(--color-border)',
                borderRadius: 6,
                padding: '0 10px',
                height: 34,
              }}
            >
              <Search size={14} style={{ color: 'var(--color-muted-foreground)', flexShrink: 0 }} aria-hidden="true" />
              <input
                type="search"
                aria-label="Search gemstones"
                placeholder="Search gemstone code, name, variety, origin, color..."
                value={gemstoneSearchQuery}
                onChange={(e) => setGemstoneSearchQuery(e.target.value)}
                style={{ width: '100%', border: 'none', outline: 'none', fontSize: 13, background: 'transparent', color: 'var(--color-foreground)' }}
              />
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <select
                aria-label="Filter gemstones by variety"
                value={gemstoneFilterVariety}
                onChange={(e) => setGemstoneFilterVariety(e.target.value)}
                style={{ height: 34, padding: '0 10px', fontSize: 12.5, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)' }}
              >
                <option value="ALL">All Varieties</option>
                <option value="Ruby">Ruby</option>
                <option value="Sapphire">Sapphire</option>
                <option value="Emerald">Emerald</option>
                <option value="Pearl">Pearl</option>
                <option value="Opal">Opal</option>
                <option value="Topaz">Topaz</option>
                <option value="Tanzanite">Tanzanite</option>
                <option value="Garnet">Garnet</option>
                <option value="Aquamarine">Aquamarine</option>
                <option value="Alexandrite">Alexandrite</option>
                <option value="Other">Other</option>
              </select>

              <select
                aria-label="Filter gemstones by status"
                value={gemstoneFilterStatus}
                onChange={(e) => setGemstoneFilterStatus(e.target.value)}
                style={{ height: 34, padding: '0 10px', fontSize: 12.5, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)' }}
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>

              {(gemstoneSearchQuery || gemstoneFilterVariety !== 'ALL' || gemstoneFilterStatus !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    setGemstoneSearchQuery('')
                    setGemstoneFilterVariety('ALL')
                    setGemstoneFilterStatus('ALL')
                  }}
                  className="btn btn-secondary btn-sm"
                  style={{ height: 34, fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                >
                  <RotateCcw size={12} aria-hidden="true" /> Clear
                </button>
              )}
            </div>
          </div>

          {/* Gemstones Table */}
          <div
            data-testid="gemstone-inventory-table-region"
            style={{
              background: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              borderRadius: 6,
              overflow: 'hidden',
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <StickyTableContainer
              maxHeight="none"
              scrollbarLabel="Gemstone inventory table horizontal scrollbar"
              hideNativeScrollbar
              style={{ border: 'none', borderRadius: 0, background: 'transparent' }}
            >
              <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={TH}>Code / SKU</th>
                    <th style={TH}>Barcode</th>
                    <th style={TH}>Gemstone Name</th>
                    <th style={TH}>Variety</th>
                    <th style={TH}>Color</th>
                    <th style={TH}>Origin</th>
                    <th style={TH}>Treatment</th>
                    <th style={TH}>Quality Grade</th>
                    <th style={TH}>Unit</th>
                    <th style={{ ...TH, textAlign: 'right' }}>Benchmark Rate / Unit</th>
                    <th style={TH}>Status</th>
                    <th style={{ ...TH, textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {isGemstonesLoading ? (
                    <tr>
                      <td colSpan={12} style={{ ...TD, textAlign: 'center', padding: 32 }}>
                        Loading gemstone inventory…
                      </td>
                    </tr>
                  ) : filteredGemstones.length === 0 ? (
                    <tr>
                      <td colSpan={12} style={{ ...TD, textAlign: 'center', padding: 36, color: 'var(--color-muted-foreground)' }}>
                        <div style={{ marginBottom: 12, fontSize: 13 }}>
                          No gemstones found matching criteria. Click <strong>Add Gemstone</strong> to register precious stones.
                        </div>
                        <button
                          type="button"
                          onClick={() => setAddGemstoneModalOpen(true)}
                          className="btn btn-primary btn-sm"
                          style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}
                        >
                          <Plus size={14} /> Add Gemstone
                        </button>
                      </td>
                    </tr>
                  ) : (
                    filteredGemstones.map((gem) => (
                      <tr key={gem.id}>
                        <td style={{ ...TD, fontWeight: 700, color: 'hsl(var(--primary))' }}>{gem.code}</td>
                        <td style={{ ...TD, fontFamily: 'monospace', fontWeight: 600, color: 'var(--color-foreground)' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'hsl(var(--muted))', padding: '2px 6px', borderRadius: 4 }}>
                            <Barcode size={12} style={{ color: 'var(--color-muted-foreground)' }} />
                            {gem.barcode || gem.code}
                          </span>
                        </td>
                        <td style={{ ...TD, fontWeight: 600 }}>{gem.name}</td>
                        <td style={TD}>{gem.variety || '—'}</td>
                        <td style={TD}>{gem.color || '—'}</td>
                        <td style={TD}>{gem.origin || '—'}</td>
                        <td style={TD}>
                          {gem.treatment ? (
                            <span style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>{gem.treatment}</span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td style={TD}>
                          {gem.qualityGrade ? (
                            <span style={{ fontSize: 11.5, fontWeight: 600, padding: '2px 6px', borderRadius: 4, background: 'hsl(var(--muted))' }}>
                              {gem.qualityGrade}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td style={{ ...TD, fontSize: 12, fontWeight: 600 }}>{gem.unit || 'CARAT'}</td>
                        <td style={{ ...TD, textAlign: 'right', fontWeight: 700, color: 'hsl(var(--primary))' }}>
                          {fmt(gem.ratePerUnit)} / {(gem.unit || 'carat').toLowerCase()}
                        </td>
                        <td style={TD}>
                          <span style={getStatusBadgeStyle(gem.status === 'ACTIVE' ? 'success' : 'neutral')}>
                            {gem.status}
                          </span>
                        </td>
                        <td style={{ ...TD, textAlign: 'right' }}>
                          <button
                            type="button"
                            onClick={() => setPrintingGemstone(gem)}
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '3px 8px', fontSize: 11.5, display: 'inline-flex', gap: 4, alignItems: 'center' }}
                            title="Print Gemstone Barcode Tag"
                          >
                            <Printer size={12} /> Print Barcode
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </StickyTableContainer>
          </div>
        </div>
      )}

      {/* ─── TAB 3: 4C CERTIFICATIONS ────────────────────────────────────── */}
      {activeTab === 'certifications' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
              background: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              borderRadius: 6,
              padding: '12px 16px',
            }}
          >
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)' }}>
                4C Laboratory Certifications Registry
              </div>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                Verified laboratory certifications (GIA, IGI, HRD, SGL) mapped to existing physical diamond inventory
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAddCertificationModalOpen(true)}
              className="btn btn-primary btn-sm"
              style={{ display: 'flex', gap: 6, alignItems: 'center' }}
            >
              <ShieldCheck size={14} aria-hidden="true" /> Add Certification
            </button>
          </div>

          <div
            data-testid="diamond-certifications-table-region"
            style={{
              background: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              borderRadius: 6,
              overflow: 'hidden',
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <StickyTableContainer
              maxHeight="none"
              scrollbarLabel="Diamond certifications table horizontal scrollbar"
              hideNativeScrollbar
              style={{ border: 'none', borderRadius: 0, background: 'transparent' }}
            >
              <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={TH}>Certificate #</th>
                  <th style={TH}>Issuer Lab</th>
                  <th style={TH}>Linked Diamond</th>
                  <th style={TH}>Carat Weight</th>
                  <th style={TH}>Color</th>
                  <th style={TH}>Clarity</th>
                  <th style={TH}>Cut</th>
                  <th style={TH}>Polish / Symmetry</th>
                  <th style={TH}>Status</th>
                </tr>
              </thead>
              <tbody>
                {isCertsLoading ? (
                  <tr>
                    <td colSpan={9} style={{ ...TD, textAlign: 'center', padding: 32 }}>
                      Loading laboratory certifications…
                    </td>
                  </tr>
                ) : certifications.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ ...TD, textAlign: 'center', padding: 36, color: 'var(--color-muted-foreground)' }}>
                      <div style={{ marginBottom: 12, fontSize: 13 }}>No diamond certificates registered yet.</div>
                      <button
                        type="button"
                        onClick={() => setAddCertificationModalOpen(true)}
                        className="btn btn-primary btn-sm"
                        style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}
                      >
                        <ShieldCheck size={14} aria-hidden="true" /> Add Certification
                      </button>
                    </td>
                  </tr>
                ) : (
                  certifications.map((c) => (
                    <tr key={c.id}>
                      <td style={{ ...TD, fontWeight: 700, color: 'hsl(var(--primary))' }}>{c.certificateNumber}</td>
                      <td style={{ ...TD, fontWeight: 600 }}>{c.certificateIssuer}</td>
                      <td style={{ ...TD, fontWeight: 600 }}>
                        {c.diamond ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <Tag size={12} color="hsl(var(--primary))" />
                            <strong>{c.diamond.sku}</strong>
                            <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                              ({Number(c.diamond.carat).toFixed(2)}ct · {c.diamond.shape})
                            </span>
                          </span>
                        ) : (
                          <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>{c.diamondId}</span>
                        )}
                      </td>
                      <td style={{ ...TD, fontWeight: 700 }}>{Number(c.certifiedCarat).toFixed(2)} ct</td>
                      <td style={TD}>{c.certifiedColor}</td>
                      <td style={TD}>{c.certifiedClarity}</td>
                      <td style={TD}>{c.certifiedCut}</td>
                      <td style={{ ...TD, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                        {c.certifiedPolish || 'EX'} / {c.certifiedSymmetry || 'EX'}
                      </td>
                      <td style={TD}>
                        <span style={getStatusBadgeStyle('success')}>
                          {c.status || 'VERIFIED'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </StickyTableContainer>
        </div>
      </div>
    )}

      {/* ─── VIEW 4: STONE AUDIT LEDGER ──────────────────────────────────── */}
      {activeTab === 'ledger' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
              background: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              padding: '10px 14px',
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)' }}>
              Showing <strong>{filteredLedger.length}</strong> of <strong>{ledger.length}</strong> stone movement entries
            </div>
            <div style={{ display: 'inline-flex', gap: 4, padding: 3, borderRadius: 6, background: 'hsl(var(--muted))', border: '1px solid var(--color-border)' }}>
              {([
                { id: 'ALL', label: 'All Movements' },
                { id: 'CREDIT', label: 'Inward / Credit (+)' },
                { id: 'DEBIT', label: 'Outward / Debit (-)' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLedgerTypeFilter(opt.id)}
                  className={`btn btn-sm ${ledgerTypeFilter === opt.id ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ border: 'none', fontSize: 12 }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div
            data-testid="stone-ledger-table-region"
            style={{
              background: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              borderRadius: 6,
              overflow: 'hidden',
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <StickyTableContainer
              maxHeight="none"
              scrollbarLabel="Stone ledger table horizontal scrollbar"
              hideNativeScrollbar
              style={{ border: 'none', borderRadius: 0, background: 'transparent' }}
            >
              <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={TH}>Date &amp; Time</th>
                  <th style={TH}>Txn Number</th>
                  <th style={TH}>Transaction Type</th>
                  <th style={TH}>Stone Type</th>
                  <th style={TH}>Quantity</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Carat Weight</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Value</th>
                  <th style={TH}>Reference / Invoice</th>
                  <th style={TH}>Notes / Barcode</th>
                </tr>
              </thead>
              <tbody>
                {isLedgerLoading ? (
                  <tr>
                    <td colSpan={9} style={{ ...TD, textAlign: 'center', padding: 32 }}>
                      Loading stone movement ledger…
                    </td>
                  </tr>
                ) : filteredLedger.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ ...TD, textAlign: 'center', padding: 32, color: 'var(--color-muted-foreground)' }}>
                      No stone movement entries recorded matching filter.
                    </td>
                  </tr>
                ) : (
                  filteredLedger.map((l: any, i: number) => {
                    const isCredit = Number(l.creditCarat || 0) > 0 || l.transactionType?.includes('RECEIPT') || l.transactionType?.includes('RETURN')
                    const caratVal = Number(l.carat || l.creditCarat || l.debitCarat || l.weight || 0)
                    return (
                      <tr key={l.id || i}>
                        <td style={TD}>{new Date(l.createdAt || Date.now()).toLocaleString('en-IN')}</td>
                        <td style={{ ...TD, fontFamily: 'monospace', fontWeight: 600 }}>{l.transactionNumber || '—'}</td>
                        <td style={TD}>
                          <span style={getStatusBadgeStyle(isCredit ? 'success' : 'danger')}>
                            {l.transactionType || 'INWARD'}
                          </span>
                        </td>
                        <td style={TD}>{l.stoneType || 'DIAMOND'}</td>
                        <td style={TD}>{Number(l.quantity || l.pieces || 1)}</td>
                        <td style={{ ...TD, textAlign: 'right', fontWeight: 700, color: isCredit ? 'hsl(142, 70%, 45%)' : 'hsl(var(--destructive))' }}>
                          {isCredit ? '+' : '-'}{caratVal.toFixed(2)} ct
                        </td>
                        <td style={{ ...TD, textAlign: 'right', fontWeight: 600 }}>
                          {fmt(l.totalValue || l.unitValue || 0)}
                        </td>
                        <td style={{ ...TD, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                          {l.referenceType ? `${l.referenceType} (${l.referenceId || ''})` : l.referenceNo || '—'}
                        </td>
                        <td style={{ ...TD, fontSize: 12, color: 'var(--color-foreground)' }}>
                          {l.notes || '—'}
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

      {/* ─── MODAL: PRINT READY-MADE JEWELLERY BARCODE TAG ──────────────── */}
      {printingReadyMade && (
        <PrintTagModal
          onClose={() => setPrintingReadyMade(null)}
          preloadedTag={{
            id: printingReadyMade.id,
            tagNumber: printingReadyMade.tagNumber || printingReadyMade.barcode,
            barcode: printingReadyMade.barcode,
            sku: printingReadyMade.sku,
            category: `Diamond ${printingReadyMade.productType}`,
            metal: printingReadyMade.metalType,
            purity: printingReadyMade.purity,
            grossWeight: Number(printingReadyMade.grossWeight),
            netWeight: Number(printingReadyMade.netWeight),
            fineWeight: Number(printingReadyMade.netWeight) * 0.75,
            stoneWeight: Number(printingReadyMade.diamondCarat) * 0.2,
            price: Number(printingReadyMade.sellingPrice),
            makingCharge: 0,
            branch: 'Main Branch',
            status: printingReadyMade.status,
            huid: printingReadyMade.certificateNumber
              ? `${printingReadyMade.certificateIssuer || 'CERT'}:${printingReadyMade.certificateNumber}`
              : null,
            qrPayload: JSON.stringify({
              barcode: printingReadyMade.barcode,
              sku: printingReadyMade.sku,
              productType: printingReadyMade.productType,
              grossWeight: printingReadyMade.grossWeight,
              netWeight: printingReadyMade.netWeight,
              diamondCarat: printingReadyMade.diamondCarat,
              price: printingReadyMade.sellingPrice,
            }),
          }}
        />
      )}

      {/* ─── MODAL: READY-MADE JEWELLERY DOSSIER DETAILS ─────────────────── */}
      {viewingReadyMade && (
        <ReadyMadeJewelleryDetailsModal
          item={viewingReadyMade}
          onClose={() => setViewingReadyMade(null)}
          onPrint={() => {
            const item = viewingReadyMade
            setViewingReadyMade(null)
            setPrintingReadyMade(item)
          }}
        />
      )}

      {/* ─── MODAL 1: VIEW DIAMOND DOSSIER & CERTIFICATE ──────────────────── */}
      {viewingDiamond && (
        <DiamondDetailsModal
          diamond={viewingDiamond}
          onClose={() => setViewingDiamond(null)}
          onPrint={() => {
            const d = viewingDiamond
            setViewingDiamond(null)
            setPrintingDiamond(d)
          }}
          onEditPrice={() => {
            const d = viewingDiamond
            setViewingDiamond(null)
            setEditingDiamond(d)
          }}
          onAddCertification={() => {
            setViewingDiamond(null)
            handleTabChange('certifications')
          }}
        />
      )}

      {/* ─── MODAL: PRINT DIAMOND BARCODE ────────────────────────────────── */}
      {printingDiamond && (
        <PrintTagModal
          onClose={() => setPrintingDiamond(null)}
          preloadedTag={{
            id: printingDiamond.id,
            tagNumber: printingDiamond.barcode || printingDiamond.sku,
            barcode: printingDiamond.barcode || printingDiamond.sku,
            sku: printingDiamond.sku,
            category: `Diamond (${printingDiamond.shape} ${Number(printingDiamond.carat).toFixed(2)}ct)`,
            metal: 'Diamond',
            purity: `${printingDiamond.color}/${printingDiamond.clarity} (${printingDiamond.cut})`,
            grossWeight: Number(printingDiamond.carat) * 0.2,
            netWeight: Number(printingDiamond.carat) * 0.2,
            fineWeight: 0,
            stoneWeight: Number(printingDiamond.carat) * 0.2,
            price: Number(printingDiamond.sellingPrice),
            makingCharge: 0,
            branch: 'Main Branch',
            status: printingDiamond.status,
            huid: printingDiamond.certificateNumber ? `${printingDiamond.certificateIssuer || 'CERT'}:${printingDiamond.certificateNumber}` : null,
            qrPayload: JSON.stringify({
              barcode: printingDiamond.barcode || printingDiamond.sku,
              sku: printingDiamond.sku,
              carat: Number(printingDiamond.carat),
              color: printingDiamond.color,
              clarity: printingDiamond.clarity,
              cut: printingDiamond.cut,
              cert: printingDiamond.certificateNumber,
              price: Number(printingDiamond.sellingPrice),
            }),
          }}
        />
      )}

      {/* ─── MODAL 1.5: PRINT GEMSTONE BARCODE ──────────────────────────── */}
      {printingGemstone && (
        <PrintTagModal
          onClose={() => setPrintingGemstone(null)}
          preloadedTag={{
            id: printingGemstone.id,
            tagNumber: printingGemstone.barcode || printingGemstone.code,
            barcode: printingGemstone.barcode || printingGemstone.code,
            item: {
              sku: printingGemstone.code,
              barcode: printingGemstone.barcode || printingGemstone.code,
              name: printingGemstone.name,
              itemType: 'GEMSTONE',
              grossWeight: Number(printingGemstone.carat || 1) * 0.2,
              netWeight: Number(printingGemstone.carat || 1) * 0.2,
              purity: printingGemstone.qualityGrade || printingGemstone.variety || 'GEMSTONE',
              sellingPrice: Number(printingGemstone.ratePerUnit || 0),
              status: printingGemstone.status,
            },
            grossWeight: Number(printingGemstone.carat || 1) * 0.2,
            netWeight: Number(printingGemstone.carat || 1) * 0.2,
            metalColor: 'Precious Gemstone',
            purity: printingGemstone.qualityGrade || printingGemstone.variety || 'GEMSTONE',
            diamondCarat: Number(printingGemstone.carat || 0),
            diamondPieces: Number(printingGemstone.quantity || 1),
            diamondQuality: printingGemstone.qualityGrade || undefined,
            totalPrice: Number(printingGemstone.ratePerUnit || 0),
            makingCharge: 0,
            branch: 'Main Showroom Vault',
            status: printingGemstone.status,
            qrPayload: JSON.stringify({
              barcode: printingGemstone.barcode || printingGemstone.code,
              sku: printingGemstone.code,
              variety: printingGemstone.variety,
              carat: Number(printingGemstone.carat || 1),
              origin: printingGemstone.origin,
              treatment: printingGemstone.treatment,
              rate: Number(printingGemstone.ratePerUnit || 0),
            }),
          }}
        />
      )}

      {/* ─── MODAL 2: EDIT STONE-SPECIFIC PRICE ─────────────────────────── */}
      {editingDiamond && (
        <EditDiamondPriceModal
          diamond={editingDiamond}
          onClose={() => setEditingDiamond(null)}
          onSuccess={() => {
            setEditingDiamond(null)
            refetchDiamonds()
            queryClient.invalidateQueries({ queryKey: ['diamonds-list'] })
          }}
        />
      )}

      {/* ─── MODAL 3: ADD LABORATORY CERTIFICATION ─────────────────────── */}
      {isAddCertificationModalOpen && (
        <AddCertificationModal
          diamonds={diamonds}
          isDiamondsLoading={isDiamondsLoading}
          onClose={() => setAddCertificationModalOpen(false)}
          onSuccess={() => {
            setAddCertificationModalOpen(false)
            refetchCerts()
            refetchDiamonds()
            queryClient.invalidateQueries({ queryKey: ['diamonds-certifications'] })
            queryClient.invalidateQueries({ queryKey: ['diamonds-list'] })
          }}
        />
      )}

      {/* ─── MODAL 4: ADD PRECIOUS GEMSTONE ──────────────────────────────── */}
      {isAddGemstoneModalOpen && (
        <AddGemstoneModal
          onClose={() => setAddGemstoneModalOpen(false)}
          onSuccess={() => {
            setAddGemstoneModalOpen(false)
            refetchGemstones()
            queryClient.invalidateQueries({ queryKey: ['gemstones-list'] })
          }}
        />
      )}
    </div>
  )
}

// ─── Modal 0: Ready-Made Finished Jewellery Dossier ───────────────────────────

function ReadyMadeJewelleryDetailsModal({
  item,
  onClose,
  onPrint,
}: {
  item: ReadyMadeDiamondJewelleryItem
  onClose: () => void
  onPrint: () => void
}) {
  return (
    <ModalBackdrop title={`Finished Jewellery Dossier: ${item.sku}`} onClose={onClose} width={720}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Header Ribbon */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            background: 'hsl(var(--muted) / 0.5)',
            borderRadius: 6,
            border: '1px solid var(--color-border)',
          }}
        >
          <div>
            <div style={{ fontSize: 16, fontWeight: 800, color: '#f59e0b' }}>{item.name}</div>
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2, display: 'flex', gap: 8, alignItems: 'center' }}>
              <span>Barcode: <strong>{item.barcode}</strong></span>
              <span>•</span>
              <span>SKU: <strong>{item.sku}</strong></span>
              <span>•</span>
              <span>Type: <strong>{item.productType}</strong></span>
            </div>
          </div>
          <span style={getStatusBadgeStyle(item.status === 'IN_STOCK' ? 'success' : 'neutral')}>
            {item.status}
          </span>
        </div>

        {/* Specifications Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10 }}>
          <div style={{ padding: '10px 12px', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, textAlign: 'center' }}>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>Metal & Purity</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 4 }}>{item.metalType}</div>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{item.purity}</div>
          </div>
          <div style={{ padding: '10px 12px', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, textAlign: 'center' }}>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>Gross / Net Wt</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 4 }}>{Number(item.grossWeight).toFixed(3)}g</div>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Net: {Number(item.netWeight).toFixed(3)}g</div>
          </div>
          <div style={{ padding: '10px 12px', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, textAlign: 'center' }}>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>Diamond Carat</div>
            <div style={{ fontSize: 15, fontWeight: 800, color: 'hsl(var(--primary))', marginTop: 4 }}>{Number(item.diamondCarat).toFixed(2)} ct</div>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{item.diamondStoneCount || 1} stones</div>
          </div>
          <div style={{ padding: '10px 12px', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, textAlign: 'center' }}>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>Diamond Quality</div>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 4 }}>{item.diamondQuality || 'Standard'}</div>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{item.certificateIssuer || 'In-House'}</div>
          </div>
        </div>

        {/* Supplier & Receipt Info */}
        <div style={{ padding: 14, background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6 }}>
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8, color: 'var(--color-foreground)' }}>Supplier & Inward Details</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, fontSize: 12.5 }}>
            <div>
              <span style={{ color: 'var(--color-muted-foreground)' }}>Supplier:</span> <strong>{item.supplierName || 'Wholesale Supplier'}</strong>
            </div>
            <div>
              <span style={{ color: 'var(--color-muted-foreground)' }}>Supplier Invoice #:</span> <strong>{item.purchaseInvoiceNo || '—'}</strong>
            </div>
            <div>
              <span style={{ color: 'var(--color-muted-foreground)' }}>Purchase Date:</span> <span>{item.purchaseDate ? new Date(item.purchaseDate).toLocaleDateString() : '—'}</span>
            </div>
            {item.certificateNumber && (
              <div>
                <span style={{ color: 'var(--color-muted-foreground)' }}>Certificate #:</span> <strong>{item.certificateNumber} ({item.certificateIssuer})</strong>
              </div>
            )}
          </div>
        </div>

        {/* Pricing Summary */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, padding: 14, background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6 }}>
          <div>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Unit Purchase Cost</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--color-muted-foreground)', marginTop: 2 }}>{fmt(item.costPrice)}</div>
          </div>
          <div>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Retail Billing Price</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: 'hsl(var(--primary))', marginTop: 2 }}>{fmt(item.sellingPrice)}</div>
          </div>
        </div>

        {/* Actions Footer */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <button
            type="button"
            onClick={onPrint}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}
          >
            <Printer size={13} /> Print Barcode Tag
          </button>
          <button type="button" onClick={onClose} className="btn btn-primary btn-sm">
            Close
          </button>
        </div>
      </div>
    </ModalBackdrop>
  )
}

// ─── Modal 1: Diamond Dossier & Certificate Details ───────────────────────────

function DiamondDetailsModal({
  diamond,
  onClose,
  onPrint,
  onEditPrice,
  onAddCertification,
}: {
  diamond: DiamondMasterItem
  onClose: () => void
  onPrint: () => void
  onEditPrice: () => void
  onAddCertification: () => void
}) {
  const c = Number(diamond.carat || 0)
  const sell = Number(diamond.sellingPrice || 0)
  const cost = Number(diamond.costPrice || 0)
  const ratePerCt = c > 0 ? Math.round(sell / c) : 0
  const grams = (c * 0.2).toFixed(3)

  return (
    <ModalBackdrop title={`Diamond Dossier: ${diamond.sku}`} onClose={onClose} width={700}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Header Ribbon */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            background: 'hsl(var(--muted) / 0.5)',
            borderRadius: 6,
            border: '1px solid var(--color-border)',
          }}
        >
          <div>
            <div style={{ fontSize: 16, fontWeight: 800, color: 'hsl(var(--primary))' }}>{diamond.sku}</div>
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2, display: 'flex', gap: 8, alignItems: 'center' }}>
              <span>Barcode: <strong>{diamond.barcode || '—'}</strong></span>
              <span>•</span>
              <span>Origin: <strong>{diamond.diamondType === 'LAB_GROWN' ? '⚡ Lab-Grown (CVD)' : '🌍 Natural Mined'}</strong></span>
            </div>
          </div>
          <span style={getStatusBadgeStyle(diamond.status === 'IN_STOCK' ? 'success' : 'neutral')}>
            {diamond.status}
          </span>
        </div>

        {/* 4Cs Specifications Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10 }}>
          <div style={{ padding: '10px 12px', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, textAlign: 'center' }}>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>Carat Weight</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--color-foreground)', marginTop: 4 }}>{c.toFixed(2)} ct</div>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{grams} g</div>
          </div>
          <div style={{ padding: '10px 12px', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, textAlign: 'center' }}>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>Shape & Cut</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 4 }}>{diamond.shape}</div>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{diamond.cut}</div>
          </div>
          <div style={{ padding: '10px 12px', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, textAlign: 'center' }}>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>Color Grade</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--color-foreground)', marginTop: 4 }}>{diamond.color}</div>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Graded</div>
          </div>
          <div style={{ padding: '10px 12px', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, textAlign: 'center' }}>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>Clarity Grade</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--color-foreground)', marginTop: 4 }}>{diamond.clarity}</div>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Graded</div>
          </div>
        </div>

        {/* Certificate Section */}
        <div style={{ padding: 14, background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13, color: 'var(--color-foreground)' }}>
              <ShieldCheck size={16} color="hsl(var(--primary))" /> Laboratory Certificate Dossier
            </div>
            {diamond.certificateNumber ? (
              <span style={getStatusBadgeStyle('success')}>
                Certified Active
              </span>
            ) : (
              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Uncertified / Raw Stock</span>
            )}
          </div>

          {diamond.certificateNumber ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, fontSize: 12.5 }}>
              <div>
                <span style={{ color: 'var(--color-muted-foreground)' }}>Certifying Agency:</span>{' '}
                <strong>{diamond.certificateIssuer || 'GIA'}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--color-muted-foreground)' }}>Certificate #:</span>{' '}
                <strong style={{ fontFamily: 'monospace' }}>{diamond.certificateNumber}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--color-muted-foreground)' }}>Certification Date:</span>{' '}
                <span>{diamond.certificateDate ? new Date(diamond.certificateDate).toLocaleDateString() : '—'}</span>
              </div>
              {diamond.dimensions && (
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Dimensions:</span>{' '}
                  <span>{diamond.dimensions}</span>
                </div>
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                This stone does not currently have laboratory certification linked.
              </span>
              <button
                type="button"
                onClick={onAddCertification}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: 11.5 }}
              >
                + Add Lab Certificate
              </button>
            </div>
          )}
        </div>

        {/* Pricing & Valuation Section */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, padding: 14, background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6 }}>
          <div>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Cost Price</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-muted-foreground)', marginTop: 2 }}>{fmt(cost)}</div>
          </div>
          <div>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Selling Price</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--color-foreground)', marginTop: 2 }}>{fmt(sell)}</div>
          </div>
          <div>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Rate / Carat</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'hsl(var(--primary))', marginTop: 2 }}>{fmt(ratePerCt)}/ct</div>
          </div>
        </div>

        {/* Actions Footer */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <button
            type="button"
            onClick={onPrint}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}
          >
            <Printer size={13} /> Print Barcode Label
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              onClick={onEditPrice}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}
            >
              <Edit2 size={13} /> Edit Pricing
            </button>
            <button type="button" onClick={onClose} className="btn btn-primary btn-sm">
              Close
            </button>
          </div>
        </div>
      </div>
    </ModalBackdrop>
  )
}

// ─── Modal 2: Edit Diamond Price ──────────────────────────────────────────────

function EditDiamondPriceModal({
  diamond,
  onClose,
  onSuccess,
}: {
  diamond: DiamondMasterItem
  onClose: () => void
  onSuccess: () => void
}) {
  const [costPrice, setCostPrice] = useState(String(diamond.costPrice || ''))
  const [sellingPrice, setSellingPrice] = useState(String(diamond.sellingPrice || ''))
  const [status, setStatus] = useState(diamond.status || 'IN_STOCK')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const c = Number(diamond.carat || 0)
  const sellNum = parseFloat(sellingPrice) || 0
  const ratePerCt = c > 0 ? (sellNum / c).toFixed(2) : '0'

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await stonesApi.updateDiamond(diamond.id, {
        costPrice: parseFloat(costPrice) || 0,
        sellingPrice: sellNum,
        status,
      })

      toast.success(`Pricing for ${diamond.sku} updated successfully.`)
      onSuccess()
    } catch (err: any) {
      setError(err.message || 'Failed to update price.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <ModalBackdrop title={`Update Stone Pricing: ${diamond.sku}`} onClose={onClose}>
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {error && <div style={{ fontSize: 12.5, color: '#dc2626' }}>{error}</div>}

        <div style={{ padding: '8px 12px', borderRadius: 4, background: 'hsl(var(--muted))', fontSize: 12 }}>
          <strong>Specifications:</strong> {Number(diamond.carat).toFixed(2)}ct · {diamond.shape} · {diamond.color} / {diamond.clarity} · {diamond.cut}
          {diamond.certificateIssuer && ` · ${diamond.certificateIssuer}: ${diamond.certificateNumber || ''}`}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Cost Price (₹) *</label>
            <input type="number" step="0.01" value={costPrice} onChange={(e) => setCostPrice(e.target.value)} style={inputStyle} required />
          </div>

          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Selling Price (₹) *</label>
            <input type="number" step="0.01" value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} style={inputStyle} required />
          </div>
        </div>

        <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
          Derived Rate Per Carat: <strong style={{ color: 'hsl(var(--primary))' }}>₹{Number(ratePerCt).toLocaleString('en-IN')}/ct</strong>
        </div>

        <div>
          <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Inventory Status</label>
          <select value={status} onChange={(e) => setStatus(e.target.value)} style={inputStyle}>
            <option value="IN_STOCK">In Stock</option>
            <option value="MOUNTED">Mounted into Jewellery</option>
            <option value="SOLD">Sold</option>
            <option value="RESERVED">Reserved</option>
          </select>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
          <button type="button" onClick={onClose} disabled={saving} className="btn btn-secondary btn-sm">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="btn btn-primary btn-sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <Save size={13} /> {saving ? 'Saving…' : 'Update Price'}
          </button>
        </div>
      </form>
    </ModalBackdrop>
  )
}

// ─── Modal Shell ─────────────────────────────────────────────────────────────

function ModalBackdrop({
  title,
  children,
  onClose,
  width = 520,
}: {
  title: string
  children: React.ReactNode
  onClose: () => void
  width?: number
}) {
  return (
    <div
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
    >
      <div
        style={{
          background: 'var(--color-card)',
          borderRadius: 8,
          width: width,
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
            onClick={onClose}
            aria-label={`Close ${title}`}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: 'var(--color-muted-foreground)',
              padding: 4,
            }}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div style={{ padding: 18, overflowY: 'auto', flex: 1 }}>{children}</div>
      </div>
    </div>
  )
}

// ─── Modal 3: Add Laboratory Certification ───────────────────────────────────

function AddCertificationModal({
  diamonds,
  isDiamondsLoading,
  onClose,
  onSuccess,
}: {
  diamonds: DiamondMasterItem[]
  isDiamondsLoading: boolean
  onClose: () => void
  onSuccess: () => void
}) {
  const [selectedDiamondId, setSelectedDiamondId] = useState<string>('')
  const [diamondSearch, setDiamondSearch] = useState('')
  const [filterMode, setFilterMode] = useState<'ALL' | 'UNCERTIFIED' | 'IN_STOCK'>('ALL')

  const [certificateNumber, setCertificateNumber] = useState('')
  const [certificateIssuer, setCertificateIssuer] = useState<'GIA' | 'IGI' | 'HRD' | 'SGL' | 'IN_HOUSE'>('GIA')
  const [certifiedCarat, setCertifiedCarat] = useState('')
  const [certifiedColor, setCertifiedColor] = useState('F')
  const [certifiedClarity, setCertifiedClarity] = useState('VS1')
  const [certifiedCut, setCertifiedCut] = useState('EXCELLENT')
  const [certifiedPolish, setCertifiedPolish] = useState('EXCELLENT')
  const [certifiedSymmetry, setCertifiedSymmetry] = useState('EXCELLENT')
  const [certifiedFluorescence, setCertifiedFluorescence] = useState('NONE')
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().split('T')[0])
  const [certificateUrl, setCertificateUrl] = useState('')
  const [laserInscription, setLaserInscription] = useState('')
  const [notes, setNotes] = useState('')

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSelectDiamond = (diamond: DiamondMasterItem) => {
    setSelectedDiamondId(diamond.id)
    setCertifiedCarat(String(Number(diamond.carat || 0).toFixed(2)))
    setCertifiedColor(diamond.color || 'F')
    setCertifiedClarity(diamond.clarity || 'VS1')
    setCertifiedCut(diamond.cut || 'EXCELLENT')
    if (diamond.certificateIssuer && ['GIA', 'IGI', 'HRD', 'SGL', 'IN_HOUSE'].includes(diamond.certificateIssuer)) {
      setCertificateIssuer(diamond.certificateIssuer as any)
    }
    if (diamond.certificateNumber) {
      setCertificateNumber(diamond.certificateNumber)
      setLaserInscription(`${diamond.certificateIssuer || 'GIA'} ${diamond.certificateNumber}`)
    } else {
      setCertificateNumber('')
      setLaserInscription('')
    }
    setError(null)
  }

  const filteredDiamonds = useMemo(() => {
    return diamonds.filter((d) => {
      if (filterMode === 'UNCERTIFIED' && d.certificateNumber && d.certificateNumber.trim() !== '') {
        return false
      }
      if (filterMode === 'IN_STOCK' && d.status !== 'IN_STOCK') {
        return false
      }
      const q = diamondSearch.toLowerCase().trim()
      if (!q) return true
      return (
        d.sku.toLowerCase().includes(q) ||
        (d.barcode && d.barcode.toLowerCase().includes(q)) ||
        d.shape.toLowerCase().includes(q) ||
        d.color.toLowerCase().includes(q) ||
        d.clarity.toLowerCase().includes(q) ||
        (d.certificateNumber && d.certificateNumber.toLowerCase().includes(q))
      )
    })
  }, [diamonds, diamondSearch, filterMode])

  const selectedDiamond = diamonds.find((d) => d.id === selectedDiamondId)

  const parsedCarat = parseFloat(certifiedCarat)
  const caratError = !certifiedCarat || certifiedCarat.trim() === ''
    ? 'Certified carat weight is required.'
    : isNaN(parsedCarat) || parsedCarat < 0.01 || parsedCarat > 100
    ? 'Carat weight must be between 0.01 and 100 carats.'
    : null

  const isFormValid = !!selectedDiamondId && !!certificateNumber.trim() && !caratError

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!selectedDiamondId) {
      setError('Please select an existing diamond from inventory.')
      return
    }

    if (!certificateNumber.trim()) {
      setError('Certificate number is required.')
      return
    }

    const c = parseFloat(certifiedCarat)
    if (isNaN(c) || c < 0.01 || c > 100) {
      setError('Carat weight must be between 0.01 and 100 carats.')
      return
    }

    setSaving(true)
    try {
      await stonesApi.createCertification({
        diamondId: selectedDiamondId,
        certificateNumber: certificateNumber.trim(),
        certificateIssuer,
        certifiedCarat: c,
        certifiedColor,
        certifiedClarity,
        certifiedCut,
        certifiedPolish: certifiedPolish || undefined,
        certifiedSymmetry: certifiedSymmetry || undefined,
        certifiedFluorescence: certifiedFluorescence || undefined,
        issueDate: issueDate || undefined,
        certificateUrl: certificateUrl.trim() || undefined,
        laserInscription: laserInscription.trim() || undefined,
        notes: notes.trim() || undefined,
      })

      toast.success(
        `Certificate ${certificateNumber.trim()} registered and linked to ${selectedDiamond?.sku || 'diamond'} successfully.`
      )
      onSuccess()
    } catch (err: any) {
      let rawMsg = err?.message || 'Failed to register certification.'
      if (typeof rawMsg === 'string' && (rawMsg.trim().startsWith('[') || rawMsg.trim().startsWith('{'))) {
        try {
          const parsed = JSON.parse(rawMsg)
          if (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.message) {
            rawMsg = parsed.map((p: any) => (p.path?.length ? `${p.path.join('.')}: ` : '') + p.message).join('; ')
          } else if (parsed && typeof parsed === 'object' && parsed.message) {
            rawMsg = parsed.message
          }
        } catch {
          // not json
        }
      }
      setError(rawMsg)
    } finally {
      setSaving(false)
    }
  }

  return (
    <ModalBackdrop title="Add Laboratory Certification" onClose={onClose} width={720}>
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {error && (
          <div
            data-testid="certification-error-banner"
            style={{
              fontSize: 12.5,
              color: 'hsl(var(--destructive))',
              background: 'color-mix(in srgb, hsl(var(--destructive)) 12%, transparent)',
              padding: '8px 12px',
              borderRadius: 6,
              border: '1px solid color-mix(in srgb, hsl(var(--destructive)) 35%, transparent)',
            }}
          >
            {error}
          </div>
        )}

        {/* ─── SECTION 1: EXISTING DIAMOND SELECTION ─── */}
        <div
          data-testid="certification-diamond-selection-section"
          style={{
            border: '1px solid var(--color-border)',
            borderRadius: 6,
            padding: 12,
            background: 'hsl(var(--muted) / 0.15)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
            <label style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--color-foreground)', margin: 0 }}>
              1. Select Existing Diamond From Inventory *
            </label>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['ALL', 'UNCERTIFIED', 'IN_STOCK'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFilterMode(mode)}
                  style={{
                    fontSize: 11,
                    padding: '2px 8px',
                    borderRadius: 4,
                    border: '1px solid var(--color-border)',
                    background: filterMode === mode ? 'hsl(var(--primary))' : 'var(--color-card)',
                    color: filterMode === mode ? 'hsl(var(--primary-foreground))' : 'var(--color-foreground)',
                    cursor: 'pointer',
                    fontWeight: 600,
                  }}
                >
                  {mode === 'ALL'
                    ? `All (${diamonds.length})`
                    : mode === 'UNCERTIFIED'
                    ? `Uncertified (${diamonds.filter((d) => !d.certificateNumber).length})`
                    : `In Stock (${diamonds.filter((d) => d.status === 'IN_STOCK').length})`}
                </button>
              ))}
            </div>
          </div>

          <div style={{ position: 'relative', marginBottom: 8 }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
            <input
              type="text"
              value={diamondSearch}
              onChange={(e) => setDiamondSearch(e.target.value)}
              placeholder="Search diamonds by SKU, shape, color, clarity..."
              style={{ ...inputStyle, paddingLeft: 30, fontSize: 12 }}
            />
          </div>

          {isDiamondsLoading ? (
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', textAlign: 'center', padding: 16 }}>
              Loading existing diamonds from inventory…
            </div>
          ) : diamonds.length === 0 ? (
            <div
              data-testid="no-diamonds-alert"
              style={{
                fontSize: 12.5,
                color: '#b45309',
                background: '#fef3c7',
                padding: '10px 14px',
                borderRadius: 6,
                border: '1px solid #fde68a',
              }}
            >
              ℹ️ No existing diamonds found in inventory. Please register diamond stock in Diamond Inventory before creating a laboratory certificate.
            </div>
          ) : filteredDiamonds.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', textAlign: 'center', padding: 12 }}>
              No diamonds match your search query.
            </div>
          ) : (
            <div style={{ maxHeight: 180, overflowY: 'auto', border: '1px solid var(--color-border)', borderRadius: 4, background: 'var(--color-card)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.5 }}>
                <thead style={{ position: 'sticky', top: 0, background: 'hsl(var(--muted))', zIndex: 1 }}>
                  <tr>
                    <th style={{ padding: '6px 8px', textAlign: 'center', width: 40 }}>Select</th>
                    <th style={{ padding: '6px 8px', textAlign: 'left' }}>SKU</th>
                    <th style={{ padding: '6px 8px', textAlign: 'left' }}>Barcode</th>
                    <th style={{ padding: '6px 8px', textAlign: 'right' }}>Carat</th>
                    <th style={{ padding: '6px 8px', textAlign: 'left' }}>Shape / Cut</th>
                    <th style={{ padding: '6px 8px', textAlign: 'left' }}>Color / Clarity</th>
                    <th style={{ padding: '6px 8px', textAlign: 'left' }}>Current Cert</th>
                    <th style={{ padding: '6px 8px', textAlign: 'left' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDiamonds.map((d) => {
                    const isSelected = selectedDiamondId === d.id
                    return (
                      <tr
                        key={d.id}
                        onClick={() => handleSelectDiamond(d)}
                        style={{
                          cursor: 'pointer',
                          background: isSelected ? 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)' : 'transparent',
                          borderBottom: '1px solid var(--color-border)',
                        }}
                      >
                        <td style={{ padding: '6px 8px', textAlign: 'center' }}>
                          <input
                            type="radio"
                            name="selectedDiamond"
                            checked={isSelected}
                            onChange={() => handleSelectDiamond(d)}
                          />
                        </td>
                        <td style={{ padding: '6px 8px', fontWeight: 700, color: 'hsl(var(--primary))' }}>{d.sku}</td>
                        <td style={{ padding: '6px 8px', fontFamily: 'monospace', fontSize: 11, color: 'var(--color-muted-foreground)' }}>{d.barcode || '—'}</td>
                        <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 600 }}>{Number(d.carat).toFixed(2)} ct</td>
                        <td style={{ padding: '6px 8px' }}>{d.shape} · {d.cut}</td>
                        <td style={{ padding: '6px 8px' }}>{d.color} / {d.clarity}</td>
                        <td style={{ padding: '6px 8px', color: d.certificateNumber ? 'var(--color-foreground)' : 'var(--color-muted-foreground)' }}>
                          {d.certificateNumber ? `${d.certificateIssuer || 'CERT'}: ${d.certificateNumber}` : 'Uncertified'}
                        </td>
                        <td style={{ padding: '6px 8px' }}>
                          <span style={getStatusBadgeStyle(d.status === 'IN_STOCK' ? 'success' : 'neutral')}>
                            {d.status}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {selectedDiamond && (
            <div
              data-testid="selected-diamond-summary"
              style={{
                marginTop: 8,
                padding: '6px 10px',
                borderRadius: 4,
                background: 'color-mix(in srgb, hsl(var(--primary)) 10%, transparent)',
                fontSize: 11.5,
                color: 'var(--color-foreground)',
                display: 'flex',
                justifyContent: 'space-between',
              }}
            >
              <span>
                Selected Diamond: <strong>{selectedDiamond.sku}</strong> ({Number(selectedDiamond.carat).toFixed(2)} ct · {selectedDiamond.shape} · {selectedDiamond.color}/{selectedDiamond.clarity} · {selectedDiamond.cut})
              </span>
              <span>Status: <strong>{selectedDiamond.status}</strong></span>
            </div>
          )}
        </div>

        {/* ─── SECTION 2: LABORATORY CERTIFICATE DETAILS ─── */}
        <div>
          <label style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--color-foreground)', display: 'block', marginBottom: 8 }}>
            2. Laboratory Certificate & Grading Specifications *
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Certificate Number *</label>
              <input
                type="text"
                value={certificateNumber}
                onChange={(e) => setCertificateNumber(e.target.value)}
                placeholder="e.g. 2489102482"
                style={inputStyle}
                required
              />
            </div>

            <div>
              <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Issuing Laboratory *</label>
              <select
                value={certificateIssuer}
                onChange={(e) => setCertificateIssuer(e.target.value as any)}
                style={inputStyle}
                required
              >
                <option value="GIA">GIA (Gemological Institute of America)</option>
                <option value="IGI">IGI (International Gemological Institute)</option>
                <option value="HRD">HRD Antwerp</option>
                <option value="SGL">SGL (Solitaire Gemmological Laboratories)</option>
                <option value="IN_HOUSE">IN_HOUSE (In-House Laboratory / Gemmologist)</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 10 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Certified Carat Weight *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max="100"
                value={certifiedCarat}
                onChange={(e) => setCertifiedCarat(e.target.value)}
                style={{
                  ...inputStyle,
                  borderColor: caratError ? 'hsl(var(--destructive))' : undefined,
                }}
                required
              />
              {caratError && (
                <div data-testid="cert-carat-inline-error" style={{ fontSize: 11, color: 'hsl(var(--destructive))', marginTop: 3 }}>
                  {caratError}
                </div>
              )}
            </div>

            <div>
              <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Certified Cut Grade *</label>
              <select value={certifiedCut} onChange={(e) => setCertifiedCut(e.target.value)} style={inputStyle}>
                <option value="EXCELLENT">Excellent</option>
                <option value="VERY_GOOD">Very Good</option>
                <option value="GOOD">Good</option>
                <option value="FAIR">Fair</option>
                <option value="POOR">Poor</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 10 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Certified Color Grade *</label>
              <select value={certifiedColor} onChange={(e) => setCertifiedColor(e.target.value)} style={inputStyle}>
                <option value="D">D (Colorless)</option>
                <option value="E">E (Colorless)</option>
                <option value="F">F (Colorless)</option>
                <option value="G">G (Near Colorless)</option>
                <option value="H">H (Near Colorless)</option>
                <option value="I">I (Near Colorless)</option>
                <option value="J">J (Near Colorless)</option>
                <option value="K">K (Faint)</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Certified Clarity Grade *</label>
              <select value={certifiedClarity} onChange={(e) => setCertifiedClarity(e.target.value)} style={inputStyle}>
                <option value="FL">FL / IF (Flawless / Internally Flawless)</option>
                <option value="VVS1">VVS1 (Very Very Slightly Included 1)</option>
                <option value="VVS2">VVS2 (Very Very Slightly Included 2)</option>
                <option value="VS1">VS1 (Very Slightly Included 1)</option>
                <option value="VS2">VS2 (Very Slightly Included 2)</option>
                <option value="SI1">SI1 (Slightly Included 1)</option>
                <option value="SI2">SI2 (Slightly Included 2)</option>
                <option value="I1">I1 (Included 1)</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginTop: 10 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Polish</label>
              <select value={certifiedPolish} onChange={(e) => setCertifiedPolish(e.target.value)} style={inputStyle}>
                <option value="EXCELLENT">Excellent</option>
                <option value="VERY_GOOD">Very Good</option>
                <option value="GOOD">Good</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Symmetry</label>
              <select value={certifiedSymmetry} onChange={(e) => setCertifiedSymmetry(e.target.value)} style={inputStyle}>
                <option value="EXCELLENT">Excellent</option>
                <option value="VERY_GOOD">Very Good</option>
                <option value="GOOD">Good</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Fluorescence</label>
              <select value={certifiedFluorescence} onChange={(e) => setCertifiedFluorescence(e.target.value)} style={inputStyle}>
                <option value="NONE">None</option>
                <option value="FAINT">Faint</option>
                <option value="MEDIUM">Medium</option>
                <option value="STRONG">Strong</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 10 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Issue Date</label>
              <input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} style={inputStyle} />
            </div>

            <div>
              <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Laser Inscription</label>
              <input
                type="text"
                value={laserInscription}
                onChange={(e) => setLaserInscription(e.target.value)}
                placeholder="e.g. GIA 2489102482"
                style={inputStyle}
              />
            </div>
          </div>

          <div style={{ marginTop: 10 }}>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Certificate URL (Optional)</label>
            <input
              type="url"
              value={certificateUrl}
              onChange={(e) => setCertificateUrl(e.target.value)}
              placeholder="https://www.gia.edu/report-check?reportno=..."
              style={inputStyle}
            />
          </div>

          <div style={{ marginTop: 10 }}>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>Notes & Verification Comments</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="e.g. Laboratory dossier verified via online portal..."
              style={{ ...inputStyle, resize: 'vertical' }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
          <button type="button" onClick={onClose} disabled={saving} className="btn btn-secondary btn-sm">
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || !isFormValid}
            className="btn btn-primary btn-sm"
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
          >
            <Save size={13} /> {saving ? 'Saving…' : 'Save Certificate'}
          </button>
        </div>
      </form>
    </ModalBackdrop>
  )
}

// ─── Modal 4: Add Gemstone ───────────────────────────────────────────────────

function AddGemstoneModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: (created?: GemstoneMasterItem) => void }) {
  const [code, setCode] = useState('')
  const [barcode, setBarcode] = useState('')
  const [name, setName] = useState('')
  const [variety, setVariety] = useState('Ruby')
  const [color, setColor] = useState('')
  const [origin, setOrigin] = useState('')
  const [treatment, setTreatment] = useState('Natural Unheated')
  const [qualityGrade, setQualityGrade] = useState('AAA')
  const [carat, setCarat] = useState('1.00')
  const [quantity, setQuantity] = useState('1')
  const [unit, setUnit] = useState('CARAT')
  const [ratePerUnit, setRatePerUnit] = useState('45000')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const parsedRate = parseFloat(ratePerUnit)
  const rateError =
    !ratePerUnit || ratePerUnit.trim() === ''
      ? 'Rate per unit is required.'
      : isNaN(parsedRate) || parsedRate < 0
      ? 'Rate per unit must be a valid positive number.'
      : null

  const nameError = !name || name.trim() === '' ? 'Gemstone name is required.' : null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (nameError || rateError) return
    setSaving(true)
    setError(null)
    try {
      const parsedCarat = parseFloat(carat) || 1
      const parsedQty = parseInt(quantity) || 1
      const res = await stonesApi.createGemstone({
        code: code.trim() || undefined,
        barcode: barcode.trim() || undefined,
        name: name.trim(),
        variety: variety.trim() || undefined,
        color: color.trim() || undefined,
        origin: origin.trim() || undefined,
        treatment: treatment.trim() || undefined,
        qualityGrade: qualityGrade.trim() || undefined,
        carat: parsedCarat,
        quantity: parsedQty,
        unit: unit.trim() || 'CARAT',
        ratePerUnit: parsedRate,
      })
      toast.success(`Gemstone "${name.trim()}" registered successfully with SKU/Barcode: ${res.barcode || res.code}`)
      onSuccess(res)
    } catch (err: any) {
      const rawMessage = err?.response?.data?.message || err?.message || 'Failed to register gemstone'
      let cleanMessage = rawMessage
      try {
        if (typeof rawMessage === 'string' && (rawMessage.startsWith('{') || rawMessage.startsWith('['))) {
          const parsed = JSON.parse(rawMessage)
          if (Array.isArray(parsed) && parsed[0]?.message) {
            cleanMessage = parsed[0].message
          } else if (parsed?.message) {
            cleanMessage = parsed.message
          }
        }
      } catch {
        // keep rawMessage
      }
      setError(cleanMessage)
    } finally {
      setSaving(false)
    }
  }

  return (
    <ModalBackdrop title="Register Precious Gemstone" onClose={onClose}>
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {error && (
          <div
            data-testid="gemstone-modal-error-banner"
            style={{
              padding: '10px 14px',
              borderRadius: 6,
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#dc2626',
              fontSize: 13,
              fontWeight: 500,
            }}
          >
            {error}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>
              Gemstone Code / SKU <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--color-muted-foreground)' }}>(Optional — auto-generated)</span>
            </label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Auto-generated (e.g. GEM-000001)"
              style={inputStyle}
            />
          </div>

          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>
              Gemstone Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Burmese Pigeon Blood Ruby"
              style={inputStyle}
              required
            />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>
              Weight (Carats / Units)
            </label>
            <input
              type="number"
              step="0.01"
              value={carat}
              onChange={(e) => setCarat(e.target.value)}
              placeholder="e.g. 1.50"
              style={inputStyle}
            />
          </div>

          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>
              Pieces / Quantity
            </label>
            <input
              type="number"
              min="1"
              step="1"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="e.g. 1 (Single) or 20 (Lot)"
              style={inputStyle}
            />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>
              Variety / Stone Type *
            </label>
            <select value={variety} onChange={(e) => setVariety(e.target.value)} style={inputStyle}>
              <option value="Ruby">Ruby (Manikya)</option>
              <option value="Sapphire">Sapphire / Neelam</option>
              <option value="Emerald">Emerald / Panna</option>
              <option value="Pearl">Natural Pearl / Moti</option>
              <option value="Opal">Australian Opal</option>
              <option value="Topaz">Topaz (Pukhraj)</option>
              <option value="Tanzanite">Tanzanite</option>
              <option value="Garnet">Garnet / Hessonite</option>
              <option value="Aquamarine">Aquamarine</option>
              <option value="Alexandrite">Alexandrite</option>
              <option value="Other">Other Precious / Semi-Precious</option>
            </select>
          </div>

          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>
              Color / Hue
            </label>
            <input
              type="text"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              placeholder="e.g. Pigeon Blood Red, Royal Blue, Vivid Green"
              style={inputStyle}
            />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>
              Origin / Mine
            </label>
            <input
              type="text"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              placeholder="e.g. Burma (Myanmar), Colombia, Ceylon (Sri Lanka), Kashmir"
              style={inputStyle}
            />
          </div>

          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>
              Treatment / Enhancement
            </label>
            <select value={treatment} onChange={(e) => setTreatment(e.target.value)} style={inputStyle}>
              <option value="Natural Unheated">Natural / Unheated</option>
              <option value="Traditional Heat Treated">Heat Treated</option>
              <option value="Oiled">Oiled (Cedarwood)</option>
              <option value="Irradiated">Irradiated</option>
              <option value="None">None / Untreated</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>
              Quality Grade
            </label>
            <select value={qualityGrade} onChange={(e) => setQualityGrade(e.target.value)} style={inputStyle}>
              <option value="AAA">AAA (Superfine / Eye Clean)</option>
              <option value="AA">AA (Fine)</option>
              <option value="A">A (Good Commercial)</option>
              <option value="Commercial">Commercial Standard</option>
            </select>
          </div>

          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>
              Unit of Measure
            </label>
            <select value={unit} onChange={(e) => setUnit(e.target.value)} style={inputStyle}>
              <option value="CARAT">CARAT (ct)</option>
              <option value="RATTI">RATTI</option>
              <option value="GRAM">GRAM (g)</option>
              <option value="PIECE">PIECE (pc)</option>
            </select>
          </div>

          <div>
            <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>
              Benchmark Rate / Unit (₹) *
            </label>
            <input
              type="number"
              step="0.01"
              value={ratePerUnit}
              onChange={(e) => setRatePerUnit(e.target.value)}
              placeholder="e.g. 45000"
              style={inputStyle}
              required
            />
            {rateError && (
              <span data-testid="rate-inline-error" style={{ fontSize: 11, color: 'hsl(var(--destructive))', marginTop: 2, display: 'block' }}>
                {rateError}
              </span>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
          <button type="button" onClick={onClose} disabled={saving} className="btn btn-secondary btn-sm">
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || !!rateError || !!nameError}
            className="btn btn-primary btn-sm"
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
          >
            <Save size={13} /> {saving ? 'Saving…' : 'Save Gemstone'}
          </button>
        </div>
      </form>
    </ModalBackdrop>
  )
}

