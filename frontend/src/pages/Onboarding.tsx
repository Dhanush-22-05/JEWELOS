import { useEffect, useState, useMemo } from 'react'
import { useParams } from 'react-router-dom'
import {
  Search,
  RotateCcw,
  UserPlus,
  Users,
  Shield,
  Building2,
  Mail,
  Clock,
  Ban,
  CheckCircle2,
  AlertCircle,
  FileText,
  Loader2,
  Eye,
  Download,
  Check,
  X,
  AlertTriangle,
  Upload,
} from 'lucide-react'
import { apiClient } from '@/api/apiClient'
import { supabase } from '@/lib/supabase'

export type DocumentType = 'PASSPORT_PHOTO' | 'AADHAAR_FRONT' | 'AADHAAR_BACK' | 'PAN_FRONT' | 'PAN_BACK' | 'BANK_BOOK'

export type StoredDocument = {
  id: string
  documentType: DocumentType
  fileName: string
  fileSize: number
  mimeType: string
  status: 'PENDING' | 'VERIFIED' | 'REJECTED'
  rejectionReason: string | null
  uploadedAt: string
  verifiedAt: string | null
}

export const MANDATORY_DOCUMENT_TYPES = [
  { type: 'PASSPORT_PHOTO' as const, name: 'Passport Size Photograph', description: 'Recent clear colour photograph' },
  { type: 'AADHAAR_FRONT' as const, name: 'Aadhaar Card (Front)', description: 'Government identity card front page' },
  { type: 'AADHAAR_BACK' as const, name: 'Aadhaar Card (Back)', description: 'Government identity card back page' },
  { type: 'PAN_FRONT' as const, name: 'PAN Card (Front)', description: 'Tax identity card front page' },
  { type: 'PAN_BACK' as const, name: 'PAN Card (Back)', description: 'Tax identity card back page' },
  { type: 'BANK_BOOK' as const, name: 'Bank Passbook / Cheque', description: 'Bank proof showing account number and IFSC' },
]

type FormType = 'employee' | 'watchman' | 'manager' | 'admin'
type Invite = {
  formType: FormType
  company: string
  branch: string
  branchId: string
  role: { code: string; name: string }
  candidateName?: string
  candidateEmail?: string
  expiresAt: string
}
type EmploymentField = { key: string; label: string; placeholder: string }

const formConfig: Record<FormType, { title: string; description: string; fields: EmploymentField[] }> = {
  employee: {
    title: 'Employee application',
    description: 'Tell us about your relevant experience, skills, and availability.',
    fields: [
      { key: 'experience', label: 'Relevant experience or training', placeholder: 'Include relevant work or training, or enter None.' },
      { key: 'skills', label: 'Relevant skills', placeholder: 'List skills relevant to this position.' },
      { key: 'availability', label: 'Availability', placeholder: 'When could you start?' },
    ],
  },
  watchman: {
    title: 'Watchman application',
    description: 'Tell us about your security experience and preferred shifts.',
    fields: [
      { key: 'securityExperience', label: 'Security experience or training', placeholder: 'Include relevant work or training, or enter None.' },
      { key: 'shiftPreference', label: 'Preferred shift', placeholder: 'For example, day, night, or rotating.' },
      { key: 'availability', label: 'Availability', placeholder: 'When could you start?' },
    ],
  },
  manager: {
    title: 'Manager application',
    description: 'Tell us about your branch, retail, or team management experience.',
    fields: [
      { key: 'managementExperience', label: 'Management experience', placeholder: 'Describe relevant management experience, or enter None.' },
      { key: 'teamSize', label: 'Team size managed', placeholder: 'Enter a number or None.' },
      { key: 'availability', label: 'Availability', placeholder: 'When could you start?' },
    ],
  },
  admin: {
    title: 'Administrator application',
    description: 'Tell us about your operations and systems experience.',
    fields: [
      { key: 'administrativeExperience', label: 'Administrative experience', placeholder: 'Describe relevant experience, or enter None.' },
      { key: 'systemsExperience', label: 'Business systems experience', placeholder: 'Include ERP or finance systems experience, or enter None.' },
      { key: 'availability', label: 'Availability', placeholder: 'When could you start?' },
    ],
  },
}

import { BASE_URL } from '@/api/apiClient'

const shell: React.CSSProperties = { minHeight: '100vh', background: 'var(--background)', padding: 24, display: 'grid', placeItems: 'center' }
const card: React.CSSProperties = { width: 'min(720px, 100%)', background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 16, padding: 28, boxShadow: '0 12px 36px #0001' }
const fieldStyle: React.CSSProperties = { display: 'grid', gap: 7, marginBottom: 16 }
const apiBase = BASE_URL

function messageFrom(response: Response, fallback: string) {
  return response.json().then((body: { message?: string }) => body.message || fallback).catch(() => fallback)
}

function useOnboardingLink() {
  const [link] = useState(() => {
    const query = new URLSearchParams(window.location.search)
    const rawInvite = query.get('invite')
    const rawCorrection = query.get('correction')
    if (rawInvite) {
      try { sessionStorage.setItem('jewelos_onboarding_invite', rawInvite) } catch {}
    }
    if (rawCorrection) {
      try { sessionStorage.setItem('jewelos_onboarding_correction', rawCorrection) } catch {}
    }
    const invite = rawInvite || (() => { try { return sessionStorage.getItem('jewelos_onboarding_invite') || '' } catch { return '' } })()
    const correction = rawCorrection || (() => { try { return sessionStorage.getItem('jewelos_onboarding_correction') || '' } catch { return '' } })()
    return { invite, correction }
  })
  return link
}

export function Onboarding({ formTypeOverride }: { formTypeOverride?: FormType } = {}) {
  const { formType: routeType = '', token = '' } = useParams<{ formType?: string; token?: string }>()
  const pathParts = window.location.pathname.split('/').filter(Boolean)
  const lastSegment = (pathParts[pathParts.length - 1] || '').toLowerCase()
  const candidateType = formTypeOverride || routeType || (lastSegment in formConfig ? lastSegment : '') || (token && token in formConfig ? token : '')
  const formType = (candidateType in formConfig ? candidateType : '') as FormType | ''
  const link = useOnboardingLink()
  const [invite, setInvite] = useState<Invite | null>(null)
  const [form, setForm] = useState<Record<string, string>>({ name: '', email: '', phone: '', address: '', emergencyContactName: '', emergencyContactPhone: '' })
  const [details, setDetails] = useState<Record<string, string>>({})
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [branchConfirmed, setBranchConfirmed] = useState(false)
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [uploadedDocs, setUploadedDocs] = useState<StoredDocument[]>([])
  const [uploadingDocType, setUploadingDocType] = useState<string | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)

  const handleCandidateUpload = async (docType: string, file: File) => {
    if (!invite || !formType || !link.invite) return
    if (file.size > 5 * 1024 * 1024) {
      setUploadError('File size must not exceed 5MB.')
      return
    }
    setUploadingDocType(docType)
    setUploadError(null)
    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('documentType', docType)
      const endpoint = `${apiBase}/onboarding/public/${formType}/${encodeURIComponent(link.invite)}/documents`
      const res = await fetch(endpoint, {
        method: 'POST',
        body: formData,
      })
      if (!res.ok) {
        throw new Error(await messageFrom(res, 'File upload failed.'))
      }
      const uploaded = await res.json() as StoredDocument
      setUploadedDocs(prev => [...prev.filter(d => d.documentType !== docType), uploaded])
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'File upload failed.')
    } finally {
      setUploadingDocType(null)
    }
  }

  useEffect(() => {
    let active = true
    if (!formType || (!link.invite && !link.correction)) {
      setError('This application link is missing or invalid.')
      setLoading(false)
      return () => { active = false }
    }
    const endpoint = link.correction
      ? apiBase + '/onboarding/public/corrections/' + encodeURIComponent(link.correction)
      : apiBase + '/onboarding/public/' + formType + '/' + encodeURIComponent(link.invite)
    void fetch(endpoint, { cache: 'no-store' }).then(async response => {
      if (!response.ok) throw new Error(await messageFrom(response, 'This application link is expired or unavailable.'))
      const result = await response.json() as Invite & Partial<typeof form> & { employmentDetails?: Record<string, string>; candidateName?: string; candidateEmail?: string }
      if (result.formType !== formType) throw new Error('This link is for a different role form.')
      if (active) {
        setInvite({
          formType,
          company: result.company,
          branch: result.branch,
          branchId: result.branchId,
          role: result.role,
          candidateName: result.candidateName,
          candidateEmail: result.candidateEmail,
          expiresAt: result.expiresAt,
        })
        setForm(current => ({
          ...current,
          name: result.candidateName || result.name || current.name,
          email: result.candidateEmail || result.email || current.email,
          ...(link.correction ? Object.fromEntries(Object.keys(current).map(key => [key, result[key as keyof typeof result] ?? ''])) : {}),
        }))
        if (link.correction) {
          setDetails(result.employmentDetails ?? {})
        }
      }
    }).catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : 'This application link is unavailable.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [formType, link.correction, link.invite])

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    if (!branchConfirmed || !consent) { setError('Confirm the branch and privacy notice before submitting.'); return }
    if (!link.correction) {
      if (password.length < 12) { setError('Password must be at least 12 characters.'); return }
      if (password !== confirmPassword) { setError('Passwords do not match.'); return }
    }
    setBusy(true)
    try {
      const endpoint = link.correction
        ? apiBase + '/onboarding/public/corrections/' + encodeURIComponent(link.correction)
        : apiBase + '/onboarding/public/' + formType + '/' + encodeURIComponent(link.invite) + '/applications'
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          ...(link.correction ? {} : { password, confirmPassword }),
          employmentDetails: { ...details, documents: uploadedDocs },
          documents: uploadedDocs,
          branchConfirmed,
          consent,
        }),
      })
      if (!response.ok) throw new Error(await messageFrom(response, 'Your application could not be submitted.'))
      setMessage(link.correction ? 'Your corrections were submitted for review.' : 'Your application was received and is pending review. Once approved, you can log in with your email and password.')
      setInvite(null)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Your application could not be submitted.')
    } finally { setBusy(false) }
  }

  if (loading || !invite || !formType) return <main style={shell}><section style={card}>
    <h1 style={{ marginTop: 0 }}>JewelOS hiring</h1>
    {message ? <p role="status">{message}</p> : loading ? <p>Loading application…</p> : <p>{error || 'This application link is unavailable.'}</p>}
    {error && message && <p role="alert" style={{ color: '#b42318' }}>{error}</p>}
  </section></main>

  const config = formConfig[formType]
  return <main style={shell}><form style={card} onSubmit={submit}>
    <h1 style={{ marginTop: 0 }}>{config.title}</h1>
    <p>{config.description}</p>
    <p><strong>Company:</strong> {invite.company} &nbsp; <strong>Branch:</strong> {invite.branch}</p>
    <p><strong>Invited position:</strong> {invite.role.name}</p>
    <p style={{ color: 'var(--color-muted-foreground)' }}>
      We collect your name, email, phone number, and role related application details for hiring. We do not request Aadhaar, PAN, photographs, or camera capture in this form. Application details are scheduled for deletion after 30 days. Identity checks remain pending manual verification.
    </p>
    <label style={fieldStyle}>Full name<input required minLength={2} maxLength={120} autoComplete="name" value={form.name} onChange={event => setForm(current => ({ ...current, name: event.target.value }))} /></label>
    <label style={fieldStyle}>Login email<input required type="email" maxLength={254} autoComplete="email" value={form.email} onChange={event => setForm(current => ({ ...current, email: event.target.value }))} /></label>
    <label style={fieldStyle}>Phone number<input required type="tel" minLength={7} maxLength={32} autoComplete="tel" value={form.phone} onChange={event => setForm(current => ({ ...current, phone: event.target.value }))} /></label>

    {!link.correction && (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14, margin: '8px 0 16px' }}>
        <label style={fieldStyle}>
          Create account password * (min 12 characters)
          <input
            required
            type="password"
            minLength={12}
            maxLength={72}
            autoComplete="new-password"
            placeholder="At least 12 characters"
            value={password}
            onChange={event => setPassword(event.target.value)}
          />
        </label>
        <label style={fieldStyle}>
          Confirm account password *
          <input
            required
            type="password"
            minLength={12}
            maxLength={72}
            autoComplete="new-password"
            placeholder="Re-enter password"
            value={confirmPassword}
            onChange={event => setConfirmPassword(event.target.value)}
          />
        </label>
      </div>
    )}

    {config.fields.map(item => <label style={fieldStyle} key={item.key}>{item.label}<textarea required maxLength={500} rows={3} placeholder={item.placeholder} value={details[item.key] ?? ''} onChange={event => setDetails(current => ({ ...current, [item.key]: event.target.value }))} /></label>)}
    <label style={fieldStyle}>Address (optional)<textarea maxLength={500} rows={2} autoComplete="street-address" value={form.address} onChange={event => setForm(current => ({ ...current, address: event.target.value }))} /></label>

    {!link.correction && (
      <div style={{ margin: '14px 0', borderTop: '1px solid var(--color-border)', paddingTop: 14 }}>
        <h3 style={{ fontSize: 13.5, fontWeight: 700, margin: '0 0 4px', color: 'var(--color-foreground)' }}>
          Required Verification Documents (6 Mandatory Documents)
        </h3>
        <p style={{ fontSize: 11, color: 'var(--color-muted-foreground)', margin: '0 0 10px' }}>
          Upload clear JPG, PNG, or PDF copies (max 5MB each) of your identification documents.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10 }}>
          {MANDATORY_DOCUMENT_TYPES.map(docMeta => {
            const existing = uploadedDocs.find(d => d.documentType === docMeta.type)
            const isUploading = uploadingDocType === docMeta.type
            return (
              <div
                key={docMeta.type}
                style={{
                  border: existing ? '1px solid hsl(142,60%,45%)' : '1px dashed var(--color-border)',
                  borderRadius: 6,
                  padding: 10,
                  background: existing ? 'color-mix(in srgb, hsl(142,60%,45%) 8%, transparent)' : 'var(--color-card)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 6,
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                    <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--color-foreground)' }}>{docMeta.name} *</span>
                    {existing && (
                      <span style={{ fontSize: 10, color: 'hsl(142,65%,42%)', display: 'flex', alignItems: 'center', gap: 3, fontWeight: 700 }}>
                        <CheckCircle2 size={11} /> Uploaded
                      </span>
                    )}
                  </div>
                  <p style={{ fontSize: 10, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>{docMeta.description}</p>
                  {existing && (
                    <p style={{ fontSize: 10, color: 'var(--color-foreground)', margin: '4px 0 0', wordBreak: 'break-all' }}>
                      📎 {existing.fileName} ({Math.round(existing.fileSize / 1024)} KB)
                    </p>
                  )}
                </div>

                <div>
                  <label
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 10.5,
                      fontWeight: 600,
                      padding: '3px 8px',
                      borderRadius: 4,
                      cursor: isUploading ? 'not-allowed' : 'pointer',
                      background: existing ? 'hsl(var(--muted))' : 'hsl(var(--primary))',
                      color: existing ? 'var(--color-foreground)' : '#fff',
                      border: 'none',
                    }}
                  >
                    {isUploading ? <><Loader2 size={10} className="animate-spin" /> Uploading…</> : existing ? 'Replace File' : 'Choose File'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      style={{ display: 'none' }}
                      disabled={isUploading}
                      onChange={e => {
                        const file = e.target.files?.[0]
                        if (file) void handleCandidateUpload(docMeta.type, file)
                      }}
                    />
                  </label>
                </div>
              </div>
            )
          })}
        </div>
        {uploadError && <p role="alert" style={{ color: 'hsl(var(--destructive))', fontSize: 11, margin: '8px 0 0' }}>{uploadError}</p>}
      </div>
    )}

    <label style={{ display: 'flex', gap: 9, margin: '16px 0' }}><input required type="checkbox" checked={branchConfirmed} onChange={event => setBranchConfirmed(event.target.checked)} />I confirm I am applying to the {invite.branch} branch.</label>
    <label style={{ display: 'flex', gap: 9, margin: '16px 0' }}><input required type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />I consent to the use of these application details for hiring and understand the 30 day retention period.</label>
    <p>Fingerprint attendance is not configured. An approved compatible device and integration are required.</p>
    {error && <p role="alert" style={{ color: '#b42318' }}>{error}</p>}
    <button type="submit" disabled={busy}>{busy ? 'Submitting…' : link.correction ? 'Submit corrections' : 'Submit application'}</button>
  </form></main>
}

export function SetOnboardingPassword() {
  const [activationToken] = useState(() => new URLSearchParams(window.location.search).get('token') ?? '')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('Checking your secure password setup session…')

  useEffect(() => {
    if (!activationToken || !supabase) { setMessage('This password setup link is missing or Supabase is not configured.'); return }
    let active = true
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return
      window.history.replaceState(null, '', window.location.pathname)
      if (error || !data.session) { setMessage('Open the password setup link from your email in this browser. The secure session is missing or expired.'); return }
      setReady(true)
      setMessage('Choose and confirm a password for your JewelOS account.')
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return
      if (session) { setReady(true); setMessage('Choose and confirm a password for your JewelOS account.') }
    })
    return () => { active = false; subscription.unsubscribe() }
  }, [activationToken])

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setMessage('')
    if (password.length < 12 || new TextEncoder().encode(password).byteLength > 72) { setMessage('Use a password with at least 12 characters and no more than 72 UTF-8 bytes.'); return }
    if (password !== confirmPassword) { setMessage('The passwords do not match.'); return }
    if (!supabase) { setMessage('Supabase is not configured.'); return }
    setBusy(true)
    try {
      const { data } = await supabase.auth.getSession()
      if (!data.session) throw new Error('The secure authentication session expired. Open the email link again.')
      const response = await fetch(apiBase + '/onboarding/public/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + data.session.access_token },
        body: JSON.stringify({ token: activationToken, password, confirmPassword }),
      })
      if (!response.ok) throw new Error(await messageFrom(response, 'Account activation could not be completed.'))
      setReady(false)
      setMessage('Your password is set and your account is active. You can now sign in.')
      window.location.assign('/')
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : 'Account activation could not be completed.')
    } finally { setBusy(false) }
  }

  return <main style={shell}><form style={card} onSubmit={submit}>
    <h1>Set your JewelOS password</h1>
    <label style={fieldStyle}>Password<input required minLength={12} maxLength={72} type="password" autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} /></label>
    <label style={fieldStyle}>Confirm password<input required minLength={12} maxLength={72} type="password" autoComplete="new-password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} /></label>
    <button type="submit" disabled={!ready || busy}>{busy ? 'Setting password…' : 'Set password'}</button>
    <p role="status">{message}</p>
  </form></main>
}

export type Branch = { id: string; companyId: string; name: string; isMain?: boolean; company: { id?: string; name: string }; roles: { code: string; name: string }[] }
export type Application = {
  id: string
  companyId: string
  branchId: string
  name: string
  email: string
  phone: string
  address?: string
  requestedRole: string
  status: string
  verificationStatus: string
  documentReviewStatus: string
  documentCount?: number
  verifiedDocumentCount?: number
  mandatoryTotal?: number
  documents?: StoredDocument[]
  submittedAt: string
  reviewedAt: string | null
  reviewedBy?: string | null
  reviewReason: string | null
  company?: { id: string; name: string }
  branch: { id?: string; name: string }
  activationStatus: string
  invite?: { candidateName?: string | null; candidateEmail?: string | null; deliveryStatus?: string; deliveryError?: string | null }
}
export type Invitation = {
  id: string
  companyId: string
  branchId: string
  authorizedRoleCode: string
  candidateName: string | null
  candidateEmail: string | null
  deliveryStatus: string
  deliveryError: string | null
  status: 'ACTIVE' | 'USED' | 'EXPIRED' | 'REVOKED'
  createdAt: string
  expiresAt: string
  usedAt: string | null
  revokedAt: string | null
  branch: { id: string; name: string }
}
type AuditEntry = { id: string; action: string; actor: string; user: { name: string } | null; details: Record<string, unknown> | null; createdAt: string }

export function formatBranchName(name: string): string {
  if (!name) return ''
  // Strip trailing numeric epoch/timestamps (e.g. "North Branch 1732123456789" -> "North Branch")
  const cleaned = name.replace(/\s+\d{10,14}$/, '').replace(/-\w{5}$/, '').trim()
  return cleaned || name
}

function isMainBranch(b: Branch): boolean {
  if (b.isMain) return true
  const n = b.name.trim().toLowerCase()
  return n === 'main branch' || n.startsWith('main branch') || /\b(main|head office|flagship|hq)\b/i.test(n)
}

export function isTestBranch(name: string): boolean {
  if (!name) return false
  const lower = name.trim().toLowerCase()
  return (
    lower.startsWith('test ') ||
    lower.includes('test showroom') ||
    lower.includes('test branch') ||
    /\btest\b/i.test(lower) ||
    /\d{10,14}$/.test(name.trim())
  )
}

export function OnboardingReview() {
  const [branches, setBranches] = useState<Branch[]>([])
  const [loadingBranches, setLoadingBranches] = useState(true)
  const [branchId, setBranchId] = useState('')
  const [roleCode, setRoleCode] = useState('')
  const [candidateName, setCandidateName] = useState('')
  const [candidateEmail, setCandidateEmail] = useState('')
  const [creating, setCreating] = useState(false)
  const [applications, setApplications] = useState<Application[]>([])
  const [selected, setSelected] = useState<Application | null>(null)
  const [reason, setReason] = useState('')
  const [link, setLink] = useState('')
  const [audit, setAudit] = useState<AuditEntry[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // Existing Invitations State
  const [invitations, setInvitations] = useState<Invitation[]>([])
  const [loadingInvites, setLoadingInvites] = useState(false)
  const [inviteSearch, setInviteSearch] = useState('')
  const [inviteBranchFilter, setInviteBranchFilter] = useState('')
  const [inviteStatusFilter, setInviteStatusFilter] = useState('')
  const [revokingId, setRevokingId] = useState<string | null>(null)
  const [confirmRevokeInvite, setConfirmRevokeInvite] = useState<Invitation | null>(null)

  // Document Verification and Review Modal State
  const [selectedDocs, setSelectedDocs] = useState<StoredDocument[]>([])
  const [loadingDocs, setLoadingDocs] = useState(false)
  const [docActionBusy, setDocActionBusy] = useState<string | null>(null)
  const [rejectDocModal, setRejectDocModal] = useState<{ docId: string; docName: string } | null>(null)
  const [rejectDocReason, setRejectDocReason] = useState('')
  const [previewModal, setPreviewModal] = useState<{ url: string; fileName: string; mimeType: string } | null>(null)
  const [confirmApproveModal, setConfirmApproveModal] = useState<Application | null>(null)
  const [confirmRejectModal, setConfirmRejectModal] = useState<Application | null>(null)
  const [appRejectReason, setAppRejectReason] = useState('')
  const [startingReview, setStartingReview] = useState(false)
  const [decisionBusy, setDecisionBusy] = useState(false)

  // Search and Filters for Candidate Applications
  const [appSearch, setAppSearch] = useState('')
  const [appBranchFilter, setAppBranchFilter] = useState('')
  const [appStatusFilter, setAppStatusFilter] = useState('')
  const [appVerificationFilter, setAppVerificationFilter] = useState('')

  const isFiltered = Boolean(appSearch || appBranchFilter || appStatusFilter || appVerificationFilter)

  const clearFilters = () => {
    setAppSearch('')
    setAppBranchFilter('')
    setAppStatusFilter('')
    setAppVerificationFilter('')
  }

  const isInviteFiltered = Boolean(inviteSearch || inviteBranchFilter || inviteStatusFilter)

  const clearInviteFilters = () => {
    setInviteSearch('')
    setInviteBranchFilter('')
    setInviteStatusFilter('')
  }

  const cleanBranches = useMemo(() => {
    const seen = new Set<string>()
    return branches.filter(b => {
      const cleanName = formatBranchName(b.name).toLowerCase()
      if (seen.has(cleanName)) return false
      seen.add(cleanName)
      return true
    })
  }, [branches])

  const { mainBranch, otherBranches } = useMemo(() => {
    const main = cleanBranches.find(b => isMainBranch(b)) || cleanBranches[0] || null
    const others = cleanBranches.filter(b => b.id !== main?.id)
    return { mainBranch: main, otherBranches: others }
  }, [cleanBranches])

  const filteredInvites = useMemo(() => {
    const q = inviteSearch.toLowerCase().trim()
    return invitations.filter(inv => {
      const matchSearch =
        !q ||
        (inv.candidateName && inv.candidateName.toLowerCase().includes(q)) ||
        (inv.candidateEmail && inv.candidateEmail.toLowerCase().includes(q)) ||
        inv.authorizedRoleCode.toLowerCase().includes(q) ||
        (inv.branch?.name && inv.branch.name.toLowerCase().includes(q))

      const matchBranch = !inviteBranchFilter || inv.branch?.name === inviteBranchFilter || inv.branchId === inviteBranchFilter
      const matchStatus = !inviteStatusFilter || inv.status === inviteStatusFilter

      return matchSearch && matchBranch && matchStatus
    })
  }, [invitations, inviteSearch, inviteBranchFilter, inviteStatusFilter])

  const filteredApplications = useMemo(() => {
    const q = appSearch.toLowerCase().trim()
    return applications.filter((app) => {
      const matchSearch =
        !q ||
        app.name.toLowerCase().includes(q) ||
        app.email.toLowerCase().includes(q) ||
        app.phone.toLowerCase().includes(q) ||
        app.requestedRole.toLowerCase().includes(q) ||
        app.branch.name.toLowerCase().includes(q)

      const matchBranch = !appBranchFilter || app.branch.name === appBranchFilter
      const matchStatus = !appStatusFilter || app.status === appStatusFilter
      const matchVerification =
        !appVerificationFilter ||
        (appVerificationFilter === 'VERIFIED' && app.verificationStatus === 'VERIFIED') ||
        (appVerificationFilter === 'PENDING' && app.verificationStatus !== 'VERIFIED')

      return matchSearch && matchBranch && matchStatus && matchVerification
    })
  }, [applications, appSearch, appBranchFilter, appStatusFilter, appVerificationFilter])

  const currentBranch = branches.find(branch => branch.id === branchId)
  const availableRoles = useMemo(() => {
    const roles = currentBranch?.roles ?? []
    // Strictly restrict to Management Onboarding roles: Branch Manager and Branch Admin
    const filtered = roles.filter(r => r.code === 'MANAGER' || r.code === 'ADMIN')
    if (filtered.length === 0) {
      return [
        { code: 'MANAGER', name: 'Branch Manager' },
        { code: 'ADMIN', name: 'Branch Admin' },
      ]
    }
    return filtered
  }, [currentBranch])

  const loadInvites = async () => {
    setLoadingInvites(true)
    try {
      const items = await apiClient.get<Invitation[]>('/onboarding/invites')
      setInvitations(items)
    } catch (reason) {
      console.error('Could not load invitations:', reason)
    } finally {
      setLoadingInvites(false)
    }
  }

  const reload = async () => {
    try { setApplications(await apiClient.get<Application[]>('/onboarding/applications')) }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not load applications.') }
  }

  // Ensure branchId stays synchronized whenever cleanBranches updates
  useEffect(() => {
    if (cleanBranches.length > 0) {
      if (!branchId || !cleanBranches.some(b => b.id === branchId)) {
        const defaultBranch = mainBranch || cleanBranches[0]
        setBranchId(defaultBranch.id)
        const validRoles = defaultBranch.roles?.filter(r => r.code === 'MANAGER' || r.code === 'ADMIN') ?? []
        setRoleCode(validRoles[0]?.code || 'MANAGER')
      }
    }
  }, [cleanBranches, mainBranch, branchId])

  useEffect(() => {
    let active = true
    setLoadingBranches(true)
    const fetchBranches = async () => {
      try {
        let items: Branch[] = []
        try {
          items = await apiClient.get<Branch[]>('/onboarding/branches')
        } catch {
          items = []
        }
        if (!items || items.length === 0) {
          try {
            const authRes = await apiClient.get<any>('/branches/authorized')
            const list = authRes?.data?.branches || authRes?.branches || []
            items = list.map((b: any) => ({
              id: b.id,
              name: b.name,
              companyId: b.companyId || '',
              roles: [
                { code: 'MANAGER', name: 'Branch Manager' },
                { code: 'ADMIN', name: 'Branch Admin' },
              ],
            }))
          } catch {}
        }
        if (active) {
          setBranches(items || [])
          setError('')
          const nonTest = (items || []).filter(b => !isTestBranch(b.name))
          const list = nonTest.length > 0 ? nonTest : (items || [])
          const main = list.find(b => isMainBranch(b)) || list[0]
          const firstBranch = main || items?.[0]
          if (firstBranch) {
            setBranchId(firstBranch.id)
            const validRoles = firstBranch.roles?.filter(r => r.code === 'MANAGER' || r.code === 'ADMIN') ?? []
            setRoleCode(validRoles[0]?.code || 'MANAGER')
          }
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'Could not load branches.')
      } finally {
        if (active) setLoadingBranches(false)
      }
    }
    void fetchBranches()
    void reload()
    void loadInvites()
    return () => { active = false }
  }, [])

  const createInvite = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(''); setNotice(''); setLink('')
    if (!currentBranch || !roleCode) { setError('Choose a branch and an available role.'); return }
    setCreating(true)
    try {
      const result = await apiClient.post<{ url: string; expiresAt: string; candidateName?: string; candidateEmail?: string; deliveryStatus?: string; deliveryError?: string | null }>('/onboarding/invites', {
        companyId: currentBranch.companyId,
        branchId,
        roleCode,
        candidateName: candidateName.trim() || undefined,
        candidateEmail: candidateEmail.trim() || undefined,
      })
      setLink(result.url)
      const expiryFormatted = new Date(result.expiresAt).toLocaleString()
      let statusMsg = `Invitation created. It is single use and expires ${expiryFormatted}.`
      if (result.deliveryStatus === 'SENT') {
        statusMsg += ' Invitation email has been sent to candidate.'
      } else if (result.deliveryStatus === 'FAILED') {
        statusMsg += ` Email delivery failed: ${result.deliveryError || 'Unknown error'}. Share the link manually.`
      } else if (result.deliveryStatus === 'NOT_CONFIGURED') {
        statusMsg += ' Email provider not configured. Please share the registration link directly.'
      }
      setNotice(statusMsg)
      setCandidateName('')
      setCandidateEmail('')
      // Immediately refresh existing invitations so it appears instantly
      await loadInvites()
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not create the invitation.') }
    finally { setCreating(false) }
  }

  const handleRevoke = async () => {
    if (!confirmRevokeInvite) return
    const id = confirmRevokeInvite.id
    setRevokingId(id)
    setError('')
    setNotice('')
    try {
      await apiClient.post(`/onboarding/invites/${id}/revoke`, {})
      setNotice(`Invitation for ${confirmRevokeInvite.candidateName || confirmRevokeInvite.candidateEmail || 'candidate'} was revoked successfully.`)
      setConfirmRevokeInvite(null)
      await loadInvites()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not revoke invitation.')
    } finally {
      setRevokingId(null)
    }
  }

  const fetchDocBlob = async (appId: string, docId: string, download = false) => {
    const token = localStorage.getItem('jwl_access_token') || sessionStorage.getItem('jwl_access_token')
    const branchId = localStorage.getItem('jwl_active_branch_id') || sessionStorage.getItem('jwl_active_branch_id')
    const headers: Record<string, string> = {}
    if (token) headers['Authorization'] = `Bearer ${token}`
    if (branchId) headers['x-branch-id'] = branchId

    const res = await fetch(`${BASE_URL}/onboarding/applications/${appId}/documents/${docId}/file${download ? '?download=true' : ''}`, {
      headers,
    })
    if (!res.ok) throw new Error('Could not retrieve document file.')
    return await res.blob()
  }

  const openApplicationReview = async (application: Application) => {
    setSelected(application)
    setReason(application.reviewReason || '')
    setAudit([])
    setSelectedDocs(application.documents || [])
    setLoadingDocs(true)
    setError('')
    try {
      const [auditData, docsData] = await Promise.all([
        apiClient.get<AuditEntry[]>('/onboarding/applications/' + application.id + '/audit').catch(() => []),
        apiClient.get<StoredDocument[]>('/onboarding/applications/' + application.id + '/documents').catch(() => application.documents || []),
      ])
      setAudit(auditData)
      setSelectedDocs(docsData)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not load application details.')
    } finally {
      setLoadingDocs(false)
    }
  }

  const handleStartReview = async (appId: string) => {
    setStartingReview(true)
    setError('')
    try {
      await apiClient.post(`/onboarding/applications/${appId}/start-review`, {})
      if (selected && selected.id === appId) {
        setSelected(prev => prev ? { ...prev, status: 'UNDER_REVIEW' } : null)
      }
      await reload()
      try {
        setAudit(await apiClient.get<AuditEntry[]>('/onboarding/applications/' + appId + '/audit'))
      } catch {}
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start review.')
    } finally {
      setStartingReview(false)
    }
  }

  const handleVerifyDoc = async (docId: string) => {
    if (!selected) return
    setDocActionBusy(docId)
    setError('')
    try {
      const res = await apiClient.post<{ id: string; status: string; verifiedAt: string; allVerified: boolean }>(
        `/onboarding/applications/${selected.id}/documents/${docId}/verify`,
        {}
      )
      setSelectedDocs(prev => prev.map(d => d.id === docId ? { ...d, status: 'VERIFIED', verifiedAt: res.verifiedAt, rejectionReason: null } : d))
      if (selected.status === 'PENDING') {
        setSelected(prev => prev ? { ...prev, status: 'UNDER_REVIEW' } : null)
      }
      await reload()
      try {
        setAudit(await apiClient.get<AuditEntry[]>('/onboarding/applications/' + selected.id + '/audit'))
      } catch {}
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not verify document.')
    } finally {
      setDocActionBusy(null)
    }
  }

  const handleConfirmRejectDoc = async () => {
    if (!selected || !rejectDocModal) return
    if (rejectDocReason.trim().length < 3) {
      setError('Please provide a rejection reason with at least 3 characters.')
      return
    }
    const docId = rejectDocModal.docId
    setDocActionBusy(docId)
    setError('')
    try {
      await apiClient.post(`/onboarding/applications/${selected.id}/documents/${docId}/reject`, {
        reason: rejectDocReason.trim(),
      })
      setSelectedDocs(prev => prev.map(d => d.id === docId ? { ...d, status: 'REJECTED', rejectionReason: rejectDocReason.trim() } : d))
      if (selected.status === 'PENDING') {
        setSelected(prev => prev ? { ...prev, status: 'UNDER_REVIEW' } : null)
      }
      setRejectDocModal(null)
      setRejectDocReason('')
      await reload()
      try {
        setAudit(await apiClient.get<AuditEntry[]>('/onboarding/applications/' + selected.id + '/audit'))
      } catch {}
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reject document.')
    } finally {
      setDocActionBusy(null)
    }
  }

  const handlePreviewDoc = async (doc: StoredDocument) => {
    if (!selected) return
    try {
      const blob = await fetchDocBlob(selected.id, doc.id, false)
      const url = URL.createObjectURL(blob)
      setPreviewModal({ url, fileName: doc.fileName, mimeType: doc.mimeType })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not preview document.')
    }
  }

  const handleDownloadDoc = async (doc: StoredDocument) => {
    if (!selected) return
    try {
      const blob = await fetchDocBlob(selected.id, doc.id, true)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = doc.fileName
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not download document.')
    }
  }

  const allMandatoryVerified = useMemo(() => {
    return MANDATORY_DOCUMENT_TYPES.every(m =>
      selectedDocs.some(d => d.documentType === m.type && d.status === 'VERIFIED')
    )
  }, [selectedDocs])

  const handleConfirmApprove = async () => {
    if (!confirmApproveModal) return
    setDecisionBusy(true)
    setError('')
    setNotice('')
    try {
      await apiClient.post('/onboarding/applications/' + confirmApproveModal.id + '/review', {
        decision: 'APPROVE',
        reason: reason.trim() || 'All documents verified and approved.',
      })
      setNotice(`Application for ${confirmApproveModal.name} was approved! User and employee accounts provisioned successfully.`)
      setConfirmApproveModal(null)
      setSelected(null)
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Application approval failed.')
    } finally {
      setDecisionBusy(false)
    }
  }

  const handleConfirmReject = async () => {
    if (!confirmRejectModal) return
    if (appRejectReason.trim().length < 3) {
      setError('Please provide a reason for rejecting the application (at least 3 characters).')
      return
    }
    setDecisionBusy(true)
    setError('')
    setNotice('')
    try {
      await apiClient.post('/onboarding/applications/' + confirmRejectModal.id + '/review', {
        decision: 'REJECT',
        reason: appRejectReason.trim(),
      })
      setNotice(`Application for ${confirmRejectModal.name} has been rejected.`)
      setConfirmRejectModal(null)
      setSelected(null)
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Application rejection failed.')
    } finally {
      setDecisionBusy(false)
    }
  }

  const openAudit = async (application: Application) => {
    await openApplicationReview(application)
  }

  const review = async (decision: 'APPROVE' | 'REJECT' | 'CORRECTION_REQUESTED') => {
    if (!selected) return
    if (reason.trim().length < 3) {
      setError('Please provide remarks or reasons (at least 3 characters) for this decision.')
      return
    }
    setError(''); setNotice('')
    try {
      const result = await apiClient.post<{ correctionUrl?: string; activationStatus?: string }>('/onboarding/applications/' + selected.id + '/review', { decision, reason: reason.trim() })
      if (result.correctionUrl) { setLink(result.correctionUrl); setNotice('A one time correction link is ready to share with the candidate.') }
      if (decision === 'APPROVE') {
        setNotice('Application approved and user account provisioned successfully! The candidate can now sign in with their password.')
      } else if (decision === 'REJECT') {
        setNotice('Application has been rejected. No user or employee credentials were created.')
      }
      setSelected(null); setAudit([]); await reload()
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Review failed.') }
  }

  const retryActivation = async (application: Application) => {
    setError(''); setNotice('')
    try {
      const result = await apiClient.post<{ activationStatus: string }>('/onboarding/applications/' + application.id + '/provision', {})
      setNotice('Activation status: ' + result.activationStatus.replaceAll('_', ' ').toLowerCase() + '.')
      await reload()
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Activation retry failed.') }
  }

  return <div style={{ display: 'flex', flexDirection: 'column', gap: 14, height: '100%', padding: '4px 0' }}>
    <div>
      <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 8 }}>
        <Shield size={20} style={{ color: 'hsl(var(--primary))' }} /> Branch Admin &amp; Manager Onboarding
      </h1>
      <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '2px 0 0' }}>
        Branch-scoped onboarding for Branch Managers and Branch Administrators. Store staff and artisans are hired via the separate HR Employee module.
      </p>
    </div>

    {/* Create Invitation Toolbar */}
    <form onSubmit={createInvite} className="admin-filter-bar" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: 'var(--color-foreground)', marginRight: 4 }}>
        <UserPlus size={14} style={{ color: 'hsl(var(--primary))' }} /> Invite Candidate:
      </div>
      <input
        type="text"
        placeholder="Candidate Name *"
        aria-label="Candidate Name"
        required
        value={candidateName}
        onChange={e => setCandidateName(e.target.value)}
        style={{ minWidth: 140, height: 32, fontSize: 12, padding: '0 8px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)' }}
      />
      <input
        type="email"
        placeholder="Candidate Email *"
        aria-label="Candidate Email"
        required
        value={candidateEmail}
        onChange={e => setCandidateEmail(e.target.value)}
        style={{ minWidth: 160, height: 32, fontSize: 12, padding: '0 8px', borderRadius: 6, border: '1px solid var(--color-border)', background: 'var(--color-card)', color: 'var(--color-foreground)' }}
      />
      <select
        aria-label="Branch"
        value={branchId}
        required
        onChange={event => {
          const newId = event.target.value
          setBranchId(newId)
          const branch = branches.find(item => item.id === newId)
          const validRoles = branch?.roles?.filter(r => r.code === 'MANAGER' || r.code === 'ADMIN') ?? []
          setRoleCode(validRoles[0]?.code || 'MANAGER')
        }}
        style={{ minWidth: 190, height: 32, fontWeight: 500 }}
      >
        {cleanBranches.length === 0 ? (
          <option value="" disabled>
            {loadingBranches ? 'Loading branches…' : 'No authorized branches found'}
          </option>
        ) : (
          <>
            {mainBranch && (
              <option key={mainBranch.id} value={mainBranch.id}>
                ⭐ {formatBranchName(mainBranch.name)} (Main Branch)
              </option>
            )}
            {otherBranches.length > 0 && (
              <optgroup label="Other Branches">
                {otherBranches.map(branch => (
                  <option key={branch.id} value={branch.id}>
                    {formatBranchName(branch.name)}
                  </option>
                ))}
              </optgroup>
            )}
          </>
        )}
      </select>
      <select
        aria-label="Role"
        value={roleCode}
        required
        onChange={event => setRoleCode(event.target.value)}
        style={{ minWidth: 140, height: 32 }}
      >
        {availableRoles.map(role => (
          <option key={role.code} value={role.code}>
            {role.code === 'MANAGER' ? 'Branch Manager' : role.code === 'ADMIN' ? 'Branch Admin' : role.name}
          </option>
        ))}
      </select>
      <button type="submit" disabled={creating || !branches.length || !roleCode} className="btn btn-primary" style={{ height: 32, fontSize: 12, padding: '0 14px' }}>
        {creating ? 'Creating…' : 'Create Invitation'}
      </button>
      {currentBranch && (
        <span
          data-testid="selected-branch-badge"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 11,
            padding: '4px 10px',
            borderRadius: 6,
            background: 'color-mix(in srgb, hsl(var(--primary)) 12%, transparent)',
            color: 'hsl(var(--primary))',
            fontWeight: 600,
            border: '1px solid color-mix(in srgb, hsl(var(--primary)) 25%, transparent)',
          }}
        >
          <Building2 size={13} />
          Selected: <strong>{formatBranchName(currentBranch.name)}</strong> {isMainBranch(currentBranch) ? '(Main Branch)' : ''}
        </span>
      )}
    </form>

    {link && (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--color-card)', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--color-border)', flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: 'hsl(var(--primary))' }}>Secure registration link:</span>
        <input readOnly value={link} style={{ flex: 1, minWidth: 240, height: 28, fontSize: 12, background: 'hsl(var(--muted))', border: '1px solid var(--color-border)', borderRadius: 4, padding: '0 8px', color: 'var(--color-foreground)' }} />
        <button type="button" onClick={() => void navigator.clipboard.writeText(link)} className="btn btn-secondary" style={{ height: 28, fontSize: 11, padding: '0 10px' }}>Copy</button>
      </div>
    )}

    {notice && <p role="status" style={{ fontSize: 12, color: 'hsl(142,60%,42%)', margin: 0 }}>{notice}</p>}
    {error && (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'color-mix(in srgb, hsl(var(--destructive)) 12%, transparent)', border: '1px solid color-mix(in srgb, hsl(var(--destructive)) 30%, transparent)', borderRadius: 6, padding: '8px 12px', gap: 8 }}>
        <p role="alert" style={{ fontSize: 12, color: 'hsl(var(--destructive))', margin: 0, flex: 1 }}>{error}</p>
        <button
          type="button"
          onClick={() => {
            setError('')
            setLoadingBranches(true)
            void apiClient.get<Branch[]>('/onboarding/branches')
              .then(items => setBranches(items))
              .catch(err => setError(err instanceof Error ? err.message : 'Could not load branches.'))
              .finally(() => setLoadingBranches(false))
            void reload()
            void loadInvites()
          }}
          className="btn btn-secondary btn-sm"
          style={{ height: 26, fontSize: 11, padding: '0 8px', display: 'flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' }}
        >
          <RotateCcw size={11} /> Retry
        </button>
      </div>
    )}

    {/* Section: Existing Invitations */}
    <section data-testid="existing-invitations-section" style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Mail size={16} style={{ color: 'hsl(var(--primary))' }} /> Existing Invitations
          </h2>
          <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 10, background: 'hsl(var(--muted))', color: 'var(--color-muted-foreground)' }}>
            {invitations.length} total
          </span>
        </div>
        {loadingInvites && (
          <span style={{ fontSize: 12, color: 'var(--color-muted-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Loader2 size={13} className="animate-spin" /> Refreshing invitations…
          </span>
        )}
      </div>

      {/* Invitations Search & Filter Toolbar */}
      <div className="admin-filter-bar">
        <div className="search-container">
          <Search
            size={14}
            style={{
              position: 'absolute',
              left: 9,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--color-muted-foreground)',
              pointerEvents: 'none',
            }}
          />
          <input
            type="text"
            placeholder="Search invitations (name, email, role)..."
            aria-label="Search invitations"
            value={inviteSearch}
            onChange={e => setInviteSearch(e.target.value)}
          />
        </div>

        <select
          value={inviteBranchFilter}
          onChange={e => setInviteBranchFilter(e.target.value)}
          aria-label="Filter invitations by Branch"
        >
          <option value="">All Branches</option>
          {mainBranch && <option value={mainBranch.name}>⭐ {formatBranchName(mainBranch.name)} (Main Branch)</option>}
          {otherBranches.length > 0 && (
            <optgroup label="Other Branches">
              {otherBranches.map(b => (
                <option key={b.id} value={b.name}>{formatBranchName(b.name)}</option>
              ))}
            </optgroup>
          )}
        </select>

        <select
          value={inviteStatusFilter}
          onChange={e => setInviteStatusFilter(e.target.value)}
          aria-label="Filter invitations by Status"
        >
          <option value="">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="USED">Accepted / Used</option>
          <option value="REVOKED">Revoked</option>
          <option value="EXPIRED">Expired</option>
        </select>

        {isInviteFiltered && (
          <button
            type="button"
            onClick={clearInviteFilters}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)',
              color: 'hsl(var(--destructive))',
              border: 'none',
              borderRadius: 6,
              padding: '0 8px',
              height: 32,
              fontSize: 12,
              cursor: 'pointer',
            }}
          >
            <RotateCcw size={12} /> Clear
          </button>
        )}

        <div style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>
          Showing {filteredInvites.length} of {invitations.length} invitations
        </div>
      </div>

      {/* Invitations List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {filteredInvites.length ? (
          filteredInvites.map(invite => {
            const isRevoked = invite.status === 'REVOKED'
            const isUsed = invite.status === 'USED'
            const isActive = invite.status === 'ACTIVE'
            const isExpired = invite.status === 'EXPIRED'

            return (
              <article
                key={invite.id}
                data-testid={`invitation-card-${invite.id}`}
                style={{
                  border: '1px solid var(--color-border)',
                  background: 'var(--color-card)',
                  borderRadius: 8,
                  padding: 12,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                <div style={{ flex: 1, minWidth: 260 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 13.5, color: 'var(--color-foreground)' }}>
                      {invite.candidateName || 'Unnamed Candidate'}
                    </strong>
                    <span style={{ fontSize: 11, color: 'hsl(var(--primary))', fontWeight: 600 }}>
                      {invite.authorizedRoleCode === 'MANAGER' ? 'Branch Manager' : invite.authorizedRoleCode === 'ADMIN' ? 'Branch Admin' : invite.authorizedRoleCode}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                      · {formatBranchName(invite.branch?.name || '')}
                    </span>

                    {/* Invitation Status Badge */}
                    <span
                      style={{
                        fontSize: 10.5,
                        padding: '2px 7px',
                        borderRadius: 4,
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 3,
                        background: isActive
                          ? 'color-mix(in srgb, hsl(142,60%,45%) 16%, transparent)'
                          : isRevoked
                          ? 'color-mix(in srgb, hsl(var(--destructive)) 16%, transparent)'
                          : isUsed
                          ? 'color-mix(in srgb, hsl(217,91%,60%) 16%, transparent)'
                          : 'hsl(var(--muted))',
                        color: isActive
                          ? 'hsl(142,65%,42%)'
                          : isRevoked
                          ? 'hsl(var(--destructive))'
                          : isUsed
                          ? 'hsl(217,91%,55%)'
                          : 'var(--color-muted-foreground)',
                      }}
                    >
                      {isActive && <Clock size={10} />}
                      {isRevoked && <Ban size={10} />}
                      {isUsed && <CheckCircle2 size={10} />}
                      {invite.status}
                    </span>

                    {/* Delivery Status Badge */}
                    <span
                      style={{
                        fontSize: 10.5,
                        padding: '2px 7px',
                        borderRadius: 4,
                        fontWeight: 600,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 3,
                        background: invite.deliveryStatus === 'SENT'
                          ? 'color-mix(in srgb, hsl(142,60%,45%) 12%, transparent)'
                          : invite.deliveryStatus === 'FAILED'
                          ? 'color-mix(in srgb, hsl(var(--destructive)) 12%, transparent)'
                          : 'hsl(var(--muted))',
                        color: invite.deliveryStatus === 'SENT'
                          ? 'hsl(142,65%,42%)'
                          : invite.deliveryStatus === 'FAILED'
                          ? 'hsl(var(--destructive))'
                          : 'var(--color-muted-foreground)',
                      }}
                      title={invite.deliveryError || ''}
                    >
                      {invite.deliveryStatus === 'SENT' && <CheckCircle2 size={10} />}
                      {invite.deliveryStatus === 'FAILED' && <AlertCircle size={10} />}
                      {invite.deliveryStatus === 'SENT'
                        ? 'Email Sent'
                        : invite.deliveryStatus === 'FAILED'
                        ? 'Delivery Failed'
                        : invite.deliveryStatus === 'NOT_CONFIGURED'
                        ? 'Manual Share'
                        : invite.deliveryStatus}
                    </span>
                  </div>

                  <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                    {invite.candidateEmail || 'No email provided'} · Invited {new Date(invite.createdAt).toLocaleString()}
                  </p>
                  <p style={{ margin: '2px 0 0', fontSize: 11, color: isExpired && isActive ? 'hsl(var(--destructive))' : 'var(--color-muted-foreground)' }}>
                    Expires: {new Date(invite.expiresAt).toLocaleString()}
                    {invite.revokedAt && <span> · Revoked on {new Date(invite.revokedAt).toLocaleString()}</span>}
                    {invite.usedAt && <span> · Accepted on {new Date(invite.usedAt).toLocaleString()}</span>}
                    {invite.deliveryError && <span style={{ color: 'hsl(var(--destructive))' }}> · Error: {invite.deliveryError}</span>}
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {isActive && (
                    <button
                      type="button"
                      data-testid={`revoke-btn-${invite.id}`}
                      onClick={() => setConfirmRevokeInvite(invite)}
                      disabled={revokingId === invite.id}
                      className="btn btn-secondary"
                      style={{
                        height: 28,
                        fontSize: 11,
                        padding: '0 10px',
                        color: 'hsl(var(--destructive))',
                        borderColor: 'color-mix(in srgb, hsl(var(--destructive)) 30%, transparent)',
                      }}
                    >
                      {revokingId === invite.id ? 'Revoking…' : 'Revoke'}
                    </button>
                  )}
                </div>
              </article>
            )
          })
        ) : (
          <div
            data-testid="invitations-empty-state"
            style={{
              textAlign: 'center',
              padding: '28px 16px',
              color: 'var(--color-muted-foreground)',
              background: 'var(--color-card)',
              borderRadius: 8,
              border: '1px solid var(--color-border)',
              fontSize: 12.5,
            }}
          >
            {invitations.length === 0
              ? 'No invitations have been issued yet. Use the form above to invite a candidate.'
              : 'No invitations match your filter criteria.'}
          </div>
        )}
      </div>
    </section>

    {/* Section: Submitted Applications */}
    <section data-testid="submitted-applications-section" style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <FileText size={16} style={{ color: 'hsl(var(--primary))' }} /> Submitted Applications
          </h2>
          <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 10, background: 'hsl(var(--muted))', color: 'var(--color-muted-foreground)' }}>
            {applications.length} total
          </span>
        </div>
      </div>

      {/* Applications Search & Filter Toolbar */}
      <div className="admin-filter-bar">
        <div className="search-container">
          <Search
            size={14}
            style={{
              position: 'absolute',
              left: 9,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--color-muted-foreground)',
              pointerEvents: 'none',
            }}
          />
          <input
            type="text"
            placeholder="Search applications (name, email, role)..."
            aria-label="Search applications"
            value={appSearch}
            onChange={(e) => setAppSearch(e.target.value)}
          />
        </div>

        <select
          value={appBranchFilter}
          onChange={(e) => setAppBranchFilter(e.target.value)}
          aria-label="Filter applications by Branch"
        >
          <option value="">All Branches</option>
          {mainBranch && <option value={mainBranch.name}>⭐ {formatBranchName(mainBranch.name)} (Main Branch)</option>}
          {otherBranches.length > 0 && (
            <optgroup label="Other Branches">
              {otherBranches.map(b => <option key={b.id} value={b.name}>{formatBranchName(b.name)}</option>)}
            </optgroup>
          )}
        </select>

        <select
          value={appStatusFilter}
          onChange={(e) => setAppStatusFilter(e.target.value)}
          aria-label="Filter applications by Status"
        >
          <option value="">All Applications</option>
          <option value="PENDING">Pending Review</option>
          <option value="UNDER_REVIEW">Under Review</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
        </select>

        {isFiltered && (
          <button
            type="button"
            onClick={clearFilters}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)',
              color: 'hsl(var(--destructive))',
              border: 'none',
              borderRadius: 6,
              padding: '0 8px',
              height: 32,
              fontSize: 12,
              cursor: 'pointer',
            }}
          >
            <RotateCcw size={12} /> Clear
          </button>
        )}

        <div style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--color-muted-foreground)', whiteSpace: 'nowrap' }}>
          Showing {filteredApplications.length} of {applications.length} applications
        </div>
      </div>

      {/* Applications List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {filteredApplications.length ? filteredApplications.map(application => {
          const isPending = application.status === 'PENDING'
          const isUnderReview = application.status === 'UNDER_REVIEW'
          const isApproved = application.status === 'APPROVED'
          const isRejected = application.status === 'REJECTED'

          return (
            <article
              key={application.id}
              data-testid={`application-card-${application.id}`}
              style={{
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                borderRadius: 8,
                padding: 12,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                flexWrap: 'wrap',
                gap: 10,
              }}
            >
              <div style={{ flex: 1, minWidth: 260 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 13.5, color: 'var(--color-foreground)' }}>{application.name}</strong>
                  <span style={{ fontSize: 11, color: 'hsl(var(--primary))', fontWeight: 600 }}>
                    {application.requestedRole === 'MANAGER' ? 'Branch Manager' : application.requestedRole === 'ADMIN' ? 'Branch Admin' : application.requestedRole}
                  </span>
                  <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                    · {formatBranchName(application.branch.name)}
                  </span>

                  {/* Status Badge */}
                  <span
                    style={{
                      fontSize: 10.5,
                      padding: '2px 7px',
                      borderRadius: 4,
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 3,
                      background: isApproved
                        ? 'color-mix(in srgb, hsl(142,60%,45%) 16%, transparent)'
                        : isRejected
                        ? 'color-mix(in srgb, hsl(var(--destructive)) 16%, transparent)'
                        : isUnderReview
                        ? 'color-mix(in srgb, hsl(217,91%,60%) 16%, transparent)'
                        : 'color-mix(in srgb, hsl(38,92%,50%) 16%, transparent)',
                      color: isApproved
                        ? 'hsl(142,65%,42%)'
                        : isRejected
                        ? 'hsl(var(--destructive))'
                        : isUnderReview
                        ? 'hsl(217,91%,55%)'
                        : 'hsl(38,92%,45%)',
                    }}
                  >
                    {isApproved && <CheckCircle2 size={10} />}
                    {isRejected && <Ban size={10} />}
                    {isUnderReview && <Clock size={10} />}
                    {isPending && <AlertCircle size={10} />}
                    {isPending ? 'Pending Review' : isUnderReview ? 'Under Review' : application.status}
                  </span>

                  {/* Document Count Badge */}
                  <span
                    style={{
                      fontSize: 10.5,
                      padding: '2px 7px',
                      borderRadius: 4,
                      fontWeight: 600,
                      background: (application.verifiedDocumentCount ?? 0) === 6
                        ? 'color-mix(in srgb, hsl(142,60%,45%) 14%, transparent)'
                        : 'hsl(var(--muted))',
                      color: (application.verifiedDocumentCount ?? 0) === 6
                        ? 'hsl(142,65%,42%)'
                        : 'var(--color-muted-foreground)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <FileText size={10} />
                    {application.documentCount ?? 0}/6 Docs Uploaded
                    {typeof application.verifiedDocumentCount === 'number' && (
                      <span>({application.verifiedDocumentCount}/6 Verified)</span>
                    )}
                  </span>
                </div>

                <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                  {application.email} · {application.phone} · Submitted on {new Date(application.submittedAt).toLocaleString()}
                </p>

                {application.address && (
                  <p style={{ margin: '2px 0 0', fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                    📍 {application.address}
                  </p>
                )}

                {application.reviewReason && (
                  <p style={{ margin: '4px 0 0', fontSize: 11.5, color: 'hsl(var(--primary))' }}>
                    Reviewer Note: {application.reviewReason}
                  </p>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  data-testid={`review-btn-${application.id}`}
                  onClick={() => void openApplicationReview(application)}
                  className="btn btn-primary"
                  style={{
                    height: 28,
                    fontSize: 11,
                    padding: '0 10px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <Eye size={12} /> Review
                </button>
                {isApproved && application.activationStatus !== 'ACTIVE' && (
                  <button
                    type="button"
                    onClick={() => void retryActivation(application)}
                    className="btn btn-secondary"
                    style={{ height: 28, fontSize: 11, padding: '0 10px' }}
                  >
                    Retry Activation
                  </button>
                )}
              </div>
            </article>
          )
        }) : (
          <div
            data-testid="applications-empty-state"
            style={{
              textAlign: 'center',
              padding: '28px 16px',
              color: 'var(--color-muted-foreground)',
              background: 'var(--color-card)',
              borderRadius: 8,
              border: '1px solid var(--color-border)',
              fontSize: 12.5,
            }}
          >
            {applications.length === 0 ? 'No onboarding applications submitted.' : 'No applications match your filter criteria.'}
          </div>
        )}
      </div>
    </section>

    {/* Application Details & Document Verification Modal */}
    {selected && (
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Review application"
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.65)',
          backdropFilter: 'blur(3px)',
          overflow: 'auto',
          padding: 20,
          zIndex: 100,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <article
          style={{
            background: 'var(--color-card)',
            margin: 'auto',
            maxWidth: 760,
            width: '100%',
            maxHeight: '92vh',
            overflowY: 'auto',
            padding: 22,
            borderRadius: 10,
            border: '1px solid var(--color-border)',
            boxShadow: '0 20px 40px rgba(0,0,0,0.4)',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          {/* Modal Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid var(--color-border)', paddingBottom: 12 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h2 style={{ fontSize: 17, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
                  {selected.name}
                </h2>
                <span style={{ fontSize: 11, color: 'hsl(var(--primary))', fontWeight: 600 }}>
                  {selected.requestedRole === 'MANAGER' ? 'Branch Manager' : selected.requestedRole === 'ADMIN' ? 'Branch Admin' : selected.requestedRole}
                </span>
                <span style={{ fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                  · {formatBranchName(selected.branch.name)}
                </span>
                <span
                  style={{
                    fontSize: 10.5,
                    padding: '2px 7px',
                    borderRadius: 4,
                    fontWeight: 700,
                    background: selected.status === 'APPROVED'
                      ? 'color-mix(in srgb, hsl(142,60%,45%) 16%, transparent)'
                      : selected.status === 'REJECTED'
                      ? 'color-mix(in srgb, hsl(var(--destructive)) 16%, transparent)'
                      : selected.status === 'UNDER_REVIEW'
                      ? 'color-mix(in srgb, hsl(217,91%,60%) 16%, transparent)'
                      : 'color-mix(in srgb, hsl(38,92%,50%) 16%, transparent)',
                    color: selected.status === 'APPROVED'
                      ? 'hsl(142,65%,42%)'
                      : selected.status === 'REJECTED'
                      ? 'hsl(var(--destructive))'
                      : selected.status === 'UNDER_REVIEW'
                      ? 'hsl(217,91%,55%)'
                      : 'hsl(38,92%,45%)',
                  }}
                >
                  {selected.status === 'PENDING' ? 'Pending Review' : selected.status === 'UNDER_REVIEW' ? 'Under Review' : selected.status}
                </span>
              </div>
              <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                Application ID: {selected.id} · Submitted: {new Date(selected.submittedAt).toLocaleString()}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              style={{ background: 'none', border: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer', fontSize: 18 }}
            >
              ✕
            </button>
          </div>

          {/* Candidate Info Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: 10,
              padding: 12,
              borderRadius: 6,
              background: 'hsl(var(--muted))',
              fontSize: 12,
            }}
          >
            <div>
              <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>Login Email</span>
              <strong style={{ color: 'var(--color-foreground)' }}>{selected.email}</strong>
            </div>
            <div>
              <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>Phone Number</span>
              <strong style={{ color: 'var(--color-foreground)' }}>{selected.phone}</strong>
            </div>
            <div>
              <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>Target Branch</span>
              <strong style={{ color: 'var(--color-foreground)' }}>{formatBranchName(selected.branch.name)}</strong>
            </div>
            <div>
              <span style={{ color: 'var(--color-muted-foreground)', display: 'block', fontSize: 11 }}>Address</span>
              <span style={{ color: 'var(--color-foreground)' }}>{selected.address || 'Not provided'}</span>
            </div>
          </div>

          {/* Start Review Banner if Pending */}
          {selected.status === 'PENDING' && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 14px',
                borderRadius: 6,
                background: 'color-mix(in srgb, hsl(38,92%,50%) 10%, transparent)',
                border: '1px solid color-mix(in srgb, hsl(38,92%,50%) 30%, transparent)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'hsl(38,92%,45%)' }}>
                <Clock size={14} />
                <span>This application is awaiting initial review.</span>
              </div>
              <button
                type="button"
                data-testid="start-review-btn"
                onClick={() => void handleStartReview(selected.id)}
                disabled={startingReview}
                className="btn btn-primary"
                style={{ height: 28, fontSize: 11, padding: '0 10px', display: 'flex', alignItems: 'center', gap: 4 }}
              >
                {startingReview ? <><Loader2 size={11} className="animate-spin" /> Starting…</> : 'Start Review'}
              </button>
            </div>
          )}

          {/* Mandatory Documents Verification Section */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ fontSize: 13.5, fontWeight: 700, margin: 0, color: 'var(--color-foreground)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Shield size={14} style={{ color: 'hsl(var(--primary))' }} /> Mandatory Onboarding Documents (6 Required)
              </h3>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: allMandatoryVerified ? 'hsl(142,65%,42%)' : 'hsl(38,92%,45%)',
                }}
              >
                {selectedDocs.filter(d => d.status === 'VERIFIED').length} of 6 Verified
              </span>
            </div>

            {loadingDocs ? (
              <div style={{ padding: 16, textAlign: 'center', fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                <Loader2 size={14} className="animate-spin" style={{ display: 'inline', marginRight: 6 }} /> Loading documents…
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {MANDATORY_DOCUMENT_TYPES.map(docMeta => {
                  const doc = selectedDocs.find(d => d.documentType === docMeta.type)
                  const isVerified = doc?.status === 'VERIFIED'
                  const isRejected = doc?.status === 'REJECTED'
                  const isPending = doc && !isVerified && !isRejected
                  const isMissing = !doc

                  return (
                    <div
                      key={docMeta.type}
                      data-testid={`doc-row-${docMeta.type}`}
                      style={{
                        border: isMissing
                          ? '1px dashed color-mix(in srgb, hsl(var(--destructive)) 40%, transparent)'
                          : isVerified
                          ? '1px solid color-mix(in srgb, hsl(142,60%,45%) 40%, transparent)'
                          : isRejected
                          ? '1px solid color-mix(in srgb, hsl(var(--destructive)) 50%, transparent)'
                          : '1px solid var(--color-border)',
                        background: isMissing
                          ? 'color-mix(in srgb, hsl(var(--destructive)) 4%, transparent)'
                          : isVerified
                          ? 'color-mix(in srgb, hsl(142,60%,45%) 5%, transparent)'
                          : isRejected
                          ? 'color-mix(in srgb, hsl(var(--destructive)) 6%, transparent)'
                          : 'var(--color-card)',
                        borderRadius: 6,
                        padding: '8px 12px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 8,
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 220 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 12, color: 'var(--color-foreground)' }}>{docMeta.name}</strong>
                          {isMissing ? (
                            <span style={{ fontSize: 9.5, fontWeight: 700, padding: '1px 5px', borderRadius: 3, background: 'color-mix(in srgb, hsl(var(--destructive)) 16%, transparent)', color: 'hsl(var(--destructive))', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                              <AlertCircle size={9} /> Missing / Not Uploaded
                            </span>
                          ) : isVerified ? (
                            <span style={{ fontSize: 9.5, fontWeight: 700, padding: '1px 5px', borderRadius: 3, background: 'color-mix(in srgb, hsl(142,60%,45%) 16%, transparent)', color: 'hsl(142,65%,42%)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                              <CheckCircle2 size={9} /> Verified
                            </span>
                          ) : isRejected ? (
                            <span style={{ fontSize: 9.5, fontWeight: 700, padding: '1px 5px', borderRadius: 3, background: 'color-mix(in srgb, hsl(var(--destructive)) 16%, transparent)', color: 'hsl(var(--destructive))', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                              <Ban size={9} /> Rejected
                            </span>
                          ) : (
                            <span style={{ fontSize: 9.5, fontWeight: 700, padding: '1px 5px', borderRadius: 3, background: 'color-mix(in srgb, hsl(38,92%,50%) 16%, transparent)', color: 'hsl(38,92%,45%)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                              <Clock size={9} /> Pending Review
                            </span>
                          )}
                        </div>

                        {doc ? (
                          <p style={{ margin: '3px 0 0', fontSize: 10.5, color: 'var(--color-muted-foreground)' }}>
                            📎 {doc.fileName} · {Math.round(doc.fileSize / 1024)} KB · Uploaded {new Date(doc.uploadedAt).toLocaleString()}
                            {doc.verifiedAt && isVerified && <span> · Verified {new Date(doc.verifiedAt).toLocaleString()}</span>}
                          </p>
                        ) : (
                          <p style={{ margin: '3px 0 0', fontSize: 10.5, color: 'hsl(var(--destructive))' }}>
                            Mandatory document has not been uploaded by candidate.
                          </p>
                        )}

                        {isRejected && doc?.rejectionReason && (
                          <p style={{ margin: '3px 0 0', fontSize: 10.5, color: 'hsl(var(--destructive))' }}>
                            Rejection Reason: {doc.rejectionReason}
                          </p>
                        )}
                      </div>

                      {doc && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                          <button
                            type="button"
                            data-testid={`preview-doc-${doc.id}`}
                            onClick={() => void handlePreviewDoc(doc)}
                            className="btn btn-secondary"
                            style={{ height: 26, fontSize: 10.5, padding: '0 7px', display: 'flex', alignItems: 'center', gap: 3 }}
                          >
                            <Eye size={11} /> Preview
                          </button>
                          <button
                            type="button"
                            data-testid={`download-doc-${doc.id}`}
                            onClick={() => void handleDownloadDoc(doc)}
                            className="btn btn-secondary"
                            style={{ height: 26, fontSize: 10.5, padding: '0 7px', display: 'flex', alignItems: 'center', gap: 3 }}
                          >
                            <Download size={11} /> Download
                          </button>
                          {!isVerified && (
                            <button
                              type="button"
                              data-testid={`verify-doc-btn-${doc.id}`}
                              onClick={() => void handleVerifyDoc(doc.id)}
                              disabled={docActionBusy === doc.id}
                              style={{
                                height: 26,
                                fontSize: 10.5,
                                padding: '0 8px',
                                borderRadius: 4,
                                border: 'none',
                                background: 'hsl(142,60%,42%)',
                                color: '#fff',
                                fontWeight: 600,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 3,
                              }}
                            >
                              {docActionBusy === doc.id ? <Loader2 size={10} className="animate-spin" /> : <Check size={11} />} Verify
                            </button>
                          )}
                          {!isRejected && (
                            <button
                              type="button"
                              data-testid={`reject-doc-btn-${doc.id}`}
                              onClick={() => {
                                setRejectDocModal({ docId: doc.id, docName: docMeta.name })
                                setRejectDocReason('')
                              }}
                              disabled={docActionBusy === doc.id}
                              style={{
                                height: 26,
                                fontSize: 10.5,
                                padding: '0 8px',
                                borderRadius: 4,
                                border: 'none',
                                background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)',
                                color: 'hsl(var(--destructive))',
                                fontWeight: 600,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 3,
                              }}
                            >
                              <X size={11} /> Reject
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Verification Advisory Banner */}
          {!allMandatoryVerified ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '9px 12px',
                borderRadius: 6,
                background: 'color-mix(in srgb, hsl(var(--destructive)) 10%, transparent)',
                border: '1px solid color-mix(in srgb, hsl(var(--destructive)) 30%, transparent)',
                fontSize: 11.5,
                color: 'hsl(var(--destructive))',
              }}
            >
              <AlertTriangle size={15} />
              <span>Approval is locked. All 6 mandatory documents must be uploaded and verified before application approval.</span>
            </div>
          ) : (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '9px 12px',
                borderRadius: 6,
                background: 'color-mix(in srgb, hsl(142,60%,45%) 10%, transparent)',
                border: '1px solid color-mix(in srgb, hsl(142,60%,45%) 30%, transparent)',
                fontSize: 11.5,
                color: 'hsl(142,65%,42%)',
              }}
            >
              <CheckCircle2 size={15} />
              <span>All 6 mandatory documents are verified. This application is eligible for approval and automated account provisioning.</span>
            </div>
          )}

          {/* Reviewer Note Input */}
          <label style={{ display: 'grid', gap: 5, fontSize: 12 }}>
            <span style={{ fontWeight: 600, color: 'var(--color-foreground)' }}>Reviewer Remarks or Decision Reason</span>
            <textarea
              minLength={3}
              maxLength={500}
              rows={2}
              value={reason}
              onChange={event => setReason(event.target.value)}
              placeholder="Enter remarks or approval/rejection justification..."
              style={{
                width: '100%',
                padding: 8,
                fontSize: 12,
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
              }}
            />
          </label>

          {/* Application Action Buttons */}
          {(selected.status === 'PENDING' || selected.status === 'UNDER_REVIEW') && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingTop: 4 }}>
              <button
                type="button"
                data-testid="approve-application-btn"
                disabled={!allMandatoryVerified || decisionBusy}
                onClick={() => setConfirmApproveModal(selected)}
                className="btn btn-primary"
                style={{
                  height: 32,
                  fontSize: 11.5,
                  padding: '0 14px',
                  opacity: allMandatoryVerified ? 1 : 0.5,
                  cursor: allMandatoryVerified ? 'pointer' : 'not-allowed',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <CheckCircle2 size={13} /> Approve &amp; Provision User
              </button>

              <button
                type="button"
                data-testid="reject-application-btn"
                onClick={() => {
                  setAppRejectReason(reason)
                  setConfirmRejectModal(selected)
                }}
                disabled={decisionBusy}
                style={{
                  height: 32,
                  fontSize: 11.5,
                  padding: '0 12px',
                  background: 'color-mix(in srgb, hsl(var(--destructive)) 15%, transparent)',
                  color: 'hsl(var(--destructive))',
                  border: 'none',
                  borderRadius: 6,
                  cursor: 'pointer',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <Ban size={13} /> Reject Application
              </button>

              <button
                type="button"
                onClick={() => void review('CORRECTION_REQUESTED')}
                className="btn btn-secondary"
                style={{ height: 32, fontSize: 11.5 }}
              >
                Request Correction
              </button>
            </div>
          )}

          {/* Audit History */}
          {audit.length > 0 && (
            <section style={{ borderTop: '1px solid var(--color-border)', paddingTop: 10 }}>
              <h3 style={{ fontSize: 12.5, fontWeight: 700, margin: '0 0 6px', color: 'var(--color-foreground)' }}>Audit History</h3>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 11, color: 'var(--color-muted-foreground)' }}>
                {audit.map(entry => (
                  <li key={entry.id} style={{ marginBottom: 3 }}>
                    {new Date(entry.createdAt).toLocaleString()} · {entry.action.replaceAll('_', ' ').toLowerCase()} · {entry.user?.name ?? entry.actor}
                    {typeof entry.details?.reason === 'string' && <span> · {entry.details.reason}</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </article>
      </section>
    )}

    {/* Reject Document Reason Modal */}
    {rejectDocModal && (
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Reject Document"
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.65)',
          backdropFilter: 'blur(3px)',
          zIndex: 130,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
        }}
      >
        <article
          style={{
            background: 'var(--color-card)',
            maxWidth: 440,
            width: '100%',
            padding: 20,
            borderRadius: 10,
            border: '1px solid var(--color-border)',
            boxShadow: '0 20px 40px rgba(0,0,0,0.4)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'hsl(var(--destructive))', marginBottom: 10 }}>
            <AlertCircle size={18} />
            <h3 style={{ fontSize: 14.5, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
              Reject Document: {rejectDocModal.docName}
            </h3>
          </div>
          <p style={{ fontSize: 11.5, color: 'var(--color-muted-foreground)', margin: '0 0 12px' }}>
            Provide the reason why this document was rejected (e.g. illegible photo, mismatching name, expired ID).
          </p>
          <label style={{ display: 'grid', gap: 4, marginBottom: 14 }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-foreground)' }}>Rejection Reason *</span>
            <textarea
              required
              minLength={3}
              maxLength={500}
              rows={3}
              value={rejectDocReason}
              onChange={e => setRejectDocReason(e.target.value)}
              placeholder="e.g. Image is blurry or document details do not match..."
              style={{
                width: '100%',
                padding: 8,
                fontSize: 12,
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
              }}
            />
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              type="button"
              onClick={() => {
                setRejectDocModal(null)
                setRejectDocReason('')
              }}
              className="btn btn-secondary"
              style={{ height: 30, fontSize: 11.5, padding: '0 12px' }}
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="confirm-reject-doc-btn"
              onClick={() => void handleConfirmRejectDoc()}
              disabled={docActionBusy === rejectDocModal.docId}
              style={{
                height: 30,
                fontSize: 11.5,
                padding: '0 14px',
                background: 'hsl(var(--destructive))',
                color: '#fff',
                border: 'none',
                borderRadius: 6,
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              {docActionBusy === rejectDocModal.docId ? <><Loader2 size={11} className="animate-spin" /> Rejecting…</> : 'Confirm Rejection'}
            </button>
          </div>
        </article>
      </section>
    )}

    {/* Document Preview Modal */}
    {previewModal && (
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Document Preview"
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.75)',
          backdropFilter: 'blur(4px)',
          zIndex: 150,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 20,
        }}
      >
        <div
          style={{
            background: 'var(--color-card)',
            borderRadius: 10,
            maxWidth: 850,
            width: '100%',
            maxHeight: '88vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: '0 24px 48px rgba(0,0,0,0.5)',
            border: '1px solid var(--color-border)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '10px 16px',
              borderBottom: '1px solid var(--color-border)',
            }}
          >
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-foreground)' }}>
              {previewModal.fileName}
            </span>
            <button
              type="button"
              onClick={() => {
                URL.revokeObjectURL(previewModal.url)
                setPreviewModal(null)
              }}
              style={{ background: 'none', border: 'none', color: 'var(--color-muted-foreground)', cursor: 'pointer', fontSize: 18 }}
            >
              ✕
            </button>
          </div>
          <div style={{ padding: 14, overflow: 'auto', flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {previewModal.mimeType.startsWith('image/') ? (
              <img src={previewModal.url} alt={previewModal.fileName} style={{ maxWidth: '100%', maxHeight: '72vh', objectFit: 'contain' }} />
            ) : (
              <iframe src={previewModal.url} title={previewModal.fileName} style={{ width: '100%', height: '72vh', border: 'none' }} />
            )}
          </div>
        </div>
      </section>
    )}

    {/* Confirm Application Approval Modal */}
    {confirmApproveModal && (
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Confirm Approval"
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.65)',
          backdropFilter: 'blur(3px)',
          zIndex: 130,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
        }}
      >
        <article
          style={{
            background: 'var(--color-card)',
            maxWidth: 480,
            width: '100%',
            padding: 20,
            borderRadius: 10,
            border: '1px solid var(--color-border)',
            boxShadow: '0 20px 40px rgba(0,0,0,0.4)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'hsl(142,65%,42%)', marginBottom: 10 }}>
            <CheckCircle2 size={20} />
            <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
              Approve Application &amp; Provision User Account
            </h3>
          </div>
          <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '0 0 16px', lineHeight: 1.5 }}>
            Are you sure you want to approve the application for <strong>{confirmApproveModal.name}</strong> ({confirmApproveModal.requestedRole}) at <strong>{formatBranchName(confirmApproveModal.branch.name)}</strong>?
            All 6 mandatory documents are verified. Approval will automatically create the user account, employee profile, and branch membership.
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              type="button"
              onClick={() => setConfirmApproveModal(null)}
              className="btn btn-secondary"
              style={{ height: 32, fontSize: 12, padding: '0 12px' }}
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="confirm-approve-action-btn"
              onClick={() => void handleConfirmApprove()}
              disabled={decisionBusy}
              style={{
                height: 32,
                fontSize: 12,
                padding: '0 14px',
                background: 'hsl(142,60%,42%)',
                color: '#fff',
                border: 'none',
                borderRadius: 6,
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              {decisionBusy ? <><Loader2 size={12} className="animate-spin" /> Approving…</> : 'Confirm & Provision'}
            </button>
          </div>
        </article>
      </section>
    )}

    {/* Confirm Application Rejection Modal */}
    {confirmRejectModal && (
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Confirm Rejection"
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.65)',
          backdropFilter: 'blur(3px)',
          zIndex: 130,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 16,
        }}
      >
        <article
          style={{
            background: 'var(--color-card)',
            maxWidth: 480,
            width: '100%',
            padding: 20,
            borderRadius: 10,
            border: '1px solid var(--color-border)',
            boxShadow: '0 20px 40px rgba(0,0,0,0.4)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'hsl(var(--destructive))', marginBottom: 10 }}>
            <Ban size={20} />
            <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>
              Reject Application
            </h3>
          </div>
          <p style={{ fontSize: 12, color: 'var(--color-muted-foreground)', margin: '0 0 12px', lineHeight: 1.5 }}>
            Are you sure you want to reject the application for <strong>{confirmRejectModal.name}</strong>? No user or employee credentials will be created.
          </p>
          <label style={{ display: 'grid', gap: 4, marginBottom: 14 }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-foreground)' }}>Reason for Rejection *</span>
            <textarea
              required
              minLength={3}
              maxLength={500}
              rows={3}
              value={appRejectReason}
              onChange={e => setAppRejectReason(e.target.value)}
              placeholder="e.g. Candidate does not meet the necessary criteria or documents were fraudulent..."
              style={{
                width: '100%',
                padding: 8,
                fontSize: 12,
                borderRadius: 6,
                border: '1px solid var(--color-border)',
                background: 'var(--color-card)',
                color: 'var(--color-foreground)',
              }}
            />
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              type="button"
              onClick={() => setConfirmRejectModal(null)}
              className="btn btn-secondary"
              style={{ height: 32, fontSize: 12, padding: '0 12px' }}
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="confirm-reject-action-btn"
              onClick={() => void handleConfirmReject()}
              disabled={decisionBusy}
              style={{
                height: 32,
                fontSize: 12,
                padding: '0 14px',
                background: 'hsl(var(--destructive))',
                color: '#fff',
                border: 'none',
                borderRadius: 6,
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              {decisionBusy ? <><Loader2 size={12} className="animate-spin" /> Rejecting…</> : 'Confirm Rejection'}
            </button>
          </div>
        </article>
      </section>
    )}

    {confirmRevokeInvite && (
      <section role="dialog" aria-modal="true" aria-label="Confirm Revocation" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(3px)', zIndex: 120, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
        <article style={{ background: 'var(--color-card)', maxWidth: 440, width: '100%', padding: 20, borderRadius: 10, border: '1px solid var(--color-border)', boxShadow: '0 20px 40px rgba(0,0,0,0.3)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'hsl(var(--destructive))', marginBottom: 12 }}>
            <AlertCircle size={20} />
            <h3 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: 'var(--color-foreground)' }}>Revoke Invitation?</h3>
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--color-muted-foreground)', margin: '0 0 16px', lineHeight: 1.5 }}>
            Are you sure you want to revoke the invitation for <strong>{confirmRevokeInvite.candidateName || confirmRevokeInvite.candidateEmail}</strong> ({formatBranchName(confirmRevokeInvite.branch?.name || '')})?
            The registration link will immediately become invalid.
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" onClick={() => setConfirmRevokeInvite(null)} className="btn btn-secondary" style={{ height: 32, fontSize: 12, padding: '0 12px' }}>
              Cancel
            </button>
            <button
              type="button"
              data-testid="confirm-revoke-btn"
              onClick={() => void handleRevoke()}
              disabled={revokingId === confirmRevokeInvite.id}
              style={{ height: 32, fontSize: 12, padding: '0 14px', background: 'hsl(var(--destructive))', color: '#fff', border: 'none', borderRadius: 6, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}
            >
              {revokingId === confirmRevokeInvite.id ? <><Loader2 size={13} className="animate-spin" /> Revoking…</> : 'Confirm Revoke'}
            </button>
          </div>
        </article>
      </section>
    )}
  </div>
}
