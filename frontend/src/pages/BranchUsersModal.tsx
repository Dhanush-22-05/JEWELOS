import { useState, useMemo } from 'react'
import {
  Users,
  UserPlus,
  ShieldCheck,
  Check,
  Copy,
  RotateCcw,
  Trash2,
  Mail,
  Phone,
  Clock,
  X,
  Search,
  Building2,
  AlertCircle,
  FileText,
  CheckCircle2,
  Send,
  Eye,
  BadgeCheck,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  useBranchUsers,
  useAddBranchUser,
  useUpdateBranchUserRole,
  useRevokeBranchUser,
  useResendBranchUserInvite,
  useBranchHiring,
  useHireBranchLeader,
  useResendBranchLeaderInvite,
  useVerifyBranchLeaderDocument,
  useReviewBranchLeader,
  useFinalizeBranchLeaderHire,
  type Branch,
  type BranchUser,
  type BranchLeaderApplicant,
} from '@/api/branchApi'
import { LoadingState } from '@/components/ui/states/LoadingState'
import { EmptyState } from '@/components/ui/states/EmptyState'

interface BranchUsersModalProps {
  branch: Branch
  onClose: () => void
}

export function BranchUsersModal({ branch, onClose }: BranchUsersModalProps) {
  // Tabs: 'USERS' | 'HIRING'
  const [activeTab, setActiveTab] = useState<'USERS' | 'HIRING'>('USERS')

  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'ADMIN' | 'MANAGER' | 'EMPLOYEE'>('ALL')

  // Modals state
  const [isAddUserOpen, setIsAddUserOpen] = useState(false)
  const [userToRevoke, setUserToRevoke] = useState<BranchUser | null>(null)
  const [userToChangeRole, setUserToChangeRole] = useState<BranchUser | null>(null)
  const [applicantToReview, setApplicantToReview] = useState<BranchLeaderApplicant | null>(null)

  // API Queries & Mutations
  const { data: rawUsers, isLoading, isError, refetch } = useBranchUsers(branch.id, {
    search: search.trim() || undefined,
    role: roleFilter === 'ALL' ? undefined : roleFilter,
  })

  const {
    data: rawHiring,
    isLoading: isHiringLoading,
    refetch: refetchHiring,
  } = useBranchHiring(branch.id)

  const users = useMemo<BranchUser[]>(() => {
    return Array.isArray(rawUsers) ? rawUsers : []
  }, [rawUsers])

  const hiringApplicants = useMemo<BranchLeaderApplicant[]>(() => {
    return Array.isArray(rawHiring) ? rawHiring : []
  }, [rawHiring])

  const updateRoleMutation = useUpdateBranchUserRole()
  const revokeMutation = useRevokeBranchUser()
  const resendInviteMutation = useResendBranchUserInvite()
  const resendLeaderInviteMutation = useResendBranchLeaderInvite()
  const finalizeHireMutation = useFinalizeBranchLeaderHire()

  // Stats
  const adminCount = users.filter((u) => u.roleCode === 'ADMIN').length
  const managerCount = users.filter((u) => u.roleCode === 'MANAGER').length
  const employeeCount = users.filter((u) => u.roleCode === 'EMPLOYEE').length
  const pendingHiringCount = hiringApplicants.filter((h) => h.status !== 'HIRED').length

  const handleCopyLink = async (url: string) => {
    try {
      const fullUrl = url.startsWith('http') ? url : `${window.location.origin}${url}`
      await navigator.clipboard.writeText(fullUrl)
      toast.success('Invitation link copied to clipboard!')
    } catch {
      toast.error('Could not copy link to clipboard. Please copy manually.')
    }
  }

  const handleResendUserInvite = async (user: BranchUser) => {
    try {
      const result = await resendInviteMutation.mutateAsync({
        branchId: branch.id,
        userId: user.userId,
      })
      handleCopyLink(result.inviteUrl)
      toast.success(`New invite link generated for ${user.name}! Link copied.`)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to refresh invite link.')
    }
  }

  const handleResendLeaderInvite = async (applicant: BranchLeaderApplicant) => {
    try {
      const result = await resendLeaderInviteMutation.mutateAsync({
        branchId: branch.id,
        onboardingId: applicant.id,
      })
      handleCopyLink(result.inviteUrl)
      toast.success(`New invitation link dispatched for ${applicant.name}! Link copied.`)
      refetchHiring()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to resend leader invitation.')
    }
  }

  const handleFinalizeLeaderHire = async (applicant: BranchLeaderApplicant) => {
    try {
      const result = await finalizeHireMutation.mutateAsync({
        branchId: branch.id,
        onboardingId: applicant.id,
      })
      toast.success(result.message || `${applicant.name} successfully activated as ${applicant.designation}!`)
      refetchHiring()
      refetch()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to finalize leader hire.')
    }
  }

  const handleRevoke = async () => {
    if (!userToRevoke) return
    try {
      const res = await revokeMutation.mutateAsync({
        branchId: branch.id,
        userId: userToRevoke.userId,
      })
      toast.success(res.message || `Revoked branch access for ${userToRevoke.name}.`)
      setUserToRevoke(null)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to revoke user branch access.')
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 90,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.6)',
        backdropFilter: 'blur(3px)',
        padding: 16,
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 960,
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 12,
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.4)',
          overflow: 'hidden',
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 24px',
            borderBottom: '1px solid var(--color-border)',
            background: 'var(--color-muted)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 8,
                background: 'color-mix(in srgb, #8b5cf6 15%, transparent)',
                color: '#8b5cf6',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Users size={20} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                  Branch Users & Leadership — {branch.name}
                </h3>
                <span
                  style={{
                    padding: '2px 7px',
                    borderRadius: 4,
                    fontSize: 10,
                    fontWeight: 700,
                    background: 'var(--color-muted)',
                    border: '1px solid var(--color-border)',
                    color: 'var(--color-foreground)',
                  }}
                >
                  {branch.code}
                </span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                Hire Branch Administrators & Managers with document verification, or manage assigned personnel
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              onClick={() => setIsAddUserOpen(true)}
              className="btn btn-primary btn-sm"
              style={{ fontSize: 12, padding: '6px 14px' }}
            >
              <UserPlus size={14} /> Hire Leader / Add User
            </button>
            <button
              onClick={onClose}
              className="btn btn-ghost btn-sm"
              style={{ padding: 6, color: 'var(--color-muted-foreground)' }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Quick KPI stats strip */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 12,
            padding: '12px 24px',
            borderBottom: '1px solid var(--color-border)',
            background: 'color-mix(in srgb, var(--color-card) 90%, var(--color-muted))',
          }}
        >
          <div style={{ padding: '8px 12px', borderRadius: 6, background: 'var(--color-muted)', border: '1px solid var(--color-border)' }}>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Active Personnel</div>
            <div style={{ fontSize: 18, fontWeight: 700, marginTop: 2 }}>{users.length}</div>
          </div>
          <div style={{ padding: '8px 12px', borderRadius: 6, background: 'var(--color-muted)', border: '1px solid var(--color-border)' }}>
            <div style={{ fontSize: 11, color: '#8b5cf6', fontWeight: 600 }}>Administrators</div>
            <div style={{ fontSize: 18, fontWeight: 700, marginTop: 2, color: '#8b5cf6' }}>{adminCount}</div>
          </div>
          <div style={{ padding: '8px 12px', borderRadius: 6, background: 'var(--color-muted)', border: '1px solid var(--color-border)' }}>
            <div style={{ fontSize: 11, color: '#f59e0b', fontWeight: 600 }}>Managers</div>
            <div style={{ fontSize: 18, fontWeight: 700, marginTop: 2, color: '#f59e0b' }}>{managerCount}</div>
          </div>
          <div style={{ padding: '8px 12px', borderRadius: 6, background: 'var(--color-muted)', border: '1px solid var(--color-border)' }}>
            <div style={{ fontSize: 11, color: '#38bdf8', fontWeight: 600 }}>Hiring In Pipeline</div>
            <div style={{ fontSize: 18, fontWeight: 700, marginTop: 2, color: '#38bdf8' }}>{pendingHiringCount}</div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 24px 0',
            borderBottom: '1px solid var(--color-border)',
            background: 'var(--color-card)',
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('USERS')}
            style={{
              padding: '8px 16px',
              fontSize: 13,
              fontWeight: 600,
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'USERS' ? '2px solid hsl(var(--primary))' : '2px solid transparent',
              color: activeTab === 'USERS' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <Users size={15} />
            Assigned Personnel ({users.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('HIRING')}
            style={{
              padding: '8px 16px',
              fontSize: 13,
              fontWeight: 600,
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'HIRING' ? '2px solid #8b5cf6' : '2px solid transparent',
              color: activeTab === 'HIRING' ? '#8b5cf6' : 'var(--color-muted-foreground)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <ShieldCheck size={15} />
            Leader Hiring & Verification ({hiringApplicants.length})
            {pendingHiringCount > 0 && (
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  padding: '1px 6px',
                  borderRadius: 999,
                  background: 'color-mix(in srgb, #8b5cf6 20%, transparent)',
                  color: '#8b5cf6',
                }}
              >
                {pendingHiringCount} pending
              </span>
            )}
          </button>
        </div>

        {/* ─── TAB 1: ASSIGNED USERS ────────────────────────────────────────── */}
        {activeTab === 'USERS' && (
          <>
            {/* Search & Filter Toolbar */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '12px 24px',
                borderBottom: '1px solid var(--color-border)',
              }}
            >
              <div style={{ position: 'relative', flex: 1, maxWidth: 360 }}>
                <Search
                  size={14}
                  style={{
                    position: 'absolute',
                    left: 10,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--color-muted-foreground)',
                  }}
                />
                <input
                  type="text"
                  placeholder="Search by name, email, or phone..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="input input-sm"
                  style={{ width: '100%', paddingLeft: 32, fontSize: 12 }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Role:</span>
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as any)}
                  className="input input-sm"
                  style={{ fontSize: 12, padding: '4px 8px' }}
                >
                  <option value="ALL">All Roles ({users.length})</option>
                  <option value="ADMIN">Administrator ({adminCount})</option>
                  <option value="MANAGER">Manager ({managerCount})</option>
                  <option value="EMPLOYEE">Employee ({employeeCount})</option>
                </select>
              </div>
            </div>

            {/* Users Content Area */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '16px 24px' }}>
              {isLoading ? (
                <div style={{ padding: 40, textAlign: 'center' }}>
                  <LoadingState />
                </div>
              ) : isError ? (
                <div style={{ padding: 40, textAlign: 'center', color: '#ef4444' }}>
                  <AlertCircle size={32} style={{ margin: '0 auto 12px' }} />
                  <div>Failed to load users for this branch.</div>
                  <button onClick={() => refetch()} className="btn btn-secondary btn-sm" style={{ marginTop: 12 }}>
                    Retry
                  </button>
                </div>
              ) : users.length === 0 ? (
                <div style={{ padding: '40px 20px', textAlign: 'center' }}>
                  <EmptyState
                    title="No Branch Users Found"
                    description={
                      search
                        ? `No branch users match "${search}". Try clearing your search query.`
                        : `No users are assigned to ${branch.name} yet. Click "Hire Leader / Add User" to get started.`
                    }
                  />
                  {!search && (
                    <button
                      onClick={() => setIsAddUserOpen(true)}
                      className="btn btn-primary btn-sm"
                      style={{ marginTop: 16 }}
                    >
                      <UserPlus size={14} /> Hire Leader / Add User
                    </button>
                  )}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {users.map((user) => (
                    <div
                      key={user.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '12px 16px',
                        borderRadius: 8,
                        background: 'var(--color-card)',
                        border: '1px solid var(--color-border)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                        <div
                          style={{
                            width: 38,
                            height: 38,
                            borderRadius: '50%',
                            background:
                              user.roleCode === 'ADMIN'
                                ? 'color-mix(in srgb, #8b5cf6 15%, transparent)'
                                : user.roleCode === 'MANAGER'
                                ? 'color-mix(in srgb, #f59e0b 15%, transparent)'
                                : 'color-mix(in srgb, #10b981 15%, transparent)',
                            color:
                              user.roleCode === 'ADMIN'
                                ? '#8b5cf6'
                                : user.roleCode === 'MANAGER'
                                ? '#f59e0b'
                                : '#10b981',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 700,
                            fontSize: 14,
                          }}
                        >
                          {user.name.charAt(0).toUpperCase()}
                        </div>

                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ fontWeight: 600, fontSize: 13 }}>{user.name}</span>
                            <span
                              style={{
                                padding: '2px 8px',
                                borderRadius: 999,
                                fontSize: 10,
                                fontWeight: 700,
                                background:
                                  user.roleCode === 'ADMIN'
                                    ? 'color-mix(in srgb, #8b5cf6 15%, transparent)'
                                    : user.roleCode === 'MANAGER'
                                    ? 'color-mix(in srgb, #f59e0b 15%, transparent)'
                                    : 'color-mix(in srgb, #10b981 15%, transparent)',
                                color:
                                  user.roleCode === 'ADMIN'
                                    ? '#8b5cf6'
                                    : user.roleCode === 'MANAGER'
                                    ? '#f59e0b'
                                    : '#10b981',
                              }}
                            >
                              {user.roleName}
                            </span>

                            {user.status === 'PENDING_SETUP' ? (
                              <span
                                style={{
                                  padding: '2px 6px',
                                  borderRadius: 4,
                                  fontSize: 10,
                                  fontWeight: 600,
                                  background: 'color-mix(in srgb, #f59e0b 15%, transparent)',
                                  color: '#f59e0b',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 4,
                                }}
                              >
                                <Clock size={10} /> Pending Setup
                              </span>
                            ) : (
                              <span
                                style={{
                                  padding: '2px 6px',
                                  borderRadius: 4,
                                  fontSize: 10,
                                  fontWeight: 600,
                                  background: 'color-mix(in srgb, #22c55e 15%, transparent)',
                                  color: '#22c55e',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 4,
                                }}
                              >
                                <Check size={10} /> Active
                              </span>
                            )}
                          </div>

                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 14,
                              marginTop: 4,
                              fontSize: 11,
                              color: 'var(--color-muted-foreground)',
                            }}
                          >
                            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              <Mail size={12} /> {user.email}
                            </span>
                            {user.phone && (
                              <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                <Phone size={12} /> {user.phone}
                              </span>
                            )}
                            <span>Assigned: {new Date(user.assignedAt).toLocaleDateString()}</span>
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {user.mustSetPassword && (
                          <button
                            onClick={() => handleResendUserInvite(user)}
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: 11, padding: '4px 10px' }}
                            title="Resend password setup link"
                          >
                            <RotateCcw size={12} /> Resend Invite
                          </button>
                        )}

                        <button
                          onClick={() => setUserToChangeRole(user)}
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 11, padding: '4px 10px' }}
                        >
                          Change Role
                        </button>

                        <button
                          onClick={() => setUserToRevoke(user)}
                          className="btn btn-ghost btn-sm"
                          style={{ padding: 6, color: '#ef4444' }}
                          title="Revoke branch access"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* ─── TAB 2: LEADER HIRING PIPELINE ───────────────────────────────── */}
        {activeTab === 'HIRING' && (
          <div style={{ flex: 1, overflowY: 'auto', padding: '16px 24px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 16,
              }}
            >
              <div>
                <h4 style={{ margin: 0, fontSize: 14, fontWeight: 700 }}>
                  Administrator & Manager Verification Pipeline
                </h4>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  Invited leaders submit password, bank details, and all 6 required identity/employment documents
                </p>
              </div>

              <button
                onClick={() => setIsAddUserOpen(true)}
                className="btn btn-primary btn-sm"
                style={{ fontSize: 12, padding: '6px 14px' }}
              >
                <UserPlus size={14} /> Hire Administrator / Manager
              </button>
            </div>

            {isHiringLoading ? (
              <div style={{ padding: 40, textAlign: 'center' }}>
                <LoadingState />
              </div>
            ) : hiringApplicants.length === 0 ? (
              <div style={{ padding: '40px 20px', textAlign: 'center' }}>
                <EmptyState
                  title="No Leader Hiring Applications"
                  description="No Branch Administrator or Manager applications are currently in onboarding for this branch. Click 'Hire Administrator / Manager' to invite a branch leader."
                />
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {hiringApplicants.map((applicant) => (
                  <div
                    key={applicant.id}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 12,
                      padding: 16,
                      borderRadius: 8,
                      background: 'var(--color-card)',
                      border: '1px solid var(--color-border)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: '50%',
                            background:
                              applicant.roleCode === 'ADMIN'
                                ? 'color-mix(in srgb, #8b5cf6 20%, transparent)'
                                : 'color-mix(in srgb, #f59e0b 20%, transparent)',
                            color: applicant.roleCode === 'ADMIN' ? '#8b5cf6' : '#f59e0b',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 700,
                            fontSize: 15,
                          }}
                        >
                          {applicant.name.charAt(0).toUpperCase()}
                        </div>

                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ fontWeight: 700, fontSize: 14 }}>{applicant.name}</span>
                            <span
                              style={{
                                padding: '2px 8px',
                                borderRadius: 999,
                                fontSize: 11,
                                fontWeight: 700,
                                background:
                                  applicant.roleCode === 'ADMIN'
                                    ? 'color-mix(in srgb, #8b5cf6 15%, transparent)'
                                    : 'color-mix(in srgb, #f59e0b 15%, transparent)',
                                color: applicant.roleCode === 'ADMIN' ? '#8b5cf6' : '#f59e0b',
                              }}
                            >
                              {applicant.designation}
                            </span>

                            {/* Lifecycle Badge */}
                            {applicant.status === 'HIRED' ? (
                              <span
                                style={{
                                  padding: '2px 8px',
                                  borderRadius: 4,
                                  fontSize: 10,
                                  fontWeight: 700,
                                  background: 'color-mix(in srgb, #22c55e 15%, transparent)',
                                  color: '#22c55e',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 4,
                                }}
                              >
                                <BadgeCheck size={12} /> Hired & Active
                              </span>
                            ) : applicant.status === 'VERIFIED' ? (
                              <span
                                style={{
                                  padding: '2px 8px',
                                  borderRadius: 4,
                                  fontSize: 10,
                                  fontWeight: 700,
                                  background: 'color-mix(in srgb, #38bdf8 15%, transparent)',
                                  color: '#38bdf8',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 4,
                                }}
                              >
                                <CheckCircle2 size={12} /> Verified (Ready for Final Activation)
                              </span>
                            ) : applicant.status === 'SUBMITTED' ? (
                              <span
                                style={{
                                  padding: '2px 8px',
                                  borderRadius: 4,
                                  fontSize: 10,
                                  fontWeight: 700,
                                  background: 'color-mix(in srgb, #f59e0b 15%, transparent)',
                                  color: '#f59e0b',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 4,
                                }}
                              >
                                <Clock size={12} /> Submitted (Under Review)
                              </span>
                            ) : applicant.status === 'CORRECTION_REQUIRED' ? (
                              <span
                                style={{
                                  padding: '2px 8px',
                                  borderRadius: 4,
                                  fontSize: 10,
                                  fontWeight: 700,
                                  background: 'color-mix(in srgb, #ec4899 15%, transparent)',
                                  color: '#ec4899',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 4,
                                }}
                              >
                                <AlertCircle size={12} /> Corrections Requested
                              </span>
                            ) : (
                              <span
                                style={{
                                  padding: '2px 8px',
                                  borderRadius: 4,
                                  fontSize: 10,
                                  fontWeight: 700,
                                  background: 'color-mix(in srgb, #94a3b8 15%, transparent)',
                                  color: '#94a3b8',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 4,
                                }}
                              >
                                <Clock size={12} /> Onboarding In Progress
                              </span>
                            )}
                          </div>

                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 14,
                              marginTop: 4,
                              fontSize: 12,
                              color: 'var(--color-muted-foreground)',
                            }}
                          >
                            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              <Mail size={12} /> {applicant.email}
                            </span>
                            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              <Phone size={12} /> {applicant.phone}
                            </span>
                            <span>Invited: {new Date(applicant.createdAt).toLocaleDateString()}</span>
                          </div>
                        </div>
                      </div>

                      {/* Action buttons */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {applicant.inviteUrl && (
                          <button
                            onClick={() => handleCopyLink(applicant.inviteUrl!)}
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: 11, padding: '4px 10px' }}
                            title="Copy single-use onboarding portal link"
                          >
                            <Copy size={12} /> Copy Link
                          </button>
                        )}

                        {applicant.status !== 'HIRED' && (
                          <button
                            onClick={() => handleResendLeaderInvite(applicant)}
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: 11, padding: '4px 10px' }}
                            title="Resend invitation link via Email & WhatsApp"
                          >
                            <RotateCcw size={12} /> Resend Invite
                          </button>
                        )}

                        <button
                          onClick={() => setApplicantToReview(applicant)}
                          className="btn btn-primary btn-sm"
                          style={{ fontSize: 11, padding: '4px 12px' }}
                        >
                          <FileText size={12} /> Review Documents ({applicant.approvedDocumentsCount}/6)
                        </button>

                        {applicant.status === 'VERIFIED' && (
                          <button
                            onClick={() => handleFinalizeLeaderHire(applicant)}
                            className="btn btn-sm"
                            style={{
                              fontSize: 11,
                              padding: '4px 12px',
                              background: '#22c55e',
                              color: '#fff',
                              border: 'none',
                            }}
                          >
                            <BadgeCheck size={12} /> Activate Account
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Progress & Delivery Status Strip */}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(4, 1fr)',
                        gap: 10,
                        padding: 10,
                        borderRadius: 6,
                        background: 'var(--color-muted)',
                        fontSize: 11,
                      }}
                    >
                      <div>
                        <div style={{ color: 'var(--color-muted-foreground)' }}>Email Invitation</div>
                        <div style={{ fontWeight: 600, marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                          {applicant.emailDeliveryStatus === 'SENT' ? (
                            <span style={{ color: '#22c55e' }}>✓ Sent via SMTP</span>
                          ) : applicant.emailDeliveryStatus === 'FAILED' ? (
                            <span style={{ color: '#ef4444' }}>✕ Delivery Failed</span>
                          ) : (
                            <span style={{ color: '#f59e0b' }}>{applicant.emailDeliveryStatus}</span>
                          )}
                        </div>
                      </div>

                      <div>
                        <div style={{ color: 'var(--color-muted-foreground)' }}>WhatsApp Invitation</div>
                        <div style={{ fontWeight: 600, marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                          {applicant.whatsappDeliveryStatus === 'SENT' ? (
                            <span style={{ color: '#22c55e' }}>✓ Sent via Twilio</span>
                          ) : applicant.whatsappDeliveryStatus === 'TRIAL_NOT_CONFIGURED' ? (
                            <span style={{ color: '#f59e0b' }}>⚠️ Trial Not Configured</span>
                          ) : applicant.whatsappDeliveryStatus === 'SANDBOX_RECIPIENT_REQUIRED' ? (
                            <span style={{ color: '#f59e0b' }}>⚠️ Sandbox Join Required</span>
                          ) : (
                            <span style={{ color: '#94a3b8' }}>{applicant.whatsappDeliveryStatus}</span>
                          )}
                        </div>
                      </div>

                      <div>
                        <div style={{ color: 'var(--color-muted-foreground)' }}>Password & Profile</div>
                        <div style={{ fontWeight: 600, marginTop: 2 }}>
                          {applicant.passwordSet ? (
                            <span style={{ color: '#22c55e' }}>✓ Password Configured</span>
                          ) : (
                            <span style={{ color: '#94a3b8' }}>Pending Setup</span>
                          )}
                        </div>
                      </div>

                      <div>
                        <div style={{ color: 'var(--color-muted-foreground)' }}>Documents Verification</div>
                        <div style={{ fontWeight: 600, marginTop: 2 }}>
                          <span
                            style={{
                              color: applicant.allDocumentsApproved ? '#22c55e' : '#f59e0b',
                            }}
                          >
                            {applicant.approvedDocumentsCount} of 6 Documents Approved
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ─── Sub-Modal: Add / Hire Leader Modal ────────────────────────────────── */}
      {isAddUserOpen && (
        <AddBranchUserModal
          branch={branch}
          onClose={() => setIsAddUserOpen(false)}
          onSuccess={() => {
            refetch()
            refetchHiring()
          }}
        />
      )}

      {/* ─── Sub-Modal: Change Role ─────────────────────────────────────────── */}
      {userToChangeRole && (
        <ChangeRoleModal
          branch={branch}
          user={userToChangeRole}
          onClose={() => setUserToChangeRole(null)}
          onSuccess={async (newRole) => {
            await updateRoleMutation.mutateAsync({
              branchId: branch.id,
              userId: userToChangeRole.userId,
              payload: { role: newRole },
            })
            toast.success(`Role for ${userToChangeRole.name} updated to ${newRole}.`)
            setUserToChangeRole(null)
            refetch()
          }}
        />
      )}

      {/* ─── Sub-Modal: Confirm Revoke Access ───────────────────────────────── */}
      {userToRevoke && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 110,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(0,0,0,0.6)',
            padding: 16,
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 420,
              background: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              borderRadius: 10,
              padding: 24,
              boxShadow: '0 20px 25px -5px rgba(0,0,0,0.4)',
            }}
          >
            <h4 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 700, color: '#ef4444' }}>
              Revoke Branch Access?
            </h4>
            <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--color-muted-foreground)' }}>
              Are you sure you want to remove <strong>{userToRevoke.name}</strong> ({userToRevoke.roleName}) from{' '}
              <strong>{branch.name}</strong>? They will no longer have access to this store branch.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                onClick={() => setUserToRevoke(null)}
                className="btn btn-secondary btn-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRevoke}
                disabled={revokeMutation.isPending}
                className="btn btn-sm"
                style={{ background: '#ef4444', color: '#fff', border: 'none' }}
              >
                {revokeMutation.isPending ? 'Revoking...' : 'Yes, Revoke Access'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Sub-Modal: Document Review Modal ─────────────────────────────────── */}
      {applicantToReview && (
        <LeaderDocumentReviewModal
          branch={branch}
          applicant={applicantToReview}
          onClose={() => setApplicantToReview(null)}
          onSuccess={() => {
            refetchHiring()
            refetch()
          }}
        />
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Sub-Component: Add / Hire Branch User Modal (Dedicated Leader Hiring)
// ─────────────────────────────────────────────────────────────────────────────

interface AddBranchUserModalProps {
  branch: Branch
  onClose: () => void
  onSuccess: () => void
}

function AddBranchUserModal({ branch, onClose, onSuccess }: AddBranchUserModalProps) {
  // Mode: 'LEADER_HIRING' | 'EXISTING_ASSIGN'
  const [mode, setMode] = useState<'LEADER_HIRING' | 'EXISTING_ASSIGN'>('LEADER_HIRING')

  // Leader hiring form state
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [designation, setDesignation] = useState<'Branch Administrator' | 'Branch Manager'>('Branch Administrator')
  const [isReviewScreen, setIsReviewScreen] = useState(false)

  // Direct user add state (for existing assign mode)
  const [assignRole, setAssignRole] = useState<'ADMIN' | 'MANAGER' | 'EMPLOYEE'>('MANAGER')

  // Results state
  const [leaderResult, setLeaderResult] = useState<any | null>(null)
  const [directResult, setDirectResult] = useState<any | null>(null)
  const [copied, setCopied] = useState(false)

  const hireMutation = useHireBranchLeader()
  const addDirectMutation = useAddBranchUser()

  const handleNextToReview = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !email.trim() || !phone.trim()) {
      toast.error('Please complete all required fields.')
      return
    }
    setIsReviewScreen(true)
  }

  const handleSendLeaderInvite = async () => {
    try {
      const res = await hireMutation.mutateAsync({
        branchId: branch.id,
        payload: {
          name: name.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          designation,
        },
      })
      setLeaderResult(res)
      toast.success(`Invitation dispatched to ${name.trim()} for ${designation}!`)
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to dispatch leader invitation.')
    }
  }

  const handleDirectSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const res = await addDirectMutation.mutateAsync({
        branchId: branch.id,
        payload: {
          name: name.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim() || undefined,
          role: assignRole,
        },
      })
      if (res.isNewAccount && res.inviteUrl) {
        setDirectResult(res)
        toast.success(`Account created! Invitation link generated for ${name.trim()}.`)
      } else {
        toast.success(`User ${email.trim()} assigned to ${branch.name}!`)
        onSuccess()
        onClose()
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to assign user to branch.')
    }
  }

  const handleCopyLink = async (url: string) => {
    const fullUrl = url.startsWith('http') ? url : `${window.location.origin}${url}`
    try {
      await navigator.clipboard.writeText(fullUrl)
      setCopied(true)
      toast.success('Invitation link copied!')
      setTimeout(() => setCopied(false), 3000)
    } catch {
      toast.error('Failed to copy. Please select and copy link manually.')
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
        background: 'rgba(0,0,0,0.6)',
        backdropFilter: 'blur(3px)',
        padding: 16,
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 560,
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 12,
          padding: 24,
          boxShadow: '0 20px 30px -10px rgba(0,0,0,0.4)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
              {leaderResult || directResult
                ? 'Invitation Link Dispatched'
                : isReviewScreen
                ? 'Review & Confirm Invitation'
                : 'Hire Branch Leader / Add User'}
            </h3>
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
              Store Branch: <strong>{branch.name}</strong> ({branch.code})
            </div>
          </div>
          <button
            onClick={() => {
              if (leaderResult || directResult) onSuccess()
              onClose()
            }}
            className="btn btn-ghost btn-sm"
            style={{ padding: 6 }}
          >
            <X size={16} />
          </button>
        </div>

        {/* ── RESULT SCREEN ───────────────────────────────────────────────── */}
        {leaderResult ? (
          <div>
            <div
              style={{
                padding: 16,
                borderRadius: 8,
                background: 'color-mix(in srgb, #22c55e 10%, transparent)',
                border: '1px solid color-mix(in srgb, #22c55e 25%, transparent)',
                marginBottom: 16,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#22c55e', fontWeight: 600, fontSize: 13 }}>
                <CheckCircle2 size={16} />
                Invitation Dispatched Successfully
              </div>
              <p style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--color-foreground)' }}>
                Invitation link for <strong>{leaderResult.candidate.name}</strong> ({leaderResult.candidate.designation}) has been dispatched:
              </p>

              {/* Delivery diagnostic badges */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11 }}>
                  <Mail size={13} style={{ color: '#22c55e' }} />
                  <span>Email:</span>
                  <strong>
                    {leaderResult.delivery.email.status === 'SENT' ? (
                      <span style={{ color: '#22c55e' }}>Sent via SMTP</span>
                    ) : (
                      <span style={{ color: '#f59e0b' }}>{leaderResult.delivery.email.status}</span>
                    )}
                  </strong>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11 }}>
                  <Phone size={13} style={{ color: '#38bdf8' }} />
                  <span>WhatsApp:</span>
                  <strong>
                    {leaderResult.delivery.whatsapp.status === 'SENT' ? (
                      <span style={{ color: '#22c55e' }}>Sent via Twilio</span>
                    ) : leaderResult.delivery.whatsapp.status === 'TRIAL_NOT_CONFIGURED' ? (
                      <span style={{ color: '#f59e0b' }}>Trial Provider Not Configured (Requires TWILIO credentials)</span>
                    ) : (
                      <span style={{ color: '#f59e0b' }}>{leaderResult.delivery.whatsapp.status}</span>
                    )}
                  </strong>
                </div>
              </div>

              {/* Secure link */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  marginTop: 14,
                  padding: '8px 10px',
                  background: 'var(--color-background)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 6,
                }}
              >
                <input
                  type="text"
                  readOnly
                  value={`${window.location.origin}${leaderResult.inviteUrl}`}
                  style={{
                    flex: 1,
                    background: 'none',
                    border: 'none',
                    fontSize: 11,
                    color: 'var(--color-foreground)',
                    fontFamily: 'monospace',
                    outline: 'none',
                  }}
                />
                <button
                  onClick={() => handleCopyLink(leaderResult.inviteUrl)}
                  className="btn btn-primary btn-sm"
                  style={{ fontSize: 11, padding: '4px 10px' }}
                >
                  {copied ? <Check size={12} /> : <Copy size={12} />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                onClick={() => {
                  onSuccess()
                  onClose()
                }}
                className="btn btn-primary btn-sm"
              >
                Done
              </button>
            </div>
          </div>
        ) : directResult ? (
          <div>
            <div
              style={{
                padding: 16,
                borderRadius: 8,
                background: 'color-mix(in srgb, #22c55e 10%, transparent)',
                border: '1px solid color-mix(in srgb, #22c55e 25%, transparent)',
                marginBottom: 16,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#22c55e', fontWeight: 600, fontSize: 13 }}>
                <Check size={16} />
                User Account Provisioned
              </div>
              <p style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--color-foreground)' }}>
                Share this secure password setup link with the new branch user:
              </p>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  marginTop: 12,
                  padding: '8px 10px',
                  background: 'var(--color-background)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 6,
                }}
              >
                <input
                  type="text"
                  readOnly
                  value={`${window.location.origin}${directResult.inviteUrl}`}
                  style={{
                    flex: 1,
                    background: 'none',
                    border: 'none',
                    fontSize: 11,
                    color: 'var(--color-foreground)',
                    fontFamily: 'monospace',
                    outline: 'none',
                  }}
                />
                <button
                  onClick={() => handleCopyLink(directResult.inviteUrl)}
                  className="btn btn-primary btn-sm"
                  style={{ fontSize: 11, padding: '4px 10px' }}
                >
                  {copied ? <Check size={12} /> : <Copy size={12} />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                onClick={() => {
                  onSuccess()
                  onClose()
                }}
                className="btn btn-primary btn-sm"
              >
                Done
              </button>
            </div>
          </div>
        ) : isReviewScreen ? (
          /* ── STEP 2: REVIEW DETAILS SCREEN ──────────────────────────────── */
          <div>
            <div
              style={{
                padding: 14,
                borderRadius: 8,
                background: 'var(--color-muted)',
                border: '1px solid var(--color-border)',
                marginBottom: 16,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                fontSize: 13,
              }}
            >
              <div>
                <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>Candidate Name:</span>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{name.trim()}</div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>Email Address:</span>
                  <div style={{ fontWeight: 600 }}>{email.trim().toLowerCase()}</div>
                </div>

                <div>
                  <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>WhatsApp Phone:</span>
                  <div style={{ fontWeight: 600 }}>{phone.trim()}</div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>Store Branch:</span>
                  <div style={{ fontWeight: 600 }}>
                    {branch.name} ({branch.code})
                  </div>
                </div>

                <div>
                  <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>Hired Position:</span>
                  <div style={{ fontWeight: 700, color: designation === 'Branch Administrator' ? '#8b5cf6' : '#f59e0b' }}>
                    {designation}
                  </div>
                </div>
              </div>
            </div>

            <div
              style={{
                padding: 12,
                borderRadius: 6,
                background: 'color-mix(in srgb, #38bdf8 8%, transparent)',
                border: '1px solid color-mix(in srgb, #38bdf8 20%, transparent)',
                fontSize: 12,
                color: 'var(--color-foreground)',
                marginBottom: 20,
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
              }}
            >
              <Send size={15} style={{ color: '#38bdf8', marginTop: 2, flexShrink: 0 }} />
              <div>
                <strong>Invitation Link Dispatch:</strong> Clicking below will dispatch invitation links via Email (SMTP) and WhatsApp (Twilio).
                The candidate will open the secure portal to set their password, submit bank details, and upload all 6 required identity documents.
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                onClick={() => setIsReviewScreen(false)}
                className="btn btn-secondary btn-sm"
              >
                Back to Edit
              </button>
              <button
                type="button"
                onClick={handleSendLeaderInvite}
                disabled={hireMutation.isPending}
                className="btn btn-primary btn-sm"
              >
                {hireMutation.isPending ? 'Dispatching Invitation...' : 'Send Invitation & Dispatch Links'}
              </button>
            </div>
          </div>
        ) : (
          /* ── STEP 1: HIRING FORM ─────────────────────────────────────────── */
          <div>
            {/* Mode Selector */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 8,
                marginBottom: 16,
                padding: 4,
                borderRadius: 8,
                background: 'var(--color-muted)',
              }}
            >
              <button
                type="button"
                onClick={() => setMode('LEADER_HIRING')}
                style={{
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: 'none',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: mode === 'LEADER_HIRING' ? 'var(--color-card)' : 'transparent',
                  color: mode === 'LEADER_HIRING' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                  boxShadow: mode === 'LEADER_HIRING' ? '0 1px 3px rgba(0,0,0,0.2)' : 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                <ShieldCheck size={14} /> Hire Leader (Full Onboarding)
              </button>

              <button
                type="button"
                onClick={() => setMode('EXISTING_ASSIGN')}
                style={{
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: 'none',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: mode === 'EXISTING_ASSIGN' ? 'var(--color-card)' : 'transparent',
                  color: mode === 'EXISTING_ASSIGN' ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
                  boxShadow: mode === 'EXISTING_ASSIGN' ? '0 1px 3px rgba(0,0,0,0.2)' : 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                <Users size={14} /> Assign Existing / Direct Invite
              </button>
            </div>

            {mode === 'LEADER_HIRING' ? (
              <form onSubmit={handleNextToReview}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {/* Branch (Preselected) */}
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                      Store Branch (Preselected)
                    </label>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '8px 12px',
                        borderRadius: 6,
                        background: 'var(--color-muted)',
                        border: '1px solid var(--color-border)',
                        fontSize: 13,
                        color: 'var(--color-foreground)',
                      }}
                    >
                      <Building2 size={14} style={{ color: 'hsl(var(--primary))' }} />
                      <span style={{ fontWeight: 600 }}>{branch.name}</span>
                      <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>({branch.code})</span>
                    </div>
                  </div>

                  {/* Full Name */}
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                      Full Name <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Anandha Krishnan"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="input input-sm"
                      style={{ width: '100%', fontSize: 13 }}
                    />
                  </div>

                  {/* Email Address */}
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                      Email Address <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="anand.k@jewelos.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="input input-sm"
                      style={{ width: '100%', fontSize: 13 }}
                    />
                  </div>

                  {/* WhatsApp Phone */}
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                      WhatsApp-Enabled Phone Number (with Country Code) <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="+91 9876543210"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="input input-sm"
                      style={{ width: '100%', fontSize: 13 }}
                    />
                    <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2, display: 'block' }}>
                      Required for invitation delivery via WhatsApp and phone OTP verification.
                    </span>
                  </div>

                  {/* Designation Selector */}
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                      Hired Leadership Designation <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      <label
                        style={{
                          border: `1px solid ${designation === 'Branch Administrator' ? '#8b5cf6' : 'var(--color-border)'}`,
                          borderRadius: 8,
                          padding: 12,
                          cursor: 'pointer',
                          background:
                            designation === 'Branch Administrator'
                              ? 'color-mix(in srgb, #8b5cf6 8%, transparent)'
                              : 'var(--color-card)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <input
                            type="radio"
                            name="designation"
                            value="Branch Administrator"
                            checked={designation === 'Branch Administrator'}
                            onChange={() => setDesignation('Branch Administrator')}
                          />
                          <span style={{ fontSize: 13, fontWeight: 700, color: '#8b5cf6' }}>Branch Administrator</span>
                        </div>
                        <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', lineHeight: 1.3 }}>
                          Full branch administrative permissions, staff onboarding & user management
                        </span>
                      </label>

                      <label
                        style={{
                          border: `1px solid ${designation === 'Branch Manager' ? '#f59e0b' : 'var(--color-border)'}`,
                          borderRadius: 8,
                          padding: 12,
                          cursor: 'pointer',
                          background:
                            designation === 'Branch Manager'
                              ? 'color-mix(in srgb, #f59e0b 8%, transparent)'
                              : 'var(--color-card)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <input
                            type="radio"
                            name="designation"
                            value="Branch Manager"
                            checked={designation === 'Branch Manager'}
                            onChange={() => setDesignation('Branch Manager')}
                          />
                          <span style={{ fontSize: 13, fontWeight: 700, color: '#f59e0b' }}>Branch Manager</span>
                        </div>
                        <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', lineHeight: 1.3 }}>
                          Store operations, inter-branch stock fulfillment, inventory management
                        </span>
                      </label>
                    </div>
                  </div>

                  {/* Notice */}
                  <div
                    style={{
                      padding: 10,
                      borderRadius: 6,
                      background: 'var(--color-muted)',
                      fontSize: 11,
                      color: 'var(--color-muted-foreground)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <ShieldCheck size={14} style={{ color: 'hsl(var(--primary))' }} />
                    <span>
                      The invited leader will set their own password and upload the 6 mandatory verification documents (Passport Photo, Aadhaar Front/Back, PAN Front/Back, Bank Cheque/Book).
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
                  <button type="button" onClick={onClose} className="btn btn-secondary btn-sm">
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!name.trim() || !email.trim() || !phone.trim()}
                    className="btn btn-primary btn-sm"
                  >
                    Review Invitation Details
                  </button>
                </div>
              </form>
            ) : (
              /* Direct Assign form */
              <form onSubmit={handleDirectSubmit}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                      Full Name <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Staff Member"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="input input-sm"
                      style={{ width: '100%', fontSize: 13 }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                      Email Address <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="staff@jewelos.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="input input-sm"
                      style={{ width: '100%', fontSize: 13 }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                      Phone (Optional)
                    </label>
                    <input
                      type="tel"
                      placeholder="+91 9876543210"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="input input-sm"
                      style={{ width: '100%', fontSize: 13 }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                      Branch Role <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <select
                      value={assignRole}
                      onChange={(e) => setAssignRole(e.target.value as any)}
                      className="input input-sm"
                      style={{ width: '100%' }}
                    >
                      <option value="ADMIN">Administrator</option>
                      <option value="MANAGER">Manager</option>
                      <option value="EMPLOYEE">Employee</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
                  <button type="button" onClick={onClose} className="btn btn-secondary btn-sm">
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={addDirectMutation.isPending || !name.trim() || !email.trim()}
                    className="btn btn-primary btn-sm"
                  >
                    {addDirectMutation.isPending ? 'Assigning...' : 'Assign User'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Sub-Component: Document Review & Approval Modal
// ─────────────────────────────────────────────────────────────────────────────

interface LeaderDocumentReviewModalProps {
  branch: Branch
  applicant: BranchLeaderApplicant
  onClose: () => void
  onSuccess: () => void
}

function LeaderDocumentReviewModal({
  branch,
  applicant,
  onClose,
  onSuccess,
}: LeaderDocumentReviewModalProps) {
  const [rejectingDocId, setRejectingDocId] = useState<string | null>(null)
  const [rejectionReason, setRejectionReason] = useState('')
  const [reviewReason, setReviewReason] = useState('')

  const verifyDocMutation = useVerifyBranchLeaderDocument()
  const reviewLeaderMutation = useReviewBranchLeader()
  const finalizeHireMutation = useFinalizeBranchLeaderHire()

  const handleApproveDoc = async (docId: string) => {
    try {
      await verifyDocMutation.mutateAsync({
        branchId: branch.id,
        onboardingId: applicant.id,
        docId,
        payload: { action: 'APPROVE' },
      })
      toast.success('Document approved successfully.')
      onSuccess()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to approve document.')
    }
  }

  const handleRejectDoc = async () => {
    if (!rejectingDocId || !rejectionReason.trim()) {
      toast.error('Please enter a rejection reason.')
      return
    }
    try {
      await verifyDocMutation.mutateAsync({
        branchId: branch.id,
        onboardingId: applicant.id,
        docId: rejectingDocId,
        payload: { action: 'REJECT', rejectionReason: rejectionReason.trim() },
      })
      toast.success('Document marked as rejected with reason.')
      setRejectingDocId(null)
      setRejectionReason('')
      onSuccess()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to reject document.')
    }
  }

  const handleRequestCorrections = async () => {
    try {
      await reviewLeaderMutation.mutateAsync({
        branchId: branch.id,
        onboardingId: applicant.id,
        payload: {
          decision: 'CORRECTION_REQUESTED',
          reason: reviewReason.trim() || 'Please re-upload rejected verification documents.',
        },
      })
      toast.success('Correction request dispatched to candidate.')
      onSuccess()
      onClose()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to request corrections.')
    }
  }

  const handleFinalApproval = async () => {
    try {
      await reviewLeaderMutation.mutateAsync({
        branchId: branch.id,
        onboardingId: applicant.id,
        payload: { decision: 'APPROVE' },
      })
      const finalizeRes = await finalizeHireMutation.mutateAsync({
        branchId: branch.id,
        onboardingId: applicant.id,
      })
      toast.success(finalizeRes.message || 'Leader verified and login account activated!')
      onSuccess()
      onClose()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to finalize approval.')
    }
  }

  const handleRejectApplicant = async () => {
    if (!reviewReason.trim()) {
      toast.error('Please provide a reason for rejecting the application.')
      return
    }
    try {
      await reviewLeaderMutation.mutateAsync({
        branchId: branch.id,
        onboardingId: applicant.id,
        payload: { decision: 'REJECT', reason: reviewReason.trim() },
      })
      toast.success('Applicant marked as rejected.')
      onSuccess()
      onClose()
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to reject application.')
    }
  }

  const docs = applicant.documents || []

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 110,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.6)',
        backdropFilter: 'blur(3px)',
        padding: 16,
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 780,
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 12,
          padding: 24,
          boxShadow: '0 20px 30px -10px rgba(0,0,0,0.4)',
          overflow: 'hidden',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
              Review Application — {applicant.name}
            </h3>
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
              Position: <strong>{applicant.designation}</strong> • Branch: <strong>{branch.name}</strong>
            </div>
          </div>
          <button onClick={onClose} className="btn btn-ghost btn-sm" style={{ padding: 6 }}>
            <X size={16} />
          </button>
        </div>

        {/* Content Scrollable Area */}
        <div style={{ flex: 1, overflowY: 'auto', paddingRight: 4 }}>
          {/* Candidate Summary Box */}
          <div
            style={{
              padding: 12,
              borderRadius: 8,
              background: 'var(--color-muted)',
              border: '1px solid var(--color-border)',
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 12,
              fontSize: 12,
              marginBottom: 16,
            }}
          >
            <div>
              <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>Email:</span>
              <div style={{ fontWeight: 600 }}>{applicant.email}</div>
            </div>
            <div>
              <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>WhatsApp Phone:</span>
              <div style={{ fontWeight: 600 }}>{applicant.phone}</div>
            </div>
            <div>
              <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>Status:</span>
              <div style={{ fontWeight: 700 }}>{applicant.status.replace(/_/g, ' ')}</div>
            </div>
          </div>

          {/* 6 Required Documents Checklist */}
          <h4 style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 700 }}>
            Required Identity & Employment Documents ({applicant.approvedDocumentsCount} of 6 Approved)
          </h4>

          {docs.length === 0 ? (
            <div style={{ padding: 24, textAlign: 'center', color: 'var(--color-muted-foreground)', fontSize: 13 }}>
              Candidate has not uploaded any documents yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
              {docs.map((doc) => (
                <div
                  key={doc.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 14px',
                    borderRadius: 6,
                    background: 'var(--color-card)',
                    border: '1px solid var(--color-border)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <FileText size={18} style={{ color: '#8b5cf6' }} />
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontWeight: 600, fontSize: 13 }}>
                          {doc.documentType.replace(/_/g, ' ')}
                        </span>
                        <span
                          style={{
                            padding: '2px 6px',
                            borderRadius: 4,
                            fontSize: 10,
                            fontWeight: 700,
                            background:
                              doc.status === 'APPROVED'
                                ? 'color-mix(in srgb, #22c55e 15%, transparent)'
                                : doc.status === 'REJECTED'
                                ? 'color-mix(in srgb, #ef4444 15%, transparent)'
                                : 'color-mix(in srgb, #f59e0b 15%, transparent)',
                            color:
                              doc.status === 'APPROVED'
                                ? '#22c55e'
                                : doc.status === 'REJECTED'
                                ? '#ef4444'
                                : '#f59e0b',
                          }}
                        >
                          {doc.status}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                        {doc.fileName} • {Math.round(doc.fileSize / 1024)} KB
                        {doc.rejectionReason && (
                          <span style={{ color: '#ef4444', marginLeft: 8 }}>
                            Reason: {doc.rejectionReason}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <a
                      href={`/api/v1/employees/onboarding/${applicant.id}/documents/${doc.id}/file`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: 11, padding: '4px 8px' }}
                    >
                      <Eye size={12} /> View File
                    </a>

                    {doc.status !== 'APPROVED' && (
                      <button
                        onClick={() => handleApproveDoc(doc.id)}
                        disabled={verifyDocMutation.isPending}
                        className="btn btn-sm"
                        style={{
                          fontSize: 11,
                          padding: '4px 10px',
                          background: '#22c55e',
                          color: '#fff',
                          border: 'none',
                        }}
                      >
                        <Check size={12} /> Approve
                      </button>
                    )}

                    {doc.status !== 'REJECTED' && (
                      <button
                        onClick={() => {
                          setRejectingDocId(doc.id)
                          setRejectionReason('')
                        }}
                        className="btn btn-ghost btn-sm"
                        style={{ fontSize: 11, padding: '4px 8px', color: '#ef4444' }}
                      >
                        Reject
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Rejection Prompt Box if a specific doc is being rejected */}
          {rejectingDocId && (
            <div
              style={{
                padding: 12,
                borderRadius: 8,
                background: 'color-mix(in srgb, #ef4444 10%, transparent)',
                border: '1px solid color-mix(in srgb, #ef4444 30%, transparent)',
                marginBottom: 16,
              }}
            >
              <h5 style={{ margin: '0 0 6px', fontSize: 12, fontWeight: 700, color: '#ef4444' }}>
                Rejection Reason (Required)
              </h5>
              <input
                type="text"
                required
                placeholder="e.g. Image blurry or corners cropped. Please re-upload clear scan."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                className="input input-sm"
                style={{ width: '100%', fontSize: 12, marginBottom: 8 }}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                <button
                  type="button"
                  onClick={() => setRejectingDocId(null)}
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: 11 }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleRejectDoc}
                  disabled={verifyDocMutation.isPending || !rejectionReason.trim()}
                  className="btn btn-sm"
                  style={{ fontSize: 11, background: '#ef4444', color: '#fff', border: 'none' }}
                >
                  Confirm Document Rejection
                </button>
              </div>
            </div>
          )}

          {/* Review Decision Notes */}
          <div style={{ marginTop: 10, marginBottom: 16 }}>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              Reviewer Notes / Correction Guidance (Optional)
            </label>
            <textarea
              rows={2}
              placeholder="Notes for candidate or audit log..."
              value={reviewReason}
              onChange={(e) => setReviewReason(e.target.value)}
              className="input input-sm"
              style={{ width: '100%', fontSize: 12, resize: 'vertical' }}
            />
          </div>
        </div>

        {/* Modal Footer Controls */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingTop: 16,
            borderTop: '1px solid var(--color-border)',
          }}
        >
          <button
            type="button"
            onClick={handleRejectApplicant}
            disabled={reviewLeaderMutation.isPending}
            className="btn btn-ghost btn-sm"
            style={{ color: '#ef4444', fontSize: 12 }}
          >
            Reject Application
          </button>

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              onClick={handleRequestCorrections}
              disabled={reviewLeaderMutation.isPending}
              className="btn btn-secondary btn-sm"
              style={{ fontSize: 12 }}
            >
              Request Document Corrections
            </button>

            <button
              type="button"
              onClick={handleFinalApproval}
              disabled={
                applicant.approvedDocumentsCount < 6 ||
                reviewLeaderMutation.isPending ||
                finalizeHireMutation.isPending
              }
              className="btn btn-primary btn-sm"
              style={{ fontSize: 12 }}
            >
              {applicant.status === 'HIRED'
                ? 'Already Activated'
                : applicant.approvedDocumentsCount < 6
                ? `Approve All 6 Docs First (${applicant.approvedDocumentsCount}/6)`
                : 'Approve & Activate Leader Account'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Sub-Component: Change Role Modal
// ─────────────────────────────────────────────────────────────────────────────

interface ChangeRoleModalProps {
  branch: Branch
  user: BranchUser
  onClose: () => void
  onSuccess: (newRole: 'ADMIN' | 'MANAGER' | 'EMPLOYEE') => Promise<void>
}

function ChangeRoleModal({ branch, user, onClose, onSuccess }: ChangeRoleModalProps) {
  const [selectedRole, setSelectedRole] = useState<'ADMIN' | 'MANAGER' | 'EMPLOYEE'>(
    (user.roleCode as any) || 'EMPLOYEE',
  )
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSave = async () => {
    setIsSubmitting(true)
    try {
      await onSuccess(selectedRole)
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
        zIndex: 110,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.6)',
        padding: 16,
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 420,
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 10,
          padding: 24,
          boxShadow: '0 20px 25px -5px rgba(0,0,0,0.4)',
        }}
      >
        <h4 style={{ margin: '0 0 4px', fontSize: 16, fontWeight: 700 }}>
          Change Role for {user.name}
        </h4>
        <p style={{ margin: '0 0 16px', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
          Branch: {branch.name} ({branch.code})
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20 }}>
          <label
            style={{
              border: `1px solid ${selectedRole === 'ADMIN' ? '#8b5cf6' : 'var(--color-border)'}`,
              borderRadius: 6,
              padding: 10,
              cursor: 'pointer',
              background: selectedRole === 'ADMIN' ? 'color-mix(in srgb, #8b5cf6 8%, transparent)' : 'var(--color-card)',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <input
              type="radio"
              name="changeRole"
              value="ADMIN"
              checked={selectedRole === 'ADMIN'}
              onChange={() => setSelectedRole('ADMIN')}
            />
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#8b5cf6' }}>Administrator</div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Branch admin & user management</div>
            </div>
          </label>

          <label
            style={{
              border: `1px solid ${selectedRole === 'MANAGER' ? '#f59e0b' : 'var(--color-border)'}`,
              borderRadius: 6,
              padding: 10,
              cursor: 'pointer',
              background: selectedRole === 'MANAGER' ? 'color-mix(in srgb, #f59e0b 8%, transparent)' : 'var(--color-card)',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <input
              type="radio"
              name="changeRole"
              value="MANAGER"
              checked={selectedRole === 'MANAGER'}
              onChange={() => setSelectedRole('MANAGER')}
            />
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#f59e0b' }}>Manager</div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Store operations & stock transfers</div>
            </div>
          </label>

          <label
            style={{
              border: `1px solid ${selectedRole === 'EMPLOYEE' ? '#10b981' : 'var(--color-border)'}`,
              borderRadius: 6,
              padding: 10,
              cursor: 'pointer',
              background: selectedRole === 'EMPLOYEE' ? 'color-mix(in srgb, #10b981 8%, transparent)' : 'var(--color-card)',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <input
              type="radio"
              name="changeRole"
              value="EMPLOYEE"
              checked={selectedRole === 'EMPLOYEE'}
              onChange={() => setSelectedRole('EMPLOYEE')}
            />
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#10b981' }}>Employee</div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Standard POS sales & catalog access</div>
            </div>
          </label>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" onClick={onClose} className="btn btn-secondary btn-sm">
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSubmitting}
            className="btn btn-primary btn-sm"
          >
            {isSubmitting ? 'Updating...' : 'Save Role'}
          </button>
        </div>
      </div>
    </div>
  )
}
