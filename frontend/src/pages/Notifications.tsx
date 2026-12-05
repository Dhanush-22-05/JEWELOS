import { useState, useMemo, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Bell,
  CheckCheck,
  Trash2,
  RotateCcw,
  Search,
  CheckCircle2,
  CheckSquare,
  PackageCheck,
  Wrench,
  AlertTriangle,
  TrendingUp,
  CreditCard,
  Info,
  ArrowRight,
  Clock,
  X,
  BellOff,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Download,
  Megaphone,
  Pin,
  PinOff,
  Plus,
  Radio,
  Send,
  Smartphone,
  MessageSquare,
  Mail,
  ShieldAlert,
  ExternalLink,
  Eye,
  EyeOff,
  Settings,
  Filter,
} from 'lucide-react'
import {
  useNotifications,
  type NotificationItem,
  type NotifType,
  type NotifPriority,
  type SystemAnnouncement,
  type AnnouncementCategory,
  type AnnouncementPriority,
  type TargetAudience,
} from '@/store/NotificationContext'

// ─── Visual Type Config ───────────────────────────────────────────────────────

const TYPE_CONFIG: Record<
  NotifType,
  { label: string; icon: React.ReactNode; bg: string; color: string; border: string }
> = {
  APPROVAL: {
    label: 'Approvals',
    icon: <CheckSquare size={16} />,
    bg: 'hsla(217, 91%, 60%, 0.12)',
    color: 'hsl(217, 91%, 60%)',
    border: 'hsla(217, 91%, 60%, 0.25)',
  },
  ORDER_READY: {
    label: 'Custom Orders',
    icon: <PackageCheck size={16} />,
    bg: 'hsla(142, 71%, 45%, 0.12)',
    color: 'hsl(142, 71%, 45%)',
    border: 'hsla(142, 71%, 45%, 0.25)',
  },
  REPAIR_READY: {
    label: 'Repairs',
    icon: <Wrench size={16} />,
    bg: 'hsla(38, 92%, 50%, 0.12)',
    color: 'hsl(38, 92%, 50%)',
    border: 'hsla(38, 92%, 50%, 0.25)',
  },
  STOCK_ALERT: {
    label: 'Stock Alerts',
    icon: <AlertTriangle size={16} />,
    bg: 'hsla(0, 84%, 60%, 0.12)',
    color: 'hsl(0, 84%, 60%)',
    border: 'hsla(0, 84%, 60%, 0.25)',
  },
  PRICE_CHANGE: {
    label: 'Gold Rates',
    icon: <TrendingUp size={16} />,
    bg: 'hsla(270, 75%, 60%, 0.12)',
    color: 'hsl(270, 75%, 60%)',
    border: 'hsla(270, 75%, 60%, 0.25)',
  },
  PAYMENT: {
    label: 'Payments Due',
    icon: <CreditCard size={16} />,
    bg: 'hsla(199, 89%, 48%, 0.12)',
    color: 'hsl(199, 89%, 48%)',
    border: 'hsla(199, 89%, 48%, 0.25)',
  },
  SYSTEM: {
    label: 'System & GST',
    icon: <Info size={16} />,
    bg: 'hsla(220, 14%, 60%, 0.12)',
    color: 'hsl(var(--muted-foreground))',
    border: 'hsla(220, 14%, 60%, 0.25)',
  },
}

const PRIORITY_BADGES: Record<NotifPriority, { bg: string; color: string; label: string }> = {
  critical: { bg: 'color-mix(in srgb, hsl(var(--destructive)) 16%, transparent)', color: 'hsl(var(--destructive))', label: 'CRITICAL' },
  high: { bg: 'color-mix(in srgb, #f59e0b 16%, transparent)', color: '#f59e0b', label: 'HIGH' },
  medium: { bg: 'color-mix(in srgb, #3b82f6 16%, transparent)', color: '#3b82f6', label: 'MEDIUM' },
  low: { bg: 'hsl(var(--muted))', color: 'var(--color-muted-foreground)', label: 'LOW' },
}

const ANNOUNCEMENT_CATEGORY_COLORS: Record<AnnouncementCategory, { bg: string; color: string }> = {
  COMPLIANCE: { bg: 'color-mix(in srgb, #8b5cf6 16%, transparent)', color: '#8b5cf6' },
  MAINTENANCE: { bg: 'color-mix(in srgb, #f59e0b 16%, transparent)', color: '#f59e0b' },
  POLICY: { bg: 'color-mix(in srgb, #3b82f6 16%, transparent)', color: '#3b82f6' },
  UPDATE: { bg: 'color-mix(in srgb, hsl(142,60%,45%) 16%, transparent)', color: 'hsl(142,60%,42%)' },
}

// ─── Alert Detail Modal ───────────────────────────────────────────────────────

function AlertDetailModal({
  item,
  onClose,
  onAction,
  onToggleRead,
  onDismiss,
}: {
  item: NotificationItem
  onClose: () => void
  onAction: (item: NotificationItem) => void
  onToggleRead: (id: string) => void
  onDismiss: (id: string) => void
}) {
  const cfg = TYPE_CONFIG[item.type] ?? TYPE_CONFIG.SYSTEM
  const priorityBadge = PRIORITY_BADGES[item.priority ?? 'low']

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(3px)' }} onClick={onClose} />
      <div style={{ position: 'relative', width: 500, background: 'var(--color-card)', borderRadius: 10, boxShadow: '0 20px 40px rgba(0,0,0,0.35)', border: '1px solid var(--color-border)', overflow: 'hidden' }}>
        
        {/* Header */}
        <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 30, height: 30, borderRadius: 6, background: cfg.bg, color: cfg.color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {cfg.icon}
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)' }}>{item.title}</div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>ID: {item.id} · {item.time}</div>
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 4 }}>
            <X size={16} />
          </button>
        </div>

        {/* Content */}
        <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4, background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.border}` }}>
              {cfg.label}
            </span>
            <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 4, background: priorityBadge.bg, color: priorityBadge.color }}>
              {priorityBadge.label} PRIORITY
            </span>
            <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 8px', borderRadius: 4, background: item.read ? 'hsl(var(--muted))' : 'color-mix(in srgb, hsl(var(--primary)) 16%, transparent)', color: item.read ? 'var(--color-muted-foreground)' : 'hsl(var(--primary))' }}>
              {item.read ? 'READ' : 'UNREAD'}
            </span>
          </div>

          <div style={{ background: 'hsl(var(--muted))', borderRadius: 6, padding: 12, fontSize: 13, lineHeight: 1.5, color: 'var(--color-foreground)', border: '1px solid var(--color-border)' }}>
            {item.message}
          </div>

          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Clock size={13} /> Recorded: {new Date(item.timestamp).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
          </div>
        </div>

        {/* Footer */}
        <div style={{ padding: '12px 18px', borderTop: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--color-card)' }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={() => onToggleRead(item.id)}
              className="btn btn-secondary"
              style={{ height: 32, fontSize: 12, padding: '0 10px', display: 'flex', alignItems: 'center', gap: 6 }}
            >
              {item.read ? <EyeOff size={13} /> : <Eye size={13} />}
              {item.read ? 'Mark as Unread' : 'Mark as Read'}
            </button>
            <button
              onClick={() => {
                onDismiss(item.id)
                onClose()
              }}
              style={{ height: 32, fontSize: 12, padding: '0 10px', display: 'flex', alignItems: 'center', gap: 6, background: 'color-mix(in srgb, hsl(var(--destructive)) 14%, transparent)', color: 'hsl(var(--destructive))', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600 }}
            >
              <Trash2 size={13} /> Delete
            </button>
          </div>

          {item.actionLabel && item.actionUrl ? (
            <button
              onClick={() => {
                onAction(item)
                onClose()
              }}
              className="btn btn-primary"
              style={{ height: 32, fontSize: 12, padding: '0 14px', display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <span>{item.actionLabel}</span>
              <ArrowRight size={13} />
            </button>
          ) : (
            <button onClick={onClose} className="btn btn-secondary" style={{ height: 32, fontSize: 12, padding: '0 14px' }}>
              Close
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── Create Announcement Modal ────────────────────────────────────────────────

function CreateAnnouncementModal({
  onClose,
  onSubmit,
}: {
  onClose: () => void
  onSubmit: (a: Omit<SystemAnnouncement, 'id' | 'timestamp' | 'date' | 'read'>) => void
}) {
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [category, setCategory] = useState<AnnouncementCategory>('COMPLIANCE')
  const [priority, setPriority] = useState<AnnouncementPriority>('IMPORTANT')
  const [targetAudience, setTargetAudience] = useState<TargetAudience>('ALL_STAFF')
  const [author, setAuthor] = useState('Operations Directorate')
  const [pinned, setPinned] = useState(false)
  const [linkUrl, setLinkUrl] = useState('')
  const [linkLabel, setLinkLabel] = useState('')

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !content.trim()) return
    onSubmit({
      title: title.trim(),
      content: content.trim(),
      category,
      priority,
      targetAudience,
      author: author.trim(),
      pinned,
      linkUrl: linkUrl.trim() || undefined,
      linkLabel: linkLabel.trim() || undefined,
    })
    onClose()
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(3px)' }} onClick={onClose} />
      <div style={{ position: 'relative', width: 560, background: 'var(--color-card)', borderRadius: 10, boxShadow: '0 20px 40px rgba(0,0,0,0.35)', border: '1px solid var(--color-border)', overflow: 'hidden' }}>
        
        <form onSubmit={handleSave}>
          <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Megaphone size={18} style={{ color: 'hsl(var(--primary))' }} />
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>Broadcast System Announcement</h2>
            </div>
            <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 4 }}>
              <X size={16} />
            </button>
          </div>

          <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12, maxHeight: '70vh', overflowY: 'auto' }}>
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', marginBottom: 4 }}>
                Announcement Headline *
              </label>
              <input
                required
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Mandatory BIS 6-Digit HUID Verification Update"
                style={{ width: '100%', height: 34, padding: '4px 10px', fontSize: 12.5, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', marginBottom: 4 }}>
                  Category
                </label>
                <select value={category} onChange={(e) => setCategory(e.target.value as AnnouncementCategory)} style={{ width: '100%', height: 34, fontSize: 12, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)' }}>
                  <option value="COMPLIANCE">COMPLIANCE</option>
                  <option value="MAINTENANCE">MAINTENANCE</option>
                  <option value="POLICY">POLICY</option>
                  <option value="UPDATE">UPDATE</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', marginBottom: 4 }}>
                  Priority Level
                </label>
                <select value={priority} onChange={(e) => setPriority(e.target.value as AnnouncementPriority)} style={{ width: '100%', height: 34, fontSize: 12, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)' }}>
                  <option value="CRITICAL">CRITICAL</option>
                  <option value="IMPORTANT">IMPORTANT</option>
                  <option value="INFO">INFO</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', marginBottom: 4 }}>
                  Target Audience
                </label>
                <select value={targetAudience} onChange={(e) => setTargetAudience(e.target.value as TargetAudience)} style={{ width: '100%', height: 34, fontSize: 12, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)' }}>
                  <option value="ALL_STAFF">ALL STAFF</option>
                  <option value="MANAGERS">MANAGERS & ACCOUNTANTS</option>
                  <option value="CASHIERS">SALES & CASHIERS</option>
                  <option value="GOLDSMITHS">WORKSHOP ARTISANS</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', marginBottom: 4 }}>
                  Issuing Authority
                </label>
                <input
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="e.g. Compliance Cell"
                  style={{ width: '100%', height: 34, padding: '4px 10px', fontSize: 12, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', marginBottom: 4 }}>
                Announcement Content *
              </label>
              <textarea
                required
                rows={4}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Enter complete directive, policy change, or maintenance schedule..."
                style={{ width: '100%', padding: '8px 10px', fontSize: 12.5, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', marginBottom: 4 }}>
                  Action Route Link (Optional)
                </label>
                <input
                  type="text"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="e.g. /qc?tab=hallmarking"
                  style={{ width: '100%', height: 34, padding: '4px 10px', fontSize: 12, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', marginBottom: 4 }}>
                  Link Button Label (Optional)
                </label>
                <input
                  type="text"
                  value={linkLabel}
                  onChange={(e) => setLinkLabel(e.target.value)}
                  placeholder="e.g. Open Hallmarking"
                  style={{ width: '100%', height: 34, padding: '4px 10px', fontSize: 12, borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                />
              </div>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--color-foreground)', cursor: 'pointer', marginTop: 4 }}>
              <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
              Pin to Top of Announcement Feed
            </label>
          </div>

          <div style={{ padding: '12px 18px', borderTop: '1px solid var(--color-border)', display: 'flex', justifyContent: 'flex-end', gap: 8, background: 'var(--color-card)' }}>
            <button type="button" onClick={onClose} className="btn btn-secondary" style={{ height: 32, fontSize: 12 }}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ height: 32, fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Send size={13} /> Broadcast Announcement
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ─── Main Notifications Component ────────────────────────────────────────────

export function Notifications() {
  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = searchParams.get('tab')
  const activeTab: 'alerts' | 'system' | 'preferences' =
    rawTab === 'system' || rawTab === 'announcements'
      ? 'system'
      : rawTab === 'preferences'
      ? 'preferences'
      : 'alerts'

  const navigate = useNavigate()

  const {
    notifications,
    unreadCount,
    markAsRead,
    markAsUnread,
    toggleRead,
    markAllAsRead,
    dismissNotification,
    clearAllRead,
    bulkMarkAsRead,
    bulkMarkAsUnread,
    bulkDelete,
    resetToDefault,

    announcements,
    unreadAnnouncementsCount,
    addAnnouncement,
    markAnnouncementAsRead,
    togglePinAnnouncement,
    dismissAnnouncement,
    resetAnnouncements,

    preferences,
    updatePreferences,
    resetPreferences,
    playNotificationSound,
  } = useNotifications()

  // ─── Alert Filters State ───
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedType, setSelectedType] = useState<string>('ALL')
  const [selectedPriority, setSelectedPriority] = useState<string>('ALL')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UNREAD' | 'READ'>('ALL')
  const [timeFilter, setTimeFilter] = useState<'ALL' | 'TODAY' | 'WEEK' | 'OLDER'>('ALL')

  // Bulk Selection State
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [inspectItem, setInspectItem] = useState<NotificationItem | null>(null)
  const [showCreateAnnouncement, setShowCreateAnnouncement] = useState(false)
  const [savedPrefsNotice, setSavedPrefsNotice] = useState(false)

  // ─── System Announcements Filter ───
  const [announcementCategory, setAnnouncementCategory] = useState<string>('ALL')
  const [announcementSearch, setAnnouncementSearch] = useState('')

  const handleTabChange = (tab: 'alerts' | 'system' | 'preferences') => {
    if (tab === 'alerts') {
      searchParams.delete('tab')
      setSearchParams(searchParams)
    } else {
      setSearchParams({ tab })
    }
  }

  // Calculate category counts
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: notifications.length }
    for (const n of notifications) {
      counts[n.type] = (counts[n.type] || 0) + 1
    }
    return counts
  }, [notifications])

  const actionRequiredCount = useMemo(() => {
    return notifications.filter(
      (n) => !n.read && (n.type === 'APPROVAL' || n.type === 'STOCK_ALERT' || n.priority === 'high' || n.priority === 'critical')
    ).length
  }, [notifications])

  const highPriorityCount = useMemo(() => {
    return notifications.filter((n) => n.priority === 'high' || n.priority === 'critical').length
  }, [notifications])

  const isAlertFiltered = Boolean(
    searchQuery ||
    selectedType !== 'ALL' ||
    selectedPriority !== 'ALL' ||
    statusFilter !== 'ALL' ||
    timeFilter !== 'ALL'
  )

  const clearAlertFilters = () => {
    setSearchQuery('')
    setSelectedType('ALL')
    setSelectedPriority('ALL')
    setStatusFilter('ALL')
    setTimeFilter('ALL')
  }

  // Filtered Notifications List
  const filteredNotifications = useMemo(() => {
    const now = Date.now()
    const oneDay = 24 * 60 * 60 * 1000
    const sevenDays = 7 * oneDay

    return notifications.filter((n) => {
      if (statusFilter === 'UNREAD' && n.read) return false
      if (statusFilter === 'READ' && !n.read) return false
      if (selectedType !== 'ALL' && n.type !== selectedType) return false
      if (selectedPriority !== 'ALL' && n.priority !== selectedPriority.toLowerCase()) return false

      if (timeFilter === 'TODAY' && now - n.timestamp > oneDay) return false
      if (timeFilter === 'WEEK' && now - n.timestamp > sevenDays) return false
      if (timeFilter === 'OLDER' && now - n.timestamp <= sevenDays) return false

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim()
        const matchTitle = n.title.toLowerCase().includes(query)
        const matchMsg = n.message.toLowerCase().includes(query)
        const matchType = n.type.toLowerCase().includes(query)
        const matchId = n.id.toLowerCase().includes(query)
        return matchTitle || matchMsg || matchType || matchId
      }
      return true
    })
  }, [notifications, statusFilter, selectedType, selectedPriority, timeFilter, searchQuery])

  // Multi-select helpers
  const allFilteredSelected =
    filteredNotifications.length > 0 &&
    filteredNotifications.every((n) => selectedIds.includes(n.id))

  const handleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds([])
    } else {
      setSelectedIds(filteredNotifications.map((n) => n.id))
    }
  }

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleAction = (item: NotificationItem) => {
    markAsRead(item.id)
    if (item.actionUrl) {
      navigate(item.actionUrl)
    }
  }

  // Export alerts to CSV
  const exportAlertsCsv = (items: NotificationItem[]) => {
    const headers = ['ID', 'Type', 'Priority', 'Title', 'Message', 'Status', 'Timestamp']
    const rows = items.map((n) => [
      n.id,
      n.type,
      n.priority ?? 'low',
      `"${n.title.replace(/"/g, '""')}"`,
      `"${n.message.replace(/"/g, '""')}"`,
      n.read ? 'READ' : 'UNREAD',
      new Date(n.timestamp).toISOString(),
    ])
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `jewelos_alerts_${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  // Filtered Announcements
  const filteredAnnouncements = useMemo(() => {
    return announcements
      .filter((a) => {
        if (announcementCategory !== 'ALL' && a.category !== announcementCategory) return false
        if (announcementSearch.trim()) {
          const q = announcementSearch.toLowerCase().trim()
          return (
            a.title.toLowerCase().includes(q) ||
            a.content.toLowerCase().includes(q) ||
            a.author.toLowerCase().includes(q)
          )
        }
        return true
      })
      .sort((a, b) => {
        if (a.pinned && !b.pinned) return -1
        if (!a.pinned && b.pinned) return 1
        return b.timestamp - a.timestamp
      })
  }, [announcements, announcementCategory, announcementSearch])

  return (
    <div style={{ maxWidth: 1140, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* ─── Top Header & Tabs ─── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 8,
              background: 'color-mix(in srgb, hsl(var(--primary)) 16%, transparent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'hsl(var(--primary))',
            }}
          >
            <Bell size={18} />
          </div>
          <div>
            <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0, color: 'hsl(var(--foreground))', letterSpacing: '-0.02em' }}>
              Notification Centre
            </h1>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'hsl(var(--muted-foreground))' }}>
              Operational alerts, stock reorder thresholds, approval requests, and system announcements
            </p>
          </div>
        </div>

        {/* Tab Switcher Pills */}
        <div style={{ display: 'flex', background: 'var(--color-card)', padding: 3, borderRadius: 8, border: '1px solid var(--color-border)', gap: 4 }}>
          <button
            onClick={() => handleTabChange('alerts')}
            style={{
              padding: '6px 14px',
              fontSize: 12,
              fontWeight: 600,
              borderRadius: 6,
              border: 'none',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              background: activeTab === 'alerts' ? 'hsl(var(--primary))' : 'transparent',
              color: activeTab === 'alerts' ? 'hsl(var(--primary-foreground))' : 'var(--color-muted-foreground)',
              transition: 'all 0.15s ease',
            }}
          >
            <Bell size={13} />
            <span>Alert Center</span>
            {unreadCount > 0 && (
              <span style={{ fontSize: 10, padding: '1px 5px', borderRadius: 8, background: activeTab === 'alerts' ? 'hsl(var(--destructive))' : 'color-mix(in srgb, hsl(var(--destructive)) 20%, transparent)', color: activeTab === 'alerts' ? '#fff' : 'hsl(var(--destructive))', fontWeight: 700 }}>
                {unreadCount}
              </span>
            )}
          </button>

          <button
            onClick={() => handleTabChange('system')}
            style={{
              padding: '6px 14px',
              fontSize: 12,
              fontWeight: 600,
              borderRadius: 6,
              border: 'none',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              background: activeTab === 'system' ? 'hsl(var(--primary))' : 'transparent',
              color: activeTab === 'system' ? 'hsl(var(--primary-foreground))' : 'var(--color-muted-foreground)',
              transition: 'all 0.15s ease',
            }}
          >
            <Megaphone size={13} />
            <span>System Announcements</span>
            {unreadAnnouncementsCount > 0 && (
              <span style={{ fontSize: 10, padding: '1px 5px', borderRadius: 8, background: activeTab === 'system' ? '#8b5cf6' : 'color-mix(in srgb, #8b5cf6 20%, transparent)', color: activeTab === 'system' ? '#fff' : '#8b5cf6', fontWeight: 700 }}>
                {unreadAnnouncementsCount}
              </span>
            )}
          </button>

          <button
            onClick={() => handleTabChange('preferences')}
            style={{
              padding: '6px 14px',
              fontSize: 12,
              fontWeight: 600,
              borderRadius: 6,
              border: 'none',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              background: activeTab === 'preferences' ? 'hsl(var(--primary))' : 'transparent',
              color: activeTab === 'preferences' ? 'hsl(var(--primary-foreground))' : 'var(--color-muted-foreground)',
              transition: 'all 0.15s ease',
            }}
          >
            <Settings size={13} />
            <span>Channels & Preferences</span>
          </button>
        </div>
      </div>

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* TAB 1: ALERT CENTER                                                   */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'alerts' && (
        <>
          {/* KPI Summary Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
            <div style={{ padding: '10px 14px', borderRadius: 8, background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 500, color: 'hsl(var(--muted-foreground))' }}>Total Alerts</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: 'hsl(var(--foreground))', marginTop: 1 }}>{notifications.length}</div>
              </div>
              <div style={{ width: 32, height: 32, borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)', color: 'hsl(var(--primary))', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Bell size={16} />
              </div>
            </div>

            <div style={{ padding: '10px 14px', borderRadius: 8, background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 500, color: 'hsl(var(--muted-foreground))' }}>Unread Alerts</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: unreadCount > 0 ? 'hsl(var(--destructive))' : 'hsl(var(--foreground))', marginTop: 1 }}>{unreadCount}</div>
              </div>
              <div style={{ width: 32, height: 32, borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--destructive)) 12%, transparent)', color: 'hsl(var(--destructive))', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Clock size={16} />
              </div>
            </div>

            <div style={{ padding: '10px 14px', borderRadius: 8, background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 500, color: 'hsl(var(--muted-foreground))' }}>Action Required</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: actionRequiredCount > 0 ? '#f59e0b' : 'hsl(var(--foreground))', marginTop: 1 }}>{actionRequiredCount}</div>
              </div>
              <div style={{ width: 32, height: 32, borderRadius: 6, background: 'color-mix(in srgb, #f59e0b 12%, transparent)', color: '#f59e0b', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <AlertTriangle size={16} />
              </div>
            </div>

            <div style={{ padding: '10px 14px', borderRadius: 8, background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 500, color: 'hsl(var(--muted-foreground))' }}>Critical & High</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: highPriorityCount > 0 ? 'hsl(var(--destructive))' : 'hsl(var(--foreground))', marginTop: 1 }}>{highPriorityCount}</div>
              </div>
              <div style={{ width: 32, height: 32, borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--destructive)) 12%, transparent)', color: 'hsl(var(--destructive))', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <ShieldAlert size={16} />
              </div>
            </div>
          </div>

          {/* Compact Single-Row Filter Toolbar */}
          <div className="admin-filter-bar">
            {/* Search Input */}
            <div className="search-container">
              <Search
                size={14}
                style={{
                  position: 'absolute',
                  left: 9,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--color-muted-foreground)',
                  pointerEvents: 'none',
                }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search alerts (invoice, order, tag, SKU)..."
              />
            </div>

            {/* Category Dropdown */}
            <select value={selectedType} onChange={(e) => setSelectedType(e.target.value)} aria-label="Filter by Category">
              <option value="ALL">All Categories ({categoryCounts.ALL || 0})</option>
              {(Object.keys(TYPE_CONFIG) as NotifType[]).map((typeKey) => (
                <option key={typeKey} value={typeKey}>
                  {TYPE_CONFIG[typeKey].label} ({categoryCounts[typeKey] || 0})
                </option>
              ))}
            </select>

            {/* Priority Dropdown */}
            <select value={selectedPriority} onChange={(e) => setSelectedPriority(e.target.value)} aria-label="Filter by Priority">
              <option value="ALL">All Priorities</option>
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>

            {/* Status Dropdown */}
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'UNREAD' | 'READ')} aria-label="Filter by Read Status">
              <option value="ALL">All Status</option>
              <option value="UNREAD">Unread Only ({unreadCount})</option>
              <option value="READ">Read Only ({notifications.length - unreadCount})</option>
            </select>

            {/* Time Dropdown */}
            <select value={timeFilter} onChange={(e) => setTimeFilter(e.target.value as 'ALL' | 'TODAY' | 'WEEK' | 'OLDER')} aria-label="Filter by Time">
              <option value="ALL">All Time</option>
              <option value="TODAY">Today (24h)</option>
              <option value="WEEK">Last 7 Days</option>
              <option value="OLDER">Older</option>
            </select>

            {/* Clear Button */}
            {isAlertFiltered && (
              <button
                type="button"
                onClick={clearAlertFilters}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)',
                  color: 'hsl(var(--destructive))',
                  border: 'none',
                }}
              >
                <RotateCcw size={12} /> Clear
              </button>
            )}

            <div style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>
              Showing {filteredNotifications.length} of {notifications.length}
            </div>
          </div>

          {/* Action Toolbar & Bulk Action Ribbon */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, padding: '4px 2px' }}>
            {/* Multi-Select Status Ribbon */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={allFilteredSelected}
                  onChange={handleSelectAll}
                  aria-label="Select all visible alerts"
                />
                <span>Select All</span>
              </label>

              {selectedIds.length > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 11, background: 'color-mix(in srgb, hsl(var(--primary)) 16%, transparent)', color: 'hsl(var(--primary))', padding: '2px 8px', borderRadius: 4, fontWeight: 700 }}>
                    {selectedIds.length} selected
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      bulkMarkAsRead(selectedIds)
                      setSelectedIds([])
                    }}
                    className="btn btn-secondary"
                    style={{ height: 28, fontSize: 11, padding: '0 8px', display: 'flex', alignItems: 'center', gap: 4 }}
                  >
                    <CheckCheck size={12} /> Bulk Mark Read
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      bulkMarkAsUnread(selectedIds)
                      setSelectedIds([])
                    }}
                    className="btn btn-secondary"
                    style={{ height: 28, fontSize: 11, padding: '0 8px', display: 'flex', alignItems: 'center', gap: 4 }}
                  >
                    <EyeOff size={12} /> Bulk Mark Unread
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      bulkDelete(selectedIds)
                      setSelectedIds([])
                    }}
                    style={{ height: 28, fontSize: 11, padding: '0 8px', display: 'flex', alignItems: 'center', gap: 4, background: 'color-mix(in srgb, hsl(var(--destructive)) 14%, transparent)', color: 'hsl(var(--destructive))', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600 }}
                  >
                    <Trash2 size={12} /> Bulk Delete
                  </button>
                </div>
              )}
            </div>

            {/* General Actions */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllAsRead}
                  className="btn btn-secondary"
                  style={{ height: 28, fontSize: 11, padding: '0 10px', display: 'flex', alignItems: 'center', gap: 4 }}
                >
                  <CheckCheck size={12} /> Mark all read
                </button>
              )}

              {notifications.some((n) => n.read) && (
                <button
                  type="button"
                  onClick={clearAllRead}
                  className="btn btn-secondary"
                  style={{ height: 28, fontSize: 11, padding: '0 10px', display: 'flex', alignItems: 'center', gap: 4 }}
                >
                  <Trash2 size={12} /> Clear read
                </button>
              )}

              <button
                type="button"
                onClick={() => exportAlertsCsv(filteredNotifications)}
                className="btn btn-secondary"
                title="Export filtered alerts as CSV file"
                style={{ height: 28, fontSize: 11, padding: '0 10px', display: 'flex', alignItems: 'center', gap: 4 }}
              >
                <Download size={12} /> Export CSV
              </button>

              <button
                type="button"
                onClick={playNotificationSound}
                className="btn btn-secondary"
                title="Play test audio chime"
                style={{ height: 28, fontSize: 11, padding: '0 8px', display: 'flex', alignItems: 'center', gap: 4 }}
              >
                <Volume2 size={12} />
              </button>

              <button
                type="button"
                onClick={resetToDefault}
                className="btn btn-secondary"
                title="Reset to default mock alerts"
                style={{ height: 28, fontSize: 11, padding: '0 8px', display: 'flex', alignItems: 'center', gap: 4 }}
              >
                <RotateCcw size={12} /> Demo
              </button>
            </div>
          </div>

          {/* Notifications Feed */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {filteredNotifications.length === 0 ? (
              <div
                style={{
                  padding: 40,
                  borderRadius: 8,
                  background: 'hsl(var(--card))',
                  border: '1px solid hsl(var(--border))',
                  textAlign: 'center',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'hsl(var(--muted))', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'hsl(var(--muted-foreground))' }}>
                  <BellOff size={20} />
                </div>
                <div style={{ fontSize: 14, fontWeight: 600, color: 'hsl(var(--foreground))' }}>No alerts found</div>
                <div style={{ fontSize: 12, color: 'hsl(var(--muted-foreground))', maxWidth: 320 }}>
                  {searchQuery ? `No alerts match "${searchQuery}". Try a different keyword.` : 'Your alert inbox is completely clear!'}
                </div>
                {isAlertFiltered && (
                  <button type="button" onClick={clearAlertFilters} className="btn btn-secondary" style={{ height: 28, fontSize: 11, marginTop: 4 }}>
                    Reset Filters
                  </button>
                )}
              </div>
            ) : (
              filteredNotifications.map((item) => {
                const cfg = TYPE_CONFIG[item.type] ?? TYPE_CONFIG.SYSTEM
                const priorityBadge = PRIORITY_BADGES[item.priority ?? 'low']
                const isUnread = !item.read
                const isSelected = selectedIds.includes(item.id)

                return (
                  <div
                    key={item.id}
                    style={{
                      padding: '12px 14px',
                      borderRadius: 8,
                      background: isUnread
                        ? 'color-mix(in srgb, hsl(var(--primary)) 5%, hsl(var(--card)))'
                        : 'hsl(var(--card))',
                      borderWidth: '1px 1px 1px 3px',
                      borderStyle: 'solid',
                      borderColor: isSelected
                        ? 'hsl(var(--primary))'
                        : isUnread
                        ? 'color-mix(in srgb, hsl(var(--primary)) 30%, hsl(var(--border))) color-mix(in srgb, hsl(var(--primary)) 30%, hsl(var(--border))) color-mix(in srgb, hsl(var(--primary)) 30%, hsl(var(--border))) hsl(var(--primary))'
                        : 'hsl(var(--border)) hsl(var(--border)) hsl(var(--border)) transparent',
                      display: 'flex',
                      gap: 12,
                      alignItems: 'flex-start',
                      transition: 'background 0.15s ease',
                    }}
                  >
                    {/* Checkbox */}
                    <div style={{ paddingTop: 2 }}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => handleToggleSelect(item.id)}
                        aria-label={`Select alert ${item.title}`}
                      />
                    </div>

                    {/* Category Icon */}
                    <div
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 6,
                        background: cfg.bg,
                        color: cfg.color,
                        border: `1px solid ${cfg.border}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {cfg.icon}
                    </div>

                    {/* Alert Content */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 2 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 9.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: cfg.color, background: cfg.bg, padding: '1px 5px', borderRadius: 3, border: `1px solid ${cfg.border}` }}>
                            {cfg.label}
                          </span>
                          {(item.priority === 'high' || item.priority === 'critical') && (
                            <span style={{ fontSize: 9.5, fontWeight: 700, color: priorityBadge.color, background: priorityBadge.bg, padding: '1px 5px', borderRadius: 3 }}>
                              {priorityBadge.label}
                            </span>
                          )}
                          {isUnread && (
                            <span style={{ fontSize: 9.5, fontWeight: 700, color: 'hsl(var(--primary))', background: 'color-mix(in srgb, hsl(var(--primary)) 16%, transparent)', padding: '1px 5px', borderRadius: 6 }}>
                              New
                            </span>
                          )}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 11, color: 'hsl(var(--muted-foreground))', display: 'flex', alignItems: 'center', gap: 3 }}>
                            <Clock size={11} />
                            {item.time}
                          </span>
                          <button
                            type="button"
                            onClick={() => dismissNotification(item.id)}
                            title="Dismiss alert"
                            style={{ background: 'none', border: 'none', color: 'hsl(var(--muted-foreground))', padding: 2, cursor: 'pointer', display: 'flex', borderRadius: 4 }}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      </div>

                      <div
                        onClick={() => setInspectItem(item)}
                        style={{ fontSize: 13, fontWeight: isUnread ? 700 : 600, color: 'hsl(var(--foreground))', cursor: 'pointer' }}
                      >
                        {item.title}
                      </div>

                      <div
                        onClick={() => setInspectItem(item)}
                        style={{ fontSize: 12, color: 'hsl(var(--muted-foreground))', marginTop: 2, lineHeight: 1.4, cursor: 'pointer' }}
                      >
                        {item.message}
                      </div>

                      {/* Card Action Row */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                        {item.actionLabel && item.actionUrl ? (
                          <button
                            type="button"
                            onClick={() => handleAction(item)}
                            className="btn btn-primary"
                            style={{ height: 26, fontSize: 11, padding: '0 8px', display: 'flex', alignItems: 'center', gap: 4 }}
                          >
                            <span>{item.actionLabel}</span>
                            <ArrowRight size={11} />
                          </button>
                        ) : (
                          <div />
                        )}

                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <button
                            type="button"
                            onClick={() => setInspectItem(item)}
                            className="btn btn-secondary"
                            style={{ height: 24, fontSize: 10.5, padding: '0 6px', display: 'flex', alignItems: 'center', gap: 3 }}
                          >
                            <Eye size={11} /> Details
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleRead(item.id)}
                            className="btn btn-secondary"
                            style={{ height: 24, fontSize: 10.5, padding: '0 6px', display: 'flex', alignItems: 'center', gap: 3 }}
                          >
                            {isUnread ? <CheckCircle2 size={11} /> : <EyeOff size={11} />}
                            {isUnread ? 'Mark read' : 'Mark unread'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </>
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* TAB 2: SYSTEM ANNOUNCEMENTS                                            */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'system' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Top Announcement Toolbar */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h2 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Megaphone size={16} style={{ color: '#8b5cf6' }} /> Official Company Announcements
              </h2>
              <p style={{ margin: '2px 0 0', fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                Directives, compliance notices, GST deadlines, and official showroom operating updates
              </p>
            </div>

            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                onClick={() => setShowCreateAnnouncement(true)}
                className="btn btn-primary"
                style={{ height: 32, fontSize: 12, padding: '0 12px', display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <Plus size={14} /> Post Announcement
              </button>
              <button
                type="button"
                onClick={resetAnnouncements}
                className="btn btn-secondary"
                title="Reset sample announcements"
                style={{ height: 32, fontSize: 12, padding: '0 8px' }}
              >
                <RotateCcw size={13} />
              </button>
            </div>
          </div>

          {/* Compact Announcement Filters */}
          <div className="admin-filter-bar">
            <div className="search-container">
              <Search
                size={14}
                style={{
                  position: 'absolute',
                  left: 9,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--color-muted-foreground)',
                  pointerEvents: 'none',
                }}
              />
              <input
                type="text"
                value={announcementSearch}
                onChange={(e) => setAnnouncementSearch(e.target.value)}
                placeholder="Search announcements (e.g. BIS, GST, Holiday)..."
              />
            </div>

            <select
              value={announcementCategory}
              onChange={(e) => setAnnouncementCategory(e.target.value)}
              aria-label="Filter by Category"
            >
              <option value="ALL">All Categories</option>
              <option value="COMPLIANCE">Compliance & BIS</option>
              <option value="POLICY">Operating Policies</option>
              <option value="MAINTENANCE">Maintenance</option>
              <option value="UPDATE">Software Updates</option>
            </select>

            {(announcementSearch || announcementCategory !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setAnnouncementSearch('')
                  setAnnouncementCategory('ALL')
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)',
                  color: 'hsl(var(--destructive))',
                  border: 'none',
                }}
              >
                <RotateCcw size={12} /> Clear
              </button>
            )}

            <div style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>
              Showing {filteredAnnouncements.length} announcements
            </div>
          </div>

          {/* Announcements Feed */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {filteredAnnouncements.length === 0 ? (
              <div style={{ padding: 40, textAlign: 'center', background: 'var(--color-card)', borderRadius: 8, border: '1px solid var(--color-border)', color: 'var(--color-muted-foreground)', fontSize: 13 }}>
                No announcements match your search criteria.
              </div>
            ) : (
              filteredAnnouncements.map((a) => {
                const catColor = ANNOUNCEMENT_CATEGORY_COLORS[a.category] ?? ANNOUNCEMENT_CATEGORY_COLORS.UPDATE

                return (
                  <article
                    key={a.id}
                    style={{
                      background: 'var(--color-card)',
                      borderRadius: 8,
                      border: a.pinned ? '1px solid color-mix(in srgb, #f59e0b 40%, var(--color-border))' : '1px solid var(--color-border)',
                      padding: 14,
                      position: 'relative',
                      boxShadow: a.pinned ? '0 2px 10px rgba(245, 158, 11, 0.08)' : 'none',
                    }}
                  >
                    {/* Header Row */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        {a.pinned && (
                          <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: 'color-mix(in srgb, #f59e0b 16%, transparent)', color: '#f59e0b', display: 'flex', alignItems: 'center', gap: 3 }}>
                            <Pin size={10} /> PINNED
                          </span>
                        )}
                        <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: catColor.bg, color: catColor.color }}>
                          {a.category}
                        </span>
                        <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 6px', borderRadius: 4, background: 'hsl(var(--muted))', color: 'var(--color-muted-foreground)' }}>
                          Audience: {a.targetAudience.replace('_', ' ')}
                        </span>
                        {!a.read && (
                          <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 8, background: 'color-mix(in srgb, #8b5cf6 20%, transparent)', color: '#8b5cf6' }}>
                            Unread
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                          {a.author} · {a.date}
                        </span>
                        <button
                          type="button"
                          onClick={() => togglePinAnnouncement(a.id)}
                          title={a.pinned ? 'Unpin announcement' : 'Pin announcement'}
                          style={{ background: 'none', border: 'none', color: a.pinned ? '#f59e0b' : 'var(--color-muted-foreground)', cursor: 'pointer', padding: 2 }}
                        >
                          {a.pinned ? <PinOff size={13} /> : <Pin size={13} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => dismissAnnouncement(a.id)}
                          title="Dismiss announcement"
                          style={{ background: 'none', border: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer', padding: 2 }}
                        >
                          <X size={13} />
                        </button>
                      </div>
                    </div>

                    <h3 style={{ fontSize: 14, fontWeight: 700, margin: '0 0 6px 0', color: 'var(--color-foreground)' }}>
                      {a.title}
                    </h3>

                    <p style={{ fontSize: 12.5, lineHeight: 1.5, color: 'var(--color-muted-foreground)', margin: '0 0 10px 0' }}>
                      {a.content}
                    </p>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, borderTop: '1px solid var(--color-border)', paddingTop: 8 }}>
                      {a.linkUrl ? (
                        <button
                          type="button"
                          onClick={() => {
                            markAnnouncementAsRead(a.id)
                            navigate(a.linkUrl!)
                          }}
                          className="btn btn-primary"
                          style={{ height: 26, fontSize: 11, padding: '0 10px', display: 'flex', alignItems: 'center', gap: 4 }}
                        >
                          <span>{a.linkLabel || 'Open Related Page'}</span>
                          <ExternalLink size={11} />
                        </button>
                      ) : (
                        <div />
                      )}

                      {!a.read && (
                        <button
                          type="button"
                          onClick={() => markAnnouncementAsRead(a.id)}
                          className="btn btn-secondary"
                          style={{ height: 26, fontSize: 11, padding: '0 8px', display: 'flex', alignItems: 'center', gap: 4 }}
                        >
                          <CheckCircle2 size={12} /> Acknowledge & Mark Read
                        </button>
                      )}
                    </div>
                  </article>
                )
              })
            )}
          </div>
        </div>
      )}

      {/* ────────────────────────────────────────────────────────────────────── */}
      {/* TAB 3: CHANNELS & PREFERENCES                                          */}
      {/* ────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'preferences' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h2 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <SlidersHorizontal size={16} style={{ color: 'hsl(var(--primary))' }} /> Delivery Channels & Notification Triggers
              </h2>
              <p style={{ margin: '2px 0 0', fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>
                Configure real-time audio chimes, WhatsApp gateways, SMS dispatches, and minimum stock threshold triggers
              </p>
            </div>

            <button
              type="button"
              onClick={resetPreferences}
              className="btn btn-secondary"
              style={{ height: 32, fontSize: 12, padding: '0 10px', display: 'flex', alignItems: 'center', gap: 4 }}
            >
              <RotateCcw size={12} /> Reset Defaults
            </button>
          </div>

          {/* Preferences Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14 }}>
            {/* Delivery Channels Card */}
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 14 }}>
              <h3 style={{ fontSize: 13, fontWeight: 700, margin: '0 0 10px 0', color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Radio size={14} style={{ color: 'hsl(var(--primary))' }} /> Active Delivery Channels
              </h3>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
                  <span style={{ fontSize: 12.5, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Bell size={13} style={{ color: 'hsl(var(--primary))' }} /> In-App Notification Hub & Badges
                  </span>
                  <input
                    type="checkbox"
                    checked={preferences.channels.inApp}
                    onChange={(e) => updatePreferences({ channels: { ...preferences.channels, inApp: e.target.checked } })}
                  />
                </label>

                <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
                  <span style={{ fontSize: 12.5, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Smartphone size={13} style={{ color: '#10b981' }} /> WhatsApp Business Notifications (via Gateway)
                  </span>
                  <input
                    type="checkbox"
                    checked={preferences.channels.whatsapp}
                    onChange={(e) => updatePreferences({ channels: { ...preferences.channels, whatsapp: e.target.checked } })}
                  />
                </label>

                <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
                  <span style={{ fontSize: 12.5, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <MessageSquare size={13} style={{ color: '#3b82f6' }} /> SMS Overdue & Security OTP Dispatches
                  </span>
                  <input
                    type="checkbox"
                    checked={preferences.channels.sms}
                    onChange={(e) => updatePreferences({ channels: { ...preferences.channels, sms: e.target.checked } })}
                  />
                </label>

                <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
                  <span style={{ fontSize: 12.5, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Mail size={13} style={{ color: '#8b5cf6' }} /> Email Daily Reconciliation Digest
                  </span>
                  <input
                    type="checkbox"
                    checked={preferences.channels.email}
                    onChange={(e) => updatePreferences({ channels: { ...preferences.channels, email: e.target.checked } })}
                  />
                </label>
              </div>

              {/* Sound Audio Ping */}
              <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12.5, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  {preferences.soundEnabled ? <Volume2 size={13} style={{ color: '#f59e0b' }} /> : <VolumeX size={13} />}
                  Audio Chime on Critical Alerts
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button
                    type="button"
                    onClick={playNotificationSound}
                    className="btn btn-secondary"
                    style={{ height: 26, fontSize: 11, padding: '0 8px' }}
                  >
                    Test Chime
                  </button>
                  <input
                    type="checkbox"
                    checked={preferences.soundEnabled}
                    onChange={(e) => updatePreferences({ soundEnabled: e.target.checked })}
                  />
                </div>
              </div>
            </div>

            {/* Threshold Triggers Card */}
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 14 }}>
              <h3 style={{ fontSize: 13, fontWeight: 700, margin: '0 0 10px 0', color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <AlertTriangle size={14} style={{ color: '#f59e0b' }} /> Operational Alert Thresholds
              </h3>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                    <span style={{ color: 'var(--color-muted-foreground)' }}>Low Stock Reorder Alert Trigger</span>
                    <strong style={{ color: 'var(--color-foreground)' }}>{preferences.thresholds.lowStockThreshold} pieces</strong>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="10"
                    value={preferences.thresholds.lowStockThreshold}
                    onChange={(e) => updatePreferences({ thresholds: { ...preferences.thresholds, lowStockThreshold: Number(e.target.value) } })}
                    style={{ width: '100%' }}
                  />
                  <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Triggers when jewellery items in any counter fall at or below this count.</div>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                    <span style={{ color: 'var(--color-muted-foreground)' }}>Customer Payment Overdue Trigger</span>
                    <strong style={{ color: 'var(--color-foreground)' }}>{preferences.thresholds.overdueDaysThreshold} days</strong>
                  </div>
                  <input
                    type="range"
                    min="7"
                    max="60"
                    step="7"
                    value={preferences.thresholds.overdueDaysThreshold}
                    onChange={(e) => updatePreferences({ thresholds: { ...preferences.thresholds, overdueDaysThreshold: Number(e.target.value) } })}
                    style={{ width: '100%' }}
                  />
                  <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Triggers credit reminders for unpaid retail invoice balances.</div>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                    <span style={{ color: 'var(--color-muted-foreground)' }}>Discount Requiring Owner/Admin Approval</span>
                    <strong style={{ color: 'var(--color-foreground)' }}>{preferences.thresholds.largeDiscountApprovalPercent}%</strong>
                  </div>
                  <input
                    type="range"
                    min="2"
                    max="20"
                    value={preferences.thresholds.largeDiscountApprovalPercent}
                    onChange={(e) => updatePreferences({ thresholds: { ...preferences.thresholds, largeDiscountApprovalPercent: Number(e.target.value) } })}
                    style={{ width: '100%' }}
                  />
                  <div style={{ fontSize: 10.5, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Generates instant approval notification when POS cashier requests override.</div>
                </div>
              </div>
            </div>
          </div>

          {/* Save Button */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 4 }}>
            <button
              type="button"
              onClick={() => {
                setSavedPrefsNotice(true)
                setTimeout(() => setSavedPrefsNotice(false), 3000)
              }}
              className="btn btn-primary"
              style={{ height: 34, fontSize: 12.5, padding: '0 16px', display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <CheckCircle2 size={14} /> Save Preferences
            </button>
            {savedPrefsNotice && (
              <span style={{ fontSize: 12, color: 'hsl(142,60%,42%)', fontWeight: 600 }}>
                Notification channels and threshold settings saved successfully!
              </span>
            )}
          </div>
        </div>
      )}

      {/* ─── Detail Modal ─── */}
      {inspectItem && (
        <AlertDetailModal
          item={inspectItem}
          onClose={() => setInspectItem(null)}
          onAction={handleAction}
          onToggleRead={toggleRead}
          onDismiss={dismissNotification}
        />
      )}

      {/* ─── Create Announcement Modal ─── */}
      {showCreateAnnouncement && (
        <CreateAnnouncementModal
          onClose={() => setShowCreateAnnouncement(false)}
          onSubmit={addAnnouncement}
        />
      )}
    </div>
  )
}

export default Notifications
