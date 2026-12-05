import { useState, useEffect, useCallback, useMemo, useRef, useId } from 'react'
import { useSearchParams, useParams } from 'react-router-dom'
import {
  Terminal,
  Key,
  Webhook,
  Activity,
  Cpu,
  Database,
  Server,
  Plus,
  Trash2,
  Copy,
  Check,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  X,
  Play,
  Pause,
  Pencil,
  Eye,
  EyeOff,
  Download,
  Shield,
  Search,
  BookOpen,
} from 'lucide-react'
import { toast } from 'sonner'
import { StickyTableContainer } from '@/components/ui/StickyTableContainer'
import {
  developerApi,
  type ApiKey,
  type WebhookEndpoint,
  type WebhookDeliveryLog,
  type SystemHealthInfo,
  type EnvironmentConfigInfo,
} from '@/api/developerApi'

// ─── Style Constants ──────────────────────────────────────────────────────────
const S = {
  card: {
    background: 'var(--color-card)',
    border: '1px solid var(--color-border)',
    borderRadius: 8,
    boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
  } as React.CSSProperties,
  th: {
    textAlign: 'left' as const,
    padding: '10px 14px',
    fontSize: 11,
    fontWeight: 600,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.04em',
    color: 'var(--color-muted-foreground)',
    background: 'hsl(var(--muted))',
    borderBottom: '1px solid var(--color-border)',
    whiteSpace: 'nowrap' as const,
  },
  td: {
    padding: '12px 14px',
    fontSize: 13,
    color: 'var(--color-foreground)',
    borderBottom: '1px solid var(--color-border)',
    verticalAlign: 'middle' as const,
  },
  input: {
    width: '100%',
    boxSizing: 'border-box' as const,
    border: '1px solid var(--color-border)',
    borderRadius: 6,
    padding: '8px 12px',
    fontSize: 13,
    outline: 'none',
    fontFamily: 'inherit',
    color: 'var(--color-foreground)',
    background: 'var(--color-card)',
  } as React.CSSProperties,
  label: {
    display: 'block',
    fontSize: 12,
    fontWeight: 600,
    color: 'var(--color-foreground)',
    marginBottom: 6,
  } as React.CSSProperties,
  badgeActive: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    fontSize: 11,
    fontWeight: 600,
    padding: '2px 8px',
    borderRadius: 4,
    background: 'color-mix(in srgb, hsl(142, 60%, 45%) 14%, transparent)',
    color: 'hsl(142, 70%, 42%)',
    border: '1px solid color-mix(in srgb, hsl(142, 60%, 45%) 30%, transparent)',
    whiteSpace: 'nowrap' as const,
  } as React.CSSProperties,
  badgeRevoked: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    fontSize: 11,
    fontWeight: 600,
    padding: '2px 8px',
    borderRadius: 4,
    background: 'color-mix(in srgb, hsl(var(--destructive)) 14%, transparent)',
    color: 'hsl(var(--destructive))',
    border: '1px solid color-mix(in srgb, hsl(var(--destructive)) 30%, transparent)',
    whiteSpace: 'nowrap' as const,
  } as React.CSSProperties,
  badgeTest: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    fontSize: 11,
    fontWeight: 600,
    padding: '2px 8px',
    borderRadius: 4,
    background: 'color-mix(in srgb, hsl(45, 90%, 50%) 14%, transparent)',
    color: 'hsl(45, 95%, 42%)',
    border: '1px solid color-mix(in srgb, hsl(45, 90%, 50%) 30%, transparent)',
    whiteSpace: 'nowrap' as const,
  } as React.CSSProperties,
}

const AVAILABLE_SCOPES = [
  { id: 'inventory:read', label: 'Inventory Read', desc: 'Query stock levels, vaults, tags' },
  { id: 'inventory:write', label: 'Inventory Write', desc: 'Update items, stock transfers' },
  { id: 'pos:write', label: 'POS Billing', desc: 'Process sales transactions at counters' },
  { id: 'sales:read', label: 'Sales Read', desc: 'Read invoices, receipts, margins' },
  { id: 'customers:read', label: 'Customers Read', desc: 'Query customer profiles, ledger' },
  { id: 'rates:read', label: 'Board Rates Read', desc: 'Access daily gold & bullion rates' },
  { id: 'webhooks:manage', label: 'Webhooks Admin', desc: 'Configure webhook endpoints' },
  { id: '*', label: 'Full Admin (*)', desc: 'Unrestricted enterprise access' },
]

const AVAILABLE_EVENTS = [
  'inventory.stock_updated',
  'inventory.transfer_dispatched',
  'inventory.transfer_completed',
  'sales.invoice_created',
  'sales.payment_received',
  'qc.huid_verified',
  'qc.assay_tested',
  'rates.board_rate_changed',
  'system.alert',
]

type DeveloperSectionId = 'keys' | 'webhooks' | 'health' | 'env'

const DEVELOPER_SECTIONS: ReadonlyArray<{
  id: DeveloperSectionId
  label: string
  description: string
  icon: typeof Key
}> = [
  {
    id: 'keys',
    label: 'API Keys & Secrets',
    description: 'Issue scoped tokens, rotate expiring credentials, and revoke compromised keys.',
    icon: Key,
  },
  {
    id: 'webhooks',
    label: 'Webhooks & Events',
    description: 'Configure HMAC-signed HTTP event subscribers, inspect payloads, and track delivery health.',
    icon: Webhook,
  },
  {
    id: 'health',
    label: 'System Health & DB',
    description: 'Live Node.js process diagnostics, PostgreSQL connectivity latency, and schema record counts.',
    icon: Activity,
  },
  {
    id: 'env',
    label: 'Environment Config',
    description: 'Read-only runtime flags, masked database parameters, CORS origins, and feature modules.',
    icon: Server,
  },
]

function normalizeSection(raw: string | null | undefined): DeveloperSectionId {
  if (raw === 'webhooks' || raw === 'health' || raw === 'env' || raw === 'keys') {
    return raw
  }
  return 'keys'
}

type EffectiveKeyStatus = 'ACTIVE' | 'EXPIRED' | 'REVOKED'

function getEffectiveKeyStatus(key: ApiKey): EffectiveKeyStatus {
  if (key.status === 'REVOKED') return 'REVOKED'
  if (key.expiresAt && new Date(key.expiresAt).getTime() < Date.now()) {
    return 'EXPIRED'
  }
  return 'ACTIVE'
}

function formatUptime(totalSeconds: number): string {
  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const secs = totalSeconds % 60
  if (days > 0) return `${days}d ${hours}h ${minutes}m`
  if (hours > 0) return `${hours}h ${minutes}m ${secs}s`
  return `${minutes}m ${secs}s`
}

function formatPrettyJson(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    return raw
  }
}

// ─── Native Modal Dialog ──────────────────────────────────────────────────────
function Modal({
  title,
  onClose,
  children,
  lightDismiss = true,
}: {
  title: string
  onClose: () => void
  children: React.ReactNode
  lightDismiss?: boolean
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const pressedOutsideRef = useRef(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) {
        dialog.showModal()
      }
    } else {
      dialog.setAttribute('open', '')
    }

    return () => {
      if (dialog.open) {
        if (typeof dialog.close === 'function') {
          dialog.close()
        } else {
          dialog.removeAttribute('open')
        }
      }
    }
  }, [])

  const isOutsideDialog = (e: React.PointerEvent<HTMLDialogElement>, el: HTMLDialogElement) => {
    const r = el.getBoundingClientRect()
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
  }

  return (
    <dialog
      ref={dialogRef}
      className="dev-dialog"
      aria-labelledby={titleId}
      {...({ closedby: lightDismiss ? 'any' : 'closerequest' } as Record<string, string>)}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onPointerDown={(e) => {
        const el = dialogRef.current
        if (!lightDismiss || !el) return
        pressedOutsideRef.current = isOutsideDialog(e, el)
      }}
      onPointerUp={(e) => {
        const el = dialogRef.current
        if (!lightDismiss || !el) return
        if (pressedOutsideRef.current && isOutsideDialog(e, el)) {
          onClose()
        }
        pressedOutsideRef.current = false
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '14px 20px',
          borderBottom: '1px solid var(--color-border)',
          position: 'sticky',
          top: 0,
          background: 'var(--color-card)',
          zIndex: 2,
        }}
      >
        <h1 id={titleId} style={{ fontSize: 15, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
          {title}
        </h1>
        <button
          type="button"
          onClick={onClose}
          aria-label={`Close ${title}`}
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            color: 'var(--color-muted-foreground)',
            minWidth: 28,
            minHeight: 28,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 4,
          }}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <div style={{ padding: 20 }}>{children}</div>
    </dialog>
  )
}

// ─── Destructive / Action Confirmation Dialog ─────────────────────────────────
function ConfirmDialog({
  title,
  message,
  confirmLabel,
  destructive = true,
  busy = false,
  onConfirm,
  onClose,
}: {
  title: string
  message: string
  confirmLabel: string
  destructive?: boolean
  busy?: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <Modal title={title} onClose={onClose} lightDismiss={!busy}>
      <p style={{ fontSize: 13, color: 'var(--color-foreground)', margin: '0 0 18px', lineHeight: 1.5 }}>
        {message}
      </p>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
        <button
          type="button"
          autoFocus
          onClick={onClose}
          disabled={busy}
          className="btn btn-secondary btn-sm"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className={destructive ? 'btn btn-destructive btn-sm' : 'btn btn-primary btn-sm'}
        >
          {busy ? 'Processing...' : confirmLabel}
        </button>
      </div>
    </Modal>
  )
}

// ─── Accessible Copy Button ───────────────────────────────────────────────────
function CopyValueButton({
  value,
  label,
  textLabel,
  variant = 'icon',
}: {
  value: string
  label: string
  textLabel?: string
  variant?: 'icon' | 'button'
}) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    }
  }, [])

  const handleCopy = async () => {
    if (!value) return
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)

    let ok = false
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value)
        ok = true
      } else {
        throw new Error('Clipboard API unavailable')
      }
    } catch {
      try {
        const previousFocus = document.activeElement as HTMLElement | null
        const field = Object.assign(document.createElement('textarea'), { value })
        field.setAttribute('readonly', '')
        field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0'
        document.body.append(field)
        field.select()
        ok = document.execCommand('copy')
        field.remove()
        previousFocus?.focus?.({ preventScroll: true })
      } catch {
        ok = false
      }
    }

    setStatus(ok ? 'copied' : 'failed')
    if (ok) {
      toast.success(`${label} copied to clipboard`)
    } else {
      toast.error(`Failed to copy ${label}`)
    }
    timerRef.current = window.setTimeout(() => setStatus('idle'), 2000)
  }

  return (
    <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
      <button
        type="button"
        onClick={handleCopy}
        aria-label={textLabel ? undefined : `Copy ${label}`}
        title={`Copy ${label}`}
        className={variant === 'button' ? 'btn btn-secondary btn-sm' : undefined}
        style={
          variant === 'button'
            ? { minWidth: 28, minHeight: 28, display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }
            : {
                background: 'none',
                border: '1px solid transparent',
                borderRadius: 4,
                cursor: 'pointer',
                color: status === 'copied' ? 'hsl(142, 65%, 40%)' : 'var(--color-muted-foreground)',
                minWidth: 28,
                minHeight: 28,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 4,
              }
        }
      >
        {status === 'copied' ? (
          <Check size={13} aria-hidden="true" style={{ color: 'hsl(142, 65%, 40%)' }} />
        ) : (
          <Copy size={13} aria-hidden="true" />
        )}
        {textLabel && (
          <span>{status === 'copied' ? 'Copied' : status === 'failed' ? 'Copy failed' : textLabel}</span>
        )}
      </button>
      <span
        role="status"
        style={{
          position: 'absolute',
          width: 1,
          height: 1,
          overflow: 'hidden',
          clipPath: 'inset(50%)',
          whiteSpace: 'nowrap',
        }}
      >
        {status === 'copied' ? 'Copied' : status === 'failed' ? 'Copy failed' : ''}
      </span>
    </span>
  )
}

// ─── Main Developer Page Component ───────────────────────────────────────────
export function Developer() {
  const [searchParams] = useSearchParams()
  const params = useParams<{ tab?: string }>()
  const activeTab: DeveloperSectionId = normalizeSection(params.tab || searchParams.get('tab'))
  const activeSection = DEVELOPER_SECTIONS.find(s => s.id === activeTab) || DEVELOPER_SECTIONS[0]

  // Data States
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([])
  const [webhooks, setWebhooks] = useState<WebhookEndpoint[]>([])
  const [deliveryLogs, setDeliveryLogs] = useState<WebhookDeliveryLog[]>([])
  const [health, setHealth] = useState<SystemHealthInfo | null>(null)
  const [envConfig, setEnvConfig] = useState<EnvironmentConfigInfo | null>(null)

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadErrors, setLoadErrors] = useState<string[]>([])

  // API Keys Filter & Modals
  const [keySearch, setKeySearch] = useState('')
  const [keyStatusFilter, setKeyStatusFilter] = useState<'ALL' | EffectiveKeyStatus>('ALL')
  const [showCreateKey, setShowCreateKey] = useState(false)
  const [showApiGuide, setShowApiGuide] = useState(false)
  const [keyName, setKeyName] = useState('')
  const [keyEnv, setKeyEnv] = useState<'production' | 'test'>('production')
  const [keyScopes, setKeyScopes] = useState<string[]>(['inventory:read', 'pos:write'])
  const [keyExpiryDays, setKeyExpiryDays] = useState<number>(0)
  const [newSecretModal, setNewSecretModal] = useState<{ name: string; secret: string } | null>(null)

  // Webhooks Filter, Toggle & Modals
  const [webhookFormModal, setWebhookFormModal] = useState<{ mode: 'create' | 'edit'; id?: string } | null>(null)
  const [webhookUrl, setWebhookUrl] = useState('')
  const [webhookDesc, setWebhookDesc] = useState('')
  const [webhookSecret, setWebhookSecret] = useState('')
  const [webhookEvents, setWebhookEvents] = useState<string[]>(['sales.invoice_created', 'inventory.stock_updated'])
  const [revealedSecrets, setRevealedSecrets] = useState<Record<string, boolean>>({})
  const [testingWebhookId, setTestingWebhookId] = useState<string | null>(null)
  const [updatingWebhookId, setUpdatingWebhookId] = useState<string | null>(null)
  const [inspectedLog, setInspectedLog] = useState<WebhookDeliveryLog | null>(null)
  const [logStatusFilter, setLogStatusFilter] = useState<'ALL' | 'SUCCESS' | 'FAILED'>('ALL')

  // System Health State
  const [pingingDb, setPingingDb] = useState(false)
  const [autoRefreshHealth, setAutoRefreshHealth] = useState(false)

  // Confirm Dialog State
  const [confirmState, setConfirmState] = useState<{
    title: string
    message: string
    confirmLabel: string
    destructive?: boolean
    action: () => Promise<void>
  } | null>(null)
  const [confirmBusy, setConfirmBusy] = useState(false)

  const loadData = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true)
    else setLoading(true)

    const errors: string[] = []
    const [keysRes, whRes, logsRes, healthRes, envRes] = await Promise.allSettled([
      developerApi.getApiKeys(),
      developerApi.getWebhooks(),
      developerApi.getDeliveryLogs(),
      developerApi.getSystemHealth(),
      developerApi.getEnvironmentConfig(),
    ])

    if (keysRes.status === 'fulfilled') setApiKeys(keysRes.value)
    else errors.push(`API keys: ${keysRes.reason instanceof Error ? keysRes.reason.message : 'Request failed'}`)

    if (whRes.status === 'fulfilled') setWebhooks(whRes.value)
    else errors.push(`Webhooks: ${whRes.reason instanceof Error ? whRes.reason.message : 'Request failed'}`)

    if (logsRes.status === 'fulfilled') setDeliveryLogs(logsRes.value)
    else errors.push(`Delivery logs: ${logsRes.reason instanceof Error ? logsRes.reason.message : 'Request failed'}`)

    if (healthRes.status === 'fulfilled') setHealth(healthRes.value)
    else {
      setHealth(null)
      errors.push(`System health: ${healthRes.reason instanceof Error ? healthRes.reason.message : 'Request failed'}`)
    }

    if (envRes.status === 'fulfilled') setEnvConfig(envRes.value)
    else {
      setEnvConfig(null)
      errors.push(`Environment config: ${envRes.reason instanceof Error ? envRes.reason.message : 'Request failed'}`)
    }

    setLoadErrors(errors)
    setLoading(false)
    setRefreshing(false)
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Auto-refresh interval when enabled on System Health view
  useEffect(() => {
    if (activeTab !== 'health' || !autoRefreshHealth) return
    const timer = window.setInterval(async () => {
      try {
        const latest = await developerApi.getSystemHealth()
        setHealth(latest)
      } catch {
        // Keep last state silently on background poll tick
      }
    }, 10000)
    return () => window.clearInterval(timer)
  }, [activeTab, autoRefreshHealth])

  // ─── Derived Metrics & Filters ──────────────────────────────────────────────
  const keyCounts = useMemo(() => {
    let active = 0
    let prodActive = 0
    let testTotal = 0
    let expiredOrRevoked = 0
    for (const k of apiKeys) {
      const eff = getEffectiveKeyStatus(k)
      if (eff === 'ACTIVE') {
        active += 1
        if (k.environment === 'production') prodActive += 1
      } else {
        expiredOrRevoked += 1
      }
      if (k.environment === 'test') testTotal += 1
    }
    return { active, prodActive, testTotal, expiredOrRevoked }
  }, [apiKeys])

  const filteredApiKeys = useMemo(() => {
    const q = keySearch.trim().toLowerCase()
    return apiKeys.filter(key => {
      const eff = getEffectiveKeyStatus(key)
      if (keyStatusFilter !== 'ALL' && eff !== keyStatusFilter) return false
      if (!q) return true
      return (
        key.name.toLowerCase().includes(q) ||
        key.keyPrefix.toLowerCase().includes(q) ||
        key.id.toLowerCase().includes(q) ||
        key.scopes.some(s => s.toLowerCase().includes(q))
      )
    })
  }, [apiKeys, keySearch, keyStatusFilter])

  const deliveryStats = useMemo(() => {
    if (deliveryLogs.length === 0) {
      return { hasLogs: false, successRate: 0, avgLatencyMs: 0, failedCount: 0 }
    }
    let success = 0
    let failed = 0
    let latencySum = 0
    for (const log of deliveryLogs) {
      if (log.status === 'SUCCESS') success += 1
      else failed += 1
      latencySum += log.durationMs || 0
    }
    return {
      hasLogs: true,
      successRate: Math.round((success / deliveryLogs.length) * 1000) / 10,
      avgLatencyMs: Math.round(latencySum / deliveryLogs.length),
      failedCount: failed,
    }
  }, [deliveryLogs])

  const filteredLogs = useMemo(() => {
    if (logStatusFilter === 'ALL') return deliveryLogs
    return deliveryLogs.filter(log => log.status === logStatusFilter)
  }, [deliveryLogs, logStatusFilter])

  const webhookById = useMemo(() => {
    const map = new Map<string, WebhookEndpoint>()
    for (const w of webhooks) map.set(w.id, w)
    return map
  }, [webhooks])

  // ─── Confirm Executor ───────────────────────────────────────────────────────
  const executeConfirm = async () => {
    if (!confirmState) return
    setConfirmBusy(true)
    try {
      await confirmState.action()
      setConfirmState(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err))
    } finally {
      setConfirmBusy(false)
    }
  }

  // ─── API Key Actions ────────────────────────────────────────────────────────
  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!keyName.trim()) return

    try {
      const { apiKey, rawSecret } = await developerApi.createApiKey({
        name: keyName.trim(),
        environment: keyEnv,
        scopes: keyScopes.length > 0 ? keyScopes : ['*'],
        expiresInDays: keyExpiryDays > 0 ? keyExpiryDays : undefined,
      })

      setApiKeys(prev => [apiKey, ...prev])
      setShowCreateKey(false)
      setKeyName('')
      setNewSecretModal({ name: apiKey.name, secret: rawSecret })
      toast.success(`API key "${apiKey.name}" generated`)
    } catch (err) {
      toast.error(`Failed to create API key: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  const requestRevokeKey = (key: ApiKey) => {
    setConfirmState({
      title: 'Revoke API Key',
      message: `Are you sure you want to revoke "${key.name}" (${key.keyPrefix}••••)? Applications using this token will immediately lose access.`,
      confirmLabel: 'Revoke Key',
      destructive: true,
      action: async () => {
        const updated = await developerApi.revokeApiKey(key.id)
        setApiKeys(prev => prev.map(k => (k.id === key.id ? updated : k)))
        toast.success(`API key "${key.name}" revoked`)
      },
    })
  }

  const requestRegenerateKey = (key: ApiKey) => {
    setConfirmState({
      title: 'Roll Secret Token',
      message: `Rolling "${key.name}" will immediately revoke the current token and issue a fresh secret key. Proceed?`,
      confirmLabel: 'Roll Key & Issue Secret',
      destructive: false,
      action: async () => {
        const { apiKey: newKey, rawSecret } = await developerApi.regenerateApiKey(key.id)
        setApiKeys(prev => [newKey, ...prev.map(k => (k.id === key.id ? { ...k, status: 'REVOKED' as const } : k))])
        setNewSecretModal({ name: newKey.name, secret: rawSecret })
        toast.success(`Rolled API key "${key.name}"`)
      },
    })
  }

  const requestPermanentDeleteKey = (key: ApiKey) => {
    setConfirmState({
      title: 'Permanently Delete API Key',
      message: `Permanently remove the revoked record for "${key.name}" (${key.keyPrefix}••••)? This audit record cannot be recovered.`,
      confirmLabel: 'Delete Permanently',
      destructive: true,
      action: async () => {
        await developerApi.deleteApiKey(key.id)
        setApiKeys(prev => prev.filter(k => k.id !== key.id))
        toast.success(`Deleted key "${key.name}"`)
      },
    })
  }

  // ─── Webhook Actions ────────────────────────────────────────────────────────
  const openCreateWebhookModal = () => {
    setWebhookUrl('')
    setWebhookDesc('')
    setWebhookSecret('')
    setWebhookEvents(['sales.invoice_created', 'inventory.stock_updated'])
    setWebhookFormModal({ mode: 'create' })
  }

  const openEditWebhookModal = (wh: WebhookEndpoint) => {
    setWebhookUrl(wh.url)
    setWebhookDesc(wh.description)
    setWebhookSecret('')
    setWebhookEvents(wh.events.length > 0 ? wh.events : ['sales.invoice_created'])
    setWebhookFormModal({ mode: 'edit', id: wh.id })
  }

  const handleSubmitWebhookForm = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!webhookUrl.trim() || !webhookFormModal) return

    try {
      if (webhookFormModal.mode === 'create') {
        const wh = await developerApi.createWebhook({
          url: webhookUrl.trim(),
          description: webhookDesc.trim(),
          secret: webhookSecret.trim() || undefined,
          events: webhookEvents.length > 0 ? webhookEvents : ['*'],
        })
        setWebhooks(prev => [wh, ...prev])
        toast.success('Webhook endpoint registered')
      } else if (webhookFormModal.id) {
        const updated = await developerApi.updateWebhook(webhookFormModal.id, {
          url: webhookUrl.trim(),
          description: webhookDesc.trim(),
          events: webhookEvents.length > 0 ? webhookEvents : ['*'],
        })
        setWebhooks(prev => prev.map(w => (w.id === updated.id ? updated : w)))
        toast.success('Webhook endpoint updated')
      }

      setWebhookFormModal(null)
      setWebhookUrl('')
      setWebhookDesc('')
      setWebhookSecret('')
    } catch (err) {
      toast.error(`Failed to save webhook: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  const handleToggleWebhookStatus = async (wh: WebhookEndpoint) => {
    const nextStatus = wh.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE'
    setUpdatingWebhookId(wh.id)
    try {
      const updated = await developerApi.updateWebhook(wh.id, { status: nextStatus })
      setWebhooks(prev => prev.map(w => (w.id === wh.id ? updated : w)))
      toast.success(nextStatus === 'ACTIVE' ? 'Webhook listener resumed' : 'Webhook listener paused')
    } catch (err) {
      toast.error(`Failed to update webhook status: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setUpdatingWebhookId(null)
    }
  }

  const requestDeleteWebhook = (wh: WebhookEndpoint) => {
    setConfirmState({
      title: 'Delete Webhook Endpoint',
      message: `Remove "${wh.description || wh.url}"? JewelOS will stop dispatching events to this subscriber URL.`,
      confirmLabel: 'Remove Endpoint',
      destructive: true,
      action: async () => {
        await developerApi.deleteWebhook(wh.id)
        setWebhooks(prev => prev.filter(w => w.id !== wh.id))
        toast.success('Webhook endpoint removed')
      },
    })
  }

  const handleTestWebhook = async (id: string) => {
    setTestingWebhookId(id)
    try {
      const log = await developerApi.testWebhook(id)
      setDeliveryLogs(prev => [log, ...prev])
      setWebhooks(prev =>
        prev.map(w =>
          w.id === id
            ? {
                ...w,
                lastDeliveredAt: log.deliveredAt,
                lastDeliveryStatus: log.statusCode,
                failureCount: log.status === 'FAILED' ? w.failureCount + 1 : 0,
              }
            : w,
        ),
      )
      setInspectedLog(log)
      if (log.status === 'SUCCESS') {
        toast.success(`Test ping succeeded (HTTP ${log.statusCode}, ${log.durationMs}ms)`)
      } else {
        toast.error(log.errorMessage || `Webhook test failed (HTTP ${log.statusCode})`)
      }
    } catch (err) {
      toast.error(`Webhook test failed: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setTestingWebhookId(null)
    }
  }

  const requestClearLogs = () => {
    setConfirmState({
      title: 'Clear Delivery Logs',
      message: 'Clear all recorded webhook delivery logs? Endpoints and signing secrets will remain unchanged.',
      confirmLabel: 'Clear All Logs',
      destructive: true,
      action: async () => {
        await developerApi.clearDeliveryLogs()
        setDeliveryLogs([])
        toast.success('Webhook delivery logs cleared')
      },
    })
  }

  const handlePingDb = async () => {
    setPingingDb(true)
    try {
      const res = await developerApi.pingDatabase()
      const freshHealth = await developerApi.getSystemHealth()
      setHealth(freshHealth)
      if (res.status === 'CONNECTED') {
        toast.success(`PostgreSQL reachable (${res.latencyMs}ms)`)
      } else {
        toast.error('PostgreSQL reported DISCONNECTED')
      }
    } catch (err) {
      toast.error(`Database ping failed: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setPingingDb(false)
    }
  }

  const handleDownloadDiagnosticReport = () => {
    const report = {
      timestamp: new Date().toISOString(),
      service: 'JewelOS ERP',
      health,
      environment: envConfig,
      apiKeysSummary: {
        total: apiKeys.length,
        active: keyCounts.active,
        expiredOrRevoked: keyCounts.expiredOrRevoked,
      },
      webhooksSummary: {
        total: webhooks.length,
        active: webhooks.filter(w => w.status === 'ACTIVE').length,
        paused: webhooks.filter(w => w.status === 'PAUSED').length,
        recentDeliveries: deliveryLogs.length,
        deliverySuccessRatePercent: deliveryStats.hasLogs ? deliveryStats.successRate : null,
      },
    }

    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `jewelos-system-diagnostics-${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    toast.success('Diagnostics report downloaded')
  }

  const ActiveSectionIcon = activeSection.icon

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, minWidth: 0, paddingBottom: 40 }}>
      {/* ─── Page Header ─────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Terminal size={22} style={{ color: 'hsl(var(--primary))' }} aria-hidden="true" />
            <span>Developer / System</span>
          </h1>
          <p style={{ fontSize: 13, color: 'var(--color-muted-foreground)', margin: '4px 0 0' }}>
            API credentials, event webhook triggers, PostgreSQL database diagnostics, and runtime configuration.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            onClick={() => loadData(true)}
            className="btn btn-secondary btn-sm"
            disabled={refreshing}
            title="Refresh live system telemetry"
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} aria-hidden="true" />
            <span>{refreshing ? 'Refreshing...' : 'Refresh Telemetry'}</span>
          </button>
        </div>
      </div>

      {/* ─── Error Alert Banner (if any endpoint fails) ──────────────────── */}
      {loadErrors.length > 0 && (
        <div
          role="alert"
          style={{
            ...S.card,
            padding: '12px 16px',
            borderColor: 'color-mix(in srgb, hsl(var(--destructive)) 45%, transparent)',
            background: 'color-mix(in srgb, hsl(var(--destructive)) 10%, var(--color-card))',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <AlertCircle size={18} style={{ color: 'hsl(var(--destructive))', flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
            <div style={{ fontSize: 12.5 }}>
              <div style={{ fontWeight: 700, color: 'hsl(var(--destructive))' }}>
                Failed to load some Developer / System data
              </div>
              <ul style={{ margin: '4px 0 0', paddingLeft: 18, color: 'var(--color-foreground)' }}>
                {loadErrors.map((msg, idx) => (
                  <li key={idx}>{msg}</li>
                ))}
              </ul>
            </div>
          </div>
          <button type="button" onClick={() => loadData(true)} className="btn btn-secondary btn-sm">
            Retry
          </button>
        </div>
      )}

      {/* ─── Active Section Context Header (sidebar drives navigation) ──── */}
      <div
        style={{
          ...S.card,
          padding: '12px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <ActiveSectionIcon size={17} style={{ color: 'hsl(var(--primary))', flexShrink: 0 }} aria-hidden="true" />
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)' }}>{activeSection.label}</div>
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>{activeSection.description}</div>
          </div>
        </div>
        {loading && (
          <span style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>Synchronizing live telemetry...</span>
        )}
      </div>

      {/* ─── VIEW 1: API KEYS & SECRETS ──────────────────────────────────── */}
      {activeTab === 'keys' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Quick Metrics */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <div style={{ ...S.card, padding: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Active API Keys</div>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 4 }}>
                {keyCounts.active}
              </div>
              <div style={{ fontSize: 11, color: 'hsl(142, 65%, 40%)', marginTop: 2 }}>
                {keyCounts.active > 0 ? '● Ready for API auth' : 'No active tokens issued'}
              </div>
            </div>
            <div style={{ ...S.card, padding: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Production Tokens</div>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 4 }}>
                {keyCounts.prodActive}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Scoped with RBAC permissions</div>
            </div>
            <div style={{ ...S.card, padding: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Test / Sandbox Keys</div>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 4 }}>
                {keyCounts.testTotal}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                {keyCounts.expiredOrRevoked > 0 ? `${keyCounts.expiredOrRevoked} expired/revoked` : 'Non-destructive staging sandbox'}
              </div>
            </div>
            <div style={{ ...S.card, padding: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Security Protocol</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'hsl(var(--primary))', marginTop: 8 }}>
                SHA-256 Key Hashing
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Zero plain-text storage</div>
            </div>
          </div>

          {/* Filter & Actions Toolbar */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', flex: '1 1 320px' }}>
              <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 300 }}>
                <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} aria-hidden="true" />
                <input
                  type="search"
                  value={keySearch}
                  onChange={e => setKeySearch(e.target.value)}
                  placeholder="Search key name, prefix, or scope..."
                  aria-label="Search API keys"
                  style={{ ...S.input, paddingLeft: 32, paddingTop: 6, paddingBottom: 6 }}
                />
              </div>
              <select
                value={keyStatusFilter}
                onChange={e => setKeyStatusFilter(e.target.value as 'ALL' | EffectiveKeyStatus)}
                aria-label="Filter API keys by status"
                style={{ ...S.input, width: 'auto', paddingTop: 6, paddingBottom: 6 }}
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active Only</option>
                <option value="EXPIRED">Expired</option>
                <option value="REVOKED">Revoked</option>
              </select>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setShowApiGuide(true)}
                className="btn btn-secondary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <BookOpen size={14} aria-hidden="true" /> API Usage Guide
              </button>
              <button
                type="button"
                onClick={() => setShowCreateKey(true)}
                className="btn btn-primary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Plus size={14} aria-hidden="true" /> Generate New Key
              </button>
            </div>
          </div>

          {/* Keys Table */}
          <StickyTableContainer scrollbarLabel="API keys table horizontal scrollbar">
            <table style={{ width: '100%', minWidth: 880, borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={S.th}>Key Name &amp; Identifier</th>
                  <th style={S.th}>Token Prefix</th>
                  <th style={S.th}>Environment</th>
                  <th style={S.th}>Authorized Scopes</th>
                  <th style={S.th}>Status</th>
                  <th style={S.th}>Expires</th>
                  <th style={S.th}>Last Used</th>
                  <th style={{ ...S.th, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredApiKeys.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ ...S.td, textAlign: 'center', padding: 32, color: 'var(--color-muted-foreground)' }}>
                      {apiKeys.length === 0
                        ? 'No API keys configured. Click "Generate New Key" to create your first credential.'
                        : 'No API keys match your current search or filter.'}
                    </td>
                  </tr>
                ) : (
                  filteredApiKeys.map(key => {
                    const effStatus = getEffectiveKeyStatus(key)
                    return (
                      <tr key={key.id} style={{ opacity: effStatus === 'ACTIVE' ? 1 : 0.72 }}>
                        <td style={S.td}>
                          <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{key.name}</div>
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontFamily: 'monospace' }}>{key.id}</div>
                        </td>
                        <td style={S.td}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <code style={{ fontSize: 12, background: 'hsl(var(--muted))', padding: '2px 6px', borderRadius: 4 }}>
                              {key.keyPrefix}••••••••
                            </code>
                            <CopyValueButton value={key.keyPrefix} label={`${key.name} prefix`} />
                          </div>
                        </td>
                        <td style={S.td}>
                          <span style={key.environment === 'production' ? S.badgeActive : S.badgeTest}>
                            {key.environment === 'production' ? 'Production' : 'Sandbox / Test'}
                          </span>
                        </td>
                        <td style={S.td}>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, maxWidth: 250 }}>
                            {key.scopes.map(scope => (
                              <span key={scope} style={{ fontSize: 10, background: 'hsl(var(--muted))', padding: '1px 5px', borderRadius: 3, color: 'var(--color-muted-foreground)' }}>
                                {scope}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td style={S.td}>
                          <span
                            style={
                              effStatus === 'ACTIVE'
                                ? S.badgeActive
                                : effStatus === 'EXPIRED'
                                  ? S.badgeTest
                                  : S.badgeRevoked
                            }
                          >
                            {effStatus === 'ACTIVE' ? '● Active' : effStatus === 'EXPIRED' ? '⏱ Expired' : '✕ Revoked'}
                          </span>
                        </td>
                        <td style={S.td}>
                          <div style={{ fontSize: 12, color: effStatus === 'EXPIRED' ? 'hsl(45, 95%, 42%)' : 'var(--color-muted-foreground)' }}>
                            {key.expiresAt ? new Date(key.expiresAt).toLocaleDateString() : 'Never'}
                          </div>
                        </td>
                        <td style={S.td}>
                          <div style={{ fontSize: 12, color: key.lastUsedAt ? 'var(--color-foreground)' : 'var(--color-muted-foreground)' }}>
                            {key.lastUsedAt ? new Date(key.lastUsedAt).toLocaleString() : 'Never'}
                          </div>
                        </td>
                        <td style={{ ...S.td, textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: 6, justifyContent: 'flex-end' }}>
                            {effStatus === 'ACTIVE' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => requestRegenerateKey(key)}
                                  className="btn btn-secondary btn-sm"
                                  style={{ padding: '4px 8px', fontSize: 11 }}
                                  title="Roll secret token"
                                >
                                  Roll Key
                                </button>
                                <button
                                  type="button"
                                  onClick={() => requestRevokeKey(key)}
                                  className="btn btn-destructive btn-sm"
                                  style={{ padding: '4px 8px', fontSize: 11 }}
                                  title="Revoke API key"
                                >
                                  Revoke
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => requestRegenerateKey(key)}
                                  className="btn btn-secondary btn-sm"
                                  style={{ padding: '4px 8px', fontSize: 11 }}
                                  title="Reissue replacement key with same scopes"
                                >
                                  Reissue
                                </button>
                                <button
                                  type="button"
                                  onClick={() => requestPermanentDeleteKey(key)}
                                  className="btn btn-destructive btn-sm"
                                  style={{ padding: '4px 8px', fontSize: 11 }}
                                  title={`Permanently delete ${key.name}`}
                                  aria-label={`Permanently delete ${key.name}`}
                                >
                                  <Trash2 size={12} aria-hidden="true" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </StickyTableContainer>
        </div>
      )}

      {/* ─── VIEW 2: WEBHOOKS & EVENTS ───────────────────────────────────── */}
      {activeTab === 'webhooks' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Quick Metrics */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <div style={{ ...S.card, padding: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Registered Endpoints</div>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 4 }}>
                {webhooks.length}
              </div>
              <div style={{ fontSize: 11, color: 'hsl(142, 65%, 40%)', marginTop: 2 }}>
                {webhooks.filter(w => w.status === 'ACTIVE').length} active listeners
              </div>
            </div>
            <div style={{ ...S.card, padding: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Recent Event Deliveries</div>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 4 }}>
                {deliveryLogs.length}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Logged dispatches</div>
            </div>
            <div style={{ ...S.card, padding: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Delivery Health</div>
              <div
                style={{
                  fontSize: 24,
                  fontWeight: 700,
                  marginTop: 4,
                  color: !deliveryStats.hasLogs
                    ? 'var(--color-muted-foreground)'
                    : deliveryStats.successRate >= 95
                      ? 'hsl(142, 65%, 40%)'
                      : deliveryStats.successRate >= 75
                        ? 'hsl(45, 95%, 42%)'
                        : 'hsl(var(--destructive))',
                }}
              >
                {deliveryStats.hasLogs ? `${deliveryStats.successRate}%` : 'No data'}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                {deliveryStats.hasLogs
                  ? `Avg latency ${deliveryStats.avgLatencyMs}ms (${deliveryStats.failedCount} failed)`
                  : 'Send a Test Ping to measure latency'}
              </div>
            </div>
            <div style={{ ...S.card, padding: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Supported ERP Topics</div>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'hsl(var(--primary))', marginTop: 4 }}>
                {AVAILABLE_EVENTS.length}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Stock, Invoices, HUID, Bullion</div>
            </div>
          </div>

          {/* Endpoints Header Bar */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>Active Webhook Endpoints</h3>
              <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
                JewelOS signs every HTTP POST event with an HMAC SHA-256 header: <code>X-JewelOS-Signature</code>
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateWebhookModal}
              className="btn btn-primary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Plus size={14} aria-hidden="true" /> Register Endpoint
            </button>
          </div>

          {/* Endpoints Table */}
          <StickyTableContainer scrollbarLabel="Webhook endpoints horizontal scrollbar">
            <table style={{ width: '100%', minWidth: 900, borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={S.th}>Endpoint URL &amp; Description</th>
                  <th style={S.th}>Subscribed Topics</th>
                  <th style={S.th}>Signing Secret</th>
                  <th style={S.th}>Status</th>
                  <th style={S.th}>Last Delivery</th>
                  <th style={{ ...S.th, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {webhooks.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ ...S.td, textAlign: 'center', padding: 32, color: 'var(--color-muted-foreground)' }}>
                      No webhooks configured. Click &quot;Register Endpoint&quot; to listen to ERP events.
                    </td>
                  </tr>
                ) : (
                  webhooks.map(wh => {
                    const isRevealed = Boolean(revealedSecrets[wh.id])
                    return (
                      <tr key={wh.id} style={{ opacity: wh.status === 'PAUSED' ? 0.8 : 1 }}>
                        <td style={S.td}>
                          <div style={{ fontWeight: 600, color: 'var(--color-foreground)', fontFamily: 'monospace', fontSize: 12.5 }}>
                            {wh.url}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>{wh.description}</div>
                        </td>
                        <td style={S.td}>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, maxWidth: 240 }}>
                            {wh.events.map(ev => (
                              <span key={ev} style={{ fontSize: 10, background: 'hsl(var(--muted))', padding: '1px 5px', borderRadius: 3, color: 'hsl(var(--primary))' }}>
                                {ev}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td style={S.td}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <code style={{ fontSize: 11, background: 'hsl(var(--muted))', padding: '2px 6px', borderRadius: 4 }}>
                              {isRevealed ? wh.secret : `${wh.secret.slice(0, 10)}••••••••`}
                            </code>
                            <button
                              type="button"
                              onClick={() => setRevealedSecrets(prev => ({ ...prev, [wh.id]: !prev[wh.id] }))}
                              aria-label={isRevealed ? `Hide secret for ${wh.url}` : `Reveal secret for ${wh.url}`}
                              title={isRevealed ? 'Hide signing secret' : 'Reveal signing secret'}
                              style={{
                                background: 'none',
                                border: 'none',
                                cursor: 'pointer',
                                color: 'var(--color-muted-foreground)',
                                minWidth: 28,
                                minHeight: 28,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              {isRevealed ? <EyeOff size={13} aria-hidden="true" /> : <Eye size={13} aria-hidden="true" />}
                            </button>
                            <CopyValueButton value={wh.secret} label={`${wh.description || wh.url} signing secret`} />
                          </div>
                        </td>
                        <td style={S.td}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                            <span style={wh.status === 'ACTIVE' ? S.badgeActive : S.badgeTest}>
                              {wh.status === 'ACTIVE' ? '● Listening' : '⏸ Paused'}
                            </span>
                            {wh.failureCount > 0 && (
                              <span style={{ fontSize: 10.5, color: 'hsl(var(--destructive))', fontWeight: 600 }}>
                                {wh.failureCount} failed attempt{wh.failureCount > 1 ? 's' : ''}
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={S.td}>
                          {wh.lastDeliveryStatus !== null ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <span
                                style={{
                                  fontSize: 11,
                                  fontWeight: 700,
                                  color: wh.lastDeliveryStatus >= 200 && wh.lastDeliveryStatus < 300
                                    ? 'hsl(142, 65%, 40%)'
                                    : 'hsl(var(--destructive))',
                                }}
                              >
                                {wh.lastDeliveryStatus === 0 ? 'Network Error' : `HTTP ${wh.lastDeliveryStatus}`}
                              </span>
                              {wh.lastDeliveredAt && (
                                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                                  ({new Date(wh.lastDeliveredAt).toLocaleTimeString()})
                                </span>
                              )}
                            </div>
                          ) : (
                            <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>No dispatches yet</span>
                          )}
                        </td>
                        <td style={{ ...S.td, textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: 6, justifyContent: 'flex-end' }}>
                            <button
                              type="button"
                              onClick={() => handleTestWebhook(wh.id)}
                              disabled={testingWebhookId === wh.id}
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '4px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                              title="Send signed system.ping event"
                            >
                              <Play size={11} aria-hidden="true" />
                              <span>{testingWebhookId === wh.id ? 'Sending...' : 'Test Ping'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleWebhookStatus(wh)}
                              disabled={updatingWebhookId === wh.id}
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '4px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                              title={wh.status === 'ACTIVE' ? 'Pause webhook delivery' : 'Resume webhook delivery'}
                            >
                              {wh.status === 'ACTIVE' ? <Pause size={11} aria-hidden="true" /> : <Play size={11} aria-hidden="true" />}
                              <span>{wh.status === 'ACTIVE' ? 'Pause' : 'Resume'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditWebhookModal(wh)}
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '4px 8px', fontSize: 11 }}
                              aria-label={`Edit ${wh.description || wh.url}`}
                              title="Edit endpoint"
                            >
                              <Pencil size={12} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => requestDeleteWebhook(wh)}
                              className="btn btn-destructive btn-sm"
                              style={{ padding: '4px 8px', fontSize: 11 }}
                              aria-label={`Delete ${wh.description || wh.url}`}
                              title="Delete endpoint"
                            >
                              <Trash2 size={12} aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </StickyTableContainer>

          {/* Recent Event Delivery Log */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginTop: 8 }}>
              <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                Recent Webhook Delivery Log
              </h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <select
                  value={logStatusFilter}
                  onChange={e => setLogStatusFilter(e.target.value as 'ALL' | 'SUCCESS' | 'FAILED')}
                  aria-label="Filter delivery logs by outcome"
                  style={{ ...S.input, width: 'auto', paddingTop: 5, paddingBottom: 5, fontSize: 12 }}
                >
                  <option value="ALL">All Dispatches ({deliveryLogs.length})</option>
                  <option value="SUCCESS">Succeeded</option>
                  <option value="FAILED">Failed</option>
                </select>
                {deliveryLogs.length > 0 && (
                  <button
                    type="button"
                    onClick={requestClearLogs}
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: 11.5 }}
                  >
                    Clear Logs
                  </button>
                )}
              </div>
            </div>

            <StickyTableContainer scrollbarLabel="Webhook delivery log horizontal scrollbar">
              <table style={{ width: '100%', minWidth: 820, borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={S.th}>Timestamp</th>
                    <th style={S.th}>Event Topic</th>
                    <th style={S.th}>Target Endpoint</th>
                    <th style={S.th}>Response</th>
                    <th style={S.th}>Duration</th>
                    <th style={S.th}>Payload Preview</th>
                    <th style={{ ...S.th, textAlign: 'right' }}>Inspect</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ ...S.td, textAlign: 'center', padding: 24, color: 'var(--color-muted-foreground)' }}>
                        No delivery logs match your filter. Send a Test Ping to inspect signed payloads.
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.slice(0, 25).map(log => {
                      const targetWh = webhookById.get(log.webhookId)
                      return (
                        <tr key={log.id}>
                          <td style={{ ...S.td, whiteSpace: 'nowrap' }}>{new Date(log.deliveredAt).toLocaleString()}</td>
                          <td style={S.td}>
                            <span style={{ fontSize: 11, fontWeight: 600, color: 'hsl(var(--primary))' }}>{log.event}</span>
                            {log.simulated && (
                              <span style={{ marginLeft: 6, fontSize: 10, padding: '1px 5px', borderRadius: 3, background: 'hsl(var(--muted))', color: 'var(--color-muted-foreground)' }}>
                                loopback
                              </span>
                            )}
                          </td>
                          <td style={S.td}>
                            <div style={{ fontSize: 11.5, fontFamily: 'monospace' }}>
                              {targetWh ? targetWh.url : log.webhookId}
                            </div>
                          </td>
                          <td style={S.td}>
                            <span
                              style={{
                                fontSize: 11,
                                fontWeight: 700,
                                color: log.status === 'SUCCESS' ? 'hsl(142, 65%, 40%)' : 'hsl(var(--destructive))',
                              }}
                            >
                              {log.statusCode === 0 ? 'Network Error' : `${log.statusCode} ${log.status === 'SUCCESS' ? 'OK' : 'Error'}`}
                            </span>
                            {log.errorMessage && (
                              <div style={{ fontSize: 10.5, color: 'hsl(var(--destructive))', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {log.errorMessage}
                              </div>
                            )}
                          </td>
                          <td style={S.td}>{log.durationMs}ms</td>
                          <td style={S.td}>
                            <code style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                              {log.payloadPreview.length > 52 ? `${log.payloadPreview.slice(0, 52)}...` : log.payloadPreview}
                            </code>
                          </td>
                          <td style={{ ...S.td, textAlign: 'right' }}>
                            <button
                              type="button"
                              onClick={() => setInspectedLog(log)}
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '4px 8px', fontSize: 11 }}
                            >
                              Inspect
                            </button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </StickyTableContainer>
          </div>
        </div>
      )}

      {/* ─── VIEW 3: SYSTEM HEALTH & DB ──────────────────────────────────── */}
      {activeTab === 'health' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Status Header Banner */}
          <div
            style={{
              ...S.card,
              padding: '16px 20px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
              background:
                health?.status === 'HEALTHY'
                  ? 'color-mix(in srgb, hsl(142, 60%, 45%) 10%, var(--color-card))'
                  : 'color-mix(in srgb, hsl(var(--destructive)) 10%, var(--color-card))',
              border:
                health?.status === 'HEALTHY'
                  ? '1px solid color-mix(in srgb, hsl(142, 60%, 45%) 30%, transparent)'
                  : '1px solid color-mix(in srgb, hsl(var(--destructive)) 35%, transparent)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: '50%',
                  background: health?.status === 'HEALTHY' ? 'hsl(142, 65%, 40%)' : 'hsl(var(--destructive))',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#fff',
                  flexShrink: 0,
                }}
              >
                {health?.status === 'HEALTHY' ? <CheckCircle2 size={20} aria-hidden="true" /> : <AlertCircle size={20} aria-hidden="true" />}
              </div>
              <div>
                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-foreground)' }}>
                  {health === null
                    ? loading
                      ? 'Checking JewelOS Backend & PostgreSQL Telemetry...'
                      : 'System Health Telemetry Unavailable'
                    : health.status === 'HEALTHY'
                      ? 'JewelOS Backend & PostgreSQL Engine are Operational'
                      : 'PostgreSQL Database Engine is Degraded or Disconnected'}
                </div>
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  {health
                    ? `Database ${health.database.name} responding on ${health.database.host}:${health.database.port} (${health.database.latencyMs}ms round-trip)`
                    : 'Verify backend server port 3000 and PostgreSQL service status.'}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer', color: 'var(--color-foreground)' }}>
                <input
                  type="checkbox"
                  checked={autoRefreshHealth}
                  onChange={e => setAutoRefreshHealth(e.target.checked)}
                />
                <span>Auto-refresh (10s)</span>
              </label>
              <button
                type="button"
                onClick={handlePingDb}
                disabled={pingingDb}
                className="btn btn-secondary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Database size={13} aria-hidden="true" />
                <span>{pingingDb ? 'Pinging DB...' : 'Test DB Ping'}</span>
              </button>
            </div>
          </div>

          {health ? (
            <>
              {/* 4 Health Diagnostic Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
                <div style={{ ...S.card, padding: 18 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Database Engine</span>
                    <Database size={18} style={{ color: 'hsl(var(--primary))' }} aria-hidden="true" />
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--color-foreground)' }}>
                    {health.database.engine}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, fontSize: 12 }}>
                    <span style={health.database.status === 'CONNECTED' ? S.badgeActive : S.badgeRevoked}>
                      {health.database.status === 'CONNECTED' ? '● Connected' : '✕ Disconnected'}
                    </span>
                    <span style={{ color: 'var(--color-muted-foreground)' }}>
                      Latency: {health.database.latencyMs}ms
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 8 }}>
                    Target: <code>{health.database.host}:{health.database.port}/{health.database.name}</code>
                  </div>
                </div>

                <div style={{ ...S.card, padding: 18 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Runtime Process</span>
                    <Server size={18} style={{ color: 'hsl(var(--primary))' }} aria-hidden="true" />
                  </div>
                  <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--color-foreground)' }}>
                    Node.js {health.nodeVersion}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                    Platform: {health.platform} ({health.arch})
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 8 }}>
                    PID: <code>{health.pid}</code> • Uptime: {formatUptime(health.uptimeSeconds)}
                  </div>
                </div>

                <div style={{ ...S.card, padding: 18 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Memory Allocation</span>
                    <Cpu size={18} style={{ color: 'hsl(var(--primary))' }} aria-hidden="true" />
                  </div>
                  <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--color-foreground)' }}>
                    {health.memory.heapUsedMb} MB{' '}
                    <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--color-muted-foreground)' }}>
                      / {health.memory.heapTotalMb} MB
                    </span>
                  </div>
                  <div style={{ width: '100%', height: 6, background: 'hsl(var(--muted))', borderRadius: 3, marginTop: 10, overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${Math.min(100, Math.max(0, health.memory.percentUsed))}%`,
                        height: '100%',
                        background: health.memory.percentUsed >= 90 ? 'hsl(var(--destructive))' : 'hsl(var(--primary))',
                        borderRadius: 3,
                      }}
                    />
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 8 }}>
                    RSS: {health.memory.rssMb} MB ({health.memory.percentUsed}% heap utilization)
                  </div>
                </div>

                <div style={{ ...S.card, padding: 18 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Platform Version</span>
                    <Shield size={18} style={{ color: 'hsl(var(--primary))' }} aria-hidden="true" />
                  </div>
                  <div style={{ fontSize: 18, fontWeight: 700, color: 'hsl(var(--primary))' }}>
                    JewelOS Enterprise
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--color-foreground)', marginTop: 4 }}>
                    Release: v{health.version} ({health.status})
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 8 }}>
                    Last Diagnostic: {new Date(health.timestamp).toLocaleTimeString()}
                  </div>
                </div>
              </div>

              {/* Database Table Statistics Grid */}
              <div>
                <h3 style={{ fontSize: 15, fontWeight: 700, margin: '8px 0 8px', color: 'var(--color-foreground)' }}>
                  Live PostgreSQL Table Row Statistics
                </h3>
                <StickyTableContainer scrollbarLabel="PostgreSQL statistics horizontal scrollbar">
                  <table style={{ width: '100%', minWidth: 640, borderCollapse: 'collapse' }}>
                    <thead>
                      <tr>
                        <th style={S.th}>Database Table</th>
                        <th style={S.th}>Entity Scope</th>
                        <th style={{ ...S.th, textAlign: 'right' }}>Active Records in PostgreSQL</th>
                        <th style={{ ...S.th, textAlign: 'right' }}>Health Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {health.database.tableStats.length === 0 ? (
                        <tr>
                          <td colSpan={4} style={{ ...S.td, textAlign: 'center', padding: 24, color: 'var(--color-muted-foreground)' }}>
                            No table metrics available while database is disconnected.
                          </td>
                        </tr>
                      ) : (
                        health.database.tableStats.map(stat => (
                          <tr key={stat.table}>
                            <td style={S.td}>
                              <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{stat.table}</div>
                            </td>
                            <td style={S.td}>
                              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Primary Enterprise Schema</span>
                            </td>
                            <td style={{ ...S.td, textAlign: 'right', fontWeight: 700, fontFamily: 'monospace', fontSize: 14 }}>
                              {stat.count.toLocaleString()}
                            </td>
                            <td style={{ ...S.td, textAlign: 'right' }}>
                              <span style={S.badgeActive}>● Healthy</span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </StickyTableContainer>
              </div>
            </>
          ) : (
            <div style={{ ...S.card, padding: 32, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
              {loading ? 'Loading live system diagnostics...' : 'Unable to fetch runtime diagnostics from backend.'}
            </div>
          )}
        </div>
      )}

      {/* ─── VIEW 4: ENVIRONMENT CONFIG ──────────────────────────────────── */}
      {activeTab === 'env' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>Environment &amp; Security Variables</h3>
              <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
                Read-only runtime flags and masked system connection parameters.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadDiagnosticReport}
              disabled={!envConfig && !health}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Download size={13} aria-hidden="true" /> Export Diagnostics JSON
            </button>
          </div>

          {envConfig ? (
            <>
              <StickyTableContainer scrollbarLabel="Environment configuration horizontal scrollbar">
                <table style={{ width: '100%', minWidth: 720, borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={S.th}>Parameter</th>
                      <th style={S.th}>Assigned Value</th>
                      <th style={S.th}>Description &amp; Scope</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td style={S.td}><code>NODE_ENV</code></td>
                      <td style={S.td}><span style={S.badgeActive}>{envConfig.nodeEnv}</span></td>
                      <td style={S.td}>Active deployment execution profile</td>
                    </tr>
                    <tr>
                      <td style={S.td}><code>BACKEND_PORT</code></td>
                      <td style={S.td}><code>{envConfig.port}</code></td>
                      <td style={S.td}>Express HTTP server listener port</td>
                    </tr>
                    <tr>
                      <td style={S.td}><code>DATABASE_URL</code></td>
                      <td style={S.td}>
                        <code style={{ fontSize: 12, background: 'hsl(var(--muted))', padding: '2px 8px', borderRadius: 4 }}>
                          {envConfig.databaseUrlMasked}
                        </code>
                      </td>
                      <td style={S.td}>PostgreSQL connection string (credentials masked)</td>
                    </tr>
                    <tr>
                      <td style={S.td}><code>JWT_POLICY</code></td>
                      <td style={S.td}><code>{envConfig.jwtAlgorithm} (Validity: {envConfig.jwtExpiry})</code></td>
                      <td style={S.td}>Cryptographic session token specification</td>
                    </tr>
                    <tr>
                      <td style={S.td}><code>FRONTEND_CORS</code></td>
                      <td style={S.td}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                          {envConfig.frontendOrigins.map(orig => (
                            <code key={orig} style={{ fontSize: 11, background: 'hsl(var(--muted))', padding: '1px 6px', borderRadius: 3 }}>
                              {orig}
                            </code>
                          ))}
                        </div>
                      </td>
                      <td style={S.td}>Whitelisted origins permitted to connect with credentials</td>
                    </tr>
                    <tr>
                      <td style={S.td}><code>STORAGE_ENGINE</code></td>
                      <td style={S.td}>
                        <div><code>{envConfig.storageEngine}</code></div>
                        <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                          Path: <code>{envConfig.uploadsDir}</code>
                        </div>
                      </td>
                      <td style={S.td}>CAD diagrams, design sketches, and hallmarking certificates</td>
                    </tr>
                  </tbody>
                </table>
              </StickyTableContainer>

              <div>
                <h3 style={{ fontSize: 15, fontWeight: 700, margin: '8px 0 8px', color: 'var(--color-foreground)' }}>
                  Enterprise Feature Modules &amp; Micro-Engine Status
                </h3>
                <StickyTableContainer scrollbarLabel="Feature modules horizontal scrollbar">
                  <table style={{ width: '100%', minWidth: 720, borderCollapse: 'collapse' }}>
                    <thead>
                      <tr>
                        <th style={S.th}>Feature Name</th>
                        <th style={S.th}>Module Code</th>
                        <th style={S.th}>Engine Description</th>
                        <th style={{ ...S.th, textAlign: 'right' }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {envConfig.features.map(feat => (
                        <tr key={feat.key}>
                          <td style={S.td}>
                            <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{feat.name}</div>
                          </td>
                          <td style={S.td}>
                            <code>{feat.key}</code>
                          </td>
                          <td style={S.td}>{feat.description}</td>
                          <td style={{ ...S.td, textAlign: 'right' }}>
                            <span style={feat.enabled ? S.badgeActive : S.badgeRevoked}>
                              {feat.enabled ? '● Enabled' : 'Disabled'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </StickyTableContainer>
              </div>
            </>
          ) : (
            <div style={{ ...S.card, padding: 32, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
              {loading ? 'Loading runtime environment parameters...' : 'Environment configuration unavailable.'}
            </div>
          )}
        </div>
      )}

      {/* ─── MODAL: GENERATE API KEY ────────────────────────────────────── */}
      {showCreateKey && (
        <Modal title="Generate New API Key" onClose={() => setShowCreateKey(false)}>
          <form onSubmit={handleCreateKey} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label style={S.label} htmlFor="dev-key-name">Key Name / Application Purpose *</label>
              <input
                id="dev-key-name"
                type="text"
                autoFocus
                value={keyName}
                onChange={e => setKeyName(e.target.value)}
                placeholder="e.g., Warehouse Barcode Scanner, POS Terminal #2"
                style={S.input}
                required
              />
            </div>

            <div>
              <span style={S.label}>Environment Scope</span>
              <div style={{ display: 'flex', gap: 16 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
                  <input
                    type="radio"
                    name="env"
                    checked={keyEnv === 'production'}
                    onChange={() => setKeyEnv('production')}
                  />
                  <span>Production (<code>jwl_live_...</code>)</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
                  <input
                    type="radio"
                    name="env"
                    checked={keyEnv === 'test'}
                    onChange={() => setKeyEnv('test')}
                  />
                  <span>Sandbox / Test (<code>jwl_test_...</code>)</span>
                </label>
              </div>
            </div>

            <div>
              <span style={S.label}>Permissions &amp; Scopes</span>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8, maxHeight: 190, overflowY: 'auto', padding: 8, border: '1px solid var(--color-border)', borderRadius: 6, background: 'var(--color-card)' }}>
                {AVAILABLE_SCOPES.map(sc => (
                  <label key={sc.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 6, fontSize: 12, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={keyScopes.includes(sc.id)}
                      onChange={e => {
                        if (e.target.checked) setKeyScopes([...keyScopes, sc.id])
                        else setKeyScopes(keyScopes.filter(s => s !== sc.id))
                      }}
                      style={{ marginTop: 2 }}
                    />
                    <div>
                      <div style={{ fontWeight: 600 }}>{sc.label}</div>
                      <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>{sc.desc}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label style={S.label} htmlFor="dev-key-expiry">Token Expiration</label>
              <select
                id="dev-key-expiry"
                value={keyExpiryDays}
                onChange={e => setKeyExpiryDays(Number(e.target.value))}
                style={S.input}
              >
                <option value={0}>Never Expires (Recommended for Showroom POS)</option>
                <option value={30}>30 Days</option>
                <option value={90}>90 Days</option>
                <option value={180}>180 Days</option>
                <option value={365}>1 Year</option>
              </select>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
              <button type="button" onClick={() => setShowCreateKey(false)} className="btn btn-secondary btn-sm">
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm">
                Generate API Key
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ─── MODAL: ONE-TIME SECRET DISPLAY ─────────────────────────────── */}
      {newSecretModal && (
        <Modal title="API Key Generated Successfully" onClose={() => setNewSecretModal(null)} lightDismiss={false}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'hsl(142, 65%, 40%)', fontSize: 14, fontWeight: 600 }}>
              <CheckCircle2 size={18} aria-hidden="true" /> API Key Created: {newSecretModal.name}
            </div>

            <div style={{ padding: 12, background: 'color-mix(in srgb, hsl(45, 90%, 50%) 14%, var(--color-card))', border: '1px solid color-mix(in srgb, hsl(45, 90%, 50%) 30%, transparent)', borderRadius: 6, fontSize: 12, color: 'hsl(45, 95%, 35%)' }}>
              <strong>Important Security Notice:</strong> Please copy this secret key now. For your security, it will <strong>never</strong> be shown again.
            </div>

            <div>
              <label style={S.label} htmlFor="dev-generated-secret">Secret Key</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  id="dev-generated-secret"
                  type="text"
                  readOnly
                  value={newSecretModal.secret}
                  style={{ ...S.input, fontFamily: 'monospace', fontWeight: 600, background: 'hsl(var(--muted))' }}
                />
                <CopyValueButton
                  value={newSecretModal.secret}
                  label="Secret API Key"
                  textLabel="Copy Key"
                  variant="button"
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
              <button
                type="button"
                onClick={() => setNewSecretModal(null)}
                className="btn btn-primary btn-sm"
              >
                I have saved my secret key
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* ─── MODAL: API QUICK USAGE GUIDE ──────────────────────────────── */}
      {showApiGuide && (
        <Modal title="API Integration Quick Reference" onClose={() => setShowApiGuide(false)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: 12.5 }}>
            <p style={{ margin: 0, color: 'var(--color-muted-foreground)', lineHeight: 1.5 }}>
              Authenticate programmatic requests to JewelOS ERP using a bearer token generated in API Keys &amp; Secrets or your signed JWT session token.
            </p>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                <span style={{ fontWeight: 600 }}>Example cURL Request</span>
                <CopyValueButton
                  value={`curl -s https://${typeof window !== 'undefined' ? window.location.host : 'localhost:3000'}/api/v1/developer/health \\\n  -H "Authorization: Bearer jwl_live_YOUR_SECRET"`}
                  label="cURL snippet"
                  textLabel="Copy cURL"
                  variant="button"
                />
              </div>
              <pre
                style={{
                  margin: 0,
                  padding: 12,
                  borderRadius: 6,
                  background: 'hsl(var(--muted))',
                  border: '1px solid var(--color-border)',
                  overflowX: 'auto',
                  fontSize: 11.5,
                  fontFamily: 'monospace',
                }}
              >
                {`curl -s ${typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'}/api/v1/developer/health \\
  -H "Authorization: Bearer jwl_live_YOUR_SECRET"`}
              </pre>
            </div>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 6 }}>Webhook Signature Verification (HMAC SHA-256)</div>
              <p style={{ margin: 0, color: 'var(--color-muted-foreground)', lineHeight: 1.5 }}>
                Verify incoming webhooks by checking header <code>X-JewelOS-Signature</code> formatted as <code>t=&lt;isoTimestamp&gt;,v1=&lt;hexHmac&gt;</code>, where the signed message is <code>{`\${t}.\${rawBody}`}</code> keyed with your <code>whsec_...</code> secret.
              </p>
            </div>
          </div>
        </Modal>
      )}

      {/* ─── MODAL: REGISTER / EDIT WEBHOOK ────────────────────────────── */}
      {webhookFormModal && (
        <Modal
          title={webhookFormModal.mode === 'create' ? 'Register Webhook Endpoint' : 'Edit Webhook Endpoint'}
          onClose={() => setWebhookFormModal(null)}
        >
          <form onSubmit={handleSubmitWebhookForm} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label style={S.label} htmlFor="dev-wh-url">Destination Endpoint URL *</label>
              <input
                id="dev-wh-url"
                type="url"
                autoFocus
                value={webhookUrl}
                onChange={e => setWebhookUrl(e.target.value)}
                placeholder="https://example.com/api/jewelos-webhook"
                style={S.input}
                required
              />
            </div>

            <div>
              <label style={S.label} htmlFor="dev-wh-desc">Endpoint Description</label>
              <input
                id="dev-wh-desc"
                type="text"
                value={webhookDesc}
                onChange={e => setWebhookDesc(e.target.value)}
                placeholder="e.g., Central accounting system sync, SMS gateway dispatcher"
                style={S.input}
              />
            </div>

            {webhookFormModal.mode === 'create' && (
              <div>
                <label style={S.label} htmlFor="dev-wh-secret">Signing Secret (Optional)</label>
                <input
                  id="dev-wh-secret"
                  type="text"
                  value={webhookSecret}
                  onChange={e => setWebhookSecret(e.target.value)}
                  placeholder="Leave blank to auto-generate whsec_..."
                  style={S.input}
                />
              </div>
            )}

            <div>
              <span style={S.label}>Subscribed Event Topics</span>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8, maxHeight: 190, overflowY: 'auto', padding: 8, border: '1px solid var(--color-border)', borderRadius: 6, background: 'var(--color-card)' }}>
                {AVAILABLE_EVENTS.map(ev => (
                  <label key={ev} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={webhookEvents.includes(ev)}
                      onChange={e => {
                        if (e.target.checked) setWebhookEvents([...webhookEvents, ev])
                        else setWebhookEvents(webhookEvents.filter(s => s !== ev))
                      }}
                    />
                    <code>{ev}</code>
                  </label>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
              <button type="button" onClick={() => setWebhookFormModal(null)} className="btn btn-secondary btn-sm">
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm">
                {webhookFormModal.mode === 'create' ? 'Save Endpoint' : 'Update Endpoint'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ─── MODAL: WEBHOOK DELIVERY INSPECTOR ──────────────────────────── */}
      {inspectedLog && (
        <Modal title="Webhook Delivery Inspection" onClose={() => setInspectedLog(null)}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div
              style={{
                padding: '10px 14px',
                borderRadius: 6,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                background:
                  inspectedLog.status === 'SUCCESS'
                    ? 'color-mix(in srgb, hsl(142, 60%, 45%) 12%, var(--color-card))'
                    : 'color-mix(in srgb, hsl(var(--destructive)) 12%, var(--color-card))',
                border:
                  inspectedLog.status === 'SUCCESS'
                    ? '1px solid color-mix(in srgb, hsl(142, 60%, 45%) 30%, transparent)'
                    : '1px solid color-mix(in srgb, hsl(var(--destructive)) 35%, transparent)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {inspectedLog.status === 'SUCCESS' ? (
                  <CheckCircle2 size={18} style={{ color: 'hsl(142, 65%, 40%)' }} aria-hidden="true" />
                ) : (
                  <AlertCircle size={18} style={{ color: 'hsl(var(--destructive))' }} aria-hidden="true" />
                )}
                <div style={{ fontSize: 13, fontWeight: 700 }}>
                  {inspectedLog.status === 'SUCCESS'
                    ? `Delivered HTTP ${inspectedLog.statusCode} (${inspectedLog.durationMs}ms)`
                    : `Delivery Failed (${inspectedLog.statusCode === 0 ? 'Network Error' : `HTTP ${inspectedLog.statusCode}`})`}
                </div>
              </div>
              {inspectedLog.simulated && (
                <span style={S.badgeTest}>Simulated Loopback</span>
              )}
            </div>

            {inspectedLog.errorMessage && (
              <div style={{ fontSize: 12, color: 'hsl(var(--destructive))', background: 'hsl(var(--muted))', padding: '8px 12px', borderRadius: 6 }}>
                <strong>Failure Details:</strong> {inspectedLog.errorMessage}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, fontSize: 12 }}>
              <div>
                <div style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>Event Topic</div>
                <code>{inspectedLog.event}</code>
              </div>
              <div>
                <div style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>Dispatched At</div>
                <div>{new Date(inspectedLog.deliveredAt).toLocaleString()}</div>
              </div>
            </div>

            {inspectedLog.signatureHeader && (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ ...S.label, marginBottom: 0 }}>X-JewelOS-Signature</span>
                  <CopyValueButton value={inspectedLog.signatureHeader} label="HMAC signature header" />
                </div>
                <code style={{ display: 'block', padding: '8px 10px', borderRadius: 6, background: 'hsl(var(--muted))', fontSize: 11, wordBreak: 'break-all' }}>
                  {inspectedLog.signatureHeader}
                </code>
              </div>
            )}

            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ ...S.label, marginBottom: 0 }}>JSON Event Payload</span>
                <CopyValueButton value={formatPrettyJson(inspectedLog.payloadPreview)} label="Webhook JSON payload" />
              </div>
              <pre
                style={{
                  margin: 0,
                  padding: 12,
                  borderRadius: 6,
                  background: 'hsl(var(--muted))',
                  border: '1px solid var(--color-border)',
                  overflowX: 'auto',
                  maxHeight: 240,
                  fontSize: 11.5,
                  fontFamily: 'monospace',
                }}
              >
                {formatPrettyJson(inspectedLog.payloadPreview)}
              </pre>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setInspectedLog(null)} className="btn btn-primary btn-sm">
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* ─── MODAL: CONFIRMATION DIALOG ─────────────────────────────────── */}
      {confirmState && (
        <ConfirmDialog
          title={confirmState.title}
          message={confirmState.message}
          confirmLabel={confirmState.confirmLabel}
          destructive={confirmState.destructive}
          busy={confirmBusy}
          onConfirm={executeConfirm}
          onClose={() => !confirmBusy && setConfirmState(null)}
        />
      )}
    </div>
  )
}
