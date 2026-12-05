import React, { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { X, Save, Tag } from 'lucide-react'
import { CATEGORIES, METALS, PURITIES } from '@/api/productApi'
import { BRANCHES } from '@/api/tagApi'

// ─── Zod Schema ───────────────────────────────────────────────────────────────
const tagSchema = z.object({
  sku:        z.string().min(1, 'SKU is required'),
  category:   z.string().min(1, 'Category is required'),
  metal:      z.string().min(1, 'Metal is required'),
  purity:     z.string().min(1, 'Purity is required'),
  branch:     z.string().min(1, 'Branch is required'),
  grossWeight: z.coerce.number().positive('Must be > 0'),
  huid:       z.string().or(z.literal('')),
  quantity:   z.coerce.number().int().min(1, 'At least 1 tag').max(100),
})

type TagFormValues = z.infer<typeof tagSchema>

interface Props {
  onClose: () => void
  onSuccess: (data: TagFormValues) => void
}

export function GenerateTagsForm({ onClose, onSuccess }: Props) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<TagFormValues>({
    resolver: zodResolver(tagSchema),
    defaultValues: {
      sku: '',
      category: '',
      metal: '',
      purity: '',
      branch: '',
      grossWeight: 0,
      huid: '',
      quantity: 1,
    }
  })

  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = 'auto' }
  }, [])

  const onSubmit = async (data: TagFormValues) => {
    await new Promise(r => setTimeout(r, 600))
    onSuccess(data)
  }

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 500,
        background: 'rgba(0,0,0,0.3)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
      onMouseDown={e => e.target === e.currentTarget && onClose()}
    >
      <div style={{
        background: 'var(--color-card)', borderRadius: 8, width: 640, maxWidth: '95vw',
        maxHeight: '90vh', display: 'flex', flexDirection: 'column',
        boxShadow: '0 12px 48px rgba(0,0,0,0.15)',
      }}>
        {/* Header */}
        <div style={{
          padding: '16px 20px', borderBottom: '1px solid var(--color-border)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0,
        }}>
          <div>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Tag size={16} style={{ color: "hsl(var(--primary))" }} /> Generate Tags
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>Create physical inventory tags for items.</p>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}>
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit(onSubmit)} style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', flex: 1 }}>
          <div style={{ padding: '20px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 20 }}>

            {/* Quantity Banner */}
            <div style={{ background: 'color-mix(in srgb, hsl(var(--primary)) 12%, var(--color-card))', border: '1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)', borderRadius: 6, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 16 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'hsl(var(--primary))' }}>Number of Tags to Generate</div>
                <div style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>Each tag gets a unique sequential Tag Number</div>
              </div>
              <input
                type="number"
                min={1}
                max={100}
                {...register('quantity')}
                style={{
                  width: 80, padding: '6px 10px', fontSize: 20, fontWeight: 700, textAlign: 'center',
                  border: '2px solid hsl(var(--primary))', borderRadius: 6, outline: 'none',
                  color: 'hsl(var(--primary))', background: 'var(--color-card)', fontFamily: 'inherit',
                }}
              />
            </div>
            {errors.quantity && <span style={{ fontSize: 11, color: 'hsl(0,65%,52%)', marginTop: -12 }}>{errors.quantity.message}</span>}

            <FormGroup label="SKU *" error={errors.sku?.message}>
              <Input {...register('sku')} placeholder="e.g. SKU-4421" />
            </FormGroup>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
              <FormGroup label="Category *" error={errors.category?.message}>
                <Select {...register('category')}>
                  <option value="">Select...</option>
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </Select>
              </FormGroup>
              <FormGroup label="Metal *" error={errors.metal?.message}>
                <Select {...register('metal')}>
                  <option value="">Select...</option>
                  {METALS.map(m => <option key={m} value={m}>{m}</option>)}
                </Select>
              </FormGroup>
              <FormGroup label="Purity *" error={errors.purity?.message}>
                <Select {...register('purity')}>
                  <option value="">Select...</option>
                  {PURITIES.map(p => <option key={p} value={p}>{p}</option>)}
                </Select>
              </FormGroup>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              <FormGroup label="Gross Weight (g) *" error={errors.grossWeight?.message}>
                <Input type="number" step="0.001" min="0" {...register('grossWeight')} placeholder="e.g. 4.500" />
              </FormGroup>
              <FormGroup label="Branch *" error={errors.branch?.message}>
                <Select {...register('branch')}>
                  <option value="">Select...</option>
                  {BRANCHES.map(b => <option key={b} value={b}>{b}</option>)}
                </Select>
              </FormGroup>
            </div>

            <FormGroup label="HUID (optional — assign after BIS hallmarking)" error={errors.huid?.message}>
              <Input {...register('huid')} placeholder="e.g. HD89A1 — leave blank if not yet hallmarked" />
            </FormGroup>

          </div>

          {/* Footer */}
          <div style={{
            padding: '16px 20px', borderTop: '1px solid var(--color-border)',
            display: 'flex', justifyContent: 'flex-end', gap: 10,
            background: 'var(--color-card)', flexShrink: 0, borderRadius: '0 0 8px 8px',
          }}>
            <button type="button" onClick={onClose} style={{
              height: 34, padding: '0 16px', borderRadius: 4, border: '1px solid var(--color-border)',
              background: 'var(--color-card)', fontSize: 12.5, fontWeight: 500, cursor: 'pointer', color: 'var(--color-foreground)'
            }}>
              Cancel
            </button>
            <button type="submit" disabled={isSubmitting} style={{
              height: 34, padding: '0 20px', borderRadius: 4, border: 'none',
              background: 'hsl(var(--primary))',
              color: 'white', fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 6,
              opacity: isSubmitting ? 0.7 : 1,
            }}>
              {isSubmitting ? 'Generating...' : <><Save size={14} /> Generate Tags</>}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ─── Reusable Form Components ─────────────────────────────────────────────────
function FormGroup({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <label style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-foreground)' }}>{label}</label>
      {children}
      {error && <span style={{ fontSize: 11, color: 'hsl(0,65%,52%)', fontWeight: 500 }}>{error}</span>}
    </div>
  )
}

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>((props, ref) => (
  <input
    ref={ref}
    {...props}
    style={{
      width: '100%', boxSizing: 'border-box', padding: '8px 10px', fontSize: 13,
      border: '1px solid var(--color-border)', borderRadius: 4,
      outline: 'none', fontFamily: 'inherit', color: 'var(--color-foreground)', ...props.style,
    }}
    onFocus={e => { e.target.style.borderColor = 'hsl(var(--primary))'; props.onFocus?.(e) }}
    onBlur={e => { e.target.style.borderColor = 'var(--color-border)'; props.onBlur?.(e) }}
  />
))
Input.displayName = 'Input'

const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>((props, ref) => (
  <select
    ref={ref}
    {...props}
    style={{
      width: '100%', boxSizing: 'border-box', padding: '8px 10px', fontSize: 13,
      border: '1px solid var(--color-border)', borderRadius: 4,
      outline: 'none', fontFamily: 'inherit', color: 'var(--color-foreground)',
      background: 'var(--color-card)', ...props.style,
    }}
    onFocus={e => { e.target.style.borderColor = 'hsl(var(--primary))'; props.onFocus?.(e) }}
    onBlur={e => { e.target.style.borderColor = 'var(--color-border)'; props.onBlur?.(e) }}
  >
    {props.children}
  </select>
))
Select.displayName = 'Select'
