import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  Search,
  Bell,
  ChevronDown,
  QrCode,
  Menu,
  Sun,
  Moon,
  Building2,
  Lock,
  Check,
  AlertTriangle,
  Loader2,
} from 'lucide-react'
import { toast } from 'sonner'
import { GoldRateWidget } from '@/components/GoldRateWidget'
import { GlobalSearch, useGlobalSearch } from '@/components/GlobalSearch'
import { NotificationsDropdown } from '@/components/NotificationsDropdown'
import { useTheme } from '@/store/ThemeContext'
import { useNotifications } from '@/store/NotificationContext'
import { useAuth } from '@/store/AuthContext'
import { useBranchContext } from '@/store/BranchContext'

export function Topbar({ onMenuClick }: { onMenuClick?: () => void }) {
  const [branchOpen, setBranchOpen] = useState(false)
  const [branchFilter, setBranchFilter] = useState('')
  const [switching, setSwitching] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)

  const {
    branches,
    activeBranch,
    isOrgAdmin,
    canSwitchBranch,
    hasNoBranch,
    isLoading: branchLoading,
    setActiveBranchId,
  } = useBranchContext()

  const { unreadCount } = useNotifications()
  const { user } = useAuth()
  const { open: searchOpen, setOpen: setSearchOpen } = useGlobalSearch()
  const { theme, setTheme } = useTheme()

  const userInitials = useMemo(() => {
    if (user?.name) {
      return user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    }
    if (user?.firstName) {
      return `${user.firstName[0]}${user.lastName ? user.lastName[0] : ''}`.toUpperCase()
    }
    return 'AD'
  }, [user])

  const cycleTheme = () => {
    setTheme(theme === 'light' ? 'dark' : 'light')
  }

  const filteredBranches = useMemo(() => {
    if (!branchFilter.trim()) return branches
    const q = branchFilter.toLowerCase().trim()
    return branches.filter(
      (b) => b.name.toLowerCase().includes(q) || b.code.toLowerCase().includes(q),
    )
  }, [branches, branchFilter])

  const handleBranchSelect = async (targetBranchId: string) => {
    if (targetBranchId === activeBranch?.id) {
      setBranchOpen(false)
      return
    }

    try {
      setSwitching(true)
      const target = branches.find((b) => b.id === targetBranchId)
      await setActiveBranchId(targetBranchId)
      toast.success(`Active branch switched to ${target?.name || 'selected branch'}`)
      setBranchOpen(false)
      setBranchFilter('')
    } catch (err: any) {
      toast.error(err?.message || 'Failed to switch branch.')
    } finally {
      setSwitching(false)
    }
  }

  return (
    <header className="topbar">
      {/* Mobile Menu Toggle */}
      <div
        className="topbar-icon-btn mobile-menu-btn"
        onClick={onMenuClick}
        style={{ marginRight: 8, display: 'none' }}
      >
        <Menu size={16} />
      </div>

      {/* Global Search */}
      <div
        className="topbar-search"
        role="button"
        tabIndex={0}
        style={{ flex: '0 0 auto', cursor: 'pointer' }}
        onClick={() => setSearchOpen(true)}
      >
        <Search size={12} />
        <span>Search customers, tags, invoices…</span>
        <span className="topbar-kbd">⌘K</span>
      </div>

      {searchOpen && <GlobalSearch onClose={() => setSearchOpen(false)} />}

      <div className="topbar-divider" />

      {/* Branch Selector */}
      <div className="relative" style={{ position: 'relative' }}>
        {branchLoading ? (
          <div
            className="branch-selector"
            style={{ opacity: 0.7, cursor: 'wait' }}
            title="Loading authorized branches..."
          >
            <Loader2 size={12} className="animate-spin" />
            <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
              Loading branch...
            </span>
          </div>
        ) : hasNoBranch ? (
          <div
            className="branch-selector"
            style={{
              borderColor: 'hsl(var(--destructive) / 0.5)',
              background: 'color-mix(in srgb, hsl(var(--destructive)) 10%, transparent)',
              color: 'hsl(var(--destructive))',
            }}
            title="You have no active branch assignments. Please contact your organization administrator."
          >
            <AlertTriangle size={12} />
            <span style={{ fontWeight: 600, fontSize: 11 }}>No Assigned Branch</span>
          </div>
        ) : (
          <div
            className="branch-selector"
            role="button"
            tabIndex={0}
            onClick={() => {
              if (canSwitchBranch) setBranchOpen(!branchOpen)
            }}
            style={{
              cursor: canSwitchBranch ? 'pointer' : 'default',
              userSelect: 'none',
            }}
            title={
              canSwitchBranch
                ? isOrgAdmin
                  ? 'Organization Administrator — click to switch branch'
                  : 'Click to switch between your assigned branches'
                : 'Branch locked — access restricted to your assigned branch'
            }
          >
            <Building2 size={12} style={{ color: 'var(--color-muted-foreground)' }} />
            <span
              style={{
                fontSize: 10,
                color: 'var(--color-muted-foreground)',
                marginRight: 2,
              }}
            >
              Branch:
            </span>
            <span style={{ fontWeight: 600, fontSize: 12 }}>
              {activeBranch?.name || 'Select Branch'}
            </span>
            {activeBranch?.code && (
              <span
                style={{
                  fontSize: 9.5,
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                  padding: '1px 4px',
                  borderRadius: 3,
                  background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)',
                  color: 'hsl(var(--primary))',
                  border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)',
                }}
              >
                {activeBranch.code}
              </span>
            )}
            {isOrgAdmin ? (
              <span
                style={{
                  fontSize: 9,
                  fontWeight: 700,
                  padding: '1px 4px',
                  borderRadius: 3,
                  background: 'hsl(var(--muted))',
                  color: 'hsl(var(--muted-foreground))',
                  marginLeft: 2,
                }}
              >
                ALL
              </span>
            ) : null}

            {canSwitchBranch ? (
              <ChevronDown
                size={11}
                style={{
                  color: 'var(--color-muted-foreground)',
                  marginLeft: 2,
                  transform: branchOpen ? 'rotate(180deg)' : 'none',
                  transition: 'transform 0.15s ease',
                }}
              />
            ) : (
              <Lock
                size={10}
                style={{ color: 'var(--color-muted-foreground)', marginLeft: 4, opacity: 0.7 }}
                title="Branch access locked by role"
              />
            )}
          </div>
        )}

        {branchOpen && canSwitchBranch && (
          <>
            {/* Backdrop */}
            <div
              style={{ position: 'fixed', inset: 0, zIndex: 40 }}
              onClick={() => {
                setBranchOpen(false)
                setBranchFilter('')
              }}
            />
            <div
              style={{
                position: 'absolute',
                top: 'calc(100% + 4px)',
                left: 0,
                zIndex: 50,
                background: 'var(--color-card)',
                border: '1px solid var(--color-border)',
                borderRadius: 6,
                boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
                minWidth: 230,
                maxWidth: 320,
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              {/* Header */}
              <div
                style={{
                  padding: '8px 12px',
                  borderBottom: '1px solid var(--color-border)',
                  background: 'hsl(var(--muted) / 0.4)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    color: 'var(--color-muted-foreground)',
                  }}
                >
                  {isOrgAdmin ? 'Organization Branches' : 'Assigned Branches'}
                </span>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 600,
                    padding: '1px 5px',
                    borderRadius: 999,
                    background: isOrgAdmin
                      ? 'color-mix(in srgb, hsl(var(--primary)) 18%, transparent)'
                      : 'hsl(var(--muted))',
                    color: isOrgAdmin
                      ? 'hsl(var(--primary))'
                      : 'var(--color-muted-foreground)',
                  }}
                >
                  {isOrgAdmin ? 'ORG ADMIN' : `${branches.length} Assigned`}
                </span>
              </div>

              {/* Filter if more than 5 branches */}
              {branches.length > 5 && (
                <div style={{ padding: '6px 8px', borderBottom: '1px solid var(--color-border)' }}>
                  <input
                    type="text"
                    value={branchFilter}
                    onChange={(e) => setBranchFilter(e.target.value)}
                    placeholder="Filter branches..."
                    style={{
                      width: '100%',
                      padding: '4px 8px',
                      fontSize: 11.5,
                      background: 'hsl(var(--muted) / 0.5)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 4,
                      color: 'var(--color-foreground)',
                      outline: 'none',
                    }}
                    autoFocus
                  />
                </div>
              )}

              {/* Branch List */}
              <div style={{ maxHeight: 280, overflowY: 'auto', padding: '4px 0' }}>
                {filteredBranches.length === 0 ? (
                  <div
                    style={{
                      padding: '12px',
                      textAlign: 'center',
                      fontSize: 11.5,
                      color: 'var(--color-muted-foreground)',
                    }}
                  >
                    No matching branches
                  </div>
                ) : (
                  filteredBranches.map((b) => {
                    const isSelected = b.id === activeBranch?.id
                    return (
                      <div
                        key={b.id}
                        role="button"
                        tabIndex={0}
                        style={{
                          padding: '8px 12px',
                          cursor: switching ? 'wait' : 'pointer',
                          fontSize: 12,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          color: isSelected
                            ? 'hsl(var(--primary))'
                            : 'var(--color-foreground)',
                          fontWeight: isSelected ? 600 : 400,
                          background: isSelected
                            ? 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)'
                            : 'transparent',
                          transition: 'background-color 0.1s ease',
                        }}
                        onMouseEnter={(e) => {
                          if (!isSelected) {
                            ;(e.currentTarget as HTMLElement).style.background =
                              'hsl(var(--muted))'
                          }
                        }}
                        onMouseLeave={(e) => {
                          if (!isSelected) {
                            ;(e.currentTarget as HTMLElement).style.background =
                              'transparent'
                          }
                        }}
                        onClick={() => !switching && void handleBranchSelect(b.id)}
                      >
                        <div
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            minWidth: 0,
                            flex: 1,
                          }}
                        >
                          <span
                            style={{
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {b.name}
                          </span>
                          <span
                            style={{
                              fontSize: 10,
                              color: 'var(--color-muted-foreground)',
                              opacity: 0.8,
                            }}
                          >
                            Code: {b.code}
                          </span>
                        </div>
                        {isSelected && (
                          <Check
                            size={14}
                            style={{ color: 'hsl(var(--primary))', flexShrink: 0 }}
                          />
                        )}
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          </>
        )}
      </div>

      <div className="topbar-divider" />

      {/* Gold Rate Widget */}
      <GoldRateWidget />

      {/* Spacer */}
      <div style={{ flex: 1 }} />

      {/* Scanner Quick Access */}
      <Link to="/scanner" className="topbar-icon-btn" title="QR Scanner">
        <QrCode size={14} />
      </Link>

      {/* Theme Toggle */}
      <div
        className="topbar-icon-btn"
        role="button"
        title="Toggle Theme"
        onClick={cycleTheme}
      >
        {theme === 'dark' ? <Moon size={14} /> : <Sun size={14} />}
      </div>

      {/* Notifications */}
      <div style={{ position: 'relative' }}>
        <button
          type="button"
          className="topbar-icon-btn"
          role="button"
          title={`Notifications (${unreadCount} unread)`}
          aria-label={`Notifications (${unreadCount} unread)`}
          aria-expanded={notifOpen}
          onClick={() => setNotifOpen(!notifOpen)}
          style={{
            borderColor: notifOpen ? 'hsl(var(--primary))' : undefined,
            background: notifOpen ? 'hsl(var(--muted))' : undefined,
          }}
        >
          <Bell
            size={14}
            style={{
              color: notifOpen ? 'hsl(var(--primary))' : undefined,
              transition: 'color 0.15s ease',
            }}
          />
          {unreadCount > 0 && (
            <span
              style={{
                position: 'absolute',
                top: -3,
                right: -3,
                minWidth: 16,
                height: 16,
                padding: '0 4px',
                borderRadius: 8,
                background: 'hsl(var(--destructive))',
                color: '#ffffff',
                fontSize: 9.5,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1.5px solid hsl(var(--card))',
                boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                lineHeight: 1,
              }}
            >
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>
        {notifOpen && <NotificationsDropdown onClose={() => setNotifOpen(false)} />}
      </div>

      {/* User avatar */}
      <div
        className="user-avatar"
        role="button"
        title={`User: ${user?.name || user?.firstName || 'Admin'}`}
      >
        {userInitials}
      </div>
    </header>
  )
}
