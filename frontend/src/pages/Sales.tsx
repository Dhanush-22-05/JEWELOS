import { useState, useMemo, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Search, Plus, Eye, FileText, Filter, ShoppingBag,
  Download, Printer, X, SlidersHorizontal, Calendar,
  ArrowUpRight, ArrowDownRight, RefreshCw, CheckCircle2,
  Clock, AlertCircle
} from 'lucide-react'
import { toast } from 'sonner'
import { useSalesInvoices } from '@/api/salesApi'

// ─── Types ───────────────────────────────────────────────────────────────────

export interface SalesInvoiceRow {
  id: string
  invoiceNo: string
  date: string
  dueDate?: string | null
  customer: string
  customerPhone?: string
  items: number
  grossWeight: number
  netWeight: number
  totalAmount: number
  paidAmount: number
  balanceAmount: number
  status: 'PAID' | 'PARTIALLY_PAID' | 'PENDING' | 'CANCELLED'
  payments?: Array<{ mode: string; amount: number; paymentDate?: string }>
  lineItems?: Array<{ name: string; metal: string; purity: string; grossWeight: number; totalAmount: number }>
}

// ─── Formatters ───────────────────────────────────────────────────────────────

const fmt = (n?: number | null) => {
  if (n === null || n === undefined || isNaN(n)) return '₹0'
  return '₹' + Math.round(n).toLocaleString('en-IN')
}

const fmtWt = (n?: number | null) => {
  if (n === null || n === undefined || isNaN(n)) return '0.000g'
  return Number(n).toFixed(3) + 'g'
}

type DatePreset = 'all' | 'today' | 'yesterday' | 'this_week' | 'this_month' | 'last_month' | 'custom'

// ─── Component ───────────────────────────────────────────────────────────────

export function Sales() {
  const navigate = useNavigate()
  const { data: serverInvoices, isLoading, isError, error, refetch } = useSalesInvoices()

  // Advanced Filters State
  const [showFilters, setShowFilters] = useState(false)
  const [search, setSearch] = useState('')
  const [datePreset, setDatePreset] = useState<DatePreset>('all')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [paymentModeFilter, setPaymentModeFilter] = useState('')
  const [minAmount, setMinAmount] = useState('')
  const [maxAmount, setMaxAmount] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 10

  // Selected Invoice Modal State
  const [selectedInvoice, setSelectedInvoice] = useState<SalesInvoiceRow | null>(null)

  // Map server invoices — strictly authoritative persisted records from database
  const allInvoices = useMemo<SalesInvoiceRow[]>(() => {
    if (serverInvoices && Array.isArray(serverInvoices)) {
      return serverInvoices.map((inv: any) => {
        const custName = inv.customer
          ? `${inv.customer.firstName || ''} ${inv.customer.lastName || ''}`.trim() || 'Walk-in'
          : 'Walk-in'
        const custPhone = inv.customer?.mobile || ''

        let derivedStatus: SalesInvoiceRow['status'] = 'PENDING'
        if (inv.status === 'CANCELLED') derivedStatus = 'CANCELLED'
        else if (Number(inv.balanceAmount) <= 0 && Number(inv.paidAmount) > 0) derivedStatus = 'PAID'
        else if (Number(inv.paidAmount) > 0 && Number(inv.balanceAmount) > 0) derivedStatus = 'PARTIALLY_PAID'
        else if (inv.status === 'PAID') derivedStatus = 'PAID'
        else if (inv.status === 'PARTIALLY_PAID') derivedStatus = 'PARTIALLY_PAID'

        return {
          id: inv.id,
          invoiceNo: inv.invoiceNumber,
          date: inv.invoiceDate || inv.createdAt,
          dueDate: inv.dueDate,
          customer: custName,
          customerPhone: custPhone,
          items: inv.items?.length || 1,
          grossWeight: Number(inv.totalGrossWeight || 0),
          netWeight: Number(inv.totalNetWeight || 0),
          totalAmount: Number(inv.grandTotal || 0),
          paidAmount: Number(inv.paidAmount || 0),
          balanceAmount: Number(inv.balanceAmount || 0),
          status: derivedStatus,
          payments: inv.payments?.map((p: any) => ({
            mode: p.paymentMode,
            amount: Number(p.amount || 0),
            paymentDate: p.paymentDate,
          })),
          lineItems: inv.items?.map((it: any) => ({
            name: it.name,
            metal: it.itemType || it.product?.metalType || 'Gold',
            purity: it.purity || it.product?.purity || '22K',
            grossWeight: Number(it.grossWeight || 0),
            totalAmount: Number(it.totalAmount || 0),
          })),
        }
      })
    }
    return []
  }, [serverInvoices])

  // Count active filters
  const activeFilterCount = useMemo(() => {
    let count = 0
    if (datePreset !== 'all') count++
    if (startDate) count++
    if (endDate) count++
    if (statusFilter) count++
    if (paymentModeFilter) count++
    if (minAmount) count++
    if (maxAmount) count++
    if (search) count++
    return count
  }, [datePreset, startDate, endDate, statusFilter, paymentModeFilter, minAmount, maxAmount, search])

  // Filter Logic
  const filteredInvoices = useMemo(() => {
    return allInvoices.filter(inv => {
      // 1. Search filter
      if (search) {
        const q = search.toLowerCase()
        const matchesNo = inv.invoiceNo.toLowerCase().includes(q)
        const matchesCust = inv.customer.toLowerCase().includes(q)
        const matchesPhone = (inv.customerPhone || '').includes(q)
        if (!matchesNo && !matchesCust && !matchesPhone) return false
      }

      // 2. Status filter
      if (statusFilter && inv.status !== statusFilter) {
        return false
      }

      // 3. Amount Range filter
      if (minAmount && inv.totalAmount < Number(minAmount)) return false
      if (maxAmount && inv.totalAmount > Number(maxAmount)) return false

      // 4. Payment Mode filter
      if (paymentModeFilter) {
        if (!inv.payments || !inv.payments.some(p => p.mode === paymentModeFilter)) {
          return false
        }
      }

      // 5. Date boundaries filter
      const invDate = new Date(inv.date)
      if (isNaN(invDate.getTime())) return true

      if (datePreset === 'today') {
        const today = new Date().toDateString()
        if (invDate.toDateString() !== today) return false
      } else if (datePreset === 'yesterday') {
        const yest = new Date()
        yest.setDate(yest.getDate() - 1)
        if (invDate.toDateString() !== yest.toDateString()) return false
      } else if (datePreset === 'this_week') {
        const weekAgo = new Date()
        weekAgo.setDate(weekAgo.getDate() - 7)
        if (invDate < weekAgo) return false
      } else if (datePreset === 'this_month') {
        const now = new Date()
        if (invDate.getMonth() !== now.getMonth() || invDate.getFullYear() !== now.getFullYear()) return false
      } else if (datePreset === 'last_month') {
        const now = new Date()
        const lastMonth = now.getMonth() === 0 ? 11 : now.getMonth() - 1
        const lastMonthYear = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear()
        if (invDate.getMonth() !== lastMonth || invDate.getFullYear() !== lastMonthYear) return false
      } else if (datePreset === 'custom') {
        if (startDate && new Date(inv.date.slice(0, 10)) < new Date(startDate)) return false
        if (endDate && new Date(inv.date.slice(0, 10)) > new Date(endDate)) return false
      }

      return true
    })
  }, [allInvoices, search, statusFilter, minAmount, maxAmount, paymentModeFilter, datePreset, startDate, endDate])

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1)
  }, [search, datePreset, startDate, endDate, statusFilter, paymentModeFilter, minAmount, maxAmount])

  const totalPages = Math.max(1, Math.ceil(filteredInvoices.length / pageSize))
  const paginatedInvoices = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredInvoices.slice(start, start + pageSize)
  }, [filteredInvoices, currentPage, pageSize])

  // Financial Totals
  const totals = useMemo(() => {
    return filteredInvoices.reduce((acc, row) => ({
      invoiced: acc.invoiced + row.totalAmount,
      paid: acc.paid + row.paidAmount,
      due: acc.due + row.balanceAmount,
    }), { invoiced: 0, paid: 0, due: 0 })
  }, [filteredInvoices])

  const handleResetFilters = () => {
    setSearch('')
    setDatePreset('all')
    setStartDate('')
    setEndDate('')
    setStatusFilter('')
    setPaymentModeFilter('')
    setMinAmount('')
    setMaxAmount('')
    setCurrentPage(1)
    toast.info('Invoice filters reset')
  }

  const handleExportCSV = () => {
    if (filteredInvoices.length === 0) {
      toast.error('No invoices to export')
      return
    }

    const headers = ['Invoice No', 'Date', 'Customer', 'Phone', 'Items', 'Gross Wt', 'Net Wt', 'Total Amount', 'Paid Amount', 'Balance Due', 'Status']
    const escapeCSV = (val: string | number | undefined) => `"${String(val ?? '').replace(/"/g, '""')}"`

    const csvContent = [
      headers.map(escapeCSV).join(','),
      ...filteredInvoices.map(row => [
        row.invoiceNo,
        row.date.slice(0, 10),
        row.customer,
        row.customerPhone || '',
        row.items,
        row.grossWeight.toFixed(3),
        row.netWeight.toFixed(3),
        row.totalAmount,
        row.paidAmount,
        row.balanceAmount,
        row.status,
      ].map(escapeCSV).join(','))
    ].join('\r\n')

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `sales_invoices_${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    toast.success('Invoices CSV exported successfully!')
  }

  const handlePrint = () => {
    window.print()
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Page Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>Sales Invoices</h1>
          <p style={{ fontSize: 12.5, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
            Manage, filter, and track customer invoices, weights, and collections
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Advanced Filter Toggle Button */}
          <button
            onClick={() => setShowFilters(prev => !prev)}
            className={`btn ${showFilters || activeFilterCount > 0 ? 'btn-primary' : 'btn-secondary'} btn-sm`}
            style={{ display: 'flex', gap: 6, alignItems: 'center', position: 'relative' }}
            title="Toggle Advanced Filters"
            data-testid="sales-filter-btn"
          >
            <SlidersHorizontal size={14} />
            <span>Filter</span>
            {activeFilterCount > 0 && (
              <span
                data-testid="sales-filter-badge"
                style={{
                  background: showFilters ? '#ffffff' : 'hsl(var(--primary))',
                  color: showFilters ? 'hsl(var(--primary))' : '#ffffff',
                  borderRadius: '50%',
                  width: 16,
                  height: 16,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 10,
                  fontWeight: 700,
                }}
              >
                {activeFilterCount}
              </span>
            )}
          </button>

          {/* Export CSV */}
          <button
            onClick={handleExportCSV}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
            title="Export filtered invoices to CSV"
            data-testid="sales-export-csv-btn"
          >
            <Download size={14} /> Export CSV
          </button>

          {/* Print */}
          <button
            onClick={handlePrint}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
            title="Print invoice list"
          >
            <Printer size={14} /> Print
          </button>

          {/* New Sale Button */}
          <button
            onClick={() => navigate('/pos')}
            className="btn btn-primary btn-sm"
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
            data-testid="sales-new-sale-btn"
          >
            <ShoppingBag size={14} /> New Sale
          </button>
        </div>
      </div>

      {/* Summary KPI Cards Ribbon */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: 12,
      }}>
        <div style={{ background: 'var(--color-card)', padding: '12px 16px', borderRadius: 8, border: '1px solid var(--color-border)' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Invoices in View</div>
          <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 2 }}>{filteredInvoices.length}</div>
        </div>
        <div style={{ background: 'var(--color-card)', padding: '12px 16px', borderRadius: 8, border: '1px solid var(--color-border)' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Total Invoiced</div>
          <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 2 }}>{fmt(totals.invoiced)}</div>
        </div>
        <div style={{ background: 'var(--color-card)', padding: '12px 16px', borderRadius: 8, border: '1px solid var(--color-border)' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Total Collected</div>
          <div style={{ fontSize: 20, fontWeight: 700, color: 'hsl(142,70%,35%)', marginTop: 2 }}>{fmt(totals.paid)}</div>
        </div>
        <div style={{ background: 'var(--color-card)', padding: '12px 16px', borderRadius: 8, border: '1px solid var(--color-border)' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>Outstanding Balance</div>
          <div style={{ fontSize: 20, fontWeight: 700, color: totals.due > 0 ? 'hsl(0,75%,45%)' : 'var(--color-muted-foreground)', marginTop: 2 }}>
            {fmt(totals.due)}
          </div>
        </div>
      </div>

      {/* ─── Interactive Advanced Filter Drawer ─────────────────────────── */}
      {(showFilters || activeFilterCount > 0) && (
        <div
          data-testid="sales-advanced-filters-panel"
          style={{
            background: 'var(--color-card)',
            borderRadius: 8,
            border: '1px solid var(--color-border)',
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
            boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--color-border)', paddingBottom: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Filter size={15} style={{ color: 'hsl(var(--primary))' }} />
              <span style={{ fontSize: 13, fontWeight: 600 }}>Invoice Advanced Filters</span>
              {activeFilterCount > 0 && (
                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>({activeFilterCount} applied)</span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button
                onClick={handleResetFilters}
                className="btn btn-secondary"
                style={{ fontSize: 11, padding: '3px 8px', height: 'auto' }}
                data-testid="sales-reset-filters-btn"
              >
                Reset All
              </button>
              <button
                onClick={() => setShowFilters(false)}
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}
              >
                <X size={15} />
              </button>
            </div>
          </div>

          {/* Quick Date Presets */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Period:</span>
            {[
              { id: 'all', label: 'All Time' },
              { id: 'today', label: 'Today' },
              { id: 'yesterday', label: 'Yesterday' },
              { id: 'this_week', label: 'This Week' },
              { id: 'this_month', label: 'This Month' },
              { id: 'last_month', label: 'Last Month' },
              { id: 'custom', label: 'Custom Range' },
            ].map(p => (
              <button
                key={p.id}
                onClick={() => {
                  setDatePreset(p.id as DatePreset)
                  if (p.id !== 'custom') {
                    setStartDate('')
                    setEndDate('')
                  }
                }}
                style={{
                  padding: '3px 10px',
                  borderRadius: 14,
                  fontSize: 11,
                  fontWeight: datePreset === p.id ? 600 : 400,
                  background: datePreset === p.id ? 'hsla(38,90%,50%,0.15)' : 'hsl(var(--muted))',
                  color: datePreset === p.id ? 'hsl(var(--primary))' : 'var(--color-foreground)',
                  border: datePreset === p.id ? '1px solid hsla(38,90%,50%,0.4)' : '1px solid var(--color-border)',
                  cursor: 'pointer',
                }}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Detailed Filter Inputs */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 12,
          }}>
            {/* Custom Start Date */}
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                From Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={e => {
                  setDatePreset('custom')
                  setStartDate(e.target.value)
                }}
                style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', fontSize: 12 }}
              />
            </div>

            {/* Custom End Date */}
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                To Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={e => {
                  setDatePreset('custom')
                  setEndDate(e.target.value)
                }}
                style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', fontSize: 12 }}
              />
            </div>

            {/* Status Filter */}
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                Payment Status
              </label>
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', fontSize: 12 }}
              >
                <option value="">All Statuses</option>
                <option value="PAID">Fully Paid</option>
                <option value="PARTIALLY_PAID">Partially Paid</option>
                <option value="PENDING">Pending / Unpaid</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>

            {/* Min Amount */}
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                Min Amount (₹)
              </label>
              <input
                type="number"
                placeholder="0"
                value={minAmount}
                onChange={e => setMinAmount(e.target.value)}
                style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', fontSize: 12 }}
              />
            </div>

            {/* Max Amount */}
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                Max Amount (₹)
              </label>
              <input
                type="number"
                placeholder="No limit"
                value={maxAmount}
                onChange={e => setMaxAmount(e.target.value)}
                style={{ width: '100%', padding: '6px 8px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', fontSize: 12 }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Search Bar */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        background: 'var(--color-card)',
        padding: '10px 14px',
        borderRadius: 8,
        border: '1px solid var(--color-border)',
        gap: 10,
      }}>
        <Search size={16} style={{ color: 'var(--color-muted-foreground)' }} />
        <input
          type="text"
          placeholder="Search invoices by invoice number, customer name, mobile..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{
            flex: 1,
            border: 'none',
            background: 'transparent',
            outline: 'none',
            fontSize: 13,
            color: 'var(--color-foreground)',
          }}
          data-testid="sales-search-input"
        />
        {search && (
          <button
            onClick={() => setSearch('')}
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* ─── Loading & Error Indicators ─────────────────────────────────── */}
      {isLoading && (
        <div style={{
          background: 'var(--color-card)',
          borderRadius: 8,
          border: '1px solid var(--color-border)',
          padding: '30px 20px',
          textAlign: 'center',
          color: 'var(--color-muted-foreground)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 10,
        }}>
          <RefreshCw size={22} className="animate-spin" style={{ color: 'hsl(var(--primary))' }} />
          <div style={{ fontSize: 13, fontWeight: 600 }}>Loading sales invoices from database...</div>
        </div>
      )}

      {isError && !isLoading && (
        <div style={{
          background: 'hsla(0,70%,50%,0.08)',
          border: '1px solid hsla(0,70%,50%,0.3)',
          borderRadius: 8,
          padding: 16,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          color: 'hsl(0,75%,45%)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <AlertCircle size={20} />
            <div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>
                {(error as any)?.status === 403
                  ? 'Permission Denied: You do not have permission to view sales invoices.'
                  : (error as any)?.status === 401
                  ? 'Authentication Required'
                  : 'Failed to load sales invoices'}
              </div>
              <div style={{ fontSize: 12, opacity: 0.9 }}>
                {(error as any)?.message || 'An error occurred while fetching invoices from server.'}
              </div>
            </div>
          </div>
          <button
            onClick={() => refetch()}
            className="btn btn-secondary"
            style={{ fontSize: 12, padding: '6px 12px' }}
          >
            Retry
          </button>
        </div>
      )}

      {/* ─── Invoices Data Table ────────────────────────────────────────── */}
      <div style={{
        background: 'var(--color-card)',
        borderRadius: 8,
        border: '1px solid var(--color-border)',
        overflow: 'hidden',
      }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)', textAlign: 'left', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                <th style={{ padding: '12px 14px' }}>Invoice No</th>
                <th style={{ padding: '12px 14px' }}>Date</th>
                <th style={{ padding: '12px 14px' }}>Customer</th>
                <th style={{ padding: '12px 14px', textAlign: 'center' }}>Items</th>
                <th style={{ padding: '12px 14px', textAlign: 'right' }}>Gross Wt</th>
                <th style={{ padding: '12px 14px', textAlign: 'right' }}>Net Wt</th>
                <th style={{ padding: '12px 14px', textAlign: 'right' }}>Total Amount</th>
                <th style={{ padding: '12px 14px', textAlign: 'right' }}>Paid</th>
                <th style={{ padding: '12px 14px', textAlign: 'right' }}>Balance Due</th>
                <th style={{ padding: '12px 14px', textAlign: 'center' }}>Status</th>
                <th style={{ padding: '12px 14px', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginatedInvoices.map(row => (
                <tr
                  key={row.id}
                  style={{ borderBottom: '1px solid var(--color-border)', transition: 'background 0.15s' }}
                  onMouseEnter={e => e.currentTarget.style.background = 'hsl(var(--muted))'}
                  onMouseLeave={e => e.currentTarget.style.background = ''}
                >
                  <td style={{ padding: '12px 14px', fontWeight: 600, color: 'hsl(var(--primary))' }}>
                    {row.invoiceNo}
                  </td>
                  <td style={{ padding: '12px 14px', color: 'var(--color-muted-foreground)', fontSize: 12 }}>
                    {new Date(row.date).toLocaleDateString('en-IN')}
                  </td>
                  <td style={{ padding: '12px 14px' }}>
                    <div style={{ fontWeight: 500 }}>{row.customer}</div>
                    {row.customerPhone && (
                      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{row.customerPhone}</div>
                    )}
                  </td>
                  <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                    <span style={{ background: 'hsl(var(--muted))', padding: '2px 8px', borderRadius: 10, fontSize: 12 }}>
                      {row.items}
                    </span>
                  </td>
                  <td style={{ padding: '12px 14px', textAlign: 'right' }}>{fmtWt(row.grossWeight)}</td>
                  <td style={{ padding: '12px 14px', textAlign: 'right' }}>{fmtWt(row.netWeight)}</td>
                  <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 700 }}>{fmt(row.totalAmount)}</td>
                  <td style={{ padding: '12px 14px', textAlign: 'right', color: 'hsl(142,70%,35%)', fontWeight: 600 }}>
                    {fmt(row.paidAmount)}
                  </td>
                  <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 600, color: row.balanceAmount > 0 ? 'hsl(0,75%,45%)' : 'var(--color-muted-foreground)' }}>
                    {fmt(row.balanceAmount)}
                  </td>
                  <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                    <span style={{
                      padding: '3px 8px',
                      borderRadius: 12,
                      fontSize: 11,
                      fontWeight: 600,
                      background: row.status === 'PAID' ? 'hsla(142,60%,45%,0.18)' : row.status === 'PARTIALLY_PAID' ? 'hsla(38,90%,50%,0.18)' : 'hsla(0,70%,50%,0.15)',
                      color: row.status === 'PAID' ? 'hsl(var(--success, 142 70% 45%))' : row.status === 'PARTIALLY_PAID' ? 'hsl(var(--primary))' : 'hsl(var(--destructive))',
                      border: `1px solid ${row.status === 'PAID' ? 'hsla(142,60%,45%,0.35)' : row.status === 'PARTIALLY_PAID' ? 'hsla(38,90%,50%,0.35)' : 'hsla(0,70%,50%,0.3)'}`,
                    }}>
                      {row.status}
                    </span>
                  </td>
                  <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
                      <button
                        onClick={() => setSelectedInvoice(row)}
                        title="View Invoice Details"
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 4 }}
                        data-testid={`view-invoice-${row.invoiceNo}`}
                      >
                        <Eye size={15} />
                      </button>
                      <button
                        onClick={() => {
                          setSelectedInvoice(row)
                          setTimeout(() => window.print(), 100)
                        }}
                        title="Print Invoice"
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 4 }}
                      >
                        <Printer size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

              {filteredInvoices.length === 0 && !isLoading && !isError && (
                <tr>
                  <td colSpan={11} style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--color-muted-foreground)' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                      <FileText size={32} style={{ opacity: 0.4 }} />
                      <div style={{ fontWeight: 600, fontSize: 14 }}>No sales invoices found</div>
                      <div style={{ fontSize: 12 }}>
                        {allInvoices.length === 0
                          ? 'No invoices have been created yet. Create a sale via POS or New Invoice button.'
                          : 'No sales invoices match the applied filter criteria.'}
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        {filteredInvoices.length > 0 && (
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '12px 16px',
            borderTop: '1px solid var(--color-border)',
            background: 'hsl(var(--muted))',
            fontSize: 12,
            color: 'var(--color-muted-foreground)',
          }}>
            <div>
              Showing {Math.min((currentPage - 1) * pageSize + 1, filteredInvoices.length)} to {Math.min(currentPage * pageSize, filteredInvoices.length)} of {filteredInvoices.length} invoices
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="btn btn-secondary"
                style={{ fontSize: 11, padding: '4px 10px', height: 'auto' }}
              >
                Previous
              </button>
              <span style={{ fontSize: 12, fontWeight: 600, padding: '0 6px' }}>
                Page {currentPage} of {totalPages}
              </span>
              <button
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="btn btn-secondary"
                style={{ fontSize: 11, padding: '4px 10px', height: 'auto' }}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ─── Invoice Quick View / Print Modal ────────────────────────────── */}
      {selectedInvoice && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: 20,
        }}>
          <div style={{
            background: 'var(--color-card)',
            borderRadius: 10,
            maxWidth: 650,
            width: '100%',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: '0 10px 30px rgba(0,0,0,0.2)',
            overflow: 'hidden',
          }}>
            <div style={{
              padding: '16px 20px',
              borderBottom: '1px solid var(--color-border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'hsl(var(--muted))',
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Invoice {selectedInvoice.invoiceNo}</h3>
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  Date: {new Date(selectedInvoice.date).toLocaleDateString('en-IN')} | Customer: {selectedInvoice.customer}
                </div>
              </div>
              <button
                onClick={() => setSelectedInvoice(null)}
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: 20, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Financial Summary */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: 10,
                background: 'hsl(var(--muted))',
                padding: 12,
                borderRadius: 8,
                fontSize: 12,
              }}>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)', display: 'block' }}>Total Invoiced</span>
                  <strong style={{ fontSize: 15 }}>{fmt(selectedInvoice.totalAmount)}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)', display: 'block' }}>Paid Amount</span>
                  <strong style={{ fontSize: 15, color: 'hsl(142,70%,35%)' }}>{fmt(selectedInvoice.paidAmount)}</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--color-muted-foreground)', display: 'block' }}>Balance Due</span>
                  <strong style={{ fontSize: 15, color: selectedInvoice.balanceAmount > 0 ? 'hsl(0,75%,45%)' : 'var(--color-muted-foreground)' }}>
                    {fmt(selectedInvoice.balanceAmount)}
                  </strong>
                </div>
              </div>

              {/* Weights Summary */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 10,
                background: 'hsl(var(--muted))',
                padding: 12,
                borderRadius: 8,
                fontSize: 12,
              }}>
                <div>Gross Weight: <strong>{fmtWt(selectedInvoice.grossWeight)}</strong></div>
                <div>Net Weight: <strong>{fmtWt(selectedInvoice.netWeight)}</strong></div>
              </div>

              {/* Line Items if available */}
              {selectedInvoice.lineItems && selectedInvoice.lineItems.length > 0 && (
                <div>
                  <h4 style={{ fontSize: 13, fontWeight: 600, margin: '0 0 8px 0' }}>Items</h4>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--color-border)', color: 'var(--color-muted-foreground)', textAlign: 'left' }}>
                        <th style={{ padding: '6px 0' }}>Description</th>
                        <th style={{ padding: '6px 0' }}>Metal</th>
                        <th style={{ padding: '6px 0', textAlign: 'right' }}>Gross Wt</th>
                        <th style={{ padding: '6px 0', textAlign: 'right' }}>Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedInvoice.lineItems.map((item, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid var(--color-border)' }}>
                          <td style={{ padding: '8px 0', fontWeight: 500 }}>{item.name}</td>
                          <td style={{ padding: '8px 0' }}>{item.metal} ({item.purity})</td>
                          <td style={{ padding: '8px 0', textAlign: 'right' }}>{fmtWt(item.grossWeight)}</td>
                          <td style={{ padding: '8px 0', textAlign: 'right', fontWeight: 600 }}>{fmt(item.totalAmount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div style={{
              padding: '12px 20px',
              borderTop: '1px solid var(--color-border)',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 8,
              background: 'hsl(var(--muted))',
            }}>
              <button
                onClick={() => window.print()}
                className="btn btn-secondary"
                style={{ fontSize: 12, padding: '6px 12px', display: 'flex', gap: 6, alignItems: 'center' }}
              >
                <Printer size={14} /> Print
              </button>
              <button
                onClick={() => setSelectedInvoice(null)}
                className="btn btn-primary"
                style={{ fontSize: 12, padding: '6px 14px' }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
