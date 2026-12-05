import { useState, useMemo, useCallback, useEffect } from 'react'
import {
  Search, Download, Printer, FileSpreadsheet, Calendar, X,
  ChevronRight, Package, RotateCcw, Eye, Warehouse as WarehouseIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { StickyTableContainer } from '@/components/ui/StickyTableContainer'
import {
  REPORT_DEFINITIONS,
  type ReportDefinition, type StockReportRow,
} from '@/api/reportsApi'
import { inventoryApi, type InventoryItem } from '@/api/inventoryApi'
import { WarehouseDetailsModal, type WarehouseQuickViewTarget } from '@/components/WarehouseDetailsModal'

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmt = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN')
const fmtWt = (n: number) =>
  Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + 'g'
const formatMetalLabel = (value: string) => value.toLowerCase().replace(/\b\w/g, char => char.toUpperCase())
const formatStatusLabel = (value: string) => value.toLowerCase().replace(/\b\w/g, char => char.toUpperCase())

function getInventoryMetal(item: InventoryItem): string {
  const metadataMetal = item.metadata?.metalType
  const metalType = item.product?.metalType || (typeof metadataMetal === 'string' ? metadataMetal : '')
  if (metalType.trim()) return metalType.trim().toUpperCase()

  switch (item.itemType.toUpperCase()) {
    case 'GOLD_BULLION': return 'GOLD'
    case 'SILVER_BULLION': return 'SILVER'
    case 'PLATINUM_BULLION': return 'PLATINUM'
    default: return '—'
  }
}

const TH: React.CSSProperties = {
  textAlign: 'left', padding: '9px 12px',
  fontSize: 11, fontWeight: 600, textTransform: 'uppercase',
  letterSpacing: '0.04em', color: 'var(--color-muted-foreground)',
  background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)',
  whiteSpace: 'nowrap',
  position: 'sticky',
  top: 0,
  zIndex: 3,
}

const TD: React.CSSProperties = {
  padding: '9px 12px', fontSize: 13,
  color: 'var(--color-foreground)', borderBottom: '1px solid var(--color-border)',
  verticalAlign: 'middle', whiteSpace: 'nowrap',
}

const STICKY_LEFT_TH: React.CSSProperties = {
  ...TH,
  left: 0,
  zIndex: 4,
  borderRight: '1px solid var(--color-border)',
  boxShadow: '4px 0 8px -2px rgba(0, 0, 0, 0.16)',
}

const STICKY_LEFT_TD: React.CSSProperties = {
  ...TD,
  position: 'sticky',
  left: 0,
  zIndex: 2,
  background: 'var(--color-card)',
  borderRight: '1px solid var(--color-border)',
  boxShadow: '4px 0 8px -2px rgba(0, 0, 0, 0.16)',
}

const STATUS_COLORS: Record<string, { bg: string; color: string }> = {
  IN_STOCK:    { bg: 'color-mix(in srgb, hsl(142, 60%, 45%) 14%, transparent)', color: 'hsl(142, 70%, 42%)' },
  RESERVED:    { bg: 'color-mix(in srgb, hsl(217, 65%, 50%) 14%, transparent)', color: 'hsl(217, 75%, 60%)' },
  SOLD:        { bg: 'color-mix(in srgb, hsl(215, 20%, 50%) 14%, transparent)', color: 'var(--color-muted-foreground)' },
  IN_PRODUCTION: { bg: 'color-mix(in srgb, hsl(262, 50%, 52%) 14%, transparent)', color: 'hsl(262, 65%, 65%)' },
  IN_REPAIR:   { bg: 'color-mix(in srgb, hsl(0, 75%, 50%) 14%, transparent)',   color: 'hsl(0, 75%, 50%)' },
  TRANSFERRED: { bg: 'color-mix(in srgb, hsl(var(--primary)) 14%, transparent)', color: 'hsl(var(--primary))' },
  DAMAGED:     { bg: 'color-mix(in srgb, hsl(0, 75%, 50%) 14%, transparent)',   color: 'hsl(0, 75%, 50%)' },
  REJECTED:    { bg: 'color-mix(in srgb, hsl(0, 75%, 50%) 14%, transparent)',   color: 'hsl(0, 75%, 50%)' },
  RETURNED:    { bg: 'color-mix(in srgb, hsl(262, 60%, 50%) 14%, transparent)', color: 'hsl(262, 70%, 55%)' },
}

// Sales and profitability reports live in the Sales workspace. Keep this
// centre focused on the distinct inventory position report.
const REPORT_CATALOG: ReportDefinition[] = [
  REPORT_DEFINITIONS.find(report => report.id === 'R-INV-01')!,
]

// ─── Shared Filter Bar ────────────────────────────────────────────────────────

interface FilterState {
  query: string
  dateFrom: string
  dateTo: string
  branch: string
  warehouse: string
  category: string
  metal: string
  purity: string
  status: string
}

const EMPTY_FILTERS: FilterState = {
  query: '', dateFrom: '', dateTo: '', branch: '', warehouse: '', category: '', metal: '', purity: '', status: '',
}

interface FilterOptions {
  branches: string[]
  warehouses: string[]
  categories: string[]
  metals: string[]
  purities: string[]
  statuses: string[]
}

const EMPTY_FILTER_OPTIONS: FilterOptions = {
  branches: [], warehouses: [], categories: [], metals: [], purities: [], statuses: [],
}

function FilterBar({ filters, setFilters, onSearch, onReset, options }: {
  filters: FilterState
  setFilters: (f: FilterState) => void
  onSearch: () => void
  onReset: () => void
  options: FilterOptions
}) {
  const hasFilters = Object.values(filters).some(Boolean)

  return (
    <div className="stock-report-filter-panel">
      <form
        className="stock-report-filter-form"
        onSubmit={e => {
          e.preventDefault()
          onSearch()
        }}
      >
        {/* Row 1: Search, Date Range, Branch, Warehouse */}
        <div className="stock-report-filter-row stock-report-filter-row-1">
          <div className="stock-report-filter-field stock-report-filter-search">
            <label className="stock-report-filter-label" htmlFor="stock-report-filter-query">Search inventory</label>
            <div className="stock-report-search-control">
              <Search size={15} aria-hidden="true" />
              <input
                id="stock-report-filter-query"
                type="search"
                value={filters.query}
                onChange={e => setFilters({ ...filters, query: e.target.value })}
                placeholder="Tag, SKU, product, branch, warehouse…"
                className="stock-report-filter-control stock-report-search-input"
              />
              {filters.query && (
                <button
                  type="button"
                  aria-label="Clear stock report search"
                  className="stock-report-search-clear"
                  onClick={() => setFilters({ ...filters, query: '' })}
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          <div className="stock-report-filter-field stock-report-filter-dates">
            <span className="stock-report-filter-label"><Calendar size={13} aria-hidden="true" /> Date range</span>
            <div className="stock-report-date-controls">
              <input
                type="date"
                aria-label="From date"
                value={filters.dateFrom}
                max={filters.dateTo || undefined}
                onChange={e => setFilters({ ...filters, dateFrom: e.target.value })}
                className="stock-report-filter-control"
              />
              <span className="stock-report-date-separator">to</span>
              <input
                type="date"
                aria-label="To date"
                value={filters.dateTo}
                min={filters.dateFrom || undefined}
                onChange={e => setFilters({ ...filters, dateTo: e.target.value })}
                className="stock-report-filter-control"
              />
            </div>
          </div>

          <FilterSelect value={filters.branch} onChange={v => setFilters({ ...filters, branch: v })} label="Branch">
            <option value="">All Branches</option>
            {options.branches.map(value => <option key={value} value={value}>{value}</option>)}
          </FilterSelect>
          <FilterSelect value={filters.warehouse} onChange={v => setFilters({ ...filters, warehouse: v })} label="Warehouse">
            <option value="">All Warehouses</option>
            {options.warehouses.map(value => <option key={value} value={value}>{value}</option>)}
          </FilterSelect>
        </div>

        {/* Row 2: Category, Metal, Purity, Status, and Apply Filters Action */}
        <div className="stock-report-filter-row stock-report-filter-row-2">
          <FilterSelect value={filters.category} onChange={v => setFilters({ ...filters, category: v })} label="Category">
            <option value="">All Categories</option>
            {options.categories.map(value => <option key={value} value={value}>{value}</option>)}
          </FilterSelect>
          <FilterSelect value={filters.metal} onChange={v => setFilters({ ...filters, metal: v })} label="Metal">
            <option value="">All Metals</option>
            {options.metals.map(value => <option key={value} value={value}>{formatMetalLabel(value)}</option>)}
          </FilterSelect>
          <FilterSelect value={filters.purity} onChange={v => setFilters({ ...filters, purity: v })} label="Purity">
            <option value="">All Purities</option>
            {options.purities.map(value => <option key={value} value={value}>{value}</option>)}
          </FilterSelect>
          <FilterSelect value={filters.status} onChange={v => setFilters({ ...filters, status: v })} label="Status">
            <option value="">All Statuses</option>
            {options.statuses.map(value => <option key={value} value={value}>{formatStatusLabel(value.replace(/_/g, ' '))}</option>)}
          </FilterSelect>

          <div className="stock-report-filter-field stock-report-filter-actions-field">
            <div className="stock-report-filter-actions">
              {hasFilters && (
                <button
                  type="button"
                  onClick={onReset}
                  className="stock-report-reset-button"
                  title="Reset all filters"
                >
                  <RotateCcw size={13} /> Reset
                </button>
              )}
              <button
                type="submit"
                className="btn btn-primary stock-report-search-button"
                title="Apply filters"
              >
                <Search size={14} /> Apply filters
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  )
}

function FilterSelect({ value, onChange, label, children }: {
  value: string; onChange: (v: string) => void; label: string; children: React.ReactNode
}) {
  const id = `stock-report-filter-${label.toLowerCase()}`
  return (
    <div className="stock-report-filter-field">
      <label className="stock-report-filter-label" htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={e => onChange(e.target.value)} className="stock-report-filter-control">
        {children}
      </select>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN PAGE
// ═══════════════════════════════════════════════════════════════════════════════

export function Reports() {
  const [selectedReport, setSelectedReport] = useState<ReportDefinition | null>(REPORT_CATALOG[0] ?? null)
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS)
  const [appliedFilters, setAppliedFilters] = useState<FilterState>(EMPTY_FILTERS)
  const [showResults, setShowResults] = useState(true)
  const [filteredData, setFilteredData] = useState<StockReportRow[]>([])
  const [filterOptions, setFilterOptions] = useState<FilterOptions>(EMPTY_FILTER_OPTIONS)
  const handleFilterOptionsChange = useCallback((options: FilterOptions) => {
    setFilterOptions(previous => {
      const merged: FilterOptions = {
        branches: Array.from(new Set([...previous.branches, ...options.branches])).sort(),
        warehouses: Array.from(new Set([...previous.warehouses, ...options.warehouses])).sort(),
        categories: Array.from(new Set([...previous.categories, ...options.categories])).sort(),
        metals: Array.from(new Set([...previous.metals, ...options.metals])).sort(),
        purities: Array.from(new Set([...previous.purities, ...options.purities])).sort(),
        statuses: Array.from(new Set([...previous.statuses, ...options.statuses])).sort(),
      }
      const unchanged = (Object.keys(merged) as Array<keyof FilterOptions>)
        .every(key => merged[key].length === previous[key].length && merged[key].every((value, index) => value === previous[key][index]))
      return unchanged ? previous : merged
    })
  }, [])

  const handleApplyWarehouseFilter = useCallback((warehouseName: string) => {
    setFilters(prev => ({ ...prev, warehouse: warehouseName }))
    setAppliedFilters(prev => ({ ...prev, warehouse: warehouseName }))
    toast.info(`Filtered stock by warehouse: ${warehouseName}`)
  }, [])

  const handleSearch = () => {
    setAppliedFilters({ ...filters })
    setSelectedReport(REPORT_CATALOG[0] ?? null)
    setShowResults(true)
  }
  const handleReset = () => {
    setFilters(EMPTY_FILTERS)
    setAppliedFilters(EMPTY_FILTERS)
    setSelectedReport(REPORT_CATALOG[0] ?? null)
    setShowResults(true)
  }

  const reportTitle = selectedReport?.name || 'Stock Report'

  // ── Export CSV ──────────────────────────────────────────────────────────────
  const handleExportCSV = useCallback(() => {
    if (filteredData.length === 0) { toast.error('No data to export'); return }
    const headers = ['Tag No', 'SKU', 'Product', 'Category', 'Metal', 'Purity', 'Gross (g)', 'Stone (g)', 'Net (g)', 'Fine (g)', 'Cost (₹)', 'Selling Price (₹)', 'Branch', 'Warehouse', 'Status']
    const rows = filteredData.map(r => [
      r.tagNumber, r.sku, r.product, r.category, r.metal, r.purity,
      r.grossWeight.toFixed(3), r.stoneWeight.toFixed(3), r.netWeight.toFixed(3), r.fineWeight.toFixed(3),
      r.costPrice, r.sellingPrice, r.branch, r.warehouse || '—', r.status
    ])
    const csv = [headers, ...rows].map(row => row.map(v => `"${v}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${reportTitle.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success(`Exported ${filteredData.length} rows as CSV`)
  }, [filteredData, reportTitle])

  // ── Export Excel (TSV wrapped in XLS) ───────────────────────────────────────
  const handleExportExcel = useCallback(() => {
    if (filteredData.length === 0) { toast.error('No data to export'); return }
    const headers = ['Tag No', 'SKU', 'Product', 'Category', 'Metal', 'Purity', 'Gross (g)', 'Stone (g)', 'Net (g)', 'Fine (g)', 'Cost', 'Selling Price', 'Branch', 'Warehouse', 'Status']
    const rows = filteredData.map(r => [
      r.tagNumber, r.sku, r.product, r.category, r.metal, r.purity,
      r.grossWeight.toFixed(3), r.stoneWeight.toFixed(3), r.netWeight.toFixed(3), r.fineWeight.toFixed(3),
      r.costPrice, r.sellingPrice, r.branch, r.warehouse || '—', r.status
    ])
    const tsv = [headers, ...rows].map(row => row.join('\t')).join('\n')
    const blob = new Blob([`\ufeff${tsv}`], { type: 'application/vnd.ms-excel;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${reportTitle.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.xls`
    a.click()
    URL.revokeObjectURL(url)
    toast.success(`Exported ${filteredData.length} rows as Excel`)
  }, [filteredData, reportTitle])

  // ── Print PDF ───────────────────────────────────────────────────────────────
  const handlePrintPDF = useCallback(() => {
    if (filteredData.length === 0) { toast.error('No data to print'); return }
    const rows = filteredData.map(r => `
      <tr>
        <td>${r.tagNumber}</td><td>${r.sku}</td><td>${r.product}</td>
        <td>${r.category}</td><td>${r.metal}</td><td>${r.purity}</td>
        <td style="text-align:right">${r.grossWeight.toFixed(3)}g</td>
        <td style="text-align:right">${r.netWeight.toFixed(3)}g</td>
        <td style="text-align:right">${r.fineWeight.toFixed(3)}g</td>
        <td style="text-align:right">₹${r.costPrice.toLocaleString('en-IN')}</td>
        <td style="text-align:right">₹${r.sellingPrice.toLocaleString('en-IN')}</td>
        <td>${r.branch}</td>
        <td>${r.warehouse || '—'}</td>
        <td>${r.status.replace(/_/g, ' ')}</td>
      </tr>`).join('')
    const totalGross = filteredData.reduce((s, r) => s + r.grossWeight, 0).toFixed(3)
    const totalFine  = filteredData.reduce((s, r) => s + r.fineWeight,  0).toFixed(3)
    const totalCost  = filteredData.reduce((s, r) => s + r.costPrice,   0).toLocaleString('en-IN')
    const totalSell  = filteredData.reduce((s, r) => s + r.sellingPrice, 0).toLocaleString('en-IN')
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8">
      <title>${reportTitle}</title>
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: Arial, sans-serif; font-size: 11px; color: #1a1a1a; padding: 20px; }
        h1 { font-size: 18px; font-weight: 700; margin-bottom: 4px; color: #1a1a1a; }
        .sub { font-size: 11px; color: #666; margin-bottom: 16px; }
        table { width: 100%; border-collapse: collapse; }
        th { background: #f5f5f5; border: 1px solid #ddd; padding: 6px 8px; font-size: 10px; text-align: left; text-transform: uppercase; letter-spacing: 0.04em; font-weight: 700; color: #555; }
        td { border: 1px solid #eee; padding: 5px 8px; }
        tr:nth-child(even) td { background: #fafafa; }
        tfoot td { background: #f0f0f0; font-weight: 700; border-top: 2px solid #ccc; }
        .footer { margin-top: 16px; font-size: 10px; color: #888; display: flex; justify-content: space-between; }
        @page { size: A4 landscape; margin: 10mm; }
        @media print { body { padding: 0; } }
      </style>
    </head><body>
      <h1>${reportTitle}</h1>
      <div class="sub">Generated on ${new Date().toLocaleString('en-IN')} &nbsp;·&nbsp; ${filteredData.length} records</div>
      <table>
        <thead><tr>
          <th>Tag</th><th>SKU</th><th>Product</th><th>Category</th>
          <th>Metal</th><th>Purity</th><th>Gross</th><th>Net</th>
          <th>Fine</th><th>Cost</th><th>Selling</th><th>Branch</th><th>Warehouse</th><th>Status</th>
        </tr></thead>
        <tbody>${rows}</tbody>
        <tfoot><tr>
          <td colspan="6"><strong>TOTAL (${filteredData.length} items)</strong></td>
          <td style="text-align:right">${totalGross}g</td>
          <td></td>
          <td style="text-align:right">${totalFine}g</td>
          <td style="text-align:right">₹${totalCost}</td>
          <td style="text-align:right">₹${totalSell}</td>
          <td colspan="3"></td>
        </tr></tfoot>
      </table>
      <div class="footer">
        <span>JEWELOS ERP — Report Centre</span>
        <span>Printed on ${new Date().toLocaleDateString('en-IN')}</span>
      </div>
      <script>window.onload = () => { window.print(); window.onafterprint = () => window.close(); }<\/script>
    </body></html>`
    const win = window.open('', '_blank', 'width=1200,height=800')
    if (win) { win.document.write(html); win.document.close() }
    toast.success('Print dialog opened')
  }, [filteredData, reportTitle])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'hsl(var(--primary))', marginBottom: 2 }}>Reports &amp; Analytics</div>
          <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', lineHeight: 1.2 }}>Stock &amp; Metal Position</h1>
          <p style={{ fontSize: 12.5, color: 'var(--color-muted-foreground)', margin: '3px 0 0' }}>Live inventory value and metal weights across your branches.</p>
        </div>

        {showResults && (
          <div role="group" aria-label="Export actions" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="button" onClick={handlePrintPDF} className="btn btn-secondary btn-sm" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
              <Printer size={14} aria-hidden="true" /> Print PDF
            </button>
            <button type="button" onClick={handleExportExcel} className="btn btn-secondary btn-sm" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
              <FileSpreadsheet size={14} aria-hidden="true" /> Export Excel
            </button>
            <button type="button" onClick={handleExportCSV} className="btn btn-secondary btn-sm" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
              <Download size={14} aria-hidden="true" /> Export CSV
            </button>
          </div>
        )}
      </div>

      {/* Filter Bar */}
      <FilterBar filters={filters} setFilters={setFilters} onSearch={handleSearch} onReset={handleReset} options={filterOptions} />

      {/* Report List or Report Results */}
      {!showResults ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {REPORT_CATALOG.map(report => (
            <div
              key={report.id}
              onClick={() => {
                setSelectedReport(report)
                setShowResults(true)
              }}
              style={{
                display: 'flex', alignItems: 'center', gap: 16,
                background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6,
                padding: '14px 18px', cursor: 'pointer',
                transition: 'border-color 0.15s, box-shadow 0.15s',
              }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = 'hsl(var(--primary))'; e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.06)' }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--color-border)'; e.currentTarget.style.boxShadow = 'none' }}
            >
              <div style={{
                width: 40, height: 40, borderRadius: 8,
                background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)',
                border: '1px solid color-mix(in srgb, hsl(var(--primary)) 28%, transparent)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: 'hsl(var(--primary))', flexShrink: 0,
              }}>
                <Package size={16} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)' }}>{report.name}</div>
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>{report.description}</div>
              </div>
              <span style={{
                fontSize: 10, fontWeight: 600, padding: '3px 8px', borderRadius: 4,
                background: 'hsl(var(--muted))', color: 'var(--color-muted-foreground)',
                border: '1px solid var(--color-border)', textTransform: 'uppercase',
              }}>{report.columns.length} columns</span>
              <ChevronRight size={16} style={{ color: 'var(--color-muted-foreground)' }} />
            </div>
          ))}
        </div>
      ) : (
        /* Results Area */
        <StockReportTable
          reportTitle={selectedReport?.name || 'Stock Report'}
          reportDescription={selectedReport?.description || 'Current stock position across branches'}
          filters={appliedFilters}
          onDataChange={setFilteredData}
          onFilterOptionsChange={handleFilterOptionsChange}
          onApplyWarehouseFilter={handleApplyWarehouseFilter}
        />
      )}
    </div>
  )
}

// ─── Stock Report Table ───────────────────────────────────────────────────────

function StockReportTable({ reportTitle, reportDescription, filters, onDataChange, onFilterOptionsChange, onApplyWarehouseFilter }: {
  reportTitle: string
  reportDescription: string
  filters: FilterState
  onDataChange?: (data: StockReportRow[]) => void
  onFilterOptionsChange?: (options: FilterOptions) => void
  onApplyWarehouseFilter?: (warehouseName: string) => void
}) {
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [selectedWarehouse, setSelectedWarehouse] = useState<WarehouseQuickViewTarget | null>(null)

  useEffect(() => {
    let cancelled = false
    const loadInventory = async () => {
      setLoading(true)
      setLoadError('')
      try {
        const allItems: InventoryItem[] = []
        let page = 1
        let totalPages = 1
        do {
          const result = await inventoryApi.list({
            page: String(page),
            limit: '100',
            ...(filters.status ? { status: filters.status } : {}),
            ...(filters.dateFrom ? { startDate: filters.dateFrom } : {}),
            ...(filters.dateTo ? { endDate: new Date(`${filters.dateTo}T23:59:59.999`).toISOString() } : {}),
          })
          allItems.push(...result.items)
          totalPages = Math.max(1, result.meta.totalPages || 1)
          page += 1
        } while (page <= totalPages && !cancelled)
        if (!cancelled) setInventoryItems(allItems)
      } catch (error) {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : 'Could not load inventory report data.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void loadInventory()
    return () => { cancelled = true }
  }, [filters.status, filters.dateFrom, filters.dateTo])

  const rows = useMemo(() => inventoryItems.map((item): StockReportRow => ({
    id: item.id,
    tagNumber: item.barcode || item.itemCode || item.sku,
    sku: item.sku,
    product: item.product?.name || item.name,
    category: item.category?.name || item.itemType,
    metal: getInventoryMetal(item),
    purity: item.purity || item.product?.purity || '—',
    grossWeight: Number(item.grossWeight) || 0,
    stoneWeight: Number(item.stoneWeight) || 0,
    netWeight: Number(item.netWeight) || 0,
    fineWeight: Number(item.fineWeight) || 0,
    costPrice: Number(item.costPrice) || 0,
    sellingPrice: Number(item.sellingPrice) || 0,
    branch: item.branch?.name || 'Unassigned',
    warehouse: item.warehouse?.name || 'Main Vault',
    warehouseId: item.warehouse?.id || item.warehouseId || null,
    status: item.status,
  })), [inventoryItems])

  const data = useMemo(() => {
    const query = filters.query.trim().toLowerCase()
    return rows.filter(row =>
      (!filters.branch || row.branch === filters.branch) &&
      (!filters.warehouse || row.warehouse === filters.warehouse) &&
      (!filters.category || row.category === filters.category) &&
      (!filters.metal || row.metal.toLowerCase() === filters.metal.toLowerCase()) &&
      (!filters.purity || row.purity.toLowerCase().includes(filters.purity.toLowerCase())) &&
      (!filters.status || row.status === filters.status) &&
      (!query || [
        row.tagNumber, row.sku, row.product, row.category, row.metal,
        row.purity, row.branch, row.warehouse, row.status,
      ].some(value => value.toLowerCase().includes(query)))
    )
  }, [rows, filters.query, filters.branch, filters.warehouse, filters.category, filters.metal, filters.purity, filters.status])

  useEffect(() => { onDataChange?.(data) }, [data, onDataChange])
  useEffect(() => {
    onFilterOptionsChange?.({
      branches: Array.from(new Set(rows.map(row => row.branch).filter(Boolean))),
      warehouses: Array.from(new Set(rows.map(row => row.warehouse).filter(Boolean))),
      categories: Array.from(new Set(rows.map(row => row.category).filter(Boolean))),
      metals: Array.from(new Set(rows.map(row => row.metal).filter(value => value && value !== '—'))),
      purities: Array.from(new Set(rows.map(row => row.purity).filter(value => value && value !== '—'))),
      statuses: Array.from(new Set(rows.map(row => row.status).filter(Boolean))),
    })
  }, [rows, onFilterOptionsChange])

  const totals = useMemo(() => ({
    grossWeight: data.reduce((s, r) => s + r.grossWeight, 0),
    stoneWeight: data.reduce((s, r) => s + r.stoneWeight, 0),
    netWeight: data.reduce((s, r) => s + r.netWeight, 0),
    fineWeight: data.reduce((s, r) => s + r.fineWeight, 0),
    costPrice: data.reduce((s, r) => s + r.costPrice, 0),
    sellingPrice: data.reduce((s, r) => s + r.sellingPrice, 0),
    count: data.length,
  }), [data])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>

      {loading && <div role="status" style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Loading live inventory report…</div>}
      {loadError && <div role="alert" style={{ padding: 12, border: '1px solid hsl(var(--destructive))', borderRadius: 6, color: 'hsl(var(--destructive))', fontSize: 12 }}>{loadError}</div>}

      {/* Summary Cards */}
      <div className="stock-report-kpi-grid">
        <div className="stock-report-kpi-card">
          <div className="stock-report-kpi-accent" style={{ background: 'hsl(var(--primary))' }} />
          <div className="stock-report-kpi-label">Total Items</div>
          <div className="stock-report-kpi-value">{totals.count.toLocaleString('en-IN')}</div>
        </div>
        <div className="stock-report-kpi-card">
          <div className="stock-report-kpi-accent" style={{ background: 'hsl(217, 65%, 52%)' }} />
          <div className="stock-report-kpi-label">Total Gross</div>
          <div className="stock-report-kpi-value">{fmtWt(totals.grossWeight)}</div>
        </div>
        <div className="stock-report-kpi-card">
          <div className="stock-report-kpi-accent" style={{ background: 'hsl(142, 55%, 42%)' }} />
          <div className="stock-report-kpi-label">Total Fine</div>
          <div className="stock-report-kpi-value">{fmtWt(totals.fineWeight)}</div>
        </div>
        <div className="stock-report-kpi-card">
          <div className="stock-report-kpi-accent" style={{ background: 'hsl(262, 55%, 56%)' }} />
          <div className="stock-report-kpi-label">Total Cost</div>
          <div className="stock-report-kpi-value">{fmt(totals.costPrice)}</div>
        </div>
        <div className="stock-report-kpi-card">
          <div className="stock-report-kpi-accent" style={{ background: 'hsl(0, 68%, 54%)' }} />
          <div className="stock-report-kpi-label">Total Selling</div>
          <div className="stock-report-kpi-value">{fmt(totals.sellingPrice)}</div>
        </div>
      </div>

      {/* Table Card */}
      <div
        data-testid="stock-report-table-region"
        role="region"
        aria-labelledby="stock-report-heading"
        style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden', boxShadow: '0 4px 16px rgba(0,0,0,0.08)', minWidth: 0, display: 'flex', flexDirection: 'column' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: '10px 14px', borderBottom: '1px solid var(--color-border)', background: 'hsl(var(--muted) / 0.5)' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
            <h2 id="stock-report-heading" style={{ fontSize: 15, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
              {reportTitle}
            </h2>
            <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              {reportDescription}
            </span>
          </div>
          <span style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', fontWeight: 500 }}>
            <strong style={{ color: 'var(--color-foreground)', fontVariantNumeric: 'tabular-nums' }}>{totals.count}</strong> matching item{totals.count === 1 ? '' : 's'}
          </span>
        </div>

        <StickyTableContainer
          maxHeight="max(300px, calc(100dvh - 355px))"
          stickyMode="auto"
          scrollbarLabel="Stock & Metal Position table horizontal scrollbar"
          hideNativeScrollbar
          style={{ border: 'none', borderRadius: 0, background: 'transparent' }}
        >
          <table className="data-table" style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
            <thead>
              <tr>
                <th style={STICKY_LEFT_TH}>Tag</th>
                <th style={TH}>SKU</th>
                <th style={TH}>Product</th>
                <th style={TH}>Category</th>
                <th style={TH}>Metal</th>
                <th style={TH}>Purity</th>
                <th style={{ ...TH, textAlign: 'right' }}>Gross</th>
                <th style={{ ...TH, textAlign: 'right' }}>Stone</th>
                <th style={{ ...TH, textAlign: 'right' }}>Net</th>
                <th style={{ ...TH, textAlign: 'right' }}>Fine</th>
                <th style={{ ...TH, textAlign: 'right' }}>Cost</th>
                <th style={{ ...TH, textAlign: 'right' }}>Selling Price</th>
                <th style={TH}>Branch</th>
                <th style={TH}>Warehouse</th>
                <th style={TH}>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.map(r => (
                <tr key={r.id}>
                  <td style={{ ...STICKY_LEFT_TD, fontWeight: 700, color: 'hsl(var(--primary))', fontFamily: 'monospace', fontSize: 12.5 }}>{r.tagNumber}</td>
                  <td style={{ ...TD, fontWeight: 600, fontSize: 12 }}>{r.sku}</td>
                  <td style={{ ...TD, fontSize: 12.5, color: 'var(--color-foreground)', maxWidth: 210, overflow: 'hidden', textOverflow: 'ellipsis' }} title={r.product}>{r.product}</td>
                  <td style={{ ...TD, fontSize: 12, color: 'var(--color-muted-foreground)' }}>{r.category}</td>
                  <td style={{ ...TD, fontSize: 12 }}>{r.metal}</td>
                  <td style={{ ...TD, fontSize: 12, color: 'var(--color-muted-foreground)' }}>{r.purity}</td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{fmtWt(r.grossWeight)}</td>
                  <td style={{ ...TD, textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: r.stoneWeight > 0 ? 'var(--color-foreground)' : 'var(--color-muted-foreground)' }}>
                    {r.stoneWeight > 0 ? fmtWt(r.stoneWeight) : '—'}
                  </td>
                  <td style={{ ...TD, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{fmtWt(r.netWeight)}</td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: 600, color: 'hsl(var(--primary))', fontVariantNumeric: 'tabular-nums' }}>{fmtWt(r.fineWeight)}</td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{fmt(r.costPrice)}</td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: 700, color: 'var(--color-foreground)', fontVariantNumeric: 'tabular-nums' }}>{fmt(r.sellingPrice)}</td>
                  <td style={{ ...TD, fontSize: 12, color: 'var(--color-muted-foreground)' }}>{r.branch}</td>
                  <td style={{ ...TD, fontSize: 12 }}>
                    <button
                      type="button"
                      data-testid={`warehouse-btn-${r.id}`}
                      onClick={() => setSelectedWarehouse({
                        id: r.warehouseId,
                        name: r.warehouse,
                        branchName: r.branch,
                      })}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)',
                        color: 'hsl(var(--primary))',
                        border: '1px solid color-mix(in srgb, hsl(var(--primary)) 25%, transparent)',
                        borderRadius: 6,
                        padding: '3px 8px',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                        maxWidth: 180,
                      }}
                      onMouseEnter={e => {
                        e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 22%, transparent)'
                        e.currentTarget.style.borderColor = 'hsl(var(--primary))'
                      }}
                      onMouseLeave={e => {
                        e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)'
                        e.currentTarget.style.borderColor = 'color-mix(in srgb, hsl(var(--primary)) 25%, transparent)'
                      }}
                      title={`Click to view warehouse details for ${r.warehouse}`}
                    >
                      <WarehouseIcon size={12} style={{ flexShrink: 0 }} aria-hidden="true" />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {r.warehouse}
                      </span>
                      <Eye size={11} style={{ opacity: 0.75, flexShrink: 0 }} aria-hidden="true" />
                    </button>
                  </td>
                  <td style={TD}>
                    <span style={{
                      padding: '2px 8px', borderRadius: 4, fontSize: 10.5, fontWeight: 700,
                      ...(STATUS_COLORS[r.status] ?? { bg: 'hsl(var(--muted))', color: 'var(--color-muted-foreground)' }),
                    }}>
                      {r.status.replace(/_/g, ' ')}
                    </span>
                  </td>
                </tr>
              ))}
              {data.length === 0 && (
                <tr>
                  <td colSpan={15} style={{ padding: '48px 16px', textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 13 }}>
                    No stock items match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </StickyTableContainer>
      </div>

      {/* Warehouse Quick View Modal */}
      {selectedWarehouse && (
        <WarehouseDetailsModal
          target={selectedWarehouse}
          matchingItemsCount={data.filter(r => r.warehouse === selectedWarehouse.name).length}
          matchingGrossWeight={data.filter(r => r.warehouse === selectedWarehouse.name).reduce((sum, r) => sum + r.grossWeight, 0)}
          matchingValuation={data.filter(r => r.warehouse === selectedWarehouse.name).reduce((sum, r) => sum + r.sellingPrice, 0)}
          onClose={() => setSelectedWarehouse(null)}
          onFilterByWarehouse={(whName) => {
            setSelectedWarehouse(null)
            onApplyWarehouseFilter?.(whName)
          }}
        />
      )}
    </div>
  )
}

