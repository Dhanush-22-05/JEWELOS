import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  Download,
  FileText,
  Upload,
  Send,
  PackageCheck,
  XCircle,
  ShieldAlert,
  BookOpen,
  Maximize2,
  ArrowLeft,
} from 'lucide-react'
import { toast } from 'sonner'
import { metalsApi, type MetalRefining } from '@/api/metalsApi'
import { RefiningDialogShell } from './RefiningDialogShell'
import {
  getStatusBadgeClass,
  getStatusDisplayLabel,
  refiningInputStyle,
} from './refiningConstants'

interface RefiningDetailsContentProps {
  batchId: string
  initialBatch?: MetalRefining
  onClose?: () => void
  onBack?: () => void
  onOpenFullPage?: (refiningNumber: string) => void
  onOpenReceive: (batch: MetalRefining) => void
  onOpenTraceability?: (refiningNumber: string) => void
  onUpdated: () => void
  isFullPage?: boolean
}

const PROGRESS_MILESTONES = [
  { key: 'DRAFT', label: 'Draft / Approval' },
  { key: 'APPROVED', label: 'Approved / Ready' },
  { key: 'DISPATCHED', label: 'Dispatched' },
  { key: 'REFINING_IN_PROGRESS', label: 'At Refinery' },
  { key: 'RETURNED', label: 'Returned / QC' },
  { key: 'COMPLETED', label: 'Completed' },
]

function resolveMilestoneIndex(status: string): number {
  switch (status) {
    case 'DRAFT':
    case 'PENDING_APPROVAL':
      return 0
    case 'APPROVED':
    case 'READY_FOR_DISPATCH':
      return 1
    case 'DISPATCHED':
      return 2
    case 'RECEIVED_AT_REFINERY':
    case 'REFINING_IN_PROGRESS':
      return 3
    case 'PARTIALLY_RETURNED':
    case 'RETURNED':
    case 'QUALITY_VERIFICATION':
    case 'RECONCILIATION_PENDING':
      return 4
    case 'COMPLETED':
      return 5
    default:
      return -1
  }
}

export function RefiningDetailsContent({
  batchId,
  initialBatch,
  onClose,
  onBack,
  onOpenFullPage,
  onOpenReceive,
  onOpenTraceability,
  onUpdated,
  isFullPage = false,
}: RefiningDetailsContentProps) {
  const queryClient = useQueryClient()

  const { data: batch = initialBatch, isLoading, refetch } = useQuery({
    queryKey: ['refining-batch-details', batchId],
    queryFn: () => metalsApi.getRefiningBatchDetails(batchId),
  })

  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [closePanelOpen, setClosePanelOpen] = useState(false)
  const [lossExplanation, setLossExplanation] = useState('')
  const [cancelPanelOpen, setCancelPanelOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [rejectPanelOpen, setRejectPanelOpen] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [uploadDocType, setUploadDocType] = useState('ASSAY_CERTIFICATE')

  const refreshAll = async () => {
    await Promise.all([
      refetch(),
      queryClient.invalidateQueries({ queryKey: ['metal-refinings'], refetchType: 'all' }),
      queryClient.invalidateQueries({ queryKey: ['refining-reports'], refetchType: 'all' }),
      queryClient.invalidateQueries({ queryKey: ['eligible-refining-stock'], refetchType: 'all' }),
      queryClient.invalidateQueries({ queryKey: ['inventory'], refetchType: 'all' }),
    ])
    onUpdated()
  }

  const runAction = async (key: string, fn: () => Promise<any>, successMsg: string) => {
    try {
      setBusyAction(key)
      await fn()
      toast.success(successMsg)
      await refreshAll()
    } catch (err: any) {
      toast.error(err?.message || 'Action failed.')
    } finally {
      setBusyAction(null)
    }
  }

  if (isLoading && !batch) {
    return <div style={{ padding: 28, textAlign: 'center', fontSize: 13 }}>Loading batch details...</div>
  }

  if (!batch) {
    return (
      <div style={{ padding: 28, textAlign: 'center', fontSize: 13 }}>
        Batch not found.
        {onBack && (
          <div style={{ marginTop: 10 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onBack}>
              Back to Refining Operations
            </button>
          </div>
        )}
      </div>
    )
  }

  const curIdx = resolveMilestoneIndex(batch.status)
  const isWorkflow = batch.batchType !== 'DIRECT'
  const canReceive =
    isWorkflow &&
    [
      'DISPATCHED',
      'RECEIVED_AT_REFINERY',
      'REFINING_IN_PROGRESS',
      'PARTIALLY_RETURNED',
      'RETURNED',
      'QUALITY_VERIFICATION',
      'RECONCILIATION_PENDING',
    ].includes(batch.status)
  const canClose =
    isWorkflow &&
    [
      'DISPATCHED',
      'RECEIVED_AT_REFINERY',
      'REFINING_IN_PROGRESS',
      'PARTIALLY_RETURNED',
      'RETURNED',
      'QUALITY_VERIFICATION',
      'RECONCILIATION_PENDING',
    ].includes(batch.status)
  const canCancel = isWorkflow && !['COMPLETED', 'CANCELLED', 'REJECTED'].includes(batch.status) && (batch.returns?.length || 0) === 0
  const canReject = isWorkflow && ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'READY_FOR_DISPATCH'].includes(batch.status)
  const canDispatch = isWorkflow && ['DRAFT', 'APPROVED', 'READY_FOR_DISPATCH'].includes(batch.status)
  const totalCost = Number(batch.totalRefiningCost || 0)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Top Bar / Full-Page Header */}
      {isFullPage && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            padding: '12px 16px',
            borderRadius: 10,
            border: '1px solid var(--color-border)',
            background: 'var(--color-card)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {onBack && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onBack}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <ArrowLeft size={13} /> Back to Refining
              </button>
            )}
            <div>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>
                {batch.refiningNumber} — {batch.metalType} Refining Batch
              </h2>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                Refinery: {batch.refinerVendorName || batch.supplier?.name || 'Not Assigned'} • Created{' '}
                {new Date(batch.createdAt).toLocaleDateString('en-IN')}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Header Status & Primary Actions */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className={getStatusBadgeClass(batch.status)}>{getStatusDisplayLabel(batch.status)}</span>
          {batch.priority && (
            <span style={{ fontSize: 11.5, padding: '2px 8px', borderRadius: 6, background: 'var(--color-muted)', fontWeight: 600 }}>
              Priority: {batch.priority}
            </span>
          )}
          {batch.challanNumber && (
            <span style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
              Challan: <strong>{batch.challanNumber}</strong>
            </span>
          )}
          {batch.sealNumber && (
            <span style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
              Seal: <strong>{batch.sealNumber}</strong>
            </span>
          )}
          {batch.rejectionReason && (
            <span style={{ fontSize: 11.5, color: 'hsl(var(--destructive))', fontWeight: 600 }}>
              Rejected: {batch.rejectionReason}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {!isFullPage && onOpenFullPage && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onOpenFullPage(batch.refiningNumber)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <Maximize2 size={12} /> Full Page View
            </button>
          )}
          {onOpenTraceability && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onOpenTraceability(batch.refiningNumber)}>
              Traceability Lineage
            </button>
          )}
          {canDispatch && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busyAction !== null}
              onClick={() =>
                void runAction(
                  'dispatch',
                  () => metalsApi.dispatchRefiningBatch(batch.id, {}),
                  `${batch.refiningNumber} dispatched to refinery.`
                )
              }
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <Send size={13} /> Dispatch to Refinery
            </button>
          )}
          {canReceive && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onOpenReceive(batch)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <PackageCheck size={13} /> Receive Refined Metal
            </button>
          )}
        </div>
      </div>

      {/* Milestone Progress Bar */}
      {curIdx >= 0 && (
        <div
          aria-label="Refining workflow progress"
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${PROGRESS_MILESTONES.length}, minmax(90px, 1fr))`,
            gap: 6,
            overflowX: 'auto',
          }}
        >
          {PROGRESS_MILESTONES.map((step, idx) => {
            const done = idx <= curIdx
            return (
              <div
                key={step.key}
                style={{
                  padding: '6px 8px',
                  borderRadius: 6,
                  fontSize: 11,
                  fontWeight: 600,
                  textAlign: 'center',
                  border: '1px solid var(--color-border)',
                  background: done ? 'color-mix(in srgb, hsl(var(--primary)) 16%, transparent)' : 'var(--color-card)',
                  color: done ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                }}
              >
                {step.label}
              </div>
            )
          })}
        </div>
      )}

      {/* Key Recovery, Purity & Loss Metrics */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
          gap: 10,
          padding: 12,
          borderRadius: 8,
          background: 'var(--color-muted)',
          border: '1px solid var(--color-border)',
          fontSize: 12,
        }}
      >
        <div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Dispatched Net / Fine</div>
          <strong>{Number(batch.inputNetWeight).toFixed(3)}g</strong>{' '}
          <span style={{ color: 'var(--color-muted-foreground)' }}>({Number(batch.inputFineWeight).toFixed(3)}g • {batch.inputPurity})</span>
        </div>
        <div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Expected Return</div>
          <strong>{Number(batch.expectedOutputWeight || 0).toFixed(3)}g</strong>{' '}
          <span style={{ color: 'var(--color-muted-foreground)' }}>({batch.targetPurity})</span>
        </div>
        <div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Actual Returned</div>
          <strong style={{ color: '#16a34a' }}>{Number(batch.outputNetWeight).toFixed(3)}g</strong>{' '}
          <span style={{ color: 'var(--color-muted-foreground)' }}>({Number(batch.outputFineWeight).toFixed(3)}g fine)</span>
        </div>
        <div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Outstanding</div>
          <strong>{Number(batch.outstandingNetWeight || 0).toFixed(3)}g net</strong>{' '}
          <span style={{ color: 'var(--color-muted-foreground)' }}>({Number(batch.outstandingFineWeight || 0).toFixed(3)}g fine)</span>
        </div>
        <div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Fine Recovery %</div>
          <strong>{Number(batch.recoveryPercentage).toFixed(2)}%</strong>
        </div>
        <div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Fine Loss / Phys Diff</div>
          <strong style={{ color: Number(batch.refiningLossWeight || 0) > 0 ? '#dc2626' : 'inherit' }}>
            {Number(batch.refiningLossWeight || 0).toFixed(3)}g
          </strong>{' '}
          <span style={{ color: 'var(--color-muted-foreground)' }}>/ {Number(batch.physicalWeightDiff || 0).toFixed(3)}g</span>
        </div>
      </div>

      {/* Selected Source Lots */}
      {batch.inputItems && batch.inputItems.length > 0 && (
        <div>
          <h4 style={{ margin: '0 0 6px', fontSize: 13, fontWeight: 700 }}>Dispatched Stock Lots ({batch.inputItems.length})</h4>
          <div style={{ border: '1px solid var(--color-border)', borderRadius: 8, overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: 'var(--color-muted)', textAlign: 'left', borderBottom: '1px solid var(--color-border)' }}>
                  <th style={{ padding: '6px 10px' }}>Item Code</th>
                  <th style={{ padding: '6px 10px' }}>Purity</th>
                  <th style={{ padding: '6px 10px' }}>Source Vault / Bin</th>
                  <th style={{ padding: '6px 10px', textAlign: 'right' }}>Original Net</th>
                  <th style={{ padding: '6px 10px', textAlign: 'right' }}>Dispatched Net</th>
                  <th style={{ padding: '6px 10px', textAlign: 'right' }}>Fine Dispatched</th>
                </tr>
              </thead>
              <tbody>
                {batch.inputItems.map((it) => (
                  <tr key={it.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                    <td style={{ padding: '6px 10px', fontFamily: 'monospace', fontWeight: 600 }}>
                      {it.itemCode} {it.isPartial && <span style={{ fontSize: 10, color: '#d97706' }}>(Partial)</span>}
                    </td>
                    <td style={{ padding: '6px 10px' }}>{it.purity}</td>
                    <td style={{ padding: '6px 10px' }}>
                      {it.warehouseName}
                      {it.binCode ? ` (${it.binCode})` : ''}
                    </td>
                    <td style={{ padding: '6px 10px', textAlign: 'right' }}>{Number(it.availableNetWeight).toFixed(3)}g</td>
                    <td style={{ padding: '6px 10px', textAlign: 'right', fontWeight: 600 }}>{Number(it.dispatchedNetWeight).toFixed(3)}g</td>
                    <td style={{ padding: '6px 10px', textAlign: 'right' }}>{Number(it.dispatchedFineWeight).toFixed(3)}g</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Refinery Returns */}
      <div>
        <h4 style={{ margin: '0 0 6px', fontSize: 13, fontWeight: 700 }}>Refined Metal Returns ({batch.returns?.length || 0})</h4>
        {!batch.returns || batch.returns.length === 0 ? (
          <div style={{ padding: 12, borderRadius: 8, border: '1px dashed var(--color-border)', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
            No physical returns recorded yet. Click <strong>Receive Refined Metal</strong> when shipments arrive from the refinery.
          </div>
        ) : (
          <div style={{ border: '1px solid var(--color-border)', borderRadius: 8, overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: 'var(--color-muted)', textAlign: 'left', borderBottom: '1px solid var(--color-border)' }}>
                  <th style={{ padding: '6px 10px' }}>Return #</th>
                  <th style={{ padding: '6px 10px' }}>Date</th>
                  <th style={{ padding: '6px 10px' }}>New Stock Item</th>
                  <th style={{ padding: '6px 10px' }}>Purity & Form</th>
                  <th style={{ padding: '6px 10px', textAlign: 'right' }}>Net Wt</th>
                  <th style={{ padding: '6px 10px', textAlign: 'right' }}>Fine Wt</th>
                  <th style={{ padding: '6px 10px' }}>Receiving Vault / Bin</th>
                </tr>
              </thead>
              <tbody>
                {batch.returns.map((r) => (
                  <tr key={r.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                    <td style={{ padding: '6px 10px', fontFamily: 'monospace', fontWeight: 600 }}>
                      {r.returnNumber}
                      {r.recoveryAnomalyOverride && (
                        <span title={r.anomalyExplanation || ''} style={{ marginLeft: 4, fontSize: 10, color: '#d97706' }}>
                          [Assay Override]
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '6px 10px' }}>{new Date(r.actualReturnDate).toLocaleDateString('en-IN')}</td>
                    <td style={{ padding: '6px 10px', fontFamily: 'monospace', color: 'hsl(var(--primary))' }}>{r.outputItemCode}</td>
                    <td style={{ padding: '6px 10px' }}>
                      {r.actualPurity} • {r.returnedMetalForm}
                    </td>
                    <td style={{ padding: '6px 10px', textAlign: 'right', fontWeight: 600 }}>{Number(r.returnedNetWeight).toFixed(3)}g</td>
                    <td style={{ padding: '6px 10px', textAlign: 'right' }}>{Number(r.returnedFineWeight).toFixed(3)}g</td>
                    <td style={{ padding: '6px 10px' }}>
                      {r.receivingWarehouse?.name || 'Vault'}
                      {r.receivingLocation?.bin ? ` (${r.receivingLocation.bin})` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Complete Stock & Metal Ledger Movement History */}
      {((batch.stockMovements?.length || 0) > 0 || (batch.metalLedgerEntries?.length || 0) > 0) && (
        <div>
          <h4 style={{ margin: '0 0 6px', fontSize: 13, fontWeight: 700 }}>
            Complete Stock & Ledger Movement History ({(batch.stockMovements?.length || 0) + (batch.metalLedgerEntries?.length || 0)})
          </h4>
          <div style={{ border: '1px solid var(--color-border)', borderRadius: 8, overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.5 }}>
              <thead>
                <tr style={{ background: 'var(--color-muted)', textAlign: 'left', borderBottom: '1px solid var(--color-border)' }}>
                  <th style={{ padding: '6px 10px' }}>Ledger / Movement #</th>
                  <th style={{ padding: '6px 10px' }}>Type</th>
                  <th style={{ padding: '6px 10px' }}>Vault / Route</th>
                  <th style={{ padding: '6px 10px' }}>Purity</th>
                  <th style={{ padding: '6px 10px', textAlign: 'right' }}>Net / Delta</th>
                  <th style={{ padding: '6px 10px', textAlign: 'right' }}>Fine Wt</th>
                  <th style={{ padding: '6px 10px' }}>Notes / Reason</th>
                </tr>
              </thead>
              <tbody>
                {(batch.metalLedgerEntries || []).map((ml) => {
                  const debit = Number(ml.debitWeight || 0)
                  const credit = Number(ml.creditWeight || 0)
                  return (
                    <tr key={`ml-${ml.id}`} style={{ borderBottom: '1px solid var(--color-border)' }}>
                      <td style={{ padding: '6px 10px', fontFamily: 'monospace', fontWeight: 600 }}>{ml.transactionNumber}</td>
                      <td style={{ padding: '6px 10px' }}>{ml.referenceType || ml.transactionType}</td>
                      <td style={{ padding: '6px 10px' }}>{ml.warehouse?.name || 'Vault'}</td>
                      <td style={{ padding: '6px 10px' }}>{ml.purity}</td>
                      <td style={{ padding: '6px 10px', textAlign: 'right', color: debit > 0 ? '#dc2626' : '#16a34a', fontWeight: 600 }}>
                        {debit > 0 ? `-${debit.toFixed(3)}g` : `+${credit.toFixed(3)}g`}
                      </td>
                      <td style={{ padding: '6px 10px', textAlign: 'right' }}>{Number(ml.fineWeight).toFixed(3)}g</td>
                      <td style={{ padding: '6px 10px', color: 'var(--color-muted-foreground)' }}>{ml.notes || '—'}</td>
                    </tr>
                  )
                })}
                {(batch.stockMovements || []).map((sm) => (
                  <tr key={`sm-${sm.id}`} style={{ borderBottom: '1px solid var(--color-border)' }}>
                    <td style={{ padding: '6px 10px', fontFamily: 'monospace' }}>{sm.movementNumber}</td>
                    <td style={{ padding: '6px 10px' }}>INV ({sm.movementType})</td>
                    <td style={{ padding: '6px 10px' }}>
                      {sm.sourceWarehouse?.name ? `${sm.sourceWarehouse.name} → ` : ''}
                      {sm.destWarehouse?.name || ''}
                    </td>
                    <td style={{ padding: '6px 10px' }}>{sm.inventoryItem?.purity || '—'}</td>
                    <td style={{ padding: '6px 10px', textAlign: 'right' }}>{Number(sm.netWeight).toFixed(3)}g</td>
                    <td style={{ padding: '6px 10px', textAlign: 'right' }}>{Number(sm.fineWeight).toFixed(3)}g</td>
                    <td style={{ padding: '6px 10px', color: 'var(--color-muted-foreground)' }}>{sm.reason || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Documents & Financial Posting */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
        <div style={{ padding: 12, borderRadius: 8, border: '1px solid var(--color-border)', background: 'var(--color-card)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <h4 style={{ margin: 0, fontSize: 12.5, fontWeight: 700 }}>Attached Documents ({batch.documents?.length || 0})</h4>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <select
                aria-label="Document type to upload"
                value={uploadDocType}
                onChange={(e) => setUploadDocType(e.target.value)}
                style={{ ...refiningInputStyle, padding: '3px 6px', fontSize: 11, width: 'auto' }}
              >
                <option value="ASSAY_CERTIFICATE">Assay Cert</option>
                <option value="WEIGHING_SLIP">Weighing Slip</option>
                <option value="DISPATCH_DOC">Dispatch Doc</option>
                <option value="INVOICE">Vendor Invoice</option>
              </select>
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '3px 8px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  cursor: 'pointer',
                  fontSize: 11,
                  fontWeight: 600,
                }}
              >
                <Upload size={12} /> Upload
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) {
                      void runAction(
                        'upload-doc',
                        () => metalsApi.uploadRefiningDocument(batch.id, f, uploadDocType),
                        `Uploaded ${f.name}`
                      )
                    }
                  }}
                />
              </label>
            </div>
          </div>
          {!batch.documents || batch.documents.length === 0 ? (
            <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>No documents attached.</div>
          ) : (
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {batch.documents.map((d) => (
                <li key={d.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <FileText size={13} />
                    <span>{d.fileName}</span>
                    <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>({d.documentType})</span>
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void metalsApi.downloadRefiningDocument(d.storedName, d.fileName)}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', fontSize: 11 }}
                  >
                    <Download size={11} /> Download
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div style={{ padding: 12, borderRadius: 8, border: '1px solid var(--color-border)', background: 'var(--color-card)' }}>
          <h4 style={{ margin: 0, marginBottom: 8, fontSize: 12.5, fontWeight: 700 }}>Charges & Financial Integration</h4>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 11.5 }}>
            <div>Service: ₹{Number(batch.serviceCharge || 0).toFixed(2)}</div>
            <div>Labour: ₹{Number(batch.labourCharges || 0).toFixed(2)}</div>
            <div>Transport: ₹{Number(batch.transportCharges || 0).toFixed(2)}</div>
            <div>Tax / GST: ₹{Number(batch.taxAmount || 0).toFixed(2)}</div>
            <div style={{ fontWeight: 700 }}>Total Cost: ₹{totalCost.toFixed(2)}</div>
            <div>Payment: <strong>{batch.paymentStatus || 'UNPAID'}</strong></div>
          </div>
          <div style={{ marginTop: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            {batch.accountingPosted ? (
              <span style={{ fontSize: 11.5, color: '#16a34a', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <CheckCircle2 size={13} /> Posted to Accounting & Supplier Ledger
              </span>
            ) : (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={busyAction !== null || totalCost <= 0 || batch.status === 'CANCELLED'}
                onClick={() =>
                  void runAction(
                    'post-accounting',
                    () => metalsApi.postRefiningAccounting(batch.id, {}),
                    'Refining expenses posted to General Ledger & Supplier Ledger.'
                  )
                }
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5 }}
              >
                <BookOpen size={12} /> Post to Accounting
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Inline Close Panel */}
      {closePanelOpen && (
        <div style={{ padding: 12, borderRadius: 8, border: '1px solid hsl(var(--primary))', background: 'color-mix(in srgb, hsl(var(--primary)) 6%, transparent)' }}>
          <div style={{ fontWeight: 700, fontSize: 12.5, marginBottom: 6 }}>Close & Reconcile Refining Batch</div>
          <p style={{ margin: '0 0 8px', fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
            Closes remaining transit balance in Refining Transit Vault and finalizes refining loss ({Number(batch.refiningLossWeight || 0).toFixed(3)}g fine). If returns are incomplete or below expected weight, an authorized explanation is required.
          </p>
          <input
            type="text"
            aria-label="Reconciliation or refining loss explanation"
            value={lossExplanation}
            onChange={(e) => setLossExplanation(e.target.value)}
            placeholder="Enter authorized reconciliation / loss explanation..."
            style={refiningInputStyle}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setClosePanelOpen(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busyAction !== null}
              onClick={() =>
                void runAction(
                  'close',
                  async () => {
                    await metalsApi.closeRefiningBatch(batch.id, { lossExplanation: lossExplanation.trim() || undefined })
                    setClosePanelOpen(false)
                  },
                  `${batch.refiningNumber} reconciled & marked Completed.`
                )
              }
            >
              Approve & Complete Batch
            </button>
          </div>
        </div>
      )}

      {/* Inline Rejection Panel */}
      {rejectPanelOpen && (
        <div style={{ padding: 12, borderRadius: 8, border: '1px solid hsl(var(--destructive))', background: 'rgba(239, 68, 68, 0.06)' }}>
          <div style={{ fontWeight: 700, fontSize: 12.5, color: 'hsl(var(--destructive))', marginBottom: 6 }}>Reject Refining Batch</div>
          <input
            type="text"
            aria-label="Rejection reason"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Enter rejection remarks..."
            style={refiningInputStyle}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRejectPanelOpen(false)}>
              Back
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busyAction !== null || rejectReason.trim().length < 3}
              onClick={() =>
                void runAction(
                  'reject',
                  async () => {
                    await metalsApi.transitionRefiningStatus(batch.id, { targetStatus: 'REJECTED', remarks: rejectReason.trim() })
                    setRejectPanelOpen(false)
                  },
                  `${batch.refiningNumber} rejected.`
                )
              }
            >
              Confirm Reject
            </button>
          </div>
        </div>
      )}

      {/* Inline Controlled Cancellation Panel */}
      {cancelPanelOpen && (
        <div style={{ padding: 12, borderRadius: 8, border: '1px solid hsl(var(--destructive))', background: 'rgba(239, 68, 68, 0.06)' }}>
          <div style={{ fontWeight: 700, fontSize: 12.5, color: 'hsl(var(--destructive))', marginBottom: 6 }}>
            Cancel Refining Batch & Reverse Transit Stock
          </div>
          <input
            type="text"
            aria-label="Cancellation reason"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Mandatory cancellation reason (min 3 characters)..."
            style={refiningInputStyle}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setCancelPanelOpen(false)}>
              Back
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={busyAction !== null || cancelReason.trim().length < 3}
              onClick={() =>
                void runAction(
                  'cancel',
                  async () => {
                    await metalsApi.cancelRefiningBatch(batch.id, { cancelReason: cancelReason.trim() })
                    setCancelPanelOpen(false)
                  },
                  `${batch.refiningNumber} cancelled and stock reversed cleanly.`
                )
              }
            >
              Confirm Cancellation
            </button>
          </div>
        </div>
      )}

      {/* Audit Timeline Log (User, Date, Time, Old Value -> New Value, Reason) */}
      {batch.statusLogs && batch.statusLogs.length > 0 && (
        <div>
          <h4 style={{ margin: '0 0 6px', fontSize: 12.5, fontWeight: 700 }}>Audit & Status Timeline</h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 200, overflowY: 'auto' }}>
            {batch.statusLogs.map((log) => (
              <div
                key={log.id}
                style={{
                  padding: '6px 10px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-card)',
                  fontSize: 11.5,
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div>
                  <strong>{getStatusDisplayLabel(log.toStatus)}</strong>{' '}
                  {log.fromStatus ? (
                    <span style={{ color: 'var(--color-muted-foreground)' }}>(from {getStatusDisplayLabel(log.fromStatus)})</span>
                  ) : null}
                  {log.remarks && <div style={{ color: 'var(--color-muted-foreground)', marginTop: 2 }}>{log.remarks}</div>}
                </div>
                <div style={{ textAlign: 'right', color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>
                  <div>{log.actorName || 'System'}</div>
                  <div>{new Date(log.createdAt).toLocaleString('en-IN')}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Footer Lifecycle Controls Covering All 14 Workflow States */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingTop: 10, borderTop: '1px solid var(--color-border)' }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {batch.status === 'DRAFT' && isWorkflow && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busyAction !== null}
              onClick={() => void runAction('submit-approval', () => metalsApi.transitionRefiningStatus(batch.id, { targetStatus: 'PENDING_APPROVAL' }), 'Submitted for approval.')}
            >
              Submit for Approval
            </button>
          )}
          {['DRAFT', 'PENDING_APPROVAL'].includes(batch.status) && isWorkflow && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busyAction !== null}
              onClick={() => void runAction('approve', () => metalsApi.transitionRefiningStatus(batch.id, { targetStatus: 'APPROVED' }), 'Batch approved.')}
            >
              Approve Batch
            </button>
          )}
          {['DRAFT', 'APPROVED'].includes(batch.status) && isWorkflow && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busyAction !== null}
              onClick={() => void runAction('ready-dispatch', () => metalsApi.transitionRefiningStatus(batch.id, { targetStatus: 'READY_FOR_DISPATCH' }), 'Marked Ready for Dispatch.')}
            >
              Ready for Dispatch
            </button>
          )}
          {batch.status === 'DISPATCHED' && isWorkflow && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busyAction !== null}
              onClick={() => void runAction('arrived', () => metalsApi.transitionRefiningStatus(batch.id, { targetStatus: 'RECEIVED_AT_REFINERY' }), 'Marked Received at Refinery.')}
            >
              Mark Received at Refinery
            </button>
          )}
          {['DISPATCHED', 'RECEIVED_AT_REFINERY'].includes(batch.status) && isWorkflow && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busyAction !== null}
              onClick={() => void runAction('in-prog', () => metalsApi.transitionRefiningStatus(batch.id, { targetStatus: 'REFINING_IN_PROGRESS' }), 'Marked Refining in Progress.')}
            >
              Start Refining Progress
            </button>
          )}
          {['REFINING_IN_PROGRESS', 'PARTIALLY_RETURNED', 'RETURNED'].includes(batch.status) && isWorkflow && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busyAction !== null}
              onClick={() => void runAction('qc', () => metalsApi.transitionRefiningStatus(batch.id, { targetStatus: 'QUALITY_VERIFICATION' }), 'Moved to Quality Verification.')}
            >
              Quality Verification
            </button>
          )}
          {['PARTIALLY_RETURNED', 'RETURNED', 'QUALITY_VERIFICATION'].includes(batch.status) && isWorkflow && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busyAction !== null}
              onClick={() => void runAction('recon-pending', () => metalsApi.transitionRefiningStatus(batch.id, { targetStatus: 'RECONCILIATION_PENDING' }), 'Moved to Reconciliation Pending.')}
            >
              Reconciliation Pending
            </button>
          )}
          {canClose && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setClosePanelOpen(true)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <ShieldAlert size={13} /> Close & Reconcile
            </button>
          )}
          {canReject && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setRejectPanelOpen(true)}
              style={{ color: 'hsl(var(--destructive))' }}
            >
              Reject
            </button>
          )}
          {canCancel && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setCancelPanelOpen(true)}
              style={{ color: 'hsl(var(--destructive))', display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <XCircle size={13} /> Cancel Batch
            </button>
          )}
        </div>

        {onClose && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            Close
          </button>
        )}
      </div>
    </div>
  )
}

interface RefiningDetailsModalProps {
  batchId: string
  initialBatch?: MetalRefining
  onClose: () => void
  onOpenFullPage?: (refiningNumber: string) => void
  onOpenReceive: (batch: MetalRefining) => void
  onOpenTraceability?: (refiningNumber: string) => void
  onUpdated: () => void
}

export function RefiningDetailsModal({
  batchId,
  initialBatch,
  onClose,
  onOpenFullPage,
  onOpenReceive,
  onOpenTraceability,
  onUpdated,
}: RefiningDetailsModalProps) {
  return (
    <RefiningDialogShell
      title={`${initialBatch?.refiningNumber || batchId} — ${initialBatch?.metalType || ''} Refining Batch`}
      subtitle={`Refinery: ${initialBatch?.refinerVendorName || initialBatch?.supplier?.name || 'Not Assigned'}`}
      onClose={onClose}
    >
      <RefiningDetailsContent
        batchId={batchId}
        initialBatch={initialBatch}
        onClose={onClose}
        onOpenFullPage={onOpenFullPage}
        onOpenReceive={onOpenReceive}
        onOpenTraceability={onOpenTraceability}
        onUpdated={onUpdated}
      />
    </RefiningDialogShell>
  )
}
