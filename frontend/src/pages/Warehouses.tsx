import { useState, useMemo, useEffect } from 'react'
import { useBranchContext } from '@/store/BranchContext'
import { useSearchParams, useNavigate } from 'react-router-dom'
import {
  Warehouse as WarehouseIcon,
  Boxes,
  Plus,
  Search,
  Building2,
  MapPin,
  CheckCircle2,
  XCircle,
  Edit2,
  Eye,
} from 'lucide-react'
import {
  useWarehouses,
  useCreateWarehouse,
  useUpdateWarehouse,
  type Warehouse,
} from '@/api/warehouseApi'

// â”€â”€â”€ Default Sample Data (Fallback when DB is empty/initial setup) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const SEED_WAREHOUSES: Warehouse[] = [
  {
    id: 'wh-main-vault',
    code: 'WH-01',
    name: 'Main Vault & Safe Room',
    description: 'High-security reinforced steel safe room for high-value gold bullion, certified diamonds, and heritage jewellery.',
    address: '101 Zaveri Bazaar, Fort',
    city: 'Mumbai',
    state: 'Maharashtra',
    status: 'ACTIVE',
    companyId: 'comp-1',
    branch: { id: 'branch-main', name: 'Main Showroom' },
    locations: [
      { id: 'loc-01', warehouseId: 'wh-main-vault', zone: 'VAULT-ALPHA', rack: 'RACK-1', bin: 'BIN-101', barcode: 'BIN-WH01-101', description: '24K Raw Gold Bullion Bars', status: 'ACTIVE' },
      { id: 'loc-02', warehouseId: 'wh-main-vault', zone: 'VAULT-ALPHA', rack: 'RACK-1', bin: 'BIN-102', barcode: 'BIN-WH01-102', description: '22K Ready Jewellery Sets', status: 'ACTIVE' },
      { id: 'loc-03', warehouseId: 'wh-main-vault', zone: 'VAULT-BETA', rack: 'RACK-2', bin: 'BIN-201', barcode: 'BIN-WH01-201', description: 'GIA / IGI Certified Diamonds', status: 'ACTIVE' },
      { id: 'loc-04', warehouseId: 'wh-main-vault', zone: 'VAULT-BETA', rack: 'RACK-3', bin: 'LOCKER-08', barcode: 'BIN-WH01-L08', description: 'High-End Solitaire Rings', status: 'ACTIVE' },
    ],
    _count: { inventoryItems: 142, stockBalances: 18 },
  },
  {
    id: 'wh-showroom-floor',
    code: 'WH-02',
    name: 'Showroom Floor & Display Counters',
    description: 'Ground floor retail showcase counters, glass towers, and active demonstration trays.',
    address: '101 Zaveri Bazaar, Ground Floor',
    city: 'Mumbai',
    state: 'Maharashtra',
    status: 'ACTIVE',
    companyId: 'comp-1',
    branch: { id: 'branch-main', name: 'Main Showroom' },
    locations: [
      { id: 'loc-05', warehouseId: 'wh-showroom-floor', zone: 'COUNTER-A', rack: 'TOWER-1', bin: 'TRAY-01', barcode: 'BIN-WH02-T01', description: 'Bridal Choker Necklaces', status: 'ACTIVE' },
      { id: 'loc-06', warehouseId: 'wh-showroom-floor', zone: 'COUNTER-A', rack: 'TOWER-2', bin: 'TRAY-02', barcode: 'BIN-WH02-T02', description: 'Gold Bangles & Kadas', status: 'ACTIVE' },
      { id: 'loc-07', warehouseId: 'wh-showroom-floor', zone: 'COUNTER-B', rack: 'CASE-1', bin: 'DRAWER-03', barcode: 'BIN-WH02-D03', description: 'Daily Wear Lightweight Rings', status: 'ACTIVE' },
    ],
    _count: { inventoryItems: 86, stockBalances: 12 },
  },
  {
    id: 'wh-karigar-workshop',
    code: 'WH-03',
    name: 'Karigar Workshop & Artisan Holding',
    description: 'Artisan workshop secure locker for job card raw materials, unmounted casted mounts, and finishing trays.',
    address: 'Artisan Compound, 3rd Floor',
    city: 'Mumbai',
    state: 'Maharashtra',
    status: 'ACTIVE',
    companyId: 'comp-1',
    branch: { id: 'branch-main', name: 'Main Showroom' },
    locations: [
      { id: 'loc-08', warehouseId: 'wh-karigar-workshop', zone: 'STUDIO-1', rack: 'BENCH-A', bin: 'BOX-A1', barcode: 'BIN-WH03-B01', description: 'Assigned Job Card Castings', status: 'ACTIVE' },
      { id: 'loc-09', warehouseId: 'wh-karigar-workshop', zone: 'STUDIO-1', rack: 'BENCH-B', bin: 'BOX-B2', barcode: 'BIN-WH03-B02', description: 'Polishing & Meenakari Trays', status: 'ACTIVE' },
    ],
    _count: { inventoryItems: 34, stockBalances: 8 },
  },
  {
    id: 'wh-transit-hub',
    code: 'WH-04',
    name: 'Inter-Branch Transit Hub',
    description: 'Armored transit staging and secure packaging holding for multi-branch stock transfers.',
    address: 'Logistics Bay, Rear Entrance',
    city: 'Mumbai',
    state: 'Maharashtra',
    status: 'ACTIVE',
    companyId: 'comp-1',
    branch: { id: 'branch-main', name: 'Main Showroom' },
    locations: [
      { id: 'loc-10', warehouseId: 'wh-transit-hub', zone: 'DISPATCH', rack: 'BAY-1', bin: 'CRATE-01', barcode: 'BIN-WH04-C01', description: 'Sealed Tamper-Evident Transfer Boxes', status: 'ACTIVE' },
    ],
    _count: { inventoryItems: 12, stockBalances: 4 },
  },
]

export function Warehouses() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  // Tab & Route Redirections: Redirect legacy or duplicate parameters to canonical modules
  const tabParam = searchParams.get('tab')

  useEffect(() => {
    if (tabParam === 'audit' || tabParam === 'reconciliation') {
      navigate('/inventory/reconciliation', { replace: true })
      return
    }
    if (tabParam === 'bins' || tabParam === 'locations') {
      const whId = searchParams.get('warehouseId')
      navigate(whId ? `/inventory/locations?warehouseId=${encodeURIComponent(whId)}` : '/inventory/locations', { replace: true })
      return
    }
  }, [tabParam, searchParams, navigate])

  // API Queries
  const { data: dbWarehouses, refetch: refetchWarehouses } = useWarehouses()

  // Combine DB data with seed fallback if DB is empty
  const warehouses: Warehouse[] = useMemo(() => {
    if (dbWarehouses && Array.isArray(dbWarehouses) && dbWarehouses.length > 0) {
      return dbWarehouses
    }
    return SEED_WAREHOUSES
  }, [dbWarehouses])

  // Modals state
  const [isWarehouseModalOpen, setIsWarehouseModalOpen] = useState(false)
  const [editingWarehouse, setEditingWarehouse] = useState<Warehouse | null>(null)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Page Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <WarehouseIcon size={24} style={{ color: 'hsl(var(--primary))' }} />
            <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>Stores & Warehouses</h1>
          </div>
          <p style={{ fontSize: 13, color: 'var(--color-muted-foreground)', margin: '4px 0 0' }}>
            Manage central stores, showroom vaults, and branch warehouse masters.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            data-testid="add-warehouse-btn"
            onClick={() => {
              setEditingWarehouse(null)
              setIsWarehouseModalOpen(true)
            }}
            className="btn btn-primary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, padding: '0 16px' }}
          >
            <Plus size={15} /> New Warehouse
          </button>
        </div>
      </div>

      {/* Warehouse Master View (Stores & Warehouses canonical management) */}
      <WarehouseMasterView
        warehouses={warehouses}
        onEdit={(wh) => {
          setEditingWarehouse(wh)
          setIsWarehouseModalOpen(true)
        }}
      />

      {/* Modal: New / Edit Warehouse */}
      {isWarehouseModalOpen && (
        <WarehouseFormModal
          isOpen={isWarehouseModalOpen}
          initialData={editingWarehouse}
          onClose={() => setIsWarehouseModalOpen(false)}
          onSuccess={() => {
            setIsWarehouseModalOpen(false)
            refetchWarehouses()
          }}
        />
      )}
    </div>
  )
}

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// WAREHOUSE MASTER VIEW
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

function WarehouseMasterView({
  warehouses,
  onEdit,
}: {
  warehouses: Warehouse[]
  onEdit: (wh: Warehouse) => void
}) {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL')

  const filtered = useMemo(() => {
    return warehouses.filter((wh) => {
      const matchesStatus = statusFilter === 'ALL' || wh.status === statusFilter
      const q = search.toLowerCase().trim()
      const matchesSearch =
        !q ||
        wh.name.toLowerCase().includes(q) ||
        (wh.code && wh.code.toLowerCase().includes(q)) ||
        (wh.city && wh.city.toLowerCase().includes(q)) ||
        (wh.branch?.name && wh.branch.name.toLowerCase().includes(q)) ||
        (wh.description && wh.description.toLowerCase().includes(q))
      return matchesStatus && matchesSearch
    })
  }, [warehouses, search, statusFilter])

  // Summary Metrics
  const totalWarehouses = warehouses.length
  const activeWarehouses = warehouses.filter((w) => w.status === 'ACTIVE').length
  const coveredBranchesCount = useMemo(() => {
    const branchIds = warehouses.map((w) => w.branch?.id || w.branchId).filter(Boolean)
    return new Set(branchIds).size || 1
  }, [warehouses])
  const totalItems = warehouses.reduce((acc, w) => acc + (w._count?.inventoryItems || 0), 0)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* KPI Cards Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 18px', borderTop: '3px solid hsl(var(--primary))' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Total Stores / Vaults</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--color-foreground)', marginTop: 4 }}>{totalWarehouses}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>{activeWarehouses} active locations</div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 18px', borderTop: '3px solid hsl(var(--success, 142 70% 45%))' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Active Facilities</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: 'hsl(var(--success, 142 70% 45%))', marginTop: 4 }}>{activeWarehouses}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Ready for intake & issue</div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '14px 18px', borderTop: '3px solid hsl(217, 65%, 50%)' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Branches Covered</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: 'hsl(217, 65%, 50%)', marginTop: 4 }}>{coveredBranchesCount}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Mapped across retail & workshops</div>
        </div>

        <div
          onClick={() => navigate('/inventory/stock')}
          style={{
            background: 'var(--color-card)',
            border: '1px solid var(--color-border)',
            borderRadius: 8,
            padding: '14px 18px',
            borderTop: '3px solid hsl(262, 50%, 52%)',
            cursor: 'pointer',
            transition: 'transform 0.1s, box-shadow 0.1s',
          }}
          title="Click to view full inventory catalogue"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Items in Stock</span>
            <Eye size={13} style={{ color: 'var(--color-muted-foreground)' }} />
          </div>
          <div style={{ fontSize: 22, fontWeight: 800, color: 'hsl(262, 50%, 52%)', marginTop: 4 }}>{totalItems}</div>
          <div style={{ fontSize: 11, color: 'hsl(var(--primary))', marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
            <span>View in Central Inventory â†’</span>
          </div>
        </div>
      </div>

      {/* Single-row Toolbar (using .supplier-filter-row to ensure zero stacking) */}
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
            data-testid="warehouse-search-input"
            type="text"
            placeholder="Search by warehouse name, code, branch, city, address..."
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
          data-testid="warehouse-status-filter"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as any)}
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
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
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

      {/* Table of Warehouses */}
      <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Store / Vault</th>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Branch</th>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Location & City</th>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Status</th>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', textAlign: 'center' }}>Bins</th>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', textAlign: 'right' }}>Stock Qty</th>
              <th style={{ padding: '12px 16px', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: 40, textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 13 }}>
                  No warehouses match your criteria.
                </td>
              </tr>
            ) : (
              filtered.map((wh) => (
                <tr
                  key={wh.id}
                  data-testid={`warehouse-row-${wh.id}`}
                  style={{ borderBottom: '1px solid var(--color-border)', transition: 'background 0.15s' }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'hsl(var(--muted) / 0.5)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                >
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{ width: 34, height: 34, borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'hsl(var(--primary))' }}>
                        <WarehouseIcon size={16} />
                      </div>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--color-foreground)' }}>{wh.name}</div>
                        {wh.description && (
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', maxWidth: 280, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {wh.description}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>

                  <td style={{ padding: '12px 16px', fontSize: 13 }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--color-foreground)' }}>
                      <Building2 size={13} style={{ color: 'var(--color-muted-foreground)' }} />
                      <span>{wh.branch?.name || 'Company Wide'}</span>
                    </div>
                  </td>

                  <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <MapPin size={13} />
                      <span>{wh.city ? `${wh.city}, ${wh.state || 'India'}` : 'Headquarters'}</span>
                    </div>
                    {wh.address && <div style={{ fontSize: 11, marginTop: 2 }}>{wh.address}</div>}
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
                        background: wh.status === 'ACTIVE' ? 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 15%, transparent)' : 'hsl(var(--muted))',
                        color: wh.status === 'ACTIVE' ? 'hsl(var(--success, 142 70% 45%))' : 'var(--color-muted-foreground)',
                      }}
                    >
                      {wh.status === 'ACTIVE' ? <CheckCircle2 size={11} /> : <XCircle size={11} />}
                      {wh.status}
                    </span>
                  </td>

                  <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                    <button
                      onClick={() => navigate(`/inventory/locations?warehouseId=${encodeURIComponent(wh.id)}`)}
                      style={{
                        padding: '3px 10px',
                        borderRadius: 12,
                        background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)',
                        color: 'hsl(var(--primary))',
                        border: 'none',
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                      title="Click to view vault bins in Inventory"
                    >
                      {wh.locations?.length || 0} bins
                    </button>
                  </td>

                  <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                    <button
                      onClick={() => navigate(`/inventory/stock?warehouseId=${encodeURIComponent(wh.id)}`)}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--color-foreground)',
                        fontWeight: 600,
                        fontSize: 13,
                        cursor: 'pointer',
                        textDecoration: 'underline',
                        textDecorationColor: 'var(--color-border)',
                      }}
                      title="Click to view stock in Inventory"
                    >
                      {wh._count?.inventoryItems || 0}
                    </button>
                  </td>

                  <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', gap: 6 }}>
                      <button
                        data-testid={`edit-wh-${wh.id}`}
                        onClick={() => onEdit(wh)}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '4px 8px', height: 28, fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        title="Edit Warehouse"
                      >
                        <Edit2 size={12} /> Edit
                      </button>
                      <button
                        onClick={() => navigate(`/inventory/locations?warehouseId=${encodeURIComponent(wh.id)}`)}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '4px 8px', height: 28, fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        title="View Storage Locations in Inventory"
                      >
                        <Boxes size={12} /> Bins
                      </button>
                      <button
                        onClick={() => navigate(`/inventory/stock?warehouseId=${encodeURIComponent(wh.id)}`)}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '4px 8px', height: 28, fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        title="View Stock in Inventory"
                      >
                        <Eye size={12} /> Stock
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

// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// MODAL: WAREHOUSE FORM (NEW / EDIT)
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
// â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

function WarehouseFormModal({
  isOpen,
  initialData,
  onClose,
  onSuccess,
}: {
  isOpen: boolean
  initialData: Warehouse | null
  onClose: () => void
  onSuccess: () => void
}) {
  const { activeBranchId, activeBranch } = useBranchContext()
  const [name, setName] = useState(initialData?.name || '')
  const [address, setAddress] = useState(initialData?.address || '')
  const [description, setDescription] = useState(initialData?.description || '')
  const [error, setError] = useState<string | null>(null)

  const createMutation = useCreateWarehouse()
  const updateMutation = useUpdateWarehouse()

  const isSaving = createMutation.isPending || updateMutation.isPending

  // Derive effectiveBranchId: when editing an existing warehouse, keep its assigned branch;
  // when creating a new warehouse, strictly inherit the globally selected active branch.
  const effectiveBranchId = initialData?.branchId || initialData?.branch?.id || activeBranchId || null
  const displayBranchName = initialData?.branch?.name || activeBranch?.name || null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError('Warehouse name is required.')
      return
    }

    if (!effectiveBranchId) {
      setError('A branch must be selected to create a warehouse. Please select an active branch from the top bar.')
      return
    }

    try {
      if (initialData?.id) {
        await updateMutation.mutateAsync({
          id: initialData.id,
          data: {
            name: name.trim(),
            branchId: effectiveBranchId,
            address: address.trim() || null,
            description: description.trim() || null,
            status: initialData.status || 'ACTIVE',
          },
        })
      } else {
        await createMutation.mutateAsync({
          name: name.trim(),
          branchId: effectiveBranchId,
          address: address.trim() || null,
          description: description.trim() || null,
          status: 'ACTIVE',
        })
      }
      onSuccess()
    } catch (err: any) {
      setError(err?.message || 'Failed to save warehouse.')
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.6)',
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
          borderRadius: 10,
          width: '100%',
          maxWidth: 520,
          overflow: 'hidden',
          boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
        }}
      >
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--color-border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
            {initialData ? 'Edit Store / Warehouse' : 'New Store / Warehouse'}
          </h3>
          <button
            onClick={onClose}
            aria-label="Close"
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--color-muted-foreground)',
              cursor: 'pointer',
              fontSize: 18,
            }}
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {error && (
            <div
              data-testid="modal-warehouse-error"
              style={{
                padding: '8px 12px',
                borderRadius: 6,
                background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)',
                color: 'hsl(var(--destructive))',
                fontSize: 12,
              }}
            >
              {error}
            </div>
          )}

          {/* Branch info banner — inherited from global branch selector */}
          <div
            data-testid="modal-inherited-branch"
            style={{
              padding: '10px 14px',
              borderRadius: 6,
              background: effectiveBranchId
                ? 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)'
                : 'color-mix(in srgb, hsl(var(--destructive)) 12%, transparent)',
              border: effectiveBranchId
                ? '1px solid color-mix(in srgb, hsl(var(--primary)) 25%, transparent)'
                : '1px solid color-mix(in srgb, hsl(var(--destructive)) 25%, transparent)',
              fontSize: 13,
              color: 'var(--color-foreground)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <span style={{ color: 'var(--color-muted-foreground)', marginRight: 6 }}>Branch:</span>
              <strong data-testid="modal-branch-name">
                {displayBranchName || 'No branch selected'}
              </strong>
            </div>
            <span
              style={{
                fontSize: 11,
                padding: '2px 8px',
                borderRadius: 4,
                background: effectiveBranchId
                  ? 'color-mix(in srgb, hsl(var(--primary)) 20%, transparent)'
                  : 'color-mix(in srgb, hsl(var(--destructive)) 20%, transparent)',
                color: effectiveBranchId ? 'hsl(var(--primary))' : 'hsl(var(--destructive))',
                fontWeight: 600,
              }}
            >
              Inherited
            </span>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Warehouse / Store Name <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
            </label>
            <input
              data-testid="modal-warehouse-name"
              type="text"
              required
              placeholder="e.g. Main Vault, Showroom Floor, Karigar Safe..."
              value={name}
              onChange={(e) => setName(e.target.value)}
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
              Address / Specific Floor
            </label>
            <input
              data-testid="modal-warehouse-address"
              type="text"
              placeholder="e.g. 1st Floor, High-Security Room 102"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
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
              Description / Notes
            </label>
            <textarea
              data-testid="modal-warehouse-description"
              rows={2}
              placeholder="Enter notes about security clearance, items stored, or keys holder..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
                fontSize: 13,
                boxSizing: 'border-box',
                fontFamily: 'inherit',
              }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary btn-sm"
              style={{ height: 38, padding: '0 16px' }}
            >
              Cancel
            </button>
            <button
              data-testid="modal-save-warehouse-btn"
              type="submit"
              disabled={isSaving}
              className="btn btn-primary btn-sm"
              style={{ height: 38, padding: '0 20px' }}
            >
              {isSaving ? 'Saving...' : initialData ? 'Update Warehouse' : 'Create Warehouse'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
