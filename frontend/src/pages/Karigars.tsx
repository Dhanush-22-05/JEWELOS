import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertCircle, ArrowDownRight, ArrowUpRight, Check, CheckCircle2, Clock, Download,
  IndianRupee, Info, Package, Plus, Printer, RefreshCw, Search, ShieldAlert,
  Truck, UserCheck, UserCog, Users, Wrench, X,
} from 'lucide-react'
import { toast } from 'sonner'
import { StickyTableContainer } from '@/components/ui/StickyTableContainer'
import { getDefaultPurityForMetal, getPuritiesForMetal } from '@/api/productApi'
import {
  karigarApi, newIdempotencyKey, type ArtisanType, type KarigarInput, type KarigarItem,
  type KarigarStatus, type Lookups, type MaterialMovement, type PaymentType, type Settlement,
  type WastageDashboard, type WastageLimit, type WastageRecord, type EligibleJobCard,
} from '@/api/karigarApi'
import { repairApi, type RepairItem, type RepairStatus } from '@/api/repairApi'

type Tab = 'directory' | 'ledger' | 'settlements' | 'wastage' | 'repairs'
type DialogName =
  | 'contract_worker'
  | 'external_artisan'
  | 'edit_karigar'
  | 'issue'
  | 'return'
  | 'settlement'
  | 'payment'
  | 'limit'
  | 'wastage'
  | 'recovery'
  | 'assign_repair'
  | 'qc_repair'

const tabItems: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'directory', label: 'Karigar Directory', icon: <UserCog size={14} /> },
  { id: 'ledger', label: 'Issued Metal & Stone Ledger', icon: <Truck size={14} /> },
  { id: 'settlements', label: 'Artisan Settlement', icon: <IndianRupee size={14} /> },
  { id: 'wastage', label: 'Loss & Wastage Limits', icon: <ShieldAlert size={14} /> },
  { id: 'repairs', label: 'Repair Work', icon: <Wrench size={14} /> },
]

const th: React.CSSProperties = {
  textAlign: 'left', padding: '11px 12px', fontSize: 11, fontWeight: 700,
  textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--color-muted-foreground)',
  background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)', whiteSpace: 'nowrap',
  position: 'sticky', top: 0, zIndex: 2,
}
const td: React.CSSProperties = {
  padding: '10px 12px', fontSize: 13, borderBottom: '1px solid var(--color-border)',
  color: 'var(--color-foreground)', verticalAlign: 'middle',
}
const card: React.CSSProperties = {
  background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 10,
  overflow: 'clip' as React.CSSProperties['overflow'],
}
const input: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: 5,
  border: '1px solid var(--color-border)', background: 'var(--color-card)',
  color: 'var(--color-foreground)', fontSize: 13, fontFamily: 'inherit',
}
const number = (value: unknown) => Number(value ?? 0)
const money = (value: unknown) => `₹${number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const weight = (value: unknown) => `${number(value).toFixed(3)} g`
const purityOptionsForMaterial = (materialType: string) => materialType
  ? materialType === 'GEMSTONE' ? ['N/A'] : getPuritiesForMetal(materialType)
  : Array.from(new Set(['GOLD', 'SILVER', 'PLATINUM', 'PALLADIUM', 'DIAMOND'].flatMap(getPuritiesForMetal).concat('N/A')))
const toIsoDate = (d?: Date) => (d ? d.toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10))
const queryTab = (value: string | null): Tab =>
  value === 'ledger' || value === 'settlements' || value === 'wastage' || value === 'repairs' ? value : 'directory'

export function Karigars() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const activeTab = queryTab(params.get('tab'))
  const [karigars, setKarigars] = useState<KarigarItem[]>([])
  const [ledger, setLedger] = useState<MaterialMovement[]>([])
  const [settlements, setSettlements] = useState<Settlement[]>([])
  const [limits, setLimits] = useState<WastageLimit[]>([])
  const [wastageRecords, setWastageRecords] = useState<WastageRecord[]>([])
  const [wastageDashboard, setWastageDashboard] = useState<WastageDashboard | null>(null)
  const [lookups, setLookups] = useState<Lookups | null>(null)

  // Repairs State
  const [repairs, setRepairs] = useState<RepairItem[]>([])
  const [repairSearch, setRepairSearch] = useState('')
  const [repairStatusFilter, setRepairStatusFilter] = useState('')
  const [repairArtisanFilter, setRepairArtisanFilter] = useState('')
  const [selectedRepair, setSelectedRepair] = useState<RepairItem | null>(null)
  const [assignKarigarId, setAssignKarigarId] = useState('')
  const [assignNotes, setAssignNotes] = useState('')
  const [qcDeliveredWeight, setQcDeliveredWeight] = useState('')
  const [qcNotes, setQcNotes] = useState('')

  // Filters
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [artisanTypeFilter, setArtisanTypeFilter] = useState<'' | ArtisanType>('')
  const [allKarigars, setAllKarigars] = useState<KarigarItem[]>([])

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState<DialogName | null>(null)
  const [editing, setEditing] = useState<KarigarItem | null>(null)
  const [selectedSettlement, setSelectedSettlement] = useState<Settlement | null>(null)
  const [editingLimit, setEditingLimit] = useState<WastageLimit | null>(null)
  const [limitSearch, setLimitSearch] = useState('')
  const [limitStatusFilter, setLimitStatusFilter] = useState('ACTIVE')
  const [recoveryRecord, setRecoveryRecord] = useState<WastageRecord | null>(null)
  const [filterMaterial, setFilterMaterial] = useState('')
  const [wastageStatusFilter, setWastageStatusFilter] = useState('')
  const [wastageMaterialFilter, setWastageMaterialFilter] = useState('')
  const [wastageKarigarFilter, setWastageKarigarFilter] = useState('')
  const [wastageFrom, setWastageFrom] = useState('')
  const [wastageTo, setWastageTo] = useState('')
  const [wastageJobCardFilter, setWastageJobCardFilter] = useState('')
  const [wastageOrderFilter, setWastageOrderFilter] = useState('')
  const [ledgerSearch, setLedgerSearch] = useState('')
  const [settlementKarigarId, setSettlementKarigarId] = useState('')
  const [settlementCategoryFilter, setSettlementCategoryFilter] = useState('')
  const [settlementFrom, setSettlementFrom] = useState('')
  const [settlementTo, setSettlementTo] = useState('')

  const loadDirectory = useCallback(async () => {
    const data = await karigarApi.list({
      ...(search ? { search: search.trim() } : {}),
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(artisanTypeFilter ? { artisanType: artisanTypeFilter } : {}),
      limit: '100',
    })
    setKarigars(data.items)
    if (!artisanTypeFilter && !search && !statusFilter) {
      setAllKarigars(data.items)
    }
  }, [search, statusFilter, artisanTypeFilter])

  const loadTab = useCallback(async (tab: Tab) => {
    if (tab === 'ledger') setLedger((await karigarApi.ledger({
      ...(ledgerSearch ? { search: ledgerSearch } : {}),
      limit: '100',
    })).items)
    if (tab === 'settlements') setSettlements((await karigarApi.settlements({
      ...(settlementKarigarId ? { karigarId: settlementKarigarId } : {}),
      ...(settlementCategoryFilter ? { settlementCategory: settlementCategoryFilter } : {}),
      ...(settlementFrom ? { from: settlementFrom } : {}),
      ...(settlementTo ? { to: settlementTo } : {}),
      limit: '100',
    })).items)
    if (tab === 'wastage') {
      const [limitRows, records, dashboard, firstMovementPage] = await Promise.all([
        karigarApi.wastageLimits(), karigarApi.wastageRecords(), karigarApi.wastageDashboard(),
        karigarApi.ledger({ limit: '100' }),
      ])
      const remainingPages: typeof firstMovementPage[] = []
      for (let page = 2; page <= firstMovementPage.meta.totalPages; page += 10) {
        const batchSize = Math.min(10, firstMovementPage.meta.totalPages - page + 1)
        const batch = await Promise.all(Array.from(
          { length: batchSize },
          (_, index) => karigarApi.ledger({ page: String(page + index), limit: '100' }),
        ))
        remainingPages.push(...batch)
      }
      const allMovements = [...firstMovementPage.items, ...remainingPages.flatMap(page => page.items)]
      setLimits(limitRows)
      setWastageRecords(records)
      setWastageDashboard(dashboard)
      setLedger(allMovements)
    }
    if (tab === 'repairs') {
      try {
        const data = await repairApi.getRepairs()
        setRepairs(data)
      } catch {
        setRepairs([])
      }
    }
  }, [ledgerSearch, settlementFrom, settlementKarigarId, settlementCategoryFilter, settlementTo])

  const refresh = useCallback(async (tab = activeTab) => {
    setLoading(true)
    setError('')
    try {
      await Promise.all([loadDirectory(), loadTab(tab), lookups ? Promise.resolve() : karigarApi.lookups().then(setLookups)])
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : 'Failed to load Karigar records.'
      setError(message)
    } finally {
      setLoading(false)
    }
  }, [activeTab, loadDirectory, loadTab, lookups])

  useEffect(() => { void refresh() }, [refresh])
  useEffect(() => {
    const timer = window.setTimeout(() => { void loadDirectory().catch(err => setError(err instanceof Error ? err.message : 'Search failed.')) }, 250)
    return () => window.clearTimeout(timer)
  }, [loadDirectory])

  const changeTab = (tab: Tab) => setParams(tab === 'directory' ? {} : { tab })
  const runMutation = async (operation: () => Promise<unknown>, message: string) => {
    if (savingRef.current) return
    savingRef.current = true
    setSaving(true)
    setError('')
    try {
      await operation()
      setDialog(null)
      await refresh()
      toast.success(message)
    } catch (requestError: any) {
      const messageText =
        requestError instanceof Error
          ? requestError.message
          : typeof requestError?.message === 'string'
          ? requestError.message
          : typeof requestError?.error === 'string'
          ? requestError.error
          : 'The request could not be completed.'
      setError(messageText)
      toast.error(messageText)
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const permanentCount = useMemo(() => {
    const source = allKarigars.length > 0 ? allKarigars : karigars
    return source.filter(item => item.artisanType === 'PERMANENT_EMPLOYEE').length
  }, [allKarigars, karigars])

  const contractWorkerCount = useMemo(() => {
    const source = allKarigars.length > 0 ? allKarigars : karigars
    return source.filter(item => item.artisanType === 'CONTRACT_WORKER').length
  }, [allKarigars, karigars])

  const externalArtisanCount = useMemo(() => {
    const source = allKarigars.length > 0 ? allKarigars : karigars
    return source.filter(item => item.artisanType === 'EXTERNAL_ARTISAN').length
  }, [allKarigars, karigars])

  const allCount = useMemo(() => {
    return allKarigars.length > 0 ? allKarigars.length : karigars.length
  }, [allKarigars, karigars])

  const displayedKarigars = useMemo(() => {
    if (!search.trim()) return karigars
    const q = search.trim().toLowerCase()
    return karigars.filter(item => {
      const matchName = item.name && item.name.toLowerCase().includes(q)
      const matchCode = item.code && item.code.toLowerCase().includes(q)
      const matchEmpId = item.employeeId && item.employeeId.toLowerCase().includes(q)
      const matchPhone = (item.phone && item.phone.toLowerCase().includes(q)) || (item.mobile && item.mobile.toLowerCase().includes(q))
      const matchSpec = (item.specialization && item.specialization.toLowerCase().includes(q)) || (item.category && item.category.toLowerCase().includes(q))
      const matchWorkshop = (item.workshopName && item.workshopName.toLowerCase().includes(q)) || (item.manufacturingAssignment && item.manufacturingAssignment.toLowerCase().includes(q))
      return Boolean(matchName || matchCode || matchEmpId || matchPhone || matchSpec || matchWorkshop)
    })
  }, [karigars, search])

  const totalLabour = karigars.reduce((sum, item) => sum + number(item.labourOwed), 0)
  const totalMaterial = karigars.reduce((sum, item) => sum + number(item.materialBalance), 0)
  const activeCount = karigars.filter(item => item.status === 'ACTIVE').length

  const availableIssues = (() => {
    const reconciledIssueIds = new Set(wastageRecords.map(record => record.issueMovement.id))
    const accountedByIssue = new Map<string, { quantity: number; grossWeight: number }>()
    for (const movement of ledger) {
      const issueId = movement.issueMovement?.id
      if (!issueId || (movement.movementType !== 'RETURN' && movement.movementType !== 'LOSS')) continue
      const accounted = accountedByIssue.get(issueId) ?? { quantity: 0, grossWeight: 0 }
      accounted.quantity += number(movement.quantity)
      accounted.grossWeight += number(movement.grossWeight)
      accountedByIssue.set(issueId, accounted)
    }
    return ledger.filter(issue => {
      if (issue.movementType !== 'ISSUE' || reconciledIssueIds.has(issue.id)) return false
      const accounted = accountedByIssue.get(issue.id) ?? { quantity: 0, grossWeight: 0 }
      return number(issue.quantity) > accounted.quantity || number(issue.grossWeight) > accounted.grossWeight
    })
  })()

  const wastageJobCards = useMemo(() => {
    const options = new Map<string, string>()
    for (const record of wastageRecords) {
      const job = record.jobCard ?? record.issueMovement.jobCard
      if (job) options.set(job.id, job.jobCardNumber)
    }
    return Array.from(options, ([id, label]) => ({ id, label }))
  }, [wastageRecords])
  const wastageOrders = useMemo(() => {
    const options = new Map<string, string>()
    for (const record of wastageRecords) {
      const order = record.manufacturingOrder ?? record.issueMovement.manufacturingOrder
      if (order) options.set(order.id, order.orderNumber)
    }
    return Array.from(options, ([id, label]) => ({ id, label }))
  }, [wastageRecords])

  const approvedOutputs = useMemo(() =>
    (lookups?.jobCards ?? []).flatMap(job => (job.productionOutputs ?? [])
      .filter(output => output.qcStatus === 'APPROVED')
      .map(output => ({ ...output, jobCard: job }))),
  [lookups])

  const filteredWastageRecords = useMemo(() => wastageRecords.filter(record =>
    (!wastageStatusFilter || record.approvalStatus === wastageStatusFilter) &&
    (!wastageKarigarFilter || record.karigar.id === wastageKarigarFilter) &&
    (!wastageMaterialFilter || record.issueMovement.product.metalType === wastageMaterialFilter) &&
    (!wastageFrom || record.createdAt.slice(0, 10) >= wastageFrom) &&
    (!wastageTo || record.createdAt.slice(0, 10) <= wastageTo) &&
    (!wastageJobCardFilter || (record.jobCard?.id ?? record.issueMovement.jobCard?.id) === wastageJobCardFilter) &&
    (!wastageOrderFilter || (record.manufacturingOrder?.id ?? record.issueMovement.manufacturingOrder?.id) === wastageOrderFilter),
  ), [wastageRecords, wastageStatusFilter, wastageKarigarFilter, wastageMaterialFilter, wastageFrom, wastageTo, wastageJobCardFilter, wastageOrderFilter])

  const filteredLimits = useMemo(() => {
    const query = limitSearch.trim().toLocaleLowerCase()
    return limits.filter(limit => {
      const status = limit.status ?? (limit.isActive ? 'ACTIVE' : 'INACTIVE')
      const searchable = [limit.karigar?.name, limit.workerType, limit.materialType, limit.purity, limit.workType, limit.remarks]
        .filter(Boolean).join(' ').toLocaleLowerCase()
      return (!limitStatusFilter || status === limitStatusFilter) && (!query || searchable.includes(query))
    })
  }, [limits, limitSearch, limitStatusFilter])

  const exportLedger = () => {
    const rows = [
      ['Date', 'Reference', 'Artisan', 'Artisan Type', 'Movement', 'Product', 'Purity', 'Quantity', 'Unit', 'Gross weight', 'Fine weight', 'Valuation'],
      ...ledger.filter(row => !filterMaterial || row.product.metalType === filterMaterial || row.product.productType === filterMaterial)
        .map(row => [row.createdAt, row.transactionNumber, row.karigar.name, row.karigar.artisanType, row.movementType, row.product.name,
          row.product.purity ?? '', row.quantity, row.unit, row.grossWeight, row.fineWeight, row.totalCost]),
    ]
    const csv = rows.map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `artisan-ledger-${toIsoDate()}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  const filteredRepairs = useMemo(() => {
    return repairs.filter(r => {
      if (repairStatusFilter && r.status !== repairStatusFilter) return false
      if (repairArtisanFilter && r.assignedKarigarId !== repairArtisanFilter) return false
      if (repairSearch) {
        const q = repairSearch.trim().toLowerCase()
        const matches =
          r.repairNo.toLowerCase().includes(q) ||
          r.customer.toLowerCase().includes(q) ||
          (r.phone && r.phone.includes(q)) ||
          r.item.toLowerCase().includes(q) ||
          r.problem.toLowerCase().includes(q) ||
          (r.assignedTo && r.assignedTo.toLowerCase().includes(q))
        if (!matches) return false
      }
      return true
    })
  }, [repairs, repairSearch, repairStatusFilter, repairArtisanFilter])

  const handleStartRepair = async (repairId: string) => {
    await runMutation(() => repairApi.startRepair(repairId), 'Repair work started by artisan.')
  }

  const handleAssignRepair = async () => {
    if (!selectedRepair || !assignKarigarId) {
      toast.error('Please select an active artisan.')
      return
    }
    await runMutation(
      () => repairApi.assignArtisan(selectedRepair.id, assignKarigarId, assignNotes),
      `Assigned repair ${selectedRepair.repairNo} to artisan.`
    )
  }

  const handleQcDecision = async (passed: boolean) => {
    if (!selectedRepair) return
    const wtNum = parseFloat(qcDeliveredWeight)
    if (passed && (!wtNum || wtNum <= 0)) {
      toast.error('Please enter a valid returned weight in grams for QC approval.')
      return
    }
    await runMutation(
      () => repairApi.submitQc(selectedRepair.id, {
        passed,
        deliveredWeight: passed ? wtNum : undefined,
        notes: qcNotes,
      }),
      passed ? 'Repair passed QC and marked Ready for Delivery.' : 'QC failed. Repair returned to artisan for rework.'
    )
  }

  return (
    <div className="karigar-page">
      <header style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>Karigar & Artisan Management</h1>
          <p style={{ fontSize: 13, color: 'var(--color-muted-foreground)', margin: '4px 0 0' }}>
            Manage permanent employees, contract workers, and external artisans assigned to jewellery manufacturing.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {activeTab === 'ledger' && <>
            <button className="btn btn-secondary btn-sm" onClick={() => setDialog('issue')}><Truck size={14} /> Issue material</button>
            <button className="btn btn-secondary btn-sm" onClick={() => setDialog('return')}><Package size={14} /> Record return</button>
            <button className="btn btn-secondary btn-sm" onClick={exportLedger}><Download size={14} /> Export</button>
            <button className="btn btn-secondary btn-sm" onClick={() => window.print()}><Printer size={14} /> Print</button>
          </>}
          {activeTab === 'directory' && <>
            <button className="btn btn-primary btn-sm" onClick={() => { setEditing(null); setDialog('contract_worker') }}>
              <Plus size={14} /> Add Contract Worker
            </button>
            <button className="btn btn-secondary btn-sm" onClick={() => { setEditing(null); setDialog('external_artisan') }}>
              <Plus size={14} /> Add External Artisan
            </button>
          </>}
          {activeTab === 'settlements' && <button className="btn btn-primary btn-sm" onClick={() => setDialog('settlement')}><Plus size={14} /> Create settlement</button>}
          {activeTab === 'wastage' && <>
            <button className="btn btn-secondary btn-sm" onClick={() => setDialog('wastage')}><Plus size={14} /> Record wastage</button>
            <button className="btn btn-primary btn-sm" onClick={() => { setEditingLimit(null); setDialog('limit') }}><Plus size={14} /> Add limit</button>
          </>}
          {activeTab === 'repairs' && <>
            <button className="btn btn-secondary btn-sm" onClick={() => refresh('repairs')}><RefreshCw size={14} /> Refresh Queue</button>
            <button className="btn btn-secondary btn-sm" onClick={() => window.print()}><Printer size={14} /> Print</button>
          </>}
        </div>
      </header>

      <nav aria-label="Karigar sections" role="tablist" className="karigar-tablist">
        {tabItems.map(tab => (
          <button
            key={tab.id}
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-current={activeTab === tab.id ? 'page' : undefined}
            className="karigar-tab-btn"
            onClick={() => changeTab(tab.id)}
          >
            {tab.icon}{tab.label}
          </button>
        ))}
      </nav>

      {error && <div role="alert" style={{ padding: 12, border: '1px solid hsl(var(--destructive))', color: 'hsl(var(--destructive))', borderRadius: 6 }}>{error}</div>}

      {(activeTab === 'directory' || activeTab === 'ledger' || activeTab === 'settlements') && (
        <section className="karigar-kpi-grid">
          <SummaryCard label="Permanent Employees" value={permanentCount} />
          <SummaryCard label="Contract Workers" value={contractWorkerCount} />
          <SummaryCard label="External Artisans" value={externalArtisanCount} />
          <SummaryCard label="Active Status" value={activeCount} />
          <SummaryCard label="Material in Custody" value={weight(totalMaterial)} />
          <SummaryCard label="Outstanding Labour" value={money(totalLabour)} />
        </section>
      )}

      {loading ? <div role="status" style={{ ...card, padding: 28, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>Loading artisan records…</div> : null}

      {!loading && activeTab === 'directory' && (
        <section style={{ ...card }}>
          {/* Sub-tab Pill Toggles */}
          <div className="karigar-toolbar" style={{ justifyContent: 'space-between' }}>
            <div className="karigar-subtabs" role="group" aria-label="Filter artisans by worker classification">
              <button
                type="button"
                className="karigar-subtab-pill"
                data-active={!artisanTypeFilter ? 'true' : 'false'}
                onClick={() => setArtisanTypeFilter('')}
              >
                All Artisans ({allCount})
              </button>
              <button
                type="button"
                className="karigar-subtab-pill"
                data-active={artisanTypeFilter === 'PERMANENT_EMPLOYEE' ? 'true' : 'false'}
                onClick={() => setArtisanTypeFilter('PERMANENT_EMPLOYEE')}
              >
                Permanent Employees ({permanentCount})
              </button>
              <button
                type="button"
                className="karigar-subtab-pill"
                data-active={artisanTypeFilter === 'CONTRACT_WORKER' ? 'true' : 'false'}
                onClick={() => setArtisanTypeFilter('CONTRACT_WORKER')}
              >
                Contract Workers ({contractWorkerCount})
              </button>
              <button
                type="button"
                className="karigar-subtab-pill"
                data-active={artisanTypeFilter === 'EXTERNAL_ARTISAN' ? 'true' : 'false'}
                onClick={() => setArtisanTypeFilter('EXTERNAL_ARTISAN')}
              >
                External Artisans ({externalArtisanCount})
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              <Info size={14} /> Click any artisan row to open full manufacturing, repair, ledger, and settlement history.
            </div>
          </div>

          {/* Search & Filters */}
          <div className="karigar-toolbar">
            <label style={{ position: 'relative', flex: '1 1 280px' }}>
              <Search size={14} style={{ position: 'absolute', top: 10, left: 10, color: 'var(--color-muted-foreground)' }} />
              <input
                aria-label="Search Artisans"
                style={{ ...input, paddingLeft: 32, paddingRight: search ? 30 : 10 }}
                placeholder="Search name, employee ID, worker code, phone, specialization, or workshop"
                value={search}
                onChange={event => setSearch(event.target.value)}
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearch('')}
                  style={{ position: 'absolute', top: 8, right: 8, border: 0, background: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer', padding: 2 }}
                >
                  <X size={14} />
                </button>
              )}
            </label>
            <select aria-label="Filter by type" style={{ ...input, width: 'auto', minWidth: 170 }} value={artisanTypeFilter} onChange={event => setArtisanTypeFilter(event.target.value as '' | ArtisanType)}>
              <option value="">All Categories</option>
              <option value="PERMANENT_EMPLOYEE">Permanent Employee</option>
              <option value="CONTRACT_WORKER">Contract Worker</option>
              <option value="EXTERNAL_ARTISAN">External Artisan</option>
            </select>
            <select aria-label="Filter by status" style={{ ...input, width: 'auto', minWidth: 140 }} value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
              <option value="">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="CONTRACT_EXPIRED">Contract Expired</option>
              <option value="BLOCKED">Blocked</option>
            </select>
          </div>

          <TableWrap scrollbarLabel="Karigar directory table horizontal scrollbar">
            {artisanTypeFilter === 'PERMANENT_EMPLOYEE' ? (
              <table className="karigar-table" style={{ width: 'max-content', minWidth: 1180, borderCollapse: 'separate', borderSpacing: 0 }}>
                <thead>
                  <tr>
                    {['Employee ID', 'Employee Name', 'Phone', 'Specialization', 'Manufacturing Assignment', 'Active Job Cards', 'Material Custody', 'Labour/Payroll Reference', 'Status', 'Actions'].map(label => (
                      <th style={th} key={label}>{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {displayedKarigars.map(item => (
                    <tr
                      key={item.id}
                      className="hoverable"
                      style={{ cursor: 'pointer' }}
                      onClick={e => {
                        if ((e.target as HTMLElement).closest('button, a, input, select')) return
                        navigate(`/karigars/${item.id}`)
                      }}
                    >
                      <td style={td}>
                        <button onClick={() => navigate(`/karigars/${item.id}`)} style={{ border: 0, padding: 0, background: 'none', color: 'hsl(var(--primary))', cursor: 'pointer', textAlign: 'left', fontWeight: 600 }}>
                          {item.code || item.employeeId}
                        </button>
                      </td>
                      <td style={td}>
                        <button onClick={() => navigate(`/karigars/${item.id}`)} style={{ border: 0, padding: 0, background: 'none', color: 'var(--color-foreground)', cursor: 'pointer', textAlign: 'left' }}>
                          <strong>{item.name}</strong>
                          {item.workshopName && <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{item.workshopName}</div>}
                        </button>
                      </td>
                      <td style={td}>{item.phone}</td>
                      <td style={td}>
                        <span style={{ display: 'inline-flex', padding: '2px 8px', borderRadius: 4, fontSize: 11, fontWeight: 600, background: 'hsl(var(--muted))' }}>
                          {item.specialization || 'Jewellery Artisan'}
                        </span>
                      </td>
                      <td style={td}>
                        <div style={{ fontSize: 12.5, fontWeight: 500 }}>{item.manufacturingAssignment || item.workshopName || 'Jewellery Bench'}</div>
                      </td>
                      <td style={td}>
                        <span style={{ fontWeight: 700, color: item.activeJobs > 0 ? '#38bdf8' : 'var(--color-muted-foreground)' }}>
                          {item.activeJobs}
                        </span>
                      </td>
                      <td style={td}>{weight(item.materialBalance)}</td>
                      <td style={td}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', borderRadius: 4, fontSize: 11, fontWeight: 600, background: 'rgba(16, 185, 129, 0.12)', color: '#34d399', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                          {item.payrollReference || 'HR Payroll'}
                        </span>
                      </td>
                      <td style={td}><StatusBadge status={item.status} /></td>
                      <td style={td}>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="btn btn-secondary btn-sm" onClick={() => { setEditing(item); setDialog('edit_karigar') }}>
                            Edit
                          </button>
                          <button className="btn btn-secondary btn-sm" onClick={() => {
                            const newStatus: KarigarStatus = item.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
                            if (window.confirm(`${newStatus === 'ACTIVE' ? 'Activate' : 'Deactivate'} ${item.name}?`)) {
                              void runMutation(() => karigarApi.setStatus(item.id, newStatus), `Artisan ${newStatus.toLowerCase()}.`)
                            }
                          }}>
                            {item.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!displayedKarigars.length && (
                    <tr>
                      <td style={{ ...td, textAlign: 'center', padding: 32 }} colSpan={10}>
                        <div style={{ color: 'var(--color-muted-foreground)', marginBottom: 8 }}>
                          {search ? `No permanent employees match "${search}".` : 'No permanent employees are currently assigned to manufacturing. Permanent staff are hired and designated exclusively via Employee HR.'}
                        </div>
                        {search && (
                          <button className="btn btn-secondary btn-sm" onClick={() => setSearch('')}>Clear Search</button>
                        )}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            ) : (
              <table className="karigar-table" style={{ width: 'max-content', minWidth: 1180, borderCollapse: 'separate', borderSpacing: 0 }}>
                <thead>
                  <tr>
                    {['Category', 'Code / Name', 'Phone', 'Specialization', 'Labour / Payroll', 'Active work', 'Material custody', 'Outstanding', 'Status', 'Actions'].map(label => (
                      <th style={th} key={label}>{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {displayedKarigars.map(item => (
                    <tr
                      key={item.id}
                      className="hoverable"
                      style={{ cursor: 'pointer' }}
                      onClick={e => {
                        if ((e.target as HTMLElement).closest('button, a, input, select')) return
                        navigate(`/karigars/${item.id}`)
                      }}
                    >
                      <td style={td}>
                        <ArtisanTypeBadge type={item.artisanType} />
                      </td>
                      <td style={td}>
                        <button onClick={() => navigate(`/karigars/${item.id}`)} style={{ border: 0, padding: 0, background: 'none', color: 'hsl(var(--primary))', cursor: 'pointer', textAlign: 'left' }}>
                          <strong>{item.name}</strong>
                          {item.workshopName && <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Workshop: {item.workshopName}</div>}
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{item.code || item.employeeId}</div>
                        </button>
                      </td>
                      <td style={td}>{item.phone}</td>
                      <td style={td}>{item.specialization}</td>
                      <td style={td}>
                        {item.artisanType === 'PERMANENT_EMPLOYEE' ? (
                          <span style={{ display: 'inline-flex', padding: '2px 8px', borderRadius: 4, fontSize: 11, fontWeight: 600, background: 'rgba(16, 185, 129, 0.12)', color: '#34d399', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                            {item.payrollReference || 'HR Payroll'}
                          </span>
                        ) : (
                          <div>
                            <div style={{ fontSize: 12 }}>{item.paymentType?.replaceAll('_', ' ') || item.labourRateType.replaceAll('_', ' ')}</div>
                            {item.contractEndDate && (
                              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                                Expires: {new Date(item.contractEndDate).toLocaleDateString()}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td style={td}>{item.activeJobs}</td>
                      <td style={td}>{weight(item.materialBalance)}</td>
                      <td style={td}>
                        {item.artisanType === 'PERMANENT_EMPLOYEE' ? (
                          <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>HR Payroll</span>
                        ) : money(item.labourOwed)}
                      </td>
                      <td style={td}><StatusBadge status={item.status} /></td>
                      <td style={td}>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="btn btn-secondary btn-sm" onClick={() => { setEditing(item); setDialog('edit_karigar') }}>Edit</button>
                          <button className="btn btn-secondary btn-sm" onClick={() => {
                            const newStatus: KarigarStatus = item.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
                            if (window.confirm(`${newStatus === 'ACTIVE' ? 'Activate' : 'Deactivate'} ${item.name}?`)) {
                              void runMutation(() => karigarApi.setStatus(item.id, newStatus), `Artisan ${newStatus.toLowerCase()}.`)
                            }
                          }}>
                            {item.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!displayedKarigars.length && (
                    <tr>
                      <td style={{ ...td, textAlign: 'center', padding: 28 }} colSpan={10}>
                        <div style={{ color: 'var(--color-muted-foreground)', marginBottom: 8 }}>
                          No artisans match the current filters or search query.
                        </div>
                        {search && (
                          <button className="btn btn-secondary btn-sm" onClick={() => setSearch('')}>
                            Clear Search
                          </button>
                        )}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </TableWrap>
        </section>
      )}

      {!loading && activeTab === 'ledger' && (
        <section style={{ ...card }}>
          <div style={{ display: 'flex', gap: 8, padding: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ position: 'relative', flex: '1 1 240px' }}>
              <Search size={14} style={{ position: 'absolute', top: 10, left: 10, color: 'var(--color-muted-foreground)' }} />
              <input aria-label="Search material ledger" style={{ ...input, paddingLeft: 32 }} placeholder="Search reference, Artisan, or product" value={ledgerSearch} onChange={event => setLedgerSearch(event.target.value)} />
            </label>
            <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Filter material:</span>
            <select style={{ ...input, width: 'auto' }} value={filterMaterial} onChange={event => setFilterMaterial(event.target.value)}>
              <option value="">All materials</option><option value="GOLD">Gold</option><option value="SILVER">Silver</option>
              <option value="PLATINUM">Platinum</option><option value="DIAMOND">Diamond</option><option value="GEMSTONE">Gemstone</option>
            </select>
          </div>
          <TableWrap scrollbarLabel="Issued metal and stone ledger horizontal scrollbar">
            <table className="karigar-table" style={{ width: 'max-content', minWidth: 1260, borderCollapse: 'separate', borderSpacing: 0 }}>
              <thead><tr>{['Date', 'Reference / Order', 'Job Card', 'Artisan', 'Type', 'Movement', 'Material', 'Purity', 'Qty / gross', 'Fine weight', 'Warehouse', 'Value'].map(label => <th style={th} key={label}>{label}</th>)}</tr></thead>
              <tbody>{ledger.filter(row => !filterMaterial || row.product?.metalType === filterMaterial || row.product?.productType === filterMaterial)
                .map(row => <tr key={row.id}>
                  <td style={td}>{new Date(row.createdAt).toLocaleDateString()}</td>
                  <td style={td}>
                    <div style={{ fontWeight: 600 }}>{row.manufacturingOrder?.orderNumber || row.reference || row.transactionNumber}</div>
                    {row.manufacturingOrder?.orderNumber && <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{row.transactionNumber}</div>}
                  </td>
                  <td style={td}>
                    {row.jobCard?.jobCardNumber ? (
                      <div>
                        <span style={{ fontWeight: 600 }}>{row.jobCard.jobCardNumber}</span>
                        {row.jobCard.operation && <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{row.jobCard.operation}</div>}
                      </div>
                    ) : (row.jobCardId ? `JC-${row.jobCardId.slice(-6).toUpperCase()}` : '—')}
                  </td>
                  <td style={td}>{row.karigar?.name}</td>
                  <td style={td}><ArtisanTypeBadge type={row.karigar?.artisanType} /></td>
                  <td style={td}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600, color: row.movementType === 'ISSUE' ? '#f59e0b' : '#22c55e' }}>
                      {row.movementType === 'ISSUE' ? <ArrowDownRight size={14} /> : <ArrowUpRight size={14} />} {row.movementType}
                    </span>
                  </td>
                  <td style={td}>{row.product?.name || (row.movementType === 'ISSUE' ? 'Gold' : 'Scrap / Return')}</td>
                  <td style={td}>{row.product?.purity || row.inventoryItem?.purity || '—'}</td>
                  <td style={td}>{number(row.quantity)} {row.unit} / {weight(row.grossWeight)}</td>
                  <td style={td}>{weight(row.fineWeight)}</td>
                  <td style={td}>{row.warehouse?.name ?? '—'}</td>
                  <td style={td}>{money(row.totalCost)}</td>
                </tr>)}
                {!ledger.length && <tr><td style={{ ...td, textAlign: 'center', padding: 28 }} colSpan={12}>No material transactions recorded.</td></tr>}
              </tbody>
            </table>
          </TableWrap>
        </section>
      )}

      {!loading && activeTab === 'settlements' && (
        <section style={card}>
          <div style={{ display: 'flex', gap: 10, padding: 12, flexWrap: 'wrap', alignItems: 'flex-end', borderBottom: '1px solid var(--color-border)' }}>
            <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>Worker Category
              <select aria-label="Filter settlements by category" style={{ ...input, width: 'auto' }} value={settlementCategoryFilter} onChange={event => setSettlementCategoryFilter(event.target.value)}>
                <option value="">All Categories</option>
                <option value="EXTERNAL_ARTISAN">External Artisans (Job Cards)</option>
                <option value="CONTRACT_WORKER">Contract Workers (Contracts)</option>
              </select>
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>Artisan / Worker
              <select aria-label="Filter settlements by Artisan" style={input} value={settlementKarigarId} onChange={event => setSettlementKarigarId(event.target.value)}>
                <option value="">All Artisans & Workers</option>{karigars.map(item => <option key={item.id} value={item.id}>{item.name} ({item.artisanType === 'EXTERNAL_ARTISAN' ? 'External' : 'Contract'})</option>)}
              </select>
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>From
              <input aria-label="Settlement date from" type="date" style={input} value={settlementFrom} onChange={event => setSettlementFrom(event.target.value)} />
            </label>
            <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>To
              <input aria-label="Settlement date to" type="date" style={input} value={settlementTo} onChange={event => setSettlementTo(event.target.value)} />
            </label>
            {(settlementKarigarId || settlementCategoryFilter || settlementFrom || settlementTo) && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setSettlementKarigarId('')
                  setSettlementCategoryFilter('')
                  setSettlementFrom('')
                  setSettlementTo('')
                }}
                style={{ height: 34, marginBottom: 1 }}
              >
                Reset Filters
              </button>
            )}
          </div>
          <TableWrap scrollbarLabel="Artisan settlement table horizontal scrollbar">
            <table className="karigar-table" style={{ width: 'max-content', minWidth: 1180, borderCollapse: 'separate', borderSpacing: 0 }}>
            <thead><tr>{['Date', 'Settlement #', 'Artisan / Worker', 'Category', 'Gross / Earned', 'Making Charges', 'Deductions', 'Net Payable', 'Paid', 'Balance', 'Status', 'Actions'].map(label => <th style={th} key={label}>{label}</th>)}</tr></thead>
            <tbody>{settlements.map(settlement => {
              const paid = settlement.payments.reduce((sum, payment) => sum + number(payment.amount), 0)
              const totalDeductions = number(settlement.advanceDeduction) + number(settlement.recoveryDeduction) + number(settlement.qualityDeduction ?? 0) + number(settlement.wastageDeduction ?? 0)
              const balance = Math.max(0, number(settlement.netPayable) - paid)
              return <tr key={settlement.id}><td style={td}>{new Date(settlement.settlementDate).toLocaleDateString()}</td><td style={td}><strong>{settlement.settlementNumber}</strong></td>
                <td style={td}>{settlement.karigar.name}</td>
                <td style={td}><ArtisanTypeBadge type={settlement.settlementCategory ?? settlement.karigar.artisanType} /></td>
                <td style={td}>{money(settlement.grossAmount)}</td>
                <td style={td}>{money(settlement.makingCharges ?? 0)}</td>
                <td style={td}>{money(totalDeductions)}</td><td style={td}><strong>{money(settlement.netPayable)}</strong></td>
                <td style={td}>{money(paid)}</td>
                <td style={{ ...td, color: balance > 0 ? 'hsl(var(--destructive))' : 'inherit', fontWeight: balance > 0 ? 600 : 400 }}>{money(balance)}</td>
                <td style={td}><StatusBadge status={settlement.status} /></td>
                <td style={td}><div style={{ display: 'flex', gap: 5 }}>
                  <button className="btn btn-secondary btn-sm" onClick={() => printSettlement(settlement)}>Print statement</button>
                  <button className="btn btn-primary btn-sm" disabled={balance <= 0} onClick={() => { setSelectedSettlement(settlement); setDialog('payment') }}>Record payment</button>
                </div></td></tr>
            })}{!settlements.length && <tr><td style={{ ...td, textAlign: 'center', padding: 28 }} colSpan={12}>No artisan settlements recorded.</td></tr>}</tbody>
          </table></TableWrap>
        </section>
      )}

      {!loading && activeTab === 'wastage' && (
        <div className="karigar-subpage-grid">
          <section className="karigar-kpi-grid">
            <SummaryCard label="Custody (Fine g)" value={weight(wastageDashboard?.materialInCustodyFineWeight ?? 0)} />
            <SummaryCard label="Actual Wastage (g)" value={weight(wastageDashboard?.actualWastageFineWeight ?? 0)} />
            <SummaryCard label="Allowed Wastage (g)" value={weight(wastageDashboard?.allowedWastageFineWeight ?? 0)} />
            <SummaryCard label="Excess Wastage (g)" value={weight(wastageDashboard?.excessWastageFineWeight ?? 0)} />
            <SummaryCard label="Pending Reviews" value={wastageDashboard?.pendingReviews ?? 0} />
            <SummaryCard label="Recovery Due (g)" value={weight(wastageDashboard?.recoveryOutstandingFineWeight ?? 0)} />
          </section>
          <section style={card}>
            <div className="karigar-toolbar" style={{ justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>Loss & Wastage Limits</div>
                <div style={{ marginTop: 2, fontSize: 12, color: 'var(--color-muted-foreground)' }}>More specific active rules take priority over general rules.</div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', flex: '1 1 420px', justifyContent: 'flex-end' }}>
                <input
                  aria-label="Search wastage limits"
                  placeholder="Search artisan, material, purity, or work type"
                  style={{ ...input, flex: '1 1 290px', minWidth: 270 }}
                  value={limitSearch}
                  onChange={event => setLimitSearch(event.target.value)}
                />
                <select aria-label="Filter limits by status" style={{ ...input, width: 'auto', minWidth: 185 }} value={limitStatusFilter} onChange={event => setLimitStatusFilter(event.target.value)}>
                  <option value="ACTIVE">Active / scheduled limits</option><option value="INACTIVE">Inactive limits</option><option value="">All limits</option>
                </select>
                {(limitSearch || limitStatusFilter !== 'ACTIVE') && <button className="btn btn-secondary btn-sm" onClick={() => { setLimitSearch(''); setLimitStatusFilter('ACTIVE') }}>Clear filters</button>}
              </div>
            </div>
            <TableWrap scrollbarLabel="Loss and wastage limits horizontal scrollbar">
            <table className="karigar-table" style={{ width: 'max-content', minWidth: 1140, borderCollapse: 'separate', borderSpacing: 0 }}><thead><tr>{['Artisan', 'Worker type', 'Material', 'Purity', 'Work type', 'Allowed loss', 'Effective date', 'Status', 'Remarks', 'Actions'].map(label => <th style={th} key={label}>{label}</th>)}</tr></thead>
              <tbody>{filteredLimits.map(limit => <tr key={limit.id}><td style={{ ...td, fontWeight: 600 }}>{limit.karigar?.name ?? 'All Artisans'}</td>
                <td style={td}>{limit.workerType ? <ArtisanTypeBadge type={limit.workerType} /> : 'All types'}</td>
                <td style={td}>{limit.materialType ?? 'All'}</td><td style={td}>{limit.purity ?? 'All'}</td><td style={td}>{limit.workType ?? 'All'}</td>
                <td style={td}>{number(limit.allowedPercent)}%{limit.allowedWeight != null ? ` / ${weight(limit.allowedWeight)}` : ''} fine</td>
                <td style={td}>{new Date(limit.effectiveDate).toLocaleDateString()}</td>
                <td style={td}><StatusBadge status={limit.status === 'ACTIVE' && limit.effectiveDate.slice(0, 10) > toIsoDate() ? 'SCHEDULED' : (limit.status ?? 'ACTIVE')} /></td>
                <td style={{ ...td, maxWidth: 200 }}>{limit.remarks ?? '—'}</td>
                <td style={td}><button className="btn btn-secondary btn-sm" onClick={() => { setEditingLimit(limit); setDialog('limit') }}>Edit</button></td></tr>)}
                {!filteredLimits.length && <tr><td style={{ ...td, textAlign: 'center', padding: 20 }} colSpan={10}>{limits.length ? 'No limits match these filters.' : 'No wastage limits configured.'}</td></tr>}</tbody>
            </table></TableWrap>
          </section>
          <section style={card}>
            <div className="karigar-toolbar" style={{ justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>Wastage & Fine-Weight Reconciliation Records</div>
                <div style={{ marginTop: 2, fontSize: 12, color: 'var(--color-muted-foreground)' }}>Review recorded material loss against configured allowances and post approved recovery.</div>
              </div>
              {(wastageFrom || wastageTo || wastageStatusFilter || wastageMaterialFilter || wastageKarigarFilter || wastageJobCardFilter || wastageOrderFilter) && (
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setWastageFrom('')
                    setWastageTo('')
                    setWastageStatusFilter('')
                    setWastageMaterialFilter('')
                    setWastageKarigarFilter('')
                    setWastageJobCardFilter('')
                    setWastageOrderFilter('')
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>
            <div className="karigar-toolbar" style={{ alignItems: 'flex-end' }}>
              <label style={{ display: 'grid', gap: 4, fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>From
                <input aria-label="Wastage date from" type="date" style={{ ...input, width: 145 }} value={wastageFrom} onChange={event => setWastageFrom(event.target.value)} />
              </label>
              <label style={{ display: 'grid', gap: 4, fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>To
                <input aria-label="Wastage date to" type="date" style={{ ...input, width: 145 }} value={wastageTo} onChange={event => setWastageTo(event.target.value)} />
              </label>
              <select aria-label="Filter wastage by status" style={{ ...input, width: 'auto', minWidth: 140 }} value={wastageStatusFilter} onChange={event => setWastageStatusFilter(event.target.value)}>
                <option value="">All statuses</option>{['PENDING', 'APPROVED', 'REJECTED', 'RECOVERY_REQUIRED', 'RECOVERED'].map(status => <option key={status}>{status}</option>)}
              </select>
              <select aria-label="Filter wastage by material" style={{ ...input, width: 'auto', minWidth: 130 }} value={wastageMaterialFilter} onChange={event => setWastageMaterialFilter(event.target.value)}>
                <option value="">All materials</option>{['GOLD', 'SILVER', 'PLATINUM', 'DIAMOND', 'GEMSTONE'].map(material => <option key={material}>{material}</option>)}
              </select>
              <select aria-label="Filter wastage by Artisan" style={{ ...input, width: 'auto', minWidth: 145 }} value={wastageKarigarFilter} onChange={event => setWastageKarigarFilter(event.target.value)}>
                <option value="">All Artisans</option>{karigars.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
              <select aria-label="Filter wastage by job card" style={{ ...input, width: 'auto', minWidth: 135 }} value={wastageJobCardFilter} onChange={event => setWastageJobCardFilter(event.target.value)}>
                <option value="">All job cards</option>{wastageJobCards.map(job => <option key={job.id} value={job.id}>{job.label}</option>)}
              </select>
              <select aria-label="Filter wastage by production order" style={{ ...input, width: 'auto', minWidth: 165 }} value={wastageOrderFilter} onChange={event => setWastageOrderFilter(event.target.value)}>
                <option value="">All production orders</option>{wastageOrders.map(order => <option key={order.id} value={order.id}>{order.label}</option>)}
              </select>
            </div>
            <TableWrap scrollbarLabel="Wastage records horizontal scrollbar">
            <table className="karigar-table" style={{ width: 'max-content', minWidth: 1340, borderCollapse: 'separate', borderSpacing: 0 }}><thead><tr>{['Date', 'Artisan', 'Job card / order', 'Material / purity', 'Issued fine', 'Returned fine', 'Scrap fine', 'Actual loss fine', 'Allowed fine', 'Excess fine', 'Status', 'Loss reason', 'Review reason', 'Actions'].map(label => <th style={th} key={label}>{label}</th>)}</tr></thead>
              <tbody>{filteredWastageRecords.map(record => <tr key={record.id}><td style={td}>{new Date(record.createdAt).toLocaleDateString()}</td><td style={td}>{record.karigar.name}</td>
                <td style={td}>{record.jobCard?.jobCardNumber ?? record.issueMovement.jobCard?.jobCardNumber ?? '—'}<br /><small>{record.manufacturingOrder?.orderNumber ?? record.issueMovement.manufacturingOrder?.orderNumber ?? '—'}</small></td>
                <td style={td}>{record.issueMovement.product.name}<br /><small>{record.issueMovement.product.metalType ?? '—'} · {record.issueMovement.product.purity ?? '—'}</small></td>
                <td style={td}>{record.issueFineWeight == null ? '—' : weight(record.issueFineWeight)}</td>
                <td style={td}>{record.returnedFineWeight == null ? '—' : weight(record.returnedFineWeight)}</td>
                <td style={td}>{record.recoverableScrapFineWeight == null ? '—' : weight(record.recoverableScrapFineWeight)}</td>
                <td style={td}>{record.actualLossFineWeight == null ? '—' : weight(record.actualLossFineWeight)}</td>
                <td style={td}>{record.allowableLossFineWeight == null ? '—' : weight(record.allowableLossFineWeight)}</td>
                <td style={td}>{record.excessLossFineWeight == null ? '—' : weight(record.excessLossFineWeight)}</td><td style={td}><StatusBadge status={record.approvalStatus} /></td>
                <td style={{ ...td, maxWidth: 200 }} title={record.reason}>{record.reason}</td>
                <td style={{ ...td, maxWidth: 200 }} title={record.reviewReason ?? ''}>{record.reviewReason ?? '—'}</td>
                <td style={td}>{record.approvalStatus === 'PENDING' ? <div style={{ display: 'flex', gap: 5 }}>
                  <button className="btn btn-primary btn-sm" onClick={() => reviewLoss(record, 'APPROVED')}>Approve</button>
                  <button className="btn btn-secondary btn-sm" onClick={() => reviewLoss(record, 'REJECTED')}>Reject</button>
                </div> : record.approvalStatus === 'RECOVERY_REQUIRED' ? <button className="btn btn-primary btn-sm" onClick={() => { setRecoveryRecord(record); setDialog('recovery') }}>Record recovery</button> : '—'}</td></tr>)}
                {!filteredWastageRecords.length && <tr><td style={{ ...td, textAlign: 'center', padding: 20 }} colSpan={14}>No wastage records match these filters.</td></tr>}</tbody>
            </table></TableWrap>
          </section>
        </div>
      )}

      {!loading && activeTab === 'repairs' && (
        <div className="karigar-subpage-grid">
          {/* Summary Metrics */}
          <section className="karigar-kpi-grid">
            <SummaryCard
              label="Pending Assignment"
              value={repairs.filter(r => (r.status === 'APPROVED' || r.quoteStatus === 'APPROVED') && (!r.assignedKarigarId || r.status === 'APPROVED')).length}
            />
            <SummaryCard
              label="In Repair at Bench"
              value={repairs.filter(r => r.status === 'IN_REPAIR' || r.status === 'ASSIGNED').length}
            />
            <SummaryCard
              label="Under Quality Check"
              value={repairs.filter(r => r.status === 'QC').length}
            />
            <SummaryCard
              label="Ready for Delivery"
              value={repairs.filter(r => r.status === 'READY').length}
            />
          </section>

          {/* Filter & Search Bar */}
          <section style={card}>
            <div style={{ padding: 12, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', borderBottom: '1px solid var(--color-border)' }}>
              <label style={{ position: 'relative', flex: '1 1 240px' }}>
                <Search size={14} style={{ position: 'absolute', top: 10, left: 10, color: 'var(--color-muted-foreground)' }} />
                <input
                  aria-label="Search repair orders"
                  style={{ ...input, paddingLeft: 32 }}
                  placeholder="Search Repair #, customer, phone, item..."
                  value={repairSearch}
                  onChange={e => setRepairSearch(e.target.value)}
                />
              </label>

              <select
                aria-label="Filter repairs by status"
                style={{ ...input, width: 'auto' }}
                value={repairStatusFilter}
                onChange={e => setRepairStatusFilter(e.target.value)}
              >
                <option value="">All Statuses</option>
                <option value="APPROVED">Approved (Needs Assignment)</option>
                <option value="ASSIGNED">Assigned to Artisan</option>
                <option value="IN_REPAIR">In Repair Work</option>
                <option value="QC">Quality Check (QC)</option>
                <option value="READY">Ready for Delivery</option>
                <option value="DELIVERED">Delivered</option>
              </select>

              <select
                aria-label="Filter repairs by artisan"
                style={{ ...input, width: 'auto' }}
                value={repairArtisanFilter}
                onChange={e => setRepairArtisanFilter(e.target.value)}
              >
                <option value="">All Artisans</option>
                {allKarigars.filter(k => k.status === 'ACTIVE').map(k => (
                  <option key={k.id} value={k.id}>{k.name} ({k.code})</option>
                ))}
              </select>

              {(repairSearch || repairStatusFilter || repairArtisanFilter) && (
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setRepairSearch('')
                    setRepairStatusFilter('')
                    setRepairArtisanFilter('')
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>

            {/* Table */}
            <TableWrap scrollbarLabel="Repair work table horizontal scrollbar">
              <table className="karigar-table" style={{ width: 'max-content', minWidth: 1260, borderCollapse: 'separate', borderSpacing: 0, textAlign: 'left' }}>
                <thead>
                  <tr>
                    <th style={th}>Repair #</th>
                    <th style={th}>Customer & Contact</th>
                    <th style={th}>Jewellery Item</th>
                    <th style={th}>Custody (Wt / Purity)</th>
                    <th style={th}>Defect & Work</th>
                    <th style={th}>Quote / Balance</th>
                    <th style={th}>Assigned Artisan</th>
                    <th style={th}>Expected Date</th>
                    <th style={th}>Status</th>
                    <th style={th}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRepairs.map(rep => {
                    const balanceDue = Math.max(0, (rep.estimate || 0) - (rep.advancePaid || 0))
                    return (
                      <tr key={rep.id}>
                        <td style={td}>
                          <strong style={{ whiteSpace: 'nowrap' }}>{rep.repairNo}</strong>
                        </td>
                        <td style={td}>
                          <div>{rep.customer}</div>
                          {rep.phone && <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{rep.phone}</div>}
                        </td>
                        <td style={td}>
                          <div>{rep.item}</div>
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{rep.category} · {rep.metal}</div>
                        </td>
                        <td style={td}>
                          <div>{rep.purity}</div>
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{weight(rep.weight)}</div>
                        </td>
                        <td style={{ ...td, maxWidth: 220 }}>
                          <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={rep.problem}>
                            {rep.problem}
                          </div>
                          {rep.notes && <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{rep.notes}</div>}
                        </td>
                        <td style={td}>
                          <div>{money(rep.estimate)}</div>
                          <div style={{ fontSize: 11, color: balanceDue > 0 ? '#f87171' : '#34d399' }}>
                            {balanceDue > 0 ? `Due: ${money(balanceDue)}` : 'Fully Paid'}
                          </div>
                        </td>
                        <td style={td}>
                          {rep.assignedKarigar?.name || rep.assignedTo ? (
                            <div>
                              <div style={{ fontWeight: 600 }}>{rep.assignedKarigar?.name || rep.assignedTo}</div>
                              {rep.assignedKarigar?.specialization && (
                                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{rep.assignedKarigar.specialization}</div>
                              )}
                            </div>
                          ) : (
                            <span style={{ display: 'inline-flex', padding: '2px 8px', borderRadius: 4, fontSize: 11, fontWeight: 600, background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b', border: '1px solid rgba(245, 158, 11, 0.3)' }}>
                              Unassigned
                            </span>
                          )}
                        </td>
                        <td style={td}>
                          {rep.expectedDelivery ? new Date(rep.expectedDelivery).toLocaleDateString() : '—'}
                        </td>
                        <td style={td}>
                          <RepairStatusBadge status={rep.status} />
                        </td>
                        <td style={td}>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {(rep.status === 'APPROVED' || !rep.assignedKarigarId) && (
                              <button
                                className="btn btn-primary btn-sm"
                                onClick={() => {
                                  setSelectedRepair(rep)
                                  setAssignKarigarId(rep.assignedKarigarId || '')
                                  setAssignNotes('')
                                  setDialog('assign_repair')
                                }}
                              >
                                <UserCheck size={13} /> Assign
                              </button>
                            )}
                            {rep.status === 'ASSIGNED' && (
                              <>
                                <button
                                  className="btn btn-primary btn-sm"
                                  onClick={() => handleStartRepair(rep.id)}
                                >
                                  <Wrench size={13} /> Start Work
                                </button>
                                <button
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => {
                                    setSelectedRepair(rep)
                                    setAssignKarigarId(rep.assignedKarigarId || '')
                                    setAssignNotes('')
                                    setDialog('assign_repair')
                                  }}
                                >
                                  Reassign
                                </button>
                              </>
                            )}
                            {rep.status === 'IN_REPAIR' && (
                              <button
                                className="btn btn-primary btn-sm"
                                onClick={() => {
                                  setSelectedRepair(rep)
                                  setQcDeliveredWeight(rep.deliveredWeight ? String(rep.deliveredWeight) : String(rep.originalWeight ?? rep.weight))
                                  setQcNotes(rep.qcNotes || '')
                                  setDialog('qc_repair')
                                }}
                              >
                                <CheckCircle2 size={13} /> Submit QC
                              </button>
                            )}
                            {rep.status === 'QC' && (
                              <button
                                className="btn btn-primary btn-sm"
                                onClick={() => {
                                  setSelectedRepair(rep)
                                  setQcDeliveredWeight(rep.deliveredWeight ? String(rep.deliveredWeight) : String(rep.originalWeight ?? rep.weight))
                                  setQcNotes(rep.qcNotes || '')
                                  setDialog('qc_repair')
                                }}
                              >
                                <CheckCircle2 size={13} /> Review QC
                              </button>
                            )}
                            {rep.status === 'READY' && (
                              <span
                                data-testid="karigar-ready-badge"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 5,
                                  padding: '4px 9px',
                                  borderRadius: 4,
                                  fontSize: 11.5,
                                  fontWeight: 600,
                                  background: 'rgba(16, 185, 129, 0.1)',
                                  color: '#10b981',
                                  border: '1px solid rgba(16, 185, 129, 0.25)',
                                }}
                                title="Marked Ready for Delivery. Customer handover and balance payment settlement is handled at the counter by Manager / Salesperson."
                              >
                                <CheckCircle2 size={12} /> Ready for Delivery
                              </span>
                            )}
                            {rep.status === 'DELIVERED' && (
                              <span style={{ fontSize: 11, color: '#34d399', fontWeight: 600 }}>Delivered</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                  {!filteredRepairs.length && (
                    <tr>
                      <td style={{ ...td, textAlign: 'center', padding: 28 }} colSpan={10}>
                        <div style={{ color: 'var(--color-muted-foreground)', marginBottom: 8 }}>
                          No customer repair orders found.
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </TableWrap>
          </section>
        </div>
      )}

      {dialog && <Dialog title={dialogTitle(dialog, editing)} onClose={() => setDialog(null)}>
        {(dialog === 'contract_worker' || dialog === 'external_artisan' || dialog === 'edit_karigar') && (
          <ArtisanForm
            artisanType={dialog === 'contract_worker' ? 'CONTRACT_WORKER' : dialog === 'external_artisan' ? 'EXTERNAL_ARTISAN' : (editing?.artisanType ?? 'CONTRACT_WORKER')}
            initial={editing}
            saving={saving}
            onSave={inputData =>
              runMutation(() => editing ? karigarApi.update(editing.id, inputData) : karigarApi.create(inputData), editing ? 'Artisan updated.' : `${inputData.artisanType === 'EXTERNAL_ARTISAN' ? 'External Artisan' : 'Contract Worker'} created.`)
            }
          />
        )}
        {dialog === 'issue' && <IssueForm karigars={karigars} lookups={lookups} saving={saving} onSubmit={data =>
          runMutation(() => karigarApi.issue(data), 'Material issue posted to inventory.')
        } />}
        {dialog === 'return' && <ReturnForm issues={availableIssues} saving={saving} onSubmit={data =>
          runMutation(() => karigarApi.returnMaterial(data), 'Material return posted to inventory.')
        } />}
        {dialog === 'settlement' && <SettlementForm
          karigars={karigars}
          outputs={approvedOutputs}
          lookups={lookups}
          saving={saving}
          onOpenAddArtisan={(type) => {
            setDialog(type === 'CONTRACT_WORKER' ? 'contract_worker' : 'external_artisan')
          }}
          onSubmit={data =>
            runMutation(() => karigarApi.createSettlement(data), 'Artisan settlement created.')
          }
        />}
        {dialog === 'payment' && selectedSettlement && <PaymentForm settlement={selectedSettlement} saving={saving} onSubmit={data =>
          runMutation(() => karigarApi.recordPayment(selectedSettlement.id, data), 'Payment recorded.')
        } />}
        {dialog === 'limit' && <WastageLimitForm karigars={karigars} limits={limits} initial={editingLimit} saving={saving} onSubmit={data =>
          runMutation(() => editingLimit ? karigarApi.updateWastageLimit(editingLimit.id, data) : karigarApi.createWastageLimit(data), 'Wastage limit saved.')
        } />}
        {dialog === 'wastage' && <WastageForm issues={availableIssues} saving={saving} onSubmit={data =>
          runMutation(() => karigarApi.recordWastage(data), 'Wastage recorded for review.')
        } />}
        {dialog === 'recovery' && recoveryRecord && <WastageRecoveryForm record={recoveryRecord} saving={saving} onSubmit={data =>
          runMutation(() => karigarApi.recoverWastage(recoveryRecord.id, data), 'Approved fine-weight recovery posted to inventory.')
        } />}
        {dialog === 'assign_repair' && selectedRepair && (
          <div style={{ display: 'grid', gap: 14 }}>
            <div style={{ background: 'hsl(var(--muted))', padding: 12, borderRadius: 6, fontSize: 13 }}>
              <div><strong>{selectedRepair.repairNo}</strong> — {selectedRepair.item}</div>
              <div style={{ color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Customer: <strong>{selectedRepair.customer}</strong> {selectedRepair.phone && `(${selectedRepair.phone})`}
              </div>
              <div style={{ marginTop: 4 }}>Defect: {selectedRepair.problem}</div>
              <div style={{ marginTop: 4 }}>Original Custody: <strong>{weight(selectedRepair.weight)}</strong> ({selectedRepair.purity})</div>
              <div style={{ marginTop: 4 }}>
                {selectedRepair.quoteStatus === 'APPROVED' ? 'Approved Estimate' : 'Estimate'}: <strong>{money(selectedRepair.estimate)}</strong>
              </div>
            </div>

            <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
              Select Active Artisan *
              <select
                aria-label="Select artisan for repair"
                style={input}
                value={assignKarigarId}
                onChange={e => setAssignKarigarId(e.target.value)}
              >
                <option value="">-- Choose active artisan --</option>
                {(allKarigars.length > 0 ? allKarigars : karigars).filter(k => k.status === 'ACTIVE').map(k => (
                  <option key={k.id} value={k.id}>
                    {k.name} ({k.code}) — {k.specialization} [{k.artisanType === 'EXTERNAL_ARTISAN' ? 'External' : k.artisanType === 'PERMANENT_EMPLOYEE' ? 'Permanent' : 'Contract'}]
                  </option>
                ))}
              </select>
            </label>

            <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
              Special Repair Instructions / Notes
              <textarea
                style={{ ...input, minHeight: 60 }}
                placeholder="E.g. Use 22K solder wire, maintain laser precision..."
                value={assignNotes}
                onChange={e => setAssignNotes(e.target.value)}
              />
            </label>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 10 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => setDialog(null)}>Cancel</button>
              <button
                className="btn btn-primary btn-sm"
                disabled={!assignKarigarId || saving}
                onClick={handleAssignRepair}
              >
                {saving ? 'Assigning...' : 'Confirm Assignment'}
              </button>
            </div>
          </div>
        )}
        {dialog === 'qc_repair' && selectedRepair && (
          <div style={{ display: 'grid', gap: 14 }}>
            <div style={{ background: 'hsl(var(--muted))', padding: 12, borderRadius: 6, fontSize: 13 }}>
              <div><strong>{selectedRepair.repairNo}</strong> — {selectedRepair.item}</div>
              <div style={{ color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Artisan: <strong>{selectedRepair.assignedKarigar?.name || selectedRepair.assignedTo || 'Assigned Artisan'}</strong>
              </div>
              <div style={{ marginTop: 4 }}>Original Received Weight: <strong>{weight(selectedRepair.originalWeight ?? selectedRepair.weight)}</strong> ({selectedRepair.purity})</div>
            </div>

            <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
              Final Returned Weight (grams) *
              <input
                type="number"
                step="0.001"
                min="0.001"
                style={input}
                placeholder="e.g. 45.250"
                value={qcDeliveredWeight}
                onChange={e => setQcDeliveredWeight(e.target.value)}
              />
            </label>

            {(() => {
              const returned = parseFloat(qcDeliveredWeight)
              const orig = selectedRepair.originalWeight ?? selectedRepair.weight
              if (!isNaN(returned) && returned > 0) {
                const diff = Number((returned - orig).toFixed(3))
                return (
                  <div style={{ fontSize: 12, padding: '8px 10px', borderRadius: 4, background: 'rgba(59, 130, 246, 0.1)', color: '#60a5fa' }}>
                    Weight Variance: <strong>{diff >= 0 ? `+${diff.toFixed(3)} g` : `${diff.toFixed(3)} g`}</strong>
                    {diff > 0 ? ' (materials added / solder weight)' : diff < 0 ? ' (polishing loss / scrap removed)' : ' (exact weight preserved)'}
                  </div>
                )
              }
              return null
            })()}

            <label style={{ display: 'grid', gap: 4, fontSize: 12 }}>
              QC Inspector Notes / Rework Feedback
              <textarea
                style={{ ...input, minHeight: 60 }}
                placeholder="Quality observations, finish remarks, or rework instructions..."
                value={qcNotes}
                onChange={e => setQcNotes(e.target.value)}
              />
            </label>

            <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between', marginTop: 10 }}>
              <button
                className="btn btn-secondary btn-sm"
                style={{ borderColor: 'hsl(var(--destructive))', color: 'hsl(var(--destructive))' }}
                disabled={saving}
                onClick={() => handleQcDecision(false)}
              >
                Fail QC (Return for Rework)
              </button>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-secondary btn-sm" onClick={() => setDialog(null)}>Cancel</button>
                <button
                  className="btn btn-primary btn-sm"
                  style={{ background: '#10b981', borderColor: '#10b981' }}
                  disabled={saving || !parseFloat(qcDeliveredWeight)}
                  onClick={() => handleQcDecision(true)}
                >
                  {saving ? 'Saving...' : 'Pass QC & Mark Ready'}
                </button>
              </div>
            </div>
          </div>
        )}
      </Dialog>}
    </div>
  )

  async function reviewLoss(record: WastageRecord, status: 'APPROVED' | 'REJECTED') {
    const reason = window.prompt(`Reason to ${status.toLowerCase()} wastage record?`)
    if (!reason?.trim()) return
    await runMutation(() => karigarApi.reviewWastage(record.id, status, reason.trim()), `Wastage ${status.toLowerCase()}.`)
  }
}

function RepairStatusBadge({ status }: { status: RepairStatus | string }) {
  const labels: Record<string, string> = {
    RECEIVED: 'Received',
    INSPECTION: 'Inspection',
    ESTIMATE: 'Estimate',
    APPROVED: 'Approved',
    ASSIGNED: 'Assigned',
    IN_REPAIR: 'In Repair',
    QC: 'Quality Check',
    READY: 'Ready for Delivery',
    DELIVERED: 'Delivered',
  }
  const key = status.toLowerCase()
  const known = key in {
    received: 1, inspection: 1, estimate: 1, approved: 1,
    assigned: 1, in_repair: 1, qc: 1, ready: 1, delivered: 1,
  }
  return (
    <span className={`karigar-repair-badge ${known ? `karigar-repair-badge--${key}` : 'karigar-repair-badge--received'}`}>
      {labels[status] || status}
    </span>
  )
}

function printSettlement(settlement: Settlement) {
  const printWindow = window.open('', '_blank')
  if (!printWindow) {
    toast.error('Allow pop-ups to print the settlement statement.')
    return
  }
  const doc = printWindow.document
  const root = doc.createElement('main')
  const addText = (tag: string, value: string, parent: HTMLElement = root) => {
    const element = doc.createElement(tag)
    element.textContent = value
    parent.append(element)
    return element
  }
  addText('h1', 'Artisan Settlement Statement')
  addText('p', `Settlement: ${settlement.settlementNumber}`)
  addText('p', `Artisan: ${settlement.karigar.name} (${settlement.karigar.code}) [${settlement.karigar.artisanType === 'EXTERNAL_ARTISAN' ? 'External Artisan' : 'Contract Worker'}]`)
  addText('p', `Date: ${new Date(settlement.settlementDate).toLocaleDateString()}`)
  addText('p', `Gross labour: ${money(settlement.grossAmount)} | Deductions: ${money(number(settlement.advanceDeduction) + number(settlement.recoveryDeduction))}`)
  addText('p', `Net payable: ${money(settlement.netPayable)} | Paid: ${money(settlement.payments.reduce((sum, payment) => sum + number(payment.amount), 0))}`)
  const lines = doc.createElement('table')
  const head = doc.createElement('thead')
  const headerRow = doc.createElement('tr')
  for (const header of ['Work', 'Quantity', 'Rate', 'Amount']) addText('th', header, headerRow)
  head.append(headerRow)
  const style = doc.createElement('style')
  style.textContent = 'body{font:14px Arial,sans-serif;padding:24px;color:#111}table{width:100%;border-collapse:collapse;margin-top:20px}th,td{border:1px solid #999;padding:8px;text-align:left}th{background:#eee}'
  doc.head.append(style)
  doc.body.replaceChildren(root)
  printWindow.focus()
  printWindow.print()
}

function SummaryCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="karigar-kpi-card">
      <div className="karigar-kpi-label" title={label}>{label}</div>
      <div className="karigar-kpi-value">{value}</div>
    </div>
  )
}

function TableWrap({
  children,
  maxHeight = 'calc(100vh - 280px)',
  scrollbarLabel,
}: {
  children: React.ReactNode
  maxHeight?: string | number
  scrollbarLabel?: string
}) {
  return (
    <StickyTableContainer
      maxHeight={maxHeight}
      stickyScrollbarHeight={18}
      showStickyScrollbar={true}
      scrollbarLabel={scrollbarLabel ?? 'Karigar and artisan table horizontal scrollbar'}
    >
      {children}
    </StickyTableContainer>
  )
}

function ArtisanTypeBadge({ type }: { type: ArtisanType | string | null | undefined }) {
  if (type === 'PERMANENT_EMPLOYEE') {
    return (
      <span className="karigar-badge karigar-badge--permanent">
        Permanent Employee
      </span>
    )
  }
  const isExternal = type === 'EXTERNAL_ARTISAN'
  return (
    <span className={`karigar-badge ${isExternal ? 'karigar-badge--external' : 'karigar-badge--contract'}`}>
      {isExternal ? 'External Artisan' : 'Contract Worker'}
    </span>
  )
}

function StatusBadge({ status }: { status: string }) {
  const isPositive = status === 'ACTIVE' || status === 'PAID' || status === 'APPROVED' || status === 'RECOVERED'
  const isExpired = status === 'CONTRACT_EXPIRED' || status === 'REJECTED' || status === 'BLOCKED'
  const isPending = status === 'PENDING' || status === 'RECOVERY_REQUIRED' || status === 'PARTIAL'
  return <span style={{
    display: 'inline-flex',
    alignItems: 'center',
    padding: '3px 8px',
    borderRadius: 5,
    fontSize: 10.5,
    fontWeight: 700,
    whiteSpace: 'nowrap',
    color: isPositive ? 'hsl(var(--success, 142 70% 42%))' : isExpired ? 'hsl(var(--destructive))' : isPending ? 'hsl(38, 80%, 42%)' : 'var(--color-muted-foreground)',
    background: isPositive ? 'rgba(16, 185, 129, 0.12)' : isExpired ? 'rgba(239, 68, 68, 0.12)' : isPending ? 'rgba(245, 158, 11, 0.14)' : 'hsl(var(--muted))',
  }}>{status.replaceAll('_', ' ')}</span>
}

function Dialog({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return <div role="presentation" style={{ position: 'fixed', inset: 0, zIndex: 500, background: 'rgba(0,0,0,.65)', display: 'grid', placeItems: 'center', padding: 12 }}>
    <section role="dialog" aria-modal="true" aria-label={title} style={{ ...card, width: 'min(640px, 100%)', maxHeight: '90vh', overflowY: 'auto', position: 'relative' }}>
      <header style={{ padding: 16, borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong>{title}</strong><button aria-label="Close dialog" onClick={onClose} className="btn btn-secondary btn-sm"><X size={15} /></button>
      </header>
      <div style={{ padding: 16 }}>{children}</div>
    </section>
  </div>
}

function dialogTitle(dialog: DialogName, editing: KarigarItem | null) {
  if (dialog === 'contract_worker') return 'Add Contract Worker'
  if (dialog === 'external_artisan') return 'Add External Artisan'
  if (dialog === 'edit_karigar') {
    if (editing?.artisanType === 'PERMANENT_EMPLOYEE') return 'Edit Permanent Karigar Details'
    return editing?.artisanType === 'EXTERNAL_ARTISAN' ? 'Edit External Artisan' : 'Edit Contract Worker'
  }
  const titles = {
    issue: 'Issue inventory to Artisan',
    return: 'Record material return',
    settlement: 'Create artisan settlement',
    payment: 'Record settlement payment',
    limit: 'Wastage limit',
    wastage: 'Record material loss',
    recovery: 'Record approved fine-weight recovery',
    assign_repair: 'Assign Artisan to Customer Repair',
    qc_repair: 'Repair Quality Check (QC)',
  }
  return titles[dialog as keyof typeof titles] ?? 'Details'
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label style={{ display: 'grid', gap: 5, fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>{label}{children}</label>
}

function ArtisanForm({
  artisanType,
  initial,
  saving,
  onSave,
}: {
  artisanType: ArtisanType
  initial: KarigarItem | null
  saving: boolean
  onSave: (data: KarigarInput) => void
}) {
  const isPermanent = artisanType === 'PERMANENT_EMPLOYEE'
  const isContract = artisanType === 'CONTRACT_WORKER'
  const [form, setForm] = useState({
    code: initial?.code ?? '',
    name: initial?.name ?? '',
    workshopName: initial?.workshopName ?? '',
    phone: initial?.phone ?? '',
    address: initial?.address ?? '',
    specialization: initial?.specialization ?? '',
    contractStartDate: initial?.contractStartDate ? initial.contractStartDate.slice(0, 10) : '',
    contractEndDate: initial?.contractEndDate ? initial.contractEndDate.slice(0, 10) : '',
    paymentType: (initial?.paymentType ?? (isContract ? 'PER_JOB' : 'PER_PIECE')) as PaymentType,
    labourRate: String(initial?.labourRate ?? 0),
    labourRateType: (initial?.labourRateType ?? 'PER_PIECE') as KarigarInput['labourRateType'],
    status: (initial?.status ?? 'ACTIVE') as KarigarStatus,
    notes: initial?.notes ?? '',
  })

  if (isPermanent) {
    return (
      <form
        onSubmit={event => {
          event.preventDefault()
          onSave({
            artisanType: 'PERMANENT_EMPLOYEE',
            name: form.name,
            phone: form.phone,
            specialization: form.specialization.trim(),
            status: form.status,
            labourRate: 0,
            notes: form.notes.trim() || undefined,
          })
        }}
        style={{ display: 'grid', gap: 12 }}
      >
        <div style={{ padding: '8px 12px', borderRadius: 6, background: 'hsl(var(--muted))', fontSize: 12, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <Info size={15} style={{ flexShrink: 0 }} />
          <span>
            <strong>Permanent Employee (HR)</strong> — Personal and employment records are managed under Employee HR. You can update manufacturing specialization and assignment notes here.
          </span>
        </div>

        <Field label="Employee ID">
          <input style={{ ...input, opacity: 0.7 }} disabled value={initial?.employeeId || form.code} />
        </Field>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <Field label="Employee Name (Managed in HR)">
            <input style={{ ...input, opacity: 0.7 }} disabled value={form.name} />
          </Field>
          <Field label="Phone (Managed in HR)">
            <input style={{ ...input, opacity: 0.7 }} disabled value={form.phone} />
          </Field>
        </div>

        <Field label="Manufacturing Specialization *">
          <input required style={input} placeholder="e.g. Goldsmith, Stone Setter, Polishing" value={form.specialization} onChange={event => setForm({ ...form, specialization: event.target.value })} />
        </Field>

        <Field label="Manufacturing Assignment">
          <input style={{ ...input, opacity: 0.7 }} disabled value={initial?.manufacturingAssignment || initial?.workshopName || 'Jewellery Bench'} />
        </Field>

        <Field label="Status">
          <select style={input} value={form.status} onChange={event => setForm({ ...form, status: event.target.value as KarigarStatus })}>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        </Field>

        <Field label="Notes">
          <textarea style={input} rows={2} value={form.notes} onChange={event => setForm({ ...form, notes: event.target.value })} />
        </Field>

        <button className="btn btn-primary btn-sm" disabled={saving}>
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </form>
    )
  }

  return (
    <form
      onSubmit={event => {
        event.preventDefault()
        onSave({
          artisanType,
          ...(form.code.trim() ? { code: form.code.trim() } : {}),
          name: form.name.trim(),
          ...(!isContract && form.workshopName.trim() ? { workshopName: form.workshopName.trim() } : {}),
          phone: form.phone.trim(),
          ...(form.address.trim() ? { address: form.address.trim() } : {}),
          specialization: form.specialization.trim(),
          ...(isContract && form.contractStartDate ? { contractStartDate: form.contractStartDate } : { contractStartDate: null }),
          ...(isContract && form.contractEndDate ? { contractEndDate: form.contractEndDate } : { contractEndDate: null }),
          paymentType: form.paymentType,
          labourRate: Number(form.labourRate),
          labourRateType: form.labourRateType,
          status: form.status,
          ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
        })
      }}
      style={{ display: 'grid', gap: 12 }}
    >
      <div style={{ padding: '8px 12px', borderRadius: 6, background: 'hsl(var(--muted))', fontSize: 12, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 8 }}>
        <Info size={15} style={{ flexShrink: 0 }} />
        <span>
          <strong>{isContract ? 'Contract Worker' : 'External Artisan'}</strong> — Permanent staff are hired exclusively via Employee HR.
        </span>
      </div>

      <Field label={`${isContract ? 'Worker' : 'Artisan'} Code (auto-generated if empty)`}>
        <input
          style={input}
          placeholder={isContract ? 'e.g. CW-0001' : 'e.g. EA-0001'}
          value={form.code}
          onChange={event => setForm({ ...form, code: event.target.value })}
        />
      </Field>

      <div style={{ display: 'grid', gridTemplateColumns: !isContract ? '1fr 1fr' : '1fr', gap: 10 }}>
        <Field label={`${isContract ? 'Worker Name *' : 'Artisan Name *'}`}>
          <input required style={input} value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} />
        </Field>
        {!isContract && (
          <Field label="Workshop Name (Optional)">
            <input style={input} placeholder="e.g. Shri Ganesh Studio" value={form.workshopName} onChange={event => setForm({ ...form, workshopName: event.target.value })} />
          </Field>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <Field label="Phone *">
          <input required style={input} value={form.phone} onChange={event => setForm({ ...form, phone: event.target.value })} />
        </Field>
        <Field label="Specialization *">
          <input required style={input} placeholder="e.g. Stone Setting, Polishing" value={form.specialization} onChange={event => setForm({ ...form, specialization: event.target.value })} />
        </Field>
      </div>

      <Field label="Address">
        <textarea style={input} rows={2} value={form.address} onChange={event => setForm({ ...form, address: event.target.value })} />
      </Field>

      {isContract && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <Field label="Contract Start Date">
            <input type="date" style={input} value={form.contractStartDate} onChange={event => setForm({ ...form, contractStartDate: event.target.value })} />
          </Field>
          <Field label="Contract End Date">
            <input type="date" style={input} value={form.contractEndDate} onChange={event => setForm({ ...form, contractEndDate: event.target.value })} />
          </Field>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <Field label="Payment Type">
          <select style={input} value={form.paymentType} onChange={event => setForm({ ...form, paymentType: event.target.value as PaymentType })}>
            {isContract ? (
              <>
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
                <option value="PER_JOB">Per Job</option>
              </>
            ) : (
              <>
                <option value="PER_PIECE">Per Piece</option>
                <option value="PER_JOB">Per Job</option>
                <option value="LABOUR_RATE">Labour Rate</option>
              </>
            )}
          </select>
        </Field>
        <Field label="Status">
          <select style={input} value={form.status} onChange={event => setForm({ ...form, status: event.target.value as KarigarStatus })}>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
            {isContract && <option value="CONTRACT_EXPIRED">Contract Expired</option>}
            <option value="BLOCKED">Blocked</option>
          </select>
        </Field>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <Field label="Labour Rate (₹) *">
          <input required min="0" step="0.01" type="number" style={input} value={form.labourRate} onChange={event => setForm({ ...form, labourRate: event.target.value })} />
        </Field>
        <Field label="Rate Basis">
          <select style={input} value={form.labourRateType} onChange={event => setForm({ ...form, labourRateType: event.target.value as KarigarInput['labourRateType'] })}>
            <option value="PER_PIECE">Per piece</option>
            <option value="PER_GRAM">Per gram</option>
            <option value="FIXED">Fixed per job</option>
          </select>
        </Field>
      </div>

      <Field label="Notes">
        <textarea style={input} rows={2} value={form.notes} onChange={event => setForm({ ...form, notes: event.target.value })} />
      </Field>

      <button className="btn btn-primary btn-sm" disabled={saving}>
        {saving ? 'Saving…' : initial ? 'Save changes' : isContract ? 'Create Contract Worker' : 'Create External Artisan'}
      </button>
    </form>
  )
}

function IssueForm({ karigars, lookups, saving, onSubmit }: { karigars: KarigarItem[]; lookups: Lookups | null; saving: boolean; onSubmit: (data: Record<string, unknown>) => void }) {
  const [idempotencyKey] = useState(newIdempotencyKey)
  const [karigarId, setKarigarId] = useState('')
  const [balanceIndex, setBalanceIndex] = useState('')
  const [jobCardId, setJobCardId] = useState('')
  const [quantity, setQuantity] = useState('')
  const [grossWeight, setGrossWeight] = useState('')
  const [netWeight, setNetWeight] = useState('')
  const [fineWeight, setFineWeight] = useState('')
  const [reference, setReference] = useState('')
  const balance = balanceIndex === '' ? undefined : lookups?.stock[Number(balanceIndex)]
  const product = balance?.product
  const unit = product?.unit || 'GRAM'
  return <form onSubmit={event => {
    event.preventDefault()
    if (!balance) return
    onSubmit({ idempotencyKey, karigarId, productId: balance.productId, warehouseId: balance.warehouseId,
      ...(balance.inventoryItemId ? { inventoryItemId: balance.inventoryItemId } : {}),
      locationId: balance.locationId ?? undefined, quantity: Number(quantity), unit,
      grossWeight: Number(grossWeight), netWeight: Number(netWeight), fineWeight: Number(fineWeight),
      jobCardId: jobCardId || undefined, reference: reference || undefined })
  }} style={{ display: 'grid', gap: 12 }}>
    <Field label="Artisan *"><select required style={input} value={karigarId} onChange={event => setKarigarId(event.target.value)}><option value="">Select Artisan</option>{karigars.filter(item => item.status === 'ACTIVE').map(item => <option key={item.id} value={item.id}>{item.code || item.employeeId} — {item.name} [{item.artisanType === 'PERMANENT_EMPLOYEE' ? 'Permanent' : item.artisanType === 'EXTERNAL_ARTISAN' ? 'External' : 'Contract'}]</option>)}</select></Field>
    <Field label="Inventory product / warehouse / bin *"><select required style={input} value={balanceIndex} onChange={event => { setBalanceIndex(event.target.value); setQuantity(''); setGrossWeight(''); setNetWeight(''); setFineWeight('') }}><option value="">Select available stock</option>{lookups?.stock.map((row, index) => <option key={`${row.productId}-${row.warehouseId}-${row.locationId ?? 'no-bin'}`} value={index}>{row.product.name} ({row.product.sku}) · {row.warehouse.name}{row.location?.bin ? ` / ${row.location.bin}` : ''} · Available {number(row.quantityAvailable)} {row.product.unit ?? 'unit'} / {number(row.grossWeightAvailable).toFixed(3)}g</option>)}</select></Field>
    <Field label="Job Card (optional)"><select style={input} value={jobCardId} onChange={event => setJobCardId(event.target.value)}><option value="">Not linked to a Job Card</option>{lookups?.jobCards.filter(job => !job.karigar || job.karigar.id === karigarId).map(job => <option key={job.id} value={job.id}>{job.jobCardNumber} — {job.operation}</option>)}</select></Field>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
      <Field label={`Quantity (${unit}) *`}><input required min="0.0001" step="0.0001" type="number" style={input} value={quantity} onChange={event => setQuantity(event.target.value)} /></Field>
      <Field label="Gross weight (g) *"><input required min="0" step="0.0001" type="number" style={input} value={grossWeight} onChange={event => setGrossWeight(event.target.value)} /></Field>
      <Field label="Net weight (g) *"><input required min="0" step="0.0001" type="number" style={input} value={netWeight} onChange={event => setNetWeight(event.target.value)} /></Field>
      <Field label="Fine weight (g) *"><input required min="0" step="0.0001" type="number" style={input} value={fineWeight} onChange={event => setFineWeight(event.target.value)} /></Field>
    </div>
    <Field label="Reference"><input style={input} value={reference} onChange={event => setReference(event.target.value)} /></Field>
    <button className="btn btn-primary btn-sm" disabled={saving || !balance}>{saving ? 'Posting…' : 'Confirm & issue'}</button>
  </form>
}

function ReturnForm({ issues, saving, onSubmit }: { issues: MaterialMovement[]; saving: boolean; onSubmit: (data: Record<string, unknown>) => void }) {
  const [idempotencyKey] = useState(newIdempotencyKey)
  const [issueId, setIssueId] = useState('')
  const [quantity, setQuantity] = useState('')
  const [grossWeight, setGrossWeight] = useState('')
  const [netWeight, setNetWeight] = useState('')
  const [fineWeight, setFineWeight] = useState('')
  const [recoverableScrapFineWeight, setRecoverableScrapFineWeight] = useState('0')
  const selected = issues.find(issue => issue.id === issueId)
  return <form onSubmit={event => {
    event.preventDefault()
    if (!selected) return
    onSubmit({ idempotencyKey, issueMovementId: selected.id, quantity: Number(quantity), unit: selected.unit,
      grossWeight: Number(grossWeight), netWeight: Number(netWeight), fineWeight: Number(fineWeight),
      recoverableScrapFineWeight: Number(recoverableScrapFineWeight) })
  }} style={{ display: 'grid', gap: 12 }}>
    <Field label="Original material issue *"><select required style={input} value={issueId} onChange={event => setIssueId(event.target.value)}><option value="">Select an issue</option>{issues.map(issue => <option key={issue.id} value={issue.id}>{issue.transactionNumber} — {issue.karigar.name} — {issue.product.name} — {weight(issue.grossWeight)}</option>)}</select></Field>
    {selected && <div style={{ color: 'var(--color-muted-foreground)', fontSize: 12 }}>Return will go to {selected.warehouse.name}; original cost valuation is retained.</div>}
    <Field label="Returned quantity *"><input required min="0.0001" step="0.0001" type="number" style={input} value={quantity} onChange={event => setQuantity(event.target.value)} /></Field>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
      <Field label="Gross (g) *"><input required min="0" step="0.0001" type="number" style={input} value={grossWeight} onChange={event => setGrossWeight(event.target.value)} /></Field>
      <Field label="Net (g) *"><input required min="0" step="0.0001" type="number" style={input} value={netWeight} onChange={event => setNetWeight(event.target.value)} /></Field>
      <Field label="Returned fine (g, excluding scrap) *"><input required min="0" step="0.0001" type="number" style={input} value={fineWeight} onChange={event => setFineWeight(event.target.value)} /></Field>
    </div>
    <Field label="Recoverable scrap fine (g)"><input min="0" step="0.0001" type="number" style={input} value={recoverableScrapFineWeight} onChange={event => setRecoverableScrapFineWeight(event.target.value)} /></Field>
    <p style={{ margin: 0, fontSize: 12, color: 'var(--color-muted-foreground)' }}>Gross and net weights include the returned material and scrap; enter fine weight separately for returned material and recoverable scrap.</p>
    <button className="btn btn-primary btn-sm" disabled={saving || !selected}>{saving ? 'Posting…' : 'Confirm & receive return'}</button>
  </form>
}

function SettlementForm({ karigars, outputs, lookups, saving, onOpenAddArtisan, onSubmit }: {
  karigars: KarigarItem[]
  outputs: { id: string; outputNumber: string; quantity: string | number; grossWeight: string | number; jobCard: { id: string; karigar?: KarigarItem | null; jobCardNumber: string; labourRate: string | number; labourRateType: string; manufacturingOrder?: { product?: { name: string } | null } } }[]
  lookups?: Lookups | null
  saving: boolean
  onOpenAddArtisan?: (type: 'CONTRACT_WORKER' | 'EXTERNAL_ARTISAN') => void
  onSubmit: (data: Record<string, unknown>) => void
}) {
  const [idempotencyKey] = useState(newIdempotencyKey)
  const [allWorkers, setAllWorkers] = useState<KarigarItem[]>(() =>
    karigars.filter(k => k.artisanType === 'CONTRACT_WORKER' || k.artisanType === 'EXTERNAL_ARTISAN')
  )
  const [loadingWorkers, setLoadingWorkers] = useState(false)

  // Fetch full active worker directory to avoid being constrained by parent table tab/filters
  useEffect(() => {
    let active = true
    setLoadingWorkers(true)
    karigarApi.list({ limit: '250', status: 'ACTIVE' })
      .then(res => {
        if (!active) return
        const map = new Map<string, KarigarItem>()
        // 1. Add from API response
        for (const k of res.items) {
          if (k.artisanType === 'CONTRACT_WORKER' || k.artisanType === 'EXTERNAL_ARTISAN') {
            map.set(k.id, k)
          }
        }
        // 2. Merge with any workers passed via prop
        for (const k of karigars) {
          if ((k.artisanType === 'CONTRACT_WORKER' || k.artisanType === 'EXTERNAL_ARTISAN') && !map.has(k.id)) {
            map.set(k.id, k)
          }
        }
        // 3. Merge workers from approved outputs
        for (const out of outputs) {
          const k = out.jobCard?.karigar
          if (k && (k.artisanType === 'CONTRACT_WORKER' || k.artisanType === 'EXTERNAL_ARTISAN') && !map.has(k.id)) {
            map.set(k.id, k)
          }
        }
        // 4. Merge workers from lookups (active job cards)
        if (lookups?.jobCards) {
          for (const jc of lookups.jobCards) {
            const k = jc.karigar
            if (k && (k.artisanType === 'CONTRACT_WORKER' || k.artisanType === 'EXTERNAL_ARTISAN') && !map.has(k.id)) {
              map.set(k.id, k)
            }
          }
        }
        setAllWorkers(Array.from(map.values()))
      })
      .catch(() => {
        if (active) {
          setAllWorkers(karigars.filter(k => k.artisanType === 'CONTRACT_WORKER' || k.artisanType === 'EXTERNAL_ARTISAN'))
        }
      })
      .finally(() => {
        if (active) setLoadingWorkers(false)
      })
    return () => { active = false }
  }, [karigars, outputs, lookups])

  // Pre-calculate finished and ongoing counts for all workers from lookups
  const workerJobCounts = useMemo(() => {
    const counts: Record<string, { finished: number; ongoing: number }> = {}
    if (!lookups?.jobCards) return counts
    for (const jc of lookups.jobCards) {
      const kid = jc.karigar?.id || (jc as any).karigarId
      if (!kid) continue
      if (!counts[kid]) counts[kid] = { finished: 0, ongoing: 0 }
      const isFin = jc.status === 'COMPLETED' || (jc.productionOutputs && jc.productionOutputs.length > 0)
      if (isFin) {
        counts[kid].finished += 1
      } else if (['IN_PROGRESS', 'ASSIGNED', 'PENDING'].includes(jc.status)) {
        counts[kid].ongoing += 1
      }
    }
    return counts
  }, [lookups])

  const [category, setCategory] = useState<'EXTERNAL_ARTISAN' | 'CONTRACT_WORKER'>(() => {
    const hasExternal = allWorkers.some(k => k.artisanType === 'EXTERNAL_ARTISAN')
    const hasContract = allWorkers.some(k => k.artisanType === 'CONTRACT_WORKER')
    return !hasExternal && hasContract ? 'CONTRACT_WORKER' : 'EXTERNAL_ARTISAN'
  })

  const [karigarId, setKarigarId] = useState('')
  const [eligibleJobCards, setEligibleJobCards] = useState<EligibleJobCard[]>([])
  const [loadingCards, setLoadingCards] = useState(false)
  const [selectedJobCards, setSelectedJobCards] = useState<string[]>([])
  const [selectedOutputs, setSelectedOutputs] = useState<string[]>([])

  // Contract worker fields
  const [contractMode, setContractMode] = useState<'PERCENTAGE' | 'MILESTONE'>('PERCENTAGE')
  const [contractAmount, setContractAmount] = useState('0')
  const [completionPercentage, setCompletionPercentage] = useState('100')
  const [milestones, setMilestones] = useState<{ name: string; amount: number; completed: boolean }[]>([
    { name: 'Initial Casting & Framework', amount: 0, completed: true },
    { name: 'Stone Setting & Mounting', amount: 0, completed: false },
    { name: 'Final Polishing & Buffing', amount: 0, completed: false },
  ])

  // Financial adjustments
  const [makingCharges, setMakingCharges] = useState('0')
  const [advance, setAdvance] = useState('0')
  const [recovery, setRecovery] = useState('0')
  const [qualityDeduction, setQualityDeduction] = useState('0')
  const [notes, setNotes] = useState('')

  // Filter & sort artisans based on selected category (prioritizing artisans with assigned work)
  const filteredArtisans = useMemo(() => {
    const list = allWorkers.filter(k => k.artisanType === category)
    return list.sort((a, b) => {
      const countA = (workerJobCounts[a.id]?.finished || 0) + (workerJobCounts[a.id]?.ongoing || 0)
      const countB = (workerJobCounts[b.id]?.finished || 0) + (workerJobCounts[b.id]?.ongoing || 0)
      if (countA !== countB) return countB - countA
      return a.code.localeCompare(b.code)
    })
  }, [allWorkers, category, workerJobCounts])

  // Auto-select if only 1 artisan in this category
  useEffect(() => {
    if (filteredArtisans.length === 1 && !karigarId) {
      setKarigarId(filteredArtisans[0].id)
    }
  }, [filteredArtisans, karigarId])

  // Fetch eligible job cards whenever any artisan/worker is selected (for BOTH External Artisan & Contract Worker)
  useEffect(() => {
    if (karigarId) {
      setLoadingCards(true)
      karigarApi.getEligibleJobCards(karigarId)
        .then(cards => {
          setEligibleJobCards(cards)
          // For External Artisan, auto-select all unsettled completed cards
          const finished = cards.filter(c =>
            c.isFinished || c.status === 'COMPLETED' || (c.unsettledOutputs && c.unsettledOutputs.length > 0) || (c.completedQuantity && c.completedQuantity >= c.plannedQuantity)
          )
          const unsettledFinished = finished.filter(c => !c.isSettled)
          setSelectedJobCards(unsettledFinished.map(c => c.id))
        })
        .catch(err => {
          toast.error(err instanceof Error ? err.message : 'Failed to fetch job cards')
          setEligibleJobCards([])
        })
        .finally(() => setLoadingCards(false))
    } else {
      setEligibleJobCards([])
      setSelectedJobCards([])
    }
  }, [karigarId])

  // Partition job cards into Finished Works and Ongoing Works
  const finishedCards = useMemo(() => {
    return eligibleJobCards.filter(c =>
      c.isFinished || c.status === 'COMPLETED' || (c.unsettledOutputs && c.unsettledOutputs.length > 0) || (c.completedQuantity && c.completedQuantity >= c.plannedQuantity)
    )
  }, [eligibleJobCards])

  const ongoingCards = useMemo(() => {
    return eligibleJobCards.filter(c =>
      !c.isFinished && c.status !== 'COMPLETED' && (!c.unsettledOutputs || c.unsettledOutputs.length === 0) && ['IN_PROGRESS', 'ASSIGNED', 'PENDING'].includes(c.status)
    )
  }, [eligibleJobCards])

  const finishedLabourTotal = useMemo(() => {
    return finishedCards.reduce((sum, c) => sum + number(c.estimatedLabour), 0)
  }, [finishedCards])

  // Calculate gross labour / earned amount
  const grossLabour = useMemo(() => {
    if (category === 'CONTRACT_WORKER') {
      if (contractMode === 'PERCENTAGE') {
        return Math.round((number(contractAmount) * (number(completionPercentage) / 100)) * 100) / 100
      }
      return milestones.filter(m => m.completed).reduce((sum, m) => sum + number(m.amount), 0)
    }

    // External Artisan: sum from selected eligible finished job cards
    if (eligibleJobCards.length > 0) {
      return eligibleJobCards
        .filter(c => selectedJobCards.includes(c.id))
        .reduce((sum, c) => sum + number(c.estimatedLabour), 0)
    }

    // Fallback to outputs if no job cards
    const rateOwner = allWorkers.find(item => item.id === karigarId)
    const selected = outputs.filter(output => selectedOutputs.includes(output.id))
    return selected.reduce((sum, output) => {
      const rate = number(output.jobCard.labourRate) || number(rateOwner?.labourRate)
      const rateType = output.jobCard.labourRateType ?? rateOwner?.labourRateType
      const basis = rateType === 'PER_GRAM' ? number(output.grossWeight) : rateType === 'FIXED' ? 1 : number(output.quantity)
      return sum + rate * basis
    }, 0)
  }, [category, contractMode, contractAmount, completionPercentage, milestones, eligibleJobCards, selectedJobCards, outputs, selectedOutputs, allWorkers, karigarId])

  const totalDeductions = number(advance) + number(recovery) + number(qualityDeduction)
  const netPayable = Math.max(0, grossLabour + number(makingCharges) - totalDeductions)

  const handleToggleAllCards = () => {
    const unsettled = finishedCards.filter(c => !c.isSettled)
    if (selectedJobCards.length === unsettled.length) {
      setSelectedJobCards([])
    } else {
      setSelectedJobCards(unsettled.map(c => c.id))
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!karigarId) {
      toast.error('Please select an artisan or worker.')
      return
    }

    if (category === 'EXTERNAL_ARTISAN') {
      if (finishedCards.length > 0 && selectedJobCards.length === 0) {
        toast.error('Please select at least one finished job card to settle.')
        return
      }
      if (finishedCards.length === 0 && selectedOutputs.length === 0) {
        toast.error('Please select at least one finished output or job card.')
        return
      }
    }

    onSubmit({
      idempotencyKey,
      karigarId,
      settlementCategory: category,
      settlementDate: toIsoDate(),
      jobCardIds: category === 'EXTERNAL_ARTISAN' ? (selectedJobCards.length > 0 ? selectedJobCards : undefined) : (finishedCards.length > 0 ? finishedCards.map(c => c.id) : undefined),
      productionOutputIds: category === 'EXTERNAL_ARTISAN' && selectedOutputs.length > 0 ? selectedOutputs : undefined,
      contractAmount: category === 'CONTRACT_WORKER' ? Number(contractAmount) : undefined,
      completionPercentage: category === 'CONTRACT_WORKER' && contractMode === 'PERCENTAGE' ? Number(completionPercentage) : undefined,
      milestones: category === 'CONTRACT_WORKER' && contractMode === 'MILESTONE' ? milestones : undefined,
      makingCharges: Number(makingCharges || 0),
      advanceDeduction: Number(advance || 0),
      recoveryDeduction: Number(recovery || 0),
      qualityDeduction: Number(qualityDeduction || 0),
      notes: notes.trim() || undefined,
    })
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 14 }}>
      {/* Category Selection Tabs */}
      <div>
        <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 6 }}>Worker Category *</label>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button
            type="button"
            onClick={() => { setCategory('EXTERNAL_ARTISAN'); setKarigarId(''); setSelectedJobCards([]); }}
            style={{
              padding: '10px 12px',
              borderRadius: 6,
              border: '1px solid',
              borderColor: category === 'EXTERNAL_ARTISAN' ? '#a855f7' : 'var(--color-border)',
              background: category === 'EXTERNAL_ARTISAN' ? 'rgba(168, 85, 247, 0.12)' : 'transparent',
              color: category === 'EXTERNAL_ARTISAN' ? '#c084fc' : 'var(--color-foreground)',
              textAlign: 'left',
              cursor: 'pointer',
            }}
          >
            <div style={{ fontWeight: 700, fontSize: 13 }}>External Artisan</div>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Job card labour & making charges</div>
          </button>
          <button
            type="button"
            onClick={() => { setCategory('CONTRACT_WORKER'); setKarigarId(''); setSelectedJobCards([]); }}
            style={{
              padding: '10px 12px',
              borderRadius: 6,
              border: '1px solid',
              borderColor: category === 'CONTRACT_WORKER' ? '#3b82f6' : 'var(--color-border)',
              background: category === 'CONTRACT_WORKER' ? 'rgba(59, 130, 246, 0.12)' : 'transparent',
              color: category === 'CONTRACT_WORKER' ? '#60a5fa' : 'var(--color-foreground)',
              textAlign: 'left',
              cursor: 'pointer',
            }}
          >
            <div style={{ fontWeight: 700, fontSize: 13 }}>Contract Worker</div>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Contract completion % & milestones</div>
          </button>
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 6 }}>
          ℹ️ Permanent staff are salaried and settled via <strong>HR Payroll</strong> (<a href="/hr/payroll" style={{ color: 'hsl(var(--primary))', textDecoration: 'underline' }}>HR &gt; Payroll</a>).
        </div>
      </div>

      {/* Artisan / Worker Selection */}
      <Field label={`${category === 'EXTERNAL_ARTISAN' ? 'External Artisan' : 'Contract Worker'} *`}>
        <select
          required
          style={input}
          value={karigarId}
          onChange={event => {
            setKarigarId(event.target.value)
            setSelectedJobCards([])
            setSelectedOutputs([])
          }}
        >
          <option value="">Select {category === 'EXTERNAL_ARTISAN' ? 'Artisan' : 'Worker'}</option>
          {filteredArtisans.map(item => {
            const counts = workerJobCounts[item.id] || { finished: 0, ongoing: 0 }
            const hasJobs = counts.finished > 0 || counts.ongoing > 0
            const jobSummary = hasJobs
              ? ` • [${counts.finished > 0 ? `${counts.finished} Finished` : ''}${counts.finished > 0 && counts.ongoing > 0 ? ' • ' : ''}${counts.ongoing > 0 ? `${counts.ongoing} Ongoing` : ''}]`
              : ' • [0 Active Jobs]'
            const extraInfo = category === 'EXTERNAL_ARTISAN'
              ? (item.workshopName ? ` (${item.workshopName})` : '')
              : (item.specialization ? ` (${item.specialization})` : '')
            return (
              <option key={item.id} value={item.id}>
                {item.code} — {item.name}{extraInfo}{jobSummary}
              </option>
            )
          })}
        </select>
        {filteredArtisans.length === 0 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.3)', borderRadius: 6, marginTop: 6 }}>
            <span style={{ fontSize: 12, color: '#f59e0b' }}>
              No {category === 'EXTERNAL_ARTISAN' ? 'external artisans' : 'contract workers'} registered yet.
            </span>
            {onOpenAddArtisan && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onOpenAddArtisan(category)}
                style={{ fontSize: 11, padding: '3px 8px', height: 'auto' }}
              >
                + Add {category === 'EXTERNAL_ARTISAN' ? 'External Artisan' : 'Contract Worker'}
              </button>
            )}
          </div>
        )}
      </Field>

      {/* FINISHED WORKS SECTION (Appears whenever a worker is selected) */}
      {karigarId && (
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 12, display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)' }}>
                ✨ Finished Works ({finishedCards.length})
              </span>
              <span style={{ fontSize: 10.5, padding: '2px 6px', borderRadius: 4, background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e', fontWeight: 600 }}>
                Eligible for Settlement
              </span>
            </div>
            {category === 'EXTERNAL_ARTISAN' && finishedCards.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleToggleAllCards}
                  style={{ fontSize: 11, padding: '2px 8px', height: 'auto' }}
                >
                  {selectedJobCards.length === finishedCards.filter(c => !c.isSettled).length ? 'Deselect All' : 'Select All'}
                </button>
                <span style={{ fontSize: 11.5, color: '#c084fc', fontWeight: 600 }}>
                  Selected: {money(grossLabour)}
                </span>
              </div>
            )}
            {category === 'CONTRACT_WORKER' && finishedCards.length > 0 && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setContractAmount(finishedLabourTotal.toString())}
                style={{ fontSize: 11, padding: '2px 8px', height: 'auto' }}
              >
                Autofill Contract Pay ({money(finishedLabourTotal)})
              </button>
            )}
          </div>

          {loadingCards ? (
            <div style={{ padding: 14, textAlign: 'center', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              Loading assigned finished and ongoing works…
            </div>
          ) : finishedCards.length > 0 ? (
            <div style={{ maxHeight: 200, overflowY: 'auto', border: '1px solid var(--color-border)', borderRadius: 6 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
                    {category === 'EXTERNAL_ARTISAN' && <th style={{ padding: '6px 8px', width: 28 }}></th>}
                    <th style={{ padding: '6px 8px', textAlign: 'left' }}>Job Card</th>
                    <th style={{ padding: '6px 8px', textAlign: 'left' }}>Operation</th>
                    <th style={{ padding: '6px 8px', textAlign: 'left' }}>Product / Order</th>
                    <th style={{ padding: '6px 8px', textAlign: 'right' }}>Completed</th>
                    <th style={{ padding: '6px 8px', textAlign: 'right' }}>Labour Rate</th>
                    <th style={{ padding: '6px 8px', textAlign: 'right' }}>Earned Labour</th>
                    <th style={{ padding: '6px 8px', textAlign: 'center' }}>QC Status</th>
                  </tr>
                </thead>
                <tbody>
                  {finishedCards.map(card => {
                    const isSelected = selectedJobCards.includes(card.id)
                    return (
                      <tr
                        key={card.id}
                        onClick={() => {
                          if (category !== 'EXTERNAL_ARTISAN' || card.isSettled) return
                          setSelectedJobCards(prev =>
                            prev.includes(card.id) ? prev.filter(id => id !== card.id) : [...prev, card.id]
                          )
                        }}
                        style={{
                          borderBottom: '1px solid var(--color-border)',
                          cursor: category === 'EXTERNAL_ARTISAN' && !card.isSettled ? 'pointer' : 'default',
                          background: card.isSettled ? 'rgba(0,0,0,0.03)' : isSelected ? 'rgba(168, 85, 247, 0.08)' : 'transparent',
                          opacity: card.isSettled ? 0.6 : 1,
                        }}
                      >
                        {category === 'EXTERNAL_ARTISAN' && (
                          <td style={{ padding: '6px 8px', textAlign: 'center' }}>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              disabled={card.isSettled}
                              onChange={() => {}}
                            />
                          </td>
                        )}
                        <td style={{ padding: '6px 8px', fontWeight: 600 }}>
                          <span style={{ color: 'var(--color-foreground)' }}>{card.jobCardNumber}</span>
                          {card.isSettled ? (
                            <span style={{ marginLeft: 6, fontSize: 10, padding: '1px 5px', borderRadius: 3, background: 'rgba(148, 163, 184, 0.2)', color: 'var(--color-muted-foreground)' }}>Settled</span>
                          ) : (
                            <span style={{ marginLeft: 6, fontSize: 10, padding: '1px 5px', borderRadius: 3, background: 'rgba(34, 197, 94, 0.2)', color: '#22c55e' }}>COMPLETED</span>
                          )}
                        </td>
                        <td style={{ padding: '6px 8px' }}>{card.operation}</td>
                        <td style={{ padding: '6px 8px' }}>{card.productName || card.orderNumber || 'Fine Jewellery'}</td>
                        <td style={{ padding: '6px 8px', textAlign: 'right' }}>
                          {card.eligibleWeight > 0 ? `${card.eligibleWeight} g` : `${card.completedQuantity || card.plannedQuantity} pcs`}
                        </td>
                        <td style={{ padding: '6px 8px', textAlign: 'right' }}>
                          {money(card.labourRate)} {card.labourRateType === 'PER_GRAM' ? '/g' : card.labourRateType === 'PER_PIECE' ? '/pc' : 'fixed'}
                        </td>
                        <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 600, color: '#c084fc' }}>
                          {money(card.estimatedLabour)}
                        </td>
                        <td style={{ padding: '6px 8px', textAlign: 'center' }}>
                          <span style={{ fontSize: 10, padding: '2px 6px', borderRadius: 4, background: 'rgba(34, 197, 94, 0.15)', color: '#22c55e', fontWeight: 600 }}>
                            QC PASSED
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ padding: 12, textAlign: 'center', fontSize: 12, color: 'var(--color-muted-foreground)', background: 'rgba(255,255,255,0.02)', borderRadius: 4 }}>
              ℹ️ No finished or completed works ready for settlement yet. Completed job cards will appear here automatically.
            </div>
          )}
        </div>
      )}

      {/* ONGOING WORKS SECTION (Appears whenever a worker is selected) */}
      {karigarId && (
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 12, display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)' }}>
                ⏳ Ongoing Works ({ongoingCards.length})
              </span>
              <span style={{ fontSize: 10.5, padding: '2px 6px', borderRadius: 4, background: 'rgba(59, 130, 246, 0.15)', color: '#60a5fa', fontWeight: 600 }}>
                Active on Bench
              </span>
            </div>
            {ongoingCards.length > 0 && (
              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                Est. in-progress value: {money(ongoingCards.reduce((sum, c) => sum + number(c.estimatedLabour), 0))}
              </span>
            )}
          </div>

          <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', lineHeight: 1.4 }}>
            ℹ️ Ongoing works are actively being processed on the bench. Once an operation stage is completed and passes QC, it will move to Finished Works and become eligible for payout.
          </div>

          {loadingCards ? (
            <div style={{ padding: 14, textAlign: 'center', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              Loading ongoing bench works…
            </div>
          ) : ongoingCards.length > 0 ? (
            <div style={{ maxHeight: 180, overflowY: 'auto', border: '1px solid var(--color-border)', borderRadius: 6 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
                    <th style={{ padding: '6px 8px', textAlign: 'left' }}>Job Card</th>
                    <th style={{ padding: '6px 8px', textAlign: 'left' }}>Operation</th>
                    <th style={{ padding: '6px 8px', textAlign: 'left' }}>Product / Order</th>
                    <th style={{ padding: '6px 8px', textAlign: 'right' }}>Planned Qty</th>
                    <th style={{ padding: '6px 8px', textAlign: 'right' }}>Metal in Custody</th>
                    <th style={{ padding: '6px 8px', textAlign: 'right' }}>Est. Labour</th>
                    <th style={{ padding: '6px 8px', textAlign: 'center' }}>Bench Status</th>
                  </tr>
                </thead>
                <tbody>
                  {ongoingCards.map(card => {
                    const statusColor = card.status === 'IN_PROGRESS' ? '#3b82f6' : card.status === 'ASSIGNED' ? '#a855f7' : '#f59e0b'
                    const statusBg = card.status === 'IN_PROGRESS' ? 'rgba(59, 130, 246, 0.15)' : card.status === 'ASSIGNED' ? 'rgba(168, 85, 247, 0.15)' : 'rgba(245, 158, 11, 0.15)'
                    return (
                      <tr key={card.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                        <td style={{ padding: '6px 8px', fontWeight: 600 }}>{card.jobCardNumber}</td>
                        <td style={{ padding: '6px 8px' }}>{card.operation}</td>
                        <td style={{ padding: '6px 8px' }}>{card.productName || card.orderNumber || 'Fine Jewellery'}</td>
                        <td style={{ padding: '6px 8px', textAlign: 'right' }}>{card.plannedQuantity} pcs</td>
                        <td style={{ padding: '6px 8px', textAlign: 'right', color: card.issuedWeight && card.issuedWeight > 0 ? '#eab308' : 'var(--color-muted-foreground)' }}>
                          {card.issuedWeight && card.issuedWeight > 0 ? `${card.issuedWeight} g issued` : 'Pending issue'}
                        </td>
                        <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 500 }}>
                          ~{money(card.estimatedLabour)}
                        </td>
                        <td style={{ padding: '6px 8px', textAlign: 'center' }}>
                          <span style={{ fontSize: 10, padding: '2px 6px', borderRadius: 4, background: statusBg, color: statusColor, fontWeight: 600 }}>
                            {card.status}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ padding: 12, textAlign: 'center', fontSize: 12, color: 'var(--color-muted-foreground)', background: 'rgba(255,255,255,0.02)', borderRadius: 4 }}>
              ℹ️ No ongoing works currently on the bench for this artisan.
            </div>
          )}
        </div>
      )}

      {/* CONTRACT WORKER WORKFLOW: Milestones & Percentage */}
      {category === 'CONTRACT_WORKER' && karigarId && (
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 12, display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <label style={{ fontSize: 12, fontWeight: 600 }}>Calculation Method:</label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, cursor: 'pointer' }}>
              <input
                type="radio"
                name="contractMode"
                value="PERCENTAGE"
                checked={contractMode === 'PERCENTAGE'}
                onChange={() => setContractMode('PERCENTAGE')}
              />
              Completion Percentage
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, cursor: 'pointer' }}>
              <input
                type="radio"
                name="contractMode"
                value="MILESTONE"
                checked={contractMode === 'MILESTONE'}
                onChange={() => setContractMode('MILESTONE')}
              />
              Milestone Breakdown
            </label>
          </div>

          {contractMode === 'PERCENTAGE' ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <Field label="Total Contract Amount (₹) *">
                <input
                  required
                  min="0"
                  step="0.01"
                  type="number"
                  style={input}
                  value={contractAmount}
                  onChange={e => setContractAmount(e.target.value)}
                />
              </Field>
              <Field label="Completion Percentage (%) *">
                <input
                  required
                  min="1"
                  max="100"
                  step="0.5"
                  type="number"
                  style={input}
                  value={completionPercentage}
                  onChange={e => setCompletionPercentage(e.target.value)}
                />
              </Field>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Check completed milestones to include in this settlement:</div>
              {milestones.map((m, idx) => (
                <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={m.completed}
                    onChange={e => {
                      const updated = [...milestones]
                      updated[idx].completed = e.target.checked
                      setMilestones(updated)
                    }}
                  />
                  <input
                    type="text"
                    style={{ ...input, flex: 2 }}
                    placeholder="Milestone description"
                    value={m.name}
                    onChange={e => {
                      const updated = [...milestones]
                      updated[idx].name = e.target.value
                      setMilestones(updated)
                    }}
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    style={{ ...input, flex: 1 }}
                    placeholder="Amount ₹"
                    value={m.amount}
                    onChange={e => {
                      const updated = [...milestones]
                      updated[idx].amount = Number(e.target.value)
                      setMilestones(updated)
                    }}
                  />
                  {milestones.length > 1 && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setMilestones(milestones.filter((_, i) => i !== idx))}
                      style={{ padding: '4px 8px' }}
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setMilestones([...milestones, { name: '', amount: 0, completed: true }])}
                style={{ width: 'fit-content' }}
              >
                + Add Milestone
              </button>
            </div>
          )}
        </div>
      )}

      {/* Adjustments & Deductions */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
        {category === 'EXTERNAL_ARTISAN' && (
          <Field label="Making Charges (₹)">
            <input min="0" step="0.01" type="number" style={input} value={makingCharges} onChange={e => setMakingCharges(e.target.value)} />
          </Field>
        )}
        <Field label="Advance Deduction (₹)">
          <input min="0" step="0.01" type="number" style={input} value={advance} onChange={e => setAdvance(e.target.value)} />
        </Field>
        <Field label="Scrap / Wastage Deduction (₹)">
          <input min="0" step="0.01" type="number" style={input} value={recovery} onChange={e => setRecovery(e.target.value)} />
        </Field>
        <Field label="Quality / Defect Deduction (₹)">
          <input min="0" step="0.01" type="number" style={input} value={qualityDeduction} onChange={e => setQualityDeduction(e.target.value)} />
        </Field>
      </div>

      <Field label="Settlement Notes / Remarks">
        <input style={input} placeholder="Optional notes regarding this settlement..." value={notes} onChange={e => setNotes(e.target.value)} />
      </Field>

      {/* Summary Box */}
      <div style={{ background: 'var(--color-muted)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
          <span>{category === 'EXTERNAL_ARTISAN' ? 'Gross Job Card Labour:' : 'Total Earned Contract Pay:'}</span>
          <strong>{money(grossLabour)}</strong>
        </div>
        {category === 'EXTERNAL_ARTISAN' && number(makingCharges) > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4, color: 'var(--color-foreground)' }}>
            <span>Making Charges:</span>
            <span>+{money(number(makingCharges))}</span>
          </div>
        )}
        {totalDeductions > 0 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4, color: 'hsl(var(--destructive))' }}>
            <span>Total Deductions:</span>
            <span>-{money(totalDeductions)}</span>
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15, fontWeight: 700, paddingTop: 6, borderTop: '1px solid var(--color-border)' }}>
          <span>Net Payable:</span>
          <span style={{ color: '#10b981' }}>{money(netPayable)}</span>
        </div>
      </div>

      <button
        className="btn btn-primary"
        disabled={saving || !karigarId || (category === 'EXTERNAL_ARTISAN' && finishedCards.length > 0 && selectedJobCards.length === 0)}
      >
        {saving ? 'Creating Settlement…' : `Confirm & Create Settlement (${money(netPayable)})`}
      </button>
    </form>
  )
}

function PaymentForm({ settlement, saving, onSubmit }: { settlement: Settlement; saving: boolean; onSubmit: (data: Record<string, unknown>) => void }) {
  const paid = settlement.payments.reduce((sum, payment) => sum + number(payment.amount), 0)
  const remaining = Math.max(0, number(settlement.netPayable) - paid)
  const [idempotencyKey] = useState(newIdempotencyKey)
  const [amount, setAmount] = useState(String(remaining))
  const [mode, setMode] = useState('BANK_TRANSFER')
  const [reference, setReference] = useState('')

  return (
    <form
      onSubmit={event => {
        event.preventDefault()
        onSubmit({
          idempotencyKey,
          paymentDate: toIsoDate(),
          paymentMode: mode,
          amount: Number(amount),
          reference: reference.trim() || undefined,
        })
      }}
      style={{ display: 'grid', gap: 12 }}
    >
      <div style={{ background: 'var(--color-muted)', border: '1px solid var(--color-border)', borderRadius: 6, padding: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
          <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Settlement:</span>
          <strong style={{ fontSize: 13 }}>{settlement.settlementNumber}</strong>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
          <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Worker:</span>
          <strong style={{ fontSize: 13 }}>{settlement.karigar.name}</strong>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
          <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Net Payable:</span>
          <span>{money(settlement.netPayable)}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
          <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Amount Already Paid:</span>
          <span>{money(paid)}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 6, borderTop: '1px solid var(--color-border)', fontWeight: 700 }}>
          <span>Outstanding Balance:</span>
          <span style={{ color: remaining > 0 ? 'hsl(var(--destructive))' : '#10b981' }}>{money(remaining)}</span>
        </div>
      </div>

      <Field label="Payment Amount (₹) *">
        <input
          required
          min="0.01"
          max={remaining}
          step="0.01"
          type="number"
          style={input}
          value={amount}
          onChange={event => setAmount(event.target.value)}
        />
      </Field>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <Field label="Payment Method *">
          <select style={input} value={mode} onChange={event => setMode(event.target.value)}>
            <option value="BANK_TRANSFER">Bank Transfer (NEFT/RTGS/IMPS)</option>
            <option value="CASH">Cash</option>
            <option value="UPI">UPI</option>
            <option value="CHEQUE">Cheque</option>
            <option value="OTHER">Other</option>
          </select>
        </Field>
        <Field label="Transaction Reference">
          <input
            style={input}
            placeholder="e.g. UTR / Cheque / Ref #"
            value={reference}
            onChange={event => setReference(event.target.value)}
          />
        </Field>
      </div>

      <button className="btn btn-primary" disabled={saving || Number(amount) <= 0 || Number(amount) > remaining}>
        {saving ? 'Recording Payment…' : `Record Payment of ${money(Number(amount) || 0)}`}
      </button>
    </form>
  )
}

function WastageLimitForm({ karigars, limits, initial, saving, onSubmit }: { karigars: KarigarItem[]; limits: WastageLimit[]; initial: WastageLimit | null; saving: boolean; onSubmit: (data: Record<string, unknown>) => void }) {
  const [karigarId, setKarigarId] = useState(initial?.karigarId ?? '')
  const [workerType, setWorkerType] = useState<'' | ArtisanType>(initial?.workerType ?? initial?.karigar?.artisanType ?? '')
  const [materialType, setMaterialType] = useState(initial?.materialType ?? '')
  const [purity, setPurity] = useState(initial?.purity ?? '')
  const [workType, setWorkType] = useState(initial?.workType ?? '')
  const [allowedPercent, setAllowedPercent] = useState(String(initial?.allowedPercent ?? 0))
  const [allowedWeight, setAllowedWeight] = useState(String(initial?.allowedWeight ?? ''))
  const [effectiveDate, setEffectiveDate] = useState(initial?.effectiveDate?.slice(0, 10) ?? toIsoDate())
  const [status, setStatus] = useState<'ACTIVE' | 'INACTIVE'>(initial?.status ?? 'ACTIVE')
  const [remarks, setRemarks] = useState(initial?.remarks ?? '')
  const purityOptions = purityOptionsForMaterial(materialType)
  const availablePurities = purity && !purityOptions.includes(purity) ? [...purityOptions, purity] : purityOptions
  const duplicate = status === 'ACTIVE' && limits.some(limit => {
    if (limit.id === initial?.id || (limit.status ?? (limit.isActive ? 'ACTIVE' : 'INACTIVE')) !== 'ACTIVE') return false
    return (limit.karigarId ?? '') === karigarId && (limit.workerType ?? '') === workerType &&
      (limit.materialType ?? '') === materialType && (limit.purity ?? '') === purity && (limit.workType ?? '') === workType
  })
  return <form onSubmit={event => {
    event.preventDefault()
    if (duplicate) return
    onSubmit({ karigarId: karigarId || null, workerType: workerType || null, materialType: materialType || null, purity: purity || null,
      workType: workType || null, allowedPercent: Number(allowedPercent),
      allowedWeight: allowedWeight ? Number(allowedWeight) : null,
      effectiveDate, status, isActive: status === 'ACTIVE', remarks: remarks || null })
  }} style={{ display: 'grid', gap: 12 }}>
    <Field label="Artisan (optional)"><select style={input} value={karigarId} onChange={event => {
      const selectedKarigarId = event.target.value
      setKarigarId(selectedKarigarId)
      const selectedKarigar = karigars.find(item => item.id === selectedKarigarId)
      setWorkerType(selectedKarigar?.artisanType ?? '')
    }}><option value="">All Artisans</option>{karigars.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
    <Field label="Worker type"><select style={input} disabled={Boolean(karigarId)} value={workerType} onChange={event => setWorkerType(event.target.value as '' | ArtisanType)}>
      <option value="">All worker types</option><option value="PERMANENT_EMPLOYEE">Permanent employee</option><option value="CONTRACT_WORKER">Contract worker</option><option value="EXTERNAL_ARTISAN">External artisan</option>
    </select></Field>
    <Field label="Material type"><select style={input} value={materialType} onChange={event => {
      const nextMaterial = event.target.value
      setMaterialType(nextMaterial)
      const nextPurities = purityOptionsForMaterial(nextMaterial)
      setPurity(purity && nextPurities.includes(purity) ? purity : nextMaterial === 'GEMSTONE' ? 'N/A' : nextMaterial ? getDefaultPurityForMetal(nextMaterial) : '')
    }}><option value="">All types</option><option>GOLD</option><option>SILVER</option><option>PLATINUM</option><option>PALLADIUM</option><option>DIAMOND</option><option>GEMSTONE</option></select></Field>
    <Field label="Purity"><select style={input} value={purity} onChange={event => setPurity(event.target.value)}>
      <option value="">All purities</option>{availablePurities.map(value => <option key={value} value={value}>{value}</option>)}
    </select></Field>
    <Field label="Work type / operation"><input style={input} value={workType} onChange={event => setWorkType(event.target.value)} /></Field>
    <p style={{ margin: '-6px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>The allowed fine weight is the higher of the percentage allowance and the optional fixed minimum; the two values are not added together.</p>
    <Field label="Allowed loss (%)"><input required min="0" max="100" step="0.001" type="number" style={input} value={allowedPercent} onChange={event => setAllowedPercent(event.target.value)} /></Field>
    <Field label="Absolute allowed fine weight (g, optional)"><input min="0" step="0.0001" type="number" style={input} value={allowedWeight} onChange={event => setAllowedWeight(event.target.value)} /></Field>
    <Field label="Effective date"><input required type="date" style={input} value={effectiveDate} onChange={event => setEffectiveDate(event.target.value)} /></Field>
    <Field label="Status"><select style={input} value={status} onChange={event => setStatus(event.target.value as 'ACTIVE' | 'INACTIVE')}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></Field>
    <Field label="Remarks"><textarea maxLength={1000} style={input} value={remarks} onChange={event => setRemarks(event.target.value)} /></Field>
    {duplicate && <p role="alert" style={{ margin: 0, color: 'var(--color-destructive, #dc2626)', fontSize: 12 }}>An active limit already exists for this exact scope. Edit that limit or deactivate it before adding another.</p>}
    <button className="btn btn-primary btn-sm" disabled={saving}>{saving ? 'Saving…' : 'Save limit'}</button>
  </form>
}

function WastageForm({ issues, saving, onSubmit }: { issues: MaterialMovement[]; saving: boolean; onSubmit: (data: Record<string, unknown>) => void }) {
  const [idempotencyKey] = useState(newIdempotencyKey)
  const [issueMovementId, setIssueMovementId] = useState('')
  const [reason, setReason] = useState('')
  const hasOpenIssues = issues.some(item => number(item.grossWeight) > 0)
  return <form onSubmit={event => { event.preventDefault(); if (!hasOpenIssues || !issueMovementId) return; onSubmit({ idempotencyKey, issueMovementId, reason }) }} style={{ display: 'grid', gap: 12 }}>
    <Field label="Material issue *"><select required style={input} value={issueMovementId} disabled={saving || !hasOpenIssues} onChange={event => setIssueMovementId(event.target.value)}><option value="">{hasOpenIssues ? 'Select issue' : 'No outstanding material issues'}</option>{issues.filter(item => number(item.grossWeight) > 0).map(issue => <option key={issue.id} value={issue.id}>{issue.transactionNumber} — {issue.karigar.name} — {weight(issue.grossWeight)}</option>)}</select></Field>
    <Field label="Reason / explanation *"><textarea required style={input} value={reason} onChange={event => setReason(event.target.value)} /></Field>
    {!hasOpenIssues && <p role="status" style={{ margin: 0, fontSize: 12, color: 'var(--color-muted-foreground)' }}>No open material issues were found. Record an issue to a Karigar in the Issued Metal & Stone Ledger tab before recording a loss.</p>}
    <p style={{ margin: 0, fontSize: 12, color: 'var(--color-muted-foreground)' }}>Record all recovered material using Record return first. Any remaining issued balance is recorded as loss and checked against the configured limit.</p>
    <button className="btn btn-primary btn-sm" disabled={saving || !hasOpenIssues}>{saving ? 'Saving…' : 'Record wastage'}</button>
  </form>
}

function WastageRecoveryForm({ record, saving, onSubmit }: {
  record: WastageRecord
  saving: boolean
  onSubmit: (data: Record<string, unknown>) => void
}) {
  const [idempotencyKey] = useState(newIdempotencyKey)
  const [quantity, setQuantity] = useState('')
  const [grossWeight, setGrossWeight] = useState('')
  const [netWeight, setNetWeight] = useState('')
  const [fineWeight, setFineWeight] = useState(String(record.excessLossFineWeight ?? 0))
  const [reason, setReason] = useState('')
  return <form onSubmit={event => {
    event.preventDefault()
    onSubmit({
      idempotencyKey,
      quantity: Number(quantity),
      unit: record.issueMovement.unit,
      grossWeight: Number(grossWeight),
      netWeight: Number(netWeight),
      fineWeight: Number(fineWeight),
      reason,
    })
  }} style={{ display: 'grid', gap: 12 }}>
    <p style={{ margin: 0, color: 'var(--color-muted-foreground)', fontSize: 12 }}>
      Recovery is weight-only and posts the returned material to shared inventory. Fine weight must equal the approved excess ({weight(record.excessLossFineWeight)}); no monetary deduction is created.
    </p>
    <Field label="Recovered quantity *"><input required min="0.0001" step="0.0001" type="number" style={input} value={quantity} onChange={event => setQuantity(event.target.value)} /></Field>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
      <Field label="Gross (g) *"><input required min="0" step="0.0001" type="number" style={input} value={grossWeight} onChange={event => setGrossWeight(event.target.value)} /></Field>
      <Field label="Net (g) *"><input required min="0" step="0.0001" type="number" style={input} value={netWeight} onChange={event => setNetWeight(event.target.value)} /></Field>
      <Field label="Fine (g) *"><input required min="0" step="0.0001" type="number" style={input} value={fineWeight} onChange={event => setFineWeight(event.target.value)} /></Field>
    </div>
    <Field label="Recovery remarks *"><textarea required maxLength={1000} style={input} value={reason} onChange={event => setReason(event.target.value)} /></Field>
    <button className="btn btn-primary btn-sm" disabled={saving}>{saving ? 'Posting…' : 'Confirm recovery'}</button>
  </form>
}
