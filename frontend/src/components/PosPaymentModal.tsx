import { useState, useMemo } from 'react'
import { X, Banknote, CreditCard, Smartphone, Landmark, FileText, CheckCircle2 } from 'lucide-react'

interface PosPaymentModalProps {
  grandTotal: number
  onClose: () => void
  onComplete: (payments: Record<string, number>) => void
}

export function PosPaymentModal({ grandTotal, onClose, onComplete }: PosPaymentModalProps) {
  const [payments, setPayments] = useState<Record<string, number>>({
    CASH: 0,
    CARD: 0,
    UPI: 0,
    BANK: 0,
    OTHER: 0
  })

  const [activeInput, setActiveInput] = useState<string | null>('CASH')

  const totalPaid = useMemo(() => {
    return Object.values(payments).reduce((sum, val) => sum + (val || 0), 0)
  }, [payments])

  const balance = grandTotal - totalPaid
  const isComplete = totalPaid >= grandTotal

  const fmt = (n: number) => n.toLocaleString('en-IN')

  const updatePayment = (method: string, amount: string) => {
    const val = parseFloat(amount) || 0
    setPayments(prev => ({ ...prev, [method]: val }))
  }

  // Quick action: pay exact balance using the active method
  const handlePayBalance = (method: string) => {
    if (balance > 0) {
      setPayments(prev => ({ ...prev, [method]: (prev[method] || 0) + balance }))
    }
  }

  const methods = [
    { id: 'CASH', label: 'Cash', icon: <Banknote size={16} /> },
    { id: 'CARD', label: 'Credit/Debit Card', icon: <CreditCard size={16} /> },
    { id: 'UPI', label: 'UPI / QR', icon: <Smartphone size={16} /> },
    { id: 'BANK', label: 'Bank Transfer (NEFT/RTGS)', icon: <Landmark size={16} /> },
    { id: 'OTHER', label: 'Other', icon: <FileText size={16} /> },
  ]

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(2px)' }}>
      <div style={{ background: 'var(--color-card)', borderRadius: 8, width: 600, boxShadow: '0 20px 40px rgba(0,0,0,0.2)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid var(--color-border)', background: 'var(--color-card)' }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--color-foreground)', margin: 0 }}>Settle Payment</h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}><X size={20} /></button>
        </div>

        {/* Math Summary */}
        <div style={{ display: 'flex', borderBottom: '1px solid var(--color-border)' }}>
          <div style={{ flex: 1, padding: 20, textAlign: 'center', borderRight: '1px solid var(--color-border)', background: 'var(--color-card)' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>Invoice Total</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--color-foreground)' }}>₹{fmt(grandTotal)}</div>
          </div>
          <div style={{ flex: 1, padding: 20, textAlign: 'center', borderRight: '1px solid var(--color-border)', background: 'color-mix(in srgb, hsl(142,60%,45%) 12%, hsl(var(--card)))' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'hsl(142,65%,45%)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>Amount Paid</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: 'hsl(142,70%,40%)' }}>₹{fmt(totalPaid)}</div>
          </div>
          <div style={{ flex: 1, padding: 20, textAlign: 'center', background: balance > 0 ? 'color-mix(in srgb, hsl(var(--destructive)) 12%, hsl(var(--card)))' : 'color-mix(in srgb, hsl(142,60%,45%) 12%, hsl(var(--card)))' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: balance > 0 ? 'hsl(var(--destructive))' : 'hsl(142,65%,45%)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>Balance Due</div>
            <div style={{ fontSize: 24, fontWeight: 700, color: balance > 0 ? 'hsl(var(--destructive))' : 'hsl(142,70%,40%)' }}>₹{fmt(balance)}</div>
          </div>
        </div>

        {/* Payment Entry Form */}
        <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
          
          <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginBottom: -4 }}>Split payments allowed. Enter amounts against respective methods.</div>
          
          {methods.map(m => (
            <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 10, color: 'var(--color-foreground)', fontSize: 14, fontWeight: 600 }}>
                {m.icon} {m.label}
              </div>
              <div style={{ position: 'relative', width: 200 }}>
                <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)', fontWeight: 600 }}>₹</span>
                <input
                  type="number"
                  placeholder="0"
                  value={payments[m.id] || ''}
                  onChange={e => updatePayment(m.id, e.target.value)}
                  onFocus={() => setActiveInput(m.id)}
                  style={{
                    width: '100%', boxSizing: 'border-box', padding: '10px 12px 10px 28px',
                    fontSize: 15, fontWeight: 700, border: `2px solid ${activeInput === m.id ? 'hsl(var(--primary))' : 'var(--color-border)'}`,
                    borderRadius: 6, outline: 'none', textAlign: 'right', color: 'var(--color-foreground)',
                    background: 'var(--color-card)',
                  }}
                />
              </div>
              <button 
                onClick={() => handlePayBalance(m.id)}
                disabled={balance <= 0}
                style={{ 
                  padding: '6px 12px', fontSize: 11, fontWeight: 700, borderRadius: 4, 
                  border: '1px solid var(--color-border)', background: 'hsl(var(--muted))', color: balance > 0 ? 'var(--color-foreground)' : 'var(--color-muted-foreground)',
                  cursor: balance > 0 ? 'pointer' : 'not-allowed', visibility: balance > 0 ? 'visible' : 'hidden'
                }}
              >
                Pay Rest
              </button>
            </div>
          ))}

        </div>

        {/* Footer Actions */}
        <div style={{ padding: '16px 24px', background: 'color-mix(in srgb, hsl(var(--muted)) 40%, hsl(var(--card)))', borderTop: '1px solid var(--color-border)', display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
          <button onClick={onClose} className="btn btn-secondary" style={{ padding: '8px 24px' }}>Cancel</button>
          <button 
            onClick={() => onComplete(payments)}
            disabled={!isComplete}
            className="btn btn-primary" 
            style={{ 
              padding: '8px 24px', display: 'flex', alignItems: 'center', gap: 8,
              cursor: isComplete ? 'pointer' : 'not-allowed'
            }}
          >
            {isComplete && <CheckCircle2 size={16} />} 
            Complete Transaction
          </button>
        </div>

      </div>
    </div>
  )
}

