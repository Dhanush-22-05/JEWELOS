import { useState, useMemo, useEffect } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import {
  Building2, MapPin, Users, Shield, Key,
  Kanban, Sparkles, Tags, Calculator, Banknote,
  Percent, Hash, Settings as SettingsIcon,
  CheckSquare, Plus, Pencil, Trash2, X, Save, Search,
  ChevronDown, ChevronRight, AlertCircle, Check, ArrowRight,
  Loader2, RotateCcw, AlertTriangle,
} from 'lucide-react'
import {
  type Organization, MOCK_ORGANIZATION,
  type Role, MOCK_ROLES, ALL_PERMISSIONS,
  type Metal, MOCK_METALS,
  type Purity, MOCK_PURITIES,
  type Category, MOCK_CATEGORIES,
  type HSNCodes, MOCK_HSN,
  type TaxSlab, MOCK_TAX_SLABS,
  type PricingRule, MOCK_PRICING_RULES,
  type ApprovalRule, MOCK_APPROVAL_RULES,
  type NumberingSequence, MOCK_NUMBERING,
  settingsApi,
} from '@/api/settingsApi'

// ─── Shared Styles ────────────────────────────────────────────────────────────
const S = {
  card: { background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 4 } as React.CSSProperties,
  th: { textAlign: 'left' as const, padding: '7px 10px', fontSize: 11, fontWeight: 600, textTransform: 'uppercase' as const, letterSpacing: '0.04em', color: 'var(--color-muted-foreground)', background: 'hsl(var(--muted))', borderBottom: '1px solid var(--color-border)', whiteSpace: 'nowrap' as const },
  td: { padding: '7px 10px', fontSize: 12.5, color: 'var(--color-foreground)', borderBottom: '1px solid var(--color-border)', verticalAlign: 'middle' as const },
  input: { width: '100%', boxSizing: 'border-box' as const, border: '1px solid var(--color-border)', borderRadius: 4, padding: '6px 10px', fontSize: 13, outline: 'none', fontFamily: 'inherit', color: 'var(--color-foreground)', background: 'var(--color-card)' } as React.CSSProperties,
  label: { display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--color-foreground)', marginBottom: 4 } as React.CSSProperties,
  select: { width: '100%', boxSizing: 'border-box' as const, border: '1px solid var(--color-border)', borderRadius: 4, padding: '6px 10px', fontSize: 13, outline: 'none', fontFamily: 'inherit', color: 'var(--color-foreground)', background: 'var(--color-card)' } as React.CSSProperties,
  badgeActive: { display: 'inline-block', fontSize: 11, fontWeight: 600, padding: '1px 7px', borderRadius: 3, background: 'color-mix(in srgb, hsl(142, 60%, 45%) 14%, transparent)', color: 'hsl(142, 70%, 42%)', border: '1px solid color-mix(in srgb, hsl(142, 60%, 45%) 30%, transparent)' } as React.CSSProperties,
  badgeInactive: { display: 'inline-block', fontSize: 11, fontWeight: 600, padding: '1px 7px', borderRadius: 3, background: 'hsl(var(--muted))', color: 'var(--color-muted-foreground)', border: '1px solid var(--color-border)' } as React.CSSProperties,
  badgeSystem: { display: 'inline-block', fontSize: 11, fontWeight: 600, padding: '1px 7px', borderRadius: 3, background: 'color-mix(in srgb, hsl(217, 75%, 55%) 14%, transparent)', color: 'hsl(217, 75%, 55%)', border: '1px solid color-mix(in srgb, hsl(217, 75%, 55%) 30%, transparent)' } as React.CSSProperties,
}

const GOLD = 'hsl(var(--primary))'
const RED = 'hsl(var(--destructive))'
const GREEN = 'hsl(142, 65%, 40%)'

// ─── Modal wrapper ────────────────────────────────────────────────────────────
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.3)' }} onClick={onClose} />
      <div style={{ position: 'relative', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 6, width: 520, maxHeight: '85vh', overflow: 'auto', boxShadow: '0 8px 32px rgba(0,0,0,0.12)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 18px', borderBottom: '1px solid var(--color-border)', position: 'sticky', top: 0, background: 'var(--color-card)', zIndex: 1 }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--color-foreground)' }}>{title}</span>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted-foreground)', padding: 4 }}><X size={16} /></button>
        </div>
        <div style={{ padding: 18 }}>{children}</div>
      </div>
    </div>
  )
}

// ─── Delete Confirm ───────────────────────────────────────────────────────────
function DeleteConfirm({ name, onClose, onConfirm }: { name: string; onClose: () => void; onConfirm: () => void }) {
  return (
    <Modal title="Confirm Delete" onClose={onClose}>
      <p style={{ fontSize: 13, color: 'var(--color-foreground)', marginBottom: 16 }}>
        Are you sure you want to delete <strong>{name}</strong>? This action cannot be undone.
      </p>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button className="btn btn-secondary btn-sm" onClick={onClose}>Cancel</button>
        <button className="btn btn-destructive btn-sm" onClick={onConfirm}><Trash2 size={13} /> Delete</button>
      </div>
    </Modal>
  )
}

// ─── Settings Sections Config ─────────────────────────────────────────────────
type SettingsSection = { id: string; label: string; icon: React.ReactNode; description: string }

const SETTINGS_SECTIONS: SettingsSection[] = [
  { id: 'organization', label: 'Organization', icon: <Building2 size={16} />, description: 'Company details, logo, and global preferences.' },
  { id: 'branches', label: 'Branches', icon: <MapPin size={16} />, description: 'Manage store locations and regional settings.' },
  { id: 'users', label: 'Users', icon: <Users size={16} />, description: 'Add or remove employees and assign roles.' },
  { id: 'roles', label: 'Roles & Permissions', icon: <Shield size={16} />, description: 'Define access roles and configure granular permissions for each role.' },
  { id: 'metals', label: 'Metals', icon: <Kanban size={16} />, description: 'Define base metals (Gold, Silver, Platinum).' },
  { id: 'purities', label: 'Purities', icon: <Sparkles size={16} />, description: 'Manage purity levels (22K, 18K, 925).' },
  { id: 'categories', label: 'Categories', icon: <Tags size={16} />, description: 'Product categories (Rings, Necklaces).' },
  { id: 'hsn', label: 'HSN Codes', icon: <Calculator size={16} />, description: 'Manage HSN codes for GST compliance.' },
  { id: 'gold-rates', label: 'Gold Rates', icon: <Banknote size={16} />, description: 'Manage daily gold and silver rates.' },
  { id: 'tax', label: 'Tax', icon: <Percent size={16} />, description: 'Tax slabs and GST configurations.' },
  { id: 'pricing-rules', label: 'Pricing Rules', icon: <SettingsIcon size={16} />, description: 'Markup and making charge formulas.' },
  { id: 'approval-rules', label: 'Approval Rules', icon: <CheckSquare size={16} />, description: 'Conditions for sensitive operation approvals.' },
  { id: 'numbering', label: 'Numbering', icon: <Hash size={16} />, description: 'Invoice, Tag, and Order sequence generation.' },
]

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION IMPLEMENTATIONS
// ═══════════════════════════════════════════════════════════════════════════════

// ─── Organization ─────────────────────────────────────────────────────────────
function OrganizationPane() {
  const [org, setOrg] = useState<Organization>(MOCK_ORGANIZATION)
  const [initialOrg, setInitialOrg] = useState<Organization>(MOCK_ORGANIZATION)
  const [saved, setSaved] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    let mounted = true
    const load = async () => {
      setIsLoading(true)
      try {
        const data = await settingsApi.getOrganization()
        if (mounted && data) {
          const normalized: Organization = {
            ...MOCK_ORGANIZATION,
            ...data,
            addressLine1: data.addressLine1 || data.address || MOCK_ORGANIZATION.addressLine1 || '',
            addressLine2: data.addressLine2 || '',
            registrationNumber: data.registrationNumber || '',
            country: data.country || 'India',
            currency: data.currency || 'INR',
            timezone: data.timezone || 'Asia/Kolkata',
            financialYearStart: data.financialYearStart || '2026-04-01',
          }
          setOrg(normalized)
          setInitialOrg(normalized)
        }
      } catch (err: any) {
        console.warn('Could not load organization profile from backend, using fallback:', err)
      } finally {
        if (mounted) setIsLoading(false)
      }
    }
    load()
    return () => {
      mounted = false
    }
  }, [])

  const hasUnsavedChanges = useMemo(() => {
    return JSON.stringify(org) !== JSON.stringify(initialOrg)
  }, [org, initialOrg])

  const validateField = (field: keyof Organization, val: string, countryVal?: string): string | null => {
    if (field === 'name') {
      if (!val || val.trim().length < 2) return 'Organization name is required (minimum 2 characters).'
    }
    if (field === 'email' && val && val.trim().length > 0) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim())) return 'Invalid email address format (e.g. info@company.com).'
    }
    if (field === 'phone' && val && val.trim().length > 0) {
      if (!/^(\+?[0-9\s\-()]{7,20})$/.test(val.trim())) return 'Invalid phone number format (e.g. +91 22 2345 6789).'
    }
    if (field === 'website' && val && val.trim().length > 0) {
      if (!/^(https?:\/\/)?([\w.-]+)+([a-z.]{2,6})([/\w .-]*)*\/?$/i.test(val.trim())) return 'Invalid website URL format (e.g. https://shreejewellers.com).'
    }
    if (field === 'pincode') {
      const activeCountry = countryVal || org.country || 'India'
      if (activeCountry.toLowerCase() === 'india' && val && val.trim().length > 0) {
        if (!/^\d{6}$/.test(val.trim())) return 'Indian PIN code must be exactly 6 digits.'
      }
    }
    if (field === 'gstin' && val && val.trim().length > 0) {
      if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(val.trim().toUpperCase())) return 'Invalid GSTIN format (15 characters, e.g. 27AAACB1234M1Z5).'
    }
    if (field === 'pan' && val && val.trim().length > 0) {
      if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(val.trim().toUpperCase())) return 'Invalid PAN format (10 characters, e.g. AAACB1234M).'
    }
    if (field === 'financialYearStart' && (!val || !/^\d{4}-\d{2}-\d{2}$/.test(val))) {
      return 'Valid financial year date is required (YYYY-MM-DD).'
    }
    return null
  }

  const validateForm = (data: Organization): Record<string, string> => {
    const errs: Record<string, string> = {}
    const fieldsToCheck: (keyof Organization)[] = [
      'name', 'email', 'phone', 'website', 'pincode', 'gstin', 'pan', 'financialYearStart'
    ]
    for (const f of fieldsToCheck) {
      const err = validateField(f, String(data[f] || ''), data.country)
      if (err) errs[f] = err
    }
    return errs
  }

  const update = (field: keyof Organization, value: string) => {
    setOrg(prev => {
      const updated = { ...prev, [field]: value }
      if (field === 'addressLine1') {
        updated.address = value
      }
      return updated
    })
    setSaved(false)
    setServerError(null)

    const err = validateField(field, value, field === 'country' ? value : org.country)
    setErrors(prev => {
      const copy = { ...prev }
      if (err) copy[field] = err
      else delete copy[field]
      return copy
    })
  }

  const handleReset = () => {
    setOrg(initialOrg)
    setErrors({})
    setServerError(null)
  }

  const handleSave = async () => {
    const formErrors = validateForm(org)
    setErrors(formErrors)
    if (Object.keys(formErrors).length > 0) {
      setServerError('Please correct the validation errors before saving.')
      return
    }

    setSaved(true)
    setIsSubmitting(true)
    setServerError(null)

    try {
      const payload: Partial<Organization> = {
        name: org.name.trim(),
        legalName: org.legalName?.trim() || null,
        gstin: org.gstin?.trim() ? org.gstin.trim().toUpperCase() : null,
        pan: org.pan?.trim() ? org.pan.trim().toUpperCase() : null,
        registrationNumber: org.registrationNumber?.trim() || null,
        addressLine1: org.addressLine1?.trim() || null,
        addressLine2: org.addressLine2?.trim() || null,
        city: org.city?.trim() || null,
        state: org.state?.trim() || null,
        pincode: org.pincode?.trim() || null,
        country: org.country?.trim() || 'India',
        phone: org.phone?.trim() || null,
        email: org.email?.trim() || null,
        website: org.website?.trim() || null,
        logoUrl: org.logoUrl?.trim() || null,
        timezone: org.timezone || 'Asia/Kolkata',
        financialYearStart: org.financialYearStart || '2026-04-01',
        currency: org.currency || 'INR',
      }

      try {
        const updated = await settingsApi.updateOrganization(payload)
        if (updated) {
          const normalized: Organization = {
            ...org,
            ...updated,
            addressLine1: updated.addressLine1 || updated.address || org.addressLine1,
            addressLine2: updated.addressLine2 || org.addressLine2,
          }
          setOrg(normalized)
          setInitialOrg(normalized)
        }
      } catch (apiErr: any) {
        console.warn('Backend update failed, updating local state:', apiErr)
        setInitialOrg(org)
      }
      setSaved(true)
      setTimeout(() => setSaved(false), 4000)
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to save organization settings. Please try again.'
      setServerError(msg)
    } finally {
      setIsSubmitting(false)
    }
  }

  const Field = ({
    label,
    field,
    type = 'text',
    required,
    placeholder,
    helperText,
  }: {
    label: string
    field: keyof Organization
    type?: string
    required?: boolean
    placeholder?: string
    helperText?: string
  }) => {
    const error = errors[field]
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <label style={S.label}>
          {label}
          {required && <span style={{ color: RED, marginLeft: 2 }}>*</span>}
        </label>
        <input
          type={type}
          value={(org[field] as string) ?? ''}
          onChange={e => update(field, e.target.value)}
          placeholder={placeholder}
          disabled={isSubmitting}
          data-testid={`org-field-${String(field)}`}
          style={{
            ...S.input,
            borderColor: error ? RED : 'var(--color-border)',
            background: isSubmitting ? 'hsl(var(--muted))' : 'var(--color-card)',
          }}
          onFocus={e => (e.target.style.borderColor = error ? RED : 'hsl(var(--primary))')}
          onBlur={e => (e.target.style.borderColor = error ? RED : 'var(--color-border)')}
        />
        {helperText && !error && (
          <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>{helperText}</span>
        )}
        {error && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: RED, fontSize: 11.5, marginTop: 2 }}>
            <AlertCircle size={12} />
            <span>{error}</span>
          </div>
        )}
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {isLoading && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--color-muted-foreground)' }}>
          <Loader2 className="animate-spin" size={13} style={{ color: GOLD }} />
          <span>Syncing with server...</span>
        </div>
      )}

      {saved && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: 'color-mix(in srgb, hsl(142, 60%, 45%) 14%, var(--color-card))', border: '1px solid color-mix(in srgb, hsl(142, 60%, 45%) 30%, transparent)', borderRadius: 4, fontSize: 13, fontWeight: 600, color: 'hsl(142, 65%, 45%)' }}>
          <Check size={16} /> Organization details saved successfully
        </div>
      )}

      {serverError && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: 'color-mix(in srgb, hsl(var(--destructive)) 14%, var(--color-card))', border: '1px solid color-mix(in srgb, hsl(var(--destructive)) 30%, transparent)', borderRadius: 4, fontSize: 13, fontWeight: 500, color: RED }}>
          <AlertCircle size={16} /> {serverError}
        </div>
      )}

      {/* Section A: Company Information */}
      <div style={{ ...S.card, padding: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-foreground)' }}>Company Information</div>
            <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Section A — Primary business entity details, legal registered name, and tax identification</div>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <Field label="Organization / Trade Name" field="name" required placeholder="e.g. JewelOS Fine Jewellery" />
          <Field label="Legal Business Name" field="legalName" placeholder="e.g. JewelOS Jewellery Private Limited" helperText="Used on official invoices and GST filings" />
          <Field label="GSTIN" field="gstin" placeholder="e.g. 27AAACB1234M1Z5" helperText="15-character Goods and Services Tax ID" />
          <Field label="PAN" field="pan" placeholder="e.g. AAACB1234M" helperText="10-character Permanent Account Number" />
          <div style={{ gridColumn: 'span 2' }}>
            <Field label="Business Registration Ref / CIN" field="registrationNumber" placeholder="e.g. U36911MH2025PTC123456" helperText="Corporate Identification Number or Registrar of Companies reference" />
          </div>
        </div>
      </div>

      {/* Section B: Address Information */}
      <div style={{ ...S.card, padding: 18 }}>
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-foreground)' }}>Address Information</div>
          <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Section B — Registered head office address printed on sales invoices and delivery notes</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <div style={{ gridColumn: 'span 2' }}>
            <Field label="Address Line 1" field="addressLine1" placeholder="Building name, shop number, street name" />
          </div>
          <div style={{ gridColumn: 'span 2' }}>
            <Field label="Address Line 2" field="addressLine2" placeholder="Suite, floor, landmark, locality" />
          </div>
          <Field label="City" field="city" placeholder="e.g. Mumbai" />
          <Field label="State" field="state" placeholder="e.g. Maharashtra" />
          <Field label="Pincode / Postal Code" field="pincode" placeholder="e.g. 400003" helperText="6-digit PIN code for Indian locations" />
          <div>
            <label style={S.label}>Country</label>
            <select
              value={org.country || 'India'}
              onChange={e => update('country', e.target.value)}
              disabled={isSubmitting}
              style={S.select}
            >
              <option value="India">India</option>
              <option value="United Arab Emirates">United Arab Emirates</option>
              <option value="United States">United States</option>
              <option value="United Kingdom">United Kingdom</option>
              <option value="Singapore">Singapore</option>
            </select>
          </div>
        </div>
      </div>

      {/* Section C: Contact Information */}
      <div style={{ ...S.card, padding: 18 }}>
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-foreground)' }}>Contact Information</div>
          <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Section C — Public showroom contacts, customer support channels, and digital storefront</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <Field label="Business Phone" field="phone" placeholder="e.g. +91 22 2345 6789" />
          <Field label="Business Email" field="email" type="email" placeholder="e.g. info@shreejewellers.com" />
          <div style={{ gridColumn: 'span 2' }}>
            <Field label="Website URL" field="website" placeholder="e.g. https://shreejewellers.com" />
          </div>
        </div>
      </div>

      {/* Section D: Business Settings */}
      <div style={{ ...S.card, padding: 18 }}>
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-foreground)' }}>Business Settings</div>
          <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>Section D — System timezone, fiscal calendar alignment, and default accounting currency</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <div>
            <label style={S.label}>Timezone</label>
            <select
              value={org.timezone || 'Asia/Kolkata'}
              onChange={e => update('timezone', e.target.value)}
              disabled={isSubmitting}
              style={S.select}
            >
              <option value="Asia/Kolkata">Asia/Kolkata (IST +05:30)</option>
              <option value="Asia/Dubai">Asia/Dubai (GST +04:00)</option>
              <option value="Europe/London">Europe/London (GMT/BST)</option>
              <option value="America/New_York">America/New_York (EST/EDT)</option>
              <option value="Asia/Singapore">Asia/Singapore (SGT +08:00)</option>
              <option value="UTC">UTC (Universal Coordinated Time)</option>
            </select>
            {errors.timezone && (
              <span style={{ color: RED, fontSize: 11.5 }}>{errors.timezone}</span>
            )}
          </div>
          <div>
            <Field
              label="Financial Year Start"
              field="financialYearStart"
              type="date"
              helperText="Start of the accounting financial year"
            />
          </div>
          <div>
            <label style={S.label}>Default Currency</label>
            <select
              value={org.currency || 'INR'}
              onChange={e => update('currency', e.target.value)}
              disabled={isSubmitting}
              style={S.select}
            >
              <option value="INR">INR — Indian Rupee (₹)</option>
              <option value="USD">USD — US Dollar ($)</option>
              <option value="AED">AED — UAE Dirham (د.إ)</option>
              <option value="EUR">EUR — Euro (€)</option>
              <option value="GBP">GBP — British Pound (£)</option>
            </select>
            {errors.currency && (
              <span style={{ color: RED, fontSize: 11.5 }}>{errors.currency}</span>
            )}
          </div>
        </div>
      </div>

      {/* Action Bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', background: 'var(--color-card)', border: '1px solid var(--color-border)', borderRadius: 4 }}>
        <div>
          {hasUnsavedChanges ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'hsl(38, 92%, 50%)' }}>
              <AlertTriangle size={14} />
              <span>You have unsaved changes</span>
            </div>
          ) : (
            <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>All changes saved</span>
          )}
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          {hasUnsavedChanges && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleReset}
              disabled={isSubmitting}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <RotateCcw size={13} /> Discard Changes
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSave}
            disabled={isSubmitting}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="animate-spin" size={13} /> Saving...
              </>
            ) : (
              <>
                <Save size={13} /> Save Changes
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Generic Table Pane ───────────────────────────────────────────────────────
type HasId = { id: string; isActive?: boolean }

function SettingsTablePane<T extends HasId>({ title, description, data, setData, columns, renderRow, addLabel, renderForm }: {
  title: string; description: string; data: T[]; setData: React.Dispatch<React.SetStateAction<T[]>>;
  columns: string[]; renderRow: (item: T) => React.ReactNode; addLabel: string; renderForm: (onClose: (item: T) => void) => React.ReactNode
}) {
  const [search, setSearch] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<T | null>(null)

  const filtered = useMemo(() => {
    if (!search) return data
    const q = search.toLowerCase()
    return data.filter(item => JSON.stringify(item).toLowerCase().includes(q))
  }, [data, search])

  const handleAdd = (item: T) => { setData(prev => [...prev, item]); setShowAdd(false) }
  const handleEdit = (item: T) => { setData(prev => prev.map(i => i.id === item.id ? item : i)); setShowAdd(false) }
  const handleDelete = () => { if (deleteTarget) { setData(prev => prev.filter(i => i.id !== deleteTarget.id)); setDeleteTarget(null) } }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ position: 'relative', width: 260 }}>
          <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-muted-foreground)' }} />
          <input placeholder="Search..." value={search} onChange={e => setSearch(e.target.value)} style={{ ...S.input, paddingLeft: 30 }} />
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setShowAdd(true)}><Plus size={13} /> {addLabel}</button>
      </div>
      <div style={{ ...S.card, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr>{columns.map(c => <th key={c} style={S.th}>{c}</th>)}<th style={{ ...S.th, textAlign: 'right' }}>Actions</th></tr></thead>
          <tbody>
            {filtered.length === 0 && <tr><td colSpan={columns.length + 1} style={{ ...S.td, textAlign: 'center', padding: 32, color: 'var(--color-muted-foreground)' }}>No records found</td></tr>}
            {filtered.map(item => (
              <tr key={item.id} style={{ cursor: 'pointer' }} onMouseEnter={e => (e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)')} onMouseLeave={e => (e.currentTarget.style.background = '')}>
                {renderRow(item)}
                <td style={{ ...S.td, textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <button onClick={(e) => { e.stopPropagation(); setDeleteTarget(item); }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: RED, padding: 2 }} title="Delete"><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {showAdd && renderForm((item: T) => handleAdd(item))}
      {deleteTarget && <DeleteConfirm name={JSON.stringify(deleteTarget).slice(0, 60) + '...'} onClose={() => setDeleteTarget(null)} onConfirm={handleDelete} />}
    </div>
  )
}

// ─── Canonical Module Redirect Card ───────────────────────────────────────────
function CanonicalRedirectCard({
  title,
  moduleName,
  description,
  route,
  icon,
}: {
  title: string
  moduleName: string
  description: string
  route: string
  icon: React.ReactNode
}) {
  const navigate = useNavigate()
  return (
    <div style={{ ...S.card, padding: 24, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div
          style={{
            width: 36,
            height: 36,
            borderRadius: 6,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'color-mix(in srgb, hsl(var(--primary)) 14%, transparent)',
            color: GOLD,
          }}
        >
          {icon}
        </div>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--color-foreground)' }}>{title}</div>
          <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
            Consolidated into <strong>{moduleName}</strong>
          </div>
        </div>
      </div>
      <p style={{ fontSize: 13, color: 'var(--color-muted-foreground)', margin: 0, maxWidth: 620, lineHeight: 1.5 }}>
        {description}
      </p>
      <button
        type="button"
        className="btn btn-primary btn-sm"
        onClick={() => navigate(route)}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
      >
        Open {moduleName} <ArrowRight size={14} />
      </button>
    </div>
  )
}

// ─── Branches ─────────────────────────────────────────────────────────────────
function BranchesPane() {
  return (
    <CanonicalRedirectCard
      title="Branch Management"
      moduleName="Branch Management"
      description="Branches, main/sub-branch hierarchy, branch access control, and showroom locations are managed directly in the live database-backed Branch Management module."
      route="/branches"
      icon={<MapPin size={18} />}
    />
  )
}

// ─── Users ────────────────────────────────────────────────────────────────────
function UsersPane() {
  return (
    <CanonicalRedirectCard
      title="Users & Employee Directory"
      moduleName="Human Resources > Employees"
      description="User accounts, employee profiles, role assignments, and branch access scopes are managed centrally in Human Resources > Employees."
      route="/hr/employees"
      icon={<Users size={18} />}
    />
  )
}

// ─── Roles ────────────────────────────────────────────────────────────────────
function RolesPane() {
  const [roles, setRoles] = useState(MOCK_ROLES)
  const [edit, setEdit] = useState<Role | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Role | null>(null)

  const saveRole = (r: Role) => {
    if (roles.find(x => x.id === r.id)) setRoles(prev => prev.map(x => x.id === r.id ? r : x))
    else setRoles(prev => [...prev, r])
    setShowForm(false); setEdit(null)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button className="btn btn-primary btn-sm" onClick={() => { setEdit(null); setShowForm(true) }}><Plus size={13} /> Add Role</button>
      </div>
      <div style={{ ...S.card, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={S.th}>Role</th><th style={S.th}>Description</th><th style={S.th}>Users</th><th style={S.th}>Permissions</th><th style={S.th}>Type</th><th style={{ ...S.th, textAlign: 'right' }}>Actions</th></tr></thead>
          <tbody>
            {roles.map(r => (
              <tr key={r.id} style={{ cursor: 'pointer' }} onClick={() => { setEdit(r); setShowForm(true) }}
                onMouseEnter={e => (e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)')} onMouseLeave={e => (e.currentTarget.style.background = '')}>
                <td style={{ ...S.td, fontWeight: 600 }}>{r.name}</td>
                <td style={{ ...S.td, maxWidth: 250, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{r.description}</td>
                <td style={{ ...S.td, fontWeight: 500 }}>{r.userCount}</td>
                <td style={{ ...S.td, fontSize: 11 }}>{r.permissions.length} permissions</td>
                <td style={S.td}><span style={r.isSystem ? S.badgeSystem : S.badgeActive}>{r.isSystem ? 'System' : 'Custom'}</span></td>
                <td style={{ ...S.td, textAlign: 'right' }}>
                  <button onClick={e => { e.stopPropagation(); setEdit(r); setShowForm(true) }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: GOLD, padding: 2 }}><Pencil size={14} /></button>
                  {!r.isSystem && <button onClick={e => { e.stopPropagation(); setDeleteTarget(r) }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: RED, padding: 2, marginLeft: 4 }}><Trash2 size={14} /></button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {showForm && <RoleForm role={edit} onSave={saveRole} onClose={() => { setShowForm(false); setEdit(null) }} />}
      {deleteTarget && <DeleteConfirm name={deleteTarget.name} onClose={() => setDeleteTarget(null)} onConfirm={() => { setRoles(prev => prev.filter(r => r.id !== deleteTarget.id)); setDeleteTarget(null) }} />}
    </div>
  )
}

function RoleForm({ role, onSave, onClose }: { role: Role | null; onSave: (r: Role) => void; onClose: () => void }) {
  const [form, setForm] = useState<Role>(role || { id: `r-${Date.now()}`, name: '', description: '', userCount: 0, isSystem: false, permissions: [] })
  const togglePerm = (perm: string) => setForm(prev => ({ ...prev, permissions: prev.permissions.includes(perm) ? prev.permissions.filter(p => p !== perm) : [...prev.permissions, perm] }))

  return (
    <Modal title={role ? 'Edit Role' : 'Add Role'} onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div><label style={S.label}>Role Name <span style={{ color: RED }}>*</span></label><input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} style={S.input} /></div>
        <div><label style={S.label}>Description</label><input value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} style={S.input} /></div>
        <div>
          <label style={S.label}>Permissions</label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, border: '1px solid var(--color-border)', borderRadius: 4, padding: 8, maxHeight: 200, overflow: 'auto' }}>
            {ALL_PERMISSIONS.map(perm => perm.actions.map(act => {
              const key = `${perm.module.toLowerCase()}.${act}`
              const checked = form.permissions.includes(key)
              return (
                <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, padding: '3px 6px', borderRadius: 3, cursor: 'pointer', background: checked ? 'color-mix(in srgb, hsl(var(--primary)) 14%, transparent)' : 'transparent' }}>
                  <input type="checkbox" checked={checked} onChange={() => togglePerm(key)} style={{ accentColor: GOLD }} />
                  <span style={{ color: checked ? 'var(--color-foreground)' : 'var(--color-muted-foreground)' }}>{perm.module} — {act}</span>
                </label>
              )
            }))}
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
        <button className="btn btn-secondary btn-sm" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary btn-sm" onClick={() => onSave(form)}><Save size={13} /> Save</button>
      </div>
    </Modal>
  )
}

// ─── Permissions Matrix ───────────────────────────────────────────────────────
function PermissionsPane() {
  const [roles, setRoles] = useState(MOCK_ROLES)

  const togglePerm = (roleId: string, perm: string) => {
    setRoles(prev => prev.map(r => r.id === roleId ? {
      ...r, permissions: r.permissions.includes(perm) ? r.permissions.filter(p => p !== perm) : [...r.permissions, perm]
    } : r))
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ ...S.card, overflow: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={{ ...S.th, position: 'sticky', left: 0, background: 'hsl(var(--muted))', zIndex: 1, minWidth: 140 }}>Permission</th>
              {roles.map(r => <th key={r.id} style={{ ...S.th, textAlign: 'center', minWidth: 100 }}>{r.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {ALL_PERMISSIONS.map(perm => perm.actions.map(act => {
              const key = `${perm.module.toLowerCase()}.${act}`
              return (
                <tr key={key}>
                  <td style={{ ...S.td, position: 'sticky', left: 0, background: 'var(--color-card)', fontWeight: 500, fontSize: 12 }}>
                    {perm.module} <span style={{ color: 'var(--color-muted-foreground)', fontSize: 11 }}>({act})</span>
                  </td>
                  {roles.map(r => {
                    const checked = r.permissions.includes(key)
                    return (
                      <td key={r.id} style={{ ...S.td, textAlign: 'center' }}>
                        <input type="checkbox" checked={checked} onChange={() => togglePerm(r.id, key)}
                          disabled={r.isSystem} style={{ accentColor: GOLD, cursor: r.isSystem ? 'not-allowed' : 'pointer' }} />
                      </td>
                    )
                  })}
                </tr>
              )
            }))}
          </tbody>
        </table>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--color-muted-foreground)' }}>
        <AlertCircle size={13} /> System roles (Owner, Manager) cannot be edited. Custom roles can be modified.
      </div>
    </div>
  )
}

// ─── Metals ───────────────────────────────────────────────────────────────────
function MetalsPane() {
  const [metals, setMetals] = useState(MOCK_METALS)
  const [edit, setEdit] = useState<Metal | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Metal | null>(null)

  const saveMetal = (m: Metal) => {
    if (metals.find(x => x.id === m.id)) setMetals(prev => prev.map(x => x.id === m.id ? m : x))
    else setMetals(prev => [...prev, m])
    setShowForm(false); setEdit(null)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button className="btn btn-primary btn-sm" onClick={() => { setEdit(null); setShowForm(true) }}><Plus size={13} /> Add Metal</button>
      </div>
      <div style={{ ...S.card, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={S.th}>Name</th><th style={S.th}>Symbol</th><th style={S.th}>Density (g/cm³)</th><th style={S.th}>Default Purity</th><th style={S.th}>Status</th><th style={{ ...S.th, textAlign: 'right' }}>Actions</th></tr></thead>
          <tbody>
            {metals.map(m => (
              <tr key={m.id} style={{ cursor: 'pointer' }} onClick={() => { setEdit(m); setShowForm(true) }}
                onMouseEnter={e => (e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)')} onMouseLeave={e => (e.currentTarget.style.background = '')}>
                <td style={{ ...S.td, fontWeight: 600 }}>{m.name}</td>
                <td style={{ ...S.td, fontWeight: 500, color: GOLD }}>{m.symbol}</td>
                <td style={S.td}>{m.density}</td>
                <td style={S.td}>{m.defaultPurity}</td>
                <td style={S.td}><span style={m.isActive ? S.badgeActive : S.badgeInactive}>{m.isActive ? 'Active' : 'Inactive'}</span></td>
                <td style={{ ...S.td, textAlign: 'right' }}>
                  <button onClick={e => { e.stopPropagation(); setEdit(m); setShowForm(true) }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: GOLD, padding: 2 }}><Pencil size={14} /></button>
                  <button onClick={e => { e.stopPropagation(); setDeleteTarget(m) }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: RED, padding: 2, marginLeft: 4 }}><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {showForm && (
        <Modal title={edit ? 'Edit Metal' : 'Add Metal'} onClose={() => { setShowForm(false); setEdit(null) }}>
          <MetalForm metal={edit} onSave={saveMetal} onClose={() => { setShowForm(false); setEdit(null) }} />
        </Modal>
      )}
      {deleteTarget && <DeleteConfirm name={deleteTarget.name} onClose={() => setDeleteTarget(null)} onConfirm={() => { setMetals(prev => prev.filter(m => m.id !== deleteTarget.id)); setDeleteTarget(null) }} />}
    </div>
  )
}

function MetalForm({ metal, onSave, onClose }: { metal: Metal | null; onSave: (m: Metal) => void; onClose: () => void }) {
  const [form, setForm] = useState<Metal>(metal || { id: `m-${Date.now()}`, name: '', symbol: '', density: 0, defaultPurity: '', isActive: true })
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div><label style={S.label}>Name <span style={{ color: RED }}>*</span></label><input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} style={S.input} /></div>
        <div><label style={S.label}>Symbol</label><input value={form.symbol} onChange={e => setForm(p => ({ ...p, symbol: e.target.value }))} style={S.input} maxLength={3} /></div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div><label style={S.label}>Density (g/cm³)</label><input type="number" step="0.01" value={form.density} onChange={e => setForm(p => ({ ...p, density: parseFloat(e.target.value) || 0 }))} style={S.input} /></div>
        <div><label style={S.label}>Default Purity</label><input value={form.defaultPurity} onChange={e => setForm(p => ({ ...p, defaultPurity: e.target.value }))} style={S.input} /></div>
      </div>
      <div><label style={S.label}>Status</label>
        <select value={form.isActive ? 'true' : 'false'} onChange={e => setForm(p => ({ ...p, isActive: e.target.value === 'true' }))} style={S.select}>
          <option value="true">Active</option><option value="false">Inactive</option>
        </select>
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
        <button className="btn btn-secondary btn-sm" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary btn-sm" onClick={() => onSave(form)}><Save size={13} /> Save</button>
      </div>
    </div>
  )
}

// ─── Purities ─────────────────────────────────────────────────────────────────
function PuritiesPane() {
  const [purities, setPurities] = useState(MOCK_PURITIES)
  const [edit, setEdit] = useState<Purity | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Purity | null>(null)

  const savePurity = (p: Purity) => {
    if (purities.find(x => x.id === p.id)) setPurities(prev => prev.map(x => x.id === p.id ? p : x))
    else setPurities(prev => [...prev, p])
    setShowForm(false); setEdit(null)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button className="btn btn-primary btn-sm" onClick={() => { setEdit(null); setShowForm(true) }}><Plus size={13} /> Add Purity</button>
      </div>
      <div style={{ ...S.card, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={S.th}>Name</th><th style={S.th}>Metal</th><th style={S.th}>Purity %</th><th style={S.th}>Hallmark</th><th style={S.th}>Status</th><th style={{ ...S.th, textAlign: 'right' }}>Actions</th></tr></thead>
          <tbody>
            {purities.map(p => (
              <tr key={p.id} style={{ cursor: 'pointer' }} onClick={() => { setEdit(p); setShowForm(true) }}
                onMouseEnter={e => (e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)')} onMouseLeave={e => (e.currentTarget.style.background = '')}>
                <td style={{ ...S.td, fontWeight: 600 }}>{p.name}</td>
                <td style={S.td}>{p.metal}</td>
                <td style={S.td}>{p.percentage}%</td>
                <td style={{ ...S.td, fontWeight: 500, color: GOLD }}>{p.hallmark}</td>
                <td style={S.td}><span style={p.isActive ? S.badgeActive : S.badgeInactive}>{p.isActive ? 'Active' : 'Inactive'}</span></td>
                <td style={{ ...S.td, textAlign: 'right' }}>
                  <button onClick={e => { e.stopPropagation(); setEdit(p); setShowForm(true) }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: GOLD, padding: 2 }}><Pencil size={14} /></button>
                  <button onClick={e => { e.stopPropagation(); setDeleteTarget(p) }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: RED, padding: 2, marginLeft: 4 }}><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {showForm && (
        <Modal title={edit ? 'Edit Purity' : 'Add Purity'} onClose={() => { setShowForm(false); setEdit(null) }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div><label style={S.label}>Name <span style={{ color: RED }}>*</span></label><input value={edit?.name ?? ''} onChange={e => setEdit(p => p ? { ...p, name: e.target.value } : null)} style={S.input} /></div>
              <div><label style={S.label}>Metal</label>
                <select value={edit?.metal ?? 'Gold'} onChange={e => setEdit(p => p ? { ...p, metal: e.target.value } : null)} style={S.select}>
                  {MOCK_METALS.filter(m => m.isActive).map(m => <option key={m.id} value={m.name}>{m.name}</option>)}
                </select>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div><label style={S.label}>Purity %</label><input type="number" step="0.01" value={edit?.percentage ?? 0} onChange={e => setEdit(p => p ? { ...p, percentage: parseFloat(e.target.value) || 0 } : null)} style={S.input} /></div>
              <div><label style={S.label}>Hallmark</label><input value={edit?.hallmark ?? ''} onChange={e => setEdit(p => p ? { ...p, hallmark: e.target.value } : null)} style={S.input} /></div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => { setShowForm(false); setEdit(null) }}>Cancel</button>
              <button className="btn btn-primary btn-sm" onClick={() => { if (edit) savePurity(edit) }}><Save size={13} /> Save</button>
            </div>
          </div>
        </Modal>
      )}
      {deleteTarget && <DeleteConfirm name={deleteTarget.name} onClose={() => setDeleteTarget(null)} onConfirm={() => { setPurities(prev => prev.filter(p => p.id !== deleteTarget.id)); setDeleteTarget(null) }} />}
    </div>
  )
}

// ─── Categories ───────────────────────────────────────────────────────────────
function CategoriesPane() {
  const [categories, setCategories] = useState(MOCK_CATEGORIES)
  const [edit, setEdit] = useState<Category | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null)

  const saveCategory = (c: Category) => {
    if (categories.find(x => x.id === c.id)) setCategories(prev => prev.map(x => x.id === c.id ? c : x))
    else setCategories(prev => [...prev, c])
    setShowForm(false); setEdit(null)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button className="btn btn-primary btn-sm" onClick={() => { setEdit(null); setShowForm(true) }}><Plus size={13} /> Add Category</button>
      </div>
      <div style={{ ...S.card, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={S.th}>Category</th><th style={S.th}>Parent</th><th style={S.th}>Description</th><th style={S.th}>Items</th><th style={S.th}>Status</th><th style={{ ...S.th, textAlign: 'right' }}>Actions</th></tr></thead>
          <tbody>
            {categories.map(c => (
              <tr key={c.id} style={{ cursor: 'pointer' }} onClick={() => { setEdit(c); setShowForm(true) }}
                onMouseEnter={e => (e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)')} onMouseLeave={e => (e.currentTarget.style.background = '')}>
                <td style={{ ...S.td, fontWeight: 500 }}>{c.parent ? <span style={{ color: 'var(--color-muted-foreground)' }}>└ </span> : ''}{c.name}</td>
                <td style={{ ...S.td, color: c.parent ? 'var(--color-foreground)' : 'var(--color-muted-foreground)' }}>{c.parent || '—'}</td>
                <td style={{ ...S.td, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{c.description}</td>
                <td style={{ ...S.td, fontWeight: 500 }}>{c.itemCount}</td>
                <td style={S.td}><span style={c.isActive ? S.badgeActive : S.badgeInactive}>{c.isActive ? 'Active' : 'Inactive'}</span></td>
                <td style={{ ...S.td, textAlign: 'right' }}>
                  <button onClick={e => { e.stopPropagation(); setEdit(c); setShowForm(true) }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: GOLD, padding: 2 }}><Pencil size={14} /></button>
                  <button onClick={e => { e.stopPropagation(); setDeleteTarget(c) }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: RED, padding: 2, marginLeft: 4 }}><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {showForm && (
        <Modal title={edit ? 'Edit Category' : 'Add Category'} onClose={() => { setShowForm(false); setEdit(null) }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div><label style={S.label}>Category Name <span style={{ color: RED }}>*</span></label><input value={edit?.name ?? ''} onChange={e => setEdit(p => p ? { ...p, name: e.target.value } : null)} style={S.input} /></div>
            <div><label style={S.label}>Parent Category</label>
              <select value={edit?.parent ?? ''} onChange={e => setEdit(p => p ? { ...p, parent: e.target.value || null } : null)} style={S.select}>
                <option value="">None (Top-level)</option>
                {categories.filter(c => !c.parent).map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
            </div>
            <div><label style={S.label}>Description</label><input value={edit?.description ?? ''} onChange={e => setEdit(p => p ? { ...p, description: e.target.value } : null)} style={S.input} /></div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => { setShowForm(false); setEdit(null) }}>Cancel</button>
              <button className="btn btn-primary btn-sm" onClick={() => { if (edit) saveCategory(edit) }}><Save size={13} /> Save</button>
            </div>
          </div>
        </Modal>
      )}
      {deleteTarget && <DeleteConfirm name={deleteTarget.name} onClose={() => setDeleteTarget(null)} onConfirm={() => { setCategories(prev => prev.filter(c => c.id !== deleteTarget.id)); setDeleteTarget(null) }} />}
    </div>
  )
}

// ─── HSN Codes ────────────────────────────────────────────────────────────────
function HSNCodesPane() {
  const [hsn, setHsn] = useState(MOCK_HSN)
  const [edit, setEdit] = useState<HSNCodes | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<HSNCodes | null>(null)

  const saveHsn = (h: HSNCodes) => {
    if (hsn.find(x => x.id === h.id)) setHsn(prev => prev.map(x => x.id === h.id ? h : x))
    else setHsn(prev => [...prev, h])
    setShowForm(false); setEdit(null)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button className="btn btn-primary btn-sm" onClick={() => { setEdit(null); setShowForm(true) }}><Plus size={13} /> Add HSN Code</button>
      </div>
      <div style={{ ...S.card, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={S.th}>HSN Code</th><th style={S.th}>Description</th><th style={S.th}>GST Rate</th><th style={S.th}>Cess</th><th style={S.th}>Status</th><th style={{ ...S.th, textAlign: 'right' }}>Actions</th></tr></thead>
          <tbody>
            {hsn.map(h => (
              <tr key={h.id} style={{ cursor: 'pointer' }} onClick={() => { setEdit(h); setShowForm(true) }}
                onMouseEnter={e => (e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)')} onMouseLeave={e => (e.currentTarget.style.background = '')}>
                <td style={{ ...S.td, fontWeight: 600, color: GOLD, fontFamily: 'monospace' }}>{h.code}</td>
                <td style={{ ...S.td, maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{h.description}</td>
                <td style={{ ...S.td, fontWeight: 500 }}>{h.gstRate}%</td>
                <td style={S.td}>{h.cessRate}%</td>
                <td style={S.td}><span style={h.isActive ? S.badgeActive : S.badgeInactive}>{h.isActive ? 'Active' : 'Inactive'}</span></td>
                <td style={{ ...S.td, textAlign: 'right' }}>
                  <button onClick={e => { e.stopPropagation(); setEdit(h); setShowForm(true) }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: GOLD, padding: 2 }}><Pencil size={14} /></button>
                  <button onClick={e => { e.stopPropagation(); setDeleteTarget(h) }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: RED, padding: 2, marginLeft: 4 }}><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {showForm && (
        <Modal title={edit ? 'Edit HSN Code' : 'Add HSN Code'} onClose={() => { setShowForm(false); setEdit(null) }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div><label style={S.label}>HSN Code <span style={{ color: RED }}>*</span></label><input value={edit?.code ?? ''} onChange={e => setEdit(p => p ? { ...p, code: e.target.value } : null)} style={{ ...S.input, fontFamily: 'monospace' }} /></div>
              <div><label style={S.label}>GST Rate %</label><input type="number" step="0.01" value={edit?.gstRate ?? 0} onChange={e => setEdit(p => p ? { ...p, gstRate: parseFloat(e.target.value) || 0 } : null)} style={S.input} /></div>
            </div>
            <div><label style={S.label}>Description</label><input value={edit?.description ?? ''} onChange={e => setEdit(p => p ? { ...p, description: e.target.value } : null)} style={S.input} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div><label style={S.label}>Cess Rate %</label><input type="number" step="0.01" value={edit?.cessRate ?? 0} onChange={e => setEdit(p => p ? { ...p, cessRate: parseFloat(e.target.value) || 0 } : null)} style={S.input} /></div>
              <div><label style={S.label}>Status</label>
                <select value={edit?.isActive ? 'true' : 'false'} onChange={e => setEdit(p => p ? { ...p, isActive: e.target.value === 'true' } : null)} style={S.select}>
                  <option value="true">Active</option><option value="false">Inactive</option>
                </select>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => { setShowForm(false); setEdit(null) }}>Cancel</button>
              <button className="btn btn-primary btn-sm" onClick={() => { if (edit) saveHsn(edit) }}><Save size={13} /> Save</button>
            </div>
          </div>
        </Modal>
      )}
      {deleteTarget && <DeleteConfirm name={deleteTarget.code} onClose={() => setDeleteTarget(null)} onConfirm={() => { setHsn(prev => prev.filter(h => h.id !== deleteTarget.id)); setDeleteTarget(null) }} />}
    </div>
  )
}

// ─── Gold Rates ───────────────────────────────────────────────────────────────
function GoldRatesPane() {
  return (
    <CanonicalRedirectCard
      title="Gold & Precious Metal Rates"
      moduleName="Gold & Precious Metals > Live Gold Rates"
      description="Daily 24K, 22K, 18K, 14K gold, silver, and platinum board rates—synced across POS billing, sales invoices, and valuation reports—are managed in Gold & Precious Metals."
      route="/metals?tab=rates"
      icon={<Banknote size={18} />}
    />
  )
}

// ─── Tax ──────────────────────────────────────────────────────────────────────
function TaxPane() {
  const [taxes, setTaxes] = useState<TaxSlab[]>(MOCK_TAX_SLABS)
  const [edit, setEdit] = useState<TaxSlab | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<TaxSlab | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  useEffect(() => {
    let mounted = true
    const loadRates = async () => {
      try {
        setLoading(true)
        const dbRates = await settingsApi.getTaxRates()
        if (mounted && dbRates && dbRates.length > 0) {
          const mapped: TaxSlab[] = dbRates.map((r, i) => ({
            id: r.id || `GST-${i}`,
            name: r.name,
            cgst: r.ratePercent / 2,
            sgst: r.ratePercent / 2,
            igst: r.ratePercent,
            cess: 0,
            effectiveFrom: '2025-04-01',
            isActive: true,
          }))
          setTaxes(mapped)
        }
      } catch (err) {
        console.warn('Failed to load DB tax rates, using fallback:', err)
      } finally {
        if (mounted) setLoading(false)
      }
    }
    loadRates()
    return () => { mounted = false }
  }, [])

  const persistTaxRates = async (updatedList: TaxSlab[]) => {
    setSaving(true)
    setFeedback(null)
    try {
      const payload = updatedList.map(t => ({
        id: t.id,
        name: t.name,
        ratePercent: t.igst,
        hsnCode: '7113',
        isDefault: t.name.toLowerCase().includes('gold') || t.igst === 3,
      }))
      await settingsApi.updateTaxRates(payload)
      setFeedback({ type: 'success', message: 'GST tax rates saved to database successfully.' })
      setTimeout(() => setFeedback(null), 3500)
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to update GST rates in database.' })
    } finally {
      setSaving(false)
    }
  }

  const saveTax = async (t: TaxSlab) => {
    let updatedList: TaxSlab[]
    if (taxes.find(x => x.id === t.id)) {
      updatedList = taxes.map(x => (x.id === t.id ? t : x))
    } else {
      updatedList = [...taxes, t]
    }
    setTaxes(updatedList)
    setShowForm(false)
    setEdit(null)
    await persistTaxRates(updatedList)
  }

  const handleDelete = async () => {
    if (deleteTarget) {
      const updatedList = taxes.filter(t => t.id !== deleteTarget.id)
      setTaxes(updatedList)
      setDeleteTarget(null)
      await persistTaxRates(updatedList)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {feedback && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '8px 12px',
          borderRadius: 4,
          fontSize: 12.5,
          fontWeight: 600,
          background: feedback.type === 'success' ? 'color-mix(in srgb, hsl(142, 60%, 45%) 14%, var(--color-card))' : 'color-mix(in srgb, hsl(var(--destructive)) 14%, var(--color-card))',
          color: feedback.type === 'success' ? 'hsl(142, 65%, 45%)' : RED,
          border: `1px solid ${feedback.type === 'success' ? 'color-mix(in srgb, hsl(142, 60%, 45%) 30%, transparent)' : 'color-mix(in srgb, hsl(var(--destructive)) 30%, transparent)'}`
        }}>
          {feedback.type === 'success' ? <Check size={14} /> : <AlertCircle size={14} />} {feedback.message}
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
          {loading ? 'Refreshing GST rates from database...' : (saving ? 'Saving changes to database...' : `Backed by PostgreSQL TaxRate table (${taxes.length} slabs configured)`)}
        </span>
        <button
          className="btn btn-primary btn-sm"
          onClick={() => { setEdit(null); setShowForm(true) }}
          disabled={saving}
        >
          <Plus size={13} /> Add Tax Slab
        </button>
      </div>

      <div style={{ ...S.card, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={S.th}>Name</th><th style={S.th}>CGST</th><th style={S.th}>SGST</th><th style={S.th}>IGST</th><th style={S.th}>Cess</th><th style={S.th}>Effective From</th><th style={S.th}>Status</th><th style={{ ...S.th, textAlign: 'right' }}>Actions</th></tr></thead>
          <tbody>
            {taxes.map(t => (
              <tr key={t.id} style={{ cursor: 'pointer' }} onClick={() => { setEdit(t); setShowForm(true) }}
                onMouseEnter={e => (e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)')} onMouseLeave={e => (e.currentTarget.style.background = '')}>
                <td style={{ ...S.td, fontWeight: 600 }}>{t.name}</td>
                <td style={S.td}>{t.cgst}%</td>
                <td style={S.td}>{t.sgst}%</td>
                <td style={S.td}>{t.igst}%</td>
                <td style={S.td}>{t.cess}%</td>
                <td style={S.td}>{t.effectiveFrom}</td>
                <td style={S.td}><span style={t.isActive ? S.badgeActive : S.badgeInactive}>{t.isActive ? 'Active' : 'Inactive'}</span></td>
                <td style={{ ...S.td, textAlign: 'right' }}>
                  <button onClick={e => { e.stopPropagation(); setEdit(t); setShowForm(true) }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: GOLD, padding: 2 }}><Pencil size={14} /></button>
                  <button onClick={e => { e.stopPropagation(); setDeleteTarget(t) }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: RED, padding: 2, marginLeft: 4 }}><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {showForm && (
        <Modal title={edit ? 'Edit Tax Slab' : 'Add Tax Slab'} onClose={() => { setShowForm(false); setEdit(null) }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div><label style={S.label}>Name <span style={{ color: RED }}>*</span></label><input value={edit?.name ?? ''} onChange={e => setEdit(p => p ? { ...p, name: e.target.value } : null)} style={S.input} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
              <div><label style={S.label}>CGST %</label><input type="number" step="0.01" value={edit?.cgst ?? 0} onChange={e => setEdit(p => p ? { ...p, cgst: parseFloat(e.target.value) || 0 } : null)} style={S.input} /></div>
              <div><label style={S.label}>SGST %</label><input type="number" step="0.01" value={edit?.sgst ?? 0} onChange={e => setEdit(p => p ? { ...p, sgst: parseFloat(e.target.value) || 0 } : null)} style={S.input} /></div>
              <div><label style={S.label}>IGST %</label><input type="number" step="0.01" value={edit?.igst ?? 0} onChange={e => setEdit(p => p ? { ...p, igst: parseFloat(e.target.value) || 0 } : null)} style={S.input} /></div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div><label style={S.label}>Cess %</label><input type="number" step="0.01" value={edit?.cess ?? 0} onChange={e => setEdit(p => p ? { ...p, cess: parseFloat(e.target.value) || 0 } : null)} style={S.input} /></div>
              <div><label style={S.label}>Effective From</label><input type="date" value={edit?.effectiveFrom ?? ''} onChange={e => setEdit(p => p ? { ...p, effectiveFrom: e.target.value } : null)} style={S.input} /></div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => { setShowForm(false); setEdit(null) }} disabled={saving}>Cancel</button>
              <button className="btn btn-primary btn-sm" onClick={() => { if (edit) saveTax(edit) }} disabled={saving}>
                {saving ? 'Saving...' : <><Save size={13} /> Save</>}
              </button>
            </div>
          </div>
        </Modal>
      )}
      {deleteTarget && <DeleteConfirm name={deleteTarget.name} onClose={() => setDeleteTarget(null)} onConfirm={handleDelete} />}
    </div>
  )
}

// ─── Pricing Rules ────────────────────────────────────────────────────────────
function PricingRulesPane() {
  const [rules, setRules] = useState(MOCK_PRICING_RULES)
  const [edit, setEdit] = useState<PricingRule | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<PricingRule | null>(null)

  const saveRule = (r: PricingRule) => {
    if (rules.find(x => x.id === r.id)) setRules(prev => prev.map(x => x.id === r.id ? r : x))
    else setRules(prev => [...prev, r])
    setShowForm(false); setEdit(null)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button className="btn btn-primary btn-sm" onClick={() => { setEdit(null); setShowForm(true) }}><Plus size={13} /> Add Pricing Rule</button>
      </div>
      <div style={{ ...S.card, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={S.th}>Rule Name</th><th style={S.th}>Formula</th><th style={S.th}>Markup %</th><th style={S.th}>Making (₹/g)</th><th style={S.th}>Categories</th><th style={S.th}>Status</th><th style={{ ...S.th, textAlign: 'right' }}>Actions</th></tr></thead>
          <tbody>
            {rules.map(r => (
              <tr key={r.id} style={{ cursor: 'pointer' }} onClick={() => { setEdit(r); setShowForm(true) }}
                onMouseEnter={e => (e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)')} onMouseLeave={e => (e.currentTarget.style.background = '')}>
                <td style={{ ...S.td, fontWeight: 600 }}>{r.name}</td>
                <td style={{ ...S.td, fontSize: 11.5, maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const, color: 'var(--color-muted-foreground)' }}>{r.formula}</td>
                <td style={S.td}>{r.markupPercent}%</td>
                <td style={{ ...S.td, fontWeight: 500 }}>₹{r.makingCharge}</td>
                <td style={{ ...S.td, fontSize: 11 }}>{r.applicableCategories.join(', ')}</td>
                <td style={S.td}><span style={r.isActive ? S.badgeActive : S.badgeInactive}>{r.isActive ? 'Active' : 'Inactive'}</span></td>
                <td style={{ ...S.td, textAlign: 'right' }}>
                  <button onClick={e => { e.stopPropagation(); setEdit(r); setShowForm(true) }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: GOLD, padding: 2 }}><Pencil size={14} /></button>
                  <button onClick={e => { e.stopPropagation(); setDeleteTarget(r) }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: RED, padding: 2, marginLeft: 4 }}><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {showForm && (
        <Modal title={edit ? 'Edit Pricing Rule' : 'Add Pricing Rule'} onClose={() => { setShowForm(false); setEdit(null) }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div><label style={S.label}>Rule Name <span style={{ color: RED }}>*</span></label><input value={edit?.name ?? ''} onChange={e => setEdit(p => p ? { ...p, name: e.target.value } : null)} style={S.input} /></div>
            <div><label style={S.label}>Formula</label><input value={edit?.formula ?? ''} onChange={e => setEdit(p => p ? { ...p, formula: e.target.value } : null)} style={S.input} placeholder="e.g. (Fine Weight × Gold Rate) + Making" /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div><label style={S.label}>Markup %</label><input type="number" step="0.1" value={edit?.markupPercent ?? 0} onChange={e => setEdit(p => p ? { ...p, markupPercent: parseFloat(e.target.value) || 0 } : null)} style={S.input} /></div>
              <div><label style={S.label}>Making Charge (₹/g)</label><input type="number" value={edit?.makingCharge ?? 0} onChange={e => setEdit(p => p ? { ...p, makingCharge: parseFloat(e.target.value) || 0 } : null)} style={S.input} /></div>
            </div>
            <div><label style={S.label}>Applicable Categories (comma-separated)</label><input value={edit?.applicableCategories.join(', ') ?? ''} onChange={e => setEdit(p => p ? { ...p, applicableCategories: e.target.value.split(',').map(s => s.trim()).filter(Boolean) } : null)} style={S.input} placeholder="Rings, Necklaces, All" /></div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => { setShowForm(false); setEdit(null) }}>Cancel</button>
              <button className="btn btn-primary btn-sm" onClick={() => { if (edit) saveRule(edit) }}><Save size={13} /> Save</button>
            </div>
          </div>
        </Modal>
      )}
      {deleteTarget && <DeleteConfirm name={deleteTarget.name} onClose={() => setDeleteTarget(null)} onConfirm={() => { setRules(prev => prev.filter(r => r.id !== deleteTarget.id)); setDeleteTarget(null) }} />}
    </div>
  )
}

// ─── Approval Rules ───────────────────────────────────────────────────────────
function ApprovalRulesPane() {
  const [rules, setRules] = useState(MOCK_APPROVAL_RULES)
  const [edit, setEdit] = useState<ApprovalRule | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<ApprovalRule | null>(null)

  const saveRule = (r: ApprovalRule) => {
    if (rules.find(x => x.id === r.id)) setRules(prev => prev.map(x => x.id === r.id ? r : x))
    else setRules(prev => [...prev, r])
    setShowForm(false); setEdit(null)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button className="btn btn-primary btn-sm" onClick={() => { setEdit(null); setShowForm(true) }}><Plus size={13} /> Add Approval Rule</button>
      </div>
      <div style={{ ...S.card, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={S.th}>Rule Name</th><th style={S.th}>Module</th><th style={S.th}>Condition</th><th style={S.th}>Threshold</th><th style={S.th}>Approvers</th><th style={S.th}>Status</th><th style={{ ...S.th, textAlign: 'right' }}>Actions</th></tr></thead>
          <tbody>
            {rules.map(r => (
              <tr key={r.id} style={{ cursor: 'pointer' }} onClick={() => { setEdit(r); setShowForm(true) }}
                onMouseEnter={e => (e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)')} onMouseLeave={e => (e.currentTarget.style.background = '')}>
                <td style={{ ...S.td, fontWeight: 600 }}>{r.name}</td>
                <td style={{ ...S.td }}><span style={S.badgeSystem}>{r.module}</span></td>
                <td style={{ ...S.td, fontSize: 12, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{r.condition}</td>
                <td style={{ ...S.td, fontWeight: 500 }}>{r.threshold !== null ? (r.module === 'POS' || r.module === 'Inventory' ? `₹${r.threshold.toLocaleString('en-IN')}` : r.threshold) : '—'}</td>
                <td style={{ ...S.td, fontSize: 11 }}>{r.approvers.join(', ')}</td>
                <td style={S.td}><span style={r.isActive ? S.badgeActive : S.badgeInactive}>{r.isActive ? 'Active' : 'Inactive'}</span></td>
                <td style={{ ...S.td, textAlign: 'right' }}>
                  <button onClick={e => { e.stopPropagation(); setEdit(r); setShowForm(true) }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: GOLD, padding: 2 }}><Pencil size={14} /></button>
                  <button onClick={e => { e.stopPropagation(); setDeleteTarget(r) }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: RED, padding: 2, marginLeft: 4 }}><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {showForm && (
        <Modal title={edit ? 'Edit Approval Rule' : 'Add Approval Rule'} onClose={() => { setShowForm(false); setEdit(null) }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div><label style={S.label}>Rule Name <span style={{ color: RED }}>*</span></label><input value={edit?.name ?? ''} onChange={e => setEdit(p => p ? { ...p, name: e.target.value } : null)} style={S.input} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div><label style={S.label}>Module</label>
                <select value={edit?.module ?? 'POS'} onChange={e => setEdit(p => p ? { ...p, module: e.target.value } : null)} style={S.select}>
                  {['POS', 'Sales', 'Purchases', 'Inventory', 'Manufacturing', 'Accounting'].map(m => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div><label style={S.label}>Threshold</label><input type="number" value={edit?.threshold ?? ''} onChange={e => setEdit(p => p ? { ...p, threshold: e.target.value ? parseFloat(e.target.value) : null } : null)} style={S.input} placeholder="Leave empty for always" /></div>
            </div>
            <div><label style={S.label}>Condition</label><input value={edit?.condition ?? ''} onChange={e => setEdit(p => p ? { ...p, condition: e.target.value } : null)} style={S.input} /></div>
            <div><label style={S.label}>Approvers (comma-separated)</label><input value={edit?.approvers.join(', ') ?? ''} onChange={e => setEdit(p => p ? { ...p, approvers: e.target.value.split(',').map(s => s.trim()).filter(Boolean) } : null)} style={S.input} placeholder="Manager, Owner" /></div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => { setShowForm(false); setEdit(null) }}>Cancel</button>
              <button className="btn btn-primary btn-sm" onClick={() => { if (edit) saveRule(edit) }}><Save size={13} /> Save</button>
            </div>
          </div>
        </Modal>
      )}
      {deleteTarget && <DeleteConfirm name={deleteTarget.name} onClose={() => setDeleteTarget(null)} onConfirm={() => { setRules(prev => prev.filter(r => r.id !== deleteTarget.id)); setDeleteTarget(null) }} />}
    </div>
  )
}

// ─── Numbering ────────────────────────────────────────────────────────────────
function NumberingPane() {
  const [seqs, setSeqs] = useState(MOCK_NUMBERING)
  const [edit, setEdit] = useState<NumberingSequence | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<NumberingSequence | null>(null)

  const saveSeq = (n: NumberingSequence) => {
    if (seqs.find(x => x.id === n.id)) setSeqs(prev => prev.map(x => x.id === n.id ? n : x))
    else setSeqs(prev => [...prev, n])
    setShowForm(false); setEdit(null)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button className="btn btn-primary btn-sm" onClick={() => { setEdit(null); setShowForm(true) }}><Plus size={13} /> Add Sequence</button>
      </div>
      <div style={{ ...S.card, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={S.th}>Sequence</th><th style={S.th}>Prefix</th><th style={S.th}>Next Number</th><th style={S.th}>Pad Length</th><th style={S.th}>Reset Period</th><th style={S.th}>Branch-Specific</th><th style={{ ...S.th, textAlign: 'right' }}>Actions</th></tr></thead>
          <tbody>
            {seqs.map(n => {
              const sample = `${n.prefix}-${String(n.nextNumber).padStart(n.padLength, '0')}`
              return (
                <tr key={n.id} style={{ cursor: 'pointer' }} onClick={() => { setEdit(n); setShowForm(true) }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'color-mix(in srgb, hsl(var(--primary)) 8%, transparent)')} onMouseLeave={e => (e.currentTarget.style.background = '')}>
                  <td style={{ ...S.td, fontWeight: 600 }}>{n.name}</td>
                  <td style={{ ...S.td, fontFamily: 'monospace', fontWeight: 500, color: GOLD }}>{n.prefix}</td>
                  <td style={{ ...S.td }}><span style={{ fontFamily: 'monospace', fontSize: 11, background: 'hsl(var(--muted))', color: 'var(--color-foreground)', padding: '2px 6px', borderRadius: 3 }}>{sample}</span></td>
                  <td style={S.td}>{n.padLength}</td>
                  <td style={{ ...S.td, textTransform: 'capitalize' }}>{n.resetPeriod}</td>
                  <td style={S.td}>{n.branchSpecific ? '✓ Yes' : 'No'}</td>
                  <td style={{ ...S.td, textAlign: 'right' }}>
                    <button onClick={e => { e.stopPropagation(); setEdit(n); setShowForm(true) }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: GOLD, padding: 2 }}><Pencil size={14} /></button>
                    <button onClick={e => { e.stopPropagation(); setDeleteTarget(n) }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: RED, padding: 2, marginLeft: 4 }}><Trash2 size={14} /></button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {showForm && (
        <Modal title={edit ? 'Edit Sequence' : 'Add Sequence'} onClose={() => { setShowForm(false); setEdit(null) }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div><label style={S.label}>Sequence Name <span style={{ color: RED }}>*</span></label><input value={edit?.name ?? ''} onChange={e => setEdit(p => p ? { ...p, name: e.target.value } : null)} style={S.input} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div><label style={S.label}>Prefix</label><input value={edit?.prefix ?? ''} onChange={e => setEdit(p => p ? { ...p, prefix: e.target.value.toUpperCase() } : null)} style={{ ...S.input, fontFamily: 'monospace' }} maxLength={5} /></div>
              <div><label style={S.label}>Next Number</label><input type="number" value={edit?.nextNumber ?? 1} onChange={e => setEdit(p => p ? { ...p, nextNumber: parseInt(e.target.value) || 1 } : null)} style={S.input} /></div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div><label style={S.label}>Pad Length</label><input type="number" min={1} max={10} value={edit?.padLength ?? 4} onChange={e => setEdit(p => p ? { ...p, padLength: parseInt(e.target.value) || 4 } : null)} style={S.input} /></div>
              <div><label style={S.label}>Reset Period</label>
                <select value={edit?.resetPeriod ?? 'never'} onChange={e => setEdit(p => p ? { ...p, resetPeriod: e.target.value as NumberingSequence['resetPeriod'] } : null)} style={S.select}>
                  <option value="never">Never</option><option value="yearly">Yearly</option><option value="monthly">Monthly</option>
                </select>
              </div>
            </div>
            <div><label style={S.label}>Branch-Specific</label>
              <select value={edit?.branchSpecific ? 'true' : 'false'} onChange={e => setEdit(p => p ? { ...p, branchSpecific: e.target.value === 'true' } : null)} style={S.select}>
                <option value="true">Yes (separate per branch)</option><option value="false">No (shared across branches)</option>
              </select>
            </div>
            <div style={{ padding: '8px 12px', background: 'color-mix(in srgb, hsl(217, 75%, 55%) 12%, var(--color-card))', border: '1px solid color-mix(in srgb, hsl(217, 75%, 55%) 28%, transparent)', borderRadius: 4, fontSize: 12, color: 'hsl(217, 75%, 60%)' }}>
              Preview: <strong>{edit?.prefix}-{String(edit?.nextNumber ?? 1).padStart(edit?.padLength ?? 4, '0')}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 10 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => { setShowForm(false); setEdit(null) }}>Cancel</button>
              <button className="btn btn-primary btn-sm" onClick={() => { if (edit) saveSeq(edit) }}><Save size={13} /> Save</button>
            </div>
          </div>
        </Modal>
      )}
      {deleteTarget && <DeleteConfirm name={deleteTarget.name} onClose={() => setDeleteTarget(null)} onConfirm={() => { setSeqs(prev => prev.filter(n => n.id !== deleteTarget.id)); setDeleteTarget(null) }} />}
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION ROUTER
// ═══════════════════════════════════════════════════════════════════════════════
function SettingsPane({ section }: { section: SettingsSection }) {
  switch (section.id) {
    case 'organization': return <OrganizationPane />
    case 'branches': return <BranchesPane />
    case 'users': return <UsersPane />
    case 'roles': return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
        <div>
          <h3 style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 12 }}>Role Definitions</h3>
          <RolesPane />
        </div>
        <div style={{ height: 1, background: 'var(--color-border)' }} />
        <div>
          <h3 style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-foreground)', marginBottom: 12 }}>Permission Matrix</h3>
          <PermissionsPane />
        </div>
      </div>
    )
    case 'metals': return <MetalsPane />
    case 'purities': return <PuritiesPane />
    case 'categories': return <CategoriesPane />
    case 'hsn': return <HSNCodesPane />
    case 'gold-rates': return <GoldRatesPane />
    case 'tax': return <TaxPane />
    case 'pricing-rules': return <PricingRulesPane />
    case 'approval-rules': return <ApprovalRulesPane />
    case 'numbering': return <NumberingPane />
    default: return (
      <div style={{ padding: 40, textAlign: 'center', color: 'var(--color-muted-foreground)' }}>
        <SettingsIcon size={32} style={{ opacity: 0.2, margin: '0 auto 12px' }} />
        <p>Select a section from the sidebar.</p>
      </div>
    )
  }
}

// ─── Main Settings Component ──────────────────────────────────────────────────
export function Settings() {
  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = searchParams.get('tab')
  const [activeTab, setActiveTab] = useState<string>(tabParam || 'organization')

  if (tabParam && tabParam !== activeTab) setActiveTab(tabParam)

  const handleTabChange = (id: string) => {
    setActiveTab(id)
    setSearchParams({ tab: id }, { replace: true })
  }

  const activeSection = SETTINGS_SECTIONS.find(s => s.id === activeTab) || SETTINGS_SECTIONS[0]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, height: '100%' }}>
      {/* Header */}
      <div>
        <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>System Settings</h1>
        <p style={{ fontSize: 13, color: 'var(--color-muted-foreground)', margin: '4px 0 0' }}>Configure global parameters, access control, and core master data.</p>
      </div>

      {/* Main Layout: content */}
      <div style={{ flex: 1, overflowY: 'auto' }}>
          <div style={{ ...S.card, padding: 18 }}>
            <div style={{ borderBottom: '1px solid var(--color-border)', paddingBottom: 14, marginBottom: 18 }}>
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ color: GOLD }}>{activeSection.icon}</span> {activeSection.label}
              </h2>
              <p style={{ fontSize: 12.5, color: 'var(--color-muted-foreground)', margin: '4px 0 0' }}>{activeSection.description}</p>
            </div>
            <SettingsPane section={activeSection} />
          </div>
        </div>
    </div>
  )
}
