import { useState, useMemo, useEffect } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import {
  Truck,
  FileText,
  ArrowRightLeft,
  ShieldCheck,
  Plus,
  Search,
  Building2,
  CheckCircle2,
  Clock,
  Printer,
  Eye,
  AlertCircle,
  ExternalLink,
  PackageCheck,
  Shield,
  Layers,
  MapPin,
  Lock,
  X,
} from 'lucide-react'
import {
  useDeliveryNotes,
  useUpdateDeliveryNoteStatus,
  useTransitDispatches,
  useEligibleTransitTransfers,
  useCreateTransitDispatch,
  useCargoConsignments,
  useCreateCargoConsignment,
  useUpdateCargoStatus,
  useLogisticsSummary,
  type DeliveryNote,
  type TransitDispatch,
  type CargoConsignment,
} from '@/api/logisticsApi'
import { CreateDeliveryNoteModal } from '@/components/logistics/CreateDeliveryNoteModal'
import { DeliveryNoteDetailsModal } from '@/components/logistics/DeliveryNoteDetailsModal'
import { CreateTransitDispatchModal } from '@/components/logistics/CreateTransitDispatchModal'
import { CreateCargoConsignmentModal } from '@/components/logistics/CreateCargoConsignmentModal'
import { CargoDetailsModal } from '@/components/logistics/CargoDetailsModal'

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmtINR = (val: number) =>
  '₹' + Math.round(val).toLocaleString('en-IN')

type LogisticsTab = 'NOTES' | 'DISPATCHES' | 'CARGO'

export function Logistics() {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()

  // Tab routing
  const tabParam = searchParams.get('tab')
  const initialTab: LogisticsTab =
    tabParam === 'dispatches'
      ? 'DISPATCHES'
      : tabParam === 'cargo'
      ? 'CARGO'
      : 'NOTES'

  const [activeTab, setActiveTab] = useState<LogisticsTab>(initialTab)

  useEffect(() => {
    if (tabParam === 'dispatches' && activeTab !== 'DISPATCHES') {
      setActiveTab('DISPATCHES')
    } else if (tabParam === 'cargo' && activeTab !== 'CARGO') {
      setActiveTab('CARGO')
    } else if (!tabParam && activeTab !== 'NOTES') {
      setActiveTab('NOTES')
    }
  }, [tabParam, activeTab])

  const handleTabChange = (tab: LogisticsTab) => {
    setActiveTab(tab)
    if (tab === 'DISPATCHES') setSearchParams({ tab: 'dispatches' })
    else if (tab === 'CARGO') setSearchParams({ tab: 'cargo' })
    else setSearchParams({})
  }

  // Modals state
  const [isDeliveryModalOpen, setIsDeliveryModalOpen] = useState(false)
  const [isDispatchModalOpen, setIsDispatchModalOpen] = useState(false)
  const [isCargoModalOpen, setIsCargoModalOpen] = useState(false)
  const [selectedDeliveryNote, setSelectedDeliveryNote] = useState<DeliveryNote | null>(null)
  const [selectedGatePass, setSelectedGatePass] = useState<DeliveryNote | TransitDispatch | null>(null)
  const [selectedCargoId, setSelectedCargoId] = useState<string | null>(null)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Page Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Truck size={24} style={{ color: 'hsl(var(--primary))' }} />
            <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
              Logistics & Delivery
            </h1>
          </div>
          <p style={{ fontSize: 13, color: 'var(--color-muted-foreground)', margin: '4px 0 0' }}>
            Customer delivery notes, inter-branch transit dispatches, security seals, and high-value insured cargo logistics.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {activeTab === 'NOTES' && (
            <button
              data-testid="add-delivery-note-btn"
              onClick={() => setIsDeliveryModalOpen(true)}
              className="btn btn-primary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, padding: '0 16px' }}
            >
              <Plus size={15} /> Create Delivery Note
            </button>
          )}

          {activeTab === 'DISPATCHES' && (
            <button
              data-testid="add-dispatch-btn"
              onClick={() => setIsDispatchModalOpen(true)}
              className="btn btn-primary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, padding: '0 16px' }}
            >
              <Plus size={15} /> New Transit Dispatch
            </button>
          )}

          {activeTab === 'CARGO' && (
            <button
              data-testid="add-cargo-btn"
              onClick={() => setIsCargoModalOpen(true)}
              className="btn btn-primary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, padding: '0 16px' }}
            >
              <Plus size={15} /> New Cargo Consignment
            </button>
          )}
        </div>
      </div>

      {/* Canonical Navigation Tabs Bar */}
      <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--color-border)', overflowX: 'auto' }}>
        <button
          data-testid="tab-delivery-notes"
          onClick={() => handleTabChange('NOTES')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 18px',
            fontSize: 13,
            fontWeight: activeTab === 'NOTES' ? 700 : 500,
            color: activeTab === 'NOTES' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
            background: 'none',
            border: 'none',
            borderBottom: `2px solid ${activeTab === 'NOTES' ? 'hsl(var(--primary))' : 'transparent'}`,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            marginBottom: -1,
          }}
        >
          <FileText size={15} /> Delivery Notes
        </button>

        <button
          data-testid="tab-transit-dispatches"
          onClick={() => handleTabChange('DISPATCHES')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 18px',
            fontSize: 13,
            fontWeight: activeTab === 'DISPATCHES' ? 700 : 500,
            color: activeTab === 'DISPATCHES' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
            background: 'none',
            border: 'none',
            borderBottom: `2px solid ${activeTab === 'DISPATCHES' ? 'hsl(var(--primary))' : 'transparent'}`,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            marginBottom: -1,
          }}
        >
          <ArrowRightLeft size={15} /> Transit Dispatches
        </button>

        <button
          data-testid="tab-valuables-cargo"
          onClick={() => handleTabChange('CARGO')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 18px',
            fontSize: 13,
            fontWeight: activeTab === 'CARGO' ? 700 : 500,
            color: activeTab === 'CARGO' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
            background: 'none',
            border: 'none',
            borderBottom: `2px solid ${activeTab === 'CARGO' ? 'hsl(var(--primary))' : 'transparent'}`,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            marginBottom: -1,
          }}
        >
          <ShieldCheck size={15} /> Insurance & Valuables Cargo
        </button>
      </div>

      {/* Tab 1: Delivery Notes */}
      {activeTab === 'NOTES' && (
        <DeliveryNotesView
          onViewDetails={(dn) => setSelectedDeliveryNote(dn)}
          onOpenGatePass={(dn) => setSelectedGatePass(dn)}
          onAddNew={() => setIsDeliveryModalOpen(true)}
        />
      )}

      {/* Tab 2: Transit Dispatches */}
      {activeTab === 'DISPATCHES' && (
        <TransitDispatchesView
          onOpenGatePass={(td) => setSelectedGatePass(td)}
          onAddNew={() => setIsDispatchModalOpen(true)}
        />
      )}

      {/* Tab 3: Insurance & Valuables Cargo */}
      {activeTab === 'CARGO' && (
        <ValuablesCargoView
          onAddNew={() => setIsCargoModalOpen(true)}
          onViewCargo={(cargoId) => setSelectedCargoId(cargoId)}
        />
      )}

      {/* Modal: Create Delivery Note */}
      {isDeliveryModalOpen && (
        <CreateDeliveryNoteModal
          isOpen={isDeliveryModalOpen}
          onClose={() => setIsDeliveryModalOpen(false)}
          onCreated={(created) => setSelectedDeliveryNote(created)}
        />
      )}

      {/* Modal: View Delivery Note Details & Audit Trail */}
      {selectedDeliveryNote && (
        <DeliveryNoteDetailsModal
          note={selectedDeliveryNote}
          onClose={() => setSelectedDeliveryNote(null)}
          onOpenGatePass={(dn) => setSelectedGatePass(dn)}
        />
      )}

      {/* Modal: Create Transit Dispatch */}
      {isDispatchModalOpen && (
        <CreateTransitDispatchModal
          isOpen={isDispatchModalOpen}
          onClose={() => setIsDispatchModalOpen(false)}
        />
      )}

      {/* Modal: Create Cargo Consignment */}
      {isCargoModalOpen && (
        <CreateCargoConsignmentModal
          isOpen={isCargoModalOpen}
          onClose={() => setIsCargoModalOpen(false)}
        />
      )}

      {/* Modal: View Cargo Consignment Details & Tracking Audit */}
      {selectedCargoId && (
        <CargoDetailsModal
          cargoId={selectedCargoId}
          isOpen={Boolean(selectedCargoId)}
          onClose={() => setSelectedCargoId(null)}
        />
      )}

      {/* Modal: View & Print Delivery Gate Pass */}
      {selectedGatePass && (
        <GatePassModal
          data={selectedGatePass}
          onClose={() => setSelectedGatePass(null)}
        />
      )}
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// SUBSECTION 1: DELIVERY NOTES VIEW
// ═══════════════════════════════════════════════════════════════════════════════

function DeliveryNotesView({
  onViewDetails,
  onOpenGatePass,
  onAddNew,
}: {
  onViewDetails: (dn: DeliveryNote) => void
  onOpenGatePass: (dn: DeliveryNote) => void
  onAddNew: () => void
}) {
  const { data: deliveryNotes = [], isLoading, isError, error } = useDeliveryNotes()
  const updateStatusMutation = useUpdateDeliveryNoteStatus()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [actionError, setActionError] = useState<string | null>(null)

  const filtered = useMemo(() => {
    return deliveryNotes.filter((dn) => {
      const matchesStatus = statusFilter === 'ALL' || dn.status === statusFilter
      const q = search.toLowerCase().trim()
      const matchesSearch =
        !q ||
        dn.deliveryNumber.toLowerCase().includes(q) ||
        (dn.salesOrder?.orderNumber && dn.salesOrder.orderNumber.toLowerCase().includes(q)) ||
        (dn.customer?.firstName && dn.customer.firstName.toLowerCase().includes(q)) ||
        (dn.customer?.lastName && dn.customer.lastName.toLowerCase().includes(q)) ||
        (dn.salesInvoice?.invoiceNumber && dn.salesInvoice.invoiceNumber.toLowerCase().includes(q)) ||
        (dn.receivedByCustomerName && dn.receivedByCustomerName.toLowerCase().includes(q)) ||
        (dn.receivedByPhone && dn.receivedByPhone.includes(q)) ||
        (dn.deliveredBy && dn.deliveredBy.toLowerCase().includes(q)) ||
        (dn.securitySealNo && dn.securitySealNo.toLowerCase().includes(q)) ||
        (dn.notes && dn.notes.toLowerCase().includes(q))

      return matchesStatus && matchesSearch
    })
  }, [deliveryNotes, search, statusFilter])

  // Live KPI Metrics from PostgreSQL records
  const totalNotes = deliveryNotes.length
  const deliveredCount = deliveryNotes.filter((d) => d.status === 'DELIVERED').length
  const outForDeliveryCount = deliveryNotes.filter((d) => d.status === 'OUT_FOR_DELIVERY').length
  const readyCount = deliveryNotes.filter((d) => d.status === 'READY_FOR_DISPATCH').length
  const pendingDraftCount = deliveryNotes.filter(
    (d) => d.status === 'DRAFT' || d.status === 'PENDING' || d.status === 'PENDING_QC'
  ).length

  const handleMarkDelivered = async (dn: DeliveryNote) => {
    setActionError(null)
    try {
      await updateStatusMutation.mutateAsync({
        id: dn.id,
        data: {
          status: 'DELIVERED',
          notes: `Confirmed customer handover on ${new Date().toLocaleDateString('en-IN')}.`,
        },
      })
    } catch (e: any) {
      setActionError(e?.message || 'Failed to update delivery status.')
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {isError && (
        <div
          role="alert"
          style={{
            padding: '10px 14px',
            borderRadius: 8,
            background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)',
            color: 'hsl(var(--destructive))',
            fontSize: 13,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <AlertCircle size={15} />
          Failed to load delivery notes: {(error as Error)?.message || 'Server error'}
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          style={{
            padding: '10px 14px',
            borderRadius: 8,
            background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)',
            color: 'hsl(var(--destructive))',
            fontSize: 13,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <AlertCircle size={15} /> {actionError}
        </div>
      )}

      {/* KPI Cards Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 12 }}>
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 18px', borderTop: '3px solid hsl(var(--primary))' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Total Delivery Notes</div>
          <div data-testid="kpi-dn-total" style={{ fontSize: 22, fontWeight: 800, color: 'var(--color-foreground)', marginTop: 4 }}>{totalNotes}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Customer outward consignments</div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 18px', borderTop: '3px solid hsl(var(--success, 142 70% 45%))' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Handed Over / Delivered</div>
          <div data-testid="kpi-dn-delivered" style={{ fontSize: 22, fontWeight: 800, color: 'hsl(var(--success, 142 70% 45%))', marginTop: 4 }}>{deliveredCount}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Client signature verified</div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 18px', borderTop: '3px solid hsl(217, 65%, 50%)' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Out for Delivery</div>
          <div data-testid="kpi-dn-out" style={{ fontSize: 22, fontWeight: 800, color: 'hsl(217, 65%, 50%)', marginTop: 4 }}>{outForDeliveryCount}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Active courier / doorstep transit</div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 18px', borderTop: '3px solid hsl(38, 92%, 50%)' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Ready for Dispatch</div>
          <div data-testid="kpi-dn-ready" style={{ fontSize: 22, fontWeight: 800, color: 'hsl(38, 92%, 50%)', marginTop: 4 }}>{readyCount}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Gate pass issued & sealed</div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 18px', borderTop: '3px solid var(--color-muted-foreground)' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Draft / Pending QC</div>
          <div data-testid="kpi-dn-pending" style={{ fontSize: 22, fontWeight: 800, color: 'var(--color-foreground)', marginTop: 4 }}>{pendingDraftCount}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Awaiting verification / issue</div>
        </div>
      </div>

      {/* Single-row Toolbar */}
      <div
        className="supplier-filter-row"
        style={{
          display: 'flex',
          gap: 10,
          alignItems: 'center',
          width: '100%',
          flexWrap: 'nowrap',
        }}
      >
        <div className="search-container" style={{ position: 'relative', flex: 1, minWidth: 180 }}>
          <Search
            size={15}
            style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--color-muted-foreground)',
              pointerEvents: 'none',
            }}
          />
          <input
            data-testid="delivery-search-input"
            type="text"
            placeholder="Search by delivery #, order #, customer, invoice, seal, recipient..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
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

        <select
          data-testid="delivery-status-filter"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{
            width: 'auto',
            minWidth: 155,
            maxWidth: 185,
            flex: '0 0 auto',
            height: 38,
            padding: '8px 12px',
            borderRadius: 6,
            border: '1px solid var(--color-border)',
            background: 'var(--color-card)',
            color: 'var(--color-foreground)',
            fontSize: 13,
            boxSizing: 'border-box',
            cursor: 'pointer',
          }}
        >
          <option value="ALL">All Status</option>
          <option value="DRAFT">Draft</option>
          <option value="PENDING">Pending</option>
          <option value="PENDING_QC">Pending QC</option>
          <option value="READY_FOR_DISPATCH">Ready for Dispatch</option>
          <option value="OUT_FOR_DELIVERY">Out for Delivery</option>
          <option value="PARTIALLY_DELIVERED">Partially Delivered</option>
          <option value="DELIVERED">Delivered</option>
          <option value="DELIVERY_FAILED">Delivery Failed</option>
          <option value="RETURNED">Returned</option>
          <option value="CANCELLED">Cancelled</option>
        </select>

        {(search || statusFilter !== 'ALL') && (
          <button
            onClick={() => {
              setSearch('')
              setStatusFilter('ALL')
            }}
            className="btn btn-secondary btn-sm"
            style={{ height: 38, whiteSpace: 'nowrap', flex: '0 0 auto' }}
          >
            Reset
          </button>
        )}
      </div>

      {/* Table */}
      <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Delivery Note #</th>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Customer & Mobile</th>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Order / Invoice & Items</th>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Method / Seal / By</th>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Recipient & ID Proof</th>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Status</th>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={7} style={{ padding: 40, textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 13 }}>
                  Loading delivery notes from PostgreSQL...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: 40, textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 13 }}>
                  <div>No delivery notes match your filter criteria.</div>
                  {deliveryNotes.length === 0 && (
                    <button
                      onClick={onAddNew}
                      className="btn btn-primary btn-sm"
                      style={{ marginTop: 10, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                    >
                      <Plus size={14} /> Create First Delivery Note
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              filtered.map((dn) => (
                <tr
                  key={dn.id}
                  data-testid={`delivery-row-${dn.id}`}
                  style={{ borderBottom: '1px solid var(--color-border)', transition: 'background 0.15s' }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'hsl(var(--muted) / 0.5)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                >
                  <td style={{ padding: '12px 16px' }}>
                    <button
                      type="button"
                      onClick={() => onViewDetails(dn)}
                      style={{
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        fontWeight: 700,
                        fontSize: 13,
                        color: 'hsl(var(--primary))',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      {dn.deliveryNumber}
                    </button>
                    <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                      {new Date(dn.deliveryDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </div>
                  </td>

                  <td style={{ padding: '12px 16px', fontSize: 13 }}>
                    <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>
                      {dn.customer ? `${dn.customer.firstName} ${dn.customer.lastName}` : dn.receivedByCustomerName || 'Walk-in Customer'}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                      {dn.customer?.mobile || dn.receivedByPhone || '—'}
                    </div>
                  </td>

                  <td style={{ padding: '12px 16px', fontSize: 12.5 }}>
                    {dn.salesOrder && (
                      <div style={{ fontWeight: 600, color: 'hsl(var(--primary))' }}>
                        {dn.salesOrder.orderNumber}
                      </div>
                    )}
                    <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>
                      {dn.salesInvoice?.invoiceNumber || (dn.salesOrder ? 'Order Delivery' : 'Direct Delivery')}
                      {dn.salesInvoice?.grandTotal ? ` · ${fmtINR(dn.salesInvoice.grandTotal)}` : ''}
                    </div>
                    {dn.items && dn.items.length > 0 && (
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                        {dn.items.length} line(s) · Qty {dn.items.reduce((s, i) => s + Number(i.quantity), 0)}
                      </div>
                    )}
                  </td>

                  <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    <div style={{ color: 'var(--color-foreground)', fontWeight: 500 }}>
                      {(dn.deliveryMethod || 'SHOWROOM_PICKUP').replace(/_/g, ' ')}
                    </div>
                    <div style={{ fontSize: 11, marginTop: 2 }}>
                      {dn.deliveredBy || 'Store Associate'}
                      {dn.securitySealNo ? ` · Seal: ${dn.securitySealNo}` : ''}
                    </div>
                  </td>

                  <td style={{ padding: '12px 16px', fontSize: 12 }}>
                    <div style={{ fontWeight: 500, color: 'var(--color-foreground)' }}>{dn.receivedByCustomerName || '—'}</div>
                    {(dn.identityProofRef || dn.recipientIdProofNumber) && (
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                        ID: {dn.identityProofRef || dn.recipientIdProofNumber}
                      </div>
                    )}
                  </td>

                  <td style={{ padding: '12px 16px' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '3px 8px',
                        borderRadius: 12,
                        fontSize: 11,
                        fontWeight: 600,
                        background:
                          dn.status === 'DELIVERED'
                            ? 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 15%, transparent)'
                            : dn.status === 'OUT_FOR_DELIVERY'
                            ? 'color-mix(in srgb, hsl(217, 65%, 50%) 15%, transparent)'
                            : dn.status === 'READY_FOR_DISPATCH'
                            ? 'color-mix(in srgb, hsl(38, 92%, 50%) 15%, transparent)'
                            : dn.status === 'CANCELLED' || dn.status === 'RETURNED' || dn.status === 'DELIVERY_FAILED'
                            ? 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)'
                            : 'hsl(var(--muted))',
                        color:
                          dn.status === 'DELIVERED'
                            ? 'hsl(var(--success, 142 70% 45%))'
                            : dn.status === 'OUT_FOR_DELIVERY'
                            ? 'hsl(217, 65%, 50%)'
                            : dn.status === 'READY_FOR_DISPATCH'
                            ? 'hsl(38, 92%, 50%)'
                            : dn.status === 'CANCELLED' || dn.status === 'RETURNED' || dn.status === 'DELIVERY_FAILED'
                            ? 'hsl(var(--destructive))'
                            : 'var(--color-muted-foreground)',
                      }}
                    >
                      {dn.status === 'DELIVERED' ? <CheckCircle2 size={11} /> : <Clock size={11} />}
                      {dn.status.replace(/_/g, ' ')}
                    </span>
                  </td>

                  <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', gap: 6 }}>
                      <button
                        onClick={() => onViewDetails(dn)}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '4px 8px', height: 28, fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        title="View Delivery Note Details & Audit Trail"
                      >
                        <Eye size={12} /> View
                      </button>
                      <button
                        onClick={() => onOpenGatePass(dn)}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '4px 8px', height: 28, fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        title="View & Print Delivery Note Gate Pass"
                      >
                        <Printer size={12} /> Gate Pass
                      </button>
                      {(dn.status === 'READY_FOR_DISPATCH' || dn.status === 'OUT_FOR_DELIVERY') && (
                        <button
                          onClick={() => handleMarkDelivered(dn)}
                          className="btn btn-primary btn-sm"
                          style={{ padding: '4px 8px', height: 28, fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                          title="Confirm Delivery Handover"
                        >
                          <CheckCircle2 size={12} /> Deliver
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// SUBSECTION 2: TRANSIT DISPATCHES VIEW
// ═══════════════════════════════════════════════════════════════════════════════

function TransitDispatchesView({
  onOpenGatePass,
  onAddNew,
}: {
  onOpenGatePass: (td: TransitDispatch) => void
  onAddNew: () => void
}) {
  const navigate = useNavigate()
  const { data: dispatches = [], isError, error } = useTransitDispatches()

  const [search, setSearch] = useState('')
  const [modeFilter, setModeFilter] = useState<string>('ALL')
  const [statusFilter, setStatusFilter] = useState<string>('ALL')

  const filtered = useMemo(() => {
    return dispatches.filter((d) => {
      const matchesMode = modeFilter === 'ALL' || d.transportMode === modeFilter
      const matchesStatus = statusFilter === 'ALL' || d.status === statusFilter
      const q = search.toLowerCase().trim()
      const matchesSearch =
        !q ||
        d.dispatchNumber.toLowerCase().includes(q) ||
        d.transferNumber.toLowerCase().includes(q) ||
        d.securitySealNo.toLowerCase().includes(q) ||
        d.sourceBranch.toLowerCase().includes(q) ||
        d.destinationBranch.toLowerCase().includes(q) ||
        d.custodianName.toLowerCase().includes(q) ||
        (d.notes && d.notes.toLowerCase().includes(q))

      return matchesMode && matchesStatus && matchesSearch
    })
  }, [dispatches, search, modeFilter, statusFilter])

  // Summary Metrics
  const activeInTransit = dispatches.filter((d) => d.status === 'IN_TRANSIT').length
  const totalGrossWeight = dispatches
    .filter((d) => d.status === 'IN_TRANSIT')
    .reduce((acc, d) => acc + d.grossWeightGrams, 0)
  const totalFineWeight = dispatches
    .filter((d) => d.status === 'IN_TRANSIT')
    .reduce((acc, d) => acc + d.fineWeightGrams, 0)
  const completedCount = dispatches.filter((d) => d.status === 'DELIVERED').length

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {isError && (
        <div role="alert" style={{ padding: 12, borderRadius: 6, color: 'hsl(var(--destructive))', background: 'color-mix(in srgb, hsl(var(--destructive)) 10%, transparent)', fontSize: 13 }}>
          {error instanceof Error ? error.message : 'Transit dispatches could not be loaded from the server.'}
        </div>
      )}
      {/* KPI Cards Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 18px', borderTop: '3px solid hsl(217, 65%, 50%)' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Active In-Transit</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: 'hsl(217, 65%, 50%)', marginTop: 4 }}>{activeInTransit}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Secure inter-branch consignments</div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 18px', borderTop: '3px solid hsl(var(--primary))' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Gross Metal In Transit</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: 'hsl(var(--primary))', marginTop: 4 }}>{totalGrossWeight.toFixed(2)} g</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>High-value physical bullion & jewellery</div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 18px', borderTop: '3px solid hsl(38, 92%, 50%)' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Pure Fine Weight</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: 'hsl(38, 92%, 50%)', marginTop: 4 }}>{totalFineWeight.toFixed(2)} g</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Accounted fine metal content</div>
        </div>

        <div
          onClick={() => navigate('/inventory/transfers')}
          style={{
            background: 'var(--color-card)',
            border: '1px solid var(--color-border)',
            borderRadius: 8,
            padding: '14px 18px',
            borderTop: '3px solid hsl(var(--success, 142 70% 45%))',
            cursor: 'pointer',
          }}
          title="Click to view Inventory Stock Transfers"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Completed Dispatches</span>
            <ExternalLink size={13} style={{ color: 'var(--color-muted-foreground)' }} />
          </div>
          <div style={{ fontSize: 22, fontWeight: 800, color: 'hsl(var(--success, 142 70% 45%))', marginTop: 4 }}>{completedCount}</div>
          <div style={{ fontSize: 11, color: 'hsl(var(--primary))', marginTop: 2 }}>
            Manage in Inventory Transfers →
          </div>
        </div>
      </div>

      {/* Single-row Toolbar */}
      <div
        className="supplier-filter-row"
        style={{
          display: 'flex',
          gap: 10,
          alignItems: 'center',
          width: '100%',
          flexWrap: 'nowrap',
        }}
      >
        <div className="search-container" style={{ position: 'relative', flex: 1, minWidth: 180 }}>
          <Search
            size={15}
            style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--color-muted-foreground)',
              pointerEvents: 'none',
            }}
          />
          <input
            data-testid="dispatch-search-input"
            type="text"
            placeholder="Search by dispatch #, transfer #, seal #, branch, custodian..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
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

        <select
          data-testid="dispatch-mode-filter"
          value={modeFilter}
          onChange={(e) => setModeFilter(e.target.value)}
          style={{
            width: 'auto',
            minWidth: 140,
            maxWidth: 170,
            flex: '0 0 auto',
            height: 38,
            padding: '8px 12px',
            borderRadius: 6,
            border: '1px solid var(--color-border)',
            background: 'var(--color-card)',
            color: 'var(--color-foreground)',
            fontSize: 13,
            boxSizing: 'border-box',
            cursor: 'pointer',
          }}
        >
          <option value="ALL">All Transport Modes</option>
          <option value="ARMORED_VAN">Armored Van</option>
          <option value="SECURED_COURIER">Secured Courier</option>
          <option value="HAND_CARRY_ESCORT">Hand-Carry Escort</option>
        </select>

        <select
          data-testid="dispatch-status-filter"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{
            width: 'auto',
            minWidth: 130,
            maxWidth: 150,
            flex: '0 0 auto',
            height: 38,
            padding: '8px 12px',
            borderRadius: 6,
            border: '1px solid var(--color-border)',
            background: 'var(--color-card)',
            color: 'var(--color-foreground)',
            fontSize: 13,
            boxSizing: 'border-box',
            cursor: 'pointer',
          }}
        >
          <option value="ALL">All Status</option>
          <option value="IN_TRANSIT">In Transit</option>
          <option value="READY_FOR_DISPATCH">Ready for Dispatch</option>
          <option value="DELIVERED">Delivered</option>
          <option value="PREPARING">Preparing</option>
        </select>

        {(search || modeFilter !== 'ALL' || statusFilter !== 'ALL') && (
          <button
            onClick={() => {
              setSearch('')
              setModeFilter('ALL')
              setStatusFilter('ALL')
            }}
            className="btn btn-secondary btn-sm"
            style={{ height: 38, whiteSpace: 'nowrap', flex: '0 0 auto' }}
          >
            Reset
          </button>
        )}
      </div>

      {/* Table */}
      <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Dispatch # & Transfer</th>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Origin ➔ Destination</th>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Security Seal & Mode</th>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Custodian / Vehicle</th>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Items & Weight</th>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Status</th>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: 40, textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 13 }}>
                  No transit dispatches match your search.
                </td>
              </tr>
            ) : (
              filtered.map((d) => (
                <tr
                  key={d.id}
                  data-testid={`dispatch-row-${d.id}`}
                  style={{ borderBottom: '1px solid var(--color-border)', transition: 'background 0.15s' }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'hsl(var(--muted) / 0.5)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                >
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ fontWeight: 700, fontSize: 13, color: 'hsl(var(--primary))' }}>{d.dispatchNumber}</div>
                    <div
                      onClick={() => navigate('/inventory/transfers')}
                      role="button"
                      tabIndex={0}
                      onKeyDown={event => {
                        if (event.key === 'Enter' || event.key === ' ') navigate('/inventory/transfers')
                      }}
                      style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2, cursor: 'pointer', textDecoration: 'underline' }}
                      title="Click to view Transfer in Inventory"
                    >
                      {d.transferNumber}
                    </div>
                  </td>

                  <td style={{ padding: '12px 16px', fontSize: 13 }}>
                    <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{d.sourceBranch}</div>
                    <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 4, marginTop: 2 }}>
                      <span>➔ {d.destinationBranch}</span>
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 3 }}>
                      {d.status === 'DELIVERED' ? `Accepted ${d.receivedAt ? new Date(d.receivedAt).toLocaleString() : 'by destination branch'}` : 'Awaiting destination acceptance'}
                    </div>
                  </td>

                  <td style={{ padding: '12px 16px', fontSize: 12 }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontFamily: 'monospace', fontWeight: 600, color: 'hsl(var(--primary))' }}>
                      <Lock size={12} /> {d.securitySealNo}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                      {d.transportMode.replace(/_/g, ' ')}
                      {d.transportReference ? ` · Ref: ${d.transportReference}` : ''}
                    </div>
                  </td>

                  <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    <div style={{ color: 'var(--color-foreground)', fontWeight: 500 }}>{d.custodianName}</div>
                    {d.vehicleNumber && <div style={{ fontSize: 11, marginTop: 2 }}>{d.vehicleNumber}</div>}
                  </td>

                  <td style={{ padding: '12px 16px', fontSize: 12 }}>
                    <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{d.itemCount} articles</div>
                    <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                      {d.grossWeightGrams}g Gross | {d.fineWeightGrams}g Fine
                    </div>
                  </td>

                  <td style={{ padding: '12px 16px' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '3px 8px',
                        borderRadius: 12,
                        fontSize: 11,
                        fontWeight: 600,
                        background:
                          d.status === 'DELIVERED'
                            ? 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 15%, transparent)'
                            : d.status === 'IN_TRANSIT'
                            ? 'color-mix(in srgb, hsl(217, 65%, 50%) 15%, transparent)'
                            : 'hsl(var(--muted))',
                        color:
                          d.status === 'DELIVERED'
                            ? 'hsl(var(--success, 142 70% 45%))'
                            : d.status === 'IN_TRANSIT'
                            ? 'hsl(217, 65%, 50%)'
                            : 'var(--color-muted-foreground)',
                      }}
                    >
                      {d.status === 'DELIVERED' ? <CheckCircle2 size={11} /> : <Truck size={11} />}
                      {d.status.replace(/_/g, ' ')}
                    </span>
                  </td>

                  <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', gap: 6 }}>
                      <button
                        onClick={() => navigate('/inventory/transfers')}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '4px 8px', height: 28, fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        title="View linked Stock Transfer"
                      >
                        <ExternalLink size={12} /> Stock Transfer
                      </button>
                      <button
                        onClick={() => onOpenGatePass(d)}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '4px 8px', height: 28, fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        title="View Transit Gate Pass"
                      >
                        <Printer size={12} /> Gate Pass
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// SUBSECTION 3: INSURANCE & VALUABLES CARGO VIEW
// ═══════════════════════════════════════════════════════════════════════════════

function ValuablesCargoView({
  onAddNew,
  onViewCargo,
}: {
  onAddNew: () => void
  onViewCargo: (cargoId: string) => void
}) {
  const { data: cargoConsignments = [] } = useCargoConsignments()
  const { data: summary } = useLogisticsSummary()
  const updateCargoStatusMutation = useUpdateCargoStatus()

  const [search, setSearch] = useState('')
  const [sourceTypeFilter, setSourceTypeFilter] = useState<string>('ALL')
  const [carrierFilter, setCarrierFilter] = useState<string>('ALL')
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [delayedOnly, setDelayedOnly] = useState(false)

  // Derived KPI metrics
  const now = new Date()
  const activeList = cargoConsignments.filter((c) => !['DELIVERED', 'COMPLETED', 'CANCELLED'].includes(c.status))
  const computedActiveInsuredValue = activeList.reduce((acc, c) => acc + (c.insuredValue || 0), 0)
  const computedActiveCount = activeList.length
  const computedDispatchedCount = cargoConsignments.filter((c) => ['DISPATCHED', 'IN_TRANSIT'].includes(c.status)).length
  const computedOutForDeliveryCount = cargoConsignments.filter((c) => c.status === 'OUT_FOR_DELIVERY').length
  const computedDeliveredCount = cargoConsignments.filter((c) => ['DELIVERED', 'RECEIVED'].includes(c.status)).length
  const computedCompletedCount = cargoConsignments.filter((c) => c.status === 'COMPLETED').length
  const computedDelayedCount = cargoConsignments.filter(
    (c) =>
      c.status === 'DELAYED' ||
      (!['DELIVERED', 'COMPLETED', 'CANCELLED'].includes(c.status) &&
        Boolean(c.expectedDeliveryDate && new Date(c.expectedDeliveryDate) < now))
  ).length
  const computedExpiringCount = cargoConsignments.filter((c) => {
    if (!c.policyEndDate) return false
    const end = new Date(c.policyEndDate)
    const diffDays = (end.getTime() - now.getTime()) / (1000 * 3600 * 24)
    return diffDays >= 0 && diffDays <= 30 && !['COMPLETED', 'CANCELLED'].includes(c.status)
  }).length

  const activeInsuredValue = summary?.cargoConsignments?.activeInsuredValue ?? computedActiveInsuredValue
  const activeCount = summary?.cargoConsignments?.activeCount ?? computedActiveCount
  const dispatchedCount = summary?.cargoConsignments?.dispatchedCount ?? computedDispatchedCount
  const outForDeliveryCount = summary?.cargoConsignments?.outForDeliveryCount ?? computedOutForDeliveryCount
  const deliveredCount = summary?.cargoConsignments?.deliveredCount ?? computedDeliveredCount
  const completedCount = summary?.cargoConsignments?.completedCount ?? computedCompletedCount
  const delayedCount = summary?.cargoConsignments?.delayedCount ?? computedDelayedCount
  const expiringSoonCount = summary?.cargoConsignments?.insuranceExpiringSoonCount ?? computedExpiringCount

  const filtered = useMemo(() => {
    return cargoConsignments.filter((c) => {
      const matchesSourceType = sourceTypeFilter === 'ALL' || c.sourceType === sourceTypeFilter
      const matchesCarrier = carrierFilter === 'ALL' || c.carrierName === carrierFilter
      const matchesStatus = statusFilter === 'ALL' || c.status === statusFilter

      const isDelayed =
        c.status === 'DELAYED' ||
        (!['DELIVERED', 'COMPLETED', 'CANCELLED'].includes(c.status) &&
          Boolean(c.expectedDeliveryDate && new Date(c.expectedDeliveryDate) < now))
      const matchesDelayed = !delayedOnly || isDelayed

      const q = search.toLowerCase().trim()
      const matchesSearch =
        !q ||
        c.consignmentNumber.toLowerCase().includes(q) ||
        c.awbTrackingNumber.toLowerCase().includes(q) ||
        c.carrierName.toLowerCase().includes(q) ||
        c.origin.toLowerCase().includes(q) ||
        c.destination.toLowerCase().includes(q) ||
        (c.recipientName && c.recipientName.toLowerCase().includes(q)) ||
        (c.securityBagSeal && c.securityBagSeal.toLowerCase().includes(q)) ||
        (c.securityBagNumber && c.securityBagNumber.toLowerCase().includes(q)) ||
        (c.insurancePolicyRef && c.insurancePolicyRef.toLowerCase().includes(q)) ||
        (c.deliveryNote?.deliveryNumber && c.deliveryNote.deliveryNumber.toLowerCase().includes(q)) ||
        (c.deliveryNote?.customerName && c.deliveryNote.customerName.toLowerCase().includes(q)) ||
        (c.transitDispatch?.dispatchNumber && c.transitDispatch.dispatchNumber.toLowerCase().includes(q))

      return matchesSourceType && matchesCarrier && matchesStatus && matchesDelayed && matchesSearch
    })
  }, [cargoConsignments, search, sourceTypeFilter, carrierFilter, statusFilter, delayedOnly])

  const handleQuickAdvance = async (c: CargoConsignment, e: React.MouseEvent) => {
    e.stopPropagation()
    const nextStatus =
      c.status === 'BOOKED' || c.status === 'READY_FOR_DISPATCH'
        ? 'DISPATCHED'
        : c.status === 'DISPATCHED'
        ? 'IN_TRANSIT'
        : c.status === 'IN_TRANSIT'
        ? 'OUT_FOR_DELIVERY'
        : 'DELIVERED'

    try {
      await updateCargoStatusMutation.mutateAsync({ id: c.id, status: nextStatus as any })
    } catch (err: any) {
      alert(err?.message || 'Failed to update cargo status.')
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* 8-KPI Cards Dashboard Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
        {/* KPI 1 */}
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 16px', borderTop: '3px solid hsl(var(--primary))' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Active Insured Value</span>
            <ShieldCheck size={16} style={{ color: 'hsl(var(--primary))' }} />
          </div>
          <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(var(--primary))', marginTop: 4 }}>{fmtINR(activeInsuredValue)}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>In-transit cover underwritten</div>
        </div>

        {/* KPI 2 */}
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 16px', borderTop: '3px solid hsl(217, 65%, 50%)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Active Consignments</span>
            <Truck size={16} style={{ color: 'hsl(217, 65%, 50%)' }} />
          </div>
          <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(217, 65%, 50%)', marginTop: 4 }}>{activeCount}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Secured network carriers</div>
        </div>

        {/* KPI 3 */}
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 16px', borderTop: '3px solid hsl(199, 89%, 48%)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Dispatched Shipments</span>
            <ArrowRightLeft size={16} style={{ color: 'hsl(199, 89%, 48%)' }} />
          </div>
          <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(199, 89%, 48%)', marginTop: 4 }}>{dispatchedCount}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>In-transit custody en route</div>
        </div>

        {/* KPI 4 */}
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 16px', borderTop: '3px solid hsl(45, 93%, 47%)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Out for Delivery</span>
            <MapPin size={16} style={{ color: 'hsl(45, 93%, 47%)' }} />
          </div>
          <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(45, 93%, 47%)', marginTop: 4 }}>{outForDeliveryCount}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Final mile destination handover</div>
        </div>

        {/* KPI 5 */}
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 16px', borderTop: '3px solid hsl(var(--success, 142 70% 45%))' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Delivered / Received</span>
            <PackageCheck size={16} style={{ color: 'hsl(var(--success, 142 70% 45%))' }} />
          </div>
          <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(var(--success, 142 70% 45%))', marginTop: 4 }}>{deliveredCount}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Delivered to consignee</div>
        </div>

        {/* KPI 6 */}
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 16px', borderTop: '3px solid hsl(262, 60%, 55%)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Completed Shipments</span>
            <CheckCircle2 size={16} style={{ color: 'hsl(262, 60%, 55%)' }} />
          </div>
          <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(262, 60%, 55%)', marginTop: 4 }}>{completedCount}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Verified seals & zero defect</div>
        </div>

        {/* KPI 7 */}
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 16px', borderTop: `3px solid ${delayedCount > 0 ? 'hsl(var(--destructive, 0 84% 60%))' : 'var(--color-border)'}` }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Delayed Shipments</span>
            <AlertCircle size={16} style={{ color: delayedCount > 0 ? 'hsl(var(--destructive, 0 84% 60%))' : 'var(--color-muted-foreground)' }} />
          </div>
          <div style={{ fontSize: 20, fontWeight: 800, color: delayedCount > 0 ? 'hsl(var(--destructive, 0 84% 60%))' : 'var(--color-foreground)', marginTop: 4 }}>{delayedCount}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>{delayedCount > 0 ? 'Transporter action required' : 'All shipments on schedule'}</div>
        </div>

        {/* KPI 8 */}
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 16px', borderTop: `3px solid ${expiringSoonCount > 0 ? 'hsl(38, 92%, 50%)' : 'var(--color-border)'}` }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Insurance Policies</span>
            <Shield size={16} style={{ color: expiringSoonCount > 0 ? 'hsl(38, 92%, 50%)' : 'var(--color-muted-foreground)' }} />
          </div>
          <div style={{ fontSize: 20, fontWeight: 800, color: expiringSoonCount > 0 ? 'hsl(38, 92%, 50%)' : 'var(--color-foreground)', marginTop: 4 }}>{expiringSoonCount}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>{expiringSoonCount > 0 ? 'Cover expiring within 30d' : 'All active policies valid'}</div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div
        className="supplier-filter-row"
        style={{
          display: 'flex',
          gap: 10,
          alignItems: 'center',
          width: '100%',
          flexWrap: 'wrap',
        }}
      >
        <div className="search-container" style={{ position: 'relative', flex: '1 1 200px', minWidth: 200 }}>
          <Search
            size={15}
            style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--color-muted-foreground)',
              pointerEvents: 'none',
            }}
          />
          <input
            data-testid="cargo-search-input"
            type="text"
            placeholder="Search AWB, consignment #, carrier, source doc, seal #, destination..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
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

        <select
          data-testid="cargo-source-type-filter"
          value={sourceTypeFilter}
          onChange={(e) => setSourceTypeFilter(e.target.value)}
          style={{
            height: 38,
            padding: '8px 12px',
            borderRadius: 6,
            border: '1px solid var(--color-border)',
            background: 'var(--color-card)',
            color: 'var(--color-foreground)',
            fontSize: 13,
            cursor: 'pointer',
          }}
        >
          <option value="ALL">All Source Types</option>
          <option value="CUSTOMER_DELIVERY">Customer Delivery (DN)</option>
          <option value="INTER_BRANCH_TRANSFER">Inter-Branch Transfer (TD)</option>
        </select>

        <select
          data-testid="cargo-carrier-filter"
          value={carrierFilter}
          onChange={(e) => setCarrierFilter(e.target.value)}
          style={{
            height: 38,
            padding: '8px 12px',
            borderRadius: 6,
            border: '1px solid var(--color-border)',
            background: 'var(--color-card)',
            color: 'var(--color-foreground)',
            fontSize: 13,
            cursor: 'pointer',
          }}
        >
          <option value="ALL">All Secured Carriers</option>
          <option value="Sequel Logistics">Sequel Logistics</option>
          <option value="BVC Logistics">BVC Logistics</option>
          <option value="Brinks India">Brinks India</option>
          <option value="Malca-Amit">Malca-Amit</option>
          <option value="Ferrari Logistics">Ferrari Logistics</option>
          <option value="Private Armored Vehicle">Private Armored Vehicle</option>
        </select>

        <select
          data-testid="cargo-status-filter"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{
            height: 38,
            padding: '8px 12px',
            borderRadius: 6,
            border: '1px solid var(--color-border)',
            background: 'var(--color-card)',
            color: 'var(--color-foreground)',
            fontSize: 13,
            cursor: 'pointer',
          }}
        >
          <option value="ALL">All Status</option>
          <option value="BOOKED">Booked</option>
          <option value="READY_FOR_DISPATCH">Ready for Dispatch</option>
          <option value="DISPATCHED">Dispatched</option>
          <option value="IN_TRANSIT">In Transit</option>
          <option value="OUT_FOR_DELIVERY">Out for Delivery</option>
          <option value="PARTIALLY_DELIVERED">Partially Delivered</option>
          <option value="DELIVERED">Delivered</option>
          <option value="COMPLETED">Completed</option>
          <option value="DELAYED">Delayed</option>
          <option value="SEAL_BREACHED">Seal Breached</option>
        </select>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer', userSelect: 'none', padding: '0 8px' }}>
          <input
            data-testid="cargo-delayed-only-filter"
            type="checkbox"
            checked={delayedOnly}
            onChange={(e) => setDelayedOnly(e.target.checked)}
          />
          <span style={{ color: delayedOnly ? 'hsl(var(--destructive, 0 84% 60%))' : 'var(--color-muted-foreground)', fontWeight: delayedOnly ? 600 : 400 }}>
            Delayed Only
          </span>
        </label>

        {(search || sourceTypeFilter !== 'ALL' || carrierFilter !== 'ALL' || statusFilter !== 'ALL' || delayedOnly) && (
          <button
            onClick={() => {
              setSearch('')
              setSourceTypeFilter('ALL')
              setCarrierFilter('ALL')
              setStatusFilter('ALL')
              setDelayedOnly(false)
            }}
            className="btn btn-secondary btn-sm"
            style={{ height: 38, whiteSpace: 'nowrap' }}
          >
            Reset
          </button>
        )}
      </div>

      {/* Cargo Consignments Table */}
      <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
              <th style={{ padding: '12px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Consignment & AWB</th>
              <th style={{ padding: '12px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Source Reference</th>
              <th style={{ padding: '12px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Carrier & Mode</th>
              <th style={{ padding: '12px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Route (Origin ➔ Dest)</th>
              <th style={{ padding: '12px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Declared & Insured</th>
              <th style={{ padding: '12px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Security & Seals</th>
              <th style={{ padding: '12px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Status</th>
              <th style={{ padding: '12px 14px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ padding: 40, textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 13 }}>
                  No cargo consignments match your search.
                </td>
              </tr>
            ) : (
              filtered.map((c) => {
                const isDelayed =
                  c.status === 'DELAYED' ||
                  (!['DELIVERED', 'COMPLETED', 'CANCELLED'].includes(c.status) &&
                    Boolean(c.expectedDeliveryDate && new Date(c.expectedDeliveryDate) < now))

                return (
                  <tr
                    key={c.id}
                    data-testid={`cargo-row-${c.id}`}
                    onClick={() => onViewCargo(c.id)}
                    style={{ borderBottom: '1px solid var(--color-border)', transition: 'background 0.15s', cursor: 'pointer' }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = 'hsl(var(--muted) / 0.5)')}
                    onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                  >
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ fontWeight: 700, fontSize: 13, color: 'hsl(var(--primary))' }}>{c.consignmentNumber}</div>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontFamily: 'monospace', marginTop: 2 }}>
                        AWB: {c.awbTrackingNumber}
                      </div>
                    </td>

                    <td style={{ padding: '12px 14px', fontSize: 12 }}>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '2px 8px',
                          borderRadius: 10,
                          fontSize: 10.5,
                          fontWeight: 700,
                          marginBottom: 4,
                          background:
                            c.sourceType === 'CUSTOMER_DELIVERY'
                              ? 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)'
                              : 'color-mix(in srgb, hsl(217, 65%, 50%) 12%, transparent)',
                          color:
                            c.sourceType === 'CUSTOMER_DELIVERY'
                              ? 'hsl(var(--primary))'
                              : 'hsl(217, 65%, 50%)',
                        }}
                      >
                        {c.sourceType === 'CUSTOMER_DELIVERY' ? 'Customer Delivery' : 'Inter-Branch Transfer'}
                      </span>
                      <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>
                        {c.sourceType === 'CUSTOMER_DELIVERY'
                          ? c.deliveryNote?.deliveryNumber || 'Delivery Note'
                          : c.transitDispatch?.dispatchNumber || 'Transit Dispatch'}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 1 }}>
                        {c.sourceType === 'CUSTOMER_DELIVERY'
                          ? c.deliveryNote?.customerName || c.recipientName
                          : c.destination}
                      </div>
                    </td>

                    <td style={{ padding: '12px 14px', fontSize: 12 }}>
                      <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{c.carrierName}</div>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                        {c.transportMode ? c.transportMode.replace(/_/g, ' ') : 'Secured Courier'}
                      </div>
                    </td>

                    <td style={{ padding: '12px 14px', fontSize: 12 }}>
                      <div style={{ color: 'var(--color-foreground)', fontWeight: 500 }}>{c.origin}</div>
                      <div style={{ color: 'var(--color-muted-foreground)', marginTop: 2 }}>➔ {c.destination}</div>
                    </td>

                    <td style={{ padding: '12px 14px', fontSize: 13 }}>
                      <div style={{ fontWeight: 700, color: 'var(--color-foreground)' }}>{fmtINR(c.declaredValue)}</div>
                      <div style={{ fontSize: 11, color: 'hsl(var(--success, 142 70% 45%))', fontWeight: 500, marginTop: 2 }}>
                        Cover: {c.insurancePolicyRef}
                      </div>
                      {c.insuranceExceptionRecorded && (
                        <div style={{ fontSize: 10, color: 'hsl(38, 92%, 50%)', fontWeight: 600, marginTop: 1 }}>
                          ⚠️ Exception: Under-insured
                        </div>
                      )}
                    </td>

                    <td style={{ padding: '12px 14px', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontFamily: 'monospace', color: 'var(--color-foreground)', fontSize: 12 }}>
                        <Lock size={12} style={{ color: 'hsl(var(--primary))' }} />
                        <span>{c.securityBagSeal}</span>
                      </div>
                      <div style={{ fontSize: 11, marginTop: 2 }}>
                        {c.packageCount || 1} pkg{(c.packageCount || 1) > 1 ? 's' : ''} {c.securityBagNumber ? `• ${c.securityBagNumber}` : ''}
                      </div>
                    </td>

                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'flex-start' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '3px 8px',
                            borderRadius: 12,
                            fontSize: 11,
                            fontWeight: 600,
                            background:
                              c.status === 'COMPLETED'
                                ? 'color-mix(in srgb, hsl(262, 60%, 55%) 15%, transparent)'
                                : c.status === 'DELIVERED' || c.status === 'RECEIVED'
                                ? 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 15%, transparent)'
                                : c.status === 'OUT_FOR_DELIVERY'
                                ? 'color-mix(in srgb, hsl(45, 93%, 47%) 15%, transparent)'
                                : c.status === 'DISPATCHED' || c.status === 'IN_TRANSIT'
                                ? 'color-mix(in srgb, hsl(217, 65%, 50%) 15%, transparent)'
                                : c.status === 'SEAL_BREACHED' || c.status === 'DAMAGED'
                                ? 'color-mix(in srgb, hsl(var(--destructive, 0 84% 60%)) 15%, transparent)'
                                : 'hsl(var(--muted))',
                            color:
                              c.status === 'COMPLETED'
                                ? 'hsl(262, 60%, 55%)'
                                : c.status === 'DELIVERED' || c.status === 'RECEIVED'
                                ? 'hsl(var(--success, 142 70% 45%))'
                                : c.status === 'OUT_FOR_DELIVERY'
                                ? 'hsl(45, 93%, 47%)'
                                : c.status === 'DISPATCHED' || c.status === 'IN_TRANSIT'
                                ? 'hsl(217, 65%, 50%)'
                                : c.status === 'SEAL_BREACHED' || c.status === 'DAMAGED'
                                ? 'hsl(var(--destructive, 0 84% 60%))'
                                : 'var(--color-muted-foreground)',
                          }}
                        >
                          {c.status === 'COMPLETED' ? (
                            <CheckCircle2 size={11} />
                          ) : c.status === 'DELIVERED' || c.status === 'RECEIVED' ? (
                            <PackageCheck size={11} />
                          ) : (
                            <Shield size={11} />
                          )}
                          {c.status.replace(/_/g, ' ')}
                        </span>

                        {isDelayed && (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 3,
                              fontSize: 10,
                              fontWeight: 700,
                              color: 'hsl(var(--destructive, 0 84% 60%))',
                            }}
                          >
                            <AlertCircle size={10} /> Delayed
                          </span>
                        )}
                      </div>
                    </td>

                    <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                        <button
                          data-testid={`cargo-view-btn-${c.id}`}
                          onClick={(e) => {
                            e.stopPropagation()
                            onViewCargo(c.id)
                          }}
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '4px 8px', height: 28, fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                          title="View Details & Tracking Audit"
                        >
                          <Eye size={12} /> View
                        </button>

                        {!['DELIVERED', 'RECEIVED', 'COMPLETED', 'CANCELLED', 'SEAL_BREACHED'].includes(c.status) && (
                          <button
                            onClick={(e) => handleQuickAdvance(c, e)}
                            className="btn btn-primary btn-sm"
                            style={{ padding: '4px 8px', height: 28, fontSize: 11 }}
                            disabled={updateCargoStatusMutation.isPending}
                          >
                            {c.status === 'BOOKED' || c.status === 'READY_FOR_DISPATCH'
                              ? 'Dispatch'
                              : c.status === 'DISPATCHED'
                              ? 'Transit'
                              : c.status === 'IN_TRANSIT'
                              ? 'Out for Delivery'
                              : 'Deliver'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// MODAL: PRINTABLE GATE PASS SLIP
// ═══════════════════════════════════════════════════════════════════════════════

function GatePassModal({
  data,
  onClose,
}: {
  data: DeliveryNote | TransitDispatch
  onClose: () => void
}) {
  const isDelivery = 'deliveryNumber' in data
  const docNumber = isDelivery ? (data as DeliveryNote).deliveryNumber : (data as TransitDispatch).dispatchNumber

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 110, padding: 16 }}>
      <div style={{ background: '#fff', color: '#111', borderRadius: 8, width: '100%', maxWidth: 560, overflow: 'hidden', boxShadow: '0 25px 50px rgba(0,0,0,0.3)', padding: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid #111', paddingBottom: 12 }}>
          <div>
            <div style={{ fontSize: 18, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em' }}>JEWELOS ERP</div>
            <div style={{ fontSize: 12, color: '#555', marginTop: 2 }}>SECURITY GATE PASS & OUTWARD DISPATCH SLIP</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 14, fontWeight: 700 }}>{docNumber}</div>
            <div style={{ fontSize: 11, color: '#555', marginTop: 2 }}>
              Date: {new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
            </div>
          </div>
        </div>

        <div style={{ margin: '16px 0', display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
          {isDelivery ? (() => {
            const dn = data as DeliveryNote
            const gp = dn.gatePasses?.[0]
            const totalGross = (dn.items || []).reduce((acc, i) => acc + Number(i.grossWeight || 0), 0)
            const totalQty = (dn.items || []).reduce((acc, i) => acc + Number(i.quantity || 0), 0)
            return (
              <>
                {gp && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #eee', paddingBottom: 6 }}>
                    <span style={{ color: '#666' }}>Gate Pass No:</span>
                    <span style={{ fontWeight: 700, fontFamily: 'monospace' }}>{gp.gatePassNumber} ({gp.status})</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #eee', paddingBottom: 6 }}>
                  <span style={{ color: '#666' }}>Customer Name:</span>
                  <span style={{ fontWeight: 600 }}>
                    {dn.customer ? `${dn.customer.firstName} ${dn.customer.lastName}` : dn.receivedByCustomerName || 'Customer'}
                  </span>
                </div>
                {dn.salesOrder && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #eee', paddingBottom: 6 }}>
                    <span style={{ color: '#666' }}>Customer Order Ref:</span>
                    <span style={{ fontWeight: 600 }}>{dn.salesOrder.orderNumber}</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #eee', paddingBottom: 6 }}>
                  <span style={{ color: '#666' }}>Sales Invoice Ref:</span>
                  <span style={{ fontWeight: 600 }}>{dn.salesInvoice?.invoiceNumber || 'Order Delivery'}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #eee', paddingBottom: 6 }}>
                  <span style={{ color: '#666' }}>Recipient & Relation:</span>
                  <span style={{ fontWeight: 600 }}>
                    {dn.receivedByCustomerName || 'Customer'} {dn.recipientRelationship ? `(${dn.recipientRelationship})` : ''}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #eee', paddingBottom: 6 }}>
                  <span style={{ color: '#666' }}>Handover Officer:</span>
                  <span style={{ fontWeight: 600 }}>{dn.deliveredBy || 'Showroom Associate'}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #eee', paddingBottom: 6 }}>
                  <span style={{ color: '#666' }}>Identity Proof Ref:</span>
                  <span style={{ fontWeight: 600 }}>{dn.identityProofRef || dn.recipientIdProofNumber || 'Verified'}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #eee', paddingBottom: 6 }}>
                  <span style={{ color: '#666' }}>Security Seal & Packaging:</span>
                  <span style={{ fontWeight: 700, fontFamily: 'monospace' }}>
                    {dn.securitySealNo || gp?.sealNumber || 'Standard'} · {(dn.packagingType || 'VELVET_BOX').replace(/_/g, ' ')}
                  </span>
                </div>
                {(dn.items?.length ?? 0) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #eee', paddingBottom: 6 }}>
                    <span style={{ color: '#666' }}>Articles & Gross Weight:</span>
                    <span style={{ fontWeight: 600 }}>
                      {totalQty} unit(s) ({dn.items?.length} line) | {totalGross.toFixed(3)} g Gross
                    </span>
                  </div>
                )}
              </>
            )
          })() : (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #eee', paddingBottom: 6 }}>
                <span style={{ color: '#666' }}>Transfer Reference:</span>
                <span style={{ fontWeight: 600 }}>{(data as TransitDispatch).transferNumber}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #eee', paddingBottom: 6 }}>
                <span style={{ color: '#666' }}>Route:</span>
                <span style={{ fontWeight: 600 }}>{(data as TransitDispatch).sourceBranch} ➔ {(data as TransitDispatch).destinationBranch}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #eee', paddingBottom: 6 }}>
                <span style={{ color: '#666' }}>Security Seal No:</span>
                <span style={{ fontWeight: 700, fontFamily: 'monospace' }}>{(data as TransitDispatch).securitySealNo}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #eee', paddingBottom: 6 }}>
                <span style={{ color: '#666' }}>Custodian / Escort:</span>
                <span style={{ fontWeight: 600 }}>{(data as TransitDispatch).custodianName}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #eee', paddingBottom: 6 }}>
                <span style={{ color: '#666' }}>Articles & Weight:</span>
                <span style={{ fontWeight: 600 }}>{(data as TransitDispatch).itemCount} articles | {(data as TransitDispatch).grossWeightGrams}g Gross</span>
              </div>
            </>
          )}
        </div>

        <div style={{ marginTop: 24, paddingTop: 16, borderTop: '1px dashed #aaa', display: 'flex', justifyContent: 'space-between', fontSize: 11, textAlign: 'center' }}>
          <div>
            <div style={{ height: 36 }}></div>
            <div style={{ borderTop: '1px solid #333', paddingTop: 4, width: 130 }}>Vault Custodian</div>
          </div>
          <div>
            <div style={{ height: 36 }}></div>
            <div style={{ borderTop: '1px solid #333', paddingTop: 4, width: 130 }}>Security Officer</div>
          </div>
          <div>
            <div style={{ height: 36 }}></div>
            <div style={{ borderTop: '1px solid #333', paddingTop: 4, width: 130 }}>Receiver Signature</div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 24 }}>
          <button onClick={onClose} className="btn btn-secondary btn-sm" style={{ height: 34 }}>
            Close
          </button>
          <button
            onClick={() => window.print()}
            className="btn btn-primary btn-sm"
            style={{ height: 34, display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <Printer size={13} /> Print Slip
          </button>
        </div>
      </div>
    </div>
  )
}
