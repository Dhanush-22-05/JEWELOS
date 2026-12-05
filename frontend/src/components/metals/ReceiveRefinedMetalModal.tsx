import { useEffect, useId, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, Upload, FileText } from 'lucide-react'
import { toast } from 'sonner'
import { metalsApi, type MetalRefining } from '@/api/metalsApi'
import { warehouseApi } from '@/api/warehouseApi'
import { hrApi } from '@/api/hrApi'
import { useAuth } from '@/store/AuthContext'
import { RefiningDialogShell } from './RefiningDialogShell'
import {
  REFINING_PURITY_OPTIONS,
  RETURNED_METAL_FORMS,
  calcClientFineWeight,
  refiningInputStyle,
  refiningReadonlyStyle,
} from './refiningConstants'

interface ReceiveRefinedMetalModalProps {
  batches: MetalRefining[]
  initialBatchId?: string
  warehouses: Array<{ id: string; name: string; status?: string }>
  onClose: () => void
  onSuccess: (updatedBatchId?: string) => void
}

const RECEIVABLE_STATUSES = new Set([
  'DISPATCHED',
  'RECEIVED_AT_REFINERY',
  'REFINING_IN_PROGRESS',
  'PARTIALLY_RETURNED',
  'RETURNED',
  'QUALITY_VERIFICATION',
  'RECONCILIATION_PENDING',
])

export function ReceiveRefinedMetalModal({
  batches,
  initialBatchId,
  warehouses,
  onClose,
  onSuccess,
}: ReceiveRefinedMetalModalProps) {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const baseId = useId()

  const receivableBatches = useMemo(
    () => batches.filter((b) => RECEIVABLE_STATUSES.has(b.status)),
    [batches]
  )

  const [selectedBatchId, setSelectedBatchId] = useState<string>(
    initialBatchId || receivableBatches[0]?.id || ''
  )

  const activeBatch = useMemo(
    () => receivableBatches.find((b) => b.id === selectedBatchId) || batches.find((b) => b.id === selectedBatchId),
    [receivableBatches, batches, selectedBatchId]
  )

  const metalType = (activeBatch?.metalType || 'GOLD') as 'GOLD' | 'SILVER' | 'PLATINUM'
  const purityOptions = REFINING_PURITY_OPTIONS[metalType] || REFINING_PURITY_OPTIONS.GOLD

  const activeVaults = useMemo(
    () =>
      warehouses.filter(
        (w) => w.name !== 'Refining Transit Vault' && (!w.status || w.status === 'ACTIVE')
      ),
    [warehouses]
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
  const [refineryReceiptNumber, setRefineryReceiptNumber] = useState('')
  const [actualReturnDate, setActualReturnDate] = useState(todayStr)
  // Never auto-populate actual output from expected output
  const [returnedGrossWeight, setReturnedGrossWeight] = useState('')
  const [returnedNetWeight, setReturnedNetWeight] = useState('')
  const [actualPurity, setActualPurity] = useState(purityOptions[0]?.code || '999.9')
  const [returnedMetalForm, setReturnedMetalForm] = useState<'BAR' | 'INGOT' | 'GRAIN' | 'OTHER'>('BAR')
  const [returnType, setReturnType] = useState<'STANDARD' | 'ADJUSTMENT'>('STANDARD')
  const [markAllReturned, setMarkAllReturned] = useState(false)

  const [receivingWarehouseId, setReceivingWarehouseId] = useState<string>(activeVaults[0]?.id || '')
  const [receivingLocationId, setReceivingLocationId] = useState<string>('')

  const [receivedById, setReceivedById] = useState('')
  const [receivedByName, setReceivedByName] = useState(user?.name || '')
  const [verifiedById, setVerifiedById] = useState('')
  const [verifiedByName, setVerifiedByName] = useState('')
  const [returnNotes, setReturnNotes] = useState('')

  const [assayFile, setAssayFile] = useState<File | null>(null)
  const [weighingFile, setWeighingFile] = useState<File | null>(null)
  const [recoveryAnomalyOverride, setRecoveryAnomalyOverride] = useState(false)
  const [anomalyExplanation, setAnomalyExplanation] = useState('')

  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [submittedAttempt, setSubmittedAttempt] = useState(false)
  const [saving, setSaving] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  // Reset purity choice cleanly when batch changes metalType
  useEffect(() => {
    if (activeBatch) {
      const m = (activeBatch.metalType || 'GOLD') as 'GOLD' | 'SILVER' | 'PLATINUM'
      const opts = REFINING_PURITY_OPTIONS[m] || REFINING_PURITY_OPTIONS.GOLD
      const targetMatch = opts.find((o) => o.code === activeBatch.targetPurity)
      setActualPurity(targetMatch ? targetMatch.code : opts[0]?.code || '999')
    }
  }, [activeBatch?.id, activeBatch?.metalType, activeBatch?.targetPurity])

  // Load receiving warehouse bins dynamically
  const { data: warehouseBins = [], isLoading: binsLoading } = useQuery({
    queryKey: ['warehouse-locations', receivingWarehouseId],
    queryFn: () => warehouseApi.listLocations(receivingWarehouseId),
    enabled: Boolean(receivingWarehouseId),
  })
  const activeBins = useMemo(
    () => warehouseBins.filter((b) => b.status === 'ACTIVE'),
    [warehouseBins]
  )

  useEffect(() => {
    setReceivingLocationId('')
  }, [receivingWarehouseId])

  // Recovery & Loss Calculations (Decimal/Numeric Fine Basis — NEVER gross alone)
  const metrics = useMemo(() => {
    const dispatchedNet = Number(activeBatch?.inputNetWeight || 0)
    const dispatchedFine = Number(activeBatch?.inputFineWeight || 0)
    const priorReturnedNet = Number(activeBatch?.outputNetWeight || 0)
    const priorReturnedFine = Number(activeBatch?.outputFineWeight || 0)

    const thisGross = parseFloat(returnedGrossWeight) || 0
    const thisNet = parseFloat(returnedNetWeight) || 0
    const thisFine = calcClientFineWeight(thisNet, actualPurity, metalType)

    const cumReturnedNet = Number((priorReturnedNet + thisNet).toFixed(4))
    const cumReturnedFine = Number((priorReturnedFine + thisFine).toFixed(4))
    const outstandingNet = Number(Math.max(0, dispatchedNet - cumReturnedNet).toFixed(4))
    const outstandingFine = Number(Math.max(0, dispatchedFine - cumReturnedFine).toFixed(4))
    const fineLoss = Number(Math.max(0, dispatchedFine - cumReturnedFine).toFixed(4))
    const physicalDiff = Number((dispatchedNet - cumReturnedNet).toFixed(4))
    const recoveryPct = dispatchedFine > 0 ? Number(((cumReturnedFine / dispatchedFine) * 100).toFixed(2)) : 0

    return {
      dispatchedNet,
      dispatchedFine,
      priorReturnedNet,
      priorReturnedFine,
      thisGross,
      thisNet,
      thisFine,
      cumReturnedNet,
      cumReturnedFine,
      outstandingNet,
      outstandingFine,
      fineLoss,
      physicalDiff,
      recoveryPct,
      isOver100: recoveryPct > 100,
    }
  }, [activeBatch, returnedGrossWeight, returnedNetWeight, actualPurity, metalType])

  const existingHasAssay = Boolean(
    activeBatch?.documents?.some((d) => d.documentType === 'ASSAY_CERTIFICATE')
  )
  const hasAssayEvidence = Boolean(assayFile) || existingHasAssay

  const grossNum = parseFloat(returnedGrossWeight)
  const netNum = parseFloat(returnedNetWeight)
  const grossInvalid =
    (touched.gross || submittedAttempt) && (Number.isNaN(grossNum) || grossNum <= 0)
  const netInvalid =
    (touched.net || submittedAttempt) &&
    (Number.isNaN(netNum) || netNum <= 0 || (!Number.isNaN(grossNum) && netNum > grossNum))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmittedAttempt(true)
    setSubmitError(null)

    if (!activeBatch) {
      setSubmitError('Please select a dispatched refining batch.')
      return
    }
    if (Number.isNaN(grossNum) || grossNum <= 0 || Number.isNaN(netNum) || netNum <= 0) {
      setSubmitError('Returned gross and net weights must be greater than zero.')
      return
    }
    if (netNum > grossNum) {
      setSubmitError('Returned net weight cannot exceed returned gross weight.')
      return
    }
    if (!receivingWarehouseId) {
      setSubmitError('Please select a receiving warehouse / vault.')
      return
    }
    if (metrics.isOver100) {
      if (!hasAssayEvidence) {
        setSubmitError('Recovery exceeds 100%. Upload an Assay Certificate as mandatory evidence.')
        return
      }
      if (!recoveryAnomalyOverride || anomalyExplanation.trim().length < 10) {
        setSubmitError(
          'Recovery exceeds 100%. Check authorized override and enter an investigation explanation (minimum 10 characters).'
        )
        return
      }
    }

    try {
      setSaving(true)

      // Upload attached documents BEFORE receive validation so Assay Certificate exists in DB
      if (assayFile) {
        await metalsApi.uploadRefiningDocument(activeBatch.id, assayFile, 'ASSAY_CERTIFICATE')
      }
      if (weighingFile) {
        await metalsApi.uploadRefiningDocument(activeBatch.id, weighingFile, 'REFINERY_WEIGHING_SLIP')
      }

      const res = await metalsApi.receiveRefinedMetal(activeBatch.id, {
        refineryReceiptNumber: refineryReceiptNumber.trim() || undefined,
        actualReturnDate: actualReturnDate ? new Date(actualReturnDate).toISOString() : undefined,
        returnedGrossWeight: grossNum,
        returnedNetWeight: netNum,
        actualPurity,
        returnedMetalForm,
        receivingWarehouseId,
        receivingLocationId: receivingLocationId || undefined,
        receivedById: receivedById || user?.id,
        receivedByName: receivedByName.trim() || user?.name || 'Vault Officer',
        verifiedById: verifiedById || undefined,
        verifiedByName: verifiedByName.trim() || undefined,
        returnType,
        assayDocumentUploaded: hasAssayEvidence,
        recoveryAnomalyOverride: metrics.isOver100 ? recoveryAnomalyOverride : false,
        anomalyExplanation: anomalyExplanation.trim() || undefined,
        markAllReturned,
        returnNotes: returnNotes.trim() || undefined,
      })

      toast.success(
        `Received ${netNum.toFixed(3)}g (${actualPurity} ${metalType}) as ${res?.outputItem?.itemCode || 'new stock item'}.`
      )
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['eligible-refining-stock'], refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: ['metal-refinings'], refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: ['refining-reports'], refetchType: 'all' }),
        queryClient.invalidateQueries({ queryKey: ['inventory'], refetchType: 'all' }),
      ])
      onSuccess(activeBatch.id)
    } catch (err: any) {
      const msg = err?.message || 'Failed to record refined metal return.'
      setSubmitError(msg)
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }

  const nextReturnSeq = (activeBatch?.returns?.length || 0) + 1
  const previewItemCode = activeBatch
    ? `${activeBatch.refiningNumber}-RET-${String(nextReturnSeq).padStart(2, '0')}`
    : 'REF-XXXXXX-RET-01'

  return (
    <RefiningDialogShell
      title="Receive Refined Metal from Refinery"
      subtitle="Verify actual assayed return weight & purity, calculate fine recovery, and inward new vault stock"
      onClose={onClose}
      size="medium"
    >
      <form noValidate onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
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
            <AlertTriangle size={16} />
            <span>{submitError}</span>
          </div>
        )}

        {/* Batch Selector & Dispatched Balance */}
        <fieldset className="refining-fieldset">
          <legend className="refining-legend">1. Refining Batch & Outstanding Balance</legend>
          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 10 }}>
            <div>
              <label htmlFor={`${baseId}-batch`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Refining Batch Number *
              </label>
              <select
                id={`${baseId}-batch`}
                value={selectedBatchId}
                onChange={(e) => setSelectedBatchId(e.target.value)}
                disabled={Boolean(initialBatchId)}
                style={initialBatchId ? refiningReadonlyStyle : refiningInputStyle}
              >
                <option value="">Select Active Refining Batch...</option>
                {receivableBatches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.refiningNumber} — {b.metalType} ({Number(b.inputNetWeight).toFixed(3)}g sent • {b.refinerVendorName || 'Refinery'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`${baseId}-receiptno`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Refinery Receipt / Assay Voucher #
              </label>
              <input
                id={`${baseId}-receiptno`}
                type="text"
                value={refineryReceiptNumber}
                onChange={(e) => setRefineryReceiptNumber(e.target.value)}
                placeholder="RR-2026-8841"
                style={refiningInputStyle}
              />
            </div>
          </div>

          {activeBatch && (
            <div
              style={{
                marginTop: 10,
                display: 'grid',
                gridTemplateColumns: 'repeat(4, minmax(120px, 1fr))',
                gap: 8,
                padding: '8px 10px',
                borderRadius: 6,
                background: 'var(--color-card)',
                border: '1px solid var(--color-border)',
                fontSize: 11.5,
              }}
            >
              <div>
                <div style={{ color: 'var(--color-muted-foreground)' }}>Dispatched Net / Fine</div>
                <strong>
                  {metrics.dispatchedNet.toFixed(3)}g / {metrics.dispatchedFine.toFixed(3)}g
                </strong>
              </div>
              <div>
                <div style={{ color: 'var(--color-muted-foreground)' }}>Already Returned</div>
                <strong>
                  {metrics.priorReturnedNet.toFixed(3)}g / {metrics.priorReturnedFine.toFixed(3)}g
                </strong>
              </div>
              <div>
                <div style={{ color: 'var(--color-muted-foreground)' }}>Target Purity</div>
                <strong>{activeBatch.targetPurity} ({metalType})</strong>
              </div>
              <div>
                <div style={{ color: 'var(--color-muted-foreground)' }}>New Stock Item Code</div>
                <strong style={{ fontFamily: 'monospace', color: 'hsl(var(--primary))' }}>{previewItemCode}</strong>
              </div>
            </div>
          )}
        </fieldset>

        {/* Actual Return Weights, Purity & Form */}
        <fieldset className="refining-fieldset">
          <legend className="refining-legend">2. Actual Assay Return Details ({metalType})</legend>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: 10 }}>
            <div>
              <label htmlFor={`${baseId}-retdate`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Actual Return Date *
              </label>
              <input
                id={`${baseId}-retdate`}
                type="date"
                value={actualReturnDate}
                onChange={(e) => setActualReturnDate(e.target.value)}
                style={refiningInputStyle}
                required
              />
            </div>

            <div>
              <label htmlFor={`${baseId}-rgross`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Actual Returned Gross Weight (g) *
              </label>
              <input
                id={`${baseId}-rgross`}
                type="number"
                step="0.001"
                min="0.001"
                className="refining-control"
                aria-invalid={grossInvalid ? 'true' : 'false'}
                aria-describedby={grossInvalid ? `${baseId}-rgross-err` : undefined}
                value={returnedGrossWeight}
                onChange={(e) => setReturnedGrossWeight(e.target.value)}
                onBlur={() => setTouched((p) => ({ ...p, gross: true }))}
                placeholder="0.000"
                style={refiningInputStyle}
                required
              />
              {grossInvalid && (
                <div id={`${baseId}-rgross-err`} className="refining-field-error">
                  Enter a positive gross weight.
                </div>
              )}
            </div>

            <div>
              <label htmlFor={`${baseId}-rnet`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Actual Returned Net Weight (g) *
              </label>
              <input
                id={`${baseId}-rnet`}
                type="number"
                step="0.001"
                min="0.001"
                className="refining-control"
                aria-invalid={netInvalid ? 'true' : 'false'}
                aria-describedby={netInvalid ? `${baseId}-rnet-err` : undefined}
                value={returnedNetWeight}
                onChange={(e) => {
                  const val = e.target.value
                  setReturnedNetWeight(val)
                  if (!returnedGrossWeight && val) setReturnedGrossWeight(val)
                }}
                onBlur={() => setTouched((p) => ({ ...p, net: true }))}
                placeholder="0.000"
                style={refiningInputStyle}
                required
              />
              {netInvalid && (
                <div id={`${baseId}-rnet-err`} className="refining-field-error">
                  Net weight must be &gt; 0 and &le; gross weight.
                </div>
              )}
            </div>

            <div>
              <label htmlFor={`${baseId}-apurity`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Actual Assayed Purity ({metalType}) *
              </label>
              <select
                id={`${baseId}-apurity`}
                value={actualPurity}
                onChange={(e) => setActualPurity(e.target.value)}
                style={refiningInputStyle}
              >
                {purityOptions.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`${baseId}-rfine`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Calculated Actual Fine Weight (g)
              </label>
              <input id={`${baseId}-rfine`} type="text" readOnly value={`${metrics.thisFine.toFixed(4)} g`} style={refiningReadonlyStyle} />
            </div>

            <div>
              <label htmlFor={`${baseId}-form`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Returned Metal Form *
              </label>
              <select
                id={`${baseId}-form`}
                value={returnedMetalForm}
                onChange={(e) => setReturnedMetalForm(e.target.value as any)}
                style={refiningInputStyle}
              >
                {RETURNED_METAL_FORMS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`${baseId}-rtype`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Entry Type
              </label>
              <select
                id={`${baseId}-rtype`}
                value={returnType}
                onChange={(e) => setReturnType(e.target.value as any)}
                style={refiningInputStyle}
              >
                <option value="STANDARD">Standard Refinery Return</option>
                <option value="ADJUSTMENT">Separate Discrepancy Adjustment</option>
              </select>
            </div>
          </div>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 10, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={markAllReturned}
              onChange={(e) => setMarkAllReturned(e.target.checked)}
            />
            Final Delivery (Mark Expected Returns Received — Ready for Reconciliation Closure)
          </label>
        </fieldset>

        {/* Receiving Vault, Bin & Staff */}
        <fieldset className="refining-fieldset">
          <legend className="refining-legend">3. Receiving Warehouse, Bin & Verification</legend>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 10 }}>
            <div>
              <label htmlFor={`${baseId}-wh`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Receiving Warehouse / Vault *
              </label>
              <select
                id={`${baseId}-wh`}
                value={receivingWarehouseId}
                onChange={(e) => setReceivingWarehouseId(e.target.value)}
                style={refiningInputStyle}
                required
              >
                <option value="">Select Receiving Vault...</option>
                {activeVaults.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`${baseId}-bin`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Receiving Bin
              </label>
              <select
                id={`${baseId}-bin`}
                value={receivingLocationId}
                onChange={(e) => setReceivingLocationId(e.target.value)}
                disabled={!receivingWarehouseId || binsLoading}
                style={refiningInputStyle}
              >
                <option value="">
                  {binsLoading ? 'Loading bins...' : activeBins.length === 0 ? 'No configured bins (Default)' : 'Select Vault Bin...'}
                </option>
                {activeBins.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.bin} {b.zone ? `(${b.zone})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`${baseId}-recby`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Received By
              </label>
              {activeEmployees.length > 0 ? (
                <select
                  id={`${baseId}-recby`}
                  value={receivedById}
                  onChange={(e) => {
                    const id = e.target.value
                    setReceivedById(id)
                    setReceivedByName(activeEmployees.find((em) => em.id === id)?.name || user?.name || '')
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
                <input id={`${baseId}-recby`} type="text" value={receivedByName} onChange={(e) => setReceivedByName(e.target.value)} style={refiningInputStyle} />
              )}
            </div>

            <div>
              <label htmlFor={`${baseId}-verby`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Verified By
              </label>
              {activeEmployees.length > 0 ? (
                <select
                  id={`${baseId}-verby`}
                  value={verifiedById}
                  onChange={(e) => {
                    const id = e.target.value
                    setVerifiedById(id)
                    setVerifiedByName(activeEmployees.find((em) => em.id === id)?.name || '')
                  }}
                  style={refiningInputStyle}
                >
                  <option value="">Select Verifier...</option>
                  {activeEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input id={`${baseId}-verby`} type="text" value={verifiedByName} onChange={(e) => setVerifiedByName(e.target.value)} style={refiningInputStyle} />
              )}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 10 }}>
            <div>
              <label htmlFor={`${baseId}-assayfile`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Assay Certificate {metrics.isOver100 && !existingHasAssay ? '*' : '(Optional)'}
              </label>
              <label htmlFor={`${baseId}-assayfile`} style={{ ...refiningInputStyle, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <Upload size={14} />
                <span>{assayFile ? assayFile.name : existingHasAssay ? 'Existing Assay Certificate Attached' : 'Upload Assay Certificate...'}</span>
              </label>
              <input
                id={`${baseId}-assayfile`}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                style={{ display: 'none' }}
                onChange={(e) => setAssayFile(e.target.files?.[0] || null)}
              />
            </div>

            <div>
              <label htmlFor={`${baseId}-wslipfile`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
                Refinery Weighing Slip
              </label>
              <label htmlFor={`${baseId}-wslipfile`} style={{ ...refiningInputStyle, display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <FileText size={14} />
                <span>{weighingFile ? weighingFile.name : 'Upload Refinery Weighing Slip...'}</span>
              </label>
              <input
                id={`${baseId}-wslipfile`}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                style={{ display: 'none' }}
                onChange={(e) => setWeighingFile(e.target.files?.[0] || null)}
              />
            </div>
          </div>

          <div style={{ marginTop: 10 }}>
            <label htmlFor={`${baseId}-retnotes`} style={{ display: 'block', fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
              Return Notes
            </label>
            <input
              id={`${baseId}-retnotes`}
              type="text"
              value={returnNotes}
              onChange={(e) => setReturnNotes(e.target.value)}
              placeholder="Hallmark / fire-assay remarks, bar serial stamp..."
              style={refiningInputStyle}
            />
          </div>
        </fieldset>

        {/* Live Fine Recovery & Loss Summary */}
        <div
          data-testid="receive-recovery-summary"
          style={{
            padding: '12px 14px',
            borderRadius: 8,
            background: 'var(--color-muted)',
            border: '1px solid var(--color-border)',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
            gap: 10,
            fontSize: 12,
          }}
        >
          <div>
            <div style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>Dispatched Net Wt</div>
            <strong>{metrics.dispatchedNet.toFixed(4)} g</strong>
          </div>
          <div>
            <div style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>Returned Net Wt</div>
            <strong>{metrics.cumReturnedNet.toFixed(4)} g</strong>
          </div>
          <div>
            <div style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>Outstanding Net / Fine</div>
            <strong>
              {metrics.outstandingNet.toFixed(4)}g / {metrics.outstandingFine.toFixed(4)}g
            </strong>
          </div>
          <div>
            <div style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>Input Fine Weight</div>
            <strong>{metrics.dispatchedFine.toFixed(4)} g</strong>
          </div>
          <div>
            <div style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>Output Fine Weight</div>
            <strong>{metrics.cumReturnedFine.toFixed(4)} g</strong>
          </div>
          <div>
            <div style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>Fine Recovery %</div>
            <strong style={{ color: metrics.isOver100 ? '#dc2626' : '#16a34a' }}>
              {metrics.recoveryPct.toFixed(2)}%
            </strong>
          </div>
          <div>
            <div style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>Fine Metal Loss</div>
            <strong style={{ color: metrics.fineLoss > 0 ? '#dc2626' : 'var(--color-foreground)' }}>
              {metrics.fineLoss.toFixed(4)} g
            </strong>
          </div>
          <div>
            <div style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>Physical Net Diff</div>
            <strong>{metrics.physicalDiff.toFixed(4)} g</strong>
          </div>
        </div>

        {/* > 100% Recovery Guardrail */}
        {metrics.isOver100 && (
          <div
            role="region"
            aria-label="Recovery anomaly verification"
            style={{
              padding: 12,
              borderRadius: 8,
              background: 'rgba(245, 158, 11, 0.12)',
              border: '1px solid rgba(245, 158, 11, 0.5)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              fontSize: 12,
            }}
          >
            <div style={{ fontWeight: 700, color: '#b45309', display: 'flex', alignItems: 'center', gap: 6 }}>
              <AlertTriangle size={15} />
              Unusual Recovery ({metrics.recoveryPct.toFixed(2)}% &gt; 100%) — Mandatory Assay Verification Required
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={recoveryAnomalyOverride}
                onChange={(e) => setRecoveryAnomalyOverride(e.target.checked)}
              />
              Confirm Authorized Investigation Override (requires Assay Certificate + explanation)
            </label>
            <textarea
              rows={2}
              aria-label="Recovery anomaly investigation explanation"
              value={anomalyExplanation}
              onChange={(e) => setAnomalyExplanation(e.target.value)}
              placeholder="Explain why recovered fine weight exceeds dispatched estimate (e.g., upgraded prior assay, alloy reclaim)..."
              style={refiningInputStyle}
            />
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 10, borderTop: '1px solid var(--color-border)' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn-primary btn-sm"
            disabled={saving || !activeBatch || metrics.thisNet <= 0}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <CheckCircle2 size={14} />
            {saving ? 'Recording Receipt...' : 'Post Refined Return'}
          </button>
        </div>
      </form>
    </RefiningDialogShell>
  )
}
