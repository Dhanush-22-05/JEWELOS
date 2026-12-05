import React, { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { X, Save, Upload, Trash2 } from 'lucide-react'
import { CATEGORIES, METALS, PURITIES } from '@/api/productApi'
import { designApi, type Design } from '@/api/designApi'

const STYLES = [
  'Solitaire',
  'Temple / Antique',
  'Bridal Heritage',
  'Modern Minimalist',
  'Halo',
  'Vintage Filigree',
  'Floral',
  'Cocktail',
  'Geometric',
  'Daily Wear',
]

// ─── Zod Schema ───────────────────────────────────────────────────────────────
const designSchema = z.object({
  designNumber: z.string().trim().max(50).optional(),
  name: z.string().trim().min(1, 'Design Name is required').max(150),
  description: z.string().trim().max(1000).optional(),
  category: z.string().min(1, 'Category is required'),
  metal: z.string().min(1, 'Metal is required'),
  purity: z.string().min(1, 'Purity is required'),
  style: z.string().optional(),
  status: z.enum(['ACTIVE', 'DEVELOPMENT', 'ARCHIVED', 'INACTIVE']).default('ACTIVE'),
  expectedGrossWeight: z.coerce.number().min(0, 'Weight must be non-negative').default(0),
  expectedNetWeight: z.coerce.number().min(0, 'Weight must be non-negative').default(0),
  laborChargePerGram: z.coerce.number().min(0, 'Making charge must be non-negative').default(0),
  makingChargeType: z.enum(['PER_GRAM', 'FIXED', 'PERCENTAGE']).default('PER_GRAM'),
})

type DesignFormValues = z.infer<typeof designSchema>

interface Props {
  onClose: () => void
  onSuccess: (savedDesign: Design) => void
  initialData?: Design | null
}

// ─── Form Modal Component ─────────────────────────────────────────────────────
export function DesignForm({ onClose, onSuccess, initialData }: Props) {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([])
  const [previewUrls, setPreviewUrls] = useState<string[]>(initialData?.gallery || (initialData?.mainImage ? [initialData.mainImage] : []))
  const [uploadingImages, setUploadingImages] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<DesignFormValues>({
    resolver: zodResolver(designSchema),
    defaultValues: {
      designNumber: initialData?.designNumber || '',
      name: initialData?.name || '',
      description: initialData?.description || '',
      category: initialData?.category || '',
      metal: initialData?.metal || 'Gold',
      purity: initialData?.purity || '22K',
      style: initialData?.style || '',
      status: initialData?.status || 'ACTIVE',
      expectedGrossWeight: initialData?.expectedGrossWeight || 0,
      expectedNetWeight: initialData?.expectedNetWeight || 0,
      laborChargePerGram: initialData?.laborChargePerGram || 0,
      makingChargeType: initialData?.makingChargeType || 'PER_GRAM',
    },
  })

  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = 'auto' }
  }, [])

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    if (files.length === 0) return
    setSelectedFiles(prev => [...prev, ...files])
    const newUrls = files.map(f => URL.createObjectURL(f))
    setPreviewUrls(prev => [...prev, ...newUrls])
  }

  const removeImage = (index: number) => {
    setPreviewUrls(prev => prev.filter((_, i) => i !== index))
    setSelectedFiles(prev => prev.filter((_, i) => i !== index))
  }

  const onSubmit = async (data: DesignFormValues) => {
    try {
      setFormError(null)
      let finalGallery: string[] = previewUrls.filter(url => !url.startsWith('blob:'))
      let finalMainImage: string | undefined = finalGallery[0]

      // Upload any new blob images
      if (selectedFiles.length > 0) {
        setUploadingImages(true)
        const uploadRes = await designApi.uploadDesignImages(selectedFiles)
        finalGallery = [...finalGallery, ...uploadRes.urls]
        if (!finalMainImage && uploadRes.mainImage) {
          finalMainImage = uploadRes.mainImage
        }
      }

      if (initialData?.id) {
        const updated = await designApi.updateDesign(initialData.id, {
          ...data,
          mainImage: finalMainImage || finalGallery[0] || null,
          gallery: finalGallery,
        })
        onSuccess(updated)
      } else {
        const created = await designApi.createDesign({
          ...data,
          mainImage: finalMainImage || finalGallery[0] || null,
          gallery: finalGallery,
        })
        onSuccess(created)
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save design.'
      setFormError(msg)
    } finally {
      setUploadingImages(false)
    }
  }

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 500,
        background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(3px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
      onMouseDown={e => e.target === e.currentTarget && onClose()}
    >
      <div
        style={{
          background: 'var(--color-card)', borderRadius: 8, width: 700, maxWidth: '95vw',
          maxHeight: '90vh', display: 'flex', flexDirection: 'column',
          boxShadow: '0 20px 60px rgba(0,0,0,0.3)', border: '1px solid var(--color-border)',
        }}
      >
        {/* Header */}
        <div style={{
          padding: '16px 20px', borderBottom: '1px solid var(--color-border)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0,
        }}>
          <div>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
              {initialData ? 'Edit Jewellery Design' : 'Create New Jewellery Design'}
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
              {initialData ? 'Update design specifications, weights, and charges.' : 'Record a new design in the master design catalog.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit(onSubmit)} style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', flex: 1 }}>
          <div style={{ padding: '20px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 18 }}>
            
            {formError && (
              <div style={{ padding: '10px 14px', borderRadius: 6, background: 'hsla(0, 75%, 50%, 0.15)', border: '1px solid hsla(0, 75%, 50%, 0.3)', color: 'hsl(0, 75%, 65%)', fontSize: 12 }}>
                {formError}
              </div>
            )}

            {/* Image Upload */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-foreground)' }}>
                Design Images <span style={{ fontWeight: 400, color: 'var(--color-muted-foreground)' }}>(main view + additional angles)</span>
              </label>
              <div
                onClick={() => fileInputRef.current?.click()}
                style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                  border: '2px dashed var(--color-border)', borderRadius: 8, padding: '20px',
                  background: 'hsl(var(--muted))', gap: 6, cursor: 'pointer', transition: 'border-color 0.2s',
                }}
              >
                <Upload size={24} color="var(--color-muted-foreground)" />
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-foreground)' }}>Click to upload design images</div>
                  <div style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)' }}>PNG, JPG, or WEBP (Max 15MB each)</div>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  multiple
                  style={{ display: 'none' }}
                  onChange={handleFileChange}
                />
              </div>

              {/* Previews */}
              {previewUrls.length > 0 && (
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
                  {previewUrls.map((src, idx) => (
                    <div key={idx} style={{ position: 'relative', width: 70, height: 70, borderRadius: 6, overflow: 'hidden', border: '1px solid var(--color-border)', background: 'var(--color-card)' }}>
                      <img src={src} alt={`Preview ${idx + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      <div style={{ position: 'absolute', top: 2, left: 3, fontSize: 8.5, fontWeight: 700, color: 'white', background: 'rgba(0,0,0,0.65)', padding: '1px 4px', borderRadius: 3 }}>
                        {idx === 0 ? 'MAIN' : `#${idx + 1}`}
                      </div>
                      <button
                        type="button"
                        onClick={e => { e.stopPropagation(); removeImage(idx) }}
                        style={{ position: 'absolute', top: 2, right: 2, background: 'rgba(0,0,0,0.65)', border: 'none', borderRadius: '50%', width: 16, height: 16, cursor: 'pointer', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                      >
                        <Trash2 size={10} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Design Code & Name */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 14 }}>
              <FormGroup label="Design Code" error={errors.designNumber?.message}>
                <Input {...register('designNumber')} placeholder="e.g. DES-2026-0001 (auto if blank)" />
              </FormGroup>
              <FormGroup label="Design Name *" error={errors.name?.message}>
                <Input {...register('name')} placeholder="e.g. Royal Solitaire Diamond Ring" />
              </FormGroup>
            </div>

            {/* Category, Metal, Purity, Style */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 12 }}>
              <FormGroup label="Category *" error={errors.category?.message}>
                <Select {...register('category')}>
                  <option value="">Select Category...</option>
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </Select>
              </FormGroup>
              <FormGroup label="Metal *" error={errors.metal?.message}>
                <Select {...register('metal')}>
                  <option value="">Select Metal...</option>
                  {METALS.map(m => <option key={m} value={m}>{m}</option>)}
                </Select>
              </FormGroup>
              <FormGroup label="Purity *" error={errors.purity?.message}>
                <Select {...register('purity')}>
                  <option value="">Select Purity...</option>
                  {PURITIES.map(p => <option key={p} value={p}>{p}</option>)}
                </Select>
              </FormGroup>
              <FormGroup label="Style" error={errors.style?.message}>
                <Select {...register('style')}>
                  <option value="">Select Style...</option>
                  {STYLES.map(s => <option key={s} value={s}>{s}</option>)}
                </Select>
              </FormGroup>
            </div>

            {/* Weights & Making Charges */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.2fr 1fr', gap: 12 }}>
              <FormGroup label="Exp. Gross Wt (g)" error={errors.expectedGrossWeight?.message}>
                <Input type="number" step="0.001" {...register('expectedGrossWeight')} placeholder="0.000" />
              </FormGroup>
              <FormGroup label="Exp. Net Wt (g)" error={errors.expectedNetWeight?.message}>
                <Input type="number" step="0.001" {...register('expectedNetWeight')} placeholder="0.000" />
              </FormGroup>
              <FormGroup label="Making Charge (₹)" error={errors.laborChargePerGram?.message}>
                <Input type="number" step="0.01" {...register('laborChargePerGram')} placeholder="0.00" />
              </FormGroup>
              <FormGroup label="Charge Type" error={errors.makingChargeType?.message}>
                <Select {...register('makingChargeType')}>
                  <option value="PER_GRAM">Per Gram</option>
                  <option value="FIXED">Fixed (Per Pc)</option>
                  <option value="PERCENTAGE">Percentage (%)</option>
                </Select>
              </FormGroup>
            </div>

            {/* Status & Description */}
            <div style={{ display: 'grid', gridTemplateColumns: '180px 1fr', gap: 14 }}>
              <FormGroup label="Status *" error={errors.status?.message}>
                <Select {...register('status')}>
                  <option value="ACTIVE">Active (In Catalog)</option>
                  <option value="DEVELOPMENT">In Development / R&D</option>
                  <option value="ARCHIVED">Archived</option>
                  <option value="INACTIVE">Inactive</option>
                </Select>
              </FormGroup>
              <FormGroup label="Description / Notes" error={errors.description?.message}>
                <Input {...register('description')} placeholder="Design notes, motif inspirations, craftsmanship details..." />
              </FormGroup>
            </div>

          </div>

          {/* Footer Actions */}
          <div style={{
            padding: '14px 20px', borderTop: '1px solid var(--color-border)',
            display: 'flex', justifyContent: 'flex-end', gap: 10, background: 'var(--color-card)', flexShrink: 0,
            borderRadius: '0 0 8px 8px',
          }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                height: 34, padding: '0 16px', borderRadius: 4, border: '1px solid var(--color-border)', background: 'var(--color-card)',
                fontSize: 12.5, fontWeight: 500, cursor: 'pointer', color: 'var(--color-foreground)',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || uploadingImages}
              style={{
                height: 34, padding: '0 20px', borderRadius: 4, border: 'none',
                background: 'hsl(var(--primary))',
                color: 'white', fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: 6,
                opacity: isSubmitting || uploadingImages ? 0.7 : 1,
              }}
            >
              <Save size={14} />
              {isSubmitting || uploadingImages ? 'Saving Design...' : initialData ? 'Update Design' : 'Save Design'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function FormGroup({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <label style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-foreground)' }}>
        {label}
      </label>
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
      width: '100%', boxSizing: 'border-box',
      padding: '8px 10px', fontSize: 13,
      border: '1px solid var(--color-border)', borderRadius: 4,
      outline: 'none', fontFamily: 'inherit', color: 'var(--color-foreground)',
      background: 'var(--color-card)',
      ...props.style,
    }}
    onFocus={e => {
      e.target.style.borderColor = 'hsl(var(--primary))'
      if (props.onFocus) props.onFocus(e)
    }}
    onBlur={e => {
      e.target.style.borderColor = 'var(--color-border)'
      if (props.onBlur) props.onBlur(e)
    }}
  />
))
Input.displayName = 'Input'

const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>((props, ref) => (
  <select
    ref={ref}
    {...props}
    style={{
      width: '100%', boxSizing: 'border-box',
      padding: '8px 10px', fontSize: 13,
      border: '1px solid var(--color-border)', borderRadius: 4,
      outline: 'none', fontFamily: 'inherit', color: 'var(--color-foreground)',
      background: 'var(--color-card)',
      ...props.style,
    }}
    onFocus={e => {
      e.target.style.borderColor = 'hsl(var(--primary))'
      if (props.onFocus) props.onFocus(e)
    }}
    onBlur={e => {
      e.target.style.borderColor = 'var(--color-border)'
      if (props.onBlur) props.onBlur(e)
    }}
  >
    {props.children}
  </select>
))
Select.displayName = 'Select'
