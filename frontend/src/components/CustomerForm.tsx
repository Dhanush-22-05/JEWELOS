import React, { useEffect, useState, useRef } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { X, Save, Check, RefreshCw, MapPin } from 'lucide-react'
import {
  findLocationByCity,
  findLocationByPincode,
  fetchOnlinePincodeDetails,
  getCitySuggestions,
  INDIAN_STATES,
  normalizeIndianState,
  type PostalLocation,
} from '@/utils/postalLookup'

// ─── Zod Schema ───────────────────────────────────────────────────────────────
const customerSchema = z.object({
  firstName:     z.string().trim().min(1, 'First Name is required'),
  lastName:      z.string().trim().optional().or(z.literal('')),
  mobile:        z.string().trim().regex(/^[0-9]{10}$/, 'Must be 10 digits'),
  email:         z.string().trim().email('Invalid email').or(z.literal('')),
  panNo:         z.string().trim().regex(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/, 'Invalid PAN').or(z.literal('')),
  city:          z.string().trim().optional().or(z.literal('')),
  state:         z.string().trim().optional().or(z.literal('')),
  pincode:       z.string().trim().regex(/^[0-9]{6}$/, 'Must be 6 digits').optional().or(z.literal('')),
})

type CustomerFormValues = z.infer<typeof customerSchema>

interface Props {
  isOpen?: boolean
  onClose: () => void
  onSuccess: (data: CustomerFormValues) => void | Promise<void>
  initialData?: Partial<CustomerFormValues> & { dob?: string; anniversary?: string }
  zIndex?: number
}

// ─── Form Modal Component ─────────────────────────────────────────────────────
export function CustomerForm({ isOpen = true, onClose, onSuccess, initialData, zIndex = 1200 }: Props) {
  const { register, handleSubmit, setValue, watch, formState: { errors, isSubmitting } } = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      firstName:   initialData?.firstName || '',
      lastName:    initialData?.lastName || '',
      mobile:      initialData?.mobile || '',
      email:       initialData?.email || '',
      panNo:       initialData?.panNo || '',
      city:        initialData?.city || '',
      state:       normalizeIndianState(initialData?.state) || initialData?.state || '',
      pincode:     initialData?.pincode || '',
    }
  })

  const [citySuggestions, setCitySuggestions] = useState<PostalLocation[]>([])
  const [showCitySuggestions, setShowCitySuggestions] = useState(false)
  const [autoFilledInfo, setAutoFilledInfo] = useState<string | null>(null)
  const [isPostalLoading, setIsPostalLoading] = useState(false)
  const cityContainerRef = useRef<HTMLDivElement>(null)

  // Handle outside click to close city suggestions
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (cityContainerRef.current && !cityContainerRef.current.contains(e.target as Node)) {
        setShowCitySuggestions(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Prevent scroll behind modal and handle Escape key
  useEffect(() => {
    if (!isOpen) return
    document.body.style.overflow = 'hidden'
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = 'auto'
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  const handleCityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value
    setValue('city', val, { shouldValidate: true })

    const suggestions = getCitySuggestions(val)
    setCitySuggestions(suggestions)
    setShowCitySuggestions(suggestions.length > 0)

    const match = findLocationByCity(val)
    if (match) {
      const canonState = normalizeIndianState(match.state) || match.state
      setValue('state', canonState, { shouldValidate: true })
      const currentPin = watch('pincode')
      if (!currentPin || currentPin.length !== 6) {
        setValue('pincode', match.pincode, { shouldValidate: true })
      }
      setAutoFilledInfo(`Auto-filled: ${canonState} (PIN: ${match.pincode})`)
    }
  }

  const handleSelectCitySuggestion = (loc: PostalLocation) => {
    const canonState = normalizeIndianState(loc.state) || loc.state
    setValue('city', loc.city, { shouldValidate: true })
    setValue('state', canonState, { shouldValidate: true })
    setValue('pincode', loc.pincode, { shouldValidate: true })
    setShowCitySuggestions(false)
    setAutoFilledInfo(`Selected: ${loc.city}, ${canonState} (${loc.pincode})`)
  }

  const handlePincodeChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 6)
    setValue('pincode', val, { shouldValidate: true })

    if (val.length === 6) {
      // 1. Fast local lookup
      const local = findLocationByPincode(val)
      if (local) {
        const canonState = normalizeIndianState(local.state) || local.state
        setValue('city', local.city, { shouldValidate: true })
        setValue('state', canonState, { shouldValidate: true })
        setAutoFilledInfo(`Auto-filled from PIN ${val}: ${local.city}, ${canonState}`)
        return
      }

      // 2. Online India Post API lookup
      setIsPostalLoading(true)
      try {
        const online = await fetchOnlinePincodeDetails(val)
        if (online) {
          const canonState = normalizeIndianState(online.state) || online.state
          setValue('city', online.city, { shouldValidate: true })
          setValue('state', canonState, { shouldValidate: true })
          setAutoFilledInfo(`Auto-filled from PIN ${val}: ${online.city}, ${canonState}`)
        }
      } finally {
        setIsPostalLoading(false)
      }
    }
  }

  const onSubmit = async (data: CustomerFormValues) => {
    try {
      await onSuccess(data)
    } catch {
      // Handled by caller notification
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-modal-title"
      style={{
        position: 'fixed', inset: 0, zIndex,
        background: 'rgba(0,0,0,0.6)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        backdropFilter: 'blur(3px)',
      }}
      onMouseDown={e => e.target === e.currentTarget && onClose()}
    >
      <div style={{
        background: 'var(--color-card)', borderRadius: 8, width: 800, maxWidth: '95vw',
        maxHeight: '90vh', display: 'flex', flexDirection: 'column',
        boxShadow: '0 12px 48px rgba(0,0,0,0.3)',
        border: '1px solid var(--color-border)',
      }}>
        {/* Header */}
        <div style={{
          padding: '16px 20px', borderBottom: '1px solid var(--color-border)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0,
        }}>
          <div>
            <h2 id="customer-modal-title" style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
              {(initialData && (initialData as any).id) ? 'Edit Customer' : 'Add New Customer'}
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>Fill in customer details below.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form noValidate onSubmit={handleSubmit(onSubmit)} style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', flex: 1 }}>
          <div style={{ padding: '20px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 24 }}>
            
            {/* Section: Basic Details */}
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 12 }}>Basic Details</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <FormGroup label="First Name *" error={errors.firstName?.message}>
                  <Input {...register('firstName')} placeholder="e.g. Arun" autoFocus />
                </FormGroup>
                <FormGroup label="Last Name" error={errors.lastName?.message}>
                  <Input {...register('lastName')} placeholder="e.g. Kumar" />
                </FormGroup>
              </div>
            </div>

            {/* Section: Contact Details */}
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 12 }}>Contact Details</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <FormGroup label="Mobile *" error={errors.mobile?.message}>
                  <Input {...register('mobile')} placeholder="10-digit number" maxLength={10} />
                </FormGroup>
                <FormGroup label="Email" error={errors.email?.message}>
                  <Input {...register('email')} type="email" placeholder="customer@email.com" />
                </FormGroup>
              </div>
            </div>

            {/* Section: Taxation */}
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 12 }}>Taxation</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <FormGroup label="PAN Number" error={errors.panNo?.message}>
                  <Input {...register('panNo')} placeholder="ABCDE1234F" style={{ textTransform: 'uppercase' }} />
                </FormGroup>
              </div>
            </div>

            {/* Section: Location */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Location
                </div>
                {autoFilledInfo && (
                  <span style={{ fontSize: 11, color: 'hsl(var(--success))', display: 'flex', alignItems: 'center', gap: 4, fontWeight: 500 }}>
                    <Check size={12} /> {autoFilledInfo}
                  </span>
                )}
                {isPostalLoading && (
                  <span style={{ fontSize: 11, color: 'hsl(var(--primary))', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <RefreshCw size={12} className="animate-spin" /> Verifying PIN code...
                  </span>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
                <div ref={cityContainerRef} style={{ position: 'relative' }}>
                  <FormGroup label="City" error={errors.city?.message}>
                    <Input
                      {...register('city')}
                      placeholder="e.g. Madurai"
                      autoComplete="off"
                      onChange={(e) => {
                        register('city').onChange(e)
                        handleCityChange(e)
                      }}
                      onFocus={() => {
                        const cur = watch('city')
                        if (cur && cur.length >= 2) {
                          setCitySuggestions(getCitySuggestions(cur))
                          setShowCitySuggestions(true)
                        }
                      }}
                    />
                  </FormGroup>

                  {/* City Autocomplete Suggestions */}
                  {showCitySuggestions && citySuggestions.length > 0 && (
                    <div
                      style={{
                        position: 'absolute',
                        top: '100%',
                        left: 0,
                        right: 0,
                        zIndex: 100,
                        background: 'var(--color-card)',
                        border: '1px solid var(--color-border)',
                        borderRadius: 6,
                        boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
                        marginTop: 4,
                        maxHeight: 180,
                        overflowY: 'auto',
                      }}
                    >
                      {citySuggestions.map((loc, idx) => (
                        <div
                          key={`${loc.city}-${loc.pincode}-${idx}`}
                          onClick={() => handleSelectCitySuggestion(loc)}
                          style={{
                            padding: '8px 12px',
                            cursor: 'pointer',
                            borderBottom: idx < citySuggestions.length - 1 ? '1px solid var(--color-border)' : 'none',
                            fontSize: 12,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.background = 'hsl(var(--muted))'
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.background = 'transparent'
                          }}
                        >
                          <div>
                            <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>{loc.city}</span>
                            <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)', marginLeft: 6 }}>
                              {loc.state}
                            </span>
                          </div>
                          <span style={{ fontSize: 11, fontWeight: 700, color: 'hsl(var(--primary))' }}>
                            {loc.pincode}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <FormGroup label="State" error={errors.state?.message}>
                  <Input
                    {...register('state')}
                    id="customer-form-state"
                    placeholder="e.g. Tamil Nadu"
                    list="indian-states-datalist"
                    onBlur={(e) => {
                      register('state').onBlur(e)
                      const val = e.target.value
                      if (val) {
                        const canon = normalizeIndianState(val)
                        if (canon) {
                          setValue('state', canon, { shouldValidate: true })
                        }
                      }
                    }}
                  />
                  <datalist id="indian-states-datalist">
                    {INDIAN_STATES.map((st) => (
                      <option key={st} value={st} />
                    ))}
                  </datalist>
                </FormGroup>

                <FormGroup label="Pincode" error={errors.pincode?.message}>
                  <Input
                    {...register('pincode')}
                    placeholder="6-digit PIN"
                    maxLength={6}
                    onChange={(e) => {
                      register('pincode').onChange(e)
                      handlePincodeChange(e)
                    }}
                  />
                </FormGroup>
              </div>
            </div>

          </div>

          {/* Footer Actions */}
          <div style={{
            padding: '16px 20px', borderTop: '1px solid var(--color-border)',
            display: 'flex', justifyContent: 'flex-end', gap: 10, background: 'var(--color-card)', flexShrink: 0,
            borderRadius: '0 0 8px 8px',
          }}>
            <button
              type="button"
              onClick={onClose}
              data-testid="customer-form-cancel-btn"
              style={{
                height: 34, padding: '0 16px', borderRadius: 4, border: '1px solid var(--color-border)', background: 'var(--color-card)',
                fontSize: 12.5, fontWeight: 500, cursor: 'pointer', color: 'var(--color-foreground)'
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              data-testid="customer-form-submit-btn"
              style={{
                height: 34, padding: '0 20px', borderRadius: 4, border: 'none',
                background: isSubmitting ? 'color-mix(in srgb, hsl(var(--primary)) 70%, transparent)' : 'hsl(var(--primary))', color: 'hsl(var(--primary-foreground))',
                color: 'white', fontSize: 12.5, fontWeight: 600, cursor: isSubmitting ? 'not-allowed' : 'pointer',
                display: 'flex', alignItems: 'center', gap: 6,
              }}
            >
              {isSubmitting ? 'Saving...' : <><Save size={14} /> Save Customer</>}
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
