import { useState, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search, Filter, Shield, Clock, Lock, AlertTriangle, CheckCircle, X, RotateCcw } from 'lucide-react'

// ─── Types ───────────────────────────────────────────────────────────────────

interface AuditRecord {
  id: string
  date: string
  user: string
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'LOGIN' | 'EXPORT'
  entity: string
  reference: string
  before: string
  after: string
  branch: string
}

interface SecurityRecord {
  id: string
  date: string
  actor: string
  action: 'LOGIN' | 'LOGOUT' | 'PASSWORD_RESET' | 'PERMISSION_OVERRIDE' | 'DATA_EXPORT' | 'FAILED_LOGIN'
  target: string
  ip: string
  device: string
  branch: string
  severity: 'INFO' | 'WARNING' | 'CRITICAL' | 'SUCCESS'
  details: string
}

// ─── Mock Data ───────────────────────────────────────────────────────────────

const MOCK_AUDIT_LOG: AuditRecord[] = [
  { id: 'AUD-001', date: '2026-08-18 14:30:00', user: 'Admin', action: 'UPDATE', entity: 'Product', reference: 'SKU-4421', before: 'Price: ₹40,000', after: 'Price: ₹42,500', branch: 'Main Showroom' },
  { id: 'AUD-002', date: '2026-08-18 12:15:22', user: 'Amit', action: 'CREATE', entity: 'Invoice', reference: 'INV-1005', before: '-', after: 'Created Invoice ₹8,75,500', branch: 'Main Showroom' },
  { id: 'AUD-003', date: '2026-08-18 10:05:11', user: 'Sneha', action: 'LOGIN', entity: 'System', reference: 'Session ID 901', before: '-', after: 'Logged In Successfully', branch: 'Bandra Branch' },
  { id: 'AUD-004', date: '2026-08-17 18:45:00', user: 'Admin', action: 'DELETE', entity: 'Tag', reference: 'TAG-10044', before: 'Tag Active', after: 'Tag Deleted', branch: 'Main Showroom' },
  { id: 'AUD-005', date: '2026-08-17 16:20:10', user: 'Ravi', action: 'EXPORT', entity: 'Report', reference: 'Sales Report', before: '-', after: 'Exported to CSV', branch: 'Andheri Branch' },
  { id: 'AUD-006', date: '2026-08-17 14:10:05', user: 'Priya', action: 'UPDATE', entity: 'Customer', reference: 'CUST-802', before: 'Credit Limit: ₹1,00,000', after: 'Credit Limit: ₹1,50,000', branch: 'Main Showroom' },
  { id: 'AUD-007', date: '2026-08-16 11:40:22', user: 'Admin', action: 'UPDATE', entity: 'Gold Rate', reference: 'RATE-24K', before: 'Rate: ₹7,250/g', after: 'Rate: ₹7,290/g', branch: 'Main Showroom' },
  { id: 'AUD-008', date: '2026-08-16 09:15:00', user: 'Vikram', action: 'CREATE', entity: 'Stock Transfer', reference: 'TRF-3012', before: '-', after: 'Dispatched 5 Diamond Rings', branch: 'Bandra Branch' },
]

const MOCK_SECURITY_LOG: SecurityRecord[] = [
  { id: 'SEC-901', date: '2026-08-18 14:32:10', actor: 'Admin', action: 'PERMISSION_OVERRIDE', target: 'Discount Policy', ip: '192.168.1.104', device: 'Chrome / Windows 11', branch: 'Main Showroom', severity: 'WARNING', details: 'Authorized 15% manual discount on INV-1008.' },
  { id: 'SEC-902', date: '2026-08-18 12:45:18', actor: 'Unknown', action: 'FAILED_LOGIN', target: 'user: vikram@jewelos.com', ip: '203.0.113.45', device: 'Firefox / Linux', branch: 'Main Showroom', severity: 'CRITICAL', details: '3 consecutive incorrect password attempts.' },
  { id: 'SEC-903', date: '2026-08-18 10:05:11', actor: 'Sneha', action: 'LOGIN', target: 'Portal Session', ip: '192.168.1.112', device: 'Chrome / macOS', branch: 'Bandra Branch', severity: 'SUCCESS', details: '2FA authenticated successfully via TOTP.' },
  { id: 'SEC-904', date: '2026-08-17 18:50:33', actor: 'Admin', action: 'PASSWORD_RESET', target: 'user: ravi@jewelos.com', ip: '192.168.1.104', device: 'Chrome / Windows 11', branch: 'Main Showroom', severity: 'INFO', details: 'Temporary password generated and dispatched.' },
  { id: 'SEC-905', date: '2026-08-17 16:21:05', actor: 'Ravi', action: 'DATA_EXPORT', target: 'Sales CSV 2026-Q2', ip: '192.168.1.130', device: 'Edge / Windows 10', branch: 'Andheri Branch', severity: 'WARNING', details: 'Exported 1,420 customer transaction records.' },
  { id: 'SEC-906', date: '2026-08-17 08:30:00', actor: 'Amit', action: 'LOGIN', target: 'POS Terminal 1', ip: '192.168.1.101', device: 'Chrome / POS Tablet', branch: 'Main Showroom', severity: 'SUCCESS', details: 'Cashier shift opened.' },
  { id: 'SEC-907', date: '2026-08-16 20:15:44', actor: 'Amit', action: 'LOGOUT', target: 'POS Terminal 1', ip: '192.168.1.101', device: 'Chrome / POS Tablet', branch: 'Main Showroom', severity: 'INFO', details: 'Cash drawer reconciled and closed.' },
]

// ─── Styles ──────────────────────────────────────────────────────────────────

const TH: React.CSSProperties = {
  textAlign: 'left',
  padding: '8px 12px',
  fontSize: 11,
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  color: 'var(--color-muted-foreground)',
  background: 'hsl(var(--muted))',
  borderBottom: '1px solid var(--color-border)',
  whiteSpace: 'nowrap',
}

const TD: React.CSSProperties = {
  padding: '8px 12px',
  fontSize: 12,
  color: 'var(--color-foreground)',
  borderBottom: '1px solid var(--color-border)',
  verticalAlign: 'middle',
  whiteSpace: 'nowrap',
}

const ACTION_COLORS: Record<string, { bg: string; color: string }> = {
  CREATE: { bg: 'color-mix(in srgb, hsl(142,60%,45%) 16%, transparent)', color: 'hsl(142,60%,42%)' },
  UPDATE: { bg: 'color-mix(in srgb, hsl(var(--primary)) 16%, transparent)', color: 'hsl(var(--primary))' },
  DELETE: { bg: 'color-mix(in srgb, hsl(var(--destructive)) 16%, transparent)', color: 'hsl(var(--destructive))' },
  LOGIN: { bg: 'hsl(var(--muted))', color: 'var(--color-muted-foreground)' },
  LOGOUT: { bg: 'hsl(var(--muted))', color: 'var(--color-muted-foreground)' },
  EXPORT: { bg: 'color-mix(in srgb, hsl(262,60%,55%) 16%, transparent)', color: 'hsl(262,70%,60%)' },
  DATA_EXPORT: { bg: 'color-mix(in srgb, hsl(262,60%,55%) 16%, transparent)', color: 'hsl(262,70%,60%)' },
  PERMISSION_OVERRIDE: { bg: 'color-mix(in srgb, #f59e0b 16%, transparent)', color: '#f59e0b' },
  PASSWORD_RESET: { bg: 'color-mix(in srgb, #3b82f6 16%, transparent)', color: '#3b82f6' },
  FAILED_LOGIN: { bg: 'color-mix(in srgb, hsl(var(--destructive)) 16%, transparent)', color: 'hsl(var(--destructive))' },
}

const SEVERITY_COLORS: Record<string, { bg: string; color: string }> = {
  SUCCESS: { bg: 'color-mix(in srgb, hsl(142,60%,45%) 16%, transparent)', color: 'hsl(142,60%,42%)' },
  INFO: { bg: 'color-mix(in srgb, #3b82f6 16%, transparent)', color: '#3b82f6' },
  WARNING: { bg: 'color-mix(in srgb, #f59e0b 16%, transparent)', color: '#f59e0b' },
  CRITICAL: { bg: 'color-mix(in srgb, hsl(var(--destructive)) 16%, transparent)', color: 'hsl(var(--destructive))' },
}

// ─── Modals ──────────────────────────────────────────────────────────────────

function AuditDetailModal({ record, onClose }: { record: AuditRecord; onClose: () => void }) {
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(3px)' }} onClick={onClose} />
      <div style={{ position: 'relative', width: 480, background: 'var(--color-card)', borderRadius: 10, boxShadow: '0 20px 40px rgba(0,0,0,0.3)', overflow: 'hidden', border: '1px solid var(--color-border)' }}>
        
        {/* Header */}
        <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--color-card)' }}>
          <div>
            <h2 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Shield size={16} style={{ color: 'hsl(var(--primary))' }} /> Audit Record Detail
            </h2>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>ID: {record.id}</div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 4 }}>
            <X size={16} />
          </button>
        </div>

        {/* Content */}
        <div style={{ padding: 18 }}>
          <div style={{ background: 'hsl(var(--muted))', borderRadius: 6, padding: 12, marginBottom: 16, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>Entity & Ref</div>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)', marginTop: 2 }}>{record.entity} ({record.reference})</div>
            </div>
            <div>
              <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>User & Branch</div>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)', marginTop: 2 }}>{record.user} · {record.branch}</div>
            </div>
          </div>

          <h3 style={{ fontSize: 13, fontWeight: 700, margin: '0 0 12px 0', color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Clock size={13} /> Change State
          </h3>
          <div style={{ position: 'relative', paddingLeft: 14, borderLeft: '2px solid var(--color-border)', marginLeft: 6 }}>
            {record.before !== '-' && (
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Previous State</div>
                <div style={{ background: 'hsl(var(--muted))', border: '1px dashed var(--color-border)', borderRadius: 4, padding: 8, marginTop: 4, fontSize: 12, fontFamily: 'monospace', color: 'var(--color-foreground)' }}>
                  {record.before}
                </div>
              </div>
            )}
            <div>
              <div style={{ fontSize: 11, color: 'hsl(142,70%,60%)', fontWeight: 600 }}>New / Current State</div>
              <div style={{ background: 'hsla(142,50%,50%,0.15)', border: '1px solid hsla(142,50%,50%,0.3)', borderRadius: 4, padding: 8, marginTop: 4, fontSize: 12, fontFamily: 'monospace', color: 'hsl(142,70%,60%)' }}>
                {record.after}
              </div>
              <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', marginTop: 6 }}>Logged at {record.date}</div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div style={{ padding: '10px 18px', borderTop: '1px solid var(--color-border)', background: 'var(--color-card)', display: 'flex', justifyContent: 'flex-end' }}>
          <button onClick={onClose} className="btn btn-secondary" style={{ height: 30, fontSize: 12, padding: '0 12px' }}>Close</button>
        </div>
      </div>
    </div>
  )
}

function SecurityDetailModal({ record, onClose }: { record: SecurityRecord; onClose: () => void }) {
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(3px)' }} onClick={onClose} />
      <div style={{ position: 'relative', width: 480, background: 'var(--color-card)', borderRadius: 10, boxShadow: '0 20px 40px rgba(0,0,0,0.3)', overflow: 'hidden', border: '1px solid var(--color-border)' }}>
        
        {/* Header */}
        <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--color-card)' }}>
          <div>
            <h2 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Lock size={16} style={{ color: '#f59e0b' }} /> Security Event Detail
            </h2>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>ID: {record.id}</div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 4 }}>
            <X size={16} />
          </button>
        </div>

        {/* Content */}
        <div style={{ padding: 18 }}>
          <div style={{ background: 'hsl(var(--muted))', borderRadius: 6, padding: 12, marginBottom: 16, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>Actor / IP</div>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)', marginTop: 2 }}>{record.actor} · {record.ip}</div>
            </div>
            <div>
              <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>Branch & Target</div>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)', marginTop: 2 }}>{record.branch} · {record.target}</div>
            </div>
          </div>

          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Device / Client</div>
            <div style={{ fontSize: 12, color: 'var(--color-foreground)', marginTop: 2 }}>{record.device}</div>
          </div>

          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Event Description</div>
            <div style={{ background: 'hsl(var(--muted))', border: '1px solid var(--color-border)', borderRadius: 4, padding: 8, marginTop: 4, fontSize: 12, color: 'var(--color-foreground)' }}>
              {record.details}
            </div>
          </div>

          <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>Logged at {record.date}</div>
        </div>

        {/* Footer */}
        <div style={{ padding: '10px 18px', borderTop: '1px solid var(--color-border)', background: 'var(--color-card)', display: 'flex', justifyContent: 'flex-end' }}>
          <button onClick={onClose} className="btn btn-secondary" style={{ height: 30, fontSize: 12, padding: '0 12px' }}>Close</button>
        </div>
      </div>
    </div>
  )
}

// ─── Main Component ──────────────────────────────────────────────────────────

export function Audit() {
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = searchParams.get('tab') === 'security' ? 'security' : 'audit'

  const handleTabChange = (tab: 'audit' | 'security') => {
    if (tab === 'security') {
      setSearchParams({ tab: 'security' })
    } else {
      searchParams.delete('tab')
      setSearchParams(searchParams)
    }
  }

  // Selected records for modals
  const [selectedAuditRecord, setSelectedAuditRecord] = useState<AuditRecord | null>(null)
  const [selectedSecurityRecord, setSelectedSecurityRecord] = useState<SecurityRecord | null>(null)

  // ─── Audit Trail Filters ───
  const [auditSearch, setAuditSearch] = useState('')
  const [auditUser, setAuditUser] = useState('')
  const [auditBranch, setAuditBranch] = useState('')
  const [auditEntity, setAuditEntity] = useState('')
  const [auditAction, setAuditAction] = useState('')
  const [auditDate, setAuditDate] = useState('')

  const isAuditFiltered = Boolean(auditSearch || auditUser || auditBranch || auditEntity || auditAction || auditDate)

  const clearAuditFilters = () => {
    setAuditSearch('')
    setAuditUser('')
    setAuditBranch('')
    setAuditEntity('')
    setAuditAction('')
    setAuditDate('')
  }

  const filteredAuditData = useMemo(() => {
    const q = auditSearch.toLowerCase().trim()
    return MOCK_AUDIT_LOG.filter((r) => {
      const matchSearch =
        !q ||
        r.user.toLowerCase().includes(q) ||
        r.entity.toLowerCase().includes(q) ||
        r.reference.toLowerCase().includes(q) ||
        r.before.toLowerCase().includes(q) ||
        r.after.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q)

      const matchUser = !auditUser || r.user === auditUser
      const matchBranch = !auditBranch || r.branch === auditBranch
      const matchEntity = !auditEntity || r.entity === auditEntity
      const matchAction = !auditAction || r.action === auditAction
      const matchDate = !auditDate || r.date.startsWith(auditDate)

      return matchSearch && matchUser && matchBranch && matchEntity && matchAction && matchDate
    })
  }, [auditSearch, auditUser, auditBranch, auditEntity, auditAction, auditDate])

  // ─── Security Log Filters ───
  const [secSearch, setSecSearch] = useState('')
  const [secActor, setSecActor] = useState('')
  const [secBranch, setSecBranch] = useState('')
  const [secAction, setSecAction] = useState('')
  const [secSeverity, setSecSeverity] = useState('')
  const [secDate, setSecDate] = useState('')

  const isSecFiltered = Boolean(secSearch || secActor || secBranch || secAction || secSeverity || secDate)

  const clearSecFilters = () => {
    setSecSearch('')
    setSecActor('')
    setSecBranch('')
    setSecAction('')
    setSecSeverity('')
    setSecDate('')
  }

  const filteredSecurityData = useMemo(() => {
    const q = secSearch.toLowerCase().trim()
    return MOCK_SECURITY_LOG.filter((r) => {
      const matchSearch =
        !q ||
        r.actor.toLowerCase().includes(q) ||
        r.target.toLowerCase().includes(q) ||
        r.ip.toLowerCase().includes(q) ||
        r.device.toLowerCase().includes(q) ||
        r.details.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q)

      const matchActor = !secActor || r.actor === secActor
      const matchBranch = !secBranch || r.branch === secBranch
      const matchAction = !secAction || r.action === secAction
      const matchSeverity = !secSeverity || r.severity === secSeverity
      const matchDate = !secDate || r.date.startsWith(secDate)

      return matchSearch && matchActor && matchBranch && matchAction && matchSeverity && matchDate
    })
  }, [secSearch, secActor, secBranch, secAction, secSeverity, secDate])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, height: '100%' }}>
      {/* Page Header & Tab Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Shield size={20} style={{ color: 'hsl(var(--primary))' }} /> Administration & Audit
          </h1>
          <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
            {activeTab === 'audit'
              ? 'Track system transactions, entity changes, and data modifications.'
              : 'Monitor authentication, access attempts, security overrides, and user sessions.'}
          </p>
        </div>

        {/* Tab Pills */}
        <div style={{ display: 'flex', background: 'var(--color-card)', padding: 3, borderRadius: 8, border: '1px solid var(--color-border)', gap: 4 }}>
          <button
            onClick={() => handleTabChange('audit')}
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
              background: activeTab === 'audit' ? 'hsl(var(--primary))' : 'transparent',
              color: activeTab === 'audit' ? 'hsl(var(--primary-foreground))' : 'var(--color-muted-foreground)',
              transition: 'all 0.15s ease',
            }}
          >
            <Clock size={13} /> Audit Trail ({MOCK_AUDIT_LOG.length})
          </button>
          <button
            onClick={() => handleTabChange('security')}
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
              background: activeTab === 'security' ? 'hsl(var(--primary))' : 'transparent',
              color: activeTab === 'security' ? 'hsl(var(--primary-foreground))' : 'var(--color-muted-foreground)',
              transition: 'all 0.15s ease',
            }}
          >
            <Lock size={13} /> Security & Access Logs ({MOCK_SECURITY_LOG.length})
          </button>
        </div>
      </div>

      {/* ─── TAB 1: AUDIT TRAIL ─── */}
      {activeTab === 'audit' && (
        <>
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
                placeholder="Search audit trail..."
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
              />
            </div>

            {/* User Dropdown */}
            <select value={auditUser} onChange={(e) => setAuditUser(e.target.value)} aria-label="Filter by User">
              <option value="">All Users</option>
              <option value="Admin">Admin</option>
              <option value="Amit">Amit</option>
              <option value="Sneha">Sneha</option>
              <option value="Ravi">Ravi</option>
              <option value="Priya">Priya</option>
              <option value="Vikram">Vikram</option>
            </select>

            {/* Branch Dropdown */}
            <select value={auditBranch} onChange={(e) => setAuditBranch(e.target.value)} aria-label="Filter by Branch">
              <option value="">All Branches</option>
              <option value="Main Showroom">Main Showroom</option>
              <option value="Bandra Branch">Bandra Branch</option>
              <option value="Andheri Branch">Andheri Branch</option>
            </select>

            {/* Entity Dropdown */}
            <select value={auditEntity} onChange={(e) => setAuditEntity(e.target.value)} aria-label="Filter by Entity">
              <option value="">All Entities</option>
              <option value="Product">Product</option>
              <option value="Invoice">Invoice</option>
              <option value="Customer">Customer</option>
              <option value="Tag">Tag</option>
              <option value="Gold Rate">Gold Rate</option>
              <option value="Stock Transfer">Stock Transfer</option>
              <option value="Report">Report</option>
              <option value="System">System</option>
            </select>

            {/* Action Dropdown */}
            <select value={auditAction} onChange={(e) => setAuditAction(e.target.value)} aria-label="Filter by Action">
              <option value="">All Actions</option>
              <option value="CREATE">CREATE</option>
              <option value="UPDATE">UPDATE</option>
              <option value="DELETE">DELETE</option>
              <option value="LOGIN">LOGIN</option>
              <option value="EXPORT">EXPORT</option>
            </select>

            {/* Date Input */}
            <input
              type="date"
              value={auditDate}
              onChange={(e) => setAuditDate(e.target.value)}
              aria-label="Filter by Date"
            />

            {/* Clear Button */}
            {isAuditFiltered && (
              <button
                onClick={clearAuditFilters}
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
              Showing {filteredAuditData.length} of {MOCK_AUDIT_LOG.length}
            </div>
          </div>

          {/* Table */}
          <div style={{ background: 'var(--color-card)', borderRadius: 8, border: '1px solid var(--color-border)', overflow: 'hidden', flex: 1, display: 'flex', flexDirection: 'column' }}>
            <div style={{ overflowX: 'auto', flex: 1 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead style={{ position: 'sticky', top: 0, zIndex: 10 }}>
                  <tr>
                    <th style={TH}>Date & Time</th>
                    <th style={TH}>User</th>
                    <th style={TH}>Branch</th>
                    <th style={TH}>Action</th>
                    <th style={TH}>Entity</th>
                    <th style={TH}>Reference</th>
                    <th style={TH}>Previous State</th>
                    <th style={TH}>New State</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAuditData.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedAuditRecord(row)}
                      style={{ transition: 'background 0.15s', cursor: 'pointer' }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 5%, transparent)')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = '')}
                    >
                      <td style={{ ...TD, fontSize: 11, color: 'var(--color-muted-foreground)' }}>{row.date}</td>
                      <td style={{ ...TD, fontWeight: 600, color: 'var(--color-foreground)' }}>{row.user}</td>
                      <td style={{ ...TD, color: 'var(--color-muted-foreground)', fontSize: 11 }}>{row.branch}</td>
                      <td style={TD}>
                        <span
                          style={{
                            padding: '3px 7px',
                            borderRadius: 4,
                            fontSize: 10,
                            fontWeight: 700,
                            background: ACTION_COLORS[row.action]?.bg,
                            color: ACTION_COLORS[row.action]?.color,
                          }}
                        >
                          {row.action}
                        </span>
                      </td>
                      <td style={{ ...TD, fontWeight: 500 }}>{row.entity}</td>
                      <td style={{ ...TD, color: 'var(--color-foreground)', fontWeight: 500 }}>{row.reference}</td>
                      <td style={{ ...TD, color: 'var(--color-muted-foreground)', fontFamily: 'monospace', fontSize: 11, maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {row.before}
                      </td>
                      <td style={{ ...TD, color: 'hsl(142,60%,42%)', fontFamily: 'monospace', fontSize: 11, maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {row.after}
                      </td>
                    </tr>
                  ))}
                  {filteredAuditData.length === 0 && (
                    <tr>
                      <td colSpan={8} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--color-muted-foreground)' }}>
                        No audit records match the current search or filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ─── TAB 2: SECURITY & ACCESS LOGS ─── */}
      {activeTab === 'security' && (
        <>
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
                placeholder="Search security events, IP, target..."
                value={secSearch}
                onChange={(e) => setSecSearch(e.target.value)}
              />
            </div>

            {/* Actor Dropdown */}
            <select value={secActor} onChange={(e) => setSecActor(e.target.value)} aria-label="Filter by Actor">
              <option value="">All Actors</option>
              <option value="Admin">Admin</option>
              <option value="Amit">Amit</option>
              <option value="Sneha">Sneha</option>
              <option value="Ravi">Ravi</option>
              <option value="Unknown">Unknown (Failed)</option>
            </select>

            {/* Action Dropdown */}
            <select value={secAction} onChange={(e) => setSecAction(e.target.value)} aria-label="Filter by Event">
              <option value="">All Events</option>
              <option value="LOGIN">LOGIN</option>
              <option value="LOGOUT">LOGOUT</option>
              <option value="FAILED_LOGIN">FAILED_LOGIN</option>
              <option value="PERMISSION_OVERRIDE">PERMISSION_OVERRIDE</option>
              <option value="PASSWORD_RESET">PASSWORD_RESET</option>
              <option value="DATA_EXPORT">DATA_EXPORT</option>
            </select>

            {/* Severity Dropdown */}
            <select value={secSeverity} onChange={(e) => setSecSeverity(e.target.value)} aria-label="Filter by Severity">
              <option value="">All Severities</option>
              <option value="SUCCESS">SUCCESS</option>
              <option value="INFO">INFO</option>
              <option value="WARNING">WARNING</option>
              <option value="CRITICAL">CRITICAL</option>
            </select>

            {/* Branch Dropdown */}
            <select value={secBranch} onChange={(e) => setSecBranch(e.target.value)} aria-label="Filter by Branch">
              <option value="">All Branches</option>
              <option value="Main Showroom">Main Showroom</option>
              <option value="Bandra Branch">Bandra Branch</option>
              <option value="Andheri Branch">Andheri Branch</option>
            </select>

            {/* Date Input */}
            <input
              type="date"
              value={secDate}
              onChange={(e) => setSecDate(e.target.value)}
              aria-label="Filter by Date"
            />

            {/* Clear Button */}
            {isSecFiltered && (
              <button
                onClick={clearSecFilters}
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
              Showing {filteredSecurityData.length} of {MOCK_SECURITY_LOG.length}
            </div>
          </div>

          {/* Table */}
          <div style={{ background: 'var(--color-card)', borderRadius: 8, border: '1px solid var(--color-border)', overflow: 'hidden', flex: 1, display: 'flex', flexDirection: 'column' }}>
            <div style={{ overflowX: 'auto', flex: 1 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead style={{ position: 'sticky', top: 0, zIndex: 10 }}>
                  <tr>
                    <th style={TH}>Timestamp</th>
                    <th style={TH}>Actor</th>
                    <th style={TH}>Branch</th>
                    <th style={TH}>Event Type</th>
                    <th style={TH}>Severity</th>
                    <th style={TH}>Target / Scope</th>
                    <th style={TH}>IP Address</th>
                    <th style={TH}>Device / Client</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSecurityData.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedSecurityRecord(row)}
                      style={{ transition: 'background 0.15s', cursor: 'pointer' }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 5%, transparent)')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = '')}
                    >
                      <td style={{ ...TD, fontSize: 11, color: 'var(--color-muted-foreground)' }}>{row.date}</td>
                      <td style={{ ...TD, fontWeight: 600, color: 'var(--color-foreground)' }}>{row.actor}</td>
                      <td style={{ ...TD, color: 'var(--color-muted-foreground)', fontSize: 11 }}>{row.branch}</td>
                      <td style={TD}>
                        <span
                          style={{
                            padding: '3px 7px',
                            borderRadius: 4,
                            fontSize: 10,
                            fontWeight: 700,
                            background: ACTION_COLORS[row.action]?.bg,
                            color: ACTION_COLORS[row.action]?.color,
                          }}
                        >
                          {row.action}
                        </span>
                      </td>
                      <td style={TD}>
                        <span
                          style={{
                            padding: '3px 7px',
                            borderRadius: 4,
                            fontSize: 10,
                            fontWeight: 700,
                            background: SEVERITY_COLORS[row.severity]?.bg,
                            color: SEVERITY_COLORS[row.severity]?.color,
                          }}
                        >
                          {row.severity}
                        </span>
                      </td>
                      <td style={{ ...TD, color: 'var(--color-foreground)', fontWeight: 500 }}>{row.target}</td>
                      <td style={{ ...TD, fontFamily: 'monospace', fontSize: 11, color: 'var(--color-muted-foreground)' }}>{row.ip}</td>
                      <td style={{ ...TD, color: 'var(--color-muted-foreground)', fontSize: 11, maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {row.device}
                      </td>
                    </tr>
                  ))}
                  {filteredSecurityData.length === 0 && (
                    <tr>
                      <td colSpan={8} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--color-muted-foreground)' }}>
                        No security events match the current search or filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Audit Detail Modal */}
      {selectedAuditRecord && (
        <AuditDetailModal record={selectedAuditRecord} onClose={() => setSelectedAuditRecord(null)} />
      )}

      {/* Security Detail Modal */}
      {selectedSecurityRecord && (
        <SecurityDetailModal record={selectedSecurityRecord} onClose={() => setSelectedSecurityRecord(null)} />
      )}
    </div>
  )
}
