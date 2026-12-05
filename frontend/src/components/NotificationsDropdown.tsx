import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Bell,
  CheckSquare,
  PackageCheck,
  Wrench,
  AlertTriangle,
  TrendingUp,
  Info,
  CreditCard,
  CheckCircle2,
  CheckCheck,
  X,
  ArrowRight,
  ExternalLink,
  BellOff,
  Trash2,
  Clock,
} from 'lucide-react'
import { useNotifications, type NotificationItem, type NotifType } from '@/store/NotificationContext'

// ─── Visual Type Config ───────────────────────────────────────────────────────

interface TypeVisualConfig {
  icon: React.ReactNode
  label: string
  bg: string
  color: string
  border: string
}

const TYPE_CONFIG: Record<NotifType, TypeVisualConfig> = {
  APPROVAL: {
    icon: <CheckSquare size={16} />,
    label: 'Approval',
    bg: 'hsla(217, 91%, 60%, 0.12)',
    color: 'hsl(217, 91%, 60%)',
    border: 'hsla(217, 91%, 60%, 0.25)',
  },
  ORDER_READY: {
    icon: <PackageCheck size={16} />,
    label: 'Order Ready',
    bg: 'hsla(142, 71%, 45%, 0.12)',
    color: 'hsl(142, 71%, 45%)',
    border: 'hsla(142, 71%, 45%, 0.25)',
  },
  REPAIR_READY: {
    icon: <Wrench size={16} />,
    label: 'Repair',
    bg: 'hsla(38, 92%, 50%, 0.12)',
    color: 'hsl(38, 92%, 50%)',
    border: 'hsla(38, 92%, 50%, 0.25)',
  },
  STOCK_ALERT: {
    icon: <AlertTriangle size={16} />,
    label: 'Stock Alert',
    bg: 'hsla(0, 84%, 60%, 0.12)',
    color: 'hsl(0, 84%, 60%)',
    border: 'hsla(0, 84%, 60%, 0.25)',
  },
  PRICE_CHANGE: {
    icon: <TrendingUp size={16} />,
    label: 'Rate Update',
    bg: 'hsla(270, 75%, 60%, 0.12)',
    color: 'hsl(270, 75%, 60%)',
    border: 'hsla(270, 75%, 60%, 0.25)',
  },
  PAYMENT: {
    icon: <CreditCard size={16} />,
    label: 'Payment Due',
    bg: 'hsla(199, 89%, 48%, 0.12)',
    color: 'hsl(199, 89%, 48%)',
    border: 'hsla(199, 89%, 48%, 0.25)',
  },
  SYSTEM: {
    icon: <Info size={16} />,
    label: 'System',
    bg: 'hsla(220, 14%, 60%, 0.12)',
    color: 'hsl(var(--muted-foreground))',
    border: 'hsla(220, 14%, 60%, 0.25)',
  },
}

type TabType = 'ALL' | 'UNREAD' | 'ALERTS'

// ─── Component ───────────────────────────────────────────────────────────────

export function NotificationsDropdown({
  onClose,
  onUnreadChange,
}: {
  onClose: () => void
  onUnreadChange?: (count: number) => void
}) {
  const {
    notifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
    dismissNotification,
    clearAllRead,
  } = useNotifications()

  const [activeTab, setActiveTab] = useState<TabType>('ALL')
  const dropdownRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()

  // Sync parent if onUnreadChange was passed
  useEffect(() => {
    onUnreadChange?.(unreadCount)
  }, [unreadCount, onUnreadChange])

  // Escape key handler
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const alertsCount = notifications.filter(n =>
    ['STOCK_ALERT', 'APPROVAL', 'PAYMENT'].includes(n.type)
  ).length

  const filtered = notifications.filter(n => {
    if (activeTab === 'UNREAD') return !n.read
    if (activeTab === 'ALERTS') return ['STOCK_ALERT', 'APPROVAL', 'PAYMENT'].includes(n.type)
    return true
  })

  const readCount = notifications.filter(n => n.read).length

  const handleActionClick = (notif: NotificationItem) => {
    markAsRead(notif.id)
    if (notif.actionUrl) {
      navigate(notif.actionUrl)
      onClose()
    }
  }

  const handleViewAll = () => {
    navigate('/notifications')
    onClose()
  }

  return (
    <>
      {/* Click outside backdrop */}
      <div
        data-testid="notifications-backdrop"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 90,
          background: 'rgba(0,0,0,0.20)',
          backdropFilter: 'blur(1px)',
        }}
        onClick={onClose}
      />

      {/* Popover container */}
      <div
        ref={dropdownRef}
        role="dialog"
        aria-label="Notifications"
        tabIndex={-1}
        style={{
          position: 'absolute',
          top: 'calc(100% + 8px)',
          right: 0,
          zIndex: 100,
          width: 390,
          maxWidth: 'calc(100vw - 24px)',
          background: 'hsl(var(--card))',
          color: 'hsl(var(--card-foreground))',
          border: '1px solid hsl(var(--border))',
          borderRadius: 8,
          boxShadow: '0 16px 40px -8px rgba(0, 0, 0, 0.35), 0 0 0 1px hsla(var(--border), 0.5)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          outline: 'none',
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '14px 16px',
            borderBottom: '1px solid hsl(var(--border))',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: 'hsl(var(--card))',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: 6,
                background: 'color-mix(in srgb, hsl(var(--primary)) 16%, transparent)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'hsl(var(--primary))',
              }}
            >
              <Bell size={14} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <h3
                  style={{
                    fontSize: 14,
                    fontWeight: 700,
                    margin: 0,
                    letterSpacing: '-0.01em',
                    color: 'hsl(var(--foreground))',
                  }}
                >
                  Notifications
                </h3>
                {unreadCount > 0 && (
                  <span
                    style={{
                      background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)',
                      color: 'hsl(var(--destructive))',
                      border: '1px solid color-mix(in srgb, hsl(var(--destructive)) 30%, transparent)',
                      fontSize: 10.5,
                      padding: '1px 6px',
                      borderRadius: 12,
                      fontWeight: 700,
                    }}
                  >
                    {unreadCount} New
                  </span>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={markAllAsRead}
                title="Mark all as read"
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'hsl(var(--primary))',
                  fontSize: 11.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '4px 6px',
                  borderRadius: 4,
                }}
                onMouseEnter={e => (e.currentTarget.style.background = 'hsl(var(--muted))')}
                onMouseLeave={e => (e.currentTarget.style.background = 'none')}
              >
                <CheckCheck size={13} />
                <span>Mark all read</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              title="Close notifications"
              style={{
                background: 'none',
                border: 'none',
                color: 'hsl(var(--muted-foreground))',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                padding: 4,
                borderRadius: 4,
              }}
              onMouseEnter={e => {
                e.currentTarget.style.color = 'hsl(var(--foreground))'
                e.currentTarget.style.background = 'hsl(var(--muted))'
              }}
              onMouseLeave={e => {
                e.currentTarget.style.color = 'hsl(var(--muted-foreground))'
                e.currentTarget.style.background = 'none'
              }}
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {/* Filter Tabs */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            padding: '4px 8px',
            borderBottom: '1px solid hsl(var(--border))',
            background: 'hsl(var(--card))',
            gap: 4,
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('ALL')}
            style={{
              flex: 1,
              padding: '6px 10px',
              fontSize: 11.5,
              fontWeight: activeTab === 'ALL' ? 600 : 500,
              color: activeTab === 'ALL' ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground))',
              background:
                activeTab === 'ALL'
                  ? 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)'
                  : 'transparent',
              border: 'none',
              borderRadius: 4,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
              transition: 'all 0.12s ease',
            }}
          >
            <span>All</span>
            <span
              style={{
                fontSize: 10,
                opacity: 0.8,
                padding: '0 4px',
                borderRadius: 8,
                background: 'hsl(var(--muted))',
              }}
            >
              {notifications.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('UNREAD')}
            style={{
              flex: 1,
              padding: '6px 10px',
              fontSize: 11.5,
              fontWeight: activeTab === 'UNREAD' ? 600 : 500,
              color: activeTab === 'UNREAD' ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground))',
              background:
                activeTab === 'UNREAD'
                  ? 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)'
                  : 'transparent',
              border: 'none',
              borderRadius: 4,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
              transition: 'all 0.12s ease',
            }}
          >
            <span>Unread</span>
            {unreadCount > 0 && (
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  padding: '0 5px',
                  borderRadius: 8,
                  background: 'color-mix(in srgb, hsl(var(--destructive)) 20%, transparent)',
                  color: 'hsl(var(--destructive))',
                }}
              >
                {unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('ALERTS')}
            style={{
              flex: 1,
              padding: '6px 10px',
              fontSize: 11.5,
              fontWeight: activeTab === 'ALERTS' ? 600 : 500,
              color: activeTab === 'ALERTS' ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground))',
              background:
                activeTab === 'ALERTS'
                  ? 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)'
                  : 'transparent',
              border: 'none',
              borderRadius: 4,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
              transition: 'all 0.12s ease',
            }}
          >
            <span>Alerts</span>
            {alertsCount > 0 && (
              <span
                style={{
                  fontSize: 10,
                  opacity: 0.8,
                  padding: '0 4px',
                  borderRadius: 8,
                  background: 'hsl(var(--muted))',
                }}
              >
                {alertsCount}
              </span>
            )}
          </button>
        </div>

        {/* Notifications List */}
        <div
          style={{
            maxHeight: 380,
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {filtered.length === 0 ? (
            <div
              style={{
                padding: '40px 20px',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: '50%',
                  background: 'hsl(var(--muted))',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'hsl(var(--muted-foreground))',
                }}
              >
                {activeTab === 'UNREAD' ? <CheckCircle2 size={20} /> : <BellOff size={20} />}
              </div>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'hsl(var(--foreground))' }}>
                {activeTab === 'UNREAD'
                  ? 'All caught up!'
                  : activeTab === 'ALERTS'
                  ? 'No critical alerts'
                  : 'No notifications'}
              </div>
              <div style={{ fontSize: 11.5, color: 'hsl(var(--muted-foreground))', maxWidth: 220 }}>
                {activeTab === 'UNREAD'
                  ? 'You have marked all notifications as read.'
                  : 'We will notify you when new activity or stock thresholds occur.'}
              </div>
            </div>
          ) : (
            filtered.map(notif => {
              const cfg = TYPE_CONFIG[notif.type] ?? TYPE_CONFIG.SYSTEM
              const isUnread = !notif.read

              return (
                <div
                  key={notif.id}
                  data-testid={`notification-item-${notif.id}`}
                  style={{
                    padding: '12px 14px',
                    borderBottom: '1px solid hsl(var(--border))',
                    background: isUnread
                      ? 'color-mix(in srgb, hsl(var(--primary)) 8%, hsl(var(--card)))'
                      : 'transparent',
                    borderLeft: isUnread
                      ? '3px solid hsl(var(--primary))'
                      : '3px solid transparent',
                    display: 'flex',
                    gap: 12,
                    position: 'relative',
                    transition: 'background 0.12s ease',
                    cursor: 'default',
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.background = isUnread
                      ? 'color-mix(in srgb, hsl(var(--primary)) 12%, hsl(var(--card)))'
                      : 'color-mix(in srgb, hsl(var(--muted)) 60%, transparent)'
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.background = isUnread
                      ? 'color-mix(in srgb, hsl(var(--primary)) 8%, hsl(var(--card)))'
                      : 'transparent'
                  }}
                >
                  {/* Category Icon */}
                  <div
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 6,
                      flexShrink: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: cfg.bg,
                      color: cfg.color,
                      border: `1px solid ${cfg.border}`,
                      marginTop: 2,
                    }}
                  >
                    {cfg.icon}
                  </div>

                  {/* Body Content */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {/* Top row: Label + Time + Dismiss */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 6,
                        marginBottom: 3,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            letterSpacing: '0.04em',
                            textTransform: 'uppercase',
                            color: cfg.color,
                          }}
                        >
                          {cfg.label}
                        </span>
                        {isUnread && (
                          <span
                            style={{
                              width: 6,
                              height: 6,
                              borderRadius: '50%',
                              background: 'hsl(var(--primary))',
                              display: 'inline-block',
                            }}
                          />
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span
                          style={{
                            fontSize: 10.5,
                            color: 'hsl(var(--muted-foreground))',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 3,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          <Clock size={10} />
                          {notif.time}
                        </span>
                        <button
                          type="button"
                          onClick={() => dismissNotification(notif.id)}
                          title="Dismiss"
                          style={{
                            background: 'none',
                            border: 'none',
                            color: 'hsl(var(--muted-foreground))',
                            padding: '2px',
                            cursor: 'pointer',
                            display: 'flex',
                            borderRadius: 3,
                          }}
                          onMouseEnter={e => {
                            e.currentTarget.style.color = 'hsl(var(--destructive))'
                            e.currentTarget.style.background = 'hsl(var(--muted))'
                          }}
                          onMouseLeave={e => {
                            e.currentTarget.style.color = 'hsl(var(--muted-foreground))'
                            e.currentTarget.style.background = 'none'
                          }}
                        >
                          <X size={12} />
                        </button>
                      </div>
                    </div>

                    {/* Title */}
                    <div
                      style={{
                        fontSize: 12.5,
                        fontWeight: isUnread ? 700 : 600,
                        color: 'hsl(var(--foreground))',
                        lineHeight: 1.35,
                      }}
                    >
                      {notif.title}
                    </div>

                    {/* Message */}
                    <div
                      style={{
                        fontSize: 11.5,
                        color: 'hsl(var(--muted-foreground))',
                        marginTop: 3,
                        lineHeight: 1.4,
                      }}
                    >
                      {notif.message}
                    </div>

                    {/* Actions row */}
                    <div
                      style={{
                        marginTop: 8,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                      }}
                    >
                      {notif.actionLabel && notif.actionUrl ? (
                        <button
                          type="button"
                          onClick={() => handleActionClick(notif)}
                          style={{
                            background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)',
                            border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)',
                            color: 'hsl(var(--primary))',
                            fontSize: 11,
                            fontWeight: 600,
                            padding: '3px 8px',
                            borderRadius: 4,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 4,
                            transition: 'all 0.12s ease',
                          }}
                          onMouseEnter={e => {
                            e.currentTarget.style.background = 'hsl(var(--primary))'
                            e.currentTarget.style.color = 'hsl(var(--primary-foreground))'
                          }}
                          onMouseLeave={e => {
                            e.currentTarget.style.background =
                              'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)'
                            e.currentTarget.style.color = 'hsl(var(--primary))'
                          }}
                        >
                          <span>{notif.actionLabel}</span>
                          <ArrowRight size={11} />
                        </button>
                      ) : <div />}

                      {isUnread && (
                        <button
                          type="button"
                          onClick={() => markAsRead(notif.id)}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: 'hsl(var(--muted-foreground))',
                            fontSize: 11,
                            fontWeight: 500,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '2px 4px',
                            borderRadius: 3,
                          }}
                          onMouseEnter={e => {
                            e.currentTarget.style.color = 'hsl(var(--foreground))'
                            e.currentTarget.style.background = 'hsl(var(--muted))'
                          }}
                          onMouseLeave={e => {
                            e.currentTarget.style.color = 'hsl(var(--muted-foreground))'
                            e.currentTarget.style.background = 'none'
                          }}
                        >
                          <CheckCircle2 size={11} />
                          <span>Mark read</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '10px 14px',
            borderTop: '1px solid hsl(var(--border))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'color-mix(in srgb, hsl(var(--muted)) 40%, hsl(var(--card)))',
          }}
        >
          {readCount > 0 ? (
            <button
              type="button"
              onClick={clearAllRead}
              title="Remove read notifications"
              style={{
                background: 'none',
                border: 'none',
                color: 'hsl(var(--muted-foreground))',
                fontSize: 11,
                fontWeight: 500,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                padding: '4px 6px',
                borderRadius: 4,
              }}
              onMouseEnter={e => {
                e.currentTarget.style.color = 'hsl(var(--destructive))'
                e.currentTarget.style.background = 'hsl(var(--muted))'
              }}
              onMouseLeave={e => {
                e.currentTarget.style.color = 'hsl(var(--muted-foreground))'
                e.currentTarget.style.background = 'none'
              }}
            >
              <Trash2 size={11} />
              <span>Clear read ({readCount})</span>
            </button>
          ) : <div />}

          <button
            type="button"
            onClick={handleViewAll}
            style={{
              background: 'none',
              border: 'none',
              color: 'hsl(var(--primary))',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              padding: '4px 8px',
              borderRadius: 4,
              marginLeft: 'auto',
            }}
            onMouseEnter={e => (e.currentTarget.style.background = 'hsl(var(--muted))')}
            onMouseLeave={e => (e.currentTarget.style.background = 'none')}
          >
            <span>View All Notifications</span>
            <ExternalLink size={12} />
          </button>
        </div>
      </div>
    </>
  )
}
