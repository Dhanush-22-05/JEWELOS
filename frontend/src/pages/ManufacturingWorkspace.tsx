import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Lock,
  Plus,
  RefreshCw,
  Search,
  Eye,
  Printer,
  Tag,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  X,
  Hammer,
  Scale,
  Sparkles,
  Layers,
  ChevronRight,
  Send,
  Check,
  Coins,
  Film,
  Trash2,
  Image as ImageIcon,
  Upload,
  ExternalLink,
  LayoutGrid,
  List,
  History,
  Factory,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  manufacturingApi,
  type BillOfMaterialRecord,
  type JobCardRecord,
  type ManufacturingMetrics,
  type ManufacturingOrderRecord,
  type ProductionOutputRecord,
} from '@/api/manufacturingApi'
import { salesApi, type SalesOrder } from '@/api/salesApi'
import { productApi } from '@/api/productApi'
import { warehouseApi } from '@/api/warehouseApi'
import { inventoryApi } from '@/api/inventoryApi'
import { hrApi } from '@/api/hrApi'
import { metalsApi } from '@/api/metalsApi'
import { karigarApi } from '@/api/karigarApi'
import { PrintTagModal } from '@/components/PrintTagModal'
import { StickyTableContainer } from '@/components/ui/StickyTableContainer'
import { EmptyState } from '@/components/ui/states/EmptyState'
import { ErrorState } from '@/components/ui/states/ErrorState'
import { LoadingState } from '@/components/ui/states/LoadingState'
import {
  formatMetalAndPurity,
  formatPurity,
  cleanMetadataSuffix,
  parseOrderNotes,
  calculateFineWeight,
  getPurityFactor,
} from '@/utils/metalPurity'
import {
  generateBomName,
  extractProductNameFromOption,
  getNextBomNameOnProductChange,
} from '@/utils/bomUtils'

type Section = 'dashboard' | 'orders' | 'boms' | 'job-cards' | 'materials' | 'outputs' | 'wastage' | 'costing'
type Row = Record<string, unknown>
type Column = { label: string; render: (row: Row) => ReactNode }
type Option = { value: string; label: string }

const sectionTitles: Record<Section, string> = {
  dashboard: 'Manufacturing Dashboard',
  orders: 'Production Orders',
  boms: 'Bills of Materials (BOMs)',
  'job-cards': 'Job Cards',
  materials: 'Material Issue and Return',
  outputs: 'Production Output',
  wastage: 'Wastage Management',
  costing: 'Production Costing',
}

const sectionForPath = (pathname: string): Section => {
  const section = pathname.split('/')[2] as Section | undefined
  return section && section in sectionTitles ? section : 'dashboard'
}

const toRows = (records: object[]): Row[] => records.map(record => ({ ...record }))
const numeric = (value: FormDataEntryValue | null) => Number(value)
const text = (value: FormDataEntryValue | null) => String(value ?? '').trim()
const shown = (value: unknown): string => {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>
    return String(record.name ?? record.orderNumber ?? record.jobCardNumber ?? record.id ?? '—')
  }
  return String(value)
}
const field = (row: Row, key: string) => shown(row[key])
const weight = (row: Row, key: string) => `${shown(row[key])} g`
const currency = (row: Row, key: string) => row[key] == null ? '—' : `₹${Number(row[key]).toLocaleString('en-IN')}`
const formatFileSize = (bytes: number): string => {
  if (!bytes || bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`
}

const JEWELLERY_CATEGORIES = [
  'Necklace',
  'Chain',
  'Ring',
  'Bracelet',
  'Bangle',
  'Earrings',
  'Pendant',
  'Anklet',
  'Mangalsutra',
  'Coin / Bar',
  'Other',
]

const METAL_TYPES = ['GOLD', 'SILVER', 'PLATINUM']

const PURITY_OPTIONS: Record<string, string[]> = {
  GOLD: ['24K (999)', '22K (916)', '18K (750)', '14K (585)', '9K (375)'],
  SILVER: ['999 Fine', '925 Sterling', '800'],
  PLATINUM: ['950 Platinum', '900 Platinum'],
}

const ORDER_STATUS_COLORS: Record<string, { bg: string; color: string; border: string }> = {
  DRAFT: { bg: 'rgba(148, 163, 184, 0.15)', color: '#94a3b8', border: 'rgba(148, 163, 184, 0.3)' },
  PENDING: { bg: 'rgba(148, 163, 184, 0.15)', color: '#94a3b8', border: 'rgba(148, 163, 184, 0.3)' },
  ASSIGNED: { bg: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6', border: 'rgba(59, 130, 246, 0.3)' },
  SUBMITTED: { bg: 'rgba(59, 130, 246, 0.15)', color: '#3b82f6', border: 'rgba(59, 130, 246, 0.3)' },
  APPROVED: { bg: 'rgba(99, 102, 241, 0.15)', color: '#818cf8', border: 'rgba(99, 102, 241, 0.3)' },
  IN_PROGRESS: { bg: 'rgba(234, 179, 8, 0.15)', color: '#eab308', border: 'rgba(234, 179, 8, 0.3)' },
  IN_QC: { bg: 'rgba(168, 85, 247, 0.15)', color: '#c084fc', border: 'rgba(168, 85, 247, 0.3)' },
  PARTIALLY_COMPLETED: { bg: 'rgba(234, 179, 8, 0.15)', color: '#eab308', border: 'rgba(234, 179, 8, 0.3)' },
  ON_HOLD: { bg: 'rgba(249, 115, 22, 0.15)', color: '#f97316', border: 'rgba(249, 115, 22, 0.3)' },
  COMPLETED: { bg: 'rgba(34, 197, 94, 0.15)', color: '#22c55e', border: 'rgba(34, 197, 94, 0.3)' },
  REJECTED: { bg: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', border: 'rgba(239, 68, 68, 0.3)' },
  CANCELLED: { bg: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', border: 'rgba(239, 68, 68, 0.3)' },
}

const PRIORITY_COLORS: Record<string, { bg: string; color: string }> = {
  LOW: { bg: 'rgba(148, 163, 184, 0.12)', color: '#94a3b8' },
  MEDIUM: { bg: 'rgba(59, 130, 246, 0.12)', color: '#60a5fa' },
  HIGH: { bg: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' },
  URGENT: { bg: 'rgba(239, 68, 68, 0.15)', color: '#f87171' },
}

import {
  MANUFACTURING_STAGES,
  getProductionOrderStageInfo,
  type ManufacturingStageInfo,
} from './manufacturingStageUtils'
export { MANUFACTURING_STAGES, getProductionOrderStageInfo, type ManufacturingStageInfo }

function resolveMediaUrl(url?: string | null): string {
  if (!url) return ''
  if (url.startsWith('blob:') || url.startsWith('data:') || url.startsWith('http://') || url.startsWith('https://')) {
    return url
  }
  const apiBase = import.meta.env.VITE_API_BASE_URL || '/api/v1'
  const backendOrigin = apiBase.startsWith('http') ? apiBase.replace(/\/api\/v1\/?$/, '') : ''
  return `${backendOrigin}${url.startsWith('/') ? '' : '/'}${url}`
}

function PageForm({ children, onSubmit, onCancel, submitting, disabled = false, submitLabel = 'Save' }: {
  children: ReactNode
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onCancel: () => void
  submitting: boolean
  disabled?: boolean
  submitLabel?: string
}) {
  return (
    <form onSubmit={onSubmit} className="data-table-wrap" style={{ padding: 18, display: 'grid', gap: 14 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
        {children}
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn btn-primary btn-sm" disabled={submitting || disabled}>
          {submitting ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  )
}

function TextField({
  label,
  name,
  type = 'text',
  required = false,
  min,
  step,
  defaultValue,
  value,
  onChange,
  placeholder,
}: {
  label: string
  name: string
  type?: string
  required?: boolean
  min?: number
  step?: number
  defaultValue?: string
  value?: string
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void
  placeholder?: string
}) {
  return (
    <label style={{ display: 'grid', gap: 5, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
      {label}
      <input
        className="input"
        name={name}
        type={type}
        required={required}
        min={min}
        step={step}
        {...(value !== undefined ? { value: value ?? '' } : { defaultValue })}
        onChange={onChange}
        placeholder={placeholder}
      />
    </label>
  )
}

function SelectField({
  label,
  name,
  options,
  required = false,
  defaultValue,
  value,
  onChange,
  disabled = false,
  placeholder = 'Select…',
}: {
  label: string
  name: string
  options: Option[]
  required?: boolean
  defaultValue?: string
  value?: string
  onChange?: (e: React.ChangeEvent<HTMLSelectElement>) => void
  disabled?: boolean
  placeholder?: string
}) {
  return (
    <label style={{ display: 'grid', gap: 5, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
      {label}
      <select
        className="input"
        name={name}
        required={required}
        value={value}
        defaultValue={value !== undefined ? undefined : (defaultValue ?? '')}
        onChange={onChange}
        disabled={disabled}
      >
        <option value="">{placeholder}</option>
        {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  )
}

function DataTable({
  rows,
  columns,
  emptyMessage,
  showFilters = true,
  scrollbarLabel = 'Manufacturing table horizontal scrollbar',
  tableLabel = 'Manufacturing data table',
}: {
  rows: Row[]
  columns: Column[]
  emptyMessage: string
  showFilters?: boolean
  scrollbarLabel?: string
  tableLabel?: string
}) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(0)
  const pageSize = 10
  const hasStatus = showFilters && rows.some(row => row.status !== undefined)
  const statuses = [...new Set(rows.map(row => String(row.status ?? '')).filter(Boolean))]
  const filtered = useMemo(() => rows.filter(row => {
    const matchesText = !query || Object.values(row).some(value => shown(value).toLowerCase().includes(query.toLowerCase()))
    return matchesText && (!status || String(row.status ?? '') === status)
  }), [rows, query, status])
  const pages = Math.ceil(filtered.length / pageSize)
  const visible = filtered.slice(page * pageSize, (page + 1) * pageSize)

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 12, minWidth: 0 }}>
      {showFilters && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <label style={{ position: 'relative', flex: '1 1 260px' }}>
          <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--color-muted-foreground)' }} />
          <input className="input" aria-label="Search records" placeholder="Search records…" value={query} onChange={event => { setQuery(event.target.value); setPage(0) }} style={{ paddingLeft: 32 }} />
        </label>
        {hasStatus && (
          <select className="input" aria-label="Filter by status" value={status} onChange={event => { setStatus(event.target.value); setPage(0) }} style={{ width: 190 }}>
            <option value="">All statuses</option>
            {statuses.map(value => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}
          </select>
        )}
      </div>}
      {visible.length === 0 ? <EmptyState message={emptyMessage} /> : (
        <>
          <div
            data-testid="manufacturing-table-region"
            role="region"
            aria-label={tableLabel}
            style={{ width: '100%', minWidth: 0, maxWidth: '100%', boxSizing: 'border-box', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden', position: 'relative', display: 'flex', flexDirection: 'column' }}
          >
            <StickyTableContainer
              maxHeight="calc(100dvh - 300px)"
              stickyMode="auto"
              scrollbarLabel={scrollbarLabel}
              hideNativeScrollbar
              style={{ border: 'none', borderRadius: 0, background: 'transparent' }}
            >
              <table className="data-table" style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'separate', borderSpacing: 0 }}>
                <thead>
                  <tr>
                    {columns.map((column, index) => {
                      const isStickyLeft = index === 0
                      const isStickyRight = index === columns.length - 1 && column.label === 'Actions'
                      return (
                        <th
                          key={column.label}
                          style={{
                            ...thStyle,
                            position: 'sticky',
                            top: 0,
                            zIndex: isStickyLeft || isStickyRight ? 4 : 3,
                            borderBottom: '1px solid var(--color-border)',
                            cursor: 'default',
                            ...(isStickyLeft
                              ? {
                                  left: 0,
                                  borderRight: '1px solid var(--color-border)',
                                  boxShadow: '4px 0 8px -2px rgba(0, 0, 0, 0.16)',
                                }
                              : {}),
                            ...(isStickyRight
                              ? {
                                  right: 0,
                                  textAlign: 'right',
                                  borderLeft: '1px solid var(--color-border)',
                                  boxShadow: '-4px 0 8px -2px rgba(0, 0, 0, 0.16)',
                                }
                              : {}),
                          }}
                        >
                          {column.label}
                        </th>
                      )
                    })}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row, index) => (
                    <tr key={String(row.id ?? row.orderNumber ?? row.jobCardNumber ?? index)}>
                      {columns.map((column, columnIndex) => {
                        const isStickyLeft = columnIndex === 0
                        const isStickyRight = columnIndex === columns.length - 1 && column.label === 'Actions'
                        return (
                          <td
                            key={column.label}
                            style={{
                              ...tdStyle,
                              ...(isStickyLeft
                                ? {
                                    position: 'sticky',
                                    left: 0,
                                    zIndex: 2,
                                    background: 'var(--color-card, #1e293b)',
                                    borderRight: '1px solid var(--color-border)',
                                    boxShadow: '4px 0 8px -2px rgba(0, 0, 0, 0.16)',
                                  }
                                : {}),
                              ...(isStickyRight
                                ? {
                                    position: 'sticky',
                                    right: 0,
                                    zIndex: 2,
                                    background: 'var(--color-card, #1e293b)',
                                    borderLeft: '1px solid var(--color-border)',
                                    boxShadow: '-4px 0 8px -2px rgba(0, 0, 0, 0.16)',
                                  }
                                : {}),
                            }}
                          >
                            {column.render(row)}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </StickyTableContainer>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
            <span>{filtered.length} record{filtered.length === 1 ? '' : 's'}</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button className="btn btn-secondary btn-sm" disabled={page === 0} onClick={() => setPage(current => current - 1)}>Previous</button>
              <span>{pages ? page + 1 : 0} / {pages}</span>
              <button className="btn btn-secondary btn-sm" disabled={page + 1 >= pages} onClick={() => setPage(current => current + 1)}>Next</button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

const thStyle: React.CSSProperties = {
  textAlign: 'left', padding: '10px 12px', fontSize: 11, fontWeight: 600, textTransform: 'uppercase',
  color: 'var(--color-muted-foreground)', background: 'hsl(var(--muted))', whiteSpace: 'nowrap',
}
const tdStyle: React.CSSProperties = {
  padding: '10px 12px', fontSize: 13, borderTop: '1px solid var(--color-border)', whiteSpace: 'nowrap',
}

export function ManufacturingWorkspace() {
  const location = useLocation()
  const { pathname } = location
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const section = sectionForPath(pathname)

  const queryParams = useMemo(() => new URLSearchParams(location.search), [location.search])
  const routeOrderId = queryParams.get('orderId') || queryParams.get('productionOrderId') || (location.state as any)?.orderId || (location.state as any)?.productionOrderId
  const [rows, setRows] = useState<Row[]>([])
  const [orders, setOrders] = useState<ManufacturingOrderRecord[]>([])
  const [jobCards, setJobCards] = useState<JobCardRecord[]>([])
  const [boms, setBoms] = useState<BillOfMaterialRecord[]>([])
  const [productOptions, setProductOptions] = useState<Option[]>([])
  const [recoveryProductOptions, setRecoveryProductOptions] = useState<Option[]>([])
  const [warehouseOptions, setWarehouseOptions] = useState<Option[]>([])
  const [sourceWarehouseOptions, setSourceWarehouseOptions] = useState<Option[]>([])
  const [targetWarehouseOptions, setTargetWarehouseOptions] = useState<Option[]>([])
  const [inventoryItemOptions, setInventoryItemOptions] = useState<Option[]>([])
  const [employeeOptions, setEmployeeOptions] = useState<Option[]>([])
  const [metrics, setMetrics] = useState<ManufacturingMetrics | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [materialAction, setMaterialAction] = useState<'issue' | 'return'>('issue')
  const [saving, setSaving] = useState(false)
  const [actionError, setActionError] = useState('')
  const [outputRequestKey, setOutputRequestKey] = useState('')
  const [issueRequestKey, setIssueRequestKey] = useState('')
  const [returnRequestKey, setReturnRequestKey] = useState('')
  const [wastageRequestKey, setWastageRequestKey] = useState('')
  const [completingJobCard, setCompletingJobCard] = useState<Row | null>(null)
  const [bomItemCount, setBomItemCount] = useState(1)
  const [bomItemTypes, setBomItemTypes] = useState<Record<number, string>>({ 0: 'METAL' })
  const [bomItemMetals, setBomItemMetals] = useState<Record<number, string>>({ 0: 'GOLD' })
  const [bomItemPurities, setBomItemPurities] = useState<Record<number, string>>({ 0: '22K (916)' })

  // BOM Form State & Auto-Name Generation
  const [formBomName, setFormBomName] = useState('')
  const [formBomProductId, setFormBomProductId] = useState('')
  const [isBomNameManuallyEdited, setIsBomNameManuallyEdited] = useState(false)
  const [availableProducts, setAvailableProducts] = useState<Array<{ id: string; name: string; sku?: string }>>([])

  const handleBomProductChange = (productId: string) => {
    setFormBomProductId(productId)
    let productName = ''
    if (productId) {
      const found = availableProducts.find(p => p.id === productId)
      if (found?.name) {
        productName = found.name
      } else {
        const opt = productOptions.find(o => o.value === productId)
        if (opt?.label) {
          productName = extractProductNameFromOption(opt.label)
        }
      }
    }
    const nextName = getNextBomNameOnProductChange({
      currentBomName: formBomName,
      isManuallyEdited: isBomNameManuallyEdited,
      newProductName: productName,
    })
    setFormBomName(nextName)
  }

  const handleBomNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newVal = e.target.value
    setFormBomName(newVal)
    if (newVal.trim() === '') {
      setIsBomNameManuallyEdited(false)
    } else {
      setIsBomNameManuallyEdited(true)
    }
  }

  // Auto-Fill State for Manufacturing Forms (Materials, Outputs, Wastage)
  const [formSelectedOrderId, setFormSelectedOrderId] = useState<string>('')
  const [formSelectedJobCardId, setFormSelectedJobCardId] = useState<string>('')
  const [formSelectedOrderMaterialId, setFormSelectedOrderMaterialId] = useState<string>('')
  const [formSelectedInventoryItemId, setFormSelectedInventoryItemId] = useState<string>('')
  const [formWarehouseId, setFormWarehouseId] = useState<string>('')
  const [formProductId, setFormProductId] = useState<string>('')
  const [formMetalType, setFormMetalType] = useState<string>('GOLD')
  const [formPurity, setFormPurity] = useState<string>('22K (916)')
  const [formItemType, setFormItemType] = useState<string>('GOLD_DUST')
  const [formQuantity, setFormQuantity] = useState<number>(1)
  const [formGrossWeight, setFormGrossWeight] = useState<number>(0)
  const [formNetWeight, setFormNetWeight] = useState<number>(0)
  const [formFineWeight, setFormFineWeight] = useState<number>(0)
  const [formStoneWeight, setFormStoneWeight] = useState<number>(0)
  const [formExpectedRecoveryWeight, setFormExpectedRecoveryWeight] = useState<number>(0)
  const [formActualRecoveryWeight, setFormActualRecoveryWeight] = useState<number>(0)
  const [formEstimatedValue, setFormEstimatedValue] = useState<number>(0)
  const [formQcStatus, setFormQcStatus] = useState<string>('APPROVED')
  const [formSelectedIssueTransactionId, setFormSelectedIssueTransactionId] = useState<string>('')
  const [materialTransactions, setMaterialTransactions] = useState<ManufacturingMaterialTransactionRecord[]>([])
  const [materialFilterType, setMaterialFilterType] = useState<'ALL' | 'PRODUCTION_ISSUE' | 'PRODUCTION_RETURN'>('ALL')
  const [materialSearch, setMaterialSearch] = useState<string>('')

  // Available raw inventory items with weight & stock details
  const [rawInventoryItems, setRawInventoryItems] = useState<any[]>([])
  // Metal rates map for auto-valuing scrap/wastage
  const [metalRatesMap, setMetalRatesMap] = useState<Record<string, number>>({
    '24K': 7870,
    '22K': 7250,
    '18K': 5900,
    '14K': 4620,
    'SILVER': 95,
    'PLATINUM': 3450,
  })

  useEffect(() => {
    if (!formOpen) {
      setFormSelectedOrderId('')
      setFormSelectedJobCardId('')
      setFormSelectedOrderMaterialId('')
      setFormSelectedInventoryItemId('')
      setFormWarehouseId('')
      setFormProductId('')
      setFormGrossWeight(0)
      setFormNetWeight(0)
      setFormFineWeight(0)
      setFormStoneWeight(0)
      setFormExpectedRecoveryWeight(0)
      setFormActualRecoveryWeight(0)
      setFormEstimatedValue(0)
      setFormQuantity(1)
      setFormBomName('')
      setFormBomProductId('')
      setIsBomNameManuallyEdited(false)
    }
  }, [formOpen, section])

  // Status, Search, Priority & Customer Filters for Orders View
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [orderSearch, setOrderSearch] = useState<string>('')
  const [orderPriorityFilter, setOrderPriorityFilter] = useState<string>('ALL')
  const [orderKarigarFilter, setOrderKarigarFilter] = useState<string>('ALL')
  const [orderCustomerFilter, setOrderCustomerFilter] = useState<string>('ALL')
  const [orderViewMode, setOrderViewMode] = useState<'cards' | 'table'>('table')
  const [orderPage, setOrderPage] = useState<number>(0)
  const orderPageSize = 12

  // Selected Order for Dossier Inspection
  const [selectedOrderForDossier, setSelectedOrderForDossier] = useState<ManufacturingOrderRecord | null>(null)
  const [dossierTab, setDossierTab] = useState<'overview' | 'references' | 'materials' | 'job-cards' | 'outputs' | 'costing'>('overview')

  // Selected Job Card for Dossier & Filter States
  const [selectedJobCardForDossier, setSelectedJobCardForDossier] = useState<any | null>(null)
  const [reassigningJobCard, setReassigningJobCard] = useState<Row | null>(null)
  const [jobCardStatusFilter, setJobCardStatusFilter] = useState<string>('ALL')
  const [jobCardKarigarFilter, setJobCardKarigarFilter] = useState<string>('ALL')
  const [jobCardSearch, setJobCardSearch] = useState<string>('')

  // Custom Bespoke Design References & Requirements State
  const [stagedReferences, setStagedReferences] = useState<Array<{
    id: string
    file?: File
    fileName: string
    fileSize: number
    fileType: 'IMAGE' | 'VIDEO'
    mimeType: string
    previewUrl: string
    uploadStatus: 'ready' | 'uploading' | 'uploaded' | 'error'
    serverUrl?: string
    error?: string
  }>>([])
  const [designDescription, setDesignDescription] = useState('')
  const [customerRequirements, setCustomerRequirements] = useState('')
  const [specialDesignInstructions, setSpecialDesignInstructions] = useState('')
  const [referenceNotes, setReferenceNotes] = useState('')
  const [submitActionType, setSubmitActionType] = useState<'draft' | 'submit'>('draft')
  const [activeMediaPreview, setActiveMediaPreview] = useState<{ url: string; type: 'IMAGE' | 'VIDEO'; name: string } | null>(null)
  const imageInputRef = useRef<HTMLInputElement | null>(null)
  const videoInputRef = useRef<HTMLInputElement | null>(null)

  const stagedImages = useMemo(() => stagedReferences.filter((r) => r.fileType === 'IMAGE'), [stagedReferences])
  const stagedVideos = useMemo(() => stagedReferences.filter((r) => r.fileType === 'VIDEO'), [stagedReferences])

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, forcedType?: 'IMAGE' | 'VIDEO') => {
    const files = e.target.files
    if (!files || files.length === 0) return

    const allowedImageExts = ['.jpg', '.jpeg', '.png', '.webp']
    const allowedVideoExts = ['.mp4', '.mov', '.webm', '.m4v', '.mkv']

    const newStaged: typeof stagedReferences = []
    Array.from(files).forEach((file) => {
      const ext = `.${file.name.split('.').pop()?.toLowerCase()}`
      const isImage = (file.type && file.type.startsWith('image/')) || allowedImageExts.includes(ext)
      const isVideo = (file.type && file.type.startsWith('video/')) || allowedVideoExts.includes(ext)

      if (forcedType === 'IMAGE' && !isImage) {
        toast.error(`"${file.name}" is not a supported image format. Please select JPG, PNG, or WEBP images.`)
        return
      }

      if (forcedType === 'VIDEO' && !isVideo) {
        toast.error(`"${file.name}" is not a supported video format. Please select MP4, MOV, or WEBM videos.`)
        return
      }

      if (!isImage && !isVideo) {
        toast.error(`Invalid file format: "${file.name}". Only JPG, PNG, WEBP images and MP4, MOV, WEBM videos are allowed.`)
        return
      }

      if (file.size > 100 * 1024 * 1024) {
        toast.error(`File "${file.name}" exceeds maximum allowed limit of 100MB.`)
        return
      }

      const fileType = isVideo ? 'VIDEO' : 'IMAGE'
      const previewUrl = URL.createObjectURL(file)
      newStaged.push({
        id: `ref_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        file,
        fileName: file.name,
        fileSize: file.size,
        fileType,
        mimeType: file.type || (isVideo ? 'video/mp4' : 'image/jpeg'),
        previewUrl,
        uploadStatus: 'ready',
      })
    })

    if (newStaged.length > 0) {
      setStagedReferences(prev => [...prev, ...newStaged])
      toast.success(`Added ${newStaged.length} reference file${newStaged.length > 1 ? 's' : ''}.`)
    }
    e.target.value = ''
  }

  const removeStagedReference = (id: string) => {
    setStagedReferences(prev => {
      const target = prev.find(r => r.id === id)
      if (target?.previewUrl && target.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(target.previewUrl)
      }
      return prev.filter(r => r.id !== id)
    })
  }

  const resetBespokeForm = () => {
    stagedReferences.forEach(r => {
      if (r.previewUrl && r.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(r.previewUrl)
      }
    })
    setStagedReferences([])
    setDesignDescription('')
    setCustomerRequirements('')
    setSpecialDesignInstructions('')
    setReferenceNotes('')
  }

  // Direct Action Modal States
  const [activeIssueOrder, setActiveIssueOrder] = useState<ManufacturingOrderRecord | null>(null)
  const [activeReturnOrder, setActiveReturnOrder] = useState<ManufacturingOrderRecord | null>(null)
  const [activeReceiveOrder, setActiveReceiveOrder] = useState<ManufacturingOrderRecord | null>(null)
  const [activeJobCardOrder, setActiveJobCardOrder] = useState<ManufacturingOrderRecord | null>(null)
  const [jobCardOrderLoading, setJobCardOrderLoading] = useState<boolean>(false)
  const [activeJobCardRemainingQty, setActiveJobCardRemainingQty] = useState<number>(0)
  const [activeJobCardTotalAssigned, setActiveJobCardTotalAssigned] = useState<number>(0)
  const [activeJobCardPlannedQty, setActiveJobCardPlannedQty] = useState<number>(1)
  const [selectedJobCardOperation, setSelectedJobCardOperation] = useState<string>('Casting')
  const [formOperation, setFormOperation] = useState<string>('Casting')
  const [formRemainingJobCardQuantity, setFormRemainingJobCardQuantity] = useState<number | null>(null)
  const [formAssignedJobCardQuantity, setFormAssignedJobCardQuantity] = useState<number | null>(null)
  const [orderToCancel, setOrderToCancel] = useState<ManufacturingOrderRecord | null>(null)
  const [orderToComplete, setOrderToComplete] = useState<ManufacturingOrderRecord | null>(null)
  const [cancelOrderReason, setCancelOrderReason] = useState<string>('')

  // Tag Printing Modal Target
  const [printTagTarget, setPrintTagTarget] = useState<any | null>(null)

  // Create Order Enhanced Form State
  const [orderMode, setOrderMode] = useState<'bespoke' | 'catalog' | 'sales_order'>('bespoke')
  const [eligibleSalesOrders, setEligibleSalesOrders] = useState<SalesOrder[]>([])
  const [selectedSalesOrderId, setSelectedSalesOrderId] = useState<string>('')
  const [selectedSalesOrderItemId, setSelectedSalesOrderItemId] = useState<string>('')
  const [selectedSalesOrderCustomer, setSelectedSalesOrderCustomer] = useState<{ id: string; name: string } | null>(null)
  const [selectedMetal, setSelectedMetal] = useState<string>('GOLD')
  const [selectedPurity, setSelectedPurity] = useState<string>('22K (916)')
  const [plannedGrossWeight, setPlannedGrossWeight] = useState<number>(25.0)
  const [plannedNetWeight, setPlannedNetWeight] = useState<number>(25.0)
  const [rawVaultBalance, setRawVaultBalance] = useState<number>(150.0)
  const [selectedBomId, setSelectedBomId] = useState<string>('')
  const [orderQuantity, setOrderQuantity] = useState<number>(1)
  const [selectedProductId, setSelectedProductId] = useState<string>('')
  const [selectedCategory, setSelectedCategory] = useState<string>('Necklace')
  const [customCategory, setCustomCategory] = useState<string>('')

  // Initial Labour Rate per piece (Mandatory)
  const [orderLabourRate, setOrderLabourRate] = useState<string>('150')
  // Multi-Vault Selection for Production Order
  const [selectedSourceVaultIds, setSelectedSourceVaultIds] = useState<string[]>([])
  // BOM Material Products Map (item index -> selected productId)
  const [bomItemProductIds, setBomItemProductIds] = useState<Record<number, string>>({})
  // All active warehouses list with full metadata
  const [rawWarehousesList, setRawWarehousesList] = useState<Warehouse[]>([])

  const selectedBom = useMemo(() => {
    return (boms || []).find(b => b.id === selectedBomId) || null
  }, [boms, selectedBomId])

  // Automatically detect compatible source vaults based on selected BOM materials & live inventory
  const autoFetchedVaultsForBom = useMemo(() => {
    if (!selectedBom || !selectedBom.items || selectedBom.items.length === 0) return []

    const requiredProductIds = new Set(selectedBom.items.map(i => (i as any).productId || (i as any).materialProductId).filter(Boolean))
    const requiredMetals = new Set(selectedBom.items.map(i => (i.metalType || '').toUpperCase()).filter(Boolean))

    const isRawMetal = (name: string) => {
      const n = name.toLowerCase()
      if (/(showroom|finished|retail|counter|display|showcase|kiosk|floor|locker|safe custody)/i.test(n)) return false
      return /(raw|bullion|metal|melting|refining|workshop|karigar|foundry|casting|scrap|vault)/i.test(n)
    }

    const matchingItems = rawInventoryItems.filter(item => {
      if (item.status !== 'IN_STOCK' || Number(item.grossWeight || 0) <= 0) return false
      const matchesProd = item.productId && requiredProductIds.has(item.productId)
      const matchesMet = item.metalType && requiredMetals.has(item.metalType.toUpperCase())
      const nameMatches = Array.from(requiredMetals).some(m => (item.name ?? '').toUpperCase().includes(m))
      return matchesProd || matchesMet || nameMatches
    })

    const warehouseStockMap = new Map<string, { id: string; name: string; availableWeight: number; itemCount: number; matchedMaterials: string[] }>()

    for (const item of matchingItems) {
      if (!item.warehouseId) continue
      const wh = rawWarehousesList.find(w => w.id === item.warehouseId)
      const whName = wh?.name || item.warehouse?.name || 'Vault'
      if (!isRawMetal(whName)) continue

      const current = warehouseStockMap.get(item.warehouseId) || {
        id: item.warehouseId,
        name: whName,
        availableWeight: 0,
        itemCount: 0,
        matchedMaterials: [],
      }
      current.availableWeight += Number(item.grossWeight || 0)
      current.itemCount += 1
      const matLabel = item.name || item.itemCode
      if (!current.matchedMaterials.includes(matLabel)) {
        current.matchedMaterials.push(matLabel)
      }
      warehouseStockMap.set(item.warehouseId, current)
    }

    return Array.from(warehouseStockMap.values())
  }, [selectedBom, rawInventoryItems, rawWarehousesList])

  const bomCalculatedRequirements = useMemo(() => {
    if (!selectedBom || !selectedBom.items || selectedBom.items.length === 0) return null
    const baseTargetQty = Number(selectedBom.targetQuantity) || 1
    const ratio = (orderQuantity || 1) / baseTargetQty
    const components = selectedBom.items.map(item => {
      const expQty = (Number(item.quantity) || 0) * ratio
      const expWeight = (Number(item.expectedWeight) || 0) * ratio
      const cost = (Number(item.estimatedCost) || 0) * expQty
      return {
        ...item,
        scaledQuantity: expQty,
        scaledWeight: expWeight,
        scaledCost: cost,
      }
    })
    const totalMetalWeight = components
      .filter(c => c.itemType === 'METAL')
      .reduce((sum, c) => sum + c.scaledWeight, 0)
    const totalStoneWeight = components
      .filter(c => ['DIAMOND', 'GEMSTONE'].includes(c.itemType))
      .reduce((sum, c) => sum + c.scaledWeight, 0)
    const totalEstimatedCost = components.reduce((sum, c) => sum + c.scaledCost, 0)
    return {
      components,
      totalMetalWeight,
      totalStoneWeight,
      totalWeight: totalMetalWeight + totalStoneWeight,
      totalEstimatedCost,
    }
  }, [selectedBom, orderQuantity])

  const handleBomChange = (bomId: string) => {
    setSelectedBomId(bomId)
    const found = (boms || []).find(b => b.id === bomId)
    if (found) {
      const baseTarget = Number(found.targetQuantity) || 1
      const ratio = (orderQuantity || 1) / baseTarget
      const metalWt = (Number(found.estimatedMetalWeight) || 0) * ratio
      const stoneWt = (Number(found.estimatedStoneWeight) || 0) * ratio
      const totalWt = metalWt + stoneWt
      if (totalWt > 0) {
        setPlannedGrossWeight(Number(totalWt.toFixed(3)))
        setPlannedNetWeight(Number((metalWt || totalWt).toFixed(3)))
      }
      if (found.productId && orderMode === 'catalog') {
        setSelectedProductId(found.productId)
      }

      // Automatically auto-fetch compatible source vaults
      const requiredProductIds = new Set((found.items || []).map(i => i.productId).filter(Boolean))
      const requiredMetals = new Set((found.items || []).map(i => (i.metalType || '').toUpperCase()).filter(Boolean))

      const matchingVaultIds = new Set<string>()
      for (const item of rawInventoryItems) {
        if (item.status !== 'IN_STOCK' || Number(item.grossWeight || 0) <= 0 || !item.warehouseId) continue
        const matchesProd = item.productId && requiredProductIds.has(item.productId)
        const matchesMet = item.metalType && requiredMetals.has(item.metalType.toUpperCase())
        const nameMatches = Array.from(requiredMetals).some(m => (item.name ?? '').toUpperCase().includes(m))
        if (matchesProd || matchesMet || nameMatches) {
          const wh = rawWarehousesList.find(w => w.id === item.warehouseId)
          const whName = wh?.name || item.warehouse?.name || ''
          if (!/(showroom|finished|retail|counter|display|showcase|kiosk|floor|locker|safe custody)/i.test(whName)) {
            matchingVaultIds.add(item.warehouseId)
          }
        }
      }

      if (matchingVaultIds.size > 0) {
        setSelectedSourceVaultIds(Array.from(matchingVaultIds))
      } else if (sourceWarehouseOptions.length > 0 && selectedSourceVaultIds.length === 0) {
        setSelectedSourceVaultIds([sourceWarehouseOptions[0].value])
      }
    }
  }

  const handleQuantityChange = (newQty: number) => {
    const qty = Math.max(1, newQty)
    setOrderQuantity(qty)
    if (selectedBom) {
      const baseTarget = Number(selectedBom.targetQuantity) || 1
      const ratio = qty / baseTarget
      const metalWt = (Number(selectedBom.estimatedMetalWeight) || 0) * ratio
      const stoneWt = (Number(selectedBom.estimatedStoneWeight) || 0) * ratio
      const totalWt = metalWt + stoneWt
      if (totalWt > 0) {
        setPlannedGrossWeight(Number(totalWt.toFixed(3)))
        setPlannedNetWeight(Number((metalWt || totalWt).toFixed(3)))
      }
    }
  }

  const handleSelectSalesOrderItem = useCallback((soId: string, itemId: string) => {
    const so = eligibleSalesOrders.find(o => o.id === soId)
    if (!so) return
    const item = so.items?.find(i => i.id === itemId) || so.items?.[0]
    if (!item) return

    setSelectedSalesOrderId(so.id)
    setSelectedSalesOrderItemId(item.id)

    const customerName = so.customer
      ? `${so.customer.firstName} ${so.customer.lastName || ''}`.trim()
      : 'Direct Customer'
    setSelectedSalesOrderCustomer({ id: so.customerId, name: customerName })

    if (item.product?.id) {
      setSelectedProductId(item.product.id)
    }

    const itemName = item.description || item.product?.name || 'Custom Jewellery Item'

    const foundCat = JEWELLERY_CATEGORIES.find(c => itemName.toLowerCase().includes(c.toLowerCase()))
    if (foundCat) {
      setSelectedCategory(foundCat)
    } else {
      setSelectedCategory('Other')
      setCustomCategory(itemName)
    }

    const metalType = (item.purity?.toLowerCase().includes('silver') ? 'SILVER' : item.purity?.toLowerCase().includes('plat') ? 'PLATINUM' : 'GOLD')
    setSelectedMetal(metalType)
    if (item.purity) {
      const matchPurity = (PURITY_OPTIONS[metalType] || []).find(p => p.toLowerCase().includes(item.purity!.toLowerCase()))
      if (matchPurity) setSelectedPurity(matchPurity)
    }

    const qty = Math.max(1, Math.round(Number(item.quantity || 1)))
    setOrderQuantity(qty)

    const grossWt = Number(item.grossWeight || 0)
    if (grossWt > 0) {
      setPlannedGrossWeight(grossWt)
      setPlannedNetWeight(grossWt)
    }

    setCustomerRequirements(`Customer: ${customerName} (${so.customer?.mobile || 'N/A'}). Sales Order: ${so.orderNumber}. Item: ${itemName}`)
    setReferenceNotes(`Linked Sales Order: ${so.orderNumber}, Item: ${item.id}`)

    const matchingBom = (boms || []).find(b =>
      (item.product?.id && b.productId === item.product.id) ||
      b.notes?.includes(`[SO-ITEM: ${item.id}]`) ||
      b.name.toLowerCase().includes(itemName.toLowerCase())
    )
    if (matchingBom) {
      handleBomChange(matchingBom.id)
    }
  }, [eligibleSalesOrders, boms])

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      if (section === 'dashboard') {
        const [stats, allOrders] = await Promise.all([
          manufacturingApi.getMetrics(),
          manufacturingApi.getOrders().catch(() => []),
        ])
        setMetrics(stats)
        setOrders(allOrders || [])
        return
      }

      if (section === 'orders') {
        const [records, bomRecords] = await Promise.all([
          manufacturingApi.getOrders().catch(() => []),
          manufacturingApi.getBoms().catch(() => []),
        ])
        setOrders(records || [])
        setBoms(bomRecords || [])
        setRows(toRows(records || []))
      } else if (section === 'boms') {
        const records = await manufacturingApi.getBoms().catch(() => [])
        setBoms(records || [])
        setRows(toRows(records || []))
      } else if (section === 'job-cards') {
        const [records, allOrders] = await Promise.all([manufacturingApi.getJobCards(), manufacturingApi.getOrders()])
        setOrders(allOrders)
        setJobCards(records)
        setRows(toRows(records.map(card => ({
          ...card,
          id: card.id,
          jobCardNumber: card.jobCardNumber,
          manufacturingOrderNumber: card.manufacturingOrder?.orderNumber ?? allOrders.find(o => o.id === card.manufacturingOrderId)?.orderNumber ?? card.manufacturingOrderId,
          productName: (card.product as any)?.name ?? (card.manufacturingOrder as any)?.product?.name ?? parseOrderNotes((card.manufacturingOrder as any)?.notes?.toString()).designName ?? 'Finished Jewellery',
          employeeName: card.karigar ? (card.karigar.artisanType === 'EXTERNAL_ARTISAN' ? `External Artisan: ${card.karigar.workshopName ? `${card.karigar.name} (${card.karigar.workshopName})` : card.karigar.name}` : (card.karigar.artisanType === 'CONTRACT_WORKER' ? `Contract Worker: ${card.karigar.name}` : `Karigar: ${card.karigar.name}`)) : (card.employee ? `Permanent Employee (HR): ${card.employee.name ?? `${card.employee.firstName ?? ''} ${card.employee.lastName ?? ''}`.trim()}` : 'Unassigned'),
        }))))
      } else if (section === 'materials') {
        const [transactions, allOrders, cards] = await Promise.all([
          manufacturingApi.getMaterialTransactions(),
          manufacturingApi.getOrders(),
          manufacturingApi.getJobCards(),
        ])
        setOrders(allOrders)
        setJobCards(cards)
        const effectiveTx = transactions.length > 0 ? transactions : allOrders.flatMap(o => (o.materialTransactions || []).map((t: any) => ({ ...t, manufacturingOrder: o })))
        setMaterialTransactions(effectiveTx)
        setRows(effectiveTx.map((transaction: any) => ({
          ...transaction,
          id: transaction.id,
          orderNumber: transaction.manufacturingOrder?.orderNumber ?? allOrders.find(o => o.id === transaction.manufacturingOrderId)?.orderNumber ?? null,
          purity: transaction.inventoryItem?.purity ?? (transaction.product as any)?.purity ?? (transaction.orderMaterial as any)?.purity ?? '22K (916)',
          material: transaction.product?.name ?? transaction.inventoryItem?.name ?? (transaction.orderMaterial as any)?.description ?? 'Raw Bullion / Metal',
          warehouse: transaction.warehouse?.name ?? 'Main Showroom Vault',
          employee: transaction.jobCard?.employee
            ? (transaction.jobCard.employee.name ?? `${transaction.jobCard.employee.firstName ?? ''} ${transaction.jobCard.employee.lastName ?? ''}`.trim())
            : transaction.performedByUserId,
        })))
      } else if (section === 'outputs') {
        const [records, allOrders] = await Promise.all([manufacturingApi.getProductionOutputs(), manufacturingApi.getOrders()])
        setOrders(allOrders)
        const cards = await manufacturingApi.getJobCards()
        setRows(toRows(records.map(record => ({
          ...record,
          manufacturingOrderId: allOrders.find(order => order.id === record.manufacturingOrderId)?.orderNumber ?? record.manufacturingOrderId,
          jobCardId: record.jobCard?.jobCardNumber ?? record.jobCardId,
        }))))
        setJobCards(cards)
      } else if (section === 'wastage') {
        const [records, allOrders] = await Promise.all([manufacturingApi.getWastageRecoveries(), manufacturingApi.getOrders()])
        setOrders(allOrders)
        setRows(toRows(records.map(record => ({
          ...record,
          manufacturingOrderId: allOrders.find(order => order.id === record.manufacturingOrderId)?.orderNumber ?? record.manufacturingOrderId,
        }))))
      } else {
        const allOrders = await manufacturingApi.getOrders()
        setOrders(allOrders)
            const costingResults = await Promise.all(
              allOrders.map(async order => ({
                ...await manufacturingApi.getOrderCosting(order.id),
                orderNumber: order.orderNumber,
                totalMaterialCost: order.totalMaterialCost,
                totalLabourCost: order.totalLabourCost,
                totalOtherCost: order.totalOtherCost,
                totalCost: order.totalCost,
              }))
            )
            setRows(costingResults)
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load manufacturing data.')
    } finally {
      setLoading(false)
    }
  }, [section])

  useEffect(() => { void loadData() }, [loadData])

  useEffect(() => {
    setOrderPage(0)
  }, [statusFilter, orderPriorityFilter, orderKarigarFilter, orderCustomerFilter, orderSearch])

  // Automatically fetch confirmed Sales Orders for manufacturing creation
  useEffect(() => {
    if (section === 'orders' || formOpen) {
      salesApi.getOrders().then(ordersList => {
        setEligibleSalesOrders(ordersList || [])
      }).catch(() => {})
    }
  }, [section, formOpen])

  // Auto-open and prefill Production Order creation if navigated with Sales Order params
  useEffect(() => {
    const qAction = searchParams.get('action')
    const qSoId = searchParams.get('salesOrderId')
    const qItemId = searchParams.get('salesOrderItemId')
    if (qSoId || qAction === 'new_mo') {
      setFormOpen(true)
      if (qSoId) {
        setOrderMode('sales_order')
        setSelectedSalesOrderId(qSoId)
        if (qItemId) {
          setSelectedSalesOrderItemId(qItemId)
        }
        if (eligibleSalesOrders.length > 0) {
          handleSelectSalesOrderItem(qSoId, qItemId || '')
        }
      }
    }
  }, [searchParams, eligibleSalesOrders, handleSelectSalesOrderItem])

  // Unconditional load for qualified artisans and permanent HR karigars across all manufacturing tabs & modals
  useEffect(() => {
    let active = true
    Promise.allSettled([
      hrApi.getEmployees({ limit: '100', status: 'ACTIVE' }),
      karigarApi.list({ limit: '100', status: 'ACTIVE' }),
    ]).then(([empResult, krgResult]) => {
      if (!active) return
      const options: Option[] = []
      if (empResult.status === 'fulfilled') {
        const empList = Array.isArray(empResult.value)
          ? empResult.value
          : Array.isArray(empResult.value?.items)
            ? empResult.value.items
            : []
        for (const employee of empList) {
          const displayName = employee.name || `${employee.firstName ?? ''} ${employee.lastName ?? ''}`.trim() || employee.id
          options.push({
            value: `emp:${employee.id}`,
            label: `[Permanent Employee] ${displayName} (HR)`,
          })
        }
      }
      if (krgResult.status === 'fulfilled') {
        const krgList = Array.isArray(krgResult.value?.items)
          ? krgResult.value.items
          : Array.isArray(krgResult.value)
            ? krgResult.value
            : []
        for (const karigar of krgList) {
          const typeLabel = karigar.artisanType === 'EXTERNAL_ARTISAN' ? 'External Artisan' : 'Contract Worker'
          const artisanDisplay = karigar.artisanType === 'EXTERNAL_ARTISAN' && karigar.workshopName
            ? `${karigar.name} (${karigar.workshopName})`
            : karigar.name
          options.push({
            value: `krg:${karigar.id}`,
            label: `[${typeLabel}] ${karigar.code || karigar.id} — ${artisanDisplay} (${karigar.specialization || 'Artisan'})`,
          })
        }
      }
      if (options.length > 0) {
        setEmployeeOptions(options)
      }
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!formOpen && !activeIssueOrder && !activeReturnOrder && !activeReceiveOrder && !activeJobCardOrder && !selectedOrderForDossier && !reassigningJobCard && !['orders', 'materials', 'outputs', 'job-cards', 'boms', 'wastage', 'costing', 'dashboard'].includes(section)) return
    let active = true
    const requests: Promise<void>[] = []
    const needsProducts = ['orders', 'boms', 'outputs', 'wastage'].includes(section) || Boolean(activeReceiveOrder) || (Boolean(formOpen) && section !== 'materials' && section !== 'job-cards')
    const needsWarehouses = ['orders', 'materials', 'outputs', 'wastage', 'job-cards'].includes(section) || Boolean(activeIssueOrder) || Boolean(activeReturnOrder) || Boolean(activeReceiveOrder) || Boolean(formOpen)

    if (needsProducts) {
      requests.push(productApi.getProducts({ page: 1, limit: 250, status: 'ACTIVE' }).then(response => {
        if (active) {
          setProductOptions(response.items.map(product => ({ value: product.id, label: `${product.sku} — ${product.name}` })))
          setAvailableProducts(response.items.map(product => ({ id: product.id, name: product.name, sku: product.sku })))
          const recoveryItems = response.items.filter(product => {
            const unit = (product.unit ?? '').toUpperCase()
            const pType = (product.productType ?? '').toUpperCase()
            const name = (product.name ?? '').toUpperCase()
            const sku = (product.sku ?? '').toUpperCase()
            const isGram = ['GRAM', 'GRAMS', 'G'].includes(unit)
            const isScrapType = ['RAW_MATERIAL', 'GOLD_BULLION', 'SILVER_BULLION', 'PLATINUM_BULLION', 'SCRAP'].includes(pType)
            const isScrapKeyword = /SCRAP|DUST|FILING|RECOVERY|BULLION|GRAIN|RAW/i.test(`${name} ${sku}`)
            return isScrapType || (isGram && isScrapKeyword)
          })
          const fallbackItems = recoveryItems.length > 0
            ? recoveryItems
            : response.items.filter(p => ['RAW_MATERIAL', 'GOLD_BULLION', 'SILVER_BULLION', 'PLATINUM_BULLION'].includes((p.productType ?? '').toUpperCase()))
          const finalRecovery = fallbackItems.length > 0 ? fallbackItems : response.items
          setRecoveryProductOptions(finalRecovery.map(product => ({
            value: product.id,
            label: `${product.sku} — ${product.name}${product.metalType ? ` (${product.metalType}${product.purity ? ` ${product.purity}` : ''})` : ''}`,
          })))
        }
      }))
    }
    if (needsWarehouses) {
      requests.push(warehouseApi.list().then(records => {
        if (!active) return
        const activeWarehouses = records.filter(warehouse => warehouse.status === 'ACTIVE')

        const formatLabel = (w: Warehouse) => {
          const parts: string[] = []
          if (w.code && w.code.trim()) {
            parts.push(w.code.trim())
          }
          parts.push(w.name)
          if (w.branch?.name) {
            parts.push(`[${w.branch.name}]`)
          }
          return parts.join(' — ')
        }

        // Target Warehouse (Finished Goods): all active warehouses (Showrooms, Main Vault, branches, display counters)
        const allTargetOptions = activeWarehouses.map(w => ({
          value: w.id,
          label: formatLabel(w),
        }))

        // Source Vault (Raw Metal): strictly raw metal / bullion storage locations, workshop stores, melting & refining vaults
        // Exclude retail display counters, exhibition kiosks, showcase floors, customer lockers, and finished goods/showroom vaults
        const isRawMetal = (name: string) => {
          const n = name.toLowerCase()
          if (/(showroom|finished|retail|counter|display|showcase|kiosk|floor|locker|safe custody)/i.test(n)) return false
          return /(raw|bullion|metal|melting|refining|workshop|karigar|foundry|casting|scrap)/i.test(n)
        }
        const rawMetalWarehouses = activeWarehouses.filter(w => isRawMetal(w.name))
        const sourceWarehouses = rawMetalWarehouses.length > 0
          ? rawMetalWarehouses
          : activeWarehouses.filter(w => !/(showroom|finished|retail|counter|display|showcase|kiosk|retail floor|locker|safe custody)/i.test(w.name))

        const vaultOptions = sourceWarehouses.map(w => ({
          value: w.id,
          label: formatLabel(w),
        }))

        setRawWarehousesList(activeWarehouses)
        setTargetWarehouseOptions(allTargetOptions)
        setSourceWarehouseOptions(vaultOptions)
        setWarehouseOptions(allTargetOptions)
        if (vaultOptions.length > 0) {
          setSelectedSourceVaultIds(prev => prev.length > 0 ? prev : [vaultOptions[0].value])
        }
      }))
    }
    if (['materials', 'outputs', 'wastage'].includes(section) || activeIssueOrder || activeReturnOrder || formOpen) {
      const needsProductionItems = Boolean(activeReturnOrder) || (section === 'materials' && materialAction === 'return')
      const inventoryStatuses = needsProductionItems ? ['IN_STOCK', 'IN_PRODUCTION'] : ['IN_STOCK']
      requests.push(Promise.all(inventoryStatuses.map(status => inventoryApi.list({ limit: '100', status }))).then(responses => {
        const items = responses.flatMap(response => response.items)
        if (active) {
          setRawInventoryItems(items)
          setInventoryItemOptions(items.map(item => ({
            value: item.id,
            label: `${item.itemCode} — ${item.name} (${item.quantity} ${item.unit})`,
          })))
        }
      }))
      requests.push(metalsApi.getRates().then(rates => {
        if (!active || !Array.isArray(rates)) return
        const map: Record<string, number> = {}
        for (const r of rates) {
          if (r.purity && r.ratePerGram) {
            map[r.purity.toUpperCase()] = Number(r.ratePerGram)
          }
        }
        if (Object.keys(map).length > 0) {
          setMetalRatesMap(prev => ({ ...prev, ...map }))
        }
      }).catch(() => {}))
      requests.push(inventoryApi.getSummary().then(summary => {
        if (active && summary?.totalFineWeight !== undefined) setRawVaultBalance(Number(summary.totalFineWeight))
      }).catch(() => {}))
    }
    requests.push(
      Promise.allSettled([
        hrApi.getEmployees({ limit: '100', status: 'ACTIVE' }),
        karigarApi.list({ limit: '100', status: 'ACTIVE' }),
      ]).then(([empResult, krgResult]) => {
        if (!active) return
        const options: Option[] = []
        if (empResult.status === 'fulfilled') {
          const empList = Array.isArray(empResult.value)
            ? empResult.value
            : Array.isArray(empResult.value?.items)
              ? empResult.value.items
              : []
          for (const employee of empList) {
            const displayName = employee.name || `${employee.firstName ?? ''} ${employee.lastName ?? ''}`.trim() || employee.id
            options.push({
              value: `emp:${employee.id}`,
              label: `[Permanent Employee] ${displayName} (HR)`,
            })
          }
        }
        if (krgResult.status === 'fulfilled') {
          const krgList = Array.isArray(krgResult.value?.items)
            ? krgResult.value.items
            : Array.isArray(krgResult.value)
              ? krgResult.value
              : []
          for (const karigar of krgList) {
            const typeLabel = karigar.artisanType === 'EXTERNAL_ARTISAN' ? 'External Artisan' : 'Contract Worker'
            const artisanDisplay = karigar.artisanType === 'EXTERNAL_ARTISAN' && karigar.workshopName
              ? `${karigar.name} (${karigar.workshopName})`
              : karigar.name
            options.push({
              value: `krg:${karigar.id}`,
              label: `[${typeLabel}] ${karigar.code || karigar.id} — ${artisanDisplay} (${karigar.specialization || 'Artisan'})`,
            })
          }
        }
        setEmployeeOptions(options)
      })
    )

    void Promise.allSettled(requests).then(results => {
      if (!active) return
      const failures = results.flatMap(result => result.status === 'rejected'
        ? [result.reason instanceof Error ? result.reason.message : 'A related-record list could not be loaded.']
        : [])
      if (failures.length) setActionError(failures.join(' '))
    })
    return () => { active = false }
  }, [formOpen, section, activeIssueOrder, activeReturnOrder, activeReceiveOrder, activeJobCardOrder, selectedOrderForDossier, reassigningJobCard, materialAction])

  const createRecord = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setActionError('')
    const submitter = (event.nativeEvent as SubmitEvent)?.submitter as HTMLButtonElement | undefined
    const isExplicitSubmit = submitter?.value === 'submit' || submitActionType === 'submit'
    const form = new FormData(event.currentTarget)
    const value = (name: string) => text(form.get(name))
    const amount = (name: string) => numeric(form.get(name))
    try {
      if (section === 'orders') {
        const rawCategory = value('jewelleryCategory') || 'Necklace'
        const customCat = value('customJewelleryCategory')?.trim()
        const category = rawCategory === 'Other' && customCat ? customCat : rawCategory
        const designName = value('designName') || `${category} Bespoke`
        const notes = `Category: ${category} | Design: ${designName} | Metal: ${selectedMetal} ${selectedPurity}${value('notes') ? ` | Notes: ${value('notes')}` : ''}`
        const rawArtisanId = value('employeeId') || undefined
        const isKarigar = rawArtisanId?.startsWith('krg:')
        const cleanArtisanId = isKarigar ? rawArtisanId?.slice(4) : rawArtisanId?.replace(/^emp:/, '')
        const employeeId = !isKarigar ? cleanArtisanId : undefined
        const karigarId = isKarigar ? cleanArtisanId : undefined
        const materials = !value('bomId') ? [{
          itemType: 'METAL',
          metalType: selectedMetal,
          purity: selectedPurity,
          plannedWeight: amount('targetWeight') || plannedGrossWeight,
          plannedQuantity: amount('quantity') || 1,
          unit: 'GRAM',
          description: `${selectedMetal} ${selectedPurity} Raw Material`,
        }] : undefined

        let allReferences: ManufacturingOrderReference[] = []
        if (orderMode === 'bespoke' && stagedReferences.length > 0) {
          const filesToUpload = stagedReferences.filter(r => r.file).map(r => r.file!)
          const preUploaded = stagedReferences.filter(r => !r.file).map(r => ({
            id: r.id,
            fileName: r.fileName,
            fileUrl: r.previewUrl,
            fileType: r.fileType,
            mimeType: r.mimeType,
            fileSize: r.fileSize,
            uploadedAt: new Date().toISOString(),
          }))

          if (filesToUpload.length > 0) {
            try {
              const uploaded = await manufacturingApi.uploadReferences(filesToUpload)
              allReferences = [...preUploaded, ...uploaded]
            } catch (uploadErr: any) {
              const msg = uploadErr?.message || 'Failed to upload design reference files.'
              setActionError(msg)
              toast.error(msg)
              setSaving(false)
              return
            }
          } else {
            allReferences = preUploaded
          }
        }

        const inputLabourRate = Number(orderLabourRate)
        if (orderLabourRate === '' || isNaN(inputLabourRate) || inputLabourRate < 0) {
          const err = 'Initial labour rate per piece (₹) is required and cannot be negative.'
          setActionError(err)
          toast.error(err)
          setSaving(false)
          return
        }

        const effectiveSourceVaultIds = selectedSourceVaultIds.length > 0
          ? selectedSourceVaultIds
          : value('sourceWarehouseId') ? [value('sourceWarehouseId')] : []

        if (effectiveSourceVaultIds.length === 0) {
          const err = 'At least one compatible Source Vault (Raw Metal) is required.'
          setActionError(err)
          toast.error(err)
          setSaving(false)
          return
        }

        const isSalesOrderMode = orderMode === 'sales_order' || Boolean(selectedSalesOrderId)
        const orderType = isSalesOrderMode ? 'CUSTOMER_ORDER' : undefined
        const customerId = selectedSalesOrderCustomer?.id || undefined
        const salesOrderId = selectedSalesOrderId || undefined
        const salesOrderItemId = selectedSalesOrderItemId || undefined

        const created = await manufacturingApi.createOrder({
          bomId: value('bomId') || undefined,
          productId: value('productId') || undefined,
          orderType,
          customerId,
          salesOrderId,
          salesOrderItemId,
          sourceWarehouseId: effectiveSourceVaultIds[0],
          sourceWarehouseIds: effectiveSourceVaultIds,
          targetWarehouseId: value('targetWarehouseId') || undefined,
          quantity: amount('quantity') || 1,
          targetWeight: amount('targetWeight') || plannedGrossWeight,
          priority: value('priority') || 'MEDIUM',
          plannedEndDate: value('plannedEndDate') || undefined,
          employeeId,
          karigarId,
          labourRate: inputLabourRate,
          materials,
          notes,
          ...((orderMode === 'bespoke' || isSalesOrderMode) ? {
            designDescription: designDescription.trim() || undefined,
            customerRequirements: customerRequirements.trim() || undefined,
            specialDesignInstructions: specialDesignInstructions.trim() || undefined,
            referenceNotes: referenceNotes.trim() || undefined,
            references: allReferences.length > 0 ? allReferences : undefined,
          } : {}),
        })
        resetBespokeForm()
        setSelectedSalesOrderId('')
        setSelectedSalesOrderItemId('')
        setSelectedSalesOrderCustomer(null)
        const shouldSubmit = isExplicitSubmit
        if (shouldSubmit && created?.id) {
          await manufacturingApi.submitOrder(created.id)
        }
      } else if (section === 'boms') {
        const items = Array.from({ length: bomItemCount }, (_, index) => {
          const rawItemType = value(`itemType-${index}`) || bomItemTypes[index] || 'METAL'
          const rawMetal = value(`metalType-${index}`) || bomItemMetals[index] || ''
          const isPrecious = Boolean(rawMetal && ['GOLD', 'SILVER', 'PLATINUM'].includes(rawMetal.toUpperCase()))
          const metalType = isPrecious ? rawMetal.toUpperCase() : (rawItemType === 'METAL' ? 'GOLD' : undefined)
          const isMetal = Boolean(metalType && ['GOLD', 'SILVER', 'PLATINUM'].includes(metalType))
          const defaultPurity = metalType === 'GOLD' ? '22K (916)' : metalType === 'SILVER' ? '925 Sterling' : metalType === 'PLATINUM' ? '950 Platinum' : undefined
          const formPurity = value(`purity-${index}`) || bomItemPurities[index]
          const purity = isMetal ? (formPurity || defaultPurity) : undefined
          return {
            itemType: isMetal ? 'METAL' : rawItemType,
            productId: value(`itemProductId-${index}`) || undefined,
            metalType: isMetal ? metalType : undefined,
            purity: isMetal ? purity : undefined,
            description: value(`itemDescription-${index}`) || undefined,
            quantity: Math.max(1, Math.round(amount(`itemQuantity-${index}`) || 1)),
            unit: value(`itemUnit-${index}`) || 'GRAM',
            expectedWeight: amount(`expectedWeight-${index}`),
          }
        })
        const targetQuantity = Math.max(1, Math.round(amount('targetQuantity') || 1))
        const submittedBomName = (value('name') || formBomName).trim()
        await manufacturingApi.createBom({
          name: submittedBomName,
          description: value('description') || undefined,
          productId: value('productId') || formBomProductId || undefined,
          targetQuantity,
          targetUnit: value('targetUnit') || 'PIECE',
          estimatedMetalWeight: items.filter(item => item.itemType === 'METAL').reduce((total, item) => total + item.expectedWeight, 0),
          estimatedStoneWeight: items.filter(item => ['DIAMOND', 'GEMSTONE'].includes(item.itemType)).reduce((total, item) => total + item.expectedWeight, 0),
          items,
        })
      } else if (section === 'job-cards') {
        const plannedQty = amount('plannedQuantity')
        const rawOrderId = value('manufacturingOrderId') || formSelectedOrderId
        const cleanOrderId = rawOrderId ? rawOrderId.trim() : undefined
        if (cleanOrderId && formRemainingJobCardQuantity !== null && formRemainingJobCardQuantity <= 0) {
          throw new Error('All production order quantity is already assigned to active job cards. Remaining unassigned quantity is 0.')
        }
        if (cleanOrderId && formRemainingJobCardQuantity !== null && plannedQty > formRemainingJobCardQuantity) {
          throw new Error(`Job card planned quantity (${plannedQty} pcs) exceeds remaining unassigned quantity (${formRemainingJobCardQuantity} pcs).`)
        }
        const rawAssignee = value('employeeId')
        const isKarigar = rawAssignee.startsWith('krg:')
        const cleanId = isKarigar ? rawAssignee.slice(4) : rawAssignee.replace(/^emp:/, '')
        await manufacturingApi.createJobCard({
          manufacturingOrderId: cleanOrderId,
          productId: value('productId') || formProductId || undefined,
          operation: value('operation'),
          plannedQuantity: plannedQty,
          priority: value('priority'),
          employeeId: !isKarigar && cleanId ? cleanId : undefined,
          karigarId: isKarigar && cleanId ? cleanId : undefined,
          labourRate: amount('labourRate') || undefined,
        })
      } else if (section === 'materials') {
        const rawOrderId = value('manufacturingOrderId') || formSelectedOrderId
        const orderId = (rawOrderId && rawOrderId !== 'direct' && rawOrderId !== 'null') ? rawOrderId.trim() : undefined
        const idempotencyKey = materialAction === 'issue'
          ? issueRequestKey || globalThis.crypto.randomUUID()
          : returnRequestKey || globalThis.crypto.randomUUID()
        if (materialAction === 'issue' && !issueRequestKey) setIssueRequestKey(idempotencyKey)
        if (materialAction === 'return' && !returnRequestKey) setReturnRequestKey(idempotencyKey)
        const rawMatId = (value('orderMaterialId') || formSelectedOrderMaterialId || '').trim()
        const cleanMatId = (rawMatId === 'direct' || rawMatId.startsWith('bom:')) ? undefined : (rawMatId || undefined)
        const issueTxId = value('issueTransactionId') || formSelectedIssueTransactionId || undefined
        const materialData = {
          idempotencyKey,
          manufacturingOrderId: orderId,
          orderMaterialId: cleanMatId,
          issueTransactionId: issueTxId,
          jobCardId: value('jobCardId') || formSelectedJobCardId || undefined,
          inventoryItemId: value('inventoryItemId') || formSelectedInventoryItemId || undefined,
          productId: value('productId') || formProductId || undefined,
          warehouseId: value('warehouseId') || formWarehouseId,
          quantity: amount('quantity') || formQuantity || 1,
          grossWeight: amount('grossWeight') || formGrossWeight,
          netWeight: amount('netWeight') || formNetWeight || undefined,
          fineWeight: amount('fineWeight') || formFineWeight || undefined,
        }
        if (materialAction === 'issue') await manufacturingApi.issueMaterial(orderId, materialData)
        else await manufacturingApi.returnMaterial(orderId, materialData)
      } else if (section === 'outputs') {
        const qcStatus = (value('qcStatus') || formQcStatus || 'APPROVED') as any
        const idempotencyKey = outputRequestKey || globalThis.crypto.randomUUID()
        if (!outputRequestKey) setOutputRequestKey(idempotencyKey)
        const orderId = value('manufacturingOrderId') || formSelectedOrderId
        const output = await manufacturingApi.createProductionOutput({
          manufacturingOrderId: orderId,
          jobCardId: value('jobCardId') || formSelectedJobCardId || undefined,
          productId: value('productId') || formProductId,
          warehouseId: value('warehouseId') || formWarehouseId,
          quantity: amount('quantity') || formQuantity || 1,
          grossWeight: amount('grossWeight') || formGrossWeight,
          netWeight: amount('netWeight') || formNetWeight,
          fineWeight: amount('fineWeight') || formFineWeight || undefined,
          stoneWeight: amount('stoneWeight') || formStoneWeight || undefined,
          idempotencyKey,
          qcStatus,
        })
        if (output && output.barcode) {
          setPrintTagTarget({
            barcode: output.barcode,
            productName: (output as any).product?.name ?? 'Finished Jewellery',
            grossWeight: Number(output.grossWeight),
            netWeight: Number(output.netWeight),
            purity: selectedPurity,
            sku: (output as any).product?.sku,
          })
        }
      } else if (section === 'wastage') {
        const idempotencyKey = wastageRequestKey || globalThis.crypto.randomUUID()
        if (!wastageRequestKey) setWastageRequestKey(idempotencyKey)
        await manufacturingApi.createWastageRecovery({
          idempotencyKey,
          manufacturingOrderId: value('manufacturingOrderId') || formSelectedOrderId,
          productId: value('productId') || formProductId,
          warehouseId: value('warehouseId') || formWarehouseId,
          itemType: value('itemType') || formItemType || 'GOLD_DUST',
          metalType: value('metalType') || formMetalType || undefined,
          purity: value('purity') || formPurity || undefined,
          grossWeight: amount('grossWeight') || formGrossWeight,
          netWeight: amount('netWeight') || formNetWeight,
          fineWeight: amount('fineWeight') || formFineWeight || undefined,
          expectedRecoveryWeight: amount('expectedRecoveryWeight') || formExpectedRecoveryWeight || undefined,
          actualRecoveryWeight: amount('actualRecoveryWeight') || formActualRecoveryWeight || amount('grossWeight') || formGrossWeight,
          estimatedValue: amount('estimatedValue') || formEstimatedValue || undefined,
        })
      }
      toast.success(
        section === 'orders' && isExplicitSubmit
          ? 'Production order created and submitted successfully'
          : `${sectionTitles[section]} record saved`
      )
      setFormOpen(false)
      setFormBomName('')
      setFormBomProductId('')
      setIsBomNameManuallyEdited(false)
      setBomItemCount(1)
      setBomItemTypes({ 0: 'METAL' })
      setBomItemMetals({ 0: 'GOLD' })
      setBomItemPurities({ 0: '22K (916)' })
      await loadData()
    } catch (saveError: any) {
      const msg = saveError instanceof Error ? saveError.message : 'Unable to save record.'
      setActionError(msg)
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }



  const changeOrderStatus = useCallback(async (order: Row | ManufacturingOrderRecord, action: string) => {
    const orderId = String(order.id)
    try {
      if (action === 'submit') await manufacturingApi.submitOrder(orderId)
      else if (action === 'approve') await manufacturingApi.approveOrder(orderId)
      else if (action === 'start') await manufacturingApi.startOrder(orderId)
      else if (action === 'hold') await manufacturingApi.holdOrder(orderId)
      else if (action === 'complete') await manufacturingApi.completeOrder(orderId)
      else await manufacturingApi.cancelOrder(orderId)
      toast.success(`Production order ${action} successful`)
      await loadData()
      if (selectedOrderForDossier && selectedOrderForDossier.id === orderId) {
        const refreshed = await manufacturingApi.getOrderByIdReal(orderId).catch(() => null)
        if (refreshed) setSelectedOrderForDossier(refreshed)
      }
    } catch (updateError) {
      setActionError(updateError instanceof Error ? updateError.message : 'Unable to update production order.')
    }
  }, [loadData, selectedOrderForDossier])

  const changeBomActiveState = async (bom: Row) => {
    try {
      await manufacturingApi.updateBom(String(bom.id), { isActive: !bom.isActive })
      toast.success('BOM status updated')
      await loadData()
    } catch (updateError) {
      setActionError(updateError instanceof Error ? updateError.message : 'Unable to update BOM.')
    }
  }

  const startJobCard = async (jobCard: Row) => {
    try {
      await manufacturingApi.startJobCard(String(jobCard.id))
      toast.success('Job card started')
      await loadData()
      if (selectedOrderForDossier) {
        const refreshed = await manufacturingApi.getOrderByIdReal(selectedOrderForDossier.id).catch(() => null)
        if (refreshed) setSelectedOrderForDossier(refreshed)
      }
    } catch (updateError) {
      setActionError(updateError instanceof Error ? updateError.message : 'Unable to start job card.')
    }
  }

  const completeJobCard = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!completingJobCard) return
    const form = new FormData(event.currentTarget)
    setSaving(true)
    setActionError('')
    try {
      await manufacturingApi.completeJobCard(String(completingJobCard.id), {
        completedQuantity: numeric(form.get('completedQuantity')),
        lossWeight: numeric(form.get('lossWeight')) || undefined,
        returnedWeight: numeric(form.get('returnedWeight')) || undefined,
      })
      toast.success('Job card completed')
      setCompletingJobCard(null)
      await loadData()
      if (selectedOrderForDossier) {
        const refreshed = await manufacturingApi.getOrderByIdReal(selectedOrderForDossier.id).catch(() => null)
        if (refreshed) setSelectedOrderForDossier(refreshed)
      }
    } catch (updateError) {
      setActionError(updateError instanceof Error ? updateError.message : 'Unable to complete job card.')
    } finally {
      setSaving(false)
    }
  }

  const handleCancelJobCard = async (jobCard: Row) => {
    if (!window.confirm(`Are you sure you want to cancel Job Card ${jobCard.jobCardNumber ?? jobCard.id}?`)) return
    try {
      await manufacturingApi.cancelJobCard(String(jobCard.id), 'Cancelled by user')
      toast.success('Job card cancelled successfully')
      await loadData()
      if (selectedOrderForDossier) {
        const refreshed = await manufacturingApi.getOrderByIdReal(selectedOrderForDossier.id).catch(() => null)
        if (refreshed) setSelectedOrderForDossier(refreshed)
      }
      if (selectedJobCardForDossier && selectedJobCardForDossier.id === jobCard.id) {
        setSelectedJobCardForDossier(null)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to cancel job card.'
      setActionError(msg)
      toast.error(msg)
    }
  }

  const handleDirectReassignArtisan = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!reassigningJobCard) return
    const form = new FormData(event.currentTarget)
    const rawEmpId = text(form.get('employeeId'))
    const notes = text(form.get('notes'))
    if (!rawEmpId) {
      toast.error('Please select an artisan.')
      return
    }
    const isKarigar = rawEmpId.startsWith('krg:') || rawEmpId.startsWith('karigar:')
    const cleanId = rawEmpId.replace(/^(krg:|karigar:|emp:)/, '')
    setSaving(true)
    setActionError('')
    try {
      if (isKarigar) {
        await manufacturingApi.assignJobCard(String(reassigningJobCard.id), { karigarId: cleanId }, notes || undefined)
      } else {
        await manufacturingApi.assignJobCard(String(reassigningJobCard.id), { employeeId: cleanId }, notes || undefined)
      }
      toast.success('Artisan reassigned successfully')
      setReassigningJobCard(null)
      await loadData()
      if (selectedOrderForDossier) {
        const refreshed = await manufacturingApi.getOrderByIdReal(selectedOrderForDossier.id).catch(() => null)
        if (refreshed) setSelectedOrderForDossier(refreshed)
      }
      if (selectedJobCardForDossier && selectedJobCardForDossier.id === reassigningJobCard.id) {
        const refreshedCard = await manufacturingApi.getJobCardByIdReal(String(reassigningJobCard.id)).catch(() => null)
        if (refreshedCard) setSelectedJobCardForDossier(refreshedCard)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reassign artisan.'
      setActionError(msg)
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }



  const changeWastageDisposition = async (recovery: Row, dispositionStatus: string) => {
    try {
      await manufacturingApi.updateWastageDisposition(String(recovery.id), dispositionStatus)
      toast.success('Wastage disposition updated')
      await loadData()
    } catch (updateError) {
      setActionError(updateError instanceof Error ? updateError.message : 'Unable to update wastage disposition.')
    }
  }

  const changeOutputQcStatus = async (output: Row, qcStatus: ProductionOutputRecord['qcStatus']) => {
    setSaving(true)
    setActionError('')
    try {
      await manufacturingApi.updateProductionOutputQc(String(output.id), qcStatus)
      toast.success('Production output QC status updated')
      await loadData()
      if (selectedOrderForDossier) {
        const refreshed = await manufacturingApi.getOrderByIdReal(selectedOrderForDossier.id)
        setSelectedOrderForDossier(refreshed)
      }
    } catch (updateError) {
      const message = updateError instanceof Error ? updateError.message : 'Unable to update production output QC status.'
      setActionError(message)
      toast.error(message)
    } finally {
      setSaving(false)
    }
  }

  const openIssueModal = async (order: ManufacturingOrderRecord) => {
    setIssueRequestKey(globalThis.crypto.randomUUID())
    setActionError('')
    try {
      if (inventoryItemOptions.length === 0) {
        inventoryApi.list({ limit: '100', status: 'IN_STOCK' }).then(res => {
          if (res?.items) {
            setRawInventoryItems(res.items)
            setInventoryItemOptions(res.items.map(item => ({
              value: item.id,
              label: `${item.itemCode} — ${item.name} (${item.quantity} ${item.unit})`,
            })))
          }
        }).catch(() => {})
      }
      const fresh = await manufacturingApi.getOrderByIdReal(order.id).catch(() => order)
      setActiveIssueOrder(fresh)
    } catch {
      setActiveIssueOrder(order)
    }
  }

  const openReturnModal = async (order: ManufacturingOrderRecord) => {
    setReturnRequestKey(globalThis.crypto.randomUUID())
    setActionError('')
    try {
      const fresh = await manufacturingApi.getOrderByIdReal(order.id).catch(() => order)
      setActiveReturnOrder(fresh)
    } catch {
      setActiveReturnOrder(order)
    }
  }

  const openReceiveModal = async (order: ManufacturingOrderRecord) => {
    setOutputRequestKey(globalThis.crypto.randomUUID())
    setActionError('')
    try {
      const fresh = await manufacturingApi.getOrderByIdReal(order.id).catch(() => order)
      setActiveReceiveOrder(fresh)
    } catch {
      setActiveReceiveOrder(order)
    }
  }

  // Handle Direct Issue Metal Submission
  const handleDirectIssueMetal = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!activeIssueOrder) return
    setSaving(true)
    setActionError('')
    const form = new FormData(e.currentTarget)
    try {
      const idempotencyKey = issueRequestKey || globalThis.crypto.randomUUID()
      if (!issueRequestKey) setIssueRequestKey(idempotencyKey)
      await manufacturingApi.issueMaterial(activeIssueOrder.id, {
        idempotencyKey,
        orderMaterialId: text(form.get('orderMaterialId')) || undefined,
        warehouseId: text(form.get('warehouseId')),
        inventoryItemId: text(form.get('inventoryItemId')) || undefined,
        jobCardId: text(form.get('jobCardId')) || undefined,
        quantity: numeric(form.get('quantity')) || 1,
        grossWeight: numeric(form.get('grossWeight')),
        netWeight: numeric(form.get('netWeight')) || undefined,
        fineWeight: numeric(form.get('fineWeight')) || undefined,
      })
      toast.success(`Raw metal issued to Order ${activeIssueOrder.orderNumber}`)
      setActiveIssueOrder(null)
      await loadData()
      if (selectedOrderForDossier && selectedOrderForDossier.id === activeIssueOrder.id) {
        const refreshed = await manufacturingApi.getOrderByIdReal(activeIssueOrder.id).catch(() => null)
        if (refreshed) setSelectedOrderForDossier(refreshed)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to issue metal.'
      setActionError(msg)
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }



  // Handle Direct Return Metal Scrap Submission
  const handleDirectReturnMetal = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!activeReturnOrder) return
    setSaving(true)
    setActionError('')
    const form = new FormData(e.currentTarget)
    try {
      const idempotencyKey = returnRequestKey || globalThis.crypto.randomUUID()
      if (!returnRequestKey) setReturnRequestKey(idempotencyKey)
      await manufacturingApi.returnMaterial(activeReturnOrder.id, {
        idempotencyKey,
        orderMaterialId: text(form.get('orderMaterialId')),
        warehouseId: text(form.get('warehouseId')),
        inventoryItemId: text(form.get('inventoryItemId')),
        jobCardId: text(form.get('jobCardId')) || undefined,
        quantity: numeric(form.get('quantity')) || 1,
        grossWeight: numeric(form.get('grossWeight')),
        netWeight: numeric(form.get('netWeight')) || undefined,
        fineWeight: numeric(form.get('fineWeight')) || undefined,
      })
      toast.success(`Unused material / scrap returned to vault`)
      setActiveReturnOrder(null)
      await loadData()
      if (selectedOrderForDossier && selectedOrderForDossier.id === activeReturnOrder.id) {
        const refreshed = await manufacturingApi.getOrderByIdReal(activeReturnOrder.id).catch(() => null)
        if (refreshed) setSelectedOrderForDossier(refreshed)
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to return metal.')
    } finally {
      setSaving(false)
    }
  }



  // Handle Direct Receive Output Submission
  const handleDirectReceiveOutput = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!activeReceiveOrder) return
    setSaving(true)
    setActionError('')
    const form = new FormData(e.currentTarget)
    try {
      const qcStatus = (text(form.get('qcStatus')) || 'APPROVED') as any
      const idempotencyKey = outputRequestKey || globalThis.crypto.randomUUID()
      if (!outputRequestKey) setOutputRequestKey(idempotencyKey)
      const output = await manufacturingApi.createProductionOutput({
        manufacturingOrderId: activeReceiveOrder.id,
        jobCardId: text(form.get('jobCardId')) || undefined,
        productId: text(form.get('productId')),
        warehouseId: text(form.get('warehouseId')),
        quantity: numeric(form.get('quantity')) || 1,
        grossWeight: numeric(form.get('grossWeight')),
        netWeight: numeric(form.get('netWeight')),
        fineWeight: numeric(form.get('fineWeight')) || undefined,
        stoneWeight: numeric(form.get('stoneWeight')) || undefined,
        qcStatus,
        idempotencyKey,
      })
      toast.success(`Finished goods received into inventory with Barcode ${output.barcode ?? 'auto-generated'}`)
      setActiveReceiveOrder(null)
      await loadData()
      if (selectedOrderForDossier && selectedOrderForDossier.id === activeReceiveOrder.id) {
        const refreshed = await manufacturingApi.getOrderByIdReal(activeReceiveOrder.id).catch(() => null)
        if (refreshed) setSelectedOrderForDossier(refreshed)
      }
      if (output && output.barcode) {
        setPrintTagTarget({
          barcode: output.barcode,
          productName: (output as any).product?.name ?? (activeReceiveOrder as any).product?.name ?? 'Finished Jewellery',
          grossWeight: Number(output.grossWeight),
          netWeight: Number(output.netWeight),
          purity: '22K (916)',
          sku: (output as any).product?.sku ?? 'JWL-ITEM',
        })
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to record finished goods.')
    } finally {
      setSaving(false)
    }
  }



  const computeOperationAllocation = (cards: any[], operation: string, orderQuantity: number) => {
    const opNormalized = (operation || '').trim().toLowerCase()
    const opCards = (cards || []).filter((jc: any) =>
      !['CANCELLED', 'REJECTED'].includes(jc.status) &&
      (jc.operation || '').trim().toLowerCase() === opNormalized
    )
    const assigned = opCards.reduce((sum: number, jc: any) => sum + Number(jc.plannedQuantity || 0), 0)
    const remaining = Math.max(0, Number((orderQuantity - assigned).toFixed(4)))
    return { assigned, remaining }
  }

  // Open and Synchronize Job Card Modal with Authoritative Backend Production Order Data
  const openJobCardModalForOrder = async (orderOrId: ManufacturingOrderRecord | string, initialOperation: string = 'Casting') => {
    const orderId = typeof orderOrId === 'string' ? orderOrId : orderOrId.id
    if (!orderId) return
    setSelectedJobCardOperation(initialOperation)
    setJobCardOrderLoading(true)
    setActionError('')
    try {
      // 1. Fetch the latest Production Order by its actual database ID
      const freshOrder = await manufacturingApi.getOrderByIdReal(orderId, { operation: initialOperation })
      if (!freshOrder || !freshOrder.id) {
        throw new Error(`Production Order with ID "${orderId}" could not be retrieved from the server.`)
      }

      // 2. Fetch all existing active Job Cards linked to that Production Order
      const linkedCards = await manufacturingApi.getJobCards({ manufacturingOrderId: orderId }).catch(() => freshOrder.jobCards || [])
      const orderQty = Number(freshOrder.quantity || 0)
      const { assigned, remaining } = computeOperationAllocation(linkedCards, initialOperation, orderQty)

      // 6. If frontend data differs from backend data, use backend data as authoritative and refresh the frontend
      setOrders(prev => prev.map(o => o.id === orderId ? { ...o, ...freshOrder, jobCards: linkedCards } : o))
      if (selectedOrderForDossier && selectedOrderForDossier.id === orderId) {
        setSelectedOrderForDossier({ ...freshOrder, jobCards: linkedCards })
      }

      // 4 & 5. Automatically populate form and set Planned Quantity to remaining unassigned quantity for this operation
      setActiveJobCardOrder({ ...freshOrder, jobCards: linkedCards })
      setActiveJobCardTotalAssigned(assigned)
      setActiveJobCardRemainingQty(remaining)
      setActiveJobCardPlannedQty(remaining > 0 ? remaining : 1)
    } catch (err) {
      // 10. If fetching fails, show actual API error and do not open the form with incorrect data
      const errorMsg = err instanceof Error ? err.message : 'Failed to fetch the latest Production Order data.'
      toast.error(errorMsg)
      setActionError(errorMsg)
      setActiveJobCardOrder(null)
    } finally {
      setJobCardOrderLoading(false)
    }
  }

  const handleJobCardOperationChange = (newOp: string) => {
    setSelectedJobCardOperation(newOp)
    if (!activeJobCardOrder) return
    const orderQty = Number(activeJobCardOrder.quantity || 0)
    const { assigned, remaining } = computeOperationAllocation(activeJobCardOrder.jobCards || [], newOp, orderQty)
    setActiveJobCardTotalAssigned(assigned)
    setActiveJobCardRemainingQty(remaining)
    setActiveJobCardPlannedQty(remaining > 0 ? remaining : 1)
  }

  // Handle Direct Add Job Card Submission
  const handleDirectAddJobCard = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!activeJobCardOrder) return
    setActionError('')

    const form = new FormData(e.currentTarget)
    const operation = text(form.get('operation')) || selectedJobCardOperation
    const orderQty = Number(activeJobCardOrder.quantity || 0)
    const { remaining } = computeOperationAllocation(activeJobCardOrder.jobCards || [], operation, orderQty)
    const plannedQty = numeric(form.get('plannedQuantity')) || activeJobCardPlannedQty

    // 7 & 9. Prevent duplicate assignment and quantity exceeding available production quantity for this operation
    if (remaining <= 0) {
      const msg = `All production order quantity (${orderQty} pcs) is already assigned for operation "${operation}". Remaining unassigned quantity is 0.`
      setActionError(msg)
      toast.error(msg)
      return
    }
    if (plannedQty <= 0) {
      const msg = 'Planned quantity must be greater than zero.'
      setActionError(msg)
      toast.error(msg)
      return
    }
    if (plannedQty > remaining) {
      const msg = `Job card planned quantity (${plannedQty} pcs) exceeds remaining unassigned quantity (${remaining} pcs) for operation "${operation}".`
      setActionError(msg)
      toast.error(msg)
      return
    }

    setSaving(true)
    try {
      const rawAssignee = text(form.get('employeeId'))
      const isKarigar = rawAssignee.startsWith('krg:')
      const cleanId = isKarigar ? rawAssignee.slice(4) : rawAssignee.replace(/^emp:/, '')
      await manufacturingApi.createJobCard({
        manufacturingOrderId: activeJobCardOrder.id,
        operation,
        plannedQuantity: plannedQty,
        priority: text(form.get('priority')) || 'MEDIUM',
        employeeId: !isKarigar && cleanId ? cleanId : undefined,
        karigarId: isKarigar && cleanId ? cleanId : undefined,
        labourRate: numeric(form.get('labourRate')) || undefined,
      })
      toast.success(`Job Card added to Order ${activeJobCardOrder.orderNumber}`)
      setActiveJobCardOrder(null)
      // 11. Refresh Production Order and Job Card data after successful creation
      await loadData()
      if (selectedOrderForDossier && selectedOrderForDossier.id === activeJobCardOrder.id) {
        const refreshed = await manufacturingApi.getOrderByIdReal(activeJobCardOrder.id).catch(() => null)
        if (refreshed) setSelectedOrderForDossier(refreshed)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to add job card.'
      setActionError(msg)
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }



  const orderOptions = (orders || []).map(order => ({ value: order.id, label: order.orderNumber }))
  const orderMaterialOptions = (orders || []).flatMap(order => (order.materials ?? []).map(material => ({
    value: String(material.id),
    label: `${order.orderNumber} — ${material.description || material.itemType || 'Material'}`,
  })))
  const completedJobCardOptions = (jobCards || [])
    .filter(card => card.status === 'COMPLETED')
    .map(card => ({ value: card.id, label: card.jobCardNumber }))
  const bomOptions = (boms || []).map(bom => ({ value: bom.id, label: `${bom.bomNumber} — ${bom.name}` }))

  // Active form selected order and its related records
  const formSelectedOrder = useMemo(() => {
    if (!formSelectedOrderId) return null
    return orders.find(o => o.id === formSelectedOrderId) || null
  }, [orders, formSelectedOrderId])

  const formOrderMaterialOptions = useMemo(() => {
    if (!formSelectedOrder) {
      return orderMaterialOptions
    }
    const orderMaterials = formSelectedOrder.materials ?? []
    const options: Option[] = []

    if (orderMaterials.length > 0) {
      for (const m of orderMaterials) {
        const metalInfo = formatMetalAndPurity(m.metalType, m.purity)
        const req = Number(m.requiredWeight ?? m.plannedWeight ?? 0).toFixed(3)
        const iss = Number(m.issuedWeight ?? 0).toFixed(3)
        const rem = Math.max(0, Number(req) - Number(iss)).toFixed(3)
        options.push({
          value: String(m.id),
          label: `${m.description || m.itemType || 'Material'} (${metalInfo}) — Req: ${req}g | Issued: ${iss}g | Bal: ${rem}g`,
        })
      }
    } else if (formSelectedOrder.bom?.items && formSelectedOrder.bom.items.length > 0) {
      for (const bi of formSelectedOrder.bom.items) {
        const metalInfo = formatMetalAndPurity(bi.metalType, bi.purity)
        const wt = Number(bi.expectedWeight ?? formSelectedOrder.targetWeight ?? 0).toFixed(3)
        options.push({
          value: `bom:${bi.id}`,
          label: `[BOM Planned] ${bi.description || bi.metalType || 'Metal'} (${metalInfo}) — Planned: ${wt}g`,
        })
      }
    }

    const tgtWt = Number(formSelectedOrder.targetWeight || 0).toFixed(3)
    options.push({
      value: 'direct',
      label: `Direct Raw Metal Issue (Order Target: ${tgtWt}g)`,
    })

    return options
  }, [formSelectedOrder, orderMaterialOptions])

  const formOrderJobCards = useMemo(() => {
    if (!formSelectedOrder) return jobCards
    return (formSelectedOrder.jobCards && formSelectedOrder.jobCards.length > 0)
      ? formSelectedOrder.jobCards
      : jobCards.filter(jc => (jc as any).manufacturingOrderId === formSelectedOrder.id)
  }, [formSelectedOrder, jobCards])

  const formJobCardOptions = useMemo(() => {
    return formOrderJobCards.map(jc => {
      const artisan = jc.karigar?.name
        ? `Karigar: ${jc.karigar.name}`
        : (jc.employee?.name ? `Staff: ${jc.employee.name}` : 'Unassigned Artisan')
      return {
        value: jc.id,
        label: `${jc.jobCardNumber} — ${jc.operation} (${artisan})`,
      }
    })
  }, [formOrderJobCards])

  const formCompletedJobCardOptions = useMemo(() => {
    const completed = formOrderJobCards.filter(jc => jc.status === 'COMPLETED')
    return completed.map(jc => {
      const artisan = jc.karigar?.name
        ? `Karigar: ${jc.karigar.name}`
        : (jc.employee?.name ? `Staff: ${jc.employee.name}` : 'Assigned Artisan')
      return {
        value: jc.id,
        label: `${jc.jobCardNumber} — ${jc.operation} (${artisan})`,
      }
    })
  }, [formOrderJobCards])

  const selectedJobCardInfo = useMemo(() => {
    if (!formSelectedJobCardId) return null
    const card = formOrderJobCards.find(c => c.id === formSelectedJobCardId)
    if (!card) return null
    const karigarName = card.karigar?.name
    const empName = card.employee?.name || `${card.employee?.firstName ?? ''} ${card.employee?.lastName ?? ''}`.trim()
    const artisanDisplay = karigarName ? `Karigar: ${karigarName}` : (empName ? `Staff: ${empName}` : 'Unassigned Artisan')
    return {
      card,
      artisanDisplay,
      operation: card.operation,
      status: card.status,
    }
  }, [formSelectedJobCardId, formOrderJobCards])

  const findCompatibleItem = useCallback((metal?: string, purity?: string, warehouseId?: string) => {
    const targetMetal = (metal || 'GOLD').toUpperCase()
    const targetPurity = (purity || '').toUpperCase()

    const inStock = rawInventoryItems.filter(item => item.status === 'IN_STOCK' && Number(item.grossWeight || 0) > 0)
    if (inStock.length === 0) return rawInventoryItems[0] || null

    const itemMatchesMetal = (item: any) => {
      const text = `${item.name} ${item.sku} ${item.itemCode} ${item.itemType} ${item.product?.name ?? ''} ${item.product?.metalType ?? ''}`.toUpperCase()
      return text.includes(targetMetal) || (targetMetal === 'GOLD' && (text.includes('GOLD') || text.includes('BULLION') || text.includes('916') || text.includes('24K') || text.includes('22K')))
    }

    const itemMatchesPurity = (item: any) => {
      if (!targetPurity) return true
      const text = `${item.name} ${item.sku} ${item.purity ?? ''} ${item.product?.purity ?? ''}`.toUpperCase()
      return text.includes(targetPurity) || (targetPurity.includes('916') && text.includes('22K')) || (targetPurity.includes('22K') && text.includes('916'))
    }

    const metalCandidates = inStock.filter(itemMatchesMetal)
    if (metalCandidates.length === 0) return inStock[0]

    // 1. Exact warehouse + matching purity
    if (warehouseId) {
      const whPurityMatch = metalCandidates.find(item => item.warehouseId === warehouseId && itemMatchesPurity(item))
      if (whPurityMatch) return whPurityMatch

      const whMatch = metalCandidates.find(item => item.warehouseId === warehouseId)
      if (whMatch) return whMatch
    }

    // 2. Matching purity across warehouses
    const purityMatch = metalCandidates.find(itemMatchesPurity)
    if (purityMatch) return purityMatch

    return metalCandidates[0]
  }, [rawInventoryItems])

  const formSelectedInventoryItem = useMemo(() => {
    if (!formSelectedInventoryItemId) return null
    return rawInventoryItems.find(item => item.id === formSelectedInventoryItemId) || null
  }, [rawInventoryItems, formSelectedInventoryItemId])

  const compatibleInventoryOptions = useMemo(() => {
    if (!formSelectedOrder && !formMetalType) return inventoryItemOptions
    const targetMetal = (formMetalType || 'GOLD').toUpperCase()

    const matchingMetal = rawInventoryItems.filter(item => {
      const isStock = item.status === 'IN_STOCK'
      const itemText = `${item.name} ${item.sku} ${item.itemCode} ${item.itemType} ${item.product?.name ?? ''} ${item.product?.metalType ?? ''} ${item.product?.purity ?? ''} ${item.purity ?? ''}`.toUpperCase()
      const matchesMetal = itemText.includes(targetMetal) || (targetMetal === 'GOLD' && (itemText.includes('GOLD') || itemText.includes('BULLION') || itemText.includes('916') || itemText.includes('24K') || itemText.includes('22K')))
      return isStock && matchesMetal
    })

    const inWarehouse = formWarehouseId
      ? matchingMetal.filter(item => !item.warehouseId || item.warehouseId === formWarehouseId)
      : matchingMetal

    const filtered = inWarehouse.length > 0 ? inWarehouse : matchingMetal

    if (filtered.length === 0) return inventoryItemOptions
    return filtered.map(item => ({
      value: item.id,
      label: `${item.itemCode} — ${item.name} (${item.quantity} ${item.unit} | Gross: ${Number(item.grossWeight || 0).toFixed(3)}g | Purity: ${item.purity || 'Standard'})`,
    }))
  }, [rawInventoryItems, formSelectedOrder, formMetalType, formWarehouseId, inventoryItemOptions])

  const compatibleScrapProductOptions = useMemo(() => {
    if (!formMetalType) return recoveryProductOptions
    const targetMetal = formMetalType.toUpperCase()
    const targetPurity = (formPurity || '').toUpperCase().replace(/\s+/g, '')
    const metalMatched = recoveryProductOptions.filter(p => p.label.toUpperCase().includes(targetMetal))
    if (metalMatched.length > 0) {
      if (targetPurity) {
        const sorted = [...metalMatched].sort((a, b) => {
          const aLbl = a.label.toUpperCase().replace(/\s+/g, '')
          const bLbl = b.label.toUpperCase().replace(/\s+/g, '')
          const aMatch = targetPurity.includes('22K') || targetPurity.includes('916')
            ? (aLbl.includes('22K') || aLbl.includes('916'))
            : aLbl.includes(targetPurity)
          const bMatch = targetPurity.includes('22K') || targetPurity.includes('916')
            ? (bLbl.includes('22K') || bLbl.includes('916'))
            : bLbl.includes(targetPurity)
          if (aMatch && !bMatch) return -1
          if (!aMatch && bMatch) return 1
          return 0
        })
        return sorted
      }
      return metalMatched
    }
    return recoveryProductOptions
  }, [recoveryProductOptions, formMetalType, formPurity])

  useEffect(() => {
    if (section === 'wastage' && formOpen && compatibleScrapProductOptions.length > 0) {
      if (!formProductId || !compatibleScrapProductOptions.some(opt => opt.value === formProductId)) {
        setFormProductId(compatibleScrapProductOptions[0].value)
      }
    }
  }, [section, formOpen, formProductId, compatibleScrapProductOptions])

  const selectedMaterialRemaining = useMemo(() => {
    if (!formSelectedOrder) return null
    const mats = formSelectedOrder.materials ?? []
    if (mats.length > 0 && formSelectedOrderMaterialId) {
      const mat = mats.find(m => String(m.id) === String(formSelectedOrderMaterialId))
      if (mat) {
        const req = Number(mat.requiredWeight ?? mat.plannedWeight ?? 0)
        const iss = Number(mat.issuedWeight ?? 0)
        return Math.max(0, Number((req - iss).toFixed(3)))
      }
    }
    const totalOrderWeight = Number(formSelectedOrder.targetWeight || 0)
    const totalIssued = (formSelectedOrder.materialTransactions ?? [])
      .filter(t => t.transactionType === 'PRODUCTION_ISSUE')
      .reduce((s, t) => s + Number(t.grossWeight || 0), 0)
    return Math.max(0, Number((totalOrderWeight - totalIssued).toFixed(3)))
  }, [formSelectedOrder, formSelectedOrderMaterialId])

  const exceedsRemainingRequirement = useMemo(() => {
    if (section !== 'materials' || materialAction !== 'issue' || selectedMaterialRemaining === null) return false
    return selectedMaterialRemaining > 0 && Number(formGrossWeight || 0) > selectedMaterialRemaining + 0.001
  }, [section, materialAction, selectedMaterialRemaining, formGrossWeight])

  const hasInsufficientStock = useMemo(() => {
    if (section !== 'materials' || materialAction !== 'issue' || !formSelectedInventoryItem) return false
    return Number(formGrossWeight || 0) > Number(formSelectedInventoryItem.grossWeight || 0)
  }, [section, materialAction, formSelectedInventoryItem, formGrossWeight])

  const isStage6Blocked = useMemo(() => {
    if (section !== 'outputs' || !formSelectedOrder) return false
    const stageInfo = getProductionOrderStageInfo(formSelectedOrder)
    return !stageInfo.isStage6Ready
  }, [section, formSelectedOrder])

  // Reactive Order Selection Handler for Forms
  const handleFormOrderSelect = (orderId: string, opOverride?: string) => {
    setFormSelectedOrderId(orderId)
    const order = orders.find(o => o.id === orderId)
    if (!order) {
      setFormSelectedOrderMaterialId('')
      setFormSelectedJobCardId('')
      setFormSelectedInventoryItemId('')
      setFormWarehouseId('')
      setFormProductId('')
      setFormGrossWeight(0)
      setFormNetWeight(0)
      setFormFineWeight(0)
      setFormQuantity(1)
      setFormRemainingJobCardQuantity(null)
      setFormAssignedJobCardQuantity(null)
      return
    }

    if (section === 'job-cards' && orderId) {
      void (async () => {
        try {
          const currentOp = opOverride || formOperation || 'Casting'
          const freshOrder = await manufacturingApi.getOrderByIdReal(orderId, { operation: currentOp })
          if (!freshOrder || !freshOrder.id) return
          const linkedCards = await manufacturingApi.getJobCards({ manufacturingOrderId: orderId }).catch(() => freshOrder.jobCards || [])
          const orderQty = Number(freshOrder.quantity || 0)
          const { assigned, remaining } = computeOperationAllocation(linkedCards, currentOp, orderQty)

          setOrders(prev => prev.map(o => o.id === orderId ? { ...o, ...freshOrder, jobCards: linkedCards } : o))
          setFormQuantity(remaining)
          setFormRemainingJobCardQuantity(remaining)
          setFormAssignedJobCardQuantity(assigned)
        } catch (err) {
          const errorMsg = err instanceof Error ? err.message : 'Failed to fetch the latest Production Order data.'
          toast.error(errorMsg)
          setActionError(errorMsg)
        }
      })()
    }

    const parsed = parseOrderNotes(order.notes?.toString())
    const defaultMetal = (order.product as any)?.metalType ?? (order.materials?.[0] as any)?.metalType ?? parsed.metal ?? 'GOLD'
    const defaultPurity = (order.product as any)?.purity ?? (order.materials?.[0] as any)?.purity ?? parsed.purity ?? '22K (916)'

    const orderCards = (order.jobCards && order.jobCards.length > 0)
      ? order.jobCards
      : jobCards.filter(jc => (jc as any).manufacturingOrderId === order.id)

    if (section === 'materials') {
      const srcWh = order.sourceWarehouseId || sourceWarehouseOptions[0]?.value || warehouseOptions[0]?.value || ''
      setFormWarehouseId(srcWh)

      const mats = order.materials ?? []
      // Multiple BOM materials support: automatically select the first material with unissued balance
      const unissuedMat = mats.find(m => (Number(m.requiredWeight ?? m.plannedWeight ?? 0) - Number(m.issuedWeight ?? 0)) > 0.001) || mats[0]

      if (unissuedMat) {
        setFormSelectedOrderMaterialId(String(unissuedMat.id))
        const matMetal = unissuedMat.metalType || (unissuedMat.product as any)?.metalType || defaultMetal
        const matPurity = unissuedMat.purity || (unissuedMat.product as any)?.purity || defaultPurity
        setFormMetalType(matMetal)
        setFormPurity(matPurity)

        const matReq = Number(unissuedMat.requiredWeight ?? unissuedMat.plannedWeight ?? 0)
        const matIss = Number(unissuedMat.issuedWeight ?? 0)
        const rem = Math.max(0, Number((matReq - matIss).toFixed(3)))
        const defaultWt = rem > 0 ? rem : matReq
        setFormGrossWeight(defaultWt)
        setFormNetWeight(defaultWt)
        setFormFineWeight(calculateFineWeight(defaultWt, matPurity, matMetal))

        const matReqQty = Number(unissuedMat.quantity ?? 1)
        const matIssQty = Number((unissuedMat as any).issuedQuantity ?? 0)
        const remQty = Math.max(1, matReqQty - matIssQty)
        setFormQuantity(remQty)

        const compatibleItem = findCompatibleItem(matMetal, matPurity, srcWh)
        if (compatibleItem) {
          setFormSelectedInventoryItemId(compatibleItem.id)
        }
      } else {
        const firstBomItem = order.bom?.items?.[0]
        if (firstBomItem) {
          setFormSelectedOrderMaterialId(`bom:${firstBomItem.id}`)
          const matMetal = firstBomItem.metalType || defaultMetal
          const matPurity = firstBomItem.purity || defaultPurity
          setFormMetalType(matMetal)
          setFormPurity(matPurity)

          const wt = Number(firstBomItem.expectedWeight || order.targetWeight || 0)
          setFormGrossWeight(wt)
          setFormNetWeight(wt)
          setFormFineWeight(calculateFineWeight(wt, matPurity, matMetal))
          setFormQuantity(1)

          const compatibleItem = findCompatibleItem(matMetal, matPurity, srcWh)
          if (compatibleItem) {
            setFormSelectedInventoryItemId(compatibleItem.id)
          }
        } else {
          setFormSelectedOrderMaterialId('direct')
          setFormMetalType(defaultMetal)
          setFormPurity(defaultPurity)

          const tgtWt = Number(order.targetWeight || 0)
          const issuedTotal = (order.materialTransactions ?? [])
            .filter(t => t.transactionType === 'PRODUCTION_ISSUE')
            .reduce((s, t) => s + Number(t.grossWeight || 0), 0)
          const remOrderWt = Math.max(0, Number((tgtWt - issuedTotal).toFixed(3)))
          const defaultWt = remOrderWt > 0 ? remOrderWt : tgtWt
          setFormGrossWeight(defaultWt)
          setFormNetWeight(defaultWt)
          setFormFineWeight(calculateFineWeight(defaultWt, defaultPurity, defaultMetal))
          setFormQuantity(1)

          const compatibleItem = findCompatibleItem(defaultMetal, defaultPurity, srcWh)
          if (compatibleItem) {
            setFormSelectedInventoryItemId(compatibleItem.id)
          }
        }
      }

      const activeCard = orderCards.find(c => ['ASSIGNED', 'IN_PROGRESS'].includes(c.status)) || orderCards[0]
      setFormSelectedJobCardId(activeCard ? activeCard.id : '')
    } else if (section === 'outputs') {
      setFormMetalType(defaultMetal)
      setFormPurity(defaultPurity)
      setFormProductId(order.productId || productOptions[0]?.value || '')

      const completedCard = orderCards.find(c => c.status === 'COMPLETED') || orderCards[orderCards.length - 1]
      setFormSelectedJobCardId(completedCard ? completedCard.id : '')

      const tgtWh = order.targetWarehouseId || targetWarehouseOptions[0]?.value || warehouseOptions[0]?.value || ''
      setFormWarehouseId(tgtWh)

      const outputs = (order.productionOutputs ?? []).filter(o => o.qcStatus !== 'REJECTED')
      const totalProduced = outputs.reduce((sum, o) => sum + Number(o.quantity || 0), 0)
      const remQty = Math.max(1, Number(order.quantity || 1) - totalProduced)
      setFormQuantity(remQty)

      const perUnitWt = Number(order.quantity || 1) > 0 ? Number(order.targetWeight || 0) / Number(order.quantity || 1) : Number(order.targetWeight || 0)
      const expectedFinishedWt = Number((perUnitWt * remQty).toFixed(3))
      setFormGrossWeight(expectedFinishedWt)
      setFormNetWeight(expectedFinishedWt)
      setFormFineWeight(calculateFineWeight(expectedFinishedWt, defaultPurity, defaultMetal))
      setFormStoneWeight(0)
      setFormQcStatus('APPROVED')
    } else if (section === 'wastage') {
      setFormMetalType(defaultMetal)
      setFormPurity(defaultPurity)
      const matchScrap = recoveryProductOptions.find(p => p.label.toUpperCase().includes(defaultMetal.toUpperCase()) && (p.label.toUpperCase().includes(defaultPurity.toUpperCase()) || p.label.includes('SCRAP') || p.label.includes('DUST'))) || recoveryProductOptions[0]
      if (matchScrap) setFormProductId(matchScrap.value)

      const card = orderCards[0]
      if (card) setFormSelectedJobCardId(card.id)

      const destWh = order.sourceWarehouseId || sourceWarehouseOptions[0]?.value || warehouseOptions[0]?.value || ''
      setFormWarehouseId(destWh)

      const tgtWt = Number(order.targetWeight || 0)
      const defaultScrapWt = tgtWt > 0 ? Number((tgtWt * 0.035).toFixed(3)) : 0.500
      setFormGrossWeight(defaultScrapWt)
      setFormNetWeight(defaultScrapWt)
      const fine = calculateFineWeight(defaultScrapWt, defaultPurity, defaultMetal)
      setFormFineWeight(fine)
      setFormExpectedRecoveryWeight(defaultScrapWt)
      setFormActualRecoveryWeight(defaultScrapWt)

      const rate = metalRatesMap[defaultPurity.toUpperCase()] || (metalRatesMap['24K'] || 7870) * getPurityFactor(defaultPurity, defaultMetal)
      const estValue = Math.round(fine * (metalRatesMap['24K'] || 7870)) || Math.round(defaultScrapWt * (rate || 7250))
      setFormEstimatedValue(estValue)
    }
  }

  const handleFormOperationChange = (newOp: string) => {
    setFormOperation(newOp)
    if (formSelectedOrderId && formSelectedOrder) {
      const orderQty = Number(formSelectedOrder.quantity || 0)
      const { assigned, remaining } = computeOperationAllocation(formSelectedOrder.jobCards || [], newOp, orderQty)
      setFormAssignedJobCardQuantity(assigned)
      setFormRemainingJobCardQuantity(remaining)
      setFormQuantity(remaining)
    }
  }

  const handleOrderMaterialChange = (matId: string) => {
    setFormSelectedOrderMaterialId(matId)
    if (!formSelectedOrder) return

    if (!matId || matId === 'direct') {
      const parsed = parseOrderNotes(formSelectedOrder.notes?.toString())
      const orderMetal = (formSelectedOrder.product as any)?.metalType ?? parsed.metal ?? formMetalType ?? 'GOLD'
      const orderPurity = (formSelectedOrder.product as any)?.purity ?? parsed.purity ?? formPurity ?? '22K (916)'
      setFormMetalType(orderMetal)
      setFormPurity(orderPurity)

      const tgtWt = Number(formSelectedOrder.targetWeight || 0)
      const issuedTotal = (formSelectedOrder.materialTransactions ?? [])
        .filter(t => t.transactionType === 'PRODUCTION_ISSUE')
        .reduce((s, t) => s + Number(t.grossWeight || 0), 0)
      const remOrderWt = Math.max(0, Number((tgtWt - issuedTotal).toFixed(3)))
      const defaultWt = remOrderWt > 0 ? remOrderWt : tgtWt
      setFormGrossWeight(defaultWt)
      setFormNetWeight(defaultWt)
      setFormFineWeight(calculateFineWeight(defaultWt, orderPurity, orderMetal))
      setFormQuantity(1)

      const compatible = findCompatibleItem(orderMetal, orderPurity, formWarehouseId)
      if (compatible) setFormSelectedInventoryItemId(compatible.id)
      return
    }

    if (matId.startsWith('bom:')) {
      const bomItemId = matId.replace(/^bom:/, '')
      const bItem = formSelectedOrder.bom?.items?.find((bi: any) => String(bi.id) === bomItemId)
      const parsed = parseOrderNotes(formSelectedOrder.notes?.toString())
      const matMetal = bItem?.metalType || (formSelectedOrder.product as any)?.metalType || parsed.metal || formMetalType || 'GOLD'
      const matPurity = bItem?.purity || (formSelectedOrder.product as any)?.purity || parsed.purity || formPurity || '22K (916)'
      setFormMetalType(matMetal)
      setFormPurity(matPurity)

      const wt = Number(bItem?.expectedWeight || formSelectedOrder.targetWeight || 0)
      setFormGrossWeight(wt)
      setFormNetWeight(wt)
      setFormFineWeight(calculateFineWeight(wt, matPurity, matMetal))
      setFormQuantity(1)

      const compatible = findCompatibleItem(matMetal, matPurity, formWarehouseId)
      if (compatible) setFormSelectedInventoryItemId(compatible.id)
      return
    }

    const mat = formSelectedOrder.materials?.find(m => String(m.id) === String(matId))
    if (mat) {
      const matMetal = mat.metalType || (mat.product as any)?.metalType || formMetalType || 'GOLD'
      const matPurity = mat.purity || (mat.product as any)?.purity || formPurity || '22K (916)'
      setFormMetalType(matMetal)
      setFormPurity(matPurity)

      const matReq = Number(mat.requiredWeight ?? mat.plannedWeight ?? 0)
      const matIss = Number(mat.issuedWeight ?? 0)
      const rem = Math.max(0, Number((matReq - matIss).toFixed(3)))
      const wt = rem > 0 ? rem : matReq
      setFormGrossWeight(wt)
      setFormNetWeight(wt)
      setFormFineWeight(calculateFineWeight(wt, matPurity, matMetal))

      const matReqQty = Number(mat.quantity ?? 1)
      const matIssQty = Number((mat as any).issuedQuantity ?? 0)
      const remQty = Math.max(1, matReqQty - matIssQty)
      setFormQuantity(remQty)

      const compatible = findCompatibleItem(matMetal, matPurity, formWarehouseId)
      if (compatible) {
        setFormSelectedInventoryItemId(compatible.id)
      }
    }
  }

  const handleWarehouseChange = (whId: string) => {
    setFormWarehouseId(whId)
    const compatible = findCompatibleItem(formMetalType, formPurity, whId)
    if (compatible) {
      setFormSelectedInventoryItemId(compatible.id)
    }
  }

  // Auto-open and select order when navigating with routeOrderId query param / state
  useEffect(() => {
    if (section === 'materials' && routeOrderId) {
      setMaterialAction('issue')
      setFormOpen(true)
      if (orders.length > 0) {
        const found = orders.find(o => o.id === routeOrderId)
        if (found) {
          if (formSelectedOrderId !== routeOrderId) {
            handleFormOrderSelect(routeOrderId)
          }
        } else {
          manufacturingApi.getOrderByIdReal(routeOrderId).then(order => {
            if (order) {
              setOrders(prev => (prev.some(o => o.id === order.id) ? prev : [order, ...prev]))
              handleFormOrderSelect(order.id)
            }
          }).catch(() => {})
        }
      }
    }
  }, [section, routeOrderId, orders, formSelectedOrderId])

  // Auto-select compatible inventory item when rawInventoryItems finish loading
  useEffect(() => {
    if (section === 'materials' && formSelectedOrderId && !formSelectedInventoryItemId && rawInventoryItems.length > 0) {
      const compatible = findCompatibleItem(formMetalType, formPurity, formWarehouseId)
      if (compatible) {
        setFormSelectedInventoryItemId(compatible.id)
      }
    }
  }, [section, formSelectedOrderId, formSelectedInventoryItemId, rawInventoryItems, formMetalType, formPurity, formWarehouseId, findCompatibleItem])

  const handleMaterialGrossWeightChange = (wt: number) => {
    setFormGrossWeight(wt)
    setFormNetWeight(wt)
    setFormFineWeight(calculateFineWeight(wt, formPurity, formMetalType))
  }

  const handleOutputGrossWeightChange = (wt: number) => {
    setFormGrossWeight(wt)
    const net = Math.max(0, wt - formStoneWeight)
    setFormNetWeight(net)
    setFormFineWeight(calculateFineWeight(net, formPurity, formMetalType))
  }

  const handleOutputStoneWeightChange = (stoneWt: number) => {
    setFormStoneWeight(stoneWt)
    const net = Math.max(0, formGrossWeight - stoneWt)
    setFormNetWeight(net)
    setFormFineWeight(calculateFineWeight(net, formPurity, formMetalType))
  }

  const handleWastageGrossWeightChange = (wt: number) => {
    setFormGrossWeight(wt)
    setFormNetWeight(wt)
    setFormActualRecoveryWeight(wt)
    const fine = calculateFineWeight(wt, formPurity, formMetalType)
    setFormFineWeight(fine)
    const rate = metalRatesMap[formPurity.toUpperCase()] || (metalRatesMap['24K'] || 7870) * getPurityFactor(formPurity, formMetalType)
    const estValue = Math.round(fine * (metalRatesMap['24K'] || 7870)) || Math.round(wt * (rate || 7250))
    setFormEstimatedValue(estValue)
  }

  const handleWastagePurityChange = (purityStr: string) => {
    setFormPurity(purityStr)
    const fine = calculateFineWeight(formNetWeight || formGrossWeight, purityStr, formMetalType)
    setFormFineWeight(fine)
    const rate = metalRatesMap[purityStr.toUpperCase()] || (metalRatesMap['24K'] || 7870) * getPurityFactor(purityStr, formMetalType)
    const estValue = Math.round(fine * (metalRatesMap['24K'] || 7870)) || Math.round(formGrossWeight * (rate || 7250))
    setFormEstimatedValue(estValue)
  }

  // Unique customer options for Production Orders filtering
  const availableCustomerOptions = useMemo(() => {
    const map = new Map<string, string>()
    orders.forEach(o => {
      const custId = o.customerId ?? (o.customer as any)?.id
      const custName = (o.customer as any)
        ? `${(o.customer as any).firstName} ${(o.customer as any).lastName || ''}`.trim()
        : (o.customerName ? String(o.customerName) : null)
      if (custId && custName) {
        map.set(custId, custName)
      } else if (custName) {
        map.set(custName, custName)
      }
    })
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }))
  }, [orders])

  // Filtered Orders for Status Ribbon, Search, Priority, Customer and Karigar
  const filteredOrders = useMemo(() => {
    return orders.filter(order => {
      if (statusFilter !== 'ALL') {
        if (statusFilter === 'READY_FOR_ISSUE' && order.status !== 'APPROVED') return false
        if (statusFilter === 'IN_PRODUCTION' && order.status !== 'IN_PROGRESS') return false
        if (statusFilter !== 'READY_FOR_ISSUE' && statusFilter !== 'IN_PRODUCTION' && order.status !== statusFilter) return false
      }
      if (orderPriorityFilter !== 'ALL' && order.priority !== orderPriorityFilter) return false
      if (orderCustomerFilter !== 'ALL') {
        const custId = order.customerId ?? (order.customer as any)?.id
        const custName = (order.customer as any)
          ? `${(order.customer as any).firstName} ${(order.customer as any).lastName || ''}`.trim().toLowerCase()
          : (order.customerName ? String(order.customerName).toLowerCase() : '')
        const target = orderCustomerFilter.toLowerCase()
        if (custId !== orderCustomerFilter && !custName.includes(target)) return false
      }
      if (orderKarigarFilter !== 'ALL') {
        const card = order.jobCards?.[0] as any
        const empId = card?.employee?.id ?? card?.employeeId
        const krgId = card?.karigar?.id ?? card?.karigarId
        const rawTarget = orderKarigarFilter.replace(/^(emp|krg):/, '')
        if (empId !== rawTarget && krgId !== rawTarget && empId !== orderKarigarFilter && krgId !== orderKarigarFilter) return false
      }
      if (orderSearch.trim()) {
        const query = orderSearch.toLowerCase().trim()
        const orderNo = String(order.orderNumber ?? '').toLowerCase()
        const parsed = parseOrderNotes(order.notes?.toString())
        const prodName = String((order.product as any)?.name ?? parsed.designName ?? '').toLowerCase()
        const cat = String((order.product as any)?.category?.name ?? parsed.category ?? '').toLowerCase()
        const artisan = (order.jobCards?.[0]?.karigar?.name ?? order.jobCards?.[0]?.employee?.name ?? '').toLowerCase()
        const metal = String(parsed.metal ?? (order.materials?.[0] as any)?.metalType ?? (order.product as any)?.metalType ?? '').toLowerCase()
        const purity = String(parsed.purity ?? (order.materials?.[0] as any)?.purity ?? (order.product as any)?.purity ?? '').toLowerCase()
        const custName = ((order.customer as any)?.firstName ? `${(order.customer as any).firstName} ${(order.customer as any).lastName || ''}` : String(order.customerName || '')).toLowerCase()
        const soNo = String((order.salesOrder as any)?.orderNumber ?? '').toLowerCase()

        const match = orderNo.includes(query) ||
          prodName.includes(query) ||
          cat.includes(query) ||
          artisan.includes(query) ||
          metal.includes(query) ||
          purity.includes(query) ||
          custName.includes(query) ||
          soNo.includes(query)
        if (!match) return false
      }
      return true
    })
  }, [orders, statusFilter, orderPriorityFilter, orderCustomerFilter, orderKarigarFilter, orderSearch])

  const orderTotalPages = Math.max(1, Math.ceil(filteredOrders.length / orderPageSize))
  const paginatedOrders = useMemo(() => {
    return filteredOrders.slice(orderPage * orderPageSize, (orderPage + 1) * orderPageSize)
  }, [filteredOrders, orderPage, orderPageSize])

  // Filtered Job Cards for Status Ribbon, Karigar Filter, and Search
  const filteredJobCards = useMemo(() => {
    return rows.filter((row) => {
      if (jobCardStatusFilter !== 'ALL' && String(row.status) !== jobCardStatusFilter) return false
      if (jobCardKarigarFilter !== 'ALL') {
        const empId = (row as any).employeeId ?? (row as any).employee?.id
        const krgId = (row as any).karigarId ?? (row as any).karigar?.id
        const rawTarget = jobCardKarigarFilter.replace(/^(emp|krg):/, '')
        if (empId !== rawTarget && krgId !== rawTarget && empId !== jobCardKarigarFilter && krgId !== jobCardKarigarFilter) return false
      }
      if (jobCardSearch.trim()) {
        const query = jobCardSearch.toLowerCase().trim()
        const jcNo = String(row.jobCardNumber ?? '').toLowerCase()
        const moNo = String((row as any).manufacturingOrderNumber ?? (row as any).manufacturingOrder?.orderNumber ?? '').toLowerCase()
        const op = String(row.operation ?? '').toLowerCase()
        const emp = String((row as any).karigar?.name ?? (row as any).employeeName ?? (row as any).employee?.name ?? '').toLowerCase()
        const prod = String((row as any).product?.name ?? (row as any).productName ?? '').toLowerCase()
        const isStandalone = !moNo || moNo === 'standalone'
        if (query === 'standalone' && isStandalone) return true
        if (!jcNo.includes(query) && !moNo.includes(query) && !op.includes(query) && !emp.includes(query) && !prod.includes(query)) return false
      }
      return true
    })
  }, [rows, jobCardStatusFilter, jobCardKarigarFilter, jobCardSearch])

  // Filtered Materials Transactions for Materials tab
  const filteredMaterials = useMemo(() => {
    return rows.filter((row) => {
      if (materialFilterType !== 'ALL' && row.transactionType !== materialFilterType) return false
      if (materialSearch.trim()) {
        const query = materialSearch.toLowerCase().trim()
        const txNo = String(row.transactionNumber ?? row.id ?? '').toLowerCase()
        const moNo = String((row as any).orderNumber ?? (row as any).manufacturingOrder?.orderNumber ?? '').toLowerCase()
        const jcNo = String((row as any).jobCard?.jobCardNumber ?? (row as any).jobCardNumber ?? '').toLowerCase()
        const mat = String((row as any).material ?? (row as any).product?.name ?? (row as any).inventoryItem?.name ?? '').toLowerCase()
        const krg = String((row as any).karigar?.name ?? (row as any).employee ?? '').toLowerCase()
        const isStandalone = !moNo || moNo === 'standalone'
        if (query === 'standalone' && isStandalone) return true
        if (!txNo.includes(query) && !moNo.includes(query) && !jcNo.includes(query) && !mat.includes(query) && !krg.includes(query)) {
          return false
        }
      }
      return true
    })
  }, [rows, materialFilterType, materialSearch])

  const eligibleIssueTransactions = useMemo(() => {
    return materialTransactions.filter(tx => tx.transactionType === 'PRODUCTION_ISSUE' && Number(tx.remainingBalance ?? tx.grossWeight ?? 0) > 0.0001)
  }, [materialTransactions])

  const selectedIssueDetails = useMemo(() => {
    if (!formSelectedIssueTransactionId) return null
    return eligibleIssueTransactions.find(tx => tx.id === formSelectedIssueTransactionId) || null
  }, [formSelectedIssueTransactionId, eligibleIssueTransactions])

  const isReturnOverBalance = useMemo(() => {
    if (section !== 'materials' || materialAction !== 'return' || !selectedIssueDetails) return false
    const rem = Number(selectedIssueDetails.remainingBalance ?? selectedIssueDetails.grossWeight ?? 0)
    return Number(formGrossWeight || 0) > rem + 0.0001
  }, [section, materialAction, selectedIssueDetails, formGrossWeight])

  const isIssueBlocked = useMemo(() => {
    return hasInsufficientStock || exceedsRemainingRequirement || isReturnOverBalance
  }, [hasInsufficientStock, exceedsRemainingRequirement, isReturnOverBalance])

  const columns: Column[] = (() => {
    const columnsFor: Record<Exclude<Section, 'dashboard'>, Column[]> = {
      orders: [
        {
          label: 'Order Number',
          render: row => (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{
                fontFamily: 'monospace',
                fontWeight: 600,
                color: 'var(--color-primary, #f59e0b)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '4px 8px',
              }}
              onClick={() => {
                const fullOrder = orders.find(o => o.id === row.id) ?? (row as unknown as ManufacturingOrderRecord)
                setSelectedOrderForDossier(fullOrder)
                setDossierTab('overview')
              }}
            >
              <Eye size={13} /> {field(row, 'orderNumber')}
            </button>
          ),
        },
        {
          label: 'Order Date',
          render: row => row.createdAt ? new Date(String(row.createdAt)).toLocaleDateString('en-IN') : '—',
        },
        {
          label: 'Type / Customer',
          render: row => {
            const isCustomerOrder = row.orderType === 'CUSTOMER_ORDER' || Boolean(row.salesOrder) || Boolean(row.customer)
            const customerName = (row.customer as any)
              ? `${(row.customer as any).firstName} ${(row.customer as any).lastName || ''}`.trim()
              : (row.customerName ? String(row.customerName) : null)
            const soNumber = (row.salesOrder as any)?.orderNumber

            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 3,
                    fontSize: 10.5,
                    fontWeight: 700,
                    padding: '1px 6px',
                    borderRadius: 4,
                    width: 'fit-content',
                    background: isCustomerOrder ? 'rgba(59, 130, 246, 0.12)' : 'rgba(107, 114, 128, 0.12)',
                    color: isCustomerOrder ? '#3b82f6' : 'var(--color-muted-foreground)',
                    border: `1px solid ${isCustomerOrder ? 'rgba(59, 130, 246, 0.25)' : 'var(--color-border)'}`,
                  }}
                >
                  {isCustomerOrder ? 'Customer Order' : 'Stock Production'}
                </span>
                {customerName && (
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', whiteSpace: 'nowrap' }} data-testid={`row-customer-${field(row, 'orderNumber')}`}>
                    {customerName}
                  </span>
                )}
                {soNumber && (
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation()
                      navigate(`/orders?search=${soNumber}`)
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#3b82f6',
                      fontSize: 10.5,
                      cursor: 'pointer',
                      padding: 0,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 3,
                      fontFamily: 'monospace',
                      fontWeight: 600,
                    }}
                    title={`View Sales Order ${soNumber}`}
                    data-testid={`view-so-link-${field(row, 'orderNumber')}`}
                  >
                    SO: {soNumber} <ExternalLink size={9} />
                  </button>
                )}
              </div>
            )
          },
        },
        {
          label: 'Design / Product',
          render: row => {
            const parsed = parseOrderNotes(row.notes?.toString())
            const prod = (row.product as any)?.name ?? parsed.designName ?? 'Custom Bespoke'
            const cat = (row.product as any)?.category?.name ?? parsed.category
            const fullOrder = orders.find(o => o.id === row.id) ?? (row as unknown as ManufacturingOrderRecord)
            const refsCount = fullOrder.references?.length ?? (Array.isArray((row as any).references) ? (row as any).references.length : 0)
            const design = (row as any).design || (fullOrder as any).design
            const cadModel = (row as any).cadModel || (fullOrder as any).cadModel
            return (
              <div style={{ maxWidth: 260, overflow: 'hidden' }}>
                <div style={{ fontWeight: 500, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={prod}>
                    {prod}
                  </span>
                  {refsCount > 0 && (
                    <button
                      type="button"
                      title={`${refsCount} customer reference file(s) attached — click to view`}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 3,
                        padding: '1px 6px',
                        borderRadius: 4,
                        fontSize: 10.5,
                        fontWeight: 600,
                        background: 'rgba(234, 179, 8, 0.15)',
                        color: '#eab308',
                        border: '1px solid rgba(234, 179, 8, 0.3)',
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                      onClick={(e) => {
                        e.stopPropagation()
                        setSelectedOrderForDossier(fullOrder)
                        setDossierTab('references')
                      }}
                    >
                      <Film size={10} /> {refsCount} ref{refsCount > 1 ? 's' : ''}
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 2, alignItems: 'center' }}>
                  {design && (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 2,
                        padding: '1px 5px',
                        borderRadius: 3,
                        fontSize: 10,
                        fontWeight: 700,
                        background: 'rgba(168, 85, 247, 0.15)',
                        color: '#a855f7',
                        border: '1px solid rgba(168, 85, 247, 0.3)',
                      }}
                      title={`Design: ${design.designNumber} - ${design.name}`}
                    >
                      DSG: {design.designNumber}
                    </span>
                  )}
                  {cadModel && (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 2,
                        padding: '1px 5px',
                        borderRadius: 3,
                        fontSize: 10,
                        fontWeight: 700,
                        background: 'rgba(6, 182, 212, 0.15)',
                        color: '#06b6d4',
                        border: '1px solid rgba(6, 182, 212, 0.3)',
                      }}
                      title={`CAD Model: ${cadModel.cadNumber} (v${cadModel.version})`}
                    >
                      CAD v{cadModel.version}
                    </span>
                  )}
                  {cat && (
                    <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {cat}
                    </span>
                  )}
                </div>
              </div>
            )
          },
        },
        {
          label: 'Metal & Purity',
          render: row => {
            const parsed = parseOrderNotes(row.notes?.toString())
            const mat = (row.materials as any[])?.[0]
            const metal = (row.product as any)?.metalType ?? mat?.metalType ?? parsed.metal
            const purity = (row.product as any)?.purity ?? mat?.purity ?? parsed.purity
            const formatted = formatMetalAndPurity(metal, purity)
            return (
              <span style={{ fontWeight: 500, whiteSpace: 'nowrap', fontSize: 12.5 }} title={formatted}>
                {formatted}
              </span>
            )
          },
        },
        {
          label: 'Quantity & Progress',
          render: row => {
            const ordered = Number(row.quantity ?? 1)
            const produced = Number((row as any).producedQuantity ?? 0)
            const remaining = Math.max(0, ordered - produced)
            const pct = Math.min(100, Math.round((produced / Math.max(1, ordered)) * 100))
            return (
              <div style={{ minWidth: 120 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 600 }}>
                  <span>{produced}/{ordered} pcs</span>
                  <span style={{ color: pct === 100 ? '#22c55e' : 'var(--color-muted-foreground)' }}>{pct}%</span>
                </div>
                <div style={{ width: '100%', height: 5, background: 'var(--color-border)', borderRadius: 3, overflow: 'hidden', marginTop: 3 }}>
                  <div
                    style={{
                      width: `${pct}%`,
                      height: '100%',
                      background: pct === 100 ? '#22c55e' : 'var(--color-primary, #f59e0b)',
                      borderRadius: 3,
                    }}
                  />
                </div>
                {remaining > 0 && produced > 0 && (
                  <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                    {remaining} remaining
                  </div>
                )}
              </div>
            )
          },
        },
        { label: 'Target Wt', render: row => weight(row, 'targetWeight') },
        {
          label: 'Assigned Karigar',
          render: row => {
            const cards = (row.jobCards as any[]) ?? []
            const artisan = cards[0]?.karigar?.name
              ?? (cards[0]?.employee
                ? (cards[0].employee.name ?? `${cards[0].employee.firstName ?? ''} ${cards[0].employee.lastName ?? ''}`.trim())
                : 'Unassigned')
            return (
              <span style={{ fontSize: 12, color: artisan === 'Unassigned' ? 'var(--color-muted-foreground)' : 'var(--color-foreground)' }}>
                {artisan}
              </span>
            )
          },
        },
        {
          label: 'Due Date',
          render: row => row.plannedEndDate ? new Date(String(row.plannedEndDate)).toLocaleDateString('en-IN') : '—',
        },
        {
          label: 'Status',
          render: row => {
            const st = String(row.status ?? 'DRAFT')
            const cfg = ORDER_STATUS_COLORS[st] ?? ORDER_STATUS_COLORS.DRAFT
            return (
              <span
                style={{
                  display: 'inline-block',
                  padding: '3px 8px',
                  borderRadius: 999,
                  fontSize: 11,
                  fontWeight: 600,
                  backgroundColor: cfg.bg,
                  color: cfg.color,
                  border: `1px solid ${cfg.border}`,
                }}
              >
                {st.replaceAll('_', ' ')}
              </span>
            )
          },
        },
        {
          label: 'Priority',
          render: row => {
            const pr = String(row.priority ?? 'MEDIUM')
            const cfg = PRIORITY_COLORS[pr] ?? PRIORITY_COLORS.MEDIUM
            return (
              <span style={{ fontSize: 11, fontWeight: 600, color: cfg.color }}>
                {pr}
              </span>
            )
          },
        },
        {
          label: 'Actions',
          render: row => {
            const fullOrder = orders.find(o => o.id === row.id) ?? (row as unknown as ManufacturingOrderRecord)
            const soNumber = (fullOrder.salesOrder as any)?.orderNumber ?? (row.salesOrder as any)?.orderNumber
            return (
              <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  title={`Open full workflow and details for ${fullOrder.orderNumber}`}
                  aria-label={`View ${fullOrder.orderNumber}`}
                  onClick={() => {
                    setSelectedOrderForDossier(fullOrder)
                    setDossierTab('overview')
                  }}
                >
                  <Eye size={12} /> View
                </button>
                {soNumber && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    title={`View Sales Order ${soNumber}`}
                    aria-label={`View Sales Order ${soNumber}`}
                    data-testid={`action-view-so-${fullOrder.orderNumber}`}
                    onClick={() => navigate(`/orders?search=${encodeURIComponent(soNumber)}`)}
                  >
                    <ExternalLink size={12} /> View SO
                  </button>
                )}
              </div>
            )
          },
        },
      ],
      boms: [
        { label: 'BOM Number', render: row => field(row, 'bomNumber') },
        { label: 'Name', render: row => field(row, 'name') },
        { label: 'Version', render: row => field(row, 'version') },
        { label: 'Target', render: row => `${field(row, 'targetQuantity')} ${field(row, 'targetUnit')}` },
        { label: 'Materials', render: row => {
          if (!Array.isArray(row.items)) return '—'
          return row.items.map(item => {
            const material = item as Row
            return `${field(material, 'itemType')}: ${field(material, 'expectedWeight')} ${field(material, 'unit')}`
          }).join(', ') || '—'
        } },
        { label: 'Metal Weight', render: row => weight(row, 'estimatedMetalWeight') },
        { label: 'Stone Weight', render: row => weight(row, 'estimatedStoneWeight') },
        { label: 'Active', render: row => row.isActive ? 'Yes' : 'No' },
        { label: 'Actions', render: row => <button className="btn btn-secondary btn-sm" onClick={() => void changeBomActiveState(row)}>{row.isActive ? 'Deactivate' : 'Activate'}</button> },
      ],
      'job-cards': [
        {
          label: 'Job Card #',
          render: row => (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{
                fontFamily: 'monospace',
                fontWeight: 600,
                color: 'var(--color-primary, #f59e0b)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '4px 8px',
              }}
              onClick={async () => {
                const fullCard = await manufacturingApi.getJobCardByIdReal(String(row.id)).catch(() => row as any)
                setSelectedJobCardForDossier(fullCard)
              }}
            >
              <Eye size={13} /> {field(row, 'jobCardNumber')}
            </button>
          ),
        },
        {
          label: 'Order & Customer',
          render: row => {
            const mo = (row.manufacturingOrder as any)?.orderNumber ?? row.manufacturingOrderNumber ?? field(row, 'manufacturingOrder')
            const prod = (row.manufacturingOrder as any)?.product?.name ?? (row as any).productName
            const cust = (row.customer as any)
              ? `${(row.customer as any).firstName} ${(row.customer as any).lastName || ''}`.trim()
              : (row.manufacturingOrder as any)?.customer
                ? `${(row.manufacturingOrder as any).customer.firstName} ${(row.manufacturingOrder as any).customer.lastName || ''}`.trim()
                : null
            const soNumber = (row.salesOrder as any)?.orderNumber ?? (row.manufacturingOrder as any)?.salesOrder?.orderNumber
            const design = (row as any).design || (row.manufacturingOrder as any)?.design
            const cadModel = (row as any).cadModel || (row.manufacturingOrder as any)?.cadModel

            return (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>{mo}</span>
                  {design && (
                    <span
                      style={{
                        padding: '1px 4px',
                        borderRadius: 3,
                        fontSize: 9.5,
                        fontWeight: 700,
                        background: 'rgba(168, 85, 247, 0.15)',
                        color: '#a855f7',
                        border: '1px solid rgba(168, 85, 247, 0.3)',
                      }}
                      title={`Design: ${design.designNumber}`}
                    >
                      DSG: {design.designNumber}
                    </span>
                  )}
                  {cadModel && (
                    <span
                      style={{
                        padding: '1px 4px',
                        borderRadius: 3,
                        fontSize: 9.5,
                        fontWeight: 700,
                        background: 'rgba(6, 182, 212, 0.15)',
                        color: '#06b6d4',
                        border: '1px solid rgba(6, 182, 212, 0.3)',
                      }}
                      title={`CAD v${cadModel.version}`}
                    >
                      CAD v{cadModel.version}
                    </span>
                  )}
                </div>
                {prod && <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{prod}</div>}
                {cust && (
                  <div style={{ fontSize: 11, color: '#3b82f6', fontWeight: 500 }}>
                    Cust: {cust} {soNumber ? `(${soNumber})` : ''}
                  </div>
                )}
              </div>
            )
          },
        },
        {
          label: 'Operation Stage',
          render: row => (
            <span style={{ fontWeight: 500, display: 'inline-block', padding: '2px 8px', borderRadius: 4, background: 'rgba(255,255,255,0.06)' }}>
              {field(row, 'operation')}
            </span>
          ),
        },
        {
          label: 'Assigned Artisan',
          render: row => {
            const emp = (row.employee as any)
            const krg = (row.karigar as any)
            if (krg) {
              const isExternal = krg.artisanType === 'EXTERNAL_ARTISAN'
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={{
                    display: 'inline-block',
                    alignSelf: 'flex-start',
                    fontSize: 10,
                    fontWeight: 700,
                    padding: '2px 6px',
                    borderRadius: 999,
                    background: isExternal ? 'rgba(168, 85, 247, 0.15)' : 'rgba(59, 130, 246, 0.15)',
                    color: isExternal ? '#c084fc' : '#60a5fa',
                    border: `1px solid ${isExternal ? 'rgba(168, 85, 247, 0.3)' : 'rgba(59, 130, 246, 0.3)'}`,
                  }}>
                    {isExternal ? 'External Artisan' : 'Contract Worker'}
                  </span>
                  <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--color-foreground)' }}>
                    {krg.name}{krg.workshopName ? ` (${krg.workshopName})` : ''}
                  </span>
                </div>
              )
            }
            if (emp) {
              const empName = emp.name ?? `${emp.firstName ?? ''} ${emp.lastName ?? ''}`.trim()
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={{
                    display: 'inline-block',
                    alignSelf: 'flex-start',
                    fontSize: 10,
                    fontWeight: 700,
                    padding: '2px 6px',
                    borderRadius: 999,
                    background: 'rgba(16, 185, 129, 0.15)',
                    color: '#34d399',
                    border: '1px solid rgba(16, 185, 129, 0.3)',
                  }}>
                    Permanent Employee (HR)
                  </span>
                  <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--color-foreground)' }}>
                    {empName}
                  </span>
                </div>
              )
            }
            return (
              <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                Unassigned
              </span>
            )
          },
        },
        {
          label: 'Planned / Done Qty',
          render: row => `${field(row, 'plannedQuantity')} / ${field(row, 'completedQuantity')} pcs`,
        },
        {
          label: 'Issued / Returned Wt',
          render: row => `${weight(row, 'issuedWeight')} / ${weight(row, 'returnedWeight')}`,
        },
        {
          label: 'Labour Rate',
          render: row => row.labourRate != null ? `₹${Number(row.labourRate).toLocaleString('en-IN')}` : '—',
        },
        {
          label: 'Status',
          render: row => {
            const st = String(row.status ?? 'PENDING')
            const cfg = ORDER_STATUS_COLORS[st] ?? ORDER_STATUS_COLORS.DRAFT
            return (
              <span
                style={{
                  display: 'inline-block',
                  padding: '3px 8px',
                  borderRadius: 999,
                  fontSize: 11,
                  fontWeight: 600,
                  backgroundColor: cfg.bg,
                  color: cfg.color,
                  border: `1px solid ${cfg.border}`,
                }}
              >
                {st.replaceAll('_', ' ')}
              </span>
            )
          },
        },
        {
          label: 'Actions',
          render: row => {
            const st = String(row.status)
            return (
              <div style={{ display: 'inline-flex', flexDirection: 'row', gap: 6, flexWrap: 'nowrap', alignItems: 'center', whiteSpace: 'nowrap', minWidth: 220 }}>
                {['PENDING', 'ASSIGNED'].includes(st) && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                    disabled={!row.employeeId && !(row as any).karigarId && !(row as any).employee && !(row as any).karigar}
                    title={(!row.employeeId && !(row as any).karigarId && !(row as any).employee && !(row as any).karigar) ? 'Assign an artisan before starting' : 'Start bench work'}
                    onClick={() => void startJobCard(row)}
                  >
                    Start
                  </button>
                )}
                {st === 'IN_PROGRESS' && (
                  <button type="button" className="btn btn-primary btn-sm" style={{ whiteSpace: 'nowrap', flexShrink: 0 }} onClick={() => setCompletingJobCard(row)}>
                    Complete
                  </button>
                )}
                {!['COMPLETED', 'CANCELLED'].includes(st) && (
                  <button type="button" className="btn btn-secondary btn-sm" style={{ whiteSpace: 'nowrap', flexShrink: 0 }} onClick={() => setReassigningJobCard(row)}>
                    Reassign
                  </button>
                )}
                {!['COMPLETED', 'CANCELLED'].includes(st) && (
                  <button type="button" className="btn btn-secondary btn-sm" style={{ color: '#ef4444', whiteSpace: 'nowrap', flexShrink: 0 }} onClick={() => void handleCancelJobCard(row)}>
                    Cancel
                  </button>
                )}
              </div>
            )
          },
        },
      ],
      materials: [
        {
          label: 'Transaction #',
          render: row => (
            <span style={{ fontFamily: 'monospace', fontWeight: 600, color: 'var(--color-primary, #f59e0b)' }}>
              {field(row, 'transactionNumber') || field(row, 'id')}
            </span>
          ),
        },
        {
          label: 'Type',
          render: row => {
            const isIssue = row.transactionType === 'PRODUCTION_ISSUE'
            return (
              <span style={{
                display: 'inline-block',
                padding: '2px 8px',
                borderRadius: 999,
                fontSize: 10.5,
                fontWeight: 700,
                background: isIssue ? 'rgba(34, 197, 94, 0.15)' : 'rgba(59, 130, 246, 0.15)',
                color: isIssue ? '#4ade80' : '#60a5fa',
                border: `1px solid ${isIssue ? 'rgba(34, 197, 94, 0.3)' : 'rgba(59, 130, 246, 0.3)'}`,
              }}>
                {isIssue ? 'Issue (Metal/Stone)' : 'Return (Scrap/Metal)'}
              </span>
            )
          },
        },
        {
          label: 'Order Reference',
          render: row => {
            const mo = (row.manufacturingOrder as any)?.orderNumber ?? row.orderNumber
            return mo ? (
              <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>{mo}</span>
            ) : (
              <span style={{
                display: 'inline-block',
                padding: '1px 6px',
                borderRadius: 999,
                fontSize: 10,
                fontWeight: 700,
                background: 'rgba(245, 158, 11, 0.15)',
                color: '#f59e0b',
                border: '1px solid rgba(245, 158, 11, 0.3)',
              }}>
                Standalone
              </span>
            )
          },
        },
        {
          label: 'Job Card',
          render: row => {
            const jcNo = (row.jobCard as any)?.jobCardNumber ?? row.jobCardNumber ?? field(row, 'jobCard')
            return jcNo ? (
              <span style={{ fontFamily: 'monospace', fontSize: 11.5, fontWeight: 500, color: '#93c5fd' }}>
                {jcNo}
              </span>
            ) : (
              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>—</span>
            )
          },
        },
        {
          label: 'Material / Product',
          render: row => {
            const matName = (row.product as any)?.name ?? (row.inventoryItem as any)?.name ?? row.material ?? 'Raw Bullion / Metal'
            const purity = (row.inventoryItem as any)?.purity ?? (row.product as any)?.purity ?? (row.orderMaterial as any)?.purity ?? row.purity
            return (
              <div>
                <div style={{ fontWeight: 500 }}>{matName}</div>
                {purity && <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{purity}</div>}
              </div>
            )
          },
        },
        {
          label: 'Assigned Artisan',
          render: row => {
            const krg = (row.karigar as any) ?? (row.jobCard as any)?.karigar
            const emp = (row.jobCard as any)?.employee
            if (krg) {
              return (
                <div>
                  <div style={{ fontSize: 12, fontWeight: 500 }}>{krg.name}</div>
                  <div style={{ fontSize: 10, color: '#93c5fd' }}>{krg.artisanType === 'EXTERNAL_ARTISAN' ? 'External Artisan' : 'Contract Worker'}</div>
                </div>
              )
            }
            if (emp) {
              const empName = emp.name ?? `${emp.firstName ?? ''} ${emp.lastName ?? ''}`.trim()
              return (
                <div>
                  <div style={{ fontSize: 12, fontWeight: 500 }}>{empName}</div>
                  <div style={{ fontSize: 10, color: '#34d399' }}>Permanent Employee</div>
                </div>
              )
            }
            return <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>—</span>
          },
        },
        {
          label: 'Vault / Warehouse',
          render: row => (row.warehouse as any)?.name ?? row.warehouse ?? 'Main Vault',
        },
        {
          label: 'Gross Weight',
          render: row => (
            <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>
              {Number(row.grossWeight || 0).toFixed(3)} g
            </span>
          ),
        },
        {
          label: 'Return Balance',
          render: row => {
            if (row.transactionType !== 'PRODUCTION_ISSUE') return '—'
            const rem = Number(row.remainingBalance ?? row.grossWeight ?? 0)
            const st = row.returnStatus || (rem <= 0.0001 ? 'FULLY_RETURNED' : 'UNRETURNED')
            return (
              <div>
                <span style={{ fontFamily: 'monospace', fontWeight: 600, color: rem <= 0.0001 ? '#22c55e' : '#f59e0b' }}>
                  {rem.toFixed(3)} g
                </span>
                <div style={{ fontSize: 10, fontWeight: 600, color: rem <= 0.0001 ? '#22c55e' : (rem < Number(row.grossWeight) ? '#60a5fa' : '#94a3b8') }}>
                  {st.replaceAll('_', ' ')}
                </div>
              </div>
            )
          },
        },
        {
          label: 'Date',
          render: row => {
            const d = row.createdAt ? new Date(row.createdAt) : null
            return d ? d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'
          },
        },
      ],
      outputs: [
        { label: 'Output Number', render: row => field(row, 'outputNumber') },
        { label: 'Production Order', render: row => field(row, 'manufacturingOrderId') },
        { label: 'Job Card', render: row => field(row, 'jobCardId') },
        { label: 'Product', render: row => field(row, 'product') },
        { label: 'Barcode', render: row => <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>{field(row, 'barcode')}</span> },
        { label: 'Quantity', render: row => field(row, 'quantity') },
        { label: 'Gross Weight', render: row => weight(row, 'grossWeight') },
        { label: 'Net Weight', render: row => weight(row, 'netWeight') },
        { label: 'Total Cost', render: row => currency(row, 'totalCost') },
        {
          label: 'QC Status',
          render: row => (
            <select
              className="input"
              aria-label={`QC status for ${field(row, 'outputNumber')}`}
              value={String(row.qcStatus ?? 'PENDING')}
              disabled={saving}
              onChange={event => void changeOutputQcStatus(row, event.target.value as ProductionOutputRecord['qcStatus'])}
            >
              {['PENDING', 'APPROVED', 'REJECTED', 'REWORK_REQUIRED'].map(status => (
                <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>
              ))}
            </select>
          ),
        },
        {
          label: 'Print Tag',
          render: row => (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              title="Print Jewellery Barcode Tag"
              onClick={() => {
                setPrintTagTarget({
                  barcode: String(row.barcode ?? ''),
                  productName: typeof row.product === 'object' ? (row.product as any)?.name : String(row.product ?? 'Finished Jewellery'),
                  grossWeight: Number(row.grossWeight ?? 0),
                  netWeight: Number(row.netWeight ?? 0),
                  purity: '22K (916)',
                  sku: typeof row.product === 'object' ? (row.product as any)?.sku : 'JWL-ITEM',
                })
              }}
            >
              <Printer size={13} /> Print Tag
            </button>
          ),
        },
      ],
      wastage: [
        { label: 'Recovery Number', render: row => field(row, 'recoveryNumber') },
        { label: 'Production Order', render: row => field(row, 'manufacturingOrderId') },
        { label: 'Inventory Product', render: row => field(row, 'product') },
        { label: 'Warehouse', render: row => field(row, 'warehouse') },
        { label: 'Material', render: row => field(row, 'itemType') },
        { label: 'Purity', render: row => field(row, 'purity') },
        { label: 'Wastage Weight', render: row => weight(row, 'grossWeight') },
        { label: 'Recovered Weight', render: row => weight(row, 'actualRecoveryWeight') },
        { label: 'Remaining Loss', render: row => `${Math.max(0, Number(row.grossWeight ?? 0) - Number(row.actualRecoveryWeight ?? 0)).toFixed(3)} g` },
        { label: 'Disposition', render: row => (
          <select
            className="input"
            aria-label={`Disposition for ${field(row, 'recoveryNumber')}`}
            value={String(row.dispositionStatus ?? 'HELD')}
            onChange={event => void changeWastageDisposition(row, event.target.value)}
          >
            {['HELD', 'REFINED', 'SENT_FOR_MELTING', 'DISCARDED'].map(status => (
              <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>
            ))}
          </select>
        ) },
      ],
      costing: [
        { label: 'Order Number', render: row => field(row, 'orderNumber') },
        { label: 'Status', render: row => field(row, 'status') },
        { label: 'Material Cost', render: row => currency(row, 'totalMaterialCost') },
        { label: 'Labour Cost', render: row => currency(row, 'totalLabourCost') },
        { label: 'Other Cost', render: row => currency(row, 'totalOtherCost') },
        { label: 'Total Cost', render: row => currency(row, 'totalCost') },
        { label: 'Consumed Weight', render: row => weight(row, 'totalConsumedWeight') },
        { label: 'Recovered Scrap', render: row => weight(row, 'totalRecoveredScrap') },
        {
          label: 'Reconciliation',
          render: row => {
            const hasDiscrepancy = Boolean(row.hasDiscrepancy)
            const diff = Number(row.unexplainedDifference ?? 0)
            if (hasDiscrepancy && diff > 0.001) {
              return (
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    color: '#ef4444',
                    background: 'rgba(239, 68, 68, 0.1)',
                    padding: '2px 8px',
                    borderRadius: 4,
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  ⚠️ Flagged ({diff.toFixed(3)} g)
                </span>
              )
            }
            return (
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: '#22c55e',
                  background: 'rgba(34, 197, 94, 0.1)',
                  padding: '2px 8px',
                  borderRadius: 4,
                  border: '1px solid rgba(34, 197, 94, 0.3)',
                  whiteSpace: 'nowrap',
                }}
              >
                ✓ Balanced
              </span>
            )
          },
        },
      ],
    }
    return section === 'dashboard' ? [] : columnsFor[section]
  })()

  if (loading) return <LoadingState />
  if (error) return <ErrorState message={error} onRetry={() => void loadData()} />

  const newLabel = section === 'orders' ? 'New Production Order'
    : section === 'boms' ? 'New BOM'
      : section === 'job-cards' ? 'New Job Card'
        : section === 'materials' ? 'Record Material Movement'
          : section === 'outputs' ? 'Record Finished Goods'
            : section === 'wastage' ? 'Record Wastage / Recovery' : ''
  const supportsCreate = Boolean(newLabel)

  // Status Ribbon Counts
  const draftCount = orders.filter(o => o.status === 'DRAFT').length
  const submittedCount = orders.filter(o => o.status === 'SUBMITTED').length
  const readyCount = orders.filter(o => o.status === 'APPROVED').length
  const inProdCount = orders.filter(o => o.status === 'IN_PROGRESS').length
  const inQcCount = orders.filter(o => o.status === 'IN_QC').length
  const partiallyCompletedCount = orders.filter(o => o.status === 'PARTIALLY_COMPLETED').length
  const onHoldCount = orders.filter(o => o.status === 'ON_HOLD').length
  const completedCount = orders.filter(o => o.status === 'COMPLETED').length
  const cancelledCount = orders.filter(o => o.status === 'CANCELLED').length

  // Job Card Status Ribbon Counts
  const jcAllCount = jobCards.length
  const jcPendingCount = jobCards.filter(c => c.status === 'PENDING').length
  const jcAssignedCount = jobCards.filter(c => c.status === 'ASSIGNED').length
  const jcInProgressCount = jobCards.filter(c => c.status === 'IN_PROGRESS').length
  const jcCompletedCount = jobCards.filter(c => c.status === 'COMPLETED').length
  const jcCancelledCount = jobCards.filter(c => c.status === 'CANCELLED').length

  return (
    <main style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 18, minWidth: 0 }}>
      <style>{`
        .production-orders-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 16px;
        }
        @media (max-width: 1200px) {
          .production-orders-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
          }
        }
        @media (max-width: 680px) {
          .production-orders-grid {
            grid-template-columns: 1fr !important;
          }
        }
        .production-order-card {
          transition: transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
        }
        .production-order-card:hover {
          transform: translateY(-2px);
          border-color: rgba(245, 158, 11, 0.45) !important;
          box-shadow: 0 6px 16px rgba(0, 0, 0, 0.35) !important;
        }
      `}</style>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, color: 'var(--color-foreground)' }}>{sectionTitles[section]}</h1>
          <p style={{ margin: '5px 0 0', fontSize: 13, color: 'var(--color-muted-foreground)' }}>
            {section === 'dashboard'
              ? 'Production activity and recorded manufacturing data.'
              : 'Company and branch-scoped records from the manufacturing system.'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-secondary btn-sm" onClick={() => void loadData()}><RefreshCw size={14} /> Refresh</button>
          {section === 'dashboard' && (
            <>
              <button className="btn btn-secondary btn-sm" onClick={() => navigate('/manufacturing/job-cards')}>
                <Plus size={14} /> New Job Card
              </button>
              <button className="btn btn-primary btn-sm" onClick={() => navigate('/manufacturing/orders')}>
                <Plus size={14} /> New Production Order
              </button>
            </>
          )}
          {supportsCreate && (
            <button
              className="btn btn-primary btn-sm"
              onClick={() => {
                setActionError('')
                setFormOpen(current => {
                  if (!current) {
                    setSelectedCategory('Necklace')
                    setCustomCategory('')
                    setBomItemCount(1)
                    setBomItemMetals({ 0: 'GOLD' })
                    setBomItemPurities({ 0: '22K (916)' })
                    setFormBomName('')
                    setFormBomProductId('')
                    setIsBomNameManuallyEdited(false)
                  }
                  if (!current && section === 'outputs') setOutputRequestKey(globalThis.crypto.randomUUID())
                  if (!current && section === 'wastage') setWastageRequestKey(globalThis.crypto.randomUUID())
                  return !current
                })
              }}
            >
              <Plus size={14} /> {newLabel}
            </button>
          )}
        </div>
      </header>

      {actionError && <p role="alert" style={{ margin: 0, color: 'hsl(var(--destructive))', fontSize: 13 }}>{actionError}</p>}

      {/* Clean, Non-Duplicate Manufacturing Dashboard */}
      {section === 'dashboard' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 20, minWidth: 0 }}>
          {/* Section 1: Non-Duplicate KPI Summary Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
            {/* Card 1: Total Orders */}
            <div className="data-table-wrap" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--color-muted-foreground)' }}>Total production orders</span>
                <span style={{ padding: '2px 8px', borderRadius: 9999, fontSize: 11, fontWeight: 600, background: 'rgba(59, 130, 246, 0.15)', color: '#60a5fa' }}>Orders</span>
              </div>
              <div style={{ fontSize: 26, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 2 }}>
                {metrics?.totalOrders ?? 0}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                <span>Draft: <strong style={{ color: 'var(--color-foreground)' }}>{draftCount}</strong></span>
                <span>•</span>
                <span>Submitted: <strong style={{ color: 'var(--color-foreground)' }}>{submittedCount}</strong></span>
                <span>•</span>
                <span>Active: <strong style={{ color: '#eab308' }}>{inProdCount}</strong></span>
                <span>•</span>
                <span>Done: <strong style={{ color: '#22c55e' }}>{completedCount}</strong></span>
              </div>
            </div>

            {/* Card 2: Active Job Cards */}
            <div className="data-table-wrap" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--color-muted-foreground)' }}>Active Job Cards</span>
                <span style={{ padding: '2px 8px', borderRadius: 9999, fontSize: 11, fontWeight: 600, background: 'rgba(234, 179, 8, 0.15)', color: '#eab308' }}>Floor</span>
              </div>
              <div style={{ fontSize: 26, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 2 }}>
                {metrics?.inProgressJobCards ?? 0}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                <span style={{ color: (metrics?.pendingJobCards ?? 0) > 0 ? '#f97316' : 'inherit' }}>
                  {metrics?.pendingJobCards ?? 0} pending artisan assignment
                </span>
              </div>
            </div>

            {/* Card 3: Awaiting QC */}
            <div className="data-table-wrap" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--color-muted-foreground)' }}>Awaiting QC</span>
                <span style={{ padding: '2px 8px', borderRadius: 9999, fontSize: 11, fontWeight: 600, background: 'rgba(168, 85, 247, 0.15)', color: '#c084fc' }}>Inspection</span>
              </div>
              <div style={{ fontSize: 26, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 2 }}>
                {metrics?.awaitingQcOrders ?? 0}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Completed pieces awaiting final hallmarking/QC
              </div>
            </div>

            {/* Card 4: Materials Issued */}
            <div className="data-table-wrap" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--color-muted-foreground)' }}>Materials issued</span>
                <span style={{ padding: '2px 8px', borderRadius: 9999, fontSize: 11, fontWeight: 600, background: 'rgba(217, 119, 6, 0.15)', color: '#fbbf24' }}>Consumed</span>
              </div>
              <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 2 }}>
                {`${(metrics?.totalIssuedWeight ?? orders.flatMap(order => order.materialTransactions ?? []).filter(tx => tx.transactionType === 'PRODUCTION_ISSUE').reduce((total, tx) => total + Number(tx.grossWeight || 0), 0)).toFixed(3)} g`}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Gold and precious metals issued to workshop
              </div>
            </div>

            {/* Card 5: Finished Goods Produced */}
            <div className="data-table-wrap" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--color-muted-foreground)' }}>Finished goods produced</span>
                <span style={{ padding: '2px 8px', borderRadius: 9999, fontSize: 11, fontWeight: 600, background: 'rgba(34, 197, 94, 0.15)', color: '#4ade80' }}>Output</span>
              </div>
              <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 2 }}>
                {`${metrics?.totalFinishedQty ?? 0} pcs / ${metrics?.totalFinishedWeight ?? 0} g`}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Completed & QC approved finished jewellery
              </div>
            </div>

            {/* Card 6: Wastage / Recovery */}
            <div className="data-table-wrap" style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--color-muted-foreground)' }}>Wastage / recovery</span>
                <span style={{ padding: '2px 8px', borderRadius: 9999, fontSize: 11, fontWeight: 600, background: 'rgba(239, 68, 68, 0.15)', color: '#f87171' }}>Scrap</span>
              </div>
              <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 2 }}>
                {`${metrics?.totalScrapWeight ?? 0} g / ${metrics?.totalRecoveredWeight ?? 0} g`}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Scrap generated vs. recovered metal
              </div>
            </div>
          </div>

          {/* Section 2: Production Stage Progress Pipeline */}
          <div className="data-table-wrap" style={{ padding: '18px 20px', display: 'grid', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--color-foreground)' }}>Production Lifecycle Progress</h3>
                <p style={{ margin: '3px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  Current workflow distribution across all active and completed manufacturing orders.
                </p>
              </div>
              <div style={{ display: 'flex', gap: 12, fontSize: 12, flexWrap: 'wrap' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#94a3b8' }} /> Draft ({draftCount})
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#818cf8' }} /> Ready ({readyCount})
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#eab308' }} /> In Production ({inProdCount})
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#c084fc' }} /> QC ({metrics?.awaitingQcOrders ?? inQcCount})
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#22c55e' }} /> Completed ({completedCount})
                </span>
                {cancelledCount > 0 && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#ef4444' }} /> Cancelled ({cancelledCount})
                  </span>
                )}
              </div>
            </div>

            {/* Segmented Progress Bar */}
            <div style={{ height: 10, width: '100%', background: 'var(--color-muted, #1e293b)', borderRadius: 9999, overflow: 'hidden', display: 'flex' }}>
              {orders.length > 0 ? (
                <>
                  <div style={{ width: `${(draftCount / orders.length) * 100}%`, background: '#94a3b8' }} title={`Draft: ${draftCount}`} />
                  <div style={{ width: `${(readyCount / orders.length) * 100}%`, background: '#818cf8' }} title={`Ready for Issue: ${readyCount}`} />
                  <div style={{ width: `${(inProdCount / orders.length) * 100}%`, background: '#eab308' }} title={`In Production: ${inProdCount}`} />
                  <div style={{ width: `${((metrics?.awaitingQcOrders ?? inQcCount) / orders.length) * 100}%`, background: '#c084fc' }} title={`Awaiting QC: ${metrics?.awaitingQcOrders ?? inQcCount}`} />
                  <div style={{ width: `${(completedCount / orders.length) * 100}%`, background: '#22c55e' }} title={`Completed: ${completedCount}`} />
                  <div style={{ width: `${(cancelledCount / orders.length) * 100}%`, background: '#ef4444' }} title={`Cancelled: ${cancelledCount}`} />
                </>
              ) : (
                <div style={{ width: '100%', background: 'var(--color-border)', opacity: 0.5 }} />
              )}
            </div>
          </div>

          {/* Section 3: Important Alerts / Actions */}
          {((metrics?.awaitingQcOrders ?? 0) > 0 || (metrics?.pendingJobCards ?? 0) > 0 || onHoldCount > 0) ? (
            <div style={{ display: 'grid', gap: 10 }}>
              {(metrics?.awaitingQcOrders ?? 0) > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', borderRadius: 8, background: 'rgba(168, 85, 247, 0.1)', border: '1px solid rgba(168, 85, 247, 0.3)', color: '#c084fc', fontSize: 13 }}>
                  <AlertTriangle size={16} />
                  <span><strong>Quality Inspection:</strong> {metrics?.awaitingQcOrders} order(s) are waiting for quality control inspection and hallmarking.</span>
                </div>
              )}
              {(metrics?.pendingJobCards ?? 0) > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', borderRadius: 8, background: 'rgba(234, 179, 8, 0.1)', border: '1px solid rgba(234, 179, 8, 0.3)', color: '#eab308', fontSize: 13 }}>
                  <Clock size={16} />
                  <span><strong>Artisan Assignment:</strong> {metrics?.pendingJobCards} job card(s) are awaiting assignment to a karigar / goldsmith bench.</span>
                </div>
              )}
              {onHoldCount > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', borderRadius: 8, background: 'rgba(249, 115, 22, 0.1)', border: '1px solid rgba(249, 115, 22, 0.3)', color: '#fb923c', fontSize: 13 }}>
                  <AlertTriangle size={16} />
                  <span><strong>On Hold:</strong> {onHoldCount} production order(s) are currently on hold pending customer or materials review.</span>
                </div>
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', borderRadius: 8, background: 'rgba(34, 197, 94, 0.08)', border: '1px solid rgba(34, 197, 94, 0.25)', color: '#4ade80', fontSize: 13 }}>
              <CheckCircle2 size={16} />
              <span>All active production orders and job cards are on schedule. No urgent shop floor bottlenecks detected.</span>
            </div>
          )}

          {/* Section 4: Recent Production Orders */}
          <div className="data-table-wrap" style={{ padding: '18px 20px', display: 'grid', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--color-foreground)' }}>Recent Production Orders</h3>
                <p style={{ margin: '3px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  Latest orders submitted or in progress in the workshop.
                </p>
              </div>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => navigate('/manufacturing/orders')}
                style={{ fontSize: 12 }}
              >
                View All Orders ({orders.length}) <ArrowRight size={13} />
              </button>
            </div>

            {orders.length === 0 ? (
              <EmptyState
                message="No production orders recorded yet. Create an order to begin manufacturing tracking."
              />
            ) : (
              <StickyTableContainer
                maxHeight="360px"
                stickyMode="auto"
                scrollbarLabel="Recent Production Orders horizontal scrollbar"
                hideNativeScrollbar
                style={{ border: '1px solid var(--color-border)', borderRadius: 6, background: 'transparent' }}
              >
                <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'separate', borderSpacing: 0, fontSize: 13, textAlign: 'left' }}>
                  <thead>
                    <tr style={{ background: 'hsl(var(--muted))', color: 'var(--color-muted-foreground)', fontSize: 11.5, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      <th style={{ padding: '8px 12px', borderBottom: '1px solid var(--color-border)', position: 'sticky', top: 0, zIndex: 2, background: 'hsl(var(--muted))', whiteSpace: 'nowrap' }}>Order Number</th>
                      <th style={{ padding: '8px 12px', borderBottom: '1px solid var(--color-border)', position: 'sticky', top: 0, zIndex: 2, background: 'hsl(var(--muted))', whiteSpace: 'nowrap' }}>Product / Design</th>
                      <th style={{ padding: '8px 12px', borderBottom: '1px solid var(--color-border)', position: 'sticky', top: 0, zIndex: 2, background: 'hsl(var(--muted))', whiteSpace: 'nowrap' }}>Target Weight</th>
                      <th style={{ padding: '8px 12px', borderBottom: '1px solid var(--color-border)', position: 'sticky', top: 0, zIndex: 2, background: 'hsl(var(--muted))', whiteSpace: 'nowrap' }}>Quantity</th>
                      <th style={{ padding: '8px 12px', borderBottom: '1px solid var(--color-border)', position: 'sticky', top: 0, zIndex: 2, background: 'hsl(var(--muted))', whiteSpace: 'nowrap' }}>Priority</th>
                      <th style={{ padding: '8px 12px', borderBottom: '1px solid var(--color-border)', position: 'sticky', top: 0, zIndex: 2, background: 'hsl(var(--muted))', whiteSpace: 'nowrap' }}>Status</th>
                      <th style={{ padding: '8px 12px', borderBottom: '1px solid var(--color-border)', position: 'sticky', top: 0, zIndex: 2, background: 'hsl(var(--muted))', textAlign: 'right', whiteSpace: 'nowrap' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.slice(0, 5).map(order => {
                      const parsed = parseOrderNotes(order.notes?.toString())
                      const designName = (order.product as any)?.name ?? parsed.designName ?? 'Custom Bespoke'
                      const statusCfg = ORDER_STATUS_COLORS[order.status] ?? ORDER_STATUS_COLORS.DRAFT
                      const priorityCfg = PRIORITY_COLORS[order.priority] ?? PRIORITY_COLORS.MEDIUM
                      return (
                        <tr key={order.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                          <td style={{ padding: '10px 12px', borderBottom: '1px solid var(--color-border)', fontWeight: 600, color: 'var(--color-foreground)', whiteSpace: 'nowrap' }}>
                            {order.orderNumber}
                          </td>
                          <td style={{ padding: '10px 12px', borderBottom: '1px solid var(--color-border)', color: 'var(--color-foreground)', whiteSpace: 'nowrap' }}>
                            {designName}
                          </td>
                          <td style={{ padding: '10px 12px', borderBottom: '1px solid var(--color-border)', color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>
                            {order.targetWeight != null ? `${Number(order.targetWeight).toFixed(3)} g` : '—'}
                          </td>
                          <td style={{ padding: '10px 12px', borderBottom: '1px solid var(--color-border)', color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>
                            {order.quantity} pcs
                          </td>
                          <td style={{ padding: '10px 12px', borderBottom: '1px solid var(--color-border)', whiteSpace: 'nowrap' }}>
                            <span style={{ fontSize: 11, fontWeight: 600, color: priorityCfg.color }}>
                              {order.priority}
                            </span>
                          </td>
                          <td style={{ padding: '10px 12px', borderBottom: '1px solid var(--color-border)', whiteSpace: 'nowrap' }}>
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '2px 8px',
                                borderRadius: 999,
                                fontSize: 11,
                                fontWeight: 600,
                                backgroundColor: statusCfg.bg,
                                color: statusCfg.color,
                                border: `1px solid ${statusCfg.border}`,
                              }}
                            >
                              {order.status.replaceAll('_', ' ')}
                            </span>
                          </td>
                          <td style={{ padding: '10px 12px', borderBottom: '1px solid var(--color-border)', textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              title="View Order Dossier"
                              onClick={() => {
                                setSelectedOrderForDossier(order)
                                setDossierTab('overview')
                              }}
                              style={{ padding: '4px 10px', fontSize: 12 }}
                            >
                              <Eye size={13} /> View
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </StickyTableContainer>
            )}
          </div>
        </div>
      )}

      {/* 8-State KPI Ribbon & Search / Filter Toolbar on Orders Section */}
      {section === 'orders' && (
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
            <RibbonCard label="All Orders" count={orders.length} active={statusFilter === 'ALL'} onClick={() => setStatusFilter('ALL')} color="#60a5fa" />
            <RibbonCard label="Draft" count={draftCount} active={statusFilter === 'DRAFT'} onClick={() => setStatusFilter('DRAFT')} color="#94a3b8" />
            <RibbonCard label="Submitted" count={submittedCount} active={statusFilter === 'SUBMITTED'} onClick={() => setStatusFilter('SUBMITTED')} color="#38bdf8" />
            <RibbonCard label="Ready for Issue" count={readyCount} active={statusFilter === 'READY_FOR_ISSUE'} onClick={() => setStatusFilter('READY_FOR_ISSUE')} color="#818cf8" />
            <RibbonCard label="In Production" count={inProdCount} active={statusFilter === 'IN_PRODUCTION'} onClick={() => setStatusFilter('IN_PRODUCTION')} color="#eab308" />
            <RibbonCard label="Awaiting QC" count={inQcCount} active={statusFilter === 'IN_QC'} onClick={() => setStatusFilter('IN_QC')} color="#c084fc" />
            <RibbonCard label="Partially Complete" count={partiallyCompletedCount} active={statusFilter === 'PARTIALLY_COMPLETED'} onClick={() => setStatusFilter('PARTIALLY_COMPLETED')} color="#facc15" />
            <RibbonCard label="On Hold" count={onHoldCount} active={statusFilter === 'ON_HOLD'} onClick={() => setStatusFilter('ON_HOLD')} color="#f97316" />
            <RibbonCard label="Completed" count={completedCount} active={statusFilter === 'COMPLETED'} onClick={() => setStatusFilter('COMPLETED')} color="#22c55e" />
            <RibbonCard label="Cancelled" count={cancelledCount} active={statusFilter === 'CANCELLED'} onClick={() => setStatusFilter('CANCELLED')} color="#ef4444" />
          </div>

          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', background: 'var(--color-card, #1e293b)', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--color-border)' }}>
            <div style={{ flex: 1, minWidth: 240, position: 'relative' }}>
              <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
              <input
                type="text"
                className="input"
                style={{ paddingLeft: 32, width: '100%', fontSize: 13 }}
                placeholder="Search barcode, order #, product, design, category, or artisan..."
                value={orderSearch}
                onChange={e => setOrderSearch(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>Priority:</span>
              <select
                className="input"
                style={{ fontSize: 13, minWidth: 120 }}
                value={orderPriorityFilter}
                onChange={e => setOrderPriorityFilter(e.target.value)}
              >
                <option value="ALL">All Priorities</option>
                <option value="URGENT">Urgent</option>
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
              </select>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>Karigar:</span>
              <select
                className="input"
                style={{ fontSize: 13, minWidth: 160 }}
                value={orderKarigarFilter}
                onChange={e => setOrderKarigarFilter(e.target.value)}
              >
                <option value="ALL">All Artisans / Karigars</option>
                {employeeOptions.map(emp => (
                  <option key={emp.value} value={emp.value}>{emp.label}</option>
                ))}
              </select>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>Customer:</span>
              <select
                data-testid="order-customer-filter"
                className="input"
                style={{ fontSize: 13, minWidth: 160 }}
                value={orderCustomerFilter}
                onChange={e => setOrderCustomerFilter(e.target.value)}
              >
                <option value="ALL">All Customers</option>
                {availableCustomerOptions.map(c => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>

            {/* View Switcher: Cards vs Table */}
            <div style={{ display: 'flex', alignItems: 'center', border: '1px solid var(--color-border)', borderRadius: 6, overflow: 'hidden' }}>
              <button
                type="button"
                title="Card Grid View"
                aria-label="Card Grid View"
                style={{
                  padding: '5px 10px',
                  background: orderViewMode === 'cards' ? 'var(--color-accent, rgba(255, 255, 255, 0.12))' : 'transparent',
                  border: 'none',
                  color: orderViewMode === 'cards' ? 'var(--color-primary, #f59e0b)' : 'var(--color-muted-foreground)',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 12,
                  fontWeight: 600,
                }}
                onClick={() => setOrderViewMode('cards')}
              >
                <LayoutGrid size={14} /> Cards
              </button>
              <button
                type="button"
                title="Table View"
                aria-label="Table View"
                style={{
                  padding: '5px 10px',
                  background: orderViewMode === 'table' ? 'var(--color-accent, rgba(255, 255, 255, 0.12))' : 'transparent',
                  border: 'none',
                  color: orderViewMode === 'table' ? 'var(--color-primary, #f59e0b)' : 'var(--color-muted-foreground)',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 12,
                  fontWeight: 600,
                  borderLeft: '1px solid var(--color-border)',
                }}
                onClick={() => setOrderViewMode('table')}
              >
                <List size={14} /> Table
              </button>
            </div>

            {(statusFilter !== 'ALL' || orderPriorityFilter !== 'ALL' || orderKarigarFilter !== 'ALL' || orderCustomerFilter !== 'ALL' || orderSearch.trim()) && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setStatusFilter('ALL')
                  setOrderPriorityFilter('ALL')
                  setOrderKarigarFilter('ALL')
                  setOrderCustomerFilter('ALL')
                  setOrderSearch('')
                }}
              >
                Clear Filters
              </button>
            )}
          </div>
        </div>
      )}

      {/* Job Cards Status Ribbon and Karigar Filter Bar */}
      {section === 'job-cards' && (
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
            <RibbonCard label="All Job Cards" count={jcAllCount} active={jobCardStatusFilter === 'ALL'} onClick={() => setJobCardStatusFilter('ALL')} color="#60a5fa" />
            <RibbonCard label="Pending" count={jcPendingCount} active={jobCardStatusFilter === 'PENDING'} onClick={() => setJobCardStatusFilter('PENDING')} color="#94a3b8" />
            <RibbonCard label="Assigned" count={jcAssignedCount} active={jobCardStatusFilter === 'ASSIGNED'} onClick={() => setJobCardStatusFilter('ASSIGNED')} color="#818cf8" />
            <RibbonCard label="In Progress" count={jcInProgressCount} active={jobCardStatusFilter === 'IN_PROGRESS'} onClick={() => setJobCardStatusFilter('IN_PROGRESS')} color="#eab308" />
            <RibbonCard label="Completed" count={jcCompletedCount} active={jobCardStatusFilter === 'COMPLETED'} onClick={() => setJobCardStatusFilter('COMPLETED')} color="#22c55e" />
            <RibbonCard label="Cancelled" count={jcCancelledCount} active={jobCardStatusFilter === 'CANCELLED'} onClick={() => setJobCardStatusFilter('CANCELLED')} color="#ef4444" />
          </div>

          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', background: 'var(--color-card, #1e293b)', padding: '10px 14px', borderRadius: 8, border: '1px solid var(--color-border)' }}>
            <div style={{ flex: 1, minWidth: 220, position: 'relative' }}>
              <Search size={15} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
              <input
                type="text"
                className="input"
                style={{ paddingLeft: 32, width: '100%', fontSize: 13 }}
                placeholder="Search by Job Card #, Order #, stage, or artisan..."
                value={jobCardSearch}
                onChange={e => setJobCardSearch(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>Karigar:</span>
              <select
                className="input"
                style={{ fontSize: 13, minWidth: 180 }}
                value={jobCardKarigarFilter}
                onChange={e => setJobCardKarigarFilter(e.target.value)}
              >
                <option value="ALL">All Artisans / Karigars</option>
                {employeeOptions.map(emp => (
                  <option key={emp.value} value={emp.value}>{emp.label}</option>
                ))}
              </select>
            </div>
            {(jobCardStatusFilter !== 'ALL' || jobCardKarigarFilter !== 'ALL' || jobCardSearch.trim()) && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setJobCardStatusFilter('ALL')
                  setJobCardKarigarFilter('ALL')
                  setJobCardSearch('')
                }}
              >
                Clear Filters
              </button>
            )}
          </div>
        </div>
      )}

      {/* Enhanced Create Production Order Form */}
      {formOpen && section === 'orders' && (
        <form onSubmit={createRecord} className="data-table-wrap" style={{ padding: 20, display: 'grid', gap: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--color-border)', paddingBottom: 10 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Create New Production Order</h3>
              <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                Configure jewellery specifications, artisan assignment, and vault material requirements.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className={`btn btn-sm ${orderMode === 'bespoke' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setOrderMode('bespoke')}
              >
                Custom Bespoke
              </button>
              <button
                type="button"
                className={`btn btn-sm ${orderMode === 'catalog' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setOrderMode('catalog')}
              >
                Product Template
              </button>
              <button
                type="button"
                data-testid="mode-from-sales-order-btn"
                className={`btn btn-sm ${orderMode === 'sales_order' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setOrderMode('sales_order')}
              >
                From Sales Order
              </button>
            </div>
          </div>

          {orderMode === 'sales_order' && (
            <div
              style={{
                padding: '14px 16px',
                borderRadius: 8,
                background: 'rgba(59, 130, 246, 0.08)',
                border: '1px solid rgba(59, 130, 246, 0.25)',
                display: 'grid',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 4, background: '#3b82f6', color: '#fff' }}>
                    SALES ORDER INTEGRATION
                  </span>
                  <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-foreground)' }}>
                    Auto-populate Customer, Specifications, and BOM from confirmed Sales Order
                  </span>
                </div>
                {selectedSalesOrderCustomer && (
                  <span style={{ fontSize: 12, color: '#38bdf8', fontWeight: 600 }}>
                    Customer: {selectedSalesOrderCustomer.name}
                  </span>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
                <label style={{ display: 'grid', gap: 5, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  Select Sales Order *
                  <select
                    data-testid="so-selector"
                    className="input"
                    value={selectedSalesOrderId}
                    onChange={e => {
                      const soId = e.target.value
                      setSelectedSalesOrderId(soId)
                      const so = eligibleSalesOrders.find(o => o.id === soId)
                      const firstItemId = so?.items?.[0]?.id || ''
                      handleSelectSalesOrderItem(soId, firstItemId)
                    }}
                    required
                  >
                    <option value="">-- Choose Sales Order --</option>
                    {eligibleSalesOrders.map(so => {
                      const cust = so.customer ? `${so.customer.firstName} ${so.customer.lastName || ''}`.trim() : 'Customer'
                      return (
                        <option key={so.id} value={so.id}>
                          {so.orderNumber} — {cust} ({so.items?.length || 0} item{(so.items?.length || 0) === 1 ? '' : 's'})
                        </option>
                      )
                    })}
                  </select>
                </label>

                {selectedSalesOrderId && (() => {
                  const selectedSo = eligibleSalesOrders.find(o => o.id === selectedSalesOrderId)
                  const items = selectedSo?.items || []
                  if (items.length <= 1) return null
                  return (
                    <label style={{ display: 'grid', gap: 5, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                      Select Order Item *
                      <select
                        data-testid="so-item-selector"
                        className="input"
                        value={selectedSalesOrderItemId}
                        onChange={e => handleSelectSalesOrderItem(selectedSalesOrderId, e.target.value)}
                        required
                      >
                        {items.map(it => (
                          <option key={it.id} value={it.id}>
                            {it.description || it.product?.name || 'Jewellery Item'} (Qty: {it.quantity}, {it.purity || ''})
                          </option>
                        ))}
                      </select>
                    </label>
                  )
                })()}
              </div>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
            <SelectField
              label="Jewellery Category *"
              name="jewelleryCategory"
              options={JEWELLERY_CATEGORIES.map(c => ({ value: c, label: c }))}
              required
              value={selectedCategory}
              onChange={e => setSelectedCategory(e.target.value)}
            />
            {selectedCategory === 'Other' && (
              <TextField
                label="Enter Jewellery Category *"
                name="customJewelleryCategory"
                placeholder="Enter custom jewellery category (e.g. Brooch, Waistband, Tiara)..."
                value={customCategory}
                onChange={e => setCustomCategory(e.target.value)}
                required
              />
            )}
            {orderMode === 'sales_order' ? (
              <TextField
                label="Design / Item Name *"
                name="designName"
                value={customCategory || 'Custom Sales Order Item'}
                onChange={e => setCustomCategory(e.target.value)}
                required
              />
            ) : orderMode === 'bespoke' ? (
              <TextField label="Design / Item Name *" name="designName" defaultValue="22K Bridal Gold Necklace" required />
            ) : (
              <label style={{ display: 'grid', gap: 5, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                Product Catalog Template *
                <select
                  className="input"
                  name="productId"
                  value={selectedProductId}
                  onChange={e => {
                    const pid = e.target.value
                    setSelectedProductId(pid)
                    const matchingBom = boms.find(b => b.productId === pid)
                    if (matchingBom) {
                      handleBomChange(matchingBom.id)
                    }
                  }}
                  required
                >
                  <option value="">-- Select Product Template --</option>
                  {productOptions.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                </select>
              </label>
            )}
            <label style={{ display: 'grid', gap: 5, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              Bill of Materials (BOM)
              <select
                className="input"
                name="bomId"
                value={selectedBomId}
                onChange={e => handleBomChange(e.target.value)}
              >
                <option value="">-- No BOM (Custom Bespoke) --</option>
                {bomOptions.map(b => <option key={b.value} value={b.value}>{b.label}</option>)}
              </select>
            </label>
            <label style={{ display: 'grid', gap: 5, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              Metal Type *
              <select
                className="input"
                name="metalType"
                value={selectedMetal}
                onChange={e => {
                  setSelectedMetal(e.target.value)
                  setSelectedPurity(PURITY_OPTIONS[e.target.value]?.[0] ?? '22K (916)')
                }}
              >
                {METAL_TYPES.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
            <label style={{ display: 'grid', gap: 5, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              Target Purity *
              <select className="input" name="purity" value={selectedPurity} onChange={e => setSelectedPurity(e.target.value)}>
                {(PURITY_OPTIONS[selectedMetal] ?? []).map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
            <label style={{ display: 'grid', gap: 5, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              Planned Quantity (pcs) *
              <input
                className="input"
                name="quantity"
                type="number"
                min={1}
                step={1}
                value={orderQuantity}
                onChange={e => handleQuantityChange(Number(e.target.value))}
                required
              />
            </label>
            <label style={{ display: 'grid', gap: 5, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              Target Gross Weight (g) *
              <input
                className="input"
                name="targetWeight"
                type="number"
                min={0.001}
                step={0.001}
                value={plannedGrossWeight}
                onChange={e => {
                  const val = Number(e.target.value)
                  setPlannedGrossWeight(val)
                  setPlannedNetWeight(val)
                }}
                required
              />
            </label>
            <TextField label="Target Due Date" name="plannedEndDate" type="date" />
            <SelectField label="Priority *" name="priority" options={['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map(v => ({ value: v, label: v }))} defaultValue="MEDIUM" required />
            <SelectField label="Assigned Karigar / Artisan" name="employeeId" options={employeeOptions} />
            <div style={{ display: 'grid', gap: 5 }}>
              <label style={{ display: 'grid', gap: 5, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                Initial labour rate per piece (₹) *
                <input
                  className="input"
                  name="labourRate"
                  type="number"
                  min={0}
                  step={0.01}
                  value={orderLabourRate}
                  onChange={e => setOrderLabourRate(e.target.value)}
                  placeholder="e.g. 150"
                  required
                />
              </label>
              <div
                data-testid="estimated-labour-cost-preview"
                style={{
                  fontSize: 11.5,
                  padding: '4px 8px',
                  borderRadius: 4,
                  background: 'rgba(34, 197, 94, 0.08)',
                  border: '1px solid rgba(34, 197, 94, 0.25)',
                  color: '#22c55e',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span>Estimated Total Labour Cost:</span>
                <strong style={{ fontSize: 12 }}>
                  ₹ {((orderQuantity || 1) * Math.max(0, Number(orderLabourRate || 0))).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </strong>
              </div>
            </div>

            <div style={{ gridColumn: '1 / -1', display: 'grid', gap: 8, padding: '12px 14px', borderRadius: 8, border: '1px solid var(--color-border)', background: 'hsl(var(--card))' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 600 }}>Source Vault Selection (Raw Metal)</span>
                <span style={{ fontSize: 10, padding: '2px 8px', borderRadius: 4, background: 'rgba(56, 189, 248, 0.12)', color: '#38bdf8', border: '1px solid rgba(56, 189, 248, 0.25)', fontWeight: 600 }}>
                  Multiple Source Vaults Supported
                </span>
              </div>

              {selectedBomId && autoFetchedVaultsForBom.length > 0 && (
                <div data-testid="bom-autofetch-success" style={{ fontSize: 11.5, color: '#22c55e', background: 'rgba(34, 197, 94, 0.1)', border: '1px solid rgba(34, 197, 94, 0.3)', padding: '6px 10px', borderRadius: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span>✨ <strong>BOM Auto-Matched Vaults:</strong> Detected {autoFetchedVaultsForBom.length} compatible source vault(s) holding required materials.</span>
                </div>
              )}

              {selectedBomId && autoFetchedVaultsForBom.length === 0 && (
                <div data-testid="bom-autofetch-fallback" style={{ fontSize: 11.5, color: '#f59e0b', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.3)', padding: '6px 10px', borderRadius: 6 }}>
                  ⚠️ <strong>No Recorded Vault Stock for BOM:</strong> No raw metal vault currently holds recorded stock for this BOM's materials. Please select a source vault manually below.
                </div>
              )}

              <label style={{ display: 'grid', gap: 5, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                Source Vault (Raw Metal) *
                <select
                  className="input"
                  name="sourceWarehouseId"
                  value={selectedSourceVaultIds[0] || ''}
                  onChange={e => {
                    const primary = e.target.value
                    if (primary) {
                      setSelectedSourceVaultIds(prev => [primary, ...prev.filter(id => id !== primary)])
                    }
                  }}
                  required
                >
                  <option value="">Select Primary Source Vault...</option>
                  {(sourceWarehouseOptions.length > 0 ? sourceWarehouseOptions : warehouseOptions).map(opt => {
                    const vaultStock = rawInventoryItems
                      .filter(item => item.warehouseId === opt.value && item.status === 'IN_STOCK')
                      .reduce((sum, item) => sum + Number(item.grossWeight || 0), 0)
                    return (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}{vaultStock > 0 ? ` (Stock: ${vaultStock.toFixed(3)}g)` : ''}
                      </option>
                    )
                  })}
                </select>
              </label>

              {/* Active Selected Source Vaults Chips */}
              {selectedSourceVaultIds.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
                  <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 500 }}>Active Source Vaults ({selectedSourceVaultIds.length}):</span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {selectedSourceVaultIds.map((vaultId, idx) => {
                      const opt = (sourceWarehouseOptions.length > 0 ? sourceWarehouseOptions : warehouseOptions).find(o => o.value === vaultId)
                      const vaultStock = rawInventoryItems
                        .filter(item => item.warehouseId === vaultId && item.status === 'IN_STOCK')
                        .reduce((sum, item) => sum + Number(item.grossWeight || 0), 0)
                      return (
                        <div
                          key={vaultId}
                          data-testid={`selected-vault-chip-${idx}`}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '5px 10px',
                            borderRadius: 6,
                            background: idx === 0 ? 'rgba(56, 189, 248, 0.12)' : 'hsl(var(--muted))',
                            border: `1px solid ${idx === 0 ? 'rgba(56, 189, 248, 0.4)' : 'var(--color-border)'}`,
                            fontSize: 12,
                          }}
                        >
                          <span style={{ fontWeight: 600 }}>{idx === 0 ? '★ Primary: ' : ''}{opt ? opt.label : vaultId}</span>
                          <span style={{ fontSize: 11, color: vaultStock > 0 ? '#22c55e' : '#f59e0b' }}>
                            ({vaultStock.toFixed(3)}g)
                          </span>
                          {selectedSourceVaultIds.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setSelectedSourceVaultIds(prev => prev.filter(id => id !== vaultId))}
                              style={{
                                background: 'transparent',
                                border: 'none',
                                color: 'var(--color-danger, #ef4444)',
                                cursor: 'pointer',
                                padding: '0 2px',
                                fontSize: 14,
                                lineHeight: 1,
                              }}
                              title="Remove source vault"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Add Additional Source Vault Selector */}
              {(sourceWarehouseOptions.length > 0 ? sourceWarehouseOptions : warehouseOptions).filter(w => !selectedSourceVaultIds.includes(w.value)).length > 0 && (
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 4 }}>
                  <select
                    className="input"
                    style={{ fontSize: 12, flex: 1 }}
                    value=""
                    onChange={e => {
                      const id = e.target.value
                      if (id && !selectedSourceVaultIds.includes(id)) {
                        setSelectedSourceVaultIds(prev => [...prev, id])
                      }
                    }}
                  >
                    <option value="">+ Add additional source vault...</option>
                    {(sourceWarehouseOptions.length > 0 ? sourceWarehouseOptions : warehouseOptions)
                      .filter(w => !selectedSourceVaultIds.includes(w.value))
                      .map(w => {
                        const vaultStock = rawInventoryItems
                          .filter(item => item.warehouseId === w.value && item.status === 'IN_STOCK')
                          .reduce((sum, item) => sum + Number(item.grossWeight || 0), 0)
                        return (
                          <option key={w.value} value={w.value}>
                            {w.label}{vaultStock > 0 ? ` (Stock: ${vaultStock.toFixed(3)}g)` : ''}
                          </option>
                        )
                      })}
                  </select>
                </div>
              )}
            </div>

            <SelectField
              label="Target Warehouse (Finished Goods) *"
              name="targetWarehouseId"
              options={targetWarehouseOptions.length > 0 ? targetWarehouseOptions : warehouseOptions}
              required
            />

            {boms.length === 0 && (
              <div style={{ gridColumn: '1 / -1', padding: '10px 14px', background: 'hsl(var(--muted))', borderRadius: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                <span>No existing BOMs found. You can create a reusable Bill of Materials first or proceed with custom bespoke specs.</span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: 11, padding: '3px 10px' }}
                  onClick={() => {
                    setFormOpen(false)
      setFormBomName('')
      setFormBomProductId('')
      setIsBomNameManuallyEdited(false)
      setBomItemCount(1)
      setBomItemTypes({ 0: 'METAL' })
      setBomItemMetals({ 0: 'GOLD' })
      setBomItemPurities({ 0: '22K (916)' })
                    navigate('/manufacturing/boms')
                  }}
                >
                  + Create New BOM
                </button>
              </div>
            )}
          </div>

          {/* Dynamic Material Requirements Preview */}
          <div
            style={{
              padding: 14,
              borderRadius: 6,
              background: 'rgba(234, 179, 8, 0.08)',
              border: '1px solid rgba(234, 179, 8, 0.25)',
              display: 'grid',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Scale size={20} style={{ color: '#eab308' }} />
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>
                    {selectedBom ? `BOM Requirement Check: ${selectedBom.name} (v${selectedBom.version})` : 'Material Requirement Check'}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    Planned Order: <strong>{orderQuantity} pcs</strong> | Target Gross Weight: <strong>{plannedGrossWeight.toFixed(3)} g</strong> | Vault Available: <strong>{rawVaultBalance.toFixed(3)} g</strong>
                  </div>
                </div>
              </div>
              <div style={{ fontSize: 12, fontWeight: 600, color: rawVaultBalance >= (bomCalculatedRequirements?.totalMetalWeight ?? plannedGrossWeight) ? '#22c55e' : '#ef4444' }}>
                {rawVaultBalance >= (bomCalculatedRequirements?.totalMetalWeight ?? plannedGrossWeight)
                  ? '✓ Vault Stock Available for Production'
                  : '⚠️ Insufficient Vault Stock for Order'}
              </div>
            </div>

            {bomCalculatedRequirements && bomCalculatedRequirements.components.length > 0 && (
              <div style={{ marginTop: 4, borderTop: '1px solid rgba(234, 179, 8, 0.2)', paddingTop: 8 }}>
                <div style={{ fontSize: 11.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--color-muted-foreground)', marginBottom: 6 }}>
                  BOM Components Breakdown (for {orderQuantity} pcs — Base: {Math.max(1, Math.round(Number(selectedBom?.targetQuantity || 1)))} {selectedBom?.targetUnit || 'PIECE'})
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 8 }}>
                  {bomCalculatedRequirements.components.map((comp, idx) => (
                    <div key={idx} style={{ background: 'var(--color-card, hsl(var(--card)))', border: '1px solid var(--color-border)', borderRadius: 4, padding: '6px 10px', fontSize: 12 }}>
                      <div style={{ fontWeight: 600, display: 'flex', justifyContent: 'space-between' }}>
                        <span>{comp.itemType} {comp.metalType ?? comp.stoneType ?? ''} {comp.purity ?? ''}</span>
                        <span style={{ color: 'var(--color-primary, hsl(var(--primary)))' }}>{comp.scaledWeight.toFixed(3)} {comp.unit}</span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2, display: 'flex', justifyContent: 'space-between' }}>
                        <span>Qty: {Math.round(comp.scaledQuantity)} {comp.unit}</span>
                        {comp.scaledCost > 0 && <span>Est: ₹{comp.scaledCost.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>}
                      </div>
                    </div>
                  ))}
                </div>
                {bomCalculatedRequirements.totalEstimatedCost > 0 && (
                  <div style={{ fontSize: 12, marginTop: 6, textAlign: 'right', color: 'var(--color-muted-foreground)' }}>
                    Total Estimated Material Cost: <strong style={{ color: 'var(--color-foreground)' }}>₹{bomCalculatedRequirements.totalEstimatedCost.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</strong>
                  </div>
                )}
              </div>
            )}
          </div>

          <label style={{ display: 'grid', gap: 5, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
            Special Instructions / Specifications
            <textarea className="input" name="notes" rows={2} placeholder="e.g. Traditional temple antique finish, BIS Hallmarked 916..." />
          </label>

          {/* Custom Bespoke & Sales Order: Design References & Customer Inspiration */}
          {(orderMode === 'bespoke' || orderMode === 'sales_order') && (
            <div
              style={{
                display: 'grid',
                gap: 16,
                padding: 16,
                borderRadius: 8,
                background: 'hsl(var(--card))',
                border: '1px solid hsl(var(--primary) / 0.35)',
                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
              }}
            >
              {/* Header */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border)', paddingBottom: 10, flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Sparkles size={18} style={{ color: 'hsl(var(--primary))' }} />
                  <div>
                    <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: 'hsl(var(--primary))' }}>
                      Design References & Customer Inspiration
                    </h4>
                    <span style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                      Upload customer jewellery reference images and videos for custom bespoke manufacturing.
                    </span>
                  </div>
                </div>
                <span style={{ fontSize: 11, background: 'hsl(var(--primary) / 0.15)', color: 'hsl(var(--primary))', padding: '3px 10px', borderRadius: 12, fontWeight: 600 }}>
                  Custom Bespoke Only
                </span>
              </div>

              {/* Design Requirements Fields */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
                <label style={{ display: 'grid', gap: 5, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>Design Description</span>
                  <textarea
                    className="input"
                    rows={2}
                    placeholder="Describe design motif, stone placement, pattern..."
                    value={designDescription}
                    onChange={(e) => setDesignDescription(e.target.value)}
                  />
                </label>

                <label style={{ display: 'grid', gap: 5, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>Customer Requirements</span>
                  <textarea
                    className="input"
                    rows={2}
                    placeholder="e.g. Specific dimension, lightweight feel, neckline curvature..."
                    value={customerRequirements}
                    onChange={(e) => setCustomerRequirements(e.target.value)}
                  />
                </label>

                <label style={{ display: 'grid', gap: 5, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>Special Design Instructions</span>
                  <textarea
                    className="input"
                    rows={2}
                    placeholder="e.g. Claw-set gemstones, rhodium highlights, dual polish..."
                    value={specialDesignInstructions}
                    onChange={(e) => setSpecialDesignInstructions(e.target.value)}
                  />
                </label>

                <label style={{ display: 'grid', gap: 5, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>Reference Notes</span>
                  <textarea
                    className="input"
                    rows={2}
                    placeholder="e.g. WhatsApp video approved by customer on 01/11/2026..."
                    value={referenceNotes}
                    onChange={(e) => setReferenceNotes(e.target.value)}
                  />
                </label>
              </div>

              {/* Hidden file inputs & Action Buttons */}
              <input
                ref={imageInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                multiple
                style={{ display: 'none' }}
                onChange={(e) => handleFileSelect(e, 'IMAGE')}
              />
              <input
                ref={videoInputRef}
                type="file"
                accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
                multiple
                style={{ display: 'none' }}
                onChange={(e) => handleFileSelect(e, 'VIDEO')}
              />

              <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}
                  onClick={() => imageInputRef.current?.click()}
                >
                  <ImageIcon size={15} style={{ color: 'hsl(var(--primary))' }} />
                  + Add Reference Images
                </button>

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}
                  onClick={() => videoInputRef.current?.click()}
                >
                  <Film size={15} style={{ color: '#38bdf8' }} />
                  + Add Reference Videos
                </button>

                <span style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                  Supported formats: JPG, PNG, WEBP images & MP4, MOV, WEBM videos (max 100MB each). Reference uploads are optional.
                </span>
              </div>

              {/* Uploaded Reference Images Section */}
              {stagedImages.length > 0 && (
                <div style={{ display: 'grid', gap: 8, borderTop: '1px solid var(--color-border)', paddingTop: 12 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <ImageIcon size={14} style={{ color: 'hsl(var(--primary))' }} />
                    <span>Reference Images ({stagedImages.length})</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
                    {stagedImages.map((img) => (
                      <div
                        key={img.id}
                        style={{
                          border: '1px solid var(--color-border)',
                          borderRadius: 8,
                          overflow: 'hidden',
                          background: 'hsl(var(--muted) / 0.3)',
                          display: 'flex',
                          flexDirection: 'column',
                        }}
                      >
                        <div
                          style={{
                            height: 120,
                            position: 'relative',
                            background: '#0a0a0a',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                          }}
                          onClick={() => setActiveMediaPreview({ url: img.previewUrl, type: 'IMAGE', name: img.fileName })}
                          title="Click to preview image"
                        >
                          <img
                            src={img.previewUrl}
                            alt={img.fileName}
                            style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'cover' }}
                          />
                          <div
                            style={{
                              position: 'absolute',
                              bottom: 4,
                              right: 4,
                              background: 'rgba(0, 0, 0, 0.7)',
                              color: '#fff',
                              borderRadius: 4,
                              padding: '2px 6px',
                              fontSize: 10,
                              display: 'flex',
                              alignItems: 'center',
                              gap: 3,
                            }}
                          >
                            <Eye size={10} /> Preview
                          </div>
                        </div>
                        <div style={{ padding: 8, display: 'grid', gap: 4, flex: 1 }}>
                          <span style={{ fontSize: 11.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={img.fileName}>
                            {img.fileName}
                          </span>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                            <span>{formatFileSize(img.fileSize)}</span>
                            <span style={{ color: '#22c55e', fontWeight: 500 }}>✓ Ready</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeStagedReference(img.id)}
                            className="btn btn-secondary btn-sm"
                            style={{ marginTop: 4, width: '100%', padding: '3px 8px', fontSize: 11, color: '#ef4444', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}
                          >
                            <Trash2 size={12} /> Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Uploaded Reference Videos Section */}
              {stagedVideos.length > 0 && (
                <div style={{ display: 'grid', gap: 8, borderTop: '1px solid var(--color-border)', paddingTop: 12 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Film size={14} style={{ color: '#38bdf8' }} />
                    <span>Reference Videos ({stagedVideos.length})</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 12 }}>
                    {stagedVideos.map((vid) => (
                      <div
                        key={vid.id}
                        style={{
                          border: '1px solid var(--color-border)',
                          borderRadius: 8,
                          overflow: 'hidden',
                          background: 'hsl(var(--muted) / 0.3)',
                          display: 'flex',
                          flexDirection: 'column',
                        }}
                      >
                        <div style={{ background: '#000', borderRadius: '8px 8px 0 0' }}>
                          <video
                            src={vid.previewUrl}
                            controls
                            preload="metadata"
                            style={{ width: '100%', maxHeight: 180, display: 'block' }}
                          />
                        </div>
                        <div style={{ padding: 8, display: 'grid', gap: 4, flex: 1 }}>
                          <span style={{ fontSize: 11.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={vid.fileName}>
                            {vid.fileName}
                          </span>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                            <span>{formatFileSize(vid.fileSize)}</span>
                            <span style={{ color: '#38bdf8', fontWeight: 500 }}>✓ Video Ready</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeStagedReference(vid.id)}
                            className="btn btn-secondary btn-sm"
                            style={{ marginTop: 4, width: '100%', padding: '3px 8px', fontSize: 11, color: '#ef4444', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}
                          >
                            <Trash2 size={12} /> Remove Video
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Empty State Banner if no files staged yet */}
              {stagedReferences.length === 0 && (
                <div
                  style={{
                    padding: '16px',
                    borderRadius: 6,
                    border: '1px dashed var(--color-border)',
                    textAlign: 'center',
                    background: 'hsl(var(--muted) / 0.2)',
                    fontSize: 12,
                    color: 'var(--color-muted-foreground)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <Upload size={22} style={{ color: 'hsl(var(--primary))' }} />
                  <div>No design references uploaded yet.</div>
                  <div style={{ fontSize: 11 }}>
                    Attach customer inspiration sketches, WhatsApp sample images, or reference videos using the buttons above.
                  </div>
                </div>
              )}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setFormOpen(false)}>
              Cancel
            </button>
            <button
              type="submit"
              name="actionType"
              value="draft"
              className="btn btn-secondary btn-sm"
              disabled={saving}
              onClick={() => setSubmitActionType('draft')}
            >
              {saving && submitActionType === 'draft' ? 'Saving…' : 'Save as Draft'}
            </button>
            <button
              type="submit"
              name="actionType"
              value="submit"
              className="btn btn-primary btn-sm"
              disabled={saving}
              onClick={() => setSubmitActionType('submit')}
            >
              {saving && submitActionType === 'submit' ? 'Submitting…' : 'Save & Submit Order'}
            </button>
          </div>
        </form>
      )}

      {/* Standard Forms for Other Sections */}
      {formOpen && section !== 'orders' && (
        <PageForm
          onSubmit={createRecord}
          onCancel={() => {
            setFormOpen(false)
            setFormBomName('')
            setFormBomProductId('')
            setIsBomNameManuallyEdited(false)
            setBomItemCount(1)
            setBomItemTypes({ 0: 'METAL' })
            setBomItemMetals({ 0: 'GOLD' })
            setBomItemPurities({ 0: '22K (916)' })
          }}
          submitting={saving}
          disabled={isIssueBlocked || isStage6Blocked || (section === 'job-cards' && formRemainingJobCardQuantity !== null && formRemainingJobCardQuantity <= 0)}
          submitLabel={section === 'outputs' ? 'Receive Output & Generate Tag' : (section === 'materials' ? (materialAction === 'issue' ? 'Confirm & Issue Material' : 'Confirm & Return Scrap') : 'Save')}
        >
          {section === 'boms' && <>
            <TextField
              label="BOM name"
              name="name"
              required
              value={formBomName}
              onChange={handleBomNameChange}
              placeholder="e.g. BOM - Gold Necklace"
            />
            <TextField label="Description" name="description" />
            <SelectField
              label="Product"
              name="productId"
              options={productOptions}
              value={formBomProductId}
              onChange={e => handleBomProductChange(e.target.value)}
            />
            <TextField label="Target quantity" name="targetQuantity" type="number" min={1} step={1} defaultValue="1" required />
            <TextField label="Target unit" name="targetUnit" defaultValue="PIECE" required />
            {Array.from({ length: bomItemCount }, (_, index) => {
              const selectedItemType = bomItemTypes[index] || 'METAL'
              const selectedMetal = bomItemMetals[index] !== undefined ? bomItemMetals[index] : (selectedItemType === 'METAL' ? 'GOLD' : '')
              const purityList = selectedMetal && PURITY_OPTIONS[selectedMetal] ? PURITY_OPTIONS[selectedMetal] : []
              const purityOptions = purityList.map(p => ({ value: p, label: p }))
              const defaultPurityForMetal = selectedMetal === 'GOLD' ? '22K (916)' : selectedMetal === 'SILVER' ? '925 Sterling' : selectedMetal === 'PLATINUM' ? '950 Platinum' : ''
              const selectedPurity = bomItemPurities[index] !== undefined && bomItemPurities[index] !== '' ? bomItemPurities[index] : defaultPurityForMetal
              const isPreciousMetal = Boolean(selectedMetal && ['GOLD', 'SILVER', 'PLATINUM'].includes(selectedMetal.toUpperCase()))

              return (
                <div key={index} style={{ display: 'contents' }}>
                  <SelectField
                    label={`Material type ${index + 1}`}
                    name={`itemType-${index}`}
                    options={['METAL', 'DIAMOND', 'GEMSTONE', 'FINDING', 'CONSUMABLE', 'OTHER'].map(value => ({ value, label: value }))}
                    value={selectedItemType}
                    required
                    onChange={e => {
                      const newType = e.target.value
                      setBomItemTypes(prev => ({ ...prev, [index]: newType }))
                      if (newType === 'METAL') {
                        const currentMetal = bomItemMetals[index] || 'GOLD'
                        setBomItemMetals(prev => ({ ...prev, [index]: currentMetal }))
                        const defaultPurity = currentMetal === 'GOLD'
                          ? '22K (916)'
                          : currentMetal === 'SILVER'
                            ? '925 Sterling'
                            : (PURITY_OPTIONS[currentMetal]?.[0] ?? '22K (916)')
                        setBomItemPurities(prev => ({ ...prev, [index]: defaultPurity }))
                      } else if (newType !== 'FINDING') {
                        setBomItemMetals(prev => ({ ...prev, [index]: '' }))
                        setBomItemPurities(prev => ({ ...prev, [index]: '' }))
                      }
                    }}
                  />
                  <SelectField
                    label={`Metal ${index + 1}`}
                    name={`metalType-${index}`}
                    options={METAL_TYPES.map(value => ({ value, label: value }))}
                    value={selectedMetal}
                    placeholder={selectedItemType === 'METAL' ? 'Select metal…' : 'N/A (Non-metal)'}
                    required={selectedItemType === 'METAL'}
                    onChange={e => {
                      const newMetal = e.target.value
                      setBomItemMetals(prev => ({ ...prev, [index]: newMetal }))
                      if (['GOLD', 'SILVER', 'PLATINUM'].includes(newMetal.toUpperCase()) && selectedItemType !== 'FINDING') {
                        setBomItemTypes(prev => ({ ...prev, [index]: 'METAL' }))
                      }
                      if (newMetal && PURITY_OPTIONS[newMetal]) {
                        const defaultPurity = newMetal === 'GOLD'
                          ? '22K (916)'
                          : newMetal === 'SILVER'
                            ? '925 Sterling'
                            : (PURITY_OPTIONS[newMetal][0] ?? '')
                        setBomItemPurities(prev => ({ ...prev, [index]: defaultPurity }))
                      } else {
                        setBomItemPurities(prev => ({ ...prev, [index]: '' }))
                      }
                    }}
                  />
                  <SelectField
                    label={`Material product ${index + 1}`}
                    name={`itemProductId-${index}`}
                    options={productOptions}
                    value={bomItemProductIds[index] || ''}
                    onChange={e => {
                      const pid = e.target.value
                      setBomItemProductIds(prev => ({ ...prev, [index]: pid }))
                    }}
                  />
                  {bomItemProductIds[index] && (() => {
                    const prodId = bomItemProductIds[index]
                    const matchingItems = rawInventoryItems.filter(i => i.productId === prodId && i.status === 'IN_STOCK')
                    const vaultStockMap = new Map<string, { name: string; weight: number }>()
                    for (const item of matchingItems) {
                      const whName = item.warehouse?.name || item.warehouseId || 'Vault'
                      const cur = vaultStockMap.get(whName) || { name: whName, weight: 0 }
                      cur.weight += Number(item.grossWeight || 0)
                      vaultStockMap.set(whName, cur)
                    }
                    const vaults = Array.from(vaultStockMap.values())
                    return (
                      <div
                        data-testid={`bom-material-vault-mapping-${index}`}
                        style={{
                          gridColumn: '1 / -1',
                          fontSize: 11,
                          padding: '6px 10px',
                          borderRadius: 6,
                          background: 'hsl(var(--muted) / 0.45)',
                          border: '1px solid var(--color-border)',
                          color: 'var(--color-muted-foreground)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                        }}
                      >
                        {vaults.length > 0 ? (
                          <span>📍 <strong>Registered & Available in:</strong> {vaults.map(v => `${v.name} (${v.weight.toFixed(3)}g)`).join(', ')}</span>
                        ) : (
                          <span>ℹ️ <strong>Registered Material Master:</strong> Active in catalog (no current physical vault balance recorded).</span>
                        )}
                      </div>
                    )
                  })()}
                  <SelectField
                    label={`Purity ${index + 1}`}
                    name={`purity-${index}`}
                    placeholder={!selectedMetal ? '-- Select metal first --' : 'Select purity…'}
                    options={purityOptions}
                    value={selectedPurity}
                    disabled={!selectedMetal || purityOptions.length === 0}
                    required={isPreciousMetal}
                    onChange={e => {
                      const newPurity = e.target.value
                      setBomItemPurities(prev => ({ ...prev, [index]: newPurity }))
                    }}
                  />
                  <TextField label={`Quantity ${index + 1}`} name={`itemQuantity-${index}`} type="number" min={1} step={1} defaultValue="1" required />
                  <TextField label={`Unit ${index + 1}`} name={`itemUnit-${index}`} defaultValue="GRAM" required />
                  <TextField label={`Expected weight (g) ${index + 1}`} name={`expectedWeight-${index}`} type="number" min={0} step={0.001} required />
                  <TextField label={`Description ${index + 1}`} name={`itemDescription-${index}`} />
                </div>
              )
            })}
            <div style={{ display: 'flex', gap: 8, gridColumn: '1 / -1' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  const newIndex = bomItemCount
                  setBomItemTypes(prev => ({ ...prev, [newIndex]: 'METAL' }))
                  setBomItemMetals(prev => ({ ...prev, [newIndex]: 'GOLD' }))
                  setBomItemPurities(prev => ({ ...prev, [newIndex]: '22K (916)' }))
                  setBomItemCount(count => count + 1)
                }}
              >
                + Add material
              </button>
              {bomItemCount > 1 && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ color: 'hsl(var(--destructive))' }}
                  onClick={() => {
                    const lastIndex = bomItemCount - 1
                    setBomItemCount(count => count - 1)
                    setBomItemTypes(prev => {
                      const next = { ...prev }
                      delete next[lastIndex]
                      return next
                    })
                    setBomItemMetals(prev => {
                      const next = { ...prev }
                      delete next[lastIndex]
                      return next
                    })
                    setBomItemPurities(prev => {
                      const next = { ...prev }
                      delete next[lastIndex]
                      return next
                    })
                    setBomItemProductIds(prev => {
                      const next = { ...prev }
                      delete next[lastIndex]
                      return next
                    })
                  }}
                >
                  Remove last material
                </button>
              )}
            </div>
          </>}
          {section === 'job-cards' && <>
            <SelectField
              label="Production Order Reference"
              name="manufacturingOrderId"
              options={[
                { value: '', label: '— Standalone Job Card (No Production Order) —' },
                ...orderOptions,
              ]}
              value={formSelectedOrderId}
              onChange={e => handleFormOrderSelect(e.target.value)}
            />
            {!formSelectedOrderId && (
              <SelectField
                label="Product Master *"
                name="productId"
                options={productOptions}
                value={formProductId}
                onChange={e => setFormProductId(e.target.value)}
                required
              />
            )}
            {formSelectedOrderId && formRemainingJobCardQuantity !== null && (
              <div style={{ gridColumn: '1 / -1', padding: '10px 14px', borderRadius: 6, background: 'rgba(59, 130, 246, 0.08)', border: '1px solid rgba(59, 130, 246, 0.25)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10, fontSize: 11.5 }}>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Total Order Qty:</span>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{Number(formSelectedOrder?.quantity || 0)} pcs</div>
                </div>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Assigned for {formOperation}:</span>
                  <div style={{ fontWeight: 700, fontSize: 13, color: '#38bdf8' }}>{formAssignedJobCardQuantity || 0} pcs</div>
                </div>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Remaining for {formOperation}:</span>
                  <div style={{ fontWeight: 700, fontSize: 13, color: formRemainingJobCardQuantity > 0 ? '#22c55e' : '#ef4444' }}>
                    {formRemainingJobCardQuantity} pcs
                  </div>
                </div>
              </div>
            )}
            {formSelectedOrderId && formRemainingJobCardQuantity !== null && formRemainingJobCardQuantity <= 0 && (
              <div style={{ gridColumn: '1 / -1', padding: '8px 12px', borderRadius: 4, background: 'rgba(239, 68, 68, 0.12)', border: '1px solid var(--color-danger, #ef4444)', color: 'var(--color-danger, #ef4444)', fontSize: 12.5, lineHeight: 1.4 }}>
                ⚠️ All production order quantity ({Number(formSelectedOrder?.quantity || 0)} pcs) is already assigned for stage "{formOperation}". Other stages may still have remaining quantity.
              </div>
            )}
            <SelectField
              label="Manufacturing Operation Stage *"
              name="operation"
              value={formOperation}
              onChange={e => handleFormOperationChange(e.target.value)}
              options={[
                { value: 'Casting', label: 'Casting' },
                { value: 'Filing & Mounting', label: 'Filing & Mounting' },
                { value: 'Stone Setting', label: 'Stone Setting' },
                { value: 'Polishing & Finishing', label: 'Polishing & Finishing' },
                { value: 'Hallmarking & HUID', label: 'Hallmarking & HUID' },
                { value: 'Quality Inspection', label: 'Quality Inspection' },
              ]}
              required
            />
            <TextField
              label={`Planned quantity ${formSelectedOrderId && formRemainingJobCardQuantity !== null ? `(max ${formRemainingJobCardQuantity})` : ''} *`}
              name="plannedQuantity"
              type="number"
              min={0.001}
              max={formSelectedOrderId && formRemainingJobCardQuantity !== null && formRemainingJobCardQuantity > 0 ? formRemainingJobCardQuantity : undefined}
              step={0.001}
              value={formQuantity}
              onChange={e => setFormQuantity(Number(e.target.value))}
              required
            />
            {formSelectedOrderId && formRemainingJobCardQuantity !== null && formQuantity > formRemainingJobCardQuantity && formRemainingJobCardQuantity > 0 && (
              <div style={{ gridColumn: '1 / -1', fontSize: 12, color: 'var(--color-danger, #ef4444)' }}>
                ⚠️ Planned quantity ({formQuantity}) exceeds remaining unassigned quantity ({formRemainingJobCardQuantity} pcs).
              </div>
            )}
            <SelectField label="Priority" name="priority" options={['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map(value => ({ value, label: value }))} defaultValue="MEDIUM" />
            <SelectField label="Assigned Karigar / Artisan *" name="employeeId" options={employeeOptions} />
            <TextField label="Labour rate (₹)" name="labourRate" type="number" min={0} step={0.01} />
          </>}
          {section === 'materials' && materialAction === 'issue' && <>
            <SelectField
              label="Production Order Reference"
              name="manufacturingOrderId"
              options={[
                { value: '', label: '— Direct Issue / Standalone (No Order) —' },
                ...orderOptions,
              ]}
              value={formSelectedOrderId}
              onChange={e => handleFormOrderSelect(e.target.value)}
            />

            {formSelectedOrder && (
              <div style={{ gridColumn: '1 / -1', padding: '10px 14px', borderRadius: 6, background: 'rgba(59, 130, 246, 0.08)', border: '1px solid rgba(59, 130, 246, 0.25)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10, fontSize: 11.5 }}>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Target Order Weight:</span>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{Number(formSelectedOrder.targetWeight || 0).toFixed(3)} g</div>
                </div>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Metal Issued:</span>
                  <div style={{ fontWeight: 700, fontSize: 13, color: '#f59e0b' }}>
                    {(formSelectedOrder.materialTransactions ?? []).filter(t => t.transactionType === 'PRODUCTION_ISSUE').reduce((s, t) => s + Number(t.grossWeight || 0), 0).toFixed(3)} g
                  </div>
                </div>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Scrap Returned:</span>
                  <div style={{ fontWeight: 700, fontSize: 13, color: '#22c55e' }}>
                    {(formSelectedOrder.materialTransactions ?? []).filter(t => t.transactionType === 'PRODUCTION_RETURN').reduce((s, t) => s + Number(t.grossWeight || 0), 0).toFixed(3)} g
                  </div>
                </div>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Net in Production:</span>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>
                    {Math.max(0, (formSelectedOrder.materialTransactions ?? []).filter(t => t.transactionType === 'PRODUCTION_ISSUE').reduce((s, t) => s + Number(t.grossWeight || 0), 0) - (formSelectedOrder.materialTransactions ?? []).filter(t => t.transactionType === 'PRODUCTION_RETURN').reduce((s, t) => s + Number(t.grossWeight || 0), 0)).toFixed(3)} g
                  </div>
                </div>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Unissued Balance:</span>
                  <div style={{ fontWeight: 700, fontSize: 13, color: '#38bdf8' }}>
                    {Math.max(0, Number(formSelectedOrder.targetWeight || 0) - (formSelectedOrder.materialTransactions ?? []).filter(t => t.transactionType === 'PRODUCTION_ISSUE').reduce((s, t) => s + Number(t.grossWeight || 0), 0)).toFixed(3)} g
                  </div>
                </div>
              </div>
            )}

            {formSelectedOrder && (
              <SelectField
                label="Order Material"
                name="orderMaterialId"
                options={formOrderMaterialOptions}
                value={formSelectedOrderMaterialId}
                onChange={e => handleOrderMaterialChange(e.target.value)}
                placeholder="Direct Raw Metal Issue"
              />
            )}

            <SelectField
              label="Job Card (Assigned Artisan)"
              name="jobCardId"
              options={formJobCardOptions}
              value={formSelectedJobCardId}
              onChange={e => setFormSelectedJobCardId(e.target.value)}
            />

            {selectedJobCardInfo ? (
              <div style={{ gridColumn: '1 / -1', padding: '8px 12px', borderRadius: 6, background: 'hsl(var(--muted) / 0.35)', border: '1px solid var(--color-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, fontSize: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Hammer size={14} style={{ color: 'hsl(var(--primary))' }} />
                  <span>Job Stage: <strong>{selectedJobCardInfo.operation}</strong></span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#f59e0b', fontWeight: 600 }}>
                  <span>{selectedJobCardInfo.artisanDisplay}</span>
                </div>
              </div>
            ) : (
              formSelectedOrder && formOrderJobCards.length === 0 && (
                <div style={{ gridColumn: '1 / -1', padding: '10px 14px', borderRadius: 6, background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.3)', color: '#f59e0b', fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <span>⚠️ No Job Cards created yet for this order. Raw metal must be issued to an assigned Karigar.</span>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate('/manufacturing/job-cards')}>
                    + New Job Card
                  </button>
                </div>
              )
            )}

            {!formSelectedJobCardId && (
              <SelectField
                label="Direct Artisan / Karigar Assignment"
                name="karigarId"
                options={employeeOptions}
              />
            )}

            <SelectField
              label="Inventory Item (Source Stock) *"
              name="inventoryItemId"
              options={compatibleInventoryOptions}
              value={formSelectedInventoryItemId}
              onChange={e => setFormSelectedInventoryItemId(e.target.value)}
              required
            />

            {formSelectedInventoryItem && (
              <div style={{ gridColumn: '1 / -1', padding: '8px 12px', borderRadius: 6, background: hasInsufficientStock ? 'rgba(239, 68, 68, 0.12)' : 'hsl(var(--muted) / 0.35)', border: `1px solid ${hasInsufficientStock ? 'var(--color-danger, #ef4444)' : 'var(--color-border)'}`, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Scale size={14} style={{ color: hasInsufficientStock ? '#ef4444' : '#22c55e' }} />
                    <span>Vault Stock Available: <strong>{Number(formSelectedInventoryItem.grossWeight || 0).toFixed(3)} g</strong> ({Number(formSelectedInventoryItem.quantity || 0)} {formSelectedInventoryItem.unit})</span>
                  </div>
                  <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Code: {formSelectedInventoryItem.itemCode}</span>
                </div>
                {hasInsufficientStock && (
                  <div style={{ color: 'var(--color-danger, #ef4444)', fontWeight: 600, fontSize: 12 }}>
                    ⚠️ Insufficient vault stock: You cannot issue {Number(formGrossWeight).toFixed(3)}g because only {Number(formSelectedInventoryItem.grossWeight || 0).toFixed(3)}g is available in this inventory item.
                  </div>
                )}
              </div>
            )}

            {exceedsRemainingRequirement && (
              <div style={{ gridColumn: '1 / -1', padding: '10px 14px', borderRadius: 6, background: 'rgba(239, 68, 68, 0.12)', border: '1px solid var(--color-danger, #ef4444)', color: 'var(--color-danger, #ef4444)', fontSize: 12, fontWeight: 600 }}>
                ⚠️ Exceeds remaining requirement: You cannot issue {Number(formGrossWeight).toFixed(3)}g because the remaining balance for this material is {selectedMaterialRemaining?.toFixed(3)}g.
              </div>
            )}

            <SelectField
              label="Source Vault / Warehouse *"
              name="warehouseId"
              options={sourceWarehouseOptions.length > 0 ? sourceWarehouseOptions : warehouseOptions}
              value={formWarehouseId}
              onChange={e => handleWarehouseChange(e.target.value)}
              required
            />

            <TextField
              label="Metal type"
              name="metalType"
              value={formMetalType}
              onChange={e => setFormMetalType(e.target.value)}
            />

            <TextField
              label="Purity"
              name="purity"
              value={formPurity}
              onChange={e => {
                setFormPurity(e.target.value)
                setFormFineWeight(calculateFineWeight(formNetWeight || formGrossWeight, e.target.value, formMetalType))
              }}
            />

            <TextField
              label="Quantity"
              name="quantity"
              type="number"
              min={0.001}
              step={0.001}
              value={formQuantity}
              onChange={e => setFormQuantity(Number(e.target.value))}
              required
            />

            <TextField
              label="Gross weight (g) *"
              name="grossWeight"
              type="number"
              min={0.001}
              step={0.001}
              value={formGrossWeight || ''}
              onChange={e => handleMaterialGrossWeightChange(Number(e.target.value))}
              required
            />

            <TextField
              label="Net weight (g)"
              name="netWeight"
              type="number"
              min={0}
              step={0.001}
              value={formNetWeight || ''}
              onChange={e => {
                const nw = Number(e.target.value)
                setFormNetWeight(nw)
                setFormFineWeight(calculateFineWeight(nw, formPurity, formMetalType))
              }}
            />

            <TextField
              label="Fine weight (g)"
              name="fineWeight"
              type="number"
              min={0}
              step={0.001}
              value={formFineWeight || ''}
              onChange={e => setFormFineWeight(Number(e.target.value))}
            />
          </>}
          {section === 'materials' && materialAction === 'return' && <>
            <SelectField
              label="Select Original Material Issue to Return Against *"
              name="issueTransactionId"
              options={[
                { value: '', label: '— Select Material Issue (Live Remaining Balance) —' },
                ...eligibleIssueTransactions.map(tx => {
                  const rem = Number(tx.remainingBalance ?? tx.grossWeight ?? 0)
                  const mo = tx.manufacturingOrder?.orderNumber ?? 'Standalone'
                  const jc = tx.jobCard?.jobCardNumber ? ` (${tx.jobCard.jobCardNumber})` : ''
                  const mat = tx.product?.name ?? tx.inventoryItem?.name ?? 'Bullion'
                  return {
                    value: tx.id,
                    label: `${tx.transactionNumber || tx.id} [${mo}${jc}] — ${mat} — Remaining: ${rem.toFixed(3)}g`,
                  }
                }),
              ]}
              value={formSelectedIssueTransactionId}
              onChange={e => {
                const txId = e.target.value
                setFormSelectedIssueTransactionId(txId)
                const matched = eligibleIssueTransactions.find(t => t.id === txId)
                if (matched) {
                  if (matched.manufacturingOrderId) handleFormOrderSelect(matched.manufacturingOrderId)
                  if (matched.jobCardId) setFormSelectedJobCardId(matched.jobCardId)
                  if (matched.productId) setFormProductId(matched.productId)
                  if (matched.warehouseId) setFormWarehouseId(matched.warehouseId)
                  const rem = Number(matched.remainingBalance ?? matched.grossWeight ?? 0)
                  setFormGrossWeight(rem)
                  setFormNetWeight(rem)
                  setFormFineWeight(rem)
                }
              }}
              required
            />

            {selectedIssueDetails && (
              <div style={{ gridColumn: '1 / -1', padding: '10px 14px', borderRadius: 6, background: 'rgba(59, 130, 246, 0.08)', border: '1px solid rgba(59, 130, 246, 0.25)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10, fontSize: 11.5 }}>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Original Issue:</span>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{selectedIssueDetails.transactionNumber || selectedIssueDetails.id}</div>
                </div>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Issued Weight:</span>
                  <div style={{ fontWeight: 700, fontSize: 13, color: '#f59e0b' }}>{Number(selectedIssueDetails.grossWeight || 0).toFixed(3)} g</div>
                </div>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Previously Returned:</span>
                  <div style={{ fontWeight: 700, fontSize: 13, color: '#60a5fa' }}>{Number(selectedIssueDetails.totalReturnedWeight || 0).toFixed(3)} g</div>
                </div>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Remaining Unreturned Balance:</span>
                  <div style={{ fontWeight: 700, fontSize: 13, color: '#22c55e' }}>{Number(selectedIssueDetails.remainingBalance ?? selectedIssueDetails.grossWeight ?? 0).toFixed(3)} g</div>
                </div>
              </div>
            )}

            <SelectField
              label="Destination Warehouse / Vault *"
              name="warehouseId"
              options={warehouseOptions}
              value={formWarehouseId}
              onChange={e => handleWarehouseChange(e.target.value)}
              required
            />

            <SelectField
              label="Scrap / Returned Inventory Item (Optional Stock Receipt)"
              name="inventoryItemId"
              options={[
                { value: '', label: '— Auto-create / increment stock balance —' },
                ...inventoryItemOptions,
              ]}
              value={formSelectedInventoryItemId}
              onChange={e => setFormSelectedInventoryItemId(e.target.value)}
            />

            <TextField
              label="Quantity"
              name="quantity"
              type="number"
              min={0.001}
              step={0.001}
              value={formQuantity}
              onChange={e => setFormQuantity(Number(e.target.value))}
              required
            />

            <TextField
              label={`Gross Weight (g) ${selectedIssueDetails ? `(max ${Number(selectedIssueDetails.remainingBalance ?? selectedIssueDetails.grossWeight).toFixed(3)}g)` : ''} *`}
              name="grossWeight"
              type="number"
              min={0.001}
              max={selectedIssueDetails ? Number(selectedIssueDetails.remainingBalance ?? selectedIssueDetails.grossWeight) : undefined}
              step={0.001}
              value={formGrossWeight || ''}
              onChange={e => {
                const gw = Number(e.target.value)
                setFormGrossWeight(gw)
                setFormNetWeight(gw)
                setFormFineWeight(calculateFineWeight(gw, formPurity, formMetalType))
              }}
              required
            />

            {selectedIssueDetails && formGrossWeight > Number(selectedIssueDetails.remainingBalance ?? selectedIssueDetails.grossWeight) + 0.0001 && (
              <div style={{ gridColumn: '1 / -1', padding: '8px 12px', borderRadius: 4, background: 'rgba(239, 68, 68, 0.12)', border: '1px solid var(--color-danger, #ef4444)', color: 'var(--color-danger, #ef4444)', fontSize: 12.5 }}>
                ⚠️ Return gross weight ({formGrossWeight.toFixed(3)}g) exceeds remaining unreturned balance ({Number(selectedIssueDetails.remainingBalance ?? selectedIssueDetails.grossWeight).toFixed(3)}g) on this issue.
              </div>
            )}

            <TextField
              label="Net weight (g)"
              name="netWeight"
              type="number"
              min={0}
              step={0.001}
              value={formNetWeight || ''}
              onChange={e => {
                const nw = Number(e.target.value)
                setFormNetWeight(nw)
                setFormFineWeight(calculateFineWeight(nw, formPurity, formMetalType))
              }}
            />

            <TextField
              label="Fine weight (g)"
              name="fineWeight"
              type="number"
              min={0}
              step={0.001}
              value={formFineWeight || ''}
              onChange={e => setFormFineWeight(Number(e.target.value))}
            />
          </>}
          {section === 'outputs' && <>
            <SelectField
              label="Production order"
              name="manufacturingOrderId"
              options={orderOptions}
              value={formSelectedOrderId}
              onChange={e => handleFormOrderSelect(e.target.value)}
              required
            />

            {formSelectedOrder && (() => {
              const stageInfo = getProductionOrderStageInfo(formSelectedOrder)
              const outputs = (formSelectedOrder.productionOutputs ?? []).filter(o => o.qcStatus !== 'REJECTED')
              const totalProduced = outputs.reduce((sum, o) => sum + Number(o.quantity || 0), 0)
              const remQty = Math.max(1, Number(formSelectedOrder.quantity || 1) - totalProduced)
              const issuedWt = (formSelectedOrder.materialTransactions ?? []).filter(t => t.transactionType === 'PRODUCTION_ISSUE').reduce((s, t) => s + Number(t.grossWeight || 0), 0)
              const returnedWt = (formSelectedOrder.materialTransactions ?? []).filter(t => t.transactionType === 'PRODUCTION_RETURN').reduce((s, t) => s + Number(t.grossWeight || 0), 0)
              const netUsed = Math.max(0, issuedWt - returnedWt)

              return (
                <>
                  {!stageInfo.isStage6Ready ? (
                    <div style={{ gridColumn: '1 / -1', padding: '12px 14px', borderRadius: 6, background: 'rgba(239, 68, 68, 0.12)', border: '1px solid var(--color-danger, #ef4444)', color: 'var(--color-danger, #ef4444)', fontSize: 13, lineHeight: 1.45 }}>
                      <strong>🔒 Stage 6 Restriction:</strong> {stageInfo.lockReason}
                    </div>
                  ) : (
                    <div style={{ gridColumn: '1 / -1', padding: '10px 14px', borderRadius: 6, background: 'rgba(34, 197, 94, 0.12)', border: '1px solid rgba(34, 197, 94, 0.4)', color: '#22c55e', fontSize: 12.5, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <CheckCircle2 size={16} />
                      <span>Stage 6 Verified: Required Job Cards completed. Ready to receive finished goods into Showroom Vault and generate barcode tags.</span>
                    </div>
                  )}

                  <div style={{ gridColumn: '1 / -1', padding: '10px 14px', borderRadius: 6, background: 'rgba(59, 130, 246, 0.08)', border: '1px solid rgba(59, 130, 246, 0.25)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10, fontSize: 11.5 }}>
                    <div>
                      <span style={{ color: 'var(--color-muted-foreground)' }}>Planned Quantity:</span>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{formSelectedOrder.quantity || 1} pcs</div>
                    </div>
                    <div>
                      <span style={{ color: 'var(--color-muted-foreground)' }}>Remaining to Receive:</span>
                      <div style={{ fontWeight: 700, fontSize: 13, color: remQty > 0 ? '#f59e0b' : '#22c55e' }}>{remQty} pcs</div>
                    </div>
                    <div>
                      <span style={{ color: 'var(--color-muted-foreground)' }}>Metal Issued:</span>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{issuedWt.toFixed(3)} g</div>
                    </div>
                    <div>
                      <span style={{ color: 'var(--color-muted-foreground)' }}>Scrap Returned:</span>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{returnedWt.toFixed(3)} g</div>
                    </div>
                    <div>
                      <span style={{ color: 'var(--color-muted-foreground)' }}>Net Consumed:</span>
                      <div style={{ fontWeight: 700, fontSize: 13, color: '#38bdf8' }}>{netUsed.toFixed(3)} g</div>
                    </div>
                    <div>
                      <span style={{ color: 'var(--color-muted-foreground)' }}>Target Finished:</span>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{Number(formSelectedOrder.targetWeight || 0).toFixed(3)} g</div>
                    </div>
                  </div>
                </>
              )
            })()}

            <SelectField
              label="Completed job card (optional)"
              name="jobCardId"
              options={formCompletedJobCardOptions}
              value={formSelectedJobCardId}
              onChange={e => setFormSelectedJobCardId(e.target.value)}
            />

            <SelectField
              label="Product"
              name="productId"
              options={productOptions}
              value={formProductId}
              onChange={e => setFormProductId(e.target.value)}
              required
            />

            <SelectField
              label="Warehouse (Showroom Vault)"
              name="warehouseId"
              options={targetWarehouseOptions.length > 0 ? targetWarehouseOptions : warehouseOptions}
              value={formWarehouseId}
              onChange={e => setFormWarehouseId(e.target.value)}
              required
            />

            <TextField
              label="Quantity"
              name="quantity"
              type="number"
              min={0.001}
              step={0.001}
              value={formQuantity || ''}
              onChange={e => setFormQuantity(Number(e.target.value))}
              required
            />

            <TextField
              label="Gross weight (g)"
              name="grossWeight"
              type="number"
              min={0.001}
              step={0.001}
              value={formGrossWeight || ''}
              onChange={e => handleOutputGrossWeightChange(Number(e.target.value))}
              required
            />

            <TextField
              label="Stone weight (g)"
              name="stoneWeight"
              type="number"
              min={0}
              step={0.001}
              value={formStoneWeight ?? '0'}
              onChange={e => handleOutputStoneWeightChange(Number(e.target.value))}
            />

            <TextField
              label="Net weight (g)"
              name="netWeight"
              type="number"
              min={0.001}
              step={0.001}
              value={formNetWeight || ''}
              onChange={e => {
                const nw = Number(e.target.value)
                setFormNetWeight(nw)
                setFormFineWeight(calculateFineWeight(nw, formPurity, formMetalType))
              }}
              required
            />

            <TextField
              label="Fine weight (g)"
              name="fineWeight"
              type="number"
              min={0}
              step={0.001}
              value={formFineWeight || ''}
              onChange={e => setFormFineWeight(Number(e.target.value))}
            />

            <SelectField
              label="Quality Inspection (QC) Status *"
              name="qcStatus"
              value={formQcStatus}
              onChange={e => setFormQcStatus(e.target.value)}
              options={[
                { value: 'APPROVED', label: 'APPROVED — Ready for Tagging & POS Sale' },
                { value: 'PENDING', label: 'PENDING — Awaiting Inspection' },
                { value: 'REWORK_REQUIRED', label: 'REWORK REQUIRED — Return to Artisan' },
                { value: 'REJECTED', label: 'REJECTED — Scrap for Melting' },
              ]}
              required
            />
          </>}
          {section === 'wastage' && <>
            <SelectField
              label="Production order"
              name="manufacturingOrderId"
              options={orderOptions}
              value={formSelectedOrderId}
              onChange={e => handleFormOrderSelect(e.target.value)}
              required
            />

            {formSelectedOrder && (
              <div style={{ gridColumn: '1 / -1', padding: '10px 14px', borderRadius: 6, background: 'rgba(234, 179, 8, 0.08)', border: '1px solid rgba(234, 179, 8, 0.25)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10, fontSize: 11.5 }}>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Order Design:</span>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{parseOrderNotes(formSelectedOrder.notes?.toString()).designName || 'Finished Jewellery'}</div>
                </div>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Metal & Purity:</span>
                  <div style={{ fontWeight: 700, fontSize: 13, color: '#f59e0b' }}>{formatMetalAndPurity(formMetalType, formPurity)}</div>
                </div>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Purity Ratio:</span>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{(getPurityFactor(formPurity, formMetalType) * 100).toFixed(1)}%</div>
                </div>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Fine Metal Content:</span>
                  <div style={{ fontWeight: 700, fontSize: 13, color: '#22c55e' }}>{Number(formFineWeight || 0).toFixed(3)} g</div>
                </div>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)' }}>Est. Recovery Value:</span>
                  <div style={{ fontWeight: 700, fontSize: 13, color: '#f59e0b' }}>₹{Number(formEstimatedValue || 0).toLocaleString('en-IN')}</div>
                </div>
              </div>
            )}

            <SelectField
              label="Related Job Card (Assigned Artisan)"
              name="jobCardId"
              options={formJobCardOptions}
              value={formSelectedJobCardId}
              onChange={e => setFormSelectedJobCardId(e.target.value)}
            />

            <SelectField
              label="Scrap / metal inventory product"
              name="productId"
              options={compatibleScrapProductOptions}
              value={formProductId}
              onChange={e => setFormProductId(e.target.value)}
              required
            />

            <SelectField
              label="Destination warehouse"
              name="warehouseId"
              options={sourceWarehouseOptions.length > 0 ? sourceWarehouseOptions : warehouseOptions}
              value={formWarehouseId}
              onChange={e => setFormWarehouseId(e.target.value)}
              required
            />

            <TextField
              label="Material type"
              name="itemType"
              value={formItemType}
              onChange={e => setFormItemType(e.target.value)}
              required
            />

            <TextField
              label="Metal type"
              name="metalType"
              value={formMetalType}
              onChange={e => setFormMetalType(e.target.value)}
            />

            <TextField
              label="Purity"
              name="purity"
              value={formPurity}
              onChange={e => handleWastagePurityChange(e.target.value)}
            />

            <TextField
              label="Wastage gross weight (g)"
              name="grossWeight"
              type="number"
              min={0.001}
              step={0.001}
              value={formGrossWeight || ''}
              onChange={e => handleWastageGrossWeightChange(Number(e.target.value))}
              required
            />

            <TextField
              label="Net weight (g)"
              name="netWeight"
              type="number"
              min={0.001}
              step={0.001}
              value={formNetWeight || ''}
              onChange={e => {
                const nw = Number(e.target.value)
                setFormNetWeight(nw)
                const fine = calculateFineWeight(nw, formPurity, formMetalType)
                setFormFineWeight(fine)
                const rate = metalRatesMap[formPurity.toUpperCase()] || (metalRatesMap['24K'] || 7870) * getPurityFactor(formPurity, formMetalType)
                setFormEstimatedValue(Math.round(fine * (metalRatesMap['24K'] || 7870)) || Math.round(nw * (rate || 7250)))
              }}
              required
            />

            <TextField
              label="Fine weight (g)"
              name="fineWeight"
              type="number"
              min={0}
              step={0.001}
              value={formFineWeight || ''}
              onChange={e => setFormFineWeight(Number(e.target.value))}
            />

            <TextField
              label="Expected recovery (g)"
              name="expectedRecoveryWeight"
              type="number"
              min={0}
              step={0.001}
              value={formExpectedRecoveryWeight || ''}
              onChange={e => setFormExpectedRecoveryWeight(Number(e.target.value))}
            />

            <TextField
              label="Actual recovered (g)"
              name="actualRecoveryWeight"
              type="number"
              min={0.001}
              step={0.001}
              value={formActualRecoveryWeight || ''}
              onChange={e => setFormActualRecoveryWeight(Number(e.target.value))}
              required
            />

            <TextField
              label="Estimated recovery value (₹)"
              name="estimatedValue"
              type="number"
              min={0}
              step={0.01}
              value={formEstimatedValue || ''}
              onChange={e => setFormEstimatedValue(Number(e.target.value))}
            />
          </>}
        </PageForm>
      )}

      {/* Completing Job Card Form */}
      {completingJobCard && (
        <PageForm onSubmit={completeJobCard} onCancel={() => setCompletingJobCard(null)} submitting={saving}>
          <TextField label="Completed quantity" name="completedQuantity" type="number" min={0} step={0.001} required defaultValue={String(completingJobCard.plannedQuantity ?? '')} />
          <TextField label="Loss weight (g)" name="lossWeight" type="number" min={0} step={0.001} defaultValue="0" />
          <TextField label="Returned weight (g)" name="returnedWeight" type="number" min={0} step={0.001} defaultValue={String(completingJobCard.returnedWeight ?? '0')} />
        </PageForm>
      )}

      {/* Reassign Karigar Modal */}
      {reassigningJobCard && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.65)', padding: 16 }}>
          <form onSubmit={handleDirectReassignArtisan} className="data-table-wrap" style={{ background: 'var(--color-card, #1e293b)', width: '100%', maxWidth: 480, padding: 20, display: 'grid', gap: 14 }}>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Reassign Karigar for {String(reassigningJobCard.jobCardNumber ?? '')}</h3>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              Select a qualified artisan for this job card.
            </p>
            {actionError && (
              <div style={{ padding: '8px 12px', borderRadius: 4, background: 'rgba(239, 68, 68, 0.12)', border: '1px solid var(--color-danger, #ef4444)', color: 'var(--color-danger, #ef4444)', fontSize: 13, lineHeight: 1.4 }}>
                ⚠️ {actionError}
              </div>
            )}
            <div style={{ display: 'grid', gap: 12 }}>
              <SelectField
                label="Select New Karigar / Artisan *"
                name="employeeId"
                options={employeeOptions}
                defaultValue={String((reassigningJobCard as any).employeeId ? `emp:${(reassigningJobCard as any).employeeId}` : ((reassigningJobCard as any).karigarId ? `krg:${(reassigningJobCard as any).karigarId}` : ''))}
                required
              />
              <TextField label="Handover Notes / Instructions (Optional)" name="notes" placeholder="e.g. Work reassigned due to bench shift" />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setReassigningJobCard(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>{saving ? 'Reassigning…' : 'Confirm Reassignment'}</button>
            </div>
          </form>
        </div>
      )}

      {section === 'materials' && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${materialFilterType === 'ALL' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setMaterialFilterType('ALL')}
            >
              All Movements ({rows.length})
            </button>
            <button
              type="button"
              className={`btn btn-sm ${materialFilterType === 'PRODUCTION_ISSUE' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setMaterialFilterType('PRODUCTION_ISSUE')}
            >
              Issues ({rows.filter(r => r.transactionType === 'PRODUCTION_ISSUE').length})
            </button>
            <button
              type="button"
              className={`btn btn-sm ${materialFilterType === 'PRODUCTION_RETURN' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setMaterialFilterType('PRODUCTION_RETURN')}
            >
              Returns ({rows.filter(r => r.transactionType === 'PRODUCTION_RETURN').length})
            </button>
            <div style={{ width: 260, maxWidth: '100%' }}>
              <input
                type="text"
                className="input input-sm"
                placeholder="Search transaction #, order, artisan…"
                value={materialSearch}
                onChange={e => setMaterialSearch(e.target.value)}
              />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => { setIssueRequestKey(globalThis.crypto.randomUUID()); setMaterialAction('issue'); setFormOpen(true) }}>+ Issue Material</button>
            <button type="button" className="btn btn-sm btn-secondary" onClick={() => { setReturnRequestKey(globalThis.crypto.randomUUID()); setMaterialAction('return'); setFormOpen(true) }}>+ Return Scrap</button>
          </div>
        </div>
      )}

      {/* Production Orders (Cards or Table) and Other Sections */}
      {section === 'orders' ? (
        rows.length === 0 && !formOpen ? (
          <EmptyState message="No production orders have been recorded." />
        ) : filteredOrders.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 20px', background: 'var(--color-card, #1e293b)', borderRadius: 10, border: '1px dashed var(--color-border)' }}>
            <p style={{ margin: '0 0 12px', fontSize: 14, color: 'var(--color-muted-foreground)' }}>
              No production orders match the selected search or filter criteria.
            </p>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setStatusFilter('ALL')
                setOrderPriorityFilter('ALL')
                setOrderKarigarFilter('ALL')
                setOrderCustomerFilter('ALL')
                setOrderSearch('')
              }}
            >
              Reset Filters
            </button>
          </div>
        ) : orderViewMode === 'cards' ? (
          <div>
            <div className="production-orders-grid">
              {paginatedOrders.map(order => {
                const parsed = parseOrderNotes(order.notes?.toString())
                const prodName = (order.product as any)?.name ?? parsed.designName ?? 'Custom Bespoke'
                const category = (order.product as any)?.category?.name ?? parsed.category
                const refsCount = order.references?.length ?? 0
                const mat = (order.materials as any[])?.[0]
                const metal = (order.product as any)?.metalType ?? mat?.metalType ?? parsed.metal
                const purity = (order.product as any)?.purity ?? mat?.purity ?? parsed.purity
                const metalPurity = formatMetalAndPurity(metal, purity)
                const cards = (order.jobCards as any[]) ?? []
                const artisan = cards[0]?.karigar?.name
                  ?? (cards[0]?.employee
                    ? (cards[0].employee.name ?? `${cards[0].employee.firstName ?? ''} ${cards[0].employee.lastName ?? ''}`.trim())
                    : 'Unassigned')
                const dueDate = order.plannedEndDate ? new Date(String(order.plannedEndDate)).toLocaleDateString('en-IN') : '—'
                const targetWt = order.targetWeight ? `${Number(order.targetWeight).toFixed(3)} g` : '—'
                const actualWt = Number(order.actualWeight) > 0 ? `${Number(order.actualWeight).toFixed(3)} g` : '0.000 g'
                const statusConfig = ORDER_STATUS_COLORS[order.status] ?? ORDER_STATUS_COLORS.DRAFT
                const priorityConfig = PRIORITY_COLORS[order.priority] ?? PRIORITY_COLORS.MEDIUM

                const custName = (order.customer as any)
                  ? `${(order.customer as any).firstName} ${(order.customer as any).lastName || ''}`.trim()
                  : (order.customerName ? String(order.customerName) : null)
                const soNumber = (order.salesOrder as any)?.orderNumber
                const orderedQty = Number(order.quantity ?? 1)
                const producedQty = Number((order as any).producedQuantity ?? 0)
                const remainingQty = Math.max(0, orderedQty - producedQty)
                const pct = Math.min(100, Math.round((producedQty / Math.max(1, orderedQty)) * 100))

                return (
                  <div
                    key={order.id}
                    className="production-order-card"
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      background: 'var(--color-card, #1e293b)',
                      border: '1px solid var(--color-border, #334155)',
                      borderRadius: 10,
                      padding: '16px 18px',
                      boxShadow: '0 2px 6px rgba(0, 0, 0, 0.2)',
                      minHeight: 280,
                    }}
                  >
                    {/* Card Header */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 12 }}>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <button
                          type="button"
                          title={`View dossier: ${order.orderNumber}`}
                          style={{
                            fontFamily: 'monospace',
                            fontSize: 14,
                            fontWeight: 700,
                            color: 'var(--color-primary, #f59e0b)',
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            cursor: 'pointer',
                            textAlign: 'left',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            maxWidth: '100%',
                          }}
                          onClick={() => {
                            setSelectedOrderForDossier(order)
                            setDossierTab('overview')
                          }}
                        >
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {order.orderNumber}
                          </span>
                        </button>
                        <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 4, marginTop: 4 }}>
                          <Clock size={11} />
                          <span>Created {order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-IN') : '—'}</span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0 }}>
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            letterSpacing: '0.04em',
                            textTransform: 'uppercase',
                            color: priorityConfig.color,
                            backgroundColor: priorityConfig.bg,
                            padding: '2px 7px',
                            borderRadius: 4,
                            border: `1px solid ${priorityConfig.color}35`,
                          }}
                        >
                          {order.priority}
                        </span>

                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            color: statusConfig.color,
                            backgroundColor: statusConfig.bg,
                            border: `1px solid ${statusConfig.border}`,
                            padding: '2px 8px',
                            borderRadius: 999,
                            textTransform: 'capitalize',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {order.status.replaceAll('_', ' ')}
                        </span>

                        {(() => {
                          const stage = getProductionOrderStageInfo(order)
                          return (
                            <span
                              style={{
                                fontSize: 10,
                                fontWeight: 700,
                                color: stage.isStage6Ready ? '#22c55e' : stage.stageNumber === 5 ? '#eab308' : 'var(--color-muted-foreground)',
                                backgroundColor: stage.isStage6Ready ? 'rgba(34, 197, 94, 0.15)' : 'rgba(255, 255, 255, 0.05)',
                                border: `1px solid ${stage.isStage6Ready ? 'rgba(34, 197, 94, 0.35)' : 'var(--color-border)'}`,
                                padding: '2px 6px',
                                borderRadius: 4,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {stage.stageName}
                            </span>
                          )
                        })()}
                      </div>
                    </div>

                    {/* Card Body */}
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {/* Product Name & Category */}
                      <div style={{ background: 'rgba(255, 255, 255, 0.02)', padding: '10px 12px', borderRadius: 6, border: '1px solid rgba(255, 255, 255, 0.05)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div
                              style={{
                                fontWeight: 600,
                                fontSize: 13.5,
                                color: 'var(--color-foreground)',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                              title={prodName}
                            >
                              {prodName}
                            </div>
                            {category && (
                              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                                {category}
                              </div>
                            )}
                            {(custName || soNumber) && (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                                {custName && (
                                  <span style={{ fontSize: 11, fontWeight: 600, color: '#38bdf8' }}>
                                    Cust: {custName}
                                  </span>
                                )}
                                {soNumber && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      navigate(`/orders?search=${encodeURIComponent(soNumber)}`)
                                    }}
                                    style={{
                                      background: 'rgba(59, 130, 246, 0.15)',
                                      color: '#60a5fa',
                                      border: '1px solid rgba(59, 130, 246, 0.3)',
                                      padding: '1px 6px',
                                      borderRadius: 4,
                                      fontSize: 10.5,
                                      fontFamily: 'monospace',
                                      fontWeight: 600,
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 3,
                                    }}
                                  >
                                    SO: {soNumber} <ExternalLink size={9} />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {refsCount > 0 && (
                            <button
                              type="button"
                              title={`${refsCount} customer reference(s) attached — click to view`}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 3,
                                padding: '2px 6px',
                                borderRadius: 4,
                                fontSize: 10.5,
                                fontWeight: 600,
                                background: 'rgba(234, 179, 8, 0.15)',
                                color: '#eab308',
                                border: '1px solid rgba(234, 179, 8, 0.3)',
                                cursor: 'pointer',
                                flexShrink: 0,
                              }}
                              onClick={(e) => {
                                e.stopPropagation()
                                setSelectedOrderForDossier(order)
                                setDossierTab('references')
                              }}
                            >
                              <Film size={10} /> {refsCount} ref{refsCount > 1 ? 's' : ''}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Metrics 2x3 Grid */}
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 12px', fontSize: 12 }}>
                        <div>
                          <span style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', display: 'block' }}>Metal & Purity</span>
                          <span style={{ fontWeight: 600, color: 'var(--color-foreground)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }} title={metalPurity}>
                            {metalPurity}
                          </span>
                        </div>
                        <div>
                          <span style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', display: 'block' }}>Quantity & Progress</span>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{producedQty}/{orderedQty} pcs</span>
                            <span style={{ fontSize: 10.5, color: pct === 100 ? '#22c55e' : 'var(--color-muted-foreground)' }}>{pct}%</span>
                          </div>
                          <div style={{ width: '100%', height: 4, background: 'var(--color-border)', borderRadius: 2, overflow: 'hidden', marginTop: 3 }}>
                            <div style={{ width: `${pct}%`, height: '100%', background: pct === 100 ? '#22c55e' : 'var(--color-primary, #f59e0b)' }} />
                          </div>
                        </div>
                        <div>
                          <span style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', display: 'block' }}>Target Gross Weight</span>
                          <span style={{ fontWeight: 600, color: 'var(--color-foreground)', display: 'block' }}>
                            {targetWt}
                          </span>
                        </div>
                        <div>
                          <span style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', display: 'block' }}>Actual Finished Weight</span>
                          <span style={{ fontWeight: 600, color: Number(order.actualWeight) > 0 ? '#22c55e' : 'var(--color-muted-foreground)', display: 'block' }}>
                            {actualWt}
                          </span>
                        </div>
                        <div>
                          <span style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', display: 'block' }}>Assigned Karigar</span>
                          <span style={{ fontWeight: 500, color: artisan === 'Unassigned' ? 'var(--color-muted-foreground)' : 'var(--color-foreground)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }} title={artisan}>
                            {artisan}
                          </span>
                        </div>
                        <div>
                          <span style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', display: 'block' }}>Due Date</span>
                          <span style={{ fontWeight: 500, color: 'var(--color-foreground)', display: 'block' }}>
                            {dueDate}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Card Footer Actions */}
                    <div
                      style={{
                        marginTop: 14,
                        paddingTop: 12,
                        borderTop: '1px solid var(--color-border)',
                        display: 'flex',
                        gap: 6,
                        flexWrap: 'wrap',
                        alignItems: 'center',
                      }}
                    >
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                        title="View complete order dossier"
                        onClick={() => {
                          setSelectedOrderForDossier(order)
                          setDossierTab('overview')
                        }}
                      >
                        <Eye size={12} />
                        <span>View Details</span>
                      </button>

                      {soNumber && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                          title={`View Sales Order ${soNumber}`}
                          data-testid={`card-view-so-${order.orderNumber}`}
                          onClick={() => navigate(`/orders?search=${encodeURIComponent(soNumber)}`)}
                        >
                          <ExternalLink size={12} />
                          <span>View SO</span>
                        </button>
                      )}

                      {order.status === 'DRAFT' && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                          onClick={() => void changeOrderStatus(order, 'submit')}
                        >
                          <Send size={12} />
                          <span>Submit</span>
                        </button>
                      )}

                      {order.status === 'SUBMITTED' && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#22c55e', borderColor: 'rgba(34, 197, 94, 0.4)' }}
                          onClick={() => void changeOrderStatus(order, 'approve')}
                        >
                          <Check size={12} />
                          <span>Approve</span>
                        </button>
                      )}

                      {order.status === 'APPROVED' && (
                        <>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--color-primary, #f59e0b)', borderColor: 'rgba(245, 158, 11, 0.4)' }}
                            onClick={() => void openJobCardModalForOrder(order)}
                          >
                            <Plus size={12} />
                            <span>+ Job Card</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                            onClick={() => navigate(`/manufacturing/materials?orderId=${order.id}`)}
                          >
                            <Coins size={12} />
                            <span>Issue Metal</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#818cf8', borderColor: 'rgba(129, 140, 248, 0.4)' }}
                            onClick={() => void changeOrderStatus(order, 'start')}
                          >
                            <Sparkles size={12} />
                            <span>Start</span>
                          </button>
                        </>
                      )}

                      {order.status === 'IN_PROGRESS' && (() => {
                        const stageInfo = getProductionOrderStageInfo(order)
                        return (
                          <>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                              onClick={() => navigate(`/manufacturing/materials?orderId=${order.id}`)}
                            >
                              <Coins size={12} />
                              <span>Issue Metal</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                              onClick={() => void openJobCardModalForOrder(order)}
                            >
                              <Plus size={12} />
                              <span>+ Job Card</span>
                            </button>
                            <button
                              type="button"
                              data-testid={`card-receive-output-${order.id}`}
                              className="btn btn-primary btn-sm"
                              disabled={!stageInfo.isStage6Ready}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                opacity: stageInfo.isStage6Ready ? 1 : 0.5,
                                cursor: stageInfo.isStage6Ready ? 'pointer' : 'not-allowed',
                              }}
                              title={stageInfo.lockReason ?? 'Receive finished jewellery (Stage 6)'}
                              onClick={() => {
                                if (stageInfo.isStage6Ready) {
                                  openReceiveModal(order)
                                }
                              }}
                            >
                              {stageInfo.isStage6Ready ? <Scale size={12} /> : <Lock size={12} />}
                              <span>Receive Output</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#22c55e', borderColor: 'rgba(34, 197, 94, 0.4)' }}
                              onClick={() => setOrderToComplete(order)}
                            >
                              <CheckCircle2 size={12} />
                              <span>Complete</span>
                            </button>
                          </>
                        )
                      })()}

                      {!['COMPLETED', 'CANCELLED'].includes(order.status) && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.4)', marginLeft: 'auto' }}
                          onClick={() => setOrderToCancel(order)}
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            {orderTotalPages > 1 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, padding: '10px 14px', background: 'var(--color-card, #1e293b)', borderRadius: 8, border: '1px solid var(--color-border)' }}>
                <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  Showing {orderPage * orderPageSize + 1}–{Math.min((orderPage + 1) * orderPageSize, filteredOrders.length)} of {filteredOrders.length} orders
                </span>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={orderPage === 0}
                    onClick={() => setOrderPage(p => Math.max(0, p - 1))}
                  >
                    Previous
                  </button>
                  <span style={{ fontSize: 12, fontWeight: 500 }}>
                    {orderPage + 1} / {orderTotalPages}
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={orderPage + 1 >= orderTotalPages}
                    onClick={() => setOrderPage(p => Math.min(orderTotalPages - 1, p + 1))}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <DataTable
            key={section}
            rows={toRows(filteredOrders)}
            columns={columns}
            emptyMessage="No production orders are available."
            showFilters={false}
            scrollbarLabel={`${sectionTitles[section]} horizontal scrollbar`}
            tableLabel={`${sectionTitles[section]} table`}
          />
        )
      ) : (
        section !== 'dashboard' && (
          <DataTable
            key={section}
            rows={section === 'job-cards' ? filteredJobCards : (section === 'materials' ? filteredMaterials : rows)}
            columns={columns}
            emptyMessage={`No ${sectionTitles[section].toLowerCase()} records are available.`}
            scrollbarLabel={`${sectionTitles[section]} horizontal scrollbar`}
            tableLabel={`${sectionTitles[section]} table`}
          />
        )
      )}

      {/* ========================================================================= */}
      {/* PHASE 12: ORDER DOSSIER (ORDER DETAILS MODAL)                             */}
      {/* ========================================================================= */}
      {selectedOrderForDossier && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(0, 0, 0, 0.65)',
            backdropFilter: 'blur(3px)',
            padding: 16,
          }}
        >
          <div
            style={{
              background: 'var(--color-card, #1e293b)',
              color: 'var(--color-foreground)',
              borderRadius: 8,
              border: '1px solid var(--color-border)',
              width: '100%',
              maxWidth: 920,
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)',
              overflow: 'hidden',
            }}
          >
            {/* Modal Header */}
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, fontFamily: 'monospace' }}>
                    {selectedOrderForDossier.orderNumber}
                  </h2>
                  <span
                    style={{
                      padding: '3px 8px',
                      borderRadius: 999,
                      fontSize: 11,
                      fontWeight: 600,
                      backgroundColor: ORDER_STATUS_COLORS[selectedOrderForDossier.status]?.bg,
                      color: ORDER_STATUS_COLORS[selectedOrderForDossier.status]?.color,
                      border: `1px solid ${ORDER_STATUS_COLORS[selectedOrderForDossier.status]?.border}`,
                    }}
                  >
                    {selectedOrderForDossier.status}
                  </span>
                  <span style={{ fontSize: 12, fontWeight: 600, color: PRIORITY_COLORS[selectedOrderForDossier.priority]?.color }}>
                    {selectedOrderForDossier.priority} Priority
                  </span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                  Created on {new Date(selectedOrderForDossier.createdAt).toLocaleDateString('en-IN')} | Target: {selectedOrderForDossier.targetWeight} g
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setSelectedOrderForDossier(null)}
                style={{ padding: 6 }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Stepper Lifecycle Ribbon */}
            <div style={{ padding: '12px 20px', background: selectedOrderForDossier.status === 'CANCELLED' ? 'rgba(239, 68, 68, 0.1)' : 'rgba(0,0,0,0.15)', borderBottom: '1px solid var(--color-border)' }}>
              {selectedOrderForDossier.status === 'CANCELLED' ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, color: '#ef4444', fontWeight: 700, fontSize: 13 }}>
                  <AlertTriangle size={16} /> ORDER CANCELLED — Manufacturing lifecycle terminated.
                </div>
              ) : selectedOrderForDossier.status === 'ON_HOLD' ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, color: '#eab308', fontWeight: 700, fontSize: 13 }}>
                  <AlertTriangle size={16} /> PRODUCTION ON HOLD — Resume manufacturing to continue bench work.
                </div>
              ) : (() => {
                const stageInfo = getProductionOrderStageInfo(selectedOrderForDossier)
                return (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, fontWeight: 600, overflowX: 'auto', gap: 6, paddingBottom: 2 }}>
                    {MANUFACTURING_STAGES.map((st, idx, arr) => {
                      const isCurrent = stageInfo.stageNumber === st.stage
                      const isPast = stageInfo.stageNumber > st.stage
                      return (
                        <div key={st.stage} style={{ display: 'flex', alignItems: 'center', gap: 5, opacity: isCurrent || isPast ? 1 : 0.45, whiteSpace: 'nowrap' }} title={st.description}>
                          <span
                            style={{
                              width: 20,
                              height: 20,
                              borderRadius: '50%',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              backgroundColor: isCurrent ? 'var(--color-primary, #f59e0b)' : isPast ? '#22c55e' : 'var(--color-border)',
                              color: isCurrent || isPast ? '#000' : 'var(--color-muted-foreground)',
                              fontSize: 10,
                              fontWeight: 700,
                            }}
                          >
                            {isPast ? '✓' : st.stage}
                          </span>
                          <span style={{ color: isCurrent ? 'var(--color-primary, #f59e0b)' : isPast ? '#22c55e' : 'inherit' }}>
                            {st.label}
                          </span>
                          {idx < arr.length - 1 && <ChevronRight size={12} style={{ color: 'var(--color-muted-foreground)', flexShrink: 0 }} />}
                        </div>
                      )
                    })}
                  </div>
                )
              })()}
            </div>

            {/* Tab Buttons */}
            <div style={{ display: 'flex', borderBottom: '1px solid var(--color-border)', background: 'hsl(var(--muted) / 0.5)', overflowX: 'auto' }}>
              <button
                type="button"
                className={`btn btn-sm ${dossierTab === 'overview' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ borderRadius: 0, border: 'none', padding: '10px 16px', whiteSpace: 'nowrap' }}
                onClick={() => setDossierTab('overview')}
              >
                Overview & Specs
              </button>
              <button
                type="button"
                className={`btn btn-sm ${dossierTab === 'references' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ borderRadius: 0, border: 'none', padding: '10px 16px', whiteSpace: 'nowrap' }}
                onClick={() => setDossierTab('references')}
              >
                🎨 Design References ({(selectedOrderForDossier.references ?? []).length})
              </button>
              <button
                type="button"
                className={`btn btn-sm ${dossierTab === 'materials' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ borderRadius: 0, border: 'none', padding: '10px 16px', whiteSpace: 'nowrap' }}
                onClick={() => setDossierTab('materials')}
              >
                Materials ({selectedOrderForDossier.materialTransactions?.length ?? 0})
              </button>
              <button
                type="button"
                className={`btn btn-sm ${dossierTab === 'job-cards' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ borderRadius: 0, border: 'none', padding: '10px 16px', whiteSpace: 'nowrap' }}
                onClick={() => setDossierTab('job-cards')}
              >
                Job Cards ({selectedOrderForDossier.jobCards?.length ?? 0})
              </button>
              <button
                type="button"
                className={`btn btn-sm ${dossierTab === 'outputs' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ borderRadius: 0, border: 'none', padding: '10px 16px', whiteSpace: 'nowrap' }}
                onClick={() => setDossierTab('outputs')}
              >
                Finished Goods & Tags ({selectedOrderForDossier.productionOutputs?.length ?? 0})
              </button>
              <button
                type="button"
                className={`btn btn-sm ${dossierTab === 'costing' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ borderRadius: 0, border: 'none', padding: '10px 16px', whiteSpace: 'nowrap' }}
                onClick={() => setDossierTab('costing')}
              >
                Costing & Reconciliation
              </button>
            </div>

            {/* Tab Body */}
            <div style={{ padding: 20, overflowY: 'auto', flex: 1, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16, minWidth: 0 }}>
              {dossierTab === 'overview' && (() => {
                const parsed = parseOrderNotes(selectedOrderForDossier.notes)
                const mat = (selectedOrderForDossier.materials as any[])?.[0]
                const metal = (selectedOrderForDossier.product as any)?.metalType ?? mat?.metalType ?? parsed.metal
                const purity = (selectedOrderForDossier.product as any)?.purity ?? mat?.purity ?? parsed.purity
                const category = (selectedOrderForDossier.product as any)?.category?.name ?? parsed.category ?? 'Finished Jewellery'
                const designName = (selectedOrderForDossier.product as any)?.name ?? parsed.designName ?? 'Custom Bespoke'
                const sku = (selectedOrderForDossier.product as any)?.sku

                const desc = selectedOrderForDossier.designDescription || parsed.bespoke.designDescription
                const custReq = selectedOrderForDossier.customerRequirements || parsed.bespoke.customerRequirements
                const specialInstr = selectedOrderForDossier.specialDesignInstructions || parsed.bespoke.specialDesignInstructions
                const refNotes = selectedOrderForDossier.referenceNotes || parsed.bespoke.referenceNotes
                const references = (selectedOrderForDossier.references && selectedOrderForDossier.references.length > 0)
                  ? selectedOrderForDossier.references
                  : parsed.bespoke.references

                const hasBespokeFields = Boolean(desc || custReq || specialInstr || refNotes)
                const extraNotes = parsed.additionalNotes || (parsed.cleanNotes && !parsed.category ? parsed.cleanNotes : '')

                return (
                  <div style={{ display: 'grid', gap: 16 }}>
                    {(selectedOrderForDossier.customer || selectedOrderForDossier.salesOrder || (selectedOrderForDossier as any).orderType === 'CUSTOMER_ORDER') && (
                      <div
                        style={{
                          padding: '12px 16px',
                          borderRadius: 8,
                          background: 'rgba(59, 130, 246, 0.08)',
                          border: '1px solid rgba(59, 130, 246, 0.25)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: 12,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: 4,
                              background: '#3b82f6',
                              color: '#fff',
                              fontSize: 11,
                              fontWeight: 700,
                              textTransform: 'uppercase',
                            }}
                          >
                            Customer Order
                          </span>
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)' }}>
                              Customer: {(selectedOrderForDossier.customer as any)
                                ? `${(selectedOrderForDossier.customer as any).firstName} ${(selectedOrderForDossier.customer as any).lastName || ''}`.trim()
                                : 'Direct Customer'}
                              {(selectedOrderForDossier.customer as any)?.mobile && ` (${(selectedOrderForDossier.customer as any).mobile})`}
                            </div>
                            {(selectedOrderForDossier.salesOrder as any)?.orderNumber && (
                              <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                                Linked Sales Order: <strong style={{ color: '#3b82f6' }}>{(selectedOrderForDossier.salesOrder as any).orderNumber}</strong>
                                {(selectedOrderForDossier.salesOrder as any)?.status && ` [${(selectedOrderForDossier.salesOrder as any).status}]`}
                                {(selectedOrderForDossier.salesOrder as any)?.expectedDeliveryDate && ` | Target Delivery: ${new Date((selectedOrderForDossier.salesOrder as any).expectedDeliveryDate).toLocaleDateString('en-IN')}`}
                              </div>
                            )}
                          </div>
                        </div>
                        {(selectedOrderForDossier.salesOrder as any)?.orderNumber && (
                          <button
                            type="button"
                            data-testid="dossier-view-so-btn"
                            className="btn btn-secondary btn-sm"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}
                            onClick={() => {
                              const soNo = (selectedOrderForDossier.salesOrder as any)?.orderNumber
                              if (soNo) {
                                setSelectedOrderForDossier(null)
                                navigate(`/orders?search=${encodeURIComponent(soNo)}`)
                              }
                            }}
                          >
                            <ExternalLink size={13} />
                            <span>View Sales Order</span>
                          </button>
                        )}
                      </div>
                    )}

                    {(() => {
                      const ordered = Number(selectedOrderForDossier.quantity ?? 1)
                      const produced = Number((selectedOrderForDossier as any).producedQuantity ?? 0)
                      const remaining = Math.max(0, ordered - produced)
                      const pct = Math.min(100, Math.round((produced / Math.max(1, ordered)) * 100))
                      return (
                        <div
                          style={{
                            padding: '12px 16px',
                            borderRadius: 8,
                            background: 'var(--color-card, #1e293b)',
                            border: '1px solid var(--color-border)',
                            display: 'grid',
                            gap: 8,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                              Manufacturing Progress & Output Tracking
                            </span>
                            <span style={{ fontSize: 13, fontWeight: 700, color: pct === 100 ? '#22c55e' : 'var(--color-primary, #f59e0b)' }}>
                              {pct}% Complete ({produced} of {ordered} pcs)
                            </span>
                          </div>
                          <div style={{ width: '100%', height: 8, background: 'var(--color-border)', borderRadius: 4, overflow: 'hidden' }}>
                            <div
                              style={{
                                width: `${pct}%`,
                                height: '100%',
                                background: pct === 100 ? '#22c55e' : 'linear-gradient(90deg, #f59e0b, #eab308)',
                                borderRadius: 4,
                                transition: 'width 0.3s ease',
                              }}
                            />
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 8, fontSize: 12, paddingTop: 4 }}>
                            <div>
                              <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>Ordered Qty</span>
                              <strong style={{ fontSize: 13 }}>{ordered} pcs</strong>
                            </div>
                            <div>
                              <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>Allocated to Cards</span>
                              <strong style={{ fontSize: 13 }}>{selectedOrderForDossier.jobCards?.reduce((acc: number, jc: any) => acc + (Number(jc.plannedQuantity) || 0), 0) || ordered} pcs</strong>
                            </div>
                            <div>
                              <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>Produced / Finished</span>
                              <strong style={{ fontSize: 13, color: produced > 0 ? '#22c55e' : 'inherit' }}>{produced} pcs</strong>
                            </div>
                            <div>
                              <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>Remaining Unproduced</span>
                              <strong style={{ fontSize: 13, color: remaining > 0 ? 'var(--color-primary, #f59e0b)' : '#22c55e' }}>{remaining} pcs</strong>
                            </div>
                          </div>
                        </div>
                      )
                    })()}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                      <DossierMetric label="Planned Quantity" value={`${selectedOrderForDossier.quantity} pcs`} />
                      <DossierMetric label="Target Gross Weight" value={`${selectedOrderForDossier.targetWeight} g`} />
                      <DossierMetric label="Actual Finished Weight" value={`${selectedOrderForDossier.actualWeight} g`} />
                      <DossierMetric label="Total Production Cost" value={`₹${Number(selectedOrderForDossier.totalCost).toLocaleString('en-IN')}`} />
                    </div>

                    {/* Design & Specifications Section Card */}
                    <div className="data-table-wrap" style={{ padding: 18, display: 'grid', gap: 14 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border)', paddingBottom: 10 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                          <Sparkles size={16} style={{ color: 'hsl(var(--primary))' }} />
                          <span>Design & Specifications</span>
                        </div>
                        {sku && (
                          <span style={{ fontSize: 11, fontFamily: 'monospace', padding: '2px 8px', borderRadius: 4, background: 'hsl(var(--muted))', border: '1px solid var(--color-border)' }}>
                            Product Master: <strong>{sku}</strong>
                          </span>
                        )}
                      </div>

                      {/* Structured Specification Grid */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                        <div style={{ padding: '10px 12px', borderRadius: 6, background: 'hsl(var(--muted) / 0.35)', border: '1px solid var(--color-border)' }}>
                          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                            Jewellery Category
                          </div>
                          <div style={{ fontSize: 13.5, fontWeight: 600, marginTop: 4, color: 'var(--color-foreground)' }}>
                            {category}
                          </div>
                        </div>

                        <div style={{ padding: '10px 12px', borderRadius: 6, background: 'hsl(var(--muted) / 0.35)', border: '1px solid var(--color-border)' }}>
                          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                            Design Name
                          </div>
                          <div style={{ fontSize: 13.5, fontWeight: 600, marginTop: 4, color: 'var(--color-foreground)' }}>
                            {designName}
                          </div>
                        </div>

                        <div style={{ padding: '10px 12px', borderRadius: 6, background: 'hsl(var(--muted) / 0.35)', border: '1px solid var(--color-border)' }}>
                          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                            Metal & Purity
                          </div>
                          <div style={{ fontSize: 13.5, fontWeight: 600, marginTop: 4, color: '#eab308' }}>
                            {formatMetalAndPurity(metal, purity)}
                          </div>
                        </div>

                        <div style={{ padding: '10px 12px', borderRadius: 6, background: 'hsl(var(--muted) / 0.35)', border: '1px solid var(--color-border)' }}>
                          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                            Target Due Date
                          </div>
                          <div style={{ fontSize: 13.5, fontWeight: 600, marginTop: 4, color: 'var(--color-foreground)' }}>
                            {selectedOrderForDossier.plannedEndDate ? new Date(selectedOrderForDossier.plannedEndDate).toLocaleDateString('en-IN') : '—'}
                          </div>
                        </div>
                      </div>

                      {/* Custom Bespoke Requirements (Only displayed when fields exist, no raw JSON) */}
                      {hasBespokeFields && (
                        <div style={{ marginTop: 4, paddingTop: 12, borderTop: '1px solid var(--color-border)', display: 'grid', gap: 10 }}>
                          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'hsl(var(--primary))', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                            Bespoke Requirements & Instructions
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
                            {desc && (
                              <div style={{ padding: 10, borderRadius: 6, background: 'hsl(var(--muted) / 0.25)', border: '1px solid var(--color-border)' }}>
                                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Design Description</div>
                                <div style={{ fontSize: 12.5, marginTop: 4, lineHeight: 1.45, wordBreak: 'break-word' }}>{desc}</div>
                              </div>
                            )}
                            {custReq && (
                              <div style={{ padding: 10, borderRadius: 6, background: 'hsl(var(--muted) / 0.25)', border: '1px solid var(--color-border)' }}>
                                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Customer Requirements</div>
                                <div style={{ fontSize: 12.5, marginTop: 4, lineHeight: 1.45, wordBreak: 'break-word' }}>{custReq}</div>
                              </div>
                            )}
                            {specialInstr && (
                              <div style={{ padding: 10, borderRadius: 6, background: 'hsl(var(--muted) / 0.25)', border: '1px solid var(--color-border)' }}>
                                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Special Design Instructions</div>
                                <div style={{ fontSize: 12.5, marginTop: 4, lineHeight: 1.45, wordBreak: 'break-word' }}>{specialInstr}</div>
                              </div>
                            )}
                            {refNotes && (
                              <div style={{ padding: 10, borderRadius: 6, background: 'hsl(var(--muted) / 0.25)', border: '1px solid var(--color-border)' }}>
                                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Reference Notes</div>
                                <div style={{ fontSize: 12.5, marginTop: 4, lineHeight: 1.45, wordBreak: 'break-word' }}>{refNotes}</div>
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Additional Workshop Notes */}
                      {extraNotes && (
                        <div style={{ marginTop: 2, padding: 10, borderRadius: 6, background: 'hsl(var(--muted) / 0.2)', border: '1px solid var(--color-border)' }}>
                          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Additional Workshop Notes</div>
                          <div style={{ fontSize: 12.5, marginTop: 4, color: 'var(--color-foreground)', wordBreak: 'break-word' }}>{extraNotes}</div>
                        </div>
                      )}

                      {!hasBespokeFields && !extraNotes && !parsed.category && (
                        <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                          No custom design specifications or notes recorded for this manufacturing order.
                        </div>
                      )}
                    </div>

                    {/* Overview Reference Strip */}
                    {references.length > 0 && (
                      <div className="data-table-wrap" style={{ padding: 16, display: 'grid', gap: 10 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div style={{ fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Film size={14} style={{ color: 'hsl(var(--primary))' }} />
                            <span>Design References ({references.length})</span>
                          </div>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: 11, padding: '2px 8px' }}
                            onClick={() => setDossierTab('references')}
                          >
                            View Full Gallery →
                          </button>
                        </div>
                        <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 4 }}>
                          {references.map((r, i) => (
                            <div
                              key={r.id || i}
                              style={{
                                width: 88,
                                height: 88,
                                borderRadius: 6,
                                overflow: 'hidden',
                                border: '1px solid var(--color-border)',
                                flexShrink: 0,
                                cursor: 'pointer',
                                background: '#0a0a0a',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                position: 'relative',
                              }}
                              onClick={() => {
                                setActiveMediaPreview({
                                  url: resolveMediaUrl(r.fileUrl),
                                  type: r.fileType === 'VIDEO' ? 'VIDEO' : 'IMAGE',
                                  name: r.fileName,
                                })
                              }}
                              title={`Click to preview: ${r.fileName}`}
                            >
                              {r.fileType === 'VIDEO' ? (
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                                  <Film size={24} style={{ color: '#38bdf8' }} />
                                  <span style={{ fontSize: 9.5, color: '#38bdf8', fontWeight: 700 }}>PLAY VIDEO</span>
                                </div>
                              ) : (
                                <img
                                  src={resolveMediaUrl(r.fileUrl)}
                                  alt={r.fileName}
                                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                  onError={(e) => {
                                    (e.target as HTMLImageElement).style.display = 'none';
                                    if ((e.target as HTMLElement).parentElement) {
                                      (e.target as HTMLElement).parentElement!.innerText = 'File unavailable';
                                    }
                                  }}
                                />
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', paddingTop: 10 }}>
                      {selectedOrderForDossier.status === 'DRAFT' && (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => void changeOrderStatus(selectedOrderForDossier, 'submit')}>
                          Submit Order
                        </button>
                      )}
                      {selectedOrderForDossier.status === 'SUBMITTED' && (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => void changeOrderStatus(selectedOrderForDossier, 'approve')}>
                          Approve for Production
                        </button>
                      )}
                      {selectedOrderForDossier.status === 'APPROVED' && (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => void changeOrderStatus(selectedOrderForDossier, 'start')}>
                          Start Manufacturing
                        </button>
                      )}
                    </div>
                  </div>
                )
              })()}

              {dossierTab === 'references' && (() => {
                const parsed = parseOrderNotes(selectedOrderForDossier.notes)
                const desc = selectedOrderForDossier.designDescription || parsed.bespoke.designDescription
                const custReq = selectedOrderForDossier.customerRequirements || parsed.bespoke.customerRequirements
                const specialInstr = selectedOrderForDossier.specialDesignInstructions || parsed.bespoke.specialDesignInstructions
                const refNotes = selectedOrderForDossier.referenceNotes || parsed.bespoke.referenceNotes
                const references = (selectedOrderForDossier.references && selectedOrderForDossier.references.length > 0)
                  ? selectedOrderForDossier.references
                  : parsed.bespoke.references

                const hasRequirements = Boolean(desc || custReq || specialInstr || refNotes)

                return (
                  <div style={{ display: 'grid', gap: 16 }}>
                    {/* Bespoke Requirements Details */}
                    {hasRequirements ? (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
                        {desc && (
                          <div style={{ padding: 12, borderRadius: 6, background: 'hsl(var(--muted) / 0.3)', border: '1px solid var(--color-border)' }}>
                            <div style={{ fontSize: 11, fontWeight: 600, color: 'hsl(var(--primary))', textTransform: 'uppercase' }}>Design Description</div>
                            <div style={{ fontSize: 13, marginTop: 4, lineHeight: 1.45, wordBreak: 'break-word' }}>{desc}</div>
                          </div>
                        )}
                        {custReq && (
                          <div style={{ padding: 12, borderRadius: 6, background: 'hsl(var(--muted) / 0.3)', border: '1px solid var(--color-border)' }}>
                            <div style={{ fontSize: 11, fontWeight: 600, color: 'hsl(var(--primary))', textTransform: 'uppercase' }}>Customer Requirements</div>
                            <div style={{ fontSize: 13, marginTop: 4, lineHeight: 1.45, wordBreak: 'break-word' }}>{custReq}</div>
                          </div>
                        )}
                        {specialInstr && (
                          <div style={{ padding: 12, borderRadius: 6, background: 'hsl(var(--muted) / 0.3)', border: '1px solid var(--color-border)' }}>
                            <div style={{ fontSize: 11, fontWeight: 600, color: 'hsl(var(--primary))', textTransform: 'uppercase' }}>Special Design Instructions</div>
                            <div style={{ fontSize: 13, marginTop: 4, lineHeight: 1.45, wordBreak: 'break-word' }}>{specialInstr}</div>
                          </div>
                        )}
                        {refNotes && (
                          <div style={{ padding: 12, borderRadius: 6, background: 'hsl(var(--muted) / 0.3)', border: '1px solid var(--color-border)' }}>
                            <div style={{ fontSize: 11, fontWeight: 600, color: 'hsl(var(--primary))', textTransform: 'uppercase' }}>Reference Notes</div>
                            <div style={{ fontSize: 13, marginTop: 4, lineHeight: 1.45, wordBreak: 'break-word' }}>{refNotes}</div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div style={{ padding: 14, borderRadius: 6, background: 'hsl(var(--muted) / 0.2)', border: '1px solid var(--color-border)', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                        No specific custom requirements or notes were added for this order.
                      </div>
                    )}

                    {/* Attached Media References Gallery */}
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Film size={15} style={{ color: 'hsl(var(--primary))' }} />
                        <span>Attached Design References</span>
                        <span style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                          ({references.length} file{references.length === 1 ? '' : 's'})
                        </span>
                      </div>

                      {references.length === 0 ? (
                        <div style={{ padding: 24, textAlign: 'center', color: 'var(--color-muted-foreground)', border: '1px dashed var(--color-border)', borderRadius: 8, fontSize: 12 }}>
                          No reference images or videos attached to this production order.
                        </div>
                      ) : (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 }}>
                          {references.map((refItem, idx) => (
                            <div
                              key={refItem.id || idx}
                              style={{
                                border: '1px solid var(--color-border)',
                                borderRadius: 8,
                                overflow: 'hidden',
                                background: 'hsl(var(--card))',
                                display: 'flex',
                                flexDirection: 'column',
                              }}
                            >
                              {refItem.fileType === 'VIDEO' ? (
                                <div style={{ background: '#000', position: 'relative' }}>
                                  <video
                                    src={resolveMediaUrl(refItem.fileUrl)}
                                    controls
                                    preload="metadata"
                                    style={{ width: '100%', maxHeight: 180, display: 'block' }}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setActiveMediaPreview({ url: resolveMediaUrl(refItem.fileUrl), type: 'VIDEO', name: refItem.fileName })}
                                    style={{
                                      position: 'absolute',
                                      top: 6,
                                      right: 6,
                                      background: 'rgba(0,0,0,0.7)',
                                      color: '#fff',
                                      border: '1px solid rgba(255,255,255,0.2)',
                                      borderRadius: 4,
                                      padding: '2px 8px',
                                      fontSize: 10.5,
                                      cursor: 'pointer',
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: 4,
                                    }}
                                  >
                                    <Film size={11} /> Play Fullscreen
                                  </button>
                                </div>
                              ) : (
                                <div
                                  style={{
                                    height: 160,
                                    background: '#0a0a0a',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    cursor: 'pointer',
                                    position: 'relative',
                                  }}
                                  onClick={() => setActiveMediaPreview({ url: resolveMediaUrl(refItem.fileUrl), type: 'IMAGE', name: refItem.fileName })}
                                >
                                  <img
                                    src={resolveMediaUrl(refItem.fileUrl)}
                                    alt={refItem.fileName}
                                    style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'cover' }}
                                    onError={(e) => {
                                      (e.target as HTMLImageElement).style.display = 'none';
                                      if ((e.target as HTMLElement).parentElement) {
                                        (e.target as HTMLElement).parentElement!.innerText = 'File unavailable';
                                      }
                                    }}
                                  />
                                  <div style={{ position: 'absolute', bottom: 6, right: 6, background: 'rgba(0,0,0,0.7)', color: '#fff', borderRadius: 4, padding: '2px 8px', fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 }}>
                                    <Eye size={12} /> Expand
                                  </div>
                                </div>
                              )}
                              <div style={{ padding: 10, display: 'grid', gap: 4 }}>
                                <span style={{ fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={refItem.fileName}>
                                  {refItem.fileName}
                                </span>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                                  <span>{refItem.fileSize ? formatFileSize(refItem.fileSize) : '—'}</span>
                                  <span style={{ color: refItem.fileType === 'VIDEO' ? '#38bdf8' : 'hsl(var(--primary))', fontWeight: 600 }}>
                                    {refItem.fileType}
                                  </span>
                                </div>
                                <a
                                  href={resolveMediaUrl(refItem.fileUrl)}
                                  target="_blank"
                                  rel="noreferrer"
                                  style={{ fontSize: 11, color: 'hsl(var(--primary))', display: 'inline-flex', alignItems: 'center', gap: 4, textDecoration: 'none', marginTop: 4 }}
                                >
                                  <ExternalLink size={11} /> Open in new tab
                                </a>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })()}

              {dossierTab === 'materials' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 14, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>Issued Metals & Returned Scrap</div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => openIssueModal(selectedOrderForDossier)}>
                        <Plus size={13} /> Issue Metal
                      </button>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => openReturnModal(selectedOrderForDossier)}>
                        Return Scrap
                      </button>
                    </div>
                  </div>
                  <StickyTableContainer
                    maxHeight="300px"
                    stickyMode="auto"
                    scrollbarLabel="Order Metal Movements horizontal scrollbar"
                    hideNativeScrollbar
                    style={{ border: '1px solid var(--color-border)', borderRadius: 6, background: 'transparent' }}
                  >
                    <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'separate', borderSpacing: 0, fontSize: 12 }}>
                      <thead>
                        <tr>
                          <th style={thStyle}>Type</th>
                          <th style={thStyle}>Gross Wt</th>
                          <th style={thStyle}>Net Wt</th>
                          <th style={thStyle}>Fine Wt</th>
                          <th style={thStyle}>Recorded At</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(selectedOrderForDossier.materialTransactions ?? []).length === 0 ? (
                          <tr><td colSpan={5} style={{ padding: 20, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>No metal movements recorded yet.</td></tr>
                        ) : (
                          (selectedOrderForDossier.materialTransactions ?? []).map(tx => (
                            <tr key={tx.id}>
                              <td style={tdStyle}>
                                <span style={{ fontWeight: 600, color: tx.transactionType === 'PRODUCTION_ISSUE' ? '#ef4444' : '#22c55e' }}>
                                  {tx.transactionType === 'PRODUCTION_ISSUE' ? '↓ ISSUE TO ARTISAN' : '↑ RETURN SCRAP'}
                                </span>
                              </td>
                              <td style={tdStyle}>{tx.grossWeight} g</td>
                              <td style={tdStyle}>{tx.netWeight} g</td>
                              <td style={tdStyle}>{tx.fineWeight} g</td>
                              <td style={tdStyle}>{new Date(tx.createdAt).toLocaleString('en-IN')}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </StickyTableContainer>
                </div>
              )}

              {dossierTab === 'job-cards' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 14, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>Artisan Operations & Job Cards</div>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => void openJobCardModalForOrder(selectedOrderForDossier)}>
                      <Plus size={13} /> Add Job Card
                    </button>
                  </div>
                  <StickyTableContainer
                    maxHeight="320px"
                    stickyMode="auto"
                    scrollbarLabel="Order Job Cards horizontal scrollbar"
                    hideNativeScrollbar
                    style={{ border: '1px solid var(--color-border)', borderRadius: 6, background: 'transparent' }}
                  >
                    <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'separate', borderSpacing: 0, fontSize: 12 }}>
                      <thead>
                        <tr>
                          <th style={thStyle}>Job Card #</th>
                          <th style={thStyle}>Operation</th>
                          <th style={thStyle}>Assigned Artisan</th>
                          <th style={thStyle}>Issued Wt</th>
                          <th style={thStyle}>Returned Wt</th>
                          <th style={thStyle}>Loss Wt</th>
                          <th style={thStyle}>Status</th>
                          <th style={thStyle}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(selectedOrderForDossier.jobCards ?? []).length === 0 ? (
                          <tr><td colSpan={8} style={{ padding: 20, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>No job cards created yet.</td></tr>
                        ) : (
                          (selectedOrderForDossier.jobCards ?? []).map(card => {
                            const artisanName = (card as any).karigar?.name
                              ? `Karigar: ${(card as any).karigar.name}`
                              : (card.employee ? (card.employee.name ?? `${(card.employee as any).firstName ?? ''} ${(card.employee as any).lastName ?? ''}`.trim()) : 'Unassigned')
                            return (
                              <tr key={card.id}>
                                <td style={tdStyle}><span style={{ fontFamily: 'monospace', fontWeight: 600 }}>{card.jobCardNumber}</span></td>
                                <td style={tdStyle}>{card.operation}</td>
                                <td style={tdStyle}>{artisanName}</td>
                                <td style={tdStyle}>{card.issuedWeight} g</td>
                                <td style={tdStyle}>{card.returnedWeight} g</td>
                                <td style={tdStyle}>{card.lossWeight} g</td>
                                <td style={tdStyle}><span style={{ fontWeight: 600 }}>{card.status}</span></td>
                                <td style={tdStyle}>
                                  <div style={{ display: 'inline-flex', flexDirection: 'row', gap: 6, flexWrap: 'nowrap', alignItems: 'center', whiteSpace: 'nowrap', minWidth: 220 }}>
                                    {['PENDING', 'ASSIGNED'].includes(card.status) && (
                                      <button
                                        type="button"
                                        className="btn btn-secondary btn-sm"
                                        style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                                        disabled={!card.employeeId && !(card as any).karigarId && !card.employee && !(card as any).karigar}
                                        title={(!card.employeeId && !(card as any).karigarId && !card.employee && !(card as any).karigar) ? 'Assign an artisan before starting' : 'Start bench work'}
                                        onClick={async () => {
                                          await startJobCard(card)
                                          const refreshed = await manufacturingApi.getOrderByIdReal(selectedOrderForDossier.id).catch(() => null)
                                          if (refreshed) setSelectedOrderForDossier(refreshed)
                                        }}
                                      >
                                        Start
                                      </button>
                                    )}
                                    {card.status === 'IN_PROGRESS' && (
                                      <button type="button" className="btn btn-primary btn-sm" style={{ whiteSpace: 'nowrap', flexShrink: 0 }} onClick={() => setCompletingJobCard(card)}>
                                        Complete
                                      </button>
                                    )}
                                    {!['COMPLETED', 'CANCELLED'].includes(card.status) && (
                                      <button type="button" className="btn btn-secondary btn-sm" style={{ whiteSpace: 'nowrap', flexShrink: 0 }} onClick={() => setReassigningJobCard(card)}>
                                        Reassign
                                      </button>
                                    )}
                                    {!['COMPLETED', 'CANCELLED'].includes(card.status) && (
                                      <button type="button" className="btn btn-secondary btn-sm" style={{ color: '#ef4444', whiteSpace: 'nowrap', flexShrink: 0 }} onClick={() => void handleCancelJobCard(card)}>
                                        Cancel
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
              )}

              {dossierTab === 'outputs' && (() => {
                const stageInfo = getProductionOrderStageInfo(selectedOrderForDossier)
                return (
                  <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 14, minWidth: 0 }}>
                    {/* Stage 6 Restriction Banner */}
                    {!stageInfo.isStage6Ready ? (
                      <div
                        data-testid="stage6-locked-banner"
                        style={{
                          padding: '12px 16px',
                          borderRadius: 8,
                          background: 'rgba(234, 179, 8, 0.08)',
                          border: '1px solid rgba(234, 179, 8, 0.3)',
                          color: '#facc15',
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 12,
                          fontSize: 12.5,
                          lineHeight: 1.5,
                        }}
                      >
                        <Lock size={18} style={{ color: '#eab308', marginTop: 2, flexShrink: 0 }} />
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 13, color: '#fef08a' }}>
                            Finished Goods Receipt Locked — Restricted to Stage 6 (Production Output)
                          </div>
                          <div style={{ marginTop: 4, color: 'var(--color-foreground)' }}>
                            Current Stage: <strong>{stageInfo.stageName}</strong>. {stageInfo.lockReason}
                          </div>
                          <div style={{ marginTop: 6, fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                            Prerequisites required to enter Stage 6 and receive finished jewellery:
                            <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>
                              <li>Order must be IN_PROGRESS.</li>
                              <li>All required artisan Job Cards must be completed.</li>
                              <li>Artisan material scrap returns and process loss must be recorded.</li>
                            </ul>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div
                        data-testid="stage6-ready-banner"
                        style={{
                          padding: '10px 14px',
                          borderRadius: 8,
                          background: 'rgba(34, 197, 94, 0.1)',
                          border: '1px solid rgba(34, 197, 94, 0.3)',
                          color: '#22c55e',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          fontSize: 12.5,
                          fontWeight: 600,
                        }}
                      >
                        <CheckCircle2 size={16} />
                        <span>Stage 6 Ready: All artisan operations completed and raw metal reconciled. Ready to receive finished jewellery into showroom inventory.</span>
                      </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>Finished Goods & Sequential Barcode Tags</div>
                      <button
                        type="button"
                        data-testid="receive-finished-goods-btn"
                        className="btn btn-primary btn-sm"
                        disabled={!stageInfo.isStage6Ready}
                        style={{
                          opacity: stageInfo.isStage6Ready ? 1 : 0.5,
                          cursor: stageInfo.isStage6Ready ? 'pointer' : 'not-allowed',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                        }}
                        title={stageInfo.lockReason ?? 'Receive finished jewellery into inventory'}
                        onClick={() => {
                          if (stageInfo.isStage6Ready) {
                            openReceiveModal(selectedOrderForDossier)
                          }
                        }}
                      >
                        {stageInfo.isStage6Ready ? <Plus size={13} /> : <Lock size={13} />}
                        Receive Finished Goods
                      </button>
                    </div>
                  <StickyTableContainer
                    maxHeight="300px"
                    stickyMode="auto"
                    scrollbarLabel="Order Finished Goods horizontal scrollbar"
                    hideNativeScrollbar
                    style={{ border: '1px solid var(--color-border)', borderRadius: 6, background: 'transparent' }}
                  >
                    <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'separate', borderSpacing: 0, fontSize: 12 }}>
                      <thead>
                        <tr>
                          <th style={thStyle}>Output #</th>
                          <th style={thStyle}>Barcode (Sequential)</th>
                          <th style={thStyle}>Gross Wt</th>
                          <th style={thStyle}>Net Wt</th>
                          <th style={thStyle}>Stone Wt</th>
                          <th style={thStyle}>Total Cost</th>
                          <th style={thStyle}>Print Jewellery Tag</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(selectedOrderForDossier.productionOutputs ?? []).length === 0 ? (
                          <tr><td colSpan={7} style={{ padding: 20, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>No finished goods received yet.</td></tr>
                        ) : (
                          (selectedOrderForDossier.productionOutputs ?? []).map(output => (
                            <tr key={output.id}>
                              <td style={tdStyle}>{output.outputNumber}</td>
                              <td style={tdStyle}>
                                <span style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--color-primary, #f59e0b)' }}>
                                  {output.barcode || 'Pending'}
                                </span>
                              </td>
                              <td style={tdStyle}>{output.grossWeight} g</td>
                              <td style={tdStyle}>{output.netWeight} g</td>
                              <td style={tdStyle}>{output.stoneWeight ?? 0} g</td>
                              <td style={tdStyle}>₹{Number(output.totalCost).toLocaleString('en-IN')}</td>
                              <td style={tdStyle}>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => {
                                    setPrintTagTarget({
                                      barcode: output.barcode,
                                      productName: output.product?.name ?? parseOrderNotes(selectedOrderForDossier.notes?.toString()).designName ?? 'Finished Jewellery',
                                      grossWeight: Number(output.grossWeight),
                                      netWeight: Number(output.netWeight),
                                      purity: '22K (916)',
                                      sku: output.product?.sku ?? 'JWL-ITEM',
                                    })
                                  }}
                                >
                                  <Printer size={13} /> Print Tag
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </StickyTableContainer>
                </div>
              )
            })()}

              {dossierTab === 'costing' && (
                <div style={{ display: 'grid', gap: 14 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                    <DossierMetric label="Allocated Raw Material Cost" value={`₹${Number(selectedOrderForDossier.totalMaterialCost).toLocaleString('en-IN')}`} />
                    <DossierMetric label="Artisan Labour Cost" value={`₹${Number(selectedOrderForDossier.totalLabourCost).toLocaleString('en-IN')}`} />
                    <DossierMetric label="Allocated Overhead Cost" value={`₹${Number(selectedOrderForDossier.totalOtherCost).toLocaleString('en-IN')}`} />
                    <DossierMetric label="Total Production Cost" value={`₹${Number(selectedOrderForDossier.totalCost).toLocaleString('en-IN')}`} highlight />
                  </div>
                  <div className="data-table-wrap" style={{ padding: 16 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Material Reconciliation Summary</div>
                    <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', display: 'grid', gap: 6 }}>
                      <div>Total Metal Issued to Order: <strong>{selectedOrderForDossier.materialTransactions?.filter(t => t.transactionType === 'PRODUCTION_ISSUE').reduce((s, t) => s + Number(t.grossWeight), 0).toFixed(3)} g</strong></div>
                      <div>Total Scrap Returned: <strong>{selectedOrderForDossier.materialTransactions?.filter(t => t.transactionType === 'PRODUCTION_RETURN').reduce((s, t) => s + Number(t.grossWeight), 0).toFixed(3)} g</strong></div>
                      <div>Finished Jewellery Net Weight: <strong>{selectedOrderForDossier.actualWeight || selectedOrderForDossier.targetWeight} g</strong></div>
                      <div>Status: <span style={{ color: '#22c55e', fontWeight: 600 }}>Reconciled and Posted to Ledger</span></div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div style={{ padding: '12px 20px', borderTop: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'hsl(var(--muted) / 0.3)' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                {selectedOrderForDossier.status === 'DRAFT' && (
                  <>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => void changeOrderStatus(selectedOrderForDossier, 'submit')}>
                      Submit Order
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" style={{ color: '#ef4444' }} onClick={() => setOrderToCancel(selectedOrderForDossier)}>
                      Cancel Order
                    </button>
                  </>
                )}
                {selectedOrderForDossier.status === 'SUBMITTED' && (
                  <>
                    <button type="button" className="btn btn-primary btn-sm" style={{ background: '#22c55e', color: '#000', border: 'none', fontWeight: 600 }} onClick={() => void changeOrderStatus(selectedOrderForDossier, 'approve')}>
                      Approve for Production
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" style={{ color: '#ef4444' }} onClick={() => setOrderToCancel(selectedOrderForDossier)}>
                      Cancel Order
                    </button>
                  </>
                )}
                {selectedOrderForDossier.status === 'APPROVED' && (
                  <>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => void changeOrderStatus(selectedOrderForDossier, 'start')}>
                      Start Manufacturing
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => openIssueModal(selectedOrderForDossier)}>
                      Issue Raw Metal
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" style={{ color: '#ef4444' }} onClick={() => setOrderToCancel(selectedOrderForDossier)}>
                      Cancel Order
                    </button>
                  </>
                )}
                {selectedOrderForDossier.status === 'IN_PROGRESS' && (() => {
                  const stageInfo = getProductionOrderStageInfo(selectedOrderForDossier)
                  return (
                    <>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => openIssueModal(selectedOrderForDossier)}>
                        Issue Metal
                      </button>
                      <button
                        type="button"
                        data-testid="dossier-receive-output-btn"
                        className="btn btn-secondary btn-sm"
                        disabled={!stageInfo.isStage6Ready}
                        style={{
                          opacity: stageInfo.isStage6Ready ? 1 : 0.5,
                          cursor: stageInfo.isStage6Ready ? 'pointer' : 'not-allowed',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                        title={stageInfo.lockReason ?? 'Receive finished jewellery (Stage 6)'}
                        onClick={() => {
                          if (stageInfo.isStage6Ready) {
                            openReceiveModal(selectedOrderForDossier)
                          }
                        }}
                      >
                        {!stageInfo.isStage6Ready && <Lock size={12} />}
                        {stageInfo.isStage6Ready ? 'Receive Output' : 'Receive Output (Stage 6)'}
                      </button>
                      <button type="button" className="btn btn-primary btn-sm" style={{ background: '#22c55e', color: '#000', border: 'none', fontWeight: 600 }} onClick={() => setOrderToComplete(selectedOrderForDossier)}>
                        Complete Order
                      </button>
                      <button type="button" className="btn btn-secondary btn-sm" style={{ color: '#ef4444' }} onClick={() => setOrderToCancel(selectedOrderForDossier)}>
                        Cancel Order
                      </button>
                    </>
                  )
                })()}
                {selectedOrderForDossier.status === 'COMPLETED' && (
                  <span style={{ fontSize: 12, color: '#22c55e', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <CheckCircle2 size={16} /> Production Completed & Reconciled
                  </span>
                )}
                {selectedOrderForDossier.status === 'CANCELLED' && (
                  <span style={{ fontSize: 12, color: '#ef4444', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <AlertTriangle size={16} /> Order Cancelled
                  </span>
                )}
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelectedOrderForDossier(null)}>
                Close Dossier
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* DIRECT ACTION MODAL: ISSUE METAL                                          */}
      {/* ========================================================================= */}
      {activeIssueOrder && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.65)', padding: 16 }}>
          <form onSubmit={handleDirectIssueMetal} className="data-table-wrap" style={{ background: 'var(--color-card, #1e293b)', width: '100%', maxWidth: 560, padding: 20, display: 'grid', gap: 14 }}>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Issue Raw Metal to {activeIssueOrder.orderNumber}</h3>
            {actionError && (
              <div style={{ padding: '8px 12px', borderRadius: 4, background: 'rgba(239, 68, 68, 0.12)', border: '1px solid var(--color-danger, #ef4444)', color: 'var(--color-danger, #ef4444)', fontSize: 13, lineHeight: 1.4 }}>
                ⚠️ {actionError}
              </div>
            )}
            {(() => {
              const orderCards = (activeIssueOrder.jobCards && activeIssueOrder.jobCards.length > 0)
                ? activeIssueOrder.jobCards
                : jobCards.filter(jc => (jc as any).manufacturingOrderId === activeIssueOrder.id)
              const activeCards = orderCards.filter(jc => !['CANCELLED', 'REJECTED', 'COMPLETED'].includes(jc.status))

              if (activeCards.length === 0) {
                return (
                  <div style={{ padding: 14, borderRadius: 6, border: '1px solid rgba(245, 158, 11, 0.4)', background: 'rgba(245, 158, 11, 0.08)', display: 'grid', gap: 10 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-primary, #f59e0b)' }}>
                      ⚠️ Job Card & Karigar Assignment Required First
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', lineHeight: 1.5 }}>
                      Under jewellery manufacturing controls, raw metal must be issued against a specific assigned Job Card. Please create a Job Card and assign a Karigar / Artisan before issuing metal.
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setActiveIssueOrder(null)}>Cancel</button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          const target = activeIssueOrder
                          setActiveIssueOrder(null)
                          if (target) void openJobCardModalForOrder(target)
                        }}
                      >
                        + Create & Assign Job Card
                      </button>
                    </div>
                  </div>
                )
              }

              return (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <SelectField
                      label="Source Vault (Warehouse) *"
                      name="warehouseId"
                      options={sourceWarehouseOptions.length > 0 ? sourceWarehouseOptions : warehouseOptions}
                      defaultValue={activeIssueOrder.sourceWarehouseId || (sourceWarehouseOptions[0]?.value ?? warehouseOptions[0]?.value)}
                      required
                    />
                    <SelectField
                      label="Order material"
                      name="orderMaterialId"
                      placeholder="None (Direct Raw Metal Issue)"
                      defaultValue={activeIssueOrder.materials?.[0]?.id ? String(activeIssueOrder.materials[0].id) : ''}
                      options={[
                        ...(activeIssueOrder.materials ?? []).map(material => {
                          const metalInfo = [material.metalType, material.purity].filter(Boolean).join(' ')
                          const wtInfo = material.expectedWeight ? `${material.expectedWeight}g` : material.quantity ? `${material.quantity} ${material.unit || 'pcs'}` : ''
                          const desc = material.description || material.itemType || 'Material'
                          const labelParts = [desc, metalInfo, wtInfo ? `(${wtInfo})` : ''].filter(Boolean).join(' - ')
                          return {
                            value: String(material.id),
                            label: labelParts || String(material.id),
                          }
                        }),
                        ...((activeIssueOrder.materials ?? []).length === 0 && activeIssueOrder.bom?.items
                          ? activeIssueOrder.bom.items.map((bi: any) => ({
                            value: '',
                            label: `[BOM Planned] ${bi.description || bi.metalType || 'Metal'} (${bi.metalType || 'Gold'}) — ${bi.expectedWeight || activeIssueOrder.targetWeight}g`,
                          }))
                          : []),
                        { value: '', label: `Direct Raw Metal Issue (Order Target: ${Number(activeIssueOrder.targetWeight || 0).toFixed(3)}g)` },
                      ]}
                    />
                    <SelectField
                      label="Raw Metal Inventory Item *"
                      name="inventoryItemId"
                      key={`issue-inventory-${inventoryItemOptions.length}`}
                      options={inventoryItemOptions}
                      defaultValue={inventoryItemOptions[0]?.value}
                      required
                    />
                    <SelectField
                      label="Job Card (Assigned Artisan) *"
                      name="jobCardId"
                      options={activeCards.map(j => ({
                        value: j.id,
                        label: `${j.jobCardNumber} — ${j.operation} (${j.karigar?.name ?? j.employee?.name ?? 'Assigned Artisan'})`,
                      }))}
                      defaultValue={activeCards[0]?.id}
                      required
                    />
                    <TextField label="Quantity" name="quantity" type="number" defaultValue="1" required />
                    <TextField
                      label="Gross Weight (g) *"
                      name="grossWeight"
                      type="number"
                      min={0.001}
                      step={0.001}
                      defaultValue={String(Number(activeIssueOrder.targetWeight) > 0 ? activeIssueOrder.targetWeight : (activeIssueOrder.materials?.[0]?.expectedWeight ?? 1))}
                      required
                    />
                    <TextField
                      label="Net Weight (g)"
                      name="netWeight"
                      type="number"
                      min={0.001}
                      step={0.001}
                      defaultValue={String(Number(activeIssueOrder.targetWeight) > 0 ? activeIssueOrder.targetWeight : (activeIssueOrder.materials?.[0]?.expectedWeight ?? 1))}
                    />
                    <TextField
                      label="Fine Weight (g)"
                      name="fineWeight"
                      type="number"
                      min={0.001}
                      step={0.001}
                      defaultValue={String(((Number(activeIssueOrder.targetWeight) > 0 ? Number(activeIssueOrder.targetWeight) : Number(activeIssueOrder.materials?.[0]?.expectedWeight ?? 1)) * 0.916).toFixed(3))}
                    />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setActiveIssueOrder(null)}>Cancel</button>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>{saving ? 'Issuing…' : 'Confirm & Post Issue'}</button>
                  </div>
                </>
              )
            })()}
          </form>
        </div>
      )}

      {/* ========================================================================= */}
      {/* DIRECT ACTION MODAL: RETURN SCRAP                                         */}
      {/* ========================================================================= */}
      {activeReturnOrder && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.65)', padding: 16 }}>
          <form onSubmit={handleDirectReturnMetal} className="data-table-wrap" style={{ background: 'var(--color-card, #1e293b)', width: '100%', maxWidth: 560, padding: 20, display: 'grid', gap: 14 }}>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Return Unused Metal / Scrap from {activeReturnOrder.orderNumber}</h3>
            {actionError && (
              <div style={{ padding: '8px 12px', borderRadius: 4, background: 'rgba(239, 68, 68, 0.12)', border: '1px solid var(--color-danger, #ef4444)', color: 'var(--color-danger, #ef4444)', fontSize: 13, lineHeight: 1.4 }}>
                ⚠️ {actionError}
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <SelectField
                label="Return Warehouse (Vault) *"
                name="warehouseId"
                options={sourceWarehouseOptions.length > 0 ? sourceWarehouseOptions : warehouseOptions}
                defaultValue={activeReturnOrder.sourceWarehouseId || (sourceWarehouseOptions[0]?.value ?? warehouseOptions[0]?.value)}
                required
              />
              <SelectField
                label="Order material"
                name="orderMaterialId"
                placeholder="Direct Raw Metal / Job Card Return"
                defaultValue={activeReturnOrder.materials?.[0]?.id ? String(activeReturnOrder.materials[0].id) : ''}
                options={[
                  ...(activeReturnOrder.materials ?? []).map(material => {
                    const metalInfo = [material.metalType, material.purity].filter(Boolean).join(' ')
                    const wtInfo = material.expectedWeight ? `${material.expectedWeight}g` : material.quantity ? `${material.quantity} ${material.unit || 'pcs'}` : ''
                    const desc = material.description || material.itemType || 'Material'
                    const labelParts = [desc, metalInfo, wtInfo ? `(${wtInfo})` : ''].filter(Boolean).join(' - ')
                    return {
                      value: String(material.id),
                      label: labelParts || String(material.id),
                    }
                  }),
                  { value: '', label: 'Direct Raw Metal / Job Card Return' },
                ]}
              />
              <SelectField
                label="Returned inventory item *"
                name="inventoryItemId"
                options={inventoryItemOptions}
                defaultValue={inventoryItemOptions[0]?.value}
                required
              />
              <SelectField
                label="Job Card (Optional)"
                name="jobCardId"
                options={(activeReturnOrder.jobCards ?? []).map(j => ({ value: j.id, label: `${j.jobCardNumber} — ${j.operation}` }))}
                defaultValue={activeReturnOrder.jobCards?.[0]?.id}
              />
              <TextField label="Quantity" name="quantity" type="number" defaultValue="1" required />
              <TextField label="Gross Weight (g) *" name="grossWeight" type="number" min={0.001} step={0.001} defaultValue="0.500" required />
              <TextField label="Net Weight (g)" name="netWeight" type="number" min={0.001} step={0.001} defaultValue="0.500" />
              <TextField label="Fine Weight (g)" name="fineWeight" type="number" min={0.001} step={0.001} defaultValue="0.458" />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setActiveReturnOrder(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>{saving ? 'Returning…' : 'Record Scrap Return'}</button>
            </div>
          </form>
        </div>
      )}

      {/* ========================================================================= */}
      {/* DIRECT ACTION MODAL: RECEIVE FINISHED GOODS                               */}
      {/* ========================================================================= */}
      {activeReceiveOrder && (() => {
        const stageInfo = getProductionOrderStageInfo(activeReceiveOrder)
        return (
          <div style={{ position: 'fixed', inset: 0, zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.65)', padding: 16 }}>
            <form onSubmit={handleDirectReceiveOutput} className="data-table-wrap" style={{ background: 'var(--color-card, #1e293b)', width: '100%', maxWidth: 620, padding: 20, display: 'grid', gap: 14 }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Receive Finished Goods from {activeReceiveOrder.orderNumber}</h3>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                Creates InventoryItem, generates collision-free sequential barcode, and enables immediate POS billing and tag printing.
              </p>

              {!stageInfo.isStage6Ready && (
                <div data-testid="modal-stage6-locked-alert" style={{ padding: '10px 14px', borderRadius: 6, background: 'rgba(239, 68, 68, 0.12)', border: '1px solid var(--color-danger, #ef4444)', color: 'var(--color-danger, #ef4444)', fontSize: 12.5, lineHeight: 1.45 }}>
                  <strong>🔒 Stage 6 Restriction:</strong> {stageInfo.lockReason}
                </div>
              )}

              {actionError && (
                <div style={{ padding: '8px 12px', borderRadius: 4, background: 'rgba(239, 68, 68, 0.12)', border: '1px solid var(--color-danger, #ef4444)', color: 'var(--color-danger, #ef4444)', fontSize: 13, lineHeight: 1.4 }}>
                  ⚠️ {actionError}
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <SelectField
                  label="Finished Product Master *"
                  name="productId"
                  options={productOptions}
                  defaultValue={activeReceiveOrder.productId || productOptions[0]?.value}
                  required
                />
                <SelectField
                  label="Target Warehouse (Showroom) *"
                  name="warehouseId"
                  options={targetWarehouseOptions.length > 0 ? targetWarehouseOptions : warehouseOptions}
                  defaultValue={activeReceiveOrder.targetWarehouseId || (targetWarehouseOptions[0]?.value ?? warehouseOptions[0]?.value)}
                  required
                />
                <SelectField
                  label="Completed Job Card (Optional)"
                  name="jobCardId"
                  options={(activeReceiveOrder.jobCards ?? []).map(j => ({ value: j.id, label: `${j.jobCardNumber} — ${j.operation}` }))}
                  defaultValue={activeReceiveOrder.jobCards?.find(j => j.status === 'COMPLETED')?.id ?? activeReceiveOrder.jobCards?.[0]?.id}
                />
                <SelectField label="Quality Control (QC) Status *" name="qcStatus" options={[
                  { value: 'APPROVED', label: 'APPROVED — Ready for POS & Tagging' },
                  { value: 'PENDING', label: 'PENDING — Awaiting QC' },
                  { value: 'REWORK_REQUIRED', label: 'REWORK REQUIRED' },
                  { value: 'REJECTED', label: 'REJECTED' },
                ]} defaultValue="APPROVED" required />
                <TextField label="Quantity (pcs) *" name="quantity" type="number" defaultValue="1" required />
                <TextField label="Gross Weight (g) *" name="grossWeight" type="number" min={0.001} step={0.001} defaultValue={String(activeReceiveOrder.targetWeight)} required />
                <TextField label="Net Weight (g) *" name="netWeight" type="number" min={0.001} step={0.001} defaultValue={String(activeReceiveOrder.targetWeight)} required />
                <TextField label="Stone Weight (g)" name="stoneWeight" type="number" min={0} step={0.001} defaultValue="0" />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setActiveReceiveOrder(null)}>Cancel</button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={saving || !stageInfo.isStage6Ready}
                  style={{
                    opacity: stageInfo.isStage6Ready ? 1 : 0.5,
                    cursor: stageInfo.isStage6Ready ? 'pointer' : 'not-allowed',
                  }}
                >
                  {saving ? 'Receiving…' : 'Receive & Generate Barcode Tag'}
                </button>
              </div>
            </form>
          </div>
        )
      })()}

      {/* ========================================================================= */}
      {/* DIRECT ACTION MODAL: ADD JOB CARD                                         */}
      {/* ========================================================================= */}
      {activeJobCardOrder && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.65)', padding: 16 }}>
          <form onSubmit={handleDirectAddJobCard} className="data-table-wrap" style={{ background: 'var(--color-card, #1e293b)', width: '100%', maxWidth: 540, padding: 20, display: 'grid', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Create Job Card for {activeJobCardOrder.orderNumber}</h3>
                <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  Assign operations and planned quantities to qualified artisans.
                </span>
              </div>
              <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 4, background: 'rgba(255,255,255,0.06)', fontFamily: 'monospace' }}>
                {activeJobCardOrder.status}
              </span>
            </div>

            {/* Authoritative Live Production Order Data */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, padding: '10px 12px', background: 'rgba(255,255,255,0.03)', borderRadius: 6, border: '1px solid rgba(255,255,255,0.08)', fontSize: 12 }}>
              <div>
                <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>Order Quantity</span>
                <strong style={{ fontSize: 14 }}>{Number(activeJobCardOrder.quantity || 0)} pcs</strong>
              </div>
              <div>
                <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>Assigned ({selectedJobCardOperation})</span>
                <strong style={{ fontSize: 14, color: activeJobCardTotalAssigned > 0 ? '#38bdf8' : 'inherit' }}>{activeJobCardTotalAssigned} pcs</strong>
              </div>
              <div>
                <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>Remaining ({selectedJobCardOperation})</span>
                <strong style={{ fontSize: 14, color: activeJobCardRemainingQty > 0 ? '#22c55e' : '#ef4444' }}>
                  {activeJobCardRemainingQty} pcs
                </strong>
              </div>
            </div>

            {activeJobCardRemainingQty <= 0 && (
              <div style={{ padding: '8px 12px', borderRadius: 4, background: 'rgba(239, 68, 68, 0.12)', border: '1px solid var(--color-danger, #ef4444)', color: 'var(--color-danger, #ef4444)', fontSize: 12.5, lineHeight: 1.4 }}>
                ⚠️ All production order quantity ({Number(activeJobCardOrder.quantity || 0)} pcs) is already assigned for stage "{selectedJobCardOperation}". Other stages may still have remaining quantity.
              </div>
            )}

            {actionError && (
              <div style={{ padding: '8px 12px', borderRadius: 4, background: 'rgba(239, 68, 68, 0.12)', border: '1px solid var(--color-danger, #ef4444)', color: 'var(--color-danger, #ef4444)', fontSize: 13, lineHeight: 1.4 }}>
                ⚠️ {actionError}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <SelectField
                label="Manufacturing Operation Stage *"
                name="operation"
                value={selectedJobCardOperation}
                onChange={e => handleJobCardOperationChange(e.target.value)}
                options={[
                  { value: 'Casting', label: 'Casting' },
                  { value: 'Filing & Mounting', label: 'Filing & Mounting' },
                  { value: 'Stone Setting', label: 'Stone Setting' },
                  { value: 'Polishing & Finishing', label: 'Polishing & Finishing' },
                  { value: 'Hallmarking & HUID', label: 'Hallmarking & HUID' },
                  { value: 'Quality Inspection', label: 'Quality Inspection' },
                ]}
                required
              />
              <SelectField label="Assigned Karigar / Artisan *" name="employeeId" options={employeeOptions} required />
              <TextField
                label={`Planned Quantity (max ${activeJobCardRemainingQty}) *`}
                name="plannedQuantity"
                type="number"
                min={0.001}
                max={activeJobCardRemainingQty > 0 ? activeJobCardRemainingQty : 0}
                step={1}
                value={activeJobCardPlannedQty}
                onChange={e => setActiveJobCardPlannedQty(Number(e.target.value))}
                required
              />
              <TextField label="Labour Charge (₹)" name="labourRate" type="number" defaultValue="250" />
              <SelectField label="Priority" name="priority" options={['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map(v => ({ value: v, label: v }))} defaultValue="MEDIUM" />
            </div>

            {activeJobCardPlannedQty > activeJobCardRemainingQty && activeJobCardRemainingQty > 0 && (
              <div style={{ fontSize: 12, color: 'var(--color-danger, #ef4444)' }}>
                ⚠️ Planned quantity ({activeJobCardPlannedQty}) exceeds remaining unassigned quantity ({activeJobCardRemainingQty} pcs).
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setActiveJobCardOrder(null)}>Cancel</button>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={saving || activeJobCardRemainingQty <= 0 || activeJobCardPlannedQty <= 0 || activeJobCardPlannedQty > activeJobCardRemainingQty}
              >
                {saving ? 'Creating…' : 'Create & Assign Job Card'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ========================================================================= */}
      {/* CONFIRMATION MODAL: CANCEL PRODUCTION ORDER                               */}
      {/* ========================================================================= */}
      {orderToCancel && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1200, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(3px)', padding: 16 }}>
          <div className="data-table-wrap" style={{ background: 'var(--color-card, #1e293b)', width: '100%', maxWidth: 500, padding: 22, display: 'grid', gap: 16, border: '1px solid rgba(239, 68, 68, 0.4)', borderRadius: 8, boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'rgba(239, 68, 68, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ef4444' }}>
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Cancel Production Order</h3>
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                  Order: <span style={{ fontFamily: 'monospace', fontWeight: 600, color: 'var(--color-foreground)' }}>{orderToCancel.orderNumber}</span> ({orderToCancel.status})
                </div>
              </div>
            </div>

            <div style={{ fontSize: 12, lineHeight: 1.6, color: 'var(--color-muted-foreground)', background: 'rgba(239, 68, 68, 0.08)', padding: 12, borderRadius: 6, border: '1px solid rgba(239, 68, 68, 0.2)' }}>
              <p style={{ margin: 0, fontWeight: 600, color: '#ef4444' }}>Irreversible Action Warning:</p>
              <ul style={{ margin: '6px 0 0 16px', padding: 0 }}>
                <li>Cancelling this order terminates its manufacturing lifecycle permanently.</li>
                <li>All open and pending Job Cards will be automatically cancelled.</li>
                <li>Cancellation will be rejected if any finished jewellery has already been received into inventory.</li>
                <li>Any raw metal issued to Karigars must be fully returned to vault before cancellation can proceed.</li>
              </ul>
            </div>

            <div>
              <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 4 }}>
                Reason for Cancellation (Optional):
              </label>
              <textarea
                value={cancelOrderReason}
                onChange={(e) => setCancelOrderReason(e.target.value)}
                placeholder="e.g. Customer cancelled bespoke design, duplicate order..."
                style={{ width: '100%', minHeight: 64, padding: 8, fontSize: 12, borderRadius: 4, background: 'rgba(0,0,0,0.2)', border: '1px solid var(--color-border)', color: 'inherit' }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, borderTop: '1px solid var(--color-border)', paddingTop: 14 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setOrderToCancel(null)
                  setCancelOrderReason('')
                }}
              >
                Keep Order
              </button>
              <button
                type="button"
                className="btn btn-sm"
                style={{ background: '#ef4444', color: '#fff', border: 'none', fontWeight: 600, padding: '6px 14px' }}
                disabled={saving}
                onClick={async () => {
                  setSaving(true)
                  setActionError('')
                  try {
                    await manufacturingApi.cancelOrder(orderToCancel.id)
                    toast.success(`Production order ${orderToCancel.orderNumber} cancelled`)
                    setOrderToCancel(null)
                    setCancelOrderReason('')
                    await loadData()
                    if (selectedOrderForDossier?.id === orderToCancel.id) {
                      const refreshed = await manufacturingApi.getOrderByIdReal(orderToCancel.id).catch(() => null)
                      if (refreshed) setSelectedOrderForDossier(refreshed)
                    }
                  } catch (err) {
                    const msg = err instanceof Error ? err.message : 'Unable to cancel production order.'
                    setActionError(msg)
                    toast.error(msg)
                  } finally {
                    setSaving(false)
                  }
                }}
              >
                {saving ? 'Cancelling...' : 'Confirm Cancel Order'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* CONFIRMATION MODAL: COMPLETE PRODUCTION ORDER                             */}
      {/* ========================================================================= */}
      {orderToComplete && (() => {
        const activeCards = (orderToComplete.jobCards ?? []).filter(c => !['COMPLETED', 'CANCELLED'].includes(c.status))
        const validOutputs = (orderToComplete.productionOutputs ?? []).filter(o => o.qcStatus !== 'REJECTED')
        const canComplete = activeCards.length === 0 && validOutputs.length > 0

        return (
          <div style={{ position: 'fixed', inset: 0, zIndex: 1200, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(3px)', padding: 16 }}>
            <div className="data-table-wrap" style={{ background: 'var(--color-card, #1e293b)', width: '100%', maxWidth: 540, padding: 22, display: 'grid', gap: 16, border: '1px solid rgba(34, 197, 94, 0.4)', borderRadius: 8, boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'rgba(34, 197, 94, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#22c55e' }}>
                  <CheckCircle2 size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Complete Production Order</h3>
                  <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                    Order: <span style={{ fontFamily: 'monospace', fontWeight: 600, color: 'var(--color-foreground)' }}>{orderToComplete.orderNumber}</span>
                  </div>
                </div>
              </div>

              {/* Pre-flight Validation Checklist */}
              <div style={{ display: 'grid', gap: 8, background: 'rgba(0,0,0,0.15)', padding: 12, borderRadius: 6, border: '1px solid var(--color-border)', fontSize: 12 }}>
                <div style={{ fontWeight: 600, marginBottom: 2 }}>Production Completion Pre-flight Checks:</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: activeCards.length === 0 ? '#22c55e' : '#eab308' }}>
                  {activeCards.length === 0 ? '✓' : '⚠️'}
                  <span>All Job Cards finalized: <strong>{activeCards.length === 0 ? 'All Completed / None Pending' : `${activeCards.length} job card(s) still open`}</strong></span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: validOutputs.length > 0 ? '#22c55e' : '#ef4444' }}>
                  {validOutputs.length > 0 ? '✓' : '✗'}
                  <span>Finished Goods received: <strong>{validOutputs.length > 0 ? `${validOutputs.length} output receipt(s) posted to inventory` : 'None received into inventory yet'}</strong></span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--color-muted-foreground)' }}>
                  <span>ℹ️</span>
                  <span>Total Production Cost: <strong>₹{Number(orderToComplete.totalCost || 0).toLocaleString('en-IN')}</strong></span>
                </div>
              </div>

              {!canComplete && (
                <div style={{ fontSize: 12, color: '#eab308', background: 'rgba(234, 179, 8, 0.1)', padding: 10, borderRadius: 6, border: '1px solid rgba(234, 179, 8, 0.25)' }}>
                  {activeCards.length > 0 && <div>• Please complete or cancel all open job cards before finalizing this order.</div>}
                  {validOutputs.length === 0 && <div>• Please receive finished goods output into inventory before finalizing this order.</div>}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, borderTop: '1px solid var(--color-border)', paddingTop: 14 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setOrderToComplete(null)}
                >
                  Keep In Progress
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ background: '#22c55e', color: '#000', border: 'none', fontWeight: 700, padding: '6px 14px', opacity: canComplete ? 1 : 0.5, cursor: canComplete ? 'pointer' : 'not-allowed' }}
                  disabled={!canComplete || saving}
                  onClick={async () => {
                    setSaving(true)
                    setActionError('')
                    try {
                      await manufacturingApi.completeOrder(orderToComplete.id)
                      toast.success(`Production order ${orderToComplete.orderNumber} completed successfully`)
                      setOrderToComplete(null)
                      await loadData()
                      if (selectedOrderForDossier?.id === orderToComplete.id) {
                        const refreshed = await manufacturingApi.getOrderByIdReal(orderToComplete.id).catch(() => null)
                        if (refreshed) setSelectedOrderForDossier(refreshed)
                      }
                    } catch (err) {
                      const msg = err instanceof Error ? err.message : 'Unable to complete production order.'
                      setActionError(msg)
                      toast.error(msg)
                    } finally {
                      setSaving(false)
                    }
                  }}
                >
                  {saving ? 'Completing...' : 'Confirm Complete Order'}
                </button>
              </div>
            </div>
          </div>
        )
      })()}

      {/* ========================================================================= */}
      {/* JOB CARD DOSSIER MODAL                                                    */}
      {/* ========================================================================= */}
      {selectedJobCardForDossier && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(0, 0, 0, 0.65)',
            backdropFilter: 'blur(3px)',
            padding: 16,
          }}
        >
          <div
            style={{
              background: 'var(--color-card, #1e293b)',
              color: 'var(--color-foreground)',
              borderRadius: 8,
              border: '1px solid var(--color-border)',
              width: '100%',
              maxWidth: 920,
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)',
              overflow: 'hidden',
            }}
          >
            {/* Modal Header */}
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, fontFamily: 'monospace' }}>
                    {selectedJobCardForDossier.jobCardNumber}
                  </h2>
                  <span
                    style={{
                      padding: '3px 8px',
                      borderRadius: 999,
                      fontSize: 11,
                      fontWeight: 600,
                      backgroundColor: ORDER_STATUS_COLORS[selectedJobCardForDossier.status]?.bg ?? 'rgba(148, 163, 184, 0.15)',
                      color: ORDER_STATUS_COLORS[selectedJobCardForDossier.status]?.color ?? '#94a3b8',
                      border: `1px solid ${ORDER_STATUS_COLORS[selectedJobCardForDossier.status]?.border ?? 'rgba(148, 163, 184, 0.3)'}`,
                    }}
                  >
                    {String(selectedJobCardForDossier.status).replaceAll('_', ' ')}
                  </span>
                  <span style={{ fontSize: 12, fontWeight: 600, color: PRIORITY_COLORS[selectedJobCardForDossier.priority]?.color ?? '#f59e0b' }}>
                    {selectedJobCardForDossier.priority} Priority
                  </span>
                  <span style={{ fontSize: 12, padding: '2px 8px', borderRadius: 4, background: 'rgba(255,255,255,0.08)', fontWeight: 600 }}>
                    Stage: {selectedJobCardForDossier.operation}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                  Order: <strong style={{ color: 'var(--color-foreground)' }}>{selectedJobCardForDossier.manufacturingOrder?.orderNumber ?? selectedJobCardForDossier.manufacturingOrderId}</strong>
                  {selectedJobCardForDossier.manufacturingOrder?.product?.name && ` (${selectedJobCardForDossier.manufacturingOrder.product.name})`}
                  {' | '}Created: {new Date(selectedJobCardForDossier.createdAt).toLocaleDateString('en-IN')}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setSelectedJobCardForDossier(null)}
                style={{ padding: 6 }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Top Metric Cards */}
            <div style={{ padding: '16px 20px', background: 'rgba(0,0,0,0.15)', borderBottom: '1px solid var(--color-border)' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
                <DossierMetric label="Planned / Completed Qty" value={`${selectedJobCardForDossier.plannedQuantity} / ${selectedJobCardForDossier.completedQuantity || 0} pcs`} />
                <DossierMetric label="Issued Metal Wt" value={`${Number(selectedJobCardForDossier.issuedWeight || 0).toFixed(3)} g`} />
                <DossierMetric label="Returned Scrap Wt" value={`${Number(selectedJobCardForDossier.returnedWeight || 0).toFixed(3)} g`} />
                <DossierMetric label="Process Loss Wt" value={`${Number(selectedJobCardForDossier.lossWeight || 0).toFixed(3)} g`} />
                <DossierMetric
                  label="Metal with Artisan"
                  value={`${Math.max(0, Number(selectedJobCardForDossier.issuedWeight || 0) - Number(selectedJobCardForDossier.returnedWeight || 0)).toFixed(3)} g`}
                  highlight={Number(selectedJobCardForDossier.issuedWeight || 0) > Number(selectedJobCardForDossier.returnedWeight || 0)}
                />
                <DossierMetric
                  label="Artisan Labour"
                  value={selectedJobCardForDossier.labourRate != null ? `₹${Number(selectedJobCardForDossier.labourRate).toLocaleString('en-IN')}/pc (₹${(Number(selectedJobCardForDossier.completedQuantity || selectedJobCardForDossier.plannedQuantity) * Number(selectedJobCardForDossier.labourRate || 0)).toLocaleString('en-IN')})` : '—'}
                />
              </div>
            </div>

            {/* Scrollable Content Body */}
            <div style={{ padding: 20, overflowY: 'auto', display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 20, minWidth: 0 }}>
              {/* Linked Design Master & CAD Model */}
              {(() => {
                const jc = selectedJobCardForDossier
                const design = (jc as any).design || (jc.manufacturingOrder as any)?.design
                const cadModel = (jc as any).cadModel || (jc.manufacturingOrder as any)?.cadModel
                if (!design && !cadModel) return null

                return (
                  <div style={{ padding: 14, borderRadius: 6, border: '1px solid rgba(168, 85, 247, 0.3)', background: 'rgba(168, 85, 247, 0.06)', display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
                    {design?.mainImage && (
                      <div style={{ width: 64, height: 64, borderRadius: 6, overflow: 'hidden', border: '1px solid var(--color-border)', flexShrink: 0 }}>
                        <img src={design.mainImage} alt={design.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      </div>
                    )}
                    <div style={{ flex: 1, minWidth: 220 }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: '#a855f7', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        Design Catalog Specification
                      </div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 2 }}>
                        {design ? `${design.name} (${design.designNumber})` : 'Design Master'}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
                        {design?.category && <span>Category: <strong>{design.category}</strong></span>}
                        {design?.metal && <span>Metal: <strong>{design.metal} {design.purity || ''}</strong></span>}
                        {design?.expectedGrossWeight && <span>Master Gross: <strong>{design.expectedGrossWeight}g</strong></span>}
                      </div>
                    </div>
                    {cadModel && (
                      <div style={{ padding: '8px 12px', borderRadius: 6, background: 'rgba(6, 182, 212, 0.1)', border: '1px solid rgba(6, 182, 212, 0.3)', textAlign: 'right' }}>
                        <div style={{ fontSize: 10.5, fontWeight: 700, color: '#06b6d4', textTransform: 'uppercase' }}>
                          Approved CAD Model
                        </div>
                        <div style={{ fontSize: 12.5, fontWeight: 600, fontFamily: 'monospace', color: 'var(--color-foreground)', marginTop: 2 }}>
                          {cadModel.cadNumber} (v{cadModel.version})
                        </div>
                        <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                          Status: <strong style={{ color: '#22c55e' }}>{cadModel.status || 'APPROVED'}</strong>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })()}
              {/* Karigar & Order Summary */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
                <div style={{ padding: 14, borderRadius: 6, border: '1px solid var(--color-border)', background: 'rgba(0,0,0,0.1)' }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-primary, #f59e0b)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Hammer size={14} /> Assigned Artisan / Karigar
                  </div>
                  {selectedJobCardForDossier.employee ? (
                    <div style={{ fontSize: 13, lineHeight: 1.6 }}>
                      <div><strong>Name:</strong> {selectedJobCardForDossier.employee.name ?? `${selectedJobCardForDossier.employee.firstName ?? ''} ${selectedJobCardForDossier.employee.lastName ?? ''}`.trim()}</div>
                      <div><strong>Artisan Code:</strong> <span style={{ fontFamily: 'monospace' }}>{selectedJobCardForDossier.employee.employeeCode ?? selectedJobCardForDossier.employee.id}</span></div>
                      {selectedJobCardForDossier.department && <div><strong>Department:</strong> {selectedJobCardForDossier.department.name}</div>}
                    </div>
                  ) : (selectedJobCardForDossier as any).karigar ? (
                    <div style={{ fontSize: 13, lineHeight: 1.6 }}>
                      <div><strong>Name:</strong> {(selectedJobCardForDossier as any).karigar.name}</div>
                      <div><strong>Artisan Code:</strong> <span style={{ fontFamily: 'monospace' }}>{(selectedJobCardForDossier as any).karigar.code ?? (selectedJobCardForDossier as any).karigar.id}</span></div>
                      {(selectedJobCardForDossier as any).karigar.specialization && <div><strong>Specialization:</strong> {(selectedJobCardForDossier as any).karigar.specialization}</div>}
                    </div>
                  ) : (
                    <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                      No artisan assigned yet. Click "Reassign" on the table to assign a Karigar.
                    </div>
                  )}
                </div>

                <div style={{ padding: 14, borderRadius: 6, border: '1px solid var(--color-border)', background: 'rgba(0,0,0,0.1)' }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-primary, #f59e0b)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Scale size={14} /> Metal Reconciliation Status
                  </div>
                  {(() => {
                    const issued = Number(selectedJobCardForDossier.issuedWeight || 0)
                    const returned = Number(selectedJobCardForDossier.returnedWeight || 0)
                    const loss = Number(selectedJobCardForDossier.lossWeight || 0)
                    const balance = issued - returned - loss
                    const isBalanced = issued > 0 && Math.abs(balance) <= 0.001

                    if (issued === 0) {
                      return (
                        <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', lineHeight: 1.5 }}>
                          No raw metal has been issued to this job card yet. Vault issue will allocate metal directly to this artisan.
                        </div>
                      )
                    }

                    return (
                      <div style={{ fontSize: 12, lineHeight: 1.6 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>Total Issued:</span> <strong>{issued.toFixed(3)} g</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>Scrap Returned:</span> <strong>{returned.toFixed(3)} g</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>Process Loss:</span> <strong>{loss.toFixed(3)} g</strong>
                        </div>
                        <div style={{ borderTop: '1px solid var(--color-border)', marginTop: 4, paddingTop: 4, display: 'flex', justifyContent: 'space-between' }}>
                          <span>Net Discrepancy:</span>
                          <strong style={{ color: isBalanced ? '#22c55e' : '#eab308' }}>
                            {isBalanced ? '0.000 g (Balanced)' : `${balance.toFixed(3)} g (Pending Settlement)`}
                          </strong>
                        </div>
                      </div>
                    )
                  })()}
                </div>
              </div>

              {/* Scaled BOM Material Requirements */}
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8, minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h4 style={{ margin: 0, fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Layers size={14} /> Scaled Bill of Materials (BOM) Requirements
                  </h4>
                  <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                    Scaled for {selectedJobCardForDossier.plannedQuantity} pcs
                  </span>
                </div>
                {Array.isArray(selectedJobCardForDossier.scaledMaterials) && selectedJobCardForDossier.scaledMaterials.length > 0 ? (
                  <StickyTableContainer
                    maxHeight="280px"
                    stickyMode="auto"
                    scrollbarLabel="Job Card Scaled BOM horizontal scrollbar"
                    hideNativeScrollbar
                    style={{ border: '1px solid var(--color-border)', borderRadius: 6, background: 'transparent' }}
                  >
                    <table style={{ width: 'max-content', minWidth: '100%', fontSize: 12, borderCollapse: 'separate', borderSpacing: 0, textAlign: 'left' }}>
                      <thead>
                        <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
                          <th style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>Material Type</th>
                          <th style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>Specification / Purity</th>
                          <th style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>Standard BOM Wt</th>
                          <th style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>Scaled Required Wt</th>
                          <th style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>Scaled Qty</th>
                          <th style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>Unit</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedJobCardForDossier.scaledMaterials.map((mat: any, idx: number) => (
                          <tr key={idx}>
                            <td style={{ padding: '8px 12px', fontWeight: 600, borderBottom: '1px solid var(--color-border)', whiteSpace: 'nowrap' }}>{mat.itemType}</td>
                            <td style={{ padding: '8px 12px', borderBottom: '1px solid var(--color-border)', whiteSpace: 'nowrap' }}>{mat.metalType ?? ''} {mat.purity ?? mat.description ?? '—'}</td>
                            <td style={{ padding: '8px 12px', borderBottom: '1px solid var(--color-border)', whiteSpace: 'nowrap' }}>{Number(mat.expectedWeight).toFixed(3)}</td>
                            <td style={{ padding: '8px 12px', fontWeight: 700, color: 'var(--color-primary, #f59e0b)', borderBottom: '1px solid var(--color-border)', whiteSpace: 'nowrap' }}>
                              {Number(mat.scaledExpectedWeight).toFixed(3)}
                            </td>
                            <td style={{ padding: '8px 12px', borderBottom: '1px solid var(--color-border)', whiteSpace: 'nowrap' }}>{mat.scaledQuantity}</td>
                            <td style={{ padding: '8px 12px', borderBottom: '1px solid var(--color-border)', whiteSpace: 'nowrap' }}>{mat.unit}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </StickyTableContainer>
                ) : (
                  <div style={{ padding: 14, borderRadius: 6, border: '1px dashed var(--color-border)', fontSize: 12, color: 'var(--color-muted-foreground)', textAlign: 'center' }}>
                    BOM items not configured for this order. Custom material specifications apply.
                  </div>
                )}
              </div>

              {/* Material Movements (Vault Issues & Returns) */}
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8, minWidth: 0 }}>
                <h4 style={{ margin: 0, fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Coins size={14} /> Material Transactions (Issues & Returns)
                </h4>
                {Array.isArray(selectedJobCardForDossier.transactions) && selectedJobCardForDossier.transactions.length > 0 ? (
                  <StickyTableContainer
                    maxHeight="280px"
                    stickyMode="auto"
                    scrollbarLabel="Job Card Material Transactions horizontal scrollbar"
                    hideNativeScrollbar
                    style={{ border: '1px solid var(--color-border)', borderRadius: 6, background: 'transparent' }}
                  >
                    <table style={{ width: 'max-content', minWidth: '100%', fontSize: 12, borderCollapse: 'separate', borderSpacing: 0, textAlign: 'left' }}>
                      <thead>
                        <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
                          <th style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>Date</th>
                          <th style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>Transaction</th>
                          <th style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>Vault / Warehouse</th>
                          <th style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>Gross Weight</th>
                          <th style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>Net Weight</th>
                          <th style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>Fine Weight</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedJobCardForDossier.transactions.map((tx: any) => (
                          <tr key={tx.id}>
                            <td style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>{new Date(tx.createdAt).toLocaleDateString('en-IN')}</td>
                            <td style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>
                              <span style={{
                                padding: '2px 6px',
                                borderRadius: 4,
                                fontSize: 10,
                                fontWeight: 700,
                                background: tx.transactionType === 'PRODUCTION_ISSUE' ? 'rgba(59, 130, 246, 0.15)' : 'rgba(34, 197, 94, 0.15)',
                                color: tx.transactionType === 'PRODUCTION_ISSUE' ? '#60a5fa' : '#22c55e',
                              }}>
                                {tx.transactionType === 'PRODUCTION_ISSUE' ? 'METAL ISSUE' : 'SCRAP RETURN'}
                              </span>
                            </td>
                            <td style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>{tx.warehouse?.name ?? 'Main Showroom Vault'}</td>
                            <td style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>{Number(tx.grossWeight).toFixed(3)} g</td>
                            <td style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>{Number(tx.netWeight).toFixed(3)} g</td>
                            <td style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>{tx.fineWeight != null ? `${Number(tx.fineWeight).toFixed(3)} g` : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </StickyTableContainer>
                ) : (
                  <div style={{ padding: 14, borderRadius: 6, border: '1px dashed var(--color-border)', fontSize: 12, color: 'var(--color-muted-foreground)', textAlign: 'center' }}>
                    No material issues or scrap returns recorded directly for this job card yet.
                  </div>
                )}
              </div>

              {/* Finished Goods Outputs */}
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 8, minWidth: 0 }}>
                <h4 style={{ margin: 0, fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Sparkles size={14} /> Finished Goods Received
                </h4>
                {Array.isArray(selectedJobCardForDossier.productionOutputs) && selectedJobCardForDossier.productionOutputs.length > 0 ? (
                  <StickyTableContainer
                    maxHeight="280px"
                    stickyMode="auto"
                    scrollbarLabel="Job Card Finished Goods horizontal scrollbar"
                    hideNativeScrollbar
                    style={{ border: '1px solid var(--color-border)', borderRadius: 6, background: 'transparent' }}
                  >
                    <table style={{ width: 'max-content', minWidth: '100%', fontSize: 12, borderCollapse: 'separate', borderSpacing: 0, textAlign: 'left' }}>
                      <thead>
                        <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
                          <th style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>Barcode</th>
                          <th style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>Output Number</th>
                          <th style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>Quantity</th>
                          <th style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>Gross Weight</th>
                          <th style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>Net Weight</th>
                          <th style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>QC Status</th>
                          <th style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedJobCardForDossier.productionOutputs.map((out: any) => (
                          <tr key={out.id}>
                            <td style={{ padding: '8px 12px', fontFamily: 'monospace', fontWeight: 700, color: 'var(--color-primary, #f59e0b)', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>
                              {out.barcode ?? '—'}
                            </td>
                            <td style={{ padding: '8px 12px', fontFamily: 'monospace', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>{out.outputNumber}</td>
                            <td style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>{out.quantity} {out.unit ?? 'PIECE'}</td>
                            <td style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>{Number(out.grossWeight).toFixed(3)} g</td>
                            <td style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>{Number(out.netWeight).toFixed(3)} g</td>
                            <td style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>
                              <span style={{
                                padding: '2px 6px',
                                borderRadius: 4,
                                fontSize: 10,
                                fontWeight: 700,
                                background: out.qcStatus === 'APPROVED' ? 'rgba(34, 197, 94, 0.15)' : 'rgba(234, 179, 8, 0.15)',
                                color: out.qcStatus === 'APPROVED' ? '#22c55e' : '#eab308',
                              }}>
                                {out.qcStatus}
                              </span>
                            </td>
                            <td style={{ padding: '8px 12px', whiteSpace: 'nowrap', borderBottom: '1px solid var(--color-border)' }}>
                              {out.barcode && (
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  style={{ padding: '3px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                  onClick={() => setPrintTagTarget({
                                    barcode: out.barcode,
                                    productName: selectedJobCardForDossier.manufacturingOrder?.product?.name ?? 'Finished Jewellery',
                                    grossWeight: Number(out.grossWeight),
                                    netWeight: Number(out.netWeight),
                                    purity: '22K (916)',
                                    sku: selectedJobCardForDossier.manufacturingOrder?.product?.sku ?? 'JWL-ITEM',
                                  })}
                                >
                                  <Tag size={11} /> Print Tag
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </StickyTableContainer>
                ) : (
                  <div style={{ padding: 14, borderRadius: 6, border: '1px dashed var(--color-border)', fontSize: 12, color: 'var(--color-muted-foreground)', textAlign: 'center' }}>
                    No finished goods received into inventory for this job card yet.
                  </div>
                )}
              </div>

              {/* Assignment Audit History */}
              <div style={{ display: 'grid', gap: 8 }}>
                <h4 style={{ margin: 0, fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <History size={14} /> Assignment History & Notes
                </h4>
                <div style={{ padding: 12, borderRadius: 6, border: '1px solid var(--color-border)', background: 'rgba(0,0,0,0.1)', fontSize: 12, display: 'grid', gap: 6 }}>
                  {selectedJobCardForDossier.notes ? (
                    selectedJobCardForDossier.notes.split('|').map((entry, idx) => (
                      <div key={idx} style={{ padding: '4px 0', borderBottom: idx < selectedJobCardForDossier.notes!.split('|').length - 1 ? '1px solid rgba(255,255,255,0.05)' : 'none', fontFamily: entry.includes('[Reassigned') ? 'monospace' : 'inherit' }}>
                        {entry.trim()}
                      </div>
                    ))
                  ) : (
                    <span style={{ color: 'var(--color-muted-foreground)' }}>No special assignment notes or reassignments recorded.</span>
                  )}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div style={{ padding: '12px 20px', borderTop: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(0,0,0,0.1)' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                {['PENDING', 'ASSIGNED'].includes(selectedJobCardForDossier.status) && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={!selectedJobCardForDossier.employeeId && !(selectedJobCardForDossier as any).karigarId && !selectedJobCardForDossier.employee && !(selectedJobCardForDossier as any).karigar}
                    title={(!selectedJobCardForDossier.employeeId && !(selectedJobCardForDossier as any).karigarId && !selectedJobCardForDossier.employee && !(selectedJobCardForDossier as any).karigar) ? 'Assign an artisan before starting' : 'Start bench work'}
                    onClick={async () => {
                      await startJobCard(selectedJobCardForDossier)
                      const refreshed = await manufacturingApi.getJobCardByIdReal(selectedJobCardForDossier.id).catch(() => null)
                      if (refreshed) setSelectedJobCardForDossier(refreshed)
                    }}
                  >
                    Start Bench Work
                  </button>
                )}
                {selectedJobCardForDossier.status === 'IN_PROGRESS' && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setCompletingJobCard(selectedJobCardForDossier)}
                  >
                    Complete Job Card
                  </button>
                )}
                {!['COMPLETED', 'CANCELLED'].includes(selectedJobCardForDossier.status) && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setReassigningJobCard(selectedJobCardForDossier)}
                  >
                    Reassign Artisan
                  </button>
                )}
                {!['COMPLETED', 'CANCELLED'].includes(selectedJobCardForDossier.status) && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ color: '#ef4444' }}
                    onClick={() => void handleCancelJobCard(selectedJobCardForDossier)}
                  >
                    Cancel Job Card
                  </button>
                )}
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setSelectedJobCardForDossier(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PHASE 9: PRINT JEWELLERY TAG MODAL INTEGRATION                            */}
      {/* ========================================================================= */}
      {printTagTarget && (
        <PrintTagModal
          preloadedTag={{
            barcode: printTagTarget.barcode,
            productName: printTagTarget.productName,
            sku: printTagTarget.sku,
            purity: printTagTarget.purity,
            grossWeight: printTagTarget.grossWeight,
            netWeight: printTagTarget.netWeight,
          }}
          onClose={() => setPrintTagTarget(null)}
        />
      )}
      {/* Media Lightbox Preview Modal */}
      {activeMediaPreview && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 99999,
            background: 'rgba(0, 0, 0, 0.85)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveMediaPreview(null)
          }}
        >
          <div
            style={{
              position: 'relative',
              maxWidth: '90vw',
              maxHeight: '90vh',
              background: '#0f172a',
              border: '1px solid var(--color-border)',
              borderRadius: 12,
              padding: 16,
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7)',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: '#fff' }}>
                {activeMediaPreview.name}
              </span>
              <button
                type="button"
                onClick={() => setActiveMediaPreview(null)}
                style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer', padding: 4 }}
              >
                <X size={20} />
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
              {activeMediaPreview.type === 'VIDEO' ? (
                <video
                  src={activeMediaPreview.url}
                  controls
                  autoPlay
                  style={{ maxWidth: '85vw', maxHeight: '75vh', borderRadius: 8 }}
                />
              ) : (
                <img
                  src={activeMediaPreview.url}
                  alt={activeMediaPreview.name}
                  style={{ maxWidth: '85vw', maxHeight: '75vh', objectFit: 'contain', borderRadius: 8 }}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  )
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <section className="data-table-wrap" style={{ padding: 16 }}>
      <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>{label}</div>
      <div style={{ marginTop: 8, fontWeight: 700, fontSize: 22, color: 'var(--color-foreground)' }}>{value}</div>
    </section>
  )
}

function RibbonCard({ label, count, active, onClick, color }: {
  label: string
  count: number
  active: boolean
  onClick: () => void
  color: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        textAlign: 'left',
        padding: '10px 14px',
        borderRadius: 6,
        border: active ? `2px solid ${color}` : '1px solid var(--color-border)',
        background: active ? 'hsl(var(--muted))' : 'var(--color-card, #1e293b)',
        cursor: 'pointer',
        transition: 'all 0.15s ease',
      }}
    >
      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4, color }}>{count}</div>
    </button>
  )
}

function DossierMetric({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div
      style={{
        padding: 12,
        borderRadius: 6,
        border: '1px solid var(--color-border)',
        background: highlight ? 'rgba(234, 179, 8, 0.1)' : 'rgba(0,0,0,0.1)',
      }}
    >
      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{label}</div>
      <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4, color: highlight ? '#eab308' : 'var(--color-foreground)' }}>{value}</div>
    </div>
  )
}
