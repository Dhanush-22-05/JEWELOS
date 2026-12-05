import { useState, useMemo } from 'react'
import {
  Truck,
  ArrowRightLeft,
  ShieldCheck,
  Search,
  Lock,
  Clock,
  AlertCircle,
  X,
} from 'lucide-react'
import {
  useEligibleTransitTransfers,
  useCreateTransitDispatch,
  type TransitDispatch,
} from '@/api/logisticsApi'

export interface CreateTransitDispatchModalProps {
  isOpen: boolean
  onClose: () => void
  onCreated?: (dispatch: TransitDispatch) => void
}

export function CreateTransitDispatchModal({
  isOpen,
  onClose,
  onCreated,
}: CreateTransitDispatchModalProps) {
  const createMutation = useCreateTransitDispatch()
  const { data: eligibleTransfers = [], isLoading, isError } = useEligibleTransitTransfers(isOpen)
  const [transferSearch, setTransferSearch] = useState('')
  const [stockTransferId, setStockTransferId] = useState('')
  const [securitySealNo, setSecuritySealNo] = useState('')
  const [transportMode, setTransportMode] = useState<TransitDispatch['transportMode']>('ARMORED_VAN')
  const [custodianName, setCustodianName] = useState('')
  const [dispatchDateTime, setDispatchDateTime] = useState(() => {
    const now = new Date()
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset())
    return now.toISOString().slice(0, 16)
  })
  const [transportReference, setTransportReference] = useState('')
  const [vehicleNumber, setVehicleNumber] = useState('')
  const [expectedArrival, setExpectedArrival] = useState('')
  const [notes, setNotes] = useState('')
  const [submitError, setSubmitError] = useState<string | null>(null)

  const selectedTransfer = eligibleTransfers.find(transfer => transfer.id === stockTransferId)

  const visibleTransfers = useMemo(() => {
    const query = transferSearch.trim().toLowerCase()
    if (!query) return eligibleTransfers
    return eligibleTransfers.filter(transfer => {
      const itemText = (transfer.items || [])
        .map(item => [item.inventoryItem?.sku, item.requestedSku, item.inventoryItem?.name, item.requestedName, item.inventoryItem?.purity, item.product?.purity].filter(Boolean).join(' '))
        .join(' ')
      return [
        transfer.transferNumber,
        transfer.sourceWarehouse?.branch?.name,
        (transfer as any).sourceBranch?.name,
        transfer.sourceWarehouse?.name,
        transfer.destWarehouse?.branch?.name,
        (transfer as any).destBranch?.name,
        transfer.destWarehouse?.name,
        itemText,
      ].filter(Boolean).join(' ').toLowerCase().includes(query)
    })
  }, [eligibleTransfers, transferSearch])

  if (!isOpen) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedTransfer) return
    setSubmitError(null)

    try {
      const created = await createMutation.mutateAsync({
        stockTransferId: selectedTransfer.id,
        securitySealNo: securitySealNo.trim(),
        transportMode,
        custodianName: custodianName.trim(),
        dispatchedAt: new Date(dispatchDateTime).toISOString(),
        ...(transportReference.trim() ? { transportReference: transportReference.trim() } : {}),
        ...(vehicleNumber.trim() ? { vehicleNumber: vehicleNumber.trim() } : {}),
        ...(expectedArrival ? { expectedArrival: new Date(expectedArrival).toISOString() } : {}),
        notes: notes.trim(),
      })
      if (onCreated) onCreated(created)
      onClose()
    } catch (e: any) {
      setSubmitError(e?.message || 'Failed to create transit dispatch.')
    }
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.72)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100,
        padding: 16,
      }}
    >
      <div
        style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 12,
          width: '100%',
          maxWidth: 740,
          overflow: 'hidden',
          boxShadow: '0 24px 48px -12px rgba(0, 0, 0, 0.5)',
          display: 'flex',
          flexDirection: 'column',
          maxHeight: '92vh',
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--color-border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: 'color-mix(in srgb, var(--color-card) 92%, var(--color-background))',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 8,
                background: 'color-mix(in srgb, var(--color-primary) 15%, transparent)',
                border: '1px solid color-mix(in srgb, var(--color-primary) 30%, transparent)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--color-primary)',
                flexShrink: 0,
              }}
            >
              <Truck size={19} />
            </div>
            <div>
              <h3
                style={{
                  fontSize: 16,
                  fontWeight: 700,
                  margin: 0,
                  color: 'var(--color-foreground)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                New Inter-Branch Transit Dispatch
                <span
                  style={{
                    fontSize: 10,
                    padding: '2px 8px',
                    borderRadius: 9999,
                    background: 'color-mix(in srgb, var(--color-primary) 18%, transparent)',
                    color: 'var(--color-primary)',
                    fontWeight: 600,
                    border: '1px solid color-mix(in srgb, var(--color-primary) 30%, transparent)',
                  }}
                >
                  SECURE CUSTODY
                </span>
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                Authorize and record custody transfer for inter-branch inventory movement
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'none',
              border: '1px solid var(--color-border)',
              color: 'var(--color-muted-foreground)',
              cursor: 'pointer',
              width: 32,
              height: 32,
              borderRadius: 6,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'background 0.15s ease',
            }}
            onMouseEnter={e => {
              e.currentTarget.style.background = 'var(--color-muted)'
            }}
            onMouseLeave={e => {
              e.currentTarget.style.background = 'none'
            }}
            title="Close"
          >
            <X size={16} />
          </button>
        </div>

        {/* Modal Form */}
        <form
          onSubmit={handleSubmit}
          style={{
            padding: 20,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            overflowY: 'auto',
          }}
        >
          {submitError && (
            <div
              role="alert"
              style={{
                padding: '10px 14px',
                borderRadius: 6,
                color: 'hsl(var(--destructive))',
                background: 'color-mix(in srgb, hsl(var(--destructive)) 10%, transparent)',
                fontSize: 12.5,
                border: '1px solid color-mix(in srgb, hsl(var(--destructive)) 25%, transparent)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <AlertCircle size={15} style={{ flexShrink: 0 }} />
              <span>{submitError}</span>
            </div>
          )}

          {/* Section 1: Stock Transfer & Route Selection */}
          <div
            style={{
              background: 'color-mix(in srgb, var(--color-card) 60%, var(--color-background))',
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              padding: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                fontWeight: 700,
                color: 'var(--color-foreground)',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              }}
            >
              <ArrowRightLeft size={14} style={{ color: 'var(--color-primary)' }} />
              <span>1. Source Transfer & Route Selection</span>
            </div>

            {/* Search Input */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>
                Search eligible Stock Transfers
              </label>
              <div style={{ position: 'relative' }}>
                <Search
                  size={15}
                  style={{
                    position: 'absolute',
                    left: 12,
                    top: 12,
                    color: 'var(--color-muted-foreground)',
                    pointerEvents: 'none',
                  }}
                />
                <input
                  data-testid="modal-dispatch-transfer-search"
                  type="search"
                  value={transferSearch}
                  onChange={event => setTransferSearch(event.target.value)}
                  placeholder="Search transfer number, branch, SKU or item"
                  style={{
                    width: '100%',
                    height: 38,
                    padding: '8px 12px 8px 36px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-card)',
                    color: 'var(--color-foreground)',
                    fontSize: 13,
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            </div>

            {/* Stock Transfer Select */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 12,
                  fontWeight: 600,
                  color: 'var(--color-foreground)',
                }}
              >
                <span>Stock Transfer</span>
                <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
              </label>
              <select
                data-testid="modal-dispatch-transfer-selector"
                required
                value={stockTransferId}
                onChange={event => setStockTransferId(event.target.value)}
                style={{
                  width: '100%',
                  height: 40,
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-card)',
                  color: 'var(--color-foreground)',
                  fontSize: 13,
                }}
              >
                <option value="">
                  {isLoading ? 'Loading eligible transfers…' : 'Select an accepted inter-branch transfer'}
                </option>
                {visibleTransfers.map(transfer => {
                  const src =
                    transfer.sourceWarehouse?.branch?.name ||
                    (transfer as any).sourceBranch?.name ||
                    'Source'
                  const dst =
                    transfer.destWarehouse?.branch?.name ||
                    (transfer as any).destBranch?.name ||
                    'Destination'
                  return (
                    <option key={transfer.id} value={transfer.id}>
                      {transfer.transferNumber} · {src} → {dst}
                    </option>
                  )
                })}
              </select>
            </div>

            {/* Alerts / Empty States */}
            {isError && (
              <div
                role="alert"
                style={{
                  padding: 10,
                  borderRadius: 6,
                  color: 'hsl(var(--destructive))',
                  background: 'color-mix(in srgb, hsl(var(--destructive)) 10%, transparent)',
                  fontSize: 12,
                  border: '1px solid color-mix(in srgb, hsl(var(--destructive)) 20%, transparent)',
                }}
              >
                Eligible Stock Transfers could not be loaded. Please retry after checking your connection.
              </div>
            )}
            {!isLoading && !isError && visibleTransfers.length === 0 && (
              <div
                style={{
                  padding: '10px 14px',
                  borderRadius: 6,
                  color: 'var(--color-muted-foreground)',
                  background: 'var(--color-muted)',
                  fontSize: 12,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  border: '1px solid var(--color-border)',
                }}
              >
                <AlertCircle size={15} style={{ flexShrink: 0, color: 'var(--color-muted-foreground)' }} />
                <span>
                  {eligibleTransfers.length === 0
                    ? 'No accepted inter-branch transfers are ready for dispatch from this branch.'
                    : 'No eligible transfers match your search.'}
                </span>
              </div>
            )}

            {/* Selected Transfer Details */}
            {selectedTransfer && (
              <section
                aria-label="Stock Transfer details"
                style={{
                  border: '1px solid var(--color-border)',
                  borderRadius: 8,
                  padding: 14,
                  display: 'grid',
                  gap: 12,
                  background: 'color-mix(in srgb, var(--color-card) 95%, var(--color-primary))',
                }}
              >
                {/* Summary Metrics */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                    gap: 10,
                  }}
                >
                  <div>
                    <small style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>
                      Transfer Request #
                    </small>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{selectedTransfer.transferNumber}</div>
                  </div>
                  <div>
                    <small style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>
                      Source Branch / Vault
                    </small>
                    <div style={{ fontWeight: 600 }}>
                      {selectedTransfer.sourceWarehouse?.branch?.name ||
                        (selectedTransfer as any).sourceBranch?.name ||
                        '—'}{' '}
                      / {selectedTransfer.sourceWarehouse?.name || '—'}
                    </div>
                  </div>
                  <div>
                    <small style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>
                      Destination Branch / Vault
                    </small>
                    <div style={{ fontWeight: 600 }}>
                      {selectedTransfer.destWarehouse?.branch?.name ||
                        (selectedTransfer as any).destBranch?.name ||
                        '—'}{' '}
                      / {selectedTransfer.destWarehouse?.name || '—'}
                    </div>
                  </div>
                  <div>
                    <small style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>
                      Total Articles
                    </small>
                    <div style={{ fontWeight: 600 }}>{selectedTransfer.items?.length || 0} items</div>
                  </div>
                  <div>
                    <small style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>
                      Gross Weight
                    </small>
                    <div style={{ fontWeight: 600 }}>
                      {(selectedTransfer.items || [])
                        .reduce((total, item) => total + Number(item.grossWeight || 0), 0)
                        .toFixed(4)}{' '}
                      g
                    </div>
                  </div>
                  <div>
                    <small style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>
                      Fine Weight
                    </small>
                    <div style={{ fontWeight: 600 }}>
                      {(selectedTransfer.items || [])
                        .reduce((total, item) => total + Number(item.fineWeight || 0), 0)
                        .toFixed(4)}{' '}
                      g
                    </div>
                  </div>
                </div>

                {/* Dual-Branch Acceptance Verification */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                    gap: 10,
                    background: 'var(--color-card)',
                    padding: 10,
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    fontSize: 12,
                  }}
                >
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        color: 'hsl(142, 65%, 45%)',
                        fontWeight: 700,
                        marginBottom: 4,
                      }}
                    >
                      <span>✔</span> Sending Branch Dispatch Acceptance
                    </div>
                    <div style={{ color: 'var(--color-muted-foreground)' }}>
                      Accepted by:{' '}
                      <strong style={{ color: 'var(--color-foreground)' }}>
                        {selectedTransfer.approvedByUser?.name ||
                          selectedTransfer.approvedByUserId ||
                          'Authorized Vault Officer'}
                      </strong>
                    </div>
                    <div style={{ color: 'var(--color-muted-foreground)' }}>
                      Date:{' '}
                      {selectedTransfer.approvedAt
                        ? new Date(selectedTransfer.approvedAt).toLocaleString()
                        : 'Ready for Dispatch'}
                    </div>
                    <div style={{ color: 'var(--color-muted-foreground)' }}>
                      Supplying Vault: {selectedTransfer.sourceWarehouse?.name || 'Main Vault'}
                    </div>
                  </div>
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        color: 'hsl(217, 91%, 60%)',
                        fontWeight: 700,
                        marginBottom: 4,
                      }}
                    >
                      <span>ℹ</span> Receiving Branch Request Initiation
                    </div>
                    <div style={{ color: 'var(--color-muted-foreground)' }}>
                      Initiated by:{' '}
                      <strong style={{ color: 'var(--color-foreground)' }}>
                        {selectedTransfer.requestedByUser?.name ||
                          selectedTransfer.requestedByUserId ||
                          'Authorized Store Manager'}
                      </strong>
                    </div>
                    <div style={{ color: 'var(--color-muted-foreground)' }}>
                      Requested: {new Date(selectedTransfer.createdAt).toLocaleString()}
                    </div>
                    <div style={{ color: 'var(--color-muted-foreground)' }}>
                      Target Vault: {selectedTransfer.destWarehouse?.name || 'Destination Vault'}
                    </div>
                  </div>
                </div>

                {/* Read-Only Items List */}
                <div
                  style={{
                    maxHeight: 180,
                    overflowY: 'auto',
                    borderTop: '1px solid var(--color-border)',
                    paddingTop: 8,
                  }}
                >
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      color: 'var(--color-muted-foreground)',
                      marginBottom: 6,
                      textTransform: 'uppercase',
                    }}
                  >
                    Pre-Allocated Stock Items &amp; Purity Details (Read-Only)
                  </div>
                  {(selectedTransfer.items || []).map(item => {
                    const purity = item.inventoryItem?.purity || item.product?.purity || '—'
                    const barcode = item.inventoryItem?.barcode
                      ? ` · Barcode: ${item.inventoryItem.barcode}`
                      : ''
                    return (
                      <div
                        key={item.id}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'minmax(0, 1fr) auto auto',
                          gap: 12,
                          padding: '6px 0',
                          borderBottom: '1px dashed var(--color-border)',
                          fontSize: 11,
                        }}
                      >
                        <span>
                          <strong style={{ fontFamily: 'monospace' }}>
                            {item.inventoryItem?.sku || item.requestedSku || item.product?.sku || 'SKU'}
                          </strong>
                          {' · '}
                          {item.inventoryItem?.name || item.requestedName || item.product?.name || 'Stock item'}
                          <span style={{ color: 'var(--color-muted-foreground)' }}>
                            {' '}
                            (Purity: {purity}
                            {barcode})
                          </span>
                        </span>
                        <span style={{ fontWeight: 600 }}>{Number(item.quantity).toFixed(4)} qty</span>
                        <span>
                          {Number(item.grossWeight || 0).toFixed(4)} g /{' '}
                          {Number(item.fineWeight || 0).toFixed(4)} g fine
                        </span>
                      </div>
                    )
                  })}
                </div>
              </section>
            )}
          </div>

          {/* Section 2: Custody & Security Authorization */}
          <div
            style={{
              background: 'color-mix(in srgb, var(--color-card) 60%, var(--color-background))',
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              padding: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                fontWeight: 700,
                color: 'var(--color-foreground)',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              }}
            >
              <ShieldCheck size={14} style={{ color: 'var(--color-primary)' }} />
              <span>2. Custody & Security Authorization</span>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    fontSize: 12,
                    fontWeight: 600,
                    color: 'var(--color-foreground)',
                  }}
                >
                  <span>Security Tamper Seal #</span>
                  <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                </label>
                <div style={{ position: 'relative' }}>
                  <Lock
                    size={14}
                    style={{
                      position: 'absolute',
                      left: 12,
                      top: 12,
                      color: 'var(--color-muted-foreground)',
                      pointerEvents: 'none',
                    }}
                  />
                  <input
                    data-testid="modal-dispatch-sealno"
                    required
                    placeholder="e.g. SL-2026-99881"
                    value={securitySealNo}
                    onChange={event => setSecuritySealNo(event.target.value)}
                    style={{
                      width: '100%',
                      height: 38,
                      padding: '8px 12px 8px 34px',
                      borderRadius: 6,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                      fontSize: 13,
                      boxSizing: 'border-box',
                      fontFamily: 'monospace',
                      letterSpacing: '0.05em',
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>
                  Transport Mode
                </label>
                <select
                  value={transportMode}
                  onChange={event => setTransportMode(event.target.value as TransitDispatch['transportMode'])}
                  style={{
                    width: '100%',
                    height: 38,
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-card)',
                    color: 'var(--color-foreground)',
                    fontSize: 13,
                    boxSizing: 'border-box',
                  }}
                >
                  <option value="ARMORED_VAN">Armored Van</option>
                  <option value="SECURED_COURIER">Secured Courier</option>
                  <option value="HAND_CARRY_ESCORT">Hand-Carry Escort</option>
                </select>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    fontSize: 12,
                    fontWeight: 600,
                    color: 'var(--color-foreground)',
                  }}
                >
                  <span>Custodian / Driver Name</span>
                  <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                </label>
                <input
                  data-testid="modal-dispatch-custodian"
                  required
                  placeholder="Full name of custodian"
                  value={custodianName}
                  onChange={event => setCustodianName(event.target.value)}
                  style={{
                    width: '100%',
                    height: 38,
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-card)',
                    color: 'var(--color-foreground)',
                    fontSize: 13,
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Section 3: Schedule & Transit Logistics */}
          <div
            style={{
              background: 'color-mix(in srgb, var(--color-card) 60%, var(--color-background))',
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              padding: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 12,
                fontWeight: 700,
                color: 'var(--color-foreground)',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
              }}
            >
              <Clock size={14} style={{ color: 'var(--color-primary)' }} />
              <span>3. Schedule &amp; Transit Logistics</span>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    fontSize: 12,
                    fontWeight: 600,
                    color: 'var(--color-foreground)',
                  }}
                >
                  <span>Dispatch Date &amp; Time</span>
                  <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                </label>
                <input
                  type="datetime-local"
                  required
                  value={dispatchDateTime}
                  onChange={event => setDispatchDateTime(event.target.value)}
                  style={{
                    width: '100%',
                    height: 38,
                    padding: '8px 10px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-card)',
                    color: 'var(--color-foreground)',
                    fontSize: 12,
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>
                  Expected Arrival (optional)
                </label>
                <input
                  type="datetime-local"
                  value={expectedArrival}
                  onChange={event => setExpectedArrival(event.target.value)}
                  style={{
                    width: '100%',
                    height: 38,
                    padding: '8px 10px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-card)',
                    color: 'var(--color-foreground)',
                    fontSize: 12,
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>
                  Vehicle Number (optional)
                </label>
                <input
                  placeholder="e.g. MH-01-AB-1234"
                  value={vehicleNumber}
                  onChange={event => setVehicleNumber(event.target.value)}
                  style={{
                    width: '100%',
                    height: 38,
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-card)',
                    color: 'var(--color-foreground)',
                    fontSize: 13,
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>
                  Transport Reference (optional)
                </label>
                <input
                  placeholder="e.g. AWB / Challan #"
                  value={transportReference}
                  onChange={event => setTransportReference(event.target.value)}
                  style={{
                    width: '100%',
                    height: 38,
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-card)',
                    color: 'var(--color-foreground)',
                    fontSize: 13,
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Section 4: Security Notes (optional) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>
              Security Notes (optional)
            </label>
            <textarea
              value={notes}
              onChange={event => setNotes(event.target.value)}
              placeholder="Enter additional transit precautions, escort badges, route checkpoints..."
              maxLength={1000}
              rows={3}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 13,
                boxSizing: 'border-box',
                resize: 'vertical',
              }}
            />
          </div>

          {/* Modal Footer */}
          <div
            style={{
              padding: '14px 0 0',
              borderTop: '1px solid var(--color-border)',
              display: 'flex',
              justifyContent: 'flex-end',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary btn-sm"
              style={{ height: 38, padding: '0 16px', borderRadius: 6 }}
            >
              Cancel
            </button>
            <button
              data-testid="modal-save-dispatch-btn"
              type="submit"
              disabled={createMutation.isPending || !selectedTransfer || eligibleTransfers.length === 0}
              className="btn btn-primary btn-sm"
              style={{
                height: 38,
                padding: '0 20px',
                borderRadius: 6,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <Truck size={15} />
              {createMutation.isPending ? 'Generating Dispatch…' : 'Generate Dispatch'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
