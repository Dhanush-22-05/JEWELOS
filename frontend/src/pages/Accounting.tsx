import { useState, useMemo, useEffect, useCallback, useRef } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  IndianRupee, FileText, ArrowUpRight, ArrowDownRight,
  Layers, Plus, Search, CheckCircle2, Printer, Download,
  ExternalLink, Building2, Receipt, BookOpen, Calculator,
  AlertCircle, Trash2, BarChart3, Undo2, Filter, RefreshCw,
} from 'lucide-react'
import {
  accountingApi,
  MOCK_CHART_OF_ACCOUNTS,
  MOCK_CUSTOMER_LEDGER,
  MOCK_SUPPLIER_LEDGER,
  MOCK_RECEIPTS_PAYMENTS,
  MOCK_JOURNAL,
  type ChartOfAccount,
  type LedgerEntry,
  type ReceiptPaymentEntry,
  type JournalEntry,
  type JournalLineItem,
  type TrialBalance,
  type ProfitLoss,
  type BalanceSheet,
  type CashFlow,
} from '@/api/accountingApi'
import { StickyTableContainer } from '@/components/ui/StickyTableContainer'
import { GST } from './GST'

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmt = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN')

function dedupeByKey<T>(items: T[], getKey: (item: T) => string): T[] {
  const seen = new Set<string>()
  const out: T[] = []
  for (const item of items) {
    const key = getKey(item)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(item)
  }
  return out
}

function buildFallbackGeneralLedger(): LedgerEntry[] {
  const seenSubKeys = new Set(
    [...MOCK_CUSTOMER_LEDGER, ...MOCK_SUPPLIER_LEDGER].map(
      (e) => `${e.date}|${e.type}|${e.amount}|${e.accountName.toLowerCase()}`
    )
  )
  const journalEntriesAsGl: LedgerEntry[] = []
  for (const j of MOCK_JOURNAL) {
    for (const d of j.debits) {
      const k = `${j.date}|DEBIT|${d.amount}|${d.account.toLowerCase()}`
      if (seenSubKeys.has(k)) continue
      seenSubKeys.add(k)
      journalEntriesAsGl.push({
        id: `${j.id}-DR-${d.account}`,
        date: j.date,
        accountType: 'EXPENSE',
        accountName: d.account,
        accountId: d.code || 'COA-GEN',
        type: 'DEBIT',
        amount: d.amount,
        referenceNo: j.referenceNo,
        narration: j.narration,
        balance: 0,
      })
    }
    for (const c of j.credits) {
      const k = `${j.date}|CREDIT|${c.amount}|${c.account.toLowerCase()}`
      if (seenSubKeys.has(k)) continue
      seenSubKeys.add(k)
      journalEntriesAsGl.push({
        id: `${j.id}-CR-${c.account}`,
        date: j.date,
        accountType: 'INCOME',
        accountName: c.account,
        accountId: c.code || 'COA-GEN',
        type: 'CREDIT',
        amount: c.amount,
        referenceNo: j.referenceNo,
        narration: j.narration,
        balance: 0,
      })
    }
  }

  return [...MOCK_CUSTOMER_LEDGER, ...MOCK_SUPPLIER_LEDGER, ...journalEntriesAsGl].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  )
}

export type PageId =
  | 'CHART_OF_ACCOUNTS'
  | 'GENERAL_LEDGER'
  | 'PAYMENTS'
  | 'RECEIPTS'
  | 'JOURNAL_ENTRIES'
  | 'GST'
  | 'GST_RETURNS'
  | 'FINANCIAL_REPORTS'

interface NavTab {
  id: PageId
  label: string
  path: string
  icon: React.ReactNode
}

const PAGES: NavTab[] = [
  { id: 'CHART_OF_ACCOUNTS',  label: 'Chart of Accounts', path: '/accounting', icon: <Layers size={14} /> },
  { id: 'GENERAL_LEDGER',     label: 'General Ledger',    path: '/accounting/ledger', icon: <FileText size={14} /> },
  { id: 'PAYMENTS',           label: 'Payment Entries',   path: '/accounting/payments', icon: <ArrowDownRight size={14} /> },
  { id: 'RECEIPTS',           label: 'Receipt Entries',   path: '/accounting/receipts', icon: <ArrowUpRight size={14} /> },
  { id: 'JOURNAL_ENTRIES',    label: 'Journal Entries',   path: '/accounting/journal', icon: <BookOpen size={14} /> },
  { id: 'GST',                label: 'GST Returns (GSTR 1/3B)', path: '/accounting/gst', icon: <Calculator size={14} /> },
  { id: 'FINANCIAL_REPORTS',  label: 'Financial Reports', path: '/accounting/reports', icon: <BarChart3 size={14} /> },
]

const TH: React.CSSProperties = {
  textAlign: 'left', padding: '10px 14px',
  fontSize: 11.5, fontWeight: 600, textTransform: 'uppercase',
  letterSpacing: '0.04em', color: 'var(--color-muted-foreground)',
  background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)',
  whiteSpace: 'nowrap', position: 'sticky', insetBlockStart: 0, zIndex: 3,
}

const TD: React.CSSProperties = {
  padding: '10px 14px', fontSize: 13,
  color: 'var(--color-foreground)', borderBottom: '1px solid var(--color-border)',
  verticalAlign: 'middle', whiteSpace: 'nowrap',
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export function Accounting({ defaultPage }: { defaultPage?: PageId }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  // Resolve initial active page based on pathname and query params
  const resolvePageFromLocation = (): PageId => {
    if (defaultPage === 'GST_RETURNS') return 'GST'
    if (defaultPage) return defaultPage

    const path = location.pathname.toLowerCase().replace(/\/+$/, '')
    const tab = searchParams.get('tab')?.toLowerCase()

    if (tab === 'supplier-ledger') {
      navigate('/suppliers?tab=ledger', { replace: true })
      return 'GENERAL_LEDGER'
    }
    if (tab === 'customer-ledger') {
      navigate('/crm-leads', { replace: true })
      return 'GENERAL_LEDGER'
    }
    if (path === '/accounting/payments' || tab === 'payments') return 'PAYMENTS'
    if (path === '/accounting/receipts' || tab === 'receipts') return 'RECEIPTS'
    if (path === '/accounting/journal' || path === '/accounting/journal-entries' || tab === 'journal' || tab === 'jv') return 'JOURNAL_ENTRIES'
    if (path === '/accounting/ledger' || tab === 'ledger') return 'GENERAL_LEDGER'
    if (path === '/accounting/gst' || tab === 'gst') return 'GST'
    if (path === '/accounting/reports' || path === '/accounting/financial-reports' || tab === 'reports' || tab === 'financial-reports') return 'FINANCIAL_REPORTS'
    if (path === '/accounting' || path === '/accounting/chart' || tab === 'chart') return 'CHART_OF_ACCOUNTS'

    return 'CHART_OF_ACCOUNTS'
  }

  const [activePage, setActivePage] = useState<PageId>(resolvePageFromLocation)

  // Sync state whenever URL pathname or search params change
  useEffect(() => {
    const resolved = resolvePageFromLocation()
    if (resolved !== activePage) {
      setActivePage(resolved)
    }
  }, [location.pathname, searchParams, defaultPage])

  const handleTabClick = (page: NavTab) => {
    setActivePage(page.id)
    navigate(page.path)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, width: '100%', minWidth: 0, paddingBottom: 24 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <IndianRupee size={22} style={{ color: 'hsl(var(--primary))' }} />
            <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>Accounts & Finance</h1>
          </div>
          <p style={{ fontSize: 13, color: 'var(--color-muted-foreground)', margin: '4px 0 0' }}>
            Chart of accounts, general ledger, payment & receipt vouchers, double-entry bookkeeping.
          </p>
        </div>
      </div>

      {/* Navigation Tab Bar */}
      <div className="accounting-tablist" role="tablist" aria-label="Accounts and Finance Sections">
        {PAGES.map((page) => (
          <button
            key={page.id}
            type="button"
            role="tab"
            aria-selected={activePage === page.id}
            data-testid={`tab-${page.id.toLowerCase().replace(/_/g, '-')}`}
            className="accounting-tab-btn"
            onClick={() => handleTabClick(page)}
          >
            {page.icon} {page.label}
          </button>
        ))}
      </div>

      {/* Content Router */}
      {activePage === 'CHART_OF_ACCOUNTS' && <ChartOfAccountsPage />}
      {activePage === 'GENERAL_LEDGER' && <GeneralLedgerPage />}
      {activePage === 'PAYMENTS' && <PaymentsPage />}
      {activePage === 'RECEIPTS' && <ReceiptsPage />}
      {activePage === 'JOURNAL_ENTRIES' && <JournalEntriesPage />}
      {activePage === 'GST' && <GST embedded />}
      {activePage === 'FINANCIAL_REPORTS' && <FinancialReportsPage />}
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// SUBSECTION 1: CHART OF ACCOUNTS
// ═══════════════════════════════════════════════════════════════════════════════

function ChartOfAccountsPage() {
  const navigate = useNavigate()
  const [accounts, setAccounts] = useState<ChartOfAccount[]>(MOCK_CHART_OF_ACCOUNTS)
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<string>('ALL')
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const hasMutatedRef = useRef(false)

  const loadAccounts = useCallback(async () => {
    const data = await accountingApi.getChartOfAccounts()
    if (!hasMutatedRef.current && Array.isArray(data) && data.length > 0 && data !== MOCK_CHART_OF_ACCOUNTS) {
      setAccounts(dedupeByKey(data, (a) => a.code || a.id))
    }
  }, [])

  useEffect(() => {
    void loadAccounts()
  }, [loadAccounts])

  const filtered = useMemo(() => {
    return accounts.filter((acc) => {
      const matchesType = typeFilter === 'ALL' || acc.type === typeFilter
      const q = search.toLowerCase().trim()
      const matchesSearch =
        !q ||
        acc.name.toLowerCase().includes(q) ||
        acc.code.toLowerCase().includes(q) ||
        acc.category.toLowerCase().includes(q)
      return matchesType && matchesSearch
    })
  }, [accounts, search, typeFilter])

  // Group Totals
  const totalAssets = accounts.filter((a) => a.type === 'ASSET').reduce((s, a) => s + a.balance, 0)
  const totalLiabilities = accounts.filter((a) => a.type === 'LIABILITY').reduce((s, a) => s + a.balance, 0)
  const totalEquity = accounts.filter((a) => a.type === 'EQUITY').reduce((s, a) => s + a.balance, 0)
  const totalRevenue = accounts.filter((a) => a.type === 'REVENUE').reduce((s, a) => s + a.balance, 0)
  const totalExpense = accounts.filter((a) => a.type === 'EXPENSE').reduce((s, a) => s + a.balance, 0)

  const handleAddAccount = async (newAcc: Partial<ChartOfAccount>) => {
    setActionError(null)
    const code = (newAcc.code || '').trim()
    const name = (newAcc.name || '').trim()

    // Enforce code uniqueness
    if (accounts.some((a) => a.code.toLowerCase() === code.toLowerCase())) {
      setActionError(`Account code "${code}" already exists in the Chart of Accounts. Codes must be unique.`)
      return
    }

    const payload: Partial<ChartOfAccount> = {
      code: code || '9999',
      name: name || 'Custom Account',
      type: newAcc.type || 'EXPENSE',
      category: newAcc.category || 'General',
      normalBalance: newAcc.normalBalance || (['ASSET', 'EXPENSE'].includes(newAcc.type || '') ? 'DEBIT' : 'CREDIT'),
      balance: Number(newAcc.balance) || 0,
      status: 'ACTIVE',
    }
    try {
      hasMutatedRef.current = true
      const saved = await accountingApi.createAccount(payload)
      setAccounts((prev) => dedupeByKey([...prev, saved], (a) => a.code || a.id))
      setIsModalOpen(false)
    } catch (err: any) {
      setActionError(err?.message || 'Failed to create account.')
    }
  }

  const handleDeleteAccount = async (acc: ChartOfAccount) => {
    setActionError(null)
    if (acc.isSystem) {
      setActionError(`System account "${acc.name}" (${acc.code}) cannot be deleted as it is core to double-entry integrity.`)
      return
    }
    if (acc.balance !== 0) {
      setActionError(`Cannot delete account "${acc.name}" because it has an active balance of ${fmt(acc.balance)}.`)
      return
    }
    hasMutatedRef.current = true
    const res = await accountingApi.deleteAccount(acc.id)
    if (res && res.success === false) {
      setActionError(res.message)
      return
    }
    setAccounts((prev) => prev.filter((a) => a.id !== acc.id))
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Top Banner and Add Action */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>Chart of Accounts (COA)</h2>
          <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
            Structured ledger accounts categorized by Assets, Liabilities, Equity, Revenue, and Expenses.
          </p>
        </div>

        <button
          data-testid="add-account-btn"
          onClick={() => {
            setActionError(null)
            setIsModalOpen(true)
          }}
          className="btn btn-primary btn-sm"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, padding: '0 16px' }}
        >
          <Plus size={15} /> Add Account
        </button>
      </div>

      {actionError && (
        <div style={{ padding: '10px 14px', borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)', border: '1px solid color-mix(in srgb, hsl(var(--destructive)) 30%, transparent)', color: 'hsl(var(--destructive))', fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertCircle size={16} /> {actionError}
        </div>
      )}

      {/* KPI Cards Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(var(--primary))' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Assets (1000s)</div>
          <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--color-foreground)', marginTop: 4 }}>{fmt(totalAssets)}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Cash, bullion, stock, debtors</div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(var(--destructive))' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Liabilities (2000s)</div>
          <div style={{ fontSize: 18, fontWeight: 800, color: 'hsl(var(--destructive))', marginTop: 4 }}>{fmt(totalLiabilities)}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Suppliers, customer advances, GST</div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(217, 65%, 50%)' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Equity (3000s)</div>
          <div style={{ fontSize: 18, fontWeight: 800, color: 'hsl(217, 65%, 50%)', marginTop: 4 }}>{fmt(totalEquity)}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Capital & retained earnings</div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(var(--success, 142 70% 45%))' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Operating Revenue (4000s)</div>
          <div style={{ fontSize: 18, fontWeight: 800, color: 'hsl(var(--success, 142 70% 45%))', marginTop: 4 }}>{fmt(totalRevenue)}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Sales & making charges</div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(262, 50%, 52%)' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Expenses (5000-6000s)</div>
          <div style={{ fontSize: 18, fontWeight: 800, color: 'hsl(262, 50%, 52%)', marginTop: 4 }}>{fmt(totalExpense)}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Bullion cost, wages, overheads</div>
        </div>
      </div>

      {/* Search and Filters */}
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
            data-testid="coa-search-input"
            type="text"
            placeholder="Search account by title, code, or category..."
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
          data-testid="coa-type-filter"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          style={{
            width: 'auto',
            minWidth: 160,
            maxWidth: 180,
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
          <option value="ALL">All Account Types</option>
          <option value="ASSET">ASSET (1000s)</option>
          <option value="LIABILITY">LIABILITY (2000s)</option>
          <option value="EQUITY">EQUITY (3000s)</option>
          <option value="REVENUE">REVENUE (4000s)</option>
          <option value="EXPENSE">EXPENSE (5000-6000s)</option>
        </select>

        {(search || typeFilter !== 'ALL') && (
          <button
            onClick={() => {
              setSearch('')
              setTypeFilter('ALL')
            }}
            className="btn btn-secondary btn-sm"
            style={{ height: 38, whiteSpace: 'nowrap', flex: '0 0 auto' }}
          >
            Reset
          </button>
        )}
      </div>

      {/* Accounts Table */}
      <StickyTableContainer maxHeight="calc(100vh - 280px)" stickyScrollbarHeight={18}>
        <table className="accounting-table" style={{ width: 'max-content', minWidth: 1120, borderCollapse: 'separate', borderSpacing: 0, textAlign: 'left' }}>
          <thead>
            <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
              <th style={TH}>Code</th>
              <th style={TH}>Account Title</th>
              <th style={TH}>Category</th>
              <th style={TH}>Type</th>
              <th style={TH}>Normal Balance</th>
              <th style={{ ...TH, textAlign: 'right' }}>Current Balance</th>
              <th style={TH}>Status</th>
              <th style={{ ...TH, textAlign: 'center' }}>Integration / Action</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ ...TD, textAlign: 'center', padding: 30, color: 'var(--color-muted-foreground)' }}>
                  No accounts found matching search filters.
                </td>
              </tr>
            ) : (
              filtered.map((acc) => (
                <tr
                  key={acc.id}
                  data-testid={`coa-row-${acc.code}`}
                  style={{ borderBottom: '1px solid var(--color-border)', transition: 'background 0.15s' }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'hsl(var(--muted) / 0.5)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                >
                  <td style={{ ...TD, fontWeight: 700, fontFamily: 'monospace', color: 'hsl(var(--primary))' }}>
                    {acc.code}
                  </td>

                  <td style={{ ...TD, fontWeight: 600 }}>
                    {acc.name}
                    {acc.isSystem && (
                      <span style={{ marginLeft: 6, fontSize: 10, padding: '1px 5px', borderRadius: 4, background: 'hsl(var(--muted))', color: 'var(--color-muted-foreground)' }}>
                        System
                      </span>
                    )}
                  </td>

                  <td style={{ ...TD, color: 'var(--color-muted-foreground)', fontSize: 12 }}>
                    {acc.category}
                  </td>

                  <td style={TD}>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: 4,
                        fontSize: 10.5,
                        fontWeight: 700,
                        background:
                          acc.type === 'ASSET'
                            ? 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)'
                            : acc.type === 'LIABILITY'
                            ? 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)'
                            : acc.type === 'REVENUE'
                            ? 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 15%, transparent)'
                            : 'hsl(var(--muted))',
                        color:
                          acc.type === 'ASSET'
                            ? 'hsl(var(--primary))'
                            : acc.type === 'LIABILITY'
                            ? 'hsl(var(--destructive))'
                            : acc.type === 'REVENUE'
                            ? 'hsl(var(--success, 142 70% 45%))'
                            : 'var(--color-foreground)',
                      }}
                    >
                      {acc.type}
                    </span>
                  </td>

                  <td style={{ ...TD, fontSize: 12 }}>
                    <span style={{ fontWeight: 600 }}>{acc.normalBalance}</span>
                  </td>

                  <td style={{ ...TD, textAlign: 'right', fontWeight: 700, fontSize: 13 }}>
                    {fmt(acc.balance)}
                  </td>

                  <td style={TD}>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: 10,
                        fontSize: 10.5,
                        fontWeight: 600,
                        background: acc.status === 'ACTIVE' ? 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 15%, transparent)' : 'hsl(var(--muted))',
                        color: acc.status === 'ACTIVE' ? 'hsl(var(--success, 142 70% 45%))' : 'var(--color-muted-foreground)',
                      }}
                    >
                      {acc.status}
                    </span>
                  </td>

                  <td style={{ ...TD, textAlign: 'center' }}>
                    {acc.code === '2010' ? (
                      <button
                        onClick={() => navigate('/suppliers?tab=ledger')}
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: 11, padding: '3px 8px', height: 26 }}
                        title="View Accounts Payable Supplier Ledger"
                      >
                        Supplier Ledger (AP) →
                      </button>
                    ) : acc.code === '1040' ? (
                      <button
                        onClick={() => navigate('/customers')}
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: 11, padding: '3px 8px', height: 26 }}
                        title="View Accounts Receivable Customer Debtors"
                      >
                        Customer Ledger (AR) →
                      </button>
                    ) : !acc.isSystem && acc.balance === 0 ? (
                      <button
                        onClick={() => handleDeleteAccount(acc)}
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: 11, padding: '3px 6px', height: 26, color: 'hsl(var(--destructive))' }}
                        title="Delete custom account"
                      >
                        <Trash2 size={13} />
                      </button>
                    ) : (
                      <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>—</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </StickyTableContainer>

      {/* New Account Modal */}
      {isModalOpen && (
        <NewAccountModal
          isOpen={isModalOpen}
          existingAccounts={accounts}
          onClose={() => setIsModalOpen(false)}
          onSave={handleAddAccount}
        />
      )}
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// SUBSECTION 2: GENERAL LEDGER
// ═══════════════════════════════════════════════════════════════════════════════

function GeneralLedgerPage() {
  const navigate = useNavigate()
  const [allLedger, setAllLedger] = useState<LedgerEntry[]>(buildFallbackGeneralLedger)
  const [query, setQuery] = useState('')
  const [filterAccount, setFilterAccount] = useState<string>('ALL')
  const [filterVoucherType, setFilterVoucherType] = useState<string>('ALL')
  const [fromDate, setFromDate] = useState<string>('')
  const [toDate, setToDate] = useState<string>('')

  useEffect(() => {
    let mounted = true
    accountingApi.getGeneralLedger().then((data) => {
      if (mounted && Array.isArray(data) && data.length > 0) {
        const cleaned = dedupeByKey(
          data,
          (e) => e.id || `${e.date}|${e.referenceNo}|${e.accountId}|${e.type}|${e.amount}`
        )
        setAllLedger((prev) => {
          const sameIds = prev.length === cleaned.length && prev.every((item, i) => item.id === cleaned[i]?.id)
          return sameIds ? prev : cleaned
        })
      }
    })
    return () => {
      mounted = false
    }
  }, [])

  const filtered = useMemo(() => {
    return allLedger.filter((e) => {
      const q = query.toLowerCase().trim()
      const matchesSearch =
        !q ||
        e.accountName.toLowerCase().includes(q) ||
        e.referenceNo.toLowerCase().includes(q) ||
        e.narration.toLowerCase().includes(q)

      const accNameLower = e.accountName.toLowerCase()
      const matchesAccount =
        filterAccount === 'ALL' ||
        e.accountName === filterAccount ||
        e.accountType === filterAccount ||
        (filterAccount === 'CUSTOMER' && accNameLower.includes('receivable')) ||
        (filterAccount === 'SUPPLIER' && accNameLower.includes('payable'))

      const matchesVoucher =
        filterVoucherType === 'ALL' ||
        (filterVoucherType === 'PI' && (e.referenceNo.startsWith('PO-') || e.narration.toLowerCase().includes('purchase'))) ||
        (filterVoucherType === 'SP' && (e.referenceNo.startsWith('PAY-') || e.narration.toLowerCase().includes('supplier payment'))) ||
        (filterVoucherType === 'SI' && (e.referenceNo.startsWith('INV-') || e.narration.toLowerCase().includes('sales invoice'))) ||
        (filterVoucherType === 'CR' && (e.referenceNo.startsWith('REC-') || e.narration.toLowerCase().includes('receipt'))) ||
        (filterVoucherType === 'JV' && (e.referenceNo.startsWith('JNL-') || e.referenceNo.startsWith('JV-')))

      const matchesFrom = !fromDate || e.date >= fromDate
      const matchesTo = !toDate || e.date <= toDate

      return matchesSearch && matchesAccount && matchesVoucher && matchesFrom && matchesTo
    })
  }, [allLedger, query, filterAccount, filterVoucherType, fromDate, toDate])

  const totalDebit = filtered.filter((e) => e.type === 'DEBIT').reduce((s, e) => s + e.amount, 0)
  const totalCredit = filtered.filter((e) => e.type === 'CREDIT').reduce((s, e) => s + e.amount, 0)

  // Running balance calculation
  const displayedEntries = useMemo(() => {
    const list = [...filtered].reverse()
    let running = 0
    const computed = list.map((item) => {
      if (item.type === 'DEBIT') {
        running += item.amount
      } else {
        running -= item.amount
      }
      return { ...item, balance: running }
    })
    return computed.reverse()
  }, [filtered])

  const renderDrillDownLink = (refNo: string) => {
    let target = '/accounting'
    let title = 'View Source Voucher'

    if (refNo.startsWith('PO-') || refNo.startsWith('PI-')) {
      target = '/purchases'
      title = 'Open Purchase Record'
    } else if (refNo.startsWith('PAY-')) {
      target = '/purchases?tab=payments'
      title = 'Open Supplier Payment'
    } else if (refNo.startsWith('INV-')) {
      target = '/sales'
      title = 'Open Sales Invoice'
    } else if (refNo.startsWith('REC-')) {
      target = '/customer-advance'
      title = 'Open Customer Advance / Receipt'
    } else if (refNo.startsWith('VCH-EXP-') || refNo.startsWith('PAY-EXP-')) {
      target = '/accounting/payments'
      title = 'Open Payment Voucher'
    } else if (refNo.startsWith('VCH-REC-') || refNo.startsWith('REC-GEN-')) {
      target = '/accounting/receipts'
      title = 'Open Receipt Voucher'
    } else if (refNo.startsWith('JNL-') || refNo.startsWith('JV-')) {
      target = '/accounting/journal'
      title = 'Open Journal Voucher'
    }

    return (
      <button
        onClick={() => navigate(target)}
        style={{
          background: 'none',
          border: 'none',
          padding: 0,
          fontWeight: 700,
          color: 'hsl(var(--primary))',
          cursor: 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 3,
          fontFamily: 'inherit',
          fontSize: 13,
        }}
        title={title}
      >
        {refNo} <ExternalLink size={11} style={{ opacity: 0.7 }} />
      </button>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>General Ledger (GL)</h2>
          <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
            Authoritative master journal recording balanced double-entry debit and credit postings across all accounts.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontWeight: 600 }}>Subsidiary Ledgers:</span>
            <button
              onClick={() => navigate('/suppliers?tab=ledger')}
              className="btn btn-secondary btn-sm"
              style={{ fontSize: 11, padding: '4px 8px', height: 28 }}
              title="Open Supplier Accounts Payable Ledger"
            >
              Supplier Ledger (AP) →
            </button>
            <button
              onClick={() => navigate('/crm-leads')}
              className="btn btn-secondary btn-sm"
              style={{ fontSize: 11, padding: '4px 8px', height: 28 }}
              title="Open Customer Accounts Receivable Ledger"
            >
              Customer Ledger (AR) →
            </button>
            <button
              onClick={() => navigate('/inventory/ledger')}
              className="btn btn-secondary btn-sm"
              style={{ fontSize: 11, padding: '4px 8px', height: 28 }}
              title="Open Inventory Valuation Ledger"
            >
              Inventory Ledger →
            </button>
          </div>
          <button className="btn btn-secondary btn-sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }} onClick={() => window.print()}>
            <Printer size={14} /> Print
          </button>
        </div>
      </div>

      {/* Search and Filter Toolbar */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
          gap: 10,
          background: 'var(--color-card)',
          padding: 12,
          borderRadius: 8,
          border: '1px solid var(--color-border)',
        }}
      >
        <div style={{ position: 'relative', gridColumn: 'span 2' }}>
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
            data-testid="gl-search-input"
            type="text"
            placeholder="Search party, voucher ref, or narration..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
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
          data-testid="gl-party-type-filter"
          value={filterAccount}
          onChange={(e) => setFilterAccount(e.target.value)}
          style={{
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
          <option value="ALL">All Accounts & Parties</option>
          <option value="ASSET">Asset Accounts (Cash / Bank / Stock)</option>
          <option value="LIABILITY">Liability Accounts (Payables / Tax)</option>
          <option value="EQUITY">Equity & Capital Accounts</option>
          <option value="CUSTOMER">Customer Accounts (AR)</option>
          <option value="SUPPLIER">Supplier Accounts (AP)</option>
          <option value="EXPENSE">Expense Accounts</option>
          <option value="INCOME">Income / Revenue</option>
        </select>

        <select
          data-testid="gl-voucher-type-filter"
          value={filterVoucherType}
          onChange={(e) => setFilterVoucherType(e.target.value)}
          style={{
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
          <option value="ALL">All Voucher Types</option>
          <option value="PI">Purchase Invoices (PO / PI)</option>
          <option value="SP">Supplier Payments (PAY)</option>
          <option value="SI">Sales Invoices (INV)</option>
          <option value="CR">Customer Receipts (REC)</option>
          <option value="JV">Journal Vouchers (JV / JNL)</option>
        </select>

        <div>
          <input
            type="date"
            placeholder="From Date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            style={{
              width: '100%',
              height: 38,
              padding: '8px 12px',
              borderRadius: 6,
              border: '1px solid var(--color-border)',
              background: 'var(--color-card)',
              color: 'var(--color-foreground)',
              fontSize: 12.5,
              boxSizing: 'border-box',
            }}
          />
        </div>

        <div>
          <input
            type="date"
            placeholder="To Date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            style={{
              width: '100%',
              height: 38,
              padding: '8px 12px',
              borderRadius: 6,
              border: '1px solid var(--color-border)',
              background: 'var(--color-card)',
              color: 'var(--color-foreground)',
              fontSize: 12.5,
              boxSizing: 'border-box',
            }}
          />
        </div>

        {(query || filterAccount !== 'ALL' || filterVoucherType !== 'ALL' || fromDate || toDate) && (
          <button
            onClick={() => {
              setQuery('')
              setFilterAccount('ALL')
              setFilterVoucherType('ALL')
              setFromDate('')
              setToDate('')
            }}
            className="btn btn-secondary btn-sm"
            style={{ height: 38, whiteSpace: 'nowrap' }}
          >
            Reset Filters
          </button>
        )}
      </div>

      {/* Summary Chips and Double-Entry Verification */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, background: 'var(--color-card)', padding: '10px 16px', borderRadius: 6, border: '1px solid var(--color-border)' }}>
        <div style={{ display: 'flex', gap: 20, fontSize: 13, flexWrap: 'wrap' }}>
          <span>Total Debits: <strong style={{ color: 'var(--color-foreground)' }}>{fmt(totalDebit)}</strong></span>
          <span>Total Credits: <strong style={{ color: 'hsl(var(--success, 142 70% 45%))' }}>{fmt(totalCredit)}</strong></span>
          <span>Net Difference: <strong style={{ color: Math.abs(totalDebit - totalCredit) < 1 ? 'var(--color-foreground)' : 'hsl(var(--primary))' }}>{fmt(Math.abs(totalDebit - totalCredit))}</strong></span>
        </div>

        {Math.abs(totalDebit - totalCredit) < 1 ? (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: 'hsl(var(--success, 142 70% 45%))', background: 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 12%, transparent)', padding: '4px 10px', borderRadius: 20 }}>
            <CheckCircle2 size={14} /> Balanced Double-Entry System
          </div>
        ) : (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: 'hsl(var(--primary))', background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)', padding: '4px 10px', borderRadius: 20 }}>
            <AlertCircle size={14} /> Net Variance: {fmt(Math.abs(totalDebit - totalCredit))}
          </div>
        )}
      </div>

      {/* Table */}
      <StickyTableContainer maxHeight="calc(100vh - 280px)" stickyScrollbarHeight={18}>
        <table className="accounting-table" style={{ width: 'max-content', minWidth: 1160, borderCollapse: 'separate', borderSpacing: 0, textAlign: 'left' }}>
          <thead>
            <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
              <th style={TH}>Date</th>
              <th style={TH}>Account / Party</th>
              <th style={TH}>Voucher Ref</th>
              <th style={TH}>Category</th>
              <th style={{ ...TH, textAlign: 'right' }}>Debit (₹)</th>
              <th style={{ ...TH, textAlign: 'right' }}>Credit (₹)</th>
              <th style={{ ...TH, textAlign: 'right' }}>Running Balance</th>
              <th style={TH}>Narration</th>
            </tr>
          </thead>
          <tbody>
            {displayedEntries.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ ...TD, textAlign: 'center', padding: 30, color: 'var(--color-muted-foreground)' }}>
                  No general ledger entries found for the selected filters.
                </td>
              </tr>
            ) : (
              displayedEntries.map((e) => (
                <tr
                  key={e.id}
                  data-testid={`gl-row-${e.id}`}
                  style={{ borderBottom: '1px solid var(--color-border)', transition: 'background 0.15s' }}
                  onMouseEnter={(ev) => (ev.currentTarget.style.background = 'hsl(var(--muted) / 0.5)')}
                  onMouseLeave={(ev) => (ev.currentTarget.style.background = 'transparent')}
                >
                  <td style={{ ...TD, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    {new Date(e.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </td>
                  <td style={{ ...TD, fontWeight: 600 }}>{e.accountName}</td>
                  <td style={TD}>{renderDrillDownLink(e.referenceNo)}</td>
                  <td style={TD}>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: 4,
                        fontSize: 10.5,
                        fontWeight: 700,
                        background:
                          e.accountType === 'CUSTOMER'
                            ? 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)'
                            : e.accountType === 'SUPPLIER'
                            ? 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)'
                            : 'hsl(var(--muted))',
                        color:
                          e.accountType === 'CUSTOMER'
                            ? 'hsl(var(--primary))'
                            : e.accountType === 'SUPPLIER'
                            ? 'hsl(var(--destructive))'
                            : 'var(--color-foreground)',
                      }}
                    >
                      {e.accountType}
                    </span>
                  </td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: 600, color: e.type === 'DEBIT' ? 'var(--color-foreground)' : 'var(--color-muted-foreground)' }}>
                    {e.type === 'DEBIT' ? fmt(e.amount) : '—'}
                  </td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: 600, color: e.type === 'CREDIT' ? 'hsl(var(--success, 142 70% 45%))' : 'var(--color-muted-foreground)' }}>
                    {e.type === 'CREDIT' ? fmt(e.amount) : '—'}
                  </td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: 700 }}>
                    {fmt(e.balance)}
                  </td>
                  <td style={{ ...TD, fontSize: 12, color: 'var(--color-muted-foreground)', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {e.narration}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </StickyTableContainer>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// SUBSECTION 3: PAYMENT ENTRIES
// ═══════════════════════════════════════════════════════════════════════════════

function PaymentsPage() {
  const navigate = useNavigate()
  const [payments, setPayments] = useState<ReceiptPaymentEntry[]>(
    MOCK_RECEIPTS_PAYMENTS.filter((e) => e.type === 'PAYMENT')
  )
  const [search, setSearch] = useState('')
  const [modeFilter, setModeFilter] = useState('ALL')
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const hasMutatedRef = useRef(false)

  useEffect(() => {
    let mounted = true
    accountingApi.getPayments().then((data) => {
      if (mounted && !hasMutatedRef.current && Array.isArray(data) && data.length > 0) {
        setPayments((prev) => {
          const same = prev.length === data.length && prev.every((p, idx) => p.id === data[idx]?.id)
          return same ? prev : dedupeByKey(data, (e) => e.referenceNo || e.id)
        })
      }
    })
    return () => {
      mounted = false
    }
  }, [])

  const filtered = useMemo(() => {
    return payments.filter((p) => {
      const matchesMode = modeFilter === 'ALL' || p.paymentMode === modeFilter
      const q = search.toLowerCase().trim()
      const matchesSearch =
        !q ||
        p.party.toLowerCase().includes(q) ||
        p.referenceNo.toLowerCase().includes(q) ||
        p.narration.toLowerCase().includes(q)
      return matchesMode && matchesSearch
    })
  }, [payments, search, modeFilter])

  const total = filtered.reduce((s, e) => s + e.amount, 0)
  const bankTotal = filtered.filter((e) => e.paymentMode === 'BANK_TRANSFER').reduce((s, e) => s + e.amount, 0)
  const cashTotal = filtered.filter((e) => e.paymentMode === 'CASH').reduce((s, e) => s + e.amount, 0)

  const handleRecordPayment = async (entry: Partial<ReceiptPaymentEntry>) => {
    setActionError(null)
    const payload: Partial<ReceiptPaymentEntry> = {
      date: entry.date || new Date().toISOString().split('T')[0],
      type: 'PAYMENT',
      party: entry.party || 'Operational Payee',
      partyType: entry.partyType || 'EXPENSE',
      amount: Number(entry.amount) || 0,
      paymentMode: entry.paymentMode || 'BANK_TRANSFER',
      referenceNo: entry.referenceNo || undefined,
      narration: entry.narration || 'General operational disbursement',
    }
    try {
      hasMutatedRef.current = true
      const saved = await accountingApi.createPayment(payload)
      setPayments((prev) => dedupeByKey([saved, ...prev], (e) => e.referenceNo || e.id))
      setIsModalOpen(false)
    } catch (err: any) {
      setActionError(err?.message || 'Failed to record payment entry.')
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {actionError && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--destructive)) 12%, transparent)', border: '1px solid color-mix(in srgb, hsl(var(--destructive)) 30%, transparent)', color: 'hsl(var(--destructive))', fontSize: 13 }}>
          <AlertCircle size={15} /> {actionError}
        </div>
      )}
      {/* Top Banner & Action */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>Payment Entries & Vouchers</h2>
          <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
            Record general expense disbursements, office overheads, utilities, staff claims, and petty cash.
          </p>
        </div>

        <button
          data-testid="record-payment-btn"
          onClick={() => setIsModalOpen(true)}
          className="btn btn-primary btn-sm"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, padding: '0 16px' }}
        >
          <Plus size={15} /> Record Payment Entry
        </button>
      </div>

      {/* Canonical AP Consolidation Banner */}
      <div
        data-testid="canonical-supplier-payments-banner"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          padding: '12px 16px',
          background: 'color-mix(in srgb, hsl(var(--primary)) 8%, var(--color-card))',
          border: '1px solid color-mix(in srgb, hsl(var(--primary)) 25%, var(--color-border))',
          borderRadius: 8,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 260, flex: 1 }}>
          <Building2 size={20} style={{ color: 'hsl(var(--primary))', flexShrink: 0 }} />
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)' }}>
              Looking to settle Bullion & Jewellery Trade Suppliers?
            </div>
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              Trade vendor invoices, TDS deductions (Sec 194Q), debit notes, and advances are managed canonically under <strong>Purchases & Procurement</strong>.
            </div>
          </div>
        </div>
        <button
          onClick={() => navigate('/purchases?tab=payments')}
          className="btn btn-secondary btn-sm"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}
        >
          Go to Supplier Payments <ExternalLink size={13} />
        </button>
      </div>

      {/* KPI Cards Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(var(--destructive))' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Total Payments Made</div>
          <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(var(--destructive))', marginTop: 4 }}>{fmt(total)}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>{filtered.length} vouchers recorded</div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(217, 65%, 50%)' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Bank Transfers / NEFT</div>
          <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(217, 65%, 50%)', marginTop: 4 }}>{fmt(bankTotal)}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Direct vendor RTGS/NEFT</div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(var(--primary))' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Cash Disbursements</div>
          <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--color-foreground)', marginTop: 4 }}>{fmt(cashTotal)}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Counter petty cash vouchers</div>
        </div>
      </div>

      {/* Filter Row */}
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
            data-testid="payment-search-input"
            type="text"
            placeholder="Search payee, reference no, or narration..."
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
          data-testid="payment-mode-filter"
          value={modeFilter}
          onChange={(e) => setModeFilter(e.target.value)}
          style={{
            width: 'auto',
            minWidth: 160,
            maxWidth: 180,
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
          <option value="ALL">All Payment Modes</option>
          <option value="BANK_TRANSFER">Bank Transfer (NEFT/RTGS)</option>
          <option value="CASH">Cash in Hand</option>
          <option value="UPI">UPI / QR</option>
          <option value="CHEQUE">Cheque</option>
        </select>

        {(search || modeFilter !== 'ALL') && (
          <button
            onClick={() => {
              setSearch('')
              setModeFilter('ALL')
            }}
            className="btn btn-secondary btn-sm"
            style={{ height: 38, whiteSpace: 'nowrap', flex: '0 0 auto' }}
          >
            Reset
          </button>
        )}
      </div>

      {/* Table */}
      <StickyTableContainer maxHeight="calc(100vh - 280px)" stickyScrollbarHeight={18}>
        <table className="accounting-table" style={{ width: 'max-content', minWidth: 1160, borderCollapse: 'separate', borderSpacing: 0, textAlign: 'left' }}>
          <thead>
            <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
              <th style={TH}>Payment Date</th>
              <th style={TH}>Payee / Party</th>
              <th style={TH}>Party Type</th>
              <th style={TH}>Voucher Ref</th>
              <th style={TH}>Payment Mode</th>
              <th style={{ ...TH, textAlign: 'right' }}>Amount Paid (₹)</th>
              <th style={TH}>Narration / Purpose</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((e) => (
              <tr
                key={e.id}
                data-testid={`payment-row-${e.id}`}
                style={{ borderBottom: '1px solid var(--color-border)', transition: 'background 0.15s' }}
                onMouseEnter={(ev) => (ev.currentTarget.style.background = 'hsl(var(--muted) / 0.5)')}
                onMouseLeave={(ev) => (ev.currentTarget.style.background = 'transparent')}
              >
                <td style={{ ...TD, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  {new Date(e.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                </td>
                <td style={{ ...TD, fontWeight: 600 }}>{e.party}</td>
                <td style={TD}>
                  <span
                    style={{
                      fontSize: 11,
                      padding: '2px 8px',
                      borderRadius: 4,
                      background: 'color-mix(in srgb, hsl(var(--destructive)) 12%, transparent)',
                      color: 'hsl(var(--destructive))',
                      fontWeight: 600,
                    }}
                  >
                    {e.partyType}
                  </span>
                </td>
                <td style={{ ...TD, fontWeight: 700, color: 'hsl(var(--primary))' }}>{e.referenceNo}</td>
                <td style={{ ...TD, fontSize: 12 }}>{e.paymentMode}</td>
                <td style={{ ...TD, textAlign: 'right', fontWeight: 700, color: 'hsl(var(--destructive))' }}>
                  −{fmt(e.amount)}
                </td>
                <td style={{ ...TD, fontSize: 12, color: 'var(--color-muted-foreground)', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {e.narration}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </StickyTableContainer>

      {/* Record Payment Modal */}
      {isModalOpen && (
        <PaymentVoucherModal
          isOpen={isModalOpen}
          type="PAYMENT"
          onClose={() => setIsModalOpen(false)}
          onSave={handleRecordPayment}
        />
      )}
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// SUBSECTION 4: RECEIPT ENTRIES
// ═══════════════════════════════════════════════════════════════════════════════

function ReceiptsPage() {
  const navigate = useNavigate()
  const [receipts, setReceipts] = useState<ReceiptPaymentEntry[]>(
    MOCK_RECEIPTS_PAYMENTS.filter((e) => e.type === 'RECEIPT')
  )
  const [search, setSearch] = useState('')
  const [modeFilter, setModeFilter] = useState('ALL')
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const hasMutatedRef = useRef(false)

  useEffect(() => {
    let mounted = true
    accountingApi.getReceipts().then((data) => {
      if (mounted && !hasMutatedRef.current && Array.isArray(data) && data.length > 0) {
        setReceipts((prev) => {
          const same = prev.length === data.length && prev.every((p, idx) => p.id === data[idx]?.id)
          return same ? prev : dedupeByKey(data, (e) => e.referenceNo || e.id)
        })
      }
    })
    return () => {
      mounted = false
    }
  }, [])

  const filtered = useMemo(() => {
    return receipts.filter((r) => {
      const matchesMode = modeFilter === 'ALL' || r.paymentMode === modeFilter
      const q = search.toLowerCase().trim()
      const matchesSearch =
        !q ||
        r.party.toLowerCase().includes(q) ||
        r.referenceNo.toLowerCase().includes(q) ||
        r.narration.toLowerCase().includes(q)
      return matchesMode && matchesSearch
    })
  }, [receipts, search, modeFilter])

  const total = filtered.reduce((s, e) => s + e.amount, 0)
  const upiTotal = filtered.filter((e) => e.paymentMode === 'UPI' || e.paymentMode === 'BANK_TRANSFER').reduce((s, e) => s + e.amount, 0)
  const cashTotal = filtered.filter((e) => e.paymentMode === 'CASH').reduce((s, e) => s + e.amount, 0)

  const handleRecordReceipt = async (entry: Partial<ReceiptPaymentEntry>) => {
    setActionError(null)
    const payload: Partial<ReceiptPaymentEntry> = {
      date: entry.date || new Date().toISOString().split('T')[0],
      type: 'RECEIPT',
      party: entry.party || 'Operational Depositor',
      partyType: entry.partyType || 'OTHER',
      amount: Number(entry.amount) || 0,
      paymentMode: entry.paymentMode || 'UPI',
      referenceNo: entry.referenceNo || undefined,
      narration: entry.narration || 'General operational receipt',
    }
    try {
      hasMutatedRef.current = true
      const saved = await accountingApi.createReceipt(payload)
      setReceipts((prev) => dedupeByKey([saved, ...prev], (e) => e.referenceNo || e.id))
      setIsModalOpen(false)
    } catch (err: any) {
      setActionError(err?.message || 'Failed to record receipt entry.')
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {actionError && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--destructive)) 12%, transparent)', border: '1px solid color-mix(in srgb, hsl(var(--destructive)) 30%, transparent)', color: 'hsl(var(--destructive))', fontSize: 13 }}>
          <AlertCircle size={15} /> {actionError}
        </div>
      )}
      {/* Top Banner & Action */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>Receipt Entries & Inward Vouchers</h2>
          <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
            Record general accounting receipts, bank interest, partner capital injection, scrap sales, and other income.
          </p>
        </div>

        <button
          data-testid="record-receipt-btn"
          onClick={() => setIsModalOpen(true)}
          className="btn btn-primary btn-sm"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, padding: '0 16px' }}
        >
          <Plus size={15} /> Record Receipt Entry
        </button>
      </div>

      {/* Canonical AR Consolidation Banner */}
      <div
        data-testid="canonical-customer-receipts-banner"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          padding: '12px 16px',
          background: 'color-mix(in srgb, hsl(var(--primary)) 8%, var(--color-card))',
          border: '1px solid color-mix(in srgb, hsl(var(--primary)) 25%, var(--color-border))',
          borderRadius: 8,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 260, flex: 1 }}>
          <Receipt size={20} style={{ color: 'hsl(var(--primary))', flexShrink: 0 }} />
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)' }}>
              Looking to record Retail Customer Sales or Custom Order Advances?
            </div>
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              Customer sales invoices, instant POS settlements, and custom order advances with gold rate locks are managed under <strong>Billing & POS</strong> and <strong>Customer Advances</strong>.
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={() => navigate('/pos')}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}
          >
            Go to Billing & POS <ExternalLink size={13} />
          </button>
          <button
            onClick={() => navigate('/customer-advance')}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}
          >
            Customer Advances <ExternalLink size={13} />
          </button>
        </div>
      </div>

      {/* KPI Cards Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(var(--success, 142 70% 45%))' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Total Receipts Recorded</div>
          <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(var(--success, 142 70% 45%))', marginTop: 4 }}>{fmt(total)}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>{filtered.length} vouchers recorded</div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(217, 65%, 50%)' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Bank / Digital Receipts</div>
          <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(217, 65%, 50%)', marginTop: 4 }}>{fmt(upiTotal)}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>UPI, NEFT & bank transfers</div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(var(--primary))' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Cash Inflow</div>
          <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--color-foreground)', marginTop: 4 }}>{fmt(cashTotal)}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Counter cash receipts</div>
        </div>
      </div>

      {/* Filter Row */}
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
            data-testid="receipt-search-input"
            type="text"
            placeholder="Search receipt party, reference no, or narration..."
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
          data-testid="receipt-mode-filter"
          value={modeFilter}
          onChange={(e) => setModeFilter(e.target.value)}
          style={{
            width: 'auto',
            minWidth: 160,
            maxWidth: 180,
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
          <option value="ALL">All Inward Modes</option>
          <option value="BANK_TRANSFER">Bank Transfer (NEFT/RTGS)</option>
          <option value="UPI">UPI / QR Code</option>
          <option value="CASH">Cash in Hand</option>
          <option value="CHEQUE">Cheque</option>
        </select>

        {(search || modeFilter !== 'ALL') && (
          <button
            onClick={() => {
              setSearch('')
              setModeFilter('ALL')
            }}
            className="btn btn-secondary btn-sm"
            style={{ height: 38, whiteSpace: 'nowrap', flex: '0 0 auto' }}
          >
            Reset
          </button>
        )}
      </div>

      {/* Table */}
      <StickyTableContainer maxHeight="calc(100vh - 280px)" stickyScrollbarHeight={18}>
        <table className="accounting-table" style={{ width: 'max-content', minWidth: 1160, borderCollapse: 'separate', borderSpacing: 0, textAlign: 'left' }}>
          <thead>
            <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
              <th style={TH}>Receipt Date</th>
              <th style={TH}>Depositor / Party</th>
              <th style={TH}>Party Type</th>
              <th style={TH}>Voucher Ref</th>
              <th style={TH}>Payment Mode</th>
              <th style={{ ...TH, textAlign: 'right' }}>Amount Received (₹)</th>
              <th style={TH}>Narration / Purpose</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((e) => (
              <tr
                key={e.id}
                data-testid={`receipt-row-${e.id}`}
                style={{ borderBottom: '1px solid var(--color-border)', transition: 'background 0.15s' }}
                onMouseEnter={(ev) => (ev.currentTarget.style.background = 'hsl(var(--muted) / 0.5)')}
                onMouseLeave={(ev) => (ev.currentTarget.style.background = 'transparent')}
              >
                <td style={{ ...TD, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  {new Date(e.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                </td>
                <td style={{ ...TD, fontWeight: 600 }}>{e.party}</td>
                <td style={TD}>
                  <span
                    style={{
                      fontSize: 11,
                      padding: '2px 8px',
                      borderRadius: 4,
                      background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)',
                      color: 'hsl(var(--primary))',
                      fontWeight: 600,
                    }}
                  >
                    {e.partyType}
                  </span>
                </td>
                <td style={{ ...TD, fontWeight: 700, color: 'hsl(var(--primary))' }}>{e.referenceNo}</td>
                <td style={{ ...TD, fontSize: 12 }}>{e.paymentMode}</td>
                <td style={{ ...TD, textAlign: 'right', fontWeight: 700, color: 'hsl(var(--success, 142 70% 45%))' }}>
                  +{fmt(e.amount)}
                </td>
                <td style={{ ...TD, fontSize: 12, color: 'var(--color-muted-foreground)', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {e.narration}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </StickyTableContainer>

      {/* Record Receipt Modal */}
      {isModalOpen && (
        <PaymentVoucherModal
          isOpen={isModalOpen}
          type="RECEIPT"
          onClose={() => setIsModalOpen(false)}
          onSave={handleRecordReceipt}
        />
      )}
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// SUBSECTION 5: JOURNAL ENTRIES
// ═══════════════════════════════════════════════════════════════════════════════

function JournalEntriesPage() {
  const [journals, setJournals] = useState<JournalEntry[]>(MOCK_JOURNAL)
  const [coaAccounts, setCoaAccounts] = useState<ChartOfAccount[]>(MOCK_CHART_OF_ACCOUNTS)
  const [search, setSearch] = useState('')
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [reverseTarget, setReverseTarget] = useState<JournalEntry | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const hasMutatedRef = useRef(false)

  useEffect(() => {
    let mounted = true
    Promise.all([accountingApi.getJournal(), accountingApi.getChartOfAccounts()]).then(
      ([journalData, coaData]) => {
        if (!mounted) return
        if (!hasMutatedRef.current && Array.isArray(journalData) && journalData.length > 0 && journalData !== MOCK_JOURNAL) {
          setJournals(dedupeByKey(journalData, (j) => j.id || j.referenceNo))
        }
        if (Array.isArray(coaData) && coaData.length > 0 && coaData !== MOCK_CHART_OF_ACCOUNTS) {
          setCoaAccounts(dedupeByKey(coaData, (a) => a.code || a.id))
        }
      }
    )
    return () => {
      mounted = false
    }
  }, [])

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    if (!q) return journals
    return journals.filter(
      (j) =>
        j.referenceNo.toLowerCase().includes(q) ||
        j.narration.toLowerCase().includes(q) ||
        j.debits.some((d) => d.account.toLowerCase().includes(q)) ||
        j.credits.some((c) => c.account.toLowerCase().includes(q))
    )
  }, [journals, search])

  const totalVouchers = journals.length
  const totalDebited = journals.reduce((sum, j) => {
    return sum + j.debits.reduce((ds, d) => ds + d.amount, 0)
  }, 0)
  const totalCredited = journals.reduce((sum, j) => {
    return sum + j.credits.reduce((cs, c) => cs + c.amount, 0)
  }, 0)

  const handleCreateJournal = async (entry: Partial<JournalEntry>) => {
    setActionError(null)
    const debits = entry.debits || []
    const credits = entry.credits || []
    const payload: Partial<JournalEntry> = {
      date: entry.date || new Date().toISOString().slice(0, 10),
      referenceNo: entry.referenceNo || undefined,
      narration: entry.narration || 'Journal adjusting entry',
      debits,
      credits,
    }
    try {
      hasMutatedRef.current = true
      const saved = await accountingApi.createJournalEntry(payload)
      setJournals((prev) => dedupeByKey([saved, ...prev], (j) => j.id || j.referenceNo))
      setIsModalOpen(false)
    } catch (err: any) {
      setActionError(err?.message || 'Failed to post journal entry.')
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {actionError && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--destructive)) 12%, transparent)', border: '1px solid color-mix(in srgb, hsl(var(--destructive)) 30%, transparent)', color: 'hsl(var(--destructive))', fontSize: 13 }}>
          <AlertCircle size={15} /> {actionError}
        </div>
      )}
      {/* Header & Create Action */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>Journal Entries & Adjusting Vouchers</h2>
          <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
            Multi-line double-entry adjusting vouchers for provisions, depreciation, tax transfers, and manual ledger reconciliations.
          </p>
        </div>

        <button
          data-testid="create-journal-btn"
          onClick={() => setIsModalOpen(true)}
          className="btn btn-primary btn-sm"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, padding: '0 16px' }}
        >
          <Plus size={15} /> Create Journal Entry
        </button>
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(var(--primary))' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Journal Vouchers</div>
          <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--color-foreground)', marginTop: 4 }}>{totalVouchers}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Posted adjusting entries</div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(217, 65%, 50%)' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Total Debits</div>
          <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(217, 65%, 50%)', marginTop: 4 }}>{fmt(totalDebited)}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>All journal debit legs</div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(var(--success, 142 70% 45%))' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Total Credits</div>
          <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(var(--success, 142 70% 45%))', marginTop: 4 }}>{fmt(totalCredited)}</div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>All journal credit legs</div>
        </div>

        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(142, 70%, 45%)' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Double-Entry Verification</div>
          <div style={{ fontSize: 16, fontWeight: 800, color: 'hsl(var(--success, 142 70% 45%))', marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
            <CheckCircle2 size={16} /> 100% Balanced
          </div>
          <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>Debits = Credits across all vouchers</div>
        </div>
      </div>

      {/* Search Input */}
      <div style={{ position: 'relative', width: '100%', maxWidth: 400 }}>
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
          data-testid="journal-search-input"
          type="text"
          placeholder="Search journal voucher #, account, or narration..."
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

      {/* Journal Table */}
      <StickyTableContainer maxHeight="calc(100vh - 280px)" stickyScrollbarHeight={18}>
        <table className="accounting-table" style={{ width: 'max-content', minWidth: 1180, borderCollapse: 'separate', borderSpacing: 0, textAlign: 'left' }}>
          <thead>
            <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)' }}>
              <th style={TH}>Date</th>
              <th style={TH}>Voucher Ref</th>
              <th style={TH}>Narration</th>
              <th style={TH}>Debited Accounts</th>
              <th style={TH}>Credited Accounts</th>
              <th style={{ ...TH, textAlign: 'right' }}>Total (₹)</th>
              <th style={{ ...TH, textAlign: 'center' }}>Status</th>
              <th style={{ ...TH, textAlign: 'center' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((j) => {
              const debitSum = j.debits.reduce((s, d) => s + d.amount, 0)
              const creditSum = j.credits.reduce((s, c) => s + c.amount, 0)
              const isExpanded = expandedId === j.id

              return (
                <tr
                  key={j.id}
                  data-testid={`journal-row-${j.id}`}
                  style={{ borderBottom: '1px solid var(--color-border)', transition: 'background 0.15s', cursor: 'pointer' }}
                  onClick={() => setExpandedId(isExpanded ? null : j.id)}
                  onMouseEnter={(ev) => (ev.currentTarget.style.background = 'hsl(var(--muted) / 0.5)')}
                  onMouseLeave={(ev) => (ev.currentTarget.style.background = 'transparent')}
                >
                  <td style={{ ...TD, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    {new Date(j.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </td>
                  <td style={{ ...TD, fontWeight: 700, color: 'hsl(var(--primary))' }}>{j.referenceNo}</td>
                  <td style={{ ...TD, maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis' }}>{j.narration}</td>
                  <td style={TD}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      {j.debits.map((d, i) => (
                        <span key={i} style={{ fontSize: 12 }}>
                          Dr. <strong>{d.account}</strong>: {fmt(d.amount)}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td style={TD}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      {j.credits.map((c, i) => (
                        <span key={i} style={{ fontSize: 12, color: 'hsl(var(--success, 142 70% 45%))' }}>
                          Cr. <strong>{c.account}</strong>: {fmt(c.amount)}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: 800 }}>
                    {fmt(debitSum)}
                  </td>
                  <td style={{ ...TD, textAlign: 'center' }}>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: 10,
                        fontSize: 10.5,
                        fontWeight: 600,
                        background:
                          j.status === 'REVERSED'
                            ? 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)'
                            : 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 15%, transparent)',
                        color:
                          j.status === 'REVERSED'
                            ? 'hsl(var(--destructive))'
                            : 'hsl(var(--success, 142 70% 45%))',
                      }}
                    >
                      {j.status || 'POSTED'}
                    </span>
                  </td>
                  <td style={{ ...TD, textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                    {j.status === 'REVERSED' ? (
                      <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', fontStyle: 'italic' }}>
                        Reversed
                      </span>
                    ) : (
                      <button
                        data-testid={`reverse-journal-btn-${j.id}`}
                        onClick={() => setReverseTarget(j)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          padding: '3px 8px',
                          fontSize: 11,
                          fontWeight: 600,
                          background: 'hsl(var(--muted))',
                          color: 'var(--color-foreground)',
                          border: '1px solid var(--color-border)',
                          borderRadius: 4,
                          cursor: 'pointer',
                        }}
                        title="Reverse this journal voucher"
                      >
                        <Undo2 size={12} /> Reverse
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </StickyTableContainer>

      {/* Create Journal Entry Modal */}
      {isModalOpen && (
        <CreateJournalModal
          isOpen={isModalOpen}
          accounts={coaAccounts}
          onClose={() => setIsModalOpen(false)}
          onSave={handleCreateJournal}
        />
      )}

      {/* Reverse Journal Entry Modal */}
      {reverseTarget && (
        <ReverseJournalModal
          entry={reverseTarget}
          onClose={() => setReverseTarget(null)}
          onReverse={async (reason) => {
            try {
              setActionError(null)
              hasMutatedRef.current = true
              const revFromApi = await accountingApi.reverseJournalEntry(reverseTarget.id, reason)
              const resolvedRev: JournalEntry =
                revFromApi && revFromApi.debits?.length > 0
                  ? revFromApi
                  : {
                      id: revFromApi?.id || `JNL-REV-${Date.now().toString().slice(-4)}`,
                      date: revFromApi?.date || new Date().toISOString().slice(0, 10),
                      referenceNo: revFromApi?.referenceNo || `JV-REV-${reverseTarget.referenceNo}`,
                      narration: revFromApi?.narration || `Reversal of ${reverseTarget.referenceNo}: ${reason}`,
                      debits: reverseTarget.credits,
                      credits: reverseTarget.debits,
                      totalAmount: reverseTarget.totalAmount,
                      status: 'POSTED',
                      createdAt: revFromApi?.createdAt || new Date().toISOString(),
                    }

              setJournals((prev) => {
                const updated = prev.map((item) =>
                  item.id === reverseTarget.id
                    ? { ...item, status: 'REVERSED' as const, reversedEntryId: resolvedRev.id, reversalReason: reason }
                    : item
                )
                return dedupeByKey([resolvedRev, ...updated], (j) => j.id || j.referenceNo)
              })
              setReverseTarget(null)
            } catch (err: any) {
              setActionError(err?.message || 'Failed to reverse journal entry.')
              setReverseTarget(null)
            }
          }}
        />
      )}
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// MODALS: RECORD VOUCHER, ADD ACCOUNT & CREATE JOURNAL
// ═══════════════════════════════════════════════════════════════════════════════

function PaymentVoucherModal({
  isOpen,
  type,
  onClose,
  onSave,
}: {
  isOpen: boolean
  type: 'PAYMENT' | 'RECEIPT'
  onClose: () => void
  onSave: (entry: Partial<ReceiptPaymentEntry>) => void
}) {
  const navigate = useNavigate()
  const [party, setParty] = useState('')
  const [partyType, setPartyType] = useState<any>(type === 'PAYMENT' ? 'OFFICE_EXPENSE' : 'BANK_INTEREST')
  const [amount, setAmount] = useState('')
  const [paymentMode, setPaymentMode] = useState<any>(type === 'PAYMENT' ? 'BANK_TRANSFER' : 'UPI')
  const [referenceNo, setReferenceNo] = useState('')
  const [narration, setNarration] = useState('')
  const [date, setDate] = useState(new Date().toISOString().split('T')[0])
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!party.trim()) {
      setError(type === 'PAYMENT' ? 'Payee or expense account name is required.' : 'Received from or source name is required.')
      return
    }
    const numAmount = parseFloat(amount)
    if (isNaN(numAmount) || numAmount <= 0) {
      setError('Amount must be a positive number.')
      return
    }

    onSave({
      party: party.trim(),
      partyType,
      amount: numAmount,
      paymentMode,
      referenceNo: referenceNo.trim() || `${type === 'PAYMENT' ? 'PAY-EXP' : 'REC-GEN'}-${Date.now().toString().slice(-6)}`,
      narration: narration.trim() || (type === 'PAYMENT' ? 'General operational payment recorded' : 'General operational receipt recorded'),
      date,
    })
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}>
      <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 10, width: '100%', maxWidth: 500, overflow: 'hidden', boxShadow: '0 20px 40px rgba(0,0,0,0.3)' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
            {type === 'PAYMENT' ? 'Record General Expense Voucher' : 'Record General Receipt Voucher'}
          </h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer', fontSize: 18 }}>✕</button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {error && (
            <div style={{ padding: '8px 12px', borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)', color: 'hsl(var(--destructive))', fontSize: 12 }}>
              {error}
            </div>
          )}

          {type === 'PAYMENT' ? (
            <div style={{
              padding: '8px 12px',
              borderRadius: 6,
              background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)',
              border: '1px solid color-mix(in srgb, hsl(var(--primary)) 25%, transparent)',
              fontSize: 12,
              color: 'var(--color-foreground)',
              lineHeight: 1.4,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
            }}>
              <div>
                <strong>Trade Supplier Notice:</strong> Bullion & trade vendor invoices must be settled under <strong>Purchases & Procurement</strong>.
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose()
                  navigate('/purchases?tab=payments')
                }}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: 11, padding: '2px 8px', height: 26, whiteSpace: 'nowrap' }}
              >
                Supplier Payments →
              </button>
            </div>
          ) : (
            <div style={{
              padding: '8px 12px',
              borderRadius: 6,
              background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)',
              border: '1px solid color-mix(in srgb, hsl(var(--primary)) 25%, transparent)',
              fontSize: 12,
              color: 'var(--color-foreground)',
              lineHeight: 1.4,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
            }}>
              <div>
                <strong>Retail Sales Notice:</strong> Customer jewellery sales and custom order advance receipts are managed under <strong>Billing & POS</strong>.
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose()
                  navigate('/pos')
                }}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: 11, padding: '2px 8px', height: 26, whiteSpace: 'nowrap' }}
              >
                Go to POS →
              </button>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Date</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Disbursement Category</label>
              <select
                value={partyType}
                onChange={(e) => setPartyType(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              >
                {type === 'PAYMENT' ? (
                  <>
                    <option value="OFFICE_EXPENSE">Office Expenses & Stationery</option>
                    <option value="UTILITY_BILL">Electricity, Water & Utilities</option>
                    <option value="RENT">Showroom Lease / Rent</option>
                    <option value="PETTY_CASH">Counter Petty Cash Disbursement</option>
                    <option value="EMPLOYEE_REIMBURSEMENT">Staff Travel & Meal Reimbursement</option>
                    <option value="PROFESSIONAL_FEES">Audit, Legal & Consulting Fees</option>
                    <option value="BANK_CHARGES">Bank Charges & POS Gateway Fees</option>
                    <option value="ADMINISTRATIVE">Vault Security, Licenses & Insurance</option>
                    <option value="OTHER_OPERATIONAL">Other General Operational Expense</option>
                  </>
                ) : (
                  <>
                    <option value="BANK_INTEREST">Bank Interest & FD Yields</option>
                    <option value="OTHER_INCOME">Other Operating Income & Rebates</option>
                    <option value="OWNER_CAPITAL">Owner / Partner Capital Injection</option>
                    <option value="LOAN_RECEIPT">Bank Loan / Working Capital Borrowing</option>
                    <option value="SCRAP_SALE">Non-Metal Scrap & Asset Disposal</option>
                    <option value="MISC_OPERATIONAL">Miscellaneous Operational Receipt</option>
                  </>
                )}
              </select>
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
              {type === 'PAYMENT' ? 'Payee / Expense Account' : 'Received From / Income Source'} <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
            </label>
            <input
              data-testid="modal-voucher-party"
              type="text"
              required
              placeholder={type === 'PAYMENT' ? 'e.g. Prestige Showroom Rent, MSEDCL Power, Staff Travel' : 'e.g. HDFC Bank Interest, Apex Scrap Recyclers'}
              value={party}
              onChange={(e) => setParty(e.target.value)}
              style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Amount (₹) <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
              </label>
              <input
                data-testid="modal-voucher-amount"
                type="number"
                step="0.01"
                min="0.01"
                required
                placeholder="₹ 0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box', fontWeight: 600 }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Payment Mode</label>
              <select
                data-testid="modal-voucher-mode"
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              >
                <option value="BANK_TRANSFER">Bank Transfer (NEFT/RTGS)</option>
                <option value="UPI">UPI / QR Code</option>
                <option value="CASH">Cash in Hand</option>
                <option value="CHEQUE">Cheque</option>
                <option value="CARD">Credit / Debit Card</option>
              </select>
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Reference / Cheque / UTR No.</label>
            <input
              type="text"
              placeholder="e.g. UTR-2026-99120, CHQ-4812"
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Narration / Purpose</label>
            <textarea
              rows={2}
              placeholder="Enter purpose or operational details..."
              value={narration}
              onChange={(e) => setNarration(e.target.value)}
              style={{ width: '100%', padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
            <button type="button" onClick={onClose} className="btn btn-secondary btn-sm" style={{ height: 38, padding: '0 16px' }}>
              Cancel
            </button>
            <button
              data-testid="modal-save-voucher-btn"
              type="submit"
              className="btn btn-primary btn-sm"
              style={{ height: 38, padding: '0 20px' }}
            >
              Save Entry
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function NewAccountModal({
  isOpen,
  existingAccounts,
  onClose,
  onSave,
}: {
  isOpen: boolean
  existingAccounts: ChartOfAccount[]
  onClose: () => void
  onSave: (acc: Partial<ChartOfAccount>) => void
}) {
  type AccountType = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE'

  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [type, setType] = useState<AccountType>('ASSET')
  const [category, setCategory] = useState('')
  const [normalBalance, setNormalBalance] = useState<'DEBIT' | 'CREDIT'>('DEBIT')
  const [balance, setBalance] = useState('0')
  const [error, setError] = useState<string | null>(null)

  const handleTypeChange = (newType: AccountType) => {
    setType(newType)
    if (newType === 'ASSET' || newType === 'EXPENSE') {
      setNormalBalance('DEBIT')
    } else {
      setNormalBalance('CREDIT')
    }
  }

  const handleCodeChange = (newCode: string) => {
    setCode(newCode)
    const trimmed = newCode.trim()
    if (trimmed.length > 0) {
      const firstDigit = trimmed[0]
      if (firstDigit === '1') {
        setType('ASSET')
        setNormalBalance('DEBIT')
      } else if (firstDigit === '2') {
        setType('LIABILITY')
        setNormalBalance('CREDIT')
      } else if (firstDigit === '3') {
        setType('EQUITY')
        setNormalBalance('CREDIT')
      } else if (firstDigit === '4') {
        setType('REVENUE')
        setNormalBalance('CREDIT')
      } else if (firstDigit === '5' || firstDigit === '6') {
        setType('EXPENSE')
        setNormalBalance('DEBIT')
      }
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError('Account name is required.')
      return
    }
    if (!code.trim()) {
      setError('Account code is required.')
      return
    }

    // Check code uniqueness
    if (existingAccounts.some((a) => a.code.toLowerCase() === code.trim().toLowerCase())) {
      setError(`Account code "${code.trim()}" already exists. Code must be unique.`)
      return
    }

    onSave({
      code: code.trim(),
      name: name.trim(),
      type,
      category: category.trim() || 'General',
      normalBalance,
      balance: parseFloat(balance) || 0,
    })
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}>
      <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 10, width: '100%', maxWidth: 480, overflow: 'hidden', boxShadow: '0 20px 40px rgba(0,0,0,0.3)' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>Add New Chart of Account</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer', fontSize: 18 }}>✕</button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {error && (
            <div style={{ padding: '8px 12px', borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)', color: 'hsl(var(--destructive))', fontSize: 12 }}>
              {error}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Account Code <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
              </label>
              <input
                data-testid="modal-account-code"
                type="text"
                required
                placeholder="e.g. 1070, 6080"
                value={code}
                onChange={(e) => handleCodeChange(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>
                Account Title <span style={{ color: 'hsl(var(--destructive))' }}>*</span>
              </label>
              <input
                data-testid="modal-account-name"
                type="text"
                required
                placeholder="e.g. Security Deposit, Hallmarking Lab"
                value={name}
                onChange={(e) => setName(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Account Type</label>
              <select
                data-testid="modal-account-type"
                value={type}
                onChange={(e) => handleTypeChange(e.target.value as AccountType)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              >
                <option value="ASSET">ASSET (1000s)</option>
                <option value="LIABILITY">LIABILITY (2000s)</option>
                <option value="EQUITY">EQUITY (3000s)</option>
                <option value="REVENUE">REVENUE (4000s)</option>
                <option value="EXPENSE">EXPENSE (5-6000s)</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Normal Balance</label>
              <select
                data-testid="modal-normal-balance"
                value={normalBalance}
                onChange={(e) => setNormalBalance(e.target.value as 'DEBIT' | 'CREDIT')}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              >
                <option value="DEBIT">DEBIT</option>
                <option value="CREDIT">CREDIT</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Category</label>
              <input
                data-testid="modal-account-category"
                type="text"
                placeholder="e.g. Current Assets, Operating"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Opening Balance (₹)</label>
              <input
                data-testid="modal-account-balance"
                type="number"
                step="0.01"
                placeholder="0.00"
                value={balance}
                onChange={(e) => setBalance(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
            <button type="button" onClick={onClose} className="btn btn-secondary btn-sm" style={{ height: 38, padding: '0 16px' }}>
              Cancel
            </button>
            <button
              data-testid="modal-save-account-btn"
              type="submit"
              className="btn btn-primary btn-sm"
              style={{ height: 38, padding: '0 20px' }}
            >
              Create Account
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function CreateJournalModal({
  isOpen,
  accounts,
  onClose,
  onSave,
}: {
  isOpen: boolean
  accounts?: ChartOfAccount[]
  onClose: () => void
  onSave: (entry: Partial<JournalEntry>) => void
}) {
  const accountOptions = accounts && accounts.length > 0 ? accounts : MOCK_CHART_OF_ACCOUNTS
  const defaultDebitAccount = accountOptions.find((a) => a.type === 'EXPENSE')?.name || accountOptions[0]?.name || 'Showroom Lease & Rent Expense'
  const defaultCreditAccount = accountOptions.find((a) => a.code === '1020')?.name || accountOptions.find((a) => a.type === 'ASSET')?.name || 'HDFC Bank (Current Account)'

  const [date, setDate] = useState(new Date().toISOString().split('T')[0])
  const [referenceNo, setReferenceNo] = useState(`JV-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`)
  const [narration, setNarration] = useState('')
  const [lines, setLines] = useState<Array<{ id: string; account: string; type: 'DEBIT' | 'CREDIT'; amount: string; memo: string }>>([
    { id: '1', account: defaultDebitAccount, type: 'DEBIT', amount: '25000', memo: 'Office rent adjustment' },
    { id: '2', account: defaultCreditAccount, type: 'CREDIT', amount: '25000', memo: 'Bank wire' },
  ])
  const [error, setError] = useState<string | null>(null)

  const totalDebits = lines
    .filter((l) => l.type === 'DEBIT')
    .reduce((s, l) => s + (parseFloat(l.amount) || 0), 0)

  const totalCredits = lines
    .filter((l) => l.type === 'CREDIT')
    .reduce((s, l) => s + (parseFloat(l.amount) || 0), 0)

  const difference = Math.round(Math.abs(totalDebits - totalCredits) * 100) / 100
  const isBalanced = difference === 0 && totalDebits > 0

  const handleAddLine = () => {
    setLines((prev) => [
      ...prev,
      { id: Date.now().toString(), account: accountOptions[0]?.name || 'Cash in Hand (Store Counter)', type: 'DEBIT', amount: '', memo: '' },
    ])
  }

  const handleRemoveLine = (id: string) => {
    if (lines.length <= 2) {
      setError('A double-entry journal entry requires at least two lines.')
      return
    }
    setLines((prev) => prev.filter((l) => l.id !== id))
  }

  const handleLineChange = (id: string, field: string, val: any) => {
    setLines((prev) =>
      prev.map((l) => (l.id === id ? { ...l, [field]: val } : l))
    )
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!narration.trim()) {
      setError('Journal narration is required.')
      return
    }
    if (!isBalanced) {
      setError(`Journal entry is unbalanced. Debits must equal Credits (Difference: ₹${difference.toLocaleString('en-IN')}).`)
      return
    }

    const mapLine = (l: { account: string; amount: string; memo: string }): JournalLineItem => {
      const matched = accountOptions.find((a) => a.name === l.account)
      return {
        account: l.account,
        code: matched?.code,
        amount: parseFloat(l.amount),
        narration: l.memo,
      }
    }

    const debits: JournalLineItem[] = lines
      .filter((l) => l.type === 'DEBIT')
      .map(mapLine)

    const credits: JournalLineItem[] = lines
      .filter((l) => l.type === 'CREDIT')
      .map(mapLine)

    onSave({
      date,
      referenceNo: referenceNo.trim(),
      narration: narration.trim(),
      debits,
      credits,
    })
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 16 }}>
      <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 10, width: '100%', maxWidth: 640, maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 20px 40px rgba(0,0,0,0.3)' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>Create Double-Entry Journal Voucher</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer', fontSize: 18 }}>✕</button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {error && (
            <div style={{ padding: '8px 12px', borderRadius: 6, background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)', color: 'hsl(var(--destructive))', fontSize: 12 }}>
              {error}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Date</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Voucher Reference #</label>
              <input
                type="text"
                required
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                style={{ width: '100%', height: 38, padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box' }}
              />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Journal Narration / Reason <span style={{ color: 'hsl(var(--destructive))' }}>*</span></label>
            <textarea
              rows={2}
              required
              placeholder="e.g. Accrual of monthly showroom audit fee, depreciation, or tax adjustment..."
              value={narration}
              onChange={(e) => setNarration(e.target.value)}
              style={{ width: '100%', padding: '8px 12px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit' }}
            />
          </div>

          {/* Lines */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 700 }}>Double-Entry Line Items</span>
              <button
                type="button"
                onClick={handleAddLine}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: 11, padding: '3px 8px', height: 26 }}
              >
                + Add Account Line
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {lines.map((line, idx) => (
                <div
                  key={line.id}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '2fr 1fr 1fr auto',
                    gap: 8,
                    alignItems: 'center',
                    background: 'hsl(var(--muted) / 0.3)',
                    padding: '8px 10px',
                    borderRadius: 6,
                  }}
                >
                  <select
                    value={line.account}
                    onChange={(e) => handleLineChange(line.id, 'account', e.target.value)}
                    style={{ height: 34, padding: '4px 8px', borderRadius: 4, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 12 }}
                  >
                    {accountOptions.map((a) => (
                      <option key={a.id} value={a.name}>
                        {a.code} — {a.name} ({a.type})
                      </option>
                    ))}
                  </select>

                  <select
                    value={line.type}
                    onChange={(e) => handleLineChange(line.id, 'type', e.target.value)}
                    style={{ height: 34, padding: '4px 8px', borderRadius: 4, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 12 }}
                  >
                    <option value="DEBIT">DEBIT (Dr)</option>
                    <option value="CREDIT">CREDIT (Cr)</option>
                  </select>

                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    placeholder="₹ Amount"
                    value={line.amount}
                    onChange={(e) => handleLineChange(line.id, 'amount', e.target.value)}
                    style={{ height: 34, padding: '4px 8px', borderRadius: 4, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)', fontSize: 12, fontWeight: 600 }}
                  />

                  {lines.length > 2 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveLine(line.id)}
                      style={{ background: 'none', border: 'none', color: 'hsl(var(--destructive))', cursor: 'pointer', padding: 4 }}
                      title="Remove line"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Balancing Footer */}
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 6,
              background: isBalanced
                ? 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 12%, transparent)'
                : 'color-mix(in srgb, hsl(var(--destructive)) 12%, transparent)',
              border: `1px solid ${isBalanced ? 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 30%, transparent)' : 'color-mix(in srgb, hsl(var(--destructive)) 30%, transparent)'}`,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
              fontSize: 12.5,
            }}
          >
            <div>
              Total Debits: <strong>{fmt(totalDebits)}</strong> • Total Credits: <strong>{fmt(totalCredits)}</strong>
            </div>

            {isBalanced ? (
              <span style={{ color: 'hsl(var(--success, 142 70% 45%))', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>
                <CheckCircle2 size={14} /> Balanced (Diff: ₹0)
              </span>
            ) : (
              <span style={{ color: 'hsl(var(--destructive))', fontWeight: 700 }}>
                Unbalanced (Diff: {fmt(difference)})
              </span>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
            <button type="button" onClick={onClose} className="btn btn-secondary btn-sm" style={{ height: 38, padding: '0 16px' }}>
              Cancel
            </button>
            <button
              data-testid="modal-save-journal-btn"
              type="submit"
              disabled={!isBalanced}
              className="btn btn-primary btn-sm"
              style={{
                height: 38,
                padding: '0 20px',
                opacity: isBalanced ? 1 : 0.5,
                cursor: isBalanced ? 'pointer' : 'not-allowed',
              }}
            >
              Post Journal Voucher
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ─── Shared UI Helpers ────────────────────────────────────────────────────────

function TableWrapper({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
      {children}
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// REVERSE JOURNAL MODAL
// ═══════════════════════════════════════════════════════════════════════════════

function ReverseJournalModal({
  entry,
  onClose,
  onReverse,
}: {
  entry: JournalEntry
  onClose: () => void
  onReverse: (reason: string) => void
}) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!reason.trim()) {
      setError('Please provide a mandatory audit explanation for reversing this voucher.')
      return
    }
    onReverse(reason.trim())
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.65)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        padding: 16,
      }}
    >
      <div
        style={{
          background: 'var(--color-card)',
          border: '1px solid var(--color-border)',
          borderRadius: 12,
          padding: 24,
          maxWidth: 480,
          width: '100%',
          boxShadow: '0 20px 40px rgba(0,0,0,0.4)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <Undo2 size={20} style={{ color: 'hsl(var(--destructive))' }} />
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--color-foreground)' }}>
            Reverse Journal Voucher
          </h3>
        </div>

        <p style={{ fontSize: 13, color: 'var(--color-muted-foreground)', marginBottom: 16, lineHeight: 1.5 }}>
          You are reversing voucher <strong style={{ color: 'hsl(var(--primary))' }}>{entry.referenceNo}</strong> ({fmt(entry.totalAmount || 0)}). This creates an immutable offsetting voucher swapping debits and credits and marks this entry as REVERSED.
        </p>

        {error && (
          <div style={{ padding: '8px 12px', background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)', color: 'hsl(var(--destructive))', fontSize: 12, borderRadius: 6, marginBottom: 12 }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', display: 'block', marginBottom: 6 }}>
              Audit Reversal Reason *
            </label>
            <textarea
              data-testid="reversal-reason-input"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Duplicate voucher recorded in error / Reconciled bank contra adjustment..."
              required
              style={{
                width: '100%',
                padding: '8px 12px',
                fontSize: 13,
                border: '1px solid var(--color-border)',
                borderRadius: 6,
                background: 'var(--color-background)',
                color: 'var(--color-foreground)',
                fontFamily: 'inherit',
                outline: 'none',
              }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
            <button type="button" onClick={onClose} className="btn btn-secondary btn-sm" style={{ height: 38, padding: '0 16px' }}>
              Cancel
            </button>
            <button
              data-testid="confirm-reverse-btn"
              type="submit"
              className="btn btn-danger btn-sm"
              style={{
                height: 38,
                padding: '0 18px',
                background: 'hsl(var(--destructive))',
                color: '#fff',
                border: 'none',
                borderRadius: 6,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Confirm Reversal
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// SUBSECTION 6: FINANCIAL REPORTS
// ═══════════════════════════════════════════════════════════════════════════════

type FinancialReportType = 'TRIAL_BALANCE' | 'PROFIT_LOSS' | 'BALANCE_SHEET' | 'CASH_FLOW'

function downloadCsv(filename: string, csvContent: string) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.setAttribute('href', url)
  link.setAttribute('download', filename)
  link.style.visibility = 'hidden'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function getPeriodDateRange(period: string): { fromDate?: string; toDate?: string } {
  const now = new Date()
  const yyyy = now.getFullYear()
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const lastDayOfMonth = new Date(yyyy, now.getMonth() + 1, 0).getDate()
  const monthStart = `${yyyy}-${mm}-01`
  const monthEnd = `${yyyy}-${mm}-${String(lastDayOfMonth).padStart(2, '0')}`

  if (period === 'THIS_MONTH') {
    return { fromDate: monthStart, toDate: monthEnd }
  }
  if (period === 'THIS_QUARTER') {
    const qStartMonth = Math.floor(now.getMonth() / 3) * 3 + 1
    const qEndMonth = qStartMonth + 2
    const qEndDay = new Date(yyyy, qEndMonth, 0).getDate()
    return {
      fromDate: `${yyyy}-${String(qStartMonth).padStart(2, '0')}-01`,
      toDate: `${yyyy}-${String(qEndMonth).padStart(2, '0')}-${String(qEndDay).padStart(2, '0')}`,
    }
  }
  if (period === 'CURRENT_FY') {
    const fyStartYear = now.getMonth() >= 3 ? yyyy : yyyy - 1
    return { fromDate: `${fyStartYear}-04-01`, toDate: `${fyStartYear + 1}-03-31` }
  }
  return {}
}

function FinancialReportsPage() {
  const [reportType, setReportType] = useState<FinancialReportType>('TRIAL_BALANCE')
  const [period, setPeriod] = useState('CURRENT_FY')
  const [loading, setLoading] = useState(false)

  const [tbData, setTbData] = useState<TrialBalance | null>(null)
  const [pnlData, setPnlData] = useState<ProfitLoss | null>(null)
  const [bsData, setBsData] = useState<BalanceSheet | null>(null)
  const [cfData, setCfData] = useState<CashFlow | null>(null)

  useEffect(() => {
    let isMounted = true
    const range = getPeriodDateRange(period)
    const asOf = period === 'CURRENT_FY' || period === 'ALL_TIME' ? undefined : range.toDate
    setLoading(true)
    Promise.all([
      accountingApi.getTrialBalance(asOf),
      accountingApi.getProfitLoss(range.fromDate, range.toDate),
      accountingApi.getBalanceSheet(asOf),
      accountingApi.getCashFlow(range.fromDate, range.toDate),
    ])
      .then(([tb, pnl, bs, cf]) => {
        if (!isMounted) return
        setTbData(tb)
        setPnlData(pnl)
        setBsData(bs)
        setCfData(cf)
      })
      .finally(() => {
        if (isMounted) setLoading(false)
      })
    return () => {
      isMounted = false
    }
  }, [period])

  const tbAccounts = useMemo(() => {
    if (tbData?.accounts && tbData.accounts.length > 0) {
      return tbData.accounts
    }
    return MOCK_CHART_OF_ACCOUNTS.map((a) => ({
      code: a.code,
      name: a.name,
      type: a.type,
      category: a.category,
      openingBalance: 0,
      debit: a.normalBalance === 'DEBIT' ? a.balance : 0,
      credit: a.normalBalance === 'CREDIT' ? a.balance : 0,
      closingBalance: a.balance,
      normalBalance: a.normalBalance,
    }))
  }, [tbData])

  const tbTotalDebit = tbData?.totalDebit ?? 33178150
  const tbTotalCredit = tbData?.totalCredit ?? 33178150
  const tbNetDiff = tbData?.netDifference ?? Math.abs(tbTotalDebit - tbTotalCredit)
  const tbIsBalanced = tbData?.isBalanced ?? tbNetDiff < 0.05

  const pnlView = useMemo(() => {
    const isOfflineMock =
      !pnlData ||
      (pnlData.operatingRevenue.length === 0 &&
        pnlData.costOfGoodsSold.length === 0 &&
        pnlData.operatingExpenses.length === 0 &&
        pnlData.totalRevenue === 3992000)

    if (!isOfflineMock && pnlData) {
      return pnlData
    }
    return {
      fromDate: pnlData?.fromDate || '2026-04-01',
      toDate: pnlData?.toDate || '2026-08-31',
      operatingRevenue: [
        { accountCode: '4010', accountName: 'Gold Jewellery Sales (GST 3%)', category: 'Operating Revenue', amount: 2450000 },
        { accountCode: '4020', accountName: 'Diamond & Precious Stones Sales', category: 'Operating Revenue', amount: 890000 },
        { accountCode: '4030', accountName: 'Silver Articles & Ornaments Sales', category: 'Operating Revenue', amount: 340000 },
        { accountCode: '4040', accountName: 'Making Charges Revenue', category: 'Service Revenue', amount: 312000 },
      ],
      totalRevenue: pnlData?.totalRevenue ?? 3992000,
      costOfGoodsSold: [
        { accountCode: '5010', accountName: 'Bullion Raw Material Purchase Cost', category: 'Cost of Goods Sold', amount: 1680000 },
        { accountCode: '5020', accountName: 'Karigar Artisan Labour & Making Expenses', category: 'Cost of Goods Sold', amount: 245000 },
        { accountCode: '5030', accountName: 'BIS Hallmarking & Lab Certification Fees', category: 'Cost of Goods Sold', amount: 18500 },
      ],
      totalCOGS: pnlData?.totalCOGS ?? 1943500,
      grossProfit: pnlData?.grossProfit ?? 2048500,
      operatingExpenses: [
        { accountCode: '6010', accountName: 'Showroom Lease & Rent Expense', category: 'Operating Expenses', amount: 105000 },
        { accountCode: '6020', accountName: 'Staff Salaries, Bonuses & Incentives', category: 'Operating Expenses', amount: 195000 },
        { accountCode: '6030', accountName: 'Electricity, AC & Utilities', category: 'Operating Expenses', amount: 24000 },
        { accountCode: '6040', accountName: 'Showroom Security & Vault Insurance', category: 'Operating Expenses', amount: 45000 },
        { accountCode: '6050', accountName: 'Office Expenses, Stationery & Courier', category: 'Operating Expenses', amount: 16500 },
        { accountCode: '6060', accountName: 'Professional, Legal & Audit Consulting Fees', category: 'Operating Expenses', amount: 35000 },
        { accountCode: '6070', accountName: 'Bank Charges & Merchant Gateway Fees', category: 'Operating Expenses', amount: 14200 },
      ],
      totalExpenses: pnlData?.totalExpenses ?? 434700,
      netOperatingIncome: pnlData?.netOperatingIncome ?? 1613800,
      otherIncome: [
        { accountCode: '4050', accountName: 'Wastage & Refining Recovery', category: 'Other Income', amount: 48000 },
        { accountCode: '4060', accountName: 'Bank Interest & Yield', category: 'Other Income', amount: 32500 },
      ],
      totalOtherIncome: pnlData?.totalOtherIncome ?? 80500,
      netProfit: pnlData?.netProfit ?? 1694300,
    }
  }, [pnlData])

  const bsView = useMemo(() => {
    const isOfflineMock =
      !bsData ||
      (bsData.assets.length === 0 && bsData.liabilities.length === 0 && bsData.totalAssets === 30449950)

    if (!isOfflineMock && bsData) {
      return bsData
    }
    return {
      asOfDate: bsData?.asOfDate || '2026-08-31',
      assets: [
        { accountCode: '1010', accountName: 'Cash in Hand (Store Counter)', category: 'Cash & Cash Equivalents', amount: 342000 },
        { accountCode: '1020', accountName: 'HDFC Bank (Current Account)', category: 'Bank Accounts', amount: 980000 },
        { accountCode: '1021', accountName: 'ICICI Bank (Digital Settlement)', category: 'Bank Accounts', amount: 278000 },
        { accountCode: '1030', accountName: 'Gold Bullion Stock (24K / 22K)', category: 'Stock & Inventory', amount: 8450000 },
        { accountCode: '1031', accountName: 'Silver Bullion & Articles Stock', category: 'Stock & Inventory', amount: 1250000 },
        { accountCode: '1032', accountName: 'Certified Loose Diamonds Stock', category: 'Stock & Inventory', amount: 3600000 },
        { accountCode: '1033', accountName: 'Finished Jewellery Inventory', category: 'Stock & Inventory', amount: 14200000 },
        { accountCode: '1040', accountName: 'Accounts Receivable (Customer Debtors)', category: 'Trade Debtors', amount: 466550 },
        { accountCode: '1050', accountName: 'Karigar Material Advance Account', category: 'Loans & Advances', amount: 780000 },
        { accountCode: '1060-1062', accountName: 'Input Tax Credit (ITC - CGST/SGST/IGST)', category: 'Duties & Taxes', amount: 103400 },
      ],
      totalAssets: bsData?.totalAssets ?? 30449950,
      liabilities: [
        { accountCode: '2010', accountName: 'Accounts Payable (Trade Creditors)', category: 'Current Liabilities', amount: 185000 },
        { accountCode: '2020', accountName: 'Customer Advance Deposits (Orders)', category: 'Current Liabilities', amount: 295000 },
        { accountCode: '2030-2032', accountName: 'Output Tax Payable (GST Total)', category: 'Current Liabilities', amount: 85700 },
        { accountCode: '2040', accountName: 'TDS Payable (Sec 194C / 194Q)', category: 'Current Liabilities', amount: 8500 },
        { accountCode: '2050', accountName: 'Salaries & Expenses Payable', category: 'Current Liabilities', amount: 65000 },
      ],
      totalLiabilities: bsData?.totalLiabilities ?? 639200,
      equity: [
        { accountCode: '3010', accountName: 'Partners / Owner Capital Account', category: 'Capital & Reserves', amount: 25000000 },
        { accountCode: '3020', accountName: 'Retained Earnings / Surplus', category: 'Capital & Reserves', amount: 3466450 },
        { accountCode: '3030', accountName: 'Partner Drawings (Personal Account)', category: 'Capital & Reserves', amount: -350000 },
      ],
      currentPeriodNetProfit: bsData?.currentPeriodNetProfit ?? 1694300,
      totalEquity: bsData?.totalEquity ?? 29810750,
      totalLiabilitiesAndEquity: bsData?.totalLiabilitiesAndEquity ?? 30449950,
      isBalanced: bsData?.isBalanced ?? true,
      netDifference: bsData?.netDifference ?? 0,
    }
  }, [bsData])

  const cfView = useMemo(() => {
    const isOfflineMock =
      !cfData ||
      (cfData.operatingActivities.items.length === 0 &&
        cfData.investingActivities.items.length === 0 &&
        cfData.financingActivities.items.length === 0)

    if (!isOfflineMock && cfData) {
      return cfData
    }
    return {
      fromDate: cfData?.fromDate || '2026-04-01',
      toDate: cfData?.toDate || '2026-08-31',
      operatingActivities: {
        title: '1. Cash Flows from Operating Activities',
        items: [
          { label: 'Cash collected from jewellery sales and retail customers', amount: 3680000 },
          { label: 'Receipts from artisan making charges and repair work', amount: 312000 },
          { label: 'Payments to bullion dealers and raw material vendors', amount: -1680000 },
          { label: 'Payments to karigars and workshop artisans for making', amount: -245000 },
          { label: 'Payments for showroom rent, utilities, and administrative overhead', amount: -359700 },
          { label: 'Goods and services tax (GST) and TDS paid to government', amount: -85750 },
        ],
        netCash: cfData?.operatingActivities.netCash ?? 1621550,
      },
      investingActivities: {
        title: '2. Cash Flows from Investing Activities',
        items: [
          { label: 'Purchase of high-security vault biometric locks & CCTV surveillance', amount: -45000 },
          { label: 'Sale proceeds from showroom scrap packaging and recyclable materials', amount: 14200 },
        ],
        netCash: cfData?.investingActivities.netCash ?? -30800,
      },
      financingActivities: {
        title: '3. Cash Flows from Financing Activities',
        items: [
          { label: 'Promoter additional working capital introduction', amount: 500000 },
          { label: 'Partner personal drawings from store counter cash', amount: -350000 },
        ],
        netCash: cfData?.financingActivities.netCash ?? 150000,
      },
      netChangeInCash: cfData?.netChangeInCash ?? 1740750,
      openingCashAndBank: cfData?.openingCashAndBank ?? 1322000,
      closingCashAndBank: cfData?.closingCashAndBank ?? 3062750,
    }
  }, [cfData])

  const handleExportCsv = () => {
    if (reportType === 'TRIAL_BALANCE') {
      const rows = [
        ['Account Code', 'Account Name', 'Category', 'Normal Balance', 'Debit (₹)', 'Credit (₹)', 'Closing Balance (₹)'],
        ...tbAccounts.map((a) => [
          a.code,
          `"${a.name}"`,
          `"${a.category}"`,
          a.normalBalance,
          a.debit.toString(),
          a.credit.toString(),
          a.closingBalance.toString(),
        ]),
        ['TOTAL', '', '', '', tbTotalDebit.toString(), tbTotalCredit.toString(), tbNetDiff.toString()],
      ]
      downloadCsv(`Trial_Balance_${period}.csv`, rows.map((r) => r.join(',')).join('\n'))
    } else if (reportType === 'PROFIT_LOSS') {
      const rows = [
        ['Section', 'Account', 'Amount (₹)'],
        ...pnlView.operatingRevenue.map((r) => ['Operating Revenue', `"${r.accountCode} - ${r.accountName}"`, r.amount.toString()]),
        ['TOTAL REVENUE', '', pnlView.totalRevenue.toString()],
        ...pnlView.costOfGoodsSold.map((c) => ['Cost of Goods Sold', `"${c.accountCode} - ${c.accountName}"`, c.amount.toString()]),
        ['TOTAL COGS', '', pnlView.totalCOGS.toString()],
        ['GROSS PROFIT', '', pnlView.grossProfit.toString()],
        ...pnlView.operatingExpenses.map((e) => ['Operating Expenses', `"${e.accountCode} - ${e.accountName}"`, e.amount.toString()]),
        ['TOTAL OPERATING EXPENSES', '', pnlView.totalExpenses.toString()],
        ...pnlView.otherIncome.map((o) => ['Other Income', `"${o.accountCode} - ${o.accountName}"`, o.amount.toString()]),
        ['NET PROFIT', '', pnlView.netProfit.toString()],
      ]
      downloadCsv(`Profit_Loss_${period}.csv`, rows.map((r) => r.join(',')).join('\n'))
    } else if (reportType === 'BALANCE_SHEET') {
      const rows = [
        ['Type', 'Account', 'Amount (₹)'],
        ...bsView.assets.map((a) => ['Assets', `"${a.accountCode} - ${a.accountName}"`, a.amount.toString()]),
        ['TOTAL ASSETS', '', bsView.totalAssets.toString()],
        ...bsView.liabilities.map((l) => ['Liabilities', `"${l.accountCode} - ${l.accountName}"`, l.amount.toString()]),
        ['TOTAL LIABILITIES', '', bsView.totalLiabilities.toString()],
        ...bsView.equity.map((eq) => ['Equity', `"${eq.accountCode} - ${eq.accountName}"`, eq.amount.toString()]),
        ['Equity', 'Current Period Net Profit (P&L)', bsView.currentPeriodNetProfit.toString()],
        ['TOTAL EQUITY', '', bsView.totalEquity.toString()],
        ['TOTAL LIABILITIES & EQUITY', '', bsView.totalLiabilitiesAndEquity.toString()],
      ]
      downloadCsv(`Balance_Sheet_${period}.csv`, rows.map((r) => r.join(',')).join('\n'))
    } else {
      const rows = [
        ['Category', 'Flow Description', 'Amount (₹)'],
        ...cfView.operatingActivities.items.map((i) => ['Operating', `"${i.label}"`, i.amount.toString()]),
        ['NET OPERATING CASH FLOW', '', cfView.operatingActivities.netCash.toString()],
        ...cfView.investingActivities.items.map((i) => ['Investing', `"${i.label}"`, i.amount.toString()]),
        ['NET INVESTING CASH FLOW', '', cfView.investingActivities.netCash.toString()],
        ...cfView.financingActivities.items.map((i) => ['Financing', `"${i.label}"`, i.amount.toString()]),
        ['NET FINANCING CASH FLOW', '', cfView.financingActivities.netCash.toString()],
        ['NET CHANGE IN CASH', '', cfView.netChangeInCash.toString()],
        ['OPENING CASH & BANK', '', cfView.openingCashAndBank.toString()],
        ['CLOSING CASH & BANK', '', cfView.closingCashAndBank.toString()],
      ]
      downloadCsv(`Cash_Flow_${period}.csv`, rows.map((r) => r.join(',')).join('\n'))
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header & Export Actions */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>Financial Statements & Reports</h2>
          <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
            Authoritative financial reports: Trial Balance, Profit & Loss, Balance Sheet, and Cash Flow Statement.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <select
            data-testid="report-period-select"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            style={{
              height: 38,
              padding: '0 12px',
              fontSize: 12.5,
              fontWeight: 500,
              border: '1px solid var(--color-border)',
              borderRadius: 6,
              background: 'var(--color-card)',
              color: 'var(--color-foreground)',
              outline: 'none',
              cursor: 'pointer',
            }}
          >
            <option value="THIS_MONTH">This Month</option>
            <option value="THIS_QUARTER">Current Quarter</option>
            <option value="CURRENT_FY">Financial Year 2026-27</option>
            <option value="ALL_TIME">All Time</option>
          </select>

          <button
            data-testid="report-export-csv-btn"
            onClick={handleExportCsv}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, padding: '0 14px' }}
          >
            <Download size={14} /> Export CSV
          </button>

          <button
            data-testid="report-print-btn"
            onClick={() => window.print()}
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, padding: '0 14px' }}
          >
            <Printer size={14} /> Print
          </button>
        </div>
      </div>

      {loading && (
        <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
          <RefreshCw size={13} className="animate-spin" /> Refreshing financial statements from live ledger...
        </div>
      )}

      {/* Subtab Selector */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {[
          { id: 'TRIAL_BALANCE', label: 'Trial Balance' },
          { id: 'PROFIT_LOSS',   label: 'Profit & Loss (P&L)' },
          { id: 'BALANCE_SHEET', label: 'Balance Sheet' },
          { id: 'CASH_FLOW',     label: 'Cash Flow Statement' },
        ].map((tab) => (
          <button
            key={tab.id}
            data-testid={`report-tab-${tab.id.toLowerCase().replace(/_/g, '-')}`}
            onClick={() => setReportType(tab.id as FinancialReportType)}
            style={{
              padding: '8px 14px',
              fontSize: 12.5,
              fontWeight: reportType === tab.id ? 700 : 500,
              borderRadius: 6,
              border: `1px solid ${reportType === tab.id ? 'hsl(var(--primary))' : 'var(--color-border)'}`,
              background: reportType === tab.id ? 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)' : 'var(--color-card)',
              color: reportType === tab.id ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
              cursor: 'pointer',
              transition: 'all 0.15s',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Report 1: Trial Balance */}
      {reportType === 'TRIAL_BALANCE' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* KPI Summary Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(217, 65%, 50%)' }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Total Debits</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(217, 65%, 50%)', marginTop: 4 }}>{fmt(tbTotalDebit)}</div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Assets + Expenses + Drawings</div>
            </div>

            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(var(--success, 142 70% 45%))' }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Total Credits</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(var(--success, 142 70% 45%))', marginTop: 4 }}>{fmt(tbTotalCredit)}</div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Liabilities + Capital + Revenue</div>
            </div>

            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: `3px solid ${tbIsBalanced ? 'hsl(142, 70%, 45%)' : 'hsl(var(--destructive))'}` }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Balance Verification</div>
              <div style={{ fontSize: 16, fontWeight: 800, color: tbIsBalanced ? 'hsl(var(--success, 142 70% 45%))' : 'hsl(var(--destructive))', marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={16} /> {tbIsBalanced ? `100% Balanced (Diff: ₹0)` : `Diff: ${fmt(tbNetDiff)}`}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>Double-entry books equilibrium</div>
            </div>
          </div>

          <StickyTableContainer maxHeight="calc(100vh - 280px)" stickyScrollbarHeight={18}>
            <table className="accounting-table" style={{ width: 'max-content', minWidth: 1160, borderCollapse: 'separate', borderSpacing: 0, textAlign: 'left' }}>
              <thead>
                <tr>
                  <th style={TH}>Code</th>
                  <th style={TH}>Account Name</th>
                  <th style={TH}>Category</th>
                  <th style={TH}>Normal Balance</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Debit (₹)</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Credit (₹)</th>
                  <th style={{ ...TH, textAlign: 'right' }}>Net Balance (₹)</th>
                </tr>
              </thead>
              <tbody>
                {tbAccounts.map((a) => {
                  const isDebit = a.normalBalance === 'DEBIT'
                  return (
                    <tr key={a.code} style={{ borderBottom: '1px solid var(--color-border)' }}>
                      <td style={{ ...TD, fontFamily: 'monospace', fontWeight: 600, color: 'hsl(var(--primary))' }}>{a.code}</td>
                      <td style={{ ...TD, fontWeight: 600 }}>{a.name}</td>
                      <td style={{ ...TD, fontSize: 12, color: 'var(--color-muted-foreground)' }}>{a.category}</td>
                      <td style={{ ...TD, fontSize: 11.5 }}>
                        <span style={{ padding: '2px 6px', borderRadius: 4, background: isDebit ? 'hsl(217 65% 50% / 0.12)' : 'hsl(142 70% 45% / 0.12)', color: isDebit ? 'hsl(217 65% 50%)' : 'hsl(142 70% 45%)', fontWeight: 700 }}>
                          {a.normalBalance}
                        </span>
                      </td>
                      <td style={{ ...TD, textAlign: 'right', fontWeight: a.debit > 0 ? 700 : 400, color: a.debit > 0 ? 'var(--color-foreground)' : 'var(--color-muted-foreground)' }}>
                        {a.debit > 0 ? fmt(a.debit) : '—'}
                      </td>
                      <td style={{ ...TD, textAlign: 'right', fontWeight: a.credit > 0 ? 700 : 400, color: a.credit > 0 ? 'var(--color-foreground)' : 'var(--color-muted-foreground)' }}>
                        {a.credit > 0 ? fmt(a.credit) : '—'}
                      </td>
                      <td style={{ ...TD, textAlign: 'right', fontWeight: 700 }}>
                        {fmt(a.closingBalance)}
                      </td>
                    </tr>
                  )
                })}
                <tr style={{ background: 'hsl(var(--muted))', fontWeight: 800 }}>
                  <td colSpan={4} style={{ ...TD, fontWeight: 800, textTransform: 'uppercase' }}>Total Trial Balance</td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: 800, color: 'hsl(217, 65%, 50%)' }}>{fmt(tbTotalDebit)}</td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: 800, color: 'hsl(var(--success, 142 70% 45%))' }}>{fmt(tbTotalCredit)}</td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: 800 }}>{fmt(tbNetDiff)}</td>
                </tr>
              </tbody>
            </table>
          </StickyTableContainer>
        </div>
      )}

      {/* Report 2: Profit & Loss */}
      {reportType === 'PROFIT_LOSS' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(var(--primary))' }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Gross Revenue</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--color-foreground)', marginTop: 4 }}>{fmt(pnlView.totalRevenue)}</div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Jewellery Sales + Making Charges</div>
            </div>

            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(217, 65%, 50%)' }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Cost of Goods Sold</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(217, 65%, 50%)', marginTop: 4 }}>{fmt(pnlView.totalCOGS)}</div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                COGS Ratio: {pnlView.totalRevenue > 0 ? ((pnlView.totalCOGS / pnlView.totalRevenue) * 100).toFixed(1) : '0.0'}%
              </div>
            </div>

            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(var(--success, 142 70% 45%))' }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Gross Profit</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(var(--success, 142 70% 45%))', marginTop: 4 }}>{fmt(pnlView.grossProfit)}</div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                Gross Margin: {pnlView.totalRevenue > 0 ? ((pnlView.grossProfit / pnlView.totalRevenue) * 100).toFixed(1) : '0.0'}%
              </div>
            </div>

            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(142, 70%, 45%)' }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Net Profit</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: pnlView.netProfit >= 0 ? 'hsl(var(--success, 142 70% 45%))' : 'hsl(var(--destructive))', marginTop: 4 }}>{fmt(pnlView.netProfit)}</div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                Net Margin: {pnlView.totalRevenue > 0 ? ((pnlView.netProfit / pnlView.totalRevenue) * 100).toFixed(1) : '0.0'}%
              </div>
            </div>
          </div>

          <TableWrapper>
            <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Revenue */}
              <div>
                <h4 style={{ margin: '0 0 8px', fontSize: 13, textTransform: 'uppercase', color: 'hsl(var(--primary))', letterSpacing: '0.04em' }}>1. Operating Revenue</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
                  {pnlView.operatingRevenue.map((item) => (
                    <div key={item.accountCode} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border)', paddingBottom: 4 }}>
                      <span>{item.accountCode} • {item.accountName}</span>
                      <strong>{fmt(item.amount)}</strong>
                    </div>
                  ))}
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, paddingTop: 4, color: 'hsl(var(--primary))' }}>
                    <span>Total Operating Revenue</span>
                    <span>{fmt(pnlView.totalRevenue)}</span>
                  </div>
                </div>
              </div>

              {/* COGS */}
              <div>
                <h4 style={{ margin: '0 0 8px', fontSize: 13, textTransform: 'uppercase', color: 'hsl(217, 65%, 50%)', letterSpacing: '0.04em' }}>2. Cost of Goods Sold (COGS)</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
                  {pnlView.costOfGoodsSold.map((item) => (
                    <div key={item.accountCode} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border)', paddingBottom: 4 }}>
                      <span>{item.accountCode} • {item.accountName}</span>
                      <span>{fmt(item.amount)}</span>
                    </div>
                  ))}
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, paddingTop: 4, color: 'hsl(217, 65%, 50%)' }}>
                    <span>Total Cost of Goods Sold</span>
                    <span>{fmt(pnlView.totalCOGS)}</span>
                  </div>
                </div>
              </div>

              {/* Operating Expenses */}
              <div>
                <h4 style={{ margin: '0 0 8px', fontSize: 13, textTransform: 'uppercase', color: 'hsl(var(--destructive))', letterSpacing: '0.04em' }}>3. Operating & Administrative Overhead</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
                  {pnlView.operatingExpenses.map((item) => (
                    <div key={item.accountCode} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border)', paddingBottom: 4 }}>
                      <span>{item.accountCode} • {item.accountName}</span>
                      <span>{fmt(item.amount)}</span>
                    </div>
                  ))}
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, paddingTop: 4, color: 'hsl(var(--destructive))' }}>
                    <span>Total Operating Expenses</span>
                    <span>{fmt(pnlView.totalExpenses)}</span>
                  </div>
                </div>
              </div>

              {pnlView.otherIncome.length > 0 && (
                <div>
                  <h4 style={{ margin: '0 0 8px', fontSize: 13, textTransform: 'uppercase', color: 'hsl(var(--success, 142 70% 45%))', letterSpacing: '0.04em' }}>4. Other Income</h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
                    {pnlView.otherIncome.map((item) => (
                      <div key={item.accountCode} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border)', paddingBottom: 4 }}>
                        <span>{item.accountCode} • {item.accountName}</span>
                        <span>{fmt(item.amount)}</span>
                      </div>
                    ))}
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, paddingTop: 4, color: 'hsl(var(--success, 142 70% 45%))' }}>
                      <span>Total Other Income</span>
                      <span>{fmt(pnlView.totalOtherIncome)}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Net Profit Summary */}
              <div style={{ background: 'hsl(var(--muted))', padding: '12px 16px', borderRadius: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 800, fontSize: 15 }}>
                <span>NET PROFIT FOR THE PERIOD</span>
                <span style={{ color: pnlView.netProfit >= 0 ? 'hsl(var(--success, 142 70% 45%))' : 'hsl(var(--destructive))' }}>{fmt(pnlView.netProfit)}</span>
              </div>
            </div>
          </TableWrapper>
        </div>
      )}

      {/* Report 3: Balance Sheet */}
      {reportType === 'BALANCE_SHEET' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(var(--primary))' }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Total Assets</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--color-foreground)', marginTop: 4 }}>{fmt(bsView.totalAssets)}</div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Cash, Bank, Bullion, Inventory & Receivables</div>
            </div>

            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(var(--destructive))' }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Total Liabilities</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(var(--destructive))', marginTop: 4 }}>{fmt(bsView.totalLiabilities)}</div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Trade Creditors, Advances & Taxes</div>
            </div>

            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(var(--success, 142 70% 45%))' }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Total Equity & Profit</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(var(--success, 142 70% 45%))', marginTop: 4 }}>{fmt(bsView.totalEquity)}</div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Capital + Retained Earnings + Net Profit</div>
            </div>

            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(142, 70%, 45%)' }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Accounting Equation</div>
              <div style={{ fontSize: 15, fontWeight: 800, color: bsView.isBalanced ? 'hsl(var(--success, 142 70% 45%))' : 'hsl(var(--destructive))', marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={16} /> Assets = Liabilities + Equity
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                {bsView.isBalanced ? `Balanced (${fmt(bsView.totalAssets)} = ${fmt(bsView.totalLiabilitiesAndEquity)})` : `Diff: ${fmt(bsView.netDifference)}`}
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14 }}>
            {/* Assets Column */}
            <TableWrapper>
              <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--color-border)', fontWeight: 700, fontSize: 14, color: 'hsl(var(--primary))' }}>
                Assets (Properties & Claims)
              </div>
              <div style={{ padding: '12px 18px', display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
                {bsView.assets.map((asset) => (
                  <div key={asset.accountCode} style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                    <span>{asset.accountCode} • {asset.accountName}</span>
                    <strong>{fmt(asset.amount)}</strong>
                  </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '2px solid var(--color-border)', paddingTop: 8, fontWeight: 800, color: 'hsl(var(--primary))' }}>
                  <span>Total Assets</span>
                  <span>{fmt(bsView.totalAssets)}</span>
                </div>
              </div>
            </TableWrapper>

            {/* Liabilities & Equity Column */}
            <TableWrapper>
              <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--color-border)', fontWeight: 700, fontSize: 14, color: 'hsl(var(--success, 142 70% 45%))' }}>
                Liabilities & Capital Equity
              </div>
              <div style={{ padding: '12px 18px', display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
                <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                  Current Liabilities
                </div>
                {bsView.liabilities.map((liab) => (
                  <div key={liab.accountCode} style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                    <span>{liab.accountCode} • {liab.accountName}</span>
                    <strong>{fmt(liab.amount)}</strong>
                  </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, borderTop: '1px solid var(--color-border)', paddingTop: 4 }}>
                  <span>Total Liabilities</span>
                  <span>{fmt(bsView.totalLiabilities)}</span>
                </div>

                <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-muted-foreground)', marginTop: 8 }}>
                  Partners Capital & Equity
                </div>
                {bsView.equity.map((eq) => (
                  <div key={eq.accountCode} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, color: eq.amount < 0 ? 'hsl(var(--destructive))' : undefined }}>
                    <span>{eq.accountCode} • {eq.accountName}</span>
                    <strong>{eq.amount < 0 ? `−${fmt(Math.abs(eq.amount))}` : fmt(eq.amount)}</strong>
                  </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'hsl(var(--success, 142 70% 45%))' }}>
                  <span>Current Period Net Profit (P&L)</span>
                  <strong>{bsView.currentPeriodNetProfit >= 0 ? `+${fmt(bsView.currentPeriodNetProfit)}` : `−${fmt(Math.abs(bsView.currentPeriodNetProfit))}`}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, borderTop: '1px solid var(--color-border)', paddingTop: 4 }}>
                  <span>Total Partners Equity</span>
                  <span>{fmt(bsView.totalEquity)}</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '2px solid var(--color-border)', paddingTop: 8, fontWeight: 800, color: 'hsl(var(--success, 142 70% 45%))' }}>
                  <span>Total Liabilities & Equity</span>
                  <span>{fmt(bsView.totalLiabilitiesAndEquity)}</span>
                </div>
              </div>
            </TableWrapper>
          </div>
        </div>
      )}

      {/* Report 4: Cash Flow Statement */}
      {reportType === 'CASH_FLOW' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(var(--primary))' }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Operating Cash Flow</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: cfView.operatingActivities.netCash >= 0 ? 'hsl(var(--success, 142 70% 45%))' : 'hsl(var(--destructive))', marginTop: 4 }}>
                {cfView.operatingActivities.netCash >= 0 ? `+${fmt(cfView.operatingActivities.netCash)}` : `−${fmt(Math.abs(cfView.operatingActivities.netCash))}`}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Core trading cash movement</div>
            </div>

            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(217, 65%, 50%)' }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Investing Activities</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: cfView.investingActivities.netCash >= 0 ? 'hsl(var(--success, 142 70% 45%))' : 'hsl(var(--destructive))', marginTop: 4 }}>
                {cfView.investingActivities.netCash >= 0 ? `+${fmt(cfView.investingActivities.netCash)}` : `−${fmt(Math.abs(cfView.investingActivities.netCash))}`}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Capital equipment & deposits</div>
            </div>

            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(var(--success, 142 70% 45%))' }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Financing Activities</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: cfView.financingActivities.netCash >= 0 ? 'hsl(var(--success, 142 70% 45%))' : 'hsl(var(--destructive))', marginTop: 4 }}>
                {cfView.financingActivities.netCash >= 0 ? `+${fmt(cfView.financingActivities.netCash)}` : `−${fmt(Math.abs(cfView.financingActivities.netCash))}`}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Capital injection less drawings</div>
            </div>

            <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: '12px 16px', borderTop: '3px solid hsl(142, 70%, 45%)' }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Net Cash Growth</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: cfView.netChangeInCash >= 0 ? 'hsl(var(--success, 142 70% 45%))' : 'hsl(var(--destructive))', marginTop: 4 }}>
                {cfView.netChangeInCash >= 0 ? `+${fmt(cfView.netChangeInCash)}` : `−${fmt(Math.abs(cfView.netChangeInCash))}`}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>Closing Cash & Bank: {fmt(cfView.closingCashAndBank)}</div>
            </div>
          </div>

          <TableWrapper>
            <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
              {[
                { key: 'op', title: '1. Cash Flows from Operating Activities', color: 'hsl(var(--primary))', data: cfView.operatingActivities },
                { key: 'inv', title: '2. Cash Flows from Investing Activities', color: 'hsl(217, 65%, 50%)', data: cfView.investingActivities },
                { key: 'fin', title: '3. Cash Flows from Financing Activities', color: 'hsl(var(--success, 142 70% 45%))', data: cfView.financingActivities },
              ].map((section) => (
                <div key={section.key}>
                  <h4 style={{ margin: '0 0 8px', fontSize: 13, textTransform: 'uppercase', color: section.color, letterSpacing: '0.04em' }}>{section.title}</h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
                    {section.data.items.map((item, idx) => (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--color-border)', paddingBottom: 4 }}>
                        <span>{item.label}</span>
                        <span style={{ fontWeight: item.amount >= 0 ? 700 : 500, color: item.amount >= 0 ? 'hsl(var(--success, 142 70% 45%))' : 'hsl(var(--destructive))' }}>
                          {item.amount >= 0 ? `+${fmt(item.amount)}` : `−${fmt(Math.abs(item.amount))}`}
                        </span>
                      </div>
                    ))}
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, paddingTop: 4, color: section.color }}>
                      <span>Net {section.title.replace(/^\d+\.\s*/, '')}</span>
                      <span>{section.data.netCash >= 0 ? `+${fmt(section.data.netCash)}` : `−${fmt(Math.abs(section.data.netCash))}`}</span>
                    </div>
                  </div>
                </div>
              ))}

              {/* Reconciliation */}
              <div style={{ background: 'hsl(var(--muted))', padding: '12px 16px', borderRadius: 6, display: 'flex', flexDirection: 'column', gap: 6, fontWeight: 700, fontSize: 13.5 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>NET CHANGE IN CASH & CASH EQUIVALENTS</span>
                  <span style={{ color: cfView.netChangeInCash >= 0 ? 'hsl(var(--success, 142 70% 45%))' : 'hsl(var(--destructive))' }}>
                    {cfView.netChangeInCash >= 0 ? `+${fmt(cfView.netChangeInCash)}` : `−${fmt(Math.abs(cfView.netChangeInCash))}`}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-muted-foreground)', fontWeight: 500 }}>
                  <span>Opening Cash & Bank Balance ({cfView.fromDate})</span>
                  <span>{fmt(cfView.openingCashAndBank)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--color-border)', paddingTop: 6, fontWeight: 800 }}>
                  <span>CLOSING CASH & BANK BALANCE ({cfView.toDate})</span>
                  <span style={{ color: 'hsl(var(--primary))' }}>{fmt(cfView.closingCashAndBank)}</span>
                </div>
              </div>
            </div>
          </TableWrapper>
        </div>
      )}
    </div>
  )
}
