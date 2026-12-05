import { X, Printer, Download, MessageSquare, Mail, Building2 } from 'lucide-react'
import { formatCustomerName, type Customer } from '@/api/customerApi'
import type { TagItem } from '@/api/tagApi'

export interface TransactionData {
  invoiceNo: string
  date: Date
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
}

interface InvoiceModalProps {
  transaction: TransactionData
  onClose: () => void
}

export function InvoiceModal({ transaction, onClose }: InvoiceModalProps) {
  const { invoiceNo, date, customer, cart, payments, subtotal, totalDiscount, taxable, gst, grandTotal, totalPaid, balanceDue } = transaction

  const fmtWt = (n: number) => n.toFixed(3) + 'g'
  const fmt = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

  const handlePrint = () => {
    window.print()
  }

  return (
    <div className="invoice-modal-overlay" style={{ position: 'fixed', inset: 0, zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(3px)', padding: 40 }}>
      
      {/* Modal Container */}
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', width: 850, maxWidth: '100%' }}>
        
        {/* Actions Bar */}
        <div className="no-print" style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginBottom: 16 }}>
          <button className="btn btn-secondary" style={{ background: 'var(--color-card)' }} onClick={() => alert('PDF generation triggered')}><Download size={16} /> Download PDF</button>
          <button className="btn btn-secondary" style={{ background: 'var(--color-card)', color: '#25D366', borderColor: '#25D366' }} onClick={() => alert('WhatsApp sent')}><MessageSquare size={16} /> WhatsApp</button>
          <button className="btn btn-secondary" style={{ background: 'var(--color-card)', color: 'var(--color-foreground)' }} onClick={() => alert('Email sent')}><Mail size={16} /> Email</button>
          <button className="btn btn-primary" onClick={handlePrint} ><Printer size={16} /> Print Invoice</button>
          <button className="btn btn-secondary" onClick={onClose} style={{ background: 'var(--color-card)', padding: '0 10px', marginLeft: 16 }}><X size={20} /></button>
        </div>

        {/* Paper Invoice */}
        <div className="print-area" style={{ flex: 1, background: 'var(--color-card)', borderRadius: 8, boxShadow: '0 24px 48px rgba(0,0,0,0.2)', padding: 40, overflowY: 'auto' }}>
          
          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid hsl(var(--primary))', paddingBottom: 24, marginBottom: 24 }}>
            <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
              <div style={{ width: 60, height: 60, background: 'color-mix(in srgb, hsl(var(--primary)) 16%, transparent)', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'hsl(var(--primary))' }}>
                <Building2 size={32} />
              </div>
              <div>
                <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: 'var(--color-foreground)', letterSpacing: '-0.02em' }}>JEWELOS DEMO</h1>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--color-muted-foreground)', lineHeight: 1.5 }}>
                  Main Showroom, Bandra West<br />
                  Mumbai, Maharashtra 400050<br />
                  GSTIN: 27ABCDE1234F1Z5
                </p>
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 32, fontWeight: 800, color: 'var(--color-muted-foreground)', opacity: 0.35, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Tax Invoice</div>
              <table style={{ marginTop: 16, marginLeft: 'auto', fontSize: 13 }}>
                <tbody>
                  <tr><td style={{ color: 'var(--color-muted-foreground)', paddingRight: 16, textAlign: 'right' }}>Invoice No:</td><td style={{ fontWeight: 700, color: 'var(--color-foreground)' }}>{invoiceNo}</td></tr>
                  <tr><td style={{ color: 'var(--color-muted-foreground)', paddingRight: 16, textAlign: 'right' }}>Date:</td><td style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</td></tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Customer Info */}
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 32 }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>Billed To</div>
              <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-foreground)' }}>{customer ? formatCustomerName(customer) : 'Walk-in Customer'}</div>
              {customer && (
                <div style={{ fontSize: 13, color: 'var(--color-muted-foreground)', marginTop: 4, lineHeight: 1.5 }}>
                  {customer.mobile && <div>Phone: {customer.mobile}</div>}
                  {(customer.city || customer.state) && <div>{customer.city}, {customer.state}</div>}
                </div>
              )}
            </div>
          </div>

          {/* Items Table */}
          <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 32 }}>
            <thead>
              <tr style={{ background: 'hsl(var(--muted))' }}>
                <th style={{ padding: '12px 16px', textAlign: 'left', fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', borderBottom: '1px solid var(--color-border)' }}>Product Description</th>
                <th style={{ padding: '12px 16px', textAlign: 'right', fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', borderBottom: '1px solid var(--color-border)' }}>Gross Wt</th>
                <th style={{ padding: '12px 16px', textAlign: 'right', fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', borderBottom: '1px solid var(--color-border)' }}>Net Wt</th>
                <th style={{ padding: '12px 16px', textAlign: 'right', fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', borderBottom: '1px solid var(--color-border)' }}>Rate / g</th>
                <th style={{ padding: '12px 16px', textAlign: 'right', fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', borderBottom: '1px solid var(--color-border)' }}>Labour</th>
                <th style={{ padding: '12px 16px', textAlign: 'right', fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', borderBottom: '1px solid var(--color-border)' }}>Discount</th>
                <th style={{ padding: '12px 16px', textAlign: 'right', fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', borderBottom: '1px solid var(--color-border)' }}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {cart.map((item, i) => (
                <tr key={i} style={{ borderBottom: '1px solid var(--color-border)' }}>
                  <td style={{ padding: '16px', fontSize: 13 }}>
                    <div style={{ fontWeight: 700, color: 'var(--color-foreground)' }}>{item.category} ({item.metal} {item.purity})</div>
                    <div style={{ color: 'var(--color-muted-foreground)', fontSize: 11, marginTop: 4 }}>Tag: {item.tagNumber} • HSN: 711319</div>
                  </td>
                  <td style={{ padding: '16px', textAlign: 'right', fontSize: 13, color: 'var(--color-foreground)' }}>{fmtWt(item.weights?.grossWeight || item.grossWeight)}</td>
                  <td style={{ padding: '16px', textAlign: 'right', fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)' }}>{fmtWt(item.weights?.netWeight || item.netWeight)}</td>
                  <td style={{ padding: '16px', textAlign: 'right', fontSize: 13, color: 'var(--color-foreground)' }}>₹{fmt((item.pricing?.goldValue || 0) / (item.weights?.netWeight || item.netWeight || 1))}</td>
                  <td style={{ padding: '16px', textAlign: 'right', fontSize: 13, color: 'var(--color-foreground)' }}>₹{fmt(item.pricing?.labourCharge || 0)}</td>
                  <td style={{ padding: '16px', textAlign: 'right', fontSize: 13, color: 'hsl(0,65%,50%)' }}>- ₹{fmt(item.discountAmount)}</td>
                  <td style={{ padding: '16px', textAlign: 'right', fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)' }}>₹{fmt((item.pricing?.sellingPrice || item.price) - item.discountAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Totals Section */}
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            
            <div style={{ width: 300 }}>
               {/* Payment Info */}
               <div style={{ border: '1px solid var(--color-border)', borderRadius: 6, overflow: 'hidden' }}>
                  <div style={{ background: 'hsl(var(--muted))', padding: '8px 12px', fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', borderBottom: '1px solid var(--color-border)' }}>Payment Details</div>
                  <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {Object.entries(payments).map(([method, amount]) => amount > 0 && (
                      <div key={method} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--color-foreground)' }}>
                        <span>{method}</span>
                        <span style={{ fontWeight: 600 }}>₹{fmt(amount)}</span>
                      </div>
                    ))}
                    <div style={{ height: 1, background: 'var(--color-border)' }} />
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                      <span style={{ color: 'var(--color-muted-foreground)' }}>Total Paid</span>
                      <span style={{ fontWeight: 700, color: 'hsl(142,70%,45%)' }}>₹{fmt(totalPaid)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                      <span style={{ color: 'var(--color-muted-foreground)' }}>Balance Due</span>
                      <span style={{ fontWeight: 700, color: balanceDue > 0 ? 'hsl(0,65%,50%)' : 'var(--color-foreground)' }}>₹{fmt(balanceDue > 0 ? balanceDue : 0)}</span>
                    </div>
                  </div>
                </div>
            </div>

            <div style={{ width: 350 }}>
              <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
                <tbody>
                  <tr><td style={{ padding: '8px 0', color: 'var(--color-muted-foreground)' }}>Subtotal</td><td style={{ padding: '8px 0', textAlign: 'right', fontWeight: 600, color: 'var(--color-foreground)' }}>₹{fmt(subtotal)}</td></tr>
                  <tr><td style={{ padding: '8px 0', color: 'var(--color-muted-foreground)' }}>Total Discount</td><td style={{ padding: '8px 0', textAlign: 'right', fontWeight: 600, color: 'hsl(0,65%,52%)' }}>- ₹{fmt(totalDiscount)}</td></tr>
                  <tr><td style={{ padding: '8px 0', color: 'var(--color-muted-foreground)' }}>Taxable Value</td><td style={{ padding: '8px 0', textAlign: 'right', fontWeight: 600, color: 'var(--color-foreground)' }}>₹{fmt(taxable)}</td></tr>
                  <tr><td style={{ padding: '8px 0', color: 'var(--color-muted-foreground)' }}>CGST (1.5%)</td><td style={{ padding: '8px 0', textAlign: 'right', color: 'var(--color-foreground)' }}>₹{fmt(gst / 2)}</td></tr>
                  <tr><td style={{ padding: '8px 0', color: 'var(--color-muted-foreground)', borderBottom: '1px solid var(--color-border)' }}>SGST (1.5%)</td><td style={{ padding: '8px 0', textAlign: 'right', color: 'var(--color-foreground)', borderBottom: '1px solid var(--color-border)' }}>₹{fmt(gst / 2)}</td></tr>
                  <tr>
                    <td style={{ padding: '16px 0 0', fontSize: 16, fontWeight: 800, color: 'var(--color-foreground)' }}>Grand Total</td>
                    <td style={{ padding: '16px 0 0', textAlign: 'right', fontSize: 20, fontWeight: 800, color: 'hsl(var(--primary))' }}>₹{fmt(grandTotal)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

          </div>

          <div style={{ marginTop: 60, textAlign: 'center', fontSize: 12, color: 'var(--color-muted-foreground)', borderTop: '1px dashed var(--color-border)', paddingTop: 20 }}>
            Thank you for shopping with JewelOS. This is a computer generated invoice and does not require a physical signature.
          </div>

        </div>
      </div>

      <style>{`
        @media print {
          body * { visibility: hidden; }
          .print-area, .print-area * { visibility: visible; }
          .print-area { position: absolute; left: 0; top: 0; width: 100%; box-shadow: none !important; padding: 20px !important; }
          .no-print { display: none !important; }
          .invoice-modal-overlay { position: static; background: none; padding: 0; }
        }
      `}</style>
    </div>
  )
}
