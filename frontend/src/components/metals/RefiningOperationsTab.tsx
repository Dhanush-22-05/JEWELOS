import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Eye, Search, Download } from 'lucide-react'
import { toast } from 'sonner'
import { metalsApi, type MetalRefining } from '@/api/metalsApi'
import { StickyTableContainer } from '@/components/ui/StickyTableContainer'
import { sanitizeCSVValue, downloadCSV } from '@/utils/csvExport'
import { getStatusBadgeClass, getStatusDisplayLabel, refiningInputStyle } from './refiningConstants'

const TH_STYLE: React.CSSProperties = {
  padding: '10px 14px',
  fontSize: 11.5,
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.03em',
  color: 'var(--color-muted-foreground)',
  borderBottom: '1px solid var(--color-border)',
  background: 'var(--color-muted)',
  whiteSpace: 'nowrap',
  textAlign: 'left',
}

const TD_STYLE: React.CSSProperties = {
  padding: '10px 14px',
  fontSize: 12.5,
  borderBottom: '1px solid var(--color-border)',
  whiteSpace: 'nowrap',
}

type RefiningSubView = 'batches' | 'outstanding' | 'returns' | 'performance' | 'expenses'

const RECEIVABLE_STATUSES = new Set([
  'DISPATCHED',
  'RECEIVED_AT_REFINERY',
  'REFINING_IN_PROGRESS',
  'PARTIALLY_RETURNED',
  'RETURNED',
  'QUALITY_VERIFICATION',
  'RECONCILIATION_PENDING',
])

interface RefiningOperationsTabProps {
  refinings: MetalRefining[]
  isLoading: boolean
  onOpenSendModal: () => void
  onOpenReceiveModal: (batchId?: string) => void
  onOpenDetailsModal: (batch: MetalRefining) => void
}

export function RefiningOperationsTab({
  refinings,
  isLoading,
  onOpenSendModal,
  onOpenReceiveModal,
  onOpenDetailsModal,
}: RefiningOperationsTabProps) {
  const queryClient = useQueryClient()
  const [subView, setSubView] = useState<RefiningSubView>('batches')
  const [metalFilter, setMetalFilter] = useState<string>('')
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [search, setSearch] = useState<string>('')

  const { data: reportData } = useQuery({
    queryKey: ['refining-reports', metalFilter, statusFilter, search],
    queryFn: () =>
      metalsApi.getRefiningReports({
        metalType: metalFilter || undefined,
        status: statusFilter || undefined,
        search: search.trim() || undefined,
      }),
    refetchOnMount: 'always',
    retry: false,
  })

  // Fallback locally from `refinings` prop when API mock/test omits `/reports`
  const displayBatches = useMemo(() => {
    const source = reportData?.batches ?? refinings
    const q = search.toLowerCase().trim()
    return source.filter((b) => {
      if (metalFilter && b.metalType !== metalFilter) return false
      if (statusFilter && b.status !== statusFilter) return false
      if (q) {
        const hit =
          b.refiningNumber.toLowerCase().includes(q) ||
          (b.refinerVendorName && b.refinerVendorName.toLowerCase().includes(q)) ||
          (b.challanNumber && b.challanNumber.toLowerCase().includes(q))
        if (!hit) return false
      }
      return true
    })
  }, [reportData, refinings, metalFilter, statusFilter, search])

  const summary = useMemo(() => {
    if (reportData?.summary) return reportData.summary
    let activeBatches = 0
    let outstandingFineWeight = 0
    let outstandingNetWeight = 0
    let dispatchedFine = 0
    let returnedFine = 0
    let totalExpenses = 0
    for (const b of refinings) {
      if (b.status !== 'CANCELLED' && b.status !== 'REJECTED') {
        if (b.status !== 'COMPLETED') activeBatches += 1
        outstandingFineWeight += Number(b.outstandingFineWeight || 0)
        outstandingNetWeight += Number(b.outstandingNetWeight || 0)
        dispatchedFine += Number(b.inputFineWeight || 0)
        returnedFine += Number(b.outputFineWeight || 0)
        totalExpenses += Number(b.totalRefiningCost || 0)
      }
    }
    return {
      totalBatches: refinings.length,
      activeBatches,
      completedBatches: refinings.filter((r) => r.status === 'COMPLETED').length,
      outstandingNetWeight,
      outstandingFineWeight,
      totalDispatchedFine: dispatchedFine,
      totalReturnedFine: returnedFine,
      avgRecoveryPercentage: dispatchedFine > 0 ? Number(((returnedFine / dispatchedFine) * 100).toFixed(2)) : 0,
      totalLossWeight: Math.max(0, dispatchedFine - returnedFine),
      totalExpenses,
    }
  }, [reportData, refinings])

  const receivableCount = displayBatches.filter((b) => RECEIVABLE_STATUSES.has(b.status)).length

  const handleExportCsv = () => {
    let headers: string[] = []
    let rows: string[][] = []

    if (subView === 'batches' || subView === 'outstanding') {
      const target =
        subView === 'outstanding'
          ? reportData?.outstandingBatches ?? displayBatches.filter((b) => RECEIVABLE_STATUSES.has(b.status))
          : displayBatches
      headers = [
        'Refining #',
        'Date',
        'Metal',
        'Input Purity',
        'Dispatched Net (g)',
        'Dispatched Fine (g)',
        'Target Purity',
        'Returned Net (g)',
        'Returned Fine (g)',
        'Outstanding Fine (g)',
        'Recovery %',
        'Refinery Vendor',
        'Status',
      ]
      rows = target.map((b) => [
        b.refiningNumber,
        new Date(b.refiningDate || b.createdAt).toLocaleDateString('en-IN'),
        b.metalType,
        b.inputPurity,
        Number(b.inputNetWeight).toFixed(4),
        Number(b.inputFineWeight).toFixed(4),
        b.targetPurity,
        Number(b.outputNetWeight).toFixed(4),
        Number(b.outputFineWeight).toFixed(4),
        Number(b.outstandingFineWeight || 0).toFixed(4),
        Number(b.recoveryPercentage).toFixed(2),
        b.refinerVendorName || b.supplier?.name || 'Standard Refinery',
        b.status,
      ])
    } else if (subView === 'returns') {
      const target = reportData?.returnsAudit || []
      headers = [
        'Return #',
        'Batch #',
        'Return Date',
        'Metal',
        'Input Purity',
        'Actual Purity',
        'Form',
        'Returned Net (g)',
        'Returned Fine (g)',
        'Stock Item Code',
        'Receiving Vault & Bin',
        'Verified By',
      ]
      rows = target.map((r) => [
        r.returnNumber,
        r.refiningNumber,
        new Date(r.actualReturnDate).toLocaleDateString('en-IN'),
        r.metalType,
        r.inputPurity,
        r.actualPurity,
        r.returnedMetalForm,
        Number(r.returnedNetWeight).toFixed(4),
        Number(r.returnedFineWeight).toFixed(4),
        r.outputItemCode || '',
        `${r.receivingWarehouse?.name || 'Vault'}${r.receivingLocation?.bin ? ` (${r.receivingLocation.bin})` : ''}`,
        r.verifiedByName || r.receivedByName || '',
      ])
    } else if (subView === 'performance') {
      const target = reportData?.refineryPerformance || []
      headers = ['Vendor', 'Batches', 'Completed', 'Dispatched Fine (g)', 'Returned Fine (g)', 'Fine Loss (g)', 'Avg Recovery %', 'Total Cost']
      rows = target.map((v) => [
        v.vendorName,
        String(v.batchCount),
        String(v.completedCount),
        v.dispatchedFineWeight.toFixed(4),
        v.returnedFineWeight.toFixed(4),
        v.lossFineWeight.toFixed(4),
        v.avgRecoveryPercentage.toFixed(2),
        v.totalCost.toFixed(2),
      ])
    } else {
      const target = reportData?.expenseLedger || []
      headers = ['Batch #', 'Vendor', 'Invoice #', 'Service', 'Labour & Other', 'Transport', 'Tax / GST', 'Total Cost', 'Payment Status', 'Accounting Posted']
      rows = target.map((ex) => [
        ex.refiningNumber,
        ex.vendorName,
        ex.vendorInvoiceNumber || '',
        ex.serviceCharge.toFixed(2),
        (ex.labourCharges + ex.otherExpenses).toFixed(2),
        ex.transportCharges.toFixed(2),
        ex.taxAmount.toFixed(2),
        ex.totalRefiningCost.toFixed(2),
        ex.paymentStatus,
        ex.accountingPosted ? 'YES' : 'NO',
      ])
    }

    if (rows.length === 0) {
      toast.info('No rows available to export for this view.')
      return
    }
    const csvLines = [
      headers.map((h) => sanitizeCSVValue(h)).join(','),
      ...rows.map((r) => r.map((c) => sanitizeCSVValue(c)).join(',')),
    ].join('\n')
    downloadCSV(`refining_${subView}_${new Date().toISOString().slice(0, 10)}.csv`, csvLines)
    toast.success(`Exported refining ${subView} report to CSV.`)
  }

  return (
    <div role="tabpanel" aria-labelledby="metals-tab-refining" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Summary KPI Strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: 10,
        }}
      >
        <div style={{ padding: '12px 14px', borderRadius: 8, border: '1px solid var(--color-border)', background: 'var(--color-card)' }}>
          <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Active Refining Batches</div>
          <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>{summary.activeBatches}</div>
        </div>
        <div style={{ padding: '12px 14px', borderRadius: 8, border: '1px solid var(--color-border)', background: 'var(--color-card)' }}>
          <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Outstanding at Refineries</div>
          <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4, color: 'hsl(var(--primary))' }}>
            {summary.outstandingFineWeight.toFixed(3)} g <span style={{ fontSize: 12, fontWeight: 500 }}>fine</span>
          </div>
        </div>
        <div style={{ padding: '12px 14px', borderRadius: 8, border: '1px solid var(--color-border)', background: 'var(--color-card)' }}>
          <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Weighted Avg Recovery</div>
          <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4, color: '#16a34a' }}>
            {summary.avgRecoveryPercentage.toFixed(2)}%
          </div>
        </div>
        <div style={{ padding: '12px 14px', borderRadius: 8, border: '1px solid var(--color-border)', background: 'var(--color-card)' }}>
          <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Total Refining Expenses</div>
          <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>
            ₹{summary.totalExpenses.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      {/* Sub-Views & Search Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
          padding: '10px 12px',
          borderRadius: 8,
          border: '1px solid var(--color-border)',
          background: 'var(--color-card)',
        }}
      >
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {(
            [
              { id: 'batches', label: `All Batches (${displayBatches.length})` },
              { id: 'outstanding', label: `Outstanding (${reportData?.outstandingBatches?.length ?? receivableCount})` },
              { id: 'returns', label: `Returns & Purity (${reportData?.returnsAudit?.length ?? 0})` },
              { id: 'performance', label: `Refinery Performance` },
              { id: 'expenses', label: `Expenses & Ledger` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubView(tab.id)}
              style={{
                padding: '5px 10px',
                borderRadius: 6,
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
                border: '1px solid var(--color-border)',
                background: subView === tab.id ? 'hsl(var(--primary))' : 'transparent',
                color: subView === tab.id ? '#fff' : 'var(--color-foreground)',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ position: 'relative', width: 210 }}>
            <Search size={13} style={{ position: 'absolute', left: 9, top: 9, color: 'var(--color-muted-foreground)' }} />
            <input
              type="text"
              aria-label="Search refining batches"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Batch #, Vendor, Challan..."
              style={{ ...refiningInputStyle, paddingLeft: 28, fontSize: 12 }}
            />
          </div>

          <select
            aria-label="Filter refining by metal"
            value={metalFilter}
            onChange={(e) => setMetalFilter(e.target.value)}
            style={{ ...refiningInputStyle, width: 'auto', fontSize: 12 }}
          >
            <option value="">All Metals</option>
            <option value="GOLD">Gold</option>
            <option value="SILVER">Silver</option>
            <option value="PLATINUM">Platinum</option>
          </select>

          <select
            aria-label="Filter refining by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{ ...refiningInputStyle, width: 'auto', fontSize: 12 }}
          >
            <option value="">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="PENDING_APPROVAL">Pending Approval</option>
            <option value="APPROVED">Approved</option>
            <option value="READY_FOR_DISPATCH">Ready for Dispatch</option>
            <option value="DISPATCHED">Dispatched</option>
            <option value="RECEIVED_AT_REFINERY">Received at Refinery</option>
            <option value="REFINING_IN_PROGRESS">Refining in Progress</option>
            <option value="PARTIALLY_RETURNED">Partially Returned</option>
            <option value="RETURNED">Returned</option>
            <option value="QUALITY_VERIFICATION">Quality Verification</option>
            <option value="RECONCILIATION_PENDING">Reconciliation Pending</option>
            <option value="COMPLETED">Completed</option>
            <option value="REJECTED">Rejected</option>
            <option value="CANCELLED">Cancelled</option>
          </select>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleExportCsv}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}
          >
            <Download size={13} /> Export CSV
          </button>
        </div>
      </div>

      {/* Main Content Table */}
      <div
        data-testid="metal-refining-table-region"
        role="region"
        aria-label="Refining operations"
        className="metals-table-card"
      >
        <StickyTableContainer
          maxHeight="none"
          scrollbarLabel="Refining operations table horizontal scrollbar"
          hideNativeScrollbar
          style={{ border: 'none', borderRadius: 0, background: 'transparent' }}
        >
          {(subView === 'batches' || subView === 'outstanding') && (
            <table className="metals-table" style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={TH_STYLE}>Refining #</th>
                  <th style={TH_STYLE}>Date</th>
                  <th style={TH_STYLE}>Metal</th>
                  <th style={TH_STYLE}>Input Purity</th>
                  <th style={{ ...TH_STYLE, textAlign: 'right' }}>Dispatched Net</th>
                  <th style={TH_STYLE}>Target Purity</th>
                  <th style={{ ...TH_STYLE, textAlign: 'right' }}>Returned Net</th>
                  <th style={{ ...TH_STYLE, textAlign: 'right' }}>Outstanding Fine</th>
                  <th style={{ ...TH_STYLE, textAlign: 'right' }}>Recovery %</th>
                  <th style={TH_STYLE}>Refiner Vendor</th>
                  <th style={TH_STYLE}>Status</th>
                  <th style={{ ...TH_STYLE, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr>
                    <td colSpan={12} style={{ ...TD_STYLE, textAlign: 'center', padding: 32 }}>
                      Loading refining batches...
                    </td>
                  </tr>
                ) : (subView === 'outstanding' ? reportData?.outstandingBatches ?? displayBatches.filter((b) => RECEIVABLE_STATUSES.has(b.status)) : displayBatches).length === 0 ? (
                  <tr>
                    <td colSpan={12} style={{ ...TD_STYLE, textAlign: 'center', padding: 32, color: 'var(--color-muted-foreground)' }}>
                      No refining batches found matching current filters.{' '}
                      <button
                        type="button"
                        onClick={onOpenSendModal}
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
                        Create Refining Batch
                      </button>
                    </td>
                  </tr>
                ) : (
                  (subView === 'outstanding'
                    ? reportData?.outstandingBatches ?? displayBatches.filter((b) => RECEIVABLE_STATUSES.has(b.status))
                    : displayBatches
                  ).map((ref) => (
                    <tr key={ref.id}>
                      <td style={{ ...TD_STYLE, fontWeight: 700 }}>
                        <button
                          type="button"
                          onClick={() => onOpenDetailsModal(ref)}
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            fontFamily: 'monospace',
                            fontWeight: 700,
                            color: 'hsl(var(--primary))',
                            cursor: 'pointer',
                            textDecoration: 'underline',
                          }}
                        >
                          {ref.refiningNumber}
                        </button>
                      </td>
                      <td style={TD_STYLE}>{new Date(ref.refiningDate || ref.createdAt).toLocaleDateString('en-IN')}</td>
                      <td style={TD_STYLE}>{ref.metalType}</td>
                      <td style={TD_STYLE}>{ref.inputPurity}</td>
                      <td style={{ ...TD_STYLE, textAlign: 'right' }}>{Number(ref.inputNetWeight).toFixed(3)} g</td>
                      <td style={TD_STYLE}>{ref.targetPurity}</td>
                      <td style={{ ...TD_STYLE, textAlign: 'right', fontWeight: 600 }}>{Number(ref.outputNetWeight).toFixed(3)} g</td>
                      <td style={{ ...TD_STYLE, textAlign: 'right' }}>{Number(ref.outstandingFineWeight || 0).toFixed(3)} g</td>
                      <td style={{ ...TD_STYLE, textAlign: 'right', fontWeight: 700, color: Number(ref.recoveryPercentage) > 100 ? '#d97706' : '#10b981' }}>
                        {Number(ref.recoveryPercentage).toFixed(2)}%
                      </td>
                      <td style={TD_STYLE}>{ref.refinerVendorName || ref.supplier?.name || 'Standard Refinery'}</td>
                      <td style={TD_STYLE}>
                        <span className={getStatusBadgeClass(ref.status)}>{getStatusDisplayLabel(ref.status)}</span>
                      </td>
                      <td style={{ ...TD_STYLE, textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          {RECEIVABLE_STATUSES.has(ref.status) && ref.batchType !== 'DIRECT' && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => onOpenReceiveModal(ref.id)}
                              style={{ fontSize: 11, padding: '2px 8px' }}
                            >
                              Receive
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => onOpenDetailsModal(ref)}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, padding: '2px 8px' }}
                          >
                            <Eye size={11} /> Details
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {subView === 'returns' && (
            <table className="metals-table" style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={TH_STYLE}>Return #</th>
                  <th style={TH_STYLE}>Batch #</th>
                  <th style={TH_STYLE}>Return Date</th>
                  <th style={TH_STYLE}>Metal</th>
                  <th style={TH_STYLE}>Input → Actual Purity</th>
                  <th style={{ ...TH_STYLE, textAlign: 'right' }}>Returned Net</th>
                  <th style={{ ...TH_STYLE, textAlign: 'right' }}>Returned Fine</th>
                  <th style={{ ...TH_STYLE, textAlign: 'right' }}>Batch Recovery %</th>
                  <th style={TH_STYLE}>Stock Item Code</th>
                  <th style={TH_STYLE}>Receiving Vault & Bin</th>
                  <th style={TH_STYLE}>Verified By</th>
                </tr>
              </thead>
              <tbody>
                {!reportData?.returnsAudit?.length ? (
                  <tr>
                    <td colSpan={11} style={{ ...TD_STYLE, textAlign: 'center', padding: 32, color: 'var(--color-muted-foreground)' }}>
                      No refined metal return receipts recorded yet.
                    </td>
                  </tr>
                ) : (
                  reportData.returnsAudit.map((r) => (
                    <tr key={r.id}>
                      <td style={{ ...TD_STYLE, fontFamily: 'monospace', fontWeight: 700 }}>{r.returnNumber}</td>
                      <td style={{ ...TD_STYLE, fontFamily: 'monospace', color: 'hsl(var(--primary))' }}>{r.refiningNumber}</td>
                      <td style={TD_STYLE}>{new Date(r.actualReturnDate).toLocaleDateString('en-IN')}</td>
                      <td style={TD_STYLE}>{r.metalType}</td>
                      <td style={TD_STYLE}>
                        {r.inputPurity} → <strong>{r.actualPurity}</strong> ({r.returnedMetalForm})
                      </td>
                      <td style={{ ...TD_STYLE, textAlign: 'right', fontWeight: 600 }}>{Number(r.returnedNetWeight).toFixed(3)} g</td>
                      <td style={{ ...TD_STYLE, textAlign: 'right' }}>{Number(r.returnedFineWeight).toFixed(3)} g</td>
                      <td style={{ ...TD_STYLE, textAlign: 'right', fontWeight: 700, color: '#16a34a' }}>
                        {Number(r.batchRecoveryPct || 0).toFixed(2)}%
                      </td>
                      <td style={{ ...TD_STYLE, fontFamily: 'monospace' }}>{r.outputItemCode}</td>
                      <td style={TD_STYLE}>
                        {r.receivingWarehouse?.name || 'Vault'}
                        {r.receivingLocation?.bin ? ` (${r.receivingLocation.bin})` : ''}
                      </td>
                      <td style={TD_STYLE}>{r.verifiedByName || r.receivedByName || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {subView === 'performance' && (
            <table className="metals-table" style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={TH_STYLE}>Refinery / Vendor</th>
                  <th style={{ ...TH_STYLE, textAlign: 'right' }}>Batches</th>
                  <th style={{ ...TH_STYLE, textAlign: 'right' }}>Completed</th>
                  <th style={{ ...TH_STYLE, textAlign: 'right' }}>Dispatched Fine</th>
                  <th style={{ ...TH_STYLE, textAlign: 'right' }}>Returned Fine</th>
                  <th style={{ ...TH_STYLE, textAlign: 'right' }}>Fine Loss</th>
                  <th style={{ ...TH_STYLE, textAlign: 'right' }}>Avg Recovery %</th>
                  <th style={{ ...TH_STYLE, textAlign: 'right' }}>Total Charges</th>
                </tr>
              </thead>
              <tbody>
                {!reportData?.refineryPerformance?.length ? (
                  <tr>
                    <td colSpan={8} style={{ ...TD_STYLE, textAlign: 'center', padding: 32, color: 'var(--color-muted-foreground)' }}>
                      No vendor performance data recorded yet.
                    </td>
                  </tr>
                ) : (
                  reportData.refineryPerformance.map((vp) => (
                    <tr key={vp.vendorName}>
                      <td style={{ ...TD_STYLE, fontWeight: 600 }}>{vp.vendorName}</td>
                      <td style={{ ...TD_STYLE, textAlign: 'right' }}>{vp.batchCount}</td>
                      <td style={{ ...TD_STYLE, textAlign: 'right' }}>{vp.completedCount}</td>
                      <td style={{ ...TD_STYLE, textAlign: 'right' }}>{vp.dispatchedFineWeight.toFixed(3)} g</td>
                      <td style={{ ...TD_STYLE, textAlign: 'right', fontWeight: 600 }}>{vp.returnedFineWeight.toFixed(3)} g</td>
                      <td style={{ ...TD_STYLE, textAlign: 'right', color: '#dc2626' }}>{vp.lossFineWeight.toFixed(3)} g</td>
                      <td style={{ ...TD_STYLE, textAlign: 'right', fontWeight: 700, color: '#16a34a' }}>{vp.avgRecoveryPercentage.toFixed(2)}%</td>
                      <td style={{ ...TD_STYLE, textAlign: 'right' }}>₹{vp.totalCost.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {subView === 'expenses' && (
            <table className="metals-table" style={{ width: 'max-content', minWidth: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={TH_STYLE}>Batch #</th>
                  <th style={TH_STYLE}>Vendor</th>
                  <th style={TH_STYLE}>Invoice #</th>
                  <th style={{ ...TH_STYLE, textAlign: 'right' }}>Service</th>
                  <th style={{ ...TH_STYLE, textAlign: 'right' }}>Labour & Other</th>
                  <th style={{ ...TH_STYLE, textAlign: 'right' }}>Transport</th>
                  <th style={{ ...TH_STYLE, textAlign: 'right' }}>Tax / GST</th>
                  <th style={{ ...TH_STYLE, textAlign: 'right' }}>Total Cost</th>
                  <th style={TH_STYLE}>Payment</th>
                  <th style={TH_STYLE}>Accounting</th>
                </tr>
              </thead>
              <tbody>
                {!reportData?.expenseLedger?.length ? (
                  <tr>
                    <td colSpan={10} style={{ ...TD_STYLE, textAlign: 'center', padding: 32, color: 'var(--color-muted-foreground)' }}>
                      No refining expense vouchers recorded yet.
                    </td>
                  </tr>
                ) : (
                  reportData.expenseLedger.map((ex) => (
                    <tr key={ex.id}>
                      <td style={{ ...TD_STYLE, fontFamily: 'monospace', fontWeight: 700, color: 'hsl(var(--primary))' }}>{ex.refiningNumber}</td>
                      <td style={TD_STYLE}>{ex.vendorName}</td>
                      <td style={TD_STYLE}>{ex.vendorInvoiceNumber || '—'}</td>
                      <td style={{ ...TD_STYLE, textAlign: 'right' }}>₹{ex.serviceCharge.toFixed(2)}</td>
                      <td style={{ ...TD_STYLE, textAlign: 'right' }}>₹{(ex.labourCharges + ex.otherExpenses).toFixed(2)}</td>
                      <td style={{ ...TD_STYLE, textAlign: 'right' }}>₹{ex.transportCharges.toFixed(2)}</td>
                      <td style={{ ...TD_STYLE, textAlign: 'right' }}>₹{ex.taxAmount.toFixed(2)}</td>
                      <td style={{ ...TD_STYLE, textAlign: 'right', fontWeight: 700 }}>₹{ex.totalRefiningCost.toFixed(2)}</td>
                      <td style={TD_STYLE}>{ex.paymentStatus}</td>
                      <td style={TD_STYLE}>
                        {ex.accountingPosted ? (
                          <span className="refining-status-badge refining-status-badge--completed">Posted</span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: 11, padding: '2px 8px' }}
                            onClick={async () => {
                              await metalsApi.postRefiningAccounting(ex.id, {})
                              queryClient.invalidateQueries({ queryKey: ['refining-reports'] })
                            }}
                          >
                            Post GL
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </StickyTableContainer>
      </div>
    </div>
  )
}
