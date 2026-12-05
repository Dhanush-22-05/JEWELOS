import { useState, useMemo } from 'react'
import {
  Building2,
  Plus,
  Search,
  Filter,
  CheckCircle,
  XCircle,
  Clock,
  Edit2,
  Eye,
  Warehouse as WarehouseIcon,
  Users,
  Download,
  AlertCircle,
  RefreshCw,
  X,
  Store,
  MapPin,
  ShieldCheck,
  ChevronRight,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  useBranches,
  useBranchStats,
  useCreateBranch,
  useUpdateBranch,
  useToggleBranchStatus,
  type Branch,
  type CreateBranchInput,
  type UpdateBranchInput,
} from '@/api/branchApi'
import { StickyTableContainer } from '@/components/ui/StickyTableContainer'
import { LoadingState } from '@/components/ui/states/LoadingState'
import { ErrorState } from '@/components/ui/states/ErrorState'
import { EmptyState } from '@/components/ui/states/EmptyState'
import { useAuth } from '@/store/AuthContext'
import { Link, useSearchParams } from 'react-router-dom'
import { BranchUsersModal } from './BranchUsersModal'

export function Branches() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = (searchParams.get('tab') || '').toLowerCase()

  const activeTab = useMemo<'BRANCHES' | 'VAULTS'>(() => {
    if (tabParam === 'counters' || tabParam === 'vaults') return 'VAULTS'
    return 'BRANCHES'
  }, [tabParam])

  const handleTabChange = (nextTab: 'BRANCHES' | 'VAULTS') => {
    const nextParams = new URLSearchParams(searchParams)
    if (nextTab === 'VAULTS') {
      nextParams.set('tab', 'counters')
    } else {
      nextParams.delete('tab')
    }
    setSearchParams(nextParams)
  }

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL')

  // Modals state
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null)
  const [viewingBranch, setViewingBranch] = useState<Branch | null>(null)
  const [managingUsersBranch, setManagingUsersBranch] = useState<Branch | null>(null)
  const [statusChangeTarget, setStatusChangeTarget] = useState<{ branch: Branch; nextStatus: 'ACTIVE' | 'INACTIVE' } | null>(null)

  // API Queries & Mutations
  const queryParams = useMemo(() => {
    return {
      search: search.trim() || undefined,
      status: statusFilter === 'ALL' ? undefined : statusFilter,
    }
  }, [search, statusFilter])

  const { data: rawBranches, isLoading, isError, error, refetch, isFetching } = useBranches(queryParams)
  const branches = useMemo<Branch[]>(() => {
    if (Array.isArray(rawBranches)) return rawBranches
    if (rawBranches && typeof rawBranches === 'object' && Array.isArray((rawBranches as any).data)) {
      return (rawBranches as any).data
    }
    return []
  }, [rawBranches])
  const { data: stats, isLoading: statsLoading } = useBranchStats()
  const createMutation = useCreateBranch()
  const updateMutation = useUpdateBranch()
  const toggleStatusMutation = useToggleBranchStatus()

  // Filtered branches for client-side instant responsiveness
  const filteredBranches = useMemo(() => {
    return branches.filter((b) => {
      const matchesStatus =
        statusFilter === 'ALL' || b.status === statusFilter
      const q = search.trim().toLowerCase()
      const matchesSearch =
        !q ||
        b.name.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        b.id.toLowerCase().includes(q)
      return matchesStatus && matchesSearch
    })
  }, [branches, search, statusFilter])

  // Aggregate Vaults for the Vaults tab
  const allVaults = useMemo(() => {
    return branches.flatMap((b) =>
      (b.warehouses || []).map((w) => ({
        ...w,
        branchName: b.name,
        branchCode: b.code,
        branchId: b.id,
      })),
    )
  }, [branches])

  // CSV Export handler
  const handleExportCSV = () => {
    if (filteredBranches.length === 0) {
      toast.error('No branches available to export.')
      return
    }

    const headers = ['Branch Code', 'Branch Name', 'Status', 'Vaults Count', 'Staff Count', 'Items Count', 'Created Date']
    const rows = filteredBranches.map((b) => [
      `"${b.code}"`,
      `"${b.name.replace(/"/g, '""')}"`,
      b.status,
      b.warehousesCount,
      b.membersCount,
      b.inventoryItemsCount,
      new Date(b.createdAt).toLocaleDateString(),
    ])

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `JewelOS_Branches_${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    toast.success('Branch directory exported to CSV.')
  }

  // Handle status toggle execution
  const handleConfirmStatusChange = async () => {
    if (!statusChangeTarget) return
    const { branch, nextStatus } = statusChangeTarget
    try {
      await toggleStatusMutation.mutateAsync({ id: branch.id, status: nextStatus })
      toast.success(`Branch "${branch.name}" is now ${nextStatus === 'ACTIVE' ? 'Active' : 'Inactive'}.`)
      setStatusChangeTarget(null)
    } catch (err: any) {
      toast.error(err.message || 'Failed to update branch status.')
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, paddingBottom: 40 }}>
      {/* ─── Page Header ──────────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)',
                color: 'hsl(var(--primary))',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Building2 size={18} />
            </div>
            <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
              Branch Management
            </h1>
          </div>
          <p style={{ fontSize: 13, color: 'var(--color-muted-foreground)', margin: '4px 0 0 40px' }}>
            Configure jewellery showroom branches, operating vault locations, and multi-store staff access.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            onClick={() => refetch()}
            className="btn btn-secondary btn-sm"
            title="Refresh branches list"
            disabled={isFetching}
          >
            <RefreshCw size={14} className={isFetching ? 'animate-spin' : ''} />
            Refresh
          </button>
          <button onClick={handleExportCSV} className="btn btn-secondary btn-sm">
            <Download size={14} /> Export CSV
          </button>
          <button
            onClick={() => setIsCreateOpen(true)}
            className="btn btn-primary btn-sm"
            style={{ fontWeight: 600 }}
          >
            <Plus size={15} /> Add Showroom Branch
          </button>
        </div>
      </div>

      {/* ─── KPI Stats Row ────────────────────────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
        <div className="card" style={{ padding: '14px 18px', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
              Total Showrooms
            </span>
            <Building2 size={16} style={{ color: 'hsl(var(--primary))' }} />
          </div>
          <div style={{ fontSize: 24, fontWeight: 700, marginTop: 6, color: 'var(--color-foreground)' }}>
            {statsLoading ? '—' : stats?.totalBranches ?? branches.length}
          </div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
            Operating store & showroom locations
          </div>
        </div>

        <div className="card" style={{ padding: '14px 18px', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
              Active Branches
            </span>
            <CheckCircle size={16} style={{ color: 'hsl(142, 65%, 45%)' }} />
          </div>
          <div style={{ fontSize: 24, fontWeight: 700, marginTop: 6, color: 'hsl(142, 70%, 45%)' }}>
            {statsLoading ? '—' : stats?.activeBranches ?? branches.filter((b) => b.status === 'ACTIVE').length}
          </div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
            Open for billing, POS & store operations
          </div>
        </div>

        <div className="card" style={{ padding: '14px 18px', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
              Operating Vaults
            </span>
            <WarehouseIcon size={16} style={{ color: '#0284c7' }} />
          </div>
          <div style={{ fontSize: 24, fontWeight: 700, marginTop: 6, color: '#0284c7' }}>
            {statsLoading ? '—' : stats?.totalWarehouses ?? allVaults.length}
          </div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
            Vaults, bins & retail counters mapped
          </div>
        </div>

        <div className="card" style={{ padding: '14px 18px', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
              Assigned Staff
            </span>
            <Users size={16} style={{ color: '#8b5cf6' }} />
          </div>
          <div style={{ fontSize: 24, fontWeight: 700, marginTop: 6, color: '#8b5cf6' }}>
            {statsLoading ? '—' : stats?.totalAssignedStaff ?? branches.reduce((acc, b) => acc + b.membersCount, 0)}
          </div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
            Active store managers & sales executives
          </div>
        </div>
      </div>

      {/* ─── Tabs Navigation ─────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', gap: 8, borderBottom: '1px solid var(--color-border)', paddingBottom: 2 }}>
        <button
          onClick={() => handleTabChange('BRANCHES')}
          style={{
            padding: '8px 16px',
            fontSize: 13,
            fontWeight: 600,
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'BRANCHES' ? '2px solid hsl(var(--primary))' : '2px solid transparent',
            color: activeTab === 'BRANCHES' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <Building2 size={14} /> Showroom Branches ({branches.length})
        </button>

        <button
          onClick={() => handleTabChange('VAULTS')}
          style={{
            padding: '8px 16px',
            fontSize: 13,
            fontWeight: 600,
            background: 'none',
            border: 'none',
            borderBottom: activeTab === 'VAULTS' ? '2px solid hsl(var(--primary))' : '2px solid transparent',
            color: activeTab === 'VAULTS' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <WarehouseIcon size={14} /> Branch Counters ({allVaults.length})
        </button>
      </div>

      {/* ─── Search & Status Filter Bar ──────────────────────────────────────── */}
      {activeTab === 'BRANCHES' && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 260, maxWidth: 500 }}>
            <div style={{ position: 'relative', width: '100%' }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
              <input
                type="text"
                placeholder="Search branches by code, name, or city..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="input input-sm"
                style={{ width: '100%', paddingLeft: 32, paddingRight: search ? 28 : 10 }}
              />
              {search && (
                <button
                  onClick={() => setSearch('')}
                  style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}
                  title="Clear search"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="select select-sm"
              style={{
                fontSize: 12,
                backgroundColor: 'var(--color-card)',
                color: 'var(--color-foreground)',
                borderColor: 'var(--color-border)',
              }}
            >
              <option value="ALL" style={{ backgroundColor: 'hsl(var(--card))', color: 'hsl(var(--foreground))' }}>All Statuses ({branches.length})</option>
              <option value="ACTIVE" style={{ backgroundColor: 'hsl(var(--card))', color: 'hsl(var(--foreground))' }}>Active Only</option>
              <option value="INACTIVE" style={{ backgroundColor: 'hsl(var(--card))', color: 'hsl(var(--foreground))' }}>Inactive Only</option>
            </select>

            {(search || statusFilter !== 'ALL') && (
              <button
                onClick={() => {
                  setSearch('')
                  setStatusFilter('ALL')
                }}
                className="btn btn-ghost btn-sm"
                style={{ fontSize: 11, padding: '2px 8px' }}
              >
                Reset filters
              </button>
            )}
          </div>
        </div>
      )}

      {/* ─── Main Content Tabs ──────────────────────────────────────────────── */}
      {isLoading ? (
        <div style={{ padding: 40 }}>
          <LoadingState message="Loading showroom branches..." />
        </div>
      ) : isError ? (
        <div style={{ padding: 20 }}>
          <ErrorState message={error instanceof Error ? error.message : 'Failed to load branches.'} onRetry={() => refetch()} />
        </div>
      ) : activeTab === 'BRANCHES' ? (
        filteredBranches.length === 0 ? (
          <div style={{ padding: 30, background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8 }}>
            <EmptyState
              title={search || statusFilter !== 'ALL' ? 'No matching branches found' : 'No showroom branches configured yet'}
              description={
                search || statusFilter !== 'ALL'
                  ? 'Try clearing your search term or status filter to see other branches.'
                  : 'Add your primary jewellery showroom or new regional branches to start managing store operations and vaults.'
              }
              actionLabel={search || statusFilter !== 'ALL' ? 'Clear Filters' : '+ Add First Branch'}
              onAction={
                search || statusFilter !== 'ALL'
                  ? () => {
                      setSearch('')
                      setStatusFilter('ALL')
                    }
                  : () => setIsCreateOpen(true)
              }
            />
          </div>
        ) : (
          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden' }}>
            <StickyTableContainer maxHeight="calc(100vh - 310px)">
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: 780 }}>
                <thead>
                  <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
                    <th style={{ padding: '10px 14px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--color-muted-foreground)' }}>
                      Code
                    </th>
                    <th style={{ padding: '10px 14px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--color-muted-foreground)' }}>
                      Branch Name
                    </th>
                    <th style={{ padding: '10px 14px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--color-muted-foreground)' }}>
                      Status
                    </th>
                    <th style={{ padding: '10px 14px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--color-muted-foreground)' }}>
                      Operating Vaults
                    </th>
                    <th style={{ padding: '10px 14px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--color-muted-foreground)' }}>
                      Staff Assigned
                    </th>
                    <th style={{ padding: '10px 14px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--color-muted-foreground)' }}>
                      Created Date
                    </th>
                    <th style={{ padding: '10px 14px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--color-muted-foreground)', textAlign: 'right' }}>
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBranches.map((branch) => {
                    const isActive = branch.status === 'ACTIVE'
                    return (
                      <tr
                        key={branch.id}
                        style={{ borderBottom: '1px solid var(--color-border)', transition: 'background 0.15s' }}
                        onMouseEnter={(e) => (e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 4%, transparent)')}
                        onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                      >
                        {/* Branch Code */}
                        <td style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>
                          <span
                            style={{
                              fontFamily: 'monospace',
                              fontWeight: 700,
                              fontSize: 12,
                              padding: '2px 8px',
                              borderRadius: 4,
                              background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)',
                              color: 'hsl(var(--primary))',
                              border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)',
                            }}
                          >
                            {branch.code}
                          </span>
                        </td>

                        {/* Branch Name */}
                        <td style={{ padding: '11px 14px' }}>
                          <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--color-foreground)' }}>
                            {branch.name}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                            ID: {branch.id}
                          </div>
                        </td>

                        {/* Status */}
                        <td style={{ padding: '11px 14px', whiteSpace: 'nowrap' }}>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '2px 8px',
                              borderRadius: 12,
                              fontSize: 11,
                              fontWeight: 600,
                              background: isActive
                                ? 'color-mix(in srgb, hsl(142, 65%, 45%) 15%, transparent)'
                                : 'color-mix(in srgb, var(--color-muted-foreground) 15%, transparent)',
                              color: isActive ? 'hsl(142, 70%, 42%)' : 'var(--color-muted-foreground)',
                              border: `1px solid ${isActive ? 'color-mix(in srgb, hsl(142, 65%, 45%) 30%, transparent)' : 'var(--color-border)'}`,
                            }}
                          >
                            {isActive ? <CheckCircle size={10} /> : <XCircle size={10} />}
                            {isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>

                        {/* Vaults & Warehouses */}
                        <td style={{ padding: '11px 14px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                padding: '2px 7px',
                                borderRadius: 4,
                                fontSize: 11,
                                fontWeight: 600,
                                background: 'color-mix(in srgb, #0ea5e9 12%, transparent)',
                                color: '#0284c7',
                              }}
                              title={`${branch.warehousesCount} registered warehouse(s)/vault(s)`}
                            >
                              <WarehouseIcon size={11} /> {branch.warehousesCount} Vault{branch.warehousesCount === 1 ? '' : 's'}
                            </span>

                            {branch.warehouses && branch.warehouses.length > 0 && (
                              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                                ({branch.warehouses.slice(0, 2).map((w) => w.name).join(', ')}
                                {branch.warehouses.length > 2 ? ` +${branch.warehouses.length - 2}` : ''})
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Staff Assigned */}
                        <td style={{ padding: '11px 14px' }}>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '2px 7px',
                              borderRadius: 4,
                              fontSize: 11,
                              fontWeight: 600,
                              background: 'color-mix(in srgb, #8b5cf6 12%, transparent)',
                              color: '#7c3aed',
                              cursor: 'pointer',
                            }}
                            onClick={() => setManagingUsersBranch(branch)}
                            title="Click to view and manage branch users"
                          >
                            <Users size={11} /> {branch.membersCount} Member{branch.membersCount === 1 ? '' : 's'}
                          </span>
                        </td>

                        {/* Created Date */}
                        <td style={{ padding: '11px 14px', fontSize: 12, color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>
                          {new Date(branch.createdAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </td>

                        {/* Actions */}
                        <td style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <button
                              onClick={() => setManagingUsersBranch(branch)}
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '4px 8px', fontSize: 11, color: '#8b5cf6' }}
                              title="Manage branch administrators, managers, and staff"
                            >
                              <Users size={13} /> Manage Users
                            </button>

                            <button
                              onClick={() => setViewingBranch(branch)}
                              className="btn btn-ghost btn-sm"
                              style={{ padding: '4px 8px', fontSize: 11 }}
                              title="View full branch details"
                            >
                              <Eye size={13} /> View
                            </button>

                            <button
                              onClick={() => setEditingBranch(branch)}
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '4px 8px', fontSize: 11 }}
                              title="Edit branch settings"
                            >
                              <Edit2 size={13} /> Edit
                            </button>

                            <button
                              onClick={() =>
                                setStatusChangeTarget({
                                  branch,
                                  nextStatus: isActive ? 'INACTIVE' : 'ACTIVE',
                                })
                              }
                              className={`btn btn-sm ${isActive ? 'btn-ghost' : 'btn-primary'}`}
                              style={{
                                padding: '4px 8px',
                                fontSize: 11,
                                color: isActive ? 'hsl(var(--destructive))' : undefined,
                              }}
                              title={isActive ? 'Deactivate showroom branch' : 'Activate showroom branch'}
                            >
                              {isActive ? 'Deactivate' : 'Activate'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </StickyTableContainer>
          </div>
        )
      ) : (
        /* ─── Vaults & Warehouses Breakdown ─────────────────────────────────── */
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <WarehouseIcon size={18} style={{ color: '#0284c7' }} />
                  Branch Counters, Vaults & Trays
                </h3>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  Manage operating physical counters, display trays, safe vaults, and retail registers mapped to each showroom branch.
                </p>
              </div>
              <Link to="/warehouses" className="btn btn-secondary btn-sm" style={{ fontWeight: 600 }}>
                <WarehouseIcon size={14} /> Configure Store Warehouses
              </Link>
            </div>

            {allVaults.length === 0 ? (
              <div style={{ padding: '24px 0' }}>
                <EmptyState
                  title="No operating counters or vaults mapped yet"
                  description="Associate dedicated store counters, safes, and back-office vaults with your showroom branches to track stock by physical location."
                  actionLabel="Go to Stores & Warehouses"
                  onAction={() => { window.location.href = '/warehouses' }}
                />
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
                {allVaults.map((vault) => (
                  <div
                    key={vault.id}
                    style={{
                      padding: '14px 16px',
                      borderRadius: 6,
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-muted)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{vault.name}</div>
                      <span
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          padding: '1px 6px',
                          borderRadius: 3,
                          background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)',
                          color: 'hsl(var(--primary))',
                        }}
                      >
                        {vault.branchCode}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                      Branch: {vault.branchName}
                    </div>
                    {vault.city && (
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                        <MapPin size={10} /> {vault.city}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Showroom Branch Vault Coverage Breakdown */}
          <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 18 }}>
            <h4 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 600 }}>Showroom Storage Mapping Summary</h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
              {branches.map((b) => (
                <div
                  key={b.id}
                  style={{
                    padding: '12px 14px',
                    borderRadius: 6,
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-card)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>{b.name}</span>
                    <span
                      style={{
                        fontFamily: 'monospace',
                        fontWeight: 700,
                        fontSize: 11,
                        padding: '1px 6px',
                        borderRadius: 3,
                        background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)',
                        color: 'hsl(var(--primary))',
                      }}
                    >
                      {b.code}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 6 }}>
                    Counters & Vaults: <strong style={{ color: 'var(--color-foreground)' }}>{b.warehousesCount}</strong>
                  </div>
                  <div style={{ marginTop: 10, display: 'flex', gap: 8 }}>
                    <button
                      onClick={() => setViewingBranch(b)}
                      className="btn btn-ghost btn-sm"
                      style={{ fontSize: 11, padding: '2px 8px' }}
                    >
                      <Eye size={12} /> Inspect
                    </button>
                    <Link
                      to={`/warehouses?branchId=${b.id}`}
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: 11, padding: '2px 8px' }}
                    >
                      Add Vault
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ─── Modal: Create Branch ────────────────────────────────────────────── */}
      {isCreateOpen && (
        <BranchFormModal
          mode="CREATE"
          existingBranches={branches}
          onClose={() => setIsCreateOpen(false)}
          onSubmit={async (payload) => {
            await createMutation.mutateAsync(payload)
            toast.success(`Showroom branch "${payload.name}" created successfully.`)
            setIsCreateOpen(false)
          }}
        />
      )}

      {/* ─── Modal: Edit Branch ──────────────────────────────────────────────── */}
      {editingBranch && (
        <BranchFormModal
          mode="EDIT"
          branch={editingBranch}
          existingBranches={branches}
          onClose={() => setEditingBranch(null)}
          onSubmit={async (payload) => {
            await updateMutation.mutateAsync({ id: editingBranch.id, payload })
            toast.success(`Branch "${payload.name || editingBranch.name}" updated successfully.`)
            setEditingBranch(null)
          }}
        />
      )}

      {/* ─── Modal: View Branch Details ──────────────────────────────────────── */}
      {viewingBranch && (
        <BranchDetailModal
          branch={viewingBranch}
          onClose={() => setViewingBranch(null)}
          onEdit={() => {
            const b = viewingBranch
            setViewingBranch(null)
            setEditingBranch(b)
          }}
          onManageUsers={() => {
            const b = viewingBranch
            setViewingBranch(null)
            setManagingUsersBranch(b)
          }}
        />
      )}

      {/* ─── Modal: Manage Branch Users ──────────────────────────────────────── */}
      {managingUsersBranch && (
        <BranchUsersModal
          branch={managingUsersBranch}
          onClose={() => setManagingUsersBranch(null)}
        />
      )}

      {/* ─── Modal: Confirm Activate / Deactivate ────────────────────────────── */}
      {statusChangeTarget && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(0,0,0,0.5)',
            backdropFilter: 'blur(2px)',
          }}
        >
          <div
            style={{
              position: 'relative',
              width: 'min(420px, 92vw)',
              background: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              padding: 22,
              boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: '50%',
                  background: statusChangeTarget.nextStatus === 'INACTIVE'
                    ? 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)'
                    : 'color-mix(in srgb, hsl(142, 65%, 45%) 15%, transparent)',
                  color: statusChangeTarget.nextStatus === 'INACTIVE' ? 'hsl(var(--destructive))' : 'hsl(142, 70%, 45%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AlertCircle size={20} />
              </div>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                {statusChangeTarget.nextStatus === 'INACTIVE' ? 'Deactivate Branch' : 'Activate Branch'}
              </h3>
            </div>

            <p style={{ fontSize: 13, color: 'var(--color-muted-foreground)', marginTop: 12, lineHeight: 1.5 }}>
              Are you sure you want to mark showroom branch{' '}
              <strong>"{statusChangeTarget.branch.name}"</strong> as{' '}
              <strong>{statusChangeTarget.nextStatus === 'INACTIVE' ? 'Inactive' : 'Active'}</strong>?
              {statusChangeTarget.nextStatus === 'INACTIVE' && (
                <span style={{ display: 'block', marginTop: 8, color: '#f59e0b', fontSize: 12 }}>
                  Notice: Inactive branches cannot process sales or operations until reactivated.
                </span>
              )}
            </p>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setStatusChangeTarget(null)}
                disabled={toggleStatusMutation.isPending}
              >
                Cancel
              </button>
              <button
                className={`btn btn-sm ${statusChangeTarget.nextStatus === 'INACTIVE' ? 'btn-danger' : 'btn-primary'}`}
                onClick={handleConfirmStatusChange}
                disabled={toggleStatusMutation.isPending}
              >
                {toggleStatusMutation.isPending ? 'Updating...' : `Confirm ${statusChangeTarget.nextStatus === 'INACTIVE' ? 'Deactivation' : 'Activation'}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Modal Form: Add / Edit Branch ───────────────────────────────────────────

export function deriveCodeFromName(val: string): string {
  const clean = val.trim().replace(/[^a-zA-Z0-9\s]/g, '')
  if (!clean) return ''
  const words = clean.split(/\s+/).filter(Boolean)
  if (words.length >= 2) {
    const initials = words.map((w) => w[0] || '').join('').slice(0, 4).toUpperCase()
    if (initials.length >= 2) return initials
  }
  const firstWord = words[0] || ''
  if (firstWord.length >= 3) {
    return firstWord.slice(0, 3).toUpperCase()
  }
  if (clean.length >= 2) {
    return clean.slice(0, 3).toUpperCase()
  }
  return ''
}

interface BranchFormModalProps {
  mode: 'CREATE' | 'EDIT'
  branch?: Branch
  existingBranches: Branch[]
  onClose: () => void
  onSubmit: (payload: CreateBranchInput | UpdateBranchInput) => Promise<void>
}

function BranchFormModal({ mode, branch, existingBranches, onClose, onSubmit }: BranchFormModalProps) {
  const [name, setName] = useState(branch?.name || '')
  const [code, setCode] = useState(branch?.code || '')
  const [isCodeManual, setIsCodeManual] = useState(mode === 'EDIT' && Boolean(branch?.code))
  const [status, setStatus] = useState<'ACTIVE' | 'INACTIVE'>(branch?.status || 'ACTIVE')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  // Derive branch code automatically on name change if user hasn't manually customized it
  const handleNameChange = (val: string) => {
    setName(val)
    if (!isCodeManual) {
      const autoCode = deriveCodeFromName(val)
      setCode(autoCode)
    }
  }

  // Ensure code is derived when user finishes entering branch name (blur)
  const handleNameBlur = () => {
    if (!isCodeManual || !code.trim()) {
      const autoCode = deriveCodeFromName(name)
      if (autoCode) {
        setCode(autoCode)
        setIsCodeManual(false)
      }
    }
  }

  // Duplicate checks
  const duplicateWarning = useMemo(() => {
    const trimmedName = name.trim().toLowerCase()
    const trimmedCode = code.trim().toUpperCase()
    if (!trimmedName && !trimmedCode) return null

    for (const b of existingBranches) {
      if (branch && b.id === branch.id) continue
      if (b.name.trim().toLowerCase() === trimmedName) {
        return `A branch with name "${b.name}" already exists.`
      }
      if (trimmedCode && b.code.toUpperCase() === trimmedCode) {
        return `Branch code "${trimmedCode}" is already assigned to "${b.name}".`
      }
    }
    return null
  }, [name, code, existingBranches, branch])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage('')

    if (!name.trim() || name.trim().length < 2) {
      setErrorMessage('Branch name must be at least 2 characters.')
      return
    }

    if (code && !/^[A-Za-z0-9-_]{2,10}$/.test(code.trim())) {
      setErrorMessage('Branch code must be 2-10 alphanumeric characters (e.g. MS, BB, BR-1).')
      return
    }

    if (duplicateWarning) {
      setErrorMessage(duplicateWarning)
      return
    }

    setIsSubmitting(true)
    try {
      await onSubmit({
        name: name.trim(),
        code: code.trim().toUpperCase() || undefined,
        status,
      })
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to save showroom branch.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.5)',
        backdropFilter: 'blur(2px)',
      }}
    >
      <div
        style={{
          position: 'relative',
          width: 'min(480px, 94vw)',
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 8,
          boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
          overflow: 'hidden',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 20px', borderBottom: '1px solid var(--color-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Building2 size={18} style={{ color: 'hsl(var(--primary))' }} />
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
              {mode === 'CREATE' ? 'Add Showroom Branch' : 'Edit Branch Settings'}
            </h3>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '20px' }}>
          {errorMessage && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 12px',
                borderRadius: 6,
                background: 'color-mix(in srgb, hsl(var(--destructive)) 12%, transparent)',
                color: 'hsl(var(--destructive))',
                fontSize: 12,
                marginBottom: 16,
                border: '1px solid color-mix(in srgb, hsl(var(--destructive)) 30%, transparent)',
              }}
            >
              <AlertCircle size={14} style={{ flexShrink: 0 }} />
              <span>{errorMessage}</span>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Branch Name */}
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 5 }}>
                Showroom Branch Name <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Bandra Showroom, Zaveri Bazaar Flagship"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                onBlur={handleNameBlur}
                className="input input-sm"
                style={{ width: '100%' }}
                autoFocus
              />
              {duplicateWarning && (
                <span style={{ fontSize: 11, color: 'hsl(var(--destructive))', marginTop: 3, display: 'block' }}>
                  {duplicateWarning}
                </span>
              )}
              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 3, display: 'block' }}>
                The official trade or showroom name shown on customer invoices and receipts.
              </span>
            </div>

            {/* Branch Code */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 }}>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>
                  Branch Code (2-10 Characters)
                </label>
                {name.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      const autoCode = deriveCodeFromName(name)
                      setCode(autoCode)
                      setIsCodeManual(false)
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: '1px 6px',
                      borderRadius: 4,
                      cursor: 'pointer',
                      fontSize: 11,
                      color: isCodeManual ? 'hsl(var(--primary))' : '#22c55e',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                      fontWeight: 500,
                    }}
                    title={isCodeManual ? 'Click to reset code based on showroom name' : 'Automatically derived from showroom name'}
                  >
                    <RefreshCw size={10} />
                    {isCodeManual ? 'Reset to Auto-Code' : 'Auto-Generated'}
                  </button>
                )}
              </div>
              <input
                type="text"
                placeholder="e.g. BS, ZB, MS01"
                value={code}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase()
                  setCode(val)
                  setIsCodeManual(Boolean(val.trim()))
                }}
                maxLength={10}
                className="input input-sm"
                style={{ width: '100%', fontFamily: 'monospace', textTransform: 'uppercase' }}
              />
              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 3, display: 'block' }}>
                Used as a short prefix for store billing codes, receipts, and warehouse identifiers.
              </span>
            </div>

            {/* Status */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                <label
                  htmlFor="operating-status-select"
                  style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}
                >
                  Operating Status
                </label>
                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                  Controls trading and operating status
                </span>
              </div>

              {/* Status Selector Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                {/* Active Card */}
                <button
                  type="button"
                  onClick={() => setStatus('ACTIVE')}
                  data-testid="status-card-active"
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10,
                    padding: '12px 14px',
                    borderRadius: 6,
                    border: status === 'ACTIVE'
                      ? '2px solid hsl(142, 70%, 45%)'
                      : '1px solid var(--color-border)',
                    backgroundColor: status === 'ACTIVE'
                      ? 'rgba(34, 197, 94, 0.08)'
                      : 'var(--color-card)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 0.15s ease-in-out',
                    position: 'relative',
                  }}
                >
                  <div
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      backgroundColor: status === 'ACTIVE'
                        ? 'rgba(34, 197, 94, 0.2)'
                        : 'rgba(255, 255, 255, 0.05)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      color: status === 'ACTIVE' ? '#22c55e' : 'var(--color-muted-foreground)',
                      marginTop: 2,
                    }}
                  >
                    <CheckCircle size={16} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                      <span
                        style={{
                          fontSize: 13,
                          fontWeight: 700,
                          color: status === 'ACTIVE' ? '#22c55e' : 'var(--color-foreground)',
                        }}
                      >
                        Active
                      </span>
                      {status === 'ACTIVE' && (
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '1px 5px',
                            borderRadius: 4,
                            backgroundColor: '#22c55e',
                            color: '#000',
                            letterSpacing: '0.04em',
                          }}
                        >
                          SELECTED
                        </span>
                      )}
                    </div>
                    <p
                      style={{
                        fontSize: 11,
                        color: status === 'ACTIVE' ? 'var(--color-foreground)' : 'var(--color-muted-foreground)',
                        margin: 0,
                        lineHeight: 1.35,
                      }}
                    >
                      Open for business, showroom POS, and customer billing.
                    </p>
                  </div>
                </button>

                {/* Inactive Card */}
                <button
                  type="button"
                  onClick={() => setStatus('INACTIVE')}
                  data-testid="status-card-inactive"
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10,
                    padding: '12px 14px',
                    borderRadius: 6,
                    border: status === 'INACTIVE'
                      ? '2px solid #f59e0b'
                      : '1px solid var(--color-border)',
                    backgroundColor: status === 'INACTIVE'
                      ? 'rgba(245, 158, 11, 0.08)'
                      : 'var(--color-card)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 0.15s ease-in-out',
                    position: 'relative',
                  }}
                >
                  <div
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: '50%',
                      backgroundColor: status === 'INACTIVE'
                        ? 'rgba(245, 158, 11, 0.2)'
                        : 'rgba(255, 255, 255, 0.05)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      color: status === 'INACTIVE' ? '#f59e0b' : 'var(--color-muted-foreground)',
                      marginTop: 2,
                    }}
                  >
                    <XCircle size={16} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                      <span
                        style={{
                          fontSize: 13,
                          fontWeight: 700,
                          color: status === 'INACTIVE' ? '#f59e0b' : 'var(--color-foreground)',
                        }}
                      >
                        Inactive
                      </span>
                      {status === 'INACTIVE' && (
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '1px 5px',
                            borderRadius: 4,
                            backgroundColor: '#f59e0b',
                            color: '#000',
                            letterSpacing: '0.04em',
                          }}
                        >
                          SELECTED
                        </span>
                      )}
                    </div>
                    <p
                      style={{
                        fontSize: 11,
                        color: status === 'INACTIVE' ? 'var(--color-foreground)' : 'var(--color-muted-foreground)',
                        margin: 0,
                        lineHeight: 1.35,
                      }}
                    >
                      Suspended or closed. Store operations and billing are blocked.
                    </p>
                  </div>
                </button>
              </div>

              {/* Accessible hidden select kept in sync for form accessibility */}
              <select
                id="operating-status-select"
                aria-label="Operating Status"
                value={status}
                onChange={(e) => setStatus(e.target.value as any)}
                tabIndex={-1}
                style={{
                  position: 'absolute',
                  width: 1,
                  height: 1,
                  padding: 0,
                  margin: -1,
                  overflow: 'hidden',
                  clip: 'rect(0, 0, 0, 0)',
                  whiteSpace: 'nowrap',
                  border: 0,
                }}
              >
                <option value="ACTIVE">Active (Open for business)</option>
                <option value="INACTIVE">Inactive (Suspended / Closed)</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 24, paddingTop: 14, borderTop: '1px solid var(--color-border)' }}>
            <button type="button" onClick={onClose} className="btn btn-secondary btn-sm" disabled={isSubmitting}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={isSubmitting || Boolean(duplicateWarning)}>
              {isSubmitting ? 'Saving...' : mode === 'CREATE' ? 'Add Branch' : 'Update Branch'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ─── Modal: View Branch Details ──────────────────────────────────────────────

interface BranchDetailModalProps {
  branch: Branch
  onClose: () => void
  onEdit: () => void
  onManageUsers?: () => void
}

function BranchDetailModal({ branch, onClose, onEdit, onManageUsers }: BranchDetailModalProps) {
  const isActive = branch.status === 'ACTIVE'

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.5)',
        backdropFilter: 'blur(2px)',
      }}
    >
      <div
        style={{
          position: 'relative',
          width: 'min(580px, 94vw)',
          maxHeight: '88vh',
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 8,
          boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 20px', borderBottom: '1px solid var(--color-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              style={{
                fontFamily: 'monospace',
                fontWeight: 700,
                fontSize: 13,
                padding: '3px 8px',
                borderRadius: 4,
                background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)',
                color: 'hsl(var(--primary))',
              }}
            >
              {branch.code}
            </span>
            <div>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{branch.name}</h3>
              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>ID: {branch.id}</span>
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}>
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Status badge banner */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '10px 14px',
              borderRadius: 6,
              background: isActive
                ? 'color-mix(in srgb, hsl(142, 65%, 45%) 10%, transparent)'
                : 'color-mix(in srgb, var(--color-muted-foreground) 10%, transparent)',
              border: `1px solid ${isActive ? 'color-mix(in srgb, hsl(142, 65%, 45%) 30%, transparent)' : 'var(--color-border)'}`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {isActive ? <CheckCircle size={16} style={{ color: 'hsl(142, 70%, 45%)' }} /> : <XCircle size={16} />}
              <span style={{ fontWeight: 600, fontSize: 13 }}>
                {isActive ? 'Showroom is Currently Active' : 'Showroom is Inactive'}
              </span>
            </div>
            <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
              Registered on {new Date(branch.createdAt).toLocaleDateString()}
            </span>
          </div>

          {/* Operating Vaults Section */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <h4 style={{ margin: 0, fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                <WarehouseIcon size={14} style={{ color: '#0284c7' }} /> Operating Vaults & Warehouses ({branch.warehousesCount})
              </h4>
              <Link to={`/warehouses?branchId=${branch.id}`} style={{ fontSize: 11, color: 'hsl(var(--primary))', textDecoration: 'none', fontWeight: 600 }}>
                Manage Warehouses →
              </Link>
            </div>

            {(!branch.warehouses || branch.warehouses.length === 0) ? (
              <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: 0 }}>No vaults or counter warehouses mapped to this branch yet.</p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8 }}>
                {branch.warehouses.map((w) => (
                  <div key={w.id} style={{ padding: '8px 12px', borderRadius: 4, background: 'var(--color-muted)', border: '1px solid var(--color-border)', fontSize: 12 }}>
                    <div style={{ fontWeight: 600 }}>{w.name}</div>
                    <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                      Status: {w.status} {w.city ? `· ${w.city}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Assigned Staff Section */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <h4 style={{ margin: 0, fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Users size={14} style={{ color: '#8b5cf6' }} /> Assigned Staff Members ({branch.membersCount})
              </h4>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {onManageUsers && (
                  <button
                    onClick={onManageUsers}
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: 11, padding: '2px 8px', color: '#8b5cf6' }}
                  >
                    <Users size={12} /> Manage Users
                  </button>
                )}
                <Link to="/onboarding/review" style={{ fontSize: 11, color: 'hsl(var(--primary))', textDecoration: 'none', fontWeight: 600 }}>
                  Branch Leadership Onboarding →
                </Link>
              </div>
            </div>

            {(!branch.members || branch.members.length === 0) ? (
              <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: 0 }}>No personnel assigned to this store branch yet.</p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8 }}>
                {branch.members.map((m) => (
                  <div key={m.userId} style={{ padding: '8px 12px', borderRadius: 4, background: 'var(--color-muted)', border: '1px solid var(--color-border)', fontSize: 12 }}>
                    <div style={{ fontWeight: 600 }}>{m.userName}</div>
                    <div style={{ fontSize: 11, color: 'hsl(var(--primary))', fontWeight: 500 }}>{m.roleName}</div>
                    {m.userEmail && <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 2 }}>{m.userEmail}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 20px', borderTop: '1px solid var(--color-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button onClick={onEdit} className="btn btn-secondary btn-sm">
              <Edit2 size={13} /> Edit Branch
            </button>
            {onManageUsers && (
              <button
                onClick={onManageUsers}
                className="btn btn-secondary btn-sm"
                style={{ color: '#8b5cf6' }}
              >
                <Users size={13} /> Manage Users
              </button>
            )}
          </div>
          <button onClick={onClose} className="btn btn-primary btn-sm">
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
