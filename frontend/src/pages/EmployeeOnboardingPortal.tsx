import React, { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  CheckCircle2,
  XCircle,
  AlertCircle,
  Upload,
  FileText,
  Eye,
  Lock,
  Mail,
  Phone,
  User,
  Building,
  ShieldCheck,
  CreditCard,
  ArrowRight,
  ArrowLeft,
  RefreshCw,
  Clock,
  ExternalLink,
} from 'lucide-react'

import { BASE_URL } from '@/api/apiClient'

const API_BASE = BASE_URL

async function portalFetch<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
  })
  let json: any = {}
  try {
    json = await res.json()
  } catch {
    // ignore
  }
  if (!res.ok) {
    throw new Error(json.message || `Request failed with status ${res.status}`)
  }
  return json.data
}

async function portalUpload<T>(endpoint: string, formData: FormData): Promise<T> {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    method: 'POST',
    body: formData,
  })
  let json: any = {}
  try {
    json = await res.json()
  } catch {
    // ignore
  }
  if (!res.ok) {
    throw new Error(json.message || `Upload failed with status ${res.status}`)
  }
  return json.data
}

interface DocumentItem {
  id: string
  documentType: string
  fileName: string
  fileSize: number
  status: 'PENDING_VERIFICATION' | 'APPROVED' | 'REJECTED'
  rejectionReason?: string | null
  version: number
}

interface OnboardingData {
  id: string
  name: string
  email: string
  phone: string
  status: string
  verificationStatus: string
  emailVerified: boolean
  phoneVerified: boolean
  hasPassword?: boolean
  hasBankDetails?: boolean
  tokenExpiresAt: string
  department?: { id: string; name: string } | null
  designation?: { id: string; name: string } | null
  branchId?: string | null
  branch?: { id: string; name: string; code: string } | null
  documents?: DocumentItem[]
  bankDetails?: {
    accountHolderName: string
    maskedAccountNumber: string
    ifscCode: string
    bankName?: string
    branchName?: string
  } | null
  googleFormConfigured?: boolean
  googleFormUrl?: string | null
  googleFormSubmitted?: boolean
  googleFormResponseId?: string | null
  googleFormSubmittedAt?: string | null
  correctionRound?: number
}

const REQUIRED_DOCUMENTS = [
  { type: 'PASSPORT_PHOTO', label: 'Passport Photo', minKB: 300, maxKB: 600, accept: 'image/jpeg,image/png' },
  { type: 'AADHAAR_FRONT', label: 'Aadhaar Card (Front)', minKB: 500, maxKB: 800, accept: 'image/jpeg,image/png,application/pdf' },
  { type: 'AADHAAR_BACK', label: 'Aadhaar Card (Back)', minKB: 500, maxKB: 800, accept: 'image/jpeg,image/png,application/pdf' },
  { type: 'PAN_FRONT', label: 'PAN Card (Front)', minKB: 500, maxKB: 800, accept: 'image/jpeg,image/png,application/pdf' },
  { type: 'PAN_BACK', label: 'PAN Card (Back)', minKB: 500, maxKB: 800, accept: 'image/jpeg,image/png,application/pdf' },
  { type: 'BANK_BOOK', label: 'Bank Passbook / Cheque', minKB: 500, maxKB: 800, accept: 'image/jpeg,image/png,application/pdf' },
]

export function EmployeeOnboardingPortal() {
  const { token: routeParamToken } = useParams<{ token: string }>()
  const searchParams = new URLSearchParams(window.location.search)
  const queryInvite = searchParams.get('invite') || searchParams.get('token')
  const token = queryInvite || (['admin', 'manager', 'employee', 'watchman'].includes((routeParamToken || '').toLowerCase()) ? '' : routeParamToken) || ''
  const _navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<OnboardingData | null>(null)
  const [currentStep, setCurrentStep] = useState<number>(1)

  // Step 1: Contact Verification state
  const [emailOtp, setEmailOtp] = useState('')
  const [phoneOtp, setPhoneOtp] = useState('')
  const [emailCooldown, setEmailCooldown] = useState(0)
  const [phoneCooldown, setPhoneCooldown] = useState(0)
  const [otpLoading, setOtpLoading] = useState(false)
  const [otpMessage, setOtpMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Step 2: Personal Profile state
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)

  // Step 3: Document Uploads
  const [uploadingDocType, setUploadingDocType] = useState<string | null>(null)
  const [docUploadError, setDocUploadError] = useState<string | null>(null)

  // Step 4: Bank Details state
  const [accountHolder, setAccountHolder] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [confirmAccountNumber, setConfirmAccountNumber] = useState('')
  const [ifscCode, setIfscCode] = useState('')
  const [bankName, setBankName] = useState('')
  const [branchName, setBranchName] = useState('')
  const [bankSaving, setBankSaving] = useState(false)
  const [bankError, setBankError] = useState<string | null>(null)

  // Step 5: Submission state
  const [submitting, setSubmitting] = useState(false)
  const [_submitSuccess, setSubmitSuccess] = useState(false)

  // Document Corrections state
  const [submittingCorrections, setSubmittingCorrections] = useState(false)
  const [correctionComments, setCorrectionComments] = useState('')
  const [correctionMessage, setCorrectionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Google Form state
  const [recordingGoogleForm, setRecordingGoogleForm] = useState(false)
  const [googleFormMessage, setGoogleFormMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Fetch Onboarding Data
  const fetchData = async () => {
    if (!token) return
    try {
      setLoading(true)
      const record = await portalFetch<OnboardingData>(`/onboarding/${token}`)
      if ((record as any).isInvite) {
        const role = String((record as any).roleCode || record.designation?.name || '').toUpperCase()
        const targetForm = role.includes('MANAGER') ? 'manager' : 'admin'
        window.location.replace(`/onboarding/${targetForm}?invite=${encodeURIComponent(token)}`)
        return
      }
      const isInternalPlaceholderEmail = Boolean(record.email && record.email.toLowerCase().endsWith('@jewelos.internal'))
      setData(record)
      setName(record.name || '')
      setEmail(isInternalPlaceholderEmail ? '' : (record.email || ''))
      setPhone(record.phone || '')
      if (record.bankDetails) {
        // Only restore explicit bank details previously entered and saved by the candidate
        setAccountHolder(record.bankDetails.accountHolderName || '')
        setIfscCode(record.bankDetails.ifscCode || '')
        setBankName(record.bankDetails.bankName || '')
        setBranchName(record.bankDetails.branchName || '')
        // Account numbers are never pre-populated
        setAccountNumber('')
        setConfirmAccountNumber('')
      } else {
        // Ensure all bank fields start empty for every new candidate
        setAccountHolder('')
        setAccountNumber('')
        setConfirmAccountNumber('')
        setIfscCode('')
        setBankName('')
        setBranchName('')
      }

      // Determine initial step
      const isCorrectionStatus =
        record.status === 'CORRECTION_REQUIRED' ||
        record.status === 'REUPLOAD_REQUIRED' ||
        record.status === 'CORRECTIONS_IN_PROGRESS'

      if (isCorrectionStatus) {
        setCurrentStep(3)
      } else if ((!isInternalPlaceholderEmail && !record.emailVerified) || !record.phoneVerified) {
        setCurrentStep(1)
      } else if (!record.hasPassword) {
        setCurrentStep(2)
      } else {
        const uploadedCount = (record.documents || []).length
        if (uploadedCount < 6) {
          setCurrentStep(3)
        } else if (!record.bankDetails && !record.hasBankDetails) {
          setCurrentStep(4)
        } else {
          setCurrentStep(5)
        }
      }
    } catch (err: any) {
      setError(err.message || 'Invalid or expired onboarding link.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [token])

  // Cooldown timers
  useEffect(() => {
    if (emailCooldown > 0) {
      const t = setTimeout(() => setEmailCooldown(emailCooldown - 1), 1000)
      return () => clearTimeout(t)
    }
  }, [emailCooldown])

  useEffect(() => {
    if (phoneCooldown > 0) {
      const t = setTimeout(() => setPhoneCooldown(phoneCooldown - 1), 1000)
      return () => clearTimeout(t)
    }
  }, [phoneCooldown])

  // OTP handlers
  const handleSendEmailOtp = async () => {
    try {
      setOtpLoading(true)
      setOtpMessage(null)
      const res = await portalFetch<{ cooldownSeconds: number }>(`/onboarding/${token}/send-email-otp`, { method: 'POST' })
      setEmailCooldown(res?.cooldownSeconds || 60)
      setOtpMessage({ type: 'success', text: 'OTP sent to your email address.' })
    } catch (err: any) {
      setOtpMessage({ type: 'error', text: err.message || 'Failed to send OTP.' })
    } finally {
      setOtpLoading(false)
    }
  }

  const handleVerifyEmailOtp = async () => {
    try {
      setOtpLoading(true)
      setOtpMessage(null)
      await portalFetch(`/onboarding/${token}/verify-email-otp`, {
        method: 'POST',
        body: JSON.stringify({ type: 'EMAIL', otp: emailOtp }),
      })
      setOtpMessage({ type: 'success', text: 'Email verified successfully!' })
      fetchData()
    } catch (err: any) {
      setOtpMessage({ type: 'error', text: err.message || 'Invalid OTP code.' })
    } finally {
      setOtpLoading(false)
    }
  }

  const handleSendPhoneOtp = async () => {
    try {
      setOtpLoading(true)
      setOtpMessage(null)
      const res = await portalFetch<{ cooldownSeconds: number }>(`/onboarding/${token}/send-phone-otp`, { method: 'POST' })
      setPhoneCooldown(res?.cooldownSeconds || 60)
      setOtpMessage({ type: 'success', text: 'OTP sent to your phone number.' })
    } catch (err: any) {
      setOtpMessage({ type: 'error', text: err.message || 'Failed to send OTP.' })
    } finally {
      setOtpLoading(false)
    }
  }

  const handleVerifyPhoneOtp = async () => {
    try {
      setOtpLoading(true)
      setOtpMessage(null)
      await portalFetch(`/onboarding/${token}/verify-phone-otp`, {
        method: 'POST',
        body: JSON.stringify({ type: 'PHONE', otp: phoneOtp }),
      })
      setOtpMessage({ type: 'success', text: 'Phone number verified successfully!' })
      fetchData()
    } catch (err: any) {
      setOtpMessage({ type: 'error', text: err.message || 'Invalid OTP code.' })
    } finally {
      setOtpLoading(false)
    }
  }

  // Profile Save
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setProfileError(null)
    if (!data?.hasPassword && (!password || password.length < 8)) {
      setProfileError('Password must be at least 8 characters long.')
      return
    }
    if (password && password !== confirmPassword) {
      setProfileError('Passwords do not match.')
      return
    }
    if (password && !/(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])/.test(password)) {
      setProfileError('Password must contain at least one uppercase letter, one lowercase letter, and one number.')
      return
    }

    try {
      setProfileSaving(true)
      await portalFetch(`/onboarding/${token}/profile`, {
        method: 'PUT',
        body: JSON.stringify({
          name,
          email,
          phone,
          ...(password ? { password, confirmPassword } : {}),
        }),
      })
      await fetchData()
      setCurrentStep(3)
    } catch (err: any) {
      setProfileError(err.message || 'Failed to update profile.')
    } finally {
      setProfileSaving(false)
    }
  }

  // Document Upload
  const handleFileUpload = async (documentType: string, file: File) => {
    setDocUploadError(null)
    setUploadingDocType(documentType)

    const cfg = REQUIRED_DOCUMENTS.find(d => d.type === documentType)
    if (cfg) {
      const minBytes = cfg.minKB * 1024
      const maxBytes = cfg.maxKB * 1024
      if (file.size < minBytes || file.size > maxBytes) {
        setDocUploadError(
          `File size for ${cfg.label} must be between ${cfg.minKB}KB and ${cfg.maxKB}KB. Selected: ${Math.round(file.size / 1024)}KB`,
        )
        setUploadingDocType(null)
        return
      }
    }

    const formData = new FormData()
    formData.append('documentType', documentType)
    formData.append('file', file)

    try {
      await portalUpload(`/onboarding/${token}/documents`, formData)
      await fetchData()
    } catch (err: any) {
      setDocUploadError(err.message || 'Failed to upload document.')
    } finally {
      setUploadingDocType(null)
    }
  }

  // Bank Details Save
  const handleSaveBankDetails = async (e: React.FormEvent) => {
    e.preventDefault()
    setBankError(null)

    if (accountNumber !== confirmAccountNumber) {
      setBankError('Account numbers do not match.')
      return
    }

    const ifscRegex = /^[A-Z]{4}0[A-Z0-9]{6}$/
    if (!ifscRegex.test(ifscCode.toUpperCase().trim())) {
      setBankError('Invalid IFSC code format (e.g. SBIN0001234, 11 uppercase characters with 5th char 0).')
      return
    }

    try {
      setBankSaving(true)
      await portalFetch(`/onboarding/${token}/bank-details`, {
        method: 'PUT',
        body: JSON.stringify({
          accountHolderName: accountHolder,
          accountNumber,
          accountNumberConfirm: confirmAccountNumber,
          ifscCode: ifscCode.toUpperCase().trim(),
          bankName,
          branchName,
        }),
      })
      await fetchData()
      setCurrentStep(5)
    } catch (err: any) {
      setBankError(err.message || 'Failed to save bank details.')
    } finally {
      setBankSaving(false)
    }
  }

  // Submit Final
  const handleSubmitOnboarding = async () => {
    try {
      setSubmitting(true)
      await portalFetch(`/onboarding/${token}/submit`, { method: 'POST' })
      setSubmitSuccess(true)
      await fetchData()
    } catch (err: any) {
      setError(err.message || 'Failed to submit onboarding.')
    } finally {
      setSubmitting(false)
    }
  }

  // Submit Corrections
  const handleSubmitCorrections = async () => {
    try {
      setSubmittingCorrections(true)
      setCorrectionMessage(null)
      await portalFetch(`/onboarding/${token}/submit-corrections`, {
        method: 'POST',
        body: JSON.stringify({ comments: correctionComments.trim() || undefined }),
      })
      setCorrectionMessage({ type: 'success', text: 'Corrections submitted successfully! Waiting for HR review.' })
      await fetchData()
    } catch (err: any) {
      setCorrectionMessage({ type: 'error', text: err.message || 'Failed to submit corrections.' })
    } finally {
      setSubmittingCorrections(false)
    }
  }

  // Record Google Form
  const handleRecordGoogleForm = async () => {
    try {
      setRecordingGoogleForm(true)
      setGoogleFormMessage(null)
      await portalFetch(`/onboarding/${token}/google-form-response`, {
        method: 'POST',
        body: JSON.stringify({}),
      })
      setGoogleFormMessage({ type: 'success', text: 'Google Form response recorded successfully!' })
      await fetchData()
    } catch (err: any) {
      setGoogleFormMessage({ type: 'error', text: err.message || 'Failed to record Google Form response.' })
    } finally {
      setRecordingGoogleForm(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 text-white flex items-center justify-center p-4">
        <div className="text-center space-y-3">
          <RefreshCw className="w-8 h-8 animate-spin text-amber-500 mx-auto" />
          <p className="text-slate-400">Loading your onboarding portal...</p>
        </div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-xl p-8 text-center space-y-4">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
          <h2 className="text-xl font-bold text-white">Onboarding Link Unavailable</h2>
          <p className="text-slate-400 text-sm">{error || 'This link is invalid or has expired.'}</p>
        </div>
      </div>
    )
  }

  const isCorrectionMode =
    data.status === 'CORRECTION_REQUIRED' ||
    data.status === 'REUPLOAD_REQUIRED' ||
    data.status === 'CORRECTIONS_IN_PROGRESS'

  const isResubmitted = data.status === 'RESUBMITTED'

  const isSubmittedOrUnderReview =
    (data.status === 'SUBMITTED' ||
      data.status === 'UNDER_VERIFICATION' ||
      data.status === 'VERIFIED' ||
      data.status === 'HIRED' ||
      isResubmitted) &&
    !isCorrectionMode

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between">
      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-900/60 backdrop-blur sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-tr from-amber-600 to-amber-400 flex items-center justify-center font-bold text-slate-950 text-base shadow-lg shadow-amber-500/20">
              💎
            </div>
            <div>
              <h1 className="font-bold text-slate-100 text-base tracking-wide">JewelOS Candidate Portal</h1>
              <p className="text-xs text-slate-400">Employee Onboarding</p>
            </div>
          </div>
          <div className="text-right">
            <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
              {data.status.replace(/_/g, ' ')}
            </span>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-4xl mx-auto px-4 py-8 w-full flex-1">
        {/* Candidate Info Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 mb-8 shadow-sm">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-white mb-1">Welcome, {data.name}</h2>
              <p className="text-sm text-slate-400">
                Position: <span className="text-amber-400 font-medium">{data.designation?.name || 'Assigned Role'}</span>
                {data.branch && (
                  <>
                    {' '}• Store Branch: <span className="text-emerald-400 font-semibold">{data.branch.name} ({data.branch.code})</span>
                  </>
                )}
                {' '}• Department: <span className="text-slate-300">{data.department?.name || 'General'}</span>
              </p>
            </div>
            <div className="text-xs text-slate-500 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Link valid until: {new Date(data.tokenExpiresAt).toLocaleDateString()}
            </div>
          </div>
        </div>

        {/* Steps Progress Bar */}
        <div className="mb-8">
          <div className="grid grid-cols-5 gap-2 text-center text-xs font-medium">
            {[
              { num: 1, title: 'Contact OTP' },
              { num: 2, title: 'Profile & Pass' },
              { num: 3, title: 'Documents' },
              { num: 4, title: 'Bank Details' },
              { num: 5, title: 'Review & Submit' },
            ].map(step => (
              <button
                key={step.num}
                type="button"
                disabled={isSubmittedOrUnderReview}
                onClick={() => setCurrentStep(step.num)}
                className={`py-2 px-1 rounded-lg border flex flex-col items-center gap-1 transition-all ${
                  currentStep === step.num
                    ? 'border-amber-500 bg-amber-500/10 text-amber-400'
                    : currentStep > step.num
                    ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-400'
                    : 'border-slate-800 bg-slate-900 text-slate-500'
                }`}
              >
                <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold border border-current">
                  {currentStep > step.num ? '✓' : step.num}
                </span>
                <span className="hidden sm:inline">{step.title}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Status Banner if resubmitted */}
        {isResubmitted && (
          <div className="bg-sky-950/40 border border-sky-800/60 rounded-xl p-6 mb-8 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-sky-400 mx-auto" />
            <h3 className="text-lg font-bold text-white">Corrections Resubmitted — Awaiting HR Review</h3>
            <p className="text-sm text-slate-300 max-w-lg mx-auto">
              Your corrected documents have been received and are currently undergoing manager review.
              You will be contacted once the review is completed.
            </p>
          </div>
        )}

        {/* Status Banner if already submitted */}
        {isSubmittedOrUnderReview && !isResubmitted && (
          <div className="bg-emerald-950/40 border border-emerald-800/60 rounded-xl p-6 mb-8 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
            <h3 className="text-lg font-bold text-white">Onboarding Submitted Successfully</h3>
            <p className="text-sm text-slate-300 max-w-lg mx-auto">
              Your onboarding documentation has been submitted and is currently undergoing manager verification. You will be
              contacted once your verification is completed and your formal appointment is ready.
            </p>
          </div>
        )}

        {/* STEP 1: CONTACT VERIFICATION */}
        {currentStep === 1 && !isSubmittedOrUnderReview && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-6">
            <div>
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-amber-400" />
                Step 1: Contact OTP Verification
              </h3>
              <p className="text-sm text-slate-400">
                Please verify both your email and phone number to secure your application.
              </p>
            </div>

            {otpMessage && (
              <div
                className={`p-3 rounded-lg text-sm border flex items-center gap-2 ${
                  otpMessage.type === 'success'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                }`}
              >
                {otpMessage.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                {otpMessage.text}
              </div>
            )}

            {/* Email OTP Box */}
            <div className="border border-slate-800 rounded-lg p-4 bg-slate-950/40 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-slate-400" />
                  <span className="text-sm font-medium text-slate-200">
                    Email Address: {data.email?.toLowerCase().endsWith('@jewelos.internal') ? 'No email address provided' : data.email}
                  </span>
                </div>
                {data.email?.toLowerCase().endsWith('@jewelos.internal') ? (
                  <span className="text-xs text-slate-400 font-medium">Optional</span>
                ) : data.emailVerified ? (
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Verified
                  </span>
                ) : (
                  <span className="text-xs text-amber-400 font-medium">Unverified</span>
                )}
              </div>

              {!data.emailVerified && !data.email?.toLowerCase().endsWith('@jewelos.internal') && (
                <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
                  <input
                    type="text"
                    maxLength={6}
                    placeholder="Enter 6-digit OTP"
                    value={emailOtp}
                    onChange={e => setEmailOtp(e.target.value.replace(/\D/g, ''))}
                    className="w-full sm:w-48 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="button"
                    disabled={otpLoading || emailOtp.length !== 6}
                    onClick={handleVerifyEmailOtp}
                    className="w-full sm:w-auto px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm disabled:opacity-50"
                  >
                    Verify Email OTP
                  </button>
                  <button
                    type="button"
                    disabled={otpLoading || emailCooldown > 0}
                    onClick={handleSendEmailOtp}
                    className="w-full sm:w-auto px-4 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-300 text-sm font-medium disabled:opacity-50"
                  >
                    {emailCooldown > 0 ? `Resend in ${emailCooldown}s` : 'Send OTP'}
                  </button>
                </div>
              )}
            </div>

            {/* Phone OTP Box */}
            <div className="border border-slate-800 rounded-lg p-4 bg-slate-950/40 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-slate-400" />
                  <span className="text-sm font-medium text-slate-200">Phone Number: {data.phone}</span>
                </div>
                {data.phoneVerified ? (
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Verified
                  </span>
                ) : (
                  <span className="text-xs text-amber-400 font-medium">Unverified</span>
                )}
              </div>

              {!data.phoneVerified && (
                <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
                  <input
                    type="text"
                    maxLength={6}
                    placeholder="Enter 6-digit OTP"
                    value={phoneOtp}
                    onChange={e => setPhoneOtp(e.target.value.replace(/\D/g, ''))}
                    className="w-full sm:w-48 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="button"
                    disabled={otpLoading || phoneOtp.length !== 6}
                    onClick={handleVerifyPhoneOtp}
                    className="w-full sm:w-auto px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm disabled:opacity-50"
                  >
                    Verify Phone OTP
                  </button>
                  <button
                    type="button"
                    disabled={otpLoading || phoneCooldown > 0}
                    onClick={handleSendPhoneOtp}
                    className="w-full sm:w-auto px-4 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-300 text-sm font-medium disabled:opacity-50"
                  >
                    {phoneCooldown > 0 ? `Resend in ${phoneCooldown}s` : 'Send OTP'}
                  </button>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-4">
              <button
                type="button"
                onClick={() => setCurrentStep(2)}
                className="px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center gap-2"
              >
                Continue to Profile <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: PROFILE & PASSWORD */}
        {currentStep === 2 && !isSubmittedOrUnderReview && (
          <form onSubmit={handleSaveProfile} className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-6">
            <div>
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <User className="w-5 h-5 text-amber-400" />
                Step 2: Personal Profile & Portal Password
              </h3>
              <p className="text-sm text-slate-400">
                Confirm your personal information and create a secure password.
              </p>
            </div>

            {profileError && (
              <div className="p-3 rounded-lg text-sm bg-rose-500/10 border border-rose-500/30 text-rose-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                {profileError}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                  Full Name *
                </label>
                <input
                  id="candidateFullName"
                  name="candidateFullName"
                  type="text"
                  required
                  autoComplete="name"
                  readOnly={Boolean(data.branchId)}
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className={`w-full rounded-lg px-3.5 py-2.5 text-sm ${
                    data.branchId
                      ? 'bg-slate-900 border border-slate-800 text-slate-400 cursor-not-allowed'
                      : 'bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-amber-500'
                  }`}
                />
                {data.branchId && (
                  <span className="text-[11px] text-slate-500">Verified and locked by hiring administrator.</span>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                  Email Address *
                </label>
                <input
                  id="candidateEmail"
                  name="candidateEmail"
                  type="email"
                  required
                  autoComplete="email"
                  readOnly={Boolean(data.branchId)}
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className={`w-full rounded-lg px-3.5 py-2.5 text-sm ${
                    data.branchId
                      ? 'bg-slate-900 border border-slate-800 text-slate-400 cursor-not-allowed'
                      : 'bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-amber-500'
                  }`}
                />
                <span className="text-[11px] text-slate-500">
                  {data.branchId ? 'Verified and locked by hiring administrator.' : 'Changing email will require OTP re-verification.'}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                  Phone Number *
                </label>
                <input
                  id="candidatePhone"
                  name="candidatePhone"
                  type="tel"
                  required
                  autoComplete="tel"
                  readOnly={Boolean(data.branchId)}
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  className={`w-full rounded-lg px-3.5 py-2.5 text-sm ${
                    data.branchId
                      ? 'bg-slate-900 border border-slate-800 text-slate-400 cursor-not-allowed'
                      : 'bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-amber-500'
                  }`}
                />
                <span className="text-[11px] text-slate-500">
                  {data.branchId ? 'Verified and locked by hiring administrator.' : 'Changing phone will require OTP re-verification.'}
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                  Account Password *
                </label>
                <input
                  id="portalPassword"
                  name="portalPassword"
                  type="password"
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                  Confirm Password *
                </label>
                <input
                  id="confirmPortalPassword"
                  name="confirmPortalPassword"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div className="flex justify-between items-center pt-4">
              <button
                type="button"
                onClick={() => setCurrentStep(1)}
                className="px-5 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-300 text-sm font-medium flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" /> Back
              </button>
              <button
                type="submit"
                disabled={profileSaving}
                className="px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center gap-2 disabled:opacity-50"
              >
                Save & Continue to Documents <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {/* STEP 3: DOCUMENT UPLOADS */}
        {currentStep === 3 && !isSubmittedOrUnderReview && (() => {
          const rejectedDocs = (data.documents || []).filter((d: any) => d.isLatest !== false && d.status === 'REJECTED')
          const canSubmitCorrections = rejectedDocs.length === 0

          return (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-6">
              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <FileText className="w-5 h-5 text-amber-400" />
                  Step 3: Document Uploads
                </h3>
                <p className="text-sm text-slate-400">
                  Please upload clear scans or photos meeting the exact size specifications.
                </p>
              </div>

              {isCorrectionMode && (
                <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-5 space-y-2">
                  <div className="flex items-center gap-2 text-amber-400 font-bold text-base">
                    <AlertCircle className="w-5 h-5 shrink-0" />
                    Action Required: Document Corrections Requested (Round {data.correctionRound || 1})
                  </div>
                  <p className="text-sm text-slate-300">
                    HR has reviewed your uploaded documents and requested corrections on one or more items.
                    Please review the feedback notes on rejected documents below, upload replacement files, and click &quot;Submit Corrected Documents&quot;.
                  </p>
                </div>
              )}

              {docUploadError && (
                <div className="p-3 rounded-lg text-sm bg-rose-500/10 border border-rose-500/30 text-rose-400 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" />
                  {docUploadError}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {REQUIRED_DOCUMENTS.map(doc => {
                  const uploaded = (data.documents || []).find((d: any) => d.documentType === doc.type && d.isLatest !== false)
                  const isRejected = uploaded?.status === 'REJECTED'
                  const isApproved = uploaded?.status === 'APPROVED'

                  return (
                    <div
                      key={doc.type}
                      className={`border rounded-xl p-4 space-y-3 ${
                        isRejected
                          ? 'border-rose-500/50 bg-rose-950/20'
                          : isApproved
                          ? 'border-emerald-500/30 bg-emerald-950/10'
                          : 'border-slate-800 bg-slate-950/40'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <h4 className="text-sm font-bold text-white">{doc.label}</h4>
                          <p className="text-xs text-slate-400">
                            Allowed: {doc.minKB} KB – {doc.maxKB} KB
                          </p>
                        </div>
                        {uploaded ? (
                          <span
                            className={`text-xs px-2 py-0.5 rounded-full font-semibold border ${
                              isApproved
                                ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                                : isRejected
                                ? 'bg-rose-500/10 border-rose-500/20 text-rose-400'
                                : 'bg-amber-500/10 border-amber-500/20 text-amber-400'
                            }`}
                          >
                            {isApproved ? 'Approved ✓' : isRejected ? 'Rejected' : 'Pending'}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-500 font-medium">Not Uploaded</span>
                        )}
                      </div>

                      {uploaded && (
                        <div className="text-xs text-slate-400 space-y-1">
                          <div className="flex items-center justify-between">
                            <span>File: {uploaded.fileName}</span>
                            <span>Size: {Math.round(uploaded.fileSize / 1024)} KB</span>
                          </div>
                          {isRejected && uploaded.rejectionReason && (
                            <div className="p-2.5 bg-rose-950/50 border border-rose-500/30 rounded-lg text-xs space-y-0.5">
                              <span className="font-bold text-rose-300">HR Feedback:</span>
                              <p className="text-rose-200">{uploaded.rejectionReason}</p>
                            </div>
                          )}
                          {isApproved && (
                            <p className="text-emerald-400/80 text-[11px]">Verified by HR — No changes required</p>
                          )}
                        </div>
                      )}

                      <div>
                        <label className="cursor-pointer block">
                          <input
                            type="file"
                            accept={doc.accept}
                            disabled={uploadingDocType === doc.type}
                            onChange={e => {
                              if (e.target.files?.[0]) {
                                handleFileUpload(doc.type, e.target.files[0])
                              }
                            }}
                            className="hidden"
                          />
                          <div className={`w-full py-2 px-3 rounded-lg border border-dashed text-center text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                            isRejected
                              ? 'border-rose-500/60 bg-rose-900/20 hover:bg-rose-900/30 text-rose-200'
                              : 'border-slate-700 hover:border-amber-500/60 bg-slate-900/80 hover:bg-slate-900 text-slate-300'
                          }`}>
                            <Upload className="w-3.5 h-3.5 text-amber-400" />
                            {uploadingDocType === doc.type
                              ? 'Uploading...'
                              : isRejected
                              ? 'Re-upload Corrected File'
                              : uploaded
                              ? 'Re-upload / Replace File'
                              : 'Choose File to Upload'}
                          </div>
                        </label>
                      </div>
                    </div>
                  )
                })}
              </div>

              {isCorrectionMode && (
                <div className="p-5 bg-slate-950/80 border border-slate-800 rounded-xl space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-bold text-white flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-amber-400" />
                        Submit Document Corrections to HR
                      </h4>
                      <p className="text-xs text-slate-400 mt-1">
                        {rejectedDocs.length > 0
                          ? `${rejectedDocs.length} rejected document(s) still need to be re-uploaded before submitting.`
                          : 'All rejected documents have been re-uploaded. Ready to submit for HR review.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={submittingCorrections || !canSubmitCorrections}
                      onClick={handleSubmitCorrections}
                      className="px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm shadow-md flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                    >
                      {submittingCorrections ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" /> Submitting...
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4" /> Submit Corrected Documents
                        </>
                      )}
                    </button>
                  </div>

                  {correctionMessage && (
                    <div
                      className={`p-3 rounded-lg text-xs border flex items-center gap-2 ${
                        correctionMessage.type === 'success'
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                          : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                      }`}
                    >
                      {correctionMessage.type === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                      )}
                      <span>{correctionMessage.text}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-between items-center pt-4">
                <button
                  type="button"
                  onClick={() => setCurrentStep(2)}
                  className="px-5 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-300 text-sm font-medium flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
                <button
                  type="button"
                  onClick={() => setCurrentStep(4)}
                  className="px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center gap-2"
                >
                  Continue to Bank Details <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )
        })()}

        {/* STEP 4: BANK DETAILS */}
        {currentStep === 4 && !isSubmittedOrUnderReview && (
          <form
            onSubmit={handleSaveBankDetails}
            autoComplete="off"
            data-lpignore="true"
            data-form-type="other"
            className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-6"
          >
            <div>
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-amber-400" />
                Step 4: Bank Account Details
              </h3>
              <p className="text-sm text-slate-400">
                Enter your salary disbursement bank account details.
              </p>
            </div>

            {bankError && (
              <div className="p-3 rounded-lg text-sm bg-rose-500/10 border border-rose-500/30 text-rose-400 flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                {bankError}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                  Account Holder Name *
                </label>
                <input
                  id="candidateBankHolderName"
                  name="candidateBankHolderName"
                  type="text"
                  required
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-form-type="other"
                  spellCheck={false}
                  placeholder="As printed in passbook / bank records"
                  value={accountHolder}
                  onChange={e => setAccountHolder(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                  Bank Account Number *
                </label>
                <input
                  id="candidateBankAccountNumber"
                  name="candidateBankAccountNumber"
                  type="text"
                  inputMode="numeric"
                  required
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-form-type="other"
                  spellCheck={false}
                  placeholder="Enter full account number (digits only)"
                  maxLength={20}
                  value={accountNumber}
                  onChange={e => setAccountNumber(e.target.value.replace(/\D/g, ''))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500 font-mono tracking-wider"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                  Confirm Account Number *
                </label>
                <input
                  id="candidateConfirmAccountNumber"
                  name="candidateConfirmAccountNumber"
                  type="text"
                  inputMode="numeric"
                  required
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-form-type="other"
                  spellCheck={false}
                  placeholder="Re-enter full account number"
                  maxLength={20}
                  value={confirmAccountNumber}
                  onChange={e => setConfirmAccountNumber(e.target.value.replace(/\D/g, ''))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500 font-mono tracking-wider"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                  IFSC Code *
                </label>
                <input
                  id="candidateBankIfsc"
                  name="candidateBankIfsc"
                  type="text"
                  required
                  maxLength={11}
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-form-type="other"
                  spellCheck={false}
                  placeholder="e.g. HDFC0001234"
                  value={ifscCode}
                  onChange={e => setIfscCode(e.target.value.toUpperCase())}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500 uppercase tracking-wider font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                  Bank Name *
                </label>
                <input
                  id="candidateBankName"
                  name="candidateBankName"
                  type="text"
                  required
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-form-type="other"
                  spellCheck={false}
                  placeholder="e.g. HDFC Bank"
                  value={bankName}
                  onChange={e => setBankName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                  Branch Name *
                </label>
                <input
                  id="candidateBankBranch"
                  name="candidateBankBranch"
                  type="text"
                  required
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-form-type="other"
                  spellCheck={false}
                  placeholder="e.g. MG Road Branch"
                  value={branchName}
                  onChange={e => setBranchName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div className="flex justify-between items-center pt-4">
              <button
                type="button"
                onClick={() => setCurrentStep(3)}
                className="px-5 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-300 text-sm font-medium flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" /> Back
              </button>
              <button
                type="submit"
                disabled={bankSaving}
                className="px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center gap-2 disabled:opacity-50"
              >
                Save & Continue to Review <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {/* STEP 5: REVIEW & SUBMIT */}
        {currentStep === 5 && !isSubmittedOrUnderReview && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-6">
            <div>
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-amber-400" />
                Step 5: Review & Final Submission
              </h3>
              <p className="text-sm text-slate-400">
                Please review all information prior to final submission.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Personal details review */}
              <div className="border border-slate-800 rounded-xl p-4 bg-slate-950/40 space-y-2.5">
                <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">Personal Profile</h4>
                <div className="text-sm space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Full Name:</span>
                    <span className="text-white font-medium">{data.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Email:</span>
                    <span className="text-white font-medium">
                      {data.email?.toLowerCase().endsWith('@jewelos.internal') ? 'No email address provided' : data.email}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Phone:</span>
                    <span className="text-white font-medium">{data.phone}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Email Verified:</span>
                    <span className={data.emailVerified ? 'text-emerald-400 font-bold' : 'text-rose-400'}>
                      {data.emailVerified ? 'Yes' : 'No'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Phone Verified:</span>
                    <span className={data.phoneVerified ? 'text-emerald-400 font-bold' : 'text-rose-400'}>
                      {data.phoneVerified ? 'Yes' : 'No'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Bank details review */}
              <div className="border border-slate-800 rounded-xl p-4 bg-slate-950/40 space-y-2.5">
                <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">Bank Details</h4>
                <div className="text-sm space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Account Holder:</span>
                    <span className="text-white font-medium">{data.bankDetails?.accountHolderName || 'N/A'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Account Number:</span>
                    <span className="text-white font-mono">{data.bankDetails?.maskedAccountNumber || 'N/A'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">IFSC Code:</span>
                    <span className="text-white font-mono">{data.bankDetails?.ifscCode || 'N/A'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Bank & Branch:</span>
                    <span className="text-white font-medium">
                      {data.bankDetails?.bankName} ({data.bankDetails?.branchName})
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Documents checklist */}
            <div className="border border-slate-800 rounded-xl p-4 bg-slate-950/40 space-y-3">
              <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">Documents Checklist (6 Required)</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 text-xs">
                {REQUIRED_DOCUMENTS.map(doc => {
                  const uploaded = (data.documents || []).find((d: any) => d.documentType === doc.type && d.isLatest !== false)
                  return (
                    <div
                      key={doc.type}
                      className={`p-2 rounded border flex items-center justify-between ${
                        uploaded
                          ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-300'
                          : 'border-rose-500/30 bg-rose-500/5 text-rose-300'
                      }`}
                    >
                      <span className="font-medium truncate mr-1">{doc.label}</span>
                      <span>{uploaded ? '✓' : '✗'}</span>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Google Form Section (if configured) */}
            {data.googleFormConfigured && data.googleFormUrl && (
              <div className="border border-slate-800 rounded-xl p-4 bg-slate-950/40 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4 text-amber-400" />
                    <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
                      Employee Onboarding Survey (Google Form)
                    </h4>
                  </div>
                  {data.googleFormSubmitted ? (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> Submitted
                    </span>
                  ) : (
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700">
                      Pending
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-400">
                  Please complete the external onboarding survey form if requested by your HR manager.
                  {data.googleFormSubmitted
                    ? ' Your submission has been recorded.'
                    : ' After submitting, click "Mark Form as Completed" below.'}
                </p>

                {data.googleFormSubmitted ? (
                  <div className="bg-emerald-950/20 border border-emerald-500/20 rounded-lg p-3 text-xs text-emerald-300 space-y-1">
                    <div className="font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Form Submission Recorded
                    </div>
                    {data.googleFormResponseId && (
                      <div className="text-[11px] text-slate-400 font-mono">Response ID: {data.googleFormResponseId}</div>
                    )}
                    {data.googleFormSubmittedAt && (
                      <div className="text-[11px] text-slate-500">
                        Recorded on: {new Date(data.googleFormSubmittedAt).toLocaleString()}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <a
                      href={data.googleFormUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 border border-slate-700"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-amber-400" /> Open Google Form
                    </a>
                    <button
                      type="button"
                      disabled={recordingGoogleForm}
                      onClick={handleRecordGoogleForm}
                      className="px-3.5 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {recordingGoogleForm ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Recording...
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" /> Mark Form as Completed
                        </>
                      )}
                    </button>
                  </div>
                )}
                {googleFormMessage && (
                  <div
                    className={`p-2.5 rounded-lg text-xs border flex items-center gap-2 ${
                      googleFormMessage.type === 'success'
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                        : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                    }`}
                  >
                    <span>{googleFormMessage.text}</span>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-between items-center pt-4">
              <button
                type="button"
                onClick={() => setCurrentStep(4)}
                className="px-5 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-300 text-sm font-medium flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" /> Back
              </button>
              <button
                type="button"
                disabled={
                  submitting ||
                  (!data.email?.toLowerCase().endsWith('@jewelos.internal') && !data.emailVerified) ||
                  !data.phoneVerified ||
                  !data.bankDetails ||
                  (data.documents || []).filter((d: any) => d.isLatest !== false).length < 6
                }
                onClick={handleSubmitOnboarding}
                className="px-8 py-3 rounded-lg bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-bold text-sm shadow-lg shadow-amber-500/20 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? 'Submitting Application...' : 'Submit Application for Verification'}
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800 py-4 text-center text-xs text-slate-500">
        © 2026 JewelOS Enterprise Jewelry ERP. All information is securely encrypted and stored.
      </footer>
    </div>
  )
}
