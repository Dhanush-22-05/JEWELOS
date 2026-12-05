import { useState, useMemo } from 'react'
import {
  X,
  FileText,
  Download,
  Printer,
  Search,
  ArrowUpRight,
  ArrowDownLeft,
  Calendar,
  Phone,
  Mail,
  MapPin,
  CreditCard,
  ShoppingBag,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
} from 'lucide-react'
import { toast } from 'sonner'
import { formatCustomerName, type Customer } from '@/api/customerApi'
import { useCustomerLedger, type CustomerLedgerEntry } from '@/api/salesApi'
import { downloadCSV, sanitizeCSVValue } from '@/utils/csvExport'
import { LoadingState } from '@/components/ui/states/LoadingState'
import { ErrorState } from '@/components/ui/states/ErrorState'

interface CustomerLedgerModalProps {
  customer: Customer | null
  isOpen: boolean
  onClose: () => void
  onNewSale?: (customer: Customer) => void
}

type FilterType = 'ALL' | 'SALES_INVOICE' | 'CUSTOMER_PAYMENT' | 'ADVANCE_RECEIPT' | 'OLD_GOLD_BUYBACK' | 'SALES_RETURN'

export function CustomerLedgerModal({ customer, isOpen, onClose, onNewSale }: CustomerLedgerModalProps) {
  const [searchTerm, setSearchTerm] = useState('')
  const [typeFilter, setTypeFilter] = useState<FilterType>('ALL')
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc')

  const { data: ledgerEntries = [], isLoading, isError, refetch } = useCustomerLedger(customer?.id)

  const fmtCurrency = (val: number) => {
    return '₹' + Math.abs(val).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  }

  const fmtDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr)
      if (isNaN(d.getTime())) return dateStr
      return d.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    } catch {
      return dateStr
    }
  }

  // Summary calculations
  const summary = useMemo(() => {
    let totalDebit = 0
    let totalCredit = 0
    for (const entry of ledgerEntries) {
      totalDebit += Number(entry.debitAmount) || 0
      totalCredit += Number(entry.creditAmount) || 0
    }

    // Latest running balance or calculate
    const lastEntry = ledgerEntries.length > 0 ? ledgerEntries[ledgerEntries.length - 1] : null
    const netBalance = lastEntry && typeof lastEntry.balanceAmount === 'number'
      ? lastEntry.balanceAmount
      : (customer?.outstanding ?? (totalDebit - totalCredit))

    return {
      totalDebit,
      totalCredit,
      netBalance,
      count: ledgerEntries.length,
    }
  }, [ledgerEntries, customer])

  // Filtered entries
  const filteredEntries = useMemo(() => {
    let list = [...ledgerEntries]

    if (typeFilter !== 'ALL') {
      list = list.filter(e => e.transactionType === typeFilter)
    }

    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase()
      list = list.filter(e =>
        (e.transactionNumber && e.transactionNumber.toLowerCase().includes(q)) ||
        (e.referenceId && e.referenceId.toLowerCase().includes(q)) ||
        (e.notes && e.notes.toLowerCase().includes(q)) ||
        (e.transactionType && e.transactionType.toLowerCase().includes(q))
      )
    }

    list.sort((a, b) => {
      const tA = new Date(a.transactionDate).getTime()
      const tB = new Date(b.transactionDate).getTime()
      return sortOrder === 'desc' ? tB - tA : tA - tB
    })

    return list
  }, [ledgerEntries, typeFilter, searchTerm, sortOrder])

  if (!isOpen || !customer) return null

  // CSV Export handler
  const handleExportCSV = () => {
    if (ledgerEntries.length === 0) {
      toast.info('No ledger entries available to export.')
      return
    }

    const headers = [
      'Date & Time',
      'Transaction Number',
      'Transaction Type',
      'Reference ID',
      'Debit (INR)',
      'Credit (INR)',
      'Running Balance (INR)',
      'Particulars / Notes',
    ]

    const headerLine = headers.map(h => sanitizeCSVValue(h)).join(',')

    const rows = ledgerEntries.map(e => [
      sanitizeCSVValue(fmtDate(e.transactionDate)),
      sanitizeCSVValue(e.transactionNumber),
      sanitizeCSVValue(formatTransactionType(e.transactionType)),
      sanitizeCSVValue(e.referenceId || ''),
      Number(e.debitAmount || 0).toFixed(2),
      Number(e.creditAmount || 0).toFixed(2),
      Number(e.balanceAmount || 0).toFixed(2),
      sanitizeCSVValue(e.notes || ''),
    ].join(','))

    const csvContent = [headerLine, ...rows].join('\r\n')
    const customerSafeName = formatCustomerName(customer).replace(/[^a-zA-Z0-9_-]/g, '_')
    const dateStr = new Date().toISOString().slice(0, 10)
    const filename = `Customer_Ledger_${customerSafeName}_${dateStr}.csv`

    downloadCSV(csvContent, filename)
    toast.success(`Exported ${ledgerEntries.length} ledger transactions to CSV.`)
  }

  const handlePrint = () => {
    window.print()
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-ledger-modal-title"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.65)',
        backdropFilter: 'blur(4px)',
        padding: 20,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          .customer-ledger-printable, .customer-ledger-printable * {
            visibility: visible;
          }
          .customer-ledger-printable {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            background: white !important;
            color: black !important;
            box-shadow: none !important;
            border: none !important;
            padding: 0 !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      <div
        className="customer-ledger-printable"
        style={{
          display: 'flex',
          flexDirection: 'column',
          width: 980,
          maxWidth: '100%',
          maxHeight: '92vh',
          background: 'var(--color-card)',
          borderRadius: 10,
          boxShadow: '0 24px 48px rgba(0,0,0,0.3)',
          border: '1px solid var(--color-border)',
          overflow: 'hidden',
        }}
      >
        {/* Top Action Bar */}
        <div
          className="no-print"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 20px',
            borderBottom: '1px solid var(--color-border)',
            background: 'var(--color-card)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: 6,
                background: 'color-mix(in srgb, hsl(var(--primary)) 16%, transparent)',
                color: 'hsl(var(--primary))',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <FileText size={18} />
            </div>
            <div>
              <div
                id="customer-ledger-modal-title"
                style={{ fontSize: 16, fontWeight: 700, color: 'var(--color-foreground)' }}
              >
                Customer Ledger Statement
              </div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                Account Statement &amp; Transaction History
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {onNewSale && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onNewSale(customer)}
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <ShoppingBag size={14} />
                <span>New Sale</span>
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleExportCSV}
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              title="Download CSV statement"
            >
              <FileSpreadsheet size={14} />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handlePrint}
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              title="Print official statement"
            >
              <Printer size={14} />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close ledger modal"
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: 'var(--color-muted-foreground)',
                padding: 6,
                borderRadius: 4,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Modal Scrollable Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 20 }}>
          
          {/* Customer Profile Banner */}
          <div
            style={{
              padding: '16px 20px',
              borderRadius: 8,
              background: 'color-mix(in srgb, var(--color-background) 65%, var(--color-card))',
              border: '1px solid var(--color-border)',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 16,
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 18, fontWeight: 700, color: 'var(--color-foreground)' }}>
                  {formatCustomerName(customer)}
                </span>
                <span
                  style={{
                    padding: '2px 8px',
                    borderRadius: 4,
                    fontSize: 10,
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    background: customer.status === 'ACTIVE' ? 'hsla(142,60%,45%,0.15)' : 'hsla(220,14%,25%,0.4)',
                    color: customer.status === 'ACTIVE' ? 'hsl(142,70%,45%)' : 'hsl(215,15%,65%)',
                    border: `1px solid ${customer.status === 'ACTIVE' ? 'hsla(142,60%,45%,0.3)' : 'hsla(220,14%,30%,0.5)'}`,
                  }}
                >
                  {customer.status}
                </span>
                {customer.customerType && (
                  <span
                    style={{
                      padding: '2px 8px',
                      borderRadius: 4,
                      fontSize: 10,
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)',
                      color: 'hsl(var(--primary))',
                      border: '1px solid color-mix(in srgb, hsl(var(--primary)) 25%, transparent)',
                    }}
                  >
                    {customer.customerType}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 8, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Phone size={13} /> {customer.mobile}
                </span>
                {customer.email && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <Mail size={13} /> {customer.email}
                  </span>
                )}
                {(customer.city || customer.state) && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <MapPin size={13} /> {[customer.city, customer.state].filter(Boolean).join(', ')}
                  </span>
                )}
                {customer.panNo && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <CreditCard size={13} /> PAN: <strong>{customer.panNo}</strong>
                  </span>
                )}
              </div>
            </div>

            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Net Balance
              </div>
              <div
                style={{
                  fontSize: 22,
                  fontWeight: 800,
                  color: summary.netBalance > 0
                    ? 'hsl(0, 75%, 60%)'
                    : summary.netBalance < 0
                    ? 'hsl(142, 70%, 45%)'
                    : 'var(--color-foreground)',
                }}
              >
                {fmtCurrency(summary.netBalance)}
                <span style={{ fontSize: 13, fontWeight: 700, marginLeft: 4 }}>
                  {summary.netBalance > 0 ? 'Dr (Due)' : summary.netBalance < 0 ? 'Cr (Advance)' : 'Settled'}
                </span>
              </div>
            </div>
          </div>

          {/* 4 KPI Summary Cards */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: 12,
            }}
          >
            {/* Total Debits */}
            <div
              style={{
                padding: '12px 16px',
                borderRadius: 8,
                background: 'var(--color-card)',
                border: '1px solid var(--color-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                  Total Invoiced / Billed
                </span>
                <ArrowUpRight size={15} style={{ color: 'hsl(0, 70%, 55%)' }} />
              </div>
              <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--color-foreground)' }}>
                {fmtCurrency(summary.totalDebit)}
              </div>
              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Total debits</span>
            </div>

            {/* Total Credits */}
            <div
              style={{
                padding: '12px 16px',
                borderRadius: 8,
                background: 'var(--color-card)',
                border: '1px solid var(--color-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                  Total Received / Paid
                </span>
                <ArrowDownLeft size={15} style={{ color: 'hsl(142, 70%, 45%)' }} />
              </div>
              <div style={{ fontSize: 18, fontWeight: 700, color: 'hsl(142, 70%, 45%)' }}>
                {fmtCurrency(summary.totalCredit)}
              </div>
              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Payments, advances &amp; buybacks</span>
            </div>

            {/* Current Outstanding */}
            <div
              style={{
                padding: '12px 16px',
                borderRadius: 8,
                background: summary.netBalance > 0
                  ? 'color-mix(in srgb, hsl(0, 75%, 60%) 10%, var(--color-card))'
                  : 'color-mix(in srgb, hsl(142, 60%, 45%) 10%, var(--color-card))',
                border: `1px solid ${
                  summary.netBalance > 0
                    ? 'color-mix(in srgb, hsl(0, 75%, 60%) 30%, transparent)'
                    : 'color-mix(in srgb, hsl(142, 60%, 45%) 30%, transparent)'
                }`,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                  Current Outstanding
                </span>
                {summary.netBalance > 0 ? (
                  <AlertCircle size={15} style={{ color: 'hsl(0, 75%, 60%)' }} />
                ) : (
                  <CheckCircle2 size={15} style={{ color: 'hsl(142, 70%, 45%)' }} />
                )}
              </div>
              <div
                style={{
                  fontSize: 18,
                  fontWeight: 700,
                  color: summary.netBalance > 0 ? 'hsl(0, 75%, 60%)' : 'hsl(142, 70%, 45%)',
                }}
              >
                {fmtCurrency(summary.netBalance)}
              </div>
              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                {summary.netBalance > 0 ? 'Pending payment from customer' : 'Customer account settled / credit'}
              </span>
            </div>

            {/* Total Transactions */}
            <div
              style={{
                padding: '12px 16px',
                borderRadius: 8,
                background: 'var(--color-card)',
                border: '1px solid var(--color-border)',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)', textTransform: 'uppercase' }}>
                  Ledger Transactions
                </span>
                <Calendar size={15} style={{ color: 'hsl(var(--primary))' }} />
              </div>
              <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--color-foreground)' }}>
                {summary.count}
              </div>
              <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                {filteredEntries.length} showing in view
              </span>
            </div>
          </div>

          {/* Filter & Search Bar */}
          <div
            className="no-print"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            {/* Search Input */}
            <div style={{ position: 'relative', minWidth: 260, flex: '1 1 260px' }}>
              <Search
                size={14}
                style={{
                  position: 'absolute',
                  left: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--color-muted-foreground)',
                }}
              />
              <input
                type="text"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Search by transaction #, reference, notes…"
                style={{
                  width: '100%',
                  padding: '7px 10px 7px 32px',
                  borderRadius: 6,
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-background)',
                  color: 'var(--color-foreground)',
                  fontSize: 13,
                  outline: 'none',
                }}
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  style={{
                    position: 'absolute',
                    right: 8,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: 'var(--color-muted-foreground)',
                    padding: 2,
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Type Filter Buttons */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <FilterPill
                label="All"
                active={typeFilter === 'ALL'}
                onClick={() => setTypeFilter('ALL')}
              />
              <FilterPill
                label="Invoices"
                active={typeFilter === 'SALES_INVOICE'}
                onClick={() => setTypeFilter('SALES_INVOICE')}
              />
              <FilterPill
                label="Payments"
                active={typeFilter === 'CUSTOMER_PAYMENT'}
                onClick={() => setTypeFilter('CUSTOMER_PAYMENT')}
              />
              <FilterPill
                label="Advances"
                active={typeFilter === 'ADVANCE_RECEIPT'}
                onClick={() => setTypeFilter('ADVANCE_RECEIPT')}
              />
              <FilterPill
                label="Old Gold"
                active={typeFilter === 'OLD_GOLD_BUYBACK'}
                onClick={() => setTypeFilter('OLD_GOLD_BUYBACK')}
              />

              <button
                type="button"
                onClick={() => setSortOrder(s => s === 'desc' ? 'asc' : 'desc')}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: 11, padding: '4px 8px' }}
                title={`Sorting: ${sortOrder === 'desc' ? 'Newest first' : 'Oldest first'}`}
              >
                Sort: {sortOrder === 'desc' ? 'Newest' : 'Oldest'}
              </button>
            </div>
          </div>

          {/* Table Container */}
          <div
            style={{
              border: '1px solid var(--color-border)',
              borderRadius: 8,
              overflow: 'hidden',
              background: 'var(--color-card)',
            }}
          >
            {isLoading ? (
              <div style={{ padding: 40 }}>
                <LoadingState />
              </div>
            ) : isError ? (
              <div style={{ padding: 30 }}>
                <ErrorState message="Unable to load customer ledger entries." onRetry={refetch} />
              </div>
            ) : filteredEntries.length === 0 ? (
              <div style={{ padding: '48px 24px', textAlign: 'center' }}>
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 24,
                    background: 'var(--color-background)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 12px',
                    color: 'var(--color-muted-foreground)',
                  }}
                >
                  <FileText size={24} />
                </div>
                <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 4 }}>
                  No Ledger Transactions Found
                </div>
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', maxWidth: 360, margin: '0 auto 16px' }}>
                  {searchTerm || typeFilter !== 'ALL'
                    ? 'No transactions matched the selected filters. Try clearing search or selecting All.'
                    : 'No sales invoices, payments, or advances recorded for this customer yet.'}
                </div>
                {(searchTerm || typeFilter !== 'ALL') && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setSearchTerm('')
                      setTypeFilter('ALL')
                    }}
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table
                  style={{
                    width: '100%',
                    borderCollapse: 'collapse',
                    textAlign: 'left',
                    fontSize: 12,
                  }}
                >
                  <thead>
                    <tr
                      style={{
                        background: 'color-mix(in srgb, var(--color-background) 75%, var(--color-card))',
                        borderBottom: '1px solid var(--color-border)',
                        color: 'var(--color-muted-foreground)',
                        fontSize: 11,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                      }}
                    >
                      <th style={{ padding: '10px 14px', fontWeight: 600 }}>Date</th>
                      <th style={{ padding: '10px 14px', fontWeight: 600 }}>Transaction #</th>
                      <th style={{ padding: '10px 14px', fontWeight: 600 }}>Type</th>
                      <th style={{ padding: '10px 14px', fontWeight: 600 }}>Reference</th>
                      <th style={{ padding: '10px 14px', fontWeight: 600, textAlign: 'right' }}>Debit (₹)</th>
                      <th style={{ padding: '10px 14px', fontWeight: 600, textAlign: 'right' }}>Credit (₹)</th>
                      <th style={{ padding: '10px 14px', fontWeight: 600, textAlign: 'right' }}>Balance (₹)</th>
                      <th style={{ padding: '10px 14px', fontWeight: 600 }}>Notes / Particulars</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEntries.map((entry, idx) => {
                      const debit = Number(entry.debitAmount) || 0
                      const credit = Number(entry.creditAmount) || 0
                      const balance = Number(entry.balanceAmount) || 0
                      const isDr = balance > 0
                      const isCr = balance < 0

                      return (
                        <tr
                          key={entry.id || idx}
                          style={{
                            borderBottom: '1px solid var(--color-border)',
                            background: idx % 2 === 0 ? 'transparent' : 'color-mix(in srgb, var(--color-background) 30%, transparent)',
                          }}
                        >
                          <td style={{ padding: '10px 14px', color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>
                            {fmtDate(entry.transactionDate)}
                          </td>
                          <td style={{ padding: '10px 14px', fontWeight: 600, color: 'var(--color-foreground)', whiteSpace: 'nowrap' }}>
                            {entry.transactionNumber}
                          </td>
                          <td style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>
                            <TransactionBadge type={entry.transactionType} />
                          </td>
                          <td style={{ padding: '10px 14px', color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>
                            {entry.referenceId || '-'}
                          </td>
                          <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: debit > 0 ? 600 : 400, color: debit > 0 ? 'var(--color-foreground)' : 'var(--color-muted-foreground)' }}>
                            {debit > 0 ? fmtCurrency(debit) : '-'}
                          </td>
                          <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: credit > 0 ? 600 : 400, color: credit > 0 ? 'hsl(142, 70%, 45%)' : 'var(--color-muted-foreground)' }}>
                            {credit > 0 ? fmtCurrency(credit) : '-'}
                          </td>
                          <td
                            style={{
                              padding: '10px 14px',
                              textAlign: 'right',
                              fontWeight: 700,
                              color: isDr ? 'hsl(0, 75%, 60%)' : isCr ? 'hsl(142, 70%, 45%)' : 'var(--color-foreground)',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {fmtCurrency(balance)} {isDr ? 'Dr' : isCr ? 'Cr' : ''}
                          </td>
                          <td style={{ padding: '10px 14px', color: 'var(--color-muted-foreground)', maxWidth: 220 }}>
                            {entry.notes || '-'}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Statement Footer */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: 12,
              color: 'var(--color-muted-foreground)',
              paddingTop: 8,
              borderTop: '1px dashed var(--color-border)',
            }}
          >
            <div>
              Generated on {new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} · Official Statement of Account
            </div>
            <div style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>
              Closing Balance: {fmtCurrency(summary.netBalance)} {summary.netBalance > 0 ? 'Dr' : summary.netBalance < 0 ? 'Cr' : ''}
            </div>
          </div>

        </div>
      </div>
    </div>
  )
}

function FilterPill({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        padding: '4px 10px',
        borderRadius: 20,
        fontSize: 11,
        fontWeight: 600,
        cursor: 'pointer',
        border: '1px solid',
        borderColor: active ? 'hsl(var(--primary))' : 'var(--color-border)',
        background: active ? 'color-mix(in srgb, hsl(var(--primary)) 16%, transparent)' : 'var(--color-card)',
        color: active ? 'hsl(var(--primary))' : 'var(--color-muted-foreground)',
        transition: 'all 0.15s ease',
      }}
    >
      {label}
    </button>
  )
}

function formatTransactionType(type: string): string {
  switch (type) {
    case 'SALES_INVOICE':
      return 'Sales Invoice'
    case 'CUSTOMER_PAYMENT':
      return 'Payment Received'
    case 'ADVANCE_RECEIPT':
      return 'Advance Deposit'
    case 'OLD_GOLD_BUYBACK':
      return 'Old Gold Buyback'
    case 'SALES_RETURN':
      return 'Sales Return'
    default:
      return type.replace(/_/g, ' ')
  }
}

function TransactionBadge({ type }: { type: string }) {
  let label = formatTransactionType(type)
  let bg = 'color-mix(in srgb, var(--color-muted-foreground) 15%, transparent)'
  let color = 'var(--color-muted-foreground)'
  let border = 'color-mix(in srgb, var(--color-muted-foreground) 30%, transparent)'

  if (type === 'SALES_INVOICE') {
    bg = 'color-mix(in srgb, hsl(210, 80%, 55%) 15%, transparent)'
    color = 'hsl(210, 85%, 65%)'
    border = 'color-mix(in srgb, hsl(210, 80%, 55%) 30%, transparent)'
  } else if (type === 'CUSTOMER_PAYMENT') {
    bg = 'color-mix(in srgb, hsl(142, 60%, 45%) 15%, transparent)'
    color = 'hsl(142, 70%, 45%)'
    border = 'color-mix(in srgb, hsl(142, 60%, 45%) 30%, transparent)'
  } else if (type === 'ADVANCE_RECEIPT') {
    bg = 'color-mix(in srgb, hsl(38, 92%, 50%) 15%, transparent)'
    color = 'hsl(38, 92%, 45%)'
    border = 'color-mix(in srgb, hsl(38, 92%, 50%) 30%, transparent)'
  } else if (type === 'OLD_GOLD_BUYBACK') {
    bg = 'color-mix(in srgb, hsl(25, 90%, 50%) 15%, transparent)'
    color = 'hsl(25, 90%, 50%)'
    border = 'color-mix(in srgb, hsl(25, 90%, 50%) 30%, transparent)'
  } else if (type === 'SALES_RETURN') {
    bg = 'color-mix(in srgb, hsl(0, 75%, 60%) 15%, transparent)'
    color = 'hsl(0, 75%, 60%)'
    border = 'color-mix(in srgb, hsl(0, 75%, 60%) 30%, transparent)'
  }

  return (
    <span
      style={{
        display: 'inline-block',
        padding: '2px 8px',
        borderRadius: 4,
        fontSize: 10,
        fontWeight: 700,
        textTransform: 'uppercase',
        letterSpacing: '0.02em',
        background: bg,
        color,
        border: `1px solid ${border}`,
      }}
    >
      {label}
    </span>
  )
}

