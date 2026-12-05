import { useState } from 'react'
import { X, CheckCircle2, Loader2, FileText, AlertCircle } from 'lucide-react'
import { formatCustomerName, type Customer } from '@/api/customerApi'
import { salesApi } from '@/api/salesApi'
import type { TagItem } from '@/api/tagApi'

interface PosConfirmationModalProps {
  customer: Customer | null
  cart: (TagItem & { qty: number, discountAmount: number })[]
  payments: Record<string, number>
  subtotal: number
  totalDiscount: number
  taxable: number
  gst: number
  grandTotal: number
  totalPaid: number
  balanceDue: number
  companyId?: string
  branchId?: string
  onClose: () => void
  onSuccess: (invoice?: any) => void
}

export function PosConfirmationModal(props: PosConfirmationModalProps) {
  const [isProcessing, setIsProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { customer, cart, totalDiscount, gst, grandTotal, totalPaid, balanceDue, companyId, branchId, onClose, onSuccess } = props

  // Calculate totals
  const totalGross = cart.reduce((sum, item) => sum + (item.weights?.grossWeight || item.grossWeight), 0)
  const totalNet = cart.reduce((sum, item) => sum + (item.weights?.netWeight || item.netWeight), 0)
  const totalFine = cart.reduce((sum, item) => sum + (item.weights?.fineWeight || item.fineWeight), 0)
  const totalGoldValue = cart.reduce((sum, item) => sum + (item.pricing?.goldValue || 0), 0)
  const totalLabour = cart.reduce((sum, item) => sum + (item.pricing?.labourCharge || 0), 0)
  
  // Wastage Amount = Selling Price - Gold Value - Labour
  const totalWastageAmount = cart.reduce((sum, item) => {
    const sp = item.pricing?.sellingPrice || item.price
    const gv = item.pricing?.goldValue || 0
    const lab = item.pricing?.labourCharge || 0
    return sum + (sp - gv - lab)
  }, 0)

  const fmtWt = (n: number) => n.toFixed(3) + 'g'
  const fmt = (n: number) => '₹' + n.toLocaleString('en-IN')

  const handleConfirm = async () => {
    if (cart.length === 0) {
      setError("Cart is empty.")
      return
    }
    
    setIsProcessing(true)
    setError(null)
    
    try {
      const items = cart.map((item) => {
        const inv = item.inventoryItem
        const dm = (item as any).diamondMaster
        const isDiamond = Boolean(dm || item.metal === 'Diamond')
        const gWeight = Number(item.weights?.grossWeight ?? item.grossWeight ?? 0)
        const nWeight = Number(item.weights?.netWeight ?? item.netWeight ?? 0)
        const fWeight = Number(item.weights?.fineWeight ?? item.fineWeight ?? 0)
        const sWeight = Number(item.weights?.stoneWeight ?? item.stoneWeight ?? 0)
        const diamondVal = isDiamond ? Number(item.price) : 0
        const goldVal = isDiamond ? 0 : Number(item.pricing?.goldValue ?? (item.price - (item.pricing?.labourCharge ?? 0)))
        const goldRate = isDiamond ? Number(item.price) : Number(item.pricing?.goldRate ?? (nWeight > 0 ? goldVal / nWeight : item.price))
        const labourVal = isDiamond ? 0 : Number(item.pricing?.labourCharge ?? 0)
        const disc = Number(item.discountAmount ?? 0)
        const skuVal = dm?.sku || inv?.sku || (item as any).sku || item.tagNumber
        const barcodeVal = dm?.barcode || (item as any).barcode || inv?.barcode || item.tagNumber

        return {
          diamondId: dm?.id || undefined,
          productId: inv?.productId || undefined,
          inventoryItemId: item.inventoryItemId || inv?.id || undefined,
          sku: skuVal,
          barcode: barcodeVal,
          name: item.tagNumber ? `${item.category} (${item.tagNumber})` : (inv?.name || item.category || 'Jewellery'),
          itemType: isDiamond ? 'DIAMOND' : (inv?.itemType || 'JEWELLERY'),
          purity: item.purity || inv?.purity || '22K',
          quantity: item.qty || 1,
          unit: inv?.unit || 'PIECE',
          grossWeight: gWeight,
          netWeight: nWeight,
          fineWeight: fWeight,
          stoneWeight: sWeight,
          unitRate: goldRate,
          metalRate: goldRate,
          metalValue: goldVal,
          makingCharge: labourVal,
          makingChargeType: 'FIXED' as const,
          wastagePercent: 0,
          wastageWeight: 0,
          stoneCharge: 0,
          diamondValue: diamondVal,
          discountAmount: disc,
          taxRate: 3.0,
        }
      })

      const paymentItems: Array<{ paymentMode: 'CASH' | 'CARD' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE'; amount: number }> = []
      Object.entries(props.payments).forEach(([mode, amt]) => {
        if (amt > 0) {
          const validMode = ['CASH', 'CARD', 'UPI', 'BANK_TRANSFER', 'CHEQUE'].includes(mode)
            ? (mode as 'CASH' | 'CARD' | 'UPI' | 'BANK_TRANSFER' | 'CHEQUE')
            : 'CASH'
          paymentItems.push({ paymentMode: validMode, amount: amt })
        }
      })

      if (paymentItems.length === 0 && grandTotal > 0) {
        paymentItems.push({ paymentMode: 'CASH', amount: grandTotal })
      }

      const invoicePayload = {
        customerId: customer?.id || undefined,
        companyId: companyId || undefined,
        branchId: branchId || undefined,
        discountAmount: totalDiscount || 0,
        items,
        payments: paymentItems,
      }

      const created = await salesApi.createInvoice(invoicePayload)
      onSuccess(created)
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to process transaction. Please try again.'
      setError(msg)
      setIsProcessing(false)
    }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(3px)' }}>
      <div style={{ background: 'var(--color-card)', borderRadius: 12, width: 680, boxShadow: '0 24px 48px rgba(0,0,0,0.3)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 24px', borderBottom: '1px solid var(--color-border)', background: 'hsl(var(--muted))' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <FileText size={20} color="var(--color-foreground)" />
            <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--color-foreground)', margin: 0 }}>Confirm Sale</h2>
          </div>
          {!isProcessing && (
            <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}><X size={20} /></button>
          )}
        </div>

        {/* Content */}
        <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 24, opacity: isProcessing ? 0.6 : 1, pointerEvents: isProcessing ? 'none' : 'auto' }}>
          
          {/* Customer & Item Count */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'hsl(var(--muted))', padding: 16, borderRadius: 8, border: '1px dashed var(--color-border)' }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Customer</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--color-foreground)', marginTop: 4 }}>
                {customer ? formatCustomerName(customer) : 'Walk-in Customer'}
              </div>
              {customer && customer.mobile && (
                <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginTop: 2 }}>
                  {customer.mobile} {customer.city ? `• ${customer.city}` : ''}
                </div>
              )}
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Total Items</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'hsl(var(--primary))', marginTop: 4 }}>
                {cart.length} Unit(s)
              </div>
            </div>
          </div>

          {/* Breakdown Grids */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
            
            {/* Weight Summary */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h3 style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-foreground)', margin: 0, borderBottom: '1px solid var(--color-border)', paddingBottom: 6 }}>Weight Summary</h3>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--color-muted-foreground)' }}>
                <span>Gross Weight</span><span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{fmtWt(totalGross)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--color-muted-foreground)' }}>
                <span>Net Weight</span><span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{fmtWt(totalNet)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--color-muted-foreground)' }}>
                <span>Fine Weight</span><span style={{ fontWeight: 600, color: 'hsl(var(--primary))' }}>{fmtWt(totalFine)}</span>
              </div>
            </div>

            {/* Price Summary */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h3 style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-foreground)', margin: 0, borderBottom: '1px solid var(--color-border)', paddingBottom: 6 }}>Price Summary</h3>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--color-muted-foreground)' }}>
                <span>Gold Value</span><span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{fmt(totalGoldValue)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--color-muted-foreground)' }}>
                <span>Total Wastage</span><span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{fmt(totalWastageAmount)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--color-muted-foreground)' }}>
                <span>Making / Labour</span><span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{fmt(totalLabour)}</span>
              </div>
            </div>

          </div>

          <div style={{ height: 1, background: 'var(--color-border)' }} />

          {/* Final Totals */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16, background: 'hsl(var(--muted))', padding: 16, borderRadius: 8 }}>
            <div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>Discount</div>
              <div style={{ fontSize: 15, fontWeight: 600, color: 'hsl(0,65%,52%)' }}>- {fmt(totalDiscount)}</div>
            </div>
            <div>
              <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>GST (3%)</div>
              <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--color-foreground)' }}>{fmt(gst)}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'hsl(142,70%,65%)', textTransform: 'uppercase', marginBottom: 4 }}>Grand Total</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: 'hsl(142,70%,65%)' }}>{fmt(grandTotal)}</div>
            </div>
          </div>

          {/* Payment Status */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 8px' }}>
            <div style={{ display: 'flex', gap: 24 }}>
              <div>
                <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginRight: 8 }}>Paid:</span>
                <span style={{ fontSize: 15, fontWeight: 700, color: 'hsl(142,52%,30%)' }}>{fmt(totalPaid)}</span>
              </div>
              <div>
                <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)', marginRight: 8 }}>Balance:</span>
                <span style={{ fontSize: 15, fontWeight: 700, color: balanceDue > 0 ? 'hsl(0,65%,50%)' : 'var(--color-foreground)' }}>{fmt(balanceDue > 0 ? balanceDue : 0)}</span>
              </div>
            </div>
            {balanceDue > 0 && (
               <div style={{ fontSize: 12, fontWeight: 600, color: 'hsl(0,65%,45%)', display: 'flex', alignItems: 'center', gap: 6 }}>
                 <AlertCircle size={14} /> Unpaid balance will be recorded
               </div>
            )}
          </div>

        </div>

        {/* Footer Actions */}
        <div style={{ padding: '16px 24px', background: 'hsl(var(--muted))', borderTop: '1px solid var(--color-border)', display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
          {error && <div style={{ marginRight: 'auto', color: 'hsl(0,65%,45%)', fontSize: 13, display: 'flex', alignItems: 'center' }}>{error}</div>}
          
          <button 
            onClick={onClose} 
            disabled={isProcessing}
            className="btn btn-secondary" 
            style={{ padding: '10px 24px', opacity: isProcessing ? 0.5 : 1 }}
          >
            Go Back
          </button>
          
          <button 
            onClick={handleConfirm}
            disabled={isProcessing}
            className="btn btn-primary" 
            style={{ 
              padding: '10px 32px', display: 'flex', alignItems: 'center', gap: 8,
              background: 'hsl(142,50%,35%)', fontSize: 15, width: 220, justifyContent: 'center'
            }}
          >
            {isProcessing ? (
              <>
                <Loader2 size={18} className="spin" /> Processing...
              </>
            ) : (
              <>
                <CheckCircle2 size={18} /> Confirm Sale
              </>
            )}
          </button>
        </div>

      </div>

      <style>{`
        @keyframes spin { 100% { transform: rotate(360deg); } }
        .spin { animation: spin 1s linear infinite; }
      `}</style>
    </div>
  )
}
