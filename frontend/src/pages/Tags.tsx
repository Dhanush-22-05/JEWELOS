import React, { useState, useMemo, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import {
  Search,
  Filter,
  Download,
  Plus,
  Printer,
  Tag as TagIcon,
  CheckCircle2,
  PackageX,
  FileCheck2,
  FileQuestion,
  ShoppingBag,
  Ban,
  Calendar,
  Layers,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  QrCode,
  Sparkles,
  ShieldCheck,
  Shield,
  AlertTriangle,
  Eye,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  X,
  RefreshCw,
  Barcode,
  Check,
} from 'lucide-react'
import { useTags, useTagsSummary, type TagItem } from '@/api/tagApi'
import { LoadingState } from '@/components/ui/states/LoadingState'
import { ErrorState } from '@/components/ui/states/ErrorState'
import { CATEGORIES, METALS, PURITIES } from '@/api/productApi'
import { GenerateTagModal } from '@/components/GenerateTagModal'
import { PrintTagModal } from '@/components/PrintTagModal'
import { BarcodeScannerModal } from '@/components/BarcodeScannerModal'
import { AssignHuidModal } from '@/components/AssignHuidModal'
import { StickyTableContainer } from '@/components/ui/StickyTableContainer'

const TH: React.CSSProperties = {
  textAlign: 'left',
  padding: '11px 14px',
  fontSize: 11.5,
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
  color: 'var(--color-muted-foreground)',
  background: 'hsl(var(--muted))',
  borderBottom: '1px solid var(--color-border)',
  whiteSpace: 'nowrap',
  userSelect: 'none',
  position: 'sticky',
  top: 0,
  zIndex: 2,
}

const TD: React.CSSProperties = {
  padding: '11px 14px',
  fontSize: 13,
  color: 'var(--color-foreground)',
  borderBottom: '1px solid var(--color-border)',
  verticalAlign: 'middle',
  whiteSpace: 'nowrap',
}

export function Tags() {
  const navigate = useNavigate()
  const location = useLocation()
  const [showScannerModal, setShowScannerModal] = useState(false)

  // Auto-trigger scan modal or query filter if redirected from /scanner or deep-linked
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const scanParam = params.get('scan')
    const tagParam = params.get('tag') || params.get('q')
    if (tagParam) {
      setQuery(tagParam)
    }
    if (scanParam === 'true') {
      setShowScannerModal(true)
    }
  }, [location.search])

  // Filters & State
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [filterBranch, setFilterBranch] = useState('')
  const [filterCategory, setFilterCategory] = useState('')
  const [filterMetal, setFilterMetal] = useState('')
  const [filterPurity, setFilterPurity] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [filterPrintStatus, setFilterPrintStatus] = useState<string>('ALL') // ALL, PRINTED, UNPRINTED
  const [filterHuid, setFilterHuid] = useState('ALL') // ALL, HAS, NO
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [showFilters, setShowFilters] = useState(false)

  // Pagination
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(20)

  // Modals & Printing Selection
  const [showGenerateModal, setShowGenerateModal] = useState(false)
  const [preselectedItemId, setPreselectedItemId] = useState<string | undefined>(undefined)
  const [preselectedItemIds, setPreselectedItemIds] = useState<string[] | undefined>(undefined)
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([])
  const [printingTag, setPrintingTag] = useState<TagItem | null>(null)
  const [printingBatchTags, setPrintingBatchTags] = useState<TagItem[] | null>(null)
  const [huidModalTag, setHuidModalTag] = useState<TagItem | null>(null)
  const [inspectingTag, setInspectingTag] = useState<TagItem | null>(null)

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query)
      setPage(1)
    }, 250)
    return () => clearTimeout(timer)
  }, [query])

  // Reset page when any filter changes
  useEffect(() => {
    setPage(1)
  }, [filterBranch, filterCategory, filterMetal, filterPurity, filterStatus, filterPrintStatus, filterHuid, startDate, endDate])

  // Queries
  const { data: summaryData, isLoading: isSummaryLoading, refetch: refetchSummary } = useTagsSummary(filterBranch || undefined)

  const isPrintedParam =
    filterPrintStatus === 'PRINTED' ? true : filterPrintStatus === 'UNPRINTED' ? false : undefined

  const {
    data: tagsData,
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useTags({
    search: debouncedQuery || undefined,
    branchId: filterBranch || undefined,
    category: filterCategory || undefined,
    metal: filterMetal || undefined,
    purity: filterPurity || undefined,
    status: filterStatus || undefined,
    isPrinted: isPrintedParam,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
    page,
    limit,
  })

  const loadedTags = tagsData?.items || []
  const totalTags = tagsData?.total ?? 0
  const totalPages = tagsData?.totalPages ?? 1

  // Dynamic HUID stats calculation
  const huidStats = useMemo(() => {
    const withHuid = loadedTags.filter(t => Boolean(t.huid)).length
    const withoutHuid = loadedTags.filter(t => !t.huid && t.status !== 'UNTAGGED').length
    const untagged = loadedTags.filter(t => t.status === 'UNTAGGED').length
    const totalPhysical = withHuid + withoutHuid
    const complianceRate = totalPhysical > 0 ? Math.round((withHuid / totalPhysical) * 100) : 100
    return {
      withHuid,
      withoutHuid,
      untagged,
      complianceRate,
    }
  }, [loadedTags])

  // Client-side filtering fallback for immediate typing and test mocks
  const displayedTags = useMemo(() => {
    let list = loadedTags
    if (query.trim()) {
      const q = query.toLowerCase().trim()
      list = list.filter(
        t =>
          t.tagNumber.toLowerCase().includes(q) ||
          (t.huid ?? '').toLowerCase().includes(q) ||
          (t.sku ?? '').toLowerCase().includes(q) ||
          (t.inventoryItem?.sku ?? '').toLowerCase().includes(q) ||
          (t.inventoryItem?.itemCode ?? '').toLowerCase().includes(q) ||
          (t.inventoryItem?.name ?? '').toLowerCase().includes(q)
      )
    }
    if (filterHuid === 'HAS') return list.filter(t => Boolean(t.huid))
    if (filterHuid === 'NO') return list.filter(t => !t.huid)
    if (filterMetal) {
      const targetMetal = filterMetal.toUpperCase()
      list = list.filter(t => {
        const m = (t.metal || t.inventoryItem?.product?.metalType || '').toUpperCase()
        return m === targetMetal || m.includes(targetMetal)
      })
    }
    return list
  }, [loadedTags, query, filterHuid, filterMetal])

  // Handle Select All Checkbox
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedTagIds(displayedTags.map(t => t.id))
    } else {
      setSelectedTagIds([])
    }
  }

  const handleToggleRow = (id: string) => {
    setSelectedTagIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    )
  }

  // Clear all filters
  const handleClearFilters = () => {
    setQuery('')
    setDebouncedQuery('')
    setFilterBranch('')
    setFilterCategory('')
    setFilterMetal('')
    setFilterPurity('')
    setFilterStatus('')
    setFilterPrintStatus('ALL')
    setFilterHuid('ALL')
    setStartDate('')
    setEndDate('')
    setPage(1)
  }

  // Export current table view as CSV
  const handleExport = (exportTags?: TagItem[]) => {
    const listToExport = exportTags || displayedTags
    const headers = [
      'Tag No',
      'SKU',
      'Item Code',
      'HUID',
      'Category',
      'Metal',
      'Purity',
      'Gross (g)',
      'Net (g)',
      'Fine (g)',
      'Branch',
      'Price',
      'Status',
      'Print Status',
      'Print Count',
      'Created',
    ]
    const rows = listToExport.map(t => [
      t.tagNumber,
      t.sku || t.inventoryItem?.sku || '',
      t.inventoryItem?.itemCode || '',
      t.huid || '',
      t.category,
      t.metal,
      t.purity,
      t.grossWeight.toFixed(3),
      t.netWeight.toFixed(3),
      t.fineWeight.toFixed(3),
      t.branch,
      t.price,
      t.status,
      t.isPrinted ? 'PRINTED' : 'UNPRINTED',
      t.printCount || 0,
      t.createdAt,
    ])
    const csv = [headers, ...rows].map(r => r.map(v => `"${v}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `jewelos-tags-huid-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const fmt = (n: number) => '₹' + n.toLocaleString('en-IN')
  const fmtWt = (n: number) => n.toFixed(3) + 'g'

  const statusColors: Record<string, { bg: string; color: string; border: string }> = {
    IN_STOCK: {
      bg: 'color-mix(in srgb, hsl(142, 60%, 45%) 14%, transparent)',
      color: 'hsl(142, 70%, 42%)',
      border: '1px solid color-mix(in srgb, hsl(142, 60%, 45%) 30%, transparent)',
    },
    UNTAGGED: {
      bg: 'color-mix(in srgb, #eab308 14%, transparent)',
      color: '#ca8a04',
      border: '1px solid color-mix(in srgb, #eab308 30%, transparent)',
    },
    SOLD: {
      bg: 'hsl(var(--muted))',
      color: 'var(--color-muted-foreground)',
      border: '1px solid var(--color-border)',
    },
    IN_TRANSIT: {
      bg: 'color-mix(in srgb, hsl(var(--primary)) 14%, transparent)',
      color: 'hsl(var(--primary))',
      border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)',
    },
    REPAIR: {
      bg: 'color-mix(in srgb, hsl(var(--destructive)) 14%, transparent)',
      color: 'hsl(var(--destructive))',
      border: '1px solid color-mix(in srgb, hsl(var(--destructive)) 30%, transparent)',
    },
    CANCELLED: {
      bg: 'color-mix(in srgb, #ef4444 14%, transparent)',
      color: '#ef4444',
      border: '1px solid color-mix(in srgb, #ef4444 30%, transparent)',
    },
    INACTIVE: {
      bg: 'hsl(var(--muted))',
      color: 'var(--color-muted-foreground)',
      border: '1px solid var(--color-border)',
    },
  }

  const activeFilterCount = useMemo(() => {
    let count = 0
    if (debouncedQuery) count++
    if (filterBranch) count++
    if (filterCategory) count++
    if (filterMetal) count++
    if (filterPurity) count++
    if (filterStatus) count++
    if (filterPrintStatus !== 'ALL') count++
    if (filterHuid !== 'ALL') count++
    if (startDate) count++
    if (endDate) count++
    return count
  }, [debouncedQuery, filterBranch, filterCategory, filterMetal, filterPurity, filterStatus, filterPrintStatus, filterHuid, startDate, endDate])

  const hasActiveFilters = activeFilterCount > 0

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Page Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', letterSpacing: '-0.02em' }}>
              Tags & HUID
            </h1>
            <span
              style={{
                fontSize: 11,
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: 12,
                background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)',
                color: 'hsl(var(--primary))',
                border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)',
              }}
            >
              Tag Management
            </span>
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                padding: '2px 8px',
                borderRadius: 12,
                background: 'color-mix(in srgb, hsl(142, 70%, 45%) 14%, transparent)',
                color: 'hsl(142, 70%, 42%)',
                border: '1px solid color-mix(in srgb, hsl(142, 70%, 45%) 30%, transparent)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <ShieldCheck size={12} /> HUID Certified
            </span>
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--color-muted-foreground)', margin: '4px 0 0' }}>
            Physical jewellery tag registry, sequential allocation, BIS 6-character HUID tracking, and barcode barbell label printing
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            data-testid="tags-scan-btn"
            onClick={() => setShowScannerModal(true)}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', gap: 6, alignItems: 'center', fontWeight: 600 }}
            title="Scan tag or barcode with camera or optical reader"
          >
            <QrCode size={14} /> Scan Barcode
          </button>
          <button
            type="button"
            onClick={() => {
              refetch()
              refetchSummary()
            }}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
            title="Refresh registry"
          >
            <RefreshCw size={13} className={isFetching ? 'animate-spin' : ''} />
          </button>
          <button
            onClick={() => setShowGenerateModal(true)}
            className="btn btn-primary btn-sm"
            style={{ display: 'flex', gap: 6, alignItems: 'center', fontWeight: 600 }}
          >
            <Plus size={14} /> Generate Tag
          </button>
          <button
            onClick={() => handleExport()}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
          >
            <Download size={14} /> Export CSV
          </button>
        </div>
      </div>

      {/* KPI Dashboard Metrics Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
        <MetricCard
          title="Total Tags"
          value={summaryData?.total ?? totalTags}
          icon={<TagIcon size={14} />}
          active={!filterStatus && filterPrintStatus === 'ALL' && filterHuid === 'ALL' && !startDate}
          onClick={() => {
            handleClearFilters()
          }}
        />
        <MetricCard
          title="Active in Stock"
          value={summaryData?.active ?? 0}
          icon={<CheckCircle2 size={14} color="#16a34a" />}
          active={filterStatus === 'IN_STOCK'}
          onClick={() => {
            setFilterStatus('IN_STOCK')
            setFilterPrintStatus('ALL')
            setFilterHuid('ALL')
          }}
        />
        <MetricCard
          title="BIS HUID Certified"
          value={huidStats.withHuid}
          badgeText={`${huidStats.complianceRate}%`}
          icon={<ShieldCheck size={14} color="hsl(var(--primary))" />}
          active={filterHuid === 'HAS'}
          onClick={() => {
            if (filterHuid === 'HAS') {
              setFilterHuid('ALL')
            } else {
              setFilterHuid('HAS')
              setFilterStatus('')
              setFilterPrintStatus('ALL')
            }
          }}
        />
        <MetricCard
          title="Pending HUID"
          value={huidStats.withoutHuid}
          icon={<AlertTriangle size={14} color="#eab308" />}
          active={filterHuid === 'NO'}
          onClick={() => {
            if (filterHuid === 'NO') {
              setFilterHuid('ALL')
            } else {
              setFilterHuid('NO')
              setFilterStatus('')
              setFilterPrintStatus('ALL')
            }
          }}
        />
        <MetricCard
          title="Untagged Stock"
          value={summaryData?.untagged ?? 0}
          icon={<PackageX size={14} color="#eab308" />}
          active={filterStatus === 'UNTAGGED'}
          onClick={() => {
            if (filterStatus === 'UNTAGGED') {
              setFilterStatus('')
            } else {
              setFilterStatus('UNTAGGED')
              setFilterPrintStatus('ALL')
              setFilterHuid('ALL')
            }
          }}
        />
        <MetricCard
          title="Printed"
          value={summaryData?.printed ?? 0}
          icon={<FileCheck2 size={14} color="#2563eb" />}
          active={filterPrintStatus === 'PRINTED'}
          onClick={() => {
            setFilterPrintStatus('PRINTED')
            setFilterStatus('')
            setFilterHuid('ALL')
          }}
        />
        <MetricCard
          title="Unprinted"
          value={summaryData?.unprinted ?? 0}
          icon={<FileQuestion size={14} color="#f97316" />}
          active={filterPrintStatus === 'UNPRINTED'}
          onClick={() => {
            setFilterPrintStatus('UNPRINTED')
            setFilterStatus('')
            setFilterHuid('ALL')
          }}
        />
        <MetricCard
          title="Sold"
          value={summaryData?.sold ?? 0}
          icon={<ShoppingBag size={14} color="#64748b" />}
          active={filterStatus === 'SOLD'}
          onClick={() => {
            setFilterStatus('SOLD')
            setFilterPrintStatus('ALL')
            setFilterHuid('ALL')
          }}
        />
        <MetricCard
          title="Generated Today"
          value={summaryData?.today ?? 0}
          icon={<Calendar size={14} color="#7c3aed" />}
          active={Boolean(startDate)}
          onClick={() => {
            const todayStr = new Date().toISOString().slice(0, 10)
            setStartDate(todayStr)
            setEndDate(todayStr)
          }}
        />
      </div>

      {/* Quick Filter Chips */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          Quick Views:
        </span>
        <button
          type="button"
          onClick={handleClearFilters}
          style={{
            padding: '3px 10px',
            borderRadius: 14,
            fontSize: 11.5,
            fontWeight: 600,
            cursor: 'pointer',
            border: !hasActiveFilters ? '1px solid hsl(var(--primary))' : '1px solid var(--color-border)',
            background: !hasActiveFilters ? 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)' : 'var(--color-card)',
            color: !hasActiveFilters ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
            transition: 'all 0.15s ease',
          }}
        >
          All Items ({totalTags})
        </button>
        <button
          type="button"
          onClick={() => {
            setFilterStatus('IN_STOCK')
            setFilterPrintStatus('ALL')
            setFilterHuid('ALL')
          }}
          style={{
            padding: '3px 10px',
            borderRadius: 14,
            fontSize: 11.5,
            fontWeight: 600,
            cursor: 'pointer',
            border: filterStatus === 'IN_STOCK' ? '1px solid hsl(142, 60%, 45%)' : '1px solid var(--color-border)',
            background: filterStatus === 'IN_STOCK' ? 'color-mix(in srgb, hsl(142, 60%, 45%) 14%, transparent)' : 'var(--color-card)',
            color: filterStatus === 'IN_STOCK' ? 'hsl(142, 70%, 42%)' : 'var(--color-muted-foreground)',
            transition: 'all 0.15s ease',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <CheckCircle2 size={12} /> In Stock
        </button>
        <button
          type="button"
          onClick={() => {
            setFilterHuid(filterHuid === 'HAS' ? 'ALL' : 'HAS')
          }}
          style={{
            padding: '3px 10px',
            borderRadius: 14,
            fontSize: 11.5,
            fontWeight: 600,
            cursor: 'pointer',
            border: filterHuid === 'HAS' ? '1px solid hsl(var(--primary))' : '1px solid var(--color-border)',
            background: filterHuid === 'HAS' ? 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)' : 'var(--color-card)',
            color: filterHuid === 'HAS' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
            transition: 'all 0.15s ease',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <ShieldCheck size={12} /> HUID Certified ({huidStats.withHuid})
        </button>
        <button
          type="button"
          onClick={() => {
            setFilterHuid(filterHuid === 'NO' ? 'ALL' : 'NO')
          }}
          style={{
            padding: '3px 10px',
            borderRadius: 14,
            fontSize: 11.5,
            fontWeight: 600,
            cursor: 'pointer',
            border: filterHuid === 'NO' ? '1px solid #eab308' : '1px solid var(--color-border)',
            background: filterHuid === 'NO' ? 'color-mix(in srgb, #eab308 14%, transparent)' : 'var(--color-card)',
            color: filterHuid === 'NO' ? '#ca8a04' : 'var(--color-muted-foreground)',
            transition: 'all 0.15s ease',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <AlertTriangle size={12} /> Pending HUID ({huidStats.withoutHuid})
        </button>
        <button
          type="button"
          onClick={() => {
            setFilterPrintStatus(filterPrintStatus === 'UNPRINTED' ? 'ALL' : 'UNPRINTED')
          }}
          style={{
            padding: '3px 10px',
            borderRadius: 14,
            fontSize: 11.5,
            fontWeight: 600,
            cursor: 'pointer',
            border: filterPrintStatus === 'UNPRINTED' ? '1px solid #f97316' : '1px solid var(--color-border)',
            background: filterPrintStatus === 'UNPRINTED' ? 'color-mix(in srgb, #f97316 14%, transparent)' : 'var(--color-card)',
            color: filterPrintStatus === 'UNPRINTED' ? '#ea580c' : 'var(--color-muted-foreground)',
            transition: 'all 0.15s ease',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <FileQuestion size={12} /> Labels Pending
        </button>
        <button
          type="button"
          onClick={() => {
            setFilterStatus(filterStatus === 'UNTAGGED' ? '' : 'UNTAGGED')
          }}
          style={{
            padding: '3px 10px',
            borderRadius: 14,
            fontSize: 11.5,
            fontWeight: 600,
            cursor: 'pointer',
            border: filterStatus === 'UNTAGGED' ? '1px solid #ca8a04' : '1px solid var(--color-border)',
            background: filterStatus === 'UNTAGGED' ? 'color-mix(in srgb, #eab308 14%, transparent)' : 'var(--color-card)',
            color: filterStatus === 'UNTAGGED' ? '#ca8a04' : 'var(--color-muted-foreground)',
            transition: 'all 0.15s ease',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <PackageX size={12} /> Untagged Inventory
        </button>
      </div>

      {/* Filter Bar */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 8,
          padding: '12px 16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', width: 420, maxWidth: '100%' }}>
            <Search
              size={14}
              style={{
                position: 'absolute',
                left: 11,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--color-muted-foreground)',
              }}
            />
            <input
              type="text"
              placeholder="Search by Tag Number, HUID, SKU, Item Code or Product..."
              value={query}
              onChange={e => setQuery(e.target.value)}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '8px 30px 8px 34px',
                fontSize: 13,
                border: '1px solid var(--color-border)',
                borderRadius: 6,
                outline: 'none',
                fontFamily: 'inherit',
                color: 'var(--color-foreground)',
                background: 'color-mix(in srgb, var(--color-card) 90%, black)',
              }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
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
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', fontWeight: 500 }}>
              {filterStatus === 'UNTAGGED'
                ? `${displayedTags.length} untagged item${displayedTags.length === 1 ? '' : 's'}`
                : `${displayedTags.length} tag${displayedTags.length === 1 ? '' : 's'} displayed`}
            </div>

            <button
              onClick={() => setShowFilters(!showFilters)}
              className="btn btn-secondary btn-sm"
              style={{
                display: 'flex',
                gap: 6,
                alignItems: 'center',
                background: showFilters ? 'hsl(var(--muted))' : 'var(--color-card)',
                borderColor: activeFilterCount > 0 ? 'hsl(var(--primary))' : 'var(--color-border)',
              }}
            >
              <SlidersHorizontal size={13} /> Filters
              {activeFilterCount > 0 && (
                <span
                  style={{
                    padding: '1px 5px',
                    borderRadius: 10,
                    background: 'hsl(var(--primary))',
                    color: 'hsl(var(--primary-foreground))',
                    fontSize: 10,
                    fontWeight: 700,
                  }}
                >
                  {activeFilterCount}
                </span>
              )}
              {showFilters ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
          </div>
        </div>

        {/* Advanced Filters Row */}
        {showFilters && (
          <div
            style={{
              display: 'flex',
              gap: 10,
              paddingTop: 12,
              borderTop: '1px solid var(--color-border)',
              flexWrap: 'wrap',
              alignItems: 'center',
            }}
          >
            <Select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
              <option value="">All Statuses</option>
              <option value="IN_STOCK">In Stock</option>
              <option value="UNTAGGED">Untagged Stock</option>
              <option value="SOLD">Sold</option>
              <option value="IN_TRANSIT">In Transit</option>
              <option value="REPAIR">Repair</option>
              <option value="CANCELLED">Cancelled</option>
            </Select>

            <Select value={filterPrintStatus} onChange={e => setFilterPrintStatus(e.target.value)}>
              <option value="ALL">All Print Status</option>
              <option value="PRINTED">Printed Labels</option>
              <option value="UNPRINTED">Unprinted Labels</option>
            </Select>

            <Select value={filterHuid} onChange={e => setFilterHuid(e.target.value)}>
              <option value="ALL">All HUID Status</option>
              <option value="HAS">BIS HUID Certified</option>
              <option value="NO">Pending HUID</option>
            </Select>

            <Select value={filterMetal} onChange={e => setFilterMetal(e.target.value)}>
              <option value="">All Metals</option>
              {METALS.map(m => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>

            <Select value={filterPurity} onChange={e => setFilterPurity(e.target.value)}>
              <option value="">All Purities</option>
              {PURITIES.map(p => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>

            <Select value={filterCategory} onChange={e => setFilterCategory(e.target.value)}>
              <option value="">All Categories</option>
              {CATEGORIES.map(c => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>

            {/* Date Range Inputs */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <input
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                style={{
                  padding: '5px 8px',
                  fontSize: 12,
                  border: '1px solid var(--color-border)',
                  borderRadius: 4,
                  background: 'var(--color-card)',
                  color: 'var(--color-foreground)',
                }}
              />
              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>to</span>
              <input
                type="date"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                style={{
                  padding: '5px 8px',
                  fontSize: 12,
                  border: '1px solid var(--color-border)',
                  borderRadius: 4,
                  background: 'var(--color-card)',
                  color: 'var(--color-foreground)',
                }}
              />
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'hsl(var(--primary))',
                  fontSize: 12,
                  fontWeight: 600,
                  padding: '4px 8px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <RotateCcw size={12} /> Reset All
              </button>
            )}
          </div>
        )}
      </div>

      {/* Tags Data Table */}
      {isLoading ? (
        <LoadingState />
      ) : isError ? (
        <ErrorState message="Unable to load tags. Please try again." onRetry={refetch} />
      ) : (
        <div
          data-testid="tags-table-region"
          style={{
            background: 'var(--color-card)',
            border: '1px solid var(--color-border)',
            borderRadius: 8,
            overflow: 'hidden',
            position: 'relative',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <StickyTableContainer
            maxHeight="none"
            scrollbarLabel="Tags table horizontal scrollbar"
            hideNativeScrollbar
            style={{ border: 'none', borderRadius: 0, background: 'transparent' }}
          >
            <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ ...TH, width: 34, textAlign: 'center' }}>
                    <input
                      type="checkbox"
                      checked={displayedTags.length > 0 && selectedTagIds.length === displayedTags.length}
                      onChange={handleSelectAll}
                      style={{ cursor: 'pointer' }}
                    />
                  </th>
                  <th style={TH}>Tag Number</th>
                  <th style={TH}>SKU / Item Code</th>
                  <th style={TH}>BIS HUID</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Gross</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Net</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Fine</th>
                  <th style={TH}>Metal & Purity</th>
                  <th style={TH}>Branch</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Price</th>
                  <th style={TH}>Status</th>
                  <th style={TH}>Print Status</th>
                  <th style={{ ...TH, textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {displayedTags.map(t => {
                  const isSelected = selectedTagIds.includes(t.id)
                  return (
                    <tr
                      key={t.id}
                      onClick={() => {
                        if (t.status === 'UNTAGGED') {
                          setPreselectedItemId(t.inventoryItemId || t.id)
                          setShowGenerateModal(true)
                        } else {
                          setInspectingTag(t)
                        }
                      }}
                      style={{
                        cursor: 'pointer',
                        background: isSelected ? 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)' : 'transparent',
                      }}
                      onMouseEnter={e => {
                        if (!isSelected) e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 4%, transparent)'
                      }}
                      onMouseLeave={e => {
                        if (!isSelected) e.currentTarget.style.background = 'transparent'
                      }}
                    >
                      <td style={{ ...TD, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleRow(t.id)}
                          style={{ cursor: 'pointer' }}
                        />
                      </td>
                      <td style={{ ...TD, fontWeight: 700, color: t.tagNumber ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)' }}>
                        {t.tagNumber || (
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: 4,
                              fontSize: 10.5,
                              fontWeight: 700,
                              background: 'color-mix(in srgb, #eab308 14%, transparent)',
                              color: '#ca8a04',
                              border: '1px solid color-mix(in srgb, #eab308 30%, transparent)',
                            }}
                          >
                            UNTAGGED
                          </span>
                        )}
                      </td>
                      <td style={TD}>
                        <div style={{ fontWeight: 600 }}>{t.sku || t.inventoryItem?.sku || '—'}</div>
                        {t.inventoryItem?.itemCode && (
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                            {t.inventoryItem.itemCode}
                          </div>
                        )}
                      </td>
                      <td style={{ ...TD, fontWeight: 600 }}>
                        {t.huid ? (
                          <span
                            style={{
                              fontFamily: 'monospace',
                              padding: '2px 7px',
                              borderRadius: 4,
                              background: 'color-mix(in srgb, hsl(var(--primary)) 14%, transparent)',
                              color: 'hsl(var(--primary))',
                              border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)',
                              fontWeight: 700,
                              fontSize: 11.5,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            <ShieldCheck size={11} /> {t.huid}
                          </span>
                        ) : t.status !== 'UNTAGGED' ? (
                          <button
                            type="button"
                            title="Assign or Generate HUID"
                            onClick={(e) => {
                              e.stopPropagation()
                              setHuidModalTag(t)
                            }}
                            className="btn btn-secondary btn-xs"
                            style={{
                              padding: '2px 7px',
                              fontSize: 11,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 3,
                              color: 'hsl(var(--warning, 45 95% 45%))',
                              border: '1px dashed color-mix(in srgb, hsl(var(--warning, 45 95% 45%)) 40%, transparent)',
                            }}
                          >
                            <Sparkles size={11} /> + HUID
                          </button>
                        ) : (
                          <span style={{ color: 'var(--color-muted-foreground)' }}>—</span>
                        )}
                      </td>
                      <td style={{ ...TD, textAlign: 'right', fontWeight: 600 }}>{fmtWt(t.grossWeight)}</td>
                      <td style={{ ...TD, textAlign: 'right' }}>{fmtWt(t.netWeight)}</td>
                      <td style={{ ...TD, textAlign: 'right' }}>{fmtWt(t.fineWeight)}</td>
                      <td style={{ ...TD, color: 'var(--color-muted-foreground)', fontSize: 12 }}>
                        {t.metal} {t.purity}
                      </td>
                      <td style={{ ...TD, color: 'var(--color-muted-foreground)', fontSize: 12 }}>
                        {t.branch}
                      </td>
                      <td style={{ ...TD, textAlign: 'right', fontWeight: 700, color: 'var(--color-foreground)' }}>
                        {fmt(t.price)}
                      </td>
                      <td style={TD}>
                        <span
                          style={{
                            padding: '2px 8px',
                            borderRadius: 4,
                            fontSize: 10.5,
                            fontWeight: 700,
                            ...(statusColors[t.status] || statusColors.IN_STOCK),
                          }}
                        >
                          {t.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td style={TD}>
                        {t.status === 'UNTAGGED' ? (
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: 4,
                              fontSize: 10.5,
                              fontWeight: 700,
                              background: 'color-mix(in srgb, #eab308 14%, transparent)',
                              color: '#ca8a04',
                              border: '1px solid color-mix(in srgb, #eab308 30%, transparent)',
                            }}
                          >
                            UNTAGGED
                          </span>
                        ) : t.isPrinted ? (
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: 4,
                              fontSize: 10.5,
                              fontWeight: 700,
                              background: 'color-mix(in srgb, hsl(142, 60%, 45%) 14%, transparent)',
                              color: 'hsl(142, 70%, 42%)',
                              border: '1px solid color-mix(in srgb, hsl(142, 60%, 45%) 30%, transparent)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 3,
                            }}
                          >
                            <Check size={11} /> PRINTED {t.printCount && t.printCount > 1 ? `(${t.printCount})` : ''}
                          </span>
                        ) : (
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: 4,
                              fontSize: 10.5,
                              fontWeight: 700,
                              background: 'color-mix(in srgb, #f97316 14%, transparent)',
                              color: '#ea580c',
                              border: '1px solid color-mix(in srgb, #f97316 30%, transparent)',
                            }}
                          >
                            UNPRINTED
                          </span>
                        )}
                      </td>
                      <td style={{ ...TD, textAlign: 'center' }} onClick={e => e.stopPropagation()}>
                        <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                          {t.status === 'UNTAGGED' ? (
                            <button
                              type="button"
                              title="Generate Tag"
                              onClick={() => {
                                setPreselectedItemId(t.inventoryItemId || t.id)
                                setShowGenerateModal(true)
                              }}
                              className="btn btn-primary btn-sm"
                              style={{
                                padding: '3px 8px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                fontSize: 12,
                                fontWeight: 600,
                              }}
                            >
                              <Plus size={13} /> Generate
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                title="Quick View Tag"
                                onClick={() => setInspectingTag(t)}
                                className="btn btn-secondary btn-sm"
                                style={{
                                  padding: '3px 7px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  fontSize: 12,
                                }}
                              >
                                <Eye size={13} />
                              </button>
                              <button
                                type="button"
                                title="Print Label"
                                onClick={() => setPrintingTag(t)}
                                className="btn btn-secondary btn-sm"
                                style={{
                                  padding: '3px 8px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                  fontSize: 12,
                                }}
                              >
                                <Printer size={13} /> Print
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
                {displayedTags.length === 0 && (
                  <tr>
                    <td colSpan={13} style={{ padding: '60px 0', textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 13 }}>
                      {loadedTags.length ? 'No tags match the active filter criteria.' : 'No tags found in this company or branch.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </StickyTableContainer>

          {/* Pagination Footer */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 16px',
              borderTop: '1px solid var(--color-border)',
              background: 'hsl(var(--muted))',
              fontSize: 12,
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <div style={{ color: 'var(--color-muted-foreground)' }}>
              Showing {displayedTags.length > 0 ? (page - 1) * limit + 1 : 0} to{' '}
              {Math.min(page * limit, totalTags)} of {totalTags} entries
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ color: 'var(--color-muted-foreground)' }}>Rows per page:</span>
                <select
                  value={limit}
                  onChange={e => {
                    setLimit(Number(e.target.value))
                    setPage(1)
                  }}
                  style={{
                    padding: '3px 6px',
                    borderRadius: 4,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-card)',
                    fontSize: 12,
                  }}
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>

              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  style={{
                    padding: '4px 8px',
                    borderRadius: 4,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-card)',
                    cursor: page <= 1 ? 'not-allowed' : 'pointer',
                    opacity: page <= 1 ? 0.5 : 1,
                    display: 'flex',
                    alignItems: 'center',
                  }}
                >
                  <ChevronLeft size={14} />
                </button>
                <span style={{ padding: '4px 8px', fontWeight: 600 }}>
                  Page {page} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  style={{
                    padding: '4px 8px',
                    borderRadius: 4,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-card)',
                    cursor: page >= totalPages ? 'not-allowed' : 'pointer',
                    opacity: page >= totalPages ? 0.5 : 1,
                    display: 'flex',
                    alignItems: 'center',
                  }}
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Batch Action Bar */}
      {selectedTagIds.length > 0 && (
        <div
          style={{
            position: 'fixed',
            bottom: 24,
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'hsl(var(--card))',
            border: '1.5px solid hsl(var(--primary))',
            borderRadius: 12,
            boxShadow: '0 12px 32px rgba(0,0,0,0.45)',
            padding: '10px 20px',
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            zIndex: 40,
            backdropFilter: 'blur(12px)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span
              style={{
                width: 24,
                height: 24,
                borderRadius: '50%',
                background: 'hsl(var(--primary))',
                color: 'hsl(var(--primary-foreground))',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 12,
                fontWeight: 800,
              }}
            >
              {selectedTagIds.length}
            </span>
            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)' }}>
              items selected
            </span>
          </div>

          <div style={{ height: 20, width: 1, background: 'var(--color-border)' }} />

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {filterStatus === 'UNTAGGED' ? (
              <button
                type="button"
                onClick={() => {
                  const selectedItemIds = displayedTags
                    .filter(t => selectedTagIds.includes(t.id))
                    .map(t => t.inventoryItemId || t.id)
                  setPreselectedItemIds(selectedItemIds)
                  setShowGenerateModal(true)
                }}
                className="btn btn-primary btn-sm"
                style={{ display: 'flex', gap: 6, alignItems: 'center', fontWeight: 600 }}
              >
                <Plus size={14} /> Generate Tags ({selectedTagIds.length})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  const selectedTags = displayedTags.filter(t => selectedTagIds.includes(t.id))
                  setPrintingBatchTags(selectedTags)
                }}
                className="btn btn-primary btn-sm"
                style={{ display: 'flex', gap: 6, alignItems: 'center', fontWeight: 600 }}
              >
                <Printer size={14} /> Print Selected ({selectedTagIds.length})
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                const selectedTags = displayedTags.filter(t => selectedTagIds.includes(t.id))
                handleExport(selectedTags)
              }}
              className="btn btn-secondary btn-sm"
              style={{ display: 'flex', gap: 6, alignItems: 'center' }}
            >
              <Download size={13} /> Export Selected
            </button>

            <button
              type="button"
              onClick={() => setSelectedTagIds([])}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: 'var(--color-muted-foreground)',
                fontSize: 12,
                padding: '4px 8px',
                display: 'flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <X size={13} /> Deselect All
            </button>
          </div>
        </div>
      )}

      {/* Quick View Tag Inspection Modal */}
      {inspectingTag && (
        <TagQuickViewModal
          tag={inspectingTag}
          onClose={() => setInspectingTag(null)}
          onPrint={() => {
            setPrintingTag(inspectingTag)
            setInspectingTag(null)
          }}
          onAssignHuid={() => {
            setHuidModalTag(inspectingTag)
            setInspectingTag(null)
          }}
          onViewAudit={() => {
            navigate(`/tags/${inspectingTag.id}`)
          }}
        />
      )}

      {/* Generate Tag Modal */}
      {showGenerateModal && (
        <GenerateTagModal
          preselectedItemId={preselectedItemId}
          preselectedItemIds={preselectedItemIds}
          onClose={() => {
            setShowGenerateModal(false)
            setPreselectedItemId(undefined)
            setPreselectedItemIds(undefined)
          }}
          onSuccess={newTags => {
            setShowGenerateModal(false)
            setPreselectedItemId(undefined)
            setPreselectedItemIds(undefined)
            refetch()
            refetchSummary()
            if (newTags.length === 1) {
              setPrintingTag(newTags[0]!)
            } else if (newTags.length > 1) {
              setPrintingBatchTags(newTags)
            }
          }}
        />
      )}

      {/* Single Print Modal */}
      {printingTag && (
        <PrintTagModal
          tagId={printingTag.id}
          preloadedTag={{
            id: printingTag.id,
            tagNumber: printingTag.tagNumber,
            huid: printingTag.huid,
            category: printingTag.category,
            metal: printingTag.metal,
            purity: printingTag.purity,
            grossWeight: printingTag.grossWeight,
            netWeight: printingTag.netWeight,
            fineWeight: printingTag.fineWeight,
            price: printingTag.price,
            branch: printingTag.branch,
            status: printingTag.status,
            isPrinted: Boolean(printingTag.isPrinted),
            itemCode: printingTag.inventoryItem?.itemCode || null,
            sku: printingTag.sku || printingTag.inventoryItem?.sku || null,
            barcode: printingTag.inventoryItem?.barcode || printingTag.tagNumber,
            productName: printingTag.inventoryItem?.product?.name || printingTag.category,
            qrPayload: JSON.stringify({
              tagNumber: printingTag.tagNumber,
              huid: printingTag.huid,
              price: printingTag.price,
            }),
            createdAt: printingTag.createdAt,
          }}
          onClose={() => {
            setPrintingTag(null)
            refetch()
            refetchSummary()
          }}
        />
      )}

      {/* Batch Print Modal */}
      {printingBatchTags && (
        <PrintTagModal
          tagIds={printingBatchTags.map(t => t.id)}
          preloadedTags={printingBatchTags.map(t => ({
            id: t.id,
            tagNumber: t.tagNumber,
            huid: t.huid,
            category: t.category,
            metal: t.metal,
            purity: t.purity,
            grossWeight: t.grossWeight,
            netWeight: t.netWeight,
            fineWeight: t.fineWeight,
            price: t.price,
            branch: t.branch,
            status: t.status,
            isPrinted: Boolean(t.isPrinted),
            itemCode: t.inventoryItem?.itemCode || null,
            sku: t.sku || t.inventoryItem?.sku || null,
            barcode: t.inventoryItem?.barcode || t.tagNumber,
            productName: t.inventoryItem?.product?.name || t.category,
            qrPayload: JSON.stringify({
              tagNumber: t.tagNumber,
              huid: t.huid,
              price: t.price,
            }),
            createdAt: t.createdAt,
          }))}
          onClose={() => {
            setPrintingBatchTags(null)
            setSelectedTagIds([])
            refetch()
            refetchSummary()
          }}
        />
      )}

      {/* Barcode & QR Scanner Modal */}
      {showScannerModal && (
        <BarcodeScannerModal
          availableTags={loadedTags}
          submitLabel="Lookup"
          onClose={() => setShowScannerModal(false)}
          onScan={(scannedCode) => {
            setShowScannerModal(false)
            const cleanCode = scannedCode.trim()
            setQuery(cleanCode)
            setPage(1)
          }}
        />
      )}

      {/* Assign / Generate HUID Modal */}
      {huidModalTag && (
        <AssignHuidModal
          isOpen={Boolean(huidModalTag)}
          tag={huidModalTag}
          onClose={() => setHuidModalTag(null)}
          onSuccess={() => {
            setHuidModalTag(null)
            refetch()
            refetchSummary()
          }}
        />
      )}
    </div>
  )
}

interface MetricCardProps {
  title: string
  value: number
  icon: React.ReactNode
  active?: boolean
  badgeText?: string
  onClick: () => void
}

function MetricCard({ title, value, icon, active, badgeText, onClick }: MetricCardProps) {
  return (
    <div
      onClick={onClick}
      style={{
        background: active
          ? 'color-mix(in srgb, hsl(var(--primary)) 12%, var(--color-card))'
          : 'var(--color-card)',
        border: active ? '1.5px solid hsl(var(--primary))' : '1px solid var(--color-border)',
        borderRadius: 8,
        padding: '12px 14px',
        cursor: 'pointer',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        transition: 'all 0.15s ease',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
        <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>{title}</span>
        {icon}
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 18, fontWeight: 800, color: 'var(--color-foreground)' }}>
          {value.toLocaleString()}
        </span>
        {badgeText && (
          <span
            style={{
              fontSize: 9.5,
              fontWeight: 700,
              padding: '1px 5px',
              borderRadius: 3,
              background: 'color-mix(in srgb, hsl(var(--primary)) 20%, transparent)',
              color: 'hsl(var(--primary))',
            }}
          >
            {badgeText}
          </span>
        )}
      </div>
    </div>
  )
}

function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      style={{
        padding: '6px 28px 6px 10px',
        fontSize: 12,
        border: '1px solid var(--color-border)',
        borderRadius: 4,
        outline: 'none',
        background: 'var(--color-card)',
        color: 'var(--color-foreground)',
        cursor: 'pointer',
        appearance: 'none',
        backgroundImage: `url("data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22%2394a3b8%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E")`,
        backgroundRepeat: 'no-repeat',
        backgroundPosition: 'right 8px top 50%',
        backgroundSize: '9px auto',
        ...props.style,
      }}
      onFocus={e => (e.target.style.borderColor = 'hsl(var(--primary))')}
      onBlur={e => (e.target.style.borderColor = 'var(--color-border)')}
    >
      {props.children}
    </select>
  )
}

interface TagQuickViewModalProps {
  tag: TagItem
  onClose: () => void
  onPrint: () => void
  onAssignHuid: () => void
  onViewAudit: () => void
}

function TagQuickViewModal({ tag, onClose, onPrint, onAssignHuid, onViewAudit }: TagQuickViewModalProps) {
  const fmt = (n: number) => '₹' + n.toLocaleString('en-IN')
  const fmtWt = (n: number) => n.toFixed(3) + 'g'

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 50,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0, 0, 0, 0.72)',
        backdropFilter: 'blur(4px)',
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 12,
          boxShadow: '0 20px 48px rgba(0,0,0,0.5)',
          maxWidth: 580,
          width: '100%',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--color-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                Physical Tag & Label Inspection
              </h2>
              {tag.huid ? (
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 700,
                    padding: '1px 6px',
                    borderRadius: 4,
                    background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)',
                    color: 'hsl(var(--primary))',
                    border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 3,
                  }}
                >
                  <ShieldCheck size={11} /> BIS HUID
                </span>
              ) : (
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 700,
                    padding: '1px 6px',
                    borderRadius: 4,
                    background: 'color-mix(in srgb, #eab308 14%, transparent)',
                    color: '#ca8a04',
                    border: '1px solid color-mix(in srgb, #eab308 30%, transparent)',
                  }}
                >
                  No HUID
                </span>
              )}
            </div>
            <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
              Sequential barcode barbell tag rendering and BIS hallmarking specs
            </p>
          </div>
          <button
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

        {/* Modal Body */}
        <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Simulated Physical Barbell Jewellery Tag (Standard 50x25mm Butterfly Tag) */}
          <div
            style={{
              background: '#ffffff',
              color: '#0f172a',
              borderRadius: 8,
              border: '1px solid #cbd5e1',
              padding: '16px 20px',
              boxShadow: '0 4px 16px rgba(0,0,0,0.12)',
              position: 'relative',
              userSelect: 'none',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'stretch', justifyContent: 'space-between', gap: 14 }}>
              {/* Left Wing (Brand, Branch, Metals, Weights) */}
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.04em', color: '#b45309' }}>
                    JEWELOS FINE JEWELS
                  </div>
                  <div style={{ fontSize: 10, color: '#64748b', fontWeight: 600 }}>{tag.branch}</div>
                </div>

                <div style={{ margin: '8px 0' }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                    {tag.metal} {tag.purity}
                  </div>
                  <div style={{ fontSize: 10.5, color: '#475569' }}>{tag.category}</div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2px 6px', fontSize: 10 }}>
                  <div><span style={{ color: '#64748b' }}>Gross:</span> <strong>{fmtWt(tag.grossWeight)}</strong></div>
                  <div><span style={{ color: '#64748b' }}>Net:</span> <strong>{fmtWt(tag.netWeight)}</strong></div>
                  <div><span style={{ color: '#64748b' }}>Fine:</span> <strong>{fmtWt(tag.fineWeight)}</strong></div>
                  <div><span style={{ color: '#64748b' }}>SKU:</span> {tag.sku || tag.inventoryItem?.sku || '—'}</div>
                </div>
              </div>

              {/* Barbell Center Cord Indicator */}
              <div
                style={{
                  width: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderLeft: '1px dashed #cbd5e1',
                  borderRight: '1px dashed #cbd5e1',
                }}
              >
                <div style={{ width: 4, height: 28, background: '#e2e8f0', borderRadius: 2 }} />
              </div>

              {/* Right Wing (Barcode, HUID Hallmark, Price) */}
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', alignItems: 'flex-end', textAlign: 'right' }}>
                {/* 1D Barcode Simulation */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                  <div style={{ display: 'flex', gap: 1.5, height: 24, alignItems: 'center' }}>
                    {[2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2, 3, 1, 1, 2, 1, 3, 2, 1].map((w, idx) => (
                      <div key={idx} style={{ width: w, height: '100%', background: '#0f172a' }} />
                    ))}
                  </div>
                  <div style={{ fontFamily: 'monospace', fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', marginTop: 2 }}>
                    {tag.tagNumber}
                  </div>
                </div>

                {/* BIS Hallmark & HUID */}
                <div
                  style={{
                    background: '#fef3c7',
                    border: '1px solid #fde047',
                    borderRadius: 4,
                    padding: '3px 8px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    margin: '6px 0',
                  }}
                >
                  <span style={{ fontSize: 9.5, fontWeight: 800, color: '#92400e' }}>BIS</span>
                  <div style={{ width: 1, height: 12, background: '#f59e0b' }} />
                  <span style={{ fontFamily: 'monospace', fontSize: 11, fontWeight: 800, color: '#b45309', letterSpacing: '0.06em' }}>
                    {tag.huid || 'NO HUID'}
                  </span>
                </div>

                {/* Price */}
                <div>
                  <div style={{ fontSize: 9.5, color: '#64748b' }}>MRP (Incl. GST)</div>
                  <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>{fmt(tag.price)}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Tag Specifications Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, 1fr)',
              gap: 10,
              fontSize: 12,
              background: 'hsl(var(--muted))',
              padding: 14,
              borderRadius: 8,
              border: '1px solid var(--color-border)',
            }}
          >
            <div>
              <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>Tag Allocation:</span>
              <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{tag.tagNumber}</span>
            </div>
            <div>
              <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>BIS Hallmark Unique ID:</span>
              <span style={{ fontWeight: 700, color: tag.huid ? 'hsl(var(--primary))' : '#ca8a04', fontFamily: 'monospace' }}>
                {tag.huid ? tag.huid : 'Pending Hallmark Certificate'}
              </span>
            </div>
            <div>
              <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>Inventory Item Code:</span>
              <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{tag.inventoryItem?.itemCode || '—'}</span>
            </div>
            <div>
              <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>Print Registry Status:</span>
              <span style={{ fontWeight: 600, color: tag.isPrinted ? 'hsl(142, 70%, 42%)' : '#ea580c' }}>
                {tag.isPrinted ? `Printed (${tag.printCount || 1}x)` : 'Unprinted'}
              </span>
            </div>
          </div>
        </div>

        {/* Modal Actions */}
        <div
          style={{
            padding: '14px 20px',
            borderTop: '1px solid var(--color-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'hsl(var(--muted))',
          }}
        >
          <button
            type="button"
            onClick={onViewAudit}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
          >
            <ExternalLink size={13} /> Full Audit Ledger
          </button>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {!tag.huid && (
              <button
                type="button"
                onClick={onAssignHuid}
                className="btn btn-secondary btn-sm"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  color: 'hsl(var(--warning, 45 95% 45%))',
                }}
              >
                <Sparkles size={13} /> Assign HUID
              </button>
            )}
            <button
              type="button"
              onClick={onPrint}
              className="btn btn-primary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600 }}
            >
              <Printer size={13} /> Print Barbell Label
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
