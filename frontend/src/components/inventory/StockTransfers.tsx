import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  Building2,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  FileText,
  Filter,
  Inbox,
  Info,
  Layers,
  Package,
  PackageCheck,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Truck,
  X,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  useApproveTransfer,
  useAllocateTransfer,
  useMarkReadyForDispatch,
  useCancelTransfer,
  useDispatchTransfer,
  useEligibleTransferBranches,
  useInventoryItem,
  useInventoryItems,
  useReceiveTransfer,
  useRejectTransfer,
  useRequestTransfer,
  useStockTransfer,
  useStockTransferSummary,
  useStockTransfers,
  type InventoryItem,
  type StockTransfer,
} from '@/api/inventoryApi'
import { useWarehouses, useWarehouseLocations, useCreateWarehouse, type Warehouse } from '@/api/warehouseApi'
import { useAuth, useHasPermission } from '@/store/AuthContext'
import { useBranchContext } from '@/store/BranchContext'
import { StickyTableContainer } from '@/components/ui/StickyTableContainer'

type TransferAction = 'approve' | 'dispatch' | 'receive' | 'reject' | 'cancel'
type TransferPermission = 'approve' | 'reject' | 'dispatch' | 'receive' | 'cancel'
type TransferType = 'INTRA_BRANCH' | 'INTER_BRANCH' | 'ACCEPTED_STOCK'
type ViewTab = 'ALL' | 'ACCEPTED_STOCK' | 'INCOMING' | 'OUTGOING' | 'IN_TRANSIT' | 'RECEIVED' | 'HISTORY'

interface TransferTabReadState {
  acknowledgedCounts: Record<string, number>
  readItemKeys: string[]
}

export function getTransferQuantities(transfer: StockTransfer) {
  const items = transfer.items || []
  let requestedQty = 0
  let requestedWeight = 0
  let allocatedQty = 0
  let allocatedWeight = 0

  for (const item of items) {
    const qty = Number(item.quantity || 0)
    const wt = Number(item.grossWeight || 0)
    requestedQty += qty
    requestedWeight += wt
    if (item.inventoryItemId || item.status === 'RESERVED' || item.status === 'TRANSFERRED' || item.status === 'RECEIVED') {
      allocatedQty += qty
      allocatedWeight += wt
    }
  }

  const remainingQty = Math.max(0, requestedQty - allocatedQty)
  const remainingWeight = Math.max(0, Number((requestedWeight - allocatedWeight).toFixed(4)))

  return {
    requestedQty,
    requestedWeight,
    allocatedQty,
    allocatedWeight,
    remainingQty,
    remainingWeight,
    isFullyAllocated: remainingQty === 0 && requestedQty > 0,
  }
}

export interface RequestedTransferItem {
  id: string
  inventoryItemId?: string
  productId?: string
  sku: string
  name: string
  metalType?: string
  purity?: string
  quantity: number
  grossWeight: number
  netWeight?: number
  fineWeight?: number
  notes?: string
}

const card: React.CSSProperties = {
  background: 'var(--color-card)',
  border: '1px solid color-mix(in srgb, var(--color-border) 80%, transparent)',
  borderRadius: 12,
  padding: 16,
  boxShadow: '0 1px 3px 0 rgba(0, 0, 0, 0.05)',
}

const field: React.CSSProperties = {
  width: '100%',
  minWidth: 0,
  minHeight: 38,
  padding: '8px 12px',
  border: '1px solid var(--color-border)',
  borderRadius: 8,
  background: 'var(--color-background)',
  color: 'var(--color-foreground)',
  font: 'inherit',
  fontSize: 13,
  transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
}

const th: React.CSSProperties = {
  padding: '10px 14px',
  textAlign: 'left',
  whiteSpace: 'nowrap',
  fontSize: 11,
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  color: 'var(--color-muted-foreground)',
  background: 'color-mix(in srgb, var(--color-muted) 50%, var(--color-card))',
  borderBottom: '1px solid var(--color-border)',
}

function branchLabel(warehouse?: Warehouse) {
  return warehouse?.branch?.name || 'Company-wide'
}

function locationLabel(location?: { zone?: string | null; rack?: string | null; bin?: string } | null) {
  return location ? [location.zone, location.rack, location.bin].filter(Boolean).join(' / ') : 'No bin'
}

function dateLabel(value?: string | null) {
  if (!value) return '—'
  return new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
}

function weight(value: number | string | undefined) {
  return `${Number(value ?? 0).toFixed(3)} g`
}

function statusStyle(status: string) {
  const success = ['APPROVED', 'ACCEPTED', 'RECEIVED'].includes(status)
  const danger = ['REJECTED', 'CANCELLED'].includes(status)
  const transit = status === 'TRANSFERRED' || status === 'IN_TRANSIT'
  const color = success ? 'hsl(142, 65%, 38%)' : danger ? 'hsl(var(--destructive))' : transit ? 'hsl(var(--primary))' : '#a65d00'
  return { color, background: `color-mix(in srgb, ${color} 12%, var(--color-card))` }
}

function isTransferActionAllowed(transfer: StockTransfer, action: TransferPermission, fallback: boolean) {
  return transfer.actionPermissions?.[action] ?? fallback
}

export function getInterBranchRole({
  isInter,
  userBranchId,
  sourceBranchId,
  destBranchId,
  viewTab,
  transferredByUserId,
  userId,
}: {
  isInter: boolean
  userBranchId?: string | null
  sourceBranchId?: string | null
  destBranchId?: string | null
  viewTab: ViewTab
  transferredByUserId?: string | null
  userId?: string | null
}): { isInterSender: boolean; isInterReceiver: boolean } {
  if (!isInter) {
    return { isInterSender: false, isInterReceiver: false }
  }

  const hasRealBranch = Boolean(userBranchId && userBranchId !== '__all__' && userBranchId !== '__company__')
  const isSenderBranch = Boolean(hasRealBranch && destBranchId && userBranchId === destBranchId)
  const isReceiverBranch = Boolean(hasRealBranch && sourceBranchId && userBranchId === sourceBranchId)
  const isDispatcher = Boolean(userId && transferredByUserId && userId === transferredByUserId)

  // 1. Explicit Tab Views
  if (viewTab === 'OUTGOING') {
    // Strictly Requesting Branch (Receiver)
    return { isInterSender: false, isInterReceiver: true }
  }
  if (viewTab === 'INCOMING' || viewTab === 'ACCEPTED_STOCK') {
    // Strictly Supplying Branch (Sender)
    return { isInterSender: true, isInterReceiver: false }
  }

  // 2. Active Branch Context
  if (isSenderBranch && !isReceiverBranch) {
    return { isInterSender: true, isInterReceiver: false }
  }
  if (isReceiverBranch && !isSenderBranch) {
    return { isInterSender: false, isInterReceiver: true }
  }

  // 3. Dispatcher who transferred stock (for transit status)
  if (isDispatcher) {
    return { isInterSender: true, isInterReceiver: false }
  }

  // 4. Missing or non-participating branch context: safe no-privileged-action state
  return { isInterSender: false, isInterReceiver: false }
}

/**
 * Evaluates whether an authoritative, complete allocation has been saved on the backend:
 * 1. sourceWarehouseId is assigned.
 * 2. Transfer contains line items.
 * 3. Every single line item has inventoryItemId assigned and is in RESERVED status (or has inventoryItem object).
 */
export function isBackendAllocationComplete(transfer: StockTransfer | null | undefined): boolean {
  if (!transfer) return false
  if (!transfer.sourceWarehouseId) return false
  const items = transfer.items || []
  if (items.length === 0) return false
  return items.every(item => Boolean(item.inventoryItemId) && (item.status === 'RESERVED' || item.status === 'ALLOCATED' || item.inventoryItem != null))
}

/**
 * Checks if the current in-modal form allocation differs from the backend saved state in preparingTransfer.
 * If the supplying warehouse or any line item allocation has been modified, added, or removed, returns true.
 */
export function isAllocationStateDirty(
  transfer: StockTransfer | null | undefined,
  currentWarehouseId: string,
  currentLineAllocations: Map<string, string>,
): boolean {
  if (!transfer) return false
  const savedWarehouseId = transfer.sourceWarehouseId || ''
  if (currentWarehouseId !== savedWarehouseId) return true

  const items = transfer.items || []
  if (currentLineAllocations.size !== items.length) return true

  for (const item of items) {
    if (!item.inventoryItemId) return true
    if (currentLineAllocations.get(item.id) !== item.inventoryItemId) return true
  }

  return false
}

export function StockTransfers() {
  const { user } = useAuth()
  const { activeBranchId, activeBranch, branches: authorizedUserBranches, isOrgAdmin } = useBranchContext()
  const canTransfer = useHasPermission('inventory:transfer')
  const canApprove = useHasPermission('inventory:approve')

  // Top-level views & filters
  const [viewTab, setViewTab] = useState<ViewTab>('ALL')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [typeFilter, setTypeFilter] = useState<string>('')
  const [sourceWarehouseId, setSourceWarehouseId] = useState('')
  const [destWarehouseId, setDestWarehouseId] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [overdue, setOverdue] = useState(false)
  const [page, setPage] = useState(1)

  // Creation modal state
  const [showCreate, setShowCreate] = useState(false)
  const [formTransferType, setFormTransferType] = useState<TransferType>('INTRA_BRANCH')
  const [directDispatch, setDirectDispatch] = useState(false)
  const [sourceBranchId, setSourceBranchId] = useState('')
  const [destBranchId, setDestBranchId] = useState('')
  const [formSourceWarehouseId, setFormSourceWarehouseId] = useState('')
  const [formDestWarehouseId, setFormDestWarehouseId] = useState('')
  const [sourceLocationId, setSourceLocationId] = useState('')
  const [destLocationId, setDestLocationId] = useState('')
  const [itemSearch, setItemSearch] = useState('')
  const [itemPage, setItemPage] = useState(1)
  const [selectedItems, setSelectedItems] = useState<Map<string, InventoryItem>>(new Map())
  const [looseTransfers, setLooseTransfers] = useState<Map<string, { quantity: string; grossWeight: string }>>(new Map())
  const [inspectedItemId, setInspectedItemId] = useState<string | undefined>(undefined)
  const [requestedItems, setRequestedItems] = useState<RequestedTransferItem[]>([])
  const [reason, setReason] = useState('')
  const [expectedArrivalAt, setExpectedArrivalAt] = useState('')
  const [notes, setNotes] = useState('')
  const [isCustomDestWarehouse, setIsCustomDestWarehouse] = useState(false)
  const [customDestWarehouseName, setCustomDestWarehouseName] = useState('')
  const hasAutoInitializedRef = useRef(false)

  // Preparation & allocation state
  const [preparingTransfer, setPreparingTransfer] = useState<StockTransfer | null>(null)
  const [prepWarehouseId, setPrepWarehouseId] = useState('')
  const [lineAllocations, setLineAllocations] = useState<Map<string, string>>(new Map()) // lineId -> inventoryItemId
  const [inspectedPrepItemId, setInspectedPrepItemId] = useState<string | undefined>(undefined)
  const [prepItemSearch, setPrepItemSearch] = useState('')
  const [modalAcceptedSearch, setModalAcceptedSearch] = useState('')
  const [acceptedStatusFilter, setAcceptedStatusFilter] = useState('ALL')

  // Action & details state
  const [selectedTransfer, setSelectedTransfer] = useState<StockTransfer | null>(null)
  const [confirmAction, setConfirmAction] = useState<{ type: TransferAction; transfer: StockTransfer } | null>(null)
  const [approvalWarehouseId, setApprovalWarehouseId] = useState('')
  const [actionReason, setActionReason] = useState('')
  const [discrepancyNotes, setDiscrepancyNotes] = useState('')
  const [receivedQuantities, setReceivedQuantities] = useState<Record<string, string>>({})
  const [damagedQuantities, setDamagedQuantities] = useState<Record<string, string>>({})

  // Compute query filters based on current tab and manual filters
  const filters = useMemo(() => {
    let resolvedStatus = status
    let resolvedDirection: string | undefined
    let resolvedTransferType = typeFilter

    if (viewTab === 'ACCEPTED_STOCK') {
      resolvedTransferType = 'INTER_BRANCH'
      if (!resolvedStatus) {
        resolvedStatus = 'APPROVED,ACCEPTED,PREPARING,READY_FOR_DISPATCH'
      }
    } else if (viewTab === 'INCOMING') {
      resolvedDirection = 'INCOMING'
      if (!resolvedStatus) resolvedStatus = 'REQUESTED'
      resolvedTransferType = 'INTER_BRANCH'
    } else if (viewTab === 'OUTGOING') {
      resolvedDirection = 'OUTGOING'
      if (!resolvedStatus) resolvedStatus = 'REQUESTED'
    } else if (viewTab === 'IN_TRANSIT') {
      if (!resolvedStatus) {
        resolvedStatus = 'IN_TRANSIT,TRANSFERRED'
      }
    } else if (viewTab === 'RECEIVED') {
      if (!resolvedStatus) {
        resolvedStatus = 'RECEIVED'
      }
    } else if (viewTab === 'HISTORY') {
      if (!resolvedStatus) {
        resolvedStatus = 'RECEIVED,REJECTED,CANCELLED'
      }
    }

    return {
      page: String(page),
      limit: '25',
      ...(search.trim() ? { search: search.trim() } : {}),
      ...(resolvedStatus ? { status: resolvedStatus } : {}),
      ...(resolvedTransferType ? { transferType: resolvedTransferType } : {}),
      ...(resolvedDirection ? { direction: resolvedDirection } : {}),
      ...(sourceWarehouseId ? { sourceWarehouseId } : {}),
      ...(destWarehouseId ? { destWarehouseId } : {}),
      ...(from ? { from: new Date(`${from}T00:00:00`).toISOString() } : {}),
      ...(to ? { to: new Date(`${to}T23:59:59.999`).toISOString() } : {}),
      ...(activeBranchId && activeBranchId !== '__company__' && activeBranchId !== '__all__' ? { branchId: activeBranchId } : {}),
      ...(overdue ? { overdue: 'true' } : {}),
    }
  }, [page, search, status, typeFilter, sourceWarehouseId, destWarehouseId, from, to, overdue, viewTab, activeBranchId])

  const { data: transferPage, isLoading, isError, error, refetch: refetchTransfers } = useStockTransfers(filters)
  const { data: metrics, isLoading: metricsLoading, isError: metricsError, refetch: refetchMetrics } = useStockTransferSummary()
  const refetch = async () => {
    await Promise.all([refetchTransfers(), refetchMetrics()])
  }
  const { data: warehouses = [], isLoading: warehousesLoading, isError: warehousesError, error: warehouseError } = useWarehouses()

  // Accepted transfers query for modal Option 3 (Transfer Accepted Stock)
  const { data: acceptedTransfersPage, isLoading: acceptedTransfersLoading } = useStockTransfers({
    transferType: 'INTER_BRANCH',
    status: 'APPROVED,ACCEPTED,PREPARING,READY_FOR_DISPATCH',
    limit: '100',
  })

  // Unread badge & viewed details state tracking
  const storageKey = `jewelos_transfers_read_${user?.id || 'anon'}_${activeBranchId || 'all'}`
  const [readState, setReadState] = useState<TransferTabReadState>(() => {
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw) return JSON.parse(raw)
    } catch {}
    return { acknowledgedCounts: {}, readItemKeys: [] }
  })

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw) {
        setReadState(JSON.parse(raw))
        return
      }
    } catch {}
    setReadState({ acknowledgedCounts: {}, readItemKeys: [] })
  }, [storageKey])

  const getTabTotal = (tabId: string): number => {
    if (tabId === 'ACCEPTED_STOCK') {
      return metrics?.approved ?? (acceptedTransfersPage?.meta?.total ?? acceptedTransfersPage?.items?.length ?? 0)
    }
    if (tabId === 'INCOMING') {
      return metrics?.incomingRequested ?? 0
    }
    if (tabId === 'OUTGOING') {
      return metrics?.outgoingRequested ?? 0
    }
    if (tabId === 'IN_TRANSIT') {
      return metrics?.inTransit ?? 0
    }
    if (tabId === 'RECEIVED') {
      return metrics?.received ?? 0
    }
    return 0
  }

  const getUnreadCount = (tabId: string): number => {
    // Current active tab is being actively viewed by user - indication badge is removed
    if (viewTab === tabId) return 0
    const total = getTabTotal(tabId)
    const acknowledged = readState.acknowledgedCounts[tabId]
    if (acknowledged === undefined) {
      return total
    }
    return Math.max(0, total - acknowledged)
  }

  const acknowledgeTab = (tabId: string) => {
    if (tabId === 'ALL' || tabId === 'HISTORY') return
    const total = getTabTotal(tabId)
    setReadState(prev => {
      const updated = {
        ...prev,
        acknowledgedCounts: {
          ...prev.acknowledgedCounts,
          [tabId]: Math.max(prev.acknowledgedCounts[tabId] ?? 0, total),
        },
      }
      try {
        localStorage.setItem(storageKey, JSON.stringify(updated))
      } catch {}
      return updated
    })
  }

  // Automatically acknowledge active tab and mark visible items as read
  useEffect(() => {
    if (viewTab === 'ALL' || viewTab === 'HISTORY') return

    const total = getTabTotal(viewTab)
    const currentItemKeys = (transferPage?.items || []).map(t => `${t.id}_${t.status}`)

    setReadState(prev => {
      const prevAck = prev.acknowledgedCounts[viewTab] ?? 0
      const existingKeySet = new Set(prev.readItemKeys)
      const newKeys = currentItemKeys.filter(k => !existingKeySet.has(k))

      if (prevAck >= total && newKeys.length === 0) {
        return prev
      }

      const updated = {
        ...prev,
        acknowledgedCounts: {
          ...prev.acknowledgedCounts,
          [viewTab]: Math.max(prevAck, total),
        },
        readItemKeys: [...prev.readItemKeys, ...newKeys],
      }

      try {
        localStorage.setItem(storageKey, JSON.stringify(updated))
      } catch {}

      return updated
    })
  }, [viewTab, metrics, transferPage?.items, storageKey])

  const handleSelectTransfer = (transfer: StockTransfer) => {
    setSelectedTransfer(transfer)
    const key = `${transfer.id}_${transfer.status}`
    setReadState(prev => {
      if (prev.readItemKeys.includes(key)) return prev
      const updated = {
        ...prev,
        readItemKeys: [...prev.readItemKeys, key],
      }
      try {
        localStorage.setItem(storageKey, JSON.stringify(updated))
      } catch {}
      return updated
    })
  }

  // Stock items in preparation warehouse
  const {
    data: prepStockData,
    isLoading: prepStockLoading,
    isFetching: prepStockFetching,
  } = useInventoryItems(
    prepWarehouseId ? { warehouseId: prepWarehouseId, status: 'IN_STOCK', eligibleOnly: 'true', limit: '200' } : undefined,
    { enabled: Boolean(prepWarehouseId) },
  )

  const {
    data: inspectedItemDetail,
    isLoading: inspectedItemLoading,
    isFetching: inspectedItemFetching,
    error: inspectedItemErrorValue,
  } = useInventoryItem(inspectedItemId)

  const {
    data: inspectedPrepDetail,
    isLoading: inspectedPrepLoading,
  } = useInventoryItem(inspectedPrepItemId)

  const itemsQueryParams = useMemo(() => {
    if (formTransferType === 'INTER_BRANCH') {
      if (!destBranchId) return null
      return {
        page: String(itemPage),
        branchId: destBranchId,
        status: 'IN_STOCK',
        eligibleOnly: 'true',
        limit: '200',
        ...(itemSearch.trim() ? { search: itemSearch.trim() } : {}),
      }
    }
    if (!formSourceWarehouseId) return null
    return {
      page: String(itemPage),
      warehouseId: formSourceWarehouseId,
      status: 'IN_STOCK',
      eligibleOnly: 'true',
      limit: '200',
      ...(itemSearch.trim() ? { search: itemSearch.trim() } : {}),
    }
  }, [formTransferType, destBranchId, formSourceWarehouseId, itemPage, itemSearch])

  const {
    data: sourceItems,
    isLoading: itemsLoading,
    isFetching: itemsFetching,
    isError: itemsError,
    error: itemsErrorValue,
  } = useInventoryItems(
    itemsQueryParams ?? undefined,
    { enabled: Boolean(itemsQueryParams) },
  )

  const transferDetails = useStockTransfer(selectedTransfer?.id)
  const requestMutation = useRequestTransfer()
  const approveMutation = useApproveTransfer()
  const allocateMutation = useAllocateTransfer()
  const markReadyMutation = useMarkReadyForDispatch()
  const dispatchMutation = useDispatchTransfer()
  const receiveMutation = useReceiveTransfer()
  const rejectMutation = useRejectTransfer()
  const cancelMutation = useCancelTransfer()
  const createWarehouseMutation = useCreateWarehouse()

  const actionPending = approveMutation.isPending || allocateMutation.isPending || markReadyMutation.isPending || dispatchMutation.isPending || receiveMutation.isPending || rejectMutation.isPending || cancelMutation.isPending

  // Item counts per warehouse from authoritative warehouse records
  const warehouseItemCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const w of warehouses) {
      if (w._count?.inventoryItems !== undefined) {
        counts.set(w.id, w._count.inventoryItems)
      }
    }
    return counts
  }, [warehouses])

  function getWarehouseItemCount(warehouseId: string): number {
    return warehouseItemCounts.get(warehouseId) ?? 0
  }

  // Strictly active, authorized warehouses from backend database (zero hardcoded or synthetic fallbacks)
  const activeWarehouses = useMemo(() => {
    const list = warehouses.filter(warehouse => !warehouse.status || warehouse.status === 'ACTIVE')

    // Deduplicate warehouses by normalized name and branch, preferring highest item count
    const uniqueMap = new Map<string, Warehouse>()
    for (const wh of list) {
      const key = `${wh.name.trim().toLowerCase()}__${wh.branchId || '__company__'}`
      const existing = uniqueMap.get(key)
      if (!existing) {
        uniqueMap.set(key, wh)
      } else {
        const whCount = warehouseItemCounts.get(wh.id) ?? (wh._count?.inventoryItems ?? 0)
        const existingCount = warehouseItemCounts.get(existing.id) ?? (existing._count?.inventoryItems ?? 0)
        if (whCount > existingCount) {
          uniqueMap.set(key, wh)
        }
      }
    }

    return Array.from(uniqueMap.values())
  }, [warehouses, warehouseItemCounts])

  const userBranchId = activeBranchId || user?.branchId || ''

  const branches = useMemo(() => {
    const branchMap = new Map<string, { id: string; name: string; code?: string }>()
    for (const b of authorizedUserBranches) {
      branchMap.set(b.id, { id: b.id, name: b.name, code: b.code })
    }
    for (const warehouse of activeWarehouses) {
      const bId = warehouse.branchId ?? '__company__'
      if (!branchMap.has(bId)) {
        branchMap.set(bId, { id: bId, name: branchLabel(warehouse) })
      }
    }
    return Array.from(branchMap.values())
  }, [authorizedUserBranches, activeWarehouses])

  const effectiveSourceBranchId = useMemo(() => {
    const isRealBranch = (id?: string | null) => Boolean(id && id !== '__company__' && id !== '__all__')

    // For organization administrators, activeBranchId or selected sourceBranchId is valid
    if (isOrgAdmin && isRealBranch(activeBranchId)) return activeBranchId!
    if (isOrgAdmin && isRealBranch(sourceBranchId) && branches.some(b => b.id === sourceBranchId)) return sourceBranchId

    // For branch-scoped users, strictly ensure source branch is an authorized branch
    if (isRealBranch(activeBranchId) && authorizedUserBranches.some(b => b.id === activeBranchId)) {
      return activeBranchId!
    }
    if (isRealBranch(user?.branchId) && authorizedUserBranches.some(b => b.id === user.branchId)) {
      return user.branchId!
    }
    if (authorizedUserBranches.length > 0) {
      return authorizedUserBranches[0].id
    }
    if (isRealBranch(user?.branchId)) {
      return user.branchId!
    }
    if (isRealBranch(sourceBranchId) && branches.some(b => b.id === sourceBranchId)) {
      return sourceBranchId
    }
    const realBranch = branches.find(b => isRealBranch(b.id))
    return realBranch ? realBranch.id : ''
  }, [isOrgAdmin, activeBranchId, sourceBranchId, branches, authorizedUserBranches, user?.branchId])

  const effectiveUserBranchId = userBranchId || effectiveSourceBranchId || ''

  const eligibleBranchesParams = useMemo(() => {
    return effectiveSourceBranchId ? { currentBranchId: effectiveSourceBranchId } : undefined
  }, [effectiveSourceBranchId])

  const {
    data: serverEligibleBranches = [],
    isLoading: destBranchesLoading,
    isError: destBranchesError,
    refetch: refetchDestBranches,
  } = useEligibleTransferBranches(eligibleBranchesParams)

  const destBranches = useMemo(() => {
    const map = new Map<string, { id: string; name: string; code?: string; status?: string }>()
    // 1. Authoritative server-scoped eligible branches
    for (const b of serverEligibleBranches) {
      map.set(b.id, { id: b.id, name: b.name, code: b.code, status: b.status })
    }
    // 2. Authorized user branches from global BranchContext
    for (const b of authorizedUserBranches) {
      if (!map.has(b.id)) {
        map.set(b.id, { id: b.id, name: b.name, code: b.code, status: b.status })
      }
    }
    // 3. Fallback: branches derived from activeWarehouses (preserves unit test mocks)
    for (const warehouse of activeWarehouses) {
      const bId = warehouse.branchId ?? (warehouse.branch?.id ?? '')
      if (bId && bId !== '__company__' && !map.has(bId)) {
        map.set(bId, { id: bId, name: branchLabel(warehouse), code: warehouse.code, status: warehouse.status })
      }
    }
    return Array.from(map.values())
  }, [serverEligibleBranches, authorizedUserBranches, activeWarehouses])

  const filteredDestBranches = useMemo(() => {
    return destBranches.filter(b => (!effectiveSourceBranchId || b.id !== effectiveSourceBranchId) && (!b.status || b.status === 'ACTIVE'))
  }, [destBranches, effectiveSourceBranchId])

  const sourceBranches = branches

  const requestingBranchName = useMemo(() => {
    const matched = authorizedUserBranches.find(b => b.id === effectiveSourceBranchId)
      || destBranches.find(b => b.id === effectiveSourceBranchId)
      || branches.find(b => b.id === effectiveSourceBranchId)
    if (matched?.name) return matched.name
    if (activeBranch?.id === effectiveSourceBranchId && activeBranch?.name) return activeBranch.name
    if (user?.branchName && user?.branchId === effectiveSourceBranchId) return user.branchName
    return activeBranch?.name || user?.branchName || (branches[0]?.name || 'Our Branch')
  }, [authorizedUserBranches, destBranches, branches, effectiveSourceBranchId, activeBranch, user])

  // In Same-Branch transfer: both warehouses belong to effectiveSourceBranchId
  // In Inter-Branch transfer: source warehouses belong to effectiveSourceBranchId, dest warehouses belong to destBranchId
  const sourceWarehouses = useMemo(() => {
    const targetBranch = effectiveSourceBranchId
    let list = activeWarehouses
    if (targetBranch && targetBranch !== '__all__') {
      list = list.filter(warehouse => (warehouse.branchId ?? '__company__') === targetBranch)
    }

    // Sort warehouses: warehouses with items first (descending by item count), then alphabetically by name
    return [...list].sort((a, b) => {
      const countA = warehouseItemCounts.get(a.id) ?? (a._count?.inventoryItems ?? 0)
      const countB = warehouseItemCounts.get(b.id) ?? (b._count?.inventoryItems ?? 0)
      if (countA !== countB) {
        return countB - countA // Descending: warehouses with stock first
      }
      return a.name.localeCompare(b.name)
    })
  }, [activeWarehouses, effectiveSourceBranchId, warehouseItemCounts])

  const destWarehouses = useMemo(() => {
    const targetBranch = formTransferType === 'INTRA_BRANCH' ? effectiveSourceBranchId : destBranchId
    const candidates = activeWarehouses.filter(warehouse => !formSourceWarehouseId || warehouse.id !== formSourceWarehouseId)
    let list = candidates
    if (targetBranch && targetBranch !== '__all__') {
      list = candidates.filter(warehouse => (warehouse.branchId ?? '__company__') === targetBranch)
    }
    return [...list].sort((a, b) => a.name.localeCompare(b.name))
  }, [activeWarehouses, formTransferType, effectiveSourceBranchId, destBranchId, formSourceWarehouseId])

  function handleSourceBranchChange(branchId: string) {
    setSourceBranchId(branchId)
    if (formTransferType === 'INTRA_BRANCH') {
      setDestBranchId(branchId)
    }
    if (branchId && formSourceWarehouseId) {
      const currentWh = activeWarehouses.find(w => w.id === formSourceWarehouseId)
      if (currentWh && (currentWh.branchId ?? '__company__') !== branchId) {
        setFormSourceWarehouseId('')
        setSourceLocationId('')
        setSelectedItems(new Map())
        setLooseTransfers(new Map())
        setInspectedItemId(undefined)
        setItemSearch('')
        setItemPage(1)
      }
    }
    if (branchId && formDestWarehouseId && formDestWarehouseId !== '__custom__') {
      const currentDestWh = activeWarehouses.find(w => w.id === formDestWarehouseId)
      if (formTransferType === 'INTRA_BRANCH' && currentDestWh && (currentDestWh.branchId ?? '__company__') !== branchId) {
        setFormDestWarehouseId('')
        setDestLocationId('')
      }
    }
  }

  function handleSourceWarehouseChange(warehouseId: string) {
    setFormSourceWarehouseId(warehouseId)
    setSourceLocationId('')
    // Always clear previously selected products, fetched details, search, and overrides on warehouse switch
    setSelectedItems(new Map())
    setLooseTransfers(new Map())
    setInspectedItemId(undefined)
    setItemSearch('')
    setItemPage(1)
    if (warehouseId) {
      const wh = activeWarehouses.find(w => w.id === warehouseId)
      if (wh) {
        const bId = wh.branchId ?? '__company__'
        setSourceBranchId(bId)
        if (formTransferType === 'INTRA_BRANCH') {
          setDestBranchId(bId)
          if (formDestWarehouseId === warehouseId) {
            const nextDest = activeWarehouses.find(w => (w.branchId ?? '__company__') === bId && w.id !== warehouseId)
            setFormDestWarehouseId(nextDest?.id || '')
            setDestLocationId('')
          }
        }
      }
    }
  }

  function handleDestBranchChange(branchId: string) {
    setDestBranchId(branchId)
    // Clear requested items, search, and inspected item details when switching supplying branch
    setRequestedItems([])
    setInspectedItemId(undefined)
    setItemSearch('')
    setItemPage(1)
    setFormDestWarehouseId('')
    setDestLocationId('')
  }

  function handleDestWarehouseChange(warehouseId: string) {
    if (warehouseId === '__custom__') {
      setIsCustomDestWarehouse(true)
      setFormDestWarehouseId('__custom__')
      setDestLocationId('')
      return
    }
    setIsCustomDestWarehouse(false)
    setCustomDestWarehouseName('')
    setFormDestWarehouseId(warehouseId)
    setDestLocationId('')
    if (warehouseId) {
      const wh = activeWarehouses.find(w => w.id === warehouseId)
      if (wh) {
        setDestBranchId(wh.branchId ?? '__company__')
      }
    }
  }

  function handleTransferTypeSwitch(type: TransferType) {
    setFormTransferType(type)
    setDirectDispatch(false)
    setSelectedItems(new Map())
    setLooseTransfers(new Map())
    setInspectedItemId(undefined)
    setRequestedItems([])
    setItemSearch('')
    setItemPage(1)

    const myBranch = (userBranchId && branches.some(b => b.id === userBranchId))
      ? userBranchId
      : (sourceBranchId || branches[0]?.id || '')
    setSourceBranchId(myBranch)

    if (type === 'INTRA_BRANCH') {
      setDestBranchId(myBranch)
      const myWarehouses = sourceWarehouses.length > 0
        ? sourceWarehouses
        : activeWarehouses.filter(w => (w.branchId ?? '__company__') === myBranch)
      if (myWarehouses.length > 0) {
        setFormSourceWarehouseId(myWarehouses[0].id)
        const otherWh = myWarehouses.find(w => w.id !== myWarehouses[0].id)
        setFormDestWarehouseId(otherWh?.id || '')
      } else {
        setFormSourceWarehouseId('')
        setFormDestWarehouseId('')
      }
      setSourceLocationId('')
      setDestLocationId('')
      setIsCustomDestWarehouse(false)
      setCustomDestWarehouseName('')
      hasAutoInitializedRef.current = true
    } else {
      // In inter-branch transfer (request & accept):
      // Requesting store is myBranch.
      // Clear warehouse selections - requesting branch does not select warehouse to request stock.
      setFormSourceWarehouseId('')
      setFormDestWarehouseId('')
      setSourceLocationId('')
      setDestLocationId('')
      setDestBranchId('')
      setIsCustomDestWarehouse(false)
      setCustomDestWarehouseName('')
      hasAutoInitializedRef.current = true
    }
  }

  // Initialize default warehouses once when Create Modal opens (without overriding explicit user changes)
  useEffect(() => {
    if (!showCreate) {
      hasAutoInitializedRef.current = false
      return
    }
    if (hasAutoInitializedRef.current) return

    if (formTransferType === 'INTRA_BRANCH' && sourceWarehouses.length > 0) {
      hasAutoInitializedRef.current = true
      const topWarehouse = sourceWarehouses[0]
      setFormSourceWarehouseId(topWarehouse.id)
      if (effectiveSourceBranchId) {
        setDestBranchId(effectiveSourceBranchId)
        const myDestWarehouses = activeWarehouses.filter(
          w => (w.branchId ?? '__company__') === effectiveSourceBranchId && w.id !== topWarehouse.id,
        )
        if (myDestWarehouses.length > 0) {
          setFormDestWarehouseId(myDestWarehouses[0].id)
        }
      }
    }
  }, [showCreate, formTransferType, effectiveSourceBranchId, activeWarehouses, sourceWarehouses])

  function isEligibleStockItem(item: InventoryItem): boolean {
    if (item.status !== 'IN_STOCK') return false
    const hasStock = Number(item.quantity ?? 0) > 0 || Number(item.grossWeight ?? 0) > 0
    if (!hasStock) return false
    const whStatus = (item.warehouse as any)?.status
    if (whStatus && whStatus !== 'ACTIVE') return false
    const prodStatus = (item.product as any)?.status
    if (prodStatus && prodStatus !== 'ACTIVE') return false
    return true
  }

  function matchesSearchTerm(item: InventoryItem, rawQuery: string): boolean {
    const q = rawQuery.trim().toLowerCase()
    if (!q) return true
    return Boolean(
      item.sku?.toLowerCase().includes(q) ||
      item.name?.toLowerCase().includes(q) ||
      item.barcode?.toLowerCase().includes(q) ||
      item.itemCode?.toLowerCase().includes(q) ||
      item.location?.bin?.toLowerCase().includes(q)
    )
  }

  const availableItems = useMemo(() => {
    if (formTransferType === 'INTER_BRANCH') {
      if (!destBranchId) return []
      const fetched = sourceItems?.items ?? []
      return fetched.filter(item =>
        isEligibleStockItem(item) &&
        (!item.branchId || item.branchId === destBranchId) &&
        matchesSearchTerm(item, itemSearch)
      )
    }

    if (!formSourceWarehouseId) return []
    const fetched = sourceItems?.items ?? []
    return fetched.filter(item =>
      isEligibleStockItem(item) &&
      (item.warehouseId || item.warehouse?.id) === formSourceWarehouseId &&
      matchesSearchTerm(item, itemSearch)
    )
  }, [formTransferType, destBranchId, formSourceWarehouseId, sourceItems, itemSearch])

  function getTransferItemValues(item: InventoryItem) {
    const isLoose = item.itemType !== 'JEWELLERY'
    const availQty = Number(item.quantity || 1)
    const availGross = Number(item.grossWeight || 0)
    const availNet = Number(item.netWeight || 0)
    const availFine = Number(item.fineWeight || 0)
    const override = isLoose ? looseTransfers.get(item.id) : undefined
    const quantity = override?.quantity !== undefined && override.quantity !== '' ? Number(override.quantity) : availQty
    const grossWeight = override?.grossWeight !== undefined && override.grossWeight !== '' ? Number(override.grossWeight) : availGross
    const ratio = availGross > 0 ? Math.max(0, grossWeight) / availGross : 1
    const netWeight = override?.grossWeight !== undefined && override.grossWeight !== ''
      ? Math.round(availNet * ratio * 10000) / 10000
      : availNet
    const fineWeight = override?.grossWeight !== undefined && override.grossWeight !== ''
      ? Math.round(availFine * ratio * 10000) / 10000
      : availFine
    return {
      isLoose,
      availQty,
      availGross,
      quantity: Number.isFinite(quantity) ? quantity : 0,
      grossWeight: Number.isFinite(grossWeight) ? grossWeight : 0,
      netWeight,
      fineWeight,
    }
  }

  const selectedList = [...selectedItems.values()]
  const totalGross = selectedList.reduce((sum, item) => sum + getTransferItemValues(item).grossWeight, 0)
  const totalNet = selectedList.reduce((sum, item) => sum + getTransferItemValues(item).netWeight, 0)
  const totalFine = selectedList.reduce((sum, item) => sum + getTransferItemValues(item).fineWeight, 0)
  const rows = transferPage?.items ?? []
  const meta = transferPage?.meta ?? { page, limit: 25, total: 0, totalPages: 1 }

  function addOrToggleRequestedItem(item: InventoryItem) {
    setInspectedItemId(item.id)
    setRequestedItems(current => {
      const existingIndex = current.findIndex(r => r.id === item.id || (r.inventoryItemId && r.inventoryItemId === item.id))
      if (existingIndex >= 0) {
        return current.filter((_, i) => i !== existingIndex)
      }
      const newItem: RequestedTransferItem = {
        id: item.id,
        inventoryItemId: item.id,
        productId: item.productId || undefined,
        sku: item.sku,
        name: item.name,
        metalType: item.product?.metalType || item.itemType || 'Gold',
        purity: item.purity || item.product?.purity || undefined,
        quantity: Math.max(1, Number(item.quantity || 1)),
        grossWeight: Number(item.grossWeight || 0),
        netWeight: Number(item.netWeight || item.grossWeight || 0),
        fineWeight: Number(item.fineWeight || 0),
        notes: '',
      }
      return [...current, newItem]
    })
  }

  function updateRequestedItem(id: string, updates: Partial<RequestedTransferItem>) {
    setRequestedItems(current =>
      current.map(item => (item.id === id ? { ...item, ...updates } : item))
    )
  }

  function removeRequestedItem(id: string) {
    setRequestedItems(current => current.filter(item => item.id !== id))
  }

  const totalRequestedCount = requestedItems.length
  const totalRequestedQuantity = requestedItems.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0)
  const totalRequestedGrossWeight = requestedItems.reduce((sum, item) => sum + (Number(item.grossWeight) || 0), 0)

  const modalFilteredAcceptedTransfers = useMemo(() => {
    const list = acceptedTransfersPage?.items || []
    return list.filter(tr => {
      if (acceptedStatusFilter !== 'ALL') {
        if (acceptedStatusFilter === 'APPROVED' && tr.status !== 'APPROVED' && tr.status !== 'ACCEPTED') return false
        if (acceptedStatusFilter === 'PREPARING' && tr.status !== 'PREPARING') return false
        if (acceptedStatusFilter === 'READY_FOR_DISPATCH' && tr.status !== 'READY_FOR_DISPATCH') return false
      }
      if (modalAcceptedSearch.trim()) {
        const query = modalAcceptedSearch.trim().toLowerCase()
        const matchesRef = tr.transferNumber.toLowerCase().includes(query)
        const matchesReason = tr.reason?.toLowerCase().includes(query)
        const matchesSourceBranch = tr.sourceWarehouse?.branch?.name?.toLowerCase().includes(query) || tr.sourceBranchId?.toLowerCase().includes(query)
        const matchesDestBranch = tr.destWarehouse?.branch?.name?.toLowerCase().includes(query) || tr.destBranchId?.toLowerCase().includes(query)
        const matchesItems = tr.items?.some(i =>
          i.requestedSku?.toLowerCase().includes(query) ||
          i.requestedName?.toLowerCase().includes(query) ||
          i.inventoryItem?.sku?.toLowerCase().includes(query)
        )
        return Boolean(matchesRef || matchesReason || matchesSourceBranch || matchesDestBranch || matchesItems)
      }
      return true
    })
  }, [acceptedTransfersPage, modalAcceptedSearch, acceptedStatusFilter])

  function startPreparingTransfer(transfer: StockTransfer) {
    setPreparingTransfer(transfer)
    // Destination branch of an inter-branch transfer is the supplying branch
    const supplyingBranchId = transfer.destBranchId
    const candidates = activeWarehouses.filter(w =>
      !supplyingBranchId || (w.branchId ?? '__company__') === supplyingBranchId || w.branchId === null
    )
    const initialWh = transfer.sourceWarehouseId || candidates[0]?.id || ''
    setPrepWarehouseId(initialWh)
    setPrepItemSearch('')

    const initialAlloc = new Map<string, string>()
    let firstAllocInvId: string | undefined
    for (const item of transfer.items || []) {
      if (item.inventoryItemId) {
        initialAlloc.set(item.id, item.inventoryItemId)
        if (!firstAllocInvId) firstAllocInvId = item.inventoryItemId
      }
    }
    setLineAllocations(initialAlloc)
    setInspectedPrepItemId(firstAllocInvId)
    setShowCreate(false)
  }

  function handlePrepWarehouseChange(warehouseId: string) {
    setPrepWarehouseId(warehouseId)
    // Always clear previous line allocations, search, and fetched item details when switching warehouse
    setLineAllocations(new Map())
    setPrepItemSearch('')
    setInspectedPrepItemId(undefined)
  }

  const prepLiveAllocatedItems = useMemo(() => {
    if (!preparingTransfer) return []
    const available = prepStockData?.items || []
    return (preparingTransfer.items || []).map(line => {
      const allocatedInvId = lineAllocations.get(line.id)
      const matchingInWh = allocatedInvId
        ? available.find(i => i.id === allocatedInvId && (!prepWarehouseId || (i.warehouseId || i.warehouse?.id) === prepWarehouseId))
        : undefined
      const savedReservationMatchesWh = Boolean(
        allocatedInvId &&
        line.inventoryItem &&
        line.inventoryItem.id === allocatedInvId &&
        (!prepWarehouseId ||
          preparingTransfer.sourceWarehouseId === prepWarehouseId ||
          (line.inventoryItem.warehouseId || line.inventoryItem.warehouse?.id) === prepWarehouseId),
      )
      const allocatedItem = matchingInWh || (savedReservationMatchesWh ? line.inventoryItem : undefined)
      return {
        line,
        allocatedInvId,
        allocatedItem,
      }
    })
  }, [preparingTransfer, lineAllocations, prepStockData, prepWarehouseId])

  const prepLiveQuantities = useMemo(() => {
    if (!preparingTransfer) return { requestedQty: 0, requestedWeight: 0, allocatedQty: 0, allocatedWeight: 0, remainingQty: 0, remainingWeight: 0, isFullyAllocated: false }
    let reqQty = 0
    let reqWt = 0
    let allocQty = 0
    let allocWt = 0

    for (const { line, allocatedItem } of prepLiveAllocatedItems) {
      const q = Number(line.quantity || 1)
      const w = Number(line.grossWeight || 0)
      reqQty += q
      reqWt += w
      if (allocatedItem) {
        allocQty += q
        allocWt += Number(allocatedItem.grossWeight || w)
      }
    }

    const remQty = Math.max(0, reqQty - allocQty)
    const remWt = Math.max(0, Number((reqWt - allocWt).toFixed(4)))

    return {
      requestedQty: reqQty,
      requestedWeight: reqWt,
      allocatedQty: allocQty,
      allocatedWeight: allocWt,
      remainingQty: remQty,
      remainingWeight: remWt,
      isFullyAllocated: remQty === 0 && reqQty > 0,
    }
  }, [preparingTransfer, prepLiveAllocatedItems])

  const isSavedAllocationValid = useMemo(() => {
    return isBackendAllocationComplete(preparingTransfer) && !isAllocationStateDirty(preparingTransfer, prepWarehouseId, lineAllocations)
  }, [preparingTransfer, prepWarehouseId, lineAllocations])

  const showMarkReadyButton = Boolean(preparingTransfer && preparingTransfer.status !== 'READY_FOR_DISPATCH' && isSavedAllocationValid)

  async function handleSaveAllocation() {
    if (!preparingTransfer) return
    if (allocateMutation.isPending) return

    if (!prepWarehouseId) {
      return toast.error('Select a supplying warehouse.')
    }
    if (lineAllocations.size === 0) {
      return toast.error('Allocate at least one jewellery item.')
    }

    const totalLines = preparingTransfer.items?.length || 0
    if (totalLines === 0) {
      return toast.error('Transfer contains no items to allocate.')
    }

    // Step 2: Validate that all accepted quantities / items are allocated
    if (lineAllocations.size < totalLines || !prepLiveQuantities.isFullyAllocated) {
      return toast.error('All accepted quantities must be allocated before saving stock allocation.')
    }

    for (const line of preparingTransfer.items || []) {
      if (!lineAllocations.get(line.id)) {
        return toast.error(`Please allocate physical stock for ${line.requestedSku || line.requestedName || 'item'}.`)
      }
    }

    const itemsToAllocate = Array.from(lineAllocations.entries()).map(([transferItemId, inventoryItemId]) => ({
      transferItemId,
      inventoryItemId,
    }))

    try {
      const updated = await allocateMutation.mutateAsync({
        id: preparingTransfer.id,
        sourceWarehouseId: prepWarehouseId,
        items: itemsToAllocate,
      })
      toast.success('Stock allocation saved successfully.')
      setPreparingTransfer(updated)

      // Sync lineAllocations with the saved backend items
      const savedAlloc = new Map<string, string>()
      for (const item of updated.items || []) {
        if (item.inventoryItemId) {
          savedAlloc.set(item.id, item.inventoryItemId)
        }
      }
      setLineAllocations(savedAlloc)

      await refetch()
      if (selectedTransfer?.id === preparingTransfer.id) {
        setSelectedTransfer(updated)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save stock allocation.')
    }
  }

  async function handleMarkReadyForDispatch() {
    if (!preparingTransfer) return
    if (markReadyMutation.isPending) return
    if (!isSavedAllocationValid) {
      return toast.error('Save stock allocation before marking ready for dispatch.')
    }
    try {
      const updated = await markReadyMutation.mutateAsync(preparingTransfer.id)
      toast.success('Transfer marked ready for dispatch.')
      setPreparingTransfer(updated)
      await refetch()
      if (selectedTransfer?.id === preparingTransfer.id) {
        setSelectedTransfer(updated)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to mark ready for dispatch.')
    }
  }

  async function handleDispatchFromPrep() {
    if (!preparingTransfer) return
    try {
      const updated = await dispatchMutation.mutateAsync(preparingTransfer.id)
      toast.success('Stock transfer dispatched; items are now in transit.')
      setPreparingTransfer(null)
      await refetch()
      if (selectedTransfer?.id === preparingTransfer.id) {
        setSelectedTransfer(updated)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to dispatch transfer.')
    }
  }

  function resetForm() {
    setShowCreate(false)
    setFormTransferType('INTRA_BRANCH')
    setDirectDispatch(false)
    setSelectedItems(new Map())
    setLooseTransfers(new Map())
    setInspectedItemId(undefined)
    setRequestedItems([])
    setItemSearch('')
    setItemPage(1)
    setReason('')
    setExpectedArrivalAt('')
    setNotes('')
    setSourceBranchId('')
    setDestBranchId('')
    setFormSourceWarehouseId('')
    setFormDestWarehouseId('')
    setSourceLocationId('')
    setDestLocationId('')
    setIsCustomDestWarehouse(false)
    setCustomDestWarehouseName('')
    hasAutoInitializedRef.current = false
  }

  function toggleItem(item: InventoryItem) {
    setSelectedItems(previous => {
      const next = new Map(previous)
      if (next.has(item.id)) {
        next.delete(item.id)
        const remainingIds = Array.from(next.keys())
        setInspectedItemId(remainingIds[remainingIds.length - 1])
        setLooseTransfers(prevLoose => {
          const nextLoose = new Map(prevLoose)
          nextLoose.delete(item.id)
          return nextLoose
        })
      } else {
        next.set(item.id, item)
        setInspectedItemId(item.id)
      }
      return next
    })
  }

  function handleSelectAll() {
    setSelectedItems(current => {
      const next = new Map(current)
      for (const item of availableItems) {
        next.set(item.id, item)
      }
      return next
    })
    if (availableItems.length > 0) {
      setInspectedItemId(availableItems[0].id)
    }
  }

  function handleDeselectAll() {
    setSelectedItems(current => {
      const next = new Map(current)
      for (const item of availableItems) {
        next.delete(item.id)
      }
      const remainingIds = Array.from(next.keys())
      setInspectedItemId(remainingIds[remainingIds.length - 1])
      return next
    })
    setLooseTransfers(new Map())
  }

  const allAvailableSelected = availableItems.length > 0 && availableItems.every(item => selectedItems.has(item.id))

  const transferValidationError = useMemo<string | null>(() => {
    if (formTransferType === 'ACCEPTED_STOCK') return null
    if (formTransferType === 'INTER_BRANCH') {
      if (!destBranchId) return 'Select the branch you want to request jewellery from.'
      if (requestedItems.length === 0) return 'Select at least one jewellery item to request.'
      for (const item of requestedItems) {
        if (!item.quantity || Number(item.quantity) <= 0) {
          return `Item '${item.sku}' must have a positive requested quantity.`
        }
        if (item.grossWeight !== undefined && Number(item.grossWeight) < 0) {
          return `Item '${item.sku}' cannot have a negative gross weight.`
        }
      }
      if (!reason.trim()) return 'Enter a transfer reason.'
      if (expectedArrivalAt && new Date(expectedArrivalAt) <= new Date()) {
        return 'Expected arrival must be in the future.'
      }
      return null
    }

    if (!formSourceWarehouseId) return 'Select a source warehouse first.'
    if (isCustomDestWarehouse) {
      if (!customDestWarehouseName.trim()) return 'Enter a custom destination warehouse name.'
    } else if (!formDestWarehouseId) {
      return 'Select a destination warehouse.'
    } else if (formSourceWarehouseId === formDestWarehouseId) {
      return 'Choose distinct source and destination warehouses.'
    }

    if (selectedItems.size === 0) return 'Select at least one available item from the source warehouse.'

    for (const item of selectedList) {
      const itemWhId = item.warehouseId || item.warehouse?.id
      if (itemWhId && itemWhId !== formSourceWarehouseId) {
        return `Selected item '${item.sku}' does not belong to the selected source warehouse.`
      }
      if (item.status !== 'IN_STOCK') {
        return `Selected item '${item.sku}' is '${item.status}' and is not eligible for transfer.`
      }
      const { isLoose, availQty, availGross, quantity, grossWeight } = getTransferItemValues(item)
      if (quantity <= 0 && grossWeight <= 0) {
        return `Specify a positive transfer quantity or weight for '${item.sku}'.`
      }
      if (isLoose && grossWeight > availGross + 0.0001) {
        return `Transfer gross weight (${grossWeight.toFixed(3)} g) exceeds available stock (${availGross.toFixed(3)} g) for '${item.sku}'.`
      }
      if (isLoose && item.unit === 'PIECE' && quantity > availQty + 0.0001) {
        return `Transfer quantity (${quantity}) exceeds available stock (${availQty}) for '${item.sku}'.`
      }
    }

    if (inspectedItemDetail && selectedItems.has(inspectedItemDetail.id)) {
      const authWhId = inspectedItemDetail.warehouseId || inspectedItemDetail.warehouse?.id
      if (authWhId && authWhId !== formSourceWarehouseId) {
        return `Authoritative check failed: '${inspectedItemDetail.sku}' is not in the selected source warehouse.`
      }
      if (inspectedItemDetail.status !== 'IN_STOCK') {
        return `Authoritative check failed: '${inspectedItemDetail.sku}' status is '${inspectedItemDetail.status}'.`
      }
    }

    if (!reason.trim()) return 'Enter a transfer reason.'
    if (expectedArrivalAt && new Date(expectedArrivalAt) <= new Date()) {
      return 'Expected arrival must be in the future.'
    }
    return null
  }, [
    formTransferType, destBranchId, requestedItems, reason, expectedArrivalAt,
    formSourceWarehouseId, formDestWarehouseId, isCustomDestWarehouse, customDestWarehouseName,
    selectedItems, selectedList, looseTransfers, inspectedItemDetail,
  ])

  async function submitTransfer(event: React.FormEvent) {
    event.preventDefault()
    if (requestMutation.isPending) return

    if (formTransferType === 'INTER_BRANCH') {
      if (!destBranchId) {
        return toast.error('Select the branch you want to request jewellery from.')
      }
      if (requestedItems.length === 0) {
        return toast.error('Select at least one jewellery item to request.')
      }
      for (const item of requestedItems) {
        if (!item.quantity || Number(item.quantity) <= 0) {
          return toast.error(`Item '${item.sku}' must have a positive requested quantity.`)
        }
        if (item.grossWeight !== undefined && Number(item.grossWeight) < 0) {
          return toast.error(`Item '${item.sku}' cannot have a negative gross weight.`)
        }
      }
      if (!reason.trim()) {
        return toast.error('Enter a transfer reason.')
      }
      if (expectedArrivalAt && new Date(expectedArrivalAt) <= new Date()) {
        return toast.error('Expected arrival must be in the future.')
      }

      const knownCompanyId = (user as any)?.companyId
        || activeWarehouses.find(w => Boolean(w.companyId))?.companyId
      const ourCompanyId = knownCompanyId || undefined

      try {
        await requestMutation.mutateAsync({
          ...(ourCompanyId ? { companyId: ourCompanyId } : {}),
          transferType: 'INTER_BRANCH',
          sourceBranchId: effectiveSourceBranchId || undefined,
          destBranchId: destBranchId,
          reason: reason.trim(),
          ...(expectedArrivalAt ? { expectedArrivalAt: new Date(expectedArrivalAt).toISOString() } : {}),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
          items: requestedItems.map(item => ({
            inventoryItemId: item.inventoryItemId || undefined,
            productId: item.productId || undefined,
            requestedSku: item.sku,
            requestedName: item.name,
            quantity: Number(item.quantity),
            grossWeight: Number(item.grossWeight || 0),
            netWeight: Number(item.netWeight || item.grossWeight || 0),
            fineWeight: Number(item.fineWeight || 0),
          })),
        })

        toast.success('Inter-branch request created. Awaiting destination branch review and acceptance.')
        resetForm()
        await refetch()
      } catch (requestError) {
        toast.error(requestError instanceof Error ? requestError.message : 'Transfer request failed.')
      }
      return
    }

    // INTRA_BRANCH submission
    if (transferValidationError) {
      return toast.error(transferValidationError)
    }

    let destinationWarehouseId = formDestWarehouseId
    let createdCustomWarehouse: Warehouse | undefined

    if (isCustomDestWarehouse) {
      const trimmedCustom = customDestWarehouseName.trim()
      if (!trimmedCustom) return toast.error('Enter a custom destination warehouse name.')
      const existing = activeWarehouses.find(w => w.name.trim().toLowerCase() === trimmedCustom.toLowerCase())
      if (existing) {
        destinationWarehouseId = existing.id
      } else {
        const sourceWh = activeWarehouses.find(w => w.id === formSourceWarehouseId)
        if (!sourceWh) return toast.error('Choose a valid source warehouse first.')
        try {
          const created = await createWarehouseMutation.mutateAsync({
            name: trimmedCustom,
            companyId: sourceWh.companyId,
            branchId: destBranchId && destBranchId !== '__company__' ? destBranchId : sourceWh.branchId || undefined,
            status: 'ACTIVE',
          })
          createdCustomWarehouse = created
          destinationWarehouseId = created.id
        } catch (createErr) {
          return toast.error(createErr instanceof Error ? createErr.message : 'Could not create destination warehouse.')
        }
      }
    } else if (!destinationWarehouseId) {
      const myDestWhs = activeWarehouses.filter(w => (w.branchId ?? '__company__') === effectiveSourceBranchId && w.id !== formSourceWarehouseId)
      if (myDestWhs.length > 0) {
        destinationWarehouseId = myDestWhs[0].id
      }
    }

    const source = activeWarehouses.find(warehouse => warehouse.id === formSourceWarehouseId)
    const destination = activeWarehouses.find(warehouse => warehouse.id === destinationWarehouseId) || createdCustomWarehouse
    if (!source || !destination) return toast.error('Choose valid source and destination warehouses.')

    if ((source.branchId || null) !== (destination.branchId || null)) {
      return toast.error('Intra-branch transfers require source and destination warehouses to be in the same branch.')
    }
    if (source.id === destination.id) {
      return toast.error('Choose distinct source and destination warehouses.')
    }

    try {
      await requestMutation.mutateAsync({
        companyId: source.companyId,
        transferType: 'INTRA_BRANCH',
        directDispatch: directDispatch,
        sourceBranchId: source.branchId || undefined,
        sourceWarehouseId: source.id,
        sourceLocationId: undefined,
        destBranchId: destination.branchId || undefined,
        destWarehouseId: destination.id,
        destLocationId: undefined,
        reason: reason.trim(),
        ...(expectedArrivalAt ? { expectedArrivalAt: new Date(expectedArrivalAt).toISOString() } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        items: selectedList.map(item => {
          const vals = getTransferItemValues(item)
          return {
            inventoryItemId: item.id,
            productId: item.productId || undefined,
            quantity: vals.quantity,
            grossWeight: vals.grossWeight,
            netWeight: vals.netWeight,
            fineWeight: vals.fineWeight,
          }
        }),
      })

      if (directDispatch) {
        toast.success('Stock transfer directly dispatched; inventory updated.')
      } else {
        toast.success('Transfer requested; selected items are reserved pending approval.')
      }

      resetForm()
      await refetch()
    } catch (requestError) {
      toast.error(requestError instanceof Error ? requestError.message : 'Transfer request failed.')
    }
  }

  function openConfirmAction(type: TransferAction, transfer: StockTransfer) {
    setActionReason('')
    setDiscrepancyNotes('')
    if (type === 'receive') {
      setReceivedQuantities(Object.fromEntries((transfer.items || []).map(item => [item.id, String(Number(item.quantity || 0))])))
      setDamagedQuantities(Object.fromEntries((transfer.items || []).map(item => [item.id, '0'])))
    }
    if (type === 'approve' && transfer.transferType === 'INTER_BRANCH') {
      const candidates = activeWarehouses.filter(w =>
        !transfer.destBranchId ||
        (w.branchId ?? '__company__') === transfer.destBranchId ||
        (user?.branchId && (w.branchId ?? '__company__') === user.branchId)
      )
      setApprovalWarehouseId(transfer.sourceWarehouseId || candidates[0]?.id || '')
    } else {
      setApprovalWarehouseId('')
    }
    setConfirmAction({ type, transfer })
  }

  async function submitAction() {
    if (!confirmAction) return
    const { type, transfer } = confirmAction
    if ((type === 'reject' || type === 'cancel') && !actionReason.trim()) return toast.error('A reason is required.')

    try {
      let updatedTransfer: StockTransfer
      if (type === 'approve') {
        if (transfer.transferType === 'INTER_BRANCH') {
          const selectedWhId = approvalWarehouseId || transfer.sourceWarehouseId
          if (!selectedWhId) {
            return toast.error('Please select the supplying warehouse to fulfill this request.')
          }
          updatedTransfer = await approveMutation.mutateAsync({
            id: transfer.id,
            sourceWarehouseId: selectedWhId,
          })
        } else {
          updatedTransfer = await approveMutation.mutateAsync(transfer.id)
        }
      }
      else if (type === 'dispatch') updatedTransfer = await dispatchMutation.mutateAsync(transfer.id)
      else if (type === 'receive') {
        const receiptItems = (transfer.items || []).map(item => ({
          transferItemId: item.id,
          receivedQuantity: Number(receivedQuantities[item.id] ?? item.quantity ?? 0),
          damagedQuantity: Number(damagedQuantities[item.id] ?? 0),
        }))
        const hasDiscrepancy = receiptItems.some((receiptItem, index) => {
          const original = transfer.items?.[index]
          const originalQty = Number(original?.quantity ?? 0)
          return receiptItem.receivedQuantity < originalQty || receiptItem.damagedQuantity > 0
        })
        if (hasDiscrepancy && !discrepancyNotes.trim()) {
          return toast.error('Discrepancy reason is required when quantities differ or items are damaged.')
        }

        updatedTransfer = await receiveMutation.mutateAsync({
          id: transfer.id,
          receiptItems,
          discrepancyNotes: discrepancyNotes.trim() || undefined,
        })
      }
      else if (type === 'reject') {
        updatedTransfer = await rejectMutation.mutateAsync({ id: transfer.id, reason: actionReason.trim() })
      }
      else {
        updatedTransfer = await cancelMutation.mutateAsync({ id: transfer.id, reason: actionReason.trim() })
      }

      toast.success(`Transfer ${transfer.transferNumber} ${type === 'approve' ? 'approved' : type === 'receive' ? 'received' : `${type}ed`}.`)
      setConfirmAction(null)
      setSelectedTransfer(null)
      await refetch()
      if (selectedTransfer?.id === transfer.id) await transferDetails.refetch()
    } catch (actionError) {
      toast.error(actionError instanceof Error ? actionError.message : `Unable to ${type} transfer.`)
    }
  }

  function actionButton(type: TransferAction, transfer: StockTransfer, label: string, icon?: React.ReactNode) {
    return (
      <button
        key={type}
        className="btn btn-secondary btn-sm"
        disabled={actionPending}
        onClick={() => openConfirmAction(type, transfer)}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 5, borderRadius: 6, fontWeight: 500 }}
      >
        {icon}
        {label}
      </button>
    )
  }

  const isFiltersActive = Boolean(search || status || typeFilter || sourceWarehouseId || destWarehouseId || from || to || overdue)

  return (
    <section style={{ display: 'grid', gap: 18 }}>
      {/* Page Header */}
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 16,
          alignItems: 'center',
          flexWrap: 'wrap',
          background: 'linear-gradient(180deg, color-mix(in srgb, var(--color-card) 95%, transparent), var(--color-card))',
          padding: '18px 20px',
          borderRadius: 14,
          border: '1px solid color-mix(in srgb, var(--color-border) 80%, transparent)',
          boxShadow: '0 2px 8px -2px rgba(0,0,0,0.06)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 44,
              height: 44,
              borderRadius: 12,
              background: 'linear-gradient(135deg, hsl(38, 92%, 50%) 0%, hsl(28, 90%, 45%) 100%)',
              color: '#000',
              boxShadow: '0 4px 14px rgba(234, 179, 8, 0.25)',
              flexShrink: 0,
            }}
          >
            <ArrowRightLeft size={22} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--color-foreground)' }}>
                Jewellery Stock Transfers
              </h2>
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  padding: '2px 8px',
                  borderRadius: 12,
                  background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)',
                  color: 'hsl(var(--primary))',
                  border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)',
                }}
              >
                Vault & Requisition Engine
              </span>
            </div>
            <p style={{ margin: '4px 0 0', color: 'var(--color-muted-foreground)', fontSize: 13 }}>
              Intra-branch vault transfers &amp; Inter-branch formal request-and-accept workflows.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void refetch()}
            title="Refresh transfers and live metrics"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 36, padding: '0 12px', borderRadius: 8 }}
          >
            <RotateCcw size={14} className={isLoading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>

          {canTransfer && (
            <button
              className="btn btn-primary btn-sm"
              onClick={() => setShowCreate(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                height: 36,
                padding: '0 16px',
                borderRadius: 8,
                fontWeight: 600,
                fontSize: 13,
                boxShadow: '0 2px 8px color-mix(in srgb, hsl(var(--primary)) 35%, transparent)',
              }}
            >
              <Plus size={16} /> New transfer
            </button>
          )}
        </div>
      </header>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: 10 }}>
        {[
          { label: 'Total transfers', value: metrics?.total, icon: <Layers size={15} />, color: 'hsl(var(--primary))', tag: 'All Movements' },
          { label: 'Pending approval', value: metrics?.requested, icon: <Clock size={15} />, color: '#f59e0b', tag: 'Needs Review' },
          { label: 'Ready to dispatch', value: metrics?.approved, icon: <CheckCircle2 size={15} />, color: '#10b981', tag: 'Fulfillable' },
          { label: 'In transit', value: metrics?.inTransit, icon: <Truck size={15} />, color: '#0ea5e9', tag: 'On Route' },
          { label: 'Received', value: metrics?.received, icon: <Package size={15} />, color: '#16a34a', tag: 'Delivered' },
          { label: 'Rejected', value: metrics?.rejected, icon: <X size={15} />, color: '#f43f5e', tag: 'Declined' },
          { label: 'Cancelled', value: metrics?.cancelled, icon: <RotateCcw size={15} />, color: '#64748b', tag: 'Voided' },
          { label: 'Overdue', value: metrics?.overdue, icon: <AlertTriangle size={15} />, color: 'hsl(var(--destructive))', tag: 'Delayed' },
        ].map(item => (
          <div
            key={item.label}
            style={{
              ...card,
              padding: '12px 14px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: 8,
              position: 'relative',
              overflow: 'hidden',
              minWidth: 0,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
              <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--color-muted-foreground)', lineHeight: 1.25 }}>
                {item.label}
              </span>
              <span
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 24,
                  height: 24,
                  borderRadius: 6,
                  background: `color-mix(in srgb, ${item.color} 15%, var(--color-card))`,
                  color: item.color,
                  flexShrink: 0,
                }}
              >
                {item.icon}
              </span>
            </div>
            <div style={{ fontWeight: 700, fontSize: 22, color: 'var(--color-foreground)', letterSpacing: '-0.02em', lineHeight: 1.1 }}>
              {metricsLoading ? '…' : metricsError ? '—' : Number(item.value ?? 0).toLocaleString('en-IN')}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span
                style={{
                  fontSize: 9.5,
                  fontWeight: 600,
                  color: item.color,
                  background: `color-mix(in srgb, ${item.color} 10%, transparent)`,
                  padding: '1px 5px',
                  borderRadius: 4,
                }}
              >
                {item.tag}
              </span>
            </div>
          </div>
        ))}
      </div>

      {metricsError && (
        <p role="alert" style={{ ...card, color: 'hsl(var(--destructive))' }}>
          Transfer metrics could not be loaded. Counts are hidden until the authorized data is available.
        </p>
      )}
      {warehousesError && (
        <p role="alert" style={{ ...card, color: 'hsl(var(--destructive))' }}>
          Warehouses could not be loaded: {warehouseError instanceof Error ? warehouseError.message : 'Unknown error'}
        </p>
      )}

      {/* View Tabs */}
      <div
        style={{
          display: 'flex',
          gap: 6,
          background: 'color-mix(in srgb, var(--color-muted) 50%, var(--color-card))',
          padding: 6,
          borderRadius: 12,
          border: '1px solid var(--color-border)',
          overflowX: 'auto',
        }}
      >
        {[
          { id: 'ALL', label: 'All Transfers', icon: <ArrowRightLeft size={14} /> },
          { id: 'ACCEPTED_STOCK', label: 'Accepted Stock Transfers', icon: <CheckCircle2 size={14} /> },
          { id: 'INCOMING', label: 'Incoming Requests', icon: <Inbox size={14} /> },
          { id: 'OUTGOING', label: 'Outgoing Requests', icon: <Send size={14} /> },
          { id: 'IN_TRANSIT', label: 'In Transit', icon: <Truck size={14} /> },
          { id: 'RECEIVED', label: 'Received', icon: <Package size={14} /> },
          { id: 'HISTORY', label: 'Transfer History', icon: <FileText size={14} /> },
        ].map(tab => {
          const active = viewTab === tab.id
          const acceptedUnread = getUnreadCount('ACCEPTED_STOCK')
          const incomingUnread = getUnreadCount('INCOMING')
          const outgoingUnread = getUnreadCount('OUTGOING')
          const inTransitUnread = getUnreadCount('IN_TRANSIT')
          const receivedUnread = getUnreadCount('RECEIVED')
          return (
            <button
              key={tab.id}
              onClick={() => {
                setViewTab(tab.id as ViewTab)
                setStatus('')
                setPage(1)
                acknowledgeTab(tab.id)
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                padding: '8px 16px',
                borderRadius: 9,
                border: active ? '1px solid hsl(var(--primary))' : '1px solid transparent',
                background: active ? 'var(--color-card)' : 'transparent',
                color: active ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                fontWeight: active ? 600 : 500,
                fontSize: 12.5,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                boxShadow: active ? '0 1px 3px 0 rgba(0, 0, 0, 0.1)' : 'none',
                transition: 'all 0.15s ease',
              }}
            >
              <span style={{ color: active ? 'hsl(var(--primary))' : 'inherit' }}>{tab.icon}</span>
              <span>{tab.label}</span>
              {tab.id === 'ACCEPTED_STOCK' && acceptedUnread > 0 && (
                <span style={{ background: '#7c3aed', color: '#fff', borderRadius: 10, padding: '1px 6px', fontSize: 10, fontWeight: 700 }}>
                  {acceptedUnread}
                </span>
              )}
              {tab.id === 'INCOMING' && incomingUnread > 0 && (
                <span style={{ background: '#a65d00', color: '#fff', borderRadius: 10, padding: '1px 6px', fontSize: 10, fontWeight: 700 }}>
                  {incomingUnread}
                </span>
              )}
              {tab.id === 'OUTGOING' && outgoingUnread > 0 && (
                <span style={{ background: '#0284c7', color: '#fff', borderRadius: 10, padding: '1px 6px', fontSize: 10, fontWeight: 700 }}>
                  {outgoingUnread}
                </span>
              )}
              {tab.id === 'IN_TRANSIT' && inTransitUnread > 0 && (
                <span style={{ background: 'hsl(var(--primary))', color: '#000', borderRadius: 10, padding: '1px 6px', fontSize: 10, fontWeight: 700 }}>
                  {inTransitUnread}
                </span>
              )}
              {tab.id === 'RECEIVED' && receivedUnread > 0 && (
                <span style={{ background: 'hsl(142, 65%, 38%)', color: '#fff', borderRadius: 10, padding: '1px 6px', fontSize: 10, fontWeight: 700 }}>
                  {receivedUnread}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* Filter Toolbar */}
      <div style={{ ...card, padding: 16, display: 'grid', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>
            <Filter size={14} /> Filter Pipeline
          </div>
          {isFiltersActive && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setSearch('')
                setStatus('')
                setTypeFilter('')
                setSourceWarehouseId('')
                setDestWarehouseId('')
                setFrom('')
                setTo('')
                setOverdue(false)
                setPage(1)
              }}
              style={{ fontSize: 11, color: 'hsl(var(--primary))', padding: '2px 8px' }}
            >
              Reset Filters
            </button>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', alignItems: 'end', gap: 10 }}>
          <label style={{ display: 'grid', gap: 5, fontSize: 11, fontWeight: 500 }}>
            Search
            <span style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: 12, color: 'var(--color-muted-foreground)' }} />
              <input
                aria-label="Search transfers"
                value={search}
                onChange={event => { setPage(1); setSearch(event.target.value) }}
                placeholder="Transfer, item, SKU, branch"
                style={{ ...field, paddingLeft: 30 }}
              />
            </span>
          </label>
          <label style={{ display: 'grid', gap: 5, fontSize: 11, fontWeight: 500 }}>
            Workflow Type
            <select
              aria-label="Transfer type filter"
              value={typeFilter}
              onChange={event => { setPage(1); setTypeFilter(event.target.value) }}
              style={field}
            >
              <option value="">All workflows</option>
              <option value="INTRA_BRANCH">Same-Branch (Warehouse to Warehouse)</option>
              <option value="INTER_BRANCH">Inter-Branch (Request &amp; Accept)</option>
            </select>
          </label>
          <label style={{ display: 'grid', gap: 5, fontSize: 11, fontWeight: 500 }}>
            Status
            <select
              aria-label="Transfer status filter"
              value={status}
              onChange={event => { setPage(1); setStatus(event.target.value) }}
              style={field}
            >
              <option value="">All statuses</option>
              {['REQUESTED', 'APPROVED', 'PREPARING', 'READY_FOR_DISPATCH', 'TRANSFERRED', 'RECEIVED', 'REJECTED', 'CANCELLED'].map(value => (
                <option key={value} value={value}>
                  {value === 'TRANSFERRED' ? 'IN TRANSIT' : value === 'APPROVED' ? 'ACCEPTED / APPROVED' : value.replace('_', ' ')}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: 'grid', gap: 5, fontSize: 11, fontWeight: 500 }}>
            Source warehouse
            <select
              aria-label="Source warehouse filter"
              value={sourceWarehouseId}
              onChange={event => { setPage(1); setSourceWarehouseId(event.target.value) }}
              style={field}
            >
              <option value="">All sources</option>
              {activeWarehouses.map(warehouse => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name} · {branchLabel(warehouse)} ({getWarehouseItemCount(warehouse.id)} {getWarehouseItemCount(warehouse.id) === 1 ? 'item' : 'items'})
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: 'grid', gap: 5, fontSize: 11, fontWeight: 500 }}>
            Destination warehouse
            <select
              aria-label="Destination warehouse filter"
              value={destWarehouseId}
              onChange={event => { setPage(1); setDestWarehouseId(event.target.value) }}
              style={field}
            >
              <option value="">All destinations</option>
              {activeWarehouses.map(warehouse => (
                <option key={warehouse.id} value={warehouse.id}>
                  {warehouse.name} · {branchLabel(warehouse)} ({getWarehouseItemCount(warehouse.id)} {getWarehouseItemCount(warehouse.id) === 1 ? 'item' : 'items'})
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: 'grid', gap: 5, fontSize: 11, fontWeight: 500 }}>
            Created from
            <input
              aria-label="Transfer created from"
              type="date"
              value={from}
              onChange={event => { setPage(1); setFrom(event.target.value) }}
              style={field}
            />
          </label>
          <label style={{ display: 'grid', gap: 5, fontSize: 11, fontWeight: 500 }}>
            Created to
            <input
              aria-label="Transfer created to"
              type="date"
              value={to}
              onChange={event => { setPage(1); setTo(event.target.value) }}
              style={field}
            />
          </label>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              minHeight: 38,
              fontSize: 12,
              cursor: 'pointer',
              padding: '6px 10px',
              borderRadius: 6,
              background: overdue ? 'color-mix(in srgb, hsl(var(--destructive)) 10%, transparent)' : 'transparent',
              color: overdue ? 'hsl(var(--destructive))' : 'inherit',
              fontWeight: overdue ? 600 : 400,
            }}
          >
            <input
              type="checkbox"
              checked={overdue}
              onChange={event => { setPage(1); setOverdue(event.target.checked) }}
            />
            Overdue only
          </label>
        </div>
      </div>

      {/* Transfers Data Table Container */}
      <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
        {isLoading ? (
          <p role="status" style={{ padding: 24, fontSize: 13, color: 'var(--color-muted-foreground)' }}>Loading transfers…</p>
        ) : isError ? (
          <div role="alert" style={{ padding: 22, color: 'hsl(var(--destructive))', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              Could not load transfers: {error instanceof Error ? error.message : 'Unknown error'}
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void refetch()}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <RotateCcw size={13} /> Retry
            </button>
          </div>
        ) : rows.length === 0 ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
            <ArrowRightLeft size={32} style={{ margin: '0 auto 10px', opacity: 0.5 }} />
            <div style={{ fontSize: 14, fontWeight: 600 }}>No transfers match these filters.</div>
            <div style={{ fontSize: 12, marginTop: 4 }}>Try clearing filters or create a new transfer above.</div>
          </div>
        ) : viewTab === 'ACCEPTED_STOCK' ? (
          <div
            data-testid="accepted-stock-transfers-table-region"
            style={{ width: '100%', minWidth: 0, maxWidth: '100%', boxSizing: 'border-box', background: 'transparent', overflow: 'hidden', position: 'relative', display: 'flex', flexDirection: 'column' }}
          >
            <StickyTableContainer
              maxHeight="none"
              scrollbarLabel="Accepted Stock Transfers horizontal scrollbar"
              hideNativeScrollbar
              style={{ border: 'none', borderRadius: 0, background: 'transparent' }}
            >
              <table style={{ width: 'max-content', borderCollapse: 'collapse', minWidth: 1200 }}>
                <thead>
                  <tr>
                    <th style={th}>Request Reference</th>
                    <th style={th}>Requesting Branch</th>
                    <th style={th}>Supplying Branch</th>
                    <th style={th}>Accepted Date</th>
                    <th style={th}>Requested &amp; Accepted Items</th>
                    <th style={th}>Accepted (Qty / Wt)</th>
                    <th style={th}>Allocated (Qty / Wt)</th>
                    <th style={th}>Remaining (Qty / Wt)</th>
                    <th style={th}>Status</th>
                    <th style={th}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(transfer => {
                    const q = getTransferQuantities(transfer)
                    const reqStore = branches.find(b => b.id === transfer.sourceBranchId)?.name || transfer.sourceWarehouse?.branch?.name || transfer.sourceBranchId || 'Requesting Store'
                    const suppStore = branches.find(b => b.id === transfer.destBranchId)?.name || transfer.destWarehouse?.branch?.name || transfer.destBranchId || 'Supplying Store'
                    const isReady = transfer.status === 'READY_FOR_DISPATCH'
                    const isSender = Boolean(
                      (transfer.destBranchId && userBranchId === transfer.destBranchId) ||
                      (user?.id && transfer.transferredByUserId === user.id) ||
                      ((!userBranchId || userBranchId === '__all__' || isOrgAdmin) && !(userBranchId && transfer.sourceBranchId && userBranchId === transfer.sourceBranchId))
                    )
                    const isUnread = !readState.readItemKeys.includes(`${transfer.id}_${transfer.status}`)

                    return (
                      <tr key={transfer.id} style={{ borderBottom: '1px solid var(--color-border)', transition: 'background-color 0.1s ease' }}>
                        <td style={{ padding: '12px 14px' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            {isUnread && (
                              <span
                                data-testid="unread-transfer-indicator"
                                style={{
                                  width: 6,
                                  height: 6,
                                  borderRadius: '50%',
                                  background: 'hsl(var(--primary))',
                                  display: 'inline-block',
                                  flexShrink: 0,
                                }}
                                title="Unread details"
                              />
                            )}
                            <button
                              className="btn btn-ghost btn-sm"
                              onClick={() => handleSelectTransfer(transfer)}
                              style={{ padding: 0, color: 'hsl(var(--primary))', fontWeight: 700, fontFamily: 'monospace', fontSize: 13 }}
                            >
                              {transfer.transferNumber}
                            </button>
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>{transfer.reason || '—'}</div>
                        </td>
                        <td style={{ padding: '12px 14px', fontSize: 12 }}>
                          <strong>{reqStore}</strong>
                        </td>
                        <td style={{ padding: '12px 14px', fontSize: 12 }}>
                          <strong>{suppStore}</strong>
                          {transfer.sourceWarehouse && (
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>{transfer.sourceWarehouse.name}</div>
                          )}
                        </td>
                        <td style={{ padding: '12px 14px', fontSize: 12 }}>{dateLabel(transfer.updatedAt)}</td>
                        <td style={{ padding: '12px 14px', fontSize: 12 }}>
                          <div>{transfer.items?.length || 0} item line{(transfer.items?.length || 0) === 1 ? '' : 's'}</div>
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 2 }}>
                            {transfer.items?.map(i => i.requestedSku || i.inventoryItem?.sku || i.id).join(', ')}
                          </div>
                        </td>
                        <td style={{ padding: '12px 14px', fontSize: 12 }}>
                          <strong>{q.requestedQty} pcs</strong>
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{weight(q.requestedWeight)}</div>
                        </td>
                        <td style={{ padding: '12px 14px', fontSize: 12 }}>
                          <strong style={{ color: q.allocatedQty > 0 ? 'hsl(142, 65%, 38%)' : 'inherit' }}>{q.allocatedQty} pcs</strong>
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{weight(q.allocatedWeight)}</div>
                        </td>
                        <td style={{ padding: '12px 14px', fontSize: 12 }}>
                          <strong style={{ color: q.remainingQty > 0 ? '#d97706' : 'hsl(142, 65%, 38%)' }}>{q.remainingQty} pcs</strong>
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{weight(q.remainingWeight)}</div>
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          <span style={{ ...statusStyle(transfer.status), padding: '4px 8px', borderRadius: 6, fontWeight: 700, fontSize: 11 }}>
                            {transfer.status === 'APPROVED' ? 'ACCEPTED' : transfer.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                            {isSender && (
                              isReady ? (
                                <>
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    onClick={() => openConfirmAction('dispatch', transfer)}
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                  >
                                    <Send size={12} /> Dispatch
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => startPreparingTransfer(transfer)}
                                  >
                                    Review
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={() => startPreparingTransfer(transfer)}
                                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                >
                                  <Package size={12} /> Prepare Stock
                                </button>
                              )
                            )}
                            <button
                              className="btn btn-secondary btn-sm"
                              title="Transfer details and audit timeline"
                              aria-label={`View ${transfer.transferNumber}`}
                              onClick={() => handleSelectTransfer(transfer)}
                            >
                              <Eye size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </StickyTableContainer>
          </div>
        ) : (
          <div
            data-testid="stock-transfers-table-region"
            style={{ width: '100%', minWidth: 0, maxWidth: '100%', boxSizing: 'border-box', background: 'transparent', overflow: 'hidden', position: 'relative', display: 'flex', flexDirection: 'column' }}
          >
            <StickyTableContainer
              maxHeight="none"
              scrollbarLabel="Stock Transfers horizontal scrollbar"
              hideNativeScrollbar
              style={{ border: 'none', borderRadius: 0, background: 'transparent' }}
            >
              <table style={{ width: 'max-content', borderCollapse: 'collapse', minWidth: 1320 }}>
              <thead>
                <tr>
                  {['Transfer', 'Workflow', 'Created', 'Source', 'Destination', 'Items / weight', 'Status', 'Created by', 'Expected arrival', 'Updated', 'Actions'].map(label => (
                    <th key={label} style={th}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(transfer => {
                  const itemCount = transfer.items?.length ?? 0
                  const gross = transfer.items?.reduce((sum, item) => sum + Number(item.grossWeight || 0), 0) ?? 0
                  const net = transfer.items?.reduce((sum, item) => sum + Number(item.netWeight || 0), 0) ?? 0
                  const overdueTransfer = transfer.expectedArrivalAt && new Date(transfer.expectedArrivalAt) < new Date() && ['REQUESTED', 'APPROVED', 'ACCEPTED', 'PREPARING', 'READY_FOR_DISPATCH', 'TRANSFERRED', 'IN_TRANSIT'].includes(transfer.status)
                  const isInter = transfer.transferType === 'INTER_BRANCH'

                  const reqStoreName = transfer.sourceBranch?.name
                    || branches.find(b => b.id === transfer.sourceBranchId)?.name
                    || (transfer.destWarehouse?.branch?.name && transfer.destWarehouse.branch.name !== 'Company-wide'
                      ? `${transfer.destWarehouse.branch.name}${transfer.destWarehouse.name ? ` (${transfer.destWarehouse.name})` : ''}`
                      : '')
                    || 'Requesting Store'

                  const suppStoreName = transfer.destBranch?.name
                    || branches.find(b => b.id === transfer.destBranchId)?.name
                    || (transfer.sourceWarehouse?.branch?.name && transfer.sourceWarehouse.branch.name !== 'Company-wide'
                      ? `${transfer.sourceWarehouse.branch.name}${transfer.sourceWarehouse.name ? ` (${transfer.sourceWarehouse.name})` : ''}`
                      : '')
                    || 'Supplying Store'

                  const sourceStoreName = isInter
                    ? reqStoreName
                    : (transfer.sourceWarehouse?.branch?.name && transfer.sourceWarehouse.branch.name !== 'Company-wide'
                      ? `${transfer.sourceWarehouse.branch.name} (${transfer.sourceWarehouse.name})`
                      : (transfer.sourceWarehouse?.name || transfer.sourceWarehouseId))

                  const destStoreName = isInter
                    ? suppStoreName
                    : (transfer.destWarehouse?.branch?.name && transfer.destWarehouse.branch.name !== 'Company-wide'
                      ? `${transfer.destWarehouse.branch.name} (${transfer.destWarehouse.name})`
                      : (transfer.destWarehouse?.name || transfer.destWarehouseId))

                  // Inter-branch role evaluation
                  const { isInterSender, isInterReceiver } = getInterBranchRole({
                    isInter,
                    userBranchId: effectiveUserBranchId,
                    sourceBranchId: transfer.sourceBranchId,
                    destBranchId: transfer.destBranchId,
                    viewTab,
                    transferredByUserId: transfer.transferredByUserId,
                    userId: user?.id,
                  })

                  const isSameBranchUser = !isInter && (
                    !userBranchId ||
                    !transfer.destBranchId ||
                    userBranchId === transfer.destBranchId ||
                    userBranchId === transfer.sourceBranchId ||
                    (transfer.destWarehouse?.branchId && userBranchId === transfer.destWarehouse.branchId)
                  )

                  const canReceiveThisTransfer = isInter
                    ? (!isInterSender &&
                       (isInterReceiver || (!userBranchId && canTransfer) || (isOrgAdmin && canTransfer)) &&
                       isTransferActionAllowed(transfer, 'receive', canTransfer))
                    : (isSameBranchUser && isTransferActionAllowed(transfer, 'receive', canTransfer))

                  const isUnread = !readState.readItemKeys.includes(`${transfer.id}_${transfer.status}`)

                  return (
                    <tr key={transfer.id} style={{ borderBottom: '1px solid var(--color-border)', transition: 'background-color 0.1s ease' }}>
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          {isUnread && (
                            <span
                              data-testid="unread-transfer-indicator"
                              style={{
                                width: 6,
                                height: 6,
                                borderRadius: '50%',
                                background: 'hsl(var(--primary))',
                                display: 'inline-block',
                                flexShrink: 0,
                              }}
                              title="Unread details"
                            />
                          )}
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => handleSelectTransfer(transfer)}
                            style={{ padding: 0, color: 'hsl(var(--primary))', fontWeight: 700, fontFamily: 'monospace', fontSize: 13 }}
                          >
                            {transfer.transferNumber}
                          </button>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>{transfer.reason || '—'}</div>
                      </td>
                      <td style={{ padding: '12px 14px', fontSize: 11 }}>
                        <span
                          style={{
                            padding: '3px 8px',
                            borderRadius: 12,
                            fontWeight: 600,
                            background: isInter ? 'color-mix(in srgb, #8b5cf6 15%, var(--color-card))' : 'color-mix(in srgb, #0ea5e9 15%, var(--color-card))',
                            color: isInter ? '#7c3aed' : '#0284c7',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          {isInter ? <Building2 size={11} /> : <Package size={11} />}
                          {isInter ? 'Inter-Branch' : 'Same-Branch'}
                        </span>
                      </td>
                      <td style={{ padding: '12px 14px', fontSize: 12 }}>{dateLabel(transfer.createdAt)}</td>
                      <td style={{ padding: '12px 14px', fontSize: 12 }}>
                        <strong>
                          {isInter
                            ? (isInterSender
                                ? (transfer.sourceWarehouse?.name || transfer.destWarehouse?.name || 'Main Vault / Floor')
                                : suppStoreName)
                            : (transfer.sourceWarehouse?.name || transfer.sourceWarehouseId || '—')}
                        </strong>
                        <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                          {isInter
                            ? (isInterSender ? 'Supplying Warehouse' : 'Supplying Branch')
                            : (locationLabel(transfer.sourceLocation) || '')}
                        </div>
                      </td>
                      <td style={{ padding: '12px 14px', fontSize: 12 }}>
                        <strong>
                          {isInter
                            ? (isInterSender
                                ? reqStoreName
                                : (transfer.destWarehouse?.name || transfer.sourceWarehouse?.name || 'Receiving Vault / Floor'))
                            : (transfer.destWarehouse?.name || transfer.destWarehouseId || '—')}
                        </strong>
                        <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                          {isInter
                            ? (isInterSender ? 'Requesting Branch' : 'Receiving Warehouse')
                            : (locationLabel(transfer.destLocation) || '')}
                        </div>
                      </td>
                      <td style={{ padding: '12px 14px', fontSize: 12 }}>
                        <strong>{itemCount} item{itemCount === 1 ? '' : 's'}</strong>
                        <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>{weight(gross)} gross · {weight(net)} net</div>
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <span style={{ ...statusStyle(transfer.status), padding: '4px 8px', borderRadius: 6, fontWeight: 700, fontSize: 11 }}>
                          {['TRANSFERRED', 'IN_TRANSIT'].includes(transfer.status)
                            ? 'IN TRANSIT'
                            : ['APPROVED', 'ACCEPTED'].includes(transfer.status) && isInter
                            ? 'ACCEPTED'
                            : transfer.status.replace(/_/g, ' ')}
                        </span>
                        {['TRANSFERRED', 'IN_TRANSIT'].includes(transfer.status) && (
                          <div style={{ fontSize: 11, color: isInter && isInterReceiver ? '#0284c7' : 'var(--color-muted-foreground)', marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                            <Truck size={11} />
                            {isInter
                              ? (isInterReceiver ? `Incoming from ${suppStoreName}` : `Sent to ${reqStoreName}`)
                              : `Moving to ${transfer.destWarehouse?.name || destStoreName}`}
                          </div>
                        )}
                        {transfer.status === 'RECEIVED' && (
                          <div style={{ fontSize: 11, color: '#16a34a', marginTop: 4, fontWeight: 500, display: 'flex', alignItems: 'center', gap: 4 }}>
                            <Check size={11} />
                            {isInter ? (
                              isInterReceiver ? `Received from ${suppStoreName}` : `Received (Sent to ${reqStoreName})`
                            ) : (
                              `Received in ${transfer.destWarehouse?.name || destStoreName}`
                            )}
                          </div>
                        )}
                        {overdueTransfer && <div style={{ color: 'hsl(var(--destructive))', fontSize: 10, marginTop: 4, fontWeight: 700 }}>OVERDUE</div>}
                        {transfer.discrepancyNotes && (
                          <div style={{ color: '#d97706', fontSize: 10, marginTop: 4, display: 'flex', alignItems: 'center', gap: 2 }}>
                            <AlertTriangle size={10} /> Discrepancy noted
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '12px 14px', fontSize: 12 }}>{transfer.requestedByUser?.name || transfer.requestedByUserId}</td>
                      <td style={{ padding: '12px 14px', fontSize: 12 }}>{dateLabel(transfer.expectedArrivalAt)}</td>
                      <td style={{ padding: '12px 14px', fontSize: 12 }}>{dateLabel(transfer.updatedAt)}</td>
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                          <button
                            className="btn btn-secondary btn-sm"
                            title="Transfer details and audit timeline"
                            aria-label={`View ${transfer.transferNumber}`}
                            onClick={() => handleSelectTransfer(transfer)}
                          >
                            <Eye size={13} />
                          </button>

                          {/* REQUESTED Stage */}
                          {transfer.status === 'REQUESTED' && isInter && (
                            <>
                              {isInterSender && isTransferActionAllowed(transfer, 'approve', canApprove) && actionButton('approve', transfer, 'Accept Request', <Check size={12} />)}
                              {isInterSender && isTransferActionAllowed(transfer, 'reject', canApprove) && actionButton('reject', transfer, 'Reject Request', <X size={12} />)}
                              {isInterReceiver && isTransferActionAllowed(transfer, 'cancel', canTransfer) && actionButton('cancel', transfer, 'Cancel')}
                            </>
                          )}
                          {transfer.status === 'REQUESTED' && !isInter && (
                            <>
                              {isTransferActionAllowed(transfer, 'approve', canApprove) && actionButton('approve', transfer, 'Approve', <Check size={12} />)}
                              {isTransferActionAllowed(transfer, 'reject', canApprove) && actionButton('reject', transfer, 'Reject')}
                              {isTransferActionAllowed(transfer, 'cancel', canTransfer) && actionButton('cancel', transfer, 'Cancel')}
                            </>
                          )}

                          {/* APPROVED Stage (Accepted) */}
                          {transfer.status === 'APPROVED' && isInter && (
                            <>
                              {isInterSender && isTransferActionAllowed(transfer, 'allocate', canTransfer) && (
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={() => startPreparingTransfer(transfer)}
                                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                >
                                  <Package size={12} /> Prepare Stock
                                </button>
                              )}
                              {isInterReceiver && isTransferActionAllowed(transfer, 'cancel', canTransfer) && actionButton('cancel', transfer, 'Cancel')}
                            </>
                          )}
                          {transfer.status === 'APPROVED' && !isInter && (
                            <>
                              {isTransferActionAllowed(transfer, 'dispatch', canTransfer) && actionButton('dispatch', transfer, 'Dispatch', <Send size={12} />)}
                              {isTransferActionAllowed(transfer, 'cancel', canTransfer) && actionButton('cancel', transfer, 'Cancel')}
                            </>
                          )}

                          {/* PREPARING Stage */}
                          {transfer.status === 'PREPARING' && (
                            <>
                              {(!isInter || isInterSender) && isTransferActionAllowed(transfer, 'allocate', canTransfer) && (
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={() => startPreparingTransfer(transfer)}
                                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                                >
                                  <Package size={12} /> Continue Stock Prep
                                </button>
                              )}
                              {isTransferActionAllowed(transfer, 'cancel', canTransfer) && actionButton('cancel', transfer, 'Cancel')}
                            </>
                          )}

                          {/* READY_FOR_DISPATCH Stage */}
                          {transfer.status === 'READY_FOR_DISPATCH' && (
                            <>
                              {(!isInter || isInterSender) && isTransferActionAllowed(transfer, 'dispatch', canTransfer) && actionButton('dispatch', transfer, 'Dispatch', <Send size={12} />)}
                              {(!isInter || isInterSender) && isTransferActionAllowed(transfer, 'allocate', canTransfer) && (
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => startPreparingTransfer(transfer)}
                                >
                                  Review Stock
                                </button>
                              )}
                              {isTransferActionAllowed(transfer, 'cancel', canTransfer) && actionButton('cancel', transfer, 'Cancel')}
                            </>
                          )}

                          {/* IN TRANSIT Stage */}
                          {['TRANSFERRED', 'IN_TRANSIT'].includes(transfer.status) && (
                            <>
                              {canReceiveThisTransfer ? (
                                actionButton('receive', transfer, 'Receive', <Check size={12} />)
                              ) : isInter && isInterSender ? (
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    padding: '4px 8px',
                                    borderRadius: 6,
                                    fontSize: 11,
                                    color: 'var(--color-muted-foreground)',
                                    background: 'var(--color-muted)',
                                    whiteSpace: 'nowrap',
                                  }}
                                  title={`Stock dispatched. Awaiting confirmation from receiver store (${reqStoreName}).`}
                                >
                                  <Clock size={11} /> Awaiting receipt
                                </span>
                              ) : isInter ? (
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    padding: '4px 8px',
                                    borderRadius: 6,
                                    fontSize: 11,
                                    color: 'var(--color-muted-foreground)',
                                    background: 'var(--color-muted)',
                                    whiteSpace: 'nowrap',
                                  }}
                                  title={`In transit from ${suppStoreName} to ${reqStoreName}. Can only be marked received by receiving branch manager.`}
                                >
                                  <Clock size={11} /> In transit
                                </span>
                              ) : (
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    padding: '4px 8px',
                                    borderRadius: 6,
                                    fontSize: 11,
                                    color: 'var(--color-muted-foreground)',
                                    background: 'var(--color-muted)',
                                    whiteSpace: 'nowrap',
                                  }}
                                  title={`In transit to ${transfer.destWarehouse?.name || destStoreName}.`}
                                >
                                  <Clock size={11} /> In transit
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </StickyTableContainer>
        </div>
      )}
        <footer style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 18px', borderTop: '1px solid var(--color-border)', fontSize: 12 }}>
          <span style={{ color: 'var(--color-muted-foreground)' }}>{meta.total} transfers · Page {meta.page} of {Math.max(1, meta.totalPages)}</span>
          <div style={{ display: 'flex', gap: 7 }}>
            <button className="btn btn-secondary btn-sm" disabled={page <= 1} onClick={() => setPage(current => Math.max(1, current - 1))}>
              <ChevronLeft size={13} /> Previous
            </button>
            <button className="btn btn-secondary btn-sm" disabled={page >= meta.totalPages} onClick={() => setPage(current => current + 1)}>
              Next <ChevronRight size={13} />
            </button>
          </div>
        </footer>
      </div>

      {/* CREATE TRANSFER MODAL */}
      {showCreate && (
        <div role="dialog" aria-modal="true" aria-labelledby="transfer-create-title" style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(0,0,0,.6)', backdropFilter: 'blur(4px)', display: 'grid', placeItems: 'center', padding: 12 }}>
          <form onSubmit={event => void submitTransfer(event)} style={{ ...card, width: 'min(1050px, 100%)', maxHeight: '94vh', overflow: 'auto', display: 'grid', gap: 16, boxShadow: '0 20px 40px rgba(0,0,0,0.35)' }}>
            <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--color-border)', paddingBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 36, height: 36, borderRadius: 10, background: 'linear-gradient(135deg, hsl(38, 92%, 50%), hsl(28, 90%, 45%))', display: 'grid', placeItems: 'center', color: '#000' }}>
                  <ArrowRightLeft size={18} />
                </div>
                <div>
                  <h2 id="transfer-create-title" style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Create Stock Transfer</h2>
                  <p style={{ margin: '2px 0 0', color: 'var(--color-muted-foreground)', fontSize: 12 }}>
                    Move jewellery between vaults or request an inter-branch transfer with destination acceptance.
                  </p>
                </div>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" aria-label="Close transfer form" onClick={resetForm}>
                <X size={18} />
              </button>
            </header>

            {/* Workflow Selector Toggle */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10, background: 'color-mix(in srgb, var(--color-muted) 50%, var(--color-card))', padding: 8, borderRadius: 10, border: '1px solid var(--color-border)' }}>
              <button
                type="button"
                onClick={() => handleTransferTypeSwitch('INTRA_BRANCH')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '12px 14px',
                  borderRadius: 8,
                  border: formTransferType === 'INTRA_BRANCH' ? '2px solid hsl(var(--primary))' : '1px solid transparent',
                  background: formTransferType === 'INTRA_BRANCH' ? 'var(--color-card)' : 'transparent',
                  textAlign: 'left',
                  cursor: 'pointer',
                  boxShadow: formTransferType === 'INTRA_BRANCH' ? '0 2px 6px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                <div style={{ width: 36, height: 36, borderRadius: 8, background: formTransferType === 'INTRA_BRANCH' ? 'color-mix(in srgb, hsl(var(--primary)) 20%, transparent)' : 'var(--color-muted)', display: 'grid', placeItems: 'center', color: formTransferType === 'INTRA_BRANCH' ? 'hsl(var(--primary))' : 'inherit', flexShrink: 0 }}>
                  <Package size={20} />
                </div>
                <div>
                  <strong style={{ fontSize: 13, display: 'block', color: 'var(--color-foreground)' }}>Same-Branch Warehouse Transfer</strong>
                  <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Move between vaults, counters, or workshops in the same branch</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleTransferTypeSwitch('INTER_BRANCH')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '12px 14px',
                  borderRadius: 8,
                  border: formTransferType === 'INTER_BRANCH' ? '2px solid hsl(var(--primary))' : '1px solid transparent',
                  background: formTransferType === 'INTER_BRANCH' ? 'var(--color-card)' : 'transparent',
                  textAlign: 'left',
                  cursor: 'pointer',
                  boxShadow: formTransferType === 'INTER_BRANCH' ? '0 2px 6px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                <div style={{ width: 36, height: 36, borderRadius: 8, background: formTransferType === 'INTER_BRANCH' ? 'color-mix(in srgb, #8b5cf6 20%, transparent)' : 'var(--color-muted)', display: 'grid', placeItems: 'center', color: formTransferType === 'INTER_BRANCH' ? '#8b5cf6' : 'inherit', flexShrink: 0 }}>
                  <Building2 size={20} />
                </div>
                <div>
                  <strong style={{ fontSize: 13, display: 'block', color: 'var(--color-foreground)' }}>Inter-Branch Transfer (Request &amp; Accept)</strong>
                  <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Formal request requiring destination branch acceptance before dispatch</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleTransferTypeSwitch('ACCEPTED_STOCK')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '12px 14px',
                  borderRadius: 8,
                  border: formTransferType === 'ACCEPTED_STOCK' ? '2px solid hsl(var(--primary))' : '1px solid transparent',
                  background: formTransferType === 'ACCEPTED_STOCK' ? 'var(--color-card)' : 'transparent',
                  textAlign: 'left',
                  cursor: 'pointer',
                  boxShadow: formTransferType === 'ACCEPTED_STOCK' ? '0 2px 6px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                <div style={{ width: 36, height: 36, borderRadius: 8, background: formTransferType === 'ACCEPTED_STOCK' ? 'color-mix(in srgb, #10b981 20%, transparent)' : 'var(--color-muted)', display: 'grid', placeItems: 'center', color: formTransferType === 'ACCEPTED_STOCK' ? '#10b981' : 'inherit', flexShrink: 0 }}>
                  <CheckCircle2 size={20} />
                </div>
                <div>
                  <strong style={{ fontSize: 13, display: 'block', color: 'var(--color-foreground)' }}>Transfer Accepted Stock</strong>
                  <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Prepare accepted inter-branch requests, allocate available jewellery stock, and dispatch when ready.</span>
                </div>
              </button>
            </div>

            {formTransferType === 'ACCEPTED_STOCK' && (
              <div style={{ display: 'grid', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>Accepted Requests Awaiting Fulfillment</h3>
                    <p style={{ margin: '2px 0 0', fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                      Select an accepted inter-branch request to allocate physical jewellery stock from your supplying warehouse and dispatch.
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <input
                      aria-label="Search accepted requests"
                      value={modalAcceptedSearch}
                      onChange={e => setModalAcceptedSearch(e.target.value)}
                      placeholder="Search transfer # or branch..."
                      style={{ ...field, width: 220 }}
                    />
                    <select
                      aria-label="Filter by status"
                      value={acceptedStatusFilter}
                      onChange={e => setAcceptedStatusFilter(e.target.value)}
                      style={{ ...field, width: 160 }}
                    >
                      <option value="ALL">All Statuses</option>
                      <option value="APPROVED">Accepted (Pending Prep)</option>
                      <option value="PREPARING">Preparing</option>
                      <option value="READY_FOR_DISPATCH">Ready for Dispatch</option>
                    </select>
                  </div>
                </div>

                <div style={{ border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden' }}>
                  {acceptedTransfersLoading ? (
                    <p role="status" style={{ padding: 18, fontSize: 12 }}>Loading accepted transfers…</p>
                  ) : modalFilteredAcceptedTransfers.length === 0 ? (
                    <div style={{ padding: 28, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                      <CheckCircle2 size={28} style={{ margin: '0 auto 8px', opacity: 0.5 }} />
                      <div style={{ fontWeight: 600 }}>No accepted inter-branch requests currently awaiting preparation or dispatch.</div>
                      <div style={{ fontSize: 11, marginTop: 4 }}>
                        When a receiving branch request is accepted by this supplying store, it will automatically appear here for stock allocation.
                      </div>
                    </div>
                  ) : (
                    <StickyTableContainer
                      maxHeight="320px"
                      scrollbarLabel="Modal Accepted Stock Transfers horizontal scrollbar"
                      hideNativeScrollbar
                      style={{ border: 'none', borderRadius: 0, background: 'transparent' }}
                    >
                      <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                        <thead>
                          <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)', fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                            <th style={{ padding: '8px 12px', textAlign: 'left' }}>Transfer Ref</th>
                            <th style={{ padding: '8px 12px', textAlign: 'left' }}>Requesting Store</th>
                            <th style={{ padding: '8px 12px', textAlign: 'left' }}>Supplying Store</th>
                            <th style={{ padding: '8px 12px', textAlign: 'left' }}>Accepted Date</th>
                            <th style={{ padding: '8px 12px', textAlign: 'center' }}>Accepted</th>
                            <th style={{ padding: '8px 12px', textAlign: 'center' }}>Allocated</th>
                            <th style={{ padding: '8px 12px', textAlign: 'center' }}>Remaining</th>
                            <th style={{ padding: '8px 12px', textAlign: 'center' }}>Status</th>
                            <th style={{ padding: '8px 12px', textAlign: 'right' }}>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {modalFilteredAcceptedTransfers.map(tr => {
                            const q = getTransferQuantities(tr)
                            const isReady = tr.status === 'READY_FOR_DISPATCH'
                            return (
                              <tr key={tr.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                                <td style={{ padding: '9px 12px' }}>
                                  <strong style={{ color: 'hsl(var(--primary))' }}>{tr.transferNumber}</strong>
                                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{tr.reason || '—'}</div>
                                </td>
                                <td style={{ padding: '9px 12px' }}>
                                  <strong>{tr.sourceWarehouse?.branch?.name || branches.find(b => b.id === tr.sourceBranchId)?.name || destBranches.find(b => b.id === tr.sourceBranchId)?.name || tr.sourceBranchId || 'Requesting Store'}</strong>
                                </td>
                                <td style={{ padding: '9px 12px' }}>
                                  <strong>{tr.destWarehouse?.branch?.name || branches.find(b => b.id === tr.destBranchId)?.name || destBranches.find(b => b.id === tr.destBranchId)?.name || tr.destBranchId || 'Supplying Store'}</strong>
                                  {tr.sourceWarehouse && (
                                    <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{tr.sourceWarehouse.name}</div>
                                  )}
                                </td>
                                <td style={{ padding: '9px 12px', fontSize: 11 }}>{dateLabel(tr.updatedAt)}</td>
                                <td style={{ padding: '9px 12px', textAlign: 'center' }}>
                                  <strong>{q.requestedQty} pcs</strong>
                                  <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>{weight(q.requestedWeight)}</div>
                                </td>
                                <td style={{ padding: '9px 12px', textAlign: 'center' }}>
                                  <strong style={{ color: q.allocatedQty > 0 ? 'hsl(142, 65%, 38%)' : 'inherit' }}>{q.allocatedQty} pcs</strong>
                                  <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>{weight(q.allocatedWeight)}</div>
                                </td>
                                <td style={{ padding: '9px 12px', textAlign: 'center' }}>
                                  <strong style={{ color: q.remainingQty > 0 ? '#d97706' : 'hsl(142, 65%, 38%)' }}>{q.remainingQty} pcs</strong>
                                  <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>{weight(q.remainingWeight)}</div>
                                </td>
                                <td style={{ padding: '9px 12px', textAlign: 'center' }}>
                                  <span style={{ ...statusStyle(tr.status), padding: '3px 6px', borderRadius: 4, fontWeight: 700, fontSize: 10 }}>
                                    {tr.status === 'APPROVED' ? 'ACCEPTED' : tr.status.replace('_', ' ')}
                                  </span>
                                </td>
                                <td style={{ padding: '9px 12px', textAlign: 'right' }}>
                                  <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', alignItems: 'center' }}>
                                    <button
                                      type="button"
                                      className="btn btn-primary btn-sm"
                                      onClick={() => startPreparingTransfer(tr)}
                                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' }}
                                    >
                                      <Package size={12} /> {isReady ? 'Review Stock' : 'Prepare / Allocate Stock'}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </StickyTableContainer>
                  )}
                </div>

                <footer style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={resetForm}>Close</button>
                </footer>
              </div>
            )}

            {formTransferType !== 'ACCEPTED_STOCK' && (
              <>
                {/* Same-Branch Direct Dispatch Option */}
                {formTransferType === 'INTRA_BRANCH' && (
                  <div style={{ background: 'color-mix(in srgb, hsl(var(--primary)) 8%, var(--color-card))', border: '1px solid color-mix(in srgb, hsl(var(--primary)) 20%, transparent)', padding: '12px 16px', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div>
                      <strong style={{ fontSize: 13, color: 'var(--color-foreground)' }}>Direct Dispatch (Immediate Transfer)</strong>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                        Bypass approval step and directly mark transfer as dispatched/in-transit.
                      </div>
                    </div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer', fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={directDispatch}
                        onChange={e => setDirectDispatch(e.target.checked)}
                      />
                      Direct dispatch
                    </label>
                  </div>
                )}

                {/* Warehouse & Branch Selectors */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
                  <label style={{ display: 'grid', gap: 5, fontSize: 12, fontWeight: 500 }}>
                    {formTransferType === 'INTRA_BRANCH' ? 'Our Store (Branch)' : 'Requesting Store (Our Branch)'}
                    <div
                      data-testid="requesting-store-display"
                      style={{
                        ...field,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        background: 'var(--color-muted)',
                        color: 'var(--color-foreground)',
                        fontWeight: 500,
                      }}
                    >
                      <Building2 size={14} className="text-primary shrink-0" />
                      <span>{requestingBranchName}</span>
                      <span
                        style={{
                          fontSize: 10,
                          padding: '2px 6px',
                          borderRadius: 4,
                          background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)',
                          color: 'hsl(var(--primary))',
                          marginLeft: 'auto',
                          fontWeight: 600,
                        }}
                      >
                        Logged-in Store
                      </span>
                    </div>
                    {formTransferType === 'INTRA_BRANCH' && (
                      <select
                        aria-label="Source branch"
                        value={sourceBranchId || effectiveSourceBranchId}
                        onChange={event => handleSourceBranchChange(event.target.value)}
                        style={{ position: 'absolute', width: 1, height: 1, padding: 0, margin: -1, overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', border: 0 }}
                        tabIndex={-1}
                      >
                        <option value="">All branches ({branches.length})</option>
                        {sourceBranches.map(branch => (
                          <option key={branch.id} value={branch.id}>{branch.name}</option>
                        ))}
                      </select>
                    )}
                  </label>

                  {/* In INTER_BRANCH mode: ONLY Destination / Requested-From Branch */}
                  {formTransferType === 'INTER_BRANCH' && (
                    <label style={{ display: 'grid', gap: 5, fontSize: 12, fontWeight: 500 }}>
                      Destination / Requested-From Branch *
                      <select
                        required
                        aria-label="Destination branch"
                        value={destBranchId}
                        onChange={event => handleDestBranchChange(event.target.value)}
                        style={field}
                      >
                        {destBranchesLoading && (
                          <option value="" disabled>Loading eligible branches...</option>
                        )}
                        {!destBranchesLoading && destBranchesError && (
                          <option value="" disabled>Failed to load branches. Click to retry.</option>
                        )}
                        {!destBranchesLoading && !destBranchesError && filteredDestBranches.length === 0 && (
                          <option value="" disabled>No eligible destination branches available</option>
                        )}
                        <option value="">Select branch to request jewellery from</option>
                        {filteredDestBranches.map(branch => (
                          <option key={branch.id} value={branch.id}>
                            {branch.name}{branch.code ? ` (${branch.code})` : ''}
                          </option>
                        ))}
                      </select>
                      {destBranchesError && (
                        <span style={{ fontSize: 11, color: 'hsl(var(--destructive))' }}>
                          Could not load branches.{' '}
                          <button
                            type="button"
                            onClick={() => void refetchDestBranches()}
                            style={{ textDecoration: 'underline', background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0 }}
                          >
                            Retry
                          </button>
                        </span>
                      )}
                      {!destBranchesLoading && !destBranchesError && filteredDestBranches.length === 0 && (
                        <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                          No other eligible branches found in your authorized organization to request jewellery from.
                        </span>
                      )}
                    </label>
                  )}

                  {/* In INTRA_BRANCH mode: Show Source and Destination Warehouse selectors */}
                  {formTransferType === 'INTRA_BRANCH' && (
                    <>
                      <label style={{ display: 'grid', gap: 5, fontSize: 12, fontWeight: 500 }}>
                        <span>Source Warehouse <span style={{ color: 'hsl(var(--destructive))' }}>*</span></span>
                        <select
                          required
                          aria-label="Source warehouse"
                          value={formSourceWarehouseId}
                          onChange={event => handleSourceWarehouseChange(event.target.value)}
                          style={field}
                        >
                          {warehousesLoading ? (
                            <option value="" disabled>Loading active warehouses...</option>
                          ) : warehousesError ? (
                            <option value="" disabled>Failed to load warehouses</option>
                          ) : sourceWarehouses.length === 0 ? (
                            <option value="">No active authorized warehouses configured</option>
                          ) : (
                            <option value="">Choose source ({sourceWarehouses.length} available)</option>
                          )}
                          {sourceWarehouses.map(warehouse => (
                            <option key={warehouse.id} value={warehouse.id}>
                              {warehouse.name} · {branchLabel(warehouse)} ({getWarehouseItemCount(warehouse.id)} {getWarehouseItemCount(warehouse.id) === 1 ? 'item' : 'items'})
                            </option>
                          ))}
                        </select>
                        {warehousesError && (
                          <span style={{ fontSize: 11, color: 'hsl(var(--destructive))' }}>
                            Could not load warehouses: {warehouseError instanceof Error ? warehouseError.message : 'Unknown error'}
                          </span>
                        )}
                      </label>

                      <label style={{ display: 'grid', gap: 5, fontSize: 12, fontWeight: 500 }}>
                        <span>Destination Warehouse <span style={{ color: 'hsl(var(--destructive))' }}>*</span></span>
                        <select
                          required
                          aria-label="Destination warehouse"
                          disabled={!formSourceWarehouseId}
                          value={formDestWarehouseId}
                          onChange={event => handleDestWarehouseChange(event.target.value)}
                          style={field}
                        >
                          <option value="">
                            {!formSourceWarehouseId
                              ? 'Select source warehouse first'
                              : `Choose destination (${destWarehouses.length} available)`}
                          </option>
                          {destWarehouses.map(warehouse => (
                            <option key={warehouse.id} value={warehouse.id}>
                              {warehouse.name} · {branchLabel(warehouse)} ({getWarehouseItemCount(warehouse.id)} {getWarehouseItemCount(warehouse.id) === 1 ? 'item' : 'items'})
                            </option>
                          ))}
                          <option value="__custom__">+ Type custom destination warehouse...</option>
                        </select>
                      </label>

                      {isCustomDestWarehouse && (
                        <div style={{ display: 'grid', gap: 5, fontSize: 12, gridColumn: '1 / -1', background: 'var(--color-muted)', padding: '10px 14px', borderRadius: 8, border: '1px dashed var(--color-border)' }}>
                          <label style={{ display: 'grid', gap: 4 }}>
                            <strong>Custom Destination Warehouse Name</strong>
                            <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Type the name of the new counter, vault, or storage location to create it automatically:</span>
                            <input
                              required
                              aria-label="Custom destination warehouse name"
                              value={customDestWarehouseName}
                              onChange={e => setCustomDestWarehouseName(e.target.value)}
                              placeholder="e.g. Bridal Display Counter 3, Exhibition Hall Vault"
                              style={field}
                              autoFocus
                            />
                          </label>
                        </div>
                      )}
                    </>
                  )}

                  <label style={{ display: 'grid', gap: 5, fontSize: 12, fontWeight: 500 }}>
                    Expected arrival
                    <input
                      aria-label="Expected arrival"
                      type="datetime-local"
                      value={expectedArrivalAt}
                      onChange={event => setExpectedArrivalAt(event.target.value)}
                      style={field}
                    />
                  </label>

                  <label style={{ display: 'grid', gap: 5, fontSize: 12, fontWeight: 500 }}>
                    Transfer reason
                    <input
                      required
                      maxLength={255}
                      list="transfer-reason-suggestions"
                      aria-label="Transfer reason"
                      value={reason}
                      onChange={event => setReason(event.target.value)}
                      placeholder="Showroom replenishment (or select)"
                      style={field}
                    />
                    <datalist id="transfer-reason-suggestions">
                      <option value="Showroom replenishment" />
                      <option value="Karigar / Workshop craftsmanship &amp; setting" />
                      <option value="Customer viewing &amp; bridal trial" />
                      <option value="Exhibition / Trunk show stock" />
                      <option value="Vault / Safe custody storage" />
                      <option value="Quality inspection &amp; hallmarking" />
                      <option value="Branch inventory rebalancing" />
                      <option value="Damaged / Polishing return" />
                    </datalist>
                  </label>

                  <label style={{ display: 'grid', gap: 5, fontSize: 12, fontWeight: 500, gridColumn: '1 / -1' }}>
                    Notes
                    <textarea
                      maxLength={1000}
                      aria-label="Transfer notes"
                      value={notes}
                      onChange={event => setNotes(event.target.value)}
                      rows={2}
                      style={{ ...field, resize: 'vertical' }}
                    />
                  </label>
                </div>

                {/* Items Selection Section */}
                {formTransferType === 'INTRA_BRANCH' ? (
                  <div style={{ display: 'grid', gap: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'end' }}>
                      <div>
                        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>Warehouse Stock Items</h3>
                        <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                          {formSourceWarehouseId
                            ? `Showing active IN STOCK items in selected warehouse (${availableItems.length} available).`
                            : 'Choose a source warehouse first to load its stock.'}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        {availableItems.length > 0 && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={allAvailableSelected ? handleDeselectAll : handleSelectAll}
                            style={{ whiteSpace: 'nowrap' }}
                          >
                            {allAvailableSelected ? 'Deselect All' : `Select All (${availableItems.length})`}
                          </button>
                        )}
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', width: 'min(320px, 100%)' }}>
                          <Search size={13} style={{ position: 'absolute', left: 10, color: 'var(--color-muted-foreground)', pointerEvents: 'none' }} />
                          <input
                            aria-label="Search available items"
                            disabled={!formSourceWarehouseId}
                            value={itemSearch}
                            onChange={event => { setItemSearch(event.target.value); setItemPage(1) }}
                            placeholder="Search by SKU, name, barcode, or bin..."
                            style={{ ...field, paddingLeft: 30, paddingRight: itemSearch ? 28 : 10, width: '100%' }}
                          />
                          {itemSearch && (
                            <button
                              type="button"
                              aria-label="Clear item search"
                              onClick={() => { setItemSearch(''); setItemPage(1) }}
                              style={{ position: 'absolute', right: 8, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', display: 'flex' }}
                            >
                              <X size={13} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div style={{ border: '1px solid var(--color-border)', borderRadius: 8, maxHeight: 280, overflow: 'auto' }}>
                      {!formSourceWarehouseId ? (
                        <div style={{ padding: 20, textAlign: 'center', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                          Choose a source warehouse above to load its available products.
                        </div>
                      ) : itemsLoading || (itemsFetching && !sourceItems) ? (
                        <p role="status" style={{ padding: 14, fontSize: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                          <RefreshCw size={14} className="animate-spin" /> Loading warehouse stock…
                        </p>
                      ) : itemsError ? (
                        <p role="alert" style={{ padding: 14, fontSize: 12, color: 'hsl(var(--destructive))' }}>
                          Available source stock could not be loaded: {itemsErrorValue instanceof Error ? itemsErrorValue.message : 'Unknown error'}
                        </p>
                      ) : availableItems.length === 0 ? (
                        <div style={{ padding: 22, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                          <Package size={26} style={{ margin: '0 auto 8px', opacity: 0.6 }} />
                          <div style={{ fontWeight: 600 }}>No eligible stock in this warehouse{itemSearch.trim() ? ` matching "${itemSearch.trim()}"` : ''}.</div>
                          <div style={{ fontSize: 11, marginTop: 4 }}>
                            Only active IN STOCK products with positive balance in this warehouse are shown. Select another warehouse or adjust the search query.
                          </div>
                        </div>
                      ) : (
                        <>
                          {itemsFetching && (
                            <div role="status" style={{ padding: '4px 12px', fontSize: 11, color: 'hsl(var(--primary))', background: 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)', borderBottom: '1px solid var(--color-border)' }}>
                              Refreshing warehouse inventory…
                            </div>
                          )}
                          <div
                            style={{
                              display: 'grid',
                              gridTemplateColumns: 'minmax(210px, 1.5fr) repeat(5, minmax(74px, .65fr)) 68px',
                              gap: 8,
                              padding: '8px 12px',
                              background: 'hsl(var(--muted))',
                              borderBottom: '1px solid var(--color-border)',
                              fontSize: 10,
                              fontWeight: 700,
                              color: 'var(--color-muted-foreground)',
                              textTransform: 'uppercase',
                              letterSpacing: '0.04em',
                            }}
                          >
                            <span>Item Details</span>
                            <span>Gross Wt</span>
                            <span>Stone Wt</span>
                            <span>Net Wt</span>
                            <span>Qty / Fine</span>
                            <span>Bin / Status</span>
                            <span>Inspect</span>
                          </div>
                          {availableItems.map(item => {
                            const unitSuffix = item.unit === 'GRAM' ? 'g' : item.unit === 'CARAT' ? 'ct' : Number(item.quantity ?? 1) === 1 ? 'pc' : 'pcs'
                            const isInspected = inspectedItemId === item.id
                            return (
                              <div
                                key={item.id}
                                style={{
                                  display: 'grid',
                                  gridTemplateColumns: 'minmax(210px, 1.5fr) repeat(5, minmax(74px, .65fr)) 68px',
                                  gap: 8,
                                  alignItems: 'center',
                                  padding: '9px 12px',
                                  borderBottom: '1px solid var(--color-border)',
                                  fontSize: 11,
                                  background: selectedItems.has(item.id)
                                    ? 'color-mix(in srgb, hsl(var(--primary)) 8%, var(--color-card))'
                                    : isInspected
                                      ? 'color-mix(in srgb, hsl(var(--muted)) 50%, var(--color-card))'
                                      : 'transparent',
                                }}
                              >
                                <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer', minWidth: 0 }}>
                                  <input
                                    type="checkbox"
                                    checked={selectedItems.has(item.id)}
                                    onChange={() => toggleItem(item)}
                                    aria-label={`Select ${item.sku} ${item.name}`}
                                    style={{ marginTop: 2, flexShrink: 0 }}
                                  />
                                  <span style={{ minWidth: 0 }}>
                                    <strong style={{ color: 'hsl(var(--primary))' }}>{item.sku}</strong>
                                    <br />
                                    <span style={{ overflowWrap: 'anywhere', fontWeight: 600 }}>{item.name}</span>
                                    <br />
                                    <small style={{ color: 'var(--color-muted-foreground)' }}>
                                      {item.barcode || item.itemCode || 'No barcode'} · {item.product?.metalType || item.itemType} · {item.purity || item.product?.purity || 'Purity N/A'}
                                    </small>
                                  </span>
                                </label>
                                <span><strong>{weight(item.grossWeight)}</strong></span>
                                <span>{weight(item.stoneWeight)}</span>
                                <span><strong>{weight(item.netWeight)}</strong></span>
                                <span>
                                  <strong>{Number(item.quantity ?? 1)} {unitSuffix}</strong>
                                  <br />
                                  <small style={{ color: 'var(--color-muted-foreground)' }}>Fine {weight(item.fineWeight)}</small>
                                </span>
                                <span>
                                  <strong>{locationLabel(item.location)}</strong>
                                  <br />
                                  <small style={{ color: 'hsl(142, 65%, 38%)', fontWeight: 600 }}>{item.status.replace('_', ' ')}</small>
                                </span>
                                <div>
                                  <button
                                    type="button"
                                    className={`btn ${isInspected ? 'btn-primary' : 'btn-secondary'} btn-sm`}
                                    aria-label={`Inspect ${item.sku}`}
                                    onClick={() => setInspectedItemId(isInspected ? undefined : item.id)}
                                    style={{ padding: '2px 7px', fontSize: 10 }}
                                  >
                                    {isInspected ? 'Viewing' : 'Details'}
                                  </button>
                                </div>
                              </div>
                            )
                          })}
                        </>
                      )}
                    </div>

                    {formSourceWarehouseId && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                        <span>Page {sourceItems?.meta.page ?? itemPage} of {Math.max(1, sourceItems?.meta.totalPages ?? 1)} · {sourceItems?.meta.total || availableItems.length} available items</span>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button type="button" className="btn btn-secondary btn-sm" disabled={itemPage <= 1} onClick={() => setItemPage(current => current - 1)}>
                            <ChevronLeft size={13} /> Previous
                          </button>
                          <button type="button" className="btn btn-secondary btn-sm" disabled={itemPage >= (sourceItems?.meta.totalPages ?? 1)} onClick={() => setItemPage(current => current + 1)}>
                            Next <ChevronRight size={13} />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Loose / Bulk Item Transfer Quantity & Weight Adjustments */}
                    {selectedList.some(item => getTransferItemValues(item).isLoose) && (
                      <div style={{ border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden' }}>
                        <div style={{ padding: '8px 12px', background: 'hsl(var(--muted))', fontSize: 11, fontWeight: 700, borderBottom: '1px solid var(--color-border)' }}>
                          Loose / Bulk Transfer Quantities & Balance Impact
                        </div>
                        <div style={{ display: 'grid', gap: 0 }}>
                          {selectedList.filter(item => getTransferItemValues(item).isLoose).map(item => {
                            const vals = getTransferItemValues(item)
                            const remGross = Math.max(0, Number((vals.availGross - vals.grossWeight).toFixed(4)))
                            const remQty = Math.max(0, Number((vals.availQty - vals.quantity).toFixed(4)))
                            return (
                              <div
                                key={`loose-${item.id}`}
                                style={{
                                  display: 'grid',
                                  gridTemplateColumns: 'minmax(160px, 1.3fr) repeat(4, minmax(95px, 1fr))',
                                  gap: 8,
                                  padding: '8px 12px',
                                  alignItems: 'center',
                                  borderBottom: '1px solid var(--color-border)',
                                  fontSize: 11,
                                }}
                              >
                                <div>
                                  <strong style={{ color: 'hsl(var(--primary))' }}>{item.sku}</strong>
                                  <div style={{ color: 'var(--color-muted-foreground)' }}>Avail: {vals.availQty} · {weight(vals.availGross)}</div>
                                </div>
                                <label style={{ display: 'grid', gap: 2 }}>
                                  <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>Transfer Qty</span>
                                  <input
                                    type="number"
                                    min={item.unit === 'PIECE' ? 1 : 0}
                                    step={item.unit === 'PIECE' ? 1 : '0.001'}
                                    max={item.unit === 'PIECE' ? vals.availQty : undefined}
                                    aria-label={`Transfer quantity for ${item.sku}`}
                                    value={looseTransfers.get(item.id)?.quantity ?? String(vals.availQty)}
                                    onChange={e => setLooseTransfers(prev => {
                                      const next = new Map(prev)
                                      const cur = next.get(item.id) ?? { quantity: String(vals.availQty), grossWeight: String(vals.availGross) }
                                      next.set(item.id, { ...cur, quantity: e.target.value })
                                      return next
                                    })}
                                    style={{ ...field, padding: '3px 6px', minHeight: 28, fontSize: 11 }}
                                  />
                                </label>
                                <label style={{ display: 'grid', gap: 2 }}>
                                  <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>Transfer Gross (g)</span>
                                  <input
                                    type="number"
                                    min={0}
                                    step="0.001"
                                    max={vals.availGross}
                                    aria-label={`Transfer gross weight for ${item.sku}`}
                                    value={looseTransfers.get(item.id)?.grossWeight ?? String(vals.availGross)}
                                    onChange={e => setLooseTransfers(prev => {
                                      const next = new Map(prev)
                                      const cur = next.get(item.id) ?? { quantity: String(vals.availQty), grossWeight: String(vals.availGross) }
                                      next.set(item.id, { ...cur, grossWeight: e.target.value })
                                      return next
                                    })}
                                    style={{ ...field, padding: '3px 6px', minHeight: 28, fontSize: 11 }}
                                  />
                                </label>
                                <div>
                                  <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)', display: 'block' }}>Auto Net / Fine</span>
                                  <strong>{weight(vals.netWeight)} / {weight(vals.fineWeight)}</strong>
                                </div>
                                <div>
                                  <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)', display: 'block' }}>Remaining Stock</span>
                                  <strong style={{ color: remGross < 0 ? 'hsl(var(--destructive))' : undefined }}>
                                    {remQty} · {weight(remGross)}
                                  </strong>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )}

                    <div aria-live="polite" style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 12, background: 'color-mix(in srgb, var(--color-muted) 60%, var(--color-card))', padding: '10px 14px', borderRadius: 8 }}>
                      <strong>{selectedItems.size} selected</strong>
                      <span>Gross: <strong>{weight(totalGross)}</strong></span>
                      <span>Stone: <strong>{weight(selectedList.reduce((s, item) => s + Number(item.stoneWeight || 0), 0))}</strong></span>
                      <span>Net: <strong>{weight(totalNet)}</strong></span>
                      <span>Fine: <strong>{weight(totalFine)}</strong></span>
                    </div>

                    {selectedList.length > 0 && (
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {selectedList.map(item => (
                          <button type="button" key={item.id} className="btn btn-secondary btn-sm" onClick={() => toggleItem(item)} aria-label={`Remove ${item.sku}`}>
                            {item.sku} <X size={12} />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  /* INTER_BRANCH Items Request Section */
                  <div style={{ display: 'grid', gap: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', flexWrap: 'wrap', gap: 8 }}>
                      <div>
                        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>Jewellery Items Requested</h3>
                        <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                          {destBranchId
                            ? `Select jewellery from ${destBranches.find(b => b.id === destBranchId)?.name || 'supplying branch'} catalogue to specify requested quantity and estimated weight.`
                            : 'Select the branch you want to request jewellery from.'}
                        </span>
                      </div>
                    </div>

                    {!destBranchId ? (
                      <div style={{ padding: 24, textAlign: 'center', background: 'var(--color-muted)', borderRadius: 8, border: '1px dashed var(--color-border)' }}>
                        <Building2 size={32} style={{ margin: '0 auto 8px', opacity: 0.6 }} />
                        <strong style={{ display: 'block', fontSize: 14 }}>Select the branch you want to request jewellery from</strong>
                        <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)', display: 'block', marginTop: 4 }}>
                          Choose a supplying branch in the dropdown above to view eligible catalogue items and create your request.
                        </span>
                      </div>
                    ) : (
                      <>
                        {/* Catalogue Picker */}
                        <div style={{ border: '1px solid var(--color-border)', borderRadius: 8, padding: 12, background: 'var(--color-card)', display: 'grid', gap: 10 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 12, fontWeight: 600 }}>
                              Browse Supplying Store Catalogue ({availableItems.length} eligible items)
                            </span>
                            <div style={{ position: 'relative', display: 'flex', alignItems: 'center', width: 'min(320px, 100%)' }}>
                              <Search size={13} style={{ position: 'absolute', left: 10, color: 'var(--color-muted-foreground)', pointerEvents: 'none' }} />
                              <input
                                aria-label="Search available items"
                                value={itemSearch}
                                onChange={event => { setItemSearch(event.target.value); setItemPage(1) }}
                                placeholder="Search by SKU, name, barcode, or bin..."
                                style={{ ...field, paddingLeft: 30, width: '100%' }}
                              />
                            </div>
                          </div>

                          <div style={{ border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden' }}>
                            {itemsLoading || (itemsFetching && !sourceItems) ? (
                              <p role="status" style={{ padding: 12, fontSize: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                                <RefreshCw size={14} className="animate-spin" /> Loading supplying store stock…
                              </p>
                            ) : itemsError ? (
                              <p role="alert" style={{ padding: 12, fontSize: 12, color: 'hsl(var(--destructive))' }}>
                                Could not load stock from supplying branch: {itemsErrorValue instanceof Error ? itemsErrorValue.message : 'Unknown error'}
                              </p>
                            ) : availableItems.length === 0 ? (
                              <div style={{ padding: 16, textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 12 }}>
                                No eligible IN STOCK items found at this branch{itemSearch.trim() ? ` matching "${itemSearch.trim()}"` : ''}.
                              </div>
                            ) : (
                              <StickyTableContainer
                                maxHeight="200px"
                                scrollbarLabel="Available Items catalogue horizontal scrollbar"
                                hideNativeScrollbar
                                style={{ border: 'none', borderRadius: 0, background: 'transparent' }}
                              >
                                <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                                  <thead>
                                    <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)', fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                                      <th style={{ padding: '8px 12px', textAlign: 'left' }}>Item / Barcode</th>
                                      <th style={{ padding: '8px 12px', textAlign: 'left' }}>Warehouse / Bin</th>
                                      <th style={{ padding: '8px 12px', textAlign: 'left' }}>Metal / Purity</th>
                                      <th style={{ padding: '8px 12px', textAlign: 'right' }}>Gross / Stone / Net</th>
                                      <th style={{ padding: '8px 12px', textAlign: 'right' }}>Avail Qty</th>
                                      <th style={{ padding: '8px 12px', textAlign: 'right' }}>Action</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {availableItems.map(item => {
                                      const isAdded = requestedItems.some(r => r.id === item.id || r.inventoryItemId === item.id)
                                      return (
                                        <tr key={item.id} style={{ borderBottom: '1px solid var(--color-border)', background: isAdded ? 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)' : 'transparent' }}>
                                          <td style={{ padding: '8px 12px' }}>
                                            <strong style={{ color: 'hsl(var(--primary))' }}>{item.sku}</strong> · <span>{item.name}</span>
                                            <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>{item.barcode || item.itemCode || 'No barcode'}</div>
                                          </td>
                                          <td style={{ padding: '8px 12px', fontSize: 11 }}>
                                            <div>{item.warehouse?.name || 'Supplying Warehouse'}</div>
                                            <div style={{ color: 'var(--color-muted-foreground)' }}>{locationLabel(item.location)}</div>
                                          </td>
                                          <td style={{ padding: '8px 12px' }}>
                                            {item.product?.metalType || item.itemType || 'Gold'} {item.purity ? `· ${item.purity}` : ''}
                                          </td>
                                          <td style={{ padding: '8px 12px', textAlign: 'right' }}>
                                            <strong>{weight(item.grossWeight)}</strong>
                                            <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>
                                              St: {weight(item.stoneWeight)} · Net: {weight(item.netWeight)}
                                            </div>
                                          </td>
                                          <td style={{ padding: '8px 12px', textAlign: 'right' }}>
                                            <strong>{Number(item.quantity ?? 1)}</strong>
                                          </td>
                                          <td style={{ padding: '8px 12px', textAlign: 'right' }}>
                                            <div style={{ display: 'inline-flex', gap: 6 }}>
                                              <button
                                                type="button"
                                                className="btn btn-ghost btn-sm"
                                                onClick={() => setInspectedItemId(item.id)}
                                                style={{ padding: '3px 7px', fontSize: 11 }}
                                                aria-label={`Inspect ${item.sku}`}
                                              >
                                                Details
                                              </button>
                                              <button
                                                type="button"
                                                className={`btn ${isAdded ? 'btn-secondary' : 'btn-primary'} btn-sm`}
                                                onClick={() => addOrToggleRequestedItem(item)}
                                                style={{ padding: '3px 8px', fontSize: 11 }}
                                                aria-label={isAdded ? `Remove ${item.sku}` : `Add ${item.sku}`}
                                              >
                                                {isAdded ? 'Added ✓' : '+ Add to Request'}
                                              </button>
                                            </div>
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

                        {/* Table of Requested Items */}
                        <div style={{ display: 'grid', gap: 8 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <strong style={{ fontSize: 13 }}>Items in Request ({requestedItems.length})</strong>
                          </div>

                          {requestedItems.length === 0 ? (
                            <div style={{ padding: 14, textAlign: 'center', background: 'var(--color-muted)', borderRadius: 8, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                              No items added to this request yet. Click "+ Add to Request" from the catalogue above.
                            </div>
                          ) : (
                            <div
                              data-testid="requested-items-table-region"
                              style={{ border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden' }}
                            >
                              <StickyTableContainer
                                maxHeight="260px"
                                scrollbarLabel="Items in Request horizontal scrollbar"
                                hideNativeScrollbar
                                style={{ border: 'none', borderRadius: 0, background: 'transparent' }}
                              >
                                <table style={{ width: 'max-content', borderCollapse: 'collapse', fontSize: 12, minWidth: 640 }}>
                                  <thead>
                                    <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)', fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                                      <th style={{ padding: '8px 12px', textAlign: 'left' }}>Item / SKU</th>
                                      <th style={{ padding: '8px 12px', textAlign: 'left' }}>Metal / Purity</th>
                                      <th style={{ padding: '8px 12px', textAlign: 'center', width: 90 }}>Qty (pcs) *</th>
                                      <th style={{ padding: '8px 12px', textAlign: 'center', width: 110 }}>Est. Gross (g) *</th>
                                      <th style={{ padding: '8px 12px', textAlign: 'left' }}>Item Notes</th>
                                      <th style={{ padding: '8px 12px', textAlign: 'center', width: 50 }}></th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {requestedItems.map(item => (
                                      <tr key={item.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                                        <td style={{ padding: '8px 12px' }}>
                                          <strong style={{ color: 'hsl(var(--primary))' }}>{item.sku}</strong>
                                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{item.name}</div>
                                        </td>
                                        <td style={{ padding: '8px 12px', fontSize: 11 }}>
                                          {item.metalType || '—'} {item.purity ? `· ${item.purity}` : ''}
                                        </td>
                                        <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                                          <input
                                            type="number"
                                            min={1}
                                            required
                                            aria-label={`Quantity for ${item.sku}`}
                                            value={item.quantity}
                                            onChange={e => updateRequestedItem(item.id, { quantity: Math.max(1, Number(e.target.value) || 1) })}
                                            style={{ ...field, width: 70, textAlign: 'center', padding: '4px 6px', minHeight: 30 }}
                                          />
                                        </td>
                                        <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                                          <input
                                            type="number"
                                            step="0.001"
                                            min={0}
                                            required
                                            aria-label={`Gross weight for ${item.sku}`}
                                            value={item.grossWeight}
                                            onChange={e => updateRequestedItem(item.id, { grossWeight: Math.max(0, Number(e.target.value) || 0) })}
                                            style={{ ...field, width: 90, textAlign: 'center', padding: '4px 6px', minHeight: 30 }}
                                          />
                                        </td>
                                        <td style={{ padding: '8px 12px' }}>
                                          <input
                                            type="text"
                                            placeholder="Specific requirements..."
                                            aria-label={`Notes for ${item.sku}`}
                                            value={item.notes || ''}
                                            onChange={e => updateRequestedItem(item.id, { notes: e.target.value })}
                                            style={{ ...field, padding: '4px 8px', minHeight: 30 }}
                                          />
                                        </td>
                                        <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                                          <button
                                            type="button"
                                            className="btn btn-ghost btn-sm"
                                            onClick={() => removeRequestedItem(item.id)}
                                            aria-label={`Remove ${item.sku}`}
                                            style={{ padding: 4 }}
                                          >
                                            <X size={15} color="hsl(var(--destructive))" />
                                          </button>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </StickyTableContainer>
                            </div>
                          )}

                          {/* Live Totals Summary */}
                          <div aria-live="polite" style={{ display: 'flex', gap: 20, flexWrap: 'wrap', fontSize: 13, background: 'hsl(var(--muted))', padding: '12px 16px', borderRadius: 8, fontWeight: 500 }}>
                            <span>Total Items: <strong>{totalRequestedCount}</strong></span>
                            <span>Total Quantity: <strong>{totalRequestedQuantity} pcs</strong></span>
                            <span>Total Est. Gross: <strong>{weight(totalRequestedGrossWeight)}</strong></span>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* Authoritative Read-Only Stock Details Card (fetched via /api/v1/inventory/:id) */}
                {(() => {
                  if (!inspectedItemId) return null
                  const cachedItem =
                    selectedItems.get(inspectedItemId) ||
                    availableItems.find(i => i.id === inspectedItemId)
                  const authItem =
                    inspectedItemDetail && inspectedItemDetail.id === inspectedItemId
                      ? inspectedItemDetail
                      : cachedItem
                  const errStatus = (inspectedItemErrorValue as any)?.status
                  const hasAuthErr = Boolean(errStatus && errStatus >= 400)
                  if (!authItem && !inspectedItemLoading && !hasAuthErr) return null
                  const authWhId = authItem ? (authItem.warehouseId || authItem.warehouse?.id) : ''
                  const staleWhMismatch = Boolean(
                    authItem &&
                    formTransferType === 'INTRA_BRANCH' &&
                    formSourceWarehouseId &&
                    authWhId &&
                    authWhId !== formSourceWarehouseId,
                  )
                  const unitLabel = authItem?.unit === 'GRAM' ? 'g' : authItem?.unit === 'CARAT' ? 'ct' : Number(authItem?.quantity ?? 1) === 1 ? 'pc' : 'pcs'
                  return (
                    <section
                      aria-label="Current stock details"
                      style={{
                        border: staleWhMismatch || hasAuthErr ? '1px solid hsl(var(--destructive))' : '1px solid var(--color-border)',
                        borderRadius: 10,
                        padding: 12,
                        background: 'color-mix(in srgb, var(--color-muted) 45%, var(--color-card))',
                        display: 'grid',
                        gap: 10,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700 }}>
                          <Info size={14} color="hsl(var(--primary))" />
                          <span>Current Stock Details (Read-Only)</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--color-muted-foreground)', padding: '2px 7px', borderRadius: 4, background: 'var(--color-muted)' }}>
                            {inspectedItemLoading || inspectedItemFetching
                              ? 'Fetching backend record…'
                              : inspectedItemDetail?.id === inspectedItemId
                                ? 'Authoritative Inventory Record'
                                : 'Cached Warehouse Stock'}
                          </span>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            aria-label="Close item details"
                            onClick={() => setInspectedItemId(undefined)}
                            style={{ padding: 2 }}
                          >
                            <X size={13} />
                          </button>
                        </div>
                      </div>
                      {hasAuthErr && (
                        <div role="alert" style={{ fontSize: 11, color: 'hsl(var(--destructive))' }}>
                          Failed to fetch authoritative product details: {inspectedItemErrorValue instanceof Error ? inspectedItemErrorValue.message : 'Inventory record unavailable'}
                        </div>
                      )}
                      {staleWhMismatch && (
                        <div role="alert" style={{ fontSize: 11, color: 'hsl(var(--destructive))', fontWeight: 600 }}>
                          This product is currently in {authItem?.warehouse?.name || authWhId} and cannot be transferred from the selected warehouse.
                        </div>
                      )}
                      {authItem && (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8, fontSize: 11 }}>
                          <div><span style={{ color: 'var(--color-muted-foreground)', display: 'block' }}>Product & SKU</span><strong>{authItem.name}</strong><div>{authItem.sku}</div></div>
                          <div><span style={{ color: 'var(--color-muted-foreground)', display: 'block' }}>Barcode / Code</span><strong>{authItem.barcode || authItem.itemCode || '—'}</strong></div>
                          <div><span style={{ color: 'var(--color-muted-foreground)', display: 'block' }}>Warehouse / Bin</span><strong>{authItem.warehouse?.name || '—'}</strong><div>Bin: {locationLabel(authItem.location)}</div></div>
                          <div><span style={{ color: 'var(--color-muted-foreground)', display: 'block' }}>Metal / Purity</span><strong>{authItem.product?.metalType || authItem.itemType} · {authItem.purity || authItem.product?.purity || 'N/A'}</strong></div>
                          <div><span style={{ color: 'var(--color-muted-foreground)', display: 'block' }}>Gross / Stone Wt</span><strong>{weight(authItem.grossWeight)}</strong><div>Stone: {weight(authItem.stoneWeight)}</div></div>
                          <div><span style={{ color: 'var(--color-muted-foreground)', display: 'block' }}>Net / Fine Wt</span><strong>{weight(authItem.netWeight)}</strong><div>Fine: {weight(authItem.fineWeight)}</div></div>
                          <div><span style={{ color: 'var(--color-muted-foreground)', display: 'block' }}>Available Balance</span><strong>{Number(authItem.quantity ?? 1)} {unitLabel}</strong><div>Status: {authItem.status}</div></div>
                        </div>
                      )}
                    </section>
                  )
                })()}

                {/* Inline Transfer Validation Alert */}
                {transferValidationError && (
                  (formTransferType === 'INTRA_BRANCH' && (!formSourceWarehouseId || selectedItems.size > 0 || formSourceWarehouseId === formDestWarehouseId)) ||
                  (formTransferType === 'INTER_BRANCH' && Boolean(destBranchId) && requestedItems.length > 0 && transferValidationError !== 'Enter a transfer reason.')
                ) && (
                  <div
                    role="alert"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '8px 12px',
                      borderRadius: 8,
                      fontSize: 12,
                      background: 'color-mix(in srgb, hsl(var(--destructive)) 10%, var(--color-card))',
                      border: '1px solid hsl(var(--destructive))',
                      color: 'hsl(var(--destructive))',
                    }}
                  >
                    <AlertTriangle size={14} className="shrink-0" />
                    <span>{transferValidationError}</span>
                  </div>
                )}

                <footer style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, borderTop: '1px solid var(--color-border)', paddingTop: 14 }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={resetForm}>Cancel</button>
                  <button
                    type="submit"
                    className="btn btn-primary btn-sm"
                    disabled={
                      requestMutation.isPending ||
                      createWarehouseMutation.isPending ||
                      (formTransferType === 'INTRA_BRANCH' && (
                        !formSourceWarehouseId ||
                        selectedItems.size === 0 ||
                        (transferValidationError !== null && transferValidationError !== 'Enter a transfer reason.')
                      )) ||
                      (formTransferType === 'INTER_BRANCH' && (
                        !destBranchId ||
                        requestedItems.length === 0 ||
                        (transferValidationError !== null && transferValidationError !== 'Enter a transfer reason.')
                      ))
                    }
                    style={{ padding: '0 18px', height: 34, fontWeight: 600 }}
                  >
                    {requestMutation.isPending
                      ? 'Processing…'
                      : formTransferType === 'INTRA_BRANCH' && directDispatch
                        ? 'Dispatch Now'
                        : formTransferType === 'INTER_BRANCH'
                          ? 'Submit Branch Request'
                          : 'Request Approval'}
                  </button>
                </footer>
              </>
            )}
          </form>
        </div>
      )}

      {/* STOCK PREPARATION & ALLOCATION DRAWER / MODAL */}
      {preparingTransfer && (
        <div role="dialog" aria-modal="true" aria-labelledby="stock-prep-title" style={{ position: 'fixed', inset: 0, zIndex: 310, background: 'rgba(0,0,0,.6)', backdropFilter: 'blur(4px)', display: 'grid', placeItems: 'center', padding: 12 }}>
          <div data-testid="prepare-transfer-drawer" style={{ ...card, width: 'min(1100px, 100%)', maxHeight: '94vh', overflow: 'auto', display: 'grid', gap: 16, boxShadow: '0 20px 40px rgba(0,0,0,0.35)' }}>
            <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid var(--color-border)', paddingBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: 'color-mix(in srgb, #10b981 15%, var(--color-card))', display: 'grid', placeItems: 'center', color: '#10b981' }}>
                  <PackageCheck size={20} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <h2 id="stock-prep-title" style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Prepare &amp; Allocate Stock</h2>
                    <span style={{ ...statusStyle(preparingTransfer.status), padding: '2px 8px', borderRadius: 4, fontWeight: 700, fontSize: 11 }}>
                      {preparingTransfer.status === 'APPROVED' ? 'ACCEPTED' : preparingTransfer.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p style={{ margin: '4px 0 0', color: 'var(--color-muted-foreground)', fontSize: 12 }}>
                    Transfer Reference: <strong style={{ color: 'hsl(var(--primary))' }}>{preparingTransfer.transferNumber}</strong> · Requesting Store: <strong>{preparingTransfer.sourceWarehouse?.branch?.name || branches.find(b => b.id === preparingTransfer.sourceBranchId)?.name || destBranches.find(b => b.id === preparingTransfer.sourceBranchId)?.name || preparingTransfer.sourceBranchId || 'Requesting Store'}</strong> · Supplying Store: <strong>{preparingTransfer.destWarehouse?.branch?.name || branches.find(b => b.id === preparingTransfer.destBranchId)?.name || destBranches.find(b => b.id === preparingTransfer.destBranchId)?.name || preparingTransfer.destBranchId || 'Supplying Store'}</strong>
                  </p>
                </div>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" aria-label="Close preparation drawer" onClick={() => setPreparingTransfer(null)}>
                <X size={18} />
              </button>
            </header>

            {/* Supplying Warehouse Selector */}
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 1fr) minmax(220px, .8fr)', gap: 12, alignItems: 'end', background: 'var(--color-muted)', padding: '12px 16px', borderRadius: 8 }}>
              <label style={{ display: 'grid', gap: 5, fontSize: 12, fontWeight: 500 }}>
                <strong>Supplying Warehouse *</strong>
                <select
                  required
                  aria-label="Supplying warehouse"
                  value={prepWarehouseId}
                  onChange={e => handlePrepWarehouseChange(e.target.value)}
                  style={field}
                >
                  {warehousesLoading ? (
                    <option value="" disabled>Loading active warehouses...</option>
                  ) : (
                    <option value="">Select Supplying Warehouse...</option>
                  )}
                  {activeWarehouses
                    .filter(w => !preparingTransfer.destBranchId || (w.branchId ?? '__company__') === preparingTransfer.destBranchId || w.branchId === null)
                    .map(w => (
                      <option key={w.id} value={w.id}>
                        {w.name} · {branchLabel(w)} ({getWarehouseItemCount(w.id)} items in stock)
                      </option>
                    ))}
                </select>
              </label>
              <label style={{ display: 'grid', gap: 5, fontSize: 12, fontWeight: 500 }}>
                <span>Filter Stock by SKU, Name, Barcode, or Bin</span>
                <input
                  aria-label="Search warehouse stock for allocation"
                  disabled={!prepWarehouseId}
                  value={prepItemSearch}
                  onChange={e => setPrepItemSearch(e.target.value)}
                  placeholder="Search selected warehouse stock..."
                  style={field}
                />
              </label>
            </div>
            {(prepStockLoading || prepStockFetching) && prepWarehouseId && (
              <div role="status" style={{ fontSize: 11, color: 'hsl(var(--primary))', display: 'flex', alignItems: 'center', gap: 6 }}>
                <RefreshCw size={12} className="animate-spin" /> Loading eligible items in supplying warehouse…
              </div>
            )}

            {/* Live Metrics Summary Bar */}
            <div
              aria-live="polite"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                gap: 12,
                background: 'var(--color-card)',
                border: '1px solid var(--color-border)',
                borderRadius: 8,
                padding: 14,
              }}
            >
              <div>
                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'block' }}>Total Accepted</span>
                <strong style={{ fontSize: 16 }}>{prepLiveQuantities.requestedQty} pcs</strong>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{weight(prepLiveQuantities.requestedWeight)}</div>
              </div>
              <div>
                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'block' }}>Allocated Stock</span>
                <strong style={{ fontSize: 16, color: 'hsl(142, 65%, 38%)' }}>{prepLiveQuantities.allocatedQty} pcs</strong>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{weight(prepLiveQuantities.allocatedWeight)}</div>
              </div>
              <div>
                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'block' }}>Remaining to Allocate</span>
                <strong style={{ fontSize: 16, color: prepLiveQuantities.remainingQty > 0 ? '#d97706' : 'hsl(142, 65%, 38%)' }}>
                  {prepLiveQuantities.remainingQty} pcs
                </strong>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{weight(prepLiveQuantities.remainingWeight)}</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'block' }}>Allocation Status</span>
                {prepLiveQuantities.isFullyAllocated ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'hsl(142, 65%, 38%)', fontWeight: 600, fontSize: 12 }}>
                    <CheckCircle2 size={14} /> Ready for Dispatch
                  </span>
                ) : (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#d97706', fontWeight: 600, fontSize: 12 }}>
                    <AlertTriangle size={14} /> Allocation Incomplete
                  </span>
                )}
              </div>
            </div>

            {/* Line Items Allocation Table */}
            <div style={{ border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden' }}>
              <StickyTableContainer
                maxHeight="320px"
                scrollbarLabel="Stock Preparation Allocation horizontal scrollbar"
                hideNativeScrollbar
                style={{ border: 'none', borderRadius: 0, background: 'transparent' }}
              >
                <table style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)', fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                      <th style={{ padding: '8px 12px', textAlign: 'left' }}>Requested Item</th>
                      <th style={{ padding: '8px 12px', textAlign: 'center', width: 90 }}>Qty</th>
                      <th style={{ padding: '8px 12px', textAlign: 'right', width: 110 }}>Est. Gross</th>
                      <th style={{ padding: '8px 12px', textAlign: 'left', minWidth: 360 }}>Allocated Physical Jewellery Stock</th>
                      <th style={{ padding: '8px 12px', textAlign: 'center', width: 110 }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {prepLiveAllocatedItems.map(({ line, allocatedInvId, allocatedItem }) => {
                      const isAllocated = Boolean(allocatedItem)
                      const warehouseStockItems = prepStockData?.items || []
                      const eligibleItems = warehouseStockItems.filter(inv => {
                        if (prepWarehouseId && (inv.warehouseId || inv.warehouse?.id) && (inv.warehouseId || inv.warehouse?.id) !== prepWarehouseId) {
                          return false
                        }
                        if (inv.id === allocatedInvId) return matchesSearchTerm(inv, prepItemSearch)
                        for (const [otherLineId, otherInvId] of lineAllocations.entries()) {
                          if (otherLineId !== line.id && otherInvId === inv.id) return false
                        }
                        return isEligibleStockItem(inv) && matchesSearchTerm(inv, prepItemSearch)
                      })

                      return (
                        <tr key={line.id} style={{ borderBottom: '1px solid var(--color-border)', background: isAllocated ? 'color-mix(in srgb, hsl(142, 65%, 38%) 5%, transparent)' : 'transparent' }}>
                          <td style={{ padding: '10px 12px' }}>
                            <strong style={{ color: 'hsl(var(--primary))' }}>{line.requestedSku || line.inventoryItem?.sku || 'Item'}</strong>
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{line.requestedName || line.inventoryItem?.name || '—'}</div>
                            {line.notes && <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', fontStyle: 'italic' }}>Note: {line.notes}</div>}
                          </td>
                          <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                            <strong>{Number(line.quantity || 1)}</strong>
                          </td>
                          <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                            {weight(line.grossWeight)}
                          </td>
                          <td style={{ padding: '10px 12px' }}>
                            {!prepWarehouseId ? (
                              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Select supplying warehouse first</span>
                            ) : isAllocated && allocatedItem ? (
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, background: 'var(--color-muted)', padding: '6px 10px', borderRadius: 6 }}>
                                <div>
                                  <strong style={{ color: 'hsl(var(--primary))' }}>{allocatedItem.sku}</strong> · <span>{allocatedItem.name}</span>
                                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                                    BC: {allocatedItem.barcode || allocatedItem.itemCode || '—'} · Gross: <strong>{weight(allocatedItem.grossWeight)}</strong> · Stone: <strong>{weight(allocatedItem.stoneWeight)}</strong> · Net: <strong>{weight(allocatedItem.netWeight)}</strong> · Purity: <strong>{allocatedItem.purity || '—'}</strong> · Bin: <strong>{locationLabel(allocatedItem.location)}</strong>
                                  </div>
                                </div>
                                <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    onClick={() => setInspectedPrepItemId(allocatedItem.id)}
                                    aria-label={`Inspect allocation ${allocatedItem.sku}`}
                                    style={{ padding: '3px 7px', fontSize: 11 }}
                                  >
                                    Details
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-ghost btn-sm"
                                    onClick={() => {
                                      setLineAllocations(prev => {
                                        const next = new Map(prev)
                                        next.delete(line.id)
                                        return next
                                      })
                                      if (inspectedPrepItemId === allocatedItem.id) {
                                        setInspectedPrepItemId(undefined)
                                      }
                                    }}
                                    aria-label={`Remove allocation for ${line.requestedSku || line.id}`}
                                    style={{ padding: '3px 8px', fontSize: 11, color: 'hsl(var(--destructive))' }}
                                  >
                                    Change
                                  </button>
                                </div>
                              </div>
                            ) : prepStockLoading ? (
                              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Loading eligible stock…</span>
                            ) : eligibleItems.length === 0 ? (
                              <div style={{ fontSize: 11, color: '#d97706', background: 'color-mix(in srgb, #d97706 10%, transparent)', padding: '6px 10px', borderRadius: 6 }}>
                                No eligible IN STOCK items available in this warehouse{prepItemSearch.trim() ? ` matching "${prepItemSearch.trim()}"` : ''}.
                              </div>
                            ) : (
                              <select
                                aria-label={`Allocate stock for ${line.requestedSku || line.id}`}
                                value=""
                                onChange={e => {
                                  const val = e.target.value
                                  if (val) {
                                    setLineAllocations(prev => new Map(prev).set(line.id, val))
                                    setInspectedPrepItemId(val)
                                  }
                                }}
                                style={{ ...field, fontSize: 11, minHeight: 32 }}
                              >
                                <option value="">Select matching available item ({eligibleItems.length} available)...</option>
                                {eligibleItems.map(inv => (
                                  <option key={inv.id} value={inv.id}>
                                    {inv.sku} · {inv.name} · {inv.barcode || inv.itemCode || 'No BC'} · Gross {weight(inv.grossWeight)} · Stone {weight(inv.stoneWeight)} · Net {weight(inv.netWeight)} · {inv.purity || 'Purity N/A'} · Qty {Number(inv.quantity || 1)} · Bin {locationLabel(inv.location)}
                                  </option>
                                ))}
                              </select>
                            )}
                          </td>
                          <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                            {isAllocated ? (
                              <span style={{ color: 'hsl(142, 65%, 38%)', background: 'color-mix(in srgb, hsl(142, 65%, 38%) 12%, var(--color-card))', padding: '3px 7px', borderRadius: 4, fontWeight: 700, fontSize: 10 }}>
                                ALLOCATED
                              </span>
                            ) : (
                              <span style={{ color: '#d97706', background: 'color-mix(in srgb, #d97706 12%, var(--color-card))', padding: '3px 7px', borderRadius: 4, fontWeight: 700, fontSize: 10 }}>
                                PENDING
                              </span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </StickyTableContainer>
            </div>

            {/* Authoritative Read-Only Stock Details for Inspected Allocation */}
            {(() => {
              if (!inspectedPrepItemId) return null
              const cached =
                (prepStockData?.items || []).find(i => i.id === inspectedPrepItemId) ||
                prepLiveAllocatedItems.find(x => x.allocatedItem?.id === inspectedPrepItemId)?.allocatedItem
              const authPrepItem =
                inspectedPrepDetail && inspectedPrepDetail.id === inspectedPrepItemId
                  ? inspectedPrepDetail
                  : cached
              if (!authPrepItem && !inspectedPrepLoading) return null
              return (
                <section
                  aria-label="Allocated stock details"
                  style={{
                    border: '1px solid var(--color-border)',
                    borderRadius: 8,
                    padding: 12,
                    background: 'color-mix(in srgb, var(--color-muted) 45%, var(--color-card))',
                    display: 'grid',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, fontWeight: 700 }}>
                    <span>Authoritative Physical Stock Details (Read-Only)</span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      aria-label="Close allocated details"
                      onClick={() => setInspectedPrepItemId(undefined)}
                      style={{ padding: 2 }}
                    >
                      <X size={13} />
                    </button>
                  </div>
                  {inspectedPrepLoading && !authPrepItem ? (
                    <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Fetching authoritative stock details…</div>
                  ) : authPrepItem ? (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: 8, fontSize: 11 }}>
                      <div><span style={{ color: 'var(--color-muted-foreground)', display: 'block' }}>Product & SKU</span><strong>{authPrepItem.name}</strong><div>{authPrepItem.sku}</div></div>
                      <div><span style={{ color: 'var(--color-muted-foreground)', display: 'block' }}>Barcode / Code</span><strong>{authPrepItem.barcode || authPrepItem.itemCode || '—'}</strong></div>
                      <div><span style={{ color: 'var(--color-muted-foreground)', display: 'block' }}>Warehouse / Bin</span><strong>{authPrepItem.warehouse?.name || '—'}</strong><div>Bin: {locationLabel(authPrepItem.location)}</div></div>
                      <div><span style={{ color: 'var(--color-muted-foreground)', display: 'block' }}>Metal / Purity</span><strong>{authPrepItem.product?.metalType || authPrepItem.itemType} · {authPrepItem.purity || authPrepItem.product?.purity || 'N/A'}</strong></div>
                      <div><span style={{ color: 'var(--color-muted-foreground)', display: 'block' }}>Gross / Stone</span><strong>{weight(authPrepItem.grossWeight)}</strong><div>Stone: {weight(authPrepItem.stoneWeight)}</div></div>
                      <div><span style={{ color: 'var(--color-muted-foreground)', display: 'block' }}>Net / Fine</span><strong>{weight(authPrepItem.netWeight)}</strong><div>Fine: {weight(authPrepItem.fineWeight)}</div></div>
                      <div><span style={{ color: 'var(--color-muted-foreground)', display: 'block' }}>Avail Qty / Status</span><strong>{Number(authPrepItem.quantity ?? 1)}</strong><div>{authPrepItem.status}</div></div>
                    </div>
                  ) : null}
                </section>
              )
            })()}

            {/* Guidance banner when incomplete */}
            {!prepLiveQuantities.isFullyAllocated && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'color-mix(in srgb, #d97706 10%, var(--color-card))', border: '1px solid #d97706', borderRadius: 8, padding: '10px 14px', fontSize: 12, color: '#d97706' }}>
                <AlertTriangle size={16} className="shrink-0" />
                <span>
                  All requested items must be allocated with available stock before marking ready for dispatch. Allocate physical jewellery items above to proceed.
                </span>
              </div>
            )}
            {prepLiveQuantities.isFullyAllocated && !isSavedAllocationValid && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'color-mix(in srgb, hsl(var(--primary)) 10%, var(--color-card))', border: '1px solid hsl(var(--primary))', borderRadius: 8, padding: '10px 14px', fontSize: 12, color: 'hsl(var(--primary))' }}>
                <CheckCircle2 size={16} className="shrink-0" />
                <span>
                  All items are allocated. Click <strong>Save Stock Allocation</strong> to reserve stock and proceed to dispatch.
                </span>
              </div>
            )}

            {/* Drawer Actions Footer */}
            <footer style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, borderTop: '1px solid var(--color-border)', paddingTop: 14 }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPreparingTransfer(null)}>
                Close
              </button>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={allocateMutation.isPending || !prepWarehouseId || lineAllocations.size === 0}
                  onClick={handleSaveAllocation}
                >
                  {allocateMutation.isPending ? 'Saving…' : 'Save Stock Allocation'}
                </button>
                {showMarkReadyButton && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={markReadyMutation.isPending || !isSavedAllocationValid}
                    onClick={handleMarkReadyForDispatch}
                  >
                    {markReadyMutation.isPending ? 'Marking…' : 'Mark Ready for Dispatch'}
                  </button>
                )}
                {preparingTransfer.status === 'READY_FOR_DISPATCH' && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={dispatchMutation.isPending || isAllocationStateDirty(preparingTransfer, prepWarehouseId, lineAllocations)}
                    title={isAllocationStateDirty(preparingTransfer, prepWarehouseId, lineAllocations) ? 'Save your stock allocation changes before dispatching.' : undefined}
                    onClick={handleDispatchFromPrep}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  >
                    <Send size={13} /> {dispatchMutation.isPending ? 'Dispatching…' : 'Mark In Transit (Dispatch)'}
                  </button>
                )}
              </div>
            </footer>
          </div>
        </div>
      )}

      {/* DETAIL MODAL */}
      {selectedTransfer && (() => {
        const modalReqStoreName = selectedTransfer.sourceBranch?.name
          || branches.find(b => b.id === selectedTransfer.sourceBranchId)?.name
          || (selectedTransfer.destWarehouse?.branch?.name !== 'Company-wide' ? selectedTransfer.destWarehouse?.branch?.name : '')
          || 'Requesting Store'

        const modalSuppStoreName = selectedTransfer.destBranch?.name
          || branches.find(b => b.id === selectedTransfer.destBranchId)?.name
          || (selectedTransfer.sourceWarehouse?.branch?.name !== 'Company-wide' ? selectedTransfer.sourceWarehouse?.branch?.name : '')
          || 'Supplying Store'

        const modalSourceStoreName = selectedTransfer.sourceWarehouse?.branch?.name && selectedTransfer.sourceWarehouse.branch.name !== 'Company-wide'
          ? `${selectedTransfer.sourceWarehouse.branch.name} (${selectedTransfer.sourceWarehouse.name})`
          : (selectedTransfer.sourceWarehouse?.name || selectedTransfer.sourceWarehouseId)

        const modalDestStoreName = selectedTransfer.destWarehouse?.branch?.name && selectedTransfer.destWarehouse.branch.name !== 'Company-wide'
          ? `${selectedTransfer.destWarehouse.branch.name} (${selectedTransfer.destWarehouse.name})`
          : (selectedTransfer.destWarehouse?.name || selectedTransfer.destWarehouseId)

        const isInterModal = selectedTransfer.transferType === 'INTER_BRANCH'

        const { isInterSender: isInterModalSender, isInterReceiver: isInterModalReceiver } = getInterBranchRole({
          isInter: isInterModal,
          userBranchId: effectiveUserBranchId,
          sourceBranchId: selectedTransfer.sourceBranchId,
          destBranchId: selectedTransfer.destBranchId,
          viewTab,
          transferredByUserId: selectedTransfer.transferredByUserId,
          userId: user?.id,
        })

        const isSameBranchModalUser = !isInterModal && (
          !userBranchId ||
          !selectedTransfer.destBranchId ||
          userBranchId === selectedTransfer.destBranchId ||
          userBranchId === selectedTransfer.sourceBranchId ||
          (selectedTransfer.destWarehouse?.branchId && userBranchId === selectedTransfer.destWarehouse.branchId)
        )

        const canModalUserReceive = isInterModal
          ? (!isInterModalSender &&
             (isInterModalReceiver || (!userBranchId && canTransfer) || (isOrgAdmin && canTransfer)) &&
             isTransferActionAllowed(selectedTransfer, 'receive', canTransfer))
          : (isSameBranchModalUser && isTransferActionAllowed(selectedTransfer, 'receive', canTransfer))

        return (
          <div role="dialog" aria-modal="true" aria-labelledby="transfer-detail-title" style={{ position: 'fixed', inset: 0, zIndex: 310, background: 'rgba(0,0,0,.6)', backdropFilter: 'blur(4px)', display: 'grid', placeItems: 'center', padding: 12 }}>
            <article style={{ ...card, width: 'min(900px, 100%)', maxHeight: '92vh', overflow: 'auto', boxShadow: '0 20px 40px rgba(0,0,0,0.35)' }}>
              <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 10, borderBottom: '1px solid var(--color-border)', paddingBottom: 12 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <h2 id="transfer-detail-title" style={{ margin: 0, fontSize: 18, fontWeight: 700, fontFamily: 'monospace' }}>{selectedTransfer.transferNumber}</h2>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: 12,
                        fontWeight: 600,
                        fontSize: 11,
                        background: selectedTransfer.transferType === 'INTER_BRANCH' ? 'color-mix(in srgb, #8b5cf6 15%, var(--color-card))' : 'color-mix(in srgb, #0ea5e9 15%, var(--color-card))',
                        color: selectedTransfer.transferType === 'INTER_BRANCH' ? '#7c3aed' : '#0284c7',
                      }}
                    >
                      {selectedTransfer.transferType === 'INTER_BRANCH' ? 'Inter-Branch Transfer' : 'Same-Branch Transfer'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6, flexWrap: 'wrap' }}>
                    <span style={{ ...statusStyle(selectedTransfer.status), padding: '4px 8px', borderRadius: 4, fontSize: 11, fontWeight: 700 }}>
                      {['TRANSFERRED', 'IN_TRANSIT'].includes(selectedTransfer.status)
                        ? 'IN TRANSIT'
                        : ['APPROVED', 'ACCEPTED'].includes(selectedTransfer.status) && selectedTransfer.transferType === 'INTER_BRANCH'
                        ? 'ACCEPTED'
                        : selectedTransfer.status}
                    </span>
                    {['TRANSFERRED', 'IN_TRANSIT'].includes(selectedTransfer.status) && (
                      <span style={{ fontSize: 11, color: isInterModal && isInterModalReceiver ? '#0284c7' : 'var(--color-muted-foreground)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Truck size={12} />
                        {isInterModal
                          ? (isInterModalReceiver ? `Incoming from ${modalSuppStoreName}` : `In transit to ${modalReqStoreName}`)
                          : `Moving to ${selectedTransfer.destWarehouse?.name || modalDestStoreName}`}
                      </span>
                    )}
                    {selectedTransfer.status === 'RECEIVED' && (
                      <span style={{ fontSize: 11, color: '#16a34a', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Check size={12} />
                        {isInterModal
                          ? (isInterModalReceiver ? `Received from ${modalSuppStoreName}` : `Delivered to ${modalReqStoreName}`)
                          : `Received in ${selectedTransfer.destWarehouse?.name || modalDestStoreName}`}
                      </span>
                    )}
                    <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>{selectedTransfer.reason}</span>
                  </div>
                </div>
                <button className="btn btn-ghost btn-sm" aria-label="Close transfer details" onClick={() => setSelectedTransfer(null)}>
                  <X size={17} />
                </button>
              </header>

            {transferDetails.isLoading ? (
              <p role="status" style={{ padding: 20 }}>Loading transfer details…</p>
            ) : (
              <>
                {transferDetails.isError && (
                  <div role="alert" style={{ margin: '12px 0 0', padding: '8px 12px', borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--destructive)) 12%, transparent)', color: 'hsl(var(--destructive))', fontSize: 12 }}>
                    Unable to load live transfer audit events. Displaying cached transfer data.
                  </div>
                )}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10, marginTop: 16 }}>
                  <div style={card}>
                    <strong style={{ fontSize: 12, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      {isInterModal ? 'Requesting Branch' : 'Source Location'}
                    </strong>
                    <p style={{ margin: '6px 0 0', fontSize: 13 }}>
                      {isInterModal ? modalReqStoreName : (selectedTransfer.sourceWarehouse?.branch?.name || '—')}<br />
                      <strong>{selectedTransfer.sourceWarehouse?.name || (isInterModal ? '(Requesting Store)' : '—')}</strong><br />
                      <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{locationLabel(selectedTransfer.sourceLocation)}</span>
                    </p>
                  </div>
                  <div style={card}>
                    <strong style={{ fontSize: 12, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      {isInterModal ? 'Supplying Branch' : 'Destination Location'}
                    </strong>
                    <p style={{ margin: '6px 0 0', fontSize: 13 }}>
                      {isInterModal ? modalSuppStoreName : (selectedTransfer.destWarehouse?.branch?.name || '—')}<br />
                      <strong>{selectedTransfer.destWarehouse?.name || (isInterModal ? '(Supplying Store)' : '—')}</strong><br />
                      <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{locationLabel(selectedTransfer.destLocation)}</span>
                    </p>
                  </div>
                  <div style={card}>
                    <strong style={{ fontSize: 12, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Request Details
                    </strong>
                    <p style={{ margin: '6px 0 0', fontSize: 12 }}>
                      By: <strong>{transferDetails.data?.requestedByUser?.name || selectedTransfer.requestedByUserId}</strong><br />
                      Created: {dateLabel(selectedTransfer.createdAt)}<br />
                      Expected: {dateLabel(selectedTransfer.expectedArrivalAt)}
                    </p>
                  </div>
                  <div style={card}>
                    <strong style={{ fontSize: 12, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Workflow History
                    </strong>
                    <p style={{ margin: '6px 0 0', fontSize: 12 }}>
                      {selectedTransfer.transferType === 'INTER_BRANCH' ? 'Accepted: ' : 'Approved: '}
                      {dateLabel(selectedTransfer.approvedAt)} · {selectedTransfer.approvedByUserId || '—'}<br />
                      Dispatched: {dateLabel(selectedTransfer.transferredAt)} · {selectedTransfer.transferredByUserId || '—'}<br />
                      Received: {dateLabel(selectedTransfer.receivedAt)} · {selectedTransfer.receivedByUserId || '—'}
                    </p>
                  </div>
                </div>

                {selectedTransfer.transitDispatches?.map(dispatch => (
                  <section key={dispatch.id} style={{ ...card, marginTop: 12, borderColor: dispatch.discrepancyReported ? '#f59e0b' : 'var(--color-border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                      <strong>Transit Dispatch {dispatch.dispatchNumber}</strong>
                      <span style={{ ...statusStyle(dispatch.status), borderRadius: 12, padding: '3px 8px', fontSize: 11, fontWeight: 700 }}>
                        {dispatch.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p style={{ margin: '8px 0 0', fontSize: 12 }}>
                      Seal: <strong>{dispatch.securitySealNo}</strong> · {dispatch.transportMode.replace(/_/g, ' ')} · Custodian: {dispatch.custodianName}<br />
                      Dispatched: {dateLabel(dispatch.dispatchedAt)} · {dispatch.receivedAt ? `Accepted: ${dateLabel(dispatch.receivedAt)}` : 'Awaiting destination acceptance'}<br />
                      {dispatch.discrepancyReported ? `Discrepancy: ${dispatch.discrepancyNotes || 'Reported for investigation.'}` : 'No receipt discrepancies reported.'}
                    </p>
                    {dispatch.items.some(item => Number(item.missingQuantity || 0) > 0 || Number(item.damagedQuantity || 0) > 0) && (
                      <div style={{ display: 'grid', gap: 4, marginTop: 8, fontSize: 11 }}>
                        {dispatch.items
                          .filter(item => Number(item.missingQuantity || 0) > 0 || Number(item.damagedQuantity || 0) > 0)
                          .map(item => (
                            <div key={item.id}>
                              {item.name}: received {Number(item.receivedQuantity || 0)}, damaged {Number(item.damagedQuantity || 0)}, missing {Number(item.missingQuantity || 0)}
                            </div>
                          ))}
                      </div>
                    )}
                  </section>
                ))}

                {selectedTransfer.discrepancyNotes && (
                  <div style={{ margin: '14px 0', padding: '12px 14px', borderRadius: 8, background: '#fffbeb', border: '1px solid #fde68a', color: '#92400e' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13, marginBottom: 4 }}>
                      <AlertTriangle size={15} /> Receipt Discrepancy Recorded
                    </div>
                    <div style={{ fontSize: 12 }}>{selectedTransfer.discrepancyNotes}</div>
                  </div>
                )}

                {(selectedTransfer.rejectionReason || selectedTransfer.cancellationReason || selectedTransfer.notes) && (
                  <p style={{ fontSize: 12, whiteSpace: 'pre-wrap', marginTop: 10, color: 'var(--color-muted-foreground)' }}>
                    {selectedTransfer.rejectionReason ? `Rejection Reason: ${selectedTransfer.rejectionReason}\n` : ''}
                    {selectedTransfer.cancellationReason ? `Cancellation Reason: ${selectedTransfer.cancellationReason}\n` : ''}
                    {selectedTransfer.notes ? `Notes: ${selectedTransfer.notes}` : ''}
                  </p>
                )}

                <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 8, marginTop: 16 }}>Transferred Items</h3>
                <div
                  data-testid="transferred-items-table-region"
                  style={{ border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden' }}
                >
                  <StickyTableContainer
                    maxHeight="260px"
                    scrollbarLabel="Transferred Items horizontal scrollbar"
                    hideNativeScrollbar
                    style={{ border: 'none', borderRadius: 0, background: 'transparent' }}
                  >
                    <table style={{ width: 'max-content', borderCollapse: 'collapse', minWidth: 600 }}>
                      <thead>
                        <tr>
                          {['SKU / Item', 'Metal / Purity', 'Quantity', 'Gross', 'Net', 'Fine', 'Status'].map(label => (
                            <th key={label} style={th}>{label}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {(transferDetails.data?.items ?? selectedTransfer.items ?? []).map(item => (
                          <tr key={item.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                            <td style={{ padding: '8px 12px', fontSize: 12, overflowWrap: 'anywhere' }}>
                              <strong style={{ color: 'hsl(var(--primary))' }}>{item.inventoryItem?.sku || item.product?.sku || 'Item'}</strong><br />
                              {item.inventoryItem?.name || item.product?.name || item.productId}
                            </td>
                            <td style={{ padding: '8px 12px', fontSize: 12 }}>{item.inventoryItem?.itemType || '—'} / {item.inventoryItem?.purity || '—'}</td>
                            <td style={{ padding: '8px 12px' }}>{String(item.quantity)}</td>
                            <td style={{ padding: '8px 12px' }}>{weight(item.grossWeight)}</td>
                            <td style={{ padding: '8px 12px' }}>{weight(item.netWeight)}</td>
                            <td style={{ padding: '8px 12px' }}>{weight(item.fineWeight)}</td>
                            <td style={{ padding: '8px 12px' }}>{item.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </StickyTableContainer>
                </div>

                <h3 style={{ fontSize: 14, fontWeight: 700, margin: '18px 0 8px' }}>Audit Timeline</h3>
                <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 8 }}>
                  {(transferDetails.data?.auditTrail ?? []).map(event => (
                    <li key={event.id} style={{ fontSize: 12 }}>
                      <strong>{event.action.replaceAll('STOCK_TRANSFER_', '').replaceAll('_', ' ')}</strong> · {event.user?.name || event.actor}
                      <div style={{ color: 'var(--color-muted-foreground)' }}>
                        {dateLabel(event.createdAt)}
                        {event.details && typeof event.details === 'object' && 'reason' in event.details ? ` · ${String(event.details.reason)}` : ''}
                      </div>
                    </li>
                  ))}
                  {!transferDetails.data?.auditTrail?.length && (
                    <li style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>No transfer audit events were recorded.</li>
                  )}
                </ol>

                <footer style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap', marginTop: 16, borderTop: '1px solid var(--color-border)', paddingTop: 14 }}>
                  {(() => {
                    const activeTransfer = transferDetails.data ?? selectedTransfer
                    return (
                      <>
                        {activeTransfer.status === 'REQUESTED' && activeTransfer.transferType === 'INTER_BRANCH' && (
                          <>
                            {isInterModalSender && isTransferActionAllowed(activeTransfer, 'approve', canApprove) && actionButton('approve', activeTransfer, 'Accept Request', <Check size={12} />)}
                            {isInterModalSender && isTransferActionAllowed(activeTransfer, 'reject', canApprove) && actionButton('reject', activeTransfer, 'Reject Request', <X size={12} />)}
                            {isInterModalReceiver && isTransferActionAllowed(activeTransfer, 'cancel', canTransfer) && actionButton('cancel', activeTransfer, 'Cancel')}
                          </>
                        )}
                        {activeTransfer.status === 'REQUESTED' && activeTransfer.transferType !== 'INTER_BRANCH' && (
                          <>
                            {isTransferActionAllowed(activeTransfer, 'approve', canApprove) && actionButton('approve', activeTransfer, 'Approve', <Check size={12} />)}
                            {isTransferActionAllowed(activeTransfer, 'reject', canApprove) && actionButton('reject', activeTransfer, 'Reject')}
                            {isTransferActionAllowed(activeTransfer, 'cancel', canTransfer) && actionButton('cancel', activeTransfer, 'Cancel')}
                          </>
                        )}
                        {activeTransfer.status === 'APPROVED' && activeTransfer.transferType === 'INTER_BRANCH' && (
                          <>
                            {isInterModalSender && isTransferActionAllowed(activeTransfer, 'allocate', canTransfer) && (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => {
                                  startPreparingTransfer(activeTransfer)
                                  setSelectedTransfer(null)
                                }}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                              >
                                <Package size={12} /> Prepare Stock
                              </button>
                            )}
                            {isInterModalSender && isTransferActionAllowed(activeTransfer, 'dispatch', canTransfer) && actionButton('dispatch', activeTransfer, 'Dispatch', <Send size={12} />)}
                            {isInterModalReceiver && isTransferActionAllowed(activeTransfer, 'cancel', canTransfer) && actionButton('cancel', activeTransfer, 'Cancel')}
                          </>
                        )}
                        {activeTransfer.status === 'APPROVED' && activeTransfer.transferType !== 'INTER_BRANCH' && isTransferActionAllowed(activeTransfer, 'dispatch', canTransfer) && (
                          <>
                            {actionButton('dispatch', activeTransfer, 'Dispatch', <Send size={12} />)}
                            {isTransferActionAllowed(activeTransfer, 'cancel', canTransfer) && actionButton('cancel', activeTransfer, 'Cancel')}
                          </>
                        )}
                        {activeTransfer.status === 'PREPARING' && (
                          <>
                            {(!isInterModal || isInterModalSender) && isTransferActionAllowed(activeTransfer, 'allocate', canTransfer) && (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => {
                                  startPreparingTransfer(activeTransfer)
                                  setSelectedTransfer(null)
                                }}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                              >
                                <Package size={12} /> Continue Stock Prep
                              </button>
                            )}
                            {isTransferActionAllowed(activeTransfer, 'cancel', canTransfer) && actionButton('cancel', activeTransfer, 'Cancel')}
                          </>
                        )}
                        {activeTransfer.status === 'READY_FOR_DISPATCH' && (
                          <>
                            {(!isInterModal || isInterModalSender) && isTransferActionAllowed(activeTransfer, 'dispatch', canTransfer) && actionButton('dispatch', activeTransfer, 'Dispatch', <Send size={12} />)}
                            {(!isInterModal || isInterModalSender) && isTransferActionAllowed(activeTransfer, 'allocate', canTransfer) && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => {
                                  startPreparingTransfer(activeTransfer)
                                  setSelectedTransfer(null)
                                }}
                              >
                                Review Stock
                              </button>
                            )}
                            {isTransferActionAllowed(activeTransfer, 'cancel', canTransfer) && actionButton('cancel', activeTransfer, 'Cancel')}
                          </>
                        )}
                        {['TRANSFERRED', 'IN_TRANSIT'].includes(activeTransfer.status) && (
                          <>
                            {canModalUserReceive ? (
                              actionButton('receive', activeTransfer, 'Receive', <Check size={12} />)
                            ) : isInterModal && isInterModalSender ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                  <Clock size={12} /> Sent to {modalReqStoreName} · Awaiting receiver store to confirm receipt.
                                </span>
                              </div>
                            ) : isInterModal ? (
                              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <Clock size={12} /> In transit from {modalSuppStoreName} to {modalReqStoreName} · Must be confirmed by receiving branch manager.
                              </span>
                            ) : (
                              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <Clock size={12} /> In transit · Must be confirmed by same branch manager.
                              </span>
                            )}
                          </>
                        )}
                      </>
                    )
                  })()}
                </footer>
              </>
            )}
          </article>
        </div>
      )})()}

      {/* CONFIRMATION / ACTION MODAL */}
      {confirmAction && (
        <div role="dialog" aria-modal="true" aria-labelledby="transfer-confirm-title" style={{ position: 'fixed', inset: 0, zIndex: 320, background: 'rgba(0,0,0,.6)', backdropFilter: 'blur(4px)', display: 'grid', placeItems: 'center', padding: 14 }}>
          <section style={{ ...card, width: 'min(480px, 100%)', boxShadow: '0 20px 40px rgba(0,0,0,0.35)' }}>
            <h2 id="transfer-confirm-title" style={{ margin: '0 0 8px', fontSize: 17, fontWeight: 700 }}>
              {confirmAction.type === 'approve' && confirmAction.transfer.transferType === 'INTER_BRANCH'
                ? 'Accept Branch Transfer Request?'
                : confirmAction.type === 'reject' && confirmAction.transfer.transferType === 'INTER_BRANCH'
                  ? 'Reject Branch Transfer Request?'
                  : confirmAction.type === 'receive'
                    ? 'Confirm Receipt of Stock'
                    : `${confirmAction.type[0]?.toUpperCase()}${confirmAction.type.slice(1)} Transfer?`}
            </h2>

            <p style={{ fontSize: 13, color: 'var(--color-muted-foreground)' }}>
              Transfer: <strong style={{ color: 'hsl(var(--primary))' }}>{confirmAction.transfer.transferNumber}</strong>
              <br />
              {confirmAction.type === 'dispatch'
                ? 'Stock will leave source inventory and be marked IN TRANSIT.'
                : confirmAction.type === 'receive'
                  ? 'Items will be accepted into the destination warehouse and stock balances updated.'
                  : confirmAction.type === 'cancel'
                    ? 'Transfer will be cancelled and stock reservations released back to source.'
                    : confirmAction.type === 'reject'
                      ? 'The request will be rejected and stock reservations released.'
                      : 'The request will be accepted and marked ready for source dispatch.'}
            </p>

            {/* Supplying Warehouse Allocation for Inter-Branch Approval */}
            {confirmAction.type === 'approve' && confirmAction.transfer.transferType === 'INTER_BRANCH' && (
              <div style={{ display: 'grid', gap: 6, marginTop: 12 }}>
                <label style={{ display: 'grid', gap: 5, fontSize: 12, fontWeight: 500 }}>
                  <strong>Supplying Warehouse (Fulfilling Stock) *</strong>
                  <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                    Select the active warehouse from the supplying store where the requested jewellery will be sourced and reserved.
                  </span>
                  <select
                    required
                    aria-label="Supplying warehouse"
                    value={approvalWarehouseId}
                    onChange={e => setApprovalWarehouseId(e.target.value)}
                    style={field}
                  >
                    {warehousesLoading ? (
                      <option value="" disabled>Loading active warehouses...</option>
                    ) : (
                      <option value="">Select supplying warehouse</option>
                    )}
                    {activeWarehouses
                      .filter(w =>
                        !confirmAction.transfer.destBranchId ||
                        (w.branchId ?? '__company__') === confirmAction.transfer.destBranchId ||
                        w.branchId === null
                      )
                      .map(w => (
                        <option key={w.id} value={w.id}>
                          {w.name} ({getWarehouseItemCount(w.id)} items)
                        </option>
                      ))}
                  </select>
                </label>
              </div>
            )}

            {/* Rejection / Cancellation Reason */}
            {(confirmAction.type === 'reject' || confirmAction.type === 'cancel') && (
              <label style={{ display: 'grid', gap: 5, fontSize: 12, marginTop: 10, fontWeight: 500 }}>
                {confirmAction.type === 'reject' ? 'Rejection Reason (Required)' : 'Cancellation Reason (Required)'}
                <textarea
                  autoFocus
                  required
                  maxLength={500}
                  value={actionReason}
                  onChange={event => setActionReason(event.target.value)}
                  placeholder="State the reason..."
                  rows={3}
                  style={{ ...field, resize: 'vertical' }}
                />
              </label>
            )}

            {/* Receipt Discrepancy Notes */}
            {confirmAction.type === 'receive' && (
              <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
                <div style={{ fontSize: 12, background: 'var(--color-muted)', padding: '8px 12px', borderRadius: 8 }}>
                  <strong>Expected Items:</strong> {confirmAction.transfer.items?.length ?? 0} pieces (
                  {weight(confirmAction.transfer.items?.reduce((s, i) => s + Number(i.grossWeight || 0), 0))} gross)
                </div>
                <div style={{ display: 'grid', gap: 8, maxHeight: 220, overflowY: 'auto', paddingRight: 4 }}>
                  {(confirmAction.transfer.items || []).map(item => {
                    const expectedQuantity = Number(item.quantity || 0)
                    const receivedQuantity = Number(receivedQuantities[item.id] ?? expectedQuantity)
                    const damagedQuantity = Number(damagedQuantities[item.id] ?? 0)
                    return (
                      <div key={item.id} style={{ ...card, padding: 10, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 100px 100px', gap: 8, alignItems: 'center' }}>
                        <div style={{ minWidth: 0 }}>
                          <strong style={{ fontSize: 12 }}>{item.inventoryItem?.sku || item.product?.sku || item.requestedSku || 'Stock item'}</strong>
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                            Dispatched {expectedQuantity} · Missing {Math.max(0, expectedQuantity - receivedQuantity).toFixed(4)}
                          </div>
                        </div>
                        <label style={{ display: 'grid', gap: 3, fontSize: 10 }}>
                          Received
                          <input
                            aria-label={`Received quantity for ${item.inventoryItem?.sku || item.requestedSku || item.id}`}
                            type="number"
                            min="0"
                            max={expectedQuantity}
                            step="any"
                            value={receivedQuantities[item.id] ?? String(expectedQuantity)}
                            onChange={event => setReceivedQuantities(values => ({ ...values, [item.id]: event.target.value }))}
                            style={{ ...field, minHeight: 32, padding: '5px 7px' }}
                          />
                        </label>
                        <label style={{ display: 'grid', gap: 3, fontSize: 10 }}>
                          Damaged
                          <input
                            aria-label={`Damaged quantity for ${item.inventoryItem?.sku || item.requestedSku || item.id}`}
                            type="number"
                            min="0"
                            max={Math.min(expectedQuantity, receivedQuantity)}
                            step="any"
                            value={damagedQuantities[item.id] ?? '0'}
                            onChange={event => setDamagedQuantities(values => ({ ...values, [item.id]: event.target.value }))}
                            style={{ ...field, minHeight: 32, padding: '5px 7px' }}
                          />
                        </label>
                      </div>
                    )
                  })}
                </div>
                <label style={{ display: 'grid', gap: 5, fontSize: 12, fontWeight: 500 }}>
                  Discrepancy / seal verification reason
                  <textarea
                    maxLength={1000}
                    value={discrepancyNotes}
                    onChange={event => setDiscrepancyNotes(event.target.value)}
                    placeholder="Required when quantities are missing or items are damaged. Include seal verification details."
                    rows={3}
                    required={(confirmAction.transfer.items || []).some(item => {
                      const expected = Number(item.quantity || 0)
                      const received = Number(receivedQuantities[item.id] ?? expected)
                      const damaged = Number(damagedQuantities[item.id] ?? 0)
                      return received < expected || damaged > 0
                    })}
                    style={{ ...field, resize: 'vertical' }}
                  />
                </label>
              </div>
            )}

            <footer style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
              <button className="btn btn-secondary btn-sm" disabled={actionPending} onClick={() => setConfirmAction(null)}>
                Back
              </button>
              <button
                className="btn btn-primary btn-sm"
                disabled={
                  actionPending ||
                  ((confirmAction.type === 'reject' || confirmAction.type === 'cancel') && !actionReason.trim()) ||
                  (confirmAction.type === 'approve' && confirmAction.transfer.transferType === 'INTER_BRANCH' && !approvalWarehouseId)
                }
                onClick={() => void submitAction()}
              >
                {actionPending
                  ? 'Working…'
                  : confirmAction.type === 'approve' && confirmAction.transfer.transferType === 'INTER_BRANCH'
                    ? 'Accept Request'
                    : confirmAction.type === 'reject'
                      ? 'Confirm Rejection'
                      : confirmAction.type === 'receive'
                        ? 'Confirm & Receive Stock'
                        : `Confirm ${confirmAction.type}`}
              </button>
            </footer>
          </section>
        </div>
      )}
    </section>
  )
}
