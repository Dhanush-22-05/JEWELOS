import React, { useState, useMemo } from 'react'
import { X, Plus, Trash2, AlertTriangle, Save, Scissors } from 'lucide-react'
import { type TagItem } from '@/api/tagApi'

interface TagSplitModalProps {
  tag: TagItem
  onClose: () => void
  onSuccess: () => void
}

interface ChildTag {
  id: string
  grossWeight: string
  netWeight: string
}

export function TagSplitModal({ tag, onClose, onSuccess }: TagSplitModalProps) {
  const [children, setChildren] = useState<ChildTag[]>([{ id: '1', grossWeight: '', netWeight: '' }])
  const [reason, setReason] = useState('')

  // Original Weights
  const origGross = tag.weights?.grossWeight ?? tag.grossWeight
  const origNet = tag.weights?.netWeight ?? tag.netWeight

  // Calculate Totals
  const totalChildGross = children.reduce((sum, c) => sum + (parseFloat(c.grossWeight) || 0), 0)
  const totalChildNet = children.reduce((sum, c) => sum + (parseFloat(c.netWeight) || 0), 0)
  
  const remainingGross = origGross - totalChildGross
  const remainingNet = origNet - totalChildNet

  const isGrossValid = remainingGross >= 0 && remainingGross < 0.005 // Allow tiny rounding
  const isNetValid = remainingNet >= 0 && remainingNet < 0.005
  const isReasonValid = reason.trim().length > 5
  const canSubmit = isGrossValid && isNetValid && isReasonValid

  const fmt = (n: number) => n.toFixed(3) + ' g'

  const handleAddChild = () => {
    setChildren([...children, { id: Math.random().toString(), grossWeight: '', netWeight: '' }])
  }

  const handleRemoveChild = (id: string) => {
    setChildren(children.filter(c => c.id !== id))
  }

  const handleUpdateChild = (id: string, field: 'grossWeight' | 'netWeight', value: string) => {
    // allow only numbers and decimal
    if (value && !/^\d*\.?\d*$/.test(value)) return
    setChildren(children.map(c => c.id === id ? { ...c, [field]: value } : c))
  }

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 600,
      background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(2px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}
      onMouseDown={e => e.target === e.currentTarget && onClose()}
    >
      <div style={{
        background: 'var(--color-card)', borderRadius: 8, width: 700, maxWidth: '95vw',
        maxHeight: '90vh', display: 'flex', flexDirection: 'column',
        boxShadow: '0 24px 64px rgba(0,0,0,0.2)',
      }}>
        {/* Header */}
        <div style={{
          padding: '16px 20px', borderBottom: '1px solid var(--color-border)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ background: 'color-mix(in srgb, hsl(var(--primary)) 14%, transparent)', color: 'hsl(var(--primary))', padding: 6, borderRadius: 6 }}>
              <Scissors size={18} />
            </div>
            <div>
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                Split Tag: {tag.tagNumber}
              </h2>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>Break down an existing tag into multiple child tags.</p>
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}>
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', flex: 1 }}>
          <div style={{ padding: '20px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 24 }}>
            
            {/* Original Tag Overview */}
            <div style={{ background: 'color-mix(in srgb, hsl(var(--muted)) 45%, var(--color-card))', border: '1px solid var(--color-border)', borderRadius: 6, padding: 16 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 12 }}>Original Tag Details</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16 }}>
                <InfoItem label="SKU" value={tag.sku} />
                <InfoItem label="Gross Weight" value={fmt(origGross)} />
                <InfoItem label="Net Weight" value={fmt(origNet)} />
                <InfoItem label="Fine Weight" value={fmt(tag.weights?.fineWeight ?? tag.fineWeight)} />
              </div>
            </div>

            {/* Child Tags Entry */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Child Tags</div>
                <button onClick={handleAddChild} style={{ background: 'none', border: '1px dashed var(--color-border)', borderRadius: 4, padding: '4px 10px', fontSize: 11, fontWeight: 600, color: 'hsl(var(--primary))', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Plus size={12} /> Add Row
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {/* Table Header */}
                <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr 1fr 40px', gap: 12, padding: '0 12px' }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Child</div>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Gross Wt (g)</div>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-muted-foreground)' }}>Net Wt (g)</div>
                  <div />
                </div>
                
                {/* Rows */}
                {children.map((c, idx) => (
                  <div key={c.id} style={{ display: 'grid', gridTemplateColumns: '80px 1fr 1fr 40px', gap: 12, alignItems: 'center', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, padding: '8px 12px' }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)' }}>Child {idx + 1}</div>
                    <input
                      type="text" placeholder="0.000"
                      value={c.grossWeight} onChange={e => handleUpdateChild(c.id, 'grossWeight', e.target.value)}
                      style={{ width: '100%', boxSizing: 'border-box', padding: '6px 10px', fontSize: 13, border: '1px solid var(--color-border)', borderRadius: 4, outline: 'none', background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                      onFocus={e => e.target.style.borderColor = 'hsl(var(--primary))'}
                      onBlur={e => e.target.style.borderColor = 'var(--color-border)'}
                    />
                    <input
                      type="text" placeholder="0.000"
                      value={c.netWeight} onChange={e => handleUpdateChild(c.id, 'netWeight', e.target.value)}
                      style={{ width: '100%', boxSizing: 'border-box', padding: '6px 10px', fontSize: 13, border: '1px solid var(--color-border)', borderRadius: 4, outline: 'none', background: 'var(--color-card)', color: 'var(--color-foreground)' }}
                      onFocus={e => e.target.style.borderColor = 'hsl(var(--primary))'}
                      onBlur={e => e.target.style.borderColor = 'var(--color-border)'}
                    />
                    <button 
                      disabled={children.length === 1}
                      onClick={() => handleRemoveChild(c.id)}
                      style={{ background: 'none', border: 'none', cursor: children.length === 1 ? 'not-allowed' : 'pointer', color: children.length === 1 ? 'hsl(220,9%,80%)' : 'hsl(0,65%,60%)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Validation Panel */}
            <div style={{ background: (isGrossValid && isNetValid) ? 'color-mix(in srgb, hsl(142, 60%, 45%) 14%, var(--color-card))' : 'color-mix(in srgb, hsl(var(--destructive)) 14%, var(--color-card))', border: (isGrossValid && isNetValid) ? '1px solid color-mix(in srgb, hsl(142, 60%, 45%) 30%, transparent)' : '1px solid color-mix(in srgb, hsl(var(--destructive)) 30%, transparent)', borderRadius: 6, padding: 16 }}>
               <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>Total Child Gross</div>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                      <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--color-foreground)' }}>{fmt(totalChildGross)}</span>
                      <span style={{ fontSize: 12, fontWeight: 600, color: isGrossValid ? 'hsl(142, 65%, 45%)' : 'hsl(var(--destructive))' }}>
                        Rem: {fmt(remainingGross)}
                      </span>
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginBottom: 4 }}>Total Child Net</div>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                      <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--color-foreground)' }}>{fmt(totalChildNet)}</span>
                      <span style={{ fontSize: 12, fontWeight: 600, color: isNetValid ? 'hsl(142, 65%, 45%)' : 'hsl(var(--destructive))' }}>
                        Rem: {fmt(remainingNet)}
                      </span>
                    </div>
                  </div>
               </div>
               {(!isGrossValid || !isNetValid) && (
                 <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'hsl(var(--destructive))', fontSize: 11.5, fontWeight: 500, marginTop: 12 }}>
                   <AlertTriangle size={12} />
                   Child weights must exactly match the original tag weights to proceed.
                 </div>
               )}
            </div>

            {/* Reason & Approval */}
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>Reason for Split *</div>
              <textarea
                placeholder="e.g. Broken set, separating components..."
                value={reason}
                onChange={e => setReason(e.target.value)}
                rows={2}
                style={{
                  width: '100%', boxSizing: 'border-box',
                  padding: '8px 10px', fontSize: 13,
                  border: '1px solid var(--color-border)', borderRadius: 4,
                  outline: 'none', fontFamily: 'inherit', resize: 'vertical',
                  background: 'var(--color-card)', color: 'var(--color-foreground)',
                }}
                onFocus={e => (e.target.style.borderColor = 'hsl(var(--primary))')}
                onBlur={e => (e.target.style.borderColor = 'var(--color-border)')}
              />
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--color-muted-foreground)', marginTop: 8 }}>
                 <AlertTriangle size={12} color="hsl(var(--primary))" />
                 This action requires Manager Approval if tolerance is exceeded (configured in Settings).
              </div>
            </div>

          </div>

          {/* Footer Actions */}
          <div style={{
            padding: '16px 20px', borderTop: '1px solid var(--color-border)',
            display: 'flex', justifyContent: 'flex-end', gap: 10, background: 'var(--color-card)', flexShrink: 0,
            borderRadius: '0 0 8px 8px',
          }}>
            <button type="button" onClick={onClose} style={{
              height: 34, padding: '0 16px', borderRadius: 4, border: '1px solid var(--color-border)', background: 'var(--color-card)',
              fontSize: 12.5, fontWeight: 500, cursor: 'pointer', color: 'var(--color-foreground)'
            }}>
              Cancel
            </button>
            <button 
              type="button" 
              disabled={!canSubmit} 
              onClick={() => {
                console.log('Splitting tag', tag.tagNumber, children, reason)
                onSuccess()
              }}
              style={{
                height: 34, padding: '0 20px', borderRadius: 4, border: 'none',
                background: canSubmit ? 'hsl(var(--destructive))' : 'hsl(var(--muted))',
                color: canSubmit ? 'white' : 'var(--color-muted-foreground)',
                fontSize: 12.5, fontWeight: 600, cursor: canSubmit ? 'pointer' : 'not-allowed',
                display: 'flex', alignItems: 'center', gap: 6,
                transition: 'background 0.2s',
              }}
            >
              <Scissors size={14} /> Confirm Split
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function InfoItem({ label, value }: { label: string, value: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{label}</div>
      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)' }}>{value}</div>
    </div>
  )
}

