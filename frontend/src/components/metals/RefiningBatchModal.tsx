import { useMemo, useState, useId } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Search, Upload, AlertCircle, CheckCircle2, FileText, Trash2, Warehouse as WarehouseIcon, MapPin, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { metalsApi, type EligibleRefiningBarItem } from '@/api/metalsApi'
import { useSuppliers, type Supplier } from '@/api/supplierApi'
import { useWarehouses, warehouseApi, type Warehouse, type WarehouseLocation } from '@/api/warehouseApi'
import { hrApi } from '@/api/hrApi'
import { useAuth } from '@/store/AuthContext'
import { useBranchContext } from '@/store/BranchContext'
import { SupplierSelect } from '@/components/SupplierSelect'
import { RefiningDialogShell } from './RefiningDialogShell'
import {
  CHARGE_METHODS,
  REFINING_PRIORITIES,
  REFINING_PROCESS_TYPES,
  REFINING_PURITY_OPTIONS,
  REFINING_PURPOSES,
  calcClientFineWeight,
  getClientFinenessFactor,
  refiningInputStyle,
  refiningReadonlyStyle,
} from './refiningConstants'

interface SelectedStockLine {
  item: EligibleRefiningBarItem
  dispatchedNetWeight: string
  dispatchedGrossWeight: string
}

interface RefiningBatchModalProps {
  onClose: () => void
  onSuccess: (createdBatchId?: string) => void
}

export function RefiningBatchModal({ onClose, onSuccess }: RefiningBatchModalProps) {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const { activeBranch } = useBranchContext()
  const baseId = useId()

  const { data: eligibleItems = [], isLoading: isEligibleLoading } = useQuery({
    queryKey: ['eligible-refining-stock'],
    queryFn: () => metalsApi.getEligibleRefiningBars(),
  })

  const { data: metalRates = [] } = useQuery({
    queryKey: ['metal-rates'],
    queryFn: () => metalsApi.getRates(),
    staleTime: 30000,
  })

  const { data: suppliersData = [], refetch: refetchSuppliers } = useSuppliers({ status: 'ACTIVE' })
  const suppliers = useMemo(() => (Array.isArray(suppliersData) ? suppliersData : []), [suppliersData])

  const { data: rawWarehouses = [] } = useWarehouses()
  const warehouses = useMemo<Warehouse[]>(
    () => (Array.isArray(rawWarehouses) ? rawWarehouses : ((rawWarehouses as any)?.data || [])),
    [rawWarehouses]
  )

  const { data: employees = [] } = useQuery({
    queryKey: ['hr-employees-all'],
    queryFn: () => hrApi.getAllAuthorizedEmployees(),
    staleTime: 60000,
  })

  const activeEmployees = useMemo(
    () =>
      (Array.isArray(employees) ? employees : []).map((emp: any) => ({
        id: emp.id,
        name: emp.name || `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || emp.email || emp.id,
      })),
    [employees]
  )

  const todayStr = new Date().toISOString().slice(0, 10)
  const nowLocalStr = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)

  // Section 1: Batch Info
  const [refiningDate, setRefiningDate] = useState(todayStr)
  const [dispatchDate, setDispatchDate] = useState(todayStr)
  const [expectedReturnDate, setExpectedReturnDate] = useState('')
  const [metalType, setMetalType] = useState<'GOLD' | 'SILVER' | 'PLATINUM'>('GOLD')
  const [refiningPurpose, setRefiningPurpose] = useState('OLD_GOLD_REFINING')
  const [priority, setPriority] = useState<'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'>('NORMAL')

  // Section 2: Multi-batch Stock Selection
  const [stockMetalFilter, setStockMetalFilter] = useState<'ALL' | 'GOLD' | 'SILVER' | 'PLATINUM'>('GOLD')
  const [stockWarehouseFilter, setStockWarehouseFilter] = useState<string>('ALL')
  const [stockLocationFilter, setStockLocationFilter] = useState<string>('ALL')
  const [stockSearchQuery, setStockSearchQuery] = useState('')
  const [selectedLines, setSelectedLines] = useState<Record<string, SelectedStockLine>>({})

  const { data: fetchedWarehouseLocations = [] } = useQuery<WarehouseLocation[]>({
    queryKey: ['warehouse-locations-filter', stockWarehouseFilter],
    queryFn: () =>
      warehouseApi?.listLocations
        ? warehouseApi.listLocations(stockWarehouseFilter)
        : Promise.resolve([]),
    enabled: stockWarehouseFilter !== 'ALL',
    staleTime: 60000,
  })

  // Section 3: Dispatch Details
  const [sealNumber, setSealNumber] = useState('')
  const [challanNumber, setChallanNumber] = useState('')
  const [courierDetails, setCourierDetails] = useState('')
  const [dispatchedAt, setDispatchedAt] = useState(nowLocalStr)
  const [dispatchedById, setDispatchedById] = useState('')
  const [dispatchedByName, setDispatchedByName] = useState('')
  const [authorizedById, setAuthorizedById] = useState('')
  const [authorizedByName, setAuthorizedByName] = useState('')
  const [dispatchNotes, setDispatchNotes] = useState('')
  const [weighingSlipFiles, setWeighingSlipFiles] = useState<File[]>([])
  const [dispatchDocFiles, setDispatchDocFiles] = useState<File[]>([])

  // Section 4: Refinery Vendor (existing supplier master)
  const [supplierId, setSupplierId] = useState('')
  const [refinerVendorName, setRefinerVendorName] = useState('')
  const [refinerAddress, setRefinerAddress] = useState('')
  const [refinerContactPerson, setRefinerContactPerson] = useState('')
  const [refinerContactNumber, setRefinerContactNumber] = useState('')
  const [refinerEmail, setRefinerEmail] = useState('')
  const [refinerGstin, setRefinerGstin] = useState('')
  const [refineryReferenceNumber, setRefineryReferenceNumber] = useState('')
  const [refineryOrderNumber, setRefineryOrderNumber] = useState('')

  // Section 5: Target Refining Details
  const [targetPurity, setTargetPurity] = useState('999.9')
  const [processType, setProcessType] = useState('ACID_REFINING')
  const [expectedRecoveryPct, setExpectedRecoveryPct] = useState('99.5')

  // Section 6: Charges & Expenses
  const [chargeMethod, setChargeMethod] = useState<'PER_GRAM' | 'FIXED' | 'PERCENTAGE' | 'CUSTOM'>('FIXED')
  const [refiningRate, setRefiningRate] = useState('')
  const [serviceChargeOverride, setServiceChargeOverride] = useState('')
  const [labourCharges, setLabourCharges] = useState('')
  const [transportCharges, setTransportCharges] = useState('')
  const [otherExpenses, setOtherExpenses] = useState('')
  const [taxAmount, setTaxAmount] = useState('')
  const [vendorInvoiceNumber, setVendorInvoiceNumber] = useState('')
  const [paymentStatus, setPaymentStatus] = useState<'UNPAID' | 'PARTIAL' | 'PAID'>('UNPAID')
  const [paymentReference, setPaymentReference] = useState('')
  const [notes, setNotes] = useState('')

  // Validation & Submission State (Modern Web Guidance: validate on blur/submit, clear on input)
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [submittedAttempt, setSubmittedAttempt] = useState(false)
  const [saving, setSaving] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const markTouched = (field: string) => setTouched((prev) => ({ ...prev, [field]: true }))

  // Build warehouse options with counts (merging warehouse master & live eligible stock)
  const warehouseOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number; totalNet: number }>()
    for (const w of warehouses) {
      if (w.status && w.status !== 'ACTIVE') continue
      map.set(w.id, { id: w.id, name: w.name, count: 0, totalNet: 0 })
    }
    for (const item of eligibleItems) {
      const wId = item.warehouseId || '__UNASSIGNED_WH__'
      const wName = item.warehouseName || 'Main Vault'
      const prev = map.get(wId) || { id: wId, name: wName, count: 0, totalNet: 0 }
      prev.count += 1
      prev.totalNet += Number(item.netWeight || 0)
      map.set(wId, prev)
    }
    return Array.from(map.values()).sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count
      return a.name.localeCompare(b.name)
    })
  }, [warehouses, eligibleItems])

  // Build cascading location / bin options for selected warehouse (or across warehouses)
  const locationOptions = useMemo(() => {
    const scopeItems =
      stockWarehouseFilter === 'ALL'
        ? eligibleItems
        : eligibleItems.filter((it) => (it.warehouseId || '__UNASSIGNED_WH__') === stockWarehouseFilter)

    const map = new Map<string, { key: string; label: string; count: number }>()

    if (stockWarehouseFilter !== 'ALL') {
      const masterWh = warehouses.find((w) => w.id === stockWarehouseFilter)
      const masterLocs = [
        ...(Array.isArray(masterWh?.locations) ? masterWh.locations : []),
        ...(Array.isArray(fetchedWarehouseLocations) ? fetchedWarehouseLocations : []),
      ]
      for (const loc of masterLocs) {
        if (loc.status && loc.status !== 'ACTIVE') continue
        const label = [loc.zone, loc.bin, loc.rack ? `Rack ${loc.rack}` : null].filter(Boolean).join(' / ')
        map.set(loc.id, { key: loc.id, label: label || loc.bin, count: 0 })
      }
    }

    let unassignedCount = 0
    for (const item of scopeItems) {
      if (!item.locationId && !item.binCode) {
        unassignedCount += 1
        continue
      }
      const key = item.locationId || `BIN:${item.binCode}`
      const binDisplay = [item.vaultZone, item.binCode].filter(Boolean).join(' / ') || 'Assigned Bin'
      const label =
        stockWarehouseFilter === 'ALL'
          ? `${item.warehouseName || 'Vault'} · ${binDisplay}`
          : binDisplay
      const prev = map.get(key) || { key, label, count: 0 }
      prev.count += 1
      map.set(key, prev)
    }

    const list = Array.from(map.values()).sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count
      return a.label.localeCompare(b.label)
    })
    if (unassignedCount > 0) {
      list.push({ key: '__UNASSIGNED__', label: 'Unassigned / Warehouse Floor', count: unassignedCount })
    }
    return list
  }, [eligibleItems, stockWarehouseFilter, warehouses, fetchedWarehouseLocations])

  // Filter stock items by warehouse, location, metal & search
  const filteredStockItems = useMemo(() => {
    const q = stockSearchQuery.toLowerCase().trim()
    return eligibleItems.filter((item) => {
      const matchesWarehouse =
        stockWarehouseFilter === 'ALL' || (item.warehouseId || '__UNASSIGNED_WH__') === stockWarehouseFilter
      if (!matchesWarehouse) return false

      if (stockLocationFilter !== 'ALL') {
        if (stockLocationFilter === '__UNASSIGNED__') {
          if (item.locationId || item.binCode) return false
        } else if (stockLocationFilter.startsWith('BIN:')) {
          if (item.binCode !== stockLocationFilter.slice(4)) return false
        } else {
          if (item.locationId !== stockLocationFilter && item.binCode !== stockLocationFilter) return false
        }
      }

      const matchesMetal = stockMetalFilter === 'ALL' || item.metalType === stockMetalFilter
      if (!matchesMetal) return false
      if (!q) return true
      return (
        item.itemCode.toLowerCase().includes(q) ||
        (item.barcode && item.barcode.toLowerCase().includes(q)) ||
        (item.batchLot && item.batchLot.toLowerCase().includes(q)) ||
        item.purity.toLowerCase().includes(q) ||
        (item.warehouseName && item.warehouseName.toLowerCase().includes(q)) ||
        (item.binCode && item.binCode.toLowerCase().includes(q)) ||
        (item.vaultZone && item.vaultZone.toLowerCase().includes(q)) ||
        (item.name && item.name.toLowerCase().includes(q))
      )
    })
  }, [eligibleItems, stockWarehouseFilter, stockLocationFilter, stockMetalFilter, stockSearchQuery])

  const handleWarehouseFilterChange = (nextWarehouseId: string) => {
    setStockWarehouseFilter(nextWarehouseId)
    setStockLocationFilter('ALL')
    if (nextWarehouseId !== 'ALL') {
      // Show all products / metal batches belonging to the chosen warehouse immediately
      setStockMetalFilter('ALL')
    }
  }

  const handleSelectAllFiltered = () => {
    if (filteredStockItems.length === 0) return
    const metalsInView = Array.from(new Set(filteredStockItems.map((i) => i.metalType)))
    const targetMetalForBatch = metalsInView.length === 1 ? (metalsInView[0] as 'GOLD' | 'SILVER' | 'PLATINUM') : metalType
    if (targetMetalForBatch !== metalType) {
      setMetalType(targetMetalForBatch)
      setTargetPurity(REFINING_PURITY_OPTIONS[targetMetalForBatch][0]?.code || '999')
    }
    const matching = filteredStockItems.filter((i) => i.metalType === targetMetalForBatch)
    if (matching.length === 0) {
      toast.info(`Switch Metal filter or select ${metalType} items to add to this batch.`)
      return
    }
    setSelectedLines((prev) => {
      const next: Record<string, SelectedStockLine> = {}
      for (const [k, v] of Object.entries(prev)) {
        if (v.item.metalType === targetMetalForBatch) next[k] = v
      }
      for (const item of matching) {
        next[item.id] = {
          item,
          dispatchedNetWeight: String(item.netWeight),
          dispatchedGrossWeight: String(item.grossWeight),
        }
      }
      return next
    })
    if (metalsInView.length > 1) {
      toast.info(`Selected all ${matching.length} ${targetMetalForBatch} batches in view (refining batches must stay single-metal).`)
    }
    setSubmitError(null)
  }

  const selectedList = useMemo(() => Object.values(selectedLines), [selectedLines])

  const handleMetalTypeChange = (nextMetal: 'GOLD' | 'SILVER' | 'PLATINUM') => {
    setMetalType(nextMetal)
    setStockMetalFilter(nextMetal)
    const defaultGrade = REFINING_PURITY_OPTIONS[nextMetal][0]?.code || '999'
    setTargetPurity(defaultGrade)
    // Remove selections from other metals so batch stays single-metal coherent
    setSelectedLines((prev) => {
      const next: Record<string, SelectedStockLine> = {}
      for (const [k, v] of Object.entries(prev)) {
        if (v.item.metalType === nextMetal) next[k] = v
      }
      return next
    })
  }

  const toggleStockSelection = (item: EligibleRefiningBarItem) => {
    if (item.metalType !== metalType) {
      handleMetalTypeChange(item.metalType as 'GOLD' | 'SILVER' | 'PLATINUM')
    }
    setSelectedLines((prev) => {
      if (prev[item.id]) {
        const clone = { ...prev }
        delete clone[item.id]
        return clone
      }
      return {
        ...prev,
        [item.id]: {
          item,
          dispatchedNetWeight: String(item.netWeight),
          dispatchedGrossWeight: String(item.grossWeight),
        },
      }
    })
    setSubmitError(null)
  }

  const updateLineWeight = (itemId: string, field: 'dispatchedNetWeight' | 'dispatchedGrossWeight', val: string) => {
    setSelectedLines((prev) => {
      const line = prev[itemId]
      if (!line) return prev
      const next = { ...line, [field]: val }
      if (field === 'dispatchedNetWeight') {
        const netNum = parseFloat(val)
        if (!Number.isNaN(netNum) && netNum > 0 && line.item.netWeight > 0) {
          const ratio = Math.min(1, netNum / line.item.netWeight)
          next.dispatchedGrossWeight = (line.item.grossWeight * ratio).toFixed(4)
        }
      }
      return { ...prev, [itemId]: next }
    })
  }

  // Live Precision Calculations
  const totals = useMemo(() => {
    let totalGross = 0
    let totalNet = 0
    let totalFine = 0
    let hasLineError = false

    const puritiesSeen = new Set<string>()
    for (const line of selectedList) {
      const net = parseFloat(line.dispatchedNetWeight)
      const gross = parseFloat(line.dispatchedGrossWeight)
      const maxGross = Math.max(line.item.grossWeight, line.item.netWeight)
      if (
        Number.isNaN(net) ||
        net <= 0 ||
        net > line.item.netWeight ||
        Number.isNaN(gross) ||
        gross < net ||
        gross > maxGross
      ) {
        hasLineError = true
      } else {
        totalNet += net
        totalGross += gross
        totalFine += calcClientFineWeight(net, line.item.purity, metalType)
        puritiesSeen.add(line.item.purity)
      }
    }

    const dispatchPurity =
      puritiesSeen.size === 0
        ? '—'
        : puritiesSeen.size === 1
        ? Array.from(puritiesSeen)[0]!
        : `${totalNet > 0 ? ((totalFine / totalNet) * 100).toFixed(2) : '0.00'}% (Mixed)`

    const expPct = Math.min(100, Math.max(0, parseFloat(expectedRecoveryPct) || 0))
    const expFine = Number(((totalFine * expPct) / 100).toFixed(4))
    const targetFactor = getClientFinenessFactor(targetPurity, metalType)
    const expOutWeight = targetFactor > 0 ? Number((expFine / targetFactor).toFixed(4)) : totalNet
    const expLoss = Number(Math.max(0, totalFine - expFine).toFixed(4))

    return {
      totalGross: Number(totalGross.toFixed(4)),
      totalNet: Number(totalNet.toFixed(4)),
      totalFine: Number(totalFine.toFixed(4)),
      dispatchPurity,
      expFine,
      expOutWeight,
      expLoss,
      hasLineError,
    }
  }, [selectedList, expectedRecoveryPct, targetPurity, metalType])

  const activeBenchmarkRate = useMemo(() => {
    const active = metalRates.filter((r) => r.metalType === metalType && r.status === 'ACTIVE')
    const preferred =
      metalType === 'GOLD'
        ? active.find((r) => r.purity === '24K' || r.purity === '999.9' || r.purity === '999')
        : metalType === 'SILVER'
        ? active.find((r) => r.purity === '999')
        : active.find((r) => r.purity === '950' || r.purity === '999')
    return Number((preferred || active[0])?.ratePerGram || 0)
  }, [metalRates, metalType])

  // Charges Calculation
  const computedServiceCharge = useMemo(() => {
    const rate = parseFloat(refiningRate) || 0
    const manual = parseFloat(serviceChargeOverride) || 0
    if (chargeMethod === 'PER_GRAM' && rate > 0) return Number((rate * totals.totalNet).toFixed(2))
    if (chargeMethod === 'PERCENTAGE' && rate > 0 && activeBenchmarkRate > 0) {
      const fineValuation = totals.totalFine * activeBenchmarkRate
      return Number(((rate / 100) * fineValuation).toFixed(2))
    }
    if (chargeMethod === 'FIXED' && manual <= 0 && rate > 0) return Number(rate.toFixed(2))
    return Number(manual.toFixed(2))
  }, [chargeMethod, refiningRate, serviceChargeOverride, totals.totalNet, totals.totalFine, activeBenchmarkRate])

  const totalCost = useMemo(() => {
    const lab = parseFloat(labourCharges) || 0
    const trp = parseFloat(transportCharges) || 0
    const oth = parseFloat(otherExpenses) || 0
    const tax = parseFloat(taxAmount) || 0
    return Number((computedServiceCharge + lab + trp + oth + tax).toFixed(2))
  }, [computedServiceCharge, labourCharges, transportCharges, otherExpenses, taxAmount])

  const handleSupplierChange = (id: string, supplier?: Supplier) => {
    setSupplierId(id)
    if (supplier) {
      setRefinerVendorName(supplier.name || '')
      setRefinerAddress([supplier.address, supplier.city, supplier.state].filter(Boolean).join(', '))
      setRefinerContactPerson(supplier.contactPerson || '')
      setRefinerContactNumber(supplier.phone || '')
      setRefinerEmail(supplier.email || '')
      setRefinerGstin(supplier.gstin || '')
    }
  }

  // Validation checks (shown only on blur/submit)
  const expPctNum = parseFloat(expectedRecoveryPct)
  const expPctInvalid =
    (touched.expectedRecoveryPct || submittedAttempt) &&
    (Number.isNaN(expPctNum) || expPctNum <= 0 || expPctNum > 100)

  const vendorMissingError =
    submittedAttempt && !refinerVendorName.trim() && !supplierId
      ? 'Please select or register a Refinery Agency / Vendor.'
      : null

  const stockSelectionError =
    submittedAttempt && selectedList.length === 0
      ? 'Select at least one available stock batch to send for refining.'
      : null

  const submitBatch = async (mode: 'DRAFT' | 'PENDING_APPROVAL' | 'DISPATCHED') => {
    setSubmittedAttempt(true)
    setSubmitError(null)

    if (selectedList.length === 0) {
      setSubmitError('Please select at least one stock batch from available vault inventory.')
      return
    }
    if (totals.hasLineError) {
      setSubmitError(
        'One or more selected batches have invalid dispatch weight (net > 0, net <= available net, and net <= gross <= available gross).'
      )
      return
    }
    if (!refinerVendorName.trim() && !supplierId) {
      setSubmitError('Refinery Agency / Vendor is required.')
      return
    }
    if (Number.isNaN(expPctNum) || expPctNum <= 0 || expPctNum > 100) {
      setSubmitError('Expected Recovery % must be between 0.01% and 100%.')
      return
    }

    try {
      setSaving(true)
      const isPersistedSupplier = Boolean(supplierId && !supplierId.startsWith('s-'))
      const createdByName =
        user?.name || `${(user as any)?.firstName || ''} ${(user as any)?.lastName || ''}`.trim() || 'Operator'

      const payload = {
        metalType,
        refiningDate: refiningDate ? new Date(refiningDate).toISOString() : undefined,
        dispatchDate: dispatchDate ? new Date(dispatchDate).toISOString() : undefined,
        expectedReturnDate: expectedReturnDate ? new Date(expectedReturnDate).toISOString() : undefined,
        refiningPurpose,
        priority,
        createdById: user?.id,
        createdByName,
        branchId: activeBranch?.id || undefined,
        inputItems: selectedList.map((line) => ({
          inventoryItemId: line.item.id,
          dispatchedNetWeight: parseFloat(line.dispatchedNetWeight),
          dispatchedGrossWeight: parseFloat(line.dispatchedGrossWeight) || parseFloat(line.dispatchedNetWeight),
        })),
        warehouseId: selectedList[0]?.item.warehouseId,
        sealNumber: sealNumber.trim() || undefined,
        challanNumber: challanNumber.trim() || undefined,
        courierDetails: courierDetails.trim() || undefined,
        dispatchedAt: dispatchedAt ? new Date(dispatchedAt).toISOString() : undefined,
        dispatchedById: dispatchedById || undefined,
        dispatchedByName: dispatchedByName.trim() || createdByName,
        authorizedById: authorizedById || undefined,
        authorizedByName: authorizedByName.trim() || undefined,
        dispatchNotes: dispatchNotes.trim() || undefined,
        supplierId: isPersistedSupplier ? supplierId : undefined,
        refinerVendorName: refinerVendorName.trim() || undefined,
        refinerAddress: refinerAddress.trim() || undefined,
        refinerContactPerson: refinerContactPerson.trim() || undefined,
        refinerContactNumber: refinerContactNumber.trim() || undefined,
        refinerEmail: refinerEmail.trim() || undefined,
        refinerGstin: refinerGstin.trim() || undefined,
        refineryReferenceNumber: refineryReferenceNumber.trim() || undefined,
        refineryOrderNumber: refineryOrderNumber.trim() || undefined,
        targetPurity,
        processType,
        expectedOutputWeight: totals.expOutWeight,
        expectedFineWeight: totals.expFine,
        expectedRecoveryPct: expPctNum,
        expectedLossWeight: totals.expLoss,
        serviceCharge: computedServiceCharge,
        chargeMethod,
        refiningRate: parseFloat(refiningRate) || 0,
        labourCharges: parseFloat(labourCharges) || 0,
        transportCharges: parseFloat(transportCharges) || 0,
        otherExpenses: parseFloat(otherExpenses) || 0,
        taxAmount: parseFloat(taxAmount) || 0,
        totalRefiningCost: totalCost,
        vendorInvoiceNumber: vendorInvoiceNumber.trim() || undefined,
        paymentStatus,
        paymentReference: paymentReference.trim() || undefined,
        initialStatus: mode,
        dispatchNow: mode === 'DISPATCHED',
        notes: notes.trim() || undefined,
      }

      const res = await metalsApi.createRefiningBatch(payload)
      const batchId = res?.refining?.id

      if (batchId) {
        for (const f of weighingSlipFiles) {
          await metalsApi.uploadRefiningDocument(batchId, f, 'WEIGHING_SLIP')
        }
        for (const f of dispatchDocFiles) {
          await metalsApi.uploadRefiningDocument(batchId, f, 'DISPATCH_DOC')
        }
      }

      toast.success(
        mode === 'DISPATCHED'
          ? `Refining batch ${res?.refining?.refiningNumber || ''} dispatched to refinery.`
          : `Refining batch ${res?.refining?.refiningNumber || ''} saved as ${mode.replace(/_/g, ' ')}.`
      )
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['eligible-refining-stock'], refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: ['metal-refinings'], refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: ['refining-reports'], refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: ['inventory'], refetchType: 'all' }),
      ])
      onSuccess(batchId)
    } catch (err: any) {
      const msg = err?.message || 'Failed to save refining batch.'
      setSubmitError(msg)
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }

  return (
    <RefiningDialogShell
      title="Send For Refining — Multi-Batch Workflow"
      subtitle="Dispatch Gold, Silver, or Platinum stock to an external refinery with single-source ledger custody"
      onClose={onClose}
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void submitBatch('DISPATCHED')
        }}
        style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
      >
        {submitError && (
          <div
            role="alert"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '10px 14px',
              borderRadius: 8,
              background: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              color: 'hsl(var(--destructive))',
              fontSize: 12.5,
              fontWeight: 600,
            }}
          >
            <AlertCircle size={16} />
            <span>{submitError}</span>
          </div>
        )}

        {/* 1. Refining Batch Information */}
        <fieldset className="refining-fieldset">
          <legend className="refining-legend">1. Refining Batch Information</legend>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
            <div>
              <label htmlFor={`${baseId}-batchno`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Refining Batch #
              </label>
              <input
                id={`${baseId}-batchno`}
                type="text"
                readOnly
                value="REF-XXXXXX (Auto)"
                style={{ ...refiningReadonlyStyle, fontFamily: 'monospace', fontWeight: 700 }}
              />
            </div>

            <div>
              <label htmlFor={`${baseId}-metal`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Metal Type *
              </label>
              <select
                id={`${baseId}-metal`}
                className="refining-control"
                value={metalType}
                onChange={(e) => handleMetalTypeChange(e.target.value as 'GOLD' | 'SILVER' | 'PLATINUM')}
                style={refiningInputStyle}
              >
                <option value="GOLD">Gold (Au)</option>
                <option value="SILVER">Silver (Ag)</option>
                <option value="PLATINUM">Platinum (Pt)</option>
              </select>
            </div>

            <div>
              <label htmlFor={`${baseId}-rdate`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Refining Date *
              </label>
              <input
                id={`${baseId}-rdate`}
                type="date"
                className="refining-control"
                value={refiningDate}
                onChange={(e) => setRefiningDate(e.target.value)}
                style={refiningInputStyle}
                required
              />
            </div>

            <div>
              <label htmlFor={`${baseId}-ddate`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Dispatch Date
              </label>
              <input
                id={`${baseId}-ddate`}
                type="date"
                value={dispatchDate}
                onChange={(e) => setDispatchDate(e.target.value)}
                style={refiningInputStyle}
              />
            </div>

            <div>
              <label htmlFor={`${baseId}-edate`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Expected Return Date
              </label>
              <input
                id={`${baseId}-edate`}
                type="date"
                value={expectedReturnDate}
                onChange={(e) => setExpectedReturnDate(e.target.value)}
                style={refiningInputStyle}
              />
            </div>

            <div>
              <label htmlFor={`${baseId}-purpose`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Refining Purpose
              </label>
              <select
                id={`${baseId}-purpose`}
                value={refiningPurpose}
                onChange={(e) => setRefiningPurpose(e.target.value)}
                style={refiningInputStyle}
              >
                {REFINING_PURPOSES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`${baseId}-priority`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Priority
              </label>
              <select
                id={`${baseId}-priority`}
                value={priority}
                onChange={(e) => setPriority(e.target.value as any)}
                style={refiningInputStyle}
              >
                {REFINING_PRIORITIES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`${baseId}-createdby`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Created By
              </label>
              <input
                id={`${baseId}-createdby`}
                type="text"
                readOnly
                value={user?.name || 'Operator'}
                style={refiningReadonlyStyle}
              />
            </div>

            <div>
              <label htmlFor={`${baseId}-branch`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Branch
              </label>
              <input
                id={`${baseId}-branch`}
                type="text"
                readOnly
                value={activeBranch?.name || 'Main Branch'}
                style={refiningReadonlyStyle}
              />
            </div>
          </div>
        </fieldset>

        {/* 2. Select Available Stock (Multi-Select + Partial Dispatch) */}
        <fieldset className="refining-fieldset" data-testid="refining-stock-selection-section">
          <legend className="refining-legend">2. Select Available Stock Batches to Refine *</legend>

          {/* Primary Location & Search Filter Row */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10, marginBottom: 10 }}>
            <div>
              <label htmlFor={`${baseId}-wh-filter`} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                <WarehouseIcon size={12.5} />
                Filter by Warehouse / Vault
              </label>
              <select
                id={`${baseId}-wh-filter`}
                aria-label="Filter stock batches by warehouse"
                value={stockWarehouseFilter}
                onChange={(e) => handleWarehouseFilterChange(e.target.value)}
                style={{ ...refiningInputStyle, fontSize: 12 }}
              >
                <option value="ALL">All Warehouses ({eligibleItems.length} batches)</option>
                {warehouseOptions.map((wh) => (
                  <option key={wh.id} value={wh.id}>
                    {wh.name} ({wh.count} {wh.count === 1 ? 'batch' : 'batches'}{wh.totalNet > 0 ? ` · ${wh.totalNet.toFixed(3)} g` : ''})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`${baseId}-loc-filter`} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                <MapPin size={12.5} />
                Filter by Warehouse Location / Bin
              </label>
              <select
                id={`${baseId}-loc-filter`}
                aria-label="Filter stock batches by warehouse location or bin"
                value={stockLocationFilter}
                onChange={(e) => setStockLocationFilter(e.target.value)}
                disabled={locationOptions.length === 0}
                style={{ ...refiningInputStyle, fontSize: 12, opacity: locationOptions.length === 0 ? 0.65 : 1 }}
              >
                <option value="ALL">
                  {stockWarehouseFilter === 'ALL'
                    ? `All Locations / Bins (${locationOptions.length})`
                    : `All Locations in Selected Warehouse (${locationOptions.length})`}
                </option>
                {locationOptions.map((loc) => (
                  <option key={loc.key} value={loc.key}>
                    {loc.label} ({loc.count})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`${baseId}-stock-search`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Search Code / Purity / Batch / Bin
              </label>
              <div style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--color-muted-foreground)' }} />
                <input
                  id={`${baseId}-stock-search`}
                  type="text"
                  aria-label="Search eligible stock by item code, barcode or batch number"
                  value={stockSearchQuery}
                  onChange={(e) => setStockSearchQuery(e.target.value)}
                  placeholder="Search Item Code, Barcode, Batch #, Purity, Bin..."
                  style={{ ...refiningInputStyle, paddingLeft: 30, fontSize: 12 }}
                />
              </div>
            </div>
          </div>

          {/* Metal Filter Pills + Result Count + Quick Bulk Actions */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              {(['ALL', 'GOLD', 'SILVER', 'PLATINUM'] as const).map((mf) => {
                const whScopedItems =
                  stockWarehouseFilter === 'ALL'
                    ? eligibleItems
                    : eligibleItems.filter((it) => (it.warehouseId || '__UNASSIGNED_WH__') === stockWarehouseFilter)
                const cnt = mf === 'ALL' ? whScopedItems.length : whScopedItems.filter((it) => it.metalType === mf).length
                return (
                  <button
                    key={mf}
                    type="button"
                    onClick={() => setStockMetalFilter(mf)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 6,
                      fontSize: 11.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                      border: '1px solid var(--color-border)',
                      background: stockMetalFilter === mf ? 'hsl(var(--primary))' : 'var(--color-card)',
                      color: stockMetalFilter === mf ? '#fff' : 'var(--color-foreground)',
                    }}
                  >
                    {mf} ({cnt})
                  </button>
                )
              })}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 11.5 }}>
              <span style={{ color: 'var(--color-muted-foreground)' }}>
                Showing <strong style={{ color: 'var(--color-foreground)' }}>{filteredStockItems.length}</strong> of{' '}
                <strong>{eligibleItems.length}</strong>
              </span>
              {filteredStockItems.length > 0 && (
                <button
                  type="button"
                  onClick={handleSelectAllFiltered}
                  style={{
                    padding: '4px 9px',
                    borderRadius: 6,
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: '1px solid hsl(var(--primary) / 0.45)',
                    background: 'hsl(var(--primary) / 0.1)',
                    color: 'hsl(var(--primary))',
                  }}
                >
                  Select All Shown
                </button>
              )}
              {(stockWarehouseFilter !== 'ALL' || stockLocationFilter !== 'ALL' || stockSearchQuery.trim() !== '') && (
                <button
                  type="button"
                  onClick={() => {
                    setStockWarehouseFilter('ALL')
                    setStockLocationFilter('ALL')
                    setStockSearchQuery('')
                    setStockMetalFilter('ALL')
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '4px 9px',
                    borderRadius: 6,
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: '1px solid var(--color-border)',
                    background: 'transparent',
                    color: 'var(--color-muted-foreground)',
                  }}
                >
                  <RotateCcw size={11} />
                  Reset Filters
                </button>
              )}
            </div>
          </div>

          <div
            style={{
              maxHeight: 280,
              overflowY: 'auto',
              overflowX: 'auto',
              borderRadius: 8,
              border: `1px solid ${stockSelectionError ? 'hsl(var(--destructive))' : 'var(--color-border)'}`,
              background: 'var(--color-card)',
            }}
          >
            {isEligibleLoading ? (
              <div style={{ padding: 20, textAlign: 'center', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                Loading eligible vault metal batches...
              </div>
            ) : filteredStockItems.length === 0 ? (
              <div style={{ padding: 20, textAlign: 'center', fontSize: 12, color: 'var(--color-muted-foreground)', display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center' }}>
                <span>
                  No eligible {stockMetalFilter === 'ALL' ? '' : `${stockMetalFilter} `}stock found
                  {stockWarehouseFilter !== 'ALL' ? ' in the selected warehouse/location.' : ' in active vaults.'}
                </span>
                {(stockWarehouseFilter !== 'ALL' || stockLocationFilter !== 'ALL' || stockMetalFilter !== 'ALL' || stockSearchQuery.trim() !== '') && (
                  <button
                    type="button"
                    onClick={() => {
                      setStockWarehouseFilter('ALL')
                      setStockLocationFilter('ALL')
                      setStockMetalFilter('ALL')
                      setStockSearchQuery('')
                    }}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 6,
                      fontSize: 11.5,
                      fontWeight: 600,
                      cursor: 'pointer',
                      border: '1px solid hsl(var(--primary) / 0.45)',
                      background: 'hsl(var(--primary) / 0.1)',
                      color: 'hsl(var(--primary))',
                    }}
                  >
                    Show All Eligible Stock
                  </button>
                )}
              </div>
            ) : (
              <table style={{ width: '100%', minWidth: 880, borderCollapse: 'collapse', fontSize: 11.5 }}>
                <caption style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' }}>
                  Available vault metal batches eligible for refining
                </caption>
                <thead style={{ position: 'sticky', top: 0, zIndex: 2 }}>
                  <tr style={{ background: 'var(--color-muted)', borderBottom: '1px solid var(--color-border)', textAlign: 'left' }}>
                    <th style={{ padding: '7px 8px', whiteSpace: 'nowrap' }}>Select</th>
                    <th style={{ padding: '7px 8px', whiteSpace: 'nowrap' }}>Item Code / Barcode</th>
                    <th style={{ padding: '7px 8px', whiteSpace: 'nowrap' }}>Metal</th>
                    <th style={{ padding: '7px 8px', whiteSpace: 'nowrap' }}>Purity</th>
                    <th style={{ padding: '7px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>Avail Gross</th>
                    <th style={{ padding: '7px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>Avail Net</th>
                    <th style={{ padding: '7px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>Fine Wt</th>
                    <th style={{ padding: '7px 8px', whiteSpace: 'nowrap' }}>Warehouse / Vault</th>
                    <th style={{ padding: '7px 8px', whiteSpace: 'nowrap' }}>Location / Bin</th>
                    <th style={{ padding: '7px 8px', whiteSpace: 'nowrap' }}>Status</th>
                    <th style={{ padding: '7px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>Send Gross (g)</th>
                    <th style={{ padding: '7px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>Send Net (g)</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStockItems.map((item) => {
                    const selected = selectedLines[item.id]
                    const isChecked = Boolean(selected)
                    const enteredNet = selected ? parseFloat(selected.dispatchedNetWeight) : 0
                    const enteredGross = selected ? parseFloat(selected.dispatchedGrossWeight) : 0
                    const maxGross = Math.max(item.grossWeight, item.netWeight)
                    const lineInvalid =
                      isChecked && (Number.isNaN(enteredNet) || enteredNet <= 0 || enteredNet > item.netWeight)
                    const grossInvalid =
                      isChecked &&
                      (Number.isNaN(enteredGross) || enteredGross < enteredNet || enteredGross > maxGross)
                    const isPartial = isChecked && !lineInvalid && enteredNet < item.netWeight

                    return (
                      <tr
                        key={item.id}
                        style={{
                          borderBottom: '1px solid var(--color-border)',
                          background: isChecked ? 'color-mix(in srgb, hsl(var(--primary)) 9%, transparent)' : 'transparent',
                        }}
                      >
                        <td style={{ padding: '6px 8px' }}>
                          <input
                            type="checkbox"
                            aria-label={`Select stock batch ${item.itemCode}`}
                            checked={isChecked}
                            onChange={() => toggleStockSelection(item)}
                          />
                        </td>
                        <td style={{ padding: '6px 8px' }}>
                          <div style={{ fontFamily: 'monospace', fontWeight: 700, color: 'hsl(var(--primary))', whiteSpace: 'nowrap' }}>{item.itemCode}</div>
                          {(item.barcode || item.batchLot) && (
                            <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>
                              {item.barcode ? `BC: ${item.barcode}` : ''} {item.batchLot ? `Lot: ${item.batchLot}` : ''}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '6px 8px', fontWeight: 600, whiteSpace: 'nowrap' }}>{item.metalType}</td>
                        <td style={{ padding: '6px 8px', whiteSpace: 'nowrap' }}>{item.purity}</td>
                        <td style={{ padding: '6px 8px', textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{item.grossWeight.toFixed(3)} g</td>
                        <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 600, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{item.netWeight.toFixed(3)} g</td>
                        <td style={{ padding: '6px 8px', textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{item.fineWeight.toFixed(3)} g</td>
                        <td style={{ padding: '6px 8px', color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>
                          {item.warehouseName || 'Main Vault'}
                        </td>
                        <td style={{ padding: '6px 8px', color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>
                          {item.binCode ? (
                            <div>
                              <span style={{ fontFamily: 'monospace' }}>{item.binCode}</span>
                              {item.vaultZone && (
                                <span style={{ marginLeft: 4, fontSize: 10, opacity: 0.8 }}>({item.vaultZone})</span>
                              )}
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td style={{ padding: '6px 8px', whiteSpace: 'nowrap' }}>
                          <span className="refining-status-badge refining-status-badge--completed">{item.status}</span>
                        </td>
                        <td style={{ padding: '6px 8px', textAlign: 'right' }}>
                          {isChecked ? (
                            <input
                              type="number"
                              step="0.001"
                              min="0.001"
                              max={maxGross}
                              aria-label={`Dispatch gross weight for ${item.itemCode}`}
                              aria-invalid={grossInvalid ? 'true' : 'false'}
                              className="refining-control"
                              value={selected?.dispatchedGrossWeight ?? ''}
                              onChange={(e) => updateLineWeight(item.id, 'dispatchedGrossWeight', e.target.value)}
                              style={{
                                ...refiningInputStyle,
                                width: 84,
                                padding: '3px 6px',
                                textAlign: 'right',
                                fontSize: 12,
                              }}
                            />
                          ) : (
                            <span style={{ color: 'var(--color-muted-foreground)' }}>—</span>
                          )}
                        </td>
                        <td style={{ padding: '6px 8px', textAlign: 'right' }}>
                          {isChecked ? (
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
                              <input
                                type="number"
                                step="0.001"
                                min="0.001"
                                max={item.netWeight}
                                aria-label={`Quantity to send for ${item.itemCode}`}
                                aria-invalid={lineInvalid ? 'true' : 'false'}
                                className="refining-control"
                                value={selected?.dispatchedNetWeight ?? ''}
                                onChange={(e) => updateLineWeight(item.id, 'dispatchedNetWeight', e.target.value)}
                                style={{
                                  ...refiningInputStyle,
                                  width: 90,
                                  padding: '3px 6px',
                                  textAlign: 'right',
                                  fontSize: 12,
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => updateLineWeight(item.id, 'dispatchedNetWeight', String(item.netWeight))}
                                style={{
                                  border: 'none',
                                  background: 'none',
                                  color: 'hsl(var(--primary))',
                                  fontSize: 10.5,
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  padding: 0,
                                }}
                              >
                                Max
                              </button>
                              {isPartial && (
                                <span style={{ fontSize: 10, color: '#d97706', fontWeight: 700 }}>Partial</span>
                              )}
                            </div>
                          ) : (
                            <span style={{ color: 'var(--color-muted-foreground)' }}>—</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>

          {stockSelectionError && <div className="refining-field-error">{stockSelectionError}</div>}

          <div
            style={{
              marginTop: 10,
              padding: '8px 12px',
              borderRadius: 6,
              background: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              gap: 12,
              fontSize: 12,
            }}
          >
            <span>
              Selected Batches: <strong>{selectedList.length}</strong>
            </span>
            <span>
              Total Dispatch Gross: <strong>{totals.totalGross.toFixed(4)} g</strong>
            </span>
            <span>
              Total Dispatch Net: <strong>{totals.totalNet.toFixed(4)} g</strong>
            </span>
            <span style={{ color: 'hsl(var(--primary))' }}>
              Calculated Dispatch Fine: <strong>{totals.totalFine.toFixed(4)} g</strong>
            </span>
          </div>
        </fieldset>

        {/* 3. Dispatch Details */}
        <fieldset className="refining-fieldset">
          <legend className="refining-legend">3. Dispatch Details & Chain of Custody</legend>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))',
              gap: 8,
              padding: '8px 10px',
              borderRadius: 6,
              background: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              marginBottom: 10,
              fontSize: 11.5,
            }}
          >
            <div>
              <div style={{ color: 'var(--color-muted-foreground)' }}>Dispatch Gross Wt</div>
              <strong>{totals.totalGross.toFixed(4)} g</strong>
            </div>
            <div>
              <div style={{ color: 'var(--color-muted-foreground)' }}>Dispatch Net Wt</div>
              <strong>{totals.totalNet.toFixed(4)} g</strong>
            </div>
            <div>
              <div style={{ color: 'var(--color-muted-foreground)' }}>Dispatch Fine Wt</div>
              <strong style={{ color: 'hsl(var(--primary))' }}>{totals.totalFine.toFixed(4)} g</strong>
            </div>
            <div>
              <div style={{ color: 'var(--color-muted-foreground)' }}>Dispatch Purity</div>
              <strong>{totals.dispatchPurity}</strong>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 10 }}>
            <div>
              <label htmlFor={`${baseId}-seal`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Packing / Seal Number
              </label>
              <input
                id={`${baseId}-seal`}
                type="text"
                value={sealNumber}
                onChange={(e) => setSealNumber(e.target.value)}
                placeholder="SEAL-99210"
                style={refiningInputStyle}
              />
            </div>

            <div>
              <label htmlFor={`${baseId}-challan`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Delivery Challan Number
              </label>
              <input
                id={`${baseId}-challan`}
                type="text"
                value={challanNumber}
                onChange={(e) => setChallanNumber(e.target.value)}
                placeholder="DC-2026-0041"
                style={refiningInputStyle}
              />
            </div>

            <div>
              <label htmlFor={`${baseId}-courier`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Transport / Courier Details
              </label>
              <input
                id={`${baseId}-courier`}
                type="text"
                value={courierDetails}
                onChange={(e) => setCourierDetails(e.target.value)}
                placeholder="Brinks / Sequel Vault Transit"
                style={refiningInputStyle}
              />
            </div>

            <div>
              <label htmlFor={`${baseId}-dispatcheddt`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Dispatch Date & Time
              </label>
              <input
                id={`${baseId}-dispatcheddt`}
                type="datetime-local"
                value={dispatchedAt}
                onChange={(e) => setDispatchedAt(e.target.value)}
                style={refiningInputStyle}
              />
            </div>

            <div>
              <label htmlFor={`${baseId}-dispby`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Dispatched By
              </label>
              {activeEmployees.length > 0 ? (
                <select
                  id={`${baseId}-dispby`}
                  value={dispatchedById}
                  onChange={(e) => {
                    const id = e.target.value
                    setDispatchedById(id)
                    setDispatchedByName(activeEmployees.find((em) => em.id === id)?.name || '')
                  }}
                  style={refiningInputStyle}
                >
                  <option value="">{user?.name || 'Current User'}</option>
                  {activeEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={`${baseId}-dispby`}
                  type="text"
                  value={dispatchedByName}
                  onChange={(e) => setDispatchedByName(e.target.value)}
                  placeholder="Vault Officer Name"
                  style={refiningInputStyle}
                />
              )}
            </div>

            <div>
              <label htmlFor={`${baseId}-authby`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Authorized By
              </label>
              {activeEmployees.length > 0 ? (
                <select
                  id={`${baseId}-authby`}
                  value={authorizedById}
                  onChange={(e) => {
                    const id = e.target.value
                    setAuthorizedById(id)
                    setAuthorizedByName(activeEmployees.find((em) => em.id === id)?.name || '')
                  }}
                  style={refiningInputStyle}
                >
                  <option value="">Select Authorizing Manager...</option>
                  {activeEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={`${baseId}-authby`}
                  type="text"
                  value={authorizedByName}
                  onChange={(e) => setAuthorizedByName(e.target.value)}
                  placeholder="Authorizing Manager Name"
                  style={refiningInputStyle}
                />
              )}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 10 }}>
            <div>
              <label htmlFor={`${baseId}-wslip`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Upload Weighing Slip (PDF/Image)
              </label>
              <label
                htmlFor={`${baseId}-wslip`}
                style={{
                  ...refiningInputStyle,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  cursor: 'pointer',
                }}
              >
                <Upload size={14} />
                <span>{weighingSlipFiles.length ? `${weighingSlipFiles.length} file(s) attached` : 'Choose Weighing Slip(s)...'}</span>
              </label>
              <input
                id={`${baseId}-wslip`}
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                style={{ display: 'none' }}
                onChange={(e) => setWeighingSlipFiles(Array.from(e.target.files || []))}
              />
              {weighingSlipFiles.map((f, idx) => (
                <div key={idx} style={{ fontSize: 11, display: 'flex', alignItems: 'center', gap: 4, marginTop: 3 }}>
                  <FileText size={11} /> {f.name}
                  <button
                    type="button"
                    aria-label={`Remove ${f.name}`}
                    onClick={() => setWeighingSlipFiles((prev) => prev.filter((_, i) => i !== idx))}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'hsl(var(--destructive))' }}
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              ))}
            </div>

            <div>
              <label htmlFor={`${baseId}-ddoc`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Upload Dispatch Documents (Challan / Gate Pass)
              </label>
              <label
                htmlFor={`${baseId}-ddoc`}
                style={{
                  ...refiningInputStyle,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  cursor: 'pointer',
                }}
              >
                <Upload size={14} />
                <span>{dispatchDocFiles.length ? `${dispatchDocFiles.length} file(s) attached` : 'Choose Dispatch Docs...'}</span>
              </label>
              <input
                id={`${baseId}-ddoc`}
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                style={{ display: 'none' }}
                onChange={(e) => setDispatchDocFiles(Array.from(e.target.files || []))}
              />
              {dispatchDocFiles.map((f, idx) => (
                <div key={idx} style={{ fontSize: 11, display: 'flex', alignItems: 'center', gap: 4, marginTop: 3 }}>
                  <FileText size={11} /> {f.name}
                  <button
                    type="button"
                    aria-label={`Remove ${f.name}`}
                    onClick={() => setDispatchDocFiles((prev) => prev.filter((_, i) => i !== idx))}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'hsl(var(--destructive))' }}
                  >
                    <Trash2 size={11} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div style={{ marginTop: 10 }}>
            <label htmlFor={`${baseId}-dispnotes`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
              Dispatch Notes
            </label>
            <input
              id={`${baseId}-dispnotes`}
              type="text"
              value={dispatchNotes}
              onChange={(e) => setDispatchNotes(e.target.value)}
              placeholder="Sealed tamper-proof pouch remarks, security escort info..."
              style={refiningInputStyle}
            />
          </div>
        </fieldset>

        {/* 4. Refinery Agency / Vendor */}
        <fieldset className="refining-fieldset">
          <legend className="refining-legend">4. Refinery Agency / Vendor *</legend>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <SupplierSelect
                id={`${baseId}-vendor`}
                label="Select Refinery / Bullion Vendor"
                value={supplierId}
                onChange={handleSupplierChange}
                suppliers={suppliers}
                onSupplierCreated={() => void refetchSuppliers()}
                showQuickAdd
                required
                placeholder="Search existing refineries / agencies or register new..."
              />
              {vendorMissingError && <div className="refining-field-error">{vendorMissingError}</div>}
            </div>

            <div>
              <label htmlFor={`${baseId}-vname`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Refinery Agency Display Name
              </label>
              <input
                id={`${baseId}-vname`}
                type="text"
                value={refinerVendorName}
                onChange={(e) => setRefinerVendorName(e.target.value)}
                placeholder="Auto-filled from vendor record"
                style={refiningInputStyle}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, marginTop: 10 }}>
            <div>
              <label htmlFor={`${baseId}-vcper`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Contact Person
              </label>
              <input id={`${baseId}-vcper`} type="text" value={refinerContactPerson} onChange={(e) => setRefinerContactPerson(e.target.value)} style={refiningInputStyle} />
            </div>
            <div>
              <label htmlFor={`${baseId}-vcnum`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Contact Number
              </label>
              <input id={`${baseId}-vcnum`} type="text" value={refinerContactNumber} onChange={(e) => setRefinerContactNumber(e.target.value)} style={refiningInputStyle} />
            </div>
            <div>
              <label htmlFor={`${baseId}-vemail`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Email
              </label>
              <input id={`${baseId}-vemail`} type="email" value={refinerEmail} onChange={(e) => setRefinerEmail(e.target.value)} style={refiningInputStyle} />
            </div>
            <div>
              <label htmlFor={`${baseId}-vgstin`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                GSTIN
              </label>
              <input id={`${baseId}-vgstin`} type="text" value={refinerGstin} onChange={(e) => setRefinerGstin(e.target.value.toUpperCase())} style={refiningInputStyle} />
            </div>
            <div>
              <label htmlFor={`${baseId}-vref`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Refinery Reference #
              </label>
              <input id={`${baseId}-vref`} type="text" value={refineryReferenceNumber} onChange={(e) => setRefineryReferenceNumber(e.target.value)} style={refiningInputStyle} />
            </div>
            <div>
              <label htmlFor={`${baseId}-vord`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Refinery Job / Order #
              </label>
              <input id={`${baseId}-vord`} type="text" value={refineryOrderNumber} onChange={(e) => setRefineryOrderNumber(e.target.value)} style={refiningInputStyle} />
            </div>
          </div>

          <div style={{ marginTop: 10 }}>
            <label htmlFor={`${baseId}-vaddr`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
              Refinery Address
            </label>
            <input id={`${baseId}-vaddr`} type="text" value={refinerAddress} onChange={(e) => setRefinerAddress(e.target.value)} style={refiningInputStyle} />
          </div>
        </fieldset>

        {/* 5. Target Refining Details (Metal-Specific Purities) */}
        <fieldset className="refining-fieldset">
          <legend className="refining-legend">5. Target Refining Specifications ({metalType})</legend>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 10 }}>
            <div>
              <label htmlFor={`${baseId}-tpurity`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Target Purity ({metalType}) *
              </label>
              <select
                id={`${baseId}-tpurity`}
                className="refining-control"
                value={targetPurity}
                onChange={(e) => setTargetPurity(e.target.value)}
                style={refiningInputStyle}
              >
                {REFINING_PURITY_OPTIONS[metalType].map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`${baseId}-process`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Refining Process Type
              </label>
              <select
                id={`${baseId}-process`}
                value={processType}
                onChange={(e) => setProcessType(e.target.value)}
                style={refiningInputStyle}
              >
                {REFINING_PROCESS_TYPES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`${baseId}-exprec`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Expected Recovery %
              </label>
              <input
                id={`${baseId}-exprec`}
                type="number"
                step="0.01"
                min="0.01"
                max="100"
                className="refining-control"
                aria-invalid={expPctInvalid ? 'true' : 'false'}
                aria-describedby={expPctInvalid ? `${baseId}-exprec-err` : undefined}
                value={expectedRecoveryPct}
                onChange={(e) => setExpectedRecoveryPct(e.target.value)}
                onBlur={() => markTouched('expectedRecoveryPct')}
                style={refiningInputStyle}
              />
              {expPctInvalid && (
                <div id={`${baseId}-exprec-err`} className="refining-field-error">
                  Enter a percentage between 0.01 and 100.
                </div>
              )}
            </div>

            <div>
              <label htmlFor={`${baseId}-expout`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Expected Output Weight (g)
              </label>
              <input id={`${baseId}-expout`} type="text" readOnly value={`${totals.expOutWeight.toFixed(4)} g`} style={refiningReadonlyStyle} />
            </div>

            <div>
              <label htmlFor={`${baseId}-expfine`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Expected Fine Weight (g)
              </label>
              <input id={`${baseId}-expfine`} type="text" readOnly value={`${totals.expFine.toFixed(4)} g`} style={refiningReadonlyStyle} />
            </div>

            <div>
              <label htmlFor={`${baseId}-exploss`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Expected Refining Loss (g)
              </label>
              <input id={`${baseId}-exploss`} type="text" readOnly value={`${totals.expLoss.toFixed(4)} g`} style={refiningReadonlyStyle} />
            </div>
          </div>
        </fieldset>

        {/* 6. Refining Charges & Expenses */}
        <fieldset className="refining-fieldset">
          <legend className="refining-legend">6. Refining Charges & Expenses</legend>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
            <div>
              <label htmlFor={`${baseId}-cmethod`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Charge Method
              </label>
              <select
                id={`${baseId}-cmethod`}
                value={chargeMethod}
                onChange={(e) => setChargeMethod(e.target.value as any)}
                style={refiningInputStyle}
              >
                {CHARGE_METHODS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`${baseId}-rrate`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Refining Rate
              </label>
              <input
                id={`${baseId}-rrate`}
                type="number"
                step="0.01"
                min="0"
                value={refiningRate}
                onChange={(e) => setRefiningRate(e.target.value)}
                placeholder="0.00"
                style={refiningInputStyle}
              />
            </div>

            <div>
              <label htmlFor={`${baseId}-scharge`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Service Charge (₹)
              </label>
              <input
                id={`${baseId}-scharge`}
                type="number"
                step="0.01"
                min="0"
                value={
                  chargeMethod === 'PER_GRAM' || (chargeMethod === 'PERCENTAGE' && activeBenchmarkRate > 0)
                    ? String(computedServiceCharge)
                    : serviceChargeOverride
                }
                readOnly={chargeMethod === 'PER_GRAM' || (chargeMethod === 'PERCENTAGE' && activeBenchmarkRate > 0)}
                onChange={(e) => setServiceChargeOverride(e.target.value)}
                placeholder="0.00"
                style={
                  chargeMethod === 'PER_GRAM' || (chargeMethod === 'PERCENTAGE' && activeBenchmarkRate > 0)
                    ? refiningReadonlyStyle
                    : refiningInputStyle
                }
              />
            </div>

            <div>
              <label htmlFor={`${baseId}-labour`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Labour Charges (₹)
              </label>
              <input id={`${baseId}-labour`} type="number" step="0.01" min="0" value={labourCharges} onChange={(e) => setLabourCharges(e.target.value)} placeholder="0.00" style={refiningInputStyle} />
            </div>

            <div>
              <label htmlFor={`${baseId}-trans`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Transport Charges (₹)
              </label>
              <input id={`${baseId}-trans`} type="number" step="0.01" min="0" value={transportCharges} onChange={(e) => setTransportCharges(e.target.value)} placeholder="0.00" style={refiningInputStyle} />
            </div>

            <div>
              <label htmlFor={`${baseId}-other`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Other Expenses (₹)
              </label>
              <input id={`${baseId}-other`} type="number" step="0.01" min="0" value={otherExpenses} onChange={(e) => setOtherExpenses(e.target.value)} placeholder="0.00" style={refiningInputStyle} />
            </div>

            <div>
              <label htmlFor={`${baseId}-gst`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Tax / GST (₹)
              </label>
              <input id={`${baseId}-gst`} type="number" step="0.01" min="0" value={taxAmount} onChange={(e) => setTaxAmount(e.target.value)} placeholder="0.00" style={refiningInputStyle} />
            </div>

            <div>
              <label htmlFor={`${baseId}-totcost`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Total Refining Cost
              </label>
              <input id={`${baseId}-totcost`} type="text" readOnly value={`₹${totalCost.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`} style={{ ...refiningReadonlyStyle, fontWeight: 700 }} />
            </div>

            <div>
              <label htmlFor={`${baseId}-vinv`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Vendor Invoice #
              </label>
              <input id={`${baseId}-vinv`} type="text" value={vendorInvoiceNumber} onChange={(e) => setVendorInvoiceNumber(e.target.value)} style={refiningInputStyle} />
            </div>

            <div>
              <label htmlFor={`${baseId}-pstat`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Payment Status
              </label>
              <select id={`${baseId}-pstat`} value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value as any)} style={refiningInputStyle}>
                <option value="UNPAID">Unpaid (Accounts Payable)</option>
                <option value="PARTIAL">Partial</option>
                <option value="PAID">Paid</option>
              </select>
            </div>

            <div>
              <label htmlFor={`${baseId}-pref`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Payment Reference
              </label>
              <input id={`${baseId}-pref`} type="text" value={paymentReference} onChange={(e) => setPaymentReference(e.target.value)} style={refiningInputStyle} />
            </div>

            <div>
              <label htmlFor={`${baseId}-notes`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Batch Remarks
              </label>
              <input id={`${baseId}-notes`} type="text" value={notes} onChange={(e) => setNotes(e.target.value)} style={refiningInputStyle} />
            </div>
          </div>
        </fieldset>

        {/* Footer Actions */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            paddingTop: 12,
            borderTop: '1px solid var(--color-border)',
          }}
        >
          <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
            Actual recovery is recorded only upon receipt of refined metal.
          </span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={saving || selectedList.length === 0}
              onClick={() => void submitBatch('DRAFT')}
            >
              Save Draft
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={saving || selectedList.length === 0}
              onClick={() => void submitBatch('PENDING_APPROVAL')}
            >
              Submit for Approval
            </button>
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={saving || selectedList.length === 0 || totals.hasLineError}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <CheckCircle2 size={14} />
              {saving ? 'Processing...' : 'Confirm & Dispatch to Refinery'}
            </button>
          </div>
        </div>
      </form>
    </RefiningDialogShell>
  )
}
