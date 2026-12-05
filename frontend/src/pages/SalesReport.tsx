import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Search, Download, Printer, Filter, Calendar,
  BarChart3, FileText, Layers, Scale, CreditCard,
  Percent, AlertCircle, RefreshCw, X, ChevronRight,
  TrendingUp, TrendingDown, CheckCircle2, AlertTriangle,
  Building2, ArrowUpRight, ArrowDownRight, Eye, ChevronLeft,
  SlidersHorizontal, Info, ShieldCheck, Clock, Check
} from 'lucide-react'
import {
  ResponsiveContainer, AreaChart, Area, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend
} from 'recharts'
import { toast } from 'sonner'
import {
  reportsApi,
  type ReportFilterParams,
  type SalesSummaryReportData,
  type MetalWeightsReportData,
  type PaymentsOutstandingReportData,
  type ProfitMakingChargesReportData,
} from '@/api/reportsApi'

// ─── Formatters & Helpers ─────────────────────────────────────────────────────

const fmt = (n?: number | null) => {
  if (n === null || n === undefined || isNaN(n)) return '₹0'
  return '₹' + Math.round(n).toLocaleString('en-IN')
}

const fmtDec = (n?: number | null) => {
  if (n === null || n === undefined || isNaN(n)) return '₹0.00'
  return '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

const fmtWt = (n?: number | null) => {
  if (n === null || n === undefined || isNaN(n)) return '0.000g'
  return Number(n).toFixed(3) + 'g'
}

const fmtPct = (n?: number | null) => {
  if (n === null || n === undefined || isNaN(n)) return 'N/A'
  return `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`
}

type TabType = 'SUMMARY' | 'WEIGHTS' | 'PAYMENTS' | 'PROFIT'

interface PresetOption {
  key: ReportFilterParams['preset']
  label: string
}

const DATE_PRESETS: PresetOption[] = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'this_week', label: 'This Week' },
  { key: 'this_month', label: 'This Month' },
  { key: 'last_30_days', label: 'Last 30 Days' },
  { key: 'last_month', label: 'Last Month' },
  { key: 'this_quarter', label: 'This Qtr' },
  { key: 'this_year', label: 'This Year' },
  { key: 'all_time', label: 'All Time' },
  { key: 'custom', label: 'Custom' },
]

// ─── CSV Download Utility ─────────────────────────────────────────────────────

function downloadCSV(filename: string, headers: string[], rows: (string | number | null | undefined)[][]) {
  const escapeCSV = (val: string | number | null | undefined) => {
    if (val === null || val === undefined) return '""'
    const str = String(val).replace(/"/g, '""')
    return `"${str}"`
  }

  const csvContent = [
    headers.map(escapeCSV).join(','),
    ...rows.map(row => row.map(escapeCSV).join(','))
  ].join('\r\n')

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.setAttribute('href', url)
  link.setAttribute('download', `${filename}_${new Date().toISOString().slice(0, 10)}.csv`)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
  toast.success('Report CSV exported successfully!')
}

// ─── Main SalesReport Component ───────────────────────────────────────────────

export function SalesReport() {
  const [searchParams, setSearchParams] = useSearchParams()
  const urlTab = (searchParams.get('tab') || '').toUpperCase()
  const initialTab: TabType = ['SUMMARY', 'WEIGHTS', 'PAYMENTS', 'PROFIT'].includes(urlTab) ? urlTab as TabType : 'SUMMARY'
  const [activeTab, setActiveTab] = useState<TabType>(initialTab)
  const [showFilters, setShowFilters] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setActiveTab(initialTab)
  }, [initialTab])

  const handleTabChange = (tab: TabType) => {
    setActiveTab(tab)
    setSearchParams(tab === 'SUMMARY' ? {} : { tab: tab.toLowerCase() })
  }

  // Filter State
  const [filters, setFilters] = useState<ReportFilterParams>({
    preset: 'this_month',
    startDate: '',
    endDate: '',
    branchId: '',
    metal: '',
    purity: '',
    status: '',
    paymentMode: '',
    paymentStatus: '',
    search: '',
    page: 1,
    limit: 25,
  })

  // Payments report sub-view
  const [paymentsSubView, setPaymentsSubView] = useState<'CUSTOMERS' | 'INVOICES' | 'ADVANCES'>('CUSTOMERS')

  // Summary report trend metric
  const [summaryChartMetric, setSummaryChartMetric] = useState<'REVENUE' | 'INVOICES'>('REVENUE')

  // Report Data States
  const [summaryData, setSummaryData] = useState<SalesSummaryReportData | null>(null)
  const [metalWeightsData, setMetalWeightsData] = useState<MetalWeightsReportData | null>(null)
  const [paymentsData, setPaymentsData] = useState<PaymentsOutstandingReportData | null>(null)
  const [profitData, setProfitData] = useState<ProfitMakingChargesReportData | null>(null)

  // Interactive Invoice Inspection Modal State
  const [inspectingInvoice, setInspectingInvoice] = useState<any | null>(null)

  // Count active filters (ignoring default preset/page/limit)
  const activeFilterCount = useMemo(() => {
    let count = 0
    if (filters.preset && filters.preset !== 'this_month') count++
    if (filters.startDate) count++
    if (filters.endDate) count++
    if (filters.branchId) count++
    if (filters.metal) count++
    if (filters.purity) count++
    if (filters.status) count++
    if (filters.paymentMode) count++
    if (filters.paymentStatus) count++
    if (filters.search) count++
    return count
  }, [filters])

  // Fetch report data based on active tab
  const fetchActiveReport = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      if (activeTab === 'SUMMARY') {
        const data = await reportsApi.getSalesSummary(filters)
        setSummaryData(data)
      } else if (activeTab === 'WEIGHTS') {
        const data = await reportsApi.getMetalWeights(filters)
        setMetalWeightsData(data)
      } else if (activeTab === 'PAYMENTS') {
        const data = await reportsApi.getPaymentsOutstanding(filters)
        setPaymentsData(data)
      } else if (activeTab === 'PROFIT') {
        const data = await reportsApi.getProfitMakingCharges(filters)
        setProfitData(data)
      }
    } catch (err: any) {
      console.error('Failed to load sales report:', err)
      setError(err?.message || 'Failed to load report data from server.')
      toast.error(err?.message || 'Failed to load report data')
    } finally {
      setLoading(false)
    }
  }, [activeTab, filters])

  useEffect(() => {
    fetchActiveReport()
  }, [fetchActiveReport])

  // Filter handlers
  const handlePresetChange = (preset: ReportFilterParams['preset']) => {
    setFilters(prev => ({
      ...prev,
      preset,
      startDate: preset === 'custom' ? prev.startDate : '',
      endDate: preset === 'custom' ? prev.endDate : '',
      page: 1,
    }))
  }

  const handleFilterChange = (field: keyof ReportFilterParams, value: any) => {
    setFilters(prev => ({
      ...prev,
      [field]: value,
      page: field === 'page' ? value : 1,
    }))
  }

  const handleResetFilters = () => {
    setFilters({
      preset: 'this_month',
      startDate: '',
      endDate: '',
      branchId: '',
      metal: '',
      purity: '',
      status: '',
      paymentMode: '',
      paymentStatus: '',
      search: '',
      page: 1,
      limit: 25,
    })
    toast.info('Filters reset to default')
  }

  const handlePrint = () => {
    window.print()
  }

  // ─── CSV Export Handlers ────────────────────────────────────────────────────

  const handleExportCSV = () => {
    if (activeTab === 'SUMMARY') {
      if (!summaryData || !summaryData.trend || summaryData.trend.length === 0) {
        toast.error('No summary data to export')
        return
      }
      const headers = ['Date', 'Invoices', 'Gross Sales', 'Discounts', 'Returns', 'Net Sales', 'Applicable Tax', 'Grand Total', 'Paid Amount']
      const rows = summaryData.trend.map(t => [
        t.date,
        t.invoices,
        t.grossSales,
        t.discounts,
        t.returns,
        t.netSales,
        t.tax,
        t.grandTotal,
        t.paid,
      ])
      downloadCSV('sales_summary_trend', headers, rows)
    } else if (activeTab === 'WEIGHTS') {
      if (!metalWeightsData || !metalWeightsData.detailedRows || metalWeightsData.detailedRows.length === 0) {
        toast.error('No metal weight data to export')
        return
      }
      const headers = [
        'Invoice Number', 'Date', 'Customer', 'Branch', 'Item Name',
        'Tag/SKU', 'Metal', 'Purity', 'Qty', 'Gross Weight (g)',
        'Net Weight (g)', 'Fine Weight (g)', 'Metal Rate', 'Metal Value',
        'Making Charges', 'Discount', 'Item Total'
      ]
      const rows = metalWeightsData.detailedRows.map(r => [
        r.invoiceNumber,
        r.invoiceDate,
        r.customerName,
        r.branchName,
        r.itemName,
        r.sku || '',
        r.metal,
        r.purity,
        r.quantity,
        r.grossWeight,
        r.netWeight,
        r.fineWeight,
        r.metalRate,
        r.metalValue,
        r.makingCharge,
        r.discountAmount,
        r.totalAmount,
      ])
      downloadCSV('metal_sales_weight_report', headers, rows)
    } else if (activeTab === 'PAYMENTS') {
      if (!paymentsData) {
        toast.error('No payment data to export')
        return
      }
      if (paymentsSubView === 'CUSTOMERS') {
        const headers = ['Customer Name', 'Mobile', 'Invoices Count', 'Total Invoiced', 'Total Paid', 'Outstanding Balance', 'Last Payment Date']
        const rows = paymentsData.customerOutstanding.map(c => [
          c.customerName,
          c.mobile,
          c.invoicesCount,
          c.totalInvoiced,
          c.totalPaid,
          c.outstandingBalance,
          c.lastPaymentDate || 'N/A',
        ])
        downloadCSV('customer_outstanding_report', headers, rows)
      } else if (paymentsSubView === 'INVOICES') {
        const headers = ['Invoice Number', 'Date', 'Due Date', 'Customer', 'Mobile', 'Branch', 'Grand Total', 'Paid Amount', 'Due Balance', 'Payment Status']
        const rows = paymentsData.invoices.map(inv => [
          inv.invoiceNumber,
          inv.invoiceDate,
          inv.dueDate || '',
          inv.customerName,
          inv.mobile,
          inv.branchName,
          inv.grandTotal,
          inv.paidAmount,
          inv.balanceAmount,
          inv.paymentStatus,
        ])
        downloadCSV('invoice_due_payments', headers, rows)
      } else {
        const headers = ['Advance Number', 'Date', 'Customer', 'Mode', 'Amount', 'Status', 'Reference No']
        const rows = paymentsData.advances.map(adv => [
          adv.advanceNumber,
          adv.advanceDate,
          adv.customerName,
          adv.paymentMode,
          adv.amount,
          adv.status,
          adv.referenceNo || '',
        ])
        downloadCSV('customer_advances_report', headers, rows)
      }
    } else if (activeTab === 'PROFIT') {
      if (!profitData || !profitData.detailedRows || profitData.detailedRows.length === 0) {
        toast.error('No profit data to export')
        return
      }
      const headers = [
        'Invoice Number', 'Date', 'Customer', 'Branch', 'Item Name',
        'Metal', 'Purity', 'Qty', 'Revenue (Ex-Tax)', 'Gross Making Charge',
        'Discount', 'Net Making Charge', 'COGS', 'Gross Profit',
        'Profit Margin (%)', 'Cost Basis Status'
      ]
      const rows = profitData.detailedRows.map(r => [
        r.invoiceNumber,
        r.invoiceDate,
        r.customerName,
        r.branchName,
        r.itemName,
        r.metal,
        r.purity,
        r.quantity,
        r.revenueExTax,
        r.grossMakingCharge,
        r.discount,
        r.netMakingCharge,
        r.cogs !== null ? r.cogs : 'N/A',
        r.grossProfit !== null ? r.grossProfit : 'N/A',
        r.profitMargin !== null ? `${r.profitMargin.toFixed(1)}%` : 'N/A',
        r.costStatus,
      ])
      downloadCSV('profit_and_making_charges_report', headers, rows)
    }
  }

  // ─── Render Report Views ────────────────────────────────────────────────────

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minHeight: '100%', paddingBottom: 40 }}>
      {/* ─── Top Header & Global Actions ─────────────────────────────────── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
              Sales Reports
            </h1>
            <span style={{
              fontSize: 11,
              fontWeight: 600,
              padding: '2px 8px',
              borderRadius: 12,
              background: 'hsla(38,90%,50%,0.15)',
              color: 'hsl(var(--primary))',
              border: '1px solid hsla(38,90%,50%,0.3)'
            }}>
              JewelOS Analytics
            </span>
          </div>
          <p style={{ fontSize: 13, color: 'var(--color-muted-foreground)', margin: '4px 0 0' }}>
            Comprehensive sales, weight, tax, payment reconciliation and profitability reporting.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Advanced Filter Button */}
          <button
            onClick={() => setShowFilters(prev => !prev)}
            className={`btn ${showFilters || activeFilterCount > 0 ? 'btn-primary' : 'btn-secondary'}`}
            style={{ display: 'flex', gap: 8, alignItems: 'center', position: 'relative' }}
            title="Toggle Advanced Filtering Panel"
            data-testid="toggle-filters-btn"
          >
            <SlidersHorizontal size={16} />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span style={{
                background: showFilters ? '#ffffff' : 'hsl(var(--primary))',
                color: showFilters ? 'hsl(var(--primary))' : '#ffffff',
                borderRadius: '50%',
                width: 18,
                height: 18,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 10,
                fontWeight: 700,
              }}>
                {activeFilterCount}
              </span>
            )}
          </button>

          {/* Refresh Data */}
          <button
            onClick={fetchActiveReport}
            className="btn btn-secondary"
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
            disabled={loading}
            title="Refresh current report"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>

          {/* Print */}
          <button
            onClick={handlePrint}
            className="btn btn-secondary"
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
            title="Print this view"
          >
            <Printer size={15} />
            <span>Print</span>
          </button>

          {/* CSV Export */}
          <button
            onClick={handleExportCSV}
            className="btn btn-primary"
            style={{ display: 'flex', gap: 6, alignItems: 'center' }}
            title="Download CSV of current report data"
            data-testid="export-csv-btn"
          >
            <Download size={15} />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* ─── Navigation Tabs (4 Analytical Reports) ─────────────────────────────────── */}
      <div style={{
        display: 'flex',
        gap: 6,
        background: 'var(--color-card)',
        padding: 6,
        borderRadius: 8,
        border: '1px solid var(--color-border)',
        overflowX: 'auto',
      }}>
        {[
          { id: 'SUMMARY', label: '1. Daily / Monthly Summary', icon: BarChart3 },
          { id: 'WEIGHTS', label: '2. Gold & Silver Sales (Weight)', icon: Scale },
          { id: 'PAYMENTS', label: '3. Payment & Outstanding', icon: CreditCard },
          { id: 'PROFIT', label: '4. Profit & Making Charges', icon: TrendingUp },
        ].map(tab => {
          const Icon = tab.icon
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => handleTabChange(tab.id as TabType)}
              data-testid={`tab-${tab.id.toLowerCase()}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 16px',
                borderRadius: 6,
                fontSize: 13,
                fontWeight: isActive ? 600 : 500,
                color: isActive ? '#ffffff' : 'var(--color-foreground)',
                background: isActive ? 'hsl(var(--primary))' : 'transparent',
                border: 'none',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s ease',
              }}
            >
              <Icon size={16} />
              <span>{tab.label}</span>
            </button>
          )
        })}
      </div>

      {/* ─── Advanced Filter Drawer / Panel ──────────────────────────────── */}
      {(showFilters || activeFilterCount > 0) && (
        <div style={{
          background: 'var(--color-card)',
          borderRadius: 8,
          border: '1px solid var(--color-border)',
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
          boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--color-border)', paddingBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Filter size={16} style={{ color: 'hsl(var(--primary))' }} />
              <span style={{ fontWeight: 600, fontSize: 14 }}>Advanced Filter Engine</span>
              {activeFilterCount > 0 && (
                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                  ({activeFilterCount} active criteria)
                </span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <button
                onClick={handleResetFilters}
                className="btn btn-secondary"
                style={{ fontSize: 12, padding: '4px 10px', height: 'auto', display: 'flex', gap: 4, alignItems: 'center' }}
                data-testid="reset-filters-btn"
              >
                <X size={13} /> Reset Filters
              </button>
              <button
                onClick={() => setShowFilters(false)}
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}
                title="Collapse filter panel"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Quick Presets Bar */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Date Presets:</span>
            {DATE_PRESETS.map(preset => (
              <button
                key={preset.key}
                onClick={() => handlePresetChange(preset.key)}
                style={{
                  padding: '4px 12px',
                  borderRadius: 20,
                  fontSize: 12,
                  fontWeight: filters.preset === preset.key ? 600 : 400,
                  background: filters.preset === preset.key ? 'hsla(38,90%,50%,0.15)' : 'hsl(var(--muted))',
                  color: filters.preset === preset.key ? 'hsl(var(--primary))' : 'var(--color-foreground)',
                  border: filters.preset === preset.key ? '1px solid hsla(38,90%,50%,0.4)' : '1px solid var(--color-border)',
                  cursor: 'pointer',
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Detailed Input Grid */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: 14,
          }}>
            {/* Custom Start Date */}
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                Start Date
              </label>
              <input
                type="date"
                value={filters.startDate || ''}
                onChange={e => {
                  handlePresetChange('custom')
                  handleFilterChange('startDate', e.target.value)
                }}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'hsl(var(--muted))',
                  fontSize: 13,
                  color: 'var(--color-foreground)',
                }}
              />
            </div>

            {/* Custom End Date */}
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                End Date
              </label>
              <input
                type="date"
                value={filters.endDate || ''}
                onChange={e => {
                  handlePresetChange('custom')
                  handleFilterChange('endDate', e.target.value)
                }}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'hsl(var(--muted))',
                  fontSize: 13,
                  color: 'var(--color-foreground)',
                }}
              />
            </div>

            {/* Metal Filter */}
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                Metal Category
              </label>
              <select
                value={filters.metal || ''}
                onChange={e => handleFilterChange('metal', e.target.value)}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'hsl(var(--muted))',
                  fontSize: 13,
                  color: 'var(--color-foreground)',
                }}
              >
                <option value="">All Metals (Gold, Silver, etc.)</option>
                <option value="GOLD">Gold</option>
                <option value="SILVER">Silver</option>
                <option value="PLATINUM">Platinum</option>
                <option value="DIAMOND">Diamond</option>
                <option value="OTHER">Other</option>
              </select>
            </div>

            {/* Purity Filter */}
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                Purity
              </label>
              <input
                type="text"
                placeholder="e.g. 22K, 24K, 18K, 925"
                value={filters.purity || ''}
                onChange={e => handleFilterChange('purity', e.target.value)}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'hsl(var(--muted))',
                  fontSize: 13,
                  color: 'var(--color-foreground)',
                }}
              />
            </div>

            {/* Invoice Status */}
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                Invoice Status
              </label>
              <select
                value={filters.status || ''}
                onChange={e => handleFilterChange('status', e.target.value)}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'hsl(var(--muted))',
                  fontSize: 13,
                  color: 'var(--color-foreground)',
                }}
              >
                <option value="">All Statuses (Excl. Cancelled from totals)</option>
                <option value="CONFIRMED">CONFIRMED</option>
                <option value="DRAFT">DRAFT</option>
                <option value="CANCELLED">CANCELLED (Audit Only)</option>
              </select>
            </div>

            {/* Payment Mode */}
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                Payment Method
              </label>
              <select
                value={filters.paymentMode || ''}
                onChange={e => handleFilterChange('paymentMode', e.target.value)}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'hsl(var(--muted))',
                  fontSize: 13,
                  color: 'var(--color-foreground)',
                }}
              >
                <option value="">All Payment Modes</option>
                <option value="CASH">CASH</option>
                <option value="UPI">UPI / QR</option>
                <option value="CARD">Debit / Credit Card</option>
                <option value="BANK_TRANSFER">Bank Transfer (NEFT/RTGS)</option>
                <option value="CHEQUE">Cheque</option>
                <option value="CUSTOMER_ADVANCE">Customer Advance</option>
              </select>
            </div>

            {/* Payment Status */}
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                Payment Status
              </label>
              <select
                value={filters.paymentStatus || ''}
                onChange={e => handleFilterChange('paymentStatus', e.target.value)}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'hsl(var(--muted))',
                  fontSize: 13,
                  color: 'var(--color-foreground)',
                }}
              >
                <option value="">All Payment Statuses</option>
                <option value="PAID">Fully Paid</option>
                <option value="PARTIALLY_PAID">Partially Paid</option>
                <option value="UNPAID">Unpaid / Full Due</option>
              </select>
            </div>

            {/* Search input */}
            <div>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: 'var(--color-muted-foreground)', marginBottom: 4 }}>
                Search Term
              </label>
              <div style={{ display: 'flex', alignItems: 'center', background: 'hsl(var(--muted))', borderRadius: 6, padding: '0 8px', border: '1px solid var(--color-border)' }}>
                <Search size={14} style={{ color: 'var(--color-muted-foreground)', marginRight: 6 }} />
                <input
                  type="text"
                  placeholder="Invoice #, Customer, Phone, Tag #..."
                  value={filters.search || ''}
                  onChange={e => handleFilterChange('search', e.target.value)}
                  style={{
                    width: '100%',
                    padding: '7px 0',
                    border: 'none',
                    background: 'transparent',
                    fontSize: 13,
                    color: 'var(--color-foreground)',
                    outline: 'none',
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── Loading & Error Indicators ─────────────────────────────────── */}
      {loading && (
        <div style={{
          background: 'var(--color-card)',
          borderRadius: 8,
          border: '1px solid var(--color-border)',
          padding: '40px 20px',
          textAlign: 'center',
          color: 'var(--color-muted-foreground)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 12,
        }}>
          <RefreshCw size={24} className="animate-spin" style={{ color: 'hsl(var(--primary))' }} />
          <div style={{ fontSize: 14, fontWeight: 600 }}>Calculating authoritative sales metrics...</div>
          <div style={{ fontSize: 12 }}>Scoping company records, filtering cancellations, and aggregating weights.</div>
        </div>
      )}

      {error && !loading && (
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
                {error.toLowerCase().includes('auth') || error.toLowerCase().includes('unauthorized') || error.toLowerCase().includes('permission')
                  ? 'Authentication or Permission Required'
                  : 'Failed to calculate report metrics'}
              </div>
              <div style={{ fontSize: 12, opacity: 0.9 }}>{error}</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {(error.toLowerCase().includes('auth') || error.toLowerCase().includes('unauthorized')) && (
              <a
                href="/login"
                className="btn btn-primary"
                style={{ fontSize: 12, padding: '6px 12px', textDecoration: 'none' }}
              >
                Sign In
              </a>
            )}
            <button
              onClick={fetchActiveReport}
              className="btn btn-secondary"
              style={{ fontSize: 12, padding: '6px 12px' }}
            >
              Retry Calculation
            </button>
          </div>
        </div>
      )}

      {/* ─── TAB 1: DAILY / MONTHLY SALES SUMMARY ────────────────────────── */}
      {activeTab === 'SUMMARY' && !loading && !error && !summaryData && (
        <div style={{
          background: 'var(--color-card)',
          borderRadius: 8,
          border: '1px solid var(--color-border)',
          padding: 40,
          textAlign: 'center',
          color: 'var(--color-muted-foreground)',
        }}>
          <p style={{ margin: 0, fontSize: 14, fontWeight: 500 }}>No sales summary records found for this period.</p>
          <button onClick={handleResetFilters} className="btn btn-secondary btn-sm" style={{ marginTop: 12 }}>
            Reset Filters
          </button>
        </div>
      )}

      {activeTab === 'SUMMARY' && !loading && !error && summaryData && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Period Banner */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: 'hsl(var(--muted))',
            padding: '10px 16px',
            borderRadius: 8,
            fontSize: 13,
            flexWrap: 'wrap',
            gap: 10,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Calendar size={15} style={{ color: 'hsl(var(--primary))' }} />
              <span>
                Active Analysis Period: <strong>{summaryData.period.startDate}</strong> to <strong>{summaryData.period.endDate}</strong>
              </span>
              <span style={{ fontSize: 11, background: 'var(--color-card)', padding: '2px 8px', borderRadius: 10, border: '1px solid var(--color-border)' }}>
                Preset: {summaryData.period.preset.toUpperCase()}
              </span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              Comparison vs previous equivalent window: ({summaryData.comparison.previousInvoices} invoices, {fmt(summaryData.comparison.previousNetSales)})
            </div>
          </div>

          {/* Intelligent Zero-Data Suggestion Banner */}
          {summaryData.metrics.totalInvoices === 0 && (
            <div style={{
              background: 'color-mix(in srgb, hsl(var(--primary)) 10%, transparent)',
              border: '1px solid color-mix(in srgb, hsl(var(--primary)) 25%, transparent)',
              borderRadius: 8,
              padding: '12px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
              fontSize: 13,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--color-foreground)' }}>
                <Info size={16} style={{ color: 'hsl(var(--primary))', flexShrink: 0 }} />
                <span>
                  No sales invoices recorded for current month (<strong>{summaryData.period.startDate}</strong> to <strong>{summaryData.period.endDate}</strong>).
                  {summaryData.comparison.previousInvoices > 0 && (
                    <span style={{ marginLeft: 4, color: 'var(--color-muted-foreground)' }}>
                      Found {summaryData.comparison.previousInvoices} invoices ({fmt(summaryData.comparison.previousNetSales)}) in the previous period.
                    </span>
                  )}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => handlePresetChange('last_30_days')}
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: 12, padding: '4px 10px' }}
                >
                  View Last 30 Days
                </button>
                <button
                  type="button"
                  onClick={() => handlePresetChange('all_time')}
                  className="btn btn-primary btn-sm"
                  style={{ fontSize: 12, padding: '4px 10px' }}
                >
                  View All Invoices
                </button>
              </div>
            </div>
          )}

          {/* Metric KPI Cards Grid (Balanced 6-Card 3x2 Grid) */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: 14,
          }}>
            {/* Card 1: Net Sales */}
            <div style={{
              background: 'var(--color-card)',
              borderRadius: 8,
              border: '1px solid var(--color-border)',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                  Net Sales Revenue
                </span>
                <span style={{
                  display: 'flex',
                  alignItems: 'center',
                  fontSize: 11,
                  fontWeight: 600,
                  color: summaryData.comparison.netSalesChangePct >= 0 ? 'hsl(142,70%,40%)' : 'hsl(0,75%,45%)',
                }}>
                  {summaryData.comparison.netSalesChangePct >= 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                  {fmtPct(summaryData.comparison.netSalesChangePct)}
                </span>
              </div>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--color-foreground)' }}>
                {fmt(summaryData.metrics.netSales)}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                Gross Sales minus discounts ({fmt(summaryData.metrics.discounts)}) and returns ({fmt(summaryData.metrics.returns)})
              </div>
            </div>

            {/* Card 2: Gross Sales */}
            <div style={{
              background: 'var(--color-card)',
              borderRadius: 8,
              border: '1px solid var(--color-border)',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                Gross Invoiced Sales
              </span>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--color-foreground)' }}>
                {fmt(summaryData.metrics.grossSales)}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                Subtotal before item/invoice level discounts & adjustments
              </div>
            </div>

            {/* Card 3: Invoices & Average Value */}
            <div style={{
              background: 'var(--color-card)',
              borderRadius: 8,
              border: '1px solid var(--color-border)',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                  Total Invoices
                </span>
                <span style={{
                  display: 'flex',
                  alignItems: 'center',
                  fontSize: 11,
                  fontWeight: 600,
                  color: summaryData.comparison.invoicesChangePct >= 0 ? 'hsl(142,70%,40%)' : 'hsl(0,75%,45%)',
                }}>
                  {fmtPct(summaryData.comparison.invoicesChangePct)}
                </span>
              </div>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--color-foreground)' }}>
                {summaryData.metrics.totalInvoices}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                Average Invoice Value: <strong>{fmt(summaryData.metrics.averageInvoiceValue)}</strong>
              </div>
            </div>

            {/* Card 4: Total Collections */}
            <div style={{
              background: 'var(--color-card)',
              borderRadius: 8,
              border: '1px solid var(--color-border)',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                Total Collections / Due
              </span>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'hsl(142,70%,35%)' }}>
                {fmt(summaryData.metrics.totalPaid)}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                Realized Cash, UPI, Card, and Bank payments received
              </div>
            </div>

            {/* Card 5: Net Outstanding Due */}
            <div style={{
              background: 'var(--color-card)',
              borderRadius: 8,
              border: '1px solid var(--color-border)',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                Outstanding Receivables Due
              </span>
              <div style={{ fontSize: 24, fontWeight: 700, color: summaryData.metrics.totalBalance > 0 ? 'hsl(0,75%,45%)' : 'hsl(142,70%,35%)' }}>
                {fmt(summaryData.metrics.totalBalance)}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                {summaryData.metrics.totalBalance > 0 ? 'Uncollected customer invoice balance pending' : 'All invoice balances settled in full'}
              </div>
            </div>

            {/* Card 6: Applicable Taxes */}
            <div style={{
              background: 'var(--color-card)',
              borderRadius: 8,
              border: '1px solid var(--color-border)',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                GST & Taxes Collected
              </span>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'hsl(var(--primary))' }}>
                {fmt(summaryData.metrics.applicableTaxes.totalTax)}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', display: 'flex', gap: 8 }}>
                <span>CGST: {fmt(summaryData.metrics.applicableTaxes.cgst)}</span>
                <span>•</span>
                <span>SGST: {fmt(summaryData.metrics.applicableTaxes.sgst)}</span>
                {summaryData.metrics.applicableTaxes.igst > 0 && <span>• IGST: {fmt(summaryData.metrics.applicableTaxes.igst)}</span>}
              </div>
            </div>
          </div>

          {/* Sales Trend Chart */}
          <div style={{
            background: 'var(--color-card)',
            borderRadius: 8,
            border: '1px solid var(--color-border)',
            padding: 20,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h3 style={{ fontSize: 15, fontWeight: 600, margin: 0, color: 'var(--color-foreground)' }}>
                  Sales Performance Trend
                </h3>
                <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
                  Daily distribution of sales revenue, taxes, and customer payments
                </p>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  onClick={() => setSummaryChartMetric('REVENUE')}
                  className={`btn ${summaryChartMetric === 'REVENUE' ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ fontSize: 12, padding: '4px 10px', height: 'auto' }}
                >
                  Sales Revenue (₹)
                </button>
                <button
                  onClick={() => setSummaryChartMetric('INVOICES')}
                  className={`btn ${summaryChartMetric === 'INVOICES' ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ fontSize: 12, padding: '4px 10px', height: 'auto' }}
                >
                  Invoice Volume
                </button>
              </div>
            </div>

            <div style={{ width: '100%', height: 300 }}>
              <ResponsiveContainer width="100%" height="100%">
                {summaryChartMetric === 'REVENUE' ? (
                  <AreaChart data={summaryData.trend} margin={{ top: 10, right: 30, left: 10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorNetSales" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="hsl(38,75%,42%)" stopOpacity={0.6}/>
                        <stop offset="95%" stopColor="hsl(38,75%,42%)" stopOpacity={0}/>
                      </linearGradient>
                      <linearGradient id="colorPaid" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.5}/>
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis dataKey="date" stroke="var(--color-muted-foreground)" fontSize={11} />
                    <YAxis stroke="var(--color-muted-foreground)" fontSize={11} tickFormatter={v => `₹${(v/1000).toFixed(0)}k`} />
                    <Tooltip formatter={(val: any) => [fmt(Number(val)), '']} />
                    <Legend />
                    <Area type="monotone" dataKey="netSales" name="Net Sales (₹)" stroke="hsl(38,75%,42%)" fillOpacity={1} fill="url(#colorNetSales)" />
                    <Area type="monotone" dataKey="paid" name="Collections (₹)" stroke="#10b981" fillOpacity={1} fill="url(#colorPaid)" />
                  </AreaChart>
                ) : (
                  <BarChart data={summaryData.trend} margin={{ top: 10, right: 30, left: 10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis dataKey="date" stroke="var(--color-muted-foreground)" fontSize={11} />
                    <YAxis stroke="var(--color-muted-foreground)" fontSize={11} allowDecimals={false} />
                    <Tooltip formatter={(val: any) => [val, 'Invoices']} />
                    <Legend />
                    <Bar dataKey="invoices" name="Invoice Count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          </div>

          {/* Breakdown Section: Branches, Payment Modes, Metal Types */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
            {/* By Branch */}
            <div style={{
              background: 'var(--color-card)',
              borderRadius: 8,
              border: '1px solid var(--color-border)',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Building2 size={16} style={{ color: 'hsl(var(--primary))' }} />
                <h4 style={{ fontSize: 14, fontWeight: 600, margin: 0 }}>Branch Sales Breakdown</h4>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--color-border)', color: 'var(--color-muted-foreground)' }}>
                      <th style={{ textAlign: 'left', padding: '6px 0' }}>Branch</th>
                      <th style={{ textAlign: 'center', padding: '6px 0' }}>Invoices</th>
                      <th style={{ textAlign: 'right', padding: '6px 0' }}>Net Sales</th>
                      <th style={{ textAlign: 'right', padding: '6px 0' }}>Collections</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summaryData.breakdowns.byBranch.map(b => (
                      <tr key={b.branchId} style={{ borderBottom: '1px solid var(--color-border)' }}>
                        <td style={{ padding: '8px 0', fontWeight: 500 }}>{b.branchName}</td>
                        <td style={{ textAlign: 'center', padding: '8px 0' }}>{b.invoices}</td>
                        <td style={{ textAlign: 'right', padding: '8px 0', fontWeight: 600 }}>{fmt(b.netSales)}</td>
                        <td style={{ textAlign: 'right', padding: '8px 0', color: 'hsl(142,70%,35%)' }}>{fmt(b.paid)}</td>
                      </tr>
                    ))}
                    {summaryData.breakdowns.byBranch.length === 0 && (
                      <tr>
                        <td colSpan={4} style={{ textAlign: 'center', padding: 16, color: 'var(--color-muted-foreground)' }}>
                          No branch sales recorded in period
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* By Payment Method */}
            <div style={{
              background: 'var(--color-card)',
              borderRadius: 8,
              border: '1px solid var(--color-border)',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CreditCard size={16} style={{ color: 'hsl(var(--primary))' }} />
                <h4 style={{ fontSize: 14, fontWeight: 600, margin: 0 }}>Payment Method Breakdown</h4>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--color-border)', color: 'var(--color-muted-foreground)' }}>
                      <th style={{ textAlign: 'left', padding: '6px 0' }}>Payment Mode</th>
                      <th style={{ textAlign: 'center', padding: '6px 0' }}>Txns</th>
                      <th style={{ textAlign: 'right', padding: '6px 0' }}>Total Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summaryData.breakdowns.byPaymentMethod.map(pm => (
                      <tr key={pm.mode} style={{ borderBottom: '1px solid var(--color-border)' }}>
                        <td style={{ padding: '8px 0', fontWeight: 500 }}>{pm.mode}</td>
                        <td style={{ textAlign: 'center', padding: '8px 0' }}>{pm.count}</td>
                        <td style={{ textAlign: 'right', padding: '8px 0', fontWeight: 600, color: 'hsl(142,70%,35%)' }}>
                          {fmt(pm.amount)}
                        </td>
                      </tr>
                    ))}
                    {summaryData.breakdowns.byPaymentMethod.length === 0 && (
                      <tr>
                        <td colSpan={3} style={{ textAlign: 'center', padding: 16, color: 'var(--color-muted-foreground)' }}>
                          No payment transactions recorded
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* By Metal Type */}
            <div style={{
              background: 'var(--color-card)',
              borderRadius: 8,
              border: '1px solid var(--color-border)',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Scale size={16} style={{ color: 'hsl(var(--primary))' }} />
                <h4 style={{ fontSize: 14, fontWeight: 600, margin: 0 }}>Metal Category Sales</h4>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--color-border)', color: 'var(--color-muted-foreground)' }}>
                      <th style={{ textAlign: 'left', padding: '6px 0' }}>Metal</th>
                      <th style={{ textAlign: 'center', padding: '6px 0' }}>Items</th>
                      <th style={{ textAlign: 'right', padding: '6px 0' }}>Net Wt</th>
                      <th style={{ textAlign: 'right', padding: '6px 0' }}>Sales Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summaryData.breakdowns.byMetal.map(m => (
                      <tr key={m.metal} style={{ borderBottom: '1px solid var(--color-border)' }}>
                        <td style={{ padding: '8px 0', fontWeight: 600, color: m.metal === 'GOLD' ? 'hsl(var(--primary))' : 'var(--color-foreground)' }}>
                          {m.metal}
                        </td>
                        <td style={{ textAlign: 'center', padding: '8px 0' }}>{m.itemsCount}</td>
                        <td style={{ textAlign: 'right', padding: '8px 0' }}>{fmtWt(m.netWeight)}</td>
                        <td style={{ textAlign: 'right', padding: '8px 0', fontWeight: 600 }}>{fmt(m.salesValue)}</td>
                      </tr>
                    ))}
                    {summaryData.breakdowns.byMetal.length === 0 && (
                      <tr>
                        <td colSpan={4} style={{ textAlign: 'center', padding: 16, color: 'var(--color-muted-foreground)' }}>
                          No metal items sold in this period
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB 2: GOLD & SILVER SALES WITH WEIGHT ─────────────────────── */}
      {activeTab === 'WEIGHTS' && !loading && !error && !metalWeightsData && (
        <div style={{
          background: 'var(--color-card)',
          borderRadius: 8,
          border: '1px solid var(--color-border)',
          padding: 40,
          textAlign: 'center',
          color: 'var(--color-muted-foreground)',
        }}>
          <p style={{ margin: 0, fontSize: 14, fontWeight: 500 }}>No gold or silver weight sales recorded for this period.</p>
          <button onClick={handleResetFilters} className="btn btn-secondary btn-sm" style={{ marginTop: 12 }}>
            Reset Filters
          </button>
        </div>
      )}

      {activeTab === 'WEIGHTS' && !loading && !error && metalWeightsData && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Weight Definitions Alert Banner */}
          <div style={{
            background: 'color-mix(in srgb, hsl(var(--primary)) 10%, transparent)',
            border: '1px solid color-mix(in srgb, hsl(var(--primary)) 25%, transparent)',
            borderRadius: 8,
            padding: 14,
            display: 'flex',
            gap: 12,
            alignItems: 'flex-start',
            fontSize: 12.5,
            color: 'hsl(var(--primary))',
          }}>
            <Info size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <strong>Weight Accounting Principles:</strong>
              <div><strong>Gross Weight:</strong> {metalWeightsData.weightDefinitions.grossWeight}</div>
              <div><strong>Net Weight:</strong> {metalWeightsData.weightDefinitions.netWeight}</div>
              <div><strong>Fine Weight:</strong> {metalWeightsData.weightDefinitions.fineWeight}</div>
              <div style={{ fontSize: 11, opacity: 0.85, marginTop: 2 }}>
                * Cancelled invoices and returns are excluded from metal totals. Purity conversions are strictly derived from authoritative database records.
              </div>
            </div>
          </div>

          {/* Fine Bullion Equivalent (24K Pure Gold 999.0 & Pure Silver) Industry Metric Cards */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: 14,
          }}>
            <div style={{
              background: 'linear-gradient(135deg, color-mix(in srgb, hsl(var(--primary)) 12%, var(--color-card)), var(--color-card))',
              borderRadius: 8,
              border: '1px solid color-mix(in srgb, hsl(var(--primary)) 35%, transparent)',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'hsl(var(--primary))', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Fine Gold 24K (999.0) Equivalent
                </span>
                <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 10, background: 'hsla(38,90%,50%,0.2)', color: 'hsl(var(--primary))' }}>
                  Pure Bullion
                </span>
              </div>
              <div style={{ fontSize: 26, fontWeight: 800, color: 'hsl(var(--primary))' }}>
                {fmtWt(metalWeightsData.metalSummary.find(m => m.metal === 'GOLD')?.fineWeight || 0)}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                100% pure 24K equivalent derived from all sold hallmarked purities (22K, 18K, 14K) for bullion replenishment
              </div>
            </div>

            <div style={{
              background: 'linear-gradient(135deg, color-mix(in srgb, hsl(215,20%,50%) 12%, var(--color-card)), var(--color-card))',
              borderRadius: 8,
              border: '1px solid color-mix(in srgb, hsl(215,20%,50%) 35%, transparent)',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'hsl(215,20%,65%)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Fine Silver (999.0) Equivalent
                </span>
                <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 10, background: 'hsla(215,20%,50%,0.2)', color: 'hsl(215,20%,65%)' }}>
                  Pure Bullion
                </span>
              </div>
              <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--color-foreground)' }}>
                {fmtWt(metalWeightsData.metalSummary.find(m => m.metal === 'SILVER')?.fineWeight || 0)}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                100% pure 999.0 silver equivalent converted across sterling 925 and fine silver items sold
              </div>
            </div>
          </div>

          {/* Metal Category Summary Cards */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: 14,
          }}>
            {metalWeightsData.metalSummary.map(m => (
              <div
                key={m.metal}
                style={{
                  background: 'var(--color-card)',
                  borderRadius: 8,
                  border: '1px solid var(--color-border)',
                  padding: 16,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{
                    fontSize: 13,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    color: m.metal === 'GOLD' ? 'hsl(var(--primary))' : m.metal === 'SILVER' ? 'hsl(215,20%,50%)' : 'var(--color-foreground)',
                  }}>
                    {m.metal} Sales
                  </span>
                  <span style={{ fontSize: 11, background: 'hsl(var(--muted))', padding: '2px 8px', borderRadius: 10 }}>
                    {m.itemsSold} items
                  </span>
                </div>
                <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--color-foreground)' }}>
                  {fmt(m.totalSales)}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                  <div>Gross Wt: <strong>{fmtWt(m.grossWeight)}</strong></div>
                  <div>Net Wt: <strong>{fmtWt(m.netWeight)}</strong></div>
                  <div>Fine Wt: <strong style={{ color: 'hsl(var(--primary))' }}>{fmtWt(m.fineWeight)}</strong></div>
                  <div>Making Chg: <strong>{fmt(m.makingCharges)}</strong></div>
                </div>
              </div>
            ))}
          </div>

          {/* Purity & Branch Breakdown Grids */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16 }}>
            {/* Purity Breakdown */}
            <div style={{
              background: 'var(--color-card)',
              borderRadius: 8,
              border: '1px solid var(--color-border)',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}>
              <h4 style={{ fontSize: 14, fontWeight: 600, margin: 0 }}>Purity-Wise Breakdown</h4>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--color-border)', color: 'var(--color-muted-foreground)' }}>
                      <th style={{ textAlign: 'left', padding: '6px 0' }}>Metal / Purity</th>
                      <th style={{ textAlign: 'center', padding: '6px 0' }}>Items</th>
                      <th style={{ textAlign: 'right', padding: '6px 0' }}>Net Wt</th>
                      <th style={{ textAlign: 'right', padding: '6px 0' }}>Fine Wt</th>
                      <th style={{ textAlign: 'right', padding: '6px 0' }}>Sales (₹)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metalWeightsData.purityBreakdown.map((pb, idx) => (
                      <tr key={`${pb.metal}-${pb.purity}-${idx}`} style={{ borderBottom: '1px solid var(--color-border)' }}>
                        <td style={{ padding: '8px 0', fontWeight: 600 }}>
                          {pb.metal} <span style={{ color: 'hsl(var(--primary))', fontWeight: 500 }}>({pb.purity})</span>
                        </td>
                        <td style={{ textAlign: 'center', padding: '8px 0' }}>{pb.itemsSold}</td>
                        <td style={{ textAlign: 'right', padding: '8px 0' }}>{fmtWt(pb.netWeight)}</td>
                        <td style={{ textAlign: 'right', padding: '8px 0', fontWeight: 600, color: 'hsl(var(--primary))' }}>
                          {fmtWt(pb.fineWeight)}
                        </td>
                        <td style={{ textAlign: 'right', padding: '8px 0', fontWeight: 600 }}>{fmt(pb.totalSales)}</td>
                      </tr>
                    ))}
                    {metalWeightsData.purityBreakdown.length === 0 && (
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'center', padding: 16, color: 'var(--color-muted-foreground)' }}>
                          No purity data found in current selection
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Branch-Wise Breakdown */}
            <div style={{
              background: 'var(--color-card)',
              borderRadius: 8,
              border: '1px solid var(--color-border)',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}>
              <h4 style={{ fontSize: 14, fontWeight: 600, margin: 0 }}>Branch Metal Distribution</h4>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--color-border)', color: 'var(--color-muted-foreground)' }}>
                      <th style={{ textAlign: 'left', padding: '6px 0' }}>Branch</th>
                      <th style={{ textAlign: 'left', padding: '6px 0' }}>Metal</th>
                      <th style={{ textAlign: 'right', padding: '6px 0' }}>Net Wt</th>
                      <th style={{ textAlign: 'right', padding: '6px 0' }}>Fine Wt</th>
                      <th style={{ textAlign: 'right', padding: '6px 0' }}>Sales (₹)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metalWeightsData.branchBreakdown.map((bb, idx) => (
                      <tr key={`${bb.branchName}-${bb.metal}-${idx}`} style={{ borderBottom: '1px solid var(--color-border)' }}>
                        <td style={{ padding: '8px 0', fontWeight: 500 }}>{bb.branchName}</td>
                        <td style={{ padding: '8px 0' }}>{bb.metal}</td>
                        <td style={{ textAlign: 'right', padding: '8px 0' }}>{fmtWt(bb.netWeight)}</td>
                        <td style={{ textAlign: 'right', padding: '8px 0', fontWeight: 600, color: 'hsl(var(--primary))' }}>
                          {fmtWt(bb.fineWeight)}
                        </td>
                        <td style={{ textAlign: 'right', padding: '8px 0', fontWeight: 600 }}>{fmt(bb.totalSales)}</td>
                      </tr>
                    ))}
                    {metalWeightsData.branchBreakdown.length === 0 && (
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'center', padding: 16, color: 'var(--color-muted-foreground)' }}>
                          No branch distribution found
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Detailed Item Level Weight Table */}
          <div style={{
            background: 'var(--color-card)',
            borderRadius: 8,
            border: '1px solid var(--color-border)',
            overflow: 'hidden',
          }}>
            <div style={{ padding: '12px 16px', background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)', fontWeight: 600, fontSize: 13 }}>
              Detailed Metal Line Items ({metalWeightsData.detailedRows.length} items recorded)
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--color-border)', color: 'var(--color-muted-foreground)', textAlign: 'left', background: 'hsl(var(--muted))' }}>
                    <th style={{ padding: '10px 12px' }}>Invoice</th>
                    <th style={{ padding: '10px 12px' }}>Customer</th>
                    <th style={{ padding: '10px 12px' }}>Item Description</th>
                    <th style={{ padding: '10px 12px' }}>Metal / Purity</th>
                    <th style={{ padding: '10px 12px', textAlign: 'center' }}>Qty</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Gross Wt</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Net Wt</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Fine Wt</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Metal Value</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Making Chg</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Discount</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Total (₹)</th>
                    <th style={{ padding: '10px 12px', textAlign: 'center' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {metalWeightsData.detailedRows.map((row, idx) => (
                    <tr
                      key={`${row.invoiceNumber}-${idx}`}
                      style={{ borderBottom: '1px solid var(--color-border)', transition: 'background 0.15s' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'hsl(var(--muted))'}
                      onMouseLeave={e => e.currentTarget.style.background = ''}
                    >
                      <td style={{ padding: '10px 12px', fontWeight: 600 }}>{row.invoiceNumber}</td>
                      <td style={{ padding: '10px 12px' }}>{row.customerName}</td>
                      <td style={{ padding: '10px 12px' }}>
                        <div>{row.itemName}</div>
                        {row.sku && <div style={{ fontSize: 10, color: 'var(--color-muted-foreground)' }}>SKU: {row.sku}</div>}
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <span style={{ fontWeight: 600, color: row.metal === 'GOLD' ? 'hsl(var(--primary))' : 'var(--color-foreground)' }}>
                          {row.metal}
                        </span>{' '}
                        <span style={{ color: 'var(--color-muted-foreground)' }}>({row.purity})</span>
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'center' }}>{row.quantity}</td>
                      <td style={{ padding: '10px 12px', textAlign: 'right' }}>{fmtWt(row.grossWeight)}</td>
                      <td style={{ padding: '10px 12px', textAlign: 'right' }}>{fmtWt(row.netWeight)}</td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 600, color: 'hsl(var(--primary))' }}>
                        {fmtWt(row.fineWeight)}
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right' }}>{fmt(row.metalValue)}</td>
                      <td style={{ padding: '10px 12px', textAlign: 'right' }}>{fmt(row.makingCharge)}</td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', color: 'hsl(0,75%,45%)' }}>
                        {row.discountAmount > 0 ? `-${fmt(row.discountAmount)}` : '₹0'}
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700 }}>{fmt(row.totalAmount)}</td>
                      <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                        <button
                          type="button"
                          onClick={() => setInspectingInvoice({
                            id: row.invoiceId,
                            invoiceNumber: row.invoiceNumber,
                            invoiceDate: row.invoiceDate,
                            customerName: row.customerName,
                            branchName: row.branchName,
                            itemName: row.itemName,
                            metal: row.metal,
                            purity: row.purity,
                            grossWeight: row.grossWeight,
                            netWeight: row.netWeight,
                            fineWeight: row.fineWeight,
                            totalAmount: row.totalAmount,
                            makingCharge: row.makingCharge,
                            discountAmount: row.discountAmount,
                          })}
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 11, padding: '3px 8px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                          title="Inspect invoice item details"
                        >
                          <Eye size={12} />
                          <span>Inspect</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                  {metalWeightsData.detailedRows.length === 0 && (
                    <tr>
                      <td colSpan={13} style={{ textAlign: 'center', padding: 24, color: 'var(--color-muted-foreground)' }}>
                        No metal item details found for this selection.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB 3: PAYMENT AND OUTSTANDING REPORT ───────────────────────── */}
      {activeTab === 'PAYMENTS' && !loading && !error && !paymentsData && (
        <div style={{
          background: 'var(--color-card)',
          borderRadius: 8,
          border: '1px solid var(--color-border)',
          padding: 40,
          textAlign: 'center',
          color: 'var(--color-muted-foreground)',
        }}>
          <p style={{ margin: 0, fontSize: 14, fontWeight: 500 }}>No payments or outstanding ledger entries recorded for this period.</p>
          <button onClick={handleResetFilters} className="btn btn-secondary btn-sm" style={{ marginTop: 12 }}>
            Reset Filters
          </button>
        </div>
      )}

      {activeTab === 'PAYMENTS' && !loading && !error && paymentsData && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Summary KPIs */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 14,
          }}>
            {/* Total Invoiced */}
            <div style={{ background: 'var(--color-card)', borderRadius: 8, border: '1px solid var(--color-border)', padding: 16 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                Total Invoiced Amount
              </span>
              <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>
                {fmt(paymentsData.summary.totalInvoiced)}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Authoritative gross billed across active invoices
              </div>
            </div>

            {/* Total Payments Received */}
            <div style={{ background: 'var(--color-card)', borderRadius: 8, border: '1px solid var(--color-border)', padding: 16 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                Total Payments Received
              </span>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'hsl(142,70%,35%)', marginTop: 4 }}>
                {fmt(paymentsData.summary.totalReceived)}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Realized collections across all supported channels
              </div>
            </div>

            {/* Total Outstanding Balance */}
            <div style={{ background: 'var(--color-card)', borderRadius: 8, border: '1px solid var(--color-border)', padding: 16 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                Net Outstanding Due
              </span>
              <div style={{ fontSize: 24, fontWeight: 700, color: paymentsData.summary.totalOutstanding > 0 ? 'hsl(0,75%,45%)' : 'var(--color-muted-foreground)', marginTop: 4 }}>
                {fmt(paymentsData.summary.totalOutstanding)}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Remaining unpaid invoice balances
              </div>
            </div>

            {/* Customer Advances */}
            <div style={{ background: 'var(--color-card)', borderRadius: 8, border: '1px solid var(--color-border)', padding: 16 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                Customer Advances Pool
              </span>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'hsl(var(--primary))', marginTop: 4 }}>
                {fmt(paymentsData.summary.totalAdvances)}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Active: <strong>{fmt(paymentsData.summary.activeAdvances)}</strong> | Adjusted: <strong>{fmt(paymentsData.summary.adjustedAdvances)}</strong>
              </div>
            </div>
          </div>

          {/* Payment Method Distribution Bar & Cards */}
          <div style={{
            background: 'var(--color-card)',
            borderRadius: 8,
            border: '1px solid var(--color-border)',
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}>
            <h4 style={{ fontSize: 14, fontWeight: 600, margin: 0 }}>Payment Method Distribution</h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
              {paymentsData.paymentMethods.map(pm => (
                <div key={pm.mode} style={{ background: 'hsl(var(--muted))', padding: 12, borderRadius: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 600 }}>
                    <span>{pm.mode}</span>
                    <span style={{ color: 'hsl(var(--primary))' }}>{pm.sharePct.toFixed(1)}%</span>
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>{fmt(pm.amount)}</div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{pm.count} transactions</div>
                </div>
              ))}
            </div>
          </div>

          {/* Sub-view Navigation */}
          <div style={{ display: 'flex', gap: 6, borderBottom: '1px solid var(--color-border)', paddingBottom: 8 }}>
            {[
              { id: 'CUSTOMERS', label: `Customer Outstanding (${paymentsData.customerOutstanding.length})` },
              { id: 'INVOICES', label: `Invoice Due Ledger (${paymentsData.invoices.length})` },
              { id: 'ADVANCES', label: `Customer Advances (${paymentsData.advances.length})` },
            ].map(sv => (
              <button
                key={sv.id}
                onClick={() => setPaymentsSubView(sv.id as any)}
                style={{
                  padding: '6px 14px',
                  borderRadius: 6,
                  fontSize: 12.5,
                  fontWeight: paymentsSubView === sv.id ? 600 : 500,
                  background: paymentsSubView === sv.id ? 'hsl(var(--primary))' : 'hsl(var(--muted))',
                  color: paymentsSubView === sv.id ? '#ffffff' : 'var(--color-foreground)',
                  border: 'none',
                  cursor: 'pointer',
                }}
              >
                {sv.label}
              </button>
            ))}
          </div>

          {/* Sub-view 1: Customer Outstanding */}
          {paymentsSubView === 'CUSTOMERS' && (
            <div style={{ background: 'var(--color-card)', borderRadius: 8, border: '1px solid var(--color-border)', overflow: 'hidden' }}>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)', textAlign: 'left', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                      <th style={{ padding: '10px 14px' }}>Customer Name</th>
                      <th style={{ padding: '10px 14px' }}>Contact</th>
                      <th style={{ padding: '10px 14px', textAlign: 'center' }}>Invoices</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Total Invoiced</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Total Paid</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Outstanding Balance</th>
                      <th style={{ padding: '10px 14px' }}>Last Payment</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paymentsData.customerOutstanding.map(c => (
                      <tr key={c.customerId} style={{ borderBottom: '1px solid var(--color-border)' }}>
                        <td style={{ padding: '10px 14px', fontWeight: 600 }}>{c.customerName}</td>
                        <td style={{ padding: '10px 14px', color: 'var(--color-muted-foreground)' }}>{c.mobile || '-'}</td>
                        <td style={{ padding: '10px 14px', textAlign: 'center' }}>{c.invoicesCount}</td>
                        <td style={{ padding: '10px 14px', textAlign: 'right' }}>{fmt(c.totalInvoiced)}</td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', color: 'hsl(142,70%,35%)' }}>{fmt(c.totalPaid)}</td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, color: c.outstandingBalance > 0 ? 'hsl(0,75%,45%)' : 'var(--color-muted-foreground)' }}>
                          {fmt(c.outstandingBalance)}
                        </td>
                        <td style={{ padding: '10px 14px', color: 'var(--color-muted-foreground)', fontSize: 12 }}>
                          {c.lastPaymentDate ? new Date(c.lastPaymentDate).toLocaleDateString('en-IN') : 'None'}
                        </td>
                      </tr>
                    ))}
                    {paymentsData.customerOutstanding.length === 0 && (
                      <tr>
                        <td colSpan={7} style={{ textAlign: 'center', padding: 24, color: 'var(--color-muted-foreground)' }}>
                          No customer outstanding balances found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Sub-view 2: Invoices Due Ledger */}
          {paymentsSubView === 'INVOICES' && (
            <div style={{ background: 'var(--color-card)', borderRadius: 8, border: '1px solid var(--color-border)', overflow: 'hidden' }}>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)', textAlign: 'left', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                      <th style={{ padding: '10px 14px' }}>Invoice</th>
                      <th style={{ padding: '10px 14px' }}>Date</th>
                      <th style={{ padding: '10px 14px' }}>Due Date</th>
                      <th style={{ padding: '10px 14px' }}>Customer</th>
                      <th style={{ padding: '10px 14px' }}>Branch</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Grand Total</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Paid</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Balance Due</th>
                      <th style={{ padding: '10px 14px', textAlign: 'center' }}>Status</th>
                      <th style={{ padding: '10px 14px', textAlign: 'center' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paymentsData.invoices.map(inv => (
                      <tr key={inv.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                        <td style={{ padding: '10px 14px', fontWeight: 600 }}>{inv.invoiceNumber}</td>
                        <td style={{ padding: '10px 14px' }}>{inv.invoiceDate}</td>
                        <td style={{ padding: '10px 14px', color: 'var(--color-muted-foreground)' }}>{inv.dueDate || '-'}</td>
                        <td style={{ padding: '10px 14px' }}>{inv.customerName}</td>
                        <td style={{ padding: '10px 14px' }}>{inv.branchName}</td>
                        <td style={{ padding: '10px 14px', textAlign: 'right' }}>{fmt(inv.grandTotal)}</td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', color: 'hsl(142,70%,35%)' }}>{fmt(inv.paidAmount)}</td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, color: inv.balanceAmount > 0 ? 'hsl(0,75%,45%)' : 'var(--color-muted-foreground)' }}>
                          {fmt(inv.balanceAmount)}
                        </td>
                        <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                          <span style={{
                            fontSize: 11,
                            fontWeight: 600,
                            padding: '2px 8px',
                            borderRadius: 10,
                            background: inv.paymentStatus === 'PAID' ? 'hsla(142,70%,50%,0.15)' : 'hsla(0,70%,50%,0.15)',
                            color: inv.paymentStatus === 'PAID' ? 'hsl(142,70%,30%)' : 'hsl(0,75%,40%)',
                          }}>
                            {inv.paymentStatus}
                          </span>
                        </td>
                        <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                          <button
                            type="button"
                            onClick={() => setInspectingInvoice(inv)}
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: 11, padding: '3px 8px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                            title="Inspect complete invoice details"
                          >
                            <Eye size={12} />
                            <span>Inspect</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Sub-view 3: Customer Advances */}
          {paymentsSubView === 'ADVANCES' && (
            <div style={{ background: 'var(--color-card)', borderRadius: 8, border: '1px solid var(--color-border)', overflow: 'hidden' }}>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)', textAlign: 'left', fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                      <th style={{ padding: '10px 14px' }}>Advance No</th>
                      <th style={{ padding: '10px 14px' }}>Date</th>
                      <th style={{ padding: '10px 14px' }}>Customer</th>
                      <th style={{ padding: '10px 14px' }}>Payment Mode</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Amount</th>
                      <th style={{ padding: '10px 14px', textAlign: 'center' }}>Status</th>
                      <th style={{ padding: '10px 14px' }}>Reference</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paymentsData.advances.map(adv => (
                      <tr key={adv.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                        <td style={{ padding: '10px 14px', fontWeight: 600 }}>{adv.advanceNumber}</td>
                        <td style={{ padding: '10px 14px' }}>{adv.advanceDate}</td>
                        <td style={{ padding: '10px 14px' }}>{adv.customerName}</td>
                        <td style={{ padding: '10px 14px' }}>{adv.paymentMode}</td>
                        <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, color: 'hsl(var(--primary))' }}>
                          {fmt(adv.amount)}
                        </td>
                        <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                          <span style={{
                            fontSize: 11,
                            fontWeight: 600,
                            padding: '2px 8px',
                            borderRadius: 10,
                            background: adv.status === 'ACTIVE' ? 'hsla(142,70%,50%,0.15)' : 'hsla(215,20%,50%,0.15)',
                            color: adv.status === 'ACTIVE' ? 'hsl(142,70%,30%)' : 'hsl(215,20%,40%)',
                          }}>
                            {adv.status}
                          </span>
                        </td>
                        <td style={{ padding: '10px 14px', color: 'var(--color-muted-foreground)', fontSize: 12 }}>
                          {adv.referenceNo || '-'}
                        </td>
                      </tr>
                    ))}
                    {paymentsData.advances.length === 0 && (
                      <tr>
                        <td colSpan={7} style={{ textAlign: 'center', padding: 24, color: 'var(--color-muted-foreground)' }}>
                          No customer advance receipts recorded.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── TAB 4: PROFIT AND MAKING CHARGES REPORT ─────────────────────── */}
      {activeTab === 'PROFIT' && !loading && !error && !profitData && (
        <div style={{
          background: 'var(--color-card)',
          borderRadius: 8,
          border: '1px solid var(--color-border)',
          padding: 40,
          textAlign: 'center',
          color: 'var(--color-muted-foreground)',
        }}>
          <p style={{ margin: 0, fontSize: 14, fontWeight: 500 }}>No profit or making charges analytics recorded for this period.</p>
          <button onClick={handleResetFilters} className="btn btn-secondary btn-sm" style={{ marginTop: 12 }}>
            Reset Filters
          </button>
        </div>
      )}

      {activeTab === 'PROFIT' && !loading && !error && profitData && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Cost Data Integrity Notice Banner */}
          <div style={{
            background: profitData.summary.hasMissingCostData ? 'color-mix(in srgb, hsl(var(--primary)) 10%, transparent)' : 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 10%, transparent)',
            border: `1px solid ${profitData.summary.hasMissingCostData ? 'color-mix(in srgb, hsl(var(--primary)) 30%, transparent)' : 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 30%, transparent)'}`,
            borderRadius: 8,
            padding: 14,
            display: 'flex',
            gap: 12,
            alignItems: 'flex-start',
            fontSize: 12.5,
            color: profitData.summary.hasMissingCostData ? 'hsl(var(--primary))' : 'hsl(var(--success, 142 70% 45%))',
          }}>
            {profitData.summary.hasMissingCostData ? <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} /> : <ShieldCheck size={18} style={{ flexShrink: 0, marginTop: 1 }} />}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <strong>Authoritative Cost & Profit Accounting:</strong>
              <div>{profitData.summary.costIntegrityNotice}</div>
              <div style={{ fontSize: 11, opacity: 0.85, marginTop: 2 }}>
                Verified Items: <strong>{profitData.summary.costedItemsCount}</strong> | Pending Cost Records: <strong>{profitData.summary.uncostedItemsCount}</strong>
                {' '}| Making charges are included in sales revenue and never double-counted.
              </div>
            </div>
          </div>

          {/* Profit & Making Charges KPI Cards */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 14,
          }}>
            {/* Sales Revenue Ex-Tax */}
            <div style={{ background: 'var(--color-card)', borderRadius: 8, border: '1px solid var(--color-border)', padding: 16 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                Net Revenue (Ex-Tax)
              </span>
              <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>
                {fmt(profitData.summary.totalRevenueExTax)}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Billed taxable revenue excluding GST
              </div>
            </div>

            {/* Net Making Charges */}
            <div style={{ background: 'var(--color-card)', borderRadius: 8, border: '1px solid var(--color-border)', padding: 16 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                Net Making Charges
              </span>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'hsl(var(--primary))', marginTop: 4 }}>
                {fmt(profitData.summary.totalNetMakingCharges)}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Gross ({fmt(profitData.summary.totalGrossMakingCharges)}) minus discounts ({fmt(profitData.summary.totalDiscounts)})
              </div>
            </div>

            {/* Cost of Goods Sold */}
            <div style={{ background: 'var(--color-card)', borderRadius: 8, border: '1px solid var(--color-border)', padding: 16 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                Cost of Goods Sold (COGS)
              </span>
              <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>
                {fmt(profitData.summary.totalCostOfGoods)}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Derived from verified inventory cost records
              </div>
            </div>

            {/* Gross Profit */}
            <div style={{ background: 'var(--color-card)', borderRadius: 8, border: '1px solid var(--color-border)', padding: 16 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                Gross Profit
              </span>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'hsl(142,70%,35%)', marginTop: 4 }}>
                {fmt(profitData.summary.totalGrossProfit)}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Revenue (Ex-Tax) minus reliable cost basis
              </div>
            </div>

            {/* Profit Margin % */}
            <div style={{ background: 'var(--color-card)', borderRadius: 8, border: '1px solid var(--color-border)', padding: 16 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                Overall Profit Margin
              </span>
              <div style={{ fontSize: 24, fontWeight: 700, color: 'hsl(142,70%,35%)', marginTop: 4 }}>
                {profitData.summary.overallProfitMargin !== null ? `${profitData.summary.overallProfitMargin.toFixed(1)}%` : 'Pending Cost Basis'}
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 4 }}>
                Gross profit as % of net sales revenue
              </div>
            </div>
          </div>

          {/* Metal-Wise & Branch-Wise Profit Tables */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16 }}>
            {/* Metal-Wise Profitability */}
            <div style={{
              background: 'var(--color-card)',
              borderRadius: 8,
              border: '1px solid var(--color-border)',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}>
              <h4 style={{ fontSize: 14, fontWeight: 600, margin: 0 }}>Metal-Wise Profitability</h4>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--color-border)', color: 'var(--color-muted-foreground)' }}>
                      <th style={{ textAlign: 'left', padding: '6px 0' }}>Metal</th>
                      <th style={{ textAlign: 'right', padding: '6px 0' }}>Revenue</th>
                      <th style={{ textAlign: 'right', padding: '6px 0' }}>Net MC</th>
                      <th style={{ textAlign: 'right', padding: '6px 0' }}>Profit</th>
                      <th style={{ textAlign: 'right', padding: '6px 0' }}>Margin</th>
                    </tr>
                  </thead>
                  <tbody>
                    {profitData.metalAnalysis.map(ma => (
                      <tr key={ma.metal} style={{ borderBottom: '1px solid var(--color-border)' }}>
                        <td style={{ padding: '8px 0', fontWeight: 600 }}>{ma.metal}</td>
                        <td style={{ textAlign: 'right', padding: '8px 0' }}>{fmt(ma.revenueExTax)}</td>
                        <td style={{ textAlign: 'right', padding: '8px 0', color: 'hsl(var(--primary))' }}>{fmt(ma.netMakingCharge)}</td>
                        <td style={{ textAlign: 'right', padding: '8px 0', fontWeight: 600, color: 'hsl(142,70%,35%)' }}>{fmt(ma.grossProfit)}</td>
                        <td style={{ textAlign: 'right', padding: '8px 0', fontWeight: 600 }}>
                          {ma.profitMargin !== null ? `${ma.profitMargin.toFixed(1)}%` : 'N/A'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Branch-Wise Profitability */}
            <div style={{
              background: 'var(--color-card)',
              borderRadius: 8,
              border: '1px solid var(--color-border)',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}>
              <h4 style={{ fontSize: 14, fontWeight: 600, margin: 0 }}>Branch-Wise Profitability</h4>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--color-border)', color: 'var(--color-muted-foreground)' }}>
                      <th style={{ textAlign: 'left', padding: '6px 0' }}>Branch</th>
                      <th style={{ textAlign: 'right', padding: '6px 0' }}>Revenue</th>
                      <th style={{ textAlign: 'right', padding: '6px 0' }}>Net MC</th>
                      <th style={{ textAlign: 'right', padding: '6px 0' }}>Profit</th>
                      <th style={{ textAlign: 'right', padding: '6px 0' }}>Margin</th>
                    </tr>
                  </thead>
                  <tbody>
                    {profitData.branchAnalysis.map(ba => (
                      <tr key={ba.branchName} style={{ borderBottom: '1px solid var(--color-border)' }}>
                        <td style={{ padding: '8px 0', fontWeight: 500 }}>{ba.branchName}</td>
                        <td style={{ textAlign: 'right', padding: '8px 0' }}>{fmt(ba.revenueExTax)}</td>
                        <td style={{ textAlign: 'right', padding: '8px 0', color: 'hsl(var(--primary))' }}>{fmt(ba.netMakingCharge)}</td>
                        <td style={{ textAlign: 'right', padding: '8px 0', fontWeight: 600, color: 'hsl(142,70%,35%)' }}>{fmt(ba.grossProfit)}</td>
                        <td style={{ textAlign: 'right', padding: '8px 0', fontWeight: 600 }}>
                          {ba.profitMargin !== null ? `${ba.profitMargin.toFixed(1)}%` : 'N/A'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Item-Level Detailed Profit & Cost Basis Table */}
          <div style={{
            background: 'var(--color-card)',
            borderRadius: 8,
            border: '1px solid var(--color-border)',
            overflow: 'hidden',
          }}>
            <div style={{ padding: '12px 16px', background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)', fontWeight: 600, fontSize: 13 }}>
              Item-Level Making Charges & Profitability Breakdown ({profitData.detailedRows.length} items recorded)
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--color-border)', color: 'var(--color-muted-foreground)', textAlign: 'left', background: 'hsl(var(--muted))' }}>
                    <th style={{ padding: '10px 12px' }}>Invoice</th>
                    <th style={{ padding: '10px 12px' }}>Customer</th>
                    <th style={{ padding: '10px 12px' }}>Item Description</th>
                    <th style={{ padding: '10px 12px' }}>Metal / Purity</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Revenue (Ex-Tax)</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Gross MC</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Discount</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Net MC</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>COGS</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Gross Profit</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Margin %</th>
                    <th style={{ padding: '10px 12px', textAlign: 'center' }}>Cost Basis</th>
                  </tr>
                </thead>
                <tbody>
                  {profitData.detailedRows.map((r, idx) => (
                    <tr
                      key={`${r.invoiceNumber}-${idx}`}
                      style={{ borderBottom: '1px solid var(--color-border)', transition: 'background 0.15s' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'hsl(var(--muted))'}
                      onMouseLeave={e => e.currentTarget.style.background = ''}
                    >
                      <td style={{ padding: '10px 12px', fontWeight: 600 }}>{r.invoiceNumber}</td>
                      <td style={{ padding: '10px 12px' }}>{r.customerName}</td>
                      <td style={{ padding: '10px 12px' }}>{r.itemName}</td>
                      <td style={{ padding: '10px 12px' }}>{r.metal} ({r.purity})</td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 500 }}>{fmt(r.revenueExTax)}</td>
                      <td style={{ padding: '10px 12px', textAlign: 'right' }}>{fmt(r.grossMakingCharge)}</td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', color: 'hsl(0,75%,45%)' }}>
                        {r.discount > 0 ? `-${fmt(r.discount)}` : '₹0'}
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 600, color: 'hsl(var(--primary))' }}>
                        {fmt(r.netMakingCharge)}
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                        {r.cogs !== null ? fmt(r.cogs) : <span style={{ color: 'var(--color-muted-foreground)' }}>-</span>}
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 600, color: r.grossProfit !== null && r.grossProfit >= 0 ? 'hsl(142,70%,35%)' : 'hsl(0,75%,45%)' }}>
                        {r.grossProfit !== null ? fmt(r.grossProfit) : <span style={{ color: 'var(--color-muted-foreground)' }}>-</span>}
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 600 }}>
                        {r.profitMargin !== null ? `${r.profitMargin.toFixed(1)}%` : <span style={{ color: 'var(--color-muted-foreground)' }}>-</span>}
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                        <span style={{
                          fontSize: 10,
                          fontWeight: 700,
                          padding: '2px 6px',
                          borderRadius: 8,
                          background: r.costStatus === 'VERIFIED' ? 'color-mix(in srgb, hsl(var(--success, 142 70% 45%)) 15%, transparent)' : 'color-mix(in srgb, hsl(var(--primary)) 15%, transparent)',
                          color: r.costStatus === 'VERIFIED' ? 'hsl(var(--success, 142 70% 45%))' : 'hsl(var(--primary))',
                        }}>
                          {r.costStatus === 'VERIFIED' ? 'VERIFIED' : 'COST PENDING'}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {profitData.detailedRows.length === 0 && (
                    <tr>
                      <td colSpan={12} style={{ textAlign: 'center', padding: 24, color: 'var(--color-muted-foreground)' }}>
                        No profit rows recorded in period.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ─── Interactive Invoice Quick-View Inspection Modal ────────────────── */}
      {inspectingInvoice && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(0,0,0,0.7)',
            backdropFilter: 'blur(4px)',
            padding: 20,
          }}
          onClick={() => setInspectingInvoice(null)}
        >
          <div
            style={{
              background: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              borderRadius: 12,
              width: '100%',
              maxWidth: 580,
              boxShadow: '0 20px 40px rgba(0,0,0,0.4)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '16px 20px',
              borderBottom: '1px solid var(--color-border)',
              background: 'hsl(var(--muted))',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <FileText size={18} style={{ color: 'hsl(var(--primary))' }} />
                <div>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: 'var(--color-foreground)' }}>
                    Invoice {inspectingInvoice.invoiceNumber}
                  </h3>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                    Date: {inspectingInvoice.invoiceDate} • Branch: {inspectingInvoice.branchName || 'Main Showroom'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectingInvoice(null)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--color-muted-foreground)',
                  cursor: 'pointer',
                  padding: 4,
                  display: 'flex',
                  alignItems: 'center',
                  borderRadius: 4,
                }}
                aria-label="Close invoice modal"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Customer Box */}
              <div style={{
                background: 'hsl(var(--muted))',
                borderRadius: 8,
                padding: '12px 16px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}>
                <div>
                  <div style={{ fontSize: 11, textTransform: 'uppercase', fontWeight: 600, color: 'var(--color-muted-foreground)' }}>
                    Customer
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 2 }}>
                    {inspectingInvoice.customerName || 'Walk-in Customer'}
                  </div>
                  {inspectingInvoice.mobile && (
                    <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                      Phone: {inspectingInvoice.mobile}
                    </div>
                  )}
                </div>
                {inspectingInvoice.paymentStatus && (
                  <span style={{
                    fontSize: 11,
                    fontWeight: 700,
                    padding: '3px 10px',
                    borderRadius: 12,
                    background: inspectingInvoice.paymentStatus === 'PAID' ? 'hsla(142,70%,50%,0.15)' : 'hsla(0,70%,50%,0.15)',
                    color: inspectingInvoice.paymentStatus === 'PAID' ? 'hsl(142,70%,35%)' : 'hsl(0,75%,45%)',
                  }}>
                    {inspectingInvoice.paymentStatus}
                  </span>
                )}
              </div>

              {/* Financial Summary Breakdown */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: 10,
              }}>
                <div style={{ background: 'hsl(var(--muted))', padding: 12, borderRadius: 8, textAlign: 'center' }}>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>Grand Total</div>
                  <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4, color: 'var(--color-foreground)' }}>
                    {fmt(inspectingInvoice.grandTotal || inspectingInvoice.totalAmount)}
                  </div>
                </div>
                <div style={{ background: 'hsl(var(--muted))', padding: 12, borderRadius: 8, textAlign: 'center' }}>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>Total Paid</div>
                  <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4, color: 'hsl(142,70%,35%)' }}>
                    {fmt(inspectingInvoice.paidAmount !== undefined ? inspectingInvoice.paidAmount : (inspectingInvoice.grandTotal || inspectingInvoice.totalAmount))}
                  </div>
                </div>
                <div style={{ background: 'hsl(var(--muted))', padding: 12, borderRadius: 8, textAlign: 'center' }}>
                  <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', fontWeight: 600 }}>Balance Due</div>
                  <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4, color: inspectingInvoice.balanceAmount > 0 ? 'hsl(0,75%,45%)' : 'var(--color-muted-foreground)' }}>
                    {fmt(inspectingInvoice.balanceAmount || 0)}
                  </div>
                </div>
              </div>

              {/* Item Weight Detail if opened from metal line item */}
              {inspectingInvoice.itemName && (
                <div style={{
                  border: '1px solid var(--color-border)',
                  borderRadius: 8,
                  padding: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  background: 'color-mix(in srgb, hsl(var(--primary)) 4%, transparent)',
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--color-foreground)' }}>
                      {inspectingInvoice.itemName}
                    </div>
                    {inspectingInvoice.metal && (
                      <span style={{ fontSize: 11, fontWeight: 700, color: 'hsl(var(--primary))' }}>
                        {inspectingInvoice.metal} ({inspectingInvoice.purity || 'Standard'})
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    <div>Gross: <strong>{fmtWt(inspectingInvoice.grossWeight)}</strong></div>
                    <div>Net: <strong>{fmtWt(inspectingInvoice.netWeight)}</strong></div>
                    <div>Fine 24K: <strong style={{ color: 'hsl(var(--primary))' }}>{fmtWt(inspectingInvoice.fineWeight)}</strong></div>
                  </div>
                  {inspectingInvoice.makingCharge !== undefined && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, paddingTop: 4, borderTop: '1px solid var(--color-border)' }}>
                      <span>Making Charge: <strong>{fmt(inspectingInvoice.makingCharge)}</strong></span>
                      {inspectingInvoice.discountAmount > 0 && (
                        <span style={{ color: 'hsl(0,75%,45%)' }}>Discount: -{fmt(inspectingInvoice.discountAmount)}</span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '14px 20px',
              borderTop: '1px solid var(--color-border)',
              background: 'hsl(var(--muted))',
            }}>
              <a
                href="/sales"
                className="btn btn-secondary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}
              >
                <span>View in Sales Invoices</span>
                <ArrowUpRight size={13} />
              </a>
              <button
                type="button"
                onClick={() => setInspectingInvoice(null)}
                className="btn btn-primary btn-sm"
                style={{ fontSize: 12, padding: '6px 16px' }}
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
