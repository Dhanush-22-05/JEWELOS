import { useState, useMemo, useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Search, Plus, Eye, Edit2, FileText, ShoppingBag, Filter, Trash2, X, RotateCcw, QrCode } from 'lucide-react'
import { useCustomers, useCustomer, useCreateCustomer, useUpdateCustomer, useDeleteCustomer, formatCustomerName } from '@/api/customerApi'
import type { Customer } from '@/api/customerApi'
import { CustomerForm } from '@/components/CustomerForm'
import { useHasPermission } from '@/store/AuthContext'
import { useAuth } from '@/store/AuthContext'
import { DataTable } from '@/components/ui/DataTable'
import type { ColumnDef } from '@tanstack/react-table'
import { LoadingState } from '@/components/ui/states/LoadingState'
import { EmptyState } from '@/components/ui/states/EmptyState'
import { ErrorState } from '@/components/ui/states/ErrorState'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { toast } from 'sonner'
import { normalizeIndianState } from '@/utils/postalLookup'
import { exportCustomersToCSV } from '@/utils/csvExport'
import { CustomerLedgerModal } from '@/components/CustomerLedgerModal'
import { CustomerFeedbackLinkModal } from '@/components/CustomerFeedbackLinkModal'

const TH: React.CSSProperties = {
  textAlign: 'left', padding: '10px 14px',
  fontSize: 11.5, fontWeight: 600, textTransform: 'uppercase',
  letterSpacing: '0.04em', color: 'var(--color-muted-foreground)',
  background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)',
  whiteSpace: 'nowrap',
}

const TD: React.CSSProperties = {
  padding: '10px 14px', fontSize: 13,
  color: 'var(--color-foreground)', borderBottom: '1px solid var(--color-border)',
  verticalAlign: 'middle', whiteSpace: 'nowrap',
}

export function Customers() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  useEffect(() => {
    if (searchParams.get('tab') === 'advances') {
      navigate('/customer-advance', { replace: true })
    }
  }, [searchParams, navigate])

  const [isFormOpen, setFormOpen] = useState(false)
  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(null)
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null)
  const [selectedLedgerCustomer, setSelectedLedgerCustomer] = useState<Customer | null>(null)
  const [feedbackCustomer, setFeedbackCustomer] = useState<Customer | null>(null)
  const [showAdvancedFilter, setShowAdvancedFilter] = useState(false)
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL')
  const [balanceFilter, setBalanceFilter] = useState<'ALL' | 'OUTSTANDING' | 'ZERO' | 'CREDIT'>('ALL')
  const [cityFilter, setCityFilter] = useState<string>('ALL')
  const [stateFilter, setStateFilter] = useState<string>('ALL')
  const [purchaseFilter, setPurchaseFilter] = useState<'ALL' | 'HAS_PURCHASED' | 'NEVER_PURCHASED' | 'LAST_30_DAYS' | 'LAST_90_DAYS' | 'THIS_YEAR'>('ALL')

  const canReadCustomers = useHasPermission('customers:read')
  const hasWritePermission = useHasPermission('WRITE')
  const hasDeletePermission = useHasPermission('DELETE')
  const canCreateCustomers = canReadCustomers && hasWritePermission
  const canManageCustomers = canReadCustomers && hasDeletePermission
  const { user } = useAuth()
  const canDelete = canManageCustomers
  const { data: customersData = [], isLoading, isError, refetch } = useCustomers()
  const createCustomer = useCreateCustomer()
  const updateCustomer = useUpdateCustomer()
  const deleteCustomer = useDeleteCustomer()
  const { data: editingCustomer, isLoading: isEditingCustomerLoading, isError: isEditingCustomerError, refetch: refetchEditingCustomer } = useCustomer(editingCustomerId ?? undefined)
  const fmt = (n: number) => '₹' + n.toLocaleString('en-IN')

  const availableCities = useMemo(() => {
    const set = new Set<string>()
    customersData.forEach(c => {
      if (c.city && c.city.trim()) set.add(c.city.trim())
    })
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [customersData])

  const availableStates = useMemo(() => {
    const set = new Set<string>()
    customersData.forEach(c => {
      // ONLY show already registered valid Indian states, NOT cities or non-state text
      const normalized = normalizeIndianState(c.state)
      if (normalized) {
        set.add(normalized)
      }
    })
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [customersData])

  const activeFilterCount = useMemo(() => {
    let count = 0
    if (statusFilter !== 'ALL') count++
    if (balanceFilter !== 'ALL') count++
    if (cityFilter !== 'ALL') count++
    if (stateFilter !== 'ALL') count++
    if (purchaseFilter !== 'ALL') count++
    return count
  }, [statusFilter, balanceFilter, cityFilter, stateFilter, purchaseFilter])

  const handleResetFilters = () => {
    setStatusFilter('ALL')
    setBalanceFilter('ALL')
    setCityFilter('ALL')
    setStateFilter('ALL')
    setPurchaseFilter('ALL')
  }

  const filteredCustomers = useMemo(() => {
    return customersData.filter((customer) => {
      // Status filter
      if (statusFilter !== 'ALL' && customer.status !== statusFilter) {
        return false
      }

      // Balance filter
      if (balanceFilter === 'OUTSTANDING' && (customer.outstanding || 0) <= 0) {
        return false
      }
      if (balanceFilter === 'ZERO' && (customer.outstanding || 0) !== 0) {
        return false
      }
      if (balanceFilter === 'CREDIT' && (customer.outstanding || 0) >= 0) {
        return false
      }

      // City filter
      if (cityFilter !== 'ALL') {
        if (!customer.city || customer.city.trim().toLowerCase() !== cityFilter.trim().toLowerCase()) {
          return false
        }
      }

      // State filter — matching canonical state names
      if (stateFilter !== 'ALL') {
        const custState = normalizeIndianState(customer.state)
        if (!custState || custState.toLowerCase() !== stateFilter.toLowerCase()) {
          return false
        }
      }

      // Purchase filter
      if (purchaseFilter !== 'ALL') {
        if (purchaseFilter === 'NEVER_PURCHASED') {
          if (customer.lastPurchase) return false
        } else {
          if (!customer.lastPurchase) return false
          const purchaseDate = new Date(customer.lastPurchase).getTime()
          if (isNaN(purchaseDate)) return false
          const now = Date.now()

          if (purchaseFilter === 'HAS_PURCHASED') {
            return true
          } else if (purchaseFilter === 'LAST_30_DAYS') {
            const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000
            if (purchaseDate < thirtyDaysAgo) return false
          } else if (purchaseFilter === 'LAST_90_DAYS') {
            const ninetyDaysAgo = now - 90 * 24 * 60 * 60 * 1000
            if (purchaseDate < ninetyDaysAgo) return false
          } else if (purchaseFilter === 'THIS_YEAR') {
            const currentYear = new Date().getFullYear()
            if (new Date(purchaseDate).getFullYear() !== currentYear) return false
          }
        }
      }

      return true
    })
  }, [customersData, statusFilter, balanceFilter, cityFilter, stateFilter, purchaseFilter])

  const columns = useMemo<ColumnDef<Customer>[]>(() => [
    { id: 'name', header: 'Name', accessorFn: row => formatCustomerName(row), cell: info => <span style={{ fontWeight: 500 }}>{info.getValue() as string}</span> },
    { accessorKey: 'mobile', header: 'Mobile' },
    { accessorKey: 'city', header: 'City', cell: info => info.getValue() ? (info.getValue() as string) : <span style={{ color: 'var(--color-muted-foreground)' }}>—</span> },
    { accessorKey: 'outstanding', header: 'Outstanding', cell: info => <span style={{ fontWeight: 600, color: (info.getValue() as number) > 0 ? 'hsl(0,65%,52%)' : 'hsl(142,52%,40%)' }}>{fmt(info.getValue() as number)}</span> },
    { 
      accessorKey: 'lastPurchase', 
      header: 'Last Purchase', 
      cell: info => {
        const val = info.getValue() as string | null | undefined
        if (!val) return <span style={{ color: 'var(--color-muted-foreground)' }}>—</span>
        try {
          const date = new Date(val)
          if (isNaN(date.getTime())) return <span style={{ color: 'var(--color-muted-foreground)' }}>—</span>
          return (
            <span style={{ color: 'var(--color-foreground)', fontWeight: 500 }}>
              {date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
            </span>
          )
        } catch {
          return <span style={{ color: 'var(--color-muted-foreground)' }}>—</span>
        }
      }
    },
    { accessorKey: 'status', header: 'Status', cell: info => {
        const status = info.getValue() as string
        return (
          <span style={{
            padding: '2px 8px', borderRadius: 4, fontSize: 10.5, fontWeight: 600,
            background: status === 'ACTIVE' ? 'hsla(142,60%,45%,0.18)' : 'hsla(220,14%,25%,0.5)',
            color: status === 'ACTIVE' ? 'hsl(142,70%,65%)' : 'hsl(215,15%,75%)',
            border: `1px solid ${status === 'ACTIVE' ? 'hsla(142,60%,45%,0.35)' : 'hsla(220,14%,30%,0.6)'}`,
          }}>
            {status}
          </span>
        )
    }},
    { id: 'actions', header: '', cell: info => {
        const c = info.row.original
        return (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
            <button onClick={() => navigate(`/customers/${c.id}`)} title="View Profile" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 4 }}><Eye size={14} /></button>
            {canCreateCustomers && <button onClick={() => { setEditingCustomerId(c.id); setFormOpen(true) }} title="Edit" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 4 }}><Edit2 size={14} /></button>}
            <button onClick={() => setSelectedLedgerCustomer(c)} title="Customer Ledger" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 4 }}><FileText size={14} /></button>
            <button onClick={() => setFeedbackCustomer(c)} title="Feedback Link & QR" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#f59e0b', padding: 4 }}><QrCode size={14} /></button>
            <div style={{ width: 1, height: 14, background: 'var(--color-border)', margin: '0 4px' }} />
            <button onClick={() => navigate(`/pos?customerId=${c.id}`)} title="New Sale" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'hsl(var(--primary))', padding: 4 }}><ShoppingBag size={14} /></button>
            {canDelete && (
              <button 
                title="Delete" 
                onClick={() => setDeleteConfirmId(c.id)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'hsl(var(--destructive))', padding: 4 }}
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
        )
    }}
  ], [navigate, canCreateCustomers, canDelete])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      
      {/* Page Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>Customer Directory</h1>
          <p style={{ fontSize: 12.5, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>Manage shop customer master records, contact details, and account balances</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            onClick={() => setShowAdvancedFilter(prev => !prev)}
            className={`btn ${activeFilterCount > 0 ? 'btn-primary' : 'btn-secondary'} btn-sm`}
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
          >
            <Filter size={14} />
            <span>Filter</span>
            {activeFilterCount > 0 && (
              <span
                style={{
                  background: 'var(--color-primary-foreground, #fff)',
                  color: 'var(--color-primary, #000)',
                  fontSize: 10,
                  fontWeight: 700,
                  borderRadius: '50%',
                  width: 17,
                  height: 17,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginLeft: 2,
                }}
              >
                {activeFilterCount}
              </span>
            )}
          </button>
          {canCreateCustomers && <button onClick={() => { setEditingCustomerId(null); setFormOpen(true) }} className="btn btn-primary btn-sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <Plus size={14} /> Add Customer
          </button>}
        </div>
      </div>

      {/* Advanced Filter Panel */}
      {showAdvancedFilter && (
        <div style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 8,
          padding: '16px 20px',
          boxShadow: '0 4px 12px rgba(0,0,0,0.05)',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Filter size={16} style={{ color: 'hsl(var(--primary))' }} />
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)' }}>
                Advanced Filters
              </span>
              {activeFilterCount > 0 && (
                <span style={{
                  fontSize: 11,
                  fontWeight: 600,
                  padding: '1px 7px',
                  borderRadius: 10,
                  background: 'hsl(var(--primary) / 0.15)',
                  color: 'hsl(var(--primary))',
                }}>
                  {activeFilterCount} active
                </span>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="btn btn-secondary btn-sm"
                  style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, height: 28, padding: '0 8px' }}
                >
                  <RotateCcw size={12} /> Reset
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowAdvancedFilter(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 4 }}
                title="Close Filter Panel"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 12,
          }}>
            {/* Status Filter */}
            <div>
              <label htmlFor="customer-filter-status" style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                Status
              </label>
              <select
                id="customer-filter-status"
                className="form-input"
                style={{ width: '100%', height: 34, fontSize: 12.5 }}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active Only</option>
                <option value="INACTIVE">Inactive Only</option>
              </select>
            </div>

            {/* Outstanding Balance Filter */}
            <div>
              <label htmlFor="customer-filter-balance" style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                Balance
              </label>
              <select
                id="customer-filter-balance"
                className="form-input"
                style={{ width: '100%', height: 34, fontSize: 12.5 }}
                value={balanceFilter}
                onChange={(e) => setBalanceFilter(e.target.value as any)}
              >
                <option value="ALL">All Balances</option>
                <option value="OUTSTANDING">Has Outstanding (&gt; ₹0)</option>
                <option value="ZERO">Zero Balance (₹0)</option>
                <option value="CREDIT">In Credit (&lt; ₹0)</option>
              </select>
            </div>

            {/* City Filter */}
            <div>
              <label htmlFor="customer-filter-city" style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                City
              </label>
              <select
                id="customer-filter-city"
                className="form-input"
                style={{ width: '100%', height: 34, fontSize: 12.5 }}
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
              >
                <option value="ALL">All Cities ({availableCities.length})</option>
                {availableCities.map(city => (
                  <option key={city} value={city}>{city}</option>
                ))}
              </select>
            </div>

            {/* State Filter */}
            <div>
              <label htmlFor="customer-filter-state" style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                State
              </label>
              <select
                id="customer-filter-state"
                className="form-input"
                style={{ width: '100%', height: 34, fontSize: 12.5 }}
                value={stateFilter}
                onChange={(e) => setStateFilter(e.target.value)}
              >
                <option value="ALL">All States ({availableStates.length})</option>
                {availableStates.map(state => (
                  <option key={state} value={state}>{state}</option>
                ))}
              </select>
            </div>

            {/* Last Purchase Filter */}
            <div>
              <label htmlFor="customer-filter-purchase" style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                Last Purchase
              </label>
              <select
                id="customer-filter-purchase"
                className="form-input"
                style={{ width: '100%', height: 34, fontSize: 12.5 }}
                value={purchaseFilter}
                onChange={(e) => setPurchaseFilter(e.target.value as any)}
              >
                <option value="ALL">All Time</option>
                <option value="HAS_PURCHASED">Has Made Purchases</option>
                <option value="NEVER_PURCHASED">Never Purchased</option>
                <option value="LAST_30_DAYS">Last 30 Days</option>
                <option value="LAST_90_DAYS">Last 90 Days</option>
                <option value="THIS_YEAR">This Year (2026)</option>
              </select>
            </div>
          </div>

          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: 12,
            color: 'var(--color-muted-foreground)',
            paddingTop: 8,
            borderTop: '1px solid var(--color-border)',
          }}>
            <span>
              Showing <strong style={{ color: 'var(--color-foreground)' }}>{filteredCustomers.length}</strong> of {customersData.length} customers
            </span>
            {activeFilterCount > 0 && (
              <span style={{ fontSize: 11.5, color: 'hsl(var(--primary))' }}>
                Filters applied
              </span>
            )}
          </div>
        </div>
      )}

      {isLoading ? (
        <LoadingState />
      ) : isError ? (
        <ErrorState message="Unable to load customers. Please try again." onRetry={refetch} />
      ) : customersData.length === 0 ? (
        <EmptyState 
          title="No customers found" 
          message="You haven't added any customers yet. Add a new customer to start managing their directory and balances." 
          action={canCreateCustomers ? <button onClick={() => { setEditingCustomerId(null); setFormOpen(true) }} className="btn btn-primary"><Plus size={14} /> Add Customer</button> : undefined}
        />
      ) : filteredCustomers.length === 0 ? (
        <div style={{
          padding: 36, textAlign: 'center', background: 'var(--color-card)',
          border: '1px solid var(--color-border)', borderRadius: 8,
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10,
        }}>
          <Filter size={32} style={{ color: 'var(--color-muted-foreground)', opacity: 0.5 }} />
          <div>
            <h3 style={{ fontSize: 15, fontWeight: 600, margin: '0 0 4px', color: 'var(--color-foreground)' }}>
              No customers match the active filters
            </h3>
            <p style={{ fontSize: 12.5, color: 'var(--color-muted-foreground)', margin: 0 }}>
              Try adjusting or resetting your filter criteria to see matching customer records.
            </p>
          </div>
          <button onClick={handleResetFilters} className="btn btn-secondary btn-sm" style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
            <RotateCcw size={13} /> Reset Filters
          </button>
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={filteredCustomers}
          searchPlaceholder="Search customers by name, mobile, or ID..."
          onExport={async (data) => {
            if (!data || data.length === 0) {
              toast.info('No customer records match the criteria to export.')
              return
            }
            try {
              const res = exportCustomersToCSV(data)
              toast.success(`Successfully exported ${res.count} customer${res.count === 1 ? '' : 's'} to CSV.`)
            } catch (error) {
              toast.error(error instanceof Error ? error.message : 'Failed to export customer records.')
            }
          }}
        />
      )}

      <ConfirmDialog
        isOpen={!!deleteConfirmId}
        title="Delete Customer"
        isDangerous={true}
        onCancel={() => setDeleteConfirmId(null)}
        message="Are you sure you want to delete this customer? If the customer has existing sales or buyback transactions, their record will be marked inactive to preserve financial history. If they have no transactions, their record will be permanently deleted."
        onConfirm={async () => {
          if (!deleteConfirmId) return
          const targetId = deleteConfirmId
          try {
            const res = await deleteCustomer.mutateAsync(targetId)
            if ((res as any)?.deleted) {
              toast.success('Customer deleted successfully.')
            } else {
              toast.success((res as any)?.message || 'Customer marked inactive.')
            }
            await refetch()
          } catch (error: unknown) {
            toast.error(error instanceof Error ? error.message : 'Unable to delete customer.')
          }
        }}
      />

      {isFormOpen && !editingCustomerId && (
        <CustomerForm 
          onClose={() => { setFormOpen(false); setEditingCustomerId(null) }}
          onSuccess={async (data) => {
            try {
              await createCustomer.mutateAsync({
                data: {
                  firstName: data.firstName,
                  lastName: data.lastName || undefined,
                  mobile: data.mobile,
                  email: data.email || undefined,
                  panNo: data.panNo || undefined,
                  city: data.city || undefined,
                  state: data.state || undefined,
                  pincode: data.pincode || undefined,
                },
                ...(user?.branchId ? { params: { branchId: user.branchId } } : {}),
              })
              toast.success('Customer created successfully.')
              setFormOpen(false)
            } catch (error) {
              toast.error(error instanceof Error ? error.message : 'Unable to save customer.')
              throw error
            }
          }}
        />
      )}
      {isFormOpen && editingCustomerId && isEditingCustomerLoading && <LoadingState />}
      {isFormOpen && editingCustomerId && isEditingCustomerError && (
        <ErrorState message="Unable to load this customer for editing." onRetry={refetchEditingCustomer} />
      )}
      {isFormOpen && editingCustomerId && editingCustomer && (
        <CustomerForm
          initialData={{
            firstName: editingCustomer.firstName,
            lastName: editingCustomer.lastName,
            mobile: editingCustomer.mobile,
            email: editingCustomer.email ?? '',
            city: editingCustomer.city ?? '',
            state: editingCustomer.state ?? '',
            pincode: editingCustomer.pincode ?? '',
          }}
          onClose={() => { setFormOpen(false); setEditingCustomerId(null) }}
          onSuccess={async (data) => {
            try {
              await updateCustomer.mutateAsync({
                id: editingCustomerId,
                data: {
                  firstName: data.firstName,
                  lastName: data.lastName || undefined,
                  mobile: data.mobile,
                  email: data.email || undefined,
                  panNo: data.panNo || undefined,
                  city: data.city || undefined,
                  state: data.state || undefined,
                  pincode: data.pincode || undefined,
                },
              })
              toast.success('Customer updated successfully.')
              setFormOpen(false)
              setEditingCustomerId(null)
            } catch (error) {
              toast.error(error instanceof Error ? error.message : 'Unable to update customer.')
              throw error
            }
          }}
        />
      )}
      {selectedLedgerCustomer && (
        <CustomerLedgerModal
          customer={selectedLedgerCustomer}
          isOpen={Boolean(selectedLedgerCustomer)}
          onClose={() => setSelectedLedgerCustomer(null)}
          onNewSale={(cust) => {
            setSelectedLedgerCustomer(null)
            navigate(`/pos?customerId=${cust.id}`)
          }}
        />
      )}
    </div>
  )
}
