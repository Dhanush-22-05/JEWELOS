import React, { useState, useMemo } from 'react'
import {
  ShieldCheck,
  Truck,
  Package,
  FileText,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Search,
  ExternalLink,
  Lock,
  ArrowRight,
  Info,
} from 'lucide-react'
import {
  useEligibleCargoSources,
  useCreateCargoConsignment,
  type CargoConsignment,
  type EligibleDeliveryNoteSource,
  type EligibleTransitDispatchSource,
} from '@/api/logisticsApi'

interface CreateCargoConsignmentModalProps {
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

export function CreateCargoConsignmentModal({ isOpen, onClose }: CreateCargoConsignmentModalProps) {
  const { data: eligibleSources, isLoading: sourcesLoading } = useEligibleCargoSources()
  const createMutation = useCreateCargoConsignment()

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1)

  // Step 1: Source Selection
  const [sourceType, setSourceType] = useState<'CUSTOMER_DELIVERY' | 'INTER_BRANCH_TRANSFER'>('CUSTOMER_DELIVERY')
  const [selectedNote, setSelectedNote] = useState<EligibleDeliveryNoteSource | null>(null)
  const [selectedDispatch, setSelectedDispatch] = useState<EligibleTransitDispatchSource | null>(null)
  const [sourceSearch, setSourceSearch] = useState('')

  // Step 2 & 3: Route & Transporter
  const [carrierName, setCarrierName] = useState('Sequel Logistics')
  const [carrierType, setCarrierType] = useState('SECURED_ARMORED_CARRIER')
  const [transportMode, setTransportMode] = useState('ARMORED_VEHICLE')
  const [awbTrackingNumber, setAwbTrackingNumber] = useState(
    () => `SQ-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}`
  )
  const [vehicleNumber, setVehicleNumber] = useState('MH-01-EV-4421')
  const [driverName, setDriverName] = useState('Ramesh Kadam')
  const [driverContact, setDriverContact] = useState('+91 98200 44551')
  const [transporterContact, setTransporterContact] = useState('1800-22-SEQUEL (Operations Desk)')
  const [bookingReference, setBookingReference] = useState(() => `BK-${Date.now().toString(36).toUpperCase()}`)
  const [expectedPickupDate, setExpectedPickupDate] = useState(
    () => new Date(Date.now() + 2 * 3600 * 1000).toISOString().slice(0, 16)
  )
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState(
    () => new Date(Date.now() + 26 * 3600 * 1000).toISOString().slice(0, 16)
  )
  const [handoverUserName, setHandoverUserName] = useState('Vault Security Officer')
  const [transporterAcknowledged, setTransporterAcknowledged] = useState(true)

  // Origin & Destination
  const [origin, setOrigin] = useState('Zaveri Bazaar Main Vault, Mumbai')
  const [destination, setDestination] = useState('Customer Delivery Address')

  // Step 4: Package, Security & Insurance
  const [cargoType, setCargoType] = useState<string>('HIGH_JEWELLERY')
  const [packageCount, setPackageCount] = useState<number>(1)
  const [packageType, setPackageType] = useState<string>('TAMPER_EVIDENT_SECURITY_BAG')
  const [packageIdentificationNo, setPackageIdentificationNo] = useState(
    () => `BOX-SEC-${Math.floor(1000 + Math.random() * 9000)}`
  )
  const [securityBagNumber, setSecurityBagNumber] = useState(
    () => `BAG-${Math.floor(10000 + Math.random() * 90000)}`
  )
  const [securityBagSeal, setSecurityBagSeal] = useState(
    () => `BAG-SEAL-${Math.floor(10000 + Math.random() * 90000)}`
  )
  const [sealVerifiedAtDispatch, setSealVerifiedAtDispatch] = useState<boolean>(true)

  // Insurance details
  const [insuranceCompany, setInsuranceCompany] = useState('The New India Assurance Co. Ltd.')
  const [insurancePolicyNumber, setInsurancePolicyNumber] = useState(
    () => `NIA-CARGO-SPEC-2026-${Math.floor(100 + Math.random() * 900)}`
  )
  const [declaredValue, setDeclaredValue] = useState<number>(2500000)
  const [insuredValue, setInsuredValue] = useState<number>(2500000)
  const [insurancePremium, setInsurancePremium] = useState<number>(1250)
  const [policyEndDate, setPolicyEndDate] = useState(
    () => new Date(Date.now() + 180 * 24 * 3600 * 1000).toISOString().slice(0, 10)
  )
  const [insuranceExceptionRecorded, setInsuranceExceptionRecorded] = useState(false)
  const [insuranceExceptionReason, setInsuranceExceptionReason] = useState('')
  const [notes, setNotes] = useState('High-value insured precious jewellery transit. Tamper-evident barcode seal applied.')

  const [formError, setFormError] = useState<string | null>(null)

  // Handle source selection
  const handleSelectDeliveryNote = (note: EligibleDeliveryNoteSource) => {
    setSelectedNote(note)
    setSelectedDispatch(null)
    setDeclaredValue(note.declaredValue || 100000)
    setInsuredValue(note.declaredValue || 100000)
    setOrigin(`${note.originBranchName}, Jewellers Hub`)
    setDestination(note.destinationAddress || `${note.customerName}'s Address`)
    if (note.existingSecuritySeal) {
      setSecurityBagSeal(note.existingSecuritySeal)
    }
    if (note.existingPackagingType) {
      setPackageType(note.existingPackagingType)
    }
  }

  const handleSelectTransitDispatch = (td: EligibleTransitDispatchSource) => {
    setSelectedDispatch(td)
    setSelectedNote(null)
    setDeclaredValue(td.declaredValue || 500000)
    setInsuredValue(td.declaredValue || 500000)
    setOrigin(`${td.sourceBranchName} (${td.sourceWarehouseName})`)
    setDestination(`${td.destBranchName} (${td.destWarehouseName})`)
    if (td.existingSecuritySeal) {
      setSecurityBagSeal(td.existingSecuritySeal)
    }
    if (td.vehicleNumber) {
      setVehicleNumber(td.vehicleNumber)
    }
    if (td.custodianName) {
      setDriverName(td.custodianName)
    }
  }

  // Filter sources
  const filteredNotes = useMemo(() => {
    const list = eligibleSources?.deliveryNotes || []
    if (!sourceSearch.trim()) return list
    const q = sourceSearch.toLowerCase()
    return list.filter(
      (n) =>
        n.deliveryNumber.toLowerCase().includes(q) ||
        n.customerName.toLowerCase().includes(q) ||
        n.customerMobile.includes(q) ||
        n.originBranchName.toLowerCase().includes(q)
    )
  }, [eligibleSources?.deliveryNotes, sourceSearch])

  const filteredDispatches = useMemo(() => {
    const list = eligibleSources?.transitDispatches || []
    if (!sourceSearch.trim()) return list
    const q = sourceSearch.toLowerCase()
    return list.filter(
      (d) =>
        d.dispatchNumber.toLowerCase().includes(q) ||
        d.transferNumber.toLowerCase().includes(q) ||
        d.sourceBranchName.toLowerCase().includes(q) ||
        d.destBranchName.toLowerCase().includes(q)
    )
  }, [eligibleSources?.transitDispatches, sourceSearch])

  // Step navigation validations
  const validateStep = (currentStep: number): boolean => {
    setFormError(null)

    if (currentStep === 1) {
      if (sourceType === 'CUSTOMER_DELIVERY' && !selectedNote) {
        setFormError('Please select an eligible Customer Delivery Note to proceed.')
        return false
      }
      if (sourceType === 'INTER_BRANCH_TRANSFER' && !selectedDispatch) {
        setFormError('Please select an eligible Transit Dispatch to proceed.')
        return false
      }
    }

    if (currentStep === 3) {
      if (!carrierName.trim()) {
        setFormError('Carrier / Transporter name is required.')
        return false
      }
      if (!awbTrackingNumber.trim()) {
        setFormError('AWB tracking / consignment number is required.')
        return false
      }
      if (!driverName.trim()) {
        setFormError('Driver or custodian name is required.')
        return false
      }
    }

    if (currentStep === 4) {
      if (!securityBagSeal.trim()) {
        setFormError('Tamper-evident security seal number is required.')
        return false
      }
      if (!sealVerifiedAtDispatch) {
        setFormError('Security seal must be physically inspected and verified intact at dispatch.')
        return false
      }
      if (insuredValue <= 0 || declaredValue <= 0) {
        setFormError('Declared value and insured value must be positive numbers.')
        return false
      }
      if (insuredValue < declaredValue && !insuranceExceptionRecorded) {
        setFormError('Insured value cannot be lower than declared value without recording an authorized exception.')
        return false
      }
      if (policyEndDate && new Date(policyEndDate) < new Date()) {
        setFormError('Insurance policy expiry date is in the past. An expired policy cannot be used.')
        return false
      }
    }

    return true
  }

  const handleNext = () => {
    if (validateStep(step)) {
      setStep((prev) => (Math.min(prev + 1, 5) as any))
    }
  }

  const handleBack = () => {
    setFormError(null)
    setStep((prev) => (Math.max(prev - 1, 1) as any))
  }

  const handleSubmit = async () => {
    if (!validateStep(4)) return

    try {
      await createMutation.mutateAsync({
        sourceType,
        deliveryNoteId: sourceType === 'CUSTOMER_DELIVERY' ? selectedNote?.id : undefined,
        transitDispatchId: sourceType === 'INTER_BRANCH_TRANSFER' ? selectedDispatch?.id : undefined,
        carrierName,
        carrierType,
        transportMode,
        awbTrackingNumber: awbTrackingNumber.trim(),
        vehicleNumber: vehicleNumber.trim() || undefined,
        driverName: driverName.trim(),
        driverContact: driverContact.trim() || undefined,
        transporterContact: transporterContact.trim() || undefined,
        bookingReference: bookingReference.trim() || undefined,
        origin: origin.trim(),
        destination: destination.trim(),
        cargoType,
        declaredValue: Number(declaredValue) || 0,
        insuredValue: Number(insuredValue) || 0,
        insuranceCompany: insuranceCompany.trim() || undefined,
        insurancePolicyNumber: insurancePolicyNumber.trim() || undefined,
        insurancePolicyRef: insurancePolicyNumber.trim(),
        insurancePremium: Number(insurancePremium) || 0,
        policyEndDate: policyEndDate ? new Date(policyEndDate).toISOString() : undefined,
        insuranceExceptionRecorded,
        insuranceExceptionReason: insuranceExceptionRecorded ? insuranceExceptionReason : undefined,
        packageCount: Number(packageCount) || 1,
        packageType,
        packageIdentificationNo: packageIdentificationNo.trim() || undefined,
        securityBagNumber: securityBagNumber.trim() || undefined,
        securityBagSeal: securityBagSeal.trim(),
        sealVerifiedAtDispatch,
        handoverUserName: handoverUserName.trim() || undefined,
        transporterAcknowledged,
        status: 'BOOKED',
        expectedPickupDate: expectedPickupDate ? new Date(expectedPickupDate).toISOString() : undefined,
        expectedDeliveryDate: expectedDeliveryDate ? new Date(expectedDeliveryDate).toISOString() : undefined,
        recipientName:
          sourceType === 'CUSTOMER_DELIVERY'
            ? selectedNote?.customerName || 'Customer Designated Recipient'
            : `${selectedDispatch?.destBranchName} Vault Officer`,
        recipientContact:
          sourceType === 'CUSTOMER_DELIVERY' ? selectedNote?.customerMobile || undefined : undefined,
        notes: notes.trim() || undefined,
      })

      onClose()
    } catch (err: any) {
      setFormError(err?.message || 'Failed to book cargo consignment.')
    }
  }

  if (!isOpen) return null

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.7)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100,
        padding: 16,
      }}
    >
      <div
        data-testid="create-cargo-modal"
        style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 12,
          width: '100%',
          maxWidth: 780,
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.45)',
          overflow: 'hidden',
        }}
      >
        {/* Modal Header */}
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
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldCheck size={20} color="hsl(var(--primary))" />
              <h3 style={{ fontSize: 17, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                New Insured Valuables Cargo Consignment
              </h3>
            </div>
            <p style={{ margin: '3px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              Step {step} of 5 —{' '}
              {step === 1 && 'Select Operational Source Document'}
              {step === 2 && 'Review Source Items & Transport Route'}
              {step === 3 && 'Secured Transporter & Carrier Assignment'}
              {step === 4 && 'Security Packaging & Insurance Policy'}
              {step === 5 && 'Review & Authorize Consignment Booking'}
            </p>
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

        {/* Wizard Stepper Bar */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(5, 1fr)',
            background: 'hsl(var(--muted)/0.3)',
            borderBottom: '1px solid var(--color-border)',
          }}
        >
          {[
            { num: 1, label: 'Source' },
            { num: 2, label: 'Items & Route' },
            { num: 3, label: 'Transporter' },
            { num: 4, label: 'Security & Ins.' },
            { num: 5, label: 'Confirm' },
          ].map((s) => (
            <div
              key={s.num}
              style={{
                padding: '8px 10px',
                textAlign: 'center',
                borderBottom: `2px solid ${step === s.num ? 'hsl(var(--primary))' : step > s.num ? 'hsl(var(--success, 142 70% 45%))' : 'transparent'}`,
                color: step === s.num ? 'hsl(var(--primary))' : step > s.num ? 'hsl(var(--success, 142 70% 45%))' : 'var(--color-muted-foreground)',
                fontSize: 11,
                fontWeight: step === s.num ? 700 : 500,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              <span
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: '50%',
                  background: step === s.num ? 'hsl(var(--primary))' : step > s.num ? 'hsl(var(--success, 142 70% 45%))' : 'var(--color-border)',
                  color: step === s.num || step > s.num ? '#000' : 'var(--color-foreground)',
                  fontSize: 10,
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {step > s.num ? '✓' : s.num}
              </span>
              <span>{s.label}</span>
            </div>
          ))}
        </div>

        {/* Modal Body / Step Content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px' }}>
          {formError && (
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
              <span>{formError}</span>
            </div>
          )}

          {/* ───────────────── STEP 1: SELECT SOURCE ───────────────── */}
          {step === 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <label style={{ fontSize: 13, fontWeight: 700, display: 'block', marginBottom: 8 }}>
                  1. Operational Consignment Source Type <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <button
                    type="button"
                    data-testid="source-type-customer"
                    onClick={() => {
                      setSourceType('CUSTOMER_DELIVERY')
                      setSelectedDispatch(null)
                    }}
                    style={{
                      padding: 14,
                      borderRadius: 8,
                      border: `2px solid ${sourceType === 'CUSTOMER_DELIVERY' ? 'hsl(var(--primary))' : 'var(--color-border)'}`,
                      background: sourceType === 'CUSTOMER_DELIVERY' ? 'hsl(var(--primary)/0.08)' : 'var(--color-card)',
                      cursor: 'pointer',
                      textAlign: 'left',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Package size={16} color={sourceType === 'CUSTOMER_DELIVERY' ? 'hsl(var(--primary))' : 'inherit'} />
                      <span style={{ fontWeight: 700, fontSize: 13, color: 'var(--color-foreground)' }}>
                        Customer Delivery
                      </span>
                    </div>
                    <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                      High-value orders & deliveries linked to an active Customer Delivery Note
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="source-type-transfer"
                    onClick={() => {
                      setSourceType('INTER_BRANCH_TRANSFER')
                      setSelectedNote(null)
                    }}
                    style={{
                      padding: 14,
                      borderRadius: 8,
                      border: `2px solid ${sourceType === 'INTER_BRANCH_TRANSFER' ? 'hsl(var(--primary))' : 'var(--color-border)'}`,
                      background: sourceType === 'INTER_BRANCH_TRANSFER' ? 'hsl(var(--primary)/0.08)' : 'var(--color-card)',
                      cursor: 'pointer',
                      textAlign: 'left',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Truck size={16} color={sourceType === 'INTER_BRANCH_TRANSFER' ? 'hsl(var(--primary))' : 'inherit'} />
                      <span style={{ fontWeight: 700, fontSize: 13, color: 'var(--color-foreground)' }}>
                        Inter-Branch Transfer
                      </span>
                    </div>
                    <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                      Stock dispatches between vaults and branches linked to a Transit Dispatch
                    </span>
                  </button>
                </div>
              </div>

              {/* Source List & Search */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <label style={{ fontSize: 13, fontWeight: 700 }}>
                    Select Eligible {sourceType === 'CUSTOMER_DELIVERY' ? 'Delivery Note' : 'Transit Dispatch'}
                  </label>
                  <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                    Only unbooked & authorized dispatches are shown
                  </span>
                </div>

                <div style={{ position: 'relative', marginBottom: 12 }}>
                  <Search size={14} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--color-muted-foreground)' }} />
                  <input
                    type="text"
                    data-testid="cargo-source-search"
                    placeholder={
                      sourceType === 'CUSTOMER_DELIVERY'
                        ? 'Search Delivery Note #, customer name, mobile, branch...'
                        : 'Search Dispatch #, transfer #, branch...'
                    }
                    value={sourceSearch}
                    onChange={(e) => setSourceSearch(e.target.value)}
                    style={{
                      width: '100%',
                      height: 36,
                      paddingLeft: 32,
                      paddingRight: 12,
                      borderRadius: 6,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                      fontSize: 12,
                      boxSizing: 'border-box',
                    }}
                  />
                </div>

                {sourcesLoading ? (
                  <div style={{ padding: 30, textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 12 }}>
                    Loading eligible dispatch documents from database...
                  </div>
                ) : sourceType === 'CUSTOMER_DELIVERY' ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 260, overflowY: 'auto' }}>
                    {filteredNotes.length === 0 ? (
                      <div style={{ padding: 24, textAlign: 'center', border: '1px dashed var(--color-border)', borderRadius: 8, color: 'var(--color-muted-foreground)', fontSize: 12 }}>
                        No eligible Delivery Notes found. Ensure delivery notes are in PENDING, READY_FOR_DISPATCH, or OUT_FOR_DELIVERY status and not already active in cargo.
                      </div>
                    ) : (
                      filteredNotes.map((note) => {
                        const isSelected = selectedNote?.id === note.id
                        return (
                          <div
                            key={note.id}
                            data-testid={`source-dn-${note.id}`}
                            onClick={() => handleSelectDeliveryNote(note)}
                            style={{
                              padding: 12,
                              borderRadius: 8,
                              border: `1px solid ${isSelected ? 'hsl(var(--primary))' : 'var(--color-border)'}`,
                              background: isSelected ? 'hsl(var(--primary)/0.06)' : 'var(--color-card)',
                              cursor: 'pointer',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                            }}
                          >
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <span style={{ fontWeight: 700, fontSize: 13, color: 'hsl(var(--primary))' }}>
                                  {note.deliveryNumber}
                                </span>
                                <span style={{ fontSize: 10, padding: '2px 6px', borderRadius: 4, background: 'hsl(var(--muted))', color: 'var(--color-muted-foreground)' }}>
                                  {note.status}
                                </span>
                              </div>
                              <div style={{ fontSize: 12, color: 'var(--color-foreground)', marginTop: 2 }}>
                                {note.customerName} ({note.customerMobile})
                              </div>
                              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                                Origin: {note.originBranchName} → Dest: {note.destinationAddress}
                              </div>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)' }}>
                                {fmtINR(note.declaredValue)}
                              </div>
                              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                                {note.itemCount} items | {note.grossWeight.toFixed(2)}g gross
                              </div>
                            </div>
                          </div>
                        )
                      })
                    )}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 260, overflowY: 'auto' }}>
                    {filteredDispatches.length === 0 ? (
                      <div style={{ padding: 24, textAlign: 'center', border: '1px dashed var(--color-border)', borderRadius: 8, color: 'var(--color-muted-foreground)', fontSize: 12 }}>
                        No eligible Transit Dispatches found. Ensure transit dispatches are in PREPARING, READY_FOR_DISPATCH, or IN_TRANSIT status and not already active in cargo.
                      </div>
                    ) : (
                      filteredDispatches.map((td) => {
                        const isSelected = selectedDispatch?.id === td.id
                        return (
                          <div
                            key={td.id}
                            data-testid={`source-td-${td.id}`}
                            onClick={() => handleSelectTransitDispatch(td)}
                            style={{
                              padding: 12,
                              borderRadius: 8,
                              border: `1px solid ${isSelected ? 'hsl(var(--primary))' : 'var(--color-border)'}`,
                              background: isSelected ? 'hsl(var(--primary)/0.06)' : 'var(--color-card)',
                              cursor: 'pointer',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                            }}
                          >
                            <div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <span style={{ fontWeight: 700, fontSize: 13, color: 'hsl(var(--primary))' }}>
                                  {td.dispatchNumber}
                                </span>
                                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                                  (Ref: {td.transferNumber})
                                </span>
                              </div>
                              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                                {td.sourceBranchName} → {td.destBranchName}
                              </div>
                              <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                                Custodian: {td.custodianName} | Seal: {td.existingSecuritySeal}
                              </div>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)' }}>
                                {fmtINR(td.declaredValue)}
                              </div>
                              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                                {td.grossWeightGrams.toFixed(2)}g gross ({td.itemCount} items)
                              </div>
                            </div>
                          </div>
                        )
                      })
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ───────────────── STEP 2: REVIEW ITEMS & ROUTE ───────────────── */}
          {step === 2 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Linked Source Banner */}
              <div
                style={{
                  background: 'hsl(var(--muted)/0.4)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 8,
                  padding: 14,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                    Linked {sourceType === 'CUSTOMER_DELIVERY' ? 'Delivery Note' : 'Transit Dispatch'} Reference
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 800, color: 'hsl(var(--primary))', marginTop: 2 }}>
                    {sourceType === 'CUSTOMER_DELIVERY' ? selectedNote?.deliveryNumber : selectedDispatch?.dispatchNumber}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--color-foreground)', marginTop: 2 }}>
                    {sourceType === 'CUSTOMER_DELIVERY'
                      ? `Customer: ${selectedNote?.customerName} (${selectedNote?.customerMobile})`
                      : `Transfer: ${selectedDispatch?.transferNumber} | Custodian: ${selectedDispatch?.custodianName}`}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Declared Value</div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--color-foreground)' }}>
                    {fmtINR(declaredValue)}
                  </div>
                </div>
              </div>

              {/* Items Table */}
              <div>
                <label style={{ fontSize: 13, fontWeight: 700, display: 'block', marginBottom: 8 }}>
                  Jewellery Products & Consignment Articles
                </label>
                <div
                  style={{
                    border: '1px solid var(--color-border)',
                    borderRadius: 8,
                    overflow: 'hidden',
                  }}
                >
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                    <thead>
                      <tr style={{ background: 'hsl(var(--muted)/0.5)', borderBottom: '1px solid var(--color-border)' }}>
                        <th style={{ padding: '8px 12px', textAlign: 'left', fontWeight: 600 }}>Article Description</th>
                        <th style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 600 }}>Qty</th>
                        <th style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 600 }}>Gross Wt (g)</th>
                        <th style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 600 }}>Declared Val (₹)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sourceType === 'CUSTOMER_DELIVERY' ? (
                        selectedNote?.items.map((it, idx) => (
                          <tr key={it.id || idx} style={{ borderBottom: '1px solid var(--color-border)' }}>
                            <td style={{ padding: '8px 12px' }}>
                              <span style={{ fontWeight: 600 }}>{it.name}</span>
                              {it.sku && <span style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginLeft: 6 }}>({it.sku})</span>}
                            </td>
                            <td style={{ padding: '8px 12px', textAlign: 'right' }}>{it.quantity}</td>
                            <td style={{ padding: '8px 12px', textAlign: 'right' }}>{it.grossWeight.toFixed(2)}</td>
                            <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 600 }}>{fmtINR(it.value)}</td>
                          </tr>
                        ))
                      ) : (
                        selectedDispatch?.items.map((it, idx) => (
                          <tr key={it.id || idx} style={{ borderBottom: '1px solid var(--color-border)' }}>
                            <td style={{ padding: '8px 12px', fontWeight: 600 }}>{it.name}</td>
                            <td style={{ padding: '8px 12px', textAlign: 'right' }}>{it.quantity}</td>
                            <td style={{ padding: '8px 12px', textAlign: 'right' }}>{it.grossWeight.toFixed(2)}</td>
                            <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: 600 }}>—</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Route Origin & Destination */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Dispatch Origin (Vault / Showroom) <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                  </label>
                  <input
                    type="text"
                    value={origin}
                    onChange={(e) => setOrigin(e.target.value)}
                    style={{
                      width: '100%',
                      height: 38,
                      padding: '8px 12px',
                      borderRadius: 6,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                      fontSize: 12,
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Destination Address <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                  </label>
                  <input
                    type="text"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    style={{
                      width: '100%',
                      height: 38,
                      padding: '8px 12px',
                      borderRadius: 6,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                      fontSize: 12,
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* ───────────────── STEP 3: TRANSPORTER DETAILS ───────────────── */}
          {step === 3 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Secured Carrier / Transporter <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                  </label>
                  <select
                    data-testid="wizard-cargo-carrier"
                    value={carrierName}
                    onChange={(e) => setCarrierName(e.target.value)}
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
                    <option value="Sequel Logistics">Sequel Logistics</option>
                    <option value="BVC Logistics">BVC Logistics</option>
                    <option value="Brinks India">Brinks India</option>
                    <option value="Malca-Amit">Malca-Amit</option>
                    <option value="Ferrari Logistics">Ferrari Logistics</option>
                    <option value="Dedicated Armored Escort">Dedicated Armored Escort</option>
                    <option value="Internal Escort">Internal Escort</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Transport Mode <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                  </label>
                  <select
                    value={transportMode}
                    onChange={(e) => setTransportMode(e.target.value)}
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
                    <option value="ARMORED_VEHICLE">Armored Vehicle (Level III Safe)</option>
                    <option value="SECURE_COURIER">Secure Precious Courier</option>
                    <option value="AIR_CARGO">Air Cargo (Valuables Vaulted)</option>
                    <option value="ROAD_TRANSPORT">Road Transport (GPS Monitored)</option>
                    <option value="HAND_DELIVERY">Hand Delivery (Direct Armed Escort)</option>
                    <option value="OTHER">Other Secured Mode</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    AWB / Consignment Tracking Number <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                  </label>
                  <input
                    type="text"
                    data-testid="wizard-cargo-awb"
                    required
                    value={awbTrackingNumber}
                    onChange={(e) => setAwbTrackingNumber(e.target.value)}
                    style={{
                      width: '100%',
                      height: 38,
                      padding: '8px 12px',
                      borderRadius: 6,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                      fontSize: 13,
                      fontFamily: 'monospace',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Vehicle Registration Number
                  </label>
                  <input
                    type="text"
                    value={vehicleNumber}
                    onChange={(e) => setVehicleNumber(e.target.value)}
                    placeholder="e.g. MH-01-AX-9944"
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

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Driver / Custodian Name <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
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

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Driver Contact Phone
                  </label>
                  <input
                    type="text"
                    value={driverContact}
                    onChange={(e) => setDriverContact(e.target.value)}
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

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Expected Pickup Date & Time
                  </label>
                  <input
                    type="datetime-local"
                    value={expectedPickupDate}
                    onChange={(e) => setExpectedPickupDate(e.target.value)}
                    style={{
                      width: '100%',
                      height: 38,
                      padding: '8px 12px',
                      borderRadius: 6,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                      fontSize: 12,
                      boxSizing: 'border-box',
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Expected Delivery Date & Time
                  </label>
                  <input
                    type="datetime-local"
                    value={expectedDeliveryDate}
                    onChange={(e) => setExpectedDeliveryDate(e.target.value)}
                    style={{
                      width: '100%',
                      height: 38,
                      padding: '8px 12px',
                      borderRadius: 6,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                      fontSize: 12,
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>

              {/* Handover Employee & Acknowledgement */}
              <div
                style={{
                  background: 'hsl(var(--muted)/0.3)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 8,
                  padding: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Dispatch Handover Officer / Employee Name
                  </label>
                  <input
                    type="text"
                    value={handoverUserName}
                    onChange={(e) => setHandoverUserName(e.target.value)}
                    style={{
                      width: '100%',
                      height: 36,
                      padding: '8px 12px',
                      borderRadius: 6,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                      fontSize: 12,
                      boxSizing: 'border-box',
                    }}
                  />
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={transporterAcknowledged}
                    onChange={(e) => setTransporterAcknowledged(e.target.checked)}
                    style={{ accentColor: 'hsl(var(--primary))' }}
                  />
                  <span>Transporter representative verified driver ID & confirmed collection readiness</span>
                </label>
              </div>
            </div>
          )}

          {/* ───────────────── STEP 4: SECURITY & INSURANCE ───────────────── */}
          {step === 4 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'hsl(var(--primary))' }}>
                A. Tamper-Proof Packaging & Security Seals
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Package Count <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={packageCount}
                    onChange={(e) => setPackageCount(parseInt(e.target.value, 10) || 1)}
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

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Packaging Container Type
                  </label>
                  <select
                    value={packageType}
                    onChange={(e) => setPackageType(e.target.value)}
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
                    <option value="TAMPER_EVIDENT_SECURITY_BAG">Tamper-Evident Barcoded Security Bag</option>
                    <option value="SEALED_LOCKBOX">Sealed Steel Lockbox</option>
                    <option value="PELICAN_CASE">Heavy-Duty Pelican Valuables Case</option>
                    <option value="REINFORCED_CRATE">Armored Reinforced Crate</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Security Bag / Box Serial Number
                  </label>
                  <input
                    type="text"
                    value={securityBagNumber}
                    onChange={(e) => setSecurityBagNumber(e.target.value)}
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

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Tamper-Proof Seal Number <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                  </label>
                  <input
                    type="text"
                    data-testid="wizard-cargo-seal"
                    required
                    value={securityBagSeal}
                    onChange={(e) => setSecurityBagSeal(e.target.value)}
                    style={{
                      width: '100%',
                      height: 38,
                      padding: '8px 12px',
                      borderRadius: 6,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                      fontSize: 13,
                      fontFamily: 'monospace',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>

              {/* Seal verification checkbox */}
              <div
                style={{
                  background: sealVerifiedAtDispatch ? 'rgba(34, 197, 94, 0.08)' : 'rgba(239, 68, 68, 0.08)',
                  border: `1px solid ${sealVerifiedAtDispatch ? 'rgba(34, 197, 94, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
                  borderRadius: 6,
                  padding: 10,
                }}
              >
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer', fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={sealVerifiedAtDispatch}
                    onChange={(e) => setSealVerifiedAtDispatch(e.target.checked)}
                    style={{ accentColor: 'hsl(var(--primary))' }}
                  />
                  <span>Physical Security Seal verified intact and recorded at dispatch</span>
                </label>
              </div>

              <div style={{ fontSize: 13, fontWeight: 700, color: 'hsl(var(--primary))', marginTop: 10 }}>
                B. In-Transit Valuables Insurance Coverage
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Insurance Underwriter / Company
                  </label>
                  <input
                    type="text"
                    value={insuranceCompany}
                    onChange={(e) => setInsuranceCompany(e.target.value)}
                    style={{
                      width: '100%',
                      height: 38,
                      padding: '8px 12px',
                      borderRadius: 6,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                      fontSize: 12,
                      boxSizing: 'border-box',
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Insurance Policy Number <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={insurancePolicyNumber}
                    onChange={(e) => setInsurancePolicyNumber(e.target.value)}
                    style={{
                      width: '100%',
                      height: 38,
                      padding: '8px 12px',
                      borderRadius: 6,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                      fontSize: 12,
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Declared Cargo Value (₹) <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                  </label>
                  <input
                    type="number"
                    data-testid="wizard-cargo-declared"
                    value={declaredValue}
                    onChange={(e) => setDeclaredValue(parseFloat(e.target.value) || 0)}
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

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                    Insured Sum / Value (₹) <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
                  </label>
                  <input
                    type="number"
                    data-testid="wizard-cargo-insured"
                    value={insuredValue}
                    onChange={(e) => setInsuredValue(parseFloat(e.target.value) || 0)}
                    style={{
                      width: '100%',
                      height: 38,
                      padding: '8px 12px',
                      borderRadius: 6,
                      border: `1px solid ${insuredValue < declaredValue ? 'hsl(var(--destructive))' : 'var(--color-border)'}`,
                      background: 'var(--color-card)',
                      color: 'var(--color-foreground)',
                      fontSize: 13,
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>

              {/* Insured Value warning & exception */}
              {insuredValue < declaredValue && (
                <div
                  style={{
                    background: 'rgba(239, 68, 68, 0.08)',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    borderRadius: 6,
                    padding: 12,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'hsl(var(--destructive))', fontWeight: 600 }}>
                    <AlertTriangle size={15} />
                    <span>Under-Insurance Warning: Insured value (₹{insuredValue}) is lower than declared value (₹{declaredValue}).</span>
                  </div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={insuranceExceptionRecorded}
                      onChange={(e) => setInsuranceExceptionRecorded(e.target.checked)}
                      style={{ accentColor: 'hsl(var(--primary))' }}
                    />
                    <span>Authorize and record under-insurance exception</span>
                  </label>
                  {insuranceExceptionRecorded && (
                    <input
                      type="text"
                      placeholder="Reason for under-insurance exception / excess agreement..."
                      value={insuranceExceptionReason}
                      onChange={(e) => setInsuranceExceptionReason(e.target.value)}
                      style={{
                        width: '100%',
                        height: 34,
                        padding: '6px 10px',
                        borderRadius: 4,
                        border: '1px solid var(--color-border)',
                        background: 'var(--color-card)',
                        color: 'var(--color-foreground)',
                        fontSize: 12,
                      }}
                    />
                  )}
                </div>
              )}
            </div>
          )}

          {/* ───────────────── STEP 5: REVIEW & CONFIRM ───────────────── */}
          {step === 5 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div
                style={{
                  background: 'rgba(34, 197, 94, 0.06)',
                  border: '1px solid rgba(34, 197, 94, 0.25)',
                  borderRadius: 8,
                  padding: 14,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <CheckCircle2 size={24} color="hsl(var(--success, 142 70% 45%))" />
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)' }}>
                    Ready to Book Insured Cargo Consignment
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    A dedicated Gate Pass and tracking audit entry will be generated. The linked source document will be synchronized.
                  </div>
                </div>
              </div>

              {/* Summary Cards Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div style={{ background: 'hsl(var(--muted)/0.3)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 12 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Source Reference</div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'hsl(var(--primary))', marginTop: 4 }}>
                    {sourceType === 'CUSTOMER_DELIVERY' ? selectedNote?.deliveryNumber : selectedDispatch?.dispatchNumber}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--color-foreground)', marginTop: 2 }}>
                    Type: {sourceType === 'CUSTOMER_DELIVERY' ? 'Customer Delivery' : 'Inter-Branch Transfer'}
                  </div>
                </div>

                <div style={{ background: 'hsl(var(--muted)/0.3)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 12 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Transporter & AWB</div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 4 }}>
                    {carrierName}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', fontFamily: 'monospace', marginTop: 2 }}>
                    AWB: {awbTrackingNumber}
                  </div>
                </div>

                <div style={{ background: 'hsl(var(--muted)/0.3)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 12 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Security Packaging</div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 4 }}>
                    Seal #{securityBagSeal}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                    {packageCount} Pkg ({packageType.replace(/_/g, ' ')})
                  </div>
                </div>

                <div style={{ background: 'hsl(var(--muted)/0.3)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 12 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Insurance Underwritten</div>
                  <div style={{ fontSize: 14, fontWeight: 800, color: 'hsl(var(--primary))', marginTop: 4 }}>
                    {fmtINR(insuredValue)}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                    Policy: {insurancePolicyNumber}
                  </div>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                  Consignment Dispatch Notes & Special Instructions
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-card)',
                    color: 'var(--color-foreground)',
                    fontSize: 12,
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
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
          {step > 1 ? (
            <button
              type="button"
              onClick={handleBack}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <ChevronLeft size={15} /> Back
            </button>
          ) : (
            <div />
          )}

          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary btn-sm"
            >
              Cancel
            </button>

            {step < 5 ? (
              <button
                type="button"
                data-testid="wizard-next-btn"
                onClick={handleNext}
                className="btn btn-primary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                Next <ChevronRight size={15} />
              </button>
            ) : (
              <button
                type="button"
                data-testid="wizard-confirm-booking-btn"
                disabled={createMutation.isPending}
                onClick={handleSubmit}
                className="btn btn-primary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                {createMutation.isPending ? 'Booking Consignment...' : 'Confirm & Authorize Booking'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
