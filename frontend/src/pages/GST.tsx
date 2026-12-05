import { useState, useMemo, useEffect } from 'react'
import {
  IndianRupee, TrendingUp, Download, Printer, FileSpreadsheet,
  FileText, Receipt, Building2, ArrowUpRight, ArrowDownRight,
  Calculator, ChevronDown,
} from 'lucide-react'
import {
  gstApi, MOCK_GST_DASHBOARD, MOCK_GSTR1, MOCK_GSTR3B, GST_RATE,
  type GstDashboard, type Gstr1Item, type Gstr3bData, type Gstr3bSection,
} from '@/api/gstApi'
import { StickyTableContainer } from '@/components/ui/StickyTableContainer'

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fmt = (n: number) => '₹' + n.toLocaleString('en-IN')

function downloadFile(content: string, filename: string, type: string) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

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

type Tab = 'DASHBOARD' | 'GSTR1' | 'GSTR3B'

// ─── Main Page ────────────────────────────────────────────────────────────────

export function GST({ embedded = false }: { embedded?: boolean }) {
  const [activeTab, setActiveTab] = useState<Tab>('DASHBOARD')
  const [period, setPeriod] = useState('2026-08')
  const [dashboard, setDashboard] = useState<GstDashboard>(MOCK_GST_DASHBOARD)
  const [gstr1Items, setGstr1Items] = useState<Gstr1Item[]>(MOCK_GSTR1)
  const [gstr3bData, setGstr3bData] = useState<Gstr3bData>(MOCK_GSTR3B)

  useEffect(() => {
    let mounted = true
    Promise.all([
      gstApi.getDashboard(period),
      gstApi.getGstr1(period),
      gstApi.getGstr3b(period),
    ]).then(([dash, g1, g3b]) => {
      if (!mounted) return
      if (dash) setDashboard(dash)
      if (Array.isArray(g1)) setGstr1Items(g1)
      if (g3b) setGstr3bData(g3b)
    })
    return () => {
      mounted = false
    }
  }, [period])

  const d = dashboard

  const handleExportAll = () => {
    const bundle = {
      exportedAt: new Date().toISOString(),
      period,
      dashboard,
      gstr1: gstr1Items,
      gstr3b: gstr3bData,
    }
    downloadFile(JSON.stringify(bundle, null, 2), `GST-Compliance-${period}.json`, 'application/json')
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, minWidth: 0, width: '100%' }}>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: embedded ? 'center' : 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        {!embedded ? (
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>GST Management</h1>
            <p style={{ fontSize: 13, color: 'var(--color-muted-foreground)', margin: '4px 0 0' }}>Tax overview, GSTR filing, and ITC tracking.</p>
          </div>
        ) : (
          <div>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>GST Returns & Tax Compliance (GSTR-1 / GSTR-3B)</h2>
            <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>Live CGST, SGST, IGST outward liability and purchase Input Tax Credit (ITC) reconciliation.</p>
          </div>
        )}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'nowrap', alignItems: 'center', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px', background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)', border: '1px solid color-mix(in srgb, hsl(var(--primary)) 25%, transparent)', borderRadius: 6, whiteSpace: 'nowrap' }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'hsl(var(--primary))' }}>GST Rate: {GST_RATE}%</span>
          </div>
          <Select value={period} onChange={e => setPeriod(e.target.value)} style={{ width: 'auto', minWidth: 118 }}>
            <option value="2026-12">Dec 2026</option>
            <option value="2026-11">Nov 2026</option>
            <option value="2026-08">Aug 2026</option>
            <option value="2026-07">Jul 2026</option>
            <option value="2026-06">Jun 2026</option>
            <option value="2026-05">May 2026</option>
            <option value="2026-04">Apr 2026</option>
          </Select>
          <button
            type="button"
            onClick={handleExportAll}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', gap: 6, alignItems: 'center', whiteSpace: 'nowrap' }}
          >
            <Download size={14} /> Export All
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="karigar-subtabs">
        {([
          { id: 'DASHBOARD' as Tab, label: 'Dashboard', icon: <Receipt size={13} /> },
          { id: 'GSTR1' as Tab, label: 'GSTR-1', icon: <FileText size={13} /> },
          { id: 'GSTR3B' as Tab, label: 'GSTR-3B', icon: <FileSpreadsheet size={13} /> },
        ]).map(tab => (
          <button
            key={tab.id}
            type="button"
            className="karigar-subtab-pill"
            data-active={activeTab === tab.id ? 'true' : 'false'}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      {/* Content */}
      {activeTab === 'DASHBOARD' && <DashboardView dashboard={d} />}
      {activeTab === 'GSTR1' && <Gstr1View items={gstr1Items} />}
      {activeTab === 'GSTR3B' && <Gstr3bView data={gstr3bData} />}
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// DASHBOARD VIEW
// ═══════════════════════════════════════════════════════════════════════════════

function DashboardView({ dashboard: d }: { dashboard: typeof MOCK_GST_DASHBOARD }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12 }}>
        <KpiCard label="Taxable Sales" value={fmt(d.taxableSales)} icon={<TrendingUp size={16} />} accent="gold" />
        <KpiCard label="CGST" value={fmt(d.cgst)} icon={<Receipt size={16} />} accent="blue" sub={`@ ${GST_RATE}%`} />
        <KpiCard label="SGST" value={fmt(d.sgst)} icon={<Receipt size={16} />} accent="green" sub={`@ ${GST_RATE}%`} />
        <KpiCard label="IGST" value={fmt(d.igst)} icon={<Receipt size={16} />} accent="purple" sub={`@ ${GST_RATE * 2}%`} />
        <KpiCard label="Total Tax" value={fmt(d.totalTax)} icon={<Calculator size={16} />} accent="red" />
      </div>

      {/* Secondary Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
        <SummaryCard label="Total Sales (incl. tax)" value={fmt(d.totalSales)} />
        <SummaryCard label="Exempt Sales" value={fmt(d.exemptSales)} />
        <SummaryCard label="Purchase ITC" value={fmt(d.purchaseITC)} color="hsl(var(--success, 142 70% 45%))" />
        <SummaryCard label="Net Tax Payable" value={fmt(d.netLiability)} color="hsl(var(--destructive))" />
      </div>

      {/* Summary Breakdown */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        {/* B2B / B2C Summary */}
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 20 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 16 }}>
            Supply Breakdown
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <SupplyRow label="B2B (Registered)" invoices={d.summary.b2b.invoices} taxable={d.summary.b2b.taxableValue} cgst={d.summary.b2b.cgst} sgst={d.summary.b2b.sgst} igst={d.summary.b2b.igst} />
            <SupplyRow label="B2C (Unregistered)" invoices={d.summary.b2c.invoices} taxable={d.summary.b2c.taxableValue} cgst={d.summary.b2c.cgst} sgst={d.summary.b2c.sgst} igst={d.summary.b2c.igst} />
            <SupplyRow label="Exports" invoices={d.summary.export.invoices} taxable={d.summary.export.taxableValue} cgst={d.summary.export.cgst} sgst={d.summary.export.sgst} igst={d.summary.export.igst} />
          </div>
        </div>

        {/* Monthly Chart */}
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 8, padding: 20 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 16 }}>
            Monthly Tax Liability
          </div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 160, paddingTop: 8 }}>
            {d.monthlySales.map(m => {
              const total = m.cgst + m.sgst + m.igst
              const maxTax = Math.max(...d.monthlySales.map(x => x.cgst + x.sgst + x.igst))
              return (
                <div key={m.month} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                  <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>
                    {fmt(total / 1000)}K
                  </span>
                  <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 1 }}>
                    <div style={{ width: '100%', height: `${(m.igst / maxTax) * 80}px`, background: 'hsl(262,50%,52%)', borderRadius: '2px 2px 0 0', minHeight: m.igst > 0 ? 2 : 0 }} />
                    <div style={{ width: '100%', height: `${(m.sgst / maxTax) * 80}px`, background: 'hsl(142,52%,40%)', minHeight: 2 }} />
                    <div style={{ width: '100%', height: `${(m.cgst / maxTax) * 80}px`, background: 'hsl(217,65%,50%)', borderRadius: '0 0 2px 2px', minHeight: 2 }} />
                  </div>
                  <span style={{ fontSize: 10, fontWeight: 500, color: 'var(--color-muted-foreground)' }}>{m.month}</span>
                </div>
              )
            })}
          </div>
          <div style={{ display: 'flex', gap: 16, marginTop: 12, justifyContent: 'center' }}>
            <Legend color="hsl(217,65%,50%)" label="CGST" />
            <Legend color="hsl(142,52%,40%)" label="SGST" />
            <Legend color="hsl(262,50%,52%)" label="IGST" />
          </div>
        </div>
      </div>
    </div>
  )
}

function KpiCard({ label, value, icon, accent, sub }: {
  label: string; value: string; icon: React.ReactNode; accent: string; sub?: string
}) {
  const borderColors: Record<string, string> = {
    gold: 'hsl(var(--primary))', red: 'hsl(var(--destructive))', green: 'hsl(var(--success, 142 70% 45%))',
    blue: 'hsl(217,80%,55%)', purple: 'hsl(262,70%,60%)',
  }
  return (
    <div style={{
      background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6,
      padding: '14px 16px', borderTop: `3px solid ${borderColors[accent]}`,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</span>
        <span style={{ color: borderColors[accent], opacity: 0.6 }}>{icon}</span>
      </div>
      <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--color-foreground)', lineHeight: 1.2 }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>{sub}</div>}
    </div>
  )
}

function SummaryCard({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '12px 16px' }}>
      <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 800, color: color || 'var(--color-foreground)', marginTop: 4 }}>{value}</div>
    </div>
  )
}

function SupplyRow({ label, invoices, taxable, cgst, sgst, igst }: {
  label: string; invoices: number; taxable: number; cgst: number; sgst: number; igst: number
}) {
  return (
    <div style={{ padding: '10px 0', borderBottom: '1px solid var(--color-border)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)' }}>{label}</span>
        <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>{invoices} invoices</span>
      </div>
      <div style={{ display: 'flex', gap: 16, fontSize: 12 }}>
        <span>Taxable: <strong>{fmt(taxable)}</strong></span>
        {cgst > 0 && <span style={{ color: 'hsl(217,80%,55%)' }}>CGST: {fmt(cgst)}</span>}
        {sgst > 0 && <span style={{ color: 'hsl(var(--success, 142 70% 45%))' }}>SGST: {fmt(sgst)}</span>}
        {igst > 0 && <span style={{ color: 'hsl(262,70%,60%)' }}>IGST: {fmt(igst)}</span>}
      </div>
    </div>
  )
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11 }}>
      <div style={{ width: 10, height: 10, borderRadius: 2, background: color }} />
      <span style={{ color: 'var(--color-muted-foreground)' }}>{label}</span>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// GSTR-1 VIEW
// ═══════════════════════════════════════════════════════════════════════════════

function Gstr1View({ items }: { items: Gstr1Item[] }) {
  const [query, setQuery] = useState('')
  const [filterSupply, setFilterSupply] = useState('')

  const filtered = useMemo(() => {
    let list = items
    if (query) {
      const q = query.toLowerCase()
      list = list.filter(i =>
        i.invoiceNo.toLowerCase().includes(q) ||
        i.gstin.toLowerCase().includes(q)
      )
    }
    if (filterSupply) list = list.filter(i => i.supplyType === filterSupply)
    return list
  }, [items, query, filterSupply])

  const totals = useMemo(() => ({
    taxableValue: filtered.reduce((s, i) => s + i.taxableValue, 0),
    cgst: filtered.reduce((s, i) => s + i.cgstAmount, 0),
    sgst: filtered.reduce((s, i) => s + i.sgstAmount, 0),
    igst: filtered.reduce((s, i) => s + i.igstAmount, 0),
  }), [filtered])

  const handleExportCsv = () => {
    const headers = 'Invoice No,Date,GSTIN,Place of Supply,Supply Type,Reverse Charge,Invoice Value,Taxable Value,CGST,SGST,IGST\n'
    const rows = filtered.map(i => `"${i.invoiceNo}","${i.invoiceDate}","${i.gstin || 'URD'}","${i.placeOfSupply}","${i.supplyType}","${i.reverseCharge ? 'Yes' : 'No'}",${i.invoiceValue},${i.taxableValue},${i.cgstAmount},${i.sgstAmount},${i.igstAmount}`).join('\n')
    downloadFile(headers + rows, 'GSTR1-Tax-Report.csv', 'text/csv')
  }

  const handleExportJson = () => {
    const payload = {
      gstin: '27AABCU9603R1ZM',
      fp: '082026',
      version: '1.0',
      b2b: filtered.filter(i => i.gstin).map(i => ({
        ctin: i.gstin,
        inv: [{
          inum: i.invoiceNo,
          idt: i.invoiceDate,
          val: i.invoiceValue,
          pos: i.placeOfSupply.slice(0, 2),
          rchrg: i.reverseCharge ? 'Y' : 'N',
          itms: [{
            num: 1,
            itm_det: {
              txval: i.taxableValue,
              rt: i.cgstRate + i.sgstRate,
              camt: i.cgstAmount,
              samt: i.sgstAmount,
              iamt: i.igstAmount,
              csamt: i.cessAmount,
            }
          }]
        }]
      })),
      b2c: filtered.filter(i => !i.gstin).map(i => ({
        inum: i.invoiceNo,
        idt: i.invoiceDate,
        val: i.invoiceValue,
        txval: i.taxableValue,
        camt: i.cgstAmount,
        samt: i.sgstAmount,
      }))
    }
    downloadFile(JSON.stringify(payload, null, 2), 'GSTR1-Filing-Payload.json', 'application/json')
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* Actions */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', gap: 8, flex: '1 1 360px', flexWrap: 'wrap', alignItems: 'center' }}>
          <input type="text" placeholder="Search invoice or GSTIN..." value={query} onChange={e => setQuery(e.target.value)}
            style={{ flex: '1 1 230px', minWidth: 210, maxWidth: 320, boxSizing: 'border-box', padding: '7px 12px', fontSize: 13, border: '1px solid var(--color-border)', borderRadius: 4, outline: 'none', fontFamily: 'inherit', color: 'var(--color-foreground)', background: 'var(--color-card)' }}
            onFocus={e => (e.target.style.borderColor = 'hsl(var(--primary))')}
            onBlur={e => (e.target.style.borderColor = 'var(--color-border)')}
          />
          <Select value={filterSupply} onChange={e => setFilterSupply(e.target.value)} style={{ width: 'auto', minWidth: 165 }}>
            <option value="">All Supply Types</option>
            <option value="Taxable">Taxable</option>
            <option value="Zero Rated">Zero Rated</option>
            <option value="Exempt">Exempt</option>
          </Select>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-secondary btn-sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }} onClick={() => window.print()}><Printer size={14} /> Print</button>
          <button className="btn btn-secondary btn-sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }} onClick={handleExportCsv}><FileSpreadsheet size={14} /> Excel</button>
          <button className="btn btn-secondary btn-sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }} onClick={handleExportCsv}><Download size={14} /> CSV</button>
          <button className="btn btn-primary btn-sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }} onClick={handleExportJson}><Download size={14} /> Export GSTR-1 JSON</button>
        </div>
      </div>

      {/* Summary */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '12px 16px', borderTop: '3px solid hsl(var(--primary))' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Taxable Value</div>
          <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--color-foreground)', marginTop: 4 }}>{fmt(totals.taxableValue)}</div>
        </div>
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '12px 16px', borderTop: '3px solid hsl(217,80%,55%)' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Total CGST</div>
          <div style={{ fontSize: 18, fontWeight: 800, color: 'hsl(217,80%,55%)', marginTop: 4 }}>{fmt(totals.cgst)}</div>
        </div>
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '12px 16px', borderTop: '3px solid hsl(var(--success, 142 70% 45%))' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Total SGST</div>
          <div style={{ fontSize: 18, fontWeight: 800, color: 'hsl(var(--success, 142 70% 45%))', marginTop: 4 }}>{fmt(totals.sgst)}</div>
        </div>
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '12px 16px', borderTop: '3px solid hsl(262,70%,60%)' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Total IGST</div>
          <div style={{ fontSize: 18, fontWeight: 800, color: 'hsl(262,70%,60%)', marginTop: 4 }}>{fmt(totals.igst)}</div>
        </div>
      </div>

      {/* Table */}
      <StickyTableContainer maxHeight="calc(100vh - 280px)" stickyScrollbarHeight={18}>
        <table className="accounting-table" style={{ width: 'max-content', minWidth: 1180, borderCollapse: 'separate', borderSpacing: 0 }}>
          <thead>
            <tr>
              <th style={TH}>Invoice No</th>
              <th style={TH}>Date</th>
              <th style={TH}>GSTIN</th>
              <th style={TH}>Place of Supply</th>
              <th style={TH}>Supply Type</th>
              <th style={TH}>RC</th>
              <th style={{ ...TH, textAlign: 'right' }}>Invoice Value</th>
              <th style={{ ...TH, textAlign: 'right' }}>Taxable Value</th>
              <th style={{ ...TH, textAlign: 'right' }}>CGST</th>
              <th style={{ ...TH, textAlign: 'right' }}>SGST</th>
              <th style={{ ...TH, textAlign: 'right' }}>IGST</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((item, i) => (
              <tr key={i} onMouseEnter={e => (e.currentTarget.style.background = 'hsl(var(--muted))')} onMouseLeave={e => (e.currentTarget.style.background = '')}>
                <td style={{ ...TD, fontWeight: 700, color: 'hsl(var(--primary))' }}>{item.invoiceNo}</td>
                <td style={{ ...TD, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  {new Date(item.invoiceDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                </td>
                <td style={{ ...TD, fontWeight: 600, fontSize: 12, color: item.gstin ? 'var(--color-foreground)' : 'var(--color-muted-foreground)' }}>
                  {item.gstin || 'URD'}
                </td>
                <td style={{ ...TD, fontSize: 12 }}>{item.placeOfSupply}</td>
                <td style={TD}>
                  <span style={{
                    padding: '2px 8px', borderRadius: 4, fontSize: 10.5, fontWeight: 700,
                    background: item.supplyType === 'Taxable' ? 'color-mix(in srgb, hsl(142,70%,45%) 15%, transparent)' : item.supplyType === 'Exempt' ? 'hsl(var(--muted))' : 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)',
                    color: item.supplyType === 'Taxable' ? 'hsl(142,70%,45%)' : item.supplyType === 'Exempt' ? 'var(--color-muted-foreground)' : 'hsl(var(--primary))',
                  }}>{item.supplyType}</span>
                </td>
                <td style={{ ...TD, textAlign: 'center', fontSize: 12, color: item.reverseCharge ? 'hsl(var(--destructive))' : 'var(--color-muted-foreground)' }}>
                  {item.reverseCharge ? 'Yes' : 'No'}
                </td>
                <td style={{ ...TD, textAlign: 'right', fontWeight: 700 }}>{fmt(item.invoiceValue)}</td>
                <td style={{ ...TD, textAlign: 'right', fontWeight: 600 }}>{fmt(item.taxableValue)}</td>
                <td style={{ ...TD, textAlign: 'right', color: item.cgstAmount > 0 ? 'hsl(217,75%,70%)' : 'var(--color-muted-foreground)' }}>
                  {item.cgstAmount > 0 ? fmt(item.cgstAmount) : '—'}
                </td>
                <td style={{ ...TD, textAlign: 'right', color: item.sgstAmount > 0 ? 'hsl(142,70%,60%)' : 'var(--color-muted-foreground)' }}>
                  {item.sgstAmount > 0 ? fmt(item.sgstAmount) : '—'}
                </td>
                <td style={{ ...TD, textAlign: 'right', color: item.igstAmount > 0 ? 'hsl(262,70%,70%)' : 'var(--color-muted-foreground)' }}>
                  {item.igstAmount > 0 ? fmt(item.igstAmount) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </StickyTableContainer>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// GSTR-3B VIEW
// ═══════════════════════════════════════════════════════════════════════════════

function Gstr3bView({ data }: { data: typeof MOCK_GSTR3B }) {
  const handleExportCsv = () => {
    const headers = 'Section,Description,Taxable Value,CGST,SGST,IGST\n'
    const rows = data.sections.map(s => `"${s.section}","${s.description}",${s.taxableValue},${s.cgst},${s.sgst},${s.igst}`).join('\n')
    downloadFile(headers + rows, `GSTR3B-${data.period}.csv`, 'text/csv')
  }

  const handleExportJson = () => {
    downloadFile(JSON.stringify(data, null, 2), `GSTR3B-${data.period}.json`, 'application/json')
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* Header + Actions */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
            GSTR-3B — {data.period}
          </h2>
          <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>Monthly summary return</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-secondary btn-sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }} onClick={() => window.print()}><Printer size={14} /> Print</button>
          <button className="btn btn-secondary btn-sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }} onClick={handleExportCsv}><FileSpreadsheet size={14} /> Excel</button>
          <button className="btn btn-secondary btn-sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }} onClick={handleExportCsv}><Download size={14} /> CSV</button>
          <button className="btn btn-primary btn-sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }} onClick={handleExportJson}><Download size={14} /> Export GSTR-3B JSON</button>
        </div>
      </div>

      {/* Summary Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '14px 16px', borderTop: '3px solid hsl(0,65%,52%)' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Total Tax Liability</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: 'hsl(0,65%,45%)', marginTop: 4 }}>{fmt(data.totalTax)}</div>
        </div>
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '14px 16px', borderTop: '3px solid hsl(var(--success, 142 70% 45%))' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Input Tax Credit</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: 'hsl(var(--success, 142 70% 45%))', marginTop: 4 }}>{fmt(data.itcClaimed)}</div>
        </div>
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '14px 16px', borderTop: '3px solid hsl(var(--primary))' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Net Tax Payable</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: 'hsl(var(--primary))', marginTop: 4 }}>{fmt(data.netPayable)}</div>
        </div>
      </div>

      {/* Section Table */}
      <StickyTableContainer maxHeight="calc(100vh - 280px)" stickyScrollbarHeight={18}>
        <table className="accounting-table" style={{ width: 'max-content', minWidth: 1140, borderCollapse: 'separate', borderSpacing: 0 }}>
          <thead>
            <tr>
              <th style={{ ...TH, width: 80 }}>Section</th>
              <th style={TH}>Description</th>
              <th style={{ ...TH, textAlign: 'right' }}>Taxable Value</th>
              <th style={{ ...TH, textAlign: 'right' }}>CGST</th>
              <th style={{ ...TH, textAlign: 'right' }}>SGST</th>
              <th style={{ ...TH, textAlign: 'right' }}>IGST</th>
              <th style={{ ...TH, textAlign: 'right' }}>Total Tax</th>
            </tr>
          </thead>
          <tbody>
            {data.sections.map((s, i) => {
              const total = s.cgst + s.sgst + s.igst
              const isPayment = s.section === '6.1'
              return (
                <tr key={i} style={isPayment ? { background: 'color-mix(in srgb, hsl(var(--primary)) 10%, transparent)' } : {}}
                  onMouseEnter={e => (e.currentTarget.style.background = isPayment ? 'color-mix(in srgb, hsl(var(--primary)) 16%, transparent)' : 'hsl(var(--muted))')}
                  onMouseLeave={e => (e.currentTarget.style.background = isPayment ? 'color-mix(in srgb, hsl(var(--primary)) 10%, transparent)' : '')}
                >
                  <td style={{ ...TD, fontWeight: 700, color: 'hsl(var(--primary))', fontSize: 12 }}>{s.section}</td>
                  <td style={{ ...TD, fontSize: 12, color: 'var(--color-foreground)' }}>{s.description}</td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: s.taxableValue > 0 ? 600 : 400 }}>
                    {s.taxableValue > 0 ? fmt(s.taxableValue) : '—'}
                  </td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: s.cgst > 0 ? 600 : 400, color: s.cgst > 0 ? 'hsl(217,80%,55%)' : 'var(--color-muted-foreground)' }}>
                    {s.cgst > 0 ? fmt(s.cgst) : '—'}
                  </td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: s.sgst > 0 ? 600 : 400, color: s.sgst > 0 ? 'hsl(var(--success, 142 70% 45%))' : 'var(--color-muted-foreground)' }}>
                    {s.sgst > 0 ? fmt(s.sgst) : '—'}
                  </td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: s.igst > 0 ? 600 : 400, color: s.igst > 0 ? 'hsl(262,70%,60%)' : 'var(--color-muted-foreground)' }}>
                    {s.igst > 0 ? fmt(s.igst) : '—'}
                  </td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: 700, color: total > 0 ? 'var(--color-foreground)' : 'var(--color-muted-foreground)' }}>
                    {total > 0 ? fmt(total) : '—'}
                  </td>
                </tr>
              )
            })}
            {/* Totals Row */}
            <tr style={{ background: 'hsl(var(--muted))' }}>
              <td style={{ ...TD, fontWeight: 700 }}>Total</td>
              <td style={TD} />
              <td style={{ ...TD, textAlign: 'right', fontWeight: 700 }}>
                {fmt(data.sections.filter(s => s.section.startsWith('3')).reduce((s2, x) => s2 + x.taxableValue, 0))}
              </td>
              <td style={{ ...TD, textAlign: 'right', fontWeight: 700, color: 'hsl(217,80%,55%)' }}>
                {fmt(data.sections.find(s => s.section === '6.1')?.cgst ?? 0)}
              </td>
              <td style={{ ...TD, textAlign: 'right', fontWeight: 700, color: 'hsl(var(--success, 142 70% 45%))' }}>
                {fmt(data.sections.find(s => s.section === '6.1')?.sgst ?? 0)}
              </td>
              <td style={{ ...TD, textAlign: 'right', fontWeight: 700, color: 'hsl(262,70%,60%)' }}>
                {fmt(data.sections.find(s => s.section === '6.1')?.igst ?? 0)}
              </td>
              <td style={{ ...TD, textAlign: 'right', fontWeight: 800, color: 'hsl(var(--destructive))' }}>
                {fmt(data.netPayable)}
              </td>
            </tr>
          </tbody>
        </table>
      </StickyTableContainer>
    </div>
  )
}

// ─── Shared Select ────────────────────────────────────────────────────────────

function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      style={{
        padding: '6px 30px 6px 12px', fontSize: 12,
        border: '1px solid var(--color-border)', borderRadius: 4,
        outline: 'none', background: 'var(--color-card)', color: 'var(--color-foreground)',
        cursor: 'pointer', appearance: 'none',
        backgroundImage: `url("data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22%2394a3b8%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E")`,
        backgroundRepeat: 'no-repeat', backgroundPosition: 'right 10px top 50%', backgroundSize: '10px auto',
        ...props.style,
      }}
    >
      {props.children}
    </select>
  )
}

