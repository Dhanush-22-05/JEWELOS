import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ResponsiveContainer, LineChart, Line, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, PieChart, Pie, Cell,
  Legend, Area, AreaChart,
} from 'recharts'
import {
  TrendingUp, TrendingDown, ShoppingBag, Banknote, AlertTriangle,
  Package, Wrench, UserCog, ClipboardCheck, AlertCircle,
  MoreHorizontal, CheckCircle, Clock, Truck, ChevronRight, Download,
} from 'lucide-react'
import {
  mockSummary, mockSalesTrend, mockBranchSales, mockCategorySales,
  mockGoldSales, mockPaymentCollection, mockTopSelling,
  mockRecentSales, mockRecentOrders, mockPendingApprovals,
} from '@/api/dashboardMock'
import { GoldRatePanel } from '@/components/GoldRateWidget'
import { MOCK_GOLD_RATES } from '@/api/goldRateApi'
import { useApprovals, useApprovalCounts } from '@/api/approvalApi'

// ─── Formatters ───────────────────────────────────────────────────────────────
const fmt = (n: number) =>
  '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 0 })

const fmtShort = (n: number) =>
  n >= 100000 ? `₹${(n / 100000).toFixed(1)}L` :
  n >= 1000   ? `₹${(n / 1000).toFixed(0)}K`   : `₹${n}`

// ─── Palette ─────────────────────────────────────────────────────────────────
const GOLD    = 'hsl(var(--primary))'
const GREEN   = 'hsl(142,60%,42%)'
const BLUE    = 'hsl(217,75%,60%)'
const RED     = 'hsl(var(--destructive))'
const PURPLE  = 'hsl(262,70%,65%)'
const MUTED   = 'hsl(215,15%,40%)'

const PIE_COLORS = [GOLD, BLUE, GREEN, PURPLE, RED, 'hsl(38,50%,65%)']

// ─── Metric card ─────────────────────────────────────────────────────────────
interface MetricProps {
  label: string
  value: string
  sub?: string
  accent: string
  icon: React.ReactNode
  trend?: { pct: number }
}

function MetricCard({ label, value, sub, accent, icon, trend }: MetricProps) {
  const up = trend && trend.pct >= 0
  return (
    <div style={{
      background: 'var(--color-card)', border: '1px solid var(--color-border)',
      borderTop: `2px solid ${accent}`,
      borderRadius: 4, padding: '10px 14px',
      display: 'flex', flexDirection: 'column', gap: 4,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          {label}
        </span>
        <span style={{ 
          background: `color-mix(in srgb, ${accent} 15%, transparent)`,
          color: accent,
          padding: '6px',
          borderRadius: '8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}>
          {icon}
        </span>
      </div>
      <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--color-foreground)', lineHeight: 1.2 }}>
        {value}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        {trend && (
          <span style={{ display: 'flex', alignItems: 'center', gap: 2, fontSize: 11, fontWeight: 600, color: up ? GREEN : RED }}>
            {up ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
            {Math.abs(trend.pct)}%
          </span>
        )}
        {sub && <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{sub}</span>}
      </div>
    </div>
  )
}

// ─── Section header ───────────────────────────────────────────────────────────
function SectionHeader({ title, action }: { title: string; action?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>{title}</div>
      {action && (
        <button style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 11.5, color: GOLD, background: 'none', border: 'none', cursor: 'pointer', fontWeight: 500, padding: 0 }}>
          {action} <ChevronRight size={12} />
        </button>
      )}
    </div>
  )
}

// ─── Chart card wrapper ───────────────────────────────────────────────────────
function ChartCard({ title, children, height = 200 }: { title: string; children: React.ReactNode; height?: number }) {
  return (
    <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 4, padding: '12px 14px' }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 10 }}>{title}</div>
      <div style={{ height }}>{children}</div>
    </div>
  )
}

// ─── Status badge ─────────────────────────────────────────────────────────────
const STATUS_STYLE: Record<string, { bg: string; color: string; border: string; label: string }> = {
  PAID:          { bg: 'color-mix(in srgb, hsl(142,60%,45%) 16%, transparent)', color: 'hsl(142,60%,42%)', border: 'color-mix(in srgb, hsl(142,60%,45%) 30%, transparent)', label: 'Paid' },
  PARTIAL:       { bg: 'color-mix(in srgb, hsl(var(--primary)) 16%, transparent)', color: 'hsl(var(--primary))', border: 'color-mix(in srgb, hsl(var(--primary)) 30%, transparent)', label: 'Partial' },
  PENDING:       { bg: 'color-mix(in srgb, hsl(var(--destructive)) 16%, transparent)', color: 'hsl(var(--destructive))', border: 'color-mix(in srgb, hsl(var(--destructive)) 30%, transparent)', label: 'Pending' },
  QUOTATION:     { bg: 'hsl(var(--muted))', color: 'var(--color-muted-foreground)', border: 'var(--color-border)', label: 'Quotation' },
  ORDERED:       { bg: 'color-mix(in srgb, hsl(217,70%,50%) 16%, transparent)', color: 'hsl(217,80%,55%)', border: 'color-mix(in srgb, hsl(217,70%,50%) 30%, transparent)', label: 'Ordered' },
  ADVANCE:       { bg: 'color-mix(in srgb, hsl(var(--primary)) 16%, transparent)', color: 'hsl(var(--primary))', border: 'color-mix(in srgb, hsl(var(--primary)) 30%, transparent)', label: 'Advance Recd' },
  MANUFACTURING: { bg: 'color-mix(in srgb, hsl(262,60%,50%) 16%, transparent)', color: 'hsl(262,75%,60%)', border: 'color-mix(in srgb, hsl(262,60%,50%) 30%, transparent)', label: 'Mfg.' },
  READY:         { bg: 'color-mix(in srgb, hsl(142,60%,45%) 16%, transparent)', color: 'hsl(142,60%,42%)', border: 'color-mix(in srgb, hsl(142,60%,45%) 30%, transparent)', label: 'Ready' },
  DELIVERED:     { bg: 'color-mix(in srgb, hsl(175,60%,45%) 16%, transparent)', color: 'hsl(175,70%,40%)', border: 'color-mix(in srgb, hsl(175,60%,45%) 30%, transparent)', label: 'Delivered' },
  HIGH:          { bg: 'color-mix(in srgb, hsl(var(--destructive)) 16%, transparent)', color: 'hsl(var(--destructive))', border: 'color-mix(in srgb, hsl(var(--destructive)) 30%, transparent)', label: 'High' },
  MEDIUM:        { bg: 'color-mix(in srgb, hsl(var(--primary)) 16%, transparent)', color: 'hsl(var(--primary))', border: 'color-mix(in srgb, hsl(var(--primary)) 30%, transparent)', label: 'Medium' },
  LOW:           { bg: 'hsl(var(--muted))', color: 'var(--color-muted-foreground)', border: 'var(--color-border)', label: 'Low' },
}

function Badge({ status }: { status: string }) {
  const s = STATUS_STYLE[status] ?? STATUS_STYLE.PENDING
  return (
    <span style={{
      display: 'inline-block', fontSize: 11, fontWeight: 600,
      padding: '1px 7px', borderRadius: 3,
      background: s.bg, color: s.color, border: `1px solid ${s.border}`,
      whiteSpace: 'nowrap',
    }}>
      {s.label}
    </span>
  )
}

// ─── Table wrapper ────────────────────────────────────────────────────────────
const TH: React.CSSProperties = {
  textAlign: 'left', padding: '7px 10px',
  fontSize: 11, fontWeight: 600, textTransform: 'uppercase',
  letterSpacing: '0.04em', color: 'var(--color-muted-foreground)',
  background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)',
  whiteSpace: 'nowrap',
}
const TD: React.CSSProperties = {
  padding: '6px 10px', fontSize: 12.5,
  color: 'var(--color-foreground)', borderBottom: '1px solid var(--color-border)',
  verticalAlign: 'middle',
}
const TDm: React.CSSProperties = { ...TD, color: 'var(--color-muted-foreground)' }

// ─── Custom Tooltip ───────────────────────────────────────────────────────────
function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ color: string; name: string; value: number }>; label?: string }) {
  if (!active || !payload?.length) return null
  return (
    <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 4, padding: '8px 12px', fontSize: 12, boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }}>
      <div style={{ fontWeight: 600, marginBottom: 4, color: 'var(--color-foreground)' }}>{label}</div>
      {payload.map(p => (
        <div key={p.name} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ width: 8, height: 8, borderRadius: 2, background: p.color, display: 'inline-block', flexShrink: 0 }} />
          <span style={{ color: 'var(--color-muted-foreground)' }}>{p.name}:</span>
          <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{fmtShort(p.value)}</span>
        </div>
      ))}
    </div>
  )
}

// ─── Main Dashboard ───────────────────────────────────────────────────────────
function exportDashboardCSV() {
  const rows: string[][] = [
    ['Metric', 'Value'],
    ["Today's Sales", `₹${mockSummary.todaySales}`],
    ["Today's Collection", `₹${mockSummary.todayCollection}`],
    ['Outstanding', `₹${mockSummary.outstanding}`],
    ['Stock Value', `₹${mockSummary.stockValue}`],
    ['Gross Margin', `${mockSummary.grossMargin}%`],
    ['Pending Orders', String(mockSummary.pendingOrders)],
    ['Pending Repairs', String(mockSummary.pendingRepairs)],
    ['Karigar Jobs', String(mockSummary.karigarJobs)],
    ['Pending Approvals', String(mockSummary.pendingApprovals)],
    ['Low Stock', String(mockSummary.lowStockCount)],
    [],
    ['Category', 'Sales'],
    ...mockCategorySales.map(c => [c.category, String(c.value)]),
    [],
    ['Branch', 'Sales', 'Target'],
    ...mockBranchSales.map(b => [b.branch, String(b.sales), String(b.target)]),
    [],
    ['Date', 'Sales', 'Collection'],
    ...mockSalesTrend.map(t => [t.date, String(t.sales), String(t.collection)]),
    [],
    ['Top Selling', 'SKU', 'Product', 'Category', 'Grams', 'Value'],
    ...mockTopSelling.map(t => [String(t.rank), t.sku, t.product, t.category, String(t.grossGm), String(t.value)]),
    [],
    ['Recent Invoice', 'Customer', 'Total', 'Balance', 'Status'],
    ...mockRecentSales.map(s => [s.invoiceNo, s.customer, String(s.total), String(s.balance), s.status]),
  ]
  const csv = rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `dashboard-export-${new Date().toISOString().slice(0,10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

export function Dashboard() {
  const navigate = useNavigate()
  const s = mockSummary
  const [goldRateOpen, setGoldRateOpen] = useState(false)

  const { data: approvalCounts } = useApprovalCounts()
  const { data: pendingApprovalsData } = useApprovals({ status: 'PENDING', limit: 5 })
  const realPendingList = pendingApprovalsData?.data
  const pendingCount = approvalCounts?.pending ?? s.pendingApprovals

  return (
    <>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* Page header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 12, borderBottom: '1px solid var(--color-border)' }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-foreground)' }}>Owner Dashboard</div>
          <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 1 }}>
            {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · All Branches
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-secondary btn-sm" onClick={exportDashboardCSV} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <Download size={13} /> Export
          </button>
          <button className="btn btn-primary btn-sm" onClick={() => setGoldRateOpen(true)}>Set Gold Rate</button>
        </div>
      </div>

      {/* ── Row 1: Metric Cards (10) ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 10 }}>
        <MetricCard label="Today's Sales"    value={fmt(s.todaySales)}      sub="vs ₹2.1L yesterday" accent={GOLD}   icon={<ShoppingBag size={18} strokeWidth={2.5} />}     trend={{ pct: 18.1 }} />
        <MetricCard label="Today's Collection" value={fmt(s.todayCollection)} sub="80% collected"     accent={GREEN}  icon={<Banknote size={18} strokeWidth={2.5} />}        trend={{ pct: 12.4 }} />
        <MetricCard label="Outstanding"      value={fmt(s.outstanding)}      sub="42 customers"       accent={RED}    icon={<AlertCircle size={18} strokeWidth={2.5} />}     trend={{ pct: -5.2 }} />
        <MetricCard label="Stock Value"      value={`₹${(s.stockValue/100000).toFixed(1)}L`} sub="at cost" accent={BLUE} icon={<Package size={18} strokeWidth={2.5} />} trend={{ pct: 2.1 }} />
        <MetricCard label="Gross Margin"     value={`${s.grossMargin}%`}     sub="target 20%"         accent={PURPLE} icon={<TrendingUp size={18} strokeWidth={2.5} />}     trend={{ pct: -0.8 }} />
        <MetricCard label="Pending Orders"   value={String(s.pendingOrders)} sub="2 overdue"          accent={GOLD}   icon={<ClipboardCheck size={18} strokeWidth={2.5} />}  />
        <MetricCard label="Pending Repairs"  value={String(s.pendingRepairs)}sub="1 overdue"          accent={RED}    icon={<Wrench size={18} strokeWidth={2.5} />}          />
        <MetricCard label="Karigar Jobs"     value={String(s.karigarJobs)}   sub="active jobs"        accent={BLUE}   icon={<UserCog size={18} strokeWidth={2.5} />}         />
        <div style={{ cursor: 'pointer' }} onClick={() => navigate('/approvals')}>
          <MetricCard label="Approvals"        value={String(pendingCount)} sub="awaiting"        accent={RED}    icon={<AlertTriangle size={18} strokeWidth={2.5} />}   />
        </div>
        <MetricCard label="Low Stock"        value={String(s.lowStockCount)} sub="items below min"    accent={PURPLE} icon={<AlertCircle size={18} strokeWidth={2.5} />}     />
      </div>

      {/* ── Row 2: Charts ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 10 }}>

        {/* Sales Trend */}
        <ChartCard title="Sales & Collection Trend (15 Days)" height={210}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={mockSalesTrend} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="gSales" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor={GOLD}  stopOpacity={0.15} />
                  <stop offset="95%" stopColor={GOLD}  stopOpacity={0}    />
                </linearGradient>
                <linearGradient id="gCollection" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor={GREEN} stopOpacity={0.12} />
                  <stop offset="95%" stopColor={GREEN} stopOpacity={0}    />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(224, 25%, 20%)" />
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }} tickLine={false} axisLine={false} />
              <YAxis tickFormatter={fmtShort} tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }} tickLine={false} axisLine={false} width={48} />
              <Tooltip content={<ChartTooltip />} />
              <Legend iconSize={8} wrapperStyle={{ fontSize: 11 }} />
              <Area type="monotone" dataKey="sales"      name="Sales"      stroke={GOLD}  strokeWidth={1.5} fill="url(#gSales)"      dot={false} />
              <Area type="monotone" dataKey="collection" name="Collection" stroke={GREEN} strokeWidth={1.5} fill="url(#gCollection)" dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Category Sales Pie */}
        <ChartCard title="Category Sales" height={210}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={mockCategorySales} dataKey="value" nameKey="category"
                cx="42%" cy="50%" outerRadius={75} innerRadius={42}
                paddingAngle={2}
              >
                {mockCategorySales.map((_, i) => (
                  <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} stroke="none" />
                ))}
              </Pie>
              <Tooltip formatter={value => fmtShort(Number(value ?? 0))} contentStyle={{ fontSize: 12 }} />
              <Legend
                layout="vertical" align="right" verticalAlign="middle"
                iconSize={8} wrapperStyle={{ fontSize: 11, lineHeight: '22px' }}
                formatter={(v, entry: { payload?: { pct?: number } }) => `${v} (${entry.payload?.pct ?? 0}%)`}
              />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* ── Row 3: Branch Sales + Gold Sales + Payment ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>

        {/* Branch Sales */}
        <ChartCard title="Branch Sales vs Target" height={185}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={mockBranchSales} layout="vertical" margin={{ top: 0, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(224, 25%, 20%)" horizontal={false} />
              <XAxis type="number" tickFormatter={fmtShort} tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }} tickLine={false} axisLine={false} />
              <YAxis type="category" dataKey="branch" tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }} tickLine={false} axisLine={false} width={72} />
              <Tooltip content={<ChartTooltip />} />
              <Bar dataKey="target" name="Target" fill={MUTED}  radius={[0,2,2,0]} barSize={8} />
              <Bar dataKey="sales"  name="Sales"  fill={GOLD}   radius={[0,2,2,0]} barSize={8} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Gold Sales */}
        <ChartCard title="Gold Sales (Grams)" height={185}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={mockGoldSales} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(224, 25%, 20%)" />
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }} tickLine={false} axisLine={false} width={36} unit="g" />
              <Tooltip content={<ChartTooltip />} />
              <Bar dataKey="gross" name="Gross"  fill={GOLD}  radius={[2,2,0,0]} barSize={14} />
              <Bar dataKey="fine"  name="Fine"   fill={GREEN} radius={[2,2,0,0]} barSize={14} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* Payment Collection */}
        <ChartCard title="Payment Collection" height={185}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={mockPaymentCollection} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(224, 25%, 20%)" />
              <XAxis dataKey="method" tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }} tickLine={false} axisLine={false} />
              <YAxis tickFormatter={fmtShort} tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }} tickLine={false} axisLine={false} width={42} />
              <Tooltip content={<ChartTooltip />} />
              <Bar dataKey="amount" name="Amount" fill={BLUE} radius={[2,2,0,0]} barSize={22} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* ── Row 4: Top Selling + Recent Sales ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>

        {/* Top Selling Items */}
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 4, overflow: 'hidden' }}>
          <div style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--color-border)' }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>Top Selling Items</span>
            <button style={{ fontSize: 11.5, color: GOLD, background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 3, padding: 0, fontWeight: 500 }}>
              Full Report <ChevronRight size={12} />
            </button>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={TH}>#</th>
                <th style={TH}>SKU / Product</th>
                <th style={TH}>Cat.</th>
                <th style={{ ...TH, textAlign: 'right' }}>Gr (g)</th>
                <th style={{ ...TH, textAlign: 'right' }}>Value</th>
              </tr>
            </thead>
            <tbody>
              {mockTopSelling.map(r => (
                <tr key={r.sku} style={{ cursor: 'pointer' }} onMouseEnter={e => (e.currentTarget.style.background = 'hsl(var(--muted))')} onMouseLeave={e => (e.currentTarget.style.background = '')}>
                  <td style={{ ...TD, fontWeight: 700, color: GOLD }}>{r.rank}</td>
                  <td style={TD}>
                    <div style={{ fontWeight: 600, fontSize: 12.5 }}>{r.sku}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>{r.product}</div>
                  </td>
                  <td style={TDm}>{r.category}</td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: 500 }}>{r.grossGm.toFixed(1)}</td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: 600 }}>{fmtShort(r.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Recent Sales */}
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 4, overflow: 'hidden' }}>
          <div style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--color-border)' }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>Recent Sales</span>
            <button style={{ fontSize: 11.5, color: GOLD, background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 3, padding: 0, fontWeight: 500 }}>
              View All <ChevronRight size={12} />
            </button>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={TH}>Invoice</th>
                <th style={TH}>Customer</th>
                <th style={{ ...TH, textAlign: 'right' }}>Total</th>
                <th style={{ ...TH, textAlign: 'right' }}>Balance</th>
                <th style={TH}>Status</th>
              </tr>
            </thead>
            <tbody>
              {mockRecentSales.map(r => (
                <tr key={r.invoiceNo} style={{ cursor: 'pointer' }} onMouseEnter={e => (e.currentTarget.style.background = 'hsl(var(--muted))')} onMouseLeave={e => (e.currentTarget.style.background = '')}>
                  <td style={TD}>
                    <div style={{ fontWeight: 600, fontSize: 12 }}>{r.invoiceNo}</div>
                    <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{r.date}</div>
                  </td>
                  <td style={TD}>{r.customer}</td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: 600 }}>{fmt(r.total)}</td>
                  <td style={{ ...TD, textAlign: 'right', color: r.balance > 0 ? RED : 'var(--color-foreground)', fontWeight: r.balance > 0 ? 600 : 400 }}>
                    {r.balance > 0 ? fmt(r.balance) : '—'}
                  </td>
                  <td style={TD}><Badge status={r.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Row 5: Recent Orders + Pending Approvals ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 10 }}>

        {/* Recent Orders */}
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 4, overflow: 'hidden' }}>
          <div style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--color-border)' }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>Recent Orders</span>
            <button style={{ fontSize: 11.5, color: GOLD, background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 3, padding: 0, fontWeight: 500 }}>
              View All <ChevronRight size={12} />
            </button>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={TH}>Order</th>
                <th style={TH}>Customer</th>
                <th style={TH}>Design</th>
                <th style={{ ...TH, textAlign: 'right' }}>Balance</th>
                <th style={TH}>Delivery</th>
                <th style={TH}>Status</th>
              </tr>
            </thead>
            <tbody>
              {mockRecentOrders.map(r => (
                <tr key={r.orderNo} style={{ cursor: 'pointer' }} onMouseEnter={e => (e.currentTarget.style.background = 'hsl(var(--muted))')} onMouseLeave={e => (e.currentTarget.style.background = '')}>
                  <td style={TD}><div style={{ fontWeight: 600, fontSize: 12 }}>{r.orderNo.replace('ORD-2026-', '#')}</div></td>
                  <td style={TD}>{r.customer}</td>
                  <td style={{ ...TDm, maxWidth: 110, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.design}</td>
                  <td style={{ ...TD, textAlign: 'right', fontWeight: 600, color: r.balance > 0 ? RED : 'var(--color-foreground)' }}>{fmt(r.balance)}</td>
                  <td style={{ ...TDm, whiteSpace: 'nowrap' }}>{r.delivery}</td>
                  <td style={TD}><Badge status={r.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pending Approvals */}
        <div style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 4, overflow: 'hidden' }}>
          <div style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--color-border)' }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>Pending Approvals</span>
            <button
              onClick={() => navigate('/approvals')}
              style={{ fontSize: 11.5, color: GOLD, background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 3, padding: 0, fontWeight: 500 }}
            >
              View All ({pendingCount}) <ChevronRight size={12} />
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {realPendingList && realPendingList.length > 0 ? (
              realPendingList.map((r, i) => (
                <div key={r.id} style={{
                  padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 5,
                  borderBottom: i < realPendingList.length - 1 ? '1px solid var(--color-border)' : 'none',
                  cursor: 'pointer',
                }}
                  onClick={() => navigate('/approvals')}
                  onMouseEnter={e => (e.currentTarget.style.background = 'hsl(var(--muted))')}
                  onMouseLeave={e => (e.currentTarget.style.background = '')}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>{r.requestNumber}</span>
                      <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{r.title}</span>
                    </div>
                    {r.isSensitive && (
                      <span style={{ fontSize: 10, background: 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)', color: 'hsl(var(--primary))', padding: '1px 5px', borderRadius: 3, fontWeight: 600 }}>
                        OTP Required
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--color-foreground)' }}>{r.reason}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                    <span>{r.requester?.name || 'Staff'} · {r.branch?.name || 'Main'}</span>
                    {r.amount && <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{fmt(r.amount)}</span>}
                    <span style={{ marginLeft: 'auto' }}>{new Date(r.createdAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}</span>
                  </div>
                </div>
              ))
            ) : (!realPendingList && mockPendingApprovals.length > 0) ? (
              mockPendingApprovals.map((r, i) => (
                <div key={r.id} style={{
                  padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 5,
                  borderBottom: i < mockPendingApprovals.length - 1 ? '1px solid var(--color-border)' : 'none',
                  cursor: 'pointer',
                }}
                  onClick={() => navigate('/approvals')}
                  onMouseEnter={e => (e.currentTarget.style.background = 'hsl(var(--muted))')}
                  onMouseLeave={e => (e.currentTarget.style.background = '')}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>{r.type}</span>
                      <Badge status={r.priority} />
                    </div>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>{r.reason}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                    <span>{r.user} · {r.branch}</span>
                    {r.amount && <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{fmt(r.amount)}</span>}
                    <span style={{ marginLeft: 'auto' }}>{r.date}</span>
                  </div>
                </div>
              ))
            ) : (
              <div style={{ padding: 24, textAlign: 'center', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                No pending approvals
              </div>
            )}
          </div>
        </div>
      </div>

    </div>

    {goldRateOpen && (
      <GoldRatePanel
        rates={MOCK_GOLD_RATES}
        onClose={() => setGoldRateOpen(false)}
      />
    )}
    </>
  )
}

