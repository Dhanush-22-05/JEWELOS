import { useState, useMemo, useEffect } from 'react'
import {
  Search,
  CheckCircle2,
  AlertCircle,
  PackageCheck,
  Shield,
  Truck,
  FileText,
  User,
  Hammer,
  ChevronRight,
  ChevronLeft,
  Lock,
  Printer,
  X,
} from 'lucide-react'
import {
  useEligibleCustomerOrders,
  useCreateDeliveryNote,
  type DeliveryNote,
  type EligibleCustomerOrder,
  type EligibleOrderItem,
} from '@/api/logisticsApi'

const fmtINR = (val: number) => '₹' + Math.round(val || 0).toLocaleString('en-IN')

const fmtWt = (val: number) => `${Number(val || 0).toFixed(3)} g`

type WizardStep = 1 | 2 | 3 | 4

export function CreateDeliveryNoteModal({
  isOpen,
  onClose,
  onCreated,
}: {
  isOpen: boolean
  onClose: () => void
  onCreated?: (note: DeliveryNote) => void
}) {
  const {
    data: eligibleOrders = [],
    isLoading: isLoadingOrders,
    isError: isOrdersError,
    error: ordersError,
    refetch: refetchOrders,
  } = useEligibleCustomerOrders(isOpen)
  const createMutation = useCreateDeliveryNote()

  const [step, setStep] = useState<WizardStep>(1)
  const [orderSearch, setOrderSearch] = useState('')
  const [selectedOrderId, setSelectedOrderId] = useState('')
  const [selectedInvoiceId, setSelectedInvoiceId] = useState('')

  // Item delivery quantities keyed by salesOrderItemId
  const [deliveryQuantities, setDeliveryQuantities] = useState<Record<string, number>>({})

  // Step 3: Recipient & Handover Details
  const [deliveryMethod, setDeliveryMethod] = useState<'SHOWROOM_PICKUP' | 'COMPANY_DELIVERY' | 'COURIER'>('SHOWROOM_PICKUP')
  const [deliveredBy, setDeliveredBy] = useState('Showroom Logistics Desk')
  const [receivedByCustomerName, setReceivedByCustomerName] = useState('')
  const [receivedByPhone, setReceivedByPhone] = useState('')
  const [recipientAddress, setRecipientAddress] = useState('')
  const [recipientRelationship, setRecipientRelationship] = useState('SELF')
  const [recipientIdProofType, setRecipientIdProofType] = useState('AADHAAR')
  const [recipientIdProofNumber, setRecipientIdProofNumber] = useState('')
  const [recipientVerified, setRecipientVerified] = useState(true)
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('')

  // Step 3: Security & Packaging
  const [packagingType, setPackagingType] = useState('VELVET_BOX')
  const [securitySealNo, setSecuritySealNo] = useState('')
  const [sealVerified, setSealVerified] = useState(false)
  const [vehicleNumber, setVehicleNumber] = useState('')
  const [certificateDetails, setCertificateDetails] = useState('')
  const [warrantyCardNumber, setWarrantyCardNumber] = useState('')
  const [isInsured, setIsInsured] = useState(false)
  const [insuredValue, setInsuredValue] = useState<string>('')
  const [insurancePolicyRef, setInsurancePolicyRef] = useState('')
  const [courierName, setCourierName] = useState('')
  const [trackingNumber, setTrackingNumber] = useState('')
  const [generateGatePass, setGenerateGatePass] = useState(true)
  const [notes, setNotes] = useState('')

  const [error, setError] = useState<string | null>(null)

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase()
    if (!q) return eligibleOrders
    return eligibleOrders.filter((o) => {
      const custName = `${o.customer.firstName} ${o.customer.lastName}`.toLowerCase()
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        custName.includes(q) ||
        (o.customer.mobile || '').toLowerCase().includes(q) ||
        (o.branchName || '').toLowerCase().includes(q)
      )
    })
  }, [eligibleOrders, orderSearch])

  const selectedOrder: EligibleCustomerOrder | undefined = useMemo(
    () => eligibleOrders.find((o) => o.id === selectedOrderId),
    [eligibleOrders, selectedOrderId]
  )

  const selectedInvoice = useMemo(
    () => selectedOrder?.salesInvoices.find((inv) => inv.id === selectedInvoiceId),
    [selectedOrder, selectedInvoiceId]
  )

  // Auto-populate customer, invoice, certificates, and default deliverable item quantities when order changes
  useEffect(() => {
    if (!selectedOrder) return
    setError(null)
    setReceivedByCustomerName(`${selectedOrder.customer.firstName} ${selectedOrder.customer.lastName}`.trim())
    setReceivedByPhone(selectedOrder.customer.mobile || '')
    setRecipientAddress(selectedOrder.customer.address || '')
    setRecipientRelationship('SELF')

    // Auto-select first linked invoice if present
    if (selectedOrder.salesInvoices.length > 0) {
      setSelectedInvoiceId(selectedOrder.salesInvoices[0].id)
    } else {
      setSelectedInvoiceId('')
    }

    // Initialize delivery quantities to each item's remaining eligible quantity (0 for blocked/unfinished items)
    const initialQtys: Record<string, number> = {}
    const certs: string[] = []
    for (const item of selectedOrder.items) {
      initialQtys[item.id] = item.availableToDeliver > 0 ? item.availableToDeliver : 0
      if (item.manufacturingTrace?.certificateNumber) {
        certs.push(item.manufacturingTrace.certificateNumber)
      }
    }
    setDeliveryQuantities(initialQtys)
    if (certs.length > 0) {
      setCertificateDetails(certs.join(', '))
    } else {
      setCertificateDetails('')
    }
  }, [selectedOrder])

  const selectedDeliveryItems = useMemo(() => {
    if (!selectedOrder) return []
    return selectedOrder.items
      .map((item) => ({
        item,
        qty: Number(deliveryQuantities[item.id] ?? 0),
      }))
      .filter((entry) => entry.qty > 0)
  }, [selectedOrder, deliveryQuantities])

  const totals = useMemo(() => {
    let totalQty = 0
    let totalGross = 0
    let totalNet = 0
    let totalFine = 0
    let totalStone = 0
    let totalValue = 0
    for (const { item, qty } of selectedDeliveryItems) {
      const ratio = item.orderQuantity > 0 ? qty / item.orderQuantity : 1
      totalQty += qty
      totalGross += item.grossWeight * ratio
      totalNet += item.netWeight * ratio
      totalFine += item.fineWeight * ratio
      totalStone += (item.stoneWeight || 0) * ratio
      totalValue += item.unitRate > 0 ? item.unitRate * qty : item.totalAmount * ratio
    }
    return { totalQty, totalGross, totalNet, totalFine, totalStone, totalValue }
  }, [selectedDeliveryItems])

  // Keep insuredValue prefilled when insurance is toggled on and empty
  useEffect(() => {
    if (isInsured && !insuredValue && totals.totalValue > 0) {
      setInsuredValue(String(Math.round(totals.totalValue)))
    }
  }, [isInsured, insuredValue, totals.totalValue])

  if (!isOpen) return null

  const validateStep = (targetStep: WizardStep): boolean => {
    setError(null)
    if (targetStep > 1 && !selectedOrder) {
      setError('Select an eligible customer order before continuing.')
      return false
    }
    if (targetStep > 2 && selectedOrder) {
      if (selectedDeliveryItems.length === 0) {
        setError(
          selectedOrder.totalDeliverableQuantity <= 0
            ? 'No items in this order are currently eligible for delivery (check manufacturing completion and QC approval).'
            : 'Enter a delivery quantity greater than 0 for at least one eligible item.'
        )
        return false
      }
      for (const { item, qty } of selectedDeliveryItems) {
        if (qty > item.availableToDeliver + 0.0001) {
          setError(
            `Delivery quantity (${qty}) exceeds available eligible quantity (${item.availableToDeliver}) for "${item.description}".`
          )
          return false
        }
      }
    }
    if (targetStep > 3) {
      if (!receivedByCustomerName.trim()) {
        setError('Recipient full name is required before review.')
        return false
      }
      if (deliveryMethod === 'COURIER' && (!courierName.trim() || !trackingNumber.trim())) {
        setError('Courier Name and AWB / Tracking Number are required for courier delivery.')
        return false
      }
      if (isInsured && (!insuredValue || Number(insuredValue) <= 0)) {
        setError('Enter a valid Insured Value when shipment insurance is enabled.')
        return false
      }
    }
    return true
  }

  const handleGoToStep = (next: WizardStep) => {
    if (next < step) {
      setError(null)
      setStep(next)
      return
    }
    if (validateStep(next)) {
      setStep(next)
    }
  }

  const handleQtyChange = (item: EligibleOrderItem, raw: string) => {
    const num = raw === '' ? 0 : Number(raw)
    if (Number.isNaN(num) || num < 0) return
    setDeliveryQuantities((prev) => ({
      ...prev,
      [item.id]: num,
    }))
    if (num > item.availableToDeliver + 0.0001) {
      setError(
        `Entered quantity (${num}) exceeds remaining eligible quantity (${item.availableToDeliver}) for "${item.description}".`
      )
    } else {
      setError(null)
    }
  }

  const handleSubmit = async (targetStatus: 'DRAFT' | 'READY_FOR_DISPATCH' | 'DELIVERED') => {
    if (!validateStep(4) || !selectedOrder) return
    setError(null)

    try {
      const payloadItems = selectedDeliveryItems.map(({ item, qty }) => {
        const ratio = item.orderQuantity > 0 ? qty / item.orderQuantity : 1
        const unitPrice = item.unitRate > 0 ? item.unitRate : item.orderQuantity > 0 ? item.totalAmount / item.orderQuantity : item.totalAmount
        return {
          salesOrderItemId: item.id,
          productionOrderId: item.manufacturingTrace?.productionOrderId,
          jobCardId: item.manufacturingTrace?.jobCardId,
          productionOutputId: item.manufacturingTrace?.productionOutputId,
          productId: item.productId ?? undefined,
          inventoryItemId: item.inventoryItemId ?? undefined,
          sku: item.sku ?? undefined,
          name: item.description,
          quantity: qty,
          orderedQuantity: item.orderQuantity,
          producedQuantity: item.producedQuantity,
          qcApprovedQuantity: item.qcApprovedQuantity,
          grossWeight: Number((item.grossWeight * ratio).toFixed(4)),
          netWeight: Number((item.netWeight * ratio).toFixed(4)),
          fineWeight: Number((item.fineWeight * ratio).toFixed(4)),
          stoneWeight: Number(((item.stoneWeight || 0) * ratio).toFixed(4)),
          unitPrice: Number(unitPrice.toFixed(2)),
          totalValue: Number((unitPrice * qty).toFixed(2)),
        }
      })

      const maskedIdRef = recipientIdProofNumber.trim()
        ? `${recipientIdProofType}: ${recipientIdProofNumber.trim()}`
        : undefined

      const created = await createMutation.mutateAsync({
        customerId: selectedOrder.customer.id,
        salesOrderId: selectedOrder.id,
        salesInvoiceId: selectedInvoiceId || null,
        status: targetStatus,
        deliveryMethod,
        deliveredBy: deliveredBy.trim() || 'Showroom Logistics Desk',
        receivedByCustomerName: receivedByCustomerName.trim(),
        receivedByPhone: receivedByPhone.trim() || undefined,
        recipientRelationship,
        recipientIdProofType,
        recipientIdProofNumber: recipientIdProofNumber.trim() || undefined,
        recipientVerified,
        identityProofRef: maskedIdRef,
        packagingType,
        securitySealNo: securitySealNo.trim() || undefined,
        sealVerified,
        vehicleNumber: vehicleNumber.trim() || undefined,
        certificateDetails: certificateDetails.trim() || undefined,
        warrantyCardNumber: warrantyCardNumber.trim() || undefined,
        isInsured,
        insuredValue: isInsured && insuredValue ? Number(insuredValue) : undefined,
        insurancePolicyRef: isInsured && insurancePolicyRef.trim() ? insurancePolicyRef.trim() : undefined,
        courierName: deliveryMethod === 'COURIER' ? courierName.trim() : undefined,
        trackingNumber: deliveryMethod === 'COURIER' ? trackingNumber.trim() : undefined,
        expectedDeliveryDate: expectedDeliveryDate ? new Date(expectedDeliveryDate).toISOString() : undefined,
        notes: [
          notes.trim(),
          recipientAddress.trim() && recipientAddress.trim() !== (selectedOrder.customer.address || '').trim()
            ? `Delivery Address: ${recipientAddress.trim()}`
            : '',
        ].filter(Boolean).join(' · ') || undefined,
        generateGatePass: targetStatus !== 'DRAFT' && generateGatePass,
        items: payloadItems,
      })

      if (onCreated) onCreated(created)
      onClose()
    } catch (err: any) {
      setError(err?.message || 'Failed to record delivery note.')
    }
  }

  const inputStyle: React.CSSProperties = {
    width: '100%',
    height: 36,
    padding: '6px 10px',
    borderRadius: 6,
    border: '1px solid var(--color-border)',
    background: 'var(--color-card)',
    color: 'var(--color-foreground)',
    fontSize: 13,
    boxSizing: 'border-box',
  }

  const labelStyle: React.CSSProperties = {
    display: 'block',
    fontSize: 11.5,
    fontWeight: 600,
    color: 'var(--color-muted-foreground)',
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: '0.03em',
  }

  const stepsMeta: Array<{ num: WizardStep; label: string }> = [
    { num: 1, label: '1. Order & Invoice' },
    { num: 2, label: '2. Manufacturing & Items' },
    { num: 3, label: '3. Recipient & Security' },
    { num: 4, label: '4. Review & Issue' },
  ]

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.65)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100,
        padding: 16,
      }}
    >
      <div
        data-testid="create-delivery-note-modal"
        style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 12,
          width: '100%',
          maxWidth: 960,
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
            padding: '16px 22px',
            borderBottom: '1px solid var(--color-border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: 'hsl(var(--muted) / 0.35)',
          }}
        >
          <div>
            <h3 style={{ fontSize: 17, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Truck size={18} style={{ color: 'hsl(var(--primary))' }} />
              Create Customer Delivery Note
            </h3>
            <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
              End-to-end customer order, manufacturing/QC traceability, sales invoice, partial delivery, and gate pass handover.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            style={{ background: 'none', border: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer', padding: 4 }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Stepper Bar */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            borderBottom: '1px solid var(--color-border)',
            background: 'hsl(var(--muted) / 0.15)',
          }}
        >
          {stepsMeta.map((s) => {
            const active = step === s.num
            const completed = step > s.num
            return (
              <button
                key={s.num}
                type="button"
                data-testid={`delivery-wizard-step-${s.num}`}
                onClick={() => handleGoToStep(s.num)}
                style={{
                  padding: '10px 12px',
                  fontSize: 12,
                  fontWeight: active ? 700 : 500,
                  color: active
                    ? 'hsl(var(--primary))'
                    : completed
                    ? 'hsl(var(--success, 142 70% 45%))'
                    : 'var(--color-muted-foreground)',
                  background: active ? 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)' : 'transparent',
                  border: 'none',
                  borderBottom: `2px solid ${active ? 'hsl(var(--primary))' : 'transparent'}`,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                {completed && <CheckCircle2 size={13} />}
                {s.label}
              </button>
            )
          })}
        </div>

        {/* Body */}
        <div style={{ padding: 20, overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {error && (
            <div
              role="alert"
              data-testid="delivery-modal-error"
              style={{
                padding: '10px 14px',
                borderRadius: 8,
                background: 'color-mix(in srgb, hsl(var(--destructive)) 14%, transparent)',
                border: '1px solid color-mix(in srgb, hsl(var(--destructive)) 40%, transparent)',
                color: 'hsl(var(--destructive))',
                fontSize: 12.5,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <AlertCircle size={15} style={{ flexShrink: 0 }} />
              <span>{error}</span>
            </div>
          )}

          {/* ─── STEP 1: ORDER & SALES INVOICE ─────────────────────────── */}
          {step === 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <label style={{ ...labelStyle, marginBottom: 0 }}>
                    Step A — Select Customer Order <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => refetchOrders()}
                    style={{ background: 'none', border: 'none', color: 'hsl(var(--primary))', fontSize: 11.5, cursor: 'pointer', fontWeight: 600 }}
                  >
                    Refresh Orders
                  </button>
                </div>

                {/* Search Input */}
                <div style={{ position: 'relative', marginBottom: 10 }}>
                  <Search
                    size={14}
                    style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }}
                  />
                  <input
                    data-testid="modal-delivery-order-search"
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search customer orders by Order #, Customer Name, Mobile, or Branch..."
                    style={{ ...inputStyle, paddingLeft: 32 }}
                  />
                </div>

                {isLoadingOrders ? (
                  <div style={{ padding: 24, textAlign: 'center', fontSize: 13, color: 'var(--color-muted-foreground)', border: '1px dashed var(--color-border)', borderRadius: 8 }}>
                    Loading eligible customer orders from PostgreSQL...
                  </div>
                ) : isOrdersError ? (
                  <div style={{ padding: 16, borderRadius: 8, border: '1px solid hsl(var(--destructive))', color: 'hsl(var(--destructive))', fontSize: 12.5 }}>
                    Failed to load customer orders: {(ordersError as Error)?.message || 'Server error'}
                  </div>
                ) : filteredOrders.length === 0 ? (
                  <div
                    data-testid="modal-delivery-no-orders"
                    style={{ padding: 24, textAlign: 'center', fontSize: 13, color: 'var(--color-muted-foreground)', border: '1px dashed var(--color-border)', borderRadius: 8 }}
                  >
                    No active customer orders found matching your search in this branch. Create a Customer Order in Sales & Billing first.
                  </div>
                ) : (
                  <select
                    data-testid="modal-delivery-order-selector"
                    value={selectedOrderId}
                    onChange={(e) => setSelectedOrderId(e.target.value)}
                    style={{ ...inputStyle, height: 42, fontWeight: 500 }}
                  >
                    <option value="">— Select Customer Order ({filteredOrders.length} active) —</option>
                    {filteredOrders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.orderNumber} · {o.customer.firstName} {o.customer.lastName} ({o.customer.mobile}) · {o.status} · Eligible Qty: {o.totalDeliverableQuantity}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Auto-Retrieved Customer & Order Summary */}
              {selectedOrder && (
                <>
                  <div
                    data-testid="modal-delivery-customer-card"
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                      gap: 12,
                      padding: 14,
                      borderRadius: 8,
                      border: '1px solid var(--color-border)',
                      background: 'hsl(var(--muted) / 0.25)',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>CUSTOMER</div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 2 }}>
                        {selectedOrder.customer.firstName} {selectedOrder.customer.lastName}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                        {selectedOrder.customer.mobile} {selectedOrder.customer.email ? `· ${selectedOrder.customer.email}` : ''}
                      </div>
                      {selectedOrder.customer.address && (
                        <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                          {selectedOrder.customer.address}
                        </div>
                      )}
                    </div>

                    <div>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>ORDER METADATA</div>
                      <div style={{ fontSize: 13.5, fontWeight: 700, color: 'hsl(var(--primary))', marginTop: 2 }}>
                        {selectedOrder.orderNumber}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                        Date: {new Date(selectedOrder.orderDate).toLocaleDateString('en-IN')} · Status: <strong>{selectedOrder.status}</strong>
                      </div>
                      {selectedOrder.branchName && (
                        <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>Branch: {selectedOrder.branchName}</div>
                      )}
                    </div>

                    <div>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>ORDER FINANCIALS & ELIGIBILITY</div>
                      <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 2 }}>
                        Total: {fmtINR(selectedOrder.totalAmount)}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                        Advance: {fmtINR(selectedOrder.advanceAmount)} · Balance: {fmtINR(selectedOrder.balanceAmount)}
                      </div>
                      <div
                        style={{
                          fontSize: 11.5,
                          fontWeight: 700,
                          marginTop: 2,
                          color:
                            selectedOrder.totalDeliverableQuantity > 0
                              ? 'hsl(var(--success, 142 70% 45%))'
                              : 'hsl(var(--destructive))',
                        }}
                      >
                        Eligible to Deliver Now: {selectedOrder.totalDeliverableQuantity} unit(s)
                      </div>
                    </div>
                  </div>

                  {/* Step C: Related Sales Invoice Selector */}
                  <div>
                    <label style={labelStyle}>Step C — Linked Sales Invoice (Restricted to This Customer Order)</label>
                    {selectedOrder.salesInvoices.length === 0 ? (
                      <div
                        style={{
                          padding: '10px 14px',
                          borderRadius: 6,
                          border: '1px solid color-mix(in srgb, hsl(38, 92%, 50%) 45%, transparent)',
                          background: 'color-mix(in srgb, hsl(38, 92%, 50%) 10%, transparent)',
                          fontSize: 12,
                          color: 'var(--color-foreground)',
                        }}
                      >
                        No Sales Invoice is currently linked to <strong>{selectedOrder.orderNumber}</strong>. You may save a Draft or proceed with an Order-Linked Delivery Note (unrelated customer invoices are blocked).
                      </div>
                    ) : (
                      <select
                        data-testid="modal-delivery-invoice-selector"
                        value={selectedInvoiceId}
                        onChange={(e) => setSelectedInvoiceId(e.target.value)}
                        style={{ ...inputStyle, height: 40 }}
                      >
                        <option value="">— No Invoice Linked (Order Delivery Only) —</option>
                        {selectedOrder.salesInvoices.map((inv) => (
                          <option key={inv.id} value={inv.id}>
                            {inv.invoiceNumber} · {new Date(inv.invoiceDate).toLocaleDateString('en-IN')} · {fmtINR(inv.grandTotal)} · Payment: {inv.paymentStatus} (Bal: {fmtINR(inv.balanceAmount)})
                          </option>
                        ))}
                      </select>
                    )}

                    {selectedInvoice && (
                      <div
                        style={{
                          marginTop: 8,
                          padding: '8px 12px',
                          borderRadius: 6,
                          border: '1px solid var(--color-border)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: 8,
                          fontSize: 12,
                        }}
                      >
                        <span>
                          <strong>{selectedInvoice.invoiceNumber}</strong> · Grand Total: <strong>{fmtINR(selectedInvoice.grandTotal)}</strong> · Paid: {fmtINR(selectedInvoice.paidAmount)} · Balance: {fmtINR(selectedInvoice.balanceAmount)}
                        </span>
                        <span
                          style={{
                            padding: '2px 8px',
                            borderRadius: 10,
                            fontSize: 11,
                            fontWeight: 700,
                            background:
                              selectedInvoice.paymentStatus === 'PAID'
                                ? 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 18%, transparent)'
                                : 'color-mix(in srgb, hsl(38, 92%, 50%) 18%, transparent)',
                            color:
                              selectedInvoice.paymentStatus === 'PAID'
                                ? 'hsl(var(--success, 142 70% 45%))'
                                : 'hsl(38, 92%, 50%)',
                          }}
                        >
                          {selectedInvoice.paymentStatus}
                        </span>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* ─── STEP 2: MANUFACTURING TRACEABILITY & ITEM QUANTITIES ───── */}
          {step === 2 && selectedOrder && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Step B: Manufacturing / Ready-Made Source Traceability Cards */}
              <div>
                <div style={{ ...labelStyle, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                  <Hammer size={13} /> Step B — Manufacturing, QC Approval & Finished Stock Traceability
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 10 }}>
                  {selectedOrder.items.map((item) => (
                    <div
                      key={item.id}
                      data-testid={`trace-card-${item.id}`}
                      style={{
                        padding: 12,
                        borderRadius: 8,
                        border: '1px solid var(--color-border)',
                        background: 'hsl(var(--muted) / 0.2)',
                        fontSize: 12,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <div style={{ fontWeight: 700, color: 'var(--color-foreground)' }}>{item.description}</div>
                        <span
                          style={{
                            padding: '2px 7px',
                            borderRadius: 10,
                            fontSize: 10.5,
                            fontWeight: 700,
                            background: item.isCustomManufacturing
                              ? 'color-mix(in srgb, hsl(270, 70%, 60%) 18%, transparent)'
                              : 'color-mix(in srgb, hsl(217, 70%, 55%) 18%, transparent)',
                            color: item.isCustomManufacturing ? 'hsl(270, 70%, 68%)' : 'hsl(217, 70%, 65%)',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {item.isCustomManufacturing ? 'CUSTOM MFG' : 'READY-MADE STOCK'}
                        </span>
                      </div>

                      {item.isCustomManufacturing && item.manufacturingTrace ? (
                        <div style={{ marginTop: 8, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 10px', color: 'var(--color-muted-foreground)', fontSize: 11.5 }}>
                          <div>MO: <strong style={{ color: 'var(--color-foreground)' }}>{item.manufacturingTrace.productionOrderNumber || '—'}</strong></div>
                          <div>BOM: <strong style={{ color: 'var(--color-foreground)' }}>{item.manufacturingTrace.bomNumber || '—'}</strong></div>
                          <div>Job Card: <strong style={{ color: 'var(--color-foreground)' }}>{item.manufacturingTrace.jobCardNumber || '—'}</strong></div>
                          <div>Karigar: <strong style={{ color: 'var(--color-foreground)' }}>{item.manufacturingTrace.karigarName || 'Unassigned'}</strong></div>
                          <div>Output #: <strong style={{ color: 'var(--color-foreground)' }}>{item.manufacturingTrace.productionOutputNumber || 'None yet'}</strong></div>
                          <div>
                            QC Status:{' '}
                            <strong
                              style={{
                                color:
                                  item.manufacturingTrace.qcStatus === 'APPROVED'
                                    ? 'hsl(var(--success, 142 70% 45%))'
                                    : item.manufacturingTrace.qcStatus === 'REJECTED'
                                    ? 'hsl(var(--destructive))'
                                    : 'hsl(38, 92%, 50%)',
                              }}
                            >
                              {item.manufacturingTrace.qcStatus || 'PENDING'}
                            </strong>
                          </div>
                          <div>Gross / Stone: <strong>{fmtWt(item.manufacturingTrace.actualGrossWeight ?? item.grossWeight)} / {fmtWt(item.stoneWeight || 0)}</strong></div>
                          <div>Cert / HUID: <strong>{item.manufacturingTrace.certificateNumber || item.huid || item.barcode || '—'}</strong></div>
                        </div>
                      ) : (
                        <div style={{ marginTop: 8, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 10px', color: 'var(--color-muted-foreground)', fontSize: 11.5 }}>
                          <div>Warehouse: <strong style={{ color: 'var(--color-foreground)' }}>{item.readyMadeStock?.warehouseName || 'Showroom Stock'}</strong></div>
                          <div>Tag / HUID: <strong style={{ color: 'var(--color-foreground)' }}>{item.tagNumber ? `${item.tagNumber}${item.huid ? ` (${item.huid})` : ''}` : item.barcode || item.sku || '—'}</strong></div>
                          <div>Purity: <strong style={{ color: 'var(--color-foreground)' }}>{item.purity || '—'}</strong></div>
                          <div>Gross / Stone: <strong style={{ color: 'var(--color-foreground)' }}>{fmtWt(item.grossWeight)} / {fmtWt(item.stoneWeight || 0)}</strong></div>
                        </div>
                      )}

                      {item.deliveryBlockReason && (
                        <div
                          style={{
                            marginTop: 8,
                            padding: '5px 8px',
                            borderRadius: 6,
                            background: 'color-mix(in srgb, hsl(var(--destructive)) 14%, transparent)',
                            color: 'hsl(var(--destructive))',
                            fontSize: 11,
                            fontWeight: 600,
                          }}
                        >
                          Blocked: {item.deliveryBlockReason}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Step D: Select Jewellery Items & Partial Delivery Quantities */}
              <div>
                <div style={{ ...labelStyle, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                  <PackageCheck size={13} /> Step D — Select Jewellery Items & Delivery Quantities (Partial Delivery Supported)
                </div>

                <div style={{ border: '1px solid var(--color-border)', borderRadius: 8, overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, textAlign: 'left' }}>
                    <thead>
                      <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
                        <th style={{ padding: '9px 10px' }}>Product & SKU / Tag / HUID</th>
                        <th style={{ padding: '9px 8px', textAlign: 'right' }}>Order Qty</th>
                        <th style={{ padding: '9px 8px', textAlign: 'right' }}>Produced</th>
                        <th style={{ padding: '9px 8px', textAlign: 'right' }}>QC Appr.</th>
                        <th style={{ padding: '9px 8px', textAlign: 'right' }}>Prev. Del.</th>
                        <th style={{ padding: '9px 8px', textAlign: 'right' }}>Available</th>
                        <th style={{ padding: '9px 10px', textAlign: 'right', width: 110 }}>Deliver Now</th>
                        <th style={{ padding: '9px 8px', textAlign: 'right' }}>Gross Wt</th>
                        <th style={{ padding: '9px 8px', textAlign: 'right' }}>Stone Wt</th>
                        <th style={{ padding: '9px 10px', textAlign: 'right' }}>Value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedOrder.items.map((item) => {
                        const qty = deliveryQuantities[item.id] ?? 0
                        const isBlocked = item.availableToDeliver <= 0
                        const isExcess = qty > item.availableToDeliver + 0.0001
                        const ratio = item.orderQuantity > 0 ? qty / item.orderQuantity : 1
                        const lineVal = item.unitRate > 0 ? item.unitRate * qty : item.totalAmount * ratio

                        return (
                          <tr
                            key={item.id}
                            data-testid={`delivery-item-row-${item.id}`}
                            style={{
                              borderBottom: '1px solid var(--color-border)',
                              opacity: isBlocked ? 0.65 : 1,
                            }}
                          >
                            <td style={{ padding: '10px' }}>
                              <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{item.description}</div>
                              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                                {item.sku || 'No SKU'} {item.tagNumber ? `· Tag: ${item.tagNumber}` : item.barcode ? `· Tag: ${item.barcode}` : ''} {item.huid ? `· HUID: ${item.huid}` : ''} {item.purity ? `· ${item.purity}` : ''}
                              </div>
                            </td>
                            <td style={{ padding: '10px 8px', textAlign: 'right' }}>{item.orderQuantity}</td>
                            <td style={{ padding: '10px 8px', textAlign: 'right' }}>{item.isCustomManufacturing ? item.producedQuantity : '—'}</td>
                            <td style={{ padding: '10px 8px', textAlign: 'right' }}>{item.isCustomManufacturing ? item.qcApprovedQuantity : '—'}</td>
                            <td style={{ padding: '10px 8px', textAlign: 'right' }}>{item.previouslyDeliveredQuantity}</td>
                            <td
                              style={{
                                padding: '10px 8px',
                                textAlign: 'right',
                                fontWeight: 700,
                                color: isBlocked ? 'hsl(var(--destructive))' : 'hsl(var(--success, 142 70% 45%))',
                              }}
                            >
                              {item.availableToDeliver}
                            </td>
                            <td style={{ padding: '10px', textAlign: 'right' }}>
                              <input
                                data-testid={`delivery-qty-input-${item.id}`}
                                type="number"
                                min={0}
                                max={item.availableToDeliver}
                                step="any"
                                disabled={isBlocked}
                                value={qty}
                                onChange={(e) => handleQtyChange(item, e.target.value)}
                                style={{
                                  width: 82,
                                  height: 30,
                                  padding: '4px 8px',
                                  borderRadius: 5,
                                  textAlign: 'right',
                                  border: `1px solid ${isExcess ? 'hsl(var(--destructive))' : 'var(--color-border)'}`,
                                  background: isBlocked ? 'hsl(var(--muted))' : 'var(--color-card)',
                                  color: 'var(--color-foreground)',
                                  fontSize: 12.5,
                                  fontWeight: 600,
                                }}
                              />
                            </td>
                            <td style={{ padding: '10px 8px', textAlign: 'right' }}>{fmtWt(item.grossWeight * ratio)}</td>
                            <td style={{ padding: '10px 8px', textAlign: 'right' }}>{fmtWt((item.stoneWeight || 0) * ratio)}</td>
                            <td style={{ padding: '10px', textAlign: 'right', fontWeight: 600 }}>{fmtINR(lineVal)}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Live Selection Totals */}
                <div
                  style={{
                    marginTop: 10,
                    padding: '10px 14px',
                    borderRadius: 8,
                    background: 'hsl(var(--muted) / 0.35)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 12,
                    fontSize: 12.5,
                  }}
                >
                  <span>Selected Lines: <strong>{selectedDeliveryItems.length}</strong></span>
                  <span>Delivering Qty: <strong>{totals.totalQty}</strong></span>
                  <span>Gross Wt: <strong>{fmtWt(totals.totalGross)}</strong></span>
                  <span>Stone Wt: <strong>{fmtWt(totals.totalStone)}</strong></span>
                  <span>Net Wt: <strong>{fmtWt(totals.totalNet)}</strong></span>
                  <span>Delivery Value: <strong style={{ color: 'hsl(var(--primary))' }}>{fmtINR(totals.totalValue)}</strong></span>
                </div>
              </div>
            </div>
          )}

          {/* ─── STEP 3: RECIPIENT, HANDOVER, SECURITY & PACKAGING ─────── */}
          {step === 3 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {/* Step E: Recipient & Handover */}
              <div style={{ padding: 14, borderRadius: 8, border: '1px solid var(--color-border)', display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <User size={15} style={{ color: 'hsl(var(--primary))' }} /> Step E — Recipient & Handover Details
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                  <div>
                    <label style={labelStyle}>Delivery Method</label>
                    <select
                      data-testid="modal-delivery-method"
                      value={deliveryMethod}
                      onChange={(e) => setDeliveryMethod(e.target.value as any)}
                      style={inputStyle}
                    >
                      <option value="SHOWROOM_PICKUP">Showroom Counter Pickup</option>
                      <option value="COMPANY_DELIVERY">Company Escort / VIP Doorstep</option>
                      <option value="COURIER">Secured Armored Courier</option>
                    </select>
                  </div>

                  <div>
                    <label style={labelStyle}>Recipient Full Name <span style={{ color: 'hsl(var(--destructive))' }}>*</span></label>
                    <input
                      data-testid="modal-delivery-receivername"
                      type="text"
                      value={receivedByCustomerName}
                      onChange={(e) => setReceivedByCustomerName(e.target.value)}
                      placeholder="Full name of recipient"
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <label style={labelStyle}>Recipient Mobile Phone</label>
                    <input
                      data-testid="modal-delivery-receiverphone"
                      type="text"
                      value={receivedByPhone}
                      onChange={(e) => setReceivedByPhone(e.target.value)}
                      placeholder="+91 98..."
                      style={inputStyle}
                    />
                  </div>

                  <div style={{ gridColumn: 'span 2' }}>
                    <label style={labelStyle}>Delivery Address / Destination</label>
                    <input
                      data-testid="modal-delivery-receiveraddress"
                      type="text"
                      value={recipientAddress}
                      onChange={(e) => setRecipientAddress(e.target.value)}
                      placeholder="Showroom counter or customer delivery address"
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <label style={labelStyle}>Relationship to Customer</label>
                    <select
                      value={recipientRelationship}
                      onChange={(e) => setRecipientRelationship(e.target.value)}
                      style={inputStyle}
                    >
                      <option value="SELF">Self (Customer)</option>
                      <option value="SPOUSE">Spouse</option>
                      <option value="FAMILY_MEMBER">Family Member</option>
                      <option value="AUTHORIZED_REPRESENTATIVE">Authorized Representative</option>
                      <option value="COURIER_AGENT">Courier / Logistics Custodian</option>
                    </select>
                  </div>

                  <div>
                    <label style={labelStyle}>ID Proof Type</label>
                    <select
                      value={recipientIdProofType}
                      onChange={(e) => setRecipientIdProofType(e.target.value)}
                      style={inputStyle}
                    >
                      <option value="AADHAAR">Aadhaar (Masked)</option>
                      <option value="PAN">PAN Card</option>
                      <option value="DRIVING_LICENSE">Driving License</option>
                      <option value="PASSPORT">Passport</option>
                      <option value="VOTER_ID">Voter ID</option>
                      <option value="STAFF_ID">Staff / Courier ID</option>
                    </select>
                  </div>

                  <div>
                    <label style={labelStyle}>Masked ID Proof Number / Ref</label>
                    <input
                      data-testid="modal-delivery-idproof"
                      type="text"
                      value={recipientIdProofNumber}
                      onChange={(e) => setRecipientIdProofNumber(e.target.value)}
                      placeholder="e.g. XXXX-XXXX-8842"
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <label style={labelStyle}>Handover / Dispatched By</label>
                    <input
                      data-testid="modal-delivery-deliveredby"
                      type="text"
                      value={deliveredBy}
                      onChange={(e) => setDeliveredBy(e.target.value)}
                      placeholder="Showroom Associate / Vault Officer"
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <label style={labelStyle}>Expected Delivery Date</label>
                    <input
                      type="date"
                      value={expectedDeliveryDate}
                      onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                      style={inputStyle}
                    />
                  </div>
                </div>

                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer', marginTop: 2 }}>
                  <input
                    type="checkbox"
                    checked={recipientVerified}
                    onChange={(e) => setRecipientVerified(e.target.checked)}
                  />
                  Recipient identity document physically verified at handover counter
                </label>
              </div>

              {/* Step F: Security, Packaging, Insurance & Courier */}
              <div style={{ padding: 14, borderRadius: 8, border: '1px solid var(--color-border)', display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Shield size={15} style={{ color: 'hsl(var(--primary))' }} /> Step F — Security Seal, Packaging, Certificates & Insurance
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                  <div>
                    <label style={labelStyle}>Packaging Type</label>
                    <select
                      value={packagingType}
                      onChange={(e) => setPackagingType(e.target.value)}
                      style={inputStyle}
                    >
                      <option value="VELVET_BOX">Signature Velvet Jewellery Box</option>
                      <option value="TAMPER_EVIDENT_BAG">Tamper-Evident Security Bag</option>
                      <option value="WOODEN_CASE">Heritage Wooden Presentation Case</option>
                      <option value="ARMORED_POUCH">Armored Vault Transit Pouch</option>
                      <option value="STANDARD_PARCEL">Standard Insured Parcel</option>
                    </select>
                  </div>

                  <div>
                    <label style={labelStyle}>Security Seal Number</label>
                    <input
                      data-testid="modal-delivery-seal"
                      type="text"
                      value={securitySealNo}
                      onChange={(e) => setSecuritySealNo(e.target.value)}
                      placeholder="e.g. SEAL-2026-88412"
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <label style={labelStyle}>Vehicle Number (Escort / Van / Courier)</label>
                    <input
                      data-testid="modal-delivery-vehicle"
                      type="text"
                      value={vehicleNumber}
                      onChange={(e) => setVehicleNumber(e.target.value)}
                      placeholder="e.g. MH-02-CD-5678"
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <label style={labelStyle}>Certificate Details (GIA / IGI / BIS HUID)</label>
                    <input
                      type="text"
                      value={certificateDetails}
                      onChange={(e) => setCertificateDetails(e.target.value)}
                      placeholder="e.g. GIA-224189, HUID-7A8B9C"
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <label style={labelStyle}>Warranty Card Number</label>
                    <input
                      type="text"
                      value={warrantyCardNumber}
                      onChange={(e) => setWarrantyCardNumber(e.target.value)}
                      placeholder="e.g. WC-2026-0441"
                      style={inputStyle}
                    />
                  </div>
                </div>

                {deliveryMethod === 'COURIER' && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div>
                      <label style={labelStyle}>Courier Partner <span style={{ color: 'hsl(var(--destructive))' }}>*</span></label>
                      <input
                        data-testid="modal-delivery-courier"
                        type="text"
                        value={courierName}
                        onChange={(e) => setCourierName(e.target.value)}
                        placeholder="e.g. Sequel Logistics / BVC / BlueDart Valuables"
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>AWB / Tracking Number <span style={{ color: 'hsl(var(--destructive))' }}>*</span></label>
                      <input
                        data-testid="modal-delivery-tracking"
                        type="text"
                        value={trackingNumber}
                        onChange={(e) => setTrackingNumber(e.target.value)}
                        placeholder="e.g. SQ-9988-4410"
                        style={inputStyle}
                      />
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'center' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
                    <input type="checkbox" checked={sealVerified} onChange={(e) => setSealVerified(e.target.checked)} />
                    Tamper-evident security seal verified intact
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
                    <input type="checkbox" checked={isInsured} onChange={(e) => setIsInsured(e.target.checked)} />
                    Transit Insurance Required
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
                    <input type="checkbox" checked={generateGatePass} onChange={(e) => setGenerateGatePass(e.target.checked)} />
                    Auto-generate Security Gate Pass on Issue
                  </label>
                </div>

                {isInsured && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div>
                      <label style={labelStyle}>Insured Value (₹) <span style={{ color: 'hsl(var(--destructive))' }}>*</span></label>
                      <input
                        type="number"
                        min={1}
                        value={insuredValue}
                        onChange={(e) => setInsuredValue(e.target.value)}
                        placeholder="Declared insured amount"
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>Insurance Policy Reference</label>
                      <input
                        type="text"
                        value={insurancePolicyRef}
                        onChange={(e) => setInsurancePolicyRef(e.target.value)}
                        placeholder="e.g. NEW-INDIA-VAL-2026"
                        style={inputStyle}
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label style={labelStyle}>Handover & Packaging Remarks</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Special instructions, box inclusions, customer acknowledgement remarks..."
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: 6,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                      fontSize: 12.5,
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* ─── STEP 4: FINAL REVIEW & CREATE ─────────────────────────── */}
          {step === 4 && selectedOrder && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <FileText size={15} style={{ color: 'hsl(var(--primary))' }} /> Step G — Final Review & Dispatch Confirmation
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
                <div style={{ padding: 12, borderRadius: 8, border: '1px solid var(--color-border)', background: 'hsl(var(--muted) / 0.2)', fontSize: 12 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)' }}>ORDER & INVOICE</div>
                  <div style={{ marginTop: 4 }}>Order: <strong>{selectedOrder.orderNumber}</strong></div>
                  <div>Customer: <strong>{selectedOrder.customer.firstName} {selectedOrder.customer.lastName}</strong> ({selectedOrder.customer.mobile})</div>
                  <div>Invoice: <strong>{selectedInvoice ? `${selectedInvoice.invoiceNumber} (${selectedInvoice.paymentStatus})` : 'Order Delivery (No Invoice Linked)'}</strong></div>
                </div>

                <div style={{ padding: 12, borderRadius: 8, border: '1px solid var(--color-border)', background: 'hsl(var(--muted) / 0.2)', fontSize: 12 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)' }}>RECIPIENT & HANDOVER</div>
                  <div style={{ marginTop: 4 }}>Recipient: <strong>{receivedByCustomerName}</strong> ({recipientRelationship})</div>
                  <div>Phone: {receivedByPhone || '—'} · ID: {recipientIdProofType} {recipientIdProofNumber || 'Pending'}</div>
                  <div>Address: {recipientAddress || 'Showroom Counter'}</div>
                  <div>Method: <strong>{deliveryMethod.replace(/_/g, ' ')}</strong> · By: {deliveredBy}</div>
                </div>

                <div style={{ padding: 12, borderRadius: 8, border: '1px solid var(--color-border)', background: 'hsl(var(--muted) / 0.2)', fontSize: 12 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)' }}>SECURITY & PACKAGING</div>
                  <div style={{ marginTop: 4 }}>Box: <strong>{packagingType.replace(/_/g, ' ')}</strong> · Seal: <strong>{securitySealNo || 'None'}</strong></div>
                  <div>Vehicle: <strong>{vehicleNumber || 'Counter / Courier'}</strong></div>
                  <div>Certificates: {certificateDetails || '—'} · Warranty: {warrantyCardNumber || '—'}</div>
                  <div>
                    Insurance: {isInsured ? `Yes (${fmtINR(Number(insuredValue || 0))})` : 'No'} · Gate Pass: <strong>{generateGatePass ? 'Auto-Issue' : 'Skip'}</strong>
                  </div>
                </div>
              </div>

              {/* Items Review Table */}
              <div style={{ border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
                      <th style={{ padding: '8px 12px', textAlign: 'left' }}>Item</th>
                      <th style={{ padding: '8px 12px', textAlign: 'left' }}>Source / QC Trace</th>
                      <th style={{ padding: '8px 12px', textAlign: 'right' }}>Deliver Qty</th>
                      <th style={{ padding: '8px 12px', textAlign: 'right' }}>Gross Wt</th>
                      <th style={{ padding: '8px 12px', textAlign: 'right' }}>Stone Wt</th>
                      <th style={{ padding: '8px 12px', textAlign: 'right' }}>Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedDeliveryItems.map(({ item, qty }) => {
                      const ratio = item.orderQuantity > 0 ? qty / item.orderQuantity : 1
                      const val = item.unitRate > 0 ? item.unitRate * qty : item.totalAmount * ratio
                      return (
                        <tr key={item.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                          <td style={{ padding: '8px 12px', fontWeight: 600 }}>{item.description}</td>
                          <td style={{ padding: '8px 12px', color: 'var(--color-muted-foreground)' }}>
                            {item.isCustomManufacturing
                              ? `MO ${item.manufacturingTrace?.productionOrderNumber || ''} · Output ${item.manufacturingTrace?.productionOutputNumber || ''} (QC ${item.manufacturingTrace?.qcStatus || ''})`
                              : `Ready-Made Stock (${item.readyMadeStock?.warehouseName || 'Vault'})`}
                          </td>
                          <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 700 }}>
                            {qty} / {item.orderQuantity}
                          </td>
                          <td style={{ padding: '8px 12px', textAlign: 'right' }}>{fmtWt(item.grossWeight * ratio)}</td>
                          <td style={{ padding: '8px 12px', textAlign: 'right' }}>{fmtWt((item.stoneWeight || 0) * ratio)}</td>
                          <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 600 }}>{fmtINR(val)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '14px 20px',
            borderTop: '1px solid var(--color-border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            background: 'hsl(var(--muted) / 0.2)',
          }}
        >
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={onClose} className="btn btn-secondary btn-sm">
              Cancel
            </button>
            {step > 1 && (
              <button
                type="button"
                onClick={() => handleGoToStep((step - 1) as WizardStep)}
                className="btn btn-secondary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
              >
                <ChevronLeft size={14} /> Back
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {step < 4 ? (
              <button
                type="button"
                data-testid="delivery-wizard-next"
                onClick={() => handleGoToStep((step + 1) as WizardStep)}
                className="btn btn-primary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '0 16px' }}
              >
                Next Step <ChevronRight size={14} />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  data-testid="modal-delivery-save-draft"
                  disabled={createMutation.isPending}
                  onClick={() => handleSubmit('DRAFT')}
                  className="btn btn-secondary btn-sm"
                >
                  {createMutation.isPending ? 'Saving...' : 'Save as Draft'}
                </button>
                <button
                  type="button"
                  data-testid="modal-delivery-issue"
                  disabled={createMutation.isPending}
                  onClick={() => handleSubmit('READY_FOR_DISPATCH')}
                  className="btn btn-primary btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                >
                  <Printer size={13} />
                  {createMutation.isPending ? 'Creating...' : 'Create & Issue Delivery Note'}
                </button>
                <button
                  type="button"
                  data-testid="modal-delivery-handover"
                  disabled={createMutation.isPending}
                  onClick={() => handleSubmit('DELIVERED')}
                  className="btn btn-primary btn-sm"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    background: 'hsl(var(--success, 142 70% 40%))',
                    borderColor: 'hsl(var(--success, 142 70% 40%))',
                  }}
                >
                  <Lock size={13} />
                  {createMutation.isPending ? 'Recording...' : 'Confirm Immediate Handover'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
