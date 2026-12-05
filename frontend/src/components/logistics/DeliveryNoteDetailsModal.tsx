import { useState } from 'react'
import {
  FileText,
  Printer,
  CheckCircle2,
  Clock,
  Shield,
  User,
  Package,
  Truck,
  X,
  AlertCircle,
  Ban,
  RotateCcw,
} from 'lucide-react'
import {
  useDeliveryNoteDetails,
  useUpdateDeliveryNoteStatus,
  type DeliveryNote,
} from '@/api/logisticsApi'

const fmtINR = (val: number) => '₹' + Math.round(val || 0).toLocaleString('en-IN')
const fmtWt = (val: number) => `${Number(val || 0).toFixed(3)} g`

export function DeliveryNoteDetailsModal({
  note: initialNote,
  onClose,
  onOpenGatePass,
}: {
  note: DeliveryNote
  onClose: () => void
  onOpenGatePass: (dn: DeliveryNote) => void
}) {
  const { data: liveNote, isLoading } = useDeliveryNoteDetails(initialNote.id)
  const updateStatusMutation = useUpdateDeliveryNoteStatus()
  const [actionError, setActionError] = useState<string | null>(null)
  const [statusNotes, setStatusNotes] = useState('')

  const note = liveNote || initialNote

  const handleTransition = async (nextStatus: DeliveryNote['status']) => {
    setActionError(null)
    try {
      await updateStatusMutation.mutateAsync({
        id: note.id,
        data: {
          status: nextStatus,
          notes: statusNotes.trim() || `Status updated to ${nextStatus.replace(/_/g, ' ')}.`,
        },
      })
      setStatusNotes('')
    } catch (err: any) {
      setActionError(err?.message || 'Failed to update delivery note status.')
    }
  }

  const totalGrossWt = (note.items || []).reduce((acc, i) => acc + Number(i.grossWeight || 0), 0)
  const totalNetWt = (note.items || []).reduce((acc, i) => acc + Number(i.netWeight || 0), 0)
  const totalValue = (note.items || []).reduce((acc, i) => acc + Number(i.totalValue || 0), 0)

  const canAdvanceToReady = ['DRAFT', 'PENDING', 'PENDING_QC'].includes(note.status)
  const canMarkOutForDelivery = ['READY_FOR_DISPATCH', 'DELIVERY_FAILED'].includes(note.status)
  const canConfirmDelivered = ['READY_FOR_DISPATCH', 'OUT_FOR_DELIVERY', 'HANDED_OVER', 'PARTIALLY_DELIVERED'].includes(note.status)
  const canCancel = ['DRAFT', 'PENDING', 'PENDING_QC', 'READY_FOR_DISPATCH', 'OUT_FOR_DELIVERY'].includes(note.status)
  const canReturn = ['OUT_FOR_DELIVERY', 'DELIVERED', 'DELIVERY_FAILED'].includes(note.status)

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.65)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 105,
        padding: 16,
      }}
    >
      <div
        data-testid="delivery-note-details-modal"
        style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 12,
          width: '100%',
          maxWidth: 920,
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 24px 48px rgba(0,0,0,0.45)',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--color-border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            background: 'hsl(var(--muted) / 0.35)',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <FileText size={18} style={{ color: 'hsl(var(--primary))' }} />
              <h3 style={{ fontSize: 17, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                Delivery Note {note.deliveryNumber}
              </h3>
              <span
                data-testid="details-delivery-status"
                style={{
                  padding: '3px 9px',
                  borderRadius: 12,
                  fontSize: 11,
                  fontWeight: 700,
                  background:
                    note.status === 'DELIVERED'
                      ? 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 18%, transparent)'
                      : note.status === 'CANCELLED' || note.status === 'RETURNED'
                      ? 'color-mix(in srgb, hsl(var(--destructive)) 18%, transparent)'
                      : 'color-mix(in srgb, hsl(var(--primary)) 18%, transparent)',
                  color:
                    note.status === 'DELIVERED'
                      ? 'hsl(var(--success, 142 70% 45%))'
                      : note.status === 'CANCELLED' || note.status === 'RETURNED'
                      ? 'hsl(var(--destructive))'
                      : 'hsl(var(--primary))',
                }}
              >
                {note.status.replace(/_/g, ' ')}
              </span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 3 }}>
              Issued: {new Date(note.deliveryDate).toLocaleString('en-IN')} · Method: {(note.deliveryMethod || 'SHOWROOM_PICKUP').replace(/_/g, ' ')}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <Printer size={13} /> Print Delivery Note
            </button>
            <button
              type="button"
              onClick={() => onOpenGatePass(note)}
              className="btn btn-primary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <Shield size={13} /> Gate Pass
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close details"
              style={{ background: 'none', border: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer', padding: 4 }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div style={{ padding: 20, overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {isLoading && (
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Refreshing live delivery details...</div>
          )}

          {actionError && (
            <div
              role="alert"
              style={{
                padding: '10px 14px',
                borderRadius: 8,
                background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)',
                color: 'hsl(var(--destructive))',
                fontSize: 12.5,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <AlertCircle size={15} /> {actionError}
            </div>
          )}

          {/* Top Summary Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
            <div style={{ padding: 12, borderRadius: 8, border: '1px solid var(--color-border)', background: 'hsl(var(--muted) / 0.2)', fontSize: 12.5 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 5 }}>
                <User size={12} /> CUSTOMER & ORDER
              </div>
              <div style={{ fontWeight: 700, marginTop: 4 }}>
                {note.customer ? `${note.customer.firstName} ${note.customer.lastName}` : note.receivedByCustomerName || 'Customer'}
              </div>
              <div style={{ color: 'var(--color-muted-foreground)', fontSize: 12 }}>
                {note.customer?.mobile || note.receivedByPhone || '—'}
              </div>
              {note.salesOrder && (
                <div style={{ marginTop: 4, fontSize: 12 }}>
                  Order: <strong style={{ color: 'hsl(var(--primary))' }}>{note.salesOrder.orderNumber}</strong> ({note.salesOrder.status})
                </div>
              )}
              {note.salesInvoice && (
                <div style={{ fontSize: 12 }}>
                  Invoice: <strong>{note.salesInvoice.invoiceNumber}</strong> ({fmtINR(note.salesInvoice.grandTotal)})
                </div>
              )}
            </div>

            <div style={{ padding: 12, borderRadius: 8, border: '1px solid var(--color-border)', background: 'hsl(var(--muted) / 0.2)', fontSize: 12.5 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 5 }}>
                <Truck size={12} /> RECIPIENT & HANDOVER
              </div>
              <div style={{ marginTop: 4 }}>
                Recipient: <strong>{note.receivedByCustomerName || '—'}</strong> {note.recipientRelationship ? `(${note.recipientRelationship})` : ''}
              </div>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                Phone: {note.receivedByPhone || '—'}
              </div>
              <div style={{ fontSize: 12 }}>
                ID Proof: <strong>{note.recipientIdProofType || 'Ref'}</strong> · {note.recipientIdProofNumber || note.identityProofRef || '—'}
              </div>
              <div style={{ fontSize: 12 }}>Dispatched By: <strong>{note.deliveredBy || 'Store Associate'}</strong></div>
            </div>

            <div style={{ padding: 12, borderRadius: 8, border: '1px solid var(--color-border)', background: 'hsl(var(--muted) / 0.2)', fontSize: 12.5 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 5 }}>
                <Shield size={12} /> PACKAGING, SEAL & SECURITY
              </div>
              <div style={{ marginTop: 4 }}>
                Box: <strong>{(note.packagingType || 'Standard').replace(/_/g, ' ')}</strong> · Seal: <strong>{note.securitySealNo || 'None'}</strong>
              </div>
              <div style={{ fontSize: 12 }}>
                Certificates: {note.certificateDetails || '—'} · Warranty: {note.warrantyCardNumber || '—'}
              </div>
              {note.courierName && (
                <div style={{ fontSize: 12 }}>
                  Courier: <strong>{note.courierName}</strong> · AWB: <strong>{note.trackingNumber || '—'}</strong>
                </div>
              )}
              {note.isInsured && (
                <div style={{ fontSize: 12, color: 'hsl(var(--success, 142 70% 45%))', fontWeight: 600 }}>
                  Insured: {fmtINR(note.insuredValue || 0)} ({note.insurancePolicyRef || 'Covered'})
                </div>
              )}
            </div>
          </div>

          {/* Items Breakdown */}
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-muted-foreground)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Package size={13} /> JEWELLERY ITEMS & TRACEABILITY ({note.items?.length ?? 0})
            </div>
            <div style={{ border: '1px solid var(--color-border)', borderRadius: 8, overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, textAlign: 'left' }}>
                <thead>
                  <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
                    <th style={{ padding: '8px 12px' }}>Item & SKU</th>
                    <th style={{ padding: '8px 10px' }}>Manufacturing / QC Output</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right' }}>Qty</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right' }}>Gross Wt</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right' }}>Net Wt</th>
                    <th style={{ padding: '8px 12px', textAlign: 'right' }}>Value</th>
                  </tr>
                </thead>
                <tbody>
                  {!note.items || note.items.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ padding: 20, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                        No line item rows recorded on this delivery note.
                      </td>
                    </tr>
                  ) : (
                    note.items.map((item) => (
                      <tr key={item.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                        <td style={{ padding: '9px 12px' }}>
                          <div style={{ fontWeight: 600 }}>{item.name}</div>
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                            {item.sku || '—'} {item.productionOutput?.barcode ? `· Tag: ${item.productionOutput.barcode}` : ''}
                          </div>
                        </td>
                        <td style={{ padding: '9px 10px', fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                          {item.productionOutput ? (
                            <>
                              <strong>{item.productionOutput.outputNumber}</strong> · QC: <strong>{item.productionOutput.qcStatus}</strong>
                              {item.productionOutput.certificateNumber ? ` · Cert: ${item.productionOutput.certificateNumber}` : ''}
                            </>
                          ) : (
                            'Ready-Made / Direct Stock'
                          )}
                        </td>
                        <td style={{ padding: '9px 10px', textAlign: 'right', fontWeight: 700 }}>{item.quantity}</td>
                        <td style={{ padding: '9px 10px', textAlign: 'right' }}>{fmtWt(item.grossWeight)}</td>
                        <td style={{ padding: '9px 10px', textAlign: 'right' }}>{fmtWt(item.netWeight)}</td>
                        <td style={{ padding: '9px 12px', textAlign: 'right', fontWeight: 600 }}>{fmtINR(item.totalValue)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {(note.items?.length ?? 0) > 0 && (
              <div style={{ marginTop: 6, display: 'flex', justifyContent: 'flex-end', gap: 18, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                <span>Total Gross Wt: <strong>{fmtWt(totalGrossWt)}</strong></span>
                <span>Total Net Wt: <strong>{fmtWt(totalNetWt)}</strong></span>
                <span>Total Value: <strong style={{ color: 'hsl(var(--primary))' }}>{fmtINR(totalValue)}</strong></span>
              </div>
            )}
          </div>

          {/* Linked Gate Passes */}
          {note.gatePasses && note.gatePasses.length > 0 && (
            <div style={{ padding: 12, borderRadius: 8, border: '1px solid var(--color-border)', background: 'hsl(var(--muted) / 0.15)' }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--color-muted-foreground)', marginBottom: 6 }}>
                ISSUED SECURITY GATE PASSES
              </div>
              {note.gatePasses.map((gp) => (
                <div key={gp.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, padding: '4px 0' }}>
                  <span>
                    <strong>{gp.gatePassNumber}</strong> · {gp.carrierOrPersonName} · Seal: {gp.sealNumber || '—'} · Items: {gp.itemCount}
                  </span>
                  <span style={{ fontWeight: 700, color: 'hsl(var(--primary))' }}>{gp.status}</span>
                </div>
              ))}
            </div>
          )}

          {/* Status Workflow Transition Controls */}
          {(canAdvanceToReady || canMarkOutForDelivery || canConfirmDelivered || canCancel || canReturn) && (
            <div style={{ padding: 14, borderRadius: 8, border: '1px solid var(--color-border)', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-foreground)' }}>
                Workflow Status Transition & Handover Confirmation
              </div>
              <input
                type="text"
                value={statusNotes}
                onChange={(e) => setStatusNotes(e.target.value)}
                placeholder="Optional handover / status transition audit remarks..."
                style={{
                  width: '100%',
                  height: 36,
                  padding: '6px 10px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-card)',
                  color: 'var(--color-foreground)',
                  fontSize: 12.5,
                  boxSizing: 'border-box',
                }}
              />
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {canAdvanceToReady && (
                  <button
                    type="button"
                    data-testid="details-btn-ready"
                    disabled={updateStatusMutation.isPending}
                    onClick={() => handleTransition('READY_FOR_DISPATCH')}
                    className="btn btn-primary btn-sm"
                  >
                    Approve & Mark Ready for Dispatch
                  </button>
                )}
                {canMarkOutForDelivery && (
                  <button
                    type="button"
                    data-testid="details-btn-out"
                    disabled={updateStatusMutation.isPending}
                    onClick={() => handleTransition('OUT_FOR_DELIVERY')}
                    className="btn btn-primary btn-sm"
                  >
                    Dispatch (Out for Delivery)
                  </button>
                )}
                {canConfirmDelivered && (
                  <button
                    type="button"
                    data-testid="details-btn-deliver"
                    disabled={updateStatusMutation.isPending}
                    onClick={() => handleTransition('DELIVERED')}
                    className="btn btn-primary btn-sm"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      background: 'hsl(var(--success, 142 70% 40%))',
                      borderColor: 'hsl(var(--success, 142 70% 40%))',
                    }}
                  >
                    <CheckCircle2 size={13} /> Confirm Customer Handover (Delivered)
                  </button>
                )}
                {note.status === 'OUT_FOR_DELIVERY' && (
                  <button
                    type="button"
                    disabled={updateStatusMutation.isPending}
                    onClick={() => handleTransition('DELIVERY_FAILED')}
                    className="btn btn-secondary btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'hsl(38, 92%, 50%)' }}
                  >
                    <AlertCircle size={13} /> Record Failed Delivery
                  </button>
                )}
                {canReturn && (
                  <button
                    type="button"
                    disabled={updateStatusMutation.isPending}
                    onClick={() => handleTransition('RETURNED')}
                    className="btn btn-secondary btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                  >
                    <RotateCcw size={13} /> Mark Returned
                  </button>
                )}
                {canCancel && (
                  <button
                    type="button"
                    data-testid="details-btn-cancel"
                    disabled={updateStatusMutation.isPending}
                    onClick={() => handleTransition('CANCELLED')}
                    className="btn btn-secondary btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'hsl(var(--destructive))' }}
                  >
                    <Ban size={13} /> Cancel Delivery Note
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Audit Status History */}
          {note.statusHistory && note.statusHistory.length > 0 && (
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-muted-foreground)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
                <Clock size={13} /> DELIVERY AUDIT TRAIL
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {note.statusHistory.map((h) => (
                  <div
                    key={h.id}
                    style={{
                      padding: '8px 12px',
                      borderRadius: 6,
                      border: '1px solid var(--color-border)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: 12,
                      fontSize: 12,
                    }}
                  >
                    <div>
                      <span style={{ fontWeight: 700, color: 'var(--color-foreground)' }}>
                        {h.previousStatus ? `${h.previousStatus.replace(/_/g, ' ')} → ` : ''}
                        {h.newStatus.replace(/_/g, ' ')}
                      </span>
                      {h.notes && <div style={{ color: 'var(--color-muted-foreground)', marginTop: 2 }}>{h.notes}</div>}
                    </div>
                    <div style={{ textAlign: 'right', color: 'var(--color-muted-foreground)', fontSize: 11, whiteSpace: 'nowrap' }}>
                      <div>{h.changedByName || 'System'}</div>
                      <div>{new Date(h.timestamp).toLocaleString('en-IN')}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{ padding: '12px 20px', borderTop: '1px solid var(--color-border)', display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" onClick={onClose} className="btn btn-secondary btn-sm">
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
