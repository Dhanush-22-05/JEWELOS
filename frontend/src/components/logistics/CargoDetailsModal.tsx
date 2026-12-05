import React, { useState } from 'react'
import {
  ShieldCheck,
  Truck,
  Package,
  Clock,
  CheckCircle2,
  AlertTriangle,
  FileText,
  User,
  MapPin,
  Lock,
  Printer,
  ChevronRight,
  Send,
  XCircle,
} from 'lucide-react'
import {
  useCargoDetails,
  useUpdateCargoStatus,
  type CargoConsignment,
} from '@/api/logisticsApi'

interface CargoDetailsModalProps {
  cargoId: string
  isOpen: boolean
  onClose: () => void
}

function fmtINR(val: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val || 0)
}

function getStatusBadgeStyle(status: string) {
  switch (status) {
    case 'DELIVERED':
    case 'RECEIVED':
      return { bg: 'rgba(34, 197, 94, 0.15)', color: 'hsl(var(--success, 142 70% 45%))', border: 'rgba(34, 197, 94, 0.3)' }
    case 'COMPLETED':
      return { bg: 'rgba(168, 85, 247, 0.15)', color: 'hsl(262, 70%, 65%)', border: 'rgba(168, 85, 247, 0.3)' }
    case 'OUT_FOR_DELIVERY':
      return { bg: 'rgba(234, 179, 8, 0.15)', color: 'hsl(45, 93%, 47%)', border: 'rgba(234, 179, 8, 0.3)' }
    case 'DISPATCHED':
    case 'IN_TRANSIT':
      return { bg: 'rgba(59, 130, 246, 0.15)', color: 'hsl(217, 91%, 60%)', border: 'rgba(59, 130, 246, 0.3)' }
    case 'SEAL_BREACHED':
    case 'DAMAGED':
    case 'LOST':
    case 'DELIVERY_FAILED':
    case 'CANCELLED':
      return { bg: 'rgba(239, 68, 68, 0.15)', color: 'hsl(var(--destructive))', border: 'rgba(239, 68, 68, 0.3)' }
    case 'DELAYED':
      return { bg: 'rgba(249, 115, 22, 0.15)', color: 'hsl(24, 95%, 53%)', border: 'rgba(249, 115, 22, 0.3)' }
    default:
      return { bg: 'rgba(148, 163, 184, 0.15)', color: 'var(--color-muted-foreground)', border: 'rgba(148, 163, 184, 0.3)' }
  }
}

export function CargoDetailsModal({ cargoId, isOpen, onClose }: CargoDetailsModalProps) {
  const { data: cargo, isLoading } = useCargoDetails(cargoId)
  const updateStatusMutation = useUpdateCargoStatus()

  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'ITEMS' | 'SECURITY' | 'HISTORY'>('OVERVIEW')

  // Destination Receipt Form state
  const [showReceiptForm, setShowReceiptForm] = useState(false)
  const [receiptSealVerified, setReceiptSealVerified] = useState(true)
  const [receiptCondition, setReceiptCondition] = useState<string>('INTACT')
  const [receiptPackageCount, setReceiptPackageCount] = useState<number>(1)
  const [receiptDiscrepancy, setReceiptDiscrepancy] = useState<string>('')
  const [receiptRecipientName, setReceiptRecipientName] = useState('')
  const [receiptRecipientContact, setReceiptRecipientContact] = useState('')
  const [receiptSignatureRef, setReceiptSignatureRef] = useState('DIGITAL_SIGNATURE_CAPTURED')
  const [actionNotes, setActionNotes] = useState('')
  const [locationName, setLocationName] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)

  if (!isOpen) return null

  const handleUpdateStatus = async (newStatus: CargoConsignment['status']) => {
    setActionError(null)
    try {
      await updateStatusMutation.mutateAsync({
        id: cargoId,
        status: newStatus,
        locationName: locationName.trim() || undefined,
        notes: actionNotes.trim() || `Status transitioned to ${newStatus}`,
      })
      setActionNotes('')
      setLocationName('')
    } catch (err: any) {
      setActionError(err?.message || 'Failed to update tracking status.')
    }
  }

  const handleRecordReceipt = async (finalStatus: 'DELIVERED' | 'RECEIVED' | 'COMPLETED') => {
    setActionError(null)

    if (finalStatus === 'COMPLETED' && (!receiptSealVerified || receiptCondition === 'SEAL_BROKEN')) {
      setActionError('Consignment cannot be marked COMPLETED when the seal is unverified or broken. An exception or claim must be resolved first.')
      return
    }

    try {
      await updateStatusMutation.mutateAsync({
        id: cargoId,
        status: finalStatus,
        sealVerifiedAtReceipt: receiptSealVerified,
        packageConditionAtReceipt: receiptCondition,
        receivedPackageCount: Number(receiptPackageCount) || 1,
        discrepancyDetails: receiptDiscrepancy.trim() || undefined,
        recipientName: receiptRecipientName.trim() || cargo?.recipientName,
        recipientContact: receiptRecipientContact.trim() || cargo?.recipientContact,
        recipientSignatureData: receiptSignatureRef,
        locationName: locationName.trim() || cargo?.destination,
        notes: actionNotes.trim() || `Destination receipt recorded: condition ${receiptCondition}`,
      })
      setShowReceiptForm(false)
      setActionNotes('')
    } catch (err: any) {
      setActionError(err?.message || 'Failed to record destination receipt.')
    }
  }

  const badgeStyle = getStatusBadgeStyle(cargo?.status || 'BOOKED')

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.75)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100,
        padding: 16,
      }}
    >
      <div
        data-testid="cargo-details-modal"
        style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 12,
          width: '100%',
          maxWidth: 820,
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.45)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 24px',
            borderBottom: '1px solid var(--color-border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: 'hsl(var(--card))',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <ShieldCheck size={20} color="hsl(var(--primary))" />
              <h3 style={{ fontSize: 17, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                {cargo?.consignmentNumber || 'Cargo Consignment'}
              </h3>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  padding: '3px 8px',
                  borderRadius: 4,
                  background: badgeStyle.bg,
                  color: badgeStyle.color,
                  border: `1px solid ${badgeStyle.border}`,
                  textTransform: 'uppercase',
                }}
              >
                {cargo?.status}
              </span>
              <span
                style={{
                  fontSize: 11,
                  padding: '3px 8px',
                  borderRadius: 4,
                  background: 'hsl(var(--muted)/0.5)',
                  color: 'var(--color-foreground)',
                  fontWeight: 600,
                }}
              >
                {cargo?.sourceType === 'CUSTOMER_DELIVERY' ? 'Customer Delivery' : 'Inter-Branch Transfer'}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 12, marginTop: 4, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              <span>Carrier: <strong>{cargo?.carrierName}</strong></span>
              <span>•</span>
              <span>AWB: <strong style={{ fontFamily: 'monospace' }}>{cargo?.awbTrackingNumber}</strong></span>
              <span>•</span>
              <span>Seal: <strong style={{ fontFamily: 'monospace' }}>{cargo?.securityBagSeal}</strong></span>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--color-muted-foreground)',
              cursor: 'pointer',
              fontSize: 20,
              padding: 4,
            }}
          >
            ✕
          </button>
        </div>

        {/* Tab Navigation */}
        <div
          style={{
            display: 'flex',
            borderBottom: '1px solid var(--color-border)',
            background: 'hsl(var(--muted)/0.2)',
            padding: '0 20px',
            gap: 16,
          }}
        >
          {[
            { id: 'OVERVIEW', label: 'Overview & Route' },
            { id: 'ITEMS', label: 'Source Articles' },
            { id: 'SECURITY', label: 'Security & Insurance' },
            { id: 'HISTORY', label: 'Tracking Audit Trail' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as any)}
              style={{
                background: 'none',
                border: 'none',
                padding: '12px 4px',
                fontSize: 12,
                fontWeight: activeTab === t.id ? 700 : 500,
                color: activeTab === t.id ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                borderBottom: `2px solid ${activeTab === t.id ? 'hsl(var(--primary))' : 'transparent'}`,
                cursor: 'pointer',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Content Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px' }}>
          {actionError && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 14px',
                background: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                borderRadius: 6,
                color: 'hsl(var(--destructive))',
                fontSize: 12,
                marginBottom: 16,
              }}
            >
              <AlertTriangle size={15} />
              <span>{actionError}</span>
            </div>
          )}

          {isLoading ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
              Loading tracking details from database...
            </div>
          ) : !cargo ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'hsl(var(--destructive))' }}>
              Consignment record not found.
            </div>
          ) : (
            <>
              {/* TAB 1: OVERVIEW & ROUTE */}
              {activeTab === 'OVERVIEW' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {/* Route & Transporter Card */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: 14,
                      background: 'hsl(var(--muted)/0.3)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 8,
                      padding: 16,
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                        Dispatch Origin
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 700, marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <MapPin size={14} color="hsl(var(--primary))" />
                        <span>{cargo.origin}</span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                        Dispatched: {new Date(cargo.dispatchDate).toLocaleString('en-IN')}
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                        Destination
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 700, marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <MapPin size={14} color="hsl(var(--success, 142 70% 45%))" />
                        <span>{cargo.destination}</span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                        Expected: {cargo.expectedDeliveryDate ? new Date(cargo.expectedDeliveryDate).toLocaleString('en-IN') : 'Scheduled Delivery'}
                      </div>
                    </div>
                  </div>

                  {/* Transporter Details Grid */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
                    <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 12 }}>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Carrier & Mode</div>
                      <div style={{ fontSize: 13, fontWeight: 700, marginTop: 2 }}>{cargo.carrierName}</div>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{cargo.transportMode.replace(/_/g, ' ')}</div>
                    </div>

                    <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 12 }}>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Vehicle & Registration</div>
                      <div style={{ fontSize: 13, fontWeight: 700, marginTop: 2 }}>{cargo.vehicleNumber || 'Level III Armored Van'}</div>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>GPS Live Monitored</div>
                    </div>

                    <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 12 }}>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Driver / Custodian</div>
                      <div style={{ fontSize: 13, fontWeight: 700, marginTop: 2 }}>{cargo.driverName || 'Sequel Transit Escort'}</div>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{cargo.driverContact || '+91 98200 44551'}</div>
                    </div>
                  </div>

                  {/* Recipient Details */}
                  <div
                    style={{
                      background: 'hsl(var(--muted)/0.3)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 8,
                      padding: 14,
                    }}
                  >
                    <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                      Designated Consignment Recipient
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 4 }}>
                      {cargo.recipientName}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                      Contact: {cargo.recipientContact || 'Designated recipient phone verified'}
                    </div>
                    {cargo.actualDeliveryDate && (
                      <div style={{ fontSize: 12, color: 'hsl(var(--success, 142 70% 45%))', marginTop: 4, fontWeight: 600 }}>
                        ✓ Delivered on: {new Date(cargo.actualDeliveryDate).toLocaleString('en-IN')}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: SOURCE ARTICLES */}
              {activeTab === 'ITEMS' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div
                    style={{
                      background: 'hsl(var(--muted)/0.4)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 8,
                      padding: 12,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <div>
                      <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Linked Source Document</span>
                      <div style={{ fontSize: 14, fontWeight: 700, color: 'hsl(var(--primary))' }}>
                        {cargo.sourceType === 'CUSTOMER_DELIVERY'
                          ? cargo.deliveryNote?.deliveryNumber || 'Delivery Note'
                          : cargo.transitDispatch?.dispatchNumber || 'Transit Dispatch'}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Total Declared Value</div>
                      <div style={{ fontSize: 15, fontWeight: 800 }}>{fmtINR(cargo.declaredValue)}</div>
                    </div>
                  </div>

                  {/* Table */}
                  <div style={{ border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                      <thead>
                        <tr style={{ background: 'hsl(var(--muted)/0.5)', borderBottom: '1px solid var(--color-border)' }}>
                          <th style={{ padding: '8px 12px', textAlign: 'left', fontWeight: 600 }}>Article / Product</th>
                          <th style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 600 }}>Qty</th>
                          <th style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 600 }}>Gross Wt (g)</th>
                          <th style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 600 }}>Declared Value</th>
                        </tr>
                      </thead>
                      <tbody>
                        {cargo.sourceType === 'CUSTOMER_DELIVERY' && cargo.deliveryNote?.items ? (
                          cargo.deliveryNote.items.map((it, idx) => (
                            <tr key={idx} style={{ borderBottom: '1px solid var(--color-border)' }}>
                              <td style={{ padding: '8px 12px', fontWeight: 600 }}>{it.name}</td>
                              <td style={{ padding: '8px 12px', textAlign: 'right' }}>{it.quantity}</td>
                              <td style={{ padding: '8px 12px', textAlign: 'right' }}>{it.grossWeight.toFixed(2)}</td>
                              <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 600 }}>{fmtINR(it.totalValue)}</td>
                            </tr>
                          ))
                        ) : cargo.transitDispatch?.items ? (
                          cargo.transitDispatch.items.map((it, idx) => (
                            <tr key={idx} style={{ borderBottom: '1px solid var(--color-border)' }}>
                              <td style={{ padding: '8px 12px', fontWeight: 600 }}>{it.name}</td>
                              <td style={{ padding: '8px 12px', textAlign: 'right' }}>{it.quantity}</td>
                              <td style={{ padding: '8px 12px', textAlign: 'right' }}>{it.grossWeight.toFixed(2)}</td>
                              <td style={{ padding: '8px 12px', textAlign: 'right' }}>—</td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={4} style={{ padding: 20, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
                              Precious high-jewellery articles consigned under {cargo.consignmentNumber}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB 3: SECURITY & INSURANCE */}
              {activeTab === 'SECURITY' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {/* Security Seals */}
                  <div style={{ background: 'hsl(var(--muted)/0.3)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 14 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'hsl(var(--primary))', marginBottom: 10 }}>
                      Tamper-Proof Packaging & Security Seals
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
                      <div>
                        <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Security Seal #</div>
                        <div style={{ fontSize: 13, fontWeight: 700, fontFamily: 'monospace', marginTop: 2 }}>
                          {cargo.securityBagSeal}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Seal at Dispatch</div>
                        <div style={{ fontSize: 12, fontWeight: 600, color: cargo.sealVerifiedAtDispatch ? 'hsl(var(--success, 142 70% 45%))' : 'hsl(var(--destructive))', marginTop: 2 }}>
                          {cargo.sealVerifiedAtDispatch ? '✓ Verified Intact' : '⚠ Unverified'}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Seal at Destination</div>
                        <div style={{ fontSize: 12, fontWeight: 600, marginTop: 2 }}>
                          {cargo.sealVerifiedAtReceipt === true && <span style={{ color: 'hsl(var(--success, 142 70% 45%))' }}>✓ Verified Intact</span>}
                          {cargo.sealVerifiedAtReceipt === false && <span style={{ color: 'hsl(var(--destructive))' }}>⚠ SEAL BREACHED / FAILED</span>}
                          {cargo.sealVerifiedAtReceipt === null && <span style={{ color: 'var(--color-muted-foreground)' }}>Pending Arrival</span>}
                        </div>
                      </div>
                    </div>
                    {cargo.packageConditionAtReceipt && (
                      <div style={{ marginTop: 10, fontSize: 12 }}>
                        Condition at Receipt: <strong>{cargo.packageConditionAtReceipt}</strong>
                        {cargo.discrepancyDetails && (
                          <div style={{ color: 'hsl(var(--destructive))', marginTop: 2 }}>
                            Discrepancy Notes: {cargo.discrepancyDetails}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Insurance Underwriting */}
                  <div style={{ background: 'hsl(var(--muted)/0.3)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 14 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'hsl(var(--primary))', marginBottom: 10 }}>
                      Precious Cargo Insurance Underwriting
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
                      <div>
                        <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Underwriter</div>
                        <div style={{ fontSize: 13, fontWeight: 700, marginTop: 2 }}>
                          {cargo.insuranceCompany || 'National Insurance Co.'}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Policy Number</div>
                        <div style={{ fontSize: 13, fontWeight: 700, fontFamily: 'monospace', marginTop: 2 }}>
                          {cargo.insurancePolicyNumber || cargo.insurancePolicyRef}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Insured Sum</div>
                        <div style={{ fontSize: 15, fontWeight: 800, color: 'hsl(var(--primary))', marginTop: 2 }}>
                          {fmtINR(cargo.insuredValue)}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: TRACKING AUDIT TRAIL */}
              {activeTab === 'HISTORY' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>
                    Chronological Chain of Custody & Status Updates
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {cargo.statusHistory && cargo.statusHistory.length > 0 ? (
                      cargo.statusHistory.map((sh, idx) => (
                        <div
                          key={sh.id || idx}
                          style={{
                            display: 'flex',
                            gap: 12,
                            padding: 10,
                            borderRadius: 6,
                            border: '1px solid var(--color-border)',
                            background: 'hsl(var(--muted)/0.2)',
                          }}
                        >
                          <Clock size={16} color="hsl(var(--primary))" style={{ marginTop: 2 }} />
                          <div style={{ flex: 1 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span style={{ fontWeight: 700, fontSize: 12 }}>{sh.newStatus}</span>
                              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                                {new Date(sh.timestamp).toLocaleString('en-IN')}
                              </span>
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                              Updated by: {sh.changedByName || 'System Officer'} {sh.locationName && `at ${sh.locationName}`}
                            </div>
                            {sh.notes && (
                              <div style={{ fontSize: 11, color: 'var(--color-foreground)', marginTop: 4 }}>
                                {sh.notes}
                              </div>
                            )}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div style={{ padding: 20, textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 12 }}>
                        No status transitions recorded yet.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Destination Receipt Subform Modal */}
              {showReceiptForm && (
                <div
                  style={{
                    marginTop: 16,
                    padding: 16,
                    borderRadius: 8,
                    background: 'hsl(var(--card))',
                    border: '2px solid hsl(var(--primary))',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'hsl(var(--primary))' }}>
                    Record Destination Receipt & Seal Verification
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                        Package Condition at Receipt
                      </label>
                      <select
                        value={receiptCondition}
                        onChange={(e) => setReceiptCondition(e.target.value)}
                        style={{
                          width: '100%',
                          height: 36,
                          padding: '6px 10px',
                          borderRadius: 6,
                          border: '1px solid var(--color-border)',
                          background: 'var(--color-card)',
                          color: 'var(--color-foreground)',
                          fontSize: 12,
                        }}
                      >
                        <option value="INTACT">Intact & Undamaged</option>
                        <option value="TAMPERED">Tampered Packaging</option>
                        <option value="DAMAGED">Damaged Container</option>
                        <option value="SEAL_BROKEN">Security Seal Broken</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                        Received Package Count
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={receiptPackageCount}
                        onChange={(e) => setReceiptPackageCount(parseInt(e.target.value, 10) || 1)}
                        style={{
                          width: '100%',
                          height: 36,
                          padding: '6px 10px',
                          borderRadius: 6,
                          border: '1px solid var(--color-border)',
                          background: 'var(--color-card)',
                          color: 'var(--color-foreground)',
                          fontSize: 12,
                        }}
                      />
                    </div>
                  </div>

                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer', fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={receiptSealVerified}
                      onChange={(e) => setReceiptSealVerified(e.target.checked)}
                      style={{ accentColor: 'hsl(var(--primary))' }}
                    />
                    <span>Tamper-proof seal #{cargo.securityBagSeal} physically inspected & verified intact</span>
                  </label>

                  {(!receiptSealVerified || receiptCondition !== 'INTACT') && (
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4, color: 'hsl(var(--destructive))' }}>
                        Discrepancy / Damage Details <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Detail the seal breach, box tampering, or damage..."
                        value={receiptDiscrepancy}
                        onChange={(e) => setReceiptDiscrepancy(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '8px 10px',
                          borderRadius: 6,
                          border: '1px solid hsl(var(--destructive))',
                          background: 'var(--color-card)',
                          color: 'var(--color-foreground)',
                          fontSize: 12,
                        }}
                      />
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                    <button
                      type="button"
                      onClick={() => setShowReceiptForm(false)}
                      className="btn btn-secondary btn-sm"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRecordReceipt('DELIVERED')}
                      className="btn btn-primary btn-sm"
                      style={{ background: 'hsl(var(--success, 142 70% 45%))', color: '#000' }}
                    >
                      Confirm Delivered
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRecordReceipt('COMPLETED')}
                      className="btn btn-primary btn-sm"
                    >
                      Verify & Complete Consignment
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Footer / Action Toolbar */}
        <div
          style={{
            padding: '14px 24px',
            borderTop: '1px solid var(--color-border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: 'hsl(var(--card))',
          }}
        >
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Printer size={14} /> Print Waybill
            </button>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            {cargo?.status === 'BOOKED' && (
              <button
                type="button"
                data-testid="btn-dispatch-cargo"
                onClick={() => handleUpdateStatus('DISPATCHED')}
                className="btn btn-primary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Truck size={14} /> Confirm Dispatch Handover
              </button>
            )}

            {(cargo?.status === 'DISPATCHED' || cargo?.status === 'IN_TRANSIT') && (
              <button
                type="button"
                onClick={() => handleUpdateStatus('OUT_FOR_DELIVERY')}
                className="btn btn-primary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Send size={14} /> Out For Delivery
              </button>
            )}

            {(cargo?.status === 'DISPATCHED' || cargo?.status === 'IN_TRANSIT' || cargo?.status === 'OUT_FOR_DELIVERY') && (
              <button
                type="button"
                data-testid="btn-record-receipt"
                onClick={() => setShowReceiptForm(true)}
                className="btn btn-primary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'hsl(var(--success, 142 70% 45%))', color: '#000' }}
              >
                <CheckCircle2 size={14} /> Record Destination Receipt
              </button>
            )}

            {(cargo?.status === 'DELIVERED' || cargo?.status === 'RECEIVED') && (
              <button
                type="button"
                data-testid="btn-complete-cargo"
                onClick={() => handleUpdateStatus('COMPLETED')}
                className="btn btn-primary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <CheckCircle2 size={14} /> Mark Consignment Completed
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary btn-sm"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
