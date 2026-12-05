import { useState, useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Scale,
  Award,
  FlaskConical,
  Plus,
  Search,
  Filter,
  Printer,
  Calendar,
  Layers,
  ArrowRight,
  ExternalLink,
  RotateCcw,
  SlidersHorizontal,
  X,
  FileCheck2,
  Trash2,
  Edit2,
  Clock,
  Sparkles,
  Link2,
} from 'lucide-react'
import {
  qcApi,
  type HallmarkLog,
  type PurityAssay,
  type WeighingScale,
  type ScaleCalibration,
  type QcSummary,
  type HallmarkStatus,
  type AssayResult,
  MOCK_QC_SUMMARY,
  MOCK_HALLMARK_LOGS,
  MOCK_PURITY_ASSAYS,
  MOCK_WEIGHING_SCALES,
  MOCK_CALIBRATIONS,
} from '@/api/qcApi'
import { tagApi, type TagItem } from '@/api/tagApi'
import { StickyTableContainer } from '@/components/ui/StickyTableContainer'

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmt = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN')
const fmtWeight = (n: number, decimals = 3) => Number(n).toFixed(decimals) + 'g'

const COMPACT_SEARCH_STYLE: React.CSSProperties = {
  width: '100%', height: 32, padding: '5px 8px 5px 29px', borderRadius: 6,
  border: '1px solid var(--color-border)', background: 'var(--color-card)',
  color: 'var(--color-foreground)', fontSize: 12, boxSizing: 'border-box',
}
const COMPACT_SELECT_STYLE: React.CSSProperties = {
  height: 32, padding: '5px 8px', borderRadius: 6,
  border: '1px solid var(--color-border)', background: 'var(--color-card)',
  color: 'var(--color-foreground)', fontSize: 12, cursor: 'pointer',
}
const COMPACT_ICON_STYLE: React.CSSProperties = {
  position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)',
  color: 'var(--color-muted-foreground)', pointerEvents: 'none',
}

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
  position: 'sticky',
  top: 0,
  zIndex: 2,
}

const TD: React.CSSProperties = {
  padding: '10px 14px',
  fontSize: 13,
  color: 'var(--color-foreground)',
  borderBottom: '1px solid var(--color-border)',
  verticalAlign: 'middle',
  whiteSpace: 'nowrap',
}

export type QcTab = 'hallmarking' | 'assay' | 'calibration'

export function QualityControl() {
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = (searchParams.get('tab') as QcTab) || 'hallmarking'

  const setTab = (tab: QcTab) => {
    setSearchParams(tab === 'hallmarking' ? {} : { tab })
  }

  // Summary Metrics
  const [summary, setSummary] = useState<QcSummary>(MOCK_QC_SUMMARY)

  useEffect(() => {
    qcApi.getSummary().then(setSummary).catch(() => setSummary(MOCK_QC_SUMMARY))
  }, [])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, width: '100%', minWidth: 0, paddingBottom: 24 }}>
      {/* Page Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={24} style={{ color: 'hsl(var(--primary))' }} />
            <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
              Quality Control (QC)
            </h1>
          </div>
          <p style={{ fontSize: 13, color: 'var(--color-muted-foreground)', margin: '4px 0 0' }}>
            Bureau of Indian Standards (BIS) hallmarking & HUID logs, purity assays, and precision scale calibrations.
          </p>
        </div>
      </div>

      {/* KPI Cards Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(var(--primary))' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
            BIS Hallmarked Stock
          </div>
          <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(var(--primary))', marginTop: 4 }}>
            {summary.totalHallmarked}
          </div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
            6-char HUID verified & laser marked
          </div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(45, 95%, 45%)' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
            Pending AHC Submission
          </div>
          <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(45, 95%, 45%)', marginTop: 4 }}>
            {summary.pendingHallmarking}
          </div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
            In transit or awaiting laser hallmark
          </div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(var(--success, 142 70% 45%))' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
            Purity Assay Pass Rate
          </div>
          <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(var(--success, 142 70% 45%))', marginTop: 4 }}>
            {summary.assayPassRate}%
          </div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
            {summary.totalAssays} total tests (XRF & Fire Assay)
          </div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(217, 65%, 50%)' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
            Weighing Scales Status
          </div>
          <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(217, 65%, 50%)', marginTop: 4 }}>
            {summary.activeScales} Active
          </div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
            Active Weighing Scales in service
          </div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: summary.overdueCalibrations > 0 ? '3px solid hsl(var(--destructive))' : '3px solid hsl(var(--success, 142 70% 45%))' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
            Overdue Calibration Count
          </div>
          <div style={{ fontSize: 20, fontWeight: 800, color: summary.overdueCalibrations > 0 ? 'hsl(var(--destructive))' : 'hsl(var(--success, 142 70% 45%))', marginTop: 4 }}>
            {summary.overdueCalibrations}
          </div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
            {summary.overdueCalibrations > 0 ? `⚠️ ${summary.overdueCalibrations} calibration overdue` : 'All scales verified within tolerance'}
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div style={{ display: 'flex', gap: 0, borderBottom: '1px solid var(--color-border)', overflowX: 'auto' }}>
        <button
          data-testid="tab-hallmarking"
          onClick={() => setTab('hallmarking')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '10px 16px',
            fontSize: 13,
            fontWeight: activeTab === 'hallmarking' ? 700 : 500,
            color: activeTab === 'hallmarking' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
            background: 'none',
            border: 'none',
            borderBottom: `2px solid ${activeTab === 'hallmarking' ? 'hsl(var(--primary))' : 'transparent'}`,
            cursor: 'pointer',
            fontFamily: 'inherit',
            marginBottom: -1,
            whiteSpace: 'nowrap',
          }}
        >
          <Award size={15} /> Hallmarking / HUID Logs
        </button>

        <button
          data-testid="tab-assay"
          onClick={() => setTab('assay')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '10px 16px',
            fontSize: 13,
            fontWeight: activeTab === 'assay' ? 700 : 500,
            color: activeTab === 'assay' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
            background: 'none',
            border: 'none',
            borderBottom: `2px solid ${activeTab === 'assay' ? 'hsl(var(--primary))' : 'transparent'}`,
            cursor: 'pointer',
            fontFamily: 'inherit',
            marginBottom: -1,
            whiteSpace: 'nowrap',
          }}
        >
          <FlaskConical size={15} /> Purity Assay Testing
        </button>

        <button
          data-testid="tab-calibration"
          onClick={() => setTab('calibration')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '10px 16px',
            fontSize: 13,
            fontWeight: activeTab === 'calibration' ? 700 : 500,
            color: activeTab === 'calibration' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
            background: 'none',
            border: 'none',
            borderBottom: `2px solid ${activeTab === 'calibration' ? 'hsl(var(--primary))' : 'transparent'}`,
            cursor: 'pointer',
            fontFamily: 'inherit',
            marginBottom: -1,
            whiteSpace: 'nowrap',
          }}
        >
          <Scale size={15} /> Weight Calibration Checks
        </button>
      </div>

      {/* Tab Content Router */}
      {activeTab === 'hallmarking' && <HallmarkingSection onRefreshSummary={() => qcApi.getSummary().then(setSummary)} />}
      {activeTab === 'assay' && <PurityAssaySection onRefreshSummary={() => qcApi.getSummary().then(setSummary)} />}
      {activeTab === 'calibration' && <CalibrationSection onRefreshSummary={() => qcApi.getSummary().then(setSummary)} />}
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// SUBSECTION 1: HALLMARKING & HUID LOGS
// ═══════════════════════════════════════════════════════════════════════════════

function HallmarkingSection({ onRefreshSummary }: { onRefreshSummary: () => void }) {
  const [hallmarks, setHallmarks] = useState<HallmarkLog[]>(MOCK_HALLMARK_LOGS)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<HallmarkLog | null>(null)
  const [loading, setLoading] = useState(false)

  const loadData = async () => {
    setLoading(true)
    try {
      const res = await qcApi.listHallmarks({ search, status: statusFilter })
      if (res && Array.isArray(res.items)) {
        setHallmarks(res.items)
      }
    } catch {
      // Gracefully handle network offline or test environments
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [search, statusFilter])

  const filtered = useMemo(() => {
    return hallmarks.filter((h) => {
      const matchesStatus = statusFilter === 'ALL' || h.status === statusFilter
      const q = search.toLowerCase().trim()
      const matchesSearch =
        !q ||
        h.huid.toLowerCase().includes(q) ||
        (h.tagNumber && h.tagNumber.toLowerCase().includes(q)) ||
        h.itemName.toLowerCase().includes(q) ||
        h.ahcCenter.toLowerCase().includes(q)
      return matchesStatus && matchesSearch
    })
  }, [hallmarks, search, statusFilter])

  const handleSaveHallmark = async (entry: Partial<HallmarkLog>) => {
    if (editingItem) {
      await qcApi.updateHallmark(editingItem.id, entry)
      setEditingItem(null)
    } else {
      await qcApi.createHallmark(entry)
    }
    setIsModalOpen(false)
    loadData()
    onRefreshSummary()
  }

  const handleDelete = async (id: string) => {
    if (window.confirm('Are you sure you want to delete this hallmarking log?')) {
      await qcApi.deleteHallmark(id)
      loadData()
      onRefreshSummary()
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, width: '100%', minWidth: 0 }}>
      {/* Top Controls */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flex: 1, minWidth: 240, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 180 }}>
            <Search size={12} style={COMPACT_ICON_STYLE} />
            <input
              data-testid="hallmark-search-input"
              type="text"
              placeholder="Search by HUID, tag number, product, or AHC center..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={COMPACT_SEARCH_STYLE}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <Filter size={12} style={{ color: 'var(--color-muted-foreground)' }} />
            <select
              data-testid="hallmark-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={COMPACT_SELECT_STYLE}
            >
              <option value="ALL">All Statuses</option>
              <option value="PENDING">Pending Submission</option>
              <option value="SUBMITTED">Submitted to AHC</option>
              <option value="HALLMARKED">Hallmarked (Active)</option>
              <option value="REJECTED">Rejected by AHC</option>
            </select>
          </div>
        </div>

        <button
          data-testid="add-hallmark-btn"
          onClick={() => {
            setEditingItem(null)
            setIsModalOpen(true)
          }}
          className="btn btn-primary btn-sm"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, padding: '0 16px' }}
        >
          <Plus size={15} /> New Hallmark / HUID Log
        </button>
      </div>

      {/* Hallmark Table */}
      <StickyTableContainer
        maxHeight="calc(100vh - 280px)"
        stickyScrollbarHeight={18}
        showStickyScrollbar={true}
        scrollbarLabel="Hallmarking and HUID logs horizontal scrollbar"
      >
        <table className="qc-table" style={{ width: '100%', minWidth: 1220, borderCollapse: 'separate', borderSpacing: 0, textAlign: 'left' }}>
          <thead>
            <tr>
              <th style={TH}>HUID Number</th>
              <th style={TH}>Tag Number</th>
              <th style={TH}>Item Description</th>
              <th style={TH}>Category</th>
              <th style={TH}>Purity / Metal</th>
              <th style={{ ...TH, textAlign: 'right' }}>Gross / Net Wt</th>
              <th style={TH}>AHC Centre</th>
              <th style={TH}>Hallmark Date</th>
              <th style={TH}>Status</th>
              <th style={TH}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={10} style={{ padding: 40, textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 13 }}>
                  No hallmarking records found matching your filters.
                </td>
              </tr>
            ) : (
              filtered.map((item) => (
                <tr
                  key={item.id}
                  data-testid={`hallmark-row-${item.huid}`}
                  style={{ borderBottom: '1px solid var(--color-border)', transition: 'background 0.15s' }}
                >
                  <td style={{ ...TD, fontWeight: 700, fontFamily: 'monospace' }}>
                    <span
                      style={{
                        padding: '3px 8px',
                        borderRadius: 4,
                        background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)',
                        color: 'hsl(var(--primary))',
                        border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)',
                      }}
                    >
                      {item.huid}
                    </span>
                  </td>

                  <td style={{ ...TD, fontFamily: 'monospace', color: 'var(--color-muted-foreground)', fontSize: 12 }}>
                    {item.tagNumber || '—'}
                  </td>

                  <td style={{ ...TD, fontWeight: 600 }}>{item.itemName}</td>

                  <td style={{ ...TD, color: 'var(--color-muted-foreground)', fontSize: 12 }}>{item.category}</td>

                  <td style={TD}>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: 4,
                        fontSize: 11,
                        fontWeight: 700,
                        background: 'color-mix(in srgb, hsl(45, 95%, 45%) 15%, transparent)',
                        color: 'hsl(45, 95%, 45%)',
                      }}
                    >
                      {item.purity}
                    </span>
                  </td>

                  <td style={{ ...TD, textAlign: 'right', fontWeight: 600 }}>
                    <div>{fmtWeight(item.grossWeight)}</div>
                    <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Net: {fmtWeight(item.netWeight)}</div>
                  </td>

                  <td style={{ ...TD, fontSize: 12, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {item.ahcCenter}
                  </td>

                  <td style={{ ...TD, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    {item.hallmarkDate || item.submissionDate}
                  </td>

                  <td style={TD}>
                    <span
                      style={{
                        padding: '3px 8px',
                        borderRadius: 10,
                        fontSize: 10.5,
                        fontWeight: 700,
                        background:
                          item.status === 'HALLMARKED'
                            ? 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 15%, transparent)'
                            : item.status === 'SUBMITTED'
                            ? 'color-mix(in srgb, hsl(217, 65%, 50%) 15%, transparent)'
                            : item.status === 'PENDING'
                            ? 'color-mix(in srgb, hsl(45, 95%, 45%) 15%, transparent)'
                            : 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)',
                        color:
                          item.status === 'HALLMARKED'
                            ? 'hsl(var(--success, 142 70% 45%))'
                            : item.status === 'SUBMITTED'
                            ? 'hsl(217, 65%, 50%)'
                            : item.status === 'PENDING'
                            ? 'hsl(45, 95%, 45%)'
                            : 'hsl(var(--destructive))',
                      }}
                    >
                      {item.status}
                    </span>
                  </td>

                  <td style={TD}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        onClick={() => {
                          setEditingItem(item)
                          setIsModalOpen(true)
                        }}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '4px 8px', height: 28 }}
                        title="Edit / Update Hallmark"
                      >
                        <Edit2 size={13} />
                      </button>
                      <button
                        onClick={() => handleDelete(item.id)}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '4px 8px', height: 28, color: 'hsl(var(--destructive))' }}
                        title="Delete Record"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </StickyTableContainer>

      {/* Hallmark Modal */}
      {isModalOpen && (
        <HallmarkModal
          isOpen={isModalOpen}
          initialData={editingItem}
          onClose={() => {
            setIsModalOpen(false)
            setEditingItem(null)
          }}
          onSave={handleSaveHallmark}
        />
      )}
    </div>
  )
}

function HallmarkModal({
  isOpen,
  initialData,
  onClose,
  onSave,
}: {
  isOpen: boolean
  initialData: HallmarkLog | null
  onClose: () => void
  onSave: (data: Partial<HallmarkLog>) => void
}) {
  const [huid, setHuid] = useState(initialData?.huid || '')
  const [tagNumber, setTagNumber] = useState(initialData?.tagNumber || '')
  const [itemName, setItemName] = useState(initialData?.itemName || '')
  const [category, setCategory] = useState(initialData?.category || 'RING')
  const [metal, setMetal] = useState(initialData?.metal || 'GOLD')
  const [purity, setPurity] = useState(initialData?.purity || '22K (916)')
  const [grossWeight, setGrossWeight] = useState(String(initialData?.grossWeight || ''))
  const [netWeight, setNetWeight] = useState(String(initialData?.netWeight || ''))
  const [ahcCenter, setAhcCenter] = useState(initialData?.ahcCenter || 'National Assaying & Hallmarking Centre, Zaveri Bazaar')
  const [status, setStatus] = useState<HallmarkStatus>(initialData?.status || 'HALLMARKED')
  const [certificateNumber, setCertificateNumber] = useState(initialData?.certificateNumber || '')
  const [notes, setNotes] = useState(initialData?.notes || '')
  const [error, setError] = useState<string | null>(null)
  const [linkedTag, setLinkedTag] = useState<TagItem | null>(null)
  const [isSearchingTag, setIsSearchingTag] = useState(false)
  const [availableTags, setAvailableTags] = useState<TagItem[]>([])
  const [isGeneratingHuid, setIsGeneratingHuid] = useState(false)

  // Load existing inventory tags for selection
  useEffect(() => {
    let isMounted = true
    tagApi.getTags({ limit: 100 }).then((res) => {
      if (isMounted) {
        setAvailableTags(res.items.filter((t) => t.status !== 'UNTAGGED'))
      }
    }).catch(() => {})
    return () => { isMounted = false }
  }, [])

  const applyTag = (tag: TagItem) => {
    setTagNumber(tag.tagNumber)
    setLinkedTag(tag)
    if (tag.inventoryItem?.name) {
      setItemName(tag.inventoryItem.name)
    } else {
      setItemName(`${tag.purity || ''} ${tag.metal || ''} ${tag.category || ''}`.trim())
    }

    // Category mapping
    const cat = (tag.category || '').toUpperCase()
    if (cat.includes('RING')) setCategory('RING')
    else if (cat.includes('BANGLE')) setCategory('BANGLE')
    else if (cat.includes('NECKLACE')) setCategory('NECKLACE')
    else if (cat.includes('CHAIN')) setCategory('CHAIN')
    else if (cat.includes('EARRING')) setCategory('EARRINGS')
    else if (cat.includes('COIN')) setCategory('COIN')
    else if (cat.includes('BAR')) setCategory('BAR')
    else setCategory('OTHER')

    // Metal mapping
    const met = (tag.metal || '').toUpperCase()
    if (met.includes('SILVER')) setMetal('SILVER')
    else if (met.includes('PLATINUM')) setMetal('PLATINUM')
    else setMetal('GOLD')

    // Purity mapping
    const pur = (tag.purity || '').toUpperCase()
    if (pur.includes('24') || pur.includes('999')) setPurity('24K (999)')
    else if (pur.includes('22') || pur.includes('916')) setPurity('22K (916)')
    else if (pur.includes('18') || pur.includes('750')) setPurity('18K (750)')
    else if (pur.includes('14') || pur.includes('585')) setPurity('14K (585)')
    else if (pur.includes('925')) setPurity('925 Silver')
    else setPurity('22K (916)')

    if (tag.grossWeight) setGrossWeight(String(tag.grossWeight))
    if (tag.netWeight || tag.grossWeight) setNetWeight(String(tag.netWeight || tag.grossWeight))

    // HUID automatically fetched from Inventory
    if (tag.huid && tag.huid.trim()) {
      setHuid(tag.huid.trim().toUpperCase())
    } else {
      setHuid('')
    }
  }

  const handleAutoFillTag = async (searchOverride?: string) => {
    const q = (searchOverride !== undefined ? searchOverride : tagNumber).trim()
    if (!q) return
    setIsSearchingTag(true)
    try {
      const res = await tagApi.getTags({ search: q })
      const match = res.items.find(
        (t) => t.tagNumber.toLowerCase() === q.toLowerCase()
      ) || res.items[0]
      if (match) {
        applyTag(match)
      }
    } catch {
      // Gracefully continue
    } finally {
      setIsSearchingTag(false)
    }
  }

  const handleQuickGenerateHuid = async () => {
    if (!linkedTag) return
    setIsGeneratingHuid(true)
    setError(null)
    try {
      const updatedTag = await tagApi.assignHuid(linkedTag.id, {
        mode: 'GENERATE_INTERNAL',
      })
      applyTag(updatedTag)
      setAvailableTags((prev) =>
        prev.map((t) => (t.id === updatedTag.id ? updatedTag : t))
      )
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to generate HUID.'
      setError(msg)
    } finally {
      setIsGeneratingHuid(false)
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const cleanHuid = huid.trim().toUpperCase()

    // Business Rule: Item cannot become Hallmarked (Active) without an assigned BIS HUID
    if (status === 'HALLMARKED') {
      if (!cleanHuid || cleanHuid === '' || cleanHuid === 'NOTGEN') {
        setError('Item cannot become Hallmarked (Active) without an assigned BIS HUID. Generate or assign a HUID in the Tag & HUID module first.')
        return
      }
    }

    if (cleanHuid && cleanHuid !== 'NOTGEN') {
      if (cleanHuid.length !== 6 || !/^[A-Z0-9]{6}$/.test(cleanHuid)) {
        setError('HUID must be exactly 6 alphanumeric characters (e.g. AB12CD).')
        return
      }
    }

    if (!itemName.trim()) {
      setError('Item description is required.')
      return
    }
    const gw = parseFloat(grossWeight)
    const nw = parseFloat(netWeight)
    if (isNaN(gw) || gw <= 0 || isNaN(nw) || nw <= 0) {
      setError('Gross and net weight must be positive numbers.')
      return
    }

    onSave({
      huid: cleanHuid || undefined,
      tagNumber: tagNumber.trim() || null,
      tagId: linkedTag?.id || null,
      itemName: itemName.trim(),
      category,
      metal,
      purity,
      grossWeight: gw,
      netWeight: nw,
      ahcCenter: ahcCenter.trim(),
      status,
      certificateNumber: certificateNumber.trim() || null,
      notes: notes.trim() || null,
    })
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}>
      <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 10, width: '100%', maxWidth: 560, maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 40px rgba(0,0,0,0.3)' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
            {initialData ? 'Edit Hallmarking / HUID Log' : 'New BIS Hallmark / HUID Log'}
          </h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer', fontSize: 18 }}>✕</button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {error && (
            <div style={{ padding: '8px 12px', borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)', color: 'hsl(var(--destructive))', fontSize: 12 }}>
              {error}
            </div>
          )}

          {/* 1. Inventory Tag Number Selection */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <label style={{ fontSize: 12, fontWeight: 600, margin: 0 }}>
                Inventory Tag Number <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
              </label>
              {tagNumber.trim() && (
                <button
                  type="button"
                  onClick={() => handleAutoFillTag()}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'hsl(var(--primary))',
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 3,
                    padding: 0,
                  }}
                  title="Auto-fill jewellery specifications from inventory tag"
                >
                  <Sparkles size={11} /> {isSearchingTag ? 'Searching...' : 'Auto-fill from Tag'}
                </button>
              )}
            </div>

            {/* Select existing inventory tag dropdown */}
            <select
              data-testid="modal-tag-selector"
              value={tagNumber}
              onChange={(e) => {
                const val = e.target.value
                setTagNumber(val)
                if (val) {
                  const found = availableTags.find((t) => t.tagNumber === val)
                  if (found) applyTag(found)
                  else handleAutoFillTag(val)
                } else {
                  setLinkedTag(null)
                  setHuid('')
                }
              }}
              style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box', marginBottom: 6 }}
            >
              <option value="">-- Select an Existing Inventory Tag --</option>
              {availableTags.map((t) => (
                <option key={t.id} value={t.tagNumber}>
                  {t.tagNumber} — {t.inventoryItem?.name || t.category} ({t.purity} {t.metal}, {t.grossWeight}g) {t.huid ? `[HUID: ${t.huid}]` : '[No HUID]'}
                </option>
              ))}
            </select>

            {/* Direct input for manual scan or specific tag search */}
            <input
              data-testid="modal-tag-input"
              type="text"
              placeholder="Or search / scan tag number (e.g. TAG-2026-0811)"
              value={tagNumber}
              onChange={(e) => setTagNumber(e.target.value)}
              onBlur={() => {
                if (tagNumber.trim() && (!linkedTag || linkedTag.tagNumber !== tagNumber.trim())) {
                  handleAutoFillTag()
                }
              }}
              style={{ width: '100%', height: 36, padding: '7px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 12.5, boxSizing: 'border-box' }}
            />
          </div>

          {linkedTag && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 12px', borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 12%, transparent)', border: '1px solid color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 30%, transparent)', fontSize: 12 }}>
              <span style={{ color: 'hsl(var(--success, 142 70% 45%))', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={13} /> Linked to Tag: <strong>{linkedTag.tagNumber}</strong> ({linkedTag.metal} {linkedTag.category}, Gross: {linkedTag.grossWeight}g)
              </span>
              <button
                type="button"
                onClick={() => {
                  setLinkedTag(null)
                  setTagNumber('')
                  setHuid('')
                }}
                style={{ background: 'none', border: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer', fontSize: 11 }}
              >
                Clear Link
              </button>
            </div>
          )}

          {/* 2. HUID Number (Automatically fetched from Inventory) */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <label style={{ fontSize: 12, fontWeight: 600, margin: 0 }}>
                BIS HUID Number <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>(Fetched from Inventory)</span>
              </label>
              {linkedTag && (!huid || huid.trim() === '') && (
                <button
                  type="button"
                  disabled={isGeneratingHuid}
                  onClick={handleQuickGenerateHuid}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'hsl(var(--primary))',
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 3,
                    padding: 0,
                  }}
                >
                  <Sparkles size={11} /> {isGeneratingHuid ? 'Generating...' : 'Generate HUID'}
                </button>
              )}
            </div>

            {linkedTag && (!huid || huid.trim() === '') ? (
              <div
                data-testid="huid-not-generated-badge"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 12px',
                  borderRadius: 6,
                  background: 'color-mix(in srgb, hsl(var(--warning, 45 95% 45%)) 12%, transparent)',
                  border: '1px solid color-mix(in srgb, hsl(var(--warning, 45 95% 45%)) 30%, transparent)',
                  color: 'hsl(var(--warning, 45 95% 45%))',
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <AlertTriangle size={15} /> HUID Not Generated
                </span>
                <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--color-muted-foreground)' }}>
                  Tag has no HUID in Inventory
                </span>
              </div>
            ) : (
              <div>
                <input
                  data-testid="modal-huid-input"
                  type="text"
                  readOnly={Boolean(linkedTag)}
                  maxLength={6}
                  placeholder={linkedTag ? 'HUID Not Generated' : 'e.g. AB12CD'}
                  value={huid}
                  onChange={(e) => setHuid(e.target.value.toUpperCase())}
                  style={{
                    width: '100%',
                    height: 38,
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: linkedTag ? 'var(--color-muted, #f8fafc)' : 'var(--color-card)',
                    color: 'var(--color-foreground)',
                    fontSize: 14,
                    fontFamily: 'monospace',
                    fontWeight: 700,
                    boxSizing: 'border-box',
                  }}
                />
                {huid && linkedTag && (
                  <div style={{ fontSize: 11, color: 'hsl(var(--success, 142 70% 45%))', fontWeight: 600, marginTop: 3 }}>
                    ✓ BIS HUID fetched from Inventory Tag: {linkedTag.tagNumber}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 3. Item Description / Name (Auto-fill, read-only when tag linked) */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <label style={{ fontSize: 12, fontWeight: 600, margin: 0 }}>
                Item Description / Name <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
              </label>
              {linkedTag && (
                <span style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>
                  (Auto-filled from Inventory Master)
                </span>
              )}
            </div>
            <input
              data-testid="modal-item-name"
              type="text"
              required
              readOnly={Boolean(linkedTag)}
              placeholder="e.g. 22K Traditional Gold Temple Bangle"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              style={{
                width: '100%',
                height: 38,
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: linkedTag ? 'var(--color-muted, #f8fafc)' : 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 13,
                boxSizing: 'border-box',
              }}
            />
          </div>

          {/* 4-6. Category, Metal, Purity (Auto-fill) */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Category</label>
              <select
                value={category}
                disabled={Boolean(linkedTag)}
                onChange={(e) => setCategory(e.target.value)}
                style={{
                  width: '100%',
                  height: 38,
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: linkedTag ? 'var(--color-muted, #f8fafc)' : 'var(--color-card)',
                  color: 'var(--color-foreground)',
                  fontSize: 13,
                  boxSizing: 'border-box',
                }}
              >
                <option value="RING">Ring</option>
                <option value="BANGLE">Bangle</option>
                <option value="NECKLACE">Necklace</option>
                <option value="CHAIN">Chain</option>
                <option value="EARRINGS">Earrings</option>
                <option value="COIN">Bullion Coin</option>
                <option value="BAR">Bullion Bar</option>
                <option value="OTHER">Other</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Metal</label>
              <select
                value={metal}
                disabled={Boolean(linkedTag)}
                onChange={(e) => setMetal(e.target.value)}
                style={{
                  width: '100%',
                  height: 38,
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: linkedTag ? 'var(--color-muted, #f8fafc)' : 'var(--color-card)',
                  color: 'var(--color-foreground)',
                  fontSize: 13,
                  boxSizing: 'border-box',
                }}
              >
                <option value="GOLD">Gold</option>
                <option value="SILVER">Silver</option>
                <option value="PLATINUM">Platinum</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Purity</label>
              <select
                value={purity}
                disabled={Boolean(linkedTag)}
                onChange={(e) => setPurity(e.target.value)}
                style={{
                  width: '100%',
                  height: 38,
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: linkedTag ? 'var(--color-muted, #f8fafc)' : 'var(--color-card)',
                  color: 'var(--color-foreground)',
                  fontSize: 13,
                  boxSizing: 'border-box',
                }}
              >
                <option value="22K (916)">22K (916)</option>
                <option value="18K (750)">18K (750)</option>
                <option value="24K (999)">24K (999)</option>
                <option value="14K (585)">14K (585)</option>
                <option value="925 Silver">925 Silver</option>
              </select>
            </div>
          </div>

          {/* 7-8. Gross & Net Weight (Auto-fill) */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Gross Weight (g) <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
              </label>
              <input
                data-testid="modal-gross-weight"
                type="number"
                step="0.001"
                min="0.001"
                required
                readOnly={Boolean(linkedTag)}
                placeholder="0.000g"
                value={grossWeight}
                onChange={(e) => setGrossWeight(e.target.value)}
                style={{
                  width: '100%',
                  height: 38,
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: linkedTag ? 'var(--color-muted, #f8fafc)' : 'var(--color-card)',
                  color: 'var(--color-foreground)',
                  fontSize: 13,
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Net Weight (g) <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
              </label>
              <input
                data-testid="modal-net-weight"
                type="number"
                step="0.001"
                min="0.001"
                required
                readOnly={Boolean(linkedTag)}
                placeholder="0.000g"
                value={netWeight}
                onChange={(e) => setNetWeight(e.target.value)}
                style={{
                  width: '100%',
                  height: 38,
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: linkedTag ? 'var(--color-muted, #f8fafc)' : 'var(--color-card)',
                  color: 'var(--color-foreground)',
                  fontSize: 13,
                  boxSizing: 'border-box',
                }}
              />
            </div>
          </div>

          {/* 9. AHC Centre Selection */}
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              BIS Assaying & Hallmarking Centre (AHC) <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
            </label>
            <select
              data-testid="modal-ahc-select"
              value={ahcCenter}
              onChange={(e) => setAhcCenter(e.target.value)}
              style={{
                width: '100%',
                height: 38,
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 13,
                boxSizing: 'border-box',
              }}
            >
              <option value="National Assaying & Hallmarking Centre, Zaveri Bazaar">
                National Assaying & Hallmarking Centre, Zaveri Bazaar, Mumbai (AHC-MH-001)
              </option>
              <option value="BIS Central Hallmarking Centre, New Delhi">
                BIS Central Hallmarking Centre, New Delhi (AHC-DL-002)
              </option>
              <option value="Gold Bullion Assaying & Laser Centre, Ahmedabad">
                Gold Bullion Assaying & Laser Centre, Ahmedabad (AHC-GJ-003)
              </option>
              <option value="Southern Gold Refineries & Hallmarking Lab, Bangalore">
                Southern Gold Refineries & Hallmarking Lab, Bangalore (AHC-KA-004)
              </option>
              <option value="Chennai Jewellery Assaying & Hallmarking Centre">
                Chennai Jewellery Assaying & Hallmarking Centre (AHC-TN-005)
              </option>
              <option value="Precious Metals Hallmarking Lab, Bandra">
                Precious Metals Hallmarking Lab, Bandra, Mumbai (AHC-MH-012)
              </option>
            </select>
          </div>

          {/* 10-11. Status & Certificate No. */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as HallmarkStatus)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              >
                <option value="PENDING">Pending Submission</option>
                <option value="SUBMITTED">Submitted to AHC</option>
                <option value="HALLMARKED">Hallmarked (Active)</option>
                <option value="REJECTED">Rejected by AHC</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Certificate No.</label>
              <input
                type="text"
                placeholder="e.g. BIS-HUID-991204"
                value={certificateNumber}
                onChange={(e) => setCertificateNumber(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>
          </div>

          {/* 12. Notes / Remarks */}
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Notes / Remarks</label>
            <textarea
              rows={2}
              placeholder="Laser engraving details, loupe verification..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              style={{ width: '100%', padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
            <button type="button" onClick={onClose} className="btn btn-secondary btn-sm" style={{ height: 38, padding: '0 16px' }}>
              Cancel
            </button>
            <button data-testid="modal-save-hallmark-btn" type="submit" className="btn btn-primary btn-sm" style={{ height: 38, padding: '0 20px' }}>
              {initialData ? 'Update Record' : 'Save Hallmark Log'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// SUBSECTION 2: PURITY ASSAY TESTING
// ═══════════════════════════════════════════════════════════════════════════════

function PurityAssaySection({ onRefreshSummary }: { onRefreshSummary: () => void }) {
  const [assays, setAssays] = useState<PurityAssay[]>(MOCK_PURITY_ASSAYS)
  const [search, setSearch] = useState('')
  const [resultFilter, setResultFilter] = useState('ALL')
  const [itemTypeFilter, setItemTypeFilter] = useState('ALL')
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingAssay, setEditingAssay] = useState<PurityAssay | null>(null)
  const [reAssayItem, setReAssayItem] = useState<PurityAssay | null>(null)

  const loadData = async () => {
    try {
      const res = await qcApi.listAssays({ search, result: resultFilter, itemType: itemTypeFilter })
      setAssays(res.items)
    } catch {}
  }

  useEffect(() => {
    loadData()
  }, [search, resultFilter, itemTypeFilter])

  const filtered = useMemo(() => {
    return assays.filter((a) => {
      const matchesResult = resultFilter === 'ALL' || a.result === resultFilter
      const matchesType = itemTypeFilter === 'ALL' || a.itemType === itemTypeFilter
      const q = search.toLowerCase().trim()
      const matchesSearch =
        !q ||
        a.assayNumber.toLowerCase().includes(q) ||
        (a.itemRef && a.itemRef.toLowerCase().includes(q)) ||
        a.description.toLowerCase().includes(q) ||
        a.assayerName.toLowerCase().includes(q)
      return matchesResult && matchesType && matchesSearch
    })
  }, [assays, search, resultFilter, itemTypeFilter])

  const handleSaveAssay = async (data: Partial<PurityAssay>) => {
    if (editingAssay) {
      await qcApi.updateAssay(editingAssay.id, data)
      setEditingAssay(null)
    } else {
      await qcApi.createAssay(data)
      setReAssayItem(null)
    }
    setIsModalOpen(false)
    loadData()
    onRefreshSummary()
  }

  const handleDelete = async (id: string) => {
    if (window.confirm('Delete this purity assay record?')) {
      await qcApi.deleteAssay(id)
      loadData()
      onRefreshSummary()
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, width: '100%', minWidth: 0 }}>
      {/* Top Controls */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flex: 1, minWidth: 240, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 180 }}>
            <Search size={12} style={COMPACT_ICON_STYLE} />
            <input
              data-testid="assay-search-input"
              type="text"
              placeholder="Search by assay number, description, item ref, or assayer..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={COMPACT_SEARCH_STYLE}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <Filter size={12} style={{ color: 'var(--color-muted-foreground)' }} />
            <select
              data-testid="assay-result-filter"
              value={resultFilter}
              onChange={(e) => setResultFilter(e.target.value)}
              style={COMPACT_SELECT_STYLE}
            >
              <option value="ALL">All Results</option>
              <option value="PASS">Passed Assays</option>
              <option value="FAIL">Failed Assays</option>
              <option value="RECHECK">Recheck Required</option>
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <Filter size={12} style={{ color: 'var(--color-muted-foreground)' }} />
            <select
              aria-label="Filter assays by item type"
              value={itemTypeFilter}
              onChange={(e) => setItemTypeFilter(e.target.value)}
              style={COMPACT_SELECT_STYLE}
            >
              <option value="ALL">All Item Types</option>
              <option value="FINISHED_JEWELLERY">Finished Jewellery</option>
              <option value="BULLION_BAR">Bullion Kilobars</option>
              <option value="GRAIN_RAW">Casting Grain / Raw</option>
              <option value="OLD_GOLD">Old Gold Exchange</option>
              <option value="SCRAP_MELT">Scrap Melt</option>
            </select>
          </div>
        </div>

        <button
          data-testid="add-assay-btn"
          onClick={() => {
            setEditingAssay(null)
            setReAssayItem(null)
            setIsModalOpen(true)
          }}
          className="btn btn-primary btn-sm"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, padding: '0 16px' }}
        >
          <Plus size={15} /> Record Purity Assay Test
        </button>
      </div>

      {/* Assay Table */}
      <StickyTableContainer
        maxHeight="calc(100vh - 280px)"
        stickyScrollbarHeight={18}
        showStickyScrollbar={true}
        scrollbarLabel="Purity assay testing horizontal scrollbar"
      >
        <table className="qc-table" style={{ width: '100%', minWidth: 1300, borderCollapse: 'separate', borderSpacing: 0, textAlign: 'left' }}>
          <thead>
            <tr>
              <th style={TH}>Assay Number</th>
              <th style={TH}>Item Description</th>
              <th style={TH}>Type</th>
              <th style={TH}>Expected</th>
              <th style={TH}>Tested Purity</th>
              <th style={TH}>Variance</th>
              <th style={{ ...TH, textAlign: 'right' }}>Weights & Fine Content</th>
              <th style={TH}>Assayer / Method</th>
              <th style={TH}>Test Date</th>
              <th style={TH}>Result</th>
              <th style={TH}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={11} style={{ padding: 40, textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 13 }}>
                  No assay testing records found.
                </td>
              </tr>
            ) : (
              filtered.map((item) => (
                <tr
                  key={item.id}
                  data-testid={`assay-row-${item.assayNumber}`}
                  style={{ borderBottom: '1px solid var(--color-border)', transition: 'background 0.15s' }}
                >
                  <td style={{ ...TD, fontWeight: 700, fontFamily: 'monospace', color: 'hsl(var(--primary))' }}>
                    {item.assayNumber}
                  </td>

                  <td style={{ ...TD, fontWeight: 600 }}>
                    <div>{item.description}</div>
                    {item.itemRef && <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Ref: {item.itemRef}</div>}
                  </td>

                  <td style={{ ...TD, fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                    {item.itemType.replace(/_/g, ' ')}
                  </td>

                  <td style={{ ...TD, fontWeight: 600 }}>{item.expectedPurity}%</td>

                  <td style={{ ...TD, fontWeight: 700 }}>
                    {item.testedPurity}%
                  </td>

                  <td style={TD}>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        color:
                          item.purityVariance >= 0
                            ? 'hsl(var(--success, 142 70% 45%))'
                            : Math.abs(item.purityVariance) <= 0.2
                            ? 'hsl(45, 95%, 45%)'
                            : 'hsl(var(--destructive))',
                      }}
                    >
                      {item.purityVariance >= 0 ? `+${item.purityVariance}%` : `${item.purityVariance}%`}
                    </span>
                  </td>

                  <td style={{ ...TD, textAlign: 'right' }}>
                    <div style={{ fontWeight: 600 }}>Net: {fmtWeight(item.netWeight)}</div>
                    <div style={{ fontSize: 11, color: 'hsl(var(--primary))' }}>Fine: {fmtWeight(item.fineWeight)}</div>
                  </td>

                  <td style={TD}>
                    <div style={{ fontSize: 12, fontWeight: 600 }}>{item.assayerName}</div>
                    <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>{item.testingMethod.replace(/_/g, ' ')}</div>
                  </td>

                  <td style={{ ...TD, fontSize: 12, color: 'var(--color-muted-foreground)' }}>{item.testDate}</td>

                  <td style={TD}>
                    <span
                      style={{
                        padding: '3px 8px',
                        borderRadius: 10,
                        fontSize: 10.5,
                        fontWeight: 700,
                        background:
                          item.result === 'PASS'
                            ? 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 15%, transparent)'
                            : item.result === 'RECHECK'
                            ? 'color-mix(in srgb, hsl(45, 95%, 45%) 15%, transparent)'
                            : 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)',
                        color:
                          item.result === 'PASS'
                            ? 'hsl(var(--success, 142 70% 45%))'
                            : item.result === 'RECHECK'
                            ? 'hsl(45, 95%, 45%)'
                            : 'hsl(var(--destructive))',
                      }}
                    >
                      {item.result}
                    </span>
                  </td>

                  <td style={TD}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        onClick={() => {
                          setEditingAssay(item)
                          setReAssayItem(null)
                          setIsModalOpen(true)
                        }}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '4px 8px', height: 28 }}
                        title="Edit Assay Record"
                      >
                        <Edit2 size={13} />
                      </button>
                      <button
                        onClick={() => {
                          setReAssayItem(item)
                          setEditingAssay(null)
                          setIsModalOpen(true)
                        }}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '4px 8px', height: 28 }}
                        title="Record Re-Assay / Re-Test"
                      >
                        <RotateCcw size={13} />
                      </button>
                      <button
                        onClick={() => handleDelete(item.id)}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '4px 8px', height: 28, color: 'hsl(var(--destructive))' }}
                        title="Delete Record"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </StickyTableContainer>

      {/* Assay Modal */}
      {isModalOpen && (
        <AssayModal
          isOpen={isModalOpen}
          initialData={editingAssay || reAssayItem}
          isEditMode={Boolean(editingAssay)}
          isReAssayMode={Boolean(reAssayItem)}
          onClose={() => {
            setIsModalOpen(false)
            setEditingAssay(null)
            setReAssayItem(null)
          }}
          onSave={handleSaveAssay}
        />
      )}
    </div>
  )
}

function AssayModal({
  isOpen,
  initialData,
  isEditMode = false,
  isReAssayMode = false,
  onClose,
  onSave,
}: {
  isOpen: boolean
  initialData?: PurityAssay | null
  isEditMode?: boolean
  isReAssayMode?: boolean
  onClose: () => void
  onSave: (data: Partial<PurityAssay>) => void
}) {
  const [description, setDescription] = useState(initialData?.description || '')
  const [itemType, setItemType] = useState<any>(initialData?.itemType || 'FINISHED_JEWELLERY')
  const [itemRef, setItemRef] = useState(initialData?.itemRef || '')
  const [metal, setMetal] = useState(initialData?.metal || 'GOLD')
  const [expectedPurity, setExpectedPurity] = useState(String(initialData?.expectedPurity || '91.60'))
  const [testedPurity, setTestedPurity] = useState(String(initialData?.testedPurity || '91.60'))
  const [grossWeight, setGrossWeight] = useState(String(initialData?.grossWeight || '10.000'))
  const [netWeight, setNetWeight] = useState(String(initialData?.netWeight || '10.000'))
  const [assayerName, setAssayerName] = useState(initialData?.assayerName || 'Sunil Rao (Senior Assayer)')
  const [testingMethod, setTestingMethod] = useState<any>(initialData?.testingMethod || 'XRF_SPECTROMETRY')
  const [result, setResult] = useState<AssayResult>(initialData?.result || 'PASS')
  const [rejectionReason, setRejectionReason] = useState(initialData?.rejectionReason || '')
  const [certificateNumber, setCertificateNumber] = useState(initialData?.certificateNumber || '')
  const [notes, setNotes] = useState(initialData?.notes || '')
  const [error, setError] = useState<string | null>(null)
  const [isAutoFilling, setIsAutoFilling] = useState(false)
  const [autoFillMsg, setAutoFillMsg] = useState<string | null>(null)

  const handleAutoFillItemRef = async () => {
    const q = itemRef.trim()
    if (!q) return
    setIsAutoFilling(true)
    setAutoFillMsg(null)
    try {
      const res = await tagApi.getTags({ search: q })
      const match = res.items.find(
        (t) => t.tagNumber.toLowerCase() === q.toLowerCase() || t.sku?.toLowerCase() === q.toLowerCase()
      ) || res.items[0]

      if (match) {
        if (match.inventoryItem?.name) {
          setDescription(match.inventoryItem.name)
        } else {
          setDescription(`${match.purity || ''} ${match.metal || ''} ${match.category || ''}`.trim())
        }
        const met = (match.metal || '').toUpperCase()
        if (met.includes('SILVER')) setMetal('SILVER')
        else if (met.includes('PLATINUM')) setMetal('PLATINUM')
        else setMetal('GOLD')

        const pur = (match.purity || '').toUpperCase()
        let exp = '91.60'
        if (pur.includes('24') || pur.includes('999')) exp = '99.90'
        else if (pur.includes('22') || pur.includes('916')) exp = '91.60'
        else if (pur.includes('18') || pur.includes('750')) exp = '75.00'
        else if (pur.includes('14') || pur.includes('585')) exp = '58.50'
        else if (pur.includes('925')) exp = '92.50'
        setExpectedPurity(exp)
        setTestedPurity(exp)
        if (match.grossWeight) setGrossWeight(String(match.grossWeight))
        if (match.netWeight || match.grossWeight) setNetWeight(String(match.netWeight || match.grossWeight))
        setAutoFillMsg(`✓ Auto-filled specs from Tag ${match.tagNumber}`)
      } else {
        setAutoFillMsg('No matching tag found.')
      }
    } catch {
      setAutoFillMsg('Could not fetch tag.')
    } finally {
      setIsAutoFilling(false)
    }
  }

  // Real-time calculations
  const expVal = parseFloat(expectedPurity) || 0
  const tstVal = parseFloat(testedPurity) || 0
  const netVal = parseFloat(netWeight) || 0
  const computedVariance = Math.round((tstVal - expVal) * 1000) / 1000
  const computedFineWeight = Math.round(((netVal * tstVal) / 100) * 1000) / 1000

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!description.trim()) {
      setError('Item description is required.')
      return
    }
    if (tstVal <= 0 || tstVal > 100) {
      setError('Tested purity must be between 1% and 100%.')
      return
    }
    if (netVal <= 0) {
      setError('Net weight must be greater than zero.')
      return
    }

    onSave({
      description: description.trim(),
      itemType,
      itemRef: itemRef.trim() || null,
      metal,
      expectedPurity: expVal,
      testedPurity: tstVal,
      grossWeight: parseFloat(grossWeight) || netVal,
      netWeight: netVal,
      assayerName: assayerName.trim(),
      testingMethod,
      result,
      rejectionReason: rejectionReason.trim() || null,
      certificateNumber: certificateNumber.trim() || null,
      notes: notes.trim() || null,
      reAssayedFromId: isReAssayMode ? initialData?.id || null : (isEditMode ? (initialData?.reAssayedFromId || null) : null),
    })
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}>
      <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 10, width: '100%', maxWidth: 540, maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 40px rgba(0,0,0,0.3)' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
            {isEditMode
              ? `Edit Purity Assay — ${initialData?.assayNumber}`
              : isReAssayMode
              ? `Record Re-Assay (Re-Test of ${initialData?.assayNumber})`
              : 'Record Purity Assay Test'}
          </h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer', fontSize: 18 }}>✕</button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {error && (
            <div style={{ padding: '8px 12px', borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)', color: 'hsl(var(--destructive))', fontSize: 12 }}>
              {error}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Item Type</label>
              <select
                value={itemType}
                onChange={(e) => setItemType(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              >
                <option value="FINISHED_JEWELLERY">Finished Jewellery</option>
                <option value="BULLION_BAR">Bullion Kilobar</option>
                <option value="GRAIN_RAW">Casting Grain / Raw</option>
                <option value="OLD_GOLD">Old Gold Exchange</option>
                <option value="SCRAP_MELT">Scrap Melt</option>
                <option value="REPAIR_JOB">Repair Job</option>
              </select>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <label style={{ fontSize: 12, fontWeight: 600, margin: 0 }}>Reference / Bar #</label>
                {itemRef.trim() && (
                  <button
                    type="button"
                    onClick={handleAutoFillItemRef}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'hsl(var(--primary))',
                      fontSize: 11,
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 3,
                      padding: 0,
                    }}
                    title="Auto-fill jewellery specifications from inventory"
                  >
                    <Sparkles size={11} /> {isAutoFilling ? 'Filling...' : 'Auto-fill'}
                  </button>
                )}
              </div>
              <input
                type="text"
                placeholder="e.g. BAR-STC-9921, TAG-2026-0811"
                value={itemRef}
                onChange={(e) => {
                  setItemRef(e.target.value)
                  setAutoFillMsg(null)
                }}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>
          </div>

          {autoFillMsg && (
            <div style={{ padding: '4px 10px', borderRadius: 5, background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)', color: 'hsl(var(--primary))', fontSize: 11.5, fontWeight: 600 }}>
              {autoFillMsg}
            </div>
          )}

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Item Description <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
            </label>
            <input
              data-testid="modal-assay-desc"
              type="text"
              required
              placeholder="e.g. 24K Fine Bullion Bar Inward Assay"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Expected Purity (%)</label>
              <input
                data-testid="modal-expected-purity"
                type="number"
                step="0.01"
                min="1"
                max="100"
                required
                value={expectedPurity}
                onChange={(e) => setExpectedPurity(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Tested Purity (%) <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
              </label>
              <input
                data-testid="modal-tested-purity"
                type="number"
                step="0.01"
                min="1"
                max="100"
                required
                value={testedPurity}
                onChange={(e) => setTestedPurity(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box', fontWeight: 700 }}
              />
            </div>
          </div>

          {/* Variance & Fine Content Live Pill */}
          <div style={{ padding: '8px 12px', background: 'hsl(var(--muted))', borderRadius: 6, display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
            <span>
              Purity Variance:{' '}
              <strong style={{ color: computedVariance >= 0 ? 'hsl(var(--success, 142 70% 45%))' : 'hsl(var(--destructive))' }}>
                {computedVariance >= 0 ? `+${computedVariance}%` : `${computedVariance}%`}
              </strong>
            </span>
            <span>
              Calculated Fine Content: <strong>{fmtWeight(computedFineWeight)}</strong>
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Gross Weight (g)</label>
              <input
                type="number"
                step="0.001"
                min="0.001"
                value={grossWeight}
                onChange={(e) => setGrossWeight(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Net Weight (g) <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
              </label>
              <input
                type="number"
                step="0.001"
                min="0.001"
                required
                value={netWeight}
                onChange={(e) => setNetWeight(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Assayer / Inspector</label>
              <input
                type="text"
                required
                value={assayerName}
                onChange={(e) => setAssayerName(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Testing Method</label>
              <select
                value={testingMethod}
                onChange={(e) => setTestingMethod(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              >
                <option value="XRF_SPECTROMETRY">XRF Spectrometry</option>
                <option value="FIRE_ASSAY">Fire Assay (Cupellation)</option>
                <option value="ACID_TOUCHSTONE">Acid & Touchstone</option>
                <option value="ULTRASONIC">Ultrasonic Density</option>
                <option value="SPECIFIC_GRAVITY">Specific Gravity Balance</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Result</label>
              <select
                value={result}
                onChange={(e) => setResult(e.target.value as AssayResult)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box', fontWeight: 600 }}
              >
                <option value="PASS">Pass (Within Tolerance)</option>
                <option value="FAIL">Fail (Under-Karat / Impure)</option>
                <option value="RECHECK">Recheck Required</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Certificate / Report #</label>
              <input
                type="text"
                placeholder="e.g. NABL-MET-99120"
                value={certificateNumber}
                onChange={(e) => setCertificateNumber(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>
          </div>

          {result !== 'PASS' && (
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'hsl(var(--destructive))' }}>
                Rejection / Recheck Reason
              </label>
              <input
                type="text"
                placeholder="Reason for failure or recheck..."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>
          )}

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Notes</label>
            <textarea
              rows={2}
              placeholder="Multi-point readings, spectrometer calibration notes..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              style={{ width: '100%', padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
            <button type="button" onClick={onClose} className="btn btn-secondary btn-sm" style={{ height: 38, padding: '0 16px' }}>
              Cancel
            </button>
            <button data-testid="modal-save-assay-btn" type="submit" className="btn btn-primary btn-sm" style={{ height: 38, padding: '0 20px' }}>
              {isEditMode ? 'Update Assay' : isReAssayMode ? 'Record Re-Assay' : 'Record Assay'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// SUBSECTION 3: WEIGHT CALIBRATION CHECKS
// ═══════════════════════════════════════════════════════════════════════════════

function CalibrationSection({ onRefreshSummary }: { onRefreshSummary: () => void }) {
  const [scales, setScales] = useState<WeighingScale[]>(MOCK_WEIGHING_SCALES)
  const [calibrations, setCalibrations] = useState<ScaleCalibration[]>(MOCK_CALIBRATIONS)
  const [scaleSearch, setScaleSearch] = useState('')
  const [scaleStatusFilter, setScaleStatusFilter] = useState('ALL')
  const [calibrationSearch, setCalibrationSearch] = useState('')
  const [calibrationResultFilter, setCalibrationResultFilter] = useState('ALL')
  const [isScaleModalOpen, setIsScaleModalOpen] = useState(false)
  const [editingScale, setEditingScale] = useState<WeighingScale | null>(null)
  const [isCalibrateModalOpen, setIsCalibrateModalOpen] = useState(false)
  const [selectedScaleId, setSelectedScaleId] = useState<string>('')

  const loadData = async () => {
    try {
      const [scaleList, calList] = await Promise.all([
        qcApi.listScales(),
        qcApi.listCalibrations(),
      ])
      setScales(scaleList)
      setCalibrations(calList)
    } catch {}
  }

  useEffect(() => {
    loadData()
  }, [])

  const visibleScales = useMemo(() => {
    const query = scaleSearch.trim().toLowerCase()
    return scales.filter((scale) => {
      const matchesStatus = scaleStatusFilter === 'ALL' || scale.status === scaleStatusFilter
      const matchesSearch = !query || [scale.scaleNumber, scale.makeModel, scale.serialNumber, scale.location]
        .some((value) => value.toLowerCase().includes(query))
      return matchesStatus && matchesSearch
    })
  }, [scales, scaleSearch, scaleStatusFilter])

  const visibleCalibrations = useMemo(() => {
    const query = calibrationSearch.trim().toLowerCase()
    return calibrations.filter((calibration) => {
      const matchesResult = calibrationResultFilter === 'ALL' || calibration.result === calibrationResultFilter
      const matchesSearch = !query || [calibration.calibrationNumber, calibration.scaleNumber, calibration.inspectorName, calibration.certificateNumber ?? '']
        .some((value) => value.toLowerCase().includes(query))
      return matchesResult && matchesSearch
    })
  }, [calibrations, calibrationSearch, calibrationResultFilter])

  const handleSaveScale = async (scale: Partial<WeighingScale>) => {
    if (editingScale) {
      await qcApi.updateScale(editingScale.id, scale)
      setEditingScale(null)
    } else {
      await qcApi.createScale(scale)
    }
    setIsScaleModalOpen(false)
    loadData()
    onRefreshSummary()
  }

  const handleDeleteScale = async (id: string) => {
    if (window.confirm('Are you sure you want to retire and remove this weighing scale?')) {
      await qcApi.deleteScale(id)
      loadData()
      onRefreshSummary()
    }
  }

  const handleDeleteCalibration = async (id: string) => {
    if (window.confirm('Are you sure you want to delete this calibration audit log?')) {
      await qcApi.deleteCalibration(id)
      loadData()
      onRefreshSummary()
    }
  }

  const handleSaveCalibration = async (cal: Partial<ScaleCalibration>) => {
    await qcApi.recordCalibration(cal)
    setIsCalibrateModalOpen(false)
    loadData()
    onRefreshSummary()
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, width: '100%', minWidth: 0, paddingBottom: 24 }}>
      {/* Top Banner and Actions */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
            Weighing Scale Calibrations & Metrology
          </h2>
          <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
            NABL-compliant standard mass calibration checks, zero-tracking, and statutory tolerance monitoring.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            data-testid="add-scale-btn"
            onClick={() => {
              setEditingScale(null)
              setIsScaleModalOpen(true)
            }}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, padding: '0 14px' }}
          >
            <Plus size={15} /> Add Scale
          </button>
          <button
            data-testid="record-calibration-btn"
            onClick={() => {
              setSelectedScaleId(scales[0]?.id || '')
              setIsCalibrateModalOpen(true)
            }}
            className="btn btn-primary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, padding: '0 16px' }}
          >
            <Scale size={15} /> Record Calibration Check
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: 460 }}>
          <Search size={12} style={COMPACT_ICON_STYLE} />
          <input
            data-testid="scale-search-input"
            aria-label="Search scales"
            placeholder="Search scales, serial numbers, or locations..."
            value={scaleSearch}
            onChange={(event) => setScaleSearch(event.target.value)}
            style={COMPACT_SEARCH_STYLE}
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <Filter size={12} style={{ color: 'var(--color-muted-foreground)' }} />
          <select data-testid="scale-status-filter" aria-label="Filter scales by status" value={scaleStatusFilter} onChange={(event) => setScaleStatusFilter(event.target.value)} style={COMPACT_SELECT_STYLE}>
            <option value="ALL">All Scale Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="OVERDUE">Overdue</option>
            <option value="IN_MAINTENANCE">In Maintenance</option>
            <option value="RETIRED">Retired</option>
          </select>
        </div>
      </div>

      {/* Scales Cards Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
        {visibleScales.map((scale) => {
          const isOverdue = scale.status === 'OVERDUE'
          return (
            <div
              key={scale.id}
              data-testid={`scale-card-${scale.scaleNumber}`}
              style={{
                background: 'var(--color-card)',
                border: isOverdue ? '1px solid hsl(var(--destructive))' : '1px solid var(--color-border)',
                borderRadius: 8,
                padding: 16,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <span style={{ fontWeight: 700, fontFamily: 'monospace', fontSize: 14, color: 'hsl(var(--primary))' }}>
                    {scale.scaleNumber}
                  </span>
                  <span
                    style={{
                      fontSize: 10.5,
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: 10,
                      background:
                        scale.status === 'ACTIVE'
                          ? 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 15%, transparent)'
                          : 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)',
                      color: scale.status === 'ACTIVE' ? 'hsl(var(--success, 142 70% 45%))' : 'hsl(var(--destructive))',
                    }}
                  >
                    {scale.status}
                  </span>
                </div>

                <div style={{ fontSize: 14, fontWeight: 600, marginTop: 6, color: 'var(--color-foreground)' }}>
                  {scale.makeModel}
                </div>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                  SN: {scale.serialNumber} • Location: {scale.location}
                </div>
              </div>

              <div style={{ padding: '8px 12px', background: 'hsl(var(--muted))', borderRadius: 6, fontSize: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Capacity / Precision:</span>
                  <strong style={{ color: 'var(--color-foreground)' }}>
                    {scale.maxCapacity}g / ±{scale.readability}g
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Next Due Date:</span>
                  <strong style={{ color: isOverdue ? 'hsl(var(--destructive))' : 'var(--color-foreground)' }}>
                    {scale.nextCalibrationDueDate || 'Pending'}
                  </strong>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  onClick={() => {
                    setSelectedScaleId(scale.id)
                    setIsCalibrateModalOpen(true)
                  }}
                  className="btn btn-secondary btn-sm"
                  style={{ flex: 1, height: 32, fontSize: 12, justifyContent: 'center' }}
                >
                  Calibrate This Scale →
                </button>
                <button
                  onClick={() => {
                    setEditingScale(scale)
                    setIsScaleModalOpen(true)
                  }}
                  className="btn btn-secondary btn-sm"
                  style={{ padding: '0 8px', height: 32 }}
                  title="Edit Scale Specifications"
                >
                  <Edit2 size={13} />
                </button>
                <button
                  onClick={() => handleDeleteScale(scale.id)}
                  className="btn btn-secondary btn-sm"
                  style={{ padding: '0 8px', height: 32, color: 'hsl(var(--destructive))' }}
                  title="Retire / Delete Scale"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          )
        })}
        {visibleScales.length === 0 && (
          <div style={{ gridColumn: '1 / -1', padding: 24, textAlign: 'center', border: '1px dashed var(--color-border)', borderRadius: 8, color: 'var(--color-muted-foreground)', fontSize: 12 }}>
            No weighing scales match the selected search and status.
          </div>
        )}
      </div>

      {/* Calibration History Table */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h3 style={{ fontSize: 14, fontWeight: 700, margin: '8px 0 0', color: 'var(--color-foreground)' }}>
          Recent Calibration Audit Logs
        </h3>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: 460 }}>
            <Search size={12} style={COMPACT_ICON_STYLE} />
            <input
              data-testid="calibration-search-input"
              aria-label="Search calibration logs"
              placeholder="Search calibration, scale, inspector, or certificate..."
              value={calibrationSearch}
              onChange={(event) => setCalibrationSearch(event.target.value)}
              style={COMPACT_SEARCH_STYLE}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <Filter size={12} style={{ color: 'var(--color-muted-foreground)' }} />
            <select data-testid="calibration-result-filter" aria-label="Filter calibration result" value={calibrationResultFilter} onChange={(event) => setCalibrationResultFilter(event.target.value)} style={COMPACT_SELECT_STYLE}>
              <option value="ALL">All Results</option>
              <option value="PASS">Passed</option>
              <option value="FAIL">Failed</option>
            </select>
          </div>
        </div>

        <StickyTableContainer
          maxHeight="calc(100vh - 280px)"
          stickyScrollbarHeight={18}
          showStickyScrollbar={true}
          scrollbarLabel="Calibration audit logs horizontal scrollbar"
        >
          <table className="qc-table" style={{ width: '100%', minWidth: 1260, borderCollapse: 'separate', borderSpacing: 0, textAlign: 'left' }}>
            <thead>
              <tr>
                <th style={TH}>Calibration #</th>
                <th style={TH}>Scale Number</th>
                <th style={TH}>Date</th>
                <th style={TH}>Inspector / Metrologist</th>
                <th style={{ ...TH, textAlign: 'right' }}>Standard Mass</th>
                <th style={{ ...TH, textAlign: 'right' }}>Observed Mass</th>
                <th style={{ ...TH, textAlign: 'right' }}>Variance</th>
                <th style={{ ...TH, textAlign: 'right' }}>Tolerance</th>
                <th style={TH}>Result</th>
                <th style={TH}>Certificate #</th>
                <th style={{ ...TH, textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleCalibrations.map((c) => (
                <tr key={c.id} data-testid={`cal-row-${c.calibrationNumber}`} style={{ borderBottom: '1px solid var(--color-border)' }}>
                  <td style={{ ...TD, fontWeight: 700, fontFamily: 'monospace', color: 'hsl(var(--primary))' }}>
                    {c.calibrationNumber}
                  </td>
                  <td style={{ ...TD, fontWeight: 600 }}>{c.scaleNumber}</td>
                  <td style={{ ...TD, fontSize: 12, color: 'var(--color-muted-foreground)' }}>{c.calibrationDate}</td>
                  <td style={{ ...TD, fontSize: 12 }}>{c.inspectorName}</td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: 600 }}>{fmtWeight(c.standardWeight, 4)}</td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: 600 }}>{fmtWeight(c.observedWeight, 4)}</td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: 700, color: c.result === 'PASS' ? 'hsl(var(--success, 142 70% 45%))' : 'hsl(var(--destructive))' }}>
                    {c.variance >= 0 ? `+${c.variance.toFixed(4)}g` : `${c.variance.toFixed(4)}g`}
                  </td>
                  <td style={{ ...TD, textAlign: 'right', color: 'var(--color-muted-foreground)', fontSize: 12 }}>
                    ±{c.tolerance.toFixed(4)}g
                  </td>
                  <td style={TD}>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: 10,
                        fontSize: 10.5,
                        fontWeight: 700,
                        background:
                          c.result === 'PASS'
                            ? 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 15%, transparent)'
                            : 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)',
                        color: c.result === 'PASS' ? 'hsl(var(--success, 142 70% 45%))' : 'hsl(var(--destructive))',
                      }}
                    >
                      {c.result}
                    </span>
                  </td>
                  <td style={{ ...TD, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    {c.certificateNumber || 'Internal Test'}
                  </td>
                  <td style={{ ...TD, textAlign: 'center' }}>
                    <button
                      onClick={() => handleDeleteCalibration(c.id)}
                      className="btn btn-secondary btn-sm"
                      style={{ padding: '4px 8px', height: 28, color: 'hsl(var(--destructive))' }}
                      title="Delete Calibration Record"
                    >
                      <Trash2 size={13} />
                    </button>
                  </td>
                </tr>
              ))}
              {visibleCalibrations.length === 0 && (
                <tr><td colSpan={11} style={{ padding: 24, textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 12 }}>No calibration logs match the selected search and result.</td></tr>
              )}
            </tbody>
          </table>
        </StickyTableContainer>
      </div>

      {/* Modals */}
      {isScaleModalOpen && (
        <ScaleModal
          isOpen={isScaleModalOpen}
          initialData={editingScale}
          onClose={() => {
            setIsScaleModalOpen(false)
            setEditingScale(null)
          }}
          onSave={handleSaveScale}
        />
      )}

      {isCalibrateModalOpen && (
        <RecordCalibrationModal
          isOpen={isCalibrateModalOpen}
          scales={scales}
          selectedScaleId={selectedScaleId}
          onClose={() => setIsCalibrateModalOpen(false)}
          onSave={handleSaveCalibration}
        />
      )}
    </div>
  )
}

function ScaleModal({
  isOpen,
  initialData,
  onClose,
  onSave,
}: {
  isOpen: boolean
  initialData?: WeighingScale | null
  onClose: () => void
  onSave: (data: Partial<WeighingScale>) => void
}) {
  const [scaleNumber, setScaleNumber] = useState(initialData?.scaleNumber || '')
  const [makeModel, setMakeModel] = useState(initialData?.makeModel || '')
  const [serialNumber, setSerialNumber] = useState(initialData?.serialNumber || '')
  const [location, setLocation] = useState(initialData?.location || 'Front Counter')
  const [maxCapacity, setMaxCapacity] = useState(String(initialData?.maxCapacity || '220'))
  const [readability, setReadability] = useState(String(initialData?.readability || '0.001'))
  const [calibrationIntervalDays, setCalibrationIntervalDays] = useState(String(initialData?.calibrationIntervalDays || '30'))
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!scaleNumber.trim() || !makeModel.trim()) {
      setError('Scale number and make/model are required.')
      return
    }

    onSave({
      scaleNumber: scaleNumber.trim().toUpperCase(),
      makeModel: makeModel.trim(),
      serialNumber: serialNumber.trim() || `SN-${Date.now().toString().slice(-4)}`,
      location: location.trim(),
      maxCapacity: parseFloat(maxCapacity) || 220,
      readability: parseFloat(readability) || 0.001,
      calibrationIntervalDays: parseInt(calibrationIntervalDays, 10) || 30,
      status: initialData?.status || 'ACTIVE',
    })
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}>
      <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 10, width: '100%', maxWidth: 460, overflowY: 'auto', boxShadow: '0 20px 40px rgba(0,0,0,0.3)' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
            {initialData ? 'Edit Weighing Scale' : 'Add New Weighing Scale'}
          </h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer', fontSize: 18 }}>✕</button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {error && (
            <div style={{ padding: '8px 12px', borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)', color: 'hsl(var(--destructive))', fontSize: 12 }}>
              {error}
            </div>
          )}

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Scale Identification Code <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
            </label>
            <input
              data-testid="modal-scale-number"
              type="text"
              required
              placeholder="e.g. SCL-VAULT-02"
              value={scaleNumber}
              onChange={(e) => setScaleNumber(e.target.value.toUpperCase())}
              style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Make / Model <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
            </label>
            <input
              data-testid="modal-scale-model"
              type="text"
              required
              placeholder="e.g. Mettler Toledo ME204"
              value={makeModel}
              onChange={(e) => setMakeModel(e.target.value)}
              style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Serial Number</label>
              <input
                type="text"
                placeholder="e.g. SN-994821"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Location</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Max Cap (g)</label>
              <input
                type="number"
                value={maxCapacity}
                onChange={(e) => setMaxCapacity(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Readability (g)</label>
              <input
                type="number"
                step="0.0001"
                value={readability}
                onChange={(e) => setReadability(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Interval (Days)</label>
              <input
                type="number"
                value={calibrationIntervalDays}
                onChange={(e) => setCalibrationIntervalDays(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
            <button type="button" onClick={onClose} className="btn btn-secondary btn-sm" style={{ height: 38, padding: '0 16px' }}>
              Cancel
            </button>
            <button data-testid="modal-save-scale-btn" type="submit" className="btn btn-primary btn-sm" style={{ height: 38, padding: '0 20px' }}>
              {initialData ? 'Update Scale' : 'Save Scale'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function RecordCalibrationModal({
  isOpen,
  scales,
  selectedScaleId,
  onClose,
  onSave,
}: {
  isOpen: boolean
  scales: WeighingScale[]
  selectedScaleId: string
  onClose: () => void
  onSave: (data: Partial<ScaleCalibration>) => void
}) {
  const [scaleId, setScaleId] = useState(selectedScaleId || scales[0]?.id || '')
  const [inspectorName, setInspectorName] = useState('Suresh Patel (NABL Metrologist)')
  const [certificateNumber, setCertificateNumber] = useState('')
  const [standardWeight, setStandardWeight] = useState('50.000')
  const [observedWeight, setObservedWeight] = useState('50.001')
  const [tolerance, setTolerance] = useState('0.003')
  const [notes, setNotes] = useState('Verified with Class E2 certified test weights. Spirit bubble centered.')
  const [error, setError] = useState<string | null>(null)

  const std = parseFloat(standardWeight) || 0
  const obs = parseFloat(observedWeight) || 0
  const tol = parseFloat(tolerance) || 0.005
  const variance = Math.round((obs - std) * 10000) / 10000
  const isPass = Math.abs(variance) <= tol

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!scaleId) {
      setError('Please select a weighing scale.')
      return
    }
    if (!inspectorName.trim()) {
      setError('Inspector name is required.')
      return
    }

    onSave({
      scaleId,
      inspectorName: inspectorName.trim(),
      certificateNumber: certificateNumber.trim() || null,
      standardWeight: std,
      observedWeight: obs,
      variance,
      tolerance: tol,
      result: isPass ? 'PASS' : 'FAIL',
      notes: notes.trim() || null,
    })
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}>
      <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 10, width: '100%', maxWidth: 480, overflowY: 'auto', boxShadow: '0 20px 40px rgba(0,0,0,0.3)' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>Record Scale Calibration Check</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer', fontSize: 18 }}>✕</button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {error && (
            <div style={{ padding: '8px 12px', borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)', color: 'hsl(var(--destructive))', fontSize: 12 }}>
              {error}
            </div>
          )}

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Select Weighing Scale <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
            </label>
            <select
              data-testid="modal-cal-scale-select"
              value={scaleId}
              onChange={(e) => setScaleId(e.target.value)}
              style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
            >
              {scales.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.scaleNumber} — {s.makeModel} ({s.location})
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Inspector / Metrologist</label>
              <input
                type="text"
                required
                value={inspectorName}
                onChange={(e) => setInspectorName(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Certificate No.</label>
              <input
                type="text"
                placeholder="e.g. NABL-CAL-2026-1104"
                value={certificateNumber}
                onChange={(e) => setCertificateNumber(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Std Mass (g)</label>
              <input
                data-testid="modal-standard-mass"
                type="number"
                step="0.0001"
                required
                value={standardWeight}
                onChange={(e) => setStandardWeight(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Observed (g)</label>
              <input
                data-testid="modal-observed-mass"
                type="number"
                step="0.0001"
                required
                value={observedWeight}
                onChange={(e) => setObservedWeight(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box', fontWeight: 700 }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Tolerance (±g)</label>
              <input
                type="number"
                step="0.0001"
                required
                value={tolerance}
                onChange={(e) => setTolerance(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>
          </div>

          {/* Variance & Result Banner */}
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 6,
              background: isPass ? 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 12%, transparent)' : 'color-mix(in srgb, hsl(var(--destructive)) 12%, transparent)',
              border: `1px solid ${isPass ? 'hsl(var(--success, 142 70% 45%))' : 'hsl(var(--destructive))'}`,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Measured Variance</div>
              <div style={{ fontSize: 15, fontWeight: 700, color: isPass ? 'hsl(var(--success, 142 70% 45%))' : 'hsl(var(--destructive))' }}>
                {variance >= 0 ? `+${variance.toFixed(4)}g` : `${variance.toFixed(4)}g`}
              </div>
            </div>
            <span
              style={{
                padding: '4px 10px',
                borderRadius: 12,
                fontSize: 12,
                fontWeight: 700,
                background: isPass ? 'hsl(var(--success, 142 70% 45%))' : 'hsl(var(--destructive))',
                color: '#fff',
              }}
            >
              {isPass ? 'PASS (Within Limit)' : 'FAIL (Out of Tolerance)'}
            </span>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              style={{ width: '100%', padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
            <button type="button" onClick={onClose} className="btn btn-secondary btn-sm" style={{ height: 38, padding: '0 16px' }}>
              Cancel
            </button>
            <button data-testid="modal-save-cal-btn" type="submit" className="btn btn-primary btn-sm" style={{ height: 38, padding: '0 20px' }}>
              Record Calibration
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
