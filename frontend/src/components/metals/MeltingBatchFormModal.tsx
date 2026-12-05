import { useEffect, useId, useMemo, useState } from 'react'
import { AlertTriangle, Flame, Loader2, MapPin, Save, Send, X } from 'lucide-react'
import { metalsApi, type MeltingLookups, type MetalMelting } from '@/api/metalsApi'
import {
  METAL_PURITY_CATALOG,
  PROCESS_TYPE_LABELS,
  computeMeltingMassBalance,
  isPurityValidForMetal,
  resolvePurityPercentForMetal,
  type MeltingInputSource,
  type MeltingMetalType,
  type MeltingOwnershipType,
  type MeltingProcessType,
  type MeltingTargetForm,
} from '@/utils/meltingCalculations'

export interface MeltingBatchFormModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: (batch: MetalMelting, mode: 'DRAFT' | 'PENDING_APPROVAL' | 'UPDATED') => void
  editBatch?: MetalMelting | null
  defaultBuybackNumber?: string
}

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: 12,
  fontWeight: 600,
  color: 'var(--color-foreground)',
  marginBottom: 5,
}

const fieldStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  height: 36,
  fontSize: 13,
  padding: '0 10px',
  borderRadius: 6,
  border: '1px solid var(--color-border)',
  background: 'var(--color-card)',
  color: 'var(--color-foreground)',
  outline: 'none',
}

export function MeltingBatchFormModal({
  isOpen,
  onClose,
  onSuccess,
  editBatch,
  defaultBuybackNumber,
}: MeltingBatchFormModalProps) {
  const titleId = useId()
  const isEditing = Boolean(editBatch?.id)

  const [lookups, setLookups] = useState<MeltingLookups | null>(null)
  const [loadingLookups, setLoadingLookups] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const [touched, setTouched] = useState<Record<string, boolean>>({})

  // Core simplified batch fields
  const [metalType, setMetalType] = useState<MeltingMetalType>('GOLD')
  const [processType, setProcessType] = useState<MeltingProcessType>('MELTING')
  const [inputPurity, setInputPurity] = useState<string>('22K')
  const [targetOutputPurity, setTargetOutputPurity] = useState<string>('22K')
  const [grossWeight, setGrossWeight] = useState<string>('')
  const [netWeight, setNetWeight] = useState<string>('')
  const [actualOutputNetWeight, setActualOutputNetWeight] = useState<string>('')
  const [operatorEmployeeId, setOperatorEmployeeId] = useState<string>('')
  const [destWarehouseId, setDestWarehouseId] = useState<string>('')
  const [destLocationId, setDestLocationId] = useState<string>('')
  const [notes, setNotes] = useState<string>('')
  const [varianceExplanation, setVarianceExplanation] = useState<string>('')

  // Silently preserved metadata when editing existing drafts or launching from buyback
  const [preservedMeta, setPreservedMeta] = useState<{
    meltingDateTime?: string
    inputSource: MeltingInputSource
    ownershipType: MeltingOwnershipType
    targetOutputForm: MeltingTargetForm
    targetOutputFormCustom?: string
    sourceWarehouseId?: string
    sourceLocationId?: string
    supplierId?: string
    customerId?: string
    karigarId?: string
    counterpartyName?: string
    referenceDocumentNumber?: string
    outputBatchNumber?: string
    outputGrossWeightEdit?: string
    inputs?: any[]
    alloys?: any[]
  }>({
    inputSource: defaultBuybackNumber ? 'OLD_JEWELLERY' : 'EXISTING_INVENTORY',
    ownershipType: 'COMPANY',
    targetOutputForm: 'HALLMARK_INGOT',
  })

  // Load lightweight lookup data when modal opens
  useEffect(() => {
    if (!isOpen) return
    let cancelled = false
    setLoadingLookups(true)
    setServerError(null)
    setTouched({})

    if (!editBatch) {
      setMetalType('GOLD')
      setProcessType('MELTING')
      setInputPurity('22K')
      setTargetOutputPurity('22K')
      setGrossWeight('')
      setNetWeight('')
      setActualOutputNetWeight('')
      setOperatorEmployeeId('')
      setDestWarehouseId('')
      setDestLocationId('')
      setNotes('')
      setVarianceExplanation('')
      setPreservedMeta({
        meltingDateTime: new Date().toISOString(),
        inputSource: defaultBuybackNumber ? 'OLD_JEWELLERY' : 'EXISTING_INVENTORY',
        ownershipType: 'COMPANY',
        targetOutputForm: 'HALLMARK_INGOT',
      })
    }

    metalsApi
      .getMeltingLookups()
      .then((res) => {
        if (cancelled) return
        setLookups(res)
        if (!editBatch) {
          const activeWh =
            res.warehouses.find((w) => w.status === 'ACTIVE' && w.locations.some((l) => l.status === 'ACTIVE')) ||
            res.warehouses.find((w) => w.status === 'ACTIVE') ||
            res.warehouses[0]
          if (activeWh) {
            setDestWarehouseId(activeWh.id)
            const firstBin = activeWh.locations.find((l) => l.status === 'ACTIVE')
            if (firstBin) setDestLocationId(firstBin.id)
          }
          setPreservedMeta((prev) => ({
            ...prev,
            outputBatchNumber: res.nextBatchLot || undefined,
          }))

          if (defaultBuybackNumber) {
            const matched = res.eligibleStock.find((s) => s.itemCode.includes(defaultBuybackNumber))
            if (matched) {
              setMetalType(matched.metalType)
              setInputPurity(matched.purity)
              setTargetOutputPurity(matched.purity)
              setGrossWeight(String(matched.grossWeight))
              setNetWeight(String(matched.availableNetWeight))
              setPreservedMeta((prev) => ({
                ...prev,
                inputSource: 'OLD_JEWELLERY',
                sourceWarehouseId: matched.warehouseId,
                sourceLocationId: matched.locationId || undefined,
                inputs: [
                  {
                    inventoryItemId: matched.id,
                    inputSource: 'OLD_JEWELLERY',
                    ownershipType: 'COMPANY',
                    warehouseId: matched.warehouseId,
                    locationId: matched.locationId || undefined,
                    itemCode: matched.itemCode,
                    itemName: matched.name,
                    batchLot: matched.batchLot || undefined,
                    purity: matched.purity,
                    purityPercent: resolvePurityPercentForMetal(matched.metalType, matched.purity),
                    grossWeight: Number(matched.grossWeight),
                    netWeight: Number(matched.availableNetWeight),
                    notes: `Old gold ${defaultBuybackNumber}`,
                  },
                ],
              }))
            }
          }
        }
      })
      .catch((err: any) => {
        if (!cancelled) setServerError(err?.message || 'Failed to load melting setup data.')
      })
      .finally(() => {
        if (!cancelled) setLoadingLookups(false)
      })

    return () => {
      cancelled = true
    }
  }, [isOpen, editBatch, defaultBuybackNumber])

  // Populate fields when editing a DRAFT / REJECTED batch
  useEffect(() => {
    if (!isOpen || !editBatch) return
    const mt = (editBatch.metalType || 'GOLD').toUpperCase() as MeltingMetalType
    setMetalType(mt)
    setProcessType((editBatch.processType || 'MELTING') as MeltingProcessType)
    setInputPurity(editBatch.inputPurity || METAL_PURITY_CATALOG[mt][0].code)
    setTargetOutputPurity(editBatch.targetOutputPurity || editBatch.outputPurity || METAL_PURITY_CATALOG[mt][0].code)
    setGrossWeight(Number(editBatch.inputGrossWeight) > 0 ? String(editBatch.inputGrossWeight) : '')
    setNetWeight(Number(editBatch.inputNetWeight) > 0 ? String(editBatch.inputNetWeight) : '')
    setActualOutputNetWeight(Number(editBatch.outputNetWeight) > 0 ? String(editBatch.outputNetWeight) : '')
    setOperatorEmployeeId(editBatch.operatorEmployeeId || '')
    setDestWarehouseId(editBatch.warehouseId || '')
    setDestLocationId(editBatch.destinationLocationId || '')
    setNotes(editBatch.notes || '')
    setVarianceExplanation(editBatch.varianceExplanation || '')
    setPreservedMeta({
      meltingDateTime: editBatch.meltingDateTime ? String(editBatch.meltingDateTime) : undefined,
      inputSource: (editBatch.inputSource || 'EXISTING_INVENTORY') as MeltingInputSource,
      ownershipType: (editBatch.ownershipType || 'COMPANY') as MeltingOwnershipType,
      targetOutputForm: (editBatch.targetOutputForm || 'HALLMARK_INGOT') as MeltingTargetForm,
      targetOutputFormCustom: editBatch.targetOutputFormCustom || undefined,
      sourceWarehouseId: editBatch.sourceWarehouseId || editBatch.warehouseId || undefined,
      sourceLocationId: editBatch.sourceLocationId || undefined,
      supplierId: editBatch.supplierId || undefined,
      customerId: editBatch.customerId || undefined,
      karigarId: editBatch.karigarId || undefined,
      counterpartyName: editBatch.counterpartyName || undefined,
      referenceDocumentNumber: editBatch.referenceDocumentNumber || undefined,
      outputBatchNumber: editBatch.outputBatchNumber || undefined,
      outputGrossWeightEdit:
        Number(editBatch.outputGrossWeight) > 0 ? String(editBatch.outputGrossWeight) : undefined,
      inputs:
        editBatch.inputs && editBatch.inputs.length > 0 && editBatch.inputs.some((i) => i.inventoryItemId || i.karigarMovementId)
          ? editBatch.inputs.map((inp) => ({
              inventoryItemId: inp.inventoryItemId || undefined,
              karigarMovementId: inp.karigarMovementId || undefined,
              inputSource: inp.inputSource || editBatch.inputSource || 'EXISTING_INVENTORY',
              ownershipType: editBatch.ownershipType || 'COMPANY',
              warehouseId: inp.warehouseId || editBatch.sourceWarehouseId || undefined,
              locationId: inp.locationId || undefined,
              itemCode: inp.itemCode || undefined,
              itemName: inp.itemName || undefined,
              batchLot: inp.batchLot || undefined,
              purity: inp.purity,
              purityPercent: Number(inp.purityPercent),
              grossWeight: Number(inp.grossWeight),
              netWeight: Number(inp.netWeight),
              notes: inp.notes || undefined,
            }))
          : undefined,
      alloys:
        editBatch.alloys && editBatch.alloys.length > 0
          ? editBatch.alloys.map((al) => ({
              sourceType: al.sourceType || 'WORKSHOP_CONSUMABLE',
              inventoryItemId: al.inventoryItemId || undefined,
              warehouseId: al.warehouseId || undefined,
              locationId: al.locationId || undefined,
              alloyType: al.alloyType,
              alloyPurity: al.alloyPurity,
              alloyPurityPercent: Number(al.alloyPurityPercent),
              alloyWeight: Number(al.alloyWeight),
              notes: al.notes || undefined,
            }))
          : undefined,
    })
  }, [isOpen, editBatch])

  // Escape key closes modal
  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, submitting, onClose])

  const handleMetalTypeChange = (nextMetal: MeltingMetalType) => {
    setMetalType(nextMetal)
    const defaultOpt = METAL_PURITY_CATALOG[nextMetal][0]
    setInputPurity(defaultOpt.code)
    setTargetOutputPurity(defaultOpt.code)
  }

  const purityOptions = METAL_PURITY_CATALOG[metalType]

  const destWarehouse = useMemo(
    () => lookups?.warehouses.find((w) => w.id === destWarehouseId && w.status === 'ACTIVE') || null,
    [lookups, destWarehouseId]
  )
  const destBins = useMemo(() => {
    if (!destWarehouse) return []
    return destWarehouse.locations.filter((l) => l.status === 'ACTIVE')
  }, [destWarehouse])
  const selectedDestBin = useMemo(
    () => destBins.find((l) => l.id === destLocationId) || null,
    [destBins, destLocationId]
  )

  const handleDestWarehouseChange = (whId: string) => {
    setDestWarehouseId(whId)
    const wh = lookups?.warehouses.find((w) => w.id === whId && w.status === 'ACTIVE')
    const firstBin = wh?.locations.find((l) => l.status === 'ACTIVE')
    setDestLocationId(firstBin?.id || '')
  }

  const massBalance = useMemo(() => {
    const inPct = resolvePurityPercentForMetal(metalType, inputPurity)
    const outPct = resolvePurityPercentForMetal(metalType, targetOutputPurity)
    return computeMeltingMassBalance({
      metalType,
      inputPurity,
      inputPurityPercent: inPct,
      inputGrossWeight: Number(grossWeight || 0),
      inputNetWeight: Number(netWeight || 0),
      outputPurity: targetOutputPurity,
      outputPurityPercent: outPct,
      targetOutputPurity,
      targetOutputPurityPercent: outPct,
      outputNetWeight: Number(actualOutputNetWeight || 0),
      alloys: preservedMeta.alloys,
    })
  }, [metalType, inputPurity, targetOutputPurity, grossWeight, netWeight, actualOutputNetWeight, preservedMeta.alloys])

  const fieldErrors = useMemo(() => {
    const errs: Record<string, string> = {}
    if (!destWarehouseId) errs.destWarehouseId = 'Select an active destination warehouse.'
    if (destBins.length > 0 && !destLocationId) {
      errs.destLocationId = 'Select an active destination bin in this warehouse.'
    }
    if (!isPurityValidForMetal(metalType, inputPurity)) {
      errs.inputPurity = `${inputPurity} is invalid for ${metalType}.`
    }
    if (!isPurityValidForMetal(metalType, targetOutputPurity)) {
      errs.targetOutputPurity = `${targetOutputPurity} is invalid for ${metalType}.`
    }
    if (
      massBalance.inputNetWeight > 99999999.9999 ||
      massBalance.inputGrossWeight > 99999999.9999 ||
      Number(actualOutputNetWeight || 0) > 99999999.9999
    ) {
      errs.inputNetWeight = 'Weight exceeds maximum allowed database limit (< 100,000,000 g).'
    } else if (massBalance.inputNetWeight <= 0 || massBalance.inputGrossWeight <= 0) {
      errs.inputNetWeight = 'Enter positive gross and net weights.'
    } else if (massBalance.inputNetWeight > massBalance.inputGrossWeight) {
      errs.inputNetWeight = 'Net weight cannot exceed gross weight.'
    }
    if (processType === 'MELTING' && massBalance.isPurityIncreaseOverMix) {
      errs.processType =
        'Melting alone cannot increase purity. Switch Process to "Melting + Alloying" or "Melting + Chemical Refining".'
    }
    return errs
  }, [
    destWarehouseId,
    destBins.length,
    destLocationId,
    metalType,
    inputPurity,
    targetOutputPurity,
    massBalance,
    actualOutputNetWeight,
    processType,
  ])

  const markTouched = (name: string) => setTouched((prev) => (prev[name] ? prev : { ...prev, [name]: true }))

  const submitWithMode = async (mode: 'DRAFT' | 'PENDING_APPROVAL') => {
    setTouched({
      destWarehouseId: true,
      destLocationId: true,
      inputPurity: true,
      targetOutputPurity: true,
      inputNetWeight: true,
      processType: true,
    })
    setServerError(null)

    if (Object.keys(fieldErrors).length > 0) {
      setServerError(Object.values(fieldErrors)[0])
      return
    }
    if (mode === 'PENDING_APPROVAL' && massBalance.requiresVarianceApproval && varianceExplanation.trim().length < 5) {
      setServerError('Recovery exceeds 100% or shows physical weight gain. Provide a written explanation before submitting for approval.')
      return
    }

    setSubmitting(true)
    try {
      const inPct = resolvePurityPercentForMetal(metalType, inputPurity)
      const outPct = resolvePurityPercentForMetal(metalType, targetOutputPurity)
      const outNet = Number(actualOutputNetWeight || 0)
      const outGross =
        outNet > 0
          ? Math.max(outNet, Number(preservedMeta.outputGrossWeightEdit || 0) || outNet)
          : 0

      const payload: Record<string, any> = {
        workflowMode: mode,
        meltingDateTime: preservedMeta.meltingDateTime || new Date().toISOString(),
        metalType,
        processType,
        inputSource: preservedMeta.inputSource,
        ownershipType: preservedMeta.ownershipType,
        inputPurity,
        inputPurityPercent: inPct,
        inputGrossWeight: massBalance.inputGrossWeight,
        inputNetWeight: massBalance.inputNetWeight,
        sourceWarehouseId: preservedMeta.sourceWarehouseId || destWarehouseId,
        sourceLocationId: preservedMeta.sourceLocationId || undefined,
        supplierId: preservedMeta.supplierId,
        customerId: preservedMeta.customerId,
        karigarId: preservedMeta.karigarId,
        counterpartyName: preservedMeta.counterpartyName,
        referenceDocumentNumber: preservedMeta.referenceDocumentNumber,
        targetOutputPurity,
        targetOutputPurityPercent: outPct,
        targetOutputForm: preservedMeta.targetOutputForm,
        targetOutputFormCustom: preservedMeta.targetOutputFormCustom,
        expectedOutputWeight: massBalance.expectedOutputWeight,
        outputPurity: targetOutputPurity,
        outputPurityPercent: outPct,
        outputGrossWeight: outGross,
        outputNetWeight: outNet,
        operatorEmployeeId: operatorEmployeeId || undefined,
        operatorName: lookups?.employees.find((e) => e.id === operatorEmployeeId)?.name || undefined,
        warehouseId: destWarehouseId,
        destinationVaultName: selectedDestBin?.zone || undefined,
        destinationLocationId: destLocationId || undefined,
        outputBatchNumber: preservedMeta.outputBatchNumber,
        varianceExplanation: varianceExplanation.trim() || undefined,
        notes: notes.trim() || undefined,
        inputs: preservedMeta.inputs,
        alloys: preservedMeta.alloys,
      }

      if (isEditing && editBatch) {
        const updated = await metalsApi.updateMelting(editBatch.id, payload)
        onSuccess(updated, 'UPDATED')
      } else {
        const res = await metalsApi.createMelting(payload)
        const batch = res?.melting || res
        onSuccess(batch, mode)
      }
      onClose()
    } catch (err: any) {
      setServerError(err?.message || 'Failed to save melting batch.')
    } finally {
      setSubmitting(false)
    }
  }

  if (!isOpen) return null

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 500,
        background: 'rgba(0,0,0,0.55)',
        backdropFilter: 'blur(2px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        style={{
          background: 'var(--color-card)',
          color: 'var(--color-foreground)',
          border: '1px solid var(--color-border)',
          borderRadius: 10,
          width: 640,
          maxWidth: '96vw',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 16px 48px rgba(0,0,0,0.32)',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 18px',
            borderBottom: '1px solid var(--color-border)',
            background: 'hsl(var(--muted) / 0.3)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 8,
                background: 'rgba(245, 158, 11, 0.14)',
                color: 'hsl(var(--primary))',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Flame size={18} />
            </div>
            <div>
              <h2 id={titleId} style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--color-foreground)' }}>
                {isEditing ? `Edit Melting Batch ${editBatch?.meltingNumber}` : 'New Melting & Recovery Batch'}
              </h2>
              <p style={{ margin: 0, fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                Quick precious metal melting & vault recovery entry
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              style={{
                fontFamily: 'monospace',
                fontSize: 11.5,
                fontWeight: 600,
                padding: '3px 8px',
                borderRadius: 6,
                border: '1px solid color-mix(in srgb, hsl(var(--primary)) 35%, transparent)',
                background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)',
                color: 'hsl(var(--primary))',
              }}
            >
              {isEditing ? editBatch?.meltingNumber : lookups?.nextMeltingNumber || 'MELT-NEW'}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close melting batch modal"
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: 'var(--color-muted-foreground)',
                padding: 4,
              }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            submitWithMode('PENDING_APPROVAL')
          }}
          noValidate
          style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}
        >
          <div style={{ padding: 18, overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 14 }}>
            {loadingLookups && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'hsl(var(--muted) / 0.25)',
                  fontSize: 12,
                  color: 'var(--color-muted-foreground)',
                }}
              >
                <Loader2 size={14} className="animate-spin" style={{ color: 'hsl(var(--primary))' }} />
                Loading active vaults and bins...
              </div>
            )}

            {serverError && (
              <div
                role="alert"
                aria-live="assertive"
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 8,
                  padding: '9px 12px',
                  borderRadius: 6,
                  border: '1px solid rgba(239, 68, 68, 0.4)',
                  background: 'rgba(239, 68, 68, 0.1)',
                  color: '#ef4444',
                  fontSize: 12.5,
                  fontWeight: 500,
                }}
              >
                <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{serverError}</span>
              </div>
            )}

            {/* Row 1: Metal & Process */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label htmlFor="melt-metal-type" style={labelStyle}>
                  Metal Type *
                </label>
                <select
                  id="melt-metal-type"
                  value={metalType}
                  onChange={(e) => handleMetalTypeChange(e.target.value as MeltingMetalType)}
                  style={fieldStyle}
                >
                  <option value="GOLD">Gold (AU)</option>
                  <option value="SILVER">Silver (AG)</option>
                  <option value="PLATINUM">Platinum (PT)</option>
                </select>
              </div>

              <div>
                <label htmlFor="melt-process-type" style={labelStyle}>
                  Process Type *
                </label>
                <select
                  id="melt-process-type"
                  value={processType}
                  onChange={(e) => {
                    markTouched('processType')
                    setProcessType(e.target.value as MeltingProcessType)
                  }}
                  style={fieldStyle}
                >
                  {Object.entries(PROCESS_TYPE_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Row 2: Input Purity & Target Output Purity */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label htmlFor="melt-in-purity" style={labelStyle}>
                  Input Purity ({metalType}) *
                </label>
                <select
                  id="melt-in-purity"
                  value={inputPurity}
                  aria-invalid={Boolean(touched.inputPurity && fieldErrors.inputPurity)}
                  onBlur={() => markTouched('inputPurity')}
                  onChange={(e) => setInputPurity(e.target.value)}
                  style={fieldStyle}
                >
                  {purityOptions.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="melt-target-purity" style={labelStyle}>
                  Target Output Purity *
                </label>
                <select
                  id="melt-target-purity"
                  value={targetOutputPurity}
                  aria-invalid={Boolean(touched.targetOutputPurity && fieldErrors.targetOutputPurity)}
                  onBlur={() => markTouched('targetOutputPurity')}
                  onChange={(e) => setTargetOutputPurity(e.target.value)}
                  style={fieldStyle}
                >
                  {purityOptions.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.targetLabel}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {fieldErrors.processType && (
              <div
                role="alert"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 10px',
                  borderRadius: 6,
                  border: '1px solid rgba(245, 158, 11, 0.45)',
                  background: 'rgba(245, 158, 11, 0.1)',
                  color: '#f59e0b',
                  fontSize: 12,
                }}
              >
                <AlertTriangle size={14} style={{ flexShrink: 0 }} />
                <span>{fieldErrors.processType}</span>
              </div>
            )}

            {/* Row 3: Input Gross Weight & Net Weight */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label htmlFor="melt-gross-wt" style={labelStyle}>
                  Gross Weight (g) *
                </label>
                <input
                  id="melt-gross-wt"
                  type="number"
                  step="0.0001"
                  min="0.001"
                  value={grossWeight}
                  onBlur={() => markTouched('inputNetWeight')}
                  onChange={(e) => setGrossWeight(e.target.value)}
                  placeholder="0.000"
                  style={fieldStyle}
                />
              </div>

              <div>
                <label htmlFor="melt-net-wt" style={labelStyle}>
                  Net Weight (g) *
                </label>
                <input
                  id="melt-net-wt"
                  type="number"
                  step="0.0001"
                  min="0.001"
                  value={netWeight}
                  aria-invalid={Boolean(touched.inputNetWeight && fieldErrors.inputNetWeight)}
                  onBlur={() => markTouched('inputNetWeight')}
                  onChange={(e) => setNetWeight(e.target.value)}
                  placeholder="0.000"
                  style={fieldStyle}
                />
                {touched.inputNetWeight && fieldErrors.inputNetWeight && (
                  <p role="status" style={{ margin: '4px 0 0', fontSize: 11.5, color: '#ef4444' }}>
                    {fieldErrors.inputNetWeight}
                  </p>
                )}
              </div>
            </div>

            {/* Row 4: Actual Output Weight & Operator */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label htmlFor="melt-actual-net" style={labelStyle}>
                  Actual Output Net Weight (g)
                </label>
                <input
                  id="melt-actual-net"
                  type="number"
                  step="0.0001"
                  min="0"
                  value={actualOutputNetWeight}
                  onChange={(e) => setActualOutputNetWeight(e.target.value)}
                  placeholder="0.000"
                  style={fieldStyle}
                />
              </div>

              <div>
                <label htmlFor="melt-operator" style={labelStyle}>
                  Operator (Optional)
                </label>
                <select
                  id="melt-operator"
                  value={operatorEmployeeId}
                  onChange={(e) => setOperatorEmployeeId(e.target.value)}
                  style={fieldStyle}
                >
                  <option value="">Workshop Default / Select...</option>
                  {lookups?.employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Row 5: Destination Warehouse & Bin */}
            <div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label htmlFor="melt-dest-wh" style={labelStyle}>
                    Destination Warehouse *
                  </label>
                  <select
                    id="melt-dest-wh"
                    value={destWarehouseId}
                    onBlur={() => markTouched('destWarehouseId')}
                    onChange={(e) => handleDestWarehouseChange(e.target.value)}
                    style={fieldStyle}
                  >
                    <option value="">Select Active Warehouse...</option>
                    {lookups?.warehouses
                      .filter((w) => w.status === 'ACTIVE')
                      .map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name} {w.branch ? `(${w.branch.name})` : ''}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="melt-dest-bin" style={labelStyle}>
                    Destination Bin{destBins.length > 0 ? ' *' : ''}
                  </label>
                  <select
                    id="melt-dest-bin"
                    value={destLocationId}
                    disabled={!destWarehouse || destBins.length === 0}
                    aria-invalid={Boolean(touched.destLocationId && fieldErrors.destLocationId)}
                    onBlur={() => markTouched('destLocationId')}
                    onChange={(e) => setDestLocationId(e.target.value)}
                    style={{
                      ...fieldStyle,
                      opacity: !destWarehouse || destBins.length === 0 ? 0.6 : 1,
                    }}
                  >
                    <option value="">
                      {destBins.length === 0 ? 'No active bins in warehouse' : 'Select Active Bin...'}
                    </option>
                    {destBins.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.zone ? `${b.zone} / ` : ''}
                        {b.bin}
                      </option>
                    ))}
                  </select>
                  {touched.destLocationId && fieldErrors.destLocationId && (
                    <p role="status" style={{ margin: '4px 0 0', fontSize: 11.5, color: '#ef4444' }}>
                      {fieldErrors.destLocationId}
                    </p>
                  )}
                </div>
              </div>

              {destWarehouse && selectedDestBin && (
                <div
                  style={{
                    marginTop: 6,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 11.5,
                    color: 'var(--color-muted-foreground)',
                  }}
                >
                  <MapPin size={12} style={{ color: '#10b981', flexShrink: 0 }} />
                  <span>
                    {destWarehouse.branch?.name ? `${destWarehouse.branch.name} · ` : ''}
                    {selectedDestBin.zone || 'DEFAULT'} / {selectedDestBin.bin}
                    {selectedDestBin.description ? ` · ${selectedDestBin.description}` : ''}
                  </span>
                </div>
              )}
            </div>

            {/* Compact Live Mass-Balance Summary */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, 1fr)',
                gap: 8,
                padding: '10px 12px',
                borderRadius: 8,
                border: '1px solid var(--color-border)',
                background: 'hsl(var(--muted) / 0.28)',
              }}
            >
              <div>
                <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>Input Fine</div>
                <div style={{ fontFamily: 'monospace', fontSize: 13, fontWeight: 700 }}>
                  {massBalance.inputFineWeight.toFixed(3)} g
                </div>
              </div>
              <div>
                <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>Output Fine</div>
                <div style={{ fontFamily: 'monospace', fontSize: 13, fontWeight: 700, color: '#10b981' }}>
                  {massBalance.outputFineWeight.toFixed(3)} g
                </div>
              </div>
              <div>
                <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>Recovery %</div>
                <div
                  style={{
                    fontFamily: 'monospace',
                    fontSize: 13,
                    fontWeight: 700,
                    color: massBalance.requiresVarianceApproval ? '#ef4444' : 'hsl(var(--primary))',
                  }}
                >
                  {massBalance.recoveryPercentage.toFixed(2)}%
                </div>
              </div>
              <div>
                <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>Melting Loss</div>
                <div style={{ fontFamily: 'monospace', fontSize: 13, fontWeight: 700, color: '#ef4444' }}>
                  {massBalance.fineMetalLoss.toFixed(3)} g
                </div>
              </div>
            </div>

            {massBalance.requiresVarianceApproval && (
              <div
                role="alert"
                style={{
                  padding: 10,
                  borderRadius: 8,
                  border: '1px solid rgba(239, 68, 68, 0.45)',
                  background: 'rgba(239, 68, 68, 0.08)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: '#ef4444' }}>
                  <AlertTriangle size={14} style={{ flexShrink: 0 }} />
                  Recovery exceeds 100% or physical weight gain detected — explanation required.
                </div>
                <div>
                  <label htmlFor="melt-var-expl" style={{ ...labelStyle, color: '#ef4444' }}>
                    Variance Explanation *
                  </label>
                  <input
                    id="melt-var-expl"
                    type="text"
                    value={varianceExplanation}
                    onChange={(e) => setVarianceExplanation(e.target.value)}
                    placeholder="Explain prior crucible residue or recovery adjustment..."
                    style={fieldStyle}
                  />
                </div>
              </div>
            )}

            {/* Notes */}
            <div>
              <label htmlFor="melt-notes" style={labelStyle}>
                Notes (Optional)
              </label>
              <input
                id="melt-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional melting or recovery notes..."
                style={fieldStyle}
              />
            </div>
          </div>

          {/* Footer */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 10,
              padding: '12px 18px',
              borderTop: '1px solid var(--color-border)',
              background: 'hsl(var(--muted) / 0.25)',
            }}
          >
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="btn btn-secondary btn-sm"
              style={{ padding: '7px 14px', borderRadius: 6 }}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => submitWithMode('DRAFT')}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 6 }}
            >
              {submitting ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
              {isEditing ? 'Save Draft Changes' : 'Save as Draft'}
            </button>
            {!isEditing && (
              <button
                type="submit"
                disabled={submitting}
                className="btn btn-primary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 16px', borderRadius: 6, fontWeight: 600 }}
              >
                {submitting ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                Submit for Approval
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}
