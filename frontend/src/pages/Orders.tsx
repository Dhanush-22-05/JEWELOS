import { useState, useMemo, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  LayoutGrid, List, Plus, Search, Calendar, User, Image as ImageIcon,
  X, Save, Trash2, Upload, Factory, Cog, CheckCircle2, AlertCircle,
  ArrowUpRight, Layers, FileText, ExternalLink, RefreshCw,
  Sparkles, Phone, MapPin, Check, Eye
} from 'lucide-react'
import { toast } from 'sonner'
import {
  useSalesOrders,
  useSalesOrderManufacturingSummary,
  useGenerateBomFromSalesOrderItem,
  salesApi,
  type SalesOrderItemManufacturingTracking,
  type SalesOrderManufacturingSummary,
} from '@/api/salesApi'
import {
  useCustomers,
  customerApi,
  formatCustomerName,
  type Customer,
} from '@/api/customerApi'
import {
  useDesigns,
  designApi,
  type Design,
} from '@/api/designApi'

export type OrderStatus = 'QUOTATION' | 'ORDERED' | 'ADVANCE' | 'MANUFACTURING' | 'READY' | 'DELIVERED' | 'CLOSED'

export type ProductType = 'Gold' | 'Silver' | 'Platinum' | 'Diamond' | 'Other'

export interface Order {
  id: string
  orderNo: string
  customer: string
  productType: string
  item: string
  expectedWeight: string
  expectedPrice: number
  advance: number
  balance: number
  orderDate: string
  deliveryDate: string
  status: OrderStatus
  mfgStatus: string
  linkedMoNumbers?: string[]
  notes?: string
  images: string[]
  designId?: string
  designCode?: string
  designName?: string
  cadModelId?: string
  cadVersion?: string
  size?: string
  customization?: string
}

export function getManufacturingStatusDetails(orderOrStatus: {
  status?: string
  mfgStatus?: string
  linkedMoNumbers?: string[]
} | string): {
  label: 'Not Started' | 'Production Planned' | 'In Progress' | 'Partially Completed' | 'Completed' | 'QC Pending' | 'Ready for Delivery' | 'Delivered'
  color: string
  bg: string
  border: string
} {
  const isStr = typeof orderOrStatus === 'string'
  const order = isStr ? { status: orderOrStatus, mfgStatus: orderOrStatus } : orderOrStatus
  const rawStatus = (order.mfgStatus || order.status || '').toUpperCase()

  if (rawStatus === 'DELIVERED' || order.status === 'DELIVERED') {
    return { label: 'Delivered', color: '#10b981', bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.3)' }
  }
  if (rawStatus === 'READY' || rawStatus === 'READY_FOR_DELIVERY') {
    return { label: 'Ready for Delivery', color: '#06b6d4', bg: 'rgba(6, 182, 212, 0.12)', border: 'rgba(6, 182, 212, 0.3)' }
  }
  if (rawStatus === 'QC_PENDING' || rawStatus === 'QC' || rawStatus.includes('QC')) {
    return { label: 'QC Pending', color: '#8b5cf6', bg: 'rgba(139, 92, 246, 0.12)', border: 'rgba(139, 92, 246, 0.3)' }
  }
  if (rawStatus === 'MANUFACTURED' || rawStatus === 'COMPLETED') {
    return { label: 'Completed', color: '#22c55e', bg: 'rgba(34, 197, 94, 0.12)', border: 'rgba(34, 197, 94, 0.3)' }
  }
  if (rawStatus === 'PARTIALLY_MANUFACTURED' || rawStatus === 'PARTIALLY_COMPLETED') {
    return { label: 'Partially Completed', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.3)' }
  }
  if (
    rawStatus === 'IN_PRODUCTION' ||
    rawStatus === 'MANUFACTURING' ||
    rawStatus.includes('POLISH') ||
    rawStatus.includes('CAST') ||
    rawStatus.includes('SET')
  ) {
    return { label: 'In Progress', color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.12)', border: 'rgba(59, 130, 246, 0.3)' }
  }
  if (
    rawStatus === 'PARTIALLY_IN_PRODUCTION' ||
    rawStatus === 'PRODUCTION_PLANNED' ||
    rawStatus === 'PLANNED' ||
    (order.linkedMoNumbers && order.linkedMoNumbers.length > 0)
  ) {
    return { label: 'Production Planned', color: '#a855f7', bg: 'rgba(168, 85, 247, 0.12)', border: 'rgba(168, 85, 247, 0.3)' }
  }
  return { label: 'Not Started', color: '#6b7280', bg: 'rgba(107, 114, 128, 0.12)', border: 'rgba(107, 114, 128, 0.3)' }
}

const ORDERS_STORAGE_KEY = 'jewelos_custom_orders_v1'
const DELETED_ORDERS_STORAGE_KEY = 'jewelos_deleted_orders_v1'
const ORDERS_VIEW_STORAGE_KEY = 'jewelos_orders_view_mode'
const EMPTY_SALES_ORDERS: any[] = []

export function getDeletedOrderIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DELETED_ORDERS_STORAGE_KEY)
    if (raw) {
      const arr = JSON.parse(raw)
      if (Array.isArray(arr)) return new Set(arr)
    }
  } catch {
    // Ignore parse errors
  }
  return new Set()
}

export function saveDeletedOrderIds(ids: Set<string>) {
  try {
    localStorage.setItem(DELETED_ORDERS_STORAGE_KEY, JSON.stringify(Array.from(ids)))
  } catch {
    // Ignore storage errors
  }
}

export const MOCK_ORDERS: Order[] = [
  {
    id: 'O1',
    orderNo: 'ORD-1001',
    customer: 'Arun Kumar',
    productType: 'Gold',
    item: 'Bridal Necklace Set',
    expectedWeight: '120.000g',
    expectedPrice: 850000,
    advance: 200000,
    balance: 650000,
    orderDate: '2026-08-10',
    deliveryDate: '2026-09-15',
    status: 'MANUFACTURING',
    mfgStatus: 'IN_PRODUCTION',
    linkedMoNumbers: ['MO-1001'],
    images: ['https://placehold.co/100x100/e2e8f0/64748b?text=Necklace'],
  },
  {
    id: 'O2',
    orderNo: 'ORD-1002',
    customer: 'Priya Mehta',
    productType: 'Diamond',
    item: 'Diamond Solitaire Ring',
    expectedWeight: '5.500g',
    expectedPrice: 125000,
    advance: 125000,
    balance: 0,
    orderDate: '2026-08-05',
    deliveryDate: '2026-08-20',
    status: 'READY',
    mfgStatus: 'READY_FOR_DELIVERY',
    linkedMoNumbers: ['MO-1002'],
    images: [],
  },
  {
    id: 'O3',
    orderNo: 'ORD-1003',
    customer: 'Sunita Verma',
    productType: 'Silver',
    item: 'Custom Silver Bangles',
    expectedWeight: '45.000g',
    expectedPrice: 32000,
    advance: 10000,
    balance: 22000,
    orderDate: '2026-08-12',
    deliveryDate: '2026-08-25',
    status: 'ADVANCE',
    mfgStatus: 'PRODUCTION_PLANNED',
    linkedMoNumbers: [],
    images: [],
  },
  {
    id: 'O4',
    orderNo: 'ORD-1004',
    customer: 'Ramesh Iyer',
    productType: 'Gold',
    item: 'Mens Chain 22K',
    expectedWeight: '30.000g',
    expectedPrice: 215000,
    advance: 0,
    balance: 215000,
    orderDate: '2026-08-15',
    deliveryDate: '2026-08-30',
    status: 'QUOTATION',
    mfgStatus: 'NOT_STARTED',
    linkedMoNumbers: [],
    images: [],
  },
]

export const STATUSES: { id: OrderStatus; label: string; color: string }[] = [
  { id: 'QUOTATION', label: 'Quotation', color: 'var(--color-muted-foreground)' },
  { id: 'ORDERED', label: 'Ordered', color: 'var(--color-foreground)' },
  { id: 'ADVANCE', label: 'Advance Paid', color: 'hsl(var(--primary))' },
  { id: 'MANUFACTURING', label: 'Manufacturing', color: 'hsl(280, 65%, 55%)' },
  { id: 'READY', label: 'Ready', color: 'hsl(142, 65%, 45%)' },
  { id: 'DELIVERED', label: 'Delivered', color: 'var(--color-foreground)' },
  { id: 'CLOSED', label: 'Closed', color: 'var(--color-muted-foreground)' },
]

export const PRODUCT_TYPES: ProductType[] = ['Gold', 'Silver', 'Platinum', 'Diamond', 'Other']

export interface PurityOption {
  value: string
  label: string
}

export const METAL_PURITY_OPTIONS: Record<string, PurityOption[]> = {
  Gold: [
    { value: '24K', label: '24K (999)' },
    { value: '22K', label: '22K (916)' },
    { value: '20K', label: '20K (833)' },
    { value: '18K', label: '18K (750)' },
    { value: '14K', label: '14K (585)' },
    { value: '9K', label: '9K (375)' },
  ],
  Silver: [
    { value: '999', label: '999 (Fine Silver)' },
    { value: '925', label: '925 (Sterling Silver)' },
    { value: '900', label: '900 (Coin Silver)' },
    { value: '800', label: '800 (Silver)' },
  ],
  Platinum: [
    { value: '950', label: '950 (Platinum 95%)' },
    { value: '900', label: '900 (Platinum 90%)' },
    { value: '850', label: '850 (Platinum 85%)' },
  ],
  Diamond: [
    { value: '18K', label: '18K (750 Gold Setting)' },
    { value: '14K', label: '14K (585 Gold Setting)' },
    { value: '950', label: '950 (Platinum Setting)' },
    { value: '22K', label: '22K (916 Gold Setting)' },
  ],
  Other: [
    { value: 'Standard', label: 'Standard' },
    { value: '22K', label: '22K (916)' },
    { value: '18K', label: '18K (750)' },
    { value: '925', label: '925 Silver' },
    { value: 'N/A', label: 'N/A' },
  ],
}

export function getDefaultPurityForProductType(productType: string): string {
  const norm = (productType || '').trim().toLowerCase()
  if (norm === 'gold') return '22K'
  if (norm === 'silver') return '925'
  if (norm === 'platinum') return '950'
  if (norm === 'diamond') return '18K'
  return 'Standard'
}

export const fmt = (n: number) => '₹' + (n || 0).toLocaleString('en-IN')

export const formatDate = (dateStr?: string) => {
  if (!dateStr) return 'N/A'
  try {
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return dateStr
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
  } catch {
    return dateStr
  }
}

export function getProductTypeBadgeStyle(type: string): React.CSSProperties {
  switch ((type || '').toLowerCase()) {
    case 'gold':
      return {
        color: 'hsl(var(--primary))',
        background: 'color-mix(in srgb, hsl(var(--primary)) 14%, transparent)',
        border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)',
      }
    case 'silver':
      return {
        color: 'var(--color-muted-foreground)',
        background: 'hsl(var(--muted))',
        border: '1px solid var(--color-border)',
      }
    case 'platinum':
      return {
        color: 'hsl(190, 80%, 40%)',
        background: 'color-mix(in srgb, hsl(190, 80%, 45%) 14%, transparent)',
        border: '1px solid color-mix(in srgb, hsl(190, 80%, 45%) 30%, transparent)',
      }
    case 'diamond':
      return {
        color: 'hsl(270, 70%, 55%)',
        background: 'color-mix(in srgb, hsl(270, 70%, 55%) 14%, transparent)',
        border: '1px solid color-mix(in srgb, hsl(270, 70%, 55%) 30%, transparent)',
      }
    default:
      return {
        color: 'var(--color-muted-foreground)',
        background: 'hsl(var(--muted))',
        border: '1px solid var(--color-border)',
      }
  }
}

function loadInitialOrders(): Order[] {
  const deletedIds = getDeletedOrderIds()
  try {
    const stored = localStorage.getItem(ORDERS_STORAGE_KEY)
    if (stored !== null) {
      const parsed = JSON.parse(stored)
      if (Array.isArray(parsed)) {
        return parsed.filter(o => !deletedIds.has(o.id) && !deletedIds.has(o.orderNo))
      }
    }
  } catch {
    // Ignore storage parse errors
  }
  return MOCK_ORDERS.filter(o => !deletedIds.has(o.id) && !deletedIds.has(o.orderNo))
}

export function Orders() {
  const [view, setView] = useState<'KANBAN' | 'TABLE'>(() => {
    try {
      const saved = localStorage.getItem(ORDERS_VIEW_STORAGE_KEY)
      if (saved === 'KANBAN' || saved === 'TABLE') return saved
    } catch {
      // Ignore storage errors
    }
    return 'TABLE'
  })
  const [query, setQuery] = useState('')
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)
  const [orders, setOrders] = useState<Order[]>(loadInitialOrders)
  const [showNewOrder, setShowNewOrder] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Order | null>(null)

  const handleViewChange = (newView: 'KANBAN' | 'TABLE') => {
    setView(newView)
    try {
      localStorage.setItem(ORDERS_VIEW_STORAGE_KEY, newView)
    } catch {
      // Ignore storage errors
    }
  }

  const { data: remoteSalesOrders = EMPTY_SALES_ORDERS, refetch: refetchSalesOrders } = useSalesOrders()

  // Integrate live backend sales orders with local orders
  useEffect(() => {
    if (!remoteSalesOrders || remoteSalesOrders.length === 0) return
    const deletedIds = getDeletedOrderIds()
    setOrders(prev => {
      const remoteMapped: Order[] = (remoteSalesOrders || [])
        .filter(so => !deletedIds.has(so.id) && !deletedIds.has(so.orderNumber))
        .map(so => {
          const firstItem = so.items && so.items[0]
          const customerName = so.customer
            ? `${so.customer.firstName} ${so.customer.lastName || ''}`.trim()
            : 'Walk-in Customer'

          let mappedStatus: OrderStatus = 'ORDERED'
          if (['IN_PRODUCTION', 'PARTIALLY_IN_PRODUCTION'].includes(so.status)) {
            mappedStatus = 'MANUFACTURING'
          } else if (['MANUFACTURED', 'PARTIALLY_MANUFACTURED'].includes(so.status)) {
            mappedStatus = 'READY'
          } else if (so.status === 'DELIVERED') {
            mappedStatus = 'DELIVERED'
          } else if (so.status === 'CONFIRMED') {
            mappedStatus = so.advanceAmount > 0 ? 'ADVANCE' : 'ORDERED'
          } else if (so.status === 'DRAFT') {
            mappedStatus = 'QUOTATION'
          }

          const existingLocal = prev.find(p => p.id === so.id || p.orderNo === so.orderNumber)
          const remoteMoNumbers = (so.manufacturingOrders || []).map(mo => mo.orderNumber).filter(Boolean)
          const linkedMoNumbers = remoteMoNumbers.length > 0 ? remoteMoNumbers : (existingLocal?.linkedMoNumbers || [])

          return {
            id: so.id,
            orderNo: so.orderNumber,
            customer: customerName,
            productType: firstItem?.product?.productType || existingLocal?.productType || 'Gold',
            item: firstItem?.description || (so.items && so.items.length > 1 ? `${so.items.length} Jewellery Items` : existingLocal?.item || 'Custom Jewellery'),
            expectedWeight: firstItem ? `${firstItem.grossWeight || 0}g` : existingLocal?.expectedWeight || '10.0g',
            expectedPrice: Number(so.totalAmount || 0),
            advance: Number(so.advanceAmount || 0),
            balance: Number(so.balanceAmount || 0),
            orderDate: so.orderDate ? so.orderDate.substring(0, 10) : existingLocal?.orderDate || new Date().toISOString().substring(0, 10),
            deliveryDate: so.expectedDeliveryDate ? so.expectedDeliveryDate.substring(0, 10) : existingLocal?.deliveryDate || new Date().toISOString().substring(0, 10),
            status: mappedStatus,
            mfgStatus: so.status,
            linkedMoNumbers,
            notes: so.notes ?? existingLocal?.notes,
            images: (existingLocal?.images && existingLocal.images.length > 0) ? existingLocal.images : (firstItem?.design?.mainImage ? [firstItem.design.mainImage] : []),
            designId: firstItem?.designId || firstItem?.design?.id || existingLocal?.designId,
            designCode: firstItem?.design?.designNumber || existingLocal?.designCode,
            designName: firstItem?.design?.name || existingLocal?.designName,
            cadModelId: firstItem?.cadModelId || firstItem?.cadModel?.id || existingLocal?.cadModelId,
            cadVersion: firstItem?.cadModel?.version || firstItem?.design?.cadModels?.[0]?.version || existingLocal?.cadVersion,
            size: firstItem?.size || existingLocal?.size,
            customization: firstItem?.customization || existingLocal?.customization,
          }
        })

      const allRemoteIds = new Set((remoteSalesOrders || []).map(so => so.id))
      const allRemoteNumbers = new Set((remoteSalesOrders || []).map(so => so.orderNumber))

      const remainingLocal = prev.filter(
        p => !allRemoteIds.has(p.id) && !allRemoteNumbers.has(p.orderNo) && !deletedIds.has(p.id) && !deletedIds.has(p.orderNo)
      )

      return [...remoteMapped, ...remainingLocal]
    })
  }, [remoteSalesOrders])

  // Persist orders to local storage
  useEffect(() => {
    try {
      localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders))
    } catch {
      // Ignore storage errors
    }
  }, [orders])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return orders
    return orders.filter(o =>
      o.orderNo.toLowerCase().includes(q) ||
      o.customer.toLowerCase().includes(q) ||
      o.item.toLowerCase().includes(q) ||
      (o.productType && o.productType.toLowerCase().includes(q))
    )
  }, [orders, query])

  const handleAddOrder = (order: Order) => {
    setOrders(prev => [order, ...prev])
    setShowNewOrder(false)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>Custom Orders</h1>
          <p style={{ fontSize: 13, color: 'var(--color-muted-foreground)', margin: '4px 0 0' }}>
            {filtered.length} order{filtered.length !== 1 ? 's' : ''}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 16 }}>
          <div style={{ position: 'relative', width: 280 }}>
            <Search
              size={14}
              style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }}
            />
            <input
              type="text"
              placeholder="Search by order, customer, product type..."
              value={query}
              onChange={e => setQuery(e.target.value)}
              data-testid="search-orders-input"
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '8px 10px 8px 32px',
                fontSize: 13,
                border: '1px solid var(--color-border)',
                borderRadius: 6,
                outline: 'none',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
              }}
            />
          </div>

          <div style={{ display: 'flex', background: 'hsl(var(--muted))', borderRadius: 6, padding: 3 }}>
            <button
              onClick={() => handleViewChange('KANBAN')}
              data-testid="view-kanban-btn"
              title="Kanban Board"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 32,
                height: 28,
                borderRadius: 4,
                border: 'none',
                background: view === 'KANBAN' ? 'hsl(var(--card))' : 'transparent',
                boxShadow: view === 'KANBAN' ? '0 1px 3px rgba(0,0,0,0.2)' : 'none',
                color: view === 'KANBAN' ? 'var(--color-foreground)' : 'var(--color-muted-foreground)',
                cursor: 'pointer',
              }}
            >
              <LayoutGrid size={16} />
            </button>
            <button
              onClick={() => handleViewChange('TABLE')}
              data-testid="view-table-btn"
              title="Table View"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 32,
                height: 28,
                borderRadius: 4,
                border: 'none',
                background: view === 'TABLE' ? 'hsl(var(--card))' : 'transparent',
                boxShadow: view === 'TABLE' ? '0 1px 3px rgba(0,0,0,0.2)' : 'none',
                color: view === 'TABLE' ? 'var(--color-foreground)' : 'var(--color-muted-foreground)',
                cursor: 'pointer',
              }}
            >
              <List size={16} />
            </button>
          </div>

          <button
            onClick={() => setShowNewOrder(true)}
            data-testid="new-order-btn"
            className="btn btn-primary btn-sm"
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
          >
            <Plus size={14} /> New Order
          </button>
        </div>
      </div>

      {/* Content Area */}
      <div style={{ flex: 1, minHeight: 0 }}>
        {view === 'KANBAN' ? (
          <KanbanBoard orders={filtered} onSelect={setSelectedOrder} setOrders={setOrders} onDelete={o => setDeleteTarget(o)} />
        ) : (
          <TableView orders={filtered} onSelect={setSelectedOrder} onDelete={o => setDeleteTarget(o)} />
        )}
      </div>

      {/* Detail Modal */}
      {selectedOrder && (
        <OrderDetailModal
          order={selectedOrder}
          onClose={() => setSelectedOrder(null)}
          onRefresh={() => refetchSalesOrders()}
          onDelete={o => {
            setSelectedOrder(null)
            setDeleteTarget(o)
          }}
        />
      )}

      {/* New Order Modal */}
      {showNewOrder && (
        <NewOrderForm
          onSave={handleAddOrder}
          onClose={() => setShowNewOrder(false)}
          nextOrderNo={`ORD-${1000 + orders.length + 1}`}
          onRefresh={() => refetchSalesOrders()}
        />
      )}

      {/* Delete Confirm */}
      {deleteTarget && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)' }} onClick={() => setDeleteTarget(null)} />
          <div
            style={{
              position: 'relative',
              background: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              padding: 20,
              width: 400,
              boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
            }}
          >
            <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8, color: 'var(--color-foreground)' }}>
              Delete Order?
            </div>
            <p style={{ fontSize: 13, color: 'var(--color-muted-foreground)', margin: '0 0 16px' }}>
              Are you sure you want to delete <strong>{deleteTarget.orderNo}</strong> ({deleteTarget.item})?
            </p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary btn-sm" onClick={() => setDeleteTarget(null)}>
                Cancel
              </button>
              <button
                className="btn btn-destructive btn-sm"
                onClick={async () => {
                  const target = deleteTarget
                  if (!target) return

                  const deletedIds = getDeletedOrderIds()
                  deletedIds.add(target.id)
                  deletedIds.add(target.orderNo)
                  saveDeletedOrderIds(deletedIds)

                  setOrders(prev => {
                    const next = prev.filter(o => o.id !== target.id && o.orderNo !== target.orderNo)
                    try {
                      localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(next))
                    } catch {
                      // Ignore storage errors
                    }
                    return next
                  })
                  setDeleteTarget(null)

                  if (target.id && !target.id.startsWith('O-') && !target.id.startsWith('ORD-')) {
                    try {
                      await salesApi.deleteOrder(target.id)
                      refetchSalesOrders()
                    } catch {
                      // Order deleted locally
                    }
                  }
                  toast.success(`${target.orderNo} deleted`)
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function KanbanBoard({
  orders,
  onSelect,
  setOrders,
  onDelete,
}: {
  orders: Order[]
  onSelect: (o: Order) => void
  setOrders: React.Dispatch<React.SetStateAction<Order[]>>
  onDelete?: (o: Order) => void
}) {
  const [dragId, setDragId] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState<OrderStatus | null>(null)

  const handleDragStart = (e: React.DragEvent, id: string) => {
    setDragId(id)
    e.dataTransfer.effectAllowed = 'move'
  }

  const handleDragOver = (e: React.DragEvent, status: OrderStatus) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    setDragOver(status)
  }

  const handleDrop = (e: React.DragEvent, status: OrderStatus) => {
    e.preventDefault()
    if (!dragId) return
    setOrders(prev => prev.map(o => (o.id === dragId ? { ...o, status } : o)))
    toast.success(`Order moved to ${STATUSES.find(s => s.id === status)?.label}`)
    setDragId(null)
    setDragOver(null)
  }

  const handleDragEnd = () => {
    setDragId(null)
    setDragOver(null)
  }

  return (
    <div style={{ display: 'flex', gap: 16, height: '100%', overflowX: 'auto', paddingBottom: 16 }}>
      {STATUSES.map(status => {
        const colOrders = orders.filter(o => o.status === status.id)
        const isOver = dragOver === status.id
        return (
          <div
            key={status.id}
            onDragOver={e => handleDragOver(e, status.id)}
            onDragLeave={() => setDragOver(null)}
            onDrop={e => handleDrop(e, status.id)}
            style={{
              width: 320,
              minWidth: 320,
              display: 'flex',
              flexDirection: 'column',
              background: isOver ? 'hsla(38,90%,50%,0.15)' : 'hsl(var(--muted))',
              borderRadius: 8,
              overflow: 'hidden',
              border: isOver ? '2px dashed hsl(var(--primary))' : '2px solid transparent',
              transition: 'background 0.15s, border 0.15s',
            }}
          >
            <div
              style={{
                padding: '12px 16px',
                borderBottom: '1px solid var(--color-border)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 700, color: status.color, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                {status.label}
              </div>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: 'var(--color-muted-foreground)',
                  background: 'var(--color-card)',
                  padding: '2px 8px',
                  borderRadius: 12,
                  border: '1px solid var(--color-border)',
                }}
              >
                {colOrders.length}
              </div>
            </div>

            <div style={{ flex: 1, padding: 12, display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto', minHeight: 80 }}>
              {isOver && dragId && colOrders.every(o => o.id !== dragId) && (
                <div
                  style={{
                    height: 60,
                    border: '2px dashed hsl(var(--primary))',
                    borderRadius: 6,
                    background: 'color-mix(in srgb, hsl(var(--primary)) 14%, transparent)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 11,
                    color: 'hsl(var(--primary))',
                    fontWeight: 600,
                  }}
                >
                  Drop here
                </div>
              )}
              {colOrders.map(order => {
                const badgeStyle = getProductTypeBadgeStyle(order.productType)
                return (
                  <div
                    key={order.id}
                    data-testid={`kanban-card-${order.orderNo}`}
                    draggable
                    onDragStart={e => handleDragStart(e, order.id)}
                    onDragEnd={handleDragEnd}
                    onClick={() => onSelect(order)}
                    style={{
                      background: 'var(--color-card)',
                      padding: 14,
                      borderRadius: 6,
                      border: '1px solid var(--color-border)',
                      boxShadow: dragId === order.id ? '0 8px 24px rgba(0,0,0,0.25)' : '0 2px 4px rgba(0,0,0,0.05)',
                      cursor: 'grab',
                      opacity: dragId === order.id ? 0.5 : 1,
                      transition: 'opacity 0.15s, box-shadow 0.15s',
                      userSelect: 'none',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    {/* Top Row: Order No & Product Type Badge */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)' }}>
                        {order.orderNo}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span
                          data-testid="kanban-product-type-badge"
                          style={{
                            ...badgeStyle,
                            padding: '2px 8px',
                            borderRadius: 4,
                            fontSize: 11,
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            letterSpacing: '0.03em',
                          }}
                        >
                          {order.productType || 'Gold'}
                        </span>
                        {onDelete && (
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation()
                              onDelete(order)
                            }}
                            title="Delete Order"
                            style={{
                              background: 'none',
                              border: 'none',
                              cursor: 'pointer',
                              padding: '2px',
                              color: 'hsl(0,75%,60%)',
                              display: 'flex',
                              alignItems: 'center',
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Item Description & Weight */}
                    <div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                        {order.images && order.images.length > 0 && (
                          <div
                            data-testid="kanban-card-thumbnail"
                            style={{
                              width: 38,
                              height: 38,
                              borderRadius: 4,
                              border: '1px solid var(--color-border)',
                              overflow: 'hidden',
                              flexShrink: 0,
                            }}
                          >
                            <img
                              src={order.images[0]}
                              alt="Ref"
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                          </div>
                        )}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--color-foreground)' }}>
                            {order.item}
                          </div>
                          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 3 }}>
                            {order.designCode && (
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
                                title={`Design Master: ${order.designCode}`}
                              >
                                DSG: {order.designCode}
                              </span>
                            )}
                            {order.cadVersion && (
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
                                title={`CAD Model Version ${order.cadVersion}`}
                              >
                                CAD v{order.cadVersion}
                              </span>
                            )}
                            {order.size && (
                              <span style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', background: 'hsl(var(--muted))', padding: '1px 4px', borderRadius: 3 }}>
                                Size: {order.size}
                              </span>
                            )}
                          </div>
                          {order.expectedWeight && (
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                              Weight: {order.expectedWeight}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Customer */}
                    <div style={{ fontSize: 12.5, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <User size={13} /> {order.customer}
                    </div>

                    {/* Auto-taken Order Date & Delivery Date */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 11, color: 'var(--color-muted-foreground)', borderTop: '1px solid var(--color-border)', paddingTop: 6 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Ordered:</span>
                        <strong style={{ color: 'var(--color-foreground)' }}>{formatDate(order.orderDate)}</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Delivery:</span>
                        <strong style={{ color: 'var(--color-foreground)' }}>{formatDate(order.deliveryDate)}</strong>
                      </div>
                    </div>

                    {/* Advance Amount & Balance Display */}
                    <div
                      data-testid="kanban-financials-pill"
                      style={{
                        padding: '6px 8px',
                        borderRadius: 4,
                        background: 'hsl(var(--muted))',
                        border: '1px solid var(--color-border)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: 11.5,
                      }}
                    >
                      <span>
                        Advance: <strong style={{ color: 'hsl(142,65%,55%)' }}>{fmt(order.advance)}</strong>
                      </span>
                      <span>
                        Balance: <strong style={{ color: order.balance > 0 ? 'hsl(0,85%,68%)' : 'var(--color-muted-foreground)' }}>{fmt(order.balance)}</strong>
                      </span>
                    </div>

                    {/* Manufacturing Status & Linked MO */}
                    {(() => {
                      const mfg = getManufacturingStatusDetails(order)
                      const hasMo = order.linkedMoNumbers && order.linkedMoNumbers.length > 0
                      return (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 6,
                            borderTop: '1px solid var(--color-border)',
                            paddingTop: 6,
                            fontSize: 11,
                          }}
                        >
                          <span
                            data-testid={`kanban-mfg-badge-${order.orderNo}`}
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              color: mfg.color,
                              background: mfg.bg,
                              border: `1px solid ${mfg.border}`,
                              padding: '1px 6px',
                              borderRadius: 4,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 3,
                            }}
                          >
                            <Factory size={10} /> {mfg.label}
                          </span>
                          {hasMo && (
                            <span style={{ fontSize: 10, color: '#3b82f6', fontFamily: 'monospace' }}>
                              {order.linkedMoNumbers![0]}
                            </span>
                          )}
                        </div>
                      )
                    })()}
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function TableView({
  orders,
  onSelect,
  onDelete,
}: {
  orders: Order[]
  onSelect: (o: Order) => void
  onDelete?: (o: Order) => void
}) {
  const navigate = useNavigate()
  const TH: React.CSSProperties = {
    textAlign: 'left',
    padding: '12px 14px',
    fontSize: 11,
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    color: 'var(--color-muted-foreground)',
    background: 'hsl(var(--muted))',
    borderBottom: '1px solid var(--color-border)',
    whiteSpace: 'nowrap',
  }

  const TD: React.CSSProperties = {
    padding: '12px 14px',
    fontSize: 12.5,
    color: 'var(--color-foreground)',
    borderBottom: '1px solid var(--color-border)',
    verticalAlign: 'middle',
    whiteSpace: 'nowrap',
  }

  return (
    <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, overflow: 'hidden', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={TH}>Order No</th>
              <th style={TH}>Customer</th>
              <th style={TH}>Product Type</th>
              <th style={TH}>Item Description</th>
              <th style={TH}>Order Date</th>
              <th style={TH}>Delivery Date</th>
              <th style={{ ...TH, textAlign: 'right' }}>Expected Price</th>
              <th style={{ ...TH, textAlign: 'right' }}>Advance Paid</th>
              <th style={{ ...TH, textAlign: 'right' }}>Balance Due</th>
              <th style={TH}>Status</th>
              <th style={TH}>Manufacturing</th>
              <th style={{ ...TH, textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {orders.length === 0 ? (
              <tr>
                <td colSpan={12} style={{ textAlign: 'center', padding: '48px 16px', color: 'var(--color-muted-foreground)' }}>
                  <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>No custom orders found</div>
                  <div style={{ fontSize: 12 }}>All orders have been deleted or none match your search criteria.</div>
                </td>
              </tr>
            ) : (
              orders.map(o => {
                const badgeStyle = getProductTypeBadgeStyle(o.productType)
                return (
                  <tr
                    key={o.id}
                    data-testid={`order-row-${o.orderNo}`}
                    onClick={() => onSelect(o)}
                    style={{ cursor: 'pointer' }}
                    onMouseEnter={e => (e.currentTarget.style.background = 'hsl(var(--muted))')}
                    onMouseLeave={e => (e.currentTarget.style.background = '')}
                  >
                    <td style={{ ...TD, fontWeight: 700 }}>{o.orderNo}</td>
                    <td style={TD}>{o.customer}</td>
                    <td style={TD}>
                      <span
                        data-testid="table-product-type-badge"
                        style={{
                          ...badgeStyle,
                          padding: '3px 8px',
                          borderRadius: 4,
                          fontSize: 11,
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.03em',
                        }}
                      >
                        {o.productType || 'Gold'}
                      </span>
                    </td>
                    <td style={TD}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {o.images && o.images.length > 0 && (
                          <div
                            data-testid="table-row-thumbnail"
                            style={{
                              width: 32,
                              height: 32,
                              borderRadius: 4,
                              border: '1px solid var(--color-border)',
                              overflow: 'hidden',
                              flexShrink: 0,
                            }}
                          >
                            <img
                              src={o.images[0]}
                              alt="Ref"
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                          </div>
                        )}
                        <div>
                          <div style={{ fontWeight: 600 }}>{o.item}</div>
                          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 2, alignItems: 'center' }}>
                            {o.designCode && (
                              <span
                                data-testid={`order-design-badge-${o.orderNo}`}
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
                                title={`Design Master: ${o.designCode}${o.designName ? ` - ${o.designName}` : ''}`}
                              >
                                DSG: {o.designCode}
                              </span>
                            )}
                            {o.cadVersion && (
                              <span
                                data-testid={`order-cad-badge-${o.orderNo}`}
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
                                title={`CAD Model Version ${o.cadVersion}`}
                              >
                                CAD v{o.cadVersion}
                              </span>
                            )}
                            {o.size && (
                              <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)', background: 'hsl(var(--muted))', padding: '1px 4px', borderRadius: 3 }}>
                                Sz: {o.size}
                              </span>
                            )}
                            {o.expectedWeight && (
                              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{o.expectedWeight}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td style={{ ...TD, color: 'var(--color-muted-foreground)' }}>
                      {formatDate(o.orderDate)}
                    </td>
                    <td style={{ ...TD, color: 'var(--color-muted-foreground)' }}>
                      {formatDate(o.deliveryDate)}
                    </td>
                    <td style={{ ...TD, textAlign: 'right', fontWeight: 600 }}>
                      {fmt(o.expectedPrice)}
                    </td>
                    <td style={{ ...TD, textAlign: 'right', fontWeight: 700, color: 'hsl(142,65%,55%)' }}>
                      {fmt(o.advance)}
                    </td>
                    <td
                      style={{
                        ...TD,
                        textAlign: 'right',
                        fontWeight: o.balance > 0 ? 700 : 400,
                        color: o.balance > 0 ? 'hsl(0,85%,68%)' : 'var(--color-muted-foreground)',
                      }}
                    >
                      {fmt(o.balance)}
                    </td>
                    <td style={TD}>
                      <span
                        style={{
                          fontSize: 10.5,
                          fontWeight: 700,
                          color: STATUSES.find(s => s.id === o.status)?.color,
                          background: 'hsl(var(--muted))',
                          padding: '3px 8px',
                          borderRadius: 4,
                          border: '1px solid var(--color-border)',
                        }}
                      >
                        {o.status}
                      </span>
                    </td>
                    <td style={TD}>
                      {(() => {
                        const mfg = getManufacturingStatusDetails(o)
                        const hasMo = o.linkedMoNumbers && o.linkedMoNumbers.length > 0
                        return (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                            <span
                              data-testid={`table-mfg-status-${o.orderNo}`}
                              style={{
                                fontSize: 10.5,
                                fontWeight: 700,
                                color: mfg.color,
                                background: mfg.bg,
                                border: `1px solid ${mfg.border}`,
                                padding: '2px 8px',
                                borderRadius: 4,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              <Factory size={11} /> {mfg.label}
                            </span>
                            {hasMo ? (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                                {o.linkedMoNumbers!.map(moNo => (
                                  <button
                                    key={moNo}
                                    type="button"
                                    onClick={e => {
                                      e.stopPropagation()
                                      navigate('/manufacturing/orders')
                                    }}
                                    className="btn btn-secondary btn-xs"
                                    style={{
                                      fontSize: 10,
                                      padding: '1px 6px',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 3,
                                      color: '#3b82f6',
                                      fontFamily: 'monospace',
                                    }}
                                    title={`View Production Order ${moNo} in Manufacturing`}
                                    data-testid={`view-mo-link-${moNo}`}
                                  >
                                    {moNo} <ExternalLink size={9} />
                                  </button>
                                ))}
                              </div>
                            ) : (
                              o.status !== 'DELIVERED' && (
                                <button
                                  type="button"
                                  onClick={e => {
                                    e.stopPropagation()
                                    onSelect(o)
                                  }}
                                  className="btn btn-primary btn-xs"
                                  style={{
                                    fontSize: 10,
                                    padding: '2px 8px',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 3,
                                  }}
                                  data-testid={`table-manufacture-btn-${o.orderNo}`}
                                  title="Create Production Order"
                                >
                                  <Plus size={10} /> Manufacture
                                </button>
                              )
                            )}
                          </div>
                        )
                      })()}
                    </td>
                    <td style={{ ...TD, textAlign: 'right' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
                        {o.status !== 'DELIVERED' && (
                          <button
                            type="button"
                            onClick={e => {
                              e.stopPropagation()
                              onSelect(o)
                            }}
                            className="btn btn-primary btn-xs"
                            style={{ fontSize: 11, padding: '3px 8px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                            data-testid={`manufacture-action-${o.orderNo}`}
                            title="Manufacture Jewellery"
                          >
                            <Factory size={11} /> Manufacture
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onSelect(o)}
                          className="btn btn-secondary btn-xs"
                          style={{ fontSize: 11, padding: '3px 8px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                          data-testid={`view-order-${o.orderNo}`}
                          title="View Details"
                        >
                          <Eye size={11} /> View
                        </button>
                        {onDelete && (
                          <button
                            onClick={e => {
                              e.stopPropagation()
                              onDelete(o)
                            }}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'hsl(0,65%,52%)', padding: 4 }}
                            title="Delete"
                          >
                            <Trash2 size={14} />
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
      </div>
    </div>
  )
}

export function NewOrderForm({
  onSave,
  onClose,
  nextOrderNo,
  onRefresh,
}: {
  onSave: (o: Order) => void
  onClose: () => void
  nextOrderNo: string
  onRefresh?: () => void
}) {
  const queryClient = useQueryClient()
  const { data: customerList = [], isLoading: isLoadingCustomers } = useCustomers()
  const { data: designList = [] } = useDesigns({ status: 'ACTIVE' })
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('')
  const [isNewCustomerMode, setIsNewCustomerMode] = useState<boolean>(false)
  const [newCustomerForm, setNewCustomerForm] = useState({
    firstName: '',
    lastName: '',
    mobile: '',
    email: '',
    city: '',
    panNo: '',
  })

  // Design Catalog Reuse state
  const [selectedDesignId, setSelectedDesignId] = useState<string>('')
  const [selectedCadModelId, setSelectedCadModelId] = useState<string>('')
  const [customerSize, setCustomerSize] = useState<string>('')
  const [customizationNotes, setCustomizationNotes] = useState<string>('')
  const [isNewDesignModalOpen, setIsNewDesignModalOpen] = useState<boolean>(false)
  const [newDesignForm, setNewDesignForm] = useState({
    designNumber: '',
    name: '',
    category: 'Necklace',
    metal: 'Gold',
    purity: '22K',
    expectedGrossWeight: 15,
    expectedNetWeight: 14.5,
    laborChargePerGram: 250,
    mainImage: '',
  })

  const selectedDesign = useMemo(
    () => ((designList as any[]) || []).find(d => d.id === selectedDesignId),
    [designList, selectedDesignId]
  )

  const handleSelectDesign = (designId: string) => {
    setSelectedDesignId(designId)
    const d = ((designList as any[]) || []).find(item => item.id === designId)
    if (!d) return

    const cad = d.cadModels && d.cadModels.length > 0 ? d.cadModels[0] : null
    if (cad) {
      setSelectedCadModelId(cad.id)
    } else {
      setSelectedCadModelId('')
    }

    const metalFormatted = d.metal ? (d.metal.charAt(0).toUpperCase() + d.metal.slice(1).toLowerCase()) : 'Gold'
    const grossStr = String(d.expectedGrossWeight || 10)
    const netStr = String(d.expectedNetWeight || d.expectedGrossWeight || 9.5)
    const making = d.laborChargePerGram && d.expectedGrossWeight ? Math.round(d.laborChargePerGram * d.expectedGrossWeight) : form.makingCharge

    setForm(prev => {
      let suggestedRate = prev.metalRate
      if (metalFormatted.toLowerCase() === 'silver' && (prev.metalRate === 7200 || prev.metalRate === 0)) suggestedRate = 95
      else if (metalFormatted.toLowerCase() === 'gold' && (prev.metalRate === 95 || prev.metalRate === 0)) suggestedRate = 7200
      else if (metalFormatted.toLowerCase() === 'platinum') suggestedRate = 3600

      const net = parseFloat(netStr) || 0
      const wastage = parseFloat(String(prev.wastagePercent)) || 0
      const price = Math.round(net * (1 + wastage / 100) * suggestedRate + making)

      return {
        ...prev,
        item: d.name,
        productType: metalFormatted,
        purity: d.purity || getDefaultPurityForProductType(metalFormatted),
        grossWeight: grossStr,
        netWeight: netStr,
        makingCharge: making,
        metalRate: suggestedRate,
        expectedPrice: price > 0 ? price : prev.expectedPrice,
      }
    })

    if (d.mainImage && !images.includes(d.mainImage)) {
      setImages(prev => [d.mainImage, ...prev])
    }
    toast.info(`Design ${d.designNumber} specifications auto-populated!`)
  }

  const handleCreateNewDesign = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newDesignForm.name.trim()) {
      toast.error('Design name is required')
      return
    }
    const dNum = newDesignForm.designNumber.trim() || `DSG-${Date.now().toString().slice(-4)}`
    try {
      const created = await designApi.createDesign({
        designNumber: dNum,
        name: newDesignForm.name.trim(),
        category: newDesignForm.category,
        metal: newDesignForm.metal,
        purity: newDesignForm.purity,
        expectedGrossWeight: Number(newDesignForm.expectedGrossWeight) || 10,
        expectedNetWeight: Number(newDesignForm.expectedNetWeight) || 9.5,
        laborChargePerGram: Number(newDesignForm.laborChargePerGram) || 200,
        mainImage: newDesignForm.mainImage.trim() || undefined,
        status: 'ACTIVE',
      })
      toast.success(`Design ${dNum} added to Design Catalog!`)
      queryClient.invalidateQueries({ queryKey: ['designs'] })
      setIsNewDesignModalOpen(false)

      const newId = (created as any)?.id || (created as any)?.data?.id
      if (newId) {
        setSelectedDesignId(newId)
        handleSelectDesign(newId)
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to create new design')
    }
  }

  const [customerSearch, setCustomerSearch] = useState('')
  const filteredCustomers = useMemo(() => {
    if (!customerSearch.trim()) return customerList
    const q = customerSearch.toLowerCase()
    return customerList.filter(c =>
      (c.firstName && c.firstName.toLowerCase().includes(q)) ||
      (c.lastName && c.lastName.toLowerCase().includes(q)) ||
      (c.mobile && c.mobile.includes(q)) ||
      (c.city && c.city.toLowerCase().includes(q))
    )
  }, [customerList, customerSearch])

  const selectedCustomer = useMemo(
    () => customerList.find(c => c.id === selectedCustomerId),
    [customerList, selectedCustomerId]
  )

  // Automatically capture the authoritative order date as today's date
  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], [])

  const [form, setForm] = useState({
    customer: '',
    productType: 'Gold',
    purity: '22K',
    item: '',
    quantity: 1,
    grossWeight: '10.000',
    netWeight: '9.500',
    stoneWeight: '0.500',
    makingCharge: 2500,
    wastagePercent: 3.5,
    metalRate: 7200,
    expectedPrice: 75000,
    advance: 15000,
    orderDate: todayStr,
    deliveryDate: '',
    notes: '',
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [images, setImages] = useState<string[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const [imageUrlInput, setImageUrlInput] = useState('')
  const [showUrlInput, setShowUrlInput] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFiles = (files: FileList | File[]) => {
    const fileArr = Array.from(files)
    if (fileArr.length === 0) return

    const validFiles = fileArr.filter(file => {
      if (!file.type.startsWith('image/')) {
        toast.error(`${file.name} is not an image file`)
        return false
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.error(`${file.name} exceeds 5MB size limit`)
        return false
      }
      return true
    })

    if (validFiles.length === 0) return

    validFiles.forEach(file => {
      const reader = new FileReader()
      reader.onload = e => {
        const result = e.target?.result as string
        if (result) {
          setImages(prev => [...prev, result])
        }
      }
      reader.readAsDataURL(file)
    })
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      handleFiles(e.target.files)
      e.target.value = ''
    }
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = () => {
    setIsDragging(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    if (e.dataTransfer.files) {
      handleFiles(e.dataTransfer.files)
    }
  }

  const handleAddImageUrl = () => {
    const trimmed = imageUrlInput.trim()
    if (!trimmed) return
    try {
      new URL(trimmed)
      setImages(prev => [...prev, trimmed])
      setImageUrlInput('')
      setShowUrlInput(false)
      toast.success('Reference image URL added')
    } catch {
      toast.error('Please enter a valid image URL (e.g. https://...)')
    }
  }

  const update = (field: string, val: string | number) => setForm(prev => ({ ...prev, [field]: val }))

  const handleProductTypeChange = (newType: string) => {
    const defaultPurity = getDefaultPurityForProductType(newType)
    let suggestedRate = form.metalRate
    if (newType.toLowerCase() === 'silver' && (form.metalRate === 7200 || form.metalRate === 0)) {
      suggestedRate = 95
    } else if (newType.toLowerCase() === 'gold' && (form.metalRate === 95 || form.metalRate === 0)) {
      suggestedRate = 7200
    } else if (newType.toLowerCase() === 'platinum' && (form.metalRate === 7200 || form.metalRate === 95 || form.metalRate === 0)) {
      suggestedRate = 3600
    }

    setForm(prev => {
      const net = parseFloat(prev.netWeight) || 0
      const wastage = parseFloat(String(prev.wastagePercent)) || 0
      const making = parseFloat(String(prev.makingCharge)) || 0
      const price = Math.round(net * (1 + wastage / 100) * suggestedRate + making)
      return {
        ...prev,
        productType: newType,
        purity: defaultPurity,
        metalRate: suggestedRate,
        expectedPrice: price > 0 ? price : prev.expectedPrice,
      }
    })
  }

  const balance = Math.max(0, form.expectedPrice - form.advance)

  const input: React.CSSProperties = {
    width: '100%',
    boxSizing: 'border-box',
    border: '1px solid var(--color-border)',
    borderRadius: 4,
    padding: '7px 10px',
    fontSize: 13,
    outline: 'none',
    fontFamily: 'inherit',
    color: 'var(--color-foreground)',
    background: 'var(--color-card)',
  }

  const label: React.CSSProperties = {
    display: 'block',
    fontSize: 12,
    fontWeight: 600,
    color: 'var(--color-foreground)',
    marginBottom: 4,
  }

  const handleSave = async () => {
    let finalCustomerId = selectedCustomerId
    let finalCustomerName = form.customer.trim()

    if (isNewCustomerMode) {
      if (!newCustomerForm.firstName.trim()) {
        toast.error('Customer first name is required')
        return
      }
      if (!newCustomerForm.mobile.trim() || newCustomerForm.mobile.trim().length < 10) {
        toast.error('Valid 10-digit mobile number is required')
        return
      }
      try {
        setIsSubmitting(true)
        const createdCustomer = await customerApi.createCustomer({
          firstName: newCustomerForm.firstName.trim(),
          lastName: newCustomerForm.lastName.trim() || undefined,
          mobile: newCustomerForm.mobile.trim(),
          email: newCustomerForm.email.trim() || undefined,
          city: newCustomerForm.city.trim() || undefined,
          panNo: newCustomerForm.panNo.trim() || undefined,
        })
        finalCustomerId = (createdCustomer as any).id || (createdCustomer as any).data?.id
        finalCustomerName = `${newCustomerForm.firstName} ${newCustomerForm.lastName || ''}`.trim()
        queryClient.invalidateQueries({ queryKey: ['customers'] })
      } catch (err: any) {
        setIsSubmitting(false)
        toast.error(err?.response?.data?.message || err?.message || 'Failed to create customer in directory')
        return
      }
    } else {
      if (!finalCustomerId) {
        const matched = customerList.find(c => formatCustomerName(c).toLowerCase() === form.customer.trim().toLowerCase())
        if (matched) {
          finalCustomerId = matched.id
          finalCustomerName = formatCustomerName(matched)
        } else if (form.customer.trim()) {
          finalCustomerName = form.customer.trim()
        }
      }
      if (!finalCustomerName) {
        toast.error('Customer name is required')
        return
      }
    }

    if (!form.productType.trim()) {
      toast.error('Product type is required')
      return
    }
    if (!form.item.trim()) {
      toast.error('Item description is required')
      return
    }
    if (form.expectedPrice <= 0) {
      toast.error('Expected price must be greater than 0')
      return
    }
    if (!form.deliveryDate) {
      toast.error('Delivery date is required')
      return
    }

    try {
      setIsSubmitting(true)
      const gross = parseFloat(form.grossWeight) || 0
      const net = parseFloat(form.netWeight) || gross
      const stone = parseFloat(form.stoneWeight) || 0

      let createdRemoteOrder: any = null
      if (finalCustomerId) {
        createdRemoteOrder = await salesApi.createOrder({
          customerId: finalCustomerId,
          orderDate: form.orderDate ? new Date(form.orderDate).toISOString() : new Date().toISOString(),
          expectedDeliveryDate: form.deliveryDate ? new Date(form.deliveryDate).toISOString() : undefined,
          advanceAmount: form.advance || 0,
          notes: form.notes.trim() || undefined,
          items: [
            {
              description: form.item.trim(),
              itemType: form.productType.toUpperCase() === 'SILVER' ? 'SILVER' : form.productType.toUpperCase() === 'PLATINUM' ? 'PLATINUM' : 'JEWELLERY',
              purity: form.purity || '22K',
              quantity: form.quantity || 1,
              grossWeight: gross,
              netWeight: net,
              stoneWeight: stone,
              unitRate: form.metalRate || 0,
              makingCharge: form.makingCharge || 0,
              wastagePercent: form.wastagePercent || 0,
              totalAmount: form.expectedPrice,
              designId: selectedDesignId || undefined,
              cadModelId: selectedCadModelId || undefined,
              size: customerSize.trim() || undefined,
              customization: customizationNotes.trim() || undefined,
            },
          ],
        })
      }

      const newOrder: Order = {
        id: createdRemoteOrder?.id || `O-${Date.now()}`,
        orderNo: createdRemoteOrder?.orderNumber || nextOrderNo,
        customer: finalCustomerName,
        productType: form.productType,
        item: form.item.trim(),
        expectedWeight: `${gross}g`,
        expectedPrice: form.expectedPrice,
        advance: form.advance,
        balance,
        orderDate: form.orderDate || todayStr,
        deliveryDate: form.deliveryDate,
        status: form.advance > 0 ? 'ADVANCE' : 'QUOTATION',
        mfgStatus: createdRemoteOrder?.status || 'CONFIRMED',
        notes: form.notes.trim() || undefined,
        images,
        designId: selectedDesignId || undefined,
        designCode: selectedDesign?.designNumber,
        designName: selectedDesign?.name,
        cadModelId: selectedCadModelId || undefined,
        cadVersion: selectedDesign?.cadModels?.find((c: any) => c.id === selectedCadModelId)?.version,
        size: customerSize.trim() || undefined,
        customization: customizationNotes.trim() || undefined,
      }

      onSave(newOrder)
      queryClient.invalidateQueries({ queryKey: ['sales', 'orders'] })
      onRefresh?.()
      toast.success(`Order ${newOrder.orderNo} created for ${newOrder.customer}`)
      onClose()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to create sales order')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)' }} onClick={onClose} />
      <div
        style={{
          position: 'relative',
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 8,
          width: 580,
          maxHeight: '90vh',
          overflow: 'auto',
          boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid var(--color-border)' }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-foreground)' }}>New Custom Order</div>
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Order #{nextOrderNo}</div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 4 }}
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Customer Directory Selection */}
          <div style={{ padding: '12px 14px', borderRadius: 8, background: 'rgba(59, 130, 246, 0.05)', border: '1px solid rgba(59, 130, 246, 0.2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <User size={14} style={{ color: '#3b82f6' }} /> Customer Directory <span style={{ color: 'red' }}>*</span>
              </span>
              <button
                type="button"
                onClick={() => setIsNewCustomerMode(prev => !prev)}
                style={{ background: 'none', border: 'none', color: '#3b82f6', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
              >
                {isNewCustomerMode ? '← Select Existing Customer' : '+ New Customer'}
              </button>
            </div>

            {!isNewCustomerMode ? (
              <div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 8 }}>
                  <select
                    data-testid="order-customer-select"
                    value={selectedCustomerId}
                    onChange={e => {
                      const cid = e.target.value
                      setSelectedCustomerId(cid)
                      const found = customerList.find(c => c.id === cid)
                      if (found) setForm(prev => ({ ...prev, customer: formatCustomerName(found) }))
                    }}
                    style={{ ...input, cursor: 'pointer' }}
                  >
                    <option value="">-- Select Customer from Directory ({customerList.length} available) --</option>
                    {customerList.map(c => (
                      <option key={c.id} value={c.id}>
                        {formatCustomerName(c)} ({c.mobile || 'No phone'}{c.city ? `, ${c.city}` : ''})
                      </option>
                    ))}
                  </select>
                  <input
                    data-testid="order-customer-input"
                    value={form.customer}
                    onChange={e => setForm(prev => ({ ...prev, customer: e.target.value }))}
                    style={input}
                    placeholder="Or enter customer name directly..."
                  />
                </div>

                {selectedCustomer && (
                  <div style={{ marginTop: 8, padding: '8px 10px', borderRadius: 6, background: 'var(--color-card)', border: '1px solid var(--color-border)', fontSize: 12, display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'var(--color-muted-foreground)' }}>
                      <Phone size={12} /> {selectedCustomer.mobile || '—'}
                    </span>
                    {selectedCustomer.email && (
                      <span style={{ color: 'var(--color-muted-foreground)' }}>✉ {selectedCustomer.email}</span>
                    )}
                    {selectedCustomer.city && (
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'var(--color-muted-foreground)' }}>
                        <MapPin size={12} /> {selectedCustomer.city}{selectedCustomer.pincode ? ` - ${selectedCustomer.pincode}` : ''}
                      </span>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ ...label, fontSize: 11 }}>First Name *</label>
                  <input
                    value={newCustomerForm.firstName}
                    onChange={e => setNewCustomerForm(prev => ({ ...prev, firstName: e.target.value }))}
                    style={input}
                    placeholder="e.g. Ramesh"
                  />
                </div>
                <div>
                  <label style={{ ...label, fontSize: 11 }}>Last Name</label>
                  <input
                    value={newCustomerForm.lastName}
                    onChange={e => setNewCustomerForm(prev => ({ ...prev, lastName: e.target.value }))}
                    style={input}
                    placeholder="e.g. Verma"
                  />
                </div>
                <div>
                  <label style={{ ...label, fontSize: 11 }}>Mobile Number *</label>
                  <input
                    value={newCustomerForm.mobile}
                    onChange={e => setNewCustomerForm(prev => ({ ...prev, mobile: e.target.value }))}
                    style={input}
                    placeholder="e.g. 9876543210"
                  />
                </div>
                <div>
                  <label style={{ ...label, fontSize: 11 }}>City / Town</label>
                  <input
                    value={newCustomerForm.city}
                    onChange={e => setNewCustomerForm(prev => ({ ...prev, city: e.target.value }))}
                    style={input}
                    placeholder="e.g. Mumbai"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Design Catalog Reuse / Selection */}
          <div style={{ padding: '12px 14px', borderRadius: 8, background: 'rgba(168, 85, 247, 0.05)', border: '1px solid rgba(168, 85, 247, 0.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Sparkles size={14} style={{ color: '#a855f7' }} /> Design Catalog (Reuse Master)
              </span>
              <button
                type="button"
                onClick={() => setIsNewDesignModalOpen(true)}
                style={{ background: 'none', border: 'none', color: '#a855f7', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
                data-testid="create-new-design-btn"
              >
                + Create New Design
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 8 }}>
              <select
                data-testid="order-design-select"
                value={selectedDesignId}
                onChange={e => handleSelectDesign(e.target.value)}
                style={{ ...input, cursor: 'pointer' }}
              >
                <option value="">-- Select Existing Design to Reuse ({(designList as any[]).length} available) --</option>
                {(designList as any[]).map(d => {
                  const cad = d.cadModels && d.cadModels.length > 0 ? d.cadModels[0] : null
                  return (
                    <option key={d.id} value={d.id}>
                      [{d.designNumber}] {d.name} — {d.category} ({d.metal} {d.purity}, {d.expectedGrossWeight}g) {cad ? `[CAD: v${cad.version}]` : ''}
                    </option>
                  )
                })}
              </select>
            </div>

            {selectedDesign && (
              <div style={{ marginTop: 8, padding: '8px 10px', borderRadius: 6, background: 'var(--color-card)', border: '1px solid var(--color-border)', fontSize: 12, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                {selectedDesign.mainImage && (
                  <img src={selectedDesign.mainImage} alt={selectedDesign.name} style={{ width: 36, height: 36, borderRadius: 4, objectFit: 'cover', border: '1px solid var(--color-border)' }} />
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, color: 'var(--color-foreground)' }}>
                    {selectedDesign.name} ({selectedDesign.designNumber})
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
                    <span>Category: <strong>{selectedDesign.category}</strong></span>
                    <span>Master Wt: <strong>{selectedDesign.expectedGrossWeight}g</strong></span>
                    {selectedDesign.cadModels && selectedDesign.cadModels.length > 0 ? (
                      <span style={{ color: '#06b6d4', fontWeight: 600 }}>✓ CAD Model: {selectedDesign.cadModels[0]?.cadNumber} (v{selectedDesign.cadModels[0]?.version})</span>
                    ) : (
                      <span style={{ color: 'var(--color-muted-foreground)' }}>No CAD model linked</span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Jewellery Specifications */}
          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr 0.8fr', gap: 12 }}>
            <div>
              <label style={label}>
                Item / Design Description <span style={{ color: 'hsl(0,65%,52%)' }}>*</span>
              </label>
              <input
                data-testid="order-item-input"
                value={form.item}
                onChange={e => update('item', e.target.value)}
                style={input}
                placeholder="e.g. 22K Bridal Necklace Set"
              />
            </div>
            <div>
              <label style={label}>
                Metal Type <span style={{ color: 'hsl(0,65%,52%)' }}>*</span>
              </label>
              <select
                data-testid="order-product-type-select"
                value={form.productType}
                onChange={e => handleProductTypeChange(e.target.value)}
                style={{ ...input, cursor: 'pointer' }}
              >
                {PRODUCT_TYPES.map(type => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label style={label}>Purity</label>
              <select
                data-testid="order-purity-select"
                value={form.purity}
                onChange={e => update('purity', e.target.value)}
                style={{ ...input, cursor: 'pointer' }}
              >
                {(METAL_PURITY_OPTIONS[form.productType] || METAL_PURITY_OPTIONS.Gold).map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Weights & Quantity */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 10 }}>
            <div>
              <label style={label}>Quantity</label>
              <input
                type="number"
                min={1}
                value={form.quantity}
                onChange={e => update('quantity', Math.max(1, parseInt(e.target.value) || 1))}
                style={input}
              />
            </div>
            <div>
              <label style={label}>Gross Wt (g)</label>
              <input
                data-testid="order-weight-input"
                value={form.grossWeight}
                onChange={e => {
                  const val = e.target.value
                  setForm(prev => {
                    const gross = parseFloat(val) || 0
                    const stone = parseFloat(prev.stoneWeight) || 0
                    const net = Math.max(0, gross - stone).toFixed(3)
                    return { ...prev, grossWeight: val, netWeight: net }
                  })
                }}
                style={input}
                placeholder="e.g. 25.000"
              />
            </div>
            <div>
              <label style={label}>Net Wt (g)</label>
              <input
                value={form.netWeight}
                onChange={e => update('netWeight', e.target.value)}
                style={input}
                placeholder="e.g. 22.500"
              />
            </div>
            <div>
              <label style={label}>Stone Wt (g)</label>
              <input
                value={form.stoneWeight}
                onChange={e => {
                  const val = e.target.value
                  setForm(prev => {
                    const gross = parseFloat(prev.grossWeight) || 0
                    const stone = parseFloat(val) || 0
                    const net = Math.max(0, gross - stone).toFixed(3)
                    return { ...prev, stoneWeight: val, netWeight: net }
                  })
                }}
                style={input}
                placeholder="e.g. 2.500"
              />
            </div>
          </div>

          {/* Customer-Specific Customizations (Size, Notes, Engravings) */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 10 }}>
            <div>
              <label style={label}>Customer Size (Optional)</label>
              <input
                data-testid="order-size-input"
                value={customerSize}
                onChange={e => setCustomerSize(e.target.value)}
                style={input}
                placeholder="e.g. Ring Size 14 / Bangle 2.4 / 22 inches"
              />
            </div>
            <div>
              <label style={label}>Customization Instructions / Engraving</label>
              <input
                data-testid="order-customization-input"
                value={customizationNotes}
                onChange={e => setCustomizationNotes(e.target.value)}
                style={input}
                placeholder="e.g. Add green meenakari on borders, engrave 'A & P'"
              />
            </div>
          </div>

          {/* Rates & Charges */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
            <div>
              <label style={label}>Metal Rate (₹/g)</label>
              <input
                type="number"
                value={form.metalRate || ''}
                onChange={e => {
                  const rate = parseFloat(e.target.value) || 0
                  setForm(prev => {
                    const net = parseFloat(prev.netWeight) || 0
                    const wastage = parseFloat(String(prev.wastagePercent)) || 0
                    const making = parseFloat(String(prev.makingCharge)) || 0
                    const price = Math.round(net * (1 + wastage / 100) * rate + making)
                    return { ...prev, metalRate: rate, expectedPrice: price > 0 ? price : prev.expectedPrice }
                  })
                }}
                style={input}
                placeholder="₹ 7200"
              />
            </div>
            <div>
              <label style={label}>Wastage (%)</label>
              <input
                type="number"
                step="0.1"
                value={form.wastagePercent || ''}
                onChange={e => update('wastagePercent', parseFloat(e.target.value) || 0)}
                style={input}
                placeholder="3.5%"
              />
            </div>
            <div>
              <label style={label}>Making Charge (₹)</label>
              <input
                type="number"
                value={form.makingCharge || ''}
                onChange={e => update('makingCharge', parseFloat(e.target.value) || 0)}
                style={input}
                placeholder="₹ 2500"
              />
            </div>
          </div>

          {/* Row 3: Order Date (Auto-taken) & Delivery Date */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
                <label style={{ ...label, marginBottom: 0 }}>
                  Order Date <span style={{ color: 'hsl(0,65%,52%)' }}>*</span>
                </label>
                <span style={{ fontSize: 11, color: 'hsl(var(--primary))', fontWeight: 600 }}>Auto-recorded</span>
              </div>
              <input
                data-testid="order-date-input"
                type="date"
                value={form.orderDate}
                onChange={e => update('orderDate', e.target.value)}
                style={input}
              />
            </div>
            <div>
              <label style={label}>
                Delivery Date <span style={{ color: 'hsl(0,65%,52%)' }}>*</span>
              </label>
              <input
                data-testid="order-delivery-date-input"
                type="date"
                value={form.deliveryDate}
                onChange={e => update('deliveryDate', e.target.value)}
                style={input}
              />
            </div>
          </div>

          {/* Row 4: Financials (Expected Price, Advance Paid, Balance Due) */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
            <div>
              <label style={label}>
                Expected Price <span style={{ color: 'hsl(0,65%,52%)' }}>*</span>
              </label>
              <input
                data-testid="order-price-input"
                type="number"
                min="0"
                value={form.expectedPrice || ''}
                onChange={e => update('expectedPrice', parseFloat(e.target.value) || 0)}
                style={input}
                placeholder="₹ 0"
              />
            </div>
            <div>
              <label style={label}>Advance Paid</label>
              <input
                data-testid="order-advance-input"
                type="number"
                min="0"
                value={form.advance || ''}
                onChange={e => update('advance', parseFloat(e.target.value) || 0)}
                style={input}
                placeholder="₹ 0"
              />
            </div>
            <div>
              <label style={label}>Balance Due</label>
              <div
                data-testid="order-balance-display"
                style={{
                  ...input,
                  background: 'hsl(var(--muted))',
                  fontWeight: 700,
                  color: balance > 0 ? 'hsl(0,85%,68%)' : 'var(--color-muted-foreground)',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                {fmt(balance)}
              </div>
            </div>
          </div>

          {/* Row 5: Reference Images */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
              <label style={{ ...label, marginBottom: 0 }}>
                Reference Images <span style={{ fontWeight: 400, color: 'var(--color-muted-foreground)', fontSize: 11 }}>(optional)</span>
              </label>
              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                {images.length > 0 ? `${images.length} image${images.length > 1 ? 's' : ''} attached` : 'Upload sketches or design samples'}
              </span>
            </div>

            <div
              data-testid="order-image-dropzone"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              style={{
                border: isDragging ? '2px dashed hsl(var(--primary))' : '1px dashed var(--color-border)',
                background: isDragging ? 'hsla(38,90%,50%,0.08)' : 'hsl(var(--muted))',
                borderRadius: 6,
                padding: '12px 14px',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                textAlign: 'center',
                transition: 'border-color 0.15s, background-color 0.15s',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'hsl(var(--primary))', fontWeight: 600, fontSize: 12.5 }}>
                <Upload size={15} /> Click to upload reference images or drag & drop
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                Upload customer sketches, jewelry references, or CAD photos (PNG, JPG, WEBP)
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                data-testid="order-image-file-input"
                style={{ display: 'none' }}
                onChange={handleFileChange}
              />
            </div>

            {/* Thumbnail previews */}
            {images.length > 0 && (
              <div
                data-testid="order-image-previews"
                style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}
              >
                {images.map((src, idx) => (
                  <div
                    key={idx}
                    data-testid={`order-image-preview-${idx}`}
                    style={{
                      position: 'relative',
                      width: 64,
                      height: 64,
                      borderRadius: 6,
                      overflow: 'hidden',
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-card)',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
                    }}
                  >
                    <img
                      src={src}
                      alt={`Reference ${idx + 1}`}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                    <div
                      style={{
                        position: 'absolute',
                        bottom: 2,
                        left: 2,
                        fontSize: 8.5,
                        fontWeight: 700,
                        color: 'white',
                        background: 'rgba(0,0,0,0.65)',
                        padding: '1px 3px',
                        borderRadius: 2,
                        lineHeight: 1,
                      }}
                    >
                      {idx === 0 ? 'Main' : `#${idx + 1}`}
                    </div>
                    <button
                      type="button"
                      data-testid={`order-remove-image-${idx}`}
                      aria-label={`Remove reference image ${idx + 1}`}
                      onClick={e => {
                        e.stopPropagation()
                        setImages(prev => prev.filter((_, i) => i !== idx))
                      }}
                      style={{
                        position: 'absolute',
                        top: 2,
                        right: 2,
                        background: 'rgba(0,0,0,0.7)',
                        border: 'none',
                        borderRadius: '50%',
                        width: 16,
                        height: 16,
                        cursor: 'pointer',
                        color: 'white',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 0,
                      }}
                    >
                      <X size={10} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* URL input toggle/inline */}
            <div style={{ marginTop: 6 }}>
              {!showUrlInput ? (
                <button
                  type="button"
                  onClick={() => setShowUrlInput(true)}
                  data-testid="order-add-image-url-toggle"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'hsl(var(--primary))',
                    fontSize: 11.5,
                    cursor: 'pointer',
                    padding: 0,
                    textDecoration: 'underline',
                  }}
                >
                  + or paste image link / URL
                </button>
              ) : (
                <div style={{ display: 'flex', gap: 6, width: '100%', marginTop: 2 }}>
                  <input
                    type="url"
                    placeholder="https://example.com/reference-sketch.jpg"
                    value={imageUrlInput}
                    onChange={e => setImageUrlInput(e.target.value)}
                    data-testid="order-image-url-input"
                    style={{ ...input, padding: '5px 8px', fontSize: 12, flex: 1 }}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleAddImageUrl()
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleAddImageUrl}
                    data-testid="order-add-image-url-btn"
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: 11, padding: '4px 10px', height: 'auto' }}
                  >
                    Add
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowUrlInput(false)
                      setImageUrlInput('')
                    }}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 4 }}
                  >
                    <X size={14} />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Row 6: Notes */}
          <div>
            <label style={label}>Notes (optional)</label>
            <input
              data-testid="order-notes-input"
              value={form.notes}
              onChange={e => update('notes', e.target.value)}
              style={input}
              placeholder="Special instructions, purity details, karigar instructions..."
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, padding: '14px 20px', borderTop: '1px solid var(--color-border)' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onClose}
            data-testid="order-cancel-btn"
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleSave}
            data-testid="order-submit-btn"
            style={{ display: 'flex', alignItems: 'center', gap: 6 }}
          >
            <Save size={13} /> Create Order
          </button>
        </div>

        {/* Quick Create New Design Modal */}
        {isNewDesignModalOpen && (
          <div style={{ position: 'fixed', inset: 0, zIndex: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.65)' }}>
            <div
              style={{
                background: 'var(--color-card)',
                border: '1px solid var(--color-border)',
                borderRadius: 8,
                padding: 20,
                width: 480,
                maxWidth: '92vw',
                boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Sparkles size={16} style={{ color: '#a855f7' }} /> Add New Design to Catalog
                </div>
                <button
                  type="button"
                  onClick={() => setIsNewDesignModalOpen(false)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleCreateNewDesign} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={label}>Design Code / Number</label>
                    <input
                      placeholder="e.g. DSG-1005"
                      value={newDesignForm.designNumber}
                      onChange={e => setNewDesignForm(prev => ({ ...prev, designNumber: e.target.value }))}
                      style={input}
                    />
                  </div>
                  <div>
                    <label style={label}>Category</label>
                    <select
                      value={newDesignForm.category}
                      onChange={e => setNewDesignForm(prev => ({ ...prev, category: e.target.value }))}
                      style={{ ...input, cursor: 'pointer' }}
                    >
                      <option value="Necklace">Necklace</option>
                      <option value="Ring">Ring</option>
                      <option value="Bangle">Bangle</option>
                      <option value="Earrings">Earrings</option>
                      <option value="Pendant">Pendant</option>
                      <option value="Chain">Chain</option>
                      <option value="Bracelet">Bracelet</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label style={label}>Design Name *</label>
                  <input
                    placeholder="e.g. Royal Antique Bridal Choker"
                    value={newDesignForm.name}
                    onChange={e => setNewDesignForm(prev => ({ ...prev, name: e.target.value }))}
                    style={input}
                    required
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={label}>Metal</label>
                    <select
                      value={newDesignForm.metal}
                      onChange={e => setNewDesignForm(prev => ({ ...prev, metal: e.target.value }))}
                      style={{ ...input, cursor: 'pointer' }}
                    >
                      <option value="Gold">Gold</option>
                      <option value="Silver">Silver</option>
                      <option value="Platinum">Platinum</option>
                    </select>
                  </div>
                  <div>
                    <label style={label}>Purity</label>
                    <select
                      value={newDesignForm.purity}
                      onChange={e => setNewDesignForm(prev => ({ ...prev, purity: e.target.value }))}
                      style={{ ...input, cursor: 'pointer' }}
                    >
                      <option value="22K">22K</option>
                      <option value="18K">18K</option>
                      <option value="14K">14K</option>
                      <option value="24K">24K</option>
                      <option value="925">925 Silver</option>
                      <option value="950">950 Platinum</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={label}>Expected Gross Wt (g)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={newDesignForm.expectedGrossWeight}
                      onChange={e => setNewDesignForm(prev => ({ ...prev, expectedGrossWeight: parseFloat(e.target.value) || 0 }))}
                      style={input}
                    />
                  </div>
                  <div>
                    <label style={label}>Labour / Making (₹/g)</label>
                    <input
                      type="number"
                      value={newDesignForm.laborChargePerGram}
                      onChange={e => setNewDesignForm(prev => ({ ...prev, laborChargePerGram: parseFloat(e.target.value) || 0 }))}
                      style={input}
                    />
                  </div>
                </div>

                <div>
                  <label style={label}>Design Image URL (Optional)</label>
                  <input
                    placeholder="https://.../design.jpg"
                    value={newDesignForm.mainImage}
                    onChange={e => setNewDesignForm(prev => ({ ...prev, mainImage: e.target.value }))}
                    style={input}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setIsNewDesignModalOpen(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm">
                    Save to Catalog & Select
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function CreateProductionOrderModal({
  order,
  item,
  onClose,
  onSuccess,
}: {
  order: Order
  item: SalesOrderItemManufacturingTracking
  onClose: () => void
  onSuccess: () => void
}) {
  const navigate = useNavigate()
  const defaultBom = item.availableBoms.find(b => b.id === item.defaultBomId) || item.availableBoms[0]
  const [selectedBomId, setSelectedBomId] = useState<string>(defaultBom?.id || '')
  const [quantity, setQuantity] = useState<number>(item.remainingQuantity || 1)

  const computedWeight = useMemo(() => {
    const bom = item.availableBoms.find(b => b.id === selectedBomId)
    if (bom && bom.estimatedMetalWeight > 0) {
      return Number(((bom.estimatedMetalWeight * (quantity / (bom.targetQuantity || 1)))).toFixed(3))
    }
    const defaultGross = parseFloat(order.expectedWeight) || 10
    return Number(((defaultGross * (quantity / (item.orderedQuantity || 1)))).toFixed(3))
  }, [selectedBomId, quantity, item, order])

  const [targetWeight, setTargetWeight] = useState<number>(computedWeight)
  useEffect(() => {
    setTargetWeight(computedWeight)
  }, [computedWeight])

  const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'>('HIGH')
  const [startDate, setStartDate] = useState<string>(new Date().toISOString().substring(0, 10))
  const [endDate, setEndDate] = useState<string>(order.deliveryDate ? order.deliveryDate.substring(0, 10) : '')
  const [customerReqs, setCustomerReqs] = useState<string>(
    `Customer Order for ${order.customer}. Sales Order: ${order.orderNo}. Item: ${item.description}`
  )
  const [specialInstructions, setSpecialInstructions] = useState<string>('')
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false)
  const [isGeneratingBom, setIsGeneratingBom] = useState<boolean>(false)

  const effectiveDesignId = item.designId || order.designId
  const effectiveCadModelId = item.cadModelId || order.cadModelId

  const handleGenerateBom = async () => {
    try {
      setIsGeneratingBom(true)
      const newBom = await salesApi.generateBomFromSalesOrderItem(order.id, item.itemId, {
        name: `BOM - ${item.description}`,
        designId: effectiveDesignId,
        cadModelId: effectiveCadModelId,
      })
      toast.success(`BOM ${newBom.bomNumber} generated with auto-calculated raw materials!`)
      setSelectedBomId(newBom.id)
      queryClient.invalidateQueries({ queryKey: ['sales', 'orders', order.id, 'manufacturing-summary'] })
      queryClient.invalidateQueries({ queryKey: ['manufacturing', 'boms'] })
      queryClient.invalidateQueries({ queryKey: ['sales', 'orders'] })
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to generate BOM')
    } finally {
      setIsGeneratingBom(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedBomId) {
      toast.error('Please select an active Bill of Materials (BOM)')
      return
    }
    if (quantity <= 0) {
      toast.error('Quantity must be greater than 0')
      return
    }
    if (quantity > item.remainingQuantity) {
      toast.error(`Quantity cannot exceed remaining unassigned quantity (${item.remainingQuantity})`)
      return
    }

    try {
      setIsSubmitting(true)
      await salesApi.createProductionOrderFromSalesOrder(order.id, {
        salesOrderItemId: item.itemId,
        bomId: selectedBomId,
        quantity,
        targetWeight,
        priority,
        designId: effectiveDesignId,
        cadModelId: effectiveCadModelId,
        plannedStartDate: startDate ? new Date(startDate).toISOString() : undefined,
        plannedEndDate: endDate ? new Date(endDate).toISOString() : undefined,
        customerRequirements: customerReqs,
        specialDesignInstructions: specialInstructions,
      })
      toast.success(`Production Order created for ${quantity} pcs!`)
      onSuccess()
      onClose()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to create production order')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.65)',
        backdropFilter: 'blur(4px)',
      }}
    >
      <div
        data-testid="create-production-order-modal"
        style={{
          background: 'var(--color-card)',
          borderRadius: 12,
          width: 640,
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          border: '1px solid var(--color-border)',
          boxShadow: '0 24px 48px rgba(0,0,0,0.4)',
        }}
      >
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--color-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'hsl(var(--muted))',
          }}
        >
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
              Sales Order → Manufacturing
            </div>
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Factory size={18} style={{ color: '#3b82f6' }} /> Create Production Order
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: 20, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Order & Customer Summary Callout */}
          <div
            style={{
              padding: '12px 14px',
              borderRadius: 8,
              background: 'rgba(59, 130, 246, 0.08)',
              border: '1px solid rgba(59, 130, 246, 0.2)',
              display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr)',
              gap: 10,
              fontSize: 12,
            }}
          >
            <div>
              <div style={{ color: 'var(--color-muted-foreground)', fontSize: 10.5, textTransform: 'uppercase', fontWeight: 600 }}>Sales Order</div>
              <div style={{ fontWeight: 700, color: 'var(--color-foreground)' }}>{order.orderNo}</div>
            </div>
            <div>
              <div style={{ color: 'var(--color-muted-foreground)', fontSize: 10.5, textTransform: 'uppercase', fontWeight: 600 }}>Customer</div>
              <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{order.customer}</div>
            </div>
            <div>
              <div style={{ color: 'var(--color-muted-foreground)', fontSize: 10.5, textTransform: 'uppercase', fontWeight: 600 }}>Item Ordered</div>
              <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{item.orderedQuantity} pcs</div>
            </div>
            <div>
              <div style={{ color: 'var(--color-muted-foreground)', fontSize: 10.5, textTransform: 'uppercase', fontWeight: 600 }}>Available To Allocate</div>
              <div style={{ fontWeight: 700, color: '#3b82f6' }}>{item.remainingQuantity} pcs</div>
            </div>
          </div>

          {/* Product & Item Details */}
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', display: 'block', marginBottom: 4 }}>
              Product / Item Description
            </label>
            <div style={{ padding: '8px 12px', borderRadius: 6, background: 'hsl(var(--muted))', fontSize: 13, fontWeight: 500 }}>
              {item.productName || item.description}
              {item.productSku && <span style={{ marginLeft: 8, color: 'var(--color-muted-foreground)', fontSize: 11 }}>({item.productSku})</span>}
            </div>
          </div>

          {/* BOM Selection */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>
                Bill of Materials (BOM) Recipe <span style={{ color: 'red' }}>*</span>
              </label>
              <button
                type="button"
                onClick={() => navigate('/manufacturing/boms')}
                style={{ background: 'none', border: 'none', color: '#3b82f6', fontSize: 11, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 3 }}
              >
                Manage BOMs <ExternalLink size={10} />
              </button>
            </div>
            {item.availableBoms.length > 0 ? (
              <div>
                <select
                  value={selectedBomId}
                  onChange={e => setSelectedBomId(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-card)',
                    fontSize: 13,
                    color: 'var(--color-foreground)',
                  }}
                  data-testid="bom-select"
                >
                  {item.availableBoms.map(b => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.bomNumber}) — Metal: {b.estimatedMetalWeight}g | Materials: {b.rawMaterialsCount}
                    </option>
                  ))}
                </select>
                {item.availableBoms.length === 1 && (
                  <div style={{ marginTop: 4, fontSize: 11, color: 'hsl(142,65%,55%)', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <CheckCircle2 size={12} /> Auto-matched active BOM for this jewellery product
                  </div>
                )}
              </div>
            ) : (
              <div
                style={{
                  padding: 14,
                  borderRadius: 6,
                  background: 'rgba(239, 68, 68, 0.08)',
                  border: '1px solid rgba(239, 68, 68, 0.25)',
                  fontSize: 12,
                }}
              >
                <div style={{ fontWeight: 600, color: 'hsl(0, 85%, 65%)', marginBottom: 4 }}>No active Bill of Materials (BOM) found</div>
                <div style={{ color: 'var(--color-muted-foreground)', marginBottom: 10 }}>
                  Generate an order-linked BOM recipe directly from this sales item's specifications (metal, purity, stones, wastage).
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleGenerateBom}
                  disabled={isGeneratingBom}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}
                >
                  <Sparkles size={13} /> {isGeneratingBom ? 'Generating BOM...' : 'Generate BOM from Specifications'}
                </button>
              </div>
            )}
          </div>

          {/* Quantity & Target Weight */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', display: 'block', marginBottom: 4 }}>
                Quantity to Manufacture <span style={{ color: 'red' }}>*</span>
              </label>
              <input
                type="number"
                min={1}
                max={item.remainingQuantity}
                value={quantity}
                onChange={e => setQuantity(Math.min(item.remainingQuantity, Math.max(1, Number(e.target.value))))}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-card)',
                  fontSize: 13,
                  color: 'var(--color-foreground)',
                }}
                data-testid="mfg-quantity-input"
              />
              <span style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', marginTop: 2, display: 'block' }}>
                Remaining unassigned: {item.remainingQuantity} pcs
              </span>
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', display: 'block', marginBottom: 4 }}>
                Target Metal Weight (g) <span style={{ color: 'red' }}>*</span>
              </label>
              <input
                type="number"
                step="0.001"
                min={0.001}
                value={targetWeight}
                onChange={e => setTargetWeight(Number(e.target.value))}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-card)',
                  fontSize: 13,
                  color: 'var(--color-foreground)',
                }}
                data-testid="mfg-target-weight-input"
              />
              <span style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', marginTop: 2, display: 'block' }}>
                Proportionally computed from BOM
              </span>
            </div>
          </div>

          {/* Priority & Dates */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 14 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', display: 'block', marginBottom: 4 }}>
                Priority
              </label>
              <select
                value={priority}
                onChange={e => setPriority(e.target.value as any)}
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-card)',
                  fontSize: 13,
                  color: 'var(--color-foreground)',
                }}
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High (Customer Order)</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', display: 'block', marginBottom: 4 }}>
                Planned Start
              </label>
              <input
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '8px 10px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-card)',
                  fontSize: 12.5,
                  color: 'var(--color-foreground)',
                }}
              />
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', display: 'block', marginBottom: 4 }}>
                Target Delivery
              </label>
              <input
                type="date"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '8px 10px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-card)',
                  fontSize: 12.5,
                  color: 'var(--color-foreground)',
                }}
              />
            </div>
          </div>

          {/* Customer Requirements & Instructions */}
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', display: 'block', marginBottom: 4 }}>
              Customer Requirements & Instructions
            </label>
            <textarea
              rows={2}
              value={customerReqs}
              onChange={e => setCustomerReqs(e.target.value)}
              placeholder="E.g. Custom hallmark, specific polish, customer size details..."
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                fontSize: 12.5,
                color: 'var(--color-foreground)',
                fontFamily: 'inherit',
              }}
            />
          </div>

          {/* Special Workshop Instructions */}
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', display: 'block', marginBottom: 4 }}>
              Special Workshop Instructions
            </label>
            <input
              type="text"
              value={specialInstructions}
              onChange={e => setSpecialInstructions(e.target.value)}
              placeholder="E.g. Extra safety margin on prongs, high rhodium finish..."
              style={{
                width: '100%',
                boxSizing: 'border-box',
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                fontSize: 12.5,
                color: 'var(--color-foreground)',
              }}
            />
          </div>

          {/* Footer Actions */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={isSubmitting || !selectedBomId || quantity <= 0}
              data-testid="submit-create-production-order-btn"
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              {isSubmitting ? (
                <>
                  <RefreshCw size={13} className="animate-spin" /> Creating Order...
                </>
              ) : (
                <>
                  <Factory size={13} /> Create Production Order ({quantity} pcs)
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function OrderDetailModal({
  order,
  onClose,
  onRefresh,
  onDelete,
}: {
  order: Order
  onClose: () => void
  onRefresh?: () => void
  onDelete?: (o: Order) => void
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const badgeStyle = getProductTypeBadgeStyle(order.productType)
  const [activeImage, setActiveImage] = useState<string | null>(null)
  const [selectedItemForMfg, setSelectedItemForMfg] = useState<SalesOrderItemManufacturingTracking | null>(null)

  const {
    data: mfgSummary,
    isLoading: isSummaryLoading,
    refetch: refetchSummary,
  } = useSalesOrderManufacturingSummary(order.id)

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.6)',
        backdropFilter: 'blur(3px)',
      }}
    >
      <div
        data-testid="order-detail-modal"
        style={{
          background: 'var(--color-card)',
          borderRadius: 12,
          width: 760,
          maxHeight: '92vh',
          boxShadow: '0 24px 48px rgba(0,0,0,0.3)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          border: '1px solid var(--color-border)',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '20px 24px',
            borderBottom: '1px solid var(--color-border)',
            background: 'hsl(var(--muted))',
          }}
        >
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>
              Sales Order Details
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h2 style={{ fontSize: 20, fontWeight: 800, color: 'var(--color-foreground)', margin: 0 }}>
                {order.orderNo}
              </h2>
              <span
                style={{
                  ...badgeStyle,
                  padding: '2px 10px',
                  borderRadius: 4,
                  fontSize: 12,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                }}
              >
                {order.productType || 'Gold'}
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {order.status !== 'DELIVERED' && (
              <button
                type="button"
                onClick={() => {
                  const firstItem = mfgSummary?.items?.find(i => i.remainingQuantity > 0)
                  if (firstItem) {
                    setSelectedItemForMfg(firstItem)
                  } else if (mfgSummary?.items && mfgSummary.items.length > 0) {
                    toast.info('All items for this order are already allocated.')
                  } else {
                    toast.info('Loading manufacturing summary...')
                  }
                }}
                className="btn btn-primary btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, padding: '4px 12px' }}
                data-testid="header-create-production-order-btn"
                title="Create Production Order for this Jewellery Order"
              >
                <Factory size={13} /> Create Production Order
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={() => onDelete(order)}
                className="btn btn-destructive btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, padding: '4px 10px' }}
              >
                <Trash2 size={13} /> Delete Order
              </button>
            )}
            <button onClick={onClose} aria-label="Close details" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}>
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Content */}
        <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 24, maxHeight: '80vh', overflowY: 'auto' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 24 }}>
            {/* Left Col */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', marginBottom: 4 }}>
                  Customer
                </div>
                <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <User size={14} /> {order.customer}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', marginBottom: 4 }}>
                  Product Type & Item
                </div>
                <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--color-foreground)' }}>
                  {order.item}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4, alignItems: 'center' }}>
                  <span style={{ ...badgeStyle, padding: '2px 8px', borderRadius: 4, fontSize: 11, fontWeight: 700 }}>
                    {order.productType || 'Gold'}
                  </span>
                  {order.designCode && (
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: 4,
                        fontSize: 11,
                        fontWeight: 700,
                        background: 'rgba(168, 85, 247, 0.15)',
                        color: '#a855f7',
                        border: '1px solid rgba(168, 85, 247, 0.3)',
                      }}
                    >
                      Design: {order.designCode}{order.designName ? ` (${order.designName})` : ''}
                    </span>
                  )}
                  {order.cadVersion && (
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: 4,
                        fontSize: 11,
                        fontWeight: 700,
                        background: 'rgba(6, 182, 212, 0.15)',
                        color: '#06b6d4',
                        border: '1px solid rgba(6, 182, 212, 0.3)',
                      }}
                    >
                      CAD v{order.cadVersion}
                    </span>
                  )}
                  {order.size && (
                    <span style={{ fontSize: 11, padding: '2px 6px', borderRadius: 4, background: 'hsl(var(--muted))', color: 'var(--color-foreground)' }}>
                      Size: {order.size}
                    </span>
                  )}
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', marginBottom: 4 }}>
                    Expected Weight
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-foreground)' }}>
                    {order.expectedWeight}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', marginBottom: 4 }}>
                    Order Date
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Calendar size={13} /> {formatDate(order.orderDate)}
                  </div>
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', marginBottom: 4 }}>
                  Expected Delivery Date
                </div>
                <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Calendar size={13} /> {formatDate(order.deliveryDate)}
                </div>
              </div>
              {order.customization && (
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#a855f7', textTransform: 'uppercase', marginBottom: 4 }}>
                    Customer Customization
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--color-foreground)', background: 'rgba(168, 85, 247, 0.08)', padding: '8px 12px', borderRadius: 6, border: '1px solid rgba(168, 85, 247, 0.2)' }}>
                    {order.customization}
                  </div>
                </div>
              )}
              {order.notes && (
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', marginBottom: 4 }}>
                    Notes
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--color-muted-foreground)', background: 'hsl(var(--muted))', padding: '8px 12px', borderRadius: 6 }}>
                    {order.notes}
                  </div>
                </div>
              )}
            </div>

            {/* Right Col: Financials */}
            <div
              style={{
                background: 'hsl(var(--muted))',
                padding: 20,
                borderRadius: 8,
                border: '1px solid var(--color-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
                height: 'fit-content',
              }}
            >
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Payment & Billing Summary
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, color: 'var(--color-muted-foreground)' }}>
                <span>Expected Price:</span>
                <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{fmt(order.expectedPrice)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, color: 'var(--color-muted-foreground)' }}>
                <span>Advance Paid:</span>
                <span style={{ fontWeight: 700, color: 'hsl(142,65%,55%)' }}>{fmt(order.advance)}</span>
              </div>
              <div style={{ height: 1, background: 'var(--color-border)' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15 }}>
                <span style={{ fontWeight: 700, color: 'var(--color-foreground)' }}>Balance Due:</span>
                <span style={{ fontWeight: 800, color: order.balance > 0 ? 'hsl(0,85%,68%)' : 'var(--color-muted-foreground)' }}>
                  {fmt(order.balance)}
                </span>
              </div>
            </div>
          </div>

          {/* Status & Manufacturing Progress */}
          <div style={{ display: 'flex', gap: 24, borderTop: '1px solid var(--color-border)', paddingTop: 20 }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', marginBottom: 8 }}>
                Order Pipeline Status
              </div>
              <select
                value={order.status}
                disabled
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  fontSize: 13.5,
                  fontWeight: 600,
                  color: STATUSES.find(s => s.id === order.status)?.color,
                  border: '1px solid var(--color-border)',
                  borderRadius: 6,
                  outline: 'none',
                  background: 'var(--color-card)',
                }}
              >
                {STATUSES.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', marginBottom: 8 }}>
                Manufacturing Status
              </div>
              {(() => {
                const mfgDetails = getManufacturingStatusDetails(order)
                return (
                  <div
                    data-testid="order-detail-mfg-status"
                    style={{
                      padding: '10px 12px',
                      fontSize: 13.5,
                      fontWeight: 600,
                      color: mfgDetails.color,
                      border: `1px solid ${mfgDetails.border}`,
                      borderRadius: 6,
                      background: mfgDetails.bg,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <Factory size={16} />
                    <span>{mfgDetails.label}</span>
                  </div>
                )
              })()}
            </div>
          </div>

          {/* Manufacturing Traceability & Production Orders Card */}
          <div
            style={{
              borderRadius: 8,
              border: '1px solid var(--color-border)',
              background: 'hsl(var(--muted)/0.3)',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Manufacturing Integration & Traceability
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
                  <Factory size={15} style={{ color: '#3b82f6' }} /> Production Allocation & Tracking
                </div>
              </div>
              {mfgSummary && (
                <span
                  style={{
                    padding: '3px 10px',
                    borderRadius: 999,
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    backgroundColor:
                      mfgSummary.derivedManufacturingStatus === 'MANUFACTURED'
                        ? 'rgba(34, 197, 94, 0.15)'
                        : mfgSummary.derivedManufacturingStatus === 'IN_PRODUCTION'
                          ? 'rgba(99, 102, 241, 0.15)'
                          : mfgSummary.derivedManufacturingStatus === 'PARTIALLY_IN_PRODUCTION'
                            ? 'rgba(59, 130, 246, 0.15)'
                            : mfgSummary.derivedManufacturingStatus === 'PARTIALLY_MANUFACTURED'
                              ? 'rgba(245, 158, 11, 0.15)'
                              : 'rgba(107, 114, 128, 0.15)',
                    color:
                      mfgSummary.derivedManufacturingStatus === 'MANUFACTURED'
                        ? '#22c55e'
                        : mfgSummary.derivedManufacturingStatus === 'IN_PRODUCTION'
                          ? '#6366f1'
                          : mfgSummary.derivedManufacturingStatus === 'PARTIALLY_IN_PRODUCTION'
                            ? '#3b82f6'
                            : mfgSummary.derivedManufacturingStatus === 'PARTIALLY_MANUFACTURED'
                              ? '#f59e0b'
                              : 'var(--color-muted-foreground)',
                    border: '1px solid currentColor',
                  }}
                >
                  {mfgSummary.derivedManufacturingStatus.replaceAll('_', ' ')}
                </span>
              )}
            </div>

            {/* Metric counters */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, 1fr)',
                gap: 10,
                background: 'var(--color-card)',
                padding: '10px 14px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
              }}
            >
              <div>
                <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Ordered</div>
                <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--color-foreground)' }}>
                  {mfgSummary ? mfgSummary.totalOrderedQuantity : 1} pcs
                </div>
              </div>
              <div>
                <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Allocated</div>
                <div style={{ fontSize: 16, fontWeight: 700, color: '#3b82f6' }}>
                  {mfgSummary ? mfgSummary.totalAllocatedQuantity : 0} pcs
                </div>
              </div>
              <div>
                <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Manufactured</div>
                <div style={{ fontSize: 16, fontWeight: 700, color: '#22c55e' }}>
                  {mfgSummary ? mfgSummary.totalManufacturedQuantity : 0} pcs
                </div>
              </div>
              <div>
                <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Remaining</div>
                <div style={{ fontSize: 16, fontWeight: 700, color: (mfgSummary?.totalRemainingQuantity ?? 1) > 0 ? '#f59e0b' : 'var(--color-muted-foreground)' }}>
                  {mfgSummary ? mfgSummary.totalRemainingQuantity : 1} pcs
                </div>
              </div>
            </div>

            {/* Items requiring production */}
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', marginBottom: 8 }}>
                Sales Order Items & Production Orders
              </div>
              {mfgSummary && mfgSummary.items && mfgSummary.items.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {mfgSummary.items.map(item => (
                    <div
                      key={item.itemId}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 6,
                        border: '1px solid var(--color-border)',
                        background: 'var(--color-card)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)' }}>
                          {item.productName || item.description}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <span>Ordered: <strong>{item.orderedQuantity}</strong></span>
                          <span>Allocated: <strong>{item.allocatedQuantity}</strong></span>
                          <span>Remaining: <strong style={{ color: item.remainingQuantity > 0 ? '#f59e0b' : 'inherit' }}>{item.remainingQuantity}</strong></span>
                          {item.availableBoms.length > 0 ? (
                            <span style={{ color: '#22c55e' }}>✓ {item.availableBoms.length} BOM(s) ready</span>
                          ) : (
                            <span style={{ color: '#ef4444' }}>⚠ No BOM</span>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={async () => {
                            try {
                              const newBom = await salesApi.generateBomFromSalesOrderItem(order.id, item.itemId, {
                                name: `BOM - ${item.description}`,
                                designId: order.designId,
                                cadModelId: order.cadModelId,
                              })
                              toast.success(`BOM ${newBom.bomNumber} generated for ${item.description}!`)
                              queryClient.invalidateQueries({ queryKey: ['sales', 'orders', order.id, 'manufacturing-summary'] })
                              queryClient.invalidateQueries({ queryKey: ['manufacturing', 'boms'] })
                              queryClient.invalidateQueries({ queryKey: ['sales', 'orders'] })
                            } catch (err: any) {
                              toast.error(err?.response?.data?.message || err?.message || 'Failed to generate BOM')
                            }
                          }}
                          style={{ fontSize: 11.5, padding: '4px 10px', display: 'flex', alignItems: 'center', gap: 4 }}
                          data-testid={`generate-bom-btn-${item.itemId}`}
                          title="Generate BOM from order specifications"
                        >
                          <Sparkles size={12} /> Generate BOM
                        </button>
                        {item.remainingQuantity > 0 ? (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => setSelectedItemForMfg(item)}
                            style={{ fontSize: 11.5, padding: '4px 10px', display: 'flex', alignItems: 'center', gap: 4 }}
                            data-testid={`create-prod-order-btn-${item.itemId}`}
                          >
                            <Plus size={12} /> Create Production Order
                          </button>
                        ) : (
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 600,
                              color: '#22c55e',
                              padding: '2px 8px',
                              borderRadius: 4,
                              background: 'rgba(34, 197, 94, 0.1)',
                              border: '1px solid rgba(34, 197, 94, 0.25)',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 3,
                            }}
                          >
                            <CheckCircle2 size={11} /> Fully Allocated
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', padding: 8 }}>
                  No items requiring manufacturing.
                </div>
              )}
            </div>

            {/* Linked Production Orders */}
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Linked Production Orders ({mfgSummary?.productionOrders?.length || 0})</span>
                <button
                  type="button"
                  onClick={() => navigate('/manufacturing/orders')}
                  style={{ background: 'none', border: 'none', color: '#3b82f6', fontSize: 11, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 3 }}
                >
                  View in Manufacturing <ArrowUpRight size={11} />
                </button>
              </div>

              {mfgSummary && mfgSummary.productionOrders && mfgSummary.productionOrders.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {mfgSummary.productionOrders.map(mo => (
                    <div
                      key={mo.id}
                      style={{
                        padding: '8px 12px',
                        borderRadius: 6,
                        border: '1px solid var(--color-border)',
                        background: 'var(--color-card)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: 12,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontFamily: 'monospace', fontWeight: 600, color: '#3b82f6' }}>
                          {mo.orderNumber}
                        </span>
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '1px 6px',
                            borderRadius: 4,
                            background: mo.status === 'COMPLETED' ? 'rgba(34, 197, 94, 0.15)' : 'rgba(59, 130, 246, 0.15)',
                            color: mo.status === 'COMPLETED' ? '#22c55e' : '#3b82f6',
                          }}
                        >
                          {mo.status}
                        </span>
                        {mo.bomName && (
                          <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>
                            BOM: {mo.bomName}
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, color: 'var(--color-muted-foreground)', fontSize: 11 }}>
                        <span>Qty: <strong>{mo.quantity} pcs</strong></span>
                        <span>Target: <strong>{mo.targetWeight} g</strong></span>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => navigate('/manufacturing/orders')}
                          style={{ fontSize: 10.5, padding: '2px 6px' }}
                        >
                          Open Order
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', fontStyle: 'italic', padding: 8 }}>
                  No production orders created yet. Click "+ Create Production Order" above to initiate workshop production.
                </div>
              )}
            </div>
          </div>

          {/* Design Images */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', marginBottom: 8 }}>
              Design References {order.images && order.images.length > 0 && `(${order.images.length})`}
            </div>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }} data-testid="order-detail-images">
              {order.images && order.images.length > 0 ? (
                order.images.map((img, i) => (
                  <div
                    key={i}
                    onClick={() => setActiveImage(img)}
                    data-testid={`order-detail-image-${i}`}
                    title="Click to view full size"
                    style={{
                      width: 80,
                      height: 80,
                      borderRadius: 6,
                      border: '1px solid var(--color-border)',
                      overflow: 'hidden',
                      cursor: 'pointer',
                      boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
                      transition: 'transform 0.15s',
                    }}
                  >
                    <img src={img} alt={`Design Reference ${i + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                ))
              ) : (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    color: 'var(--color-muted-foreground)',
                    fontSize: 12,
                  }}
                >
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 6,
                      border: '1px dashed var(--color-border)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--color-muted-foreground)',
                    }}
                  >
                    <ImageIcon size={20} />
                  </div>
                  <span>No reference images attached</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Full Image Preview Lightbox */}
        {activeImage && (
          <div
            data-testid="order-image-lightbox"
            onClick={() => setActiveImage(null)}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 2000,
              background: 'rgba(0,0,0,0.85)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 24,
            }}
          >
            <div style={{ position: 'relative', maxWidth: '90vw', maxHeight: '90vh' }} onClick={e => e.stopPropagation()}>
              <img
                src={activeImage}
                alt="Enlarged Reference Preview"
                style={{
                  maxWidth: '100%',
                  maxHeight: '85vh',
                  borderRadius: 8,
                  boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
                  objectFit: 'contain',
                }}
              />
              <button
                type="button"
                onClick={() => setActiveImage(null)}
                aria-label="Close image preview"
                style={{
                  position: 'absolute',
                  top: -12,
                  right: -12,
                  background: 'hsl(var(--card))',
                  border: '1px solid var(--color-border)',
                  borderRadius: '50%',
                  width: 32,
                  height: 32,
                  cursor: 'pointer',
                  color: 'var(--color-foreground)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X size={16} />
              </button>
            </div>
          </div>
        )}

        {/* Create Production Order Modal */}
        {selectedItemForMfg && (
          <CreateProductionOrderModal
            order={order}
            item={selectedItemForMfg}
            onClose={() => setSelectedItemForMfg(null)}
            onSuccess={() => {
              refetchSummary()
              onRefresh?.()
            }}
          />
        )}
      </div>
    </div>
  )
}
