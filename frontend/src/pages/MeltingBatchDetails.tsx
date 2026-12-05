import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  FileUp,
  Flame,
  History,
  Loader2,
  MapPin,
  PackageCheck,
  Pencil,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import { apiClient } from '@/api/apiClient'
import { metalsApi, type MetalMelting } from '@/api/metalsApi'
import { MeltingBatchFormModal } from '@/components/metals/MeltingBatchFormModal'
import {
  INPUT_SOURCE_LABELS,
  METAL_PURITY_CATALOG,
  PROCESS_TYPE_LABELS,
  TARGET_FORM_LABELS,
  computeMeltingMassBalance,
  resolvePurityPercentForMetal,
  type MeltingInputSource,
  type MeltingMetalType,
  type MeltingProcessType,
  type MeltingTargetForm,
} from '@/utils/meltingCalculations'

const WORKFLOW_STEPS = [
  { key: 'DRAFT', label: 'Draft' },
  { key: 'PENDING_APPROVAL', label: 'Pending Approval' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'IN_PROGRESS', label: 'Melting In Progress' },
  { key: 'COMPLETED', label: 'Completed' },
  { key: 'POSTED', label: 'Posted' },
]

function StatusBadge({ status }: { status: string }) {
  const s = (status || '').toUpperCase()
  const styles: Record<string, string> = {
    DRAFT: 'border-slate-600 bg-slate-800/70 text-slate-300',
    PENDING_APPROVAL: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
    APPROVED: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
    IN_PROGRESS: 'border-orange-500/40 bg-orange-500/15 text-orange-300',
    COMPLETED: 'border-teal-500/40 bg-teal-500/15 text-teal-300',
    POSTED: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
    REJECTED: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
    CANCELLED: 'border-rose-500/40 bg-rose-950/60 text-rose-300',
  }
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles[s] || styles.DRAFT}`}>
      {s.replace(/_/g, ' ')}
    </span>
  )
}

function fmtDate(val?: string | null): string {
  if (!val) return '—'
  const d = new Date(val)
  return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleString()
}

export function MeltingBatchDetails() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [actionLoading, setActionLoading] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)

  // Inline action drawers
  const [showCompletePanel, setShowCompletePanel] = useState(false)
  const [compProcessType, setCompProcessType] = useState<MeltingProcessType>('MELTING')
  const [compPurity, setCompPurity] = useState('')
  const [compPurityPct, setCompPurityPct] = useState('')
  const [compGrossWt, setCompGrossWt] = useState('')
  const [compNetWt, setCompNetWt] = useState('')
  const [compTemp, setCompTemp] = useState('')
  const [compWastage, setCompWastage] = useState('')
  const [compVarianceExpl, setCompVarianceExpl] = useState('')
  const [compNotes, setCompNotes] = useState('')

  const [rejectReason, setRejectReason] = useState('')
  const [showRejectPrompt, setShowRejectPrompt] = useState(false)

  const [cancelReason, setCancelReason] = useState('')
  const [showCancelPrompt, setShowCancelPrompt] = useState(false)

  const [varianceApprovalNotes, setVarianceApprovalNotes] = useState('')
  const [confirmVarianceOverride, setConfirmVarianceOverride] = useState(false)

  const [uploadCat, setUploadCat] = useState<'WEIGHING_SLIP' | 'ASSAY_REPORT' | 'PHOTOGRAPH' | 'OTHER'>('ASSAY_REPORT')
  const [uploadingDoc, setUploadingDoc] = useState(false)

  const {
    data: batch,
    isLoading,
    error,
    refetch,
  } = useQuery<MetalMelting>({
    queryKey: ['melting-batch', id],
    queryFn: () => metalsApi.getMeltingById(id!),
    enabled: Boolean(id),
  })

  const refreshAll = async () => {
    await refetch()
    queryClient.invalidateQueries({ queryKey: ['metals'] })
    queryClient.invalidateQueries({ queryKey: ['metal-meltings'] })
  }

  const metalType = ((batch?.metalType || 'GOLD').toUpperCase() as MeltingMetalType)

  const completePreview = useMemo(() => {
    if (!batch || !showCompletePanel) return null
    return computeMeltingMassBalance({
      metalType,
      inputPurity: batch.inputPurity,
      inputPurityPercent: Number(batch.inputPurityPercent || 0),
      inputGrossWeight: Number(batch.inputGrossWeight),
      inputNetWeight: Number(batch.inputNetWeight),
      inputs: batch.inputs?.map((i) => ({
        grossWeight: Number(i.grossWeight),
        netWeight: Number(i.netWeight),
        purity: i.purity,
        purityPercent: Number(i.purityPercent),
      })),
      outputPurity: compPurity || batch.outputPurity,
      outputPurityPercent: Number(compPurityPct || batch.outputPurityPercent || 0),
      targetOutputPurity: batch.targetOutputPurity || batch.outputPurity,
      targetOutputPurityPercent: Number(batch.targetOutputPurityPercent || batch.outputPurityPercent || 0),
      outputNetWeight: Number(compNetWt || 0),
      expectedOutputWeight: batch.expectedOutputWeight ? Number(batch.expectedOutputWeight) : null,
      alloys: batch.alloys?.map((a) => ({
        alloyType: a.alloyType,
        alloyPurityPercent: Number(a.alloyPurityPercent),
        alloyWeight: Number(a.alloyWeight),
      })),
    })
  }, [batch, showCompletePanel, metalType, compPurity, compPurityPct, compNetWt])

  const openCompletePanel = () => {
    if (!batch) return
    setCompProcessType(((batch.processType || 'MELTING') as MeltingProcessType))
    const p = batch.outputPurity || batch.targetOutputPurity || METAL_PURITY_CATALOG[metalType][0].code
    setCompPurity(p)
    setCompPurityPct(String(batch.outputPurityPercent || resolvePurityPercentForMetal(metalType, p)))
    setCompGrossWt(Number(batch.outputGrossWeight) > 0 ? String(batch.outputGrossWeight) : '')
    setCompNetWt(Number(batch.outputNetWeight) > 0 ? String(batch.outputNetWeight) : '')
    setCompTemp(batch.temperatureC ? String(batch.temperatureC) : '')
    setCompWastage(batch.wastageWeight ? String(batch.wastageWeight) : '')
    setCompVarianceExpl(batch.varianceExplanation || '')
    setCompNotes('')
    setShowCompletePanel(true)
  }

  const runAction = async (fn: () => Promise<any>, successMsg: string) => {
    setActionLoading(true)
    setFeedback(null)
    try {
      await fn()
      setFeedback({ type: 'success', text: successMsg })
      await refreshAll()
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Workflow action failed.' })
    } finally {
      setActionLoading(false)
    }
  }

  const handleDownloadAttachment = async (attachmentId: string, originalName: string) => {
    try {
      const blob = await apiClient.getBlob(`/metals/melting/attachments/file/${encodeURIComponent(attachmentId)}`)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = originalName
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to download attachment.' })
    }
  }

  const handleAttachDocuments = async (fileList: FileList | null) => {
    if (!batch || !fileList || fileList.length === 0) return
    setUploadingDoc(true)
    setFeedback(null)
    try {
      await metalsApi.attachMeltingDocuments(batch.id, Array.from(fileList), uploadCat)
      setFeedback({ type: 'success', text: 'Supporting document(s) attached to batch.' })
      await refreshAll()
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to upload document.' })
    } finally {
      setUploadingDoc(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-slate-300">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-amber-400" />
        Loading melting batch details...
      </div>
    )
  }

  if (error || !batch) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-6 text-slate-200">
        <button
          type="button"
          onClick={() => navigate('/metals?tab=melting')}
          className="inline-flex items-center gap-1.5 text-sm text-amber-400 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Melting & Recovery
        </button>
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-6">
          <h2 className="text-lg font-semibold text-rose-200">Melting batch could not be loaded</h2>
          <p className="mt-1 text-sm text-rose-300">{(error as any)?.message || 'Batch not found or outside branch permissions.'}</p>
        </div>
      </div>
    )
  }

  const stepIndex = WORKFLOW_STEPS.findIndex((s) => s.key === batch.status)
  const recoveryPct = Number(batch.recoveryPercentage || 0)
  const needsVarianceSignoff = Boolean(batch.requiresVarianceApproval && !batch.varianceApprovedAt)

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-6 text-slate-100">
      {/* Breadcrumb & Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#252B3B] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Link to="/metals?tab=melting" className="inline-flex items-center gap-1 hover:text-amber-400">
              <ArrowLeft className="h-3.5 w-3.5" />
              Gold & Precious Metals / Melting & Recovery
            </Link>
            <span>/</span>
            <span className="font-mono text-amber-300">{batch.meltingNumber}</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Flame className="h-6 w-6 text-amber-400" />
            <h1 className="font-mono text-2xl font-bold text-white">{batch.meltingNumber}</h1>
            <StatusBadge status={batch.status} />
            <span className="rounded-md border border-[#2D3548] bg-[#171B24] px-2.5 py-0.5 text-xs font-medium text-slate-300">
              {batch.metalType} · {PROCESS_TYPE_LABELS[(batch.processType || 'MELTING') as MeltingProcessType] || batch.processType}
            </span>
          </div>
        </div>

        {/* Workflow Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {['DRAFT', 'REJECTED'].includes(batch.status) && (
            <>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#323A4E] bg-[#171B24] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-[#1E2432]"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit Draft
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => runAction(() => metalsApi.submitMelting(batch.id), 'Batch submitted for approval.')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                Submit for Approval
              </button>
            </>
          )}

          {batch.status === 'PENDING_APPROVAL' && (
            <>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() =>
                  runAction(
                    () =>
                      metalsApi.approveMelting(batch.id, {
                        approvalNotes: 'Approved from batch details',
                        confirmVarianceOverride: confirmVarianceOverride || undefined,
                        varianceExplanation: varianceApprovalNotes || undefined,
                      }),
                    'Batch approved cleanly.'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Approve Batch
              </button>
              <button
                type="button"
                onClick={() => setShowRejectPrompt((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-900/40"
              >
                <XCircle className="h-3.5 w-3.5" />
                Reject
              </button>
            </>
          )}

          {batch.status === 'APPROVED' && (
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => runAction(() => metalsApi.startMelting(batch.id, {}), 'Melting process started.')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-orange-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-orange-400 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              Start Melting
            </button>
          )}

          {batch.status === 'IN_PROGRESS' && (
            <button
              type="button"
              onClick={openCompletePanel}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-teal-400"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Record Output & Complete
            </button>
          )}

          {batch.status === 'COMPLETED' && (
            <button
              type="button"
              disabled={actionLoading || needsVarianceSignoff}
              onClick={() => runAction(() => metalsApi.postMelting(batch.id, {}), 'Batch posted to Inventory & Metal Ledger.')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <PackageCheck className="h-3.5 w-3.5" />
              Post to Inventory & Ledger
            </button>
          )}

          {batch.status !== 'CANCELLED' && (
            <button
              type="button"
              onClick={() => setShowCancelPrompt((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-900/40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {batch.status === 'POSTED' ? 'Controlled Reversal / Cancel' : 'Cancel Batch'}
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          aria-live="polite"
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'error'
              ? 'border-rose-500/40 bg-rose-950/40 text-rose-200'
              : 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
          }`}
        >
          {feedback.type === 'error' ? <AlertTriangle className="h-4 w-4 shrink-0" /> : <CheckCircle2 className="h-4 w-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Lifecycle Progress Stepper */}
      {!['REJECTED', 'CANCELLED'].includes(batch.status) ? (
        <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#252B3B] bg-[#12151C] p-3 md:grid-cols-6">
          {WORKFLOW_STEPS.map((st, idx) => {
            const done = stepIndex >= idx
            const current = stepIndex === idx
            return (
              <div
                key={st.key}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                  current
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                    : done
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                      : 'border-[#252B3B] bg-[#0F1218] text-slate-500'
                }`}
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-full border border-current text-[10px]">
                  {idx + 1}
                </span>
                <span>{st.label}</span>
              </div>
            )
          })}
        </div>
      ) : (
        <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200">
          <strong>Batch Status: {batch.status}</strong> —{' '}
          {batch.status === 'REJECTED'
            ? `Rejected by ${batch.rejectedByName || 'Approver'} (${fmtDate(batch.rejectedAt)}): ${batch.rejectionReason || 'No reason provided.'}`
            : `Cancelled by ${batch.reversedByName || 'User'} (${fmtDate(batch.reversedAt)}): ${batch.reversalReason || 'No reason provided.'}`}
        </div>
      )}

      {/* Variance Approval Gate (> 100% recovery or gain on COMPLETED batch) */}
      {batch.status === 'COMPLETED' && needsVarianceSignoff && (
        <div role="alert" className="space-y-3 rounded-xl border border-rose-500/40 bg-rose-950/30 p-4">
          <div className="flex items-start gap-2.5 text-sm font-semibold text-rose-200">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            <div>
              Over-Recovery Variance Approval Required ({recoveryPct.toFixed(2)}%)
              <p className="mt-0.5 text-xs font-normal text-rose-300">
                This batch exceeds 100% recovery or shows physical gain. Attach supporting evidence (assay/weighing slip) below and authorize variance override before posting to inventory.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label htmlFor="var-approve-expl" className="mb-1 block text-xs text-rose-200">
                Variance Justification *
              </label>
              <input
                id="var-approve-expl"
                type="text"
                value={varianceApprovalNotes || batch.varianceExplanation || ''}
                onChange={(e) => setVarianceApprovalNotes(e.target.value)}
                placeholder="Authorized explanation..."
                className="w-full rounded-lg border border-rose-500/40 bg-[#0F1218] px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="flex items-end gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-rose-200">
                <input
                  type="checkbox"
                  checked={confirmVarianceOverride}
                  onChange={(e) => setConfirmVarianceOverride(e.target.checked)}
                />
                Confirm authorized variance override
              </label>
              <button
                type="button"
                disabled={actionLoading || !confirmVarianceOverride}
                onClick={() =>
                  runAction(
                    () =>
                      metalsApi.approveMelting(batch.id, {
                        confirmVarianceOverride: true,
                        varianceExplanation: varianceApprovalNotes || batch.varianceExplanation || '',
                      }),
                    'Recovery variance authorized. Ready to post.'
                  )
                }
                className="rounded-lg bg-rose-500 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-50"
              >
                Authorize Variance
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject & Cancel inline drawers */}
      {showRejectPrompt && (
        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-rose-500/40 bg-[#171B24] p-4">
          <div className="min-w-[260px] flex-1">
            <label htmlFor="reject-reason-input" className="mb-1 block text-xs text-rose-300">
              Rejection Reason *
            </label>
            <input
              id="reject-reason-input"
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Explain why batch is rejected..."
              className="w-full rounded-lg border border-rose-500/40 bg-[#0F1218] px-3 py-2 text-sm text-white"
            />
          </div>
          <button
            type="button"
            disabled={actionLoading || rejectReason.trim().length < 3}
            onClick={() =>
              runAction(
                async () => {
                  await metalsApi.rejectMelting(batch.id, { reason: rejectReason.trim() })
                  setShowRejectPrompt(false)
                },
                'Batch rejected.'
              )
            }
            className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
          >
            Confirm Rejection
          </button>
        </div>
      )}

      {showCancelPrompt && (
        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-rose-500/40 bg-[#171B24] p-4">
          <div className="min-w-[260px] flex-1">
            <label htmlFor="cancel-reason-input" className="mb-1 block text-xs text-rose-300">
              {batch.status === 'POSTED'
                ? 'Controlled Reversal Reason (restores consumed inputs & cancels molten ingot; approver required) *'
                : 'Cancellation Reason *'}
            </label>
            <input
              id="cancel-reason-input"
              type="text"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Enter audit cancellation / reversal reason..."
              className="w-full rounded-lg border border-rose-500/40 bg-[#0F1218] px-3 py-2 text-sm text-white"
            />
          </div>
          <button
            type="button"
            disabled={actionLoading || cancelReason.trim().length < 3}
            onClick={() =>
              runAction(
                async () => {
                  await metalsApi.cancelMelting(batch.id, { reason: cancelReason.trim() })
                  setShowCancelPrompt(false)
                },
                batch.status === 'POSTED' ? 'Posted batch reversed and cancelled cleanly.' : 'Batch cancelled.'
              )
            }
            className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
          >
            Confirm Cancellation
          </button>
        </div>
      )}

      {/* Complete Melting Panel (IN_PROGRESS -> COMPLETED) */}
      {showCompletePanel && batch.status === 'IN_PROGRESS' && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            runAction(async () => {
              await metalsApi.completeMelting(batch.id, {
                processType: compProcessType,
                outputPurity: compPurity,
                outputPurityPercent: Number(compPurityPct),
                outputGrossWeight: Number(compGrossWt || compNetWt),
                outputNetWeight: Number(compNetWt),
                temperatureC: compTemp ? Number(compTemp) : undefined,
                wastageWeight: compWastage ? Number(compWastage) : undefined,
                varianceExplanation: compVarianceExpl.trim() || undefined,
                notes: compNotes.trim() || undefined,
              })
              setShowCompletePanel(false)
            }, 'Actual output recorded. Batch marked COMPLETED.')
          }}
          className="space-y-4 rounded-xl border border-teal-500/40 bg-[#171B24] p-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-300">
              Record Final Output Weighment & Complete Melting
            </h2>
            <button type="button" onClick={() => setShowCompletePanel(false)} className="text-xs text-slate-400 hover:text-white">
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-6">
            <div>
              <label htmlFor="comp-proc" className="mb-1 block text-xs text-slate-300">
                Process
              </label>
              <select
                id="comp-proc"
                value={compProcessType}
                onChange={(e) => setCompProcessType(e.target.value as MeltingProcessType)}
                className="w-full rounded-lg border border-[#2F374A] bg-[#0F1218] px-2.5 py-2 text-xs text-white"
              >
                {Object.entries(PROCESS_TYPE_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="comp-pur" className="mb-1 block text-xs text-slate-300">
                Actual Purity *
              </label>
              <select
                id="comp-pur"
                value={compPurity}
                onChange={(e) => {
                  const code = e.target.value
                  setCompPurity(code)
                  setCompPurityPct(String(resolvePurityPercentForMetal(metalType, code)))
                }}
                className="w-full rounded-lg border border-[#2F374A] bg-[#0F1218] px-2.5 py-2 text-xs text-white"
              >
                {METAL_PURITY_CATALOG[metalType].map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="comp-pct" className="mb-1 block text-xs text-slate-300">
                Purity % *
              </label>
              <input
                id="comp-pct"
                type="number"
                step="0.01"
                min="0.01"
                max="100"
                required
                value={compPurityPct}
                onChange={(e) => setCompPurityPct(e.target.value)}
                className="w-full rounded-lg border border-[#2F374A] bg-[#0F1218] px-2.5 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label htmlFor="comp-gross" className="mb-1 block text-xs text-slate-300">
                Actual Gross (g)
              </label>
              <input
                id="comp-gross"
                type="number"
                step="0.0001"
                min="0.001"
                value={compGrossWt}
                onChange={(e) => setCompGrossWt(e.target.value)}
                placeholder="Same as net"
                className="w-full rounded-lg border border-[#2F374A] bg-[#0F1218] px-2.5 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label htmlFor="comp-net" className="mb-1 block text-xs text-slate-300">
                Actual Net Weight (g) *
              </label>
              <input
                id="comp-net"
                type="number"
                step="0.0001"
                min="0.001"
                required
                value={compNetWt}
                onChange={(e) => setCompNetWt(e.target.value)}
                className="w-full rounded-lg border border-[#2F374A] bg-[#0F1218] px-2.5 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label htmlFor="comp-temp" className="mb-1 block text-xs text-slate-300">
                Temp (°C)
              </label>
              <input
                id="comp-temp"
                type="number"
                step="0.1"
                value={compTemp}
                onChange={(e) => setCompTemp(e.target.value)}
                className="w-full rounded-lg border border-[#2F374A] bg-[#0F1218] px-2.5 py-2 text-xs text-white"
              />
            </div>
          </div>

          {completePreview && (
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#2A3142] bg-[#0F1218] p-3 text-xs md:grid-cols-5">
              <div>
                <span className="text-slate-400">Output Fine: </span>
                <strong className="font-mono text-emerald-400">{completePreview.outputFineWeight.toFixed(3)} g</strong>
              </div>
              <div>
                <span className="text-slate-400">Fine Loss: </span>
                <strong className="font-mono text-rose-400">{completePreview.fineMetalLoss.toFixed(3)} g</strong>
              </div>
              <div>
                <span className="text-slate-400">Physical Diff: </span>
                <strong className="font-mono text-slate-200">{completePreview.physicalWeightDifference.toFixed(3)} g</strong>
              </div>
              <div>
                <span className="text-slate-400">Recovery: </span>
                <strong className="font-mono text-amber-300">{completePreview.recoveryPercentage.toFixed(2)}%</strong>
              </div>
              <div>
                <span className="text-slate-400">Loss %: </span>
                <strong className="font-mono text-slate-300">{completePreview.lossPercentage.toFixed(2)}%</strong>
              </div>
            </div>
          )}

          {completePreview?.requiresVarianceApproval && (
            <div>
              <label htmlFor="comp-var-expl" className="mb-1 block text-xs font-medium text-rose-300">
                Variance Explanation (&gt;100% Recovery) *
              </label>
              <input
                id="comp-var-expl"
                type="text"
                required
                value={compVarianceExpl}
                onChange={(e) => setCompVarianceExpl(e.target.value)}
                placeholder="Mandatory written explanation for over-recovery..."
                className="w-full rounded-lg border border-rose-500/40 bg-[#0F1218] px-3 py-2 text-xs text-white"
              />
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCompletePanel(false)}
              className="rounded-lg border border-[#323A4E] px-3 py-1.5 text-xs text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={actionLoading}
              className="rounded-lg bg-teal-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-teal-400 disabled:opacity-50"
            >
              Save Completion
            </button>
          </div>
        </form>
      )}

      {/* Recovery & Mass Balance Cards */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-6">
        <div className="rounded-xl border border-[#252B3B] bg-[#171B24] p-4">
          <div className="text-xs text-slate-400">Input Net / Fine</div>
          <div className="mt-1 font-mono text-lg font-bold text-white">{Number(batch.inputFineWeight).toFixed(3)} g</div>
          <div className="text-[11px] text-slate-400">
            {Number(batch.inputNetWeight).toFixed(3)} g net @ {batch.inputPurity} ({Number(batch.inputPurityPercent || 0).toFixed(2)}%)
          </div>
        </div>
        <div className="rounded-xl border border-[#252B3B] bg-[#171B24] p-4">
          <div className="text-xs text-slate-400">Alloy Additions</div>
          <div className="mt-1 font-mono text-lg font-bold text-sky-300">{Number(batch.totalAlloyWeight || 0).toFixed(3)} g</div>
          <div className="text-[11px] text-slate-400">
            Precious fine: {Number(batch.addedPreciousFineWeight || 0).toFixed(3)} g
          </div>
        </div>
        <div className="rounded-xl border border-[#252B3B] bg-[#171B24] p-4">
          <div className="text-xs text-slate-400">Output Fine Recovery</div>
          <div className="mt-1 font-mono text-lg font-bold text-emerald-400">{Number(batch.outputFineWeight).toFixed(3)} g</div>
          <div className="text-[11px] text-slate-400">
            {Number(batch.outputNetWeight).toFixed(3)} g @ {batch.outputPurity} ({Number(batch.outputPurityPercent || 0).toFixed(2)}%)
          </div>
        </div>
        <div className="rounded-xl border border-[#252B3B] bg-[#171B24] p-4">
          <div className="text-xs text-slate-400">Fine Metal Loss</div>
          <div className="mt-1 font-mono text-lg font-bold text-rose-400">
            {Number(batch.fineMetalLossWeight ?? batch.meltingLossWeight).toFixed(3)} g
          </div>
          <div className="text-[11px] text-slate-400">Loss: {Number(batch.lossPercentage || 0).toFixed(2)}%</div>
        </div>
        <div className="rounded-xl border border-[#252B3B] bg-[#171B24] p-4">
          <div className="text-xs text-slate-400">Physical Weight Diff</div>
          <div className="mt-1 font-mono text-lg font-bold text-slate-200">
            {Number(batch.physicalWeightDifference || 0).toFixed(3)} g
          </div>
          <div className="text-[11px] text-slate-400">Expected: {Number(batch.expectedOutputWeight || 0).toFixed(3)} g</div>
        </div>
        <div className="rounded-xl border border-[#252B3B] bg-[#171B24] p-4">
          <div className="text-xs text-slate-400">Recovery %</div>
          <div className={`mt-1 font-mono text-lg font-bold ${recoveryPct > 100 ? 'text-rose-400' : 'text-amber-400'}`}>
            {recoveryPct.toFixed(2)}%
          </div>
          <div className="text-[11px] text-slate-400">
            {batch.requiresVarianceApproval
              ? batch.varianceApprovedAt
                ? `Approved by ${batch.varianceApprovedByName || 'Supervisor'}`
                : 'Needs variance sign-off'
              : 'Normal mass balance'}
          </div>
        </div>
      </div>

      {/* Main Detail Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Input Details */}
        <div className="rounded-xl border border-[#252B3B] bg-[#171B24] p-5 space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-amber-400">Input Metal & Source</h2>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            <dt className="text-slate-400">Melting Date/Time</dt>
            <dd className="text-white">{fmtDate(batch.meltingDateTime || batch.createdAt)}</dd>
            <dt className="text-slate-400">Input Source</dt>
            <dd className="text-white">{INPUT_SOURCE_LABELS[(batch.inputSource || 'EXISTING_INVENTORY') as MeltingInputSource] || batch.inputSource}</dd>
            <dt className="text-slate-400">Ownership / Custody</dt>
            <dd className="text-white">{batch.ownershipType || 'COMPANY'}</dd>
            <dt className="text-slate-400">Source Warehouse / Bin</dt>
            <dd className="text-white">
              {batch.sourceWarehouse?.name || batch.warehouse?.name || '—'}
              {batch.sourceLocation ? ` / ${batch.sourceLocation.zone || ''} · ${batch.sourceLocation.bin}` : ''}
            </dd>
            <dt className="text-slate-400">Counterparty Reference</dt>
            <dd className="text-white">
              {batch.customer
                ? `${batch.customer.firstName} ${batch.customer.lastName || ''} (${batch.customer.mobile || ''})`
                : batch.supplier
                  ? batch.supplier.businessName || batch.supplier.name
                  : batch.karigar
                    ? `${batch.karigar.name} (${batch.karigar.code})`
                    : batch.counterpartyName || 'Internal'}
            </dd>
            <dt className="text-slate-400">Ref Doc / Invoice #</dt>
            <dd className="font-mono text-white">{batch.referenceDocumentNumber || '—'}</dd>
          </dl>

          {batch.inputs && batch.inputs.length > 0 && (
            <div className="overflow-x-auto pt-2">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#252B3B] text-slate-400">
                  <tr>
                    <th className="py-1.5 pr-2">Item / Batch</th>
                    <th className="py-1.5 pr-2">Purity</th>
                    <th className="py-1.5 pr-2">Gross (g)</th>
                    <th className="py-1.5 pr-2">Net (g)</th>
                    <th className="py-1.5">Fine (g)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#232939]">
                  {batch.inputs.map((inp) => (
                    <tr key={inp.id}>
                      <td className="py-1.5 pr-2 font-mono text-slate-200">{inp.itemCode || inp.itemName || 'Manual Lot'}</td>
                      <td className="py-1.5 pr-2">{inp.purity} ({Number(inp.purityPercent).toFixed(2)}%)</td>
                      <td className="py-1.5 pr-2 font-mono">{Number(inp.grossWeight).toFixed(3)}</td>
                      <td className="py-1.5 pr-2 font-mono">{Number(inp.netWeight).toFixed(3)}</td>
                      <td className="py-1.5 font-mono text-amber-300">{Number(inp.fineWeight).toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Target Output, Destination & Process Info */}
        <div className="rounded-xl border border-[#252B3B] bg-[#171B24] p-5 space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-amber-400">
            <MapPin className="h-4 w-4" />
            Destination, Output & Process Execution
          </h2>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            <dt className="text-slate-400">Target Form & Purity</dt>
            <dd className="text-white">
              {TARGET_FORM_LABELS[(batch.targetOutputForm || 'HALLMARK_INGOT') as MeltingTargetForm] || batch.targetOutputFormCustom || batch.targetOutputForm}{' '}
              · {batch.targetOutputPurity || batch.outputPurity} ({Number(batch.targetOutputPurityPercent || batch.outputPurityPercent || 0).toFixed(2)}%)
            </dd>
            <dt className="text-slate-400">Destination Warehouse / Vault</dt>
            <dd className="text-white">
              {batch.warehouse?.name || '—'}
              {batch.destinationVaultName ? ` · ${batch.destinationVaultName}` : ''}
            </dd>
            <dt className="text-slate-400">Destination Bin</dt>
            <dd className="text-emerald-300">
              {batch.destinationLocation
                ? `${batch.destinationLocation.bin}${batch.destinationLocation.rack ? ` (Rack ${batch.destinationLocation.rack})` : ''}`
                : 'Warehouse Vault Level'}
            </dd>
            <dt className="text-slate-400">Output Stock Batch #</dt>
            <dd className="font-mono text-amber-300">{batch.outputBatchNumber || '—'}</dd>
            <dt className="text-slate-400">Operator / Melter</dt>
            <dd className="text-white">{batch.operatorEmployee?.name || batch.operatorName || '—'}</dd>
            <dt className="text-slate-400">Supervisor / Approver</dt>
            <dd className="text-white">{batch.approvedByName || batch.supervisorName || 'Pending'}</dd>
            <dt className="text-slate-400">Furnace & Temperature</dt>
            <dd className="text-white">
              {batch.furnaceId || '—'} {batch.temperatureC ? `@ ${Number(batch.temperatureC)} °C` : ''}
            </dd>
            <dt className="text-slate-400">Process Window</dt>
            <dd className="text-white">
              {fmtDate(batch.startTime)} → {fmtDate(batch.completionTime)}
            </dd>
            <dt className="text-slate-400">Flux / Consumables</dt>
            <dd className="text-white">
              {batch.fluxMaterialDetails || '—'} {batch.fluxWeight ? `(${Number(batch.fluxWeight)}g)` : ''}
            </dd>
            <dt className="text-slate-400">Process Notes</dt>
            <dd className="text-slate-300">{batch.notes || '—'}</dd>
          </dl>
        </div>
      </div>

      {/* Alloy Additions & Attachments */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Alloys */}
        <div className="rounded-xl border border-[#252B3B] bg-[#171B24] p-5 space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-sky-300">Alloy Additions</h2>
          {batch.alloys && batch.alloys.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#252B3B] text-slate-400">
                  <tr>
                    <th className="py-1.5 pr-2">Alloy Type</th>
                    <th className="py-1.5 pr-2">Purity</th>
                    <th className="py-1.5 pr-2">Weight (g)</th>
                    <th className="py-1.5 pr-2">Precious Fine</th>
                    <th className="py-1.5">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#232939]">
                  {batch.alloys.map((al) => (
                    <tr key={al.id}>
                      <td className="py-1.5 pr-2 text-white">{al.alloyType}</td>
                      <td className="py-1.5 pr-2">{al.alloyPurity} ({Number(al.alloyPurityPercent).toFixed(2)}%)</td>
                      <td className="py-1.5 pr-2 font-mono">{Number(al.alloyWeight).toFixed(3)}</td>
                      <td className="py-1.5 pr-2 font-mono text-sky-300">{Number(al.preciousFineWeight).toFixed(3)}</td>
                      <td className="py-1.5 text-slate-300">
                        {al.inventoryItem ? `Inventory (${al.inventoryItem.itemCode})` : 'Workshop Consumable'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-slate-400">No alloy additions recorded on this batch.</p>
          )}
        </div>

        {/* Attachments */}
        <div className="rounded-xl border border-[#252B3B] bg-[#171B24] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-amber-400">
              <FileText className="h-4 w-4" />
              Weighing Slips, Assay Reports & Photos
            </h2>
            {batch.status !== 'CANCELLED' && (
              <div className="flex items-center gap-2">
                <select
                  aria-label="Attachment category"
                  value={uploadCat}
                  onChange={(e) => setUploadCat(e.target.value as any)}
                  className="rounded border border-[#2F374A] bg-[#0F1218] px-2 py-1 text-xs text-white"
                >
                  <option value="ASSAY_REPORT">Assay Report</option>
                  <option value="WEIGHING_SLIP">Weighing Slip</option>
                  <option value="PHOTOGRAPH">Photograph</option>
                  <option value="OTHER">Other</option>
                </select>
                <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300 hover:bg-amber-500/20">
                  {uploadingDoc ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileUp className="h-3.5 w-3.5" />}
                  Upload
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.png,.jpg,.jpeg,.webp"
                    className="sr-only"
                    onChange={(e) => handleAttachDocuments(e.target.files)}
                  />
                </label>
              </div>
            )}
          </div>

          {batch.attachments && batch.attachments.length > 0 ? (
            <ul className="space-y-2">
              {batch.attachments.map((att) => (
                <li key={att.id} className="flex items-center justify-between rounded-lg border border-[#2A3142] bg-[#0F1218] px-3 py-2 text-xs">
                  <div>
                    <span className="mr-2 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                      {att.category}
                    </span>
                    <span className="font-medium text-slate-200">{att.originalName}</span>
                    <span className="ml-2 text-slate-400">({Math.round((att.fileSize || 0) / 1024)} KB)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDownloadAttachment(att.id, att.originalName)}
                    className="inline-flex items-center gap-1 rounded border border-[#323A4E] px-2 py-1 text-xs text-slate-200 hover:bg-[#1E2432]"
                  >
                    <Download className="h-3 w-3" />
                    Download
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-400">No attachments uploaded yet.</p>
          )}
        </div>
      </div>

      {/* Inventory Stock Movement References */}
      <div className="rounded-xl border border-[#252B3B] bg-[#171B24] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-emerald-400">
            Inventory Stock Movements (Single Source of Truth)
          </h2>
          <Link
            to={`/inventory/ledger?report=metals&q=${encodeURIComponent(batch.meltingNumber)}`}
            className="text-xs font-medium text-amber-300 hover:underline"
          >
            Open in Inventory Stock Ledger →
          </Link>
        </div>

        {batch.stockMovements?.outputItem && (
          <div className="flex flex-wrap items-center gap-4 rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-4 py-2.5 text-xs">
            <span className="font-semibold text-emerald-300">Recovered Output Item:</span>
            <span className="font-mono text-white">{batch.stockMovements.outputItem.itemCode}</span>
            <span>SKU: {batch.stockMovements.outputItem.sku}</span>
            <span>Purity: {batch.stockMovements.outputItem.purity || batch.outputPurity}</span>
            <span>Status: {batch.stockMovements.outputItem.status}</span>
            <span>Net Wt: {Number(batch.stockMovements.outputItem.netWeight).toFixed(3)} g</span>
            <span>
              Vault: {batch.stockMovements.outputItem.warehouse?.name || '—'}
              {batch.stockMovements.outputItem.location ? ` / ${batch.stockMovements.outputItem.location.bin}` : ''}
            </span>
          </div>
        )}

        <div>
          <h3 className="mb-2 text-xs font-semibold text-slate-300">Inventory Ledger Movements</h3>
          {batch.stockMovements?.inventoryLedgers && batch.stockMovements.inventoryLedgers.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#252B3B] text-slate-400">
                  <tr>
                    <th scope="col" className="py-1.5 pr-3">Movement #</th>
                    <th scope="col" className="py-1.5 pr-3">Type</th>
                    <th scope="col" className="py-1.5 pr-3">Net (g)</th>
                    <th scope="col" className="py-1.5 pr-3">Fine (g)</th>
                    <th scope="col" className="py-1.5">Reason &amp; Audit Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#232939]">
                  {batch.stockMovements.inventoryLedgers.map((m: any) => (
                    <tr key={m.id}>
                      <td className="py-1.5 pr-3 font-mono text-amber-300">{m.movementNumber}</td>
                      <td className="py-1.5 pr-3">{m.movementType}</td>
                      <td className="py-1.5 pr-3 font-mono">{Number(m.netWeight).toFixed(3)}</td>
                      <td className="py-1.5 pr-3 font-mono text-amber-200">{Number(m.fineWeight || 0).toFixed(3)}</td>
                      <td className="py-1.5 text-slate-300">{m.reason}{m.notes ? ` · ${m.notes}` : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-slate-400">No Inventory Ledger entries posted yet (posted upon final approval).</p>
          )}
        </div>
      </div>

      {/* Complete Audit History */}
      <div className="rounded-xl border border-[#252B3B] bg-[#171B24] p-5 space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-amber-400">
          <History className="h-4 w-4" />
          Complete Batch Audit History
        </h2>
        {batch.auditLogs && batch.auditLogs.length > 0 ? (
          <ol className="space-y-2 border-l border-[#2D3548] pl-4">
            {batch.auditLogs.map((log) => (
              <li key={log.id} className="relative text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-amber-300">{log.action}</span>
                  {(log.fromStatus || log.toStatus) && (
                    <span className="font-mono text-slate-400">
                      {log.fromStatus || 'NEW'} → {log.toStatus}
                    </span>
                  )}
                  <span className="text-slate-300">by {log.actorName || 'System'}</span>
                  <span className="text-slate-500">{fmtDate(log.createdAt)}</span>
                </div>
                {log.remarks && <p className="mt-0.5 text-slate-300">{log.remarks}</p>}
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-xs text-slate-400">Legacy batch record (created before detailed batch timeline upgrade).</p>
        )}
      </div>

      <MeltingBatchFormModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        editBatch={batch}
        onSuccess={() => refreshAll()}
      />
    </div>
  )
}
