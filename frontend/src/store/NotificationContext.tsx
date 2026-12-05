import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export type NotifType = 
  | 'APPROVAL' 
  | 'ORDER_READY' 
  | 'REPAIR_READY' 
  | 'STOCK_ALERT' 
  | 'PRICE_CHANGE' 
  | 'PAYMENT' 
  | 'SYSTEM'

export type NotifPriority = 'low' | 'medium' | 'high' | 'critical'

export interface NotificationItem {
  id: string
  type: NotifType
  title: string
  message: string
  time: string
  timestamp: number
  read: boolean
  actionLabel?: string
  actionUrl?: string
  priority?: NotifPriority
}

export type AnnouncementCategory = 'COMPLIANCE' | 'MAINTENANCE' | 'POLICY' | 'UPDATE'
export type AnnouncementPriority = 'CRITICAL' | 'IMPORTANT' | 'INFO'
export type TargetAudience = 'ALL_STAFF' | 'MANAGERS' | 'CASHIERS' | 'GOLDSMITHS'

export interface SystemAnnouncement {
  id: string
  title: string
  content: string
  date: string
  timestamp: number
  author: string
  category: AnnouncementCategory
  priority: AnnouncementPriority
  targetAudience: TargetAudience
  pinned: boolean
  read: boolean
  linkUrl?: string
  linkLabel?: string
}

export interface NotificationPreferences {
  soundEnabled: boolean
  desktopNotifications: boolean
  channels: {
    inApp: boolean
    whatsapp: boolean
    sms: boolean
    email: boolean
  }
  categories: {
    approvals: boolean
    orders: boolean
    repairs: boolean
    stockAlerts: boolean
    priceChanges: boolean
    payments: boolean
    systemAnnouncements: boolean
  }
  thresholds: {
    lowStockThreshold: number
    overdueDaysThreshold: number
    largeDiscountApprovalPercent: number
  }
}

export const DEFAULT_PREFERENCES: NotificationPreferences = {
  soundEnabled: true,
  desktopNotifications: false,
  channels: {
    inApp: true,
    whatsapp: true,
    sms: true,
    email: false,
  },
  categories: {
    approvals: true,
    orders: true,
    repairs: true,
    stockAlerts: true,
    priceChanges: true,
    payments: true,
    systemAnnouncements: true,
  },
  thresholds: {
    lowStockThreshold: 2,
    overdueDaysThreshold: 14,
    largeDiscountApprovalPercent: 5,
  },
}

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'N-1',
    type: 'APPROVAL',
    title: 'Discount Exception Request',
    message: 'Discount Exception 15% requested by Amit for Invoice #INV-2024-089 (Threshold: 5%).',
    time: '10m ago',
    timestamp: Date.now() - 10 * 60 * 1000,
    read: false,
    actionLabel: 'Review Approval',
    actionUrl: '/approvals',
    priority: 'high',
  },
  {
    id: 'N-2',
    type: 'ORDER_READY',
    title: 'Custom Order ORD-2091 Ready',
    message: 'Gold Bridal Necklace (ORD-2091) completed by Karigar Ramesh and ready for delivery.',
    time: '45m ago',
    timestamp: Date.now() - 45 * 60 * 1000,
    read: false,
    actionLabel: 'View Order',
    actionUrl: '/orders',
    priority: 'medium',
  },
  {
    id: 'N-3',
    type: 'STOCK_ALERT',
    title: 'Low Stock Threshold Alert',
    message: 'Diamond Solitaire Rings (0.50 ct, 18K White Gold) are below reorder level (1 piece left).',
    time: '2h ago',
    timestamp: Date.now() - 2 * 60 * 60 * 1000,
    read: false,
    actionLabel: 'Inspect Inventory',
    actionUrl: '/inventory',
    priority: 'high',
  },
  {
    id: 'N-4',
    type: 'PRICE_CHANGE',
    title: 'Gold Board Rate Updated',
    message: "Today's 22K Gold market rate updated to ₹7,290/g (+₹40/g).",
    time: '3h ago',
    timestamp: Date.now() - 3 * 60 * 60 * 1000,
    read: true,
    actionLabel: 'View Gold Rates',
    actionUrl: '/gold-rates',
    priority: 'low',
  },
  {
    id: 'N-5',
    type: 'REPAIR_READY',
    title: 'Repair Job Completed',
    message: 'REP-1104 (Diamond ring resizing & prong retipping) quality inspection approved.',
    time: '5h ago',
    timestamp: Date.now() - 5 * 60 * 60 * 1000,
    read: true,
    actionLabel: 'View Repairs',
    actionUrl: '/repairs',
    priority: 'low',
  },
  {
    id: 'N-6',
    type: 'PAYMENT',
    title: 'Payment Outstanding Reminder',
    message: 'Invoice #INV-2024-042 has ₹45,000 balance overdue by 14 days for Vikram Mehta.',
    time: '1d ago',
    timestamp: Date.now() - 24 * 60 * 60 * 1000,
    read: true,
    actionLabel: 'View Customer',
    actionUrl: '/customers',
    priority: 'medium',
  },
  {
    id: 'N-7',
    type: 'SYSTEM',
    title: 'GST & Daily Sales Sync',
    message: 'Daily sales reconciliation & GST e-Invoice synchronization executed successfully.',
    time: '1d ago',
    timestamp: Date.now() - 26 * 60 * 60 * 1000,
    read: true,
    actionLabel: 'View Sales Report',
    actionUrl: '/sales-report',
    priority: 'low',
  },
]

export const INITIAL_ANNOUNCEMENTS: SystemAnnouncement[] = [
  {
    id: 'SA-1',
    title: 'Mandatory BIS 6-Digit HUID Verification Directive',
    content: 'As per Bureau of Indian Standards (BIS) Hallmarking regulations, all gold jewellery tags created from November 2026 must be verified with active 6-character alphanumeric HUID before display in retail counters. Ensure all unhallmarked pieces are submitted to approved AHC centers.',
    date: '18 Nov 2026',
    timestamp: Date.now() - 2 * 60 * 60 * 1000,
    author: 'Compliance Directorate',
    category: 'COMPLIANCE',
    priority: 'CRITICAL',
    targetAudience: 'ALL_STAFF',
    pinned: true,
    read: false,
    linkUrl: '/qc?tab=hallmarking',
    linkLabel: 'Open QC Hallmarking',
  },
  {
    id: 'SA-2',
    title: 'GSTR-1 & GSTR-3B Monthly Return Reconciliation Due Nov 20',
    content: 'All pending B2B sales invoices, debit notes, credit notes, and purchase return entries for the previous tax cycle must be finalized by 6:00 PM on 19th November for automated GST portal synchronization.',
    date: '17 Nov 2026',
    timestamp: Date.now() - 24 * 60 * 60 * 1000,
    author: 'Accounts & Tax Cell',
    category: 'COMPLIANCE',
    priority: 'IMPORTANT',
    targetAudience: 'MANAGERS',
    pinned: false,
    read: false,
    linkUrl: '/gst',
    linkLabel: 'View GST Returns',
  },
  {
    id: 'SA-3',
    title: 'Diwali & Dhanteras Festive Hours & Armored Bullion Transit Protocol',
    content: 'Showrooms will remain open from 9:30 AM to 10:30 PM throughout the festive peak. All inter-branch bullion and finished diamond stock transfers exceeding ₹10,00,000 must utilize tamper-evident security bags and armored van dispatch verification.',
    date: '16 Nov 2026',
    timestamp: Date.now() - 48 * 60 * 60 * 1000,
    author: 'Operations & Security HQ',
    category: 'POLICY',
    priority: 'IMPORTANT',
    targetAudience: 'ALL_STAFF',
    pinned: true,
    read: true,
    linkUrl: '/logistics',
    linkLabel: 'View Logistics Dispatch',
  },
  {
    id: 'SA-4',
    title: 'JewelOS Core v2.4 Release: Compact Admin Toolbars & Instant Rate Sync',
    content: 'System update v2.4 has deployed streamlined administration filters, multi-branch customer advance ledgers, and live gold board rate ticker auto-refresh without page reloads.',
    date: '15 Nov 2026',
    timestamp: Date.now() - 72 * 60 * 60 * 1000,
    author: 'System Engineering',
    category: 'UPDATE',
    priority: 'INFO',
    targetAudience: 'ALL_STAFF',
    pinned: false,
    read: true,
    linkUrl: '/audit',
    linkLabel: 'View Audit Trail',
  },
]

const NOTIFS_STORAGE_KEY = 'jewelos_notifications_v1'
const ANNOUNCEMENTS_STORAGE_KEY = 'jewelos_announcements_v1'
const PREFS_STORAGE_KEY = 'jewelos_notif_prefs_v1'

export function playChimeSound() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const now = ctx.currentTime

    // Tone 1: Gold chime 587.33 Hz (D5)
    const osc1 = ctx.createOscillator()
    const gain1 = ctx.createGain()
    osc1.type = 'sine'
    osc1.frequency.setValueAtTime(587.33, now)
    gain1.gain.setValueAtTime(0.12, now)
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35)
    osc1.connect(gain1)
    gain1.connect(ctx.destination)
    osc1.start(now)
    osc1.stop(now + 0.35)

    // Tone 2: Harmonic 880 Hz (A5)
    const osc2 = ctx.createOscillator()
    const gain2 = ctx.createGain()
    osc2.type = 'sine'
    osc2.frequency.setValueAtTime(880, now + 0.12)
    gain2.gain.setValueAtTime(0.15, now + 0.12)
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.55)
    osc2.connect(gain2)
    gain2.connect(ctx.destination)
    osc2.start(now + 0.12)
    osc2.stop(now + 0.55)
  } catch {
    // Graceful fallback
  }
}

interface NotificationContextValue {
  // Alerts
  notifications: NotificationItem[]
  unreadCount: number
  markAsRead: (id: string) => void
  markAsUnread: (id: string) => void
  toggleRead: (id: string) => void
  markAllAsRead: () => void
  dismissNotification: (id: string) => void
  clearAllRead: () => void
  bulkMarkAsRead: (ids: string[]) => void
  bulkMarkAsUnread: (ids: string[]) => void
  bulkDelete: (ids: string[]) => void
  resetToDefault: () => void
  addNotification: (item: Omit<NotificationItem, 'id' | 'timestamp' | 'read' | 'time'>) => void

  // System Announcements
  announcements: SystemAnnouncement[]
  unreadAnnouncementsCount: number
  addAnnouncement: (item: Omit<SystemAnnouncement, 'id' | 'timestamp' | 'date' | 'read'>) => void
  markAnnouncementAsRead: (id: string) => void
  togglePinAnnouncement: (id: string) => void
  dismissAnnouncement: (id: string) => void
  resetAnnouncements: () => void

  // Preferences
  preferences: NotificationPreferences
  updatePreferences: (patch: Partial<NotificationPreferences>) => void
  resetPreferences: () => void
  playNotificationSound: () => void
}

const NotificationContext = createContext<NotificationContextValue | null>(null)

export function NotificationProvider({ children }: { children: ReactNode }) {
  // ─── Notifications State ───
  const [notifications, setNotifications] = useState<NotificationItem[]>(() => {
    try {
      const stored = localStorage.getItem(NOTIFS_STORAGE_KEY)
      if (stored) {
        const parsed = JSON.parse(stored)
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed
        }
      }
    } catch {
      // Fallback
    }
    return INITIAL_NOTIFICATIONS
  })

  // ─── Announcements State ───
  const [announcements, setAnnouncements] = useState<SystemAnnouncement[]>(() => {
    try {
      const stored = localStorage.getItem(ANNOUNCEMENTS_STORAGE_KEY)
      if (stored) {
        const parsed = JSON.parse(stored)
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed
        }
      }
    } catch {
      // Fallback
    }
    return INITIAL_ANNOUNCEMENTS
  })

  // ─── Preferences State ───
  const [preferences, setPreferences] = useState<NotificationPreferences>(() => {
    try {
      const stored = localStorage.getItem(PREFS_STORAGE_KEY)
      if (stored) {
        return { ...DEFAULT_PREFERENCES, ...JSON.parse(stored) }
      }
    } catch {
      // Fallback
    }
    return DEFAULT_PREFERENCES
  })

  useEffect(() => {
    try {
      localStorage.setItem(NOTIFS_STORAGE_KEY, JSON.stringify(notifications))
    } catch {
      // Handle storage quota issues silently
    }
  }, [notifications])

  useEffect(() => {
    try {
      localStorage.setItem(ANNOUNCEMENTS_STORAGE_KEY, JSON.stringify(announcements))
    } catch {
      // Silently handle quota
    }
  }, [announcements])

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(preferences))
    } catch {
      // Silently handle quota
    }
  }, [preferences])

  const unreadCount = notifications.filter((n) => !n.read).length
  const unreadAnnouncementsCount = announcements.filter((a) => !a.read).length

  // Alert Actions
  const markAsRead = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)))
  }

  const markAsUnread = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: false } : n)))
  }

  const toggleRead = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: !n.read } : n)))
  }

  const markAllAsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
  }

  const dismissNotification = (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id))
  }

  const clearAllRead = () => {
    setNotifications((prev) => prev.filter((n) => !n.read))
  }

  const bulkMarkAsRead = (ids: string[]) => {
    setNotifications((prev) => prev.map((n) => (ids.includes(n.id) ? { ...n, read: true } : n)))
  }

  const bulkMarkAsUnread = (ids: string[]) => {
    setNotifications((prev) => prev.map((n) => (ids.includes(n.id) ? { ...n, read: false } : n)))
  }

  const bulkDelete = (ids: string[]) => {
    setNotifications((prev) => prev.filter((n) => !ids.includes(n.id)))
  }

  const resetToDefault = () => {
    setNotifications(INITIAL_NOTIFICATIONS)
  }

  const addNotification = (item: Omit<NotificationItem, 'id' | 'timestamp' | 'read' | 'time'>) => {
    const newItem: NotificationItem = {
      ...item,
      id: `N-${Date.now()}`,
      time: 'Just now',
      timestamp: Date.now(),
      read: false,
    }
    setNotifications((prev) => [newItem, ...prev])
    if (preferences.soundEnabled) {
      playChimeSound()
    }
  }

  // Announcement Actions
  const addAnnouncement = (item: Omit<SystemAnnouncement, 'id' | 'timestamp' | 'date' | 'read'>) => {
    const now = new Date()
    const dateStr = now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    const newAnnouncement: SystemAnnouncement = {
      ...item,
      id: `SA-${Date.now()}`,
      date: dateStr,
      timestamp: Date.now(),
      read: false,
    }
    setAnnouncements((prev) => [newAnnouncement, ...prev])
    if (preferences.soundEnabled) {
      playChimeSound()
    }
  }

  const markAnnouncementAsRead = (id: string) => {
    setAnnouncements((prev) => prev.map((a) => (a.id === id ? { ...a, read: true } : a)))
  }

  const togglePinAnnouncement = (id: string) => {
    setAnnouncements((prev) => prev.map((a) => (a.id === id ? { ...a, pinned: !a.pinned } : a)))
  }

  const dismissAnnouncement = (id: string) => {
    setAnnouncements((prev) => prev.filter((a) => a.id !== id))
  }

  const resetAnnouncements = () => {
    setAnnouncements(INITIAL_ANNOUNCEMENTS)
  }

  // Preferences Actions
  const updatePreferences = (patch: Partial<NotificationPreferences>) => {
    setPreferences((prev) => ({
      ...prev,
      ...patch,
      channels: { ...prev.channels, ...(patch.channels || {}) },
      categories: { ...prev.categories, ...(patch.categories || {}) },
      thresholds: { ...prev.thresholds, ...(patch.thresholds || {}) },
    }))
  }

  const resetPreferences = () => {
    setPreferences(DEFAULT_PREFERENCES)
  }

  const playNotificationSound = () => {
    playChimeSound()
  }

  return (
    <NotificationContext.Provider
      value={{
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
        addNotification,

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
      }}
    >
      {children}
    </NotificationContext.Provider>
  )
}

export function useNotifications() {
  const context = useContext(NotificationContext)
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider')
  }
  return context
}
