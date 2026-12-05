import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Mail, MapPin, Phone, FileText, ShoppingBag, QrCode } from 'lucide-react'
import { useCustomer, formatCustomerName } from '@/api/customerApi'
import { ErrorState } from '@/components/ui/states/ErrorState'
import { LoadingState } from '@/components/ui/states/LoadingState'
import { CustomerLedgerModal } from '@/components/CustomerLedgerModal'
import { CustomerFeedbackLinkModal } from '@/components/CustomerFeedbackLinkModal'

export function CustomerProfile() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { data: customer, isLoading, isError, refetch } = useCustomer(id)

  const [isLedgerOpen, setLedgerOpen] = useState(false)
  const [isFeedbackOpen, setFeedbackOpen] = useState(false)

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1)
    } else {
      navigate('/customers')
    }
  }

  if (isLoading) return <LoadingState />
  if (isError) return <ErrorState message="Unable to load this customer. Please try again." onRetry={refetch} />
  if (!customer) return <ErrorState message="Customer not found." onRetry={handleBack} />

  const fields = [
    ['Mobile', customer.mobile],
    ['Email', customer.email || '—'],
    ['City', customer.city || '—'],
    ['State', customer.state || '—'],
    ['Pincode', customer.pincode || '—'],
    ['Date of birth', customer.dateOfBirth ? new Date(customer.dateOfBirth).toLocaleDateString('en-IN') : '—'],
    ['Anniversary', customer.anniversary ? new Date(customer.anniversary).toLocaleDateString('en-IN') : '—'],
    ['Customer since', new Date(customer.createdAt).toLocaleDateString('en-IN')],
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16 }}>
          <button
            type="button"
            onClick={handleBack}
            aria-label="Back to previous page"
            title="Go back"
            style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 4, padding: 6, cursor: 'pointer', color: 'var(--color-muted-foreground)' }}
          >
            <ArrowLeft size={16} />
          </button>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                {formatCustomerName(customer)}
              </h1>
              <span style={{
                padding: '2px 8px', borderRadius: 4, fontSize: 11, fontWeight: 600,
                background: customer.status === 'ACTIVE' ? 'hsla(142,60%,45%,0.18)' : 'hsla(220,14%,25%,0.5)',
                color: customer.status === 'ACTIVE' ? 'hsl(142,70%,65%)' : 'hsl(215,15%,75%)',
                border: `1px solid ${customer.status === 'ACTIVE' ? 'hsla(142,60%,45%,0.35)' : 'hsla(220,14%,30%,0.6)'}`,
              }}>
                {customer.status}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 20, marginTop: 10, fontSize: 13, color: 'var(--color-muted-foreground)' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Phone size={14} />{customer.mobile}</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Mail size={14} />{customer.email || 'No email'}</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><MapPin size={14} />{[customer.city, customer.state].filter(Boolean).join(', ') || 'No location'}</span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setFeedbackOpen(true)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            title="Generate Customer Feedback Link & QR"
          >
            <QrCode size={14} style={{ color: '#f59e0b' }} />
            <span>Feedback Link & QR</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setLedgerOpen(true)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <FileText size={14} />
            <span>Customer Ledger</span>
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => navigate(`/pos?customerId=${customer.id}`)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <ShoppingBag size={14} />
            <span>New Sale</span>
          </button>
        </div>
      </div>

      <section style={{ background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 4, padding: 20 }}>
        <h2 style={{ fontSize: 15, margin: '0 0 16px', color: 'var(--color-foreground)' }}>Customer details</h2>
        <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 16, margin: 0 }}>
          {fields.map(([label, value]) => (
            <div key={label}>
              <dt style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>{label}</dt>
              <dd style={{ margin: 0, fontSize: 13, fontWeight: 500, color: 'var(--color-foreground)' }}>{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <p style={{ margin: 0, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
        Purchase history, family members, and ledger entries are not represented in the current customer schema.
      </p>
      {isLedgerOpen && (
        <CustomerLedgerModal
          customer={customer}
          isOpen={isLedgerOpen}
          onClose={() => setLedgerOpen(false)}
          onNewSale={() => {
            setLedgerOpen(false)
            navigate(`/pos?customerId=${customer.id}`)
          }}
        />
      )}
      {isFeedbackOpen && (
        <CustomerFeedbackLinkModal
          customer={{
            id: customer.id,
            name: formatCustomerName(customer),
            mobile: customer.mobile,
          }}
          isOpen={isFeedbackOpen}
          onClose={() => setFeedbackOpen(false)}
        />
      )}
    </div>
  )
}
